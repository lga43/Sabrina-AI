/**
 * FundsXP Fund Strategy Taxonomy
 * Complete official list of strategy and sub-strategy base/sub scores
 * derived from the Fund Matrix Secondary Price Formula (Document 1, 2026-09-03).
 *
 * Formula:
 *   Secondary Median Price (% of NAV) =
 *     Strategy Base Price
 *     + Sub-Strategy Score
 *     + Fund Preliminary Total Score (5 dimensions, each 1-5)
 *     - Adjustments (Feeder/FOF, Offshore)
 */

export const FUND_STRATEGIES = {
  // === PRIVATE CAPITAL: BUYOUT ===
  Buyout_Mega:                   { baseScore: 70.15, subScore: 4.15, display: 'Buyout — Mega (EVs >$5B)' },
  Buyout_Large:                  { baseScore: 70.15, subScore: 4.55, display: 'Buyout — Large ($1–5B EVs)' },
  Buyout_Middle_Market:          { baseScore: 70.15, subScore: 5.00, display: 'Buyout — Middle Market ($100M–$1B EVs)' },
  Buyout_Lower_Middle_Market:    { baseScore: 70.15, subScore: 3.55, display: 'Buyout — Lower Middle Market (<$100M EVs)' },
  Secondaries_Direct:            { baseScore: 70.15, subScore: 4.10, display: 'Secondaries — Direct' },
  Secondaries_Funds:             { baseScore: 70.15, subScore: 4.58, display: 'Secondaries — Fund of Funds' },

  // === PRIVATE CAPITAL: GROWTH ===
  Growth_Balanced:               { baseScore: 69.45, subScore: 4.05, display: 'Growth — Balanced (Early, Mid, Late Stage)' },
  Growth:                        { baseScore: 69.45, subScore: 5.00, display: 'Growth' },
  Co_Investment:                 { baseScore: 69.45, subScore: 4.15, display: 'Co-Investment' },

  // === PRIVATE CAPITAL: DISTRESSED DEBT ===
  Distressed_Debt:               { baseScore: 67.85, subScore: 4.25, display: 'Distressed Debt' },
  Special_Situations:            { baseScore: 67.85, subScore: 4.15, display: 'Special Situations' },
  Turnaround:                    { baseScore: 67.85, subScore: 3.58, display: 'Turnaround' },
  Venture_Debt:                  { baseScore: 67.85, subScore: 3.45, display: 'Venture Debt' },

  // === PRIVATE CAPITAL: INFRASTRUCTURE ===
  Infrastructure:                { baseScore: 69.75, subScore: 4.55, display: 'Infrastructure' },

  // === PRIVATE CAPITAL: LOANS / PRIVATE CREDIT ===
  Loans_Mezzanine_Pfd_Equity:    { baseScore: 69.25, subScore: 4.15, display: 'Mezzanine / Preferred Equity' },
  Private_Credit_Mezz_Sub_Debt:  { baseScore: 69.25, subScore: 4.25, display: 'Private Credit — Mezzanine Subordinated Debt' },
  Private_Credit_Senior_Secured: { baseScore: 69.25, subScore: 4.75, display: 'Private Credit — Senior Secured (Direct)' },

  // === PRIVATE CAPITAL: NATURAL RESOURCES ===
  Natural_Resources_Agriculture: { baseScore: 67.75, subScore: 3.55, display: 'Natural Resources — Agriculture & Farmland' },
  Natural_Resources_Energy:      { baseScore: 67.75, subScore: 4.25, display: 'Natural Resources — Energy' },
  Natural_Resources_Metals:      { baseScore: 67.75, subScore: 4.15, display: 'Natural Resources — Metals & Mining' },
  Natural_Resources_Renewables:  { baseScore: 67.75, subScore: 3.52, display: 'Natural Resources — Renewables' },
  Natural_Resources_Timberland:  { baseScore: 67.75, subScore: 4.05, display: 'Natural Resources — Timberland' },
  Natural_Resources_Water:       { baseScore: 67.75, subScore: 4.58, display: 'Natural Resources — Water' },

  // === PRIVATE CAPITAL: REAL ESTATE ===
  Real_Estate_Core:              { baseScore: 63.55, subScore: 4.57, display: 'Real Estate — Core' },
  Real_Estate_Core_Plus:         { baseScore: 63.55, subScore: 4.15, display: 'Real Estate — Core Plus' },
  Real_Estate_Opportunistic:     { baseScore: 63.55, subScore: 3.55, display: 'Real Estate — Opportunistic' },
  Real_Estate_Value_Add:         { baseScore: 63.55, subScore: 4.25, display: 'Real Estate — Value Add' },

  // === PRIVATE CAPITAL: VENTURE ===
  Venture_Seed:                  { baseScore: 62.35, subScore: 3.51, display: 'Venture — Seed' },
  Venture_Early_Stage:           { baseScore: 62.35, subScore: 3.75, display: 'Venture — Early Stage' },
  Venture_Late_Stage:            { baseScore: 62.35, subScore: 4.05, display: 'Venture — Late Stage' },

  // === HEDGE FUNDS: EQUITY LONG/SHORT ===
  HF_Long_Short_Equity:          { baseScore: 69.75, subScore: 4.25, display: 'Equity Hedge — Long/Short Equity' },
  HF_Equity_Market_Neutral:      { baseScore: 69.75, subScore: 4.50, display: 'Equity Hedge — Market Neutral' },
  HF_Sector_Focused:             { baseScore: 69.75, subScore: 4.00, display: 'Equity Hedge — Sector Focused' },

  // === HEDGE FUNDS: EVENT-DRIVEN ===
  HF_Merger_Arb:                 { baseScore: 68.50, subScore: 4.50, display: 'Event-Driven — Merger Arbitrage' },
  HF_Distressed_Restructuring:   { baseScore: 68.50, subScore: 3.75, display: 'Event-Driven — Distressed/Restructuring' },
  HF_Activist:                   { baseScore: 68.50, subScore: 3.75, display: 'Event-Driven — Activist' },

  // === HEDGE FUNDS: GLOBAL MACRO & FUTURES ===
  HF_Global_Macro:               { baseScore: 68.25, subScore: 4.00, display: 'Global Macro & Futures — Global Macro' },
  HF_Managed_Futures:            { baseScore: 68.25, subScore: 3.75, display: 'Global Macro & Futures — Managed Futures' },

  // === HEDGE FUNDS: RELATIVE VALUE ===
  HF_Fixed_Income_Arb:           { baseScore: 70.25, subScore: 4.50, display: 'Relative Value — Fixed Income Arbitrage' },
  HF_Convertible_Arb:            { baseScore: 70.25, subScore: 4.25, display: 'Relative Value — Convertible Arbitrage' },
  HF_Volatility_Arb:             { baseScore: 70.25, subScore: 4.10, display: 'Relative Value — Volatility Arbitrage' },
};

/**
 * Fund Profile Scoring Dimensions (each scored 1–5).
 * These are the 5 factors that make up the Fund's Preliminary Total Score.
 */
export const FUND_SCORE_TABLES = {
  /** Capital Called % of Commitment */
  calledPct: (pct) => {
    if (pct >= 90) return 5;
    if (pct >= 70) return 4;
    if (pct >= 55) return 3;
    if (pct >= 25) return 2;
    return 1;
  },

  /** Fund Age in years (calculated from vintage year to current date) */
  fundAge: (years) => {
    if (years >= 7 && years <= 9) return 5;
    if (years >= 4 && years <= 6) return 4;
    if (years >= 10 && years <= 12) return 2;
    if (years >= 1 && years <= 3) return 1;
    return 1; // 13+ years
  },

  /** Primary Investment Region */
  region: (regionStr = '') => {
    const r = regionStr.toLowerCase();
    if (/usa|canada|north america|us/.test(r)) return 5;
    if (/western europe|europe/.test(r)) return 4;
    return 3; // Rest of World
  },

  /** Investment Multiple (TVPI = Cumulative Distributions + Remaining Value / Capital Contributed) */
  investmentMultiple: (tvpi) => {
    if (tvpi >= 1.5) return 5;
    if (tvpi >= 1.0) return 4;
    return 2; // < 1.0x
  },

  /** Fund Total Commitment Size */
  commitmentSize: (amountUSD) => {
    if (amountUSD >= 2_000_000_000) return 5;          // >$2B
    if (amountUSD >= 500_000_000) return 4;            // $500M–$1.9B
    if (amountUSD >= 100_000_000) return 3;            // $100M–$499M
    return 2;                                           // <$100M
  },
};

/**
 * Adjustment penalties applied to the Fund's Preliminary Total Score.
 * Returns a multiplier (e.g. 0.925 = -7.5%).
 */
export const FUND_ADJUSTMENTS = {
  feederOrFOF: 0.925,   // -7.5% for Feeder Fund, Fund of Funds, or <$1M NAV
  offshore: 0.95,       // -5% for offshore fund
};

/**
 * Continuation Fund Profile Scoring Dimensions (each scored 1-5).
 */
export const CF_SCORE_TABLES = {
  /** Capital Called % of Commitment */
  calledPct: (pct) => {
    if (pct >= 90) return 5;
    if (pct >= 70) return 4;
    if (pct >= 55) return 3;
    if (pct >= 25) return 2;
    return 1;
  },

  /** Projected Holding Period or Underlying Fund Age */
  holdingPeriod: (years) => {
    if (years <= 5) return 5;
    if (years <= 7) return 4;
    return 3; // >8 or 13+ years scores 3
  },

  /** Primary Investment Region */
  region: (regionStr = '') => {
    const r = regionStr.toLowerCase();
    if (/usa|canada|north america|us/.test(r)) return 5;
    if (/western europe|europe/.test(r)) return 4;
    return 3;
  },

  /** Prior Investment Performance (Multiple) - aligned with backtest where 1.5x IM = 5 */
  investmentMultiple: (tvpi) => {
    if (tvpi >= 1.5) return 5;
    if (tvpi >= 1.25) return 4;
    return 2;
  },

  /** Single Asset Fund */
  singleAsset: (isSingleAsset) => {
    return isSingleAsset ? 5 : 4;
  },

  /** CF Commitment Size ($M) */
  commitmentSize: (sizeMillions) => {
    if (sizeMillions >= 1000) return 5; // $1B+ = 5
    if (sizeMillions >= 500) return 4;  // $500M-$1B = 4
    return 3;
  }
};

/**
 * Continuation Fund Adjustments
 */
export const CF_ADJUSTMENTS = {
  feederOrFOF: 0.925,   // -7.5%
};

/**
 * Continuation Fund Terms Scoring Dimensions (each scored 1-5, or 1/3/4/5).
 * Used for the CF Terms Evaluation Engine.
 */
export const CF_TERMS_SCORE_TABLES = {
  calledPct: (pct) => {
    if (pct >= 90) return 5;
    if (pct >= 70) return 4;
    if (pct >= 55) return 3;
    if (pct >= 25) return 2;
    return 1;
  },
  holdingPeriod: (years) => {
    if (years <= 5) return 5;
    if (years <= 7) return 4;
    return 3;
  },
  distributeCrystallizedCarry: (distribute) => {
    return distribute ? 1 : 5;
  },
  priorInvestmentMultiple: (tvpi) => {
    if (tvpi >= 1.75) return 5;
    if (tvpi >= 1.25) return 4;
    return 2;
  },
  singleAsset: (isSingleAsset) => {
    return isSingleAsset ? 5 : 4;
  },
  projectedNetMOIC: (moic) => {
    if (moic >= 2.5) return 5;
    if (moic >= 1.5) return 4;
    return 3;
  },
  projectedNetIRR: (irr) => {
    if (irr >= 20) return 5;
    if (irr >= 12) return 4;
    return 3;
  },
  managementFee: (feePct) => {
    if (feePct <= 1.0) return 5;
    if (feePct < 1.5) return 4; // 1.1 - <1.5%
    return 3; // 1.5 - 2.0%+
  },
  carriedInterest: (carryPct) => {
    if (carryPct <= 10) return 5;
    if (carryPct <= 15) return 4;
    return 3;
  },
  preferredReturn: (prefPct) => {
    if (prefPct >= 6) return 5; // >6-8%
    if (prefPct >= 3) return 4;
    return 3;
  },
  gpCapitalContribution: (contribPct) => {
    if (contribPct >= 7) return 5; // >7-15%+
    if (contribPct >= 3) return 4;
    return 3;
  },
  superCarriedInterest: (hasSuperCarry) => {
    return hasSuperCarry ? 3 : 5;
  }
};
