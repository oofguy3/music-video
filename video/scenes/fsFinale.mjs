// fsFinale: shots S66-S74 of "Deku & Bakugo vs Levi, Mikasa & Naoya" (treatments/fight-vs.md): the finale.
//   S66 Slow motion, back to back: a two-shot of the heroes, faces turned out and eyes cut back to each other,
//       the three closing in high above ("Kacchan!" / "I KNOW!"), a heartbeat in the vignette. It opens in S65's
//       grey and the colour floods back as Deku calls out; then the wide pincer (S67's framing), his eyes flaring.
//   S67 BLACKWHIP bursts out of Deku: one lash binds Levi (whip 1), another Mikasa (whip 2), the surge
//       (crackle_big) runs green lightning down both; Bakugo crouches under Naoya's 24-fps descent.
//   S68 HOWITZER IMPACT: Bakugo rockets up on two pops, spins inside a building tornado of fire (explode_m),
//       Naoya steps down into it at 24 fps and the detonation (explode_huge) blasts him into the sky.
//   S69 "GO, DEKU!!": Bakugo catches Deku's wrist and slings him straight up on his last big blast; his right
//       gauntlet shatters.
//   S70 Deku at 100% high above the city, his arm blazing (crackle_big); Levi spins free of the Blackwhip on his
//       last gas, fires a hook (zip) and rockets up at him, blade first, under the riser.
//   S71 DETROIT SMASH: the dive; fist meets blade (clang) and time crawls; the tip stops an inch from Deku's eye
//       through the silence; SMASH: impact frames, the blade shatters, the pressure cone parts the clouds.
//   S72 The shockwave hits the street: a white column, a dome of dust, a ground ring, debris; Levi and Mikasa
//       are blasted away, the buildings sway, whiteout.
//   S73 The dust cloud rolls over the city in silence and wind; in the street two silhouettes still stand:
//       Bakugo swaying, battered Naoya behind him.
//   S74 The last second: a heartbeat; Naoya stutters forward for one final touch; Bakugo, without turning, snaps
//       a tiny pop into his face (a snap zoom onto the two heads); a beat of silence; Naoya topples (thud) as the
//       dust settles into the golden light the outro opens in.
// Pure: every frame is a function of (t, P, S); randomness from seeded hashes; all words come from drawLines.

import { drawFighter, drawFace, pose, lerpPose, reach, joints, duotone } from './lib/anime/fighters.mjs';
import * as FX from './lib/anime/fx.mjs';
import * as city from './lib/anime/city.mjs';
import * as K from './lib/amkit.mjs';
import {
  SW, SH, FPS, clamp, lerp, smooth, outCubic, inCubic, boilOf, cue, pulse, shake, wash, letterbox, drawLines,
} from './lib/anime/shotkit.mjs';

export const meta = { type: 'fight', budgetMs: 300 };
export const defaults = {};

const SHOTS = { S66: s66, S67: s67, S68: s68, S69: s69, S70: s70, S71: s71, S72: s72, S73: s73, S74: s74 };
export function draw(g, t, F, P, S) { const f = SHOTS[P.shot]; if (f) f(g, t, F, P, S); }

// ============================================================================================ helpers

const INK = '#0B0B12';
const PAPER = '#FFFFFF';
const TAU = Math.PI * 2;
const H = K.hash01;
const CITY = 1;                                              // the fight's street (fsIntro's seed)
const DEKU = { hood: 'down', mask: 'down', cape: 'shredded', dirt: 0.8 };
const BAKU = { mask: true, dirt: 0.8, gauntletR: 'cracked' };
const BAKU_X = { mask: true, dirt: 0.8, gauntletR: 'broken' };   // from S69's blast on
const NAOYA = { sleeves: 'torn', dirt: 0.6 };
const LEVI = { dirt: 0.45 };
const LEVI_X = { dirt: 0.55, blades: 'broken' };             // after the smash
const MIKASA = { dirt: 0.45 };
const GHOST = duotone('#16323E', '#DDFBFF');                  // Naoya's afterimages
const DUST = { fill: '#BCA19B', shade: '#6F5B6B' };
const ROCK = ['#6C5C70', '#4A3E52', '#857487'];

const fr = (t) => Math.floor(t * FPS + 0.5);
/** Frames since an event (0 on the event's own frame; negative before). */
const fIn = (t, t0) => (t0 === undefined ? -999 : fr(t) - fr(t0));
/** A cue's time, or a fallback when the plan has none. */
const at = (P, name, k, fb) => { const v = cue(P, name, k); return v === undefined ? fb : v; };
/** A camera centred on the fighter-plane point (x, y). */
const camAt = (x, y, zoom = 1, rot = 0) => ({ x: x - SW / 2, y: y - SH / 2, zoom, rot });
const mixP = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
const add = (a, d, k = 1) => [a[0] + d[0] * k, a[1] + d[1] * k];
const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const bell = (t, t0, a, b) => (t < t0 ? smooth((t - (t0 - a)) / a) : 1 - smooth((t - t0) / b));
/** Fast-in ease that never stalls: part linear, part quadratic. */
const ease2 = (u) => { u = clamp(u); return 0.35 * u + 0.65 * u * u; };
/** The heartbeat SFX: a lub every two beats (0.8 s) and its dub 0.22 s later. */
const heartbeats = (t0, beats) => { const o = []; for (let k = 0; k < Math.floor(beats / 2); k++) o.push(t0 + 0.8 * k, t0 + 0.8 * k + 0.22); return o; };
const quad = (p0, p1, p2, s) => {
  const a = (1 - s) * (1 - s), b = 2 * s * (1 - s), c = s * s;
  return [a * p0[0] + b * p1[0] + c * p2[0], a * p0[1] + b * p1[1] + c * p2[1]];
};
/** n points along the quadratic curve p0 -> p2 (control p1). */
const arcPts = (p0, p1, p2, n = 9) => Array.from({ length: n }, (_, i) => quad(p0, p1, p2, i / (n - 1)));

/** Catmull-Rom through keyed values [[time, v1, v2, ...]], held at both ends. */
function keyed(keys, t) {
  const n = keys.length;
  if (t <= keys[0][0]) return keys[0].slice(1);
  if (t >= keys[n - 1][0]) return keys[n - 1].slice(1);
  let i = 0;
  while (i < n - 2 && t > keys[i + 1][0]) i++;
  const k0 = keys[Math.max(0, i - 1)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(n - 1, i + 2)];
  const u = (t - k1[0]) / ((k2[0] - k1[0]) || 1), u2 = u * u, u3 = u2 * u;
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
    if (t < tb) return lerpPose(pa, pb, (e || smooth)((t - ta) / ((tb - ta) || 1)));
  }
  return keys[keys.length - 1][1];
}

/** The knuckles of a fist from the joints: past the wrist along the forearm. */
function fistOf(J, side = 'R', k = 0.35) {
  const e = J['elbow' + side], w = J['wrist' + side];
  return [w[0] + (w[0] - e[0]) * k, w[1] + (w[1] - e[1]) * k];
}
/** Shifts a fighter so that pick(joints) lands on target: returns the new {x, y}. */
function placeBy(who, p, opts, pick, target) {
  const q = pick(joints(who, p, opts));
  return { x: opts.x + (target[0] - q[0]), y: opts.y + (target[1] - q[1]) };
}
/** A wrap box round a fighter's chest and arms (from its joints), for Blackwhip coils. */
function bindBox(J, k = 1) {
  const n = J.neck, p = J.pelvis;
  const c = mixP(n, p, 0.42), len = Math.max(12, dist(n, p));
  const w = len * 0.95 * k, h = len * 1.2 * k;
  return { x: c[0] - w / 2, y: c[1] - h / 2, w, h, cx: c[0], cy: c[1] };
}

/** Full Cowl lightning over a fighter's anchors. */
function cowl(ctx, A, t, { level = 0.45, seed = 5, alpha = 1, width = 1 } = {}) {
  if (!A) return;
  const pts = [A.head, A.chest, A.pelvis, A.handR, A.handL, A.kneeR, A.kneeL, A.footR, A.footL, A.shoulderR, A.shoulderL];
  if (A.forearmR) pts.push(A.forearmR[0]);
  if (A.forearmL) pts.push(A.forearmL[0]);
  FX.cowlLightning(ctx, pts.filter(Boolean), { t, seed, level, alpha, width });
}
/** Deku's arm at 100%: a green glow round the fist and thick lightning running down the arm. */
function blazingArm(ctx, A, t, { seed = 3, alpha = 1, r = 160 } = {}) {
  if (!A || !A.forearmR || !A.handR) return;
  glow(ctx, A.handR[0], A.handR[1], r, '#5CFF8A', 0.6 * alpha * (0.85 + 0.15 * Math.sin(t * 47)));
  glow(ctx, A.handR[0], A.handR[1], r * 0.45, '#E9FFF1', 0.5 * alpha);
  const arm = [A.shoulderR, A.forearmR[0], A.forearmR[1], A.handR, A.tipR].filter(Boolean);
  FX.cowlLightning(ctx, arm, { t, seed, level: 1, alpha, width: 1.6 });
}

/** An additive radial glow. */
function glow(ctx, x, y, r, color, alpha) {
  if (alpha <= 0.003 || r <= 1 || !Number.isFinite(x + y + r)) return;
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

/** Darkened frame edges (screen space). */
function vignette(ctx, a, color = '#06030B', inner = 0.42) {
  if (a <= 0.003) return;
  ctx.save();
  const gr = ctx.createRadialGradient(SW / 2, SH / 2, SH * inner, SW / 2, SH / 2, SW * 0.64);
  gr.addColorStop(0, FX.rgba(color, 0));
  gr.addColorStop(1, FX.rgba(color, clamp(a)));
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, SW, SH);
  ctx.restore();
}

/** Drains colour from the frame by a (0..1), as S65's slow motion does (screen space). */
function desaturate(ctx, a) {
  if (a <= 0.003) return;
  ctx.save();
  ctx.globalCompositeOperation = 'saturation';
  ctx.globalAlpha = clamp(a);
  ctx.fillStyle = '#808080';
  ctx.fillRect(-40, -40, SW + 80, SH + 80);
  ctx.restore();
}

/** A vertical gradient fill over the frame (screen space). */
function skyFill(ctx, stops) {
  ctx.save();
  const gr = ctx.createLinearGradient(0, 0, 0, SH);
  for (const [u, c] of stops) gr.addColorStop(u, c);
  ctx.fillStyle = gr;
  ctx.fillRect(-60, -60, SW + 120, SH + 120);
  ctx.restore();
}

/**
 * A two-tone impact frame on the frames [t0, t0 + frames): paper fill, impact lines converging on `at` (screen),
 * then fn(ink, paper, f) draws the silhouettes. neg[f] swaps ink and paper for that frame. Returns true if drawn.
 */
function impactBW(ctx, t, t0, { at: c = [SW / 2, SH / 2], seed = 7, frames = 2, neg = [false, true], inner = 170, n = 56 } = {}, fn = null) {
  const f = fIn(t, t0);
  if (f < 0 || f >= frames) return false;
  const negative = !!neg[f];
  const paper = negative ? INK : PAPER, ink = negative ? PAPER : INK;
  ctx.save();
  ctx.fillStyle = paper;
  ctx.fillRect(-80, -80, SW + 160, SH + 160);
  K.impactLines(ctx, c[0], c[1], { n, seed: seed + f * 3, color: ink, inner, w: SW, h: SH, boil: f });
  ctx.restore();
  if (fn) { ctx.save(); fn(ink, paper, f); ctx.restore(); }
  return true;
}

/** A burst of ground dust at (x, y): grows over `grow` s and fades by `life` s. */
function dustBurst(ctx, t, t0, x, y, r, { seed = 1, grow = 0.35, life = 1.1, alpha = 0.95, flat = 0.45, fill = DUST.fill, shade = DUST.shade } = {}) {
  const dt = t - t0;
  if (t0 === undefined || dt < 0 || dt > life) return;
  const rr = r * (0.45 + 0.75 * outCubic(dt / grow));
  K.dustCloud(ctx, x, y, rr, {
    seed, t, fill, shade, outline: '#4A3B4C', lineW: Math.max(1.2, rr * 0.03),
    alpha: alpha * clamp((life - dt) / (life * 0.55)), grow: 1, flat,
  });
}

/** Wind-blown grit and dust streaks skimming across the frame toward screen-left (screen space). */
function grit(ctx, t, { y0 = 700, y1 = 1080, n = 30, seed = 3, speed = 620, alpha = 0.16, color = '#E7C9B5', len = [60, 220] } = {}) {
  if (alpha <= 0.003) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const sp = speed * (0.6 + 0.8 * H(seed, i, 1));
    const L = lerp(len[0], len[1], H(seed, i, 2));
    const span = SW + L + 200;
    const x = SW + 100 - ((t * sp + H(seed, i, 3) * span) % span);
    const y = y0 + (y1 - y0) * H(seed, i, 4) + 6 * Math.sin(t * 3 + i);
    ctx.globalAlpha = alpha * (0.4 + 0.6 * H(seed, i, 5));
    ctx.lineWidth = 1.5 + 2.5 * H(seed, i, 6);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + L, y - L * 0.04); ctx.stroke();
  }
  ctx.restore();
}

/** Spinning shards (blade steel, gauntlet plates) bursting from (x, y) at t0. */
function shards(ctx, t, t0, x, y, { n = 16, seed = 1, angle = 0, spread = TAU, speed = 900, gravity = 600, size = 18, life = 1.2,
  fill = '#E8F0F8', shade = '#9AA7B5', alpha = 1, drag = 1.6, color = null } = {}) {
  const dt = t - t0;
  if (t0 === undefined || dt < 0 || dt > life) return;
  ctx.save();
  ctx.lineJoin = 'round';
  const fade = alpha * clamp((life - dt) / (life * 0.4));
  const k = (1 - Math.exp(-drag * dt)) / drag;
  for (let i = 0; i < n; i++) {
    const a = angle + (H(seed, i, 1) - 0.5) * spread, sp = speed * (0.35 + 0.65 * H(seed, i, 2));
    const px = x + Math.cos(a) * sp * k, py = y + Math.sin(a) * sp * k + 0.5 * gravity * dt * dt;
    const r = size * (0.45 + 0.9 * H(seed, i, 3)), rot = H(seed, i, 4) * TAU + (H(seed, i, 5) - 0.5) * 14 * dt;
    ctx.save();
    ctx.translate(px, py); ctx.rotate(rot);
    ctx.globalAlpha = fade;
    ctx.beginPath();
    ctx.moveTo(-r, -r * 0.18); ctx.lineTo(r * 0.9, -r * 0.32); ctx.lineTo(r * 0.55, r * 0.26); ctx.lineTo(-r * 0.6, r * 0.2);
    ctx.closePath();
    ctx.fillStyle = color || (Math.sin(rot * 2 + i) > 0.6 ? '#FFFFFF' : (i % 3 ? fill : shade));
    ctx.fill();
    if (!color) { ctx.lineWidth = Math.max(1, r * 0.12); ctx.strokeStyle = INK; ctx.stroke(); }
    ctx.restore();
  }
  ctx.restore();
}

/** Scraps (torn fabric, cut Blackwhip tendrils) flying off (x, y) from t0. */
function scraps(ctx, t, t0, x, y, { n = 8, seed = 1, speed = 300, angle = -1.6, spread = 2, size = 14, color = '#0B0F0D', edge = '#5CFF8A', gravity = 420 } = {}) {
  const dt = t - t0;
  if (t0 === undefined || dt < 0 || dt > 1.1) return;
  ctx.save();
  ctx.globalAlpha *= clamp((1.1 - dt) / 0.4);
  ctx.lineJoin = 'round';
  for (let i = 0; i < n; i++) {
    const a = angle + (H(seed, i, 1) - 0.5) * spread, sp = speed * (0.4 + 0.6 * H(seed, i, 2));
    const px = x + Math.cos(a) * sp * dt, py = y + Math.sin(a) * sp * dt + gravity * dt * dt;
    const r = size * (0.6 + 0.8 * H(seed, i, 3)), rot = H(seed, i, 4) * TAU + 9 * dt * (H(seed, i, 5) - 0.5);
    ctx.save();
    ctx.translate(px, py); ctx.rotate(rot);
    ctx.beginPath();
    ctx.moveTo(-r, -r * 0.25); ctx.quadraticCurveTo(0, -r * 0.6, r, -r * 0.1); ctx.lineTo(r * 0.7, r * 0.3); ctx.quadraticCurveTo(0, r * 0.1, -r * 0.8, r * 0.3);
    ctx.closePath();
    ctx.fillStyle = color; ctx.fill();
    ctx.lineWidth = Math.max(1, r * 0.14); ctx.strokeStyle = edge; ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/** A long single-edged steel blade (chisel tip at `tip`, running back along `ang`); crack 0..1 runs cracks from the base to the tip. */
function bladeShape(ctx, tip, ang, len, w, { alpha = 1, glintU = null, crack = 0, seed = 1 } = {}) {
  const d = [Math.cos(ang), Math.sin(ang)], n = [-d[1], d[0]];
  const P = (u, v) => [tip[0] + d[0] * u + n[0] * v, tip[1] + d[1] * u + n[1] * v];
  const path = (pts) => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); };
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.lineJoin = 'round';
  const body = [P(0, -w * 0.5), P(w * 1.6, w * 0.5), P(len, w * 0.5), P(len, -w * 0.5)];
  path(body); ctx.fillStyle = '#C9D4DE'; ctx.fill();
  path([P(0, -w * 0.5), P(w * 1.6, w * 0.5), P(len, w * 0.5), P(len, w * 0.05), P(w * 1.4, w * 0.05)]); ctx.fillStyle = '#F2F7FC'; ctx.fill();
  path([P(w * 0.4, -w * 0.5), P(len, -w * 0.5), P(len, -w * 0.3), P(w * 0.6, -w * 0.3)]); ctx.fillStyle = '#8D9AA8'; ctx.fill();
  path(body); ctx.lineWidth = Math.max(2, w * 0.16); ctx.strokeStyle = INK; ctx.stroke();
  if (crack > 0.01) {
    // a jagged crack from the far end creeping to the tip, with short forks
    const uEnd = lerp(len, w * 0.6, crack);
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.5, w * 0.075);
    ctx.beginPath();
    let u = len, i = 0, p = P(u, 0);
    ctx.moveTo(p[0], p[1]);
    const forks = [];
    while (u > uEnd && i < 60) {
      u = Math.max(uEnd, u - w * (0.6 + 0.9 * H(seed, i, 1)));
      p = P(u, (H(seed, i, 2) - 0.5) * w * 0.7);
      ctx.lineTo(p[0], p[1]);
      if (H(seed, i, 3) > 0.6) forks.push([p, (H(seed, i, 4) > 0.5 ? 1 : -1)]);
      i++;
    }
    ctx.stroke();
    ctx.lineWidth = Math.max(1, w * 0.05);
    ctx.beginPath();
    for (const [q, sgn] of forks) {
      const e = add(q, n, sgn * w * 0.42);
      ctx.moveTo(q[0], q[1]); ctx.lineTo(e[0] - d[0] * w * 0.3, e[1] - d[1] * w * 0.3);
    }
    ctx.stroke();
    // light leaking out of the crack
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = FX.rgba('#B8FFD0', 0.5 * crack);
    ctx.lineWidth = Math.max(1, w * 0.18);
    ctx.beginPath();
    p = P(len, 0); ctx.moveTo(p[0], p[1]);
    p = P(uEnd, 0); ctx.lineTo(p[0], p[1]);
    ctx.stroke();
  }
  if (glintU !== null) {
    const gp = P(glintU, w * 0.25);
    ctx.globalCompositeOperation = 'lighter';
    K.twinkle(ctx, gp[0], gp[1], w * 1.8, { rot: 0.2, color: '#FFFFFF', glow: '#DDEBFF' });
  }
  ctx.restore();
}

/** Glints on the blade tips of a fighter (levi / mikasa anchors). */
function glints(ctx, A, t, r = 24, alpha = 0.9) {
  if (!A) return;
  for (const b of [A.bladeR, A.bladeL]) {
    if (!b || !b[1]) continue;
    const k = 0.6 + 0.4 * Math.sin(t * 9 + b[1][0] * 0.01);
    K.twinkle(ctx, b[1][0], b[1][1], r * k, { rot: t * 2, alpha });
  }
}

/** Puffs of smoke left behind along a path (pos(time) -> [x, y]) from tA to t, each swelling and fading. */
function smokeTrail(ctx, t, tA, pos, { every = 0.045, seed = 1, r = 26, life = 0.9, fill = '#5E5058', shade = '#3E3539', outline = '#2A2228' } = {}) {
  for (let k = 0; k < 40; k++) {
    const tk = tA + k * every;
    if (tk > t + 1e-6) break;
    const age = t - tk;
    if (age > life) continue;
    const p = pos(tk);
    K.dustCloud(ctx, p[0], p[1], r * (0.6 + 1.1 * outCubic(age / life)), {
      seed: seed * 31 + k, t, fill, shade, outline, puffs: 5, alpha: 0.85 * (1 - age / life), flat: 0.1, lineW: 2,
    });
  }
}

// =========================================================================================== poses

const P_STANCE = pose('stance');
const LEVI_DIVE = pose('xSlash', { rot: 0.55 });
const MIKA_DIVE = pose('odmSwing', { rot: -0.1, expr: 'determined' });
const NAOYA_DIVE = pose('palmTouch', { air: 1, rot: 0.85, lean: 0.3, hR: 0.6, kR: 1.0, hL: -0.4, kL: 0.8, windX: -1.0, windY: -0.6 });
const NAOYA_DROP = pose('palmTouch', { air: 1, rot: 2.3, lean: 0.05, sR: 2.9, eR: 0.04, wR: 1.25, sL: 0.9, eL: 1.2, hR: 0, kR: 0.4, hL: -0.2, kL: 0.8, windX: 0.2, windY: -1.5 });   // head first, palm leading
const LEVI_BOUND = pose('fall', { rot: 0.15, sR: 0.12, eR: 0.35, wR: 0, handR: 'grip', sL: -0.08, eL: 0.45, handL: 'grip', hR: 0.15, kR: 0.5, hL: -0.1, kL: 0.35, head: -0.2, lookY: 0.2, expr: 'annoyed' });
const MIKA_BOUND = pose('fall', { rot: -0.1, sR: 0.1, eR: 0.3, handR: 'grip', sL: -0.1, eL: 0.4, handL: 'grip', hR: 0.2, kR: 0.6, hL: -0.15, kL: 0.4, head: -0.2, lookY: 0.2, expr: 'angry' });
const DK_CAST = pose('blackwhipCast', { expr: 'shout' });
const DK_CAST2 = pose('blackwhipCast', { sL: -1.55, eL: 0.15, wL: 0.25, handL: 'palm', twist: 0.25, expr: 'shout' });
const BK_CROUCH = pose('crouch', { head: -0.55, neck: -0.4, lookY: -0.9, lookX: 0.3, handR: 'claw', handL: 'claw', expr: 'grin' });
const BK_CROUCH2 = pose('crouch', { lean: 0.7, head: -0.6, neck: -0.45, lookY: -0.95, lookX: 0.3, kR: 0.8, kL: 1.1, handR: 'claw', handL: 'claw', expr: 'grin' });
const BK_RISE = pose('air', { rot: 0, turn: 0.5, lean: 0.05, head: -0.35, lookY: -0.7, sR: -0.3, eR: 0.15, wR: -1.25, handR: 'palm', sL: 0.3, eL: 0.15, wL: -1.25, handL: 'palm',
  hR: 0.45, kR: 1.1, hL: 0.1, kL: 0.8, windY: 1.2, expr: 'grin' });
const BK_SPIN = pose('howitzerSpin');
const BK_CATCH = pose('launchThrow', { sR: 1.35, eR: 0.35, wR: 0.1, lean: 0.3, head: 0.0, lookY: -0.2, hL: 0.7, kL: 1.0, kR: 0.6, expr: 'shout' });
const BK_THROW = pose('launchThrow');
const BK_SPENT = pose('crouch', { head: -0.5, neck: -0.4, lookY: -0.9, sR: 0.2, eR: 0.3, handR: 'open', sL: -0.3, eL: 0.6, handL: 'open', expr: 'grin' });
const DK_IN = pose('air', { rot: 0.75, lean: 0.2, sL: 1.75, eL: 0.1, handL: 'grip', sR: -0.9, eR: 0.7, handR: 'fist', hR: -0.5, kR: 0.6, hL: 0.4, kL: 1.2, windX: -1.2, expr: 'determined' });
const DK_UP = pose('jump', { sR: 3.0, eR: 0.08, handR: 'fist', sL: 2.6, eL: 0.2, handL: 'grip', hR: 0.1, kR: 0.5, hL: -0.15, kL: 0.4, windY: 1.4, expr: 'shout' });
const DK_WIND = pose('smashWind');
const DK_DIVE = pose('smashDown', { rot: 2.95 });
const LEVI_RISE = pose('odmLaunch', { rot: -0.05, lean: 0.05, bend: 0, neck: -0.2, head: -0.35, lookY: -0.9, sR: 3.0, eR: 0.12, wR: 0, sL: 2.85, eL: 0.2, wL: 0,
  gaR: 1.57, gaL: 1.5, hR: 0.15, kR: 0.4, hL: -0.2, kL: 0.6, aR: 0.6, aL: 0.6, windY: 1.3, windX: 0, expr: 'shout' });   // forward grip: blades straight up

// ============================================================================================ S66
// Slow motion, letterboxed. A two-shot of the heroes back to back, faces turned out and eyes cut back to each
// other, with the three closing in high above them ("Kacchan!" / "I KNOW!"); the heartbeat pulses the vignette.
// After Bakugo's line, the wide pincer on the boulevard (S67's framing), Deku's eyes flaring for the cut.

const CAM66 = { x: 0, y: -360, zoom: 1.16, rot: -0.01 };
const SKY66 = {                                               // the three in the sky (fighter plane at CAM66)
  levi: [city.toWorld(CAM66, 235, 305), city.toWorld(CAM66, 300, 336)],      // all clear of the letterbox
  mikasa: [city.toWorld(CAM66, 1725, 292), city.toWorld(CAM66, 1660, 324)],
  naoya: [city.toWorld(CAM66, 978, 212), city.toWorld(CAM66, 966, 244)],
};
// the pincer on the boulevard (S66's wide and S67): feet of the heroes, pelvises of the three
const CAM67 = { x: 0, y: 120, zoom: 1.6, rot: -0.02 };
const W67 = (sx, sy) => city.toWorld(CAM67, sx, sy);
const DK67 = W67(885, 930), BK67 = W67(1035, 930);
const LV67 = [W67(330, 330), W67(372, 350), W67(402, 366)];   // S66 wide start, S67 start, caught
const MK67 = [W67(1610, 300), W67(1578, 316), W67(1500, 354)];
const NY67 = [W67(1335, 205), W67(1305, 232), W67(1218, 305)];

function s66(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0;
  const L = P.lines || [];
  const tK = L[0] ? L[0][0] : T0 + 0.4, tI = L[1] ? L[1][0] : T0 + 1.2;
  const cut = Math.min(S.t1 - 0.8, tI + 1.1);
  const heads = t < cut ? s66Faces(ctx, t, T0, tK, tI, cut) : s66Wide(ctx, t, cut, S.t1);
  // S65 hands over in grey slow motion: the colour floods back in as Deku calls out
  desaturate(ctx, 0.88 * (1 - smooth((t - (tK - 0.1)) / 0.8)));
  vignette(ctx, 0.45 + 0.4 * pulse(t, heartbeats(T0, 8), 0.16));
  letterbox(ctx, 1);
  drawLines(g, t, P, S, heads, { side: { deku: -1, bakugo: 1 } });
}

function s66Faces(ctx, t, T0, tK, tI, cut) {
  const u = t - T0, e = smooth(u / (cut - T0));
  const ts = T0 + u * 0.28;                                  // slowed time: hair, breath, ink, lightning
  const bo = boilOf(ts, 10);
  const cam = { x: CAM66.x + 8 * e, y: CAM66.y + 26 * e, zoom: CAM66.zoom + 0.06 * e, rot: CAM66.rot };
  const V = city.view(ctx, 'wide_boulevard', { cam, t: ts, seed: CITY });
  ctx.save();
  V.apply(ctx);
  const lv = mixP(SKY66.levi[0], SKY66.levi[1], e), mk = mixP(SKY66.mikasa[0], SKY66.mikasa[1], e), ny = mixP(SKY66.naoya[0], SKY66.naoya[1], e);
  const sc = 0.28;
  for (let j = 3; j >= 1; j--) {
    drawFighter(ctx, 'naoya', NAOYA_DROP, { x: ny[0] + 40 * j, y: ny[1] - 34 * j, anchor: 'pelvis', scale: sc * 0.86, facing: -1, t: ts, boil: bo, wind: [0.5, -0.4], ...NAOYA, colors: GHOST, alpha: 0.46 - 0.11 * j });
  }
  drawFighter(ctx, 'naoya', NAOYA_DROP, { x: ny[0], y: ny[1], anchor: 'pelvis', scale: sc * 0.86, facing: -1, t: ts, boil: bo, wind: [0.5, -0.4], ...NAOYA, expression: 'smirk' });
  const LA = drawFighter(ctx, 'levi', LEVI_DIVE, { x: lv[0], y: lv[1], anchor: 'pelvis', scale: sc, facing: 1, t: ts, boil: bo, wind: [-0.6, -0.4], ...LEVI, expression: 'focused' });
  const MA = drawFighter(ctx, 'mikasa', MIKA_DIVE, { x: mk[0], y: mk[1], anchor: 'pelvis', scale: sc * 0.96, facing: -1, t: ts, boil: bo, wind: [0.6, -0.4], ...MIKASA });
  glints(ctx, LA, ts, 34);
  glints(ctx, MA, ts, 32);
  ctx.restore();
  V.front(ctx);
  // the faces in the foreground, the background pushed back by haze
  wash(ctx, '#24123A', 0.3);
  glow(ctx, 960, 610, 560, '#FF9E5A', 0.22);
  const r = lerp(196, 212, e);
  const dX = lerp(636, 618, e), bX = lerp(1284, 1302, e), fy = 668;
  const dShout = t >= tK && t < tK + 0.75, bShout = t >= tI && t < tI + 0.8;
  drawFace(ctx, 'deku', dX, fy, r, { ...DEKU, turn: -0.5, look: [0.88, -0.06], expression: dShout ? 'shout' : 'determined', t: ts, boil: bo, wind: [-0.3, -0.2], glowEyes: lerp(0.35, 0.85, e) });
  FX.cowlLightning(ctx, { x: dX - r * 1.05, y: fy - r * 1.4, w: r * 2.1, h: r * 2.5 }, { t: ts, seed: 11, level: 0.5, alpha: 0.75, width: 0.6 });
  drawFace(ctx, 'bakugo', bX, fy, r, { ...BAKU, turn: 0.5, look: [-0.88, -0.04], expression: bShout ? 'shout' : 'grin', t: ts, boil: bo, wind: [-0.3, -0.2], glowEyes: 0.5 });
  K.sparkles(ctx, { seed: 5, t: ts * 3, cx: bX + r * 0.95, cy: fy + r * 1.25, spread: 90, n: 6, size: 16, color: '#FFF1B0', glow: '#FFB13B' });
  FX.embers(ctx, { t: ts, seed: 31, n: 36, wind: 25, rise: 22, alpha: 0.8, ash: 0.5, size: 1.2 });
  return { deku: [dX - r * 0.2, fy - r * 0.7], bakugo: [bX + r * 0.2, fy - r * 0.8] };
}

function s66Wide(ctx, t, t0, t1) {
  const e = smooth((t - t0) / (t1 - t0));
  const ts = t0 + (t - t0) * 0.3;
  const bo = boilOf(ts, 10);
  const flare = smooth((t - (t1 - 0.3)) / 0.28);           // Deku's eyes flare as S67's lash comes
  const cam = { ...CAM67, zoom: CAM67.zoom * (0.975 + 0.025 * e) };
  const V = city.view(ctx, 'wide_boulevard', { cam, t: ts, seed: CITY });
  const s = V.scaleAt(DK67[1]);
  ctx.save();
  V.apply(ctx);
  const ny = mixP(NY67[0], NY67[1], e), lv = mixP(LV67[0], LV67[1], e), mk = mixP(MK67[0], MK67[1], e);
  for (let j = 3; j >= 1; j--) {
    drawFighter(ctx, 'naoya', NAOYA_DROP, { x: ny[0] + 40 * j * s / 0.25, y: ny[1] - 36 * j * s / 0.25, anchor: 'pelvis', scale: s, facing: -1, t: ts, boil: bo, wind: [0.5, -0.4], ...NAOYA, colors: GHOST, alpha: 0.46 - 0.11 * j });
  }
  drawFighter(ctx, 'naoya', NAOYA_DROP, { x: ny[0], y: ny[1], anchor: 'pelvis', scale: s, facing: -1, t: ts, boil: bo, wind: [0.5, -0.4], ...NAOYA, expression: 'smirk' });
  const LA = drawFighter(ctx, 'levi', LEVI_DIVE, { x: lv[0], y: lv[1], anchor: 'pelvis', scale: s, facing: 1, t: ts, boil: bo, wind: [-0.6, -0.4], ...LEVI, expression: 'focused' });
  const MA = drawFighter(ctx, 'mikasa', MIKA_DIVE, { x: mk[0], y: mk[1], anchor: 'pelvis', scale: s * 0.98, facing: -1, t: ts, boil: bo, wind: [0.6, -0.4], ...MIKASA });
  const BA = drawFighter(ctx, 'bakugo', P_STANCE, { x: BK67[0], y: BK67[1], scale: s, facing: 1, t: ts, boil: bo, wind: [-0.5, -0.1], ...BAKU, expression: 'grin' });
  const DA = drawFighter(ctx, 'deku', P_STANCE, { x: DK67[0], y: DK67[1], scale: s, facing: -1, t: ts, boil: bo, wind: [-0.5, -0.1], ...DEKU, expression: 'determined', glowEyes: 0.4 + 0.6 * flare });
  cowl(ctx, DA, ts, { level: 0.5 + 0.45 * flare, seed: 7 });
  if (BA) for (const h of [BA.handR, BA.handL]) if (h) K.sparkles(ctx, { seed: 6, t: ts * 3, cx: h[0], cy: h[1], spread: 26, n: 4, size: 9, color: '#FFF1B0', glow: '#FFB13B' });
  glints(ctx, LA, ts, 16);
  glints(ctx, MA, ts, 15);
  ctx.restore();
  V.front(ctx);
  if (DA) glow(ctx, ...V.toScreen(DA.eyes ? DA.eyes[0] : DA.head[0], DA.eyes ? DA.eyes[1] : DA.head[1]), 120 * flare + 1, '#5CFF8A', 0.7 * flare);
  FX.embers(ctx, { t: ts, seed: 33, n: 40, wind: 20, rise: 18, alpha: 0.75, ash: 0.5 });
  return {};
}

// ============================================================================================ S67
// BLACKWHIP. Same framing as S66's wide, now at full speed: a burst of tendrils out of Deku, the first lash
// lands on Levi on whip 1, the second on Mikasa on whip 2, both coil tight; on crackle_big green lightning
// surges down the tendrils into them. Naoya steps down out of the sky toward Bakugo, who crouches and grins up.

function s67(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0;
  const w1 = at(P, 'whip', 0, T0), w2 = at(P, 'whip', 1, T0 + 0.2), surge = at(P, 'crackle_big', 0, T0 + 0.4);
  // the first lash cuts in already on Levi (the cut is the crack); the second flies 4 frames and lands on whip 2
  const tA = w1 - 0.22, tB = w2 - 0.13;
  const ext2 = outCubic((t - tB) / 0.13);
  const c1 = w1, c2 = w2;                                   // Levi / Mikasa caught
  const bo = boilOf(t);
  const push = smooth((t - (surge + 0.3)) / Math.max(0.1, S.t1 - surge - 0.3));
  const bump = t >= w1 ? 0.045 * Math.exp(-(t - w1) / 0.14) : 0;
  const cam = { x: CAM67.x + 70 * push, y: CAM67.y - 50 * push, zoom: CAM67.zoom * (1 + bump + 0.1 * push), rot: CAM67.rot - 0.02 * push };
  const V = city.view(ctx, 'wide_boulevard', { cam, t, seed: CITY });
  const s = V.scaleAt(DK67[1]), ks = s / 0.25;
  const shock = t >= surge ? Math.exp(-(t - surge) / 0.5) : 0;

  ctx.save();
  V.apply(ctx);
  // Naoya, stepping down out of the sky at 24 fps
  for (const st of FX.afterimageSteps(t, T0 + 0.3, S.t1 - 0.25, 4, { ease: smooth, alpha: 0.5 })) {
    const p = mixP(NY67[1], NY67[2], st.u);
    drawFighter(ctx, 'naoya', NAOYA_DROP, { x: p[0], y: p[1], anchor: 'pelvis', scale: s, facing: -1, t, boil: bo, wind: [0.6, -0.5], ...NAOYA, expression: 'smirk',
      ...(st.ghost ? { colors: GHOST, alpha: st.alpha } : {}) });
  }
  // Bakugo: watches the binds, then sinks into a crouch, grinning up at Naoya
  const bPose = poseAt([[T0, P_STANCE], [surge, P_STANCE], [surge + 0.3, BK_CROUCH, outCubic], [S.t1 - 0.25, BK_CROUCH], [S.t1, BK_CROUCH2]], t);
  const BA = drawFighter(ctx, 'bakugo', bPose, { x: BK67[0], y: BK67[1], scale: s, facing: 1, t, boil: bo, wind: [-0.5, -0.1], ...BAKU });
  if (BA) for (const h of [BA.handR, BA.handL]) if (h) K.sparkles(ctx, { seed: 7, t: t * 2, cx: h[0], cy: h[1], spread: 30, n: 5, size: 10, color: '#FFF1B0', glow: '#FFB13B' });
  // Deku: the cast toward Levi, then the off arm flung back toward Mikasa
  const dPose = poseAt([[T0 - 0.05, P_STANCE], [tA + 0.07, DK_CAST, outCubic], [tB + 0.02, DK_CAST], [tB + 0.12, DK_CAST2, outCubic]], t);
  const DA = drawFighter(ctx, 'deku', dPose, { x: DK67[0], y: DK67[1], scale: s, facing: -1, t, boil: bo, wind: [-0.6, -0.2], ...DEKU, glowEyes: 1 });
  cowl(ctx, DA, t, { level: 0.75 + 0.25 * shock, seed: 7 });

  // the bound two: lunging in, caught, jerked back and wrapped tight, struggling
  const struggle = (k, seed) => [3 * Math.sin(t * 29 + seed) * k, 2 * Math.sin(t * 23 + seed * 2) * k];
  const lvP = t < c1 ? LV67[2] : add(add(LV67[2], [-16 * ks, -10 * ks], smooth((t - c1) / 0.14)), struggle(ks, 1));
  const mkP = t < c2 ? mixP(MK67[1], MK67[2], ease2((t - T0) / Math.max(0.03, c2 - T0))) : add(add(MK67[2], [16 * ks, -10 * ks], smooth((t - c2) / 0.14)), struggle(ks, 2));
  const lPose = poseAt([[c1, LEVI_DIVE], [c1 + 0.1, LEVI_BOUND, outCubic]], t);
  const mPose = poseAt([[c2, MIKA_DIVE], [c2 + 0.1, MIKA_BOUND, outCubic]], t);
  const lOpt = { x: lvP[0], y: lvP[1], anchor: 'pelvis', scale: s, facing: 1, t, boil: bo, wind: [-0.6, -0.3], ...LEVI, expression: t < c1 ? 'focused' : shock > 0.2 ? 'hurt' : 'annoyed' };
  const mOpt = { x: mkP[0], y: mkP[1], anchor: 'pelvis', scale: s * 0.98, facing: -1, t, boil: bo, wind: [0.6, -0.3], ...MIKASA, expression: t < c2 ? 'determined' : shock > 0.2 ? 'hurt' : 'angry' };
  const lb = bindBox(joints('levi', LEVI_BOUND, lOpt)), mb = bindBox(joints('mikasa', MIKA_BOUND, mOpt));
  const fR = DA && DA.forearmR ? DA.forearmR[1] : add(DK67, [-30, -150]);
  const fL = DA && DA.forearmL ? DA.forearmL[1] : add(DK67, [10, -150]);
  const lPath = arcPts(fR, add(mixP(fR, [lb.cx, lb.cy], 0.5), [0, -95 * ks]), [lb.cx, lb.cy], 10);
  const mPath = arcPts(fL, add(mixP(fL, [mb.cx, mb.cy], 0.5), [0, -170 * ks]), [mb.cx, mb.cy], 10);
  const wOpt = (t0, seed, box) => ({ t, t0, seed, width: 15 * ks, strands: 4, crackle: 0.8 + 0.8 * shock, wrap: { x: box.x, y: box.y, w: box.w, h: box.h, coils: 3 } });
  FX.blackwhip(ctx, lPath, { ...wOpt(tA, 21, lb), part: 'back' });
  FX.blackwhip(ctx, mPath, { ...wOpt(tB, 23, mb), extend: ext2, part: 'back' });
  const LA = drawFighter(ctx, 'levi', lPose, lOpt);
  const MA = drawFighter(ctx, 'mikasa', mPose, mOpt);
  FX.blackwhip(ctx, lPath, { ...wOpt(tA, 21, lb), part: 'front' });
  FX.blackwhip(ctx, mPath, { ...wOpt(tB, 23, mb), extend: ext2, part: 'front' });
  glints(ctx, LA, t, 16, t < c1 ? 0.9 : 0.4);
  glints(ctx, MA, t, 15, t < c2 ? 0.9 : 0.4);
  // the surge: green lightning running down both tendrils into the bound pair
  if (shock > 0.02) {
    FX.cowlLightning(ctx, lPath, { t, seed: 61, level: 0.3 + 0.5 * shock, alpha: 0.4 + 0.6 * shock, width: 0.6 });
    FX.cowlLightning(ctx, mPath, { t, seed: 62, level: 0.3 + 0.5 * shock, alpha: 0.4 + 0.6 * shock, width: 0.6 });
    cowl(ctx, LA, t, { level: 0.55, seed: 63, alpha: 0.85 * shock, width: 0.7 });
    cowl(ctx, MA, t, { level: 0.55, seed: 64, alpha: 0.85 * shock, width: 0.7 });
  }
  // the burst: short tendrils exploding out of his back and shoulders, then whipping back in
  if (DA && DA.chest && t < w2 + 0.45) {
    const c = DA.chest;
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i - 2) * 0.62 + (H(4, i, 1) - 0.5) * 0.3;
      const len = (85 + 70 * H(4, i, 2)) * ks;
      const ext = outCubic((t - (tA + 0.015 * i)) / 0.09) * (1 - smooth((t - (w1 + 0.06 + 0.03 * i)) / 0.22));
      if (ext <= 0.01) continue;
      const end = [c[0] + Math.cos(a) * len, c[1] + Math.sin(a) * len];
      const mid = [c[0] + Math.cos(a + 0.45) * len * 0.55, c[1] + Math.sin(a + 0.45) * len * 0.55];
      FX.blackwhip(ctx, arcPts(c, mid, end, 6), { t, t0: tA, extend: ext, seed: 40 + i, width: 7 * ks, strands: 3, crackle: 0.6 });
    }
  }
  ctx.restore();
  V.front(ctx);

  const dS = DA ? V.toScreen(DA.chest[0], DA.chest[1]) : [880, 760];
  K.concentrationLines(ctx, { cx: dS[0], cy: dS[1], n: 100, inner: 360, outer: 2300, color: '#FFFFFF', alpha: 0.32 * bell(t, w1 + 0.05, 0.06, 0.3), seed: 9, boil: Math.floor(t * 15) });
  FX.impactFlash(ctx, { t, t0: w1 + 1 / FPS, color: '#C8FFD9', dur: 0.12, alpha: 0.16 });
  FX.impactFlash(ctx, { t, t0: w2, color: '#C8FFD9', dur: 0.12, alpha: 0.16 });
  FX.impactFlash(ctx, { t, t0: surge, color: '#9CFFBF', dur: 0.22, alpha: 0.32 });
  FX.embers(ctx, { t, seed: 35, n: 44, wind: 60, rise: 60, alpha: 0.85, ash: 0.45 });
  drawLines(g, t, P, S, {});
}

// ============================================================================================ S68
// HOWITZER IMPACT, looking up from the street. Bakugo rockets up out of the bottom of the frame on the first
// pop, starts spinning on the second (HOWITZER...), the tornado of fire builds round him from explode_m through
// the riser while Naoya steps down into it at 24 fps; on explode_huge: two impact frames (post inverts them),
// the detonation, and Naoya blasted up and out of the top of the frame trailing smoke, the camera tilting after.

const CAM68 = { x: 0, y: -250, zoom: 1.0, rot: 0.02 };
const W68 = (sx, sy) => city.toWorld(CAM68, sx, sy);
const SPIN68 = W68(960, 540);
const NY68 = [W68(1830, 40), W68(1245, 300)];

function s68(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0;
  const p1 = at(P, 'explode_s', 0, T0), p2 = at(P, 'explode_s', 1, T0 + 0.4), pm = at(P, 'explode_m', 0, T0 + 0.8), boom = at(P, 'explode_huge', 0, T0 + 2.0);
  const tw0 = p1 + 0.3;                                     // the tornado starts building
  const nyA = pm + 0.15, nyB = boom - 0.04;                 // Naoya's stepping descent
  const bo = boilOf(t);
  const sc = 0.6;                                          // big inside the funnel: his palms drive the fire
  // camera: tilt up with the rocket, push on the tornado, jolt, tilt up after Naoya
  const cv = keyed([[T0, 960, 780, 1.0], [T0 + 0.38, 960, 560, 1.08], [boom - 0.05, 966, 540, 1.28], [boom + 0.45, 990, 360, 1.0], [S.t1, 1000, 290, 0.95]], t);
  const cam = camAt(cv[0], cv[1] - (SPIN68[1] - 540) * 0 , cv[2], 0.02 + 0.03 * smooth((t - boom) / 1.0));
  cam.y += SPIN68[1] - 540;                                 // keys are in screen terms of CAM68's fighter plane
  const V = city.view(ctx, 'wide_boulevard', { cam, t, seed: CITY });

  // Bakugo's centre: up from below the frame, hover in the spin, then drop after the blast
  const rise = outCubic((t - p1) / 0.36);
  const fall = Math.max(0, t - (boom + 0.5));
  const bc = [SPIN68[0], lerp(SPIN68[1] + 640, SPIN68[1], rise) + 6 * Math.sin(t * 6) + 900 * fall * fall];
  const spinU = Math.max(0, t - p2);
  const after = Math.max(0, t - boom);
  const theta = TAU * (1.4 * spinU + 1.3 * Math.min(spinU, boom - p2) ** 2 * (spinU > 0 ? 1 : 0) / Math.max(0.001, 1)) - TAU * 2.5 * after * after;
  const spinning = t >= p2;
  const face = !spinning || Math.cos(theta) >= 0 ? 1 : -1;
  const bPose = spinning ? pose('howitzerSpin', { turn: 0.12 + 0.55 * Math.abs(Math.sin(theta)) }) : lerpPose(BK_RISE, BK_SPIN, smooth((t - (p2 - 0.12)) / 0.12));
  const bOpt = { x: bc[0], y: bc[1], anchor: 'pelvis', scale: sc, facing: face, t, boil: bo, wind: spinning ? [-0.9 * face, -0.4] : [0, 1.2], ...BAKU, expression: 'grin' };

  // Naoya: steps down into the funnel at 24 fps, then is blasted up and away
  const blast = (tt) => { const u = clamp((tt - boom) / 2.0), e = 0.6 * u + 0.4 * u * u; return add(NY68[1], [420 * e, -1350 * e]); };
  const hitF = fIn(t, boom);

  // ---- impact frames on the detonation (post inverts them)
  if (hitF >= 0 && hitF < 2) {
    const bs = V.toScreen(bc[0], bc[1]), ns = V.toScreen(NY68[1][0], NY68[1][1]);
    impactBW(ctx, t, boom, { at: bs, seed: 71, frames: 2, neg: [false, true], inner: 230, n: 60 }, (ink, paper) => {
      ctx.save();
      V.apply(ctx);
      ctx.fillStyle = paper;
      ctx.beginPath(); ctx.arc(bc[0], bc[1], 330, 0, TAU); ctx.fill();
      drawFighter(ctx, 'bakugo', BK_SPIN, { ...bOpt, facing: 1, silhouette: ink });
      drawFighter(ctx, 'naoya', pose('knockdown', { rot: -0.6 }), { x: NY68[1][0], y: NY68[1][1], anchor: 'pelvis', scale: sc * 0.95, facing: -1, silhouette: ink, t, boil: bo });
      ctx.restore();
      K.concentrationLines(ctx, { cx: ns[0], cy: ns[1], n: 30, inner: 120, outer: 400, color: ink, seed: 72, boil: hitF });
    });
    drawLines(g, t, P, S, {}, { attackAt: { bakugo: [960, 890] } });
    return;
  }

  ctx.save();
  V.apply(ctx);
  // the launch pops and the explode_m blast under him
  FX.explosion(ctx, SPIN68[0], SPIN68[1] + 640 + 150, 120, { t, t0: p1, seed: 3, size: 'pop' });
  FX.explosion(ctx, SPIN68[0] + 170, SPIN68[1] - 10, 95, { t, t0: p2, seed: 4, size: 'pop' });
  FX.explosion(ctx, SPIN68[0], SPIN68[1] + 190, 170, { t, t0: pm, seed: 5, size: 'blast' });
  FX.howitzer(ctx, SPIN68[0], SPIN68[1], 250, { t, t0: tw0, detT: boom - tw0, part: 'back', seed: 5 });
  // speed smears round the spin
  if (spinning && t < boom) {
    const k = smooth((t - p2) / 0.6);
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const a0 = -theta * 0.5 + i * 1.3, ry = 0.28;
      ctx.strokeStyle = FX.rgba(i % 2 ? '#FFF1B0' : '#FFFFFF', 0.35 * k);
      ctx.lineWidth = 6 + 4 * H(8, i, 1);
      ctx.beginPath();
      ctx.ellipse(bc[0], bc[1] - 140 + 70 * i, 170 + 18 * i, (170 + 18 * i) * ry, 0, a0, a0 + 1.6);
      ctx.stroke();
    }
    ctx.restore();
  }
  // Naoya (behind the front half of the funnel)
  if (t >= nyA && t < boom) {
    for (const st of FX.afterimageSteps(t, nyA, nyB, 4, { ease: (u) => u * u * (2 - u), alpha: 0.55 })) {
      const p = mixP(NY68[0], NY68[1], st.u);
      drawFighter(ctx, 'naoya', NAOYA_DIVE, { x: p[0], y: p[1], anchor: 'pelvis', scale: sc * 0.95, facing: -1, t, boil: bo, wind: [0.7, -0.6], ...NAOYA,
        expression: t > boom - 0.22 ? 'shocked' : 'smirk', ...(st.ghost ? { colors: GHOST, alpha: st.alpha } : {}) });
    }
  }
  if (t < boom) glow(ctx, bc[0], bc[1] - 20, 300, '#FFF1B0', 0.3);   // the core of the funnel backlights him
  const BA = drawFighter(ctx, 'bakugo', bPose, bOpt);
  if (BA && spinning && t < boom) for (const h of [BA.handR, BA.handL]) if (h) glow(ctx, h[0], h[1], 110, '#FFB13B', 0.6);
  // the near half of the funnel, thinned while it builds so he reads through it (the detonation comes at full)
  FX.howitzer(ctx, SPIN68[0], SPIN68[1], 250, { t, t0: tw0, detT: boom - tw0, part: 'front', seed: 5, alpha: t < boom ? 0.62 : 1 });
  if (t >= boom) {
    smokeTrail(ctx, t, boom + 0.04, blast, { seed: 9, r: 34 });
    const np = blast(t);
    drawFighter(ctx, 'naoya', pose('knockdown', { rot: -0.9 - 11 * after }), { x: np[0], y: np[1], anchor: 'pelvis', scale: sc * 0.95, facing: -1, t, boil: bo, wind: [0.4, 1.2], ...NAOYA, dirt: 0.8, expression: 'hurt' });
    K.shockRing(ctx, SPIN68[0], SPIN68[1], 120 + 1500 * outCubic(after / 0.6), { width: 46 * (1 - smooth(after / 0.6)) + 4, alpha: 0.85 * (1 - smooth(after / 0.55)), halo: 0.3 });
  }
  ctx.restore();
  V.front(ctx);
  const cS = V.toScreen(bc[0], bc[1]);
  K.concentrationLines(ctx, { cx: cS[0], cy: cS[1], n: 120, inner: 380, outer: 2400, color: '#FFF1B0', alpha: 0.45 * smooth((t - pm) / 0.8) * (t < boom ? 1 : 0), seed: 12, boil: Math.floor(t * 15) });
  FX.impactFlash(ctx, { t, t0: pm, color: '#FFE0A0', dur: 0.14, alpha: 0.4 });
  FX.impactFlash(ctx, { t, t0: boom + 2 / FPS, color: '#FFF1B0', dur: 0.35, alpha: 0.85 });
  FX.embers(ctx, { t, seed: 37, n: 50, wind: 40, rise: 120, alpha: 0.9, ash: 0.35 });
  drawLines(g, t, P, S, {}, { attackAt: { bakugo: [960, 890] } });
}

// ============================================================================================ S69
// "GO, DEKU!!" Side-on in the street, close. Deku flies in, Bakugo catches his wrist and swings him round and
// up; on explode_m his left palm blasts the ground, his cracked right gauntlet shatters, and Deku is flung
// straight up (whoosh), green lightning streaming; Bakugo sags into a crouch in the smoke, grinning up.

const BK69 = [800, 930];

function s69(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0;
  const boom = at(P, 'explode_m', 0, T0 + 0.4), wh = at(P, 'whoosh', 0, T0 + 0.6);
  const tG = T0 + 0.2;                                      // the catch
  const tR = boom + 0.05;                                   // the release
  const bo = boilOf(t);
  const s = 0.3;
  // camera: a push on the catch, a whip-tilt up after Deku on the blast, then back down onto spent Bakugo
  const cv = keyed([[T0, 900, 650, 1.5], [boom - 0.02, 880, 640, 1.62], [wh + 0.02, 880, 520, 1.42], [wh + 0.45, 860, 640, 1.5], [S.t1, 855, 665, 1.56]], t);
  const cam = camAt(cv[0], cv[1], cv[2], -0.012);
  const V = city.view(ctx, 'street_side', { cam, t, seed: CITY });
  const broken = t >= boom;

  // Bakugo: reaching, the catch, the swing up on the blast, then spent
  const bKeys = [[T0, pose('crouch', { sR: 1.2, eR: 0.5, handR: 'open', head: -0.2, lookY: -0.4, expr: 'shout' })], [tG, BK_CATCH, outCubic], [boom - 0.02, BK_CATCH],
    [tR + 0.05, BK_THROW, outCubic], [wh + 0.1, BK_THROW], [wh + 0.65, BK_SPENT, smooth]];
  const bPose = poseAt(bKeys, t);
  const bBase = { x: BK69[0], y: BK69[1], scale: s, facing: 1 };
  const gripAt = (tt) => fistOf(joints('bakugo', poseAt(bKeys, tt), bBase), 'R', 0.2);
  const grip = gripAt(t);
  // Deku: flying in from the right, held and swung round the grip, then flung straight up
  const R0 = 120;
  const swingPos = (tt) => { const u = smooth((tt - (boom - 0.06)) / (tR - boom + 0.06)); const a = lerp(0.3, -1.5, u); const gp = gripAt(tt); return [gp[0] + Math.cos(a) * R0, gp[1] + Math.sin(a) * R0]; };
  let dp, dPose, held = false;
  if (t < tG) {
    const u = outCubic((t - T0) / (tG - T0));
    const tgt = swingPos(tG);
    dp = mixP(add(tgt, [360, -170]), tgt, u);
    dPose = DK_IN;
  } else if (t < tR) {
    dp = swingPos(t);
    dPose = lerpPose(DK_IN, DK_UP, smooth((t - (boom - 0.06)) / (tR - boom + 0.06)));
    held = true;
  } else {
    const d = t - tR;
    dp = add(swingPos(tR), [10 * d, -(800 * d + 5200 * d * d)]);
    dPose = DK_UP;
  }
  const dOpt = { x: dp[0], y: dp[1], anchor: 'pelvis', scale: s, facing: -1, t, boil: bo, wind: t < tR ? [0.8, -0.2] : [0, 1.4], ...DEKU, expression: t < tR ? 'determined' : 'shout', glowEyes: 0.9 };
  if (held || t < tG) dPose = reach(dPose, 'handL', grip, { who: 'deku', ...dOpt });

  ctx.save();
  V.apply(ctx);
  // the blast under Bakugo's palm (behind the two of them, so they stand out against it) and its dust
  const bBoom = joints('bakugo', poseAt(bKeys, boom), bBase);
  const palm = fistOf(bBoom, 'L', 0.3);
  const blastAt = [palm[0] - 20, Math.min(palm[1] + 30, BK69[1] - 30)];
  if (t >= boom) K.groundCracks(ctx, blastAt[0], BK69[1], 170, { seed: 5, n: 8, grow: outCubic((t - boom) / 0.14), squash: 0.22, color: '#0E0918', lip: 'rgba(255,186,140,0.5)', width: 3 });
  FX.explosion(ctx, blastAt[0], blastAt[1], 150, { t, t0: boom, seed: 6, size: 'blast', flat: 0.5, ground: BK69[1], alpha: 1 - 0.88 * smooth((t - boom - 0.28) / 0.45) });
  dustBurst(ctx, t, boom, blastAt[0] + 60, BK69[1] - 6, 100, { seed: 13, grow: 0.3, life: 0.75, flat: 0.55, alpha: 0.7 });
  // Deku's streak: a lightning trail from where he left
  if (t >= tR) {
    const from = swingPos(tR);
    const a = clamp(1 - (t - tR) / 0.7);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.strokeStyle = FX.rgba('#5CFF8A', 0.55 * a); ctx.lineWidth = 34;
    ctx.beginPath(); ctx.moveTo(from[0], from[1]); ctx.lineTo(dp[0], dp[1]); ctx.stroke();
    ctx.strokeStyle = FX.rgba('#E9FFF1', 0.7 * a); ctx.lineWidth = 10;
    ctx.beginPath(); ctx.moveTo(from[0], from[1]); ctx.lineTo(dp[0], dp[1]); ctx.stroke();
    ctx.restore();
  }
  const DA = drawFighter(ctx, 'deku', dPose, dOpt);
  cowl(ctx, DA, t, { level: t >= tR ? 0.95 : 0.6, seed: 14 });
  const BA = drawFighter(ctx, 'bakugo', bPose, { ...bBase, t, boil: bo, wind: [-0.6, -0.3], ...(broken ? BAKU_X : BAKU), expression: t < wh + 0.4 ? 'shout' : 'grin', sweat: 0.5 });
  if (BA && BA.handL && t < boom) K.sparkles(ctx, { seed: 8, t: t * 2, cx: BA.handL[0], cy: BA.handL[1], spread: 24, n: 5, size: 9, color: '#FFF1B0', glow: '#FFB13B' });
  // the right gauntlet bursts apart: olive plates and steel, with a pop of fire
  const gBoom = bBoom.elbowR && bBoom.wristR ? mixP(bBoom.elbowR, bBoom.wristR, 0.55) : grip;
  FX.explosion(ctx, gBoom[0], gBoom[1], 55, { t, t0: boom, seed: 7, size: 'pop', debris: false });
  shards(ctx, t, boom, gBoom[0], gBoom[1], { n: 16, seed: 9, angle: -Math.PI / 2, spread: 3.2, speed: 620, gravity: 1300, size: 17, fill: '#5E6B4A', shade: '#9AA3A8', life: 1.4 });
  ctx.restore();
  V.front(ctx);
  K.speedStreaks(ctx, { angle: Math.PI / 2, n: 34, color: '#FFFFFF', alpha: 0.4 * bell(t, wh, wh - tR + 0.01, 0.4), seed: 19, t, speed: 3600, w: SW, h: SH, thick: 4 });
  FX.impactFlash(ctx, { t, t0: boom, color: '#FFE0A0', dur: 0.15, alpha: 0.4 });
  FX.embers(ctx, { t, seed: 39, n: 44, wind: 50, rise: 90, alpha: 0.85, ash: 0.4 });
  drawLines(g, t, P, S, { bakugo: BA ? V.toScreen(BA.head[0], BA.head[1]) : null }, { side: { bakugo: -1 } });
}

// ============================================================================================ S70
// Three beats. (1) High above the city Deku rises into frame and winds up at 100% (crackle_big): lightning all
// over, his right arm blazing. (2) Between the towers Levi, still coiled in Blackwhip, spins on a gas burst and
// the coils are cut to scraps; on zip he fires a hook up the tower and is reeled out of frame. (3) Looking up
// past Levi as he rockets up blade first, Deku a green star growing above; the riser builds the speed.

const CAM70 = camAt(960, 520, 1.15, -0.03);
const DK70 = [900, 470];
const CAM70B = camAt(1000, 560, 1.5, 0.02);
const LV70 = [1000, 600];

function s70(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0;
  const surge = at(P, 'crackle_big', 0, T0), gas = at(P, 'gas', 0, T0 + 0.8), zip = at(P, 'zip', 0, T0 + 1.2), riser = at(P, 'riser', 0, T0 + 1.6);
  const cutB = gas - 0.12, cutC = zip + 0.36;
  if (t < cutB) s70Sky(ctx, t, T0, surge, cutB);
  else if (t < cutC) s70Free(ctx, t, cutB, gas, zip, cutC);
  else s70Rise(ctx, t, cutC, riser, S.t1);
  drawLines(g, t, P, S, {});
}

function s70Sky(ctx, t, t0, surge, t1) {
  const bo = boilOf(t);
  const k = clamp((t - t0) / (t1 - t0));
  const cam = { ...CAM70, zoom: CAM70.zoom + 0.07 * smooth(k), rot: CAM70.rot + 0.025 * k };
  const V = city.view(ctx, 'high_sky', { cam, t, seed: CITY });
  const rk = outCubic((t - t0) / 0.4);
  const p = [DK70[0], lerp(960, DK70[1], rk) + 6 * Math.sin(t * 5)];
  const dPose = poseAt([[t0, DK_UP], [t0 + 0.28, DK_UP], [t0 + 0.5, DK_WIND, outCubic]], t);
  ctx.save();
  V.apply(ctx);
  if (rk < 0.999) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    const a = 1 - rk;
    ctx.strokeStyle = FX.rgba('#5CFF8A', 0.5 * a); ctx.lineWidth = 44;
    ctx.beginPath(); ctx.moveTo(p[0], p[1] + 600); ctx.lineTo(p[0], p[1]); ctx.stroke();
    ctx.strokeStyle = FX.rgba('#E9FFF1', 0.6 * a); ctx.lineWidth = 12;
    ctx.beginPath(); ctx.moveTo(p[0], p[1] + 600); ctx.lineTo(p[0], p[1]); ctx.stroke();
    ctx.restore();
  }
  glow(ctx, p[0], p[1] - 40, 420, '#5CFF8A', 0.3 + 0.25 * Math.exp(-Math.max(0, t - surge) / 0.3));
  const DA = drawFighter(ctx, 'deku', dPose, { x: p[0], y: p[1], anchor: 'pelvis', scale: 0.4, facing: 1, t, boil: bo, wind: rk < 0.85 ? [0, 1.0] : [-0.4, -0.3], ...DEKU, expression: 'shout', glowEyes: 1 });
  cowl(ctx, DA, t, { level: 1, seed: 21 });
  blazingArm(ctx, DA, t, { seed: 22, r: 190 });
  const sr = Math.max(0, t - surge);
  if (sr < 0.5) K.shockRing(ctx, p[0], p[1] - 40, 80 + 700 * outCubic(sr / 0.5), { width: 26 * (1 - sr / 0.5) + 3, color: '#DFFFEA', alpha: 0.8 * (1 - sr / 0.5), halo: 0.4 });
  ctx.restore();
  V.front(ctx);
  FX.impactFlash(ctx, { t, t0: surge, color: '#B8FFD0', dur: 0.3, alpha: 0.28 });
}

function s70Free(ctx, t, t0, gas, zip, t1) {
  const bo = boilOf(t);
  const V = city.view(ctx, 'sky_between', { cam: CAM70B, t, seed: CITY + 2 });
  const s = 0.3, ks = s / 0.3;
  const launchT = zip + 0.09;
  const dl = Math.max(0, t - launchT);
  const p = [LV70[0] + 40 * smooth(dl / 0.3), LV70[1] - (650 * dl + 9000 * dl * dl)];
  const spinRot = (tt) => 1.45 + TAU * 3.1 * Math.max(0, tt - gas);
  let lPose;
  if (t < gas) lPose = pose('fall', { ...LEVI_BOUND, rot: 0.15 + 0.08 * Math.sin(t * 21), head: -0.2 + 0.1 * Math.sin(t * 17) });
  else if (t < zip) lPose = pose('spin', { rot: spinRot(t) });
  else lPose = lerpPose(pose('spin', { rot: spinRot(zip) }), LEVI_RISE, smooth((t - zip) / 0.12));
  const lOpt = { x: p[0], y: p[1], anchor: 'pelvis', scale: s, facing: 1, t, boil: bo, wind: t < launchT ? [-0.5, -0.4] : [0, 1.3], ...LEVI, grip: t >= zip ? 'forward' : 'reverse',
    expression: t < gas ? 'annoyed' : t < zip ? 'focused' : 'shout' };
  // the hook: a point high on the nearest tower face to the right
  let hook = city.toWorld(CAM70B, 1480, 40);
  if (V.faces && V.faces.length) {
    let best = null;
    for (const f of V.faces) if (f.x > p[0] + 120 && (!best || f.x < best.x)) best = f;
    if (best && V.anchorOn) hook = V.anchorOn(best, city.toWorld(CAM70B, 0, 40)[1]);
  }
  const box = bindBox(joints('levi', LEVI_BOUND, { ...lOpt, x: LV70[0], y: LV70[1] }));
  const tail = city.toWorld(CAM70B, -120, 1250);
  const coilA = 0.92 * (1 - smooth((t - gas - 0.03) / 0.12));
  const wpts = arcPts(tail, [tail[0] + 300, box.cy + 120], [box.cx, box.cy], 9);
  ctx.save();
  V.apply(ctx);
  if (coilA > 0.01) FX.blackwhip(ctx, wpts, { t, t0: t0 - 2, seed: 21, width: 24, strands: 4, alpha: coilA, part: 'back', wrap: { x: box.x, y: box.y, w: box.w, h: box.h, coils: 3, u: 1 } });
  const spinA = bell(t, gas + 0.2, 0.2, 0.25);
  if (spinA > 0.01) FX.spinCyclone(ctx, LV70[0], LV70[1], 170, 120, { t, t0: gas, seed: 3, part: 'back', alpha: spinA });
  // the reel-in gas trail
  if (t >= launchT) {
    for (let k = 0; k < 10; k++) {
      const tk = launchT + k * 0.03;
      if (tk > t) break;
      const dk = tk - launchT;
      const q = [LV70[0] + 40 * smooth(dk / 0.3) - 20, LV70[1] - (650 * dk + 9000 * dk * dk) + 70];
      FX.gasPuff(ctx, q[0], q[1], { t, t0: tk, dir: Math.PI / 2, seed: 50 + k, size: 0.8, n: 7 });
    }
  }
  const LA = drawFighter(ctx, 'levi', lPose, lOpt);
  if (coilA > 0.01) FX.blackwhip(ctx, wpts, { t, t0: t0 - 2, seed: 21, width: 24, strands: 4, alpha: coilA, part: 'front', wrap: { x: box.x, y: box.y, w: box.w, h: box.h, coils: 3, u: 1 } });
  if (spinA > 0.01) FX.spinCyclone(ctx, LV70[0], LV70[1], 170, 120, { t, t0: gas, seed: 3, part: 'front', alpha: spinA });
  scraps(ctx, t, gas + 0.06, LV70[0], LV70[1], { n: 12, seed: 4, speed: 520, angle: -Math.PI / 2, spread: TAU, size: 16 * ks });
  if (LA && LA.nozzle) FX.gasPuff(ctx, LA.nozzle[0], LA.nozzle[1], { t, t0: gas, dir: Math.PI * 0.75, seed: 6, size: 1.3 });
  if (t >= zip && LA && LA.wireR) FX.odmWire(ctx, LA.wireR[0], LA.wireR[1], hook[0], hook[1], { t, t0: zip, seed: 4, width: 3 });
  glints(ctx, LA, t, 22);
  ctx.restore();
  V.front(ctx);
  FX.embers(ctx, { t, seed: 41, n: 30, wind: 40, rise: 60, alpha: 0.8, ash: 0.4 });
}

function s70Rise(ctx, t, t0, riser, t1) {
  const k = clamp((t - t0) / (t1 - t0));
  const rz = smooth((t - riser) / Math.max(0.1, t1 - riser));
  const bo = boilOf(t);
  FX.speedBackground(ctx, { t, angle: -Math.PI / 2, colors: ['#F08A4A', '#8A3A66', '#2A1846'], seed: 9, speed: 2400 + 2600 * rz, lines: 1 + 0.6 * rz });
  const sh = shake(t, 2 + 7 * rz, 5);
  ctx.save();
  ctx.translate(SW / 2 + sh[0], SH / 2 + sh[1]);
  const z = 1 + 0.12 * smooth(k);
  ctx.scale(z, z);
  ctx.translate(-SW / 2, -SH / 2);
  // Deku high above: a green star that grows as they close
  const dc = [960, 190];
  glow(ctx, dc[0], dc[1], lerp(260, 430, k), '#5CFF8A', 0.55 + 0.3 * rz);
  K.concentrationLines(ctx, { cx: dc[0], cy: dc[1], n: 120, inner: lerp(260, 170, rz), outer: 2400, color: '#FFFFFF', alpha: 0.2 + 0.45 * rz, seed: 3, boil: Math.floor(t * 15) });
  const DA = drawFighter(ctx, 'deku', pose('smashWind', { rot: 0.5 }), { x: dc[0], y: dc[1], anchor: 'pelvis', scale: lerp(0.12, 0.2, k), facing: 1, t, boil: bo, wind: [0, -0.8], ...DEKU, expression: 'shout', glowEyes: 1 });
  cowl(ctx, DA, t, { level: 1, seed: 31 });
  blazingArm(ctx, DA, t, { seed: 32, r: 90 });
  // Levi rocketing up, blade first, gas pouring out below
  const lp = [960 + 8 * Math.sin(t * 7), 800 - 30 * smooth(k)];
  for (let j = 0; j < 9; j++) {
    const age = ((t * 14 + j) % 9) / 14;                    // a puff every 1/14 s, each living 9/14 s
    const y = lp[1] + 120 + 1800 * age;
    const r = 30 + 90 * age;
    ctx.globalAlpha = clamp(1 - age * 1.6);
    K.dustCloud(ctx, lp[0] - 30 + 40 * Math.sin(j * 2.1), y, r, { seed: 70 + ((Math.floor(t * 14) + j) % 9), t, fill: '#F4F2F6', shade: '#C8C2D4', outline: '#6A6478', puffs: 6, flat: 0.1, lineW: 2 });
    ctx.globalAlpha = 1;
  }
  const LA = drawFighter(ctx, 'levi', LEVI_RISE, { x: lp[0], y: lp[1], anchor: 'pelvis', scale: 0.56, facing: 1, t, boil: bo, wind: [0, 1.4], ...LEVI, grip: 'forward', expression: 'shout' });
  glints(ctx, LA, t, 40);
  ctx.restore();
  K.speedStreaks(ctx, { angle: Math.PI / 2, n: 30, color: '#FFFFFF', alpha: 0.3 + 0.3 * rz, seed: 12, t, speed: 3800, w: SW, h: SH, thick: 4 });
  vignette(ctx, 0.35 + 0.25 * rz);
}

// ============================================================================================ S71
// DETROIT SMASH. (1) The two close along a diagonal (camera rolled): Deku diving fist first from the upper
// left, Levi rising blade first from the lower right ("DETROIT..."). (2) On clang: fist meets blade, a flash, and
// time all but stops; sparks hang in the air. (3) Extreme close-up: the blade tip creeps toward Deku's eye and
// stops an inch from it; through the silence cracks race up the steel. (4) On smash_huge: two impact frames
// (post inverts them), then from far off the pressure cone punches down through the clouds, parting them,
// the blade in pieces and Levi blasted down ahead of it ("SMASH!!!").

const CAM71 = { x: 0, y: -70, zoom: 1.0, rot: -0.42 };
const C71 = [960, 470];

function s71(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0;
  const clang = at(P, 'clang', 0, T0 + 1.2), quiet = at(P, 'silence', 0, T0 + 2.0), smash = at(P, 'smash_huge', 0, T0 + 2.4);
  const cutEye = clang + 0.4;
  if (t < clang) s71Dive(ctx, t, T0, clang);
  else if (t < cutEye) s71Contact(ctx, t, clang, cutEye);
  else if (t < smash) s71Eye(ctx, t, cutEye, quiet, smash);
  else s71Smash(ctx, t, smash, S.t1);
  drawLines(g, t, P, S, {}, { attackAt: { deku: [1350, 205] } });
}

/** Where duel() puts the two (fighter plane): their bases, pelvis positions, Deku's head and Levi's fists. */
function duelPlace(c, dD, dL, sc, { leviOpts = {}, dekuOpts = {}, lPose = LEVI_RISE, dPose = DK_DIVE } = {}) {
  const lFists = (J) => mixP(fistOf(J, 'R', 0.3), fistOf(J, 'L', 0.3), 0.5);
  const lBase = { scale: sc, facing: 1, anchor: 'pelvis', ...LEVI, grip: 'forward', ...leviOpts, x: c[0], y: c[1] + 400 };
  const lp = placeBy('levi', lPose, lBase, lFists, [c[0] + 55 * sc / 0.4, c[1] + dL]);
  const dBase = { scale: sc, facing: 1, anchor: 'pelvis', ...DEKU, ...dekuOpts, x: c[0], y: c[1] - 400 };
  const dp = placeBy('deku', dPose, dBase, (J) => fistOf(J, 'R', 0.35), [c[0], c[1] - dD]);
  const dHead = joints('deku', dPose, { ...dBase, x: dp.x, y: dp.y }).head;
  return { lBase, lp, dBase, dp, dHead, lFist: [c[0] + 55 * sc / 0.4, c[1] + dL] };
}

/** Deku and Levi meeting at the contact point c (fighter plane): Deku's fist dist dD above it, Levi's fists dL below. */
function duel(ctx, t, c, dD, dL, sc, { bo, silhouette = null, leviOpts = {}, dekuOpts = {}, lPose = LEVI_RISE, dPose = DK_DIVE } = {}) {
  const { lBase, lp, dBase, dp } = duelPlace(c, dD, dL, sc, { leviOpts, dekuOpts, lPose, dPose });
  const sil = silhouette ? { silhouette } : {};
  const LA = drawFighter(ctx, 'levi', lPose, { ...lBase, x: lp.x, y: lp.y, t, boil: bo, wind: [0, 1.4], expression: 'shout', ...sil });
  const DA = drawFighter(ctx, 'deku', dPose, { ...dBase, x: dp.x, y: dp.y, t, boil: bo, wind: [0.1, -1.4], expression: 'shout', glowEyes: 1, ...sil });
  return { LA, DA };
}

function s71Dive(ctx, t, T0, clang) {
  const k = clamp((t - T0) / (clang - T0)), e = 0.3 * k + 0.7 * k * k;
  const bo = boilOf(t);
  // the camera rides in on the meeting point as they close: big, and bigger every frame
  const D = lerp(400, 30, e);
  // the camera rides in between Deku's head and Levi's fists, pushing in as they close: Deku's head never leaves frame
  const pl = duelPlace(C71, D * 0.45, 60 + D * 0.55, 0.4);
  const mid = mixP(pl.dHead, pl.lFist, 0.45);
  const cam = camAt(mid[0], mid[1], lerp(1.25, 2.1, smooth(k)), CAM71.rot);
  const V = city.view(ctx, 'high_sky', { cam, t, seed: CITY });
  ctx.save();
  V.apply(ctx);
  // gas behind Levi, a green wake behind Deku
  glow(ctx, C71[0], C71[1] - D * 0.5 - 200, 360, '#5CFF8A', 0.35);
  const { LA, DA } = duel(ctx, t, C71, D * 0.45, 60 + D * 0.55, 0.4, { bo });
  cowl(ctx, DA, t, { level: 1, seed: 41 });
  blazingArm(ctx, DA, t, { seed: 42, r: 170 });
  glints(ctx, LA, t, 30);
  if (LA && LA.nozzle) FX.gasPuff(ctx, LA.nozzle[0], LA.nozzle[1] + 30, { t, t0: t - ((t * 10) % 1) / 10, dir: Math.PI / 2, seed: Math.floor(t * 10), size: 1.1 });
  ctx.restore();
  V.front(ctx);
  // speed lines along the (rolled) vertical
  ctx.save();
  ctx.translate(SW / 2, SH / 2);
  ctx.rotate(CAM71.rot);
  ctx.translate(-1400, -1400);
  K.speedStreaks(ctx, { angle: Math.PI / 2, n: 34, color: '#FFFFFF', alpha: 0.2 + 0.3 * k, seed: 21, t, speed: 4200, w: 2800, h: 2800, thick: 4 });
  ctx.restore();
  const cS = V.toScreen(C71[0], C71[1]);
  K.concentrationLines(ctx, { cx: cS[0], cy: cS[1], n: 110, inner: lerp(700, 260, k), outer: 2400, color: '#FFFFFF', alpha: 0.35 * smooth((k - 0.5) / 0.5), seed: 22, boil: Math.floor(t * 15) });
}

const SKY_DUSK = [[0, '#1B1433'], [0.55, '#56284E'], [1, '#D06A3A']];

function s71Contact(ctx, t, clang, t1) {
  const ts = clang + (t - clang) * 0.1;                     // slow motion
  const bo = boilOf(ts, 10);
  const Cs = [1010, 700];
  skyFill(ctx, SKY_DUSK);
  K.concentrationLines(ctx, { cx: Cs[0], cy: Cs[1], n: 140, inner: 300, outer: 2400, color: '#FFFFFF', alpha: 0.45, seed: 8, boil: Math.floor(ts * 12) });
  glow(ctx, Cs[0], Cs[1] + 40, 520, '#5CFF8A', 0.3);
  ctx.save();
  ctx.translate(Cs[0], Cs[1]); ctx.rotate(-0.42); ctx.translate(-Cs[0], -Cs[1]);
  const z = 1 + 0.04 * (t - clang);
  ctx.translate(Cs[0], Cs[1]); ctx.scale(z, z); ctx.translate(-Cs[0], -Cs[1]);
  const { LA, DA } = duel(ctx, ts, Cs, 6, 110, 0.74, { bo });
  cowl(ctx, DA, ts, { level: 0.8, seed: 43, width: 1.1 });
  blazingArm(ctx, DA, ts, { seed: 44, r: 110 });
  glints(ctx, LA, ts, 50);
  ctx.restore();
  glow(ctx, Cs[0] + 20, Cs[1] + 50, 80, '#FFFFFF', 0.35);
  FX.metalSparks(ctx, Cs[0], Cs[1], { t: clang + (t - clang) * 0.18, t0: clang, dir: -Math.PI / 2 - 0.3, n: 30, seed: 6, spread: 3.2, speed: 1500, size: 1.7 });
  if (fIn(t, clang) === 0) wash(ctx, '#FFFFFF', 0.85);
  else if (fIn(t, clang) === 1) wash(ctx, '#FFFFFF', 0.4);
  letterbox(ctx, 0.6);
}

function s71Eye(ctx, t, t0, quiet, smash) {
  const ts = t0 + (t - t0) * 0.12;
  const bo = boilOf(ts, 10);
  const still = smooth((t - quiet) / 0.12);                 // the silence: the last motion dies away
  skyFill(ctx, SKY_DUSK);
  FX.speedBackground(ctx, { t: ts, angle: -2.2, colors: ['#1B1433', '#56284E', '#D06A3A'], seed: 7, speed: 600, lines: 0.6, alpha: 0.6 });
  const fx = 700, fy = 560, r = 300;
  glow(ctx, fx + 260, fy + 200, 700, '#5CFF8A', 0.3 + 0.2 * still);
  const FA = drawFace(ctx, 'deku', fx, fy, r, { ...DEKU, turn: 0.62, tilt: 0.2, look: [0.62, 0.42], expression: 'shout', t: ts, boil: bo, wind: [-0.2, -0.5], glowEyes: 1, sweat: 0.6 });
  FX.cowlLightning(ctx, { x: fx - r, y: fy - r * 1.4, w: r * 2.2, h: r * 2.5 }, { t: ts, seed: 51, level: 0.9, alpha: 0.7, width: 0.7 });
  let eye = [fx + 150, fy - 30];
  if (FA && FA.eyeL && FA.eyeR) eye = FA.eyeL[0] > FA.eyeR[0] ? FA.eyeL : FA.eyeR;
  const ang = 0.6, dir = [Math.cos(ang), Math.sin(ang)];
  const stop = add(eye, dir, 64);                           // an inch from the eye
  const creep = 1 - outCubic((t - t0) / Math.max(0.05, quiet - t0 - 0.05));
  const tremble = (1 - still) * 0.8;
  const tip = add(add(stop, dir, 300 * creep), [tremble * Math.sin(t * 70), tremble * Math.cos(t * 53)]);
  const crack = smooth((t - (quiet + 0.08)) / Math.max(0.05, smash - quiet - 0.12));
  bladeShape(ctx, tip, ang, 1500, 52, { crack, seed: 7, glintU: t >= quiet ? 30 : null });
  // the punch landing far down the blade: sparks hanging in the slowed air, lightning crawling up the steel
  FX.metalSparks(ctx, 1830, 1000, { t: t0 + (t - t0) * 0.16, t0: t0 - 0.05, dir: -2.4, n: 26, seed: 12, spread: 1.6, speed: 1300, size: 1.6 });
  FX.cowlLightning(ctx, [add(tip, dir, 700), add(tip, dir, 950), add(tip, dir, 1200)], { t: ts, seed: 52, level: 0.6 + 0.4 * crack, alpha: 0.8, width: 0.9 });
  if (t >= quiet) K.twinkle(ctx, tip[0] + 6, tip[1] + 4, 40 + 14 * still, { rot: 0.3, alpha: still });
  vignette(ctx, 0.35 + 0.35 * still, '#05030A', 0.4);
  wash(ctx, '#0A0A14', 0.12 * still);
  letterbox(ctx, 1);
}

function s71Smash(ctx, t, smash, t1) {
  const f = fIn(t, smash);
  const bo = boilOf(t);
  if (f < 2) {
    // the impact frames: the punch through the blade in silhouette, shards flying (post inverts both frames)
    const Cs = [1000, 640];
    impactBW(ctx, t, smash, { at: Cs, seed: 61, frames: 2, neg: [false, true], inner: 150, n: 62 }, (ink, paper) => {
      ctx.save();
      ctx.translate(Cs[0], Cs[1]); ctx.rotate(-0.42); ctx.translate(-Cs[0], -Cs[1]);
      duel(ctx, smash, Cs, -10, 150, 0.6, { bo, silhouette: ink, leviOpts: LEVI_X });
      ctx.restore();
      shards(ctx, smash + 0.05 + 0.04 * f, smash, Cs[0] + 30, Cs[1] + 40, { n: 22, seed: 5, speed: 1400, size: 26, color: ink });
    });
    return;
  }
  const dt = t - smash;
  // from far off: Deku at the top of the frame, arm thrown down, the pressure cone punching through the cloud deck
  const cam = { x: 0, y: 10, zoom: 1.04 + 0.05 * dt, rot: -0.3 };
  const R = 760 * outCubic(dt / 0.55);
  const V = city.view(ctx, 'high_sky', { cam, t, seed: CITY, part: { x: 980, y: 620, r: Math.round(R / 8) * 8 } });
  const Fw = [960, 440];
  const len = 1050 * outCubic(dt / 0.45);
  ctx.save();
  V.apply(ctx);
  // the cloud deck below him, torn open by the cone and shoved back in billows
  cloudDeck(ctx, t, Fw[0], 770, 110 + 760 * outCubic(dt / 0.55), { seed: 3, dark: true });
  // the ring of air level with the fist
  const ring = 60 + 1300 * outCubic(dt / 0.6);
  K.shockRing(ctx, Fw[0], Fw[1] + 60, ring, { squash: 0.24, width: 40 * (1 - smooth(dt / 0.7)) + 5, alpha: 0.55 * (1 - smooth(dt / 0.75)), halo: 0.3 });
  // the pressure cone: a pale core inside the vapour bell, rings racing down it
  if (len > 2) {
    const core = ctx.createLinearGradient(Fw[0], Fw[1], Fw[0], Fw[1] + len);
    core.addColorStop(0, 'rgba(255,255,255,0.6)'); core.addColorStop(0.6, 'rgba(225,245,255,0.35)'); core.addColorStop(1, 'rgba(225,245,255,0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.moveTo(Fw[0] - 26, Fw[1] + 20); ctx.lineTo(Fw[0] + 26, Fw[1] + 20); ctx.lineTo(Fw[0] + len * 0.18, Fw[1] + len); ctx.lineTo(Fw[0] - len * 0.18, Fw[1] + len);
    ctx.closePath(); ctx.fill();
  }
  K.vaporCone(ctx, Fw[0], Fw[1] + 30, len, { angle: -Math.PI / 2, t, seed: 4, width: len * 0.8, alpha: 0.75 });
  for (let i = 0; i < 4; i++) {
    const d = (len * (0.25 + 0.25 * i) + 300 * dt) % Math.max(1, len);
    K.shockRing(ctx, Fw[0], Fw[1] + 40 + d, 30 + d * 0.42, { squash: 0.22, width: 14, alpha: 0.6 * (1 - d / Math.max(1, len)), halo: 0.2 });
  }
  // Levi blasted down ahead of it, blades in pieces
  const lv = add(Fw, [60, 200 + 950 * outCubic(dt / 0.7)]);
  drawFighter(ctx, 'levi', pose('knockdown', { rot: 0.4 + 9 * dt }), { x: lv[0], y: lv[1], anchor: 'pelvis', scale: 0.26, facing: -1, t, boil: bo, wind: [0, -1.2], ...LEVI_X, expression: 'hurt' });
  shards(ctx, t, smash, Fw[0] + 10, Fw[1] + 60, { n: 20, seed: 15, speed: 700, gravity: 300, size: 12, life: 1.2 });
  // Deku at the top of it all, fist still driving down: a clear silhouette against the dusk sky
  const dBase = { scale: 0.5, facing: 1, anchor: 'pelvis', ...DEKU, x: Fw[0], y: Fw[1] - 300 };
  const dp = placeBy('deku', DK_DIVE, dBase, (J) => fistOf(J, 'R', 0.35), Fw);
  const DA = drawFighter(ctx, 'deku', DK_DIVE, { ...dBase, x: dp.x, y: dp.y, t, boil: bo, wind: [0, -1.2], expression: 'shout', glowEyes: 1 });
  cowl(ctx, DA, t, { level: 1, seed: 45 });
  blazingArm(ctx, DA, t, { seed: 46, r: 160 });
  const fS = V.toScreen(Fw[0], Fw[1]);
  ctx.restore();
  V.front(ctx);
  // burst lines out of the fist, and only a touch of flash: the picture has to read from the first frame
  K.concentrationLines(ctx, { cx: fS[0], cy: fS[1], n: 80, inner: 160 + 900 * outCubic(dt / 0.5), outer: 2600, color: '#FFFFFF', alpha: 0.3 * (1 - smooth(dt / 0.6)), seed: 47, boil: Math.floor(t * 15) });
  FX.impactFlash(ctx, { t, t0: smash + 2 / FPS, color: '#FFFFFF', dur: 0.2, alpha: 0.12 });
}

/** A deck of dusk clouds along y, split open round cx: puffs inside the hole (half-width gap) are shoved to its rim and billow up. */
function cloudDeck(ctx, t, cx, y, gap, { seed = 1, dark = false } = {}) {
  const rows = [[-60, 0.8, '#563A68', '#3C2652'], [30, 1, dark ? '#6E4C7C' : '#8A6A92', '#4A3260']];
  for (const [dy, sk, fill, shade] of rows) {
    for (let i = 0; i < 16; i++) {
      const bx = cx + (i - 7.5) * 165 + 40 * (H(seed, i, 7) - 0.5);
      const d = bx - cx, sg = d < 0 ? -1 : 1, ad = Math.abs(d);
      const push = Math.max(0, gap - ad);
      const px = bx + sg * (push + 0.12 * gap * Math.exp(-Math.max(0, ad - gap) / 260));
      const py = y + dy - 50 * clamp(push / 220) + 8 * Math.sin(t * 2 + i);
      const pr = (110 + 50 * H(seed, i, 1) + 45 * clamp(push / 220)) * sk;
      K.dustCloud(ctx, px, py, pr, { seed: seed * 11 + i + (dy > 0 ? 50 : 0), t, fill, shade, outline: '#24142E', puffs: 7, flat: 0.45, lineW: 2.5 });
    }
  }
}

// ============================================================================================ S72
// The shockwave hits the street, seen down the boulevard: the white column slams in (impact), a dome of dust
// blooms and a ground ring races at the camera, rubble flies (debris), Levi and Mikasa tumble past the camera on
// either side, the buildings sway on the wave, and the dome swallows the frame into white.

const CAM72 = { x: 0, y: -30, zoom: 1.06, rot: 0 };

function s72(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0;
  const hit = at(P, 'impact', 0, T0), deb = at(P, 'debris', 0, T0 + 0.4);
  const dt = t - hit;
  const bo = boilOf(t);
  // the wave reaches the near facades ~0.45 s after the hit: they lean away and rock back, damped
  const sway = dt > 0.45 ? 0.09 * Math.sin(TAU * 1.4 * (dt - 0.45)) * Math.exp(-(dt - 0.45) / 1.1) : 0;
  const cam = { ...CAM72, zoom: CAM72.zoom + 0.04 * smooth(dt / 3) };
  const shear = (c) => { if (sway) { c.translate(0, 940); c.transform(1, 0, sway, 1, 0, 0); c.translate(0, -940); } };
  ctx.save();
  shear(ctx);
  const V = city.view(ctx, 'wide_boulevard', { cam, t, seed: CITY });
  ctx.restore();
  const Pw = V.project ? V.project(0, 0, 45) : [960, 540];
  // the dome: blooms to a hill of dust in 1.4 s, then rolls at the camera and swallows the frame
  const domeR = 40 + 500 * smooth(dt / 1.4) + 1700 * inCubic((dt - 1.25) / 1.45);
  ctx.save();
  V.apply(ctx);
  // the column of air coming down onto the street
  const colA = dt < 0 ? 0 : clamp(1 - (dt - 0.25) / 0.5);
  if (colA > 0.01) {
    const top = V.toWorld(0, -200)[1];
    const wB = 260 + 200 * outCubic(dt / 0.3), wT = 120;
    ctx.save();
    ctx.globalAlpha = colA;
    const gr = ctx.createLinearGradient(Pw[0] - wB, 0, Pw[0] + wB, 0);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.3, 'rgba(225,245,255,0.85)'); gr.addColorStop(0.5, '#FFFFFF');
    gr.addColorStop(0.7, 'rgba(225,245,255,0.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.moveTo(Pw[0] - wT, top); ctx.lineTo(Pw[0] + wT, top); ctx.lineTo(Pw[0] + wB, Pw[1]); ctx.lineTo(Pw[0] - wB, Pw[1]);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // the ground ring racing at the camera
  if (dt >= 0 && dt < 1.3) {
    const rr = 60 + 2300 * smooth(dt / 1.2);
    K.shockRing(ctx, Pw[0], Pw[1] + 6, rr, { squash: 0.16, width: 54 * (1 - dt / 1.3) + 8, alpha: 0.9 * (1 - dt / 1.3), halo: 0.35 });
  }
  // the dome of dust, rubble thrown out of it
  if (dt >= 0) domeOfDust(ctx, t, Pw[0], Pw[1] + 12, domeR, { seed: 3, light: true, alpha: 1 });
  K.debris(ctx, { seed: 7, t, t0: deb, x: Pw[0], y: Pw[1] - 40, n: 24, speed: 1300, spread: 2.9, angle: -Math.PI / 2, gravity: 1000, size: 20, colors: ROCK, ground: 1150 });
  K.debris(ctx, { seed: 8, t, t0: hit + 0.05, x: Pw[0], y: Pw[1] - 20, n: 14, speed: 800, spread: 2.2, angle: -Math.PI / 2, gravity: 800, size: 11, colors: ROCK });
  // Levi and Mikasa blown out of the blast and past the camera on either side, growing as they come
  const tumble = (who, t0, dur, from, ctrl, to, s0, s1, seed, opts) => {
    const u = clamp((t - t0) / dur);
    if (t < t0 || u >= 1) return;
    const e = smooth(u);
    const p = quad(from, ctrl, to, e);
    drawFighter(ctx, who, pose('knockdown', { rot: -0.6 + (seed % 2 ? 7 : -6) * (t - t0) }), { x: p[0], y: p[1], anchor: 'pelvis', scale: lerp(s0, s1, e), facing: seed % 2 ? 1 : -1, t, boil: bo, wind: [0, -1], ...opts, expression: 'hurt' });
  };
  tumble('levi', hit + 0.06, 1.45, [Pw[0] - 30, Pw[1] - 70], [Pw[0] - 330, Pw[1] - 260], [-380, 820], 0.06, 0.82, 1, LEVI_X);
  tumble('mikasa', hit + 0.16, 1.5, [Pw[0] + 50, Pw[1] - 30], [Pw[0] + 380, Pw[1] - 220], [2300, 860], 0.06, 0.86, 2, MIKASA);
  ctx.restore();
  ctx.save();
  shear(ctx);
  V.front(ctx);
  ctx.restore();
  grit(ctx, t, { y0: 560, y1: 1080, n: 40, seed: 7, speed: 1400, alpha: 0.3 * smooth(dt / 0.4), color: '#F4E6DA' });
  FX.impactFlash(ctx, { t, t0: hit, color: '#FFFFFF', dur: 0.3, alpha: 0.85 });
  wash(ctx, '#FFFFFF', smooth((t - (hit + 1.9)) / 0.8));
  drawLines(g, t, P, S, {});
}

/** A rolling dome of dust centred on its base (x, y), radius r: a soft fill, then puffy billows along its rim. */
function domeOfDust(ctx, t, x, y, r, { seed = 1, light = false, alpha = 1, squash = 0.62, n = 13 } = {}) {
  if (r <= 2 || alpha <= 0.01) return;
  const fill = light ? '#FFF6EC' : '#D6BCA9', shade = light ? '#E6CFC0' : '#A88C84', outline = light ? '#B89C94' : '#6E5560';
  ctx.save();
  ctx.globalAlpha *= alpha;
  const gr = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
  gr.addColorStop(0, fill); gr.addColorStop(0.75, fill); gr.addColorStop(1, FX.rgba(fill, 0.0));
  ctx.fillStyle = gr;
  ctx.beginPath(); ctx.ellipse(x, y, r * 1.02, r * squash * 1.02, 0, Math.PI, TAU); ctx.lineTo(x + r, y + r * 0.08); ctx.lineTo(x - r, y + r * 0.08); ctx.closePath(); ctx.fill();
  for (let i = 0; i < n; i++) {
    const a = Math.PI + (i + 0.5) / n * Math.PI + (H(seed, i, 1) - 0.5) * 0.12;
    const pr = r * (0.22 + 0.1 * H(seed, i, 2));
    const px = x + Math.cos(a) * r * 0.86, py = y + Math.sin(a) * r * squash * 0.86;
    K.dustCloud(ctx, px, py, pr, { seed: seed * 17 + i, t, fill, shade, outline, puffs: 7, flat: 0.2, lineW: Math.max(1.5, pr * 0.025) });
  }
  // the skirt: low billows rolling out along the ground hide the dome's flat base
  const m = Math.max(3, Math.round(n * 0.6));
  for (let i = 0; i < m; i++) {
    const u = (i + 0.5) / m - 0.5;
    const pr = r * (0.16 + 0.06 * H(seed, i, 5));
    K.dustCloud(ctx, x + u * r * 2.05, y + r * 0.02, pr, { seed: seed * 29 + i, t, fill, shade, outline, puffs: 6, flat: 0.55, lineW: Math.max(1.5, pr * 0.025) });
  }
  ctx.restore();
}

// ============================================================================================ S73
// Silence and wind. From white, far above: the dust cloud rolling out over the city. Then the street, deep in
// the dust: two silhouettes still on their feet, Bakugo swaying in front, battered Naoya behind him.

const CAM73 = camAt(960, 650, 1.0, 0);
const CAM73B = camAt(980, 650, 1.32, 0);
const BK73 = city.toWorld(CAM73B, 800, 935), NY73 = city.toWorld(CAM73B, 1150, 862);

function s73(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0;
  const cut = T0 + 1.3;
  if (t < cut) s73City(ctx, t, T0, cut); else s73Street(ctx, t, cut, S.t1);
  drawLines(g, t, P, S, {});
}

function s73City(ctx, t, t0, t1) {
  const k = clamp((t - t0) / (t1 - t0));
  const cam = { ...CAM73, y: CAM73.y - 20 * k, zoom: 1.0 + 0.04 * k };
  const V = city.view(ctx, 'high_sky', { cam, t, seed: CITY });
  ctx.save();
  V.apply(ctx);
  const R = 600 + 130 * k + 40 * (t - t0);
  dustMountain(ctx, t, 1000, 912, R, { seed: 6, t0 });
  ctx.restore();
  V.front(ctx);
  grit(ctx, t, { y0: 260, y1: 1000, n: 44, seed: 11, speed: 560, alpha: 0.26, color: '#E4CDBE', len: [120, 380] });
  FX.embers(ctx, { t, seed: 43, n: 40, wind: 70, rise: 30, alpha: 0.6, ash: 0.8, size: 1.1 });
  wash(ctx, '#FFFFFF', 1 - smooth((t - t0) / 0.75));
}

/**
 * The dust cloud over the city: a heavy, rolling mountain of dust with its base on (x, y), radius r. A dark dense
 * body, three rings of billows (shadowed back, mid, sunlit front) creeping round as it rolls, a low dark surge
 * along the ground, the low sun catching its left flank, and rubble falling out of it.
 */
function dustMountain(ctx, t, x, y, r, { seed = 1, t0 = 0 } = {}) {
  const body = ctx.createLinearGradient(0, y - r * 0.75, 0, y);
  body.addColorStop(0, '#7A6068'); body.addColorStop(0.6, '#5C4650'); body.addColorStop(1, '#3A2A34');
  ctx.save();
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.ellipse(x, y, r * 0.96, r * 0.7, 0, Math.PI, TAU); ctx.closePath(); ctx.fill();
  const rings = [
    [1.0, 0.66, 17, 0.2, '#6A5260', '#4A3846'],
    [0.86, 0.74, 14, 0.21, '#86696E', '#5E4852'],
    [0.66, 0.82, 11, 0.2, '#A88A84', '#7A5E64'],
  ];
  rings.forEach(([kr, sq, n, pk, fill, shade], li) => {
    for (let i = 0; i < n; i++) {
      // rolling: each billow creeps up and over the crest and swells and settles as it goes
      const a = Math.PI + ((i + 0.5) / n + 0.012 * (t - t0) * (li + 1)) * Math.PI;
      if (a > TAU + 0.05) continue;
      const pr = r * (pk + 0.07 * H(seed, i + 20 * li, 2)) * (0.92 + 0.08 * Math.sin(t * 1.1 + i * 1.9));
      const px = x + Math.cos(a) * r * kr * 0.84, py = y + Math.sin(a) * r * kr * sq * 0.9;
      K.dustCloud(ctx, px, py, pr, { seed: seed * 17 + i + 40 * li, t, fill, shade, outline: shade, puffs: 8, flat: 0.3, lineW: 1.1 });
    }
  });
  // the low sun at the left catches the flank
  glow(ctx, x - r * 0.75, y - r * 0.32, r * 0.55, '#FF9A5A', 0.22);
  // a dark surge of dust rolling out along the ground
  for (let i = 0; i < 13; i++) {
    const u = (i + 0.5) / 13 - 0.5, drift = (t - t0) * 60 * Math.sign(u || 1);
    const pr = r * (0.13 + 0.05 * H(seed, i, 9));
    K.dustCloud(ctx, x + u * r * 2.4 + drift + 24 * Math.sin(t * 0.8 + i), y + r * 0.03, pr, { seed: seed * 31 + i, t, fill: '#4E3C46', shade: '#33262E', outline: '#33262E', puffs: 7, flat: 0.6, lineW: 1 });
  }
  // rubble thrown out of the front, raining back down
  K.debris(ctx, { seed: seed + 70, t, t0: t0 - 0.6, x, y: y - r * 0.45, n: 18, speed: 520, spread: 2.6, angle: -Math.PI / 2, gravity: 420, size: 9, colors: ROCK });
  ctx.restore();
}

function s73Street(ctx, t, t0, t1) {
  const k = clamp((t - t0) / (t1 - t0));
  const bo = boilOf(t);
  const cam = { ...CAM73B, zoom: CAM73B.zoom + 0.1 * smooth(k) };
  const V = city.view(ctx, 'crater', { cam, t, seed: CITY });
  const sB = V.scaleAt(BK73[1]), sN = V.scaleAt(NY73[1]);
  skyHaze(ctx, 0.72);
  ctx.save();
  V.apply(ctx);
  dustRoll(ctx, t, 600, { seed: 21, alpha: 0.75, n: 7, y: 800 });
  // battered Naoya behind, barely standing
  const nSway = 0.05 * Math.sin(t * 2.1 + 1);
  drawFighter(ctx, 'naoya', pose('sway', { rot: nSway, head: 0.45, lookY: 0.6 }), { x: NY73[0], y: NY73[1], scale: sN, facing: -1, t, boil: bo, wind: [-0.8, -0.1], ...NAOYA, silhouette: '#45363E' });
  dustRoll(ctx, t, 600, { seed: 22, alpha: 0.4, n: 5, y: 860 });
  // Bakugo in front, swaying
  const bSway = 0.06 * Math.sin(t * 1.7);
  drawFighter(ctx, 'bakugo', pose('sway', { rot: bSway }), { x: BK73[0], y: BK73[1], scale: sB, facing: -1, t, boil: bo, wind: [-0.8, -0.1], ...BAKU_X, silhouette: '#2A2027' });
  dustRoll(ctx, t, 640, { seed: 23, alpha: 0.55, n: 6, y: 960 });
  ctx.restore();
  V.front(ctx);
  wash(ctx, '#C9A894', 0.22);
  grit(ctx, t, { y0: 380, y1: 1080, n: 44, seed: 13, speed: 700, alpha: 0.3, color: '#F0DDCF', len: [100, 320] });
  vignette(ctx, 0.35, '#3A2A2E');
}

/** The dusty air over a street view (screen space): heavier at the top, the sun a pale disc through it; warm 0..1 turns it golden. */
function skyHaze(ctx, a, warm = 0) {
  ctx.save();
  const gr = ctx.createLinearGradient(0, 0, 0, SH);
  gr.addColorStop(0, FX.rgba(K.mixHex('#CDB3A1', '#F2C48C', warm), a));
  gr.addColorStop(0.6, FX.rgba(K.mixHex('#B89A8C', '#D9A07A', warm), a * 0.8));
  gr.addColorStop(1, FX.rgba(K.mixHex('#8E7470', '#A8766A', warm), a * 0.55));
  ctx.fillStyle = gr;
  ctx.fillRect(-40, -40, SW + 80, SH + 80);
  ctx.restore();
  glow(ctx, 420, 260, 300 + 120 * warm, '#FFE6C8', (0.35 + 0.25 * warm) * a);
}

/** A band of rolling dust puffs drifting toward screen-left at height y (fighter plane). */
function dustRoll(ctx, t, speed, { seed = 1, alpha = 0.6, n = 6, y = 880, r = 160 } = {}) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  const span = 2600;
  for (let i = 0; i < n; i++) {
    const x = 2200 - ((t * speed * (0.6 + 0.4 * H(seed, i, 1)) + H(seed, i, 2) * span) % span);
    const pr = r * (0.7 + 0.6 * H(seed, i, 3));
    K.dustCloud(ctx, x, y + 40 * (H(seed, i, 4) - 0.5), pr, { seed: seed * 13 + i, t, fill: '#C9AE9E', shade: '#9C8078', outline: '#8A6E70', puffs: 8, flat: 0.35, lineW: 1.2 });
  }
  ctx.restore();
}

// ============================================================================================ S74
// The last second, in the thinning dust. A heartbeat. Naoya lurches forward in stuttering 24-fps steps (the
// afterimage cue), palm reaching for Bakugo's back. Bakugo, without turning, flicks his hand back over his
// shoulder and snaps: one tiny pop in Naoya's face (explode_s). A beat of silence, Naoya's eyes go out, and he
// topples face down past Bakugo on the thud.

const CAM74 = camAt(960, 640, 1.7, 0);
const BK74 = city.toWorld(CAM74, 740, 1000);                  // = fsOutro's BKP: Bakugo's feet
const NY74 = [1130, 835], NY74_DOWN = [980, 835];               // Naoya's feet line; where S77 finds him face down (fsOutro's NYP)
const NY_DOWN = pose('faceDown', { rot: 1.57, sL: -0.15, eL: 0.2, sR: 3.0, eR: 0.08, expr: 'out' });   // fsOutro's NY_BASE
const POP74 = city.toWorld(CAM74, 885, 405);                  // about where the pop goes off, between the two heads

function s74(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0;
  const step = at(P, 'afterimage', 0, T0 + 0.8), pop = at(P, 'explode_s', 0, T0 + 1.8), thud = at(P, 'thud', 0, T0 + 2.8);
  const bo = boilOf(t);
  const hold = smooth((t - pop) / 0.6) * (1 - smooth((t - thud) / 0.3));
  // a snap zoom onto the two heads for the snap and the beat of silence, then back out for the topple
  const zk = smooth((t - (pop - 0.24)) / 0.2) * (1 - smooth((t - (thud - 0.48)) / 0.3));
  const bx = 960 + CAM74.x + 10 * smooth((t - T0) / 3), by = 540 + CAM74.y, bz = CAM74.zoom + 0.06 * smooth((t - T0) / 1.5);
  const cam = camAt(lerp(bx, POP74[0], zk), lerp(by, POP74[1] + 30, zk), bz * (1 + 0.7 * zk) + 0.04 * hold, 0);
  const V = city.view(ctx, 'crater', { cam, t, seed: CITY });
  const sB = V.scaleAt(BK74[1]), sN = V.scaleAt(NY74[1]);
  // the dust settles and the low sun breaks through, warming toward the outro's golden light
  const warm = 0.2 + 0.8 * smooth((t - (pop - 0.2)) / 1.5);
  skyHaze(ctx, 0.42, warm);
  const tintTo = K.mixHex('#B99A8A', '#D9A46E', warm);
  const tint = (hex) => K.mixHex(hex, tintTo, 0.17);

  // Bakugo: swaying, never turning; the near hand flicks back over his shoulder for the snap
  const bOpt = { x: BK74[0], y: BK74[1], scale: sB, facing: -1, t, boil: bo, wind: [-0.6, -0.1], ...BAKU_X, colors: tint };
  const bBase = pose('sway', { rot: 0.05 * Math.sin(t * 1.7), expr: 'hurt' });
  const BJ = joints('bakugo', bBase, bOpt);
  const flick = smooth((t - (pop - 0.14)) / 0.12) * (1 - smooth((t - (thud - 0.2)) / 0.4));
  let bPose = bBase;
  if (flick > 0.001) {
    const hpx = sB * 1000 * 172 / 180;
    const target = [BJ.shoulderR[0] + 0.06 * hpx, BJ.shoulderR[1] - 0.03 * hpx];
    const rest = fistOf(BJ, 'R', 0.2);
    bPose = reach({ ...bBase, handR: 'point' }, 'handR', mixP(rest, target, flick), { who: 'bakugo', ...bOpt, bend: -1 });
  }
  // Naoya: battered stand, the stuttering lunge, the pop, the stare, the topple. He lunges along his own feet line
  // to x = 980 and falls there into fsOutro's face-down pose, so S77 finds him exactly where he landed.
  const nOpt = { scale: sN, facing: -1, t, boil: bo, wind: [-0.6, -0.1], ...NAOYA, dirt: 0.65, colors: tint };
  const N0 = NY74, N1 = NY74_DOWN;
  const nAt = (u) => [lerp(N0[0], N1[0], u), N0[1]];
  // where his palm stops: just short of Bakugo's back, below the shoulder (the arm is solved onto it)
  const back = [Math.max(BJ.shoulderR[0], BJ.shoulderL[0]) + 0.12 * sB * 1000, lerp(BJ.neck[1], BJ.pelvis[1], 0.3)];
  const onBack = (q, p) => reach(q, 'handR', back, { who: 'naoya', ...nOpt, x: p[0], y: p[1] });
  const nReach = pose('palmTouch', { lean: 0.3, sR: 1.45, eR: 0.08 });
  const N_STAND = pose('sway', { rot: -0.03, head: 0.35, lookY: 0.4, expr: 'hurt' });
  const N_STIFF = pose('palmTouch', { lean: 0.2, sR: 1.3, eR: 0.15, head: -0.15, expr: 'out' });
  const fallU = smooth((t - (thud - 0.38)) / 0.38);
  const dS = (u, ghost, alpha) => {
    const p = nAt(u);
    let q, expr;
    if (t < pop) {
      q = lerpPose(N_STAND, nReach, smooth(u * 1.4));
      if (u > 0.5) q = lerpPose(q, onBack(q, p), smooth((u - 0.5) / 0.5));
      expr = u > 0.05 ? 'shout' : 'hurt';
    } else if (fallU <= 0) {
      q = onBack(lerpPose(nReach, N_STIFF, smooth((t - pop) / 0.25)), p);
      q = { ...q, head: q.head - 0.25 * Math.exp(-(t - pop) / 0.15) };
      expr = t < pop + 0.18 ? 'shocked' : 'out';
    } else { q = lerpPose(onBack(N_STIFF, p), NY_DOWN, fallU * fallU); expr = 'out'; }
    return drawFighter(ctx, 'naoya', q, { ...nOpt, x: p[0], y: p[1], expression: expr, ...(ghost ? { colors: GHOST, alpha } : {}) });
  };

  ctx.save();
  V.apply(ctx);
  const clear = smooth((t - (thud - 0.5)) / 0.5);           // the drifting dust thins for the last image
  dustRoll(ctx, t, 260, { seed: 31, alpha: 0.4 - 0.32 * clear, n: 6, y: 830 });
  // the landing dust: soft, low and outline-free, puffing out along the ground beside his body (drawn behind him)
  if (fIn(t, thud) >= 0) {
    const J = joints('naoya', NY_DOWN, { ...nOpt, x: N1[0], y: N1[1] });
    const xs = [J.head[0], J.ankleR[0], J.ankleL[0], J.pelvis[0]];
    groundPuff(ctx, t, thud, Math.min(...xs), Math.max(...xs), N1[1], sN, { seed: 17 });
  }
  let NA = null;
  for (const st of FX.afterimageSteps(t, step, step + 0.85, 4, { ease: (u) => 1 - (1 - u) ** 2, alpha: 0.5 })) NA = dS(st.u, st.ghost, st.alpha);
  const BA = drawFighter(ctx, 'bakugo', bPose, { ...bOpt, expression: t >= pop - 0.05 ? 'smirk' : 'hurt' });
  // the pop: one tiny explosion between his fingertips and Naoya's face
  if (NA && BA) {
    const fp = BA.tipR || BA.handR;
    const pp = fp ? mixP(fp, NA.head, 0.6) : NA.head;
    FX.explosion(ctx, pp[0], pp[1], 22 * sB / 0.38, { t, t0: pop, seed: 11, size: 'pop', debris: false });
    if (fIn(t, pop) >= 0 && fIn(t, pop) < 4) K.twinkle(ctx, pp[0], pp[1], (34 - 6 * fIn(t, pop)) * sB / 0.38, { rot: 0.4, color: '#FFFFFF', glow: '#FFB13B' });
    if (t >= pop && t < pop + 1.2) smokeTrail(ctx, t, pop + 0.15, (tt) => add(NA.head, [12, -30 - 90 * (tt - pop)]), { every: 0.12, seed: 4, r: 14, life: 1.0, fill: '#8A7A80', shade: '#5E5058' });
  }
  dustRoll(ctx, t, 300, { seed: 32, alpha: 0.3 * (1 - clear), n: 5, y: 1080, r: 120 });   // low in front, clear of his boots
  ctx.restore();
  V.front(ctx);
  sunRays(ctx, 0.3 * smooth((t - pop) / 1.2));
  grit(ctx, t, { y0: 420, y1: 1080, n: 34, seed: 17, speed: 500, alpha: 0.22, color: '#F0DDCF', len: [80, 260] });
  vignette(ctx, 0.3 + 0.35 * pulse(t, heartbeats(T0, 4), 0.16) + 0.2 * hold, '#2A1E22');
  wash(ctx, '#1A1418', 0.08 * hold);
  drawLines(g, t, P, S, {});
}

/**
 * A body landing in the dust: soft, outline-free, low clouds puffing out sideways along the ground line y from both
 * ends of the body (x0..x1), mostly beyond them; thin six frames after t0 and nearly gone by twelve.
 */
function groundPuff(ctx, t, t0, x0, x1, y, s, { seed = 1 } = {}) {
  const dt = t - t0;
  if (dt < 0 || dt > 0.6) return;
  const a = 0.6 * Math.exp(-dt / 0.12);
  if (a < 0.01) return;
  const k = s / 0.33, spread = outCubic(dt / 0.35);
  ctx.save();
  for (let i = 0; i < 8; i++) {
    const side = i % 2 ? 1 : -1, j = i >> 1;
    const base = side < 0 ? x0 : x1;
    const x = base + side * k * (10 + 26 * j + (70 + 40 * H(seed, i, 1)) * spread);
    const rx = k * (38 + 26 * H(seed, i, 2)) * (0.6 + 0.8 * spread), ry = rx * (0.32 + 0.08 * H(seed, i, 3));
    const cy = y - ry * 0.55 - k * 6 * spread;
    const gr = ctx.createRadialGradient(x, cy, 0, x, cy, rx);
    gr.addColorStop(0, FX.rgba('#D8BCA6', a * (0.9 - 0.1 * j)));
    gr.addColorStop(1, FX.rgba('#D8BCA6', 0));
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.ellipse(x, cy, rx, ry, 0, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

/** Soft shafts of low sunlight fanning down from the upper left through the dust (screen space). */
function sunRays(ctx, a) {
  if (a <= 0.003) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const o = [180, -160];
  for (let i = 0; i < 7; i++) {
    const ang = 0.38 + i * 0.11 + 0.03 * Math.sin(i * 2.3), w = 0.025 + 0.02 * H(77, i, 1);
    const L = 2600;
    const gr = ctx.createLinearGradient(o[0], o[1], o[0] + Math.cos(ang) * 1400, o[1] + Math.sin(ang) * 1400);
    gr.addColorStop(0, FX.rgba('#FFD9A0', a * (0.5 + 0.5 * H(77, i, 2))));
    gr.addColorStop(1, FX.rgba('#FFB070', 0));
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.moveTo(o[0], o[1]);
    ctx.lineTo(o[0] + Math.cos(ang - w) * L, o[1] + Math.sin(ang - w) * L);
    ctx.lineTo(o[0] + Math.cos(ang + w) * L, o[1] + Math.sin(ang + w) * L);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
