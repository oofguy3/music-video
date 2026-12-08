// Shared timing, camera and pulse helpers for the All Might short's scenes (amHook ... amVerdict).
// Everything is a pure function of its arguments.

import { hash01 } from './amkit.mjs';

export const W = 1080;
export const H = 1920;
export const FPS = 30;

export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, u) => a + (b - a) * u;
/** 0..1 progress of t through [a, b]. */
export const seg = (t, a, b) => clamp((t - a) / (b - a));
export const smooth = (u) => { u = clamp(u); return u * u * (3 - 2 * u); };
export const outCubic = (u) => 1 - (1 - clamp(u)) ** 3;
export const inCubic = (u) => clamp(u) ** 3;
export const inOut = (u) => { u = clamp(u); return u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2; };
export const outBack = (u, k = 1.70158) => { u = clamp(u); return 1 + (k + 1) * (u - 1) ** 3 + k * (u - 1) ** 2; };
/** Damped spring from 0 to 1 (overshoots and settles). */
export const spring = (u, freq = 2.2, damp = 5) => (u <= 0 ? 0 : 1 - Math.exp(-damp * u) * Math.cos(freq * Math.PI * u));
/** The frame an event time lands on, and whether t has reached it (frame-exact). */
export const frameOf = (time) => Math.floor(time * FPS + 0.5);
export const reached = (t, time) => Math.floor(t * FPS + 0.5) >= frameOf(time);
/** Hand-drawn boil seed: changes every 1/fps seconds. */
export const boilOf = (t, fps = 10) => Math.floor(t * fps + 1e-6);

/** Strongest exponential pulse from the events in `times` (sorted) that have happened by t. */
export function pulse(t, times, tau = 0.12) {
  let v = 0;
  for (const b of times || []) {
    if (b > t + 1e-6) break;
    v = Math.max(v, Math.exp(-(t - b) / tau));
  }
  return v;
}

/** Seconds since the last event in `times` at or before t (Infinity if none) and its index. */
export function since(t, times) {
  let k = -1;
  for (let i = 0; i < (times || []).length; i++) if (times[i] <= t + 1e-6) k = i; else break;
  return k < 0 ? { dt: Infinity, k } : { dt: t - times[k], k };
}

/** A per-frame random jitter [dx, dy] of amplitude amp (changes every frame, deterministic). */
export function jitter(t, amp, seed = 1, fps = 30) {
  if (!amp) return [0, 0];
  const f = Math.floor(t * fps + 1e-6);
  return [amp * (hash01(seed, f, 1) * 2 - 1), amp * (hash01(seed, f, 2) * 2 - 1)];
}

/** Applies a camera: zoom by `zoom` and rotate by `rot` about (cx, cy), then shift by (dx, dy). */
export function camera(ctx, { cx = W / 2, cy = H / 2, zoom = 1, rot = 0, dx = 0, dy = 0 } = {}) {
  ctx.translate(cx + dx, cy + dy);
  if (rot) ctx.rotate(rot);
  if (zoom !== 1) ctx.scale(zoom, zoom);
  ctx.translate(-cx, -cy);
}

/** A radial darkening vignette over the whole frame (amount 0..1). */
export function vignette(ctx, amount, { color = '0,0,0', inner = 0.35, outer = 0.85 } = {}) {
  if (amount <= 0) return;
  const r = Math.hypot(W, H) / 2;
  const gr = ctx.createRadialGradient(W / 2, H / 2, r * inner, W / 2, H / 2, r * outer);
  gr.addColorStop(0, `rgba(${color},0)`);
  gr.addColorStop(1, `rgba(${color},${clamp(amount)})`);
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, W, H);
}

/** Fills the frame with a colour at alpha (flashes, fades). */
export function wash(ctx, color, alpha) {
  if (alpha <= 0.002) return;
  ctx.save();
  ctx.globalAlpha = clamp(alpha);
  ctx.fillStyle = color;
  ctx.fillRect(-50, -50, W + 100, H + 100);
  ctx.restore();
}

/** A rounded-rectangle path. */
export function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
