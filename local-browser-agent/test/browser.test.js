import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

test('launches Chromium and performs a basic browser interaction', async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent('<title>Local agent smoke test</title><button>Continue</button><p id="state">Waiting</p>');
    await page.getByRole('button', { name: 'Continue' }).click();
    assert.equal(await page.title(), 'Local agent smoke test');
    assert.equal(await page.getByText('Waiting').count(), 1);
    assert.equal(await page.getByRole('button', { name: 'Continue' }).count(), 1);
  } finally {
    await browser.close();
  }
});