import type { Knex } from 'knex';
import { withTransaction } from '../db/knex.js';
import {
  assertUuid36,
  mapNumber,
  mapOptionalString,
  mapString,
  newUuid,
  parseDbTimestampToUtcIso,
  pickCol,
} from '../db/rowMapper.js';
import { AuthError } from './authService.js';
import { mapGlobalCatalogRow, type CatalogCandidateDto } from './catalogMatcher.js';
import { cleanBarcodeEan, normalizeCatalogSignature } from './catalogNormalizer.js';
import type { SseHub } from './sseHub.js';

export interface EnrichInput {
  catItemId: string;
  itemName: string;
  brandName: string;
  packQty: string;
  packUnit: string;
  categoryCode: string | null;
}

export interface EnrichOutput {
  hsnCode: string;
  gstBps: number;
  categoryCode: string;
  fssaiCode: string | null;
  mfgName: string;
  certifications: string[];
  ingredients: string[];
  qualEvidence: string;
  sourceRef: string;
  groundHtml: null;
  enrichSrc: string;
}

export interface ICatalogEnricher {
  readonly providerName: string;
  enrich(input: EnrichInput): Promise<EnrichOutput>;
}

export function redactSecret(raw: string, secret?: string | null): string {
  let msg = raw;
  if (secret && secret.length >= 6) {
    msg = msg.split(secret).join('[REDACTED]');
  }
  msg = msg.replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_KEY]');
  return msg.slice(0, 380);
}

export class MockEnricher implements ICatalogEnricher {
  readonly providerName = 'mock_enricher';

  async enrich(input: EnrichInput): Promise<EnrichOutput> {
    const lower = `${input.brandName} ${input.itemName}`.toLowerCase();
    let hsn = '21069099';
    let gstBps = 500;
    let category = input.categoryCode || 'All essentials';

    if (lower.includes('milk') || lower.includes('dahi') || lower.includes('curd')) {
      hsn = '04012000'; gstBps = 0; category = 'Dairy & eggs';
    } else if (lower.includes('atta') || lower.includes('rice') || lower.includes('dal')) {
      hsn = '11010000'; gstBps = 500; category = 'Atta, rice & dal';
    } else if (lower.includes('ghee') || lower.includes('oil')) {
      hsn = '04059020'; gstBps = 1200; category = 'Dairy & eggs';
    } else if (lower.includes('soap') || lower.includes('toothpaste') || lower.includes('shampoo')) {
      hsn = '34011190'; gstBps = 1800; category = 'Personal care';
    }

    return {
      hsnCode: hsn,
      gstBps,
      categoryCode: category,
      fssaiCode: category === 'Personal care' ? null : '10012064000109',
      mfgName: `${input.brandName} India Consumer Division`,
      certifications: ['AI-generated draft classification (confirm before billing)'],
      ingredients: [`Standard packaged ingredients for ${input.itemName}`],
      qualEvidence: 'AI-generated (unverified): inferred from product title and pack specification. Confirm HSN and GST slab before billing.',
      sourceRef: 'Ook Mart Mock Catalog Heuristics (ai_generated)',
      groundHtml: null,
      enrichSrc: 'mock_enricher',
    };
  }
}

export class LiveGeminiEnricher implements ICatalogEnricher {
  readonly providerName: string;

  constructor(
    private readonly apiKey: string,
    private readonly model: string = 'gemini-2.5-flash',
    private readonly allowGrounding: boolean = false,
  ) {
    this.providerName = `gemini:${model}`;
  }

  async enrich(input: EnrichInput): Promise<EnrichOutput> {
    if (!this.apiKey) {
      throw new Error('GEMINI_API_KEY is not configured');
    }
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`;
    const prompt = [
      'Return structured Indian retail grocery metadata strictly as JSON.',
      `Product: ${input.itemName}`,
      `Brand: ${input.brandName}`,
      `Pack: ${input.packQty} ${input.packUnit}`,
      'Include Indian HSN code (4-8 digits), gstBps (0, 500, 1200, 1800, or 2800), fssaiCode (14 digits or null), mfgName, certifications array, ingredients array, qualEvidence.',
    ].join('\n');

    const body: Record<string, unknown> = {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: {
            hsnCode: { type: 'STRING' },
            gstBps: { type: 'INTEGER' },
            categoryCode: { type: 'STRING' },
            fssaiCode: { type: 'STRING', nullable: true },
            mfgName: { type: 'STRING' },
            certifications: { type: 'ARRAY', items: { type: 'STRING' } },
            ingredients: { type: 'ARRAY', items: { type: 'STRING' } },
            qualEvidence: { type: 'STRING' },
          },
          required: ['hsnCode', 'gstBps', 'categoryCode', 'mfgName', 'certifications', 'ingredients', 'qualEvidence'],
        },
      },
    };
    if (this.allowGrounding) {
      // Explicitly omitted when ENRICH_GROUNDING=false (default).
      body.tools = [{ googleSearch: {} }];
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': this.apiKey,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(12_000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(redactSecret(`Gemini API HTTP ${res.status}: ${errText}`, this.apiKey));
    }
    const json = (await res.json()) as any;
    const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) throw new Error('Gemini response contained empty structured text');
    const parsed = JSON.parse(rawText);

    return {
      hsnCode: String(parsed.hsnCode || '21069099').replace(/\D/g, '').slice(0, 12) || '21069099',
      gstBps: [0, 500, 1200, 1800, 2800].includes(Number(parsed.gstBps)) ? Number(parsed.gstBps) : 500,
      categoryCode: String(parsed.categoryCode || input.categoryCode || 'All essentials').slice(0, 48),
      fssaiCode: parsed.fssaiCode ? String(parsed.fssaiCode).slice(0, 14) : null,
      mfgName: String(parsed.mfgName || input.brandName).slice(0, 160),
      certifications: Array.isArray(parsed.certifications) ? parsed.certifications.map(String).slice(0, 8) : [],
      ingredients: Array.isArray(parsed.ingredients) ? parsed.ingredients.map(String).slice(0, 12) : [],
      qualEvidence: String(parsed.qualEvidence || 'AI-generated product details.'),
      sourceRef: `Gemini Structured JSON (${this.model})`,
      groundHtml: null,
      enrichSrc: `gemini_${this.model}`.slice(0, 24),
    };
  }
}

export function resolveCatalogEnricher(env: NodeJS.ProcessEnv = process.env): ICatalogEnricher {
  const forceMock = (env.MOCK_ENRICHER || '').trim().toLowerCase() === 'true';
  const apiKey = (env.GEMINI_API_KEY || '').trim();
  const model = (env.GEMINI_MODEL || 'gemini-2.5-flash').trim();
  const allowGrounding = (env.ENRICH_GROUNDING || 'false').trim().toLowerCase() === 'true';
  if (forceMock || !apiKey || (env.NODE_ENV || 'development').trim().toLowerCase() === 'test') {
    return new MockEnricher();
  }
  return new LiveGeminiEnricher(apiKey, model, allowGrounding);
}

function isUniqueConstraintError(err: unknown): boolean {
  const e = err as { code?: string; message?: string };
  return (
    e?.code === '23505' ||
    e?.code === 'ORA-00001' ||
    Boolean(e?.message && /duplicate key|unique constraint/i.test(e.message))
  );
}

export class CatalogEnrichWorker {
  private timer: ReturnType<typeof setInterval> | null = null;
  private processing = false;

  constructor(
    private readonly db: Knex,
    private readonly enricher: ICatalogEnricher,
    private readonly sseHub?: SseHub,
    private readonly apiKeyForRedaction?: string,
  ) {}

  async createOrAttachProduct(params: {
    shopId: string;
    brand: string;
    itemName: string;
    packQty: string | number;
    packUnit: string;
    categoryCode?: string | null;
    barcodeEan?: string | null;
    mrpPaise: number;
    sellPaise: number;
    stockQty: number;
  }): Promise<{ catalogItem: CatalogCandidateDto; inventoryItemId: string; job: Record<string, unknown> | null; createdNew: boolean }> {
    const cleanShopId = assertUuid36(params.shopId, 'shopId');
    const cleanEan = cleanBarcodeEan(params.barcodeEan);
    const sig = normalizeCatalogSignature({
      brand: params.brand,
      itemName: params.itemName,
      packQty: params.packQty,
      packUnit: params.packUnit,
    });

    if (!Number.isInteger(params.mrpPaise) || params.mrpPaise <= 0) {
      throw new AuthError(400, 'INVALID_MRP', 'MRP must be > 0 paise.');
    }
    if (!Number.isInteger(params.sellPaise) || params.sellPaise <= 0 || params.sellPaise > params.mrpPaise) {
      throw new AuthError(400, 'INVALID_SELL', 'Selling price must be > 0 and <= MRP.');
    }
    if (!Number.isInteger(params.stockQty) || params.stockQty < 0) {
      throw new AuthError(400, 'INVALID_STOCK', 'Stock quantity must be >= 0.');
    }

    let catalogItem: CatalogCandidateDto | null = null;
    let createdNew = false;

    const findExistingCatalog = async () => {
      if (cleanEan) {
        const byEan = await this.db('global_catalog').where({ barcode_ean: cleanEan }).first();
        if (byEan) return mapGlobalCatalogRow(byEan);
      }
      const byNorm = await this.db('global_catalog')
        .where({
          norm_brand: sig.normBrand,
          norm_name: sig.normName,
          norm_qty: sig.normQty,
          norm_unit: sig.normUnit,
        })
        .first();
      return byNorm ? mapGlobalCatalogRow(byNorm) : null;
    };

    catalogItem = await findExistingCatalog();
    if (!catalogItem) {
      const catId = newUuid();
      try {
        await this.db('global_catalog').insert({
          id: catId,
          barcode_ean: cleanEan,
          item_name: params.itemName.trim().slice(0, 160),
          brand_name: params.brand.trim().slice(0, 120),
          pack_qty: String(params.packQty).trim().slice(0, 32),
          pack_unit: String(params.packUnit).trim().slice(0, 24),
          norm_name: sig.normName.slice(0, 160),
          norm_brand: sig.normBrand.slice(0, 120),
          norm_qty: sig.normQty.slice(0, 32),
          norm_unit: sig.normUnit.slice(0, 24),
          verify_state: 'ai_generated',
          category_code: mapOptionalString(params.categoryCode ?? null),
          hsn_code: null,
          gst_bps: 0,
          ground_html: null,
          enrich_src: null,
          created_utc: new Date(),
        });
        const inserted = await this.db('global_catalog').where({ id: catId }).first();
        catalogItem = mapGlobalCatalogRow(inserted!);
        createdNew = true;
      } catch (err) {
        if (!isUniqueConstraintError(err)) throw err;
        // Concurrent request won the unique key race: reuse existing canonical item cleanly.
        catalogItem = await findExistingCatalog();
        if (!catalogItem) throw err;
      }
    }

    const inventoryItemId = await withTransaction(this.db, async (trx) => {
      const existingInv = await trx('shop_inventory')
        .where({ shop_id: cleanShopId, cat_item_id: catalogItem!.catItemId })
        .first();
      if (existingInv) {
        await trx('shop_inventory').where({ id: mapString(pickCol(existingInv, 'id'), 'id') }).update({
          mrp_paise: params.mrpPaise,
          sell_paise: params.sellPaise,
          stock_qty: params.stockQty,
          is_active: 1,
          updated_utc: new Date(),
        });
        return mapString(pickCol(existingInv, 'id'), 'id');
      }
      const invId = newUuid();
      await trx('shop_inventory').insert({
        id: invId,
        shop_id: cleanShopId,
        cat_item_id: catalogItem!.catItemId,
        mrp_paise: params.mrpPaise,
        sell_paise: params.sellPaise,
        stock_qty: params.stockQty,
        resv_qty: 0,
        low_thresh: 5,
        hsn_conf: 0,
        gst_bps_ovrd: null,
        is_active: 1,
        updated_utc: new Date(),
      });
      return invId;
    });

    let job: Record<string, unknown> | null = null;
    if (createdNew) {
      job = await this.enqueue(catalogItem.catItemId);
    }

    return { catalogItem, inventoryItemId, job, createdNew };
  }

  async enqueue(catItemId: string) {
    const cleanId = assertUuid36(catItemId, 'catItemId');
    const jobId = newUuid();
    const now = new Date();
    await this.db('cat_enrich_job').insert({
      id: jobId,
      cat_item_id: cleanId,
      job_state: 'pending',
      provider_name: this.enricher.providerName.slice(0, 32),
      attempts: 0,
      last_error: null,
      created_utc: now,
      updated_utc: now,
    });
    return { id: jobId, catItemId: cleanId, jobState: 'pending', providerName: this.enricher.providerName };
  }

  async processPendingJobs(limit = 5): Promise<number> {
    if (this.processing) return 0;
    this.processing = true;
    let processed = 0;

    try {
      const pending = await this.db('cat_enrich_job')
        .where({ job_state: 'pending' })
        .orderBy('created_utc', 'asc')
        .limit(limit);

      for (const row of pending) {
        const jobId = mapString(pickCol(row, 'id'), 'id');
        const catId = mapString(pickCol(row, 'cat_item_id'), 'cat_item_id');
        const attempts = mapNumber(pickCol(row, 'attempts'), 'attempts') + 1;

        const claimed = await this.db('cat_enrich_job')
          .where({ id: jobId, job_state: 'pending' })
          .update({ job_state: 'processing', attempts, updated_utc: new Date() });
        if (claimed !== 1) continue;

        const catRow = await this.db('global_catalog').where({ id: catId }).first();
        if (!catRow) {
          await this.db('cat_enrich_job').where({ id: jobId }).update({
            job_state: 'failed',
            last_error: 'Catalog item missing',
            updated_utc: new Date(),
          });
          continue;
        }

        try {
          const out = await this.enricher.enrich({
            catItemId: catId,
            itemName: mapString(pickCol(catRow, 'item_name'), 'item_name'),
            brandName: mapString(pickCol(catRow, 'brand_name'), 'brand_name'),
            packQty: mapString(pickCol(catRow, 'pack_qty'), 'pack_qty'),
            packUnit: mapString(pickCol(catRow, 'pack_unit'), 'pack_unit'),
            categoryCode: mapOptionalString(pickCol(catRow, 'category_code')),
          });

          const now = new Date();
          await withTransaction(this.db, async (trx) => {
            await trx('global_catalog').where({ id: catId }).update({
              hsn_code: out.hsnCode.slice(0, 12),
              gst_bps: out.gstBps,
              category_code: out.categoryCode.slice(0, 48),
              fssai_code: out.fssaiCode,
              mfg_name: out.mfgName.slice(0, 160),
              cert_json: JSON.stringify(out.certifications),
              ingred_json: JSON.stringify(out.ingredients),
              qual_evidence: out.qualEvidence,
              source_ref: out.sourceRef.slice(0, 240),
              ground_html: null,
              enrich_src: out.enrichSrc.slice(0, 24),
              verify_state: 'ai_generated',
            });
            await trx('cat_enrich_job').where({ id: jobId }).update({
              job_state: 'succeeded',
              last_error: null,
              updated_utc: now,
            });
          });

          this.sseHub?.emitPublicRetail('inventory.updated', { catItemId: catId, enriched: true });
          processed++;
        } catch (err) {
          const safeErr = redactSecret(err instanceof Error ? err.message : String(err), this.apiKeyForRedaction);
          await this.db('cat_enrich_job').where({ id: jobId }).update({
            job_state: attempts >= 3 ? 'failed' : 'pending',
            last_error: safeErr,
            updated_utc: new Date(),
          });
        }
      }
    } finally {
      this.processing = false;
    }

    return processed;
  }

  async getJobStatus(jobId: string) {
    const cleanId = assertUuid36(jobId, 'jobId');
    const row = await this.db('cat_enrich_job').where({ id: cleanId }).first();
    if (!row) throw new AuthError(404, 'JOB_NOT_FOUND', 'Enrichment job not found.');
    const catId = mapString(pickCol(row, 'cat_item_id'), 'cat_item_id');
    const cat = await this.db('global_catalog').where({ id: catId }).first();
    return {
      id: cleanId,
      catItemId: catId,
      jobState: mapString(pickCol(row, 'job_state'), 'job_state'),
      providerName: mapString(pickCol(row, 'provider_name'), 'provider_name'),
      attempts: mapNumber(pickCol(row, 'attempts'), 'attempts'),
      lastError: mapOptionalString(pickCol(row, 'last_error')),
      updatedUtc: parseDbTimestampToUtcIso(pickCol(row, 'updated_utc')),
      catalogItem: cat ? mapGlobalCatalogRow(cat) : null,
    };
  }

  start(pollIntervalMs = 1500): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      void this.processPendingJobs(5);
    }, pollIntervalMs);
    if (typeof this.timer.unref === 'function') this.timer.unref();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
