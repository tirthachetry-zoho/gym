# Gym Website + PWA — Requirements & Plan

**Client:** Sadiya Gym & Fitness, Chapakhowa, Sadiya, Tinsukia District, Assam
**Deliverable:** Marketing website + installable Progressive Web App (PWA), deployed on AWS Amplify Gen 3 using **free (Basic) resources only**
**Status:** Approved — building
**Confirmed decisions:** Brand "Sadiya Gym & Fitness", app name `sadiya-gym-fitness`; phone placeholder +91 00000 00000 (to replace); Postgres enquiry form included; realistic default timings/prices/trainers; English with a light Assamese touch; illustrative optimised images for v1.

---

## 1. Goals

1. Give the gym a professional mobile-first web presence that turns local visitors into members.
2. Make it fast and installable on phones as a PWA (works on poor networks, keeps key info available offline).
3. Capture membership / free-trial enquiries in a managed PostgreSQL database (free tier).
4. Stay strictly inside the AWS Amplify **Basic ($0/month)** plan allowances. No paid add-ons, no custom domain, no other paid AWS services.

## 2. Target Audience

- Residents of Chapakhowa, Sadiya and nearby villages/towns in Tinsukia district.
- Mostly mobile users (Android first), often on limited data.
- People looking for: weight loss/gain, strength training, cardio, fitness classes, personal training.

## 3. Scope — v1

### 3.1 Public website (single-page, anchored sections)

| # | Section | Content |
|---|---------|---------|
| 1 | Header | Logo, section nav, "Install app" button, "Call now" action; responsive mobile menu |
| 2 | Hero | Gym name + tagline, location badge (Chapakhowa, Sadiya), primary CTA "Book a free trial", secondary "WhatsApp us", quick highlights |
| 3 | About | Short story, why choose us, facilities/amenities |
| 4 | Programs | Cards: Strength & Weight Training, Cardio, Functional / HIIT, Yoga & Flexibility, Zumba / Dance Fitness, Personal Training, Weight Loss / Weight Gain |
| 5 | Timings | Weekly batch timings (morning / evening, optional ladies-only batch) |
| 6 | Membership | Plan tiers with price, duration, inclusions, CTA (enquiry form pre-filled with plan) |
| 7 | Trainers | 2–3 trainer cards (name, specialty, experience) |
| 8 | Gallery | 6–8 optimised images of equipment/training (illustrative placeholders until real photos are supplied) |
| 9 | Testimonials | 3 member quotes (clearly sample content until real quotes are supplied) |
| 10 | FAQ | Accordion: trial, timings, locker, payments, diet guidance, ladies batch |
| 11 | Contact | Address, landmark, Google Maps directions link, phone / WhatsApp links, enquiry form, social links |
| 12 | Footer | Quick links, timings summary, copyright |

### 3.2 PWA requirements

- Web App Manifest: name, short name, description, icons (192, 512, maskable 512, apple-touch 180), `display: standalone`, theme/background colours, `start_url: /`, `scope: /`.
- Service worker (Workbox via `vite-plugin-pwa`): precache app shell (HTML/JS/CSS/icons/images), auto-update on new deployments, navigation fallback, image runtime caching, never cache enquiry POSTs.
- Install UX: "Install app" button using `beforeinstallprompt`; iOS "Add to Home Screen" hint; hidden when already installed.
- Offline UX: cached app opens offline; clear offline banner; enquiry form disabled offline with tap-to-call / WhatsApp fallback.
- Icons + favicon generated from the gym logo/wordmark.

### 3.3 Enquiry form (PostgreSQL backend)

- Fields: name (required), phone (required, validated), interest (plan/program), preferred time, message (optional), hidden honeypot field.
- Stores into `public.enquiries` in Amplify Gen 3 managed Postgres via the Data API.
- Security: RLS enabled; `anon` may **insert only** (with length/format checks); no public read/update/delete. Owner reads enquiries via AWS CLI `db query`.
- Graceful error handling; success confirmation with call/WhatsApp buttons.

### 3.4 Not in v1 (unless requested)

- Online fee payment / billing, member login & attendance, admin dashboard UI, custom domain, business email/SMS/WhatsApp API, push notifications, real-time chat.

## 4. Non-functional requirements

- **Mobile-first**: designed at 360 px width first; responsive to desktop.
- **Performance**: static SPA; small JS bundle; WebP images with lazy loading; system fonts (no external font/CDN dependency); target Lighthouse Performance ≥ 90 on mobile.
- **Accessibility**: semantic landmarks, labelled controls, keyboard operable menu/FAQ/forms, focus styles, colour contrast, `prefers-reduced-motion`.
- **SEO / Local**: title & description, Open Graph tags, `Gym` LocalBusiness JSON-LD (name, address Chapakhowa/Sadiya, phone, hours), `robots.txt`.
- **Content editing**: all business content lives in one file (`src/content.ts`) for easy updates; codes in INR (₹).
- **Security**: HTTPS (Amplify managed certificate), managed default firewall (included in Basic), no secrets in client code, RLS on all tables.

## 5. Architecture (free resources only)

```
Visitor (phone/desktop)
   │  HTTPS
   ▼
Amplify Gen 3 Hosting (CDN)  ── static SPA + PWA (Vite + React + TypeScript)
   │  apikey header (publishable key)
   ▼
Amplify Gen 3 Backend (managed PostgreSQL + Data API)
   └── public.enquiries  (RLS: anon INSERT only)
```

| Layer | Choice | Notes |
|-------|--------|-------|
| Framework | Vite + React + TypeScript | Static build → `dist/`; no SSR compute |
| Styling | Hand-written CSS (design tokens), inline SVG icons | No heavy UI/icon libraries |
| PWA | `vite-plugin-pwa` (Workbox generateSW) | Manifest + service worker + icons |
| Backend SDK | `@aws-amplifygen3/backend-client-js` | `AMPLIFY_BACKEND_URL` + publishable key inlined at build |
| Database | Amplify Gen 3 managed Postgres via `migrations/*.sql` | 1 table in v1 |
| Hosting | Amplify Gen 3 app, region nearest to Assam that supports it (verify; prefer `ap-south-1` Mumbai) | Preview + Production environments |
| URL | Default free `https://<app>.amplify.app` | Custom domain is out of scope (paid) |

### Data model — `public.enquiries` (v1)

| Column | Type | Notes |
|--------|------|-------|
| id | bigint identity PK | |
| name | text not null | 2–100 chars (check) |
| phone | text not null | 7–15 digits (check) |
| interest | text | plan/program, ≤ 80 chars |
| preferred_time | text | morning / evening / flexible |
| message | text | ≤ 1000 chars |
| created_at | timestamptz not null default now() | |

RLS policies: `insert` for `anon` + `authenticated` with validation check; no `select`/`update`/`delete` grants for `anon`. `grant insert on public.enquiries to anon, authenticated;`

## 6. Free-tier budget (Amplify Basic — $0/month)

| Allowance (Basic) | Limit | Planned use |
|-------------------|-------|-------------|
| Price | $0/month | Always; limits pause, never bill |
| Apps | up to 25 | 1 |
| Environments per app | up to 2 | `preview` + `production` |
| Backends | up to 2 | 1 |
| Concurrent backend branches | up to 10 | 2 (preview + production) |
| Hosting compute (builds + SSR) | 5 vCPU-hrs, 400 GB-hrs memory / month | Vite builds only (~a few minutes each); no SSR |
| Backend compute | 100 BCU-hrs / month per backend | Enquiry form only; backend sleeps at 0 BCU after 5 min idle |
| Database storage | 1 GB-month per backend | Enquiry rows are tiny |
| Data transfer / CDN requests | 100 GB, 1M requests / month | Far above a local gym's traffic |
| Firewall / TLS | Managed AWS WAF rules + Shield Standard + HTTPS | Included free |

**Guardrails**
- Never enable paid plan features: custom domain, VPC connectivity, OIDC access control, custom WACL, gradual deployment, point-in-time recovery, overages.
- No other AWS services used (no S3, SES, Bedrock, etc.).
- Keep image/bundle sizes small; minimise unnecessary deploys (each build consumes hosting compute allowance).
- On Basic, hitting an allowance pauses that resource until next month; an unused backend is paused after 7 days and can be resumed with `backend resume`.

## 7. Acceptance criteria

- [ ] Site loads and is fully usable at 360 px, 768 px, 1280 px widths.
- [ ] Every nav link, CTA, phone, WhatsApp, maps link and footer link works (verified in a headless browser on the deployed URL).
- [ ] PWA: valid manifest, service worker active, installable, opens offline with cached shell/offline notice.
- [ ] Enquiry form validates inputs, writes a row to Postgres on the deployed backend, shows success; invalid/spam input handled; row verified via `db query` and test row removed.
- [ ] `aws amplifygen3 db lint` shows no security findings on `enquiries`.
- [ ] No paid resources enabled; deploy stays within Basic plan.
- [ ] Production deployment verified after explicit user confirmation.

## 8. Deployment workflow

1. Verify credentials/region and app name availability (`aws amplifygen3 app list` / `app get`).
2. Scaffold app, install dependencies, implement UI + PWA + content.
3. Add backend: `amplify.jsonc` `backend` block + `migrations/` SQL (enquiries, grants, RLS).
4. Local checks: `npm run build`, preview server, headless-browser verification.
5. `aws amplifygen3 deploy` → **preview** environment; verify URL, backend health, form submission, PWA.
6. **User confirmation** → `aws amplifygen3 deploy -e production`; re-verify live URL; remove test rows.
7. Hand-off: live URL, how to read enquiries, how to edit content and redeploy.

## 9. Inputs needed from the owner (defaults will be used if not supplied)

| Item | Default if not provided |
|------|--------------------------|
| Gym name | `Sadiya Fitness` (app name `sadiya-fitness`) |
| Phone / WhatsApp | Placeholder `+91 00000 00000` (must be replaced before real launch) |
| Address / landmark | Chapakhowa, Sadiya, Tinsukia District, Assam |
| Timings | Mon–Sat: 5:00–9:00 AM, 4:00–9:00 PM; Sun: 6:00–10:00 AM |
| Plans & prices | Monthly ₹800, Quarterly ₹2,200, Half-yearly ₹4,000, Annual ₹7,000; Personal training ₹3,000/month |
| Trainers | 3 sample trainer profiles |
| Photos | Optimised illustrative images (to be replaced with real gym photos) |
| Social links | Omitted unless provided |
| Language | English with a light Assamese greeting touch |
