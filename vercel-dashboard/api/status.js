import { OWNER, REPO, WORKFLOW, json, requireGithubSession, github } from '../lib/github.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return json(res, 405, { error: 'Method not allowed.' });
  }
  const session = await requireGithubSession(req, res);
  if (!session) return;

  try {
    const result = await github(
      session,
      '/repos/' + OWNER + '/' + REPO + '/actions/workflows/' + WORKFLOW + '/runs?per_page=10'
    );
    const runs = (result.workflow_runs || []).map(run => ({
      id: run.id,
      name: run.name,
      event: run.event,
      status: run.status,
      conclusion: run.conclusion,
      created_at: run.created_at,
      updated_at: run.updated_at,
      html_url: run.html_url
    }));
    return json(res, 200, { workflow: WORKFLOW, runs });
  } catch (error) {
    return json(res, error.status || 502, { error: error.message || 'Could not read workflow status.' });
  }
}
