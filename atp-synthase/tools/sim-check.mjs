// Run the simulation headless for a while and print its counters, plus any page errors.
// Usage: node tools/sim-check.mjs [seconds url]
// Headless frame rates are low, so simulated time runs slower than wall time.
import { chromium } from 'playwright-core';

const [seconds = '45', url = 'http://127.0.0.1:5173/'] = process.argv.slice(2);
const env = { ...process.env };
delete env.DISPLAY;
delete env.WAYLAND_DISPLAY;
const browser = await chromium.launch({ channel: 'chrome', env, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`));
await page.goto(url);
await page.waitForTimeout(Number(seconds) * 1000);
const state = await page.evaluate(() => {
  const s = window.__sim.sim;
  return { simSeconds: Number(s.time.toFixed(1)), steps: s.steps, atpMade: s.atpMade, released: s.released, ringLoaded: s.ring.filter(Boolean).length };
});
await browser.close();
console.log(JSON.stringify(state));
console.log(`H+ per ATP: ${state.atpMade ? (state.steps / state.atpMade).toFixed(2) : '-'} (expect about 8/3 = 2.67 after warm-up)`);
if (errors.length) { console.log(errors.join('\n')); process.exitCode = 1; } else console.log('no errors');
