// fsFreeze: shots S28-S36 of "Deku & Bakugo vs Levi, Mikasa & Naoya" (treatments/fight-vs.md): the freeze.
//   S28 On the boulevard Naoya crosses the gap in 24-fps steps and is suddenly face to face with Deku; on the
//       crackle, a close two-shot: Danger Sense screams in white jagged lines across the frame, a negative flash.
//   S29 Side on: Deku springs up and back; Naoya keeps pace in 24-fps steps ("Keep up."), his palm meets Deku's
//       forehead and Deku freezes mid-leap into a flat animation cel that hangs in the air.
//   S30 Between the towers: Levi and Mikasa zip in from both sides and cross their blades through the cel (two
//       white arcs, an X). Danger Sense snaps Deku's gauntlets up on the clang; the cel shatters and the blow
//       smashes him down: slow motion amid the shards, then he drops out of the frame.
//   S31 Deku plummets into the boulevard; on the crash the crater bursts open in dust and rubble; his cape tears.
//   S32 The storefront rubble trembles ("OI!!") and bursts on an explosion: Bakugo blasts out after Naoya.
//   S33 Naoya touches Bakugo mid-leap: a frozen cel again. A spinning kick shatters it and Bakugo slams
//       face-first into the crater next to Deku ("Like I said. One second.").
//   S34 Wide: the trio on the crater rim above the fallen heroes, backlit by the low sun ("It's over.").
//   S35 Close-up: Deku's gloved hand in the rubble slowly clenches into a fist; one green spark.
//   S36 Extreme close-up: Bakugo's eye snaps open on the second heartbeat, red and furious; a long slow breath.
// Pure: every frame is a function of (t, P, S); randomness from seeded hashes; all words come from drawLines.
// Continuity: city seed 1 everywhere. Deku as fsClashB leaves him (hood and guard down, cape torn, right sleeve
// torn, dirt 0.45, then 0.55 from the crater); Naoya's sleeves torn. S28 opens on S27's last layout (wide_boulevard,
// Deku at X 0 / Z 12, Levi perched on the car at (-4.26, 11.02), Mikasa at (3.69, 14.05), letterbox 0.5). The heroes
// end side by side in the 'crater' view, heads to screen-left: Deku 'lying' with feet at CR.deku = (1000, 782), Bakugo
// 'faceDown' (facing -1) with feet at CR.baku = (1040, 852), drawn at V.scaleAt(y) (dirt 0.55 / 0.6).

import { drawFighter, drawFace, pose, lerpPose, reach, joints, duotone } from './lib/anime/fighters.mjs';
import * as FX from './lib/anime/fx.mjs';
import * as city from './lib/anime/city.mjs';
import { SW, SH, FPS, clamp, lerp, smooth, outCubic, inCubic, boilOf, reached, cue, shake, wash, letterbox, drawLines } from './lib/anime/shotkit.mjs';
import * as K from './lib/amkit.mjs';

export const meta = { type: 'fight', budgetMs: 300 };
export const defaults = {};

const SHOTS = { S28: s28, S29: s29, S30: s30, S31: s31, S32: s32, S33: s33, S34: s34, S35: s35, S36: s36 };
export function draw(g, t, F, P, S) { const f = SHOTS[P.shot]; if (f) f(g, t, F, P, S); }

// ============================================================================================ helpers

const INK = '#0B0B12';
const PAPER = '#FFFFFF';
const TAU = Math.PI * 2;
const H = K.hash01;
const SG = (a, b, c) => H(a, b, c) * 2 - 1;
const DUST = { fill: '#BCA19B', shade: '#6F5B6B' };
const ROCK = ['#6C5C70', '#4A3E52', '#857487'];
const GHOST = duotone('#16323E', '#DDFBFF');                  // Naoya's afterimages
const HERO = { hood: 'down', mask: 'down', cape: 'torn' };   // Deku as fsClashB leaves him (cape torn since S15)
const NAO = { sleeves: 'torn', dirt: 0.15 };                 // the sleeve Deku's kick shredded in S26
const SEED = 1;                                               // one city seed for every shot (as fsClashB)

const fr = (t) => Math.floor(t * FPS + 0.5);
/** Frames since an event (0 on the event's own frame; negative before). */
const fIn = (t, t0) => (t0 === undefined ? -999 : fr(t) - fr(t0));
/** Time held to Naoya's 24-fps steps. */
const q24 = (t) => Math.floor(t * 24 + 1e-6) / 24;
const camAt = (x, y, zoom = 1, rot = 0) => ({ x: x - SW / 2, y: y - SH / 2, zoom, rot });
const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const add = (a, d, k = 1) => [a[0] + d[0] * k, a[1] + d[1] * k];
const mixP = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
const unit = (a, b) => { const d = dist(a, b) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; };
const bell =(t, t0, a, b) => (t < t0 ? smooth((t - (t0 - a)) / a) : 1 - smooth((t - t0) / b));
const scr = (V, p) => (p ? V.toScreen(p[0], p[1]) : null);
const finite = (p) => p && Number.isFinite(p[0]) && Number.isFinite(p[1]);

/** Catmull-Rom through keyed values [[time, v1, v2, ...]], held at both ends. */
function keyed(keys, t) {
  const n = keys.length;
  if (t <= keys[0][0]) return keys[0].slice(1);
  if (t >= keys[n - 1][0]) return keys[n - 1].slice(1);
  let i = 0;
  while (i < n - 2 && t > keys[i + 1][0]) i++;
  const k0 = keys[Math.max(0, i - 1)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(n - 1, i + 2)];
  const u = (t - k1[0]) / Math.max(1e-6, k2[0] - k1[0]), u2 = u * u, u3 = u2 * u;
  const out = [];
  for (let j = 1; j < k1.length; j++) {
    const p0 = k0[j], p1 = k1[j], p2 = k2[j], p3 = k3[j];
    out.push(0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (-p0 + 3 * p1 - 3 * p2 + p3) * u3));
  }
  return out;
}

/** Pose keyframes [[time, pose, ease?]]: each segment blends into the next key with that key's ease (default smooth). */
function poseAt(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [ta, pa] = keys[i], [tb, pb, e] = keys[i + 1];
    if (t < tb) return lerpPose(pa, pb, (e || smooth)((t - ta) / Math.max(1e-6, tb - ta)));
  }
  return keys[keys.length - 1][1];
}

/** A decaying per-frame camera jolt [dx, dy] in screen px from t0. */
function jolt(t, t0, amp, tau = 0.14, seed = 1) {
  if (t0 === undefined || t < t0 - 1e-6) return [0, 0];
  return shake(t, amp * Math.exp(-(t - t0) / tau), seed);
}
const sumJ = (...js) => js.reduce((a, b) => [a[0] + b[0], a[1] + b[1]], [0, 0]);
/** A camera nudged by a screen-space shake. */
const shaken = (cam, d) => ({ ...cam, x: cam.x + d[0] / cam.zoom, y: cam.y + d[1] / cam.zoom });

/** Full Cowl lightning over a fighter's anchors. */
function cowl(ctx, A, t, { level = 0.45, seed = 5, alpha = 1, width = 1 } = {}) {
  if (!A) return;
  const pts = [A.head, A.chest, A.pelvis, A.handR, A.handL, A.kneeR, A.kneeL, A.footR, A.footL, A.shoulderR, A.shoulderL];
  FX.cowlLightning(ctx, pts.filter(finite), { t, seed, level, alpha, width });
}

/**
 * A two-tone impact frame on the frames [t0, t0 + frames): paper fill, impact lines converging on `at` (screen),
 * then fn(ink, paper, f) draws the silhouettes. neg[f] swaps ink and paper for that frame. Returns true if drawn.
 */
function impactBW(ctx, t, t0, { at = [SW / 2, SH / 2], seed = 7, frames = 2, neg = [false, true], inner = 170, n = 56 } = {}, fn = null) {
  const f = fIn(t, t0);
  if (f < 0 || f >= frames) return false;
  const negative = !!neg[f];
  const paper = negative ? INK : PAPER, ink = negative ? PAPER : INK;
  ctx.save();
  ctx.fillStyle = paper;
  ctx.fillRect(-80, -80, SW + 160, SH + 160);
  K.impactLines(ctx, at[0], at[1], { n, seed: seed + f * 3, color: ink, inner, w: SW, h: SH, boil: f });
  ctx.restore();
  if (fn) { ctx.save(); fn(ink, paper, f); ctx.restore(); }
  return true;
}

/** Pale cyan film-frame borders with sprocket holes around one of Naoya's afterimages. */
function filmFrame(ctx, cx, cy, w, h, alpha) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = '#CFF6FF';
  ctx.lineWidth = Math.max(2, w * 0.018);
  ctx.strokeRect(cx - w / 2, cy - h / 2, w, h);
  ctx.fillStyle = '#CFF6FF';
  const n = 5, hw = w * 0.06, hh = h * 0.035;
  for (let i = 0; i < n; i++) {
    const x = cx - w / 2 + ((i + 0.5) * w) / n - hw / 2;
    ctx.fillRect(x, cy - h / 2 - hh * 1.8, hw, hh);
    ctx.fillRect(x, cy + h / 2 + hh * 0.8, hw, hh);
  }
  ctx.restore();
}

/**
 * Naoya moving in 24-fps steps between tA and tB: stateAt(time) -> {p: pelvis [x, y], pose}. Draws up to n fading
 * cyan ghosts of the previous steps (with film frames), then the figure at the current step, and returns its
 * anchors. Outside [tA, tB] he moves (and breathes) at 30 fps like everyone else.
 */
function naoyaStepped(ctx, t, tA, tB, stateAt, o, { n = 3, alpha = 0.62, frames = true, expression } = {}) {
  const stepping = t >= tA - 1e-6 && t <= tB + n / 24;
  const tq = stepping ? clamp(q24(t), tA, tB) : t;
  if (stepping) {
    for (let j = n; j >= 1; j--) {
      const tj = q24(t) - j / 24;
      if (tj < tA - 1e-6 || tj > tB + 1e-6) continue;
      const st = stateAt(tj);
      const a = alpha * (1 - j / (n + 1));
      drawFighter(ctx, 'naoya', st.pose, { ...o, x: st.p[0], y: st.p[1], anchor: o.anchor || 'pelvis', t, colors: GHOST, alpha: a * 0.85 });
      if (frames) filmFrame(ctx, st.p[0], st.p[1] - o.scale * (o.anchor === 'feet' ? 470 : 110), o.scale * 640, o.scale * 820, a * 0.6);
    }
  }
  const st = stateAt(tq);
  return drawFighter(ctx, 'naoya', st.pose, { ...o, x: st.p[0], y: st.p[1], anchor: o.anchor || 'pelvis', t, expression: expression ?? st.expr });
}

/** Deku's torn right sleeve (from S15, as fsClashB draws it): a ragged slit along the upper arm, black under-suit. */
function sleeveTear(ctx, A, k = 1, seed = 5) {
  if (!A || !A.forearmR || !A.shoulderR || k <= 0.01) return;
  const s = A.shoulderR, e = A.forearmR[0];
  const L = dist(s, e);
  if (L < 4) return;
  const d = unit(s, e), nr = [-d[1], d[0]];
  const a = mixP(s, e, 0.18), b = mixP(s, e, 0.95);
  const w = L * 0.13 * k, m = 10;
  const edge = (side, sd) => {
    const pts = [];
    for (let i = 0; i <= m; i++) {
      const u = i / m, p = mixP(a, b, u);
      const wob = Math.sin(u * Math.PI) ** 0.7 * w * (0.55 + 0.6 * H(seed, i, sd)) * side;
      pts.push([p[0] + nr[0] * wob + d[0] * (H(seed, i, sd + 5) - 0.5) * L * 0.03, p[1] + nr[1] * wob + d[1] * (H(seed, i, sd + 5) - 0.5) * L * 0.03]);
    }
    return pts;
  };
  const top = edge(1, 1), bot = edge(-1, 2).reverse();
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.beginPath();
  [...top, ...bot].forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
  ctx.closePath();
  ctx.fillStyle = '#141A17';
  ctx.fill();
  ctx.lineWidth = Math.max(1.2, L * 0.035);
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.restore();
}

/** Deku: drawFighter with his look since S15 (hood and guard down, cape torn, right sleeve torn). */
function deku(ctx, ps, o) {
  const A = drawFighter(ctx, 'deku', ps, { ...HERO, ...o });
  if (!o.silhouette && !o.colors) sleeveTear(ctx, A, 1, 5);
  return A;
}

/** Scraps of torn fabric flying off (x, y) from t0. */
function scraps(ctx, { t, t0, x, y, n = 6, seed = 1, speed = 260, angle = -2.4, spread = 1.4, size = 10, color = '#2B2A26', dark = '#1A1916', gravity = 300, life = 1.2 }) {
  const dt = t - t0;
  if (t0 === undefined || dt < 0 || dt > life) return;
  ctx.save();
  ctx.globalAlpha *= clamp((life - dt) / 0.4);
  ctx.lineJoin = 'round';
  for (let i = 0; i < n; i++) {
    const a = angle + (H(seed, i, 1) - 0.5) * spread, sp = speed * (0.4 + 0.6 * H(seed, i, 2));
    const px = x + Math.cos(a) * sp * dt + Math.sin(dt * 5 + i) * size * 0.8, py = y + Math.sin(a) * sp * dt + gravity * dt * dt;
    const r = size * (0.6 + 0.8 * H(seed, i, 3)), rot = H(seed, i, 4) * TAU + 9 * dt * (H(seed, i, 5) - 0.5);
    ctx.save();
    ctx.translate(px, py); ctx.rotate(rot);
    ctx.beginPath();
    ctx.moveTo(-r, -r * 0.3); ctx.lineTo(r * 0.8, -r * 0.5); ctx.lineTo(r * 0.4, -r * 0.05); ctx.lineTo(r, r * 0.2); ctx.lineTo(-r * 0.3, r * 0.45);
    ctx.closePath();
    ctx.fillStyle = i % 3 === 0 ? dark : color;
    ctx.fill();
    ctx.lineWidth = Math.max(1, r * 0.18); ctx.strokeStyle = INK; ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/** A burst of ground dust at (x, y): grows over `grow` s and fades by `life` s. */
function dustBurst(ctx, t, t0, x, y, r, { seed = 1, grow = 0.35, life = 1.1, alpha = 0.95, flat = 0.45 } = {}) {
  const dt = t - t0;
  if (t0 === undefined || dt < 0 || dt > life) return;
  const rr = r * (0.45 + 0.75 * outCubic(dt / grow));
  K.dustCloud(ctx, x, y, rr, {
    seed, t, fill: DUST.fill, shade: DUST.shade, outline: '#4A3B4C', lineW: Math.max(1.2, rr * 0.03),
    alpha: alpha * clamp((life - dt) / (life * 0.55)), grow: 1, flat,
  });
}

/** A ground shock ring (squashed ellipse) spreading from (x, y). */
function groundRing(ctx, t, t0, x, y, r0, r1, { dur = 0.3, squash = 0.28, width = 16, alpha = 0.9 } = {}) {
  const dt = t - t0;
  if (t0 === undefined || dt < 0 || dt > dur) return;
  const k = outCubic(dt / dur);
  K.shockRing(ctx, x, y, lerp(r0, r1, k), { width: width * (1 - k * 0.7), alpha: alpha * (1 - k), squash, halo: 0.25 });
}

/** A gas trail: puffs spawned every `every` s from tA to tB at nozzleAt(time), each blowing against the motion. */
function gasTrail(ctx, t, tA, tB, nozzleAt, { every = 0.05, seed = 1, size = 0.5 } = {}) {
  for (let k = 0; k < 60; k++) {
    const tk = tA + k * every;
    if (tk > tB || tk > t + 1e-6) break;
    if (t - tk > 0.8) continue;
    const p = nozzleAt(tk), q = nozzleAt(tk + 0.02);
    if (!finite(p) || !finite(q)) continue;
    const dir = Math.atan2(p[1] - q[1], p[0] - q[0]);
    FX.gasPuff(ctx, p[0], p[1], { t, t0: tk, dir, seed: seed * 37 + k, size: size * (0.8 + 0.4 * H(seed, k, 3)), n: 7 });
  }
}

/** Screen-space dusk embers and ash drifting over the frame. */
function ash(ctx, t, seed = 2, alpha = 0.85, n = 46) {
  FX.embers(ctx, { t, seed, n, wind: 60, rise: 70, alpha, ash: 0.4 });
}

/** An additive radial glow (sun glare, fire light). */
function glow(ctx, x, y, r, color, alpha) {
  if (alpha <= 0.003 || r <= 1 || !Number.isFinite(x) || !Number.isFinite(y)) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = clamp(alpha);
  const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, color);
  gr.addColorStop(0.35, FX.rgba(color, 0.45));
  gr.addColorStop(1, FX.rgba(color, 0));
  ctx.fillStyle = gr;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
}

/** A tapered jagged bolt along the polyline pts: width w at the root, a point at the tip. */
function taperBolt(ctx, pts, w, fill) {
  const n = pts.length;
  if (n < 2 || w <= 0.2) return;
  const L = [], R = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / d, ny = (b[0] - a[0]) / d, hw = (w / 2) * (1 - i / (n - 1)) ** 0.8;
    L.push([pts[i][0] + nx * hw, pts[i][1] + ny * hw]);
    R.push([pts[i][0] - nx * hw, pts[i][1] - ny * hw]);
  }
  ctx.beginPath();
  L.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
  for (let i = n - 1; i >= 0; i--) ctx.lineTo(R[i][0], R[i][1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

/**
 * Danger Sense screaming across the whole frame: n jagged white bolts with an ink edge radiating from (cx, cy),
 * popping out at t0, re-drawn every 2 frames, thinning out by dur.
 */
function senseBolts(ctx, cx, cy, { t, t0, dur = 0.8, n = 20, inner = 300, outer = 1700, seed = 1, color = PAPER, ink = INK, width = 1, alpha = 1 } = {}) {
  const dt = t - t0;
  if (t0 === undefined || dt < 0 || dt > dur || alpha <= 0.01) return;
  const pop = outCubic(dt / 0.07), fade = 1 - smooth((dt - dur * 0.35) / (dur * 0.65));
  const bo = FX.boil(t);
  ctx.save();
  ctx.globalAlpha *= alpha * clamp(fade * 1.4);
  for (let i = 0; i < n; i++) {
    if (H(seed, i, bo + 90) < 0.12 && dt > 0.1) continue;          // flicker
    const a = ((i + 0.5 + 0.3 * SG(seed, i, bo)) / n) * TAU;
    const r0 = inner * (0.85 + 0.35 * H(seed, i, bo + 2));
    const len = (outer - r0) * (0.45 + 0.55 * H(seed, i, 3)) * pop * lerp(0.75, 1, fade);
    const segs = 7, pts = [];
    for (let k = 0; k <= segs; k++) {
      const r = r0 + (len * k) / segs, side = k % 2 ? 1 : -1;
      const j = k > 0 && k < segs ? side * (14 + 30 * H(seed + bo, i, k)) * (1 + r / 900) : 0;
      pts.push([cx + Math.cos(a) * r - Math.sin(a) * j, cy + Math.sin(a) * r + Math.cos(a) * j]);
    }
    const w = (12 + 16 * H(seed, i, 4)) * width * (0.5 + 0.5 * fade);
    taperBolt(ctx, pts, w + 9 * width, ink);
    taperBolt(ctx, pts, w, color);
  }
  ctx.restore();
}

/** Cracks running over a cel from (hx, hy): k 0..1 grows them, white with an ink edge, clipped to the cel. */
function celCracks(ctx, R, hx, hy, k, seed = 1) {
  if (k <= 0.01 || !R) return;
  ctx.save();
  ctx.beginPath(); ctx.rect(R.x, R.y, R.w, R.h); ctx.clip();
  ctx.lineJoin = 'miter'; ctx.lineCap = 'round';
  const D = Math.hypot(R.w, R.h);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + SG(seed, i, 1) * 0.35;
    const len = D * (0.35 + 0.45 * H(seed, i, 2)) * clamp(k * (1.25 - 0.35 * H(seed, i, 3)));
    const pts = [[hx, hy]];
    for (let s = 1; s <= 5; s++) {
      const r = (len * s) / 5, j = SG(seed, i, 10 + s) * D * 0.035;
      pts.push([hx + Math.cos(a) * r - Math.sin(a) * j, hy + Math.sin(a) * r + Math.cos(a) * j]);
    }
    for (const [w, c] of [[5, INK], [2.4, PAPER]]) {
      ctx.lineWidth = w; ctx.strokeStyle = c;
      ctx.beginPath(); pts.forEach((p, m) => (m ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke();
      const b = pts[2], ba = a + (H(seed, i, 30) < 0.5 ? 0.7 : -0.7);
      ctx.beginPath(); ctx.moveTo(b[0], b[1]); ctx.lineTo(b[0] + Math.cos(ba) * len * 0.3, b[1] + Math.sin(ba) * len * 0.3); ctx.stroke();
    }
  }
  ctx.restore();
}

/** The circle arc through p0 and p1 that bulges by `bow` x the chord to the left of the travel (slashArc args). */
function arcThrough(p0, p1, bow) {
  const mx = (p0[0] + p1[0]) / 2, my = (p0[1] + p1[1]) / 2;
  const dx = p1[0] - p0[0], dy = p1[1] - p0[1], c = Math.hypot(dx, dy) || 1;
  const sg = bow < 0 ? -1 : 1, s = Math.max(1, Math.abs(bow) * c);
  const r = (c * c / 4 + s * s) / (2 * s);
  const nx = (dy / c) * sg, ny = (-dx / c) * sg;
  const cx = mx - nx * (r - s), cy = my - ny * (r - s);
  const a0 = Math.atan2(p0[1] - cy, p0[0] - cx);
  let span = Math.atan2(p1[1] - cy, p1[0] - cx) - a0;
  while (span > Math.PI) span -= TAU;
  while (span < -Math.PI) span += TAU;
  return { cx, cy, r, a0, a1: a0 + span };
}

/** The cel rectangle around a fighter's bbox (padded, never thinner than a film frame). */
function celRect(A, pad) {
  if (!A || !A.bbox) return null;
  const [x0, y0, x1, y1] = A.bbox;
  let w = x1 - x0 + 2 * pad, h = y1 - y0 + 2 * pad;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  w = Math.max(w, h * 0.72); h = Math.max(h, w * 0.8);
  return { x: cx - w / 2, y: cy - h / 2, w, h };
}

/** An approximate bbox of a pose (from its joints, without drawing): {bbox: [x0, y0, x1, y1]} for celRect. */
function poseBox(who, ps, o) {
  const J = joints(who, ps, o);
  const pts = ['neck', 'pelvis', 'shoulderR', 'shoulderL', 'elbowR', 'elbowL', 'wristR', 'wristL', 'kneeR', 'kneeL', 'ankleR', 'ankleL'].map((k) => J[k]).filter(finite);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const r = (J.headR || 20) * 1.35;
  if (finite(J.head)) pts.push([J.head[0] - r, J.head[1] - r], [J.head[0] + r, J.head[1] + r]);
  for (const p of pts) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
  if (!Number.isFinite(x0)) return null;
  return { bbox: [x0, y0, x1, y1] };
}

/** The glass glare of a cel drawn over the figure frozen inside it (the cel itself is drawn under the figure). */
function glassGlare(ctx, R, alpha = 1) {
  if (!R) return;
  ctx.save();
  ctx.beginPath(); ctx.rect(R.x, R.y, R.w, R.h); ctx.clip();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = 'rgba(220,248,255,0.16)';
  ctx.fillRect(R.x, R.y, R.w, R.h);
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.beginPath(); ctx.moveTo(R.x + R.w * 0.55, R.y); ctx.lineTo(R.x + R.w * 0.72, R.y); ctx.lineTo(R.x + R.w * 0.42, R.y + R.h); ctx.lineTo(R.x + R.w * 0.25, R.y + R.h); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(R.x + R.w * 0.78, R.y); ctx.lineTo(R.x + R.w * 0.82, R.y); ctx.lineTo(R.x + R.w * 0.52, R.y + R.h); ctx.lineTo(R.x + R.w * 0.48, R.y + R.h); ctx.closePath(); ctx.fill();
  ctx.restore();
}

/** Rubble raining from above onto the ground line (closed form). */
function rubbleRain(ctx, t, t0, { x0, x1, top, ground, n = 14, seed = 1, size = 20, colors = ROCK, spread = 0.5 }) {
  const dt = t - t0;
  if (dt < 0) return;
  for (let i = 0; i < n; i++) {
    const delay = H(seed, i, 1) * spread, tt = dt - delay;
    if (tt < 0) continue;
    const x = lerp(x0, x1, H(seed, i, 2)), vy = 200 + 300 * H(seed, i, 3), g = 2600;
    const yFall = top + vy * tt + 0.5 * g * tt * tt;
    const r = size * (0.45 + H(seed, i, 4));
    const y = Math.min(yFall, ground - r * 0.4);
    const rot = H(seed, i, 5) * TAU + (y < ground - r * 0.5 ? tt * 6 * SG(seed, i, 6) : 0);
    K.rock(ctx, x, y, r, { seed: seed * 31 + i, rot, fill: colors[i % colors.length], shade: K.shadeHex(colors[i % colors.length], 0.62) });
  }
}

// ---- shared staging
const LEAP_UP = () => pose('jump', { lean: -0.25, head: 0.05, sR: 2.0, eR: 1.0, sL: 1.6, eL: 1.3, hR: 1.3, kR: 1.7, hL: 0.7, kL: 1.2, aR: 0.6, aL: 0.6, windY: 0.8, expr: 'shocked' });
/** Deku's frozen mid-motion pose: springing up and back, arms coming up into his guard. */
const FROZEN = () => pose('jump', { rot: -0.18, lean: -0.32, bend: -0.1, head: 0.12, headTurn: 0.62, sR: 1.55, eR: 1.75, sL: 1.25, eL: 1.95, wR: 0.1,
  handR: 'fist', handL: 'fist', hR: 1.35, kR: 1.75, hL: 0.55, kL: 1.1, aR: 0.6, aL: 0.7, windY: 0.6, expr: 'shocked' });
/** The same leap with the gauntlets snapped up in front of his face (S30, on the clang). */
const GUARD_AIR = () => lerpPose(FROZEN(), pose('block'), 0.0) && { ...FROZEN(), sR: 1.25, eR: 2.05, wR: 0.1, sL: 1.35, eL: 2.15, zR: [1, 1.1, 1.1], zL: [-1, 1.05, 1.05], expr: 'determined' };
/** Deku smashed down: back first, arms still crossed, cape streaming up. */
const FALLING = (spin = 0) => ({ ...pose('knockdown'), rot: -1.05 - spin, sR: 1.25, eR: 2.05, sL: 1.35, eL: 2.15, handR: 'fist', handL: 'fist', zR: [1, 1.1, 1.1], zL: [-1, 1.05, 1.05], hR: 0.9, kR: 1.2, hL: 0.4, kL: 0.7, windX: 0, windY: -1.4, expr: 'hurt' });
/** Out cold in the crater: on his back, arms flung out. */
const DEKU_DOWN = () => pose('lying', { sR: 0.15, eR: 0.3, sL: 2.75, eL: 0.35, hR: 0.25, kR: 0.5, hL: 0.05, kL: 0.15, handR: 'open', handL: 'open', expr: 'hurt' });
/** Bakugo face-first: arms along the ground, no arm propping him up. */
const BAKU_DOWN = () => pose('faceDown', { sR: 0.15, eR: 0.25, sL: 2.85, eL: 0.3, handR: 'open', handL: 'open', expr: 'hurt' });

// ============================================================================================ S28
// Cut on the afterimage cue (the first frame) from S27's orbit to the same trap, level and tighter: Levi perched on
// the wrecked car (left), Mikasa blades out (right, behind), Deku in the middle, the letterbox still in. Naoya
// crosses the gap in 24-fps stutters and is suddenly face to face with Deku; the camera snaps in. On the crackle:
// a close two-shot, Naoya looming down into Deku's face, Danger Sense screaming in white jagged bolts across the
// whole frame behind them; the first two frames are a negative.

const S28 = { deku: [0, 12], nFrom: [2.48, 10.68], nTo: [0.9, 12.15], car: [-4.26, 11.02], mikasa: [3.69, 14.05] };   // S27's last layout

function s28(g, t, F, P, S) {
  const aftT = cue(P, 'afterimage', 0) ?? S.t0, senseT = cue(P, 'crackle', 0) ?? S.t0 + 0.4;
  if (!reached(t, senseT)) s28Street(g, t, P, S, aftT, senseT);
  else s28Close(g, t, P, S, senseT);
}

function s28Street(g, t, P, S, aftT, senseT) {
  const { ctx } = g;
  const bo = boilOf(t);
  const arriveT = aftT + 0.25;
  const snap = outCubic(clamp((t - arriveT + 0.04) / 0.16));
  const cam = camAt(lerp(925, 990, snap), lerp(688, 676, snap), lerp(1.95, 2.5, snap));
  const V = city.view(ctx, 'wide_boulevard', { cam: shaken(cam, jolt(t, arriveT, 7, 0.1, 3)), t, seed: SEED });
  const G = (p) => V.ground3(p[0], p[1]);
  const dF = G(S28.deku), cF = G(S28.car), mF = G(S28.mikasa), n0 = G(S28.nFrom), n1 = G(S28.nTo);
  const sD = V.scaleAt(dF[1]), sC = V.scaleAt(cF[1]);
  const wind = [-0.5, -0.15];

  ctx.save();
  V.apply(ctx);
  // farthest first: Mikasa, Deku, the car with Levi on its roof, Naoya
  drawFighter(ctx, 'mikasa', pose('bladeStance', { lookX: 0.6 }), { x: mF[0], y: mF[1], scale: V.scaleAt(mF[1]), facing: -1, t, boil: bo, wind, dirt: 0.45, expression: 'determined' });
  const DA = deku(ctx, pose('stance', { turn: 0.35, headTurn: 0.45, lookX: 0.6 }), { x: dF[0], y: dF[1], scale: sD, dirt: 0.45, sweat: 0.8, glowEyes: 0.8, t, boil: bo, wind,
    expression: t < arriveT ? 'determined' : 'shocked' });
  cowl(ctx, DA, t, { level: 0.68, seed: 28 });
  city.car(ctx, cF[0], cF[1], sC * 4.7, { dir: 1, color: '#6E3A44', crush: 0.12, t, seed: 225 });
  const roof = V.project(S28.car[0], 1.45 * (1 - 0.55 * 0.12 / 0.9), S28.car[1]);
  drawFighter(ctx, 'levi', pose('perch', { lookX: 0.7, headTurn: 0.75 }), { x: roof[0], y: roof[1], scale: sC, facing: 1, t, boil: bo, wind: [-0.45, -0.15], expression: 'annoyed' });

  // Naoya: gone from where he stood in 24-fps steps, suddenly right in front of Deku
  const stateAt = (tt) => {
    const u = clamp((tt - aftT) / (arriveT - aftT));
    const e = u ** 0.8, p = mixP(n0, n1, e), s = V.scaleAt(p[1]);
    const hop = Math.sin(Math.PI * e) * 140 * s;
    return { p: [p[0], p[1] - hop], pose: u < 0.85 ? pose('dash') : pose('sleeves', { lean: 0.3, head: 0.25, neck: 0.12, headTurn: 0.75, lookY: 0.3 }), expr: 'smirk' };
  };
  naoyaStepped(ctx, t, aftT, arriveT, stateAt, { scale: V.scaleAt(n1[1]), anchor: 'feet', facing: -1, boil: bo, wind: [-1.0, -0.2], ...NAO }, { n: 4, alpha: 0.7 });
  dustBurst(ctx, t, arriveT, n1[0] - 6, n1[1], 70 * sD / 0.15, { seed: 281, life: 0.7, alpha: 0.75 });
  ctx.restore();
  V.front(ctx);

  // the stutter: streaks along his path, a cyan tick on the first frame
  const a0 = V.toScreen(n0[0], n0[1]), a1 = V.toScreen(n1[0], n1[1]);
  const ang = Math.atan2(a1[1] - a0[1], a1[0] - a0[0]);
  K.speedStreaks(ctx, { angle: ang, n: 24, color: '#DDFBFF', alpha: 0.4 * bell(t, aftT + 0.1, 0.05, 0.2), seed: 28, t, speed: 3000, w: SW, h: SH, thick: 4 });
  if (fIn(t, aftT) === 0) wash(ctx, '#CFF6FF', 0.2);
  ash(ctx, t, 28, 0.8);
  letterbox(ctx, 0.5);
}

function s28Close(g, t, P, S, senseT) {
  const { ctx } = g;
  const u = t - senseT, len = Math.max(0.3, S.t1 - senseT);
  const bo = boilOf(t);
  const push = smooth(u / len);
  // a subjective beat: a dark violet field streaking out from Deku's eyes
  FX.speedBackground(ctx, { t, angle: Math.PI, colors: ['#0C0818', '#25123A', '#5C1D45'], speed: 1300, seed: 7, lines: 0.7 });
  const dk = { x: 530, y: 700, r: 250 }, nk = { x: 1440, y: 470, r: 300 };
  const eyeAt = [dk.x + 80, dk.y - 45];
  const z = 1 + 0.07 * push, d = jolt(t, senseT, 16, 0.09, 5);
  const view = (c) => { c.translate(eyeAt[0] + d[0], eyeAt[1] + d[1]); c.scale(z, z); c.translate(-eyeAt[0], -eyeAt[1]); };
  K.concentrationLines(ctx, { cx: eyeAt[0], cy: eyeAt[1], n: 110, inner: 520, outer: 2400, color: '#F2E9FF', alpha: 0.22, seed: 9, boil: Math.floor(t * 15) });
  // Danger Sense everywhere: jagged bolts across the whole frame, behind the faces
  senseBolts(ctx, eyeAt[0] + 60, eyeAt[1] - 80, { t, t0: senseT, dur: 1.05, n: 24, inner: 330, outer: 2200, seed: 12 });

  ctx.save();
  view(ctx);
  const halo = [];
  for (let i = 0; i < 9; i++) { const a = Math.PI * (0.95 + 1.1 * i / 8); halo.push([dk.x + Math.cos(a) * dk.r * 1.25, dk.y - dk.r * 0.35 + Math.sin(a) * dk.r * 1.25]); }
  FX.cowlLightning(ctx, halo, { t, seed: 30, level: 0.7, width: 0.8 });
  const fd = { ...HERO, turn: 0.5, look: [0.9, -0.35], tilt: 0.06, expression: 'shocked', sweat: 0.9, dirt: 0.45, t, boil: bo, wind: [-0.6, -0.2], glowEyes: 0.35 };
  drawFace(ctx, 'deku', dk.x, dk.y, dk.r, fd);
  FX.dangerSense(ctx, dk.x + 10, dk.y - dk.r * 0.5, dk.r * 1.05, { t, t0: senseT, n: 10, seed: 4, dur: 1.0 });
  // Naoya leaning down into his face, nearer the camera: smug, unhurried
  const lean = smooth(u / 1.0);
  const fn = { turn: -0.5, look: [-1, 0.4], tilt: -0.2 - 0.05 * lean, expression: 'smirk', t, boil: bo, wind: [-0.4, -0.1] };
  const nx = nk.x - 30 * lean, ny = nk.y + 15 * lean;
  drawFace(ctx, 'naoya', nx, ny, nk.r, fn);
  ctx.restore();

  glow(ctx, eyeAt[0], eyeAt[1], 130 * (0.6 + 0.4 * Math.sin(t * 31) ** 2), '#5CFF8A', 0.35 * bell(t, senseT + 0.05, 0.05, 0.6));
  ash(ctx, t, 29, 0.6, 30);
  // frames 0-1: the negative flash of the threat
  impactBW(ctx, t, senseT, { at: eyeAt, seed: 31, frames: 2, neg: [true, true], inner: 300, n: 44 }, (ink) => {
    senseBolts(ctx, eyeAt[0] + 60, eyeAt[1] - 80, { t, t0: senseT, dur: 1.05, n: 24, inner: 330, outer: 2200, seed: 12, color: ink, ink: INK, width: 0.8 });
    ctx.save();
    view(ctx);
    drawFace(ctx, 'deku', dk.x, dk.y, dk.r, { ...fd, silhouette: ink });
    drawFace(ctx, 'naoya', nx, ny, nk.r, { ...fn, silhouette: ink });
    ctx.restore();
  });
}

// ============================================================================================ S29
// Side on, by the storefronts. Deku crouches and springs up and back; on the step Naoya vanishes and keeps pace
// beside him in the air in 24-fps steps ("Keep up."), reaching out; on the freeze cue his palm meets Deku's
// forehead and Deku stops dead in a flat cel: thick ink, flat fills, a film border with sprocket holes, a white
// flash and a film strip racing behind. Naoya drops away; the cel hangs in the air while the world moves on.

const S29 = { deku: [700, 930], naoya: [905, 930], scale: 0.3 };

/** Naoya hanging in the air at Deku's side, reaching: leaning in, legs folded and trailing, the free arm swept back. */
const NAO_AIR = () => pose('palmTouch', { air: 1, lift: 0, rot: 0.12, lean: 0.32, head: 0.12, hR: 1.0, kR: 1.45, aR: 0.5, hL: -0.3, kL: 1.2, aL: 0.6,
  sL: -0.9, eL: 0.65, handL: 'open', windX: -0.7, windY: 0.4 });

/** Deku's leap in S29: {p: pelvis, pose} at time tt. */
function s29Deku(T0, fzT, tt) {
  const sc = S29.scale;
  const st = joints('deku', pose('stance'), { x: S29.deku[0], y: S29.deku[1], scale: sc }).pelvis;
  const cr = joints('deku', pose('crouch'), { x: S29.deku[0] - 10, y: S29.deku[1], scale: sc }).pelvis;
  const tC = T0 + 0.13, tL = T0 + 0.2;
  const apex = [cr[0] - 175, cr[1] - 560];
  if (tt < tC) return { p: mixP(st, cr, smooth((tt - T0) / (tC - T0))), pose: lerpPose(pose('stance'), pose('crouch', { expr: 'shocked' }), smooth((tt - T0) / (tC - T0))) };
  if (tt < tL) {
    const k = (tt - tC) / (tL - tC);
    return { p: [lerp(cr[0], cr[0] - 25, k), cr[1] - 90 * inCubic(k)], pose: lerpPose(pose('crouch', { expr: 'shocked' }), LEAP_UP(), smooth(k)) };
  }
  const k = clamp((tt - tL) / (fzT - tL));
  const y = lerp(cr[1] - 90, apex[1], 1 - (1 - k) ** 2);
  return { p: [lerp(cr[0] - 25, apex[0], k), y], pose: lerpPose(LEAP_UP(), FROZEN(), smooth(k / 0.9)) };
}

function s29(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0, u = t - T0;
  const fzT = cue(P, 'freeze', 0) ?? T0 + 0.8;
  const bo = boilOf(t), sc = S29.scale;
  const frozen = reached(t, fzT);
  const tD = frozen ? fzT : t;                    // Deku's clock stops dead at the freeze
  const D = s29Deku(T0, fzT, tD);
  const Dfz = s29Deku(T0, fzT, fzT);

  // camera: follows the leap up, holds on the cel; ticks at 12 fps for a beat after the freeze (projector)
  const tc = t >= fzT && t < fzT + 0.4 ? fzT + Math.floor((t - fzT) * 12) / 12 : t;
  const fol = smooth((tc - T0 - 0.15) / 0.5);
  const Dc = s29Deku(T0, fzT, Math.min(tc, fzT));
  const zoom = lerp(1.62, 1.42, fol) + 0.1 * smooth((tc - fzT) / (S.t1 - fzT)) + 0.05 * bell(tc, fzT + 0.04, 0.04, 0.25);
  const cam = camAt(lerp(800, Dc.p[0] + 150, fol), lerp(745, Dc.p[1] + 15, fol), zoom, 0.02 * smooth((tc - fzT) / 0.8));
  const V = city.view(ctx, 'street_side', { cam: shaken(cam, sumJ(jolt(t, T0 + 0.2, 7, 0.12, 2), jolt(t, fzT, 10, 0.12, 4))), t, seed: SEED });

  // a film strip racing behind the frozen cel
  const cS = V.toScreen(Dfz.p[0], Dfz.p[1] - 40);
  const fa = frozen ? bell(t, fzT + 0.15, 0.12, 0.45) : 0;
  if (fa > 0.01) FX.filmStrip(ctx, { t, y: cS[1], angle: -0.12, h: 210, alpha: 0.85 * fa, speed: 3400, seed: 291, dir: -1 });

  ctx.save();
  V.apply(ctx);
  // the take-off: cracked pavement and a dust kick where he left the ground
  const tL = T0 + 0.2;
  if (t >= tL) {
    K.groundCracks(ctx, S29.deku[0] - 10, S29.deku[1] + 4, 120, { seed: 292, n: 7, grow: outCubic((t - tL) / 0.12), squash: 0.22, width: 4 });
    dustBurst(ctx, t, tL, S29.deku[0] - 20, S29.deku[1], 110, { seed: 293, life: 1.2, alpha: 0.8 });
    groundRing(ctx, t, tL, S29.deku[0] - 10, S29.deku[1], 30, 300, { dur: 0.3, squash: 0.2, width: 14 });
  }

  // Deku: live, then the flat frozen cel
  const dOpt = { x: D.p[0], y: D.p[1], anchor: 'pelvis', scale: sc, dirt: 0.45, sweat: 0.7, glowEyes: frozen ? 0 : 0.6, t: tD, boil: frozen ? boilOf(fzT) : bo,
    wind: frozen ? [-0.3, 0.9] : [-0.4, 0.9 * fol] };
  const cel = frozen ? celRect(poseBox('deku', Dfz.pose, { x: Dfz.p[0], y: Dfz.p[1], anchor: 'pelvis', scale: sc }), 38) : null;
  if (cel) FX.celFrame(ctx, cel, { t, t0: fzT, seed: 29 });
  const DA = deku(ctx, D.pose, frozen ? { ...dOpt, flat: true } : dOpt);
  if (cel) glassGlare(ctx, cel, clamp((t - fzT) / 0.14));
  if (!frozen) cowl(ctx, DA, t, { level: 0.6, seed: 29 });

  // Naoya: still, then 24-fps steps up beside Deku, palm out; after the touch he steps down and away
  const nStand = joints('naoya', pose('sleeves'), { x: S29.naoya[0], y: S29.naoya[1], scale: sc, facing: -1 }).pelvis;
  const tA = T0 + 0.17, tB = fzT - 0.02, tOff = fzT + 0.22, tGone = fzT + 0.5;
  const touchPt = (() => { const A = joints('deku', Dfz.pose, { x: Dfz.p[0], y: Dfz.p[1], anchor: 'pelvis', scale: sc }); return [A.head[0] + A.headR * 0.75, A.head[1] - A.headR * 0.35]; })();
  const beside = (tt) => { const d = s29Deku(T0, fzT, Math.min(tt, fzT)); return [d.p[0] + 215, d.p[1] + 70]; };
  const stateAt = (tt) => {
    if (tt < tA) return { p: nStand, pose: pose('sleeves'), expr: 'smirk' };
    if (tt <= tB + 1e-6) {
      const k = clamp((tt - tA) / (T0 + 0.42 - tA));
      const p = k < 1 ? mixP(nStand, beside(T0 + 0.42), outCubic(k)) : beside(tt);
      const reachK = smooth((tt - T0 - 0.45) / (fzT - T0 - 0.45));
      const base = lerpPose(pose('dash', { air: 1, lift: 0 }), NAO_AIR(), smooth(k));
      const ps = reachK > 0 ? reach(base, 'handR', mixP(add(touchPt, [140, 40]), touchPt, reachK), { who: 'naoya', x: p[0], y: p[1], scale: sc, facing: -1, anchor: 'pelvis', palm: true }) : base;
      return { p, pose: ps, expr: 'smirk' };
    }
    // the touch is held a moment, then he steps down and out of the frame
    const p1 = beside(fzT);
    const k = clamp((tt - tOff) / (tGone - tOff));
    const p = [lerp(p1[0], p1[0] + 420, k), lerp(p1[1], S29.naoya[1] + 60, k * k)];
    const held = reach(NAO_AIR(), 'handR', touchPt, { who: 'naoya', x: p1[0], y: p1[1], scale: sc, facing: -1, anchor: 'pelvis', palm: true });
    return { p, pose: lerpPose(held, pose('dash', { air: 1, lift: 0 }), smooth(k * 2)), expr: 'smirk' };
  };
  let NA = null;
  if (t < tGone + 0.2) {
    const stepping = t >= tA && t < tGone + 0.12;
    NA = stepping && !(t >= tB && t < tOff)
      ? naoyaStepped(ctx, t, t < tB ? tA : tOff, t < tB ? tB : tGone, stateAt, { scale: sc, facing: -1, boil: bo, wind: [0.6, 0.5], ...NAO }, { n: 3 })
      : drawFighter(ctx, 'naoya', stateAt(t).pose, { x: stateAt(t).p[0], y: stateAt(t).p[1], anchor: 'pelvis', scale: sc, facing: -1, t, boil: bo, wind: [0.6, 0.5], ...NAO, expression: 'smirk' });
  }
  // the touch: a ring of cyan light at the palm
  if (frozen && t < fzT + 0.35) {
    const k = (t - fzT) / 0.35;
    K.shockRing(ctx, touchPt[0], touchPt[1], 10 + 120 * outCubic(k), { width: 10 * (1 - k), color: '#CFF6FF', alpha: 1 - k, halo: 0.4 });
  }
  ctx.restore();
  V.front(ctx);

  if (frozen) FX.impactFlash(ctx, { t, t0: fzT, color: '#E8FBFF', dur: 0.12, alpha: 0.55 });
  if (!frozen) K.speedStreaks(ctx, { angle: -Math.PI / 2 - 0.25, n: 22, color: '#FFFFFF', alpha: 0.22 * bell(t, T0 + 0.35, 0.15, 0.3), seed: 29, t, speed: 2600, w: SW, h: SH, thick: 3 });
  ash(ctx, t, 30, 0.75);
  // "Keep up.": the balloon stays put by the cel; its tail follows Naoya until the touch, then stays on that spot
  const touchHead = (() => { const st = stateAt(tB); return joints('naoya', st.pose, { x: st.p[0], y: st.p[1], anchor: 'pelvis', scale: sc, facing: -1 }).head; })();
  const nh = t < tB && NA && NA.head ? scr(V, NA.head) : scr(V, touchHead);
  drawLines(g, t, P, S, { naoya: nh }, { sayAt: { naoya: [clamp(cS[0] + 520, 400, 1600), clamp(cS[1] - 300, 150, 400)] } });
  void u;
}

// ============================================================================================ S30
// Mid-air between the towers, the cel hanging in the gap. On the zip Levi and Mikasa fire their hooks into the
// tower faces and swing in from both sides on pendulum arcs trailing gas; they wind up at the cel (a held beat) and
// cross their blades through it: two white arcs, an X. On the clang Danger Sense flares and Deku's gauntlets snap
// up, sparks fly and the cel cracks; on the shatter (three impact frames) it bursts into shards and the blow
// smashes him down. Slow motion as he tumbles back among the shards, then real time snaps back and he drops out.

const S30 = { cel: [842, 470], scale: 0.36 };

/** S30's slow motion: the shot's clock, slowed to 0.22x just after the shatter, then ramping back to speed. */
function warp30(t, tS) {
  const a = tS + 0.1, b = tS + 1.0, c = tS + 1.25, slow = 0.22, fast = 1.3;
  if (t <= a) return t;
  if (t <= b) return a + slow * (t - a);
  const wb = a + slow * (b - a);
  if (t <= c) { const d = t - b; return wb + slow * d + 0.5 * ((fast - slow) / (c - b)) * d * d; }
  return wb + slow * (c - b) + 0.5 * (fast - slow) * (c - b) + fast * (t - c);
}

function s30(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0;
  const zipT = cue(P, 'zip', 0) ?? T0, sl1 = cue(P, 'slash', 0) ?? T0 + 1.2, sl2 = cue(P, 'slash', 1) ?? T0 + 1.3;
  const clangT = cue(P, 'clang', 0) ?? T0 + 1.4, shT = cue(P, 'shatter', 0) ?? T0 + 1.6;
  const tw = warp30(t, shT);
  const tau = tw - shT;                                       // warped seconds since the shatter
  const bo = boilOf(tw), sc = S30.scale;
  const C = S30.cel;
  const broken = reached(t, shT), clanged = reached(t, clangT);

  // Deku after the shatter: smashed down, tumbling back
  const fallP = (tt) => [C[0] - 30 * tt, C[1] + 40 + 520 * tt + 0.5 * 2400 * tt * tt];
  const dP = broken ? fallP(Math.max(0, tau)) : [C[0], C[1] + 40];
  const dO = { x: C[0], y: C[1] + 40, anchor: 'pelvis', scale: sc };
  const cel = celRect(poseBox('deku', FROZEN(), dO), 36);
  const Jg = joints('deku', GUARD_AIR(), dO);
  const G0 = finite(Jg.wristR) && finite(Jg.wristL) ? mixP(Jg.wristR, Jg.wristL, 0.5) : [C[0] + 20, C[1] - 60];

  // camera: wide on the cel, pushing in through the swing, a snap-zoom on the clang, then following the fall
  const push = smooth((t - zipT) / (sl1 - zipT));
  const follow = broken ? smooth(tau / 0.5) : 0;
  const zoom = lerp(1.0, 1.3, push) + 0.08 * bell(t, clangT + 0.03, 0.04, 0.3) - 0.1 * follow;
  const cy = lerp(C[1] + 20, dP[1] - 20, follow);
  const cam = camAt(lerp(C[0] + 10, C[0], push), cy, zoom, broken ? 0.07 * smooth(tau / 0.9) : 0);
  const d = sumJ(jolt(t, clangT, 10, 0.1, 6), jolt(t, shT, 22, 0.16, 7));
  const V = city.view(ctx, 'sky_between', { cam: shaken(cam, d), t, seed: SEED });

  // the tower faces either side of the gap, and the hooks high on them
  const faces = V.faces || [];
  let fL = null, fR = null;
  for (const f of faces) {
    if (f.side === 'right' && f.x < C[0] && (!fL || f.x > fL.x)) fL = f;
    if (f.side === 'left' && f.x > C[0] && (!fR || f.x < fR.x)) fR = f;
  }
  const hookL = fL ? V.anchorOn(fL, C[1] - 620) : [C[0] - 610, C[1] - 620];
  const hookR = fR ? V.anchorOn(fR, C[1] - 580) : [C[0] + 610, C[1] - 580];

  // pendulum swings onto the cel's flanks, then the lunge: blades reach in, the bodies stay outside the cel
  const endL = [C[0] - 330, C[1] + 30], endR = [C[0] + 330, C[1] + 30];
  const swing = (hook, end, th0, tA, tB) => {
    const R = dist(hook, end), th1 = Math.atan2(end[0] - hook[0], end[1] - hook[1]);
    return (tt) => {
      const k = smooth((tt - tA) / (tB - tA)), th = lerp(th0, th1, k);
      return [hook[0] + R * Math.sin(th), hook[1] + R * Math.cos(th)];
    };
  };
  const pathL = swing(hookL, endL, -0.9, zipT + 0.06, sl1 - 0.06);
  const pathR = swing(hookR, endR, 0.9, zipT + 0.12, sl2 - 0.06);
  const strike = (end, dir, tS, tt) => {                     // the lunge on the strike, then the rebound up and out
    if (tt < tS - 0.06) return null;
    const k = clamp((tt - tS + 0.06) / 0.12);
    const p = [end[0] + dir * 120 * outCubic(k), end[1] - 10 * k];
    if (tt < shT) return p;
    const s = Math.max(0, tw - shT);
    return [p[0] - dir * (650 * s - 200 * s * s), p[1] - (620 * s - 380 * s * s)];
  };
  const lvP = strike(endL, 1, sl1, t) || pathL(t), mkP = strike(endR, -1, sl2, t) || pathR(t);

  ctx.save();
  V.apply(ctx);
  // gas: a burst as each swing starts, another to drive the dive
  gasTrail(ctx, t, zipT + 0.08, zipT + 0.5, (tt) => add(pathL(tt), [-sc * 80, -sc * 20]), { seed: 301, size: 0.6, every: 0.2 });
  gasTrail(ctx, t, zipT + 0.14, zipT + 0.56, (tt) => add(pathR(tt), [sc * 80, -sc * 20]), { seed: 302, size: 0.6, every: 0.2 });
  for (const [P0, tS, dir, sd] of [[pathL(sl1 - 0.3), sl1 - 0.3, Math.PI + 0.3, 303], [pathR(sl2 - 0.3), sl2 - 0.3, -0.3, 304]]) {
    FX.gasPuff(ctx, P0[0] - Math.cos(dir) * -30, P0[1], { t, t0: tS, dir, seed: sd, size: 1.3 });
  }

  // the cel, then Deku in it: frozen flat; on the clang his gauntlets snap up and colour floods back; then the fall
  if (!broken) FX.celFrame(ctx, cel, { t, t0: T0 - 2, seed: 29 });
  let DA;
  if (!clanged) {
    DA = deku(ctx, FROZEN(), { ...dO, dirt: 0.45, t: shT - 2.4, boil: 3, wind: [-0.3, 0.9], flat: true });
  } else if (!broken) {
    const k = clamp((t - clangT) / (2 / FPS));
    DA = deku(ctx, lerpPose(FROZEN(), GUARD_AIR(), k), { ...dO, dirt: 0.45, t, boil: bo, wind: [-0.3, 0.9], glowEyes: 1, expression: 'determined' });
  } else {
    const spin = 0.9 * smooth(tau / 0.8);
    DA = deku(ctx, FALLING(spin - 0.5), { x: dP[0], y: dP[1], anchor: 'pelvis', scale: sc, dirt: 0.5, t: tw, boil: bo, wind: [0.2, -1.6], expression: 'hurt' });
  }
  const guard = clanged && !broken && DA && finite(DA.handR) && finite(DA.handL) ? mixP(DA.handR, DA.handL, 0.5) : G0;
  if (!broken) {
    glassGlare(ctx, cel, 0.6);
    const ck = clamp((t - clangT - 2 / FPS) / (shT - clangT - 2 / FPS));          // the cracks own the run-up to the shatter
    if (ck > 0) celCracks(ctx, cel, guard[0], guard[1], outCubic(ck), 303);
  } else {
    FX.celFrame(ctx, cel, { t: tw, t0: T0 - 2, shatterT: shT, seed: 29, hit: guard });
  }
  // Danger Sense flickers two frames before the clang (why the gauntlets come up), small beside the slash
  if (reached(t, clangT - 2 / FPS) && !broken && DA) FX.dangerSense(ctx, DA.head[0], DA.head[1] - DA.headR * 0.3, DA.headR * 1.7, { t, t0: clangT - 2 / FPS, n: 8, seed: 30, dur: 0.4 });
  if (reached(t, clangT + 0.1)) cowl(ctx, DA, tw, { level: broken ? 0.35 : 0.5, seed: 31, alpha: broken ? 1 - smooth(tau / 0.5) : 1 });

  // Levi (from the left) and Mikasa (from the right)
  const flip = (k) => pose('odmSwing', { rot: -0.6 - 2.2 * k });
  const lPose = poseAt([[zipT, pose('odmSwing')], [sl1 - 0.3, pose('odmSwing', { rot: -0.15 })], [sl1 - 0.06, pose('slashB', { air: 1, lift: 0, rot: 0.1 }), outCubic],
    [sl1 + 2 / FPS, pose('xSlash', { rot: 0.3 }), outCubic], [shT, pose('xSlash', { rot: 0.4 })], [shT + 0.12, flip(0)], [shT + 0.7, flip(1)]], tw);
  const mPose = poseAt([[zipT, pose('odmSwing')], [sl2 - 0.3, pose('odmSwing', { rot: -0.15 })], [sl2 - 0.06, pose('slashB', { air: 1, lift: 0, rot: 0.1 }), outCubic],
    [sl2 + 2 / FPS, pose('xSlash', { rot: 0.3 }), outCubic], [shT, pose('xSlash', { rot: 0.4 })], [shT + 0.12, flip(0)], [shT + 0.7, flip(1)]], tw);
  const smear = (who, ps, P0, tS, facing) => {                // motion smears on the strike frames
    const f = fIn(t, tS);
    if (f < 0 || f > 2) return;
    for (let k = 3; k >= 1; k--) {
      const q = add(P0, [-facing * 38 * k, -8 * k]);
      drawFighter(ctx, who, ps, { x: q[0], y: q[1], anchor: 'pelvis', scale: sc, facing, t, colors: duotone('#1A1430', '#F4F0FF'), alpha: 0.24 * (1 - k / 4) });
    }
  };
  smear('levi', lPose, lvP, sl1, 1);
  smear('mikasa', mPose, mkP, sl2, -1);
  const LA = drawFighter(ctx, 'levi', lPose, { x: lvP[0], y: lvP[1], anchor: 'pelvis', scale: sc, facing: 1, t: tw, boil: bo, wind: [-0.9, 0.2], expression: t < sl1 ? 'focused' : 'shout' });
  const MA = drawFighter(ctx, 'mikasa', mPose, { x: mkP[0], y: mkP[1], anchor: 'pelvis', scale: sc, facing: -1, t: tw, boil: bo, wind: [0.35, -0.1], dirt: 0.45, expression: t < sl2 ? 'determined' : 'angry' });
  if (!broken) {
    if (LA && LA.wireR) FX.odmWire(ctx, LA.wireR[0], LA.wireR[1], hookL[0], hookL[1], { t, t0: zipT, width: 2.6, seed: 304 });
    if (MA && MA.wireR) FX.odmWire(ctx, MA.wireR[0], MA.wireR[1], hookR[0], hookR[1], { t, t0: zipT + 0.06, width: 2.6, seed: 305 });
  }

  // the X: two white arcs crossing through the cel at his guard
  const aL = arcThrough([G0[0] - 330, G0[1] - 300], [G0[0] + 280, G0[1] + 270], -0.14);
  const aM = arcThrough([G0[0] + 330, G0[1] - 300], [G0[0] - 280, G0[1] + 270], 0.14);
  // in turn: Levi's arc, then Mikasa's, each gone before the next beat
  FX.slashArc(ctx, aL.cx, aL.cy, aL.r, aL.a0, aL.a1, { t: tw, t0: sl1, width: 50, life: 0.2 });
  FX.slashArc(ctx, aM.cx, aM.cy, aM.r, aM.a0, aM.a1, { t: tw, t0: sl2, width: 50, life: 0.16, edge: '#FFB3BA' });
  // sparks off the gauntlets
  FX.metalSparks(ctx, guard[0], guard[1], { t: tw, t0: clangT, n: 28, seed: 306, dir: -Math.PI / 2, spread: 3.4, speed: 1300, size: 1.2, life: 0.3 });
  // the X burned on the air where the blades met, fading in the slow motion
  if (clanged) {
    const xa = broken ? 0.3 * (1 - smooth(tau / 0.32)) : lerp(1, 0.3, smooth((t - clangT) / 0.12));   // the hit, then a faint scar
    if (xa > 0.01) {
      ctx.save();
      ctx.globalAlpha *= xa;
      ctx.lineCap = 'round';
      for (const sgn of [1, -1]) {
        const a = [G0[0] - 210 * sgn, G0[1] - 210], b = [G0[0] + 210 * sgn, G0[1] + 200];
        ctx.strokeStyle = FX.rgba('#DFF6FF', 0.55); ctx.lineWidth = 26; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
        ctx.strokeStyle = PAPER; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      }
      ctx.restore();
    }
  }
  ctx.restore();
  V.front(ctx);

  const gS = V.toScreen(guard[0], guard[1]);
  if (clanged && !broken) glow(ctx, gS[0], gS[1], 240, '#FFFFFF', 0.6 * Math.exp(-(t - clangT) / 0.07));
  if (broken && tau > 0.02) K.speedStreaks(ctx, { angle: -Math.PI / 2, n: 26, color: '#FFFFFF', alpha: 0.3 * smooth((t - shT - 1.0) / 0.2), seed: 308, t, speed: 3200, w: SW, h: SH, thick: 4 });
  if (!broken) K.speedStreaks(ctx, { angle: 0, n: 20, color: '#FFFFFF', alpha: 0.18 * bell(t, sl1 - 0.4, 0.4, 0.2), seed: 309, t, speed: 2400, w: SW, h: SH, thick: 3 });
  ash(ctx, tw, 31, 0.7, 34);

  // the shatter: white, negative, white
  impactBW(ctx, t, shT, { at: gS, seed: 41, frames: 3, neg: [false, true, false], inner: 220, n: 60 }, (ink, paper, f) => {
    V.apply(ctx);
    drawFighter(ctx, 'deku', GUARD_AIR(), { ...dO, y: dO.y + 12 * f, ...HERO, t, silhouette: ink });
    drawFighter(ctx, 'levi', lPose, { x: lvP[0], y: lvP[1], anchor: 'pelvis', scale: sc, facing: 1, t, silhouette: ink });
    drawFighter(ctx, 'mikasa', mPose, { x: mkP[0], y: mkP[1], anchor: 'pelvis', scale: sc, facing: -1, t, silhouette: ink });
    ctx.strokeStyle = ink; ctx.lineCap = 'round';
    for (const sgn of [1, -1]) {
      ctx.lineWidth = 30 - 8 * f;
      ctx.beginPath(); ctx.moveTo(G0[0] - 300 * sgn, G0[1] - 300); ctx.lineTo(G0[0] + 300 * sgn, G0[1] + 290); ctx.stroke();
    }
  });
}

// ============================================================================================ S31
// Looking up the boulevard: Deku plummets out of the sky, back first, arms still crossed, his shadow swelling on the
// asphalt. On the crash three impact frames, then the cut lands in the crater: a dust blast, a shock ring, rubble
// thrown up (and raining back on the debris cue), scraps of his cape flying. The dust thins to show him out cold at
// the bottom of the crater, his cape torn.

const CR = { deku: [880, 772], baku: [1235, 840] };       // the heroes' resting places in the crater view (feet anchor), heads left
const FALL_I = [1008, 990];                                // where he hits the boulevard (wide_boulevard ground3(0.3, 6.2))
const fallCam = (k) => camAt(lerp(975, 1000, k), lerp(600, 760, smooth(k)), lerp(1.0, 1.42, k * k));

function s31(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0;
  const crashT = cue(P, 'crash', 0) ?? T0 + 0.4, debT = cue(P, 'debris', 0) ?? T0 + 0.6;
  const bo = boilOf(t);
  if (!reached(t, crashT)) {
    // ---- the fall
    const k = clamp((t - T0) / Math.max(0.1, crashT - T0));
    const V = city.view(ctx, 'wide_boulevard', { cam: fallCam(k), t, seed: SEED });
    const I = V.ground3(0.3, 6.2), sI = V.scaleAt(I[1]);
    const p = [lerp(I[0] - 90, I[0], k), lerp(I[1] - 900, I[1] - 90 * sI / 0.3, k ** 1.4)];
    ctx.save();
    V.apply(ctx);
    // his shadow swelling on the street
    ctx.fillStyle = `rgba(12,8,22,${(0.15 + 0.55 * k * k).toFixed(3)})`;
    ctx.beginPath(); ctx.ellipse(I[0], I[1], 60 + 220 * k * k, (60 + 220 * k * k) * 0.22, 0, 0, TAU); ctx.fill();
    for (let j = 1; j <= 3; j++) {
      const q = [p[0] - 8 * j, p[1] - 70 * j * (0.4 + k)];
      drawFighter(ctx, 'deku', FALLING(0.4), { x: q[0], y: q[1], anchor: 'pelvis', scale: sI, ...HERO, t, colors: duotone('#1A1430', '#E9FFF1'), alpha: 0.18 * (1 - j / 4) });
    }
    deku(ctx, FALLING(0.4 + 0.15 * k), { x: p[0], y: p[1], anchor: 'pelvis', scale: sI, ...HERO, dirt: 0.45, t, boil: bo, wind: [0.1, -1.8], expression: 'hurt' });
    // the last shards of the cel falling with him
    for (let i = 0; i < 5; i++) {
      const sx = p[0] + SG(311, i, 1) * 220, sy = p[1] - 300 - 300 * H(311, i, 2) + 900 * k;
      K.twinkle(ctx, sx, sy, 14 + 10 * H(311, i, 3), { color: '#FFFFFF', glow: '#BFF4FF', alpha: 0.6 + 0.4 * Math.sin(t * 40 + i), rot: i });
    }
    ctx.restore();
    V.front(ctx);
    K.speedStreaks(ctx, { angle: -Math.PI / 2, n: 30, color: '#FFFFFF', alpha: 0.35, seed: 312, t, speed: 3600, w: SW, h: SH, thick: 5 });
    ash(ctx, t, 32, 0.7);
    return;
  }
  // ---- the crater
  const dt = t - crashT;
  const cam = camAt(960, 645, 1.22 - 0.05 * smooth(dt / 1.2));
  const V = city.view(ctx, 'crater', { cam: shaken(cam, jolt(t, crashT, 24, 0.18, 8)), t, seed: SEED });
  const cr = V.crater || { x: 993, y: 649, rx: 422, floor: 804 };
  const hit = [CR.deku[0] - 140, CR.deku[1] - 15];
  const sD = V.scaleAt(CR.deku[1]);
  ctx.save();
  V.apply(ctx);
  // the hole punched into the crater floor and its dark rim
  ctx.fillStyle = 'rgba(14,9,22,0.5)';
  ctx.beginPath(); ctx.ellipse(hit[0], hit[1] + 6, 230, 46, 0, 0, TAU); ctx.fill();
  K.groundCracks(ctx, hit[0], hit[1] + 6, 330, { seed: 313, n: 9, grow: outCubic(dt / 0.15), squash: 0.24, width: 5 });
  const DA = deku(ctx, DEKU_DOWN(), { x: CR.deku[0], y: CR.deku[1], scale: sD, ...HERO, cape: 'torn', dirt: 0.55, t, boil: bo, wind: [-0.4, -0.15], expression: 'hurt' });
  scraps(ctx, { t, t0: crashT, x: hit[0] + 40, y: hit[1] - 40, n: 8, seed: 314, speed: 520, angle: -Math.PI / 2 - 0.3, spread: 2.2, size: 16, gravity: 420, life: 1.4 });
  K.debris(ctx, { seed: 315, t, t0: crashT, x: hit[0], y: hit[1] - 20, n: 16, speed: 1500, spread: 2.0, angle: -Math.PI / 2, gravity: 2600, size: 26, colors: ['#5A4E68', '#B07A6E', '#4A3E52'], ground: cr.floor + 30 });
  rubbleRain(ctx, t, debT, { x0: hit[0] - 420, x1: hit[0] + 460, top: 120, ground: cr.floor + 24, n: 16, seed: 316, size: 22, spread: 0.6 });
  groundRing(ctx, t, crashT, hit[0], hit[1], 80, 1100, { dur: 0.4, squash: 0.22, width: 22 });
  // the dust blast: billows up and out, then rolls away to a low haze that shows him lying there
  dustBurst(ctx, t, crashT, hit[0], hit[1] - 70, 300, { seed: 317, grow: 0.2, life: 0.95, alpha: 0.97, flat: 0.3 });
  dustBurst(ctx, t, crashT + 0.03, hit[0] - 330, hit[1] - 10, 160, { seed: 318, grow: 0.25, life: 0.85, alpha: 0.9, flat: 0.5 });
  dustBurst(ctx, t, crashT + 0.05, hit[0] + 340, hit[1] - 10, 170, { seed: 319, grow: 0.25, life: 0.9, alpha: 0.9, flat: 0.5 });
  const haze = 0.45 * smooth((dt - 0.25) / 0.3) * (1 - smooth((dt - 0.8) / 0.6));
  if (haze > 0.01) {
    ctx.save();
    ctx.translate(hit[0], hit[1] - 30); ctx.scale(1, 0.2);
    const hz = ctx.createRadialGradient(0, 0, 0, 0, 0, 620);
    hz.addColorStop(0, FX.rgba('#C9AEA6', haze)); hz.addColorStop(0.6, FX.rgba('#BCA19B', haze * 0.6)); hz.addColorStop(1, FX.rgba('#BCA19B', 0));
    ctx.fillStyle = hz; ctx.fillRect(-620, -620, 1240, 1240);
    ctx.restore();
  }
  ctx.restore();
  V.front(ctx);
  const hS = V.toScreen(hit[0], hit[1]);
  const f = fIn(t, crashT);
  if (f >= 3 && f < 10) K.concentrationLines(ctx, { cx: hS[0], cy: hS[1] - 60, n: 120, inner: 360, outer: 2400, color: PAPER, alpha: 0.5 * (1 - (f - 3) / 7), seed: 9, boil: f });
  FX.impactFlash(ctx, { t, t0: crashT + 3 / FPS, color: '#FFE9D0', dur: 0.16, alpha: 0.6 });
  ash(ctx, t, 33, 0.8);
  // three impact frames: the moment he hits, still in the boulevard's framing
  const iS = city.toScreen(fallCam(1), FALL_I[0], FALL_I[1]);
  impactBW(ctx, t, crashT, { at: [iS[0], iS[1] - 40], seed: 51, frames: 3, neg: [false, true, false], inner: 160, n: 64 }, (ink, paper, ff) => {
    ctx.fillStyle = ink;
    ctx.beginPath();
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU, r = (i % 2 ? 150 : 330 + 240 * H(52, i, 1)) * (1 + 0.15 * ff);
      const x = iS[0] + Math.cos(a) * r * 1.6, y = iS[1] + Math.sin(a) * r * 0.55 - 40;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.closePath(); ctx.fill();
    drawFighter(ctx, 'deku', FALLING(0.55), { x: iS[0], y: iS[1] - 120, anchor: 'pelvis', scale: 0.29 * 1.42, ...HERO, t, silhouette: paper });
  });
  void DA;
}

// ============================================================================================ S32
// The storefront Bakugo was kicked through (S24): a blasted hole, a heap of rubble. It trembles, light and smoke
// leaking between the slabs ("OI!!"), and on the explosion it bursts: rubble flies and Bakugo rockets out of the
// fireball, blasting behind himself; the camera whips after him as he streaks right toward Naoya, furious.

function s32(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0;
  const exT = cue(P, 'explode_m', 0) ?? T0 + 0.4;
  const bo = boilOf(t);
  const out = reached(t, exT), tau = t - exT;
  const P0 = [1270, 880];
  const bP = (tt) => [P0[0] + 2500 * tt + 300 * tt * tt, P0[1] - 1000 * tt + 520 * tt * tt];
  const bp = out ? bP(Math.max(0, tau)) : P0;
  const fol = out ? smooth((tau - 0.06) / 0.4) : 0;
  const pre = clamp((t - T0) / Math.max(0.1, exT - T0));
  const tight = out ? smooth((tau - 0.35) / 0.6) : 0;
  const cam = camAt(lerp(1250, bp[0] + lerp(120, 60, tight), fol), lerp(745, bp[1] + lerp(60, 10, tight), fol), lerp(1.3, 1.42, fol) + 0.04 * pre + 0.42 * tight);
  const trem = out ? [0, 0] : shake(t, 2 + 6 * pre * pre, 321);
  const V = city.view(ctx, 'street_side', { cam: shaken(cam, sumJ(trem, jolt(t, exT, 26, 0.15, 9))), t, seed: SEED });
  const sf = (V.storefronts || []).reduce((b, s) => (!b || Math.abs((s.x0 + s.x1) / 2 - 1270) < Math.abs((b.x0 + b.x1) / 2 - 1270) ? s : b), null) || { x0: 1067, y0: 524, x1: 1474, y1: 770 };
  const sc = 0.32;

  ctx.save();
  V.apply(ctx);
  // the shop window he was kicked through in S24: the glass smashed in, cracks running out from the hole
  const hx = (sf.x0 + sf.x1) / 2, hy = (sf.y0 + sf.y1) / 2 + 30;
  const gw = sf.x1 - sf.x0, gh = sf.y1 - sf.y0;
  ctx.save();
  ctx.beginPath(); ctx.rect(sf.x0, sf.y0, gw, gh); ctx.clip();
  ctx.fillStyle = 'rgba(205,228,244,0.3)'; ctx.fillRect(sf.x0, sf.y0, gw, gh);
  const hole = [];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU, r = (i % 2 ? 0.72 : 1) * (0.85 + 0.3 * H(322, i, 1));
    hole.push([hx + Math.cos(a) * gw * 0.3 * r, hy + Math.sin(a) * gh * 0.42 * r]);
  }
  ctx.lineCap = 'round';
  for (let i = 0; i < 18; i += 2) {                         // cracks from the hole's points to the frame
    const p = hole[i], a = Math.atan2(p[1] - hy, p[0] - hx), L = 220 + 160 * H(323, i, 1);
    const q = [p[0] + Math.cos(a) * L * 0.5 + SG(323, i, 2) * 20, p[1] + Math.sin(a) * L * 0.5], e = [p[0] + Math.cos(a + 0.12 * SG(323, i, 3)) * L, p[1] + Math.sin(a + 0.12 * SG(323, i, 3)) * L];
    for (const [w, c] of [[5, INK], [2.2, '#F4FBFF']]) { ctx.lineWidth = w; ctx.strokeStyle = c; ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.lineTo(e[0], e[1]); ctx.stroke(); }
  }
  ctx.beginPath(); hole.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath();
  ctx.fillStyle = '#0A0712'; ctx.fill();
  ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.stroke();
  ctx.lineWidth = 2.5; ctx.strokeStyle = '#F4FBFF'; ctx.stroke();
  ctx.restore();
  ctx.lineWidth = 9; ctx.strokeStyle = '#D9D2DC'; ctx.strokeRect(sf.x0, sf.y0, gw, gh);
  ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.strokeRect(sf.x0 - 5, sf.y0 - 5, gw + 10, gh + 10);
  // the glow of his palms building inside the heap
  if (!out) glow(ctx, P0[0], P0[1] - 40, 160 + 120 * pre, '#FF8A2A', 0.25 + 0.55 * pre * pre * (0.7 + 0.3 * Math.sin(t * 50)));
  // the heap: whole and trembling, then blown apart
  if (!out) {
    ctx.save();
    const j = shake(t, 3 + 5 * pre, 324);
    ctx.translate(j[0], j[1]);
    city.rubblePile(ctx, sf.x0 - 40, sf.x1 + 40, 934, 230, { seed: 325 });
    ctx.restore();
    for (let i = 0; i < 4; i++) {                             // smoke and light leaking between the slabs
      const px = lerp(sf.x0 + 60, sf.x1 - 60, H(326, i, 1)), py = 860 - 80 * H(326, i, 2);
      glow(ctx, px, py, 60, '#FFB13B', pre * (0.4 + 0.4 * Math.sin(t * 37 + i * 2)));
    }
  } else {
    city.rubblePile(ctx, sf.x0 - 120, sf.x1 + 120, 934, 80, { seed: 327 });
  }
  if (out) {
    K.debris(ctx, { seed: 328, t, t0: exT, x: P0[0], y: P0[1] - 60, n: 18, speed: 1700, spread: 2.4, angle: -Math.PI / 2 + 0.25, gravity: 2600, size: 34, colors: ROCK, ground: 940 });
    FX.explosion(ctx, P0[0], P0[1] - 70, 240, { t, t0: exT, seed: 329, size: 'blast', ground: 934 });
  }
  // Bakugo: out of the fireball, blasting behind himself, a trail of palm blasts left hanging in the air
  if (out && tau > 0.04) {
    const fly = pose('blastFly', { rot: lerp(0.7, 1.3, smooth(tau / 0.25)) });
    for (let k = 0; k < 14; k++) {
      const ts = exT + 0.1 + k * 0.085;
      if (ts > t) break;
      const pk = bP(ts - exT);
      const J = joints('bakugo', fly, { x: pk[0], y: pk[1], anchor: 'pelvis', scale: sc });
      for (const h of [J.wristR, J.wristL]) if (h) FX.explosion(ctx, h[0] - 40, h[1] + 10, 58, { t, t0: ts, seed: 330 + k, size: 'pop', ring: k % 3 === 0, embers: false });
    }
    const BA = drawFighter(ctx, 'bakugo', fly, { x: bp[0], y: bp[1], anchor: 'pelvis', scale: sc, dirt: 0.55, t, boil: bo, wind: [-1.6, 0.1], expression: tau < 0.6 ? 'shout' : 'angry', glowEyes: 0.25 });
    if (BA) for (const h of [BA.handR, BA.handL]) if (finite(h)) glow(ctx, h[0], h[1], 90, '#FFB13B', 0.6 + 0.3 * Math.sin(t * 60));
  }
  ctx.restore();
  V.front(ctx);

  if (out) K.speedStreaks(ctx, { angle: Math.PI, n: 30, color: '#FFE9C8', alpha: 0.4 * smooth((tau - 0.15) / 0.25), seed: 331, t, speed: 3800, w: SW, h: SH, thick: 5 });
  FX.impactFlash(ctx, { t, t0: exT, color: '#FFE2B0', dur: 0.2, alpha: 0.8 });
  ash(ctx, t, 34, 0.85);
  const heap = V.toScreen(P0[0], P0[1] - 150);
  const bh = out && tau > 0.04 ? V.toScreen(bp[0] + 120, bp[1] - 20) : heap;
  drawLines(g, t, P, S, { bakugo: bh }, { sayAt: { bakugo: [760, 250] } });
}

// ============================================================================================ S33
// The crater from the street: Deku out cold at the bottom, Naoya waiting at the rim, hands in his sleeves. Bakugo
// rockets in from the left on a string of blasts, winding up a punch; Naoya steps up to meet him in 24-fps steps and
// on the freeze cue touches his face: a flat cel, mid-leap. Naoya drops back to the rim, turns, crouches and
// spin-kicks the cel: two impact frames, shards, and Bakugo is flung down into the crater, landing face-first next
// to Deku on the thud. Naoya lands smug: "Like I said. One second."

function s33(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0;
  const fzT = cue(P, 'freeze', 0) ?? T0 + 0.8, shT = cue(P, 'shatter', 0) ?? T0 + 1.8, thudT = cue(P, 'thud', 0) ?? T0 + 2.4;
  const bo = boilOf(t);
  const frozen = reached(t, fzT), broken = reached(t, shT), landed = reached(t, thudT);
  const cam = camAt(lerp(1090, 1120, smooth((t - T0) / 3.2)), 615, 1.26 + 0.05 * bell(t, fzT + 0.03, 0.04, 0.3) + 0.04 * smooth((t - shT) / 1.2));
  const d = sumJ(jolt(t, fzT, 8, 0.1, 11), jolt(t, shT, 20, 0.14, 12), jolt(t, thudT, 16, 0.14, 13));
  const V = city.view(ctx, 'crater', { cam: shaken(cam, d), t, seed: SEED });
  const sD = V.scaleAt(CR.deku[1]), sB = V.scaleAt(CR.baku[1]);
  const nRim = [1505, 770], sN = V.scaleAt(nRim[1]);
  const sA = 0.26;                                           // Bakugo's scale in the air (his depth: over the crater)

  // Bakugo's flight in, the frozen spot, the fall
  const fz = [1190, 470];
  const flyP = (tt) => { const k = clamp((tt - T0) / (fzT - T0)); return [lerp(-260, fz[0], 1 - (1 - k) ** 1.6), lerp(330, fz[1], smooth(k))]; };
  const flyPose = (tt) => { const k = smooth((tt - T0 - 0.5) / (fzT - T0 - 0.5)); return lerpPose(pose('blastFly'), pose('punchWind', { air: 1, lift: 0, rot: 0.55, expr: 'shout' }), k); };
  const bDown = joints('bakugo', BAKU_DOWN(), { x: CR.baku[0], y: CR.baku[1], scale: sB, facing: -1 }).pelvis;   // where he ends up
  const fallP = (tt) => { const k = clamp((tt - shT) / (thudT - shT)); return [lerp(fz[0], bDown[0], k), lerp(fz[1], bDown[1], k * k)]; };

  ctx.save();
  V.apply(ctx);
  // Deku at the bottom of the crater
  deku(ctx, DEKU_DOWN(), { x: CR.deku[0], y: CR.deku[1], scale: sD, ...HERO, cape: 'torn', dirt: 0.55, t, boil: bo, wind: [-0.4, -0.15], expression: 'hurt' });

  // the frozen cel goes under him (he stays readable through the glass); the shards come after him
  const celU = celRect(poseBox('bakugo', flyPose(fzT), { x: fz[0], y: fz[1], anchor: 'pelvis', scale: sA }), 30);
  if (frozen && !broken && celU) FX.celFrame(ctx, celU, { t, t0: fzT, seed: 33 });
  // Bakugo
  let BA = null;
  if (!frozen) {
    for (let k = 0; k < 12; k++) {                            // the string of palm blasts he rides in on
      const ts = T0 + k * 0.07;
      if (ts > t || ts > fzT - 0.1) break;
      const J = joints('bakugo', flyPose(ts), { x: flyP(ts)[0], y: flyP(ts)[1], anchor: 'pelvis', scale: sA });
      for (const h of [J.wristR, J.wristL]) if (h) FX.explosion(ctx, h[0] - 30, h[1] + 6, 50, { t, t0: ts, seed: 340 + k, size: 'pop' });
    }
    const bp = flyP(t);
    BA = drawFighter(ctx, 'bakugo', flyPose(t), { x: bp[0], y: bp[1], anchor: 'pelvis', scale: sA, dirt: 0.45, t, boil: bo, wind: [-1.5, 0.1], expression: 'shout', glowEyes: 0.2 });
  } else if (!broken) {
    BA = drawFighter(ctx, 'bakugo', flyPose(fzT), { x: fz[0], y: fz[1], anchor: 'pelvis', scale: sA, dirt: 0.55, t: fzT, boil: boilOf(fzT), wind: [-1.5, 0.1], expression: 'shout', flat: true });
  } else if (!landed) {
    const k = clamp((t - shT) / (thudT - shT)), bp = fallP(t);
    const tumble = { ...pose('knockdown'), rot: 1.0 + 3.6 * k, expr: 'hurt' };
    BA = drawFighter(ctx, 'bakugo', k > 0.8 ? lerpPose(tumble, BAKU_DOWN(), smooth((k - 0.8) / 0.2)) : tumble, { x: bp[0], y: bp[1], anchor: 'pelvis', scale: lerp(sA, sB, k), facing: -1, dirt: 0.6, t, boil: bo, wind: [1.2, -0.8], expression: 'hurt' });
  } else {
    BA = drawFighter(ctx, 'bakugo', BAKU_DOWN(), { x: bDown[0], y: bDown[1], anchor: 'pelvis', scale: sB, dirt: 0.6, facing: -1, t, boil: bo, wind: [-0.4, -0.15], expression: 'hurt' });
  }
  const cel = celRect(poseBox('bakugo', flyPose(fzT), { x: fz[0], y: fz[1], anchor: 'pelvis', scale: sA }), 30) || { x: fz[0] - 190, y: fz[1] - 170, w: 380, h: 330 };
  if (frozen && !broken) glassGlare(ctx, cel, clamp((t - fzT) / 0.14));
  if (broken) FX.celFrame(ctx, cel, { t, t0: fzT, shatterT: shT, seed: 33, hit: [cel.x + cel.w - 30, cel.y + cel.h * 0.45] });

  // Naoya: waiting at the rim; up to meet him in 24-fps steps; back down; the spinning kick; down again
  const touchPt = (() => { const J = joints('bakugo', flyPose(fzT), { x: fz[0], y: fz[1], anchor: 'pelvis', scale: sA }); return [J.head[0] + J.headR * 0.6, J.head[1] - J.headR * 0.2]; })();
  const rimPelvis = joints('naoya', pose('sleeves'), { x: nRim[0], y: nRim[1], scale: sN, facing: -1 }).pelvis;
  const meet = [touchPt[0] + 225, touchPt[1] + 95];
  const tUp = fzT - 0.3, tDn0 = fzT + 0.18, tDn1 = fzT + 0.42, tK0 = shT - 0.12, tLand = shT + 0.28;
  const kickAt = [cel.x + cel.w + 120, cel.y + cel.h * 0.55];
  const palm = pose('palmTouch', { air: 1, lift: 0, hR: 0.5, kR: 0.8, hL: -0.2, kL: 0.9 });
  const nState = (tt) => {
    if (tt < tUp) return { p: rimPelvis, pose: pose(tt < T0 + 0.35 ? 'sleeves' : 'bored'), expr: 'bored' };
    if (tt < fzT + 0.12) {
      const k = clamp((tt - tUp) / (fzT - 0.04 - tUp));
      const p = mixP(rimPelvis, meet, outCubic(k));
      const base = lerpPose(pose('dash', { air: 1, lift: 0 }), palm, smooth(k * 1.4));
      return { p, pose: k > 0.5 ? reach(base, 'handR', touchPt, { who: 'naoya', x: p[0], y: p[1], scale: lerp(sN, sA, k), facing: -1, anchor: 'pelvis', palm: true }) : base, expr: 'smirk' };
    }
    if (tt < tDn1) { const k = clamp((tt - tDn0) / (tDn1 - tDn0)); return { p: mixP(meet, [rimPelvis[0] - 60, rimPelvis[1]], k * k), pose: lerpPose(palm, pose('land'), smooth(k)), expr: 'smirk' }; }
    if (tt < tK0) {
      const k = smooth((tt - tDn1 - 0.25) / (tK0 - tDn1 - 0.25));
      return { p: [rimPelvis[0] - 60, rimPelvis[1] + 40 * k], pose: lerpPose(pose('sleeves'), pose('crouch', { expr: 'smirk' }), k), expr: 'smirk' };
    }
    if (tt < tLand) {
      const k = clamp((tt - tK0) / (shT - tK0)), k2 = clamp((tt - shT) / (tLand - shT));
      const p = tt < shT ? mixP([rimPelvis[0] - 60, rimPelvis[1] + 40], kickAt, outCubic(k)) : mixP(kickAt, [rimPelvis[0] - 120, rimPelvis[1]], k2 * k2);
      return { p, pose: tt < shT ? pose('frameKick', { rot: -0.2 - 0.25 * k }) : lerpPose(pose('frameKick'), pose('land'), smooth(k2)), expr: tt < shT + 0.1 ? 'shout' : 'smirk' };
    }
    return { p: [rimPelvis[0] - 120, rimPelvis[1]], pose: lerpPose(pose('land'), pose('sleeves'), smooth((tt - tLand) / 0.35)), expr: 'smirk' };
  };
  const nScale = (tt) => (tt > tUp && tt < tDn1 ? lerp(sN, sA, bell(tt, fzT, 0.25, 0.3)) : sN);
  const segs = [[tUp, fzT - 0.04], [tDn0, tDn1], [tK0, shT], [shT + 0.03, tLand]];
  const seg = segs.find(([a, b]) => t >= a && t < b + 0.12);
  const no = { facing: -1, boil: bo, wind: [-0.8, -0.2], ...NAO };
  const NA = seg
    ? naoyaStepped(ctx, t, seg[0], seg[1], nState, { ...no, scale: nScale(q24(t)) }, { n: 3 })
    : drawFighter(ctx, 'naoya', nState(t).pose, { ...no, x: nState(t).p[0], y: nState(t).p[1], anchor: 'pelvis', scale: nScale(t), t, expression: nState(t).expr });

  // the touch, the kick, the landing
  if (frozen && t < fzT + 0.35) { const k = (t - fzT) / 0.35; K.shockRing(ctx, touchPt[0], touchPt[1], 10 + 110 * outCubic(k), { width: 9 * (1 - k), color: '#CFF6FF', alpha: 1 - k, halo: 0.4 }); }
  groundRing(ctx, t, thudT, bDown[0], CR.baku[1], 30, 420, { dur: 0.3, squash: 0.22, width: 14 });
  dustBurst(ctx, t, thudT, bDown[0], CR.baku[1] - 10, 150, { seed: 341, life: 0.9, alpha: 0.8 });
  K.debris(ctx, { seed: 342, t, t0: thudT, x: bDown[0], y: CR.baku[1] - 10, n: 9, speed: 700, spread: 2.2, angle: -Math.PI / 2, gravity: 2400, size: 12, colors: ROCK, ground: CR.baku[1] + 6 });
  ctx.restore();
  V.front(ctx);

  if (frozen && !broken) {
    const cS = V.toScreen(cel.x + cel.w / 2, cel.y + cel.h / 2);
    if (t < fzT + 0.5) FX.filmStrip(ctx, { t, y: cS[1], angle: 0.1, h: 190, alpha: 0.8 * bell(t, fzT + 0.12, 0.1, 0.35), speed: 3400, seed: 343, dir: 1 });
  }
  FX.impactFlash(ctx, { t, t0: fzT, color: '#E8FBFF', dur: 0.12, alpha: 0.55 });
  ash(ctx, t, 35, 0.8);
  // the kick lands: two impact frames
  const kS = V.toScreen(kickAt[0] - 100, kickAt[1]);
  impactBW(ctx, t, shT, { at: kS, seed: 61, frames: 2, neg: [false, true], inner: 180, n: 54 }, (ink) => {
    V.apply(ctx);
    drawFighter(ctx, 'bakugo', flyPose(fzT), { x: fz[0], y: fz[1], anchor: 'pelvis', scale: sA, t, silhouette: ink });
    drawFighter(ctx, 'naoya', pose('frameKick', { rot: -0.45 }), { x: kickAt[0], y: kickAt[1], anchor: 'pelvis', scale: sN, facing: -1, t, silhouette: ink, ...NAO });
  });
  const nh = NA && NA.head ? scr(V, NA.head) : null;
  drawLines(g, t, P, S, { naoya: nh });
  void BA;
}

// ============================================================================================ S34
// Wide, across the crater (the city mirrored so the low sun sits behind the trio at screen-right): Levi on the
// rubble heap, Mikasa and Naoya on the rim, all three backlit with hot rims of light, cloth blowing; the heroes out
// cold at the bottom; embers drifting. A slow push in. "It's over."

function s34(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0, u = t - T0;
  const bo = boilOf(t);
  const k = smooth(u / Math.max(0.5, S.t1 - T0));
  // the camera on the unmirrored city; the picture is mirrored so the low sun sits behind the trio, screen-right
  const camW = camAt(SW - 1095 - 25 * k, 598 - 8 * k, 1.42 + 0.1 * k);
  ctx.save();
  ctx.translate(SW, 0); ctx.scale(-1, 1);
  const V = city.view(ctx, 'crater', { cam: camW, t, seed: SEED });
  ctx.restore();
  const camM = { ...camW, x: -camW.x, rot: -camW.rot };                    // the same camera in mirrored-world terms
  const M = (x) => SW - x;                                                  // unmirrored world x -> mirrored world x
  const sunM = V.toScreen(V.sun[0], V.sun[1]);
  const sun = [SW - sunM[0], sunM[1]];
  const piles = V.piles || [];
  const heap = piles[0] ? [M(piles[0].x), piles[0].top + 8] : [1517, 477];
  const heapS = piles[0] ? V.scaleAt(piles[0].y) : 0.15;

  // the sun's glare behind them
  glow(ctx, sun[0], sun[1], 700, '#FFB070', 0.5);
  glow(ctx, sun[0], sun[1], 240, '#FFF1D2', 0.65);

  ctx.save();
  city.applyCam(ctx, camM, 1);
  // the heroes at the bottom of the crater, laid out as S33 left them (the crater's centre is mirrored: 927)
  const dx = M(993) - 993;
  deku(ctx, DEKU_DOWN(), { x: CR.deku[0] + dx, y: CR.deku[1], scale: V.scaleAt(CR.deku[1]), dirt: 0.55, t, boil: bo, wind: [-0.4, -0.15], expression: 'hurt' });
  drawFighter(ctx, 'bakugo', BAKU_DOWN(), { x: CR.baku[0] + dx, y: CR.baku[1], scale: V.scaleAt(CR.baku[1]), dirt: 0.6, facing: -1, t, boil: bo, wind: [-0.4, -0.15], expression: 'hurt' });
  // the trio on the far rim and the rubble heap, backlit: drawn, then darkened toward the sun (the rim light stays
  // on their sun side)
  const back = { light: [1, -0.35], t, boil: bo, wind: [-0.9, -0.15], facing: -1 };
  const trio = [
    ['naoya', pose('sleeves', { head: 0.2, lookY: 0.4 }), [1245, 592], { ...NAO, expression: 'smirk' }],
    ['mikasa', pose('idle', { head: 0.15, lookY: 0.45, lookX: -0.3 }), [1372, 614], { expression: 'neutral', dirt: 0.45 }],
    ['levi', pose('idle', { head: 0.25, lookY: 0.5 }), [heap[0] - 10, heap[1]], { expression: 'neutral', scale: heapS }],
  ];
  const anchors = {};
  for (const [who, ps, at, o] of trio) {
    const scale = o.scale || V.scaleAt(at[1]);
    const opts = { ...back, ...o, x: at[0], y: at[1], scale };
    anchors[who] = drawFighter(ctx, who, ps, opts);
    drawFighter(ctx, who, ps, { ...opts, silhouette: '#1C1230', alpha: 0.5 });
  }
  ctx.restore();
  ctx.save();
  ctx.translate(SW, 0); ctx.scale(-1, 1);
  V.front(ctx);
  ctx.restore();
  FX.embers(ctx, { t, seed: 36, n: 70, wind: -60, rise: 60, alpha: 0.9, ash: 0.45 });
  const mh = anchors.mikasa && finite(anchors.mikasa.head) ? city.toScreen(camM, anchors.mikasa.head[0], anchors.mikasa.head[1]) : null;
  drawLines(g, t, P, S, { mikasa: mh }, { side: { mikasa: -1 } });
}

// ============================================================================================ S35
// Close-up, the music thinning: Deku's gloved right hand lies open in the rubble. A finger twitches; then, slowly,
// the fingers drag back through the grit and curl into a fist, the iron knuckle plate rising. On the crackle the
// fist locks tight and one green spark flickers across the knuckles; a couple of weaker flickers after.

/** Deku's gloved right hand palm-down from above, wrist at W, fingers pointing along ang; curl 0 (open) .. 1 (fist). */
function gloveHand(ctx, W, ang, s, curl, { t = 0, seed = 1, twitch = 0 } = {}) {
  const u = s / 100;
  const ex = [Math.cos(ang) * u, Math.sin(ang) * u], ey = [Math.sin(ang) * u, -Math.cos(ang) * u], ez = [0, -0.75 * u];
  const P3 = (X, Y, Z) => [W[0] + ex[0] * X + ey[0] * Y + ez[0] * Z, W[1] + ex[1] * X + ey[1] * Y + ez[1] * Z];
  const LIGHT = '#FF9F55', GL = '#1B211F', GS = '#0E1211', GH = '#3D4A45';
  const capsule = (a, b, w, fill, rim = true) => {
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK; ctx.lineWidth = w + 7 * u;
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    ctx.strokeStyle = fill; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    if (rim) {                                               // the sheen on the leather toward the light (upper left)
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      let nx = -dy / l, ny = dx / l;
      if (nx * -0.7 + ny * -0.7 < 0) { nx = -nx; ny = -ny; }
      const o = w * 0.26;
      ctx.strokeStyle = GH; ctx.lineWidth = w * 0.18;
      ctx.beginPath(); ctx.moveTo(a[0] + nx * o, a[1] + ny * o); ctx.lineTo(b[0] + nx * o, b[1] + ny * o); ctx.stroke();
      ctx.strokeStyle = FX.rgba(LIGHT, 0.55); ctx.lineWidth = w * 0.07;
      const o2 = w * 0.42;
      ctx.beginPath(); ctx.moveTo(a[0] + nx * o2, a[1] + ny * o2); ctx.lineTo(b[0] + nx * o2, b[1] + ny * o2); ctx.stroke();
    }
  };
  const kz = 10 + 22 * curl;                                 // the knuckles rise as the fist forms
  const fingers = [
    { y: 30, x: 100, len: [40, 24, 20], w: 27, spread: 0.1, lead: 0.12 },
    { y: 10, x: 104, len: [44, 27, 21], w: 28, spread: 0.02, lead: 0.0 },
    { y: -10, x: 101, len: [41, 25, 20], w: 27, spread: -0.06, lead: -0.08 },
    { y: -29, x: 94, len: [33, 20, 17], w: 24, spread: -0.14, lead: -0.16 },
  ];
  const segs = [];
  fingers.forEach((f, i) => {
    let c = clamp(curl * 1.12 + f.lead * Math.sin(Math.PI * curl) - 0.02);
    if (i === 0) c = clamp(c + twitch * 0.12);
    const flex = [0.1 + 1.45 * c, 0.08 + 1.7 * c, 0.05 + 1.05 * c];
    const yaw = f.spread * (1 - c);
    let J = [f.x, f.y, kz - Math.abs(f.y) * 0.08], phi = 0;
    for (let k = 0; k < 3; k++) {
      phi += flex[k];
      const L = f.len[k], hx = Math.cos(phi) * L;
      const N = [J[0] + hx * Math.cos(yaw), J[1] + hx * Math.sin(yaw), Math.max(-30, J[2] - Math.sin(phi) * L)];
      segs.push({ a: P3(...J), b: P3(...N), z: (J[2] + N[2]) / 2 - k * 2, w: (f.w - k * 1.5) * u, tip: k === 2 });
      J = N;
    }
  });
  segs.sort((p, q) => p.z - q.z);
  for (const sg of segs) capsule(sg.a, sg.b, sg.w, sg.z < kz - 18 ? GS : GL);
  // the back of the hand
  const back = [P3(-6, 34, 12), P3(26, 50, 13), P3(50, 50, 13), P3(92, 44, kz + 2), P3(106, 20, kz + 4), P3(108, -4, kz + 4), P3(99, -40, kz + 1), P3(40, -40, 13), P3(-6, -30, 10)];
  ctx.lineJoin = 'round';
  ctx.beginPath(); back.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath();
  ctx.fillStyle = GL; ctx.fill();
  ctx.lineWidth = 7 * u; ctx.strokeStyle = INK; ctx.stroke();
  ctx.beginPath(); [P3(-4, 30, 13), P3(88, 38, kz + 3), P3(96, 22, kz + 4), P3(20, 16, 14)].forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath();
  ctx.fillStyle = '#2A3330'; ctx.fill();
  // the iron knuckle plate
  const plate = [P3(78, 40, kz + 6), P3(104, 30, kz + 8), P3(112, 0, kz + 8), P3(104, -36, kz + 6), P3(80, -36, kz + 5), P3(84, 0, kz + 7)];
  ctx.beginPath(); plate.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath();
  ctx.fillStyle = '#8C9AA6'; ctx.fill();
  ctx.lineWidth = 6 * u; ctx.strokeStyle = INK; ctx.stroke();
  ctx.beginPath(); [P3(80, 38, kz + 6), P3(103, 29, kz + 8), P3(108, 10, kz + 8), P3(86, 12, kz + 7)].forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath();
  ctx.fillStyle = '#C9D3DC'; ctx.fill();
  ctx.beginPath(); [P3(84, -4, kz + 7), P3(110, -6, kz + 8), P3(103, -34, kz + 6), P3(82, -33, kz + 5)].forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath();
  ctx.fillStyle = '#5E6A74'; ctx.fill();
  for (const yy of [30, 10, -11, -29]) {                    // rivets over each knuckle, a scratch or two
    const r = P3(96, yy, kz + 8);
    ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(r[0], r[1], 5.5 * u, 0, TAU); ctx.fill();
    ctx.fillStyle = '#DCE5EE'; ctx.beginPath(); ctx.arc(r[0] - 1.2 * u, r[1] - 1.2 * u, 3 * u, 0, TAU); ctx.fill();
  }
  ctx.strokeStyle = '#3E4650'; ctx.lineWidth = 2 * u; ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) { const a = P3(86 + 6 * i, 24 - 20 * i, kz + 8), b = P3(96 + 6 * i, 14 - 20 * i, kz + 8); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
  // the thumb: beside the hand, then wrapped over the folded fingers
  // the thumb: out beside the index finger, then folded across the front of the fist
  const ct = smooth((curl - 0.4) / 0.6);
  const B0 = [lerp(44, 60, ct), lerp(47, 44, ct), lerp(11, kz - 4, ct)];
  const y1 = lerp(0.5, -0.35, ct), y2 = lerp(0.32, -0.95, ct), L1 = lerp(31, 42, ct), L2 = lerp(25, 26, ct);
  const T1 = [B0[0] + Math.cos(y1) * L1, B0[1] + Math.sin(y1) * L1, lerp(9, kz - 16, ct)];
  const T2 = [T1[0] + Math.cos(y2) * L2, T1[1] + Math.sin(y2) * L2, lerp(6, kz - 24, ct)];
  capsule(P3(...B0), P3(...T1), 29 * u, GL);
  capsule(P3(...T1), P3(...T2), 26 * u, GL);
  return { knuckles: P3(100, 0, kz + 8), plate: [P3(96, 30, kz + 8), P3(96, -29, kz + 8)], wrist: P3(0, 0, 10), tipZ: segs.length };
}

function s35(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0, u = t - T0;
  const crT = cue(P, 'crackle', 0) ?? T0 + 2.0;
  const bo = boilOf(t);
  // the curl: a twitch, a slow drag, the lock on the crackle, a tremble
  const tw = bell(t, T0 + 0.45, 0.08, 0.2);
  const c = t < crT - 0.12 ? 0.82 * smooth((t - T0 - 0.65) / (crT - 0.12 - T0 - 0.65)) ** 1.15 : lerp(0.82, 1, smooth((t - crT + 0.12) / 0.12));
  const trem = t > crT ? Math.sin(t * 47) * 0.006 : 0;
  const z = 1 + 0.12 * smooth(u / 3.2), d = jolt(t, crT, 6, 0.12, 14);
  ctx.save();
  ctx.translate(960 + d[0], 560 + d[1]); ctx.scale(z, z); ctx.translate(-960, -560);
  // the ground: broken asphalt in the low light, grit, cracks, chunks of concrete
  const gr = ctx.createLinearGradient(0, 0, SW, SH);
  gr.addColorStop(0, '#5B4458'); gr.addColorStop(0.45, '#3E3048'); gr.addColorStop(1, '#231A30');
  ctx.fillStyle = gr; ctx.fillRect(-200, -200, SW + 400, SH + 400);
  K.groundCracks(ctx, 1240, 300, 900, { seed: 351, n: 6, squash: 0.7, width: 7, lip: 'rgba(255,200,160,0.35)' });
  for (let i = 0; i < 140; i++) {                             // grit
    const x = H(352, i, 1) * 2100 - 90, y = H(352, i, 2) * 1260 - 90, r = 2 + 6 * H(352, i, 3) ** 2;
    ctx.fillStyle = i % 3 ? '#2A2134' : '#8E7486';
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  const chunks = [[220, 210, 120], [1650, 180, 150], [1780, 820, 130], [140, 900, 110], [1450, 980, 70], [560, 120, 60], [1080, 120, 54]];
  chunks.forEach(([x, y, r], i) => {
    ctx.fillStyle = 'rgba(10,6,18,0.4)'; ctx.beginPath(); ctx.ellipse(x + r * 0.5, y + r * 0.35, r * 1.05, r * 0.6, 0, 0, TAU); ctx.fill();
    K.rock(ctx, x, y, r, { seed: 353 + i, rot: H(354, i, 1) * TAU, fill: ROCK[i % 3], shade: K.shadeHex(ROCK[i % 3], 0.6), light: [-1, -0.6] });
  });
  // the furrows the fingertips drag through the grit
  const W = [700, 760], ang = -0.42, s = 380;
  const tipsFrom = [[100 + 88, 31 + 12], [104 + 97, 10 + 3], [101 + 91, -11 - 6], [93 + 74, -30 - 12]];
  ctx.lineCap = 'round';
  const uu = s / 100;
  for (const [X, Y] of tipsFrom) {
    const a = [W[0] + Math.cos(ang) * uu * X + Math.sin(ang) * uu * Y, W[1] + Math.sin(ang) * uu * X - Math.cos(ang) * uu * Y];
    const b = [W[0] + Math.cos(ang) * uu * (X - 70 * c) + Math.sin(ang) * uu * Y, W[1] + Math.sin(ang) * uu * (X - 70 * c) - Math.cos(ang) * uu * Y];
    if (dist(a, b) < 4) continue;
    ctx.strokeStyle = 'rgba(18,10,26,0.42)'; ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    ctx.strokeStyle = 'rgba(232,196,190,0.3)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(a[0] - 3, a[1] - 6); ctx.lineTo(b[0] - 3, b[1] - 6); ctx.stroke();
  }
  // the shadow of the hand and arm, long, away from the low sun
  ctx.fillStyle = 'rgba(10,6,18,0.45)';
  ctx.beginPath(); ctx.ellipse(W[0] + 260, W[1] + 90, 380, 130, ang, 0, TAU); ctx.fill();
  // the forearm: torn green sleeve, the iron bracer, the glove's cuff
  ctx.save();
  ctx.translate(W[0], W[1]); ctx.rotate(ang);
  const sleeve = [[-700, -95], [-190, -88], [-170, -60], [-205, -30], [-160, 0], [-200, 35], [-165, 70], [-190, 96], [-700, 104]];
  ctx.beginPath(); sleeve.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
  ctx.fillStyle = '#2F5A3A'; ctx.fill(); ctx.lineWidth = 7; ctx.strokeStyle = INK; ctx.stroke();
  ctx.fillStyle = '#1E3B27'; ctx.beginPath(); ctx.moveTo(-700, 30); ctx.lineTo(-200, 35); ctx.lineTo(-165, 70); ctx.lineTo(-190, 96); ctx.lineTo(-700, 104); ctx.closePath(); ctx.fill();
  for (let i = 0; i < 8; i++) { ctx.fillStyle = 'rgba(90,70,60,0.35)'; ctx.beginPath(); ctx.ellipse(-650 + 60 * i, -40 + 70 * H(355, i, 1), 30, 14, 0.3, 0, TAU); ctx.fill(); }
  ctx.beginPath(); ctx.moveTo(-220, -82); ctx.lineTo(-20, -74); ctx.quadraticCurveTo(10, 0, -20, 78); ctx.lineTo(-220, 86); ctx.closePath();
  ctx.fillStyle = GLOVE_DARK; ctx.fill(); ctx.lineWidth = 7; ctx.strokeStyle = INK; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-205, -70); ctx.lineTo(-60, -64); ctx.lineTo(-52, 30); ctx.lineTo(-205, 36); ctx.closePath();
  ctx.fillStyle = '#7C8995'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.stroke();
  ctx.fillStyle = '#C3CDD6'; ctx.fillRect(-196, -62, 132, 18);
  ctx.fillStyle = '#525D67'; ctx.fillRect(-196, 10, 136, 18);
  ctx.restore();
  // the hand
  const Hn = gloveHand(ctx, W, ang + trem, s, c, { t, seed: 356, twitch: tw });
  // the spark: one green crackle across the knuckle plate, then two weaker flickers
  const flick = [[crT, 1], [crT + 0.32, 0.5], [crT + 0.71, 0.35]];
  for (const [ft, a] of flick) {
    const dt = t - ft;
    if (dt < 0 || dt > 0.22) continue;
    const k = 1 - dt / 0.22;
    const [p, q] = Hn.plate;
    FX.cowlLightning(ctx, [p, Hn.knuckles, q], { t, seed: 357 + Math.round(ft * 10), level: 0.4 * a, width: 0.9, alpha: k });
    glow(ctx, Hn.knuckles[0], Hn.knuckles[1], 260 * a, '#5CFF8A', 0.6 * k * a);
    K.twinkle(ctx, Hn.knuckles[0] + 30, Hn.knuckles[1] - 20, 40 * a, { color: '#E9FFF1', glow: '#5CFF8A', alpha: k, rot: 0.3 });
  }
  // grit jumping as the fist locks
  K.debris(ctx, { seed: 358, t, t0: crT, x: Hn.knuckles[0], y: Hn.knuckles[1] + 60, n: 8, speed: 380, spread: 2.2, angle: -Math.PI / 2, gravity: 2400, size: 7, colors: ['#8E7486', '#4A3E52'], ground: Hn.knuckles[1] + 90 });
  ctx.restore();
  // a low warm light from the left, dust hanging in it
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const lb = ctx.createLinearGradient(0, 0, SW * 0.7, SH * 0.5);
  lb.addColorStop(0, 'rgba(255,150,90,0.22)'); lb.addColorStop(1, 'rgba(255,150,90,0)');
  ctx.fillStyle = lb; ctx.fillRect(0, 0, SW, SH);
  ctx.restore();
  FX.embers(ctx, { t, seed: 359, n: 36, wind: 30, rise: 25, alpha: 0.7, ash: 0.6, size: 1.4 });
  void bo;
}
const GLOVE_DARK = '#161C1A';

// ============================================================================================ S36
// Extreme close-up, the music gone but for a heartbeat: Bakugo's eye inside his mask, shut, his cheek in the grit.
// On the first thump the lid twitches; on the second it snaps open, red and furious, the pupil pinning down to a
// point with a glint. Then a long slow breath: the face rises and settles, dust drifts in the low light, the eye
// trembles and narrows, an anger mark pops on a later beat. A slow push in toward the iris.

/** Bakugo's eye in extreme close-up (our own drawing for this shot), centred at (cx, cy), half-width s. */
function bakuEye(ctx, cx, cy, s, { open = 1, pupil = 0.45, look = [0, 0], brow = 1, glint = 0, t = 0, vein = 0 } = {}) {
  const N = 28;
  const lower = (x) => 0.3 * (1 - x * x) ** 0.85 + 0.05 * x;
  const upperOpen = (x) => -0.6 * (1 - x * x) ** 0.75 * (1 + 0.18 * x) - 0.04 * x + 0.24 * brow * ((1 - x) / 2) ** 1.2 * (1 - x * x) ** 0.5;
  const closed = (x) => lower(x) - 0.03 - 0.06 * (1 - x * x);
  const upper = (x) => lerp(closed(x), upperOpen(x), open);
  const P = (x, y) => [cx + x * s, cy + y * s];
  // skin: forehead and cheek
  const skin = '#F2CDB0', skinS = '#D9A88E';
  ctx.fillStyle = skin; ctx.fillRect(-300, -300, SW + 600, SH + 600);
  ctx.fillStyle = skinS;
  ctx.beginPath(); ctx.moveTo(-300, cy + 0.95 * s); ctx.bezierCurveTo(cx - 0.4 * s, cy + 0.82 * s, cx + 0.6 * s, cy + 1.25 * s, SW + 300, cy + 1.05 * s); ctx.lineTo(SW + 300, SH + 300); ctx.lineTo(-300, SH + 300); ctx.closePath(); ctx.fill();
  // the eyebrow: heavy, slammed down toward the nose
  const bY = -1.18 + 0.12 * brow;
  ctx.beginPath();
  ctx.moveTo(...P(-1.5, bY + 0.32 * brow)); ctx.quadraticCurveTo(...P(-0.3, bY - 0.12), ...P(1.4, bY - 0.08));
  ctx.lineTo(...P(1.45, bY + 0.08)); ctx.quadraticCurveTo(...P(-0.2, bY + 0.12), ...P(-1.45, bY + 0.55 * brow + 0.2));
  ctx.closePath();
  ctx.fillStyle = '#B89A52'; ctx.fill(); ctx.lineWidth = 0.02 * s; ctx.strokeStyle = INK; ctx.stroke();
  // the mask: a black band around the eye with orange trim
  const mTop = (x) => -0.98 + 0.1 * x + 0.06 * Math.sin(x * 2), mBot = (x) => 0.78 - 0.1 * x + 0.08 * (1 - x * x);
  ctx.beginPath();
  for (let i = 0; i <= N; i++) { const x = -2.2 + (4.4 * i) / N; ctx.lineTo(...P(x, mTop(x))); }
  for (let i = N; i >= 0; i--) { const x = -2.2 + (4.4 * i) / N; ctx.lineTo(...P(x, mBot(x))); }
  ctx.closePath();
  ctx.fillStyle = '#121216'; ctx.fill();
  for (const [f, sg] of [[mTop, -1], [mBot, 1]]) {
    ctx.beginPath();
    for (let i = 0; i <= N; i++) { const x = -2.2 + (4.4 * i) / N; ctx.lineTo(...P(x, f(x) - sg * 0.05)); }
    ctx.lineWidth = 0.045 * s; ctx.strokeStyle = '#FF7A1A'; ctx.stroke();
    ctx.lineWidth = 0.012 * s; ctx.strokeStyle = INK;
    ctx.beginPath(); for (let i = 0; i <= N; i++) { const x = -2.2 + (4.4 * i) / N; ctx.lineTo(...P(x, f(x))); } ctx.stroke();
  }
  ctx.strokeStyle = '#2A2A33'; ctx.lineWidth = 0.01 * s;
  ctx.beginPath(); ctx.moveTo(...P(-1.6, -0.6)); ctx.quadraticCurveTo(...P(0, -0.86), ...P(1.5, -0.66)); ctx.stroke();
  // the eye opening: the lid skin inside the mask, the white, the iris
  const hole = () => {
    ctx.beginPath();
    for (let i = 0; i <= N; i++) { const x = -1.08 + (2.16 * i) / N; ctx.lineTo(...P(x, upperOpen(clamp(x, -1, 1)) - 0.14)); }
    for (let i = N; i >= 0; i--) { const x = -1.08 + (2.16 * i) / N; ctx.lineTo(...P(x, lower(clamp(x, -1, 1)) + 0.1)); }
    ctx.closePath();
  };
  hole(); ctx.fillStyle = skin; ctx.fill();
  ctx.fillStyle = skinS;
  ctx.beginPath();
  for (let i = 0; i <= N; i++) { const x = -1.08 + (2.16 * i) / N; ctx.lineTo(...P(x, upperOpen(clamp(x, -1, 1)) - 0.14)); }
  for (let i = N; i >= 0; i--) { const x = -1.08 + (2.16 * i) / N; ctx.lineTo(...P(x, upper(clamp(x, -1, 1)) - 0.02)); }
  ctx.closePath(); ctx.fill();
  const eyePath = () => {
    ctx.beginPath();
    for (let i = 0; i <= N; i++) { const x = -1 + (2 * i) / N; ctx.lineTo(...P(x, upper(x))); }
    for (let i = N; i >= 0; i--) { const x = -1 + (2 * i) / N; ctx.lineTo(...P(x, Math.max(lower(x), upper(x)))); }
    ctx.closePath();
  };
  if (open > 0.04) {
    ctx.save();
    eyePath(); ctx.clip();
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(cx - s * 1.2, cy - s, s * 2.4, s * 2);
    const ix = cx + look[0] * 0.28 * s, iy = cy - 0.06 * s + look[1] * 0.1 * s, rx = 0.36 * s, ry = 0.42 * s;
    const ig = ctx.createLinearGradient(ix, iy - ry, ix, iy + ry);
    ig.addColorStop(0, '#6E0E12'); ig.addColorStop(0.45, '#C81E24'); ig.addColorStop(1, '#FF6A52');
    ctx.fillStyle = ig; ctx.beginPath(); ctx.ellipse(ix, iy, rx, ry, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(110,10,14,0.55)'; ctx.lineWidth = 0.012 * s;
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * TAU, r0 = 0.5, r1 = 0.92 - 0.1 * H(361, i, 1);
      ctx.beginPath(); ctx.moveTo(ix + Math.cos(a) * rx * r0, iy + Math.sin(a) * ry * r0); ctx.lineTo(ix + Math.cos(a) * rx * r1, iy + Math.sin(a) * ry * r1); ctx.stroke();
    }
    ctx.fillStyle = '#1A0406'; ctx.beginPath(); ctx.ellipse(ix, iy + 0.02 * s, rx * 0.42 * pupil / 0.45, ry * 0.46 * pupil / 0.45, 0, 0, TAU); ctx.fill();
    ctx.lineWidth = 0.03 * s; ctx.strokeStyle = '#3A0608'; ctx.beginPath(); ctx.ellipse(ix, iy, rx, ry, 0, 0, TAU); ctx.stroke();
    // the shadow of the lid across the top of the eye
    ctx.fillStyle = 'rgba(70,60,110,0.32)';
    ctx.beginPath();
    for (let i = 0; i <= N; i++) { const x = -1 + (2 * i) / N; ctx.lineTo(...P(x, upper(x) - 0.02)); }
    for (let i = N; i >= 0; i--) { const x = -1 + (2 * i) / N; ctx.lineTo(...P(x, upper(x) + 0.16)); }
    ctx.closePath(); ctx.fill();
    // highlights
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath(); ctx.ellipse(ix - 0.13 * s, iy - 0.17 * s, 0.11 * s, 0.075 * s, -0.4, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(ix + 0.14 * s, iy + 0.15 * s, 0.035 * s, 0, TAU); ctx.fill();
    ctx.restore();
    if (glint > 0.01) {
      glow(ctx, ix, iy, 0.9 * s, '#FF3B2E', 0.45 * glint);
      K.twinkle(ctx, ix - 0.13 * s, iy - 0.17 * s, 0.32 * s * glint, { color: '#FFFFFF', glow: '#FFB0A0', alpha: glint, rot: 0.2 });
    }
  }
  // lashes: the heavy upper line with a flick at the outer corner, the thin lower line
  const up = [];
  for (let i = 0; i <= N; i++) { const x = -1.02 + (2.06 * i) / N; up.push(P(x, upper(clamp(x, -1, 1)))); }
  const ow = 0.085 * s;
  ctx.beginPath();
  up.forEach((p, i) => { const w = ow * (0.35 + 0.65 * Math.sin(Math.PI * (0.15 + 0.85 * i / N))); i ? ctx.lineTo(p[0], p[1] - w / 2) : ctx.moveTo(p[0], p[1] - w / 2); });
  const tip = P(1.18, upper(1) - 0.16);
  ctx.lineTo(tip[0], tip[1]);
  for (let i = N; i >= 0; i--) { const p = up[i], w = ow * (0.35 + 0.65 * Math.sin(Math.PI * (0.15 + 0.85 * i / N))); ctx.lineTo(p[0], p[1] + w / 2); }
  ctx.closePath(); ctx.fillStyle = INK; ctx.fill();
  ctx.lineCap = 'round'; ctx.strokeStyle = INK;
  for (let k = 0; k < 3; k++) {
    const x = 0.62 + 0.16 * k, p = P(x, upper(x)), q = P(x + 0.16 + 0.05 * k, upper(x) - 0.13 - 0.05 * k);
    ctx.lineWidth = 0.025 * s; ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke();
  }
  if (open < 0.35) {                                         // shut: the lashes point down
    ctx.lineWidth = 0.018 * s;
    for (let k = 0; k < 6; k++) { const x = -0.3 + 0.22 * k, p = P(x, upper(x)), q = P(x + 0.06, upper(x) + 0.09); ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke(); }
  }
  ctx.lineWidth = 0.022 * s;
  ctx.beginPath();
  for (let i = 6; i <= N; i++) { const x = -1 + (2 * i) / N; ctx.lineTo(...P(x, lower(x) + 0.01)); }
  ctx.stroke();
  // the anger mark on the brow
  if (vein > 0.01) {
    const vx = cx + 1.35 * s, vy = cy - 1.08 * s, r = 0.15 * s * outCubic(vein);
    ctx.strokeStyle = '#C81E24'; ctx.lineWidth = 0.035 * s;
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2 + Math.PI / 4;
      ctx.beginPath(); ctx.arc(vx + Math.cos(a) * r * 1.2, vy + Math.sin(a) * r * 1.2, r * 0.75, a + Math.PI * 0.6, a + Math.PI * 1.4); ctx.stroke();
    }
  }
}

function s36(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0, len = Math.max(1, S.t1 - T0);
  const hb0 = cue(P, 'heartbeat', 0) ?? T0;
  const beats = []; for (let k = 0; k < 8; k++) beats.push(hb0 + 0.8 * k);
  const snapT = beats[1];
  const f = fIn(t, snapT);
  // the lid: a twitch on the first thump, the snap on the second, a slow narrowing
  let open = 0.07 * bell(t, hb0 + 0.06, 0.05, 0.14);
  if (f >= 0) open = f === 0 ? 0.55 : f === 1 ? 1.16 : lerp(1.16, 0.9, outCubic((t - snapT) / 0.45)) - 0.12 * smooth((t - snapT - 2.5) / 2.6);
  const pupil = f < 0 ? 0.45 : lerp(0.24, 0.33, smooth((t - snapT) / 1.6)) - 0.05 * pulseOf(t, beats.slice(2), 0.2);
  const brow = f < 0 ? 0.35 + 0.3 * bell(t, hb0 + 0.05, 0.04, 0.3) : lerp(0.9, 1.15, smooth((t - snapT) / 3));
  const look = f < 0 ? [0, 0] : [0.22 * smooth((t - snapT - 0.5) / 0.4) - 0.1 * bell(t, snapT + 2.4, 0.1, 0.5), 0.05 * Math.sin(t * 1.3)];
  const glint = f < 0 ? 0 : Math.max(1 - (t - snapT) / 0.6, 0) + 0.5 * pulseOf(t, beats.slice(2), 0.25);
  const breath = Math.sin(((t - T0) / 3.2) * TAU);
  const thump = pulseOf(t, beats, 0.16);
  const z = 1 + 0.16 * smooth((t - T0) / len) + 0.012 * thump + 0.035 * bell(t, snapT + 0.02, 0.02, 0.3);
  const jit = f >= 0 && f < 18 ? shake(t, 3 * (1 - f / 18), 361) : [0, 0];

  ctx.save();
  ctx.translate(980, 540); ctx.scale(z, z); ctx.rotate(-0.08); ctx.translate(-980, -540);
  ctx.translate(jit[0] + 6 * breath, jit[1] - 10 * breath);
  bakuEye(ctx, 980, 575, 400, { open, pupil, look, brow, glint, t, vein: smooth((t - beats[5]) / 0.12) });
  // dirt on the cheek, the grit he lies in, his blond spikes over the brow
  ctx.fillStyle = 'rgba(96,78,70,0.45)';
  for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.ellipse(600 + 160 * i, 1010 + 30 * SG(362, i, 1), 70 + 40 * H(362, i, 2), 22, 0.1, 0, TAU); ctx.fill(); }
  ctx.fillStyle = '#2B2232';
  ctx.beginPath(); ctx.moveTo(-200, 1040); ctx.quadraticCurveTo(500, 1000, 1300, 1120); ctx.lineTo(1300, 1400); ctx.lineTo(-200, 1400); ctx.closePath(); ctx.fill();
  for (let i = 0; i < 40; i++) {
    const x = -150 + 1400 * H(363, i, 1), y = 1050 + 120 * H(363, i, 2), r = 6 + 22 * H(363, i, 3) ** 2;
    K.rock(ctx, x, y, r, { seed: 364 + i, rot: H(365, i, 1) * TAU, fill: ROCK[i % 3], shade: K.shadeHex(ROCK[i % 3], 0.6), lineW: 3 });
  }
  for (let i = 0; i < 7; i++) {                              // spikes of ash-blond hair across the top
    const x0 = 120 + 300 * i + 40 * SG(366, i, 1), sway = Math.sin(t * 1.1 + i) * 8;
    ctx.beginPath();
    ctx.moveTo(x0 - 120, -60); ctx.lineTo(x0 + 140, -60);
    ctx.quadraticCurveTo(x0 + 70, 20, x0 + 30 + sway, 70 + 50 * H(366, i, 2));
    ctx.quadraticCurveTo(x0 - 20, 20, x0 - 120, -60);
    ctx.fillStyle = i % 2 ? '#F2E2A0' : '#E8D488'; ctx.fill();
    ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.stroke();
    ctx.fillStyle = '#C9B26A';
    ctx.beginPath(); ctx.moveTo(x0 + 140, -60); ctx.quadraticCurveTo(x0 + 70, 20, x0 + 30 + sway, 70 + 50 * H(366, i, 2)); ctx.quadraticCurveTo(x0 + 60, 10, x0 + 60, -60); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // the low light, dust drifting in it (blown away on the long exhale)
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const lb = ctx.createLinearGradient(0, 0, SW, SH);
  lb.addColorStop(0, 'rgba(255,160,100,0.2)'); lb.addColorStop(0.6, 'rgba(255,160,100,0.04)'); lb.addColorStop(1, 'rgba(255,160,100,0)');
  ctx.fillStyle = lb; ctx.fillRect(0, 0, SW, SH);
  ctx.restore();
  const exhale = smooth((t - T0 - 2.4) / 1.6);
  for (let i = 0; i < 46; i++) {
    const sp = 12 + 30 * H(367, i, 1);
    const x = (H(367, i, 2) * SW + sp * (t - T0) + 260 * exhale * H(367, i, 5) + 40 * Math.sin(t * 0.7 + i)) % (SW + 100) - 50;
    const y = H(367, i, 3) * SH - (8 + 18 * H(367, i, 4)) * (t - T0) - 120 * exhale * H(367, i, 6);
    const yy = ((y % (SH + 100)) + SH + 100) % (SH + 100) - 50;
    const r = 2 + 6 * H(367, i, 7) ** 2, a = 0.25 + 0.5 * Math.abs(Math.sin(t * 0.9 + i * 1.7));
    glow(ctx, x, yy, r * 4, '#FFD8B0', a * 0.35);
    ctx.fillStyle = FX.rgba('#FFE8D0', a); ctx.beginPath(); ctx.arc(x, yy, r, 0, TAU); ctx.fill();
  }
  // the heartbeat in the edges of the frame
  const vg = ctx.createRadialGradient(960, 540, 420, 960, 540, 1250);
  vg.addColorStop(0, 'rgba(20,0,6,0)'); vg.addColorStop(1, `rgba(40,0,10,${(0.35 + 0.35 * thump).toFixed(3)})`);
  ctx.fillStyle = vg; ctx.fillRect(0, 0, SW, SH);
  if (f >= 0 && f < 5) K.concentrationLines(ctx, { cx: 980, cy: 500, n: 90, inner: 520, outer: 2400, color: '#FFFFFF', alpha: 0.55 * (1 - f / 5), seed: 368, boil: f });
  FX.impactFlash(ctx, { t, t0: snapT, color: '#FFD0C0', dur: 0.12, alpha: 0.5 });
}

/** Strongest exponential pulse from the events in `times` that have happened by t. */
function pulseOf(t, times, tau) {
  let v = 0;
  for (const b of times) if (b <= t + 1e-6) v = Math.max(v, Math.exp(-(t - b) / tau));
  return v;
}
