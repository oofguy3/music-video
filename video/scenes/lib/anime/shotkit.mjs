// Shared helpers for the fight's shot modules (scenes/fs*.mjs): shot-local time, cue lookups, a
// widescreen camera, and the lettering for every line in the plan: speech balloons anchored to the
// speaker, shout balloons, and attack names slammed in big in the speaker's colours.
//
//   import { SW, SH, local, cue, cues, drawLines } from './lib/anime/shotkit.mjs';
//   const L = local(t, S);                       // { u: seconds into the shot, len, k: 0..1 }
//   const hit = cue(P, 'clang', 2);              // third clang of the shot (absolute time) or undefined
//   drawLines(g, t, P, S, { deku: anchors.head, bakugo: [1400, 380] });
//
// Pure: everything is a function of (t, P, S, positions).

import { letter, slamIn, popIn, popOut, balloon, burst, measure, FILLS, INK } from '../lettering.mjs';

export const SW = 1920;
export const SH = 1080;
export const FPS = 30;

export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, u) => a + (b - a) * u;
export const seg = (t, a, b) => clamp((t - a) / (b - a));
export const smooth = (u) => { u = clamp(u); return u * u * (3 - 2 * u); };
export const outCubic = (u) => 1 - (1 - clamp(u)) ** 3;
export const inCubic = (u) => clamp(u) ** 3;
export const inOut = (u) => { u = clamp(u); return u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2; };
export const outBack = (u, k = 1.70158) => { u = clamp(u); return 1 + (k + 1) * (u - 1) ** 3 + k * (u - 1) ** 2; };
export const boilOf = (t, fps = 12) => Math.floor(t * fps + 1e-6);
/** True from the frame an event lands on (frame-exact). */
export const reached = (t, time) => time !== undefined && Math.floor(t * FPS + 0.5) >= Math.floor(time * FPS + 0.5);

/** Shot-local time: u seconds into the shot, its length, and k = u / len. */
export function local(t, S) {
  const t0 = S ? S.t0 : 0, t1 = S ? S.t1 : t0 + 1;
  const u = t - t0, len = t1 - t0;
  return { u, len, k: clamp(u / len), t0, t1 };
}

/** All absolute times of a cue in this shot (sorted). */
export const cues = (P, name) => ((P.cues && P.cues[name]) || []);
/** The k-th time of a cue in this shot, or undefined. */
export const cue = (P, name, k = 0) => cues(P, name)[k];
/** The time of the shot's k-th beat (beat 0 = the shot's start). */
export const beat = (P, k) => (P.beats && P.beats[k] !== undefined ? P.beats[k] : undefined);

/** Seconds since the last of `times` at or before t (Infinity if none). */
export function since(t, times) {
  let s = Infinity;
  for (const x of times || []) if (x <= t + 1e-6) s = t - x;
  return s;
}

/** Strongest exponential pulse from events in `times` that have happened by t. */
export function pulse(t, times, tau = 0.12) {
  let v = 0;
  for (const b of times || []) if (b <= t + 1e-6) v = Math.max(v, Math.exp(-(t - b) / tau));
  return v;
}

/** Applies a camera: zoom/rotate about (cx, cy), then shift by (dx, dy). */
export function camera(ctx, { cx = SW / 2, cy = SH / 2, zoom = 1, rot = 0, dx = 0, dy = 0 } = {}) {
  ctx.translate(cx + dx, cy + dy);
  if (rot) ctx.rotate(rot);
  if (zoom !== 1) ctx.scale(zoom, zoom);
  ctx.translate(-cx, -cy);
}

const fract = (x) => x - Math.floor(x);
const h01 = (a, b, c) => fract(Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453123);
/** A per-frame shake [dx, dy] of amplitude amp. */
export function shake(t, amp, seed = 1) {
  if (!amp) return [0, 0];
  const f = Math.floor(t * FPS + 1e-6);
  return [amp * (h01(seed, f, 1) * 2 - 1), amp * (h01(seed, f, 2) * 2 - 1)];
}

/** Fills the frame with a colour (flashes, fades, whiteouts). */
export function wash(ctx, color, alpha) {
  if (alpha <= 0.002) return;
  ctx.save();
  ctx.globalAlpha = clamp(alpha);
  ctx.fillStyle = color;
  ctx.fillRect(-100, -100, SW + 200, SH + 200);
  ctx.restore();
}

/** Letterbox bars for cinematic beats (amount 0..1 of 12% bars). */
export function letterbox(ctx, amount) {
  if (amount <= 0) return;
  const h = SH * 0.12 * clamp(amount);
  ctx.fillStyle = '#05050A';
  ctx.fillRect(-10, -10, SW + 20, h + 10);
  ctx.fillRect(-10, SH - h, SW + 20, h + 10);
}

// ------------------------------------------------------------------------------------------ lettering

/** Each speaker's lettering colours: attack-name fill and the burst behind it. */
export const VOICE = {
  deku: { fill: ['#FFFFFF', '#B8FFD0', '#2FBF6A'], burst: '#5CFF8A', outer: '#0E2A18' },
  bakugo: { fill: ['#FFF3A0', '#FF9A1F', '#E8251B'], burst: '#FFB13B', outer: '#2A0E06' },
  levi: { fill: ['#FFFFFF', '#E8F0F8', '#9AA7B5'], burst: '#DDE6F2', outer: '#11161C' },
  mikasa: { fill: ['#FFE1E1', '#F0565F', '#9E0C1C'], burst: '#C8202E', outer: '#1A0508' },
  naoya: { fill: ['#FFFFFF', '#CFF6FF', '#5FC8E8'], burst: '#BDEFFF', outer: '#0A1A22' },
  card: { fill: FILLS.gold, burst: '#FFC928', outer: '#1A1205' },
};

/** Word-wraps a line into rows of at most `max` characters. */
export function wrap(text, max = 20) {
  const words = String(text).split(/\s+/);
  const rows = [];
  let cur = '';
  for (const w of words) {
    if (cur && (cur + ' ' + w).length > max) { rows.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w;
  }
  if (cur) rows.push(cur);
  return rows.join('\n');
}

/** How long a line stays up: by length, cut at the next line and the shot's end. */
function lineSpan(lines, i, S) {
  const [t0, , text, kind] = lines[i];
  const chars = String(text).length;
  let dur = kind === 'attack' ? Math.max(1.1, 0.55 + 0.05 * chars) : Math.max(1.1, 0.55 + 0.07 * chars);
  const next = lines[i + 1] ? lines[i + 1][0] : Infinity;
  const end = Math.min(t0 + dur, next - 0.04, (S ? S.t1 : Infinity) - 0.02);
  return [t0, end];
}

/**
 * Draws this shot's lines at t. `heads` maps a speaker to the screen point their balloon tail points
 * to (usually their head anchor), or to null when they are off screen (the balloon then hangs at the
 * screen edge). opts: { attackAt: [x, y] (attack-name position), sayAt: {who: [x, y]} (balloon centre
 * overrides), side: {who: -1 | 1} (which side of the head the balloon sits), scale }.
 */
export function drawLines(g, t, P, S, heads = {}, opts = {}) {
  const lines = P.lines || [];
  for (let i = 0; i < lines.length; i++) {
    const [t0, who, text, kind] = lines[i];
    if (t < t0 - 0.05) continue;
    const [a, b] = lineSpan(lines, i, S);
    if (t >= b) continue;
    if (kind === 'attack') drawAttack(g, t, a, b, who, text, opts);
    else drawBalloon(g, t, a, b, who, text, kind === 'shout', heads[who], opts, i);
  }
}

function drawAttack(g, t, a, b, who, text, opts) {
  const v = VOICE[who] || VOICE.card;
  const [x, y] = (opts.attackAt && (opts.attackAt[who] || opts.attackAt.all)) || [SW / 2, 210];
  const s = slamIn(t, a - 0.03, { from: 2.6, shake: 16, seed: Math.round(a * 10) });
  const o = popOut(t, b, 0.15);
  const alpha = s.alpha * o.alpha;
  if (alpha <= 0.01) return;
  const size = text.length > 14 ? 120 : 150;
  const m = measure(g, text, { size });
  const sc = s.scale * o.scale * (opts.scale || 1);
  const r = Math.max(m.w * 0.62, 150) * sc;
  const bo = Math.floor(t * 12);
  burst(g.ctx, x + s.dx, y + s.dy, r, { spikes: 18, seed: (bo % 3) + 3, fill: v.burst, lineW: 8, alpha: alpha * 0.92, squash: 0.55, rot: -0.04 });
  letter(g, text, x + s.dx, y + s.dy + 4, { size, fill: v.fill, outer: '#FFFFFF', extrude: 0.07, extrudeColor: v.outer,
    scale: sc, rotate: -0.05 + s.rot, alpha, jitter: 2.5, boil: bo, maxWidth: SW * 0.86 });
}

function drawBalloon(g, t, a, b, who, text, shout, head, opts, i) {
  const { ctx } = g;
  const p = popIn(t, a, 0.16);
  const o = popOut(t, b, 0.12);
  const alpha = p.alpha * o.alpha;
  if (alpha <= 0.01) return;
  const body = wrap(text, shout ? 18 : 22);
  const size = shout ? 54 : 46;
  const m = measure(g, body, { size, tracking: 0.02 });
  const rx = m.w / 2 + (shout ? 66 : 54), ry = m.h / 2 + (shout ? 50 : 38);
  let cx, cy;
  const fixed = opts.sayAt && opts.sayAt[who];
  const side = (opts.side && opts.side[who]) || (head && head[0] > SW / 2 ? -1 : 1);
  if (fixed) [cx, cy] = fixed;
  else if (head) { cx = head[0] + side * (rx * 0.55 + 70); cy = head[1] - ry - 90; }
  else { cx = SW / 2; cy = 140 + ry; }
  cx = clamp(cx, rx + 40, SW - rx - 40);
  cy = clamp(cy, ry + 30, SH * 0.62);
  const sc = p.scale * o.scale * (opts.scale || 1);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(sc, sc);
  ctx.translate(-cx, -cy);
  ctx.globalAlpha *= alpha;
  const tail = head ? { tx: head[0], ty: head[1] - 30 } : {};
  balloon(ctx, cx, cy, rx, ry, { ...tail, shout, lineW: shout ? 8 : 6, seed: i + 3, spikes: shout ? 20 : 22 });
  ctx.restore();
  letter(g, body, cx, cy + 3, { size, fill: INK, stroke: INK, strokeW: 0, extrude: 0, shine: 0, tracking: 0.02,
    scale: sc, alpha, lineGap: 1.05, jitter: shout ? 1.5 : 0, boil: Math.floor(t * 12) });
}
