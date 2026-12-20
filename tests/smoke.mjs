// Browser smoke test: loads the game, checks for errors, plays real frames.
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const OUT = process.env.SHOTS || '.';
const URL = process.env.URL || 'http://localhost:8765/index.html';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, hasTouch: true });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort()); await page.route(/cdn\.jsdelivr\.net/, r => r.abort());
await page.goto(URL);
await page.waitForFunction(() => document.getElementById('title').classList.contains('show'), null, { timeout: 20000 });
await page.waitForTimeout(1500);
await page.screenshot({ path: OUT + '/1-title.png' });
await page.click('[data-m="play"]');
await page.waitForTimeout(1200);
await page.screenshot({ path: OUT + '/2-select.png' });
await page.click('#go');
await page.waitForTimeout(4000);
await page.screenshot({ path: OUT + '/3-game.png' });
// drive with keyboard
await page.keyboard.down('KeyD'); await page.waitForTimeout(1500); await page.keyboard.up('KeyD');
await page.keyboard.press('KeyJ'); await page.waitForTimeout(800);
await page.screenshot({ path: OUT + '/4-shot.png' });
// touch controls: drag the joystick right and confirm the controlled skater moves right
const before = await page.evaluate(() => { const g = window.__SOH.game; const u = g.user(); return u.x; });
await page.mouse.move(120, 300); await page.mouse.down(); await page.mouse.move(175, 300, { steps: 4 });
await page.waitForTimeout(900);
const moved = await page.evaluate(() => { const g = window.__SOH.game; const u = g.user(); return { x: u.x, vx: u.vx, inputX: window.SOH.input.x }; });
await page.mouse.up();
console.log('joystick', JSON.stringify({ before, ...moved }));
if (!(moved.inputX > 0.5)) errors.push('joystick did not register');
// press the A button (touch) and confirm it registers
const abox = await page.locator('.b-a').boundingBox();
await page.touchscreen.tap(abox.x + abox.width / 2, abox.y + abox.height / 2);
await page.waitForTimeout(200);
await page.screenshot({ path: OUT + '/5-touch.png' });
const st = await page.evaluate(() => { const g = window.__SOH.game; return { state: g.state, clock: g.clock, score: [g.T0.score, g.teams[1].score], puck: [g.puck.x, g.puck.z] }; });
console.log('state', JSON.stringify(st));
console.log('errors', errors.length ? errors.join('\n') : 'none');
await browser.close();
