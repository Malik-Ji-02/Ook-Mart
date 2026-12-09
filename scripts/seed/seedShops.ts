import type { Knex } from 'knex';
import fs from 'node:fs/promises';
import path from 'node:path';
import { SAMPLE_PLACEHOLDER_PNG } from '../../server/services/onboarding/fileStorage.js';
import { seedTimestamp, uuidV5 } from './prng.js';
import { seedUser, type SeedGeoCenter, type SeededShop } from './seedTypes.js';
import { upsertById, upsertByWhere } from './upsertHelpers.js';
import { makeSyntheticGstin } from './validators.js';

export async function seedUsersAndShops(
  trx: Knex.Transaction,
  center: SeedGeoCenter,
): Promise<{
  adminUserId: string;
  customerIds: string[];
  retailShops: SeededShop[];
  wholesaleShops: SeededShop[];
}> {
  const createdTs = seedTimestamp(0);

  const adminUserId = await seedUser(trx, {
    key: 'admin-1',
    fullName: 'Vikram Admin Testuser',
    phoneE164: '+919000000001',
    emailAddr: 'admin@ookmart.example.test',
    cityCode: center.cityCode,
    roles: ['admin', 'customer'],
    createdOffsetMin: 0,
  });

  const customerNames = [
    'Ananya Testuser', 'Rohan Testuser', 'Meera Testuser', 'Kabir Testuser',
    'Pooja Testuser', 'Arjun Testuser', 'Neha Testuser', 'Sahil Testuser',
    'Kavita Testuser', 'Nikhil Testuser', 'Simran Testuser', 'Deepak Testuser',
  ];
  const customerIds: string[] = [];
  for (let i = 0; i < customerNames.length; i++) {
    const num = String(11 + i).padStart(2, '0');
    const cid = await seedUser(trx, {
      key: `customer-${i + 1}`,
      fullName: customerNames[i],
      phoneE164: `+9190000000${num}`,
      emailAddr: `customer${i + 1}@ookmart.example.test`,
      cityCode: center.cityCode,
      roles: ['customer'],
      createdOffsetMin: 10 + i,
    });
    customerIds.push(cid);
    const token = `OOK-SEED-QR-${String(i + 1).padStart(3, '0')}`;
    await upsertByWhere(
      trx,
      'cust_qr_token',
      { user_id: cid },
      uuidV5(`cust_qr_token:${i + 1}`),
      { user_id: cid, token_code: token, is_active: 1, rotated_utc: seedTimestamp(20 + i) },
      { token_code: token, is_active: 1, rotated_utc: seedTimestamp(20 + i) },
    );

    const addrId = uuidV5(`cust_address:home:${i + 1}`);
    await upsertById(
      trx,
      'cust_address',
      addrId,
      {
        user_id: cid,
        label: 'Home',
        addr_line: `House ${101 + i}, Model Town Sector ${11 + (i % 3)}`,
        pincode: `13210${3 + (i % 4)}`,
        lat_dec: Number((center.lat + (i - 5) * 0.0012).toFixed(6)),
        lng_dec: Number((center.lng + (i - 5) * 0.0011).toFixed(6)),
        is_default: 1,
        created_utc: seedTimestamp(25 + i),
        updated_utc: seedTimestamp(25 + i),
      },
      {
        addr_line: `House ${101 + i}, Model Town Sector ${11 + (i % 3)}`,
        pincode: `13210${3 + (i % 4)}`,
        is_default: 1,
        updated_utc: seedTimestamp(25 + i),
      },
    );
  }

  const retailSpecs: Array<{
    name: string; ownerName: string; billCat: 'local' | 'gst'; state: string;
    verify: 'verified' | 'pending' | 'rejected' | 'suspended';
    appState: 'approved' | 'submitted' | 'rejected' | 'suspended';
    isSusp?: boolean; adminNote?: string | null;
    open: boolean; deliv: boolean; ownOnly: boolean;
    feePaise: number; minOrderPaise: number; dLat: number; dLng: number;
  }> = [
    { name: 'Verma Kirana & General Store', ownerName: 'Ramesh Testuser', billCat: 'gst', state: '06', verify: 'verified', appState: 'approved', open: true, deliv: true, ownOnly: false, feePaise: 2500, minOrderPaise: 19900, dLat: 0.002, dLng: 0.002 },
    { name: 'Sharma Provision Emporium', ownerName: 'Suresh Testuser', billCat: 'gst', state: '06', verify: 'verified', appState: 'approved', open: true, deliv: true, ownOnly: true, feePaise: 2000, minOrderPaise: 14900, dLat: -0.003, dLng: 0.004 },
    { name: 'Gupta Corner Mart', ownerName: 'Mukesh Testuser', billCat: 'local', state: '06', verify: 'verified', appState: 'approved', open: true, deliv: true, ownOnly: false, feePaise: 1500, minOrderPaise: 10000, dLat: 0.005, dLng: -0.002 },
    { name: 'Aggarwal Daily Needs', ownerName: 'Rajeev Testuser', billCat: 'local', state: '06', verify: 'verified', appState: 'approved', open: true, deliv: false, ownOnly: false, feePaise: 0, minOrderPaise: 0, dLat: -0.006, dLng: -0.004 },
    { name: 'Bansal Super Bazaar', ownerName: 'Harish Testuser', billCat: 'gst', state: '06', verify: 'verified', appState: 'approved', open: false, deliv: false, ownOnly: false, feePaise: 3000, minOrderPaise: 25000, dLat: 0.008, dLng: 0.006 },
    { name: 'Jain Interstate Grocers', ownerName: 'Pankaj Testuser', billCat: 'gst', state: '07', verify: 'verified', appState: 'approved', open: true, deliv: true, ownOnly: false, feePaise: 3500, minOrderPaise: 29900, dLat: -0.009, dLng: 0.007 },
    { name: 'Kaur Fresh & Pantry', ownerName: 'Harpreet Testuser', billCat: 'local', state: '06', verify: 'pending', appState: 'submitted', open: true, deliv: true, ownOnly: true, feePaise: 2000, minOrderPaise: 15000, dLat: 0.011, dLng: -0.006 },
    { name: 'Yadav Family Mart', ownerName: 'Manoj Testuser', billCat: 'gst', state: '06', verify: 'pending', appState: 'submitted', open: false, deliv: false, ownOnly: false, feePaise: 2500, minOrderPaise: 20000, dLat: -0.012, dLng: -0.008 },
    { name: 'Mittal Rejected Traders', ownerName: 'Devendra Testuser', billCat: 'local', state: '06', verify: 'rejected', appState: 'rejected', adminNote: 'Sample rejection: storefront photo unclear', open: false, deliv: false, ownOnly: false, feePaise: 2000, minOrderPaise: 15000, dLat: 0.013, dLng: 0.009 },
    { name: 'Malhotra Suspended Mart', ownerName: 'Sanjay Testuser', billCat: 'gst', state: '06', verify: 'suspended', appState: 'suspended', isSusp: true, adminNote: 'Sample suspension pending FSSAI renewal', open: false, deliv: false, ownOnly: false, feePaise: 2000, minOrderPaise: 15000, dLat: -0.014, dLng: 0.009 },
  ];

  const seedStorageDir = path.resolve(process.cwd(), process.env.PRIVATE_UPLOAD_DIR || '.private_uploads', 'seed');
  await fs.mkdir(seedStorageDir, { recursive: true });

  const retailShops: SeededShop[] = [];
  for (let i = 0; i < retailSpecs.length; i++) {
    const sp = retailSpecs[i];
    const ownerId = await seedUser(trx, {
      key: `retail-owner-${i + 1}`,
      fullName: sp.ownerName,
      phoneE164: `+9190000000${31 + i}`,
      emailAddr: `shopkeeper${i + 1}@ookmart.example.test`,
      cityCode: center.cityCode,
      roles: sp.appState === 'approved' || sp.appState === 'suspended' ? (i === 0 ? ['shopkeeper', 'customer'] : ['shopkeeper']) : ['customer'],
      pendingRoles: sp.appState === 'approved' || sp.appState === 'suspended' ? [] : ['shopkeeper'],
      createdOffsetMin: 40 + i,
    });
    const shopId = uuidV5(`shop_store:retail-${i + 1}`);
    const gstin = sp.billCat === 'gst' ? makeSyntheticGstin(sp.state, String(1001 + i)) : null;
    const lat = Number((center.lat + sp.dLat).toFixed(6));
    const lng = Number((center.lng + sp.dLng).toFixed(6));
    const prefixCode = `S${i + 1}`;
    const panMasked = `XXXXXX${String(1001 + i)}A`;
    const acctMask = `XXXX${String(4001 + i)}`;

    await upsertById(
      trx,
      'shop_store',
      shopId,
      {
        owner_user_id: ownerId, store_name: sp.name, store_kind: 'retail', bill_cat: sp.billCat,
        gstin_code: gstin, state_code: sp.state, fssai_code: `10825001000${101 + i}`,
        verify_state: sp.verify, app_state: sp.appState, is_susp: sp.isSusp ? 1 : 0,
        category_code: 'Kirana & Groceries', owner_name: sp.ownerName, pan_masked: panMasked,
        bank_ifsc: 'HDFC0001042', bank_acct_mask: acctMask, admin_note: sp.adminNote ?? null,
        reviewed_by: sp.appState === 'submitted' ? null : adminUserId,
        reviewed_utc: sp.appState === 'submitted' ? null : createdTs,
        is_open: sp.open ? 1 : 0, is_deliv_now: sp.deliv ? 1 : 0,
        own_deliv_only: sp.ownOnly ? 1 : 0, min_deliv_fee_paise: sp.feePaise, min_order_paise: sp.minOrderPaise,
        upi_vpa: `ookmartshop${i + 1}@okaxis`, deliv_gst_bps: 0,
        city_code: center.cityCode, addr_line: `Seed Market Block ${i + 1}, Sector ${11 + (i % 5)}`,
        pincode: `13210${3 + (i % 4)}`, lat_dec: lat, lng_dec: lng, created_utc: createdTs, updated_utc: createdTs,
      },
      {
        store_name: sp.name, bill_cat: sp.billCat, gstin_code: gstin, state_code: sp.state,
        verify_state: sp.verify, app_state: sp.appState, is_susp: sp.isSusp ? 1 : 0,
        category_code: 'Kirana & Groceries', owner_name: sp.ownerName, pan_masked: panMasked,
        bank_ifsc: 'HDFC0001042', bank_acct_mask: acctMask, admin_note: sp.adminNote ?? null,
        is_open: sp.open ? 1 : 0, is_deliv_now: sp.deliv ? 1 : 0,
        own_deliv_only: sp.ownOnly ? 1 : 0, min_deliv_fee_paise: sp.feePaise,
        min_order_paise: sp.minOrderPaise, upi_vpa: `ookmartshop${i + 1}@okaxis`, deliv_gst_bps: 0,
        lat_dec: lat, lng_dec: lng, updated_utc: createdTs,
      },
    );

    const shopDocKey = `seed/shop-${i + 1}-fssai.png`;
    await fs.writeFile(path.join(seedStorageDir, `shop-${i + 1}-fssai.png`), SAMPLE_PLACEHOLDER_PNG);
    await upsertById(
      trx, 'shop_doc', uuidV5(`shop_doc:${shopId}:fssai_cert`),
      {
        shop_id: shopId, doc_kind: 'fssai_cert', masked_ref: `10825001000${101 + i}`,
        obj_key: shopDocKey, mime_type: 'image/png', byte_size: SAMPLE_PLACEHOLDER_PNG.length,
        expires_utc: new Date('2028-06-01T00:00:00.000Z'),
        rev_state: sp.appState === 'rejected' ? 'rejected' : sp.appState === 'submitted' ? 'pending' : 'approved',
        reviewer_id: sp.appState === 'submitted' ? null : adminUserId,
        reviewed_utc: sp.appState === 'submitted' ? null : createdTs,
        reject_reason: sp.appState === 'rejected' ? 'Sample rejection: blurry scan' : null,
        uploaded_utc: createdTs,
      },
      { obj_key: shopDocKey, mime_type: 'image/png', byte_size: SAMPLE_PLACEHOLDER_PNG.length },
    );

    await upsertByWhere(
      trx, 'shop_inv_seq', { shop_id: shopId, fy_code: '2627' },
      uuidV5(`shop_inv_seq:${shopId}:2627`),
      { shop_id: shopId, fy_code: '2627', prefix_code: prefixCode, last_seq: 0 },
      { prefix_code: prefixCode },
    );

    const tiers: Array<[string, number, number, number]> = [
      ['bronze', 1, 0, 0], ['silver', 2, 100000, 200], ['gold', 3, 300000, 500],
      ['diamond', 4, 750000, 750], ['platinum', 5, 1500000, 1000],
    ];
    for (const [code, rank, minSpend, discBps] of tiers) {
      await upsertByWhere(
        trx, 'shop_tier_cfg', { shop_id: shopId, tier_code: code },
        uuidV5(`shop_tier_cfg:${shopId}:${code}`),
        { shop_id: shopId, tier_code: code, tier_rank: rank, min_spend_paise: minSpend, disc_bps: discBps, updated_utc: createdTs },
        { min_spend_paise: minSpend, disc_bps: discBps, updated_utc: createdTs },
      );
    }

    retailShops.push({
      id: shopId, ownerUserId: ownerId, storeName: sp.name, storeKind: 'retail',
      billCat: sp.billCat, gstinCode: gstin, stateCode: sp.state, prefixCode, lat, lng,
    });
  }

  const tierAssignments: Array<[number, number, string, number, number, boolean, string | null]> = [
    [0, 0, 'gold', 360000, 360, false, null],
    [0, 1, 'platinum', 420000, 820, true, 'Long-standing neighbourhood family override'],
    [0, 3, 'silver', 150000, 150, false, null],
    [1, 0, 'silver', 180000, 180, false, null],
    [1, 4, 'diamond', 500000, 500, true, 'Festival bulk buyer VIP override'],
    [2, 2, 'bronze', 45000, 45, false, null],
  ];
  for (const [sIdx, cIdx, tierCode, spend, pts, ovrd, reason] of tierAssignments) {
    const shopId = retailShops[sIdx].id;
    const custId = customerIds[cIdx];
    await upsertByWhere(
      trx, 'shop_cust_tier', { shop_id: shopId, cust_user_id: custId },
      uuidV5(`shop_cust_tier:${shopId}:${custId}`),
      { shop_id: shopId, cust_user_id: custId, tier_code: tierCode, total_spend_paise: spend, points_bal: pts, is_manual_ovrd: ovrd ? 1 : 0, ovrd_reason: reason, updated_utc: createdTs },
      { tier_code: tierCode, total_spend_paise: spend, points_bal: pts, is_manual_ovrd: ovrd ? 1 : 0, ovrd_reason: reason, updated_utc: createdTs },
    );
  }

  const wholesaleSpecs = [
    { name: 'Bharat Wholesale Traders', owner: 'Bharat Testuser', state: '06', dLat: 0.025, dLng: 0.018 },
    { name: 'Kisan Agro Mills Depot', owner: 'Satpal Testuser', state: '06', dLat: -0.022, dLng: -0.019 },
    { name: 'NCR FMCG Factory Hub', owner: 'Alok Testuser', state: '07', dLat: 0.031, dLng: -0.015 },
  ];
  const wholesaleShops: SeededShop[] = [];
  for (let i = 0; i < wholesaleSpecs.length; i++) {
    const ws = wholesaleSpecs[i];
    const ownerId = await seedUser(trx, {
      key: `ws-owner-${i + 1}`, fullName: ws.owner, phoneE164: `+9190000000${41 + i}`,
      emailAddr: `wholesaler${i + 1}@ookmart.example.test`, cityCode: center.cityCode, roles: ['wholesaler'], createdOffsetMin: 60 + i,
    });
    const shopId = uuidV5(`shop_store:wholesale-${i + 1}`);
    const gstin = makeSyntheticGstin(ws.state, String(2001 + i));
    const lat = Number((center.lat + ws.dLat).toFixed(6));
    const lng = Number((center.lng + ws.dLng).toFixed(6));
    const prefixCode = `W${i + 1}`;

    await upsertById(
      trx, 'shop_store', shopId,
      {
        owner_user_id: ownerId, store_name: ws.name, store_kind: 'wholesale', bill_cat: 'gst',
        gstin_code: gstin, state_code: ws.state, fssai_code: `10026002000${201 + i}`,
        verify_state: 'verified', app_state: 'approved', is_susp: 0,
        category_code: 'Wholesale FMCG', owner_name: ws.owner,
        is_open: 1, is_deliv_now: 1, own_deliv_only: 1, min_deliv_fee_paise: 15000, min_order_paise: 250000,
        city_code: center.cityCode, addr_line: `Seed Industrial Estate Plot ${10 + i}`, pincode: `13210${7 + i}`,
        lat_dec: lat, lng_dec: lng, created_utc: createdTs, updated_utc: createdTs,
      },
      { store_name: ws.name, gstin_code: gstin, state_code: ws.state, app_state: 'approved', is_susp: 0, lat_dec: lat, lng_dec: lng, updated_utc: createdTs },
    );

    await upsertByWhere(
      trx, 'shop_inv_seq', { shop_id: shopId, fy_code: '2627' },
      uuidV5(`shop_inv_seq:${shopId}:2627`),
      { shop_id: shopId, fy_code: '2627', prefix_code: prefixCode, last_seq: 0 },
      { prefix_code: prefixCode },
    );

    wholesaleShops.push({
      id: shopId, ownerUserId: ownerId, storeName: ws.name, storeKind: 'wholesale',
      billCat: 'gst', gstinCode: gstin, stateCode: ws.state, prefixCode, lat, lng,
    });
  }

  return { adminUserId, customerIds, retailShops, wholesaleShops };
}
