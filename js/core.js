/* State of Hockey — core rules & math.
   Pure functions only (no DOM, no Three.js) so they can be unit-tested in Node.
   Coordinates: rink lies on the X/Z plane, X runs end to end, Z side to side, Y is up. */
(function (root) {
  'use strict';

  const RINK = {
    L: 30,      // half length (boards at x = ±L)
    W: 13,      // half width  (boards at z = ±W)
    R: 7,       // corner radius
    GX: 25,     // goal line x
    GW: 3.8,    // goal mouth width (arcade-sized)
    GH: 1.45,   // crossbar height
    GD: 1.3,    // net depth
    BLUE: 8,    // blue lines at ±BLUE
    PUCK_R: 0.16
  };

  const R0 = RINK;

  // Keep a circle of radius `rad` inside the rounded-rectangle boards.
  // Returns new position plus the inward wall normal if it touched.
  function clampToRink(x, z, rad) {
    const L = RINK.L - rad, W = RINK.W - rad, R = Math.max(0.01, RINK.R - rad);
    const cx = L - R, cz = W - R;
    const ax = Math.abs(x), az = Math.abs(z);
    let hit = false, nx = 0, nz = 0;
    if (ax > cx && az > cz) {
      const dx = ax - cx, dz = az - cz, d = Math.hypot(dx, dz);
      if (d > R) {
        hit = true;
        nx = -(dx / d) * Math.sign(x);
        nz = -(dz / d) * Math.sign(z);
        const k = R / d;
        x = Math.sign(x) * (cx + dx * k);
        z = Math.sign(z) * (cz + dz * k);
      }
    } else {
      if (ax > L) { hit = true; nx = -Math.sign(x); x = Math.sign(x) * L; }
      if (az > W) { hit = true; nz = -Math.sign(z); z = Math.sign(z) * W; }
    }
    return { x, z, nx, nz, hit };
  }

  // Reflect a velocity off a wall with inward normal n and restitution e.
  function bounce(vx, vz, nx, nz, e) {
    const d = vx * nx + vz * nz;
    if (d >= 0) return { vx, vz };
    return { vx: vx - (1 + e) * d * nx, vz: vz - (1 + e) * d * nz };
  }

  // Did the puck cross a goal line into a net this step?
  // Returns +1 (net at +x), -1 (net at -x) or 0.
  function checkGoal(prev, cur) {
    for (const side of [1, -1]) {
      const gx = side * RINK.GX;
      const before = (prev.x - gx) * side; // negative = in front of the line
      const after = (cur.x - gx) * side;
      if (before < 0 && after >= 0) {
        const t = before / (before - after);
        const z = prev.z + (cur.z - prev.z) * t;
        const y = (prev.y || 0) + ((cur.y || 0) - (prev.y || 0)) * t;
        if (Math.abs(z) < RINK.GW / 2 - RINK.PUCK_R * 0.5 && y < RINK.GH) return side;
      }
    }
    return 0;
  }

  // Each net is a box behind the goal line. For skaters it is solid. For the puck
  // (openFront = true) the mouth is open: a puck in the mouth is either crossing the
  // line (a goal, detected by checkGoal) or already inside, where it is kept.
  function netCollide(x, z, rad, openFront) {
    for (const side of [1, -1]) {
      const x0 = side > 0 ? R0.GX : -R0.GX - R0.GD;
      const x1 = side > 0 ? R0.GX + R0.GD : -R0.GX;
      const hw = R0.GW / 2 + 0.06;
      if (!(x > x0 - rad && x < x1 + rad && z > -hw - rad && z < hw + rad)) continue;
      const depth = (x - side * R0.GX) * side; // >0 behind the goal line
      if (openFront && Math.abs(z) < hw - rad * 0.5) {
        if (depth <= 0) return { x, z, nx: 0, nz: 0, hit: false };      // in front of the mouth: open
        if (depth > R0.GD) {                                             // behind the back of the net
          return { x: side * (R0.GX + R0.GD + rad), z, nx: side, nz: 0, hit: true };
        }
        // inside the net: keep it in
        let nx = 0, nz = 0, hit = false;
        const back = side * (R0.GX + R0.GD - rad);
        if ((x - back) * side > 0) { x = back; nx = -side; hit = true; }
        const zl = hw - 0.06 - rad;
        if (Math.abs(z) > zl) { z = Math.sign(z) * zl; nz = -Math.sign(z); hit = true; }
        return { x, z, nx, nz, hit };
      }
      const pens = [
        { d: (x1 + rad) - x, nx: 1, nz: 0 },
        { d: x - (x0 - rad), nx: -1, nz: 0 },
        { d: z - (-hw - rad), nx: 0, nz: -1 },
        { d: (hw + rad) - z, nx: 0, nz: 1 }
      ];
      pens.sort((a, b) => a.d - b.d);
      const p = pens[0];
      return { x: x + p.nx * p.d, z: z + p.nz * p.d, nx: p.nx, nz: p.nz, hit: true };
    }
    return { x, z, nx: 0, nz: 0, hit: false };
  }

  function insideNet(x, z, side) {
    const RINK = R0;
    const x0 = side > 0 ? RINK.GX : -RINK.GX - RINK.GD;
    const x1 = side > 0 ? RINK.GX + RINK.GD : -RINK.GX;
    return x > x0 && x < x1 && Math.abs(z) < RINK.GW / 2;
  }

  // Pick the best teammate to pass to, based on the stick direction.
  // dir: {x,z} (may be zero), from: {x,z}, mates: [{x,z,id, open}]
  function choosePassTarget(from, dir, mates, attackSide) {
    let dx = dir.x, dz = dir.z, dl = Math.hypot(dx, dz);
    if (dl < 0.2) { dx = attackSide; dz = 0; dl = 1; }
    dx /= dl; dz /= dl;
    let best = null, bestScore = -Infinity;
    for (const m of mates) {
      const tx = m.x - from.x, tz = m.z - from.z, d = Math.hypot(tx, tz);
      if (d < 1) continue;
      const align = (tx * dx + tz * dz) / d;          // -1..1
      const forward = (tx * attackSide) / d * 0.25;    // slight bias up ice
      const score = align * 2 + forward - d / 45 + (m.open || 0) * 0.4;
      if (score > bestScore) { bestScore = score; best = m; }
    }
    return best;
  }

  // What happens when a period's clock hits zero.
  function afterPeriod(period, home, away, opts) {
    const periods = (opts && opts.periods) || 3;
    if (period < periods) return 'intermission';
    if (period === periods) return home === away ? 'overtime' : 'final';
    // overtime finished without a goal
    return home === away ? 'shootout' : 'final';
  }

  // Shootout is over when one side can't catch up (best of `rounds`, then sudden death).
  function shootoutWinner(h, a, hTaken, aTaken, rounds) {
    rounds = rounds || 3;
    if (hTaken <= rounds && aTaken <= rounds) {
      const hLeft = rounds - hTaken, aLeft = rounds - aTaken;
      if (h > a + aLeft) return 'home';
      if (a > h + hLeft) return 'away';
      if (hTaken === rounds && aTaken === rounds && h !== a) return h > a ? 'home' : 'away';
      return null;
    }
    if (hTaken === aTaken && h !== a) return h > a ? 'home' : 'away';
    return null;
  }

  const ATTRS = ['speed', 'accel', 'hands', 'wrist', 'slap', 'pass', 'accuracy', 'iq', 'check', 'agility'];

  function overall(a) {
    if (typeof a.overall === 'number') return a.overall;
    let s = 0;
    for (const k of ATTRS) s += (a[k] || 70);
    return Math.round(s / ATTRS.length);
  }

  // Created players: competitive mode spends a budget; casual mode is capped
  // so nobody can match the official superstar.
  const BUDGET = { competitive: 820, perAttrMin: 50, perAttrMax: 97, casualCap: 97 };
  function budgetUsed(a) { let s = 0; for (const k of ATTRS) s += (a[k] || 0); return s; }
  function validateCreated(a, mode) {
    for (const k of ATTRS) {
      const v = a[k] || 0;
      if (v < BUDGET.perAttrMin || v > BUDGET.perAttrMax) return { ok: false, why: k + ' out of range' };
    }
    if (mode === 'competitive' && budgetUsed(a) > BUDGET.competitive) return { ok: false, why: 'over budget' };
    if (overall(a) >= 99) return { ok: false, why: '99 is reserved for the Dream Team' };
    return { ok: true };
  }

  // Commentary picker: avoids lines used recently.
  function pickLine(lines, recent, rnd) {
    rnd = rnd || Math.random;
    if (!lines || !lines.length) return null;
    const fresh = lines.filter(l => !recent.includes(l.id));
    const pool = fresh.length ? fresh : lines;
    return pool[Math.floor(rnd() * pool.length) % pool.length];
  }

  function fillTemplate(text, vars) {
    return text.replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? vars[k] : m));
  }

  // Simulate a game between two ratings (for tournament brackets).
  function simGame(rA, rB, rnd) {
    rnd = rnd || Math.random;
    const goals = r => { let g = 0; for (let i = 0; i < 6; i++) if (rnd() < 0.28 + (r - 85) * 0.012) g++; return g; };
    let a = goals(rA), b = goals(rB);
    if (a === b) { if (rnd() < 0.5 + (rA - rB) * 0.03) a++; else b++; }
    return [a, b];
  }

  function seededRandom(seed) {
    let s = seed >>> 0 || 1;
    return function () { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; };
  }

  const Core = { RINK, clampToRink, bounce, checkGoal, netCollide, insideNet, choosePassTarget,
    afterPeriod, shootoutWinner, ATTRS, overall, BUDGET, budgetUsed, validateCreated,
    pickLine, fillTemplate, simGame, seededRandom };

  if (typeof module !== 'undefined' && module.exports) module.exports = Core;
  else (root.SOH = root.SOH || {}).Core = Core;
})(typeof window !== 'undefined' ? window : globalThis);
