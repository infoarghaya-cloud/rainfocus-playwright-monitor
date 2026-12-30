# RainFocus Playwright Monitor

A Playwright + Chromium monitor for the RainFocus CloudOps Engineer (Remote) Lever posting:

https://jobs.lever.co/rainfocus/18437c65-1f98-4017-bb26-6daaff59f03d

It checks the visible job page for changes to:
- Salary / compensation wording and quantified pay figures
- Application status (application action visible vs. closed / unavailable)
- Remote-work and location wording
- Other visible job-posting text

It does not apply for the job, submit forms, sign in, or attempt to bypass CAPTCHA / anti-bot challenges.

## Free hosting with GitHub Actions

The included workflow is scheduled for **Monday and Thursday at 9:00 AM Asia/Kolkata**. GitHub runs the script on a hosted Ubuntu runner; your computer does not need to stay on.

### First run

1. Open the repository's **Actions** tab.
2. Select **RainFocus job-posting monitor**.
3. Choose **Run workflow** on the `main` branch.
4. The first successful run records the baseline and does not create a change alert.

### Alerts

When the posting changes in a monitored area, the workflow creates a GitHub Issue with the detected differences and the official posting link. Enable repository issue notifications to receive alerts.

The workflow uses the built-in `GITHUB_TOKEN`; no personal access token or repository secret is required.

## Run locally on Windows 11

Install Node.js 22 from https://nodejs.org/, then run in the project folder:

```powershell
npm install
npx playwright install chromium
npm run check
```

## Notes

- Standard GitHub-hosted runners are free and unlimited for public repositories. Private repositories use plan-included minutes and may incur charges if the allowance is exceeded.
- The schedule uses the IANA timezone `Asia/Kolkata`.
- GitHub scheduled workflows can be delayed during periods of high load and are automatically disabled in public repositories after 60 days without repository activity.
- A CAPTCHA or anti-bot challenge causes a clear failure; this project intentionally does not try to evade it.
- The monitor compares visible page text. Verify important changes on the official employer page before acting.
