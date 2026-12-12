'use strict';
/* Fresh Kart v0.0.3 – Mode-7-Prototyp
   Prozedurale Strecke, 6 Kart-Rennen, Items, Boost-Pads, Rampen, Kisten. */
(() => {
const VERSION = '0.6.1';

/* ================= Konfiguration ================= */
let W = 216;                   // interne Renderbreite (Pixel-Look); im Querformat breiter, siehe layout()
let H = 384, HOR = 129;        // Höhe + Horizontzeile, werden in layout() gesetzt
const F = 120;                 // Brennweite
const CAM_H = 110;             // Kamerahöhe
const CAM_BACK = 95;           // Kamera-Abstand hinter dem Kart
let TEX = 2048;                // Streckentextur (Welt = Textur-Pixel), je nach Streckenlänge
let ROAD_W = 120;              // je nach Streckenbreite
let TEXN = 2048, TS = 1;       // Texturgröße (px) und Pixel pro Welteinheit: große Strecken nutzen eine gröbere Textur
const LEN_TEX = [2048, 3072, 6144], WID_W = [120, 150, 185];
const LEN_NAMES = ['Kurz', 'Mittel', 'Lang'], WID_NAMES = ['Schmal', 'Normal', 'Breit'], DIFF_NAMES = ['Leicht', 'Mittel', 'Schwer'];
const STEP = 14;               // Abstand der Spline-Punkte
const LAPS = 3;
const MAX_SPEED = 270;
const GRAV = 620;
const NAMES = ['Du', 'Marius', 'Luis', 'Rosa', 'Boris', 'Waldemar'];
const KART_COLORS = [
  { b: '#1e88e5', c: '#ffffff' },   // Spieler (anpassbar)
  { b: '#e53935', c: '#1e88e5' },   // Marius: rot-blau
  { b: '#66bb6a', c: '#ffffff' },   // Luis: grün-weiß
  { b: '#ec407a', c: '#ffeb3b' },   // Rosa: rosa-gelb
  { b: '#2e7d32', c: '#fb8c00' },   // Boris: grün-orange
  { b: '#8e24aa', c: '#fdd835' },   // Waldemar: lila-gelb
];
const PAL_K = ['#1e88e5', '#e53935', '#43a047', '#fdd835', '#8e24aa', '#fb8c00', '#ec407a', '#00acc1', '#212121', '#ffffff'];
const SKINS = ['#ffd23a', '#f6d0b0', '#e0a878', '#a86f48', '#7ac86a', '#8ab4f0'];
const SKIN_N = ['Gelb', 'Hell', 'Mittel', 'Dunkel', 'Grün', 'Blau'], EYES_N = ['Punkte', 'Groß', 'Fröhlich', 'Zwinkern', 'Wütend'], MOUTH_N = ['Lächeln', 'Grinsen', 'Staunen', 'Zunge', 'Neutral', 'Schief'], ACC_N = ['Keine', 'Brille', 'Sonnenbrille', 'Stirnband', 'Schnurrbart'];
const FACES = [null,
  { skin: 1, eyes: 1, mouth: 1, acc: 0 },   // Marius
  { skin: 2, eyes: 3, mouth: 0, acc: 2 },   // Luis
  { skin: 1, eyes: 2, mouth: 3, acc: 0 },   // Rosa
  { skin: 3, eyes: 4, mouth: 5, acc: 4 },   // Boris
  { skin: 0, eyes: 0, mouth: 2, acc: 1 },   // Waldemar
];
const ITEM_TYPES = ['banana', 'slime', 'green', 'red', 'blue', 'rocket', 'glove', 'cat'];
const WEIGHTS = {            // banana, slime, green, red, blue, rocket, glove, cat
  front: [26, 16, 28, 12, 0, 4, 14, 0],
  mid:   [10, 10, 18, 22, 0, 12, 14, 10],
  back:  [4, 4, 8, 16, 18, 20, 8, 22],
};
const AUTO = /[?&]auto/.test(location.search); // Autopilot zum Zuschauen/Testen

// CPU-Schwierigkeit: Grundtempo, Gummiband (Aufholen/Bremsen), Item-Reaktionszeit
const DIFFS = [
  { skill: [0.60, 0.69], rubK: 0.25, rubMin: 0.95, rubMax: 1.04, itemDelay: [2.5, 5], drift: false },
  { skill: [0.90, 0.98], rubK: 0.40, rubMin: 0.93, rubMax: 1.07, itemDelay: [1, 3], drift: false },
  { skill: [0.97, 1.04], rubK: 0.70, rubMin: 0.97, rubMax: 1.14, itemDelay: [0.5, 1.5], drift: false },
];
const SET_KEY = 'freshkart.settings';
const ACTIONS = ['left', 'right', 'drift', 'item', 'pause'];
const ACT_N = { left: 'Links lenken', right: 'Rechts lenken', drift: 'Drift (halten)', item: 'Item benutzen', pause: 'Pause' };
const DEF_KEYS = { left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], drift: ['Space', 'Shift'], item: ['KeyE', 'Enter'], pause: ['Escape', 'KeyP'] };
const DEF_PAD = { left: ['a0-', 'b14'], right: ['a0+', 'b15'], drift: ['b0', 'b7'], item: ['b2', 'b5'], pause: ['b9', null] };   // Standard-Mapping: A, RT / X, RB / Start
const DEF_KEYS2 = { left: ['ArrowLeft', null], right: ['ArrowRight', null], drift: ['ArrowDown', 'Period'], item: ['ArrowUp', 'Slash'], pause: [null, null] };   // Spieler 2 im Splitscreen
const cloneB = o => JSON.parse(JSON.stringify(o));
const settings = { keys: cloneB(DEF_KEYS), keys2: cloneB(DEF_KEYS2), padSwap: 0, pad: cloneB(DEF_PAD), touch: 0, ts: 1, tl: { p: null, l: null }, name: 'Spieler', diff: 1, len: 1, wid: 1, gfx: 0, fps: 0, kb: 0, kc: 9, face: { skin: 0, eyes: 0, mouth: 0, acc: 0 } };
function loadSettings() {
  try {
    const o = JSON.parse(localStorage.getItem(SET_KEY) || '{}');
    if (typeof o.name === 'string' && o.name.trim()) settings.name = o.name.trim().slice(0, 12);
    for (const k of ['diff', 'len', 'wid', 'gfx']) if ([0, 1, 2].includes(o[k])) settings[k] = o[k];
    if ([0, 1].includes(o.fps)) settings.fps = o.fps;
    for (const k of ['touch', 'ts']) if ([0, 1, 2].includes(o[k])) settings[k] = o[k];
    if ([0, 1].includes(o.padSwap)) settings.padSwap = o.padSwap;
    for (const [grp, re] of [['keys', /^[A-Za-z0-9]{1,20}$/], ['keys2', /^[A-Za-z0-9]{1,20}$/], ['pad', /^(b\d{1,2}|a\d[+-])$/]]) if (o[grp] && typeof o[grp] === 'object') for (const a of ACTIONS) { const v = o[grp][a]; if (Array.isArray(v) && v.length === 2 && v.every(t => t === null || (typeof t === 'string' && re.test(t)))) settings[grp][a] = v; }
    for (const od of ['p', 'l']) { const l = o.tl && o.tl[od]; if (l && ['bL', 'bR', 'bD', 'bI'].every(id => Array.isArray(l[id]) && l[id].length === 2 && l[id].every(n => typeof n === 'number' && n >= 0 && n <= 1))) settings.tl[od] = l; }
    for (const k of ['kb', 'kc']) if (Number.isInteger(o[k]) && o[k] >= 0 && o[k] < PAL_K.length) settings[k] = o[k];
    if (o.face && typeof o.face === 'object') for (const [k, n] of [['skin', SKINS.length], ['eyes', EYES_N.length], ['mouth', MOUTH_N.length], ['acc', ACC_N.length]]) if (Number.isInteger(o.face[k]) && o.face[k] >= 0 && o.face[k] < n) settings.face[k] = o.face[k];
  } catch (_) {}
}
function saveSettings() { try { localStorage.setItem(SET_KEY, JSON.stringify(settings)); } catch (_) {} }

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
const pack = (r, g, b) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
const GRASS1 = [0x3f, 0x9b, 0x3a], GRASS2 = [0x37, 0x91, 0x33];
const OOB1 = pack(...GRASS1), OOB2 = pack(...GRASS2);
const PAL = {
  forest: { g1: `rgb(${GRASS1})`, g2: `rgb(${GRASS2})`, oob: [OOB1, OOB2], shoulder: '#c2a46a', curbA: '#ececec', curbB: '#d62c2c', roadA: '#5b5d6e', roadB: '#545668', mid: '#e6e6f0',
    mShoulder: '#6a5436', mCurbA: '#5b4529', mCurbB: '#52402a', mRoadA: '#7b5c3a', mRoadB: '#765837', rut: '#5a4028', ridge: '#8a6a44', dotA: '#4e3a22', dotB: '#8d6d46' },
  desert: { g1: '#e1c385', g2: '#dbba7b', oob: [pack(0xe1, 0xc3, 0x85), pack(0xdb, 0xba, 0x7b)], shoulder: '#d0a862', curbA: '#efe3c2', curbB: '#c0583a', roadA: '#9a6c48', roadB: '#946642', mid: '#efe3c2',
    mShoulder: '#e6cd92', mCurbA: '#e9d29a', mCurbB: '#e0c68a', mRoadA: '#eed9a0', mRoadB: '#e8d29a', rut: '#d2b57c', ridge: '#f6e7b8', dotA: '#c9a766', dotB: '#f8ecc4' },
  snow: { g1: '#f2f6fc', g2: '#ebf1f8', oob: [pack(0xf2, 0xf6, 0xfc), pack(0xeb, 0xf1, 0xf8)], shoulder: '#cfd9e6', curbA: '#ffffff', curbB: '#d8332f', roadA: '#6c7482', roadB: '#666e7c', mid: '#f0f4fa',
    mShoulder: '#e4ecf6', mCurbA: '#f6f9fd', mCurbB: '#e8eff8', mRoadA: '#f6f9fd', mRoadB: '#eef3fa', rut: '#c4d2e4', ridge: '#ffffff', dotA: '#b4c6dc', dotB: '#ffffff' },
  volcano: { g1: '#2b2730', g2: '#332e38', oob: [pack(0x2b, 0x27, 0x30), pack(0x33, 0x2e, 0x38)], shoulder: '#5a4a4c', curbA: '#ff7a1a', curbB: '#2a2024', roadA: '#4e4a56', roadB: '#48444f', mid: '#f0b030',
    mShoulder: '#6d6670', mCurbA: '#8a838c', mCurbB: '#7c757e', mRoadA: '#8d868f', mRoadB: '#837c86', rut: '#6a636c', ridge: '#a8a1aa', dotA: '#605a63', dotB: '#aaa3ac' },
};
const css = c => `rgb(${c[0]},${c[1]},${c[2]})`;

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const canvas = document.getElementById('c');
let ctx = canvas.getContext('2d', { alpha: false });
const mainCtx = ctx;
let groundImg, g32;

/* ================= Streckengenerierung ================= */
function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  return { x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) };
}

function splineFromControls(ctrl) {
  const K = ctrl.length, dense = [];
  for (let i = 0; i < K; i++) {
    const p0 = ctrl[(i - 1 + K) % K], p1 = ctrl[i], p2 = ctrl[(i + 1) % K], p3 = ctrl[(i + 2) % K];
    for (let s = 0; s < 40; s++) dense.push(catmull(p0, p1, p2, p3, s / 40));
  }
  return resample(dense);
}

function resample(dense) {
  const len = dense.length, cum = [0];
  for (let i = 1; i <= len; i++) {
    const a = dense[i - 1], b = dense[i % len];
    cum[i] = cum[i - 1] + Math.hypot(b.x - a.x, b.y - a.y);
  }
  const L = cum[len], n = Math.round(L / STEP), pts = [];
  let j = 0;
  for (let s = 0; s < n; s++) {
    const target = (s * L) / n;
    while (cum[j + 1] < target) j++;
    const f = (target - cum[j]) / (cum[j + 1] - cum[j]);
    const a = dense[j], b = dense[(j + 1) % len];
    pts.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f });
  }
  return pts;
}

// glättet Knicks lokal, bis kein Radius mehr unter ~96 liegt
function relax(pts, minR, strong) {
  const minTurn = (2 * STEP) / (minR + 8);
  const spread = strong ? 3 : 0, wSelf = strong ? 0.3 : 0.5, rounds = strong ? 70 : 40;   // 'strong' nur für sehr große Strecken
  for (let round = 0; round < rounds; round++) {
    let any = false;
    for (let pass = 0; pass < 12; pass++) {
      const n = pts.length;
      const ang = pts.map((p, i) => { const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n]; return Math.atan2(b.y - a.y, b.x - a.x); });
      const flag = new Uint8Array(n);
      let cnt = 0;
      for (let i = 0; i < n; i++) if (Math.abs(wrap(ang[(i + 2) % n] - ang[i])) > minTurn) { for (let q = -spread; q <= 2 + spread; q++) flag[(i + q + n) % n] = 1; }
      for (let i = 0; i < n; i++) cnt += flag[i];
      if (!cnt) break;
      any = true;
      pts = pts.map((p, i) => {
        if (!flag[i]) return p;
        const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
        const wn = (1 - wSelf) / 2;
        return { x: wSelf * p.x + wn * (a.x + b.x), y: wSelf * p.y + wn * (a.y + b.y) };
      });
    }
    pts = resample(pts);
    if (!any) break;
  }
  return pts;
}

function validate(pts, minR) {
  const n = pts.length;
  // Bounding Box
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  if (x1 - x0 > TEX - 380 || y1 - y0 > TEX - 380) return false;
  const ang = pts.map((p, i) => { const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n]; return Math.atan2(b.y - a.y, b.x - a.x); });
  // Schwierigkeit: mehrere enge Kurven, mindestens eine Haarnadel (nur mit Drift schaffbar)
  let groups = 0, inSharp = false, hardest = 1e9, drift = 0;
  for (let i = 0; i < n; i++) {
    const r = (2 * STEP) / Math.max(Math.abs(wrap(ang[(i + 2) % n] - ang[i])), 1e-3);
    if (r < 150) { if (!inSharp) { groups++; inSharp = true; } } else inSharp = false;
    if (r < 117) drift++;
    hardest = Math.min(hardest, r);
  }
  const frac = drift / n;
  if (hardest < minR || hardest > minR + 30 || groups < (TEX > 2048 * 1.2 ? 3 : 4) || frac < (TEX > 2048 * 1.2 ? 0.02 : 0.1) || frac > 0.3) return false;
  // Abstand nicht benachbarter Teilstücke
  for (let i = 0; i < n; i += 3) for (let j = i + 1; j < n; j += 3) {
    const dd = Math.min(j - i, n - (j - i));
    if (dd * STEP < ROAD_W * 3) continue;
    if (Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y) < ROAD_W * 1.7) return false;
  }
  return true;
}

// Große Strecken: wenige, weiche Grundharmonien (lange Geraden/Bögen) + einzelne Buchten/Landzungen als Haarnadeln.
// Kein Zufallsrauschen pro Kontrollpunkt -> keine fransigen Ränder.
function blobControls(rnd, sc) {
  const M = 72, R = 760 * sc, ey = 0.62 + rnd() * 0.25, rot = rnd() * TAU;
  const ph = [rnd() * TAU, rnd() * TAU, rnd() * TAU], am = [0.14 + rnd() * 0.16, 0.06 + rnd() * 0.12, 0.03 + rnd() * 0.07];
  const dents = [], H = Math.round(1 + sc * 1.3);
  for (let h = 0; h < H; h++) dents.push({ a: ((h + 0.15 + rnd() * 0.7) / H) * TAU, w: 0.09 + rnd() * 0.1, d: (rnd() < 0.65 ? -1 : 0.6) * (0.26 + rnd() * 0.26) });
  const out = [], c = Math.cos(rot), s = Math.sin(rot);
  for (let i = 0; i < M; i++) {
    const a = (i / M) * TAU;
    let r = 1;
    for (let k = 0; k < 3; k++) r += am[k] * Math.cos((k + 2) * a + ph[k]);
    for (const d of dents) { const da = wrap(a - d.a) / d.w; r += d.d * Math.exp(-da * da); }
    r *= R;
    const x = Math.cos(a) * r, y = Math.sin(a) * r * ey;
    out.push({ x: x * c - y * s, y: x * s + y * c });
  }
  return out;
}

function makeTrack(seed, len, wid, world) {
  TEX = LEN_TEX[len]; ROAD_W = WID_W[wid];
  TEXN = Math.min(TEX, 4096); TS = TEXN / TEX;
  const sc = TEX / 2048, minR = Math.max(88, ROAD_W / 2 + 8);
  const amp = 0.66 * Math.min(1, 2 / sc);   // absolute Zacken-Höhe deckeln, sonst werden große Strecken zu zackig
  let pts = null;
  for (let attempt = 0; attempt < 600 && !pts; attempt++) {
    const rnd = mulberry32(seed * 1013 + attempt * 7919);
    let ctrl = [];
    if (sc > 1.2) ctrl = blobControls(rnd, sc);
    else {
      const K = Math.round((13 + Math.floor(rnd() * 6)) * sc), R = 760 * sc;
      for (let i = 0; i < K; i++) {
        const a = ((i + (rnd() - 0.5) * 0.6) / K) * TAU;
        const r = R * (1 - amp + amp * rnd());
        ctrl.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
      }
    }
    const cand = relax(splineFromControls(ctrl), minR, sc > 2);
    if (validate(cand, minR)) pts = cand;
  }
  const pts_ok = !!pts;
  if (!pts) { // Fallback: Ellipse
    const ctrl = [];
    for (let i = 0; i < 12; i++) ctrl.push({ x: Math.cos((i / 12) * TAU) * 740 * sc, y: Math.sin((i / 12) * TAU) * 480 * sc });
    pts = splineFromControls(ctrl);
  }
  // zentrieren
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  const ox = TEX / 2 - (x0 + x1) / 2, oy = TEX / 2 - (y0 + y1) / 2;
  const N = pts.length;
  const px = new Float32Array(N), py = new Float32Array(N), ang = new Float32Array(N), nx = new Float32Array(N), ny = new Float32Array(N);
  pts.forEach((p, i) => { px[i] = p.x + ox; py[i] = p.y + oy; });
  for (let i = 0; i < N; i++) {
    const a = (i - 1 + N) % N, b = (i + 1) % N;
    const tx = px[b] - px[a], ty = py[b] - py[a], l = Math.hypot(tx, ty);
    ang[i] = Math.atan2(ty, tx);
    nx[i] = -ty / l; ny[i] = tx / l;           // rechte Seite (y nach unten)
  }
  // variable Streckenbreite (halbe Breite pro Punkt), glatt und geschlossen
  const rw = mulberry32(seed * 17 + 3), p1 = rw() * TAU, p2 = rw() * TAU, hw = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const u = 0.5 + 0.25 * Math.sin((i * TAU * 3) / N + p1) + 0.25 * Math.sin((i * TAU * 7) / N + p2);
    hw[i] = (ROAD_W / 2) * (0.72 + 0.28 * u);
  }
  const track = { seed, len, wid, N, px, py, ang, nx, ny, hw, fallback: !pts_ok, world, weather: weatherOf(seed, world), wind: hash2(seed, 91) * TAU, windPh: hash2(seed, 92) * 6.28 };
  if (world === 'volcano') { track.pyr = []; for (let q = 0; q < 5; q++) track.pyr.push([hash2(seed, 10 + q) * TAU, 90 + hash2(seed, 30 + q) * 70, 38 + hash2(seed, 40 + q) * 26, 0]); }
  if (world === 'snow') { track.pyr = []; for (let q = 0; q < 5; q++) track.pyr.push([hash2(seed, 10 + q) * TAU, 56 + hash2(seed, 30 + q) * 56, 26 + hash2(seed, 40 + q) * 28, 0]); for (let q = 0; q < 5; q++) track.pyr.push([hash2(seed, 20 + q) * TAU, 44, 20, 1]); }
  if (world === 'desert') { const a0 = hash2(seed, 5) * TAU; track.pyr = [[a0, 78, 50], [a0 + 0.24, 52, 34], [a0 + 0.38, 34, 22], [a0 + 2.6 + hash2(seed, 6) * 1.5, 96, 60]]; }
  track.tg = makeGrid(200);
  for (let i = 0; i < N; i++) track.tg.add(px[i], py[i]);
  placeObjects(track);
  placeMud(track);
  placePonds(track);
  placeHazards(track);
  placeZones(track);
  buildTexture(track);
  placeTrees(track);
  placeDecor(track);
  buildMini(track);
  return track;
}

/* ================= Objekte auf der Strecke ================= */
function placeObjects(t) {
  const { N, px, py, ang, nx, ny, hw } = t;
  const rnd = mulberry32(t.seed * 53 + 11);
  const turn = new Float32Array(N);
  for (let i = 0; i < N; i++) turn[i] = Math.abs(wrap(ang[(i + 2) % N] - ang[i]));
  const straight = (i, w) => { for (let j = -w; j <= w; j++) if (turn[(i + j + N) % N] > 0.13) return false; return true; };
  const banned = i => i >= N - 30 || i < 14;
  const used = [];
  const free = (i, gap) => { for (const u of used) { const d = Math.abs(u - i); if (Math.min(d, N - d) < gap) return false; } return true; };
  const padIdx = [];
  const spot = (target, w, gap, padGap = 0) => {
    for (let o = 0; o < 45; o++) for (const s of (o ? [o, -o] : [0])) {
      const i = (((target + s) % N) + N) % N;
      if (banned(i) || !straight(i, w) || !free(i, gap)) continue;
      if (padGap) { let ok = true; for (const u of padIdx) { const d = Math.abs(u - i); if (Math.min(d, N - d) < padGap) { ok = false; break; } } if (!ok) continue; padIdx.push(i); }
      used.push(i); return i;
    }
    return -1;
  };
  const at = (i, lat) => ({ x: px[i] + nx[i] * lat, y: py[i] + ny[i] * lat });
  t.boxes = []; t.crates = []; t.pads = []; t.ramps = [];
  const crate = (i, lat) => { const p = at(i, lat); t.crates.push({ x: p.x, y: p.y, idx: i, lat, alive: true, t: 0 }); };

  const sc = TEX / 2048, nRows = Math.round(5 * sc), nRamps = Math.round(3 * sc), nPads = Math.round(7 * sc), nCrates = Math.round(4 * sc);
  // Item-Reihen (3 Boxen quer)
  for (let k = 0; k < nRows; k++) {
    const i = spot(Math.round(N * (0.1 + (k * 0.17 * 5) / nRows + rnd() * 0.04)), 2, 8);
    if (i < 0) continue;
    for (const f of [-0.5, 0, 0.5]) { const p = at(i, f * hw[i]); t.boxes.push({ x: p.x, y: p.y, idx: i, alive: true, t: 0 }); }
  }
  // Rampen mit Kistenwand dahinter (drüberspringen oder ausweichen)
  for (let k = 0; k < nRamps; k++) {
    const i = spot(Math.round(N * (0.2 + (k * 0.28 * 3) / nRamps + rnd() * 0.05)), 4, 12);
    if (i < 0) continue;
    const lat = (rnd() - 0.5) * 0.3 * hw[i], p = at(i, lat);
    t.ramps.push({ x: p.x, y: p.y, ang: ang[i], len: t.world === 'desert' ? 84 : 70, wid: t.world === 'desert' ? 84 : 74, idx: i });
    const j = (i + 13) % N;
    if (!banned(j) && straight(j, 2)) { used.push(j); crate(j, lat - 15); crate(j, lat + 15); }
  }
  // Boost-Pads
  for (let k = 0; k < nPads; k++) {
    const type = k % 3 === 2 ? 'blue' : 'yellow', len = type === 'blue' ? 100 : 64;
    const i = spot(Math.round(N * (k / nPads + rnd() * 0.04)), Math.ceil(len / STEP / 2) + 1, 7, 16);
    if (i < 0) continue;
    const p = at(i, (rnd() - 0.5) * 0.7 * hw[i]);
    t.pads.push({ x: p.x, y: p.y, ang: ang[i], len, wid: type === 'blue' ? 66 : 56, type, idx: i });
  }
  // Kisten an einer Seite
  for (let k = 0; k < nCrates; k++) {
    const i = spot(Math.round(N * rnd()), 2, 6);
    if (i < 0) continue;
    const s = rnd() < 0.5 ? -1 : 1;
    crate(i, s * hw[i] * 0.62); crate(i, s * (hw[i] * 0.62 - 29));
  }
}

/* ================= Wald-Welt: Wetter, Raster, Deko, Teiche, Hindernisse, Tiere ================= */
const WX = {
  day: { label: '', sky: ['#3b8fe0', '#bfe8ff'], hill: '#7fb8a4', fog: [191, 232, 255], fogH: 70, tint: null, cloud: 0.85, fogEnd: 0, rain: 0 },
  morning: { label: 'MORGENSONNE', sky: ['#5f78c4', '#ffd0a0'], hill: '#9c93aa', fog: [255, 214, 170], fogH: 90, tint: 'rgb(255,226,190)', cloud: 0.7, fogEnd: 0, rain: 0, sun: 1 },
  fog: { label: 'NEBEL', sky: ['#c3ccd3', '#e4e9ec'], hill: '#c2cfcf', fog: [226, 231, 234], fogH: 150, tint: 'rgb(238,240,242)', cloud: 0.5, fogEnd: 950, rain: 0 },
  rain: { label: 'REGEN', sky: ['#667585', '#a9b5bf'], hill: '#7a948f', fog: [170, 184, 194], fogH: 100, tint: 'rgb(190,202,220)', cloud: 0.75, fogEnd: 1500, rain: 1 },
};
Object.assign(WX, {
  hot: { label: '', sky: ['#4a9be0', '#f4ead0'], dune: ['#e2b878', '#cf9f5c'], pyr: ['#ecd096', '#b98f55'], fog: [244, 226, 180], fogH: 80, tint: null, cloud: 0.3, fogEnd: 0, part: 0, sun: 1, sunY: 46 },
  dawn: { label: 'MORGENROT', sky: ['#6a6fb8', '#ffc890'], dune: ['#cc9a78', '#b8825f'], pyr: ['#e0a880', '#a06a50'], fog: [255, 200, 150], fogH: 90, tint: 'rgb(255,222,190)', cloud: 0.4, fogEnd: 0, part: 0, sun: 1, sunY: 6 },
  dusk: { label: 'ABENDROT', sky: ['#3a2f6a', '#ff8a50'], dune: ['#a8603c', '#8a4a34'], pyr: ['#c87a50', '#7a3e30'], fog: [255, 150, 90], fogH: 100, tint: 'rgb(255,196,156)', cloud: 0.3, fogEnd: 0, part: 0, sun: 1, sunY: 4 },
  storm: { label: 'SANDSTURM', sky: ['#b8946a', '#e0c090'], dune: ['#c9a577', '#b8946a'], pyr: ['#d8bb8e', '#b9996c'], fog: [214, 184, 140], fogH: 170, tint: 'rgb(240,214,170)', cloud: 0, fogEnd: 850, part: 'sand' },
});
WX.night = { label: 'NACHT', sky: ['#05071c', '#2a2f66'], dune: ['#3a3550', '#2c2a44'], pyr: ['#4a4262', '#2e2a48'], fog: [40, 44, 90], fogH: 90, tint: 'rgb(105,120,190)', cloud: 0, fogEnd: 0, part: 0, sun: 1, moon: 1, stars: 1, sunY: 40 };
Object.assign(WX, {
  wclear: { label: '', sky: ['#5fa6e8', '#e6f4ff'], dune: ['#dce8f4', '#c0d2e6'], pyr: ['#d4eaf8', '#9cc0dc'], fog: [226, 238, 250], fogH: 80, tint: null, cloud: 0.5, fogEnd: 0, part: 0, sun: 1, sunY: 34 },
  snow: { label: 'SCHNEEFALL', sky: ['#8c9db0', '#d4dde6'], dune: ['#d0dae4', '#b6c4d4'], pyr: ['#c4d6e4', '#8fa8bf'], fog: [214, 222, 232], fogH: 110, tint: 'rgb(226,232,244)', cloud: 0.8, cloudCol: 'rgba(176,188,202,.9)', fogEnd: 1500, part: 'snow', flk: 1 },
  blizzard: { label: 'SCHNEESTURM', sky: ['#a8b4c0', '#e4eaf0'], dune: ['#d8e0e8', '#c0ccd8'], pyr: ['#d0dce6', '#a8b8c8'], fog: [232, 238, 244], fogH: 170, tint: 'rgb(232,238,248)', cloud: 0, fogEnd: 700, part: 'snow', flk: 2.6 },
  wnight: { label: 'NACHT', sky: ['#040a22', '#1a3560'], dune: ['#2a3b5c', '#1e2b4a'], pyr: ['#3c5478', '#26385a'], fog: [28, 44, 86], fogH: 90, tint: 'rgb(95,115,190)', cloud: 0, fogEnd: 0, part: 'snow', flk: 0.35, sun: 1, moon: 1, stars: 1, aurora: 1, sunY: 44 },
});
Object.assign(WX, {
  vclear: { label: '', sky: ['#3a1418', '#d8642a'], dune: ['#3a2428', '#2a1a20'], pyr: ['#4a3030', '#2e1c1c'], fog: [120, 50, 30], fogH: 100, tint: 'rgb(255,214,190)', cloud: 0.7, cloudCol: 'rgba(60,44,48,.9)', fogEnd: 0, part: 0, sun: 1, sunY: 20, glow: 1 },
  vash: { label: 'ASCHEREGEN', sky: ['#2a2428', '#7a6a68'], dune: ['#3a3236', '#2a2428'], pyr: ['#52464a', '#342a2e'], fog: [100, 92, 96], fogH: 130, tint: 'rgb(214,208,214)', cloud: 0.9, cloudCol: 'rgba(80,72,76,.9)', fogEnd: 1500, part: 'snow', flk: 1.3, flkCol: 'rgba(176,170,178,.85)', flkSlow: 1 },
  verupt: { label: 'AUSBRUCH', sky: ['#2a0a0c', '#e0501c'], dune: ['#3a1a1c', '#2a1214'], pyr: ['#4a2a2a', '#301a1a'], fog: [140, 40, 20], fogH: 140, tint: 'rgb(255,170,140)', cloud: 0.9, cloudCol: 'rgba(60,34,36,.9)', fogEnd: 0, part: 'snow', flk: 1, flkCol: 'rgba(255,170,60,.95)', flkUp: 1, glow: 1, sun: 0 },
  vnight: { label: 'NACHT', sky: ['#05030c', '#401020'], dune: ['#241820', '#1a1018'], pyr: ['#3a2430', '#241620'], fog: [50, 16, 20], fogH: 90, tint: 'rgb(150,125,175)', cloud: 0, fogEnd: 0, part: 'snow', flk: 0.5, flkCol: 'rgba(255,150,50,.9)', flkUp: 1, sun: 1, moon: 1, stars: 1, glow: 1, sunY: 44 },
});
for (const k of ['day', 'morning', 'fog']) WX[k].part = 0;
WX.rain.part = 'rain';
function gustAt(t, ph) { const s = Math.sin(t * 0.55 + ph); return s * Math.abs(s); }
function weatherOf(seed, world) {
  const r = hash2(seed, 77);
  if (world === 'volcano') return r < 0.3 ? 'vclear' : r < 0.6 ? 'vash' : r < 0.8 ? 'verupt' : 'vnight';
  if (world === 'snow') return r < 0.3 ? 'wclear' : r < 0.65 ? 'snow' : r < 0.8 ? 'blizzard' : 'wnight';
  if (world === 'desert') return r < 0.45 ? 'hot' : r < 0.6 ? 'dawn' : r < 0.8 ? 'dusk' : (hash2(seed, 78) < 0.4 ? 'night' : 'storm');
  return r < 0.4 ? 'day' : r < 0.6 ? 'morning' : r < 0.75 ? 'fog' : 'rain';
}

function makeGrid(C) {
  const m = new Map();
  return {
    add(x, y) { const k = ((x / C) | 0) * 8192 + ((y / C) | 0); let l = m.get(k); if (!l) m.set(k, l = []); l.push(x, y); },
    near(x, y, r) {
      const cx = (x / C) | 0, cy = (y / C) | 0, rr = Math.ceil(r / C), r2 = r * r;
      for (let a = cx - rr; a <= cx + rr; a++) for (let b = cy - rr; b <= cy + rr; b++) {
        const l = m.get(a * 8192 + b); if (!l) continue;
        for (let q = 0; q < l.length; q += 2) { const dx = x - l[q], dy = y - l[q + 1]; if (dx * dx + dy * dy < r2) return true; }
      }
      return false;
    },
  };
}
const idxGap = (a, b, N) => { const d = Math.abs(a - b); return Math.min(d, N - d); };

// freie Stellen auf Geraden für Hindernisse (eigene Zufallsströme, damit bestehende Strecken-Objekte unverändert bleiben)
function freeSpots(t, rnd, count, w, gap) {
  const { N, ang } = t, taken = [...t.boxes, ...t.crates, ...t.ramps, ...t.pads, ...t.puddles].map(o => o.idx), out = [];
  const turn = i => Math.abs(wrap(ang[(i + 2) % N] - ang[i]));
  for (let k = 0; k < count; k++) for (let tr = 0; tr < 80; tr++) {
    const i = Math.floor(14 + rnd() * (N - 44));
    let ok = true;
    for (let j = -w; j <= w && ok; j++) if (turn((i + j + N) % N) > 0.13) ok = false;
    for (const u of taken) if (ok && idxGap(u, i, N) < gap) ok = false;
    for (const u of out) if (ok && idxGap(u.idx, i, N) < gap) ok = false;
    if (ok) { out.push({ idx: i }); break; }
  }
  return out.map(o => o.idx);
}

function placeHazards(t) {
  const { N, px, py, nx, ny, hw, ang } = t, rnd = mulberry32(t.seed * 131 + 17);
  const at = (i, lat) => ({ x: px[i] + nx[i] * lat, y: py[i] + ny[i] * lat });
  const desert = t.world === 'desert', snow = t.world === 'snow', volc = t.world === 'volcano';
  // Wald: Baumstämme schräg über die Strecke (Karts rutschen zur offenen Seite ab); Wüste: Treibsand-Felder
  t.logs = []; t.sands = [];
  const spots = freeSpots(t, rnd, (1 + Math.round(N / 300)) * (snow || volc ? 2 : 1), desert || snow || volc ? 3 : 2, N < 400 ? 5 : 9);
  let spotNo = 0;
  for (const i of spots) {
    spotNo++;
    const sd = rnd() < 0.5 ? -1 : 1;   // Hindernis hängt an einer Seite, die andere bleibt als Durchfahrt offen
    if (volc && spotNo % 2 === 0) {   // Lavafluss
      const lat = sd * (hw[i] - 24), p = at(i, lat);
      t.sands.push({ x: p.x, y: p.y, idx: i, lat, ang: ang[i], rx: 74, ry: 40 });
    } else if (snow && spotNo % 2 === 0) {   // Eisfläche ohne Grip
      const lat = sd * (hw[i] - 26), p = at(i, lat);
      t.sands.push({ x: p.x, y: p.y, idx: i, lat, ang: ang[i], rx: 78, ry: 42 });
    } else if (desert) {
      const lat = sd * (hw[i] - 28), p = at(i, lat);
      t.sands.push({ x: p.x, y: p.y, idx: i, lat, ang: ang[i], rx: 64, ry: 36 });
    } else {
      const lat = sd * (hw[i] - 30), p = at(i, lat);
      t.logs.push({ x: p.x, y: p.y, idx: i, lat, ang: ang[i] + sd * 0.4, tilt: sd, len: snow || volc ? 44 : 52 });
    }
  }
  // Wipp-Pilze am Streckenrand
  t.bouncers = freeSpots(t, rnd, 1 + Math.round(N / 350), 2, N < 400 ? 6 : 12).map(i => {
    const lat = (rnd() < 0.5 ? -1 : 1) * hw[i] * (0.5 + rnd() * 0.25), p = at(i, lat);
    return { x: p.x, y: p.y, idx: i, lat };
  });
  // Wildtiere: stehen am Rand, laufen los, wenn jemand naht
  t.animals = [];
  const taken = [];
  for (let k = 0; k < 1 + Math.round(N / 280); k++) for (let tr = 0; tr < 60; tr++) {
    const i = Math.floor(14 + rnd() * (N - 44)), s = rnd() < 0.5 ? -1 : 1, hare = rnd() < 0.45;
    if (taken.some(u => idxGap(u, i, N) < 24)) continue;
    taken.push(i);
    const L = hw[i] + 62;
    const kind = desert && hare ? [0, 1, 2][(hash2(i, t.seed + 5) * 3) | 0] : 0;
    t.animals.push({ idx: i, s0: s, s, L, hare, kind, spd: hare ? (desert ? [170, 190, 115][kind] : snow ? 125 : 150) : (desert ? 75 : snow ? 135 : volc ? 70 : 95), span: 2 * L, state: 0, u: 0, wait: 0, x: 0, y: 0, lat: 0 });
    break;
  }
  resetAnimals(t);
  // Zäune außen an engen Kurven (mit leichter Kollision)
  t.posts = [];
  const turn = new Float32Array(N), sgn = new Float32Array(N);
  for (let i = 0; i < N; i++) { const d = wrap(ang[(i + 2) % N] - ang[i]); turn[i] = Math.abs(d); sgn[i] = Math.sign(d); }
  for (let i = 16; i < N - 30; i += 2) {
    if (turn[i] < 0.14) continue;
    const lat = -sgn[i] * (hw[i] + 44), p = at(i, lat);
    if (t.tg.near(p.x, p.y, hw[i] + 22)) continue;   // liegt zu nah an einer anderen Strecke
    t.posts.push({ x: p.x, y: p.y, idx: i });
  }
}
function resetAnimals(t) { for (const a of t.animals) { a.s = a.s0; a.state = 0; a.u = 0; a.wait = 0; placeAnimal(t, a); } }
function placeAnimal(t, a) {
  a.lat = a.s * a.L * (1 - 2 * a.u);
  a.x = t.px[a.idx] + t.nx[a.idx] * a.lat; a.y = t.py[a.idx] + t.ny[a.idx] * a.lat;
}

// Teiche (Lichtungen) neben der Strecke
function placePonds(t) {
  const { N, px, py, nx, ny, hw, ang } = t, rnd = mulberry32(t.seed * 71 + 3);
  t.ponds = [];
  const n = 1 + Math.round(N / 500);
  for (let k = 0; k < n; k++) for (let tr = 0; tr < 40; tr++) {
    const i = Math.floor(rnd() * N), side = rnd() < 0.5 ? -1 : 1, rx = 85 + rnd() * 50, ry = 55 + rnd() * 35;
    const off = hw[i] + 110 + ry + rnd() * 40, x = px[i] + nx[i] * side * off, y = py[i] + ny[i] * side * off;
    if (x < 260 || y < 260 || x > TEX - 260 || y > TEX - 260) continue;
    if (t.tg.near(x, y, ry + ROAD_W / 2 + 60) || t.ponds.some(p => Math.hypot(p.x - x, p.y - y) < 420)) continue;
    t.ponds.push({ x, y, rx, ry, ang: ang[i] });
    break;
  }
}

// Deko (Büsche, Steine, Farn, Stümpfe, Pilze, Schilf) – klein, nur nahe sichtbar
function placeDecor(t) {
  const rnd = mulberry32(t.seed * 41 + 9), N = t.N, out = [];
  const gridD = makeGrid(24);
  const inPond = (x, y, m) => t.ponds.some(p => ((x - p.x) / (p.rx + m)) ** 2 + ((y - p.y) / (p.ry + m)) ** 2 < 1);
  const desert = t.world === 'desert', snow = t.world === 'snow', volc = t.world === 'volcano';
  const kinds = volc ? [0, 0, 1, 1, 2, 3, 4, 5, 5] : snow ? [0, 0, 1, 2, 2, 3, 4, 5, 5] : desert ? [0, 0, 1, 1, 2, 3, 4, 4, 5] : [0, 0, 1, 1, 2, 2, 3, 4];   // Wald: Busch, Stein, Farn, Stumpf, Pilz / Wüste: Stein, Steppenhexe, Kaktus, Schädel, Gras, Säule
  const cap = Math.round(N * (desert ? 0.4 : 0.55));
  for (let tries = 0; tries < cap * 6 && out.length < cap; tries++) {
    const i = Math.floor(rnd() * N), side = rnd() < 0.5 ? -1 : 1, off = t.hw[i] + 48 + rnd() * 300;
    const x = t.px[i] + t.nx[i] * side * off, y = t.py[i] + t.ny[i] * side * off;
    if (x < 40 || y < 40 || x > TEX - 40 || y > TEX - 40) continue;
    if (t.tg.near(x, y, t.hw[i] + 42) || inPond(x, y, 6) || gridD.near(x, y, 18) || t.zgT.near(x, y, 230) || t.zgB.near(x, y, t.hw[i] + 90)) continue;
    gridD.add(x, y);
    out.push({ x, y, v: kinds[Math.floor(rnd() * kinds.length)], sz: 0.8 + rnd() * 0.5 });
  }
  if (!desert && !snow && !volc) for (const p of t.ponds) for (let q = 0; q < 9; q++) {   // Schilf am Teichrand
    const a = rnd() * TAU, ca = Math.cos(p.ang), sa = Math.sin(p.ang), ex = Math.cos(a) * (p.rx + 12), ey = Math.sin(a) * (p.ry + 12);
    out.push({ x: p.x + ex * ca - ey * sa, y: p.y + ex * sa + ey * ca, v: 5, sz: 0.9 + rnd() * 0.5 });
  }
  if ((desert && N > 420) || ((snow || volc) && N > 260)) for (let tr = 0; tr < 60; tr++) {   // Sphinx / Weihnachtsmann als Wahrzeichen
    const i = Math.floor(rnd() * N), side = rnd() < 0.5 ? -1 : 1, off = t.hw[i] + 170 + rnd() * 120;
    const x = t.px[i] + t.nx[i] * side * off, y = t.py[i] + t.ny[i] * side * off;
    if (x < 200 || y < 200 || x > TEX - 200 || y > TEX - 200 || t.tg.near(x, y, t.hw[i] + 140) || inPond(x, y, 60)) continue;
    out.push({ x, y, v: 7, sz: 1 }); break;
  }
  t.decor = out;
}

// Brücken (Fluss/Schlucht/Lava) und Tunnel auf geraden, freien Abschnitten; Geländer/Tunnelwände sind feste Wände (t.posts)
function placeZones(t) {
  const { N, ang, hw, px, py, nx, ny } = t, rnd = mulberry32(t.seed * 67 + 13);
  t.zone = new Uint8Array(N); t.zones = []; t.portals = []; t.zgT = makeGrid(200); t.zgB = makeGrid(120);
  if (N < 250) return;
  const used = [...t.boxes, ...t.crates, ...t.ramps, ...t.pads, ...t.puddles, ...t.logs, ...t.sands, ...t.bouncers, ...t.animals, ...t.posts].map(o => o.idx);
  const turn = i => Math.abs(wrap(ang[(i + 2) % N] - ang[i]));
  const plan = [...(N < 520 ? ['bridge'] : ['bridge', 'bridge']), ...(N < 300 ? [] : N < 700 ? ['tunnel'] : ['tunnel', 'tunnel'])];
  for (const type of plan) {
    let done = false;
    for (const L of type === 'bridge' ? [16, 12] : [26, 20]) {
      for (let tr = 0; tr < 600 && !done; tr++) {
        const a = Math.floor(16 + rnd() * (N - 34 - L)), b = a + L;
        let ok = true;
        for (let i = a - 3; i <= b + 3 && ok; i++) if (turn((i + N) % N) > 0.2) ok = false;
        if (ok) for (const u of used) if (u > a - 3 && u < b + 3) { ok = false; break; }
        if (ok && t.mudSegs.some(m => a < m.b + 8 && b > m.a - 8)) ok = false;
        if (ok && t.zones.some(z => a < z.b + 16 && b > z.a - 16)) ok = false;
        if (!ok) continue;
        t.zones.push({ type, a, b }); done = true;
        for (let i = a; i <= b; i++) { t.zone[i] = type === 'bridge' ? 1 : 2; (type === 'bridge' ? t.zgB : t.zgT).add(px[i], py[i]); }
        for (let i = a; i <= b; i += 2) for (const sd of [-1, 1]) {
          const ex = Math.min(i - a, b - i), lat = sd * (hw[i] + (type === 'bridge' ? 12 : 14) + (ex >= 4 ? 0 : ex >= 2 ? 14 : 30));   // Trichter an Ein-/Ausfahrt
          t.posts.push({ x: px[i] + nx[i] * lat, y: py[i] + ny[i] * lat, idx: i, kind: type === 'bridge' ? 0 : 1 });
        }
        if (type === 'tunnel') for (const i of [a, b]) t.portals.push({ x: px[i], y: py[i], idx: i, w: (2 * (hw[i] - 4)) / 0.65 });
      }
      if (done) break;
    }
  }
}

// Wald-Welt: Schlamm-/Waldweg-Abschnitte (schwammige Traktion) mit vereinzelten Pfützen (wirken wie Schleim)
function placeMud(t) {
  const { N, px, py, nx, ny, hw } = t, rnd = mulberry32(t.seed * 97 + 5);
  t.mud = new Float32Array(N); t.puddles = []; t.mudSegs = [];
  const cnt = 1 + Math.round(N / 350);
  for (let k = 0; k < cnt; k++) for (let tr = 0; tr < 40; tr++) {
    const L = Math.round(N * (0.05 + rnd() * 0.04) * (N > 800 ? 0.7 : 1)), a = Math.floor(14 + rnd() * Math.max(1, N - 44 - L));
    if (a + L > N - 30) continue;
    const gap = N * 0.08;
    if (t.mudSegs.some(s => a < s.b + gap && a + L > s.a - gap)) continue;
    t.mudSegs.push({ a, b: a + L });
    for (let i = a; i <= a + L; i++) t.mud[i] = Math.max(t.mud[i], Math.min(1, (i - a + 1) / 4, (a + L - i + 1) / 4));
    const np = t.world !== 'forest' ? 0 : 1 + (rnd() < (t.weather === 'rain' ? 0.9 : 0.4) ? 1 : 0);
    for (let q = 0; q < np; q++) {
      const i = Math.round(a + L * (0.25 + 0.55 * rnd())), lat = (rnd() - 0.5) * 1.1 * hw[i], r = 26 + rnd() * 10;
      if (t.puddles.some(p => Math.abs(p.idx - i) < 8)) continue;
      if ([...t.pads, ...t.ramps, ...t.crates].some(p => Math.abs(p.idx - i) < 6)) continue;   // nicht unter Pads/Rampen/Kisten
      t.puddles.push({ x: px[i] + nx[i] * lat, y: py[i] + ny[i] * lat, idx: i, lat, r, ang: t.ang[i] });
    }
    break;
  }
}

function buildTexture(t) {
  const c = document.createElement('canvas'); c.width = c.height = TEXN;
  const g = c.getContext('2d');
  g.scale(TS, TS);
  const D = t.world === 'desert', S = t.world === 'snow', V = t.world === 'volcano', P = PAL[t.world];
  g.fillStyle = P.g1; g.fillRect(0, 0, TEX, TEX);
  g.fillStyle = P.g2;
  for (let ty = 0; ty < TEX / 64; ty++) for (let tx = 0; tx < TEX / 64; tx++) if ((tx + ty) & 1) g.fillRect(tx * 64, ty * 64, 64, 64);
  if (D) {   // Wüstenboden: Dünenflächen, Rippel, Kiesel, trockene Büschel
    const rg = mulberry32(t.seed * 7 + 5), A = TEX * TEX;
    for (let n = 0; n < A / 38000; n++) {
      g.fillStyle = rg() < 0.5 ? 'rgba(255,238,185,.22)' : 'rgba(170,115,55,.14)';
      g.beginPath(); g.ellipse(rg() * TEX, rg() * TEX, 50 + rg() * 130, 18 + rg() * 50, rg() * 3, 0, TAU); g.fill();
    }
    g.strokeStyle = 'rgba(150,100,45,.32)'; g.lineWidth = 1.5;
    for (let n = 0; n < A / 5500; n++) { const x = rg() * TEX, y = rg() * TEX, l = 8 + rg() * 14; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y - 3, x + l, y); g.stroke(); }
    const peb = ['#b09870', '#8a7a5a', '#c8b48a'];
    for (let n = 0; n < A / 9000; n++) { g.fillStyle = peb[(rg() * 3) | 0]; g.fillRect(rg() * TEX, rg() * TEX, 2, 2); }
    g.fillStyle = 'rgba(130,115,50,.6)';
    for (let n = 0; n < A / 24000; n++) { const x = rg() * TEX, y = rg() * TEX; g.fillRect(x, y, 1, 3); g.fillRect(x + 2, y + 1, 1, 2); g.fillRect(x - 2, y + 1, 1, 2); }
  } else if (V) {   // Basalt: Aschefelder, Lavaadern
    const rg = mulberry32(t.seed * 7 + 9), A = TEX * TEX;
    for (let n = 0; n < A / 40000; n++) {
      g.fillStyle = rg() < 0.5 ? 'rgba(130,124,136,.2)' : 'rgba(10,6,12,.3)';
      g.beginPath(); g.ellipse(rg() * TEX, rg() * TEX, 40 + rg() * 110, 14 + rg() * 40, rg() * 3, 0, TAU); g.fill();
    }
    for (let n = 0; n < A / 5000; n++) { g.fillStyle = rg() < 0.5 ? '#1e1a22' : '#403a46'; g.fillRect(rg() * TEX, rg() * TEX, 2 + rg() * 3, 2); }
    for (let n = 0; n < A / 55000; n++) {
      let x = rg() * TEX, y = rg() * TEX, a = rg() * 6; const pts = [[x, y]];
      for (let q = 0; q < 7; q++) { a += (rg() - 0.5) * 1.2; x += Math.cos(a) * 14; y += Math.sin(a) * 14; pts.push([x, y]); }
      for (const [lw, col] of [[5, 'rgba(255,90,20,.22)'], [1.8, '#ff7a1a'], [0.8, '#ffd060']]) { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (const q of pts) g.lineTo(q[0], q[1]); g.stroke(); }
    }
  } else if (S) {   // Schneeboden: Wehen, Schatten, Glitzer, Spuren
    const rg = mulberry32(t.seed * 7 + 5), A = TEX * TEX;
    for (let n = 0; n < A / 36000; n++) {
      g.fillStyle = rg() < 0.5 ? 'rgba(255,255,255,.5)' : 'rgba(140,170,210,.17)';
      g.beginPath(); g.ellipse(rg() * TEX, rg() * TEX, 50 + rg() * 120, 16 + rg() * 44, rg() * 3, 0, TAU); g.fill();
    }
    g.strokeStyle = 'rgba(150,175,210,.4)'; g.lineWidth = 1.5;
    for (let n = 0; n < A / 7000; n++) { const x = rg() * TEX, y = rg() * TEX, l = 8 + rg() * 14; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y - 3, x + l, y); g.stroke(); }
    for (let n = 0; n < A / 6000; n++) { g.fillStyle = rg() < 0.5 ? '#ffffff' : '#c6d6ea'; g.fillRect(rg() * TEX, rg() * TEX, 2, 2); }
    g.fillStyle = 'rgba(150,172,205,.6)';
    for (let n = 0; n < A / 30000; n++) { const x = rg() * TEX, y = rg() * TEX, a = rg() * 6; for (let q = 0; q < 5; q++) { g.fillRect(x + Math.cos(a) * q * 6, y + Math.sin(a) * q * 6 + (q & 1) * 2, 2, 2); } }
  } else {   // Bodenvariation: Flecken, Laub, Blumen, Grasbüschel (gleiche Zufallsfolge je Strecke)
    const rg = mulberry32(t.seed * 7 + 5), A = TEX * TEX;
    for (let n = 0; n < A / 42000; n++) {
      g.fillStyle = rg() < 0.5 ? 'rgba(24,92,38,.20)' : 'rgba(110,190,80,.16)';
      g.beginPath(); g.ellipse(rg() * TEX, rg() * TEX, 30 + rg() * 90, 20 + rg() * 60, rg() * 3, 0, TAU); g.fill();
    }
    const litter = ['#b5782f', '#9a5a22', '#c99a3c', '#7a4a1c'];
    for (let n = 0; n < A / 7000; n++) { g.fillStyle = litter[(rg() * 4) | 0]; g.fillRect(rg() * TEX, rg() * TEX, 2 + rg() * 2, 2); }
    g.fillStyle = 'rgba(20,80,30,.55)';
    for (let n = 0; n < A / 9000; n++) { const x = rg() * TEX, y = rg() * TEX; g.fillRect(x, y, 1, 4); g.fillRect(x + 2, y + 1, 1, 3); g.fillRect(x - 2, y + 1, 1, 3); }
    const flo = ['#ffffff', '#ffe14d', '#ff8fb8', '#c9a0ff'];
    for (let n = 0; n < A / 30000; n++) { g.fillStyle = flo[(rg() * 4) | 0]; const x = rg() * TEX, y = rg() * TEX; g.fillRect(x, y, 3, 3); g.fillStyle = '#2a7a2a'; g.fillRect(x + 1, y + 3, 1, 2); }
  }
  if (D) for (const p of t.ponds) {   // Oasen
    g.save(); g.translate(p.x, p.y); g.rotate(p.ang);
    g.fillStyle = '#6aa84a'; g.beginPath(); g.ellipse(0, 0, p.rx + 42, p.ry + 42, 0, 0, TAU); g.fill();
    g.fillStyle = '#4f9040'; g.beginPath(); g.ellipse(0, 0, p.rx + 28, p.ry + 28, 0, 0, TAU); g.fill();
    g.fillStyle = '#c9b27a'; g.beginPath(); g.ellipse(0, 0, p.rx + 9, p.ry + 9, 0, 0, TAU); g.fill();
    g.fillStyle = '#2a8cc4'; g.beginPath(); g.ellipse(0, 0, p.rx, p.ry, 0, 0, TAU); g.fill();
    g.fillStyle = '#4cb4e4'; g.beginPath(); g.ellipse(-p.rx * 0.12, -p.ry * 0.15, p.rx * 0.78, p.ry * 0.7, 0, 0, TAU); g.fill();
    g.fillStyle = '#bfeaff'; g.beginPath(); g.ellipse(-p.rx * 0.3, -p.ry * 0.35, p.rx * 0.3, p.ry * 0.12, 0, 0, TAU); g.fill();
    g.restore();
  }
  if (V) for (const p of t.ponds) {   // Lavaseen
    g.save(); g.translate(p.x, p.y); g.rotate(p.ang);
    const E = (rx, ry, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, TAU); g.fill(); };
    E(p.rx + 14, p.ry + 14, '#1a1418'); E(p.rx + 6, p.ry + 6, '#4a2a22'); E(p.rx, p.ry, '#ff5a14'); E(p.rx * 0.86, p.ry * 0.82, '#ff8a2a'); E(p.rx * 0.5, p.ry * 0.46, '#ffc04a');
    g.fillStyle = '#5a2a1c'; for (const [x, y, w, h] of [[-0.4, -0.2, 0.2, 0.12], [0.3, 0.25, 0.25, 0.14], [0.1, -0.45, 0.15, 0.1]]) { g.beginPath(); g.ellipse(x * p.rx, y * p.ry, w * p.rx, h * p.ry, 0.3, 0, TAU); g.fill(); }
    g.restore();
  }
  if (S) for (const p of t.ponds) {   // zugefrorene Teiche
    g.save(); g.translate(p.x, p.y); g.rotate(p.ang);
    g.fillStyle = '#c8d4e4'; g.beginPath(); g.ellipse(0, 0, p.rx + 18, p.ry + 18, 0, 0, TAU); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(0, 0, p.rx + 8, p.ry + 8, 0, 0, TAU); g.fill();
    g.fillStyle = '#7ec4ee'; g.beginPath(); g.ellipse(0, 0, p.rx, p.ry, 0, 0, TAU); g.fill();
    g.fillStyle = '#a8defa'; g.beginPath(); g.ellipse(-p.rx * 0.12, -p.ry * 0.15, p.rx * 0.78, p.ry * 0.7, 0, 0, TAU); g.fill();
    g.strokeStyle = '#eaf8ff'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-p.rx * 0.6, -p.ry * 0.1); g.lineTo(-p.rx * 0.1, p.ry * 0.2); g.lineTo(p.rx * 0.3, -p.ry * 0.3); g.moveTo(-p.rx * 0.1, p.ry * 0.2); g.lineTo(p.rx * 0.2, p.ry * 0.6); g.stroke();
    g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(-p.rx * 0.3, -p.ry * 0.35, p.rx * 0.3, p.ry * 0.1, 0, 0, TAU); g.fill();
    g.restore();
  }
  for (const p of (D || S || V ? [] : t.ponds)) {   // Teiche
    g.save(); g.translate(p.x, p.y); g.rotate(p.ang);
    g.fillStyle = '#7a6a3a'; g.beginPath(); g.ellipse(0, 0, p.rx + 16, p.ry + 16, 0, 0, TAU); g.fill();
    g.fillStyle = '#c9b27a'; g.beginPath(); g.ellipse(0, 0, p.rx + 9, p.ry + 9, 0, 0, TAU); g.fill();
    g.fillStyle = '#2d6fae'; g.beginPath(); g.ellipse(0, 0, p.rx, p.ry, 0, 0, TAU); g.fill();
    g.fillStyle = '#4a9bd4'; g.beginPath(); g.ellipse(-p.rx * 0.12, -p.ry * 0.15, p.rx * 0.78, p.ry * 0.7, 0, 0, TAU); g.fill();
    g.fillStyle = '#8cc8ee'; g.beginPath(); g.ellipse(-p.rx * 0.3, -p.ry * 0.35, p.rx * 0.3, p.ry * 0.12, 0, 0, TAU); g.fill();
    g.fillStyle = '#3f8f4a'; for (let q = 0; q < 4; q++) { g.beginPath(); g.ellipse(p.rx * (0.2 + q * 0.12), p.ry * (q % 2 ? 0.3 : -0.25), 7, 5, 0, 0, TAU); g.fill(); }
    g.restore();
  }
  const { N, px, py, ang, nx, ny, hw } = t;
  const hw0 = hw[0];
  // Band-Funktion (Quads ohne Lücken), ex = Zusatzbreite zur halben Streckenbreite
  const band = (i, ex, col) => {
    const j = (i + 1) % N, a = hw[i] + ex, b = hw[j] + ex;
    g.fillStyle = col; g.strokeStyle = col; g.lineWidth = 1.2; g.lineJoin = 'miter';
    g.beginPath();
    g.moveTo(px[i] + nx[i] * a, py[i] + ny[i] * a);
    g.lineTo(px[j] + nx[j] * b, py[j] + ny[j] * b);
    g.lineTo(px[j] - nx[j] * b, py[j] - ny[j] * b);
    g.lineTo(px[i] - nx[i] * a, py[i] - ny[i] * a);
    g.closePath(); g.fill(); g.stroke();
  };
  const M = t.mud, mud = i => M[i] > 0.5, Z = t.zone;
  const GAP = { forest: ['#2a6fb0', '#4a98d8', 'rgba(255,255,255,.35)'], desert: ['#4a2c18', '#6e4224', 'rgba(255,220,160,.25)'], snow: ['#7fb8e0', '#b8dcf4', 'rgba(255,255,255,.6)'], volcano: ['#6a2a14', '#ff5a14', 'rgba(255,220,100,.6)'] }[t.world];
  const PLANK = { forest: ['#9a6c3a', '#8a5e30'], desert: ['#d6b57a', '#cba96c'], snow: ['#9a6c3a', '#8a5e30'], volcano: ['#4a4450', '#403a46'] }[t.world];
  const RAILC = { forest: '#5a3e22', desert: '#a88850', snow: '#5a3e22', volcano: '#2a2430' }[t.world];
  for (let i = 0; i < N; i++) {   // Untergrund von Brücken (Wasser/Schlucht/Lava) und Tunneln (dunkles Gestein)
    if (Z[i] === 1) { band(i, 76, GAP[0]); band(i, 62, GAP[1]); }
    else if (Z[i] === 2) band(i, 150, '#25252d');
  }
  g.strokeStyle = GAP[2]; g.lineWidth = 1.5;
  for (let i = 0; i < N; i++) if (Z[i] === 1) for (const sd of [-1, 1]) {
    const lat = sd * (hw[i] + 20 + ((i * 37) % 38)), x = px[i] + nx[i] * lat, y = py[i] + ny[i] * lat;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(ang[i]) * 9, y + Math.sin(ang[i]) * 9); g.stroke();
  }
  for (let i = 0; i < N; i++) if (!Z[i]) band(i, 23, mud(i) ? P.mShoulder : P.shoulder);
  for (let i = 0; i < N; i++) band(i, 9, Z[i] === 1 ? RAILC : Z[i] === 2 ? '#3a3a44' : mud(i) ? (((i >> 1) & 1) ? P.mCurbA : P.mCurbB) : ((i >> 1) & 1) ? P.curbA : P.curbB);
  for (let i = 0; i < N; i++) band(i, 0, Z[i] === 1 ? PLANK[i & 1] : mud(i) ? (((i / 3) | 0) & 1 ? P.mRoadA : P.mRoadB) : ((i / 3) | 0) & 1 ? P.roadA : P.roadB);
  // Schlamm: Fahrspuren, Mittelrücken, Flecken
  const lat = (i, f0, f1, col) => {
    const j = (i + 1) % N, a0 = hw[i] * f0, a1 = hw[i] * f1, b0 = hw[j] * f0, b1 = hw[j] * f1;
    g.fillStyle = col; g.strokeStyle = col; g.lineWidth = 1;
    g.beginPath();
    g.moveTo(px[i] + nx[i] * a0, py[i] + ny[i] * a0); g.lineTo(px[j] + nx[j] * b0, py[j] + ny[j] * b0);
    g.lineTo(px[j] + nx[j] * b1, py[j] + ny[j] * b1); g.lineTo(px[i] + nx[i] * a1, py[i] + ny[i] * a1);
    g.closePath(); g.fill(); g.stroke();
  };
  const rm = mulberry32(t.seed * 13 + 1);
  for (let i = 0; i < N; i++) if (mud(i)) {
    lat(i, -0.55, -0.3, P.rut); lat(i, 0.3, 0.55, P.rut);
    lat(i, -0.1, 0.1, P.ridge);
    for (let q = 0; q < 3; q++) {
      const l = (rm() * 2 - 1) * hw[i] * 0.95, r = 2 + rm() * 4;
      g.fillStyle = rm() < 0.6 ? P.dotA : P.dotB;
      g.beginPath(); g.ellipse(px[i] + nx[i] * l, py[i] + ny[i] * l, r * 1.4, r, 0, 0, TAU); g.fill();
    }
  }
  // Pfützen
  for (const p of t.puddles) {
    g.save(); g.translate(p.x, p.y); g.rotate(p.ang);
    g.fillStyle = '#4b3a26'; g.beginPath(); g.ellipse(0, 0, p.r * 1.4, p.r * 1.05, 0, 0, TAU); g.fill();
    g.fillStyle = '#3a6a92'; g.beginPath(); g.ellipse(0, 0, p.r * 1.22, p.r * 0.9, 0, 0, TAU); g.fill();
    g.fillStyle = '#6aa6cf'; g.beginPath(); g.ellipse(-p.r * 0.2, -p.r * 0.2, p.r * 0.7, p.r * 0.4, 0, 0, TAU); g.fill();
    g.fillStyle = '#d6ecfa'; g.beginPath(); g.ellipse(-p.r * 0.35, -p.r * 0.3, p.r * 0.25, p.r * 0.12, 0, 0, TAU); g.fill();
    g.restore();
  }
  for (const sd of t.sands) {   // Treibsand-Felder
    g.save(); g.translate(sd.x, sd.y); g.rotate(sd.ang);
    const E = (rx, ry, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, TAU); g.fill(); };
    if (V) {   // Lavafluss
      E(sd.rx + 9, sd.ry + 9, '#1a1418'); E(sd.rx + 4, sd.ry + 4, '#4a2a22'); E(sd.rx, sd.ry, '#ff5a14'); E(sd.rx * 0.88, sd.ry * 0.82, '#ff8a2a'); E(sd.rx * 0.58, sd.ry * 0.5, '#ffc04a');
      g.fillStyle = '#5a2a1c'; for (const [x, y, w, h] of [[-0.45, -0.1, 0.16, 0.12], [0.25, 0.2, 0.2, 0.14], [0.5, -0.25, 0.12, 0.1]]) { g.beginPath(); g.ellipse(x * sd.rx, y * sd.ry, w * sd.rx, h * sd.ry, 0.4, 0, TAU); g.fill(); }
      g.restore(); continue;
    }
    if (S) {   // Eisfläche
      E(sd.rx + 7, sd.ry + 7, '#f4f9ff'); E(sd.rx, sd.ry, '#74bde8'); E(sd.rx * 0.88, sd.ry * 0.82, '#a2dcf8'); E(sd.rx * 0.6, sd.ry * 0.55, '#c4ecff');
      g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.beginPath(); g.moveTo(-sd.rx * 0.6, sd.ry * 0.1); g.lineTo(-sd.rx * 0.2, -sd.ry * 0.3); g.moveTo(sd.rx * 0.1, sd.ry * 0.5); g.lineTo(sd.rx * 0.5, sd.ry * 0.1); g.stroke();
      g.strokeStyle = '#5aa6d8'; g.lineWidth = 1; g.beginPath(); g.moveTo(-sd.rx * 0.3, sd.ry * 0.2); g.lineTo(sd.rx * 0.1, -sd.ry * 0.1); g.lineTo(sd.rx * 0.45, sd.ry * 0.2); g.moveTo(sd.rx * 0.1, -sd.ry * 0.1); g.lineTo(sd.rx * 0.2, -sd.ry * 0.5); g.stroke();
      g.restore(); continue;
    }
    E(sd.rx + 9, sd.ry + 9, '#8a6a3a'); E(sd.rx + 3, sd.ry + 3, '#b79052'); E(sd.rx, sd.ry, '#7a5a2c');
    g.strokeStyle = '#c9a566'; g.lineWidth = 2;
    for (const f of [0.78, 0.52, 0.28]) { g.beginPath(); g.ellipse(0, 0, sd.rx * f, sd.ry * f, 0, 0, TAU); g.stroke(); }
    g.fillStyle = '#d9bc80'; for (const [bx, by] of [[-0.4, 0.2], [0.3, -0.3], [0.1, 0.35], [-0.15, -0.2]]) { g.beginPath(); g.ellipse(sd.rx * bx, sd.ry * by, 3, 2, 0, 0, TAU); g.fill(); }
    g.restore();
  }
  // Mittelstrich
  g.strokeStyle = P.mid; g.lineWidth = 3; g.lineCap = 'butt';
  for (let i = 0; i < N; i++) if (i % 6 < 3 && !mud(i)) {
    const j = (i + 1) % N;
    g.beginPath(); g.moveTo(px[i], py[i]); g.lineTo(px[j], py[j]); g.stroke();
  }
  // Boost-Pads
  for (const p of t.pads) {
    g.save(); g.translate(p.x, p.y); g.rotate(p.ang);
    const L = p.len, Wd = p.wid, blue = p.type === 'blue';
    g.fillStyle = '#14141c'; g.fillRect(-L / 2 - 3, -Wd / 2 - 3, L + 6, Wd + 6);
    g.fillStyle = blue ? '#1c7fe0' : '#f0bd00'; g.fillRect(-L / 2, -Wd / 2, L, Wd);
    g.fillStyle = blue ? '#a6dcff' : '#fff6b0';
    const n = blue ? 4 : 2, h = Wd * 0.34;
    for (let k = 0; k < n; k++) {
      const x = -L / 2 + ((k + 0.5) * L) / n;
      g.beginPath(); g.moveTo(x - 8, -h); g.lineTo(x + 8, 0); g.lineTo(x - 8, h); g.lineTo(x - 2, 0); g.closePath(); g.fill();
    }
    g.restore();
  }
  // Rampen
  for (const r of t.ramps) {
    g.save(); g.translate(r.x, r.y); g.rotate(r.ang);
    const L = r.len, Wd = r.wid;
    if (D) {   // Dünenrampe
      g.fillStyle = 'rgba(110,70,30,.55)'; g.beginPath(); g.ellipse(4, 3, L / 2 + 5, Wd / 2 + 5, 0, 0, TAU); g.fill();
      const gr = g.createLinearGradient(-L / 2, 0, L / 2, 0);
      gr.addColorStop(0, '#c9a066'); gr.addColorStop(0.7, '#ecd08e'); gr.addColorStop(1, '#fff0c0');
      g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, L / 2, Wd / 2, 0, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(140,96,48,.5)'; g.lineWidth = 1.5;
      for (let q = -2; q <= 2; q++) { g.beginPath(); g.ellipse(-4, 0, L / 2 - 14 - Math.abs(q) * 3, Math.abs(q) * 12 + 4, 0, 0.4 * Math.PI, 1.6 * Math.PI); g.stroke(); }
      g.strokeStyle = '#fff6d0'; g.lineWidth = 3; g.beginPath(); g.ellipse(0, 0, L / 2 - 2, Wd / 2 - 2, 0, -0.9, 0.9); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.55)';
      for (let q = 0; q < 3; q++) { const x = -L / 2 + 14 + q * 14; g.beginPath(); g.moveTo(x, -10); g.lineTo(x + 9, 0); g.lineTo(x, 10); g.lineTo(x + 3, 0); g.closePath(); g.fill(); }
      g.restore(); continue;
    }
    g.fillStyle = '#20202c'; g.fillRect(-L / 2 - 3, -Wd / 2 - 3, L + 6, Wd + 6);
    const gr = g.createLinearGradient(-L / 2, 0, L / 2, 0);
    gr.addColorStop(0, '#4c5a78'); gr.addColorStop(1, '#b4cdf2');
    g.fillStyle = gr; g.fillRect(-L / 2, -Wd / 2, L, Wd);
    for (let k = 0; k * 12 < Wd; k++) { g.fillStyle = k & 1 ? '#101010' : '#ffd21f'; g.fillRect(L / 2 - 12, -Wd / 2 + k * 12, 12, Math.min(12, Wd - k * 12)); }
    g.fillStyle = '#ffffff';
    g.fillRect(-L / 2, -Wd / 2, L - 12, 3); g.fillRect(-L / 2, Wd / 2 - 3, L - 12, 3);
    g.fillStyle = 'rgba(255,255,255,.7)';
    for (let k = 0; k < 3; k++) { const x = -L / 2 + 8 + k * 16; g.beginPath(); g.moveTo(x, -12); g.lineTo(x + 10, 0); g.lineTo(x, 12); g.lineTo(x + 4, 0); g.closePath(); g.fill(); }
    g.restore();
  }
  // Startlinie bei Index 0
  g.save(); g.translate(px[0], py[0]); g.rotate(ang[0]);
  for (let r = 0; r < 2; r++) for (let k = 0; k < 12; k++) {
    g.fillStyle = (r + k) & 1 ? '#ffffff' : '#141414';
    g.fillRect(-7 + r * 7, -hw0 + k * (hw0 / 6), 7, hw0 / 6);
  }
  g.restore();
  const id = g.getImageData(0, 0, TEXN, TEXN);
  t.tex32 = new Uint32Array(id.data.buffer);
  c.width = c.height = 0;   // Canvas-Speicher sofort freigeben
}

function hash2(a, b) { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function placeTrees(t) {
  const rnd = mulberry32(t.seed * 31 + 7), trees = [], N = t.N, sc = TEX / 2048;
  const tgrid = makeGrid(40), gap = ROAD_W / 2 + 70;
  const inPond = (x, y) => t.ponds.some(p => ((x - p.x) / (p.rx + 24)) ** 2 + ((y - p.y) / (p.ry + 24)) ** 2 < 1);
  const desert = t.world === 'desert', snow = t.world === 'snow', volc = t.world === 'volcano';
  const kind = (x, y) => {   // Baumart nach Gebiet geclustert: Fichtenwald, Laubwald, Birkenhain / Palmenhain, Kakteenfeld
    const h = hash2(Math.floor(x / 520), Math.floor(y / 520) + t.seed), q = rnd();
    if (volc) return q < 0.5 ? 0 : q < 0.8 ? 1 : 2;
    if (snow) return h < 0.5 ? (q < 0.6 ? 0 : q < 0.88 ? 1 : 2) : (q < 0.72 ? 0 : q < 0.82 ? 1 : 2);
    if (desert) return h < 0.45 ? (q < 0.65 ? 0 : q < 0.85 ? 1 : 2) : (q < 0.5 ? 1 : q < 0.8 ? 2 : 0);
    return h < 0.4 ? (q < 0.72 ? 0 : q < 0.9 ? 1 : 2) : h < 0.75 ? (q < 0.7 ? 1 : q < 0.85 ? 0 : 2) : (q < 0.65 ? 2 : q < 0.85 ? 1 : 0);
  };
  const put = (x, y, big) => {
    if (x < 40 || y < 40 || x > TEX - 40 || y > TEX - 40) return;
    if (t.tg.near(x, y, gap) || tgrid.near(x, y, 34) || inPond(x, y) || t.zgT.near(x, y, 230) || t.zgB.near(x, y, gap + 24)) return;
    tgrid.add(x, y);
    trees.push({ x, y, v: kind(x, y), sz: (big ? 1 : 0.8) + rnd() * 0.4 });
  };
  if (desert) {   // vereinzelte Palmen und Kakteen, dichter nur an Oasen
    for (let i = Math.floor(rnd() * 9); i < N; i += 9) for (const side of [-1, 1]) {
      if (rnd() < 0.45) continue;
      const off = t.hw[i] + 80 + rnd() * 140;
      put(t.px[i] + t.nx[i] * side * off, t.py[i] + t.ny[i] * side * off, true);
    }
    for (const p of t.ponds) for (let q = 0; q < 8; q++) {
      const a = (q / 8) * TAU + rnd() * 0.5, ca = Math.cos(p.ang), sa = Math.sin(p.ang), ex = Math.cos(a) * (p.rx + 46), ey = Math.sin(a) * (p.ry + 46);
      const x = p.x + ex * ca - ey * sa, y = p.y + ex * sa + ey * ca;
      if (x > 40 && y > 40 && x < TEX - 40 && y < TEX - 40 && !t.tg.near(x, y, gap)) trees.push({ x, y, v: 0, sz: 1 + rnd() * 0.3 });
    }
  } else
  // Baumreihe als Waldrand entlang der Strecke (dicht, zwei Reihen, mit Lücken)
  for (let i = Math.floor(rnd() * 3); i < N; i += 3) for (const side of [-1, 1]) for (let row = 0; row < 2; row++) {
    if (rnd() < (volc ? (row ? 0.75 : 0.5) : snow ? (row ? 0.65 : 0.3) : (row ? 0.45 : 0.1))) continue;
    const off = t.hw[i] + 92 + row * 48 + rnd() * 24;
    put(t.px[i] + t.nx[i] * side * off, t.py[i] + t.ny[i] * side * off, true);
  }
  // wenige Einzelbäume dahinter
  const cap = Math.round((desert ? 16 : snow ? 22 : volc ? 16 : 30) * sc * sc);
  for (let tries = 0, n = 0; tries < cap * 8 && n < cap; tries++) {
    const i = Math.floor(rnd() * N), side = rnd() < 0.5 ? -1 : 1, off = ROAD_W / 2 + 190 + rnd() * (desert ? 520 : 320);
    const before = trees.length;
    put(t.px[i] + t.nx[i] * side * off, t.py[i] + t.ny[i] * side * off, false);
    if (trees.length > before) n++;
  }
  t.trees = trees;
}

let MS = 28 / 900;
function buildMini(t) {
  MS = 28 / ((900 * TEX) / 2048);
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(0, 0, 64, 64);
  g.strokeStyle = '#e8e8f0'; g.lineWidth = 3; g.lineJoin = 'round';
  g.beginPath();
  for (let i = 0; i < t.N; i++) {
    const x = 32 + (t.px[i] - TEX / 2) * MS, y = 32 + (t.py[i] - TEX / 2) * MS;
    i ? g.lineTo(x, y) : g.moveTo(x, y);
  }
  g.closePath(); g.stroke();
  g.strokeStyle = '#c8873f'; g.lineWidth = 2.4;
  for (const sg of t.mudSegs) {
    g.beginPath();
    for (let i = sg.a; i <= sg.b; i++) { const x = 32 + (t.px[i] - TEX / 2) * MS, y = 32 + (t.py[i] - TEX / 2) * MS; i > sg.a ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
  }
  t.mini = c;
}

/* ================= Sprites ================= */
const KART_ROWS = [
  '....cccccccc....',
  '...cccccccccc...',
  '...ccccbbcccc...',
  '...cccccccccc...',
  '.....ssssss.....',
  '....bbbbbbbb....',
  '..kkbbbbbbbbkk..',
  '.kkkbbbbbbbbkkk.',
  '.kkkbbwwwwbbkkk.',
  '.kkkbbbbbbbbkkk.',
  '.kkkddddddddkkk.',
  '..kk.dd..dd.kk..',
];
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = v => clamp(Math.round(v * (1 + amt)), 0, 255);
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
function mk(rows, pal) {
  const w = Math.max(...rows.map(r => r.length)), cv = document.createElement('canvas');
  cv.width = w; cv.height = rows.length;
  const g = cv.getContext('2d');
  rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) { const ch = row[x]; if (ch !== '.' && pal[ch]) { g.fillStyle = pal[ch]; g.fillRect(x, y, 1, 1); } } });
  return cv;
}
const kartSprites = [];
const faceCfg = i => (i === 0 ? settings.face : FACES[i]);
function kartSprite(i) {
  if (kartSprites[i]) return kartSprites[i];
  const { b, c } = KART_COLORS[i];
  return (kartSprites[i] = mk(KART_ROWS, { c, b, d: shade(b, -0.38), s: SKINS[faceCfg(i).skin], k: '#1a1a1a', w: '#ffffff' }));
}
function applyPlayerStyle() { KART_COLORS[0] = { b: PAL_K[settings.kb], c: PAL_K[settings.kc] }; delete kartSprites[0]; for (const k in faceURLs) delete faceURLs[k]; }
const faceURLs = {};
function faceCanvas(cfg, helm) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 24;
  const g = cv.getContext('2d'), sk = SKINS[cfg.skin], px = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); }, K = '#1a1a1a';
  const inside = (x, y, r) => Math.hypot(x + 0.5 - 12, y + 0.5 - 13) <= r;
  for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) {
    if (!inside(x, y, 10.6)) continue;
    if (!inside(x, y, 9.4)) { px(x, y, 1, 1, K); continue; }
    px(x, y, 1, 1, (x + y > 26) ? shade(sk, -0.12) : sk);
    if (y <= 7) px(x, y, 1, 1, (x < 9 && y < 5) ? shade(helm, 0.25) : helm);
    else if (y === 8) px(x, y, 1, 1, shade(helm, -0.4));
  }
  const E = cfg.eyes, M = cfg.mouth;
  if (E === 0 || E === 3 || E === 4) { px(8, 12, 2, 3, K); if (E !== 3) px(14, 12, 2, 3, K); }
  if (E === 1) { px(7, 11, 4, 5, '#fff'); px(8, 13, 2, 2, K); px(13, 11, 4, 5, '#fff'); px(14, 13, 2, 2, K); }
  if (E === 2) { for (const x0 of [7, 13]) { px(x0, 13, 1, 1, K); px(x0 + 1, 12, 2, 1, K); px(x0 + 3, 13, 1, 1, K); } }
  if (E === 3) px(13, 13, 4, 1, K);
  if (E === 4) { px(7, 10, 2, 1, K); px(9, 11, 1, 1, K); px(14, 11, 1, 1, K); px(15, 10, 2, 1, K); }
  if (M === 0) { px(8, 17, 1, 1, K); px(9, 18, 6, 1, K); px(15, 17, 1, 1, K); }
  if (M === 1) { px(8, 17, 8, 1, K); px(9, 18, 6, 1, '#fff'); px(9, 19, 6, 1, '#c62828'); px(10, 20, 4, 1, K); }
  if (M === 2) { px(11, 17, 3, 3, K); px(12, 18, 1, 1, '#c62828'); }
  if (M === 3) { px(8, 17, 1, 1, K); px(9, 18, 6, 1, K); px(15, 17, 1, 1, K); px(12, 19, 3, 2, '#e91e63'); }
  if (M === 4) px(9, 18, 6, 1, K);
  if (M === 5) { px(9, 18, 4, 1, K); px(13, 17, 1, 1, K); px(14, 16, 1, 1, K); }
  const A = cfg.acc;
  if (A === 1) for (const x0 of [6, 12]) { px(x0, 10, 6, 1, '#222'); px(x0, 16, 6, 1, '#222'); px(x0, 10, 1, 7, '#222'); px(x0 + 5, 10, 1, 7, '#222'); }
  if (A === 2) { px(6, 11, 6, 4, '#111'); px(12, 11, 6, 4, '#111'); px(11, 12, 2, 1, '#111'); px(7, 12, 2, 1, '#666'); px(13, 12, 2, 1, '#666'); }
  if (A === 3) for (let x = 3; x < 21; x++) for (let y = 8; y < 10; y++) if (inside(x, y, 9.4)) px(x, y, 1, 1, '#e53935');
  if (A === 4) px(8, 15, 8, 2, '#3e2723');
  return cv;
}
function faceURL(i) {
  const cfg = faceCfg(i), helm = KART_COLORS[i].c, key = `${i}|${cfg.skin}${cfg.eyes}${cfg.mouth}${cfg.acc}|${helm}`;
  return faceURLs[key] || (faceURLs[key] = faceCanvas(cfg, helm).toDataURL());
}
const faceImg = i => `<img class="fc" src="${faceURL(i)}" alt="">`;
const TREE_W = [54, 70, 40];   // Fichte, Laubbaum, Birke (Breite in Weltmetern; Höhe folgt dem Sprite)
const treeSprites = [
  (() => {   // Fichte: hoch, dunkel, gestaffelt
    const cv = document.createElement('canvas'); cv.width = 15; cv.height = 32;
    const g = cv.getContext('2d');
    g.fillStyle = '#5a3a1c'; g.fillRect(6, 27, 3, 5);
    const tiers = [[0, 8, 5], [6, 9, 9], [13, 9, 13], [20, 8, 15]];
    tiers.forEach(([y0, h, wm], ti) => {
      for (let y = 0; y < h; y++) {
        let w = Math.max(1, Math.round((wm * (y + 1)) / h)); if (!(w & 1)) w++;
        const x0 = 7 - (w >> 1);
        for (let x = 0; x < w; x++) {
          const edge = x < 2 ? 1 : x >= w - 2 ? -1 : 0;
          g.fillStyle = edge > 0 ? '#2d7a3c' : edge < 0 ? '#14502a' : ((x + y) & 3) === 0 ? '#256d36' : '#1d6030';
          g.fillRect(x0 + x, y0 + y, 1, 1);
        }
      }
      g.fillStyle = '#0d3a1e'; g.fillRect(7 - (wm >> 1) + 1, y0 + h - 1, wm - 2, 1);
    });
    return cv;
  })(),
  (() => {   // Laubbaum: breite runde Krone, dicker Stamm
    const cv = document.createElement('canvas'); cv.width = 22; cv.height = 24;
    const g = cv.getContext('2d');
    g.fillStyle = '#6b4423'; g.fillRect(9, 15, 4, 9); g.fillStyle = '#4a2e15'; g.fillRect(12, 15, 1, 9); g.fillRect(8, 22, 1, 2); g.fillRect(13, 22, 1, 2);
    const blobs = [[11, 8, 8], [5, 11, 5], [17, 11, 5], [11, 4, 5]];
    for (let y = 0; y < 18; y++) for (let x = 0; x < 22; x++) {
      let inb = false; for (const [cx, cy, r] of blobs) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) { inb = true; break; }
      if (!inb) continue;
      const l = (x * 0.5 + y) / 18;
      g.fillStyle = l < 0.55 ? '#5fc24f' : l < 0.9 ? '#44a53f' : l < 1.25 ? '#338a34' : '#276e2b';
      g.fillRect(x, y, 1, 1);
      if (((x * 7 + y * 13) % 11) === 0) { g.fillStyle = '#7ad464'; g.fillRect(x, y, 1, 1); }
    }
    return cv;
  })(),
  (() => {   // Birke: weißer Stamm mit dunklen Flecken, lichte gelbgrüne Krone
    const cv = document.createElement('canvas'); cv.width = 14; cv.height = 30;
    const g = cv.getContext('2d');
    g.fillStyle = '#ecece4'; g.fillRect(6, 10, 2, 20); g.fillStyle = '#b8b8ae'; g.fillRect(7, 10, 1, 20);
    g.fillStyle = '#2a2a2a'; [12, 15, 18, 21, 25, 28].forEach((y, i) => g.fillRect(i & 1 ? 7 : 6, y, 1, 1)); g.fillRect(6, 19, 2, 1);
    g.fillStyle = '#5a4a30'; g.fillRect(5, 29, 4, 1);
    const blobs = [[7, 6, 5], [7, 11, 4], [4, 9, 3], [10, 9, 3]];
    for (let y = 0; y < 16; y++) for (let x = 0; x < 14; x++) {
      let inb = false; for (const [cx, cy, r] of blobs) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) { inb = true; break; }
      if (!inb) continue;
      g.fillStyle = ((x + y) & 1) && x > 6 ? '#a8c940' : x < 6 ? '#c6de58' : '#b4d048';
      if (((x * 5 + y * 3) % 7) === 0) g.fillStyle = '#7fa832';
      g.fillRect(x, y, 1, 1);
    }
    return cv;
  })(),
];

// Wald-Sprites (alle per Canvas-Code gezeichnet)
const forestSpr = (() => {
  const mkc = (w, h, fn) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); fn(g); return cv; };
  const R = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const disc = (g, cx, cy, r, colf) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + 1) { g.fillStyle = colf(x, y); g.fillRect(cx + x, cy + y, 1, 1); } };
  return {
    log: mkc(26, 10, g => {
      R(g, '#4a2e15', 1, 1, 24, 8); R(g, '#6b4423', 1, 1, 24, 6); R(g, '#8a5a2e', 2, 1, 22, 2);
      R(g, '#3a2310', 4, 4, 5, 1); R(g, '#3a2310', 13, 5, 6, 1); R(g, '#5a3a1c', 9, 3, 4, 1);
      R(g, '#d9b27a', 0, 2, 2, 6); R(g, '#a67c44', 0, 4, 2, 2); R(g, '#d9b27a', 24, 2, 2, 6); R(g, '#a67c44', 24, 4, 2, 2);
    }),
    bounce: mkc(18, 16, g => {
      R(g, '#f1e6d0', 7, 8, 4, 8); R(g, '#c9b896', 10, 8, 1, 8); R(g, '#2a1a10', 6, 15, 6, 1);
      for (let y = 0; y < 9; y++) { const w = Math.round(9 * Math.sqrt(1 - ((8 - y) / 9) ** 2)) * 2 + 1; R(g, y < 3 ? '#ef4a3a' : '#d62828', 9 - (w >> 1), y, w, 1); }
      R(g, '#8f1414', 1, 8, 16, 1);
      R(g, '#ffffff', 6, 2, 3, 2); R(g, '#ffffff', 11, 4, 3, 2); R(g, '#ffffff', 3, 6, 2, 2); R(g, '#ffffff', 14, 7, 1, 1);
    }),
    bush: mkc(18, 11, g => {
      for (const [cx, cy, r] of [[5, 6, 4], [12, 6, 4], [9, 4, 4]]) disc(g, cx, cy, r, (x, y) => (x + y < -1 ? '#58b24a' : x + y < 2 ? '#3f9a3c' : '#2c7a30'));
      R(g, '#1e5a24', 3, 10, 12, 1);
    }),
    rock: mkc(16, 11, g => {
      disc(g, 8, 6, 5, (x, y) => (x + y < -2 ? '#b9bdc4' : x + y < 3 ? '#8f949c' : '#666b73'));
      disc(g, 4, 8, 3, (x, y) => (x + y < 0 ? '#9ea3aa' : '#6f747c')); R(g, '#454950', 2, 10, 12, 1);
    }),
    fern: mkc(16, 12, g => {
      for (let k = -3; k <= 3; k++) for (let j = 0; j < 8 - Math.abs(k); j++) { g.fillStyle = (j & 1) ? '#3f9a3c' : '#58b24a'; g.fillRect(8 + Math.round(k * (j / 3 + 0.3)), 11 - j, 1, 1); }
      R(g, '#2c7a30', 8, 9, 1, 3);
    }),
    stump: mkc(12, 10, g => {
      R(g, '#5a3a1c', 1, 3, 10, 6); R(g, '#7a5128', 2, 3, 3, 6); R(g, '#3a2310', 9, 3, 2, 6);
      R(g, '#d9b27a', 1, 1, 10, 3); R(g, '#a67c44', 3, 2, 6, 1); R(g, '#a67c44', 5, 1, 2, 3); R(g, '#3a2310', 1, 9, 10, 1);
    }),
    shroom: mkc(9, 8, g => {
      R(g, '#f1e6d0', 4, 4, 2, 4);
      for (let y = 0; y < 4; y++) R(g, '#c0462c', 4 - y - 1 + (y === 0 ? 1 : 0), y, 2 * y + 2 + (y === 0 ? -2 : 0), 1);
      R(g, '#ffe9c0', 3, 1, 1, 1); R(g, '#ffe9c0', 6, 2, 1, 1);
    }),
    reed: mkc(10, 18, g => {
      for (const [x, h] of [[2, 14], [4, 18], [6, 15], [8, 12]]) { R(g, '#5f8f2e', x, 18 - h, 1, h); R(g, '#8a5a2e', x - (x & 1 ? 0 : 0), 18 - h, 1, 3); }
      R(g, '#9ec04a', 3, 8, 1, 6); R(g, '#9ec04a', 7, 9, 1, 5);
    }),
    fence: mkc(30, 14, g => {
      R(g, '#8a5a2e', 0, 4, 30, 2); R(g, '#8a5a2e', 0, 9, 30, 2); R(g, '#b07a40', 0, 4, 30, 1); R(g, '#b07a40', 0, 9, 30, 1);
      for (const x of [2, 26]) { R(g, '#6b4423', x, 1, 3, 13); R(g, '#9a6a36', x, 1, 1, 13); R(g, '#3a2310', x, 13, 3, 1); }
    }),
    deer: mkc(22, 20, g => {
      R(g, '#9a6a3a', 4, 7, 11, 5); R(g, '#e8d5b0', 5, 11, 9, 1); R(g, '#7a4f28', 5, 12, 1, 7); R(g, '#7a4f28', 7, 12, 1, 7); R(g, '#7a4f28', 12, 12, 1, 7); R(g, '#7a4f28', 14, 12, 1, 7);
      R(g, '#3a2a1a', 5, 19, 1, 1); R(g, '#3a2a1a', 7, 19, 1, 1); R(g, '#3a2a1a', 12, 19, 1, 1); R(g, '#3a2a1a', 14, 19, 1, 1);
      R(g, '#9a6a3a', 14, 3, 3, 5); R(g, '#9a6a3a', 15, 2, 4, 3); R(g, '#3a2a1a', 19, 3, 1, 2); R(g, '#222', 17, 3, 1, 1);
      R(g, '#9a6a3a', 15, 1, 1, 2); R(g, '#d8c8a0', 16, 0, 1, 2); R(g, '#d8c8a0', 18, 0, 1, 2); R(g, '#d8c8a0', 17, 0, 1, 1);
      R(g, '#ffffff', 3, 7, 1, 2); R(g, '#f0e0c0', 7, 8, 1, 1); R(g, '#f0e0c0', 10, 8, 1, 1); R(g, '#f0e0c0', 12, 9, 1, 1);
    }),
    hare: mkc(12, 10, g => {
      R(g, '#a88a62', 2, 4, 7, 4); R(g, '#e6d6b8', 3, 7, 5, 1); R(g, '#a88a62', 8, 3, 3, 3); R(g, '#a88a62', 8, 0, 1, 3); R(g, '#a88a62', 10, 0, 1, 3);
      R(g, '#f5f0e8', 0, 5, 2, 2); R(g, '#8a6c48', 3, 8, 2, 2); R(g, '#8a6c48', 7, 8, 2, 2); R(g, '#222', 10, 4, 1, 1);
    }),
  };
})();
const DECOR_SPR = [forestSpr.bush, forestSpr.rock, forestSpr.fern, forestSpr.stump, forestSpr.shroom, forestSpr.reed];
const DECOR_W = [26, 24, 22, 20, 12, 16];
// Wüsten-Sprites (Canvas-Code)
const desertSpr = (() => {
  const mkc = (w, h, fn) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); fn(g); return cv; };
  const R = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const disc = (g, cx, cy, r, colf) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + 1) { g.fillStyle = colf(x, y); g.fillRect(cx + x, cy + y, 1, 1); } };
  return {
    palm: mkc(28, 40, g => {
      for (let y = 39; y >= 10; y--) { const x = 12 + Math.round(2.2 * Math.sin((39 - y) / 9)); R(g, (y % 4 < 2) ? '#8a5a2e' : '#6b4423', x, y, 3, 1); R(g, '#a8763c', x, y, 1, 1); }
      R(g, '#4a2e15', 10, 38, 7, 2);
      const cx = 14, cy = 10;
      for (const dir of [-1, 1]) for (const t0 of [1.0, 0.45, -0.1]) for (let i = 0; i <= 12; i++) {
        const t = i / 12, x = cx + dir * t * 12, y = cy - 9 * t0 * t + 15 * t * t;
        R(g, i & 1 ? '#2f8f3a' : '#58b24a', Math.round(x), Math.round(y), 2, 2);
        if (i > 3 && i < 11 && i % 2) R(g, '#2a7a32', Math.round(x), Math.round(y) + 2, 1, 1);
      }
      for (let i = 0; i < 6; i++) { R(g, '#58b24a', cx - 1 + (i % 2), cy - i, 2, 1); }
      R(g, '#5a3a1c', 12, 12, 2, 2); R(g, '#5a3a1c', 15, 12, 2, 2);
    }),
    cactus: mkc(20, 34, g => {
      R(g, '#3e8c4a', 8, 5, 5, 29); R(g, '#3e8c4a', 9, 3, 3, 2); R(g, '#5fae5e', 9, 5, 1, 29); R(g, '#2a6a38', 12, 5, 1, 29);
      R(g, '#3e8c4a', 3, 17, 6, 3); R(g, '#3e8c4a', 3, 9, 3, 9); R(g, '#5fae5e', 4, 9, 1, 9); R(g, '#2a6a38', 5, 10, 1, 8);
      R(g, '#3e8c4a', 12, 21, 6, 3); R(g, '#3e8c4a', 15, 13, 3, 9); R(g, '#5fae5e', 16, 13, 1, 9); R(g, '#2a6a38', 17, 14, 1, 8);
      for (const [x, y] of [[8, 10], [12, 14], [9, 20], [12, 26], [4, 12], [16, 16], [10, 30]]) R(g, '#e8e0b0', x, y, 1, 1);
      R(g, '#ff7aa8', 9, 1, 3, 2);
    }),
    barrel: mkc(14, 13, g => {
      disc(g, 7, 7, 5, (x, y) => (x + y < -2 ? '#5fae5e' : x + y < 3 ? '#3e8c4a' : '#2a6a38'));
      for (const x of [-3, 0, 3]) R(g, '#245a30', 7 + x, 3, 1, 9);
      R(g, '#ffd84a', 6, 1, 3, 2); R(g, '#fff2a0', 7, 1, 1, 1);
      for (const [x, y] of [[4, 5], [9, 6], [6, 9], [10, 9]]) R(g, '#e8e0b0', x, y, 1, 1);
      R(g, '#6b4a2a', 3, 12, 8, 1);
    }),
    camel: mkc(34, 28, g => {
      R(g, '#a8804c', 7, 18, 2, 9); R(g, '#a8804c', 11, 18, 2, 9); R(g, '#a8804c', 20, 18, 2, 9); R(g, '#a8804c', 24, 18, 2, 9);
      R(g, '#6a4a2a', 7, 26, 2, 2); R(g, '#6a4a2a', 11, 26, 2, 2); R(g, '#6a4a2a', 20, 26, 2, 2); R(g, '#6a4a2a', 24, 26, 2, 2);
      R(g, '#c49a62', 6, 11, 21, 8); R(g, '#a8804c', 6, 18, 21, 1); R(g, '#d8b47a', 8, 11, 8, 2);
      disc(g, 15, 9, 3, (x, y) => (y < 0 ? '#d8b47a' : '#c49a62'));
      R(g, '#c0392b', 11, 9, 9, 3); R(g, '#f1c40f', 11, 11, 9, 1); R(g, '#7a1f16', 11, 12, 9, 1);
      R(g, '#c49a62', 26, 6, 3, 8); R(g, '#c49a62', 27, 3, 3, 4); R(g, '#c49a62', 27, 1, 6, 4); R(g, '#b88a52', 31, 2, 2, 3);
      R(g, '#222', 29, 2, 1, 1); R(g, '#a8804c', 27, 1, 1, 1);
      R(g, '#a8804c', 5, 11, 1, 6); R(g, '#6a4a2a', 4, 16, 2, 2);
    }),
    lizard: mkc(16, 8, g => {
      R(g, '#6a9a3a', 3, 3, 9, 3); R(g, '#8ab84a', 4, 3, 7, 1); R(g, '#6a9a3a', 12, 2, 3, 3); R(g, '#222', 13, 3, 1, 1);
      R(g, '#6a9a3a', 0, 5, 3, 1); R(g, '#5a8a30', 1, 4, 2, 1);
      R(g, '#4a7a28', 4, 6, 1, 2); R(g, '#4a7a28', 6, 6, 1, 2); R(g, '#4a7a28', 9, 6, 1, 2); R(g, '#4a7a28', 11, 6, 1, 2);
    }),
    scarab: mkc(10, 7, g => {
      R(g, '#1a2a6a', 2, 2, 6, 4); R(g, '#2a4ab0', 3, 2, 4, 2); R(g, '#0c1238', 4, 1, 2, 1); R(g, '#6ad0ff', 4, 3, 1, 1);
      R(g, '#111', 1, 6, 1, 1); R(g, '#111', 4, 6, 1, 1); R(g, '#111', 8, 6, 1, 1); R(g, '#111', 0, 3, 1, 1); R(g, '#111', 9, 3, 1, 1);
    }),
    snake: mkc(20, 7, g => {
      for (let x = 0; x < 16; x++) { const y = 3 + Math.round(Math.sin(x * 0.9) * 1.5); R(g, x % 4 < 2 ? '#c8a040' : '#7a5a20', x, y, 1, 2); }
      R(g, '#b89030', 16, 3, 3, 3); R(g, '#c00', 19, 4, 1, 1); R(g, '#111', 17, 3, 1, 1);
    }),
    agave: mkc(20, 18, g => {
      for (let k = -5; k <= 5; k++) for (let i = 0; i < 9; i++) {
        const x = 10 + Math.round(k * i * 0.27), y = 17 - i + Math.round(Math.abs(k) * i * 0.03);
        R(g, (k & 1) ? '#5aa08a' : '#3d8068', x, y, 2, 1);
      }
      R(g, '#2a6a58', 8, 15, 4, 3); R(g, '#c8e8d8', 10, 9, 1, 1);
      R(g, '#e8c84a', 9, 3, 2, 8); R(g, '#ffd84a', 8, 0, 4, 4); R(g, '#fff2a0', 9, 1, 1, 1);
    }),
    wall: mkc(32, 15, g => {
      R(g, '#d9b97a', 0, 2, 32, 13); R(g, '#ecd49e', 0, 0, 32, 3); R(g, '#a8864a', 0, 14, 32, 1);
      R(g, '#b8965a', 0, 7, 32, 1); R(g, '#b8965a', 0, 11, 32, 1);
      for (const x of [6, 18, 29]) R(g, '#b8965a', x, 3, 1, 4);
      for (const x of [2, 12, 24]) R(g, '#b8965a', x, 8, 1, 3);
      R(g, '#c8a468', 0, 12, 32, 2); R(g, '#f6e4b4', 1, 1, 8, 1);
    }),
    rock: mkc(18, 12, g => {
      disc(g, 9, 7, 5, (x, y) => (x + y < -2 ? '#e8cc98' : x + y < 3 ? '#c4a068' : '#9a7a48'));
      disc(g, 4, 9, 3, (x, y) => (x + y < 0 ? '#d4b47c' : '#a8864a')); R(g, '#6a502c', 2, 11, 14, 1);
    }),
    tumble: mkc(13, 13, g => {
      const r = (function () { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
      for (let a = 0; a < 70; a++) { const t = r() * TAU, rad = 4 + r() * 2.2; R(g, r() < 0.5 ? '#8a6a3a' : '#b08a4a', Math.round(6.5 + Math.cos(t) * rad), Math.round(6.5 + Math.sin(t) * rad), 1, 1); }
      for (let a = 0; a < 18; a++) R(g, '#a07c40', 3 + Math.floor(r() * 7), 3 + Math.floor(r() * 7), 1, 1);
    }),
    scactus: mkc(9, 12, g => {
      R(g, '#3e8c4a', 3, 3, 3, 9); R(g, '#5fae5e', 4, 3, 1, 9); R(g, '#3e8c4a', 1, 6, 2, 1); R(g, '#3e8c4a', 1, 4, 1, 3); R(g, '#3e8c4a', 6, 7, 2, 1); R(g, '#3e8c4a', 7, 5, 1, 3);
      R(g, '#ff7aa8', 4, 1, 2, 2);
    }),
    skull: mkc(10, 8, g => {
      disc(g, 5, 3, 3, (x, y) => (x + y < 0 ? '#f6efd8' : '#d8cfae')); R(g, '#f6efd8', 3, 5, 4, 2); R(g, '#222', 3, 3, 1, 2); R(g, '#222', 6, 3, 1, 2); R(g, '#222', 5, 5, 1, 1);
      R(g, '#d8cfae', 0, 6, 3, 1); R(g, '#d8cfae', 7, 7, 3, 1);
    }),
    tuft: mkc(12, 9, g => {
      for (let k = -4; k <= 4; k++) { const h = 8 - Math.abs(k); for (let i = 0; i < h; i++) R(g, (k & 1) ? '#a89a50' : '#c9b865', 6 + Math.round(k * (1 + i * 0.12)), 8 - i, 1, 1); }
    }),
    column: mkc(12, 20, g => {
      R(g, '#d9b97a', 3, 3, 6, 15); R(g, '#ecd49e', 3, 3, 2, 15); R(g, '#b8965a', 7, 3, 2, 15);
      R(g, '#ecd49e', 1, 0, 10, 3); R(g, '#d9b97a', 0, 17, 12, 3); R(g, '#a8864a', 0, 19, 12, 1);
      R(g, '#a8864a', 5, 7, 1, 3); R(g, '#a8864a', 6, 12, 1, 4);
      R(g, '#6a8fd0', 0, 0, 0, 0);
    }),
    sphinx: mkc(48, 26, g => {
      R(g, '#d4b070', 8, 14, 38, 9); R(g, '#e6c88a', 8, 14, 38, 2); R(g, '#b8965a', 8, 22, 38, 1);
      R(g, '#d4b070', 12, 10, 22, 5); R(g, '#c49a58', 36, 12, 6, 8); R(g, '#d4b070', 44, 18, 3, 5);
      R(g, '#d4b070', 0, 18, 12, 5); R(g, '#e6c88a', 0, 18, 12, 2); R(g, '#b8965a', 0, 22, 12, 1);
      R(g, '#c49a58', 2, 4, 12, 14); R(g, '#d4b070', 4, 7, 8, 9); R(g, '#e6c88a', 5, 7, 3, 4);
      R(g, '#2a2a3a', 5, 9, 2, 1); R(g, '#2a2a3a', 9, 9, 2, 1); R(g, '#a8864a', 7, 12, 2, 1); R(g, '#8a6a3a', 6, 14, 4, 2);
      R(g, '#b8965a', 14, 12, 3, 1); R(g, '#a8864a', 28, 16, 1, 5); R(g, '#a8864a', 20, 17, 1, 4);
    }),
  };
})();
// Nach Tilt unterschiedliche Baumstamm-Sprites (ein Ende tiefer = schräg liegend)
function tiltedLog(dir) {
  const src = forestSpr.log, cv = document.createElement('canvas'); cv.width = src.width; cv.height = src.height + 6;
  const g = cv.getContext('2d');
  for (let x = 0; x < src.width; x++) g.drawImage(src, x, 0, 1, src.height, x, Math.round(((x / (src.width - 1)) - 0.5) * 5 * dir) + 3, 1, src.height);
  return cv;
}
forestSpr.logR = tiltedLog(1); forestSpr.logL = tiltedLog(-1);

const snowSpr = (() => {
  const mkc = (w, h, fn) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); fn(g); return cv; };
  const R = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const disc = (g, cx, cy, r, colf) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + 1) { g.fillStyle = colf(x, y); g.fillRect(cx + x, cy + y, 1, 1); } };
  const WH = (x, y) => (x + y > 2 ? '#cfdcee' : '#f6f9ff');
  const fir = (w, h, layers, deco) => {
    const lights = [];
    const cv = mkc(w, h, g => {
      const cx = w >> 1, bodyH = h - 5, lh = bodyH / layers, hwAt = (y, t) => Math.min(cx - 1, Math.max(1, Math.round(2 + (y / bodyH) * (cx - 3) + t * 2)));
      R(g, '#5a3a22', cx - 1, h - 5, 3, 5);
      for (let y = 0; y < bodyH; y++) {
        const lay = Math.floor(y / lh), t = (y - lay * lh) / lh, hw = hwAt(y, t);
        R(g, (y & 1) ? '#1f5a3a' : '#26683f', cx - hw, y, 2 * hw + 1, 1);
        R(g, '#16432b', cx + Math.floor(hw * 0.35), y, hw - Math.floor(hw * 0.35) + 1, 1);
        if (t < 0.32) { const sw = Math.floor(hw * 0.85); R(g, '#f4f8ff', cx - sw, y, 2 * sw + 1, 1); R(g, '#cfdcef', cx + Math.floor(sw * 0.4), y, sw - Math.floor(sw * 0.4) + 1, 1); }
      }
      if (deco) {
        const cols = ['#ff3a3a', '#ffd23a', '#3ab0ff', '#ff6ad8'];
        for (let lay = 0; lay < layers; lay++) {
          const yb = Math.min(bodyH - 3, Math.round(lay * lh + lh * 0.72)), hw = hwAt(yb, 0.72);
          for (let j = -1; j <= 1; j++) {
            const x = cx + j * Math.round(hw * 0.55) + (lay & 1), c = cols[(lay * 2 + j + 4) % 4];
            R(g, c, x, yb, 2, 2); R(g, '#ffffff', x, yb, 1, 1); lights.push([(x + 1) / w, (yb + 1) / h, c]);
          }
        }
        R(g, '#ffe14d', cx - 1, 0, 3, 3); R(g, '#fff6b0', cx, 0, 1, 1); lights.push([(cx + 0.5) / w, 1.5 / h, '#ffe14d']);
      }
    });
    cv.lights = lights; return cv;
  };
  return {
    fir: fir(26, 40, 4, false), firDeco: fir(28, 42, 4, true), firSmall: fir(18, 26, 3, false),
    snowman: mkc(18, 26, g => {
      disc(g, 9, 21, 5, WH); disc(g, 9, 13, 4, WH); disc(g, 9, 6, 3, WH);
      R(g, '#1c1c24', 6, 0, 6, 3); R(g, '#1c1c24', 5, 3, 8, 1); R(g, '#c8281c', 6, 2, 6, 1);
      R(g, '#111', 8, 5, 1, 1); R(g, '#111', 10, 5, 1, 1); R(g, '#ff8a1a', 9, 6, 3, 1);
      R(g, '#d02828', 6, 9, 7, 2); R(g, '#d02828', 11, 11, 2, 4);
      R(g, '#111', 9, 13, 1, 1); R(g, '#111', 9, 16, 1, 1); R(g, '#111', 9, 20, 1, 1);
      R(g, '#6a4a2a', 1, 11, 4, 1); R(g, '#6a4a2a', 0, 10, 1, 1); R(g, '#6a4a2a', 13, 12, 4, 1); R(g, '#6a4a2a', 17, 11, 1, 1);
    }),
    penguin: mkc(12, 16, g => {
      R(g, '#222', 0, 8, 2, 5); R(g, '#222', 10, 8, 2, 5);
      disc(g, 6, 9, 5, (x, y) => '#15151c'); disc(g, 6, 4, 3, () => '#15151c');
      disc(g, 6, 10, 3, () => '#f4f4f4'); R(g, '#f4f4f4', 5, 5, 2, 1);
      R(g, '#ff9a1a', 5, 5, 2, 1); R(g, '#fff', 4, 3, 1, 1); R(g, '#fff', 7, 3, 1, 1); R(g, '#111', 4, 3, 1, 1); R(g, '#111', 7, 3, 1, 1);
      R(g, '#ff9a1a', 3, 14, 3, 2); R(g, '#ff9a1a', 7, 14, 3, 2);
    }),
    penguinSlide: mkc(18, 8, g => {
      R(g, '#15151c', 2, 1, 12, 5); R(g, '#f4f4f4', 3, 4, 10, 2); R(g, '#15151c', 13, 1, 4, 4);
      R(g, '#ff9a1a', 17, 3, 1, 1); R(g, '#fff', 15, 2, 1, 1); R(g, '#ff9a1a', 0, 2, 2, 2); R(g, '#222', 6, 6, 4, 1);
      R(g, 'rgba(255,255,255,.8)', 0, 6, 5, 1); R(g, 'rgba(255,255,255,.6)', 1, 7, 3, 1);
    }),
    yeti: mkc(32, 36, g => {
      R(g, '#dce8f4', 10, 30, 5, 5); R(g, '#dce8f4', 17, 30, 5, 5); R(g, '#8ab4d8', 9, 34, 6, 2); R(g, '#8ab4d8', 17, 34, 6, 2);
      disc(g, 16, 22, 10, (x, y) => (x + y > 3 ? '#c9dcf0' : '#f4f8ff'));
      R(g, '#e6eff8', 2, 12, 5, 3); R(g, '#f4f8ff', 0, 8, 4, 5); R(g, '#e6eff8', 25, 12, 5, 3); R(g, '#f4f8ff', 28, 8, 4, 5);
      disc(g, 16, 10, 7, (x, y) => (x + y > 4 ? '#c9dcf0' : '#f4f8ff'));
      R(g, '#6ab4e8', 11, 8, 10, 6); R(g, '#111', 13, 9, 2, 2); R(g, '#111', 17, 9, 2, 2); R(g, '#334', 12, 8, 4, 1); R(g, '#334', 16, 8, 4, 1);
      R(g, '#222', 13, 12, 6, 2); R(g, '#fff', 13, 12, 1, 2); R(g, '#fff', 18, 12, 1, 2);
      for (const [x, y] of [[8, 18], [22, 20], [12, 26], [19, 27], [15, 2], [9, 6], [23, 7]]) R(g, '#fff', x, y, 2, 1);
    }),
    gift: mkc(18, 16, g => {
      R(g, '#b81e24', 1, 4, 16, 11); R(g, '#e83a3a', 0, 2, 18, 3); R(g, '#ffd23a', 8, 2, 2, 13); R(g, '#ffd23a', 1, 9, 16, 2);
      R(g, '#ffd23a', 5, 0, 3, 2); R(g, '#ffd23a', 10, 0, 3, 2); R(g, '#fff', 0, 1, 18, 1); R(g, '#8a1418', 13, 5, 3, 10);
    }),
    fence: mkc(24, 14, g => {
      R(g, '#8a5a30', 2, 3, 3, 11); R(g, '#8a5a30', 19, 3, 3, 11); R(g, '#a8743e', 0, 5, 24, 2); R(g, '#a8743e', 0, 9, 24, 2);
      R(g, '#f4f8ff', 1, 2, 5, 2); R(g, '#f4f8ff', 18, 2, 5, 2); R(g, '#f4f8ff', 0, 4, 24, 1); R(g, '#cfdcee', 0, 8, 24, 1);
    }),
    bush: mkc(20, 14, g => { disc(g, 10, 9, 5, (x, y) => (y < -1 ? '#f4f8ff' : (x > 1 ? '#1d5a3a' : '#2a6e46'))); R(g, '#f4f8ff', 4, 5, 3, 2); R(g, '#f4f8ff', 12, 6, 4, 2); }),
    rock: mkc(22, 14, g => { disc(g, 11, 9, 5, (x, y) => (y < -2 ? '#f4f8ff' : (x > 1 ? '#6a7684' : '#8c98a6'))); R(g, '#8c98a6', 3, 10, 5, 3); R(g, '#f4f8ff', 5, 9, 3, 1); }),
    pile: mkc(24, 10, g => { for (let x = 0; x < 24; x++) { const h = Math.round(7 * Math.sin((x / 23) * Math.PI)); R(g, x > 14 ? '#cfdcee' : '#f6f9ff', x, 9 - h, 1, h + 1); } }),
    crystal: mkc(14, 20, g => { for (const [x, h, c] of [[3, 13, '#7fd0ff'], [6, 19, '#aeeaff'], [9, 11, '#6ab8f0']]) for (let y = 0; y < h; y++) { const w = Math.max(1, Math.round(3 * (1 - Math.abs(y - h * 0.65) / (h * 0.65)))); R(g, c, x - (w >> 1), 19 - y, w, 1); } R(g, '#fff', 6, 8, 1, 4); }),
    cane: mkc(12, 22, g => { for (let y = 3; y < 22; y++) R(g, ((y >> 1) & 1) ? '#e02828' : '#ffffff', 2, y, 3, 1); for (let x = 2; x < 9; x++) { const y = Math.round(3 - Math.sqrt(Math.max(0, 9 - (x - 5) ** 2))); R(g, ((x >> 1) & 1) ? '#e02828' : '#fff', x, Math.max(0, y + 1), 1, 3); } R(g, '#e02828', 8, 3, 3, 2); }),
    lantern: mkc(10, 30, g => { R(g, '#2a2a34', 4, 8, 2, 22); R(g, '#2a2a34', 2, 6, 6, 2); R(g, '#ffd868', 3, 1, 4, 5); R(g, '#fff6b0', 4, 2, 2, 2); R(g, '#2a2a34', 2, 0, 6, 1); R(g, '#f4f8ff', 2, 5, 6, 1); }),
    santa: mkc(44, 40, g => {
      R(g, '#d02020', 14, 14, 12, 16); R(g, '#a81818', 21, 14, 5, 16); R(g, '#222', 14, 22, 12, 2); R(g, '#ffd23a', 19, 22, 2, 2);
      R(g, '#d02020', 11, 16, 3, 8); R(g, '#d02020', 26, 12, 3, 6); R(g, '#fff', 29, 11, 3, 3);
      R(g, '#222', 14, 30, 5, 4); R(g, '#222', 21, 30, 5, 4);
      disc(g, 20, 10, 4, () => '#ffd7b0'); R(g, '#fff', 16, 11, 9, 6); R(g, '#d02020', 16, 3, 9, 4); R(g, '#d02020', 22, 1, 5, 3); R(g, '#fff', 27, 1, 3, 3); R(g, '#fff', 15, 6, 11, 2);
      R(g, '#111', 18, 9, 1, 1); R(g, '#111', 22, 9, 1, 1);
      disc(g, 35, 29, 7, (x, y) => (x + y > 3 ? '#6a4524' : '#8a5a2e')); R(g, '#e8c84a', 32, 21, 6, 2);
      R(g, '#2a8ad0', 2, 30, 7, 6); R(g, '#ffd23a', 5, 30, 1, 6); R(g, '#2ab04a', 4, 24, 6, 6); R(g, '#e83a3a', 6, 24, 1, 6);
    }),
  };
})();

const volcSpr = (() => {
  const mkc = (w, h, fn) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); fn(g); return cv; };
  const R = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const disc = (g, cx, cy, r, colf) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + 1) { g.fillStyle = colf(x, y); g.fillRect(cx + x, cy + y, 1, 1); } };
  const ROCK = (x, y) => (x + y > 2 ? '#25212a' : '#3c3642');
  return {
    deadTree: mkc(24, 36, g => {
      R(g, '#2a2020', 10, 12, 4, 24); R(g, '#1a1414', 12, 12, 2, 24);
      R(g, '#2a2020', 5, 10, 5, 2); R(g, '#2a2020', 3, 6, 3, 5); R(g, '#2a2020', 14, 8, 6, 2); R(g, '#2a2020', 19, 3, 3, 6); R(g, '#2a2020', 9, 4, 2, 8); R(g, '#2a2020', 8, 0, 2, 5);
      R(g, '#ff7a1a', 11, 28, 1, 2); R(g, '#ff7a1a', 12, 18, 1, 1); R(g, '#ffb040', 4, 6, 1, 1);
    }),
    deadTree2: mkc(20, 28, g => { R(g, '#2a2020', 8, 8, 4, 20); R(g, '#1a1414', 10, 8, 2, 20); R(g, '#2a2020', 3, 6, 5, 2); R(g, '#2a2020', 2, 2, 2, 5); R(g, '#2a2020', 12, 5, 6, 2); R(g, '#2a2020', 16, 1, 2, 5); R(g, '#ff7a1a', 9, 20, 1, 2); }),
    stump: mkc(16, 14, g => { R(g, '#2a2020', 3, 4, 10, 10); R(g, '#1a1414', 9, 4, 4, 10); R(g, '#3a2c2c', 3, 3, 10, 2); R(g, '#ff7a1a', 6, 8, 1, 3); R(g, '#ffb040', 6, 8, 1, 1); R(g, '#ff7a1a', 10, 6, 1, 2); }),
    rock: mkc(24, 22, g => {
      disc(g, 12, 12, 9, ROCK); R(g, '#25212a', 4, 17, 16, 4);
      g.fillStyle = '#ff7a1a'; for (const [x, y, w, h] of [[8, 6, 1, 5], [9, 10, 4, 1], [13, 10, 1, 6], [6, 14, 4, 1], [15, 6, 3, 1]]) g.fillRect(x, y, w, h);
      g.fillStyle = '#ffd060'; g.fillRect(9, 10, 1, 1); g.fillRect(13, 13, 1, 1);
    }),
    geyser: mkc(22, 26, g => {
      for (let q = 0; q < 4; q++) disc(g, 11 + (q & 1) * 2 - 1, 7 - q * 1 + (q > 1 ? -2 : 0), 5 - (q >> 1), (x, y) => (y < 0 ? '#ffffff' : '#dfe8f0'));
      R(g, '#e8f0f8', 9, 8, 4, 8); R(g, '#ffffff', 10, 6, 2, 8);
      disc(g, 11, 20, 6, ROCK); R(g, '#3a96d8', 7, 16, 8, 3); R(g, '#8ad4ff', 8, 16, 6, 1); R(g, '#25212a', 4, 22, 14, 3);
    }),
    wall: mkc(24, 16, g => {
      for (let q = 0; q < 4; q++) { const h = 10 + ((q * 3) % 4); R(g, '#3c3642', q * 6, 16 - h, 5, h); R(g, '#25212a', q * 6 + 3, 16 - h, 2, h); R(g, '#5a5260', q * 6, 16 - h, 5, 1); }
      R(g, '#ff7a1a', 8, 8, 1, 3); R(g, '#ff7a1a', 19, 6, 1, 2);
    }),
    obsidian: mkc(14, 20, g => { for (const [x, h, c] of [[3, 12, '#4a3a6a'], [6, 19, '#6a4aa0'], [10, 10, '#3a2a58']]) for (let y = 0; y < h; y++) { const w = Math.max(1, Math.round(3 * (1 - Math.abs(y - h * 0.62) / (h * 0.62)))); R(g, c, x - (w >> 1), 19 - y, w, 1); } R(g, '#c8a8ff', 6, 6, 1, 4); }),
    lavarock: mkc(18, 12, g => { disc(g, 9, 7, 5, ROCK); R(g, '#ff7a1a', 6, 5, 1, 3); R(g, '#ff7a1a', 9, 8, 3, 1); }),
    ash: mkc(24, 10, g => { for (let x = 0; x < 24; x++) { const h = Math.round(6 * Math.sin((x / 23) * Math.PI)); R(g, x > 14 ? '#6a646e' : '#8a848e', x, 9 - h, 1, h + 1); } }),
    bones: mkc(14, 10, g => { disc(g, 5, 5, 3, () => '#e8e0cc'); R(g, '#222', 4, 4, 1, 2); R(g, '#222', 6, 4, 1, 2); R(g, '#e8e0cc', 8, 7, 6, 1); R(g, '#e8e0cc', 9, 5, 4, 1); R(g, '#c8c0aa', 2, 9, 4, 1); }),
    vent: mkc(16, 24, g => { for (let q = 0; q < 3; q++) disc(g, 8 + (q - 1) * 2, 5 + q * 3, 4 - q * 0, () => `rgba(${90 + q * 20},${84 + q * 20},${92 + q * 20},.85)`); disc(g, 8, 19, 5, ROCK); R(g, '#ff7a1a', 6, 15, 4, 2); R(g, '#ffc04a', 7, 15, 2, 1); }),
    burnt: mkc(20, 12, g => { disc(g, 10, 7, 5, (x, y) => (y < -1 ? '#3a2c2c' : '#241a1a')); R(g, '#ff7a1a', 7, 6, 1, 2); R(g, '#ff7a1a', 13, 8, 1, 1); R(g, '#2a2020', 3, 3, 1, 4); R(g, '#2a2020', 16, 2, 1, 5); }),
    salamander: mkc(18, 8, g => {
      R(g, '#e8541a', 4, 2, 10, 4); R(g, '#ffb02a', 5, 3, 8, 1); R(g, '#e8541a', 14, 2, 3, 3); R(g, '#111', 16, 2, 1, 1); R(g, '#e8541a', 0, 4, 4, 1); R(g, '#b83a10', 5, 6, 2, 2); R(g, '#b83a10', 11, 6, 2, 2);
      R(g, '#ffd060', 2, 3, 1, 1); R(g, '#ff8a2a', 1, 2, 1, 1);
    }),
    golem: mkc(36, 34, g => {
      R(g, '#25212a', 9, 26, 7, 8); R(g, '#25212a', 20, 26, 7, 8);
      disc(g, 18, 19, 11, ROCK); R(g, '#3c3642', 2, 12, 7, 10); R(g, '#3c3642', 27, 12, 7, 10); R(g, '#25212a', 0, 20, 8, 6); R(g, '#25212a', 28, 20, 8, 6);
      disc(g, 18, 8, 6, ROCK); R(g, '#ffb02a', 14, 6, 3, 2); R(g, '#ffb02a', 20, 6, 3, 2); R(g, '#ff5a14', 15, 11, 7, 2);
      g.fillStyle = '#ff7a1a'; for (const [x, y, w, h] of [[14, 16, 1, 7], [15, 20, 6, 1], [21, 17, 1, 6], [11, 24, 4, 1], [25, 22, 3, 1], [4, 14, 1, 5]]) g.fillRect(x, y, w, h);
    }),
    fireball: mkc(14, 22, g => {
      for (let y = 0; y < 14; y++) { const w = 1 + (y >> 2); R(g, `rgba(255,${120 + y * 6},30,${0.25 + y * 0.04})`, 7 - (w >> 1), y, w, 1); }
      disc(g, 7, 15, 5, (x, y) => (x * x + y * y < 5 ? '#fff0a0' : '#ff7a1a')); R(g, '#ffd060', 6, 14, 3, 2);
    }),
    warn: mkc(48, 48, g => {
      g.strokeStyle = 'rgba(255,60,20,.9)'; g.lineWidth = 3; g.beginPath(); g.arc(24, 24, 20, 0, Math.PI * 2); g.stroke();
      g.fillStyle = 'rgba(255,60,20,.28)'; g.beginPath(); g.arc(24, 24, 20, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(255,200,60,.9)'; g.lineWidth = 1.5; g.beginPath(); g.arc(24, 24, 12, 0, Math.PI * 2); g.stroke();
    }),
    dragon: mkc(64, 44, g => {
      const B = '#e8e0cc', D = '#b8b098';
      R(g, B, 14, 28, 44, 2); R(g, D, 14, 30, 44, 1); R(g, B, 58, 29, 4, 1); R(g, B, 62, 30, 2, 1);
      for (let x = 18; x < 50; x += 5) { const hh = 12 - Math.abs(x - 32) / 3; R(g, B, x, 28 - hh, 1, hh); R(g, B, x + 1, 28 - hh, 1, 2); R(g, D, x, 30, 1, hh * 0.6); }
      for (let x = 16; x < 56; x += 4) R(g, B, x, 26, 2, 2);
      disc(g, 8, 28, 6, () => B); R(g, B, 0, 29, 8, 4); R(g, '#222', 5, 26, 3, 3); R(g, '#222', 0, 31, 6, 1); R(g, D, 4, 33, 6, 1); R(g, B, 4, 20, 2, 6); R(g, B, 10, 21, 2, 5); R(g, B, 3, 18, 2, 3);
      R(g, B, 14, 31, 2, 12); R(g, B, 38, 31, 2, 12); R(g, B, 12, 43, 5, 1); R(g, B, 36, 43, 5, 1);
      R(g, '#ff7a1a', 6, 28, 1, 1);
    }),
  };
})();

const WORLD_SPR = {
  forest: { trees: treeSprites, treeW: TREE_W, decor: DECOR_SPR, decorW: DECOR_W, bounce: forestSpr.bounce, bounceW: 36, post: forestSpr.fence, big: forestSpr.deer, bigW: 34, small: forestSpr.hare, smallW: 20, bigHop: 4, smallHop: 7 },
  desert: { trees: [desertSpr.palm, desertSpr.cactus, desertSpr.barrel], treeW: [46, 36, 22], decor: [desertSpr.rock, desertSpr.tumble, desertSpr.scactus, desertSpr.skull, desertSpr.tuft, desertSpr.column, desertSpr.palm, desertSpr.sphinx],
    decorW: [24, 16, 12, 12, 14, 18, 46, 120], bounce: desertSpr.agave, bounceW: 34, post: desertSpr.wall, big: desertSpr.camel, bigW: 44, small: desertSpr.lizard, smallW: 18, bigHop: 2, smallHop: 2 },
  snow: { trees: [snowSpr.fir, snowSpr.firDeco, snowSpr.firSmall], treeW: [34, 36, 24], decor: [snowSpr.bush, snowSpr.rock, snowSpr.pile, snowSpr.crystal, snowSpr.cane, snowSpr.lantern, snowSpr.firDeco, snowSpr.santa],
    decorW: [22, 22, 26, 14, 12, 10, 40, 74], bounce: snowSpr.gift, bounceW: 30, post: snowSpr.fence, big: snowSpr.yeti, bigW: 40, pair: snowSpr.snowman, pairW: 30, small: snowSpr.penguin, smallMove: snowSpr.penguinSlide, smallW: 14, smallMoveW: 22, bigHop: 3, smallHop: 0 },
  volcano: { trees: [volcSpr.deadTree, volcSpr.deadTree2, volcSpr.stump], treeW: [30, 24, 18], decor: [volcSpr.obsidian, volcSpr.lavarock, volcSpr.ash, volcSpr.bones, volcSpr.vent, volcSpr.burnt, volcSpr.deadTree, volcSpr.dragon],
    decorW: [14, 20, 26, 16, 18, 22, 30, 84], bounce: volcSpr.geyser, bounceW: 32, post: volcSpr.wall, big: volcSpr.golem, bigW: 44, pair: volcSpr.rock, pairW: 34, small: volcSpr.salamander, smallW: 20, bigHop: 1, smallHop: 1 },
};
(() => {   // Tunnelwand und Tunnelportal je Welt (Lampen leuchten additiv)
  const TUN = { forest: ['#76767e', '#56565e', '#4a4a52', '#ffd070'], desert: ['#c9a46a', '#a8864e', '#8a6a3a', '#ffd070'], snow: ['#a8c8e0', '#86a8c4', '#e8f4ff', '#cfeaff'], volcano: ['#34303a', '#221e26', '#18141c', '#ff7a2a'] };
  const bricks = (g, w, h, col, mor) => { g.fillStyle = col; g.fillRect(0, 0, w, h); g.fillStyle = mor; for (let y = 0; y < h; y += 4) { g.fillRect(0, y, w, 1); for (let x = ((y >> 2) & 1) * 6; x < w; x += 12) g.fillRect(x, y, 1, 4); } };
  for (const id in TUN) {
    const [col, mor, cap, lamp] = TUN[id];
    const wall = document.createElement('canvas'); wall.width = 24; wall.height = 32;
    let g = wall.getContext('2d'); bricks(g, 24, 32, col, mor);
    g.fillStyle = cap; g.fillRect(0, 0, 24, 3); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 29, 24, 3);
    g.fillStyle = '#222'; g.fillRect(9, 7, 6, 5); g.fillStyle = lamp; g.fillRect(10, 8, 4, 3);
    wall.lights = [[0.5, 0.27, lamp]]; wall.always = true;
    const por = document.createElement('canvas'); por.width = 80; por.height = 48;
    g = por.getContext('2d'); bricks(g, 80, 48, col, mor); g.fillStyle = cap; g.fillRect(0, 0, 80, 4);
    g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.moveTo(14, 48); g.lineTo(14, 26); g.arc(40, 26, 26, Math.PI, 0); g.lineTo(66, 48); g.closePath(); g.fill();
    g.globalCompositeOperation = 'source-over'; g.strokeStyle = cap; g.lineWidth = 3; g.beginPath(); g.moveTo(14, 48); g.lineTo(14, 26); g.arc(40, 26, 26, Math.PI, 0); g.lineTo(66, 48); g.stroke();
    g.fillStyle = '#222'; g.fillRect(4, 18, 6, 5); g.fillRect(70, 18, 6, 5); g.fillStyle = lamp; g.fillRect(5, 19, 4, 3); g.fillRect(71, 19, 4, 3);
    por.lights = [[7 / 80, 20.5 / 48, lamp], [73 / 80, 20.5 / 48, lamp]]; por.always = true;
    WORLD_SPR[id].tunWall = wall; WORLD_SPR[id].tunPortal = por;
  }
})();

const SHELL_ROWS = [
  '....kkkkkk....',
  '...kggggggk...',
  '..kgghggggdk..',
  '.kgghwgggggdk.',
  '.kggghggggddk.',
  '.kgggggggdddk.',
  '..kggggddddk..',
  '..kkddddddkk..',
  '.kwwkkkkkkwwk.',
  '.kwwwwwwwwwwk.',
  '..kwwwwwwwwk..',
  '...kkkkkkkk...',
];
const BLUE_ROWS = ['...w..ww..w...', '..wwkkkkkkww..', ...SHELL_ROWS.slice(1)];
const shellPal = (g, h, d) => ({ g, h, d, w: '#ffffff', k: '#1a1a1a' });

function makeBox() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 16;
  const g = cv.getContext('2d');
  g.fillStyle = '#1a1a1a'; g.fillRect(0, 0, 16, 16);
  for (let y = 1; y < 15; y++) for (let x = 1; x < 15; x++) { g.fillStyle = `hsl(${(x * 16 + y * 12) % 360},85%,60%)`; g.fillRect(x, y, 1, 1); }
  g.fillStyle = 'rgba(255,255,255,.45)'; g.fillRect(1, 1, 14, 1); g.fillRect(1, 1, 1, 14);
  g.fillStyle = '#ffffff';
  ['.###.', '#...#', '....#', '..##.', '..#..', '.....', '..#..'].forEach((row, y) => { for (let x = 0; x < 5; x++) if (row[x] === '#') g.fillRect(5 + x, 4 + y, 1, 1); });
  return cv;
}
function makeCrate() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 16;
  const g = cv.getContext('2d');
  g.fillStyle = '#4a2a10'; g.fillRect(0, 0, 16, 16);
  g.fillStyle = '#c0823f'; g.fillRect(1, 1, 14, 14);
  g.fillStyle = '#8a5a26'; g.fillRect(1, 5, 14, 1); g.fillRect(1, 10, 14, 1);
  g.fillStyle = '#9a6430';
  for (let i = 1; i < 15; i++) { g.fillRect(i, i, 1, 1); g.fillRect(15 - i, i, 1, 1); }
  g.fillStyle = '#e0a860'; g.fillRect(1, 1, 14, 1);
  g.fillStyle = '#2a1608'; g.fillRect(2, 2, 1, 1); g.fillRect(13, 2, 1, 1); g.fillRect(2, 13, 1, 1); g.fillRect(13, 13, 1, 1);
  return cv;
}
const SPR = {
  banana: mk(['.......bb.....', '......yyyk....', '.....yyyyk....', '....yyyyyk....', '...yyyyyyk....', '...yyyyyk.....', '...yyyyyk.....', '...yyyyyyk....', '....yyyyyyk...', '.....yyyyyyykk', '......kyyyyyk.', '.......kkkkk..'],
    { y: '#ffd92b', k: '#3a2a00', b: '#7a4a12' }),
  slime: mk(['....kkkkkk......', '..kkggggggkkk...', '.kggghggggggkk..', 'kgggggggggggggk.', 'kggghggggggghggk', '.kgggggggggggk..', '..kkkggggggkkk..', '.....kkkkkk.....'],
    { g: '#63d12a', h: '#c3fb86', k: '#1f5a0c' }),
  green: mk(SHELL_ROWS, shellPal('#3fb83f', '#9df59d', '#1f7a1f')),
  red: mk(SHELL_ROWS, shellPal('#e03030', '#ff9a9a', '#8a1414')),
  blue: mk(BLUE_ROWS, shellPal('#2f6fe0', '#9dc2ff', '#16398a')),
  rocket: mk(['.....kk.....', '....kwwk....', '...kwrrwk...', '...kwrrwk...', '...krrrrk...', '..kkrrrrkk..', '.krkrrrrkrk.', '.krkrrrrkrk.', '.kk.kyyk.kk.', '....kyyk....', '.....yy.....'],
    { r: '#e53935', w: '#ffffff', y: '#ffc21a', k: '#1a1a1a' }),
  glove: mk(['...kkkkkk...', '..krrrrrrk..', '.krrwrrrrrk.', '.krwrrrrrrk.', '.krrrrrrrrk.', '..kkrrrrkk..', '...kwwwwk...', '...kwwwwk...', '...kwwwwk...', '...kkkkkk...'],
    { r: '#e0301e', w: '#f4f4f4', k: '#1a1a1a' }),
  cat: mk(['.kk........kk.', 'kyyk......kyyk', 'kyyyk....kyyyk', 'kyyyykkkkyyyyk', 'kyyyyyyyyyyyyk', 'kyykkyyyykkyyk', 'kyykwyyyykwyyk', 'kyyyyyppyyyyyk', '.kyyyykkyyyyk.', '..kyyyyyyyyk..', '...kkkkkkkk...'],
    { y: '#ffb02e', p: '#ff7aa8', w: '#ffffff', k: '#1a1a1a' }),
  box: makeBox(),
  crate: makeCrate(),
};
const tintCv = document.createElement('canvas'); tintCv.width = 16; tintCv.height = 12;
const tintG = tintCv.getContext('2d');
function tintedKart(k) {
  tintG.globalCompositeOperation = 'source-over';
  tintG.clearRect(0, 0, 16, 12);
  tintG.drawImage(kartSprite(k.id), 0, 0);
  tintG.globalCompositeOperation = 'source-atop';
  tintG.fillStyle = `hsla(${(simTime * 600 + k.id * 60) % 360},100%,60%,0.55)`;
  tintG.fillRect(0, 0, 16, 12);
  tintG.globalCompositeOperation = 'source-over';
  return tintCv;
}

/* ================= Spielzustand ================= */
let track = null, karts = [], player = null, players = [];
let splitN = 1, splitWant = false, layoutSplit = 1, views = [];
let projs = [], drops = [], fx = [], fireballs = [], fbT = 3;
let state = 'countdown', cdTime = 3.2, raceTime = 0, simTime = 0, paused = false, demo = false, mode = 'menu', raceDiff = 1;
let cam = { x: 0, y: 0, ang: 0 };
/* ================= Eingabe: Tastatur, Controller, Touch ================= */
const inputs = [{ left: false, right: false, drift: false, itemTap: false, axis: 0 }, { left: false, right: false, drift: false, itemTap: false, axis: 0 }];
const input = inputs[0];
const keysDown = new Set();
let touchHeld = {}, padOn = new Set(), padPrev = new Set(), padOnP = [new Set(), new Set()], padPrevP = [new Set(), new Set()], lastDev = 'touch', capture = null;
const keySlots = (p, a) => (p === 0 ? (splitN > 1 ? [settings.keys[a][0]] : settings.keys[a]) : settings.keys2[a]);   // im Splitscreen nutzt Spieler 1 nur die erste Belegung
function syncInput() {
  for (let p = 0; p < 2; p++) for (const a of ['left', 'right', 'drift'])
    inputs[p][a] = !!((p === 0 && touchHeld[a]) || keySlots(p, a).some(t => t && keysDown.has(t)) || settings.pad[a].some(t => t && padOnP[p].has(t)));
}
function clearInput() { keysDown.clear(); touchHeld = {}; for (const i of inputs) { i.left = i.right = i.drift = false; i.axis = 0; } }
function keyToken(e) { let c = e.code || e.key || ''; if (/^(Shift|Control|Alt|Meta)(Left|Right)$/.test(c)) c = c.replace(/(Left|Right)$/, ''); if (c === 'NumpadEnter') c = 'Enter'; return c; }
const KEY_N = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: 'Leertaste', Shift: 'Shift', Control: 'Strg', Alt: 'Alt', Enter: 'Enter', Escape: 'Esc', Backspace: '⌫', Tab: 'Tab', Comma: ',', Period: '.', Minus: '-', Slash: '/' };
function keyLabel(t) { if (!t) return '–'; if (KEY_N[t]) return KEY_N[t]; if (/^Key[A-Z]$/.test(t)) return t.slice(3); if (/^Digit\d$/.test(t)) return t.slice(5); if (/^Numpad/.test(t)) return 'Num ' + t.slice(6); return t; }
const PAD_N = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Zurück', 'Start', 'L3', 'R3', '↑', '↓', '←', '→', 'Home'];
function padLabel(t) {
  if (!t) return '–';
  if (t[0] === 'b') return PAD_N[+t.slice(1)] || 'Taste ' + t.slice(1);
  const ax = +t[1], d = t[2], nm = ['Stick', 'Stick', 'R-Stick', 'R-Stick'][ax];
  return nm ? nm + ' ' + (ax % 2 === 0 ? (d === '-' ? '←' : '→') : (d === '-' ? '↑' : '↓')) : 'Achse ' + ax + d;
}
const togglePause = () => { if (paused) closeMenu(); else openMenu(); };
function pollPads() {
  const gps = [...((navigator.getGamepads && navigator.getGamepads()) || [])].filter(g => g && g.connected);
  const sets = [new Set(), new Set()], ax = [0, 0], on = new Set();
  gps.forEach((gp, n) => {
    const p = splitN > 1 ? (n + settings.padSwap) % 2 : 0;   // Splitscreen: erster Controller = Spieler 1, zweiter = Spieler 2
    if (splitN > 1 && n > 1) return;
    gp.buttons.forEach((b, i) => { if (b.pressed || b.value > 0.5) sets[p].add('b' + i); });
    gp.axes.forEach((v, i) => { if (i > 7) return; if (v < -0.5) sets[p].add('a' + i + '-'); else if (v > 0.5) sets[p].add('a' + i + '+'); if (i === 0 && Math.abs(v) > Math.abs(ax[p])) ax[p] = v; });
  });
  for (const st of sets) for (const t of st) on.add(t);
  padOn = on; padOnP = sets;
  if (capture && capture.type === 'pad') {
    for (const t of [...capture.ignore]) if (!on.has(t)) capture.ignore.delete(t);
    for (const t of on) if (!capture.ignore.has(t)) { finishCapture(t); break; }
    padPrev = on; padPrevP = sets; return;
  }
  if ([...on].some(t => !padPrev.has(t))) lastDev = 'pad';
  for (let p = 0; p < 2; p++) if (settings.pad.item.some(t => t && sets[p].has(t) && !padPrevP[p].has(t)) && !paused) inputs[p].itemTap = true;
  if (settings.pad.pause.some(t => t && on.has(t) && !padPrev.has(t))) togglePause();
  const usesAx = settings.pad.left.includes('a0-') || settings.pad.right.includes('a0+');   // Analog-Lenken, wenn der linke Stick belegt ist
  for (let p = 0; p < 2; p++) inputs[p].axis = usesAx && Math.abs(ax[p]) > 0.12 ? clamp((Math.abs(ax[p]) - 0.12) / 0.78, 0, 1) * Math.sign(ax[p]) : 0;
  syncInput(); padPrev = on; padPrevP = sets;
}
function startCapture(type, a, s) { capture = { type, a, s, ignore: new Set(padOn) }; keysDown.clear(); syncInput(); }
function finishCapture(tok) {   // null = abbrechen, '' = Belegung löschen
  const c = capture; capture = null;
  if (c && tok !== null) {
    const grp = c.type === 'pad' ? 'pad' : c.type === 'key2' ? 'keys2' : 'keys';
    const wipe = (g, only0) => { for (const a of ACTIONS) settings[g][a] = settings[g][a].map((t, i) => (t === tok && (!only0 || i === 0) ? null : t)); };
    if (tok) { if (grp === 'pad') wipe('pad'); else if (grp === 'keys') { wipe('keys'); if (c.s === 0) wipe('keys2'); } else { wipe('keys2'); wipe('keys', true); } }
    settings[grp][c.a][c.s] = tok || null; saveSettings();
  }
  if (typeof renderHome === 'function' && homeScreen === 'controls' && !homeEl.hidden) renderHome();
}
function hintLines() {
  let dev = lastDev === 'touch' && document.body.classList.contains('no-touch') ? 'key' : lastDev;
  if (splitN > 1 && dev === 'touch') dev = 'key';
  const g = player && player.pn === 1 ? 'keys2' : 'keys', n = splitN > 1 && g === 'keys' ? 1 : 2;
  const lab = (gr, a, c = 2) => settings[gr][a].filter(Boolean).slice(0, c).map(gr === 'pad' ? padLabel : keyLabel).join(' ');
  if (dev === 'key') return [`Lenken: ${lab(g, 'left', n)} / ${lab(g, 'right', n)}`, `Drift (halten): ${lab(g, 'drift', 1)}   Item: ${lab(g, 'item', 1)}`];
  if (dev === 'pad') return [`Lenken: ${padLabel(settings.pad.left[0])} / ${padLabel(settings.pad.right[0])}`, `Drift (halten): ${lab('pad', 'drift', 1)}   Item: ${lab('pad', 'item', 1)}`];
  return ['Lenken: ◀ ▶ unten links', 'Drift: halten · Item: tippen'];
}
function helpHtml() {
  const L = (g, a) => settings[g][a].filter(Boolean).map(g === 'keys' ? keyLabel : padLabel).join(' / ') || '–';
  return `<div class="help">
    <p><b>Ziel:</b> ${LAPS} Runden, Platz 1 gewinnt. Gas gibt dein Kart automatisch.</p>
    <p><b>Lenken:</b><br>Tastatur ${L('keys', 'left')} · ${L('keys', 'right')}<br>Controller: linker Stick / Steuerkreuz<br>Touch: ◀ ▶</p>
    <p><b>Drift:</b> In der Kurve gedrückt halten, dann rutschst du enger durch. Über 1 s driften und loslassen = Mini-Boost, über 2 s = großer Boost.<br>Tastatur ${L('keys', 'drift')} · Controller ${L('pad', 'drift')} · Touch DRIFT</p>
    <p><b>Item:</b> Fragezeichen-Würfel einsammeln, das Item erscheint oben in der Mitte.<br>Tastatur ${L('keys', 'item')} · Controller ${L('pad', 'item')} · Touch ITEM</p>
    <p><b>Items:</b> Banane: Gegner drehen sich · Schleim: bremst länger · Grüner Panzer: geradeaus · Roter: verfolgt den Vordermann · Blauer: jagt den Führenden · Rakete: explodiert · Boxhandschuh: stößt Gegner zur Seite · Cat-Mode: kurz unverwundbar</p>
    <p><b>Splitscreen (2 Spieler):</b> Spieler 1 nutzt jeweils die erste Tastenbelegung (${keyLabel(settings.keys.left[0])} / ${keyLabel(settings.keys.right[0])}, Drift ${keyLabel(settings.keys.drift[0])}, Item ${keyLabel(settings.keys.item[0])}), Spieler 2 ${keyLabel(settings.keys2.left[0])} / ${keyLabel(settings.keys2.right[0])}, Drift ${keyLabel(settings.keys2.drift[0])}, Item ${keyLabel(settings.keys2.item[0])}. Controller: der erste ist Spieler 1, der zweite Spieler 2.</p>
    <p><b>Strecke:</b> Gelbe/blaue Pads = Boost (blau länger) · Rampen = Sprung mit Landeboost · Schlamm, Sand und Eis verändern den Grip · Kisten sind Hindernisse · Fällst du zu weit von der Strecke, setzt dich der Rücksetz-Dienst zurück.</p>
  </div>`;
}
const stats = { use: {}, hits: 0, jumps: 0, crates: 0, pads: 0, boxes: 0, logs: 0, bounces: 0, animals: 0, sands: 0, unstuck: 0 };

function startRace(seed, o = {}) {
  seed = seed | 0 || 1;
  const len = o.len ?? settings.len, wid = o.wid ?? settings.wid, world = o.world ?? curWorld;
  demo = !!o.demo;
  splitN = !demo && splitWant ? 2 : 1; NAMES[1] = splitN > 1 ? 'Spieler 2' : 'Marius';
  document.body.classList.toggle('split', splitN > 1);
  if (splitN !== layoutSplit) layout();
  if (!demo) curWorld = world;
  if (!track || track.seed !== seed || track.len !== len || track.wid !== wid || track.world !== world) { track = null; track = makeTrack(seed, len, wid, world); }
  raceDiff = o.diff ?? settings.diff;
  try { history.replaceState(null, '', demo || mode === 'gp' ? location.pathname + location.search : '#' + codeOf(track)); } catch (_) {}
  const N = track.N, rnd = mulberry32(seed + 99), D = DIFFS[raceDiff];
  projs = []; drops = []; fx = []; fireballs = []; fbT = 3; tunFade = 0;
  for (const b of track.boxes) { b.alive = true; b.t = 0; }
  for (const c of track.crates) { c.alive = true; c.t = 0; }
  resetAnimals(track);
  karts = [];
  const slots = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) slots.push({ r, c });
  const playerSlot = 4;
  let cpuId = splitN > 1 ? 2 : 1;
  for (let s = 0; s < 6; s++) {
    const pn = s === playerSlot ? 0 : splitN > 1 && s === 5 ? 1 : -1, isP = pn >= 0, id = isP ? pn : cpuId++;
    const { r, c } = slots[s];
    const idx = (N - 5 - r * 4 + N) % N, lat = c ? 30 : -30;
    const k = {
      id, isP, pn, idx, lap: -1, finished: false, finishTime: 0, place: s + 1,
      x: track.px[idx] + track.nx[idx] * lat, y: track.py[idx] + track.ny[idx] * lat,
      ang: track.ang[idx], vx: 0, vy: 0, speed: 0, steer: 0, steerCmd: 0, cap: MAX_SPEED,
      driftHeld: false, drifting: false, wasDrift: false, driftT: 0, boostT: 0, boostPow: 1.3, dist: 0,
      z: 0, vz: 0, rampCd: 0, invT: 0, catT: 0, spinT: 0, spinPh: 0, slimeT: 0, kvx: 0, kvy: 0,
      item: null, itemRoll: 0, itemWait: 0, itemDelay: 2, safeIdx: idx, safeLap: -1, farT: 0, respawnT: 0,
      sandT: 0, iceT: 0, stuckT: 0, skill: D.skill[0] + rnd() * (D.skill[1] - D.skill[0]), lane: (rnd() - 0.5) * 50, ph: rnd() * 6,
    };
    karts.push(k);
  }
  karts.sort((a, b) => a.id - b.id);
  player = karts[0]; players = splitN > 1 ? [karts[0], karts[1]] : [karts[0]];
  state = demo ? 'race' : 'countdown'; cdTime = demo ? 0 : 3.2; raceTime = 0; simTime = 0;
  for (const h of players) h.cam = { ang: h.ang, x: h.x - Math.cos(h.ang) * CAM_BACK, y: h.y - Math.sin(h.ang) * CAM_BACK };
  cam = player.cam;
  if (views.length) views.forEach((v, i) => { v.tf = 0; });
  document.getElementById('result').hidden = true;
  paused = false; menuEl.hidden = true;
  if (!demo) { homeEl.hidden = true; document.body.classList.remove('in-menu'); }
}

/* ================= Physik ================= */
function nearest(k) {
  const { px, py, N } = track;
  let best = 1e18, bi = k.idx;
  for (let j = -12; j <= 30; j++) {
    const i = (k.idx + j + N) % N, dx = k.x - px[i], dy = k.y - py[i], d = dx * dx + dy * dy;
    if (d < best) { best = d; bi = i; }
  }
  if (best > 300 * 300) {
    for (let i = 0; i < N; i++) { const dx = k.x - px[i], dy = k.y - py[i], d = dx * dx + dy * dy; if (d < best) { best = d; bi = i; } }
  }
  k.idx = bi; k.dist = Math.sqrt(best);
}

// Rücksetzdienst: zurück auf die Strecke (letzte sichere Stelle), kurz blinken und stehen als Strafe
function recover(k) {
  const i = k.safeIdx;
  k.idx = i; k.lap = k.safeLap; k.x = track.px[i]; k.y = track.py[i]; k.ang = track.ang[i];
  k.vx = k.vy = k.kvx = k.kvy = 0; k.speed = 0; k.z = 0; k.vz = 0; k.steer = 0;
  k.drifting = false; k.driftT = 0; k.boostT = 0; k.spinT = 0; k.slimeT = 0; k.sandT = 0; k.iceT = 0; k.catT = 0;
  k.respawnT = 1.6; k.invT = 2.6; k.farT = 0; k.rampCd = 0.6; k.duneJump = false;
  fx.push({ type: 'puff', x: k.x, y: k.y, t: 0, dur: 0.4, r: 34 });
}

function physics(k, dt) {
  if (k.respawnT > 0) {
    k.respawnT -= dt; if (k.invT > 0) k.invT -= dt;
    k.vx = k.vy = k.kvx = k.kvy = 0; k.speed = 0; k.steerCmd = 0; k.driftHeld = false; k.boostT = 0;
    return;
  }
  // Luftphase (Rampe)
  if (k.z > 0 || k.vz > 0) {
    k.vz -= GRAV * dt; k.z += k.vz * dt;
    if (k.z <= 0) { k.z = 0; k.vz = 0; k.rampCd = 0.6; if (k.duneJump) { k.duneJump = false; if (k.boostT < 0.7) { k.boostT = 0.7; k.boostPow = 1.3; } } }
  }
  const air = k.z > 0.5;
  if (k.rampCd > 0) k.rampCd -= dt;
  if (k.invT > 0) k.invT -= dt;
  if (k.catT > 0) k.catT -= dt;
  if (k.slimeT > 0) k.slimeT -= dt;
  if (k.sandT > 0) k.sandT -= dt;
  if (k.iceT > 0) k.iceT -= dt;
  if (k.spinT > 0) { k.spinT -= dt; k.spinPh += dt * 13; k.steerCmd = 0; k.driftHeld = false; }
  const off = !air && k.dist > track.hw[k.idx] + 10;
  k.off = off;
  const mudm = (!air && !off && track.mud[k.idx]) || 0;   // Schlammabschnitt: schwammigere Lenkung/Traktion
  k.steer += (k.steerCmd - k.steer) * Math.min(1, dt * (9 - 4 * mudm));
  let sp = Math.hypot(k.vx, k.vy);
  const drifting = !air && k.spinT <= 0 && k.driftHeld && sp > 110;
  if (drifting) { if (Math.abs(k.steer) > 0.4) k.driftT += dt; }
  else {
    if (k.wasDrift && k.driftT > 0.9) { const T = k.driftT > 2 ? 1.2 : 0.7; if (k.boostT < T) { k.boostT = T; k.boostPow = 1.3; } }
    k.driftT = 0;
  }
  k.wasDrift = drifting; k.drifting = drifting;
  if (k.boostT > 0) k.boostT -= dt; else k.boostPow = 1.3;
  // Lenken bremst (Untersteuern); Drift bremst weniger, erlaubt aber engere Radien
  const scrub = (air || k.spinT > 0) ? 1 : drifting ? 0.94 : 1 - 0.24 * Math.abs(k.steer) * Math.min(1, sp / 200);
  let mult = (k.boostT > 0 ? k.boostPow : 1) * (off ? 0.45 : 1) * scrub * (1 - 0.07 * mudm);
  if (k.catT > 0) mult *= 1.15;
  if (k.slimeT > 0) mult *= 0.38;
  if (k.sandT > 0) mult *= 0.33;
  if (k.spinT > 0) mult *= 0.25;
  const cap = k.cap * mult;
  const fast = k.boostT > 0 || k.catT > 0;
  if (sp < cap) sp = Math.min(cap, sp + (fast ? 900 : 260) * dt);
  else sp = Math.max(cap, sp - (off ? 500 : (k.slimeT > 0 || k.sandT > 0) ? 700 : 200) * dt);
  k.ang += k.steer * 2.3 * Math.max(0.35, Math.min(1, sp / 120)) * (drifting ? 1.55 : 1) * (air ? 0.3 : 1) * (k.sandT > 0 ? 0.75 : 1) * dt;
  let grip = drifting ? 1.8 : 10 - 6.5 * mudm;
  if (k.iceT > 0 && !air) grip = Math.min(grip, 0.75);
  const f = 1 - Math.exp(-grip * dt);
  k.vx += (Math.cos(k.ang) * sp - k.vx) * f;
  k.vy += (Math.sin(k.ang) * sp - k.vy) * f;
  const kd = Math.exp(-4.5 * dt);
  k.kvx *= kd; k.kvy *= kd;
  let gx = 0, gy = 0;
  if ((track.weather === 'storm' || track.weather === 'blizzard') && state === 'race' && track.zone[k.idx] !== 2) { const gm = gustAt(raceTime, track.windPh) * (air ? 80 : 36); gx = Math.cos(track.wind) * gm; gy = Math.sin(track.wind) * gm; }
  k.x = clamp(k.x + (k.vx + k.kvx + gx) * dt, 30, TEX - 30);
  k.y = clamp(k.y + (k.vy + k.kvy + gy) * dt, 30, TEX - 30);
  k.speed = sp;
  // Fortschritt / Runden
  const N = track.N, prev = k.idx;
  nearest(k);
  const d = k.idx - prev;
  if (d < -N / 2) k.lap++; else if (d > N / 2) k.lap--;
  if (k.lap >= LAPS && !k.finished) { k.finished = true; k.finishTime = raceTime; }
  if (!k.finished) {
    const lim = track.hw[k.idx];
    if (!air && k.dist <= lim + 8) { k.safeIdx = k.idx; k.safeLap = k.lap; k.farT = 0; }
    else if (!air && k.dist > lim + 80) { k.farT += dt; if (k.farT > 0.5 || k.dist > lim + 200) recover(k); }
    else k.farT = 0;
  }
}

/* ================= Items & Welt ================= */
function pickItem(place) {
  const w = place <= 2 ? WEIGHTS.front : place <= 4 ? WEIGHTS.mid : WEIGHTS.back;
  let sum = 0; for (const v of w) sum += v;
  let r = Math.random() * sum;
  for (let i = 0; i < w.length; i++) { r -= w[i]; if (r < 0) return ITEM_TYPES[i]; }
  return 'banana';
}

function hit(k, kind) {
  if (k.catT > 0 || k.invT > 0 || k.z > 12) return false;
  k.spinT = kind === 'blue' ? 1.5 : 1.0;
  k.invT = k.spinT + 0.8; k.spinPh = 0; k.boostT = 0; k.driftT = 0;
  k.vx *= 0.4; k.vy *= 0.4;
  stats.hits++;
  return true;
}
function knock(k, dx, dy, str) { k.kvx += dx * str; k.kvy += dy * str; }

function smash(c) {
  c.alive = false; c.t = 10; stats.crates++;
  fx.push({ type: 'puff', x: c.x, y: c.y, t: 0, dur: 0.4, r: 30 });
}
function explode(x, y, r, kind, owner) {
  fx.push({ type: 'boom', x, y, t: 0, dur: 0.5, r });
  for (const k of karts) if (k !== owner && Math.hypot(k.x - x, k.y - y) < r + 14) hit(k, kind);
  for (const c of track.crates) if (c.alive && Math.hypot(c.x - x, c.y - y) < r + 10) smash(c);
}

function useItem(k) {
  const it = k.item;
  if (!it || k.itemRoll > 0 || k.respawnT > 0) return;
  k.item = null;
  stats.use[it] = (stats.use[it] || 0) + 1;
  const c = Math.cos(k.ang), s = Math.sin(k.ang);
  const fx0 = k.x + c * 34, fy0 = k.y + s * 34, bx = k.x - c * 36, by = k.y - s * 36;
  const N = track.N;
  switch (it) {
    case 'banana': drops.push({ type: 'banana', x: bx, y: by, life: 60, arm: 0.3, owner: k }); break;
    case 'slime': drops.push({ type: 'slime', x: bx, y: by, life: 22, arm: 0.3, owner: k }); break;
    case 'green': projs.push({ type: 'green', x: fx0, y: fy0, vx: c * 430, vy: s * 430, life: 5, age: 0, owner: k }); break;
    case 'rocket': projs.push({ type: 'rocket', x: fx0, y: fy0, vx: c * 520, vy: s * 520, life: 3.2, age: 0, owner: k }); break;
    case 'glove': projs.push({ type: 'glove', x: fx0, y: fy0, vx: c * 330, vy: s * 330, life: 1.1, age: 0, owner: k, hitSet: new Set() }); break;
    case 'red': {
      const rk = ranking(), me = rk.indexOf(k), target = me > 0 ? rk[me - 1] : null;
      projs.push({ type: 'red', x: fx0, y: fy0, ang: k.ang, speed: 340, chase: 330, turn: 4, idx: k.idx, target, life: 8, age: 0, owner: k });
      break;
    }
    case 'blue': {
      const rk = ranking(), target = rk[0] === k ? rk[1] : rk[0];
      projs.push({ type: 'blue', x: fx0, y: fy0, ang: k.ang, speed: 470, chase: 280, turn: 6, idx: k.idx, target, life: 45, age: 0, owner: k });
      break;
    }
    case 'cat': k.catT = 7.5; k.invT = Math.max(k.invT, 0.1); break;
  }
}

function homing(p, dt) {
  const { px, py, N } = track;
  let best = 1e18, bi = p.idx;
  for (let j = -4; j <= 14; j++) {
    const i = (p.idx + j + N) % N, dx = p.x - px[i], dy = p.y - py[i], d = dx * dx + dy * dy;
    if (d < best) { best = d; bi = i; }
  }
  p.idx = bi;
  let tx, ty;
  const tg = p.target;
  if (tg && Math.hypot(tg.x - p.x, tg.y - p.y) < p.chase) { tx = tg.x; ty = tg.y; }
  else { const ti = (p.idx + 5) % N; tx = px[ti]; ty = py[ti]; }
  if (p.type === 'blue' && tg) {   // Blauer Panzer holt Führende immer ein: je größer der Rückstand, desto schneller
    const gap = ((tg.idx - p.idx + N) % N) * STEP;
    if (gap < (N * STEP) / 2) p.speed = 470 + clamp((gap - 300) * 0.6, 0, 700);
  }
  const want = Math.atan2(ty - p.y, tx - p.x);
  p.ang += clamp(wrap(want - p.ang), -p.turn * dt, p.turn * dt);
  p.x += Math.cos(p.ang) * p.speed * dt; p.y += Math.sin(p.ang) * p.speed * dt;
}

function updateProjs(dt) {
  for (const p of projs) {
    p.age += dt; p.life -= dt;
    if (p.type === 'red' || p.type === 'blue') homing(p, dt); else { p.x += p.vx * dt; p.y += p.vy * dt; }
    if (p.x < 20 || p.y < 20 || p.x > TEX - 20 || p.y > TEX - 20) p.life = 0;
    if (p.life <= 0) continue;
    // Kisten
    if (p.type !== 'blue') {
      for (const c of track.crates) {
        if (!c.alive || Math.hypot(c.x - p.x, c.y - p.y) > 24) continue;
        smash(c);
        if (p.type === 'rocket') { explode(p.x, p.y, 70, 'rocket', p.owner); p.life = 0; }
        else if (p.type !== 'glove') p.life = 0;
        break;
      }
      if (p.life <= 0) continue;
    }
    // Karts
    const R = p.type === 'glove' ? 30 : p.type === 'rocket' ? 26 : 24;
    for (const k of karts) {
      if (k === p.owner && p.age < 0.5) continue;
      if (p.type === 'blue' && k !== p.target) continue;
      if (k.z > 12) continue;
      const d = Math.hypot(k.x - p.x, k.y - p.y);
      if (d > R) continue;
      if (p.type === 'glove') {
        if (k === p.owner || p.hitSet.has(k)) continue;
        p.hitSet.add(k);
        if (k.catT > 0) continue;
        const L = Math.hypot(p.vx, p.vy), dx = p.vx / L, dy = p.vy / L, px_ = -dy, py_ = dx;
        let side = Math.sign((k.x - p.x) * px_ + (k.y - p.y) * py_);
        if (!side) side = Math.random() < 0.5 ? -1 : 1;
        knock(k, px_ * side, py_ * side, 560);
        k.vx *= 0.7; k.vy *= 0.7; stats.hits++;
        fx.push({ type: 'puff', x: k.x, y: k.y, t: 0, dur: 0.3, r: 24 });
        continue;
      }
      if (k.catT > 0) { p.life = 0; fx.push({ type: 'puff', x: p.x, y: p.y, t: 0, dur: 0.3, r: 22 }); break; }
      if (p.type === 'rocket') explode(p.x, p.y, 70, 'rocket', p.owner);
      else if (p.type === 'blue') explode(k.x, k.y, 75, 'blue', p.owner);
      else { hit(k, 'shell'); fx.push({ type: 'boom', x: p.x, y: p.y, t: 0, dur: 0.35, r: 34 }); }
      p.life = 0;
      break;
    }
  }
  projs = projs.filter(p => p.life > 0);
}

function updateDrops(dt) {
  for (const d of drops) {
    d.life -= dt; d.arm -= dt;
    if (d.life <= 0) { d.dead = true; continue; }
    for (const k of karts) {
      if (k.z > 12 || (k === d.owner && d.arm > 0)) continue;
      const r = d.type === 'slime' ? 34 : 18;
      if (Math.hypot(k.x - d.x, k.y - d.y) >= r) continue;
      if (d.type === 'banana') {
        if (k.catT > 0) { d.dead = true; break; }
        if (hit(k, 'banana')) { d.dead = true; break; }
      } else if (k.catT <= 0) k.slimeT = 1.2;
    }
  }
  for (const pd of track.puddles) for (const k of karts) {
    if (k.z > 12 || k.catT > 0 || Math.abs(k.idx - pd.idx) > 6) continue;
    if (Math.hypot(k.x - pd.x, k.y - pd.y) < pd.r + 4) {
      if (k.slimeT <= 0.3) fx.push({ type: 'puff', x: k.x, y: k.y, t: 0, dur: 0.35, r: 26 });
      k.slimeT = 1.2;
    }
  }
  drops = drops.filter(d => !d.dead);
}

function updateWorld(dt) {
  for (const b of track.boxes) {
    if (!b.alive) { b.t -= dt; if (b.t <= 0) b.alive = true; continue; }
    for (const k of karts) {
      if (k.item || k.itemRoll > 0 || k.z > 35) continue;
      if (Math.hypot(k.x - b.x, k.y - b.y) < 30) { b.alive = false; b.t = 4.5; k.itemRoll = 0.9; stats.boxes++; break; }
    }
  }
  for (const c of track.crates) {
    if (!c.alive) { c.t -= dt; if (c.t <= 0) c.alive = true; continue; }
    for (const k of karts) {
      if (k.z > 20 || Math.hypot(k.x - c.x, k.y - c.y) > 26) continue;
      if (k.catT <= 0) { k.vx *= 0.35; k.vy *= 0.35; k.boostT = 0; }
      smash(c); break;
    }
  }
  for (const k of karts) {
    for (const p of track.pads) {
      const dx = k.x - p.x, dy = k.y - p.y, c = Math.cos(p.ang), s = Math.sin(p.ang);
      const lx = dx * c + dy * s, ly = -dx * s + dy * c;
      if (Math.abs(lx) < p.len / 2 && Math.abs(ly) < p.wid / 2 + 8 && k.z < 4) {
        const T = p.type === 'blue' ? 1.8 : 0.9, pw = p.type === 'blue' ? 1.5 : 1.3;
        if (k.boostT < 0.3) stats.pads++;
        if (k.boostT < T) k.boostT = T;
        k.boostPow = k.boostT > 0 ? Math.max(k.boostPow, pw) : pw;
      }
    }
    if (k.z === 0 && k.vz === 0 && k.rampCd <= 0 && k.speed > 100) {
      for (const r of track.ramps) {
        const dx = k.x - r.x, dy = k.y - r.y, c = Math.cos(r.ang), s = Math.sin(r.ang);
        const lx = dx * c + dy * s, ly = -dx * s + dy * c;
        const hit_ = track.world === 'desert' ? (lx * lx) / (r.len * r.len / 4) + (ly * ly) / (r.wid * r.wid / 4) < 1 : (Math.abs(lx) < r.len / 2 && Math.abs(ly) < r.wid / 2);
        if (hit_) { k.vz = 140 + k.speed * 0.34; k.z = 0.1; k.duneJump = track.world === 'desert'; stats.jumps++; break; }
      }
    }
  }
  const N = track.N;
  for (const b of track.bouncers) if (b.t > 0) b.t -= dt;
  for (const k of karts) {
    k.logCd = (k.logCd || 0) - dt;
    if (!k.isP && state === 'race' && !k.finished) {   // festgefahrene CPU befreien
      if (k.respawnT <= 0 && k.spinT <= 0 && k.speed < 35 && raceTime > 4) k.stuckT += dt; else k.stuckT = 0;
      if (k.stuckT > 1.4) {
        const j = (k.idx + 4) % N; if (j < k.idx) k.lap++;
        k.idx = j; k.x = track.px[j]; k.y = track.py[j]; k.ang = track.ang[j]; k.vx = k.vy = k.kvx = k.kvy = 0; k.speed = 0;
        k.respawnT = 0.5; k.invT = 1.5; k.stuckT = 0; stats.unstuck++;
        fx.push({ type: 'puff', x: k.x, y: k.y, t: 0, dur: 0.3, r: 26 });
      }
    }
    if (k.z > 10 || k.respawnT > 0) continue;
    // Baumstämme (schräg): nicht zerstörbar; Kart rutscht an der Schräge zur offenen Seite ab. Mit Rampe oder Katzenmodus drüber
    if (k.catT <= 0) for (const lg of track.logs) {
      if (idxGap(k.idx, lg.idx, N) > 4) continue;
      const dx = k.x - lg.x, dy = k.y - lg.y, c = Math.cos(lg.ang), s = Math.sin(lg.ang), lx = dx * c + dy * s, ly = -dx * s + dy * c;
      if (Math.abs(lx) < 14 && Math.abs(ly) < lg.len / 2 + 8) {
        const sg = lx >= 0 ? 1 : -1, push = 14 - Math.abs(lx);
        k.x += c * sg * push; k.y += s * sg * push;
        const vn = k.vx * c + k.vy * s;
        if (vn * sg < 0) { k.vx -= vn * c * 0.92; k.vy -= vn * s * 0.92; }   // Normalanteil weg, Tangentialanteil bleibt -> abgleiten
        const tx = -s, ty = c, od = (tx * -track.nx[lg.idx] * lg.tilt + ty * -track.ny[lg.idx] * lg.tilt) >= 0 ? 1 : -1;   // Richtung zur offenen Seite
        k.kvx += tx * od * 9; k.kvy += ty * od * 9;
        if (k.logCd <= 0) { k.boostT = 0; k.driftT = 0; stats.logs++; fx.push({ type: 'puff', x: k.x, y: k.y, t: 0, dur: 0.3, r: 26 }); }
        k.logCd = 0.35;
      }
    }
    // Treibsand: stark gebremst, träge Lenkung
    if (k.catT <= 0) for (const sd of track.sands) {
      if (idxGap(k.idx, sd.idx, N) > 7) continue;
      const dx = k.x - sd.x, dy = k.y - sd.y, c = Math.cos(sd.ang), s = Math.sin(sd.ang), lx = dx * c + dy * s, ly = -dx * s + dy * c;
      if ((lx / sd.rx) ** 2 + (ly / sd.ry) ** 2 < 1) {
        if (track.world === 'volcano') { if (hit(k, 'banana')) { stats.sands++; fx.push({ type: 'boom', x: k.x, y: k.y, t: 0, dur: 0.45, r: 28 }); } break; }
        if (track.world === 'snow') { if (k.iceT <= 0.05) stats.sands++; k.iceT = 0.3; break; }
        if (k.sandT <= 0.05) { fx.push({ type: 'puff', x: k.x, y: k.y, t: 0, dur: 0.35, r: 24 }); stats.sands++; }
        k.sandT = 0.35; break;
      }
    }
    // Wipp-Pilze
    if (k.z === 0 && k.vz === 0 && k.rampCd <= 0) for (const b of track.bouncers) {
      if (idxGap(k.idx, b.idx, N) > 3 || Math.hypot(k.x - b.x, k.y - b.y) > 22) continue;
      k.vz = 230 + k.speed * 0.2; k.z = 0.1; stats.bounces++; b.t = 0.3;
      fx.push({ type: 'puff', x: b.x, y: b.y, t: 0, dur: 0.3, r: 22 });
      break;
    }
    // Zaun: weiche Bande
    for (const p of track.posts) {
      if (idxGap(k.idx, p.idx, N) > 5) continue;
      const dx = k.x - p.x, dy = k.y - p.y, d = Math.hypot(dx, dy);
      if (d < 18 && d > 0.01) {
        const nxp = dx / d, nyp = dy / d;
        k.x += nxp * (18 - d); k.y += nyp * (18 - d);
        const vn = k.vx * nxp + k.vy * nyp;
        if (vn < 0) { k.vx -= vn * nxp * 0.85; k.vy -= vn * nyp * 0.85; }   // nur der Anteil in die Wand wird gebremst, an der Wand entlang geht es weiter
        k.vx *= 0.985; k.vy *= 0.985;
      }
    }
  }
  // Wildtiere
  for (const a of track.animals) {
    if (a.state === 0) {
      for (const k of karts) { const di = (a.idx - k.idx + N) % N; if (di >= 8 && di <= 26) { a.state = 1; break; } }
    } else if (a.state === 1) {
      a.u += (dt * a.spd) / a.span;
      if (a.u >= 1) { a.u = 1; a.state = 2; a.wait = 5; }
      for (const k of karts) if (k.z < 8 && k.respawnT <= 0 && Math.hypot(k.x - a.x, k.y - a.y) < 20) {
        if (k.catT <= 0 && hit(k, 'banana')) stats.animals++, fx.push({ type: 'puff', x: a.x, y: a.y, t: 0, dur: 0.3, r: 24 });
      }
    } else { a.wait -= dt; if (a.wait <= 0) { a.s = -a.s; a.state = 0; a.u = 0; } }
    placeAnimal(track, a);
  }
  if (track.weather === 'verupt' && state === 'race') {   // Feuerbälle vom Vulkan
    fbT -= dt;
    const pk = players[(Math.random() * players.length) | 0];
    if (fbT <= 0 && pk) {
      fbT = 1.4 + Math.random() * 1.6;
      const i = (pk.idx + 8 + ((Math.random() * 16) | 0)) % track.N, lat = (Math.random() * 2 - 1) * track.hw[i] * 0.8;
      if (!track.zone[i]) fireballs.push({ x: track.px[i] + track.nx[i] * lat, y: track.py[i] + track.ny[i] * lat, t: 0, dur: 1.4 });
    }
  }
  for (const b of fireballs) {
    b.t += dt;
    if (b.t >= b.dur) {
      b.dead = true; fx.push({ type: 'boom', x: b.x, y: b.y, t: 0, dur: 0.5, r: 44 });
      for (const k of karts) if (Math.hypot(k.x - b.x, k.y - b.y) < 34 && hit(k, 'banana')) stats.animals++;
    }
  }
  fireballs = fireballs.filter(b => !b.dead);
  for (const f of fx) f.t += dt;
  fx = fx.filter(f => f.t < f.dur);
}

function tickItem(k, dt) {
  if (k.itemRoll > 0) {
    k.itemRoll -= dt;
    if (k.itemRoll <= 0) { k.item = pickItem(k.place); k.itemWait = 0; const D = DIFFS[raceDiff]; k.itemDelay = D.itemDelay[0] + Math.random() * (D.itemDelay[1] - D.itemDelay[0]); }
  }
}

function aiItems(k, dt) {
  if (!k.item || k.itemRoll > 0) return;
  k.itemWait += dt;
  if (k.itemWait < k.itemDelay) return;
  const c = Math.cos(k.ang), s = Math.sin(k.ang), N = track.N, myP = k.lap * N + k.idx;
  let ahead = false, near = false, behind = false, rankAhead = false;
  for (const o of karts) {
    if (o === k) continue;
    const dx = o.x - k.x, dy = o.y - k.y, f = dx * c + dy * s, l = -dx * s + dy * c;
    if (f > 0 && Math.abs(l) < 36 && f < 480) ahead = true;
    if (f > 0 && Math.abs(l) < 70 && f < 260) near = true;
    if (f < 0 && Math.abs(l) < 50 && f > -280) behind = true;
    if (o.lap * N + o.idx > myP && Math.hypot(dx, dy) < 800) rankAhead = true;
  }
  let use = false;
  switch (k.item) {
    case 'banana': case 'slime': use = behind || k.itemWait > 7; break;
    case 'green': case 'rocket': use = ahead || k.itemWait > 9; break;
    case 'glove': use = near || k.itemWait > 10; break;
    case 'red': use = rankAhead || k.itemWait > 9; break;
    default: use = true;
  }
  if (use) useItem(k);
}

/* ================= Steuerung ================= */
function aiControl(k) {
  const { N, px, py, nx, ny, ang } = track;
  const look = 5 + Math.floor(k.speed / 45);
  const ti = (k.idx + look) % N;
  const hwl = track.hw[ti] - 26;
  let desired = k.lane + Math.sin(simTime * 0.4 + k.ph) * 22;
  // Kisten voraus umfahren
  const blocked = [];
  for (const c of track.crates) {
    if (!c.alive) continue;
    const di = (c.idx - k.idx + N) % N;
    if (di >= 2 && di <= 11) blocked.push(c.lat);
  }
  for (const bn of track.bouncers) { const di = (bn.idx - k.idx + N) % N; if (di <= 12 || di >= N - 1) blocked.push(bn.lat - 10, bn.lat + 10); }
  for (const lg of track.logs) { const di = (lg.idx - k.idx + N) % N; if (di <= 18 || di >= N - 2) blocked.push(lg.lat - 10, lg.lat + 10); }
  if (k.skill > 0.75) for (const sd of track.sands) { const di = (sd.idx - k.idx + N) % N; if (di <= 18 || di >= N - 3) blocked.push(sd.lat - 12, sd.lat + 12); }
  for (const a of track.animals) if (a.state === 1) { const di = (a.idx - k.idx + N) % N; if (di >= 2 && di <= 12) blocked.push(a.lat - 12, a.lat + 12); }
  if (k.skill > 0.75) for (const pd of track.puddles) {   // leichte CPU fährt auch mal durch
    const di = (pd.idx - k.idx + N) % N;
    if (di >= 2 && di <= 16) blocked.push(pd.lat - 16, pd.lat + 16);
  }
  if (blocked.length) {
    let best = desired, bd = 1e9;
    for (let L = -hwl; L <= hwl; L += 6) {
      let ok = true;
      for (const bl of blocked) if (Math.abs(L - bl) < 34) { ok = false; break; }
      const d = Math.abs(L - desired);
      if (ok && d < bd) { bd = d; best = L; }
    }
    desired = best;
  }
  const lane = clamp(desired, -hwl, hwl);
  const tx = px[ti] + nx[ti] * lane, ty = py[ti] + ny[ti] * lane;
  const diff = wrap(Math.atan2(ty - k.y, tx - k.x) - k.ang);
  k.steerCmd = clamp(diff * 2.6 + Math.sin(simTime * 1.7 + k.ph * 3) * 0.05, -1, 1);
  const curv = Math.abs(wrap(ang[(k.idx + look * 2) % N] - ang[k.idx]));
  const L2 = 2 * look * STEP;
  // Kurventempo hängt am Skill: leichte CPU bremst früher, schwere traut sich mehr
  const limit = Math.max(110, (1.95 * L2) / Math.max(curv, 0.01)) * clamp(1 + (k.skill - 0.94) * 1.2, 0.8, 1.08) * (1 - 0.1 * track.mud[k.idx]);
  const delta = players.reduce((sm, h) => sm + h.lap * N + h.idx, 0) / players.length - (k.lap * N + k.idx);
  const D = DIFFS[raceDiff], rub = clamp(1 + ((delta * STEP) / 5600) * D.rubK, D.rubMin, D.rubMax);   // Abstand in Weltmetern, nicht in Rundenbruchteilen (sonst wirkt es auf langen Strecken kaum)
  k.cap = Math.min(MAX_SPEED * k.skill * rub, limit);
  k.driftHeld = !!D.drift && k.speed > 150 && Math.abs(k.steerCmd) > 0.95;
}

function playerControl(k) {
  const inp = inputs[k.pn || 0];
  k.steerCmd = inp.axis || (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
  k.driftHeld = inp.drift;
  k.cap = MAX_SPEED;
}

function collide() {
  for (let i = 0; i < karts.length; i++) for (let j = i + 1; j < karts.length; j++) {
    const a = karts[i], b = karts[j];
    if (Math.abs(a.z - b.z) > 14) continue;
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), m = 34;
    if (d < m && d > 0.001) {
      const o = (m - d) / 2, nx = dx / d, ny = dy / d;
      a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o;
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel < 0) { const imp = rel * 0.6; a.vx += imp * nx; a.vy += imp * ny; b.vx -= imp * nx; b.vy -= imp * ny; }
      // Super-Cat rammt andere weg
      if ((a.catT > 0) !== (b.catT > 0)) {
        const cat = a.catT > 0 ? a : b, oth = cat === a ? b : a, sgn = cat === a ? 1 : -1;
        if (hit(oth, 'cat')) knock(oth, nx * sgn, ny * sgn, 420);
      }
    }
  }
}

function ranking() {
  const N = track.N;
  return karts.slice().sort((a, b) =>
    (b.finished - a.finished) || (a.finished ? a.finishTime - b.finishTime : (b.lap * N + b.idx) - (a.lap * N + a.idx)));
}

function fmt(t) {
  const m = Math.floor(t / 60), s = t - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
}

function update(dt) {
  simTime += dt;
  if (state === 'countdown') {
    cdTime -= dt; inputs[0].itemTap = inputs[1].itemTap = false;
    if (cdTime <= 0) { state = 'race'; raceTime = 0; }
  } else {
    raceTime += dt;
    ranking().forEach((k, i) => { k.place = i + 1; });
    for (const k of karts) {
      if (k.isP && !AUTO && !demo && state === 'race' && !k.finished) {
        playerControl(k);
        const ip = inputs[k.pn || 0];
        if (ip.itemTap) { ip.itemTap = false; useItem(k); }
      } else { aiControl(k); aiItems(k, dt); }
      tickItem(k, dt);
      physics(k, dt);
    }
    collide();
    updateWorld(dt);
    updateProjs(dt);
    updateDrops(dt);
    if (state === 'race' && players.every(h => h.finished)) { state = 'finished'; if (demo) nextDemo(); else showResult(); }
  }
  // Kamera
  for (const h of players) {
    const c = h.cam;
    c.ang += wrap(h.ang - c.ang) * Math.min(1, dt * 5);
    c.x = h.x - Math.cos(c.ang) * CAM_BACK;
    c.y = h.y - Math.sin(c.ang) * CAM_BACK;
  }
}

function nextDemo() { const rw = WORLDS.filter(w => w.ready); startRace(1 + Math.floor(Math.random() * 99999), { demo: true, len: 0, wid: 1, world: rw[Math.floor(Math.random() * rw.length)].id }); }
function again() { launch(() => startRace(track.seed, { len: track.len, wid: track.wid, world: track.world })); }
function newTrack() { if (mode === 'gp') return; mode = 'quick'; curWorld = randWorld(); launch(() => startRace(1 + Math.floor(Math.random() * 99999))); }
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
const loadEl = document.getElementById('loading');
function launch(fn) {
  loadEl.hidden = false;
  requestAnimationFrame(() => setTimeout(() => { try { fn(); } finally { loadEl.hidden = true; } }, 30));
}

/* ================= Strecken-Codes & Speicher ================= */
const SAVE_KEY = 'freshkart.saved';
const PAUSE = { x: 96, y: 54, w: 24, h: 22 };
const menuEl = document.getElementById('menu');
const homeEl = document.getElementById('home');
function codeOf(t) { return t.seed + '-' + 'KML'[t.len] + 'SNB'[t.wid] + (t.world === 'desert' ? 'D' : t.world === 'snow' ? 'W' : t.world === 'volcano' ? 'V' : ''); }
function parseCode(str) {
  const m = /^\s*#?(\d{1,9})(?:\s*-\s*([KML])([SNB])([WDV])?)?\s*$/i.exec(str || '');
  if (!m || !(parseInt(m[1], 10) > 0)) return null;
  return {
    seed: parseInt(m[1], 10),
    len: m[2] ? 'KML'.indexOf(m[2].toUpperCase()) : settings.len,
    wid: m[3] ? 'SNB'.indexOf(m[3].toUpperCase()) : settings.wid,
    world: m[4] ? ({ D: 'desert', W: 'snow', V: 'volcano' })[m[4].toUpperCase()] : 'forest',
  };
}
function loadSaved() {
  try {
    const a = JSON.parse(localStorage.getItem(SAVE_KEY) || '[]');
    return Array.isArray(a) ? a.filter(s => s && s.seed > 0).map(s => ({ ...s, len: s.len ?? 0, wid: s.wid ?? 0 })) : [];
  } catch (_) { return []; }
}
function storeSaved(a) { try { localStorage.setItem(SAVE_KEY, JSON.stringify(a)); } catch (_) {} }
const same = (s, t) => s.seed === t.seed && s.len === t.len && s.wid === t.wid && (s.world || 'forest') === (t.world || 'forest');
function isSaved(t) { return loadSaved().some(s => same(s, t)); }
function toggleSave(t, best) {
  const a = loadSaved(), i = a.findIndex(s => same(s, t));
  if (i >= 0) a.splice(i, 1); else a.unshift({ seed: t.seed, len: t.len, wid: t.wid, world: t.world, date: Date.now(), best: best || null });
  storeSaved(a);
}
function deleteSaved(code) { const c = parseCode(code); if (c) storeSaved(loadSaved().filter(s => !same(s, c))); }
function updateBest(t, time) {
  const a = loadSaved(), s = a.find(x => same(x, t));
  if (s && time && (!s.best || time < s.best)) { s.best = time; storeSaved(a); }
}
function savedHtml() {
  const saved = loadSaved();
  if (!saved.length) return '<p class="mut">Noch keine gespeichert.</p>';
  let h = '<ul class="saved">';
  for (const s of saved) {
    const c = codeOf(s);
    h += `<li><span>${s.world === 'desert' ? '🏜 ' : s.world === 'snow' ? '❄ ' : s.world === 'volcano' ? '🌋 ' : '🌲 '}#${c}${s.best ? ' · ' + fmt(s.best) : ''}</span><button data-a="load" data-k="${c}">Fahren</button><button class="alt" data-a="del" data-k="${c}">✕</button></li>`;
  }
  return h + '</ul>';
}

/* ================= Ergebnis ================= */
function showResultSplit() {
  const r = ranking(), el = document.getElementById('result');
  const pl = n => r.indexOf(karts.find(k => k.pn === n)) + 1;
  let h = `<h2>${pl(0) < pl(1) ? 'Spieler 1 gewinnt!' : 'Spieler 2 gewinnt!'}</h2><p class="mut">Spieler 1: Platz ${pl(0)} · Spieler 2: Platz ${pl(1)}</p><ol>`;
  r.forEach(k => { h += `<li class="${k.isP ? 'me' : ''}">${faceImg(k.id)}${esc(NAMES[k.id])}${k.finished ? ' · ' + fmt(k.finishTime) : ''}</li>`; });
  h += `</ol><div class="row"><button id="rAgain">Nochmal</button><button id="rNew">Neue Strecke</button></div><div class="row" style="margin-top:10px"><button class="alt" id="rHome">Hauptmenü</button></div>`;
  el.innerHTML = h; el.hidden = false;
  document.getElementById('rAgain').onclick = again; document.getElementById('rNew').onclick = newTrack; document.getElementById('rHome').onclick = () => showHome();
}
function showResult() {
  if (splitN > 1) return showResultSplit();
  const r = ranking(), place = r.indexOf(player) + 1, el = document.getElementById('result');
  if (mode === 'gp') return showGpResult(r, place, el);
  updateBest(track, player.finishTime);
  const draw = () => {
    let h = `<h2>${place === 1 ? '🏆 Platz 1!' : 'Platz ' + place}</h2><ol>`;
    r.forEach(k => { h += `<li class="${k.isP ? 'me' : ''}">${faceImg(k.id)}${esc(NAMES[k.id])}${k.finished ? ' · ' + fmt(k.finishTime) : ''}</li>`; });
    h += `</ol><div class="row"><button id="rAgain">Nochmal</button><button id="rNew">Neue Strecke</button></div>
      <div class="row" style="margin-top:10px"><button class="alt" id="rSave">${isSaved(track) ? '★ Strecke gespeichert' : '☆ Strecke speichern'} (#${codeOf(track)})</button></div>
      <div class="row" style="margin-top:10px"><button class="alt" id="rHome">Hauptmenü</button></div>`;
    el.innerHTML = h;
    document.getElementById('rAgain').onclick = again;
    document.getElementById('rNew').onclick = newTrack;
    document.getElementById('rSave').onclick = () => { toggleSave(track, player.finishTime); draw(); };
    document.getElementById('rHome').onclick = () => showHome();
  };
  draw(); el.hidden = false;
}

/* ================= Punktekonto & Welten ================= */
const ACC_KEY = 'freshkart.account';
const WORLDS = [                       // need = Punkte fürs Freischalten im Grand Prix (Platzhalterwerte)
  { id: 'forest', name: 'Wald', need: 0, ready: true },
  { id: 'desert', name: 'Wüste', need: 60, ready: true },
  { id: 'snow', name: 'Schnee', need: 140, ready: true },
  { id: 'volcano', name: 'Vulkan', need: 250, ready: true },
];
const account = { points: 0 };
let curWorld = 'forest';
function loadAccount() {
  try { const o = JSON.parse(localStorage.getItem(ACC_KEY) || '{}'); if (Number.isFinite(o.points) && o.points >= 0) account.points = Math.floor(o.points); } catch (_) {}
}
function saveAccount() { try { localStorage.setItem(ACC_KEY, JSON.stringify(account)); } catch (_) {} }
function addPoints(n) {
  const before = account.points;
  account.points += n; saveAccount();
  return WORLDS.filter(w => w.need > before && w.need <= account.points);   // neu freigeschaltet
}
const unlocked = w => account.points >= w.need;
function randSeed() { return 1 + Math.floor(Math.random() * 99999); }
function startQuick(world, split) { splitWant = !!split; mode = 'quick'; curWorld = world === 'random' ? randWorld() : (world || 'forest'); launch(() => startRace(randSeed())); }
function randWorld() { const rw = WORLDS.filter(w => w.ready); return rw[Math.floor(Math.random() * rw.length)].id; }

/* ================= Grand Prix ================= */
const GP_RACES = 3;
const GP_POINTS = [10, 8, 6, 4, 2, 1];
let gp = null;
function gpRace() { return startRace(gp.seeds[gp.i], { len: gp.len, wid: gp.wid, diff: gp.diff, world: gp.world }); }
function startGP(world) {
  const seeds = [];
  while (seeds.length < GP_RACES) { const s = randSeed(); if (!seeds.includes(s)) seeds.push(s); }   // 3 Kurse, bleiben für den ganzen GP fix
  mode = 'gp'; splitWant = false; curWorld = world || 'forest';
  gp = { i: 0, seeds, world: curWorld, len: settings.len, wid: settings.wid, diff: settings.diff, pts: [0, 0, 0, 0, 0, 0], sum: [0, 0, 0, 0, 0, 0], earned: 0, unlocked: [] };
  launch(gpRace);
}
function gpNext() { gp.i++; launch(gpRace); }
function gpStandings() {
  return karts.slice().sort((a, b) => (gp.pts[b.id] - gp.pts[a.id]) || (gp.sum[a.id] - gp.sum[b.id]) || (a.id - b.id));
}
function showGpResult(r, place, el) {
  const cur = gp.i, last = cur === GP_RACES - 1, earned = GP_POINTS[place - 1];
  r.forEach((k, idx) => { gp.pts[k.id] += GP_POINTS[idx]; gp.sum[k.id] += idx + 1; });
  gp.earned += earned;
  const newly = addPoints(earned); gp.unlocked.push(...newly);
  const list = (arr, fn) => '<ol>' + arr.map(fn).join('') + '</ol>';
  const medal = i => ['🥇', '🥈', '🥉'][i] || '';
  const raceList = list(r, (k, i) => `<li class="${k.isP ? 'me' : ''}">${faceImg(k.id)}${esc(NAMES[k.id])}${k.finished ? ' · ' + fmt(k.finishTime) : ''} <b>+${GP_POINTS[i]}</b></li>`);
  const st = gpStandings();
  const total = list(st, (k, i) => `<li class="${k.isP ? 'me' : ''}">${medal(i)} ${faceImg(k.id)}${esc(NAMES[k.id])} · ${gp.pts[k.id]} P.</li>`);
  const unl = ws => ws.length ? `<p class="unl">🔓 Neue Welt freigeschaltet: ${ws.map(w => esc(w.name)).join(', ')}</p>` : '';
  let h;
  if (!last) {
    h = `<h2>Platz ${place} · Rennen ${cur + 1}/${GP_RACES}</h2><p class="mut">+${earned} Punkte · Konto: ${account.points}</p>${unl(newly)}${raceList}<h3>Gesamtwertung</h3>${total}
      <div class="col"><button id="gN">Weiter: Rennen ${cur + 2}</button><button class="alt" id="gQ">Grand Prix abbrechen</button></div>`;
  } else {
    const fr = st.indexOf(player) + 1;
    const title = fr === 1 ? '🏆 Grand-Prix-Sieger!' : fr <= 3 ? `${medal(fr - 1)} Platz ${fr} im Grand Prix` : `Platz ${fr} im Grand Prix`;
    h = `<h2>${title}</h2><p class="mut">Dieser Grand Prix: +${gp.earned} Punkte · Konto: ${account.points}</p>${unl(gp.unlocked)}<h3>Endergebnis</h3>${total}
      <div class="col"><button id="gR">Neuer Grand Prix</button><button class="alt" id="gQ">Hauptmenü</button></div>`;
  }
  el.innerHTML = h; el.hidden = false;
  const on = (id, fn) => { const b = document.getElementById(id); if (b) b.onclick = fn; };
  on('gQ', () => showHome()); on('gN', gpNext); on('gR', () => startGP(gp.world));
}

/* ================= Pause-Menü ================= */
function openMenu() {
  if (demo || state === 'finished' || paused) return;
  paused = true; clearInput(); menuView = '';
  renderMenu(); menuEl.hidden = false;
}
let menuView = '';
function closeMenu() { paused = false; menuEl.hidden = true; menuView = ''; }
function renderMenu() {
  if (menuView === 'help') { menuEl.innerHTML = `<h2>Steuerung & Hilfe</h2>${helpHtml()}<div class="col"><button class="alt" data-a="helpback">Zurück</button></div><p class="mut">Belegung ändern: Hauptmenü → Steuerung</p>`; return; }
  const inGp = mode === 'gp';
  let h = `<h2>Pause</h2><div class="col">
    <button data-a="resume">Weiter</button>
    <button class="alt" data-a="restart">${inGp ? 'Rennen neu starten' : 'Neustart (#' + codeOf(track) + ')'}</button>`;
  if (!inGp) h += `<button class="alt" data-a="new">Neue Strecke</button>
    <button class="alt" data-a="save">${isSaved(track) ? '★ Gespeichert – entfernen' : '☆ Strecke speichern'}</button>`;
  h += `<button class="alt" data-a="help">❓ Steuerung & Hilfe</button><button class="alt" data-a="home">${inGp ? 'Grand Prix abbrechen' : 'Hauptmenü'}</button></div>`;
  if (!inGp) h += `<h3>Strecke per Code</h3>
    <div class="row"><input id="seedIn" type="text" inputmode="text" maxlength="14" placeholder="z.B. 4711 oder 4711-MND"><button data-a="go">Los</button></div>
    <h3>Gespeicherte Strecken</h3>${savedHtml()}`;
  menuEl.innerHTML = h + `<p class="mut">Fresh Kart v${VERSION}</p>`;
}
menuEl.addEventListener('click', e => {
  const b = e.target.closest('button[data-a]');
  if (!b) return;
  const a = b.dataset.a;
  if (a === 'resume') closeMenu();
  else if (a === 'help') { menuView = 'help'; renderMenu(); }
  else if (a === 'helpback') { menuView = ''; renderMenu(); }
  else if (a === 'restart') again();
  else if (a === 'new') newTrack();
  else if (a === 'save') { toggleSave(track); renderMenu(); }
  else if (a === 'home') showHome();
  else if (a === 'del') { deleteSaved(b.dataset.k); renderMenu(); }
  else if (a === 'load' || a === 'go') {
    const c = parseCode(a === 'go' ? document.getElementById('seedIn').value : b.dataset.k);
    if (c) { mode = 'quick'; launch(() => startRace(c.seed, c)); }
  }
});
canvas.addEventListener('pointerdown', e => {
  if (paused || demo || splitN > 1 || mode === 'menu' || state === 'finished') return;
  const r = canvas.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * W, y = ((e.clientY - r.top) / r.height) * H;
  if (x > PAUSE.x - 6 && x < PAUSE.x + PAUSE.w + 6 && y > PAUSE.y - 6 && y < PAUSE.y + PAUSE.h + 6) { e.preventDefault(); openMenu(); }
});
document.addEventListener('visibilitychange', () => { if (document.hidden) openMenu(); });

/* ================= Hauptmenü ================= */
let homeScreen = 'home', logoState = null, homeSplit = false;
function seg(key, names) {
  return '<div class="seg">' + names.map((n, i) => `<button class="${settings[key] === i ? 'sel' : ''}" data-a="set" data-k="${key}" data-v="${i}">${n}</button>`).join('') + '</div>';
}
function mountLogo() {
  const box = document.getElementById('logoBox');
  if (!box) return;
  const fallback = () => {
    logoState = 'fail';
    box.innerHTML = '<div class="flogo"><canvas id="logoKart" width="16" height="12"></canvas><div class="fl1">FRESH</div><div class="fl2">KART</div></div>';
    document.getElementById('logoKart').getContext('2d').drawImage(kartSprite(0), 0, 0);
  };
  if (logoState === 'fail') return fallback();
  const img = new Image();
  img.className = 'logoimg'; img.alt = 'Fresh Kart';
  img.onload = () => { logoState = 'ok'; box.innerHTML = ''; box.appendChild(img); };
  img.onerror = fallback;
  img.src = 'logo.png';
}
const WPV = {};
function worldPreview(id) {
  if (WPV[id]) return WPV[id];
  const w = 96, h = 54, hor = 24, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
  const wx = { forest: 'day', desert: 'hot', snow: 'wclear', volcano: 'vclear' }[id], X = WX[wx], P = PAL[id], WS = WORLD_SPR[id];
  const gr = g.createLinearGradient(0, 0, 0, hor); gr.addColorStop(0, X.sky[0]); gr.addColorStop(1, X.sky[1]); g.fillStyle = gr; g.fillRect(0, 0, w, hor + 1);
  const tri = (cx, bw, bh, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(cx - bw / 2, hor); g.lineTo(cx, hor - bh); g.lineTo(cx + bw / 2, hor); g.closePath(); g.fill(); };
  const hill = c => { g.fillStyle = c; g.beginPath(); g.moveTo(0, hor); for (let x = 0; x <= w; x += 4) g.lineTo(x, hor - 3 - 3 * Math.sin(x * 0.11 + id.length)); g.lineTo(w, hor); g.closePath(); g.fill(); };
  if (id === 'forest') { hill(X.hill); g.fillStyle = '#ffffff'; g.fillRect(14, 5, 12, 3); g.fillRect(60, 9, 14, 3); }
  if (id === 'desert') { g.fillStyle = '#fff2b0'; g.beginPath(); g.arc(78, 8, 5, 0, TAU); g.fill(); hill(X.dune[1]); tri(30, 26, 17, X.pyr[0]); tri(46, 16, 11, X.pyr[1]); hill(X.dune[0]); }
  if (id === 'snow') { g.fillStyle = '#fffbe0'; g.beginPath(); g.arc(80, 7, 4, 0, TAU); g.fill(); hill(X.dune[1]); tri(24, 28, 14, X.pyr[0]); tri(70, 20, 10, X.pyr[0]); hill(X.dune[0]); for (const hx of [44, 52, 58]) { g.fillStyle = '#9a6a48'; g.fillRect(hx, hor - 6, 5, 4); g.fillStyle = '#f4f8ff'; g.fillRect(hx - 1, hor - 8, 7, 2); } }
  if (id === 'volcano') { hill(X.dune[1]); tri(32, 40, 20, '#3a2a2c'); g.fillStyle = '#ff6a1a'; g.fillRect(28, hor - 20, 8, 2); g.fillStyle = 'rgba(80,68,72,.8)'; g.beginPath(); g.arc(32, hor - 25, 4, 0, TAU); g.arc(36, hor - 29, 3, 0, TAU); g.fill(); tri(74, 26, 11, '#3a2a2c'); hill(X.dune[0]); }
  g.fillStyle = P.g1; g.fillRect(0, hor, w, h - hor);
  g.fillStyle = P.g2; for (let q = 0; q < 6; q++) g.fillRect((q * 17 + 3) % w, hor + 4 + ((q * 7) % 20), 9, 2);
  const road = (c, k) => { g.fillStyle = c; g.beginPath(); g.moveTo(w / 2 - 3 * k, hor); g.lineTo(w / 2 + 3 * k, hor); g.lineTo(w / 2 + 34 * k, h); g.lineTo(w / 2 - 34 * k, h); g.closePath(); g.fill(); };
  road(P.curbB, 1.12); road(P.curbA, 1.04); road(P.roadA, 1);
  g.fillStyle = P.mid; for (let q = 0; q < 4; q++) g.fillRect(w / 2 - 1, hor + 3 + q * 8, 2, 4);
  const put = (spr, cx, by, sc) => { const sw = spr.width * sc, sh = spr.height * sc; g.drawImage(spr, cx - sw / 2, by - sh, sw, sh); };
  put(WS.trees[id === 'forest' ? 0 : id === 'snow' ? 1 : 0], 12, 40, id === 'forest' ? 1 : 1.3);
  put(WS.trees[id === 'snow' ? 0 : id === 'desert' ? 1 : 1], 86, 34, 1);
  put(WS.big, 78, 50, id === 'snow' ? 0.8 : 0.9);
  if (id === 'snow') put(snowSpr.snowman, 20, 52, 1.1);
  if (id === 'desert') put(desertSpr.cactus, 16, 52, 0.9);
  g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 2; g.strokeRect(0, 0, w, h);
  return (WPV[id] = cv.toDataURL());
}
function renderHome() {
  let h = '';
  if (homeScreen === 'home') {
    h = `<div id="logoBox"></div><div class="col">
      <button data-a="quick">▶ Schnelles Spiel</button>
      <button data-a="gpinfo">🏆 Grand Prix</button>
      <button class="alt" data-a="split">👥 Splitscreen (2 Spieler)</button>
      <button class="alt" data-a="tracks">★ Eigene Strecken</button>
      <button class="alt" data-a="settings">⚙ Einstellungen</button>
      <button class="alt" data-a="controls">🎮 Steuerung & Hilfe</button></div>
      <p class="mut">${faceImg(0)} ⭐ ${account.points} Punkte · ${esc(settings.name)} · CPU ${DIFF_NAMES[settings.diff]} · ${LEN_NAMES[settings.len]} · ${WID_NAMES[settings.wid]}</p>
      <p class="mut">Fresh Kart v${VERSION}</p>`;
  } else if (homeScreen === 'settings') {
    h = `<h2>Einstellungen</h2>
      <h3>Spielername</h3><div class="row"><input id="nameIn" type="text" maxlength="12" value="${esc(settings.name)}" placeholder="Spieler"></div>
      <h3>Dein Fahrer</h3><div class="builder"><div class="bprev"><img class="fbig" src="${faceURL(0)}" alt=""><canvas id="kartPrev" width="16" height="12"></canvas></div>
      ${[['skin', 'Haut', SKIN_N], ['eyes', 'Augen', EYES_N], ['mouth', 'Mund', MOUTH_N], ['acc', 'Extra', ACC_N]].map(([k, l, n]) => `<div class="brow"><span>${l}</span><button data-a="face" data-k="${k}" data-d="-1">◀</button><b>${n[settings.face[k]]}</b><button data-a="face" data-k="${k}" data-d="1">▶</button></div>`).join('')}
      <div class="bsw"><span>Kart</span>${PAL_K.map((c, i) => `<button class="sw${settings.kb === i ? ' on' : ''}" style="background:${c}" data-a="kcol" data-k="kb" data-v="${i}" aria-label="Kartfarbe"></button>`).join('')}</div>
      <div class="bsw"><span>Helm</span>${PAL_K.map((c, i) => `<button class="sw${settings.kc === i ? ' on' : ''}" style="background:${c}" data-a="kcol" data-k="kc" data-v="${i}" aria-label="Helmfarbe"></button>`).join('')}</div></div>
      <h3>CPU-Schwierigkeit</h3>${seg('diff', DIFF_NAMES)}
      <h3>Streckenlänge</h3>${seg('len', LEN_NAMES)}
      <h3>Streckenbreite</h3>${seg('wid', WID_NAMES)}
      <h3>Grafik</h3>${seg('gfx', ['Auto', 'Hoch', 'Niedrig'])}
      <h3>FPS-Anzeige</h3>${seg('fps', ['Aus', 'An'])}
      <p class="mut">Länge und Breite gelten für neue Strecken. „Lang“ braucht mehr Speicher und Ladezeit.</p>
      <div class="col"><button class="alt" data-a="back">Zurück</button></div>`;
  } else if (homeScreen === 'controls') {
    const rows = (grp, type) => ACTIONS.filter(a => type !== 'key2' || a !== 'pause').map(a => `<div class="krow"><span>${ACT_N[a]}</span>${[0, 1].map(sl => { const cp = capture && capture.type === type && capture.a === a && capture.s === sl; return `<button class="kb${cp ? ' cap' : ''}" data-a="cap" data-t="${type}" data-act="${a}" data-s="${sl}">${cp ? 'Drücke …' : (type === 'pad' ? padLabel : keyLabel)(settings[grp][a][sl])}</button>`; }).join('')}</div>`).join('');
    const gps = [...((navigator.getGamepads && navigator.getGamepads()) || [])].filter(g => g && g.connected);
    const capHint = capture ? `<p class="mut">${capture.type !== 'pad' ? 'Neue Taste drücken · Entf = leeren · Esc = abbrechen' : 'Taste drücken oder Stick bewegen'}</p><div class="col"><button class="alt" data-a="capx">Abbrechen</button></div>` : '';
    h = `<h2>Steuerung & Hilfe</h2>${helpHtml()}
      <h3>Tastatur</h3>${rows('keys', 'key')}${capture && capture.type === 'key' ? capHint : '<p class="mut">Auf eine Taste klicken, dann die neue Taste drücken. Pro Aktion zwei Belegungen.</p><div class="col"><button class="alt" data-a="kreset">Tastatur zurücksetzen</button></div>'}
      <h3>Tastatur Spieler 2 (Splitscreen)</h3>${rows('keys2', 'key2')}${capture && capture.type === 'key2' ? capHint : '<p class="mut">Im Splitscreen nutzt Spieler 1 nur die erste Belegung oben, Spieler 2 diese hier.</p>'}
      <h3>Controller</h3>${gps.length ? gps.map(g => `<p class="mut">🎮 ${esc(g.id.slice(0, 46))}${g.mapping === 'standard' ? '' : ' – ungewöhnliche Belegung, bei Bedarf unten selbst belegen'}</p>`).join('') : '<p class="mut">Kein Controller erkannt. Drücke eine Taste am Controller, der Browser meldet ihn erst dann.</p>'}
      ${rows('pad', 'pad')}${capture && capture.type === 'pad' ? capHint : '<p class="mut">Namen nach Xbox-Layout (PlayStation: A = ✕, B = ○, X = □, Y = △).</p><div class="col"><button class="alt" data-a="preset">Controller zurücksetzen</button></div>'}
      <h3>Controller-Reihenfolge (Splitscreen)</h3>${seg('padSwap', ['1. = Spieler 1', '1. = Spieler 2'])}
      <h3>Touch-Buttons</h3>${seg('touch', ['Auto', 'An', 'Aus'])}
      <h3>Button-Größe</h3>${seg('ts', ['Klein', 'Mittel', 'Groß'])}
      <div class="col" style="margin-top:8px"><button class="alt" data-a="tedit">Buttons anordnen</button></div>
      <p class="mut">Auto: Touch-Buttons erscheinen nur auf Touch-Geräten.</p>
      <div class="col" style="margin-top:10px"><button class="alt" data-a="back">Zurück</button></div>`;
  } else if (homeScreen === 'gp') {
    h = `<h2>Grand Prix</h2>
      <p class="mut" style="text-align:left">${GP_RACES} zufällige Kurse, die für den ganzen Grand Prix gleich bleiben. Die Punkte pro Rennen (${GP_POINTS.join(' / ')}) gehen aufs Punktekonto und schalten neue Welten frei.</p>
      <p style="margin:8px 0">⭐ Punktekonto: <b>${account.points}</b></p>
      <h3>Welt wählen</h3><div class="col">${WORLDS.map(w => {
        const im = `<img class="wimg" src="${worldPreview(w.id)}" alt="">`;
        if (!unlocked(w)) return `<button class="wcard lock" disabled>${im}<span>🔒 ${esc(w.name)} · ab ${w.need} P.</span></button>`;
        if (!w.ready) return `<button class="wcard lock" disabled>${im}<span>🔓 ${esc(w.name)} · bald</span></button>`;
        return `<button class="wcard" data-a="gpstart" data-w="${w.id}">${im}<span>▶ ${esc(w.name)}</span></button>`;
      }).join('')}</div>
      <p class="mut">CPU ${DIFF_NAMES[settings.diff]} · ${LEN_NAMES[settings.len]} · ${WID_NAMES[settings.wid]}</p>
      <div class="col" style="margin-top:10px"><button class="alt" data-a="back">Zurück</button></div>`;
  } else if (homeScreen === 'qworld') {
    h = `<h2>${homeSplit ? 'Splitscreen' : 'Schnelles Spiel'}</h2><h3>Welt wählen</h3><div class="col">${WORLDS.map(w => w.ready
      ? `<button class="wcard" data-a="qstart" data-w="${w.id}"><img class="wimg" src="${worldPreview(w.id)}" alt=""><span>▶ ${esc(w.name)}</span></button>`
      : `<button class="wcard lock" disabled><img class="wimg" src="${worldPreview(w.id)}" alt=""><span>${esc(w.name)} · bald</span></button>`).join('')}<button class="alt" data-a="qstart" data-w="random">🎲 Zufällige Welt</button></div>
      <div class="col" style="margin-top:10px"><button class="alt" data-a="back">Zurück</button></div>`;
  } else {
    h = `<h2>Eigene Strecken</h2><h3>Strecke per Code</h3>
      <div class="row"><input id="seedIn" type="text" maxlength="14" placeholder="z.B. 4711 oder 4711-MND"><button data-a="go">Los</button></div>
      <h3>Gespeichert</h3>${savedHtml()}
      <div class="col" style="margin-top:12px"><button class="alt" data-a="back">Zurück</button></div>`;
  }
  homeEl.innerHTML = '<div class="panel">' + h + '</div>';
  if (homeScreen === 'home') mountLogo();
  if (homeScreen === 'settings') { const kp = document.getElementById('kartPrev'); if (kp) kp.getContext('2d').drawImage(kartSprite(0), 0, 0); }
}
function showHome(screen) {
  mode = 'menu'; paused = false; menuEl.hidden = true; gp = null;
  document.getElementById('result').hidden = true;
  document.body.classList.add('in-menu');
  if (!demo) nextDemo();
  homeScreen = screen || 'home'; renderHome(); homeEl.hidden = false;
}
homeEl.addEventListener('click', e => {
  const b = e.target.closest('button[data-a]');
  if (!b) return;
  const a = b.dataset.a;
  if (a === 'split') { homeSplit = true; homeScreen = 'qworld'; renderHome(); }
  else if (a === 'quick') { homeSplit = false; const rw = WORLDS.filter(w => w.ready); if (rw.length > 1) { homeScreen = 'qworld'; renderHome(); } else startQuick(rw[0].id); }
  else if (a === 'qstart') startQuick(b.dataset.w, homeSplit);
  else if (a === 'gpinfo') { homeScreen = 'gp'; renderHome(); }
  else if (a === 'tracks' || a === 'settings' || a === 'controls') { homeScreen = a; renderHome(); }
  else if (a === 'back') { capture = null; homeSplit = false; homeScreen = 'home'; renderHome(); }
  else if (a === 'set') { settings[b.dataset.k] = parseInt(b.dataset.v, 10); saveSettings(); if (b.dataset.k === 'touch' || b.dataset.k === 'ts') applyTouch(); renderHome(); }
  else if (a === 'cap') { startCapture(b.dataset.t, b.dataset.act, +b.dataset.s); renderHome(); }
  else if (a === 'capx') finishCapture(null);
  else if (a === 'kreset') { settings.keys = cloneB(DEF_KEYS); settings.keys2 = cloneB(DEF_KEYS2); saveSettings(); renderHome(); }
  else if (a === 'preset') { settings.pad = cloneB(DEF_PAD); saveSettings(); renderHome(); }
  else if (a === 'tedit') startEdit();
  else if (a === 'face') { const k = b.dataset.k, n = { skin: SKINS.length, eyes: EYES_N.length, mouth: MOUTH_N.length, acc: ACC_N.length }[k]; settings.face[k] = (settings.face[k] + parseInt(b.dataset.d, 10) + n) % n; applyPlayerStyle(); saveSettings(); renderHome(); }
  else if (a === 'kcol') { settings[b.dataset.k] = parseInt(b.dataset.v, 10); applyPlayerStyle(); saveSettings(); renderHome(); }
  else if (a === 'gpstart') startGP(b.dataset.w);
  else if (a === 'del') { deleteSaved(b.dataset.k); renderHome(); }
  else if (a === 'load' || a === 'go') {
    const c = parseCode(a === 'go' ? document.getElementById('seedIn').value : b.dataset.k);
    if (c) { mode = 'quick'; splitWant = false; launch(() => startRace(c.seed, c)); }
  }
});
homeEl.addEventListener('input', e => {
  if (e.target.id !== 'nameIn') return;
  settings.name = e.target.value.trim().slice(0, 12) || 'Spieler';
  NAMES[0] = settings.name; saveSettings();
});

/* ================= Rendering ================= */
let gfxLow = false, autoLow = false;
const glows = [];   // [x, y, r, farbe] ...: nachts additiv nach dem Tint gezeichnet
let tunFade = 0, tunLast = 0;
function drawCeiling() {
  ctx.globalAlpha = Math.min(1, tunFade * 1.4);
  const gr = ctx.createLinearGradient(0, 0, 0, HOR); gr.addColorStop(0, '#0c0c12'); gr.addColorStop(1, '#30303a');
  ctx.fillStyle = gr; ctx.fillRect(0, 0, W, HOR + 1);
  const trav = cam.x * Math.cos(cam.ang) + cam.y * Math.sin(cam.ang);
  for (let k = 0; k < 14; k++) {
    const z = 40 + k * 40 - (((trav % 40) + 40) % 40);
    if (z < 26) continue;
    const y = HOR - (62 - CAM_H) * F / z;
    if (y < 0) continue;
    ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(0, y, W, Math.max(1, (4 * F) / z / 3));
    if (k % 2 === 0) glows.push(W / 2, y + 1, Math.max(1, (F / z) * 1.6), '#ffd070');
  }
  ctx.globalAlpha = 1;
}
function berg(x, w, h, c) {
  const b = HOR + 1, ay = b - h;
  ctx.fillStyle = c[0]; ctx.beginPath(); ctx.moveTo(x - w / 2, b); ctx.lineTo(x - w * 0.3, ay + h * 0.45); ctx.lineTo(x - w * 0.12, ay); ctx.lineTo(x + w * 0.05, ay + h * 0.2); ctx.lineTo(x + w * 0.2, ay + h * 0.05); ctx.lineTo(x + w * 0.5, b); ctx.closePath(); ctx.fill();
  ctx.fillStyle = c[1]; ctx.beginPath(); ctx.moveTo(x + w * 0.05, ay + h * 0.2); ctx.lineTo(x + w * 0.2, ay + h * 0.05); ctx.lineTo(x + w * 0.5, b); ctx.lineTo(x + w * 0.02, b); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(x - w * 0.14, ay + 2, 3, h * 0.4);
}
function volcano(x, w, h, c) {
  const b = HOR + 1, X = WX[track.weather];
  ctx.fillStyle = c[0]; ctx.beginPath(); ctx.moveTo(x - w / 2, b); ctx.lineTo(x - w * 0.1, b - h); ctx.lineTo(x + w * 0.1, b - h); ctx.lineTo(x + w / 2, b); ctx.closePath(); ctx.fill();
  ctx.fillStyle = c[1]; ctx.beginPath(); ctx.moveTo(x + w * 0.02, b - h); ctx.lineTo(x + w * 0.1, b - h); ctx.lineTo(x + w / 2, b); ctx.lineTo(x + w * 0.1, b); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ff6a1a'; ctx.fillRect(x - w * 0.1, b - h - 1, w * 0.2, 2);
  ctx.strokeStyle = 'rgba(255,110,30,.85)'; ctx.lineWidth = 1.4;
  for (const [d0, d1] of [[-0.06, -0.2], [0.03, 0.12], [0.08, 0.3]]) { ctx.beginPath(); ctx.moveTo(x + w * d0, b - h + 1); ctx.lineTo(x + w * d1, b - h * 0.35); ctx.stroke(); }
  for (let q = 0; q < 4; q++) { ctx.fillStyle = `rgba(78,66,70,${0.75 - q * 0.14})`; ctx.beginPath(); ctx.arc(x + Math.sin(simTime * 0.5 + q) * 3 + q * 3, b - h - 6 - q * 8, 5 + q * 1.5, 0, TAU); ctx.fill(); }
  if (X.glow || X.stars) glows.push(x, b - h, 5, '#ff6a1a');
}
function houses(x, night) {
  const b = HOR - 2;
  for (let q = 0; q < 3; q++) {
    const hw = 10 + q * 3, hx = x + (q - 1) * 17, hh = 7 + ((q * 5) % 3) * 2, top = b - hh;
    ctx.fillStyle = night ? '#4a3646' : '#9a6a48'; ctx.fillRect(hx - hw / 2, top, hw, hh);
    ctx.fillStyle = '#4a3a3a'; ctx.fillRect(hx + hw / 4, top - 6, 2, 5);
    ctx.fillStyle = '#f4f8ff'; ctx.beginPath(); ctx.moveTo(hx - hw / 2 - 2, top + 1); ctx.lineTo(hx, top - 5); ctx.lineTo(hx + hw / 2 + 2, top + 1); ctx.closePath(); ctx.fill();
    ctx.fillStyle = night ? '#ffd86a' : '#bfe0ff'; ctx.fillRect(hx - 2, top + 2, 3, 3);
    if (night) glows.push(hx - 0.5, top + 3.5, 2, '#ffd86a');
  }
}
function drawAurora() {
  ctx.globalCompositeOperation = 'lighter';
  const cols = ['90,255,170', '110,170,255', '200,110,255'];
  for (let x = 0; x < W; x += 3) {
    const a = cam.ang + Math.atan((x - W / 2) / F), amp = clamp(0.95 + Math.sin(a * 3.3 + simTime * 0.25) * 0.6, 0, 1);
    if (amp <= 0.02) continue;
    const y0 = 30 + 14 * Math.sin(a * 2 + simTime * 0.4), h = 40 + 16 * Math.sin(a * 5 - simTime * 0.7), c = cols[((a * 2.2 + 100) | 0) % 3];
    for (let q = 0; q < 4; q++) { ctx.fillStyle = `rgba(${c},${(0.3 * amp * (1 - q / 4)).toFixed(3)})`; ctx.fillRect(x, y0 + (q * h) / 4, 3, h / 4 + 1); }
  }
  ctx.globalCompositeOperation = 'source-over';
}
function drawGlows() {
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < glows.length; i += 4) {
    const x = glows[i], y = glows[i + 1], r = glows[i + 2], tw = 0.65 + 0.35 * Math.sin(simTime * 4 + i * 0.7);
    ctx.globalAlpha = 0.22 * tw; ctx.fillStyle = glows[i + 3]; ctx.beginPath(); ctx.arc(x, y, r * 3, 0, TAU); ctx.fill();
    ctx.globalAlpha = 0.95; ctx.fillStyle = glows[i + 3]; ctx.fillRect(x - r * 0.6, y - r * 0.6, r * 1.2, r * 1.2);
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}
function drawSnow() {
  const X = WX[track.weather], fl = X.flk, n = Math.round((gfxLow ? 34 : 75) * fl), gl = state === 'race' ? gustAt(raceTime, track.windPh) : 0;
  const vx = fl > 2 ? -120 - 60 * gl : -8, vy = X.flkUp ? -34 : X.flkSlow ? 24 : fl > 2 ? 95 : 38;
  ctx.fillStyle = X.flkCol || 'rgba(255,255,255,.88)'; if (X.flkUp) ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const sz = i % 4 === 0 ? 2 : 1, ph = i * 1.7;
    const x = ((((i * 0.618034) % 1) * W + Math.sin(simTime * 1.3 + ph) * 6 + simTime * vx) % W + W) % W, y = ((((i * 0.754877) % 1) * H + simTime * (vy + (i % 5) * 12)) % H + H) % H;
    ctx.fillRect(x, y, sz, sz);
  }
  ctx.globalCompositeOperation = 'source-over';
}
function pyramid(x, w, h, c) {
  const b = HOR + 1, ay = b - h;
  ctx.fillStyle = c[0]; ctx.beginPath(); ctx.moveTo(x, ay); ctx.lineTo(x - w / 2, b); ctx.lineTo(x + w * 0.1, b); ctx.closePath(); ctx.fill();
  ctx.fillStyle = c[1]; ctx.beginPath(); ctx.moveTo(x, ay); ctx.lineTo(x + w * 0.1, b); ctx.lineTo(x + w / 2, b); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,.13)';
  for (let yy = ay + 4; yy < b; yy += 4) { const f = (yy - ay) / h; ctx.fillRect(x - f * w / 2, yy, f * w, 1); }
}
function drawSky() {
  const X = WX[track.weather], desert = track.world === 'desert', snow = track.world === 'snow', volc = track.world === 'volcano';
  const g = ctx.createLinearGradient(0, 0, 0, HOR);
  g.addColorStop(0, X.sky[0]); g.addColorStop(1, X.sky[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, HOR + 1);
  if (X.stars) {
    ctx.fillStyle = '#fff';
    for (let i = 0; i < 46; i++) {
      const sx = W / 2 + wrap(i * 2.399 - cam.ang) * F, sy = 3 + ((i * 0.618034) % 1) * (HOR - 24);
      if (sx < 0 || sx > W || (i + ((simTime * 2) | 0)) % 9 === 0) continue;
      ctx.globalAlpha = 0.5 + 0.5 * ((i * 7) % 3) / 2; ctx.fillRect(sx | 0, sy | 0, i % 5 === 0 ? 2 : 1, i % 5 === 0 ? 2 : 1);
    }
    ctx.globalAlpha = 1;
  }
  if (X.moon) {
    const sx = W / 2 + wrap(0.35 - cam.ang) * F, sy = HOR - X.sunY - 12;
    if (sx > -30 && sx < W + 30) { ctx.fillStyle = 'rgba(190,205,255,.22)'; ctx.beginPath(); ctx.arc(sx, sy, 20, 0, TAU); ctx.fill(); ctx.fillStyle = '#eef2ff'; ctx.beginPath(); ctx.arc(sx, sy, 10, 0, TAU); ctx.fill(); ctx.fillStyle = X.sky[0]; ctx.beginPath(); ctx.arc(sx + 5, sy - 2, 8, 0, TAU); ctx.fill(); }
  } else if (X.sun) {
    const sx = W / 2 + wrap(0.35 - cam.ang) * F, sy = HOR - (desert || snow || volc ? X.sunY : 14);
    if (sx > -30 && sx < W + 30) { ctx.fillStyle = 'rgba(255,240,190,.35)'; ctx.beginPath(); ctx.arc(sx, sy, 22, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff6d0'; ctx.beginPath(); ctx.arc(sx, sy, 11, 0, TAU); ctx.fill(); }
  }
  if (X.cloud > 0) {
    ctx.fillStyle = X.cloudCol ? X.cloudCol : X.part === 'rain' ? 'rgba(120,130,140,.9)' : `rgba(255,255,255,${X.cloud})`;
    for (let c = 0; c < 7; c++) {
      const dx = wrap(c * 0.95 + 0.3 - cam.ang) * F, x = W / 2 + dx;
      if (x < -40 || x > W + 40) continue;
      const y = 18 + (c % 3) * 16;
      ctx.fillRect(x - 16, y, 32, 6); ctx.fillRect(x - 10, y - 4, 20, 5); ctx.fillRect(x - 22, y + 3, 14, 4);
    }
  }
  if (desert || snow || volc) {   // ferne Dünen, Pyramiden / Eisberge, nahe Dünen (+ Häuser)
    ctx.fillStyle = X.dune[1];
    for (let x = 0; x < W; x += 2) {
      const a = cam.ang + Math.atan((x - W / 2) / F);
      const h = 14 + 8 * Math.abs(Math.sin(a * 1.4 + 3)) + 3 * Math.sin(a * 5);
      ctx.fillRect(x, HOR - h, 2, h);
    }
    for (const p of track.pyr) { if (p[3] === 1) continue; const x = W / 2 + wrap(p[0] - cam.ang) * F; if (x > -60 && x < W + 60) (volc ? volcano : snow ? berg : pyramid)(x, p[1], p[2], X.pyr); }
    ctx.fillStyle = X.dune[0];
    for (let x = 0; x < W; x += 2) {
      const a = cam.ang + Math.atan((x - W / 2) / F);
      const h = 7 + 8 * Math.abs(Math.sin(a * 2.3 + 1)) + 3 * Math.sin(a * 6);
      ctx.fillRect(x, HOR - h, 2, h);
    }
    if (snow) for (const p of track.pyr) { if (p[3] !== 1) continue; const x = W / 2 + wrap(p[0] - cam.ang) * F; if (x > -50 && x < W + 50) houses(x, !!X.stars); }
  } else {
    ctx.fillStyle = X.hill;
    for (let x = 0; x < W; x += 2) {
      const a = cam.ang + Math.atan((x - W / 2) / F);
      const h = 16 + 9 * Math.sin(a * 3 + 1) + 6 * Math.sin(a * 7 + 2) + 3 * Math.sin(a * 17);
      ctx.fillRect(x, HOR - h, 2, h);
    }
  }
}

function drawGround() {
  const cs = Math.cos(cam.ang), sn = Math.sin(cam.ang), tex = track.tex32, rows = H - HOR - 1, step = gfxLow ? 2 : 1;
  const TN = TEXN, lim = TN - 1.01, OB = PAL[track.world].oob;
  for (let r = 0; r < rows; r++) {
    const dy = r + 1.5, k = CAM_H / dy, d = k * F, lat0 = (-W / 2) * k;
    let wx = (cam.x + cs * d - sn * lat0) * TS, wy = (cam.y + sn * d + cs * lat0) * TS;
    const sx = -sn * k * TS, sy = cs * k * TS, o = r * W;
    const ex = wx + sx * (W - 1), ey = wy + sy * (W - 1);
    if (wx >= 0 && wy >= 0 && ex >= 0 && ey >= 0 && wx < lim && wy < lim && ex < lim && ey < lim) {   // Schnellpfad ohne Bounds-Checks
      if (step === 1) for (let x = 0; x < W; x++) { g32[o + x] = tex[(wy | 0) * TN + (wx | 0)]; wx += sx; wy += sy; }
      else for (let x = 0; x < W; x += 2) { const v = tex[(wy | 0) * TN + (wx | 0)]; g32[o + x] = v; g32[o + x + 1] = v; wx += sx * 2; wy += sy * 2; }
    } else {
      for (let x = 0; x < W; x++) {
        const tx = wx | 0, ty = wy | 0;
        g32[o + x] = (tx >= 0 && tx < TN && ty >= 0 && ty < TN) ? tex[ty * TN + tx] : (((tx >> 6) + (ty >> 6)) & 1 ? OB[1] : OB[0]);
        wx += sx; wy += sy;
      }
    }
  }
  ctx.putImageData(groundImg, 0, HOR + 1);
  const X = WX[track.weather], f = X.fog, fh = X.fogH;
  const g = ctx.createLinearGradient(0, HOR, 0, HOR + fh);
  g.addColorStop(0, `rgba(${f[0]},${f[1]},${f[2]},1)`); g.addColorStop(1, `rgba(${f[0]},${f[1]},${f[2]},0)`);
  ctx.fillStyle = g; ctx.fillRect(0, HOR, W, fh);
}

function drawSand() {
  const gl = state === 'race' ? Math.abs(gustAt(raceTime, track.windPh)) : 0, n = (gfxLow ? 22 : 50) + (gl * (gfxLow ? 18 : 40) | 0);
  ctx.strokeStyle = 'rgba(240,215,160,.55)'; ctx.lineWidth = 1; ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const y = ((i * 0.754877) % 1) * (H - HOR) + HOR * 0.7, x = ((((i * 0.618034) % 1) * W - simTime * (150 + (i % 5) * 30)) % W + W) % W;
    ctx.moveTo(x, y); ctx.lineTo(x + 9 + gl * 12, y - 1);
  }
  ctx.stroke();
}
function drawRain() {
  const n = gfxLow ? 26 : 60;
  ctx.strokeStyle = 'rgba(225,235,255,.5)'; ctx.lineWidth = 1; ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const x = ((((i * 0.618034) % 1) * W - simTime * 35) % W + W) % W, y = (((i * 0.754877) % 1) * H + simTime * 300 + i * 13) % H;
    ctx.moveTo(x, y); ctx.lineTo(x - 3, y + 9);
  }
  ctx.stroke();
}

function drawSprites() {
  const cs = Math.cos(cam.ang), sn = Math.sin(cam.ang), list = [];
  const X = WX[track.weather], fogEnd = X.fogEnd, low = gfxLow;
  const add = (x, y, o, mz) => {
    const rx = x - cam.x, ry = y - cam.y, z = rx * cs + ry * sn;
    if (z < 14 || z > (fogEnd ? Math.min(mz || 1800, fogEnd) : (mz || 1800))) return;
    const sx = W / 2 + (-rx * sn + ry * cs) * F / z;
    if (sx < -60 || sx > W + 60) return;
    o.z = z; o.sx = sx; list.push(o);
  };
  const WS = WORLD_SPR[track.world], desert = track.world === 'desert';
  const tz = low ? 900 : 1500, dz = low ? 0 : (desert ? 800 : 560);
  for (const t of track.trees) add(t.x, t.y, t.o || (t.o = { spr: WS.trees[t.v], w: WS.treeW[t.v] * t.sz }), tz);
  if (dz) for (const d of track.decor) add(d.x, d.y, d.o || (d.o = { spr: WS.decor[d.v], w: WS.decorW[d.v] * d.sz }), d.v === 7 ? 1500 : dz);
  for (const p of track.posts) add(p.x, p.y, p.o || (p.o = p.kind ? { spr: WS.tunWall, w: 46, shadow: 0 } : { spr: WS.post, w: 32, shadow: 0 }), low ? 500 : 800);
  for (const p of track.portals) add(p.x, p.y, p.o || (p.o = { spr: WS.tunPortal, w: p.w, shadow: 0 }), 1400);
  if (WS.pair) for (const l of track.logs) {   // Schneemänner / Lavafelsen (zwei nebeneinander)
    const ox = -Math.sin(l.ang) * 13, oy = Math.cos(l.ang) * 13;
    add(l.x + ox, l.y + oy, l.o1 || (l.o1 = { spr: WS.pair, w: WS.pairW, shadow: 0.8 }));
    add(l.x - ox, l.y - oy, l.o2 || (l.o2 = { spr: WS.pair, w: WS.pairW, shadow: 0.8 }));
  } else for (const l of track.logs) add(l.x, l.y, l.o || (l.o = { spr: l.tilt > 0 ? forestSpr.logR : forestSpr.logL, w: 62, shadow: 0.9 }));
  for (const b of track.bouncers) add(b.x, b.y, { spr: WS.bounce, w: WS.bounceW * (1 + Math.max(0, b.t || 0) * 0.5), shadow: 0.7 });
  for (const a of track.animals) {
    const hr = a.hare, mv = a.state === 1, kd = a.kind || 0, o = { spr: hr ? (WS.smallMove && mv ? WS.smallMove : kd === 1 ? desertSpr.scarab : kd === 2 ? desertSpr.snake : WS.small) : WS.big, w: hr ? (WS.smallMove && mv ? WS.smallMoveW : kd === 1 ? 12 : kd === 2 ? 26 : WS.smallW) : WS.bigW, lift: mv && kd !== 2 ? Math.abs(Math.sin(simTime * (hr ? 16 : 11))) * (hr ? WS.smallHop : WS.bigHop) : 0, shadow: 0.8 };
    if (kd === 2 && mv) o.w *= 1 + 0.15 * Math.sin(simTime * 14);
    const dx_ = -track.nx[a.idx] * a.s, dy_ = -track.ny[a.idx] * a.s;   // Blickrichtung: zur Straße bzw. weiter in Laufrichtung
    o.flip = (dx_ * -sn + dy_ * cs) < 0;
    add(a.x, a.y, o, 1100);
  }
  for (const b of track.boxes) if (b.alive) add(b.x, b.y, { spr: SPR.box, w: 30, lift: 10 + Math.sin(simTime * 3 + b.idx) * 3, shadow: 0.7 });
  for (const c of track.crates) if (c.alive) add(c.x, c.y, { spr: SPR.crate, w: 34, shadow: 1 });
  for (const d of drops) add(d.x, d.y, d.type === 'slime' ? { spr: SPR.slime, w: 46, flat: true } : { spr: SPR.banana, w: 22, shadow: 0.6 });
  for (const p of projs) {
    const w = { green: 24, red: 24, blue: 28, rocket: 18, glove: 24 }[p.type];
    add(p.x, p.y, { spr: SPR[p.type], w, lift: 8, shadow: 0.7 });
  }
  for (const b of fireballs) {
    add(b.x, b.y, { spr: volcSpr.warn, w: 30 + 30 * (b.t / b.dur), flat: true });
    add(b.x, b.y, { spr: volcSpr.fireball, w: 22, lift: Math.pow(1 - b.t / b.dur, 1.4) * 170 + 6, shadow: 0.9 });
  }
  for (const f of fx) add(f.x, f.y, { fx: f });
  for (const k of karts) {
    if (k.respawnT > 0 && ((simTime * 12) | 0) % 2 === 0) continue;   // Blinken nach dem Zurücksetzen
    add(k.x, k.y, { spr: kartSprite(k.id), w: 38, lift: k.z - (k.sandT > 0 ? 4 : 0), shadow: 1, kart: k });
  }
  list.sort((a, b) => b.z - a.z);
  for (const it of list) {
    const s = F / it.z, by = HOR + CAM_H * s;
    if (it.fx) {
      const f = it.fx, p = f.t / f.dur, rr = (0.35 + 0.65 * p) * f.r * s;
      if (f.type === 'boom') {
        ctx.fillStyle = `rgba(255,${(190 - 120 * p) | 0},30,${0.9 - 0.75 * p})`;
        ctx.beginPath(); ctx.ellipse(it.sx, by - rr * 0.5, rr, rr * 0.8, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = `rgba(255,245,170,${0.9 - 0.9 * p})`;
        ctx.beginPath(); ctx.ellipse(it.sx, by - rr * 0.5, rr * 0.55, rr * 0.45, 0, 0, TAU); ctx.fill();
      } else {
        ctx.fillStyle = track.world === 'volcano' ? `rgba(120,114,122,${0.8 - 0.8 * p})` : track.world === 'snow' ? `rgba(244,248,255,${0.9 - 0.9 * p})` : `rgba(190,140,80,${0.85 - 0.85 * p})`;
        ctx.beginPath(); ctx.ellipse(it.sx, by - rr * 0.4, rr, rr * 0.6, 0, 0, TAU); ctx.fill();
      }
      continue;
    }
    if (fogEnd) ctx.globalAlpha = clamp(1 - (it.z - 160) / (fogEnd - 160), 0.04, 1);
    let spr = it.spr, dw = it.w * s, dh = dw * spr.height / spr.width;
    const k = it.kart;
    if (k) {
      dh = it.w * 0.75 * s;
      if (k.catT > 0) spr = tintedKart(k);
      if (k.spinT > 0) dw *= Math.max(0.18, Math.abs(Math.cos(k.spinPh)));
    }
    const lift = it.lift || 0, baseY = HOR + (CAM_H - lift) * s;
    if (it.shadow) {
      const sh = (it.shadow) * Math.max(0.4, 1 - lift / 120);
      ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(it.sx, by, dw * 0.5 * sh, dw * 0.13 * sh, 0, 0, TAU); ctx.fill();
    }
    if (it.flat) { dh = dw * 0.3; ctx.drawImage(spr, it.sx - dw / 2, by - dh * 0.7, dw, dh); continue; }
    if ((X.stars || spr.always) && spr.lights && dw > 8) for (const L of spr.lights) glows.push(it.sx - dw / 2 + L[0] * dw, baseY - dh + L[1] * dh, Math.max(1.2, dw * 0.05), L[2]);
    if (it.flip) { ctx.save(); ctx.translate(it.sx, 0); ctx.scale(-1, 1); ctx.drawImage(spr, -dw / 2, baseY - dh, dw, dh); ctx.restore(); }
    else ctx.drawImage(spr, it.sx - dw / 2, baseY - dh, dw, dh);
    if (k && k.catT > 0) {
      const cw = 20 * s, ch = cw * SPR.cat.height / SPR.cat.width;
      ctx.drawImage(SPR.cat, it.sx - cw / 2, baseY - dh - ch - 2 * s, cw, ch);
    }
  }
  ctx.globalAlpha = 1;
}

function text(s, x, y, size, align, col) {
  ctx.font = `bold ${size}px monospace`; ctx.textAlign = align; ctx.lineJoin = 'round';
  ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.strokeText(s, x, y);
  ctx.fillStyle = col || '#fff'; ctx.fillText(s, x, y);
}

function drawHUD() {
  if (demo) return;
  const place = ranking().indexOf(player) + 1;
  text(`P${place}/${karts.length}`, 6, 16, 14, 'left', '#ffe14d');
  text(`R ${clamp(player.lap + 1, 1, LAPS)}/${LAPS}`, 6, 32, 11, 'left');
  text(fmt(Math.max(0, raceTime)), W / 2, 14, 11, 'center');
  ctx.drawImage(track.mini, W - 66, 4);
  for (const k of karts) {
    ctx.fillStyle = k.isP ? '#ffffff' : KART_COLORS[k.id].b;
    const r = k.isP ? 2.5 : 2;
    ctx.fillRect(W - 66 + 32 + (k.x - TEX / 2) * MS - r, 4 + 32 + (k.y - TEX / 2) * MS - r, r * 2, r * 2);
  }
  text(`${Math.round(player.speed / MAX_SPEED * 100)} km/h`, 6, 46, 9, 'left', '#ddd');
  text(`${mode === 'gp' ? 'GP ' + (gp.i + 1) + '/' + GP_RACES : '#' + codeOf(track)} v${VERSION}`, W - 4, 78, 7, 'right', '#cfd8e3');
  if (state === 'countdown' && !paused) hintLines().forEach((l, i) => text(l, W / 2, HOR + 12 + i * 11, 8, 'center', '#ffe9a0'));
  // Item-Slot
  const sx0 = W / 2 - 15, sy0 = 20;
  ctx.fillStyle = 'rgba(10,10,20,.55)'; ctx.fillRect(sx0, sy0, 30, 30);
  ctx.strokeStyle = player.item ? '#ffe14d' : '#ffffff'; ctx.lineWidth = 2; ctx.strokeRect(sx0 + 1, sy0 + 1, 28, 28);
  let ic = null;
  if (player.itemRoll > 0) ic = SPR[ITEM_TYPES[Math.floor(simTime * 14) % ITEM_TYPES.length]];
  else if (player.item) ic = SPR[player.item];
  if (ic) { const sc = Math.min(22 / ic.width, 22 / ic.height), w = ic.width * sc, h = ic.height * sc; ctx.drawImage(ic, sx0 + 15 - w / 2, sy0 + 15 - h / 2, w, h); }
  // Pause-Symbol (Treffer wird in pointerdown auf dem Canvas geprüft)
  if (splitN === 1) {
    ctx.fillStyle = 'rgba(10,10,20,.55)'; ctx.fillRect(PAUSE.x, PAUSE.y, PAUSE.w, PAUSE.h);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(PAUSE.x + 7, PAUSE.y + 5, 3, 12); ctx.fillRect(PAUSE.x + 14, PAUSE.y + 5, 3, 12);
  }
  if (state === 'countdown') {
    const n = cdTime > 2.2 ? '3' : cdTime > 1.2 ? '2' : cdTime > 0.2 ? '1' : 'GO!';
    text(n, W / 2, HOR + 60, 40, 'center', n === 'GO!' ? '#6dff6d' : '#fff');
  } else if (state === 'race' && raceTime < 0.8) text('GO!', W / 2, HOR + 60, 40, 'center', '#6dff6d');
  if (projs.some(p => p.type === 'blue' && p.target === player) && ((simTime * 6) | 0) % 2 === 0) text('!! BLAUER PANZER !!', W / 2, HOR + 28, 9, 'center', '#ff5a5a');
  const wl = WX[track.weather].label;
  if (wl && raceTime < 3) text(wl, W / 2, HOR + 76, 9, 'center', '#d8ecff');
  if (settings.fps) text(`${fpsShow} fps${gfxLow ? ' (niedrig)' : ''}`, 6, 60, 8, 'left', '#9dff9d');
  if (player.respawnT > 0) text('ZURÜCK AUF DIE STRECKE', W / 2, HOR + 44, 9, 'center', '#ffe14d');
  if (player.catT > 0) {
    ctx.lineWidth = 3; ctx.strokeStyle = `hsl(${(simTime * 500) % 360},100%,60%)`; ctx.strokeRect(1.5, 1.5, W - 3, H - 3);
    text(`SUPER-CAT ${player.catT.toFixed(1)}`, W / 2, H - 86, 9, 'center', '#ffb02e');
  } else if (player.boostT > 0) text('BOOST', W / 2, H - 86, 12, 'center', '#ffb400');
  else if (player.drifting && player.driftT > 0.9) text('BOOST bereit', W / 2, H - 86, 9, 'center', '#ffb400');
}

function render() {
  const dts = clamp(simTime - tunLast, 0, 0.1); tunLast = simTime;
  if (splitN < 2 || views.length < 2 || players.length < 2) { renderView(dts); return; }
  const sv = { ctx, W, H, HOR, groundImg, g32, cam, player, tunFade };
  try {
    mainCtx.fillStyle = '#000'; mainCtx.fillRect(0, 0, canvas.width, canvas.height);
    views.forEach((v, i) => {
      ctx = v.cx; W = v.w; H = v.h; HOR = v.hor; groundImg = v.gi; g32 = v.g32; cam = players[i].cam; player = players[i]; tunFade = v.tf;
      renderView(dts);
      v.tf = tunFade;
      mainCtx.drawImage(v.cv, v.x, v.y);
    });
  } finally { ({ ctx, W, H, HOR, groundImg, g32, cam, player, tunFade } = sv); }
}
function renderView(dts) {
  glows.length = 0;
  tunFade += ((player && track.zone && track.zone[player.idx] === 2 ? 1 : 0) - tunFade) * Math.min(1, dts * 7);
  drawSky(); if (tunFade > 0.01) drawCeiling(); drawGround(); drawSprites();
  const X = WX[track.weather];
  if (tunFade > 0.01) { ctx.fillStyle = `rgba(6,6,14,${(0.55 * tunFade).toFixed(3)})`; ctx.fillRect(0, 0, W, H); }
  if (X.tint) { ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = X.tint; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'source-over'; }
  if (X.stars || tunFade > 0.3) {
    ctx.globalCompositeOperation = 'lighter';
    const gl = ctx.createRadialGradient(W / 2, H - 72, 4, W / 2, H - 72, 92);
    gl.addColorStop(0, 'rgba(120,100,60,.45)'); gl.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gl; ctx.fillRect(0, H - 170, W, 170);
    ctx.globalCompositeOperation = 'source-over';
  }
  if (X.aurora) drawAurora();
  if (glows.length) drawGlows();
  if (tunFade < 0.5) { if (X.part === 'rain') drawRain(); else if (X.part === 'sand') drawSand(); else if (X.part === 'snow') drawSnow(); }
  drawHUD();
  if ((track.weather === 'storm' || track.weather === 'blizzard') && state === 'race') {
    const ga = gustAt(raceTime, track.windPh);
    if (Math.abs(ga) > 0.3) {
      const dr = ga * (-Math.sin(cam.ang) * Math.cos(track.wind) + Math.cos(cam.ang) * Math.sin(track.wind));
      text(dr > 0 ? 'BÖE >>>' : '<<< BÖE', W / 2, 52, 11, 'center', '#ffd890');
    }
  }
}

/* ================= Setup ================= */
function layout() {
  const land = innerWidth > innerHeight * 1.1;
  layoutSplit = splitN; views = [];
  if (splitN > 1) {   // Splitscreen: Querformat = nebeneinander, Hochformat = übereinander; jede Hälfte rendert in eine eigene Zeichenfläche
    const gap = 2;
    if (land) { H = 270; W = clamp(Math.round(H * innerWidth / innerHeight), 480, 700); }
    else { W = 240; H = clamp(Math.round(W * (innerHeight / innerWidth)), 380, 560); }
    const vw = land ? ((W - gap) / 2) | 0 : W, vh = land ? H : ((H - gap) / 2) | 0;
    for (let i = 0; i < 2; i++) {
      const cv = document.createElement('canvas'); cv.width = vw; cv.height = vh;
      const cx = cv.getContext('2d', { alpha: false }); cx.imageSmoothingEnabled = false;
      const hor = Math.round(vh * 0.335), gi = cx.createImageData(vw, vh - hor - 1);
      views.push({ cv, cx, w: vw, h: vh, hor, gi, g32: new Uint32Array(gi.data.buffer), x: land ? (i ? W - vw : 0) : 0, y: land ? 0 : (i ? H - vh : 0), tf: 0 });
    }
    HOR = Math.round(H * 0.335);
  } else if (land) { H = 240; W = clamp(Math.round(H * innerWidth / innerHeight), 320, 560); HOR = Math.round(H * 0.335); }
  else { W = 216; H = clamp(Math.round(W * (innerHeight / innerWidth)), 330, 480); HOR = Math.round(H * 0.335); }
  ctx = mainCtx;
  canvas.width = W; canvas.height = H;
  const sc = Math.min(innerWidth / W, innerHeight / H);
  canvas.style.width = W * sc + 'px'; canvas.style.height = H * sc + 'px';
  groundImg = ctx.createImageData(W, H - HOR - 1);
  g32 = new Uint32Array(groundImg.data.buffer);
  ctx.imageSmoothingEnabled = false;
}

const editing = () => document.body.classList.contains('editing');
function bindBtn(id, key) {
  const el = document.getElementById(id);
  const on = e => { if (editing()) return; e.preventDefault(); touchHeld[key] = true; lastDev = 'touch'; syncInput(); el.classList.add('on'); try { el.setPointerCapture(e.pointerId); } catch (_) {} };
  const off = () => { touchHeld[key] = false; syncInput(); el.classList.remove('on'); };
  el.addEventListener('pointerdown', on);
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => el.addEventListener(ev, off));
  el.addEventListener('contextmenu', e => e.preventDefault());
}
bindBtn('bL', 'left'); bindBtn('bR', 'right'); bindBtn('bD', 'drift');
(() => {
  const el = document.getElementById('bI');
  el.addEventListener('pointerdown', e => { if (editing()) return; e.preventDefault(); lastDev = 'touch'; if (!paused) input.itemTap = true; el.classList.add('on'); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => el.addEventListener(ev, () => el.classList.remove('on')));
  el.addEventListener('contextmenu', e => e.preventDefault());
})();
document.getElementById('bNew').addEventListener('click', newTrack);

/* Touch-Buttons: Sichtbarkeit (Auto/An/Aus), Größe, frei verschiebbar (je Hoch-/Querformat) */
const TB_IDS = ['bL', 'bR', 'bD', 'bI'], TB_SIZE = { bL: 72, bR: 72, bD: 88, bI: 72 }, TS_SCALE = [0.8, 1, 1.25];
let touchSeen = false;
const orient = () => (innerWidth > innerHeight * 1.1 ? 'l' : 'p');
function applyTouch() {
  const coarse = !!(window.matchMedia && matchMedia('(pointer:coarse)').matches), m = settings.touch;
  document.body.classList.toggle('no-touch', !(m === 1 || (m === 0 && (coarse || touchSeen))));
  document.documentElement.style.setProperty('--ts', TS_SCALE[settings.ts]);
  const L = settings.tl[orient()];
  for (const id of TB_IDS) {
    const el = document.getElementById(id), st = el.style;
    if (L) { const w = TB_SIZE[id] * TS_SCALE[settings.ts]; st.left = (L[id][0] * innerWidth - w / 2) + 'px'; st.top = (L[id][1] * innerHeight - w / 2) + 'px'; st.right = st.bottom = 'auto'; }
    else st.left = st.top = st.right = st.bottom = '';
  }
}
function ensureCustom() {
  const o = orient();
  if (!settings.tl[o]) { const L = {}; for (const id of TB_IDS) { const r = document.getElementById(id).getBoundingClientRect(); L[id] = [clamp((r.left + r.width / 2) / innerWidth, 0, 1), clamp((r.top + r.height / 2) / innerHeight, 0, 1)]; } settings.tl[o] = L; }
}
function startEdit() { capture = null; homeEl.hidden = true; document.body.classList.add('editing'); document.getElementById('editBar').hidden = false; applyTouch(); }
function endEdit() { document.body.classList.remove('editing'); document.getElementById('editBar').hidden = true; homeEl.hidden = false; homeScreen = 'controls'; renderHome(); applyTouch(); }
for (const id of TB_IDS) {
  const el = document.getElementById(id); let drag = null;
  el.addEventListener('pointerdown', e => { if (!editing()) return; e.preventDefault(); e.stopImmediatePropagation(); ensureCustom(); const r = el.getBoundingClientRect(); drag = { dx: e.clientX - (r.left + r.width / 2), dy: e.clientY - (r.top + r.height / 2) }; try { el.setPointerCapture(e.pointerId); } catch (_) {} }, true);
  el.addEventListener('pointermove', e => { if (!drag) return; settings.tl[orient()][id] = [clamp((e.clientX - drag.dx) / innerWidth, 0.04, 0.96), clamp((e.clientY - drag.dy) / innerHeight, 0.04, 0.96)]; applyTouch(); });
  const end = () => { if (drag) { drag = null; saveSettings(); } };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
}
document.getElementById('eMinus').onclick = () => { settings.ts = clamp(settings.ts - 1, 0, 2); saveSettings(); applyTouch(); };
document.getElementById('ePlus').onclick = () => { settings.ts = clamp(settings.ts + 1, 0, 2); saveSettings(); applyTouch(); };
document.getElementById('eReset').onclick = () => { settings.tl[orient()] = null; saveSettings(); applyTouch(); };
document.getElementById('eDone').onclick = endEdit;
addEventListener('touchstart', () => { if (!touchSeen) { touchSeen = true; lastDev = 'touch'; applyTouch(); } }, { passive: true });
addEventListener('resize', applyTouch);

const typing = e => e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName);
addEventListener('keydown', e => {
  if (capture && capture.type !== 'pad') {
    e.preventDefault(); if (e.repeat) return;
    const t = keyToken(e);
    finishCapture(e.code === 'Escape' ? null : (t === 'Delete' || t === 'Backspace') ? '' : /^[A-Za-z0-9]{1,20}$/.test(t) ? t : null);
    return;
  }
  if (typing(e) || editing()) return;
  const t = keyToken(e);
  for (let p = 0; p < (splitN > 1 ? 2 : 1); p++) for (const a of ACTIONS) {
    if (a === 'pause' && p === 1) continue;
    if (!keySlots(p, a).includes(t)) continue;
    e.preventDefault(); lastDev = 'key';
    if (a === 'item') { if (!e.repeat && !paused) inputs[p].itemTap = true; }
    else if (a === 'pause') { if (!e.repeat) togglePause(); }
    else { keysDown.add(t); syncInput(); }
    return;
  }
});
addEventListener('keyup', e => { if (keysDown.delete(keyToken(e))) syncInput(); });
addEventListener('resize', layout);
addEventListener('blur', clearInput);
addEventListener('gamepadconnected', () => { lastDev = 'pad'; if (homeScreen === 'controls' && !homeEl.hidden && !capture) renderHome(); });
addEventListener('gamepaddisconnected', () => { if (homeScreen === 'controls' && !homeEl.hidden && !capture) renderHome(); });

loadSettings(); applyPlayerStyle(); loadAccount(); NAMES[0] = settings.name; applyTouch();
layout();
const hc = parseCode(location.hash.slice(1));
if (AUTO || hc) {
  mode = 'quick';
  startRace(hc ? hc.seed : 1 + Math.floor(Math.random() * 99999), hc ? { len: hc.len, wid: hc.wid } : {});
} else showHome();

let last = performance.now();
let fpsEMA = 16, slowT = 0, fpsShow = 60, fpsAcc = 0;
function frame(now) {
  pollPads();
  const raw = Math.min(100, now - last);
  const dt = Math.min(0.05, raw / 1000); last = now;
  fpsEMA = fpsEMA * 0.93 + raw * 0.07; fpsAcc += raw;
  if (fpsAcc > 500) { fpsShow = Math.round(1000 / fpsEMA); fpsAcc = 0; }
  if (settings.gfx === 0 && !paused && state === 'race') {   // Auto: bei dauerhaft niedriger Bildrate abspecken
    if (fpsEMA > 27) { slowT += raw / 1000; if (slowT > 2.5) autoLow = true; } else slowT = Math.max(0, slowT - raw / 1000);
  }
  gfxLow = settings.gfx === 2 || (settings.gfx === 0 && autoLow);
  if (!paused) update(dt);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});

window.__fk = {
  get karts() { return karts; }, get track() { return track; }, get projs() { return projs; }, get drops() { return drops; },
  get splitN() { return splitN; }, get players() { return players; }, inputs, setSplit(v) { splitWant = !!v; }, get views() { return views; },
  stats, settings, account, WORLDS, startRace, update, render, useItem, openMenu, closeMenu, startGP, showHome, get paused() { return paused; }, get mode() { return mode; }, get demo() { return demo; }, get gp() { return gp; },
};
})();
