# Prânz Balkan

Internal web app for **Balkan Pharmaceuticals** employees to choose their weekday lunch. It replaces the weekly paper form.

- **Employees** sign in and pick one option per day for the coming week: *Standard*, *Obișnuit*, *Dietă* or *Post / Vegan*. They can also mark "I won't be present". Each option shows its dishes and a photo when one has been uploaded. A day left empty at the deadline counts as absent, so no meal is ordered.
- **Accounting** (`accounting` role, the admins) get a weekly overview with filters and can edit anyone's choice, even after the deadline. They also have monthly reports with Excel export, employee management (add, edit, reset passwords, onboarding credential sheets), the menu editor and settings (deadline, closed days, per-week deadline overrides, meal prices).
- **Catering** (`caterer` role) has a limited login: the menu editor and the order lists (daily totals, names per option, Excel in the paper-form layout).

The interface is in Romanian and Russian (RO/RU switch). It works on phones and desktops and can be installed to the home screen on Android and iOS.

## Tech

Next.js 16 (App Router, server actions) · TypeScript · Tailwind CSS 4 · Drizzle ORM · Postgres (Neon on Vercel; embedded PGlite locally) · ExcelJS.

## Run locally

```bash
npm install
npm run setup     # creates the local database, all accounts and the demo week (9–13 Nov 2026)
npm run dev       # http://localhost:3000
```

Generated passwords are written to `credentials/*.csv`. The folder is git-ignored, so never commit it.

## Deploy on Vercel

1. Import this GitHub repository in Vercel.
2. **Storage → Create → Neon (Postgres)** and connect it to the project. This sets `DATABASE_URL`.
3. **Settings → Environment Variables**: add `SESSION_SECRET` (`openssl rand -base64 32`).
4. Deploy. Database migrations run automatically during `npm run build`.
5. Create the accounts once, from your machine, against the production database:
   ```bash
   DATABASE_URL="<the Neon connection string>" npm run db:seed
   ```
   This prints where the CSV with usernames and passwords was saved. Hand those out, or later use **Angajați → Generează și descarcă** to issue fresh ones.

Usernames are `firstname.lastname`, lowercase and without diacritics (e.g. `ana.hincu`). The login box also accepts `Ana Hîncu`.

## Branding

- Logo: replace `public/brand/logo.svg` (currently a placeholder) with the official logo.
- App icon: replace `public/brand/icon.svg`, then run `npm run icons`.
- Colours: `--brand-*` variables at the top of `src/app/globals.css`.

## Useful scripts

| Command | What it does |
| --- | --- |
| `npm run db:generate` | Create a migration after changing `src/lib/db/schema.ts` |
| `npm run db:migrate` | Apply migrations |
| `npm run db:seed` | Create missing accounts (add `-- --demo` for the sample menu and choices) |
| `npm run icons` | Regenerate PNG icons from `public/brand/icon.svg` |
