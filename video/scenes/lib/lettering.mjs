// Comic lettering: shouted words, sound effects, name plates, banners and stamps, in the Bangers face
// (or 'Anton' / 'Inter Display Black'), with a gradient fill, a thick ink outline, an optional second
// "sticker" outline, a 3D extrusion and per-letter wobble. One of the three modules allowed to draw
// text (with scenes/title.mjs and scenes/captions.mjs): scenes letter through it.
//
//   import { letter, slamIn, popIn, burst, balloon, ribbon, stamp } from './lib/lettering.mjs';
//   const a = slamIn(t, P.impactT);                           // {scale, alpha, rot, dx, dy}
//   letter(g, 'DROP KICK!!!', 540 + a.dx, 700 + a.dy, { size: 170, rotate: -0.08 + a.rot, scale: a.scale, alpha: a.alpha });
//
// Everything is a pure function of its arguments (wobble is seeded, and boils only through `boil`).

const TAU = Math.PI * 2;

export const INK = '#0B0B12';
export const FILLS = {
  gold: ['#FFF7B0', '#FFD02A', '#FF8A00'],
  fire: ['#FFF3A0', '#FF9A1F', '#E8251B'],
  hero: ['#FFFFFF', '#CFE4FF', '#4C8DFF'],
  red: ['#FF8A7A', '#F02A1E', '#9E0C0C'],
  white: ['#FFFFFF', '#FFFFFF', '#DDE6F2'],
};

const fract = (x) => x - Math.floor(x);
const h01 = (a, b, c) => fract(Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453123);

function setFont(ctx, o) {
  ctx.font = `${o.size}px "${o.font}"`;
}

const DEF = {
  size: 160, font: 'Bangers', fill: FILLS.gold, stroke: INK, strokeW: 0.075, outer: null, outerW: 0.05,
  extrude: 0.07, extrudeColor: INK, extrudeAngle: Math.PI / 2 + 0.55, align: 'center', rotate: 0, skew: 0,
  scale: 1, scaleX: 1, scaleY: 1, alpha: 1, tracking: 0.03, lineGap: 0.98, jitter: 0, letterRot: 0, seed: 1,
  boil: 0, wave: 0, waveFreq: 0.9, wavePhase: 0, maxWidth: 0, shine: 0.35, shadow: 0, shadowColor: 'rgba(0,0,0,0.45)',
};

/** Glyph layout of `text` (rows split on '\n') at the options' size; widths include tracking. */
export function measure(g, text, opts = {}) {
  const o = { ...DEF, ...opts };
  const { ctx } = g;
  ctx.save();
  setFont(ctx, o);
  const rows = String(text).split('\n').map((row) => {
    const chars = [...row];
    const adv = chars.map((ch) => ctx.measureText(ch).width + o.tracking * o.size);
    const w = adv.reduce((s, a) => s + a, 0) - (chars.length ? o.tracking * o.size : 0);
    return { chars, adv, w };
  });
  ctx.restore();
  const w = Math.max(0, ...rows.map((r) => r.w));
  return { rows, w, h: rows.length * o.size * o.lineGap };
}

/**
 * Draws comic lettering centred (or aligned) at (x, y), the middle of the text block.
 * Returns the block's unscaled {w, h}.
 */
export function letter(g, text, x, y, opts = {}) {
  const o = { ...DEF, ...opts };
  if (o.alpha <= 0.002 || !String(text).length) return { w: 0, h: 0 };
  const { ctx } = g;
  let m = measure(g, text, o);
  if (o.maxWidth && m.w > o.maxWidth) {
    o.size *= o.maxWidth / m.w;
    m = measure(g, text, o);
  }
  const size = o.size;
  const lineH = size * o.lineGap;
  const top = -((m.rows.length - 1) * lineH) / 2;

  // per-glyph placement in block coordinates
  const glyphs = [];
  m.rows.forEach((row, r) => {
    let gx = o.align === 'left' ? 0 : o.align === 'right' ? -row.w : -row.w / 2;
    row.chars.forEach((ch, i) => {
      const k = glyphs.length;
      const jx = o.jitter ? (h01(o.seed, k, o.boil) - 0.5) * 2 * o.jitter : 0;
      const jy = o.jitter ? (h01(o.seed + 7, k, o.boil) - 0.5) * 2 * o.jitter : 0;
      const wy = o.wave ? Math.sin(o.wavePhase + k * o.waveFreq) * o.wave : 0;
      const rot = o.letterRot ? (h01(o.seed + 13, k, o.boil) - 0.5) * 2 * o.letterRot : 0;
      const w = row.adv[i] - o.tracking * size;
      if (ch.trim()) glyphs.push({ ch, x: gx + w / 2 + jx, y: top + r * lineH + jy + wy, rot });
      gx += row.adv[i];
    });
  });

  ctx.save();
  ctx.translate(x, y);
  if (o.rotate) ctx.rotate(o.rotate);
  ctx.scale(o.scale * o.scaleX, o.scale * o.scaleY);
  if (o.skew) ctx.transform(1, 0, o.skew, 1, 0, 0);
  ctx.globalAlpha *= o.alpha;
  setFont(ctx, o);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;

  const each = (fn) => {
    for (const gl of glyphs) {
      ctx.save();
      ctx.translate(gl.x, gl.y);
      if (gl.rot) ctx.rotate(gl.rot);
      fn(gl);
      ctx.restore();
    }
  };
  const outlineW = 2 * o.strokeW * size;
  const outerW = outlineW + 2 * o.outerW * size;

  if (o.shadow) {
    const d = o.shadow * size;
    ctx.save();
    ctx.translate(d * 0.5, d);
    ctx.fillStyle = o.shadowColor; ctx.strokeStyle = o.shadowColor; ctx.lineWidth = o.outer ? outerW : outlineW;
    each((gl) => { ctx.strokeText(gl.ch, 0, 0); ctx.fillText(gl.ch, 0, 0); });
    ctx.restore();
  }
  if (o.extrude > 0) {
    const depth = o.extrude * size;
    const n = Math.max(2, Math.ceil(depth / 3));
    const dx = Math.cos(o.extrudeAngle), dy = Math.sin(o.extrudeAngle);
    ctx.fillStyle = o.extrudeColor; ctx.strokeStyle = o.extrudeColor;
    ctx.lineWidth = o.outer ? outerW : outlineW;
    for (let s = n; s >= 1; s--) {
      const d = (depth * s) / n;
      ctx.save();
      ctx.translate(dx * d, dy * d);
      each((gl) => { ctx.strokeText(gl.ch, 0, 0); ctx.fillText(gl.ch, 0, 0); });
      ctx.restore();
    }
  }
  if (o.outer) {
    ctx.strokeStyle = o.outer; ctx.lineWidth = outerW;
    each((gl) => ctx.strokeText(gl.ch, 0, 0));
  }
  if (o.strokeW > 0) {
    ctx.strokeStyle = o.stroke; ctx.lineWidth = outlineW;
    each((gl) => ctx.strokeText(gl.ch, 0, 0));
  }
  let grad = o.fill;
  if (Array.isArray(o.fill)) {
    grad = ctx.createLinearGradient(0, -0.42 * size, 0, 0.42 * size);
    o.fill.forEach((c, i) => grad.addColorStop(o.fill.length === 1 ? 0 : i / (o.fill.length - 1), c));
  }
  each((gl) => {
    ctx.fillStyle = grad;
    ctx.fillText(gl.ch, 0, 0);
    if (o.shine > 0) {
      // a highlight on the upper third of each letter
      ctx.beginPath();
      ctx.rect(-size, -size, 2 * size, 0.86 * size);
      ctx.clip();
      ctx.globalAlpha *= o.shine;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(gl.ch, 0, 0);
    }
  });
  ctx.restore();
  return { w: m.w, h: m.h };
}

/**
 * Slam-in animation for an impact word: it falls from `from`x scale, overshoots, settles; shakes
 * after landing. Returns {scale, alpha, rot, dx, dy, land} (`land` = 0..1 impulse at touchdown).
 */
export function slamIn(t, t0, { attack = 0.09, from = 2.8, settle = 0.16, rot0 = 0.22, shake = 14, tau = 0.18, seed = 3 } = {}) {
  if (t < t0) return { scale: from, alpha: 0, rot: rot0, dx: 0, dy: 0, land: 0 };
  const a = t - t0;
  let scale, alpha, rot;
  if (a < attack) {
    const u = a / attack;
    scale = from + (0.88 - from) * u * u;
    alpha = Math.min(1, u * 1.6);
    rot = rot0 * (1 - u);
  } else {
    const u = Math.min(1, (a - attack) / settle);
    scale = 0.88 + 0.12 * (1 - Math.cos(u * Math.PI * 1.5) * Math.exp(-3 * u)) / (1 - Math.cos(Math.PI * 1.5) * Math.exp(-3));
    alpha = 1;
    rot = 0;
  }
  const land = a < attack ? 0 : Math.exp(-(a - attack) / tau);
  const f = Math.floor(a * 30);
  const dx = shake * land * (h01(seed, f, 1) - 0.5) * 2;
  const dy = shake * land * (h01(seed, f, 2) - 0.5) * 2;
  return { scale, alpha, rot, dx, dy, land };
}

/** Pop-in (scale 0 -> overshoot -> 1) with a quick fade; returns {scale, alpha}. */
export function popIn(t, t0, dur = 0.2, overshoot = 1.7) {
  if (t < t0) return { scale: 0, alpha: 0 };
  const u = Math.min(1, (t - t0) / dur);
  const c3 = overshoot + 1;
  const scale = 1 + c3 * (u - 1) ** 3 + overshoot * (u - 1) ** 2;
  return { scale: Math.max(0, scale), alpha: Math.min(1, u * 3) };
}

/** Fade/shrink out over [t1 - dur, t1]; returns {scale, alpha}. */
export function popOut(t, t1, dur = 0.15) {
  if (t <= t1 - dur) return { scale: 1, alpha: 1 };
  const u = Math.min(1, (t - (t1 - dur)) / dur);
  return { scale: 1 + 0.15 * u, alpha: 1 - u };
}

/** Comic explosion balloon ("burst") path: a jagged star. Fills and strokes it. */
export function burst(ctx, x, y, r, { spikes = 14, inner = 0.64, seed = 5, rot = 0, fill = '#FFE14D', stroke = INK, lineW = 10, alpha = 1, squash = 1, irregular = 0.22 } = {}) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(1, squash);
  ctx.beginPath();
  const n = spikes * 2;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + (h01(seed, i, 9) - 0.5) * (TAU / n) * 0.6;
    const k = i % 2 === 0 ? 1 - irregular * h01(seed, i, 3) : inner * (1 - 0.5 * irregular * h01(seed, i, 4));
    const px = Math.cos(a) * r * k, py = Math.sin(a) * r * k;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.restore();
  ctx.save();
  ctx.globalAlpha *= alpha;
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke && lineW) { ctx.strokeStyle = stroke; ctx.lineWidth = lineW; ctx.lineJoin = 'round'; ctx.stroke(); }
  ctx.restore();
}

/**
 * Speech balloon centred at (x, y) with radii (rx, ry) and a tail pointing to (tx, ty).
 * `shout: true` gives the jagged shouting balloon.
 */
export function balloon(ctx, x, y, rx, ry, { tx = null, ty = null, shout = false, fill = '#FFFFFF', stroke = INK, lineW = 8, alpha = 1, seed = 2, spikes = 22 } = {}) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.beginPath();
  const n = shout ? spikes * 2 : 72;
  const tailA = tx === null ? null : Math.atan2((ty - y) / ry, (tx - x) / rx);
  let tailDone = false;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU;
    let k = 1;
    if (shout) k = i % 2 === 0 ? 1.12 + 0.1 * h01(seed, i, 1) : 0.94;
    const px = x + Math.cos(a) * rx * k, py = y + Math.sin(a) * ry * k;
    if (tailA !== null && !tailDone) {
      let d = a - tailA;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      if (d > -0.18 && d >= 0) {
        // the tail: out to the target and back
        ctx.lineTo(tx, ty);
        tailDone = true;
      }
    }
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke && lineW) { ctx.strokeStyle = stroke; ctx.lineWidth = lineW; ctx.lineJoin = 'round'; ctx.stroke(); }
  ctx.restore();
}

/** A ribbon banner (centre x, y; width w, height h) with folded tails; draw lettering on top. */
export function ribbon(ctx, x, y, w, h, { fill = '#E8251B', fold = '#9E0C0C', stroke = INK, lineW = 8, tail = 0.22, alpha = 1, curve = 0.06 } = {}) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.lineJoin = 'round';
  ctx.lineWidth = lineW;
  ctx.strokeStyle = stroke;
  const tw = w * tail, x0 = x - w / 2, x1 = x + w / 2, y0 = y - h / 2, y1 = y + h / 2, bend = h * curve * 4;
  for (const sgn of [-1, 1]) {
    const ex = sgn < 0 ? x0 : x1;
    ctx.beginPath();
    ctx.moveTo(ex - sgn * tw * 0.2, y0 + h * 0.35 + bend);
    ctx.lineTo(ex + sgn * tw, y0 + h * 0.35 + bend);
    ctx.lineTo(ex + sgn * tw * 0.72, y1 + h * 0.18 + bend);
    ctx.lineTo(ex + sgn * tw, y1 + h * 0.62 + bend);
    ctx.lineTo(ex - sgn * tw * 0.2, y1 + h * 0.62 + bend);
    ctx.closePath();
    ctx.fillStyle = fold;
    ctx.fill();
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(x0, y0 + bend);
  ctx.quadraticCurveTo(x, y0 - bend, x1, y0 + bend);
  ctx.lineTo(x1, y1 + bend);
  ctx.quadraticCurveTo(x, y1 - bend, x0, y1 + bend);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/**
 * A rubber stamp: bordered word(s), slightly worn, rotated. Pass `appear` (0..1) to slam it down.
 */
export function stamp(g, text, x, y, { size = 120, color = '#E8251B', rotate = -0.18, alpha = 1, appear = 1, seed = 4, font = 'Anton', pad = 0.32, lineW = 0.075 } = {}) {
  if (appear <= 0 || alpha <= 0.002) return;
  const main = g.ctx;
  const L = g.layer('lettering-stamp');
  L.ctx.setTransform(main.getTransform());
  const gl = { ...g, ctx: L.ctx };
  const ctx = L.ctx;
  const m = measure(gl, text, { size, font, tracking: 0.06 });
  const s = 1 + 1.6 * (1 - appear) ** 2;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotate);
  ctx.scale(s, s);
  ctx.globalAlpha *= alpha * Math.min(1, appear * 2);
  const w = m.w + 2 * pad * size, h = m.h + pad * size * 1.2;
  ctx.strokeStyle = color;
  ctx.lineWidth = lineW * size;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(-w / 2, -h / 2, w, h, 0.12 * size); else ctx.rect(-w / 2, -h / 2, w, h);
  ctx.stroke();
  ctx.restore();
  letter(gl, text, x, y, { size, font, fill: color, stroke: color, strokeW: 0, extrude: 0, shine: 0, tracking: 0.06, rotate, scale: s, alpha: alpha * Math.min(1, appear * 2) });
  // worn ink: knock small specks out of the stamp
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotate);
  ctx.scale(s, s);
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = '#000';
  for (let i = 0; i < 60; i++) {
    const px = (h01(seed, i, 1) - 0.5) * (w * 1.02), py = (h01(seed, i, 2) - 0.5) * h * 1.02;
    const r = 0.01 * size + 0.025 * size * h01(seed, i, 3) ** 3;
    ctx.globalAlpha = 0.5 + 0.5 * h01(seed, i, 4);
    ctx.beginPath(); ctx.arc(px, py, r, 0, TAU); ctx.fill();
  }
  ctx.restore();
  main.save();
  main.setTransform(1, 0, 0, 1, 0, 0);
  main.drawImage(L.canvas, 0, 0);
  main.restore();
}
