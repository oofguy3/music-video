// The comic FX and backgrounds kit for the All Might short: sunbursts, manga focus and speed lines,
// halftone, cartoon clouds, puffy dust, flying rock debris, shock rings, twinkles, impact lines, rain,
// lightning, desert dunes and mountains, cacti, the Earth from low orbit, stars, a satellite,
// confetti, a sonic-boom vapour cone, power-up aura flames, ground cracks, a gold trophy, a WANTED
// poster and a boxing-ring corner post. All comic style: ink outlines, flat cel colours with one hard
// shadow tone, halftone accents.
//
// Every function is pure: it draws on ctx from its arguments only. Randomness is a seeded hash
// (`seed`, and `boil` to re-roll hand-drawn wobble every few frames); time comes in as `t`. Heavy
// static layers (the Earth's textures) are cached by every input they depend on. No text is drawn:
// the trophy plaque, the poster title and the like are lettered by the scenes (lettering.mjs).
//
//   import * as K from './lib/amkit.mjs';
//   K.sunburst(ctx, 540, 600, { rays: 20, colors: ['#FFC928', '#FFE27A'], rot: t * 0.2 });
//   K.dustCloud(ctx, 540, 1500, 260, { seed: 3, t, grow: K.easeOut((t - P.impactT) / 0.6) });

const TAU = Math.PI * 2;
export const INK = '#0B0B12';

// ------------------------------------------------------------------------------------- helpers

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, u) => a + (b - a) * u;
const fract = (x) => x - Math.floor(x);

/** Seeded hash in [0, 1) of up to three integers. */
export function hash01(a, b = 0, c = 0) {
  let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca77) ^ Math.imul(c | 0, 0xc2b2ae3d)) >>> 0;
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d) >>> 0; h ^= h >>> 12; h = Math.imul(h, 0x297a2d39) >>> 0; h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
const hS = (a, b, c) => hash01(a, b, c) * 2 - 1;

/** Ease-out cubic of a clamped 0..1 value (handy for `grow`). */
export const easeOut = (u) => 1 - (1 - clamp(u)) ** 3;

/** '#rrggbb' scaled by k (k < 1 darkens, k > 1 lightens towards white). */
export function shadeHex(hex, k) {
  if (typeof hex !== 'string' || hex[0] !== '#' || hex.length < 7) return hex;
  const n = parseInt(hex.slice(1, 7), 16);
  const ch = (v) => {
    const c = k <= 1 ? v * k : v + (255 - v) * (k - 1);
    return Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0');
  };
  return `#${ch((n >> 16) & 255)}${ch((n >> 8) & 255)}${ch(n & 255)}`;
}

/** Linear mix of two '#rrggbb' colours. */
export function mixHex(a, b, u) {
  const pa = parseInt(a.slice(1, 7), 16), pb = parseInt(b.slice(1, 7), 16);
  const ch = (s) => Math.round(lerp((pa >> s) & 255, (pb >> s) & 255, clamp(u))).toString(16).padStart(2, '0');
  return `#${ch(16)}${ch(8)}${ch(0)}`;
}

function rgba(hex, a) {
  const n = parseInt(hex.slice(1, 7), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function poly(ctx, pts) {
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

/** Closed Catmull-Rom spline through pts (a point [x, y, 1] is a sharp corner). */
function spline(ctx, pts, closed = true, k = 1 / 6) {
  const n = pts.length;
  if (n < 2) return;
  const P = (i) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  ctx.moveTo(pts[0][0], pts[0][1]);
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const k1 = p1[2] ? 0 : k, k2 = p2[2] ? 0 : k;
    ctx.bezierCurveTo(p1[0] + (p2[0] - p0[0]) * k1, p1[1] + (p2[1] - p0[1]) * k1,
      p2[0] - (p3[0] - p1[0]) * k2, p2[1] - (p3[1] - p1[1]) * k2, p2[0], p2[1]);
  }
  if (closed) ctx.closePath();
}

/** The screen-space direction the light comes from (upper left), as a unit vector. */
const LIGHT = [-0.6, -0.8];

/**
 * Cel shading of the current path (call after building it, before any beginPath): fills `shade` on
 * the side away from the light, depth d px, by clipping to the shape and refilling it shifted towards
 * the light in `base`. `build` must rebuild the same path (it is called once more, translated).
 */
function celShade(ctx, build, base, shade, d, light = LIGHT) {
  ctx.save();
  ctx.clip();
  ctx.fillStyle = shade;
  ctx.fill();
  ctx.translate(light[0] * d, light[1] * d);
  ctx.beginPath();
  build();
  ctx.fillStyle = base;
  ctx.fill();
  ctx.restore();
}

let bufCanvas = null, bufCtx = null;
/**
 * Draw fn(ctx2) into an offscreen buffer the size of ctx's canvas (same transform), then composite it
 * at `alpha`, so outlined drawings with overlapping parts fade as one flat image. The buffer is
 * scratch space, cleared on every call (no state survives between calls).
 */
export function withAlpha(ctx, alpha, fn) {
  if (alpha <= 0.002) return undefined;
  if (alpha >= 0.998 || !ctx.canvas) return fn(ctx);
  const cw = ctx.canvas.width, ch = ctx.canvas.height;
  if (!bufCanvas || bufCanvas.width !== cw || bufCanvas.height !== ch) {
    bufCanvas = new ctx.canvas.constructor(cw, ch);
    bufCtx = bufCanvas.getContext('2d');
  }
  const T = ctx.getTransform();
  bufCtx.save();                                // every use starts from the default drawing state
  bufCtx.setTransform(1, 0, 0, 1, 0, 0);
  bufCtx.globalAlpha = 1;
  bufCtx.globalCompositeOperation = 'source-over';
  bufCtx.clearRect(0, 0, cw, ch);
  bufCtx.setTransform(T.a, T.b, T.c, T.d, T.e, T.f);
  const out = fn(bufCtx);
  bufCtx.restore();
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha *= alpha;
  ctx.imageSmoothingEnabled = false;            // a 1:1 copy
  ctx.drawImage(bufCanvas, 0, 0);
  ctx.restore();
  return out;
}

/** A linear ramp for halftoneFill's amount: a0 at (x0, y0) to a1 at (x1, y1). */
export function ramp(x0, y0, x1, y1, a0 = 0, a1 = 1) {
  const dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy || 1;
  return (x, y) => lerp(a0, a1, clamp(((x - x0) * dx + (y - y0) * dy) / L2));
}

// -------------------------------------------------------------------------- burst and lines

/** Alternating wedges of colors[0] / colors[1] (more colours cycle) around (cx, cy), rotated by rot. */
export function sunburst(ctx, cx, cy, { rays = 18, colors = ['#FFC928', '#FFE27A'], rot = 0, radius = 2600, alpha = 1, inner = 0 } = {}) {
  if (alpha <= 0) return;
  const n = Math.max(2, Math.round(rays));
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = colors[0];
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, TAU);
  ctx.fill();
  const step = TAU / n;
  for (let c = 1; c < Math.max(2, colors.length); c++) {
    ctx.fillStyle = colors[c] || colors[1];
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      if (colors.length > 2 && (i % (colors.length - 1)) !== c - 1) continue;
      const a0 = rot + i * step, a1 = a0 + step / 2;
      ctx.moveTo(cx + Math.cos(a0) * inner, cy + Math.sin(a0) * inner);
      ctx.lineTo(cx + Math.cos(a0) * radius, cy + Math.sin(a0) * radius);
      ctx.lineTo(cx + Math.cos(a1) * radius, cy + Math.sin(a1) * radius);
      ctx.lineTo(cx + Math.cos(a1) * inner, cy + Math.sin(a1) * inner);
      ctx.closePath();
    }
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Manga focus (concentration) lines: n thin tapered wedges reaching in from radius `outer` towards
 * (cx, cy), each stopping near `inner` (jittered). `boil` (an integer, e.g. floor(frame / 3)) re-rolls
 * the pattern; `width` scales the wedges.
 */
export function concentrationLines(ctx, { cx = 540, cy = 960, n = 150, inner = 320, outer = 2300, color = INK, alpha = 1, seed = 1, boil = 0, width = 1 } = {}) {
  if (alpha <= 0 || n <= 0) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  const b = boil | 0;
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.45 * hS(seed, b, i * 4)) / n) * TAU;
    const wa = (0.0025 + 0.011 * hash01(seed, b, i * 4 + 1) ** 2) * width;
    const r0 = inner * (0.78 + 0.62 * hash01(seed, b, i * 4 + 2));
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a - wa) * outer, cy + Math.sin(a - wa) * outer);
    ctx.lineTo(cx + Math.cos(a + wa) * outer, cy + Math.sin(a + wa) * outer);
    ctx.closePath();
  }
  ctx.fill();
  ctx.restore();
}

/**
 * Black radial impact wedges for black-and-white impact frames: thick wedges from the frame edge
 * towards the contact point (cx, cy), leaving a clear centre of radius ~inner.
 */
export function impactLines(ctx, cx, cy, { n = 44, seed = 7, color = INK, inner = 200, outer = null, w = 1080, h = 1920, boil = 0, alpha = 1 } = {}) {
  if (alpha <= 0) return;
  const R = outer ?? Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy)) + 60;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  const b = boil | 0;
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.4 * hS(seed, b, i * 3)) / n) * TAU;
    const wa = 0.012 + 0.05 * hash01(seed, b, i * 3 + 1) ** 1.5;
    const r0 = inner * (0.8 + 1.1 * hash01(seed, b, i * 3 + 2));
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a - wa) * R, cy + Math.sin(a - wa) * R);
    ctx.lineTo(cx + Math.cos(a + wa) * R, cy + Math.sin(a + wa) * R);
    ctx.closePath();
  }
  ctx.fill();
  ctx.restore();
}

/** A whole black-and-white impact frame: paper fill plus impact lines converging on (cx, cy). */
export function impactFrame(ctx, w, h, { cx = w / 2, cy = h / 2, seed = 7, boil = 0, paper = '#FFFFFF', ink = INK, n = 46, inner = 220 } = {}) {
  ctx.save();
  ctx.fillStyle = paper;
  ctx.fillRect(-20, -20, w + 40, h + 40);
  ctx.restore();
  impactLines(ctx, cx, cy, { n, seed, color: ink, inner, w, h, boil });
}

/**
 * Parallel speed streaks moving along `angle` (0 = rightwards), scrolling with t * speed: tapered
 * lens-shaped strokes of thickness ~thick, wrapping through a box covering w x h.
 */
export function speedStreaks(ctx, { angle = 0, n = 40, color = '#FFFFFF', alpha = 0.7, seed = 3, t = 0, speed = 2400, w = 1080, h = 1920, thick = 6, len = [220, 900] } = {}) {
  if (alpha <= 0 || n <= 0) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(w / 2, h / 2);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  const R = Math.hypot(w, h) / 2 + 100;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const y = (hash01(seed, i, 1) * 2 - 1) * R;
    const L = lerp(len[0], len[1], hash01(seed, i, 2));
    const th = thick * (0.35 + 1.1 * hash01(seed, i, 3));
    const period = 2 * R + L;
    const x = fract(hash01(seed, i, 4) + (t * speed * (0.6 + 0.8 * hash01(seed, i, 5))) / period) * period - R - L;
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + L * 0.7, y - th, x + L, y);
    ctx.quadraticCurveTo(x + L * 0.7, y + th, x, y);
    ctx.closePath();
  }
  ctx.fill();
  ctx.restore();
}

// ----------------------------------------------------------------------------------- halftone

const spriteCache = new Map();
function dotSprite(ctx, color, dev) {
  const key = `${color}|${dev.toFixed(2)}`;
  let c = spriteCache.get(key);
  if (!c) {
    const S = Math.max(8, Math.round(48 * dev));
    c = new ctx.canvas.constructor(S, S);
    const x = c.getContext('2d');
    x.fillStyle = color;
    x.beginPath();
    x.arc(S / 2, S / 2, S / 2 - 0.5, 0, TAU);
    x.fill();
    x.getImageData(0, 0, 1, 1);
    if (spriteCache.size > 32) spriteCache.delete(spriteCache.keys().next().value);
    spriteCache.set(key, c);
  }
  return c;
}

function stampDots(c, spr, x, y, w, h, cell, angle, amount, ox, oy) {
  const cs = Math.cos(angle), sn = Math.sin(angle);
  const cx = x + w / 2, cy = y + h / 2, R = Math.hypot(w, h) / 2 + cell;
  const n = Math.ceil(R / cell);
  for (let j = -n; j <= n; j++) {
    const v = j * cell;
    for (let i = -n; i <= n; i++) {
      const u = i * cell;
      const px = cx + u * cs - v * sn, py = cy + u * sn + v * cs;
      if (px < x - cell || py < y - cell || px > x + w + cell || py > y + h + cell) continue;
      const a = typeof amount === 'number' ? amount : amount(px, py);
      if (a <= 0.02) continue;
      const r = Math.min(1, a) * cell * 0.575;
      c.drawImage(spr, px - r - ox, py - r - oy, 2 * r, 2 * r);
    }
  }
}

const layerCache = new Map();
/**
 * Halftone dots in the rect (x, y, w, h) on a grid rotated by `angle`, cell px apart. amount is the
 * dot size 0..1 (1 = dots just touching): a number, or a function (x, y) => 0..1 (e.g. ramp(...)).
 * Dots are stamped from a cached sprite (~3 us each). A constant amount (or a function with a `key`
 * naming it) is rendered once into a cached layer keyed by every input, then blitted (~2 ms).
 */
export function halftoneFill(ctx, x, y, w, h, { cell = 14, angle = 0.6, color = INK, amount = 0.5, alpha = 1, key = null } = {}) {
  if (alpha <= 0 || w <= 0 || h <= 0) return;
  if (typeof amount === 'number' && amount <= 0.02) return;
  const T = ctx.getTransform();
  const dev = Math.max(0.25, Math.round(Math.hypot(T.a, T.b) * 20) / 20);
  const spr = dotSprite(ctx, color, dev);
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  const cacheable = typeof amount === 'number' || key !== null;
  if (cacheable) {
    const am = typeof amount === 'number' ? Math.round(amount * 40) / 40 : amount;
    const k = `${key ?? ''}|${typeof am === 'number' ? am : 'f'}|${x}|${y}|${w}|${h}|${cell}|${angle}|${color}|${dev}`;
    let L = layerCache.get(k);
    if (!L) {
      L = new ctx.canvas.constructor(Math.max(1, Math.ceil(w * dev)), Math.max(1, Math.ceil(h * dev)));
      const lc = L.getContext('2d');
      lc.scale(dev, dev);
      stampDots(lc, spr, x, y, w, h, cell, angle, am, x, y);
      lc.getImageData(0, 0, 1, 1);
      if (layerCache.size >= 8) layerCache.delete(layerCache.keys().next().value);
      layerCache.set(k, L);
    }
    ctx.drawImage(L, x, y, w, h);
  } else {
    stampDots(ctx, spr, x, y, w, h, cell, angle, amount, 0, 0);
  }
  ctx.restore();
}

// ------------------------------------------------------------------------- clouds and dust

/**
 * A cartoon cumulus: a flat-ish bottom and a bumpy top of `puffs` puffs, ink outline, a hard shade
 * on the lower right and a few inner puff lines. (x, y) is the middle of its base; w its width.
 */
export function cartoonCloud(ctx, x, y, w, { seed = 1, fill = '#FFFFFF', shade = '#CFE0F5', outline = INK, lineW = null, puffs = 6, alpha = 1 } = {}) {
  if (alpha <= 0 || w <= 1) return;
  const lw = lineW ?? clamp(w * 0.012, 1.5, 5);
  const n = Math.max(3, Math.round(puffs));
  const circles = [];
  for (let i = 0; i < n; i++) {                         // top row: bigger in the middle
    const u = n === 1 ? 0.5 : i / (n - 1);
    const bump = Math.sin(Math.PI * (0.15 + 0.7 * u));
    const r = w * (0.11 + 0.1 * bump) * (0.85 + 0.3 * hash01(seed, i, 1));
    const cx = x + (u - 0.5) * w * 0.74;
    const cy = y - r * 0.55 - w * 0.09 * bump * (0.7 + 0.5 * hash01(seed, i, 2));
    circles.push([cx, cy, r]);
  }
  const bh = w * 0.13;
  const build = () => {
    for (const [cx, cy, r] of circles) { ctx.moveTo(cx + r, cy); ctx.arc(cx, cy, r, 0, TAU); }
    ctx.roundRect(x - w * 0.46, y - bh, w * 0.92, bh, bh * 0.5);
  };
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  build();
  if (outline) { ctx.lineWidth = lw * 2; ctx.strokeStyle = outline; ctx.stroke(); }
  ctx.fillStyle = fill;
  ctx.fill();
  celShade(ctx, build, fill, shade, w * 0.05);
  if (outline) {                                        // inner puff lines
    ctx.strokeStyle = shade;
    ctx.lineWidth = lw * 0.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 1; i < n - 1; i += 2) {
      const [cx, cy, r] = circles[i];
      ctx.moveTo(cx - r * 0.55, cy + r * 0.55);
      ctx.quadraticCurveTo(cx - r * 0.1, cy + r * 0.2, cx + r * 0.35, cy + r * 0.45);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Puffy outlined dust (explosions, footsteps, landings): a cluster of `puffs` round puffs around
 * (x, y) that billows with t (seconds) and expands with grow (0..1+; 0 = a small knot). Ink outline,
 * flat fill, a hard shade on the lower right. alpha fades it as one flat image.
 */
export function dustCloud(ctx, x, y, r, { seed = 1, t = 0, fill = '#F3D9A4', shade = '#C9A26A', outline = INK, puffs = 9, alpha = 1, grow = 1, lineW = null, flat = 0.35 } = {}) {
  if (alpha <= 0.002 || r <= 0.5) return;
  const g = Math.max(0, grow);
  const n = Math.max(3, Math.round(puffs));
  const R = r * (0.35 + 0.65 * Math.min(1, g)) * (1 + 0.25 * Math.max(0, g - 1));
  const circles = [];
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5 * hS(seed, i, 1)) / n) * TAU + t * 0.25 * hS(seed, i, 7);
    const d = R * (0.45 + 0.4 * hash01(seed, i, 2)) * (1 + 0.06 * Math.sin(t * 2.3 + i));
    const pr = R * (0.38 + 0.3 * hash01(seed, i, 3)) * (1 + 0.08 * Math.sin(t * 3.1 + i * 2.1));
    let cy = y + Math.sin(a) * d * (1 - flat * 0.5);
    if (Math.sin(a) > 0) cy = y + Math.sin(a) * d * (1 - flat);      // flattened underside
    circles.push([x + Math.cos(a) * d, cy, pr]);
  }
  circles.push([x, y - R * 0.1, R * 0.55]);
  const lw = lineW ?? clamp(r * 0.03, 1.2, 5);
  withAlpha(ctx, alpha, (c) => {
    const build = () => { for (const [cx, cy, pr] of circles) { c.moveTo(cx + pr, cy); c.arc(cx, cy, pr, 0, TAU); } };
    c.save();
    c.beginPath();
    build();
    if (outline) { c.lineWidth = lw * 2; c.strokeStyle = outline; c.stroke(); }
    c.fillStyle = fill;
    c.fill();
    c.save();
    c.clip();
    c.fillStyle = shade;
    c.fill();
    c.translate(-R * 0.16, -R * 0.2);
    c.beginPath();
    build();
    c.fillStyle = fill;
    c.fill();
    c.restore();
    if (outline) {                                      // a few inner puff curls
      c.strokeStyle = shade;
      c.lineWidth = lw * 0.9;
      c.lineCap = 'round';
      c.beginPath();
      for (let i = 0; i < n; i += 3) {
        const [cx, cy, pr] = circles[i];
        c.moveTo(cx - pr * 0.5, cy + pr * 0.1);
        c.quadraticCurveTo(cx - pr * 0.1, cy - pr * 0.35, cx + pr * 0.35, cy - pr * 0.05);
      }
      c.stroke();
    }
    c.restore();
  });
}

// --------------------------------------------------------------------------- rocks and debris

/** A polygon with its corners rounded off (r = fraction of each edge used by the rounding). */
function roundPoly(ctx, pts, r = 0.3) {
  const n = pts.length;
  const at = (i, u) => { const p = pts[i % n], q = pts[(i + 1) % n]; return [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u]; };
  const start = at(n - 1, 1 - r);
  ctx.moveTo(start[0], start[1]);
  for (let i = 0; i < n; i++) {
    const a = at(i, r), b = at(i, 1 - r);
    ctx.quadraticCurveTo(pts[i][0], pts[i][1], a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
  }
  ctx.closePath();
}

/**
 * A chunky cartoon rock: an outlined lumpy polygon with rounded corners, its shaded sides in `shade`
 * and a lit top face (towards the light) in `fill`, a facet line or two, a crack and a highlight. The
 * light stays upper-left as it spins (rot).
 */
export function rock(ctx, x, y, r, { seed = 1, rot = 0, fill = '#B5793A', shade = '#7A4E2A', light = null, outline = INK, lineW = null, alpha = 1 } = {}) {
  if (r <= 0.3 || alpha <= 0) return;
  const lw = lineW ?? clamp(r * 0.075, 1, 5);
  const n = 7 + Math.floor(hash01(seed, 1, 0) * 3);
  const pts = [];
  const squ = 0.78 + 0.2 * hash01(seed, 2, 0);
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.38 * hS(seed, i, 2)) / n) * TAU;
    const rr = r * (0.8 + 0.28 * hash01(seed, i, 3));
    pts.push([Math.cos(a) * rr * 1.06, Math.sin(a) * rr * squ]);
  }
  const c = Math.cos(-rot), s = Math.sin(-rot);
  const lx = LIGHT[0] * c - LIGHT[1] * s, ly = LIGHT[0] * s + LIGHT[1] * c;
  const top = pts.map(([px, py]) => [px * 0.72 + lx * r * 0.2, py * 0.72 + ly * r * 0.2]);
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  roundPoly(ctx, pts, 0.32);
  if (outline) { ctx.lineWidth = lw * 2; ctx.strokeStyle = outline; ctx.stroke(); }
  ctx.fillStyle = shade;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.beginPath();
  roundPoly(ctx, top, 0.4);
  ctx.fillStyle = fill;
  ctx.fill();
  if (outline) {
    let best = 0, bd = Infinity;                        // one facet edge at the corner nearest the shadow side
    for (let i = 0; i < n; i++) { const d = pts[i][0] * lx + pts[i][1] * ly; if (d < bd) { bd = d; best = i; } }
    ctx.beginPath();
    const i2 = (best + Math.floor(n / 2) + 1) % n;
    for (const i of [best, i2]) {
      const tq = top[i], pq = pts[i];
      ctx.moveTo(tq[0] * 0.9 + pq[0] * 0.1, tq[1] * 0.9 + pq[1] * 0.1);
      ctx.lineTo(tq[0] * 0.35 + pq[0] * 0.65, tq[1] * 0.35 + pq[1] * 0.65);
    }
    const k0 = hash01(seed, 9, 1);                      // a little crack on the top face
    const cx0 = lerp(-0.2, 0.2, k0) * r, cy0 = -0.05 * r;
    ctx.moveTo(cx0, cy0);
    ctx.lineTo(cx0 + r * 0.12, cy0 + r * 0.1);
    ctx.lineTo(cx0 + r * 0.08, cy0 + r * 0.24);
    ctx.lineWidth = lw * 0.7;
    ctx.strokeStyle = outline;
    ctx.stroke();
  }
  ctx.strokeStyle = light || shadeHex(fill, 1.35);      // highlight along the lit edge of the top face
  ctx.lineWidth = Math.max(0.8, lw * 0.9);
  ctx.beginPath();
  let started = false;
  for (let i = 0; i <= n; i++) {
    const p = top[i % n], q = top[(i + 1) % n];
    const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
    if (mx * lx + my * ly > r * 0.12) {
      if (!started) { ctx.moveTo(p[0] * 0.82 + lx * lw, p[1] * 0.82 + ly * lw); started = true; }
      ctx.lineTo(q[0] * 0.82 + lx * lw, q[1] * 0.82 + ly * lw);
    } else started = false;
  }
  ctx.stroke();
  ctx.restore();
  ctx.restore();
}

/**
 * Ballistic flying rock chunks (closed form): n chunks leave (x, y) at t0 in directions angle ±
 * spread/2 (radians; -PI/2 is straight up) at up to `speed` px/s, fall with `gravity` px/s^2 and spin.
 * Sizes run from big to small around `size`. ground (a y) makes them land and stop. Returns their
 * positions [{x, y, r, rot}].
 */
export function debris(ctx, { seed = 1, t = 0, t0 = 0, x = 540, y = 960, n = 16, speed = 1400, spread = 1.4, angle = -Math.PI / 2,
  gravity = 2200, size = 40, colors = ['#B5793A', '#7A4E2A'], spin = 7, outline = INK, ground = null, lineW = null, alpha = 1 } = {}) {
  const dt = t - t0;
  const out = [];
  if (dt < 0 || alpha <= 0) return out;
  for (let i = 0; i < n; i++) {
    const h1 = hash01(seed, i, 11), h2 = hash01(seed, i, 12), h3 = hash01(seed, i, 13);
    const a = angle + (h1 - 0.5) * spread;
    const sp = speed * (0.4 + 0.6 * h2);
    const vx = Math.cos(a) * sp, vy = Math.sin(a) * sp;
    let tt = dt;
    if (ground !== null && gravity > 0) {              // time of landing on the ground line
      const A = 0.5 * gravity, B = vy, C = y - ground;
      const disc = B * B - 4 * A * C;
      if (disc >= 0) { const tl = (-B + Math.sqrt(disc)) / (2 * A); if (tl > 0 && tl < tt) tt = tl; }
    }
    const px = x + vx * tt, py = y + vy * tt + 0.5 * gravity * tt * tt;
    const rr = size * (0.3 + 0.95 * (1 - (i / Math.max(1, n - 1))) ** 1.6) * (0.8 + 0.4 * h3);
    const rot = h3 * TAU + spin * (h1 - 0.5) * 2 * tt;
    const col = colors[i % colors.length];
    rock(ctx, px, py, rr, { seed: seed * 131 + i, rot, fill: col, shade: shadeHex(col, 0.62), outline, lineW, alpha });
    out.push({ x: px, y: py, r: rr, rot });
  }
  return out;
}

// -------------------------------------------------------------------------- rings and sparkles

/**
 * A shockwave ring of radius r (an ellipse when squash < 1, for rings on the ground): a white band
 * `width` px wide with a thin ink edge and a soft outer halo.
 */
export function shockRing(ctx, x, y, r, { width = 36, color = '#FFFFFF', alpha = 1, squash = 1, outline = INK, lineW = null, halo = 0.35 } = {}) {
  if (alpha <= 0 || r <= 0) return;
  const w = Math.min(width, r * 1.6);
  const lw = lineW ?? clamp(w * 0.12, 1, 4);
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  ctx.scale(1, squash);
  if (halo > 0) {
    const g = ctx.createRadialGradient(0, 0, Math.max(0, r - w * 1.5), 0, 0, r + w * 1.5);
    g.addColorStop(0, rgba(color.startsWith('#') ? color : '#FFFFFF', 0));
    g.addColorStop(0.5, rgba(color.startsWith('#') ? color : '#FFFFFF', halo));
    g.addColorStop(1, rgba(color.startsWith('#') ? color : '#FFFFFF', 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r + w * 1.5, 0, TAU);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(0, 0, r + w / 2, 0, TAU);
  ctx.moveTo(Math.max(0, r - w / 2), 0);
  ctx.arc(0, 0, Math.max(0, r - w / 2), 0, TAU, true);
  if (outline) {
    ctx.lineWidth = lw / Math.max(0.2, squash);
    ctx.strokeStyle = outline;
    ctx.stroke();
  }
  ctx.fillStyle = color;
  ctx.fill('evenodd');
  ctx.restore();
}

/** A four-point star sparkle with a soft glow (the classic cartoon twinkle). */
export function twinkle(ctx, x, y, r, { rot = 0, color = '#FFFFFF', glow = '#FFF3B0', alpha = 1, glowR = 1.25 } = {}) {
  if (alpha <= 0 || r <= 0.3) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  if (glow) {
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * glowR);
    g.addColorStop(0, rgba(glow, 0.85));
    g.addColorStop(0.25, rgba(glow, 0.35));
    g.addColorStop(1, rgba(glow, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r * glowR, 0, TAU);
    ctx.fill();
  }
  ctx.rotate(rot);
  const star = (R, k) => {
    ctx.beginPath();
    ctx.moveTo(0, -R);
    ctx.quadraticCurveTo(R * k, -R * k, R, 0);
    ctx.quadraticCurveTo(R * k, R * k, 0, R);
    ctx.quadraticCurveTo(-R * k, R * k, -R, 0);
    ctx.quadraticCurveTo(-R * k, -R * k, 0, -R);
    ctx.closePath();
    ctx.fill();
  };
  ctx.fillStyle = color;
  star(r, 0.1);
  ctx.rotate(Math.PI / 4);
  star(r * 0.42, 0.14);
  ctx.restore();
}

/**
 * Sparkles popping in and out around (cx, cy) within `spread` px: each lives ~0.5-1 s, then
 * reappears elsewhere.
 */
export function sparkles(ctx, { seed = 4, t = 0, cx = 540, cy = 960, spread = 300, n = 12, size = 30, color = '#FFFFFF', glow = '#FFF3B0', alpha = 1, rate = 1 } = {}) {
  if (alpha <= 0) return;
  for (let i = 0; i < n; i++) {
    const per = (0.55 + 0.6 * hash01(seed, i, 1)) / Math.max(0.05, rate);
    const ph = t / per + hash01(seed, i, 2);
    const cyc = Math.floor(ph), u = ph - cyc;
    const s = Math.sin(Math.PI * u) ** 2;
    if (s < 0.02) continue;
    const a = hash01(seed + cyc, i, 3) * TAU, d = Math.sqrt(hash01(seed + cyc, i, 4)) * spread;
    const r = size * (0.5 + 0.7 * hash01(seed + cyc, i, 5)) * s;
    twinkle(ctx, cx + Math.cos(a) * d, cy + Math.sin(a) * d, r, { rot: u * 0.6, color, glow, alpha });
  }
}

// ---------------------------------------------------------------------------- weather and sky

/** Slanted rain streaks (angle = tilt from vertical, + leans right), falling at `speed` px/s. */
export function rain(ctx, { seed = 6, t = 0, angle = 0.22, n = 170, color = '#DCEBFF', alpha = 0.6, w = 1080, h = 1920, len = 90, speed = 2800, width = 3 } = {}) {
  if (alpha <= 0) return;
  const dx = Math.sin(angle), dy = Math.cos(angle);
  const span = h + len + Math.abs(dx) * h;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  for (let pass = 0; pass < 2; pass++) {
    ctx.lineWidth = width * (pass ? 1 : 0.6);
    ctx.beginPath();
    for (let i = pass; i < n; i += 2) {
      const v = speed * (0.8 + 0.4 * hash01(seed, i, 1));
      const d = fract(hash01(seed, i, 2) + (t * v) / span) * span;
      const x0 = hash01(seed, i, 3) * (w + Math.abs(dx) * h) - (dx > 0 ? dx * h : 0);
      const L = len * (0.6 + 0.8 * hash01(seed, i, 4));
      const px = x0 + dx * d, py = -len + dy * d;
      ctx.moveTo(px, py);
      ctx.lineTo(px + dx * L, py + dy * L);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function boltPath(seed, x0, y0, x1, y1, depth, rough) {
  let pts = [[x0, y0], [x1, y1]];
  let amp = Math.hypot(x1 - x0, y1 - y0) * rough;
  for (let d = 0; d < depth; d++) {
    const next = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
      const L = Math.hypot(bx - ax, by - ay) || 1;
      const nx = -(by - ay) / L, ny = (bx - ax) / L;
      const o = hS(seed, d * 977 + i, 5) * amp;
      next.push([(ax + bx) / 2 + nx * o, (ay + by) / 2 + ny * o], pts[i + 1]);
    }
    pts = next;
    amp *= 0.52;
  }
  return pts;
}

/**
 * A jagged lightning bolt from (x0, y0) to (x1, y1) with a few forks: a coloured glow under a white
 * core that tapers towards the end. boil re-rolls the shape.
 */
export function lightning(ctx, x0, y0, x1, y1, { seed = 2, boil = 0, width = 10, color = '#FFFFFF', glow = '#9FE3FF', branches = 3, alpha = 1 } = {}) {
  if (alpha <= 0) return;
  const s = seed * 7919 + (boil | 0) * 104729;
  const main = boltPath(s, x0, y0, x1, y1, 6, 0.22);
  const bolts = [[main, width]];
  for (let b = 0; b < branches; b++) {
    const i = Math.floor((0.2 + 0.55 * hash01(s, b, 31)) * (main.length - 1));
    const [bx, by] = main[i];
    const ang = Math.atan2(y1 - y0, x1 - x0) + hS(s, b, 32) * 0.9;
    const L = Math.hypot(x1 - x0, y1 - y0) * (0.18 + 0.25 * hash01(s, b, 33));
    bolts.push([boltPath(s + b + 1, bx, by, bx + Math.cos(ang) * L, by + Math.sin(ang) * L, 4, 0.25), width * 0.55]);
  }
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [pts, wd] of bolts) {
    ctx.strokeStyle = rgba(glow, 0.3);
    ctx.lineWidth = wd * 4.5;
    ctx.beginPath(); pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py))); ctx.stroke();
    ctx.strokeStyle = glow;
    ctx.lineWidth = wd * 1.9;
    ctx.stroke();
  }
  ctx.strokeStyle = color;
  for (const [pts, wd] of bolts) {                      // white core, tapering
    const n = pts.length - 1;
    for (let i = 0; i < n; i++) {
      ctx.lineWidth = Math.max(0.8, wd * (1 - 0.7 * (i / n)));
      ctx.beginPath();
      ctx.moveTo(pts[i][0], pts[i][1]);
      ctx.lineTo(pts[i + 1][0], pts[i + 1][1]);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Fill (0, 0, w, h) with a vertical gradient: stops = [[pos 0..1, '#hex'], ...] (or an array of colours). */
export function skyGradient(ctx, w, h, stops, { y0 = 0, y1 = h, x = 0, y = 0 } = {}) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  const list = stops.map((s, i) => (Array.isArray(s) ? s : [stops.length === 1 ? 0 : i / (stops.length - 1), s]));
  for (const [p, c] of list) g.addColorStop(clamp(p), c);
  ctx.save();
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

// ------------------------------------------------------------------------------------ desert

function duneWave(u) {                                  // gentle windward rise, quick lee fall
  const f = fract(u), c = 0.66;
  return f < c ? (1 - Math.cos((Math.PI * f) / c)) / 2 : (1 + Math.cos((Math.PI * (f - c)) / (1 - c))) / 2;
}

/**
 * Layered parallax desert dunes. Layer k (far to near) sits from y - amp*(layers-1-k)*0.55 down to the
 * bottom, scrolled by scroll * parallax (scroll = camera x in px for the nearest layer). colors:
 * far-to-near layer colours, each '#hex' or ['#base', '#shade']. Each crest gets an ink line and its
 * lee slope the shade tone.
 */
export function dunes(ctx, { seed = 1, y = 1300, amp = 120, colors = ['#F3D9A4', '#EBC688', '#E2B36B', '#D9A55A'], scroll = 0, w = 1080, h = 1920,
  outline = INK, lineW = 4, step = 10 } = {}) {
  const L = colors.length;
  for (let k = 0; k < L; k++) {
    const spec = colors[k];
    const base = Array.isArray(spec) ? spec[0] : spec;
    const shd = Array.isArray(spec) ? spec[1] : shadeHex(base, 0.84);
    const par = L === 1 ? 1 : 0.18 + 0.82 * (k / (L - 1));
    const yk = y - amp * (L - 1 - k) * 0.55;
    const ak = amp * (0.45 + 0.55 * (k / Math.max(1, L - 1)));
    const off = scroll * par;
    const p1 = 1 / (420 + 260 * hash01(seed, k, 1)), p2 = 1 / (190 + 120 * hash01(seed, k, 2));
    const o1 = hash01(seed, k, 3) * 9, o2 = hash01(seed, k, 4) * 9;
    const prof = (sx) => {
      const X = sx + off;
      return yk - ak * (0.72 * duneWave(X * p1 + o1) + 0.28 * duneWave(X * p2 + o2));
    };
    const build = (dx = 0) => {
      const ext = Math.abs(dx) + 20;
      ctx.moveTo(-ext + dx, h + 20);
      for (let sx = -ext; sx <= w + ext; sx += step) ctx.lineTo(sx + dx, prof(sx));
      ctx.lineTo(w + ext + dx, h + 20);
      ctx.closePath();
    };
    ctx.save();
    ctx.beginPath();
    build();
    ctx.fillStyle = shd;
    ctx.fill();
    ctx.clip();
    ctx.beginPath();                                    // lit where the profile rises towards the light
    build(-ak * 0.9);
    ctx.translate(0, -ak * 0.04);
    ctx.fillStyle = base;
    ctx.fill();
    ctx.restore();
    if (outline && lineW > 0) {
      ctx.save();
      ctx.strokeStyle = outline;
      ctx.lineWidth = lineW * (0.6 + 0.4 * par);
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let sx = -20; sx <= w + 20; sx += step) (sx === -20 ? ctx.moveTo(sx, prof(sx)) : ctx.lineTo(sx, prof(sx)));
      ctx.stroke();
      ctx.restore();
    }
  }
}

/**
 * A big chunky cartoon desert mountain standing on (x, y) (the middle of its base), w wide and h tall:
 * outlined rock slabs with wavy strata bands, a hard shadow on the right, cracks, a few boulders at the
 * foot and, with cave = {x, w, h} (x = the cave's centre on the canvas), a dark cave mouth on the
 * base line. Returns the cave rect {x, y, w, h, cx, cy} (null without a cave).
 */
export function mountain(ctx, x, y, w, h, { seed = 3, colors = null, cave = null, lineW = null, alpha = 1 } = {}) {
  const C = { rock: '#B5793A', deep: '#7A4E2A', light: '#D9A066', sand: '#E2B36B', band: '#9C6532', cave: '#120A06', ...(colors || {}) };
  const lw = lineW ?? clamp(w * 0.006, 2, 6);
  // silhouette: chunky ledges up to a broad double peak
  const pts = [];
  const nL = 7;
  for (let i = 0; i <= nL; i++) {                       // left flank, bottom to top
    const u = i / nL;
    const px = x - w / 2 + w * 0.36 * u + w * 0.03 * hS(seed, i, 1);
    const py = y - h * (u ** 0.85) * (0.9 + 0.1 * hash01(seed, i, 2));
    pts.push([px, py, i % 2 ? 1 : 0]);
  }
  pts.push([x - w * 0.08, y - h * 0.97, 1], [x + w * 0.02, y - h * 0.9], [x + w * 0.1, y - h, 1]);
  for (let i = nL; i >= 0; i--) {                       // right flank, top to bottom
    const u = i / nL;
    const px = x + w / 2 - w * 0.33 * u + w * 0.03 * hS(seed, i, 3);
    const py = y - h * 0.94 * (u ** 0.8) * (0.9 + 0.1 * hash01(seed, i, 4));
    pts.push([px, py, i % 2 ? 0 : 1]);
  }
  const build = () => spline(ctx, pts, true, 0.12);
  const res = cave ? { x: cave.x - cave.w / 2, y: y - cave.h, w: cave.w, h: cave.h, cx: cave.x, cy: y - cave.h * 0.45 } : null;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  build();
  ctx.lineWidth = lw * 2;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = C.rock;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // strata: wavy horizontal bands, alternating tones
  const bands = 7;
  for (let b = 0; b < bands; b++) {
    const yb = y - h * ((b + 0.55) / bands) * 0.98;
    const th = h * (0.035 + 0.03 * hash01(seed, b, 5));
    ctx.beginPath();
    for (let sx = x - w / 2 - 20, j = 0; sx <= x + w / 2 + 20; sx += w / 24, j++) {
      const yy = yb + Math.sin(sx * 0.011 + b * 1.7) * h * 0.012 + hS(seed, b * 50 + j, 6) * h * 0.006;
      if (j === 0) ctx.moveTo(sx, yy); else ctx.lineTo(sx, yy);
    }
    for (let sx = x + w / 2 + 20, j = 0; sx >= x - w / 2 - 20; sx -= w / 24, j++) {
      const yy = yb + th + Math.sin(sx * 0.013 + b * 2.3) * h * 0.01;
      ctx.lineTo(sx, yy);
    }
    ctx.closePath();
    ctx.fillStyle = b % 2 ? C.band : C.light;
    ctx.globalAlpha = alpha * (b % 2 ? 0.85 : 0.55);
    ctx.fill();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = rgba(INK, 0.35);
    ctx.lineWidth = lw * 0.5;
    ctx.stroke();
  }
  // hard shadow on the right of the peak: the shape shifted left leaves the right flank dark
  ctx.save();
  ctx.translate(-w * 0.12, h * 0.02);
  ctx.beginPath();
  build();
  ctx.rect(x - w * 2, y - h * 3, w * 4, h * 4);
  ctx.fillStyle = rgba(C.deep, 0.78);
  ctx.fill('evenodd');
  ctx.restore();
  // rim light on the upper left edge
  ctx.save();
  ctx.translate(w * 0.012, h * 0.016);
  ctx.beginPath();
  build();
  ctx.strokeStyle = rgba('#FFF1C8', 0.55);
  ctx.lineWidth = lw * 1.4;
  ctx.stroke();
  ctx.restore();
  // cracks and slab facets
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw * 0.7;
  ctx.beginPath();
  for (let i = 0; i < 9; i++) {
    let cx = x + hS(seed, i, 7) * w * 0.32, cy = y - h * (0.15 + 0.7 * hash01(seed, i, 8));
    ctx.moveTo(cx, cy);
    for (let j = 0; j < 3; j++) {
      cx += hS(seed, i * 9 + j, 9) * w * 0.03;
      cy += h * (0.03 + 0.03 * hash01(seed, i * 9 + j, 10));
      ctx.lineTo(cx, cy);
    }
  }
  ctx.stroke();
  // sandy skirt at the foot
  ctx.beginPath();
  ctx.moveTo(x - w * 0.6, y + 5);
  for (let i = 0; i <= 12; i++) {
    const u = i / 12;
    ctx.lineTo(x - w * 0.6 + w * 1.2 * u, y - h * (0.05 + 0.04 * Math.sin(u * 9 + seed)) * Math.sin(Math.PI * u));
  }
  ctx.lineTo(x + w * 0.6, y + 5);
  ctx.closePath();
  ctx.fillStyle = C.sand;
  ctx.fill();
  ctx.lineWidth = lw * 0.8;
  ctx.stroke();
  ctx.restore();                                        // end of the silhouette clip
  if (res) {
    const { x: rx, y: ry, w: rw, h: rh } = res;
    const arch = () => {
      ctx.moveTo(rx, y + 2);
      ctx.lineTo(rx + rw * 0.02, ry + rh * 0.45);
      ctx.bezierCurveTo(rx + rw * 0.06, ry - rh * 0.05, rx + rw * 0.94, ry - rh * 0.05, rx + rw * 0.98, ry + rh * 0.45);
      ctx.lineTo(rx + rw, y + 2);
      ctx.closePath();
    };
    ctx.beginPath();                                    // a darker rock rim around the mouth
    ctx.save();
    ctx.translate(rx + rw / 2, y);
    ctx.scale(1.16, 1.12);
    ctx.translate(-(rx + rw / 2), -y);
    arch();
    ctx.restore();
    ctx.fillStyle = C.deep;
    ctx.fill();
    ctx.lineWidth = lw * 1.2;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.beginPath();
    arch();
    const g = ctx.createLinearGradient(0, ry, 0, y);
    g.addColorStop(0, C.cave);
    g.addColorStop(1, shadeHex(C.deep, 0.45));
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = lw * 1.6;
    ctx.stroke();
    ctx.fillStyle = C.deep;                              // little rock teeth on the lintel
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const u = 0.22 + 0.18 * i + 0.05 * hS(seed, i, 12);
      const tx = rx + rw * u, ty = ry + rh * 0.04 + Math.abs(u - 0.5) * rh * 0.18;
      ctx.moveTo(tx - rw * 0.035, ty);
      ctx.lineTo(tx, ty + rh * (0.08 + 0.06 * hash01(seed, i, 13)));
      ctx.lineTo(tx + rw * 0.035, ty);
      ctx.closePath();
    }
    ctx.fill();
    ctx.lineWidth = lw * 0.8;
    ctx.stroke();
  }
  for (let i = 0; i < 5; i++) {                         // boulders at the foot
    const bx = x + (hash01(seed, i, 14) - 0.5) * w * 1.05;
    if (res && Math.abs(bx - res.cx) < res.w * 0.7) continue;
    rock(ctx, bx, y - h * 0.012, w * (0.018 + 0.02 * hash01(seed, i, 15)), { seed: seed * 17 + i, rot: hash01(seed, i, 16) * 0.6, fill: C.rock, shade: C.deep, lineW: lw * 0.8 });
  }
  ctx.restore();
  return res;
}

/**
 * A saguaro cactus standing on (x, y), h tall: a rounded trunk with `arms` arms, rib lines, spines,
 * outlined and cel shaded. width overrides the trunk width (default 0.2 h; pass less for a skinny one).
 */
export function cactus(ctx, x, y, h, { seed = 5, arms = 2, width = null, fill = '#5E9A3A', shade = '#3C6B26', outline = INK, lineW = null, alpha = 1, spines = true } = {}) {
  if (h <= 2 || alpha <= 0) return;
  const tw = width ?? h * 0.2;
  const lw = lineW ?? clamp(h * 0.012, 1.2, 5);
  const armList = [];
  for (let i = 0; i < arms; i++) {
    const side = i % 2 ? 1 : -1;
    const ay = y - h * (0.32 + 0.25 * hash01(seed, i, 1));
    const out = tw * (0.85 + 0.5 * hash01(seed, i, 2));
    const up = h * (0.18 + 0.16 * hash01(seed, i, 3));
    armList.push({ side, ay, out, up, aw: tw * 0.72 });
  }
  const build = () => {
    ctx.roundRect(x - tw / 2, y - h, tw, h + 2, [tw / 2, tw / 2, 2, 2]);
    for (const { side, ay, out, up, aw } of armList) {
      const ex = x + side * (tw / 2 + out);
      ctx.moveTo(x, ay + aw / 2);
      ctx.lineTo(ex - side * aw * 0.5, ay + aw / 2);
      ctx.quadraticCurveTo(ex + side * aw * 0.5, ay + aw / 2, ex + side * aw * 0.5, ay - aw * 0.3);
      ctx.lineTo(ex + side * aw * 0.5, ay - up);
      ctx.arc(ex, ay - up, aw / 2, side > 0 ? 0 : Math.PI, side > 0 ? Math.PI : 0, side > 0);
      ctx.lineTo(ex - side * aw * 0.5, ay - aw * 0.5);
      ctx.lineTo(x, ay - aw / 2);
      ctx.closePath();
    }
  };
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  build();
  if (outline) { ctx.lineWidth = lw * 2; ctx.strokeStyle = outline; ctx.stroke(); }
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = shade;
  ctx.fill();
  ctx.translate(-tw * 0.28, -tw * 0.1);
  ctx.beginPath();
  build();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = shade;                              // ribs
  ctx.lineWidth = lw * 0.7;
  ctx.beginPath();
  for (const f of [-0.22, 0.1]) {
    ctx.moveTo(x + f * tw, y - h + tw * 0.4);
    ctx.lineTo(x + f * tw, y - 2);
  }
  for (const { side, ay, out, up, aw } of armList) {
    const ex = x + side * (tw / 2 + out);
    ctx.moveTo(ex, ay - up + aw * 0.3);
    ctx.lineTo(ex, ay - aw * 0.2);
  }
  ctx.stroke();
  if (spines) {
    ctx.strokeStyle = '#FFF6D8';
    ctx.lineWidth = Math.max(0.8, lw * 0.45);
    ctx.beginPath();
    for (let i = 0; i < 14; i++) {
      const sx = x + (hash01(seed, i, 7) - 0.5) * tw * 1.05;
      const sy = y - h * (0.08 + 0.85 * hash01(seed, i, 8));
      const a = hash01(seed, i, 9) * TAU;
      const l = tw * 0.08;
      ctx.moveTo(sx - Math.cos(a) * l, sy - Math.sin(a) * l);
      ctx.lineTo(sx + Math.cos(a) * l, sy + Math.sin(a) * l);
    }
    ctx.stroke();
  }
  ctx.restore();
}

// ------------------------------------------------------------------------------------- space

/** Seeded 3D value noise (for the planet's textures, which wrap without seams). */
function vnoise3(seed, x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let u = x - xi, v = y - yi, w = z - zi;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const H = (i, j, k) => hash01(seed + i * 7919, j * 104729 + k * 1299709, 17);
  const a = lerp(lerp(H(xi, yi, zi), H(xi + 1, yi, zi), u), lerp(H(xi, yi + 1, zi), H(xi + 1, yi + 1, zi), u), v);
  const b = lerp(lerp(H(xi, yi, zi + 1), H(xi + 1, yi, zi + 1), u), lerp(H(xi, yi + 1, zi + 1), H(xi + 1, yi + 1, zi + 1), u), v);
  return lerp(a, b, w);
}
function fbm3(seed, x, y, z, oct) {
  let s = 0, a = 0.5, f = 1, n = 0;
  for (let o = 0; o < oct; o++) { s += a * vnoise3(seed + o * 31, x * f, y * f, z * f); n += a; a *= 0.5; f *= 2.03; }
  return s / n;
}

const earthTex = new Map();
/** Equirectangular noise fields (elevation, moisture, cloud) for the planet, cached per seed. */
function earthTextures(seed) {
  let T = earthTex.get(seed);
  if (T) return T;
  const W = 1024, H = 512;
  const F = new Float32Array(W * H * 3);
  for (let j = 0; j < H; j++) {
    const lat = (0.5 - (j + 0.5) / H) * Math.PI;
    const cl = Math.cos(lat), sl = Math.sin(lat);
    for (let i = 0; i < W; i++) {
      const lon = ((i + 0.5) / W) * TAU;
      const X = cl * Math.cos(lon), Y = sl, Z = cl * Math.sin(lon);
      const k = (j * W + i) * 3;
      F[k] = fbm3(seed, X * 1.6 + 5, Y * 1.6 + 5, Z * 1.6 + 5, 5);
      F[k + 1] = fbm3(seed + 99, X * 3 + 1, Y * 3 + 1, Z * 3 + 1, 3);
      const wv = fbm3(seed + 7, X * 2.2, Y * 2.2, Z * 2.2, 2);
      F[k + 2] = fbm3(seed + 13, X * 3.2 + wv * 1.8, Y * 5.5 + wv * 1.4, Z * 3.2 - wv * 1.8, 4) + 0.025 * Math.cos(lat * 6);
    }
  }
  T = { W, H, F };
  earthTex.set(seed, T);
  return T;
}

function fastAtan2(y, x) {
  const ax = Math.abs(x), ay = Math.abs(y);
  const a = Math.min(ax, ay) / (Math.max(ax, ay) + 1e-12), q = a * a;
  let r = ((-0.0464964749 * q + 0.15931422) * q - 0.327622764) * q * a + a;
  if (ay > ax) r = 1.5707963268 - r;
  if (x < 0) r = Math.PI - r;
  return y < 0 ? -r : r;
}
function fastAsin(x) {
  const ax = Math.min(1, Math.abs(x));
  const v = 1.5707963268 - Math.sqrt(1 - ax) * (1.5707288 + ax * (-0.2121144 + ax * (0.074261 + ax * -0.0187293)));
  return x < 0 ? -v : v;
}

const EARTH_PAL = {
  deep: [23, 62, 138], ocean: [47, 125, 225], shallow: [92, 172, 240], beach: [232, 210, 150],
  green: [82, 164, 74], forest: [48, 120, 60], brown: [168, 128, 76], desert: [224, 192, 122], ice: [240, 246, 255],
  cloud: [246, 250, 255], cloudShade: [196, 214, 236],
};

let earthBuf = null, earthBufCtx = null, earthImg = null;
/**
 * The Earth seen from orbit: blue oceans, green-brown land, ice caps, swirling white clouds (drifting
 * with t), a cel terminator, limb darkening and a glowing cyan atmosphere rim (atmosphere 0..1+).
 * rot turns the planet (radians of longitude). tilt (null = auto) aims the visible cap at the mid
 * latitudes when the centre is below the frame (a low-orbit horizon). Rendered per pixel only where
 * the disc is on screen, from cached noise fields; quality (null = auto) is the resolution factor.
 */
export function earth(ctx, cx, cy, r, { rot = 0, t = 0, atmosphere = 1, seed = 7, tilt = null, cloudSpeed = 0.012, glow = '#7FE3FF', quality = null, light = [-0.55, -0.55, 0.63], night = 0.42 } = {}) {
  if (r <= 1) return;
  const T = earthTextures(seed);
  const M = ctx.getTransform();
  const inv = M.inverse();
  const cw = ctx.canvas.width, ch = ctx.canvas.height;
  let vx0 = Infinity, vy0 = Infinity, vx1 = -Infinity, vy1 = -Infinity;
  for (const [px, py] of [[0, 0], [cw, 0], [0, ch], [cw, ch]]) {
    const lx = inv.a * px + inv.c * py + inv.e, ly = inv.b * px + inv.d * py + inv.f;
    vx0 = Math.min(vx0, lx); vy0 = Math.min(vy0, ly); vx1 = Math.max(vx1, lx); vy1 = Math.max(vy1, ly);
  }
  const til = tilt ?? (cy - r * 0.35 > vy1 ? -0.95 : 0.35);
  if (atmosphere > 0) {                                 // outer atmosphere glow (canvas gradient, cheap)
    const g = ctx.createRadialGradient(cx, cy, r * 0.98, cx, cy, r * (1 + 0.07 * atmosphere));
    g.addColorStop(0, rgba(glow, 0.9 * Math.min(1, atmosphere)));
    g.addColorStop(0.35, rgba(glow, 0.35 * Math.min(1, atmosphere)));
    g.addColorStop(1, rgba(glow, 0));
    ctx.save();
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r * (1 + 0.07 * atmosphere), 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  const ax = Math.max(cx - r, vx0), ay = Math.max(cy - r, vy0);
  const bx = Math.min(cx + r, vx1), by = Math.min(cy + r, vy1);
  if (bx <= ax || by <= ay) return;
  const devFull = Math.hypot(M.a, M.b);
  const area = (bx - ax) * (by - ay) * devFull * devFull;
  const dev = devFull * (quality ?? (area > 170000 ? Math.sqrt(170000 / area) : 1));
  const pw = Math.max(1, Math.ceil((bx - ax) * dev)), ph = Math.max(1, Math.ceil((by - ay) * dev));
  if (!earthBuf || earthBuf.width < pw + 2 || earthBuf.height < ph + 2) {
    earthBuf = new ctx.canvas.constructor(Math.max(pw + 2, earthBuf ? earthBuf.width : 0), Math.max(ph + 2, earthBuf ? earthBuf.height : 0));
    earthBufCtx = earthBuf.getContext('2d');
    earthImg = null;
  }
  if (!earthImg || earthImg.width !== earthBuf.width || earthImg.height !== earthBuf.height) earthImg = earthBufCtx.createImageData(earthBuf.width, earthBuf.height);
  const D = earthImg.data, BW = earthBuf.width;
  const { W, H, F } = T;
  const ct = Math.cos(til), st = Math.sin(til);
  const Ll = Math.hypot(light[0], light[1], light[2]) || 1;
  const lx = light[0] / Ll, ly = -light[1] / Ll, lz = light[2] / Ll;
  const [gr, gg, gb] = [1, 3, 5].map((i) => parseInt(glow.slice(i, i + 2), 16));
  const cloudOff = t * cloudSpeed;
  const P = EARTH_PAL;
  const pal = [P.deep, P.ocean, P.shallow, P.beach, P.desert, P.brown, P.forest, P.green, P.ice, P.cloud, P.cloudShade];
  const invPi = 1 / Math.PI, invTau = 1 / TAU, Hm = H - 1.001;
  for (let j = 0; j < ph; j++) {
    const dy = (ay + (j + 0.5) / dev - cy) / r;
    const dy2 = dy * dy;
    let o = j * BW * 4;
    for (let i = 0; i < pw; i++, o += 4) {
      const dx = (ax + (i + 0.5) / dev - cx) / r;
      const d2 = dx * dx + dy2;
      if (d2 >= 1) { D[o + 3] = 0; continue; }
      const z = Math.sqrt(1 - d2);
      const ny = -dy * ct + z * st, nz = dy * st + z * ct;
      const lat = fastAsin(ny), lon = fastAtan2(dx, nz);
      // shared bilinear weights for elevation and moisture
      let yv = (0.5 - lat * invPi) * H - 0.5;
      if (yv < 0) yv = 0; else if (yv > Hm) yv = Hm;
      const y0 = yv | 0, fy = yv - y0, r0 = y0 * W, r1 = (y0 + 1 < H ? y0 + 1 : y0) * W;
      let u = (lon + rot) * invTau; u -= Math.floor(u);
      let xu = u * W - 0.5; if (xu < 0) xu += W;
      let x0 = xu | 0; const fx = xu - x0; if (x0 >= W) x0 -= W;
      const x1 = x0 + 1 < W ? x0 + 1 : 0;
      const ia = (r0 + x0) * 3, ib = (r0 + x1) * 3, ic = (r1 + x0) * 3, id = (r1 + x1) * 3;
      const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
      const e = F[ia] * w00 + F[ib] * w10 + F[ic] * w01 + F[id] * w11;
      const m = F[ia + 1] * w00 + F[ib + 1] * w10 + F[ic + 1] * w01 + F[id + 1] * w11;
      const al = lat < 0 ? -lat : lat;
      let ci;
      if (al > 1.22 + 0.25 * (m - 0.5)) ci = 8;
      else if (e < 0.47) ci = 0;
      else if (e < 0.515) ci = 1;
      else if (e < 0.537) ci = 2;
      else if (e < 0.545) ci = 3;
      else if (al < 0.5 && m > 0.53) ci = 4;
      else if (m > 0.6) ci = 5;
      else if (m < 0.43) ci = 6;
      else ci = 7;
      // clouds drift: their own longitude
      let uc = u + cloudOff; uc -= Math.floor(uc);
      let xc = uc * W - 0.5; if (xc < 0) xc += W;
      let c0 = xc | 0; const fc = xc - c0; if (c0 >= W) c0 -= W;
      const c1 = c0 + 1 < W ? c0 + 1 : 0;
      const cv = (F[(r0 + c0) * 3 + 2] * (1 - fc) + F[(r0 + c1) * 3 + 2] * fc) * (1 - fy) + (F[(r1 + c0) * 3 + 2] * (1 - fc) + F[(r1 + c1) * 3 + 2] * fc) * fy;
      if (cv > 0.6) ci = 9; else if (cv > 0.582) ci = 10;
      const c = pal[ci];
      const lam = dx * lx - dy * ly + z * lz;
      let k = lam > 0.05 ? 1 : lam > -0.1 ? 0.72 : night;
      k *= 0.82 + 0.18 * z;
      let R = c[0] * k, G = c[1] * k, B = c[2] * (k * 0.88 + 0.12);
      const zz = 1 - z, rim = zz * zz * zz * (atmosphere < 1.2 ? atmosphere : 1.2) * 0.75;
      R += (gr - R) * rim; G += (gg - G) * rim; B += (gb - B) * rim;
      D[o] = R; D[o + 1] = G; D[o + 2] = B;
      D[o + 3] = d2 > 0.996 ? 255 * (1 - d2) / 0.004 : 255;
    }
    D[j * BW * 4 + pw * 4 + 3] = 0;                     // a transparent guard column
  }
  for (let i = 0; i <= pw; i++) D[(ph * BW + i) * 4 + 3] = 0;   // and row
  earthBufCtx.putImageData(earthImg, 0, 0, 0, 0, pw + 1, ph + 1);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'medium';
  ctx.drawImage(earthBuf, 0, 0, pw, ph, ax, ay, pw / dev, ph / dev);
  if (atmosphere > 0) {                                 // a crisp bright rim line on the limb
    ctx.strokeStyle = rgba('#E8FBFF', 0.7 * Math.min(1, atmosphere));
    ctx.lineWidth = Math.max(1, r * 0.004);
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.998, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * A starfield in (0, 0, w, h): n seeded stars, mostly tiny dots, a few big ones drawn as twinkles;
 * twinkle (0..1) makes them shimmer with t.
 */
export function starfield(ctx, { seed = 5, n = 320, w = 1080, h = 1920, t = 0, twinkle: tw = 1, color = '#FFFFFF', alpha = 1, x = 0, y = 0 } = {}) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = color;
  const buckets = [[], [], []];
  const bigs = [];
  for (let i = 0; i < n; i++) {
    const px = x + hash01(seed, i, 1) * w, py = y + hash01(seed, i, 2) * h;
    const m = hash01(seed, i, 3);
    if (m > 0.965) { bigs.push([px, py, i]); continue; }
    const b = m > 0.8 ? 2 : m > 0.45 ? 1 : 0;
    buckets[b].push([px, py, i]);
  }
  const sizes = [0.9, 1.4, 2.2];
  buckets.forEach((list, b) => {
    for (const ph of [0, 1]) {                          // two shimmer phases per size bucket
      const s = 0.55 + 0.45 * Math.sin(t * (2.2 + b) + ph * Math.PI + seed);
      ctx.globalAlpha = alpha * (1 - tw * 0.5 + tw * 0.5 * s) * (0.55 + 0.15 * b);
      ctx.beginPath();
      for (const [px, py, i] of list) {
        if ((i & 1) !== ph) continue;
        ctx.moveTo(px + sizes[b], py);
        ctx.arc(px, py, sizes[b], 0, TAU);
      }
      ctx.fill();
    }
  });
  ctx.globalAlpha = alpha;
  for (const [px, py, i] of bigs) {
    const s = 0.65 + 0.35 * Math.sin(t * (1.3 + 2 * hash01(seed, i, 4)) + i);
    twinkle(ctx, px, py, (7 + 9 * hash01(seed, i, 5)) * (1 - tw * 0.35 + tw * 0.35 * s), { color, glow: '#BFD8FF', alpha: 0.9 });
  }
  ctx.restore();
}

/**
 * A cartoon satellite at (x, y), s = scale (1 is ~260 px across): a gold-foil body, two blue solar
 * panels on struts, a dish and an antenna. rot turns it.
 */
export function satellite(ctx, x, y, s, { rot = 0, alpha = 1, lineW = null } = {}) {
  if (s <= 0 || alpha <= 0) return;
  const lw = lineW ?? clamp(4 * s, 1, 5) / s;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(s, s);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const ink = (fill) => { ctx.lineWidth = lw * 2; ctx.strokeStyle = INK; ctx.stroke(); ctx.fillStyle = fill; ctx.fill(); };
  // struts
  ctx.beginPath(); ctx.rect(-112, -4, 224, 8); ink('#C9D2E0');
  for (const side of [-1, 1]) {                         // solar panels
    ctx.beginPath(); ctx.rect(side > 0 ? 42 : -132, -30, 90, 60); ink('#2F5FC4');
    ctx.save(); ctx.clip();
    ctx.fillStyle = '#1D3F8E'; ctx.fillRect(side > 0 ? 42 : -132, 8, 90, 30);
    ctx.strokeStyle = '#8FB6FF'; ctx.lineWidth = lw * 0.6;
    ctx.beginPath();
    for (let k = 1; k < 4; k++) { const gx = (side > 0 ? 42 : -132) + k * 22.5; ctx.moveTo(gx, -30); ctx.lineTo(gx, 30); }
    ctx.moveTo(side > 0 ? 42 : -132, 0); ctx.lineTo(side > 0 ? 132 : -42, 0);
    ctx.stroke();
    ctx.restore();
    ctx.beginPath(); ctx.rect(side > 0 ? 42 : -132, -30, 90, 60); ctx.lineWidth = lw * 2; ctx.strokeStyle = INK; ctx.stroke();
  }
  // body: gold foil
  ctx.beginPath(); ctx.roundRect(-34, -38, 68, 76, 8); ink('#F2B21B');
  ctx.save(); ctx.clip();
  ctx.fillStyle = '#C98A10'; ctx.fillRect(8, -40, 30, 80);
  ctx.strokeStyle = '#FFE38A'; ctx.lineWidth = lw * 0.7;
  ctx.beginPath(); ctx.moveTo(-26, -26); ctx.lineTo(-8, -12); ctx.lineTo(-20, 6); ctx.lineTo(-4, 26); ctx.stroke();
  ctx.restore();
  ctx.beginPath(); ctx.roundRect(-34, -38, 68, 76, 8); ctx.lineWidth = lw * 2; ctx.strokeStyle = INK; ctx.stroke();
  // dish and antenna
  ctx.beginPath(); ctx.moveTo(0, -38); ctx.lineTo(0, -58); ctx.lineWidth = lw * 2.5; ctx.strokeStyle = INK; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, -66, 30, 12, 0, Math.PI, TAU); ctx.closePath(); ink('#E8EDF5');
  ctx.beginPath(); ctx.moveTo(0, -70); ctx.lineTo(0, -92); ctx.lineWidth = lw * 1.4; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -94, 5, 0, TAU); ink('#E3262B');
  ctx.restore();
}

// ------------------------------------------------------------------------------- celebration

/**
 * Falling confetti in (0, 0, w, h): flipping paper chips and a few curly streamers that flutter down at
 * ~fall px/s (closed form in t, wraps).
 */
export function confetti(ctx, { seed = 9, t = 0, n = 120, w = 1080, h = 1920, colors = ['#FFC928', '#E3262B', '#1F5BD8', '#FFFFFF', '#4FB3FF', '#FF7AC8'], fall = 380, size = 18, streamers = 0.15, alpha = 1 } = {}) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  const span = h + 200;
  for (let i = 0; i < n; i++) {
    const v = fall * (0.65 + 0.7 * hash01(seed, i, 1));
    const yy = fract(hash01(seed, i, 2) + (t * v) / span) * span - 100;
    const xx = hash01(seed, i, 3) * w + Math.sin(t * (1.3 + hash01(seed, i, 4) * 1.8) + i) * 30;
    const c = colors[i % colors.length];
    const isStreamer = hash01(seed, i, 5) < streamers;
    if (isStreamer) {
      ctx.strokeStyle = c;
      ctx.lineWidth = size * 0.32;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let k = 0; k <= 10; k++) {
        const u = k / 10;
        const px = xx + Math.sin(u * 7 + t * 5 + i) * size * 0.9, py = yy - u * size * 5;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
      continue;
    }
    const flip = Math.cos(t * (4 + 5 * hash01(seed, i, 6)) + i * 1.7);
    const rot = t * (1.5 + 3 * hash01(seed, i, 7)) * (hash01(seed, i, 8) > 0.5 ? 1 : -1) + i;
    const s = size * (0.6 + 0.6 * hash01(seed, i, 9));
    ctx.save();
    ctx.translate(xx, yy);
    ctx.rotate(rot);
    ctx.scale(Math.max(0.08, Math.abs(flip)), 1);
    ctx.fillStyle = flip < 0 ? shadeHex(c, 0.72) : c;
    if (i % 5 === 0) { ctx.beginPath(); ctx.arc(0, 0, s * 0.4, 0, TAU); ctx.fill(); }
    else ctx.fillRect(-s / 2, -s * 0.28, s, s * 0.56);
    ctx.restore();
  }
  ctx.restore();
}

// -------------------------------------------------------------------------------- speed & power

/**
 * A sonic-boom condensation cone: a white bell of vapour whose tip is at (x, y) and which opens
 * backwards from the direction of travel `angle` (0 = travelling right), len px long: a translucent
 * body brightening towards its wide mouth, a bright flickering rim, shock rings along it and streaks.
 */
export function vaporCone(ctx, x, y, len, { angle = 0, alpha = 1, t = 0, width = null, seed = 3, color = '#FFFFFF', shade = '#BFE6FF', outline = null } = {}) {
  if (alpha <= 0 || len <= 1) return;
  const hw = width ?? len * 0.7;
  const rx = hw * 0.3;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  ctx.rotate(angle);
  const wob = (k) => 1 + 0.05 * Math.sin(t * 37 + k * 2.1 + seed);
  const body = () => {
    ctx.moveTo(len * 0.04, 0);
    ctx.bezierCurveTo(-len * 0.25, -hw * 0.2, -len * 0.62, -hw * 0.8, -len, -hw * wob(1));
    ctx.ellipse(-len, 0, rx, hw * wob(1), 0, -Math.PI / 2, Math.PI / 2, true);
    ctx.bezierCurveTo(-len * 0.62, hw * 0.8, -len * 0.25, hw * 0.2, len * 0.04, 0);
    ctx.closePath();
  };
  const g = ctx.createLinearGradient(len * 0.04, 0, -len, 0);
  g.addColorStop(0, rgba(color, 0.05));
  g.addColorStop(0.5, rgba(color, 0.45));
  g.addColorStop(1, rgba(color, 0.92));
  ctx.beginPath();
  body();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = rgba(shade, 0.55);                    // a soft shade along the lower side
  ctx.beginPath();
  ctx.ellipse(-len * 0.6, hw * 0.55, len * 0.6, hw * 0.3, 0, 0, TAU);
  ctx.fill();
  ctx.lineCap = 'round';
  for (const [u, a] of [[0.42, 0.7], [0.7, 0.85]]) {   // shock rings
    const hx = -len * u, hh = hw * (0.25 + 0.75 * u ** 1.2) * wob(u * 9);
    ctx.beginPath();
    ctx.ellipse(hx, 0, rx * u, hh, 0, 0, TAU);
    ctx.lineWidth = Math.max(1.5, len * 0.018);
    ctx.strokeStyle = rgba(color, a);
    ctx.stroke();
  }
  ctx.strokeStyle = rgba(color, 0.8);                   // streaks flowing back along the cone
  for (let i = 0; i < 12; i++) {
    const v = hS(seed, i, 1) * 0.85;
    const u0 = fract(hash01(seed, i, 2) - t * 2.5);
    ctx.lineWidth = Math.max(1, len * 0.01 * (0.5 + hash01(seed, i, 3)));
    ctx.beginPath();
    const xa = -len * u0, xb = xa - len * 0.22;
    ctx.moveTo(xa, v * hw * Math.min(1, u0 + 0.12));
    ctx.lineTo(xb, v * hw * Math.min(1, u0 + 0.34));
    ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath();                                      // the bright, ragged rim of the mouth
  for (let i = 0; i <= 36; i++) {
    const a = (i / 36) * TAU;
    const rr = 1 + 0.06 * Math.sin(a * 7 + t * 30 + seed) + 0.04 * hS(seed, i, (t * 20) | 0);
    const px = -len + Math.cos(a) * rx * rr, py = Math.sin(a) * hw * rr;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(3, len * 0.05);
  ctx.strokeStyle = rgba(color, 0.95);
  ctx.stroke();
  ctx.lineWidth = Math.max(1, len * 0.014);
  ctx.strokeStyle = rgba(shade, 0.95);
  ctx.stroke();
  if (outline) {
    ctx.beginPath(); body();
    ctx.lineWidth = Math.max(1, len * 0.008); ctx.strokeStyle = outline; ctx.stroke();
  }
  ctx.restore();
}

/**
 * Power-up aura flames rising around a figure: tongues of flame around the ellipse (cx, cy, w/2, h/2),
 * flickering upwards with t, in three nested layers colors = [outer, inner, core], plus a glow, rising
 * sparks and (with a blue inner colour) little electric zigzags. intensity scales them. blend 'normal'
 * gives solid comic flames on any background; 'lighter' adds light (best on dark backgrounds). Draw it
 * behind the figure (and again, faint, in front if you like).
 */
export function auraFlames(ctx, cx, cy, w, h, { t = 0, seed = 1, colors = ['#FFC928', '#6FD3FF', '#FFFFFF'], intensity = 1, alpha = 1, n = 22, blend = 'normal' } = {}) {
  if (alpha <= 0 || intensity <= 0) return;
  const k = Math.max(0, intensity);
  ctx.save();
  ctx.globalAlpha *= alpha;
  const gl = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.65);
  gl.addColorStop(0, rgba(colors[0], 0.35 * Math.min(1, k)));
  gl.addColorStop(1, rgba(colors[0], 0));
  ctx.fillStyle = gl;
  ctx.beginPath();
  ctx.ellipse(cx, cy, w * 0.7, h * 0.66, 0, 0, TAU);
  ctx.fill();
  if (blend === 'lighter') ctx.globalCompositeOperation = 'lighter';
  const layer = (col, scale, a, off, lk) => {
    ctx.fillStyle = rgba(col, a);
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const th = ((i + 0.5 * hS(seed, i, off)) / n) * TAU;
      const sx = cx + Math.cos(th) * w * 0.5 * scale, sy = cy + Math.sin(th) * h * 0.5 * scale;
      const f1 = 0.5 + 0.5 * Math.sin(t * (7 + 5 * hash01(seed, i, off + 1)) + i * 2.3);
      const f2 = 0.5 + 0.5 * Math.sin(t * (11 + 4 * hash01(seed, i, off + 2)) + i);
      const up = Math.sin(th) < 0 ? 1.25 : 0.65;
      const L = h * (0.15 + 0.2 * f1) * k * up * lk;
      const bw = w * (0.1 + 0.05 * f2) * Math.min(1.4, k);
      const sway = Math.sin(t * 6 + i * 1.3) * bw * 0.7;
      const nx = Math.cos(th) * 0.35, ny = -1;
      const tx = sx + nx * L + sway, ty = sy + ny * L;
      ctx.moveTo(sx - bw, sy + bw * 0.3);
      ctx.bezierCurveTo(sx - bw * 0.9, sy - L * 0.3, tx - sway - bw * 0.2, ty + L * 0.45, tx, ty);
      ctx.bezierCurveTo(tx + bw * 0.25, ty + L * 0.5, sx + bw * 0.9, sy - L * 0.25, sx + bw, sy + bw * 0.3);
      ctx.closePath();
    }
    ctx.fill();
  };
  layer(colors[0], 1.0, blend === 'lighter' ? 0.55 : 0.9, 10, 1);
  layer(shadeHex(colors[0], 1.45), 0.9, blend === 'lighter' ? 0.4 : 0.85, 20, 0.75);
  layer(colors[2], 0.8, blend === 'lighter' ? 0.35 : 0.8, 30, 0.5);
  ctx.globalCompositeOperation = 'source-over';
  if (colors[1]) {                                      // electric zigzags
    ctx.strokeStyle = colors[1];
    ctx.lineWidth = Math.max(1.5, w * 0.012);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const fr = Math.floor(t * 12);
    for (let i = 0; i < 5; i++) {
      if (hash01(seed, i, fr) < 0.45) continue;
      const th = hash01(seed + fr, i, 51) * TAU;
      let px = cx + Math.cos(th) * w * 0.55, py = cy + Math.sin(th) * h * 0.5;
      ctx.beginPath();
      ctx.moveTo(px, py);
      for (let j = 0; j < 4; j++) {
        px += hS(seed + fr, i * 7 + j, 52) * w * 0.08;
        py -= h * 0.04 + hash01(seed + fr, i * 7 + j, 53) * h * 0.04;
        ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  }
  ctx.fillStyle = rgba(colors[2], 0.95);                // rising sparks
  for (let i = 0; i < 18; i++) {
    const u = fract(hash01(seed, i, 40) + t * (0.6 + 0.6 * hash01(seed, i, 41)));
    const px = cx + hS(seed, i, 42) * w * 0.6 + Math.sin(t * 5 + i) * 8;
    const py = cy + h * 0.45 - u * h * 1.1 * k;
    const r = (2 + 4 * hash01(seed, i, 43)) * (1 - u);
    ctx.beginPath();
    ctx.arc(px, py, r, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Radial cracks in the ground from (x, y): n jagged cracks out to ~r (in a flattened ground plane,
 * squash = vertical scale), each with forks; grow (0..1) extends them. A dark gash with a light lip.
 */
export function groundCracks(ctx, x, y, r, { seed = 1, n = 7, grow = 1, color = INK, lip = 'rgba(255,240,210,0.6)', width = null, squash = 0.32, alpha = 1 } = {}) {
  if (grow <= 0 || alpha <= 0) return;
  const g = clamp(grow);
  const wd = width ?? clamp(r * 0.055, 2, 14);
  const cracks = [];
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.6 * hS(seed, i, 1)) / n) * TAU;
    const L = r * (0.55 + 0.45 * hash01(seed, i, 2)) * g;
    const pts = [[0, 0]];
    let cxp = 0, cyp = 0;
    const segs = 6;
    for (let k = 1; k <= segs; k++) {
      const aa = a + hS(seed, i * 31 + k, 3) * 0.35;
      cxp += Math.cos(aa) * L / segs; cyp += Math.sin(aa) * L / segs;
      pts.push([cxp, cyp]);
    }
    cracks.push([pts, wd]);
    const bi = 2 + Math.floor(hash01(seed, i, 4) * 3);
    if (bi < pts.length) {                             // one fork
      const fa = a + (hash01(seed, i, 5) > 0.5 ? 1 : -1) * (0.5 + 0.4 * hash01(seed, i, 6));
      const fl = L * 0.35;
      const [fx, fy] = pts[bi];
      cracks.push([[[fx, fy], [fx + Math.cos(fa) * fl * 0.5, fy + Math.sin(fa) * fl * 0.5 + hS(seed, i, 7) * 4], [fx + Math.cos(fa) * fl, fy + Math.sin(fa) * fl]], wd * 0.6]);
    }
  }
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  ctx.scale(1, squash);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const pass of [0, 1]) {
    for (const [pts, w0] of cracks) {
      for (let k = 0; k < pts.length - 1; k++) {
        const u = k / (pts.length - 1);
        ctx.lineWidth = Math.max(0.6, w0 * (1 - 0.8 * u)) * (pass ? 1 : 1.6) / Math.max(0.3, squash) * (pass ? 0.6 : 0.5);
        ctx.strokeStyle = pass ? color : lip;
        ctx.beginPath();
        const oy = pass ? 0 : wd * 0.9 / Math.max(0.3, squash);
        ctx.moveTo(pts[k][0], pts[k][1] + oy);
        ctx.lineTo(pts[k + 1][0], pts[k + 1][1] + oy);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

// --------------------------------------------------------------------------------- props

/**
 * A big shiny gold trophy cup standing on (x, y) (the bottom of its base), h tall: a dark plinth with
 * a blank gold plaque, a stem with a knot, a wide cup with a rolled lip and two loop handles. shine
 * (0..1) sweeps a glint across it. Returns {plaque: {x, y, w, h}, cup: {x, y, w, h}, top: [x, y]}
 * (canvas coords) so the scene can letter the plaque.
 */
export function trophy(ctx, x, y, h, { shine = 0, lineW = null, alpha = 1, gold = '#FFC928', goldDeep = '#E08A00', goldHi = '#FFF3A0', base = '#3A2416' } = {}) {
  const lw = lineW ?? clamp(h * 0.014, 1.2, 5);
  const S = h / 100;
  const P = (px, py) => [x + px * S, y + py * S];
  const plinth = { x: x - 30 * S, y: y - 20 * S, w: 60 * S, h: 20 * S };
  const plaque = { x: x - 21 * S, y: y - 16.5 * S, w: 42 * S, h: 11 * S };
  const cup = { x: x - 32 * S, y: y - 100 * S, w: 64 * S, h: 48 * S };
  if (alpha <= 0) return { plaque, cup, top: P(0, -100) };
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const ink = (fill, shadeCol, build, d = 6 * S) => {
    ctx.beginPath();
    build();
    ctx.lineWidth = lw * 2;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.fillStyle = fill;
    ctx.fill();
    if (shadeCol) celShade(ctx, build, fill, shadeCol, d, [-1, 0]);
  };
  // plinth (two tiers)
  ink(base, shadeHex(base, 0.6), () => ctx.roundRect(...P(-30, -20), 60 * S, 20 * S, 2 * S));
  ink(base, shadeHex(base, 0.6), () => ctx.roundRect(...P(-24, -27), 48 * S, 8 * S, 2 * S));
  ink(gold, goldDeep, () => ctx.roundRect(plaque.x, plaque.y, plaque.w, plaque.h, 1.5 * S), 3 * S);
  // stem and knot
  ink(gold, goldDeep, () => {
    ctx.moveTo(...P(-14, -27)); ctx.lineTo(...P(14, -27)); ctx.lineTo(...P(6, -36));
    ctx.lineTo(...P(5, -44)); ctx.lineTo(...P(-5, -44)); ctx.lineTo(...P(-6, -36)); ctx.closePath();
  }, 4 * S);
  ink(gold, goldDeep, () => ctx.ellipse(...P(0, -45), 9 * S, 4.5 * S, 0, 0, TAU), 3 * S);
  // handles (behind the bowl's outline, drawn first)
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(...P(side * 26, -88));
    ctx.bezierCurveTo(...P(side * 52, -92), ...P(side * 52, -62), ...P(side * 18, -58));
    ctx.lineWidth = 7 * S + lw * 2;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.lineWidth = 7 * S;
    ctx.strokeStyle = side < 0 ? gold : goldDeep;
    ctx.stroke();
  }
  // bowl
  const bowl = () => {
    ctx.moveTo(...P(-32, -96));
    ctx.bezierCurveTo(...P(-32, -66), ...P(-18, -52), ...P(0, -50));
    ctx.bezierCurveTo(...P(18, -52), ...P(32, -66), ...P(32, -96));
    ctx.closePath();
  };
  ink(gold, goldDeep, bowl, 9 * S);
  ctx.save();                                           // highlight streak and moving glint
  ctx.beginPath(); bowl(); ctx.clip();
  ctx.strokeStyle = goldHi;
  ctx.lineWidth = 4 * S;
  ctx.beginPath();
  ctx.moveTo(...P(-22, -90)); ctx.bezierCurveTo(...P(-22, -72), ...P(-14, -62), ...P(-6, -58));
  ctx.stroke();
  if (shine > 0 && shine < 1) {
    const sx = lerp(-60, 60, shine);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.moveTo(...P(sx - 6, -100)); ctx.lineTo(...P(sx + 6, -100)); ctx.lineTo(...P(sx - 10, -50)); ctx.lineTo(...P(sx - 22, -50));
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // rolled lip
  ink(gold, goldDeep, () => ctx.ellipse(...P(0, -96), 33 * S, 5.5 * S, 0, 0, TAU), 3 * S);
  ctx.beginPath();
  ctx.ellipse(...P(0, -96.5), 27 * S, 3 * S, 0, 0, TAU);
  ctx.fillStyle = goldDeep;
  ctx.fill();
  ctx.lineWidth = lw * 0.6;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.restore();
  if (shine > 0) {
    const tw = Math.sin(Math.PI * clamp(shine)) ** 2;
    twinkle(ctx, ...P(22, -92), 16 * S * tw, { rot: shine, alpha });
  }
  return { plaque, cup, top: P(0, -100) };
}

/**
 * An old-west WANTED poster centred on (x, y), w x h, turned by rot: aged parchment with torn edges,
 * stains, creases, a double border and two nails at the top. Nothing is lettered: it returns the
 * blank areas for the scene, in canvas coords of the unrotated poster: {cx, cy, rot, w, h,
 * title, portrait, footer} (rects {x, y, w, h}). To draw inside it, apply the same turn:
 * ctx.translate(cx, cy); ctx.rotate(rot); ctx.translate(-cx, -cy).
 */
export function wantedPoster(ctx, x, y, w, h, { seed = 1, rot = 0, paper = '#EFD9A7', paperDeep = '#C9A46A', ink = '#3A2414', alpha = 1, nails = true, lineW = null } = {}) {
  const lw = lineW ?? clamp(w * 0.006, 1.5, 5);
  const x0 = x - w / 2, y0 = y - h / 2;
  const title = { x: x0 + w * 0.1, y: y0 + h * 0.055, w: w * 0.8, h: h * 0.17 };
  const portrait = { x: x0 + w * 0.13, y: y0 + h * 0.25, w: w * 0.74, h: h * 0.5 };
  const footer = { x: x0 + w * 0.1, y: y0 + h * 0.79, w: w * 0.8, h: h * 0.15 };
  const out = { cx: x, cy: y, rot, w, h, title, portrait, footer };
  if (alpha <= 0) return out;
  // torn outline: small jagged steps along each edge, plus a couple of bigger bites
  const pts = [];
  const edge = (ax, ay, bx, by, n, k) => {
    for (let i = 0; i < n; i++) {
      const u = i / n;
      const nx = -(by - ay), ny = bx - ax, L = Math.hypot(nx, ny) || 1;
      let o = hS(seed, k * 100 + i, 1) * Math.min(w, h) * 0.008;
      if (hash01(seed, k * 100 + i, 2) > 0.93) o -= Math.min(w, h) * 0.03;
      pts.push([lerp(ax, bx, u) + (nx / L) * o, lerp(ay, by, u) + (ny / L) * o, 1]);
    }
  };
  edge(x0, y0, x0 + w, y0, 28, 0);
  edge(x0 + w, y0, x0 + w, y0 + h, 36, 1);
  edge(x0 + w, y0 + h, x0, y0 + h, 28, 2);
  edge(x0, y0 + h, x0, y0, 36, 3);
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.translate(-x, -y);
  ctx.save();                                           // drop shadow on the wall
  ctx.translate(w * 0.015, h * 0.012);
  ctx.beginPath(); poly(ctx, pts);
  ctx.fillStyle = 'rgba(30,15,5,0.35)';
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  poly(ctx, pts);
  ctx.lineJoin = 'round';
  ctx.lineWidth = lw * 1.6;
  ctx.strokeStyle = shadeHex(ink, 0.8);
  ctx.stroke();
  const g = ctx.createRadialGradient(x, y, Math.min(w, h) * 0.2, x, y, Math.hypot(w, h) * 0.55);
  g.addColorStop(0, paper);
  g.addColorStop(1, paperDeep);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  for (let i = 0; i < 7; i++) {                         // stains
    const sx = x0 + hash01(seed, i, 3) * w, sy = y0 + hash01(seed, i, 4) * h;
    const sr = Math.min(w, h) * (0.05 + 0.1 * hash01(seed, i, 5));
    ctx.fillStyle = rgba(paperDeep.length === 7 ? paperDeep : '#C9A46A', 0.25 + 0.2 * hash01(seed, i, 6));
    ctx.beginPath();
    ctx.ellipse(sx, sy, sr, sr * (0.6 + 0.4 * hash01(seed, i, 7)), hash01(seed, i, 8) * 3, 0, TAU);
    ctx.fill();
  }
  ctx.strokeStyle = rgba('#8C6A3C', 0.35);              // creases
  ctx.lineWidth = lw * 0.7;
  ctx.beginPath();
  ctx.moveTo(x0, y0 + h * (0.45 + 0.1 * hash01(seed, 9, 1))); ctx.lineTo(x0 + w, y0 + h * (0.5 + 0.08 * hS(seed, 9, 2)));
  ctx.moveTo(x0 + w * (0.48 + 0.06 * hS(seed, 9, 3)), y0); ctx.lineTo(x0 + w * (0.52 + 0.06 * hS(seed, 9, 4)), y0 + h);
  ctx.stroke();
  ctx.restore();
  // double border and decorative rules (no text)
  ctx.strokeStyle = ink;
  ctx.lineWidth = lw * 1.1;
  ctx.strokeRect(x0 + w * 0.045, y0 + h * 0.03, w * 0.91, h * 0.94);
  ctx.lineWidth = lw * 0.6;
  ctx.strokeRect(x0 + w * 0.06, y0 + h * 0.04, w * 0.88, h * 0.92);
  ctx.lineWidth = lw * 0.8;
  ctx.beginPath();
  ctx.moveTo(x0 + w * 0.12, title.y + title.h + h * 0.012); ctx.lineTo(x0 + w * 0.88, title.y + title.h + h * 0.012);
  ctx.moveTo(x0 + w * 0.12, footer.y - h * 0.012); ctx.lineTo(x0 + w * 0.88, footer.y - h * 0.012);
  ctx.stroke();
  for (const sx of [x0 + w * 0.09, x0 + w * 0.91]) {   // little diamond ornaments
    ctx.beginPath();
    ctx.moveTo(sx, title.y + title.h * 0.5 - h * 0.012); ctx.lineTo(sx + w * 0.012, title.y + title.h * 0.5);
    ctx.lineTo(sx, title.y + title.h * 0.5 + h * 0.012); ctx.lineTo(sx - w * 0.012, title.y + title.h * 0.5);
    ctx.closePath();
    ctx.fillStyle = ink;
    ctx.fill();
  }
  // portrait frame
  ctx.fillStyle = rgba('#FFF4D8', 0.35);
  ctx.fillRect(portrait.x, portrait.y, portrait.w, portrait.h);
  ctx.lineWidth = lw * 1.2;
  ctx.strokeRect(portrait.x, portrait.y, portrait.w, portrait.h);
  ctx.lineWidth = lw * 0.5;
  ctx.strokeRect(portrait.x - w * 0.012, portrait.y - w * 0.012, portrait.w + w * 0.024, portrait.h + w * 0.024);
  if (nails) {
    for (const nx of [x0 + w * 0.12, x0 + w * 0.88]) {
      const ny = y0 + h * 0.03, nr = Math.max(3, w * 0.018);
      ctx.beginPath();
      ctx.arc(nx + nr * 0.3, ny + nr * 0.4, nr, 0, TAU);
      ctx.fillStyle = 'rgba(30,15,5,0.4)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(nx, ny, nr, 0, TAU);
      ctx.fillStyle = '#9AA3AE';
      ctx.fill();
      ctx.lineWidth = lw * 0.8;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(nx - nr * 0.3, ny - nr * 0.3, nr * 0.35, 0, TAU);
      ctx.fillStyle = '#E6EBF2';
      ctx.fill();
    }
  }
  ctx.restore();
  return out;
}

/**
 * A boxing-ring corner post standing on (x, y) (its foot on the ring floor), h tall: a steel pole with
 * a thick padded cover in `color`, turnbuckles, and three ropes running off towards `side` (1 = to
 * the right, -1 = left), rising slightly into the distance.
 */
export function cornerPost(ctx, x, y, h, { color = '#1F5BD8', side = 1, ropes = ['#E3262B', '#FFFFFF', '#1F5BD8'], ropeLen = null, ropeRise = 0.16, lineW = null, alpha = 1 } = {}) {
  if (alpha <= 0 || h <= 2) return;
  const lw = lineW ?? clamp(h * 0.008, 1.5, 5);
  const pw = h * 0.085;
  const L = ropeLen ?? h * 2.2;
  const shadeC = shadeHex(color, 0.62);
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // ropes first (they run behind the pad)
  const heights = [0.3, 0.55, 0.8];
  heights.forEach((hh, i) => {
    const ax = x, ay = y - h * hh;
    const bx = x + side * L, by = ay - L * ropeRise * (0.6 + 0.4 * hh) + h * 0.03;
    const rw = h * 0.035 * (1 - 0.1 * i);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + h * 0.025, bx, by);
    ctx.lineWidth = rw + lw * 2;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.lineWidth = rw;
    ctx.strokeStyle = ropes[i % ropes.length];
    ctx.stroke();
    ctx.lineWidth = rw * 0.3;
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.moveTo(ax, ay - rw * 0.25);
    ctx.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + h * 0.025 - rw * 0.25, bx, by - rw * 0.25);
    ctx.stroke();
  });
  // steel pole
  ctx.beginPath();
  ctx.roundRect(x - pw * 0.32, y - h, pw * 0.64, h, pw * 0.2);
  ctx.lineWidth = lw * 2; ctx.strokeStyle = INK; ctx.stroke();
  ctx.fillStyle = '#B8C2CF'; ctx.fill();
  ctx.fillStyle = '#7D8796'; ctx.fillRect(x + pw * 0.05, y - h, pw * 0.27, h);
  // turnbuckles
  heights.forEach((hh) => {
    ctx.beginPath();
    ctx.roundRect(x - pw * 0.15 + side * pw * 0.4, y - h * hh - pw * 0.18, pw * 0.75, pw * 0.36, pw * 0.1);
    ctx.lineWidth = lw * 1.4; ctx.strokeStyle = INK; ctx.stroke();
    ctx.fillStyle = '#DCE2EA'; ctx.fill();
  });
  // the padded cover
  const pad = () => ctx.roundRect(x - pw * 0.72, y - h * 0.92, pw * 1.44, h * 0.72, pw * 0.5);
  ctx.beginPath();
  pad();
  ctx.lineWidth = lw * 2; ctx.strokeStyle = INK; ctx.stroke();
  ctx.fillStyle = color; ctx.fill();
  celShade(ctx, pad, color, shadeC, pw * 0.5, [-1, 0]);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = pw * 0.14;
  ctx.beginPath();
  ctx.moveTo(x - pw * 0.42, y - h * 0.86);
  ctx.lineTo(x - pw * 0.42, y - h * 0.26);
  ctx.stroke();
  ctx.strokeStyle = shadeC;                             // stitched seams
  ctx.lineWidth = lw * 0.8;
  ctx.beginPath();
  for (const f of [0.68, 0.45]) { ctx.moveTo(x - pw * 0.7, y - h * f); ctx.lineTo(x + pw * 0.7, y - h * f); }
  ctx.stroke();
  ctx.restore();
}

// ------------------------------------------------------------------------------- little things

/**
 * A cartoon sweat drop at (x, y) of size s (its height): a teardrop whose point aims along rot
 * (0 = point up), pale blue with a white glint and an ink outline.
 */
export function sweatDrop(ctx, x, y, s, { rot = 0, fill = '#A9E2FF', hi = '#FFFFFF', outline = INK, lineW = null, alpha = 1 } = {}) {
  if (s <= 0.5 || alpha <= 0) return;
  const lw = lineW ?? clamp(s * 0.09, 0.8, 4);
  const r = s * 0.36;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.62);
  ctx.bezierCurveTo(r * 0.35, -s * 0.3, r * 1.05, -r * 0.2, r, r * 0.15);
  ctx.arc(0, r * 0.15, r, 0, Math.PI);
  ctx.bezierCurveTo(-r * 1.05, -r * 0.2, -r * 0.35, -s * 0.3, 0, -s * 0.62);
  ctx.closePath();
  if (outline) { ctx.lineWidth = lw * 2; ctx.strokeStyle = outline; ctx.lineJoin = 'round'; ctx.stroke(); }
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.fillStyle = hi;
  ctx.beginPath();
  ctx.ellipse(-r * 0.38, r * 0.05, r * 0.2, r * 0.32, 0.3, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** A fat cartoon star (dizzy stars, pickups): `points` rounded points, outlined, with a shade side. */
export function cartoonStar(ctx, x, y, r, { rot = 0, fill = '#FFD23F', shade = '#F29A16', outline = INK, lineW = null, points = 5, alpha = 1 } = {}) {
  if (r <= 0.5 || alpha <= 0) return;
  const lw = lineW ?? clamp(r * 0.12, 0.8, 4);
  const build = () => {
    const n = points * 2;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = rot - Math.PI / 2 + (i / n) * TAU;
      const rr = i % 2 ? r * 0.5 : r;
      pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]);
    }
    poly(ctx, pts);
  };
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  build();
  if (outline) { ctx.lineWidth = lw * 2; ctx.strokeStyle = outline; ctx.stroke(); }
  ctx.fillStyle = fill;
  ctx.fill();
  if (shade) celShade(ctx, build, fill, shade, r * 0.3);
  ctx.restore();
}
