# Python Browser Agent (No AI API)

A Python-first browser automation agent. Playwright controls a real Chromium browser and Python performs search-result parsing, page inspection, contact extraction, CSV/JSON export, and reusable browser workflows.

**No TinyFish. No Ollama. No remote LLM API. No search API. No GitHub token.** Search is performed by opening an ordinary search-engine website in Chromium and reading the visible results, not by calling a search API.

## What it does

- Search the web through DuckDuckGo HTML or Bing in a browser.
- Open result pages and extract page title, description, visible text, links, email addresses and phone-number candidates.
- Save results to CSV or JSON for Excel and other tools.
- Open pages, inspect controls, click ordinary links/buttons, fill labelled fields, take screenshots, and run multi-step JSON workflows.
- Keep a persistent browser profile so you can manually sign in to websites in the visible browser.

## Windows installation

Requirements: Windows 10/11 and Python 3.10 or newer.

1. Extract this folder.
2. Open PowerShell in \`python-browser-agent\`.
3. Run:

\`\`\`powershell
Set-ExecutionPolicy -Scope Process Bypass
.\install-windows.ps1
\`\`\`

4. Start the interactive agent:

\`\`\`powershell
.\start-windows.ps1
\`\`\`

The first run opens Chromium. Sign in manually when required; this profile is stored locally in \`.browser-profile\`.

## Commands

\`\`\`powershell
# Interactive prompt
.\.venv\Scripts\python.exe .\agent.py interactive

# Search using the browser and save result titles/links/snippets
.\.venv\Scripts\python.exe .\agent.py search "cloud engineer jobs Bengaluru" --limit 10

# Search, visit up to 8 results, extract contact candidates and save CSV
.\.venv\Scripts\python.exe .\agent.py search "cloud consulting companies Bengaluru" --limit 8 --visit --output companies.csv

# Open one URL, extract page information and save JSON
.\.venv\Scripts\python.exe .\agent.py visit "https://example.com" --output page.json

# Run a reusable workflow
.\.venv\Scripts\python.exe .\agent.py workflow .\workflow.example.json
\`\`\`

Outputs are saved in the \`output\` folder. You can open CSV files directly in Excel.

## Interactive commands

- \`search cloud consulting companies Bengaluru\`
- \`open https://example.com\`
- \`inspect\`
- \`click link:About\`
- \`click button:Search\`
- \`fill Search=cloud engineer\`
- \`extract\`
- \`screenshot\`
- \`quit\`

## Workflow file

A workflow is a JSON file with ordered steps. Supported actions: \`search\`, \`research\`, \`open\`, \`inspect\`, \`click\`, \`fill\`, \`screenshot\`, \`extract\`, \`save\`, and \`wait\`. See \`workflow.example.json\`.

## Important limitation

This is deterministic Python automation, not a general-purpose reasoning LLM. Without a local or hosted language model, it cannot reliably turn every free-form sentence into a complex plan. Use the interactive commands or edit a workflow JSON file for repeatable tasks. This design intentionally avoids any AI API and paid model dependency.

## Safety / access

- The browser is visible by default and the profile is stored on your own PC.
- CAPTCHA, bot checks, paywalls and access controls are not bypassed. Stop and complete permitted human verification yourself.
- Payments, purchases, transfers and deletions are blocked. Final submissions and outbound messages stop for human review.
- Do not use the agent to collect data you are not authorized to access. Respect site terms, privacy laws, robots rules and rate limits. Keep requests modest and review extracted contact details before outreach.
- Playwright and Python packages are installed from their normal package repositories; after install, the automation itself does not need an AI/search API key.