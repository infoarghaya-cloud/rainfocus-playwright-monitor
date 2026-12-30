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
3. Choose **Run workflow** on the \`main\` branch if a run has not already started after the initial push.
4. The first successful run records the baseline and does not create a change alert.

## Alerts

When monitored information changes, the workflow creates a GitHub Issue with the detected changes and the official posting link. Enable repository issue notifications to receive alerts.

The workflow uses the built-in \`GITHUB_TOKEN\`; no personal access token or repository secret is needed.

## Run locally

Install Node.js 22, then run:

\`\`\`bash
npm install
npx playwright install chromium
npm run check
\`\`\`

## Notes

- Standard GitHub-hosted runners are free and unlimited for public repositories.
- Scheduled workflows run on the default branch and may be delayed during high-load periods.
- GitHub automatically disables scheduled workflows in public repositories after 60 days without repository activity.
- A CAPTCHA or anti-bot challenge causes a clear failure; this project intentionally does not try to evade it.
- Verify important changes on the official employer page before acting.
