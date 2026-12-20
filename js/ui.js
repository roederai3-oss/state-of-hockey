/* State of Hockey — app shell: menus, controls, HUD, progression, saves. */
(function () {
  'use strict';
  const SOH = window.SOH, D = SOH.Data, Core = SOH.Core, T = window.THREE;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clone = o => JSON.parse(JSON.stringify(o));
  const pick = a => a[Math.floor(Math.random() * a.length)];

  // ---------- persistence ----------
  const SAVE_KEY = 'soh-save-v1', SET_KEY = 'soh-settings-v1';
  const DEF_SAVE = { v: 1, xp: 0, pucks: 100, wins: 0, losses: 0, games: 0, streak: 0, bestStreak: 0, goals: 0, kobeGoals: 0, hits: 0, ach: {}, unlocked: {}, trophies: [], owned: [], gear: {}, custom: [], rosterEdits: {}, crimsonRoster: null, kobeGuest: false, road: null, tourney: null, tourneyWins: 0, customLines: '', last: { home: 'dream', away: 'crimson' } };
  const DEF_SET = { difficulty: 'mite', periodLen: 60, sfx: 0.8, music: 0.5, voice: 0.9, voiceOn: true, captions: true, haptics: true, btnScale: 1, btnAlpha: 0.85, controls: 'easy', unlimitedTurbo: false, miniGames: true, padPos: 'normal', padFade: true, assist: true, autoSwitch: true, replays: true, madness: false, unlockAll: false };
  function load(key, def) { try { const v = JSON.parse(localStorage.getItem(key) || 'null'); return Object.assign(clone(def), v || {}); } catch (e) { return clone(def); } }
  const save = SOH.save = load(SAVE_KEY, DEF_SAVE);
  const settings = SOH.settings = load(SET_KEY, DEF_SET);
  // One-time switch to the new super-easy Mite level for everyone (they can raise it any time).
  if (!settings.miteIntro) { settings.difficulty = 'mite'; settings.miteIntro = true; try { localStorage.setItem(SET_KEY, JSON.stringify(settings)); } catch (e) { /* ignore */ } }
  // Boss games go one level above the player's setting instead of jumping straight to All-State.
  const STEP_UP = { mite: 'squirt', squirt: 'peewee', peewee: 'bantam', bantam: 'highschool', highschool: 'highschool' };
  const LEVELS = [['mite', 'Mite (Super Easy)'], ['squirt', 'Squirt'], ['peewee', 'Peewee'], ['bantam', 'Bantam'], ['highschool', 'High School']];
  settings.difficulty = { rookie: 'squirt', varsity: 'bantam', allstate: 'highschool' }[settings.difficulty] || settings.difficulty;
  function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); localStorage.setItem(SET_KEY, JSON.stringify(settings)); } catch (e) { /* private mode: ignore */ } }
  const level = () => Math.floor(save.xp / 600) + 1;

  // ---------- teams ----------
  function customTeams() { return (save.custom || []).map(c => Object.assign({ custom: true }, c)); }
  function allTeams() { return D.TEAMS.concat(D.SPECIAL_TEAMS, customTeams()); }
  function teamById(id) { return allTeams().find(t => t.id === id) || D.TEAMS[0]; }
  const UNLOCK_TEXT = { win1: 'Win 1 game', win3: 'Win 3 games', win5: 'Win 5 games', beatCrimson: 'Beat the Crimson', state: 'Win a state title' };
  function unlocked(t) { return !t.special || !t.unlock || settings.unlockAll || save.unlocked[t.id]; }
  function withEdits(team) {
    const t = clone(team);
    const ed = save.rosterEdits[t.id] || {};
    const all = t.roster.skaters.concat(t.roster.goalies);
    for (const p of all) if (ed[p.id]) Object.assign(p, ed[p.id]);
    if (t.id === 'crimson' && save.crimsonRoster && save.crimsonRoster.length) {
      const imp = save.crimsonRoster;
      const sk = imp.filter(p => p.pos !== 'G'), gs = imp.filter(p => p.pos === 'G');
      t.roster.skaters = (sk.length >= 3 ? [] : t.roster.skaters.slice(0, 3 - sk.length)).concat(sk.map((p, i) => Object.assign({ id: 'mgi_' + i, hand: 'L', hair: D.HAIR[i % 7], skin: D.SKIN[i % 6], hairStyle: 'flow', attrs: D.makeAttrs(96, 'skill', 'mgi' + i) }, p)));
      if (gs.length) t.roster.goalies = gs.map((p, i) => Object.assign({ id: 'mgig_' + i, hand: 'L', hair: '#2b1a0e', skin: D.SKIN[1], attrs: Object.assign(D.makeAttrs(95, 'balanced', 'mgig' + i), { reflex: 96, position: 95 }) }, p));
    }
    return t;
  }
  function ovr(p) { return Core.overall(p.attrs || {}); }
  function defaultLineup(team, user, pickIds) {
    const t = withEdits(team);
    let sk = t.roster.skaters.slice().sort((a, b) => ovr(b) - ovr(a));
    if (pickIds && pickIds.length === 3) { const chosen = pickIds.map(id => sk.find(p => p.id === id) || (id === 'kobe' ? D.KOBE : null)).filter(Boolean); if (chosen.length === 3) sk = chosen; }
    sk = sk.slice(0, 3);
    if (user && save.kobeGuest && !sk.some(p => p.id === 'kobe')) sk = [clone(D.KOBE)].concat(sk.slice(0, 2));
    const g = (pickIds && pickIds[3] && t.roster.goalies.find(p => p.id === pickIds[3])) || t.roster.goalies[0];
    return { skaters: sk, goalie: g };
  }

  // ---------- renderer & loop ----------
  const canvas = $('gl');
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputEncoding = T.sRGBEncoding;
  let pr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(pr);
  const showroom = new SOH.Showroom(renderer);
  let game = null, active = showroom;
  SOH.announcer = new SOH.Announcer(D.COMMENTARY);
  loadCustomLines();
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    showroom.resize(w, h); if (game) game.resize(w, h);
  }
  window.addEventListener('resize', resize); window.addEventListener('orientationchange', () => setTimeout(resize, 200));
  resize();

  let last = performance.now(), ftAcc = 0, ftN = 0, hudT = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    readKeys();
    try {
      active.update(dt, SOH.input);
      active.render();
      if (active === game) updateHud(dt);
    } catch (e) { console.error(e); }
    // adaptive resolution: aim for 60 fps, fall back toward 30
    ftAcc += dt; ftN++;
    if (ftAcc > 2) {
      const avg = ftAcc / ftN; ftAcc = 0; ftN = 0;
      if (avg > 0.024 && pr > 1) { pr = Math.max(1, pr - 0.25); renderer.setPixelRatio(pr); resize(); }
      else if (avg > 0.03 && pr > 0.75) { pr = Math.max(0.75, pr - 0.1); renderer.setPixelRatio(pr); resize(); }
    }
    hudT += dt;
    requestAnimationFrame(frame);
  }

  // ---------- input ----------
  const input = SOH.input = { x: 0, y: 0, A: false, B: false, C: false, T: false };
  const keys = new Set(); const touchState = { x: 0, y: 0, A: false, B: false, C: false, T: false };
  const KEYMAP = { KeyJ: 'A', Space: 'A', KeyK: 'B', KeyL: 'C', ShiftLeft: 'T', ShiftRight: 'T' };
  window.addEventListener('keydown', e => {
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (SOH.Mini && SOH.Mini.isOpen()) return;
    document.body.classList.add('desktop');
    if (e.code === 'Escape' || e.code === 'KeyP') { if (game && active === game) togglePause(); return; }
    if ((e.code === 'Enter') && game && active === game) game.skip();
    keys.add(e.code); unlockAudio();
    if (/Arrow|Space/.test(e.code) && active === game) e.preventDefault();
  });
  window.addEventListener('keyup', e => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());
  function readKeys() {
    let x = 0, y = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
    const l = Math.hypot(x, y) || 1;
    input.x = x ? x / l : touchState.x; input.y = y ? y / l : touchState.y;
    for (const k of ['A', 'B', 'C', 'T']) input[k] = touchState[k] || (k === 'T' && touchState.boost) || [...keys].some(c => KEYMAP[c] === k);
  }
  // joystick
  const zone = $('stickzone'), stick = $('stick'), knob = stick.querySelector('.knob');
  let stickId = null, sc = { x: 0, y: 0 };
  function setBoost(on) { if (touchState.boost === on) return; touchState.boost = on; stick.classList.toggle('boost', on); $('buttons').querySelector('.b-t').classList.toggle('auto', on); if (on) SOH.Sfx.vibrate(6); }
  function stickHome() { stick.style.left = ''; stick.style.top = ''; knob.style.transform = ''; touchState.x = touchState.y = 0; setBoost(false); }
  zone.addEventListener('pointerdown', e => {
    unlockAudio(); if (stickId !== null) return;
    stickId = e.pointerId; zone.setPointerCapture(e.pointerId);
    sc = { x: e.clientX, y: e.clientY }; stick.style.left = e.clientX + 'px'; stick.style.top = e.clientY + 'px';
    document.body.classList.remove('desktop');
    if (game && (game.state === 'goal' || game.state === 'replay' || game.state === 'intro')) game.skip();
  });
  zone.addEventListener('pointermove', e => {
    if (e.pointerId !== stickId) return;
    const r = 55 * settings.btnScale; let dx = e.clientX - sc.x, dy = e.clientY - sc.y; const d = Math.hypot(dx, dy);
    if (d > r) { dx = dx / d * r; dy = dy / d * r; }
    knob.style.transform = `translate(${dx}px,${dy}px)`;
    const m = Math.min(1, d / r); const dz = d < 6 ? 0 : 1;
    touchState.x = d ? dx / r * dz : 0; touchState.y = d ? dy / r * dz : 0;
    // Auto turbo: push the stick all the way to the edge to skate at full speed.
    setBoost(settings.controls === 'easy' && m > 0.9);
  });
  const stickUp = e => { if (e.pointerId !== stickId) return; stickId = null; stickHome(); };
  zone.addEventListener('pointerup', stickUp); zone.addEventListener('pointercancel', stickUp);
  document.querySelectorAll('#buttons .btn').forEach(b => {
    const k = b.dataset.k;
    b.addEventListener('pointerdown', e => { e.preventDefault(); unlockAudio(); b.setPointerCapture(e.pointerId); touchState[k] = true; b.classList.add('down'); SOH.Sfx.vibrate(8); document.body.classList.remove('desktop'); });
    const up = () => { touchState[k] = false; b.classList.remove('down'); };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
    b.addEventListener('contextmenu', e => e.preventDefault());
  });
  canvas.addEventListener('pointerdown', () => { unlockAudio(); if (game && active === game) game.skip(); });
  let audioOn = false;
  function unlockAudio() { if (audioOn) return; audioOn = true; SOH.Sfx.unlock(); SOH.Sfx.setVolume(settings.sfx); SOH.announcer.unlock(); applySettings(); SOH.Music.unlock(); SOH.Sfx.setCrowdBase(document.body.classList.contains('ingame') ? 0.025 : 0); }
  document.addEventListener('pointerdown', unlockAudio, { once: false, passive: true });

  // ---------- screens ----------
  const SCREENS = ['loading', 'title', 'panel', 'hud', 'pause', 'post'];
  function show(id) {
    SCREENS.forEach(s => $(s).classList.toggle('show', s === id || (id === 'pause' && s === 'hud')));
    document.body.classList.toggle('ingame', id === 'hud' || id === 'pause');
    document.body.classList.toggle('menu', id !== 'hud' && id !== 'pause');
    const inGame = id === 'hud' || id === 'pause';
    if (inGame) SOH.Music.pause(); else SOH.Music.play();
    SOH.Sfx.setCrowdBase(inGame ? 0.025 : 0);
  }
  let backFn = null;
  $('backbtn').addEventListener('click', () => { SOH.Sfx.click(); (backFn || titleScreen)(); });
  function panel(title, html, back, opts) {
    opts = opts || {};
    $('paneltitle').textContent = title; $('panelextra').innerHTML = opts.extra || '';
    $('panelbody').innerHTML = html; $('panelbody').scrollTop = 0;
    $('panel').classList.toggle('full', !!opts.full);
    backFn = back || titleScreen;
    show('panel');
  }
  function toast(msg, ms) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('show'), ms || 2600); }
  function on(sel, ev, fn) { document.querySelectorAll(sel).forEach(el => el.addEventListener(ev, e => fn(e, el))); }
  async function copyText(text, btn) {
    try { await navigator.clipboard.writeText(text); toast('Copied to clipboard'); }
    catch (e) { const ta = btn && btn.parentElement.querySelector('textarea'); if (ta) { ta.value = text; ta.select(); } toast('Select the text and copy it manually'); }
  }

  function poseTeam(team, kit, lineup) {
    const lu = lineup || defaultLineup(team, false);
    const list = lu.skaters.map(p => ({ player: p, team, kit: kit || 'home' }));
    list.push({ player: Object.assign({}, lu.goalie, { pos: 'G' }), team, kit: kit || 'home' });
    showroom.setPlayers(list, 'pose');
    active = showroom;
  }

  // ---------- title ----------
  const MENU = [
    ['play', 'Play Now', 'primary'], ['road', 'Road to State'], ['tourney', 'Tournament'], ['crimson', 'Beat the Crimson', 'boss'],
    ['pond', 'Pond Hockey'], ['create', 'Create a Team'], ['locker', 'Locker Room'], ['trophy', 'Trophy Room'], ['more', 'More Modes'], ['settings', 'Settings']
  ];
  function titleScreen() {
    if (game) { game.dispose(); game = null; }
    const dt = withEdits(teamById('dream')), sk = dt.roster.skaters;
    showroom.setPlayers(sk.slice(0, 3).map(p => ({ player: p, team: dt })), 'skate');
    active = showroom;
    $('mainmenu').innerHTML = MENU.map(([id, label, cls]) => `<button class="menu-btn ${cls || ''}" data-m="${id}">${label}</button>`).join('');
    on('#mainmenu .menu-btn', 'click', (e, el) => { SOH.Sfx.click(); unlockAudio(); ACTIONS[el.dataset.m](); });
    $('profile').innerHTML = `Level <b>${level()}</b> · <b>${save.pucks}</b> pucks<br>${save.wins}-${save.losses} career`;
    show('title');
  }

  const ACTIONS = {
    play: () => teamSelect({ mode: 'quick' }),
    road: roadScreen,
    tourney: tourneyScreen,
    crimson: () => teamSelect({ mode: 'crimson', away: 'crimson', arena: 'maplegrove', title: 'Beat the Crimson' }),
    pond: () => teamSelect({ mode: 'pond', arena: 'pond', title: 'Pond Hockey' }),
    create: createScreen,
    locker: lockerScreen,
    trophy: trophyScreen,
    more: moreScreen,
    settings: settingsScreen
  };

  function moreScreen() {
    panel('More Modes', `<div class="left60"><div class="mainmenu" style="grid-template-columns:1fr;max-width:460px">
      <button class="menu-btn" data-x="shoot">Shootout Challenge</button><p class="small">Five breakaways against a goalie. Score 3 to win.</p>
      <button class="menu-btn" data-x="dads">Hockey Dad Challenge</button><p class="small">Win with the Minnesota Hockey Dads before your team runs out of gas.</p>
      <button class="menu-btn" data-x="practice">Practice</button><p class="small">Free skate, shooting and passing against a goalie. No clock.</p>
      <button class="menu-btn" data-x="mini">Intermission Mini-Games</button><p class="small">Chuck-a-Puck, Shoot for a Pizza, Clean the Ice and the Jumbotron Puck Race.</p>
      <button class="menu-btn" data-x="howto">How to Play</button>
      <button class="menu-btn ghost" data-x="backyard">Secret Backyard Rink ${save.owned.includes('arena_backyard') || settings.unlockAll ? '' : '<span class="lock">(Trophy Room shop)</span>'}</button></div></div>`);
    on('[data-x]', 'click', (e, el) => {
      const x = el.dataset.x;
      if (x === 'shoot') teamSelect({ mode: 'shootout', title: 'Shootout Challenge' });
      if (x === 'dads') teamSelect({ mode: 'dads', home: 'dads', lockHome: true, title: 'Hockey Dad Challenge' });
      if (x === 'practice') teamSelect({ mode: 'practice', title: 'Practice' });
      if (x === 'howto') howTo(moreScreen);
      if (x === 'mini') openMini({ fromMenu: true, kicker: 'Mini-games', onClose: () => moreScreen() });
      if (x === 'backyard') { if (save.owned.includes('arena_backyard') || settings.unlockAll) teamSelect({ mode: 'quick', arena: 'backyard', title: 'Backyard Rink' }); else toast('Buy it in the Trophy Room shop'); }
    });
    poseTeam(D.SPECIAL_TEAMS[2]);
  }

  function howTo(back) {
    panel('How to Play', `<div class="left60">
      <div class="section"><h3>Phone</h3><p>Left thumb: drag anywhere on the left side to skate. Right thumb: four buttons.</p>
      <table class="box"><tr><th>Button</th><th>With the puck</th><th>Without the puck</th></tr>
      <tr><td><b style="color:#ff5470">A</b></td><td>Tap = wrist shot · Hold = slap shot</td><td>Body check · Tap as a pass arrives = one-timer</td></tr>
      <tr><td><b style="color:#5aa7ff">B</b></td><td>Pass (aims where you push the stick)</td><td>Switch player · Call for a pass</td></tr>
      <tr><td><b style="color:#ffd54f">C</b></td><td>Deke / spin move</td><td>Poke check</td></tr>
      <tr><td><b style="color:#69f0ae">Turbo</b></td><td colspan="2">Hold TURBO for a speed burst. With Easy controls, just push the stick all the way to the edge (watch the green meter)</td></tr></table></div>
      <div class="section"><h3>Keyboard</h3><p>WASD or arrows to skate · J or Space = A · K = B · L = C · Shift = Turbo · Esc = pause · Enter = skip celebration</p></div>
      <div class="section"><h3>Tips</h3><p>Push the stick up or down while shooting to pick a corner. Slap shots are hard but slow to load. Hold A to the max with Kobe Roeder for the Roeder Rocket. Deke right before a defender reaches you. Big hits near the boards can crack the glass.</p></div>
      <div class="section"><h3>Rules</h3><p>3-on-3 plus goalies. Three 60-second periods, no offsides, no icing, no penalties. Tied after three: sudden-death overtime, then a shootout.</p></div></div>`, back);
  }

  // ---------- team select ----------
  function teamSelect(cfg) {
    const st = { side: 0, tab: 'assoc', home: cfg.home || save.last.home || 'omgha', away: cfg.away || (save.last.away !== (cfg.home || save.last.home) ? save.last.away : 'edina') || 'edina', kit: 'home', arena: cfg.arena || 'auto', diff: settings.difficulty, madness: cfg.mode === 'pond' ? true : settings.madness, pick: null };
    if (cfg.mode === 'crimson') st.diff = STEP_UP[settings.difficulty] || 'highschool';
    if (!unlocked(teamById(st.home))) st.home = 'omgha';
    if (cfg.lockHome) st.home = cfg.home;
    const lockAway = !!cfg.away || cfg.mode === 'practice' || cfg.mode === 'shootout' && false;
    if (cfg.lockHome) st.side = 1;
    function teamCard(t) {
      const lock = !unlocked(t) && !(st.side === 1 && t.id === 'crimson');
      const sel = (st.side === 0 ? st.home : st.away) === t.id;
      return `<button class="tcard ${sel ? 'sel' : ''} ${lock ? 'locked' : ''} ${t.special ? 'special' : ''}" data-t="${esc(t.id)}" ${lock ? 'data-lock="1"' : ''}>
        <i class="sw" style="background:linear-gradient(${esc(t.colors.primary)},${esc(t.colors.secondary)})"></i><span class="ovr">${t.rating}</span>
        <b>${esc(t.name)}</b><small>${lock ? 'Locked · ' + (UNLOCK_TEXT[t.unlock] || '') : esc(t.mascot || '')}</small></button>`;
    }
    function render() {
      const H = teamById(st.home), A = teamById(st.away);
      const list = st.tab === 'assoc' ? D.TEAMS : st.tab === 'special' ? D.SPECIAL_TEAMS : customTeams();
      const lu = defaultLineup(H, true, st.pick);
      const arenas = Object.entries(D.ARENAS).filter(([k]) => k !== 'backyard' || save.owned.includes('arena_backyard') || settings.unlockAll);
      const hideAway = cfg.mode === 'practice';
      panel(cfg.title || 'Play Now', `<div class="left60">
        <div class="vs">
          <div class="side ${st.side === 0 ? 'active' : ''}" data-side="0" style="--c:${esc(H.colors.primary)}"><small>YOU</small><b>${esc(H.name)}</b><small>${H.rating} OVR</small></div>
          <div class="vsx">VS</div>
          <div class="side ${st.side === 1 ? 'active' : ''}" data-side="1" style="--c:${esc(A.colors.primary)};${hideAway ? 'opacity:.4' : ''}"><small>CPU</small><b>${hideAway ? 'Goalie only' : esc(A.name)}</b><small>${A.rating} OVR</small></div>
        </div>
        <div class="tabs">${[['assoc', 'Associations'], ['special', 'Special'], ['custom', 'My Teams']].map(([k, l]) => `<button class="tab ${st.tab === k ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>
        <div class="teamgrid">${list.length ? list.map(teamCard).join('') : '<p class="small">No custom teams yet. Make one in Create a Team.</p>'}</div>
        <div class="opts">
          <label class="opt">Arena <select id="o-arena"><option value="auto">Home arena</option>${arenas.map(([k, a]) => `<option value="${k}" ${st.arena === k ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>
          <label class="opt">CPU <select id="o-diff">${LEVELS.map(([k, l]) => `<option value="${k}" ${st.diff === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <label class="opt">Jersey <select id="o-kit">${[['home', 'Home'], ['away', 'Away'], ['alt', 'Alternate']].map(([k, l]) => `<option value="${k}" ${st.kit === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <label class="opt"><input type="checkbox" id="o-mad" ${st.madness ? 'checked' : ''}> Arcade Madness (power-ups)</label>
        </div>
        <div class="section"><h3>YOUR LINEUP — tap to pick 3 skaters + 1 goalie</h3>
          <div class="lineup">${withEdits(H).roster.skaters.concat(save.kobeGuest && H.id !== 'crimson' ? [D.KOBE] : []).map(p => pcard(p, lu.skaters.some(s => s.id === p.id), 'sk')).join('')}${withEdits(H).roster.goalies.map(p => pcard(p, lu.goalie.id === p.id, 'g')).join('')}</div>
        </div>
        <button class="menu-btn primary" id="go" style="width:100%;margin-top:8px">Drop the Puck</button>
      </div>`, titleScreen);
      on('.side', 'click', (e, el) => { if (cfg.lockHome && el.dataset.side === '0') return; if (lockAway && el.dataset.side === '1') return; st.side = +el.dataset.side; render(); });
      on('.tab', 'click', (e, el) => { st.tab = el.dataset.tab; render(); });
      on('.tcard', 'click', (e, el) => {
        if (el.dataset.lock) { toast('Locked: ' + (UNLOCK_TEXT[teamById(el.dataset.t).unlock] || 'keep playing')); return; }
        SOH.Sfx.click();
        if (st.side === 0 && !cfg.lockHome) { st.home = el.dataset.t; st.pick = null; if (!lockAway && st.home === st.away) st.away = st.home === 'edina' ? 'omgha' : 'edina'; if (!lockAway) st.side = 1; }
        else if (!lockAway) { st.away = el.dataset.t; }
        else { st.home = el.dataset.t; st.pick = null; }
        render();
      });
      on('.pcard', 'click', (e, el) => {
        const cur = defaultLineup(H, true, st.pick);
        let ids = cur.skaters.map(s => s.id), g = cur.goalie.id;
        const id = el.dataset.p;
        if (el.dataset.kind === 'g') g = id;
        else if (ids.includes(id)) { if (ids.length > 1) ids = ids.filter(x => x !== id); }
        else { ids.push(id); if (ids.length > 3) ids.shift(); }
        while (ids.length < 3) { const extra = withEdits(H).roster.skaters.find(p => !ids.includes(p.id)); if (!extra) break; ids.push(extra.id); }
        st.pick = ids.concat([g]); render();
      });
      $('o-arena').onchange = e => st.arena = e.target.value;
      $('o-diff').onchange = e => st.diff = e.target.value;
      $('o-kit').onchange = e => { st.kit = e.target.value; poseTeam(teamById(st.home), st.kit, defaultLineup(teamById(st.home), true, st.pick)); };
      $('o-mad').onchange = e => st.madness = e.target.checked;
      $('go').onclick = () => {
        const Hh = teamById(st.home), Aa = teamById(st.away);
        save.last.home = Hh.id; if (!lockAway) save.last.away = Aa.id; persist();
        const kitA = st.kit === 'away' ? 'home' : 'away';
        startGame({ mode: cfg.mode, home: Hh, away: Aa, homeLineup: defaultLineup(Hh, true, st.pick), awayLineup: defaultLineup(Aa, false), arena: st.arena === 'auto' ? (cfg.arena || Hh.arena || 'community') : st.arena, difficulty: st.diff, powerups: st.madness, homeKit: st.kit, awayKit: kitA });
      };
      poseTeam(st.side === 0 || cfg.mode === 'practice' ? H : A, st.side === 0 ? st.kit : 'away', st.side === 0 ? lu : null);
    }
    render();
  }
  function pcard(p, sel, kind) {
    const star = !!p.superstar;
    return `<button class="pcard ${sel ? 'sel' : ''} ${star ? 'star' : ''}" data-p="${esc(p.id)}" data-kind="${kind}"><span class="num">${esc(p.num)}</span><b>${esc(p.first)} ${esc(p.last)}</b><small>${esc(p.pos)} · ${ovr(p)} OVR${star ? ' · SUPERSTAR' : ''}</small>${p.placeholder ? '<br><span class="ph">placeholder</span>' : ''}</button>`;
  }

  // ---------- match ----------
  let lastConfig = null, gameMeta = {};
  function startGame(cfg) {
    lastConfig = cfg;
    if (game) { game.dispose(); game = null; }
    const mode = cfg.mode;
    gameMeta = { kobeHat: false };
    const opts = Object.assign({}, cfg, {
      mode: mode === 'shootout' ? 'shootout' : mode,
      periodLen: settings.periodLen,
      practice: mode === 'practice',
      dadChallenge: mode === 'dads',
      championship: cfg.championship,
      onEvent: gameEvent,
      onEnd: res => postgame(res, cfg)
    });
    if (mode === 'practice') opts.away = cfg.away;
    game = new SOH.Game(renderer, opts);
    SOH.game = game;
    resize();
    active = game;
    game.start();
    // Pre-download this game's name calls so they play right on time.
    try {
      const ids = [cfg.home, cfg.away].flatMap(t => t && t.roster ? t.roster.skaters.concat(t.roster.goalies) : []);
      const cats = ['goal', 'save', 'bigsave'];
      ids.forEach(p => { const n = String(p.first || '').toLowerCase(); cats.push('goal_' + n, 'save_' + n); if (p.id === 'kobe') cats.push('kobe_goal', 'kobe_intro'); if (p.id === 'korbin') cats.push('korbin_goal'); if (p.id === 'rocco') cats.push('rocco_goal'); });
      SOH.announcer.warm([...new Set(cats)].filter(c => D.COMMENTARY[c]));
    } catch (e) { /* warm-up is optional */ }
    setupHud(cfg);
    show('hud');
  }

  function setupHud(cfg) {
    const H = cfg.home, A = cfg.away;
    $('sb-home').style.setProperty('--c', H.colors.primary); $('sb-away').style.setProperty('--c', A.colors.primary);
    $('sb-home').querySelector('.abbr').textContent = H.abbr; $('sb-away').querySelector('.abbr').textContent = cfg.mode === 'practice' ? 'G' : A.abbr;
    $('pubadges').innerHTML = ''; $('endurance').hidden = cfg.mode !== 'dads';
    $('sohud').hidden = cfg.mode !== 'shootout';
    $('hud').classList.remove('skippable', 'replay');
    applySettings();
  }

  const btnLabels = { off: ['SHOOT', 'PASS', 'DEKE'], def: ['CHECK', 'SWITCH', 'POKE'], mate: ['SHOOT', 'CALL', 'POKE'] };
  let lastLbl = '';
  // The button pad turns see-through when the puck (or your player) is behind it.
  const padV = window.THREE ? new THREE.Vector3() : null; let padRect = null, padRectT = 0;
  function padSeeThrough(g) {
    const pad = $('buttons'); if (!padV || !g.cam) return;
    if (!settings.padFade) { pad.classList.remove('see'); return; }
    const now = performance.now();
    if (!padRect || now - padRectT > 1000) { padRect = pad.getBoundingClientRect(); padRectT = now; }
    const r = padRect, m = 24, W = window.innerWidth, H = window.innerHeight;
    const behind = (x, y, z) => { padV.set(x, y, z).project(g.cam); const sx = (padV.x + 1) / 2 * W, sy = (1 - padV.y) / 2 * H; return padV.z < 1 && sx > r.left - m && sx < r.right + m && sy > r.top - m && sy < r.bottom + m; };
    const u = g.user(), P = g.puck;
    const see = behind(P.x, P.y || 0, P.z) || (u && behind(u.x, 1, u.z));
    pad.classList.toggle('see', !!see);
  }
  function updateHud() {
    const g = game; if (!g) return;
    $('sb-home').querySelector('.score').textContent = g.T0.score;
    $('sb-away').querySelector('.score').textContent = g.teams[1].score;
    const c = Math.ceil(g.clock);
    $('sb-clock').textContent = g.o.practice ? '∞' : g.mode === 'shootout' || g.so ? 'SO' : Math.floor(c / 60) + ':' + String(c % 60).padStart(2, '0');
    $('sb-period').textContent = g.o.practice ? 'PRACTICE' : g.so ? 'SHOOTOUT' : g.period > 3 ? 'OT' : ['1ST', '2ND', '3RD'][g.period - 1] || '';
    const u = g.user();
    padSeeThrough(g);
    if (u) $('turbometer').firstElementChild.style.width = Math.round(u.stam * 100) + '%';
    if (g.o.dadChallenge) $('endurance').querySelector('i').style.width = Math.max(0, g.T0.endurance * 100) + '%';
    const P = g.puck;
    const mode = P.owner === u ? 'off' : P.owner && P.owner.team === 0 && !P.owner.isG ? 'mate' : 'def';
    let lbl = btnLabels[mode].slice(); if (u && u.charge > 0.22) lbl[0] = 'SLAP!';
    const key = lbl.join();
    if (key !== lastLbl) { lastLbl = key; const bs = document.querySelectorAll('#buttons .btn span'); bs[0].textContent = lbl[0]; bs[1].textContent = lbl[1]; bs[2].textContent = lbl[2]; }
    $('hud').classList.toggle('skippable', g.state === 'goal' || g.state === 'replay' || g.state === 'intro');
    // power-up badges
    const badges = [];
    g.effects.forEach((e, ti) => { for (const k in e) if (e[k] > 0) { const d = D.POWERUPS.find(p => p.id === k); badges.push(`<span style="--c:${d.color}">${ti === 0 ? '' : 'CPU '}${d.name} ${Math.ceil(e[k])}</span>`); } });
    const bh = badges.join(''); if ($('pubadges')._h !== bh) { $('pubadges').innerHTML = bh; $('pubadges')._h = bh; }
    // auto switch to the best defender
    if (settings.autoSwitch && u && g.state === 'play' && !(P.owner && P.owner.team === 0) && !(P.pass && P.pass.by.team === 0)) {
      g.switchCD = (g.switchCD || 0) - 1 / 60;
      if (g.switchCD <= 0) { const best = g.closestTo(g.T0, P.x, P.z, null); if (best && best !== u && Math.hypot(u.x - P.x, u.z - P.z) - Math.hypot(best.x - P.x, best.z - P.z) > 5) { g.T0.ctrl = g.T0.skaters.indexOf(best); g.switchCD = 1.4; } }
    }
  }

  let bannerT = null;
  function banner(text, sub, small) {
    const b = $('banner'); b.querySelector('b').textContent = text; b.querySelector('small').textContent = sub || '';
    b.classList.toggle('small', !!small); b.classList.add('show');
    clearTimeout(bannerT); bannerT = setTimeout(() => b.classList.remove('show'), small ? 1600 : 2400);
  }
  function gameEvent(type, d) {
    if (type === 'goal') {
      banner(d.kobe ? 'ROEDER SCORES!' : d.scorerId === 'korbin' ? 'KORBIN SCORES!' : d.scorerId === 'rocco' ? 'ROCCO SCORES!' : 'GOAL!', `#${d.num} ${d.scorer}${d.assists.length ? ' · A: ' + d.assists.join(', ') : ''}`);
      if (d.kobe && d.scorerG >= 3) gameMeta.kobeHat = true;
    }
    if (type === 'banner') banner(d.text, d.sub, d.small);
    if (type === 'intermission' && settings.miniGames !== false && game && !game.o.autoplay && SOH.Mini) {
      const g = game; g.miniPending = true; g.stateT = 999;
      setTimeout(() => {
        if (game !== g || g.disposed || g.state !== 'intermission') { g.miniPending = false; return; }
        g.paused = true; SOH.announcer.stop();
        const H = g.o.home, A = g.o.away;
        openMini({ kicker: d.overtime ? 'Before overtime' : ['1st', '2nd', '3rd'][d.period - 1] + ' intermission', sub: `${H.abbr} ${g.T0.score} – ${g.teams[1].score} ${A.abbr}`,
          onClose: () => { g.miniPending = false; g.paused = false; g.stateT = 0.6; show('hud'); } });
      }, 1800);
    }
    if (type === 'powerup') toast((d.team === 0 ? '' : 'CPU: ') + d.name + '!', 1800);
    if (type === 'replay') $('hud').classList.toggle('replay', d.on);
    if (type === 'kobeIntro') banner('KOBE ROEDER', '#19 · 99 OVR · The best player in the game');
    if (type === 'so' || type === 'soResult') {
      const g = game; if (!g || !g.so) return;
      const dots = ti => { const log = g.so.log[ti]; const n = Math.max(g.so.rounds, log.length); let s = ''; for (let i = 0; i < n; i++) s += `<i class="${log[i] === true ? 'g' : log[i] === false ? 'm' : ''}"></i>`; return s; };
      $('sohud').hidden = false;
      $('sohud').innerHTML = `${esc(g.o.home.abbr)} ${dots(0)}${g.so.challenge ? '' : `<br>${esc(g.o.away.abbr)} ${dots(1)}`}`;
      if (type === 'so') banner(d.team === 0 ? 'YOUR SHOT' : 'CPU SHOOTS', d.shooter, true);
    }
  }

  // Mini-games: pucks earned there go straight into the save.
  function openMini(o) {
    SOH.Mini.open(Object.assign({ onReward: n => { save.pucks += n; persist(); } }, o));
  }
  function togglePause() {
    if (!game) return;
    game.paused = !game.paused;
    show(game.paused ? 'pause' : 'hud');
    if (game.paused) SOH.announcer.stop();
  }
  $('pausebtn').addEventListener('click', togglePause);
  // Camera zoom: + / - buttons in the game (also Z / X on a keyboard). Saved for next time.
  const ZOOMS = [0.65, 0.8, 1, 1.2, 1.4], ZOOM_NAMES = ['Closest', 'Close', 'Normal', 'Wide', 'Widest'];
  function zoomStep(d) {
    let i = ZOOMS.findIndex(z => Math.abs(z - (settings.camZoom || 1)) < 0.01); if (i < 0) i = 2;
    i = Math.max(0, Math.min(ZOOMS.length - 1, i + d)); settings.camZoom = ZOOMS[i];
    try { localStorage.setItem(SET_KEY, JSON.stringify(settings)); } catch (e) { /* ignore */ }
    toast('Camera: ' + ZOOM_NAMES[i], 900);
  }
  $('zoomin').addEventListener('click', () => zoomStep(-1));
  $('zoomout').addEventListener('click', () => zoomStep(1));
  addEventListener('keydown', e => { if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; if (game && (e.key === 'z' || e.key === 'Z')) zoomStep(-1); if (game && (e.key === 'x' || e.key === 'X')) zoomStep(1); });
  // iPhone Safari ignores "no zoom" in the page settings: stop pinch and double-tap from zooming the whole page.
  document.addEventListener('gesturestart', e => e.preventDefault());
  document.addEventListener('touchmove', e => { if (e.scale && e.scale !== 1) e.preventDefault(); }, { passive: false });
  let lastTap = 0;
  document.addEventListener('touchend', e => { const now = Date.now(); if (now - lastTap < 300 && !e.target.closest('input,textarea,select')) e.preventDefault(); lastTap = now; }, { passive: false });
  $('resume').addEventListener('click', togglePause);
  $('quit').addEventListener('click', () => { game.paused = false; titleScreen(); });
  $('howto2').addEventListener('click', () => { howTo(() => show('pause')); });

  // ---------- postgame & progression ----------
  function grant(id) { if (save.ach[id]) return null; save.ach[id] = Date.now(); const a = D.ACHIEVEMENTS.find(x => x.id === id); return a ? a.name : id; }
  function postgame(res, cfg) {
    if (!game) return;
    const mode = cfg.mode, won = res.won;
    const newAch = [], unlocks = [];
    let xp = 0, pucks = 0;
    if (mode !== 'practice') {
      save.games++;
      const myGoals = res.players[0].reduce((s, p) => s + p.g, 0);
      const kobeG = res.players[0].filter(p => p.kobe).reduce((s, p) => s + p.g, 0);
      save.goals += myGoals; save.kobeGoals += kobeG; save.hits += res.hits[0];
      if (won) { save.wins++; save.streak++; save.bestStreak = Math.max(save.bestStreak, save.streak); } else { save.losses++; save.streak = 0; }
      xp = 120 + myGoals * 25 + res.hits[0] * 5 + (won ? 180 : 0) + (cfg.difficulty === 'highschool' ? 80 : 0);
      pucks = 25 + myGoals * 6 + (won ? 60 : 0) + (cfg.away.id === 'crimson' && won ? 200 : 0);
      save.xp += xp; save.pucks += pucks;
      const g = id => { const n = grant(id); if (n) newAch.push(n); };
      if (won) g('welcome');
      if (won && cfg.away.id === 'edina') g('cake');
      if (won && cfg.away.id === 'moorhead') g('longdrive');
      if (save.streak >= 10) g('wagon');
      if (gameMeta.kobeHat) g('dadsfav');
      if (won && cfg.away.id === 'farm') g('farm');
      if (won && cfg.away.id === 'crimson') g('unbelievable');
      const u = (id, cond) => { if (cond && !save.unlocked[id]) { save.unlocked[id] = true; const t = D.SPECIAL_TEAMS.find(x => x.id === id); unlocks.push(t.name); } };
      u('dads', save.wins >= 1); u('farm', save.wins >= 3); u('leafbirds', save.wins >= 5); u('crimson', !!save.ach.unbelievable); u('allstars', save.trophies.some(t => t.type === 'state'));
    }
    let cont = null;
    if (cfg.road) cont = roadResult(res);
    if (cfg.tourney) cont = tourneyResult(res);
    if (cfg.road || cfg.tourney) {
      if (save.tourneyWinsTmp >= 3 || (save.tourneyGameWins || 0) >= 3) { const n = grant('pool'); if (n) newAch.push(n); }
      if (save.trophies.some(t => t.type === 'state')) { const n = grant('president'); if (n) newAch.push(n); if (!save.unlocked.allstars) { save.unlocked.allstars = true; unlocks.push('Minnesota All-Stars'); } }
    }
    persist();
    const H = res.home, A = res.away;
    const max = (a, b) => Math.max(1, a, b);
    const bars = [['Shots', res.shots], ['Hits', res.hits], ['Saves', res.saves]].map(([n, v]) => `<div class="sbar" style="--c1:${esc(H.colors.primary)};--c2:${esc(A.colors.primary)}"><b class="nl">${v[0]}</b><div class="l"><i style="width:${v[0] / max(v[0], v[1]) * 100}%"></i></div><span>${n}</span><div class="r"><i style="width:${v[1] / max(v[0], v[1]) * 100}%"></i></div><b>${v[1]}</b></div>`).join('');
    const box = (pl, team) => `<table class="box"><tr><th>${esc(team.abbr)}</th><th>G</th><th>A</th><th>SOG</th><th>HIT</th><th>SV</th></tr>${pl.map(p => `<tr class="${p.kobe ? 'kobe' : ''}"><td>#${esc(p.num)} ${esc(p.name)}</td><td>${p.g}</td><td>${p.a}</td><td>${p.sog}</td><td>${p.hits}</td><td>${p.isG ? p.saves : ''}</td></tr>`).join('')}</table>`;
    const pog = res.stars[0];
    const resultText = mode === 'shootout' ? (res.extra && res.extra.challenge ? `${res.score[0]} of 5 scored` : '') : won ? (cfg.championship ? 'STATE CHAMPIONS!' : 'VICTORY') : (res.extra && res.extra.gassed ? 'OUT OF GAS' : 'DEFEAT');
    $('postbody').innerHTML = `
      <div class="final"><div class="t" style="--c:${esc(H.colors.primary)}"><b>${esc(H.name)}</b><div class="s">${res.score[0]}</div></div>
        <div class="mid">FINAL${res.ot ? (res.shootout ? '/SO' : '/OT') : ''}</div>
        <div class="t" style="--c:${esc(A.colors.primary)}"><b>${mode === 'shootout' ? 'Goalie' : esc(A.name)}</b><div class="s">${res.score[1]}</div></div></div>
      <div class="result ${won ? 'w' : 'l'}">${resultText}</div>
      ${mode === 'shootout' ? '' : `<div class="stars">${res.stars.map((s, i) => `<div class="star"><div class="n">${'★'.repeat(i + 1)}</div><b>${esc(s.name)}</b><small>${esc(s.team)} #${esc(s.num)} · ${esc(s.line)}</small></div>`).join('')}</div>
      <p style="text-align:center;margin:4px 0"><b style="color:var(--gold)">Player of the game:</b> ${esc(pog.name)} ${pog.kobe ? '— shocking absolutely no one in the broadcast booth' : ''}</p>
      <div class="statbars">${bars}</div>`}
      <div class="rewards">${mode === 'practice' ? '<span class="reward">Practice: no rewards</span>' : `<span class="reward">+${xp} XP</span><span class="reward">+${pucks} pucks</span><span class="reward">Level ${level()}</span>`}
        ${newAch.map(n => `<span class="reward ach">🏆 ${esc(n)}</span>`).join('')}${unlocks.map(n => `<span class="reward ach">Unlocked: ${esc(n)}</span>`).join('')}</div>
      <div class="postbtns">${cont ? `<button class="menu-btn primary" id="p-cont" style="grid-column:auto">${esc(cont.label)}</button>` : `<button class="menu-btn primary" id="p-re" style="grid-column:auto">Rematch</button>`}
        <button class="menu-btn ghost" id="p-menu">Main Menu</button></div>
      ${mode === 'shootout' ? '' : `<details><summary>Box score</summary>${box(res.players[0], H)}${box(res.players[1], A)}</details>`}`;
    show('post');
    if ($('p-re')) $('p-re').onclick = () => startGame(lastConfig);
    if ($('p-cont')) $('p-cont').onclick = cont.fn;
    $('p-menu').onclick = titleScreen;
    if (won) SOH.Sfx.cheer(1.5);
  }

  // ---------- Road to State ----------
  const ROAD = ['Regular Season · Game 1', 'Regular Season · Game 2', 'District Playoffs', 'Regional Tournament', 'State Tournament Quarterfinal', 'State Tournament Semifinal', 'State Championship', 'Secret Game: Maple Grove Crimson'];
  function newRoad(teamId) {
    const pool = D.TEAMS.filter(t => t.id !== teamId).sort(() => Math.random() - 0.5);
    const easy = pool.filter(t => t.rating <= 88), hard = pool.filter(t => t.rating >= 89);
    const opps = [easy[0], easy[1], easy[2] || pool[2], hard[0], hard[1], hard[2], hard[3] || pool[5]].map(t => t.id);
    opps.push('crimson');
    const conf = [teamId].concat(pool.slice(8, 13).map(t => t.id));
    save.road = { team: teamId, stage: 0, results: [], opps, alive: true, conf, seed: Math.floor(Math.random() * 1e6) };
    persist();
  }
  function roadScreen() {
    const r = save.road;
    if (!r) {
      panel('Road to State', `<div class="left60"><p>Pick your association and fight your way from the regular season to the State Championship in St. Paul. Lose in the playoffs and your season is over. Win it all and a secret game awaits.</p>
        <div class="teamgrid">${D.TEAMS.concat(D.SPECIAL_TEAMS.filter(unlocked), customTeams()).map(t => `<button class="tcard" data-t="${esc(t.id)}"><i class="sw" style="background:${esc(t.colors.primary)}"></i><span class="ovr">${t.rating}</span><b>${esc(t.name)}</b><small>${esc(t.mascot || '')}</small></button>`).join('')}</div></div>`);
      on('.tcard', 'click', (e, el) => { newRoad(el.dataset.t); roadScreen(); });
      poseTeam(teamById(save.last.home || 'omgha'));
      return;
    }
    const me = teamById(r.team);
    const rnd = Core.seededRandom(r.seed);
    const confRows = r.conf.map(id => {
      if (id === r.team) { const reg = r.results.slice(0, 2); const w = 6 + reg.filter(x => x.won).length, l = 2 + reg.filter(x => !x.won).length; return { id, w, l }; }
      const t = teamById(id); const w = Math.round(4 + (t.rating - 82) * 0.3 + rnd() * 3); return { id, w, l: 10 - w };
    }).sort((a, b) => b.w - a.w);
    const steps = ROAD.map((name, i) => {
      if (i === 7 && !(r.stage >= 7 && r.results[6] && r.results[6].won)) return `<div class="step secret"><span class="i">?</span><div><b>???</b><br><small>Win the State Championship to find out</small></div><span></span></div>`;
      const res = r.results[i], opp = teamById(r.opps[i]);
      const cls = res ? (res.won ? 'w' : 'l') : (i === r.stage && r.alive ? 'cur' : '');
      return `<div class="step ${cls} ${i === 7 ? 'secret' : ''}"><span class="i">${res ? (res.won ? 'W' : 'L') : i + 1}</span><div><b>${esc(name)}</b><br><small>vs ${esc(opp.name)} (${opp.rating})${i === 6 ? ' · Downtown St. Paul' : ''}</small></div><span>${res ? res.score.join('–') : ''}</span></div>`;
    }).join('');
    const done = !r.alive || r.stage >= 8 || (r.stage === 7 && !(r.results[6] && r.results[6].won));
    panel('Road to State', `<div class="left60"><div class="cols"><div><div class="section"><h3>${esc(me.name.toUpperCase())} — SEASON</h3><div class="ladder">${steps}</div></div></div>
      <div><div class="section"><h3>CONFERENCE STANDINGS</h3><table class="box standings"><tr><th>Team</th><th>W</th><th>L</th></tr>${confRows.map(x => `<tr ${x.id === r.team ? 'style="color:var(--gold)"' : ''}><td>${esc(teamById(x.id).name)}</td><td>${x.w}</td><td>${x.l}</td></tr>`).join('')}</table></div>
      ${done ? `<p><b>${r.alive && r.results[6] && r.results[6].won ? 'Season complete. Banner raised!' : 'Season over.'}</b></p><button class="menu-btn primary" id="r-new">New Season</button>` : `<button class="menu-btn primary" id="r-play">Play ${esc(ROAD[r.stage])}</button>`}
      <button class="menu-btn ghost small" id="r-quit" style="margin-top:8px;width:100%">Abandon season</button></div></div></div>`);
    if ($('r-play')) $('r-play').onclick = () => {
      const opp = teamById(r.opps[r.stage]);
      const arena = r.stage === 6 ? 'stpaul' : r.stage === 7 ? 'maplegrove' : (r.stage % 2 ? opp.arena : me.arena) || 'community';
      startGame({ mode: 'road', road: true, home: me, away: opp, homeLineup: defaultLineup(me, true), awayLineup: defaultLineup(opp, false), arena, difficulty: r.stage >= 5 ? STEP_UP[settings.difficulty] || 'highschool' : settings.difficulty, powerups: settings.madness, homeKit: 'home', awayKit: 'away', championship: r.stage === 6 });
    };
    if ($('r-new')) $('r-new').onclick = () => { save.road = null; persist(); roadScreen(); };
    $('r-quit').onclick = () => { save.road = null; persist(); roadScreen(); };
    poseTeam(me);
  }
  function roadResult(res) {
    const r = save.road; if (!r) return null;
    r.results[r.stage] = { won: res.won, score: res.score };
    if (res.won) { save.tourneyGameWins = (save.tourneyGameWins || 0) + (r.stage >= 2 ? 1 : 0); }
    if (!res.won && r.stage >= 2) r.alive = false;
    if (res.won && r.stage === 6) { save.trophies.push({ type: 'state', team: teamById(r.team).name, date: new Date().toLocaleDateString() }); }
    if (res.won && r.stage === 7) { save.trophies.push({ type: 'crimson', team: teamById(r.team).name, date: new Date().toLocaleDateString() }); }
    r.stage++;
    if (r.stage === 7 && !res.won) r.alive = false;
    persist();
    return { label: 'Continue Season', fn: roadScreen };
  }

  // ---------- Tournament ----------
  function tourneyScreen() {
    const tn = save.tourney;
    if (!tn) {
      panel('Minnesota State Tournament', `<div class="left60"><p>Single elimination. Pick a bracket size and your team. Other games are simulated by rating.</p>
        <div class="opts"><label class="opt">Bracket <select id="t-size"><option value="8">8 teams</option><option value="16">16 teams</option></select></label></div>
        <div class="teamgrid">${D.TEAMS.concat(D.SPECIAL_TEAMS.filter(unlocked), customTeams()).map(t => `<button class="tcard" data-t="${esc(t.id)}"><i class="sw" style="background:${esc(t.colors.primary)}"></i><span class="ovr">${t.rating}</span><b>${esc(t.name)}</b><small>${esc(t.mascot || '')}</small></button>`).join('')}</div></div>`);
      on('.tcard', 'click', (e, el) => {
        const size = +$('t-size').value;
        const others = D.TEAMS.filter(t => t.id !== el.dataset.t).sort(() => Math.random() - 0.5).slice(0, size - 1).map(t => t.id);
        const teams = [el.dataset.t].concat(others).sort(() => Math.random() - 0.5);
        const r0 = []; for (let i = 0; i < size; i += 2) r0.push({ a: teams[i], b: teams[i + 1] });
        save.tourney = { me: el.dataset.t, size, rounds: [r0], round: 0, alive: true, champ: null }; persist(); tourneyScreen();
      });
      poseTeam(teamById(save.last.home || 'omgha'));
      return;
    }
    const names = ['Quarterfinal', 'Semifinal', 'Final']; const rn = tn.size === 16 ? ['Round of 16'].concat(names) : names;
    const bracket = tn.rounds.map((rd, i) => `<div class="round"><small class="small">${rn[i]}</small>${rd.map(m => `<div class="match">${[['a', 'sa'], ['b', 'sb']].map(([k, s]) => `<div class="${m.w === m[k] ? 'win' : ''} ${m[k] === tn.me ? 'me' : ''}"><span>${esc(teamById(m[k]).name)}</span><b>${m[s] != null ? m[s] : ''}</b></div>`).join('')}</div>`).join('')}</div>`).join('');
    const myMatch = tn.alive && !tn.champ ? tn.rounds[tn.round].find(m => (m.a === tn.me || m.b === tn.me) && !m.w) : null;
    const me = teamById(tn.me);
    panel('Minnesota State Tournament', `<div class="bracket">${bracket}</div>
      <div class="left60" style="margin-top:10px">${tn.champ ? `<p class="result w">${esc(teamById(tn.champ).name)} win the tournament!</p>` : !tn.alive ? '<p><b>Eliminated.</b> There’s always next year.</p>' : ''}
      ${myMatch ? `<button class="menu-btn primary" id="t-play">Play ${rn[tn.round]} vs ${esc(teamById(myMatch.a === tn.me ? myMatch.b : myMatch.a).name)}</button>` : `<button class="menu-btn primary" id="t-new">New Tournament</button>`}
      <button class="menu-btn ghost small" id="t-quit" style="margin-top:8px;width:100%">Abandon tournament</button></div>`, titleScreen, { full: true });
    if ($('t-play')) $('t-play').onclick = () => {
      const opp = teamById(myMatch.a === tn.me ? myMatch.b : myMatch.a);
      const final = tn.round === tn.rounds.length - 1 && tn.rounds[tn.round].length === 1;
      startGame({ mode: 'tourney', tourney: true, home: me, away: opp, homeLineup: defaultLineup(me, true), awayLineup: defaultLineup(opp, false), arena: final ? 'stpaul' : 'suburban', difficulty: settings.difficulty, powerups: settings.madness, homeKit: 'home', awayKit: 'away', championship: final });
    };
    if ($('t-new')) $('t-new').onclick = () => { save.tourney = null; persist(); tourneyScreen(); };
    $('t-quit').onclick = () => { save.tourney = null; persist(); tourneyScreen(); };
    poseTeam(me);
  }
  function tourneyResult(res) {
    const tn = save.tourney; if (!tn) return null;
    const rd = tn.rounds[tn.round];
    for (const m of rd) {
      if (m.w) continue;
      if (m.a === tn.me || m.b === tn.me) {
        const meA = m.a === tn.me; m.sa = meA ? res.score[0] : res.score[1]; m.sb = meA ? res.score[1] : res.score[0];
        m.w = res.won ? tn.me : (meA ? m.b : m.a);
        if (res.won) { save.tourneyGameWins = (save.tourneyGameWins || 0) + 1; } else tn.alive = false;
      } else { const [x, y] = Core.simGame(teamById(m.a).rating, teamById(m.b).rating); m.sa = x; m.sb = y; m.w = x > y ? m.a : m.b; }
    }
    if (rd.length === 1) { tn.champ = rd[0].w; if (tn.champ === tn.me) { save.tourneyWins++; save.trophies.push({ type: 'state', team: teamById(tn.me).name, date: new Date().toLocaleDateString(), name: 'Tournament' }); } }
    else {
      // if we are out, sim the rest of the bracket
      let cur = rd;
      while (cur.length > 1) {
        const next = []; for (let i = 0; i < cur.length; i += 2) next.push({ a: cur[i].w, b: cur[i + 1].w });
        tn.rounds.push(next); tn.round++;
        if (tn.alive) break;
        for (const m of next) { const [x, y] = Core.simGame(teamById(m.a).rating, teamById(m.b).rating); m.sa = x; m.sb = y; m.w = x > y ? m.a : m.b; }
        cur = next; if (cur.length === 1) tn.champ = cur[0].w;
      }
    }
    persist();
    return { label: 'Back to Bracket', fn: tourneyScreen };
  }

  // ---------- Create a team ----------
  const HAIRSTYLES = ['flow', 'mullet', 'buzz', 'curly'];
  function blankPlayer(i, pos) {
    const a = {}; Core.ATTRS.forEach(k => a[k] = 80);
    return { id: 'c' + Date.now().toString(36) + i, first: ['Skater', 'Skater', 'Skater', 'Skater', 'Goalie'][i] || 'Player', last: String(i + 1), nick: '', num: [11, 22, 33, 44, 1][i] || i + 1, pos: pos || ['C', 'LW', 'D', 'RW', 'G'][i], hand: 'L', hair: D.HAIR[i % 7], hairStyle: HAIRSTYLES[i % 4], skin: D.SKIN[i % 6], height: 1, body: 'athletic', celebration: 'jump', ability: 'none', attrs: a };
  }
  function createScreen(editId) {
    const existing = editId ? (save.custom || []).find(t => t.id === editId) : null;
    const t = existing ? clone(existing) : { id: 'cust_' + Date.now().toString(36), name: 'Lake Effect', city: 'Hometown', abbr: 'LKE', mascot: 'Loons', rating: 85, colors: { primary: '#1e88e5', secondary: '#0d0d0d', accent: '#ffd600' }, pattern: 'stripes', style: 'balanced', arena: 'community', arenaName: 'Hometown Ice Barn', horn: 'goal', celebration: 'jump', music: 'Polka Power Play', socks: '#1e88e5', helmet: '#0d0d0d', gloves: '#1e88e5', stick: '#ffd600', roster: { skaters: [0, 1, 2, 3].map(i => blankPlayer(i)), goalies: [blankPlayer(4, 'G')] } };
    let budgetMode = 'competitive';
    const list = (save.custom || []).map(c => `<button class="menu-btn small" data-edit="${esc(c.id)}">${esc(c.name)}</button>`).join('');
    function playerForm(p, idx) {
      const used = Core.budgetUsed(p.attrs);
      return `<div class="pedit" data-pi="${idx}"><h4>${p.pos === 'G' ? 'Goalie' : 'Skater ' + (idx + 1)} · <span class="budget ${budgetMode === 'competitive' && used > Core.BUDGET.competitive ? 'over' : ''}" data-b="${idx}">${used}/${budgetMode === 'competitive' ? Core.BUDGET.competitive : '∞'}</span> · OVR <span data-o="${idx}">${Core.overall(p.attrs)}</span></h4>
        <div class="formgrid">
          <label>First<input type="text" data-f="first" value="${esc(p.first)}" maxlength="14"></label><label>Last<input type="text" data-f="last" value="${esc(p.last)}" maxlength="16"></label>
          <label>Nickname<input type="text" data-f="nick" value="${esc(p.nick || '')}" maxlength="16"></label><label>Number<input type="number" data-f="num" value="${esc(p.num)}" min="0" max="99"></label>
          <label>Position<select data-f="pos">${['C', 'LW', 'RW', 'D', 'G'].map(x => `<option ${p.pos === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
          <label>Shoots<select data-f="hand"><option value="L" ${p.hand === 'L' ? 'selected' : ''}>Left</option><option value="R" ${p.hand === 'R' ? 'selected' : ''}>Right</option></select></label>
          <label>Hair color<input type="color" data-f="hair" value="${esc(p.hair)}"></label><label>Hairstyle<select data-f="hairStyle">${HAIRSTYLES.map(x => `<option ${p.hairStyle === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
          <label>Skin tone<select data-f="skin">${D.SKIN.map((x, i) => `<option value="${x}" ${p.skin === x ? 'selected' : ''}>Tone ${i + 1}</option>`).join('')}</select></label>
          <label>Height<select data-f="height">${[[0.92, 'Short'], [1, 'Average'], [1.08, 'Tall']].map(([v, l]) => `<option value="${v}" ${+p.height === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <label>Build<select data-f="body">${['athletic', 'stocky', 'lanky', 'dad bod'].map(x => `<option ${p.body === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
          <label>Celebration<select data-f="celebration">${['jump', 'spin', 'glass', 'guitar'].map(x => `<option ${p.celebration === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
          <label>Special ability<select data-f="ability">${['none', 'Sniper', 'Enforcer', 'Speed Demon', 'Playmaker', 'Wall'].map(x => `<option ${p.ability === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
        </div>
        <div class="sliders">${Core.ATTRS.map(k => `<label>${k}<input type="range" min="${Core.BUDGET.perAttrMin}" max="${Core.BUDGET.perAttrMax}" value="${p.attrs[k]}" data-a="${k}"><span>${p.attrs[k]}</span></label>`).join('')}</div></div>`;
    }
    function render() {
      const all = t.roster.skaters.concat(t.roster.goalies);
      panel(existing ? 'Edit Team' : 'Create a Team', `<div class="left60">
        ${list ? `<div class="section"><h3>MY TEAMS</h3><div class="row">${list}<button class="menu-btn small ghost" id="c-new">+ New</button></div></div>` : ''}
        <div class="section"><h3>TEAM</h3><div class="formgrid">
          <label>Team name<input type="text" id="c-name" value="${esc(t.name)}" maxlength="22"></label><label>City<input type="text" id="c-city" value="${esc(t.city)}" maxlength="22"></label>
          <label>Abbreviation<input type="text" id="c-abbr" value="${esc(t.abbr)}" maxlength="4"></label><label>Mascot<input type="text" id="c-mascot" value="${esc(t.mascot)}" maxlength="18"></label>
          <label>Primary<input type="color" id="c-p" value="${esc(t.colors.primary)}"></label><label>Secondary<input type="color" id="c-s" value="${esc(t.colors.secondary)}"></label><label>Accent<input type="color" id="c-a" value="${esc(t.colors.accent)}"></label>
          <label>Jersey pattern<select id="c-pat">${['stripes', 'hoops', 'chevron', 'tiger', 'plaid', 'overalls'].map(x => `<option ${t.pattern === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
          <label>Helmet<input type="color" id="c-helm" value="${esc(t.helmet)}"></label><label>Gloves<input type="color" id="c-glove" value="${esc(t.gloves)}"></label><label>Stick<input type="color" id="c-stick" value="${esc(t.stick)}"></label><label>Socks<input type="color" id="c-socks" value="${esc(t.socks)}"></label>
          <label>Arena name<input type="text" id="c-arena" value="${esc(t.arenaName)}" maxlength="28"></label>
          <label>Arena style<select id="c-ast">${Object.entries(D.ARENAS).filter(([k]) => k !== 'backyard').map(([k, a]) => `<option value="${k}" ${t.arena === k ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>
          <label>Goal horn<select id="c-horn">${[['goal', 'Arena horn'], ['train', 'Freight train'], ['tractor', 'Tractor']].map(([k, l]) => `<option value="${k}" ${t.horn === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <label>Entrance music<select id="c-music">${['Polka Power Play', 'Ice Fishing Funk', 'Hotdish Anthem', 'Northern Lights Overture'].map(x => `<option ${t.music === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
          <label>Attribute mode<select id="c-mode"><option value="competitive" ${budgetMode === 'competitive' ? 'selected' : ''}>Competitive (budget)</option><option value="casual" ${budgetMode === 'casual' ? 'selected' : ''}>Casual (max 97)</option></select></label>
        </div></div>
        <div class="section"><h3>PLAYERS (4 skaters + 1 goalie)</h3>${all.map(playerForm).join('')}</div>
        <div class="row"><button class="menu-btn primary" id="c-save" style="grid-column:auto;flex:1">Save Team</button>${existing ? '<button class="menu-btn ghost" id="c-del">Delete</button>' : ''}</div>
        <details><summary>Export / import roster</summary><p class="small">Copy this text to back up or share your team. Paste a team here and press Import.</p>
          <textarea id="c-json"></textarea><div class="row" style="margin-top:6px"><button class="menu-btn small" id="c-copy">Copy</button><button class="menu-btn small ghost" id="c-imp">Import</button></div></details>
      </div>`, titleScreen);
      $('c-json').value = JSON.stringify(t);
      const bindTeam = (id, fn) => { const el = $(id); if (el) el.addEventListener('input', () => { fn(el.value); preview(); }); };
      bindTeam('c-name', v => t.name = v); bindTeam('c-city', v => t.city = v); bindTeam('c-abbr', v => t.abbr = v.toUpperCase()); bindTeam('c-mascot', v => t.mascot = v);
      bindTeam('c-p', v => t.colors.primary = v); bindTeam('c-s', v => t.colors.secondary = v); bindTeam('c-a', v => t.colors.accent = v); bindTeam('c-pat', v => t.pattern = v);
      bindTeam('c-helm', v => t.helmet = v); bindTeam('c-glove', v => t.gloves = v); bindTeam('c-stick', v => t.stick = v); bindTeam('c-socks', v => t.socks = v);
      bindTeam('c-arena', v => t.arenaName = v); bindTeam('c-ast', v => t.arena = v); bindTeam('c-horn', v => t.horn = v); bindTeam('c-music', v => t.music = v);
      $('c-mode').onchange = e => { budgetMode = e.target.value; render(); };
      document.querySelectorAll('.pedit').forEach(box => {
        const i = +box.dataset.pi, p = all[i];
        box.querySelectorAll('[data-f]').forEach(el => el.addEventListener('input', () => { const f = el.dataset.f; p[f] = f === 'num' ? Math.max(0, Math.min(99, +el.value || 0)) : f === 'height' ? +el.value : el.value; if (f === 'body') p.belly = el.value === 'dad bod'; preview(); }));
        box.querySelectorAll('[data-a]').forEach(el => el.addEventListener('input', () => {
          p.attrs[el.dataset.a] = +el.value; el.nextElementSibling.textContent = el.value;
          const used = Core.budgetUsed(p.attrs), b = box.querySelector('[data-b]');
          b.textContent = used + '/' + (budgetMode === 'competitive' ? Core.BUDGET.competitive : '∞'); b.classList.toggle('over', budgetMode === 'competitive' && used > Core.BUDGET.competitive);
          box.querySelector('[data-o]').textContent = Core.overall(p.attrs);
        }));
      });
      $('c-save').onclick = () => {
        // move any player set to G into goalies
        const everyone = t.roster.skaters.concat(t.roster.goalies);
        t.roster.skaters = everyone.filter(p => p.pos !== 'G'); t.roster.goalies = everyone.filter(p => p.pos === 'G');
        if (t.roster.skaters.length < 3 || !t.roster.goalies.length) { toast('Need at least 3 skaters and 1 goalie'); return; }
        for (const p of everyone) { const v = Core.validateCreated(p.attrs, budgetMode); if (!v.ok) { toast(`${p.first} ${p.last}: ${v.why}`); return; } if (p.pos === 'G') { p.attrs.reflex = Math.min(97, Math.round((p.attrs.agility + p.attrs.iq) / 2)); p.attrs.position = p.attrs.iq; } }
        t.name = t.name.trim() || 'My Team'; t.abbr = (t.abbr || t.name.slice(0, 3)).toUpperCase().slice(0, 4);
        t.rating = Math.min(97, Math.round(everyone.reduce((s, p) => s + Core.overall(p.attrs), 0) / everyone.length));
        save.custom = (save.custom || []).filter(c => c.id !== t.id).concat([t]);
        const n = grant('equipment'); if (n) toast('Achievement: ' + n); else toast('Team saved');
        persist(); createScreen(t.id);
      };
      if ($('c-del')) $('c-del').onclick = () => { save.custom = save.custom.filter(c => c.id !== t.id); persist(); toast('Team deleted'); createScreen(); };
      if ($('c-new')) $('c-new').onclick = () => createScreen();
      on('[data-edit]', 'click', (e, el) => createScreen(el.dataset.edit));
      $('c-copy').onclick = e => copyText(JSON.stringify(t), e.target);
      $('c-imp').onclick = () => {
        try {
          const o = JSON.parse($('c-json').value);
          if (!o || !o.name || !o.colors || !o.roster || !Array.isArray(o.roster.skaters)) throw new Error('bad');
          o.id = 'cust_' + Date.now().toString(36);
          o.roster.skaters.concat(o.roster.goalies || []).forEach(p => { Core.ATTRS.forEach(k => p.attrs[k] = Math.max(50, Math.min(97, +p.attrs[k] || 75))); });
          save.custom = (save.custom || []).concat([o]); persist(); toast('Imported ' + o.name); createScreen(o.id);
        } catch (err) { toast('That text is not a valid team'); }
      };
      preview();
    }
    let pv = 0;
    function preview() { clearTimeout(pv); pv = setTimeout(() => { const tt = Object.assign({}, t, { id: t.id + Math.random() }); poseTeam(tt, 'home', { skaters: t.roster.skaters.slice(0, 3), goalie: t.roster.goalies[0] || t.roster.skaters[3] }); }, 120); }
    render();
  }

  // ---------- Locker room ----------
  function lockerScreen() {
    const K = D.KOBE, A = K.attrs;
    const names = { speed: 'Speed', accel: 'Acceleration', hands: 'Stickhandling', wrist: 'Wrist shot', slap: 'Slap shot', pass: 'Passing', accuracy: 'Shot accuracy', iq: 'Hockey IQ', check: 'Checking', agility: 'Agility', clutch: 'Clutch' };
    const editable = D.TEAMS.concat(D.SPECIAL_TEAMS, customTeams());
    const owned = D.SHOP.filter(s => s.type !== 'arena' && save.owned.includes(s.id));
    panel('Locker Room', `<div class="left60">
      <div class="starcard"><div class="o">99</div><h3>KOBE ROEDER</h3><div class="sub">#19 · C · Shoots L · Maple Grove · Featured Superstar</div>
        <div class="attrs">${Object.keys(names).map(k => `<div class="attr"><span>${names[k]}</span><i style="--w:${A[k]}%"></i><b>${A[k]}</b></div>`).join('')}</div>
        <div class="abil">${K.abilities.map(a => `<div><b>${esc(a.name)}</b> — ${esc(a.desc)}</div>`).join('')}</div></div>
      <div class="opts"><label class="opt"><input type="checkbox" id="l-guest" ${save.kobeGuest ? 'checked' : ''}> Add Kobe to MY team as a guest superstar</label><button class="menu-btn small" id="l-intro">Play his intro</button></div>
      <div class="section"><h3>MY GEAR</h3>${owned.length ? `<div class="row">${owned.map(s => `<button class="menu-btn small ${save.gear[s.type] === s.color ? '' : 'ghost'}" data-gear="${s.id}"><span style="display:inline-block;width:14px;height:14px;border-radius:50%;background:${s.color}"></span>${esc(s.name)}</button>`).join('')}<button class="menu-btn small ghost" id="l-ungear">Team colors</button></div>` : '<p class="small">Buy sticks, helmets and blades in the Trophy Room.</p>'}</div>
      <div class="section"><h3>ROSTER EDITOR</h3><p class="small">Rename players and change numbers on any team. Saved only on this device.</p>
        <select id="l-team">${editable.map(t => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</select><div id="l-roster" style="margin-top:8px"></div></div>
      <div class="section"><h3>MAPLE GROVE CRIMSON — PRIVATE ROSTER IMPORT</h3>
        <p class="small">The official 2026–27 varsity roster is not bundled with the game: the Crimson is the Maple Grove <b>high school</b> varsity (separate from OMGHA youth), and its shipped players are clearly marked placeholders. To play with real names privately, paste one player per line as <b>number, first, last, position</b> (use G for goalies). It stays on this device only and is never shared. Record your source and date in the last box.</p>
        <textarea id="l-crimson" placeholder="7, First, Last, LW&#10;31, First, Last, G">${esc((save.crimsonRoster || []).map(p => `${p.num}, ${p.first}, ${p.last}, ${p.pos}`).join('\n'))}</textarea>
        <input type="text" id="l-src" placeholder="Source + verification date" value="${esc(save.crimsonSource || '')}" style="width:100%;margin-top:6px">
        <div class="row" style="margin-top:6px"><button class="menu-btn small" id="l-imp">Save roster</button><button class="menu-btn small ghost" id="l-clr">Restore placeholders</button></div></div>
      <div class="section"><h3>OMGHA LEAFBIRDS LEGENDS</h3><p class="small">52-3-1 · 450 goals · State Champions · 31% power play · 83% penalty kill · "The Wagon". Enter the real championship roster with the Roster Editor above (choose OMGHA Leafbirds Legends).</p></div>
    </div>`);
    $('l-guest').onchange = e => { save.kobeGuest = e.target.checked; persist(); toast(save.kobeGuest ? 'Kobe joins your lineup' : 'Kobe back with the Dream Team'); };
    $('l-intro').onclick = () => { unlockAudio(); SOH.announcer.say('kobe_intro', {}, 3); };
    on('[data-gear]', 'click', (e, el) => { const s = D.SHOP.find(x => x.id === el.dataset.gear); save.gear[s.type] = s.color; persist(); lockerScreen(); });
    if ($('l-ungear')) $('l-ungear').onclick = () => { save.gear = {}; persist(); lockerScreen(); };
    const renderRoster = () => {
      const team = teamById($('l-team').value), t = withEdits(team);
      $('l-roster').innerHTML = t.roster.skaters.concat(t.roster.goalies).filter(p => p.id !== 'kobe').map(p => `<div class="row" style="margin-bottom:4px"><input type="number" value="${esc(p.num)}" data-id="${esc(p.id)}" data-f="num" style="width:70px"><input type="text" value="${esc(p.first)}" data-id="${esc(p.id)}" data-f="first" style="width:120px"><input type="text" value="${esc(p.last)}" data-id="${esc(p.id)}" data-f="last" style="width:140px"><small class="small">${esc(p.pos)}</small></div>`).join('');
      $('l-roster').querySelectorAll('input').forEach(el => el.addEventListener('change', () => {
        const ed = save.rosterEdits[team.id] = save.rosterEdits[team.id] || {}; const pe = ed[el.dataset.id] = ed[el.dataset.id] || {};
        pe[el.dataset.f] = el.dataset.f === 'num' ? Math.max(0, Math.min(99, +el.value || 0)) : el.value.slice(0, 18); persist(); poseTeam(team);
      }));
      poseTeam(team);
    };
    $('l-team').onchange = renderRoster; $('l-team').value = 'dream'; renderRoster();
    $('l-imp').onclick = () => {
      const rows = $('l-crimson').value.split('\n').map(l => l.split(',').map(s => s.trim())).filter(r => r.length >= 3 && r[1]);
      save.crimsonRoster = rows.map(r => ({ num: Math.max(0, Math.min(99, +r[0] || 0)), first: r[1].slice(0, 16), last: (r[2] || '').slice(0, 18), pos: (r[3] || 'F').toUpperCase().slice(0, 2) })).filter(p => !(p.first === 'Kobe' && p.last === 'Roeder'));
      save.crimsonSource = $('l-src').value.slice(0, 120); persist(); toast(`Saved ${save.crimsonRoster.length} players`); renderRoster();
    };
    $('l-clr').onclick = () => { save.crimsonRoster = null; persist(); $('l-crimson').value = ''; toast('Placeholders restored'); renderRoster(); };
    showroom.setPlayers([{ player: K, team: D.SPECIAL_TEAMS[0] }], 'pose');
  }

  // ---------- Trophy room ----------
  function trophyScreen() {
    panel('Trophy Room', `<div class="left60">
      <div class="kpis">${[['Level', level()], ['XP', save.xp], ['Pucks', save.pucks], ['Record', save.wins + '-' + save.losses], ['Goals', save.goals], ['Kobe goals', save.kobeGoals], ['Big hits', save.hits], ['Best streak', save.bestStreak]].map(([l, v]) => `<div class="kpi"><b>${esc(v)}</b><small>${l}</small></div>`).join('')}</div>
      <div class="section"><h3>BANNERS & RINGS</h3>${save.trophies.length ? `<div class="trophies">${save.trophies.map(t => `<div class="trophy"><div class="cup">${t.type === 'crimson' ? '◆' : '🏆'}</div><b>${t.type === 'crimson' ? 'Beat the Crimson' : esc(t.name || 'State Champions')}</b><br>${esc(t.team)}<br><small class="small">${esc(t.date)}</small></div>`).join('')}</div>` : '<p class="small">Win a state championship or tournament to hang your first banner.</p>'}</div>
      <div class="section"><h3>ACHIEVEMENTS (${Object.keys(save.ach).length}/${D.ACHIEVEMENTS.length})</h3><div class="achgrid">${D.ACHIEVEMENTS.map(a => `<div class="ach ${save.ach[a.id] ? 'got' : ''}"><b>${esc(a.name)}</b><small>${esc(a.desc)}</small></div>`).join('')}</div></div>
      <div class="section"><h3>PRO SHOP — spend your pucks (no real money, ever)</h3><div class="shop">${D.SHOP.map(s => `<div class="item"><div class="sw" style="background:${s.color || 'linear-gradient(90deg,#0b1530,#e8eef5)'}"></div><b>${esc(s.name)}</b><button class="menu-btn small ${save.owned.includes(s.id) ? 'ghost' : ''}" data-buy="${s.id}" ${save.owned.includes(s.id) ? 'disabled' : ''}>${save.owned.includes(s.id) ? 'Owned' : s.cost + ' pucks'}</button></div>`).join('')}</div></div>
      <div class="section"><h3>SPECIAL TEAMS</h3><div class="achgrid">${D.SPECIAL_TEAMS.map(t => `<div class="ach ${unlocked(t) ? 'got' : ''}"><b>${esc(t.name)}</b><small>${unlocked(t) ? 'Unlocked · ' + t.rating + ' OVR' : 'Locked · ' + esc(UNLOCK_TEXT[t.unlock] || '')}</small></div>`).join('')}</div></div>
    </div>`);
    on('[data-buy]', 'click', (e, el) => {
      const s = D.SHOP.find(x => x.id === el.dataset.buy);
      if (save.pucks < s.cost) { toast(`Need ${s.cost - save.pucks} more pucks`); return; }
      save.pucks -= s.cost; save.owned.push(s.id); if (s.type !== 'arena') save.gear[s.type] = s.color; persist(); SOH.Sfx.powerup(); toast('Bought ' + s.name); trophyScreen();
    });
    poseTeam(D.SPECIAL_TEAMS[1]);
  }

  // ---------- Settings ----------
  function applySettings() {
    const ctl = ['easy', 'controller', 'classic'].includes(settings.controls) ? settings.controls : 'easy';
    document.body.classList.remove('ctl-easy', 'ctl-controller', 'ctl-classic'); document.body.classList.add('ctl-' + ctl);
    // Easy controls get slightly bigger buttons.
    document.body.classList.toggle('pad-corner', settings.padPos === 'corner');
    document.documentElement.style.setProperty('--btn-scale', settings.btnScale * (ctl === 'easy' ? 1.1 : 1) * (settings.padPos === 'corner' ? 0.88 : 1));
    document.documentElement.style.setProperty('--btn-alpha', settings.btnAlpha);
    SOH.Sfx.setVolume(settings.sfx);
    SOH.Music.setVolume(settings.music);
    SOH.announcer.vol = settings.voice; SOH.announcer.voiceOn = settings.voiceOn;
  }
  function loadCustomLines() {
    const custom = {};
    (save.customLines || '').split('\n').forEach((l, i) => { const m = l.split('|'); if (m.length >= 2 && m[1].trim()) { const cat = m[0].trim(); (custom[cat] = custom[cat] || []).push({ id: 'custom_' + cat + '_' + (i + 1), text: m.slice(1).join('|').trim() }); } });
    SOH.announcer.custom = custom;
  }
  function settingsScreen() {
    const cats = Object.keys(D.COMMENTARY).filter(k => k !== '__count');
    const S = settings;
    const sel = (id, val, opts) => `<select id="${id}">${opts.map(([v, l]) => `<option value="${v}" ${String(val) === String(v) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
    const chk = (id, val, l) => `<label class="opt"><input type="checkbox" id="${id}" ${val ? 'checked' : ''}> ${l}</label>`;
    panel('Settings', `<div class="left60">
      <div class="section"><h3>GAMEPLAY</h3><div class="opts">
        <label class="opt">CPU ${sel('s-diff', S.difficulty, LEVELS)}</label>
        <label class="opt">Period ${sel('s-len', S.periodLen, [[45, '0:45'], [60, '1:00'], [90, '1:30'], [120, '2:00']])}</label>
        ${chk('s-assist', S.assist, 'Assisted aiming')}${chk('s-auto', S.autoSwitch, 'Auto-switch defender')}${chk('s-rep', S.replays, 'Goal replays')}${chk('s-mini', S.miniGames, 'Intermission mini-games')}${chk('s-mad', S.madness, 'Arcade Madness by default')}</div></div>
      <div class="section"><h3>CONTROLS</h3><div class="opts">
        <label class="opt">Controls ${sel('s-ctl', S.controls, [['easy', 'Easy: push stick all the way = turbo'], ['controller', 'Controller: game-controller buttons'], ['classic', 'Classic: original layout']])}</label>
        <label class="opt">Button pad spot ${sel('s-pad', S.padPos, [['normal', 'Normal'], ['corner', 'Tucked in the corner (smaller)']])}</label>
        ${chk('s-padfade', S.padFade, 'See-through buttons when the puck is behind them')}
        <label class="opt">Button size <input type="range" id="s-bs" min="0.75" max="1.4" step="0.05" value="${S.btnScale}"></label>
        <label class="opt">Button opacity <input type="range" id="s-ba" min="0.3" max="1" step="0.05" value="${S.btnAlpha}"></label>
        ${chk('s-ut', S.unlimitedTurbo, 'Unlimited turbo (your player never runs out)')}
        ${chk('s-hap', S.haptics, 'Vibration (Android)')}</div></div>
      <div class="section"><h3>AUDIO & ANNOUNCER</h3><div class="opts">
        <label class="opt">Effects <input type="range" id="s-sfx" min="0" max="1" step="0.05" value="${S.sfx}"></label>
        <label class="opt">Music <input type="range" id="s-music" min="0" max="1" step="0.05" value="${S.music}"></label>
        <label class="opt">Commentary <input type="range" id="s-voice" min="0" max="1" step="0.05" value="${S.voice}"></label>
        ${chk('s-von', S.voiceOn, 'Announcer voice')}${chk('s-cap', S.captions, 'Captions')}<button class="menu-btn small" id="s-test">Test the announcer</button></div>
        <p class="small">The temporary voice is your device's built-in speech. To use Joey's real voice, load audio clips named after line ids (for example <b>kobe_goal_1.mp3</b>). Recorded clips always win over the temporary voice. ${Object.keys(SOH.VoicePack.clips).length} clips loaded.</p>
        <div class="row"><label class="menu-btn small">Load voice clips<input type="file" id="s-clips" accept="audio/*" multiple hidden></label><button class="menu-btn small ghost" id="s-clrclips">Remove clips</button><button class="menu-btn small ghost" id="s-script">Copy recording script</button></div>
        <textarea id="s-scriptbox" hidden></textarea></div>
      <div class="section"><h3>CUSTOM COMMENTARY</h3><p class="small">Add your own lines, one per line, as <b>category | text</b>. Categories: ${cats.slice(0, 40).map(esc).join(', ')}… Use {player}, {team} and {opp} as fill-ins.</p>
        <textarea id="s-lines" placeholder="goal | Somebody call the Zamboni, that net is on fire!">${esc(save.customLines || '')}</textarea><button class="menu-btn small" id="s-savelines" style="margin-top:6px">Save lines</button></div>
      <div class="section"><h3>PROGRESS</h3><div class="opts">${chk('s-unlock', S.unlockAll, 'Unlock all teams and arenas (judges mode)')}<button class="menu-btn small ghost" id="s-reset">Reset all progress</button></div></div>
      <p class="small">State of Hockey 3v3 · ${D.COMMENTARY.__count} commentary lines · Teams use original designs inspired by traditional colors; ratings are fictional.</p>
    </div>`);
    const bind = (id, key, conv) => { const el = $(id); el.addEventListener(el.type === 'checkbox' ? 'change' : 'input', () => { S[key] = el.type === 'checkbox' ? el.checked : conv ? conv(el.value) : el.value; persist(); applySettings(); }); };
    bind('s-diff', 'difficulty'); bind('s-len', 'periodLen', Number); bind('s-assist', 'assist'); bind('s-auto', 'autoSwitch'); bind('s-rep', 'replays'); bind('s-mini', 'miniGames'); bind('s-mad', 'madness');
    bind('s-bs', 'btnScale', Number); bind('s-ba', 'btnAlpha', Number); bind('s-hap', 'haptics'); bind('s-ctl', 'controls'); bind('s-pad', 'padPos'); bind('s-padfade', 'padFade'); bind('s-ut', 'unlimitedTurbo'); bind('s-sfx', 'sfx', Number); bind('s-music', 'music', Number); bind('s-voice', 'voice', Number);
    bind('s-von', 'voiceOn'); bind('s-cap', 'captions'); bind('s-unlock', 'unlockAll');
    $('s-test').onclick = () => { unlockAudio(); SOH.announcer.say(pick(['kobe_goal', 'hit', 'openmiss', 'opening']), { player: 'Kobe Roeder', team: 'OMGHA', opp: 'Edina' }, 3); };
    $('s-clips').onchange = async e => { const n = await SOH.VoicePack.addFiles([...e.target.files]); toast(`Loaded ${n} clips`); settingsScreen(); };
    $('s-clrclips').onclick = async () => { await SOH.VoicePack.clear(); toast('Clips removed'); settingsScreen(); };
    $('s-script').onclick = e => {
      const lines = []; for (const k of cats) for (const l of D.COMMENTARY[k]) lines.push(`${l.id}\t${l.text}`);
      const box = $('s-scriptbox'); box.hidden = false; box.value = lines.join('\n'); copyText(box.value, e.target);
    };
    $('s-savelines').onclick = () => { save.customLines = $('s-lines').value.slice(0, 20000); persist(); loadCustomLines(); toast('Custom lines saved'); };
    $('s-reset').onclick = () => {
      const b = $('s-reset');
      if (b.dataset.sure) { const keepSet = clone(settings); Object.keys(save).forEach(k => delete save[k]); Object.assign(save, clone(DEF_SAVE)); Object.assign(settings, keepSet); persist(); toast('Progress reset'); settingsScreen(); }
      else { b.dataset.sure = '1'; b.textContent = 'Tap again to confirm reset'; }
    };
    poseTeam(D.SPECIAL_TEAMS[3]);
  }

  // ---------- boot ----------
  async function boot() {
    const bar = $('loadbar'), msg = $('loadmsg');
    const steps = ['Sharpening skates…', 'Flooding the ice…', 'Taping sticks…', 'Warming up the announcer…'];
    for (let i = 0; i < steps.length; i++) { msg.textContent = steps[i]; bar.style.width = (25 + i * 25) + '%'; await new Promise(r => setTimeout(r, 120)); }
    await SOH.VoicePack.load();
    try { await document.fonts.ready; } catch (e) { /* ignore */ }
    if (matchMedia('(pointer:fine)').matches && !('ontouchstart' in window)) document.body.classList.add('desktop');
    applySettings();
    titleScreen();
    requestAnimationFrame(t => { last = t; frame(t); });
    if ('serviceWorker' in navigator && location.protocol === 'https:' && window.top === window) { try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) { /* not allowed here */ } }
    // test hook for automated checks
    window.__SOH = { showroom, startGame, teamById, defaultLineup, get game() { return game; }, titleScreen, teamSelect, save, settings };
  }
  boot();
})();
