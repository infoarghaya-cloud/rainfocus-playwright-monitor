# Playwright Control Center — Vercel dashboard

Vercel hosts this dashboard and its small API. Playwright browser processes run on GitHub-hosted Actions runners (Chromium, Firefox or WebKit); they are not bundled into Vercel Functions.

## Live deployment

Project: `playwright-control-center`
Production URL: https://playwright-control-center-arghya7.vercel.app

## Use the dashboard

1. Open the production URL.
2. Create a GitHub fine-grained personal access token at https://github.com/settings/personal-access-tokens/new.
3. Restrict the token to the `infoarghaya-cloud/rainfocus-playwright-monitor` repository and grant **Actions: Read and write**.
4. Paste the token into the dashboard. It remains in the current page's memory only; it is sent over HTTPS to the Vercel API and is not saved in Vercel environment variables or browser storage.
5. Select RainFocus, Yoda or both, and choose Chromium, Firefox or WebKit. Click **Run Playwright**. Use **Refresh status** to inspect recent workflow runs.

The serverless API does not log or persist the GitHub token. The token is used to read workflow runs and dispatch the repository's existing `.github/workflows/application-agent.yml` workflow.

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
