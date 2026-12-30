import { getSession, json } from '../../lib/github.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return json(res, 405, { error: 'Method not allowed.' });
  }
  const session = await getSession(req, res);
  if (!session || session.login?.toLowerCase() !== 'infoarghaya-cloud') {
    return json(res, 200, { authenticated: false });
  }
  return json(res, 200, {
    authenticated: true,
    login: session.login,
    name: session.name,
    avatar_url: session.avatarUrl
  });
}
