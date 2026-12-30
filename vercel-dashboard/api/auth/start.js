import crypto from 'node:crypto';

const CALLBACK = 'https://playwright-control-center.vercel.app/api/auth/callback';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).end('Method not allowed');
  }
  const clientId = process.env.GITHUB_APP_CLIENT_ID;
  const secret = process.env.GITHUB_APP_CLIENT_SECRET;
  const sessionSecret = process.env.SESSION_SECRET;
  if (!clientId || !secret || !sessionSecret || sessionSecret.length < 32) {
    return res.status(503).end('GitHub App login is not configured in Vercel yet.');
  }

  const state = crypto.randomBytes(32).toString('hex');
  const signature = crypto.createHmac('sha256', secret).update(state).digest('hex');
  res.setHeader('Set-Cookie',
    'gh_oauth_state=' + state + '.' + signature + '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600'
  );
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: CALLBACK,
    state,
    allow_signup: 'false'
  });
  res.status(302);
  res.setHeader('Location', 'https://github.com/login/oauth/authorize?' + params.toString());
  return res.end();
}
