'use strict';
/* Fresh Kart v0.0.3 – Mode-7-Prototyp
   Prozedurale Strecke, 6 Kart-Rennen, Items, Boost-Pads, Rampen, Kisten. */
(() => {
const VERSION = '0.1.0';

/* ================= Konfiguration ================= */
const W = 216;                 // interne Renderbreite (Pixel-Look)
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
const NAMES = ['Du', 'Kohlbert', 'Crappy', 'Inveni', 'Snake', 'Beatz'];
const KART_COLORS = [
  { b: '#e53935', c: '#ffffff' }, { b: '#1e88e5', c: '#ffeb3b' },
  { b: '#43a047', c: '#ffffff' }, { b: '#fdd835', c: '#e53935' },
  { b: '#8e24aa', c: '#ffffff' }, { b: '#fb8c00', c: '#1e88e5' },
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
const settings = { name: 'Spieler', diff: 1, len: 1, wid: 1 };
function loadSettings() {
  try {
    const o = JSON.parse(localStorage.getItem(SET_KEY) || '{}');
    if (typeof o.name === 'string' && o.name.trim()) settings.name = o.name.trim().slice(0, 12);
    for (const k of ['diff', 'len', 'wid']) if ([0, 1, 2].includes(o[k])) settings[k] = o[k];
  } catch (_) {}
}
function saveSettings() { try { localStorage.setItem(SET_KEY, JSON.stringify(settings)); } catch (_) {} }

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
const pack = (r, g, b) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
const GRASS1 = [0x3f, 0x9b, 0x3a], GRASS2 = [0x37, 0x91, 0x33];
const OOB1 = pack(...GRASS1), OOB2 = pack(...GRASS2);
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
const ctx = canvas.getContext('2d', { alpha: false });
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

function makeTrack(seed, len, wid) {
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
  const track = { seed, len, wid, N, px, py, ang, nx, ny, hw, fallback: !pts_ok };
  placeObjects(track);
  placeMud(track);
  buildTexture(track);
  placeTrees(track);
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
    t.ramps.push({ x: p.x, y: p.y, ang: ang[i], len: 70, wid: 74, idx: i });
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
    const np = 1 + (rnd() < 0.4 ? 1 : 0);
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
  g.fillStyle = css(GRASS1); g.fillRect(0, 0, TEX, TEX);
  g.fillStyle = css(GRASS2);
  for (let ty = 0; ty < TEX / 64; ty++) for (let tx = 0; tx < TEX / 64; tx++) if ((tx + ty) & 1) g.fillRect(tx * 64, ty * 64, 64, 64);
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
  const M = t.mud, mud = i => M[i] > 0.5;
  for (let i = 0; i < N; i++) band(i, 23, mud(i) ? '#6a5436' : '#c2a46a');
  for (let i = 0; i < N; i++) band(i, 9, mud(i) ? (((i >> 1) & 1) ? '#5b4529' : '#52402a') : ((i >> 1) & 1) ? '#ececec' : '#d62c2c');
  for (let i = 0; i < N; i++) band(i, 0, mud(i) ? (((i / 3) | 0) & 1 ? '#7b5c3a' : '#765837') : ((i / 3) | 0) & 1 ? '#5b5d6e' : '#545668');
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
    lat(i, -0.55, -0.3, '#5a4028'); lat(i, 0.3, 0.55, '#5a4028');
    lat(i, -0.1, 0.1, '#8a6a44');
    for (let q = 0; q < 3; q++) {
      const l = (rm() * 2 - 1) * hw[i] * 0.95, r = 2 + rm() * 4;
      g.fillStyle = rm() < 0.6 ? '#4e3a22' : '#8d6d46';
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
  // Mittelstrich
  g.strokeStyle = '#e6e6f0'; g.lineWidth = 3; g.lineCap = 'butt';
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
  const rnd = mulberry32(t.seed * 31 + 7), trees = [];
  const cap = Math.round(170 * (TEX / 2048) ** 2), maxTries = Math.round((cap * 900) / 170);
  for (let tries = 0; tries < maxTries && trees.length < cap; tries++) {
    const i = Math.floor(rnd() * t.N), side = rnd() < 0.5 ? -1 : 1;
    const off = ROAD_W / 2 + 75 + rnd() * 280;
    const x = t.px[i] + t.nx[i] * side * off, y = t.py[i] + t.ny[i] * side * off;
    if (x < 40 || y < 40 || x > TEX - 40 || y > TEX - 40) continue;
    let ok = true;
    for (let j = 0; j < t.N && ok; j += 2) if (Math.hypot(x - t.px[j], y - t.py[j]) < ROAD_W / 2 + 60) ok = false;
    for (let j = 0; j < trees.length && ok; j++) if (Math.hypot(x - trees[j].x, y - trees[j].y) < 45) ok = false;
    if (ok) {   // Baumart nach Gebiet geclustert: Fichtenwald, Laubwald, Birkenhain
      const h = hash2(Math.floor(x / 520), Math.floor(y / 520) + t.seed), q = rnd();
      const v = h < 0.4 ? (q < 0.72 ? 0 : q < 0.9 ? 1 : 2) : h < 0.75 ? (q < 0.7 ? 1 : q < 0.85 ? 0 : 2) : (q < 0.65 ? 2 : q < 0.85 ? 1 : 0);
      trees.push({ x, y, v, sz: 0.8 + rnd() * 0.45 });
    }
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
function kartSprite(i) {
  if (kartSprites[i]) return kartSprites[i];
  const { b, c } = KART_COLORS[i];
  return (kartSprites[i] = mk(KART_ROWS, { c, b, d: shade(b, -0.38), s: '#f2c28b', k: '#1a1a1a', w: '#ffffff' }));
}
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
let track = null, karts = [], player = null;
let projs = [], drops = [], fx = [];
let state = 'countdown', cdTime = 3.2, raceTime = 0, simTime = 0, paused = false, demo = false, mode = 'menu', raceDiff = 1;
const cam = { x: 0, y: 0, ang: 0 };
const input = { left: false, right: false, drift: false, itemTap: false };
const stats = { use: {}, hits: 0, jumps: 0, crates: 0, pads: 0, boxes: 0 };

function startRace(seed, o = {}) {
  seed = seed | 0 || 1;
  const len = o.len ?? settings.len, wid = o.wid ?? settings.wid;
  demo = !!o.demo;
  if (!track || track.seed !== seed || track.len !== len || track.wid !== wid) { track = null; track = makeTrack(seed, len, wid); }
  raceDiff = o.diff ?? settings.diff;
  try { history.replaceState(null, '', demo || mode === 'gp' ? location.pathname + location.search : '#' + codeOf(track)); } catch (_) {}
  const N = track.N, rnd = mulberry32(seed + 99), D = DIFFS[raceDiff];
  projs = []; drops = []; fx = [];
  for (const b of track.boxes) { b.alive = true; b.t = 0; }
  for (const c of track.crates) { c.alive = true; c.t = 0; }
  karts = [];
  const slots = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) slots.push({ r, c });
  const playerSlot = 4;
  let cpuId = 1;
  for (let s = 0; s < 6; s++) {
    const isP = s === playerSlot, id = isP ? 0 : cpuId++;
    const { r, c } = slots[s];
    const idx = (N - 5 - r * 4 + N) % N, lat = c ? 30 : -30;
    const k = {
      id, isP, idx, lap: -1, finished: false, finishTime: 0, place: s + 1,
      x: track.px[idx] + track.nx[idx] * lat, y: track.py[idx] + track.ny[idx] * lat,
      ang: track.ang[idx], vx: 0, vy: 0, speed: 0, steer: 0, steerCmd: 0, cap: MAX_SPEED,
      driftHeld: false, drifting: false, wasDrift: false, driftT: 0, boostT: 0, boostPow: 1.3, dist: 0,
      z: 0, vz: 0, rampCd: 0, invT: 0, catT: 0, spinT: 0, spinPh: 0, slimeT: 0, kvx: 0, kvy: 0,
      item: null, itemRoll: 0, itemWait: 0, itemDelay: 2, safeIdx: idx, safeLap: -1, farT: 0, respawnT: 0,
      skill: D.skill[0] + rnd() * (D.skill[1] - D.skill[0]), lane: (rnd() - 0.5) * 50, ph: rnd() * 6,
    };
    karts.push(k);
  }
  karts.sort((a, b) => a.id - b.id);
  player = karts[0];
  state = demo ? 'race' : 'countdown'; cdTime = demo ? 0 : 3.2; raceTime = 0; simTime = 0;
  cam.ang = player.ang;
  cam.x = player.x - Math.cos(cam.ang) * CAM_BACK; cam.y = player.y - Math.sin(cam.ang) * CAM_BACK;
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
  k.drifting = false; k.driftT = 0; k.boostT = 0; k.spinT = 0; k.slimeT = 0; k.catT = 0;
  k.respawnT = 1.6; k.invT = 2.6; k.farT = 0; k.rampCd = 0.6;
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
    if (k.z <= 0) { k.z = 0; k.vz = 0; k.rampCd = 0.6; }
  }
  const air = k.z > 0.5;
  if (k.rampCd > 0) k.rampCd -= dt;
  if (k.invT > 0) k.invT -= dt;
  if (k.catT > 0) k.catT -= dt;
  if (k.slimeT > 0) k.slimeT -= dt;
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
  if (k.spinT > 0) mult *= 0.25;
  const cap = k.cap * mult;
  const fast = k.boostT > 0 || k.catT > 0;
  if (sp < cap) sp = Math.min(cap, sp + (fast ? 900 : 260) * dt);
  else sp = Math.max(cap, sp - (off ? 500 : k.slimeT > 0 ? 700 : 200) * dt);
  k.ang += k.steer * 2.3 * Math.min(1, sp / 120) * (drifting ? 1.55 : 1) * (air ? 0.3 : 1) * dt;
  const grip = drifting ? 1.8 : 10 - 6.5 * mudm, f = 1 - Math.exp(-grip * dt);
  k.vx += (Math.cos(k.ang) * sp - k.vx) * f;
  k.vy += (Math.sin(k.ang) * sp - k.vy) * f;
  const kd = Math.exp(-4.5 * dt);
  k.kvx *= kd; k.kvy *= kd;
  k.x = clamp(k.x + (k.vx + k.kvx) * dt, 30, TEX - 30);
  k.y = clamp(k.y + (k.vy + k.kvy) * dt, 30, TEX - 30);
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
        if (Math.abs(lx) < r.len / 2 && Math.abs(ly) < r.wid / 2) { k.vz = 140 + k.speed * 0.34; k.z = 0.1; stats.jumps++; break; }
      }
    }
  }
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
  const delta = (player.lap * N + player.idx) - (k.lap * N + k.idx);
  const D = DIFFS[raceDiff], rub = clamp(1 + ((delta * STEP) / 5600) * D.rubK, D.rubMin, D.rubMax);   // Abstand in Weltmetern, nicht in Rundenbruchteilen (sonst wirkt es auf langen Strecken kaum)
  k.cap = Math.min(MAX_SPEED * k.skill * rub, limit);
  k.driftHeld = !!D.drift && k.speed > 150 && Math.abs(k.steerCmd) > 0.95;
}

function playerControl(k) {
  k.steerCmd = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  k.driftHeld = input.drift;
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
    cdTime -= dt; input.itemTap = false;
    if (cdTime <= 0) { state = 'race'; raceTime = 0; }
  } else {
    raceTime += dt;
    ranking().forEach((k, i) => { k.place = i + 1; });
    for (const k of karts) {
      if (k.isP && !AUTO && !demo && state === 'race') {
        playerControl(k);
        if (input.itemTap) { input.itemTap = false; useItem(k); }
      } else { aiControl(k); aiItems(k, dt); }
      tickItem(k, dt);
      physics(k, dt);
    }
    collide();
    updateWorld(dt);
    updateProjs(dt);
    updateDrops(dt);
    if (state === 'race' && player.finished) { state = 'finished'; if (demo) nextDemo(); else showResult(); }
  }
  // Kamera
  cam.ang += wrap(player.ang - cam.ang) * Math.min(1, dt * 5);
  cam.x = player.x - Math.cos(cam.ang) * CAM_BACK;
  cam.y = player.y - Math.sin(cam.ang) * CAM_BACK;
}

function nextDemo() { startRace(1 + Math.floor(Math.random() * 99999), { demo: true, len: 0, wid: 1 }); }
function again() { launch(() => startRace(track.seed, { len: track.len, wid: track.wid })); }
function newTrack() { if (mode === 'gp') return; mode = 'quick'; launch(() => startRace(1 + Math.floor(Math.random() * 99999))); }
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
function codeOf(t) { return t.seed + '-' + 'KML'[t.len] + 'SNB'[t.wid]; }
function parseCode(str) {
  const m = /^\s*#?(\d{1,9})(?:\s*-\s*([KML])([SNB]))?\s*$/i.exec(str || '');
  if (!m || !(parseInt(m[1], 10) > 0)) return null;
  return {
    seed: parseInt(m[1], 10),
    len: m[2] ? 'KML'.indexOf(m[2].toUpperCase()) : settings.len,
    wid: m[3] ? 'SNB'.indexOf(m[3].toUpperCase()) : settings.wid,
  };
}
function loadSaved() {
  try {
    const a = JSON.parse(localStorage.getItem(SAVE_KEY) || '[]');
    return Array.isArray(a) ? a.filter(s => s && s.seed > 0).map(s => ({ ...s, len: s.len ?? 0, wid: s.wid ?? 0 })) : [];
  } catch (_) { return []; }
}
function storeSaved(a) { try { localStorage.setItem(SAVE_KEY, JSON.stringify(a)); } catch (_) {} }
const same = (s, t) => s.seed === t.seed && s.len === t.len && s.wid === t.wid;
function isSaved(t) { return loadSaved().some(s => same(s, t)); }
function toggleSave(t, best) {
  const a = loadSaved(), i = a.findIndex(s => same(s, t));
  if (i >= 0) a.splice(i, 1); else a.unshift({ seed: t.seed, len: t.len, wid: t.wid, date: Date.now(), best: best || null });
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
    h += `<li><span>#${c}${s.best ? ' · ' + fmt(s.best) : ''}</span><button data-a="load" data-k="${c}">Fahren</button><button class="alt" data-a="del" data-k="${c}">✕</button></li>`;
  }
  return h + '</ul>';
}

/* ================= Ergebnis ================= */
function showResult() {
  const r = ranking(), place = r.indexOf(player) + 1, el = document.getElementById('result');
  if (mode === 'gp') return showGpResult(r, place, el);
  updateBest(track, player.finishTime);
  const draw = () => {
    let h = `<h2>${place === 1 ? '🏆 Platz 1!' : 'Platz ' + place}</h2><ol>`;
    r.forEach(k => { h += `<li class="${k.isP ? 'me' : ''}">${esc(NAMES[k.id])}${k.finished ? ' · ' + fmt(k.finishTime) : ''}</li>`; });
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
  { id: 'desert', name: 'Wüste', need: 60, ready: false },
  { id: 'snow', name: 'Schnee', need: 140, ready: false },
  { id: 'volcano', name: 'Vulkan', need: 250, ready: false },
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
function startQuick(world) { mode = 'quick'; curWorld = world || 'forest'; launch(() => startRace(randSeed())); }

/* ================= Grand Prix ================= */
const GP_RACES = 3;
const GP_POINTS = [10, 8, 6, 4, 2, 1];
let gp = null;
function gpRace() { return startRace(gp.seeds[gp.i], { len: gp.len, wid: gp.wid, diff: gp.diff }); }
function startGP(world) {
  const seeds = [];
  while (seeds.length < GP_RACES) { const s = randSeed(); if (!seeds.includes(s)) seeds.push(s); }   // 3 Kurse, bleiben für den ganzen GP fix
  mode = 'gp'; curWorld = world || 'forest';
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
  const raceList = list(r, (k, i) => `<li class="${k.isP ? 'me' : ''}">${esc(NAMES[k.id])}${k.finished ? ' · ' + fmt(k.finishTime) : ''} <b>+${GP_POINTS[i]}</b></li>`);
  const st = gpStandings();
  const total = list(st, (k, i) => `<li class="${k.isP ? 'me' : ''}">${medal(i)} ${esc(NAMES[k.id])} · ${gp.pts[k.id]} P.</li>`);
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
  paused = true; input.left = input.right = input.drift = false;
  renderMenu(); menuEl.hidden = false;
}
function closeMenu() { paused = false; menuEl.hidden = true; }
function renderMenu() {
  const inGp = mode === 'gp';
  let h = `<h2>Pause</h2><div class="col">
    <button data-a="resume">Weiter</button>
    <button class="alt" data-a="restart">${inGp ? 'Rennen neu starten' : 'Neustart (#' + codeOf(track) + ')'}</button>`;
  if (!inGp) h += `<button class="alt" data-a="new">Neue Strecke</button>
    <button class="alt" data-a="save">${isSaved(track) ? '★ Gespeichert – entfernen' : '☆ Strecke speichern'}</button>`;
  h += `<button class="alt" data-a="home">${inGp ? 'Grand Prix abbrechen' : 'Hauptmenü'}</button></div>`;
  if (!inGp) h += `<h3>Strecke per Code</h3>
    <div class="row"><input id="seedIn" type="text" inputmode="text" maxlength="14" placeholder="z.B. 4711 oder 4711-MN"><button data-a="go">Los</button></div>
    <h3>Gespeicherte Strecken</h3>${savedHtml()}`;
  menuEl.innerHTML = h + `<p class="mut">Fresh Kart v${VERSION}</p>`;
}
menuEl.addEventListener('click', e => {
  const b = e.target.closest('button[data-a]');
  if (!b) return;
  const a = b.dataset.a;
  if (a === 'resume') closeMenu();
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
  if (paused || demo || mode === 'menu' || state === 'finished') return;
  const r = canvas.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * W, y = ((e.clientY - r.top) / r.height) * H;
  if (x > PAUSE.x - 6 && x < PAUSE.x + PAUSE.w + 6 && y > PAUSE.y - 6 && y < PAUSE.y + PAUSE.h + 6) { e.preventDefault(); openMenu(); }
});
document.addEventListener('visibilitychange', () => { if (document.hidden) openMenu(); });

/* ================= Hauptmenü ================= */
let homeScreen = 'home', logoState = null;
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
function renderHome() {
  let h = '';
  if (homeScreen === 'home') {
    h = `<div id="logoBox"></div><div class="col">
      <button data-a="quick">▶ Schnelles Spiel</button>
      <button data-a="gpinfo">🏆 Grand Prix</button>
      <button class="alt" data-a="tracks">★ Eigene Strecken</button>
      <button class="alt" data-a="settings">⚙ Einstellungen</button></div>
      <p class="mut">⭐ ${account.points} Punkte · ${esc(settings.name)} · CPU ${DIFF_NAMES[settings.diff]} · ${LEN_NAMES[settings.len]} · ${WID_NAMES[settings.wid]}</p>
      <p class="mut">Fresh Kart v${VERSION}</p>`;
  } else if (homeScreen === 'settings') {
    h = `<h2>Einstellungen</h2>
      <h3>Spielername</h3><div class="row"><input id="nameIn" type="text" maxlength="12" value="${esc(settings.name)}" placeholder="Spieler"></div>
      <h3>CPU-Schwierigkeit</h3>${seg('diff', DIFF_NAMES)}
      <h3>Streckenlänge</h3>${seg('len', LEN_NAMES)}
      <h3>Streckenbreite</h3>${seg('wid', WID_NAMES)}
      <p class="mut">Länge und Breite gelten für neue Strecken. „Lang“ braucht mehr Speicher und Ladezeit.</p>
      <div class="col"><button class="alt" data-a="back">Zurück</button></div>`;
  } else if (homeScreen === 'gp') {
    h = `<h2>Grand Prix</h2>
      <p class="mut" style="text-align:left">${GP_RACES} zufällige Kurse, die für den ganzen Grand Prix gleich bleiben. Die Punkte pro Rennen (${GP_POINTS.join(' / ')}) gehen aufs Punktekonto und schalten neue Welten frei.</p>
      <p style="margin:8px 0">⭐ Punktekonto: <b>${account.points}</b></p>
      <h3>Welt wählen</h3><div class="col">${WORLDS.map(w => {
        if (!unlocked(w)) return `<button disabled>🔒 ${esc(w.name)} · ab ${w.need} P.</button>`;
        if (!w.ready) return `<button disabled>🔓 ${esc(w.name)} · bald</button>`;
        return `<button data-a="gpstart" data-w="${w.id}">▶ ${esc(w.name)}</button>`;
      }).join('')}</div>
      <p class="mut">CPU ${DIFF_NAMES[settings.diff]} · ${LEN_NAMES[settings.len]} · ${WID_NAMES[settings.wid]}</p>
      <div class="col" style="margin-top:10px"><button class="alt" data-a="back">Zurück</button></div>`;
  } else if (homeScreen === 'qworld') {
    h = `<h2>Schnelles Spiel</h2><h3>Welt wählen</h3><div class="col">${WORLDS.map(w => w.ready
      ? `<button data-a="qstart" data-w="${w.id}">▶ ${esc(w.name)}</button>`
      : `<button disabled>${esc(w.name)} · bald</button>`).join('')}</div>
      <div class="col" style="margin-top:10px"><button class="alt" data-a="back">Zurück</button></div>`;
  } else {
    h = `<h2>Eigene Strecken</h2><h3>Strecke per Code</h3>
      <div class="row"><input id="seedIn" type="text" maxlength="14" placeholder="z.B. 4711 oder 4711-MN"><button data-a="go">Los</button></div>
      <h3>Gespeichert</h3>${savedHtml()}
      <div class="col" style="margin-top:12px"><button class="alt" data-a="back">Zurück</button></div>`;
  }
  homeEl.innerHTML = '<div class="panel">' + h + '</div>';
  if (homeScreen === 'home') mountLogo();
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
  if (a === 'quick') { const rw = WORLDS.filter(w => w.ready); if (rw.length > 1) { homeScreen = 'qworld'; renderHome(); } else startQuick(rw[0].id); }
  else if (a === 'qstart') startQuick(b.dataset.w);
  else if (a === 'gpinfo') { homeScreen = 'gp'; renderHome(); }
  else if (a === 'tracks' || a === 'settings') { homeScreen = a; renderHome(); }
  else if (a === 'back') { homeScreen = 'home'; renderHome(); }
  else if (a === 'set') { settings[b.dataset.k] = parseInt(b.dataset.v, 10); saveSettings(); renderHome(); }
  else if (a === 'gpstart') startGP(b.dataset.w);
  else if (a === 'del') { deleteSaved(b.dataset.k); renderHome(); }
  else if (a === 'load' || a === 'go') {
    const c = parseCode(a === 'go' ? document.getElementById('seedIn').value : b.dataset.k);
    if (c) { mode = 'quick'; launch(() => startRace(c.seed, c)); }
  }
});
homeEl.addEventListener('input', e => {
  if (e.target.id !== 'nameIn') return;
  settings.name = e.target.value.trim().slice(0, 12) || 'Spieler';
  NAMES[0] = settings.name; saveSettings();
});

/* ================= Rendering ================= */
function drawSky() {
  const g = ctx.createLinearGradient(0, 0, 0, HOR);
  g.addColorStop(0, '#3b8fe0'); g.addColorStop(1, '#bfe8ff');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, HOR + 1);
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  for (let c = 0; c < 7; c++) {
    const dx = wrap(c * 0.95 + 0.3 - cam.ang) * F, x = W / 2 + dx;
    if (x < -40 || x > W + 40) continue;
    const y = 18 + (c % 3) * 16;
    ctx.fillRect(x - 16, y, 32, 6); ctx.fillRect(x - 10, y - 4, 20, 5); ctx.fillRect(x - 22, y + 3, 14, 4);
  }
  ctx.fillStyle = '#7fb8a4';
  for (let x = 0; x < W; x += 2) {
    const a = cam.ang + Math.atan((x - W / 2) / F);
    const h = 16 + 9 * Math.sin(a * 3 + 1) + 6 * Math.sin(a * 7 + 2) + 3 * Math.sin(a * 17);
    ctx.fillRect(x, HOR - h, 2, h);
  }
}

function drawGround() {
  const cs = Math.cos(cam.ang), sn = Math.sin(cam.ang), tex = track.tex32, rows = H - HOR - 1;
  for (let r = 0; r < rows; r++) {
    const dy = r + 1.5, k = CAM_H / dy, d = k * F, lat0 = (-W / 2) * k;
    let wx = (cam.x + cs * d - sn * lat0) * TS, wy = (cam.y + sn * d + cs * lat0) * TS;
    const sx = -sn * k * TS, sy = cs * k * TS;
    const o = r * W;
    for (let x = 0; x < W; x++) {
      const tx = wx | 0, ty = wy | 0;
      g32[o + x] = (tx >= 0 && tx < TEXN && ty >= 0 && ty < TEXN) ? tex[ty * TEXN + tx] : (((tx >> 6) + (ty >> 6)) & 1 ? OOB2 : OOB1);
      wx += sx; wy += sy;
    }
  }
  ctx.putImageData(groundImg, 0, HOR + 1);
  const g = ctx.createLinearGradient(0, HOR, 0, HOR + 70);
  g.addColorStop(0, 'rgba(191,232,255,1)'); g.addColorStop(1, 'rgba(191,232,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, HOR, W, 70);
}

function drawSprites() {
  const cs = Math.cos(cam.ang), sn = Math.sin(cam.ang), list = [];
  const add = (x, y, o) => {
    const rx = x - cam.x, ry = y - cam.y, z = rx * cs + ry * sn;
    if (z < 14 || z > 1800) return;
    const sx = W / 2 + (-rx * sn + ry * cs) * F / z;
    if (sx < -60 || sx > W + 60) return;
    o.z = z; o.sx = sx; list.push(o);
  };
  for (const t of track.trees) add(t.x, t.y, { spr: treeSprites[t.v], w: TREE_W[t.v] * t.sz });
  for (const b of track.boxes) if (b.alive) add(b.x, b.y, { spr: SPR.box, w: 30, lift: 10 + Math.sin(simTime * 3 + b.idx) * 3, shadow: 0.7 });
  for (const c of track.crates) if (c.alive) add(c.x, c.y, { spr: SPR.crate, w: 34, shadow: 1 });
  for (const d of drops) add(d.x, d.y, d.type === 'slime' ? { spr: SPR.slime, w: 46, flat: true } : { spr: SPR.banana, w: 22, shadow: 0.6 });
  for (const p of projs) {
    const w = { green: 24, red: 24, blue: 28, rocket: 18, glove: 24 }[p.type];
    add(p.x, p.y, { spr: SPR[p.type], w, lift: 8, shadow: 0.7 });
  }
  for (const f of fx) add(f.x, f.y, { fx: f });
  for (const k of karts) {
    if (k.respawnT > 0 && ((simTime * 12) | 0) % 2 === 0) continue;   // Blinken nach dem Zurücksetzen
    add(k.x, k.y, { spr: kartSprite(k.id), w: 38, lift: k.z, shadow: 1, kart: k });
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
        ctx.fillStyle = `rgba(190,140,80,${0.85 - 0.85 * p})`;
        ctx.beginPath(); ctx.ellipse(it.sx, by - rr * 0.4, rr, rr * 0.6, 0, 0, TAU); ctx.fill();
      }
      continue;
    }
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
    ctx.drawImage(spr, it.sx - dw / 2, baseY - dh, dw, dh);
    if (k && k.catT > 0) {
      const cw = 20 * s, ch = cw * SPR.cat.height / SPR.cat.width;
      ctx.drawImage(SPR.cat, it.sx - cw / 2, baseY - dh - ch - 2 * s, cw, ch);
    }
  }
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
  // Item-Slot
  const sx0 = W / 2 - 15, sy0 = 20;
  ctx.fillStyle = 'rgba(10,10,20,.55)'; ctx.fillRect(sx0, sy0, 30, 30);
  ctx.strokeStyle = player.item ? '#ffe14d' : '#ffffff'; ctx.lineWidth = 2; ctx.strokeRect(sx0 + 1, sy0 + 1, 28, 28);
  let ic = null;
  if (player.itemRoll > 0) ic = SPR[ITEM_TYPES[Math.floor(simTime * 14) % ITEM_TYPES.length]];
  else if (player.item) ic = SPR[player.item];
  if (ic) { const sc = Math.min(22 / ic.width, 22 / ic.height), w = ic.width * sc, h = ic.height * sc; ctx.drawImage(ic, sx0 + 15 - w / 2, sy0 + 15 - h / 2, w, h); }
  // Pause-Symbol (Treffer wird in pointerdown auf dem Canvas geprüft)
  ctx.fillStyle = 'rgba(10,10,20,.55)'; ctx.fillRect(PAUSE.x, PAUSE.y, PAUSE.w, PAUSE.h);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(PAUSE.x + 7, PAUSE.y + 5, 3, 12); ctx.fillRect(PAUSE.x + 14, PAUSE.y + 5, 3, 12);
  if (state === 'countdown') {
    const n = cdTime > 2.2 ? '3' : cdTime > 1.2 ? '2' : cdTime > 0.2 ? '1' : 'GO!';
    text(n, W / 2, HOR + 60, 40, 'center', n === 'GO!' ? '#6dff6d' : '#fff');
  } else if (state === 'race' && raceTime < 0.8) text('GO!', W / 2, HOR + 60, 40, 'center', '#6dff6d');
  if (projs.some(p => p.type === 'blue' && p.target === player) && ((simTime * 6) | 0) % 2 === 0) text('!! BLAUER PANZER !!', W / 2, HOR + 28, 9, 'center', '#ff5a5a');
  if (player.respawnT > 0) text('ZURÜCK AUF DIE STRECKE', W / 2, HOR + 44, 9, 'center', '#ffe14d');
  if (player.catT > 0) {
    ctx.lineWidth = 3; ctx.strokeStyle = `hsl(${(simTime * 500) % 360},100%,60%)`; ctx.strokeRect(1.5, 1.5, W - 3, H - 3);
    text(`SUPER-CAT ${player.catT.toFixed(1)}`, W / 2, H - 86, 9, 'center', '#ffb02e');
  } else if (player.boostT > 0) text('BOOST', W / 2, H - 86, 12, 'center', '#ffb400');
  else if (player.drifting && player.driftT > 0.9) text('BOOST bereit', W / 2, H - 86, 9, 'center', '#ffb400');
}

function render() {
  drawSky(); drawGround(); drawSprites(); drawHUD();
}

/* ================= Setup ================= */
function layout() {
  H = clamp(Math.round(W * (innerHeight / innerWidth)), 330, 480);
  HOR = Math.round(H * 0.335);
  canvas.width = W; canvas.height = H;
  const s = Math.min(innerWidth / W, innerHeight / H);
  canvas.style.width = W * s + 'px'; canvas.style.height = H * s + 'px';
  groundImg = ctx.createImageData(W, H - HOR - 1);
  g32 = new Uint32Array(groundImg.data.buffer);
  ctx.imageSmoothingEnabled = false;
}

function bindBtn(id, key) {
  const el = document.getElementById(id);
  const on = e => { e.preventDefault(); input[key] = true; el.classList.add('on'); try { el.setPointerCapture(e.pointerId); } catch (_) {} };
  const off = () => { input[key] = false; el.classList.remove('on'); };
  el.addEventListener('pointerdown', on);
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => el.addEventListener(ev, off));
  el.addEventListener('contextmenu', e => e.preventDefault());
}
bindBtn('bL', 'left'); bindBtn('bR', 'right'); bindBtn('bD', 'drift');
(() => {
  const el = document.getElementById('bI');
  el.addEventListener('pointerdown', e => { e.preventDefault(); input.itemTap = true; el.classList.add('on'); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => el.addEventListener(ev, () => el.classList.remove('on')));
  el.addEventListener('contextmenu', e => e.preventDefault());
})();
document.getElementById('bNew').addEventListener('click', newTrack);

const KEYS = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ' ': 'drift', Shift: 'drift' };
const typing = e => e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName);
addEventListener('keydown', e => {
  if (typing(e)) return;
  if (KEYS[e.key]) { input[KEYS[e.key]] = true; e.preventDefault(); }
  else if (['e', 'E', 'x', 'X', 'Enter'].includes(e.key) && !e.repeat) { input.itemTap = true; e.preventDefault(); }
  else if ((e.key === 'Escape' || e.key === 'p' || e.key === 'P') && !e.repeat) { paused ? closeMenu() : openMenu(); e.preventDefault(); }
});
addEventListener('keyup', e => { if (!typing(e) && KEYS[e.key]) input[KEYS[e.key]] = false; });
addEventListener('resize', layout);
addEventListener('blur', () => { input.left = input.right = input.drift = false; });

loadSettings(); loadAccount(); NAMES[0] = settings.name;
layout();
const hc = parseCode(location.hash.slice(1));
if (AUTO || hc) {
  mode = 'quick';
  startRace(hc ? hc.seed : 1 + Math.floor(Math.random() * 99999), hc ? { len: hc.len, wid: hc.wid } : {});
} else showHome();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!paused) update(dt);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});

window.__fk = {
  get karts() { return karts; }, get track() { return track; }, get projs() { return projs; }, get drops() { return drops; },
  stats, settings, account, WORLDS, startRace, update, render, useItem, openMenu, closeMenu, startGP, showHome, get paused() { return paused; }, get mode() { return mode; }, get demo() { return demo; }, get gp() { return gp; },
};
})();
