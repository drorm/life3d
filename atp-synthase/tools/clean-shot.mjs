// Screenshot the 3D view only (panels and labels hidden) from a chosen camera position.
// Usage: node tools/clean-shot.mjs out.png camX camY camZ targetY [width height url waitMs]
import { chromium } from 'playwright-core';

const [out, px, py, pz, ty, w = '900', h = '1100', url = 'http://127.0.0.1:5173/', waitMs = '15000'] = process.argv.slice(2);
// Headless WebGL on this GPU-less container: see ../README.md, "Why it needs special handling".
const env = { ...process.env };
delete env.DISPLAY;
delete env.WAYLAND_DISPLAY;
const browser = await chromium.launch({ channel: 'chrome', env, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: Number(w), height: Number(h) } });
await page.goto(url);
await page.addStyleTag({ content: '.panel,.labels{display:none!important}' });
await page.evaluate(([x, y, z, t]) => {
  const { camera, controls } = window.__sim;
  camera.position.set(x, y, z);
  controls.target.set(0, t, 0);
  controls.update();
}, [px, py, pz, ty].map(Number));
await page.waitForTimeout(Number(waitMs));
await page.screenshot({ path: out });
await browser.close();
console.log(`saved ${out}`);
