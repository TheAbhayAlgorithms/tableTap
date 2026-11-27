# TableTap — Privacy-First QR Table Ordering for Cafes

TableTap lets cafe guests scan a table QR code with their phone camera and order directly from the browser with **zero app install, zero signup, and zero personal data collection**. Orders appear live on the Kitchen Display System (KDS) and update in real time on the customer's phone.

## Architecture

- **Frontend:** Next.js 15 (App Router) + TypeScript (`strict: true`) + Tailwind CSS + Zustand + TanStack Query (`apps/web`)
- **Shared Packages:**
  - `@tabletap/core` — Zod schemas, order state machine, minor-unit integer pricing, English/Hindi i18n dictionary
  - `@tabletap/ui` — Warm cafe & dark KDS design tokens + WCAG AA contrast helpers
- **Backend:** Supabase (Postgres + Row Level Security + Realtime + Auth + Storage)
- **Surfaces:**
  - `/t/[tableSlug]?k=<token>` — Customer Mobile PWA (menu, cart, live tracking)
  - `/kitchen` — Kitchen Display System (PIN quick-login, 3-column board, ETA/Reject/Delay, Prep List, 86 toggle)
  - `/admin` — Admin Console (menu, tables & QR rotation, staff & roles, orders, reports + CSV export, settings)

## Quick Local Setup

```bash
# 1. Install dependencies
pnpm install

# 2. Start local Supabase (Postgres, Auth, Realtime, Storage)
pnpm supabase:start

# 3. Copy .env.example to .env and apps/web/.env.local (fill keys printed by supabase start)
cp .env.example .env
cp .env .env.local && cp .env apps/web/.env.local

# 4. Seed demo cafe ("Brew & Bite Demo Cafe", 8 tables, 30 INR dishes)
pnpm seed

# 5. Export printable QR codes to ./out/qr/
pnpm qr-export

# 6. Start the Next.js dev server
pnpm dev
```

## Demo Credentials (Local/Dev Only — Disabled in Production)

`pnpm seed` refuses to run when `NODE_ENV=production`.

| Role | Email | Password | KDS PIN |
|---|---|---|---|
| Owner | `owner@demo.test` | `DemoOwner!123` | `1234` |
| Kitchen | `kitchen@demo.test` | `DemoKitchen!123` | `1234` |

Demo table QR tokens are written to `./out/qr/demo-tokens.json` during seeding.

## Printing QR Codes

Run `pnpm qr-export` to generate:
- Individual `.svg` and `.png` files for every table in `./out/qr/`
- `./out/qr/printable-a4.html` — Ready-to-print A4 sheet with cafe branding, table labels, and *"Scan to order"* cards.

You can also rotate any table's QR secret from **Admin → Tables & QR** (`Regenerate QR`), which immediately invalidates old printed QRs.

## Testing & Verification

```bash
pnpm typecheck      # Strict TypeScript check across all packages
pnpm test           # Unit tests (state machine, minor-unit pricing, i18n)
pnpm test:rls       # Postgres RLS isolation & security tests
pnpm build          # Production Next.js build
pnpm check:bundle   # Verifies service role & HMAC secrets never leak into client JS
pnpm test:e2e       # Playwright E2E suite (390px mobile + 1280px desktop)
```

## Deployment (Vercel + Supabase)

1. **Supabase:** Create a Supabase project and push migrations (`supabase db push`).
2. **Vercel:** Connect the repo with root `apps/web` (or monorepo build command `pnpm --filter @tabletap/web build`), and set all variables from `.env.example`:
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-only, never `NEXT_PUBLIC_*`)
   - `SESSION_HMAC_SECRET` (32+ random bytes)
   - `NEXT_PUBLIC_APP_URL` (your production domain)
3. **Uptime & Health:** Monitor `GET /api/health` (`{"ok":true}`).

## v1.1 Roadmap (Excluded from v1)

- Online delivery / takeaway flows
- Customer accounts / loyalty programs
- Split bills & POS/accounting integrations
- Multi-branch consolidated dashboards
- Live payment gateway processing (interface exists behind `NEXT_PUBLIC_ENABLE_PAYMENT_GATEWAY=false`)
