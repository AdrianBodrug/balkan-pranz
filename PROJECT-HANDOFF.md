# Balkan-Lunch-App — project handoff

Everything needed to continue this project with another assistant (e.g. ChatGPT) or developer: what it is, how it's built, the rules and pitfalls, how it's run, what was done and in what order, and what's still open. No passwords or keys are in this file.

Other docs in the repo: [README.md](README.md) (setup, deploy, scripts) and [HOW-TO-USE.md](HOW-TO-USE.md) (end-user guide per profile).

---

## 1. What this is

- **Prânz Balkan** (repo/project name *Balkan-Lunch-App*): an internal web app (PWA) where **Balkan Pharmaceuticals** employees (Chișinău, Moldova) choose their weekday lunch for the coming week. It replaces two weekly paper forms (names × Mon–Fri × options Standart / Obișnuit / Dieta / Post).
- Owner: **Adrian Bodrug**, as his university project study. The company director asked via Adrian's father. Planned use at Balkan from **2027**.
- Built **for Balkan**, not for the catering company. The caterer only has a limited login (orders and menu).
- **Live:** https://balkan-lunch-app.vercel.app. Vercel project `balkan-lunch-app`, Neon Postgres (Frankfurt). The older name/URL `balkan-pranz` was replaced.
- **Repo:** private GitHub `AdrianBodrug/balkan-pranz`, branch `main`. Every push to `main` deploys to Vercel.
- **Local folder:** `/Users/adrianbodrug/Projects/Code/balkan-pranz`.

## 2. How to work with Adrian (important)

- **Never push or deploy without an explicit "push it" for that batch.** Build the change, check it locally, show and describe it, then ask. Batch unpushed changes and list them when he says push.
- He reviews from **screenshots on phone and desktop**, including **dark mode**. Check both widths (and dark mode for colour work) before calling something done. Avoid sideways scrolling on phones.
- He gives short, informal requests. Interpret them sensibly, and ask only when a choice is genuinely his.
- The UI is primarily **Romanian**, with Russian and English versions. Every new text needs all three.
- Never commit `credentials/`, `.data/` or `.env*` (except `.env.example`). Never repeat passwords or secrets in chat.

## 3. Tech stack

- **Next.js 16.4** (App Router, server actions, Turbopack). `cacheComponents` is off. Middleware is renamed "proxy" in Next 16 and isn't used. `cookies()` and `headers()` are async. The repo's `AGENTS.md` warns that this Next version differs from older docs: read `node_modules/next/dist/docs/` when unsure.
- **React 19**, **TypeScript**, **Tailwind CSS v4** (CSS-first config in `src/app/globals.css`, `@custom-variant dark`), **lucide-react** icons.
- **Drizzle ORM**: Postgres via `postgres.js` in production (`DATABASE_URL`, `prepare:false`); **PGlite** (embedded Postgres in `.data/pglite`) locally when `DATABASE_URL` is unset. `serverExternalPackages: ["@electric-sql/pglite"]`.
- **Auth:** own implementation. jose HS256 JWT in the httpOnly cookie `bp_session`, bcryptjs hashes, `tokenVersion` to revoke sessions.
- **ExcelJS** for Excel exports. **sharp** for image sanitizing and icons. **web-push** 3.6.7 for push. **Nodemailer** 10.2.1 for SMTP email. Both are pinned on purpose: newer releases were too fresh.
- **PWA:** manifests in `public/manifest-{light,dark}.webmanifest` and a service worker in `public/sw.js`.

## 4. Roles and permissions

| Role | What it is | Access |
| --- | --- | --- |
| `employee` | Normal staff | Prânzul meu (order), Cont |
| `accounting` | Accounting (login `contabilitate`) | Everything staff: Prezentare, Meniu, Angajați, Rapoarte, Setări, Jurnal; can manage **employee + caterer** accounts only |
| `admin` | Backup super-user (login `administrator`) | Everything accounting has, plus manages accounting/admin accounts |
| `caterer` | Catering company (login `catering`) | Comenzi (orders) + Meniu, Cont |

- `src/lib/roles.ts` holds `isStaff`, `manageableRoles` and `canManage`. Users can edit themselves but can't change their own role or deactivate themselves.
- `ordersMeals` flag per user: shared accounts (contabilitate, administrator) don't order lunch.
- Sessions last 90 days for employee/caterer and 1 day for accounting/admin (checked server-side via `iat`).
- Login limits are counted per (network IP, username). There are 5 tries per round with escalating locks: 30s→1m→2m→5m→10m→15m→30m (standard); 1m→2m→5m→10m→15m→doubling, capped at 24h (staff). A successful login or 24h quiet resets the count.

## 5. Data model (Drizzle, `src/lib/db/schema.ts`; migrations in `drizzle/0000…0008`)

- **users**: username (`firstname.lastname`, no diacritics), names, role, department, `label` (free text, e.g. job title), `dietNote` (allergies/diet line), passwordHash, mustChangePassword, active, ordersMeals, tokenVersion, lastLoginAt…
- **meals**: one row per date × option. Holds `dishes` (jsonb `{ro,ru}[]`), noteRo/noteRu and imageId. Unique on (date, option).
- **images**: `bytea`, served by `/api/images/[id]` (immutable, nosniff, sandbox CSP). Uploads are re-encoded by sharp (JPEG, metadata stripped, max 1600px).
- **orders**: (userId, date) → `choice` (an option key or `absent`), `updatedBy`. A missing row means nothing chosen, which counts as absent.
- **order_extras**: (userId, date, optionKey) and `variant` (chosen type, e.g. bread `white`).
- **week_options**: per week, the option list. Fields: key, kind (`main`/`extra`), names RO/RU/EN, position, price, `variants` jsonb (types for extras). **No rows means the week uses the defaults** (see §7).
- **weeks**: per-week deadline override.
- **closed_days**: days without lunch (holidays, company days off).
- **guest_meals**: date, name, choice, quantity, note (visitors/trainees).
- **menu_templates**: name and `data` jsonb `{ options | null, meals[] }`. Images are copied, never shared.
- **push_subscriptions**: endpoint, userId, keys, lang.
- **settings**: key/value jsonb. Holds the deadline, prices, `orderEmailTo`/`orderEmailLang`, `defaultExtras`, `holidaysSeeded`, and `sent:reminder:<week>` / `sent:orders:<week>` markers.
- **activity_log**: who/what/when, kept 1 year.
- **login_attempts**: lockout counters.

## 6. Features (current state)

**Employees: Prânzul meu**

- One main option per day for the coming week, or **Nu voi fi prezent** (absent). An empty day counts as absent. Auto-saves on tap. The deadline defaults to **Thursday 16:00** before the week.
- **Extras** are opt-in small tiles (3 per row): e.g. *Pâine* with types Albă/Integrală/Neagră (picked with chips under the tiles) and *Cafea*.
- Shortcuts: **Ca săptămâna trecută** (repeat last week incl. extras/types), **Aceeași alegere în fiecare zi**, **Lipsesc toată săptămâna**.
- **Phone layout:**
  - The app header is hidden on this page. The sticky top bar is the week picker plus day tabs.
  - Day tabs are tinted with the chosen meal's colour. The selected day is filled with the meal's strong colour, with a pale tick; in dark mode the text and tick are white.
  - The summary at the bottom shows only the progress bar and the shortcuts.
- **Desktop layout:** two independent columns. Left: the day title and meal cards. Right: the week picker (one-line deadline) and the summary list, which doubles as the day picker.
- The selected meal card uses its meal's colours (light tint, coloured ring and tick).
- **Cont:**
  - Profile card at the top, then settings grouped as Preferințe (language, theme, reminder), Bucătărie (allergy/diet note), Administrare (staff), Securitate (collapsible password form).
  - The red **Ieșire** button asks for confirmation.
  - On phones the header is hidden on this page too.
- **Offline:** network-first page caching in the SW; choices made offline are queued in localStorage and sent when back online.
- **Reminders:** opt-in web push. On the last day before the deadline, people with empty days get "Alege-ți prânzul — Te rugăm să-ți alegi prânzul pentru săptămâna viitoare (…). Termen: …". iPhone needs the app on the home screen.

**Staff (accounting/admin)**

- **Prezentare:**
  - Stat cards, totals per day (per bread type too), **Oaspeți și vizitatori** (guest meals with portions), Excel download.
  - The desktop grid shows people × days, with option letters and coloured dots for extras. The legend matches.
  - On phones: one day at a time, day totals as chips, filters folded behind **Filtre**.
  - The diet note appears as an amber tag under the name (2 lines, full on hover). The edit popup shows it in full and allows changing choice, extras and bread type, even after the deadline.
- **Meniu**: three tabs.
  - **Meniul pe zile**: dishes RO/RU, description, photo, **Copiază în alte zile**.
  - **Opțiuni**: the week's options (rename/remove/add main or extra, prices, types). Shortcuts **Adaugă înapoi** (removed standard option) and **Adaugă extra** (missing default extras). Also the **Extra pentru fiecare săptămână** list.
  - **Șabloane**: (1) save this week as a template; (2) apply a template to any of the next 8 weeks, with a confirm before replacing filled weeks.
- **Angajați:**
  - Search, plus filters for role, lunch (incl. "with allergies / notes"), last sign-in, and inactive. Shows a count and "Șterge filtrele". Diet notes appear in an amber box.
  - Add/edit people (name, department, label, note, role, active, orders lunch). The key icon resets a password, shown once.
  - Onboarding sheet: Excel with new passwords for everyone who never signed in.
- **Rapoarte**: monthly lunches/absences/cost per person, with guests as one row; Excel export. On phones it's a list.
- **Setări:** default deadline, per-week deadline, days without lunch (Moldovan holidays added automatically), orders email (addresses, language, **Trimite acum**), **Notificări → Trimite test** (sends the real reminder or a thank-you), and prices.
- **Jurnal de activitate**: everything logged, filterable.

**Catering**

- **Comenzi:**
  - Provisional vs final marker, totals per day (desktop only), and an allergies & notes summary.
  - **Lista nominală**: one day at a time, a column per option with count and names (notes ⚠, bread grouped by type, guests in italics). **Printează ziua** prints only that list. Excel download.
- **Meniu**: same as staff.
- **Orders email** arrives after the deadline (totals table, guests, notes, and the Excel attachment).

**Other**

- **Languages:** RO/RU/EN (cookie `lang`). **Theme:** light/dark (cookie `theme`). In-app dark mode remaps colours.
- **Icon:** "B|P Meniul" (B|P mark, covered dish, fork/knife, "Meniul"), from `design/logo/source-meniul.jpg` via `npm run icons`. The same icon is used for light and dark mode.
- The header shows the user's full name next to their initials.
- **Paper import script:** loads the transcribed paper week (9–13 Nov 2026), which was imported to live.

## 7. Domain rules and pitfalls (read before changing things)

- **Default week options:** a week with no `week_options` rows shows the 4 standard mains (`standard`, `obisnuit`, `dieta`, `post`). From the **current week on**, it also shows the **default extras** from settings (starter: bread with types, coffee). Past default weeks show only the 4 mains.
  - The first time anyone orders an extra, writes an extra's menu or edits options for a week, `ensureCustomized()` **snapshots** the current list into rows, so that week never changes later. Keep this when adding features that touch extras.
- **Removing an option** purges its orders, the affected people's extras, guest meals, menu rows and images for that week (`src/lib/option-data.ts`), after a confirm showing the usage count. A week can't have zero main options.
- **Extras with types:** a known type key is stored, else the first type. Removing a type sets existing choices' `variant` to null.
- **Holidays** (`src/lib/holidays.ts`, Orthodox Easter computed) are inserted once per year (current and next), **future dates only**. A holiday removed by accounting stays removed.
- **Guests** count in all totals only on open days and only for main options of that week.
- **Deadline logic** is in `src/lib/settings.ts`. Dates are plain `YYYY-MM-DD` strings in **Europe/Chisinau** time (`src/lib/dates.ts`).
- **Jobs** (`src/lib/jobs.ts`, triggered by Vercel cron, daily, Hobby plan):
  - Reminders run at 07:00 UTC for weeks whose deadline is within ~26h. They're marked per deadline, so they're sent once.
  - The orders email runs at 15:00 UTC for weeks whose deadline passed in the last 48h and weren't sent. A manual send also sets the marker.
- **Dark mode colours:** `globals.css` remaps colour shades in dark mode (e.g. `*-600` becomes *lighter*). For strong fills that must stay dark (selected day, red sign-out button), pin a hex with `dark:bg-[#…]`. Text on coloured fills: check both themes.
- **Tailwind needs literal class names.** Option colours are therefore full strings in `src/lib/meals.ts` (`dot`, `chip`, `tile`, `solid`, `tick`, `ring`).
- **i18n:** keys live in `src/lib/i18n/dict.ts` (ro and ru objects) and `dict-en.ts`. TypeScript fails if a key is missing in ru/en. Use `t("key", {var})`.
- **`"use server"` files** may export only async functions. Put helpers in `src/lib/*`.
- **ESLint (React 19 rules):** no synchronous `setState` inside `useEffect` (defer with `queueMicrotask` or use a lazy `useState` initializer), and no impure calls like `Date.now()` during render.
- **Local DB lock:** the running dev server holds PGlite. Stop it before `db:migrate` or scripts; for read-only checks, copy `.data/pglite` and point `PGLITE_DIR` at the copy.
- **Icon caching:** after changing icons, bump `ICON_VERSION` in `src/lib/icon-version.ts` and the `?v=` in both manifests. The service worker also caches `/brand/` and `/icons/`.
- Service worker cache names are `pranz-v7` (shell), `pranz-pages` and `pranz-assets`. Pages are cleared on the login page (sign-out).

## 8. File map

- `src/app/(app)/order/` — employee order page (`order-week.tsx` is the big client component).
- `src/app/(app)/account/` — Cont page (profile, diet note, password section, logout confirm).
- `src/app/(app)/admin/` — Prezentare (`admin-week.tsx`, `guests-panel.tsx`); also `employees/`, `reports/`, `settings/`, `activity/` (`describe.ts` formats log lines), and `menu/`.
- `src/app/(app)/catering/` — orders page and menu.
- `src/app/actions/` — server actions: session, orders, menu, options, default-extras, templates, guests, users, settings, push.
- `src/app/api/` — `export/{week,month,credentials}`, `images/[id]`, `cron/{reminders,orders}`.
- `src/components/`:
  - `app-nav` (header + bottom tabs), `menu-page`/`menu-tabs`/`menu-editor`, `week-options-panel`, `default-extras-panel`, `variants-editor`, `templates-panel`
  - `day-counts` (totals table), `day-names` (catering day list), `reminders` (push UI), `ui` (btn/Card/input styles), `logo`, `meal-visual`, `week-nav`
- `src/lib/`:
  - `auth`, `roles`, `login-limit`, `activity`, `data` (menus/orders/eaters), `reports` (summaries, Excel, count columns), `jobs` (reminders/email), `push`, `mail`, `holidays`, `week-options`, `default-extras`, `option-data`
  - `meals` (option names/colours), `variants`, `guests`, `settings`, `dates`, `images`, `offline-queue`, `i18n/`
- `scripts/` — `build-migrate` (runs at build), `migrate`, `bootstrap` (first-deploy accounts), `seed` (local), `data` (51 employees + role accounts), `reset-password`, `import-paper` and `paper/2026-11-09.ts`, `make-icons`.
- `public/` — `sw.js`, manifests, `offline.html`, `brand/` (logo SVGs, `app-icon.png`), `icons/`.

## 9. Operations

**Environment variables (names only):**

- `DATABASE_URL` (Neon), `SESSION_SECRET`, `ADMIN_INITIAL_PASSWORD` (first deploy only; can be deleted)
- `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (push; set and working on Adrian's iPhone)
- `CRON_SECRET`
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` (Gmail app password), `MAIL_FROM`

**Deploy:** push to `main`. `npm run build` applies migrations and, on an empty database only, creates all accounts. Vercel crons are defined in `vercel.json`.

**Commands:**

- `npm run dev`, `npm run typecheck`, `npx eslint src`, `npm run build`
- `npm run db:generate` (after schema changes), `npm run db:migrate`, `npm run setup` (fresh local DB with demo week)
- `npm run user:reset -- <username>` (with `DATABASE_URL` exported for live)
- `npm run import:paper [-- --apply]`
- `npm run icons`

**Local testing tips:**

- Local passwords are in `credentials/*.csv` (git-ignored).
- To act as a user without a password, sign a short-lived JWT with the dev secret (`dev-only-secret-change-me-dev-only-secret`, used only when `SESSION_SECRET` is unset locally). Payload `{v: <tokenVersion>}`, `sub` = user id. Set it as the `bp_session` cookie.
- A production preview runs with `npm run start -- -p 3001` after a build.

## 10. History (in order)

**2026-11-07**

1. App created: login, order page, staff overview with filters, caterer orders + Excel, menu editor with photos, settings (deadline, closed days, prices), monthly report, RO/RU, PWA install.
2. Backup `administrator` account; nicer new-password dialog; employees list headers and narrow-screen fix.
3. Accounts auto-created on the first Vercel deploy (no passwords in git); emergency `user:reset` command; real B|P logo traced from the company logo.
4. Security round: activity log, 1-day staff sessions, image re-encoding, login limits per network; dark theme; first app icon (option "C", plate); account labels.
5. Per-week options with extras; separate admin role; English; copy a meal to other days; paper import (9–13 Nov imported to live); restore removed standard options.
6. Neutral login example (`ion.popescu`); README rewrite.
7. Reminders (web push), automatic orders email (SMTP), repeat last week, Moldovan holidays, offline support, test notification in Settings, simpler reminder text, thank-you test message.
8. Menu templates, allergies/diet notes, guests and visitors.
9. New "B|P Meniul" app icon; one-day names list for catering; removed "Copiază din…".

**2026-11-08**

10. Default extras every week (bread types, coffee); multi-week templates; order page desktop/phone redesign (two columns on desktop; week + day picker as the phone top bar); days tinted by meal; selected day in the meal colour; extras as tiles; header shows the user's name; versioned icon URLs.
11. Cont page redesign; meal cards in meal colours; red sign-out with confirmation; login help text "Nu ai parolă sau ți-ai uitat-o? …".
12. Staff/catering layouts: menu tabs; phone day view for Prezentare; phone lists for the report and the caterer's orders.
13. Angajați filters; visible diet notes on Prezentare (2-line tag, full in popup); extras as coloured dots with a matching legend.
14. Docs: README renamed **Balkan-Lunch-App**; HOW-TO-USE.md; this handoff file.

## 11. Open questions and ideas

**Waiting on the director or caterer:**

- How lunch is paid: a company budget or deducted from salaries? This unlocks the cost dashboard and payroll export.
- How and when the caterer delivers (daily vs twice a week), and until when they accept changes. This unlocks the late-absence feature and emails per delivery.

**Ideas not built yet:** lunch rating, home-screen badge for empty days, Monday summary notification, QR-code sign-in on the onboarding sheet, canteen pickup tablet, departments in reports, a Romanian version of HOW-TO-USE.md.

**Known gaps:**

- The desktop header's small sign-out icon doesn't ask for confirmation (only the Cont button does).
- The dark-mode home-screen icon is the same as the light one.
- Printing ("Printează ziua") was not tested on paper.
- Earlier recommendation, not confirmed done: rotate `SESSION_SECRET` (it was once visible in terminal scrollback) and turn off Vercel's "improve models with this project's data" preference.
- `D-l Vasile` in the employee list has no surname.

**Local-only, not in git:** `credentials/` (passwords, incl. `vercel-push-keys.txt`), `.env.local`, `.data/` (local DB with test data), and `design/logo/bp-*` exports.
