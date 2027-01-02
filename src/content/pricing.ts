import { FACTS } from "./site";

export type Tier = {
  id: "trial" | "standard" | "pro" | "enterprise";
  name: string;
  price: string;
  unit: string;
  audience: string;
  features: string[];
  cta: string;
  source: string;
  featured?: boolean;
};

export const TIERS: Tier[] = [
  {
    id: "trial",
    name: "Free Trial",
    price: "Free",
    unit: `${FACTS.trialDays} days`,
    audience: "See Sabrina work on a sample portfolio.",
    features: [
      "Conversational strategies only",
      "1 user",
      "Ranked scenarios with Show Your Work",
      "No document upload or routing",
    ],
    cta: "Request trial access",
    source: "pricing-trial",
  },
  {
    id: "standard",
    name: "Standard",
    price: "$995",
    unit: "per user / month",
    audience: "Portfolios under $500mm AUM.",
    features: [
      "Full strategy optimization",
      "Financial document intelligence",
      "Action Assist and market routing",
      "Show Your Work on every answer",
    ],
    cta: "Request access",
    source: "pricing-standard",
  },
  {
    id: "pro",
    name: "Pro",
    price: "2 bps",
    unit: "of AUM / year",
    audience: "$500mm to $10bn AUM.",
    features: [
      "Everything in Standard",
      "4 users included",
      "Priced on assets, not seats",
      "Optional expert team add-on",
    ],
    cta: "Request access",
    source: "pricing-pro",
    featured: true,
  },
  {
    id: "enterprise",
    name: "Enterprise",
    price: "1 bp",
    unit: "of AUM / year",
    audience: "Portfolios over $10bn AUM.",
    features: [
      "Everything in Pro",
      "10 users included",
      "White-label available",
      "Optional expert team add-on",
    ],
    cta: "Book a demo",
    source: "pricing-enterprise",
  },
];

/** Calculator thresholds, in $ millions of AUM */
export const PRICING_RULES = {
  standardMax: 500,
  proMax: 10_000,
  standardMonthlyPerUser: 995,
  proBps: 2,
  enterpriseBps: 1,
  expertAddOnBps: { pro: 0.5, enterprise: 0.25 },
};

export const COMPARE_ROWS: { label: string; values: (string | boolean)[] }[] = [
  { label: "Price", values: ["Free", "$995 / user / mo", "2 bps / yr", "1 bp / yr"] },
  { label: "AUM band", values: ["Sample portfolio", "< $500mm", "$500mm – $10bn", "> $10bn"] },
  { label: "Users included", values: ["1", "Per seat", "4", "10"] },
  { label: "Conversational strategies", values: [true, true, true, true] },
  { label: "Show Your Work", values: [true, true, true, true] },
  { label: "Document intelligence", values: [false, true, true, true] },
  { label: "Action Assist and routing", values: [false, true, true, true] },
  { label: "Expert team add-on", values: [false, false, "+0.50 bps", "+0.25 bps"] },
  { label: "White-label", values: [false, false, false, "Available"] },
];

export const GLOSSARY = [
  {
    term: "AUM",
    body: "Assets under management: the total value of the private fund positions you want Sabrina to analyze.",
  },
  {
    term: "Basis point (bp)",
    body: "One hundredth of one percent. 2 bps a year on $500mm is 0.02% × $500,000,000 = $100,000.",
  },
  {
    term: "Soft dollars",
    // TODO(Q6): legal to approve the Section 28(e) wording before launch
    body: "Some institutions can pay for research and analytics through commission arrangements. Whether Sabrina qualifies depends on your own compliance review. We will share documentation on request. This is not legal advice.",
  },
];

/** Competitive highlights, as published on the Sabrina AI pricing page. */
export const OLD_WAY = {
  columns: ["Sabrina AI", "Risk Mgmt Software", "OCIO", "Secondary Advisor"],
  rows: [
    { label: "Fee", values: ["2bps", "3-5 bps", "20-100 bps", "50-100 bps"] },
    { label: "Transaction Required", values: ["No", "No", "No", "Yes"] },
    { label: "Hours Open", values: ["24/7", "24/7", "M-F 9-5+", "M-F 9-5+"] },
    { label: "Setup Fee", values: ["No", "Yes", "No", "Yes"] },
    { label: "Setup Times", values: ["2 weeks", "3-6 months", "1 month", "1 month"] },
    { label: "Multiple Optimizations", values: ["Yes", "Yes", "Limited", "Limited"] },
    { label: "Access to Experts Team", values: ["Yes", "No", "No", "Yes"] },
    { label: "White Label License", values: ["Yes", "No", "NA", "NA"] },
  ],
  footnote: "Information based on estimates and subject to change without notice. Services will vary by firm.",
};
