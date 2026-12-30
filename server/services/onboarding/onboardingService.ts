import type { Knex } from 'knex';
import { withTransaction } from '../../db/knex.js';
import {
  assertUuid36,
  mapFlag,
  mapOptionalString,
  mapOptionalUtcIso,
  mapString,
  newUuid,
  parseDbTimestampToUtcIso,
  pickCol,
} from '../../db/rowMapper.js';
import type { ApplicationState, CanonicalRoleCode } from '../../repositories/interfaces.js';
import { ShopRepo } from '../../repositories/ShopRepo.js';
import { UserRepo } from '../../repositories/UserRepo.js';
import { AuthError } from '../otpService.js';
import type { SseHub } from '../sseHub.js';
import { requireCity, resolveCity } from '../serviceCity.js';
import { readServiceAreaConfig } from '../shopService.js';
import { mapDriverDocDto, mapShopDocDto } from './onboardingDocService.js';
import { parseOptionalKycAndBank } from './onboardingHelpers.js';
import { assertApplicationTransition, recordOnboardingAudit } from './onboardingStateMachine.js';
import {
  assertNoAadhaarData,
  validateDrivingLicence,
  validateFssai,
  validateGstin,
  validateVehicleReg,
} from './validators.js';

export interface ShopApplicationInput {
  storeKind: 'retail' | 'wholesale';
  storeName: string;
  ownerName: string;
  categoryCode: string;
  billCat?: 'local' | 'gst';
  gstinCode?: string | null;
  fssaiCode?: string | null;
  panNumber?: string | null;
  bankIfsc?: string | null;
  bankAccountNumber?: string | null;
  upiVpa?: string | null;
  addrLine: string;
  pincode: string;
  latDec?: number;
  lngDec?: number;
  submit?: boolean;
}

export interface DriverApplicationInput {
  vehKind: 'two_wheeler' | 'three_wheeler' | 'mini_van';
  vehRegNo: string;
  dlNum: string;
  panNumber?: string | null;
  bankIfsc?: string | null;
  bankAccountNumber?: string | null;
  upiVpa?: string | null;
  cityCode?: string | null;
  submit?: boolean;
}

export class OnboardingService {
  private readonly users: UserRepo;
  private readonly shops: ShopRepo;

  constructor(
    private readonly db: Knex,
    private readonly sseHub?: SseHub,
    private readonly env: NodeJS.ProcessEnv = process.env,
  ) {
    this.users = new UserRepo(db);
    this.shops = new ShopRepo(db);
  }

  async getMyApplications(userId: string) {
    const cleanUid = assertUuid36(userId, 'userId');
    const roleLinks = await this.users.listRoles(cleanUid);
    const shops = await this.shops.findByOwner(cleanUid);

    const shopApps = await Promise.all(
      shops.map(async (s) => {
        const docs = await this.db('shop_doc').where({ shop_id: s.id }).orderBy('uploaded_utc', 'desc');
        return {
          ...s,
          docs: docs.map(mapShopDocDto),
        };
      }),
    );

    const driverRow = await this.db('driver_profile').where({ user_id: cleanUid }).first();
    let driverApp: Record<string, unknown> | null = null;
    if (driverRow) {
      const driverId = mapString(pickCol(driverRow, 'id'), 'id');
      const docs = await this.db('driver_doc').where({ driver_id: driverId }).orderBy('uploaded_utc', 'desc');
      driverApp = {
        id: driverId,
        userId: cleanUid,
        vehKind: mapString(pickCol(driverRow, 'veh_kind'), 'veh_kind'),
        vehRegNo: mapOptionalString(pickCol(driverRow, 'veh_reg_no')),
        dlNum: mapOptionalString(pickCol(driverRow, 'dl_num')),
        panMasked: mapOptionalString(pickCol(driverRow, 'pan_masked')),
        bankIfsc: mapOptionalString(pickCol(driverRow, 'bank_ifsc')),
        bankAcctMask: mapOptionalString(pickCol(driverRow, 'bank_acct_mask')),
        upiVpa: mapOptionalString(pickCol(driverRow, 'upi_vpa')),
        cityCode: mapOptionalString(pickCol(driverRow, 'city_code')),
        appState: mapOptionalString(pickCol(driverRow, 'app_state')) ?? 'draft',
        kycState: mapString(pickCol(driverRow, 'kyc_state'), 'kyc_state'),
        isApproved: mapFlag(pickCol(driverRow, 'is_approved')),
        isSusp: mapFlag(pickCol(driverRow, 'is_susp') ?? 0),
        isOnline: mapFlag(pickCol(driverRow, 'is_online')),
        reviewNote: mapOptionalString(pickCol(driverRow, 'review_note')),
        reviewedUtc: mapOptionalUtcIso(pickCol(driverRow, 'reviewed_utc')),
        createdUtc: mapOptionalUtcIso(pickCol(driverRow, 'reviewed_utc')) ?? new Date().toISOString(),
        docs: docs.map(mapDriverDocDto),
      };
    }

    return {
      roles: roleLinks.filter((r) => r.isActive).map((r) => r.roleCode),
      pendingRoles: roleLinks.filter((r) => r.pendActiv).map((r) => r.roleCode),
      shopApps,
      driverApp,
    };
  }

  async upsertShopApplication(userId: string, input: ShopApplicationInput) {
    const cleanUid = assertUuid36(userId, 'userId');
    assertNoAadhaarData(input);

    const storeKind = input.storeKind === 'wholesale' ? 'wholesale' : 'retail';
    const storeName = (input.storeName || '').trim();
    const ownerName = (input.ownerName || '').trim();
    const categoryCode = (input.categoryCode || '').trim() || (storeKind === 'wholesale' ? 'Wholesale FMCG' : 'Kirana & Groceries');
    const addrLine = (input.addrLine || '').trim();
    const pincode = (input.pincode || '').trim();
    if (storeName.length < 3 || storeName.length > 100) {
      throw new AuthError(400, 'INVALID_STORE_NAME', 'Store name must be 3 to 100 characters.');
    }
    if (ownerName.length < 2 || ownerName.length > 80) {
      throw new AuthError(400, 'INVALID_OWNER_NAME', 'Owner name must be 2 to 80 characters.');
    }
    if (addrLine.length < 5) {
      throw new AuthError(400, 'INVALID_ADDRESS', 'Business address must be at least 5 characters.');
    }
    if (!/^[1-9][0-9]{5}$/.test(pincode)) {
      throw new AuthError(400, 'INVALID_PINCODE', 'Pincode must be a valid 6-digit Indian PIN.');
    }

    const billCat = storeKind === 'wholesale' ? 'gst' : (input.billCat === 'gst' ? 'gst' : 'local');
    let cleanGstin: string | null = null;
    let derivedStateCode: string | null = '06';
    if (input.gstinCode && input.gstinCode.trim()) {
      const res = validateGstin(input.gstinCode);
      if (!res.valid || !res.stateCode) {
        throw new AuthError(400, 'INVALID_GSTIN', res.error || 'Invalid GSTIN.');
      }
      cleanGstin = res.normalized;
      derivedStateCode = res.stateCode;
    } else if (billCat === 'gst' && input.submit) {
      throw new AuthError(400, 'GSTIN_REQUIRED', 'GSTIN is required for GST-billed retail shops and wholesalers.');
    }

    let cleanFssai: string | null = null;
    if (input.fssaiCode && input.fssaiCode.trim()) {
      const f = validateFssai(input.fssaiCode);
      if (!f.valid) throw new AuthError(400, 'INVALID_FSSAI', f.error || 'Invalid FSSAI.');
      cleanFssai = f.normalized;
    }

    const kycParsed = parseOptionalKycAndBank(input);
    const user = await this.db('app_user').select('city_code').where({ id: cleanUid }).first();
    const area = await requireCity(this.db, user?.city_code);
    const lat = Number.isFinite(input.latDec) ? Number(input.latDec) : area.lat;
    const lng = Number.isFinite(input.lngDec) ? Number(input.lngDec) : area.lng;
    const resolved = await resolveCity(this.db, lat, lng);
    if (resolved.code !== area.code) throw new AuthError(400, 'CITY_MISMATCH', 'Shop location must be in your selected city.');
    const targetAppState: ApplicationState = input.submit ? 'submitted' : 'draft';
    const targetRole: CanonicalRoleCode = storeKind === 'wholesale' ? 'wholesaler' : 'shopkeeper';

    const saved = await withTransaction(this.db, async (trx) => {
      const owned = await this.shops.findByOwner(cleanUid, trx);
      const existing = owned.find((s) => s.storeKind === storeKind);

      if (existing) {
        assertApplicationTransition({
          from: existing.appState,
          to: targetAppState,
          actor: 'applicant',
          entityKind: 'shop_store',
        });
      }

      const upserted = await this.shops.upsertShop(
        {
          id: existing?.id,
          ownerUserId: cleanUid,
          storeName,
          storeKind,
          billCat,
          gstinCode: cleanGstin,
          stateCode: derivedStateCode,
          fssaiCode: cleanFssai,
          verifyState: targetAppState === 'submitted' ? 'pending' : 'draft',
          appState: targetAppState,
          isSusp: false,
          categoryCode,
          ownerName,
          panMasked: kycParsed.panMasked ?? existing?.panMasked ?? null,
          bankIfsc: kycParsed.bankIfsc ?? existing?.bankIfsc ?? null,
          bankAcctMask: kycParsed.bankAcctMask ?? existing?.bankAcctMask ?? null,
          upiVpa: kycParsed.upiVpa !== undefined ? kycParsed.upiVpa : existing?.upiVpa ?? null,
          adminNote: existing?.appState === 'rejected' ? existing.adminNote : null,
          isOpen: false,
          isDelivNow: false,
          addrLine,
          pincode,
          cityCode: area.code,
          latDec: lat,
          lngDec: lng,
        },
        trx,
      );

      await this.users.requestPendingRole(cleanUid, targetRole, trx);
      await recordOnboardingAudit(trx, {
        actorUserId: cleanUid,
        entityKind: 'shop_store',
        entityId: upserted.id,
        actionCode: input.submit ? 'onboarding.shop_submitted' : 'onboarding.shop_draft',
        payload: { storeKind, billCat, appState: targetAppState },
      });
      return upserted;
    });

    this.sseHub?.emitApplicationUpdated(cleanUid, { kind: 'shop', id: saved.id, appState: saved.appState });
    return saved;
  }

  async upsertDriverApplication(userId: string, input: DriverApplicationInput) {
    const cleanUid = assertUuid36(userId, 'userId');
    assertNoAadhaarData(input);

    const vehKind = ['two_wheeler', 'three_wheeler', 'mini_van'].includes(input.vehKind)
      ? input.vehKind
      : 'two_wheeler';
    const veh = validateVehicleReg(input.vehRegNo);
    if (!veh.valid) throw new AuthError(400, 'INVALID_VEH_REG', veh.error || 'Invalid vehicle registration.');
    const dl = validateDrivingLicence(input.dlNum);
    if (!dl.valid) throw new AuthError(400, 'INVALID_DL_NUM', dl.error || 'Invalid DL number.');

    const kycParsed = parseOptionalKycAndBank(input);
    const targetAppState: ApplicationState = input.submit ? 'submitted' : 'draft';
    const targetKycState = input.submit ? 'pending' : 'draft';
    const user = await this.db('app_user').select('city_code').where({ id: cleanUid }).first();
    const cityCode = (await requireCity(this.db, user?.city_code)).code;

    const driverId = await withTransaction(this.db, async (trx) => {
      const existing = await trx('driver_profile').where({ user_id: cleanUid }).first();
      if (existing) {
        const currentState = (mapOptionalString(pickCol(existing, 'app_state')) ?? 'draft') as ApplicationState;
        assertApplicationTransition({
          from: currentState,
          to: targetAppState,
          actor: 'applicant',
          entityKind: 'driver_profile',
        });
      }

      const rowId = existing ? mapString(pickCol(existing, 'id'), 'id') : newUuid();
      const fields = {
        user_id: cleanUid,
        veh_kind: vehKind,
        veh_reg_no: veh.normalized,
        dl_num: dl.normalized,
        pan_masked: kycParsed.panMasked ?? (existing ? mapOptionalString(pickCol(existing, 'pan_masked')) : null),
        bank_ifsc: kycParsed.bankIfsc ?? (existing ? mapOptionalString(pickCol(existing, 'bank_ifsc')) : null),
        bank_acct_mask: kycParsed.bankAcctMask ?? (existing ? mapOptionalString(pickCol(existing, 'bank_acct_mask')) : null),
        upi_vpa: kycParsed.upiVpa !== undefined ? kycParsed.upiVpa : (existing ? mapOptionalString(pickCol(existing, 'upi_vpa')) : null),
        city_code: cityCode,
        app_state: targetAppState,
        kyc_state: targetKycState,
        is_approved: 0,
        is_susp: 0,
        is_online: 0,
      };
      if (existing) {
        await trx('driver_profile').where({ id: rowId }).update(fields);
      } else {
        await trx('driver_profile').insert({ id: rowId, ...fields });
      }

      await this.users.requestPendingRole(cleanUid, 'driver', trx);
      await recordOnboardingAudit(trx, {
        actorUserId: cleanUid,
        entityKind: 'driver_profile',
        entityId: rowId,
        actionCode: input.submit ? 'onboarding.driver_submitted' : 'onboarding.driver_draft',
        payload: { vehKind, appState: targetAppState },
      });
      return rowId;
    });

    this.sseHub?.emitApplicationUpdated(cleanUid, { kind: 'driver', id: driverId, appState: targetAppState });
    return this.getMyApplications(cleanUid);
  }
}
