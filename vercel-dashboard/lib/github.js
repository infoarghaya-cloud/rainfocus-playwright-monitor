import crypto from 'node:crypto';

export const OWNER = 'infoarghaya-cloud';
export const REPO = 'rainfocus-playwright-monitor';
export const WORKFLOW = 'application-agent.yml';
const COOKIE = 'gh_session';

function sessionSecret() {
  const value = process.env.SESSION_SECRET;
  if (!value || value.length < 32) throw new Error('SESSION_SECRET must be set to at least 32 characters.');
  return crypto.createHash('sha256').update(value).digest();
}

function seal(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', sessionSecret(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString('base64url');
}

function unseal(value) {
  const data = Buffer.from(value, 'base64url');
  if (data.length < 29) throw new Error('Invalid session');
  const iv = data.subarray(0, 12);
  const tag = data.subarray(12, 28);
  const encrypted = data.subarray(28);
  const decipher = crypto.createDecipheriv('aes-256-gcm', sessionSecret(), iv);
  decipher.setAuthTag(tag);
  return JSON.parse(Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8'));
}

export function testSessionCookieValue(session) {
  return seal(session);
}

function cookies(req) {
  return Object.fromEntries((req.headers.cookie || '').split(';').map(part => {
    const index = part.indexOf('=');
    return index < 0 ? ['', ''] : [part.slice(0, index).trim(), part.slice(index + 1).trim()];
  }).filter(([key]) => key));
}

export function setSessionCookie(res, session) {
  const now = Math.floor(Date.now() / 1000);
  const expiry = session.refreshToken
    ? Math.min(session.refreshTokenExpiresAt || now + 60 * 60 * 24 * 30, now + 60 * 60 * 24 * 30)
    : session.expiresAt;
  const maxAge = Math.max(60, Math.min(2592000, expiry - now));
  res.setHeader('Set-Cookie', COOKIE + '=' + seal(session) + '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=' + maxAge);
}

export function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', [
    COOKIE + '=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0',
    'gh_oauth_state=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0'
  ]);
}

export async function getSession(req, res) {
  const raw = cookies(req)[COOKIE];
  if (!raw) return null;
  let session;
  try { session = unseal(raw); } catch { clearSessionCookie(res); return null; }

  if (session.expiresAt > Date.now() + 90_000) return session;
  if (!session.refreshToken || !process.env.GITHUB_APP_CLIENT_ID || !process.env.GITHUB_APP_CLIENT_SECRET) {
    clearSessionCookie(res);
    return null;
  }

  try {
    const body = new URLSearchParams({
      client_id: process.env.GITHUB_APP_CLIENT_ID,
      client_secret: process.env.GITHUB_APP_CLIENT_SECRET,
      grant_type: 'refresh_token',
      refresh_token: session.refreshToken
    });
    const response = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body
    });
    const data = await response.json();
    if (!response.ok || !data.access_token) throw new Error('Session refresh failed');
    const refreshed = {
      ...session,
      accessToken: data.access_token,
      refreshToken: data.refresh_token || session.refreshToken,
      expiresAt: Date.now() + Number(data.expires_in || 28800) * 1000,
      refreshTokenExpiresAt: Date.now() + Number(data.refresh_token_expires_in || 0) * 1000
    };
    setSessionCookie(res, refreshed);
    return refreshed;
  } catch {
    clearSessionCookie(res);
    return null;
  }
}

export async function requireGithubSession(req, res) {
  const session = await getSession(req, res);
  if (!session || session.login?.toLowerCase() !== 'infoarghaya-cloud') {
    json(res, 401, { error: 'Sign in with the authorized GitHub account to continue.' });
    return null;
  }
  return session;
}

export function json(res, status, payload) {
  res.status(status);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.end(JSON.stringify(payload));
}

export async function github(session, path, options = {}) {
  const response = await fetch('https://api.github.com' + path, {
    ...options,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: 'Bearer ' + session.accessToken,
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
