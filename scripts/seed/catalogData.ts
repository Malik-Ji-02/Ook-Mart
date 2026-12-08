import { CATALOG_TEMPLATES } from './catalogTemplates.js';
import { uuidV5 } from './prng.js';
import { makeSyntheticEan13 } from './validators.js';

export interface SeedCatalogItem {
  id: string;
  barcodeEan: string;
  itemName: string;
  brandName: string;
  packQty: string;
  packUnit: string;
  normName: string;
  normBrand: string;
  normQty: string;
  normUnit: string;
  verifyState: 'ai_generated' | 'shopkeeper_confirmed' | 'admin_verified';
  categoryCode: string;
  hsnCode: string;
  gstBps: number;
  fssaiCode: string | null;
  mfgName: string;
  certJson: string;
  ingredJson: string;
  qualEvidence: string;
  sourceRef: string;
  groundHtml: null;
  enrichSrc: string;
  mrpPaise: number;
  retailSellPaise: number;
  wsUnitPaise: number;
  isWholesaleCase: boolean;
}

function normToken(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Deterministically generates 150 global_catalog rows (25 templates x 3 pack variants x 2 product editions)
 * with unique norm tuples, unique valid prefix-2 EAN-13 barcodes, and null ground_html.
 */
export function buildSeedCatalog(): SeedCatalogItem[] {
  const editions = ['Classic', 'Family Value'] as const;
  const items: SeedCatalogItem[] = [];
  let idx = 1;

  for (const edition of editions) {
    for (const tpl of CATALOG_TEMPLATES) {
      for (const [packQty, packUnit, mrpPaise] of tpl.variants) {
        const itemName = edition === 'Classic' ? tpl.baseName : `${tpl.baseName} (${edition})`;
        const editionMrp = edition === 'Classic' ? mrpPaise : Math.round(mrpPaise * 1.05);
        const retailSellPaise = Math.max(100, Math.round(editionMrp * 0.94));
        const wsUnitPaise = Math.max(100, Math.round(editionMrp * 0.8));
        const verifyStates: Array<SeedCatalogItem['verifyState']> = [
          'admin_verified',
          'shopkeeper_confirmed',
          'ai_generated',
        ];
        const verifyState = verifyStates[idx % verifyStates.length];
        const isWholesaleCase = packUnit === 'pack' || Number(packQty) >= 5;

        const normName = normToken(itemName);
        const normBrand = normToken(tpl.brand);
        const normQty = normToken(packQty);
        const normUnit = normToken(packUnit);

        const id = uuidV5(`global_catalog:${normBrand}|${normName}|${normQty}|${normUnit}`);
        items.push({
          id,
          barcodeEan: makeSyntheticEan13(idx),
          itemName,
          brandName: tpl.brand,
          packQty,
          packUnit,
          normName,
          normBrand,
          normQty,
          normUnit,
          verifyState,
          categoryCode: tpl.cat,
          hsnCode: tpl.hsn,
          gstBps: tpl.gstBps,
          fssaiCode: tpl.hasFssai ? `100200${String(10000000 + idx).slice(-8)}` : null,
          mfgName: `${tpl.brand} Mfg Pvt Ltd (Seed)`,
          certJson: JSON.stringify(tpl.hasFssai ? ['FSSAI_SYNTH', 'AGMARK_DEMO'] : ['ISO_9001_DEMO']),
          ingredJson: JSON.stringify(['Standard packaged ingredients (synthetic seed metadata)']),
          qualEvidence: `Seed catalog QA profile #${idx} for ${tpl.brand} ${itemName}`,
          sourceRef: `seed://catalog/${tpl.cat}/${idx}`,
          groundHtml: null,
          enrichSrc: 'mock_seed',
          mrpPaise: editionMrp,
          retailSellPaise,
          wsUnitPaise,
          isWholesaleCase,
        });
        idx += 1;
      }
    }
  }

  return items;
}
