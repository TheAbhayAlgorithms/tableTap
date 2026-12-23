# TableTap

Privacy-first QR table ordering platform for cafes, with live Kitchen Display System (KDS) and Admin Console.

## Key Features

- **Customer Mobile Ordering (`/t/[tableSlug]?k=<token>`)**: Guests scan a table QR code and order directly from the browser with no signup or app install.
- **Kitchen Display System (`/kitchen`)**: PIN quick-login, 3-column order board, ETA/reject/delay actions, prep list, and 86 item toggle.
- **Admin Console (`/admin`)**: Manage menu items, tables and QR rotation, staff roles, orders, reports with CSV export, and settings.
- **Shared Core & UI Packages**: `@tabletap/core` (Zod schemas, order state machine, minor-unit integer pricing, English/Hindi i18n) and `@tabletap/ui`.
- **Supabase Backend & RLS**: PostgreSQL with Row Level Security, Realtime updates, and dedicated RLS verification tests.

## Tech Stack

- **Monorepo**: `pnpm` workspaces (`apps/web`, `packages/core`, `packages/ui`)
- **Frontend**: Next.js 15 (App Router), TypeScript (`strict`), Tailwind CSS, Zustand, TanStack Query
- **Backend**: Supabase (PostgreSQL, Realtime, Auth, Storage)
- **Testing**: Vitest (`@tabletap/core`), RLS test runner (`tsx`), Playwright E2E

## Prerequisites

- Node.js 20+ and `pnpm` (`pnpm@12.16.1`)
- Supabase CLI (for local `supabase start`) or a remote Supabase project

## Installation & Running

```bash
git clone https://github.com/TheAbhayAlgorithms/tableTap.git
cd tableTap
pnpm install
cp .env.example .env.local
pnpm supabase:start
pnpm seed
pnpm dev
```

Available scripts in `package.json`:

- `pnpm dev` — Start `@tabletap/web` dev server
- `pnpm build` — Build all workspace packages and apps
- `pnpm typecheck` — Typecheck all workspace packages
- `pnpm test` — Run `@tabletap/core` Vitest unit tests
- `pnpm test:rls` — Run Supabase Row Level Security tests
- `pnpm test:e2e` — Run Playwright end-to-end tests
- `pnpm seed` / `pnpm reset` — Seed or reset local database
- `pnpm qr-export` — Export table QR codes

## Environment Variables

See `.env.example`:

| Variable | Purpose |
| :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase URL (local default `http://127.0.0.1:55321`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anonymous key |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key (server/scripts only) |
| `DATABASE_URL` | Direct Postgres connection string for seed and RLS tests |
| `NEXT_PUBLIC_APP_URL` | Base application URL (defaults to `http://localhost:3000`) |
| `SESSION_HMAC_SECRET` | HMAC secret for signing customer/occupancy sessions |
| `NEXT_PUBLIC_ENABLE_PAYMENT_GATEWAY` | Toggle payment gateway feature flag |
| `NEXT_PUBLIC_DEMO_MODE` | Toggle demo mode |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` | Optional Web Push notifications |
| `NEXT_PUBLIC_SENTRY_DSN` | Optional Sentry error tracking |

## Tests

```bash
pnpm test
pnpm test:rls
pnpm test:e2e
```

## Folder Structure

```text
.
├── apps/web/       # Next.js 15 App Router web app
├── packages/       # Shared @tabletap/core and @tabletap/ui packages
├── supabase/       # Migrations and Supabase configuration
├── scripts/        # Seed, reset, QR export, bundle check, and RLS test runner
└── e2e/            # Playwright end-to-end tests
```

## Design Decisions & Known Limitations

- **Fallback HMAC secret in dev**: `SESSION_HMAC_SECRET` falls back to a development string if unset; set a strong 32+ character secret in production.

## Contributing

1. Fork the repository and create a feature branch.
2. Run `pnpm typecheck`, `pnpm test`, and `pnpm build` before opening a pull request.
