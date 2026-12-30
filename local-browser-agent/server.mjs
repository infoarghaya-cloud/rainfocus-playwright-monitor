import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import express from 'express';
import { BrowserAgent } from './agent.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HOST = process.env.HOST || '127.0.0.1';
const PORT = Number(process.env.PORT || 8787);
if (!['127.0.0.1', 'localhost', '::1'].includes(HOST)) {
  throw new Error('This app must bind to loopback only. Do not expose the browser agent directly to the internet.');
}

const app = express();
const agent = new BrowserAgent();
const tasks = new Map();
let activeTaskId = null;

app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  const host = String(req.headers.host || '').split(':')[0].replace(/^\[|\]$/g, '');
  if (!['127.0.0.1', 'localhost', '::1'].includes(host)) return res.status(403).json({ error: 'Local connections only.' });
  const origin = req.headers.origin;
  if (origin) {
    try {
      const parsed = new URL(origin);
      if (!['127.0.0.1', 'localhost', '[::1]', '::1'].includes(parsed.hostname)) return res.status(403).json({ error: 'Cross-origin requests are blocked.' });
    } catch {
      return res.status(403).json({ error: 'Invalid request origin.' });
    }
  }
  next();
});
app.use(express.json({ limit: '40kb' }));
app.use(express.static(path.join(__dirname, 'public'), { index: 'index.html', etag: false }));

function publicTask(task) {
  return {
    id: task.id, status: task.status, prompt: task.prompt, model: task.model,
    createdAt: task.createdAt, startedAt: task.startedAt, finishedAt: task.finishedAt,
    result: task.result, error: task.error, events: task.events.slice(-100)
  };
}

app.get('/api/health', async (req, res) => {
  const requestedModel = String(req.query.model || agent.model);
  if (!/^[a-zA-Z0-9_.:-]{1,100}$/.test(requestedModel)) return res.status(400).json({ error: 'Invalid model name.' });
  try {
    const ollama = await agent.checkOllama(requestedModel);
    return res.json({ ok: true, browserAgent: 'ready', ollama, browserLaunched: Boolean(agent.context) });
  } catch (error) {
    return res.status(503).json({ ok: false, browserAgent: 'ready', ollama: { ok: false, error: error.message }, browserLaunched: Boolean(agent.context) });
  }
});

app.post('/api/browser/open', async (_req, res) => {
  try {
    const page = await agent.ensureBrowser();
    return res.json({ ok: true, url: page.url() || 'about:blank', headless: agent.headless });
  } catch (error) {
    return res.status(500).json({ error: error.message || 'Could not launch browser.' });
  }
});

app.post('/api/browser/close', async (_req, res) => {
  try { await agent.closeBrowser(); return res.json({ ok: true, closed: true }); }
  catch (error) { return res.status(500).json({ error: error.message || 'Could not close browser.' }); }
});

app.get('/api/screenshot', async (_req, res) => {
  if (!agent.page || agent.page.isClosed()) return res.status(404).json({ error: 'No browser page is open.' });
  try {
    const image = await agent.page.screenshot({ type: 'png', fullPage: false, animations: 'disabled' });
    res.setHeader('Content-Type', 'image/png');
    return res.end(image);
  } catch (error) { return res.status(500).json({ error: error.message || 'Screenshot failed.' }); }
});

app.post('/api/tasks', async (req, res) => {
  const prompt = String(req.body?.task || '').trim();
  const requestedModel = String(req.body?.model || agent.model).trim();
  if (prompt.length < 5 || prompt.length > 4000) return res.status(400).json({ error: 'Task must contain 5 to 4,000 characters.' });
  if (!/^[a-zA-Z0-9_.:-]{1,100}$/.test(requestedModel)) return res.status(400).json({ error: 'Model name contains unsupported characters.' });
  try {
    const modelStatus = await agent.checkOllama(requestedModel);
    if (!modelStatus.modelAvailable) return res.status(400).json({ error: 'Model is not downloaded in Ollama. Run: ollama pull ' + requestedModel });
  } catch (error) {
    return res.status(503).json({ error: 'Ollama is unavailable: ' + error.message });
  }
  if (activeTaskId) {
    const active = tasks.get(activeTaskId);
    if (active && active.status === 'running') return res.status(409).json({ error: 'Another browser task is running. Wait for it to finish first.', activeTaskId });
  }

  const task = {
    id: crypto.randomUUID(), status: 'queued', prompt, model: requestedModel,
    createdAt: new Date().toISOString(), startedAt: null, finishedAt: null,
    result: null, error: null, events: []
  };
  const addEvent = (event) => {
    task.events.push({ at: new Date().toISOString(), ...event });
    if (task.events.length > 150) task.events.shift();
  };
  tasks.set(task.id, task);
  activeTaskId = task.id;
  res.status(202).json({ ok: true, task: publicTask(task) });

  setImmediate(async () => {
    task.status = 'running';
    task.startedAt = new Date().toISOString();
    addEvent({ type: 'status', message: 'Launching local Playwright browser and agent.' });
    const timeoutMs = Math.max(30000, Math.min(600000, Number(process.env.TASK_TIMEOUT_MS) || 180000));
    const controller = new AbortController();
    let timeout;
    try {
      timeout = setTimeout(() => controller.abort(), timeoutMs);
      task.result = await agent.runTask(prompt, addEvent, requestedModel, controller.signal);
      task.status = 'completed';
      addEvent({ type: 'status', message: 'Task finished.' });
    } catch (error) {
      task.status = 'failed';
      task.error = error.message || String(error);
      addEvent({ type: 'error', message: task.error });
    } finally {
      clearTimeout(timeout);
      task.finishedAt = new Date().toISOString();
      if (activeTaskId === task.id) activeTaskId = null;
    }
  });
});

app.get('/api/tasks/:id', (req, res) => {
  const task = tasks.get(req.params.id);
  if (!task) return res.status(404).json({ error: 'Task not found.' });
  return res.json(publicTask(task));
});

app.get('/api/state', (_req, res) => {
  res.json({
    browserLaunched: Boolean(agent.context),
    currentUrl: agent.page && !agent.page.isClosed() ? agent.page.url() : null,
    activeTaskId,
    recentTasks: Array.from(tasks.values()).slice(-8).reverse().map(publicTask)
  });
});

const server = app.listen(PORT, HOST, () => {
  console.log('Local Browser Agent running at http://' + HOST + ':' + PORT);
  console.log('Model: ' + agent.model + ' via ' + agent.ollamaBaseUrl);
  console.log('Browser is local-only; no hosted browser provider is used.');
});

async function shutdown() {
  server.close();
  await agent.closeBrowser();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);