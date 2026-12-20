// Runs complete CPU-vs-CPU games inside the real page (no rendering) and reports
// scores, shots and hits. Fails if any game does not reach a final result.
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const URL = process.env.URL || 'http://localhost:8765/index.html';
const N = +(process.env.GAMES || 8);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
await page.goto(URL);
await page.waitForFunction(() => window.__SOH, null, { timeout: 20000 });
const results = await page.evaluate(([N, DIFF]) => {
  const S = window.__SOH, out = [];
  const pairs = [['omgha', 'edina'], ['dream', 'crimson'], ['omgha', 'leafbirds'], ['dads', 'farm'], ['moorhead', 'buffalo']];
  for (let k = 0; k < N; k++) {
    const [h, a] = pairs[k % pairs.length];
    const H = S.teamById(h), A = S.teamById(a);
    let done = null;
    S.startGame({ mode: 'quick', home: H, away: A, homeLineup: S.defaultLineup(H, false), awayLineup: S.defaultLineup(A, false), arena: k % 3 === 2 ? 'pond' : 'maplegrove', difficulty: DIFF, powerups: k % 2 === 1, autoplay: true, skipIntro: true, silent: true, fastEnd: true });
    const g = S.game; g.o.onEnd = res => { done = res; };
    let steps = 0;
    while (!done && steps < 60 * 600) { g.update(1 / 60, {}); steps++; if (g.state === 'goal' || g.state === 'replay' || g.state === 'intermission') g.skip(); }
    const kobe = done && done.players.flat().find(p => p.kobe);
    out.push({ match: h + ' v ' + a, score: done && done.score, shots: done && done.shots, hits: done && done.hits, sec: Math.round(steps / 60), ot: done && done.ot, so: done && done.shootout, kobeG: kobe ? kobe.g : '-' , final: !!done });
  }
  return out;
}, [N, process.env.DIFF || 'bantam']);
console.table(results);
const bad = results.filter(r => !r.final);
console.log('errors:', errors.length ? errors : 'none');
await browser.close();
if (bad.length || errors.length) process.exit(1);
