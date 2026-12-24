const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  try {
    const context = await browser.newContext({ baseURL: 'http://localhost:3000', viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('/', { waitUntil: 'networkidle' });
    const install = page.getByRole('button', { name: 'Download and install ParasiteCheck' });
    assert(await install.isVisible());
    await install.click();
    await page.getByRole('dialog').waitFor();
    assert(await page.getByText('iPhone / iPad / Safari:', { exact: false }).isVisible());
    await page.getByRole('button', { name: 'Got it' }).click();
    const sw = await page.evaluate(async () => {
      if (!('serviceWorker' in navigator)) return false;
      const registration = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise(resolve => setTimeout(() => resolve(null), 10000)),
      ]);
      return Boolean(registration?.active);
    });
    assert(sw, 'service worker did not activate');
    const manifest = await (await context.request.get('/manifest.webmanifest')).json();
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.icons.length, 3);
    for (const icon of manifest.icons) {
      const response = await context.request.get(icon.src);
      assert.equal(response.status(), 200);
      assert((await response.body()).length > 100);
    }
    await page.locator('.checker-save-check input').uncheck();
    await page.locator('#check-url').fill('https://example.com');
    const scanResponse = page.waitForResponse(r => r.url().endsWith('/api/checker') && r.request().method() === 'POST', { timeout: 60000 });
    await page.getByRole('button', { name: 'Run check' }).click();
    const scan = await (await scanResponse).json();
    assert(scan.ok, scan.error);
    assert.equal(scan.data.live.status, 200);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/', { waitUntil: 'networkidle' });
    assert(await page.getByRole('button', { name: 'Download and install ParasiteCheck' }).isVisible());
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'mobile layout overflows');
    await page.screenshot({ path: 'artifacts/pwa-mobile.png', fullPage: true });
    assert.deepEqual(errors, []);
    console.log('PASS: manifest, icons, service worker, install instructions, mobile layout and live no-account scan.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
