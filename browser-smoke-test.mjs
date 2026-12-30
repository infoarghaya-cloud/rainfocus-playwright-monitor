import { chromium, firefox, webkit } from 'playwright';

const engines = { chromium, firefox, webkit };

for (const [name, engine] of Object.entries(engines)) {
  const browser = await engine.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent('<!doctype html><title>Playwright browser smoke test</title><main>ready</main>');
    const title = await page.title();
    const body = await page.locator('main').innerText();
    if (title !== 'Playwright browser smoke test' || body !== 'ready') {
      throw new Error(name + ' failed its page-rendering check');
    }
    console.log(name + ': PASS');
    await page.close();
  } finally {
    await browser.close();
  }
}
