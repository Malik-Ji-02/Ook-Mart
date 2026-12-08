import type { Knex } from 'knex';
import {
  mapNumber,
  mapOptionalString,
  mapString,
  parseDbTimestampToUtcIso,
  pickCol,
} from '../db/rowMapper.js';
import {
  cleanBarcodeEan,
  computeCatalogSimilarity,
  normalizeCatalogSignature,
} from './catalogNormalizer.js';

export interface CatalogCandidateDto {
  catItemId: string;
  barcodeEan: string | null;
  itemName: string;
  brandName: string;
  packQty: string;
  packUnit: string;
  categoryCode: string | null;
  hsnCode: string | null;
  gstBps: number;
  verifyState: 'ai_generated' | 'shopkeeper_confirmed' | 'admin_verified';
  fssaiCode: string | null;
  mfgName: string | null;
  certJson: string | null;
  ingredJson: string | null;
  qualEvidence: string | null;
  sourceRef: string | null;
  enrichSrc: string | null;
  createdUtc: string;
  similarityScore?: number;
}

export interface CatalogMatchRequest {
  barcodeEan?: string | null;
  brand: string;
  itemName: string;
  packQty: string | number;
  packUnit: string;
}

export interface CatalogMatchResult {
  matchType: 'barcode_exact' | 'norm_exact' | 'fuzzy' | 'none';
  autoLink: boolean;
  exactMatch: CatalogCandidateDto | null;
  candidates: CatalogCandidateDto[];
  normalized: {
    normBrand: string;
    normName: string;
    normQty: string;
    normUnit: string;
    barcodeEan: string | null;
  };
}

export interface ICatalogMatcher {
  matchProduct(req: CatalogMatchRequest, trx?: Knex.Transaction): Promise<CatalogMatchResult>;
}

export function mapGlobalCatalogRow(r: Record<string, unknown>): CatalogCandidateDto {
  return {
    catItemId: mapString(pickCol(r, 'id'), 'id'),
    barcodeEan: mapOptionalString(pickCol(r, 'barcode_ean')),
    itemName: mapString(pickCol(r, 'item_name'), 'item_name'),
    brandName: mapString(pickCol(r, 'brand_name'), 'brand_name'),
    packQty: mapString(pickCol(r, 'pack_qty'), 'pack_qty'),
    packUnit: mapString(pickCol(r, 'pack_unit'), 'pack_unit'),
    categoryCode: mapOptionalString(pickCol(r, 'category_code')),
    hsnCode: mapOptionalString(pickCol(r, 'hsn_code')),
    gstBps: mapNumber(pickCol(r, 'gst_bps'), 'gst_bps'),
    verifyState: mapString(pickCol(r, 'verify_state'), 'verify_state') as CatalogCandidateDto['verifyState'],
    fssaiCode: mapOptionalString(pickCol(r, 'fssai_code')),
    mfgName: mapOptionalString(pickCol(r, 'mfg_name')),
    certJson: mapOptionalString(pickCol(r, 'cert_json')),
    ingredJson: mapOptionalString(pickCol(r, 'ingred_json')),
    qualEvidence: mapOptionalString(pickCol(r, 'qual_evidence')),
    sourceRef: mapOptionalString(pickCol(r, 'source_ref')),
    enrichSrc: mapOptionalString(pickCol(r, 'enrich_src')),
    createdUtc: parseDbTimestampToUtcIso(pickCol(r, 'created_utc')),
  };
}

export class DbCatalogMatcher implements ICatalogMatcher {
  constructor(private readonly db: Knex) {}

  async matchProduct(req: CatalogMatchRequest, trx?: Knex.Transaction): Promise<CatalogMatchResult> {
    const conn = trx ?? this.db;
    const cleanEan = cleanBarcodeEan(req.barcodeEan);
    const sig = normalizeCatalogSignature({
      brand: req.brand,
      itemName: req.itemName,
      packQty: req.packQty,
      packUnit: req.packUnit,
    });
    const normalized = { ...sig, barcodeEan: cleanEan };

    // 1. Exact barcode match
    if (cleanEan) {
      const byEan = await conn('global_catalog').where({ barcode_ean: cleanEan }).first();
      if (byEan) {
        const dto = { ...mapGlobalCatalogRow(byEan), similarityScore: 1 };
        return {
          matchType: 'barcode_exact',
          autoLink: true,
          exactMatch: dto,
          candidates: [dto],
          normalized,
        };
      }
    }

    // 2. Exact normalized signature match
    const byNorm = await conn('global_catalog')
      .where({
        norm_brand: sig.normBrand,
        norm_name: sig.normName,
        norm_qty: sig.normQty,
        norm_unit: sig.normUnit,
      })
      .first();
    if (byNorm) {
      const dto = { ...mapGlobalCatalogRow(byNorm), similarityScore: 0.99 };
      return {
        matchType: 'norm_exact',
        autoLink: true,
        exactMatch: dto,
        candidates: [dto],
        normalized,
      };
    }

    // 3. Bounded SQL prefilter (brand prefix or first significant token) + app-level top-5 scoring
    const firstNameToken = sig.normName.split(' ').find((tok) => tok.length >= 2) || '';
    const rawPool = await conn('global_catalog')
      .where((qb) => {
        if (sig.normBrand) {
          qb.where('norm_brand', 'like', `${sig.normBrand.slice(0, 6)}%`);
        }
        if (firstNameToken) {
          qb.orWhere('norm_name', 'like', `%${firstNameToken}%`);
        }
      })
      .limit(25);

    const targetCombined = `${sig.normBrand} ${sig.normName} ${sig.normQty} ${sig.normUnit}`.trim();
    const scored = rawPool
      .map((row) => {
        const dto = mapGlobalCatalogRow(row);
        const candStr = `${mapString(pickCol(row, 'norm_brand'), 'norm_brand')} ${mapString(pickCol(row, 'norm_name'), 'norm_name')} ${mapString(pickCol(row, 'norm_qty'), 'norm_qty')} ${mapString(pickCol(row, 'norm_unit'), 'norm_unit')}`;
        const score = computeCatalogSimilarity(targetCombined, candStr);
        return { ...dto, similarityScore: score };
      })
      .filter((c) => (c.similarityScore ?? 0) >= 0.35)
      .sort((a, b) => (b.similarityScore ?? 0) - (a.similarityScore ?? 0))
      .slice(0, 5);

    return {
      matchType: scored.length > 0 ? 'fuzzy' : 'none',
      autoLink: false,
      exactMatch: null,
      candidates: scored,
      normalized,
    };
  }
}
