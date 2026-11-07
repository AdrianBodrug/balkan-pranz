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
3. **Settings → Environment Variables**: add
   - `SESSION_SECRET`: a long random string (`openssl rand -base64 32`).
   - `ADMIN_INITIAL_PASSWORD`: the first password for the `contabilitate` and `administrator` logins, at least 10 characters.
4. Deploy. The build creates the database tables. On the very first deploy it also creates every account from `scripts/data.ts`. No password is printed in the build logs.
5. Open the site and sign in as `contabilitate` with `ADMIN_INITIAL_PASSWORD`. Change the password under **Cont**. Then sign in as `administrator` and change that one too, to something different, and keep it somewhere safe as the backup.
6. **Angajați → Generează și descarcă** gives you an Excel sheet with a username and password for every employee who has never signed in. Print it or hand it out. Accounting and catering logins are never on this sheet. Use the key icon next to `catering` to give the caterer a password.

After the first deploy you can delete `ADMIN_INITIAL_PASSWORD`. Later deploys never create, rename or reset accounts. From then on, people are managed only in **Angajați**.

If `contabilitate` forgets its password, sign in as `administrator` and reset it with the key icon, and the other way round.

**Locked out of both accounting logins?** Reset one from your computer against the live database:

```bash
read -rs DATABASE_URL && export DATABASE_URL   # paste the value from Vercel → Environment Variables → DATABASE_URL, then Enter
npm run user:reset -- contabilitate            # prints a new password in your terminal only
```

Usernames are `firstname.lastname`, lowercase and without diacritics (e.g. `ana.hincu`). The login box also accepts `Ana Hîncu`.

## Branding

- Logo: `public/brand/logo.svg` is the B|P mark, traced from the company logo (text and "Pro Health" label removed).
- App icon: `public/brand/icon.svg` (the mark on white). After editing it, run `npm run icons`.
- Colours: `--brand-*` variables at the top of `src/app/globals.css`. The main blue `#043b94` is sampled from the logo.

## Useful scripts

| Command | What it does |
| --- | --- |
| `npm run db:generate` | Create a migration after changing `src/lib/db/schema.ts` |
| `npm run db:migrate` | Apply migrations |
| `npm run db:seed` | Local only: create missing accounts, passwords to `credentials/*.csv` (add `-- --demo` for the sample menu and choices) |
| `npm run user:reset -- <username>` | Set a new random password for one account (uses `DATABASE_URL` if set) |
| `npm run icons` | Regenerate PNG icons from `public/brand/icon.svg` |
