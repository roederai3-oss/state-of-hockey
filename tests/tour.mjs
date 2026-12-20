// Visits every menu screen and several arenas; fails on any page error.
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const OUT = process.env.SHOTS || '.';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
await page.goto(process.env.URL || 'http://localhost:8765/index.html');
await page.waitForFunction(() => window.__SOH);
const menu = async (m, name, extra) => { await page.click('#backbtn').catch(() => {}); await page.evaluate(() => window.__SOH.titleScreen()); await page.click(`[data-m="${m}"]`); await page.waitForTimeout(700); if (extra) await extra(); await page.screenshot({ path: `${OUT}/tour-${name}.png` }); };
await menu('road', 'road0');
await page.click('.tcard[data-t="omgha"]'); await page.waitForTimeout(500); await page.screenshot({ path: `${OUT}/tour-road1.png` });
await menu('tourney', 'tourney0');
await page.click('.tcard[data-t="edina"]'); await page.waitForTimeout(500); await page.screenshot({ path: `${OUT}/tour-tourney1.png` });
await menu('create', 'create');
await page.click('#c-save'); await page.waitForTimeout(400);
await menu('locker', 'locker');
await menu('trophy', 'trophy');
await menu('settings', 'settings');
await menu('more', 'more');
await menu('crimson', 'crimson');
await menu('play', 'play', async () => { await page.click('.tab[data-tab="special"]'); await page.waitForTimeout(300); });
for (const [h, a, ar] of [['farm', 'dads', 'farm'], ['omgha', 'wbl', 'pond'], ['bemidji', 'roseau', 'barn'], ['leafbirds', 'allstars', 'stpaul']]) {
  await page.evaluate(([h, a, ar]) => { const X = window.__SOH; const H = X.teamById(h), A = X.teamById(a); X.startGame({ mode: 'quick', home: H, away: A, homeLineup: X.defaultLineup(H, false), awayLineup: X.defaultLineup(A, false), arena: ar, skipIntro: true, autoplay: true, powerups: true }); }, [h, a, ar]);
  await page.waitForTimeout(3500); await page.screenshot({ path: `${OUT}/tour-arena-${ar}.png` });
}
// finish a game quickly to see the postgame screen
await page.evaluate(() => { const g = window.__SOH.game; g.o.autoplay = false; g.T0.score = 4; g.teams[1].score = 2; g.T0.skaters[0].g = 2; g.T0.skaters[1].a = 2; g.finish(); });
await page.waitForTimeout(3300); await page.screenshot({ path: `${OUT}/tour-post.png` });
// shootout challenge + practice start without errors
await page.evaluate(() => { const X = window.__SOH; const H = X.teamById('omgha'), A = X.teamById('edina'); X.startGame({ mode: 'shootout', home: H, away: A, homeLineup: X.defaultLineup(H, true), awayLineup: X.defaultLineup(A, false), arena: 'maplegrove', skipIntro: true }); });
await page.waitForTimeout(2500); await page.screenshot({ path: `${OUT}/tour-shootout.png` });
await page.evaluate(() => { const X = window.__SOH; const H = X.teamById('omgha'), A = X.teamById('edina'); X.startGame({ mode: 'practice', home: H, away: A, homeLineup: X.defaultLineup(H, true), awayLineup: X.defaultLineup(A, false), arena: 'maplegrove', skipIntro: true, practice: true }); });
await page.waitForTimeout(2000); await page.screenshot({ path: `${OUT}/tour-practice.png` });
console.log('errors:', errors.length ? errors : 'none');
await browser.close();
if (errors.length) process.exit(1);
