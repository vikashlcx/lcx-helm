# LCX Helm

**Just want to try it or show it to management?** Follow DEMO.md. It runs on your own Supabase and Vercel accounts in about 30 minutes, all in the browser.

LCX's own work tracker: spaces, backlog, sprints, boards, calendar, timeline, reports, releases, filters with JQL, dashboards, launch gates and weekly KPIs. This is the version that runs on an LCX web address (for example `https://helm.lcx.com`) with its own sign-in.

## How it fits together

- **Website**: plain files built with Vite, hosted on Vercel (Cloudflare Pages works too).
- **Database, sign-in and files**: Supabase (Postgres). Every change shows up live for everyone who has the tracker open.
- **Sign-in**: email and password, or "Continue with Google" for LCX Google accounts. Everyone also needs a 6-digit code from an authenticator app.
- **Accounts**: invite only. Admins invite people from the People page. Nobody can sign up on their own.

## Roles

| Role | Can do |
|---|---|
| Admin | Everything, plus inviting people, changing roles, space settings, workflows, deleting work items and sprints |
| Member | Create and edit work items, comment, attach files, log work, run sprints |
| Viewer | Read only |

The database enforces these rules itself (see `supabase/migrations/0001_init.sql`), so they hold even if someone pokes at the site in their browser. Someone without an active account, or who hasn't entered their two-factor code, gets no data at all.

## Setting it up

You need about an hour, and access to: a Supabase account, a Vercel account, the Google Workspace admin console for lcx.com, and whoever manages DNS for lcx.com.

### 1. Supabase project

1. At supabase.com, create a project called `lcx-helm`. Pick the **Frankfurt (eu-central-1)** region, close to LCX's EU data. Save the database password somewhere safe.
2. Open **SQL Editor**, paste in all of `supabase/migrations/0001_init.sql` and click Run.
3. **Authentication > Sign In / Providers**:
   - Turn **off** "Allow new users to sign up". This is what makes it invite only.
   - Email: on. Turn on "Confirm email".
4. **Authentication > Multi-Factor**: make sure TOTP (authenticator app) is enabled.
5. **Authentication > URL Configuration**:
   - Site URL: `https://helm.lcx.com`
   - Redirect URLs: `https://helm.lcx.com/**` (add `http://localhost:5173/**` too if developers run it locally)
6. **Authentication > Emails > SMTP Settings**: connect LCX's own mail sender (Google Workspace SMTP relay, SendGrid, Postmark or Amazon SES). Supabase's built-in sender only allows a few emails an hour and is not meant for real use. Set the sender to something like `helm@lcx.com`.
7. Optional, under **Authentication > Emails > Templates**: reword the "Invite user" email, for example "You've been invited to LCX Helm".

### 2. Google sign-in (LCX accounts only)

1. In Google Cloud Console, under the lcx.com organisation, create an OAuth consent screen with user type **Internal**. Internal means only lcx.com Google accounts can use it.
2. Create an OAuth client ID of type "Web application". Under Authorised redirect URIs, add `https://YOUR-PROJECT.supabase.co/auth/v1/callback`.
3. In Supabase, go to **Authentication > Sign In / Providers > Google**. Paste in the client ID and secret, then turn it on.

Google sign-in only works for people an admin has already invited, and they still need their two-factor code.

### 3. The account-management function

This lets admins invite people, resend invites, reset someone's two-factor, and disable or remove accounts. Install the Supabase CLI, then:

```
supabase login
supabase link --project-ref YOUR-PROJECT-REF
supabase secrets set SITE_URL=https://helm.lcx.com
supabase functions deploy admin-users
```

### 4. The website on Vercel

1. Push this folder to a private LCX GitHub repo, then import it in Vercel. It detects Vite on its own.
2. Under Environment Variables, add the following. The URL and anon key are under Supabase **Project Settings > API**.
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY` (the anon public key, which is safe to put in the browser)
   - `VITE_GOOGLE_DOMAIN` = `lcx.com`
   - Never add the service role key here.
3. Deploy.
4. In Vercel, under **Settings > Domains**, add `helm.lcx.com`. Ask whoever runs lcx.com DNS to add the CNAME record Vercel shows (usually `cname.vercel-dns.com`). The HTTPS certificate is set up automatically.

Security headers are in `vercel.json` and `public/_headers`: a strict content security policy, no framing, HSTS, and no search indexing.

### 5. Move the data and invite the first admins

Do this on the day you switch over, so nothing gets left behind.

1. In the current tracker on claude.ai, go to **Space settings > Export data > Download export**. The file has every record plus copies of the attached files.
2. On your computer, in this folder:
   ```
   npm install
   cp .env.example .env.local
   ```
   Fill in `VITE_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (from Project Settings > API, keep it secret) and `SITE_URL`.
3. Run:
   ```
   node scripts/import.mjs ~/Downloads/lcx-helm-export-2026-12-20.json --admins vikash@lcx.com,anurag@lcx.com
   ```
   This loads everything and emails the two admins an invite. It is safe to run again: records get replaced, not duplicated.
4. Open the invite email, set a password, then scan the QR code with an authenticator app. You land in the tracker with all your data.
5. Go to **People > Invite people** and invite the rest of the team. The form fills in their email from the team list.

## Signing in, for the team

- **First time**: open the invite email, choose a password of at least 10 characters, then scan the QR code with Google Authenticator, Microsoft Authenticator or 1Password, and enter the code.
- **After that**: email and password (or Continue with Google), then the 6-digit code.
- **Forgot password**: use the link on the sign-in page.
- **Lost phone**: an admin goes to **People**, opens ••• next to your name and picks **Reset two-factor**. You set it up again at your next sign-in.
- **Leaving LCX**: an admin picks **Disable sign-in**, which works straight away and signs them out everywhere. Their work stays.

## How changes go live (CI/CD)

Every push and pull request runs the checks in `.github/workflows/ci.yml` on GitHub:

- **Build and browser tests**: builds the site, then signs in as an admin, a member and a viewer with made-up accounts, opens every screen, creates a work item, adds a person, and checks that nothing spills off a phone screen.
- **Database access rules**: runs the database set-up on a real Postgres twice, then checks 19 rules, such as "viewers can't write", "no data before two-factor" and "members can't delete work items".

If any check fails, the pull request shows a red cross and the report is attached to the run.

When a change reaches `main`:

- **Vercel** deploys the website by itself, and every pull request gets its own preview link.
- **GitHub Actions** applies any change under `supabase/migrations/` to the database and redeploys the account function, but only after the checks pass. This step is off until you add the settings below.

### One-time GitHub settings

1. **Turn on Supabase deploys.** In the repo, go to **Settings > Secrets and variables > Actions**:
   - Secret `SUPABASE_ACCESS_TOKEN`: create it at supabase.com/dashboard/account/tokens
   - Secret `SUPABASE_DB_PASSWORD`: the database password you chose when you created the project
   - Variable (on the Variables tab) `SUPABASE_PROJECT_REF`: the part before `.supabase.co` in your project URL
2. **Protect main** so nothing broken goes live. Go to **Settings > Branches > Add branch ruleset** (or Branch protection rule) for `main`, and tick:
   - Require a pull request before merging
   - Require status checks to pass, and pick **Build and browser tests** and **Database access rules**
3. **Work in branches.** Make changes on a branch and open a pull request. Check the Vercel preview link, wait for the green tick, then merge.

### Running the checks on your computer

```
npm ci
npx playwright install chromium
VITE_SUPABASE_URL=https://example.supabase.co VITE_SUPABASE_ANON_KEY=x npm test
```

## Running it on your own computer

```
npm install
cp .env.example .env.local   # fill in the URL and anon key
npm run dev                  # opens on http://localhost:5173
```

## Growing

- One Supabase project easily handles hundreds of users and tens of thousands of work items. The app loads a space's data once, then receives only the changes.
- Costs (checked December 2026): Supabase Free works for a trial. For real use, Supabase Pro is $25 a month plus usage, which adds daily backups, no pausing and more storage. Vercel Hobby is free but only for personal, non-commercial use. For LCX, use Vercel Pro at $20 a month per developer seat (people who only use the tracker don't need a seat), or Cloudflare Pages, which is free.
- Backups: Supabase Pro takes daily backups. For point-in-time restore, turn on the PITR add-on.
- Audit: every create, change and delete is written to the `audit_log` table, along with who did it. Admins can query it from the Supabase dashboard.
- If the data reaches hundreds of thousands of work items, the next step is to move work items into their own table with indexed columns. The app's data layer (`src/platform.js`) is the only file that talks to the database, so that change stays contained.

## Not switched on yet

- Daily email reminders at 10 AM IST, and creating work items by email. Both are designed but not running. When you're ready, they can run as Supabase scheduled functions.
- Slack.

## Files

- `index.html`: page layout and styles, including the sign-in screens
- `src/main.js`: sign-in, password set-up, two-factor, then starts the app
- `src/platform.js`: connects the app to Supabase (data, live updates, files, accounts)
- `public/app/`: the tracker itself (`core.js` data and search, `views.js` pages, `ui.js` actions)
- `supabase/migrations/0001_init.sql`: tables, roles and security rules
- `supabase/functions/admin-users/`: invites and account management for admins
- `scripts/import.mjs`: moves the export into the new database and invites the first admins
- `.github/workflows/ci.yml`: the checks and deploys described under "How changes go live"
- `tests/`: browser tests (`tests/e2e`) and database access-rule tests (`tests/sql`)
