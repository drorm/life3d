// Screenshot the running dev server from this GPU-less container.
// Usage: node tools/shot.mjs [out.png] [url] [waitMs]
//
// The container has a stale DISPLAY=:0 with no X server behind it; if Chrome
// sees it, its GPU process tries X, fails, and WebGL is unavailable. Dropping
// DISPLAY lets ANGLE fall back to SwiftShader (CPU Vulkan). Frame rates here
// are meaningless; use draw calls / triangles from the HUD instead.
import { chromium } from 'playwright-core';

const [out = 'shot.png', url = 'http://127.0.0.1:5173/', waitMs = '3000'] = process.argv.slice(2);

const env = { ...process.env };
delete env.DISPLAY;
delete env.WAYLAND_DISPLAY;

const browser = await chromium.launch({
  channel: 'chrome',
  env,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1000, height: 650 } });
const problems = [];
page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
page.on('console', (m) => m.type() === 'error' && problems.push(`console: ${m.text()}`));

await page.goto(url);
await page.waitForTimeout(Number(waitMs));
const hud = await page.evaluate(() => document.getElementById('hud')?.textContent ?? '');
await page.screenshot({ path: out });
await browser.close();

console.log(hud);
console.log(`saved ${out}`);
if (problems.length) {
  console.log(problems.join('\n'));
  process.exitCode = 1;
}
