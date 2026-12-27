export interface ShopEligibilityInput {
  storeKind: string;
  verifyState: string;
  isSusp: boolean;
  isOpen: boolean;
  isDelivNow: boolean;
  sellsProducts?: boolean;
  offersServices?: boolean;
  roadKm: number;
  delivRadKm: number;
}

export interface ShopEligibilityResult {
  isVisibleToCustomers: boolean;
  isDeliverable: boolean;
}

/**
 * Single source of truth for retail shop visibility & deliverability across
 * public lists, search, shop detail, cart preview/submit, smart cart, and maps.
 */
export function computeShopEligibility(input: ShopEligibilityInput): ShopEligibilityResult {
  const sellsAnything = (input.sellsProducts ?? true) || (input.offersServices ?? false);
  const isVisibleToCustomers =
    input.storeKind === 'retail' &&
    input.verifyState === 'verified' &&
    !input.isSusp &&
    sellsAnything;

  const isDeliverable =
    isVisibleToCustomers &&
    input.isOpen &&
    input.isDelivNow &&
    input.roadKm <= input.delivRadKm;

  return { isVisibleToCustomers, isDeliverable };
}
