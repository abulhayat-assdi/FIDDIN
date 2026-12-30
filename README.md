# FIDDIN business books

The private app that runs FIDDIN and its businesses: daily entries, invoices, stock, dues, staff, equipment, loans, owners' shares and reports. Only the people added to it can sign in and see anything.

It is a Next.js app exported as plain files. The browser talks straight to a Postgres database on Supabase, so there is no server in between to slow it down or to pay for. Every money rule lives in the database: each save is one double entry that must balance, saved once even if it is sent twice, never edited, only voided, with a log of who did what.

## First set-up

Do steps 1 to 5 in the Supabase dashboard and step 6 in Cloudflare. Passwords and secret keys go only into those dashboards, never into this repository or a chat.

1. **Project.** Create a new project on the free plan. Pick the region Mumbai (`ap-south-1`) or Singapore (`ap-southeast-1`): it decides how fast the app feels in Bangladesh and cannot be changed later. Leave the Data API on.
2. **Tables.** In the SQL editor run every file in `supabase/migrations`, one after the other, in the order of their names.
3. **Logins.** Under Authentication, turn off new user sign-ups. Then add one user for each person, with their email and a password they choose, and mark the email as confirmed.
4. **Your details.** Open `supabase/fiddin.sql`, put the two real login emails in place of the examples, and run it in the SQL editor. Do not commit the real emails.
5. **Address.** Once Cloudflare has given the site an address, set it as the Site URL under Authentication, URL configuration. Password reset mails point there.
6. **Cloudflare.** Under Workers & Pages choose Create application, connect GitHub, pick this repository and give the project the name in `wrangler.jsonc` (they must match). Build command `npm run build`, deploy command `npx wrangler deploy`. The app gets the address `NAME.YOUR-SUBDOMAIN.workers.dev`.

The build reads three public values from `.env.production`. They ship inside the page, so they are safe to keep here:

| Name | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | the project's URL |
| `NEXT_PUBLIC_SUPABASE_KEY` | the publishable key, `sb_publishable_...` |
| `NEXT_PUBLIC_APP_NAME` | `FIDDIN` |

The publishable key is meant to be public. The build stops if it is given a secret key by mistake.

## Changing names, businesses and owners

All of it is in the app under Settings and Businesses. Nothing about the company is in the code.

## One total, whatever the method

Every business has one sum of money. Cash, bank, bKash, Nagad and Rocket are only the method of an entry: they are kept with it and shown in the lists and the Excel files, but the app never shows a balance for each of them.

## Excel files

The Excel button on Home, Reports and More makes a formatted `.xlsx` for one business, the head office alone, or everything together, for any period. It is written in the browser (`src/lib/xlsx.ts` writes the file, `src/lib/workbook.ts` fills the sheets) from the same figures as the screens. It is for reading, not for restoring: use the backup for that.

## How a month's profit is shared

The owners' money goes into the head office, which sends it to the businesses. Each business has its own owners. The head office is one of them, with 100% until an investor or partner is added.

1. **Profit of a month** is the income, less the cost of the goods sold, all other costs, and that month's planned loan payment.
2. **Salaries set as a percent** of that amount come first.
3. **What is left** is split by the owners' shares. The head office's part is sent to it, and its own owners share what remains after its own costs.

Shares hold from a month on, so changing them never touches months that came before. A salary, a loan payment or a share of profit always counts in the month it is for, even if it is paid later.

## Backups

The free plan keeps no backups, and pauses a project that nobody has used for a week. Download one from Settings, Books, about once a week, and keep it somewhere safe: it holds all your figures. Photos of receipts stay in Supabase and are not in the file.

To restore, create a new project, run all the migrations, then:

```bash
node scripts/restore.mjs backup.json > restore.sql
```

Run `restore.sql` against the new database, then add each person again with `select books.add_member('email', 'NAME');`. It refuses a database that already has entries, and checks the books at the end. A restored file and `restore.sql` hold private figures, so do not commit them.

## A copy for another company

Copy this repository, create a separate Supabase project and Cloudflare project, put their own values in `.env.production` and a new name in `wrangler.jsonc`, and follow the set-up. Skip `supabase/fiddin.sql`: run `select books.add_member('email', 'NAME');` for the first person, and the app asks for the rest on first open. `npm run icons` redraws the icons. No data is shared between copies.

## Android app

The site can already be added to a phone's home screen and opens without a connection. The APK is a small wrapper (a Trusted Web Activity) around the live address, so a new version of the site shows in it at once and the APK itself rarely changes. Its package name must stay the same for good. Sign it, and add `ANDROID_PACKAGE` and `ANDROID_CERT` (the signing certificate's SHA-256 fingerprint) to `.env.production` (both are public). The next build publishes the file that lets the app open full screen. Keep the signing key out of the repository.

The wrapper is in `android/`: one small screen that hands the site to the phone's browser, with no libraries. `android/build.sh` builds it and `android/sign.sh` signs it; both say what they need. The live address is in `android/res/values/values.xml`, so a new address needs a new APK. Raise `versionCode` in `AndroidManifest.xml` for every APK you give out.

## Putting a new version online

Push to `main`: Cloudflare builds and publishes it by itself, as long as the project is connected to this repository (Settings, Builds). A project made by copying the repository's public address is not connected and stays on its first version. The free plan gives 3,000 build minutes a month, one build at a time. A change that needs a new migration goes into Supabase before the push.

To publish the same version again, open the project in Cloudflare, Deployments, View build history, and choose Retry build beside the newest build. If a push starts no build there, the Cloudflare Workers and Pages app on GitHub may not have access to this repository.

The app started on Netlify, whose free plan does not build a private repository for commits by anyone outside its team. `netlify.toml` stays until that site is closed.

## Working on it

```bash
npm ci
cp .env.example .env.local   # then fill it in
npm run dev
npm run build                # writes out/
```

The tests need a local Postgres 16, never the live one. Put its address in `PGURL` (default `postgres://postgres@127.0.0.1:5499`), and the path of a Chromium in `CHROMIUM_PATH` for the browser tests.

```bash
npm test                     # money rules, numbers, backup and restore, Excel files
npm run test:app             # the real app in a browser, on computer and phone sizes
npm run speed                # 50,000 entries
```

Change the database only with a new file in `supabase/migrations`. Give every `update` and `delete` in it a `where`: Supabase refuses one without it when it comes through its API, although the SQL editor lets it pass. A test checks this. Run a new migration on Supabase before pushing the app that needs it.

Fonts: Anek, under the SIL Open Font License (`src/app/fonts/OFL.txt`).
