'use strict';

const OWNER = 'infoarghaya-cloud';
const REPO = 'rainfocus-playwright-monitor';
const WORKFLOW = 'application-agent.yml';
const API_ROOT = 'https://api.github.com';

function json(res, status, payload) {
  res.status(status);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.end(JSON.stringify(payload));
}

function safeEqual(a, b) {
  const crypto = require('node:crypto');
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function authenticate(req, res) {
  const expected = process.env.DASHBOARD_ACCESS_TOKEN;
  if (!expected) {
    json(res, 503, { error: 'Dashboard is not configured. Set DASHBOARD_ACCESS_TOKEN in Vercel.' });
    return false;
  }
  const supplied = req.headers['x-dashboard-token'];
  if (!safeEqual(supplied, expected)) {
    json(res, 401, { error: 'Access key is invalid.' });
    return false;
  }
  return true;
}

async function github(path, options = {}) {
  const token = process.env.GITHUB_ACTIONS_TOKEN;
  if (!token) {
    const error = new Error('GitHub connection is not configured. Set GITHUB_ACTIONS_TOKEN in Vercel.');
    error.status = 503;
    throw error;
  }

  const response = await fetch(API_ROOT + path, {
    ...options,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: 'Bearer ' + token,
      'X-GitHub-Api-Version': '2026-03-10',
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

module.exports = { OWNER, REPO, WORKFLOW, json, authenticate, github };
