import type { Knex } from 'knex';
import { pickCol } from '../../server/db/rowMapper.js';
import { buildSeedCatalog, type SeedCatalogItem } from './catalogData.js';
import { createSeedRng, randInt, seedTimestamp, uuidV5 } from './prng.js';
import {
  seedUser,
  type SeedGeoCenter,
  type SeededInventoryRow,
  type SeededShop,
} from './seedTypes.js';
import { upsertById, upsertByWhere } from './upsertHelpers.js';

export async function seedDriversAndCatalog(
  trx: Knex.Transaction,
  center: SeedGeoCenter,
  adminUserId: string,
  retailShops: SeededShop[],
  wholesaleShops: SeededShop[],
): Promise<{
  driverProfileIds: string[];
  catalog: SeedCatalogItem[];
  inventoryByShop: Map<string, SeededInventoryRow[]>;
}> {
  const rng = createSeedRng('ookmart-entities-v1');
  const createdTs = seedTimestamp(0);

  const driverSpecs: Array<{
    name: string; kyc: 'approved' | 'pending' | 'rejected'; approved: boolean; online: boolean;
    vehKind: string; reg: string; docState: 'approved' | 'pending' | 'rejected';
    dlExpired: boolean; note: string | null;
  }> = [
    { name: 'Vikas Driver Testuser', kyc: 'approved', approved: true, online: true, vehKind: 'two_wheeler', reg: 'HR06AB1001', docState: 'approved', dlExpired: false, note: null },
    { name: 'Raju Driver Testuser', kyc: 'approved', approved: true, online: false, vehKind: 'two_wheeler', reg: 'HR06AB1002', docState: 'approved', dlExpired: false, note: null },
    { name: 'Sunil Driver Testuser', kyc: 'approved', approved: true, online: false, vehKind: 'three_wheeler', reg: 'HR06AB1003', docState: 'approved', dlExpired: true, note: 'DL expired before NOW_UTC; online toggle gated by request-time check' },
    { name: 'Aman Driver Testuser', kyc: 'pending', approved: false, online: false, vehKind: 'two_wheeler', reg: 'HR06AB1004', docState: 'pending', dlExpired: false, note: null },
    { name: 'Tarun Driver Testuser', kyc: 'rejected', approved: false, online: false, vehKind: 'mini_van', reg: 'HR06AB1005', docState: 'rejected', dlExpired: false, note: 'Seeded rejection: blurry RC scan' },
    { name: 'Karan Driver Testuser', kyc: 'approved', approved: true, online: true, vehKind: 'two_wheeler', reg: 'HR06AB1006', docState: 'approved', dlExpired: false, note: null },
  ];

  const driverProfileIds: string[] = [];
  const validExp = new Date('2028-06-01T00:00:00.000Z');
  const pastExp = new Date('2026-06-01T00:00:00.000Z');

  for (let i = 0; i < driverSpecs.length; i++) {
    const dr = driverSpecs[i];
    const uid = await seedUser(trx, {
      key: `driver-${i + 1}`, fullName: dr.name, phoneE164: `+9190000000${51 + i}`,
      emailAddr: `driver${i + 1}@ookmart.example.test`, cityCode: center.cityCode, roles: ['driver'], createdOffsetMin: 80 + i,
    });
    const drvId = await upsertByWhere(
      trx, 'driver_profile', { user_id: uid }, uuidV5(`driver_profile:${i + 1}`),
      {
        user_id: uid, veh_kind: dr.vehKind, veh_reg_no: dr.reg, kyc_state: dr.kyc,
        is_approved: dr.approved ? 1 : 0, is_online: dr.online ? 1 : 0,
        last_lat: Number((center.lat + (i - 2) * 0.003).toFixed(6)),
        last_lng: Number((center.lng + (i - 3) * 0.0025).toFixed(6)),
        last_ping_utc: dr.online ? seedTimestamp(120 + i) : null,
        reviewed_by: dr.kyc === 'pending' ? null : adminUserId, review_note: dr.note,
      },
      { kyc_state: dr.kyc, is_approved: dr.approved ? 1 : 0, is_online: dr.online ? 1 : 0, review_note: dr.note },
    );
    driverProfileIds.push(drvId);

    const docs: Array<[string, string | null, Date | null]> = [
      ['dl', `HR06-DL-000${i + 1}`, dr.dlExpired ? pastExp : validExp],
      ['rc', dr.reg, validExp],
      ['insurance', `INS-SEED-00${i + 1}`, validExp],
      ['pan_mask', `XXXXX000${i + 1}X`, null],
      ['aadhaar_mask', `XXXX-XXXX-000${i + 1}`, null],
    ];
    for (const [kind, ref, exp] of docs) {
      await upsertById(
        trx, 'driver_doc', uuidV5(`driver_doc:${drvId}:${kind}`),
        {
          driver_id: drvId, doc_kind: kind, masked_ref: ref,
          obj_key: `private_docs/drivers/driver${i + 1}/${kind}.pdf`,
          expires_utc: exp, verify_state: dr.docState, uploaded_utc: seedTimestamp(90 + i),
        },
        { expires_utc: exp, verify_state: dr.docState },
      );
    }
  }

  const catalog = buildSeedCatalog();
  for (const item of catalog) {
    const existing = await trx('global_catalog').select('id').where({ barcode_ean: item.barcodeEan }).first();
    const rowId = existing ? String(pickCol(existing, 'id')) : item.id;
    item.id = rowId;
    await upsertById(
      trx, 'global_catalog', rowId,
      {
        barcode_ean: item.barcodeEan, item_name: item.itemName, brand_name: item.brandName,
        pack_qty: item.packQty, pack_unit: item.packUnit, norm_name: item.normName,
        norm_brand: item.normBrand, norm_qty: item.normQty, norm_unit: item.normUnit,
        verify_state: item.verifyState, category_code: item.categoryCode, hsn_code: item.hsnCode,
        gst_bps: item.gstBps, fssai_code: item.fssaiCode, mfg_name: item.mfgName,
        cert_json: item.certJson, ingred_json: item.ingredJson, qual_evidence: item.qualEvidence,
        source_ref: item.sourceRef, ground_html: null, enrich_src: item.enrichSrc, created_utc: createdTs,
      },
      { ground_html: null, verify_state: item.verifyState },
    );
  }

  const inventoryByShop = new Map<string, SeededInventoryRow[]>();
  const retailCatalog = catalog.filter((c) => !c.isWholesaleCase);
  const wholesaleCatalog = catalog.filter((c) => c.isWholesaleCase || Number(c.packQty) >= 5);

  for (let sIdx = 0; sIdx < retailShops.length; sIdx++) {
    const shop = retailShops[sIdx];
    const shopInv: SeededInventoryRow[] = [];
    for (let k = 0; k < 25; k++) {
      const catItem = retailCatalog[(sIdx * 9 + k) % retailCatalog.length];
      const stockQty = k === 24 ? 0 : k >= 21 ? 3 + (k % 3) : 18 + randInt(rng, 4, 48);
      const mrpPaise = catItem.mrpPaise;
      const sellPaise = Math.max(100, Math.min(mrpPaise, catItem.retailSellPaise - (sIdx % 3) * 100));
      const invId = await upsertByWhere(
        trx, 'shop_inventory', { shop_id: shop.id, cat_item_id: catItem.id },
        uuidV5(`shop_inventory:${shop.id}:${catItem.id}`),
        {
          shop_id: shop.id, cat_item_id: catItem.id, mrp_paise: mrpPaise, sell_paise: sellPaise,
          stock_qty: stockQty, resv_qty: 0, low_thresh: 10,
          hsn_conf: catItem.verifyState === 'ai_generated' ? 0 : 1, gst_bps_ovrd: null,
          is_active: 1, updated_utc: createdTs,
        },
        { mrp_paise: mrpPaise, sell_paise: sellPaise, stock_qty: stockQty, resv_qty: 0, updated_utc: createdTs },
      );
      shopInv.push({ id: invId, shopId: shop.id, catItem, mrpPaise, sellPaise, stockQty, resvQty: 0 });
    }
    inventoryByShop.set(shop.id, shopInv);
  }

  for (let wIdx = 0; wIdx < wholesaleShops.length; wIdx++) {
    const ws = wholesaleShops[wIdx];
    const wsInv: SeededInventoryRow[] = [];
    for (let k = 0; k < 12; k++) {
      const catItem = wholesaleCatalog[(wIdx * 5 + k) % wholesaleCatalog.length];
      const stockQty = 80 + randInt(rng, 20, 200);
      const sellPaise = Math.min(catItem.mrpPaise, catItem.wsUnitPaise);
      const invId = await upsertByWhere(
        trx, 'shop_inventory', { shop_id: ws.id, cat_item_id: catItem.id },
        uuidV5(`shop_inventory:${ws.id}:${catItem.id}`),
        {
          shop_id: ws.id, cat_item_id: catItem.id, mrp_paise: catItem.mrpPaise, sell_paise: sellPaise,
          stock_qty: stockQty, resv_qty: 0, low_thresh: 15, hsn_conf: 1, gst_bps_ovrd: null,
          is_active: 1, updated_utc: createdTs,
        },
        { mrp_paise: catItem.mrpPaise, sell_paise: sellPaise, stock_qty: stockQty, resv_qty: 0 },
      );
      wsInv.push({ id: invId, shopId: ws.id, catItem, mrpPaise: catItem.mrpPaise, sellPaise, stockQty, resvQty: 0 });
    }
    inventoryByShop.set(ws.id, wsInv);
  }

  return { driverProfileIds, catalog, inventoryByShop };
}
