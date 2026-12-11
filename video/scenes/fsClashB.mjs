// fsClashB: shots S18-S27 of "Deku & Bakugo vs Levi, Mikasa & Naoya" (treatments/fight-vs.md): the clash, second half.
//   S18 Between the towers: Bakugo rockets on explosions, Mikasa swings in on her wires; his blast blooms a hair under
//       her feet and her gas burst jets her clear (wide), then a tracking shot alongside them: her swing, blade on
//       gauntlet (clang, sparks, a two-frame hold), his point-blank pop shoves her off and she hooks away.
//   S19 Mikasa slips under his palm blast and spin-kicks him in the chest; he spirals down between the towers.
//   S20 Inches above the asphalt he stops his fall with a blast, shouts, and blows her back through an office window.
//   S21 Naoya on a rooftop edge over the boulevard, bored, watching Deku and Levi clash far below; he leans and is gone.
//   S22 His 24-fps zig-zag down the facade and across the street, a trail of afterimages, to Bakugo's back: "Too slow."
//   S23 A tap on the shoulder: Bakugo freezes mid-turn into a flat cel in a sprocket frame. PROJECTION SORCERY.
//   S24 Naoya's spin kick shatters the cel; Bakugo is launched through a storefront in a burst of glass and dust.
//   S25 Deku turns: "KACCHAN!"; Full Cowl flares, eyes blazing; he kicks off and cracks the street.
//   S26 ST. LOUIS SMASH hits only Naoya's afterimage; the shockwave flattens a car and shreds his sleeves.
//   S27 Surrounded: Levi drops onto a car roof, Mikasa lands, Naoya strolls in; a slow orbit as the riser builds.
// Plan: tools/fight_plan.py (S18-S27); look: treatments/fight-vs.md; brief: treatments/fight-shots-brief.md.
// Pure: every frame is a function of (t, P, S); randomness from seeded hashes; all words come from drawLines.

import { drawFighter, drawFace, pose, lerpPose, reach, joints, duotone } from './lib/anime/fighters.mjs';
import * as FX from './lib/anime/fx.mjs';
import * as city from './lib/anime/city.mjs';
import {
  SW, SH, FPS, clamp, lerp, smooth, outCubic, inCubic, boilOf, reached, cue, cues, shake, wash, letterbox, drawLines,
} from './lib/anime/shotkit.mjs';
import * as K from './lib/amkit.mjs';

export const meta = { type: 'fight', budgetMs: 300 };
export const defaults = {};

const SHOTS = { S18: s18, S19: s19, S20: s20, S21: s21, S22: s22, S23: s23, S24: s24, S25: s25, S26: s26, S27: s27 };
export function draw(g, t, F, P, S) { const f = SHOTS[P.shot]; if (f) f(g, t, F, P, S); }

// ============================================================================================ helpers

const INK = '#0B0B12';
const PAPER = '#FFFFFF';
const TAU = Math.PI * 2;
const H = K.hash01;
const SEED = 1;                                               // one city seed for every shot
const DUST = { fill: '#BCA19B', shade: '#6F5B6B' };          // street dust in the dusk light
const SMOKE = { fill: '#85757F', shade: '#463C4C' };         // explosion smoke puffs
const ROCK = ['#6C5C70', '#4A3E52', '#857487'];
const GHOST = duotone('#16323E', '#DDFBFF');                  // Naoya's afterimages
const DEKU = { hood: 'down', mask: 'down', cape: 'torn' };    // Deku since S15: hood and guard down, cape torn

const fr = (t) => Math.floor(t * FPS + 0.5);
/** Frames since an event (0 on the event's own frame; negative before). */
const fIn = (t, t0) => (t0 === undefined ? -999 : fr(t) - fr(t0));
const camAt = (x, y, zoom = 1, rot = 0) => ({ x: x - SW / 2, y: y - SH / 2, zoom, rot });
const mixA = (a, b, u) => a.map((v, i) => lerp(v, b[i], u));
const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const add = (a, d, k = 1) => [a[0] + d[0] * k, a[1] + d[1] * k];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const mixP = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
const unit = (a, b) => { const d = dist(a, b); return d > 1e-6 ? [(b[0] - a[0]) / d, (b[1] - a[1]) / d] : [1, 0]; };
const wrapA = (a) => a - TAU * Math.round(a / TAU);
const bell = (t, t0, a, b) => (t < t0 ? smooth((t - (t0 - a)) / a) : 1 - smooth((t - t0) / b));
const mix3 = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
/** How far a heading (screen angle, clockwise from +x) dips below a fighter's forward horizontal. */
const devOf = (theta, facing) => wrapA(facing > 0 ? theta : Math.PI - theta);
/** The screen heading of a path function at tt. */
const heading = (f, tt, h = 0.025) => { const a = f(tt - h), b = f(tt + h); return Math.atan2(b[1] - a[1], b[0] - a[0]); };
/** A head-first flying pose (blastFly) laid along a heading. */
const flyAlong = (p, theta, facing = 1) => ({ ...p, rot: Math.PI / 2 + devOf(theta, facing) });

/** Catmull-Rom through keyed values [[time, v1, v2, ...]], held at both ends. */
function keyed(keys, t) {
  const n = keys.length;
  if (t <= keys[0][0]) return keys[0].slice(1);
  if (t >= keys[n - 1][0]) return keys[n - 1].slice(1);
  let i = 0;
  while (i < n - 2 && t > keys[i + 1][0]) i++;
  const k0 = keys[Math.max(0, i - 1)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(n - 1, i + 2)];
  const span = k2[0] - k1[0];
  if (!(span > 1e-6)) return k2.slice(1);
  const u = clamp((t - k1[0]) / span), u2 = u * u, u3 = u2 * u;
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
    if (t < tb) return tb - ta > 1e-6 ? lerpPose(pa, pb, (e || smooth)((t - ta) / (tb - ta))) : pb;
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
  if (A.forearmR) pts.push(A.forearmR[0]);
  if (A.forearmL) pts.push(A.forearmL[0]);
  FX.cowlLightning(ctx, pts.filter(Boolean), { t, seed, level, alpha, width });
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
  if (alpha <= 0.01 || w <= 1 || h <= 1) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = '#CFF6FF';
  ctx.lineWidth = Math.max(1.5, w * 0.018);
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

/** Tumbling, glinting glass shards thrown from (x, y) at t0 (closed form). */
function glass(ctx, { t, t0, x, y, n = 20, seed = 1, speed = 700, spread = 2.4, angle = -Math.PI / 2, gravity = 1500, size = 14, alpha = 1, life = 2 }) {
  const dt = t - t0;
  if (t0 === undefined || dt < 0 || dt > life) return;
  ctx.save();
  ctx.lineJoin = 'round';
  for (let i = 0; i < n; i++) {
    const a = angle + (H(seed, i, 1) - 0.5) * spread, sp = speed * (0.3 + 0.7 * H(seed, i, 2));
    const px = x + Math.cos(a) * sp * dt, py = y + Math.sin(a) * sp * dt + 0.5 * gravity * dt * dt;
    const r = size * (0.5 + H(seed, i, 3)), rot = H(seed, i, 4) * TAU + (H(seed, i, 5) - 0.5) * 16 * dt;
    const glint = Math.sin(rot * 2 + i * 1.7);
    const fade = alpha * clamp((life - dt) / 0.5);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(rot);
    ctx.globalAlpha = fade * 0.92;
    ctx.beginPath();
    ctx.moveTo(-r * 0.6, -r * 0.2); ctx.lineTo(r * 0.75, -r * 0.45); ctx.lineTo(r * 0.1, r * 0.6);
    ctx.closePath();
    ctx.fillStyle = glint > 0.8 ? '#FFFFFF' : '#BFE6F2';
    ctx.fill();
    ctx.lineWidth = Math.max(1, r * 0.12);
    ctx.strokeStyle = '#34505E';
    ctx.stroke();
    ctx.restore();
    if (glint > 0.93) K.twinkle(ctx, px, py, r * 1.7, { alpha: fade, rot: 0.3 });
  }
  ctx.restore();
}

/** Deku's torn right sleeve (since S15): a ragged slit along the upper arm showing the black under-suit. */
function sleeveTear(ctx, A, k, seed = 3) {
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

/** Scraps of torn fabric flying off (x, y) from t0. */
function scraps(ctx, { t, t0, x, y, n = 6, seed = 1, speed = 260, angle = -2.4, spread = 1.4, size = 10, color = '#2F5A3A', dark = '#1E3B27' }) {
  const dt = t - t0;
  if (t0 === undefined || dt < 0 || dt > 1.2) return;
  ctx.save();
  ctx.globalAlpha *= clamp((1.2 - dt) / 0.4);
  ctx.lineJoin = 'round';
  for (let i = 0; i < n; i++) {
    const a = angle + (H(seed, i, 1) - 0.5) * spread, sp = speed * (0.4 + 0.6 * H(seed, i, 2));
    const px = x + Math.cos(a) * sp * dt, py = y + Math.sin(a) * sp * dt + 300 * dt * dt;
    const r = size * (0.6 + 0.8 * H(seed, i, 3)), rot = H(seed, i, 4) * TAU + 9 * dt * (H(seed, i, 5) - 0.5);
    ctx.save();
    ctx.translate(px, py); ctx.rotate(rot);
    ctx.beginPath();
    ctx.moveTo(-r, -r * 0.3); ctx.lineTo(r * 0.8, -r * 0.5); ctx.lineTo(r, r * 0.2); ctx.lineTo(-r * 0.3, r * 0.45);
    ctx.closePath();
    ctx.fillStyle = i % 3 === 0 ? dark : color;
    ctx.fill();
    ctx.lineWidth = Math.max(1, r * 0.18); ctx.strokeStyle = INK; ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/** A burst of dust at (x, y): grows over `grow` s and fades by `life` s. */
function dustBurst(ctx, t, t0, x, y, r, { seed = 1, grow = 0.35, life = 1.1, alpha = 0.95, flat = 0.45, col = DUST } = {}) {
  const dt = t - t0;
  if (t0 === undefined || dt < 0 || dt > life) return;
  const rr = r * (0.45 + 0.75 * outCubic(dt / grow));
  K.dustCloud(ctx, x, y, rr, {
    seed, t, fill: col.fill, shade: col.shade, outline: '#4A3B4C', lineW: Math.max(1.2, rr * 0.03),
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
    const dir = Math.atan2(p[1] - q[1], p[0] - q[0]);
    FX.gasPuff(ctx, p[0], p[1], { t, t0: tk, dir, seed: seed * 37 + k, size: size * (0.8 + 0.4 * H(seed, k, 3)), n: 7 });
  }
}

/** Bakugo's propulsion: pops from his palms every `every` s from tA to tB, left in the world where they fired. */
function popTrail(ctx, t, tA, tB, handsAt, { every = 0.12, r = 30, seed = 1, alpha = 0.9, life = 0.55, smoke = true } = {}) {
  if (tA === undefined || tB === undefined) return;
  for (let k = 0; k < 90; k++) {
    const tk = tA + k * every;
    if (tk > tB + 1e-6 || tk > t + 1e-6) break;
    if (t - tk > life) continue;
    const hs = handsAt(tk);
    for (let j = 0; j < hs.length; j++) {
      const h = hs[j];
      if (!h) continue;
      FX.explosion(ctx, h[0], h[1], r * (0.75 + 0.5 * H(seed, k, j + 1)), {
        t, t0: tk, size: 'pop', seed: seed * 53 + k * 3 + j, alpha: alpha * clamp((life - (t - tk)) / 0.2), ring: false, embers: false, smoke, debris: false,
      });
    }
  }
}

/** A trail of smoke puffs left along a path every `every` s from tA (closed form; each puff swells and fades). */
function smokeTrail(ctx, t, tA, tB, at, { every = 0.04, seed = 1, r0 = 12, r1 = 46, life = 0.7, alpha = 0.7 } = {}) {
  if (tA === undefined) return;
  for (let k = 0; k < 80; k++) {
    const tk = tA + k * every;
    if (tk > tB + 1e-6 || tk > t + 1e-6) break;
    const age = t - tk;
    if (age > life) continue;
    const p = at(tk), u = age / life;
    K.dustCloud(ctx, p[0] + (H(seed, k, 1) - 0.5) * r0, p[1] - 40 * age, lerp(r0, r1, outCubic(u)) * (0.8 + 0.4 * H(seed, k, 2)), {
      seed: seed * 17 + k, t, fill: SMOKE.fill, shade: SMOKE.shade, outline: '#3A3040', lineW: 1.5, alpha: alpha * (1 - u), grow: 1, flat: 0.2, puffs: 5,
    });
  }
}

/** Screen-space dusk embers and ash drifting over the frame. */
function ash(ctx, t, seed = 2, alpha = 0.85, n = 46) {
  FX.embers(ctx, { t, seed, n, wind: 60, rise: 70, alpha, ash: 0.4 });
}

/** An additive radial glow. */
function glow(ctx, x, y, r, color, alpha) {
  if (alpha <= 0.003 || r <= 1) return;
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

/** Shredded sleeve: ragged strips of the haori hanging off a forearm ([elbow, wrist]), swaying with t. */
function tatters(ctx, fa, t, { seed = 1, n = 6, color = '#1C1C22', rim = '#3C3A4A', wind = 0.3 } = {}) {
  if (!fa) return;
  const [e, w] = fa;
  const L = dist(e, w);
  if (L < 6) return;
  ctx.save();
  ctx.lineJoin = 'round';
  for (let i = 0; i < n; i++) {
    const u = 0.12 + 0.8 * (i / Math.max(1, n - 1));
    const r = mixP(e, w, u);
    const len = L * (0.28 + 0.4 * H(seed, i, 1)), wd = L * (0.07 + 0.05 * H(seed, i, 2));
    const sway = Math.sin(t * 7 + i * 1.9) * 0.18 - wind;
    const dx = Math.sin(sway) * len, dy = Math.cos(sway) * len;
    const tip = [r[0] + dx, r[1] + dy];
    ctx.beginPath();
    ctx.moveTo(r[0] - wd, r[1]);
    ctx.quadraticCurveTo(r[0] - wd * 0.6 + dx * 0.5, r[1] + dy * 0.5, tip[0] - wd * 0.3, tip[1]);
    ctx.lineTo(tip[0] + wd * 0.1, tip[1] - len * 0.12);
    ctx.lineTo(tip[0] + wd * 0.4, tip[1] + len * 0.04);
    ctx.quadraticCurveTo(r[0] + wd * 0.6 + dx * 0.5, r[1] + dy * 0.5, r[0] + wd, r[1]);
    ctx.closePath();
    ctx.fillStyle = color; ctx.fill();
    ctx.lineWidth = Math.max(1, L * 0.02); ctx.strokeStyle = INK; ctx.stroke();
    ctx.strokeStyle = rim; ctx.lineWidth = Math.max(0.8, L * 0.008);
    ctx.beginPath(); ctx.moveTo(r[0] + wd * 0.5, r[1] + len * 0.1); ctx.lineTo(tip[0] + wd * 0.2, tip[1] - len * 0.15); ctx.stroke();
  }
  ctx.restore();
}

/** Naoya's afterimages: ghosts [{t0, x, y, p, o}] fading over `fade` s; the newest `rich` in duotone, older ones as pale silhouettes. */
function ghostTrail(ctx, t, steps, { fade = 0.55, a0 = 0.6, rich = 2, frames = true } = {}) {
  const live = steps.filter((s) => s.t0 <= t + 1e-6 && t - s.t0 < fade);
  live.forEach((s, i) => {
    const a = a0 * (1 - (t - s.t0) / fade);
    if (a <= 0.02) return;
    const o = { ...s.o, x: s.x, y: s.y };
    if (i >= live.length - rich) drawFighter(ctx, 'naoya', s.p, { ...o, colors: GHOST, alpha: a * 0.9 });
    else drawFighter(ctx, 'naoya', s.p, { ...o, silhouette: '#BFEFFF', alpha: a * 0.7 });
    if (frames && i % 2 === 0) {
      const sc = o.scale || 0.3;
      filmFrame(ctx, s.x, s.y - (o.anchor === 'pelvis' ? sc * 120 : sc * 520), sc * 640, sc * 760, a * 0.5);
    }
  });
}

/** The boulevard's right-hand facade plane X: a pane (Y0..Y1 m up, Z0..Z1 m deep), intact before t0, then a jagged
 *  hole with glass teeth round a dark interior, its frame bent, and cracks running out across the wall. */
function facadeHole(ctx, V, X, Y0, Y1, Z0, Z1, { t, t0, seed = 1, pane = '#8FA7BE', cracks = 1 } = {}) {
  const Q = (u, v) => V.project(X, lerp(Y1, Y0, v), lerp(Z0, Z1, u));
  const path = (pts) => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); };
  const quad = [Q(0, 0), Q(1, 0), Q(1, 1), Q(0, 1)];
  const span = dist(quad[0], quad[1]) + dist(quad[0], quad[3]);
  const broken = t0 !== undefined && t >= t0 - 1e-6;
  ctx.save();
  ctx.lineJoin = 'round';
  path(quad);
  if (!broken) {
    const gr = ctx.createLinearGradient(quad[0][0], quad[0][1], quad[2][0], quad[2][1]);
    gr.addColorStop(0, '#F3B47A'); gr.addColorStop(0.45, pane); gr.addColorStop(1, '#3E4366');
    ctx.fillStyle = gr;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = Math.max(1.5, span * 0.012);
    ctx.beginPath();
    const a = Q(0.2, 0.15), b = Q(0.42, 0.8), c = Q(0.5, 0.1), d = Q(0.62, 0.5);
    ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.moveTo(c[0], c[1]); ctx.lineTo(d[0], d[1]);
    ctx.stroke();
  } else {
    // what is left of the pane, then the hole: teeth of glass inset from each edge by hashed depths
    ctx.fillStyle = 'rgba(96,118,150,0.7)';
    ctx.fill();
    const hole = [];
    const m = 6;
    const depth = (i, s) => 0.05 + 0.22 * H(seed, i, s) * (i % 2 ? 1 : 0.35);
    for (let i = 0; i < m; i++) hole.push([i / m, depth(i, 1)]);
    for (let i = 0; i < m; i++) hole.push([1 - depth(i, 2), i / m]);
    for (let i = 0; i < m; i++) hole.push([1 - i / m, 1 - depth(i, 3)]);
    for (let i = 0; i < m; i++) hole.push([depth(i, 4), 1 - i / m]);
    const hp = hole.map(([u, v]) => Q(u, v));
    path(hp);
    const c = Q(0.5, 0.5);
    const gr = ctx.createRadialGradient(c[0], c[1], 0, c[0], c[1], span * 0.6);
    gr.addColorStop(0, '#2A1A2A'); gr.addColorStop(1, '#09060F');
    ctx.fillStyle = gr;
    ctx.fill();
    ctx.strokeStyle = 'rgba(225,240,255,0.8)';
    ctx.lineWidth = Math.max(1, span * 0.006);
    ctx.stroke();
    // scorch round the hole
    const sg = ctx.createRadialGradient(c[0], c[1], span * 0.2, c[0], c[1], span * 0.75);
    sg.addColorStop(0, 'rgba(20,12,24,0.5)'); sg.addColorStop(1, 'rgba(20,12,24,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(c[0] - span, c[1] - span, span * 2, span * 2);
    // cracks across the wall
    if (cracks > 0) {
      ctx.strokeStyle = INK;
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(1.2, span * 0.012);
      const grow = clamp((t - t0) / 0.12);
      for (let i = 0; i < 7; i++) {
        const a = H(seed, i, 7) * TAU, len = (0.25 + 0.5 * H(seed, i, 8)) * grow * cracks;
        const u0 = 0.5 + Math.cos(a) * 0.55, v0 = 0.5 + Math.sin(a) * 0.55;
        ctx.beginPath();
        let p = Q(u0, v0);
        ctx.moveTo(p[0], p[1]);
        for (let s = 1; s <= 3; s++) {
          const w = (H(seed, i, 10 + s) - 0.5) * 0.25;
          p = Q(u0 + Math.cos(a + w) * len * s / 3, v0 + Math.sin(a + w) * len * s / 3);
          ctx.lineTo(p[0], p[1]);
        }
        ctx.stroke();
      }
    }
  }
  path(quad);
  ctx.lineWidth = Math.max(2, span * 0.02);
  ctx.strokeStyle = broken ? '#1A1424' : INK;
  ctx.stroke();
  ctx.restore();
}

// ============================================================================================ S18
// Between the towers (sky_between, seed 1: the left tower's right face is at x = 234, the right tower's left face at
// x = 1450). Wide: the first blast shoots Bakugo up into the gap; Mikasa drops in from the right and hooks the tower
// (zip); his palm blast (explode_s) blooms a hair under her trailing feet, her gas burst jets her up and away (gas),
// and he rockets after her (explode_s). Cut on the second zip to a tracking shot alongside them: she swings the blades
// round (slash), his gauntlet takes them (clang: sparks, a two-frame hold), they grind, his point-blank pop shoves her
// off (explode_s) and she hooks away up-right (zip) with him blasting after her.

const S18_TOWER = { l: 234, r: 1450 };

function s18(g, t, F, P, S) {
  const T0 = S.t0;
  const E = cues(P, 'explode_s'), Z = cues(P, 'zip');
  const c = {
    e1: E[0] ?? T0, e2: E[1] ?? T0 + 0.8, e3: E[2] ?? T0 + 1.6, e4: E[3] ?? T0 + 3.6,
    z1: Z[0] ?? T0 + 0.4, z2: Z[1] ?? T0 + 2.0, z3: Z[2] ?? T0 + 4.0,
    gas: cue(P, 'gas', 0) ?? T0 + 1.2, slash: cue(P, 'slash', 0) ?? T0 + 2.8, clang: cue(P, 'clang', 0) ?? T0 + 3.0,
  };
  if (!reached(t, c.z2)) s18Wide(g, t, P, S, c);
  else s18Track(g, t, P, S, c);
}

function s18Wide(g, t, P, S, c) {
  const { ctx } = g;
  const T0 = S.t0, bo = boilOf(t);
  const sc = 0.3;

  // camera: a slow push into the gap, nudged by each blast
  const kc = smooth(clamp((t - T0) / Math.max(0.1, c.z2 - T0)));
  const cv = [lerp(830, 930, kc), lerp(340, 250, kc), lerp(0.62, 0.7, kc), lerp(0.012, -0.022, kc)];
  const d = sumJ(jolt(t, c.e1, 7, 0.12, 1), jolt(t, c.e2, 12, 0.14, 2), jolt(t, c.e3, 8, 0.12, 3));
  const V = city.view(ctx, 'sky_between', { cam: shaken(camAt(...cv), d), t, seed: SEED });

  // Mikasa: drops in from the right, hooks the tower, swings down and left at him, then jets up and away
  const A1 = [S18_TOWER.r, -800];
  const mKeys = [[T0, 1780, -440], [c.z1, 1600, -110], [c.z1 + 0.2, 1440, 235], [c.e2, 1150, 190], [c.gas, 1010, 90],
    [c.gas + 0.3, 1270, -160], [c.z2, 1450, -340]];
  const mAt = (tt) => keyed(mKeys, tt);
  const mp = mAt(t);
  // Bakugo: shot up out of the first blast, fires at her, rockets after her
  const bKeys = [[T0 - 0.1, -170, 1250], [c.e1, -70, 1150], [c.e1 + 0.4, 400, 780], [c.e2, 760, 560], [c.e2 + 0.3, 690, 600],
    [c.e3, 710, 595], [c.e3 + 0.2, 850, 450], [c.z2, 1150, 190]];
  const bAt = (tt) => keyed(bKeys, tt);
  const bp = bAt(t);

  const aimAng = Math.atan2(mAt(c.e2)[1] - bAt(c.e2)[1], mAt(c.e2)[0] - bAt(c.e2)[0]);
  const aimP = pose('apShot', { air: 1, lift: 40, rot: aimAng, expr: 'shout' });
  const flyP = (tt) => flyAlong(pose('blastFly'), heading(bAt, tt), 1);
  const bPose = (tt) => {
    if (tt < c.e2 - 0.12) return flyP(tt);
    if (tt < c.e2) return lerpPose(flyP(c.e2 - 0.12), aimP, outCubic((tt - (c.e2 - 0.12)) / 0.12));
    if (tt < c.e3 - 0.1) return aimP;
    if (tt < c.e3 + 0.05) return lerpPose(aimP, flyP(c.e3 + 0.05), smooth((tt - (c.e3 - 0.1)) / 0.15));
    return flyP(tt);
  };
  const bOpts = (tt) => ({ x: bAt(tt)[0], y: bAt(tt)[1], anchor: 'pelvis', scale: sc, facing: 1 });
  const palms = (tt) => { const J = joints('bakugo', bPose(tt), bOpts(tt)); return [J.wristR, J.wristL]; };

  // Mikasa's pose: the swing, a curl as the fire passes under her, the gas jet (now facing right, looking back)
  const mFacing = t < c.gas ? -1 : 1;
  const mPose = t < c.gas
    ? poseAt([[T0, pose('fall', { lookY: 0.4 })], [c.z1, pose('odmSwing')], [c.e2, pose('odmSwing', { kR: 1.6, kL: 1.7, hR: 1.2, hL: 1.0 })],
      [c.gas, pose('odmSwing', { kR: 1.5, kL: 1.5, rot: -0.6 })]], t)
    : lerpPose(pose('odmSwing', { rot: -0.9, headTurn: -0.3, lookX: -0.8, lookY: 0.5 }), pose('odmSwing', { rot: -0.6, headTurn: -0.2, lookX: -0.7, lookY: 0.4 }), smooth((t - c.gas) / 0.6));
  const mWind = t < c.gas ? [0.8, -0.5] : [-0.8, 0.6];

  ctx.save();
  V.apply(ctx);
  // behind Bakugo: the launch blast, the propulsion pops, the chase blast
  const pe1 = bAt(c.e1);
  FX.explosion(ctx, pe1[0] - 30, pe1[1] + 110, 105, { t, t0: c.e1, size: 'blast', seed: 31 });
  popTrail(ctx, t, c.e1 + 0.08, c.e2 - 0.16, palms, { every: 0.11, r: 26, seed: 3 });
  if (reached(t, c.e3)) {
    const pp = palms(c.e3);
    FX.explosion(ctx, (pp[0][0] + pp[1][0]) / 2 - 20, (pp[0][1] + pp[1][1]) / 2 + 20, 80, { t, t0: c.e3, size: 'blast', seed: 33 });
  }
  popTrail(ctx, t, c.e3 + 0.08, c.z2, palms, { every: 0.1, r: 24, seed: 5 });
  // Mikasa's gas jet trail
  gasTrail(ctx, t, c.gas + 0.02, c.gas + 0.4, (tt) => add(mAt(tt), [-sc * 70, sc * 50]), { seed: 7, size: 0.55 });

  // his palm blast, blooming just under her trailing feet (behind him: he is nearer the camera)
  const fb = add(mixP(bAt(c.e2), mAt(c.e2), 0.5), [0, 70]);
  FX.explosion(ctx, fb[0], fb[1], 115, { t, t0: c.e2, size: 'blast', seed: 35 });
  drawFighter(ctx, 'bakugo', bPose(t), {
    ...bOpts(t), t, boil: bo, wind: [-Math.cos(heading(bAt, t)) * 0.9, -Math.sin(heading(bAt, t)) * 0.9], dirt: 0.25,
    expression: t < c.e2 - 0.15 ? 'grin' : t < c.e3 ? 'shout' : 'angry',
  });

  const MA = drawFighter(ctx, 'mikasa', mPose, { x: mp[0], y: mp[1], anchor: 'pelvis', scale: sc, facing: mFacing, t, boil: bo, wind: mWind, dirt: 0.15,
    expression: t < c.e2 ? 'determined' : 'angry' });
  // her wire: fired on the zip, let go just after the blast, then falling slack
  const rel = c.e2 + 0.12;
  if (MA && MA.wireR && t < rel) FX.odmWire(ctx, MA.wireR[0], MA.wireR[1], A1[0], A1[1], { t, t0: c.z1, width: 2.4, seed: 3 });
  else if (t >= rel && t < rel + 0.5) {
    const k = (t - rel) / 0.5;
    ctx.save();
    ctx.globalAlpha *= 1 - k;
    ctx.strokeStyle = '#18181E'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(A1[0], A1[1]); ctx.quadraticCurveTo(A1[0] - 80, A1[1] + 500, A1[0] - 160 * k, A1[1] + 700 + 300 * k); ctx.stroke();
    ctx.restore();
  }
  if (MA && MA.nozzle) FX.gasPuff(ctx, MA.nozzle[0], MA.nozzle[1], { t, t0: c.gas, dir: Math.PI * 0.78, seed: 9, size: 1.7 });
  // the fire licks her heels: a few sparks off her boots
  FX.metalSparks(ctx, mAt(c.e2)[0] + 10, mAt(c.e2)[1] + 130, { t, t0: c.e2 + 0.03, dir: -1.2, n: 10, seed: 6, speed: 360, size: 0.45, spread: 1.3 });
  ctx.restore();
  V.front(ctx);

  FX.impactFlash(ctx, { t, t0: c.e2, color: '#FFE6B0', dur: 0.15, alpha: 0.4 });
  FX.impactFlash(ctx, { t, t0: c.e1, color: '#FFE6B0', dur: 0.12, alpha: 0.25 });
  ash(ctx, t, 18, 0.75);
  drawLines(g, t, P, S, {});
}

function s18Track(g, t, P, S, c) {
  const { ctx } = g;
  const T0 = c.z2, T1 = S.t1, bo = boilOf(t);
  const sc = 0.3, v = 960;
  const fc = fIn(t, c.clang);
  const tm = fc >= 0 && fc < 2 ? c.clang : t;                  // the fighters hold for two frames on the clang
  const C = (tt) => [2700 + v * (tt - T0), 380 - 30 * (tt - T0)];
  const cc = C(t);
  const zoom = 1.08 + 0.03 * smooth((t - T0) / (T1 - T0));
  const rot = -0.035 + 0.012 * Math.sin((t - T0) * 1.3);
  const d = sumJ(jolt(t, c.clang, 16, 0.12, 4), jolt(t, c.e4, 12, 0.14, 5), jolt(t, c.z3, 5, 0.1, 6));
  const V = city.view(ctx, 'sky_between', { cam: shaken(camAt(cc[0], cc[1], zoom, rot), d), t, seed: SEED });

  // positions relative to the travelling camera (world px)
  // at the clang her blade's 70% point sits on his front gauntlet (block pose: gauntlet ~(78, -80) from his pelvis at
  // scale 0.3; the diving cut: that blade point ~(-212, 67) from hers), so her pelvis is 290 px right of his, 147 up
  const mRel = (tt) => keyed([[T0, 470, -330], [T0 + 0.4, 330, -190], [c.slash - 0.1, 200, -120], [c.slash, 140, -82], [c.clang, 95, -62],
    [c.e4, 85, -55], [c.e4 + 0.15, 190, -160], [c.z3, 310, -260], [c.z3 + 0.4, 470, -400], [c.z3 + 0.8, 660, -560]], tt);
  const bRel = (tt) => keyed([[T0, -700, 280], [T0 + 0.4, -520, 210], [c.slash - 0.1, -300, 120], [c.slash, -240, 100], [c.clang, -195, 85],
    [c.e4, -205, 92], [c.e4 + 0.2, -380, 230], [c.z3, -420, 250], [c.z3 + 0.4, -300, 160], [c.z3 + 0.8, -120, 40]], tt);
  const mW = (tt) => add(C(tt), mRel(tt));
  const bW = (tt) => add(C(tt), bRel(tt));
  const mp = add(cc, mRel(tm)), bp = add(cc, bRel(tm));

  // Bakugo: flying, the block, the grind, the shove, the chase
  const bFly = (tt) => flyAlong(pose('blastFly'), heading(bW, tt), 1);
  const bBlock = pose('block', { air: 1, lift: 40, lean: 0.3, rot: -0.15 });
  const bShove = pose('apShot', { air: 1, lift: 40, rot: -0.3 });
  const bHit = pose('hit', { air: 1, lift: 40, rot: 0.3 });
  const bPose = (tt) => {
    if (tt < c.slash - 0.16) return bFly(tt);
    if (tt >= c.z3 + 0.1) return bFly(tt);
    return poseAt([[c.slash - 0.16, bFly(c.slash - 0.16)], [c.slash + 0.02, bBlock, outCubic], [c.e4 - 0.06, bBlock], [c.e4, bShove, outCubic],
      [c.e4 + 0.25, bHit], [c.z3 + 0.1, bFly(c.z3 + 0.1)]], tt);
  };
  const bOpts = (tt, at) => ({ x: at[0], y: at[1], anchor: 'pelvis', scale: sc, facing: 1 });
  const palms = (tt) => { const J = joints('bakugo', bPose(tt), bOpts(tt, bW(tt))); return [J.wristR, J.wristL]; };

  // Mikasa: swinging back at him (facing left), the cut, blown off, then turned round and swinging away
  const mFacing = tm < c.e4 + 0.12 ? -1 : 1;
  const mPose = mFacing < 0
    ? poseAt([[T0, pose('odmSwing', { lookX: 0.5 })], [c.slash - 0.14, pose('slashB', { air: 1, lift: 60 })],
      [c.slash + 0.04, pose('slashA', { air: 1, lift: 60, rot: 0.9 }), outCubic], [c.e4, pose('slashA', { air: 1, lift: 60, rot: 0.85, lean: 0.4 })],
      [c.e4 + 0.12, pose('hit', { air: 1, lift: 60, rot: -0.5 }), outCubic]], tm)
    : poseAt([[c.e4 + 0.12, pose('hit', { air: 1, lift: 60, rot: 0.6 })], [c.z3, pose('odmSwing', { rot: -0.5, headTurn: -0.2, lookX: -0.6 })],
      [T1, pose('odmSwing', { rot: -0.8, headTurn: -0.3, lookX: -0.7, lookY: 0.3 })]], tm);

  // the moment of contact: her blade on his raised gauntlet
  const Jc = joints('bakugo', bPose(c.clang), bOpts(c.clang, bW(c.clang)));
  const gR = mixP(Jc.elbowR, Jc.wristR, 0.6), gL = mixP(Jc.elbowL, Jc.wristL, 0.6);
  const gauntletAt = (tt) => {
    const J = joints('bakugo', bPose(tt), bOpts(tt, bW(tt)));
    const a = mixP(J.elbowR, J.wristR, 0.6), b = mixP(J.elbowL, J.wristL, 0.6);
    return a[0] > b[0] ? a : b;
  };
  const contact = gR[0] > gL[0] ? gR : gL;
  const H2 = add(C(T0), [900, -770]), H3 = add(C(c.z3), [980, -820]);

  ctx.save();
  V.apply(ctx);
  popTrail(ctx, t, T0, c.slash - 0.18, palms, { every: 0.1, r: 26, seed: 11 });
  popTrail(ctx, t, c.z3 + 0.12, T1, palms, { every: 0.09, r: 26, seed: 13 });
  gasTrail(ctx, t, c.z3 + 0.02, T1, (tt) => add(mW(tt), [-sc * 80, sc * 60]), { seed: 15, size: 0.5, every: 0.06 });

  const BA = drawFighter(ctx, 'bakugo', bPose(tm), {
    ...bOpts(tm, bp), t, boil: bo, wind: [-1, 0.15], dirt: 0.3,
    expression: tm < c.slash - 0.1 ? 'grin' : tm < c.e4 + 0.1 ? 'grin' : 'angry',
  });
  const MA = drawFighter(ctx, 'mikasa', mPose, { x: mp[0], y: mp[1], anchor: 'pelvis', scale: sc, facing: mFacing, t, boil: bo, wind: [-1, 0.2], dirt: 0.2,
    expression: tm < c.slash - 0.15 ? 'determined' : tm < c.e4 + 0.1 ? 'angry' : 'determined' });
  // her wires: the swing in (let go on the blast), the hook away
  if (MA && MA.wireR && t < c.e4) FX.odmWire(ctx, MA.wireR[0], MA.wireR[1], H2[0], H2[1], { t, t0: T0, width: 2.4, seed: 17 });
  if (MA && MA.wireR && reached(t, c.z3)) FX.odmWire(ctx, MA.wireR[0], MA.wireR[1], H3[0], H3[1], { t, t0: c.z3, width: 2.4, seed: 19 });
  if (MA && MA.nozzle) FX.gasPuff(ctx, MA.nozzle[0], MA.nozzle[1], { t, t0: c.z3 + 0.02, dir: 2.6, seed: 21, size: 1.4 });

  // the cut: a crescent sweeping over the top and down at him
  if (reached(t, c.slash - 0.03) && t < c.clang + 0.3) {
    const sh = add(C(c.slash), mRel(c.slash));
    FX.slashArc(ctx, sh[0] - 10, sh[1] - 50, 150, -0.9, -3.5, { t, t0: c.slash - 0.03, width: 30, life: 0.3 });
  }
  // blade on gauntlet: sparks, a star, then the grind
  FX.metalSparks(ctx, contact[0], contact[1], { t, t0: c.clang, dir: -2.2, n: 28, seed: 23, speed: 950, spread: 2.4, size: 0.9 });
  if (fIn(t, c.clang) >= 0 && fIn(t, c.clang) < 5) {
    const k = fIn(t, c.clang) / 5;
    K.twinkle(ctx, contact[0], contact[1], 120 * (1 - k * 0.5), { rot: 0.3, color: '#FFFFFF', glow: '#FFF3B0', alpha: 1 - k });
    K.shockRing(ctx, contact[0], contact[1], 40 + 140 * outCubic(k), { width: 10 * (1 - k), alpha: 0.8 * (1 - k), halo: 0.3 });
  }
  for (let k = 1; k < 6; k++) {
    const tk = c.clang + k * 0.1;
    if (tk >= c.e4 - 0.02) break;
    if (t < tk) break;
    const at = gauntletAt(tk);
    FX.metalSparks(ctx, at[0] + 6, at[1] - 4, { t, t0: tk, dir: -2.0, n: 7, seed: 25 + k, speed: 520, spread: 1.6, size: 0.5, life: 0.35 });
  }
  // the shove: a point-blank pop between them
  if (reached(t, c.e4)) {
    const at = gauntletAt(c.e4);
    FX.explosion(ctx, at[0] + 30, at[1] - 10, 118, { t, t0: c.e4, size: 'blast', seed: 37 });
  }
  ctx.restore();
  V.front(ctx);

  K.speedStreaks(ctx, { angle: Math.PI, n: 26, color: '#FFFFFF', alpha: 0.26, seed: 27, t, speed: 3000, w: SW, h: SH, thick: 3 });
  if (fc >= 0 && fc < 4) {
    const cs = V.toScreen(contact[0], contact[1]);
    K.concentrationLines(ctx, { cx: cs[0], cy: cs[1], n: 110, inner: 260, outer: 2400, color: PAPER, alpha: 0.45 * (1 - fc / 4), seed: 29, boil: fc });
  }
  FX.impactFlash(ctx, { t, t0: c.clang, color: '#FFFFFF', dur: 0.12, alpha: 0.4 });
  FX.impactFlash(ctx, { t, t0: c.e4, color: '#FFE6B0', dur: 0.15, alpha: 0.45 });
  ash(ctx, t, 20, 0.7);
  drawLines(g, t, P, S, {});
}

// ============================================================================================ S19
// Closer, still in the air and drifting right. Bakugo thrusts a palm and the blast goes off on the whoosh; Mikasa has
// let go of her wire and drops under it, spinning; her heel lands in his chest on the thud (a two-frame hold and a
// black-and-white impact frame). On the second whoosh he spirals away down between the towers, trailing smoke, and the
// camera tilts down after him while she hooks away overhead.

function s19(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0, T1 = S.t1, bo = boilOf(t);
  const w1 = cue(P, 'whoosh', 0) ?? T0 + 0.2, th = cue(P, 'thud', 0) ?? T0 + 0.6, w2 = cue(P, 'whoosh', 1) ?? T0 + 0.8;
  const sc = 0.3;
  const fk = fIn(t, th);
  const tm = fk >= 0 && fk < 2 ? th : t;                       // a two-frame hold on the kick
  const X0 = 5200, Y0 = 430, drift = 420;
  const dx = (tt) => drift * (tt - T0);

  // Bakugo: rising at her, the palm blast, then kicked into a spiral fall
  const bPre = (tt) => keyed([[T0, X0 - 330, Y0 + 80], [w1, X0 - 240, Y0 + 25], [th, X0 - 190, Y0 - 5]], tt);
  const bAt = (tt) => {
    if (tt <= th) { const b = bPre(tt); return [b[0] + dx(tt), b[1]]; }
    const u = tt - th, b = bPre(th);
    return [b[0] + dx(th) + 250 * u - 30 * Math.sin(u * 13), b[1] + 260 * u + 1250 * u * u + 22 * Math.cos(u * 13) - 22];
  };
  const aimAt = [X0 + 200 + dx(w1 - 0.05), Y0 - 120];
  const bAim = Math.atan2(aimAt[1] - bAt(w1)[1], aimAt[0] - bAt(w1)[0]);
  const bPoseOf = (tt) => {
    if (tt < th) {
      return poseAt([[T0, flyAlong(pose('blastFly'), -0.5, 1)], [w1 - 0.12, pose('apShot', { air: 1, lift: 40, rot: bAim * 0.6 })],
        [w1, pose('apShot', { air: 1, lift: 40, rot: bAim }), outCubic], [th - 0.02, pose('apShot', { air: 1, lift: 40, rot: bAim + 0.3 })]], tt);
    }
    const u = tt - th;
    const spin = u < 0.08 ? 0 : 2.3 * TAU * (u - 0.08);
    return lerpPose(pose('hit', { air: 1, lift: 30, rot: 0.25 }), pose('fall', { rot: -0.35 + spin }), smooth(u / 0.18));
  };
  const bOpts = (tt) => ({ x: bAt(tt)[0], y: bAt(tt)[1], anchor: 'pelvis', scale: sc, facing: 1 });
  const bP = bPoseOf(tm), bp = bAt(tm);

  // where his chest is when the kick lands, and her kick's reach from her pelvis to the kicking heel
  const Jb = joints('bakugo', bPoseOf(th), bOpts(th));
  const chest = mixP(Jb.pelvis, Jb.neck, 0.62);
  const kickP = pose('spinKick', { air: 1, lift: 40, expr: 'shout' });
  const Jk = joints('mikasa', kickP, { x: 0, y: 0, anchor: 'pelvis', scale: sc, facing: -1 });
  const heel = Jk.ankleR[0] < Jk.ankleL[0] ? Jk.ankleR : Jk.ankleL;
  const mKick = sub(chest, heel);
  // Mikasa: swinging in, let go, under the blast in a spin, the kick, then away overhead on a new hook
  const mAt = (tt) => {
    if (tt <= th) {
      const m = keyed([[T0, X0 + 330, Y0 - 170], [w1 - 0.05, X0 + 190, Y0 - 115], [w1 + 0.16, X0 + 30, Y0 + 95], [th, mKick[0] - dx(th), mKick[1]]], tt);
      return [m[0] + dx(tt), m[1]];
    }
    const u = tt - th;
    return [mKick[0] + 120 * u + drift * u, mKick[1] - 60 * Math.min(u, 0.3) / 0.3 - (tt > w2 ? 700 * (tt - w2) ** 1.5 : 0)];
  };
  const mPoseOf = (tt) => {
    if (tt < w1 - 0.05) return pose('odmSwing', { lookX: 0.4 });
    if (tt < th) {
      const s = smooth((tt - (w1 - 0.05)) / Math.max(0.05, th - (w1 - 0.05)));
      return { ...lerpPose(pose('dodge', { air: 1, lift: 40 }), kickP, smooth((tt - w1) / Math.max(0.05, th - w1))), rot: -TAU * (1 - s) * 0.92 };
    }
    if (tt < w2) return lerpPose(kickP, pose('odmSwing', { rot: 0.2 }), smooth((tt - th - 0.07) / 0.2));
    return pose('odmSwing', { rot: -0.4, lookY: 0.6, lookX: -0.4 });
  };
  const mp = mAt(tm), mP = mPoseOf(tm);
  const hook0 = [X0 + 620, Y0 - 980], hook1 = [X0 + 900 + dx(w2), Y0 - 1100];

  // camera: medium on the pair drifting right, then tilting down after his fall
  const fallY = t > th ? bAt(t)[1] - bAt(th)[1] : 0;
  const cy = Y0 - 10 + fallY * 0.86 * smooth((t - th) / 0.3);
  const cz = lerp(1.5, 1.2, smooth((t - w2) / 0.5));
  const crot = -0.03 + (t > th ? 0.07 * Math.sin((t - th) * 8) * Math.exp(-(t - th) * 1.6) : 0);
  const d = sumJ(jolt(t, th, 18, 0.12, 31), jolt(t, w1, 6, 0.1, 32));
  const V = city.view(ctx, 'sky_between', { cam: shaken(camAt(X0 + 40 + dx(t), cy, cz, crot), d), t, seed: SEED });

  ctx.save();
  V.apply(ctx);
  // the smoke spiral behind his fall
  smokeTrail(ctx, t, th + 0.06, T1, (tt) => bAt(tt), { every: 0.035, seed: 33, r0: 14, r1: 52, life: 0.6, alpha: 0.75 });
  // the palm blast on the whoosh (just over her as she drops)
  const Jw = joints('bakugo', bPoseOf(w1), bOpts(w1));
  const blast = add(Jw.wristR, [Math.cos(bAim) * 175, Math.sin(bAim) * 175]);
  FX.explosion(ctx, blast[0], blast[1], 100, { t, t0: w1 - 0.03, size: 'blast', seed: 41 });
  drawFighter(ctx, 'bakugo', bP, { ...bOpts(tm), x: bp[0], y: bp[1], t, boil: bo, wind: t < th ? [-0.8, 0.3] : [0.3, -1], dirt: 0.35,
    expression: tm < w1 - 0.1 ? 'grin' : tm < th ? 'shout' : tm < w2 ? 'hurt' : 'shocked' });
  const MA = drawFighter(ctx, 'mikasa', mP, { x: mp[0], y: mp[1], anchor: 'pelvis', scale: sc, facing: tm < w2 ? -1 : 1, t, boil: bo,
    wind: tm < th ? [0.6, -0.6] : [-0.5, 0.7], dirt: 0.2, expression: tm < w1 ? 'determined' : tm < th + 0.1 ? 'shout' : 'angry' });
  if (MA && MA.wireR && t < w1 - 0.05) FX.odmWire(ctx, MA.wireR[0], MA.wireR[1], hook0[0], hook0[1], { t, t0: T0 - 1, width: 2.4, seed: 43 });
  if (MA && MA.wireR && reached(t, w2)) FX.odmWire(ctx, MA.wireR[0], MA.wireR[1], hook1[0], hook1[1], { t, t0: w2, width: 2.4, seed: 45 });
  if (MA && MA.nozzle) FX.gasPuff(ctx, MA.nozzle[0], MA.nozzle[1], { t, t0: w2 + 0.03, dir: 2.2, seed: 47, size: 1.3 });
  // the kick lands: a ring and sparks of dust off his chest
  if (fk >= 0 && fk < 8) {
    const k = fk / 8;
    K.shockRing(ctx, chest[0], chest[1], 30 + 160 * outCubic(k), { width: 16 * (1 - k), alpha: 0.85 * (1 - k), halo: 0.35 });
  }
  dustBurst(ctx, t, th, chest[0] - 10, chest[1], 40, { seed: 49, grow: 0.15, life: 0.5, alpha: 0.6, flat: 0.1, col: SMOKE });
  ctx.restore();
  V.front(ctx);

  if (t > w2) K.speedStreaks(ctx, { angle: -Math.PI / 2, n: 22, color: '#FFFFFF', alpha: 0.22 * smooth((t - w2) / 0.15), seed: 51, t, speed: 2600, w: SW, h: SH, thick: 3 });
  else K.speedStreaks(ctx, { angle: Math.PI, n: 18, color: '#FFFFFF', alpha: 0.16, seed: 53, t, speed: 2000, w: SW, h: SH, thick: 3 });
  if (fk >= 2 && fk < 7) {
    const cs = V.toScreen(chest[0], chest[1]);
    K.concentrationLines(ctx, { cx: cs[0], cy: cs[1], n: 110, inner: 240, outer: 2400, color: PAPER, alpha: 0.4 * (1 - (fk - 2) / 5), seed: 55, boil: fk });
  }
  FX.impactFlash(ctx, { t, t0: w1 - 0.03, color: '#FFE6B0', dur: 0.14, alpha: 0.35 });
  FX.impactFlash(ctx, { t, t0: th + 2 / FPS, color: '#FFFFFF', dur: 0.14, alpha: 0.4 });
  ash(ctx, t, 24, 0.7);
  impactBW(ctx, t, th, { at: V.toScreen(chest[0], chest[1]), seed: 57, frames: 2, neg: [false, true], inner: 160 }, (ink) => {
    V.apply(ctx);
    drawFighter(ctx, 'bakugo', bP, { ...bOpts(tm), x: bp[0], y: bp[1], silhouette: ink });
    drawFighter(ctx, 'mikasa', mP, { x: mp[0], y: mp[1], anchor: 'pelvis', scale: sc, facing: -1, silhouette: ink });
  });
  drawLines(g, t, P, S, {});
}

// ============================================================================================ S20
// Down on the boulevard (wide_boulevard: metres, X across, Y up, Z away; the right-hand facade is X = 13.5). He falls
// into a close, low frame head first, flips and stops dead inches above the asphalt on a blast (explode_m: a ground
// burst, dust ring, cracks), hovering on small pops while he shouts up at her. She dives in, blades first; he swings
// both palms up and the point-blank blast goes off (explode_l, a two-frame impact frame); the camera snaps back to a
// wide as she crosses her blades and is blown back across the street through an office window (glass, crash).

const S20 = { B: [3, 12], W: [13.5, 4.4, 6.2, 15.2, 16.8] };   // Bakugo's hover spot (X, Z); the window (X, Y0, Y1, Z0, Z1)

function s20(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0, T1 = S.t1, bo = boilOf(t);
  const tm_ = cue(P, 'explode_m', 0) ?? T0 + 0.13, tl = cue(P, 'explode_l', 0) ?? T0 + 0.6;
  const tg = cue(P, 'glass', 0) ?? T0 + 1.2, tc = cue(P, 'crash', 0) ?? tg + 0.03;
  const [bx, bz] = S20.B;

  // camera: close and low on the stop, a snap back on the big blast to hold him and the window together
  const close0 = [1215, 600, 2.15, 0.02], close1 = [1250, 580, 2.05, 0.015], wide0 = [1500, 548, 1.45, 0], wide1 = [1528, 530, 1.52, -0.01];
  const f2 = tl + 2 / FPS;
  let cv;
  if (t < f2) cv = mixA(close0, close1, smooth((t - T0) / Math.max(0.05, tl - T0)));
  else if (t < f2 + 0.3) cv = mixA(close1, wide0, outCubic((t - f2) / 0.3));
  else cv = mixA(wide0, wide1, smooth((t - f2 - 0.3) / Math.max(0.1, T1 - f2 - 0.3)));
  const d = sumJ(jolt(t, tm_, 10, 0.12, 61), jolt(t, tc, 6, 0.1, 62));
  const V = city.view(ctx, 'wide_boulevard', { cam: shaken(camAt(...cv), d), t, seed: SEED });
  const P3 = (X, Y, Z) => V.project(X, Y, Z);
  const S3 = (X, Z) => V.scaleAt(V.project(X, 0, Z)[1]);
  const G = P3(bx, 0, bz), sb = S3(bx, bz);
  const mpp = sb / 0.15;                                     // px per (S20) unit at his depth

  // Bakugo: the fall, the stop, the hover and the shout, the double palm thrust up at her
  const hoverY = 0.3 + 0.05 * Math.sin(t * 9);
  const falling = !reached(t, tm_);
  const aimUp = -0.95;
  const bPose = falling
    ? pose('fall', { rot: -0.35 + 9 * (t - T0) })
    : poseAt([[tm_, pose('land', { lookY: 0.4, handL: 'palm' })], [tm_ + 0.16, pose('land', { lookY: -0.7, headTurn: 0.6, handL: 'palm' })],
      [tl - 0.12, pose('stance', { lookY: -0.8, lookX: 0.6 })], [tl - 0.02, pose('apShot', { rot: aimUp }), outCubic],
      [tl + 0.3, pose('apShot', { rot: aimUp + 0.2, lean: -0.2 })], [T1, pose('stance', { lookY: -0.6, lookX: 0.7 })]], t);
  const bFallY = falling ? lerp(4.6, 1.15, inCubic((t - T0) / Math.max(0.05, tm_ - T0))) : 0;
  const bOpt = falling
    ? { x: P3(bx, bFallY, bz)[0], y: P3(bx, bFallY, bz)[1], anchor: 'pelvis' }
    : { x: G[0], y: P3(bx, hoverY, bz)[1] };
  const bExpr = falling ? 'shocked' : t < tm_ + 0.4 ? 'grin' : 'shout';

  // Mikasa: the dive, then blown back to the window
  const [WX, WY0, WY1, WZ0, WZ1] = S20.W;
  const win = [WX - 0.4, (WY0 + WY1) / 2, (WZ0 + WZ1) / 2];
  const mPath = (tt) => {
    if (tt < tl) return keyed([[tl - 0.36, 9.6, 8.6, 14.6], [tl - 0.16, 6.8, 4.6, 13.2], [tl, 5.8, 3.5, 12.7]], tt);
    return keyed([[tl, 5.8, 3.5, 12.7], [tl + 0.14, 8.0, 4.6, 13.7], [tg, win[0], win[1], win[2]]], tt);
  };
  const mIn = t >= tl - 0.36 && t < tg + 1 / FPS;
  const m3 = mPath(t);
  const mPose = t < tl ? poseAt([[tl - 0.36, pose('slashA', { air: 1, lift: 60, rot: -0.4 })], [tl - 0.05, pose('slashB', { air: 1, lift: 60, rot: -0.2 })]], t)
    : lerpPose(pose('bladeBlock', { air: 1, lift: 60, rot: 0.3 }), pose('bladeBlock', { air: 1, lift: 60, rot: 0.9 }), smooth((t - tl) / Math.max(0.05, tg - tl)));

  // the point-blank blast blooms between his palms and her crossed blades
  const blast = [4.75, 2.6, 12.45];
  const Bp = P3(...blast), rBlast = 1.75 * S3(blast[0], blast[2]) * 1000 / 1.8;

  ctx.save();
  V.apply(ctx);
  // the window she goes through (intact, then broken)
  facadeHole(ctx, V, WX, WY0, WY1, WZ0, WZ1, { t, t0: tg, seed: 71 });
  // the stop: a ground blast under him, a ring of dust and cracks
  if (!falling) {
    const dt = t - tm_;
    ctx.fillStyle = 'rgba(12,8,22,0.5)';
    ctx.beginPath(); ctx.ellipse(G[0], G[1], 70 * mpp, 15 * mpp, 0, 0, TAU); ctx.fill();
    K.groundCracks(ctx, G[0], G[1], 190 * mpp, { seed: 73, n: 9, grow: outCubic(dt / 0.14), squash: 0.24, color: '#0E0918', lip: 'rgba(255,186,140,0.55)', width: 4 });
  }
  groundRing(ctx, t, tm_, G[0], G[1], 20 * mpp, 260 * mpp, { dur: 0.32, width: 14, squash: 0.22 });
  dustBurst(ctx, t, tm_, G[0] - 60 * mpp, G[1] - 4, 56 * mpp, { seed: 75, life: 1.0, alpha: 0.75 });
  dustBurst(ctx, t, tm_, G[0] + 70 * mpp, G[1] - 4, 50 * mpp, { seed: 77, life: 1.0, alpha: 0.75 });
  FX.explosion(ctx, G[0] + 6, G[1] - 6, 58 * mpp, { t, t0: tm_, size: 'blast', seed: 79, flat: 0.7, ground: G[1], rise: 1.4 });
  // the hover pops under his low palm
  if (!falling && t < tl) popTrail(ctx, t, tm_ + 0.18, tl - 0.05, () => [[G[0] - 4, G[1] - 6]], { every: 0.15, r: 20 * mpp, seed: 81, smoke: false });
  // the big blast behind both of them: they stand out as silhouettes against it
  FX.explosion(ctx, Bp[0], Bp[1], rBlast, { t, t0: tl, size: 'big', seed: 83, debris: 6, ground: G[1], rise: 1.6 });

  const BA = drawFighter(ctx, 'bakugo', bPose, { ...bOpt, scale: sb, facing: 1, t, boil: bo, wind: falling ? [0.2, -1] : [-0.6, -0.4], dirt: 0.4, expression: bExpr });
  if (mIn) {
    const mp = P3(...m3), ms = S3(m3[0], m3[2]);
    if (t >= tl) smokeTrail(ctx, t, tl + 0.05, tg, (tt) => P3(...mPath(tt)), { every: 0.04, seed: 85, r0: 8 * mpp, r1: 26 * mpp, life: 0.45, alpha: 0.6 });
    drawFighter(ctx, 'mikasa', mPose, { x: mp[0], y: mp[1], anchor: 'pelvis', scale: ms, facing: -1, t, boil: bo, wind: t < tl ? [0.8, -0.6] : [-0.6, 0.5],
      dirt: t < tl ? 0.2 : 0.45, expression: t < tl ? 'shout' : 'hurt' });
    if (t >= tl && t < tl + 0.2) FX.metalSparks(ctx, mp[0] - 10, mp[1] - ms * 520, { t, t0: tl, dir: -2.4, n: 14, seed: 86, speed: 500, size: 0.5, spread: 1.6 });
  }
  // the crash: glass out over the street, dust and chips out of the hole
  const wc = P3(WX, (WY0 + WY1) / 2, (WZ0 + WZ1) / 2);
  glass(ctx, { t, t0: tg, x: wc[0], y: wc[1], n: 26, seed: 87, speed: 520, spread: 2.0, angle: Math.PI * 0.92, gravity: 900, size: 7, life: 1.2 });
  dustBurst(ctx, t, tc, wc[0] - 10, wc[1], 40, { seed: 89, grow: 0.25, life: 0.9, alpha: 0.85, flat: 0.1 });
  K.debris(ctx, { seed: 91, t, t0: tc, x: wc[0], y: wc[1], n: 10, speed: 320, spread: 1.6, angle: Math.PI * 0.95, gravity: 1200, size: 6, colors: ROCK });
  ctx.restore();
  V.front(ctx);

  const bs = V.toScreen(Bp[0], Bp[1]);
  const fb = fIn(t, tl);
  if (fb >= 2 && fb < 8) K.concentrationLines(ctx, { cx: bs[0], cy: bs[1], n: 120, inner: 300, outer: 2400, color: PAPER, alpha: 0.4 * (1 - (fb - 2) / 6), seed: 93, boil: fb });
  FX.impactFlash(ctx, { t, t0: tm_, color: '#FFE6B0', dur: 0.12, alpha: 0.3 });
  FX.impactFlash(ctx, { t, t0: tl + 2 / FPS, color: '#FFE6B0', dur: 0.22, alpha: 0.6 });
  ash(ctx, t, 26, 0.8);
  impactBW(ctx, t, tl, { at: bs, seed: 95, frames: 2, neg: [true, false], inner: 220 }, (ink, paper) => {
    V.apply(ctx);
    ctx.fillStyle = paper;
    ctx.beginPath(); ctx.arc(Bp[0], Bp[1], rBlast * 1.1, 0, TAU); ctx.fill();
    drawFighter(ctx, 'bakugo', bPose, { ...bOpt, scale: sb, facing: 1, silhouette: ink });
    const mp = P3(...m3);
    drawFighter(ctx, 'mikasa', mPose, { x: mp[0], y: mp[1], anchor: 'pelvis', scale: S3(m3[0], m3[2]), facing: -1, silhouette: ink });
  });
  drawLines(g, t, P, S, { bakugo: BA ? V.toScreen(BA.head[0], BA.head[1]) : null }, { sayAt: { bakugo: [560, 215] } });
}

// ============================================================================================ S21
// Naoya's rooftop (rooftops view): he stands slouched on the left end of the main ledge over the drop, looking down to
// where Deku and Levi are clashing in the street; their light flickers up past the edge in the rhythm of the exchange
// (green Full Cowl crackle, white blade sparks). "Boring." He leans out over the edge, and on the afterimage cue he is
// gone in 24-fps steps down over it; ghosts and film frames hang a moment and grit puffs off the ledge.

function s21(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0, T1 = S.t1, bo = boilOf(t);
  const aT = cue(P, 'afterimage', 0) ?? T0 + 0.8;
  const k = smooth(clamp((t - T0) / (T1 - T0)));
  const cv = [lerp(1125, 1100, k), lerp(500, 516, k), lerp(1.55, 1.7, k), lerp(-0.01, -0.025, k)];
  const V = city.view(ctx, 'rooftops', { cam: shaken(camAt(...cv), jolt(t, aT, 7, 0.1, 101)), t, seed: SEED });
  const sc = V.scale || 0.36;
  const edge = (V.ledges && V.ledges.find((l) => l.name === 'main')) || { x0: 1000, x1: 2700, y: 668 };
  const nx = edge.x0 + 70, ny = edge.y;

  // the exchange below the edge: a strike every 0.3 s lights the drop green or white
  const strikes = [];
  for (let j = 0; j < 6; j++) strikes.push(T0 + 0.08 + 0.3 * j);
  ctx.save();
  V.apply(ctx);
  const below = [edge.x0 - 230, edge.y + 170];
  let pulse = 0, white = 0;
  strikes.forEach((ts, j) => {
    if (t < ts) return;
    const age = t - ts;
    if (j % 2) white = Math.max(white, Math.exp(-age / 0.1)); else pulse = Math.max(pulse, Math.exp(-age / 0.14));
    if (age > 0.4) return;
    const x = below[0] + (H(103, j, 1) - 0.5) * 300;
    if (j % 2 === 0) {
      const b = boilOf(t, 15);
      K.lightning(ctx, x, edge.y + 420, x + (H(103, j, 2) - 0.5) * 180, edge.y - 40 - 70 * H(103, j, 3),
        { seed: 105 + j * 7 + b, boil: b, width: 8, color: '#E9FFF1', glow: '#5CFF8A', branches: 3, alpha: 1 - age / 0.4 });
    } else {
      FX.metalSparks(ctx, x, edge.y + 260, { t, t0: ts, dir: -Math.PI / 2, n: 18, seed: 107 + j, speed: 1300, spread: 0.6, size: 0.9, life: 0.45 });
      if (age < 0.12) K.twinkle(ctx, x, edge.y + 120, 70 * (1 - age / 0.12), { rot: 0.4, color: '#FFFFFF', glow: '#DDEBFF', alpha: 1 - age / 0.12 });
    }
  });
  glow(ctx, below[0], below[1], 640, '#5CFF8A', 0.16 + 0.42 * pulse);
  glow(ctx, below[0], below[1] + 60, 420, '#E8F4FF', 0.3 * white);

  // Naoya, bored on the edge; the lean; gone
  const bored = pose('bored', { lookX: -0.7, lookY: 0.6, head: 0.25 });
  const lean = pose('dash', { lookX: -0.6, lookY: 0.6, head: 0.2 });
  const wind = [-0.55 - 0.15 * Math.sin(t * 2.1), -0.1];
  let head = null;
  if (!reached(t, aT)) {
    const p = t < aT - 0.24 ? bored : lerpPose(bored, lean, smooth((t - (aT - 0.24)) / 0.24));
    const NA = drawFighter(ctx, 'naoya', p, { x: nx, y: ny, scale: sc, facing: -1, t, boil: bo, wind, expression: t < aT - 0.3 ? 'bored' : 'smirk' });
    head = NA ? NA.head : null;
  } else {
    head = joints('naoya', lean, { x: nx, y: ny, scale: sc, facing: -1 }).head;
    const path = [[nx, ny, 'feet'], [nx - 90, ny + 10, 'feet'], [nx - 200, ny + 140, 'pelvis'], [nx - 330, ny + 300, 'pelvis']];
    const ghosts = path.map(([x, y, anchor], i) => ({
      t0: aT + i / 24, x, y, p: i < 2 ? lean : pose('dash', { rot: 0.5 + 0.3 * i }),
      o: { anchor, scale: sc, facing: -1, t: aT, boil: bo, wind: [0.9, -0.4] },
    }));
    ghostTrail(ctx, t, ghosts, { fade: 0.42, a0: 0.8, rich: 2 });
    dustBurst(ctx, t, aT, nx - 10, ny - 4, 46, { seed: 109, grow: 0.2, life: 0.7, alpha: 0.7, flat: 0.6 });
  }
  ctx.restore();
  V.front(ctx);

  const fa = fIn(t, aT);
  if (fa >= 0 && fa < 7) FX.filmStrip(ctx, { t, seed: 111, y: 700, speed: 3200, frames: 6, h: 120, angle: -0.08, alpha: 0.4 * (1 - fa / 7), dir: -1 });
  if (fa === 0) wash(ctx, '#CFF6FF', 0.16);
  ash(ctx, t, 28, 0.8);
  drawLines(g, t, P, S, { naoya: head ? V.toScreen(head[0], head[1]) : null }, { side: { naoya: -1 } });
}

// ============================================================================================ S22
// The boulevard. The camera rides down the right-hand facade with Naoya's zig-zag of 24-fps steps, one leg per
// afterimage cue (a short stepped dash, then a crouch planted on the wall, each step leaving a ghost in a film frame),
// down to the street, where Bakugo has just landed and is grinning up at the window he blew Mikasa through. On the
// whoosh Naoya crosses the street past him and stops at his back as the camera pushes in to the pair: "Too slow."
// Bakugo's eyes go wide and he starts to turn.

const ZIG = [[13.05, 10.5, 16.5], [13.05, 8.0, 12.2], [13.05, 6.6, 18.5], [13.05, 2.6, 12.4], [8.0, 0.55, 15], [2.05, 0.95, 12.35]];
const NAOYA_SPOT = [2.05, 12.35];                             // where Naoya stops, behind Bakugo (X, Z)
const TWO_SHOT = [[1172, 600, 2.55, 0], [1176, 590, 2.7, 0.01]];   // S22's closing two-shot; S23 starts on the second

function s22(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0, T1 = S.t1, bo = boilOf(t);
  const A = cues(P, 'afterimage');
  const starts = [A[0] ?? T0, A[1] ?? T0 + 0.4, A[2] ?? T0 + 0.8, A[3] ?? T0 + 1.2, cue(P, 'whoosh', 0) ?? T0 + 1.6];
  const wh = starts[4];
  const say = (P.lines && P.lines[0] && P.lines[0][0]) ?? T0 + 2.2;

  // camera: riding down the facade with him, then a push in to the two-shot after the whoosh
  const rideKeys = [[T0, 1860, 120, 1.8, -0.02], [starts[1], 1880, 190, 1.8, -0.02], [starts[2], 1860, 380, 1.72, -0.015],
    [starts[3], 1740, 560, 1.6, -0.01], [wh, 1400, 640, 1.5, -0.005]];
  const [closeA, closeB] = TWO_SHOT;
  let cv;
  if (t < wh + 0.02) cv = keyed(rideKeys, t);
  else if (t < wh + 0.5) cv = mixA(keyed(rideKeys, wh + 0.02), closeA, outCubic((t - wh - 0.02) / 0.48));
  else cv = mixA(closeA, closeB, smooth((t - wh - 0.5) / Math.max(0.1, T1 - wh - 0.5)));
  const d = sumJ(...starts.slice(0, 4).map((s, i) => jolt(t, s, 4, 0.08, 120 + i)));
  const V = city.view(ctx, 'wide_boulevard', { cam: shaken(camAt(...cv), d), t, seed: SEED });
  const P3 = (X, Y, Z) => V.project(X, Y, Z);
  const S3 = (X, Z) => V.scaleAt(V.project(X, 0, Z)[1]);

  ctx.save();
  V.apply(ctx);
  // the broken window up the facade, still smoking (S20)
  const [WX, WY0, WY1, WZ0, WZ1] = S20.W;
  facadeHole(ctx, V, WX, WY0, WY1, WZ0, WZ1, { t, t0: T0 - 2, seed: 71 });
  const wc = P3(WX, (WY0 + WY1) / 2 + 0.3, (WZ0 + WZ1) / 2);
  for (let i = 0; i < 3; i++) {
    const tk = T0 - 0.8 + i * 0.6;
    const age = (((t - tk) % 1.8) + 1.8) % 1.8;
    K.dustCloud(ctx, wc[0] - 6 - 40 * age, wc[1] - 30 * age, 14 + 26 * age, { seed: 121 + i, t, fill: SMOKE.fill, shade: SMOKE.shade, outline: '#3A3040', lineW: 1.2, alpha: 0.55 * (1 - age / 1.8), grow: 1, flat: 0.2, puffs: 5 });
  }

  // Bakugo: drops the last inches, lands, straightens up grinning at the window; then the turn begins
  const [bx, bz] = S20.B;
  const G = P3(bx, 0, bz), sb = S3(bx, bz);
  const landT = T0 + 0.18;
  const look = pose('stance', { lookY: -0.75, lookX: 0.7, headTurn: 0.75, expr: 'grin' });
  const turnK = smooth((t - (say + 0.5)) / Math.max(0.05, T1 - say - 0.5)) * 0.45;
  const bPose = !reached(t, landT) ? pose('land', { lookY: 0.2 })
    : t < say + 0.5 ? poseAt([[landT, pose('land', { lookY: -0.5 })], [landT + 0.45, look]], t)
      : lerpPose(look, pose('lookBack', { lookY: -0.2 }), turnK);
  const bY = reached(t, landT) ? G[1] : P3(bx, 0.3 * (1 - inCubic((t - T0) / 0.18)), bz)[1];
  dustBurst(ctx, t, landT, G[0], G[1] - 2, 36, { seed: 123, grow: 0.2, life: 0.7, alpha: 0.7, flat: 0.6 });

  // Naoya's legs: a stepped dash over `dl` s from each cue, then a crouch until the next
  const legs = [];
  for (let i = 0; i < 5; i++) legs.push({ a: ZIG[i], b: ZIG[i + 1], t0: starts[i], dl: i === 4 ? 0.16 : 0.2 });
  const placeAt = (i, u) => {                                 // pose and draw options for leg i at progress u
    const L = legs[i];
    const p3 = mix3(L.a, L.b, u);
    const pt = P3(...p3), ps = S3(p3[0], p3[2]);
    const a2 = P3(...L.a), b2 = P3(...L.b);
    const th = Math.atan2(b2[1] - a2[1], b2[0] - a2[0]);
    const facing = b2[0] >= a2[0] ? 1 : -1;
    let p, f = facing;
    if (u >= 1) {
      if (i < 3) { p = pose('crouch', { rot: -Math.PI / 2, lookX: -0.6 }); f = 1; }   // planted on the wall, feet to it
      else if (i === 3) { p = pose('land', { lookX: -0.5 }); f = -1; }
      else { p = pose('sleeves', { lookX: 0.4, lookY: 0.1 }); f = 1; }
    } else p = { ...pose('dash'), rot: 0.25 + devOf(th, facing) };
    return { p, x: pt[0], y: pt[1], o: { anchor: 'pelvis', scale: ps, facing: f, t, boil: bo, wind: [-Math.cos(th), -Math.sin(th)] } };
  };
  // ghosts: every step already taken; the newest is the solid figure
  const ghosts = [];
  let cur = null;
  for (let i = 0; i < legs.length; i++) {
    const L = legs[i];
    if (t < L.t0 - 1e-6) break;
    const nk = Math.round(L.dl * 24);
    for (let k = 0; k <= nk; k++) {
      const tk = L.t0 + k / 24;
      if (tk > t + 1e-6) break;
      ghosts.push({ t0: tk, ...placeAt(i, Math.min(1, k / 24 / L.dl)) });
    }
    cur = { i, u: clamp(Math.floor((t - L.t0) * 24 + 1e-6) / 24 / L.dl) };
  }
  const solid = ghosts.pop();
  const done = cur && cur.i === 4 && cur.u >= 1;

  ghostTrail(ctx, t, ghosts, { fade: 0.8, a0: 0.72, rich: 3 });
  // plants: a puff of grit off the wall each time he kicks away
  for (let i = 1; i < 5; i++) {
    const pl = P3(...ZIG[i]);
    dustBurst(ctx, t, starts[i], pl[0] + (i < 4 ? 8 : 0), pl[1], 16 + 6 * i, { seed: 125 + i, grow: 0.15, life: 0.6, alpha: 0.6, flat: 0.3 });
  }
  // Naoya (behind Bakugo in depth, so drawn first), then Bakugo
  let NA = null;
  if (done) {
    const F3 = P3(NAOYA_SPOT[0], 0, NAOYA_SPOT[1]);
    NA = drawFighter(ctx, 'naoya', pose('sleeves', { lookX: 0.5, lookY: 0.15 }), { x: F3[0], y: F3[1], scale: S3(NAOYA_SPOT[0], NAOYA_SPOT[1]), facing: 1, t, boil: bo, wind: [-0.4, -0.1], expression: 'smirk' });
  } else if (solid) {
    NA = drawFighter(ctx, 'naoya', solid.p, { ...solid.o, x: solid.x, y: solid.y });
  }
  drawFighter(ctx, 'bakugo', bPose, { x: G[0], y: bY, scale: sb, facing: 1, t, boil: bo, wind: [-0.5, -0.2], dirt: 0.4,
    expression: t < say + 0.15 ? 'grin' : 'shocked' });
  ctx.restore();
  V.front(ctx);

  for (let i = 0; i < 5; i++) if (fIn(t, starts[i]) === 0) wash(ctx, '#CFF6FF', 0.1);
  if (t < wh) K.speedStreaks(ctx, { angle: Math.PI / 2 + 0.25, n: 16, color: '#E8FBFF', alpha: 0.16, seed: 126, t, speed: 2400, w: SW, h: SH, thick: 3 });
  if (t > wh && t < wh + 0.3) K.speedStreaks(ctx, { angle: Math.PI - 0.2, n: 20, color: '#E8FBFF', alpha: 0.35 * (1 - (t - wh) / 0.3), seed: 127, t, speed: 3200, w: SW, h: SH, thick: 3 });
  ash(ctx, t, 30, 0.8);
  drawLines(g, t, P, S, { naoya: NA ? V.toScreen(NA.head[0], NA.head[1]) : null }, { side: { naoya: -1 } });
}

// ============================================================================================ S23
// The same two-shot. Naoya's hand slips out of his sleeve and taps Bakugo's shoulder as he turns; on the freeze cue
// Bakugo locks mid-turn into a flat cel (flat fills, thick ink) inside a sprocket-holed frame that judders at 24 fps,
// while the world goes on around him: the camera keeps drifting round, embers blow, Naoya smirks and gets ready.

/** Bakugo's pose as he turns (k 0..1 of the way into lookBack); at the freeze it holds at FREEZE_K. */
const FREEZE_K = 0.72;
const bakuTurn = (k) => lerpPose(pose('stance', { lookY: -0.75, lookX: 0.7, headTurn: 0.75 }), pose('lookBack', { lookY: -0.2 }), k);
const CEL_PAD = 0.16;

/** The frozen Bakugo of S23-S24: his pose and where he stands (boulevard X, Z). */
function bakuCel() {
  const [bx, bz] = S20.B;
  return { p: bakuTurn(FREEZE_K), X: bx, Z: bz };
}

/** The cel's rectangle round the frozen Bakugo standing at G with scale sb (the same in S23 and S24). */
function celRect(G, sb, p) {
  const J = joints('bakugo', p, { x: G[0], y: G[1], scale: sb, facing: 1 });
  const xs = [J.head[0], J.wristR[0], J.wristL[0], J.ankleR[0], J.ankleL[0], J.shoulderR[0], J.shoulderL[0]];
  const ys = [J.head[1] - J.headR * 1.6, J.ankleR[1], J.ankleL[1], G[1]];
  const x0 = Math.min(...xs) - sb * 60, x1 = Math.max(...xs) + sb * 60, y0 = Math.min(...ys), y1 = Math.max(...ys) + sb * 20;
  const w = x1 - x0, h = y1 - y0;
  return { x: x0 - w * CEL_PAD, y: y0 - h * CEL_PAD * 0.6, w: w * (1 + 2 * CEL_PAD), h: h * (1 + CEL_PAD * 1.2) };
}
const celBorder = (r) => Math.max(8, r.w * 0.085);

function s23(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0, T1 = S.t1, bo = boilOf(t);
  const fz = cue(P, 'freeze', 0) ?? T0 + 0.2;
  const frozen = reached(t, fz);

  const cv = mixA(TWO_SHOT[1], [1212, 582, 2.95, 0.035], smooth((t - T0) / (T1 - T0)));
  const V = city.view(ctx, 'wide_boulevard', { cam: shaken(camAt(...cv), jolt(t, fz, 8, 0.1, 131)), t, seed: SEED });
  const P3 = (X, Y, Z) => V.project(X, Y, Z);
  const S3 = (X, Z) => V.scaleAt(V.project(X, 0, Z)[1]);
  const [bx, bz] = S20.B;
  const G = P3(bx, 0, bz), sb = S3(bx, bz);
  const N = P3(NAOYA_SPOT[0], 0, NAOYA_SPOT[1]), ns = S3(NAOYA_SPOT[0], NAOYA_SPOT[1]);
  const ff = fIn(t, fz);

  // Bakugo turning, then frozen
  const bk = frozen ? FREEZE_K : lerp(0.45, FREEZE_K, smooth((t - T0) / Math.max(0.05, fz - T0)));
  const bOpt = { x: G[0], y: G[1], scale: sb, facing: 1, t: frozen ? fz : t, boil: frozen ? boilOf(fz) : bo, wind: [-0.5, -0.2], dirt: 0.4, expression: 'shocked' };
  // Naoya's tap: the right hand out of the sleeve to Bakugo's near shoulder, then back, then the wind-up
  const Jb = joints('bakugo', bakuTurn(FREEZE_K), { x: G[0], y: G[1], scale: sb, facing: 1 });
  const tap = add(Jb.shoulderR, [-sb * 40, sb * 10]);
  const touch = reach(pose('palmTouch', { lookX: 0.5 }), 'handR', tap, { who: 'naoya', x: N[0], y: N[1], scale: ns, facing: 1, palm: true });
  const nPose = poseAt([[T0, pose('sleeves', { lookX: 0.5 })], [fz - 0.02, touch, outCubic], [fz + 0.4, touch], [fz + 0.75, pose('sleeves', { lookX: 0.3, lookY: -0.1 })],
    [T1 - 0.18, pose('sleeves', { lookX: 0.5 })], [T1, pose('crouch', { lean: 0.2, lookX: 0.6 })]], t);

  ctx.save();
  V.apply(ctx);
  drawFighter(ctx, 'naoya', nPose, { x: N[0], y: N[1], scale: ns, facing: 1, t, boil: bo, wind: [-0.45 - 0.1 * Math.sin(t * 3), -0.1], expression: 'smirk' });
  drawFighter(ctx, 'bakugo', bakuTurn(bk), { ...bOpt, flat: frozen });
  if (frozen) {
    const r = celRect(G, sb, bakuCel().p);
    FX.celFrame(ctx, r, { t, t0: fz, seed: 133, border: celBorder(r) });
  }
  ctx.restore();
  V.front(ctx);

  if (ff >= 0 && ff < 10) {
    const cs = V.toScreen(G[0], G[1] - sb * 520);
    K.concentrationLines(ctx, { cx: cs[0], cy: cs[1], n: 120, inner: 330, outer: 2400, color: '#DFF8FF', alpha: 0.5 * (1 - ff / 10), seed: 135, boil: ff });
  }
  if (ff === 0) wash(ctx, '#FFFFFF', 0.35);
  ash(ctx, t, 32, 0.85);
  drawLines(g, t, P, S, {}, { attackAt: { all: [960, 175] } });
}

// ============================================================================================ S24
// Tight on Naoya: he spins (a back-turned smear frame) into a high kick that lands on the cel on the shatter cue (a
// two-frame impact frame). The frame bursts into glass shards and Bakugo, in colour again, is launched across the
// street; the camera snaps out and right after him and he goes through the storefront under Mikasa's window on the
// crash (glass, a burst of dust), rubble rains down on the debris cue; Naoya lands and tucks his hands away.

const STORE = [13.5, 0.05, 2.7, 13.7, 15.5];                  // the storefront (X, Y0, Y1, Z0, Z1)

function s24(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0, T1 = S.t1, bo = boilOf(t);
  const sh = cue(P, 'shatter', 0) ?? T0 + 0.2, cr = cue(P, 'crash', 0) ?? T0 + 0.6, db = cue(P, 'debris', 0) ?? T0 + 0.8;
  const f2 = sh + 2 / FPS;

  // camera: tight on the spin, hold on the hit, then out and right after him
  const c0 = [1150, 600, 3.05, 0.02], c1 = [1166, 596, 2.95, 0.02], c2 = [1560, 560, 1.32, 0], c3 = [1590, 552, 1.38, -0.005];
  let cv;
  if (t < f2) cv = mixA(c0, c1, smooth((t - T0) / Math.max(0.05, sh - T0)));
  else if (t < f2 + 0.36) cv = mixA(c1, c2, outCubic((t - f2) / 0.36));
  else cv = mixA(c2, c3, smooth((t - f2 - 0.36) / Math.max(0.1, T1 - f2 - 0.36)));
  const V = city.view(ctx, 'wide_boulevard', { cam: shaken(camAt(...cv), jolt(t, cr, 8, 0.12, 141)), t, seed: SEED });
  const P3 = (X, Y, Z) => V.project(X, Y, Z);
  const S3 = (X, Z) => V.scaleAt(V.project(X, 0, Z)[1]);
  const [bx, bz] = S20.B;
  const G = P3(bx, 0, bz), sb = S3(bx, bz);
  const N = P3(NAOYA_SPOT[0], 0, NAOYA_SPOT[1]), ns = S3(NAOYA_SPOT[0], NAOYA_SPOT[1]);
  const shattered = reached(t, sh);

  // the cel and its chest: where the kick lands
  const cel = bakuCel();
  const rect = celRect(G, sb, cel.p);
  const Jb = joints('bakugo', cel.p, { x: G[0], y: G[1], scale: sb, facing: 1 });
  const target = mixP(Jb.pelvis, Jb.neck, 0.55);
  // Naoya: wind-up, a back-turned spin frame, the kick (heel on target at the shatter), then down again
  const kickP = pose('frameKick', { expr: 'shout' });
  const Jk = joints('naoya', kickP, { x: 0, y: 0, anchor: 'pelvis', scale: ns, facing: 1 });
  const heel = Jk.ankleR[0] > Jk.ankleL[0] ? Jk.ankleR : Jk.ankleL;
  const kickPel = sub(target, heel);
  const standPel = joints('naoya', pose('sleeves'), { x: N[0], y: N[1], scale: ns, facing: 1 }).pelvis;
  const landPel = joints('naoya', pose('land'), { x: N[0], y: N[1], scale: ns, facing: 1 }).pelvis;
  let nPose, nOpt;
  const spinA = T0 + 0.07, spinB = sh - 0.05;
  if (t < spinA) {
    nPose = lerpPose(pose('crouch', { lean: 0.2, lookX: 0.6 }), pose('crouch', { lean: 0.35, rot: -0.2 }), smooth((t - T0) / 0.07));
    nOpt = { x: N[0], y: N[1], facing: 1 };
  } else if (t < spinB) {
    const u = (t - spinA) / Math.max(0.05, spinB - spinA);
    nPose = pose('frameKick', { kR: 1.4, hR: 0.4, rot: 0.3, lookX: -0.3 });
    nOpt = { x: lerp(standPel[0], kickPel[0], u * 0.6), y: lerp(standPel[1], kickPel[1], u * 0.6), anchor: 'pelvis', facing: -1 };
  } else if (t < sh + 0.22) {
    const u = outCubic((t - spinB) / Math.max(0.05, sh - spinB));
    nPose = kickP;
    nOpt = { x: lerp(standPel[0], kickPel[0], 0.6 + 0.4 * u), y: lerp(standPel[1], kickPel[1], 0.6 + 0.4 * u), anchor: 'pelvis', facing: 1 };
  } else {
    const u = smooth((t - sh - 0.22) / 0.3);
    nPose = poseAt([[sh + 0.22, kickP], [sh + 0.5, pose('land', { lookX: 0.7, lookY: -0.2 })], [T1 - 0.2, pose('sleeves', { lookX: 0.8, lookY: -0.1 })]], t);
    nOpt = u < 1 ? { x: lerp(kickPel[0], landPel[0], u), y: lerp(kickPel[1], landPel[1], u), anchor: 'pelvis', facing: 1 } : { x: N[0], y: N[1], facing: 1 };
  }

  // Bakugo launched: from the cel to the storefront, tumbling
  const [SX, SY0, SY1, SZ0, SZ1] = STORE;
  const store = [SX - 0.2, 1.0, (SZ0 + SZ1) / 2];
  const startPel = Jb.pelvis;
  const bFly = (tt) => {
    const u = clamp((tt - sh) / Math.max(0.05, cr - sh));
    const e = 1 - (1 - u) ** 1.4;
    const end = P3(...store);
    return [lerp(startPel[0], end[0], e), lerp(startPel[1], end[1], e) - Math.sin(u * Math.PI) * 60];
  };
  const bScale = (tt) => lerp(sb, S3(store[0], store[2]), clamp((tt - sh) / Math.max(0.05, cr - sh)));
  const bHitP = (tt) => ({ ...pose('hit', { air: 1, lift: 20 }), rot: -0.4 - 3.2 * clamp((tt - sh) / Math.max(0.05, cr - sh)) });

  ctx.save();
  V.apply(ctx);
  facadeHole(ctx, V, ...S20.W, { t, t0: T0 - 3, seed: 71, cracks: 1 });
  facadeHole(ctx, V, SX, SY0, SY1, SZ0, SZ1, { t, t0: cr, seed: 143, pane: '#566282', cracks: 1.4 });
  // the cel, still frozen until the kick lands
  if (!shattered) {
    drawFighter(ctx, 'bakugo', cel.p, { x: G[0], y: G[1], scale: sb, facing: 1, t: T0 - 1.4, boil: 3, wind: [-0.5, -0.2], dirt: 0.4, expression: 'shocked', flat: true });
    FX.celFrame(ctx, rect, { t, t0: T0 - 1.4, seed: 133, border: celBorder(rect) });
  }
  // Naoya
  drawFighter(ctx, 'naoya', nPose, { ...nOpt, scale: ns, t, boil: bo, wind: t < sh ? [0.6, -0.3] : [-0.5, -0.1], expression: t < sh + 0.4 ? 'shout' : 'smirk' });
  // the spin smear: white arcs round his hips
  if (t >= spinA - 0.02 && t < sh + 0.12) {
    FX.slashArc(ctx, nOpt.x, nOpt.y - ns * 150, ns * 640, 2.6, 2.6 - 4.2, { t, t0: spinA, width: ns * 90, life: 0.24, sweep: 0.12, color: '#F2FBFF', edge: '#BDEFFF' });
  }
  if (shattered) {
    // Bakugo out of the cel, in colour again, across the street until he goes through the glass
    if (t < cr + 1 / FPS) {
      for (const lag of [0.06, 0.03]) {
        if (t - lag < sh) continue;
        const q = bFly(t - lag);
        drawFighter(ctx, 'bakugo', bHitP(t - lag), { x: q[0], y: q[1], anchor: 'pelvis', scale: bScale(t - lag), facing: -1, silhouette: '#FFD9A0', alpha: 0.35 / (lag * 30) });
      }
      const q = bFly(t);
      drawFighter(ctx, 'bakugo', bHitP(t), { x: q[0], y: q[1], anchor: 'pelvis', scale: bScale(t), facing: -1, t, boil: bo, wind: [-1, 0], dirt: 0.55, expression: 'hurt' });
    }
    FX.celFrame(ctx, rect, { t, t0: T0 - 1.4, shatterT: sh, seed: 133, hit: target, border: celBorder(rect) });
  }
  // the crash: glass, a burst of dust out of the shop, rubble from above
  const sc_ = P3(SX, 1.2, (SZ0 + SZ1) / 2);
  glass(ctx, { t, t0: cr, x: sc_[0], y: sc_[1], n: 30, seed: 145, speed: 620, spread: 2.2, angle: Math.PI * 0.95, gravity: 1300, size: 8, life: 1.0 });
  dustBurst(ctx, t, cr, sc_[0] - 30, sc_[1] + 30, 120, { seed: 147, grow: 0.3, life: 1.0, alpha: 0.95, flat: 0.35 });
  dustBurst(ctx, t, db, sc_[0] - 60, sc_[1] + 50, 90, { seed: 149, grow: 0.4, life: 0.8, alpha: 0.8, flat: 0.5 });
  K.debris(ctx, { seed: 151, t, t0: cr, x: sc_[0], y: sc_[1], n: 12, speed: 520, spread: 1.6, angle: Math.PI * 1.05, gravity: 1500, size: 9, colors: ROCK });
  const top = P3(SX, SY1 + 0.6, (SZ0 + SZ1) / 2);
  K.debris(ctx, { seed: 153, t, t0: db, x: top[0], y: top[1], n: 14, speed: 120, spread: 1.4, angle: Math.PI * 0.8, gravity: 1600, size: 10, colors: ROCK, ground: P3(SX, 0, SZ0)[1] });
  ctx.restore();
  V.front(ctx);

  const ts = V.toScreen(target[0], target[1]);
  const fs = fIn(t, sh);
  if (fs >= 2 && fs < 8) K.concentrationLines(ctx, { cx: ts[0], cy: ts[1], n: 110, inner: 260, outer: 2400, color: PAPER, alpha: 0.45 * (1 - (fs - 2) / 6), seed: 155, boil: fs });
  FX.impactFlash(ctx, { t, t0: f2, color: '#DFF8FF', dur: 0.15, alpha: 0.5 });
  FX.impactFlash(ctx, { t, t0: cr, color: '#FFE6B0', dur: 0.12, alpha: 0.3 });
  ash(ctx, t, 34, 0.8);
  impactBW(ctx, t, sh, { at: ts, seed: 157, frames: 2, neg: [false, true], inner: 180 }, (ink) => {
    V.apply(ctx);
    drawFighter(ctx, 'bakugo', cel.p, { x: G[0], y: G[1], scale: sb, facing: 1, silhouette: ink });
    drawFighter(ctx, 'naoya', kickP, { x: kickPel[0], y: kickPel[1], anchor: 'pelvis', scale: ns, facing: 1, silhouette: ink });
    ctx.lineWidth = Math.max(4, rect.w * 0.05); ctx.strokeStyle = ink;
    ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
  });
  drawLines(g, t, P, S, {});
}

// ============================================================================================ S25
// Deku's close-up: his head snaps round toward the crash on the crackle, "KACCHAN!", and on the big crackle Full Cowl
// flares: green arcs everywhere, eyes blazing, his hair lifting. Cut to a low full shot on the street (street_side):
// he sinks into a crouch as the lightning climbs, pebbles float up and the asphalt cracks, then on the whoosh he kicks
// off toward Naoya (screen-right), leaving a crater, flying debris and a green streak.

function s25(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0, T1 = S.t1, bo = boilOf(t);
  const ck = cue(P, 'crackle', 0) ?? T0, cb = cue(P, 'crackle_big', 0) ?? T0 + 0.8, wh = cue(P, 'whoosh', 0) ?? T0 + 2.4;
  const cutT = T0 + 1.27;
  if (t < cutT) s25Face(g, t, P, S, { ck, cb, cutT, bo });
  else s25Full(g, t, P, S, { cb, wh, cutT, bo });
}

function s25Face(g, t, P, S, { ck, cb, cutT, bo }) {
  const { ctx } = g;
  const T0 = S.t0;
  const flared = reached(t, cb);
  const zoom = 1 + 0.04 * smooth((t - T0) / (cutT - T0)) + (flared ? 0.05 * outCubic((t - cb) / 0.2) : 0);
  const [jx, jy] = sumJ(jolt(t, cb, 14, 0.18, 161), jolt(t, ck, 5, 0.1, 162));
  city.view(ctx, 'street_side', { cam: camAt(2350 + 40 * (t - T0), 520, 1.2, 0), t, seed: SEED });
  wash(ctx, '#0A0714', 0.5);
  if (flared) FX.speedBackground(ctx, { t, angle: -Math.PI / 2, colors: ['#06140C', '#0F3A22', '#2C8A50'], seed: 163, speed: 2200, alpha: 0.55 * clamp((t - cb) / 0.1) });
  ctx.save();
  K.concentrationLines(ctx, { cx: 820, cy: 520, n: 90, inner: 520, outer: 2400, color: flared ? '#B8FFD0' : '#CFC4E8', alpha: flared ? 0.35 : 0.14, seed: 165, boil: boilOf(t) });
  ctx.translate(960 + jx, 540 + jy); ctx.scale(zoom, zoom); ctx.translate(-960, -540);
  const turn = lerp(-0.6, 0.3, outCubic((t - ck) / 0.2));
  const glowE = flared ? clamp(0.5 + (t - cb) / 0.08) * (0.9 + 0.1 * Math.sin(t * 31)) : 0.15;
  const r = 300;
  const expr = t < ck + 0.18 ? 'shocked' : t < cb ? 'shout' : 'determined';
  const hairWind = flared ? [-0.3, -1.2] : [-0.6, -0.2];
  const f = drawFace(ctx, 'deku', 820, 470, r, { expression: expr, turn, look: [0.5, 0.05], t, boil: bo, glowEyes: glowE, hood: 'down', mask: 'down', dirt: 0.4, sweat: 0.4, wind: hairWind });
  const [ex, ey] = f.eyes;
  const level = flared ? lerp(0.95, 0.55, smooth((t - cb) / 0.4)) : 0.3;
  FX.cowlLightning(ctx, [[ex - 560, ey - 260], [ex - 520, ey + 330], [ex + 560, ey - 200], [ex + 520, ey + 360], [ex - 80, ey + 470], [ex + 100, ey - 420]],
    { t, seed: 167, level, width: 1.2 });
  if (flared) {
    for (const e of [f.eyeL, f.eyeR]) glow(ctx, e[0], e[1], 320, '#5CFF8A', 0.45 * Math.exp(-(t - cb) / 0.4) + 0.2);
    if (t - cb < 0.45) {
      const b = boilOf(t, 15);
      K.lightning(ctx, ex - 700, ey - 380, ex + 260, ey + 520, { seed: 169 + b, boil: b, width: 10, color: '#E9FFF1', glow: '#5CFF8A', branches: 3, alpha: 1 - (t - cb) / 0.45 });
      K.lightning(ctx, ex + 720, ey - 300, ex - 200, ey + 560, { seed: 171 + b, boil: b, width: 8, color: '#E9FFF1', glow: '#5CFF8A', branches: 2, alpha: 1 - (t - cb) / 0.45 });
    }
  } else if (t >= ck) {
    K.twinkle(ctx, ex - 300, ey - 200, 40, { rot: 0.4, color: '#E9FFF1', glow: '#5CFF8A', alpha: 0.8 * (1 - clamp((t - ck) / 0.3)) });
  }
  ctx.restore();
  FX.impactFlash(ctx, { t, t0: cb, color: '#B8FFD0', dur: 0.2, alpha: 0.6 });
  ash(ctx, t, 36, 0.6, 30);
  const mouth = [960 + (f.mouth[0] - 960) * zoom + jx, 540 + (f.mouth[1] - 540) * zoom + jy];
  drawLines(g, t, P, S, { deku: mouth }, { sayAt: { deku: [1440, 235] } });
}

function s25Full(g, t, P, S, { cb, wh, cutT, bo }) {
  const { ctx } = g;
  const T1 = S.t1;
  const dx = 2300, gy = 930, sc = 0.3;
  const gone = reached(t, wh);
  const fw = fIn(t, wh);
  // a low, tilted camera close on him; after the launch it eases back over the crater
  const cv = keyed([[cutT, 2335, 800, 2.3, -0.055], [wh, 2350, 792, 2.42, -0.055], [wh + 0.3, 2440, 770, 1.95, -0.03], [T1, 2460, 765, 1.9, -0.03]], t);
  const d = sumJ(jolt(t, wh, 24, 0.16, 173), gone ? [0, 0] : shake(t, 2.5 + 3 * smooth((t - cutT) / Math.max(0.05, wh - cutT)), 174));
  const V = city.view(ctx, 'street_side', { cam: shaken(camAt(...cv), d), t, seed: SEED });
  const k = smooth((t - cutT) / Math.max(0.05, wh - cutT));

  ctx.save();
  V.apply(ctx);
  // cracks spreading under him, glowing green
  K.groundCracks(ctx, dx + 20, gy, 360, { seed: 175, n: 12, grow: gone ? 1 : 0.25 + 0.5 * k, squash: 0.16, color: '#0E0918', lip: 'rgba(120,255,170,0.65)', width: 6 });
  if (gone) {
    ctx.fillStyle = 'rgba(10,6,18,0.55)';
    ctx.beginPath(); ctx.ellipse(dx + 20, gy + 2, 150, 26, 0, 0, TAU); ctx.fill();
  }
  // pebbles drifting up off the asphalt (closed form), dropping back after the launch
  for (let i = 0; i < 14; i++) {
    const t0 = cutT + 0.3 * i * H(177, i, 1);
    const age = t - t0;
    if (age < 0) continue;
    let y = gy - 6 - 60 * age * (0.6 + 0.8 * H(177, i, 2));
    if (gone) y += 900 * (t - wh) ** 2;
    const x = dx - 200 + 420 * H(177, i, 3) + Math.sin(age * 3 + i) * 6;
    if (y > gy + 4) continue;
    const r = 5 + 8 * H(177, i, 4);
    ctx.fillStyle = ROCK[i % 3]; ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x - r * 0.2, y - r * 0.9); ctx.lineTo(x + r, y - r * 0.3); ctx.lineTo(x + r * 0.4, y + r * 0.7); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  glow(ctx, dx + 10, gy - 150, 340, '#5CFF8A', gone ? 0.3 * Math.exp(-(t - wh) / 0.25) : 0.18 + 0.14 * k);
  let DA = null;
  const crouch = poseAt([[cutT, pose('crouch', { lookX: 0.6, lookY: -0.1 })], [wh - 0.2, pose('crouch', { lean: 0.8, kR: 2.2, kL: 2.3, lookX: 0.7 })]], t);
  const leap = pose('flyingKick', { rot: 0.5, lookX: 0.6 });
  if (!gone) {
    DA = drawFighter(ctx, 'deku', crouch, { x: dx, y: gy, scale: sc, facing: 1, ...DEKU, t, boil: bo, wind: [-0.5, -0.9], dirt: 0.45, glowEyes: 1, expression: 'shout' });
    sleeveTear(ctx, DA, 1, 5);
    cowl(ctx, DA, t, { level: lerp(0.5, 0.8, k), seed: 179, width: 1.15 });
  } else if (fw < 3) {
    // the kick-off: two frames of him stretched off to the right in a green smear
    for (let i = 3; i >= 0; i--) {
      const x = dx + 120 + fw * 520 - i * 150;
      if (i > 0) drawFighter(ctx, 'deku', leap, { x, y: gy - 260, anchor: 'pelvis', scale: sc, facing: 1, ...DEKU, silhouette: '#7DFFA6', alpha: 0.5 - 0.1 * i });
      else {
        DA = drawFighter(ctx, 'deku', leap, { x, y: gy - 260, anchor: 'pelvis', scale: sc, facing: 1, ...DEKU, t, boil: bo, wind: [-1, 0], dirt: 0.45, glowEyes: 1, expression: 'shout' });
        cowl(ctx, DA, t, { level: 0.9, seed: 180 });
      }
    }
  }
  // the launch: a crater ring, dust, rocks and a green streak off to the right
  groundRing(ctx, t, wh, dx + 20, gy, 40, 440, { dur: 0.35, width: 18, squash: 0.2 });
  dustBurst(ctx, t, wh, dx - 60, gy - 6, 120, { seed: 181, grow: 0.3, life: 0.9, alpha: 0.85 });
  dustBurst(ctx, t, wh, dx + 90, gy - 6, 100, { seed: 183, grow: 0.3, life: 0.9, alpha: 0.85 });
  K.debris(ctx, { seed: 185, t, t0: wh, x: dx + 20, y: gy - 10, n: 18, speed: 900, spread: 1.6, angle: -Math.PI / 2 - 0.3, gravity: 2200, size: 12, colors: ROCK, ground: gy + 10 });
  if (gone && t < wh + 0.55) {
    const u = (t - wh) / 0.55;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.85 * (1 - u);
    const x0 = dx + 40, x1 = dx + 40 + 2600 * Math.min(1, (t - wh) / 0.1);
    const gr = ctx.createLinearGradient(x0, 0, x1, 0);
    gr.addColorStop(0, 'rgba(92,255,138,0)'); gr.addColorStop(0.5, 'rgba(92,255,138,0.75)'); gr.addColorStop(1, 'rgba(233,255,241,0.95)');
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.moveTo(x0, gy - 150); ctx.lineTo(x1, gy - 330); ctx.lineTo(x1, gy - 230); ctx.lineTo(x0, gy - 110); ctx.closePath(); ctx.fill();
    ctx.restore();
    FX.cowlLightning(ctx, [[dx + 60, gy - 150], [dx + 500, gy - 220], [dx + 1000, gy - 280]], { t, seed: 187, level: 0.7 * (1 - u), width: 1 });
  }
  ctx.restore();
  V.front(ctx);
  if (gone) K.speedStreaks(ctx, { angle: Math.PI, n: 24, color: '#E9FFF1', alpha: 0.32 * (1 - clamp((t - wh) / 0.4)), seed: 189, t, speed: 3400, w: SW, h: SH, thick: 4 });
  FX.impactFlash(ctx, { t, t0: wh, color: '#B8FFD0', dur: 0.14, alpha: 0.45 });
  ash(ctx, t, 38, 0.8);
  drawLines(g, t, P, S, { deku: DA ? V.toScreen(DA.head[0], DA.head[1]) : null });
}

// ============================================================================================ S26
// Side-on street (street_side). Deku flies in from screen-left in the ST. LOUIS SMASH kick, smeared on the whoosh;
// Naoya flickers aside in 24-fps steps a moment before it lands, so the heel meets only his afterimage on smash_s (a
// two-frame impact frame); the pressure wave rolls on, flattens a car and rips his sleeves to shreds; his stepped
// reappearance lands on the afterimage cue a little nearer the camera, and he glares at the torn sleeve.

function s26(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0, T1 = S.t1, bo = boilOf(t);
  const wh = cue(P, 'whoosh', 0) ?? T0 + 0.2, sm = cue(P, 'smash_s', 0) ?? T0 + 0.4, af = cue(P, 'afterimage', 0) ?? sm + 0.07;
  const gy = 930, sc = 0.3;
  const N0 = [1480, gy], N1 = [1235, gy + 70], ns1 = sc * 1.16;
  if (t >= af + 0.45) { s26Glance(g, t, P, S, { af, cut: af + 0.45, N1, ns1, bo }); return; }
  const carX = 1890;
  const fs = fIn(t, sm);
  const tm = fs >= 0 && fs < 2 ? sm : t;

  const cv = keyed([[T0, 1050, 715, 1.2, 0], [sm, 1340, 735, 1.24, 0], [sm + 0.4, 1500, 755, 1.1, 0], [T1, 1490, 765, 1.13, 0]], tm);
  const V = city.view(ctx, 'street_side', { cam: camAt(...cv), t, seed: SEED });

  // the kick: the heel reaches the afterimage's chest on the smash
  const kickP = pose('stLouisKick', { expr: 'shout' });
  const Jk = joints('deku', kickP, { x: 0, y: 0, anchor: 'pelvis', scale: sc, facing: 1 });
  const heel = Jk.ankleR[0] > Jk.ankleL[0] ? Jk.ankleR : Jk.ankleL;
  const Jn = joints('naoya', pose('sleeves'), { x: N0[0], y: N0[1], scale: sc, facing: -1 });
  const hitAt = mixP(Jn.pelvis, Jn.neck, 0.5);
  const kp = sub(hitAt, heel);
  const dAt = (tt) => {
    if (tt <= sm) return keyed([[T0, kp[0] - 1250, kp[1] - 260], [wh, kp[0] - 560, kp[1] - 90], [sm, kp[0], kp[1]]], tt);
    const u = tt - sm;
    const land = [N0[0] + 120, gy];
    return [lerp(kp[0], land[0], outCubic(u / 0.35)), lerp(kp[1], land[1] - 140, outCubic(u / 0.35))];
  };
  const landed = tm > sm + 0.35;
  const dPose = !landed ? kickP : poseAt([[sm + 0.35, pose('land', { lookX: -0.8 })], [sm + 0.75, pose('stance', { lookX: -0.4 })]], tm);
  const dp = dAt(tm);

  // Naoya: standing; stepped out of the way just before the hit; back in solid on the afterimage cue
  const stepA = sm - 0.1;
  const torn = reached(t, sm);
  const nStand = pose('sleeves', { lookX: 0.3 });
  const glance = pose('sleeves', { sR: 0.95, eR: 1.35, handR: 'open', lookY: 0.6, lookX: 0.5, head: 0.35 });
  const glare = poseAt([[af, pose('sleeves', { lookX: -0.2 })], [af + 0.3, glance], [T1 - 0.3, glance], [T1 - 0.12, pose('furious', { lookX: 0.8 })]], t);

  ctx.save();
  V.apply(ctx);
  // the car the wave flattens (bounces, then lies crushed)
  const crush = reached(t, sm + 0.06) ? outCubic((t - sm - 0.06) / 0.14) * 0.9 : 0;
  const hop = reached(t, sm + 0.06) ? Math.max(0, Math.sin(clamp((t - sm - 0.06) / 0.3) * Math.PI)) * 30 : 0;
  city.car(ctx, carX, gy - hop, 1.1, { dir: -1, color: '#5E4A7A', crush, t, seed: 191 });
  glass(ctx, { t, t0: sm + 0.08, x: carX, y: gy - 170, n: 16, seed: 193, speed: 520, spread: 2.2, angle: -1.2, gravity: 1500, size: 8, life: 0.9 });
  dustBurst(ctx, t, sm + 0.08, carX - 60, gy - 10, 110, { seed: 195, grow: 0.25, life: 1.0, alpha: 0.85 });
  // the wave: rings and pressure arcs rolling right from the heel
  for (const [lag, r1, w] of [[0, 520, 26], [0.06, 820, 16]]) {
    const dt = t - sm - lag;
    if (dt < 0 || dt > 0.4) continue;
    const u = outCubic(dt / 0.4);
    K.shockRing(ctx, hitAt[0], hitAt[1], lerp(40, r1, u), { width: w * (1 - u), alpha: 0.85 * (1 - u), squash: 0.55, halo: 0.3 });
  }
  if (t >= sm && t < sm + 0.3) {
    FX.slashArc(ctx, hitAt[0] - 60, hitAt[1], 260, -1.1, 1.1, { t, t0: sm, width: 60, life: 0.28, color: '#F4FFF8', edge: '#B8FFD0' });
    FX.slashArc(ctx, hitAt[0] + 40, hitAt[1], 380, -0.9, 0.9, { t, t0: sm + 0.04, width: 40, life: 0.28, color: '#F4FFF8', edge: '#B8FFD0' });
  }
  dustBurst(ctx, t, sm, hitAt[0] + 120, gy - 10, 130, { seed: 197, grow: 0.3, life: 1.1, alpha: 0.8 });

  // Naoya: before the step, the step's ghosts, the hit afterimage bursting, then solid at N1
  if (t < stepA) {
    drawFighter(ctx, 'naoya', nStand, { x: N0[0], y: N0[1], scale: sc, facing: -1, t, boil: bo, wind: [-0.4, -0.1], expression: 'smirk' });
  } else {
    const gh = [
      { t0: stepA, x: N0[0], y: N0[1], p: nStand, o: { scale: sc, facing: -1, t: stepA, boil: bo, wind: [-0.4, -0.1] } },
      { t0: stepA + 1 / 24, x: lerp(N0[0], N1[0], 0.45), y: lerp(N0[1], N1[1], 0.45), p: pose('dash', { rot: 0.3 }), o: { scale: lerp(sc, ns1, 0.45), facing: -1, t: stepA, boil: bo, wind: [0.6, -0.1] } },
      { t0: stepA + 2 / 24, x: lerp(N0[0], N1[0], 0.8), y: lerp(N0[1], N1[1], 0.8), p: pose('dash', { rot: 0.2 }), o: { scale: lerp(sc, ns1, 0.8), facing: -1, t: stepA, boil: bo, wind: [0.6, -0.1] } },
    ];
    // the afterimage at N0 takes the hit and bursts into film frames
    const hitGhost = t < sm ? gh : gh.slice(1);
    ghostTrail(ctx, t, hitGhost, { fade: 0.5, a0: 0.7, rich: 1 });
    if (t >= sm && t < sm + 0.45) {
      const u = (t - sm) / 0.45;
      for (let i = 0; i < 7; i++) {
        const a = -1.2 + 2.4 * H(199, i, 1), sp = 300 + 500 * H(199, i, 2);
        const x = hitAt[0] + Math.cos(a) * sp * u, y = hitAt[1] + Math.sin(a) * sp * u + 300 * u * u;
        ctx.save(); ctx.translate(x, y); ctx.rotate((H(199, i, 3) - 0.5) * 6 * u);
        filmFrame(ctx, 0, 0, 70 + 40 * H(199, i, 4), 50 + 30 * H(199, i, 5), 0.8 * (1 - u));
        ctx.restore();
      }
    }
    if (reached(t, af)) {
      const NA = drawFighter(ctx, 'naoya', glare, { x: N1[0], y: N1[1], scale: ns1, facing: 1, t, boil: bo, wind: [-0.2, -0.3], sleeves: 'torn', dirt: 0.15,
        expression: t < af + 0.3 ? 'shocked' : 'angry' });
      if (NA) {
        tatters(ctx, NA.forearmR, t, { seed: 245, n: 5, wind: 0.3 });
        scraps(ctx, { t, t0: af, x: NA.forearmL ? NA.forearmL[0][0] : N1[0], y: NA.forearmL ? NA.forearmL[0][1] : N1[1] - 200, n: 8, seed: 201, speed: 320, angle: -0.5, spread: 1.8, size: 12, color: '#2B2A33', dark: '#1C1C22' });
        scraps(ctx, { t, t0: af, x: NA.forearmR ? NA.forearmR[0][0] : N1[0], y: NA.forearmR ? NA.forearmR[0][1] : N1[1] - 200, n: 6, seed: 203, speed: 280, angle: -0.3, spread: 1.6, size: 10, color: '#2B2A33', dark: '#1C1C22' });
      }
    }
  }
  void torn;

  // Deku: smear ghosts on the whoosh, the kick, the landing skid
  if (t >= wh && t < sm) {
    for (const lag of [0.09, 0.06, 0.03]) {
      const q = dAt(t - lag);
      drawFighter(ctx, 'deku', kickP, { x: q[0], y: q[1], anchor: 'pelvis', scale: sc, facing: 1, ...DEKU, silhouette: '#7DFFA6', alpha: 0.25 + 0.1 * (0.09 - lag) / 0.03 });
    }
  }
  const DA = drawFighter(ctx, 'deku', dPose, landed ? { x: dp[0], y: gy, scale: sc, facing: tm > sm + 0.55 ? -1 : 1, ...DEKU, t, boil: bo, wind: [0.5, -0.4], dirt: 0.45, glowEyes: 0.8, expression: 'determined' }
    : { x: dp[0], y: dp[1], anchor: 'pelvis', scale: sc, facing: 1, ...DEKU, t, boil: bo, wind: [-1, 0.1], dirt: 0.45, glowEyes: 1, expression: 'shout' });
  sleeveTear(ctx, DA, 1, 5);
  cowl(ctx, DA, t, { level: tm < sm + 0.3 ? 0.75 : 0.5, seed: 205 });
  if (landed) dustBurst(ctx, t, sm + 0.35, dp[0] - 40, gy - 4, 50, { seed: 207, grow: 0.2, life: 0.7, alpha: 0.7 });
  ctx.restore();
  V.front(ctx);

  if (t < sm) K.speedStreaks(ctx, { angle: Math.PI, n: 24, color: '#E9FFF1', alpha: 0.3, seed: 209, t, speed: 3200, w: SW, h: SH, thick: 3 });
  const hs = V.toScreen(hitAt[0], hitAt[1]);
  if (fs >= 2 && fs < 8) K.concentrationLines(ctx, { cx: hs[0], cy: hs[1], n: 120, inner: 280, outer: 2400, color: PAPER, alpha: 0.45 * (1 - (fs - 2) / 6), seed: 211, boil: fs });
  FX.impactFlash(ctx, { t, t0: sm + 2 / FPS, color: '#E9FFF1', dur: 0.18, alpha: 0.55 });
  ash(ctx, t, 40, 0.8);
  impactBW(ctx, t, sm, { at: hs, seed: 213, frames: 2, neg: [true, false], inner: 200 }, (ink) => {
    V.apply(ctx);
    drawFighter(ctx, 'deku', kickP, { x: kp[0], y: kp[1], anchor: 'pelvis', scale: sc, facing: 1, ...DEKU, silhouette: ink });
    ctx.globalAlpha = 0.6;
    drawFighter(ctx, 'naoya', nStand, { x: N0[0], y: N0[1], scale: sc, facing: -1, silhouette: ink });
  });
  drawLines(g, t, P, S, {}, { attackAt: { all: S26_ATTACK } });
}

const S26_ATTACK = [1290, 175];                               // the attack name sits top right, clear of Naoya's close-up

/** S26's last beat: a close shot on Naoya lifting his shredded sleeve, annoyed, then his eyes sliding to Deku. */
function s26Glance(g, t, P, S, { af, cut, N1, ns1, bo }) {
  const { ctx } = g;
  const T1 = S.t1;
  const u = clamp((t - cut) / Math.max(0.05, T1 - cut));
  const tw = fIn(t, cut + 0.28) >= 0 && fIn(t, cut + 0.28) < 3 ? 0.012 : 0;   // a twitch of anger
  const V = city.view(ctx, 'street_side', { cam: camAt(N1[0] + 133 - 10 * u, N1[1] - 300 + 6 * u, 3.0 + 0.12 * u + tw, 0.02), t, seed: SEED });
  wash(ctx, '#140C20', 0.3);
  const look = t < T1 - 0.2 ? 0.15 : 0.85;
  const p = pose('sleeves', { sR: 0.95, eR: 1.35, handR: 'open', lookY: t < T1 - 0.2 ? 0.6 : 0.1, lookX: look, head: 0.35 - 0.2 * smooth((t - (T1 - 0.2)) / 0.12) });
  ctx.save();
  V.apply(ctx);
  const NA = drawFighter(ctx, 'naoya', p, { x: N1[0], y: N1[1], scale: ns1, facing: 1, t, boil: bo, wind: [-0.35, -0.25], sleeves: 'torn', dirt: 0.15, expression: 'angry' });
  if (NA && NA.forearmR) {
    tatters(ctx, NA.forearmR, t, { seed: 243, n: 7, wind: 0.25 });
    const e = NA.forearmR[0];
    scraps(ctx, { t, t0: cut - 0.2, x: e[0], y: e[1], n: 5, seed: 241, speed: 60, angle: -1.2, spread: 2.4, size: 5, color: '#2B2A33', dark: '#1C1C22' });
  }
  ctx.restore();
  V.front(ctx);
  ash(ctx, t, 44, 0.7, 30);
  drawLines(g, t, P, S, {}, { attackAt: { all: S26_ATTACK } });
}

// ============================================================================================ S27
// The boulevard, Deku in the middle. On the zip Levi swings in from the left and drops onto a wrecked car's roof (land:
// it dents), Mikasa swings in from the right and lands in a skid (land), and Naoya strolls up the street toward Deku,
// torn sleeves and all. "Brat's alone now." The others orbit slowly round Deku against the panning city as the camera
// pushes in and the riser builds; Full Cowl crackles harder, the letterbox creeps in. It ends exactly on the layout,
// poses and camera fsFreeze's S28 opens on (S27_END), so the cut into Naoya's dash is seamless.

const S27_END = { deku: [0, 12], car: [-4.26, 11.02], mikasa: [3.69, 14.05], naoya: [2.48, 10.68], cam: [925, 688, 1.95, 0] };

function s27(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0, T1 = S.t1, bo = boilOf(t);
  const zp = cue(P, 'zip', 0) ?? T0, l1 = cue(P, 'land', 0) ?? T0 + 0.4, l2 = cue(P, 'land', 1) ?? T0 + 0.8;
  const rs = cue(P, 'riser', 0) ?? T0 + 2.4;
  const say = (P.lines && P.lines[0] && P.lines[0][0]) ?? T0 + 1.6;
  const u = clamp((t - T0) / (T1 - T0)), ur = smooth((t - rs) / Math.max(0.05, T1 - rs));

  // the orbit: the others turn round Deku, gathering pace with the riser, and arrive where S28 has them
  const th = -0.36 * (1 - (0.4 * u + 0.6 * u * u));
  const D = S27_END.deku;
  const orb = ([X, Z]) => {
    const dx = X - D[0], dz = Z - D[1], c = Math.cos(th), s = Math.sin(th);
    return [D[0] + dx * c - dz * s, D[1] + dx * s + dz * c];
  };
  const [ex, ey, ez, er] = S27_END.cam;
  const ke = 0.35 * u + 0.65 * smooth(u);
  const cv = [lerp(ex + 150, ex, ke) - 520 * th * (1 - ke), lerp(ey - 40, ey, ke), lerp(1.5, ez, ke), lerp(-0.02, er, ke)];
  const d = sumJ(jolt(t, l1, 6, 0.12, 221), jolt(t, l2, 6, 0.12, 222));
  const V = city.view(ctx, 'wide_boulevard', { cam: shaken(camAt(...cv), d), t, seed: SEED });
  const P3 = (X, Y, Z) => V.project(X, Y, Z);
  const G3 = (xz) => V.project(xz[0], 0, xz[1]);
  const scAt = (p) => V.scaleAt(p[1]);

  const carXZ = orb(S27_END.car), mXZ = orb(S27_END.mikasa);
  const walk = smooth(clamp((t - T0) / Math.max(0.05, rs + 0.4 - T0)));
  const nXZ = orb([lerp(5.4, S27_END.naoya[0], walk), lerp(16.2, S27_END.naoya[1], walk)]);
  const carP = G3(carXZ), carS = scAt(carP);
  const roofY = 1.45;

  ctx.save();
  V.apply(ctx);
  // dust stirring along the ground
  for (let i = 0; i < 3; i++) {
    const age = (((t - T0 + i * 0.9) % 2.7) + 2.7) % 2.7;
    const q = P3(-6 + 6 * i + 1.6 * age, 0, 14 + i);
    K.dustCloud(ctx, q[0], q[1] - 6, 30 + 30 * age, { seed: 223 + i, t, fill: DUST.fill, shade: DUST.shade, outline: '#4A3B4C', lineW: 1.2, alpha: 0.3 * Math.sin((age / 2.7) * Math.PI), grow: 1, flat: 0.5, puffs: 6 });
  }
  // depth order, farthest first: Mikasa (Z 14), Naoya (strolling in from far back), Deku (12), the car and Levi (11), Naoya once nearer
  const actors = [];
  actors.push({ z: mXZ[1], draw: () => {
    if (t < l2 - 0.42) return null;
    if (!reached(t, l2)) {
      const m3 = keyed([[l2 - 0.42, 10.5, 6.2, 15.0], [l2 - 0.12, 5.6, 1.4, 14.4], [l2, mXZ[0] + 0.35, 0.62, mXZ[1]]], t), mp = P3(...m3);
      const MA = drawFighter(ctx, 'mikasa', pose('odmSwing', { rot: -0.1 }), { x: mp[0], y: mp[1], anchor: 'pelvis', scale: scAt(G3([m3[0], m3[2]])), facing: -1, t, boil: bo, wind: [0.8, 0.4], dirt: 0.45 });
      const hk = P3(13.5, 10, 16.5);
      if (MA && MA.wireR) FX.odmWire(ctx, MA.wireR[0], MA.wireR[1], hk[0], hk[1], { t, t0: l2 - 0.6, width: 2, seed: 233 });
      return null;
    }
    const skid = 0.35 * (1 - outCubic(clamp((t - l2) / 0.25)));
    const mp = G3([mXZ[0] + skid, mXZ[1]]);
    const mpz = poseAt([[l2, pose('land')], [l2 + 0.55, pose('bladeStance', { lookX: 0.6 })]], t);
    drawFighter(ctx, 'mikasa', mpz, { x: mp[0], y: mp[1], scale: scAt(mp), facing: -1, t, boil: bo, wind: [-0.5, -0.15], dirt: 0.45, expression: 'determined' });
    dustBurst(ctx, t, l2, mp[0] + 20, mp[1] - 2, 40, { seed: 235, grow: 0.2, life: 0.8, alpha: 0.7, flat: 0.6 });
    groundRing(ctx, t, l2, mp[0], mp[1], 10, 120, { dur: 0.25, squash: 0.25, width: 8 });
    return null;
  } });
  actors.push({ z: nXZ[1], draw: () => {
    const Np = G3(nXZ), sN = scAt(Np);
    const strolling = walk < 1;
    const ph = ((t - T0) * 0.85) % 1;
    const np = strolling ? { ...lerpPose(pose('run', { phase: ph }), pose('sleeves', { lookX: -0.3 }), 0.8), lean: 0.04 * Math.sin(ph * TAU) } : pose('sleeves', { lookX: -0.4 });
    drawFighter(ctx, 'naoya', np, { x: Np[0], y: Np[1] - (strolling ? 3 * Math.abs(Math.sin(ph * TAU)) * sN / 0.15 : 0), scale: sN, facing: -1, t, boil: bo,
      wind: [-0.5, -0.15], sleeves: 'torn', dirt: 0.15, expression: 'smirk' });
    return null;
  } });
  let DA = null;
  actors.push({ z: D[1], draw: () => {
    const Dp = G3(D);
    const lookAt = t < l1 ? 0.2 : t < l2 ? -0.85 : t < say - 0.1 ? 0.8 : t < rs ? -0.8 : t < T1 - 0.6 ? 0.2 + 0.4 * Math.sin((t - rs) * 3.2) : 0.6;
    const dp = pose('stance', { turn: 0.35, lookX: lookAt, headTurn: lookAt < 0 ? 0.2 : 0.45 });
    DA = drawFighter(ctx, 'deku', dp, { x: Dp[0], y: Dp[1], scale: scAt(Dp), ...DEKU, t, boil: bo, wind: [-0.5, -0.15],
      dirt: 0.45, sweat: lerp(0.2, 0.8, ur), glowEyes: lerp(0.3, 0.8, ur), expression: 'determined' });
    sleeveTear(ctx, DA, 1, 5);
    cowl(ctx, DA, t, { level: lerp(0.45, 0.68, ur), seed: 237 });
    return null;
  } });
  let LA = null;
  actors.push({ z: carXZ[1], draw: () => {
    // the wreck Levi lands on (the roof dents on the landing)
    const dent = reached(t, l1) ? 0.12 * outCubic((t - l1) / 0.1) : 0;
    city.car(ctx, carP[0], carP[1], carS * 4.7, { dir: 1, color: '#6E3A44', crush: dent, t, seed: 225 });
    if (t < zp) return null;
    if (!reached(t, l1)) {
      const l3 = keyed([[zp, -10.5, 7.5, 12.5], [l1 - 0.14, -5.4, 3.0, 11.6], [l1, carXZ[0], roofY + 0.62, carXZ[1]]], t), lp = P3(...l3);
      LA = drawFighter(ctx, 'levi', pose('odmSwing', { rot: 0.2 }), { x: lp[0], y: lp[1], anchor: 'pelvis', scale: scAt(G3([l3[0], l3[2]])), facing: 1, t, boil: bo, wind: [-0.8, 0.4] });
      const hk = P3(-13.5, 11, 15);
      if (LA && LA.wireR) FX.odmWire(ctx, LA.wireR[0], LA.wireR[1], hk[0], hk[1], { t, t0: zp - 0.2, width: 2, seed: 227 });
    } else {
      const rp = P3(carXZ[0], roofY * (1 - 0.55 * dent / 0.9), carXZ[1]);
      const lp = poseAt([[l1, pose('perch', { lean: 0.95 })], [l1 + 0.3, pose('perch', { lookX: 0.6 })], [say - 0.1, pose('perch', { lookX: 0.7, headTurn: 0.75 })]], t);
      LA = drawFighter(ctx, 'levi', lp, { x: rp[0], y: rp[1], scale: carS, facing: 1, t, boil: bo, wind: [-0.45, -0.15], expression: t < say ? 'neutral' : 'annoyed' });
      FX.metalSparks(ctx, rp[0], rp[1], { t, t0: l1, dir: -Math.PI / 2, n: 14, seed: 229, spread: 2.6, speed: 300, size: 0.4 });
      dustBurst(ctx, t, l1, rp[0], rp[1] + 4, 24, { seed: 231, grow: 0.15, life: 0.5, alpha: 0.6, flat: 0.7 });
    }
    return null;
  } });
  actors.sort((a, b) => b.z - a.z);
  for (const a of actors) a.draw();
  ctx.restore();
  V.front(ctx);

  if (t > rs && DA) {
    const ds = V.toScreen(DA.chest[0], DA.chest[1]);
    K.concentrationLines(ctx, { cx: ds[0], cy: ds[1], n: 100, inner: 380, outer: 2400, color: '#FFFFFF', alpha: 0.16 * ur, seed: 239, boil: boilOf(t, 8) });
  }
  ash(ctx, t, 42, 0.85);
  letterbox(ctx, 0.5 * ur);
  drawLines(g, t, P, S, { levi: LA ? V.toScreen(LA.head[0], LA.head[1]) : null });
}
