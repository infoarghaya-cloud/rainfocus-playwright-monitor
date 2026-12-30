# Playwright Control Center — Vercel dashboard

Vercel hosts the dashboard and its small API. Playwright browser processes run on GitHub-hosted Actions runners (Chromium, Firefox or WebKit); browsers are not bundled into Vercel Functions.

## Live deployment

Production URL: https://playwright-control-center-arghya7.vercel.app

## One-time GitHub App setup (no personal access token)

The dashboard uses GitHub App sign-in. You do **not** create, copy or paste a personal access token. GitHub issues a short-lived user access credential after you approve the app; the Vercel API stores it only in an encrypted, HttpOnly, Secure cookie and refreshes it when necessary.

1. Open GitHub **Settings → Developer settings → GitHub Apps → New GitHub App**:
   https://github.com/settings/apps/new
2. Set the app name to `Playwright Control Center` (or another unique name).
3. Homepage URL: `https://playwright-control-center.vercel.app`
4. Callback URL: `https://playwright-control-center.vercel.app/api/auth/callback`
5. Under **Repository permissions**, set **Actions** to **Read and write**. Leave other repository permissions at **No access**.
6. Save the app. Under its **Install App** page, install it for the `infoarghaya-cloud` account and select only `rainfocus-playwright-monitor`.
7. In the app settings, copy its **Client ID** and generate a **Client secret**.
8. In Vercel → Project `playwright-control-center` → Settings → Environment Variables, add these two Production variables:
   - `GITHUB_APP_CLIENT_ID` = the app's Client ID
   - `GITHUB_APP_CLIENT_SECRET` = the generated Client secret
9. Redeploy the project so the new environment variables are loaded.
10. Open the live dashboard and click **Sign in with GitHub**. Sign in as `infoarghaya-cloud` and authorize the app.

The dashboard only accepts the `infoarghaya-cloud` GitHub account. The app must be installed on the specific repository for Actions dispatch to work.

## Run Playwright

Select RainFocus, Yoda or both; select Chromium, Firefox or WebKit; click **Run Playwright**. Use **Refresh status** to inspect recent runs.

## Applicant secrets

Personal profile details, resume content and applicant-chosen EEO responses stay in GitHub repository Actions Secrets, never in Vercel. Configure them here:
https://github.com/infoarghaya-cloud/rainfocus-playwright-monitor/settings/secrets/actions

Required for a complete application run:
- `APPLICANT_NAME`
- `APPLICANT_EMAIL`
- `APPLICANT_PHONE`
- `RESUME_B64_PART1`
- `RESUME_B64_PART2`
- `EEO_GENDER_RESPONSE`
- `EEO_ETHNICITY_RESPONSE`
- `EEO_RACE_RESPONSE`
- `EEO_VETERAN_RESPONSE`
- `EEO_DISABILITY_RESPONSE`

Do not guess EEO responses. Missing required applicant inputs stop the runner. CAPTCHA or anti-bot challenges also stop the runner; they are not bypassed.
