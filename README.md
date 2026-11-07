# Prânz Balkan

Internal web app for **Balkan Pharmaceuticals** employees to choose their weekday lunch. It replaces the weekly paper form.

Live: **https://balkan-lunch-app.vercel.app** (Vercel project `balkan-lunch-app`).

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

The interface is in Romanian, Russian and English. Language and light/dark theme are chosen under **Cont**. The app works on phones and desktops and can be installed to the home screen on Android and iOS. The home-screen icon follows the chosen theme.

## Security

- Sessions last 90 days for employees and catering, and 1 day for accounting and the administrator. Changing or resetting a password signs that account out everywhere.
- Failed sign-ins are counted per network address and username, 5 tries per round. Each round's lock is longer than the last:
  - employees and catering: 30s, 1m, 2m, 5m, 10m, 15m, then 30m
  - accounting and the administrator: 1m, 2m, 5m, 10m, 15m, then doubling up to 24h
- Uploaded photos are re-encoded on the server: metadata is stripped, size is capped at 1600px, and anything that isn't an image is rejected.
- The activity log records sign-ins, account changes, order edits, menu changes and exports. It is kept for one year.

## Tech

Next.js 16 (App Router, server actions) · React 19 · TypeScript · Tailwind CSS 4 · Drizzle ORM · Postgres (Neon on Vercel; embedded PGlite locally) · ExcelJS · sharp.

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
- App icon: `public/brand/icon-light.svg` and `icon-dark.svg`, plus `-maskable` versions for Android. The light icon is also the logo inside the app. After editing them, run `npm run icons`.
- Colours: `--brand-*` variables at the top of `src/app/globals.css`. The main blue `#043b94` is sampled from the logo. Dark mode remaps the colours under `:root.dark`.

## Useful scripts

| Command | What it does |
| --- | --- |
| `npm run typecheck` | Type-check the project |
| `npm run db:generate` | Create a migration after changing `src/lib/db/schema.ts` |
| `npm run db:migrate` | Apply migrations |
| `npm run db:seed` | Local only: create missing accounts, passwords to `credentials/*.csv` (add `-- --demo` for the sample menu and choices) |
| `npm run user:reset -- <username>` | Set a new random password for one account (uses `DATABASE_URL` if set) |
| `npm run import:paper` | Preview or import a transcribed paper week (see above) |
| `npm run icons` | Regenerate the PNG icons from `public/brand/icon-*.svg` |
