// Unit tests for core game rules and content rules. Run: npm test
const test = require('node:test');
const assert = require('node:assert');
const C = require('../js/core.js');
const D = require('../js/data.js');
const R = C.RINK;

test('goal is detected when the puck crosses the line inside the posts', () => {
  assert.strictEqual(C.checkGoal({ x: R.GX - 0.2, y: 0.2, z: 0.5 }, { x: R.GX + 0.2, y: 0.2, z: 0.5 }), 1);
  assert.strictEqual(C.checkGoal({ x: -R.GX + 0.2, y: 0.5, z: -1 }, { x: -R.GX - 0.2, y: 0.5, z: -1 }), -1);
});

test('no goal when wide, over the bar, or coming from behind the net', () => {
  assert.strictEqual(C.checkGoal({ x: R.GX - 0.2, y: 0.2, z: R.GW }, { x: R.GX + 0.2, y: 0.2, z: R.GW }), 0);
  assert.strictEqual(C.checkGoal({ x: R.GX - 0.2, y: 2, z: 0 }, { x: R.GX + 0.2, y: 2, z: 0 }), 0);
  assert.strictEqual(C.checkGoal({ x: R.GX + 0.4, y: 0.1, z: 0 }, { x: R.GX - 0.1, y: 0.1, z: 0 }), 0);
});

test('fast pucks are caught by sub-stepping the crossing', () => {
  // interpolated crossing point is inside the mouth even if endpoints are not
  assert.strictEqual(C.checkGoal({ x: R.GX - 1, y: 0.3, z: -0.5 }, { x: R.GX + 1, y: 0.3, z: 0.5 }), 1);
});

test('boards keep objects inside, including rounded corners', () => {
  const a = C.clampToRink(R.L + 5, 0, 0.2);
  assert.ok(a.hit && a.x <= R.L - 0.2 + 1e-9 && a.nx === -1);
  const c = C.clampToRink(R.L - 0.1, R.W - 0.1, 0.2);
  assert.ok(c.hit, 'corner should be rounded');
  const inside = C.clampToRink(0, 0, 0.2);
  assert.ok(!inside.hit);
});

test('bounce reflects velocity off a wall', () => {
  const v = C.bounce(-10, 0, 1, 0, 0.5);
  assert.strictEqual(v.vx, 5);
  const away = C.bounce(10, 0, 1, 0, 0.5);
  assert.strictEqual(away.vx, 10, 'moving away from the wall is unchanged');
});

test('net mouth is open for the puck but solid for skaters', () => {
  assert.strictEqual(C.netCollide(R.GX - 0.05, 0, R.PUCK_R, true).hit, false);
  assert.strictEqual(C.netCollide(R.GX - 0.05, 0, 0.5, false).hit, true);
  const back = C.netCollide(R.GX + R.GD + 0.1, 0, R.PUCK_R, true);
  assert.ok(back.hit && back.nx === 1, 'back of the net pushes the puck out the back');
  const inside = C.netCollide(R.GX + R.GD + 0.05, 0, R.PUCK_R, false);
  assert.ok(inside.hit);
});

test('pass target follows the stick direction', () => {
  const mates = [{ id: 'up', x: 0, z: -8 }, { id: 'down', x: 0, z: 8 }, { id: 'ahead', x: 10, z: 0 }];
  assert.strictEqual(C.choosePassTarget({ x: 0, z: 0 }, { x: 0, z: -1 }, mates, 1).id, 'up');
  assert.strictEqual(C.choosePassTarget({ x: 0, z: 0 }, { x: 0, z: 1 }, mates, 1).id, 'down');
  assert.strictEqual(C.choosePassTarget({ x: 0, z: 0 }, { x: 0, z: 0 }, mates, 1).id, 'ahead', 'no direction = up ice');
});

test('period flow: intermission, overtime, shootout, final', () => {
  assert.strictEqual(C.afterPeriod(1, 0, 0), 'intermission');
  assert.strictEqual(C.afterPeriod(2, 3, 1), 'intermission');
  assert.strictEqual(C.afterPeriod(3, 2, 2), 'overtime');
  assert.strictEqual(C.afterPeriod(3, 3, 2), 'final');
  assert.strictEqual(C.afterPeriod(4, 2, 2), 'shootout');
});

test('shootout ends as soon as one side cannot catch up', () => {
  assert.strictEqual(C.shootoutWinner(2, 0, 2, 2, 3), 'home');
  assert.strictEqual(C.shootoutWinner(1, 0, 1, 1, 3), null);
  assert.strictEqual(C.shootoutWinner(0, 2, 3, 2, 3), 'away');
  assert.strictEqual(C.shootoutWinner(1, 1, 3, 3, 3), null, 'tied after 3 goes to sudden death');
  assert.strictEqual(C.shootoutWinner(2, 1, 4, 4, 3), 'home');
});

test('Dream Team and the OMGHA roster are the only 99s', () => {
  assert.strictEqual(C.overall(D.KOBE.attrs), 99);
  for (const p of [D.KOBE, D.KORBIN, D.ROCCO]) assert.strictEqual(C.overall(p.attrs), 99, p.first + ' is 99');
  const dream = D.SPECIAL_TEAMS.find(t => t.id === 'dream');
  assert.deepStrictEqual(dream.roster.skaters.map(p => p.id), ['kobe', 'korbin', 'rocco']);
  const everyone = D.TEAMS.concat(D.SPECIAL_TEAMS).flatMap(t => t.roster.skaters.concat(t.roster.goalies)).filter(p => !D.DREAM_IDS.includes(p.id) && !p.omgha);
  assert.ok(everyone.length > 150);
  const omg = D.TEAMS.find(t => t.id === 'omgha').roster;
  assert.strictEqual(omg.skaters.length + omg.goalies.length, 16);
  for (const p of omg.skaters.concat(omg.goalies)) { assert.strictEqual(C.overall(p.attrs), 99, p.first + ' is 99'); assert.strictEqual(p.last, ''); }
  for (const p of everyone) assert.ok(C.overall(p.attrs) < 99, `${p.first} ${p.last} must be under 99 (only the Dream Team and OMGHA are 99)`);
  assert.strictEqual(D.KOBE.attrs.clutch, 100);
});

test('created players cannot reach 99 or exceed the competitive budget', () => {
  const a = {}; C.ATTRS.forEach(k => a[k] = 97);
  assert.strictEqual(C.validateCreated(a, 'casual').ok, true, 'casual max is 97');
  assert.strictEqual(C.validateCreated(a, 'competitive').ok, false, 'over budget');
  const b = {}; C.ATTRS.forEach(k => b[k] = 99);
  assert.strictEqual(C.validateCreated(b, 'casual').ok, false);
  const c = {}; C.ATTRS.forEach(k => c[k] = 80);
  assert.strictEqual(C.validateCreated(c, 'competitive').ok, true);
});

test('content: 32 associations, special teams and 250+ unique commentary lines', () => {
  assert.strictEqual(D.TEAMS.length, 32);
  assert.ok(D.TEAMS.find(t => t.id === 'omgha').rating === 99);
  for (const id of ['dream', 'crimson', 'leafbirds', 'dads', 'farm', 'allstars']) assert.ok(D.SPECIAL_TEAMS.find(t => t.id === id), id);
  assert.ok(D.COMMENTARY.__count >= 250, 'need 250+ lines, have ' + D.COMMENTARY.__count);
  const ids = new Set();
  for (const [k, lines] of Object.entries(D.COMMENTARY)) { if (k === '__count') continue; for (const l of lines) { assert.ok(!ids.has(l.id), 'dup ' + l.id); ids.add(l.id); } }
  for (const t of D.TEAMS) assert.ok(D.COMMENTARY['team_goal_' + t.id], 'team goal line for ' + t.id);
  for (const p of D.POWERUPS) assert.ok(D.COMMENTARY['pu_' + p.id], 'power-up line for ' + p.id);
  assert.strictEqual(D.ACHIEVEMENTS.length, 10);
});

test('crimson placeholders are clearly marked (no invented real players)', () => {
  const cr = D.SPECIAL_TEAMS.find(t => t.id === 'crimson');
  const others = cr.roster.skaters.filter(p => p.id !== 'kobe').concat(cr.roster.goalies);
  assert.ok(others.every(p => p.placeholder === true));
});

test('commentary picker avoids recent repeats', () => {
  const lines = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  for (let i = 0; i < 20; i++) assert.notStrictEqual(C.pickLine(lines, ['a', 'b']).id, 'a');
  assert.ok(C.pickLine(lines, ['a', 'b', 'c']), 'falls back when everything is recent');
  assert.strictEqual(C.fillTemplate('{player} scores for {team}', { player: 'Kobe', team: 'OMG' }), 'Kobe scores for OMG');
});

test('simulated bracket games always produce a winner', () => {
  const rnd = C.seededRandom(42);
  for (let i = 0; i < 200; i++) { const [a, b] = C.simGame(90, 85, rnd); assert.notStrictEqual(a, b); }
});
