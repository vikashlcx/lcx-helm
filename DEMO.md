# Quick demo on Vercel

This gets LCX Helm live on your own Supabase and Vercel accounts, all in the browser. You don't need anything from LCX IT: no lcx.com address, no Google Workspace and no terminal. It takes about 30 minutes.

Later, when LCX adopts it, follow README.md to move it to helm.lcx.com.

## 1. Put the code on GitHub

Upload everything inside the unzipped `lcx-helm` folder to your repo (github.com/vikashlcx/lcx-helm) using "uploading an existing file". In Finder, press Cmd + Shift + . first, so `.gitignore` and `.env.example` show and get uploaded too.

## 2. Create the database on Supabase

1. Sign up at supabase.com with your GitHub account, and create a new project:
   - Name: `lcx-helm`
   - Region: Frankfurt (Central EU)
   - Database password: anything strong. You won't need it again for the demo.
   - The Free plan is fine for a demo.
2. Wait a minute for the project to start. Then open **SQL Editor**, click New query, paste in all of `supabase/migrations/0001_init.sql` and click **Run**. It should say "Success. No rows returned".
3. Go to **Authentication > Sign In / Providers** and turn off **Allow new users to sign up**. This stops strangers from creating accounts.
4. Go to **Project Settings > API Keys** (also called Data API) and copy two things into a note:
   - the **Project URL**, which looks like `https://abcdefgh.supabase.co`;
   - the **publishable** key, or the **anon public** key. Either one works.

   Don't copy the secret or service_role key anywhere.

## 3. Add the account function

1. Open **Edge Functions**, click **Deploy a new function**, then choose **Via Editor**.
2. Name it exactly `admin-users`.
3. Delete the sample code, paste in all of `supabase/functions/admin-users/index.ts`, and click **Deploy**.

This is what lets you add people and reset their two-factor from inside LCX Helm.

## 4. Put the site on Vercel

1. Sign up at vercel.com with your GitHub account.
2. Click **Add New > Project** and import `lcx-helm`. If it isn't listed, click "Adjust GitHub App permissions" and allow that repo.
3. Vercel spots that it's a Vite project. Open **Environment Variables** and add:
   - `VITE_SUPABASE_URL`: the Project URL from step 2
   - `VITE_SUPABASE_ANON_KEY`: the publishable or anon key from step 2
   - `VITE_GOOGLE_LOGIN`: `off`
4. Click **Deploy**. After about a minute you get an address like `https://lcx-helm.vercel.app`. To change the name, go to Settings > Domains and edit the `.vercel.app` name.

Vercel's free Hobby plan is meant for personal, non-commercial use. For showing a company tool to management, start the free Pro trial, or move it to an LCX account once it's approved.

## 5. Tell Supabase where the site lives

1. Go to **Authentication > URL Configuration**:
   - Set **Site URL** to your Vercel address, for example `https://lcx-helm.vercel.app`.
   - Under **Redirect URLs**, add the same address followed by `/**`, for example `https://lcx-helm.vercel.app/**`.
2. Go to **Edge Functions > Secrets** and add `SITE_URL` with your Vercel address as the value.

## 6. Make yourself the admin

1. Go to **Authentication > Users**, click **Add user > Create new user**, and enter your email and a password. Tick **Auto Confirm User**.
2. Open **SQL Editor** and paste in `supabase/first-admin.sql`. Change the email and name on its last lines to yours, then click **Run**.

## 7. Sign in

Open your Vercel address and sign in with that email and password. It shows a QR code: scan it with Google Authenticator, Microsoft Authenticator or 1Password, then type the 6-digit code. You're in.

## 8. Bring your data across

1. In the current LCX Helm on claude.ai, go to **Workspace settings > Export data > Download export**.
2. In the new site, go to **Workspace settings > Import data > Choose export file** and pick the file you just downloaded.

Every space, work item, sprint, comment and attachment is copied in. You can do this again right before the demo, so it shows the latest work. It replaces records rather than duplicating them.

## 9. Add people for the demo

Go to **People > Invite people**, and keep "I set a temporary password" selected. Copy the password it suggests, then send that person the address and the password yourself. The first time they sign in, they choose their own password and set up a two-factor code.

Invite emails need an email sender set up in Supabase (Authentication > Emails > SMTP Settings), so use temporary passwords for the demo.

## If something goes wrong

- **The page says "This build has no Supabase settings":** the environment variables in Vercel are missing or misspelled. Fix them under Settings > Environment Variables, then go to Deployments > ••• > Redeploy.
- **"No access yet" after signing in:** step 6 part 2 didn't run for that email. Check that the email in the SQL matches exactly.
- **Adding a person fails:** check that the function in step 3 is named exactly `admin-users` and has been deployed.
- **The two-factor code is refused:** make sure your phone's clock is set automatically, then try the newest code.
