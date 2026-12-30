# Playwright Control Center — Vercel dashboard

This is a small authenticated control panel for the existing GitHub Actions Playwright runner. **Vercel hosts the dashboard and API only. Playwright browsers run on GitHub-hosted runners.** Chromium, Firefox and WebKit are installed by the selected GitHub Actions workflow.

## Deploy

1. Connect the GitHub repository `infoarghaya-cloud/rainfocus-playwright-monitor` to Vercel.
2. Create a new Vercel project and choose this repository.
3. Set **Root Directory** to `vercel-dashboard`.
4. Framework preset: **Other**. Build command: `npm run build`. Output directory: `public`.
5. Add these Production environment variables (also Preview only if needed):
   - `GITHUB_ACTIONS_TOKEN`: a GitHub fine-grained personal access token restricted to this repository, with **Actions: Read and write**. This is used only by the server-side API to trigger and read workflow runs.
   - `DASHBOARD_ACCESS_TOKEN`: a long random dashboard access key. Generate locally with `openssl rand -hex 32`.
6. Deploy. The dashboard is served from `/index.html`.

## GitHub applicant secrets

The application workflow still reads the applicant name, email, phone, selected resume and applicant-chosen EEO responses from **GitHub repository Actions Secrets**. Do not put these values or the resume into Vercel. Configure them in:
https://github.com/infoarghaya-cloud/rainfocus-playwright-monitor/settings/secrets/actions

Required GitHub secrets:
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

Never guess the applicant's EEO responses. Leave any unanswered declaration unset and the agent will stop.

## How it works

- `POST /api/run` validates the target and browser, prevents starting another run while one is queued/running, then dispatches `.github/workflows/application-agent.yml` on `main`.
- `POST /api/status` returns the last 10 workflow runs, with no secrets or applicant form values.
- The dashboard access key is sent in an HTTPS request header and compared server-side. It is held in page memory only; the UI does not write it to localStorage.
- The GitHub token and dashboard key must be Vercel environment variables. Never commit either one.

## Important boundary

Do not install Playwright browsers in Vercel Functions. The browser engines, employer navigation, application form and CAPTCHA stop point stay in GitHub Actions. Vercel functions only authenticate, dispatch the workflow and read its status. CAPTCHA or access restrictions are not bypassed.
