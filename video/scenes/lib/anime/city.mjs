// The ruined city at dusk for "Deku & Bakugo vs Levi, Mikasa & Naoya" (treatments/fight-vs.md): an orange to
// violet sky with a low sun at screen-left, clouds rimmed orange, smoke columns, parallax skyscraper
// silhouettes (hazy violet far, dark indigo near with warm rim light, lit windows and broken tops), and a
// perspective boulevard of cracked asphalt with wrecks, rubble, lamp posts, storefronts and fires.
//
//   const V = city.view(ctx, 'wide_boulevard', { cam: { x, y, zoom, rot }, t, seed: 1 });
//   ctx.save(); V.apply(ctx);                       // the fighter plane: every anchor is in these coordinates
//   drawFighter(ctx, { x: 820, y: V.ground, scale: V.scaleAt(V.ground) });
//   ctx.restore();
//   V.front(ctx);                                   // the view's foreground (rubble, embers) over the fighters
//
// Camera: cam.x / cam.y pan (px at the fighter plane; +x moves the camera right), zoom scales about the frame
// centre, rot turns the picture clockwise (radians). A layer at parallax depth p (0 sky .. 1 fighter plane ..
// >1 foreground) pans by p * cam and zooms by zoom^(0.25 + 0.75 p). The expensive static layer of each view
// (buildings, street, props) is cached by every input (view, seed, camera, options, canvas size and transform) in
// a fixed-size device buffer, reset on every use and composited 1:1 without smoothing; the sky layers are redrawn
// (cheaper than a blit when the camera moves) and moving parts (smoke, fire, embers) are drawn live. ~10-19 ms
// per 1080p frame with a still camera, ~14-41 ms with a moving one.
// Pure: no Math.random, no clock, no state but those caches.

import { hash01, mixHex } from '../amkit.mjs';
import { embers as fxEmbers, boil, rgba } from './fx.mjs';

const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, u) => a + (b - a) * u;
const smooth = (u) => { u = clamp(u); return u * u * (3 - 2 * u); };
const fract = (x) => x - Math.floor(x);
const H = hash01;
const S = (a, b, c) => hash01(a, b, c) * 2 - 1;
const CX = 960, CY = 540;

/** The city's dusk palette. */
export const PAL = {
  sky: [[0, '#130D2C'], [0.24, '#281950'], [0.46, '#512769'], [0.62, '#8E386C'], [0.75, '#CB5251'], [0.87, '#F2803E'], [1, '#FFBE69']],
  sun: '#FFF8E2', sunRim: '#FFE7B0', rim: '#FF9F55', rimHot: '#FFC27A',
  far: '#7A4F86', farHaze: '#C97888', mid: '#46305F', midHaze: '#7A4372', near: '#231A3C', nearHaze: '#3E2C55',
  winLit: '#FFC56A', winDark: '#1A1430', winSun: '#F4A06A', winSunHi: '#FFE2A8', winBroken: '#0A0712',
  wallL: ['#271E3E', '#2D2346', '#241B38', '#30264A'], wallR: ['#2F2549', '#372B51', '#2B2244', '#3A2D50'],
  wallLit: ['#94505A', '#A0585A', '#8C4C5E', '#A6605C'], haze: '#83537E',
  asphalt: '#332C48', sidewalk: '#463B5C', curb: '#62567A', mark: '#968CA6', markY: '#A8834A',
  crack: '#130E1C', lip: '#5E5272', concrete: '#4E4560', concreteLit: '#B07A6E', concreteDark: '#2C2440',
  smoke: ['#211A22', '#3A2D38', '#C2684E'], cloud: ['#4A2A5E', '#6E3A6A', '#FF9E6A'],
};

// --------------------------------------------------------------------------------------------- camera

function camOf(cam) { return { x: +(cam?.x ?? 0), y: +(cam?.y ?? 0), zoom: +(cam?.zoom ?? 1) || 1, rot: +(cam?.rot ?? 0) }; }
/** The camera matrix [a, b, c, d, e, f] (ctx.transform order) for a layer at parallax depth p. */
export function camMatrix(cam, p = 1) {
  const C = camOf(cam);
  const z = Math.pow(C.zoom, 0.25 + 0.75 * p), c = Math.cos(C.rot) * z, s = Math.sin(C.rot) * z;
  const tx = -CX - C.x * p, ty = -CY - C.y * p;
  return [c, s, -s, c, c * tx - s * ty + CX, s * tx + c * ty + CY];
}
/** Multiply the camera for depth p (default the fighter plane) into ctx's transform. */
export function applyCam(ctx, cam, p = 1) { const m = camMatrix(cam, p); ctx.transform(m[0], m[1], m[2], m[3], m[4], m[5]); }
/** A layer point (depth p) to logical screen coordinates. */
export function toScreen(cam, x, y, p = 1) { const m = camMatrix(cam, p); return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }
/** Logical screen coordinates to a layer point (depth p). */
export function toWorld(cam, sx, sy, p = 1) {
  const [a, b, c, d, e, f] = camMatrix(cam, p), det = a * d - b * c;
  return [(d * (sx - e) - c * (sy - f)) / det, (-b * (sx - e) + a * (sy - f)) / det];
}
function bounds(cam, p = 1, m = 90) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [X, Y] of [[0, 0], [1920, 0], [0, 1080], [1920, 1080]]) {
    const [x, y] = toWorld(cam, X, Y, p);
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  return { x0: x0 - m, y0: y0 - m, x1: x1 + m, y1: y1 + m };
}
const toFighter = (cam, p, x, y) => { const [sx, sy] = toScreen(cam, x, y, p); return toWorld(cam, sx, sy, 1); };
function layer(c, cam, p, fn) { c.save(); applyCam(c, cam, p); fn(bounds(cam, p)); c.restore(); }
/** Draw directly (the sky layers: cheaper to redraw than to blit a cached buffer when the camera moves). */
function drawNow(ctx, fn) { ctx.save(); try { fn(ctx); } finally { ctx.restore(); } }

// ---------------------------------------------------------------------------------------- layer cache

const SLOTS = [];
const MAX_SLOTS = 6;
let useTick = 0;
/**
 * Draw fn(c) into a cached device-size buffer keyed by `key` plus the canvas size and transform, then blit it
 * 1:1 without smoothing. Every draw goes through a buffer, so the pixels never depend on the cache's state.
 */
function cachedRun(ctx, key, fn) {
  const cv = ctx.canvas, cw = cv.width, ch = cv.height, T = ctx.getTransform();
  const full = `${key}|${cw}x${ch}|${T.a},${T.b},${T.c},${T.d},${T.e},${T.f}`;
  let slot = SLOTS.find((s) => s.key === full);
  if (!slot) {
    if (SLOTS.length < MAX_SLOTS) { slot = { key: '', canvas: null, ctx: null, used: 0 }; SLOTS.push(slot); }
    else slot = SLOTS.reduce((m, s) => (s.used < m.used ? s : m));
    if (!slot.canvas || slot.canvas.width !== cw || slot.canvas.height !== ch) { slot.canvas = new cv.constructor(cw, ch); slot.ctx = slot.canvas.getContext('2d'); }
    slot.key = '';
    const c = slot.ctx;
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.imageSmoothingEnabled = true;
    c.clearRect(0, 0, cw, ch);
    c.setTransform(T.a, T.b, T.c, T.d, T.e, T.f);
    try { fn(c); } finally { c.restore(); }
    slot.key = full;
  }
  slot.used = ++useTick;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(slot.canvas, 0, 0);
  ctx.restore();
}

// --------------------------------------------------------------------------------------- small shapes

function circ(c, x, y, r) { if (r > 0.05) { c.moveTo(x + r, y); c.arc(x, y, r, 0, TAU); } }
function poly(c, P) { c.moveTo(P[0][0], P[0][1]); for (let i = 1; i < P.length; i++) c.lineTo(P[i][0], P[i][1]); c.closePath(); }
function glow(c, x, y, r, hex, a, mid = 0.3) {
  if (a <= 0.003 || r <= 0.5) return;
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(hex, a)); g.addColorStop(mid, rgba(hex, a * 0.4)); g.addColorStop(1, rgba(hex, 0));
  c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
}
function lens(c, x, y, w, h) { c.moveTo(x - w, y); c.quadraticCurveTo(x, y - h * 2, x + w, y); c.quadraticCurveTo(x, y + h * 2, x - w, y); c.closePath(); }
/** A concrete chunk: an irregular polygon with a lit top facet (light from the upper left). */
function chunk(c, x, y, r, seed, dark = PAL.concreteDark, lit = PAL.concrete) {
  const n = 6 + (seed & 1), P = [], T = [];
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.35 * S(seed, i, 1)) / n) * TAU, rr = r * (0.7 + 0.35 * H(seed, i, 2));
    P.push([x + Math.cos(a) * rr * 1.15, y + Math.sin(a) * rr * 0.75]);
    T.push([x - r * 0.12 + Math.cos(a) * rr * 0.8, y - r * 0.2 + Math.sin(a) * rr * 0.45]);
  }
  c.fillStyle = dark; c.beginPath(); poly(c, P); c.fill();
  c.fillStyle = lit; c.beginPath(); poly(c, T); c.fill();
}

// -------------------------------------------------------------------------------------- sky and clouds

const SKY_RGB = PAL.sky.map(([u, hex]) => [u, parseInt(hex.slice(1), 16)]);
function skyAt(u) {
  u = clamp(u);
  let i = 1;
  while (i < SKY_RGB.length - 1 && u > SKY_RGB[i][0]) i++;
  const [ua, A] = SKY_RGB[i - 1], [ub, B] = SKY_RGB[i], k = clamp((u - ua) / (ub - ua));
  const ch = (sh) => Math.round(lerp((A >> sh) & 255, (B >> sh) & 255, k));
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}
/** The dusk sky over the bounds b in flat 4 px bands (a full-frame gradient costs 3x more), top colour above, horizon colour below. */
function skyFill(c, b, horizon, span = 1150) {
  const top = horizon - span, w = b.x1 - b.x0, T = c.getTransform();
  if (Math.abs(T.b) > 1e-9 || Math.abs(T.c) > 1e-9) {          // rotated: one gradient (bands cost 3x more when not axis-aligned)
    const g = c.createLinearGradient(0, top, 0, horizon);
    for (const [u, col] of PAL.sky) g.addColorStop(u, col);
    c.fillStyle = g; c.fillRect(b.x0, b.y0, w, b.y1 - b.y0);
    return;
  }
  c.fillStyle = skyAt(0); if (b.y0 < top) c.fillRect(b.x0, b.y0, w, top - b.y0 + 1);
  c.fillStyle = skyAt(1); if (b.y1 > horizon) c.fillRect(b.x0, horizon - 1, w, b.y1 - horizon + 1);
  const y1 = Math.min(b.y1, horizon);
  for (let y = Math.floor(Math.max(b.y0, top) / 4) * 4; y < y1; y += 4) { c.fillStyle = skyAt((y + 2 - top) / span); c.fillRect(b.x0, y, w, 5); }
}
/** The low sun at (x, y), disc radius R: layered glows, a white-gold disc and thin cloud streaks across it. */
export function sunDisc(c, x, y, R = 48) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (const [k, gg, a] of [[15, 100, 0.06], [10, 120, 0.07], [6.5, 150, 0.09]]) { c.fillStyle = `rgba(255,${gg},60,${a})`; c.beginPath(); c.arc(x, y, R * k, 0, TAU); c.fill(); }
  const g = c.createRadialGradient(x, y, 0, x, y, R * 4.5);
  g.addColorStop(0, 'rgba(255,236,190,0.95)'); g.addColorStop(0.2, 'rgba(255,200,120,0.55)'); g.addColorStop(0.5, 'rgba(255,150,70,0.22)'); g.addColorStop(1, 'rgba(255,120,50,0)');
  c.fillStyle = g; c.beginPath(); c.arc(x, y, R * 6, 0, TAU); c.fill();
  c.globalCompositeOperation = 'source-over';
  c.fillStyle = PAL.sunRim; c.beginPath(); c.arc(x, y, R * 1.1, 0, TAU); c.fill();
  c.fillStyle = PAL.sun; c.beginPath(); c.arc(x, y, R, 0, TAU); c.fill();
  c.fillStyle = 'rgba(150,62,96,0.6)';
  c.beginPath();
  lens(c, x + R * 0.5, y + R * 0.38, R * 5.2, R * 0.11);
  lens(c, x - R * 0.3, y + R * 0.78, R * 3.4, R * 0.08);
  lens(c, x + R * 1.2, y - R * 0.18, R * 2.6, R * 0.05);
  c.fill();
  c.restore();
}
/** A dusk cumulus bank centred on its flat base (x, y): violet body, darker crown, orange-lit underside towards the sun at sunX. */
export function cloudBank(c, x, y, w, h, seed, { sunX = 0, colors = PAL.cloud, alpha = 1 } = {}) {
  const n = Math.max(4, Math.round(w / (h * 0.8))), P = [];
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n;
    const pr = h * (0.42 + 0.62 * Math.sin(Math.PI * u) ** 0.7) * (0.72 + 0.5 * H(seed, i, 2));
    P.push([x - w / 2 + u * w + S(seed, i, 1) * w * 0.04, y - pr * 0.55, pr]);
  }
  const dx = Math.sign(sunX - x) * h * 0.12;
  c.save();
  c.globalAlpha *= alpha;
  c.beginPath(); c.rect(x - w, y - h * 4, w * 2, h * 4 + h * 0.16); c.clip();
  c.fillStyle = colors[2]; c.beginPath(); for (const [px, py, pr] of P) circ(c, px + dx, py + h * 0.14, pr); c.fill();
  c.fillStyle = colors[1]; c.beginPath(); for (const [px, py, pr] of P) circ(c, px - dx * 0.2, py - h * 0.03, pr * 0.97); c.fill();
  c.fillStyle = colors[0]; c.beginPath(); for (const [px, py, pr] of P) circ(c, px - dx * 0.5 + pr * 0.12, py - pr * 0.34, pr * 0.66); c.fill();
  c.restore();
}
/** Long thin stratus streaks: violet lenses with an orange-lit underside. */
function stratus(c, x, y, w, h, seed, colors = PAL.cloud) {
  const n = 3 + (seed % 3);
  for (const [col, dy] of [[colors[2], h * 0.45], [colors[1], 0]]) {
    c.fillStyle = col; c.beginPath();
    for (let i = 0; i < n; i++) lens(c, x + S(seed, i, 1) * w * 0.4, y + i * h * 2.2 + dy, w * (0.3 + 0.4 * H(seed, i, 2)), h * (0.6 + 0.6 * H(seed, i, 3)));
    c.fill();
  }
}

// -------------------------------------------------------------------------------------------- skylines

function bldgPoly(sd, k, x, w, h, L) {
  const base = L.base, top = base - h, r1 = H(sd, k, 5), r2 = H(sd, k, 6);
  const P = [[x, base]];
  let broken = false;
  if (r2 < (L.broken ?? 0.25)) {
    broken = true;
    const flip = H(sd, k, 10) < 0.5, hl = h * (0.78 + 0.22 * H(sd, k, 7)), hr = h * (0.42 + 0.3 * H(sd, k, 8));
    const m = 5 + Math.floor(H(sd, k, 9) * 4), ha = flip ? hr : hl, hb = flip ? hl : hr;
    P.push([x, base - ha]);
    for (let i = 1; i < m; i++) P.push([x + (w * i) / m + S(sd, k, 40 + i) * w * 0.03, base - lerp(ha, hb, i / m) + h * 0.09 * H(sd, k, 20 + i) * (i % 2 ? 1 : -0.4)]);
    P.push([x + w, base - hb]);
  } else if (r1 < (L.setback ?? 0.35)) {
    const t1 = w * (0.1 + 0.1 * H(sd, k, 11)), h2 = h * (0.07 + 0.09 * H(sd, k, 12));
    P.push([x, top], [x + t1, top], [x + t1, top - h2]);
    if (H(sd, k, 13) < 0.5) { const t2 = w * 0.3, h3 = h2 * 0.9; P.push([x + t2, top - h2], [x + t2, top - h2 - h3], [x + w - t2, top - h2 - h3], [x + w - t2, top - h2]); }
    P.push([x + w - t1, top - h2], [x + w - t1, top], [x + w, top]);
  } else if (r1 < (L.setback ?? 0.35) + (L.spire ?? 0.15)) {
    const aw = Math.max(3, w * 0.035), ah = h * (0.14 + 0.2 * H(sd, k, 14)), ax = x + w * (0.35 + 0.3 * H(sd, k, 15));
    P.push([x, top], [ax - aw * 2.5, top], [ax - aw * 2.5, top - ah * 0.14], [ax - aw / 2, top - ah * 0.2], [ax - aw / 2, top - ah], [ax + aw / 2, top - ah],
      [ax + aw / 2, top - ah * 0.2], [ax + aw * 2.5, top - ah * 0.14], [ax + aw * 2.5, top], [x + w, top]);
  } else {
    P.push([x, top]);
    if (H(sd, k, 16) < 0.45) { const bx = x + w * (0.12 + 0.5 * H(sd, k, 17)), bw = w * 0.24, bh = Math.max(5, h * 0.05); P.push([bx, top], [bx, top - bh], [bx + bw, top - bh], [bx + bw, top]); }
    P.push([x + w, top]);
  }
  P.push([x + w, base]);
  return { P, broken };
}
/**
 * Skyscraper silhouettes standing on y = L.base, tiled along x without end (building k in slot k of width
 * L.slot), over the layer bounds b. L: {seed, base, slot, w: [min, max] (fractions of the slot), h: [min, max],
 * fill, haze (colour at the base) | null, rim | null, rimW, win: [w, h, gapX, gapY] | null, winDark | null, lit
 * (lit fraction), broken, setback, spire, gap, sunClear: [x, y, r]}. Returns the buildings.
 */
function skyline(c, b, L) {
  const sd = L.seed | 0, k0 = Math.floor(b.x0 / L.slot) - 2, k1 = Math.ceil(b.x1 / L.slot) + 1;
  const bs = [];
  for (let k = k0; k <= k1; k++) {
    if (H(sd, k, 1) < (L.gap ?? 0.1)) continue;
    const w = L.slot * lerp(L.w[0], L.w[1], H(sd, k, 2));
    const x = k * L.slot + (L.slot * 1.15 - w) * H(sd, k, 3) - L.slot * 0.08;
    let h = lerp(L.h[0], L.h[1], H(sd, k, 4) ** 1.25);
    if (L.sunClear) { const [sx, sy, sr] = L.sunClear; if (x < sx + sr && x + w > sx - sr) h = Math.min(h, Math.max(L.h[0] * 0.4, L.base - sy - sr * 0.75)); }
    const { P, broken } = bldgPoly(sd, k, x, w, h, L);
    bs.push({ k, x, w, h, P, broken });
  }
  c.beginPath();
  for (const B of bs) poly(c, B.P);
  if (L.haze) { const g = c.createLinearGradient(0, L.base - L.h[1], 0, L.base); g.addColorStop(0, L.fill); g.addColorStop(1, L.haze); c.fillStyle = g; } else c.fillStyle = L.fill;
  c.fill();
  if (L.win) {
    const [ww, wh, gx, gy] = L.win, dark = [], lit = [];
    for (const B of bs) {
      const y0 = L.base - B.h * (B.broken ? 0.4 : 0.95) + gy;
      for (let y = y0; y < L.base - wh - gy; y += wh + gy) {
        for (let x = B.x + gx; x < B.x + B.w - ww - gx * 0.4; x += ww + gx) {
          const hv = H(sd * 31 + B.k, Math.round(x * 7), Math.round(y * 3));
          if (hv < L.lit) lit.push(x, y); else if (L.winDark && hv > 0.08) dark.push(x, y);
        }
      }
    }
    if (dark.length) { c.fillStyle = L.winDark; c.beginPath(); for (let i = 0; i < dark.length; i += 2) c.rect(dark[i], dark[i + 1], ww, wh); c.fill(); }
    if (lit.length) { c.fillStyle = L.litColor || PAL.winLit; c.beginPath(); for (let i = 0; i < lit.length; i += 2) c.rect(lit[i], lit[i + 1], ww, wh); c.fill(); }
  }
  if (L.rim) {
    const rw = L.rimW ?? 3;
    c.fillStyle = L.rim;
    c.beginPath();
    for (const B of bs) c.rect(B.x, B.P[1][1], rw, L.base - B.P[1][1]);
    c.fill();
    c.strokeStyle = L.rim; c.lineWidth = rw * 0.8; c.lineJoin = 'round';
    c.beginPath();
    for (const B of bs) { c.moveTo(B.P[1][0] + rw * 0.5, B.P[1][1] + rw * 0.4); for (let i = 2; i < B.P.length - 1; i++) c.lineTo(B.P[i][0], B.P[i][1] + rw * 0.4); }
    c.stroke();
  }
  return bs;
}

// ------------------------------------------------------------------------------------- smoke and fire

/**
 * A rising smoke column from (x, y): dark grey-brown puffs lit warm on the sun side, swelling, leaning
 * with the wind and fading into the sky as they climb h px (a puff takes ~22 s / rate to rise).
 */
export function smokeColumn(c, x, y, { t = 0, seed = 1, h = 650, w = 70, lean = 0.35, alpha = 1, rate = 1, n = 10, colors = PAL.smoke, sky = '#6A4766' } = {}) {
  if (alpha <= 0.002) return;
  const sd = (seed | 0) * 37 + 5, m = 16;
  const cxAt = (u) => x + lean * u * h * (0.6 + 0.4 * u) + Math.sin(t * 0.35 + u * 5 + sd) * w * 0.2 * u;
  const hwAt = (u) => w * (0.4 + 1.2 * u);
  const fadeAt = (u) => (1 - smooth((u - 0.4) / 0.6)) * smooth(u / 0.04);
  const baseAt = (u) => mixHex(colors[1], sky, Math.min(1, u * 0.9));
  const L = [];
  for (let k = 0; k < n; k++) for (const side of [-1, 1]) L.push([fract(t * 0.045 * rate + (k + 0.5 * H(sd, k, side + 3)) / n), side, H(sd, k, side + 7)]);
  c.save();
  c.globalAlpha *= alpha;
  const A0 = c.globalAlpha;
  // lumps on both edges rising with t: warm-lit on the sun side (left), shaded on the right
  for (const [u, side, q] of L) {
    const hw = hwAt(u), r = hw * (0.5 + 0.3 * q);
    c.globalAlpha = A0 * fadeAt(u);
    c.fillStyle = side < 0 ? mixHex(colors[2], '#9A5878', u) : mixHex(colors[0], sky, u * 0.5);
    c.beginPath(); c.arc(cxAt(u) + side * hw * 0.55 + side * r * 0.12, y - u * h + r * 0.05, r, 0, TAU); c.fill();
  }
  // the body, dark at the base and melting into the sky
  c.globalAlpha = A0;
  const g = c.createLinearGradient(0, y, 0, y - h);
  g.addColorStop(0, rgba(colors[1], 1)); g.addColorStop(0.4, rgba(baseAt(0.4), 1)); g.addColorStop(1, rgba(sky, 0));
  c.fillStyle = g;
  c.beginPath();
  for (let i = 0; i <= m; i++) { const u = i / m; c.lineTo(cxAt(u) - hwAt(u) * 0.8, y - u * h); }
  for (let i = m; i >= 0; i--) { const u = i / m; c.lineTo(cxAt(u) + hwAt(u) * 0.8, y - u * h); }
  c.closePath(); c.fill();
  // body-coloured lumps over the rims leave lit / shaded crescents on the outside
  for (const [u, side, q] of L) {
    const hw = hwAt(u), r = hw * (0.5 + 0.3 * q);
    c.globalAlpha = A0 * fadeAt(u);
    c.fillStyle = baseAt(u);
    c.beginPath(); c.arc(cxAt(u) + side * hw * 0.55 - side * r * 0.1, y - u * h - r * 0.04, r * 0.94, 0, TAU); c.fill();
  }
  c.restore();
}
function flameTongue(c, x, y, bw, h, sway) {
  const tx = x + sway, ty = y - h;
  c.moveTo(x - bw, y);
  c.bezierCurveTo(x - bw, y - h * 0.45, tx - bw * 0.15, ty + h * 0.3, tx, ty);
  c.bezierCurveTo(tx + bw * 0.15, ty + h * 0.3, x + bw, y - h * 0.45, x + bw, y);
  c.arc(x, y, bw, 0, Math.PI);
  c.closePath();
}
/** A burning fire standing on (x, y), about s px tall: flickering tongues (red, orange, yellow, cream core) that boil at 12 fps, with a glow. */
export function fire(c, x, y, s, { t = 0, seed = 1, alpha = 1, glowOn = true, n = 5, lean = 0 } = {}) {
  if (alpha <= 0.002 || s <= 0.5) return;
  const sd = (seed | 0) * 53 + 7, bo = boil(t, 12);
  c.save();
  c.globalAlpha *= alpha;
  if (glowOn) {
    c.globalCompositeOperation = 'lighter';
    glow(c, x, y - s * 0.35, s * 2.6, '#FF7A2A', 0.42 * (0.85 + 0.15 * Math.sin(t * 17 + sd)));
    c.globalCompositeOperation = 'source-over';
  }
  for (const [col, k] of [['#D8401C', 1], ['#FF8A1E', 0.74], ['#FFC64A', 0.48], ['#FFF1B0', 0.24]]) {
    c.beginPath();
    for (let i = 0; i < n; i++) {
      const u = n === 1 ? 0.5 : i / (n - 1);
      const tall = s * (0.45 + 0.6 * Math.sin(Math.PI * (0.1 + 0.8 * u)) ** 0.7) * (0.7 + 0.5 * H(sd, i, bo)) * Math.sqrt(k);
      const sway = Math.sin(t * 6 + i * 1.7) * s * 0.08 + S(sd, i, bo + 3) * s * 0.06 + lean * tall;
      flameTongue(c, x + (u - 0.5) * s * 0.9 * (0.4 + 0.6 * k), y - s * 0.06 * (1 - k), s * 0.2 * (0.6 + 0.4 * k), tall, sway);
    }
    c.fillStyle = col; c.fill();
  }
  c.restore();
}

// ----------------------------------------------------------------------------------- side-view props

/** A wrecked sedan in side view standing on (x, y) (the middle of its wheels' base), s = scale (1: 440 px long), facing dir (1 right). crush 0..1 flattens it; burning sets fire to it (needs t). */
export function car(c, x, y, s = 1, { dir = 1, color = '#7A3A3E', crush = 0, burning = false, t = 0, seed = 1, alpha = 1 } = {}) {
  c.save();
  c.globalAlpha *= alpha;
  c.translate(x, y); c.scale(s * dir, s);
  const k = 1 - 0.55 * crush, body = mixHex(color, '#2A2340', 0.35), lit = mixHex(color, '#FF9A6A', 0.25);
  c.fillStyle = '#120E18';
  for (const wx of [-140, 140]) { c.beginPath(); c.arc(wx, -40, 40, 0, TAU); c.fill(); }
  c.fillStyle = '#3A3444'; for (const wx of [-140, 140]) { c.beginPath(); c.arc(wx, -40, 17, 0, TAU); c.fill(); }
  c.fillStyle = body;
  c.beginPath();
  c.moveTo(-220, -50); c.lineTo(-222, -95 * k - 10); c.lineTo(-170, -112 * k); c.lineTo(-95, -118 * k);
  c.lineTo(-60, -170 * k + 6 * crush); c.lineTo(70, -172 * k + 14 * crush); c.lineTo(120, -118 * k); c.lineTo(205, -108 * k);
  c.lineTo(222, -80 * k); c.lineTo(220, -50); c.lineTo(180, -50); c.arc(140, -40, 48, -0.2, Math.PI + 0.2, true);
  c.lineTo(-100, -50); c.arc(-140, -40, 48, -0.2, Math.PI + 0.2, true); c.closePath();
  c.fill();
  c.fillStyle = lit; c.beginPath(); c.moveTo(-222, -95 * k - 10); c.lineTo(-170, -112 * k); c.lineTo(-95, -118 * k); c.lineTo(-60, -170 * k + 6 * crush); c.lineTo(-52, -160 * k); c.lineTo(-90, -108 * k); c.lineTo(-210, -98 * k); c.closePath(); c.fill();
  c.fillStyle = '#1A1628';
  c.beginPath(); c.moveTo(-82, -116 * k); c.lineTo(-54, -160 * k + 6 * crush); c.lineTo(4, -162 * k + 8 * crush); c.lineTo(4, -116 * k); c.closePath();
  c.moveTo(16, -116 * k); c.lineTo(16, -162 * k + 10 * crush); c.lineTo(64, -162 * k + 14 * crush); c.lineTo(104, -116 * k); c.closePath(); c.fill();
  c.strokeStyle = 'rgba(190,200,230,0.35)'; c.lineWidth = 3;
  c.beginPath(); c.moveTo(-30, -150 * k); c.lineTo(-10, -125 * k); c.moveTo(40, -152 * k); c.lineTo(58, -128 * k); c.stroke();
  c.strokeStyle = 'rgba(10,8,16,0.55)'; c.lineWidth = 3;
  c.beginPath(); c.moveTo(-200, -75); c.lineTo(205, -72); c.moveTo(10, -112 * k); c.lineTo(10, -55); c.stroke();
  c.fillStyle = '#FFD27A'; c.fillRect(196, -100 * k, 18, 12);
  c.restore();
  if (burning) { fire(c, x - 40 * s * dir, y - 160 * s * (1 - 0.55 * crush), 190 * s, { t, seed }); }
}
/** A box truck in side view on (x, y), s = scale (1: ~760 px long), facing dir. crush 0..1 dents the box in the middle. */
export function boxTruck(c, x, y, s = 1, { dir = 1, color = '#C9C2C6', cab = '#3E5276', crush = 0, alpha = 1 } = {}) {
  c.save();
  c.globalAlpha *= alpha;
  c.translate(x, y); c.scale(s * dir, s);
  const box = mixHex(color, '#3A3050', 0.45), cabc = mixHex(cab, '#2A2340', 0.3);
  c.fillStyle = '#120E18';
  for (const wx of [-260, -150, 250]) { c.beginPath(); c.arc(wx, -44, 44, 0, TAU); c.fill(); }
  c.fillStyle = box;
  const d = 70 * crush;
  c.beginPath(); c.moveTo(-380, -70); c.lineTo(-380, -380); c.lineTo(-60, -380 + d * 0.3); c.lineTo(-20, -380 + d); c.lineTo(20, -380 + d * 0.3);
  c.lineTo(130, -380); c.lineTo(130, -70); c.lineTo(20, -70 - d * 0.5); c.lineTo(-20, -70 - d * 0.2); c.closePath(); c.fill();
  c.strokeStyle = 'rgba(20,14,30,0.35)'; c.lineWidth = 4; c.beginPath();
  for (let i = 0; i < 6; i++) { const xx = -340 + i * 80; c.moveTo(xx, -370); c.lineTo(xx, -80); }
  c.stroke();
  c.fillStyle = 'rgba(255,170,110,0.28)'; c.fillRect(-380, -380, 22, 310);
  c.fillStyle = cabc;
  c.beginPath(); c.moveTo(140, -70); c.lineTo(140, -300); c.lineTo(250, -300); c.lineTo(330, -190); c.lineTo(340, -70); c.closePath(); c.fill();
  c.fillStyle = '#1A1628'; c.beginPath(); c.moveTo(165, -280); c.lineTo(245, -280); c.lineTo(305, -195); c.lineTo(165, -195); c.closePath(); c.fill();
  c.fillStyle = '#26202E'; c.fillRect(-380, -96, 720, 26);
  c.restore();
}
/** A street lamp standing on (x, y), h px tall, its arm reaching towards dir; bend 0..1 kinks it over. Returns its top [x, y]. */
export function lampPost(c, x, y, h, { dir = 1, bend = 0, color = '#1E1828', rim = PAL.rim, lit = false, alpha = 1 } = {}) {
  const w = Math.max(2, h * 0.022), kx = bend * h * 0.35 * dir, ky = bend * h * 0.12;
  const mx = x + kx * 0.15, my = y - h * 0.62, tx = x + kx, ty = y - h + ky;
  c.save();
  c.globalAlpha *= alpha;
  c.lineCap = 'round'; c.lineJoin = 'round';
  c.strokeStyle = color; c.lineWidth = w;
  c.beginPath(); c.moveTo(x, y); c.lineTo(mx, my); c.lineTo(tx, ty); c.quadraticCurveTo(tx + dir * h * 0.08, ty - h * 0.05, tx + dir * h * 0.2, ty + h * 0.01); c.stroke();
  c.fillStyle = color; c.fillRect(x - w * 1.6, y - h * 0.08, w * 3.2, h * 0.08);
  c.beginPath(); c.moveTo(tx + dir * h * 0.14, ty); c.lineTo(tx + dir * h * 0.25, ty + h * 0.01); c.lineTo(tx + dir * h * 0.23, ty + h * 0.04); c.lineTo(tx + dir * h * 0.15, ty + h * 0.035); c.closePath(); c.fill();
  c.strokeStyle = rim; c.lineWidth = Math.max(1, w * 0.3); c.globalAlpha *= 0.7;
  c.beginPath(); c.moveTo(x - w * 0.35, y - h * 0.08); c.lineTo(mx - w * 0.35, my); c.lineTo(tx - w * 0.35, ty); c.stroke();
  if (lit) { c.globalAlpha = 1; c.globalCompositeOperation = 'lighter'; glow(c, tx + dir * h * 0.2, ty + h * 0.04, h * 0.25, '#FFD27A', 0.5); }
  c.restore();
  return [tx + dir * h * 0.2, ty];
}
/** A rooftop/street billboard: a w x h blank panel (abstract shapes, no lettering) on a steel frame whose base is (x, y); damage 0..1 tears it. Returns the panel rect. */
export function billboard(c, x, y, w, h, { seed = 1, damage = 0.3, legs = 0.45, alpha = 1, lit = 0.4 } = {}) {
  const top = y - h * legs - h, sd = (seed | 0) * 17 + 3;
  c.save();
  c.globalAlpha *= alpha;
  c.strokeStyle = '#1E1828'; c.lineWidth = Math.max(3, w * 0.012);
  c.beginPath();
  for (const u of [0.18, 0.82]) { c.moveTo(x - w / 2 + w * u, y); c.lineTo(x - w / 2 + w * u, top + h); }
  c.moveTo(x - w * 0.32, y); c.lineTo(x - w * 0.18, top + h); c.moveTo(x + w * 0.32, y); c.lineTo(x + w * 0.18, top + h);
  c.stroke();
  const P = [[x - w / 2, top], [x + w / 2, top], [x + w / 2, top + h], [x - w / 2, top + h]];
  if (damage > 0) {
    P.splice(2, 0, [x + w / 2, top + h * (0.55 - 0.3 * damage)], [x + w * (0.5 - 0.25 * damage), top + h * (0.7 - 0.1 * damage)], [x + w * (0.45 - 0.2 * damage), top + h]);
  }
  c.fillStyle = '#7E6E86'; c.beginPath(); poly(c, P); c.fill();
  c.save(); c.beginPath(); poly(c, P); c.clip();
  c.fillStyle = '#3E6A78'; c.beginPath(); c.moveTo(x - w / 2, top + h); c.lineTo(x - w / 2, top + h * 0.45); c.lineTo(x + w * 0.1, top); c.lineTo(x + w * 0.35, top); c.lineTo(x - w * 0.05, top + h); c.closePath(); c.fill();
  c.fillStyle = '#C98A4A'; c.beginPath(); c.arc(x + w * 0.22, top + h * 0.48, h * 0.3, 0, TAU); c.fill();
  c.fillStyle = 'rgba(255,170,110,' + (0.35 * lit).toFixed(3) + ')'; c.fillRect(x - w / 2, top, w, h * 0.3);
  c.restore();
  c.strokeStyle = '#1E1828'; c.lineWidth = Math.max(4, w * 0.016); c.beginPath(); poly(c, P); c.stroke();
  c.strokeStyle = PAL.rim; c.lineWidth = Math.max(1.5, w * 0.005); c.beginPath(); c.moveTo(x - w / 2, top + h); c.lineTo(x - w / 2, top); c.lineTo(x + w / 2, top); c.stroke();
  if (damage > 0.2) {
    c.fillStyle = '#5E4E66';
    c.beginPath(); c.moveTo(x + w * (0.45 - 0.2 * damage), top + h); c.lineTo(x + w * (0.5 - 0.25 * damage), top + h * (0.7 - 0.1 * damage)); c.lineTo(x + w * 0.42, top + h * 1.25 + S(sd, 1, 1) * 10); c.closePath(); c.fill();
  }
  c.restore();
  return { x: x - w / 2, y: top, w, h };
}
/** A wooden rooftop water tank on stilts standing on (x, y) (roof level), w px wide. Returns {top: rim y, x, w}. */
export function waterTank(c, x, y, w, { alpha = 1 } = {}) {
  const legH = w * 0.55, bodyH = w * 0.62, top = y - legH - bodyH;
  c.save();
  c.globalAlpha *= alpha;
  c.strokeStyle = '#1C1626'; c.lineWidth = Math.max(3, w * 0.04);
  c.beginPath();
  for (const u of [0.12, 0.88]) { c.moveTo(x - w / 2 + w * u, y); c.lineTo(x - w / 2 + w * u, y - legH); }
  c.moveTo(x - w * 0.38, y - legH * 0.1); c.lineTo(x + w * 0.38, y - legH * 0.9); c.moveTo(x + w * 0.38, y - legH * 0.1); c.lineTo(x - w * 0.38, y - legH * 0.9);
  c.stroke();
  c.fillStyle = '#2A1E30'; c.fillRect(x - w * 0.5, y - legH - w * 0.04, w, w * 0.06);
  c.fillStyle = '#4A3446'; c.fillRect(x - w * 0.46, top, w * 0.92, bodyH);
  c.fillStyle = 'rgba(255,160,100,0.45)'; c.fillRect(x - w * 0.46, top, w * 0.12, bodyH);
  c.fillStyle = 'rgba(14,10,22,0.35)'; c.fillRect(x + w * 0.22, top, w * 0.24, bodyH);
  c.strokeStyle = '#1C1626'; c.lineWidth = Math.max(2, w * 0.025); c.beginPath();
  for (const u of [0.25, 0.6, 0.88]) { c.moveTo(x - w * 0.47, top + bodyH * u); c.lineTo(x + w * 0.47, top + bodyH * u); }
  c.stroke();
  c.fillStyle = '#3A2A3E'; c.beginPath(); c.moveTo(x - w * 0.52, top + 2); c.lineTo(x, top - w * 0.3); c.lineTo(x + w * 0.52, top + 2); c.closePath(); c.fill();
  c.strokeStyle = PAL.rim; c.lineWidth = Math.max(1.5, w * 0.018); c.beginPath(); c.moveTo(x - w * 0.52, top + 2); c.lineTo(x, top - w * 0.3); c.stroke();
  c.restore();
  return { x, top, w, rim: top };
}
/** A heap of concrete rubble on the ground line y from x0 to x1, peak height h: slabs, chunks and bent rebar, rim-lit from the left. Returns its peak [x, y]. */
export function rubblePile(c, x0, x1, y, h, { seed = 1, alpha = 1 } = {}) {
  const sd = (seed | 0) * 71 + 9, w = x1 - x0, m = 9, P = [[x0, y]];
  let px = x0, peak = [x0, y];
  for (let i = 1; i < m; i++) {
    const u = i / m, yy = y - h * Math.sin(Math.PI * u) ** 0.8 * (0.75 + 0.35 * H(sd, i, 1));
    px = x0 + w * u + S(sd, i, 2) * w * 0.03;
    P.push([px, yy]);
    if (yy < peak[1]) peak = [px, yy];
  }
  P.push([x1, y]);
  c.save();
  c.globalAlpha *= alpha;
  c.fillStyle = PAL.concreteDark; c.beginPath(); poly(c, P); c.fill();
  c.strokeStyle = PAL.rim; c.lineWidth = Math.max(1.5, h * 0.025); c.lineJoin = 'round';
  c.beginPath(); c.moveTo(P[1][0], P[1][1]); for (let i = 2; i < m; i++) if (P[i][1] < y - h * 0.3) c.lineTo(P[i][0], P[i][1]); c.stroke();
  for (let k = 0; k < 9; k++) {
    const u = 0.12 + 0.76 * H(sd, k, 5), yy = y - h * Math.sin(Math.PI * u) ** 0.8 * (0.25 + 0.45 * H(sd, k, 6));
    chunk(c, x0 + w * u, yy, h * (0.1 + 0.12 * H(sd, k, 7)), sd + k, '#3A3150', H(sd, k, 8) < 0.5 ? PAL.concrete : '#6A5A70');
  }
  c.strokeStyle = '#3A2A2A'; c.lineWidth = Math.max(1.5, h * 0.02); c.lineCap = 'round';
  c.beginPath();
  for (let k = 0; k < 4; k++) { const u = 0.25 + 0.5 * H(sd, k, 9), bx = x0 + w * u, by = y - h * 0.6 * Math.sin(Math.PI * u); c.moveTo(bx, by); c.quadraticCurveTo(bx + S(sd, k, 10) * h * 0.3, by - h * 0.3, bx + S(sd, k, 11) * h * 0.4, by - h * (0.25 + 0.3 * H(sd, k, 12))); }
  c.stroke();
  c.restore();
  return peak;
}

// ------------------------------------------------------------------------------------- the boulevard (3D)

const XF = 13.5, XC = 9, ZN = 0.8, ZFAR = 440;
const SUN_KX = -0.54, SUN_KE = 0.14;              // the sun's direction: x per z (screen-left) and its elevation slope
const LZ = (2 * XF) / -SUN_KX;                         // light crossing the street travels this far towards the camera
const LDROP = Math.hypot(2 * XF, LZ) * SUN_KE;         // and drops this much
const WORLDS = new Map();

function world(seed) {
  let W = WORLDS.get(seed);
  if (W) return W;
  const L = [], R = [];
  const mk = (k, side, z0, z1, h, broken) => {
    const top = [];
    if (broken) {
      const m = 6 + Math.floor(H(seed, k, 20) * 5), hl = h * (0.7 + 0.3 * H(seed, k, 21)), hr = h * (0.4 + 0.35 * H(seed, k, 22));
      for (let i = 0; i <= m; i++) { const u = 1 - i / m; top.push([lerp(z0, z1, u), Math.max(4, lerp(hl, hr, u) - (i % 2) * h * 0.12 * H(seed, k, 30 + i))]); }
    } else top.push([z1, h], [z0, h]);
    return { k, side, z0, z1, h, broken, top, depth: side < 0 ? 10 + 4 * H(seed, k, 23) : 16 + 14 * H(seed, k, 23), wall: (side < 0 ? PAL.wallL : PAL.wallR)[k & 3], lit: PAL.wallLit[k & 3],
      awning: H(seed, k, 25) < 0.45, awnCol: ['#6A2A3A', '#2A5050', '#6A5A2A', '#3A3A6A'][k & 3], sign: ['#2E5A5E', '#6A3A2A', '#4A3A6A', '#5A5A3A'][(k + 1) & 3] };
  };
  L.push(mk(0, -1, 3.8, 19, 27, true));
  let k = 1;
  for (const [za, zb] of [[44, 118], [131, ZFAR]]) {
    let z = za;
    while (z < zb - 5) { const len = Math.min(zb - z, 14 + 22 * H(seed, k, 11)); const low = z < 50; L.push(mk(k, -1, z, z + len, low ? 7 + 2 * H(seed, k, 12) : 15 + 45 * H(seed, k, 12) ** 1.2, !low && H(seed, k, 13) < 0.35)); z += len; k++; }
  }
  k = 100;
  for (const [za, zb] of [[3.2, 66], [80, ZFAR]]) {
    let z = za;
    while (z < zb - 5) { const len = Math.min(zb - z, 15 + 20 * H(seed, k, 11)); R.push(mk(k, 1, z, z + len, 26 + 48 * H(seed, k, 12), H(seed, k, 13) < 0.28)); z += len; k++; }
  }
  const HL = (z) => {
    for (const B of L) if (z >= B.z0 && z <= B.z1) return B.broken ? B.h * 0.8 : B.h;
    if (z > 19 && z < 44) return 3;
    return z >= ZFAR ? 40 : 1;
  };
  const cuts = [];
  for (const B of L) cuts.push(B.z0 - LZ, B.z1 - LZ);
  cuts.push(19 - LZ, 44 - LZ);
  for (const B of R) {
    const zs = [B.z0, ...cuts.filter((z) => z > B.z0 && z < B.z1), B.z1].sort((a, b) => a - b);
    B.spans = [];
    for (let i = 0; i < zs.length - 1; i++) { const zm = (zs[i] + zs[i + 1]) / 2; B.spans.push([zs[i], zs[i + 1], Math.max(0, HL(zm + LZ) - LDROP)]); }
  }
  const cars = [
    { X: -5.6, Z: 27, yaw: 0.55, color: '#8A3A3A', wreck: 0.7 },
    { X: 5.0, Z: 41, yaw: -0.4, color: '#4C5E78', wreck: 0.4, burning: true },
    { X: -6.8, Z: 95, yaw: 0.15, color: '#707078', wreck: 0.2 },
    { X: 6.0, Z: 150, yaw: 0.05, color: '#6A5038', wreck: 0 },
  ];
  const lamps = [];
  for (let z = 15, i = 0; z < 300; z += 31, i++) { lamps.push({ X: -12.4, Z: z, side: -1, bend: i === 1 ? 1 : 0 }); lamps.push({ X: 12.4, Z: z + 14, side: 1, bend: i === 3 ? 0.6 : 0 }); }
  const chunks = [];
  for (let i = 0; i < 54; i++) {
    const r = H(seed, i, 61);
    const X = r < 0.35 ? -13 + 4.5 * H(seed, i, 62) : r < 0.6 ? 7 + 6 * H(seed, i, 62) : -9 + 18 * H(seed, i, 62);
    const Z = r < 0.35 ? 18 + 28 * H(seed, i, 63) : 6 + 90 * H(seed, i, 63) ** 1.6;
    if (Z < 16 && Math.abs(X) < 6) continue;               // keep the stage clear
    chunks.push({ X, Z, r: 0.18 + 0.5 * H(seed, i, 64) ** 2, k: i });
  }
  const cracks = [];
  const crackLine = (k, X0, Z0, X1, Z1, w, n = 9) => {
    const P = [];
    for (let i = 0; i <= n; i++) { const u = i / n; P.push([lerp(X0, X1, u) + (i && i < n ? S(seed, k, i) * 0.8 : 0), lerp(Z0, Z1, u) + (i && i < n ? S(seed, k, i + 40) * 0.8 : 0)]); }
    cracks.push({ P, w });
    return P;
  };
  const main = crackLine(1, -9, 4.5, 8.5, 9.5, 0.14, 14);
  crackLine(2, main[5][0], main[5][1], -2.5, 16, 0.08);
  crackLine(3, main[9][0], main[9][1], 4.5, 3.2, 0.09, 5);
  crackLine(4, 1.5, 18, -4, 34, 0.1);
  crackLine(5, -4, 34, -8.6, 30, 0.06, 5);
  crackLine(6, 3, 26, 8.8, 31, 0.07, 6);
  crackLine(7, -8.8, 12, -5, 15, 0.06, 5);
  crackLine(8, 2, 48, -3, 70, 0.08);
  const holes = [{ X: -3.4, Z: 22, rx: 1.1, rz: 1.6 }, { X: 4.2, Z: 31, rx: 0.8, rz: 1.2 }, { X: 1.2, Z: 57, rx: 1.4, rz: 2 }];
  W = { L, R, cars, truck: { X: -1.6, Z: 67, yaw: 1.38 }, lamps, chunks, cracks, holes };
  WORLDS.set(seed, W);
  return W;
}

const P3 = (C, X, Y, Z) => { const z = Math.max(0.05, Z - C.Z0); return [C.cx + (C.f * (X - C.X0)) / z, C.hy - (C.f * (Y - C.camH)) / z]; };
function quad3(c, C, a, b, d, e) { const p = [P3(C, ...a), P3(C, ...b), P3(C, ...d), P3(C, ...e)]; poly(c, p); return p; }
function clipZ(P, zn) {
  const out = [];
  for (let i = 0; i < P.length; i++) {
    const A = P[i], B = P[(i + 1) % P.length], ia = A[2] >= zn, ib = B[2] >= zn;
    if (ia) out.push(A);
    if (ia !== ib) { const u = (zn - A[2]) / (B[2] - A[2]); out.push([lerp(A[0], B[0], u), lerp(A[1], B[1], u), zn]); }
  }
  return out;
}
function poly3(c, C, P) { const Q = clipZ(P, ZN + C.Z0); if (Q.length >= 3) poly(c, Q.map((q) => P3(C, q[0], q[1], q[2]))); }
const topAt = (B, z) => {
  const T = B.top;
  for (let i = 0; i < T.length - 1; i++) { const [za, ya] = T[i], [zb, yb] = T[i + 1]; if (z <= za && z >= zb) return lerp(yb, ya, (z - zb) / Math.max(1e-6, za - zb)); }
  return T[T.length - 1][1];
};
const inB = (b, x0, y0, x1, y1) => x1 >= b.x0 && x0 <= b.x1 && y1 >= b.y0 && y0 <= b.y1;
const hazeK = (z) => clamp((z - 25) / 300) * 0.8;

function drawFacade(c, C, B, b) {
  const s = B.side, X = s * XF, z0 = Math.max(B.z0, C.Z0 + ZN), z1 = B.z1;
  if (z1 <= z0) return;
  const zm = (z0 + z1) / 2, hk = hazeK(zm), wall = mixHex(B.wall, PAL.haze, hk);
  if (B.z0 >= C.Z0 + ZN) {
    const yt = topAt(B, B.z0);
    c.fillStyle = mixHex(s < 0 ? '#352A50' : '#3E3058', PAL.haze, hk);
    c.beginPath(); quad3(c, C, [X, 0, B.z0], [X + s * B.depth, 0, B.z0], [X + s * B.depth, yt, B.z0], [X, yt, B.z0]); c.fill();
  }
  const out = [P3(C, X, 0, z0), P3(C, X, 0, z1)];
  for (const [z, y] of B.top) out.push(P3(C, X, y, Math.max(z0, z)));
  c.fillStyle = wall; c.beginPath(); poly(c, out); c.fill();
  if (s > 0 && B.spans) {
    c.fillStyle = mixHex(B.lit, PAL.haze, hk * 0.8);
    c.beginPath();
    for (const [za, zb, sh] of B.spans) {
      const a = Math.max(za, z0), e = Math.min(zb, z1);
      if (e <= a) continue;
      const ta = topAt(B, a), te = topAt(B, e);
      if (sh >= Math.max(ta, te)) continue;
      poly(c, [P3(C, X, Math.min(sh, ta), a), P3(C, X, Math.min(sh, te), e), P3(C, X, te, e), P3(C, X, ta, a)]);
    }
    c.fill();
  }
  const litY = (z) => { if (s < 0 || !B.spans) return 1e9; for (const [za, zb, sh] of B.spans) if (z >= za && z <= zb) return sh; return 1e9; };
  // floors
  const pw0 = (C.f * 1.6) / Math.max(1, zm - C.Z0);
  if (pw0 > 2) {
    const dark = [], sun = [], sky = [], lit = [], broken = [];
    for (let fl = 0; fl < 24; fl++) {
      const ya = 4.4 + fl * 3.4, yb = ya + 1.7;
      if (yb > B.h) break;
      for (let col = 0; ; col++) {
        const za = B.z0 + 1.3 + col * 3.1, zb = za + 1.7;
        if (zb > B.z1 - 0.8) break;
        if (za < z0 || yb > topAt(B, (za + zb) / 2) - 0.5) continue;
        const p1 = P3(C, X, ya, za), p3 = P3(C, X, yb, zb);
        if (!inB(b, Math.min(p1[0], p3[0]), Math.min(p1[1], p3[1]), Math.max(p1[0], p3[0]), Math.max(p1[1], p3[1]))) continue;
        if (Math.abs(p3[0] - p1[0]) < 2.2) continue;
        const hv = H(B.k * 131 + fl, col, 7);
        const q = [p1, P3(C, X, ya, zb), p3, P3(C, X, yb, za)];
        if (hv < 0.07) broken.push(q);
        else if (hv < 0.13) lit.push(q);
        else if (ya > litY((za + zb) / 2)) (hv < 0.62 ? sun : sky).push(q); else dark.push(q);
      }
    }
    const fillQ = (arr, col) => { if (!arr.length) return; c.fillStyle = col; c.beginPath(); for (const q of arr) poly(c, q); c.fill(); };
    fillQ(dark, mixHex(PAL.winDark, PAL.haze, hk * 0.7));
    fillQ(sun, mixHex(PAL.winSun, PAL.haze, hk * 0.5));
    fillQ(sky, mixHex('#6E4472', PAL.haze, hk * 0.5));
    fillQ(lit, mixHex(PAL.winLit, PAL.haze, hk * 0.4));
    fillQ(broken, PAL.winBroken);
    // ground-floor storefronts
    const panes = [], brokenP = [];
    for (let col = 0; ; col++) {
      const za = B.z0 + 0.8 + col * 3.6, zb = za + 3.0;
      if (zb > B.z1 - 0.5) break;
      if (za < z0) continue;
      const q = [P3(C, X, 0.35, za), P3(C, X, 0.35, zb), P3(C, X, 2.9, zb), P3(C, X, 2.9, za)];
      (H(B.k, col, 9) < 0.35 ? brokenP : panes).push(q);
    }
    fillQ(panes, mixHex('#2A2244', PAL.haze, hk));
    if (brokenP.length) {
      c.fillStyle = PAL.winBroken; c.beginPath();
      for (const q of brokenP) {
        poly(c, [q[0], q[1], [lerp(q[1][0], q[2][0], 0.3), lerp(q[1][1], q[2][1], 0.3)], [lerp(q[0][0], q[1][0], 0.7), lerp(q[3][1], q[0][1], 0.45)], [lerp(q[0][0], q[1][0], 0.45), lerp(q[3][1], q[0][1], 0.15)], [lerp(q[0][0], q[1][0], 0.2), lerp(q[3][1], q[0][1], 0.6)], q[3]]);
      }
      c.fill();
    }
    c.fillStyle = mixHex(B.sign, PAL.haze, hk); c.beginPath(); quad3(c, C, [X, 3.05, Math.max(z0, B.z0 + 0.4)], [X, 3.05, z1 - 0.4], [X, 3.8, z1 - 0.4], [X, 3.8, Math.max(z0, B.z0 + 0.4)]); c.fill();
    if (B.awning) { c.fillStyle = mixHex(B.awnCol, PAL.haze, hk); c.beginPath(); quad3(c, C, [X, 3.0, Math.max(z0, B.z0 + 1)], [X, 3.0, z1 - 1], [X - s * 1.4, 2.3, z1 - 1], [X - s * 1.4, 2.3, Math.max(z0, B.z0 + 1)]); c.fill(); }
    c.strokeStyle = mixHex('#1A1430', PAL.haze, hk); c.lineWidth = Math.max(0.6, pw0 * 0.12);
    c.beginPath();
    for (let fl = 1; fl < 24; fl++) { const y = 4.0 + fl * 3.4 - 1.2; if (y > B.h - 1) break; const a = P3(C, X, y, z0), e = P3(C, X, y, Math.min(z1, z1)); c.moveTo(a[0], a[1]); c.lineTo(e[0], e[1]); }
    c.stroke();
  }
  // rim light along the top edge (the left side is backlit, the right side lit)
  c.strokeStyle = s < 0 ? PAL.rim : PAL.rimHot; c.lineWidth = Math.max(1, (C.f * 0.25) / Math.max(1, zm - C.Z0)); c.lineJoin = 'round';
  c.globalAlpha = 1 - hk * 0.6;
  c.beginPath();
  let first = true;
  for (const [z, y] of B.top) { const p = P3(C, X, y - 0.15, Math.max(z0, z)); if (first) c.moveTo(p[0], p[1]); else c.lineTo(p[0], p[1]); first = false; }
  c.stroke();
  c.globalAlpha = 1;
}

function box3(C, X, Z, yaw, len, wid, y0, y1) {
  const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw), hl = len / 2, hw = wid / 2;
  const at = (i, j, y) => [X + fx * hl * i + rx * hw * j, y, Z + fz * hl * i + rz * hw * j];
  const faces = [
    { n: [fx, fz], q: [at(1, -1, y0), at(1, 1, y0), at(1, 1, y1), at(1, -1, y1)] },
    { n: [-fx, -fz], q: [at(-1, 1, y0), at(-1, -1, y0), at(-1, -1, y1), at(-1, 1, y1)] },
    { n: [rx, rz], q: [at(1, 1, y0), at(-1, 1, y0), at(-1, 1, y1), at(1, 1, y1)] },
    { n: [-rx, -rz], q: [at(-1, -1, y0), at(1, -1, y0), at(1, -1, y1), at(-1, -1, y1)] },
  ];
  const vis = faces.filter((F) => { const cxm = (F.q[0][0] + F.q[2][0]) / 2, czm = (F.q[0][2] + F.q[2][2]) / 2; return F.n[0] * (C.X0 - cxm) + F.n[1] * (C.Z0 - czm) > 0; });
  if (C.camH > y1) vis.push({ n: null, q: [at(-1, -1, y1), at(1, -1, y1), at(1, 1, y1), at(-1, 1, y1)] });
  return vis;
}
const SUNV = [SUN_KX / Math.hypot(SUN_KX, 1), 1 / Math.hypot(SUN_KX, 1)];
function drawBox(c, C, faces, base, { glass = false } = {}) {
  for (const F of faces) {
    const lam = F.n ? F.n[0] * SUNV[0] + F.n[1] * SUNV[1] : 0.2;
    const col = F.n === null ? mixHex(base, '#8A6A9A', 0.35) : lam > 0.1 ? mixHex(base, '#FF9A6A', 0.25 + 0.3 * lam) : mixHex(base, '#1E1834', 0.45);
    c.fillStyle = glass && F.n ? mixHex('#1E1834', col, 0.25) : col;
    c.beginPath(); poly(c, F.q.map((q) => P3(C, q[0], q[1], q[2]))); c.fill();
  }
}

function drawStreet(c, C, W, b, { crater = null, piles = [] } = {}) {
  if (b.y1 > C.hy) {
    const g = c.createLinearGradient(0, C.hy, 0, C.hy + 200);
    g.addColorStop(0, '#7E5672'); g.addColorStop(0.15, '#4E3C5E'); g.addColorStop(1, '#30294A');
    c.fillStyle = g; c.fillRect(b.x0, C.hy, b.x1 - b.x0, Math.min(200, b.y1 - C.hy));
    c.fillStyle = '#30294A'; if (b.y1 > C.hy + 200) c.fillRect(b.x0, C.hy + 199, b.x1 - b.x0, b.y1 - C.hy - 199);
  }
  const zn = C.Z0 + ZN;
  for (const s of [-1, 1]) {
    c.fillStyle = PAL.sidewalk; c.beginPath(); quad3(c, C, [s * XC, 0.15, zn], [s * XF, 0.15, zn], [s * XF, 0.15, ZFAR], [s * XC, 0.15, ZFAR]); c.fill();
    c.fillStyle = PAL.curb; c.beginPath(); quad3(c, C, [s * XC, 0, zn], [s * XC, 0.15, zn], [s * XC, 0.15, ZFAR], [s * XC, 0, ZFAR]); c.fill();
    c.strokeStyle = 'rgba(20,14,34,0.5)'; c.lineWidth = 1.2; c.beginPath();
    for (let z = Math.ceil(zn / 2.5) * 2.5; z < 70; z += 2.5) { const a = P3(C, s * XC, 0.15, z), e = P3(C, s * XF, 0.15, z); c.moveTo(a[0], a[1]); c.lineTo(e[0], e[1]); }
    c.stroke();
  }
  c.fillStyle = PAL.mark; c.beginPath();
  for (const X of [-4.5, 4.5]) for (let z = 3, i = 0; z < 300; z += 9, i++) { if (H(7, i, X > 0 ? 1 : 2) < 0.2) continue; poly3(c, C, [[X - 0.08, 0, z], [X + 0.08, 0, z], [X + 0.08, 0, z + 3], [X - 0.08, 0, z + 3]]); }
  for (const X of [-8.6, 8.6]) poly3(c, C, [[X - 0.08, 0, zn], [X + 0.08, 0, zn], [X + 0.08, 0, ZFAR], [X - 0.08, 0, ZFAR]]);
  for (let i = 0; i < 16; i++) { const X = -8.2 + i * 1.1; if (H(9, i, 3) < 0.25) continue; poly3(c, C, [[X, 0, 10.5], [X + 0.55, 0, 10.5], [X + 0.55, 0, 13.5 - 1.5 * H(9, i, 4) ** 3], [X, 0, 13.5]]); }
  c.fill();
  c.fillStyle = PAL.markY; c.beginPath();
  for (const X of [-0.22, 0.12]) for (let z = zn, i = 0; z < ZFAR; z += 14, i++) poly3(c, C, [[X, 0, z], [X + 0.1, 0, z], [X + 0.1, 0, z + 11 + 3 * H(8, i, 1)], [X, 0, z + 11]]);
  c.fill();
  // potholes and cracks
  for (const P of W.holes) {
    const pts = []; for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; pts.push([P.X + Math.cos(a) * P.rx * (0.85 + 0.3 * H(P.Z, i, 1)), 0, P.Z + Math.sin(a) * P.rz]); }
    c.fillStyle = '#5A4E6A'; c.beginPath(); poly3(c, C, pts.map(([x, y, z]) => [x, y, z - 0.12])); c.fill();
    c.fillStyle = '#17111F'; c.beginPath(); poly3(c, C, pts); c.fill();
  }
  const crackPath = (dy, k) => {
    c.beginPath();
    for (const K of W.cracks) {
      const Q = K.P.filter((q) => q[1] >= zn).map(([x, z]) => { const p = P3(C, x, 0, z); return [p[0], p[1] + dy, Math.max(0.45, (C.f * K.w * k) / (z - C.Z0) / 2)]; });
      if (Q.length < 2) continue;
      const Lf = [], Rt = [];
      for (let i = 0; i < Q.length; i++) {
        const a = Q[Math.max(0, i - 1)], e = Q[Math.min(Q.length - 1, i + 1)], tx = e[0] - a[0], ty = e[1] - a[1], l = Math.hypot(tx, ty) || 1;
        const w = i === 0 || i === Q.length - 1 ? 0.3 : Q[i][2];
        Lf.push([Q[i][0] - (ty / l) * w, Q[i][1] + (tx / l) * w]); Rt.push([Q[i][0] + (ty / l) * w, Q[i][1] - (tx / l) * w]);
      }
      poly(c, [...Lf, ...Rt.reverse()]);
    }
    c.fill();
  };
  c.fillStyle = PAL.lip; crackPath(1.5, 0.7);
  c.fillStyle = PAL.crack; crackPath(0, 1);
  if (crater) drawCrater(c, C, crater);
  // sunlight through the gaps on the left, across the street
  c.globalCompositeOperation = 'lighter';
  c.fillStyle = 'rgba(255,128,70,0.24)';
  c.beginPath();
  for (const [ga, gb] of [[19, 44], [118, 131]]) poly3(c, C, [[-XF, 0.02, ga], [-XF, 0.02, gb], [XF, 0.02, gb - LZ], [XF, 0.02, ga - LZ]]);
  c.fill();
  c.globalCompositeOperation = 'source-over';
  // facades, far to near on each side
  for (const side of [W.L, W.R]) for (let i = side.length - 1; i >= 0; i--) drawFacade(c, C, side[i], b);
  // the collapsed block in the left gap: a rubble mound, backlit
  const mound = [];
  for (let i = 0; i <= 12; i++) { const z = 19 + (25 * i) / 12; mound.push([-XF - 3, 2.6 + 2.2 * Math.sin((Math.PI * i) / 12) + S(5, i, 1) * 0.6, z]); }
  const base = [];
  for (let i = 12; i >= 0; i--) { const z = 19 + (25 * i) / 12; base.push([-XC - 0.8 - 1.2 * Math.sin((Math.PI * i) / 12), 0, z]); }
  c.fillStyle = '#2A2140'; c.beginPath(); poly(c, [...mound, ...base].map((q) => P3(C, q[0], q[1], q[2]))); c.fill();
  c.strokeStyle = PAL.rim; c.lineWidth = 2.5; c.beginPath(); mound.forEach((q, i) => { const p = P3(C, q[0], q[1], q[2]); if (i) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); }); c.stroke();
  // props, far to near
  const props = [];
  for (const K of W.cars) props.push({ Z: K.Z, draw: () => {
    const body = box3(C, K.X, K.Z, K.yaw, 4.4, 1.8, 0.28, 1.0), cab = box3(C, K.X - Math.sin(K.yaw) * 0.25, K.Z - Math.cos(K.yaw) * 0.25, K.yaw, 2.3, 1.6, 1.0, 1.0 + 0.48 * (1 - 0.6 * K.wreck));
    drawBox(c, C, box3(C, K.X, K.Z, K.yaw, 3.9, 1.84, 0, 0.36), '#120E18');
    drawBox(c, C, body, K.color); drawBox(c, C, cab, K.color, { glass: true });
  } });
  const T = W.truck;
  props.push({ Z: T.Z, draw: () => {
    drawBox(c, C, box3(C, T.X, T.Z, T.yaw, 7.2, 3.1, 0, 2.5), '#9A929E');
    drawBox(c, C, box3(C, T.X + Math.sin(T.yaw) * 4.7, T.Z + Math.cos(T.yaw) * 4.7, T.yaw, 2.2, 2.9, 0, 2.3), '#3E5276', { glass: false });
    const ax = [-2.4, 1.6].map((u) => P3(C, T.X + Math.sin(T.yaw) * u - Math.cos(T.yaw) * 1.6, 1.25, T.Z + Math.cos(T.yaw) * u + Math.sin(T.yaw) * 1.6));
    c.fillStyle = '#120E18'; c.beginPath(); for (const p of ax) { const rr = (C.f * 0.5) / Math.max(1, T.Z - C.Z0); circ(c, p[0], p[1] - rr * 0.9, rr); circ(c, p[0], p[1] + rr * 0.9, rr); } c.fill();
  } });
  for (const Lp of W.lamps) props.push({ Z: Lp.Z, draw: () => {
    const p0 = P3(C, Lp.X, 0.15, Lp.Z), top = P3(C, Lp.X + Lp.bend * 1.8 * -Lp.side, 7.6 - Lp.bend * 2, Lp.Z);
    const hpx = p0[1] - P3(C, Lp.X, 7.6, Lp.Z)[1];
    if (hpx < 3 || !inB(b, Math.min(p0[0], top[0]) - 50, top[1] - 50, Math.max(p0[0], top[0]) + 50, p0[1])) return;
    const bentTop = [top[0] - p0[0], top[1] - p0[1]];
    lampPost(c, p0[0], p0[1], hpx, { dir: -Lp.side, bend: Lp.bend * 0.8 + (bentTop[0] && 0) });
  } });
  for (const K of W.chunks) props.push({ Z: K.Z, draw: () => {
    const p = P3(C, K.X, K.r * 0.4, K.Z), r = (C.f * K.r) / Math.max(0.5, K.Z - C.Z0);
    if (r > 1.6 && inB(b, p[0] - r, p[1] - r, p[0] + r, p[1] + r)) chunk(c, p[0], p[1], r, K.k * 7 + 3, '#2E2542', H(K.k, 1, 1) < 0.5 ? '#5A4E6C' : '#7A5E6A');
  } });
  for (const Pl of piles) props.push({ Z: Pl.Z, draw: () => {
    const a = P3(C, Pl.X - Pl.w / 2, 0, Pl.Z), e = P3(C, Pl.X + Pl.w / 2, 0, Pl.Z), hp = (C.f * Pl.h) / Math.max(0.5, Pl.Z - C.Z0);
    Pl.peak = rubblePile(c, a[0], e[0], a[1], hp, { seed: Pl.seed });
    Pl.box = { x0: a[0], x1: e[0], y: a[1], h: hp };
  } });
  props.sort((p, q) => q.Z - p.Z);
  for (const p of props) p.draw();
  // god rays from the sun through the gap
  const sun = [C.cx + C.f * SUN_KX, C.hy - C.f * SUN_KE];
  c.globalCompositeOperation = 'lighter';
  c.fillStyle = 'rgba(255,160,96,0.075)';
  c.beginPath();
  for (let i = 0; i < 4; i++) {
    const a0 = 0.3 + i * 0.11, a1 = a0 + 0.03 + 0.03 * H(3, i, 1), L = 1700;
    c.moveTo(sun[0], sun[1]); c.lineTo(sun[0] + Math.cos(a0) * L, sun[1] + Math.sin(a0) * L); c.lineTo(sun[0] + Math.cos(a1) * L, sun[1] + Math.sin(a1) * L); c.closePath();
  }
  c.fill();
  c.globalCompositeOperation = 'source-over';
}

function drawCrater(c, C, K) {
  const ring = (k, y, j = 0.1) => { const P = []; for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU; P.push([K.X + Math.cos(a) * K.r * k * (1 + j * S(K.seed, i, 1)), y, K.Z + Math.sin(a) * K.r * k * (1 + j * S(K.seed, i, 2))]); } return P; };
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU + S(K.seed, i, 3) * 0.2, L = K.r * (1.6 + 1.4 * H(K.seed, i, 4));
    const P = []; for (let j = 0; j <= 6; j++) { const u = j / 6, d = K.r * 0.95 + (L - K.r) * u; P.push([K.X + Math.cos(a + S(K.seed, i, j + 9) * 0.12) * d, K.Z + Math.sin(a + S(K.seed, i, j + 9) * 0.12) * d]); }
    c.strokeStyle = PAL.crack; c.lineCap = 'round';
    for (let j = 0; j < 6; j++) { const p = P3(C, P[j][0], 0, P[j][1]), q = P3(C, P[j + 1][0], 0, P[j + 1][1]); c.lineWidth = Math.max(0.8, (C.f * 0.12 * (1 - j / 7)) / Math.max(1, P[j][1] - C.Z0)); c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.stroke(); }
  }
  c.fillStyle = '#3A2E46'; c.beginPath(); poly3(c, C, ring(1.18, 0.02, 0.14)); c.fill();
  c.fillStyle = '#211A2C'; c.beginPath(); poly3(c, C, ring(1, 0, 0.08)); c.fill();
  c.fillStyle = '#3A2C40'; c.beginPath(); poly3(c, C, ring(0.78, -0.7, 0.06).map(([x, y, z]) => [x, y, z + K.r * 0.12])); c.fill();
  c.fillStyle = '#150F1E'; c.beginPath(); poly3(c, C, ring(0.42, -1.4, 0.05)); c.fill();
  const slabs = [];
  for (let i = 0; i < 13; i++) {
    if (H(K.seed, i, 19) < 0.18) continue;
    const a = ((i + 0.6 * S(K.seed, i, 20)) / 13) * TAU, a1 = a + 0.22 + 0.22 * H(K.seed, i, 23), sk = S(K.seed, i, 25) * 0.14;
    const ri = K.r * (0.9 + 0.1 * H(K.seed, i, 24)), ro = K.r * (1.1 + 0.25 * H(K.seed, i, 21)), lift = 0.2 + 0.65 * H(K.seed, i, 22);
    const q = [[K.X + Math.cos(a) * ri, lift, K.Z + Math.sin(a) * ri], [K.X + Math.cos(a1) * ri, lift * (0.5 + 0.5 * H(K.seed, i, 26)), K.Z + Math.sin(a1) * ri],
      [K.X + Math.cos(a1 + sk) * ro, 0, K.Z + Math.sin(a1 + sk) * ro], [K.X + Math.cos(a + sk) * ro, 0, K.Z + Math.sin(a + sk) * ro]];
    slabs.push({ q, far: Math.sin(a + 0.15) > 0, Z: K.Z + Math.sin(a) * K.r, lit: Math.cos(a) < -0.2 });
  }
  slabs.sort((p, q) => q.Z - p.Z);
  for (const L of slabs) {
    const q = L.q;
    if (L.far) { c.fillStyle = '#17111F'; c.beginPath(); poly3(c, C, [q[0], q[1], [q[1][0], -0.4, q[1][2]], [q[0][0], -0.4, q[0][2]]]); c.fill(); }
    c.fillStyle = L.lit ? '#6A5068' : L.far ? '#4E4262' : '#3A3050'; c.beginPath(); poly3(c, C, q); c.fill();
    c.strokeStyle = 'rgba(255,170,120,0.6)'; c.lineWidth = 2; c.beginPath(); const p0 = P3(C, ...q[0]), p1 = P3(C, ...q[1]); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.stroke();
  }
  for (let i = 0; i < 26; i++) {
    const a = H(K.seed, i, 30) * TAU, d = K.r * (0.3 + 1.5 * H(K.seed, i, 31)), X = K.X + Math.cos(a) * d, Z = K.Z + Math.sin(a) * d;
    const p = P3(C, X, d < K.r ? -0.6 : 0.1, Z), r = (C.f * (0.15 + 0.35 * H(K.seed, i, 32) ** 2)) / Math.max(0.5, Z - C.Z0);
    chunk(c, p[0], p[1], r, K.seed * 13 + i, '#2A2240', H(K.seed, i, 33) < 0.5 ? '#5A4E6C' : '#7A5E6A');
  }
}

// ------------------------------------------------------------------------------------------- the views

function core(name, cam, extra) {
  return {
    name, cam,
    apply: (ctx) => applyCam(ctx, cam, 1),
    toScreen: (x, y) => toScreen(cam, x, y, 1),
    toWorld: (sx, sy) => toWorld(cam, sx, sy, 1),
    ...extra,
  };
}
const camKey = (cam) => `${cam.x},${cam.y},${cam.zoom},${cam.rot}`;

function farLayers(c, cam, seed, { horizon, sun, sunR = 48, clouds = [], far, mid = null, p = [0.02, 0.05, 0.12] }) {
  layer(c, cam, p[0], (b) => {
    skyFill(c, b, horizon);
    for (const [x, y, w, h, kind, k] of clouds) (kind === 's' ? stratus : (cc, ...a) => cloudBank(cc, ...a, { sunX: sun[0] }))(c, x, y, w, h, seed * 7 + k);
    sunDisc(c, sun[0], sun[1], sunR);
  });
  if (far) layer(c, cam, p[1], (b) => skyline(c, b, far));
  if (mid) layer(c, cam, p[2], (b) => skyline(c, b, mid));
}
const FAR = (seed, base, h = [160, 470], extra = {}) => ({ seed: seed * 3 + 1, base, slot: 120, w: [0.55, 1.05], h, fill: PAL.far, haze: PAL.farHaze, win: [3, 4, 9, 10], lit: 0.05, litColor: '#FFD08A', broken: 0.2, gap: 0.08, ...extra });
const MID = (seed, base, h = [240, 640], extra = {}) => ({ seed: seed * 3 + 2, base, slot: 190, w: [0.55, 0.95], h, fill: PAL.mid, haze: PAL.midHaze, rim: PAL.rim, rimW: 3, win: [6, 9, 11, 14], winDark: '#3A2852', lit: 0.07, broken: 0.3, gap: 0.12, ...extra });

function smokes(c, cam, t, seed, p, list) {
  layer(c, cam, p, (b) => {
    for (const [x, y, h, w, k] of list) if (x + h * 0.6 > b.x0 && x - w * 3 < b.x1) smokeColumn(c, x, y, { t, seed: seed * 11 + k, h, w });
  });
}

// --- the 3D street views
function boulevardCam(kind) {
  if (kind === 'crater') return { cx: 960, hy: 360, f: 1000, camH: 2.6, X0: 0, Z0: 0 };
  return { cx: 960, hy: 470, f: 1000, camH: 3.2, X0: 0, Z0: 0 };
}
function streetView(ctx, name, o, kind) {
  const { cam, t, seed } = o;
  const C = boulevardCam(kind), W = world(seed);
  const sun = [C.cx + C.f * SUN_KX, C.hy - C.f * SUN_KE];
  const crater = kind === 'crater' ? { X: 0.3, Z: 9, r: 3.8, seed: seed * 5 + 1 } : null;
  const piles = kind === 'crater' ? [{ X: -6.4, Z: 11.5, w: 4.2, h: 1.5, seed: seed + 1 }, { X: 5.6, Z: 8.4, w: 3.6, h: 1.9, seed: seed + 2 }] : [];
  const smoky = kind === 'smoke';
  drawNow(ctx, (c) => {
    farLayers(c, cam, seed, { horizon: C.hy + 40, sun, sunR: 44, clouds: [[260, C.hy - 300, 700, 60, 's', 1], [1500, C.hy - 360, 760, 70, 'c', 2], [1040, C.hy - 210, 520, 46, 's', 3]],
      far: FAR(seed, C.hy + 10, [140, 420], { sunClear: [sun[0], sun[1], 90] }), mid: MID(seed, C.hy + 40, [160, 380], { sunClear: [sun[0], sun[1], 70] }), p: [0.03, 0.08, 0.16] });
  });
  smokes(ctx, cam, t, seed, 0.12, [[1180, C.hy + 20, 620, 60, 1], [700, C.hy + 20, 520, 50, 2], [1500, C.hy + 30, 700, 70, 3]]);
  cachedRun(ctx, `${name}|B|${seed}|${camKey(cam)}`, (c) => {
    layer(c, cam, 1, (b) => drawStreet(c, C, W, b, { crater, piles }));
  });
  // live: the burning car, window fires, embers
  const fires = [];
  for (const K of W.cars) if (K.burning) { const p = P3(C, K.X, 1.3, K.Z); fires.push([p[0], p[1], (C.f * 1.6) / (K.Z - C.Z0), 1]); }
  { const p = P3(C, -XF, 11.2, 12.6); fires.push([p[0], p[1], (C.f * 1.4) / 12.6, 2]); }
  { const p = P3(C, XF, 15.6, 55); fires.push([p[0], p[1], (C.f * 1.8) / 55, 3]); }
  layer(ctx, cam, 1, () => {
    for (const [x, y, s, k] of fires) {
      smokeColumn(ctx, x, y - s * 0.6, { t, seed: seed * 5 + k, h: 30 * s, w: s * 0.5, lean: 0.5, rate: 2.2, n: 12 });
      fire(ctx, x, y, s, { t, seed: seed * 3 + k });
    }
  });
  if (smoky) smokeStreetFill(ctx, cam, t, seed, C);
  const scaleAt = (y) => Math.max(0.01, ((y - C.hy) * 1.8) / C.camH / 1000);
  const zOf = (y) => (C.f * C.camH) / Math.max(1e-3, y - C.hy);
  const extra = {
    horizon: C.hy, vp: [C.cx, C.hy], sun, ground: kind === 'crater' ? 900 : 930,
    scaleAt, zOf, ground3: (X, Z) => P3(C, X, 0, Z), project: (X, Y, Z) => P3(C, X, Y, Z),
    faces: [...W.R.filter((B) => B.z0 < 80).map((B) => ({ side: 'right', x0: P3(C, XF, 0, Math.max(B.z0, 1))[0], x1: P3(C, XF, 0, B.z1)[0], at: (u, Y) => P3(C, XF, Y, lerp(Math.max(B.z0, 1), B.z1, u)) })),
      ...W.L.filter((B) => B.z0 < 80).map((B) => ({ side: 'left', x0: P3(C, -XF, 0, Math.max(B.z0, 1))[0], x1: P3(C, -XF, 0, B.z1)[0], at: (u, Y) => P3(C, -XF, Y, lerp(Math.max(B.z0, 1), B.z1, u)) }))],
    lamps: W.lamps.filter((L) => L.Z < 80).map((L) => ({ base: P3(C, L.X, 0.15, L.Z), top: P3(C, L.X, 7.6, L.Z), scale: scaleAt(P3(C, L.X, 0, L.Z)[1]) })),
    cars: W.cars.map((K) => ({ at: P3(C, K.X, 0, K.Z), roof: P3(C, K.X, 1.5, K.Z), scale: scaleAt(P3(C, K.X, 0, K.Z)[1]) })),
    truck: { at: P3(C, W.truck.X, 0, W.truck.Z), top: P3(C, W.truck.X, 2.5, W.truck.Z) },
    front: (cx) => layer(cx, cam, 1.05, (b) => fxEmbers(cx, { t, seed: seed + 3, n: 46, x: b.x0, y: b.y0, w: b.x1 - b.x0, h: b.y1 - b.y0, wind: 40, rise: 60 })),
  };
  if (crater) {
    const ctr = P3(C, crater.X, 0, crater.Z), nearR = P3(C, crater.X, 0, crater.Z - crater.r), farR = P3(C, crater.X, 0, crater.Z + crater.r);
    extra.crater = { x: ctr[0], y: ctr[1], rx: (C.f * crater.r) / (crater.Z - C.Z0), top: farR[1], bottom: nearR[1], floor: P3(C, crater.X, -1.4, crater.Z)[1] };
    extra.piles = piles.map((Pl) => { const a = P3(C, Pl.X - Pl.w / 2, 0, Pl.Z), e = P3(C, Pl.X + Pl.w / 2, 0, Pl.Z); return { x0: a[0], x1: e[0], y: a[1], top: a[1] - (C.f * Pl.h) / (Pl.Z - C.Z0) * 0.9, x: (a[0] + e[0]) / 2, scale: scaleAt(a[1]) }; });
  }
  return core(name, cam, extra);
}
function smokeStreetFill(ctx, cam, t, seed, C) {
  layer(ctx, cam, 1, (b) => {
    ctx.fillStyle = 'rgba(20,14,28,0.45)';
    ctx.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
    const top = C.hy - 150, span = b.x1 - b.x0 + 900, P = [];
    for (let row = 0; row < 4; row++) {
      const n = 7 + row * 2;
      for (let i = 0; i < n; i++) {
        const dir = row % 2 ? 1 : -1, ph = fract(H(seed, i, row + 1) * 0.35 + i / n + dir * t * 0.008 * (0.8 + 0.4 * H(seed, i, row + 9)));
        const r = (170 + 130 * H(seed, i, row + 20)) * (1 + row * 0.3);
        P.push([b.x0 - 450 + ph * span, top + row * 170 + r * 0.55 + Math.sin(t * 0.4 + i + row) * 10, r, row, i]);
      }
    }
    ctx.fillStyle = '#211C27'; ctx.fillRect(b.x0, top + 200, b.x1 - b.x0, Math.max(0, b.y1 - top - 200));
    const shell = (col, k, ox, oy, rows) => {
      ctx.fillStyle = col; ctx.beginPath();
      for (const [x, y, r, row] of P) if (row <= rows) { const rr = r * k; ctx.moveTo(x + ox * r + rr, y + oy * r); ctx.arc(x + ox * r, y + oy * r, rr, 0, TAU); }
      ctx.fill();
    };
    shell('#141117', 1, 0.08, 0.1, 9);
    shell('#3A3241', 0.97, -0.1, -0.12, 9);
    shell('#5E4652', 0.97, -0.1, -0.12, 0);
    shell('#29232E', 0.93, 0, 0, 9);
    ctx.strokeStyle = '#141117'; ctx.lineCap = 'round';
    for (const [x, y, r, row, i] of P) {
      if (row > 2 || H(seed, i, row + 40) < 0.4) continue;
      ctx.lineWidth = 3 + row;
      ctx.beginPath(); ctx.arc(x - r * 0.05, y - r * 0.08, r * 0.82, 0.15 + 0.3 * H(seed, i, row + 41), 1.4 + 0.5 * H(seed, i, row + 42)); ctx.stroke();
    }
  });
}

// --- street_side: a side-on street with storefronts across it
const SS = { facP: 0.6, curbP: 0.64, horizon: 600, gk: 330 };
const ssGround = (p) => SS.horizon + SS.gk * p;
function facadeRow(c, b, seed, fires) {
  const base = ssGround(SS.facP) - 4, G = 380, F = 340, slot = 520;
  const k0 = Math.floor(b.x0 / slot) - 1, k1 = Math.ceil(b.x1 / slot) + 1;
  const xk = (k) => k * slot + S(seed, k, 1) * 70;
  const stores = [];
  for (let k = k0; k <= k1; k++) {
    const x0 = xk(k), x1 = xk(k + 1), w = x1 - x0, r = H(seed, k, 2);
    if (r < 0.12) { rubblePile(c, x0 - 20, x1 + 20, base, 170 + 80 * H(seed, k, 3), { seed: seed * 9 + k }); continue; }
    const floors = r < 0.3 ? 0 : r < 0.66 ? 1 : 2 + Math.floor(H(seed, k, 4) * 3);
    const top = base - G - floors * F;
    const wall = PAL.wallR[(k & 3)], broken = floors >= 2 && H(seed, k, 5) < 0.35;
    c.fillStyle = mixHex(wall, '#4A3A66', 0.25);
    c.beginPath();
    if (broken) { c.moveTo(x0, base); c.lineTo(x0, top + F * 0.3); for (let i = 1; i < 6; i++) c.lineTo(x0 + (w * i) / 6, top + F * (0.3 + 0.5 * (i / 6)) + S(seed, k, 10 + i) * 30); c.lineTo(x1, top + F * 0.9); c.lineTo(x1, base); c.closePath(); }
    else c.rect(x0, top, w, base - top);
    c.fill();
    const lg = c.createLinearGradient(0, top, 0, top + F * 1.4);
    lg.addColorStop(0, 'rgba(255,150,96,0.3)'); lg.addColorStop(1, 'rgba(255,150,96,0)');
    c.fillStyle = lg; c.fill();
    c.fillStyle = PAL.rim; c.fillRect(x0, broken ? top + F * 0.3 : top, 5, base - (broken ? top + F * 0.3 : top));
    if (!broken) { c.fillStyle = mixHex(wall, '#8A6A8A', 0.35); c.fillRect(x0 - 6, top - 16, w + 12, 22); c.fillStyle = PAL.rimHot; c.fillRect(x0 - 6, top - 16, w + 12, 4); }
    // upper floors
    for (let f = 0; f < floors; f++) {
      const fy = base - G - (f + 1) * F;
      if (broken && fy < top + F * 0.9) continue;
      const nW = Math.max(2, Math.round(w / 170));
      for (let i = 0; i < nW; i++) {
        const wx = x0 + (w * (i + 0.5)) / nW - 42, wy = fy + 80, hv = H(seed * 13 + k, f, i);
        c.fillStyle = mixHex(wall, '#8A6A8A', 0.3); c.fillRect(wx - 8, wy + 168, 100, 12);
        c.fillStyle = hv < 0.1 ? PAL.winLit : hv < 0.22 ? PAL.winBroken : PAL.winDark; c.fillRect(wx, wy, 84, 166);
        if (hv >= 0.1 && hv < 0.22) { c.fillStyle = '#4A4268'; c.beginPath(); c.moveTo(wx, wy + 166); c.lineTo(wx + 30, wy + 120); c.lineTo(wx + 44, wy + 166); c.closePath(); c.fill(); }
        else if (hv >= 0.22) { c.fillStyle = 'rgba(160,140,200,0.18)'; c.beginPath(); c.moveTo(wx + 10, wy + 166); c.lineTo(wx + 60, wy); c.lineTo(wx + 74, wy); c.lineTo(wx + 24, wy + 166); c.closePath(); c.fill(); }
        if (hv > 0.965) fires.push([wx + 42, wy + 140, 120, seed * 7 + k * 3 + f * 5 + i]);
      }
    }
    // the storefront
    const signC = ['#2E5A5E', '#6A3A2A', '#4A3A6A', '#5A5A3A'][k & 3];
    c.fillStyle = mixHex(signC, '#2A2340', 0.35); c.fillRect(x0 + 10, base - G + 10, w - 20, 64);
    c.fillStyle = 'rgba(255,190,140,0.25)'; c.fillRect(x0 + 10, base - G + 10, w - 20, 8);
    const gx0 = x0 + 34, gx1 = x1 - 140, gy0 = base - G + 110, gy1 = base - 24;
    c.fillStyle = '#4E4268'; c.fillRect(gx0 - 10, gy0 - 10, gx1 - gx0 + 20, gy1 - gy0 + 20);
    const brokenG = H(seed, k, 6) < 0.55;
    c.fillStyle = '#1C1630'; c.fillRect(gx0, gy0, gx1 - gx0, gy1 - gy0);
    if (brokenG) {
      c.fillStyle = PAL.winBroken; c.beginPath(); c.moveTo(gx0 + (gx1 - gx0) * 0.2, gy1); c.lineTo(gx0 + (gx1 - gx0) * 0.3, gy0 + 60); c.lineTo(gx0 + (gx1 - gx0) * 0.45, gy0 + 130); c.lineTo(gx0 + (gx1 - gx0) * 0.6, gy0 + 20); c.lineTo(gx0 + (gx1 - gx0) * 0.72, gy0 + 150); c.lineTo(gx0 + (gx1 - gx0) * 0.85, gy1); c.closePath(); c.fill();
      c.fillStyle = 'rgba(170,190,230,0.55)'; c.beginPath();
      for (let i = 0; i < 6; i++) { const sx = gx0 + (gx1 - gx0) * (0.1 + 0.8 * H(seed, k, 30 + i)), sy = base + 6 + 10 * H(seed, k, 40 + i); c.moveTo(sx, sy); c.lineTo(sx + 14, sy - 4); c.lineTo(sx + 6, sy + 5); c.closePath(); }
      c.fill();
    } else { c.fillStyle = 'rgba(190,170,230,0.16)'; c.beginPath(); c.moveTo(gx0 + 40, gy1); c.lineTo(gx0 + 150, gy0); c.lineTo(gx0 + 190, gy0); c.lineTo(gx0 + 80, gy1); c.closePath(); c.fill(); }
    c.fillStyle = '#4E4268'; c.fillRect(gx0 + (gx1 - gx0) / 2 - 4, gy0, 8, gy1 - gy0);
    c.fillStyle = '#2A2240'; c.fillRect(x1 - 118, base - 280, 84, 280);
    c.fillStyle = '#4E4268'; c.fillRect(x1 - 118, base - 286, 84, 8);
    if (H(seed, k, 7) < 0.45) {
      const awn = ['#6A2A3A', '#2A5050', '#6A5A2A', '#3A3A6A'][(k + 2) & 3];
      c.fillStyle = mixHex(awn, '#2A2340', 0.25); c.beginPath(); c.moveTo(x0 + 16, base - G + 80); c.lineTo(x1 - 16, base - G + 80); c.lineTo(x1, base - G + 150);
      for (let i = 10; i >= 0; i--) c.quadraticCurveTo(x0 + ((x1 - x0) * (i + 0.5)) / 10, base - G + 168, x0 + ((x1 - x0) * i) / 10, base - G + 150);
      c.closePath(); c.fill();
      c.fillStyle = 'rgba(255,170,120,0.3)'; c.fillRect(x0 + 16, base - G + 80, x1 - x0 - 32, 10);
    }
    if (floors === 0 && H(seed, k, 8) < 0.7) billboard(c, (x0 + x1) / 2, base - G, w * 0.85, w * 0.42, { seed: seed + k, damage: 0.15 + 0.5 * H(seed, k, 9) });
    stores.push({ k, x0, x1, top, base, glass: [gx0, gy0, gx1, gy1] });
  }
  return stores;
}
function viewStreetSide(ctx, name, o) {
  const { cam, t, seed } = o;
  const sun = [380, 420];
  drawNow(ctx, (c) => {
    farLayers(c, cam, seed, { horizon: 650, sun, clouds: [[300, 250, 760, 50, 's', 1], [1300, 190, 900, 110, 'c', 2], [800, 330, 600, 40, 's', 3]],
      far: FAR(seed, 700, [200, 520], { sunClear: [sun[0], sun[1], 90] }), p: [0.01, 0.05] });
  });
  smokes(ctx, cam, t, seed, 0.07, [[620, 650, 700, 64, 1], [1500, 660, 640, 56, 2], [-600, 650, 600, 60, 3], [2700, 650, 700, 64, 4]]);
  const fires = [];
  let stores = [];
  cachedRun(ctx, `${name}|B|${seed}|${camKey(cam)}`, (c) => {
    layer(c, cam, 0.14, (b) => skyline(c, b, MID(seed, 760, [260, 680], { sunClear: [sun[0] + 30, sun[1], 60] })));
    layer(c, cam, SS.facP, (b) => {
      const gy = ssGround(SS.facP);
      c.fillStyle = '#2E2742'; c.fillRect(b.x0, gy - 4, b.x1 - b.x0, b.y1 - gy);
      stores = facadeRow(c, b, seed, []);
      c.fillStyle = PAL.sidewalk; c.fillRect(b.x0, gy - 6, b.x1 - b.x0, 16);
      c.fillStyle = 'rgba(14,10,24,0.45)'; for (let x = Math.floor(b.x0 / 90) * 90; x < b.x1; x += 90) c.fillRect(x, gy - 6, 2, 16);
      for (let k = Math.floor(b.x0 / 1150) - 1; k <= Math.ceil(b.x1 / 1150); k++) lampPost(c, k * 1150 + 300, gy + 2, 640, { dir: 1, bend: H(seed, k, 50) < 0.25 ? 0.7 : 0 });
    });
    layer(c, cam, SS.curbP, (b) => { const gy = ssGround(SS.curbP); c.fillStyle = PAL.curb; c.fillRect(b.x0, gy - 8, b.x1 - b.x0, 8); c.fillStyle = '#332C48'; c.fillRect(b.x0, gy, b.x1 - b.x0, 2000); });
    layer(c, cam, 0.72, (b) => {
      for (let k = Math.floor(b.x0 / 1900) - 1; k <= Math.ceil(b.x1 / 1900); k++) {
        if (H(seed, k, 60) < 0.35) continue;
        car(c, k * 1900 + 700 + 300 * H(seed, k, 61), ssGround(0.72), 0.95, { dir: H(seed, k, 62) < 0.5 ? 1 : -1, color: ['#8A3A3A', '#4C5E78', '#707078', '#6A5038'][k & 3], crush: H(seed, k, 63) < 0.4 ? 0.4 : 0 });
      }
    });
    for (const [p, w, thick] of [[0.86, 150, 7], [1.16, 210, 11]]) {
      layer(c, cam, p, (b) => { c.fillStyle = PAL.mark; const y = ssGround(p); for (let x = Math.floor(b.x0 / 480) * 480; x < b.x1; x += 480) if (H(seed, Math.round(x / 480), 70 + thick) > 0.2) c.fillRect(x, y, w, thick); });
    }
    layer(c, cam, 1, (b) => {
      c.strokeStyle = PAL.crack; c.lineCap = 'round'; c.lineJoin = 'round';
      for (let k = Math.floor(b.x0 / 700) - 1; k <= Math.ceil(b.x1 / 700); k++) {
        const x = k * 700 + 300 * H(seed, k, 80), y = 860 + 180 * H(seed, k, 81), L = 200 + 260 * H(seed, k, 82);
        c.lineWidth = 2 + 3 * H(seed, k, 83);
        c.beginPath(); c.moveTo(x, y); for (let i = 1; i <= 6; i++) c.lineTo(x + (L * i) / 6, y + S(seed, k, 90 + i) * 14 * (i < 6 ? 1 : 0.3)); c.stroke();
      }
    });
  });
  layer(ctx, cam, SS.facP, (b) => {
    const fl = [];
    facadeFires(b, seed, fl);
    for (const [x, y, s, k] of fl) { smokeColumn(ctx, x, y - s, { t, seed: k, h: 600, w: 46, lean: 0.4, rate: 1.6, n: 12 }); fire(ctx, x, y, s, { t, seed: k }); fires.push([x, y]); }
  });
  const gF = 930;
  return core(name, cam, {
    horizon: SS.horizon, ground: gF, scale: 0.3, sun,
    groundAt: (p) => toFighter(cam, p, 0, ssGround(p))[1],
    storefronts: facadeStores(cam, seed),
    front: (cx) => {
      layer(cx, cam, 1.4, (b) => {
        for (let k = Math.floor(b.x0 / 1300) - 1; k <= Math.ceil(b.x1 / 1300); k++) {
          if (H(seed, k, 100) < 0.4) continue;
          const x = k * 1300 + 500 * H(seed, k, 101);
          chunk(cx, x, ssGround(1.4) - 10, 40 + 40 * H(seed, k, 102), seed * 5 + k, '#1E1830', '#3A3050');
          chunk(cx, x + 70, ssGround(1.4) + 10, 26 + 20 * H(seed, k, 103), seed * 5 + k + 1, '#1E1830', '#3A3050');
        }
      });
      fxEmbers(cx, { t, seed: seed + 5, n: 40, wind: 50, rise: 60 });
    },
  });
}
function facadeFires(b, seed, out) {
  const slot = 520, k0 = Math.floor(b.x0 / slot) - 1, k1 = Math.ceil(b.x1 / slot) + 1, base = ssGround(SS.facP) - 4;
  for (let k = k0; k <= k1; k++) {
    const r = H(seed, k, 2);
    if (r < 0.3) continue;
    const floors = r < 0.66 ? 1 : 2 + Math.floor(H(seed, k, 4) * 3), x0 = k * slot + S(seed, k, 1) * 70, w = (k + 1) * slot + S(seed, k + 1, 1) * 70 - x0;
    const top = base - 380 - floors * 340, broken = floors >= 2 && H(seed, k, 5) < 0.35;
    for (let f = 0; f < floors; f++) {
      const fy = base - 380 - (f + 1) * 340;
      if (broken && fy < top + 340 * 0.9) continue;
      const nW = Math.max(2, Math.round(w / 170));
      for (let i = 0; i < nW; i++) if (H(seed * 13 + k, f, i) > 0.965) out.push([x0 + (w * (i + 0.5)) / nW, fy + 80 + 150, 120, seed * 7 + k * 3 + f * 5 + i]);
    }
  }
}
function facadeStores(cam, seed) {
  const out = [], slot = 520, base = ssGround(SS.facP) - 4;
  const [ax] = toWorld(cam, 0, 540, SS.facP), [bx] = toWorld(cam, 1920, 540, SS.facP);
  for (let k = Math.floor(Math.min(ax, bx) / slot) - 1; k <= Math.ceil(Math.max(ax, bx) / slot) + 1; k++) {
    if (H(seed, k, 2) < 0.12) continue;
    const x0 = k * slot + S(seed, k, 1) * 70, x1 = (k + 1) * slot + S(seed, k + 1, 1) * 70;
    const a = toFighter(cam, SS.facP, x0 + 34, base - 270), e = toFighter(cam, SS.facP, x1 - 140, base - 24);
    out.push({ x0: a[0], y0: a[1], x1: e[0], y1: e[1] });
  }
  return out;
}

// --- rooftops: ledges and a water tank against the sunset
function viewRooftops(ctx, name, o) {
  const { cam, t, seed } = o;
  const sun = [420, 560];
  drawNow(ctx, (c) => {
    farLayers(c, cam, seed, { horizon: 700, sun, sunR: 52, clouds: [[620, 300, 900, 50, 's', 1], [1450, 250, 800, 120, 'c', 2], [1200, 480, 600, 30, 's', 3], [250, 150, 600, 90, 'c', 4]],
      far: FAR(seed, 760, [90, 330], { sunClear: [sun[0], sun[1], 80] }), mid: MID(seed, 900, [150, 520], { sunClear: [sun[0], sun[1], 70], slot: 230 }), p: [0.02, 0.06, 0.18] });
  });
  smokes(ctx, cam, t, seed, 0.1, [[900, 760, 700, 70, 1], [1700, 780, 640, 60, 2], [-200, 760, 600, 60, 3]]);
  const ledges = [{ x0: 470, x1: 930, y: 720, name: 'west' }, { x0: 1000, x1: 2700, y: 690, name: 'main' }];
  const tank = { x: 1560, w: 230 };
  cachedRun(ctx, `${name}|B|${seed}|${camKey(cam)}`, (c) => {
    layer(c, cam, 0.5, (b) => {
      skyline(c, b, { seed: seed * 3 + 7, base: 1300, slot: 380, w: [0.6, 1], h: [380, 560], fill: '#2C2146', haze: '#3A2A52', rim: PAL.rim, rimW: 4, win: [16, 24, 26, 34], winDark: '#1C1530', lit: 0.06, broken: 0.25, setback: 0.2, spire: 0.1, gap: 0.1 });
    });
    layer(c, cam, 1, (b) => {
      for (const [i, L] of ledges.entries()) {
        const x1 = L.x1;
        c.fillStyle = i ? '#241B3A' : '#2A2042'; c.fillRect(L.x0, L.y, x1 - L.x0, Math.max(0, b.y1 - L.y));
        const lg = c.createLinearGradient(L.x0, 0, L.x0 + 260, 0); lg.addColorStop(0, 'rgba(255,150,96,0.32)'); lg.addColorStop(1, 'rgba(255,150,96,0)');
        c.fillStyle = lg; c.fillRect(L.x0, L.y, 260, Math.max(0, b.y1 - L.y));
        c.fillStyle = '#1A1430';
        for (let y = L.y + 90; y < b.y1; y += 130) for (let x = L.x0 + 40; x < x1 - 60; x += 120) { if (H(seed, Math.round(x), Math.round(y)) < 0.1) { c.fillStyle = PAL.winLit; c.fillRect(x, y, 56, 82); c.fillStyle = '#1A1430'; } else c.fillRect(x, y, 56, 82); }
        c.fillStyle = '#3A2E56'; c.fillRect(L.x0 - 10, L.y - 22, x1 - L.x0 + 20, 30);
        c.fillStyle = PAL.rimHot; c.fillRect(L.x0 - 10, L.y - 22, x1 - L.x0 + 20, 5);
        c.fillStyle = PAL.rim; c.fillRect(L.x0 - 10, L.y - 22, 6, Math.max(0, b.y1 - L.y + 22));
      }
      c.fillStyle = '#0E0A18'; c.fillRect(930, 735, 70, Math.max(0, b.y1 - 735));
      const ty = ledges[1].y - 22;
      c.fillStyle = '#2E2444'; c.fillRect(1180, ty - 170, 220, 170); c.fillStyle = PAL.rim; c.fillRect(1180, ty - 170, 5, 170); c.fillStyle = '#3E3058'; c.fillRect(1170, ty - 184, 240, 18);
      c.fillStyle = '#1A1430'; c.fillRect(1230, ty - 130, 60, 130);
      for (const [x, w, h] of [[1860, 120, 80], [2020, 90, 60]]) { c.fillStyle = '#342A4E'; c.fillRect(x, ty - h, w, h); c.fillStyle = PAL.rim; c.fillRect(x, ty - h, 4, h); c.strokeStyle = '#1A1430'; c.lineWidth = 3; c.beginPath(); for (let yy = ty - h + 14; yy < ty - 6; yy += 14) { c.moveTo(x + 10, yy); c.lineTo(x + w - 10, yy); } c.stroke(); }
      c.strokeStyle = '#1A1430'; c.lineWidth = 5; c.beginPath(); c.moveTo(2200, ty); c.lineTo(2200, ty - 420); c.moveTo(2170, ty - 330); c.lineTo(2240, ty - 360); c.moveTo(2175, ty - 260); c.lineTo(2235, ty - 285); c.stroke();
      tank.top = waterTank(c, tank.x, ty, tank.w).top;
    });
  });
  if (tank.top === undefined) tank.top = ledges[1].y - 22 - tank.w * 0.55 - tank.w * 0.62;
  return core(name, cam, {
    horizon: 700, sun, ground: ledges[1].y - 22, scale: 0.36,
    ledges: ledges.map((L) => ({ ...L, y: L.y - 22 })), tank: { x: tank.x, top: tank.top, w: tank.w * 0.92 },
    front: (cx) => fxEmbers(cx, { t, seed: seed + 9, n: 36, wind: 60, rise: 50 }),
  });
}

// --- sky_between: between skyscrapers, looking across
function viewSkyBetween(ctx, name, o) {
  const { cam, t, seed } = o;
  const sun = [640, 640];
  drawNow(ctx, (c) => {
    farLayers(c, cam, seed, { horizon: 760, sun, sunR: 46, clouds: [[700, 400, 900, 50, 's', 1], [1500, 300, 1000, 130, 'c', 2], [200, 200, 700, 100, 'c', 3], [1100, 560, 600, 30, 's', 4]],
      far: FAR(seed, 900, [150, 380], { sunClear: [sun[0], sun[1], 80] }), p: [0.02, 0.06] });
  });
  smokes(ctx, cam, t, seed, 0.09, [[1250, 900, 800, 66, 1], [-80, 900, 700, 60, 2], [2100, 900, 760, 66, 3]]);
  const period = 1800;
  cachedRun(ctx, `${name}|B|${seed}|${camKey(cam)}`, (c) => {
    layer(c, cam, 0.3, (b) => skyline(c, b, MID(seed, 1500, [760, 1300], { slot: 300, w: [0.6, 0.9], win: [10, 14, 16, 22], gap: 0.2, sunClear: [sun[0], sun[1], 60] })));
    layer(c, cam, 1, (b) => {
      for (let k = Math.floor(b.x0 / period) - 1; k <= Math.ceil(b.x1 / period) + 1; k++) {
        const x0 = k * period - 420 + 80 * H(seed, k, 1), x1 = k * period + 230 + 90 * H(seed, k, 2), w = x1 - x0;
        const top = -1400 + 300 * H(seed, k, 3), y0 = Math.max(b.y0, top), y1 = b.y1;
        c.fillStyle = PAL.wallL[k & 3]; c.fillRect(x0, y0, w, y1 - y0);
        const lg = c.createLinearGradient(x0, 0, x0 + w * 0.5, 0); lg.addColorStop(0, 'rgba(255,150,96,0.25)'); lg.addColorStop(1, 'rgba(255,150,96,0)');
        c.fillStyle = lg; c.fillRect(x0, y0, w * 0.5, y1 - y0);
        const dark = [], lit = [];
        for (let y = Math.floor((y0 - top) / 120) * 120 + top + 30; y < y1; y += 120) for (let x = x0 + 34; x < x1 - 60; x += 86) { if (y < y0 - 100) continue; (H(seed * 7 + k, Math.round(x), Math.round(y)) < 0.06 ? lit : dark).push(x, y); }
        c.fillStyle = '#17122A'; c.beginPath(); for (let i = 0; i < dark.length; i += 2) c.rect(dark[i], dark[i + 1], 48, 74); c.fill();
        c.fillStyle = PAL.winLit; c.beginPath(); for (let i = 0; i < lit.length; i += 2) c.rect(lit[i], lit[i + 1], 48, 74); c.fill();
        c.fillStyle = 'rgba(120,96,150,0.35)'; for (let y = Math.floor((y0 - top) / 120) * 120 + top + 112; y < y1; y += 120) c.fillRect(x0, y, w, 8);
        c.fillStyle = PAL.rim; c.fillRect(x0, y0, 6, y1 - y0);
        c.fillStyle = '#0E0A18'; c.fillRect(x1 - 18, y0, 18, y1 - y0);
        if (H(seed, k, 4) < 0.6) { const hy = 300 + 400 * H(seed, k, 5), hx = x0 + w * (0.3 + 0.3 * H(seed, k, 6)); c.fillStyle = '#0A0712'; c.beginPath(); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, rr = 90 * (0.6 + 0.5 * H(seed, k, 10 + i)); c.lineTo(hx + Math.cos(a) * rr * 1.3, hy + Math.sin(a) * rr); } c.closePath(); c.fill(); }
        if (top > b.y0) { c.fillStyle = PAL.rimHot; c.fillRect(x0, top, w, 6); }
      }
    });
  });
  const faces = [];
  const [ax] = toWorld(cam, -400, 540, 1), [bx] = toWorld(cam, 2320, 540, 1);
  for (let k = Math.floor(Math.min(ax, bx) / period) - 1; k <= Math.ceil(Math.max(ax, bx) / period) + 1; k++) {
    const x0 = k * period - 420 + 80 * H(seed, k, 1), x1 = k * period + 230 + 90 * H(seed, k, 2), top = -1400 + 300 * H(seed, k, 3);
    faces.push({ side: 'right', x: x1, y0: top, y1: 4000 }, { side: 'left', x: x0, y0: top, y1: 4000 });
  }
  return core(name, cam, {
    horizon: 760, sun, ground: null, scale: 0.3, faces,
    anchorOn: (face, y) => [face.side === 'right' ? face.x - 6 : face.x + 6, y],
    front: (cx) => fxEmbers(cx, { t, seed: seed + 11, n: 30, wind: 80, rise: 40 }),
  });
}

// --- high_sky: above the city
function viewHighSky(ctx, name, o) {
  const { cam, t, seed, part = null } = o;
  const sun = [380, 830];
  drawNow(ctx, (c) => {
    farLayers(c, cam, seed, { horizon: 900, sun, sunR: 50, clouds: [[700, 760, 1100, 40, 's', 1], [1500, 700, 900, 30, 's', 2], [300, 620, 800, 26, 's', 5]], p: [0.02] });
    layer(c, cam, 0.06, (b) => skyline(c, b, FAR(seed, 960, [30, 110], { slot: 40, win: null, sunClear: [sun[0], sun[1], 60], fill: '#6A4278', haze: '#B86A7E' })));
  });
  smokes(ctx, cam, t, seed, 0.08, [[1100, 950, 520, 30, 1], [600, 950, 420, 24, 2], [1600, 950, 460, 26, 3]]);
  const pk = part ? `${part.x},${part.y},${part.r}` : '-';
  cachedRun(ctx, `${name}|B|${seed}|${camKey(cam)}|${pk}`, (c) => {
    layer(c, cam, 0.35, () => {
      const list = [[300, 420, 900, 210, 1], [1450, 330, 1100, 260, 2], [900, 160, 900, 180, 3], [1800, 640, 800, 150, 4], [100, 700, 700, 120, 5], [1200, 600, 600, 110, 6]];
      for (const [x, y, w, h, k] of list) {
        let px = x, py = y;
        if (part) {
          const [qx, qy] = toWorld(cam, ...toScreen(cam, part.x, part.y, 1), 0.35), dx = px - qx, dy = py - qy, d = Math.hypot(dx, dy) || 1;
          const push = Math.max(0, part.r * 1.3 - d);
          px += (dx / d) * push; py += (dy / d) * push;
        }
        cloudBank(c, px, py, w, h, seed * 7 + k, { sunX: sun[0] });
      }
    });
  });
  return core(name, cam, {
    horizon: 900, sun, ground: null, scale: 0.4, cityTop: 850,
    front: (cx) => fxEmbers(cx, { t, seed: seed + 13, n: 20, wind: 30, rise: 70 }),
  });
}

const VIEWS = {
  wide_boulevard: (ctx, o) => streetView(ctx, 'wide_boulevard', o, 'wide'),
  smoke_street: (ctx, o) => streetView(ctx, 'smoke_street', o, 'smoke'),
  crater: (ctx, o) => streetView(ctx, 'crater', o, 'crater'),
  street_side: (ctx, o) => viewStreetSide(ctx, 'street_side', o),
  rooftops: (ctx, o) => viewRooftops(ctx, 'rooftops', o),
  sky_between: (ctx, o) => viewSkyBetween(ctx, 'sky_between', o),
  high_sky: (ctx, o) => viewHighSky(ctx, 'high_sky', o),
};
/** The view names. */
export const VIEW_NAMES = Object.keys(VIEWS);

/**
 * Draw the named view filling the frame and return its anchors, all in fighter-plane coordinates (draw inside
 * V.apply(ctx); with cam = {} they are plain screen coordinates). Every view returns
 *   {name, cam, apply(ctx), toScreen(x, y), toWorld(sx, sy), horizon, sun: [x, y], ground (the default foot line
 *    y, null in the air), front(ctx) (its foreground layer: draw it after the fighters)}, plus:
 * - 'wide_boulevard' | 'smoke_street' | 'crater' (a 3D street, metres: X across (road -9..9, facades at +-13.5),
 *   Y up, Z away from the camera): vp, scaleAt(y) (rig scale for feet at y: 1000 px = 180 cm), zOf(y),
 *   ground3(X, Z), project(X, Y, Z), faces [{side 'left' | 'right', x0, x1, at(u, Y)}] (building fronts within
 *   80 m: a point u 0..1 along the facade, Y m up: wire anchors), lamps [{base, top, scale}], cars [{at, roof,
 *   scale}], truck {at, top}. ground 930 (crater 900). 'crater' adds crater {x, y, rx, top, bottom, floor} and
 *   piles [{x0, x1, y, top, x, scale}] (rubble heaps: Naoya's is piles[1]).
 * - 'street_side' (side-on, tiles without end along x): ground 930, scale 0.3, groundAt(p) (the ground's y at
 *   depth p), storefronts [{x0, y0, x1, y1}] (the shop windows in view).
 * - 'rooftops': ground 668 (the main ledge), scale 0.36, ledges [{x0, x1, y, name 'west' | 'main'}],
 *   tank {x, top, w} (the water tank's rim, to sit on).
 * - 'sky_between' (tiles along x): ground null, scale 0.3, faces [{side, x, y0, y1}] (tower edges: 'right' is a
 *   tower's right-hand face), anchorOn(face, y) -> [x, y] a hook point on it.
 * - 'high_sky': ground null, scale 0.4, cityTop 850; option part {x, y, r} pushes the clouds apart there.
 */
export function view(ctx, name, { cam = {}, t = 0, seed = 1, ...opts } = {}) {
  const fn = VIEWS[name];
  if (!fn) throw new Error(`city.view: unknown view '${name}' (${VIEW_NAMES.join(', ')})`);
  ctx.save();
  try { return fn(ctx, { ...opts, cam: camOf(cam), t, seed: seed | 0 }); } finally { ctx.restore(); }
}
