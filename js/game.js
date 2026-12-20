/* State of Hockey — the match engine.
   Skating physics, puck physics, shooting/passing/checking, goalie + skater AI,
   game flow (faceoffs, periods, overtime, shootout), celebrations, replays, power-ups. */
(function (root) {
  'use strict';
  const SOH = root.SOH = root.SOH || {};
  const T = root.THREE;
  const Core = SOH.Core, R = Core.RINK, M = () => SOH.Models;
  const G = 9.8;
  const rand = (a, b) => a + Math.random() * (b - a);
  const randn = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const len = (x, z) => Math.hypot(x, z);
  const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };

  // Difficulty levels, named after Minnesota youth hockey levels (easiest to hardest).
  const DIFF = {
    mite: { spd: 0.76, react: 0.4, aggro: 0.2, shoot: 0.6, gk: -0.22, reach: 0.8, you: 1.1, myGk: 0.12, help: true, safePass: 0.95 },
    squirt: { spd: 0.84, react: 0.65, aggro: 0.45, shoot: 0.8, gk: -0.08, safePass: 0.85 },
    peewee: { spd: 0.89, react: 0.75, aggro: 0.58, shoot: 0.9, gk: -0.04, safePass: 0.75 },
    bantam: { spd: 0.93, react: 0.85, aggro: 0.7, shoot: 1, gk: 0, safePass: 0.65 },
    highschool: { spd: 1.0, react: 1, aggro: 0.95, shoot: 1.15, gk: 0.05, safePass: 0.5 }
  };
  DIFF.rookie = DIFF.squirt; DIFF.varsity = DIFF.bantam; DIFF.allstate = DIFF.highschool; // old save names

  class Game {
    constructor(renderer, opts) {
      this.r = renderer; this.o = opts;
      this.mode = opts.mode || 'quick';
      this.diff = DIFF[opts.difficulty] || DIFF.bantam;
      this.scene = new T.Scene();
      this.cam = new T.PerspectiveCamera(42, 2, 0.5, 260);
      this.camPos = new T.Vector3(0, 20, 22); this.camLook = new T.Vector3(0, 0, 0);
      this.time = 0; this.speed = 1; this.slowmo = 0;
      this.period = 1; this.periodLen = opts.periodLen || 60; this.clock = this.periodLen;
      this.state = 'intro'; this.stateT = 0;
      this.events = []; this.replayBuf = []; this.replayAcc = 0;
      this.flyers = []; this.powerups = []; this.effects = [{}, {}]; this.puT = rand(9, 14);
      this.inputPrev = {}; this.so = null; this.ended = false; this.paused = false;
      this.markT = 0; this.sbKey = '';
      this.build();
    }

    // ---------- setup ----------
    build() {
      const o = this.o;
      this.arena = M().buildArena(this.scene, o.arena, o.home, o.away);
      this.particles = new (M().Particles)(this.scene, 900);
      this.teams = [this.makeTeam(0, o.home, o.homeLineup, 'home'), this.makeTeam(1, o.away, o.awayLineup, o.awayKit || 'away')];
      // puck
      const pg = new T.Group();
      pg.add(new T.Mesh(new T.CylinderGeometry(R.PUCK_R * 1.25, R.PUCK_R * 1.25, 0.1, 16), new T.MeshPhongMaterial({ color: 0x0a0a0a, shininess: 80 })));
      const halo = new T.Mesh(new T.RingGeometry(0.32, 0.5, 28), new T.MeshBasicMaterial({ color: 0xffc400, transparent: true, opacity: 0.8, depthWrite: false }));
      halo.rotation.x = -Math.PI / 2; halo.position.y = -0.03; pg.add(halo);
      this.scene.add(pg);
      this.puck = { x: 0, y: 0.04, z: 0, vx: 0, vy: 0, vz: 0, owner: null, mesh: pg, halo, shot: null, pass: null, touches: [], lastTeam: -1, trail: 0 };
      // power-up visual template
      this.snow = null;
      if (this.o.arena === 'pond' || this.o.arena === 'backyard') this.setSnow(0.3);
      if (this.o.practice) this.teams[1].skaters.forEach(s => { s.ghost = true; s.mesh.visible = false; });
    }

    makeTeam(ti, data, lineup, kit) {
      const side = ti === 0 ? 1 : -1; // attack direction
      const sk = lineup.skaters.map((p, i) => this.makeSkater(ti, i, p, data, kit));
      const g = this.makeSkater(ti, 3, lineup.goalie, data, kit, true);
      return { i: ti, data, side, skaters: sk, goalie: g, all: sk.concat([g]), score: 0, shots: 0, hits: 0, ctrl: 0, streak: { by: null, n: 0 }, endurance: 1, soGoals: 0, soTaken: 0 };
    }

    makeSkater(ti, idx, p, team, kit, goalie) {
      const opts = {};
      const save = SOH.save || {};
      if (ti === 0 && save.gear) { if (save.gear.stick) opts.stick = save.gear.stick; if (save.gear.helmet) opts.helmet = save.gear.helmet; if (save.gear.blade) opts.blade = save.gear.blade; }
      const mesh = M().makeSkater(goalie ? Object.assign({}, p, { pos: 'G' }) : p, team, kit, opts);
      this.scene.add(mesh);
      const A = Object.assign({ speed: 80, accel: 80, hands: 80, wrist: 80, slap: 80, pass: 80, accuracy: 80, iq: 80, check: 80, agility: 80, reflex: 85, position: 85 }, p.attrs || {});
      const s = { team: ti, idx, p, A, isG: !!goalie, mesh, parts: mesh.userData.parts, x: 0, z: 0, vx: 0, vz: 0, face: ti === 0 ? 0 : Math.PI,
        stam: 1, knock: 0, ay: 0, avy: 0, spinV: 0, spinA: 0, checkT: 0, checkCD: 0, pokeCD: 0, pokeT: 0, dekeT: 0, dekeCD: 0, dekeDir: 1, pickCD: 0, fool: 0,
        charge: -1, otQ: 0, expr: 'focus', exprT: 0, g: 0, a: 0, sog: 0, hits: 0, saves: 0, ga: 0, ai: { t: 0, tx: 0, tz: 0, act: null }, onFire: false, gassed: 0,
        dive: 0, diveDir: 0, hold: 0, lastSpeed: 0, celebrate: null, kobe: p.id === 'kobe', korbin: p.id === 'korbin', rocco: p.id === 'rocco', dad: !!p.belly, gz: 0, stride: Math.random() * 6 };
      M().setExpression(s.parts, 'focus');
      return s;
    }

    // ---------- helpers ----------
    get T0() { return this.teams[0]; }
    user() { return this.o.autoplay ? null : this.T0.skaters[this.T0.ctrl]; }
    eff(ti, id) { return (this.effects[ti][id] || 0) > 0; }
    rating(s, k) {
      let v = s.A[k] || 80;
      const t = s.team;
      if (this.eff(t, 'wagon')) v += 6;
      if (s.onFire) v += 6;
      if (s.kobe && this.clutchOn()) v += 4;
      if (s.gassed > 0) v -= 25;
      return v;
    }
    clutchOn() { return (this.period >= 3 && this.clock <= 15 && Math.abs(this.T0.score - this.teams[1].score) <= 1 && this.state === 'play'); }
    blade(s) {
      const f = s.face, hand = s.p.hand === 'R' ? -1 : 1;
      const wob = s === this.puck.owner ? Math.sin(this.time * 9 + s.idx) * 0.12 : 0;
      return { x: s.x + Math.cos(f) * 1.0 - Math.sin(f) * (0.28 * hand + wob), z: s.z + Math.sin(f) * 1.0 + Math.cos(f) * (0.28 * hand + wob) };
    }
    netX(ti) { return this.teams[ti].side * R.GX; }      // net this team attacks
    ownNetX(ti) { return -this.teams[ti].side * R.GX; }   // net this team defends
    say(cat, vars, pri) { if (SOH.announcer && !this.o.silent) return SOH.announcer.say(cat, Object.assign({ team: this.o.home.name, opp: this.o.away.name }, vars || {}), pri); return false; }
    sfx(name, a) { if (!this.o.silent && SOH.Sfx[name]) SOH.Sfx[name](a); }
    pname(s) { return s.p.first === 'Crimson' || s.p.first === 'Legend' ? s.p.last : (s.p.first + ' ' + (s.p.last || '').replace(/"/g, '')).trim(); }
    emit(type, data) { this.events.push(Object.assign({ type }, data || {})); if (this.o.onEvent) this.o.onEvent(type, data || {}); }

    // ---------- flow ----------
    start() {
      this.faceoff(true);
      this.state = 'intro'; this.stateT = this.o.skipIntro ? 0.1 : 2.6;
      if (this.mode === 'shootout') { this.startShootout(); return; }
      const kobe = this.teams.flatMap(t => t.skaters).find(s => s.kobe);
      if (!this.o.skipIntro) {
        const dream = this.teams.some(t => ['kobe', 'korbin', 'rocco'].every(id => t.skaters.some(s => s.p.id === id)));
        if (dream) { this.say('dream_intro', {}, 3); this.stateT = 6; this.emit('banner', { text: 'THE DREAM TEAM', sub: 'Kobe · Korbin · Rocco · all 99 OVR' }); }
        else if (kobe && Math.random() < 0.8) { this.say('kobe_intro', {}, 3); this.stateT = 6; this.emit('kobeIntro'); }
        else this.say('opening', {}, 3);
      }
    }

    faceoff(first) {
      const pos = [[-1.0, 0], [-6, 5.5], [-11, -3.5]];
      for (const t of this.teams) {
        t.skaters.forEach((s, i) => {
          const p = pos[i] || [-8, 0];
          s.x = p[0] * t.side; s.z = p[1] * (t.side > 0 ? 1 : -1); s.vx = s.vz = 0; s.face = t.side > 0 ? 0 : Math.PI;
          s.knock = 0; s.ay = 0; s.avy = 0; s.spinA = 0; s.checkT = 0; s.charge = -1; s.dekeT = 0; s.fool = 0; s.celebrate = null; s.mesh.visible = !s.ghost;
          if (s.ghost) { s.x = 0; s.z = R.W + 8; }
          M().setExpression(s.parts, 'focus');
        });
        const g = t.goalie; g.x = -t.side * (R.GX - 0.9); g.z = 0; g.vx = g.vz = 0; g.face = t.side > 0 ? 0 : Math.PI; g.hold = 0; g.dive = 0; g.knock = 0; g.mesh.visible = true; g.celebrate = null;
      }
      const P = this.puck; P.x = 0; P.z = 0; P.y = 1.2; P.vx = P.vz = 0; P.vy = 0; P.owner = null; P.shot = null; P.pass = null; P.touches = []; P.dropT = first ? 0 : 0;
      this.arena.bottles.forEach(b => { b.flying = false; b.mesh.position.copy(b.home); b.mesh.rotation.set(0, 0, 0); });
      this.state = 'faceoff'; this.stateT = 1.0;
      if (!first) this.say('faceoff', {}, 0);
    }

    endPeriod() {
      this.sfx('horn', 'end');
      const h = this.T0.score, a = this.teams[1].score;
      const next = Core.afterPeriod(this.period, h, a, { periods: 3 });
      if (next === 'final') return this.finish();
      if (next === 'shootout') return this.startShootout();
      this.state = 'intermission'; this.stateT = 3.2;
      if (next === 'overtime') { this.say('overtime', {}, 3); this.emit('banner', { text: 'OVERTIME', sub: 'Sudden death — next goal wins' }); }
      else { this.say('period', {}, 3); this.emit('banner', { text: 'END OF ' + ['1ST', '2ND', '3RD'][this.period - 1], sub: this.o.home.abbr + ' ' + h + ' – ' + a + ' ' + this.o.away.abbr }); }
      this.period++; this.clock = this.periodLen;
      this.emit('intermission', { period: this.period - 1, overtime: next === 'overtime' });
    }

    finish(extra) {
      if (this.ended) return;
      this.ended = true; this.state = 'final'; this.stateT = 99;
      const h = this.T0.score, a = this.teams[1].score;
      const won = h > a || (extra && extra.forceWin);
      this.sfx('horn', this.o.home.horn || 'goal');
      if (won) {
        const tb = SOH.Data.COMMENTARY['team_beaten_' + this.o.away.id];
        if (this.o.championship) this.say('championship', {}, 3);
        else if (tb && Math.random() < 0.7) this.say('team_beaten_' + this.o.away.id, {}, 3);
        else this.say('win', { team: this.o.home.name, opp: this.o.away.name }, 3);
      } else this.say('lose', { team: this.o.home.name, opp: this.o.away.name }, 3);
      this.teams.forEach(t => t.all.forEach(s => M().setExpression(s.parts, (t.i === 0) === won ? 'happy' : 'sad')));
      if (this.o.fastEnd) { if (this.o.onEnd) this.o.onEnd(this.result(won, extra)); }
      else setTimeout(() => { if (this.o.onEnd && this.ended && !this.disposed) this.o.onEnd(this.result(won, extra)); }, 2600);
    }

    result(won, extra) {
      const all = this.teams.flatMap(t => t.all.map(s => ({ s, team: t.i })));
      const stars = all.map(({ s, team }) => ({ s, team, score: s.g * 3 + s.a * 2 + s.hits * 0.5 + s.sog * 0.3 + s.saves * 0.25 - s.ga * 0.3 + (team === 0 && won ? 0.2 : 0) }))
        .sort((a, b) => b.score - a.score).slice(0, 3).map(x => ({ name: this.pname(x.s), num: x.s.p.num, team: this.teams[x.team].data.abbr, line: x.s.isG ? `${x.s.saves} saves` : `${x.s.g}G ${x.s.a}A, ${x.s.hits} hits`, kobe: x.s.kobe }));
      const pl = t => t.all.map(s => ({ name: this.pname(s), num: s.p.num, g: s.g, a: s.a, sog: s.sog, hits: s.hits, saves: s.saves, isG: s.isG, kobe: s.kobe, id: s.p.id }));
      return { won, home: this.o.home, away: this.o.away, score: [this.T0.score, this.teams[1].score], shots: [this.T0.shots, this.teams[1].shots], hits: [this.T0.hits, this.teams[1].hits],
        saves: [this.T0.goalie.saves, this.teams[1].goalie.saves], stars, players: [pl(this.T0), pl(this.teams[1])], shootout: this.so ? [this.T0.soGoals, this.teams[1].soGoals] : null, mode: this.mode, ot: this.period > 3, extra };
    }

    // ---------- main update ----------
    update(rawDt, input) {
      if (this.paused) return;
      let dt = Math.min(rawDt, 0.05);
      if (this.slowmo > 0) { this.slowmo -= dt; dt *= 0.3; }
      this.time += dt; this.stateT -= dt;
      input = input || {};
      if (this.state === 'replay') { this.updateReplay(rawDt); this.updateCamera(dt); return; }
      this.handleInput(input, dt);
      if (this.state === 'intro') { if (this.stateT <= 0) this.faceoff(true); }
      else if (this.state === 'faceoff') {
        if (this.stateT <= 0) { this.state = 'play'; this.puck.y = 0.6; this.puck.vy = -2; this.sfx('whistle'); }
      } else if (this.state === 'play') {
        if (!this.o.practice && this.mode !== 'shootout') {
          const before = this.clock;
          this.clock -= dt;
          if (this.period === 3 && before > 30 && this.clock <= 30 && Math.abs(this.T0.score - this.teams[1].score) <= 1) this.say('late', {}, 2);
          if (this.clutchOn() && !this._clutchSaid && this.teams.some(t => t.skaters.some(s => s.kobe))) { this._clutchSaid = true; this.say('kobe_clutch', {}, 2); this.emit('banner', { text: 'CLUTCH GENE', sub: 'Kobe Roeder is locked in', small: true }); }
          if (this.clock <= 0) { this.clock = 0; this.endPeriod(); }
        }
        this.updatePowerups(dt);
        if (this.o.dadChallenge) {
          this.T0.endurance -= dt * 0.0042 * (1 + this.T0.skaters.reduce((s, k) => s + len(k.vx, k.vz) / 12, 0));
          if (this.T0.endurance <= 0 && !this.ended) { this.say('dads_tired', {}, 3); this.emit('banner', { text: 'OUT OF GAS', sub: 'The Dads have retired to the parking lot' }); this.finish({ gassed: true }); }
        }
      } else if (this.state === 'goal') {
        if (this.stateT <= 0) { if (this.replayOK && SOH.settings && SOH.settings.replays !== false && !this.o.autoplay) this.startReplay(); else this.afterGoal(); }
      } else if (this.state === 'intermission') {
        if (this.stateT <= 0) this.faceoff(false);
      } else if (this.state === 'so_setup') {
        if (this.stateT <= 0) { this.state = 'so_play'; this.stateT = 7; this.sfx('whistle'); }
      } else if (this.state === 'so_play') {
        this.updateShootoutAttempt();
      }
      const live = this.state === 'play' || this.state === 'so_play' || this.state === 'goal' || this.state === 'faceoff' || this.state === 'intro' || this.state === 'final' || this.state === 'intermission' || this.state === 'so_setup';
      if (live) {
        for (const t of this.teams) {
          for (const s of t.skaters) this.updateSkater(s, dt, input);
          this.updateGoalie(t.goalie, dt);
        }
        this.collide(dt);
        this.updatePuck(dt);
        this.effects.forEach(e => { for (const k in e) e[k] -= dt; });
      }
      this.updateVisuals(dt);
      this.updateCamera(dt);
      this.record(dt);
    }

    // ---------- input ----------
    handleInput(inp, dt) {
      const prev = this.inputPrev;
      const down = k => inp[k] && !prev[k], up = k => !inp[k] && prev[k];
      this.inputPrev = { A: inp.A, B: inp.B, C: inp.C, T: inp.T };
      const u = this.user();
      if (!u) return;
      if (this.state !== 'play' && this.state !== 'so_play') {
        if (u.charge >= 0 && up('A')) u.charge = -1;
        return;
      }
      const P = this.puck, mine = P.owner === u, teamHas = P.owner && P.owner.team === 0 && !P.owner.isG;
      // A: shoot (tap) / slap (hold) / one-timer / body check
      if (down('A')) {
        if (mine) u.charge = 0;
        else if (teamHas) { this.aiShoot(P.owner, 0.5); }
        else if ((P.pass && P.pass.to === u) || (!P.owner && len(P.x - u.x, P.z - u.z) < 5)) { u.otQ = 0.7; if (!P.owner && !P.pass) this.check(u); }
        else this.check(u);
      }
      if (mine && u.charge >= 0) {
        if (inp.A) u.charge = Math.min(1.2, u.charge + dt);
        if (up('A') || !inp.A) {
          const c = u.charge; u.charge = -1;
          if (c < 0.22) this.shoot(u, 0.6, 'wrist'); else this.shoot(u, Math.min(1, (c - 0.1) / 0.75), 'slap');
        }
      } else if (!mine) u.charge = -1;
      if (down('B')) {
        if (mine) this.pass(u, this.inputDir(inp));
        else if (teamHas) this.pass(P.owner, null, u);
        else this.switchPlayer(true);
      }
      if (down('C')) { if (mine) this.deke(u); else this.poke(u); }
    }
    inputDir(inp) { return { x: inp.x || 0, z: inp.y || 0 }; }

    switchPlayer(manual) {
      const t = this.T0, P = this.puck;
      if (P.owner && P.owner.team === 0) return;
      let best = t.ctrl, bd = Infinity;
      t.skaters.forEach((s, i) => { const d = len(s.x - P.x, s.z - P.z) + (i === t.ctrl ? (manual ? 6 : -3) : 0); if (d < bd) { bd = d; best = i; } });
      if (manual && best === t.ctrl) best = (t.ctrl + 1) % t.skaters.length;
      t.ctrl = best; this.switchCD = 1.2;
    }

    // ---------- skater ----------
    updateSkater(s, dt, inp) {
      const t = this.teams[s.team], P = this.puck;
      if (!s.mesh.visible) { s.vx = s.vz = 0; return; }
      s.checkCD -= dt; s.pokeCD -= dt; s.dekeCD -= dt; s.pickCD -= dt; s.otQ -= dt; s.checkT -= dt; s.dekeT -= dt; s.pokeT -= dt; s.exprT -= dt;
      if (s.fool > 0) s.fool -= dt;
      if (s.gassed > 0) { s.gassed -= dt; }
      // airborne / knocked down
      if (s.ay > 0 || s.avy > 0) { s.avy -= G * dt; s.ay += s.avy * dt; if (s.ay <= 0) { s.ay = 0; s.avy = 0; this.sfx('boards', 3); this.particles.burst(s.x, 0.1, s.z, 14, 3, '#ffffff', 0.5); } }
      if (s.knock > 0) {
        s.knock -= dt; s.vx *= (1 - 2.2 * dt); s.vz *= (1 - 2.2 * dt);
        if (s.knock <= 0) M().setExpression(s.parts, 'focus');
        this.integrate(s, dt); return;
      }
      let dx = 0, dz = 0, turbo = false;
      const u = this.user();
      const live = this.state === 'play' || this.state === 'so_play';
      if (s.celebrate) { const c = s.celebrate; dx = c.x - s.x; dz = c.z - s.z; const d = len(dx, dz); if (d < 0.8) { dx = dz = 0; } else { dx /= d; dz /= d; } }
      else if (!live) { /* hold position */ }
      else if (s === u) { dx = inp.x || 0; dz = inp.y || 0; turbo = !!inp.T; const l = len(dx, dz); if (l > 1) { dx /= l; dz /= l; } }
      else if (s.fool > 0) { s.face += dt * 14; }
      else { const a = this.ai(s, dt); dx = a.x; dz = a.z; turbo = a.turbo; }

      // stamina / turbo
      const dadMul = s.dad ? 2.2 : 1;
      const me = s === u; // the human's turbo lasts longer and refills faster
      if (turbo && me && SOH.settings && SOH.settings.unlimitedTurbo) s.stam = 1; // Settings > Unlimited turbo
      else if (turbo && s.stam > 0.05) s.stam -= dt * (me ? 0.22 : 0.33) * dadMul; else { turbo = false; s.stam = Math.min(1, s.stam + dt * (s.dad ? 0.09 : me ? 0.3 : 0.2)); }
      if (s.dad && len(s.vx, s.vz) > 6) s.stam -= dt * 0.05;
      if (s.dad && s.stam < 0.1 && s.gassed <= 0) { s.gassed = 3; s.stam = 0.35; if (Math.random() < 0.6) this.say('dads_tired', {}, 1); }

      let maxSp = 8.4 + (this.rating(s, 'speed') - 80) * 0.075;
      let acc = 21 + (this.rating(s, 'accel') - 80) * 0.3;
      if (s.team === 1 || (s !== u)) maxSp *= (s.team === 1 ? this.diff.spd : 0.95);
      if (s.team === 0) maxSp *= this.diff.you || 1;
      if (turbo) { maxSp *= 1.32; acc *= 1.35; }
      if (this.eff(s.team, 'turbo')) { maxSp *= 1.45; acc *= 1.5; }
      if (P.owner === s) maxSp *= 0.93;
      if (s.charge > 0) maxSp *= 0.75;
      if (s.gassed > 0) maxSp *= 0.5;
      const icy = this.eff(0, 'vortex') || this.eff(1, 'vortex') ? 0.6 : 1;
      const want = len(dx, dz);
      const sp = len(s.vx, s.vz);
      if (want > 0.08) {
        const tvx = dx * maxSp, tvz = dz * maxSp;
        let ax = tvx - s.vx, az = tvz - s.vz; const al = len(ax, az);
        // turning at speed is slower (momentum); reversing triggers a hockey stop
        const dot = sp > 0.1 ? (s.vx * dx + s.vz * dz) / sp : 1;
        let a = acc * icy * (dot < -0.2 ? 1.6 : 1) * (0.75 + (this.rating(s, 'agility') - 80) * 0.01);
        if (dot < -0.2 && sp > 6) this.spray(s, sp);
        if (al > a * dt) { ax = ax / al * a * dt; az = az / al * a * dt; }
        s.vx += ax; s.vz += az;
        const tf = Math.atan2(dz, dx);
        s.face += angDiff(s.face, tf) * Math.min(1, dt * (8 + (this.rating(s, 'agility') - 80) * 0.15));
      } else {
        const f = 1 - (s.celebrate ? 3 : 1.1) * dt * icy;
        if (sp > 7 && (s.vx * s.vx + s.vz * s.vz) * (1 - f * f) > 0 && !s.celebrate && s === u && this.state === 'play' && sp - s.lastSpeed < -0.5) this.spray(s, sp);
        s.vx *= f; s.vz *= f;
      }
      if (s.dekeT > 0) { const pf = s.face + Math.PI / 2 * s.dekeDir; s.vx += Math.cos(pf) * 30 * dt; s.vz += Math.sin(pf) * 30 * dt; }
      s.lastSpeed = sp;
      this.integrate(s, dt);
      // skate marks + skating sound
      if (sp > 4 && Math.random() < dt * 2.5 && s === u) this.sfx('skate');
    }

    integrate(s, dt) {
      s.x += s.vx * dt; s.z += s.vz * dt;
      const c = Core.clampToRink(s.x, s.z, 0.55);
      if (c.hit) {
        const v = Core.bounce(s.vx, s.vz, c.nx, c.nz, 0.3), imp = len(s.vx - v.vx, s.vz - v.vz);
        s.x = c.x; s.z = c.z; s.vx = v.vx; s.vz = v.vz;
        if (imp > 9) { this.sfx('boards', imp); this.shake = 0.3; if (s.ay > 0 || s.knock > 0) this.crackGlass(s.x, s.z); }
      }
      const n = Core.netCollide(s.x, s.z, 0.5);
      if (n.hit) { s.x = n.x; s.z = n.z; const v = Core.bounce(s.vx, s.vz, n.nx, n.nz, 0.2); s.vx = v.vx; s.vz = v.vz; }
    }

    spray(s, sp) {
      const n = Math.min(10, Math.floor(sp));
      for (let i = 0; i < n; i++) this.particles.emit(s.x + rand(-0.3, 0.3), 0.15, s.z + rand(-0.3, 0.3), -s.vx * 0.3 + rand(-2, 2), rand(1, 3.5), -s.vz * 0.3 + rand(-2, 2), '#f5fbff', rand(0.3, 0.6), 9);
      if (!this._sprayT || this.time - this._sprayT > 0.4) { this._sprayT = this.time; if (s === this.user()) this.sfx('skate'); }
    }

    // ---------- actions ----------
    shoot(s, power, kind) {
      const P = this.puck; if (P.owner !== s) return;
      const t = this.teams[s.team], opp = this.teams[1 - s.team], gk = opp.goalie;
      const netX = this.netX(s.team);
      const inZone = (s.x * t.side) > 0 && Math.abs(s.x) < R.GX + 0.2;
      const b = this.blade(s);
      P.owner = null; P.x = b.x; P.z = b.z; P.y = 0.08;
      s.pickCD = 0.35;
      let speed, tx, tz, ty;
      const acc = this.eff(s.team, 'golden') ? 100 : this.rating(s, 'accuracy');
      let rocket = false;
      if (kind === 'slap') { speed = 22 + power * (this.rating(s, 'slap') * 0.2); this.sfx('slap'); this.say('slap', {}, 0); }
      else if (kind === 'onetimer') { speed = 30 + this.rating(s, 'slap') * 0.1; this.sfx('slap'); }
      else { speed = 19 + this.rating(s, 'wrist') * 0.11; this.sfx('stick'); }
      if (s.dad && kind === 'slap') speed *= 1.15;
      if (s.kobe && kind === 'slap' && power > 0.9) { rocket = true; speed = 50; this.sfx('rocket'); this.say('kobe_rocket', {}, 2); this.emit('banner', { text: 'ROEDER ROCKET', small: true }); }
      if (this.eff(s.team, 'rocket')) { speed *= 1.35; rocket = rocket || 'pu'; }
      const facing = { x: Math.cos(s.face), z: Math.sin(s.face) };
      const toNet = { x: netX - P.x, z: -P.z }, dn = len(toNet.x, toNet.z);
      const facingNet = (facing.x * toNet.x + facing.z * toNet.z) / dn;
      // Mite level: the player's shots always go toward the net from the attacking half, aimed away from the goalie.
      const helped = this.diff.help && s.team === 0 && s === this.user();
      if ((inZone && facingNet > -0.2) || (helped && (s.x * t.side) > 0)) {
        // aim: far corner from goalie, or where the stick (joystick) points
        const u = this.user(), inp = SOH.input || {};
        let side = gk.z >= P.z * 0.15 ? -1 : 1;
        if (!helped && s === u && Math.abs(inp.y || 0) > 0.35 && !(SOH.settings && SOH.settings.assist === false)) side = Math.sign(inp.y);
        if (!helped && Math.random() < 0.25) side = -side;
        tx = netX; tz = side * (R.GW / 2 - 0.55);
        ty = kind === 'slap' ? rand(0.25, 1.15) : rand(0.12, 1.0);
        const err = ((1 - acc / 100) * 1.8 + (kind === 'slap' ? (1 - power) * 0.35 : 0) + (dn > 15 ? 0.3 : 0)) * (helped ? 0.4 : 1);
        tz += randn() * err; ty = clamp(ty + randn() * err * 0.5, 0.05, 2.2);
        // aim "assist" off: shoot where you face
        if (!helped && SOH.settings && SOH.settings.assist === false && s === u) { tz = P.z + facing.z / Math.max(0.2, Math.abs(facing.x)) * Math.abs(netX - P.x); }
      } else {
        tx = P.x + facing.x * 20; tz = P.z + facing.z * 20; ty = 0.2;
      }
      const dx = tx - P.x, dz = tz - P.z, dl = len(dx, dz) || 1, tt = dl / speed;
      P.vx = dx / dl * speed + s.vx * 0.3; P.vz = dz / dl * speed + s.vz * 0.3;
      P.vy = clamp((ty - P.y) / tt + 0.5 * G * tt, 0, 14);
      P.shot = { by: s, team: s.team, kind, speed, t: 0, rocket, helped, onNet: (inZone || helped) && Math.abs(tz) < R.GW / 2 && ty < R.GH, goalieZ: gk.z, counted: false, clutch: s.kobe && this.clutchOn(), snipe: s.rocco && kind !== 'slap' };
      P.pass = null; P.trail = speed > 28 ? 1 : 0;
      s.parts.stickPivot.rotation.x = -0.9; s.swing = 0.25;
      this.particles.burst(P.x, 0.1, P.z, 6, 3, '#ffffff', 0.3);
      this.emit('shot', { team: s.team, kind });
    }

    pass(s, dir, forceTo) {
      const P = this.puck; if (P.owner !== s) return;
      const t = this.teams[s.team];
      const mates = t.skaters.filter(m => m !== s && m.knock <= 0);
      if (!mates.length) return;
      const human = s.team === 0 && !this.o.autoplay;
      const target = forceTo || Core.choosePassTarget(s, dir || { x: 0, z: 0 }, mates.map(m => Object.assign(m, { open: this.openness(m) + (human ? (this.laneClear(s, m, 1) ? 1.5 : -1.5) : 0) })), t.side);
      if (!target) return;
      const speed = 17 + this.rating(s, 'pass') * 0.075;
      const d0 = len(target.x - s.x, target.z - s.z), tt = d0 / speed;
      let ax = target.x + target.vx * tt * 0.85, az = target.z + target.vz * tt * 0.85;
      const c = Core.clampToRink(ax, az, 1.2); ax = c.x; az = c.z;
      const b = this.blade(s);
      P.owner = null; P.x = b.x; P.z = b.z; P.y = 0.05;
      const dx = ax - P.x, dz = az - P.z, dl = len(dx, dz) || 1;
      const err = (1 - this.rating(s, 'pass') / 100) * 0.22 * randn();
      const ang = Math.atan2(dz, dx) + err;
      P.vx = Math.cos(ang) * speed; P.vz = Math.sin(ang) * speed; P.vy = 0;
      // Pass help for the player: the puck curves toward the teammate, who catches it from farther away,
      // and most passes can't be picked off (how many depends on the level).
      const helped = human && this.state !== 'so_play';
      P.pass = { to: target, by: s, t: 0, helped, safe: helped && Math.random() < (this.diff.safePass || 0.7) }; P.shot = null;
      s.pickCD = 0.3; s.swing = 0.15;
      this.sfx('pass');
      if (s.team === 0 && !this.o.autoplay && this.state !== 'so_play') { this.T0.ctrl = this.T0.skaters.indexOf(target); }
      this.emit('pass', { team: s.team });
    }

    laneClear(a, b, oppTeam) {
      const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1;
      for (const o of this.teams[oppTeam].skaters) {
        if (!o.mesh.visible || o.knock > 0) continue;
        const t = clamp(((o.x - a.x) * dx + (o.z - a.z) * dz) / L2, 0, 1);
        if (len(a.x + dx * t - o.x, a.z + dz * t - o.z) < 1.3) return false;
      }
      return true;
    }
    openMate(s) {
      const t = this.teams[s.team]; let best = null, bs = -1;
      for (const m of t.skaters) {
        if (m === s || m.knock > 0 || !m.mesh.visible) continue;
        if (!this.laneClear(s, m, 1 - s.team)) continue;
        const sc = this.openness(m) + (m.x * t.side) * 0.02;
        if (sc > bs) { bs = sc; best = m; }
      }
      return best;
    }

    openness(m) {
      const opp = this.teams[1 - m.team];
      let dmin = 99; for (const o of opp.skaters) if (o.mesh.visible) dmin = Math.min(dmin, len(o.x - m.x, o.z - m.z));
      return clamp(dmin / 6, 0, 1);
    }

    check(s) {
      if (s.checkCD > 0 || s.knock > 0) return;
      if (this.eff(1 - s.team, 'nice')) return; // Minnesota Nice: no checking
      s.checkCD = 0.9; s.checkT = 0.4;
      const f = s.face; const boost = 7 + (this.rating(s, 'check') - 80) * 0.1;
      s.vx += Math.cos(f) * boost; s.vz += Math.sin(f) * boost;
      s.parts.rig.rotation.x = 0.3;
    }

    poke(s) {
      if (s.pokeCD > 0 || s.knock > 0) return;
      s.pokeCD = 0.55; s.pokeT = 0.25;
      const P = this.puck, c = P.owner;
      if (!c || c.team === s.team) {
        // poke a loose puck
        if (!c) { const b = this.blade(s); if (len(P.x - b.x, P.z - b.z) < 1.6 && P.y < 0.5) { P.vx += Math.cos(s.face) * 6; P.vz += Math.sin(s.face) * 6; } }
        return;
      }
      if (c.isG) return;
      const dx = c.x - s.x, dz = c.z - s.z, d = len(dx, dz);
      const facing = (dx * Math.cos(s.face) + dz * Math.sin(s.face)) / (d || 1);
      if (d < 2.6 && facing > 0.2 && c.dekeT <= 0) {
        const chance = 0.45 + (this.rating(s, 'hands') + this.rating(s, 'iq') - this.rating(c, 'hands') * 2) * 0.012 + (d < 1.4 ? 0.2 : 0);
        if (Math.random() < chance) {
          P.owner = null; c.pickCD = 0.6;
          P.vx = -dx / d * 4 + rand(-2, 2) + c.vx * 0.5; P.vz = -dz / d * 4 + rand(-2, 2) + c.vz * 0.5;
          this.sfx('stick', 0.6); this.say('steal', {}, 1); this.emit('steal', { team: s.team });
          if (c.kobe) this.say('kobe_miss', {}, 0);
        }
      }
    }

    deke(s) {
      if (s.dekeCD > 0) return;
      s.dekeCD = 0.8; s.dekeT = 0.4; s.dekeDir = -s.dekeDir; s.spinA = Math.random() < 0.5 ? 0.001 : 0; s.spinV = s.spinA ? 16 : 0;
      this.sfx('stick', 0.4);
      const opp = this.teams[1 - s.team];
      let fooled = 0;
      for (const o of opp.skaters) {
        const d = len(o.x - s.x, o.z - s.z);
        if (d < (s.kobe ? 4 : 2.8)) {
          const chance = s.kobe ? 1 : 0.3 + (this.rating(s, 'hands') - this.rating(o, 'iq')) * 0.03;
          if (Math.random() < chance) { o.fool = s.kobe ? 1.1 : 0.7; fooled++; M().setExpression(o.parts, 'dizzy'); o.exprT = 1; }
        }
      }
      if (s.kobe) { this.particles.burst(s.x, 1.2, s.z, 26, 5, '#d1122f', 0.8, 1, 2); if (fooled) { this.say('kobe_deke', {}, 2); this.emit('banner', { text: 'MAPLE GROVE MAGIC', small: true }); } }
      else if (fooled) this.say('deke', {}, 1);
    }

    aiShoot(s, power) { if (this.puck.owner === s) this.shoot(s, power, power > 0.7 ? 'slap' : 'wrist'); }

    // ---------- AI ----------
    ai(s, dt) {
      const t = this.teams[s.team], opp = this.teams[1 - s.team], P = this.puck, side = t.side;
      const me = s, diff = s.team === 1 ? this.diff : DIFF.bantam;
      const so = this.state === 'so_play';
      const goalX = side * R.GX;
      const iq = this.rating(s, 'iq');
      s.ai.t -= dt;
      let tx = s.x, tz = s.z, turbo = false;
      const carrier = P.owner;
      const u = this.user();
      if (carrier === me) {
        const dg = len(goalX - s.x, -s.z);
        let pressure = null, pd = 99;
        for (const o of opp.skaters) { const d = len(o.x - s.x, o.z - s.z); const ahead = ((o.x - s.x) * side) > -0.5; if (d < pd && ahead) { pd = d; pressure = o; } }
        // drive toward the slot, going around defenders
        let laneZ = s.z * 0.6;
        if (pressure && pd < 5) laneZ = pressure.z > s.z ? Math.max(-7, pressure.z - 4) : Math.min(7, pressure.z + 4);
        tx = goalX - side * (so ? 3 : 6.5); tz = laneZ;
        if ((s.x - goalX) * side > -3) { tx = goalX - side * 7; tz = s.z > 0 ? 3 : -3; } // behind/too deep: come out front
        turbo = pd > 4 && dg > 12 && s.stam > 0.4;
        if (s.ai.t <= 0) {
          s.ai.t = 0.15 + Math.random() * 0.15;
          const angleOK = Math.abs(s.z) < 9 && (s.x * side) > 2 && (s.x * side) < R.GX - 0.8;
          const range = (so ? 6 + Math.random() * 3 : 13 + (iq - 80) * 0.15 + (s.dad ? 7 : 0)) * diff.shoot;
          const open = !pressure || pd > 3.2;
          if (angleOK && dg < range && (open || Math.random() < 0.55)) { this.shoot(s, dg > 9 && open ? rand(0.5, 1) : 0.5, dg > 9 && open ? 'slap' : 'wrist'); }
          else if (!so && pressure && pd < 2.6 && Math.random() < 0.5 * (iq / 90) && this.openMate(s)) { this.pass(s, null, this.openMate(s)); }
          else if (pressure && pd < 2.4 && Math.random() < 0.3) { this.deke(s); }
          else if (!so && dg > 22 && Math.random() < 0.08 && this.openMate(s)) this.pass(s, null, this.openMate(s));
          else if (so && this.stateT < 3.5 && dg < 12) this.shoot(s, 0.6, 'wrist');
        }
      } else if (carrier && carrier.team === s.team) {
        // support the puck carrier: get open ahead
        const others = t.skaters.filter(m => m !== carrier);
        const role = others.indexOf(me);
        const adv = clamp(carrier.x * side + 6, -10, R.GX - 6);
        tx = side * adv - (role === 1 ? side * 7 : 0); tz = role === 0 ? (carrier.z > 0 ? -5.5 : 5.5) : (carrier.z > 0 ? 2 : -2);
        if (carrier.isG) { tx = side * (role ? -8 : -2) - side * 6; tz = role ? -6 : 6; }
        turbo = len(tx - s.x, tz - s.z) > 10 && s.stam > 0.5;
      } else if (carrier && carrier.team !== s.team) {
        // defend: closest pressures, others cover
        const chaser = this.closestTo(t, carrier.x, carrier.z, u);
        if (chaser === me && !carrier.isG) {
          const lead = 0.25 + (1 - diff.react) * 0.3;
          tx = carrier.x + carrier.vx * lead - side * 0.6; tz = carrier.z + carrier.vz * lead;
          const d = len(carrier.x - s.x, carrier.z - s.z);
          turbo = d > 3 && s.stam > 0.3;
          if (s.ai.t <= 0) {
            s.ai.t = 0.2 + (1 - diff.react) * 0.4;
            const facing = ((carrier.x - s.x) * Math.cos(s.face) + (carrier.z - s.z) * Math.sin(s.face)) / (d || 1);
            const checker = (this.rating(s, 'check') - 70) / 30;
            if (d < 2.4 && facing > 0.4 && Math.random() < diff.aggro * (0.15 + checker * 0.25) && !this.eff(1 - s.team, 'nice')) this.check(s);
            else if (d < 2.4 && Math.random() < diff.aggro * 0.55) this.poke(s);
          }
        } else {
          // mark the most dangerous uncovered opponent, staying net-side
          const marks = opp.skaters.filter(o => o !== carrier);
          const idx = t.skaters.filter(m => m !== chaser).indexOf(me);
          const mk = marks[idx] || marks[0];
          const own = -side * R.GX;
          tx = mk.x + (own - mk.x) * 0.3; tz = mk.z * 0.75;
        }
      } else {
        // loose puck: closest chases, others spread
        const px = P.x + P.vx * 0.3, pz = P.z + P.vz * 0.3;
        const chaser = this.closestTo(t, px, pz, null);
        if (chaser === me || (u && chaser === u && t.skaters.filter(m => m !== u).sort((a, b) => len(a.x - px, a.z - pz) - len(b.x - px, b.z - pz))[0] === me && len(me.x - px, me.z - pz) < 4)) { tx = px; tz = pz; turbo = len(px - s.x, pz - s.z) > 4 && s.stam > 0.3; }
        else { const role = t.skaters.indexOf(me); tx = clamp(P.x - side * (role === 2 ? 9 : 3), -R.GX + 2, R.GX - 2); tz = role === 1 ? 5 : role === 2 ? -3 : -5; }
      }
      const dx = tx - s.x, dz = tz - s.z, d = len(dx, dz);
      if (d < 0.4) return { x: 0, z: 0, turbo: false };
      const k = Math.min(1, d / 2.5);
      return { x: dx / d * k, z: dz / d * k, turbo };
    }

    closestTo(t, x, z, exclude) {
      let best = null, bd = Infinity;
      for (const s of t.skaters) { if (s === exclude || s.knock > 0 || !s.mesh.visible) continue; const d = len(s.x - x, s.z - z); if (d < bd) { bd = d; best = s; } }
      return best;
    }

    // ---------- goalie ----------
    updateGoalie(g, dt) {
      const t = this.teams[g.team], P = this.puck, def = -t.side; // net at def * GX
      const netX = def * R.GX;
      if (g.knock > 0) { g.knock -= dt; }
      g.dive = Math.max(0, g.dive - dt * 1.8);
      // holding the puck: outlet pass
      if (P.owner === g) {
        g.hold -= dt; P.x = g.x - def * 0.8; P.z = g.z; P.y = 0.9;
        if (g.hold <= 0) {
          const mates = t.skaters.filter(m => m.knock <= 0);
          const tgt = mates.map(m => ({ m, o: this.openness(m) + (m.x * t.side) * 0.02 })).sort((a, b) => b.o - a.o)[0];
          if (tgt) { P.owner = g; const s0 = { x: g.x, z: g.z, vx: 0, vz: 0 }; P.y = 0.05; P.x = g.x + t.side * 1.0; P.owner = null; const dx = tgt.m.x - P.x, dz = tgt.m.z - P.z, dl = len(dx, dz) || 1; P.vx = dx / dl * 20; P.vz = dz / dl * 20; P.vy = 0; P.pass = { to: tgt.m, by: g, t: 0 }; g.pickCD = 0.8; if (t.i === 0 && !this.o.autoplay) this.T0.ctrl = t.skaters.indexOf(tgt.m); this.sfx('pass'); s0.x = 0; }
        }
        return;
      }
      g.pickCD -= dt;
      // track puck: stay on the arc between puck and the net center
      const reflex = this.rating(g, 'reflex') + (g.team === 1 ? this.diff.gk * 100 : 0) + (this.eff(g.team, 'brick') ? 25 : 0) - (this.eff(1 - g.team, 'frozen') ? 25 : 0);
      let tz = clamp(P.z * 0.55, -R.GW / 2 + 0.25, R.GW / 2 - 0.25);
      const out = clamp(1.0 + (Math.abs(P.x - netX) < 16 ? 0.5 : 0), 0.6, 1.6);
      let tx = netX - def * out;
      const shot = P.shot && P.shot.team !== g.team && (P.vx * def) > 4;
      if (shot) {
        const tt = (tx - P.x) / (P.vx || 1e-3);
        if (tt > 0 && tt < 1.2) { tz = clamp(P.z + P.vz * tt, -R.GW / 2 - 0.4, R.GW / 2 + 0.4); g.track = tt; }
      }
      const gs = Math.max(1.5, 4.4 + (reflex - 80) * 0.13) * (shot ? 1.55 : 1);
      const dz = tz - g.z, mv = clamp(dz, -gs * dt, gs * dt);
      g.vz = mv / dt; g.z += mv;
      g.x += (tx - g.x) * Math.min(1, dt * 4); g.vx = 0;
      if (shot && Math.abs(dz) > 0.5 && g.track < 0.35 && g.dive <= 0) { g.dive = 1; g.diveDir = Math.sign(dz); }
      g.face = def > 0 ? Math.PI : 0;
      // cover a slow loose puck in the crease
      if (!P.owner && len(P.x - g.x, P.z - g.z) < 1.3 && len(P.vx, P.vz) < 6 && P.y < 0.5 && g.pickCD <= 0 && this.state === 'play') {
        const opp = this.teams[1 - g.team];
        if (!opp.skaters.some(o => len(o.x - P.x, o.z - P.z) < 0.9)) { this.goalieCatch(g); }
      }
    }

    goalieCatch(g) {
      const P = this.puck; P.owner = g; P.shot = null; P.pass = null; P.vx = P.vz = P.vy = 0; g.hold = 1.0; this.touch(g);
    }

    // Puck crossing the goalie: save or not?
    goalieContact(prev) {
      const P = this.puck;
      if (!P.shot || P.shot.beat) return false;
      for (const t of this.teams) {
        if (t.i === P.shot.team) continue;
        const g = t.goalie;
        const before = prev.x - g.x, after = P.x - g.x;
        if (Math.sign(before) === Math.sign(after) && Math.abs(after) > 0.35) continue;
        const reach = (0.95 + (g.dive > 0 ? 0.6 : 0)) * (g.team === 1 ? this.diff.reach || 1 : 1) + (this.eff(g.team, 'brick') ? 0.5 : 0);
        const dz = Math.abs(P.z - g.z);
        if (dz > reach || P.y > 1.7) continue;
        const sp = len(P.vx, P.vz);
        const reflex = this.rating(g, 'reflex') + (g.team === 1 ? this.diff.gk * 100 : 0) + (this.eff(g.team, 'brick') ? 30 : 0) - (this.eff(1 - g.team, 'frozen') ? 30 : 0);
        const shooter = P.shot.by;
        let p = 0.86 + (reflex - 88) * 0.01 - Math.max(0, sp - 28) * 0.012 - (dz > 0.55 ? 0.15 : 0) - (shooter ? (this.rating(shooter, 'accuracy') - 85) * 0.01 : 0);
        if (P.shot.rocket === true) p -= 0.35; else if (P.shot.rocket) p -= 0.15;
        if (P.shot.clutch) p -= 0.15;
        if (P.shot.snipe) p -= 0.1;
        if (P.shot.kind === 'onetimer') p -= 0.12;
        if (P.shot.deflected) p -= 0.2;
        if (g.team === 0) p += this.diff.myGk || 0;
        if (P.shot.helped) p -= 0.15;
        if (g.knock > 0) p -= 0.3;
        if (this.o.home.id === 'dads' && g.team === 0 && this.o.dadChallenge) p += 0;
        p = clamp(p, 0.15, 0.97);
        if (Math.random() < p) { this.save(g, sp); return true; }
        P.shot.beat = true;
        return false;
      }
      return false;
    }

    save(g, sp) {
      const P = this.puck, t = this.teams[g.team], def = -t.side;
      const shooter = P.shot && P.shot.by;
      if (shooter && !P.shot.counted) { shooter.sog++; this.teams[shooter.team].shots++; P.shot.counted = true; }
      g.saves++;
      this.sfx('save'); this.particles.burst(P.x, P.y, P.z, 10, 4, '#ffffff', 0.4);
      const big = g.dive > 0 || sp > 36;
      if (sp > 34 && Math.random() < 0.5) { g.knock = 0.6; g.x -= def * -0.0; this.say('goalieHit', {}, 1); }
      if (shooter && shooter.kobe) this.say('kobe_miss', {}, 1);
      else if (g.p.omgha && SOH.Data.COMMENTARY['save_' + g.p.first.toLowerCase()] && (big || Math.random() < 0.35)) this.say('save_' + g.p.first.toLowerCase(), {}, 2);
      else if (big) this.say('bigsave', {}, 2); else this.say('save', {}, 1);
      this.emit('save', { team: g.team, big });
      SOH.Sfx.cheer(0.4);
      if (sp > 22 && Math.random() < 0.65) {
        // rebound
        P.vx = -def * rand(3, 8) * -1; P.vx = def * -rand(3, 8); P.vz = rand(-7, 7); P.vy = rand(0.5, 3); P.shot = null; g.pickCD = 0.5;
      } else { this.goalieCatch(g); }
    }

    // ---------- puck ----------
    updatePuck(dt) {
      const P = this.puck;
      if (this.state === 'faceoff' || this.state === 'intro' || this.state === 'intermission' || this.state === 'so_setup') {
        if (this.state === 'so_setup') return;
        P.x = 0; P.z = 0; P.y = this.state === 'faceoff' ? 1.2 : 1.2; return;
      }
      const o = P.owner;
      if (o && !o.isG) {
        const b = this.blade(o); P.x = b.x; P.z = b.z; P.y = 0.05; P.vx = o.vx; P.vz = o.vz; P.vy = 0;
        if (o.knock > 0) this.loosePuck(o);
        return;
      }
      if (o && o.isG) return;
      const prev = { x: P.x, y: P.y, z: P.z };
      const steps = Math.ceil(len(P.vx, P.vz) * dt / 0.25) || 1, h = dt / steps;
      for (let i = 0; i < steps; i++) {
        const pv = { x: P.x, y: P.y, z: P.z };
        P.x += P.vx * h; P.z += P.vz * h; P.y += P.vy * h; P.vy -= G * h;
        if (P.y < 0.04) { P.y = 0.04; if (P.vy < -2) P.vy = -P.vy * 0.3; else P.vy = 0; }
        if (P.shot) { if (this.goalieContact(pv)) return; this.blockCheck(); }
        if (this.state === 'play' || this.state === 'so_play') {
          const goal = Core.checkGoal(pv, P);
          if (goal) { this.goal(goal, P); return; }
        }
        // posts
        for (const sd of [1, -1]) for (const pz of [-R.GW / 2, R.GW / 2]) {
          const px = sd * R.GX;
          if (len(P.x - px, P.z - pz) < 0.22 && P.y < R.GH + 0.1) {
            const nx = (P.x - px), nz = (P.z - pz), nl = len(nx, nz) || 1;
            const v = Core.bounce(P.vx, P.vz, nx / nl, nz / nl, 0.7); P.vx = v.vx; P.vz = v.vz; P.x = px + nx / nl * 0.23; P.z = pz + nz / nl * 0.23;
            if (len(P.vx, P.vz) > 8) { this.sfx('post'); this.say('post', {}, 1); this.emit('post'); }
          }
        }
        const n = Core.netCollide(P.x, P.z, R.PUCK_R, true);
        if (n.hit && P.y < R.GH + 0.2) { P.x = n.x; P.z = n.z; const v = Core.bounce(P.vx, P.vz, n.nx, n.nz, 0.3); P.vx = v.vx; P.vz = v.vz; }
        const c = Core.clampToRink(P.x, P.z, R.PUCK_R);
        if (c.hit) {
          const v = Core.bounce(P.vx, P.vz, c.nx, c.nz, 0.62); const imp = len(P.vx - v.vx, P.vz - v.vz);
          P.x = c.x; P.z = c.z; P.vx = v.vx; P.vz = v.vz;
          if (imp > 6) this.sfx('boards', imp * 0.4);
          if (P.shot) this.shotMissed();
        }
      }
      const f = 1 - (P.y > 0.1 ? 0.05 : 0.45) * dt * (this.eff(0, 'vortex') || this.eff(1, 'vortex') ? 0.5 : 1);
      P.vx *= f; P.vz *= f;
      if (P.shot) { P.shot.t += dt; if (P.shot.t > 1.5) this.shotMissed(); }
      if (P.pass) {
        P.pass.t += dt; if (P.pass.t > 2) P.pass = null;
        else if (P.pass.helped && !P.owner) {
          const b = this.blade(P.pass.to), sp = len(P.vx, P.vz);
          if (sp > 4) {
            const want = Math.atan2(b.z - P.z, b.x - P.x), cur = Math.atan2(P.vz, P.vx);
            let d = want - cur; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
            const turn = clamp(d, -5 * dt, 5 * dt) * (Math.abs(d) < 1.6 ? 1 : 0);
            P.vx = Math.cos(cur + turn) * Math.max(sp, 12); P.vz = Math.sin(cur + turn) * Math.max(sp, 12);
          }
        }
      }
      // pickup
      if (this.state === 'play' || this.state === 'so_play') this.pickup();
      // trail on hard shots
      const sp = len(P.vx, P.vz);
      if (sp > 26) { const col = P.shot && P.shot.rocket === true ? '#ff1a3c' : P.shot && P.shot.rocket ? '#ff7b00' : '#cfefff'; for (let i = 0; i < 2; i++) this.particles.emit(P.x, P.y + 0.05, P.z, rand(-0.4, 0.4), rand(0, 0.5), rand(-0.4, 0.4), col, 0.35, 0); }
      void prev;
    }

    shotMissed() {
      const P = this.puck; if (!P.shot) return;
      const s = P.shot.by; P.shot = P.shot.missed ? P.shot : Object.assign(P.shot, { missed: true });
      if (P.shot.reported) { P.shot = null; return; }
      P.shot.reported = true;
      if (s && !P.shot.beat) {
        const opp = this.teams[1 - s.team], gk = opp.goalie;
        const open = Math.abs(gk.z - P.z) > 1.4 && Math.abs(P.x) > R.GX - 9 && P.shot.speed > 0;
        if (s.kobe) this.say('kobe_miss', {}, 1);
        else if (open && Math.random() < 0.3) this.say('openmiss', {}, 1);
        else this.say('miss', {}, 0);
        SOH.Sfx.groan();
      }
      P.shot = null;
    }

    blockCheck() {
      const P = this.puck, sh = P.shot; if (!sh || sh.t < 0.08) return;
      for (const t of this.teams) for (const s of t.skaters) {
        if (s === sh.by || s.knock > 0) continue;
        const b = this.blade(s), d = len(P.x - s.x, P.z - s.z), db = len(P.x - b.x, P.z - b.z);
        if (t.i !== sh.team && d < 0.6 && P.y < 1.0 && Math.random() < 0.5) {
          P.vx *= -0.25; P.vz = rand(-5, 5); P.vy = 1; P.shot = null; this.sfx('hit', 1); this.emit('block', { team: t.i });
          s.hits += 0; return;
        }
        if (t.i === sh.team && db < 0.55 && P.y < 1.0 && Math.abs(P.x - this.netX(t.i)) < 9 && !sh.deflected && Math.random() < 0.4) {
          // deflection / tip-in
          sh.deflected = true; sh.by = s; const nx = this.netX(t.i) - P.x, nz = rand(-1.6, 1.6) - P.z, nl = len(nx, nz), sp = len(P.vx, P.vz) * 0.85;
          P.vx = nx / nl * sp; P.vz = nz / nl * sp; this.sfx('stick', 0.5); this.touch(s); return;
        }
      }
    }

    pickup() {
      const P = this.puck; if (P.owner || P.y > 0.9) return;
      const sp = len(P.vx, P.vz);
      let best = null, bd = Infinity;
      for (const t of this.teams) for (const s of t.skaters) {
        if (s.knock > 0 || s.pickCD > 0 || s.ay > 0.2 || !s.mesh.visible) continue;
        if (this.state === 'so_play' && s !== this.so.shooter) continue;
        const b = this.blade(s), d = len(P.x - b.x, P.z - b.z);
        let reach = 0.75 + (this.rating(s, 'hands') - 80) * 0.01;
        if (P.pass && P.pass.helped) {
          if (P.pass.to === s) reach += 1.1;                       // easy catch for the intended teammate
          else if (P.pass.safe && s.team !== P.pass.by.team) continue; // this pass can't be picked off
        }
        if (d > reach) continue;
        if (P.shot && P.shot.team === s.team && sp > 10) continue; // don't catch your own team's shot
        if (P.shot && P.shot.team !== s.team && sp > 18 && Math.random() > 0.12) continue;
        if (sp > 30 && Math.random() > 0.3) continue;
        if (d < bd) { bd = d; best = s; }
      }
      if (!best) return;
      const wasPass = P.pass, wasShot = P.shot;
      if (wasShot) this.shotMissed();
      P.owner = best; P.shot = null; P.pass = null;
      this.touch(best);
      if (wasPass) {
        if (wasPass.by.team !== best.team) { this.say('badpass', {}, 1); this.emit('intercept', { team: best.team }); }
        else if (wasPass.to === best && Math.random() < 0.25) this.say('goodpass', {}, 0);
      }
      const u = this.user();
      if (best.team === 0 && !this.o.autoplay && this.state !== 'so_play') this.T0.ctrl = this.T0.skaters.indexOf(best);
      // one-timer
      if (best.otQ > 0 && wasPass && wasPass.by.team === best.team) { best.otQ = 0; this.shoot(best, 1, 'onetimer'); this.say('onetimer', {}, 2); return; }
      if (best !== u) best.otQ = 0;
      // breakaway?
      const t = this.teams[best.team], opp = this.teams[1 - best.team];
      if (this.state === 'play' && best.x * t.side > 0 && opp.skaters.every(o => (o.x - best.x) * t.side < -1.5)) this.say('breakaway', {}, 2);
    }

    touch(s) {
      const P = this.puck, tl = P.touches;
      if (!tl.length || tl[tl.length - 1].s !== s) tl.push({ s, t: this.time });
      if (tl.length > 6) tl.shift();
      P.lastTeam = s.team;
    }

    loosePuck(o) {
      const P = this.puck; P.owner = null; P.vx = o.vx * 0.6 + rand(-3, 3); P.vz = o.vz * 0.6 + rand(-3, 3); o.pickCD = 0.8;
    }

    // ---------- collisions & checks ----------
    collide() {
      const all = this.teams[0].skaters.concat(this.teams[1].skaters);
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
        const a = all[i], b = all[j];
        if (a.ay > 0.5 || b.ay > 0.5 || !a.mesh.visible || !b.mesh.visible) continue;
        if (this.state === 'so_play' && (!a.mesh.visible || !b.mesh.visible)) continue;
        const dx = b.x - a.x, dz = b.z - a.z, d = len(dx, dz), min = 1.05;
        if (d >= min || d < 1e-4) continue;
        const nx = dx / d, nz = dz / d, pen = (min - d) / 2;
        a.x -= nx * pen; a.z -= nz * pen; b.x += nx * pen; b.z += nz * pen;
        const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
        if (a.team !== b.team) {
          if (a.checkT > 0 && a.knock <= 0 && b.knock <= 0) { this.hit(a, b, -rv); continue; }
          if (b.checkT > 0 && a.knock <= 0 && b.knock <= 0) { this.hit(b, a, -rv); continue; }
          // loose-puck battle: carrier can lose it on hard contact
          const P = this.puck;
          if (-rv > 7 && (P.owner === a || P.owner === b) && Math.random() < 0.25) this.loosePuck(P.owner);
        }
        if (rv < 0) { const imp = -rv * 0.8; a.vx -= nx * imp / 2; a.vz -= nz * imp / 2; b.vx += nx * imp / 2; b.vz += nz * imp / 2; }
      }
      // collect power-ups
      for (const pu of this.powerups) {
        if (pu.taken) continue;
        for (const s of all) if (len(s.x - pu.x, s.z - pu.z) < 1.2) { this.takePowerup(pu, s); break; }
      }
    }

    hit(a, b, rel) {
      const power = Math.max(4, rel + len(a.vx, a.vz) * 0.4) * (0.7 + this.rating(a, 'check') / 160) * (this.eff(a.team, 'freight') ? 1.8 : 1) * (this.o.home.farm && a.team === 0 || this.o.away.farm && a.team === 1 ? 1.25 : 1) / (b.dad ? 0.9 : 1) * (a.korbin ? 1.3 : 1) * (b.korbin ? 0.45 : 1);
      a.checkT = 0; a.hits++; this.teams[a.team].hits++;
      const nx = (b.x - a.x), nz = (b.z - a.z), nl = len(nx, nz) || 1;
      b.vx = nx / nl * power * 0.9 + a.vx * 0.3; b.vz = nz / nl * power * 0.9 + a.vz * 0.3;
      a.vx *= 0.3; a.vz *= 0.3;
      b.knock = 0.9 + power * 0.04; M().setExpression(b.parts, 'dizzy'); b.exprT = b.knock;
      if (this.puck.owner === b) this.loosePuck(b);
      const big = power > 11;
      if (big) { b.avy = 4 + power * 0.25; b.ay = 0.01; b.spinV = rand(10, 18) * (Math.random() < 0.5 ? -1 : 1); b.spinA = 0.001; this.flyGear(b); this.slowmo = 0.0; }
      this.sfx('hit', power); SOH.Sfx.vibrate(big ? 60 : 25); this.shake = big ? 0.5 : 0.25;
      SOH.Sfx.cheer(big ? 0.6 : 0.3);
      this.particles.burst(b.x, 1.2, b.z, big ? 24 : 10, big ? 6 : 3, '#ffffff', 0.5);
      if (a.korbin) this.say('korbin_hit', {}, 2);
      else if (b.kobe) this.say('kobe_hit', {}, 2);
      else if ((a.team === 0 ? this.o.home : this.o.away).farm) this.say('farm_hit', {}, 1);
      else if (big && Math.random() < 0.3) this.say('gear', {}, 1);
      else this.say('hit', {}, big ? 2 : 1);
      if (Math.abs(b.z) > R.W - 3 || Math.abs(b.x) > R.L - 4) { if (big || power > 9) this.crackGlass(b.x, b.z); }
      this.emit('hit', { team: a.team, big });
    }

    flyGear(s) {
      const parts = s.parts;
      const spawn = (src, extra) => {
        const m = src.clone(); src.getWorldPosition(m.position); src.visible = false;
        this.scene.add(m);
        this.flyers.push({ m, src, vx: rand(-4, 4) + s.vx * 0.3, vy: rand(5, 8), vz: rand(-4, 4) + s.vz * 0.3, sx: rand(-10, 10), sz: rand(-10, 10), t: 0, extra });
      };
      if (Math.random() < 0.85) spawn(parts.stick);
      if (Math.random() < 0.6 && parts.helmet) spawn(parts.helmet);
    }

    crackGlass(x, z) {
      if (this.arena.arena.kind === 'outdoor' || z > 0 && Math.abs(x) < R.L - 3) return;
      if (this.arena.cracks.length > 12) return;
      const m = new T.Mesh(new T.PlaneGeometry(1.6, 1.6), new T.MeshBasicMaterial({ map: this.arena.crackTex, transparent: true, depthWrite: false }));
      if (Math.abs(x) > R.L - 4 && Math.abs(z) < R.W - 4) { m.position.set(Math.sign(x) * (R.L + 0.1), 1.9, z); m.rotation.y = -Math.sign(x) * Math.PI / 2; }
      else { m.position.set(x, 1.9, -(R.W + 0.1)); }
      m.rotation.z = Math.random() * 6;
      this.scene.add(m); this.arena.cracks.push(m);
      this.sfx('glass'); this.shake = 0.6;
      this.say('glass', {}, 2); this.emit('glass');
    }

    // ---------- goals ----------
    goal(side, P) {
      const ti = side === this.T0.side ? 0 : 1; // team that scored
      const t = this.teams[ti], opp = this.teams[1 - ti];
      if (this.state === 'so_play') { this.so.scored = true; this.so.done = 0.9; this.goalFx(ti, side, P); return; }
      t.score++;
      const tl = P.touches.filter(x => x.s.team === ti && !x.s.isG);
      const scorerT = tl.length ? tl[tl.length - 1] : null;
      let scorer = scorerT ? scorerT.s : this.closestTo(t, P.x, P.z, null);
      const shooter = P.shot && P.shot.by && P.shot.by.team === ti ? P.shot.by : scorer;
      scorer = shooter || scorer;
      scorer.g++;
      if (!P.shot || !P.shot.counted) { scorer.sog++; t.shots++; }
      opp.goalie.ga++;
      const assisters = [];
      for (let i = tl.length - 1; i >= 0 && assisters.length < 2; i--) { const s = tl[i].s; if (s !== scorer && !assisters.includes(s) && this.time - tl[i].t < 12) assisters.push(s); }
      assisters.forEach(s => s.a++);
      // streaks / on fire
      if (t.streak.by === scorer) t.streak.n++; else t.streak = { by: scorer, n: 1 };
      opp.streak = { by: null, n: 0 }; opp.skaters.forEach(s => s.onFire = false);
      const fire = t.streak.n >= 2 && !scorer.onFire; if (t.streak.n >= 2) scorer.onFire = true;
      const lateGWG = (this.period > 3) || (this.period === 3 && this.clock < 12 && t.score - opp.score === 1);
      this.goalFx(ti, side, P, scorer, lateGWG);
      // commentary
      const team = t.data, name = this.pname(scorer);
      const empty = opp.goalie.knock > 0 || Math.abs(opp.goalie.z - P.z) > 1.8;
      if (scorer.kobe) {
        if (scorer.g === 3) { this.say('kobe_hat', {}, 3); this.emit('hattrick', { kobe: true }); this.emit('banner', { text: 'HAT TRICK!', sub: 'Kobe Roeder — hats on the ice!' }); }
        else if (scorer.g >= 2) this.say('kobe_again', {}, 3);
        else this.say('kobe_goal', {}, 3);
      } else if (scorer.korbin) this.say('korbin_goal', {}, 3);
      else if (scorer.p.omgha && SOH.Data.COMMENTARY['goal_' + scorer.p.first.toLowerCase()]) this.say('goal_' + scorer.p.first.toLowerCase(), {}, 3);
      else if (scorer.rocco) this.say('rocco_goal', {}, 3);
      else if (team.dream) this.say('dream_goal', {}, 3);
      else if (team.dads) this.say('dads_goal', {}, 3);
      else if (team.farm) this.say('farm_goal', {}, 3);
      else if (team.id === 'crimson') this.say('crimson_goal', {}, 3);
      else if (team.id === 'leafbirds') this.say('leafbirds_goal', {}, 3);
      else if (team.id === 'allstars') this.say('allstars_goal', {}, 3);
      else if (fire) this.say('onfire', { player: name }, 3);
      else if (empty && Math.random() < 0.4) this.say('empty', {}, 3);
      else if (SOH.Data.COMMENTARY['team_goal_' + team.id] && Math.random() < 0.55) this.say('team_goal_' + team.id, { player: name }, 3);
      else this.say('goal', { player: name, team: team.name }, 3);
      if (scorer.g === 3 && !scorer.kobe) this.emit('banner', { text: 'HAT TRICK!', sub: name });
      this.emit('goal', { team: ti, scorer: name, num: scorer.p.num, assists: assisters.map(s => this.pname(s)), kobe: scorer.kobe, gwg: lateGWG, ot: this.period > 3, scorerId: scorer.p.id, scorerG: scorer.g, fire });
      this.state = 'goal'; this.stateT = lateGWG ? 4.6 : 4.0;
      this.replayOK = true; this.goalTeam = ti; this.goalSide = side;
      if (this.period > 3 && !this.o.practice) { this.replayOK = false; this.overtimeWin = true; }
    }

    goalFx(ti, side, P, scorer, slow) {
      const t = this.teams[ti], opp = this.teams[1 - ti];
      const gl = this.arena.goalLights.find(g => g.side === side); if (gl) gl.on = 3.2;
      this.sfx('horn', t.data.horn || (t.data.farm ? 'tractor' : t.data.id === 'omgha' || t.data.id === 'crimson' ? 'train' : 'goal'));
      SOH.Sfx.vibrate([40, 40, 80]);
      if (this.arena.crowd) this.arena.crowd.excite = 3;
      if (slow) { this.slowmo = 1.4; this.emit('banner', { text: this.period > 3 ? 'OVERTIME WINNER' : 'GAME WINNER?', small: true }); }
      // water bottle
      if (P.y > 0.85) { const b = this.arena.bottles.find(x => x.side === side); if (b && !b.flying) { b.flying = true; b.vel.set(-side * rand(1, 3), rand(5, 7), rand(-2, 2)); this.say('bottle', {}, 1); } }
      // confetti/fireworks colors
      const cols = [t.data.colors.primary, t.data.colors.secondary, t.data.colors.accent];
      for (let i = 0; i < 70; i++) this.particles.emit(side * (R.GX + 0.3), rand(0.3, 1.3), rand(-1.5, 1.5), rand(-4, 4) - side * 3, rand(3, 9), rand(-4, 4), cols[i % 3], rand(0.8, 1.6), 6);
      if (t.data.goldBlades) for (let i = 0; i < 60; i++) this.particles.emit(rand(-10, 10) + side * 15, 8, rand(-8, 8), rand(-1, 1), rand(-1, 0), rand(-1, 1), '#ffd700', 3, 1.5);
      if (!scorer) return;
      // celebration choreography
      const kinds = ['jump', 'spin', 'glass', 'guitar', 'kneeslide', 'bow', 'flex', 'airplane', 'snowangel', 'fishing', 'robot'];
      const pick = kinds[Math.floor(Math.random() * kinds.length)];
      const sig = (k) => Math.random() < 0.6 ? k : pick;   // signature celly most of the time
      const kind = scorer.kobe ? sig('kobe') : scorer.korbin ? sig('flex') : scorer.rocco ? sig('bow') : scorer.dad ? 'breather' : t.data.farm ? 'tractor' : pick;
      const cx = side * (R.GX - 7), cz = 4.5;
      scorer.celebrate = { x: cx, z: cz, ox: cx, oz: cz, kind, t: 0, side };
      t.skaters.forEach((s, i) => { if (s !== scorer) s.celebrate = { x: cx - side * (2.6 + i * 0.9), z: cz - 2.6 - i * 0.6, kind: 'hug', t: 0 }; M().setExpression(s.parts, 'happy'); });
      opp.skaters.forEach(s => { s.celebrate = { x: -side * 6 + rand(-3, 3), z: rand(-6, 0), kind: 'sad', t: 0 }; M().setExpression(s.parts, 'sad'); });
      M().setExpression(scorer.parts, 'happy');
      M().setExpression(opp.goalie.parts, 'shock');
      this.celebFocus = scorer;
    }

    // ---------- fun goal celebrations ----------
    fancyCelly(s, c, pr, m, near, dt) {
      const NAMES = { kneeslide: 'THE KNEE SLIDE', bow: 'BOW AND ARROW', flex: 'THE FLEX', airplane: 'THE AIRPLANE', snowangel: 'SNOW ANGEL', fishing: 'GONE ICE FISHING', robot: 'THE ROBOT' };
      if (!NAMES[c.kind]) return;
      pr.cellyPose = true;
      const t = c.t, aL = pr.armL.rotation, aR = pr.armR.rotation, r0L = pr.armL.userData.r0, r0R = pr.armR.userData.r0;
      if (!c.named && t > 1.2 && this.celebFocus === s) { c.named = true; this.emit('banner', { text: NAMES[c.kind], small: true }); }
      const face = c.side > 0 ? 0 : Math.PI;
      if (near && c.kind !== 'bow' && c.kind !== 'airplane' && c.kind !== 'robot') m.rotation.y = 0; // face the camera
      switch (c.kind) {
        case 'kneeslide':
          if (near) { m.position.y = -0.32; pr.rig.rotation.x = -0.25; aL.set(r0L.x, 0, -2.5); aR.set(r0R.x, 0, 2.5); pr.head.rotation.x = -0.35; }
          break;
        case 'bow': {
          if (!near) break;
          m.rotation.y = -face;
          const pull = Math.min(1, t / 1.1);
          aL.set(0, 0, -1.55); aR.set(0, 0, 1.2 + pull * 0.6); pr.stickPivot.rotation.y = 1.2;
          if (!c.fired && t > 1.3) { c.fired = true; this.sfx('pass'); for (let i = 0; i < 26; i++) this.particles.emit(s.x + Math.cos(face) * i * 0.35, 1.5, s.z + Math.sin(face) * i * 0.35, Math.cos(face) * 14, 0.5, Math.sin(face) * 14, i % 2 ? '#ffd700' : '#ffffff', 0.5, 0); }
          break;
        }
        case 'flex': {
          const p = Math.sin(t * 6) * 0.25;
          aL.set(0, 0, -2.4 - p); aR.set(0, 0, 2.4 + p);
          pr.stickPivot.rotation.x = -2.3 + p; m.position.y = Math.abs(Math.sin(t * 6)) * 0.35; pr.rig.rotation.z = Math.sin(t * 12) * 0.12;
          if (near && Math.random() < 0.15) this.particles.emit(s.x, 2.2, s.z, rand(-2, 2), rand(2, 4), rand(-2, 2), '#ffcc33', 0.6, 3);
          break;
        }
        case 'airplane':
          c.x = c.ox + Math.cos(t * 2.2) * 2.6; c.z = c.oz + Math.sin(t * 2.2) * 2.6;
          aL.set(0, 0, -1.6); aR.set(0, 0, 1.6); pr.rig.rotation.z = Math.sin(t * 2.2) * 0.4;
          break;
        case 'snowangel':
          if (!near) break;
          pr.rig.rotation.x = -1.45; m.position.y = -0.1;
          aL.set(0, 0, -0.8 - Math.abs(Math.sin(t * 5)) * 1.4); aR.set(0, 0, 0.8 + Math.abs(Math.sin(t * 5)) * 1.4);
          if (Math.random() < 0.5) this.particles.emit(s.x + rand(-1, 1), 0.2, s.z + rand(-1, 1), rand(-1, 1), rand(1, 2), rand(-1, 1), '#ffffff', 0.7, 2);
          break;
        case 'fishing':
          if (!near) break;
          m.position.y = -0.3; pr.rig.rotation.x = 0.25;
          pr.stickPivot.rotation.x = t < 1.7 ? -0.3 + Math.sin(t * 9) * 0.15 : -1.5;
          if (!c.caught && t > 1.7) { c.caught = true; this.sfx('pass'); for (let i = 0; i < 30; i++) this.particles.emit(s.x + Math.cos(s.face) * 1.5, 0.3, s.z + Math.sin(s.face) * 1.5, rand(-2, 2), rand(4, 8), rand(-2, 2), i % 3 ? '#7fd3ff' : '#c0c0c0', 1, 6); }
          break;
        case 'robot': {
          if (!near) break;
          const step = Math.floor(t * 3);
          pr.rig.rotation.y = (step % 4) * Math.PI / 2;
          aL.set(step % 2 ? -1.2 : 0, 0, -0.3); aR.set(step % 2 ? 0 : -1.2, 0, 0.3);
          m.position.y = (step % 2) * 0.12;
          break;
        }
      }
    }

    afterGoal() {
      if (this.overtimeWin || (this.o.practice && false)) { this.overtimeWin = false; return this.finish(); }
      this.celebFocus = null;
      this.faceoff(false);
    }

    // ---------- replay ----------
    record(dt) {
      if (this.state === 'replay') return;
      this.replayAcc += dt;
      if (this.replayAcc < 1 / 30) return;
      this.replayAcc = 0;
      const ents = [];
      for (const t of this.teams) for (const s of t.all) ents.push(s.mesh.position.x, s.mesh.position.y, s.mesh.position.z, s.mesh.rotation.y, s.parts.rig.rotation.x, s.parts.rig.rotation.z, s.parts.rig.rotation.y);
      this.replayBuf.push({ ents, p: [this.puck.mesh.position.x, this.puck.mesh.position.y, this.puck.mesh.position.z], st: this.state });
      if (this.replayBuf.length > 160) this.replayBuf.shift();
    }
    startReplay() {
      // find frames from ~3.6 seconds before the goal
      const buf = this.replayBuf; const goalIdx = buf.findIndex((f, i) => f.st === 'goal' && (i === 0 || buf[i - 1].st !== 'goal'));
      const end = goalIdx > 0 ? Math.min(buf.length - 1, goalIdx + 20) : buf.length - 1;
      const start = Math.max(0, end - 120);
      this.rp = { frames: buf.slice(start, end + 1), i: 0 };
      if (this.rp.frames.length < 10) return this.afterGoal();
      this.state = 'replay'; this.emit('replay', { on: true });
    }
    updateReplay(dt) {
      const rp = this.rp; rp.i += dt * 30 * 0.55;
      const fi = Math.floor(rp.i);
      if (fi >= rp.frames.length - 1) { this.endReplay(); return; }
      const f = rp.frames[fi]; let k = 0;
      for (const t of this.teams) for (const s of t.all) {
        const e = f.ents; s.mesh.position.set(e[k], e[k + 1], e[k + 2]); s.mesh.rotation.y = e[k + 3]; s.parts.rig.rotation.x = e[k + 4]; s.parts.rig.rotation.z = e[k + 5]; s.parts.rig.rotation.y = e[k + 6]; k += 7;
      }
      this.puck.mesh.position.set(f.p[0], f.p[1], f.p[2]);
      this.particles.update(dt);
    }
    endReplay() { if (this.state !== 'replay') return; this.emit('replay', { on: false }); this.state = 'goal'; this.stateT = 0; this.afterGoal(); }
    skip() {
      if (this.state === 'replay') this.endReplay();
      else if (this.state === 'goal') { this.stateT = 0; this.replayOK = false; this.slowmo = 0; }
      else if (this.state === 'intro') { this.stateT = 0; if (SOH.announcer) SOH.announcer.stop(); }
      else if (this.state === 'intermission' && !this.miniPending) this.stateT = 0;
    }

    // ---------- shootout ----------
    startShootout(rounds) {
      this.so = { round: 0, turn: 0, rounds: rounds || (this.mode === 'shootout' ? 5 : 3), shooter: null, scored: false, done: 0, log: [[], []], challenge: this.mode === 'shootout' };
      if (this.mode !== 'shootout') { this.say('shootout', {}, 3); this.emit('banner', { text: 'SHOOTOUT', sub: 'Best of three' }); }
      this.setupAttempt();
    }
    setupAttempt() {
      const so = this.so;
      const ti = so.challenge ? 0 : so.turn;
      const t = this.teams[ti], opp = this.teams[1 - ti];
      const order = t.skaters.slice().sort((a, b) => Core.overall(b.A) - Core.overall(a.A));
      const shooter = order[(ti === 0 ? t.soTaken : t.soTaken) % order.length];
      so.shooter = shooter; so.scored = false; so.done = 0; so.shotT = 0; so.ti = ti;
      for (const tt of this.teams) {
        for (const s of tt.skaters) { s.mesh.visible = s === shooter; s.x = (s === shooter ? -2 * tt.side : -tt.side * 4); s.z = s === shooter ? 0 : (R.W + 5); s.vx = s.vz = 0; s.knock = 0; s.ay = 0; s.celebrate = null; s.face = tt.side > 0 ? 0 : Math.PI; }
        tt.goalie.mesh.visible = tt === opp; tt.goalie.x = -tt.side * (R.GX - 0.9); tt.goalie.z = 0; tt.goalie.hold = 0;
      }
      if (ti === 0) this.T0.ctrl = this.T0.skaters.indexOf(shooter);
      const P = this.puck; P.owner = shooter; P.shot = null; P.pass = null; P.touches = [];
      this.state = 'so_setup'; this.stateT = 1.4;
      this.emit('so', { round: so.round + 1, team: ti, shooter: this.pname(shooter), kobe: shooter.kobe });
    }
    updateShootoutAttempt() {
      const so = this.so, P = this.puck, sh = so.shooter;
      if (P.owner !== sh && !so.shotT) so.shotT = this.time;
      if (so.done > 0) { so.done -= 1 / 60; if (so.done <= 0) this.resolveAttempt(); return; }
      const t = this.teams[so.ti];
      const pastGoal = (P.x * t.side) > R.GX + 0.5;
      const owner = P.owner;
      if (this.stateT <= 0 || (so.shotT && this.time - so.shotT > 1.3) || (owner && owner.isG) || pastGoal) { so.done = 0.6; if (!so.scored) { this.say('sosave', {}, 2); SOH.Sfx.groan(); } }
    }
    resolveAttempt() {
      const so = this.so, t = this.teams[so.ti];
      t.soTaken++; if (so.scored) { t.soGoals++; this.say('soscore', {}, 2); if (so.shooter.kobe) this.say('kobe_goal', {}, 3); so.shooter.g += 0; }
      so.log[so.ti].push(so.scored);
      this.emit('soResult', { team: so.ti, scored: so.scored, log: so.log });
      if (so.challenge) {
        if (t.soTaken >= so.rounds) { this.T0.score = t.soGoals; this.teams[1].score = 0; return this.finish({ challenge: true, goals: t.soGoals, forceWin: t.soGoals >= 3 }); }
        return this.setupAttempt();
      }
      const H = this.T0, A = this.teams[1];
      const w = Core.shootoutWinner(H.soGoals, A.soGoals, H.soTaken, A.soTaken, so.rounds);
      if (w) { if (w === 'home') H.score++; else A.score++; return this.finish({ shootout: true }); }
      so.turn = 1 - so.turn; if (so.turn === 0) so.round++;
      this.setupAttempt();
    }

    // ---------- power-ups ----------
    updatePowerups(dt) {
      if (!this.o.powerups) return;
      this.puT -= dt;
      if (this.puT <= 0 && this.powerups.filter(p => !p.taken).length < 2) {
        this.puT = rand(10, 16);
        const def = SOH.Data.POWERUPS[Math.floor(Math.random() * SOH.Data.POWERUPS.length)];
        const g = new T.Group();
        const box = new T.Mesh(new T.OctahedronGeometry(0.55), new T.MeshPhongMaterial({ color: def.color, emissive: def.color, emissiveIntensity: 0.5, shininess: 100 }));
        box.position.y = 1; g.add(box);
        const ring = new T.Mesh(new T.RingGeometry(0.8, 1.1, 24), new T.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.7, depthWrite: false }));
        ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; g.add(ring);
        const x = rand(-R.GX + 7, R.GX - 7), z = rand(-R.W + 3, R.W - 3);
        g.position.set(x, 0, z); this.scene.add(g);
        this.powerups.push({ def, x, z, g, box, taken: false, life: 14 });
      }
      for (const p of this.powerups) {
        if (p.taken) continue;
        p.life -= dt; p.box.rotation.y += dt * 3; p.box.position.y = 1 + Math.sin(this.time * 4) * 0.2;
        if (p.life <= 0) { p.taken = true; this.scene.remove(p.g); }
      }
    }
    takePowerup(pu, s) {
      pu.taken = true; this.scene.remove(pu.g);
      const id = pu.def.id, ti = s.team;
      this.effects[ti][id] = 10;
      this.sfx('powerup'); this.particles.burst(pu.x, 1, pu.z, 40, 6, pu.def.color, 0.8);
      this.say('pu_' + id, {}, 2);
      this.emit('powerup', { team: ti, name: pu.def.name, color: pu.def.color, id });
      if (id === 'vortex') this.setSnow(1, 10);
      if (id === 'bighead') { this.teams[1 - ti].all.forEach(o => { o.parts.head.scale.setScalar(2.3); }); setTimeout(() => this.teams[1 - ti].all.forEach(o => o.parts.head.scale.setScalar(o.parts.headBase)), 10000); }
    }

    setSnow(intensity, secs) {
      this.snowLevel = intensity; if (secs) this.snowT = secs;
    }

    // ---------- visuals ----------
    updateVisuals(dt) {
      const u = this.user(), P = this.puck;
      for (const t of this.teams) for (const s of t.all) {
        const m = s.mesh, pr = s.parts;
        m.position.set(s.x, s.ay, s.z);
        m.rotation.y = Math.PI / 2 - s.face;
        const sp = len(s.vx, s.vz);
        // skating stride
        s.stride += dt * (2 + sp * 0.9);
        const st = Math.sin(s.stride) * Math.min(1, sp / 6);
        if (!s.isG) {
          pr.legs[0].rotation.z = 0.25 * st; pr.legs[1].rotation.z = 0.25 * st;
          pr.legs[0].rotation.x = -0.35 * st; pr.legs[1].rotation.x = 0.35 * st;
          pr.body.rotation.x = Math.min(0.5, sp * 0.04) + (s.gassed > 0 ? 0.6 : 0);
          pr.body.position.y = -Math.min(0.15, sp * 0.012) + Math.abs(st) * 0.04;
          pr.body.rotation.z = -st * 0.08;
          // hair flows with speed
          pr.hair.rotation.x = -Math.min(0.7, sp * 0.06) + Math.sin(this.time * 10 + s.idx) * 0.05 * sp / 10;
        } else {
          pr.body.position.y = -0.18; pr.body.rotation.x = 0.25;
          const lean = s.dive > 0 ? s.diveDir * s.dive * 1.1 : 0;
          pr.rig.rotation.z = (t.side > 0 ? 1 : -1) * -lean * 0.9;
          pr.rig.position.x = 0;
          if (s.knock > 0) pr.rig.rotation.x = -0.5 * Math.min(1, s.knock * 2); else pr.rig.rotation.x = 0;
          if (pr.catcher) { pr.catcher.position.y = 1.1 + (s.dive > 0 ? 0.3 : 0); }
          pr.legs.forEach((l, i) => { l.rotation.z = (i ? -1 : 1) * 0.35; });
        }
        // stick animation: charge windup, swing follow-through, poke
        if (!s.isG) {
          let sx = 0, sy = 0;
          if (s.charge > 0) sx = -Math.min(1.5, s.charge * 1.8);
          if (s.swing > 0) { s.swing -= dt; sx = 0.6; }
          if (s.pokeT > 0) { sy = 0; pr.stickPivot.position.z = 0.6; } else pr.stickPivot.position.z = 0.18;
          if (s === P.owner && s.charge < 0) sy = Math.sin(this.time * 9 + s.idx) * 0.25;
          pr.stickPivot.rotation.x += (sx - pr.stickPivot.rotation.x) * Math.min(1, dt * 18);
          pr.stickPivot.rotation.y += (sy - pr.stickPivot.rotation.y) * Math.min(1, dt * 12);
        }
        // knocked: lying tilt; airborne: spin
        if (!s.isG) {
          if (s.spinA) { s.spinA += s.spinV * dt; pr.rig.rotation.y = s.spinA; if (s.ay <= 0 && s.knock <= 0.2) { s.spinA = 0; pr.rig.rotation.y = 0; } }
          else pr.rig.rotation.y = 0;
          const tgt = s.knock > 0 ? (s.ay > 0 ? Math.sin(this.time * 12) * 0.8 : 1.2) : (s.checkT > 0 ? 0.3 : 0);
          pr.rig.rotation.x += (tgt - pr.rig.rotation.x) * Math.min(1, dt * 10);
          if (s.ay > 0) pr.rig.rotation.z += s.spinV * dt * 0.3; else pr.rig.rotation.z *= 0.8;
          if (s.fool > 0) pr.rig.rotation.y = this.time * 14;
        }
        // celebrations
        if (s.celebrate) {
          const c = s.celebrate; c.t += dt;
          const near = len(c.x - s.x, c.z - s.z) < 1.5;
          if (c.kind === 'jump' && near) { m.position.y = Math.abs(Math.sin(c.t * 7)) * 0.9; }
          else if (c.kind === 'spin' || c.kind === 'kobe') { pr.rig.rotation.y = c.t * 9; m.position.y = Math.abs(Math.sin(c.t * 5)) * 0.6; if (c.kind === 'kobe' && Math.random() < 0.5) this.particles.emit(s.x, 2.6, s.z, rand(-3, 3), rand(4, 8), rand(-3, 3), Math.random() < 0.5 ? '#d1122f' : '#ffffff', 1.2, 5); }
          else if (c.kind === 'glass' && near) { pr.stickPivot.rotation.x = Math.sin(c.t * 14) * 1.2 - 0.6; m.position.y = Math.abs(Math.sin(c.t * 7)) * 0.4; }
          else if (c.kind === 'guitar') { pr.stickPivot.rotation.y = Math.sin(c.t * 20) * 0.6; pr.stickPivot.rotation.x = -0.6; }
          else if (c.kind === 'breather' && near) { pr.body.rotation.x = 0.9; m.position.y = 0; }
          else if (c.kind === 'tractor') { pr.stickPivot.rotation.x = -1.4; pr.rig.rotation.z = Math.sin(c.t * 6) * 0.2; }
          else if (c.kind === 'hug' && near) { m.position.y = Math.abs(Math.sin(c.t * 7 + s.idx)) * 0.4; }
          else if (c.kind === 'sad') { pr.head.rotation.x = 0.4; }
          else this.fancyCelly(s, c, pr, m, near, dt);
        } else pr.head.rotation.x = 0;
        if (!s.celebrate && pr.cellyPose) { pr.cellyPose = false; pr.armL.rotation.copy(pr.armL.userData.r0); pr.armR.rotation.copy(pr.armR.userData.r0); pr.body.rotation.x = 0; pr.body.position.y = 0; }
        // eyes look at the puck
        const lx = P.x - s.x, lz = P.z - s.z, ll = len(lx, lz) || 1;
        const local = Math.atan2(lz, lx) - s.face;
        pr.pupils.forEach((p, i) => { p.position.x = 0.19 * (i ? 1 : -1) + clamp(-Math.sin(local) * 0.035, -0.035, 0.035); });
        void ll;
        if (s.exprT <= 0 && s.knock <= 0 && !s.celebrate && this.state === 'play' && s.exprT > -0.05) M().setExpression(pr, 'focus');
        // control ring / on fire
        pr.ring.visible = s === u && this.state !== 'replay';
        pr.arrow.visible = s === u && this.state !== 'replay'; pr.arrow.position.y = 3.7 + Math.sin(this.time * 6) * 0.12;
        if (s === u) pr.ring.material.color.set(P.owner === s ? '#ffeb3b' : '#7cf7ff');
        pr.shadow.scale.setScalar(1 - Math.min(0.5, s.ay * 0.2));
        pr.shadow.position.y = 0.02 - s.ay;
        if (s.onFire && Math.random() < 0.6) this.particles.emit(s.x + rand(-0.3, 0.3), 2.0 + s.ay, s.z + rand(-0.3, 0.3), rand(-0.5, 0.5), rand(1.5, 3), rand(-0.5, 0.5), Math.random() < 0.5 ? '#ff6d00' : '#ffd600', 0.5, -1);
        if ((this.eff(s.team, 'turbo') || this.eff(s.team, 'wagon')) && Math.random() < 0.3 && sp > 5) this.particles.emit(s.x, 0.3, s.z, -s.vx * 0.1, 0.5, -s.vz * 0.1, this.eff(s.team, 'wagon') ? '#f2c230' : '#00e676', 0.4, 0);
      }
      // puck mesh
      const pm = P.mesh; pm.position.set(P.x, P.y, P.z);
      P.halo.material.opacity = 0.65 + Math.sin(this.time * 8) * 0.25; P.halo.position.y = -P.y + 0.02; P.halo.scale.setScalar(1 + Math.min(1.5, P.y * 0.6));
      pm.visible = !(this.state === 'intermission');
      // flying equipment returns to its owner
      for (const f of this.flyers) {
        f.t += dt;
        if (f.t < 1.4) { f.vy -= G * dt; f.m.position.x += f.vx * dt; f.m.position.y = Math.max(0.1, f.m.position.y + f.vy * dt); f.m.position.z += f.vz * dt; f.m.rotation.x += f.sx * dt; f.m.rotation.z += f.sz * dt; if (f.m.position.y <= 0.1) { f.vx *= 0.9; f.vz *= 0.9; f.sx *= 0.9; f.sz *= 0.9; } }
        else { this.scene.remove(f.m); f.src.visible = true; f.dead = true; }
      }
      this.flyers = this.flyers.filter(f => !f.dead);
      // bottles
      for (const b of this.arena.bottles) if (b.flying) { b.vel.y -= G * dt; b.mesh.position.addScaledVector(b.vel, dt); b.mesh.rotation.x += dt * 12; if (b.mesh.position.y < 0.1) { b.mesh.position.y = 0.1; b.vel.multiplyScalar(0.5); b.vel.y = 0; } if (Math.random() < 0.5 && b.vel.y > 0) this.particles.emit(b.mesh.position.x, b.mesh.position.y, b.mesh.position.z, rand(-1, 1), rand(0, 2), rand(-1, 1), '#4fc3f7', 0.6, 5); }
      // goal lights
      for (const g of this.arena.goalLights) { if (g.on > 0) { g.on -= dt; const on = Math.sin(this.time * 18) > 0; g.mesh.material.color.set(on ? '#ff2020' : '#550000'); g.light.intensity = on ? 3 : 0.5; } else { g.mesh.material.color.set('#550000'); g.light.intensity = 0; } }
      // crowd
      const cr = this.arena.crowd;
      if (cr) {
        cr.excite = Math.max(0, cr.excite - dt * 0.8);
        if (!this._crowdM) this._crowdM = new T.Matrix4();
        const mx = this._crowdM, ex = cr.excite;
        const every = cr.base.length > 250 ? 2 : 1; this._cf = (this._cf || 0) + 1;
        for (let i = this._cf % every; i < cr.base.length; i += every) {
          const b = cr.base[i];
          const amp = 0.06 + (ex > 0 ? Math.min(1, ex) * 0.5 * (b[4] ? 1 : 0.6) : 0);
          const y = b[1] + Math.abs(Math.sin(this.time * (ex > 0 ? 9 : 2) + b[3])) * amp;
          mx.makeTranslation(b[0], y, b[2]); cr.bodyM.setMatrixAt(i, mx);
          mx.makeTranslation(b[0], y + 0.72, b[2]); cr.headM.setMatrixAt(i, mx);
        }
        cr.bodyM.instanceMatrix.needsUpdate = true; cr.headM.instanceMatrix.needsUpdate = true;
      }
      for (const a of this.arena.animated) {
        a.t += dt;
        if (a.kind === 'bench') a.obj.position.y = 0.35 + Math.abs(Math.sin(a.t * (cr && cr.excite > 0 ? 8 : 1.5))) * (cr && cr.excite > 0 ? 0.4 : 0.03);
        else if (a.kind === 'fan') a.obj.position.y = Math.abs(Math.sin(a.t * (cr && cr.excite > 0 ? 9 : 2))) * (cr && cr.excite > 0 ? 0.6 : 0.05);
        else if (a.kind === 'flame') { a.obj.scale.y = 1 + Math.sin(a.t * 17) * 0.2; a.light.intensity = 1 + Math.sin(a.t * 23) * 0.3; }
        else if (a.kind === 'bulb') a.obj.visible = Math.sin(this.time * 2 + a.t) > -0.6;
      }
      // snow
      if (this.snowT > 0) { this.snowT -= dt; if (this.snowT <= 0) this.snowLevel = (this.o.arena === 'pond' || this.o.arena === 'backyard') ? 0.3 : 0; }
      if (this.snowLevel > 0) { const n = Math.floor(this.snowLevel * 8 + Math.random()); for (let i = 0; i < n; i++) this.particles.emit(this.camLook.x + rand(-25, 25), 14, rand(-16, 14), rand(-1, 1) + this.snowLevel * 2, -2, rand(-0.5, 0.5), '#ffffff', 5, 0.3); }
      this.particles.update(dt);
      this.updateMarks();
      this.updateScoreboard();
    }

    updateMarks() {
      this.markT++;
      const tex = this.arena.marks, g = tex.userData.ctx, c = tex.userData.canvas;
      const sx = c.width / (R.L * 2), sz = c.height / (R.W * 2);
      if (this.markT % 3 === 0) {
        g.strokeStyle = 'rgba(150,180,205,0.5)'; g.lineWidth = 1.2;
        for (const t of this.teams) for (const s of t.skaters) {
          const sp = len(s.vx, s.vz); if (sp < 3 || s.ay > 0) continue;
          if (!s._mk) s._mk = { x: s.x, z: s.z };
          g.beginPath(); g.moveTo((s._mk.x + R.L) * sx, (s._mk.z + R.W) * sz); g.lineTo((s.x + R.L) * sx, (s.z + R.W) * sz); g.stroke();
          s._mk.x = s.x; s._mk.z = s.z;
        }
        tex.needsUpdate = true;
      }
      if (this.markT % 120 === 0) { g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = 'source-over'; }
    }

    updateScoreboard() {
      const tex = this.arena.scoreboard; if (!tex) return;
      const key = this.T0.score + '-' + this.teams[1].score + '-' + this.period + '-' + Math.ceil(this.clock);
      if (key === this.sbKey) return; this.sbKey = key;
      const g = tex.userData.ctx, w = 512, h = 192;
      g.fillStyle = '#050505'; g.fillRect(0, 0, w, h);
      g.font = 'bold 30px Arial'; g.textAlign = 'center'; g.fillStyle = this.o.home.colors.primary === '#111111' ? '#fff' : '#ffffff';
      g.fillText(this.o.home.abbr, 90, 46); g.fillText(this.o.away.abbr, w - 90, 46);
      g.fillStyle = '#ff3b30'; g.font = 'bold 86px Courier New, monospace';
      g.fillText(String(this.T0.score), 90, 140); g.fillText(String(this.teams[1].score), w - 90, 140);
      g.fillStyle = '#ffd60a'; g.font = 'bold 54px Courier New, monospace';
      const c = Math.ceil(this.clock); g.fillText(Math.floor(c / 60) + ':' + String(c % 60).padStart(2, '0'), w / 2, 90);
      g.font = 'bold 28px Arial'; g.fillStyle = '#fff'; g.fillText(this.period > 3 ? 'OT' : 'PERIOD ' + this.period, w / 2, 150);
      tex.needsUpdate = true;
    }

    // ---------- camera ----------
    updateCamera(dt) {
      const P = this.puck;
      let fx = P.x, fz = P.z;
      const u = this.user();
      if (u && this.state === 'play') { fx = P.x * 0.7 + u.x * 0.3; fz = P.z * 0.7 + u.z * 0.3; }
      if (this.celebFocus && this.state === 'goal') { fx = this.celebFocus.x; fz = this.celebFocus.z; }
      // Goal celebration: swoop in close on the scorer.
      if (this.celebFocus && this.state === 'goal' && this.celebFocus.celebrate) {
        const f = this.celebFocus, sd = f.celebrate.side || 1;
        const pos = new T.Vector3(f.x - sd * 2.2, 3.4, f.z + 6.2), look = new T.Vector3(f.x, 1.1, f.z);
        const k = Math.min(1, dt * 2.6);
        this.camPos.lerp(pos, k); this.camLook.lerp(look, k);
        this.cam.position.copy(this.camPos); this.cam.lookAt(this.camLook);
        return;
      }
      const aspect = this.cam.aspect;
      const portrait = aspect < 1.2;
      const user = (SOH.settings && SOH.settings.camZoom) || 1;
      const zoom = (this.state === 'goal' ? 0.7 : this.state === 'so_play' || this.state === 'so_setup' ? 0.9 : 1) * user;
      const h = (portrait ? 22 : 9.2) * zoom, back = (portrait ? 20 : 14) * zoom;
      // keep the camera from showing too much outside the rink: limit by visible half-width
      const dist = Math.hypot(h, back);
      const halfW = dist * Math.tan(this.cam.fov * Math.PI / 360) * aspect;
      const lim = Math.max(0, R.L + 1.5 - halfW);
      const cx = clamp(fx, -lim, lim);
      let pos, look;
      if (this.state === 'replay') {
        const side = this.goalSide || 1;
        pos = new T.Vector3(side * (R.GX - 10), 5.5, 9); look = new T.Vector3(side * (R.GX - 2), 0.8, 0);
      } else {
        pos = new T.Vector3(cx, h, clamp(fz * 0.35, -4, 5) + back);
        look = new T.Vector3(cx, 0, clamp(fz * 0.55, -6, 5) - 1);
      }
      const k = this.state === 'replay' ? 1 : Math.min(1, dt * 4);
      this.camPos.lerp(pos, k); this.camLook.lerp(look, k);
      this.cam.position.copy(this.camPos);
      if (this.shake > 0) { this.shake -= dt; this.cam.position.x += rand(-1, 1) * this.shake * 0.4; this.cam.position.y += rand(-1, 1) * this.shake * 0.4; }
      this.cam.lookAt(this.camLook);
    }

    render() { this.r.render(this.scene, this.cam); }
    resize(w, h) { this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
    dispose() {
      this.disposed = true;
      this.scene.clear();
    }
  }

  SOH.Game = Game;
  SOH.DIFF = DIFF;
})(window);
