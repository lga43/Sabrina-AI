/**
 * Plans and usage limits for the chat product. Prices and AUM bands come from the Sabrina AI pricing page.
 * The free-trial daily prompt cap is a placeholder (see PLACEHOLDERS.md): change it here.
 */
export type PlanId = "trial" | "standard" | "pro" | "enterprise";

export type Plan = {
  id: PlanId;
  name: string;
  price: string;
  unit: string;
  audience: string;
  /** Prompts per day. null = no cap (fair use applies). */
  dailyPrompts: number | null;
  /** Days of access after sign-up. null = ongoing. */
  trialDays: number | null;
  upload: boolean;
  users: number;
  features: string[];
};

export const PLANS: Record<PlanId, Plan> = {
  trial: {
    id: "trial",
    name: "Free Trial",
    price: "Free",
    unit: "3 days",
    audience: "Try Sabrina on your own questions.",
    dailyPrompts: 5,
    trialDays: 3,
    upload: false,
    users: 1,
    features: ["5 prompts per day", "Conversational mode only", "No document upload", "1 user"],
  },
  standard: {
    id: "standard",
    name: "Standard",
    price: "$995",
    unit: "per user / month",
    audience: "AUM under $500mm",
    dailyPrompts: null,
    trialDays: null,
    upload: true,
    users: 1,
    features: ["Unlimited prompts", "Advanced optimization reasoning", "Document upload", "24/7 access"],
  },
  pro: {
    id: "pro",
    name: "Pro",
    price: "2 bps",
    unit: "of AUM / year",
    audience: "AUM $500mm to $10 billion",
    dailyPrompts: null,
    trialDays: null,
    upload: true,
    users: 4,
    features: ["Everything in Standard", "4 users", "Expert team access (+0.50 bps/yr)", "24/7 expert support"],
  },
  enterprise: {
    id: "enterprise",
    name: "Enterprise",
    price: "1 bp",
    unit: "of AUM / year",
    audience: "AUM over $10 billion",
    dailyPrompts: null,
    trialDays: null,
    upload: true,
    users: 10,
    features: ["Everything in Pro", "10 users", "Expert team access (+0.25 bps/yr)", "White-label available"],
  },
};

export const TRIAL_MS = 3 * 24 * 60 * 60 * 1000;
