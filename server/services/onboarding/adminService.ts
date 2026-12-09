import type { Knex } from 'knex';
import { withTransaction } from '../../db/knex.js';
import {
  assertUuid36,
  mapFlag,
  mapNumber,
  mapOptionalString,
  mapOptionalUtcIso,
  mapString,
  parseDbTimestampToUtcIso,
  pickCol,
} from '../../db/rowMapper.js';
import type { ApplicationState, CanonicalRoleCode } from '../../repositories/interfaces.js';
import { ShopRepo } from '../../repositories/ShopRepo.js';
import { UserRepo } from '../../repositories/UserRepo.js';
import { AuthError } from '../otpService.js';
import type { SseHub } from '../sseHub.js';
import { mapDriverDocDto, mapShopDocDto } from './onboardingDocService.js';
import { assertApplicationTransition, recordOnboardingAudit } from './onboardingStateMachine.js';
import { validateGstin } from './validators.js';

export class AdminService {
  private readonly users: UserRepo;
  private readonly shops: ShopRepo;

  constructor(
    private readonly db: Knex,
    private readonly sseHub?: SseHub,
  ) {
    this.users = new UserRepo(db);
    this.shops = new ShopRepo(db);
  }

  private async countTable(table: string, where?: Record<string, unknown>): Promise<number> {
    const q = this.db(table).count({ cnt: '*' });
    if (where) q.where(where);
    const row = await q.first();
    return mapNumber(pickCol(row as Record<string, unknown>, 'cnt'), `${table}.cnt`, { isInteger: true });
  }

  async getOverviewCounts() {
    const [
      pendingShops,
      pendingWholesalers,
      pendingDrivers,
      approvedShops,
      suspendedShops,
      approvedDrivers,
      suspendedDrivers,
      totalUsers,
      openCatalogReports,
    ] = await Promise.all([
      this.countTable('shop_store', { store_kind: 'retail', app_state: 'submitted' }),
      this.countTable('shop_store', { store_kind: 'wholesale', app_state: 'submitted' }),
      this.countTable('driver_profile', { app_state: 'submitted' }),
      this.countTable('shop_store', { app_state: 'approved', is_susp: 0 }),
      this.countTable('shop_store', { is_susp: 1 }),
      this.countTable('driver_profile', { app_state: 'approved', is_susp: 0 }),
      this.countTable('driver_profile', { is_susp: 1 }),
      this.countTable('app_user'),
      this.countTable('audit_event', { action_code: 'catalog.report' }),
    ]);

    return {
      pendingShops,
      pendingWholesalers,
      pendingDrivers,
      approvedShops,
      suspendedShops,
      approvedDrivers,
      suspendedDrivers,
      totalUsers,
      openCatalogReports,
    };
  }

  async listApplications(stateFilter?: string) {
    const shopQ = this.db('shop_store as s')
      .join('app_user as u', 's.owner_user_id', 'u.id')
      .select(
        's.id',
        's.owner_user_id',
        's.store_name',
        's.store_kind',
        's.bill_cat',
        's.gstin_code',
        's.state_code',
        's.fssai_code',
        's.category_code',
        's.owner_name',
        's.pan_masked',
        's.bank_ifsc',
        's.bank_acct_mask',
        's.app_state',
        's.verify_state',
        's.is_susp',
        's.admin_note',
        's.city_code',
        's.addr_line',
        's.pincode',
        's.created_utc',
        'u.full_name as user_name',
        'u.phone_e164 as user_phone',
      )
      .orderBy('s.created_utc', 'desc');
    if (stateFilter && stateFilter !== 'all') {
      shopQ.where('s.app_state', stateFilter);
    }

    const drvQ = this.db('driver_profile as d')
      .join('app_user as u', 'd.user_id', 'u.id')
      .select(
        'd.id',
        'd.user_id',
        'd.veh_kind',
        'd.veh_reg_no',
        'd.dl_num',
        'd.pan_masked',
        'd.bank_ifsc',
        'd.bank_acct_mask',
        'd.city_code',
        'd.app_state',
        'd.kyc_state',
        'd.is_approved',
        'd.is_susp',
        'd.is_online',
        'd.review_note',
        'u.created_utc',
        'u.full_name as user_name',
        'u.phone_e164 as user_phone',
      )
      .orderBy('u.created_utc', 'desc');
    if (stateFilter && stateFilter !== 'all') {
      drvQ.where('d.app_state', stateFilter);
    }

    const [shopRows, drvRows] = await Promise.all([shopQ, drvQ]);

    const shopsOut = shopRows.map((r) => ({
      kind: 'shop' as const,
      id: mapString(pickCol(r, 'id'), 'id'),
      ownerUserId: mapString(pickCol(r, 'owner_user_id'), 'owner_user_id'),
      storeName: mapString(pickCol(r, 'store_name'), 'store_name'),
      storeKind: mapString(pickCol(r, 'store_kind'), 'store_kind'),
      billCat: mapString(pickCol(r, 'bill_cat'), 'bill_cat'),
      gstinCode: mapOptionalString(pickCol(r, 'gstin_code')),
      stateCode: mapOptionalString(pickCol(r, 'state_code')),
      fssaiCode: mapOptionalString(pickCol(r, 'fssai_code')),
      categoryCode: mapOptionalString(pickCol(r, 'category_code')),
      ownerName: mapOptionalString(pickCol(r, 'owner_name')) || mapString(pickCol(r, 'user_name'), 'user_name'),
      userPhone: mapString(pickCol(r, 'user_phone'), 'user_phone'),
      panMasked: mapOptionalString(pickCol(r, 'pan_masked')),
      bankIfsc: mapOptionalString(pickCol(r, 'bank_ifsc')),
      bankAcctMask: mapOptionalString(pickCol(r, 'bank_acct_mask')),
      appState: mapOptionalString(pickCol(r, 'app_state')) ?? 'draft',
      verifyState: mapString(pickCol(r, 'verify_state'), 'verify_state'),
      isSusp: mapFlag(pickCol(r, 'is_susp') ?? 0),
      adminNote: mapOptionalString(pickCol(r, 'admin_note')),
      addrLine: mapOptionalString(pickCol(r, 'addr_line')),
      pincode: mapOptionalString(pickCol(r, 'pincode')),
      createdUtc: parseDbTimestampToUtcIso(pickCol(r, 'created_utc')),
    }));

    const driversOut = drvRows.map((r) => ({
      kind: 'driver' as const,
      id: mapString(pickCol(r, 'id'), 'id'),
      userId: mapString(pickCol(r, 'user_id'), 'user_id'),
      fullName: mapString(pickCol(r, 'user_name'), 'user_name'),
      userPhone: mapString(pickCol(r, 'user_phone'), 'user_phone'),
      vehKind: mapString(pickCol(r, 'veh_kind'), 'veh_kind'),
      vehRegNo: mapOptionalString(pickCol(r, 'veh_reg_no')),
      dlNum: mapOptionalString(pickCol(r, 'dl_num')),
      panMasked: mapOptionalString(pickCol(r, 'pan_masked')),
      bankIfsc: mapOptionalString(pickCol(r, 'bank_ifsc')),
      bankAcctMask: mapOptionalString(pickCol(r, 'bank_acct_mask')),
      cityCode: mapOptionalString(pickCol(r, 'city_code')),
      appState: mapOptionalString(pickCol(r, 'app_state')) ?? 'draft',
      kycState: mapString(pickCol(r, 'kyc_state'), 'kyc_state'),
      isApproved: mapFlag(pickCol(r, 'is_approved')),
      isSusp: mapFlag(pickCol(r, 'is_susp') ?? 0),
      isOnline: mapFlag(pickCol(r, 'is_online')),
      reviewNote: mapOptionalString(pickCol(r, 'review_note')),
      createdUtc: parseDbTimestampToUtcIso(pickCol(r, 'created_utc')),
    }));

    return { shops: shopsOut, drivers: driversOut };
  }

  async getApplicationDetail(kind: 'shop' | 'driver', id: string) {
    const cleanId = assertUuid36(id, 'id');
    if (kind === 'shop') {
      const shop = await this.shops.findById(cleanId);
      if (!shop) throw new AuthError(404, 'SHOP_NOT_FOUND', 'Shop application not found.');
      const owner = await this.users.findById(shop.ownerUserId);
      const docs = await this.db('shop_doc').where({ shop_id: cleanId }).orderBy('uploaded_utc', 'desc');
      return { kind: 'shop' as const, shop, owner, docs: docs.map(mapShopDocDto) };
    }

    const row = await this.db('driver_profile').where({ id: cleanId }).first();
    if (!row) throw new AuthError(404, 'DRIVER_NOT_FOUND', 'Driver profile not found.');
    const userId = mapString(pickCol(row, 'user_id'), 'user_id');
    const owner = await this.users.findById(userId);
    const docs = await this.db('driver_doc').where({ driver_id: cleanId }).orderBy('uploaded_utc', 'desc');
    return {
      kind: 'driver' as const,
      driver: {
        id: cleanId,
        userId,
        vehKind: mapString(pickCol(row, 'veh_kind'), 'veh_kind'),
        vehRegNo: mapOptionalString(pickCol(row, 'veh_reg_no')),
        dlNum: mapOptionalString(pickCol(row, 'dl_num')),
        panMasked: mapOptionalString(pickCol(row, 'pan_masked')),
        bankIfsc: mapOptionalString(pickCol(row, 'bank_ifsc')),
        bankAcctMask: mapOptionalString(pickCol(row, 'bank_acct_mask')),
        upiVpa: mapOptionalString(pickCol(row, 'upi_vpa')),
        cityCode: mapOptionalString(pickCol(row, 'city_code')),
        appState: mapOptionalString(pickCol(row, 'app_state')) ?? 'draft',
        kycState: mapString(pickCol(row, 'kyc_state'), 'kyc_state'),
        isApproved: mapFlag(pickCol(row, 'is_approved')),
        isSusp: mapFlag(pickCol(row, 'is_susp') ?? 0),
        isOnline: mapFlag(pickCol(row, 'is_online')),
        reviewNote: mapOptionalString(pickCol(row, 'review_note')),
        reviewedUtc: mapOptionalUtcIso(pickCol(row, 'reviewed_utc')),
      },
      owner,
      docs: docs.map(mapDriverDocDto),
    };
  }
}
