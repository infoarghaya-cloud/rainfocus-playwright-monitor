const test = require('node:test');
const assert = require('node:assert/strict');
const runHandler = require('../api/run');
const statusHandler = require('../api/status');

function mockResponse() {
  return {
    statusCode: 200,
    headers: {},
    body: '',
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
    status(code) { this.statusCode = code; return this; },
    end(value) { this.body = value || ''; }
  };
}

function makeRequest(method, body = {}, token = 'test-dashboard-key') {
  return { method, body, headers: { 'x-dashboard-token': token } };
}

test('rejects requests without the dashboard access key', async () => {
  process.env.DASHBOARD_ACCESS_TOKEN = 'test-dashboard-key';
  const originalFetch = global.fetch;
  global.fetch = async () => { throw new Error('Fetch should not be called'); };
  try {
    const res = mockResponse();
    await runHandler(makeRequest('POST', { target: 'rainfocus', browser_engine: 'chromium' }, 'bad-key'), res);
    assert.equal(res.statusCode, 401);
    assert.match(res.body, /Access key is invalid/);
  } finally {
    global.fetch = originalFetch;
  }
});

test('rejects invalid target and browser selections', async () => {
  process.env.DASHBOARD_ACCESS_TOKEN = 'test-dashboard-key';
  const originalFetch = global.fetch;
  global.fetch = async () => { throw new Error('Fetch should not be called'); };
  try {
    const invalidTarget = mockResponse();
    await runHandler(makeRequest('POST', { target: 'other', browser_engine: 'chromium' }), invalidTarget);
    assert.equal(invalidTarget.statusCode, 400);

    const invalidBrowser = mockResponse();
    await runHandler(makeRequest('POST', { target: 'rainfocus', browser_engine: 'unknown' }), invalidBrowser);
    assert.equal(invalidBrowser.statusCode, 400);
  } finally {
    global.fetch = originalFetch;
  }
});

test('does not dispatch when another application run is active', async () => {
  process.env.DASHBOARD_ACCESS_TOKEN = 'test-dashboard-key';
  process.env.GITHUB_ACTIONS_TOKEN = 'test-github-token';
  const originalFetch = global.fetch;
  let calls = 0;
  global.fetch = async () => {
    calls++;
    return new Response(JSON.stringify({
      workflow_runs: [{ id: 123, status: 'in_progress', html_url: 'https://github.com/example/run/123' }]
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    const res = mockResponse();
    await runHandler(makeRequest('POST', { target: 'rainfocus', browser_engine: 'firefox' }), res);
    assert.equal(res.statusCode, 409);
    assert.equal(calls, 1);
    assert.match(res.body, /already queued or running/i);
  } finally {
    global.fetch = originalFetch;
  }
});

test('dispatches the selected browser and target when no run is active', async () => {
  process.env.DASHBOARD_ACCESS_TOKEN = 'test-dashboard-key';
  process.env.GITHUB_ACTIONS_TOKEN = 'test-github-token';
  const originalFetch = global.fetch;
  const calls = [];
  global.fetch = async (url, options = {}) => {
    calls.push({ url: String(url), options });
    if (String(url).includes('/runs?')) {
      return new Response(JSON.stringify({ workflow_runs: [] }), {
        status: 200, headers: { 'Content-Type': 'application/json' }
      });
    }
    return new Response(null, { status: 204 });
  };
  try {
    const res = mockResponse();
    await runHandler(makeRequest('POST', { target: 'both', browser_engine: 'webkit' }), res);
    assert.equal(res.statusCode, 202);
    assert.equal(calls.length, 2);
    const body = JSON.parse(calls[1].options.body);
    assert.equal(body.ref, 'main');
    assert.deepEqual(body.inputs, { target: 'both', browser_engine: 'webkit' });
    assert.match(calls[1].url, /application-agent\.yml\/dispatches$/);
  } finally {
    global.fetch = originalFetch;
  }
});

test('returns workflow status without exposing applicant data', async () => {
  process.env.DASHBOARD_ACCESS_TOKEN = 'test-dashboard-key';
  process.env.GITHUB_ACTIONS_TOKEN = 'test-github-token';
  const originalFetch = global.fetch;
  global.fetch = async () => new Response(JSON.stringify({
    workflow_runs: [{
      id: 456,
      name: 'Playwright job application agent',
      event: 'workflow_dispatch',
      status: 'completed',
      conclusion: 'failure',
      created_at: '2026-12-30T12:00:00Z',
      updated_at: '2026-12-30T12:01:00Z',
      html_url: 'https://github.com/example/run/456',
      applicant_email: 'should-not-be-returned@example.com'
    }]
  }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  try {
    const res = mockResponse();
    await statusHandler(makeRequest('POST'), res);
    assert.equal(res.statusCode, 200);
    const data = JSON.parse(res.body);
    assert.equal(data.runs[0].id, 456);
    assert.equal('applicant_email' in data.runs[0], false);
  } finally {
    global.fetch = originalFetch;
  }
});
