import { chromium, firefox, webkit } from 'playwright';
import { mkdir, writeFile, rm, appendFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const target = (process.env.JOB_TARGET || 'rainfocus').toLowerCase();
const browserName = (process.env.PLAYWRIGHT_BROWSER || 'chromium').toLowerCase();
const browserEngines = { chromium, firefox, webkit };
if (!Object.hasOwn(browserEngines, browserName)) {
  throw new Error('Unsupported PLAYWRIGHT_BROWSER: ' + browserName +
    '. Use chromium, firefox or webkit.');
}
const browserEngine = browserEngines[browserName];
const confirmSubmit = String(process.env.CONFIRM_SUBMIT || 'true').toLowerCase() === 'true';
const baseUrl = 'https://jobs.lever.co/rainfocus/18437c65-1f98-4017-bb26-6daaff59f03d/apply';
const report = { startedAt: new Date().toISOString(), target, browser: browserName, status: 'blocked', applications: [], notes: [] };
const get = (name) => (process.env[name] || '').trim();
const norm = (value) => String(value || '').toLowerCase().replace(/[\s*✱:]+/g, ' ').replace(/[’']/g, "'").trim();

async function saveReport() {
  await mkdir('application-agent', { recursive: true });
  await writeFile('application-agent/report.json', JSON.stringify(report, null, 2));
  const sections = [
    '# Playwright job application agent',
    '',
    '- Started: ' + report.startedAt,
    '- Target: ' + report.target,
    '- Browser engine: ' + report.browser,
    '- Overall status: ' + report.status,
    ''
  ];
  for (const app of report.applications) {
    sections.push(
      '## ' + app.employer + ' — ' + app.role,
      '',
      '- State: ' + app.status,
      '- Application URL: ' + (app.url || 'not available'),
      '- Result: ' + (app.result || 'no confirmation'),
      '- Filled fields: ' + ((app.filled || []).join(', ') || 'none'),
      '- Missing answers/files: ' + ((app.missing || []).join(', ') || 'none'),
      '- Notes: ' + ((app.notes || []).join('; ') || 'none'),
      ''
    );
  }
  sections.push('## Overall notes', ...report.notes.map(x => '- ' + x), '');
  await writeFile('application-agent/report.md', sections.join('\n'));
}

async function checkYoda(browser) {
  const result = {
    employer: 'Yoda Technologies',
    role: 'AWS/Azure Cloud Operations L2 Engineer',
    url: 'https://in.indeed.com/viewjob?jk=f15de8fbc1846e83',
    status: 'blocked',
    filled: [],
    missing: [],
    notes: []
  };
  const page = await browser.newPage();
  try {
    const response = await page.goto(result.url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    result.httpStatus = response?.status() ?? null;
    const text = await page.locator('body').innerText().catch(() => '');
    if (response?.status() === 403 || /request blocked|you have been blocked/i.test(text)) {
      result.notes.push('Indeed returned HTTP 403 to the hosted browser. No attempt was made to bypass the restriction.');
    } else {
      result.notes.push('Indeed was reachable, but the agent will not create or sign into an Indeed account. Review the official Apply route manually.');
    }

    const companyPage = await browser.newPage();
    try {
      const companyResponse = await companyPage.goto('https://www.yoda-tech.com/', { waitUntil: 'domcontentloaded', timeout: 45000 });
      const companyText = await companyPage.locator('body').innerText().catch(() => '');
      const contactOnly = /contact us/i.test(companyText) && !/careers|job openings|apply for this role|apply now/i.test(companyText);
      result.companySiteStatus = companyResponse?.status() ?? null;
      if (contactOnly) {
        result.notes.push('The official company site showed a general Contact Us form, not a job application form. The agent did not send an unsolicited message.');
      } else {
        result.notes.push('No verified direct application route was established on the company website.');
      }
    } finally {
      await companyPage.close();
    }
  } catch (error) {
    result.notes.push('Could not inspect the Yoda application route: ' + error.message);
  } finally {
    await page.close();
  }
  return result;
}

async function applyRainFocus(browser) {
  const result = {
    employer: 'RainFocus',
    role: 'CloudOps Engineer (Remote)',
    url: baseUrl,
    status: 'blocked',
    filled: [],
    missing: [],
    notes: []
  };
  const requiredProfile = [
    ['APPLICANT_NAME', 'Full name', 'input[name="name"]'],
    ['APPLICANT_EMAIL', 'Email', 'input[name="email"]'],
    ['APPLICANT_PHONE', 'Phone', 'input[name="phone"]']
  ];
  const optionalProfile = [
    ['APPLICANT_LOCATION', 'Current location', 'input[name="location"]'],
    ['CURRENT_COMPANY', 'Current company', 'input[name="org"]'],
    ['LINKEDIN_URL', 'LinkedIn URL', 'input[name="urls[LinkedIn]"]'],
    ['PORTFOLIO_URL', 'Portfolio URL', 'input[name="urls[Portfolio]"]'],
    ['OTHER_WEBSITE', 'Other website', 'input[name="urls[Other]"]']
  ];
  const eeoGroups = [
    { key: 'EEO_GENDER_RESPONSE', label: 'Gender', identify: labels => labels.some(x => /^(female|male)$/i.test(x)) },
    { key: 'EEO_ETHNICITY_RESPONSE', label: 'Ethnicity', identify: labels => labels.some(x => /not hispanic or latino/i.test(x)) },
    { key: 'EEO_RACE_RESPONSE', label: 'Race', identify: labels => labels.some(x => /black or african american/i.test(x)) && labels.some(x => /two or more races/i.test(x)) },
    { key: 'EEO_VETERAN_RESPONSE', label: 'Veteran status', identify: labels => labels.some(x => /protected veteran/i.test(x)) },
    { key: 'EEO_DISABILITY_RESPONSE', label: 'Disability', identify: labels => labels.some(x => /yes,?\s*i have a disability/i.test(x)) && labels.some(x => /no,?\s*i don.?t have a disability/i.test(x)) }
  ];

  // Report missing configuration before checking the remote page, so a CAPTCHA
  // cannot hide which applicant-provided inputs still need to be configured.
  for (const [envName, fieldLabel] of requiredProfile) {
    if (!get(envName)) result.missing.push(fieldLabel + ' (secret ' + envName + ' not configured)');
  }
  if (!get('RESUME_B64_PART1') || !get('RESUME_B64_PART2')) {
    result.missing.push('Resume/CV upload (RESUME_B64_PART1 and RESUME_B64_PART2 secrets are required)');
  }
  for (const groupSpec of eeoGroups) {
    if (!get(groupSpec.key)) {
      result.missing.push(groupSpec.label + ' (your answer secret ' + groupSpec.key + ' is not configured)');
    }
  }

  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.setDefaultTimeout(20000);
  let tempResumePath = null;

  try {
    const response = await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(1500);
    result.httpStatus = response?.status() ?? null;
    result.title = await page.title();
    result.finalUrl = page.url();
    const body = await page.locator('body').innerText().catch(() => '');

    if (response?.status() === 404 || /no longer accepting applications|job is no longer available|position has been filled/i.test(body)) {
      result.status = 'closed';
      result.notes.push('The employer page indicates that the application is unavailable or closed.');
      return result;
    }
    if (/thank you for applying|application has been received|successfully submitted|your application was submitted/i.test(body)) {
      result.status = 'already_submitted';
      result.result = 'The page appears to show an existing submission confirmation. No duplicate submission was made.';
      return result;
    }
    if (/verify you are human|checking your browser|captcha challenge/i.test(body) ||
        await page.locator('iframe[src*="hcaptcha"], iframe[src*="recaptcha"], .h-captcha, .g-recaptcha').count() > 0) {
      result.status = 'blocked_by_captcha';
      result.notes.push('A CAPTCHA or bot-check was detected. The agent stopped without attempting to bypass it.');
      if (result.missing.length) {
        result.notes.push('Applicant setup still required: ' + result.missing.join('; '));
      }
      return result;
    }

    for (const [envName, fieldLabel, selector] of requiredProfile) {
      const value = get(envName);
      if (!value) continue;
      const locator = page.locator(selector).first();
      if (await locator.count()) {
        await locator.fill(value);
        result.filled.push(fieldLabel);
      } else {
        result.missing.push(fieldLabel + ' (field not found on form)');
      }
    }

    for (const [envName, fieldLabel, selector] of optionalProfile) {
      const value = get(envName);
      if (!value) continue;
      const locator = page.locator(selector).first();
      if (await locator.count()) {
        await locator.fill(value);
        result.filled.push(fieldLabel);
      } else {
        result.notes.push('Optional field not found: ' + fieldLabel);
      }
    }

    const part1 = get('RESUME_B64_PART1');
    const part2 = get('RESUME_B64_PART2');
    if (part1 && part2) {
      const buffer = Buffer.from(part1 + part2, 'base64');
      if (buffer.subarray(0, 4).toString() !== '%PDF') {
        result.missing.push('Resume file (base64 secret data is not a valid PDF)');
      } else {
        tempResumePath = join(tmpdir(), 'arghya-das-dev-resume.pdf');
        await writeFile(tempResumePath, buffer);
        const fileInput = page.locator('input[type="file"][name="resume"]').first();
        if (await fileInput.count()) {
          await fileInput.setInputFiles(tempResumePath);
          result.filled.push('Resume/CV upload');
        } else {
          result.missing.push('Resume/CV upload (file input not found)');
        }
      }
    }

    const radios = await page.locator('input[type="radio"]').evaluateAll(elements => elements.map((el, index) => ({
      index,
      name: el.name,
      label: el.labels?.[0]?.innerText?.trim() || el.getAttribute('aria-label') || ''
    })));
    const names = [...new Set(radios.map(r => r.name).filter(Boolean))];
    const groups = names.map(name => ({
      name,
      items: radios.filter(r => r.name === name),
      labels: radios.filter(r => r.name === name).map(r => r.label.trim())
    }));

    for (const groupSpec of eeoGroups) {
      const group = groups.find(g => groupSpec.identify(g.labels));
      const choice = get(groupSpec.key);
      if (!group) {
        result.missing.push(groupSpec.label + ' (radio group could not be identified)');
        continue;
      }
      if (!choice) continue;
      const selected = group.items.find(item => norm(item.label) === norm(choice));
      if (!selected) {
        result.missing.push(groupSpec.label + ' (configured answer does not exactly match a form option)');
        continue;
      }
      await page.locator('input[type="radio"]').nth(selected.index).check();
      result.filled.push(groupSpec.label);
    }

    if (result.missing.length) {
      result.status = 'partial';
      result.notes.push('Some required data or your own EEO choices are not configured. The application was left unsubmitted.');
      return result;
    }

    const requiredTextFields = await page.locator('input[required]:not([type="radio"]):not([type="hidden"]), textarea[required], select[required]').evaluateAll(elements =>
      elements.filter(el => !String(el.value || '').trim()).map(el => el.labels?.[0]?.innerText?.trim() || el.name || el.id || el.tagName)
    );
    const uncheckedRequiredRadios = await page.locator('input[type="radio"][required]').evaluateAll(elements => {
      const names = [...new Set(elements.map(el => el.name))];
      return names.filter(name => !elements.some(el => el.name === name && el.checked));
    });
    if (requiredTextFields.length || uncheckedRequiredRadios.length) {
      result.status = 'partial';
      result.missing.push(...requiredTextFields.map(x => 'Required field empty: ' + x));
      result.missing.push(...uncheckedRequiredRadios.map(x => 'Required choice unanswered: ' + x));
      result.notes.push('The browser validation check found unanswered required fields; no submission was made.');
      return result;
    }

    if (!confirmSubmit) {
      result.status = 'filled';
      result.notes.push('All mapped fields were filled, but submission was disabled.');
      return result;
    }

    const submit = page.getByRole('button', { name: /submit application/i }).first();
    if (!await submit.count()) {
      result.status = 'partial';
      result.notes.push('No Submit Application button was found. The page was not submitted.');
      return result;
    }
    await submit.click();
    await page.waitForTimeout(4000);
    const afterText = await page.locator('body').innerText().catch(() => '');
    if (/verify you are human|checking your browser|captcha challenge/i.test(afterText) ||
        await page.locator('iframe[src*="hcaptcha"], iframe[src*="recaptcha"], .h-captcha, .g-recaptcha').count() > 0) {
      result.status = 'blocked_by_captcha';
      result.notes.push('A CAPTCHA appeared at submission. No bypass was attempted; submission is not confirmed.');
      return result;
    }
    if (/thank you for applying|application has been received|successfully submitted|your application was submitted/i.test(afterText)) {
      result.status = 'submitted';
      result.result = 'The page displayed an application confirmation after submission.';
    } else {
      result.status = 'unknown';
      result.notes.push('The submit action was attempted, but no clear confirmation was displayed. Check application history before any retry.');
    }
  } catch (error) {
    result.status = 'blocked';
    result.notes.push('Playwright error: ' + error.message);
  } finally {
    if (tempResumePath) await rm(tempResumePath, { force: true }).catch(() => {});
    await page.close();
  }
  return result;
}

const browser = await browserEngine.launch({ headless: true });
try {
  if (target === 'rainfocus' || target === 'both') report.applications.push(await applyRainFocus(browser));
  if (target === 'yoda' || target === 'both') report.applications.push(await checkYoda(browser));
} finally {
  await browser.close();
}

const allHandled = report.applications.length > 0 &&
  report.applications.every(a => a.status === 'submitted' || a.status === 'already_submitted');
report.status = allHandled
  ? (report.applications.some(a => a.status === 'submitted') ? 'submitted' : 'already_submitted')
  : 'action_required';
await saveReport();
const safeSummary = [
  '# Playwright application outcome',
  '',
  '- Overall status: **' + report.status + '**',
  '- Checked: ' + report.startedAt,
  '',
  '| Employer | Role | Result |',
  '|---|---|---|',
  ...report.applications.map(a =>
    '| ' + a.employer.replace(/\|/g, '/') + ' | ' + a.role.replace(/\|/g, '/') + ' | ' + a.status + ' |'
  ),
  '',
  ...report.applications.flatMap(a => [
    '### ' + a.employer,
    ...(a.missing || []).map(x => '- Missing: ' + x),
    ...(a.notes || []).map(x => '- Note: ' + x),
    ''
  ])
].join('\n');
if (process.env.GITHUB_STEP_SUMMARY) {
  await appendFile(process.env.GITHUB_STEP_SUMMARY, safeSummary + '\n', 'utf8');
}

console.log(JSON.stringify({
  status: report.status,
  applications: report.applications.map(a => ({
    employer: a.employer, role: a.role, status: a.status,
    filled: a.filled, missing: a.missing, notes: a.notes, result: a.result
  }))
}, null, 2));

// A green GitHub Actions run now means every selected employer was either
// successfully submitted or already had a confirmed prior submission.
if (!allHandled) process.exitCode = 1;
