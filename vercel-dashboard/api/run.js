import { OWNER, REPO, WORKFLOW, json, requireGithubToken, github } from '../lib/github.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return json(res, 405, { error: 'Method not allowed.' });
  }
  const token = requireGithubToken(req, res);
  if (!token) return;

  const { target, browser_engine: browserEngine } = req.body || {};
  if (!['rainfocus', 'yoda', 'both'].includes(target)) {
    return json(res, 400, { error: 'Choose RainFocus, Yoda or both.' });
  }
  if (!['chromium', 'firefox', 'webkit'].includes(browserEngine)) {
    return json(res, 400, { error: 'Choose Chromium, Firefox or WebKit.' });
  }

  try {
    const existing = await github(
      token,
      '/repos/' + OWNER + '/' + REPO + '/actions/workflows/' + WORKFLOW + '/runs?event=workflow_dispatch&per_page=10'
    );
    const active = (existing.workflow_runs || []).find(run =>
      ['queued', 'in_progress'].includes(run.status)
    );
    if (active) {
      return json(res, 409, {
        error: 'An application workflow is already queued or running. Wait for it to finish before starting another.',
        run_url: active.html_url,
        run_id: active.id
      });
    }

    await github(
      token,
      '/repos/' + OWNER + '/' + REPO + '/actions/workflows/' + WORKFLOW + '/dispatches',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ref: 'main',
          inputs: { target, browser_engine: browserEngine }
        })
      }
    );

    return json(res, 202, {
      ok: true,
      message: 'Playwright workflow dispatch accepted by GitHub. Refresh the run status in a few seconds.',
      target,
      browser_engine: browserEngine,
      actions_url: 'https://github.com/' + OWNER + '/' + REPO + '/actions/workflows/' + WORKFLOW
    });
  } catch (error) {
    return json(res, error.status || 502, { error: error.message || 'Could not start the workflow.' });
  }
}
