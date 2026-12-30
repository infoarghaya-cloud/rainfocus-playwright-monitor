# RainFocus Playwright Monitor

A Playwright + Chromium monitor for the RainFocus CloudOps Engineer (Remote) Lever posting:

https://jobs.lever.co/rainfocus/18437c65-1f98-4017-bb26-6daaff59f03d

It checks visible job-page changes in:
- Salary / compensation wording and quantified pay figures
- Application status
- Remote-work and location wording
- Other visible job-posting text

It does not apply for the job, submit forms, sign in, or attempt to bypass CAPTCHA / anti-bot challenges.

## Hosting and schedule

This project runs on GitHub Actions using standard Ubuntu hosted runners. The schedule is **Monday and Thursday at 9:00 AM Asia/Kolkata**. Your computer does not need to stay on.

## First run

1. Open the repository's **Actions** tab.
2. Select **RainFocus job-posting monitor**.
3. Choose **Run workflow** on the `main` branch if a run has not already started after the initial push.
4. The first successful run records the baseline and does not create a change alert.

## Alerts

When monitored information changes, the workflow creates a GitHub Issue with the detected changes and the official posting link. Enable repository issue notifications to receive alerts.

The workflow uses the built-in `GITHUB_TOKEN`; no personal access token or repository secret is needed.

## Run locally

Install Node.js 22, then run:

```bash
npm install
npx playwright install chromium
npm run check
```

## Notes

- Standard GitHub-hosted runners are free and unlimited for public repositories.
- Scheduled workflows run on the default branch and may be delayed during high-load periods.
- GitHub automatically disables scheduled workflows in public repositories after 60 days without repository activity.
- A CAPTCHA or anti-bot challenge causes a clear failure; this project intentionally does not try to evade it.
- Verify important changes on the official employer page before acting.

## Python Playwright chatbot agent

The `python-browser-agent/` folder now contains a local chatbot UI connected to a Python Playwright browser worker. Configure an OpenAI-compatible model API key in your local `.env` file. The model plans browser-tool calls; Python executes the approved operations. It can navigate multiple sites, search through webpages, extract values, fill forms and prepare applications.

Start with [the Python Browser Agent guide](python-browser-agent/README.md), then use `install-windows.ps1` and `start-chat-windows.ps1`. The local browser profile and output files stay on your PC. The model provider receives the chat prompt and relevant page content, so review the provider's privacy and pricing terms.

CAPTCHA and verification require you to take over the visible Chromium browser and resume the agent manually. Final submissions and outbound messages require per-action approval; payments and destructive actions are blocked.

## Free local browser agent

A self-hosted Playwright agent is now available in `local-browser-agent/`. It combines a local Chromium browser with an Ollama model and a small task dashboard, so it can perform browser tasks without paid hosted browser sessions or a personal access token.

Windows setup and usage: [Local Browser Agent guide](local-browser-agent/README.md).

The local agent is separate from Vercel and GitHub Actions: run it on your own PC at `http://127.0.0.1:8787`. The local model runs through Ollama; no paid LLM API is required by default. Payments, deletions and final submissions are left for manual review, and it does not bypass CAPTCHA or anti-bot checks.

## Vercel dashboard

A separate control dashboard is available in `vercel-dashboard/`. Import this repository into Vercel and set the Vercel project's **Root Directory** to `vercel-dashboard`. Use the **Other** framework preset and `public` as the output directory.

The current dashboard uses GitHub App OAuth sign-in, not a personal access token. Configure `GITHUB_APP_CLIENT_ID` and `GITHUB_APP_CLIENT_SECRET` in Vercel; `SESSION_SECRET` must also be set for encrypted sessions. Follow [the Vercel dashboard setup guide](vercel-dashboard/README.md).

The dashboard triggers the existing Playwright workflow on GitHub Actions and reads recent run status. It does not execute browsers in Vercel Functions. Keep applicant profile, resume and EEO secrets in GitHub Actions Secrets only.

## Playwright application agent

A separate manually-triggered workflow can fill the selected RainFocus application using encrypted GitHub Actions secrets. It submits only when all mandatory profile, resume and applicant-selected EEO answers are supplied. Missing answers stop the run before submission. It never bypasses CAPTCHA.

See [APPLICATION_AGENT_SECRETS.md](APPLICATION_AGENT_SECRETS.md) for setup. No personal data or resume file is committed to this public repository.

### Browser engines

The application workflow supports three Playwright browser engines:
- **Chromium** (default)
- **Firefox** (Gecko)
- **WebKit** (Playwright's WebKit browser build)

Choose one engine in **Actions -> Playwright job application agent -> Run workflow -> Browser engine**. The workflow installs and launches only the selected engine for that run. This is a browser compatibility option, not a CAPTCHA workaround; human verification and access restrictions remain in force.

Run it from **Actions -> Playwright job application agent -> Run workflow**. Choose RainFocus, Yoda, or both. Yoda's Indeed page is currently blocked to the hosted browser and the company site exposes only a general contact form, so the agent will report Yoda as blocked rather than send an unsolicited message.
