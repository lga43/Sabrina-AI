# PLACEHOLDERS.md

Every unverified claim, fake asset or open question in this build. Nothing here should ship as fact until the client confirms it.
Visible "Placeholder / Confirm" tags are rendered by `<Flag/>` and disappear when `NEXT_PUBLIC_HIDE_PLACEHOLDERS=1`.

## Assets that are placeholders
| Where | What | Needed from client |
|---|---|---|
| Home proof strip | 4 dashed "Logo placeholder" boxes | Customer/partner logos (Q7) |
| Our Story | 3 team cards ("Name to be provided"), advisors/counsel box | Names, photos, titles, bios (Q7) |
| Security | Certification cards (SOC 2, ISO 27001, pen-test, hosting) | Verified status only (Q5) |
| Footer / Contact / JSON-LD | LinkedIn URL `linkedin.com/company/sabrina-ai` is a guess | Real company page (`content/site.ts`) |
| Contact | Email `hello@sabrina-ai.example` | Real inbox (`NEXT_PUBLIC_CONTACT_EMAIL`) |
| Whole site | Logo mark is a simple "S" glyph; no brand assets used | Logo, colours, fonts, Mercury screenshots (Q8) |
| Insights | 3 draft articles with "Author to be provided" and invented dates | Real articles, authors, dates; replace typed content with MDX when ready |
| Login | UI-only form, not wired to auth | Existing auth provider/endpoint; keep `/login` route |
| Privacy / Terms | Structural drafts | Counsel-approved text (Q6) |

## Claims needing substantiation (Q3, Q5)
- "100x faster" and "10% of the cost" (home stats, comparison, content/home.ts, content/pricing.ts) are footnoted as internal estimates.
- Comparison table cells for Manual / OCIO / Risk software / Advisor are generalizations. Needs a source and legal review (Q3, Q6).
- "Encrypted. Your data is never used to train models." (hero trust line), "encrypted end to end", "counsel-reviewed model" (home security band, /security) (Q5).
- Access controls statement on /security is generic copy (Q5).
- Hero "Watch a 60-second demo" scrolls to the live scripted demo. No video exists.

## Facts that conflicted in the old site (single source: `content/site.ts` FACTS)
- Setup time: "A few days" vs "2 weeks" (Q4). Currently "A few days".
- Funnel: gated Request Access vs 3-day self-serve trial (Q1). Currently everything routes to Request Access, including trial.
- Tier entitlements (feature matrix on /pricing) were inferred from the brief and need confirmation.
- Pricing: Standard $995/user/mo (AUM < $500mm); Pro 2 bps ($500mm-$10bn, 4 users); Enterprise 1 bp (> $10bn, 10 users, white-label); add-on +0.50 / +0.25 bps. Taken from the brief.

## Named third parties (Q2)
- FundsXP is named on the home capabilities card, FAQ, and /product.
- Goldman Sachs, Lexington, Strategic Partners, Evercore, Jefferies, PJT are NOT named anywhere. Demo buyers are "Buyer A/B/C"; demo funds are fictional.

## Legal (Q6)
- Section 28(e)/soft-dollar wording on /pricing is generic, pending legal wording.
- "Section 4(a)(1/1/2)" is not reproduced as a claim; flagged in /terms as likely 4(a)(1½).
- Footer disclaimer and demo disclaimer wording (`DISCLAIMER`, `DEMO_DISCLAIMER`) need approval.

## FAQ answers needing client confirmation
- "Do you take a fee on transactions?" (answer assumes disclosed before approval)
- "Who are the buyers?" (depends on Q2)
- "How are secondary prices estimated?" (methodology description is generic)

## Operational
- `LEADS_WEBHOOK_URL` is unset: in production the form returns an error until set (Q9). In dev it logs and succeeds.
- Rate limiting is in-memory per instance. Add Vercel WAF/Upstash before launch.
- Vercel Analytics is installed (`@vercel/analytics`); events contain no PII.
