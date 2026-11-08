# Balkan-Lunch-App

Internal web app for **Balkan Pharmaceuticals** employees to choose their weekday lunch. It replaces the weekly paper form. Inside the app it is called *Prânz Balkan*.

Live: **https://balkan-lunch-app.vercel.app** (Vercel project `balkan-lunch-app`).

**How to use the app, step by step for each profile:** see [HOW-TO-USE.md](HOW-TO-USE.md).

## What it does

- **Employees** sign in and pick one main option per day for the coming week. They can also add opt-in extras such as a dessert, or mark "I won't be present". Each option shows its dishes and a photo when one has been uploaded. A day left empty at the deadline counts as absent, so no meal is ordered.
- **Meal options are set per week.** The defaults are *Standard*, *Obișnuit*, *Post / Vegan* and *Dietă*. Accounting, the administrator and catering can rename them, remove them, add another main course or an extra, and set a price for each. Removed default options can be added back, and a week can copy the options of the week before.
- **Accounting** (`accounting` role) has a weekly overview with filters and can edit anyone's choice, even after the deadline. Accounting also has:
  - monthly reports with Excel export
  - employee management: add, edit, labels, password resets and onboarding credential sheets
  - the menu editor
  - the activity log
  - settings: deadline, closed days, per-week deadline overrides and meal prices

  Accounting can create employee and catering accounts only.
- **Administrator** (`admin` role) can do everything accounting can, and can also create and manage accounting and administrator accounts.
- **Catering** (`caterer` role) has a limited login: the menu editor (dishes, photos, copying a meal to other days), the week's options, and the order lists. The order lists show daily totals and names per option, with Excel in the paper-form layout.

**Helpers for employees and staff**

- **Same as last week**: one button copies last week's choices and extras onto the coming week. Days whose option is no longer offered are skipped.
- **Reminder before the deadline**: employees can turn on a notification on their phone or computer, from the order page or **Cont**. On the last day before the deadline, everyone with empty days gets one reminder. On iPhone this works only after the app is added to the home screen.
- **Automatic order email**: once a week's deadline has passed, the totals and the Excel file are emailed to the addresses set in **Setări → Comenzi pe email**. The same place has **Trimite acum**, for sending a week again after late changes.
- **Public holidays**: Moldovan public holidays and the Chișinău city day (14 October) are added to the days without lunch automatically, for this year and next. Remove one in **Setări** if the company works that day; it won't be added again.
- **Allergies and diet notes**: each employee can write one line under **Cont** (e.g. "fără nuci"), and accounting can set it in **Angajați**. It is visible only to the kitchen and accounting: on the catering page, as an amber tag under the name in the overview (full text in the edit popup), in a column of the Excel file and in the orders email.
- **Guests and visitors**: on **Prezentare**, accounting adds meals for people without an account (a visit, a trainee, a training day), with the number of portions. They count in every total, the caterer's lists, the Excel file, the email and the monthly report (as one "Oaspeți" row).
- **Test notification**: **Setări → Notificări** sends someone who has reminders on the notification they would get right now (the reminder if they have empty days, otherwise a thank-you), to check it reaches their phone.
- **Employee filters**: **Angajați** filters by role, lunch (including "with allergies / notes") and last sign-in.
- **Menu templates**: on **Meniu**, save a week's menu (dishes, photos and its options) under a name, then tick one or more coming weeks to apply it to. Applying replaces the menu for the template's days, adds the template's options, and never removes an option somebody already chose.
- **Extras every week**: on **Meniu**, catering and accounting keep a list of extras offered in every new week, starting with *Pâine* (types: albă, integrală, neagră) and *Cafea*. An extra can have types; employees then pick one, and totals, the names list, the Excel file and the email count each type. A week that has its own option list keeps it; the missing default extras can be added to it with one click.
- **Offline**: pages you opened before still open without internet. Choices made offline are kept on the device and sent as soon as the connection is back. If the deadline passed in the meantime, the app says so and shows the saved state.

The interface is in Romanian, Russian and English. Language and light/dark theme are chosen under **Cont**. The app works on phones and desktops and can be installed to the home screen on Android and iOS.

**Screens adapt to the device:**

- *Prânzul meu* (order page): on phones the top bar is the week picker plus day tabs, each day tinted with the colour of its chosen meal. On computers the day and meal cards are on the left and the week picker plus summary (which is also the day picker) on the right.
- *Prezentare*, *Rapoarte* and the caterer's *Comenzi* show one day at a time or a list on phones, and the full week tables on computers.
- *Meniu* is split into three tabs: *Meniul pe zile* (dishes and photos per day), *Opțiuni* (the week's options and the extras offered every week) and *Șabloane* (templates).
- *Cont* groups the settings (Preferințe, Bucătărie, Administrare, Securitate); signing out asks for confirmation.

## Security

- Sessions last 90 days for employees and catering, and 1 day for accounting and the administrator. Changing or resetting a password signs that account out everywhere.
- Failed sign-ins are counted per network address and username, 5 tries per round. Each round's lock is longer than the last:
  - employees and catering: 30s, 1m, 2m, 5m, 10m, 15m, then 30m
  - accounting and the administrator: 1m, 2m, 5m, 10m, 15m, then doubling up to 24h
- Uploaded photos are re-encoded on the server: metadata is stripped, size is capped at 1600px, and anything that isn't an image is rejected.
- The activity log records sign-ins, account changes, order edits, menu changes and exports. It is kept for one year.

## Tech

Next.js 16 (App Router, server actions) · React 19 · TypeScript · Tailwind CSS 4 · Drizzle ORM · Postgres (Neon on Vercel; embedded PGlite locally) · ExcelJS · sharp · web-push · Nodemailer.

## Run locally

```bash
npm install
npm run setup     # creates the local database, all accounts and the demo week (9–13 Nov 2026)
npm run dev       # http://localhost:3000
```

Generated passwords are written to `credentials/*.csv`. The local database lives in `.data/`. Both folders are git-ignored, so never commit them. Stop the dev server before running migrations or scripts locally, because it holds the database open.

## Deploy on Vercel

1. Import this GitHub repository in Vercel.
2. **Storage → Create → Neon (Postgres)** and connect it to the project. This sets `DATABASE_URL`.
3. **Settings → Environment Variables**: add
   - `SESSION_SECRET`: a long random string (`openssl rand -base64 32`). Changing it signs everyone out.
   - `ADMIN_INITIAL_PASSWORD`: the first password for the `contabilitate` and `administrator` logins, at least 10 characters.
4. Deploy. The build applies database migrations. On the very first deploy it also creates every account from `scripts/data.ts`. No password is printed in the build logs.
5. Open the site and sign in as `contabilitate` with `ADMIN_INITIAL_PASSWORD`. Change the password under **Cont**. Then sign in as `administrator` and change that one too, to something different, and keep it somewhere safe as the backup.
6. **Angajați → Generează și descarcă** gives you an Excel sheet with a username and password for every employee who has never signed in. Print it or hand it out. Accounting, administrator and catering logins are never on this sheet. Use the key icon next to `catering` to give the caterer a password.

### Reminders and the orders email

These need a few more environment variables (all listed in `.env.example`). Without them the app works as before: the reminder switch is hidden and no email is sent.

| Variable | What to put |
| --- | --- |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | A key pair for notifications. Generate one with `npx web-push generate-vapid-keys`. Changing the pair later means everyone has to turn reminders on again. |
| `VAPID_SUBJECT` | `mailto:` plus a company address, e.g. `mailto:it@balkan.md` |
| `CRON_SECRET` | Any long random string (`openssl rand -base64 32`). Vercel sends it with the daily jobs. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | The mailbox that sends the orders. With Gmail: `smtp.gmail.com`, `465`, the address, and an [app password](https://myaccount.google.com/apppasswords) (needs 2-step verification). |
| `MAIL_FROM` | Optional sender name and address, e.g. `Prânz Balkan <pranz@balkan.md>` |

The daily jobs are set in `vercel.json` and run once a day, within the hour shown (UTC):

- `/api/cron/reminders` at 07:00 UTC (09:00 or 10:00 in Chișinău): reminders for weeks whose deadline is within the next ~26 hours.
- `/api/cron/orders` at 15:00 UTC (17:00 or 18:00 in Chișinău): emails each week whose deadline passed in the last two days and wasn't sent yet. With a deadline later than about 17:00, the email goes out the next day.

After the first deploy you can delete `ADMIN_INITIAL_PASSWORD`. Later deploys never create, rename or reset accounts. From then on, people are managed only in **Angajați**.

If `contabilitate` forgets its password, sign in as `administrator` and reset it with the key icon.

**Locked out of the administrator account?** Reset it from your computer against the live database:

```bash
read -rs DATABASE_URL && export DATABASE_URL   # paste the value from Vercel → Environment Variables → DATABASE_URL, then Enter
npm run user:reset -- administrator            # prints a new password in your terminal only
```

Usernames are `firstname.lastname`, lowercase and without diacritics (e.g. `ion.popescu`). The login box also accepts `Ion Popescu`.

## Importing a paper form

A transcribed paper week lives in `scripts/paper/<week>.ts`. To load it into the live database:

```bash
read -rs DATABASE_URL && export DATABASE_URL
npm run import:paper               # preview only, nothing is written
npm run import:paper -- --apply    # write it
```

By default the import keeps choices people already made in the app and menu entries that already exist. Add `--overwrite` to replace people's choices, or `--no-menu` to skip the menu. The import stops without writing anything if the week doesn't offer an option the paper uses. If that happens, add the option back in **Meniu** first.

## Branding

- Logo: `public/brand/logo.svg` (and `logo-dark.svg`) is the B|P mark, traced from the company logo with the text and the "Pro Health" label removed.
- App icon ("B|P Meniul"): made from `design/logo/source-meniul.jpg`. `npm run icons` cuts it out of its black background and writes the in-app logo (`public/brand/app-icon.png`), the favicon and the home-screen icons (`public/icons/`, the same icon for light and dark mode). To change the icon, replace that file, run the command, and bump `ICON_VERSION` in `src/lib/icon-version.ts` (and the `?v=` in the two `public/manifest-*.webmanifest` files) so browsers fetch the new files instead of a cached copy.
- Colours: `--brand-*` variables at the top of `src/app/globals.css`. The main blue `#043b94` is sampled from the logo. Dark mode remaps the colours under `:root.dark`. Each meal option has its own colour set (dot, light tint, strong fill) in `src/lib/meals.ts`.

## Useful scripts

| Command | What it does |
| --- | --- |
| `npm run typecheck` | Type-check the project |
| `npm run db:generate` | Create a migration after changing `src/lib/db/schema.ts` |
| `npm run db:migrate` | Apply migrations |
| `npm run db:seed` | Local only: create missing accounts, passwords to `credentials/*.csv` (add `-- --demo` for the sample menu and choices) |
| `npm run user:reset -- <username>` | Set a new random password for one account (uses `DATABASE_URL` if set) |
| `npm run import:paper` | Preview or import a transcribed paper week (see above) |
| `npm run icons` | Rebuild the app icon, favicon and home-screen icons from `design/logo/source-meniul.jpg` |
