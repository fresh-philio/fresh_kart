'use strict';
/* Fresh Kart v0.0.1 – Mode-7-Prototyp
   Prozedurale Strecke (Catmull-Rom-Spline), steuerbares Kart, 5 CPU-Gegner. */
(() => {
const VERSION = '0.0.2';

/* ================= Konfiguration ================= */
const W = 216;                 // interne Renderbreite (Pixel-Look)
let H = 384, HOR = 129;        // Höhe + Horizontzeile, werden in layout() gesetzt
const F = 120;                 // Brennweite
const CAM_H = 110;             // Kamerahöhe
const CAM_BACK = 95;           // Kamera-Abstand hinter dem Kart
const TEX = 2048;              // Streckentextur (Welt = Textur-Pixel)
const ROAD_W = 120;
const STEP = 14;               // Abstand der Spline-Punkte
const LAPS = 3;
const MAX_SPEED = 270;
const N_CPU = 5;
const NAMES = ['Du', 'Kohlbert', 'Crappy', 'Inveni', 'Snake', 'Beatz'];
const KART_COLORS = [
  { b: '#e53935', c: '#ffffff' }, { b: '#1e88e5', c: '#ffeb3b' },
  { b: '#43a047', c: '#ffffff' }, { b: '#fdd835', c: '#e53935' },
  { b: '#8e24aa', c: '#ffffff' }, { b: '#fb8c00', c: '#1e88e5' },
];
const AUTO = /[?&]auto/.test(location.search); // Autopilot zum Zuschauen/Testen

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
function relax(pts) {
  const minTurn = (2 * STEP) / 96;
  for (let round = 0; round < 40; round++) {
    let any = false;
    for (let pass = 0; pass < 12; pass++) {
      const n = pts.length;
      const ang = pts.map((p, i) => { const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n]; return Math.atan2(b.y - a.y, b.x - a.x); });
      const flag = new Uint8Array(n);
      let cnt = 0;
      for (let i = 0; i < n; i++) if (Math.abs(wrap(ang[(i + 2) % n] - ang[i])) > minTurn) { flag[i] = flag[(i + 1) % n] = flag[(i + 2) % n] = 1; }
      for (let i = 0; i < n; i++) cnt += flag[i];
      if (!cnt) break;
      any = true;
      pts = pts.map((p, i) => {
        if (!flag[i]) return p;
        const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
        return { x: 0.5 * p.x + 0.25 * (a.x + b.x), y: 0.5 * p.y + 0.25 * (a.y + b.y) };
      });
    }
    pts = resample(pts);
    if (!any) break;
  }
  return pts;
}

function validate(pts) {
  const n = pts.length;
  // Bounding Box
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  if (x1 - x0 > TEX - 380 || y1 - y0 > TEX - 380) return false;
  // Kurvenradius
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
  if (hardest < 88 || hardest > 118 || groups < 4 || frac < 0.1 || frac > 0.3) return false;
  // Abstand nicht benachbarter Teilstücke
  for (let i = 0; i < n; i += 3) for (let j = i + 1; j < n; j += 3) {
    const dd = Math.min(j - i, n - (j - i));
    if (dd * STEP < ROAD_W * 3) continue;
    if (Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y) < ROAD_W * 1.7) return false;
  }
  return true;
}

function makeTrack(seed) {
  let pts = null;
  for (let attempt = 0; attempt < 600 && !pts; attempt++) {
    const rnd = mulberry32(seed * 1013 + attempt * 7919);
    const K = 13 + Math.floor(rnd() * 6), R = 760, ctrl = [];
    for (let i = 0; i < K; i++) {
      const a = ((i + (rnd() - 0.5) * 0.6) / K) * TAU;
      const r = R * (0.34 + 0.66 * rnd());
      ctrl.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
    }
    const cand = relax(splineFromControls(ctrl));
    if (validate(cand)) pts = cand;
  }
  const pts_ok = !!pts;
  if (!pts) { // Fallback: Ellipse
    const ctrl = [];
    for (let i = 0; i < 12; i++) ctrl.push({ x: Math.cos((i / 12) * TAU) * 740, y: Math.sin((i / 12) * TAU) * 480 });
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
  const track = { seed, N, px, py, ang, nx, ny, hw, fallback: !pts_ok };
  buildTexture(track);
  placeTrees(track);
  buildMini(track);
  return track;
}

function buildTexture(t) {
  const c = document.createElement('canvas'); c.width = c.height = TEX;
  const g = c.getContext('2d');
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
  for (let i = 0; i < N; i++) band(i, 23, '#c2a46a');
  for (let i = 0; i < N; i++) band(i, 9, ((i >> 1) & 1) ? '#ececec' : '#d62c2c');
  for (let i = 0; i < N; i++) band(i, 0, ((i / 3) | 0) & 1 ? '#5b5d6e' : '#545668');
  // Mittelstrich
  g.strokeStyle = '#e6e6f0'; g.lineWidth = 3; g.lineCap = 'butt';
  for (let i = 0; i < N; i++) if (i % 6 < 3) {
    const j = (i + 1) % N;
    g.beginPath(); g.moveTo(px[i], py[i]); g.lineTo(px[j], py[j]); g.stroke();
  }
  // Startlinie bei Index 0
  g.save(); g.translate(px[0], py[0]); g.rotate(ang[0]);
  for (let r = 0; r < 2; r++) for (let k = 0; k < 12; k++) {
    g.fillStyle = (r + k) & 1 ? '#ffffff' : '#141414';
    g.fillRect(-7 + r * 7, -hw0 + k * (hw0 / 6), 7, hw0 / 6);
  }
  g.restore();
  const id = g.getImageData(0, 0, TEX, TEX);
  t.tex32 = new Uint32Array(id.data.buffer);
}

function placeTrees(t) {
  const rnd = mulberry32(t.seed * 31 + 7), trees = [];
  for (let tries = 0; tries < 900 && trees.length < 170; tries++) {
    const i = Math.floor(rnd() * t.N), side = rnd() < 0.5 ? -1 : 1;
    const off = ROAD_W / 2 + 75 + rnd() * 280;
    const x = t.px[i] + t.nx[i] * side * off, y = t.py[i] + t.ny[i] * side * off;
    if (x < 40 || y < 40 || x > TEX - 40 || y > TEX - 40) continue;
    let ok = true;
    for (let j = 0; j < t.N && ok; j += 2) if (Math.hypot(x - t.px[j], y - t.py[j]) < ROAD_W / 2 + 60) ok = false;
    for (let j = 0; j < trees.length && ok; j++) if (Math.hypot(x - trees[j].x, y - trees[j].y) < 45) ok = false;
    if (ok) trees.push({ x, y, v: rnd() < 0.5 ? 0 : 1 });
  }
  t.trees = trees;
}

const MS = 28 / 900;
function buildMini(t) {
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
const kartSprites = [];
function kartSprite(i) {
  if (kartSprites[i]) return kartSprites[i];
  const { b, c } = KART_COLORS[i];
  const pal = { c, b, d: shade(b, -0.38), s: '#f2c28b', k: '#1a1a1a', w: '#ffffff' };
  const cv = document.createElement('canvas'); cv.width = 16; cv.height = 12;
  const g = cv.getContext('2d');
  KART_ROWS.forEach((row, y) => { for (let x = 0; x < 16; x++) { const ch = row[x]; if (ch && ch !== '.') { g.fillStyle = pal[ch]; g.fillRect(x, y, 1, 1); } } });
  return (kartSprites[i] = cv);
}
const treeSprites = [0, 1].map(v => {
  const cv = document.createElement('canvas'); cv.width = 16; cv.height = 20;
  const g = cv.getContext('2d');
  g.fillStyle = '#6b4423'; g.fillRect(7, 13, 2, 7);
  const c1 = v ? '#2f8f3a' : '#237a30', c2 = v ? '#46b04f' : '#2f9a3c';
  g.fillStyle = c1; g.fillRect(6, 0, 4, 3); g.fillRect(4, 3, 8, 3); g.fillRect(2, 6, 12, 3); g.fillRect(1, 9, 14, 5);
  g.fillStyle = c2; g.fillRect(7, 1, 2, 2); g.fillRect(5, 4, 3, 2); g.fillRect(3, 7, 4, 2); g.fillRect(2, 10, 5, 3);
  return cv;
});

/* ================= Spielzustand ================= */
let track = null, karts = [], player = null;
let state = 'countdown', cdTime = 3.2, raceTime = 0, simTime = 0;
const cam = { x: 0, y: 0, ang: 0 };
const input = { left: false, right: false, drift: false };

function startRace(seed) {
  seed = seed | 0 || 1;
  if (!track || track.seed !== seed) track = makeTrack(seed);
  history.replaceState(null, '', '#' + seed);
  const N = track.N, rnd = mulberry32(seed + 99);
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
      id, isP, idx, lap: -1, finished: false, finishTime: 0,
      x: track.px[idx] + track.nx[idx] * lat, y: track.py[idx] + track.ny[idx] * lat,
      ang: track.ang[idx], vx: 0, vy: 0, speed: 0, steer: 0, steerCmd: 0, cap: MAX_SPEED,
      driftHeld: false, drifting: false, wasDrift: false, driftT: 0, boostT: 0, dist: 0,
      skill: 0.9 + rnd() * 0.08, lane: (rnd() - 0.5) * 50, ph: rnd() * 6,
    };
    karts.push(k);
  }
  karts.sort((a, b) => a.id - b.id);
  player = karts[0];
  state = 'countdown'; cdTime = 3.2; raceTime = 0; simTime = 0;
  cam.ang = player.ang;
  cam.x = player.x - Math.cos(cam.ang) * CAM_BACK; cam.y = player.y - Math.sin(cam.ang) * CAM_BACK;
  document.getElementById('result').hidden = true;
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

function physics(k, dt) {
  const off = k.dist > track.hw[k.idx] + 10;
  k.off = off;
  k.steer += (k.steerCmd - k.steer) * Math.min(1, dt * 9);
  let sp = Math.hypot(k.vx, k.vy);
  const drifting = k.driftHeld && sp > 110;
  if (drifting) { if (Math.abs(k.steer) > 0.4) k.driftT += dt; }
  else { if (k.wasDrift && k.driftT > 0.9) k.boostT = k.driftT > 2 ? 1.2 : 0.7; k.driftT = 0; }
  k.wasDrift = drifting; k.drifting = drifting;
  if (k.boostT > 0) k.boostT -= dt;
  // Lenken bremst (Untersteuern); Drift bremst weniger, erlaubt aber engere Radien
  const scrub = drifting ? 0.94 : 1 - 0.24 * Math.abs(k.steer) * Math.min(1, sp / 200);
  const cap = k.cap * (k.boostT > 0 ? 1.3 : 1) * (off ? 0.45 : 1) * scrub;
  if (sp < cap) sp = Math.min(cap, sp + (k.boostT > 0 ? 900 : 260) * dt);
  else sp = Math.max(cap, sp - (off ? 500 : 200) * dt);
  k.ang += k.steer * 2.3 * Math.min(1, sp / 120) * (drifting ? 1.55 : 1) * dt;
  const grip = drifting ? 1.8 : 10, f = 1 - Math.exp(-grip * dt);
  k.vx += (Math.cos(k.ang) * sp - k.vx) * f;
  k.vy += (Math.sin(k.ang) * sp - k.vy) * f;
  k.x = clamp(k.x + k.vx * dt, 30, TEX - 30);
  k.y = clamp(k.y + k.vy * dt, 30, TEX - 30);
  k.speed = sp;
  // Fortschritt / Runden
  const N = track.N, prev = k.idx;
  nearest(k);
  const d = k.idx - prev;
  if (d < -N / 2) k.lap++; else if (d > N / 2) k.lap--;
  if (k.lap >= LAPS && !k.finished) { k.finished = true; k.finishTime = raceTime; }
}

function aiControl(k) {
  const { N, px, py, nx, ny, ang } = track;
  const look = 5 + Math.floor(k.speed / 45);
  const ti = (k.idx + look) % N;
  const hwl = track.hw[ti] - 26;
  const lane = clamp(k.lane + Math.sin(simTime * 0.4 + k.ph) * 22, -hwl, hwl);
  const tx = px[ti] + nx[ti] * lane, ty = py[ti] + ny[ti] * lane;
  const diff = wrap(Math.atan2(ty - k.y, tx - k.x) - k.ang);
  k.steerCmd = clamp(diff * 2.6 + Math.sin(simTime * 1.7 + k.ph * 3) * 0.05, -1, 1);
  const curv = Math.abs(wrap(ang[(k.idx + look * 2) % N] - ang[k.idx]));
  const L = 2 * look * STEP;
  const limit = Math.max(110, (1.95 * L) / Math.max(curv, 0.01));
  const delta = (player.lap * N + player.idx) - (k.lap * N + k.idx);
  const rub = clamp(1 + (delta / N) * 0.4, 0.93, 1.07);
  k.cap = Math.min(MAX_SPEED * k.skill * rub, limit);
  k.driftHeld = false;
}

function playerControl(k) {
  k.steerCmd = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  k.driftHeld = input.drift;
  k.cap = MAX_SPEED;
}

function collide() {
  for (let i = 0; i < karts.length; i++) for (let j = i + 1; j < karts.length; j++) {
    const a = karts[i], b = karts[j];
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), m = 34;
    if (d < m && d > 0.001) {
      const o = (m - d) / 2, nx = dx / d, ny = dy / d;
      a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o;
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel < 0) { const imp = rel * 0.6; a.vx += imp * nx; a.vy += imp * ny; b.vx -= imp * nx; b.vy -= imp * ny; }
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
    cdTime -= dt;
    if (cdTime <= 0) { state = 'race'; raceTime = 0; }
  } else {
    raceTime += dt;
    for (const k of karts) {
      if (k.isP && !AUTO && state === 'race') playerControl(k); else aiControl(k);
      physics(k, dt);
    }
    collide();
    if (state === 'race' && player.finished) { state = 'finished'; showResult(); }
  }
  // Kamera
  cam.ang += wrap(player.ang - cam.ang) * Math.min(1, dt * 5);
  cam.x = player.x - Math.cos(cam.ang) * CAM_BACK;
  cam.y = player.y - Math.sin(cam.ang) * CAM_BACK;
}

function showResult() {
  const r = ranking(), place = r.indexOf(player) + 1;
  let h = `<h2>${place === 1 ? '🏆 Platz 1!' : 'Platz ' + place}</h2><ol>`;
  r.forEach(k => { h += `<li class="${k.isP ? 'me' : ''}">${NAMES[k.id]}${k.finished ? ' · ' + fmt(k.finishTime) : ''}</li>`; });
  h += '</ol><div class="row"><button id="rAgain">Nochmal</button><button id="rNew">Neue Strecke</button></div>';
  const el = document.getElementById('result');
  el.innerHTML = h; el.hidden = false;
  document.getElementById('rAgain').onclick = () => startRace(track.seed);
  document.getElementById('rNew').onclick = newTrack;
}

function newTrack() { startRace(1 + Math.floor(Math.random() * 99999)); }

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
    let wx = cam.x + cs * d - sn * lat0, wy = cam.y + sn * d + cs * lat0;
    const sx = -sn * k, sy = cs * k;
    const o = r * W;
    for (let x = 0; x < W; x++) {
      const tx = wx | 0, ty = wy | 0;
      g32[o + x] = (tx >= 0 && tx < TEX && ty >= 0 && ty < TEX) ? tex[ty * TEX + tx] : (((tx >> 6) + (ty >> 6)) & 1 ? OOB2 : OOB1);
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
  for (const t of track.trees) {
    const rx = t.x - cam.x, ry = t.y - cam.y, z = rx * cs + ry * sn;
    if (z < 14 || z > 1800) continue;
    const sx = W / 2 + (-rx * sn + ry * cs) * F / z, half = 32 * F / z;
    if (sx + half < 0 || sx - half > W) continue;
    list.push({ z, sx, spr: treeSprites[t.v], w: 64, h: 80, shadow: false });
  }
  for (const k of karts) {
    const rx = k.x - cam.x, ry = k.y - cam.y, z = rx * cs + ry * sn;
    if (z < 14 || z > 1800) continue;
    const sx = W / 2 + (-rx * sn + ry * cs) * F / z;
    if (sx < -40 || sx > W + 40) continue;
    list.push({ z, sx, spr: kartSprite(k.id), w: 38, h: 28.5, shadow: true });
  }
  list.sort((a, b) => b.z - a.z);
  for (const it of list) {
    const s = F / it.z, by = HOR + CAM_H * s, dw = it.w * s, dh = it.h * s;
    if (it.shadow) { ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(it.sx, by, dw * 0.5, dw * 0.13, 0, 0, TAU); ctx.fill(); }
    ctx.drawImage(it.spr, it.sx - dw / 2, by - dh, dw, dh);
  }
}

function text(s, x, y, size, align, col) {
  ctx.font = `bold ${size}px monospace`; ctx.textAlign = align; ctx.lineJoin = 'round';
  ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.strokeText(s, x, y);
  ctx.fillStyle = col || '#fff'; ctx.fillText(s, x, y);
}

function drawHUD() {
  const N = track.N, place = ranking().indexOf(player) + 1;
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
  text(`#${track.seed} v${VERSION}`, W - 4, 78, 7, 'right', '#cfd8e3');
  if (state === 'countdown') {
    const n = cdTime > 2.2 ? '3' : cdTime > 1.2 ? '2' : cdTime > 0.2 ? '1' : 'GO!';
    text(n, W / 2, HOR + 60, 40, 'center', n === 'GO!' ? '#6dff6d' : '#fff');
  } else if (state === 'race' && raceTime < 0.8) text('GO!', W / 2, HOR + 60, 40, 'center', '#6dff6d');
  if (player.boostT > 0) text('BOOST', W / 2, H - 70, 12, 'center', '#ffb400');
  else if (player.drifting && player.driftT > 0.9) text('BOOST bereit', W / 2, H - 70, 9, 'center', '#ffb400');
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
document.getElementById('bNew').addEventListener('click', newTrack);

const KEYS = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ' ': 'drift', Shift: 'drift' };
addEventListener('keydown', e => { if (KEYS[e.key]) { input[KEYS[e.key]] = true; e.preventDefault(); } });
addEventListener('keyup', e => { if (KEYS[e.key]) input[KEYS[e.key]] = false; });
addEventListener('resize', layout);
addEventListener('blur', () => { input.left = input.right = input.drift = false; });

layout();
const hashSeed = parseInt(location.hash.slice(1), 10);
startRace(hashSeed > 0 ? hashSeed : 1 + Math.floor(Math.random() * 99999));

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  update(dt); render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});

window.__fk = { get karts() { return karts; }, get track() { return track; }, startRace, update, render };
})();
