/**
 * Single source of truth for site-wide copy and facts.
 * Anything marked TODO is an unverified claim or asset — see PLACEHOLDERS.md.
 */

export const SITE = {
  name: "Sabrina AI",
  tagline: "Rebalance your private fund portfolio in seconds, not weeks.",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "https://sabrina-ai-alpha.vercel.app",
  // TODO: replace with the real company page (the old site linked to generic linkedin.com)
  linkedin: "https://www.linkedin.com/company/sabrina-ai",
  email: process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "info@sabrinai.com",
};

/** Facts that appear in more than one place. Change here, change everywhere. */
export const FACTS = {
  // TODO(Q4): brief conflicts — "a few days" (Our Story) vs "2 weeks" (old Pricing)
  setupTime: "A few days",
  trialDays: 3,
  replyTime: "1 business day",
};

export const NAV = [
  { label: "Home", href: "/" },
  { label: "Solution", href: "/#solution" },
  { label: "Pricing", href: "/pricing" },
  { label: "News Room", href: "/insights" },
  { label: "Our Story", href: "/our-story" },
] as const;

export const FOOTER = [
  { label: "Home", href: "/" },
  { label: "Solution", href: "/#solution" },
  { label: "Pricing", href: "/pricing" },
  { label: "News Room", href: "/insights" },
  { label: "Our Story", href: "/our-story" },
  { label: "Contact", href: "/contact" },
  { label: "Log In", href: "/chat?auth=login" },
];

export const DISCLAIMER =
  "Sabrina AI provides software for analysis and workflow. Nothing on this site is investment, legal or tax advice, or an offer to buy or sell any security. Sabrina is intended for qualified investors and institutions. Example outputs are illustrative, not predictions or guarantees of results. See Terms.";

export const DEMO_DISCLAIMER =
  "Illustrative data. Not investment advice. For qualified investors. Results shown are examples only.";
