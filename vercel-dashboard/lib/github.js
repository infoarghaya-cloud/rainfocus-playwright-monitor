export const OWNER = 'infoarghaya-cloud';
export const REPO = 'rainfocus-playwright-monitor';
export const WORKFLOW = 'application-agent.yml';

export function json(res, status, payload) {
  res.status(status);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.end(JSON.stringify(payload));
}

export function requireGithubToken(req, res) {
  const token = req.headers['x-github-token'];
  if (typeof token !== 'string' || token.length < 20 || token.length > 300) {
    json(res, 401, { error: 'Enter a valid GitHub fine-grained access token.' });
    return null;
  }
  return token;
}

export async function github(token, path, options = {}) {
  const response = await fetch('https://api.github.com' + path, {
    ...options,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: 'Bearer ' + token,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(options.headers || {})
    },
    cache: 'no-store'
  });
  const text = await response.text();
  let data = null;
  if (text) {
    try { data = JSON.parse(text); } catch { data = { message: text.slice(0, 300) }; }
  }
  if (!response.ok) {
    const error = new Error(data?.message || ('GitHub API returned HTTP ' + response.status));
    error.status = response.status === 401 || response.status === 403 ? 502 : response.status;
    throw error;
  }
  return data;
}
