# FIDDIN business books

The private app that runs FIDDIN and its businesses: daily entries, invoices, stock, dues, staff, equipment, loans, owners' shares and reports. Only the people added to it can sign in and see anything.

It is a Next.js app exported as plain files. The browser talks straight to a Postgres database on Supabase, so there is no server in between to slow it down or to pay for. Every money rule lives in the database: each save is one double entry that must balance, saved once even if it is sent twice, never edited, only voided, with a log of who did what.

## First set-up

Do steps 1 to 5 in the Supabase dashboard and step 6 in Netlify. Keys and passwords go only into those two dashboards, never into this repository or a chat.

1. **Project.** Create a new project on the free plan. Pick the region Mumbai (`ap-south-1`) or Singapore (`ap-southeast-1`): it decides how fast the app feels in Bangladesh and cannot be changed later. Leave the Data API on.
2. **Tables.** In the SQL editor run every file in `supabase/migrations`, one after the other, in the order of their names.
3. **Logins.** Under Authentication, turn off new user sign-ups. Then add one user for each person, with their email and a password they choose, and mark the email as confirmed.
4. **Your details.** Open `supabase/fiddin.sql`, put the two real login emails in place of the examples, and run it in the SQL editor. Do not commit the real emails.
5. **Address.** Once Netlify has given the site an address, set it as the Site URL under Authentication, URL configuration. Password reset mails point there.
6. **Netlify.** Import this repository. The build settings are read from `netlify.toml`. Add these environment variables, from Supabase's API keys page, then deploy:

| Name | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | the project's URL |
| `NEXT_PUBLIC_SUPABASE_KEY` | the publishable key, `sb_publishable_...` |
| `NEXT_PUBLIC_APP_NAME` | `FIDDIN` |

The publishable key is meant to be public. The build stops if it is given a secret key by mistake.

## Changing names, businesses and owners

All of it is in the app under Settings and Businesses. Nothing about the company is in the code.

## Backups

The free plan keeps no backups, and pauses a project that nobody has used for a week. Download one from Settings, Books, about once a week, and keep it somewhere safe: it holds all your figures. Photos of receipts stay in Supabase and are not in the file.

To restore, create a new project, run all the migrations, then:

```bash
node scripts/restore.mjs backup.json > restore.sql
```

Run `restore.sql` against the new database, then add each person again with `select books.add_member('email', 'NAME');`. It refuses a database that already has entries, and checks the books at the end. A restored file and `restore.sql` hold private figures, so do not commit them.

## A copy for another company

Copy this repository, create a separate Supabase project and Netlify site, and follow the set-up. Skip `supabase/fiddin.sql`: run `select books.add_member('email', 'NAME');` for the first person, set `NEXT_PUBLIC_APP_NAME`, and the app asks for the rest on first open. `npm run icons` redraws the icons. No data is shared between copies.

## Android app

The site can already be added to a phone's home screen and opens without a connection. For an APK, wrap the live address as a Trusted Web Activity (for example with Bubblewrap), sign it, and add `ANDROID_PACKAGE` and `ANDROID_CERT` (the signing certificate's SHA-256 fingerprint) to Netlify's variables. The next build publishes the file that lets the app open full screen. Keep the signing key out of the repository.

## Putting a new version online

1. Push the change to a branch and open a pull request.
2. An owner opens it on GitHub and presses **Merge pull request**, then **Confirm merge**. Keep the choice "Create a merge commit": the newest commit on `main` is then the owner's.
3. Netlify builds `main` by itself, in about a minute.

Netlify's free plan refuses to build a private repository when the newest commit is by someone outside the Netlify team ("Unrecognized Git contributor"). The owner's GitHub account must be connected to their Netlify user, under User settings, Connected accounts. A change that needs a new migration goes into Supabase before the merge.

## Working on it

```bash
npm ci
cp .env.example .env.local   # then fill it in
npm run dev
npm run build                # writes out/
```

The tests need a local Postgres 16, never the live one. Put its address in `PGURL` (default `postgres://postgres@127.0.0.1:5499`), and the path of a Chromium in `CHROMIUM_PATH` for the browser tests.

```bash
npm test                     # money rules, numbers, backup and restore
npm run test:app             # the real app in a browser, on computer and phone sizes
npm run speed                # 50,000 entries
```

Change the database only with a new file in `supabase/migrations`. Give every `update` and `delete` in it a `where`: Supabase refuses one without it when it comes through its API, although the SQL editor lets it pass. A test checks this. Run a new migration on Supabase before pushing the app that needs it. A production deploy costs 15 of Netlify's 300 free monthly credits, so gather changes before pushing to `main`; pushes that do not touch the app are skipped.

Fonts: Anek, under the SIL Open Font License (`src/app/fonts/OFL.txt`).
