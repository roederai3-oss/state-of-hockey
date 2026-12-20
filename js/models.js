/* State of Hockey — procedural 3D art (players, goalies, rinks, arenas, effects).
   Everything is built from simple shapes + canvas-drawn textures: no downloads. */
(function (root) {
  'use strict';
  const SOH = root.SOH = root.SOH || {};
  const T = root.THREE;
  const R = SOH.Core.RINK;
  // treat hex colors as sRGB so team colors render true (no washed-out pinks)
  if (T.ColorManagement) { if ('legacyMode' in T.ColorManagement) T.ColorManagement.legacyMode = false; else T.ColorManagement.enabled = true; }

  const geoCache = {}, matCache = {};
  function geo(key, make) { return geoCache[key] || (geoCache[key] = make()); }
  function mat(color, opts) {
    const key = color + JSON.stringify(opts || {});
    if (!matCache[key]) matCache[key] = new T.MeshLambertMaterial(Object.assign({ color }, opts || {}));
    return matCache[key];
  }
  function phong(color, shin) { const k = 'p' + color + shin; return matCache[k] || (matCache[k] = new T.MeshPhongMaterial({ color, shininess: shin || 60, specular: 0x444444 })); }
  function mesh(g, m, x, y, z) { const o = new T.Mesh(g, m); o.position.set(x || 0, y || 0, z || 0); return o; }
  function canvasTex(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); draw(g, w, h);
    const t = new T.CanvasTexture(c); t.anisotropy = 4; t.colorSpace = T.SRGBColorSpace || undefined; t.encoding = T.sRGBEncoding;
    t.userData = { canvas: c, ctx: g }; return t;
  }
  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.max(0, Math.min(255, (n >> 16) + amt)), g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt)), b = Math.max(0, Math.min(255, (n & 255) + amt));
    return '#' + ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0');
  }

  // ---------- Jersey texture ----------
  const jerseyCache = {};
  function jerseyTex(team, kit, player) {
    const key = team.id + kit + player.num + player.last;
    if (jerseyCache[key]) return jerseyCache[key];
    const c = team.colors;
    const base = kit === 'away' ? '#f4f4f4' : kit === 'alt' ? c.secondary : c.primary;
    const trim = kit === 'away' ? c.primary : kit === 'alt' ? c.primary : c.secondary;
    const acc = kit === 'away' ? c.secondary : c.accent;
    const t = canvasTex(512, 256, (g, w, h) => {
      g.fillStyle = base; g.fillRect(0, 0, w, h);
      const pat = team.pattern;
      if (pat === 'hoops' || pat === 'stripes') { g.fillStyle = trim; g.fillRect(0, h * 0.72, w, h * 0.1); g.fillStyle = acc; g.fillRect(0, h * 0.84, w, h * 0.04); }
      if (pat === 'hoops') { g.fillStyle = trim; g.fillRect(0, h * 0.08, w, h * 0.06); }
      if (pat === 'chevron') { g.fillStyle = trim; g.beginPath(); g.moveTo(0, h * 0.2); g.lineTo(w * 0.5, h * 0.45); g.lineTo(w, h * 0.2); g.lineTo(w, h * 0.32); g.lineTo(w * 0.5, h * 0.57); g.lineTo(0, h * 0.32); g.fill(); }
      if (pat === 'tiger') { g.fillStyle = trim; for (let i = 0; i < 12; i++) { const x = i * w / 12; g.beginPath(); g.moveTo(x, h); g.lineTo(x + 18, h * 0.55); g.lineTo(x + 30, h); g.fill(); } }
      if (pat === 'plaid') { g.globalAlpha = 0.35; g.fillStyle = trim; for (let i = 0; i < w; i += 48) g.fillRect(i, 0, 16, h); for (let j = 0; j < h; j += 48) g.fillRect(0, j, w, 16); g.globalAlpha = 1; }
      if (pat === 'overalls') { g.fillStyle = '#3b5f8a'; g.fillRect(0, h * 0.45, w, h * 0.55); g.fillStyle = '#c8a165'; g.fillRect(w * 0.05, 0, w * 0.06, h * 0.5); g.fillRect(w * 0.39, 0, w * 0.06, h * 0.5); g.fillRect(w * 0.55, 0, w * 0.06, h * 0.5); g.fillRect(w * 0.89, 0, w * 0.06, h * 0.5); }
      // back (u = 0.5): name + big number
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = trim; g.strokeStyle = acc; g.lineWidth = 8;
      g.font = '900 118px Arial Black, Impact, sans-serif';
      g.strokeText(String(player.num), w * 0.5, h * 0.48); g.fillText(String(player.num), w * 0.5, h * 0.48);
      g.font = 'bold 30px Arial, sans-serif'; g.fillStyle = trim;
      g.fillText(String(player.last).toUpperCase().replace(/"[^"]*"\s*/, '').slice(0, 12), w * 0.5, h * 0.12 + (pat === 'hoops' ? 18 : 0));
      // front crest (u = 0 / 1): team abbreviation
      g.font = '900 54px Arial Black, Impact, sans-serif'; g.fillStyle = trim; g.lineWidth = 5;
      for (const x of [0, w]) { g.strokeText(team.abbr, x, h * 0.42); g.fillText(team.abbr, x, h * 0.42); }
    });
    jerseyCache[key] = t;
    return t;
  }

  let cageTexture = null;
  function cageTex() {
    if (cageTexture) return cageTexture;
    cageTexture = canvasTex(128, 64, (g, w, h) => {
      g.clearRect(0, 0, w, h); g.strokeStyle = '#d8dde3'; g.lineWidth = 3;
      for (let x = 2; x < w; x += 14) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
      for (let y = 4; y < h; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    });
    return cageTexture;
  }

  // ---------- Skater ----------
  function makeSkater(player, team, kit, opts) {
    opts = opts || {};
    const c = team.colors;
    const root3 = new T.Group();          // world position + facing
    const rig = new T.Group(); root3.add(rig);   // tilt / spin / air
    const body = new T.Group(); rig.add(body);   // lean
    const isGoalie = player.pos === 'G';
    const pantsCol = kit === 'away' ? c.primary : c.secondary;
    const sockCol = kit === 'away' ? '#f4f4f4' : c.primary;
    const helmetCol = opts.helmet || (kit === 'away' ? '#f4f4f4' : c.secondary === '#ffffff' ? c.primary : c.secondary);
    const gloveCol = opts.gloves || (kit === 'away' ? c.primary : c.secondary === '#ffffff' ? c.primary : c.secondary);
    const bladeCol = opts.blade || (team.goldBlades ? '#ffd700' : '#cfd8dc');
    const skin = player.skin || '#f2c9a5';
    const sc = player.height ? player.height : 1;

    // legs + skates
    const legs = [];
    for (const s of [-1, 1]) {
      const leg = new T.Group(); leg.position.set(0.17 * s, 0.62, 0); body.add(leg);
      leg.add(mesh(geo('sock', () => new T.CylinderGeometry(0.12, 0.1, 0.5, 8)), mat(sockCol), 0, -0.27, 0));
      leg.add(mesh(geo('skate', () => new T.BoxGeometry(0.18, 0.14, 0.42)), mat('#1b1b1b'), 0, -0.52, 0.06));
      leg.add(mesh(geo('blade', () => new T.BoxGeometry(0.04, 0.05, 0.46)), phong(bladeCol, 120), 0, -0.61, 0.06));
      if (isGoalie) {
        const pad = mesh(geo('pad', () => new T.BoxGeometry(0.34, 0.75, 0.24)), mat('#f5f5f5'), 0, -0.25, 0.14); leg.add(pad);
        leg.add(mesh(geo('padstripe', () => new T.BoxGeometry(0.35, 0.08, 0.25)), mat(c.primary), 0, -0.15, 0.15));
        leg.add(mesh(geo('padstripe'), mat(c.primary), 0, -0.4, 0.15));
      }
      legs.push(leg);
    }
    // pants (breezers)
    body.add(mesh(geo('pants', () => new T.CylinderGeometry(0.36, 0.33, 0.34, 10)), mat(pantsCol), 0, 0.72, 0));
    // torso with jersey texture
    const jt = jerseyTex(team, kit, player);
    const torsoMat = new T.MeshLambertMaterial({ map: jt });
    const torso = mesh(geo('torso', () => new T.CylinderGeometry(0.44, 0.38, 0.62, 16, 1)), torsoMat, 0, 1.18, 0);
    body.add(torso);
    body.add(mesh(geo('shoulders', () => new T.SphereGeometry(0.45, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2)), mat(kit === 'away' ? '#f4f4f4' : c.primary), 0, 1.45, 0));
    if (player.belly) body.add(mesh(geo('belly', () => new T.SphereGeometry(0.36, 12, 10)), torsoMat, 0, 1.05, 0.22));
    if (isGoalie) body.add(mesh(geo('chest', () => new T.BoxGeometry(0.95, 0.6, 0.5)), torsoMat, 0, 1.2, 0.02));

    // head (oversized!)
    const head = new T.Group(); head.position.set(0, 2.02, 0.02); head.scale.setScalar(1.25); body.add(head);
    const headR = 0.5;
    head.add(mesh(geo('head', () => new T.SphereGeometry(headR, 20, 16)), mat(skin)));
    const eyes = [], pupils = [], brows = [];
    for (const s of [-1, 1]) {
      const e = mesh(geo('eye', () => new T.SphereGeometry(0.135, 12, 10)), mat('#ffffff'), 0.19 * s, 0.03, 0.39); e.scale.set(1, 1.15, 0.6); head.add(e); eyes.push(e);
      const p = mesh(geo('pupil', () => new T.SphereGeometry(0.068, 10, 8)), mat('#1a1a1a'), 0.19 * s, 0.02, 0.47); head.add(p); pupils.push(p);
      const spark = mesh(geo('spark', () => new T.SphereGeometry(0.018, 6, 6)), mat('#ffffff', { emissive: '#ffffff' }), 0.17 * s + 0.02, 0.05, 0.51); head.add(spark);
      const b = mesh(geo('brow', () => new T.BoxGeometry(0.16, 0.035, 0.04)), mat(shade(player.hair || '#3b2a1a', -20)), 0.17 * s, 0.17, 0.44); head.add(b); brows.push(b);
      const cheek = mesh(geo('cheek', () => new T.SphereGeometry(0.06, 8, 6)), mat('#ff9a9a', { transparent: true, opacity: 0.55 }), 0.28 * s, -0.12, 0.38); cheek.scale.z = 0.3; head.add(cheek);
    }
    head.add(mesh(geo('nose', () => new T.SphereGeometry(0.075, 10, 8)), mat(shade(skin, -18)), 0, -0.06, 0.5));
    const smile = mesh(geo('smile', () => new T.TorusGeometry(0.12, 0.028, 6, 12, Math.PI)), mat('#7a1f1f'), 0, -0.2, 0.44); smile.rotation.z = Math.PI; head.add(smile);
    const frown = mesh(geo('smile'), mat('#7a1f1f'), 0, -0.27, 0.43); head.add(frown); frown.visible = false; frown.scale.set(0.8, 0.6, 1);
    const ohm = mesh(geo('oh', () => new T.SphereGeometry(0.08, 10, 8)), mat('#4a0f0f'), 0, -0.22, 0.43); ohm.scale.set(1, 1.3, 0.5); head.add(ohm); ohm.visible = false;
    if (player.mustache) { const m = mesh(geo('stache', () => new T.BoxGeometry(0.3, 0.07, 0.06)), mat(shade(player.hair || '#3b2a1a', -10)), 0, -0.13, 0.48); head.add(m); }
    // hair flowing out of the back of the helmet
    const hair = new T.Group(); head.add(hair);
    const hs = player.hairStyle || 'flow';
    const hairMat = mat(player.hair || '#6b3e1e');
    if (hs === 'flow' || hs === 'mullet') {
      const n = hs === 'mullet' ? 6 : 5;
      for (let i = 0; i < n; i++) {
        const a = (i / (n - 1) - 0.5) * 2.2;
        const lock = mesh(geo('lock', () => new T.SphereGeometry(0.12, 8, 6)), hairMat, Math.sin(a) * 0.42, -0.2, -Math.cos(a) * 0.36 - 0.05);
        lock.scale.set(0.9, hs === 'mullet' ? 2.4 : 1.6, 0.9); lock.rotation.x = -0.5; hair.add(lock);
      }
    } else if (hs === 'curly') {
      for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.6; hair.add(mesh(geo('curl', () => new T.SphereGeometry(0.1, 8, 6)), hairMat, Math.sin(a) * 0.46, -0.12 - (i % 2) * 0.1, -Math.cos(a) * 0.4)); }
    } else {
      for (const s of [-1, 1]) hair.add(mesh(geo('burn', () => new T.BoxGeometry(0.06, 0.16, 0.1)), hairMat, 0.48 * s, -0.05, 0.05));
    }
    // helmet + cage (goalies get a painted mask)
    const helmet = mesh(geo(isGoalie ? 'gmask' : 'helmet', () => new T.SphereGeometry(headR + 0.04, 20, 12, 0, Math.PI * 2, 0, isGoalie ? Math.PI * 0.62 : Math.PI * 0.5)), phong(helmetCol, 90));
    helmet.position.y = 0.02; head.add(helmet);
    head.add(mesh(geo('ear', () => new T.BoxGeometry(0.08, 0.22, 0.2)), phong(helmetCol, 90), 0.5, -0.04, 0.02));
    head.add(mesh(geo('ear'), phong(helmetCol, 90), -0.5, -0.04, 0.02));
    const cage = mesh(geo('cage', () => new T.CylinderGeometry(0.58, 0.5, 0.6, 16, 1, true, -1.1, 2.2)), new T.MeshBasicMaterial({ map: cageTex(), transparent: true, side: T.DoubleSide, depthWrite: false }), 0, -0.12, 0.02);
    head.add(cage);
    const chin = mesh(geo('chin', () => new T.BoxGeometry(0.3, 0.05, 0.12)), mat('#222'), 0, -0.44, 0.48); head.add(chin);

    // arms + stick (stick pivot animates shots)
    const stickPivot = new T.Group(); stickPivot.position.set(0.12, 1.25, 0.18); body.add(stickPivot);
    const stickCol = opts.stick || (c.accent === '#ffffff' ? c.primary : c.accent);
    const shaft = mesh(geo('shaft', () => new T.CylinderGeometry(0.035, 0.035, 1.55, 6)), mat(stickCol), 0, 0, 0);
    // shaft runs from pivot down/forward to the blade
    const s = new T.Group(); stickPivot.add(s);
    s.rotation.x = 1.05; // tilt forward
    shaft.position.set(0, -0.72, 0); s.add(shaft);
    const bladeG = isGoalie ? geo('gblade', () => new T.BoxGeometry(0.06, 0.22, 0.75)) : geo('sblade', () => new T.BoxGeometry(0.06, 0.1, 0.42));
    const blade = mesh(bladeG, mat('#111111'), 0, -1.46, 0.12); blade.rotation.x = -1.05; s.add(blade);
    if (isGoalie) s.add(mesh(geo('gpaddle', () => new T.BoxGeometry(0.07, 0.6, 0.12)), mat(stickCol), 0, -1.1, 0));
    const gloveG = geo('glove', () => new T.BoxGeometry(0.26, 0.24, 0.3));
    const gloveTop = mesh(gloveG, mat(gloveCol), 0, -0.02, 0); s.add(gloveTop);
    const gloveLow = mesh(gloveG, mat(gloveCol), 0, -0.48, 0); s.add(gloveLow);
    const cuff = geo('cuff', () => new T.BoxGeometry(0.28, 0.08, 0.32));
    gloveTop.add(mesh(cuff, mat(c.accent), 0, 0.12, 0)); gloveLow.add(mesh(cuff, mat(c.accent), 0, 0.12, 0));
    const armG = geo('arm', () => new T.CylinderGeometry(0.09, 0.09, 0.5, 6));
    const armL = mesh(armG, mat(kit === 'away' ? '#f4f4f4' : c.primary), -0.3, 1.32, 0.12); armL.rotation.set(1.1, 0, -0.7); body.add(armL);
    const armR = mesh(armG, mat(kit === 'away' ? '#f4f4f4' : c.primary), 0.32, 1.32, 0.12); armR.rotation.set(1.1, 0, 0.5); body.add(armR);
    let blocker = null, catcher = null;
    if (isGoalie) {
      blocker = mesh(geo('blocker', () => new T.BoxGeometry(0.1, 0.5, 0.36)), mat('#f5f5f5'), 0.62, 1.0, 0.3); body.add(blocker);
      catcher = mesh(geo('catcher', () => new T.CylinderGeometry(0.3, 0.3, 0.12, 14)), mat(c.primary), -0.62, 1.1, 0.3); catcher.rotation.z = Math.PI / 2; body.add(catcher);
      stickPivot.position.set(0.45, 0.95, 0.35);
    }
    // whole rig scale; heads are already ~2x proportion
    rig.scale.setScalar(1.02 * sc);

    // blob shadow + selection ring
    const shadow = mesh(geo('shadow', () => new T.CircleGeometry(0.75, 20)), new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false }), 0, 0.02, 0);
    shadow.rotation.x = -Math.PI / 2; root3.add(shadow);
    const ring = mesh(geo('ring', () => new T.RingGeometry(0.85, 1.05, 28)), new T.MeshBasicMaterial({ color: 0xffeb3b, transparent: true, opacity: 0.95, depthWrite: false }), 0, 0.03, 0);
    ring.rotation.x = -Math.PI / 2; ring.visible = false; root3.add(ring);
    const arrow = mesh(geo('arrow', () => new T.ConeGeometry(0.22, 0.4, 3)), new T.MeshBasicMaterial({ color: 0xffeb3b }), 0, 3.0, 0);
    arrow.rotation.x = Math.PI; arrow.visible = false; root3.add(arrow);

    armL.userData.r0 = armL.rotation.clone(); armR.userData.r0 = armR.rotation.clone();
    const parts = { headBase: 1.25, armL, armR, rig, body, head, eyes, pupils, brows, smile, frown, ohm, hair, helmet, legs, stickPivot, stick: s, blade, gloveTop, gloveLow, shadow, ring, arrow, blocker, catcher, torso };
    root3.userData.parts = parts;
    return root3;
  }

  // Face expressions: 'happy' | 'focus' | 'shock' | 'sad' | 'dizzy'
  function setExpression(parts, ex) {
    parts.smile.visible = ex === 'happy' || ex === 'focus';
    parts.smile.scale.set(ex === 'happy' ? 1.3 : 0.8, ex === 'happy' ? 1.3 : 0.5, 1);
    parts.frown.visible = ex === 'sad';
    parts.ohm.visible = ex === 'shock' || ex === 'dizzy';
    const big = ex === 'shock' ? 1.35 : ex === 'happy' ? 1.1 : 1;
    parts.eyes.forEach(e => e.scale.set(big, 1.15 * big * (ex === 'focus' ? 0.75 : 1), 0.6));
    parts.brows.forEach((b, i) => {
      const s = i ? 1 : -1;
      b.rotation.z = ex === 'focus' ? 0.35 * s : ex === 'sad' ? -0.35 * s : 0;
      b.position.y = ex === 'shock' || ex === 'happy' ? 0.22 : 0.17;
    });
  }

  // ---------- Particles ----------
  class Particles {
    constructor(scene, n) {
      this.n = n; this.i = 0;
      const g = new T.BufferGeometry();
      this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 3);
      this.vel = new Float32Array(n * 3); this.life = new Float32Array(n); this.grav = new Float32Array(n);
      for (let k = 0; k < n; k++) this.pos[k * 3 + 1] = -50;
      g.setAttribute('position', new T.BufferAttribute(this.pos, 3));
      g.setAttribute('color', new T.BufferAttribute(this.col, 3));
      const sprite = canvasTex(32, 32, (c, w) => { const gr = c.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, w); });
      this.points = new T.Points(g, new T.PointsMaterial({ size: 0.35, map: sprite, vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: true }));
      this.points.frustumCulled = false;
      scene.add(this.points);
      this.tmp = new T.Color();
    }
    emit(x, y, z, vx, vy, vz, color, life, grav) {
      const k = this.i; this.i = (this.i + 1) % this.n;
      this.pos[k * 3] = x; this.pos[k * 3 + 1] = y; this.pos[k * 3 + 2] = z;
      this.vel[k * 3] = vx; this.vel[k * 3 + 1] = vy; this.vel[k * 3 + 2] = vz;
      this.tmp.set(color); this.col[k * 3] = this.tmp.r; this.col[k * 3 + 1] = this.tmp.g; this.col[k * 3 + 2] = this.tmp.b;
      this.life[k] = life; this.grav[k] = grav == null ? 9 : grav;
    }
    burst(x, y, z, count, speed, color, life, up, grav) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2, s = speed * (0.4 + Math.random() * 0.6);
        this.emit(x, y, z, Math.cos(a) * s, (up || 1) * Math.random() * speed * 0.6, Math.sin(a) * s, color, life * (0.6 + Math.random() * 0.6), grav);
      }
    }
    update(dt) {
      const p = this.pos, v = this.vel;
      for (let k = 0; k < this.n; k++) {
        if (this.life[k] <= 0) continue;
        this.life[k] -= dt;
        if (this.life[k] <= 0) { p[k * 3 + 1] = -50; continue; }
        v[k * 3 + 1] -= this.grav[k] * dt;
        p[k * 3] += v[k * 3] * dt; p[k * 3 + 1] += v[k * 3 + 1] * dt; p[k * 3 + 2] += v[k * 3 + 2] * dt;
        if (p[k * 3 + 1] < 0.02 && this.grav[k] > 0) { p[k * 3 + 1] = 0.02; v[k * 3] *= 0.8; v[k * 3 + 2] *= 0.8; v[k * 3 + 1] = 0; }
      }
      this.points.geometry.attributes.position.needsUpdate = true;
      this.points.geometry.attributes.color.needsUpdate = true;
    }
  }

  // ---------- Rink & arena ----------
  function rinkPath(inset, n) {
    // points around the rounded rectangle, counter-clockwise
    const L = R.L - inset, W = R.W - inset, r = R.R - inset, pts = [];
    const corners = [[L - r, W - r, 0], [-(L - r), W - r, Math.PI / 2], [-(L - r), -(W - r), Math.PI], [L - r, -(W - r), Math.PI * 1.5]];
    for (const [cx, cz, a0] of corners) for (let i = 0; i <= n; i++) { const a = a0 + (i / n) * Math.PI / 2; pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); }
    return pts;
  }

  function iceTexture(home, away) {
    const S = 34; // px per unit
    return canvasTex(Math.round(R.L * 2 * S), Math.round(R.W * 2 * S), (g, w, h) => {
      const X = x => (x + R.L) * S, Z = z => (z + R.W) * S;
      const grd = g.createLinearGradient(0, 0, w, h); grd.addColorStop(0, '#f3f8fc'); grd.addColorStop(0.5, '#e7f1f8'); grd.addColorStop(1, '#f3f8fc');
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
      // subtle scuffs
      g.globalAlpha = 0.05; g.strokeStyle = '#7aa0bf';
      for (let i = 0; i < 160; i++) { g.beginPath(); const x = Math.random() * w, y = Math.random() * h; g.moveTo(x, y); g.quadraticCurveTo(x + 30, y + Math.random() * 30 - 15, x + 60 + Math.random() * 60, y + Math.random() * 40 - 20); g.stroke(); }
      g.globalAlpha = 1;
      // center logo
      g.save(); g.translate(X(0), Z(0));
      g.fillStyle = 'rgba(176,18,43,0.16)'; g.beginPath(); g.arc(0, 0, 4.2 * S, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(20,30,40,0.55)'; g.font = `900 ${1.25 * S}px Bungee, Impact, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('STATE OF', 0, -0.95 * S); g.font = `900 ${1.7 * S}px Bungee, Impact, sans-serif`; g.fillText('HOCKEY', 0, 0.55 * S);
      g.restore();
      // lines
      const line = (x, col, wd) => { g.fillStyle = col; g.fillRect(X(x) - wd * S / 2, 0, wd * S, h); };
      line(0, '#c8102e', 0.5); line(R.BLUE, '#1d4ed8', 0.5); line(-R.BLUE, '#1d4ed8', 0.5);
      line(R.GX, '#c8102e', 0.12); line(-R.GX, '#c8102e', 0.12);
      g.strokeStyle = '#1d4ed8'; g.lineWidth = 0.12 * S; g.beginPath(); g.arc(X(0), Z(0), 4.5 * S, 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#1d4ed8'; g.beginPath(); g.arc(X(0), Z(0), 0.3 * S, 0, Math.PI * 2); g.fill();
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        g.strokeStyle = '#c8102e'; g.lineWidth = 0.12 * S; g.beginPath(); g.arc(X(sx * (R.GX - 6)), Z(sz * 5.5), 4 * S, 0, Math.PI * 2); g.stroke();
        g.fillStyle = '#c8102e'; g.beginPath(); g.arc(X(sx * (R.GX - 6)), Z(sz * 5.5), 0.35 * S, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.arc(X(sx * (R.BLUE + 1.5)), Z(sz * 5.5), 0.3 * S, 0, Math.PI * 2); g.fill();
      }
      // creases
      for (const sx of [-1, 1]) {
        g.fillStyle = 'rgba(80,160,230,0.55)'; g.strokeStyle = '#c8102e'; g.lineWidth = 0.1 * S;
        g.beginPath(); g.moveTo(X(sx * R.GX), Z(-2.4)); g.arc(X(sx * R.GX), Z(0), 2.4 * S, sx > 0 ? Math.PI / 2 : -Math.PI / 2, sx > 0 ? Math.PI * 1.5 : Math.PI / 2); g.closePath(); g.fill(); g.stroke();
      }
      // team names in the neutral zone ends
      g.font = `900 ${1.1 * S}px Bungee, Impact, sans-serif`; g.fillStyle = home.colors.primary + 'aa';
      g.save(); g.translate(X(-R.GX + 3.2), Z(0)); g.rotate(-Math.PI / 2); g.fillText(home.name.toUpperCase(), 0, 0); g.restore();
      g.fillStyle = away.colors.primary + 'aa';
      g.save(); g.translate(X(R.GX - 3.2), Z(0)); g.rotate(Math.PI / 2); g.fillText(away.name.toUpperCase(), 0, 0); g.restore();
    });
  }

  function adTex(ad) {
    return canvasTex(512, 64, (g, w, h) => {
      g.fillStyle = ad.bg; g.fillRect(0, 0, w, h);
      g.fillStyle = ad.fg; g.font = '900 34px Impact, Arial Black, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      let size = 34; while (g.measureText(ad.text).width > w - 24 && size > 14) { size -= 2; g.font = `900 ${size}px Impact, Arial Black, sans-serif`; }
      g.fillText(ad.text, w / 2, h / 2 + 2);
    });
  }

  function bannerTex(text, col) {
    return canvasTex(128, 256, (g, w, h) => {
      g.fillStyle = col; g.fillRect(0, 0, w, h * 0.85);
      g.beginPath(); g.moveTo(0, h * 0.85); g.lineTo(w / 2, h); g.lineTo(w, h * 0.85); g.fill();
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = 'bold 18px Arial';
      const words = text.split(' '); words.forEach((wd, i) => g.fillText(wd, w / 2, 50 + i * 28));
      g.strokeStyle = '#f2c230'; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h * 0.85 - 12);
    });
  }

  function crackTex() {
    return canvasTex(128, 128, (g, w) => {
      g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 2;
      for (let i = 0; i < 12; i++) {
        let x = w / 2, y = w / 2; const a = Math.random() * Math.PI * 2; g.beginPath(); g.moveTo(x, y);
        for (let s = 0; s < 5; s++) { x += Math.cos(a + (Math.random() - 0.5)) * 13; y += Math.sin(a + (Math.random() - 0.5)) * 13; g.lineTo(x, y); }
        g.stroke();
      }
      g.beginPath(); g.arc(w / 2, w / 2, 14, 0, Math.PI * 2); g.stroke();
    });
  }

  function buildArena(scene, arenaKey, home, away) {
    const A = SOH.Data.ARENAS[arenaKey] || SOH.Data.ARENAS.community;
    const out = { glass: [], goalLights: [], crowd: null, bottles: [], cracks: [], arena: A, animated: [] };
    const outdoor = A.kind === 'outdoor';
    scene.background = new T.Color(outdoor ? '#0b1530' : A.wall);
    scene.fog = new T.Fog(outdoor ? '#0b1530' : A.wall, 45, 110);

    // lights
    scene.add(new T.HemisphereLight(0xffffff, outdoor ? 0x334466 : 0x556677, 0.75 * A.light));
    const sun = new T.DirectionalLight(0xffffff, 0.75 * A.light); sun.position.set(-10, 30, 18); scene.add(sun);
    const fill = new T.DirectionalLight(0xcfe8ff, 0.3); fill.position.set(15, 20, -20); scene.add(fill);

    // ice
    const ice = new T.Mesh(new T.PlaneGeometry(R.L * 2, R.W * 2), new T.MeshPhongMaterial({ map: iceTexture(home, away), color: 0xd2dfe9, shininess: 110, specular: 0x556677 }));
    ice.rotation.x = -Math.PI / 2; scene.add(ice);
    // skate marks overlay
    const marks = canvasTex(1024, 444, () => {});
    const markMesh = new T.Mesh(new T.PlaneGeometry(R.L * 2, R.W * 2), new T.MeshBasicMaterial({ map: marks, transparent: true, depthWrite: false, opacity: 0.6 }));
    markMesh.rotation.x = -Math.PI / 2; markMesh.position.y = 0.01; scene.add(markMesh);
    out.marks = marks;
    // floor outside rink
    const floor = new T.Mesh(new T.PlaneGeometry(200, 200), mat(outdoor ? '#e8eef5' : '#1a1f26'));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -0.05; scene.add(floor);

    // boards
    const pts = rinkPath(-0.15, 10);
    const boardCol = A.kind === 'farm' || A.kind === 'barn' ? '#8b5a2b' : '#f7f7f7';
    const kick = A.kind === 'farm' ? '#5c3a1e' : '#f2c230';
    const ads = SOH.Data.ADS; let adI = 0;
    for (let i = 0; i < pts.length; i++) {
      const [x0, z0] = pts[i], [x1, z1] = pts[(i + 1) % pts.length];
      const len = Math.hypot(x1 - x0, z1 - z0); if (len < 0.01) continue;
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, ang = Math.atan2(z1 - z0, x1 - x0);
      if (outdoor) {
        // snowbanks instead of boards
        for (let k = 0; k < Math.max(1, Math.round(len / 1.6)); k++) {
          const t = (k + 0.5) / Math.max(1, Math.round(len / 1.6));
          const s = mesh(geo('snow', () => new T.SphereGeometry(1, 10, 8)), mat('#f4f8ff'), x0 + (x1 - x0) * t, 0.1, z0 + (z1 - z0) * t);
          s.scale.set(1.1 + Math.random() * 0.4, 0.55 + Math.random() * 0.3, 1 + Math.random() * 0.3); scene.add(s);
        }
        continue;
      }
      const b = new T.Mesh(new T.BoxGeometry(len + 0.02, 1.1, 0.2), mat(boardCol)); b.position.set(mx, 0.55, mz); b.rotation.y = -ang; scene.add(b);
      const k = new T.Mesh(new T.BoxGeometry(len + 0.02, 0.18, 0.22), mat(kick)); k.position.set(mx, 0.09, mz); k.rotation.y = -ang; scene.add(k);
      const cap = new T.Mesh(new T.BoxGeometry(len + 0.02, 0.08, 0.3), mat(home.colors.primary)); cap.position.set(mx, 1.12, mz); cap.rotation.y = -ang; scene.add(cap);
      // glass on far side and ends only (camera sits on the near side)
      if (mz < 6) {
        const gl = new T.Mesh(new T.PlaneGeometry(len, 1.6), new T.MeshPhongMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.12, shininess: 200, side: T.DoubleSide, depthWrite: false }));
        gl.position.set(mx, 1.95, mz); gl.rotation.y = -ang; scene.add(gl); out.glass.push(gl);
      }
      // ads on straight far/end segments
      if (len > 2 && Math.abs(mz) > R.W - 1 && mz < 0) {
        const segs = Math.floor(len / 6);
        for (let sIdx = 0; sIdx < segs; sIdx++) {
          const ad = ads[adI++ % ads.length];
          const t = (sIdx + 0.5) / segs;
          const p = new T.Mesh(new T.PlaneGeometry(5.6, 0.7), new T.MeshBasicMaterial({ map: adTex(ad) }));
          p.position.set(x0 + (x1 - x0) * t, 0.62, z0 + (z1 - z0) * t + 0.12); scene.add(p);
        }
      }
      if (len > 2 && Math.abs(mx) > R.L - 1) {
        const ad = ads[adI++ % ads.length];
        const p = new T.Mesh(new T.PlaneGeometry(Math.min(5.6, len - 0.4), 0.7), new T.MeshBasicMaterial({ map: adTex(ad) }));
        p.position.set(mx - Math.sign(mx) * 0.12, 0.62, mz); p.rotation.y = -Math.sign(mx) * Math.PI / 2; scene.add(p);
      }
    }

    // nets
    for (const side of [1, -1]) {
      const g = new T.Group(); g.position.set(side * R.GX, 0, 0); scene.add(g);
      const red = phong('#d01c1c', 80);
      const postG = geo('post', () => new T.CylinderGeometry(0.06, 0.06, R.GH, 8));
      for (const z of [-R.GW / 2, R.GW / 2]) g.add(mesh(postG, red, 0, R.GH / 2, z));
      const bar = mesh(geo('bar', () => new T.CylinderGeometry(0.06, 0.06, R.GW, 8)), red, 0, R.GH, 0); bar.rotation.x = Math.PI / 2; g.add(bar);
      const netTex = canvasTex(64, 64, (c, w) => { c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 2; for (let i = 0; i < w; i += 8) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, w); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(w, i); c.stroke(); } });
      netTex.wrapS = netTex.wrapT = T.RepeatWrapping; netTex.repeat.set(5, 2);
      const netMat = new T.MeshBasicMaterial({ map: netTex, transparent: true, side: T.DoubleSide, depthWrite: false });
      const back = mesh(new T.PlaneGeometry(R.GW, R.GH * 0.9), netMat, side * R.GD * 0.9, R.GH * 0.45, 0); back.rotation.y = Math.PI / 2; g.add(back);
      for (const z of [-R.GW / 2, R.GW / 2]) { const sNet = mesh(new T.PlaneGeometry(R.GD, R.GH), netMat, side * R.GD / 2, R.GH / 2, z); g.add(sNet); }
      const top = mesh(new T.PlaneGeometry(R.GD, R.GW), netMat, side * R.GD / 2, R.GH, 0); top.rotation.x = Math.PI / 2; g.add(top);
      const base = mesh(new T.BoxGeometry(R.GD, 0.05, R.GW), mat('#ffffff'), side * R.GD / 2, 0.03, 0); g.add(base);
      // water bottle on top of the net
      const bottle = mesh(geo('bottle', () => new T.CylinderGeometry(0.08, 0.08, 0.3, 8)), mat('#29b6f6'), side * 0.5, R.GH + 0.18, 0.6);
      scene.add(bottle); bottle.position.add(g.position);
      out.bottles.push({ mesh: bottle, side, home: bottle.position.clone(), vel: new T.Vector3(), flying: false });
      // goal light
      const light = mesh(geo('glight', () => new T.SphereGeometry(0.28, 12, 10)), new T.MeshBasicMaterial({ color: 0x550000 }), side * (R.L + 0.3), 3.2, 0);
      scene.add(light);
      const pl = new T.PointLight(0xff2020, 0, 26); pl.position.set(side * (R.L - 1), 3.5, 0); scene.add(pl);
      out.goalLights.push({ mesh: light, light: pl, side });
    }

    // stands + crowd
    if (!outdoor) {
      const seatMat = mat(A.seats);
      for (let r = 0; r < 7; r++) {
        const st = new T.Mesh(new T.BoxGeometry(R.L * 2 + 6, 0.6, 1.3), seatMat); st.position.set(0, 0.6 + r * 0.75, -R.W - 3.2 - r * 1.3); scene.add(st);
        for (const sx of [-1, 1]) { const se = new T.Mesh(new T.BoxGeometry(1.3, 0.6, R.W * 2 + 2), seatMat); se.position.set(sx * (R.L + 2.4 + r * 1.3), 0.6 + r * 0.75, -2); scene.add(se); }
      }
      const wall = new T.Mesh(new T.PlaneGeometry(140, 40), mat(A.wall)); wall.position.set(0, 18, -R.W - 13); scene.add(wall);
      // banners
      A.banners.forEach((b, i) => {
        const bt = bannerTex(b, i % 2 ? home.colors.primary : '#1b2a41');
        const bm = new T.Mesh(new T.PlaneGeometry(2, 4), new T.MeshBasicMaterial({ map: bt, transparent: true }));
        bm.position.set(-12 + i * 8, 12, -R.W - 12.5); scene.add(bm);
      });
      if (home.id === 'leafbirds' || A === SOH.Data.ARENAS.maplegrove) {
        const extra = ['52-3-1', 'THE WAGON'];
        extra.forEach((b, i) => { const bm = new T.Mesh(new T.PlaneGeometry(2, 4), new T.MeshBasicMaterial({ map: bannerTex(b, '#b0122b'), transparent: true })); bm.position.set(20 + i * 4, 12, -R.W - 12.5); scene.add(bm); });
      }
      // scoreboard
      const sbTex = canvasTex(512, 192, () => {});
      const sb = new T.Mesh(new T.BoxGeometry(9, 3.4, 0.6), [mat('#111'), mat('#111'), mat('#111'), mat('#111'), new T.MeshBasicMaterial({ map: sbTex }), mat('#111')]);
      sb.position.set(0, 10.5, -R.W - 9); scene.add(sb); out.scoreboard = sbTex;
      // benches (behind far boards)
      for (const [side, team] of [[-1, home], [1, away]]) {
        const bench = new T.Mesh(new T.BoxGeometry(8, 0.5, 1), mat('#333')); bench.position.set(side * 7, 0.6, -R.W - 1.3); scene.add(bench);
        const wallB = new T.Mesh(new T.BoxGeometry(8, 1.2, 0.2), mat(team.colors.primary)); wallB.position.set(side * 7, 0.6, -R.W - 0.5); scene.add(wallB);
        for (let k = 0; k < 3; k++) {
          const sp = team.roster.skaters[3 + (k % 2)] || team.roster.skaters[0];
          const fig = makeSkater(Object.assign({}, sp, { num: (sp.num + k * 7) % 99 }), team, side < 0 ? 'home' : 'away');
          fig.position.set(side * 7 - 2.5 + k * 2.5, 0.35, -R.W - 1.5); fig.scale.setScalar(0.85);
          fig.userData.parts.shadow.visible = false; scene.add(fig); out.animated.push({ obj: fig, kind: 'bench', t: Math.random() * 6 });
        }
      }
    } else {
      // pond: pine trees, warming house, string lights, fire pits
      const tree = (x, z, s) => { const g = new T.Group(); g.position.set(x, 0, z); g.add(mesh(geo('trunk', () => new T.CylinderGeometry(0.2, 0.25, 1, 6)), mat('#5d4037'), 0, 0.5, 0)); for (let i = 0; i < 3; i++) { const cn = mesh(geo('cone' + i, () => new T.ConeGeometry(1.6 - i * 0.4, 1.8, 8)), mat('#1b5e20'), 0, 1.4 + i * 1.0, 0); g.add(cn); const sn = mesh(geo('snowcap' + i, () => new T.ConeGeometry(1.0 - i * 0.25, 0.6, 8)), mat('#ffffff'), 0, 2.0 + i * 1.0, 0); g.add(sn); } g.scale.setScalar(s); scene.add(g); };
      for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2; tree(Math.cos(a) * (R.L + 8 + Math.random() * 6), Math.sin(a) * (R.W + 8 + Math.random() * 5) - 2, 1.2 + Math.random() * 0.9); }
      const house = new T.Group(); house.position.set(-8, 0, -R.W - 6); scene.add(house);
      house.add(mesh(new T.BoxGeometry(6, 3, 4), mat('#8d3b2b'), 0, 1.5, 0));
      const roof = mesh(new T.ConeGeometry(4.6, 2, 4), mat('#f5f5f5'), 0, 4, 0); roof.rotation.y = Math.PI / 4; house.add(roof);
      house.add(mesh(new T.PlaneGeometry(1.2, 1), new T.MeshBasicMaterial({ color: 0xffd27a }), 1.5, 1.8, 2.01));
      house.add(mesh(new T.PlaneGeometry(1.2, 1), new T.MeshBasicMaterial({ color: 0xffd27a }), -1.5, 1.8, 2.01));
      const bulbs = ['#ff5252', '#ffeb3b', '#69f0ae', '#40c4ff', '#ff80ab'];
      for (let i = 0; i < 40; i++) { const x = -R.L + i * (R.L * 2 / 40); const b = mesh(geo('bulb', () => new T.SphereGeometry(0.12, 6, 6)), new T.MeshBasicMaterial({ color: bulbs[i % 5] }), x, 4 + Math.sin(i / 40 * Math.PI * 6) * 0.3, -R.W - 2); scene.add(b); out.animated.push({ obj: b, kind: 'bulb', t: i }); }
      for (const fx of [10, 22]) {
        const fp = new T.Group(); fp.position.set(fx, 0, -R.W - 5); scene.add(fp);
        fp.add(mesh(new T.CylinderGeometry(1, 1.1, 0.5, 12), mat('#444'), 0, 0.25, 0));
        const flame = mesh(new T.ConeGeometry(0.6, 1.4, 8), new T.MeshBasicMaterial({ color: 0xff8a00 }), 0, 1.1, 0); fp.add(flame);
        const fl = new T.PointLight(0xff8a00, 1.2, 12); fl.position.y = 2; fp.add(fl);
        out.animated.push({ obj: flame, kind: 'flame', light: fl, t: fx });
      }
      // stars
      const sg = new T.BufferGeometry(), sp = [];
      for (let i = 0; i < 400; i++) sp.push((Math.random() - 0.5) * 200, 25 + Math.random() * 40, -40 - Math.random() * 60);
      sg.setAttribute('position', new T.Float32BufferAttribute(sp, 3));
      scene.add(new T.Points(sg, new T.PointsMaterial({ color: 0xffffff, size: 0.4 })));
    }
    if (A.kind === 'farm') {
      const barn = new T.Group(); barn.position.set(0, 0, -R.W - 14); scene.add(barn);
      barn.add(mesh(new T.BoxGeometry(40, 12, 2), mat('#9b2d20'), 0, 6, 0));
      for (let i = -3; i <= 3; i++) barn.add(mesh(new T.BoxGeometry(0.4, 12, 2.1), mat('#f5f5f5'), i * 6, 6, 0));
      for (let i = 0; i < 8; i++) { const hb = mesh(geo('hay', () => new T.CylinderGeometry(0.9, 0.9, 1.4, 14)), mat('#d4a84b'), -18 + i * 5, 0.9, -R.W - 2.5); hb.rotation.z = Math.PI / 2; scene.add(hb); }
      const tractor = new T.Group(); tractor.position.set(R.L + 5, 0, -6); scene.add(tractor);
      tractor.add(mesh(new T.BoxGeometry(3, 1.4, 1.8), mat('#2e7d32'), 0, 1.4, 0));
      tractor.add(mesh(new T.BoxGeometry(1.4, 1.4, 1.6), mat('#2e7d32'), -0.6, 2.6, 0));
      for (const [wx, wr] of [[-1, 1.1], [1.2, 0.6]]) for (const wz of [-1, 1]) { const wh = mesh(new T.CylinderGeometry(wr, wr, 0.5, 14), mat('#222'), wx, wr, wz); wh.rotation.x = Math.PI / 2; tractor.add(wh); }
      tractor.rotation.y = -0.6;
    }

    // crowd (instanced): spectators with team colors, they bounce when excited
    const rows = outdoor ? 0 : 7, perRow = outdoor ? 0 : Math.round(46 * A.crowd);
    const sideRows = outdoor ? 0 : 5;
    const total = rows * perRow + sideRows * 2 * Math.round(10 * A.crowd) + (outdoor ? 24 : 0);
    if (total > 0) {
      const bodyM = new T.InstancedMesh(new T.CapsuleGeometry(0.35, 0.5, 3, 8), new T.MeshLambertMaterial(), total);
      const headM = new T.InstancedMesh(new T.SphereGeometry(0.3, 8, 6), new T.MeshLambertMaterial(), total);
      const base = [], cols = [home.colors.primary, home.colors.secondary, away.colors.primary, away.colors.secondary, '#3949ab', '#455a64', '#e53935', '#fdd835'];
      const skins = SOH.Data.SKIN; const c = new T.Color();
      let n = 0;
      const add = (x, y, z) => {
        base.push([x, y, z, Math.random() * 6, Math.random() < 0.5 ? 0 : 1]);
        c.set(x < 0 ? (Math.random() < 0.7 ? cols[Math.floor(Math.random() * 2)] : cols[4 + (n % 4)]) : (Math.random() < 0.7 ? cols[2 + Math.floor(Math.random() * 2)] : cols[4 + (n % 4)]));
        bodyM.setColorAt(n, c); c.set(skins[n % skins.length]); headM.setColorAt(n, c); n++;
      };
      for (let r = 0; r < rows; r++) for (let i = 0; i < perRow; i++) add(-R.L - 1 + (i + Math.random() * 0.5) * ((R.L * 2 + 2) / perRow), 1.4 + r * 0.75, -R.W - 3.2 - r * 1.3);
      for (const sx of [-1, 1]) for (let r = 0; r < sideRows; r++) for (let i = 0; i < Math.round(10 * A.crowd); i++) add(sx * (R.L + 2.4 + r * 1.3), 1.4 + r * 0.75, -R.W + 1 + i * 2.2);
      if (outdoor) for (let i = 0; i < 24; i++) add((i < 12 ? 10 : 22) + Math.cos(i) * 2.2, 0.75, -R.W - 5 + Math.sin(i) * 2.2);
      bodyM.count = headM.count = n;
      scene.add(bodyM); scene.add(headM);
      out.crowd = { bodyM, headM, base, excite: 0 };
      // parents pressed against the glass behind each net
      for (const side of [1, -1]) for (let i = 0; i < 4; i++) {
        const fan = new T.Group(); fan.position.set(side * (R.L + 1.2), 0, -3 + i * 2);
        fan.add(mesh(new T.CapsuleGeometry(0.4, 0.8, 3, 8), mat(i % 2 ? (side > 0 ? away : home).colors.primary : '#37474f'), 0, 1.1, 0));
        fan.add(mesh(geo('fanhead', () => new T.SphereGeometry(0.38, 10, 8)), mat(skins[(i + 2) % skins.length]), 0, 2.1, 0));
        if (!outdoor) scene.add(fan);
        out.animated.push({ obj: fan, kind: 'fan', t: i * 1.3 + side });
      }
    }
    out.crackTex = crackTex();
    return out;
  }

  SOH.Models = { makeSkater, setExpression, Particles, buildArena, canvasTex, shade, jerseyTex };
})(window);
