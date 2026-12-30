import { chromium } from 'playwright';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';

const TARGET_URL = process.env.TARGET_URL ||
  'https://jobs.lever.co/rainfocus/18437c65-1f98-4017-bb26-6daaff59f03d';
const STATE_FILE = new URL('./data/state.json', import.meta.url);
const ALERT_FILE = new URL('./data/alert.md', import.meta.url);

const COMPENSATION_RE = /salary|salaries|compensation|pay range|pay band|base pay|base salary|hourly|bonus|equity|stock|401\s?\(?k\)?|benefits?|pto|commission|incentive|remuneration/i;
const LOCATION_RE = /remote|hybrid|on.?site|any state|location|work from|united states|india/i;
const CLOSED_RE = /no longer accepting applications|job is no longer available|position has been filled|this job has expired|role has been closed/i;
const APPLY_RE = /apply( for this job)?/i;

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

function cleanLines(text) {
  return [...new Set(text.split(/\r?\n/).map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean))];
}

function pickLines(lines, pattern) {
  return lines.filter(line => pattern.test(line)).slice(0, 40);
}

function safeJson(value) {
  return JSON.stringify(value, null, 2) + '\n';
}

async function readPreviousState() {
  try {
    return JSON.parse(await readFile(STATE_FILE, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

async function collectSnapshot() {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    page.setDefaultTimeout(20000);
    const response = await page.goto(TARGET_URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
    const httpStatus = response?.status() ?? null;
    if (httpStatus === null || httpStatus < 200 || httpStatus >= 300) {
      throw new Error('Posting returned HTTP ' + (httpStatus ?? 'no response') +
        '. No baseline or comparison state was saved.');
    }
    await page.waitForTimeout(1500);

    const title = await page.title();
    const bodyText = await page.locator('body').innerText({ timeout: 20000 });
    const normalizedText = bodyText.replace(/\s+/g, ' ').trim();
    if (normalizedText.length < 250) {
      throw new Error('Page text was unexpectedly short (' + normalizedText.length + ' characters). No baseline was saved.');
    }
    if (/verify you are human|checking your browser|captcha challenge/i.test(normalizedText)) {
      throw new Error('The page presented an anti-bot or CAPTCHA challenge. The monitor will not attempt to bypass it.');
    }

    const lines = cleanLines(bodyText);
    const compensationLines = pickLines(lines, COMPENSATION_RE);
    const locationLines = pickLines(lines, LOCATION_RE);
    const applyLabels = await page.locator('a, button').allInnerTexts().catch(() => []);
    const linkTexts = applyLabels.map(s => s.trim()).filter(Boolean);

    let applicationStatus = 'not confirmed';
    if (CLOSED_RE.test(normalizedText)) {
      applicationStatus = 'closed or no longer accepting applications';
    } else if (linkTexts.some(s => APPLY_RE.test(s))) {
      applicationStatus = 'application action visible';
    }

    const salaryNumberPattern = /(?:\$|₹|\bINR\b|\bUSD\b)\s?\d[\d,.]*(?:\s?(?:-|–|to)\s?(?:\$|₹|\bINR\b|\bUSD\b)?\s?\d[\d,.]*)?/i;
    const quantifiedCompensation = compensationLines.filter(line => salaryNumberPattern.test(line));

    return {
      checkedAt: new Date().toISOString(),
      url: TARGET_URL,
      httpStatus,
      pageTitle: title,
      applicationStatus,
      compensationLines,
      quantifiedCompensation,
      locationLines,
      pageTextHash: sha256(normalizedText),
    };
  } finally {
    await browser.close();
  }
}

function buildAlert(previous, current) {
  const changed = [];
  if (JSON.stringify(previous.compensationLines) !== JSON.stringify(current.compensationLines)) {
    changed.push('Compensation wording');
  }
  if (JSON.stringify(previous.quantifiedCompensation) !== JSON.stringify(current.quantifiedCompensation)) {
    changed.push('Quantified compensation');
  }
  if (previous.applicationStatus !== current.applicationStatus) {
    changed.push('Application status');
  }
  if (JSON.stringify(previous.locationLines) !== JSON.stringify(current.locationLines)) {
    changed.push('Location / work arrangement');
  }
  if (previous.pageTextHash !== current.pageTextHash && changed.length === 0) {
    changed.push('Other job-posting text');
  }

  if (changed.length === 0) return null;

  const compensation = current.compensationLines.length
    ? current.compensationLines.map(line => '- ' + line).join('\n')
    : '- No compensation-related wording was detected in the visible page text.';
  const quantified = current.quantifiedCompensation.length
    ? current.quantifiedCompensation.map(line => '- ' + line).join('\n')
    : '- No salary or compensation figures detected.';
  const location = current.locationLines.length
    ? current.locationLines.map(line => '- ' + line).join('\n')
    : '- No location/work-arrangement lines detected.';

  return [
    '# RainFocus CloudOps Engineer posting changed',
    '',
    '**Detected:** ' + changed.join(', '),
    '**Checked:** ' + current.checkedAt,
    '**HTTP status:** ' + (current.httpStatus ?? 'unknown'),
    '**Application status:** ' + current.applicationStatus,
    '',
    '## Compensation wording',
    compensation,
    '',
    '## Quantified compensation',
    quantified,
    '',
    '## Location / work arrangement',
    location,
    '',
    '[Open the official posting](' + current.url + ')',
    '',
    'This is an automated comparison of the public job-posting page. Please verify the details on the employer page before acting.',
    ''
  ].join('\n');
}

await mkdir(new URL('./data/', import.meta.url), { recursive: true });
const previous = await readPreviousState();
const current = await collectSnapshot();

if (!previous) {
  console.log('BASELINE: first successful run. Current page recorded; no change alert created.');
  await rm(ALERT_FILE, { force: true });
} else {
  const alert = buildAlert(previous, current);
  if (alert) {
    await writeFile(ALERT_FILE, alert, 'utf8');
    console.log('CHANGE: relevant posting content changed. See data/alert.md.');
  } else {
    await rm(ALERT_FILE, { force: true });
    console.log('NO CHANGE: monitored posting fields are unchanged.');
  }
}

await writeFile(STATE_FILE, safeJson(current), 'utf8');
console.log(JSON.stringify({
  checkedAt: current.checkedAt,
  applicationStatus: current.applicationStatus,
  compensationLines: current.compensationLines,
  quantifiedCompensation: current.quantifiedCompensation,
  hasBaseline: Boolean(previous),
}, null, 2));
