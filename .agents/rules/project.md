# TableTap Project Rules

- Customer collects NO personal data. Never add name, phone, email, address, IP logging, analytics cookies or third-party trackers to the customer app. The only identity is `table_id` plus an anonymous session.
- All business rules (status transitions, ETA, pricing totals) are enforced on the server or in the database, never trusted from the client.
- Every table has Row Level Security (RLS) enabled. No table is readable or writable by default.
- TypeScript strict mode. Zod validation on every input. No `any`.
- Prices are stored as integer minor units (paise or cents), never floats.
- Mobile-first. Customer app must work well at 360px width on a mid-range Android phone over 4G.
- Every user-visible string goes through an i18n dictionary (English first, Hindi ready).
- Accessibility: WCAG AA contrast, 44px minimum touch targets, visible focus states, `prefers-reduced-motion` respected.
- Do not touch files outside the module you are working on without saying why.
