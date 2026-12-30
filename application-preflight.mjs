import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const targets = [
  { employer: 'RainFocus', role: 'CloudOps Engineer (Remote)', url: 'https://jobs.lever.co/rainfocus/18437c65-1f98-4017-bb26-6daaff59f03d/apply' },
  { employer: 'Yoda Technologies', role: 'AWS/Azure Cloud Operations L2 Engineer', url: 'https://in.indeed.com/viewjob?jk=f15de8fbc1846e83' },
  { employer: 'Yoda Technologies official website', role: 'Careers / direct application route check', url: 'https://www.yoda-tech.com/' },
];
const browser = await chromium.launch({ headless: true });
const results = [];
try {
  for (const target of targets) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    page.setDefaultTimeout(15000);
    const result = { ...target, checkedAt: new Date().toISOString(), fields: [], links: [], buttons: [], errors: [] };
    try {
      const response = await page.goto(target.url, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForTimeout(1800);
      result.finalUrl = page.url();
      result.httpStatus = response?.status() ?? null;
      result.title = await page.title();
      result.text = (await page.locator('body').innerText().catch(() => '')).slice(0, 25000);
      result.captchaDetected = /captcha|verify you are human|security check|robot check/i.test(result.text);
      result.closedDetected = /no longer accepting applications|job is no longer available|position has been filled|job has expired/i.test(result.text);
      result.fields = await page.locator('input, textarea, select').evaluateAll(els => els.map((el, i) => ({
        index: i, tag: el.tagName.toLowerCase(), type: el.getAttribute('type'), name: el.getAttribute('name'), id: el.id || null,
        label: el.labels?.[0]?.innerText?.trim() || el.getAttribute('aria-label') || el.getAttribute('placeholder') || null,
        required: el.required || el.getAttribute('aria-required') === 'true', disabled: el.disabled,
        options: el.tagName.toLowerCase() === 'select' ? [...el.options].map(o => o.text.trim()).filter(Boolean) : undefined,
      })));
      result.radioDetails = await page.locator('input[type="radio"]').evaluateAll(els => els.map((el, i) => {
        const parents = [];
        let p = el.parentElement;
        for (let depth = 0; p && depth < 6; depth++, p = p.parentElement) {
          const txt = (p.innerText || '').trim().replace(/\\s+/g, ' ').slice(0, 500);
          parents.push({ tag: p.tagName.toLowerCase(), className: String(p.className || '').slice(0, 120), text: txt });
        }
        return { index: i, name: el.name, value: el.value, id: el.id, checked: el.checked,
          label: el.labels?.[0]?.innerText?.trim() || null, parents };
      }));
      result.links = await page.locator('a').evaluateAll(els => els.map(a => ({ text: (a.innerText || '').trim().slice(0,160), href: a.href })).filter(a => a.text || a.href).slice(0,100));
      result.buttons = await page.locator('button, [role="button"]').evaluateAll(els => els.map(b => ({ text: (b.innerText || '').trim().slice(0,160), disabled: !!b.disabled })).slice(0,80));
    } catch (error) { result.errors.push(String(error?.message || error)); }
    finally { results.push(result); await page.close(); }
  }
} finally { await browser.close(); }
await mkdir('application-preflight', { recursive: true });
await writeFile('application-preflight/report.json', JSON.stringify(results, null, 2));
const md = results.map(r => '# ' + r.employer + ' — ' + r.role + '\n\n' +
  '- URL: ' + (r.finalUrl || r.url) + '\n- HTTP: ' + (r.httpStatus ?? 'unknown') + '\n- Title: ' + (r.title || 'unknown') +
  '\n- CAPTCHA detected: ' + (r.captchaDetected ? 'yes' : 'no') + '\n- Closed wording detected: ' + (r.closedDetected ? 'yes' : 'no') +
  '\n- Visible form fields: ' + r.fields.length + '\n- Errors: ' + (r.errors.join('; ') || 'none') + '\n\n## Fields\n' +
  (r.fields.map(f => '- ' + (f.label || f.name || f.id || f.type || f.tag) + ' | ' + f.tag + '/' + (f.type || '') + ' | required=' + f.required +
    (f.options?.length ? ' | options=' + f.options.join(', ') : '')).join('\n') || '- None observed') + '\n\n## Visible text excerpt\n' + (r.text || '').slice(0,6000) + '\n').join('\n---\n\n');
await writeFile('application-preflight/report.md', md);
console.log(JSON.stringify(results.map(r => ({ employer:r.employer, role:r.role, finalUrl:r.finalUrl, httpStatus:r.httpStatus, title:r.title, fieldCount:r.fields.length, captchaDetected:r.captchaDetected, closedDetected:r.closedDetected, errors:r.errors })), null, 2));
