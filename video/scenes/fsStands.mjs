// fsStands: shots S57-S65 of "Deku & Bakugo vs Levi, Mikasa & Naoya" (treatments/fight-vs.md): the trio takes the
// upper hand back, with near misses on both sides.
//   S57 Naoya at full speed: 24-fps steps in across the street, then an abstract speed panel where film strips race
//       across the frame and three palm strikes land on Deku in one second, each from another side, the earlier
//       positions lingering as afterimages; back on the street Naoya hops over the reeling Deku and blinks around
//       Bakugo, who doesn't flinch.
//   S58 "Touch me and you EXPLODE." Naoya's palm lands on Bakugo's chest and the cel frame snaps shut around him,
//       but Bakugo's planted trap goes off point-blank: the cel cracks, shatters, and Naoya is blown away; it punches
//       in on Bakugo's grin for the last 12 frames.
//   S59 Levi's SPIN: he swings in on a wire and becomes a cyclone of blade arcs that drills down the boulevard,
//       grinds the asphalt and catches Deku with its edge: the cape is shredded and he is thrown across the street
//       into a facade.
//   S60 The cyclone comes round for a second pass; Deku FLOATs straight up and it passes under his boots.
//   S61 Mid-air: Blackwhip catches both blades and stops the spin dead; Levi lets go of the handles, flips and
//       kicks Deku square in the face.
//   S62 Levi lands lightly, empty-handed: "Not bad, brat." Deku wipes his mouth and smiles.
//   S63 Mikasa dives on Bakugo and pins his cracked gauntlet to a broken wall with an ejected blade; her second blade
//       whips past his face (a few hairs fly); he blasts her point-blank with his free hand and both are thrown
//       sprawling.
//   S64 The pincer on the boulevard: Levi swings in on the left, Mikasa on the right, Naoya steps onto a lamp post
//       above; the heroes stand back to back, breathing hard. A slow push.
//   S65 All three attack at once and time slows to a crawl (letterbox, draining colour): a slow wide, then close on
//       Levi's blade tips, Mikasa's blades and Naoya's reaching palm, and a near-frozen wide in the silence.
// Pure: every frame is a function of (t, P, S); randomness from seeded hashes; all words come from drawLines.

import { drawFighter, drawFace, pose, lerpPose, reach, joints, duotone } from './lib/anime/fighters.mjs';
import * as FX from './lib/anime/fx.mjs';
import * as city from './lib/anime/city.mjs';
import {
  SW, SH, FPS, clamp, lerp, smooth, outCubic, inCubic, boilOf, reached, cue, shake, wash, letterbox, drawLines,
} from './lib/anime/shotkit.mjs';
import * as K from './lib/amkit.mjs';

export const meta = { type: 'fight', budgetMs: 300 };
export const defaults = {};

const SHOTS = { S57: s57, S58: s58, S59: s59, S60: s60, S61: s61, S62: s62, S63: s63, S64: s64, S65: s65 };
export function draw(g, t, F, P, S) { const f = SHOTS[P.shot]; if (f) f(g, t, F, P, S); }

// ============================================================================================ helpers

const INK = '#0B0B12';
const PAPER = '#FFFFFF';
const TAU = Math.PI * 2;
const H = K.hash01;
const DUST = { fill: '#BCA19B', shade: '#6F5B6B' };          // street dust in the dusk light
const ROCK = ['#6C5C70', '#4A3E52', '#857487'];
const GHOST = duotone('#16323E', '#DDFBFF');                  // Naoya's afterimages
const FILM = '#CFF6FF';
const HERO = { hood: 'down', mask: 'down' };
const DEKU_A = { ...HERO, cape: 'shredded', dirt: 0.6 };      // before the cyclone catches him (S59): as fsCounterB leaves him
const DEKU_B = { ...HERO, cape: 'shredded', dirt: 0.7 };      // after
const BAKU = { gauntletR: 'cracked', dirt: 0.45, sweat: 0.35 };
const NAOYA = { sleeves: 'torn', dirt: 0.3 };
const SAY_NAOYA = [1450, 200];                                // S57: the balloon stays put while he blinks around
const WIDE = { cx: 960, hy: 470, f: 1000, camH: 3.2 };       // city.mjs's wide_boulevard projection (camera planning)

const fr = (t) => Math.floor(t * FPS + 0.5);
/** Frames since an event (0 on the event's own frame; negative before). */
const fIn = (t, t0) => (t0 === undefined ? -999 : fr(t) - fr(t0));
const camAt = (x, y, zoom = 1, rot = 0) => ({ x: x - SW / 2, y: y - SH / 2, zoom, rot });
const mixA = (a, b, u) => a.map((v, i) => lerp(v, b[i], u));
const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const add = (a, d, k = 1) => [a[0] + d[0] * k, a[1] + d[1] * k];
const mixP = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
const unit = (a, b) => { const d = dist(a, b); return d > 1e-6 ? [(b[0] - a[0]) / d, (b[1] - a[1]) / d] : [1, 0]; };
const bez = (p0, p1, p2, s) => {
  const a = (1 - s) * (1 - s), b = 2 * s * (1 - s), c = s * s;
  return [a * p0[0] + b * p1[0] + c * p2[0], a * p0[1] + b * p1[1] + c * p2[1]];
};
const bell = (t, t0, a, b) => (t < t0 ? smooth((t - (t0 - a)) / a) : 1 - smooth((t - t0) / b));
const span = (t, a, b) => clamp((t - a) / Math.max(1e-3, b - a));
/** wide_boulevard's projection of street metres (X across, Y up, Z away) to the fighter plane. */
const w3 = (X, Y, Z) => { const z = Math.max(0.05, Z); return [WIDE.cx + (WIDE.f * X) / z, WIDE.hy - (WIDE.f * (Y - WIDE.camH)) / z]; };
/** Rig scale of a fighter standing Z metres away in the boulevard (1000 px = 180 cm at the fighter plane). */
const s3 = (Z) => 1.8 / Math.max(0.5, Z);

/** Catmull-Rom through keyed values [[time, v1, v2, ...]], held at both ends. */
function keyed(keys, t) {
  const n = keys.length;
  if (t <= keys[0][0]) return keys[0].slice(1);
  if (t >= keys[n - 1][0]) return keys[n - 1].slice(1);
  let i = 0;
  while (i < n - 2 && t > keys[i + 1][0]) i++;
  const k0 = keys[Math.max(0, i - 1)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(n - 1, i + 2)];
  const u = clamp((t - k1[0]) / Math.max(1e-4, k2[0] - k1[0])), u2 = u * u, u3 = u2 * u;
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
    if (t < tb) return lerpPose(pa, pb, (e || smooth)(clamp((t - ta) / Math.max(1e-4, tb - ta))));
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
function cowl(ctx, A, t, { level = 0.45, seed = 5, alpha = 1 } = {}) {
  if (!A) return;
  const pts = [A.head, A.chest, A.pelvis, A.handR, A.handL, A.kneeR, A.kneeL, A.footR, A.footL, A.shoulderR, A.shoulderL];
  if (A.forearmR) pts.push(A.forearmR[0]);
  if (A.forearmL) pts.push(A.forearmL[0]);
  FX.cowlLightning(ctx, pts.filter(Boolean), { t, seed, level, alpha });
}

/** One of Naoya's afterimages: the fighter in pale film colours, composited at alpha a. */
function ghost(ctx, who, p, o, a) {
  if (a <= 0.03) return null;
  return drawFighter(ctx, who, p, { ...o, colors: GHOST, alpha: Math.min(1, a) });
}

/** A fighter's anchors without visible ink (an invisible silhouette pass). */
function probe(ctx, who, p, o) {
  ctx.save();
  ctx.globalAlpha = 0;
  const A = drawFighter(ctx, who, p, { ...o, silhouette: '#000000' });
  ctx.restore();
  return A;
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
function filmFrame(ctx, cx, cy, w, h, alpha, color = FILM) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, w * 0.018);
  ctx.strokeRect(cx - w / 2, cy - h / 2, w, h);
  ctx.fillStyle = color;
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
  }
  ctx.restore();
}

/** Scraps of torn fabric flying off (x, y) from t0; `fall` slows them like cloth. */
function scraps(ctx, { t, t0, x, y, n = 6, seed = 1, speed = 260, angle = -2.4, spread = 1.4, size = 10, colors = ['#2B2A26', '#1A1916', '#2F5A3A'], life = 1.2, fall = 300 }) {
  const dt = t - t0;
  if (t0 === undefined || dt < 0 || dt > life) return;
  ctx.save();
  ctx.globalAlpha *= clamp((life - dt) / 0.4);
  ctx.lineJoin = 'round';
  for (let i = 0; i < n; i++) {
    const a = angle + (H(seed, i, 1) - 0.5) * spread, sp = speed * (0.4 + 0.6 * H(seed, i, 2));
    const drag = 1 - Math.exp(-dt * 3);
    const px = x + Math.cos(a) * sp * drag / 3 + Math.sin(dt * 5 + i) * size * 0.8, py = y + Math.sin(a) * sp * drag / 3 + fall * dt * dt;
    const r = size * (0.6 + 0.8 * H(seed, i, 3)), rot = H(seed, i, 4) * TAU + 9 * dt * (H(seed, i, 5) - 0.5);
    ctx.save();
    ctx.translate(px, py); ctx.rotate(rot);
    ctx.beginPath();
    ctx.moveTo(-r, -r * 0.3); ctx.lineTo(r * 0.8, -r * 0.5); ctx.lineTo(r, r * 0.2); ctx.lineTo(-r * 0.3, r * 0.45);
    ctx.closePath();
    ctx.fillStyle = colors[i % colors.length];
    ctx.fill();
    ctx.lineWidth = Math.max(1, r * 0.18); ctx.strokeStyle = INK; ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/** A burst of ground dust at (x, y): grows over `grow` s and fades by `life` s. */
function dustBurst(ctx, t, t0, x, y, r, { seed = 1, grow = 0.35, life = 1.1, alpha = 0.95, flat = 0.45 } = {}) {
  const dt = t - t0;
  if (t0 === undefined || dt < 0 || dt > life || r <= 1) return;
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
    const dir = Math.atan2(p[1] - q[1], p[0] - q[0]);
    FX.gasPuff(ctx, p[0], p[1], { t, t0: tk, dir, seed: seed * 37 + k, size: size * (0.8 + 0.4 * H(seed, k, 3)), n: 7 });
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

/** Drains the colour from everything drawn so far (amount 0..1). Call without a camera. */
function desat(ctx, amount) {
  if (amount <= 0.003) return;
  ctx.save();
  ctx.globalCompositeOperation = 'saturation';
  ctx.globalAlpha = clamp(amount);
  ctx.fillStyle = '#808080';
  ctx.fillRect(-100, -100, SW + 200, SH + 200);
  ctx.restore();
}

/** Naoya's palm hit at (x, y): a pale cyan flash, a shock ring and a white star, over 0.32 s from t0. */
function palmBurst(ctx, t, t0, x, y, r, seed = 1) {
  const dt = t - t0;
  if (t0 === undefined || dt < 0 || dt > 0.32) return;
  const k = dt / 0.32;
  glow(ctx, x, y, r * (1.4 - 0.4 * k), '#BDEFFF', 0.95 * (1 - k));
  K.shockRing(ctx, x, y, r * (0.25 + 1.3 * outCubic(k)), { width: r * 0.22 * (1 - k) + 2, color: '#E8FCFF', alpha: 1 - k, lineW: Math.max(1.5, r * 0.025) });
  const R = r * (0.55 + 0.9 * outCubic(Math.min(1, k * 2.5))) * (1 - k * 0.55), n = 9;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha *= 1 - k;
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * TAU + H(seed, i, 1) * 0.2;
    const rr = i % 2 ? R * 0.26 : R * (0.7 + 0.5 * H(seed, i, 2));
    i ? ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = Math.max(1.5, r * 0.025);
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.restore();
}

/** Jagged radial cracks from (x, y), grown to k (0..1) of length r. */
function crackStar(ctx, x, y, r, k, { seed = 1, n = 8, color = INK, width = 3, alpha = 1, squash = 1 } = {}) {
  if (k <= 0.01 || alpha <= 0.01 || r <= 1) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + (H(seed, i, 1) - 0.5) * 0.6, L = r * (0.5 + 0.6 * H(seed, i, 2)) * clamp(k);
    ctx.moveTo(x, y);
    for (let j = 1; j <= 4; j++) {
      const rr = (L * j) / 4, jit = (H(seed, i, 10 + j) - 0.5) * 0.5;
      ctx.lineTo(x + Math.cos(a + jit) * rr, y + Math.sin(a + jit) * rr * squash);
    }
  }
  ctx.stroke();
  ctx.restore();
}

/** A long single-edged steel blade with its chisel tip at `tip`, running back along `ang` for `len`. */
function bladeShape(ctx, tip, ang, len, w, { alpha = 1, glintU = null, handle = false } = {}) {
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
  path(body); ctx.lineWidth = Math.max(1.5, w * 0.16); ctx.strokeStyle = INK; ctx.stroke();
  if (handle) {
    // the trigger handle the blade sits in: a dark grip with a steel cap
    const hw = w * 1.7, hl = len * 0.24;
    path([P(len - w * 0.2, -hw * 0.5), P(len + hl, -hw * 0.42), P(len + hl, hw * 0.55), P(len - w * 0.2, hw * 0.5)]);
    ctx.fillStyle = '#3A3A44'; ctx.fill(); ctx.stroke();
    path([P(len + hl * 0.15, hw * 0.5), P(len + hl * 0.75, hw * 0.5), P(len + hl * 0.6, hw * 1.25), P(len + hl * 0.3, hw * 1.25)]);
    ctx.fillStyle = '#23232B'; ctx.fill(); ctx.stroke();
  }
  if (glintU !== null) {
    const g = P(glintU, w * 0.25);
    ctx.globalCompositeOperation = 'lighter';
    K.twinkle(ctx, g[0], g[1], w * 2.2, { rot: 0.2, color: '#FFFFFF', glow: '#DDEBFF' });
  }
  ctx.restore();
}

/** Small palm sparks popping around (x, y) (Bakugo's ready hands), re-rolled every 2 frames. */
function palmSparks(ctx, t, x, y, r, { seed = 1, alpha = 1 } = {}) {
  K.sparkles(ctx, { seed: seed * 7 + Math.floor(t * 15), t, cx: x, cy: y, spread: r, n: 5, size: r * 0.35, color: '#FFF1B0', glow: '#FFB13B', alpha, rate: 2 });
}

/** The heads of the visible fighters in screen space, for drawLines. */
const headOf = (V, A) => (A && A.head ? (V ? V.toScreen(A.head[0], A.head[1]) : A.head) : null);

// ============================================================================================ S57
// Naoya at full speed. Frames 0-9: the street side-on; he steps in from the right at 24 fps, film strips racing over
// the frame. Two frames before the first thud it cuts to an abstract speed panel: the three palm strikes land on
// the thuds (chest from the front, the back from behind, an upward palm under the chin), each from a new side, the
// earlier positions lingering as afterimages; the third gets a two-frame impact frame and Deku is launched. On the
// second afterimage cue it cuts back to the street: Deku lands reeling, Naoya hops over him toward Bakugo and, on the
// third, blinks around him; Bakugo doesn't flinch.

const ST = { baku: 250, deku: 760, dekuKneel: 712, naoyaEnd: 525, sc: 0.3 };   // street_side plane positions (S57-S58)

function s57(g, t, F, P, S) {
  const T0 = S.t0;
  const a0 = cue(P, 'afterimage', 0) ?? T0, a1 = cue(P, 'afterimage', 1) ?? T0 + 1.2, a2 = cue(P, 'afterimage', 2) ?? T0 + 2.0;
  const hits = [cue(P, 'thud', 0) ?? T0 + 0.4, cue(P, 'thud', 1) ?? T0 + 0.6, cue(P, 'thud', 2) ?? T0 + 0.8];
  const cutIn = hits[0] - 2 / FPS;
  if (!reached(t, cutIn)) s57Dash(g, t, P, S, a0, cutIn);
  else if (!reached(t, a1)) s57Flurry(g, t, P, S, cutIn, hits, a1);
  else s57Turn(g, t, P, S, a1, a2);
}

function s57Dash(g, t, P, S, a0, cutIn) {
  const { ctx } = g;
  const bo = boilOf(t);
  const k = span(t, S.t0, cutIn);
  const cv = mixA([1010, 700, 1.55], [905, 706, 1.8], outCubic(k));
  const V = city.view(ctx, 'street_side', { cam: shaken(camAt(...cv), jolt(t, a0, 6, 0.1, 3)), t, seed: 3 });
  const gy = V.ground, sc = ST.sc;
  ctx.save();
  V.apply(ctx);
  // Deku braces
  const dp = lerpPose(pose('stance'), pose('block'), smooth((t - a0) / 0.22));
  const DA = drawFighter(ctx, 'deku', dp, { x: ST.deku, y: gy, scale: sc, facing: 1, ...DEKU_A, t, boil: bo, wind: [-0.5, -0.1], expression: 'determined' });
  cowl(ctx, DA, t, { seed: 5 });
  // Naoya: 24-fps steps in from the right edge
  const p0 = 1600, p1 = ST.deku + 245;
  let NA = null;
  for (const st of FX.afterimageSteps(t, a0, cutIn, 4, { fps: 24, ease: (v) => v, alpha: 0.6 })) {
    const x = lerp(p0, p1, st.u);
    const np = st.u < 0.7 ? pose('dash') : lerpPose(pose('dash'), pose('palmStrike'), (st.u - 0.7) / 0.3);
    const o = { x, y: gy, scale: sc, facing: -1, ...NAOYA, t, boil: bo, wind: [1.2, -0.2] };
    if (st.ghost) {
      ghost(ctx, 'naoya', np, o, st.alpha * 0.8);
      filmFrame(ctx, x, gy - sc * 520, sc * 760, sc * 1080, st.alpha * 0.55);
    } else NA = drawFighter(ctx, 'naoya', np, { ...o, expression: 'smirk' });
  }
  ctx.restore();
  V.front(ctx);
  FX.filmStrip(ctx, { t, seed: 3, y: 120, speed: 3400, frames: 5, h: 130, angle: -0.04, alpha: 0.6, dir: -1 });
  FX.filmStrip(ctx, { t, seed: 5, y: 1000, speed: 3800, frames: 6, h: 110, angle: 0.03, alpha: 0.55, dir: -1 });
  K.speedStreaks(ctx, { angle: Math.PI, n: 22, color: '#E8FCFF', alpha: 0.35, seed: 6, t, speed: 3000, w: SW, h: SH, thick: 4 });
  if (fIn(t, a0) === 0) wash(ctx, FILM, 0.18);
  ash(ctx, t, 57, 0.7);
  drawLines(g, t, P, S, { naoya: headOf(V, NA) }, { sayAt: { naoya: SAY_NAOYA } });
}

function s57Flurry(g, t, P, S, cutIn, hits, a1) {
  const { ctx } = g;
  const [h0, h1, h2] = hits;
  const bo = boilOf(t);
  const sc = 0.62;
  const D0 = [930, 650];
  // --- Deku: a rag doll between the three strikes (pelvis anchor, screen space)
  const hitP = pose('hit'), fwdP = pose('stagger'), snapP = pose('hit', { head: -0.85, neck: -0.4 }), flyP = pose('knockdown');
  const dState = (tt) => {
    if (tt < h0) return { p: pose('block'), at: D0, expr: 'determined' };
    if (tt < h1) { const k = outCubic((tt - h0) / 0.09); return { p: lerpPose(pose('block'), hitP, k), at: add(D0, [-55 * k, 8 * k]), expr: 'hurt' }; }
    if (tt < h2) { const k = outCubic((tt - h1) / 0.09); return { p: lerpPose(hitP, fwdP, k), at: [D0[0] + lerp(-55, 35, k), D0[1] + lerp(8, -4, k)], expr: 'hurt' }; }
    const k = span(tt, h2, a1), kp = outCubic(span(tt, h2, h2 + 0.07));
    const p = k < 0.18 ? lerpPose(fwdP, snapP, kp) : lerpPose(snapP, flyP, smooth((k - 0.18) / 0.6));
    return { p, at: [D0[0] + lerp(35, -380, outCubic(k)), D0[1] + lerp(-4, -230, outCubic(k))], expr: 'shocked' };
  };
  const dOpt = (s) => ({ x: s.at[0], y: s.at[1], anchor: 'pelvis', scale: sc, facing: 1 });
  const dJ = (tt) => { const s = dState(tt); return joints('deku', s.p, dOpt(s)); };
  const J0 = dJ(h0), J1 = dJ(h1), J2 = dJ(h2);
  const C = [
    mixP(J0.neck, J0.pelvis, 0.3),                                         // chest, from the front
    add(mixP(J1.neck, J1.pelvis, 0.38), [-J1.headR * 0.7, 0]),             // the back
    add(J2.head, [J2.headR * 0.55, J2.headR * 1.05]),                      // under the chin
  ];
  // --- Naoya: three strike positions and the 24-fps hops between them
  const N1 = [C[0][0] + 330, 650], N2 = [C[1][0] - 320, 610], N3 = [C[2][0] + 255, 800];
  const strike = (target, at, facing) => reach(pose('palmStrike'), 'handR', target, { who: 'naoya', x: at[0], y: at[1], anchor: 'pelvis', scale: sc, facing, palm: true });
  const S1 = strike(C[0], N1, -1), S2 = strike(C[1], N2, 1), S3 = strike(C[2], N3, -1);
  const nO = (at, facing) => ({ x: at[0], y: at[1], anchor: 'pelvis', scale: sc, facing, ...NAOYA, t, boil: bo, wind: [-facing * 1.1, -0.25] });
  const hold = 0.07;
  const hopA = [[1820, 600], [1500, 560], N1], hop12 = [N1, [C[0][0] + 20, 210], N2], hop23 = [N2, [C[0][0] - 40, 1000], N3];

  // --- the abstract speed panel: the direction of travel turns with every strike
  const ang = t < h0 ? Math.PI : t < h1 ? -2.55 : t < h2 ? 0.55 : -2.35;
  FX.speedBackground(ctx, { t, angle: ang, colors: ['#081022', '#18345A', '#7CC6E2'], seed: 57 + (t < h0 ? 0 : t < h1 ? 1 : t < h2 ? 2 : 3), speed: 3600, lines: 1.3 });
  FX.filmStrip(ctx, { t, seed: 7, y: 240, speed: 4300, frames: 5, h: 150, angle: -0.2, alpha: 0.75, dir: -1 });
  FX.filmStrip(ctx, { t, seed: 9, y: 880, speed: 3900, frames: 6, h: 130, angle: 0.15, alpha: 0.7, dir: 1 });

  // lingering afterimages at the strike positions he has left
  const linger = (pp, at, facing, tLeft) => {
    const a = 0.6 * (1 - span(t, tLeft, tLeft + 0.45));
    if (t < tLeft || a <= 0.03) return;
    ghost(ctx, 'naoya', pp, nO(at, facing), a);
    filmFrame(ctx, at[0], at[1] - sc * 80, sc * 820, sc * 1100, a * 0.7);
  };
  linger(S1, N1, -1, h0 + hold);
  linger(S2, N2, 1, h1 + hold);

  // the hops: ghosts first, the current step last
  const hop = (path, tA, tB, poseOf, facingOf) => {
    let cur = null;
    for (const st of FX.afterimageSteps(t, tA, tB, 2, { fps: 24, ease: (v) => v, alpha: 0.55 })) {
      const at = bez(path[0], path[1], path[2], st.u);
      if (st.ghost) ghost(ctx, 'naoya', poseOf(st.u), nO(at, facingOf(st.u)), st.alpha);
      else cur = { p: poseOf(st.u), at, facing: facingOf(st.u) };
    }
    return cur;
  };
  const dash = pose('dash');
  let N = null;
  if (t < h0) N = hop(hopA, cutIn, h0 - 0.5 / FPS, (u) => (u < 0.6 ? dash : lerpPose(dash, S1, (u - 0.6) / 0.4)), () => -1);
  else if (t < h0 + hold) N = { p: S1, at: N1, facing: -1 };
  else if (t < h1) N = hop(hop12, h0 + hold, h1 - 0.5 / FPS, (u) => (u > 0.75 ? lerpPose(dash, S2, (u - 0.75) / 0.25) : dash), (u) => (u < 0.5 ? -1 : 1));
  else if (t < h1 + hold) N = { p: S2, at: N2, facing: 1 };
  else if (t < h2) N = hop(hop23, h1 + hold, h2 - 0.5 / FPS, (u) => (u > 0.75 ? lerpPose(dash, S3, (u - 0.75) / 0.25) : dash), (u) => (u < 0.5 ? 1 : -1));
  else {
    // the follow-through: the palm keeps rising as Deku leaves it
    const k = outCubic(span(t, h2, h2 + 0.25));
    const up = reach(pose('palmStrike'), 'handR', add(C[2], [-20 * k, -150 * k]), { who: 'naoya', x: N3[0], y: N3[1], anchor: 'pelvis', scale: sc, facing: -1, palm: true });
    N = { p: up, at: [N3[0] + 10 * k, N3[1] - 6 * k], facing: -1 };
  }

  // Deku
  const ds = dState(t);
  const DA = drawFighter(ctx, 'deku', ds.p, { ...dOpt(ds), ...DEKU_A, t, boil: bo, wind: [-0.8, -0.3], expression: ds.expr });
  cowl(ctx, DA, t, { seed: 9, level: 0.35, alpha: 0.75 });
  // Naoya (in front: his palm lands on Deku)
  if (N) drawFighter(ctx, 'naoya', N.p, { ...nO(N.at, N.facing), expression: 'smirk' });

  // the hits
  hits.forEach((h, i) => {
    palmBurst(ctx, t, h, C[i][0], C[i][1], 150, 30 + i);
    const f = fIn(t, h);
    if (f >= 0 && f < 3) {
      K.impactLines(ctx, C[i][0], C[i][1], { n: 44, seed: 40 + i * 3 + f, color: PAPER, inner: 150, w: SW, h: SH, boil: f, alpha: 0.8 * (1 - f / 3) });
      filmFrame(ctx, C[i][0], C[i][1], 900 - f * 60, 620 - f * 40, 0.9 - f * 0.25, PAPER);
    }
    FX.impactFlash(ctx, { t, t0: h, color: '#DDFBFF', dur: 0.1, alpha: 0.5 });
  });
  K.speedStreaks(ctx, { angle: ang, n: 18, color: '#FFFFFF', alpha: 0.25, seed: 8, t, speed: 3400, w: SW, h: SH, thick: 3 });

  // the uppercut: two frames of ink and paper
  impactBW(ctx, t, h2, { at: C[2], seed: 23, frames: 2, neg: [false, true], inner: 140 }, (ink) => {
    drawFighter(ctx, 'deku', ds.p, { ...dOpt(ds), ...DEKU_A, t, silhouette: ink });
    if (N) drawFighter(ctx, 'naoya', N.p, { ...nO(N.at, N.facing), silhouette: ink });
  });
  drawLines(g, t, P, S, { naoya: null }, { sayAt: { naoya: SAY_NAOYA } });
}

function s57Turn(g, t, P, S, a1, a2) {
  const { ctx } = g;
  const bo = boilOf(t);
  const u = t - a1;
  const sc = ST.sc, bx = ST.baku;
  const c0 = [820, 716, 1.6], c1 = [470, 718, 1.8], c2 = [430, 712, 1.95];
  const cv = u < 0.42 ? mixA(c0, c1, smooth((u - 0.1) / 0.32)) : mixA(c1, c2, smooth((u - 0.42) / Math.max(0.1, S.t1 - a1 - 0.42)));
  const V = city.view(ctx, 'street_side', { cam: shaken(camAt(...cv), sumJ(jolt(t, a1, 8, 0.1, 2), jolt(t, a2, 6, 0.1, 4))), t, seed: 3 });
  const gy = V.ground;

  ctx.save();
  V.apply(ctx);
  // Deku lands from the uppercut, staggers back and drops to a knee
  const dx = lerp(740, ST.dekuKneel, outCubic(span(t, a1, a1 + 0.3)));
  const dp = poseAt([[a1, pose('knockdown')], [a1 + 0.16, pose('stagger'), outCubic], [a1 + 0.6, pose('kneel', { head: 0.25 })]], t);
  dustBurst(ctx, t, a1 + 0.12, dx - 20, gy - 6, 60, { seed: 571, life: 0.9, alpha: 0.75 });
  const DA = drawFighter(ctx, 'deku', dp, { x: dx, y: gy, scale: sc, facing: 1, ...DEKU_A, t, boil: bo, wind: [-0.5, -0.1], expression: 'hurt', sweat: 0.5 });
  cowl(ctx, DA, t, { seed: 6, level: 0.3, alpha: 0.6 + 0.4 * Math.sin(t * 40) ** 2 });

  // Bakugo waits, smirking, palms sparking
  const bp = pose('stance', { lookX: t > a2 ? 0.2 * Math.sin((t - a2) * 9) : 0.5 });
  const BA = drawFighter(ctx, 'bakugo', bp, { x: bx, y: gy, scale: sc, facing: 1, ...BAKU, t, boil: bo, wind: [-0.4, -0.1], expression: 'smirk' });
  if (BA) { palmSparks(ctx, t, BA.handR[0], BA.handR[1], 22, { seed: 1 }); palmSparks(ctx, t, BA.handL[0], BA.handL[1], 18, { seed: 2, alpha: 0.7 }); }

  // Naoya: hops over Deku toward Bakugo, then blinks around him at 24 fps
  const dash = pose('dash');
  const hopP = [[945, gy], [700, gy - 380], [455, gy]];
  const loop = [[455, gy], [105, gy], [140, gy - 250], [320, gy - 340], [480, gy - 130], [ST.naoyaEnd, gy]];
  const along = (pts, s) => {
    const n = pts.length - 1, x = clamp(s) * n, i = Math.min(n - 1, Math.floor(x));
    return mixP(pts[i], pts[i + 1], x - i);
  };
  const dirAt = (pts, s) => { const a = along(pts, Math.max(0, s - 0.02)), b = along(pts, Math.min(1, s + 0.02)); return b[0] >= a[0] ? 1 : -1; };
  const nO = (at, facing) => ({ x: at[0], y: at[1], scale: sc, facing, ...NAOYA, t, boil: bo, wind: [-facing * 1.0, -0.2] });
  let NA = null;
  const draw1 = (p, at, facing, a, expr = 'smirk') => {
    if (a < 1) { ghost(ctx, 'naoya', p, nO(at, facing), a); filmFrame(ctx, at[0], at[1] - sc * 480, sc * 760, sc * 1060, a * 0.5); return null; }
    return drawFighter(ctx, 'naoya', p, { ...nO(at, facing), expression: expr });
  };
  const hopA = a1 + 0.1, hopB = a1 + 0.45;
  if (t < hopA) NA = draw1(pose('palmStrike', { lookX: -0.4 }), [945, gy], -1, 1);
  else if (t < a2) {
    for (const st of FX.afterimageSteps(t, hopA, hopB, 3, { fps: 24, ease: (v) => v, alpha: 0.55 })) {
      const at = bez(hopP[0], hopP[1], hopP[2], st.u);
      const p = st.u >= 1 ? pose('sleeves') : lerpPose(dash, pose('frameKick'), Math.sin(st.u * Math.PI) * 0.6);
      const r = draw1(p, at, -1, st.ghost ? st.alpha : 1);
      if (!st.ghost) NA = r;
    }
  } else {
    for (const st of FX.afterimageSteps(t, a2, a2 + 0.6, 4, { fps: 24, ease: (v) => v, alpha: 0.55 })) {
      const at = along(loop, st.u), air = at[1] < gy - 40;
      const facing = st.u > 0.96 ? -1 : dirAt(loop, st.u);
      const p = st.u >= 1 ? pose('dash', { lean: 0.35 }) : air ? pose('frameKick') : dash;
      const r = draw1(p, at, facing, st.ghost ? st.alpha : 1);
      if (!st.ghost) NA = r;
    }
  }
  ctx.restore();
  V.front(ctx);

  const fs = Math.max(bell(t, a1 + 0.28, 0.18, 0.3), t >= a2 ? bell(t, a2 + 0.3, 0.2, 0.4) : 0);
  if (fs > 0.01) FX.filmStrip(ctx, { t, seed: 11, y: 985, speed: 3600, frames: 6, h: 110, angle: 0.02, alpha: 0.55 * fs, dir: -1 });
  K.speedStreaks(ctx, { angle: Math.PI, n: 24, color: '#FFFFFF', alpha: 0.3 * bell(t, a1 + 0.25, 0.12, 0.25), seed: 12, t, speed: 3000, w: SW, h: SH, thick: 4 });
  if (fIn(t, a2) === 0) wash(ctx, FILM, 0.14);
  ash(ctx, t, 58, 0.8);
  drawLines(g, t, P, S, { naoya: headOf(V, NA) }, { sayAt: { naoya: SAY_NAOYA } });
}

// ============================================================================================ S58
// The trap. A tight two-shot side-on: Naoya steps in at 24 fps while Bakugo spreads his arms ("Touch me and you
// EXPLODE."). On the freeze his palm lands on Bakugo's chest and the cel frame snaps shut around him (Bakugo goes
// flat), but on explode_l the planted blast goes off point-blank: two frames of ink and paper, the cel cracks from the
// palm outward and shatters on the shatter cue, and Naoya is blown off to the right in a tumble. 0.22 s after the
// blast it punches in on Bakugo's grin (s58Grin), lit by the fireball still rolling off to the right.

function s58(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0;
  const frz = cue(P, 'freeze', 0) ?? T0 + 0.8, boom = cue(P, 'explode_l', 0) ?? T0 + 1.0, shat = cue(P, 'shatter', 0) ?? T0 + 1.067;
  const grinT = boom + 0.22;                                      // punch in on the payoff
  if (reached(t, grinT)) { s58Grin(g, t, P, S, boom, shat, grinT); return; }
  const bo = boilOf(t);
  const sc = ST.sc, bx = ST.baku;
  const lineT = (P.lines && P.lines[0] && P.lines[0][0]) ?? T0 + 0.2;
  let cv = mixA([440, 726, 2.05], [400, 716, 2.36], smooth(span(t, T0, frz)));
  if (t >= boom) cv = mixA([400, 716, 2.36], [500, 700, 1.9], outCubic(span(t, boom, boom + 0.35)));
  const V = city.view(ctx, 'street_side', { cam: shaken(camAt(...cv), sumJ(jolt(t, frz, 8, 0.08, 1), jolt(t, boom, 30, 0.18, 2))), t, seed: 3 });
  const gy = V.ground;
  const frozen = t >= frz && t < boom;

  ctx.save();
  V.apply(ctx);
  // Deku, still on one knee where S57 left him
  const DK = drawFighter(ctx, 'deku', pose('kneel', { head: 0.25 }), { x: ST.dekuKneel, y: gy, scale: sc, facing: 1, ...DEKU_A, t, boil: bo, wind: [-0.4, -0.1], expression: 'hurt', sweat: 0.5 });
  cowl(ctx, DK, t, { seed: 6, level: 0.3, alpha: 0.6 });
  // Bakugo: waiting, then arms spread low, chest open; flat inside the cel while frozen; recoils grinning after
  const tb = frozen ? frz : t;
  const invite = pose('trapGrin', { sL: -0.25, eL: 0.5 });
  let bp = poseAt([[T0, pose('stance')], [lineT, pose('stance')], [lineT + 0.3, invite]], tb);
  if (t >= boom) bp = lerpPose(invite, pose('trapGrin', { sL: -0.25, eL: 0.5, lean: -0.25, head: -0.1 }), bell(t, boom + 0.08, 0.08, 0.5));
  const bxNow = bx - 14 * outCubic(span(t, boom, boom + 0.2));
  const BA = drawFighter(ctx, 'bakugo', bp, {
    x: bxNow, y: gy, scale: sc, facing: 1, ...BAKU, t: frozen ? frz : t, boil: frozen ? boilOf(frz) : bo, wind: [-0.5, -0.15],
    expression: t >= lineT ? 'grin' : 'smirk', flat: frozen, glowEyes: frozen ? 0.8 : t >= boom ? 0.5 : 0.2,
  });
  const chest = BA ? BA.chest : [bx + 20, gy - 200];
  if (BA && !frozen && t < boom) { palmSparks(ctx, t, BA.handR[0], BA.handR[1], 22, { seed: 3 }); palmSparks(ctx, t, BA.handL[0], BA.handL[1], 18, { seed: 4, alpha: 0.7 }); }

  // Naoya: steps in and lays his palm on Bakugo's chest; then is blown away
  const touchAt = [chest[0] + 140, gy];
  const nO = (at, facing) => ({ x: at[0], y: at[1], scale: sc, facing, ...NAOYA, t, boil: bo, wind: [1.0, -0.2] });
  const touch = (at) => reach(pose('palmTouch'), 'handR', chest, { who: 'naoya', x: at[0], y: at[1], scale: sc, facing: -1, palm: true });
  let NA = null;
  if (t < boom) {
    const tA = T0 + 0.3, tB = frz - 1 / FPS;
    for (const st of FX.afterimageSteps(t, tA, tB, 3, { fps: 24, ease: (v) => 1 - (1 - v) ** 2, alpha: 0.55 })) {
      const at = [lerp(ST.naoyaEnd, touchAt[0], st.u), gy];
      const p = st.u < 0.55 ? pose('dash', { lean: 0.3 }) : lerpPose(pose('dash', { lean: 0.3 }), touch(at), (st.u - 0.55) / 0.45);
      if (st.ghost) ghost(ctx, 'naoya', p, nO(at, -1), st.alpha * 0.8);
      else NA = drawFighter(ctx, 'naoya', p, { ...nO(at, -1), expression: t >= frz + 0.1 ? 'shocked' : 'smirk' });
    }
  } else {
    // blown off to the right, tumbling and smoking
    const k = span(t, boom, boom + 0.55);
    const at = [touchAt[0] + 720 * outCubic(k), gy - 40 - 300 * Math.sin(Math.min(1, k * 1.2) * Math.PI * 0.55)];
    const p = pose('knockdown', { rot: -1.25 - 4.2 * outCubic(k) });
    NA = drawFighter(ctx, 'naoya', p, { x: at[0], y: at[1], anchor: 'pelvis', scale: sc, facing: -1, ...NAOYA, dirt: 0.65, t, boil: bo, wind: [-1.2, 0.2], expression: 'hurt' });
    for (let i = 0; i < 5; i++) {
      const tk = boom + 0.05 + i * 0.07;
      if (t < tk) break;
      const kk = span(tk, boom, boom + 0.55);
      FX.gasPuff(ctx, touchAt[0] + 720 * outCubic(kk), gy - 120 - 300 * Math.sin(Math.min(1, kk * 1.2) * Math.PI * 0.55), { t, t0: tk, dir: Math.PI, seed: 580 + i, size: 0.55, n: 6 });
    }
  }

  // the cel: snaps on at the touch, cracks from the palm on the blast, shatters on the shatter cue
  const box = { x: bx - 150, y: gy - 335, w: 300, h: 350 };
  const palm = [chest[0] + 6, chest[1]];
  FX.celFrame(ctx, box, { t, t0: frz, shatterT: shat, seed: 58, hit: palm });
  if (t >= boom && t < shat) crackStar(ctx, palm[0], palm[1], 260, outCubic(span(t, boom, shat + 0.02)), { seed: 581, n: 11, color: PAPER, width: 4 });
  if (t >= boom && t < shat) crackStar(ctx, palm[0], palm[1], 240, outCubic(span(t, boom, shat + 0.02)), { seed: 581, n: 11, color: INK, width: 1.6 });

  // the trap goes off: the big blast at the palm, smaller ones from his hands
  FX.explosion(ctx, palm[0] + 100, palm[1] - 16, 96, { t, t0: boom, seed: 58, size: 'big', ground: gy });
  if (BA) {
    FX.explosion(ctx, BA.handR[0], BA.handR[1], 46, { t, t0: boom + 1 / FPS, seed: 59, size: 'blast' });
    FX.explosion(ctx, BA.handL[0], BA.handL[1], 38, { t, t0: boom + 2 / FPS, seed: 60, size: 'blast' });
  }
  dustBurst(ctx, t, boom + 0.04, bx + 170, gy - 6, 95, { seed: 582, grow: 0.25, life: 1.0, alpha: 0.6 });
  groundRing(ctx, t, boom, palm[0] + 40, gy, 40, 520, { dur: 0.32, width: 18 });
  ctx.restore();
  V.front(ctx);

  if (fIn(t, frz) === 0) wash(ctx, FILM, 0.22);
  FX.impactFlash(ctx, { t, t0: boom + 2 / FPS, color: '#FFF1D8', dur: 0.16, alpha: 0.75 });
  const pS = V.toScreen(palm[0], palm[1]);
  if (t >= boom + 2 / FPS) K.concentrationLines(ctx, { cx: pS[0], cy: pS[1], n: 110, inner: 300, outer: 2400, color: PAPER, alpha: 0.5 * (1 - span(t, boom + 2 / FPS, boom + 0.35)), seed: 58, boil: bo });
  ash(ctx, t, 59, 0.8);
  // two frames of ink and paper on the blast
  impactBW(ctx, t, boom, { at: pS, seed: 29, frames: 2, neg: [false, true], inner: 170 }, (ink) => {
    V.apply(ctx);
    drawFighter(ctx, 'bakugo', bp, { x: bxNow, y: gy, scale: sc, facing: 1, ...BAKU, t, silhouette: ink });
    drawFighter(ctx, 'naoya', touch(touchAt), { ...nO(touchAt, -1), silhouette: ink });
    ctx.fillStyle = ink;
    ctx.beginPath();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU, r = i % 2 ? 60 : 130 + 60 * H(58, i, 1);
      i ? ctx.lineTo(palm[0] + Math.cos(a) * r, palm[1] + Math.sin(a) * r) : ctx.moveTo(palm[0] + Math.cos(a) * r, palm[1] + Math.sin(a) * r);
    }
    ctx.closePath(); ctx.fill();
  });
  drawLines(g, t, P, S, { bakugo: headOf(V, BA) }, { sayAt: { bakugo: [560, 160] } });
}

/**
 * S58's payoff, the last 12 frames: a punch-in on Bakugo's grin. His blast still rolls off to the right where Naoya
 * went, lighting his face from that side; cel shards drift down at the edges; the balloon stays up.
 */
function s58Grin(g, t, P, S, boom, shat, grinT) {
  const { ctx } = g;
  const bo = boilOf(t);
  const k = span(t, grinT, S.t1);
  city.view(ctx, 'street_side', { cam: shaken(camAt(318 - 24 * k, 610, 3.0 + 0.2 * k), jolt(t, grinT, 10, 0.1, 5)), t, seed: 3 });
  FX.explosion(ctx, 1690, 600, 330, { t, t0: boom, seed: 58, size: 'big' });
  glow(ctx, 1560, 620, 780, '#FF8A2A', 0.45 * (1 - 0.4 * k));
  const cx = 1140 - 22 * k, cy = 650, r = 280 + 16 * k;
  const F = drawFace(ctx, 'bakugo', cx, cy, r, {
    expression: 'grin', turn: 0.3, look: [0.6, 0.02], tilt: -0.05, t, boil: bo, glowEyes: 0.55, sweat: 0.6, dirt: 0.45,
    light: [1, -0.15], wind: [-0.6, -0.2],
  });
  glass(ctx, { t, t0: shat, x: 230, y: -60, n: 9, seed: 588, speed: 280, angle: 1.35, spread: 1.4, size: 22, gravity: 900, life: 1.8 });
  glass(ctx, { t, t0: shat, x: 1780, y: -80, n: 7, seed: 589, speed: 240, angle: 1.95, spread: 1.2, size: 20, gravity: 900, life: 1.8 });
  K.concentrationLines(ctx, { cx, cy: cy - 40, n: 100, inner: r * 1.7, outer: 2400, color: PAPER, alpha: 0.3, seed: 581, boil: bo });
  ash(ctx, t, 59, 0.9);
  drawLines(g, t, P, S, { bakugo: [cx - r * 0.35, F.top] }, { sayAt: { bakugo: [470, 160] } });
}

// ============================================================================================ S59
// Levi's SPIN on the boulevard. The zip fires his hook into the right-hand facade and he swings down out of the sun's
// side; on the spin cue he becomes a cyclone of blade arcs that drills down onto the street, grinds the asphalt in a
// spray of sparks and chips, and closes on Deku, who has leapt back once. On the thud its edge catches him (two
// frames of ink and paper): the cape is shredded, scraps fly, and he is thrown across the street; on the crash he
// smashes into the left-hand facade, the camera whip-panning after him. The cyclone swings back up for another pass.

/** Where Deku hits the left-hand facade (street metres; S59-S60). */
const WALL59 = { X: -12.85, Y: 1.35, Z: 8.6 };

/** Levi's cyclone centre in street metres over S59 ([t, X, Y, Z]). */
function cyclone59(T) {
  const { zipT, spinT, hitT, crashT, T1 } = T;
  return [[zipT, 7.4, 6.4, 12.0], [spinT, 2.8, 3.0, 9.2], [spinT + 0.6, 0.9, 1.5, 7.9], [hitT - 0.35, -0.2, 1.15, 7.5],
    [hitT, -1.35, 1.15, 7.5], [crashT, -2.1, 1.5, 7.8], [T1, 1.0, 3.6, 9.6]];
}

function s59(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0, T1 = S.t1;
  const zipT = cue(P, 'zip', 0) ?? T0, spinT = cue(P, 'spin', 0) ?? T0 + 0.4, hitT = cue(P, 'thud', 0) ?? T0 + 2.0, crashT = cue(P, 'crash', 0) ?? T0 + 2.4;
  const bo = boilOf(t);
  const R = 1.35, Hc = 2.3;                                     // cyclone radius and height (m)
  const cyc = keyed(cyclone59({ zipT, spinT, hitT, crashT, T1 }), t);
  // Deku in street metres
  const D0 = { X: -2.0, Z: 7.4 }, D1 = { X: -2.75, Z: 7.5 }, WALL = WALL59;
  let dX, dY, dZ, dp, dExpr = 'determined', dRot = 0;
  const dodgeA = spinT + 0.65, dodgeB = dodgeA + 0.3;
  if (t < hitT) {
    const k = outCubic(span(t, dodgeA, dodgeB));
    dX = lerp(D0.X, D1.X, k); dZ = lerp(D0.Z, D1.Z, k); dY = 0.35 * Math.sin(Math.PI * k);
    dp = poseAt([[T0, pose('stance', { lookY: -0.5 })], [spinT, pose('block', { lookY: -0.4 })], [dodgeA + 0.05, pose('dodge')], [dodgeB, pose('block')]], t);
  } else if (t < crashT) {
    const k = span(t, hitT, crashT), e = 1 - (1 - k) ** 1.5;
    dX = lerp(D1.X, WALL.X, e); dZ = lerp(D1.Z, WALL.Z, e); dY = lerp(0.9, WALL.Y, k) + 1.0 * Math.sin(Math.PI * k);   // pelvis height
    dp = pose('knockdown'); dRot = -5.2 * e; dExpr = 'hurt';
  } else {
    const k = smooth(span(t, crashT + 0.1, crashT + 0.55));
    dX = WALL.X + 0.2 * k; dZ = WALL.Z; dY = 0.5 * (1 - k);                                                  // feet height
    dp = lerpPose(pose('hit', { rot: -0.2 }), pose('kneel', { head: 0.3, lookY: 0.3 }), k); dExpr = 'hurt';
  }
  const dPos = w3(dX, dY, dZ), dSc = s3(dZ);
  // camera: frame the drop, push in on the grind, whip-pan after Deku, settle on the wall
  const cyP = w3(cyc[0], cyc[1], cyc[2]);
  let cv;
  const camHit = [770, 715, 1.85], wx = w3(WALL.X, 0, WALL.Z)[0];
  if (t < hitT) cv = keyed([[T0, 1010, 520, 1.35], [spinT, 960, 610, 1.5], [spinT + 0.8, 850, 690, 1.7], [hitT, ...camHit]], t);
  else if (t < crashT) cv = mixA(camHit, [dPos[0] + 300, 690, 1.7], outCubic(span(t, hitT + 0.02, hitT + 0.26)));
  else cv = mixA([wx + 300, 690, 1.7], [wx + 400, 690, 1.8], smooth(span(t, crashT, T1)));
  const cam = shaken(camAt(...cv), sumJ(jolt(t, zipT, 6, 0.1, 1), jolt(t, hitT, 16, 0.12, 2), jolt(t, crashT, 26, 0.16, 3)));
  const V = city.view(ctx, 'wide_boulevard', { cam, t, seed: 1 });
  const cR = (1000 * R) / cyc[2], cH = (1000 * Hc) / cyc[2], lSc = s3(cyc[2]);
  const spinning = t >= spinT;
  const hook = V.project(13.5, 15, 26);

  ctx.save();
  V.apply(ctx);
  // the gouge the cyclone ploughs into the asphalt once it touches down
  const touchT = spinT + 0.45;
  if (t > touchT) {
    ctx.save();
    ctx.strokeStyle = 'rgba(18,10,26,0.75)'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (let j = 0; j < 3; j++) {
      ctx.lineWidth = Math.max(1.5, (4 - j) * 2.2 * (1000 / 9.5) / 180);
      ctx.beginPath();
      for (let i = 0; i <= 16; i++) {
        const tt = lerp(touchT, Math.min(t, crashT + 0.2), i / 16), c = keyed(cyclone59({ zipT, spinT, hitT, crashT, T1 }), tt);
        const p = w3(c[0] + (j - 1) * 0.35 + (H(59, i, j) - 0.5) * 0.12, 0, c[2]);
        i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
  // the facade crater (from the crash on)
  if (t >= crashT) facadeCrater(ctx, t, crashT, WALL, 1.0, 591);
  // the cyclone's far half, Levi, the near half
  if (spinning) FX.spinCyclone(ctx, cyP[0], cyP[1], cR, cH, { t, t0: spinT, seed: 7, part: 'back', speed: 2.8 });
  const lp = spinning ? pose('spin', { rot: 1.45 + TAU * 2.8 * (t - spinT) }) : lerpPose(pose('odmLaunch'), pose('odmSwing'), smooth(span(t, zipT, zipT + 0.2)));
  const LA = drawFighter(ctx, 'levi', lp, { x: cyP[0], y: cyP[1], anchor: 'pelvis', scale: lSc, facing: -1, dirt: 0.25, t, boil: bo, wind: [0.9, -0.4] });
  if (LA && LA.wireR) FX.odmWire(ctx, LA.wireR[0], LA.wireR[1], hook[0], hook[1], { t, t0: zipT, width: 2.4, seed: 59, slack: spinning ? 0.25 : 0 });
  if (!spinning) gasTrail(ctx, t, zipT + 0.05, spinT, (tt) => { const c = keyed(cyclone59({ zipT, spinT, hitT, crashT, T1 }), tt); return add(w3(c[0], c[1], c[2]), [40 * s3(c[2]) / 0.2, -10]); }, { seed: 59, size: 0.45 });

  // Deku (behind the near half of the cyclone while it is on him)
  const dOpt = { x: dPos[0], y: dPos[1], scale: dSc, facing: 1, t, boil: bo, wind: [-0.7, -0.3], expression: dExpr };
  const costume = t >= hitT ? DEKU_B : DEKU_A;
  const dPose = dRot ? { ...dp, rot: (dp.rot || 0) + dRot } : dp;
  const dirt = t < hitT ? DEKU_A.dirt : lerp(DEKU_A.dirt, DEKU_B.dirt, outCubic(span(t, hitT, hitT + 0.2)));
  const DA = drawFighter(ctx, 'deku', dPose, { ...dOpt, ...costume, dirt, anchor: t >= hitT && t < crashT ? 'pelvis' : 'feet', sweat: 0.4 });
  cowl(ctx, DA, t, { seed: 7, level: t < hitT ? 0.45 : 0.25, alpha: t < hitT ? 1 : 0.6 });
  if (spinning) FX.spinCyclone(ctx, cyP[0], cyP[1], cR, cH, { t, t0: spinT, seed: 7, part: 'front', speed: 2.8 });

  // the grind: sparks and chips from the base while it rides the asphalt
  if (t > touchT && t < crashT + 0.3) {
    const base = w3(cyc[0] - 0.4, 0, cyc[2]);
    for (let i = 0; i < 6; i++) {
      const tk = touchT + i * 0.22;
      if (tk > t) break;
      FX.metalSparks(ctx, base[0], base[1] - 4, { t, t0: Math.floor((t - tk) / 0.3) * 0.3 + tk, dir: -Math.PI / 2 - 0.9 + 0.3 * H(59, i, 1), n: 12, seed: 592 + i, spread: 1.4, speed: 700, size: 0.8 });
    }
    K.debris(ctx, { seed: 593 + Math.floor((t - touchT) / 0.25), t, t0: touchT + Math.floor((t - touchT) / 0.25) * 0.25, x: base[0], y: base[1] - 4, n: 6, speed: 520, spread: 1.2, angle: -Math.PI / 2 - 0.6, gravity: 2000, size: 7, colors: ROCK });
  }
  // the hit: blade arcs across him, sparks off the gauntlets, the cape torn away
  if (t >= hitT - 0.02) {
    const c = w3(D1.X + 0.1, 1.15, D1.Z), hs = s3(D1.Z) / 0.2;      // where the edge caught him (it stays there)
    FX.slashArc(ctx, c[0] + 60 * hs, c[1] - 10 * hs, 140 * hs, -2.6, -0.4, { t, t0: hitT - 0.03, width: 26, life: 0.3 });
    FX.slashArc(ctx, c[0] + 50 * hs, c[1] + 30 * hs, 120 * hs, 2.5, 0.6, { t, t0: hitT, width: 22, life: 0.3 });
    FX.metalSparks(ctx, c[0] + 20 * hs, c[1], { t, t0: hitT, dir: Math.PI + 0.3, n: 22, seed: 594, speed: 900, size: 0.9 });
  }
  if (t >= hitT) {
    const hp = w3(D1.X, 1.1, D1.Z), hs = s3(D1.Z) / 0.2;
    scraps(ctx, { t, t0: hitT, x: hp[0], y: hp[1], n: 14, seed: 595, speed: 560, angle: Math.PI + 0.25, spread: 1.7, size: 15 * hs, life: 1.2, fall: 360 });
    scraps(ctx, { t, t0: hitT + 1 / FPS, x: hp[0] + 10 * hs, y: hp[1] + 30 * hs, n: 10, seed: 599, speed: 420, angle: -2.2, spread: 2.2, size: 10 * hs, colors: ['#2F5A3A', '#1E3B27', '#141A17'], life: 1.3, fall: 300 });
    dustBurst(ctx, t, hitT, hp[0] + 20 * hs, hp[1] + 10 * hs, 55 * hs, { seed: 590, grow: 0.18, life: 0.6, alpha: 0.6, flat: 0.2 });
    // torn bits shed from him as he tumbles across the street (spawned where he was, so they stay put)
    for (let i = 0; i < 3; i++) {
      const tk = hitT + 0.08 + i * 0.09;
      if (t < tk || tk >= crashT) continue;
      const k = span(tk, hitT, crashT), e = 1 - (1 - k) ** 1.5;
      const sp = w3(lerp(D1.X, WALL.X, e), lerp(0.9, WALL.Y, k) + 1.0 * Math.sin(Math.PI * k), lerp(D1.Z, WALL.Z, e));
      scraps(ctx, { t, t0: tk, x: sp[0], y: sp[1], n: 4, seed: 580 + i, speed: 150, angle: 0.4, spread: 2.4, size: 9 * hs, life: 1.0, fall: 220 });
    }
  }
  // the crash: dust, rubble and glass off the facade
  if (t >= crashT) {
    const wp = w3(WALL.X + 0.3, WALL.Y, WALL.Z), ws = s3(WALL.Z) / 0.2;
    dustBurst(ctx, t, crashT, wp[0] + 90 * ws, wp[1] + 40 * ws, 85 * ws, { seed: 596, grow: 0.3, life: 1.0, alpha: 0.7, flat: 0.3 });
    K.debris(ctx, { seed: 597, t, t0: crashT, x: wp[0] + 10, y: wp[1], n: 14, speed: 820, spread: 1.6, angle: -0.5, gravity: 2600, size: 11 * ws, colors: ROCK, ground: w3(WALL.X, 0, WALL.Z)[1] });
    glass(ctx, { t, t0: crashT + 0.02, x: wp[0], y: wp[1] - 70 * ws, n: 14, seed: 598, speed: 520, angle: -0.6, spread: 1.4, size: 9 * ws, gravity: 1800, life: 1.4 });
  }
  ctx.restore();
  V.front(ctx);

  K.speedStreaks(ctx, { angle: Math.PI, n: 28, color: '#FFFFFF', alpha: 0.4 * bell(t, hitT + 0.22, 0.1, 0.25), seed: 13, t, speed: 3200, w: SW, h: SH, thick: 5 });
  FX.impactFlash(ctx, { t, t0: crashT, color: '#FFE6C8', dur: 0.12, alpha: 0.5 });
  ash(ctx, t, 60, 0.85);
  // the hit: two frames of ink and paper
  if (DA) {
    const hS = V.toScreen(DA.chest[0], DA.chest[1]);
    impactBW(ctx, t, hitT, { at: hS, seed: 31, frames: 2, neg: [false, true], inner: 130 }, (ink) => {
      V.apply(ctx);
      drawFighter(ctx, 'deku', dPose, { ...dOpt, ...DEKU_B, anchor: 'pelvis', silhouette: ink });
      drawFighter(ctx, 'levi', lp, { x: cyP[0], y: cyP[1], anchor: 'pelvis', scale: lSc, facing: -1, t, silhouette: ink });
      ctx.strokeStyle = ink; ctx.lineWidth = 10 * cR / 150;
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(cyP[0], cyP[1] - cH * 0.4 + i * cH * 0.27, cR, cR * 0.26, 0, 0, TAU); ctx.stroke(); }
    });
  }
  drawLines(g, t, P, S, {});
}

/** The crater Deku leaves in the left-hand facade (X = -13.5): a dark broken hole with a lit rim and cracks. */
function facadeCrater(ctx, t, t0, W, rM, seed) {
  const X = -13.5, k = outCubic(span(t, t0, t0 + 0.06));
  const P = (dy, dz) => w3(X, W.Y + dy, W.Z + dz);
  const n = 14;
  const ring = (s) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU, r = rM * s * k * (0.8 + 0.35 * H(seed, i, 1));
    return P(Math.sin(a) * r * 0.85, Math.cos(a) * r);
  });
  const path = (pts) => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); };
  ctx.save();
  ctx.lineJoin = 'round';
  path(ring(1.25)); ctx.fillStyle = '#6A4E66'; ctx.fill();               // the smashed plaster around it
  path(ring(0.85)); ctx.fillStyle = '#140C1C'; ctx.fill();               // the hole
  ctx.lineWidth = Math.max(1.5, 4 * s3(W.Z) / 0.2); ctx.strokeStyle = INK; ctx.stroke();
  // cracks running out across the wall
  ctx.strokeStyle = INK; ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1.2, 3 * s3(W.Z) / 0.2);
  ctx.beginPath();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + H(seed, i, 2) * 0.5, L = rM * (1.4 + 1.6 * H(seed, i, 3)) * k;
    let p = P(Math.sin(a) * rM * 0.9, Math.cos(a) * rM);
    ctx.moveTo(p[0], p[1]);
    for (let j = 1; j <= 3; j++) {
      const r = rM + (L * j) / 3, jit = (H(seed, i, 10 + j) - 0.5) * 0.5;
      p = P(Math.sin(a + jit) * r * 0.85, Math.cos(a + jit) * r);
      ctx.lineTo(p[0], p[1]);
    }
  }
  ctx.stroke();
  ctx.restore();
}

// ============================================================================================ S60
// The second pass. Low on the left-hand sidewalk: Deku crouches in the rubble under his crater as the cyclone
// sweeps back along the wall at him. On the float cue he rises straight up (FLOAT!), soft air ripples under his
// boots; the cyclone passes under his soles by a hair, clips a few threads off the cape and gouges the facade where
// he was. The camera tilts up after him; the cyclone starts to climb the wall.

function s60(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0, T1 = S.t1;
  const flT = cue(P, 'float', 0) ?? T0 + 0.2;
  const bo = boilOf(t);
  const WALL = WALL59;
  const passT = flT + 0.32;
  // back along the wall at him, under his boots, off the wall and swinging out again, always below him
  const cyc = keyed([[T0, -4.6, 1.25, 8.2], [passT, -11.6, 1.35, 8.6], [passT + 0.22, -12.0, 1.4, 8.6], [T1, -8.6, 1.9, 8.3]], t);
  const R = 1.35, Hc = 2.3;
  // Deku: crouched at the wall, then rising
  const up = outCubic(span(t, flT, flT + 0.5));
  const dY = 2.7 * up + 0.12 * Math.sin((t - flT) * 5) * up;
  const dX = WALL.X + 0.45, dZ = WALL.Z;
  const dPos = w3(dX, dY, dZ), dSc = s3(dZ);
  const gyD = w3(dX, 0, dZ)[1];
  const cv = [lerp(dPos[0] + 330, dPos[0] + 360, span(t, T0, T1)), lerp(650, 480, outCubic(span(t, flT, flT + 0.55))) - 25 * span(t, flT + 0.55, T1), lerp(1.95, 1.8, span(t, T0, T1))];
  const V = city.view(ctx, 'wide_boulevard', { cam: shaken(camAt(...cv), sumJ(jolt(t, flT, 6, 0.12, 1), jolt(t, passT, 14, 0.14, 2))), t, seed: 1 });
  const cyP = w3(cyc[0], cyc[1], cyc[2]), cR = (1000 * R) / cyc[2], cH = (1000 * Hc) / cyc[2], lSc = s3(cyc[2]);

  ctx.save();
  V.apply(ctx);
  facadeCrater(ctx, t, T0 - 1, WALL, 1.0, 591);
  // the gouge where the cyclone hits the wall under him
  if (t >= passT) {
    const gw = { X: -13.5, Y: 1.0, Z: WALL.Z + 0.1 };
    const gp = w3(gw.X, gw.Y, gw.Z);
    crackStar(ctx, gp[0], gp[1], 120 * dSc / 0.18, outCubic(span(t, passT, passT + 0.08)), { seed: 601, n: 9, width: Math.max(1.5, 3 * dSc / 0.18), squash: 1.4 });
  }
  // rubble heap under the crater
  ctx.save();
  ctx.fillStyle = '#3C3048'; ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1.5, 3 * dSc / 0.18); ctx.lineJoin = 'round';
  ctx.beginPath();
  const rb = [[-13.45, 0, 7.5], [-13.0, 0.35, 7.9], [-12.6, 0.2, 8.3], [-12.5, 0.4, 8.8], [-12.9, 0.25, 9.4], [-13.45, 0, 9.8]];
  rb.forEach((q, i) => { const p = w3(q[0], q[1], q[2]); i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); });
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();

  FX.spinCyclone(ctx, cyP[0], cyP[1], cR, cH, { t, seed: 7, part: 'back', speed: 2.8 });
  const LA = drawFighter(ctx, 'levi', pose('spin', { rot: 1.45 + TAU * 2.8 * (t - T0) }), { x: cyP[0], y: cyP[1], anchor: 'pelvis', scale: lSc, facing: -1, dirt: 0.25, t, boil: bo, wind: [0.9, -0.4] });
  if (LA && LA.wireR) { const hk = V.project(13.5, 15, 26); FX.odmWire(ctx, LA.wireR[0], LA.wireR[1], hk[0], hk[1], { t, t0: T0 - 2, width: 2.2, seed: 60, slack: 0.2 }); }
  // the float ripple and Deku
  if (t >= flT) FX.floatRipple(ctx, dPos[0], dPos[1] + 6, { t, r: 70 * dSc / 0.18, alpha: clamp((t - flT) / 0.15) });
  const dp = poseAt([[T0, pose('crouch', { lookX: 0.6, lookY: -0.1 })], [flT, pose('crouch', { lookX: 0.6 })], [flT + 0.18, pose('float', { lookY: 0.5, head: 0.3 }), outCubic]], t);
  const DA = drawFighter(ctx, 'deku', dp, { x: dPos[0], y: t < flT ? gyD : dPos[1], scale: dSc, facing: 1, ...DEKU_B, t, boil: bo, wind: [0.1, 0.9 * up], expression: 'determined', glowEyes: 0.5 * up });
  cowl(ctx, DA, t, { seed: 8, level: 0.55 });
  FX.spinCyclone(ctx, cyP[0], cyP[1], cR, cH, { t, seed: 7, part: 'front', speed: 2.8 });
  // the near miss: threads clipped off the cape, sparks off the boot soles, chips off the wall
  if (DA) {
    scraps(ctx, { t, t0: passT, x: DA.bottom ? DA.footR[0] - 10 : dPos[0], y: (DA.bottom ?? dPos[1]) - 20, n: 7, seed: 602, speed: 160, angle: Math.PI / 2 + 0.6, spread: 2.4, size: 8 * dSc / 0.18, life: 1.2, fall: 140 });
    FX.metalSparks(ctx, DA.footR[0], DA.bottom ?? DA.footR[1], { t, t0: passT - 0.02, dir: Math.PI + 0.4, n: 14, seed: 603, speed: 650, size: 0.7 });
  }
  const wp = w3(-13.4, 1.0, WALL.Z);
  K.debris(ctx, { seed: 604, t, t0: passT, x: wp[0], y: wp[1], n: 12, speed: 700, spread: 1.6, angle: -0.6, gravity: 2400, size: 9, colors: ROCK, ground: gyD });
  dustBurst(ctx, t, passT, wp[0] + 20, wp[1] + 30, 100, { seed: 605, grow: 0.3, life: 1.0, alpha: 0.75, flat: 0.3 });
  ctx.restore();
  V.front(ctx);

  K.speedStreaks(ctx, { angle: -Math.PI / 2, n: 20, color: '#EAFBFF', alpha: 0.32 * bell(t, flT + 0.15, 0.1, 0.4), seed: 14, t, speed: 2200, w: SW, h: SH, thick: 4 });
  ash(ctx, t, 61, 0.85);
  drawLines(g, t, P, S, { deku: headOf(V, DA) }, { attackAt: { deku: [1270, 235] } });
}

// ============================================================================================ S61
// Mid-air between the towers. The cyclone climbs at the hovering Deku; on the whip cue Blackwhip lashes out of both
// forearms and coils around both blades: the spin stops dead in a burst of sparks and gas, Levi hanging off his
// handles as Deku hauls him in. Levi lets the handles go, flips over the tendrils and on the thud kicks Deku square
// in the face (two frames of ink and paper). Deku snaps back and drops; the blades tumble free.

function s61(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0, T1 = S.t1;
  const whipT = cue(P, 'whip', 0) ?? T0 + 0.2, kickT = cue(P, 'thud', 0) ?? T0 + 1.0;
  const relT = kickT - 0.36;
  const bo = boilOf(t);
  const sc = 0.3;
  // Deku hovers, casts both arms, then is kicked back and drops
  const D0 = [720, 470];
  const kb = span(t, kickT, T1);
  const dAt = t < kickT ? [D0[0] - 12 * smooth(span(t, whipT, relT)), D0[1] + 6 * Math.sin(t * 4)] : [D0[0] - 12 - 260 * outCubic(kb), D0[1] + 230 * kb * kb + 60 * outCubic(kb)];
  const cast = pose('blackwhipCast', { sL: 1.45, eL: 0.1, wL: -0.1, handL: 'palm' });
  const dp = t < kickT ? poseAt([[T0, pose('float', { lookX: 0.5, lookY: 0.5 })], [whipT - 0.2, pose('float', { lookX: 0.5, lookY: 0.5 })], [whipT - 0.05, cast, outCubic],
    [relT, { ...cast, lean: -0.2 }], [kickT, cast]], t)
    : lerpPose(pose('hit', { head: -0.8, neck: -0.4 }), pose('fall'), smooth(kb * 1.4));
  const dRot = t < kickT ? 0 : -1.6 * outCubic(kb);
  // Levi: the cyclone climbing, the dead stop, hanging off the handles, the flip and the kick
  const L0 = [1170, 860], Lc = [985, 575];                  // spin start, where the whip catches him
  const pull = smooth(span(t, whipT + 0.05, relT));
  const rotC = 1.45;                                        // the body angle at the catch
  let lAt, lp, spinning = t < whipT;
  if (t < whipT) {
    const k = span(t, T0 - 0.3, whipT);
    lAt = mixP(L0, Lc, outCubic(k));
    lp = pose('spin', { rot: rotC - TAU * 2.8 * (whipT - t) });
  } else if (t < relT) {
    lAt = mixP(Lc, [945, 555], pull);
    lp = pose('spin', { rot: rotC + 0.25 * Math.exp(-(t - whipT) / 0.12) * Math.sin((t - whipT) * 40) });
  } else {
    const k = span(t, relT, kickT);
    lAt = bez([945, 555], [960, 380], [915, 420], outCubic(k));
    lp = null;                                              // set below by IK once Deku's head is known
  }
  const cv = keyed([[T0, 930, 600, 1.45], [whipT, 880, 560, 1.6], [relT, 850, 520, 1.75], [kickT, 830, 500, 1.85], [T1, 780, 540, 1.7]], t);
  const V = city.view(ctx, 'sky_between', { cam: shaken(camAt(...cv), sumJ(jolt(t, whipT, 10, 0.1, 1), jolt(t, kickT, 26, 0.14, 2))), t, seed: 2 });

  ctx.save();
  V.apply(ctx);
  const cR = 175, cH = 270;
  const cycA = spinning ? 1 : 1 - span(t, whipT, whipT + 0.12);
  if (cycA > 0.01) FX.spinCyclone(ctx, lAt[0], lAt[1], cR, cH, { t, seed: 9, part: 'back', speed: 2.8, alpha: cycA });
  // Deku
  const dOpt = { x: dAt[0], y: dAt[1], anchor: 'pelvis', scale: sc, facing: 1, ...DEKU_B, t, boil: bo, wind: [0.2, 0.7] };
  const DA = drawFighter(ctx, 'deku', dRot ? { ...dp, rot: (dp.rot || 0) + dRot } : dp, { ...dOpt, expression: t < kickT ? 'shout' : 'hurt', glowEyes: t < kickT ? 0.6 : 0 });
  cowl(ctx, DA, t, { seed: 10, level: t < kickT ? 0.6 : 0.3 });
  // Levi
  const lOpt = { x: lAt[0], y: lAt[1], anchor: 'pelvis', scale: sc, facing: -1, dirt: 0.3, t, boil: bo, wind: [0.6, -0.5] };
  const face = DA ? add(DA.head, [DA.headR * 0.4, DA.headR * 0.15]) : [dAt[0] + 20, dAt[1] - 200];
  // where his face was when the kick landed (the impact stays there)
  const dK = [D0[0] - 12, D0[1] + 6 * Math.sin(kickT * 4)];
  const JK = joints('deku', cast, { x: dK[0], y: dK[1], anchor: 'pelvis', scale: sc, facing: 1 });
  const faceK = add(JK.head, [JK.headR * 0.4, JK.headR * 0.15]);
  // after the kick he falls away: the pelvis drops, the leg folds back into a fall
  const lDrop = t >= kickT ? [40 * kb, 340 * kb * kb] : [0, 0];
  if (lDrop[1]) { lOpt.x += lDrop[0]; lOpt.y += lDrop[1]; }
  if (!lp) {
    const k = span(t, relT, kickT);
    const flip = pose('flyingKick', { rot: lerp(-0.6, 0.15, outCubic(k)) });
    if (t < kickT) lp = lerpPose(pose('spin', { rot: rotC }), reach(flip, 'footL', face, { who: 'levi', ...lOpt }), outCubic(k));
    else {
      const kickP = reach(pose('flyingKick', { rot: 0.15 }), 'footL', faceK, { who: 'levi', ...lOpt, x: lAt[0], y: lAt[1] });
      lp = lerpPose(kickP, pose('fall', { rot: 0.4 }), smooth(span(t, kickT + 0.1, kickT + 0.45)));
    }
  }
  const held = t < relT;
  const LA = drawFighter(ctx, 'levi', lp, { ...lOpt, blades: held ? 'ok' : 'none', handles: held, expression: t < relT ? 'focused' : 'annoyed' });
  if (cycA > 0.01) FX.spinCyclone(ctx, lAt[0], lAt[1], cR, cH, { t, seed: 9, part: 'front', speed: 2.8, alpha: cycA });

  // the blades: in his hands until he lets go, then loose in the whip's coils (pulled toward Deku), then falling
  let blades = null;
  if (held && LA && LA.bladeR && LA.bladeL) blades = [LA.bladeR, LA.bladeL];
  else {
    const L = probe(ctx, 'levi', pose('spin', { rot: rotC }), { ...lOpt, x: 945, y: 555 });
    if (L && L.bladeR && L.bladeL) {
      const yank = smooth(span(t, relT, relT + 0.3));
      const drift = (b, i) => {
        const fall = span(t, kickT, T1), d = [-70 * yank - 90 * fall, -20 * yank + 420 * fall * fall], spin = (i ? -1 : 1) * 5 * fall * fall;
        const m = mixP(b[0], b[1], 0.5), rot = (p) => { const v = [p[0] - m[0], p[1] - m[1]], c = Math.cos(spin), s = Math.sin(spin); return [m[0] + v[0] * c - v[1] * s + d[0], m[1] + v[0] * s + v[1] * c + d[1]]; };
        return [rot(b[0]), rot(b[1])];
      };
      blades = [drift(L.bladeR, 0), drift(L.bladeL, 1)];
      for (const b of blades) {
        const len = dist(b[0], b[1]);
        if (len > 4) bladeShape(ctx, b[1], Math.atan2(b[0][1] - b[1][1], b[0][0] - b[1][0]), len, 7, { handle: true });
      }
    }
  }
  // Blackwhip: one tendril from each forearm, coiling round the middle of each blade
  if (DA && blades && t >= whipT - 0.22) {
    const wA = 1 - span(t, kickT + 0.04, kickT + 0.25);
    if (wA > 0.01) {
      ctx.save();
      ctx.globalAlpha *= wA;
      [[DA.forearmR, blades[0], 11], [DA.forearmL, blades[1], 12]].forEach(([fa, b, seed]) => {
        if (!fa) return;
        const from = fa[1], to = mixP(b[0], b[1], 0.45), mid = add(mixP(from, to, 0.5), [0, -40 + 20 * Math.sin(t * 9 + seed)]);
        FX.blackwhip(ctx, [from, mid, to], { t, t0: whipT - 0.2, seed, width: 22, strands: 3, wrap: { x: to[0] - 24, y: to[1] - 24, w: 48, h: 48, coils: 3 } });
      });
      ctx.restore();
    }
  }
  // the dead stop: sparks off the blades, gas spilling out of the dying cyclone
  if (blades) for (let i = 0; i < 2; i++) { const m = mixP(blades[i][0], blades[i][1], 0.45); FX.metalSparks(ctx, m[0], m[1], { t, t0: whipT, dir: -Math.PI / 2 + (i ? 0.8 : -0.8), n: 16, seed: 611 + i, speed: 900, size: 0.9 }); }
  FX.gasPuff(ctx, lAt[0] + 30, lAt[1] + 10, { t, t0: whipT, dir: 0.4, seed: 613, size: 0.8, n: 10 });
  FX.gasPuff(ctx, lAt[0] + 20, lAt[1] + 20, { t, t0: whipT + 0.03, dir: 0.9, seed: 614, size: 0.6, n: 8 });
  // the kick lands
  if (t >= kickT) palmBurst(ctx, t, kickT, faceK[0], faceK[1], 90, 615);
  ctx.restore();
  V.front(ctx);

  const fS = V.toScreen(faceK[0], faceK[1]);
  if (t >= kickT + 2 / FPS) K.concentrationLines(ctx, { cx: fS[0], cy: fS[1], n: 110, inner: 260, outer: 2400, color: PAPER, alpha: 0.5 * (1 - span(t, kickT + 2 / FPS, kickT + 0.3)), seed: 61, boil: bo });
  FX.impactFlash(ctx, { t, t0: whipT, color: '#D9FFE6', dur: 0.1, alpha: 0.3 });
  ash(ctx, t, 62, 0.75);
  impactBW(ctx, t, kickT, { at: fS, seed: 37, frames: 2, neg: [false, true], inner: 120 }, (ink) => {
    V.apply(ctx);
    drawFighter(ctx, 'deku', dp, { ...dOpt, silhouette: ink });
    drawFighter(ctx, 'levi', lp, { ...lOpt, silhouette: ink, blades: 'none', handles: false });
  });
  drawLines(g, t, P, S, {});
}

// ============================================================================================ S62
// Side-on on the street, low and close. Levi drops in on the right and lands lightly, empty-handed; his cape
// settles. "Not bad, brat." On the left Deku drags the back of his glove across his mouth, then smiles.

function s62(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0, T1 = S.t1;
  const bo = boilOf(t);
  const sc = 0.3;
  const landT = T0 + 0.22;
  const cv = mixA([975, 772, 2.3], [962, 758, 2.55], smooth(span(t, T0, T1)));
  const V = city.view(ctx, 'street_side', { cam: shaken(camAt(...cv), jolt(t, landT, 4, 0.1, 1)), t, seed: 4 });
  const gy = V.ground;
  const LX = 1185, DX = 740;
  ctx.save();
  V.apply(ctx);
  // Levi drops in
  const drop = 1 - outCubic(span(t, T0, landT));
  const lp = poseAt([[T0, pose('fall', { rot: 0.1 })], [landT, pose('land'), inCubic], [landT + 0.4, pose('idle', { lookX: -0.3, head: 0.05 })]], t);
  dustBurst(ctx, t, landT, LX + 10, gy - 2, 30, { seed: 621, grow: 0.2, life: 0.6, alpha: 0.5, flat: 0.6 });
  const LA = drawFighter(ctx, 'levi', lp, { x: LX, y: gy - 260 * drop * drop, scale: sc, facing: -1, dirt: 0.3, blades: 'none', handles: false, t, boil: bo, wind: [0.2, -0.8 * drop - 0.15], expression: t >= T0 + 0.4 ? 'smirk' : 'neutral' });
  if (LA && LA.nozzle) FX.gasPuff(ctx, LA.nozzle[0], LA.nozzle[1], { t, t0: landT - 0.12, dir: 0.2, seed: 622, size: 0.3, n: 6 });
  // Deku wipes his mouth with the back of his glove, then smiles
  const base = pose('idle', { lookX: 0.4, head: 0.05 });
  const dO = { x: DX, y: gy, scale: sc, facing: 1 };
  const J = joints('deku', base, dO);
  const mouth = add(J.head, [J.headR * 0.55, J.headR * 0.55]);
  const wA = T0 + 0.45, wB = T0 + 1.05;
  const wk = span(t, wA, wB);
  let dp = base;
  if (t >= wA - 0.2 && t < wB + 0.25) {
    const tgt = t < wA ? mixP(J.wristR, add(mouth, [-30, 10]), smooth(span(t, wA - 0.2, wA))) : t < wB ? add(mouth, [lerp(-30, 40, smooth(wk)), lerp(10, -5, wk)]) : mixP(add(mouth, [40, -5]), J.wristR, smooth(span(t, wB, wB + 0.25)));
    dp = reach({ ...base, handR: 'fist' }, 'handR', tgt, { who: 'deku', ...dO });
  }
  const DA = drawFighter(ctx, 'deku', dp, { ...dO, ...DEKU_B, t, boil: bo, wind: [-0.25, -0.15], expression: t < wB - 0.1 ? 'hurt' : 'smile', sweat: 0.4 });
  cowl(ctx, DA, t, { seed: 11, level: 0.22, alpha: 0.6 });
  ctx.restore();
  V.front(ctx);
  ash(ctx, t, 63, 0.8);
  drawLines(g, t, P, S, { levi: headOf(V, LA) });
}

// ============================================================================================ S63
// Mikasa against Bakugo at a broken wall. Wide: she dives at him on a wire out of the upper right. On the clang it
// punches in: she has driven a blade through his cracked gauntlet into the wall and ejected it, pinning his arm; on
// the slash her second blade whips past his face as his head snaps back (a few hairs fly). He grins, his free hand
// comes up to her ribs, sparks gather, and on explode_m it goes off point-blank. Cut wide: both are thrown apart and
// hit the street on the thud, sprawled; the pinned blade has snapped.

function s63(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0, T1 = S.t1;
  const clangT = cue(P, 'clang', 0) ?? T0 + 0.4, slashT = cue(P, 'slash', 0) ?? T0 + 0.8, boomT = cue(P, 'explode_m', 0) ?? T0 + 1.6, thudT = cue(P, 'thud', 0) ?? T0 + 2.0;
  const bo = boilOf(t);
  const sc = 0.3, BX = 330, MX = 500;
  const close = reached(t, clangT) && !reached(t, boomT);
  let cv;
  if (!reached(t, clangT)) cv = mixA([640, 640, 1.38], [520, 672, 1.55], outCubic(span(t, T0, clangT)));
  else if (close) cv = mixA([432, 646, 2.45], [422, 640, 2.6], smooth(span(t, clangT, boomT)));
  else cv = mixA([560, 735, 1.3], [575, 742, 1.38], smooth(span(t, boomT, T1)));
  const V = city.view(ctx, 'street_side', { cam: shaken(camAt(...cv), sumJ(jolt(t, clangT, 10, 0.08, 1), jolt(t, slashT, 6, 0.08, 2), jolt(t, boomT, 26, 0.16, 3), jolt(t, thudT, 14, 0.12, 4))), t, seed: 5 });
  const gy = V.ground;

  ctx.save();
  V.apply(ctx);
  const wall = { x0: 60, x1: 600, top: 330 };
  brokenWall(ctx, wall, gy, 63, t >= boomT ? 1 : 0);

  // --- Bakugo
  const bBlock = pose('block');
  const bO = { x: BX, y: gy, scale: sc, facing: 1 };
  const bJ = joints('bakugo', bBlock, bO);
  const pinHand = [bJ.head[0] + 30, bJ.head[1] - 150];         // his right gauntlet, pinned above his head
  let bp, bAt = [BX, gy], bAnchor = 'feet', bExpr = 'angry';
  const freeT = boomT - 0.42;
  if (t < clangT) {
    bp = lerpPose(pose('stance'), bBlock, smooth(span(t, clangT - 0.3, clangT)));
    bExpr = 'shocked';
  } else if (t < boomT) {
    const jerk = bell(t, slashT + 0.02, 0.08, 0.3);                // his head snaps back from the passing blade
    bp = reach({ ...bBlock, head: (bBlock.head || 0) - 0.45 * jerk, lean: (bBlock.lean || 0) - 0.12 * jerk }, 'handR', pinHand, { who: 'bakugo', ...bO });
    if (t >= freeT) {
      const mJ = joints('mikasa', pose('bladeStance', { lean: 0.15 }), { x: MX, y: gy, scale: sc, facing: -1 });
      const ribs = add(mixP(mJ.neck, mJ.pelvis, 0.6), [-12, 0]);
      bp = reach(bp, 'handL', mixP(add(bJ.pelvis, [10, -40]), ribs, outCubic(span(t, freeT, freeT + 0.2))), { who: 'bakugo', ...bO, palm: true });
      bp = { ...bp, handL: 'palm' };
    }
    bExpr = t >= slashT + 0.15 ? 'grin' : 'angry';
  } else {
    const k = span(t, boomT, thudT);
    bAt = [lerp(BX, 150, outCubic(k)), gy - 180 * Math.sin(Math.PI * Math.min(1, k)) * (1 - k * 0.3)];
    bp = t < thudT ? pose('knockdown', { rot: -1.25 - 0.4 * k }) : lerpPose(pose('lying'), pose('lying', { head: 0.5 }), smooth(span(t, thudT + 0.4, T1)));
    bAnchor = t < thudT ? 'pelvis' : 'feet';
    if (t < thudT) bAt[1] -= 150;
    bExpr = t < thudT + 0.5 ? 'hurt' : 'grin';
  }
  // his shadow on the wall (low sun from the left)
  if (t < boomT) {
    ctx.save();
    ctx.globalAlpha = 0.28;
    drawFighter(ctx, 'bakugo', bp, { ...bO, x: bAt[0] + 34, y: bAt[1] - 6, anchor: bAnchor, silhouette: '#1A0E22' });
    ctx.restore();
  }
  const BA = drawFighter(ctx, 'bakugo', bp, { ...bO, x: bAt[0], y: bAt[1], anchor: bAnchor, ...BAKU, t, boil: bo, wind: [-0.4, -0.2], expression: bExpr, glowEyes: t >= freeT && t < boomT ? 0.6 : 0.2 });
  const pin = BA && BA.forearmR ? mixP(BA.forearmR[0], BA.forearmR[1], 0.55) : pinHand;

  // --- the pinned blade (driven through the gauntlet into the wall and ejected from her handle)
  const bladeAng = -0.62, bLen = 165;
  if (t >= clangT) {
    crackStar(ctx, pin[0], pin[1], 70, outCubic(span(t, clangT, clangT + 0.08)), { seed: 631, n: 9, width: 2 });
    if (t < boomT) bladeShape(ctx, add(pin, [-14, 9]), bladeAng, bLen, 7);
    else {
      bladeShape(ctx, add(pin, [-14, 9]), bladeAng, 52, 7);                     // the stub left in the wall
      const k = span(t, boomT, boomT + 0.9), tip = add(add(pin, [-14, 9]), [Math.cos(bladeAng) * 52, Math.sin(bladeAng) * 52]);
      bladeShape(ctx, add(tip, [260 * k, -140 * k + 700 * k * k]), bladeAng + 9 * k, bLen - 60, 7, { alpha: 1 - span(t, boomT + 0.6, boomT + 0.9) });
    }
  }

  // --- Mikasa
  const swing = pose('odmSwing'), stab = pose('slashA');
  const mO = { scale: sc, facing: -1 };
  let MA;
  const mPath = (s) => bez([1180, 380], [880, 420], [MX + 40, gy - 255], s);
  if (t < clangT) {
    const s = outCubic(span(t, T0, clangT));
    const at = mPath(s);
    const p = lerpPose(swing, stab, smooth((s - 0.55) / 0.45));
    gasTrail(ctx, t, T0, clangT, (tt) => add(mPath(outCubic(span(tt, T0, clangT))), [30, -10]), { seed: 63, size: 0.5 });
    MA = drawFighter(ctx, 'mikasa', p, { ...mO, x: at[0], y: at[1], anchor: 'pelvis', dirt: 0.3, t, boil: bo, wind: [1.0, -0.6], expression: 'angry' });
    if (MA && MA.wireR) FX.odmWire(ctx, MA.wireR[0], MA.wireR[1], 1650, -600, { t, t0: T0 - 0.5, width: 2.4, seed: 63 });
  } else if (t < boomT) {
    // in close: the empty right handle drops, the left blade rises, sweeps past his face on the slash, rises again
    const base = pose('bladeStance', { lean: 0.15 });
    const mJ = joints('mikasa', base, { ...mO, x: MX, y: gy });
    const raised = add(mJ.shoulderL, [36, -92]), low = add(mJ.shoulderL, [-70, 62]), guard = add(mJ.shoulderL, [16, -104]);
    const hand = t < slashT - 0.09 ? mixP(mJ.wristL, raised, smooth(span(t, clangT, clangT + 0.2)))
      : t < slashT + 0.06 ? mixP(raised, low, inCubic(span(t, slashT - 0.09, slashT + 0.02)))
        : mixP(low, guard, smooth(span(t, slashT + 0.06, slashT + 0.4)));
    const p = reach(base, 'handL', hand, { who: 'mikasa', ...mO, x: MX, y: gy });
    if (t >= slashT - 0.1 && t < slashT + 0.35) FX.slashArc(ctx, mJ.shoulderL[0] - 8, mJ.shoulderL[1] - 6, 78, -1.25, 2.35, { t, t0: slashT - 0.06, width: 22, life: 0.3, sweep: 0.08 });
    MA = drawFighter(ctx, 'mikasa', p, { ...mO, x: MX, y: gy, bladeR: 'none', dirt: 0.3, t, boil: bo, wind: [0.5, -0.3], expression: t < boomT - 0.3 ? 'determined' : 'angry' });
  } else {
    const k = span(t, boomT, thudT);
    const at = [lerp(MX + 20, 1010, outCubic(k)), gy - 160 - 200 * Math.sin(Math.PI * Math.min(1, k)) * (1 - k * 0.3)];
    const p = t < thudT ? pose('knockdown', { rot: -1.25 - 0.5 * k }) : pose('lying');
    MA = drawFighter(ctx, 'mikasa', p, { ...mO, x: t < thudT ? at[0] : 1010, y: t < thudT ? at[1] : gy, anchor: t < thudT ? 'pelvis' : 'feet', bladeR: 'none', bladeL: 'broken', dirt: 0.45, t, boil: bo, wind: [-0.8, -0.2], expression: 'hurt' });
  }

  // --- metal on metal, the slash, the charge in his free hand, the blast
  FX.metalSparks(ctx, pin[0], pin[1], { t, t0: clangT, dir: -0.6, n: 24, seed: 633, speed: 1000, size: 0.9 });
  if (BA) scraps(ctx, { t, t0: slashT + 0.01, x: BA.head[0] + BA.headR * 0.8, y: BA.head[1] - BA.headR * 0.6, n: 6, seed: 634, speed: 120, angle: -0.4, spread: 2.2, size: 4, colors: ['#F2E2A0', '#C9B26A'], life: 0.9, fall: 90 });
  const blastAt = BA && t < boomT + 0.02 ? BA.handL : [BX + 110, gy - 190];
  if (t >= freeT && t < boomT && BA) {
    const ch = span(t, freeT, boomT);
    glow(ctx, BA.handL[0], BA.handL[1], 40 + 50 * ch, '#FFB13B', 0.5 + 0.5 * ch);
    palmSparks(ctx, t, BA.handL[0], BA.handL[1], 14 + 16 * ch, { seed: 5 });
  }
  FX.explosion(ctx, blastAt[0], blastAt[1], 95, { t, t0: boomT, seed: 63, size: 'blast', ground: gy });
  dustBurst(ctx, t, thudT, 170, gy - 6, 90, { seed: 636, grow: 0.3, life: 1.0, alpha: 0.85 });
  dustBurst(ctx, t, thudT + 0.03, 1010, gy - 6, 90, { seed: 637, grow: 0.3, life: 1.0, alpha: 0.85 });
  groundRing(ctx, t, thudT, 170, gy, 20, 220, { dur: 0.28, width: 12 });
  groundRing(ctx, t, thudT + 0.03, 1010, gy, 20, 220, { dur: 0.28, width: 12 });
  K.debris(ctx, { seed: 638, t, t0: thudT, x: 1010, y: gy - 10, n: 8, speed: 520, spread: 1.4, angle: -Math.PI / 2 - 0.4, gravity: 2200, size: 7, colors: ROCK, ground: gy });
  ctx.restore();
  V.front(ctx);

  FX.impactFlash(ctx, { t, t0: clangT, color: '#FFFFFF', dur: 0.08, alpha: 0.45 });
  FX.impactFlash(ctx, { t, t0: boomT, color: '#FFF1D8', dur: 0.16, alpha: 0.8 });
  if (close) {
    const pS = V.toScreen(pin[0], pin[1]);
    const f = fIn(t, clangT);
    if (f >= 0 && f < 4) K.impactLines(ctx, pS[0], pS[1], { n: 40, seed: 63 + f, color: PAPER, inner: 180, w: SW, h: SH, boil: f, alpha: 0.7 * (1 - f / 4) });
  }
  ash(ctx, t, 64, 0.85);
  drawLines(g, t, P, S, {});
}

/** A broken concrete wall standing on the road in the fighter plane: lit left edge, panel seams, cracks, rebar. */
function brokenWall(ctx, { x0, x1, top }, gy, seed, scorch) {
  const w = x1 - x0, n = 10;
  const edge = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    edge.push([x0 + w * u, top + (u > 0.6 ? (u - 0.6) * 520 : 0) + (H(seed, i, 1) - 0.5) * 46 * (i > 0 && i < n ? 1 : 0)]);
  }
  const outline = [[x0, gy + 6], ...edge, [x1, gy + 6]];
  const path = (pts) => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); };
  ctx.save();
  ctx.lineJoin = 'round';
  // rebar stubs out of the broken top
  ctx.strokeStyle = '#2A1E26'; ctx.lineCap = 'round'; ctx.lineWidth = 4;
  ctx.beginPath();
  for (let i = 1; i < n; i += 2) { const p = edge[i]; ctx.moveTo(p[0], p[1] + 10); ctx.lineTo(p[0] + (H(seed, i, 4) - 0.5) * 40, p[1] - 30 - 30 * H(seed, i, 5)); }
  ctx.stroke();
  path(outline);
  const gr = ctx.createLinearGradient(x0, 0, x1, 0);
  gr.addColorStop(0, '#8A6476'); gr.addColorStop(0.25, '#5E4660'); gr.addColorStop(1, '#3E3048');
  ctx.fillStyle = gr; ctx.fill();
  // hard shadow band low on the wall, a lit rim on the sun side
  ctx.save();
  path(outline); ctx.clip();
  ctx.fillStyle = 'rgba(22,12,34,0.35)'; ctx.fillRect(x0, gy - 120, w, 130);
  ctx.fillStyle = '#E8A070'; ctx.fillRect(x0, top - 40, 10, gy - top + 60);
  // panel seams
  ctx.strokeStyle = 'rgba(20,12,28,0.55)'; ctx.lineWidth = 3;
  ctx.beginPath();
  for (let x = x0 + 135; x < x1; x += 135) { ctx.moveTo(x, top - 50); ctx.lineTo(x, gy); }
  for (let y = gy - 210; y > top - 50; y -= 210) { ctx.moveTo(x0, y); ctx.lineTo(x1, y); }
  ctx.stroke();
  if (scorch > 0) {
    const sg = ctx.createRadialGradient(x0 + w * 0.6, gy - 200, 10, x0 + w * 0.6, gy - 200, 240);
    sg.addColorStop(0, 'rgba(18,10,12,0.75)'); sg.addColorStop(1, 'rgba(18,10,12,0)');
    ctx.fillStyle = sg; ctx.fillRect(x0, top - 50, w, gy - top + 60);
  }
  ctx.restore();
  path(outline); ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
  crackStar(ctx, x0 + w * 0.82, top + 120, 160, 1, { seed: seed + 3, n: 6, width: 2.5 });
  crackStar(ctx, x0 + w * 0.2, gy - 60, 120, 1, { seed: seed + 4, n: 5, width: 2.5 });
  ctx.restore();
}

// ============================================================================================ S64 / S65 stage
// The pincer on the boulevard (street metres): the heroes back to back in the middle of the road, Levi to the left,
// Mikasa to the right, Naoya on a bent lamp post behind and above them.

const PZ = {
  deku: [-0.3, 7.0], baku: [0.32, 7.0], levi: [-3.6, 8.0], mika: [3.7, 7.8],
  lamp: [1.8, 11, 4.2],                                      // X, Z, height (m)
};

/** Heroes back to back, breathing hard; returns their anchors. `ts` is the (possibly slowed) action time. */
function heroes(ctx, ts, bo, { look = 0, glowE = 0, breath = 1 } = {}) {
  const heave = 0.5 + 0.5 * Math.sin(ts * TAU * 1.3);
  const dz = PZ.deku, bz = PZ.baku;
  const dP = w3(dz[0], 0, dz[1]), bP = w3(bz[0], 0, bz[1]);
  const dp = lerpPose(pose('stance', { lookX: 0.2 + look * 0.4 }), pose('stance', { lean: 0.32, head: 0.18, lookX: 0.2 + look * 0.4 }), heave * breath);
  const bp = lerpPose(pose('stance', { lookX: 0.3 + look * 0.4 }), pose('stance', { lean: 0.3, head: 0.15, lookX: 0.3 + look * 0.4 }), (1 - heave) * breath);
  const BA = drawFighter(ctx, 'bakugo', bp, { x: bP[0], y: bP[1], scale: s3(bz[1]), facing: 1, ...BAKU, sweat: 0.7, t: ts, boil: bo, wind: [-0.4, -0.15], expression: 'angry', glowEyes: glowE });
  const DA = drawFighter(ctx, 'deku', dp, { x: dP[0], y: dP[1], scale: s3(dz[1]), facing: -1, ...DEKU_B, sweat: 0.7, t: ts, boil: bo, wind: [-0.4, -0.15], expression: 'determined', glowEyes: 0.3 + glowE });
  cowl(ctx, DA, ts, { seed: 12, level: 0.45 });
  if (BA) palmSparks(ctx, ts, BA.handR[0], BA.handR[1], 12, { seed: 6, alpha: 0.8 });
  return { DA, BA };
}

/** The lamp post Naoya perches on (drawn in the fighter plane); returns its top. */
function perchLamp(ctx) {
  const [X, Z, h] = PZ.lamp;
  const b = w3(X, 0, Z), top = w3(X, h, Z);
  city.lampPost(ctx, b[0], b[1], b[1] - top[1], { dir: 1, bend: 0.35 });
  return top;
}

function s64(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0, T1 = S.t1;
  const zipL = cue(P, 'zip', 0) ?? T0, zipM = cue(P, 'zip', 1) ?? T0 + 0.8, aft = cue(P, 'afterimage', 0) ?? T0 + 1.6;
  const bo = boilOf(t);
  const cv = mixA([970, 640, 1.3], [972, 606, 1.53], smooth(span(t, T0, T1)));
  const V = city.view(ctx, 'wide_boulevard', { cam: shaken(camAt(...cv), sumJ(jolt(t, zipL + 0.42, 8, 0.1, 1), jolt(t, zipM + 0.42, 8, 0.1, 2))), t, seed: 1 });
  ctx.save();
  V.apply(ctx);
  const top = perchLamp(ctx);
  const st = stageTrio(ctx, t, bo, { zipL, zipM, aft, top, V });
  const { DA, BA } = heroes(ctx, t, bo, { look: 0.3 * smooth(span(t, zipL, zipL + 0.6)) });
  st.front();
  ctx.restore();
  V.front(ctx);
  ash(ctx, t, 65, 0.85);
  void DA; void BA;
  drawLines(g, t, P, S, {});
}

/**
 * Levi and Mikasa swing in and land (on the two zips), Naoya steps onto the lamp at 24 fps (afterimage); after that
 * they hold their positions. Returns {LA, MA, NA, front()} (front draws Naoya's ghosts' film frames on top).
 */
function stageTrio(ctx, t, bo, { zipL, zipM, aft, top, V }) {
  const swing = pose('odmSwing'), land = pose('land'), ready = pose('bladeStance');
  const trio = [];
  const one = (who, zip, Pz, side, seed) => {
    const g0 = w3(Pz[0], 0, Pz[1]), sc = s3(Pz[1]);
    const from = w3(Pz[0] + side * 5.5, 5.5, Pz[1] + 1.5), mid = w3(Pz[0] + side * 2.2, 3.2, Pz[1] + 0.4);
    const landT = zip + 0.42;
    const hook = V.project(side * 13.5, 9.5, Pz[1] + 7);
    const facing = -side;
    let A;
    if (t < zip) return null;
    if (t < landT) {
      const s = outCubic(span(t, zip, landT));
      const at = bez(from, mid, [g0[0], g0[1] - 120 * sc / 0.19 * (1 - s)], s);
      A = drawFighter(ctx, who, swing, { x: at[0], y: at[1], anchor: 'pelvis', scale: sc, facing, t, boil: bo, wind: [side * 0.9, -0.4], dirt: 0.3 });
      if (A && A.wireR) FX.odmWire(ctx, A.wireR[0], A.wireR[1], hook[0], hook[1], { t, t0: zip, width: 2, seed });
      gasTrail(ctx, t, zip + 0.04, landT, (tt) => bez(from, mid, g0, outCubic(span(tt, zip, landT))), { seed, size: 0.35 });
    } else {
      const p = poseAt([[landT, land], [landT + 0.35, ready, outCubic]], t);
      A = drawFighter(ctx, who, p, { x: g0[0], y: g0[1], scale: sc, facing, t, boil: bo, wind: [-side * 0.3, -0.2], dirt: 0.3, expression: 'determined' });
      dustBurst(ctx, t, landT, g0[0] - side * 30 * sc / 0.19, g0[1] - 4, 70 * sc / 0.19, { seed: seed + 1, grow: 0.25, life: 0.9, alpha: 0.7 });
      if (A && A.nozzle) FX.gasPuff(ctx, A.nozzle[0], A.nozzle[1], { t, t0: landT - 0.06, dir: -Math.PI / 2 + side * 0.4, seed: seed + 2, size: 0.5, n: 8 });
    }
    return A;
  };
  const LA = one('levi', zipL, PZ.levi, -1, 641);
  const MA = one('mikasa', zipM, PZ.mika, 1, 645);
  // Naoya: steps down out of the sky onto the lamp
  let NA = null;
  const nSc = s3(PZ.lamp[1]);
  if (t >= aft) {
    const from = w3(5.5, 10, 14), onLamp = [top[0] + 4, top[1] - 6];
    for (const st of FX.afterimageSteps(t, aft, aft + 0.3, 4, { fps: 24, ease: (v) => 1 - (1 - v) ** 2, alpha: 0.55 })) {
      const at = mixP(from, onLamp, st.u);
      const p = st.u >= 1 ? pose('crouch', { lookX: -0.4, lookY: 0.5 }) : lerpPose(pose('dash'), pose('crouch'), st.u);
      const o = { x: at[0], y: at[1], scale: nSc, facing: -1, ...NAOYA, t, boil: bo, wind: [0.6, -0.2] };
      if (st.ghost) trio.push(() => ghost(ctx, 'naoya', p, o, st.alpha * 0.8));
      else trio.push(() => { NA = drawFighter(ctx, 'naoya', p, { ...o, expression: 'smirk' }); });
    }
  }
  for (const f of trio) f();
  return { LA, MA, NA, front: () => {} };
}

// ============================================================================================ S65
// All three attack at once. At speed for the first half second: Levi launches from the left at Deku, Mikasa from
// the right at Bakugo, Naoya steps off the lamp, palm first, down at Bakugo. Then time slows to a crawl: the
// letterbox slides in and the colour drains while the riser climbs. A slow wide; close on Levi's blade tips glinting
// past Deku's shoulder; on Mikasa's blades; looking up the boulevard from under Bakugo's chin as Naoya's palm reaches
// for his hair (both faces clear); and in the silence a near-frozen wide with every edge glinting.

function s65(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0, T1 = S.t1;
  const zipL = cue(P, 'zip', 0) ?? T0, zipM = cue(P, 'zip', 1) ?? T0 + 0.2, aft = cue(P, 'afterimage', 0) ?? T0 + 0.4;
  const riser = cue(P, 'riser', 0) ?? T0 + 0.8, sil = cue(P, 'silence', 0) ?? T1 - 0.8;
  // the time warp: real time until slow motion kicks in, then a crawl, slower still in the silence
  const tS = aft + 0.25;
  const rate1 = 0.05, rate2 = 0.015;
  const ts = t < tS ? t : t < sil ? tS + (t - tS) * rate1 : tS + (sil - tS) * rate1 + (t - sil) * rate2;
  const slow = smooth(span(t, tS - 0.05, tS + 0.35));
  const bo = boilOf(t < tS ? t : tS + (ts - tS) * 4);

  // the attacks (street metres -> fighter plane), parameterised by the slowed time
  const sL = span(ts, zipL, zipL + 1.6), sM = span(ts, zipM, zipM + 1.6), sN = span(ts, aft, aft + 1.0);
  const lFrom = w3(PZ.levi[0], 0, PZ.levi[1]), lTo = w3(-1.05, 1.25, 7.05);
  const mFrom = w3(PZ.mika[0], 0, PZ.mika[1]), mTo = w3(1.2, 1.25, 7.05);
  const lamp = w3(PZ.lamp[0], PZ.lamp[2], PZ.lamp[1]), nTo = w3(0.55, 2.4, 7.15);
  const lAt = bez([lFrom[0], lFrom[1] - 130], w3(-2.9, 2.4, 7.7), lTo, outCubic(sL));
  const mAt = bez([mFrom[0], mFrom[1] - 130], w3(3.0, 2.4, 7.6), mTo, outCubic(sM));
  const lSc = lerp(s3(PZ.levi[1]), s3(7.05), sL), mSc = lerp(s3(PZ.mika[1]), s3(7.05), sM), nScAt = (u) => lerp(s3(PZ.lamp[1]), s3(7.15), u);
  const nEase = (v) => 1 - (1 - v) ** 2;
  const lp = lerpPose(pose('bladeStance'), pose('xSlash', { rot: 0.2 }), smooth(span(ts, zipL, zipL + 0.25)));
  const mp = lerpPose(pose('bladeStance'), pose('slashA', { air: 1, lift: 60, rot: -0.2 }), smooth(span(ts, zipM, zipM + 0.25)));
  const dZ = PZ.deku, bZ = PZ.baku;
  const bHead = joints('bakugo', pose('stance'), { x: w3(bZ[0], 0, bZ[1])[0], y: w3(bZ[0], 0, bZ[1])[1], scale: s3(bZ[1]), facing: 1 }).head;
  const dHead = joints('deku', pose('stance'), { x: w3(dZ[0], 0, dZ[1])[0], y: w3(dZ[0], 0, dZ[1])[1], scale: s3(dZ[1]), facing: -1 }).head;
  const nAtFn = (u) => bez([lamp[0] + 4, lamp[1] - 6], w3(1.4, 3.9, 9.0), [nTo[0], nTo[1]], u);

  // cameras: the wide at speed and in slow motion, three close-ups, the frozen wide
  const b = (k) => T0 + k * 0.4;
  const lTip = joints('levi', lp, { x: lAt[0], y: lAt[1], anchor: 'pelvis', scale: lSc, facing: 1 }).wristR;
  const mTip = joints('mikasa', mp, { x: mAt[0], y: mAt[1], anchor: 'pelvis', scale: mSc, facing: -1 }).wristL;
  const nPose = (at, u) => reach(pose('palmTouch', { air: 1, rot: 0.35 }), 'handR', add(bHead, [10, -20]), { who: 'naoya', x: at[0], y: at[1], anchor: 'pelvis', scale: nScAt(u), facing: -1, palm: true });
  const nU = nEase(sN), nPalm = joints('naoya', nPose(nAtFn(nU), nU), { x: nAtFn(nU)[0], y: nAtFn(nU)[1], anchor: 'pelvis', scale: nScAt(nU), facing: -1 }).wristR;
  let cv, shot = 'wide';
  if (t < b(5)) cv = mixA([972, 606, 1.53], [970, 618, 1.62], smooth(span(t, tS, b(5))));
  else if (t < b(8)) { shot = 'levi'; const c = mixP(lTip, dHead, 0.45); cv = mixA([c[0] - 10, c[1] + 5, 3.0], [c[0] + 4, c[1] - 2, 3.25], span(t, b(5), b(8))); }
  else if (t < b(11)) { shot = 'mikasa'; const c = mixP(mTip, bHead, 0.4); cv = mixA([c[0] + 12, c[1] + 6, 2.95], [c[0] - 2, c[1] - 4, 3.2], span(t, b(8), b(11))); }
  else if (t < sil) { shot = 'naoya'; const c = mixP(nPalm, bHead, 0.5); cv = mixA([c[0] + 6, c[1] - 8, 3.1], [c[0], c[1] + 4, 3.45], span(t, b(11), sil)); }
  else cv = mixA([970, 612, 1.56], [970, 612, 1.59], span(t, sil, T1));
  let LA = null, MA = null, NA = null, toS = (x, y) => [x, y], focus = [SW / 2, SH / 2];
  if (shot === 'naoya') {
    // the third close-up is its own set-up: from under Bakugo's chin, Naoya diving head first out of the sky
    NA = s65NaoyaCU(ctx, ts, bo, span(t, b(11), sil));
    focus = [760, 560];
  } else {
  const cam = shaken(camAt(...cv), sumJ(jolt(t, zipL, 8, 0.1, 1), jolt(t, zipM, 8, 0.1, 2), jolt(t, aft, 6, 0.1, 3)));
  const V = city.view(ctx, 'wide_boulevard', { cam, t: ts, seed: 1 });
  toS = (x, y) => V.toScreen(x, y);

  ctx.save();
  V.apply(ctx);
  const top = perchLamp(ctx);
  // Naoya behind the heroes (he comes down from behind), then the heroes, then Levi and Mikasa in front
  if (ts < aft) NA = drawFighter(ctx, 'naoya', pose('crouch', { lookX: -0.4, lookY: 0.5 }), { x: top[0] + 4, y: top[1] - 6, scale: s3(PZ.lamp[1]), facing: -1, ...NAOYA, t: ts, boil: bo, wind: [0.6, -0.2], expression: 'smirk' });
  else {
    for (const st of FX.afterimageSteps(ts, aft, aft + 1.0, 3, { fps: 24, ease: nEase, alpha: 0.5 })) {
      const at = nAtFn(st.u);
      const np = nPose(at, st.u);
      const o = { x: at[0], y: at[1], anchor: 'pelvis', scale: nScAt(st.u), facing: -1, ...NAOYA, t: ts, boil: bo, wind: [0.7, -0.6] };
      if (st.ghost) ghost(ctx, 'naoya', np, o, st.alpha * 0.8);
      else NA = drawFighter(ctx, 'naoya', np, { ...o, expression: 'smirk' });
    }
  }
  const { DA, BA } = heroes(ctx, ts, bo, { look: 0.6 * slow, glowE: 0.5 * slow, breath: 1 - 0.7 * slow });
  // Levi and Mikasa: launched on the zips
  const atk = (who, zip, A, sc, p, facing, side, seed) => {
    if (ts < zip) {
      const g0 = who === 'levi' ? lFrom : mFrom;
      return drawFighter(ctx, who, pose('bladeStance'), { x: g0[0], y: g0[1], scale: sc, facing, t: ts, boil: bo, wind: [-side * 0.3, -0.2], dirt: 0.3, expression: 'determined' });
    }
    const hook = V.project(-side * 13.5, 8, 14);
    const R = drawFighter(ctx, who, p, { x: A[0], y: A[1], anchor: 'pelvis', scale: sc, facing, t: ts, boil: bo, wind: [side * 0.8, -0.3], dirt: 0.3, expression: who === 'levi' ? 'focused' : 'determined' });
    if (R && R.wireR) FX.odmWire(ctx, R.wireR[0], R.wireR[1], hook[0], hook[1], { t: ts, t0: zip, width: 2, seed });
    if (R && R.nozzle) FX.gasPuff(ctx, R.nozzle[0], R.nozzle[1], { t: ts, t0: zip + 0.02, dir: side > 0 ? 0.2 : Math.PI - 0.2, seed: seed + 1, size: 0.7, n: 10 });
    return R;
  };
  LA = atk('levi', zipL, lAt, lSc, lp, 1, -1, 651);
  MA = atk('mikasa', zipM, mAt, mSc, mp, -1, 1, 655);
  ctx.restore();
  V.front(ctx);
  void DA; void BA;
  if (shot === 'wide') focus = V.toScreen(...mixP(dHead, bHead, 0.5));
  }

  // slow motion: drained colour, a cold cast, the letterbox, slow concentration lines; the glints stay white
  const drain = slow * lerp(0.55, 0.8, span(t, riser, sil)) + (t >= sil ? 0.15 * span(t, sil, sil + 0.3) : 0);
  desat(ctx, drain);
  wash(ctx, '#1A2440', 0.14 * slow);
  K.concentrationLines(ctx, { cx: focus[0], cy: focus[1], n: 120, inner: shot === 'wide' ? 360 : 560, outer: 2400, color: PAPER, alpha: slow * lerp(0.12, 0.32, span(t, riser, sil)), seed: 65, boil: Math.floor(t * 4) });
  const gl = (A, key, i) => {
    if (!A || !A[key]) return;
    const tip = toS(A[key][1][0], A[key][1][1]);
    const z = cv[2], pulseG = 0.6 + 0.4 * Math.sin(t * 2.2 + i * 1.7);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    K.twinkle(ctx, tip[0], tip[1], (14 + 10 * pulseG) * z * (t >= sil ? 1.4 : 1), { rot: 0.25 + t * 0.15 + i, color: '#FFFFFF', glow: '#DDEBFF', alpha: slow * (0.7 + 0.3 * pulseG) });
    ctx.restore();
  };
  gl(LA, 'bladeR', 0); gl(LA, 'bladeL', 1); gl(MA, 'bladeR', 2); gl(MA, 'bladeL', 3);
  if (NA && NA.handR) {
    const hp = toS(NA.handR[0], NA.handR[1]), z = shot === 'naoya' ? 2.2 : cv[2];
    glow(ctx, hp[0], hp[1], 60 * z, '#BDEFFF', slow * (0.4 + 0.25 * Math.sin(t * 2.6)));
    if (shot === 'naoya') { ctx.save(); ctx.globalCompositeOperation = 'lighter'; K.twinkle(ctx, hp[0], hp[1], 46, { rot: 0.3 + t * 0.12, color: '#FFFFFF', glow: '#BDEFFF', alpha: 0.8 }); ctx.restore(); }
  }
  if (t < tS + 0.3) ash(ctx, t, 66, 0.8 * (1 - slow));
  else FX.embers(ctx, { t: ts, seed: 66, n: 46, wind: 60, rise: 70, alpha: 0.75, ash: 0.4 });
  letterbox(ctx, slow * (t >= sil ? 1 : 0.85));
  drawLines(g, t, P, S, {});
}

/** S65's close-up on Naoya's palm, looking up the boulevard from under Bakugo's chin: Naoya dives head first out of
 *  the dusk sky above the street, two 24-fps afterimages up his dive line, his palm creeping down at the side of
 *  Bakugo's hair; Bakugo glares up at it. Both faces stay clear. k 0..1 across the shot (screen space). */
function s65NaoyaCU(ctx, ts, bo, k) {
  city.view(ctx, 'wide_boulevard', { cam: camAt(990 - 20 * k, 250 + 15 * k, 1.5 + 0.05 * k), t: ts, seed: 1 });
  const sc = 0.85;
  const at = [1350 - 25 * k, 330 + 22 * k];
  const target = [lerp(932, 916, k), lerp(412, 438, k)];
  const p = reach(pose('palmTouch', { air: 1, rot: 1.1 }), 'handR', target, { who: 'naoya', x: at[0], y: at[1], anchor: 'pelvis', scale: sc, facing: -1, palm: true });
  const o = { x: at[0], y: at[1], anchor: 'pelvis', scale: sc, facing: -1, ...NAOYA, t: ts, boil: bo, wind: [0.9, -0.9] };
  ghost(ctx, 'naoya', p, { ...o, x: at[0] + 130, y: at[1] - 92 }, 0.2);
  ghost(ctx, 'naoya', p, { ...o, x: at[0] + 65, y: at[1] - 46 }, 0.34);
  const NA = drawFighter(ctx, 'naoya', p, { ...o, expression: 'smirk' });
  drawFace(ctx, 'bakugo', 600, 792, 240, { expression: 'angry', look: [0.65, -0.85], turn: 0.3, tilt: -0.12, t: ts, boil: bo, glowEyes: 0.85, sweat: 0.7, dirt: 0.45, wind: [-0.3, -0.4] });
  return NA;
}
