/*
 * IPPON! — game loop, state machine, input and screens.
 *
 * States:  title -> prep -> wait -> resolve -> result -> (prep | title)
 *
 * Reaction timing: the opening is "shown" on the first animation frame whose
 * timestamp passes the scheduled opening time; that frame's timestamp is the
 * start of the clock. The strike time comes from the input event's own
 * timestamp, which is on the same high-resolution clock (performance.now), so
 * the measurement does not depend on how fast the game loop happens to run.
 */
(function () {
  'use strict';

  const CFG = IPPON.CONFIG, Font = IPPON.Font, Gfx = IPPON.Gfx, Sfx = IPPON.Sfx, Store = IPPON.Store;
  const PAL = Gfx.PAL, FLOOR_Y = Gfx.FLOOR_Y;
  const W = CFG.width, H = CFG.height;
  const DEBUG = /[?&]debug\b/.test(location.search);
  const LATE_WINDOW = CFG.tiers[CFG.tiers.length - 1].max;
  const TITLE_PANELS = 4; // title, how to play, hall of fame, the record to beat

  const canvas = document.getElementById('screen');
  const screenWrap = document.getElementById('screen-wrap');
  const cabinet = document.getElementById('cabinet');
  const logo = document.getElementById('club-logo');
  const titleLogo = document.getElementById('title-logo');
  const ctx = canvas.getContext('2d', { alpha: false });
  canvas.width = W; canvas.height = H;
  ctx.imageSmoothingEnabled = false;

  const bg = Gfx.buildDojo();
  const player = new Gfx.Fighter(118, 1, Gfx.FIGHTER_PAL.player);
  const opp = new Gfx.Fighter(202, -1, Gfx.FIGHTER_PAL.opp);

  const S = {
    state: 'title', stateAt: 0, stateGt: 0,
    now: 0, gt: 0, last: 0,
    lastInput: 0, lockUntil: 0,
    round: null, result: null, banner: null, nameEntry: null,
    session: { best: null, plays: 0 },
    attractAt: 0, nextTitleFeint: 0,
    timeline: [],
    fx: { shake: 0, flash: 0, hitstopUntil: 0, particles: [], popups: [], stars: [], speed: null },
    muted: !!Store.getSetting('muted', false),
    crt: Store.getSetting('crt', true) !== false,
  };

  Store.load();
  Sfx.setMuted(S.muted);

  // ---- helpers ---------------------------------------------------------------
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const fmtMs = (ms) => (ms == null ? '---' : String(Math.round(ms))) + ' MS';
  const clockNow = () => performance.now();
  // Event timestamps share performance.now()'s clock in modern browsers; fall
  // back to "now" if a browser reports something else.
  const evTime = (e) => {
    const n = clockNow();
    return e && e.timeStamp > 0 && Math.abs(e.timeStamp - n) < 1000 ? e.timeStamp : n;
  };

  function setState(name) {
    S.state = name;
    S.stateAt = S.now;
    S.stateGt = S.gt;
    S.timeline = [];
  }
  const elapsed = () => S.now - S.stateAt;
  const gElapsed = () => S.gt - S.stateGt;

  function at(ms, fn) { S.timeline.push({ at: ms, fn, done: false }); }

  // ---- effects -----------------------------------------------------------------
  function burst(x, y, colors, n = 26, speed = 0.12) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.4 + Math.random());
      S.fx.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.04, life: 0, max: rand(250, 600), color: pick(colors), g: 0.0003 });
    }
  }
  function star(x, y, color) { S.fx.stars.push({ x, y, born: S.gt, color }); }
  function popup(text, x, y, color, shadow, scale = 2, life = 900) { S.fx.popups.push({ text, x, y, color, shadow, scale, born: S.gt, life }); }
  function hitstop(ms) { S.fx.hitstopUntil = S.now + ms; }
  function shake(px) { S.fx.shake = Math.max(S.fx.shake, px); }

  // Where an attacker must stand so the monouchi (striking part) lands on the
  // target's men.
  function strikePose(attacker, target) {
    const head = target.headWorld()[0];
    const originX = head - 39 * attacker.facing;
    return Object.assign({}, Gfx.POSES.strike, { bx: (originX - attacker.homeX) * attacker.facing });
  }
  function zanshinPose(attacker, target) {
    const s = strikePose(attacker, target);
    return Object.assign({}, Gfx.POSES.zanshin, { bx: s.bx + 4 });
  }

  // ---- round flow --------------------------------------------------------------
  const FEINTS = ['seme', 'tap', 'dip', 'stomp'];

  function planRound() {
    const r = CFG.round;
    const openDelay = rand(r.openMinMs, r.openMaxMs);
    const feints = [];
    const n = Math.floor(Math.random() * (r.maxFeints + 1));
    for (let tries = 0; feints.length < n && tries < 40; tries++) {
      const t = rand(600, openDelay - r.feintGapMs);
      if (t < 600) break;
      if (feints.every((f) => Math.abs(f.at - t) >= r.feintGapMs)) feints.push({ at: t, type: pick(FEINTS), done: false });
    }
    feints.sort((a, b) => a.at - b.at);
    return { openDelay, feints, prepStep: -1, waitStart: 0, openAt: 0, opened: false, openShownAt: 0 };
  }

  function doFeint(type, silent) {
    opp.queue = [];
    switch (type) {
      case 'seme':
        opp.to('seme', 160).wait(260).to('kamae', 320, 'inout');
        if (!silent) Sfx.step();
        break;
      case 'tap':
        opp.to('tapUp', 70).to('kamae', 90);
        player.queue = []; player.wait(70).to(Object.assign({}, Gfx.POSES.kamae, { th: -0.18 }), 50).to('kamae', 120);
        if (!silent) setTimeout(() => Sfx.tick(), 70);
        break;
      case 'dip':
        opp.to('dip', 180).wait(220).to('kamae', 260, 'inout');
        if (!silent) Sfx.step();
        break;
      case 'stomp':
        opp.to('stomp', 80).wait(180).to('kamae', 320, 'inout');
        if (!silent) { Sfx.stomp(0.8); shake(1); }
        break;
    }
  }

  function startSession() {
    S.session = { best: null, plays: 0 };
  }

  function startRound() {
    Sfx.stopMusic();
    player.reset(); opp.reset();
    S.round = planRound();
    S.result = null; S.banner = null; S.nameEntry = null;
    S.fx.particles = []; S.fx.popups = []; S.fx.stars = []; S.fx.speed = null;
    setState('prep');
  }

  function toTitle() {
    if (S.nameEntry) confirmName();
    player.reset(); opp.reset();
    S.round = null; S.result = null; S.banner = null;
    setState('title');
    S.attractAt = S.now;
    startSession();
    Sfx.startMusic();
  }

  function makeResult(outcome, rt, tier) {
    const base = outcome === 'hit' ? tier : outcome === 'early' ? CFG.early : CFG.tooLate;
    const points = base.points;
    const title = CFG.titles.find((t) => points >= t.min).name;
    return {
      outcome, rt, tier: tier || null, points, title,
      label: base.label, medal: tier ? tier.medal : null,
      banner: base.banner, sub: base.sub || null,
      pbNew: false, rank: -1, entry: null,
      vsRecord: null, // 'beat' or 'tied' when a hit matches or beats CFG.record
    };
  }

  // ---- resolutions -------------------------------------------------------------
  function resolveHit(rt, tier) {
    S.result = makeResult('hit', rt, tier);
    setState('resolve');
    const strong = tier.key !== 'late';
    opp.queue = []; opp.sway = false; player.sway = false;
    player.queue = [];
    player.to('furi', 80, 'out').to(strikePose(player, opp), 85, 'in');
    Sfx.swish();
    S.fx.speed = { until: S.gt + 220, who: player };
    at(165, () => {
      const [hx, hy] = opp.headWorld();
      hitstop(strong ? 120 : 60);
      S.fx.flash = strong ? 3 : 1;
      shake(strong ? 5 : 2);
      opp.menFlash = 8;
      star(hx, hy - 4, PAL.gold);
      burst(hx, hy - 4, [PAL.gold, PAL.off, PAL.gold, PAL.red], strong ? 34 : 14, strong ? 0.14 : 0.08);
      Sfx.impact(strong ? 1 : 0.6);
      popup('MEN!', player.headWorld()[0] - 30, player.headWorld()[1] - 42, PAL.off, PAL.red, strong ? 3 : 2);
    });
    at(180, () => opp.to('hitBack', 180));
    at(200, () => player.to(zanshinPose(player, opp), 240));
    at(650, () => showBanner());
    at(1500, () => { player.to('kamae', 700, 'inout'); opp.to('kamae', 600, 'inout'); });
    at(2900, () => enterResult());
  }

  function resolveEarly(rt) {
    S.result = makeResult('early', rt, null);
    if (rt != null) S.result.sub = 'TOO FAST - THAT WAS A GUESS!';
    setState('resolve');
    opp.queue = []; player.queue = []; opp.sway = false; player.sway = false;
    player.to('furi', 80, 'out').to('blocked', 85, 'in');
    opp.to('block', 120, 'out');
    Sfx.swish();
    S.fx.speed = { until: S.gt + 200, who: player };
    at(165, () => {
      const [tx, ty] = player.tipWorld(30);
      hitstop(60); shake(2);
      star(tx, ty, PAL.off);
      burst(tx, ty, [PAL.off, PAL.grey], 12, 0.08);
      Sfx.clack();
    });
    at(180, () => player.to('bounce', 160, 'out'));
    at(420, () => { opp.to('furi', 90, 'out').to(strikePose(opp, player), 90, 'in'); Sfx.swish(); });
    at(600, () => counterHit());
    at(1050, () => showBanner());
    at(1600, () => { player.to('kamae', 700, 'inout'); opp.to('kamae', 700, 'inout'); });
    at(3000, () => enterResult());
  }

  function resolveTooLate() {
    S.result = makeResult('toolate', null, null);
    setState('resolve');
    opp.queue = []; player.queue = []; opp.sway = false; player.sway = false;
    opp.to('furi', 70, 'out').to(strikePose(opp, player), 90, 'in');
    Sfx.swish();
    at(160, () => counterHit());
    at(700, () => showBanner());
    at(1500, () => { player.to('kamae', 700, 'inout'); opp.to('kamae', 700, 'inout'); });
    at(2700, () => enterResult());
  }

  function counterHit() {
    const [hx, hy] = player.headWorld();
    hitstop(90); shake(4);
    S.fx.flash = 1;
    player.menFlash = 8;
    star(hx, hy - 4, PAL.red);
    burst(hx, hy - 4, [PAL.red, PAL.off, PAL.redDark], 20, 0.1);
    Sfx.impact(0.9);
    setTimeout(() => Sfx.fail(), 120);
    popup('MEN!', opp.headWorld()[0] + 26, opp.headWorld()[1] - 40, PAL.red, PAL.ink, 2);
    player.to('hurt', 160, 'out');
    S.fx.speed = null;
  }

  function showBanner() {
    const R = S.result;
    let flags;
    if (R.outcome === 'hit') flags = { color: PAL.off, up: R.tier.flags };
    else flags = { color: PAL.red, up: 3 };
    S.banner = { born: S.gt, R, flags };
    if (R.outcome === 'hit' && R.tier.key !== 'late') Sfx.ippon(R.tier.key === 'perfect');
    else if (R.outcome === 'hit') { Sfx.taiko(false); Sfx.ka(0.1); }
    else Sfx.taiko(true);
  }

  function enterResult() {
    const R = S.result;
    S.session.plays++;
    if (R.outcome === 'hit') {
      if (S.session.best == null || R.rt < S.session.best) { R.pbNew = true; S.session.best = R.rt; }
      const ms = Math.round(R.rt);
      if (ms < CFG.record.ms) R.vsRecord = 'beat';
      else if (ms === CFG.record.ms) R.vsRecord = 'tied';
      if (Store.rankFor(ms) >= 0) {
        R.entry = { name: '???', ms, pts: R.points, at: Date.now() };
        R.rank = Store.insert(R.entry);
        S.nameEntry = { buf: '' };
        Sfx.record();
      }
    }
    S.banner = null;
    player.sway = true; opp.sway = true;
    setState('result');
    S.lockUntil = S.now + CFG.resultLockMs;
    Sfx.startMusic();
  }

  // ---- input -------------------------------------------------------------------
  function strike(t) {
    const r = S.round;
    if (!r.opened) return resolveEarly(null);
    const rt = t - r.openShownAt;
    if (rt < CFG.anticipationMs) return resolveEarly(rt);
    const tier = CFG.tiers.find((x) => rt <= x.max);
    if (!tier) return resolveTooLate();
    resolveHit(rt, tier);
  }

  function action(t) {
    S.now = Math.max(S.now, clockNow() - 1);
    switch (S.state) {
      case 'title': Sfx.blip(); startSession(); startRound(); break;
      case 'wait': strike(t); break;
      case 'result':
        if (S.now < S.lockUntil) return;
        if (S.nameEntry) { confirmName(); return; }
        Sfx.blip(); startRound();
        break;
      default: break; // prep / resolve: ignore
    }
  }

  function confirmName() {
    const R = S.result, ne = S.nameEntry;
    if (!ne || !R || !R.entry) { S.nameEntry = null; return; }
    Store.rename(R.entry, ne.buf.length ? ne.buf : '???');
    S.nameEntry = null;
    S.lockUntil = S.now + 400;
    Sfx.confirm();
  }

  function handleNameKey(e) {
    const ne = S.nameEntry;
    const k = e.key;
    if (/^[a-zA-Z0-9]$/.test(k)) {
      if (ne.buf.length < 3) { ne.buf += k.toUpperCase(); Sfx.key(); }
    } else if (k === 'Backspace') {
      ne.buf = ne.buf.slice(0, -1); Sfx.key();
    } else if (k === 'ArrowUp' || k === 'ArrowDown') {
      const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      if (!ne.buf.length) ne.buf = 'A';
      const last = ne.buf[ne.buf.length - 1];
      let i = A.indexOf(last); if (i < 0) i = 0;
      i = (i + (k === 'ArrowUp' ? 1 : 25)) % 26;
      ne.buf = ne.buf.slice(0, -1) + A[i]; Sfx.key();
    } else if (k === 'ArrowRight') {
      if (ne.buf.length < 3) { ne.buf += 'A'; Sfx.key(); }
    } else if (k === 'Enter' || e.code === 'Space') {
      if (S.now >= S.lockUntil) confirmName();
    } else if (k === 'Escape') {
      toTitle();
    } else return;
    e.preventDefault();
  }

  function toggleMute() {
    S.muted = !S.muted;
    Sfx.setMuted(S.muted);
    Store.setSetting('muted', S.muted);
  }
  function toggleCrt() {
    S.crt = !S.crt;
    cabinet.classList.toggle('crt', S.crt);
    Store.setSetting('crt', S.crt);
  }
  // In the Windows app (Tauri), fullscreen means the app window itself. In a
  // browser, it means the page.
  const TAURI = window.__TAURI__;
  function toggleFullscreen() {
    if (TAURI) {
      const win = TAURI.window.getCurrentWindow();
      win.isFullscreen().then((on) => win.setFullscreen(!on)).catch(() => {});
    } else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else if (cabinet.requestFullscreen) cabinet.requestFullscreen().catch(() => {});
  }
  function adminReset() {
    if (window.confirm('Clear the IPPON! Hall of Fame on this computer?')) { Store.clear(); toTitle(); }
  }

  const ICON_FULL = { x: W - 22, y: 2, w: 9, h: 9 };
  const ICON_SOUND = { x: W - 11, y: 2, w: 9, h: 9 };
  const inBox = (p, b) => p.x >= b.x - 2 && p.x < b.x + b.w + 2 && p.y >= b.y - 2 && p.y < b.y + b.h + 2;

  function markInput() { S.lastInput = clockNow(); Sfx.init(); }

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') e.preventDefault();
    if (e.repeat) return;
    markInput();
    const k = e.key;
    if (e.ctrlKey && e.shiftKey && (k === 'Backspace' || k === 'Delete')) { e.preventDefault(); adminReset(); return; }
    if (S.state === 'result' && S.nameEntry) { handleNameKey(e); return; }
    if (k === 'm' || k === 'M') toggleMute();
    else if (k === 'f' || k === 'F') toggleFullscreen();
    else if (k === 'c' || k === 'C') toggleCrt();
    else if (k === 'Escape') { if (S.state === 'result') toTitle(); }
    else if (e.code === 'Space' || k === 'Enter') action(evTime(e));
  });

  document.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    e.preventDefault();
    const t = evTime(e);
    markInput();
    const rect = canvas.getBoundingClientRect();
    const p = { x: (e.clientX - rect.left) * W / rect.width, y: (e.clientY - rect.top) * H / rect.height };
    if (inBox(p, ICON_SOUND)) { toggleMute(); return; }
    if (inBox(p, ICON_FULL)) { toggleFullscreen(); return; }
    if (S.state === 'result' && S.nameEntry) { if (S.now >= S.lockUntil) confirmName(); return; }
    action(t);
  }, { passive: false });
  document.addEventListener('contextmenu', (e) => e.preventDefault());

  document.addEventListener('visibilitychange', () => {
    // A hidden tab stops animation frames, which would break the timing.
    if (document.hidden && (S.state === 'prep' || S.state === 'wait')) toTitle();
  });

  // ---- layout --------------------------------------------------------------------
  function fit() {
    const vw = window.innerWidth, vh = window.innerHeight;
    const s = Math.min(vw / W, vh / H);
    const si = Math.floor(s);
    const scale = si >= 1 && si / s >= 0.85 ? si : s; // prefer crisp integer scaling
    screenWrap.style.width = Math.floor(W * scale) + 'px';
    screenWrap.style.height = Math.floor(H * scale) + 'px';
    screenWrap.style.setProperty('--px', scale + 'px');
    placeLogo(vw, vh, Math.floor(W * scale), Math.floor(H * scale));
  }

  // The club logo sits in the empty backdrop beside or above the game screen,
  // never on top of it. When the screen fills the window (a 16:9 monitor in
  // fullscreen) there is no room, and the logo is hidden.
  const LOGO_ASPECT = 207 / 241; // width / height of img/shinsei-logo.png
  const LOGO_MIN_H = 64, LOGO_MAX_H = 200;
  function placeLogo(vw, vh, gw, gh) {
    if (!logo) return;
    const spareX = (vw - gw) / 2, spareY = (vh - gh) / 2;
    let h, left, top;
    if (spareY >= spareX) { // tall window: above the screen
      h = Math.min(spareY * 0.7, LOGO_MAX_H, (vw * 0.6) / LOGO_ASPECT);
      left = (vw - h * LOGO_ASPECT) / 2;
      top = (spareY - h) / 2;
    } else { // wide window: left of the screen
      h = Math.min((spareX * 0.7) / LOGO_ASPECT, LOGO_MAX_H, vh * 0.6);
      left = (spareX - h * LOGO_ASPECT) / 2;
      top = (vh - h) / 2;
    }
    if (h < LOGO_MIN_H) { logo.style.display = 'none'; return; }
    Object.assign(logo.style, {
      display: 'block', height: Math.round(h) + 'px',
      left: Math.round(left) + 'px', top: Math.round(top) + 'px',
    });
  }
  window.addEventListener('resize', fit);
  document.addEventListener('fullscreenchange', fit);
  fit();
  cabinet.classList.toggle('crt', S.crt);

  // ---- update --------------------------------------------------------------------
  function update(dtReal, dtGame, ts) {
    // timeline (game time, so hit-stop pauses choreography too)
    if (S.timeline.length) {
      const ge = gElapsed();
      for (const ev of S.timeline) if (!ev.done && ge >= ev.at) { ev.done = true; ev.fn(); }
    }

    player.update(dtGame, S.gt);
    opp.update(dtGame, S.gt);

    const fx = S.fx;
    fx.particles = fx.particles.filter((p) => {
      p.life += dtGame; p.vy += p.g * dtGame; p.x += p.vx * dtGame; p.y += p.vy * dtGame;
      return p.life < p.max;
    });
    fx.popups = fx.popups.filter((p) => S.gt - p.born < p.life);
    fx.stars = fx.stars.filter((s) => S.gt - s.born < 260);
    if (dtGame > 0) fx.shake = Math.max(0, fx.shake - dtGame * 0.02);
    if (fx.flash > 0) fx.flash--;

    switch (S.state) {
      case 'title': {
        if (S.now - S.attractAt > CFG.attractPanelMs * TITLE_PANELS) S.attractAt = S.now;
        if (S.now > S.nextTitleFeint) {
          if (!opp.busy) doFeint(pick(['seme', 'dip', 'seme']), true);
          S.nextTitleFeint = S.now + rand(2500, 5000);
        }
        break;
      }
      case 'prep': {
        const r = CFG.round, R = S.round, el = elapsed();
        const marks = [0, r.readyMs, r.readyMs + r.countStepMs, r.readyMs + 2 * r.countStepMs, r.readyMs + 3 * r.countStepMs];
        let step = -1;
        marks.forEach((m, i) => { if (el >= m) step = i; });
        if (step > R.prepStep) {
          R.prepStep = step;
          if (step === 0) Sfx.ka();
          else if (step < 4) Sfx.taiko(false);
          else {
            Sfx.taiko(true); Sfx.ka(0.08);
            setState('wait');
            R.waitStart = ts;
            R.openAt = ts + R.openDelay;
          }
        }
        break;
      }
      case 'wait': {
        const R = S.round, el = ts - R.waitStart;
        for (const f of R.feints) if (!f.done && el >= f.at && !R.opened) { f.done = true; doFeint(f.type, false); }
        if (!R.opened && ts >= R.openAt) {
          // THE OPENING. This frame is the first one that shows it.
          R.opened = true;
          R.openShownAt = ts;
          opp.queue = []; opp.sway = false;
          opp.to('opening', 60, 'out');
          Sfx.glint();
        }
        if (R.opened && ts - R.openShownAt > LATE_WINDOW) resolveTooLate();
        break;
      }
      case 'result': {
        const idleFrom = Math.max(S.lastInput, S.stateAt);
        if (S.now - idleFrom > CFG.idleTimeoutMs) toTitle();
        break;
      }
      default: break;
    }
  }

  // ---- drawing ---------------------------------------------------------------------
  const txt = (s, x, y, o) => Font.draw(ctx, s, x, y, o);
  const blink = (period = 500) => Math.floor(S.now / period) % 2 === 0;

  function drawMotes() {
    for (let i = 0; i < 26; i++) {
      const sp = 0.003 + (i % 5) * 0.0012;
      const x = 96 + ((i * 47.3 + S.now * sp * 1.6) % 128);
      const y = 52 + ((i * 31.7 + S.now * sp) % 96);
      const a = 0.2 + 0.25 * Math.sin(S.now / 400 + i);
      if (a <= 0) continue;
      ctx.fillStyle = `rgba(245,197,107,${a.toFixed(2)})`;
      ctx.fillRect(x | 0, y | 0, 1, 1);
    }
  }

  function drawFighters() {
    // Who is in front: the attacker, so their strike reads clearly.
    const oppFront = S.state === 'resolve' && S.result && S.result.outcome !== 'hit' && gElapsed() > 380;
    const order = oppFront ? [player, opp] : [opp, player];

    // floor reflections
    ctx.save();
    ctx.beginPath(); ctx.rect(0, FLOOR_Y, W, H - FLOOR_Y); ctx.clip();
    ctx.globalAlpha = 0.13;
    ctx.transform(1, 0, 0, -1, 0, 2 * FLOOR_Y);
    order.forEach((f) => f.draw(ctx, S.now));
    ctx.restore();

    // contact shadows
    ctx.fillStyle = 'rgba(13,14,20,0.45)';
    order.forEach((f) => { const x = f.ox(); ctx.fillRect(x - 15, FLOOR_Y - 1, 30, 2); ctx.fillRect(x - 11, FLOOR_Y + 1, 22, 1); });

    // speed lines behind a lunging fighter
    const sp = S.fx.speed;
    if (sp && S.gt < sp.until) {
      const f = sp.who, x = f.ox();
      ctx.fillStyle = 'rgba(245,241,232,0.5)';
      for (let i = 0; i < 7; i++) {
        const y = FLOOR_Y - 8 - ((i * 37 + Math.floor(S.gt / 16) * 13) % 46);
        const len = 10 + ((i * 7) % 14);
        ctx.fillRect(f.facing > 0 ? x - 22 - len : x + 22, y, len, 1);
      }
    }

    order.forEach((f) => { f.drawTrail(ctx); f.draw(ctx, S.now); });
  }

  function drawEffects() {
    const fx = S.fx;
    fx.stars.forEach((s) => {
      const age = S.gt - s.born;
      const r0 = 3 + age * 0.05, r1 = r0 + 5 + age * 0.07;
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2 + 0.13;
        const ca = Math.cos(a), sa = Math.sin(a);
        const long = k % 2 === 0 ? 1 : 0.6;
        for (let r = r0; r < r0 + (r1 - r0) * long; r += 1) {
          ctx.fillStyle = r - r0 < 2 ? PAL.off : s.color;
          ctx.fillRect(Math.round(s.x + ca * r), Math.round(s.y + sa * r), 1, 1);
        }
      }
      if (age < 70) { ctx.fillStyle = PAL.off; ctx.fillRect(s.x - 2, s.y - 2, 5, 5); }
    });
    fx.particles.forEach((p) => {
      const a = 1 - p.life / p.max;
      ctx.globalAlpha = Math.max(0, Math.min(1, a * 1.5));
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), a > 0.6 ? 2 : 1, a > 0.6 ? 2 : 1);
    });
    ctx.globalAlpha = 1;
    fx.popups.forEach((p) => {
      const age = S.gt - p.born;
      const sc = p.scale + (age < 70 ? 1 : 0);
      const y = p.y - age * 0.012;
      if (age > p.life - 200 && Math.floor(age / 50) % 2) return;
      txt(p.text, p.x, y, { scale: sc, color: p.color, shadow: p.shadow, depth: 1, outline: PAL.ink, align: 'center' });
    });
  }

  function drawIndicator() {
    const R = S.round;
    if (S.state !== 'wait' || !R || !R.opened) return;
    const age = S.now - R.openShownAt;
    const [hx, hy] = opp.headWorld();
    const col = Math.floor(age / 60) % 2 ? PAL.gold : PAL.off;
    // target brackets closing in on the men
    const s = Math.round(Math.max(9, 18 - age * 0.09));
    ctx.fillStyle = col;
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sy]) => {
      const x = hx + sx * s, y = hy + sy * s;
      ctx.fillRect(sx < 0 ? x : x - 3, y, 4, 1);
      ctx.fillRect(x, sy < 0 ? y : y - 3, 1, 4);
    });
    // "!" with a vermillion burst above the head
    const by = hy - 28 - (age < 90 ? 3 : 0);
    ctx.fillStyle = PAL.red;
    for (let i = 0; i < 8; i++) ctx.fillRect(hx - i, by + 7 - 8 + i, i * 2 + 1, 1);
    for (let i = 0; i < 8; i++) ctx.fillRect(hx - 7 + i, by + 7 + i, 15 - i * 2, 1);
    txt('!', hx + 1, by + 1, { scale: 2, color: PAL.gold, outline: PAL.ink, align: 'center' });
  }

  function drawHud() {
    ctx.fillStyle = 'rgba(13,14,20,0.8)'; ctx.fillRect(0, 0, W, 12);
    ctx.fillStyle = PAL.goldDark; ctx.fillRect(0, 12, W, 1);
    ctx.fillStyle = PAL.off; ctx.fillRect(4, 4, 4, 4);
    txt('YOU', 11, 3, { color: PAL.off });
    txt('BEST ' + fmtMs(S.session.best), 160, 3, { color: PAL.gold, align: 'center' });
    txt('AKA', W - 34, 3, { color: PAL.red, align: 'right' });
    ctx.fillStyle = PAL.red; ctx.fillRect(W - 31, 4, 4, 4);
  }

  function drawIcons() {
    Gfx.drawIcon(ctx, 'full', ICON_FULL.x, ICON_FULL.y + 1, PAL.grey);
    Gfx.drawIcon(ctx, S.muted ? 'muted' : 'sound', ICON_SOUND.x, ICON_SOUND.y + 1, S.muted ? PAL.red : PAL.grey);
  }

  function shadeRows(y0, y1, a0, a1) {
    for (let y = y0; y < y1; y++) {
      const a = a0 + (a1 - a0) * ((y - y0) / Math.max(1, y1 - y0 - 1));
      ctx.fillStyle = `rgba(13,14,20,${a.toFixed(3)})`;
      ctx.fillRect(0, y, W, 1);
    }
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = 'rgba(23,25,35,0.94)'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = PAL.ink; ctx.fillRect(x - 1, y - 1, w + 2, 1); ctx.fillRect(x - 1, y + h, w + 2, 1);
    ctx.fillRect(x - 1, y, 1, h); ctx.fillRect(x + w, y, 1, h);
    ctx.fillStyle = PAL.goldDark;
    ctx.fillRect(x + 2, y + 2, w - 4, 1); ctx.fillRect(x + 2, y + h - 3, w - 4, 1);
    ctx.fillRect(x + 2, y + 2, 1, h - 4); ctx.fillRect(x + w - 3, y + 2, 1, h - 4);
    ctx.fillStyle = PAL.gold;
    [[x + 2, y + 2], [x + w - 5, y + 2], [x + 2, y + h - 5], [x + w - 5, y + h - 5]].forEach(([cx, cy]) => ctx.fillRect(cx, cy, 3, 3));
  }

  const TITLE_STYLE = { color: PAL.gold, color2: '#F09A4A', split: 4, shadow: PAL.red, outline: PAL.ink };

  function fitScale(text, max, maxW) {
    for (let s = max; s > 1; s--) if (Font.measure(text, s) <= maxW) return s;
    return 1;
  }

  function drawBottomPrompt(text) {
    shadeRows(152, H, 0.0, 0.75);
    if (blink(450)) txt(text, 160, 159, { color: PAL.gold, outline: PAL.ink, align: 'center' });
    txt('1UP', 8, 171, { color: PAL.red });
    txt('FREE PLAY', W - 8, 171, { color: PAL.grey, align: 'right' });
  }

  function drawCrown(x, y) {
    const m = ['#.#.#', '#####', '#.#.#', '#####'];
    m.forEach((row, j) => { for (let i = 0; i < 5; i++) if (row[i] === '#') { ctx.fillStyle = j === 2 && i === 2 ? PAL.red : PAL.gold; ctx.fillRect(x + i, y + j, 1, 1); } });
    ctx.fillStyle = PAL.red; ctx.fillRect(x + 1, y + 2, 1, 1); ctx.fillRect(x + 3, y + 2, 1, 1);
  }

  const RANK_COLORS = [PAL.gold, PAL.orange, PAL.red, PAL.pink, PAL.teal];
  const RANK_NAMES = ['1ST', '2ND', '3RD', '4TH', '5TH'];

  const titlePanel = () => Math.floor((S.now - S.attractAt) / CFG.attractPanelMs) % TITLE_PANELS;

  // The official club logo, shown as is (not redrawn in pixels) in the corner
  // of the first title panel. It is an <img> over the canvas, so it stays sharp
  // and shows even in fullscreen, where the backdrop logo has no room.
  let titleLogoOn = false;
  function showTitleLogo(on) {
    if (!titleLogo || on === titleLogoOn) return;
    titleLogoOn = on;
    titleLogo.style.display = on ? 'block' : 'none';
  }

  function drawTitle() {
    const panelIdx = titlePanel();
    if (panelIdx === 0) {
      shadeRows(0, 96, 0.7, 0.0);
      txt(CFG.club.name + ' PRESENTS', 160, 6, { color: PAL.grey, align: 'center' });
      const bob = Math.round(Math.sin(S.now / 500));
      txt('IPPON!', 160, 18 + bob, Object.assign({ scale: 7, align: 'center', depth: 4 }, TITLE_STYLE));
      txt('THE PERFECT MEN CHALLENGE', 160, 72, { color: PAL.off, align: 'center', spacing: 1, outline: PAL.ink });
      txt('FIND YOUR OPENING.', 160, 83, { color: PAL.gold, align: 'center', outline: PAL.ink });
    } else if (panelIdx === 1) {
      ctx.fillStyle = 'rgba(13,14,20,0.55)'; ctx.fillRect(0, 0, W, H);
      panel(10, 6, W - 20, 146);
      txt('HOW TO PLAY', 160, 13, Object.assign({ scale: 2, align: 'center', depth: 1 }, TITLE_STYLE));
      txt('ONE STRIKE. ONE OPPORTUNITY.', 160, 32, { color: PAL.gold, align: 'center' });
      const L = [
        ['1', 'WATCH YOUR OPPONENT IN KAMAE.', PAL.off],
        ['2', 'WHEN THEY LIFT THEIR SHINAI,', PAL.off],
        ['', 'THEIR MEN (HEAD) IS OPEN!', PAL.gold],
        ['3', 'STRIKE! PRESS SPACE OR CLICK.', PAL.off],
        ['', "BEWARE OF FEINTS - DON'T GO EARLY.", PAL.grey],
      ];
      L.forEach(([n, s, c], i) => {
        if (n) txt(n, 30, 45 + i * 10, { color: PAL.red });
        txt(s, 40, 45 + i * 10, { color: c });
      });
      txt('REACTION', 30, 99, { color: PAL.grey });
      txt('RESULT', 118, 99, { color: PAL.grey });
      txt('POINTS', 290, 99, { color: PAL.grey, align: 'right' });
      const tc = [PAL.gold, PAL.silver, PAL.bronze, PAL.grey];
      CFG.tiers.forEach((t, i) => {
        const lo = i === 0 ? 0 : CFG.tiers[i - 1].max + 1;
        const y = 109 + i * 9;
        txt(`${lo}-${t.max} MS`, 30, y, { color: tc[i] });
        txt(t.label, 118, y, { color: tc[i] });
        txt(String(t.points), 290, y, { color: tc[i], align: 'right' });
      });
    } else if (panelIdx === 3) {
      drawRecordPanel();
    } else {
      ctx.fillStyle = 'rgba(13,14,20,0.6)'; ctx.fillRect(0, 0, W, H);
      panel(10, 6, W - 20, 146);
      txt('HALL OF FAME', 160, 14, Object.assign({ scale: 3, align: 'center', depth: 2 }, TITLE_STYLE));
      drawCrown(24, 21); drawCrown(W - 29, 21);
      txt('RANK', 40, 44, { color: '#C9C3E6' });
      txt('TIME', 160, 44, { color: '#C9C3E6', align: 'center' });
      txt('NAME', 280, 44, { color: '#C9C3E6', align: 'right' });
      const list = Store.list();
      for (let i = 0; i < CFG.hallOfFameSize; i++) {
        const e = list[i], y = 56 + i * 17, c = RANK_COLORS[i % RANK_COLORS.length];
        txt(RANK_NAMES[i] || String(i + 1), 40, y, { scale: 2, color: c });
        txt(e ? fmtMs(e.ms) : '--- MS', 160, y, { scale: 2, color: c, align: 'center' });
        txt(e ? e.name : '---', 280, y, { scale: 2, color: c, align: 'right' });
      }
      txt('CAN YOU SCORE AN IPPON?', 160, 142, { color: PAL.off, align: 'center' });
    }
    drawBottomPrompt('PRESS SPACE OR CLICK TO START');
  }

  // The Experience Day best time: the same on every copy of the game.
  function drawRecordPanel() {
    const rec = CFG.record;
    const tier = CFG.tiers.find((t) => rec.ms <= t.max);
    ctx.fillStyle = 'rgba(13,14,20,0.6)'; ctx.fillRect(0, 0, W, H);
    panel(10, 6, W - 20, 146);
    txt(`THE ${rec.ms} MS CHALLENGE`, 160, 14, Object.assign({ scale: 2, align: 'center', depth: 1 }, TITLE_STYLE));
    txt(rec.event + ' RECORD', 160, 34, { color: PAL.grey, align: 'center' });
    const big = rec.ms + ' MS';
    const half = Font.measure(big, 6) / 2;
    txt(big, 160, 48, { scale: 6, align: 'center', color: PAL.off, color2: PAL.silver, shadow: PAL.red, depth: 3, outline: PAL.ink });
    if (tier && tier.medal) {
      Gfx.drawMedal(ctx, Math.round(160 - half - 18), 72, tier.medal, true);
      Gfx.drawMedal(ctx, Math.round(160 + half + 18), 72, tier.medal, true);
    }
    const label = (tier ? tier.label : '') + (rec.name ? ' - SET BY ' + rec.name : '');
    txt(label, 160, 100, { color: PAL.gold, align: 'center' });
    txt('CAN YOU BEAT IT?', 160, 118, { scale: 2, color: PAL.off, align: 'center', outline: PAL.ink });
  }

  function drawPrep() {
    const r = CFG.round, el = elapsed();
    const step = S.round.prepStep;
    const since = el - [0, r.readyMs, r.readyMs + r.countStepMs, r.readyMs + 2 * r.countStepMs][Math.max(0, step)];
    if (step === 0) {
      txt('READY', 160, 34, Object.assign({ scale: 5, align: 'center', depth: 2 }, TITLE_STYLE));
      txt('WATCH FOR THE OPENING', 160, 76, { color: PAL.off, align: 'center', outline: PAL.ink });
    } else if (step >= 1 && step <= 3) {
      const n = String(4 - step);
      const sc = since < 70 ? 10 : 8;
      txt(n, 160, 50 - sc * 3.5, { scale: sc, align: 'center', color: PAL.off, color2: PAL.silver, shadow: PAL.red, depth: 3, outline: PAL.ink });
    }
  }

  function drawWaitOverlay() {
    const el = elapsed();
    if (el < 700) {
      const sc = el < 70 ? 6 : 5;
      txt('HAJIME!', 160, 40, { scale: sc, align: 'center', color: PAL.red, color2: PAL.redDark, shadow: PAL.ink, depth: 2, outline: PAL.off });
      txt('(BEGIN!)', 160, 82, { color: PAL.off, align: 'center', outline: PAL.ink });
    }
    if (!S.round.opened && el > 700) {
      const dots = '.'.repeat(1 + (Math.floor(S.now / 400) % 3));
      txt('WAIT FOR THE OPENING' + dots, 160, 166, { color: PAL.grey, align: 'center', outline: PAL.ink });
    }
  }

  function drawBanner() {
    const B = S.banner;
    if (!B) return;
    const R = B.R, age = S.gt - B.born;
    const grow = Math.min(1, age / 120);
    const half = Math.round(40 * grow);
    const cy = 86;
    ctx.fillStyle = 'rgba(13,14,20,0.82)'; ctx.fillRect(0, cy - half, W, half * 2);
    ctx.fillStyle = R.outcome === 'hit' ? PAL.gold : PAL.red;
    ctx.fillRect(0, cy - half, W, 1); ctx.fillRect(0, cy + half - 1, W, 1);
    if (grow < 1) return;

    const text = R.banner;
    const sc = fitScale(text, 6, 290);
    const total = Font.measure(text, sc);
    const x0 = Math.round(160 - total / 2);
    let style;
    if (R.outcome === 'hit' && R.tier.key !== 'late') style = TITLE_STYLE;
    else if (R.outcome === 'hit') style = { color: PAL.off, color2: PAL.silver, shadow: PAL.grey, outline: PAL.ink };
    else style = { color: PAL.red, color2: PAL.redDark, shadow: PAL.ink, outline: PAL.off };
    for (let i = 0; i < text.length; i++) {
      const la = age - 120 - i * 45;
      if (la < 0) continue;
      const k = Math.min(1, la / 130);
      const s = sc + Math.round((1 - k) * 3); // slam in from slightly larger
      const cx = x0 + i * 6 * sc + (5 * sc) / 2;
      const cyL = 52 + (7 * sc) / 2 + (sc === 6 ? 0 : 6);
      txt(text[i], cx - (5 * s) / 2, cyL - (7 * s) / 2, Object.assign({ scale: s, depth: Math.max(1, Math.round(sc / 2)) }, style));
    }
    const subAge = age - 120 - text.length * 45 - 150;
    if (subAge > 0) {
      const line = R.outcome === 'hit' ? `${fmtMs(R.rt)}  -  ${R.label}` : R.sub;
      txt(line, 160, 101, { color: R.outcome === 'hit' ? PAL.off : PAL.gold, align: 'center' });
      // three referees' flags
      for (let i = 0; i < 3; i++) {
        if (subAge < 120 * i) continue;
        const up = i < B.flags.up;
        Gfx.drawFlag(ctx, 142 + i * 18, 111, B.flags.color, up);
      }
    }
  }

  function drawResult() {
    const R = S.result;
    ctx.fillStyle = 'rgba(13,14,20,0.6)'; ctx.fillRect(0, 0, W, H);
    panel(6, 6, W - 12, H - 12);
    if (R.vsRecord) {
      const verb = R.vsRecord === 'beat' ? 'BEAT' : 'TIED';
      txt(`YOU ${verb} THE ${CFG.record.ms} MS RECORD!`, 160, 12, { color: blink(300) ? PAL.gold : PAL.red, align: 'center' });
    } else {
      txt('YOUR RESULT', 160, 12, { color: PAL.grey, align: 'center', spacing: 1 });
    }

    // idle warning
    const idleLeft = CFG.idleTimeoutMs - (S.now - Math.max(S.lastInput, S.stateAt));
    if (idleLeft < CFG.idleWarningMs) txt('TITLE IN ' + Math.ceil(idleLeft / 1000), W - 14, 12, { color: PAL.red, align: 'right' });

    // headline
    const sc = fitScale(R.banner, 4, 280);
    let style;
    if (R.outcome === 'hit' && R.tier.key !== 'late') style = TITLE_STYLE;
    else if (R.outcome === 'hit') style = { color: PAL.off, color2: PAL.silver, shadow: PAL.grey, outline: PAL.ink };
    else style = { color: PAL.red, color2: PAL.redDark, shadow: PAL.ink, outline: PAL.off };
    txt(R.banner, 160, 22 + (4 - sc) * 3, Object.assign({ scale: sc, align: 'center', depth: 2 }, style));

    ctx.fillStyle = PAL.goldDark;
    for (let x = 14; x < W - 14; x += 3) ctx.fillRect(x, 56, 2, 1);
    ctx.fillRect(162, 60, 1, 86);

    // left column: this attempt
    const cx = 85;
    txt(R.rt != null && R.outcome === 'hit' ? fmtMs(R.rt) : '--- MS', cx, 61, { scale: 3, color: PAL.off, shadow: PAL.navyLight, depth: 1, align: 'center' });
    txt('REACTION TIME', cx, 84, { color: PAL.grey, align: 'center' });
    txt(`${R.points} POINTS`, cx, 94, { scale: 2, color: PAL.gold, shadow: PAL.redDark, depth: 1, align: 'center' });
    txt(R.label, cx, 111, { color: R.outcome === 'hit' ? PAL.red : PAL.grey, align: 'center', spacing: 1 });
    if (R.medal) {
      Gfx.drawMedal(ctx, 30, 136, R.medal, true);
      txt('TITLE', 46, 128, { color: PAL.grey });
      txt(R.title, 46, 138, { color: PAL.gold });
    } else {
      txt('TITLE', cx, 128, { color: PAL.grey, align: 'center' });
      txt(R.title, cx, 138, { color: PAL.gold, align: 'center' });
    }

    // right column: personal best + hall of fame
    const rx = 235;
    txt('PERSONAL BEST', rx, 62, { color: PAL.grey, align: 'center' });
    txt(fmtMs(S.session.best), rx, 72, { scale: 2, color: PAL.off, align: 'center' });
    if (R.pbNew && blink(300)) txt('NEW!', W - 14, 62, { color: PAL.red, align: 'right' });

    if (S.nameEntry) {
      const ne = S.nameEntry;
      txt(R.rank === 0 ? 'NEW DAY RECORD!' : 'HALL OF FAME!', rx, 92, { color: blink(250) ? PAL.gold : PAL.red, align: 'center' });
      txt('RANK ' + (RANK_NAMES[R.rank] || R.rank + 1) + ' - ENTER NAME', rx, 102, { color: PAL.off, align: 'center' });
      for (let i = 0; i < 3; i++) {
        const x = rx - 33 + i * 24, y = 114;
        const ch = ne.buf[i] || '';
        const cursor = i === Math.min(ne.buf.length, 2) && ne.buf.length < 3;
        ctx.fillStyle = PAL.navyLight; ctx.fillRect(x - 2, y - 2, 20, 26);
        ctx.fillStyle = cursor && blink(250) ? PAL.gold : PAL.goldDark; ctx.fillRect(x - 2, y + 23, 20, 1);
        if (ch) txt(ch, x + 1, y, { scale: 3, color: PAL.gold, shadow: PAL.red, depth: 1 });
      }
    } else {
      txt('HALL OF FAME', rx, 92, { color: PAL.gold, align: 'center' });
      const list = Store.list();
      for (let i = 0; i < CFG.hallOfFameSize; i++) {
        const e = list[i], y = 103 + i * 9;
        const me = i === R.rank;
        if (me && blink(300)) { ctx.fillStyle = PAL.navyLight; ctx.fillRect(168, y - 2, 132, 10); }
        const c = me ? PAL.gold : RANK_COLORS[i % RANK_COLORS.length];
        txt(RANK_NAMES[i] || String(i + 1), 172, y, { color: c });
        txt(e ? fmtMs(e.ms) : '--- MS', 254, y, { color: c, align: 'right' });
        txt(e ? e.name : '---', 296, y, { color: c, align: 'right' });
      }
    }

    // prompt + club invitation ticker
    if (S.nameEntry) txt('TYPE YOUR NAME, THEN PRESS ENTER', 160, 151, { color: PAL.off, align: 'center' });
    else if (S.now >= S.lockUntil && blink(450)) txt('PRESS SPACE OR CLICK TO PLAY AGAIN', 160, 151, { color: PAL.gold, align: 'center' });
    const msg = CFG.club.invite + '     ';
    const mw = Font.measure(msg) + 6;
    const off = Math.floor(S.now / 28) % mw;
    ctx.save(); ctx.beginPath(); ctx.rect(10, 160, W - 20, 10); ctx.clip();
    for (let x = W - 10 - off; x > 10 - mw; x -= mw) txt(msg, x, 162, { color: PAL.red });
    for (let x = W - 10 - off + mw; x < W; x += mw) txt(msg, x, 162, { color: PAL.red });
    ctx.restore();
  }

  function drawDebug() {
    const R = S.round;
    const lines = [`STATE ${S.state}`];
    if (R) {
      if (S.state === 'wait' && !R.opened) lines.push(`OPEN IN ${Math.round(R.openAt - S.now)}`);
      lines.push(`FEINTS ${R.feints.map((f) => f.type).join(',')}`);
    }
    if (S.result) lines.push(`RT ${S.result.rt == null ? '-' : S.result.rt.toFixed(1)}`);
    lines.forEach((l, i) => txt(l, 4, 16 + i * 8, { color: PAL.teal, outline: PAL.ink }));
  }

  function render() {
    ctx.save();
    const sh = S.fx.shake;
    if (sh > 0.5) ctx.translate(Math.round((Math.random() * 2 - 1) * sh), Math.round((Math.random() * 2 - 1) * sh));
    ctx.drawImage(bg, 0, 0);
    Gfx.drawLantern(ctx, 104, S.now, 0);
    Gfx.drawLantern(ctx, 216, S.now, 2.1);
    drawMotes();
    drawFighters();
    drawIndicator();
    drawEffects();
    ctx.restore();

    if (S.fx.flash > 0) { ctx.fillStyle = 'rgba(245,241,232,0.55)'; ctx.fillRect(0, 0, W, H); }

    switch (S.state) {
      case 'title': drawTitle(); break;
      case 'prep': drawHud(); drawPrep(); break;
      case 'wait': drawHud(); drawWaitOverlay(); break;
      case 'resolve': drawHud(); drawBanner(); break;
      case 'result': drawResult(); break;
    }
    drawIcons();
    showTitleLogo(S.state === 'title' && titlePanel() === 0);
    if (DEBUG) drawDebug();
  }

  // ---- main loop -------------------------------------------------------------------
  function frame(ts) {
    const dtReal = S.last ? Math.min(50, ts - S.last) : 16;
    S.last = ts;
    S.now = ts;
    const dtGame = ts < S.fx.hitstopUntil ? 0 : dtReal;
    S.gt += dtGame;
    update(dtReal, dtGame, ts);
    render();
    requestAnimationFrame(frame);
  }

  S.now = clockNow();
  S.attractAt = S.now;
  S.lastInput = S.now;
  requestAnimationFrame(frame);

  // Handle for automated tests / debugging in the console.
  IPPON._debug = { S, player, opp, CFG, Store };
})();
