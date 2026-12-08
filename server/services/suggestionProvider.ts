export type TierCode = 'bronze' | 'silver' | 'gold' | 'diamond' | 'platinum';

export const TIER_ORDER: readonly TierCode[] = ['bronze', 'silver', 'gold', 'diamond', 'platinum'] as const;

export interface TierConfigInput {
  tierCode: TierCode;
  tierRank: number;
  minSpendPaise: number;
  discBps: number;
}

export interface ShopCustomerSummary {
  custUserId: string;
  fullName: string;
  tierCode: TierCode;
  totalSpendPaise: number;
  pointsBal: number;
  isManualOvrd: boolean;
}

export interface TierSuggestion {
  kind: 'customer_tier_upgrade' | 'tier_config_tune';
  custUserId?: string;
  customerName?: string;
  currentTier?: TierCode;
  suggestedTier?: TierCode;
  suggestedDiscBps?: number;
  reason: string;
}

export interface ISuggestionProvider {
  suggestTierAdjustments(params: {
    shopId: string;
    tiers: TierConfigInput[];
    customers: ShopCustomerSummary[];
  }): Promise<TierSuggestion[]>;
}

/**
 * Deterministic spend-velocity and near-threshold heuristic provider (non-AI fallback).
 * Suggestions are advisory only; manual confirmation via PUT /customers/:id/tier is always required.
 */
export class HeuristicSuggestionProvider implements ISuggestionProvider {
  async suggestTierAdjustments(params: {
    shopId: string;
    tiers: TierConfigInput[];
    customers: ShopCustomerSummary[];
  }): Promise<TierSuggestion[]> {
    const sortedTiers = [...params.tiers].sort((a, b) => a.tierRank - b.tierRank);
    const out: TierSuggestion[] = [];

    for (const c of params.customers) {
      if (c.isManualOvrd) continue;
      const idx = TIER_ORDER.indexOf(c.tierCode);
      const nextTierCfg = idx >= 0 && idx < sortedTiers.length - 1 ? sortedTiers[idx + 1] : null;
      if (!nextTierCfg) continue;

      const gap = nextTierCfg.minSpendPaise - c.totalSpendPaise;
      if (gap > 0 && nextTierCfg.minSpendPaise > 0 && gap <= nextTierCfg.minSpendPaise * 0.25) {
        out.push({
          kind: 'customer_tier_upgrade',
          custUserId: c.custUserId,
          customerName: c.fullName,
          currentTier: c.tierCode,
          suggestedTier: nextTierCfg.tierCode,
          reason: `Spent ₹${Math.round(c.totalSpendPaise / 100)} — within 25% of ${nextTierCfg.tierCode} threshold (₹${Math.round(nextTierCfg.minSpendPaise / 100)}).`,
        });
      }
    }

    const gold = sortedTiers.find((t) => t.tierCode === 'gold');
    if (gold && gold.discBps < 500) {
      out.push({
        kind: 'tier_config_tune',
        suggestedTier: 'gold',
        suggestedDiscBps: 500,
        reason: 'Repeat Gold shoppers respond well to at least 5% (500 bps) loyalty discount.',
      });
    }

    if (out.length === 0) {
      out.push({
        kind: 'tier_config_tune',
        reason: 'Current tier thresholds and customer assignments are balanced for recent spend.',
      });
    }

    return out;
  }
}
