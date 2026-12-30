# Python Browser Agent — Chat + Playwright

A local-first Python browser agent with a chatbot interface. A configured AI model plans browser operations by returning structured tool calls; Python validates and executes those actions through a real, visible Playwright Chromium browser.

## Architecture

- Chat UI: local web application at http://127.0.0.1:8788
- Agent / orchestration: Python
- Browser: Playwright for Python + Chromium, running on your PC
- Model: any OpenAI-compatible Chat Completions endpoint that supports tool/function calling
- Web search: regular search-engine webpages opened in Chromium; no separate search API
- Outputs: page data, URLs, screenshots, CSV and JSON

The model does not run arbitrary generated Python source code. It selects from a fixed set of browser tools; Python validates the arguments and performs the actual operations. This is safer and easier to audit than executing generated source code in the background.

## Windows setup

Requirements: Windows 10/11, Python 3.10+ and an API key from a compatible model provider.

1. Extract this folder and open PowerShell inside python-browser-agent.
2. Install the environment and Chromium:

    Set-ExecutionPolicy -Scope Process Bypass
    .\install-windows.ps1

3. The installer creates .env from .env.template if it does not exist. Open .env and configure:

    AI_API_KEY=your_provider_key
    AI_BASE_URL=https://api.openai.com/v1
    AI_MODEL=gpt-4o-mini
    HOST=127.0.0.1
    PORT=8788
    BROWSER_HEADLESS=false

Use a model that supports OpenAI-compatible chat completions and function/tool calling. For another compatible provider, change AI_BASE_URL and AI_MODEL to the values from that provider's documentation. The application key stays in this local .env file and is not sent to the browser UI.

4. Start the chatbot:

    .\start-chat-windows.ps1

5. The UI opens at http://127.0.0.1:8788 and a visible Chromium browser opens on your PC.

To use the deterministic command mode without a model API:

    .\start-windows.ps1

## Chat tasks

Examples you can paste into the chatbot:

- Search for 20 cloud consulting companies in Singapore and India. Open several websites, collect the company name, service summary, public contact email and source URL, then save the findings as CSV.
- Open these three websites in separate tabs, compare their cloud services and pricing pages, and prepare a comparison table.
- Open this job application page, inspect all required fields, and fill only the details I provide. Stop before the final Apply/Submit action and show me what is ready.
- Find the official contact page for each company in this list and record the public contact details.

## Browser tools

The model may call these Python operations: open URL, open new tab, list/switch tabs, search web, inspect page, extract public page data, click, fill labelled fields, select dropdown options, scroll, wait and take screenshots.

The agent can browse multiple websites in one task. It keeps one local browser profile so the user can manually sign in to permitted sites.

## Manual control and CAPTCHA

The browser is visible. When a CAPTCHA, bot check or verification challenge is detected, the agent pauses and displays a manual-control notice. Use the real Chromium window to complete a permitted check yourself, then click Resume agent in the chat UI. The agent inspects the page again before continuing.

The Take control button also pauses automation between browser actions so you can use the browser yourself. This is a human handoff, not CAPTCHA solving or bypass.

## Applications and approvals

The agent can inspect an application and fill form fields using facts you explicitly provide. It does not guess missing applicant details, answers to EEO or legal declarations, or consent. It will not enter passwords or one-time verification codes; sign in manually.

Final submissions and outbound messages pause for an explicit Approve & click action in the dashboard. Payments, purchases, money transfers, deletions, cancellations and other destructive actions are blocked. Verify the employer/site and all entries before approving a submission.

## API and privacy

- The model provider receives your chat prompt and relevant webpage content needed to plan actions. Do not use this with pages or data you are not comfortable sharing with the configured provider.
- The API key is read server-side from .env; it is never exposed to the browser front-end or written to task logs.
- The browser profile and output files remain on your PC in .browser-profile/ and output/.
- The local server binds only to 127.0.0.1. Do not expose it directly to the public internet.
- Search itself is performed by browser navigation to ordinary search websites. Search results and target websites may impose their own terms, rate limits or access restrictions. Respect them and keep automation modest.
- CAPTCHA, bot checks, login challenges, paywalls and access controls are not bypassed.

## Outputs and scripts

Outputs are written to the output/ folder. CSV files open in Excel.

Command mode examples:

    .\.venv\Scripts\python.exe .\agent.py search "cloud engineer jobs Bengaluru" --limit 10
    .\.venv\Scripts\python.exe .\agent.py search "cloud consulting companies Singapore" --limit 8 --visit --output companies.csv
    .\.venv\Scripts\python.exe .\agent.py visit "https://example.com" --output page.json
    .\.venv\Scripts\python.exe .\agent.py workflow .\workflow.example.json
    python -m unittest discover -v

## Limits

This is a practical browser agent, not a guarantee that every website can be automated. Layouts, login walls, dynamic pages and model tool-calling quality vary. It supports one active task and one local browser context at a time. Keep the computer awake while a task runs. The model API provider may charge for inference; browser automation does not incur a TinyFish browser-session fee.