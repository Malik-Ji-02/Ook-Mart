import type { Knex } from 'knex';

export type CanonicalRoleCode = 'customer' | 'shopkeeper' | 'driver' | 'wholesaler' | 'admin';
export type StoreKind = 'retail' | 'wholesale';
export type BillCategory = 'local' | 'gst';
export type VerifyState = 'draft' | 'pending' | 'verified' | 'rejected' | 'suspended';
export type ApplicationState = 'draft' | 'submitted' | 'approved' | 'rejected' | 'suspended';

export interface UserRecord {
  id: string;
  fullName: string;
  phoneE164: string;
  emailAddr: string | null;
  cityCode: string | null;
  isActive: boolean;
  createdUtc: string;
  updatedUtc: string;
}

export interface UserRoleLinkRecord {
  id: string;
  userId: string;
  roleCode: CanonicalRoleCode;
  isActive: boolean;
  pendActiv: boolean;
  createdUtc: string;
}

export interface ShopStoreRecord {
  id: string;
  ownerUserId: string;
  storeName: string;
  storeKind: StoreKind;
  billCat: BillCategory;
  gstinCode: string | null;
  stateCode: string | null;
  fssaiCode: string | null;
  verifyState: VerifyState;
  appState: ApplicationState;
  isSusp: boolean;
  categoryCode: string | null;
  ownerName: string | null;
  panMasked: string | null;
  bankIfsc: string | null;
  bankAcctMask: string | null;
  adminNote: string | null;
  reviewedBy: string | null;
  reviewedUtc: string | null;
  isOpen: boolean;
  isDelivNow: boolean;
  ownDelivOnly: boolean;
  minDelivFeePaise: number;
  minOrderPaise: number;
  upiVpa: string | null;
  delivGstBps: number;
  delivRadM?: number;
  cityCode: string | null;
  addrLine: string | null;
  pincode: string | null;
  latDec: number;
  lngDec: number;
  createdUtc: string;
  updatedUtc: string;
}

export interface UpsertUserInput {
  id?: string;
  fullName: string;
  phoneE164: string;
  emailAddr?: string | null;
  cityCode?: string | null;
  isActive?: boolean;
}

export interface UpsertShopInput {
  id?: string;
  ownerUserId: string;
  storeName: string;
  storeKind: StoreKind;
  billCat: BillCategory;
  gstinCode?: string | null;
  stateCode?: string | null;
  fssaiCode?: string | null;
  verifyState?: VerifyState;
  appState?: ApplicationState;
  isSusp?: boolean;
  categoryCode?: string | null;
  ownerName?: string | null;
  panMasked?: string | null;
  bankIfsc?: string | null;
  bankAcctMask?: string | null;
  adminNote?: string | null;
  reviewedBy?: string | null;
  reviewedUtc?: string | null;
  isOpen?: boolean;
  isDelivNow?: boolean;
  ownDelivOnly?: boolean;
  minDelivFeePaise?: number;
  minOrderPaise?: number;
  upiVpa?: string | null;
  delivGstBps?: number;
  delivRadM?: number;
  cityCode?: string | null;
  addrLine?: string | null;
  pincode?: string | null;
  latDec: number;
  lngDec: number;
}

export interface BoundingBoxQuery {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
  openOnly?: boolean;
}

export interface IUserRepo {
  findById(id: string, trx?: Knex.Transaction): Promise<UserRecord | null>;
  findByPhone(phoneE164: string, trx?: Knex.Transaction): Promise<UserRecord | null>;
  upsertUser(input: UpsertUserInput, trx?: Knex.Transaction): Promise<UserRecord>;
  listRoles(userId: string, trx?: Knex.Transaction): Promise<UserRoleLinkRecord[]>;
  grantRole(userId: string, roleCode: CanonicalRoleCode, trx?: Knex.Transaction): Promise<UserRoleLinkRecord>;
  requestPendingRole(userId: string, roleCode: CanonicalRoleCode, trx?: Knex.Transaction): Promise<UserRoleLinkRecord>;
  activateRole(userId: string, roleCode: CanonicalRoleCode, trx?: Knex.Transaction): Promise<UserRoleLinkRecord>;
  setRoleActive(userId: string, roleCode: CanonicalRoleCode, isActive: boolean, trx?: Knex.Transaction): Promise<void>;
}

export interface IShopRepo {
  findById(id: string, trx?: Knex.Transaction): Promise<ShopStoreRecord | null>;
  findByOwner(ownerUserId: string, trx?: Knex.Transaction): Promise<ShopStoreRecord[]>;
  upsertShop(input: UpsertShopInput, trx?: Knex.Transaction): Promise<ShopStoreRecord>;
  findRetailInBoundingBox(query: BoundingBoxQuery, trx?: Knex.Transaction): Promise<ShopStoreRecord[]>;
  findWholesaleStores(trx?: Knex.Transaction): Promise<ShopStoreRecord[]>;
  updateOperationalStatus(
    shopId: string,
    patch: { isOpen?: boolean; isDelivNow?: boolean },
    trx?: Knex.Transaction,
  ): Promise<ShopStoreRecord | null>;
}

// Forward domain contracts implemented in their respective work packages (WP-5 through WP-9).
export interface IInventoryRepo {
  readonly domain: 'inventory';
  findByShopId(shopId: string, trx?: Knex.Transaction): Promise<unknown[]>;
}

export interface ICatalogRepo {
  readonly domain: 'catalog';
  findByBarcodeOrNormKey(params: { barcodeEan?: string | null; normBrand: string; normName: string; normQty: string; normUnit: string }, trx?: Knex.Transaction): Promise<unknown | null>;
}

export interface IBillRepo {
  readonly domain: 'billing';
  findBillById(billId: string, trx?: Knex.Transaction): Promise<unknown | null>;
}

export interface IDeliveryRepo {
  readonly domain: 'delivery';
  findJobByBillId(billId: string, trx?: Knex.Transaction): Promise<unknown | null>;
}

export interface IWholesaleRepo {
  readonly domain: 'wholesale';
  findOrderById(orderId: string, trx?: Knex.Transaction): Promise<unknown | null>;
}

export interface ITierRepo {
  readonly domain: 'tiers';
  listShopTiers(shopId: string, trx?: Knex.Transaction): Promise<unknown[]>;
}

export interface IAuditRepo {
  readonly domain: 'audit';
  recordEvent(event: { actorUserId?: string | null; entityKind: string; entityId: string; actionCode: string; payloadJson?: string | null }, trx?: Knex.Transaction): Promise<void>;
}
