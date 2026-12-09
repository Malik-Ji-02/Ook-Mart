import type { Knex } from 'knex';
import { withTransaction } from '../../db/knex.js';
import { assertUuid36, mapOptionalString, mapString, pickCol } from '../../db/rowMapper.js';
import type { ApplicationState, CanonicalRoleCode } from '../../repositories/interfaces.js';
import { ShopRepo } from '../../repositories/ShopRepo.js';
import { UserRepo } from '../../repositories/UserRepo.js';
import { AuthError } from '../otpService.js';
import type { SseHub } from '../sseHub.js';
import { AdminModerationService } from './adminModerationService.js';
import { assertApplicationTransition, recordOnboardingAudit } from './onboardingStateMachine.js';
import { validateGstin } from './validators.js';

export type AdminDecision = 'approve' | 'reject' | 'suspend' | 'unsuspend';

export class AdminActionService {
  private readonly users: UserRepo;
  private readonly shops: ShopRepo;
  private readonly moderation: AdminModerationService;

  constructor(
    private readonly db: Knex,
    private readonly sseHub?: SseHub,
  ) {
    this.users = new UserRepo(db);
    this.shops = new ShopRepo(db);
    this.moderation = new AdminModerationService(db);
  }

  async reviewShop(params: {
    adminUserId: string;
    shopId: string;
    decision: AdminDecision;
    billCat?: 'local' | 'gst';
    note?: string | null;
  }) {
    const cleanAdminId = assertUuid36(params.adminUserId, 'adminUserId');
    const cleanShopId = assertUuid36(params.shopId, 'shopId');
    const note = params.note?.trim() || null;

    if ((params.decision === 'reject' || params.decision === 'suspend') && !note) {
      throw new AuthError(400, 'NOTE_REQUIRED', `A reason note is required when performing "${params.decision}".`);
    }

    const targetAppState: ApplicationState =
      params.decision === 'approve' || params.decision === 'unsuspend'
        ? 'approved'
        : params.decision === 'reject'
          ? 'rejected'
          : 'suspended';

    const updated = await withTransaction(this.db, async (trx) => {
      const shop = await this.shops.findById(cleanShopId, trx);
      if (!shop) throw new AuthError(404, 'SHOP_NOT_FOUND', 'Shop application not found.');

      assertApplicationTransition({
        from: shop.appState,
        to: targetAppState,
        actor: 'admin',
        entityKind: 'shop_store',
      });

      const resolvedBillCat = params.billCat ?? shop.billCat;
      let resolvedStateCode = shop.stateCode;
      if (params.decision === 'approve' && resolvedBillCat === 'gst') {
        const g = validateGstin(shop.gstinCode || '');
        if (!g.valid || !g.stateCode) {
          throw new AuthError(400, 'GSTIN_REQUIRED_FOR_GST', 'Cannot approve a GST shop without a valid GSTIN.');
        }
        resolvedStateCode = g.stateCode;
      }

      const verifyState =
        targetAppState === 'approved'
          ? 'verified'
          : targetAppState === 'rejected'
            ? 'rejected'
            : 'suspended';

      const saved = await this.shops.upsertShop(
        {
          id: shop.id,
          ownerUserId: shop.ownerUserId,
          storeName: shop.storeName,
          storeKind: shop.storeKind,
          billCat: resolvedBillCat,
          gstinCode: shop.gstinCode,
          stateCode: resolvedStateCode,
          fssaiCode: shop.fssaiCode,
          verifyState,
          appState: targetAppState,
          isSusp: targetAppState === 'suspended',
          adminNote: note ?? (targetAppState === 'approved' ? null : shop.adminNote),
          reviewedBy: cleanAdminId,
          reviewedUtc: new Date().toISOString(),
          isOpen: targetAppState === 'suspended' ? false : shop.isOpen,
          isDelivNow: targetAppState === 'suspended' ? false : shop.isDelivNow,
          latDec: shop.latDec,
          lngDec: shop.lngDec,
          cityCode: shop.cityCode,
          addrLine: shop.addrLine,
          pincode: shop.pincode,
        },
        trx,
      );

      if (params.decision === 'approve') {
        const targetRole: CanonicalRoleCode = shop.storeKind === 'wholesale' ? 'wholesaler' : 'shopkeeper';
        await this.users.activateRole(shop.ownerUserId, targetRole, trx);
      }

      await recordOnboardingAudit(trx, {
        actorUserId: cleanAdminId,
        entityKind: 'shop_store',
        entityId: shop.id,
        actionCode: `admin.shop_${params.decision}`,
        payload: { billCat: resolvedBillCat, appState: targetAppState, note },
      });

      return saved;
    });

    this.sseHub?.emitApplicationUpdated(updated.ownerUserId, {
      kind: 'shop',
      id: updated.id,
      appState: updated.appState,
      isSusp: updated.isSusp,
      adminNote: updated.adminNote,
    });
    return updated;
  }

  async reviewDriver(params: {
    adminUserId: string;
    driverId: string;
    decision: AdminDecision;
    note?: string | null;
  }) {
    const cleanAdminId = assertUuid36(params.adminUserId, 'adminUserId');
    const cleanDriverId = assertUuid36(params.driverId, 'driverId');
    const note = params.note?.trim() || null;

    if ((params.decision === 'reject' || params.decision === 'suspend') && !note) {
      throw new AuthError(400, 'NOTE_REQUIRED', `A reason note is required when performing "${params.decision}".`);
    }

    const targetAppState: ApplicationState =
      params.decision === 'approve' || params.decision === 'unsuspend'
        ? 'approved'
        : params.decision === 'reject'
          ? 'rejected'
          : 'suspended';

    const result = await withTransaction(this.db, async (trx) => {
      const row = await trx('driver_profile').where({ id: cleanDriverId }).first();
      if (!row) throw new AuthError(404, 'DRIVER_NOT_FOUND', 'Driver profile not found.');

      const userId = mapString(pickCol(row, 'user_id'), 'user_id');
      const currentAppState = (mapOptionalString(pickCol(row, 'app_state')) ?? 'draft') as ApplicationState;

      assertApplicationTransition({
        from: currentAppState,
        to: targetAppState,
        actor: 'admin',
        entityKind: 'driver_profile',
      });

      const isApproved = targetAppState === 'approved' ? 1 : 0;
      const isSusp = targetAppState === 'suspended' ? 1 : 0;
      const now = new Date();

      await trx('driver_profile')
        .where({ id: cleanDriverId })
        .update({
          app_state: targetAppState,
          kyc_state: targetAppState,
          is_approved: isApproved,
          is_susp: isSusp,
          is_online: isApproved ? pickCol(row, 'is_online') : 0,
          reviewed_by: cleanAdminId,
          reviewed_utc: now,
          review_note: note ?? (targetAppState === 'approved' ? null : mapOptionalString(pickCol(row, 'review_note'))),
        });

      if (params.decision === 'approve') {
        await this.users.activateRole(userId, 'driver', trx);
      }

      await recordOnboardingAudit(trx, {
        actorUserId: cleanAdminId,
        entityKind: 'driver_profile',
        entityId: cleanDriverId,
        actionCode: `admin.driver_${params.decision}`,
        payload: { appState: targetAppState, note },
      });

      return { id: cleanDriverId, userId, appState: targetAppState, isSusp: Boolean(isSusp), note };
    });

    this.sseHub?.emitApplicationUpdated(result.userId, {
      kind: 'driver',
      id: result.id,
      appState: result.appState,
      isSusp: result.isSusp,
      adminNote: result.note,
    });
    return result;
  }

  async reviewDocument(params: {
    adminUserId: string;
    scope: 'shop' | 'driver';
    docId: string;
    decision: 'approved' | 'rejected';
    reason?: string | null;
  }) {
    const cleanAdminId = assertUuid36(params.adminUserId, 'adminUserId');
    const cleanDocId = assertUuid36(params.docId, 'docId');
    const reason = params.reason?.trim() || null;
    if (params.decision === 'rejected' && !reason) {
      throw new AuthError(400, 'REASON_REQUIRED', 'Reject reason is required.');
    }

    return withTransaction(this.db, async (trx) => {
      const table = params.scope === 'shop' ? 'shop_doc' : 'driver_doc';
      const stateCol = params.scope === 'shop' ? 'rev_state' : 'verify_state';
      const existing = await trx(table).where({ id: cleanDocId }).first();
      if (!existing) throw new AuthError(404, 'DOC_NOT_FOUND', 'Document not found.');

      await trx(table)
        .where({ id: cleanDocId })
        .update({
          [stateCol]: params.decision,
          reviewer_id: cleanAdminId,
          reviewed_utc: new Date(),
          reject_reason: params.decision === 'rejected' ? reason : null,
        });

      await recordOnboardingAudit(trx, {
        actorUserId: cleanAdminId,
        entityKind: table,
        entityId: cleanDocId,
        actionCode: `admin.doc_${params.decision}`,
        payload: { scope: params.scope, reason },
      });

      return { id: cleanDocId, scope: params.scope, decision: params.decision, reason };
    });
  }

  listCatalogReports() {
    return this.moderation.listCatalogReports();
  }

  moderateCatalogItem(params: {
    adminUserId: string;
    catItemId: string;
    action: 'admin_verify' | 'dismiss_report';
  }) {
    return this.moderation.moderateCatalogItem(params);
  }

  listAuditLogs(params: { actionCode?: string; entityKind?: string; limit?: number }) {
    return this.moderation.listAuditLogs(params);
  }
}
