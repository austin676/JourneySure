// Screenshots of every page. Usage: node scripts/shots.mjs [name-filter] [--flat]
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE = process.env.BASE ?? 'http://localhost:5173';
const only = process.argv[2]?.startsWith('--') ? undefined : process.argv[2];
const flat = process.argv.includes('--flat');
mkdirSync('shots', { recursive: true });

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const problems = [];
const tomorrow = new Date(Date.now() + 330 * 60000 + 86400000).toISOString().slice(0, 10);
const q = (city, from, to, by = '09:30') => `?city=${city}&from=${from}&to=${to}&by=${by}&on=${tomorrow}`;

async function page(size, opts = {}) {
  const ctx = await browser.newContext({ viewport: size, ...opts });
  await ctx.addInitScript((isFlat) => {
    if (!localStorage.getItem('journeysure.v1')) localStorage.setItem('journeysure.v1', JSON.stringify({ introSeen: true }));
    if (isFlat) localStorage.setItem('journeysure.map', 'flat');
  }, flat);
  const p = await ctx.newPage();
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|swiftshader/i.test(m.text()) && problems.push(`${m.type()}: ${m.text().slice(0, 300)}`));
  p.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  return p;
}
const desktop = { width: 1440, height: 900 };
const settle = flat ? 1800 : 7000;
const scenes = {
  'plan-mumbai': ['/plan?city=mumbai&to=churchgate'],
  'plan-pune': ['/plan?city=pune&to=hinjawadi'],
  'plan-board': ['/plan?city=mumbai&to=churchgate', async (p) => { await p.mouse.wheel(0, 900); }],
  'results-mumbai': [`/results${q('mumbai', 'bandra', 'churchgate')}`],
  'results-pune': [`/results${q('pune', 'katraj', 'viman', '10:00')}`],
  'results-explain': [`/results${q('mumbai', 'bandra', 'churchgate')}`, async (p) => { await p.getByText('Explain this score').click(); }],
  'results-compare': [`/results${q('mumbai', 'bandra', 'churchgate')}`, async (p) => { await p.getByRole('button', { name: 'Compare' }).click(); }],
  'results-filtered': [`/results${q('mumbai', 'thane', 'nariman')}`, async (p) => { await p.getByText('Show reasons').click(); await p.mouse.wheel(0, 1500); }],
  handoff: [`/results${q('mumbai', 'thane', 'nariman')}`, async (p) => { await p.getByRole('button', { name: 'Start journey' }).click(); }],
  journey: [`/results${q('mumbai', 'thane', 'nariman')}`, startTrip],
  disruption: [`/results${q('mumbai', 'thane', 'nariman')}`, async (p) => { await startTrip(p); await inject(p); }],
  insights: ['/insights?city=mumbai'],
  trips: ['/trips?city=mumbai'],
  architecture: ['/architecture?city=mumbai', async (p) => {
    await p.getByRole('button', { name: 'Run with my last search' }).click();
    await p.waitForTimeout(800);
    await p.getByRole('button', { name: 'Pause' }).click();
    while (!(await p.getByRole('button', { name: 'Next', exact: true }).isDisabled())) await p.getByRole('button', { name: 'Next', exact: true }).click();
  }],
  empty: ['/journey'],
};
async function startTrip(p) {
  await p.getByRole('button', { name: 'Start journey' }).click();
  await p.getByRole('button', { name: 'Begin live journey' }).click();
  await p.waitForURL(/\/journey\//);
  await p.waitForTimeout(800);
  await p.evaluate(() => {
    const el = document.querySelector('input[aria-label="Trip clock"]');
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    set.call(el, String(Number(el.min) + (Number(el.max) - Number(el.min)) * 0.4));
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await p.waitForTimeout(500);
}
async function inject(p) {
  await p.getByRole('button', { name: 'Inject disruption' }).click();
  await p.getByRole('menuitem', { name: /Train delayed/ }).click();
}

for (const [name, [url, act]] of Object.entries(scenes)) {
  if (only && !name.includes(only)) continue;
  const p = await page(desktop);
  try {
    await p.goto(BASE + url);
    await p.waitForTimeout(1500);
    if (act) await act(p);
    await p.waitForTimeout(settle);
    await p.screenshot({ path: `shots/${name}.png`, timeout: 90000 });
    if (['insights', 'trips', 'architecture'].includes(name)) await p.screenshot({ path: `shots/${name}-full.png`, fullPage: true, timeout: 90000 });
    const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (over > 1) problems.push(`${name}: overflows by ${over}px`);
  } catch (e) {
    problems.push(`${name}: ${e.message.split('\n')[0]}`);
  }
  await p.context().close();
  console.log('shot', name);
}

if (!only || 'mobile'.includes(only) || only === 'mobile') {
  for (const [label, size] of [['mobile', { width: 390, height: 844 }], ['tablet', { width: 820, height: 1180 }]]) {
    for (const name of ['plan-mumbai', 'results-mumbai', 'journey', 'disruption', 'insights', 'trips', 'architecture']) {
      const [url, act] = scenes[name];
      const p = await page(size, { hasTouch: true });
      try {
        await p.goto(BASE + url);
        await p.waitForTimeout(1500);
        if (act) await act(p);
        await p.waitForTimeout(1500);
        await p.screenshot({ path: `shots/${label}-${name}.png`, fullPage: name !== 'disruption' });
        const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        if (over > 1) problems.push(`${label}-${name}: overflows by ${over}px`);
      } catch (e) {
        problems.push(`${label}-${name}: ${e.message.split('\n')[0]}`);
      }
      await p.context().close();
    }
    console.log('shot', label);
  }
}
await browser.close();
console.log(problems.length ? `\nPROBLEMS\n${[...new Set(problems)].join('\n')}` : '\nNo console errors, warnings or overflow.');
