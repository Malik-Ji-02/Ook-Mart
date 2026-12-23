export interface ForecastMathResult {
  status: 'ok' | 'reorder' | 'not_enough_data';
  dailySalesRate: number | null;
  daysOfStockLeft: number | null;
  suggestedReorderQty: number | null;
}

export interface CustomerCycleMathResult {
  status: 'reorder_soon' | 'stocked' | 'not_enough_data';
  avgCycleDays: number | null;
  daysRemaining: number | null;
}

export function computeItemRestockMath(params: {
  availableQty: number;
  lowThresh: number;
  totalQty28d: number;
  paidBillCount28d: number;
  targetDays?: number;
}): ForecastMathResult {
  if (params.paidBillCount28d < 3 || params.totalQty28d <= 0) {
    return {
      status: 'not_enough_data',
      dailySalesRate: null,
      daysOfStockLeft: null,
      suggestedReorderQty: null,
    };
  }
  const targetDays = Math.max(7, params.targetDays ?? 14);
  const dailyRate = params.totalQty28d / 28;
  const daysLeft = Math.round((params.availableQty / dailyRate) * 10) / 10;
  const safetyStock = Math.max(params.lowThresh, Math.ceil(dailyRate * 3));
  const desiredStock = Math.ceil(dailyRate * targetDays + safetyStock);
  const reorderQty = Math.max(0, desiredStock - params.availableQty);
  return {
    status: reorderQty > 0 || daysLeft <= 5 ? 'reorder' : 'ok',
    dailySalesRate: Math.round(dailyRate * 100) / 100,
    daysOfStockLeft: daysLeft,
    suggestedReorderQty: reorderQty,
  };
}

export function computeCustomerCycleMath(params: {
  purchaseTimestampsMs: number[];
  nowMs: number;
}): CustomerCycleMathResult {
  const uniqueDayStarts = Array.from(
    new Set(params.purchaseTimestampsMs.map((ms) => Math.floor(ms / 86_400_000))),
  ).sort((a, b) => a - b);

  if (uniqueDayStarts.length < 2) {
    return { status: 'not_enough_data', avgCycleDays: null, daysRemaining: null };
  }

  let totalGapDays = 0;
  for (let i = 1; i < uniqueDayStarts.length; i++) {
    totalGapDays += Math.max(1, uniqueDayStarts[i] - uniqueDayStarts[i - 1]);
  }
  const avgCycleDays = Math.max(1, Math.round(totalGapDays / (uniqueDayStarts.length - 1)));
  const lastDay = uniqueDayStarts[uniqueDayStarts.length - 1];
  const today = Math.floor(params.nowMs / 86_400_000);
  const daysSince = Math.max(0, today - lastDay);
  const daysRemaining = Math.max(0, avgCycleDays - daysSince);

  return {
    status: daysRemaining <= 3 ? 'reorder_soon' : 'stocked',
    avgCycleDays,
    daysRemaining,
  };
}
