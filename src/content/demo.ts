/**
 * Scripted scenarios for the homepage chat demo.
 * All fund names and numbers are fictional and shown as "Illustrative".
 * The <ChatDemo/> component only reads this shape, so a real backend can
 * replace the script later by producing the same structure.
 */

export type Col = { key: string; label: string; align?: "left" | "right" };

export type DemoScenario = {
  id: string;
  chip: string;
  prompt: string;
  thinking: string[];
  thoughtFor: string;
  intro: string;
  tableTitle: string;
  columns: Col[];
  rows: Record<string, string>[];
  metrics: { label: string; value: string; note?: string }[];
  work: string[];
  outro: string;
};

export const DEMO_SCENARIOS: DemoScenario[] = [
  {
    id: "liquidity",
    chip: "I need $100M by March 31 and $10M annual cash flow",
    prompt: "I need $100M by March 31 and $10M annual cash flow.",
    thinking: [
      "Reading 14 fund positions and capital account statements",
      "Pulling secondary price estimates",
      "Running 12,480 sale and financing scenarios",
      "Ranking by proceeds, timing and cash flow kept",
    ],
    thoughtFor: "Analysed 12,480 scenarios in 2.4s",
    intro:
      "Best plan: sell four positions for $102.4M, closing around March 17. You keep the funds that are still distributing, which projects to $10.6M of cash flow over the next twelve months.",
    tableTitle: "Recommended sales, ranked",
    columns: [
      { key: "rank", label: "#" },
      { key: "fund", label: "Fund" },
      { key: "strategy", label: "Strategy" },
      { key: "nav", label: "NAV", align: "right" },
      { key: "bid", label: "Est. bid", align: "right" },
      { key: "proceeds", label: "Proceeds", align: "right" },
    ],
    rows: [
      { rank: "1", fund: "Harbor Growth Partners IV", strategy: "Growth", nav: "$38.0M", bid: "97%", proceeds: "$36.9M" },
      { rank: "2", fund: "Meridian Buyout Fund VIII", strategy: "Buyout", nav: "$31.5M", bid: "94%", proceeds: "$29.6M" },
      { rank: "3", fund: "Linden Infrastructure II", strategy: "Infrastructure", nav: "$22.0M", bid: "99%", proceeds: "$21.8M" },
      { rank: "4", fund: "Cobalt Credit Opportunities III", strategy: "Credit", nav: "$15.0M", bid: "94%", proceeds: "$14.1M" },
    ],
    metrics: [
      { label: "Cash raised", value: "$102.4M", note: "$2.4M above target" },
      { label: "Annual cash flow kept", value: "$10.6M", note: "Floor was $10M" },
      { label: "Target date", value: "Mar 17", note: "14 days early" },
    ],
    work: [
      "Your target is $100M by March 31, so proceeds must clear $100M after a buffer for fees and price drift.",
      "Each sale is NAV × estimated bid. For example, $38.0M × 97% = $36.9M.",
      "The four sales add up to $102.4M, which leaves a $2.4M cushion.",
      "The funds you keep are projected to distribute $10.6M over twelve months, above your $10M floor.",
      "Plans that sold a distributing fund instead were ranked lower because they missed the cash-flow floor.",
    ],
    outro: "Approve to send this package to matched buyers. You can edit any position first.",
  },
  {
    id: "zero-loss",
    chip: "Sell $100M with ~zero realized loss",
    prompt: "Sell $100M of positions with approximately zero realized loss.",
    thinking: [
      "Reading cost basis for every position",
      "Filtering positions priced at or near cost",
      "Running 9,860 combinations",
      "Ranking by net realized result",
    ],
    thoughtFor: "Analysed 9,860 combinations in 1.9s",
    intro:
      "Three positions raise $100.4M with a net realized gain of $5.4M. One position sells slightly below cost, and the other two more than cover it.",
    tableTitle: "Recommended sales, ranked",
    columns: [
      { key: "rank", label: "#" },
      { key: "fund", label: "Fund" },
      { key: "nav", label: "NAV", align: "right" },
      { key: "bid", label: "Est. bid", align: "right" },
      { key: "cost", label: "Cost basis", align: "right" },
      { key: "result", label: "Realized", align: "right" },
    ],
    rows: [
      { rank: "1", fund: "Linden Infrastructure II", nav: "$40.0M", bid: "101%", cost: "$36.0M", result: "+$4.4M" },
      { rank: "2", fund: "Harbor Growth Partners IV", nav: "$34.0M", bid: "98%", cost: "$31.0M", result: "+$2.3M" },
      { rank: "3", fund: "Alder Real Assets I", nav: "$26.7M", bid: "100%", cost: "$28.0M", result: "−$1.3M" },
    ],
    metrics: [
      { label: "Proceeds", value: "$100.4M" },
      { label: "Net realized", value: "+$5.4M", note: "No net loss" },
      { label: "Positions sold", value: "3", note: "of 14" },
    ],
    work: [
      "Realized result = sale price − cost basis. A sale only counts as a loss when the price is below cost.",
      "Linden sells at 101% of NAV, $4.4M above cost. Harbor sells $2.3M above cost.",
      "Alder sells $1.3M below cost. It is included because it brings the total to $100M.",
      "Net across all three: +$4.4M + $2.3M − $1.3M = +$5.4M.",
    ],
    outro: "Approve to route these three positions, or ask me to exclude any of them.",
  },
  {
    id: "sale-vs-loan",
    chip: "Compare a secondary sale vs. NAV loan",
    prompt: "Compare a secondary sale vs. a NAV loan to raise $100M.",
    thinking: [
      "Pricing a secondary sale across the portfolio",
      "Pulling indicative NAV loan terms",
      "Modeling twelve-month cash cost",
      "Comparing realized impact and time to cash",
    ],
    thoughtFor: "Analysed 3 structures in 1.6s",
    intro:
      "Per $100M raised, a sale costs less over time but locks in a discount. A NAV loan keeps your positions but costs interest every year. A 50/50 blend is the best balance over a twelve-month horizon.",
    tableTitle: "Structures compared, per $100M raised",
    columns: [
      { key: "option", label: "Option" },
      { key: "cost", label: "Cost" },
      { key: "impact", label: "Realized impact" },
      { key: "time", label: "Time to cash", align: "right" },
    ],
    rows: [
      { option: "Secondary sale", cost: "~6% discount ($6.2M, one-time)", impact: "Loss of $6.2M", time: "5–7 wks" },
      { option: "NAV loan", cost: "~9.5% interest ($9.5M / yr)", impact: "None, positions kept", time: "3–5 wks" },
      { option: "50/50 blend", cost: "$3.1M discount + $4.8M / yr", impact: "Loss of $3.1M", time: "5–6 wks" },
    ],
    metrics: [
      { label: "Lowest one-time cost", value: "NAV loan" },
      { label: "Lowest 12-month cost", value: "Sale", note: "$6.2M vs. $9.5M" },
      { label: "Suggested", value: "Blend", note: "Balanced" },
    ],
    work: [
      "Sale cost is one-time: a 6% discount on $100M is about $6.2M after fees.",
      "Loan cost repeats: about 9.5% a year on $100M is $9.5M each year you hold it.",
      "Over twelve months the sale is cheaper by $3.3M. Over two years the gap widens.",
      "The blend splits both: half the discount, half the interest, and a smaller position sold.",
    ],
    outro: "Approve to request quotes for the blended structure, or pick either option on its own.",
  },
];
