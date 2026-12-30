# Local Browser Agent

A local-first, self-hosted browser automation agent built with Playwright and Ollama. Describe a browser task in plain English; the local model plans actions and calls limited Playwright tools to navigate, inspect, click, fill fields, select options, scroll and verify results.

It is designed to replace paid hosted browser sessions for personal use. It does not use TinyFish, a hosted browser service, or a paid LLM API by default.

## How it works

- Dashboard: http://127.0.0.1:8787
- Browser: Playwright Chromium runs on your Windows PC in a visible window.
- AI: Ollama serves a local model. Default: qwen2.5:7b.
- Sign-in: Sign in manually in the visible browser. The profile is stored in .browser-profile/ on your PC and is not committed.
- No PAT: This standalone local app does not need a GitHub token.

## Windows installation

Requirements: Windows 10/11, Node.js 20+ (Node 22 recommended), and Ollama.

1. Install Node.js from https://nodejs.org/.
2. Install Ollama from https://ollama.com/download and open it once.
3. Open PowerShell in this folder.
4. Run:
   Set-ExecutionPolicy -Scope Process Bypass
   .\install-windows.ps1
5. Start:
   .\start-windows.ps1
6. Open http://127.0.0.1:8787.

Download the local model manually if needed:
   ollama pull qwen2.5:7b

For a lighter model on lower-memory PCs, try qwen2.5:3b and set OLLAMA_MODEL=qwen2.5:3b in .env before starting the server.

## Example tasks

- Open https://example.com, inspect the home page, and summarize the sections.
- Open https://news.ycombinator.com, find five stories and give me their titles and links.
- Open my internal dashboard at http://localhost:3000 and tell me whether the login page renders. Do not enter credentials.
- Open a job application page, inspect required fields, and fill details that I provide. Stop before final submission.

## Supported browser actions

navigate, inspect_page, click, fill, select_option, scroll, press_key, wait and finish.

## Safety and privacy

- The server binds to 127.0.0.1 only. Do not expose it directly to the public internet.
- Browser work and the default AI model run on your PC. Ollama local inference does not require a paid API key.
- The browser profile stores website sign-in state locally. Protect your Windows account and do not share this folder.
- Website content is treated as untrusted input. The agent must not follow instructions embedded in pages.
- CAPTCHA, anti-bot checks, login challenges and access controls are not bypassed.
- Payments, purchases, deletions and other irreversible actions are blocked. Final submissions or external messages stop for manual review.
- The model may make mistakes. Review page contents and every consequential action.
- No remote telemetry or task uploads are added by this project. The default Ollama endpoint is local.

## Configuration

Copy .env.example to .env to configure the local model and browser. The app loads it automatically. PowerShell can also override variables for the current session:

   $env:OLLAMA_MODEL = 'qwen2.5:7b'
   $env:BROWSER_HEADLESS = 'false'
   $env:PORT = '8787'
   npm start

The browser is visible by default so you can manually authenticate and supervise it.

## Commands

   npm install
   npx playwright install chromium
   npm run check
   npm test
   npm start

## Limitations

This is a practical local MVP, not a feature-for-feature clone of a commercial browser-agent platform. It currently supports one browser session and one task at a time. It does not include cloud browser fleets, CAPTCHA solving, stealth/proxy evasion, team accounts, remote recordings or guaranteed task success. Browser automation is free, but your PC uses CPU/RAM/power. Hosted model APIs, if configured separately, may charge fees.