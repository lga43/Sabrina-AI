# Sabrina AI: code handoff

Start here, then read `README.md` for the full reference (routes, modules, every environment variable, Supabase and Vercel notes).

## What this is

The Sabrina AI website and its `/chat` workspace. It is a Next.js 16 app (React 19, TypeScript, Tailwind v4). The chat runs the FundsXP AI engine, ported into `src/lib/fundsxp/`:

- Deterministic secondary pricing, a portfolio parser and a sale optimizer feed "ground truth" into the prompt, and MiniMax M3 (through OpenRouter) writes the answer.
- File upload: PDF, DOCX, XLSX, CSV, TXT and MD, up to 10 MB, on paid plans.
- Saved portfolios: after an upload, MiniMax M3.1 Flash decides whether the file is a portfolio. If it is, the file is stored in Supabase and shown under **Your portfolios** (Use in chat, Download, Delete).
- Export: any chat downloads as a branded Word document.

## Run it locally

Needs Node.js 20 or later.

```bash
npm install
cp .env.example .env.local   # then fill in the values (see below)
npm run dev                  # http://localhost:3000 and /chat
```

Checks: `npm test` (153 tests), `npm run typecheck`, `npm run lint`, `npm run build`.

## Keys are not included

This package has no secrets and no git history; earlier commits contained keys. You need your own values in `.env.local`, from `.env.example`:

| Needed for | Variables |
|---|---|
| Live AI answers | `OPENROUTER_API_KEY` (without it the chat gives demo replies) |
| Production sign-in | `AUTH_SECRET` (any long random string; the command is in `.env.example`) |
| A ready-made Pro test account | `DEMO_EMAIL`, `DEMO_PASSWORD` |
| Saved portfolios | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, then run the SQL in `supabase/migrations/0001_portfolios.sql` once |
| Lead form in production | `LEADS_WEBHOOK_URL` |

Everything else is optional. Ask the project owner for the existing OpenRouter and Supabase projects, or create your own.

## Deploying

The app deploys to Vercel as is: `vercel.json` pins the Next.js framework, and `next.config.ts` has the settings PDF reading needs on Vercel. Add the variables above in Vercel's project settings. The README's "Vercel Deployment Notes" has the details.

## Before real users: known limitations

These come from the README's "Pre-Launch Handoff Checklist":

1. **Accounts are not permanent.** Users and daily prompt counts live in a temp file (`src/lib/store.ts`), which Vercel resets. Saved portfolios survive, because they are stored by email in Supabase. Move users into a database before launch.
2. **Chat history is per browser.** It is kept in `localStorage`, not on the server.
3. **Rate limits are per server instance** (in-memory). Put Vercel WAF or Upstash in front for production.
4. **Draft copy:** `PLACEHOLDERS.md` lists text, images and claims that still need client or legal sign-off.

## Where things are

| Area | Path |
|---|---|
| Chat UI | `src/components/chat/` (`ChatApp.tsx`, `PortfoliosModal.tsx`, `Markdownish.tsx`) |
| Chat and upload APIs | `src/app/api/chat`, `src/app/api/parse-file`, `src/app/api/portfolios` |
| AI engine (FundsXP port) | `src/lib/fundsxp/`, with its tests in `src/lib/fundsxp/__tests__/` |
| File reading | `src/lib/extractFile.ts` |
| Portfolio check and storage | `src/lib/portfolios/` |
| Word export | `src/lib/export/chatDocx.ts` |
| Auth, plans, users | `src/lib/auth.ts`, `session.ts`, `plans.ts`, `store.ts` |
| Site copy | `src/content/` |
