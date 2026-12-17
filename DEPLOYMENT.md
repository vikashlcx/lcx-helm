# How LCX Helm goes live

```
Develop  →  Commit  →  Build  →  Test  →  Release  →  Deploy
branch      PR checks   once      e2e, DB,  release PR   staging, then
+ preview                         audit     = approval   production (blue-green)
```

## The flow

**1. Develop.** Make a branch, change things, push it. Open a pull request. Vercel posts a preview link on the pull request so you can click through the change before anyone merges it.

On your own computer, `npm install` turns on two small git hooks:
- each commit message must start with a type, such as `feat: sprint goals` or `fix(board): drag on phones`
- `git push` runs the syntax check first

**2. Commit checks** (on every pull request)
- The pull request title starts with a type. It becomes the line in the changelog.
- Database migrations are only added, never edited. Changing an old migration file fails the check, because production has already run it. Add a new file instead, such as `supabase/migrations/0002_sprint_goals.sql`.
- Every JavaScript file parses.

**3. Build.** The site is built once and kept as a build file. The tests run against that same build.

**4. Test**
- Browser tests: sign in as admin, member and viewer, open every screen, create items, import data, check the phone layout.
- Database access rules: every migration runs twice on a real Postgres, then 19 rules are checked, such as "viewers can't write".
- Dependency audit: fails if anything that ships to users has a known high-risk vulnerability.

**5. Release.** When a pull request is merged into `main`:
- The tests run again on `main`.
- The new code goes to **staging** and is smoke tested there.
- A bot keeps one open pull request called `chore(main): release 1.x.y`. It lists everything since the last release and bumps the version.

Merging that release pull request is the approval to go live. Until you merge it, nothing reaches production, so you can collect several changes into one release.

How the version number moves:

| Commits since the last release | Version |
|---|---|
| only `fix:` | 1.0.0 → 1.0.1 |
| any `feat:` | 1.0.0 → 1.1.0 |
| any `feat!:` or "BREAKING CHANGE" | 1.0.0 → 2.0.0 |

**6. Deploy to production**, right after the release pull request is merged:

1. Database changes are applied first.
2. The new version is built with the production settings and uploaded next to the live one. It gets its own address but no visitors yet.
3. That address is smoke tested, including a check that it really is the new version number.
4. The live domain is switched to it in one step.
5. The live domain is smoke tested.
6. If that check fails, production is rolled back to the previous version automatically.

The version and commit show at the bottom of your profile menu, for example "LCX Helm v1.2.0 · a1b2c3d".

## Deployment strategies used

- **Blue-green.** The new version (green) is built and checked while the current one (blue) keeps serving everyone. The switch is instant, and the old version stays ready for an instant switch back.
- **Automatic rollback.** A failed live check puts the previous version back without anyone acting.
- **Manual rollback in one click.** Actions tab → **Roll back production** → Run workflow. It takes seconds, needs no rebuild, and asks for the reason.
- **Expand-only database changes.** Migrations only add tables, columns and rules. The version that is live keeps working while the new one is checked, and after a rollback. To remove or rename something, do it in two releases: first stop using it, then remove it in a later release.
- **Staging before production.** Every change on `main` runs on staging first.
- **Canary (not used on the free plan; needs Vercel Pro).** Turn on the stages once with `npx vercel rolling-release update --enable --advancement-type=automatic --stage=10,5m --stage=50,10m`, then set the repository variable `CANARY_ROLLOUT` to `true`. The new version then gets 10% of visitors for 5 minutes, then 50% for 10 minutes, then everyone.
- **Releases one at a time.** Two production deploys never run at once.

## One-time set-up

### 1. Link Vercel and get its IDs

On your Mac, in the repo folder:

```
npx vercel login
npx vercel link
cat .vercel/project.json
```

`project.json` shows `orgId` and `projectId`. The `.vercel` folder is already ignored by git.

Create a token at vercel.com/account/tokens (scope: your team, expiry: your choice).

### 2. Stop Vercel deploying main by itself

This is already in `vercel.json`: Vercel no longer deploys `main` on its own, so production only changes through the pipeline. Pull requests still get preview links.

Add the secrets in step 4 **before** pushing this change. Without them, production stays on the current version until you add them. Nothing breaks, it just stops updating.

### 3. Preview settings in Vercel

The pipeline builds the site itself, and takes the Supabase address and key from the `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` repository variables (step 4). Vercel doesn't pass settings marked **Sensitive** to these builds, so the ones in Vercel aren't enough on their own. If either variable is missing, the deploy stops straight away with a message saying so.

Better: create a second, free Supabase project for staging, so testing never touches real data. Set the Preview variables to that project, and add the staging settings in step 4.

Also in Vercel → Settings → Deployment Protection, create a **Protection Bypass for Automation** secret. It lets the smoke tests open protected preview links.

### 4. GitHub secrets and variables

Repo → Settings → Secrets and variables → Actions.

Secrets:

| Name | Value |
|---|---|
| `VERCEL_TOKEN` | the token from step 1 |
| `VERCEL_ORG_ID` | `orgId` from `.vercel/project.json` |
| `VERCEL_PROJECT_ID` | `projectId` from `.vercel/project.json` |
| `VERCEL_AUTOMATION_BYPASS_SECRET` | the bypass secret from step 3 |
| `RELEASE_PLEASE_TOKEN` | a fine-grained GitHub token for this repo only, with Contents, Pull requests and Workflows set to read and write. Without it, the release pull request won't run its checks. |
| `SUPABASE_ACCESS_TOKEN` | supabase.com/dashboard/account/tokens |
| `SUPABASE_DB_PASSWORD` | the production database password |
| `STAGING_SUPABASE_DB_PASSWORD` | staging database password (only with a staging project) |

Variables:

| Name | Value |
|---|---|
| `PRODUCTION_URL` | your live address, such as `https://lcx-helm.vercel.app` |
| `SUPABASE_PROJECT_REF` | `tjqhqlugknuhoshxigpt` |
| `SUPABASE_URL` | `https://tjqhqlugknuhoshxigpt.supabase.co` (needed: builds use it) |
| `SUPABASE_PUBLISHABLE_KEY` | the publishable key (needed: builds use it; it is public, so a variable is fine) |
| `STAGING_SUPABASE_PROJECT_REF`, `STAGING_SUPABASE_URL`, `STAGING_SUPABASE_PUBLISHABLE_KEY` | only with a staging project |
| `STAGING_DOMAIN` | optional fixed staging address, such as `lcx-helm-staging.vercel.app` |
| `CANARY_ROLLOUT` | optional, `true` on Vercel Pro |

Never add the Supabase service role key to GitHub or Vercel.

### 5. Allow the release bot

Repo → Settings → Actions → General → Workflow permissions: tick **Allow GitHub Actions to create and approve pull requests**.

### 6. Protecting main (not on the free plan)

GitHub Free doesn't offer protected branches or required checks for private repos. So GitHub won't stop a merge when a check is red. Two things still keep production safe:
- The production deploy only runs after the full test run on `main` has passed, so a broken change can't go live.
- Production only changes when you merge the release pull request.

Habit to keep: only merge a pull request once all its checks are green.

### 7. First production deploy

Actions → **Release** → Run workflow → tick "Deploy the current main to production now". After that, production deploys happen when you merge a release pull request.

## Day to day

| I want to… | Do this |
|---|---|
| ship a change | branch → pull request → green checks → merge |
| put changes live | merge the open `chore(main): release …` pull request |
| undo a bad release | Actions → Roll back production |
| check the live site | Actions → Health check |
| redeploy production | Actions → Release → Run workflow, tick the box |

The health check runs only when you start it. To run it every hour later, uncomment the schedule lines at the top of `.github/workflows/health.yml`.

## Running on free plans

Everything above works on free plans: GitHub Free, Vercel Hobby and Supabase Free.

- **GitHub Actions minutes.** A private repo on GitHub Free gets 2,000 minutes a month. Each job is rounded up to a whole minute. A pull request uses roughly 10 minutes, and a merge to `main` plus a release roughly 25 more. That's about 50 to 60 shipped changes a month. Usage is under your GitHub Settings → Billing.
- **Canary rollouts** need Vercel Pro, so they stay off. Blue-green and rollback work on Hobby.
- **Approval step.** GitHub's built-in deployment approvals aren't available for private repos on Free, so merging the release pull request is the approval.
- **Branch protection** isn't available either (see step 6).
- **Vercel Hobby** is meant for personal, non-commercial use. It's fine for the demo. Move to Pro if LCX adopts the tool.
- **Supabase Free** pauses a project after a week with no activity. Open the site at least once a week, or unpause it from the Supabase dashboard.
