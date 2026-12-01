// Walks the acceptance checklist in a real browser. Dev server must be running.
import { chromium } from 'playwright';

const BASE = process.env.BASE ?? 'http://localhost:5173';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(() => {
  localStorage.setItem('journeysure.opening', 'off');
  localStorage.setItem('journeysure.map', 'flat');
});
const page = await ctx.newPage();
const errors = [];
const external = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(e.message));
page.on('request', (r) => !r.url().startsWith(BASE) && !/^(data|blob|ws):/.test(r.url()) && external.push(r.url()));
let failed = 0;
const check = (name, ok, note = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${note ? `  (${note})` : ''}`);
};
const banned = /\b(mock|sample|demo|placeholder|lorem|todo)\b/i;
const scan = async (where) => {
  const text = await page.evaluate(() => `${document.body.innerText} ${[...document.querySelectorAll('[aria-label],[title]')].map((e) => `${e.getAttribute('aria-label')} ${e.getAttribute('title')}`).join(' ')}`);
  const hit = banned.exec(text);
  check(`No banned words on ${where}`, !hit, hit?.[0]);
};
const seek = (f) => page.evaluate((frac) => {
  const el = document.querySelector('input[aria-label="Trip clock"]');
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, String(Number(el.min) + (Number(el.max) - Number(el.min)) * frac));
  el.dispatchEvent(new Event('input', { bubbles: true }));
}, f);
const odds = (text) => parseFloat(text.replace('<', ''));
const tabs = () => page.getByRole('tab').allInnerTexts();

// 1. Typed search with keyboard, inline validation first
await page.goto(`${BASE}/plan?city=mumbai`);
const to = page.getByRole('combobox', { name: 'To' });
await to.fill('Nashik');
await page.getByRole('button', { name: 'Find journeys' }).click();
check('Unsupported area shows inline', await page.getByText('outside the area we cover').isVisible());
await to.fill('hinjawadi');
await page.keyboard.press('Escape');
await page.getByRole('button', { name: 'Find journeys' }).click();
check('Place in the other city offers a switch', await page.getByRole('button', { name: 'Switch to Pune' }).isVisible());
await to.fill('bandra');
await page.keyboard.press('Enter');
await page.getByRole('button', { name: 'Find journeys' }).click();
check('Same place shows inline', await page.getByText('Start and destination are the same place').isVisible());
await to.fill('churchgte');
check('Fuzzy match highlights text', (await page.locator('[role=option] mark').count()) > 0);
await page.keyboard.press('Enter');
await page.getByLabel('Arrive by').fill('09:30');
await scan('Plan');
await page.getByRole('button', { name: 'Find journeys' }).click();
await page.waitForURL(/results/);
await page.getByRole('tab').first().waitFor();

// 2. Results
const plans = await tabs();
check('Bandra to Churchgate by 09:30 gives 3+ plans', plans.length >= 3, `${plans.length} plans`);
const titles = plans.map((p) => p.split('\n').find((l) => /WR|M3|Taxi|BEST|HR/.test(l)));
check('Plans use different mode mixes', new Set(titles).size === plans.length, titles.join(' | '));
check('Each plan shows odds and backups', plans.every((p) => /\d+%/.test(p) && /backups? ready/.test(p)));
await page.getByText('Show reasons').click();
check('Filtered plans list reasons', (await page.locator('#filtered li').count()) > 0, await page.locator('#filtered li').first().innerText().then((x) => x.replace(/\n/g, ' ')));
const first = async () => (await tabs())[0];
const fastest = await first();
const tops = new Set([fastest]);
for (const pref of ['Cheapest', 'Least walking', 'Most convenient']) {
  await page.getByRole('radio', { name: pref }).click();
  await page.waitForTimeout(150);
  tops.add(await first());
}
check('Preference changes the top plan', tops.size > 1, `${tops.size} different winners`);
await page.goBack();
check('Browser back returns to Plan', /\/plan/.test(page.url()));
await page.goForward();
await page.getByRole('tab').first().waitFor();
await page.getByRole('radio', { name: 'Fastest' }).click();
await page.waitForTimeout(200);
await page.getByRole('tab').first().focus();
await page.keyboard.press('ArrowDown');
await page.waitForTimeout(200);
check('Arrow keys switch plans', (await page.getByRole('tab').nth(1).getAttribute('aria-selected')) === 'true');
await page.keyboard.press('ArrowDown');
await page.keyboard.press('ArrowUp');
await page.keyboard.press('ArrowUp');
await page.waitForTimeout(200);
check('Fast arrow presses land on the right plan', (await page.getByRole('tab').nth(0).getAttribute('aria-selected')) === 'true');
await page.getByRole('button', { name: 'Explain this score' }).click();
const scoreBefore = await page.getByRole('dialog').locator('p.num').first().innerText();
check('Explain drawer lists Mumbai factors', await page.getByRole('dialog').getByText('Monsoon waterlogging').isVisible(), scoreBefore);
await scan('Explain drawer');
await page.keyboard.press('Escape');
await page.getByRole('dialog').waitFor({ state: 'detached' });
await page.getByRole('button', { name: 'Compare' }).click();
await page.getByRole('dialog').waitFor();
check('Compare shows two plans', (await page.getByRole('dialog').getByRole('combobox').count()) === 2);
await page.keyboard.press('Escape');
await page.getByRole('dialog').waitFor({ state: 'detached' });
await page.waitForTimeout(300);
const resultsUrl = page.url();

// 3. Handoff and live journey
await page.goto(`${BASE}/insights?city=mumbai`);
const insightsBefore = await page.locator('main').innerText();
await scan('Insights');
await page.goto(resultsUrl);
await page.getByRole('button', { name: 'Start journey' }).click();
await page.getByRole('button', { name: 'Open in app' }).first().click();
check('Handoff says booking continues elsewhere', await page.getByText('You book and pay there').first().isVisible());
await scan('Handoff');
await page.getByRole('button', { name: 'Begin live journey' }).click();
await page.waitForURL(/journey\/.+\/leg\//);
await page.getByLabel('Trip clock').waitFor();
await seek(0.45);
await page.waitForTimeout(300);
const legsBefore = await page.getByTestId('leg-tab').allInnerTexts();
const pBefore = await page.getByTestId('live-p').innerText();
const pathBefore = await page.locator('svg[aria-label^="Map of"] path[stroke="#D6342C"]').first().getAttribute('d');
await page.getByRole('button', { name: 'Inject disruption' }).click();
await page.getByRole('menuitem', { name: /Train delayed/ }).click();
const banner = page.getByRole('alertdialog');
await banner.waitFor();
const pStay = await page.getByTestId('live-p').innerText();
console.log('      ', (await banner.innerText()).replace(/\n+/g, ' / '));
check('Rail delay lowers the odds', odds(pStay) < odds(pBefore), `${pBefore} to ${pStay}`);
check('Banner offers 1-3 fallbacks', await banner.getByRole('button', { name: /^Switch to/ }).count().then((n) => n >= 1 && n <= 3));
await page.screenshot({ path: 'shots/accept-disruption.png' });
const promised = odds((await banner.getByRole('button', { name: /^Switch to/ }).first().getAttribute('aria-label')).split(', ').pop());
await banner.getByRole('button', { name: /^Switch to/ }).first().click();
await banner.waitFor({ state: 'detached' });
await page.waitForTimeout(900);
const legsAfter = await page.getByTestId('leg-tab').allInnerTexts();
const pAfter = await page.getByTestId('live-p').innerText();
const pathAfter = await page.locator('svg[aria-label^="Map of"] path[stroke="#D6342C"]').first().getAttribute('d');
check('Accepting changes the stepper', legsBefore.join() !== legsAfter.join(), legsAfter.map((l) => l.split('\n').slice(1, 3).join(' ')).join(' | '));
check('Accepting changes the route on the map', pathBefore !== pathAfter);
check('Accepting changes the odds', pAfter !== pStay, `${pStay} to ${pAfter}`);
check('Live odds match what the banner promised', Math.abs(odds(pAfter) - promised) <= 2, `promised ${promised}, got ${pAfter}`);
await page.screenshot({ path: 'shots/accept-after-switch.png' });
await page.reload();
await page.getByTestId('leg-tab').first().waitFor();
check('Trip survives a reload', (await page.getByTestId('leg-tab').count()) === legsAfter.length);
await scan('Journey');
for (let i = 0; i < 4 && !(await page.getByText('Learning updated').isVisible()); i++) {
  await seek(1);
  await page.waitForTimeout(500);
  const again = page.getByRole('button', { name: 'Stay on this plan' });
  if (await again.isVisible()) await again.click();
}
check('Arrival summary shows learning', await page.getByText('Learning updated').isVisible());
console.log('      ', (await page.locator('section[aria-label="Trip summary"]').innerText()).replace(/\s+/g, ' '));
await page.screenshot({ path: 'shots/accept-summary.png' });
await scan('Summary');

// 4. Learning reaches Insights and later scores
await page.goto(`${BASE}/insights?city=mumbai`);
check('Completed trip changes Insights', (await page.locator('main').innerText()) !== insightsBefore, (await page.locator('header p').last().innerText()));
await page.goto(resultsUrl);
await page.getByRole('tab').first().waitFor();
await page.getByRole('tab').filter({ hasText: titles[0] }).first().click();
await page.getByRole('button', { name: 'Explain this score' }).click();
const scoreAfter = await page.getByRole('dialog').locator('p.num').first().innerText();
check('A later score for that corridor changes', scoreBefore !== scoreAfter, `${scoreBefore} to ${scoreAfter}`);
await page.keyboard.press('Escape');
await page.goto(`${BASE}/trips?city=mumbai`);
check('Trip appears first in Trips', /Bandra to Churchgate/.test(await page.getByTestId('trip-row').first().innerText()));
await scan('Trips');

// 5. Architecture run
await page.goto(resultsUrl);
await page.getByRole('tab').first().waitFor();
await page.getByRole('link', { name: 'Architecture' }).click();
await page.getByRole('button', { name: 'Run with my last search' }).click();
await page.waitForFunction(() => document.querySelector('[data-testid="arch-step"]')?.textContent === '10/10', undefined, { timeout: 40000 });
const nodes = await page.locator('[data-node]').evaluateAll((els) => els.map((e) => [e.getAttribute('data-node'), e.getAttribute('data-reached'), e.querySelectorAll('text')[1]?.textContent]));
check('Pulse reaches all ten nodes with live output', nodes.length === 10 && nodes.every((n) => n[1] === 'true' && /\d/.test(n[2])), nodes.map((n) => `${n[0]}: ${n[2]}`).join('; '));
for (const id of ['construction', 'ranking', 'fallback']) {
  await page.locator(`[data-node="${id}"]`).click();
  check(`${id} panel shows its data`, (await page.getByRole('dialog').locator('table tbody tr').count()) > 0);
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'detached' });
}
await scan('Architecture');

// 6. Pune
await page.getByRole('radio', { name: 'Pune' }).click();
await page.waitForURL(/city=pune/);
await page.goto(`${BASE}/plan?city=pune`);
check('Pune swaps the network map', (await page.locator('svg[aria-label^="Map of Pune"]').count()) === 1);
check('Pune swaps the sheet code', await page.getByText('PNQ-01').isVisible());
await page.getByRole('combobox', { name: 'To' }).fill('viman');
await page.keyboard.press('Enter');
await page.getByRole('combobox', { name: 'From' }).fill('katraj');
await page.keyboard.press('Enter');
await page.getByRole('button', { name: 'Find journeys' }).click();
await page.getByRole('tab').first().waitFor();
const puneText = (await tabs()).join(' ');
check('Pune uses its own modes', /PMPML|Purple|Aqua|Bike taxi/.test(puneText) && !/WR |BEST/.test(puneText));
await page.getByRole('button', { name: 'Explain this score' }).click();
check('Pune uses its own risk factors', await page.getByText('Bus delays and breakdowns').isVisible());
await page.keyboard.press('Escape');
await page.getByRole('dialog').waitFor({ state: 'detached' });

// 7. Palette, deep links, odd states
await page.keyboard.press('Control+k');
await page.getByRole('combobox', { name: 'Page, place or station' }).fill('airport');
await page.keyboard.press('Enter');
await page.waitForURL(/\/plan/);
check('Palette sets a place as destination', await page.getByRole('heading', { level: 1, name: /Airport/ }).waitFor({ timeout: 4000 }).then(() => true, () => false));
await page.goto(`${BASE}/results?city=mumbai&from=bandra&to=churchgate&by=09:30&on=2020-01-01`);
check('A link to a past date explains itself', await page.getByText('already passed').waitFor({ timeout: 4000 }).then(() => true, () => false));
await page.goto(`${BASE}/journey/nope/leg/x?city=mumbai&from=bandra&to=churchgate&by=09:30`);
check('An unknown plan link explains itself', await page.getByText("This journey can't be opened").waitFor().then(() => true, () => false));
await page.goto(`${BASE}/nowhere`);
check('Unknown pages explain themselves', await page.getByText('This page is not on the map').isVisible());

const fresh = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const p2 = await fresh.newPage();
await p2.goto(`${BASE}/plan`);
check('Intro can be skipped', await p2.getByRole('button', { name: 'Skip intro' }).click().then(() => true, () => false));
await p2.waitForTimeout(1200);
check('Skipping leaves a usable page', await p2.getByRole('button', { name: 'Find journeys' }).click({ timeout: 4000 }).then(() => true, () => false));
await p2.reload();
check('Intro plays again after a refresh', await p2.getByRole('button', { name: 'Skip intro' }).waitFor({ timeout: 4000 }).then(() => true, () => false));
await p2.getByRole('button', { name: 'Skip intro' }).click();
await p2.getByRole('link', { name: 'Trips' }).click({ timeout: 6000 });
await p2.waitForTimeout(500);
check('Intro does not replay between pages', (await p2.getByRole('button', { name: 'Skip intro' }).count()) === 0);

check('No console errors', errors.length === 0, [...new Set(errors)].slice(0, 3).join(' | ').slice(0, 400));
check('No outside network requests', external.length === 0, external[0]);
await browser.close();
console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
