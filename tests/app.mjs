// The built app in a real browser, over the real database rules. Run "npm run build" first.
// Each test has its own database. tests/app.sh runs them side by side; node tests/app.mjs "some words" runs one.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { launch } from './browser.mjs';
import { api, site } from './server.mjs';
import { demo } from './demo.mjs';

const browser = await launch(), tests = [], test = (name, run) => tests.push({ name, run }), opened = [];
const DESK = { viewport: { width: 1366, height: 768 } }, PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
let port = Number(process.env.TEST_PORT || 4100);
async function open(name, view = DESK, { empty = false, sw = 'block', login = true, all = false } = {}) {
  const n = port; port += 2; await demo(name, empty);
  const a = await api(name, n), w = await site(n + 1, n), c = await browser.newContext({ ...view, serviceWorkers: sw, acceptDownloads: true }), p = opened[opened.push(await c.newPage()) - 1], errors = [], base = `http://localhost:${n + 1}`;
  if (all) await p.addInitScript(() => sessionStorage.getItem('scope') ?? sessionStorage.setItem('scope', 'all'));
  p.setDefaultTimeout(8000); p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text())) errors.push(m.text()); });
  const enter = async (email = 'hayat@example.com', password = 'sample-only-1', page = p) => { await page.fill('[type=email]', email); await page.fill('input[autocomplete=current-password]', password); await page.click('button:text-is("Sign in")'); };
  await p.goto(base); if (login) { await enter(); await p.waitForSelector(empty === 'raw' ? 'form' : '#main'); }
  const H = (await a.db.q(`select id from auth.users where email = 'hayat@example.com'`))[0].id, S = (await a.db.q(`select id from auth.users where email = 'sumon@example.com'`))[0].id;
  const t = { p, c, a, w, base, errors, enter, H, S, snap: () => a.db.read(H, 'snapshot'), toast: (x) => p.waitForSelector(`[aria-live=polite] >> text=${x}`), btn: (x, root = p) => root.getByRole('button', { name: x, exact: true }), dlg: p.getByRole('dialog'),
    pick: (x) => p.getByRole('dialog').locator('label', { has: p.getByRole('radio', { name: x }) }).first().click(), amount: (v) => p.getByRole('dialog').getByLabel('Amount', { exact: true }).fill(v),
    close: async () => { assert.deepEqual(errors, []); assert.deepEqual(await a.db.read(H, 'check'), []); await c.close(); w.close(); await a.close(); } };
  return t;
}
const cash = (s, b, acc) => s.balances.filter((x) => x[0] === b && x[1] === acc).reduce((t, x) => t + x[2], 0);

  test('sign in, access and sign out', async () => {
    const t = await open('a_login', DESK, { login: false }), { p } = t;
    await t.enter('hayat@example.com', 'wrong-password'); await p.waitForSelector('text=The email or password is wrong.');
    const X = await t.a.db.user('x@example.com'); await t.a.db.q(`update auth.users set password = 'sample-only-1' where id = $1`, [X]);
    await t.enter('x@example.com'); await p.waitForSelector('text=No access'); await p.click('text=Sign in with another login');
    await t.enter(); await p.waitForSelector('#main'); assert.ok(await p.evaluate(() => new Promise((ok) => { const r = indexedDB.open('books'); r.onsuccess = () => { const g = r.result.transaction('kv').objectStore('kv').get('snapshot'); g.onsuccess = () => ok(!!g.result); }; })));
    await p.goto(t.base + '/settings?tab=people'); await p.click('button:has-text("Sign out")'); await t.btn('Sign out', p.getByRole('alertdialog')).click(); await p.waitForSelector('[type=email]');
    assert.equal(await p.evaluate(() => new Promise((ok) => { const r = indexedDB.open('books'); r.onsuccess = () => { const g = r.result.transaction('kv').objectStore('kv').count(); g.onsuccess = () => ok(g.result); }; })), 0);
    await t.close();
  });

  test('expense on a phone: checks, receipt, exact amount, void', async () => {
    const t = await open('a_expense', PHONE), { p } = t, before = await t.snap();
    await t.btn('Expense', p.locator('main')).click(); await t.dlg.waitFor(); await t.btn('Save', t.dlg).click(); await p.waitForSelector('text=Enter an amount'); await p.waitForSelector('text=Choose what it was for'); assert.ok(await t.dlg.getByRole('radio', { name: 'FIDDIN head office' }).isChecked());
    await t.amount('1234567.5'); assert.equal(await t.dlg.getByLabel('Amount', { exact: true }).inputValue(), '12,34,567.5');
    await t.amount('1250.55'); await t.pick('Marketing'); await t.pick('Facebook'); await t.pick('Amar Ghor'); await t.pick('bKash');
    await p.click('text=Add a note'); await p.getByLabel('Note').fill('Boost আমার ঘর');
    // A photo as big as a phone camera's: it must come out small, and still be a picture.
    const big = Buffer.from(await p.evaluate(async () => { const c = document.createElement('canvas'); c.width = 3000; c.height = 4000; const g = c.getContext('2d'); for (let i = 0; i < 60000; i++) { g.fillStyle = `hsl(${(i * 47) % 360} 60% ${30 + (i % 50)}%)`; g.fillRect((i * 911) % 3000, (i * 577) % 4000, 40, 26); } const b = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.95)); const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); }), 'base64');
    assert.ok(big.length > 1e6); assert.ok(await t.dlg.getByText('Take photo').isVisible()); assert.equal(await t.dlg.locator('input[capture=environment]').count(), 1);
    await t.dlg.locator('input[type=file]').last().setInputFiles({ name: 'bill.jpg', mimeType: 'image/jpeg', buffer: big }); await p.waitForSelector('text=made smaller from'); assert.ok(await t.dlg.getByAltText('The receipt you added').evaluate((e) => e.decode().then(() => e.naturalWidth > 700)));
    await p.screenshot({ path: '/tmp/shots/form-phone.png' });
    await t.btn('Save', t.dlg).click(); await t.toast('Expense: saved');
    const s = await t.snap(); assert.equal(cash(s, 2, 1020), cash(before, 2, 1020) - 125055); assert.equal(t.a.files.size, 1); assert.match(s.recent[0].receipt, /\.webp$/); assert.ok([...t.a.files.values()][0].length <= 200 * 1024);
    await p.click('[aria-label=Main] >> text=Records'); await p.click('text=Boost আমার ঘর'); await p.waitForSelector('text=How it was booked'); await p.waitForSelector('text=Added by HAYAT');
    await p.click('text=Void this entry'); await p.click('button:text-is("Void it")'); await t.toast('Entry voided'); assert.equal(cash(await t.snap(), 2, 1020), cash(before, 2, 1020));
    await t.close();
  });

  test('sale, part paid, due collected, goods returned, printed invoice', async () => {
    const t = await open('a_sale'), { p } = t;
    await p.keyboard.press('n'); await t.btn('New sale', t.dlg).click(); await t.pick('Amar Ghor'); await t.dlg.getByLabel('Item 1', { exact: true }).selectOption({ label: await t.dlg.getByLabel('Item 1', { exact: true }).locator('option', { hasText: 'Glass spice' }).innerText() });
    await t.dlg.getByLabel('How many (pcs)').fill('3'); await p.waitForSelector('text=3 pcs at'); await t.dlg.getByLabel('Discount').fill('50'); await t.dlg.getByLabel('Paid now').fill('2000'); await p.waitForSelector('text=will stay due');
    await t.dlg.getByRole('button', { name: /Save sale/ }).click(); await p.waitForSelector('text=Not fully paid, so enter the customer');
    await t.dlg.getByRole('combobox', { name: 'Customer' }).fill('Rahim'); await p.click('[role=option]:has-text("Rahim Store")'); await p.screenshot({ path: '/tmp/shots/sale-desk.png' });
    await t.dlg.getByRole('button', { name: /Save sale/ }).click(); await p.waitForURL(/invoice\?id=/); await p.waitForSelector('article >> text=৳2,500');
    await p.click('main >> text=Got paid'); await p.click('text=All of it'); await t.btn('Save', t.dlg).click(); await t.toast('Customer paid a due'); await p.waitForFunction(() => [...document.querySelectorAll('article div')].some((d) => d.textContent === 'Due৳0'));
    await p.click('text=Goods returned'); await t.dlg.getByLabel(/came back/).fill('1'); await p.waitForSelector('text=Paid back by'); await t.dlg.getByRole('button', { name: 'Save return' }).click(); await t.toast('Return saved, ৳833.33 paid back');
    await p.waitForSelector('text=1 returned'); await p.emulateMedia({ media: 'print' }); assert.ok(!(await p.locator('aside').isVisible())); assert.ok(await p.locator('article').isVisible()); await p.emulateMedia({ media: 'screen' });
    await p.goBack(); await p.waitForURL((u) => u.pathname === '/'); await t.close();
  });

  test('every other form saves', async () => {
    const t = await open('a_forms', DESK, { all: true }), { p } = t, F = t.dlg, go = async (name) => { await p.keyboard.press('n'); await F.getByRole('combobox').fill(name); await p.keyboard.press('Enter'); await F.getByRole('heading', { name }).waitFor(); }, ok = async (msg) => { await F.locator('button[type=submit]').click(); await t.toast(msg); await F.waitFor({ state: 'detached' }); };
    await go('Income'); await t.amount('500'); await t.pick('Service income'); await t.pick('Sourcing Hub'); await ok('Income: saved');
    await go('Owner added money'); await t.amount('1000'); await t.pick('SUMON'); await t.pick('Amar Ghor'); await ok('Owner added');
    await go('Owner took money'); await t.amount('99999999'); await t.pick('HAYAT'); await t.pick('Amar Ghor'); await p.waitForSelector('text=in the books'); await t.amount('100'); await ok('Owner took');
    await go('Send money to a business'); await t.amount('200'); await F.locator('[data-field=to_business_id] label').nth(1).click(); await ok('Send money to a business');
    await go('Pay salary'); await F.locator('[data-field=employee_id] label', { hasText: 'Imran' }).click(); assert.equal(await F.getByLabel('Salary', { exact: true }).inputValue(), '14,000'); await F.getByLabel('Cut from advance').fill('1000'); await ok('Pay salary');
    await go('Buy equipment'); await F.getByLabel('Cost').fill('7000'); await F.getByLabel('What it is').fill('Printer'); await t.pick('Amar Ghor'); await t.pick('Pay later'); await F.locator('button[type=submit]').click(); await p.waitForSelector('text=Enter who you will pay'); await F.getByRole('combobox', { name: 'Seller' }).fill('Tech Land'); await ok('Buy equipment');
    await go('Pay a supplier'); await F.locator('[data-field=pick] label', { hasText: 'Tech Land' }).click(); await p.click('text=All of it'); await ok('Pay a supplier');
    await go('Loan received'); await t.amount('5000'); await F.getByRole('combobox', { name: 'From whom' }).fill('Uncle'); await F.getByLabel('Extra to pay each month').fill('2'); await t.pick('Amar Ghor'); await ok('Loan received');
    await go('Repay a loan'); await F.getByLabel('Loan paid back').fill('100'); await F.getByLabel('Extra charge').fill('10'); await ok('Repay a loan');
    await go('Money back from an investment'); await F.getByLabel('Profit received').fill('70'); await ok('Money back');
    await go('Opening balance'); await t.pick('A customer owes us'); await t.amount('900'); await F.getByRole('combobox', { name: 'Name' }).fill('Old Friend'); await t.pick('Single Products'); await ok('Opening balance');
    await go('Buy products'); await t.pick('Single Products'); await F.getByLabel('How many').fill('2'); await F.getByLabel('Cost each').fill('333.33'); await F.getByLabel(/Transport/).fill('0.01'); await ok('Purchase saved');
    const s = await t.snap(); assert.equal(s.recent[0].amount, 66667);
    const at = async (path, button) => { await p.click(`aside >> a[href="${path}"]`); await p.locator('main').getByRole('button', { name: button }).first().click(); await F.waitFor(); };
    await at('/products', 'Add product'); await F.getByLabel('Product name').fill('Mug'); await t.pick('Amar Ghor'); await F.getByLabel('Sale price').fill('150'); await F.locator('button[type=submit]').click(); await t.toast('Product saved'); await F.getByRole('heading', { name: 'Mug' }).waitFor(); await p.keyboard.press('Escape'); await F.waitFor({ state: 'detached' }); await at('/products', 'Correct the stock count'); await F.getByLabel('Product').selectOption({ label: 'Mug, 0 pcs now' }); await F.getByLabel('Quantity').fill('4'); await F.getByLabel('Cost each').fill('80'); await ok('Stock updated');
    await p.click('main >> text=Mug'); await t.btn('Sell', F).click(); await F.getByRole('heading', { name: 'New sale' }).waitFor(); await t.btn('Back', F).click(); await t.btn('Edit', F).click(); await F.getByLabel('Unit').fill('box'); await F.locator('button[type=submit]').click(); await p.waitForSelector('text=box in stock'); await p.keyboard.press('Escape');
    await at('/businesses', 'Add business'); await F.getByLabel('Business name').fill('Tea Room'); await F.getByLabel('Short code').fill('AG'); await F.locator('button[type=submit]').click(); await t.toast('Short code AG is already used'); await F.getByLabel('Short code').fill('TR'); await ok('Business added'); await p.waitForSelector('main >> text=Tea Room');
    await at('/staff', 'Add staff member'); await F.getByLabel('Name').fill('Rafi'); await t.pick('Amar Ghor'); await ok('Staff member saved'); await p.click('aside >> a[href="/equipment"]'); await p.click('main >> text=Printer'); await p.click('text=Sold or thrown away'); await ok('Saved'); await p.waitForSelector('main >> text=Gone');
    await at('/owners', 'Change the owners of FIDDIN head office'); await F.getByLabel('Share of HAYAT in percent').fill('60'); await F.locator('button[type=submit]').click(); await p.waitForSelector('text=They must add up to 100'); await F.getByLabel('Share of SUMON in percent').fill('40'); await ok('Owners saved'); await p.waitForSelector('main >> text=HAYAT 60%');
    await at('/contacts', 'Add'); await F.getByLabel('Name').fill('আমিন স্টোর'); await F.getByLabel('Phone').fill('01712-345678'); await ok('Contact saved'); await p.click('main >> text=Old Friend'); await p.waitForSelector('text=Owes you'); await p.keyboard.press('Escape');
    await p.goto(t.base + '/settings?tab=accounts'); await p.locator('main').getByRole('button', { name: 'Add' }).click(); await F.getByLabel('Name').fill('Tea and snacks'); await ok('Added'); await p.waitForSelector('main >> text=Tea and snacks');
    await p.click('text=Books and backup'); await p.click('text=Check now'); await p.waitForSelector('text=Everything adds up.'); const [d] = await Promise.all([p.waitForEvent('download'), p.click('text=Download backup')]); const file = JSON.parse(readFileSync(await d.path(), 'utf8')); assert.ok(file.tables.lines.length > 200); await t.toast('Backup downloaded');
    await p.click('text=Activity'); await p.waitForSelector('main >> text=Contact আমিন স্টোর added'); await p.click('aside >> text=Reports'); await p.waitForSelector('text=Owed and owned together'); await t.close();
  });

  test('buying from the expense form, a new product in it, and a receipt', async () => {
    const t = await open('a_buy', PHONE, { empty: true }), { p } = t, F = t.dlg;
    await t.btn('Expense', p.locator('main')).click(); await t.btn('Buy products', F).click(); await F.getByRole('heading', { name: 'Buy products' }).waitFor(); await t.pick('Sourcing Hub');
    await F.getByLabel('Name of the new product').fill('Clay mug'); await F.locator('button[type=submit]').click(); await p.waitForSelector('text=Enter how many you bought');
    await F.getByLabel('How many').fill('40'); await F.getByLabel('Cost each').fill('85.50'); await F.getByLabel('You sell it for').fill('150'); await p.waitForSelector('text=40 pcs at ৳85.50'); await p.screenshot({ path: '/tmp/shots/buy-phone.png' });
    await F.locator('input[type=file]').last().setInputFiles({ name: 'bill.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 sample') }); await p.waitForSelector('text=bill.pdf');
    await F.locator('button[type=submit]').click(); await t.toast('Purchase saved'); await F.waitFor({ state: 'detached' });
    const s = await t.snap(), g = s.products[0]; assert.deepEqual([g.name, g.qty, g.cost, g.sale_price, g.business_id], ['Clay mug', 40, 8550, 15000, 3]); assert.match(s.recent[0].receipt, /\.pdf$/); assert.equal(cash(s, 3, 1000), -342000);
    await t.btn('Records', p.locator('[aria-label=Main]')).or(p.locator('[aria-label=Main] >> text=Records')).first().click(); await p.click('main >> text=Products bought'); await p.waitForSelector('text=40 pcs, ৳85.50 each'); await t.close();
  });

  test('subscription income: users and price, last month is remembered', async () => {
    const t = await open('a_subs', PHONE, { all: true }), { p } = t, F = t.dlg, before = await t.snap();
    await t.btn('Subscription', p.locator('main')).click(); await F.getByRole('heading', { name: 'Subscription income' }).waitFor(); await p.waitForSelector('text=already has 51 users');
    await F.getByLabel('For which month').fill(before.months.length ? before.today.slice(0, 7) : ''); assert.equal(await F.getByLabel('Each user pays').first().inputValue(), '300');
    await F.locator('button[type=submit]').click(); await p.waitForSelector('text=Enter how many users paid'); await F.getByLabel('How many users').first().fill('5'); await t.pick('bKash'); await p.waitForSelector('text=5 users at ৳300'); await p.screenshot({ path: '/tmp/shots/subs-form-phone.png' });
    await F.locator('button[type=submit]').click(); await t.toast('Subscription income: saved'); await F.waitFor({ state: 'detached' });
    const s = await t.snap(); assert.equal(cash(s, 2, 1020) - cash(before, 2, 1020), 150000); assert.equal(s.subscriptions.filter((x) => x.month === s.today.slice(0, 7)).reduce((a, x) => a + x.users, 0), 56);
    await p.click('[aria-label=Main] >> text=More'); await p.click('main >> text=Subscriptions'); await p.waitForSelector('main >> text=56'); await p.screenshot({ path: '/tmp/shots/subs-phone.png', fullPage: true });
    await p.click('main >> text=Every month'); await p.locator('main li button').first().click(); await p.waitForURL(/account=4050/); await p.locator('main ul > li button').first().click(); await p.waitForSelector('text=5 users at ৳300'); await t.close();
  });

  test('head office: comes first, sends money, and a business opens on its own', async () => {
    const t = await open('a_head', PHONE), { p } = t, F = t.dlg, before = await t.snap(), sw = p.locator('header [aria-haspopup=menu]');
    assert.match(await sw.innerText(), /FIDDIN head office/); await p.waitForSelector('main >> text=Your businesses'); await sw.click(); assert.deepEqual((await p.getByRole('menuitemradio').allInnerTexts()).map((x) => x.split('\n').find((l) => /[a-z]{3}/.test(l))), ['All businesses', 'FIDDIN head office', 'Amar Ghor', 'Sourcing Hub', 'Single Products']); await p.keyboard.press('Escape');
    await p.getByRole('button', { name: 'Send money to Single Products' }).click(); await F.getByRole('heading', { name: 'Send money to a business' }).waitFor(); assert.ok(await F.locator('[data-field=to_business_id]').getByRole('radio', { name: 'Single Products' }).isChecked());
    await t.amount('2500'); await t.btn('Save', F).click(); await t.toast('Send money to a business: saved'); const s = await t.snap(); assert.equal(cash(s, 1, 1000), cash(before, 1, 1000) - 250000); assert.equal(cash(s, 4, 1000), cash(before, 4, 1000) + 250000);
    await sw.click(); await p.click('[role=menuitemradio]:has-text("Single Products")'); await p.waitForSelector('main >> text=Get money'); assert.equal(await p.locator('main >> text=Your businesses').count(), 0);
    await t.btn('Expense', p.locator('main')).click(); assert.equal(await F.locator('[data-field=business_id] label').count(), 1); await p.keyboard.press('Escape'); await F.waitFor({ state: 'detached' });
    await p.click('[aria-label=Main] >> text=More'); await p.click('main >> text=Settings'); await p.waitForSelector('main >> text=Owners, shares and their salary'); assert.equal(await p.locator('main >> text=Subscriptions').count(), 0);
    await p.reload(); await p.waitForSelector('#main'); assert.match(await sw.innerText(), /Single Products/); await t.close();
  });

  test('a month is shared: percentages, salaries, head office part, and a loan plan', async () => {
    const t = await open('a_share', PHONE), { p } = t, F = t.dlg, go = async (x) => { await p.goto(t.base + '/' + x); await p.waitForSelector('#main'); }, pick = async (n) => { await p.locator('header [aria-haspopup=menu]').click(); await p.click(`[role=menuitemradio]:has-text("${n}")`); };
    await pick('Single Products'); await go('owners'); await p.click('text=Change owners or shares'); await p.click('text=Add owner or investor'); await F.getByLabel('Owner name').fill('Nabil'); await F.getByLabel('Share of Nabil in percent').fill('130'); await p.waitForSelector('text=?%'); await F.getByLabel('Share of Nabil in percent').fill('25'); await F.getByLabel('Salary of Nabil in percent').fill('10'); await p.waitForSelector('[role=dialog] >> text=75%'); await t.btn('Save owners', F).click(); await t.toast('Owners saved'); await p.waitForSelector('main >> text=25% share');
    await go('profit'); await p.getByRole('button', { name: 'Month before' }).click(); await p.locator('main').getByRole('button', { name: /^Share / }).click(); await F.getByLabel('Amount for Nabil').first().waitFor(); const before = await t.snap(), month = await F.getByRole('heading').innerText();
    const read = async (l) => Number((await l.inputValue()).replace(/,/g, '')) * 100, salary = Math.round(await read(F.getByLabel('Amount for Nabil').first())), profit = Math.round(await read(F.getByLabel('Amount for Nabil').last())), head = Math.round(await read(F.getByLabel('Amount for FIDDIN head office')));
    const m = before.today.slice(0, 5) + String(Number(before.today.slice(5, 7)) - 1).padStart(2, '0'), net = before.profits.find((x) => x[0] === m && x[1] === 4)[2]; assert.equal(salary, Math.round(net / 10)); assert.equal(salary + profit + head, net); assert.ok(Math.abs(profit - (net - salary) / 4) <= 1); assert.match(month, /^Share /);
    await p.screenshot({ path: '/tmp/shots/share-phone.png' }); await F.locator('button[type=submit]').click(); await t.toast('Profit shared'); await p.waitForSelector('main >> text=All of it is paid out.'); const s = await t.snap(), all = (x, b) => x.balances.filter((y) => y[0] === b && y[1] < 1100).reduce((a, y) => a + y[2], 0);
    assert.equal(all(s, 4), all(before, 4) - net); assert.equal(all(s, 1), all(before, 1) + head); await go('salary'); await p.waitForSelector('main >> text=Nabil');
    await pick('Amar Ghor'); await p.getByRole('button', { name: 'Pay Tania' }).click(); assert.equal(await F.getByLabel('Salary', { exact: true }).inputValue(), '12,000'); await F.locator('button[type=submit]').click(); await t.toast('Pay salary: saved'); await p.waitForFunction(() => !document.querySelector('[aria-label="Pay Tania"]'));
    await pick('Sourcing Hub'); await go('loans'); await p.waitForSelector('main >> text=৳6,500 to pay for'); await p.getByRole('button', { name: 'Repay City Bank' }).click(); assert.deepEqual([await F.getByLabel('Loan paid back').inputValue(), await F.getByLabel('Extra charge').inputValue()], ['5,000', '1,500']); await F.locator('button[type=submit]').click(); await t.toast('Repay a loan: saved'); await p.waitForSelector('main >> text=৳6,500 paid for');
    await p.locator('main').getByRole('button', { name: /Loan from City Bank/ }).click(); await F.getByLabel('Extra to pay each month').fill('2'); await F.locator('button[type=submit]').click(); await t.toast('Saved'); await p.waitForSelector('main >> text=2% extra'); await t.close();
  });

  test('expenses and purchases of a month; a failed save brings the form back', async () => {
    const t = await open('a_month', PHONE), { p } = t, F = t.dlg; await p.click('[aria-label=Main] >> text=More'); await p.click('main >> text=Expenses'); await p.waitForSelector('main >> text=Every cost of'); await p.waitForSelector('main >> text=What the businesses spent'); await p.locator('main').getByRole('button', { name: /Rent ৳9,000/ }).click(); assert.equal(await p.locator('main ul').first().locator('li').count(), 1);
    t.a.opts.fail = (path) => path.includes('book_write'); await p.click('main >> text=Add expense'); await t.amount('410'); await t.pick('Rent'); await t.btn('Save', F).click(); await p.waitForSelector('[aria-live=polite] >> text=No connection'); await F.waitFor(); assert.equal(await F.getByLabel('Amount', { exact: true }).inputValue(), '410');
    t.a.opts.fail = null; await t.btn('Save', F).click(); await t.toast('Expense: saved'); await p.waitForSelector('main >> text=৳9,410'); await p.goBack().catch(() => {}); await p.goto(t.base + '/purchases'); await p.waitForSelector('main >> text=Nothing bought in'); for (let i = 0; i < 6; i++) await p.getByRole('button', { name: 'Month before' }).click(); await p.waitForSelector('main >> text=120 pcs at ৳455'); await t.close();
  });

  test('one total: money added and spent by any method, and Excel files', async () => {
    const t = await open('a_total', PHONE), { p } = t, F = t.dlg, total = (x) => x.balances.filter((y) => y[0] === 2 && y[1] < 1100).reduce((a, y) => a + y[2], 0), before = total(await t.snap()), main = p.locator('main');
    await p.locator('header [aria-haspopup=menu]').click(); await p.click('[role=menuitemradio]:has-text("Amar Ghor")'); await main.getByText('Money in hand').waitFor(); assert.equal(await main.getByText('bKash', { exact: true }).count(), 0); assert.equal(await main.getByText('Nothing in').count(), 0);
    await t.btn('Get money', main).click(); assert.equal(await F.getByText('Method').count(), 1); await t.amount('3500'); await t.pick('Nagad'); await t.btn('Save', F).click(); await t.toast('Send money to a business: saved'); assert.equal(total(await t.snap()), before + 350000);
    await t.btn('Expense', main).click(); await t.amount('2500'); await t.pick('Rent'); await t.pick('Rocket'); assert.equal(await F.getByText('in the books').count(), 0); await t.btn('Save', F).click(); await t.toast('Expense: saved'); assert.equal(total(await t.snap()), before + 100000);
    const parts = await main.locator('dl[aria-label="Where it comes from"] dd').allInnerTexts(), sum = parts.reduce((a, x) => a + (/−/.test(x) ? -1 : 1) * Math.round(Number(x.replace(/[^0-9.]/g, '')) * 100), 0); assert.equal(sum, before + 100000);
    await t.btn('Excel file', main).click(); assert.ok(await F.getByRole('radio', { name: /Amar Ghor/ }).isChecked()); await p.screenshot({ path: '/tmp/shots/excel-phone.png' }); let [d] = await Promise.all([p.waitForEvent('download'), t.btn('Download Excel file', F).click()]); assert.equal(d.suggestedFilename(), `Amar Ghor all to ${before && (await t.snap()).today}.xlsx`); await d.saveAs('/tmp/excel/app-one.xlsx'); await F.getByText('Saved in your downloads').waitFor(); await p.waitForTimeout(300); await p.screenshot({ path: '/tmp/shots/excel-done.png' });
    await F.getByText('Everything together').click(); await F.getByText('This month').click(); [d] = await Promise.all([p.waitForEvent('download'), t.btn('Download Excel file', F).click()]); assert.match(d.suggestedFilename(), /^FIDDIN, all businesses 20..-..-01 to /); await d.saveAs('/tmp/excel/app-all.xlsx'); assert.equal(readFileSync('/tmp/excel/app-all.xlsx').subarray(0, 2).toString(), 'PK');
    t.a.opts.fail = (path) => path.includes('book_read'); await F.getByText('Last month').click(); await t.btn('Download Excel file', F).click(); await p.waitForSelector('[aria-live=polite] >> text=No connection'); t.a.opts.fail = null; await t.close();
  });

  test('light and dark: one tap on a phone, kept, and like the phone', async () => {
    const t = await open('a_look', { ...PHONE, colorScheme: 'dark' }), { p } = t, now = () => p.evaluate(() => [document.documentElement.dataset.theme, getComputedStyle(document.querySelector('main')).backgroundColor]);
    assert.equal((await now())[0], 'dark'); await p.screenshot({ path: '/tmp/shots/home-dark.png' }); await p.locator('header').getByRole('button', { name: 'Switch to light mode' }).click(); assert.deepEqual(await now(), ['light', 'rgb(255, 255, 255)']); await p.screenshot({ path: '/tmp/shots/home-light.png', fullPage: true });
    await p.reload(); await p.waitForSelector('#main'); assert.equal((await now())[0], 'light'); await p.click('[aria-label=Main] >> text=More'); await t.btn('Like phone', p.locator('main')).click(); assert.equal((await now())[0], 'dark');
    await p.emulateMedia({ colorScheme: 'light' }); await p.waitForFunction(() => document.documentElement.dataset.theme === 'light'); await t.btn('Dark', p.locator('main')).click(); await p.reload(); await p.waitForSelector('#main'); assert.equal((await now())[0], 'dark'); await t.close();
  });

  test('opens on a copy kept by an older version of the app', async () => {
    const t = await open('a_old', PHONE), { p } = t; let hold = true;
    await p.evaluate(() => new Promise((ok) => { const r = indexedDB.open('books'); r.onsuccess = () => { const o = r.result.transaction('kv', 'readwrite').objectStore('kv'), g = o.get('snapshot'); g.onsuccess = () => { const x = g.result, s = x.subscriptions ? x : x.value || x; delete s.subscriptions; for (const b of s.businesses || []) delete b.subscriptions; o.put(x, 'snapshot').onsuccess = () => ok(); }; }; }));
    t.a.opts.fail = (path) => hold && path.includes('book_read'); await p.reload(); await p.waitForSelector('main >> text=Money in hand'); await t.btn('Expense', p.locator('main')).waitFor(); hold = false; await t.close();
  });

  test('a lost answer or a double tap never saves twice; typing is never lost', async () => {
    const t = await open('a_retry', PHONE, { all: true }), { p } = t, n = async () => (await t.a.db.q('select count(*) as n from books.txns'))[0].n, start = await n();
    const fill = async () => { await t.btn('Income', p.locator('main')).click(); await t.amount('77'); await t.pick('Other income'); await t.pick('Amar Ghor'); };
    let lost = 0; t.a.opts.lose = (name) => name === 'entry' && lost++ < 1; await fill(); await t.btn('Save', t.dlg).click(); await t.toast('Income: saved'); assert.equal(await n(), start + 1); assert.ok(lost >= 2);
    await fill(); await t.btn('Save', t.dlg).dblclick(); await t.toast('Income: saved'); await t.dlg.waitFor({ state: 'detached' }); assert.equal(await n(), start + 2);
    t.a.opts.fail = (path) => path.includes('book_write'); await fill(); await t.btn('Save', t.dlg).click(); await p.waitForSelector('text=No connection'); assert.equal(await t.dlg.getByLabel('Amount', { exact: true }).inputValue(), '77'); t.a.opts.fail = null;
    await p.goBack(); await p.waitForSelector('text=Leave without saving'); await p.click('text=Keep typing'); await t.btn('Save', t.dlg).click(); await t.toast('Income: saved'); assert.equal(await n(), start + 3);
    await fill(); await p.goBack(); await p.click('button:text-is("Leave")'); await t.dlg.waitFor({ state: 'detached' }); assert.equal(new URL(p.url()).pathname, '/'); assert.equal(await n(), start + 3); await t.close();
  });

  test('the other owner sees a new entry, and an old login renews itself', async () => {
    const t = await open('a_sync'), { p } = t; await p.click('aside >> text=Records'); await p.waitForSelector('main >> text=Owner took money');
    await t.a.db.write(t.S, 'entry', { kind: 'income', day: (await t.snap()).today, business_id: 2, money: 1000, category: 4900, amount: 4242, note: 'From the other phone' });
    await p.waitForTimeout(4200); await p.evaluate(() => window.dispatchEvent(new Event('focus'))); await p.waitForSelector('text=From the other phone');
    await p.evaluate(() => { const k = 'books-login', s = JSON.parse(localStorage.getItem(k)), h = s.access_token.split('.'); h[1] = btoa(JSON.stringify({ ...JSON.parse(atob(h[1].replace(/-/g, '+').replace(/_/g, '/'))), exp: 1 })); localStorage.setItem(k, JSON.stringify({ ...s, access_token: h.join('.') })); });
    await p.goto(t.base + '/reports'); await p.waitForSelector('text=Owed and owned together'); assert.ok(t.a.log.filter((x) => x === '/auth/v1/token').length >= 2);
    await t.a.db.write(t.S, 'member_remove', { user_id: t.H }); await p.reload(); await p.waitForSelector('text=No access'); await t.a.db.q('update books.members set active = true'); await t.close();
  });

  test('opens with no internet, and moves between pages with no request to the site', async () => {
    const t = await open('a_offline', PHONE, { sw: 'allow' }), { p, c } = t;
    await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForFunction(() => navigator.serviceWorker.controller); await p.waitForTimeout(300);
    t.w.log.length = 0; await p.click('[aria-label=Main] >> text=Records'); await p.waitForSelector('h2:text("Today")'); await p.click('[aria-label=Main] >> text=More'); await p.click('main >> text=Dues'); await p.waitForSelector('text=Customers owe you'); assert.deepEqual(t.w.log.filter((x) => x !== '/sw.js'), []);
    await c.setOffline(true); await p.goto(t.base + '/products'); await p.waitForSelector('text=Bamboo dish rack'); await p.waitForSelector('[aria-label="Main"]'); await p.getByRole('button', { name: 'Not up to date' }).waitFor();
    await c.setOffline(false); await p.getByRole('button', { name: 'Not up to date' }).waitFor({ state: 'detached' }); await t.close();
  });

  test('records: search, filters, paging, export; one business at a time', async () => {
    const t = await open('a_records'), { p } = t; await p.goto(t.base + '/records'); await p.waitForSelector('main li');
    const rows = () => p.locator('main ul > li button').count(); await p.waitForFunction(() => document.querySelectorAll('main ul > li button').length === 60); await p.click('text=Show older entries'); await p.waitForFunction(() => document.querySelectorAll('main ul > li button').length > 60);
    await p.fill('[type=search]', 'box house'); await p.waitForFunction(() => document.querySelectorAll('main ul > li button').length === 1); await p.fill('[type=search]', '48,000'); await p.waitForSelector('text=Equipment bought'); await p.fill('[type=search]', 'zzz'); await p.waitForSelector('text=Nothing matches'); await p.fill('[type=search]', '');
    await p.click('text=Money in'); await p.waitForFunction(() => !document.body.innerText.includes('−৳2,900')); const [d] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Save this list as an Excel file' }).click()]); assert.match(d.suggestedFilename(), /^Records .*\.xlsx$/); assert.equal(readFileSync(await d.path()).subarray(0, 2).toString(), 'PK'); assert.ok(await rows() > 5);
    await p.click('aside >> [aria-haspopup=menu]'); await p.click('[role=menuitemradio]:has-text("Single Products")'); await p.click('aside >> a[href="/"]'); await p.waitForSelector('main >> text=Money in hand'); assert.equal(await p.locator('main >> text=Businesses in').count(), 0); const s = await t.snap(); const want = s.balances.filter((b) => b[0] === 4 && b[1] < 1100).reduce((x, b) => x + b[2], 0) / 100;
    assert.equal(Number((await p.locator('main .figure').first().innerText()).replace(/[^\d.]/g, '')), Math.round(want)); await t.close();
  });

  test('first run of a new copy', async () => {
    const t = await open('a_first', PHONE, { empty: true, login: false }), { p } = t;
    await t.a.db.q(`alter table books.settings disable trigger all`); await t.a.db.q(`update books.settings set company_name = ''`); await t.a.db.q('delete from books.share_sets'); await t.a.db.q('delete from books.businesses'); await t.a.db.q('delete from books.owners');
    await t.enter(); await p.getByLabel('Company name').fill('Acme'); await p.click('text=Continue'); await p.getByLabel('Owner name').fill('Asha'); await p.click('text=Continue'); await p.getByLabel('Business name').fill('Shop'); await p.getByLabel('Short code').fill('sp'); await p.click('text=Open my books');
    await p.waitForSelector('text=Set up your books'); await p.click('text=Add balance'); await t.amount('5000'); await t.pick('Shop'); await t.btn('Save', t.dlg).click(); await p.waitForSelector('text=3 of 4 steps left'); await t.close();
  });

  for (const [name, view, dark] of [['desktop', DESK], ['desktop dark', DESK, 'dark'], ['phone', PHONE], ['phone dark', PHONE, 'dark'], ['small phone', { ...PHONE, viewport: { width: 320, height: 640 } }], ['tablet', { viewport: { width: 834, height: 1112 }, hasTouch: true }]])
    test(`every page fits and passes the accessibility check: ${name}`, async () => {
      const t = await open('a_axe_' + name.replace(/ /g, ''), { ...view, colorScheme: dark || 'light' }), { p } = t, axe = readFileSync(new URL('../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8'), bad = [];
      const look = async (where) => { await p.waitForTimeout(350); const wide = await p.evaluate(() => [...document.querySelectorAll('main, [role=dialog], main *')].filter((e) => { const r = e.getBoundingClientRect(); if (r.right <= innerWidth + 1 || !r.width || e.closest('.sr-only')) return false; for (let a = e.parentElement; a; a = a.parentElement) if (/auto|scroll|hidden/.test(getComputedStyle(a).overflowX) && a.tagName !== 'HTML' && !a.classList.contains('sheet-body')) return false; return true; }).slice(0, 2).map((e) => e.outerHTML.slice(0, 120))); if (wide.length) bad.push([where, 'too wide', wide]);
        const v = await p.evaluate(async (src) => { if (!window.axe) (0, eval)(src); return (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] })).violations.map((x) => `${x.id}: ${x.nodes.slice(0, 2).map((n) => n.html.slice(0, 160) + ' ' + (n.any[0]?.message || '')).join(' | ')}`); }, axe); if (v.length) bad.push([where, ...v]); };
      // The page's own security rule forbids eval, which the checker needs, so it is lifted for this test only.
      await p.route('**/*', async (r) => { if (r.request().resourceType() !== 'document') return r.fallback(); const x = await r.fetch(); r.fulfill({ response: x, body: (await x.text()).replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '') }); });
      const id = (await t.a.db.q('select max(id) as id from books.invoices'))[0].id;
      for (const x of ['', 'records', 'invoices', `invoice?id=${id}`, 'dues', 'products', 'purchases', 'profit', 'salary', 'expenses', 'subscriptions', 'businesses', 'staff', 'equipment', 'owners', 'loans', 'reports', 'contacts', 'settings', 'settings?tab=books', 'settings?tab=activity', 'more']) { await p.goto(`${t.base}/${x}`); await p.waitForSelector('#main'); await p.waitForFunction(() => !document.querySelector('[aria-label=Loading]')); await look(x || 'home'); }
      for (const x of ['Expense', 'New sale', 'Buy products', 'Subscription income', 'Pay a supplier']) { await p.goto(t.base); await p.waitForSelector('#main'); await p.keyboard.press('n'); if (x === 'Expense') await look('new entry'); await t.dlg.getByRole('combobox').fill(x); await p.keyboard.press('Enter'); await t.dlg.getByRole('heading', { name: x }).waitFor(); if (x === 'New sale' || x === 'Buy products') await t.pick('Amar Ghor'); await look('form ' + x); }
      assert.deepEqual(bad, []); await t.close();
    });

let bad = 0;
for (const { name, run } of tests.filter((t) => !process.argv[2] || new RegExp(process.argv[2]).test(t.name))) {
  const from = Date.now();
  try { await run(); console.log(`pass  ${name} (${((Date.now() - from) / 1000).toFixed(1)} s)`); } catch (e) {
    bad = 1; const p = opened.at(-1), pic = `/tmp/fail-${name.replace(/\W+/g, '-').slice(0, 40)}.png`; await p?.screenshot({ path: pic }).catch(() => {});
    console.log(`FAIL  ${name}\n${String(e.message).slice(0, 1500)}\n${(e.stack || '').split('\n').filter((l) => l.includes('app.mjs')).slice(0, 2).join('\n')}\n  ${pic}`);
  }
}
process.exit(bad);
