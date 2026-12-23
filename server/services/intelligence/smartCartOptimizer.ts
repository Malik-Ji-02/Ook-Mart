import {
  type ISmartCartOptimizer,
  type OptimizedShopSplit,
  type SmartCartMode,
  type SmartCartOptimizationResult,
  type SmartCartShopStock,
  type SmartCartWantedItem,
  verifyStateWeight,
} from './smartCartTypes.js';
export * from './smartCartTypes.js';

function buildCombinations<T>(arr: T[], maxK: number): T[][] {
  const out: T[][] = [];
  const n = arr.length;
  for (let i = 0; i < n; i++) {
    out.push([arr[i]]);
    if (maxK >= 2) {
      for (let j = i + 1; j < n; j++) {
        out.push([arr[i], arr[j]]);
        if (maxK >= 3) {
          for (let k = j + 1; k < n; k++) {
            out.push([arr[i], arr[j], arr[k]]);
          }
        }
      }
    }
  }
  return out;
}

/**
 * Deterministic Smart Cart multi-shop optimizer (no LLM math).
 * Evaluates combinations of <= 3 open, verified, in-range retail stores respecting stock and minimum orders.
 */
export class DeterministicSmartCartOptimizer implements ISmartCartOptimizer {
  optimize(params: {
    wanted: SmartCartWantedItem[];
    shops: SmartCartShopStock[];
    mode: SmartCartMode;
    preferVerifiedQuality: boolean;
    fulfillMode: 'delivery' | 'pickup';
    maxShops?: number;
  }): SmartCartOptimizationResult {
    const maxShops = Math.min(3, Math.max(1, params.maxShops ?? 3));
    const qualityCaveat =
      'Quality indicators rely solely on catalog verification metadata (AI-generated unless confirmed by shopkeeper or admin).';

    if (params.wanted.length === 0) {
      return {
        mode: params.mode,
        preferVerifiedQuality: params.preferVerifiedQuality,
        fulfillMode: params.fulfillMode,
        qualityCaveat,
        matchedCount: 0,
        unmatchedQueries: [],
        recommended: null,
        singleBestShop: null,
      };
    }

    const eligibleShops = params.shops
      .filter((s) => (params.fulfillMode === 'delivery' ? s.isDelivNow : true))
      .map((s) => {
        const covered = params.wanted.filter((w) => {
          const st = s.itemsByCatId.get(w.catItemId);
          return Boolean(st && st.availableQty >= w.qty);
        }).length;
        return { shop: s, covered };
      })
      .filter((x) => x.covered > 0)
      .sort((a, b) => b.covered - a.covered || a.shop.distKm - b.shop.distKm)
      .slice(0, 8)
      .map((x) => x.shop);

    const evalSubset = (subset: SmartCartShopStock[]): {
      splits: OptimizedShopSplit[];
      itemsSubtotalPaise: number;
      deliveryFeesPaise: number;
      totalPaise: number;
      maxDistKm: number;
      verifiedSharePct: number;
      score: number;
    } | null => {
      const assign = new Map<string, Array<{ wanted: SmartCartWantedItem; invItemId: string; unitSellPaise: number; verifyState: 'ai_generated' | 'shopkeeper_confirmed' | 'admin_verified' }>>();

      for (const w of params.wanted) {
        let chosenShop: SmartCartShopStock | null = null;
        let chosenItem: { invItemId: string; unitSellPaise: number; verifyState: 'ai_generated' | 'shopkeeper_confirmed' | 'admin_verified' } | null = null;
        let bestItemCost = Number.POSITIVE_INFINITY;

        for (const s of subset) {
          const st = s.itemsByCatId.get(w.catItemId);
          if (!st || st.availableQty < w.qty) continue;
          const qBonus = params.preferVerifiedQuality ? Math.round((1 - verifyStateWeight(st.verifyState)) * 1200) : 0;
          const distTerm = params.mode === 'nearest' ? Math.round(s.distKm * 2500) : params.mode === 'balanced' ? Math.round(s.distKm * 450) : 0;
          const cost = st.sellPaise * w.qty + qBonus + distTerm;
          if (cost < bestItemCost) {
            bestItemCost = cost;
            chosenShop = s;
            chosenItem = { invItemId: st.invItemId, unitSellPaise: st.sellPaise, verifyState: st.verifyState };
          }
        }
        if (!chosenShop || !chosenItem) return null;
        const list = assign.get(chosenShop.shopId) ?? [];
        list.push({ wanted: w, ...chosenItem });
        assign.set(chosenShop.shopId, list);
      }

      const splits: OptimizedShopSplit[] = [];
      let itemsSubtotalPaise = 0;
      let deliveryFeesPaise = 0;
      let maxDistKm = 0;
      let weightedQuality = 0;

      for (const s of subset) {
        const picked = assign.get(s.shopId);
        if (!picked || picked.length === 0) continue;
        const sub = picked.reduce((acc, p) => acc + p.unitSellPaise * p.wanted.qty, 0);
        if (params.fulfillMode === 'delivery' && s.minOrderPaise > 0 && sub < s.minOrderPaise) {
          return null;
        }
        const delivFee = params.fulfillMode === 'delivery' ? s.minDelivFeePaise : 0;
        itemsSubtotalPaise += sub;
        deliveryFeesPaise += delivFee;
        maxDistKm = Math.max(maxDistKm, s.distKm);
        for (const p of picked) {
          weightedQuality += verifyStateWeight(p.verifyState);
        }
        splits.push({
          shopId: s.shopId,
          storeName: s.storeName,
          distKm: s.distKm,
          itemsSubtotalPaise: sub,
          deliveryFeePaise: delivFee,
          totalPaise: sub + delivFee,
          minOrderPaise: s.minOrderPaise,
          meetsMinOrder: true,
          items: picked.map((p) => ({
            invItemId: p.invItemId,
            catItemId: p.wanted.catItemId,
            itemName: p.wanted.itemName,
            packLabel: p.wanted.packLabel,
            qty: p.wanted.qty,
            unitSellPaise: p.unitSellPaise,
            lineTotalPaise: p.unitSellPaise * p.wanted.qty,
            verifyState: p.verifyState,
          })),
        });
      }

      const totalPaise = itemsSubtotalPaise + deliveryFeesPaise;
      const avgQual = weightedQuality / Math.max(1, params.wanted.length);
      const verifiedSharePct = Math.round(avgQual * 100);
      const qualPenalty = params.preferVerifiedQuality ? Math.round((1 - avgQual) * 15000) : 0;
      const multiShopConveniencePenalty = Math.max(0, splits.length - 1) * 900;

      let score = totalPaise + qualPenalty;
      if (params.mode === 'nearest') {
        score = Math.round(maxDistKm * 50000) + totalPaise * 0.25 + qualPenalty;
      } else if (params.mode === 'balanced') {
        score = totalPaise + Math.round(maxDistKm * 2500) + multiShopConveniencePenalty + qualPenalty;
      }

      return { splits, itemsSubtotalPaise, deliveryFeesPaise, totalPaise, maxDistKm, verifiedSharePct, score };
    };

    const combos = buildCombinations(eligibleShops, maxShops);
    let bestCombo: ReturnType<typeof evalSubset> = null;
    let bestSingle: ReturnType<typeof evalSubset> = null;

    for (const c of combos) {
      const ev = evalSubset(c);
      if (!ev) continue;
      if (ev.splits.length === 1 && (!bestSingle || ev.totalPaise < bestSingle.totalPaise)) {
        bestSingle = ev;
      }
      if (!bestCombo || ev.score < bestCombo.score) {
        bestCombo = ev;
      }
    }

    if (!bestCombo) {
      return {
        mode: params.mode,
        preferVerifiedQuality: params.preferVerifiedQuality,
        fulfillMode: params.fulfillMode,
        qualityCaveat,
        matchedCount: params.wanted.length,
        unmatchedQueries: [],
        recommended: null,
        singleBestShop: null,
      };
    }

    const savingsVsSingleBestPaise = bestSingle ? Math.max(0, bestSingle.totalPaise - bestCombo.totalPaise) : 0;
    const shopCount = bestCombo.splits.length;
    const explanation =
      shopCount === 1
        ? `All ${params.wanted.length} matched items stocked in-range at ${bestCombo.splits[0].storeName} (${bestCombo.splits[0].distKm} km) with one delivery fee.`
        : `Split across ${shopCount} stores (${bestCombo.splits.map((s) => s.storeName).join(' + ')})${
            savingsVsSingleBestPaise > 0
              ? ` saving ₹${(savingsVsSingleBestPaise / 100).toFixed(2)} over single-store pricing after fees.`
              : ` optimizing ${params.mode} criteria within minimum-order thresholds.`
          }`;

    return {
      mode: params.mode,
      preferVerifiedQuality: params.preferVerifiedQuality,
      fulfillMode: params.fulfillMode,
      qualityCaveat,
      matchedCount: params.wanted.length,
      unmatchedQueries: [],
      recommended: {
        shops: bestCombo.splits,
        itemsSubtotalPaise: bestCombo.itemsSubtotalPaise,
        deliveryFeesPaise: bestCombo.deliveryFeesPaise,
        totalPaise: bestCombo.totalPaise,
        maxDistKm: bestCombo.maxDistKm,
        verifiedSharePct: bestCombo.verifiedSharePct,
        savingsVsSingleBestPaise,
        explanation,
      },
      singleBestShop: bestSingle
        ? {
            shopId: bestSingle.splits[0].shopId,
            storeName: bestSingle.splits[0].storeName,
            totalPaise: bestSingle.totalPaise,
            distKm: bestSingle.splits[0].distKm,
          }
        : null,
    };
  }
}
