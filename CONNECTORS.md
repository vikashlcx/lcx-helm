# LCX Helm with Claude and Slack

Two ways to work in LCX Helm without opening it:

- **Claude:** add LCX Helm as a connector in Claude (chat, Desktop or Claude Code). Then ask things like "create a bug for the Safari bridge failure and give it to Rahul", "what's blocking the Liberty launch?" or "move LIB-42 to review and add a comment".
- **Slack:** use the `/helm` command, ask `@LCX Helm` in plain words, get DMs when you're assigned or mentioned, and see item previews when someone pastes a link.

Both always act as **you**:
- Claude: you sign in with your own LCX Helm account, with two-factor, and approve it once.
- Slack: you're matched to your LCX Helm account by your work email.

Your role still applies (viewers can't change anything). Every change shows in the item's history under your name, and the audit log records whether it came from Claude or Slack.

## What you can do

| | Claude | Slack |
|---|---|---|
| Find items, see one item with its comments | ✓ | `/helm find …`, `/helm LIB-12`, `/helm mine` |
| Create items (type, assignee, priority, due date, sprint, epic, release) | ✓ | `/helm bug Login fails @rahul #LIB !high due:2027-01-15` |
| Assign, move status, rename, set points or labels | ✓ | `/helm assign LIB-12 @rahul`, `/helm move LIB-12 Done` |
| Comment, with @mentions | ✓ | `/helm comment LIB-12 Shipping today` |
| Questions in plain words | ✓ | `@LCX Helm what's overdue in Wallet?` (needs a Claude API key, see step 5) |
| Notifications | | DM when you're assigned or mentioned, or your item moves. Channel posts for new items, status changes and releases |
| Link previews | | Paste an item link and Slack shows its title, status and owner |

Type `/helm help` in Slack for the full list.

## Who gets told what in Slack

- **You get a DM** when someone else assigns you an item, mentions you in a comment, comments on your item, or moves your item to another status.
- **A connected channel gets a post** when an item is created, an item changes status, or a release is marked released. An admin connects a channel by typing `/helm connect LIB` in it.
- You never get a DM about your own changes.
- Imports and bulk edits (more than 5 items at once) send nothing, so channels don't get flooded.

## One-time set-up

### 1. Database

The pipeline applies `supabase/migrations/0002_connectors.sql` on the next release. To do it by hand, paste that file into Supabase → SQL Editor → Run. It's safe to run more than once.

### 2. Supabase functions

The pipeline deploys them on the next release. To deploy from your Mac instead:

```
cd ~/project/lcx-helm
npx supabase login
npx supabase functions deploy --project-ref tjqhqlugknuhoshxigpt
```

This deploys `helm-mcp` (Claude), `helm-slack` (the Slack app) and `helm-notify` (Slack messages), next to `admin-users`.

Then set the address people open LCX Helm at, so links in Claude and Slack work:

```
npx supabase secrets set HELM_APP_URL=https://YOUR-HELM-SITE.vercel.app --project-ref tjqhqlugknuhoshxigpt
```

You can also set secrets in Supabase → Edge Functions → Secrets.

### 3. Claude connector

In Supabase:
1. Authentication → URL Configuration: set **Site URL** to your LCX Helm address.
2. Authentication → OAuth Server:
   - turn on the OAuth server
   - turn on **dynamic client registration** (Claude registers itself)
   - set the **authorization path** to `/oauth/consent`

Then each person adds the connector in Claude:
1. Settings → Connectors → **Add custom connector**.
2. Name: `LCX Helm`. URL: `https://tjqhqlugknuhoshxigpt.supabase.co/functions/v1/helm-mcp`
3. Click **Connect**. LCX Helm opens. Sign in with your password and two-factor code, then click **Allow**.

On a Team or Enterprise Claude plan, an owner can add the connector once for everyone in the organization's connector settings. Each person still clicks Connect and signs in as themselves.

For Claude Code:

```
claude mcp add --transport http lcx-helm https://tjqhqlugknuhoshxigpt.supabase.co/functions/v1/helm-mcp
```

Then run `/mcp` inside Claude Code and sign in.

To stop Claude acting for someone, deactivate their LCX Helm account. Every request checks that the account is still active.

### 4. Slack app

1. In `slack/manifest.yml`, replace `YOUR-HELM-SITE.vercel.app` with your LCX Helm address.
2. Go to api.slack.com/apps → **Create New App** → **From a manifest** → pick the LCX workspace → paste the file → Create.
   - Slack may say the event URL isn't verified yet. That's expected until step 4.
3. **Install to Workspace**, then copy two values:
   - **Bot User OAuth Token** (starts with `xoxb-`), under OAuth & Permissions
   - **Signing Secret**, under Basic Information
4. Save them as Supabase secrets:
   ```
   npx supabase secrets set SLACK_BOT_TOKEN=xoxb-… SLACK_SIGNING_SECRET=… --project-ref tjqhqlugknuhoshxigpt
   ```
5. Back in Slack: Event Subscriptions → click **Retry** next to the request URL. It should say Verified.
6. In each channel that should get a workspace's updates, an LCX Helm admin types `/helm connect LIB` (use the workspace key). For a private channel, invite `@LCX Helm` first.

People need the **same email in Slack and LCX Helm**. If someone's doesn't match, the app tells them to ask an admin.

### 5. Questions in plain words (optional, paid)

`@LCX Helm what's blocking the launch?` and `/helm <any question>` use Claude through the Claude API, which is billed per use.
1. Create an API key at console.anthropic.com.
2. Save it:
   ```
   npx supabase secrets set ANTHROPIC_API_KEY=sk-ant-… --project-ref tjqhqlugknuhoshxigpt
   ```

The model is `claude-sonnet-5-5`. To change it, set `ANTHROPIC_MODEL`.

Without a key, every `/helm` command, notification and link preview still works. Only plain-word questions are off.

The Claude connector (step 3) needs no API key. It uses each person's own Claude plan.

## How it's protected

- **Claude:**
  - Only tokens from the connector sign-in are accepted. That sign-in needs password plus two-factor.
  - A stolen password-only session can't use the connector.
- **Slack:**
  - Every request must carry Slack's signature, and must be less than 5 minutes old.
  - Link previews only show for people who have an LCX Helm account.
- **All changes:**
  - Every change goes through `helm_save` in the database. It checks the person is active and allowed, then writes the audit log with their name and the source (`claude` or `slack`).
  - The browser app can't call `helm_save`.
- **Secrets:** the Slack token, signing secret and API key live only in Supabase secrets, never in the website or GitHub.

## Files

- `supabase/migrations/0002_connectors.sql`: acting as a person, Slack links, sending changes to Slack
- `supabase/functions/helm-mcp`: the Claude connector
- `supabase/functions/helm-slack`: `/helm`, `@LCX Helm`, DMs to the app, link previews
- `supabase/functions/helm-notify`: DMs and channel posts when things change
- `supabase/functions/_shared`: the actions both use (find, create, update, comment), the tool list, Slack helpers
- `slack/manifest.yml`: the Slack app definition
- `src/main.js`: the "Allow Claude to use LCX Helm?" screen at `/oauth/consent`
- `tests/connectors`, `tests/sql/connectors.test.sql`: tests for all of the above
