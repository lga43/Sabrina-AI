/**
 * Evaluates the optimal liquidity deal type based on LP constraints.
 * Translated from Larry's LP Decision Tree boolean logic.
 */
export function recommendLPDealType({
  cashNeed,
  isCashNeedWithin3Months,
  isOneOffNeed,
  maxAllowedDiscountPercent,
  navFacilityPermitted,
  collateralNav,
  targetLtv,
  secondaryProceeds,
  avgSaleDiscount,
  postSaleQuarterlyDist,
  postDebtQuarterlyDist,
  structuredDealPossible
}) {
  if (!isCashNeedWithin3Months) {
    return {
      dealType: 'Strategic Framework',
      rationale: 'Cash need is beyond 3 months, use longer-term strategic liquidity planning.'
    };
  }
  
  if (isOneOffNeed && maxAllowedDiscountPercent >= 10) {
    if (secondaryProceeds >= cashNeed && avgSaleDiscount <= maxAllowedDiscountPercent && postSaleQuarterlyDist >= 3) {
      return {
        dealType: 'Secondary Sale Only',
        rationale: 'A secondary sale can meet the cash target within the discount and distribution constraints.'
      };
    }
  }
  
  if (navFacilityPermitted) {
    const facilitySize = collateralNav * targetLtv;
    const totalProceeds = secondaryProceeds + facilitySize;
    if (totalProceeds >= cashNeed && avgSaleDiscount <= maxAllowedDiscountPercent && postDebtQuarterlyDist >= 3) {
      return {
        dealType: 'Secondary + NAV Facility',
        rationale: 'Combining a partial secondary sale with a NAV facility meets the cash goal while preserving distribution constraints.'
      };
    }
  }
  
  if (structuredDealPossible) {
    return {
      dealType: 'Secondary + NAV + Structured JV/Preferred',
      rationale: 'Constraints are too tight for standard tools. A structured deal is required to bridge the gap.'
    };
  }
  
  return {
    dealType: 'Infeasible Constraints',
    rationale: 'Cannot meet the cash objective without relaxing one of the constraints (amount, time, discount cap, or distribution floor).'
  };
}

/**
 * Evaluates the optimal liquidity deal type for GP constraints.
 */
export function recommendGPDealType({
  isTimingIssue,
  isLiquidityNeedSmall,
  navPermitted,
  navCostLessThanDiscount,
  canSellNonCoreAtModestDiscount,
  strongPartnerAvailable,
  partnerProvidesMaterialValueAdd,
  assetNeedsMoreTime,
  lpDesireLiquidity
}) {
  if (assetNeedsMoreTime && lpDesireLiquidity) {
    return {
      dealType: 'Continuation Fund',
      rationale: 'Core assets require more time to maximize value, and existing LPs desire a liquidity option.'
    };
  }
  if (isTimingIssue && isLiquidityNeedSmall && navPermitted && navCostLessThanDiscount) {
    return {
      dealType: 'NAV Loan',
      rationale: 'Short-term timing gap, leverage permitted, and NAV loan cost is cheaper than secondary discount.'
    };
  }
  
  if (canSellNonCoreAtModestDiscount) {
    return {
      dealType: 'Secondary Sale of Portfolio Companies',
      rationale: 'Non-core assets can be sold at a modest discount with clean optics.'
    };
  }
  
  if (strongPartnerAvailable && partnerProvidesMaterialValueAdd) {
    return {
      dealType: 'Structured JV / Preferred',
      rationale: 'A strong partner can inject value-add capital while enabling upstream cash distributions.'
    };
  }
  
  return {
    dealType: 'Re-evaluate Constraints',
    rationale: 'No single clear solution fits the primary criteria. Requires bespoke structuring or relaxing LPAC constraints.'
  };
}
