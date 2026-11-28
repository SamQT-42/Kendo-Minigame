/*
 * Graphics: palette, dithered dojo background, posable pixel-art kendoka,
 * lanterns, medals, referee flags and UI icons.
 *
 * Everything is drawn in code (no image files), at the native 320x180
 * resolution, on integer pixel coordinates so the CSS upscale stays crisp.
 */
(function () {
  'use strict';

  const CFG = IPPON.CONFIG;

  // ---- Palette ------------------------------------------------------------
  const PAL = {
    navy: '#171923', gold: '#F5C56B', red: '#D94B45', off: '#F5F1E8', grey: '#858B9B',
    ink: '#0D0E14', goldDark: '#B8862F', redDark: '#8E2B27', navyLight: '#262A3B',
    silver: '#D7DBE3', silverDark: '#8A90A0', bronze: '#D08A52', bronzeDark: '#8A5230',
    teal: '#4FB3A9', blue: '#7FA2E0', green: '#6CC46A', pink: '#E77FA6', orange: '#F09A4A',
  };

  const hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

  // 4x4 ordered (Bayer) dither: gives gradients the 16-bit console look.
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
  const bayer = (x, y) => BAYER[((y & 3) << 2) | (x & 3)];

  function rng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const mix = (c1, c2, t) => [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];

  // Quantise a blend amount to `levels` steps and dither between them.
  function dq(x, y, t, levels = 4) {
    const v = clamp(t, 0, 1) * levels;
    const lo = Math.floor(v);
    return (v - lo > bayer(x, y) ? lo + 1 : lo) / levels;
  }

  // Tiny software raster used once to paint the static background.
  class Raster {
    constructor(w, h) { this.w = w; this.h = h; this.img = new ImageData(w, h); this.d = this.img.data; }
    set(x, y, c) {
      x |= 0; y |= 0;
      if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
      const i = (y * this.w + x) * 4, d = this.d;
      d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
    }
    get(x, y) { const i = (y * this.w + x) * 4, d = this.d; return [d[i], d[i + 1], d[i + 2]]; }
    rect(x, y, w, h, c) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, c); }
    // Multi-stop vertical gradient: stops = [[y, color], ...]
    vstops(x, w, stops, levels = 4) {
      for (let s = 0; s < stops.length - 1; s++) {
        const [y0, c0] = stops[s], [y1, c1] = stops[s + 1];
        for (let y = y0; y < y1; y++) {
          const t = (y - y0) / Math.max(1, y1 - y0);
          for (let i = x; i < x + w; i++) this.set(i, y, mix(c0, c1, dq(i, y, t, levels)));
        }
      }
    }
    // Blend existing pixels toward colour c by amount fn(x, y) (dithered).
    tint(x, y, w, h, c, fn, levels = 4) {
      for (let j = y; j < y + h; j++)
        for (let i = x; i < x + w; i++) {
          if (i < 0 || j < 0 || i >= this.w || j >= this.h) continue;
          const a = fn(i, j);
          if (a <= 0) continue;
          this.set(i, j, mix(this.get(i, j), c, dq(i, j, a, levels)));
        }
    }
    disc(cx, cy, r, c) {
      for (let j = Math.floor(cy - r); j <= cy + r; j++)
        for (let i = Math.floor(cx - r); i <= cx + r; i++)
          if ((i - cx) ** 2 + (j - cy) ** 2 <= r * r) this.set(i, j, c);
    }
  }

  // ---- Static dojo background (built once) --------------------------------
  const FLOOR_Y = 150;            // fighters' feet
  const OPEN = { x0: 92, x1: 228, y0: 48, y1: 118 }; // the open veranda doors

  function buildDojo() {
    const W = CFG.width, H = CFG.height;
    const r = new Raster(W, H);
    const R = rng(1801);
    const c = {
      navy: hex('#171923'), ink: hex('#0D0E14'),
      w0: hex('#1A110D'), w1: hex('#2B1D15'), w2: hex('#46301F'), w3: hex('#6A4A2E'), w4: hex('#8C6843'),
      paper0: hex('#A8885A'), paper1: hex('#D9BE86'), paper2: hex('#F0DDAE'),
      plaster: hex('#2A2220'),
      gold: hex('#F5C56B'), red: hex('#D94B45'), off: hex('#F5F1E8'), grey: hex('#858B9B'),
      sun: hex('#FFE9AE'),
      f0: hex('#2E1E14'), f1: hex('#5A3C26'), f2: hex('#71502F'), f3: hex('#A07A4C'),
    };

    // Ceiling ------------------------------------------------------------
    r.vstops(0, W, [[0, c.ink], [30, c.w1]], 4);
    for (let x = 6; x < W; x += 26) { r.rect(x, 0, 3, 22, c.w0); r.rect(x + 3, 0, 1, 22, c.w2); }
    r.rect(0, 22, W, 8, c.w2); r.rect(0, 22, W, 1, c.w3); r.rect(0, 29, W, 1, c.w0);
    for (let x = 9; x < W; x += 26) r.rect(x - 2, 24, 5, 4, c.w1); // rafter ends

    // Walls (left wooden wall, right shoji) -------------------------------
    r.vstops(0, W, [[30, c.w1], [118, c.w0]], 3);
    // far plaster edges
    r.vstops(0, 20, [[30, c.plaster], [118, c.w0]], 4);
    r.vstops(300, 20, [[30, c.plaster], [118, c.w0]], 4);
    // left wooden wall boards
    for (let x = 26; x < 86; x++) for (let y = 36; y < 118; y++) {
      const board = ((x - 26) % 7 === 0) ? c.w1 : (((x - 26) / 7 | 0) % 2 ? c.w2 : mix(c.w2, c.w3, 0.25));
      r.set(x, y, board);
    }
    // right shoji: warm backlit paper with a kumiko lattice
    for (let y = 36; y < 104; y++) for (let x = 234; x < 294; x++) {
      const t = 1 - Math.abs((x - 264) / 34) * 0.7 - ((y - 36) / 68) * 0.35;
      r.set(x, y, mix(c.paper0, c.paper2, dq(x, y, t, 4)));
    }
    for (let x = 234; x < 294; x += 10) r.rect(x, 36, 1, 68, c.w1);
    for (let y = 36; y < 104; y += 9) r.rect(234, y, 60, 1, c.w1);
    r.rect(234, 103, 60, 15, c.w2);
    for (let x = 236; x < 294; x += 9) r.rect(x, 105, 1, 12, c.w1);

    // Nafuda-kake (member name board), left wall
    r.rect(30, 48, 34, 44, c.w1);
    r.rect(31, 49, 32, 42, c.w3);
    r.rect(31, 49, 32, 4, c.w0);
    for (let x = 34; x < 62; x += 6) r.set(x, 51, c.gold);
    for (let row = 0; row < 3; row++)
      for (let x = 33; x < 61; x += 4) {
        const y0 = 55 + row * 12;
        r.rect(x, y0, 3, 10, c.w4);
        for (let k = 0; k < 4; k++) if (R() > 0.3) r.set(x + 1, y0 + 2 + k * 2, c.w0);
      }
    // Hanging scroll with an enso circle
    r.rect(73, 37, 1, 5, c.w0);
    r.rect(68, 41, 12, 1, c.w0);
    r.rect(68, 42, 12, 50, hex('#3A4060'));
    r.rect(70, 45, 8, 43, hex('#EAE3D2'));
    for (let a = 0; a < Math.PI * 1.8; a += 0.05) {
      const px = Math.round(74 + Math.cos(a + 2.2) * 3.2), py = Math.round(55 + Math.sin(a + 2.2) * 3.2);
      r.set(px, py, c.ink);
      if (a > 0.6 && a < 2.2) r.set(px + 1, py, c.ink);
    }
    for (let k = 0; k < 5; k++) { r.set(73, 64 + k * 4, c.ink); r.set(74, 65 + k * 4, c.ink); r.set(75, 64 + k * 4, k % 2 ? c.ink : hex('#EAE3D2')); }
    r.rect(75, 84, 2, 2, c.red);
    r.rect(67, 92, 14, 2, c.w0);

    // Sunset through the open doors ---------------------------------------
    const ox0 = OPEN.x0, ow = OPEN.x1 - OPEN.x0;
    r.vstops(ox0, ow, [
      [OPEN.y0, hex('#1B1E36')], [66, hex('#3B3156')], [84, hex('#8A4A5A')],
      [96, hex('#D9784F')], [106, hex('#F5C56B')],
    ], 4);
    for (let i = 0; i < 22; i++) { // stars in the dark upper sky
      const sx = ox0 + 2 + Math.floor(R() * (ow - 4)), sy = OPEN.y0 + 1 + Math.floor(R() * 16);
      r.set(sx, sy, R() > 0.5 ? c.off : c.grey);
    }
    // sun + halo, setting behind the torii
    const sunX = 160, sunY = 98;
    r.tint(sunX - 34, sunY - 34, 68, 46, c.gold, (x, y) => {
      const d = Math.hypot(x - sunX, (y - sunY) * 1.2);
      return d > 10 ? clamp(0.55 - (d - 10) / 40, 0, 1) : 0;
    }, 4);
    r.disc(sunX, sunY, 9.5, c.sun);
    // cloud streaks
    const cloud = (x, y, w, col) => { r.rect(x, y, w, 1, col); r.rect(x + 3, y + 1, w - 7, 1, col); };
    cloud(98, 74, 34, hex('#5A3F5E')); cloud(176, 70, 40, hex('#5A3F5E'));
    cloud(120, 88, 26, hex('#C8645A')); cloud(182, 91, 30, hex('#C8645A'));
    cloud(140, 95, 14, hex('#E89A5E'));
    // birds
    [[112, 66], [118, 63], [205, 79]].forEach(([bx, by]) => { r.set(bx - 1, by, c.ink); r.set(bx + 1, by, c.ink); r.set(bx, by + 1, c.ink); });
    // far + near mountain ridges
    for (let x = ox0; x < OPEN.x1; x++) {
      const yf = Math.round(99 + 3 * Math.sin(x * 0.045) + 2 * Math.sin(x * 0.13 + 1));
      for (let y = yf; y < 106; y++) r.set(x, y, mix(hex('#7A4660'), hex('#5A3552'), dq(x, y, (y - yf) / 6, 3)));
      const yn = Math.round(103 + 2 * Math.sin(x * 0.07 + 2) + 1.5 * Math.sin(x * 0.21));
      for (let y = yn; y < 106; y++) r.set(x, y, hex('#3A2440'));
    }
    // torii silhouette framing the sun, right between the two fighters
    const tor = hex('#22141F');
    r.rect(149, 86, 2, 20, tor); r.rect(169, 86, 2, 20, tor);
    r.rect(144, 82, 32, 2, tor); r.set(143, 81, tor); r.set(176, 81, tor); r.rect(144, 81, 2, 1, tor); r.rect(174, 81, 2, 1, tor);
    r.rect(146, 88, 28, 1, tor); r.rect(159, 84, 2, 4, tor);
    // garden + pond reflecting the sun
    r.rect(ox0, 106, ow, 6, hex('#2A1C2C'));
    for (let x = 130; x < 190; x++) for (let y = 107; y < 111; y++) {
      const e = ((x - 160) / 30) ** 2 + ((y - 109) / 2.2) ** 2;
      if (e <= 1) r.set(x, y, hex('#5A3552'));
    }
    [[107, 150, 20], [108, 154, 12], [109, 152, 16], [110, 157, 6]].forEach(([y, x, w]) => r.rect(x, y, w, 1, y % 2 ? c.sun : c.gold));
    // pine trees at the edges of the view
    const pine = hex('#140E16');
    const blob = (cx, cy, w, h) => { for (let y = 0; y < h; y++) { const hw = Math.round((w / 2) * Math.sqrt(1 - ((y - h / 2) / (h / 2)) ** 2)); r.rect(cx - hw, cy + y, hw * 2, 1, pine); } };
    r.rect(221, 70, 2, 36, pine); blob(218, 66, 20, 7); blob(224, 76, 16, 6); blob(214, 84, 18, 6); blob(222, 92, 14, 5);
    r.rect(98, 76, 2, 30, pine); blob(100, 72, 16, 6); blob(96, 82, 14, 5); blob(103, 90, 12, 5);
    // engawa (veranda) planks + threshold
    r.rect(ox0, 112, ow, 6, c.w3);
    for (let x = ox0; x < OPEN.x1; x += 11) r.rect(x, 112, 1, 6, c.w2);
    r.rect(ox0, 112, ow, 1, c.w4);
    r.rect(0, 117, W, 1, c.w0);

    // Ranma (carved transom) + name plaque over the doors
    r.rect(ox0, 36, ow, 12, c.w1);
    for (let x = ox0 + 2; x < OPEN.x1 - 2; x += 6)
      for (let k = 0; k < 3; k++) r.set(x + k, 41 + Math.round(Math.sin((x + k) * 0.5) * 2), hex('#6E4A5A'));
    r.rect(130, 37, 60, 10, c.gold); r.rect(131, 38, 58, 8, c.w0);
    r.rect(ox0, 47, ow, 1, c.w0);

    // Lintel + pillars
    r.rect(0, 30, W, 6, c.w2); r.rect(0, 30, W, 1, c.w3); r.rect(0, 35, W, 1, c.w0);
    [20, 86, 228, 294].forEach((x) => {
      r.rect(x, 30, 6, 88, c.w2); r.rect(x, 30, 1, 88, c.w3); r.rect(x + 5, 30, 1, 88, c.w1);
      r.rect(x - 1, 114, 8, 4, c.w1);
    });

    // Shinai rack in front of the shoji
    for (let k = 0; k < 7; k++) {
      const x = 241 + k * 7;
      r.rect(x, 58, 1, 46, hex('#D8B874'));
      r.rect(x, 58, 1, 2, c.off);
      r.set(x, 70, hex('#7A3E24'));
      r.rect(x, 104, 1, 12, hex('#EFE6D2'));
      r.rect(x - 1, 103, 3, 1, c.ink);
    }
    r.rect(238, 66, 54, 2, c.w0); r.rect(238, 101, 54, 2, c.w0);

    // Floor ------------------------------------------------------------------
    const rows = [118, 120, 123, 127, 132, 138, 145, 153, 162, 171, 180];
    for (let i = 0; i < rows.length - 1; i++) {
      const y0 = rows[i], y1 = rows[i + 1], h = y1 - y0;
      const base = i % 2 ? c.f1 : mix(c.f1, c.f2, 0.45);
      const seam = h * 11, off = Math.floor(R() * seam);
      for (let y = y0; y < y1; y++) for (let x = 0; x < W; x++) {
        // light: sunset pouring through the doors + two lantern pools
        const spread = (y - 118) * 0.55;
        const inShaft = x > OPEN.x0 - spread && x < OPEN.x1 + spread ? 1 : 0;
        const shaft = inShaft * (0.55 - Math.abs(x - 160) / (180 + spread * 2));
        const pool = (lx) => Math.max(0, 0.35 - Math.hypot((x - lx) / 2.5, (y - 132) * 1.5) / 40);
        const L = clamp(0.18 + shaft + pool(104) + pool(216) - (y - 118) * 0.004, 0, 1);
        let col = mix(mix(base, c.f0, 0.55), c.f3, dq(x, y, L, 5));
        if (y === y1 - 1) col = mix(col, c.f0, 0.6);
        if ((x + off) % seam === 0) col = c.f0;
        if (R() < 0.04) col = mix(col, c.f0, 0.35);
        r.set(x, y, col);
      }
    }
    // warm sunset sheen in the light shaft
    r.tint(0, 118, W, 62, c.gold, (x, y) => {
      const spread = (y - 118) * 0.55;
      if (x < OPEN.x0 - spread || x > OPEN.x1 + spread) return 0;
      return 0.16 - Math.abs(x - 160) / 900;
    }, 4);
    // shiai-jo markings: start lines + centre X (white tape)
    const tape = hex('#E8E0CC');
    r.rect(131, 153, 7, 1, tape); r.rect(182, 153, 7, 1, tape);
    [[-1, -1], [0, 0], [1, 1], [-1, 1], [1, -1]].forEach(([dx, dy]) => r.set(160 + dx, 155 + dy, tape));

    // Vignette
    r.tint(0, 0, W, H, c.ink, (x, y) => {
      const d = Math.hypot((x - W / 2) / (W / 2), (y - H / 2) / (H / 2));
      return (d - 0.8) * 1.2;
    }, 4);

    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    g.putImageData(r.img, 0, 0);
    IPPON.Font.draw(g, CFG.club.plaque, 160, 39, { color: PAL.gold, align: 'center' });
    return cv;
  }

  // ---- Lanterns (animated flicker) ---------------------------------------
  function drawLantern(ctx, x, t, seed) {
    const flick = 0.5 + 0.5 * Math.sin(t / 130 + seed) * Math.sin(t / 47 + seed * 3);
    // glow rings (stepped, not smooth, to stay pixel-y)
    const glow = [[22, 0.05], [15, 0.07], [10, 0.09]];
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glow.forEach(([rad, a]) => {
      ctx.fillStyle = `rgba(245,150,80,${a + flick * 0.03})`;
      ctx.beginPath(); ctx.arc(x + 0.5, 42, rad, 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();
    ctx.fillStyle = PAL.ink; ctx.fillRect(x, 30, 1, 4);
    ctx.fillRect(x - 3, 34, 7, 2);
    const body = [[-4, 36, 9], [-5, 37, 11], [-6, 38, 13], [-6, 39, 13], [-6, 40, 13], [-6, 41, 13], [-6, 42, 13], [-6, 43, 13], [-6, 44, 13], [-5, 45, 11], [-4, 46, 9]];
    body.forEach(([dx, y, w], i) => {
      ctx.fillStyle = i % 2 ? '#C9473F' : (flick > 0.55 ? '#F5A35A' : '#EE9150');
      ctx.fillRect(x + dx, y, w, 1);
    });
    ctx.fillStyle = '#FFD98A';
    ctx.fillRect(x - 1, 39, 3, 5);
    ctx.fillStyle = PAL.ink;
    ctx.fillRect(x - 3, 47, 7, 2);
    ctx.fillRect(x, 49, 1, 2);
  }

  // ---- Kendoka -------------------------------------------------------------
  // Men (helmet) pixel map, facing right. Column 7 = body centre.
  const MEN = [
    '.....kkkkk....',
    '...kkfffffkk..',
    '..kfFFFFFFfbk.',
    '.kffffffffbGGk',
    '.kFFFFFFFFbgGk',
    'kwffffffffbGGk',
    'kwFFFFFFFFbggk',
    'kwffffffffbGGk',
    'kfFFFFFFFFbgGk',
    'kffffffffbbGGk',
    'kFFFFFFFFbTggk',
    'kfffffffkbTTGk',
    'kFFFFFkk.kTTk.',
    'kffffk....kk..',
    'kFFFk.........',
    '.kkk..........',
  ];

  const BASE_PAL = {
    k: '#0D0E14', hakama: '#2B3566', hakamaDark: '#1C2349', hakamaLight: '#41508F',
    gi: '#2F3A6E', giDark: '#1F2750', sleeve: '#36438A', tare: '#1F2647', tareStitch: '#323B69',
    belt: '#141A33', futon: '#262B45', futonStitch: '#373E63', grille: '#D3D7E0', grilleDark: '#3E4356',
    leather: '#6A3E28', tsuki: '#2A2F4F', himo: '#F5F1E8', skin: '#D99A6C', skinDark: '#A8693F',
    kote: '#1B1F38', koteFist: '#2D3458', kotePalm: '#B07448', mune: '#2A2233', muneStitch: '#C9A45E',
    do: '#17181F', doShine: '#454A60', ribbon: '#F5F1E8', zekken: '#F5F1E8',
    tsuka: '#EFE6D2', take: '#E2C47F', takeDark: '#B8954F', nakayui: '#7A3E24', saki: '#F5F1E8',
  };
  const FIGHTER_PAL = {
    player: Object.assign({}, BASE_PAL),
    opp: Object.assign({}, BASE_PAL, { do: '#8E2B27', doShine: '#E0605A', ribbon: '#D94B45' }),
  };
  const FLASH_PAL = {};
  Object.keys(BASE_PAL).forEach((k) => { FLASH_PAL[k] = '#F5F1E8'; });
  FLASH_PAL.k = '#F5C56B';

  // Poses (all relative to the fighter's own facing direction)
  //   bx: body forward offset   gx,gy: left-hand grip   th: shinai angle (rad,
  //   0 = straight forward, negative = upward)   legs: 0 stand .. 1 lunge
  const POSES = {
    kamae:    { bx: 0,  by: 0, gx: 8,  gy: -26, th: -0.27, legs: 0 },
    seme:     { bx: 4,  by: 0, gx: 10, gy: -27, th: -0.20, legs: 0.15 },
    tapUp:    { bx: 1,  by: 0, gx: 8,  gy: -27, th: -0.40, legs: 0 },
    dip:      { bx: 2,  by: 0, gx: 9,  gy: -24, th: 0.05,  legs: 0.05 },
    stomp:    { bx: 6,  by: 0, gx: 9,  gy: -28, th: -0.24, legs: 0.45 },
    opening:  { bx: 0,  by: 0, gx: 3,  gy: -45, th: -1.15, legs: 0 },
    furi:     { bx: 5,  by: 0, gx: 2,  gy: -52, th: -2.15, legs: 0.2 },
    strike:   { bx: 46, by: 0, gx: 12, gy: -55, th: 0.12,  legs: 1 },
    zanshin:  { bx: 50, by: 0, gx: 11, gy: -46, th: -0.45, legs: 0.55 },
    blocked:  { bx: 30, by: 0, gx: 12, gy: -52, th: -0.12, legs: 0.85 },
    bounce:   { bx: 22, by: 0, gx: 8,  gy: -40, th: -0.70, legs: 0.4 },
    block:    { bx: -2, by: 0, gx: 7,  gy: -48, th: -1.45, legs: 0 },
    hitBack:  { bx: -4, by: 0, gx: 4,  gy: -40, th: -0.9,  legs: 0 },
    hurt:     { bx: -5, by: 1, gx: 7,  gy: -30, th: -0.1,  legs: 0.1 },
  };

  const EASE = {
    linear: (k) => k,
    out: (k) => 1 - (1 - k) * (1 - k),
    in: (k) => k * k,
    inout: (k) => (k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k)),
  };
  const POSE_KEYS = ['bx', 'by', 'gx', 'gy', 'th', 'legs'];

  class Fighter {
    constructor(x, facing, pal) {
      this.homeX = x; this.facing = facing; this.pal = pal;
      this.phase = facing > 0 ? 0 : 1.7;
      this.reset();
    }
    reset() {
      this.pose = Object.assign({}, POSES.kamae);
      this.queue = [];
      this.flash = 0; this.menFlash = 0; this.shake = 0;
      this.trail = [];
      this.sway = true;
    }
    to(p, dur, ease = 'out') { this.queue.push({ to: typeof p === 'string' ? POSES[p] : p, dur, ease, t: 0 }); return this; }
    wait(dur) { this.queue.push({ to: null, dur, t: 0 }); return this; }
    snap(p) { this.queue = []; this.pose = Object.assign({}, typeof p === 'string' ? POSES[p] : p); return this; }
    get busy() { return this.queue.length > 0; }

    update(dt, now) {
      const before = this.tipWorld();
      while (dt > 0 && this.queue.length) {
        const q = this.queue[0];
        if (!q.from) q.from = Object.assign({}, this.pose);
        const step = Math.min(dt, q.dur - q.t);
        q.t += step; dt -= step;
        if (q.to) {
          const k = EASE[q.ease](q.dur ? q.t / q.dur : 1);
          POSE_KEYS.forEach((key) => { this.pose[key] = lerp(q.from[key], q.to[key], k); });
        }
        if (q.t >= q.dur) this.queue.shift();
      }
      const after = this.tipWorld();
      // Record a motion trail when the shinai tip moves fast (swing smear).
      if (Math.hypot(after[0] - before[0], after[1] - before[1]) > 5)
        this.trail.push({ g: this.gripWorld(), t: after, at: now });
      this.trail = this.trail.filter((s) => now - s.at < 90);
      if (this.flash > 0) this.flash -= 1;
      if (this.menFlash > 0) this.menFlash -= 1;
    }

    // world-space helpers ----------------------------------------------------
    ox() { return this.homeX + this.facing * Math.round(this.pose.bx); }
    wx(lx) { return this.facing > 0 ? this.ox() + lx : this.ox() - 1 - lx; }
    drop() { return Math.round(this.pose.legs * 2 + this.pose.by); }
    gripWorld() { return [this.wx(Math.round(this.pose.gx)), FLOOR_Y + Math.round(this.pose.gy) + this.drop()]; }
    tipWorld(len = 37) {
      const p = this.pose, gx = p.gx + Math.cos(p.th) * len, gy = p.gy + Math.sin(p.th) * len;
      return [this.wx(Math.round(gx)), FLOOR_Y + Math.round(gy) + this.drop()];
    }
    headWorld() { return [this.wx(1), FLOOR_Y - 49 + this.drop()]; }

    draw(ctx, t) {
      const pal = this.flash > 0 ? FLASH_PAL : this.pal;
      const f = this.facing, ox = this.ox(), oy = FLOOR_Y;
      const p = this.pose;
      const drop = this.drop();
      const sway = this.sway && !this.busy;
      const breath = sway ? Math.round(Math.sin(t / 650 + this.phase) * 0.7) : 0;
      const th = p.th + (sway ? Math.sin(t / 900 + this.phase * 2) * 0.035 : 0);

      const R = (lx, ly, w, h, col) => {
        ctx.fillStyle = col;
        ctx.fillRect(f > 0 ? ox + lx : ox - lx - w, oy + ly, w, h);
      };
      const P = (lx, ly, col) => R(lx, ly, 1, 1, col);
      const line = (x0, y0, x1, y1, fn) => {
        x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
        const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
        let err = dx + dy, n = 0; const total = Math.max(dx, -dy) || 1;
        for (;;) {
          fn(x0, y0, n / total); n++;
          if (x0 === x1 && y0 === y1) break;
          const e2 = 2 * err;
          if (e2 >= dy) { err += dy; x0 += sx; }
          if (e2 <= dx) { err += dx; y0 += sy; }
        }
      };

      const waistY = -24 + drop;
      const neckY = waistY - 18 + breath;

      // mejirushi ribbon (behind)
      R(-9, waistY - 14, 3, 1, pal.ribbon);
      R(-10, waistY - 13, 1, 7, pal.ribbon);
      R(-8, waistY - 13, 1, 5, pal.ribbon);

      // hakama: two trapezoid legs (they merge when standing)
      const L = p.legs;
      const frontFx = lerp(5, 17, L), backFx = lerp(-5, -15, L);
      const leg = (t0, t1, b0, b1, light) => {
        const top = waistY, hem = -2;
        for (let y = top; y < hem; y++) {
          const k = (y - top) / (hem - top);
          const x0 = Math.round(lerp(t0, b0, k)), x1 = Math.round(lerp(t1, b1, k));
          R(x0 - 1, y, x1 - x0 + 2, 1, pal.k);
          R(x0, y, x1 - x0, 1, pal.hakama);
          const w = x1 - x0;
          P(x0 + Math.round(w * 0.3), y, pal.hakamaDark);
          P(x0 + Math.round(w * 0.65), y, pal.hakamaDark);
          if (light) P(x1 - 1, y, pal.hakamaLight);
        }
        R(Math.round(b0) - 1, hem, Math.round(b1 - b0) + 2, 1, pal.k);
      };
      // feet
      R(Math.round(backFx) - 3, -2, 6, 2, pal.skin); R(Math.round(backFx) - 3, -1, 6, 1, pal.skinDark);
      leg(-6, 3, backFx - 7, backFx + 5, false);
      R(Math.round(frontFx) - 2, -2, 8, 2, pal.skin); R(Math.round(frontFx) - 2, -1, 8, 1, pal.skinDark);
      leg(-3, 7, frontFx - 5, frontFx + 7, true);
      R(-8, waistY - 1, 3, 5, pal.hakamaLight); // koshi-ita

      // torso (keikogi)
      R(-7, neckY - 1, 13, waistY - neckY + 1, pal.k);
      R(-6, neckY, 11, waistY - neckY - 3, pal.gi);
      R(-6, neckY, 2, waistY - neckY - 3, pal.giDark);

      // tare (waist armour)
      R(-7, waistY - 4, 16, 11, pal.k);
      R(-6, waistY - 4, 14, 1, pal.belt);
      R(-6, waistY - 3, 14, 9, pal.tare);
      R(-6, waistY - 1, 14, 1, pal.tareStitch);
      R(-6, waistY + 2, 14, 1, pal.tareStitch);
      R(1, waistY - 2, 1, 8, pal.k);
      R(7, waistY - 3, 1, 7, pal.zekken);

      // do (breastplate): mune on top, lacquered do-dai below
      R(1, neckY + 1, 8, waistY - neckY - 3, pal.k);
      R(2, neckY + 1, 6, 6, pal.mune);
      for (let y = neckY + 2; y < neckY + 7; y += 2) { P(3, y, pal.muneStitch); P(5, y, pal.muneStitch); }
      for (let y = neckY + 7; y < waistY - 2; y++) {
        const mid = y > neckY + 8 && y < waistY - 4;
        R(2, y, mid ? 7 : 6, 1, pal.do);
        P(6, y, pal.doShine);
      }

      // shinai + arms
      const sx = 0, sy = neckY + 3; // shoulder
      const gx = p.gx, gy = p.gy + drop;
      const dx = Math.cos(th), dy = Math.sin(th);
      const rx = gx + dx * 7, ry = gy + dy * 7; // right hand, near the tsuba
      const shinaiBehind = Math.cos(th) < -0.2;
      const drawShinai = () => {
        const bx = gx - dx * 3, by = gy - dy * 3, tx = gx + dx * 37, ty = gy + dy * 37;
        line(bx, by, tx, ty, (x, y) => P(x, y + 1, pal.k)); // dark underside for contrast
        line(bx, by, tx, ty, (x, y, k) => {
          const s = k * 40;
          let col = pal.take;
          if (s < 10) col = pal.tsuka;
          else if (s > 38) col = pal.saki;
          else if (Math.abs(s - 29) < 0.8) col = pal.nakayui;
          else if (((x + y) & 3) === 0) col = pal.takeDark;
          P(x, y, col);
        });
        // tsuba (guard), perpendicular
        const tsx = gx + dx * 7.5, tsy = gy + dy * 7.5;
        for (let k = -1.5; k <= 1.5; k += 0.5) P(Math.round(tsx - dy * k), Math.round(tsy + dx * k), pal.k);
      };
      const arm = (hx, hy, far) => {
        const L1 = 9, L2 = 10;
        const d = Math.max(0.001, Math.hypot(hx - sx, hy - sy));
        let ex, ey;
        if (d >= L1 + L2 - 0.01) { ex = sx + (hx - sx) * L1 / d; ey = sy + (hy - sy) * L1 / d; }
        else {
          const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
          const mx = sx + (hx - sx) * a / d, my = sy + (hy - sy) * a / d;
          const px = -(hy - sy) / d, py = (hx - sx) / d;
          const s1 = 0.4 * (mx + px * h) + (my + py * h), s2 = 0.4 * (mx - px * h) + (my - py * h);
          const sgn = s1 >= s2 ? 1 : -1;
          ex = mx + px * h * sgn; ey = my + py * h * sgn;
        }
        const sleeve = far ? pal.giDark : pal.sleeve;
        const stamp = (x, y, k, col, isOutline) => (isOutline ? R(x - 1, y - 1, 4, 4, pal.k) : R(x, y, 2, 2, col));
        [true, false].forEach((o) => {
          line(sx, sy, ex, ey, (x, y) => stamp(x, y, 0, sleeve, o));
          line(ex, ey, hx, hy, (x, y, k) => stamp(x, y, k, k > 0.55 ? pal.kote : sleeve, o));
        });
        R(Math.round(hx) - 1, Math.round(hy) - 1, 3, 3, pal.koteFist);
        P(Math.round(hx), Math.round(hy) + 1, pal.kotePalm);
      };

      if (shinaiBehind) drawShinai();

      // men (helmet)
      const flashMen = this.menFlash > 0;
      for (let r = 0; r < MEN.length; r++) {
        const row = MEN[r];
        for (let cI = 0; cI < row.length; cI++) {
          const ch = row[cI];
          if (ch === '.') continue;
          let col;
          switch (ch) {
            case 'k': col = pal.k; break;
            case 'f': col = pal.futon; break;
            case 'F': col = pal.futonStitch; break;
            case 'G': col = pal.grille; break;
            case 'g': col = pal.grilleDark; break;
            case 'b': col = pal.leather; break;
            case 'T': col = pal.tsuki; break;
            case 'w': col = pal.himo; break;
            default: col = pal.k;
          }
          if (flashMen && ch !== 'k') col = PAL.off;
          P(cI - 7, neckY - 12 + r, col);
        }
      }
      // men himo (ties) trailing behind
      R(-8, neckY - 6, 1, 7, pal.himo);
      R(-9, neckY - 5, 1, 9, pal.himo);

      arm(rx, ry, true);
      if (!shinaiBehind) drawShinai();
      arm(gx, gy, false);

    }

    drawTrail(ctx) {
      if (!this.trail.length) return;
      ctx.save();
      this.trail.forEach((s, i) => {
        ctx.globalAlpha = 0.18 + 0.3 * (i / this.trail.length);
        ctx.strokeStyle = PAL.off;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(s.g[0] + 0.5, s.g[1] + 0.5); ctx.lineTo(s.t[0] + 0.5, s.t[1] + 0.5); ctx.stroke();
      });
      ctx.restore();
    }
  }

  // ---- Medals, flags, icons ---------------------------------------------------
  const MEDAL_COL = {
    gold: [PAL.gold, PAL.goldDark], silver: [PAL.silver, PAL.silverDark], bronze: [PAL.bronze, PAL.bronzeDark],
  };
  function drawMedal(ctx, cx, cy, type, big) {
    if (!type) return;
    const [c1, c2] = MEDAL_COL[type];
    const r = big ? 9 : 5;
    // ribbon
    ctx.fillStyle = PAL.red;
    const rl = big ? 6 : 4;
    for (let i = 0; i < rl; i++) { ctx.fillRect(cx - r + 2 + i, cy - r - rl + i, 3, 1); ctx.fillRect(cx + r - 4 - i, cy - r - rl + i, 3, 1); }
    // disc
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
      const d = x * x + y * y;
      if (d > r * r + r) continue;
      ctx.fillStyle = d > (r - 1.5) * (r - 1.5) ? c2 : (x + y < -2 ? PAL.off : c1);
      ctx.fillRect(cx + x, cy + y, 1, 1);
    }
    ctx.fillStyle = c1;
    ctx.fillRect(cx - r + 2, cy - 1, 1, 1);
    IPPON.Font.draw(ctx, '*', cx - 2, cy - 3, { color: c2 });
  }

  // Referee flag: up (raised for a point) or down (crossed = no point).
  function drawFlag(ctx, x, y, color, up) {
    ctx.fillStyle = '#C8B89A';
    if (up) {
      ctx.fillRect(x, y, 1, 12);
      ctx.fillStyle = PAL.ink; ctx.fillRect(x + 1, y - 1, 9, 7);
      ctx.fillStyle = color; ctx.fillRect(x + 1, y, 8, 5);
    } else {
      for (let i = 0; i < 9; i++) { ctx.fillRect(x - 4 + i, y + 3 + i, 1, 1); ctx.fillRect(x + 4 - i, y + 3 + i, 1, 1); }
      ctx.fillStyle = color === PAL.off ? '#B9B4A8' : color;
      ctx.fillRect(x - 6, y + 9, 4, 3); ctx.fillRect(x + 3, y + 9, 4, 3);
    }
  }

  const ICONS = {
    sound: ['...#....', '..##.#..', '####..#.', '####.#.#', '####.#.#', '####..#.', '..##.#..', '...#....'],
    muted: ['...#....', '..##....', '####.#.#', '####..#.', '####..#.', '####.#.#', '..##....', '...#....'],
    full:  ['###..###', '#......#', '#......#', '........', '........', '#......#', '#......#', '###..###'],
  };
  function drawIcon(ctx, name, x, y, color) {
    ctx.fillStyle = color;
    ICONS[name].forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === '#') ctx.fillRect(x + i, y + j, 1, 1); });
  }

  IPPON.Gfx = {
    PAL, FLOOR_Y, OPEN, POSES, FIGHTER_PAL, Fighter,
    buildDojo, drawLantern, drawMedal, drawFlag, drawIcon, rng, clamp, lerp,
  };
})();
