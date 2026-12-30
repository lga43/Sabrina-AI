# Sabrina AI Website & Chat Platform

Marketing site and AI-powered private-markets secondary liquidity workspace built with **Next.js 16 (App Router, Turbopack)**, **React 19**, **TypeScript**, and **Tailwind CSS v4**.

The `/chat` workspace embeds the **FundsXP AI engine** (`src/lib/fundsxp/`), combining deterministic secondary pricing calculators, portfolio parsers, and a constrained portfolio optimizer with **MiniMax M3** (via OpenRouter), file ingestion (`.pdf`, `.docx`, `.xlsx`, `.csv`, `.txt`, `.md`), saved portfolios in **Supabase**, and `.docx` report export.

---

## Quick Start

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) for the landing page or [http://localhost:3000/chat](http://localhost:3000/chat) for the chat dashboard.

### Available Scripts

| Script | Description |
|---|---|
| `npm run dev` | Start Next.js development server (`next dev`) |
| `npm run build` | Build production bundle (`next build`) |
| `npm run start` | Serve production build (`next start`) |
| `npm run lint` | Run ESLint (`eslint`) |
| `npm run typecheck` | Generate Next.js route types, then type-check (`next typegen && tsc --noEmit`) |
| `npm test` | Run Vitest suite (`vitest run` — 14 files, 153 tests) |
| `npm run setup:supabase` | Run one-time Supabase table & storage bucket setup |

---

## Architecture & Routes

### App Pages (`src/app/`)

| Route | Purpose |
|---|---|
| `/` | Marketing landing page, interactive scripted demo, and scenarios |
| `/chat` | Authenticated AI chat dashboard (`src/components/chat/ChatApp.tsx`) |
| `/pricing` | Plan tiers & fee structure (`Standard`, `Pro`, `Enterprise`) |
| `/our-story` | Company overview and team placeholders |
| `/insights` | News Room / draft articles |
| `/contact` | Contact page |
| `/request-access` | Access request lead form (backed by Server Action `src/app/actions.ts`) |
| `/login` | Dedicated login route |
| `/disclaimer`, `/privacy`, `/terms` | Legal pages (`src/content/legal.ts`) |
| `/opengraph-image`, `/robots.txt`, `/sitemap.xml` | Metadata & SEO routes |

### API Routes (`src/app/api/`)

| Endpoint | Max Duration | Purpose |
|---|---|---|
| `POST /api/chat` | `300s` | Validates session/plan/usage, assembles FundsXP system prompt, and streams `minimax/minimax-m3` via OpenRouter (with hidden reasoning stripped). Falls back to demo responses if `OPENROUTER_API_KEY` is unset. |
| `POST /api/parse-file` | `60s` | Paid plans only (`plan.upload === true`). Extracts text and priced portfolio holdings from `.pdf`, `.docx`, `.xlsx`, `.csv`, `.txt`, `.md` up to 10 MB (`src/lib/extractFile.ts`). |
| `GET /api/portfolios` | `60s` | Lists saved portfolios for the signed-in user (`owner_email`). |
| `POST /api/portfolios` | `60s` | Paid plans only. Classifies an uploaded file using `minimax/minimax-m3.1-flash` (`src/lib/portfolios/classify.ts`) and saves portfolio files to Supabase Storage + `public.portfolios`. |
| `GET /api/portfolios/[id]` | — | Returns a 60-second signed Supabase Storage download URL for an owned portfolio. |
| `DELETE /api/portfolios/[id]` | — | Deletes an owned portfolio record and its stored file. |
| `GET /api/auth/challenge` | — | Issues a signed arithmetic human-verification challenge (used when Turnstile is not configured). |
| `POST /api/auth/signup` | — | Creates a `trial` user (3-day trial, 5 prompts/day, no file upload). |
| `POST /api/auth/login` | — | Verifies password (`scrypt`) and sets `httpOnly` HMAC-signed cookie `sabrina_session` (14 days). |
| `POST /api/auth/logout` | — | Clears `sabrina_session`. |
| `GET /api/me` | — | Returns current user snapshot, plan entitlements, and daily usage. |

### FundsXP AI Engine & Key Modules (`src/lib/`)

- **Prompt & LLM orchestration (`src/lib/fundsxp/`):**
  - `orchestrator.mjs`, `prompt.mjs`, `minimax.mjs`, `reasoningFilter.mjs`
  - `knowledgeRetrieval.mjs` + 40 curated JSON documents in `src/lib/fundsxp/knowledge/`
  - Deterministic pricing & optimization: `pricingCalculator.mjs`, `dealTypeEngine.mjs`, `fundStrategies.mjs`, `portfolioParser.mjs`, `portfolioValidation.mjs`, `portfolioOptimizer.mjs`, `lagrangeOptimizer.mjs`, `rankingFacts.mjs`, `saleInstructions.mjs`, `basePriceConfig.json`
  - Client answer formatting (`src/lib/fundsxp/client/`): `prepareAnswer.ts`, `stripReasoning.ts`, `tableUtils.ts`, `clientWording.ts`
- **File parsing (`src/lib/extractFile.ts`):** Uses `pdf-parse` (lazy-loaded only for `.pdf` with serverless `CanvasFactory` and built-in worker), `mammoth` (`.docx`), `xlsx` (`.xlsx`/`.csv`), and UTF-8 text (`.txt`/`.md`).
- **Word export (`src/lib/export/chatDocx.ts`):** Client-side `.docx` export from the chat header with markdown/JSON table rendering and Sabrina branding.
- **Portfolios (`src/lib/portfolios/`):** AI classification (`classify.ts`) and Supabase Storage/DB persistence (`storage.ts`).
- **Auth, Plans & Store (`src/lib/`):** `auth.ts`, `session.ts`, `plans.ts`, `store.ts`.

---

## Environment Variables

Configure `.env.local` locally and add production values in Vercel Project Settings.

| Variable | Required | Purpose |
|---|---|---|
| `OPENROUTER_API_KEY` | For live AI | OpenRouter API key used by `minimax/minimax-m3` (`/api/chat`) and `minimax/minimax-m3.1-flash` (`/api/portfolios`). Without it, `/api/chat` returns demo replies. |
| `AUTH_SECRET` | **Yes (prod)** | HMAC signing secret for session cookies and signup challenges. `src/lib/auth.ts` throws in production if unset; falls back to a dev secret in development. |
| `DEMO_EMAIL` | Optional | Seeds a demo user on the `pro` plan (uploads enabled) surviving ephemeral resets. |
| `DEMO_PASSWORD` | Optional | Password for `DEMO_EMAIL`. |
| `SUPABASE_URL` | For portfolios | Supabase Project URL (`Project Settings → API`). |
| `SUPABASE_SERVICE_ROLE_KEY` | For portfolios | Supabase `service_role` key (server-only; never expose to the client). |
| `SUPABASE_DB_URL` | Setup script only | Postgres connection URI (`Project Settings → Database`), used only by `npm run setup:supabase` to apply `supabase/migrations/0001_portfolios.sql`. |
| `LEADS_WEBHOOK_URL` | **Yes (prod leads)** | Webhook URL receiving `/request-access` submissions (`src/app/actions.ts`). In production, form submission errors if unset; in dev, it logs and succeeds. |
| `SITE_URL` | Optional | `HTTP-Referer` header sent to OpenRouter (defaults to `http://localhost:3000`). |
| `NEXT_PUBLIC_SITE_URL` | Optional | Canonical URL for metadata/SEO (`src/content/site.ts`). |
| `NEXT_PUBLIC_CONTACT_EMAIL` | Optional | Public contact email displayed in site copy (`src/content/site.ts`). |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Optional | Cloudflare Turnstile site key for signup verification. If unset, falls back to the signed math challenge. |
| `TURNSTILE_SECRET_KEY` | Optional | Cloudflare Turnstile server secret key. |
| `NEXT_PUBLIC_HIDE_PLACEHOLDERS` | Optional | Set to `1` to hide `<Flag/>` placeholder badges once client copy/assets are finalized. |

---

## Saved Portfolios Setup (Supabase)

When a signed-in user on a paid plan uploads a file in chat, `minimax/minimax-m3.1-flash` checks whether it is a portfolio. Detected portfolios are stored in a private Supabase Storage bucket (`portfolios`) and indexed in `public.portfolios` (keyed by `owner_email` with RLS enabled and no public policies). Without `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, chat continues to work and **Your portfolios** reports that storage is not configured.

1. Set `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `SUPABASE_DB_URL` in `.env.local`.
2. Run the one-time setup script:
   ```bash
   npm run setup:supabase
   ```
   If you prefer not to set `SUPABASE_DB_URL`, paste [`supabase/migrations/0001_portfolios.sql`](supabase/migrations/0001_portfolios.sql) into the Supabase SQL Editor, then run `npm run setup:supabase` to verify/create the private `portfolios` bucket.
3. On Vercel, add `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to the project's environment variables.

---

## Vercel Deployment Notes

- `vercel.json` pins the framework to `nextjs`, and `.vercelignore` excludes `.env*`, `.claude`, and `.next`.
- `next.config.ts` enables `cacheComponents: true` and `partialPrefetching: true`, marks `pdf-parse`, `pdfjs-dist`, and `@napi-rs/canvas` as `serverExternalPackages`, and sets `outputFileTracingIncludes` for `./node_modules/@napi-rs/**/*` on `/api/parse-file` and `/api/portfolios` so PDF extraction works in serverless environments.

---

## Pre-Launch Handoff Checklist & Known Limitations

1. **Untrack `.env.local` & Rotate Keys:** `.env.local` was committed on `fundsxp-ai-port` (`58ec5b2`) and is currently tracked in git. Before pushing to a shared/public repo or handing off production, run `git rm --cached .env.local` (`.gitignore` already ignores `.env*`), commit the removal, and rotate any exposed keys (`OPENROUTER_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DEMO_PASSWORD`).
2. **Replace Demo User Store (`src/lib/store.ts`):** User accounts and daily prompt counts are currently stored in `os.tmpdir()/sabrina-users.json` with an in-memory cache. On Vercel/serverless, this is ephemeral across instances and redeploys. Migrate `findByEmail`, `findById`, `createUser`, and `bumpUsage` to a persistent database (e.g., Supabase Postgres) before onboarding real users.
3. **Production Rate Limiting:** Signup/login (`src/lib/auth.ts`) and lead submissions (`src/app/actions.ts`) use in-memory `Map` rate limiters per server instance. Place Vercel WAF or Upstash Redis in front for production traffic.
4. **Browser-Local Chat History:** Chat threads in `ChatApp.tsx` are saved in browser `localStorage` (`sabrina_chats_<email>`), not on the server.
5. **Client Copy & Placeholder Review:** Review [`PLACEHOLDERS.md`](PLACEHOLDERS.md) for all draft copy, logos, team bios, legal text, and claims requiring client/counsel approval before launch.
