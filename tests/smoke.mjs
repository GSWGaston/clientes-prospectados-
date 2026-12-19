// Smoke test: node tests/smoke.mjs (needs playwright; serves the folder on :8765)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import assert from 'node:assert';
import { writeFileSync } from 'node:fs';

const server = spawn('python3', ['-m', 'http.server', '8765'], { cwd: new URL('..', import.meta.url).pathname, stdio: 'ignore' });
await new Promise(r => setTimeout(r, 800));
const png = '/tmp/smoke.png';
writeFileSync(png, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.on('dialog', d => d.accept());
  page.on('pageerror', e => { throw e; });
  await page.goto('http://localhost:8765/');
  await page.click('#newBtn');
  await page.fill('[name=name]', 'Padaria <b>Sol</b>');
  await page.fill('[name=location]', 'Rua A, 10');
  await page.fill('[name=category]', 'Padaria');
  await page.check('[name=hasSite]');
  await page.fill('[name=siteUrl]', 'padariasol.com.br');
  await page.setInputFiles('#mainInput', png);
  await page.click('#addTopic');
  await page.fill('#topics input[data-k=title]', 'Lento no celular');
  await page.fill('#topics textarea', 'Imagens pesadas');
  await page.setInputFiles('#topics [data-add-img]', [png, png]);
  // paste an image while focused in the topic textarea
  await page.evaluate(async () => {
    const dt = new DataTransfer();
    dt.items.add(new File([await (await fetch('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==')).blob()], 'p.png', { type: 'image/png' }));
    document.querySelector('#topics textarea').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true }));
  });
  await page.click('#form button.primary');
  await page.waitForSelector('#formDlg', { state: 'hidden' });
  await page.reload();
  await page.waitForSelector('.card');
  const card = page.locator('.card');
  assert.equal(await card.count(), 1);
  assert.match(await card.innerText(), /Padaria <b>Sol<\/b>/); // escaped, not rendered as HTML
  assert.match(await card.innerText(), /Tem site/);
  assert.match(await card.innerText(), /^PADARIA$/m);
  await card.click();
  assert.equal(await page.locator('#viewDlg .topic img').count(), 3);
  assert.equal(await page.locator('#viewDlg a[href="https://padariasol.com.br"]').count(), 1);
  // export -> delete -> import round trip
  await page.click('#viewDlg [data-close]');
  await page.click('.menu summary');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#exportBtn')]);
  const file = await dl.path();
  await page.click('.card');
  await page.click('#viewDlg [data-del]');
  await page.waitForSelector('.card', { state: 'detached' });
  await page.setInputFiles('#importInput', file);
  await page.waitForSelector('.card');
  await page.click('.card');
  assert.equal(await page.locator('#viewDlg .topic img').count(), 3);
  console.log('smoke ok');
} finally {
  await browser.close();
  server.kill();
}
