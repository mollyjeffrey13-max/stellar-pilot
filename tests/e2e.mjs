// UI run against a simulated wallet and simulated Horizon. It does not touch Stellar.
// Usage: npx vite build --mode e2e && npx vite preview --mode e2e --port 4180, then node tests/e2e.mjs
import { chromium } from 'playwright';
import { Keypair, TransactionBuilder } from '@stellar/stellar-sdk';

const me = Keypair.fromRawEd25519Seed(new Uint8Array(32).fill(7)).publicKey();
const you = Keypair.random().publicKey();
let submitted = 0; const errors = []; const shots = process.env.SHOTS;
const account = (id) => ({ id, account_id: id, sequence: '100', subentry_count: 0, balances: [{ asset_type: 'native', balance: '100.0000000' }], signers: [], thresholds: {}, flags: {}, data: {}, data_attr: {}, _links: {} });
const b = await chromium.launch(); const page = await b.newPage({ viewport: { width: 1280, height: 900 } });
page.on('pageerror', (e) => errors.push(e.message));
await page.route('https://horizon-testnet.stellar.org/**', async (route) => {
  const u = new URL(route.request().url()); const parts = u.pathname.split('/').filter(Boolean);
  const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
  if (parts[0] === 'fee_stats') return json({ fee_charged: { p90: '100' } });
  if (parts[0] === 'accounts' && parts[2] === 'payments') return json({ _links: { self: { href: u.href }, next: { href: u.href }, prev: { href: u.href } }, _embedded: { records: [] } });
  if (parts[0] === 'accounts') return json(account(parts[1]));
  if (parts[0] === 'transactions' && route.request().method() === 'POST') {
    submitted++;
    const xdr = new URLSearchParams(route.request().postData()).get('tx');
    const tx = TransactionBuilder.fromXDR(xdr, 'Test SDF Network ; September 2015');
    return json({ successful: true, hash: Buffer.from(tx.hash()).toString('hex'), _links: { transaction: { href: '' } } });
  }
  return json({ status: 404 }, 404);
});
const check = (ok, name) => { console.log(ok ? 'PASS' : 'FAIL', name); if (!ok) process.exitCode = 1; };
const shot = async (n) => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); };
await page.goto('http://localhost:4180'); await page.waitForTimeout(900); await shot('landing');
await page.getByRole('button', { name: 'Connect Wallet' }).first().click();
await page.getByText('100.0000000').waitFor(); check(true, 'connect and balance');
const say = async (t) => { await page.locator('#command').fill(t); await page.getByRole('button', { name: 'Send message' }).click(); };
await say('Send 10 USDC'); await page.getByText('Who should receive it?', { exact: false }).waitFor(); check(true, 'asks for recipient');
await say('cancel');
await say(`Send 10 XLM to ${you}`); await page.getByRole('dialog').waitFor(); await page.waitForTimeout(500); await shot('confirm');
check(submitted === 0, 'nothing submitted before approval');
await page.getByRole('button', { name: 'CANCEL PAYMENT' }).click(); check(submitted === 0, 'cancel sends nothing');
await say(`Send 10 XLM to ${you}`);
await page.getByRole('button', { name: 'APPROVE & SIGN' }).dblclick();
await page.getByText('Confirmed on the ledger').waitFor(); check(submitted === 1, 'double click submits once');
await page.getByRole('button', { name: 'Close' }).click(); await shot('dashboard');
await page.setViewportSize({ width: 375, height: 760 }); await page.waitForTimeout(500);
const over = await page.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1).map((e) => e.tagName + '.' + e.className).slice(0, 6));
check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'no horizontal scroll on mobile ' + over.join(' | '));
await shot('mobile');
check(errors.length === 0, 'no page errors ' + errors.join('; '));
await b.close();
