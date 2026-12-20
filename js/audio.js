/* State of Hockey — audio.
   1) Sound effects synthesized live with the Web Audio API (no files to download).
   2) Announcer: plays a recorded clip for a line id if one is loaded (Joey's voice pack),
      otherwise uses the device's built-in text-to-speech as a temporary voice.
      Captions are always shown. Lines never overlap and recent lines are not repeated. */
(function (root) {
  'use strict';
  const SOH = root.SOH = root.SOH || {};

  class Sfx {
    constructor() { this.ctx = null; this.vol = 0.8; this.crowdGain = null; this.crowdBase = 0; }
    unlock() {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return;
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* older iPhones */ }
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.gain.value = this.vol; this.master.connect(this.ctx.destination);
      // white-noise buffer shared by many effects
      const len = this.ctx.sampleRate * 2, buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noise = buf;
      this.startCrowd();
    }
    setVolume(v) { this.vol = v; if (this.master) this.master.gain.value = v; }
    now() { return this.ctx ? this.ctx.currentTime : 0; }
    env(g, t, a, peak, dec) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); }
    noiseHit(freq, q, peak, dec, type) {
      if (!this.ctx) return; const t = this.now();
      const s = this.ctx.createBufferSource(); s.buffer = this.noise;
      const f = this.ctx.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.value = freq; f.Q.value = q;
      const g = this.ctx.createGain(); this.env(g, t, 0.003, peak, dec);
      s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + dec + 0.05);
    }
    tone(freq, dur, type, peak, slide) {
      if (!this.ctx) return; const t = this.now();
      const o = this.ctx.createOscillator(); o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
      const g = this.ctx.createGain(); this.env(g, t, 0.01, peak || 0.3, dur);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
    }
    stick(power) { this.noiseHit(2400, 3, 0.5 * (power || 1), 0.06); this.tone(900, 0.04, 'triangle', 0.15); }
    slap() { this.noiseHit(1800, 1.5, 0.9, 0.12); this.tone(180, 0.12, 'square', 0.2, 60); }
    pass() { this.noiseHit(3000, 4, 0.25, 0.04); }
    boards(power) { this.noiseHit(140, 1, Math.min(1, 0.4 + power * 0.04), 0.25, 'lowpass'); this.tone(70, 0.2, 'sine', 0.3, 40); }
    glass() { this.noiseHit(5000, 2, 0.6, 0.5, 'highpass'); for (let i = 0; i < 5; i++) setTimeout(() => this.tone(2500 + Math.random() * 3000, 0.08, 'triangle', 0.08), i * 40); }
    post() { this.tone(1760, 0.6, 'sine', 0.35); this.tone(2637, 0.5, 'sine', 0.2); }
    save() { this.noiseHit(600, 2, 0.5, 0.1); this.tone(220, 0.08, 'sine', 0.2); }
    hit(power) { this.noiseHit(200, 0.8, Math.min(1, 0.5 + power * 0.05), 0.3, 'lowpass'); this.tone(90, 0.25, 'sine', 0.4, 40); }
    skate() { this.noiseHit(6000, 1, 0.07, 0.15, 'highpass'); }
    whistle() { if (!this.ctx) return; const t = this.now(); const o = this.ctx.createOscillator(); o.frequency.value = 2900; const lfo = this.ctx.createOscillator(); lfo.frequency.value = 30; const lg = this.ctx.createGain(); lg.gain.value = 120; lfo.connect(lg); lg.connect(o.frequency); const g = this.ctx.createGain(); this.env(g, t, 0.02, 0.15, 0.5); o.connect(g); g.connect(this.master); o.start(t); lfo.start(t); o.stop(t + 0.6); lfo.stop(t + 0.6); }
    powerup() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.15, 'square', 0.12), i * 70)); }
    click() { this.tone(660, 0.05, 'triangle', 0.15); }
    rocket() { if (!this.ctx) return; this.tone(80, 0.7, 'sawtooth', 0.3, 900); this.noiseHit(800, 0.5, 0.8, 0.6); }
    horn(kind) {
      if (!this.ctx) return; const t = this.now();
      const freqs = kind === 'tractor' ? [98, 123] : kind === 'train' ? [277, 349, 415] : [155, 196, 233];
      const dur = kind === 'tractor' ? 1.6 : 2.4;
      freqs.forEach(f => {
        const o = this.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
        const filt = this.ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 1200;
        const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.05);
        g.gain.setValueAtTime(0.18, t + dur - 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(filt); filt.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
      });
      if (kind === 'tractor') setTimeout(() => this.horn('tractor2'), 1800);
      this.cheer(1);
    }
    startCrowd() {
      const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
      // soft low rumble (a bright filter sounded like static on phone speakers)
      const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 520; f.Q.value = 0.4;
      const g = this.ctx.createGain(); g.gain.value = this.crowdBase;
      s.connect(f); f.connect(g); g.connect(this.master); s.start();
      this.crowdGain = g;
    }
    crowd(level) { if (this.crowdGain) this.crowdGain.gain.setTargetAtTime(level, this.now(), 0.3); }
    // crowdBase: 0 on menus (silent), small during games
    setCrowdBase(v) { this.crowdBase = v; this.crowd(v); }
    cheer(sec) {
      if (!this.crowdGain) return; this.crowd(0.16); clearTimeout(this._ct); this._ct = setTimeout(() => this.crowd(this.crowdBase), (sec || 1) * 2500);
      this.roar(sec || 1);
    }
    // A crowd roar plus applause, in the range phone speakers can actually play.
    roar(sec) {
      if (!this.ctx) return;
      const t = this.now(), level = Math.max(0.3, Math.min(1.2, sec)), dur = 1 + level * 1.8;
      const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
      const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(650, t); f.frequency.linearRampToValueAtTime(1050, t + 0.5); f.Q.value = 0.8;
      const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.45 * level, t + 0.25);
      g.gain.setValueAtTime(0.45 * level, t + dur * 0.45); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + dur + 0.1);
      const n = Math.round(45 * dur * level);
      for (let i = 0; i < n; i++) {
        const ct = t + 0.05 + Math.random() * dur * 0.85, fade = Math.max(0.05, 1 - (ct - t) / dur);
        const c = this.ctx.createBufferSource(); c.buffer = this.noise;
        const cf = this.ctx.createBiquadFilter(); cf.type = 'bandpass'; cf.frequency.value = 1300 + Math.random() * 2700; cf.Q.value = 1.3;
        const cg = this.ctx.createGain(); cg.gain.setValueAtTime(0.0001, ct); cg.gain.exponentialRampToValueAtTime(0.3 * level * fade + 0.01, ct + 0.003); cg.gain.exponentialRampToValueAtTime(0.0001, ct + 0.05);
        c.connect(cf); cf.connect(cg); cg.connect(this.master); c.start(ct, Math.random() * 1.5); c.stop(ct + 0.07);
      }
    }
    groan() {
      this.crowd(0.1); clearTimeout(this._ct); this._ct = setTimeout(() => this.crowd(this.crowdBase), 900);
      if (!this.ctx) return; // "awww": a falling crowd sound
      const t = this.now(), s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
      const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(380, t + 1.1); f.Q.value = 2.2;
      const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.12); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
      s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + 1.3);
    }
    vibrate(ms) { try { if (SOH.settings && SOH.settings.haptics && navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* not supported */ } }
  }

  // ---------- Voice pack storage (IndexedDB) ----------
  const VoicePack = {
    clips: {},          // lineId -> object URL
    async load() {
      try {
        const db = await this.db();
        const tx = db.transaction('clips', 'readonly'), st = tx.objectStore('clips');
        await new Promise((res) => { const r = st.openCursor(); r.onsuccess = () => { const c = r.result; if (c) { this.clips[c.key] = URL.createObjectURL(c.value); c.continue(); } else res(); }; r.onerror = res; });
      } catch (e) { /* storage unavailable: fine, TTS fallback */ }
      // Clips shipped with the website (voice/manifest.json lists line ids; files are voice/<id>.mp3).
      // Clips loaded on this device in Settings still win.
      try {
        const r = await fetch('voice/manifest.json', { cache: 'no-cache' });
        if (r.ok) { const ids = await r.json(); for (const id of ids) if (!this.clips[id]) this.clips[id] = 'voice/' + id + '.mp3'; }
      } catch (e) { /* no shipped voice pack: fine */ }
      return Object.keys(this.clips).length;
    },
    db() {
      return new Promise((res, rej) => {
        const r = indexedDB.open('soh-voice', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('clips');
        r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
      });
    },
    async addFiles(files) {
      let n = 0;
      let db = null; try { db = await this.db(); } catch (e) { /* memory only */ }
      for (const f of files) {
        const id = f.name.replace(/\.[^.]+$/, '');
        this.clips[id] = URL.createObjectURL(f); n++;
        if (db) { try { const tx = db.transaction('clips', 'readwrite'); tx.objectStore('clips').put(f, id); } catch (e) { /* ignore */ } }
      }
      return n;
    },
    async clear() { this.clips = {}; try { const db = await this.db(); db.transaction('clips', 'readwrite').objectStore('clips').clear(); } catch (e) { /* ignore */ } }
  };

  // ---------- Announcer ----------
  class Announcer {
    constructor(db) {
      this.db = db; this.recent = []; this.busyUntil = 0; this.lastCat = {}; this.audio = null;
      this.vol = 0.9; this.voiceOn = true; this.captionEl = null; this.voice = null; this.custom = {};
      if (root.speechSynthesis) {
        const pick = () => {
          const vs = speechSynthesis.getVoices();
          this.voice = vs.find(v => /en-US/.test(v.lang) && /(Alex|Daniel|Fred|Aaron|Male|Guy|Google US English)/i.test(v.name)) || vs.find(v => /en-US/.test(v.lang)) || vs.find(v => /^en/.test(v.lang)) || null;
        };
        pick(); try { speechSynthesis.onvoiceschanged = pick; } catch (e) { /* ignore */ }
      }
    }
    unlock() { try { if (root.speechSynthesis) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } } catch (e) { /* ignore */ } }
    lines(cat) { return (this.custom[cat] || []).concat(this.db[cat] || []); }
    // priority: 0 filler, 1 normal, 2 big moment (interrupts lower priority), 3 must-play
    say(cat, vars, priority) {
      priority = priority == null ? 1 : priority;
      const now = performance.now();
      if (now < this.busyUntil && priority <= this.curPri) return false;
      const cool = this.lastCat[cat] || 0;
      if (priority < 2 && now - cool < 6000) return false;
      const line = SOH.Core.pickLine(this.lines(cat), this.recent);
      if (!line) return false;
      this.lastCat[cat] = now;
      this.recent.push(line.id); if (this.recent.length > 40) this.recent.shift();
      const text = SOH.Core.fillTemplate(line.text, vars);
      this.speak(line.id, text, priority);
      return true;
    }
    speak(id, text, priority) {
      this.stop();
      this.curPri = priority;
      const words = text.split(/\s+/).length;
      const est = 900 + words * 330;
      this.busyUntil = performance.now() + est;
      this.caption(text, est + 800);
      if (!this.voiceOn || this.vol <= 0) return;
      const clip = SOH.VoicePack.clips[id];
      if (clip) {
        const ctx = SOH.Sfx && SOH.Sfx.ctx;
        if (!ctx) { this.playElement(clip); return; }
        if (ctx.state !== 'running') ctx.resume();
        const token = this.token, asked = performance.now();
        this.clipBuffer(clip).then(buf => {
          if (token !== this.token || performance.now() - asked > 2500) return; // replaced, or too late to matter
          const src = ctx.createBufferSource(); src.buffer = buf;
          const g = ctx.createGain(); g.gain.value = this.vol; src.connect(g); g.connect(ctx.destination);
          src.start(); this.src = src;
          this.busyUntil = performance.now() + buf.duration * 1000;
          src.onended = () => { if (this.src === src) this.src = null; };
        }).catch(() => { if (token === this.token) this.playElement(clip); });
        return;
      }
      if (root.speechSynthesis) {
        try {
          const u = new SpeechSynthesisUtterance(SOH.Data.sayable(text.replace(/\{\w+\}/g, '')));
          if (this.voice) u.voice = this.voice;
          u.rate = 1.12; u.pitch = 0.95; u.volume = this.vol;
          if (/!/.test(text) && priority >= 2) { u.rate = 1.2; u.pitch = 1.05; }
          u.onend = () => { this.busyUntil = performance.now() + 250; };
          speechSynthesis.speak(u);
        } catch (e) { /* ignore */ }
      }
    }
    // Decoded clips are kept in a small cache so repeat calls start instantly.
    clipBuffer(url) {
      const c = this.bufCache || (this.bufCache = new Map());
      if (c.has(url)) { const p = c.get(url); c.delete(url); c.set(url, p); return p; }
      const ctx = SOH.Sfx.ctx;
      const p = fetch(url).then(r => { if (!r.ok) throw new Error('clip ' + r.status); return r.arrayBuffer(); })
        .then(ab => new Promise((res, rej) => ctx.decodeAudioData(ab, res, rej)));
      p.catch(() => c.delete(url));
      c.set(url, p); if (c.size > 60) c.delete(c.keys().next().value);
      return p;
    }
    // Download (not decode) the clips for these line groups ahead of time, a few at a time.
    warm(cats) {
      const urls = [];
      for (const cat of cats) for (const l of this.lines(cat)) { const u = SOH.VoicePack.clips[l.id]; if (u && !/^blob:/.test(u)) urls.push(u); }
      let i = 0; const next = () => { if (i >= urls.length) return; fetch(urls[i++]).catch(() => {}).then(() => setTimeout(next, 120)); };
      next(); next();
    }
    playElement(clip) {
      this.audio = new Audio(clip); this.audio.volume = this.vol;
      this.audio.onloadedmetadata = () => { this.busyUntil = performance.now() + this.audio.duration * 1000; };
      this.audio.play().catch(() => {});
    }
    stop() {
      this.token = (this.token || 0) + 1;
      if (this.src) { try { this.src.stop(); } catch (e) { /* already ended */ } this.src = null; }
      if (this.audio) { try { this.audio.pause(); } catch (e) { /* ignore */ } this.audio = null; }
      try { if (root.speechSynthesis) speechSynthesis.cancel(); } catch (e) { /* ignore */ }
    }
    caption(text, ms) {
      const el = this.captionEl || (this.captionEl = document.getElementById('caption'));
      if (!el) return;
      if (SOH.settings && SOH.settings.captions === false) { el.classList.remove('show'); return; }
      el.querySelector('span').textContent = text;
      el.classList.add('show');
      clearTimeout(this._capT);
      this._capT = setTimeout(() => el.classList.remove('show'), ms);
    }
  }

  SOH.Sfx = new Sfx();
  // iPhones pause web audio after a phone call or switching apps: wake it on the next tap.
  const wake = () => { const c = SOH.Sfx.ctx; if (c && c.state !== 'running') c.resume().catch(() => {}); };
  document.addEventListener('pointerdown', wake, { passive: true });
  document.addEventListener('touchend', wake, { passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  // Background music for the menus (music/menu.mp3). Paused during games.
  const Music = {
    el: null, gain: null, vol: 0.5, want: false, unlocked: false,
    ensure() {
      if (this.el) return this.el;
      this.el = new Audio('music/menu.mp3'); this.el.loop = true; this.el.preload = 'auto';
      // Route through Web Audio so the volume slider works on iPhone (iOS ignores audio.volume).
      const ctx = SOH.Sfx && SOH.Sfx.ctx;
      if (ctx) { try { const src = ctx.createMediaElementSource(this.el); this.gain = ctx.createGain(); this.gain.gain.value = this.vol; src.connect(this.gain); this.gain.connect(ctx.destination); } catch (e) { this.gain = null; } }
      return this.el;
    },
    applyVol() { if (this.gain) this.gain.gain.value = this.vol; else if (this.el) this.el.volume = this.vol; },
    setVolume(v) { this.vol = v; this.applyVol(); if (v <= 0) { if (this.el) this.el.pause(); } else if (this.want) this.play(); },
    play() { this.want = true; if (!this.unlocked || this.vol <= 0) return; const a = this.ensure(); this.applyVol(); if (a.paused) a.play().catch(() => {}); },
    pause() { this.want = false; if (this.el && !this.el.paused) this.el.pause(); },
    unlock() { this.unlocked = true; if (this.want) this.play(); }
  };
  SOH.Music = Music;
  SOH.VoicePack = VoicePack;
  SOH.Announcer = Announcer;
})(window);
