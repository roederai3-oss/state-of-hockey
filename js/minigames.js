// Intermission mini-games: Chuck-a-Puck, Shoot for a Pizza, Clean the Ice, Jumbotron Puck Race.
// Plain 2D canvas drawn over the 3D game. Players can always skip straight back to the game.
(function () {
  'use strict';
  const SOH = window.SOH = window.SOH || {};
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const FONT = 'Bungee, Impact, sans-serif';
  const sfx = (n, a) => { try { const S = SOH.Sfx; if (S && S[n]) S[n](a); } catch (e) { /* sound is optional */ } };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const LIST = [
    { id: 'chuck', icon: '🎯', name: 'Chuck-a-Puck', desc: 'From the stands, toss your puck closest to the center-ice target.' },
    { id: 'pizza', icon: '🍕', name: 'Shoot for a Pizza', desc: 'Shoot from center ice through the tiny slot. Make it and the section gets pizza!' },
    { id: 'zamboni', icon: '🧊', name: 'Clean the Ice', desc: 'Drive the Zamboni and clean as much ice as you can.' },
    { id: 'race', icon: '🏁', name: 'Jumbotron Puck Race', desc: 'Pick a puck, then tap CHEER to help it win.' }
  ];

  // ---------- personal bests (this device only) ----------
  const BEST_KEY = 'soh-mini-v1';
  let best = {};
  try { best = JSON.parse(localStorage.getItem(BEST_KEY) || '{}') || {}; } catch (e) { best = {}; }
  function setBest(id, v) {
    const isNew = v > (best[id] || 0);
    if (isNew) { best[id] = v; try { localStorage.setItem(BEST_KEY, JSON.stringify(best)); } catch (e) { /* storage full */ } }
    return isNew && v > 0;
  }
  function bestText(id) {
    const b = best[id]; if (!b) return '';
    return id === 'chuck' ? `Best: ${b} pts` : id === 'pizza' ? `Best: ${b} pizza${b > 1 ? 's' : ''}` : id === 'zamboni' ? `Best: ${b}% clean` : `Wins: ${b}`;
  }

  // ---------- shared drawing helpers ----------
  let root, cv, ctx, W = 0, H = 0, dpr = 1, cur = null, raf = 0, last = 0, opts = {}, earned = 0, isOpen = false, cardT = 0, bgCrowd = null;
  const $m = id => document.getElementById(id);

  // Simple perspective camera: x = left/right, y = up, z = away from the viewer.
  function cam(camZ, camH, F, cx, hor) {
    return (x, y, z) => { const s = F / Math.max(0.3, z - camZ); return [cx + x * s, hor + (camH - y) * s, s]; };
  }
  function rrect(x0, z0, x1, z1, r, seg) {
    const pts = [];
    const cs = [[x1 - r, z1 - r, 0], [x0 + r, z1 - r, Math.PI / 2], [x0 + r, z0 + r, Math.PI], [x1 - r, z0 + r, 1.5 * Math.PI]];
    for (const [cx, cz, a0] of cs) for (let i = 0; i <= seg; i++) { const a = a0 + i / seg * Math.PI / 2; pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); }
    return pts;
  }
  function polyPath(P, pts, y) {
    ctx.beginPath();
    pts.forEach(([x, z], i) => { const p = P(x, y, z); if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); });
    ctx.closePath();
  }
  function quad(P, x0, z0, x1, z1, col) { polyPath(P, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], 0.01); ctx.fillStyle = col; ctx.fill(); }
  function disc(P, cx, cz, r, col) { const pts = []; for (let i = 0; i < 40; i++) { const a = i / 40 * TAU; pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); } polyPath(P, pts, 0.01); ctx.fillStyle = col; ctx.fill(); }
  function ring(P, cx, cz, r, col, w) { disc(P, cx, cz, r, col); const pts = []; for (let i = 0; i < 40; i++) { const a = i / 40 * TAU; pts.push([cx + Math.cos(a) * (r - w), cz + Math.sin(a) * (r - w)]); } polyPath(P, pts, 0.012); ctx.fillStyle = '#eaf4fb'; ctx.fill(); }
  function puckAt(P, x, y, z, r, col, shadow) {
    if (shadow && y > 0.05) { const s = P(x, 0, z); ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.ellipse(s[0], s[1], r * s[2], r * s[2] * 0.4, 0, 0, TAU); ctx.fill(); }
    const p = P(x, y, z), rx = Math.max(2, r * p[2]), ry = rx * 0.45;
    ctx.fillStyle = '#111'; ctx.beginPath(); ctx.ellipse(p[0], p[1] + ry * 0.5, rx, ry, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(p[0], p[1], rx, ry, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 1; ctx.stroke();
  }
  function text(t, x, y, size, col, align, stroke) {
    ctx.font = `${size}px ${FONT}`; ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
    if (stroke !== false) { ctx.lineWidth = Math.max(3, size / 6); ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.strokeText(t, x, y); }
    ctx.fillStyle = col || '#fff'; ctx.fillText(t, x, y);
  }
  function rect(x, y, w, h, r, col) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); if (col) { ctx.fillStyle = col; ctx.fill(); } }

  const SHIRTS = ['#b0122b', '#d1122f', '#111111', '#f2c230', '#2f7de1', '#ffffff', '#7a003c', '#2e5c8a', '#0f8a4a', '#ff7b00'];
  const SKINS = ['#f2c9a5', '#eec19b', '#d9a47a', '#a8754f', '#6b4a33', '#f6d3b3'];
  const pick = a => a[Math.floor(Math.random() * a.length)];
  function makeCrowd(n, gap) {
    const c = [];
    while (c.length < n) { const u = Math.random(); if (gap && u > 0.36 && u < 0.64) continue; c.push({ u, v: Math.random(), c: pick(SHIRTS), k: pick(SKINS), hat: Math.random() < 0.3 ? pick(SHIRTS) : null, ph: Math.random() * TAU }); }
    return c.sort((a, b) => a.v - b.v);
  }
  function drawCrowd(crowd, x0, y0, w, h, size, time, excite) {
    for (const f of crowd) {
      const x = x0 + f.u * w, y = y0 + f.v * h, r = size * (0.75 + f.v * 0.5);
      const bob = Math.max(0, Math.sin(time * 7 + f.ph)) * Math.min(1, excite) * r * 0.9;
      ctx.fillStyle = f.c; ctx.beginPath(); ctx.ellipse(x, y + r * 1.3 - bob, r * 1.15, r * 1.25, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = f.k; ctx.beginPath(); ctx.arc(x, y - bob, r * 0.75, 0, TAU); ctx.fill();
      if (f.hat) { ctx.fillStyle = f.hat; ctx.beginPath(); ctx.arc(x, y - bob - r * 0.15, r * 0.8, Math.PI, TAU); ctx.fill(); }
      if (excite > 0.3 && Math.sin(f.ph * 3) > 0.6) { ctx.strokeStyle = f.k; ctx.lineWidth = r * 0.45; ctx.beginPath(); ctx.moveTo(x + r * 0.9, y + r - bob); ctx.lineTo(x + r * 1.3, y - r * 1.2 - bob); ctx.stroke(); }
    }
  }
  function drawBackdrop() {
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0b0f16'); g.addColorStop(1, '#1d2735');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    if (!bgCrowd) bgCrowd = makeCrowd(220);
    ctx.globalAlpha = 0.35; drawCrowd(bgCrowd, 0, 10, W, H - 20, Math.max(6, H / 40), performance.now() / 1000, 0.4); ctx.globalAlpha = 1;
  }
  function popsDraw(pops, dt) {
    for (const p of pops) { p.t += dt; const a = clamp(1.6 - p.t, 0, 1); if (a <= 0) continue; ctx.globalAlpha = a; text(p.text, p.x, p.y - p.t * 30, p.size || 26, p.col || '#fff'); ctx.globalAlpha = 1; }
  }

  // ======================================================================
  // 1) CHUCK-A-PUCK: you're in the stands, toss foam pucks at center ice.
  // ======================================================================
  function makeChuck() {
    const G = { tip: 'Drag DOWN and let go to toss your puck, like a slingshot. Closest to the center dot wins!', done: false };
    const crowdFar = makeCrowd(300), crowdNear = makeCrowd(18, true);
    const OUT = rrect(-30, 0, 30, 26, 7, 8);
    let P, F, time = 0, excite = 0, thrown = 0, total = 0, closest = 99, aiming = null, active = null;
    const pucks = [], pops = [];
    const decoys = Array.from({ length: 16 }, () => rand(0.3, 4));
    const START = { x: 0, y: 6, z: -5 };
    function setup() { F = Math.min(W * 0.3, H * 0.64); P = cam(-11, 11, F, W / 2, H * 0.86 - F); }
    setup(); G.resize = setup;

    function launch(p, ang, mine, x0) {
      const v = 3 + p * 14;
      const k = { x: x0 || START.x, y: START.y, z: START.z, vx: v * Math.sin(ang), vz: v * Math.cos(ang), vy: 5 + p * 3, mine, state: 'fly', col: mine ? '#f2c230' : pick(['#d1122f', '#2f7de1', '#ffffff', '#ff7b00']) };
      pucks.push(k); return k;
    }
    function step(k, dt) {
      if (k.state === 'fly') {
        k.vy -= 12 * dt; k.x += k.vx * dt; k.y += k.vy * dt; k.z += k.vz * dt;
        if (k.z > 26 && k.vz > 0 && k.y < 3) { k.z = 26; k.vz *= -0.3; if (k.mine) sfx('glass'); }
        if (k.y <= 0) {
          if (k.z < 0 || Math.abs(k.x) > 30) { k.state = 'out'; k.y = 0; return; }
          k.y = 0;
          if (k.vy < -4) { k.vy = -k.vy * 0.22; k.vx *= 0.6; k.vz *= 0.6; if (k.mine) sfx('stick', 0.4); }
          else { k.vy = 0; k.state = 'slide'; k.vx *= 0.8; k.vz *= 0.8; }
        }
      } else if (k.state === 'slide') {
        const sp = Math.hypot(k.vx, k.vz);
        if (sp < 0.06) { k.state = 'rest'; k.vx = k.vz = 0; return; }
        const ns = Math.max(0, sp - 3.5 * dt); k.vx *= ns / sp; k.vz *= ns / sp;
        k.x += k.vx * dt; k.z += k.vz * dt;
        if (k.z > 25.6) { k.z = 25.6; k.vz = -Math.abs(k.vz) * 0.5; }
        if (k.z < 0.4) { k.z = 0.4; k.vz = Math.abs(k.vz) * 0.5; }
        if (Math.abs(k.x) > 29.6) { k.x = Math.sign(k.x) * 29.6; k.vx *= -0.5; }
      }
    }
    function aimVals() {
      const dx = aiming.x - aiming.x0, dy = aiming.y - aiming.y0;
      const p = clamp(Math.hypot(dx, dy) / (Math.min(W, H) * 0.6), 0, 1) * (dy > 0 ? 1 : 0.3);
      return { p, ang: clamp(Math.atan2(-dx, Math.max(dy, 1)), -0.6, 0.6) };
    }
    G.down = (x, y) => { if (active || thrown >= 3 || time < 0.6) return; aiming = { x0: x, y0: y, x, y }; };
    G.move = (x, y) => { if (aiming) { aiming.x = x; aiming.y = y; } };
    G.up = () => {
      if (!aiming) return; const a = aimVals(); aiming = null;
      if (a.p > 0.06) { active = launch(a.p, a.ang, true); thrown++; sfx('pass'); }
    };
    G.info = () => `Puck ${Math.min(3, thrown + (active ? 0 : 1))}/3 · ${total} pts`;
    G.update = dt => {
      time += dt; excite = Math.max(0, excite - dt * 0.6);
      decoys.forEach((t, i) => { if (t !== null && time >= t) { decoys[i] = null; launch(rand(0.2, 0.85), rand(-0.35, 0.35), false, rand(-16, 16)); } });
      for (const k of pucks) step(k, dt);
      if (active && (active.state === 'rest' || active.state === 'out')) {
        const sp = P(active.x, 0.5, Math.max(0, active.z));
        let pts = 0, label;
        if (active.state === 'out') { label = 'Into the crowd!'; sfx('groan'); }
        else {
          const d = Math.hypot(active.x, active.z - 13); closest = Math.min(closest, d);
          pts = d <= 0.6 ? 100 : d <= 1.6 ? 50 : d <= 3 ? 25 : d <= 4.5 ? 10 : 0;
          label = pts === 100 ? 'BULLSEYE! +100' : pts ? '+' + pts : 'Missed the target';
          if (pts >= 50) { sfx('powerup'); sfx('cheer', 1); excite = 2; } else if (pts) sfx('click');
        }
        total += pts; pops.push({ text: label, x: sp[0], y: Math.max(60, sp[1] - 20), t: 0, col: pts >= 50 ? '#f2c230' : '#fff' });
        active = null;
        if (thrown >= 3) {
          G.done = true;
          const isBest = setBest('chuck', total);
          G.result = { icon: '🎯', title: total >= 100 ? 'Chuck-a-Puck Champ!' : total ? 'Nice tossing!' : 'Tough crowd!',
            text: `${total} points` + (closest < 40 ? ` · closest puck was ${(closest * 3.28).toFixed(1)} ft from the dot` : ''), pucks: Math.max(2, Math.min(30, Math.round(total / 10))), best: isBest };
        }
      }
    };
    G.draw = () => {
      const farTop = P(0, 3.2, 26)[1];
      const g = ctx.createLinearGradient(0, 0, 0, farTop); g.addColorStop(0, '#0b0f16'); g.addColorStop(1, '#232f40');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      drawCrowd(crowdFar, -10, 6, W + 20, farTop - 18, Math.max(4, farTop / 16), time, excite);
      // far glass + boards + ice
      polyPath(P, OUT, 3.2); ctx.fillStyle = 'rgba(200,230,255,.10)'; ctx.fill();
      polyPath(P, OUT, 1.1); ctx.fillStyle = '#dde5ec'; ctx.fill();
      polyPath(P, OUT, 0.15); ctx.fillStyle = '#f2c230'; ctx.fill();
      polyPath(P, OUT, 0); ctx.fillStyle = '#eaf4fb'; ctx.fill();
      quad(P, -0.25, 0, 0.25, 26, '#d1122f');
      quad(P, -7.8, 0, -7.4, 26, '#2f7de1'); quad(P, 7.4, 0, 7.8, 26, '#2f7de1');
      ring(P, 0, 13, 4.5, '#2f7de1', 0.15);
      disc(P, 0, 13, 3, '#d1122f'); disc(P, 0, 13, 2.3, '#ffffff'); disc(P, 0, 13, 1.6, '#d1122f'); disc(P, 0, 13, 1.0, '#ffffff'); disc(P, 0, 13, 0.6, '#f2c230');
      // pucks, far ones first
      pucks.filter(k => k.state !== 'out').sort((a, b) => b.z - a.z).forEach(k => puckAt(P, k.x, k.y, k.z, 0.55, k.col, true));
      // near boards and glass
      const nb = P(0, 0, 0)[1], nt = P(0, 1.1, 0)[1], ng = P(0, 2.6, 0)[1];
      ctx.fillStyle = 'rgba(200,230,255,.07)'; ctx.fillRect(0, ng, W, nt - ng);
      ctx.fillStyle = '#f5f7fa'; ctx.fillRect(0, nt, W, nb - nt);
      ctx.fillStyle = '#f2c230'; ctx.fillRect(0, nb - (nb - nt) * 0.22, W, (nb - nt) * 0.22);
      ctx.fillStyle = '#151b24'; ctx.fillRect(0, nb, W, H - nb);
      drawCrowd(crowdNear, -20, nb + 6, W + 40, Math.max(10, H - nb - 10), Math.max(10, H / 22), time, excite);
      // your hand with a puck, ready to toss
      if (!active && thrown < 3 && !G.done) {
        const hx = W / 2 + (aiming ? clamp(aiming.x - aiming.x0, -60, 60) : 0), hy = H - 26 + (aiming ? clamp(aiming.y - aiming.y0, 0, 60) * 0.4 : 0);
        ctx.fillStyle = '#f2c9a5'; ctx.beginPath(); ctx.arc(hx, hy, 26, 0, TAU); ctx.fill();
        ctx.fillStyle = '#f2c230'; ctx.beginPath(); ctx.ellipse(hx, hy - 18, 24, 10, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = '#0006'; ctx.lineWidth = 2; ctx.stroke();
      }
      // aim guide: a dotted arc for the first part of the flight, and a power bar
      if (aiming) {
        const a = aimVals();
        if (a.p > 0.06) {
          const v = 3 + a.p * 14; let x = 0, y = START.y, z = START.z, vx = v * Math.sin(a.ang), vz = v * Math.cos(a.ang), vy = 5 + a.p * 3; const pts = [];
          for (let i = 0; i < 200 && y > 0; i++) { vy -= 12 / 60; x += vx / 60; y += vy / 60; z += vz / 60; pts.push(P(x, y, z)); }
          ctx.fillStyle = '#fff'; pts.slice(0, Math.ceil(pts.length * 0.5)).forEach((p, i) => { if (i % 4 === 0) { ctx.beginPath(); ctx.arc(p[0], p[1], 3, 0, TAU); ctx.fill(); } });
        }
        const bx = W - 34, by = H * 0.3, bh = H * 0.45;
        rect(bx, by, 16, bh, 8, '#000a'); rect(bx, by + bh * (1 - a.p), 16, bh * a.p, 8, a.p > 0.8 ? '#ff5470' : '#69f0ae');
        text('POWER', bx + 8, by - 12, 11, '#fff');
      }
      // jumbotron
      const jw = Math.min(280, W * 0.38), jx = W / 2 - jw / 2;
      rect(jx, 6, jw, 44, 8, '#05070b'); ctx.strokeStyle = '#3a4454'; ctx.lineWidth = 3; ctx.stroke();
      text('CHUCK-A-PUCK', W / 2, 20, 14, '#f2c230', 'center', false);
      text(`TOTAL ${total} PTS`, W / 2, 38, 12, '#69f0ae', 'center', false);
      popsDraw(pops, 1 / 60);
    };
    return G;
  }

  // ======================================================================
  // 2) SHOOT FOR A PIZZA: from center ice, through a tiny slot in a board.
  // ======================================================================
  function makePizza() {
    const G = { tip: 'Tap once to lock your aim, tap again to pick your power. Get it through the slot!', done: false };
    const BZ = 27, BW = 2.2, BH = 1.5, SW = 0.42, SH = 0.32, PR = 0.13;
    const crowd = makeCrowd(260);
    let P, F, time = 0, phase = 'aim', aimT = rand(0, 3), powT = 0, aim = 0, pow = 0, puck = null, shot = 0, made = 0, close = 0, wait = 0, excite = 0, msg = '';
    const pops = [];
    function setup() { F = Math.min(H * 1.55, W * 0.9); P = cam(-4, 1.6, F, W / 2, H * 0.88 - 1.6 * F / 4); }
    setup(); G.resize = setup;
    function outline() { // far half of the rink, as seen from center ice
      const pts = [[-13, -2], [-13, 22]];
      for (let i = 0; i <= 10; i++) { const a = Math.PI - i / 10 * Math.PI / 2; pts.push([-5 + Math.cos(a) * 8, 22 + Math.sin(a) * 8]); }
      for (let i = 0; i <= 10; i++) { const a = Math.PI / 2 - i / 10 * Math.PI / 2; pts.push([5 + Math.cos(a) * 8, 22 + Math.sin(a) * 8]); }
      pts.push([13, 22], [13, -2]); return pts;
    }
    const RINK = outline();
    function tap() {
      if (G.done || time < 0.5) return;
      if (phase === 'aim') { phase = 'power'; powT = 0; sfx('click'); }
      else if (phase === 'power') {
        phase = 'fly'; shot++;
        const v = 4 + pow * 22;
        let vx = v * Math.sin(aim) + rand(-0.04, 0.04);
        if (pow > 0.85) vx += rand(-1, 1) * (pow - 0.85) * 5;
        puck = { x: 0, z: 0, vx, vz: v * Math.cos(aim), gone: false };
        sfx(pow > 0.6 ? 'slap' : 'stick');
      }
    }
    G.down = tap; G.key = (c, d) => { if (d && (c === 'Space' || c === 'Enter')) tap(); };
    G.info = () => `Shot ${Math.min(3, shot + (phase === 'aim' || phase === 'power' ? 1 : 0))}/3 · 🍕 ${made}`;
    function result(text, col, good) { msg = text; wait = 1.7; const sp = P(puck ? puck.x : 0, 1.2, BZ); pops.push({ text, x: sp[0], y: sp[1] - 30, t: 0, col, size: good ? 34 : 26 }); }
    G.update = dt => {
      time += dt; excite = Math.max(0, excite - dt * 0.5);
      if (phase === 'aim') { aimT += dt; aim = 0.085 * Math.sin(aimT * 2.1); }
      else if (phase === 'power') { powT += dt; pow = 0.5 - 0.5 * Math.cos(powT * 3.6); }
      else if (phase === 'fly' && puck) {
        const sp = Math.hypot(puck.vx, puck.vz);
        const ns = Math.max(0, sp - 1.4 * dt); if (sp > 0) { puck.vx *= ns / sp; puck.vz *= ns / sp; }
        puck.x += puck.vx * dt; puck.z += puck.vz * dt;
        if (!msg) {
          if (puck.z >= BZ - PR && puck.vz > 0 && !puck.passed) {
            if (Math.abs(puck.x) <= SW - PR) { puck.passed = 'in'; made++; result('PIZZA!', '#f2c230', true); sfx('horn', 'goal'); sfx('cheer', 3); excite = 3; }
            else if (Math.abs(puck.x) <= BW + PR) {
              puck.z = BZ - PR; puck.vz = -puck.vz * 0.3; puck.vx *= 0.5; sfx('post');
              if (Math.abs(puck.x) < SW + 0.5) { close++; result('SO CLOSE!', '#ff9f43'); sfx('groan'); } else result('CLANK!', '#fff');
            } else { puck.passed = 'wide'; result('WIDE!', '#fff'); }
          } else if (ns < 0.05) result('TOO SOFT!', '#8fd3ff');
        }
        if (puck.passed === 'in' && puck.z > BZ + 0.5) puck.gone = true;
        if (puck.z > 29.7) { puck.z = 29.7; puck.vz = -Math.abs(puck.vz) * 0.4; sfx('boards', 2); }
        if (msg) { wait -= dt; if (wait <= 0) {
          msg = ''; puck = null;
          if (shot >= 3) {
            phase = 'end'; G.done = true; const isBest = setBest('pizza', made);
            G.result = { icon: '🍕', title: made ? 'PIZZA PARTY!' : close ? 'So close!' : 'No pizza this time', text: `${made} of 3 through the slot` + (made ? ' · the whole section gets pizza!' : ''), pucks: 2 + made * 30 + close * 3, best: isBest };
          } else { phase = 'aim'; aimT = rand(0, 3); }
        } }
      }
    };
    G.draw = () => {
      const top = P(0, 3, 30)[1];
      const g = ctx.createLinearGradient(0, 0, 0, top); g.addColorStop(0, '#0b0f16'); g.addColorStop(1, '#232f40');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      drawCrowd(crowd, -10, 4, W + 20, Math.max(20, top - 10), Math.max(4, top / 12), time, excite);
      polyPath(P, RINK, 3); ctx.fillStyle = 'rgba(200,230,255,.10)'; ctx.fill();
      polyPath(P, RINK, 1.1); ctx.fillStyle = '#dde5ec'; ctx.fill();
      polyPath(P, RINK, 0.15); ctx.fillStyle = '#f2c230'; ctx.fill();
      polyPath(P, RINK, 0); ctx.fillStyle = '#eaf4fb'; ctx.fill();
      quad(P, -13, -0.25, 13, 0.25, '#d1122f');
      quad(P, -13, 7.4, 13, 7.8, '#2f7de1');
      quad(P, -11, BZ - 0.05, 11, BZ + 0.05, '#d1122f');
      const cr = []; for (let i = 0; i <= 16; i++) { const a = Math.PI + i / 16 * Math.PI; cr.push([Math.cos(a) * 1.8, BZ + Math.sin(a) * 1.8]); } polyPath(P, cr, 0.01); ctx.fillStyle = '#8fd3ff'; ctx.fill();
      // aim line to the board
      if (phase === 'aim' || phase === 'power') {
        const ex = Math.tan(aim) * BZ, inSlot = Math.abs(ex) <= SW - PR;
        ctx.strokeStyle = inSlot ? '#69f0ae' : 'rgba(255,255,255,.8)'; ctx.lineWidth = 2; ctx.setLineDash([6, 8]);
        const a0 = P(0, 0.02, 0.5), a1 = P(ex, 0.02, BZ); ctx.beginPath(); ctx.moveTo(a0[0], a0[1]); ctx.lineTo(a1[0], a1[1]); ctx.stroke(); ctx.setLineDash([]);
      }
      // puck behind the board (went through the slot) is hidden by the board, so draw it first
      if (puck && !puck.gone && puck.z > BZ) puckAt(P, puck.x, 0, puck.z, PR, '#111');
      // the plywood board with the slot
      const b0 = P(-BW, 0, BZ), b1 = P(BW, BH, BZ);
      rect(b0[0], b1[1], b1[0] - b0[0], b0[1] - b1[1], 2, '#c89b5c'); ctx.strokeStyle = '#7a5a30'; ctx.lineWidth = 2; ctx.stroke();
      const s0 = P(-SW, 0, BZ), s1 = P(SW, SH, BZ); ctx.fillStyle = '#05070b'; ctx.fillRect(s0[0], s1[1], s1[0] - s0[0], s0[1] - s1[1]);
      const bm = P(0, BH * 0.62, BZ); text('🍕', bm[0], bm[1], Math.max(10, (b0[1] - b1[1]) * 0.45), '#fff', 'center', false);
      if (puck && !puck.gone && puck.z <= BZ) puckAt(P, puck.x, 0, puck.z, PR, '#111');
      else if (!puck && phase !== 'end') puckAt(P, 0, 0, 0, PR, '#111');
      // the shooter's stick blade at the puck
      if (phase === 'aim' || phase === 'power') { const s = P(-0.25, 0, -0.2); ctx.strokeStyle = '#222'; ctx.lineWidth = Math.max(3, s[2] * 0.08); ctx.beginPath(); ctx.moveTo(s[0] - s[2] * 0.4, s[1] + s[2] * 1.2); ctx.lineTo(s[0], s[1]); ctx.lineTo(s[0] + s[2] * 0.25, s[1] + s[2] * 0.02); ctx.stroke(); }
      // SLOT CAM: a close-up of the board on the jumbotron
      const cw = Math.min(200, W * 0.27), ch = cw * 0.55, cx0 = W - cw - 14, cy0 = 54;
      rect(cx0 - 4, cy0 - 4, cw + 8, ch + 8, 8, '#05070b');
      ctx.save(); rect(cx0, cy0, cw, ch, 6); ctx.clip();
      ctx.fillStyle = '#eaf4fb'; ctx.fillRect(cx0, cy0, cw, ch);
      const sx = x => cx0 + cw / 2 + x / 2.6 * cw / 2, sy = y => cy0 + ch * 0.85 - y / 1.9 * ch * 0.8;
      ctx.fillStyle = '#c89b5c'; ctx.fillRect(sx(-BW), sy(BH), sx(BW) - sx(-BW), sy(0) - sy(BH));
      ctx.fillStyle = '#05070b'; ctx.fillRect(sx(-SW), sy(SH), sx(SW) - sx(-SW), sy(0) - sy(SH));
      if (phase === 'aim' || phase === 'power') { const ex = Math.tan(aim) * BZ; ctx.fillStyle = Math.abs(ex) <= SW - PR ? '#69f0ae' : '#ff5470'; ctx.beginPath(); ctx.arc(sx(ex), sy(0.1), 5, 0, TAU); ctx.fill(); }
      if (puck && !puck.gone && puck.z > 18 && puck.z <= BZ + 0.2) { const k = clamp((puck.z - 18) / 9, 0.2, 1); ctx.fillStyle = '#111'; ctx.beginPath(); ctx.ellipse(sx(puck.x), sy(0.06), 9 * k, 4 * k, 0, 0, TAU); ctx.fill(); }
      ctx.restore();
      text('SLOT CAM', cx0 + cw / 2, cy0 + ch + 14, 11, '#f2c230');
      // power meter
      if (phase === 'power' || phase === 'aim') {
        const bx = 24 + 10, by = H * 0.3, bh = H * 0.45;
        rect(bx, by, 18, bh, 9, '#000a');
        ctx.fillStyle = 'rgba(105,240,174,.35)'; ctx.fillRect(bx, by + bh * (1 - 0.85), 18, bh * (0.85 - 0.22));
        if (phase === 'power') rect(bx, by + bh * (1 - pow), 18, bh * pow, 9, pow > 0.85 ? '#ff5470' : pow < 0.22 ? '#8fd3ff' : '#69f0ae');
        text('POWER', bx + 9, by - 12, 11, '#fff');
        text(phase === 'aim' ? 'TAP TO AIM' : 'TAP TO SHOOT', W / 2, H - 22, 18, '#fff');
      }
      popsDraw(pops, 1 / 60);
    };
    return G;
  }

  // ======================================================================
  // 3) CLEAN THE ICE: drive the Zamboni, top-down.
  // ======================================================================
  function makeZamboni() {
    const G = { tip: 'Hold your finger where you want the Zamboni to go (or use the arrow keys). Clean the whole sheet!', done: false };
    const NX = 120, NZ = 52, CELL = 0.5, RL = 60, RW = 26, CR = 8.5, TIME = 30;
    const dirt = new Float32Array(NX * NZ), fresh = new Float32Array(NX * NZ), valid = new Uint8Array(NX * NZ);
    function inside(x, z, m) {
      const ax = Math.abs(x), az = Math.abs(z), hx = RL / 2 - m, hz = RW / 2 - m, r = Math.max(0.1, CR - m);
      if (ax > hx || az > hz) return false;
      if (ax > hx - r && az > hz - r) return Math.hypot(ax - (hx - r), az - (hz - r)) <= r;
      return true;
    }
    let total = 0, cleaned = 0;
    for (let iz = 0; iz < NZ; iz++) for (let ix = 0; ix < NX; ix++) {
      const i = iz * NX + ix, x = -RL / 2 + (ix + 0.5) * CELL, z = -RW / 2 + (iz + 0.5) * CELL;
      if (inside(x, z, 0)) { valid[i] = 1; dirt[i] = 0.35 + Math.random() * 0.12; total++; }
    }
    for (let s = 0; s < 90; s++) { // skate marks from the period
      let x = rand(-28, 28), z = rand(-12, 12), a = rand(0, TAU); const len = rand(6, 22);
      for (let t = 0; t < len; t += 0.4) {
        a += rand(-0.25, 0.25); x += Math.cos(a) * 0.4; z += Math.sin(a) * 0.4;
        const ix = Math.floor((x + RL / 2) / CELL), iz = Math.floor((z + RW / 2) / CELL), i = iz * NX + ix;
        if (ix >= 0 && ix < NX && iz >= 0 && iz < NZ && valid[i]) dirt[i] = Math.min(1, dirt[i] + 0.4);
      }
    }
    const off = document.createElement('canvas'); off.width = NX; off.height = NZ;
    const octx = off.getContext('2d'), img = octx.createImageData(NX, NZ);
    let zx = -21, zz = 9, zh = 0, time = 0, T = TIME, steer = null, keyL = false, keyR = false, keyU = false, keyD = false, bumpCD = 0, k = 1, ox = 0, oy = 0;
    function setup() { k = Math.min((W - 28) / RL, (H - 70) / RW); ox = W / 2; oy = 52 + (H - 58) / 2; }
    setup(); G.resize = setup;
    const toW = (x, y) => [(x - ox) / k, (y - oy) / k];
    G.down = (x, y) => { steer = toW(x, y); };
    G.move = (x, y, held) => { if (held || steer) steer = toW(x, y); };
    G.up = () => { steer = null; };
    G.key = (c, d) => { if (c === 'ArrowLeft' || c === 'KeyA') keyL = d; if (c === 'ArrowRight' || c === 'KeyD') keyR = d; if (c === 'ArrowUp' || c === 'KeyW') keyU = d; if (c === 'ArrowDown' || c === 'KeyS') keyD = d; };
    const pct = () => Math.round(cleaned / total * 100);
    G.info = () => `${pct()}% clean · ${Math.ceil(Math.max(0, T))}s`;
    G.update = dt => {
      time += dt;
      for (let i = 0; i < fresh.length; i++) if (fresh[i] > 0) fresh[i] -= dt * 0.25;
      if (G.done || time < 1) return;
      T -= dt;
      let want = null;
      if (steer && Math.hypot(steer[0] - zx, steer[1] - zz) > 1.2) want = Math.atan2(steer[1] - zz, steer[0] - zx);
      const kx = (keyR ? 1 : 0) - (keyL ? 1 : 0), kz = (keyD ? 1 : 0) - (keyU ? 1 : 0);
      if (kx || kz) want = Math.atan2(kz, kx);
      if (want !== null) { const d = Math.atan2(Math.sin(want - zh), Math.cos(want - zh)); zh += clamp(d * 4, -2.4, 2.4) * dt; }
      const sp = 8.5; let nx = zx + Math.cos(zh) * sp * dt, nz = zz + Math.sin(zh) * sp * dt;
      if (!inside(nx, nz, 1.6)) {
        let hx = Math.cos(zh), hz = Math.sin(zh); const h0x = hx, h0z = hz;
        if (!inside(nx, zz, 1.6)) hx = -hx;
        if (!inside(zx, nz, 1.6)) hz = -hz;
        if (hx === h0x && hz === h0z) { hx = -hx; hz = -hz; }
        zh = Math.atan2(hz, hx); nx = zx; nz = zz;
        if (bumpCD <= 0) { sfx('boards', 2); bumpCD = 0.4; }
      }
      bumpCD -= dt; zx = nx; zz = nz;
      // the conditioner at the back lays down fresh, clean ice
      const rx = zx - Math.cos(zh) * 1.9, rz = zz - Math.sin(zh) * 1.9, R = 1.55;
      const ix0 = Math.max(0, Math.floor((rx - R + RL / 2) / CELL)), ix1 = Math.min(NX - 1, Math.floor((rx + R + RL / 2) / CELL));
      const iz0 = Math.max(0, Math.floor((rz - R + RW / 2) / CELL)), iz1 = Math.min(NZ - 1, Math.floor((rz + R + RW / 2) / CELL));
      for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) {
        const i = iz * NX + ix; if (!valid[i]) continue;
        const x = -RL / 2 + (ix + 0.5) * CELL, z = -RW / 2 + (iz + 0.5) * CELL;
        if ((x - rx) ** 2 + (z - rz) ** 2 > R * R) continue;
        if (dirt[i] > 0) { dirt[i] = 0; cleaned++; fresh[i] = 1; }
      }
      if (T <= 0) {
        G.done = true; const p = pct(); const isBest = setBest('zamboni', p);
        if (p >= 55) sfx('cheer', 2);
        G.result = { icon: '🧊', title: p >= 80 ? 'Perfect sheet!' : p >= 55 ? 'Fresh ice!' : 'Still a little snowy', text: `You cleaned ${p}% of the ice.`, pucks: Math.max(2, Math.floor(p / 4)), best: isBest };
      }
    };
    function rinkPath() {
      const x0 = ox - RL / 2 * k, y0 = oy - RW / 2 * k, w = RL * k, h = RW * k, r = CR * k;
      ctx.beginPath(); ctx.moveTo(x0 + r, y0); ctx.arcTo(x0 + w, y0, x0 + w, y0 + h, r); ctx.arcTo(x0 + w, y0 + h, x0, y0 + h, r); ctx.arcTo(x0, y0 + h, x0, y0, r); ctx.arcTo(x0, y0, x0 + w, y0, r); ctx.closePath();
    }
    G.draw = () => {
      ctx.fillStyle = '#121822'; ctx.fillRect(0, 0, W, H);
      const S = (x, z) => [ox + x * k, oy + z * k];
      rinkPath(); ctx.fillStyle = '#f3f9ff'; ctx.fill();
      ctx.save(); rinkPath(); ctx.clip();
      const line = (x, col, w) => { const a = S(x, -RW / 2); ctx.fillStyle = col; ctx.fillRect(a[0] - w * k / 2, a[1], w * k, RW * k); };
      line(0, '#d1122f', 0.3); line(-7.6, '#2f7de1', 0.3); line(7.6, '#2f7de1', 0.3); line(-26.6, '#d1122f', 0.1); line(26.6, '#d1122f', 0.1);
      const circ = (x, z, r, col) => { const c = S(x, z); ctx.strokeStyle = col; ctx.lineWidth = Math.max(1, 0.15 * k); ctx.beginPath(); ctx.arc(c[0], c[1], r * k, 0, TAU); ctx.stroke(); };
      circ(0, 0, 4.5, '#2f7de1'); [[-20, -6.7], [-20, 6.7], [20, -6.7], [20, 6.7]].forEach(([x, z]) => circ(x, z, 4.5, '#d1122f'));
      for (let i = 0; i < NX * NZ; i++) {
        const o = i * 4;
        if (!valid[i]) { img.data[o + 3] = 0; continue; }
        if (dirt[i] > 0) { img.data[o] = 150; img.data[o + 1] = 160; img.data[o + 2] = 172; img.data[o + 3] = Math.min(255, dirt[i] * 210); }
        else { img.data[o] = 120; img.data[o + 1] = 195; img.data[o + 2] = 255; img.data[o + 3] = Math.max(0, fresh[i]) * 110; }
      }
      octx.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = true; const tl = S(-RL / 2, -RW / 2); ctx.drawImage(off, tl[0], tl[1], RL * k, RW * k);
      ctx.restore();
      rinkPath(); ctx.strokeStyle = '#f2c230'; ctx.lineWidth = 4; ctx.stroke();
      // target marker
      if (steer) { const s = S(steer[0], steer[1]); ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(s[0], s[1], 10, 0, TAU); ctx.stroke(); }
      // the Zamboni
      const p = S(zx, zz), L = 4.4 * k, Wd = 2.4 * k;
      ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(zh);
      ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(-L / 2 + 2, -Wd / 2 + 3, L, Wd);
      ctx.fillStyle = '#555'; ctx.fillRect(-L / 2 - 0.35 * k, -1.45 * k, 0.4 * k, 2.9 * k);
      rect(-L / 2, -Wd / 2, L, Wd, 0.4 * k, '#f5f5f5');
      ctx.fillStyle = '#2f7de1'; ctx.fillRect(-L / 2, -Wd * 0.12, L, Wd * 0.24);
      rect(-L / 2 + 0.2 * k, -Wd / 2 + 0.2 * k, L * 0.48, Wd - 0.4 * k, 0.3 * k, '#dfe8f0');
      ctx.fillStyle = '#26303c'; ctx.fillRect(L * 0.05, -Wd * 0.38, L * 0.16, Wd * 0.76);
      ctx.fillStyle = '#f2c9a5'; ctx.beginPath(); ctx.arc(L * 0.13, 0, 0.42 * k, 0, TAU); ctx.fill();
      ctx.fillStyle = '#b0122b'; ctx.beginPath(); ctx.arc(L * 0.13, 0, 0.42 * k, Math.PI * 0.5, Math.PI * 1.5); ctx.fill();
      ctx.fillStyle = '#ffd54f'; ctx.fillRect(L / 2 - 0.25 * k, -Wd * 0.4, 0.2 * k, 0.4 * k); ctx.fillRect(L / 2 - 0.25 * k, Wd * 0.4 - 0.4 * k, 0.2 * k, 0.4 * k);
      ctx.restore();
      if (time < 1) text('READY... GO!', W / 2, H / 2, 34, '#f2c230');
      if (!G.done && T < 5 && T > 0) text(String(Math.ceil(T)), W / 2, 70, 30, '#ff5470');
    };
    return G;
  }

  // ======================================================================
  // 4) JUMBOTRON PUCK RACE: pick a puck, tap CHEER to push it along.
  // ======================================================================
  function makeRace() {
    const G = { tip: 'Pick a puck. Then tap CHEER as fast as you can to help it win!', done: false };
    const C = [{ n: 'RED', c: '#e8283f' }, { n: 'BLUE', c: '#2f7de1' }, { n: 'GOLD', c: '#f2c230' }];
    const crowd = makeCrowd(160);
    let phase = 'pick', choice = -1, time = 0, cd = 0, pos = [0, 0, 0], vel = [0.1, 0.1, 0.1], boost = 0, surgeT = 0, winner = -1, taps = 0, flash = 0, excite = 0, J, btns, cheerBtn;
    let leds = null;
    function setup() {
      const jw = Math.min(W - 40, 760), jh = Math.max(140, Math.min(H - 150, 300));
      J = { x: (W - jw) / 2, y: 50, w: jw, h: jh };
      const bw = Math.min(160, (W - 80) / 3), by = Math.min(H - 70, J.y + jh + 14);
      btns = C.map((c, i) => ({ x: W / 2 - bw * 1.5 - 12 + i * (bw + 12), y: by, w: bw, h: 52 }));
      cheerBtn = { x: W / 2 - 130, y: by, w: 260, h: 56 };
      leds = document.createElement('canvas'); leds.width = 6; leds.height = 6; const l = leds.getContext('2d'); l.fillStyle = 'rgba(0,0,0,.35)'; l.fillRect(0, 0, 6, 6); l.clearRect(1, 1, 4, 4);
    }
    setup(); G.resize = setup;
    const hit = (b, x, y) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
    function choose(i) { if (phase !== 'pick') return; choice = i; phase = 'count'; cd = 3; sfx('click'); }
    function cheer() { if (phase !== 'race') return; boost += 0.012; taps++; flash = 0.12; excite = Math.min(2, excite + 0.15); if (taps % 3 === 0) sfx('click'); }
    G.down = (x, y) => { if (phase === 'pick') { btns.forEach((b, i) => { if (hit(b, x, y)) choose(i); }); } else cheer(); };
    G.key = (c, d) => { if (!d) return; if (c === 'Digit1') choose(0); if (c === 'Digit2') choose(1); if (c === 'Digit3') choose(2); if (c === 'Space' || c === 'Enter') cheer(); };
    G.info = () => phase === 'pick' ? 'Pick your puck' : `Cheers: ${taps}`;
    G.update = dt => {
      time += dt; flash = Math.max(0, flash - dt); excite = Math.max(0, excite - dt * 0.4);
      if (phase === 'count') { const before = Math.ceil(cd); cd -= dt; if (Math.ceil(cd) !== before) sfx('click'); if (cd <= 0) { phase = 'race'; sfx('whistle'); } }
      else if (phase === 'race') {
        surgeT -= dt; if (surgeT <= 0) { surgeT = 0.45; vel = vel.map(() => rand(0.07, 0.15)); }
        boost *= Math.pow(0.25, dt);
        for (let i = 0; i < 3; i++) pos[i] += (vel[i] + (i === choice ? boost : 0)) * dt;
        const m = Math.max(...pos);
        if (m >= 1) {
          winner = pos.indexOf(m); phase = 'end';
          const won = winner === choice;
          if (won) { sfx('horn', 'goal'); sfx('cheer', 3); excite = 3; } else sfx('groan');
          setTimeout(() => {
            G.done = true; const wins = (best.race || 0) + (won ? 1 : 0); const isBest = won ? setBest('race', wins) : false;
            G.result = { icon: won ? '🏆' : '🏁', title: won ? `${C[choice].n} WINS!` : `${C[winner].n} wins`, text: won ? `Your puck won! You cheered ${taps} times.` : `So close! You cheered ${taps} times. Try tapping even faster!`, pucks: won ? 20 : 5, best: isBest };
          }, 900);
        }
      }
    };
    G.draw = () => {
      ctx.fillStyle = '#0b0f16'; ctx.fillRect(0, 0, W, H);
      drawCrowd(crowd, -10, J.y + J.h * 0.2, W + 20, H - J.y - J.h * 0.2, Math.max(8, H / 26), time, excite);
      // jumbotron
      rect(J.x - 8, J.y - 8, J.w + 16, J.h + 16, 10, '#2a3240');
      rect(J.x, J.y, J.w, J.h, 6, '#020409');
      const lane = J.h / 3.6, top = J.y + J.h * 0.2, sx = J.x + 70, ex = J.x + J.w - 50;
      text('PUCK RACE!', J.x + J.w / 2, J.y + J.h * 0.1, Math.min(22, J.h * 0.09), '#f2c230', 'center', false);
      for (let i = 0; i < 4; i++) { ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.fillRect(J.x + 10, top + i * lane, J.w - 20, 2); }
      for (let r = 0; r < Math.ceil(lane * 3 / 8); r++) { ctx.fillStyle = r % 2 ? '#fff' : '#222'; ctx.fillRect(ex + 8, top + r * 8, 8, 8); ctx.fillStyle = r % 2 ? '#222' : '#fff'; ctx.fillRect(ex + 16, top + r * 8, 8, 8); }
      for (let i = 0; i < 3; i++) {
        const y = top + lane * (i + 0.5), x = sx + (ex - sx) * clamp(pos[i], 0, 1);
        text(C[i].n, J.x + 36, y, Math.min(14, lane * 0.3), C[i].c, 'center', false);
        ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(x, y + lane * 0.1, lane * 0.32, lane * 0.16, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = C[i].c; ctx.beginPath(); ctx.ellipse(x, y, lane * 0.32, lane * 0.16, 0, 0, TAU); ctx.fill();
        if (phase === 'race' && Math.random() < 0.6) { ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(x - lane * 0.6 - Math.random() * 20, y - 1, 14, 2); }
        if (i === choice) text('YOU', x, y - lane * 0.36, Math.min(12, lane * 0.25), '#fff', 'center', false);
      }
      if (leds) { ctx.save(); rect(J.x, J.y, J.w, J.h, 6); ctx.clip(); ctx.fillStyle = ctx.createPattern(leds, 'repeat'); ctx.fillRect(J.x, J.y, J.w, J.h); ctx.restore(); }
      if (phase === 'count') text(String(Math.max(1, Math.ceil(cd))), J.x + J.w / 2, J.y + J.h / 2, 60, '#fff');
      if (phase === 'end' && winner >= 0) text(`${C[winner].n} WINS!`, J.x + J.w / 2, J.y + J.h / 2, 40, C[winner].c);
      // buttons
      if (phase === 'pick') {
        text('PICK YOUR PUCK', W / 2, btns[0].y - 12, 14, '#fff');
        btns.forEach((b, i) => { rect(b.x, b.y, b.w, b.h, 12, C[i].c); text(C[i].n, b.x + b.w / 2, b.y + b.h / 2, 18, i === 2 ? '#1a1a1a' : '#fff', 'center', false); });
      } else if (phase === 'race' || phase === 'count') {
        const b = cheerBtn, s = flash > 0 ? 3 : 0;
        rect(b.x + s, b.y + s, b.w - s * 2, b.h - s * 2, 14, phase === 'race' ? '#d1122f' : '#555');
        text(phase === 'race' ? 'CHEER!' : 'GET READY', b.x + b.w / 2, b.y + b.h / 2, 22, '#fff', 'center', false);
      }
    };
    return G;
  }

  const MAKERS = { chuck: makeChuck, pizza: makePizza, zamboni: makeZamboni, race: makeRace };

  // ---------- overlay, menu and result card ----------
  function build() {
    if (root) return;
    root = document.createElement('div'); root.id = 'mini'; root.hidden = true;
    root.innerHTML = `<canvas id="minicv"></canvas>
      <div id="minihud"><button id="mini-back" class="mini-btn">‹ Games</button><b id="mini-title"></b><span id="mini-info"></span></div>
      <div id="mini-tip"></div>
      <div id="mini-menu" class="mini-panel"></div>
      <div id="mini-card" class="mini-panel"></div>`;
    document.body.appendChild(root);
    cv = $m('minicv'); ctx = cv.getContext('2d');
    cv.addEventListener('pointerdown', e => { e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (er) { /* ok */ } if (cur && !cur.done && cur.down) cur.down(e.clientX, e.clientY); });
    cv.addEventListener('pointermove', e => { if (cur && !cur.done && cur.move) cur.move(e.clientX, e.clientY, e.buttons > 0); });
    const up = e => { if (cur && !cur.done && cur.up) cur.up(e.clientX, e.clientY); };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('contextmenu', e => e.preventDefault());
    $m('mini-back').addEventListener('click', () => { sfx('click'); showMenu(); });
    window.addEventListener('keydown', e => {
      if (!isOpen) return;
      if (/Arrow|Space/.test(e.code)) e.preventDefault();
      if (e.code === 'Escape') { if (cur) showMenu(); else close(); return; }
      if (cur && !cur.done && cur.key && !e.repeat) cur.key(e.code, true);
    });
    window.addEventListener('keyup', e => { if (isOpen && cur && cur.key) cur.key(e.code, false); });
    window.addEventListener('resize', resize);
  }
  function resize() {
    if (!root || !isOpen) return;
    W = window.innerWidth; H = window.innerHeight; dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (cur && cur.resize) cur.resize();
  }
  function tip(t) {
    const el = $m('mini-tip'); el.textContent = t || ''; el.classList.toggle('show', !!t);
    clearTimeout(el._t); if (t) el._t = setTimeout(() => el.classList.remove('show'), 5000);
  }
  function showMenu() {
    cur = null; tip('');
    $m('minihud').style.display = 'none'; $m('mini-card').classList.remove('show');
    const m = $m('mini-menu');
    m.innerHTML = `<div class="mini-head"><small>${esc(opts.kicker || 'Intermission')}</small><h2>Intermission Fun</h2>${opts.sub ? `<p>${esc(opts.sub)}</p>` : ''}</div>
      <div class="mini-grid">${LIST.map(g => `<button class="mini-game" data-g="${g.id}"><span class="ic">${g.icon}</span><b>${g.name}</b><small>${g.desc}</small><em>${bestText(g.id)}</em></button>`).join('')}</div>
      <button class="menu-btn mini-skip" id="mini-skip">${opts.fromMenu ? '‹ Back to menu' : 'Skip · back to the game ▸'}</button>
      ${earned ? `<p class="mini-earned">Pucks earned this break: +${earned}</p>` : ''}`;
    m.classList.add('show'); m.scrollTop = 0;
    m.querySelectorAll('[data-g]').forEach(b => b.addEventListener('click', () => { sfx('click'); start(b.dataset.g); }));
    $m('mini-skip').addEventListener('click', () => { sfx('click'); close(); });
  }
  function start(id) {
    $m('mini-menu').classList.remove('show'); $m('mini-card').classList.remove('show');
    cur = MAKERS[id](); cur.id = id; cardT = 0;
    $m('minihud').style.display = ''; $m('mini-title').textContent = LIST.find(g => g.id === id).name;
    tip(cur.tip);
  }
  function showCard() {
    const r = cur.result || { title: 'Done', text: '', pucks: 0 };
    earned += r.pucks || 0;
    if (r.pucks && opts.onReward) opts.onReward(r.pucks);
    const id = cur.id, c = $m('mini-card');
    c.innerHTML = `<div class="mini-res"><span class="ic">${r.icon || '🏒'}</span><h2>${esc(r.title)}</h2><p>${esc(r.text)}</p>
      ${r.pucks ? `<p class="mini-reward">+${r.pucks} pucks</p>` : ''}${r.best ? '<p class="mini-best">New personal best!</p>' : ''}
      <div class="mini-btns"><button class="menu-btn" id="mini-again">Play again</button><button class="menu-btn ghost" id="mini-more">Other games</button><button class="menu-btn ghost" id="mini-done">${opts.fromMenu ? 'Back to menu' : 'Back to the game ▸'}</button></div></div>`;
    c.classList.add('show');
    $m('mini-again').addEventListener('click', () => { sfx('click'); start(id); });
    $m('mini-more').addEventListener('click', () => { sfx('click'); showMenu(); });
    $m('mini-done').addEventListener('click', () => { sfx('click'); close(); });
  }
  let cardShown = false;
  function tick(t) {
    if (!isOpen) return;
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.05, Math.max(0, (t - last) / 1000)); last = t;
    if (cur) {
      try { cur.update(dt); cur.draw(); } catch (e) { console.error(e); }
      $m('mini-info').textContent = cur.info ? cur.info() : '';
      if (cur.done) { cardT += dt; if (cardT > 1.2 && !cardShown) { cardShown = true; showCard(); } }
      else cardShown = false;
    } else { cardShown = false; drawBackdrop(); }
  }
  function open(o) {
    build(); opts = o || {}; earned = 0; isOpen = true; root.hidden = false; resize(); showMenu();
    last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(tick);
  }
  function close() {
    if (!isOpen) return;
    isOpen = false; root.hidden = true; cur = null; tip(''); cancelAnimationFrame(raf);
    const cb = opts.onClose; opts = {}; if (cb) cb(earned);
  }
  SOH.Mini = { open, close, isOpen: () => isOpen, LIST, _start: id => start(id), _cur: () => cur };
})();
