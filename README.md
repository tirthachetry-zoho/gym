# Kaustav Fitness — gym khata + member app (PWA)

A free-tier **AWS Amplify Gen 3** app for Indian gyms (Assam): one khata for the whole gym, with
role-based access, fee collection via UPI/cash/card, check-ins, enquiries, plans, workouts, diet
charts, progress, expenses and reports. Also ships as an installable PWA with an offline mode.

- **Brand:** Kaustav Fitness
- **Production URL:** `https://kaustav-fitness.amplify.app`
- **Region:** `ap-south-1` (Mumbai)
- **Stack:** React 19 + TypeScript + Vite, React Router 7, a hand-written service worker and
  web manifest (no Workbox plugin), Amplify Gen 3 backend (auth + Postgres with row level security).
- **Cost:** AWS Basic plan only — no paid resources. One database capacity unit, 1 GB storage.

## Features

- **Login** with email + password (first account becomes the owner), or **Demo access** with
  Owner / Staff / Member buttons that load sample data locally.
- **Roles:** owner, staff, member. Navigation is role-gated:
  - Owner: Dashboard, Members, Payments, Check-ins, Enquiries, Plans, Fitness, Expenses,
    Reports, Import / Export, Settings, More, Privacy.
  - Staff: Dashboard, Members, Payments, Check-ins, Plans, More, Privacy.
  - Member: My home, My check-in, Payments, Fitness, More.
- **Gym data** lives in the backend Postgres for online accounts (RLS by role); demo mode keeps a
  local copy in the browser. Offline check-ins are queued in localStorage and sync when back online.
- **Fees:** collect cash / UPI / card, UPI QR (VPA from settings), receipts with receipt numbers
  (`KF-YYYYMMDD-NNN`).
- **Check-ins**, **enquiries** (interest, preferred time, follow-ups), **plans** (templates,
  durations, prices), **workouts/diet charts** (templates + custom), **progress** (weight, waist,
  body fat), **expenses**, **reports** (monthly collections vs expenses, method breakdown, plan
  mix), **import / export** (JSON backup, CSV exports, CSV member import with a downloadable
  template and row validation).
- **Settings:** gym profile, UPI ID, WhatsApp reminder template (with preview), team & access
  (promote roles, link accounts to member records, handle deletion requests).
- **English / Hindi** switcher for menus and key labels.
- **Privacy notice** at `/privacy` (also linked from the login footer).

## Project layout

| Path | What it is |
| --- | --- |
| `src/App.tsx` | Providers (Language, Toast, Auth, Data) + routes and role guards. |
| `src/main.tsx` | Entry; registers `/sw.js` in production builds only. |
| `src/styles.css` | Design tokens + all component styles. |
| `src/lib/types.ts` | Domain types, inputs, defaults. |
| `src/lib/format.ts` | Dates, INR formatting, phone/WhatsApp/UPi helpers, receipt numbers. |
| `src/lib/derive.ts` | Member status, dues, follow-ups, dashboard stats, monthly series, method breakdown, plan mix. |
| `src/lib/store/` | Store interface + `DemoStore` (local) and `RemoteStore` (Amplify backend). |
| `src/lib/csv.ts` | CSV parse/format helpers used by Reports and Import / Export. |
| `src/auth/AuthContext.tsx` | Sign in / sign up / demo login / sign out / deletion request. |
| `src/data/DataContext.tsx` | Data access, offline cache and check-in queue. |
| `src/i18n/index.tsx` | English source strings with Hindi translations. |
| `src/pages/` | Login, AppShell, Dashboard, Members, Payments, Check-ins, Enquiries, Plans, Fitness, Expenses, Reports, Import / Export, Settings, More, Privacy, MemberHome, MemberCheckin, MemberPayments. |
| `src/components/` | Shared UI (ui, Icon, Toast, Brand, modals: CollectFeeModal, ReceiptModal, UpiQrModal, MemberFormModal). |
| `public/sw.js` | Service worker: network-first navigation, cache-first hashed assets; skips `/rest` and `/auth`. |
| `public/manifest.webmanifest` | PWA manifest. |
| `migrations/` | SQL migrations (schema, RLS policies, helpers, RPCs, triggers, seed data). |

## Backend (migrations)

- `20261226062834_create_enquiries_table.sql` (pre-existing, immutable) creates the public
  enquiry table with strict validation and RLS.
- `20261226080000_kaustav_fitness_core.sql` creates `public.profiles` (roles owner/staff/member),
  `members`, `plans`, `payments`, `checkins`, `enquiries`, `expenses`, `assignments`, `progress`,
  `gym_settings`, all RLS policies and security definer helpers:
  - first sign-up becomes the owner via `public.claim_owner()`;
  - members default to `member` role with no access until linked;
  - member self check-in uses `source: 'self'`;
  - staff cannot read expenses, enquiries or profiles; members only see their own records.

Applied migrations are immutable — never edit one that has run.

## Local development

```bash
npm install
npm run typecheck   # TypeScript check
npm run dev         # Vite dev server (demo mode only; no backend env vars)
npm run build       # production build -> dist/
npm run preview
```

Demo mode works without the internet. For a local build pointed at the deployed backend:

```bash
INFO="$(aws amplifygen3 backend info -e preview --output json --region ap-south-1)"
export AMPLIFY_BACKEND_URL="$(printf '%s' "$INFO" | node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8")).BackendUrl')"
export AMPLIFY_BACKEND_PUBLISHABLE_KEY="$(printf '%s' "$INFO" | node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8")).PublishableKey')"
npm run build
```

## Deploy

Always pass `--region ap-south-1`.

```bash
aws amplifygen3 deploy --region ap-south-1                 # preview environment
aws amplifygen3 deploy -e production --region ap-south-1   # production (the public site)
```

The production site is `https://kaustav-fitness.amplify.app`.

Useful commands:

```bash
aws amplifygen3 db lint --region ap-south-1
aws amplifygen3 backend info -e production --output json --region ap-south-1
```

The build injects `AMPLIFY_BACKEND_URL` and `AMPLIFY_BACKEND_PUBLISHABLE_KEY` through `define` in
`vite.config.ts`. The publishable key is safe to ship to browsers (anon role only).

## PWA notes

- `public/manifest.webmanifest` + hand-written `public/sw.js`: network-first navigation with an
  offline shell, cache-first hashed assets. `/rest` and `/auth` are never cached.
- Install: browser install prompt (Chrome/Edge/Android) or Share → Add to Home Screen (iOS).
  Install state is surfaced in More → Install app.
- Gym data is never cached by the service worker; the app keeps a per-account snapshot in
  localStorage and a check-in queue.

## Before launch (replace the placeholders)

- [ ] Real gym name, address, phone and UPI ID (Settings → Gym profile / UPI payments).
- [ ] Confirm seeded plan/template content in `src/lib/seed.ts` and `src/lib/templates.ts`.
- [ ] Delete the demo accounts from the production backend after testing, or keep them for the
      team demo.
