import crypto from 'node:crypto';
import { setSessionCookie, clearSessionCookie } from '../../lib/github.js';

const CALLBACK = 'https://playwright-control-center.vercel.app/api/auth/callback';

function readCookie(req, name) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index >= 0 && part.slice(0, index).trim() === name) return part.slice(index + 1).trim();
  }
  return '';
}

function safeEqual(left, right) {
  const a = Buffer.from(left || '');
  const b = Buffer.from(right || '');
  return a.length === b.length && a.length > 0 && crypto.timingSafeEqual(a, b);
}

function fail(res, reason) {
  clearSessionCookie(res);
  res.status(302);
  res.setHeader('Location', '/?login_error=' + encodeURIComponent(reason));
  return res.end();
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).end('Method not allowed');
  }
  const clientId = process.env.GITHUB_APP_CLIENT_ID;
  const clientSecret = process.env.GITHUB_APP_CLIENT_SECRET;
  const signingSecret = process.env.SESSION_SECRET;
  if (!clientId || !clientSecret || !signingSecret || signingSecret.length < 32) {
    return res.status(503).end('GitHub App login is not configured in Vercel.');
  }

  const url = new URL(req.url, CALLBACK);
  const code = url.searchParams.get('code');
  const returnedState = url.searchParams.get('state') || '';
  const stateCookie = readCookie(req, 'gh_oauth_state');
  const dot = stateCookie.lastIndexOf('.');
  const expectedState = dot >= 0 ? stateCookie.slice(0, dot) : '';
  const signature = dot >= 0 ? stateCookie.slice(dot + 1) : '';
  const expectedSignature = crypto.createHmac('sha256', clientSecret).update(returnedState).digest('hex');
  if (!code || !returnedState || !safeEqual(returnedState, expectedState) || !safeEqual(signature, expectedSignature)) {
    return fail(res, 'GitHub sign-in could not be verified. Please try again.');
  }

  try {
    const tokenResponse = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: CALLBACK
      })
    });
    const tokenData = await tokenResponse.json();
    if (!tokenResponse.ok || tokenData.error || !tokenData.access_token) {
      return fail(res, 'GitHub did not authorize this dashboard. Please retry and approve the requested access.');
    }

    const userResponse = await fetch('https://api.github.com/user', {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: 'Bearer ' + tokenData.access_token,
        'X-GitHub-Api-Version': '2022-11-28'
      },
      cache: 'no-store'
    });
    const user = await userResponse.json();
    if (!userResponse.ok || String(user.login || '').toLowerCase() !== 'infoarghaya-cloud') {
      return fail(res, 'Please sign in with the GitHub account that owns the Playwright repository.');
    }

    setSessionCookie(res, {
      accessToken: tokenData.access_token,
      refreshToken: tokenData.refresh_token || null,
      expiresAt: Date.now() + Number(tokenData.expires_in || 28800) * 1000,
      refreshTokenExpiresAt: tokenData.refresh_token_expires_in
        ? Date.now() + Number(tokenData.refresh_token_expires_in) * 1000
        : null,
      login: user.login,
      name: user.name || user.login,
      avatarUrl: user.avatar_url || ''
    });
    res.setHeader('Set-Cookie', [
      res.getHeader('Set-Cookie'),
      'gh_oauth_state=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0'
    ].flat().filter(Boolean));
    res.status(302);
    res.setHeader('Location', '/?signed_in=1');
    return res.end();
  } catch {
    return fail(res, 'GitHub sign-in failed due to a temporary connection error.');
  }
}
