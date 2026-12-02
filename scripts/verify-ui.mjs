import { chromium } from 'playwright-core';

const base = process.env.APP_URL || 'http://127.0.0.1:4173/tsmc-dl-trainer/';
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/local/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const errors = [];
page.on('dialog', (dialog) => dialog.accept());
page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
});

async function overflow() {
  return page.evaluate(() => {
    const offenders = [];
    for (const el of document.querySelectorAll('body *')) {
      const rect = el.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) continue;
      if (rect.right > window.innerWidth + 1 || rect.left < -1) {
        offenders.push(`${el.tagName}.${String(el.className).slice(0, 60)}`);
      }
      if (offenders.length >= 8) break;
    }
    return {
      scrollGap: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      offenders,
    };
  });
}

async function assertFit(name) {
  const result = await overflow();
  if (result.scrollGap > 1 || result.offenders.length) {
    throw new Error(`${name} overflow scroll=${result.scrollGap} offenders=${result.offenders.join(' | ')}`);
  }
}

const tabs = [
  ['tab-home', '今日特訓'],
  ['tab-calendar', '30天日曆'],
  ['tab-practice', '模擬與專練'],
  ['tab-interview', '面試教練'],
  ['tab-dashboard', '儀表板'],
];

await page.goto(base, { waitUntil: 'networkidle' });
await page.waitForSelector('[data-testid="tab-home"]');
if (!(await page.locator('text=本系統為個人應徵練習與學習追蹤工具').count())) throw new Error('missing disclaimer');
await assertFit('home');

for (const [testId, label] of tabs) {
  await page.locator(`[data-testid="${testId}"]`).click();
  await page.waitForTimeout(200);
  const text = await page.locator(`[data-testid="${testId}"]`).innerText();
  if (!text.includes(label)) throw new Error(`tab ${testId} missing ${label}`);
  if (!(await page.locator('text=本系統為個人應徵練習與學習追蹤工具').count())) throw new Error(`disclaimer missing on ${label}`);
  await assertFit(label);
}

await page.locator('[data-testid="theme-toggle"]').click();
if ((await page.evaluate(() => document.documentElement.dataset.theme)) !== 'light') throw new Error('light theme did not apply');
await page.reload({ waitUntil: 'networkidle' });
if ((await page.evaluate(() => document.documentElement.dataset.theme)) !== 'light') throw new Error('theme did not persist');
await page.locator('[data-testid="theme-toggle"]').click();

await page.locator('[data-testid="tab-home"]').click();
await page.locator('[data-testid="start-daily"]').click();
await page.waitForSelector('[data-testid="question-card"]');
if (!(await page.locator('[data-testid="source-badge"]').count())) throw new Error('question missing source badge');
await assertFit('session');
await page.locator('[data-testid="option"]').first().click();
await page.waitForSelector('[data-testid="explanation"]');

await page.locator('text=離開').click();
await page.locator('[data-testid="tab-practice"]').click();
await page.locator('[data-testid="mode-free"]').click();
await page.getByRole('button', { name: '英文', exact: true }).click();
await page.locator('[data-testid="subtype-chart_reading"]').click();
await page.locator('[data-testid="start-free"]').click();
await page.waitForSelector('[data-testid="chart"]');
if (!(await page.locator('[data-testid="question-card"] svg, [data-testid="question-card"] table').count())) {
  throw new Error('chart question did not render a figure');
}
await assertFit('chart');

await page.locator('text=離開').click();
await page.locator('[data-testid="tab-dashboard"]').click();
const before = await page.evaluate(() => localStorage.getItem('tsmc-dl-trainer-v1'));
await page.locator('[data-testid="share-button"]').click();
await page.waitForSelector('[data-testid="share-link"]');
const shareUrl = await page.locator('[data-testid="share-link"]').inputValue();
if (!shareUrl.includes('?share=1')) throw new Error(`unexpected share url ${shareUrl.slice(0, 80)}`);
await page.goto(shareUrl, { waitUntil: 'networkidle' });
await page.waitForSelector('text=宛慈學習進度檢視報告');
if (!(await page.locator('text=非官方錄取機率').count())) throw new Error('readiness disclaimer missing on share view');
const after = await page.evaluate(() => localStorage.getItem('tsmc-dl-trainer-v1'));
if (after !== before) throw new Error('share view modified localStorage');
await assertFit('share');

const noisy = errors.filter((line) => !/favicon|Download the React DevTools/i.test(line));
if (noisy.length) throw new Error(noisy.join('\n'));
console.log('UI verification passed at 390x844');
await browser.close();
