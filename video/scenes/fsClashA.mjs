// fsClashA: shots S10-S17 of "Deku & Bakugo vs Levi, Mikasa & Naoya" (treatments/fight-vs.md): the opening clash.
//   S10 GO, the downbeat after the silence: a black-and-white impact strobe, then Levi and Mikasa fire their hooks
//       and launch off the rooftop in swinging arcs trailing gas; Naoya vanishes in 24-fps afterimage steps.
//   S11 Bakugo skids, plants his feet and fires AP SHOT up through the gap between the towers.
//   S12 Mid-air: Mikasa jets aside on a gas burst, the beam misses by a hair and blows out a tower corner;
//       concrete and glass rain down.
//   S13 Over Deku's shoulder: Levi swings down out of the sun, blades out; Danger Sense flashes the threat.
//   S14 Slow motion: Deku leans back and the blade passes an inch above his face; cut hair floats.
//   S15 Blade against gauntlet in three quick cuts; Deku is pushed back, Levi's leaping cut tears his sleeve.
//   S16 BLACKWHIP lashes around Levi's wire and Deku yanks.
//   S17 Levi cuts his own wire, spins free and lands crouched on a lamp post: "Tch."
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

const SHOTS = { S10: s10, S11: s11, S12: s12, S13: s13, S14: s14, S15: s15, S16: s16, S17: s17 };
export function draw(g, t, F, P, S) { const f = SHOTS[P.shot]; if (f) f(g, t, F, P, S); }

// ============================================================================================ helpers

const INK = '#0B0B12';
const PAPER = '#FFFFFF';
const TAU = Math.PI * 2;
const H = K.hash01;
const DUST = { fill: '#BCA19B', shade: '#6F5B6B' };          // street dust in the dusk light
const ROCK = ['#6C5C70', '#4A3E52', '#857487'];
const GHOST = duotone('#16323E', '#DDFBFF');                  // Naoya's afterimages
const BACKLIT = duotone('#04080A', '#2B4535');                // Deku against the sun (S13)
const HERO = { hood: 'down', mask: 'down' };

const fr = (t) => Math.floor(t * FPS + 0.5);
/** Frames since an event (0 on the event's own frame; negative before). */
const fIn = (t, t0) => (t0 === undefined ? -999 : fr(t) - fr(t0));
const camAt = (x, y, zoom = 1, rot = 0) => ({ x: x - SW / 2, y: y - SH / 2, zoom, rot });
const mixA = (a, b, u) => a.map((v, i) => lerp(v, b[i], u));
const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const add = (a, d, k = 1) => [a[0] + d[0] * k, a[1] + d[1] * k];
const mixP = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
const unit = (a, b) => { const d = dist(a, b) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; };
const bez = (p0, p1, p2, s) => {
  const a = (1 - s) * (1 - s), b = 2 * s * (1 - s), c = s * s;
  return [a * p0[0] + b * p1[0] + c * p2[0], a * p0[1] + b * p1[1] + c * p2[1]];
};
const bell = (t, t0, a, b) => (t < t0 ? smooth((t - (t0 - a)) / a) : 1 - smooth((t - t0) / b));

/** Catmull-Rom through keyed values [[time, v1, v2, ...]], held at both ends. */
function keyed(keys, t) {
  const n = keys.length;
  if (t <= keys[0][0]) return keys[0].slice(1);
  if (t >= keys[n - 1][0]) return keys[n - 1].slice(1);
  let i = 0;
  while (i < n - 2 && t > keys[i + 1][0]) i++;
  const k0 = keys[Math.max(0, i - 1)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(n - 1, i + 2)];
  const u = (t - k1[0]) / (k2[0] - k1[0]), u2 = u * u, u3 = u2 * u;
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
    if (t < tb) return lerpPose(pa, pb, (e || smooth)((t - ta) / (tb - ta)));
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

/** Deku's torn right sleeve: a ragged slit along the upper arm showing the black under-suit (no skin). k 0..1 opens it. */
function sleeveTear(ctx, A, k, seed = 3) {
  if (!A || !A.forearmR || k <= 0.01) return;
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
  // frayed threads and a lighter cut edge of the green fabric
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#4E7E5C';
  ctx.lineWidth = Math.max(1, L * 0.016);
  ctx.beginPath();
  for (let i = 1; i < m; i += 2) {
    const p = top[i], q = bot[m - i];
    ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0] - nr[0] * w * 0.35 + d[0] * L * 0.03, p[1] - nr[1] * w * 0.35 + d[1] * L * 0.03);
    ctx.moveTo(q[0], q[1]); ctx.lineTo(q[0] + nr[0] * w * 0.3 - d[0] * L * 0.02, q[1] + nr[1] * w * 0.3 - d[1] * L * 0.02);
  }
  ctx.stroke();
  ctx.restore();
}

/** Scraps of torn fabric flying off (x, y) from t0. */
function scraps(ctx, { t, t0, x, y, n = 6, seed = 1, speed = 260, angle = -2.4, spread = 1.4, size = 10, color = '#2F5A3A' }) {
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
    ctx.fillStyle = i % 3 === 0 ? '#1E3B27' : color;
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
    const dir = Math.atan2(p[1] - q[1], p[0] - q[0]);
    FX.gasPuff(ctx, p[0], p[1], { t, t0: tk, dir, seed: seed * 37 + k, size: size * (0.8 + 0.4 * H(seed, k, 3)), n: 7 });
  }
}

/** Screen-space dusk embers and ash drifting over the frame. */
function ash(ctx, t, seed = 2, alpha = 0.85, n = 46) {
  FX.embers(ctx, { t, seed, n, wind: 60, rise: 70, alpha, ash: 0.4 });
}

/** A long single-edged steel blade (chisel tip at `tip`, running back along `ang`), for the S14 close-up. */
function bladeShape(ctx, tip, ang, len, w, { alpha = 1, glintU = null } = {}) {
  const d = [Math.cos(ang), Math.sin(ang)], n = [-d[1], d[0]];
  const P = (u, v) => [tip[0] + d[0] * u + n[0] * v, tip[1] + d[1] * u + n[1] * v];
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.lineJoin = 'round';
  const body = [P(0, -w * 0.5), P(w * 1.6, w * 0.5), P(len, w * 0.5), P(len, -w * 0.5)];
  ctx.beginPath();
  body.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
  ctx.closePath();
  ctx.fillStyle = '#C9D4DE';
  ctx.fill();
  // the bright bevelled edge (lower half) and the spine shadow
  ctx.beginPath();
  [P(0, -w * 0.5), P(w * 1.6, w * 0.5), P(len, w * 0.5), P(len, w * 0.05), P(w * 1.4, w * 0.05)].forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
  ctx.closePath();
  ctx.fillStyle = '#F2F7FC';
  ctx.fill();
  ctx.beginPath();
  [P(w * 0.4, -w * 0.5), P(len, -w * 0.5), P(len, -w * 0.3), P(w * 0.6, -w * 0.3)].forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
  ctx.closePath();
  ctx.fillStyle = '#8D9AA8';
  ctx.fill();
  ctx.beginPath();
  body.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
  ctx.closePath();
  ctx.lineWidth = Math.max(2, w * 0.16);
  ctx.strokeStyle = INK;
  ctx.stroke();
  if (glintU !== null) {
    const g = P(glintU, w * 0.25);
    ctx.globalCompositeOperation = 'lighter';
    K.twinkle(ctx, g[0], g[1], w * 1.8, { rot: 0.2, color: '#FFFFFF', glow: '#DDEBFF' });
  }
  ctx.restore();
}

/** An additive radial glow (sun glare, beam light). */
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

// ============================================================================================ S10
// GO, the downbeat after the silence. Frames 0-5 stay on S09's boulevard with its exact last camera: the falling
// chunk (fsIntro) meets the asphalt on frame 0, so the shot opens on a white impact frame and a negative frame,
// then colour with a flash, a heavy jolt, a dust blast, flying fragments, a shock ring and cracks, the letterbox
// snapping open and Levi's hook (the first zip) streaking over the street. On the second zip it cuts to the
// rooftop (S05's staging): Mikasa launches off the ledge behind Levi's swing, the gas cue blasts her forward,
// and on the afterimage cue Naoya steps away at 24 fps and is gone.

const CAM09 = { x: 68, y: -105, zoom: 1.21 };          // fsIntro's S09 camera on its last frame
const CHUNK09 = { X: 7.0, Z: 17, R: 1.35 };              // where its chunk lands (street metres) and its radius

function s10(g, t, F, P, S) {
  const zipL = cue(P, 'zip', 0) ?? S.t0, zipM = cue(P, 'zip', 1) ?? S.t0 + 0.2;
  if (!reached(t, zipM)) s10Street(g, t, P, S, zipL);
  else s10Roof(g, t, P, S, zipL, zipM);
}

function s10Street(g, t, P, S, zipL) {
  const { ctx } = g;
  const tHit = S.t0, dt = t - tHit;
  const bo = boilOf(t);
  const punch = outCubic(clamp(dt / 0.1));
  const cam0 = { x: CAM09.x + 34 * punch, y: CAM09.y + 26 * punch, zoom: CAM09.zoom * (1 + 0.08 * punch), rot: -0.015 * punch };
  const V = city.view(ctx, 'wide_boulevard', { cam: shaken(cam0, jolt(t, tHit + 2 / FPS, 40, 0.16, 1)), t, seed: 1 });
  const G = V.ground3(CHUNK09.X, CHUNK09.Z);
  const R = CHUNK09.R * (1000 / 1.8) * V.scaleAt(G[1]);
  const deku = [715, 765], baku = [554, 745];
  const sD = V.scaleAt(deku[1]), sB = V.scaleAt(baku[1]);
  const brace = lerpPose(pose('stance'), pose('block'), 0.35 * smooth(dt / 0.1));

  ctx.save();
  V.apply(ctx);
  // the dent and the cracks racing out across the asphalt
  ctx.save();
  ctx.fillStyle = 'rgba(14,9,22,0.7)';
  ctx.beginPath(); ctx.ellipse(G[0], G[1], R * 1.5, R * 0.32, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(2, R * 0.05);
  const grow = outCubic(clamp(dt / 0.08));
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + H(70, i, 1) * 0.5, len = R * (2.2 + 3 * H(70, i, 2)) * grow;
    ctx.beginPath(); ctx.moveTo(G[0], G[1]);
    for (let k = 1; k <= 4; k++) {
      const r = (len * k) / 4, j = (H(70, i, 10 + k) - 0.5) * 0.35;
      ctx.lineTo(G[0] + Math.cos(a + j) * r * 1.4, G[1] + Math.sin(a + j) * r * 0.26);
    }
    ctx.stroke();
  }
  ctx.restore();
  groundRing(ctx, t, tHit, G[0], G[1], R, R * 11, { dur: 0.3, squash: 0.2, width: 16 });
  // the heroes brace against the blast (Deku still hooded from the intro)
  drawFighter(ctx, 'bakugo', brace, { x: baku[0], y: baku[1], scale: sB, t, boil: bo, wind: [-1.4, -0.3], expression: 'grin' });
  const DA = drawFighter(ctx, 'deku', brace, { x: deku[0], y: deku[1], scale: sD, hood: 'up', mask: 'down', t, boil: bo, wind: [-1.4, -0.3], expression: 'determined' });
  if (DA) FX.cowlLightning(ctx, { x: DA.bbox[0], y: DA.bbox[1], w: DA.bbox[2] - DA.bbox[0], h: DA.bbox[3] - DA.bbox[1] }, { t, seed: 6, level: 0.6 });
  // the chunk bursts: fragments, its broken base, the dust blast
  ctx.save();
  ctx.translate(G[0], G[1] - R * 0.2);
  ctx.fillStyle = '#4A3E52'; ctx.strokeStyle = INK; ctx.lineWidth = Math.max(2, R * 0.06); ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(-R * 0.9, R * 0.2); ctx.lineTo(-R * 0.5, -R * 0.35); ctx.lineTo(R * 0.15, -R * 0.2); ctx.lineTo(R * 0.7, -R * 0.45); ctx.lineTo(R, R * 0.2); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.restore();
  dustBurst(ctx, t, tHit, G[0], G[1] - R * 0.3, R * 2.6, { seed: 72, grow: 0.22, life: 1.2, alpha: 0.92, flat: 0.4 });
  dustBurst(ctx, t, tHit + 0.03, G[0] - R * 2.4, G[1], R * 1.5, { seed: 73, grow: 0.25, life: 1.0, alpha: 0.8, flat: 0.6 });
  K.debris(ctx, { seed: 71, t, t0: tHit, x: G[0], y: G[1] - R * 0.4, n: 11, speed: 1100, spread: 2.4, angle: -Math.PI / 2 - 0.1, gravity: 3200, size: R * 0.32, colors: ['#5A4E68', '#B07A6E', '#4A3E52'], ground: G[1] + R * 0.2 });
  // Levi's hook streaking across the street from the rooftops (the first zip)
  FX.odmWire(ctx, 2250, 20, 330, 120, { t, t0: zipL, width: 3.2, seed: 74 });
  ctx.restore();
  V.front(ctx);

  const gS = V.toScreen(G[0], G[1]);
  const f = fIn(t, tHit);
  if (f >= 2) K.concentrationLines(ctx, { cx: gS[0], cy: gS[1] - 40, n: 130, inner: 280, outer: 2400, color: PAPER, alpha: 0.6 * (1 - (f - 2) / 6), seed: 9, boil: f });
  FX.impactFlash(ctx, { t, t0: tHit + 2 / FPS, color: '#FFF1D8', dur: 0.14, alpha: 0.7 });
  ash(ctx, t, 10, 0.8);
  letterbox(ctx, 0.75 * (1 - outCubic(clamp((dt - 1 / FPS) / 0.1))));

  // frames 0-1: the impact strobe (white, then negative)
  const heads = { deku: DA ? V.toScreen(DA.head[0], DA.head[1]) : null };
  impactBW(ctx, t, tHit, { at: [gS[0], gS[1] - 30], seed: 11, frames: 2, neg: [false, true], inner: 180 }, (ink, paper) => {
    V.apply(ctx);
    drawFighter(ctx, 'bakugo', brace, { x: baku[0], y: baku[1], scale: sB, t, silhouette: ink });
    drawFighter(ctx, 'deku', brace, { x: deku[0], y: deku[1], scale: sD, hood: 'up', t, silhouette: ink });
    // the splash of the impact: a jagged ink burst with the chunk at its heart
    ctx.fillStyle = ink;
    ctx.beginPath();
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * TAU, r = R * (i % 2 ? 1.1 : 2.4 + 1.2 * H(75, i, 1));
      const x = G[0] + Math.cos(a) * r * 1.3, y = G[1] - R * 0.5 + Math.sin(a) * r * 0.75;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = paper;
    ctx.beginPath(); ctx.ellipse(G[0], G[1] - R * 0.45, R * 0.75, R * 0.5, -0.3, 0, TAU); ctx.fill();
  });
  drawLines(g, t, P, S, heads);
}

function s10Roof(g, t, P, S, zipL, zipM) {
  const { ctx } = g;
  const T0 = S.t0, u = t - T0;
  const gasT = cue(P, 'gas', 0) ?? T0 + 0.4, aftT = cue(P, 'afterimage', 0) ?? T0 + 0.8;
  const bo = boilOf(t);

  // camera: on the ledge for Mikasa's launch, then a pull-back that tracks left with the swingers
  const c0 = [1190, 545, 1.12, 0], c1 = [1030, 560, 1.03, -0.02], c2 = [840, 525, 1.05, -0.03];
  const uc = t - zipM;
  const cv = uc < 0.42 ? mixA(c0, c1, outCubic(uc / 0.42)) : mixA(c1, c2, smooth((uc - 0.42) / Math.max(0.1, S.t1 - zipM - 0.42)));
  const d = sumJ(jolt(t, zipM, 16, 0.14, 2), jolt(t, gasT, 8, 0.1, 3), jolt(t, aftT, 5, 0.08, 4));
  const V = city.view(ctx, 'rooftops', { cam: shaken(camAt(...cv), d), t, seed: 1 });
  const ly = V.ground;
  const sc = V.scale || 0.36;
  const tank = V.tank || { x: 1560, top: 399, w: 212 };

  // --- Levi launched on the first zip (off screen, during the impact): already swinging out to screen-left
  const launch = pose('odmLaunch'), swing = pose('odmSwing');
  const lFeet = [1120, ly];
  const lP0 = joints('levi', launch, { x: lFeet[0], y: lFeet[1], scale: sc, facing: -1 }).pelvis;
  const lPath = [lP0, [560, 930], [40, 40]];
  const lS = (tt) => { const s = clamp((tt - zipL - 0.05) / 1.55); return 1 - (1 - s) ** 1.6; };
  const lAt = (tt) => bez(lPath[0], lPath[1], lPath[2], lS(tt));
  const lHook = [260, -780];

  // --- Mikasa: launches on the cut (the second zip); the gas burst kicks her along
  const mFeet = [1335, ly];
  const mP0 = joints('mikasa', launch, { x: mFeet[0], y: mFeet[1], scale: sc, facing: -1 }).pelvis;
  const mPath = [mP0, [800, 980], [230, 120]];
  const mS = (tt) => {
    const s = clamp((tt - zipM - 0.06) / 1.4);
    const kick = 0.1 * smooth((tt - gasT) / 0.18) * (1 - s);
    return clamp(1 - (1 - s) ** 1.5 + kick);
  };
  const mAt = (tt) => bez(mPath[0], mPath[1], mPath[2], mS(tt));
  const mHook = [430, -840];
  const nozzleOff = [sc * 70, -sc * 30];

  // --- Naoya: seated on the tank, then 24-fps steps down toward the street
  const nSit = [tank.x + 8, tank.top + 2];
  const nPath = [nSit, [1290, 470], [690, 1190]];
  const steps = t >= aftT ? FX.afterimageSteps(t, aftT, aftT + 0.3, 4, { fps: 24, ease: (v) => v ** 1.6, alpha: 0.7 }) : null;
  const nPose = (us) => (us < 0.14 ? lerpPose(pose('sit'), pose('dash'), us / 0.14) : pose('dash'));

  const dl = t - zipL, dm = t - zipM;
  const lp = lAt(t);
  const LV = { p: lerpPose(launch, swing, smooth((dl - 0.05) / 0.16)), o: { x: lp[0], y: lp[1], anchor: 'pelvis' } };
  const mp = mAt(t);
  const MK = dm < 0.06 ? { p: launch, o: { x: mFeet[0], y: mFeet[1] } } : { p: lerpPose(launch, swing, smooth((dm - 0.06) / 0.16)), o: { x: mp[0], y: mp[1], anchor: 'pelvis' } };
  const wFly = [0.95, -0.25];

  ctx.save();
  V.apply(ctx);
  // the scuffed ledge where Levi kicked off, the gas trails behind the swingers
  dustBurst(ctx, t, zipL, lFeet[0] + 30, ly - 4, 62, { seed: 11, life: 0.9, alpha: 0.7 });
  gasTrail(ctx, t, zipL + 0.04, zipL + 1.6, (tt) => add(lAt(tt), nozzleOff), { seed: 3, size: 0.5 });
  gasTrail(ctx, t, zipM + 0.05, zipM + 1.45, (tt) => add(mAt(tt), nozzleOff), { seed: 5, size: 0.5 });

  // Naoya
  if (!steps) {
    drawFighter(ctx, 'naoya', 'sit', { x: nSit[0], y: nSit[1], anchor: 'pelvis', scale: sc, facing: -1, t, boil: bo, wind: [-0.5, -0.1] });
  } else {
    for (const st of steps) {
      const pp = bez(nPath[0], nPath[1], nPath[2], st.u);
      if (!st.ghost && st.u >= 0.999) continue;
      const o = { x: pp[0], y: pp[1], anchor: 'pelvis', scale: sc, facing: -1, t, boil: bo, wind: [1.1, -0.2] };
      if (st.ghost) {
        drawFighter(ctx, 'naoya', nPose(st.u), { ...o, colors: GHOST, alpha: st.alpha * 0.85 });
        filmFrame(ctx, pp[0], pp[1] - sc * 120, sc * 640, sc * 760, st.alpha * 0.55);
      } else drawFighter(ctx, 'naoya', nPose(st.u), o);
    }
  }

  // Mikasa and Levi, their wires
  const MA = drawFighter(ctx, 'mikasa', MK.p, { ...MK.o, scale: sc, facing: -1, t, boil: bo, wind: wFly });
  const LA = drawFighter(ctx, 'levi', LV.p, { ...LV.o, scale: sc, facing: -1, t, boil: bo, wind: wFly });
  if (LA && LA.wireR) FX.odmWire(ctx, LA.wireR[0], LA.wireR[1], lHook[0], lHook[1], { t, t0: zipL, width: 2.6, seed: 4 });
  if (MA && MA.wireR) FX.odmWire(ctx, MA.wireR[0], MA.wireR[1], mHook[0], mHook[1], { t, t0: zipM, width: 2.6, seed: 6 });
  if (MA && MA.nozzle) FX.gasPuff(ctx, MA.nozzle[0], MA.nozzle[1], { t, t0: gasT, dir: -0.35, seed: 8, size: 1.5 });

  // Mikasa's kick-off: a shock ring, dust and chips off the ledge
  groundRing(ctx, t, zipM, mFeet[0], ly, 30, 360, { dur: 0.32, width: 16 });
  dustBurst(ctx, t, zipM, mFeet[0] + 30, ly - 4, 50, { seed: 12, life: 0.9, alpha: 0.7 });
  K.debris(ctx, { seed: 22, t, t0: zipM, x: mFeet[0], y: ly - 4, n: 9, speed: 650, spread: 1.6, angle: -Math.PI / 2 + 0.35, gravity: 2200, size: 9, colors: ROCK });
  FX.gasPuff(ctx, mFeet[0] + 10, ly - 30, { t, t0: zipM, dir: -0.2, seed: 32, size: 0.7 });
  ctx.restore();
  V.front(ctx);

  K.speedStreaks(ctx, { angle: Math.PI + 0.2, n: 26, color: '#FFFFFF', alpha: 0.3 * bell(t, zipM + 0.25, 0.2, 0.5), seed: 4, t, speed: 2600, w: SW, h: SH, thick: 4 });
  if (fIn(t, aftT) === 0) wash(ctx, '#CFF6FF', 0.16);
  ash(ctx, t, 10, 0.8);
  drawLines(g, t, P, S, { levi: LA ? V.toScreen(LA.head[0], LA.head[1]) : null, mikasa: MA ? V.toScreen(MA.head[0], MA.head[1]) : null });
}

// ============================================================================================ S11
// AP SHOT. Tight on Bakugo as he skids in and plants his feet, raises his arm with the other hand on the wrist and
// the charge gathers; on the beam cue the camera is blown back and up to show the beam lancing into the gap of sky
// between the towers.

function s11(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0, u = t - T0;
  const beamT = cue(P, 'beam', 0) ?? T0 + 0.4;
  const db = t - beamT;
  const bo = boilOf(t);

  const cA = [735, 790, 2.35, -0.06], cB = [742, 782, 2.48, -0.065], cC = [835, 655, 1.68, -0.08], cD = [845, 642, 1.74, -0.085];
  let cv;
  if (db < 0) cv = mixA(cA, cB, smooth(u / Math.max(0.05, beamT - T0)));
  else if (db < 0.34) cv = mixA(cB, cC, outCubic(db / 0.34));
  else cv = mixA(cC, cD, smooth((db - 0.34) / Math.max(0.1, S.t1 - beamT - 0.34)));
  const V = city.view(ctx, 'wide_boulevard', { cam: camAt(...cv), t, seed: 1 });
  const gy = V.ground;
  const sc = V.scaleAt(gy);
  const hB = sc * 1000 * (172 / 180);

  // planting: a skid in from the left, then the recoil of the shot pushes him back a little
  const recoil = db > 0 ? 1 - Math.exp(-db * 10) : 0;
  const bx = lerp(650, 700, outCubic(u / 0.16)) - 14 * recoil;
  const o = { x: bx, y: gy, scale: sc, facing: 1 };
  const theta = lerp(-0.2, -1.12, smooth((u - 0.08) / 0.28));
  const aim = [Math.cos(theta), Math.sin(theta)];
  const base = pose('apShot', { rot: db > 0 ? -0.09 * Math.exp(-db / 0.12) * Math.cos(db * 30) : 0, lean: -0.05 - 0.06 * recoil });
  const J = joints('bakugo', base, o);
  const arm = dist(J.shoulderR, J.elbowR) + dist(J.elbowR, J.wristR);
  let p = reach(base, 'handR', add(J.shoulderR, aim, arm * 0.97), { who: 'bakugo', ...o });
  const J2 = joints('bakugo', p, o);
  p = reach(p, 'handL', mixP(J2.wristR, J2.elbowR, 0.2), { who: 'bakugo', ...o, bend: 1 });
  if (u < 0.14) p = lerpPose(pose('land'), p, outCubic(u / 0.14));
  const expression = db < 0 ? 'grin' : db < 0.7 ? 'shout' : 'grin';
  const wind = db > 0 ? [-0.9 * Math.exp(-db / 0.5) - 0.25, -0.15] : [-0.3, -0.1];

  ctx.save();
  V.apply(ctx);
  // the skid
  dustBurst(ctx, t, T0, bx - 34, gy - 3, hB * 0.2, { seed: 3, grow: 0.22, life: 0.8, alpha: 0.75 });
  K.debris(ctx, { seed: 5, t, t0: T0, x: bx - 10, y: gy - 3, n: 7, speed: 380, spread: 1.0, angle: -2.6, gravity: 1800, size: 5, colors: ROCK, ground: gy });
  // the backblast on the ground
  groundRing(ctx, t, beamT, bx, gy, 20, hB * 1.5, { dur: 0.32, width: 10 });
  dustBurst(ctx, t, beamT, bx - hB * 0.25, gy - 4, hB * 0.26, { seed: 7, grow: 0.3, life: 1.1, alpha: 0.8 });
  const A = drawFighter(ctx, 'bakugo', p, { ...o, t, boil: bo, wind, expression, dirt: 0.12 });
  // the blasts he rode in on, popping on the asphalt behind him as his feet bite
  for (const [ox, oy, sd] of [[-0.42, -0.06, 1], [-0.2, -0.02, 2]]) FX.explosion(ctx, 650 + ox * hB, gy + oy * hB, hB * 0.1, { t, t0: T0 + 0.025 * sd, size: 'pop', seed: 60 + sd, debris: false, flat: 0.5 });
  const palm = add(A.handR, aim, hB * 0.035);
  FX.apBeam(ctx, palm[0], palm[1], palm[0] + aim[0] * 3200, palm[1] + aim[1] * 3200, { t, t0: beamT, width: 36, charge: 0.36, hold: 1.4, fade: 0.3, seed: 11 });
  if (db >= 0 && db < 0.3) K.shockRing(ctx, palm[0], palm[1], lerp(10, hB * 0.9, outCubic(db / 0.3)), { width: 12 * (1 - db / 0.3), alpha: 1 - db / 0.3, halo: 0.3 });
  FX.metalSparks(ctx, palm[0], palm[1], { t, t0: beamT, dir: theta + Math.PI, n: 16, seed: 9, spread: 2.2, speed: 500, size: 0.5 });
  ctx.restore();
  V.front(ctx);

  const pS = V.toScreen(palm[0], palm[1]);
  const fb = fIn(t, beamT);
  if (fb >= 0 && fb < 8) K.concentrationLines(ctx, { cx: pS[0], cy: pS[1], n: 110, inner: 260, outer: 2400, color: INK, alpha: 0.4 * (1 - fb / 8), seed: 5, boil: fb });
  FX.impactFlash(ctx, { t, t0: beamT, color: '#FFE2A8', dur: 0.18, alpha: 0.6 });
  ash(ctx, t, 12, 0.8);
  drawLines(g, t, P, S, {}, { attackAt: { bakugo: [500, 200] } });
}

// ============================================================================================ S12
// Mid-air between the towers. Mikasa swings in; the beam's head races up from below; on the gas cue she jets
// aside and it passes a hair from her trailing legs and scarf, then blows out the corner of the tower behind her
// (impact frame on the explosion cue). Concrete and glass rain down past her on the debris cue.

function s12(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0, u = t - T0;
  const gasT = cue(P, 'gas', 0) ?? T0 + 0.2, boomT = cue(P, 'explode_l', 0) ?? T0 + 0.6, rainT = cue(P, 'debris', 0) ?? T0 + 0.87;
  const bo = boilOf(t);

  // geometry in the fighter plane (sky_between with seed 1: the right-hand tower's left face is at x = 1450)
  const sc = 0.3 * 1.25;
  const camF = (tt) => {
    const m = mAt(tt);
    return [m[0] + 140, m[1] - 30];
  };
  // the beam: from below-left to the tower corner
  const Hc = [1450, 170];
  const B0 = [-220, 1380];
  const bd = unit(B0, Hc), nr = [bd[1], -bd[0]];                  // nr: the up-left side of the beam
  const bLen = dist(B0, Hc);
  const tStart = T0 + 0.02;
  const front = (tt) => add(B0, bd, bLen * clamp((tt - tStart) / (boomT - tStart)));
  // Mikasa: swinging down-right onto the beam's line, then the jet to its up-left side, then away
  const M0 = [600, 560], M1 = add(add(B0, bd, 1140), nr, 6);
  const mAt = (tt) => {
    if (tt < gasT) return mixP(M0, M1, smooth(clamp((tt - T0) / (gasT - T0)) * 0.85 + 0.15 * clamp((tt - T0) / (gasT - T0))));
    const j = outCubic(clamp((tt - gasT) / 0.24));
    const drift = smooth(clamp((tt - gasT - 0.24) / 1.1));
    return [M1[0] + nr[0] * 185 * j - 150 * drift, M1[1] + nr[1] * 185 * j - 40 * drift + 30 * Math.sin(drift * 2.2)];
  };
  const mp = mAt(t);

  // camera: follow Mikasa tight, then the blast pushes it out to show the corner and the debris
  const cTrack = [...camF(Math.min(t, boomT)), 1.38, 0.03];
  const cWide = [1110, 410, 1.0, 0], cEnd = [1075, 465, 1.05, -0.01];
  let cv;
  if (t < boomT) cv = cTrack;
  else if (t < boomT + 0.3) cv = mixA(cTrack, cWide, outCubic((t - boomT) / 0.3));
  else cv = mixA(cWide, cEnd, smooth((t - boomT - 0.3) / Math.max(0.1, S.t1 - boomT - 0.3)));
  const V = city.view(ctx, 'sky_between', { cam: camAt(...cv), t, seed: 1 });

  // Mikasa's pose: swinging, the twist of the dodge, then looking back at the blast
  const swingP = pose('odmSwing');
  const dodgeP = pose('dodge', { air: 1, lift: 120, rot: -0.35 });
  const mPose = poseAt([
    [T0, swingP], [gasT, swingP], [gasT + 0.1, lerpPose(swingP, dodgeP, 0.8), outCubic], [boomT + 0.15, lerpPose(swingP, dodgeP, 0.5)],
    [S.t1, pose('odmSwing', { headTurn: -0.2, lookX: -0.6, rot: -0.15 })],
  ], t);
  const hook = [Hc[0], -330];
  const dB = t - boomT;

  ctx.save();
  V.apply(ctx);
  // the blown-out corner: a ragged dark hole with a glowing rim (after the blast)
  if (dB >= 0) {
    ctx.save();
    ctx.beginPath();
    const n = 12;
    for (let i = 0; i <= n; i++) {
      const a = -Math.PI / 2 + (i / n) * Math.PI;
      const r = 95 * (0.7 + 0.5 * H(4, i, 1)) * clamp(dB / 0.08);
      const x = Hc[0] + Math.cos(a) * r * 1.2, y = Hc[1] + Math.sin(a) * r;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = '#140F1E';
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = FX.rgba('#FF8A2A', 0.85 * Math.exp(-dB / 0.9));
    ctx.stroke();
    ctx.restore();
  }
  // the beam (its head racing up the line until the corner)
  const fp = t < boomT ? front(t) : Hc;
  const holdEnd = boomT + 0.3;
  const bT0 = tStart - 0.2;
  FX.apBeam(ctx, B0[0], B0[1], fp[0], fp[1], { t, t0: bT0, width: 40, charge: 0.05, hold: Math.max(0.1, holdEnd - bT0 - 0.08), fade: 0.28, seed: 12 });
  if (t < boomT && t >= tStart) {
    glow(ctx, fp[0], fp[1], 150, '#FFB13B', 0.8);
    glow(ctx, fp[0], fp[1], 60, '#FFF1B0', 0.9);
  }
  // Mikasa and her wire
  // the scarf streams back on the swing and swings down toward the beam on the jet; after the blast (the switch is
  // under the impact frames) the shock from the corner blows it back to the left, where it reads behind her
  const blastW = reached(t, boomT) ? Math.exp(-(t - boomT) / 0.45) : 0;
  const wind = !reached(t, boomT) ? mixA([-0.8, -0.3], [0.9 * bd[0] + 0.4, 0.9 * bd[1]], smooth((t - gasT) / 0.12))
    : [-0.95 - 0.55 * blastW, -0.25 - 0.15 * blastW];
  const MA = drawFighter(ctx, 'mikasa', mPose, { x: mp[0], y: mp[1], anchor: 'pelvis', scale: sc, facing: 1, t, boil: bo, wind, expression: t < gasT ? 'determined' : 'angry' });
  if (MA && MA.wireR) FX.odmWire(ctx, MA.wireR[0], MA.wireR[1], hook[0], hook[1], { t, t0: T0 - 1, width: 2.6, seed: 3 });
  if (MA && MA.nozzle) {
    const dir = Math.atan2(-nr[1], -nr[0]);
    FX.gasPuff(ctx, MA.nozzle[0], MA.nozzle[1], { t, t0: gasT, dir, seed: 5, size: 1.8 });
    gasTrail(ctx, t, gasT + 0.04, gasT + 0.35, (tt) => add(mAt(tt), [-sc * 60, sc * 40]), { seed: 9, size: 0.6 });
  }
  // the scarf tip singed as the beam passes
  const passT = tStart + (bLen > 0 ? (dist(B0, M1) / bLen) * (boomT - tStart) : 0.3);
  if (MA) FX.metalSparks(ctx, mp[0] + nr[0] * 30 - bd[0] * 30, mp[1] + nr[1] * 30 + 60, { t, t0: passT, dir: Math.atan2(bd[1], bd[0]), n: 10, seed: 6, speed: 380, size: 0.45, spread: 1.0 });

  // the blast at the corner, the falling corner slab, concrete and glass
  FX.explosion(ctx, Hc[0], Hc[1], 210, { t, t0: boomT, size: 'big', seed: 14 });
  if (dB >= 0.04) {
    const dt = dB - 0.04;
    const sx = Hc[0] - 40 - 120 * dt, sy = Hc[1] + 30 + 140 * dt + 0.5 * 1500 * dt * dt, rot = -0.3 - 2.2 * dt;
    ctx.save();
    ctx.translate(sx, sy); ctx.rotate(rot);
    ctx.beginPath();
    ctx.moveTo(-70, -55); ctx.lineTo(60, -62); ctx.lineTo(78, 18); ctx.lineTo(35, 58); ctx.lineTo(-66, 44);
    ctx.closePath();
    ctx.fillStyle = '#3C3352'; ctx.fill();
    ctx.fillStyle = '#2A2340';
    for (const [wx, wy] of [[-40, -30], [0, -32], [40, -30], [-40, 10], [0, 8]]) ctx.fillRect(wx - 12, wy - 10, 22, 18);
    ctx.fillStyle = '#FFB35A';
    ctx.fillRect(28, 0, 22, 18);
    ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-70, -55); ctx.lineTo(60, -62); ctx.lineTo(78, 18); ctx.lineTo(35, 58); ctx.lineTo(-66, 44);
    ctx.closePath(); ctx.stroke();
    ctx.restore();
  }
  K.debris(ctx, { seed: 41, t, t0: boomT, x: Hc[0], y: Hc[1], n: 18, speed: 900, spread: 2.2, angle: -2.5, gravity: 1500, size: 20, colors: ROCK });
  glass(ctx, { t, t0: boomT, x: Hc[0], y: Hc[1], n: 26, seed: 7, speed: 820, spread: 2.6, angle: -2.4, gravity: 1300, size: 12, life: 1.1 });
  K.debris(ctx, { seed: 43, t, t0: rainT, x: Hc[0] - 160, y: Hc[1] - 120, n: 14, speed: 260, spread: 1.3, angle: 2.2, gravity: 1700, size: 16, colors: ROCK });
  glass(ctx, { t, t0: rainT, x: Hc[0] - 120, y: Hc[1] - 80, n: 22, seed: 9, speed: 300, spread: 1.6, angle: 2.3, gravity: 1400, size: 10, life: 0.75 });
  ctx.restore();
  V.front(ctx);

  const hS = V.toScreen(Hc[0], Hc[1]);
  const fb = fIn(t, boomT);
  if (fb >= 2 && fb < 9) K.concentrationLines(ctx, { cx: hS[0], cy: hS[1], n: 120, inner: 320, outer: 2400, color: PAPER, alpha: 0.4 * (1 - (fb - 2) / 7), seed: 8, boil: fb });
  FX.impactFlash(ctx, { t, t0: boomT + 2 / FPS, color: '#FFE6B0', dur: 0.2, alpha: 0.75 });
  ash(ctx, t, 14, 0.7);

  impactBW(ctx, t, boomT, { at: hS, seed: 21, frames: 2, neg: [true, false], inner: 200 }, (ink, paper) => {
    V.apply(ctx);
    ctx.fillStyle = ink;
    ctx.fillRect(Hc[0], -2000, 3000, 5000);
    ctx.lineCap = 'round'; ctx.strokeStyle = ink; ctx.lineWidth = 26;
    ctx.beginPath(); ctx.moveTo(B0[0], B0[1]); ctx.lineTo(Hc[0], Hc[1]); ctx.stroke();
    ctx.fillStyle = paper;
    ctx.beginPath(); ctx.arc(Hc[0], Hc[1], 150, 0, TAU); ctx.fill();
    ctx.lineWidth = 10; ctx.stroke();
    drawFighter(ctx, 'mikasa', mPose, { x: mp[0], y: mp[1], anchor: 'pelvis', scale: sc, facing: 1, t, silhouette: ink });
  });
  drawLines(g, t, P, S, { mikasa: MA ? V.toScreen(MA.head[0], MA.head[1]) : null });
}

// ============================================================================================ S13
// Over Deku's shoulder toward the low sun (the boulevard mirrored so the sun sits screen-right, where the trio
// attack from). Levi fires a hook on the first beat and swings down out of the glare as a silhouette that resolves
// as he nears; the whoosh is his dive; on the crackle Danger Sense spikes around Deku's head with a negative flash.

function s13(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0, u = t - T0;
  const zipT = cue(P, 'zip', 0) ?? T0, whooshT = cue(P, 'whoosh', 0) ?? T0 + 0.8, senseT = cue(P, 'crackle', 0) ?? T0 + 1.0;
  const bo = boilOf(t);

  const zoom = 1.0 + 0.1 * smooth(u / 1.6);
  const d = sumJ(jolt(t, whooshT, 6, 0.12, 2), jolt(t, senseT, 9, 0.1, 3));
  ctx.save();
  ctx.translate(SW, 0);
  ctx.scale(-1, 1);
  const cam = shaken(camAt(960, 500, zoom, 0), [-d[0], d[1]]);
  const V = city.view(ctx, 'wide_boulevard', { cam, t, seed: 1 });
  V.front(ctx);
  const sp = V.toScreen(V.sun[0], V.sun[1]);
  ctx.restore();
  const sun = [SW - sp[0], sp[1]];

  // the glare Levi drops out of
  glow(ctx, sun[0], sun[1], 520, '#FFC77A', 0.55);
  glow(ctx, sun[0], sun[1], 190, '#FFF3D6', 0.85);

  // Levi's dive in screen space: from the sun toward Deku, growing as he nears (ends centre-right, clear of Deku)
  const keys = [
    [zipT, sun[0] + 10, sun[1] - 30], [T0 + 0.35, sun[0] - 70, sun[1] - 15], [whooshT - 0.15, sun[0] - 190, sun[1] + 20],
    [whooshT, sun[0] - 270, sun[1] + 40], [senseT, sun[0] - 380, sun[1] + 70], [S.t1, sun[0] - 520, sun[1] + 140],
  ];
  const [lx, ly] = keyed(keys, t);
  const near = smooth((t - zipT) / (S.t1 - zipT)) ** 1.35;
  const lsc = 0.07 * Math.pow(0.86 / 0.07, near);
  const dive = pose('xSlash', { rot: 0.55 });
  const lPose = poseAt([[T0, pose('odmSwing')], [whooshT - 0.2, pose('odmSwing', { rot: -0.1 })], [whooshT + 0.12, dive, outCubic], [S.t1, pose('xSlash', { rot: 0.7 })]], t);
  const hook = [SW + 240, -260];

  // the motion smear on the dive
  if (t > whooshT) {
    for (let k = 3; k >= 1; k--) {
      const tk = t - k * 0.045;
      const [gx, gy] = keyed(keys, tk);
      const nk = smooth((tk - zipT) / (S.t1 - zipT)) ** 1.35;
      drawFighter(ctx, 'levi', lPose, { x: gx, y: gy, anchor: 'pelvis', scale: 0.07 * Math.pow(0.86 / 0.07, nk), facing: -1, t, colors: duotone('#1A1430', '#FFE9C8'), alpha: 0.22 * (1 - k / 4) });
    }
  }
  const lo = { x: lx, y: ly, anchor: 'pelvis', scale: lsc, facing: -1, t, boil: bo, wind: [1.0, -0.5], light: [1, -0.2], expression: 'focused' };
  const LA = drawFighter(ctx, 'levi', lPose, lo);
  drawFighter(ctx, 'levi', lPose, { ...lo, silhouette: '#1B1226', alpha: 0.9 * (1 - smooth((near - 0.15) / 0.6)) });
  if (LA && LA.wireR) FX.odmWire(ctx, LA.wireR[0], LA.wireR[1], hook[0], hook[1], { t, t0: zipT, width: 1.6 + 2.5 * near, seed: 5, dust: false });
  if (LA && LA.nozzle) gasTrail(ctx, t, zipT + 0.1, S.t1, (tt) => { const [x, y] = keyed(keys, tt); return [x + 10, y + 5]; }, { seed: 7, size: 0.25 + 0.5 * near, every: 0.07 });
  // blade glints catching the sun
  if (LA && LA.bladeR) for (const bl of [LA.bladeR, LA.bladeL]) if (bl) K.twinkle(ctx, bl[1][0], bl[1][1], 14 + 50 * near, { alpha: 0.5 + 0.5 * Math.sin(t * 40 + bl[1][0] * 0.01) ** 2, rot: 0.4 });
  glow(ctx, sun[0] - 20, sun[1], 90, '#FFFFFF', 0.25);

  // Deku in the foreground: his head in profile as a dark silhouette against the glare, a warm rim on the edge
  // facing the sun, Full Cowl crackling; on the sense his eye flares green
  const hx = 215, hy = 870, hr = 300;
  const sense = t >= senseT;
  const fo = { ...HERO, turn: 0.93, tilt: -0.06, look: [1, -0.45], expression: sense ? 'determined' : 'focused', t, boil: bo, wind: [-0.5, -0.15], bust: true };
  drawFace(ctx, 'deku', hx + 7, hy - 4, hr, { ...fo, silhouette: '#FFB27A' });
  const DF = drawFace(ctx, 'deku', hx, hy, hr, { ...fo, colors: BACKLIT, light: [1, -0.25] });
  FX.cowlLightning(ctx, { x: hx - hr * 0.9, y: hy - hr * 1.45, w: hr * 1.9, h: hr * 1.8 }, { t, seed: 9, level: sense ? 0.65 : 0.42, width: 0.55 });
  if (DF && DF.eyeR) {
    const ge = sense ? 1 : 0.35 + 0.15 * Math.sin(t * 9);
    glow(ctx, DF.eyeR[0], DF.eyeR[1], hr * 0.32 * ge, '#5CFF8A', 0.75 * ge);
    K.twinkle(ctx, DF.eyeR[0], DF.eyeR[1], hr * 0.08 * (0.6 + ge), { color: '#E9FFF1', glow: '#5CFF8A', alpha: ge });
  }
  const senseC = [hx + hr * 0.15, hy - hr * 0.45];
  FX.dangerSense(ctx, senseC[0], senseC[1], hr * 0.92, { t, t0: senseT, n: 9, seed: 4 });

  const fw = fIn(t, whooshT);
  if (fw >= 0 && fw < 12) K.concentrationLines(ctx, { cx: lx, cy: ly, n: 90, inner: 160 + 300 * near, outer: 2400, color: '#FFF1D6', alpha: 0.35 * (1 - fw / 12), seed: 6, boil: fw });
  ash(ctx, t, 16, 0.6, 34);

  // Danger Sense: a negative flash of the threat
  impactBW(ctx, t, senseT, { at: [lx, ly], seed: 31, frames: 2, neg: [true, true], inner: 260, n: 40 }, (ink) => {
    drawFighter(ctx, 'levi', lPose, { ...lo, silhouette: ink });
    drawFace(ctx, 'deku', hx, hy, hr, { ...fo, silhouette: ink });
    FX.dangerSense(ctx, senseC[0], senseC[1], hr * 0.92, { t, t0: senseT, n: 9, seed: 4, color: ink, ink: '#0B0B12' });
  });
  drawLines(g, t, P, S, { levi: LA ? LA.head : null, deku: DF ? [hx + hr * 0.4, hy - hr * 0.6] : null });
}

// ============================================================================================ S14
// Slow motion, letterboxed: Deku in close-up leaning back; Levi's blade slides through the frame an inch above
// his face, closest on the slash cue, and a few cut strands of his hair float away. Time runs at ~0.3x for
// everything but the blade's steady crawl.

function s14(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0, u = t - T0;
  const slashT = cue(P, 'slash', 0) ?? T0 + 0.2;
  const ts = T0 + u * 0.3;                         // slowed time for breathing, ink boil and lightning
  const bo = boilOf(ts);

  FX.speedBackground(ctx, { t: ts, angle: Math.PI, colors: ['#1B1433', '#56284E', '#D06A3A'], seed: 7, speed: 700, lines: 0.7 });
  glow(ctx, 1500, 260, 700, '#FF9E5A', 0.35);

  // the face: leaning back, eyes tracking the blade; a slow drift of the head back
  const lean = -0.36 - 0.08 * smooth(u / 0.8);
  const fx = 760 - 30 * smooth(u / 0.8), fy = 640 + 10 * smooth(u / 0.8);
  const FA = drawFace(ctx, 'deku', fx, fy, 300, {
    ...HERO, turn: 0.7, tilt: lean, look: [0.75, -0.75], expression: 'shocked', t: ts, boil: bo, wind: [0.2, -0.35], glowEyes: 0.3, dirt: 0.12,
  });
  FX.cowlLightning(ctx, { x: fx - 330, y: fy - 420, w: 660, h: 760 }, { t: ts, seed: 12, level: 0.3, alpha: 0.55, width: 0.7 });

  // the blade: a steady crawl right to left, its edge an inch above his face at the slash cue
  const eyes = FA && FA.eyes ? FA.eyes : [fx + 120, fy - 40];
  const ang = -0.12;                                // the blade runs back from the tip up-right toward Levi's hand
  const passY = eyes[1] - 175;                      // through the tips of the bangs, just above the brow
  const tipX = (tt) => eyes[0] + 40 - 1150 * (tt - slashT);
  const tipAt = (tt) => [tipX(tt), passY + Math.tan(ang) * (tipX(tt) - eyes[0]) * -1];
  const tip = tipAt(t);
  for (let k = 3; k >= 1; k--) bladeShape(ctx, tipAt(t - k * 0.05), ang, 1700, 44, { alpha: 0.1 * (4 - k) });
  bladeShape(ctx, tip, ang, 1700, 44, { glintU: 150 + 800 * clamp((t - slashT + 0.15) / 0.6) });
  const tip0 = tipAt(slashT);                       // where the tip was on the cue: the trail stays there
  FX.slashArc(ctx, tip0[0] + 600, tip0[1] + 4200, 4200, -Math.PI / 2 + 0.16, -Math.PI / 2 + 0.02, { t, t0: slashT, width: 26, life: 0.5, sweep: 0.2 });

  // cut strands: flicked up and forward off the bangs by the pass, then hanging in the slowed air
  const dS = t - slashT;
  if (dS >= 0) {
    ctx.save();
    ctx.lineCap = 'round';
    const kD = 1 - Math.exp(-dS * 5);               // decelerating drift
    for (let i = 0; i < 7; i++) {
      const x0 = lerp(eyes[0] - 30, eyes[0] + 110, H(3, i, 1)), y0 = passY + 8 + 14 * H(3, i, 2);
      const vx = 10 + 60 * H(3, i, 3), vy = -(70 + 70 * H(3, i, 4));
      const x = x0 + (vx / 5) * kD * 5 * 0.4, y = y0 + (vy / 5) * kD * 5 * 0.4 + 6 * Math.sin(dS * 4 + i);
      const a = H(3, i, 5) * TAU + dS * (H(3, i, 6) - 0.5) * 2.4;
      const L = 60 + 50 * H(3, i, 7);
      const c1 = [x + Math.cos(a + 0.5) * L * 0.6, y + Math.sin(a + 0.5) * L * 0.6], e = [x + Math.cos(a) * L, y + Math.sin(a) * L];
      ctx.globalAlpha = clamp(1.2 - dS / 0.6);
      for (const [col, lw] of [['#BFF2CF', 12], ['#1F3B2C', 8], ['#3E6B4F', 3]]) {
        ctx.strokeStyle = col; ctx.lineWidth = lw;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(c1[0], c1[1], e[0], e[1]); ctx.stroke();
      }
    }
    ctx.restore();
  }
  // dust motes hanging in the slowed air
  FX.embers(ctx, { t: ts, seed: 21, n: 30, wind: 20, rise: 15, alpha: 0.7, ash: 0.6, size: 1.3 });
  wash(ctx, '#1A2440', 0.08);
  letterbox(ctx, 1);
  drawLines(g, t, P, S, { deku: [eyes[0], eyes[1] - 160] });
}

// ============================================================================================ S15
// The exchange, side-on in the street, in three quick cuts (every two beats). Levi is drawn first and Deku's
// gauntlet is placed by IK onto Levi's blade, so every clang is a real contact with sparks on the cue. Deku gives
// ground a step per hit; on the slash Levi's leaping cut slips the guard and tears Deku's sleeve; the last clang
// knocks Deku back in a skid.

// Levi's reverse-grip blades trail along his forearms, so each strike turns the blade out in the hand (ga, the
// rig's blade angle) to bring its edge onto Deku's guard. The contact point is at fraction f from the handle along
// that blade (the rig's bladeR / bladeL anchors on the cue frame, see s15Contact); Levi stands so that it lands
// ~80 px in front of Deku, where the gauntlet meets it on the cue, and the sparks fly from exactly there.
const S15_STRIKES = [
  { cue: ['clang', 0], lp: 'slashA', blade: 'R', ga: 3.14, f: 0.62, hand: 'R', push: 30, dir: -2.4 },
  { cue: ['clang', 1], lp: 'slashB', blade: 'L', ga: -0.8, f: 0.7, hand: 'L', push: 30, dir: -1.9 },
  { cue: ['clang', 2], lp: 'xSlash', blade: 'R', ga: -2.4, f: 0.62, hand: 'R', push: 30, dir: -2.6, o: { air: 0, rot: 0.15 } },
  { cue: ['clang', 3], lp: 'slashA', blade: 'R', ga: 2.4, f: 0.6, hand: 'L', push: 32, dir: -2.1 },
  { cue: ['slash', 0], lp: 'slashC', blade: 'R', ga: 0, f: 0.3, hand: null, push: 26 },
  { cue: ['clang', 4], lp: 'slashA', blade: 'R', ga: 3.14, f: 0.62, hand: 'R', push: 105, dir: -2.3, big: true },
];
const strikePose = (h) => { const p = pose(h.lp, h.o || {}); const k = 'ga' + h.blade; return { ...p, [k]: (p[k] || 0) + h.ga }; };
const S15_LEVI = { scale: 0.3, facing: -1, wind: [0.6, -0.2] };

/** Anchors of a fighter drawn on a 4x4 scratch canvas: never composited, its state reset on every use. */
let SCRATCH = null;
function anchorsOf(g, who, p, o) {
  if (!SCRATCH) SCRATCH = g.createCanvas(4, 4).getContext('2d');
  SCRATCH.save();
  SCRATCH.setTransform(1, 0, 0, 1, 0, 0);
  const a = drawFighter(SCRATCH, who, p, o);
  SCRATCH.restore();
  return a;
}
/** Where a strike's blade meets Deku's guard, relative to Levi's feet: read off the rig's real blade anchors in
 *  the strike pose at the cue frame's time (the pose Levi holds on that frame). Keyed by every input. */
const CONTACT = new Map();
function s15Contact(g, h, tc) {
  const key = `${h.i}|${tc}`;
  let c = CONTACT.get(key);
  if (!c) {
    const a = anchorsOf(g, 'levi', strikePose(h), { x: 0, y: 0, t: tc, ...S15_LEVI });
    const bl = a && a['blade' + h.blade];
    c = bl ? mixP(bl[0], bl[1], h.f) : [-200, -200];
    if (CONTACT.size > 64) CONTACT.clear();
    CONTACT.set(key, c);
  }
  return c;
}

function s15(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0;
  const bo = boilOf(t);
  const hits = S15_STRIKES.map((s, i) => ({ ...s, i, time: cue(P, s.cue[0], s.cue[1]) ?? T0 + 0.4 * i }));
  for (const h of hits) h.rel = h.hand ? s15Contact(g, h, fr(h.time) / FPS) : null;
  const slashT = hits[4].time, lastT = hits[5].time;

  // positions: Deku gives ground at every hit; Levi presses after him
  const xDAt = (tt) => {
    let x = 880;
    for (const h of hits) x -= h.push * smooth((tt - h.time) / (h.big ? 0.3 : 0.12));
    return x;
  };
  const gapKeys = hits.map((h) => [h.time, h.hand ? 80 - h.rel[0] : 205]);
  const xLAt = (tt) => xDAt(tt) + keyed(gapKeys, tt)[0];
  const xD = xDAt(t), xL = xLAt(t);
  const gy = 930, sc = S15_LEVI.scale;
  for (const h of hits) h.at = h.rel ? [xLAt(h.time) + h.rel[0], gy + h.rel[1]] : null;

  // cuts: A (two clangs), B (two clangs, tight dutch), C (the slash and the last clang)
  const cutB = hits[2].time, cutC = slashT;
  let cv;
  if (t < cutB) cv = [xD + 95, 795, 1.95 + 0.12 * smooth((t - T0) / (cutB - T0)), -0.02];
  else if (t < cutC) cv = [xD + 110, 765, 2.85 + 0.1 * smooth((t - cutB) / (cutC - cutB)), 0.075];
  else cv = [xD + 70, 790, 1.62 - 0.04 * smooth((t - cutC) / 0.8), -0.035];
  const d = sumJ(...hits.map((h) => jolt(t, h.time, h.big ? 22 : h.hand ? 10 : 6, h.big ? 0.18 : 0.1, 7 + h.i)));
  const V = city.view(ctx, 'street_side', { cam: shaken(camAt(...cv), d), t, seed: 1 });

  // Levi's pose: ready crouch -> strike (snapped in) -> follow-through -> ready ...
  const ready = lerpPose(pose('bladeStance'), pose('stance'), 0.45);
  const lKeys = [];
  hits.forEach((h, i) => {
    const sp = strikePose(h);
    if (i > 0) lKeys.push([h.time - 0.15, ready]);
    lKeys.push([h.time, sp, i > 0 ? inCubic : smooth]);
    lKeys.push([h.time + 0.1, lerpPose(sp, ready, 0.3), outCubic]);
  });
  lKeys.push([S.t1, pose('bladeStance', { expr: 'neutral' })]);
  const lPose = poseAt(lKeys, t);

  // which hit is live (for the contact)
  let live = null;
  for (const h of hits) if (h.hand && Math.abs(t - h.time) < 0.2) live = h;
  const w = live ? bell(t, live.time, 0.14, 0.16) : 0;
  const tornK = clamp((t - slashT) / 0.08);

  ctx.save();
  V.apply(ctx);
  const LA = drawFighter(ctx, 'levi', lPose, { x: xL, y: gy, ...S15_LEVI, t, boil: bo, expression: t < lastT ? 'focused' : 'neutral' });
  let C = null;
  if (live && LA) {
    const bl = LA['blade' + live.blade];
    if (bl) C = mixP(bl[0], bl[1], live.f);
  }
  // Deku: guard, with the striking hand placed on the blade
  const o = { x: xD, y: gy, scale: sc, facing: 1 };
  const hD = sc * 1000 * (166 / 180);
  const rest = { R: [xD + hD * 0.24, gy - hD * 0.74], L: [xD + hD * 0.3, gy - hD * 0.68] };
  let dp = poseAt([[T0, pose('stance')], [slashT - 0.02, pose('stance')], [slashT + 0.08, lerpPose(pose('stance'), pose('hit', { air: 0, lift: 0 }), 0.6), outCubic],
    [lastT - 0.05, pose('block')], [lastT + 0.12, lerpPose(pose('block'), pose('stagger'), 0.55), outCubic], [S.t1, lerpPose(pose('stance'), pose('block'), 0.4)]], t);
  if (t < slashT - 0.02) {
    for (const sd of ['R', 'L']) {
      const target = live && live.hand === sd && C ? mixP(rest[sd], C, w) : rest[sd];
      dp = reach(dp, 'hand' + sd, target, { who: 'deku', ...o });
    }
  } else if (t > lastT - 0.2 && C) {
    dp = reach(dp, 'handR', mixP(rest.R, C, w), { who: 'deku', ...o });
  }
  const dExpr = t < slashT ? 'focused' : t < lastT ? 'shocked' : t < lastT + 0.25 ? 'hurt' : 'determined';
  const DA = drawFighter(ctx, 'deku', dp, { ...o, ...HERO, t, boil: bo, wind: [-0.6, -0.15], expression: dExpr, dirt: 0.2 + 0.1 * tornK, cape: 'torn' });
  sleeveTear(ctx, DA, tornK, 5);
  cowl(ctx, DA, t, { level: 0.5, seed: 8 });

  // skid dust at each push, sparks and a star flash at each clang
  for (const h of hits) {
    dustBurst(ctx, t, h.time, xDAt(h.time) - 30, gy - 3, h.big ? 44 : 22, { seed: 30 + h.i, grow: 0.25, life: h.big ? 0.9 : 0.5, alpha: 0.7, flat: 0.55 });
    if (!h.hand) continue;
    const at = h.at;
    FX.metalSparks(ctx, at[0], at[1], { t, t0: h.time, dir: h.dir, n: h.big ? 34 : 24, seed: 50 + h.i, spread: 1.9, speed: h.big ? 700 : 520, size: h.big ? 0.7 : 0.55 });
    const fh = fIn(t, h.time);
    if (fh >= 0 && fh < 4) K.twinkle(ctx, at[0], at[1], (h.big ? 70 : 46) * (1 - fh / 5), { rot: 0.3 + h.i, color: '#FFFFFF', glow: '#FFF3B0' });
  }
  // the leaping cut: a white crescent across Deku's arm, and fabric scraps from the tear
  if (DA) {
    const sh = DA.shoulderR, el = DA.forearmR ? DA.forearmR[0] : DA.shoulderR;
    const mid = mixP(sh, el, 0.5);
    FX.slashArc(ctx, mid[0] + 60, mid[1] + 20, 95, -2.4, 0.7, { t, t0: slashT - 0.04, width: 18, life: 0.32 });
    scraps(ctx, { t, t0: slashT, x: mid[0], y: mid[1], n: 7, seed: 9, speed: 240, angle: -2.2, spread: 1.6, size: 6 });
  }
  ctx.restore();
  V.front(ctx);

  for (const h of hits) if (h.hand) FX.impactFlash(ctx, { t, t0: h.time, color: '#FFF6E0', dur: h.big ? 0.16 : 0.1, alpha: h.big ? 0.45 : 0.22 });
  if (t >= cutB && t < cutC) K.speedStreaks(ctx, { angle: Math.PI, n: 18, color: '#FFFFFF', alpha: 0.18, seed: 12, t, speed: 1800, w: SW, h: SH, thick: 3 });
  ash(ctx, t, 18, 0.7);
  // the decisive last clang gets a short impact frame
  const cS = V.toScreen(hits[5].at[0], hits[5].at[1]);
  impactBW(ctx, t, lastT, { at: cS, seed: 41, frames: 2, neg: [false, true], inner: 160 }, (ink) => {
    V.apply(ctx);
    drawFighter(ctx, 'levi', lPose, { x: xL, y: gy, ...S15_LEVI, t, silhouette: ink });
    drawFighter(ctx, 'deku', dp, { ...o, ...HERO, t, silhouette: ink, cape: 'torn' });
  });
  drawLines(g, t, P, S, { deku: DA ? V.toScreen(DA.head[0], DA.head[1]) : null, levi: LA ? V.toScreen(LA.head[0], LA.head[1]) : null });
}

// ============================================================================================ S16
// BLACKWHIP. Wide and side-on: Levi swings away up-right on his wire; Deku's arm snaps forward, the tendrils lash
// out and coil round the wire on the whip crack, and on the crackle he yanks: the wire kinks toward him and Levi is
// jerked out of his arc.

/** The shared geometry of S16-S17: Levi's hook on the facade, Deku's position, where the yank pulls the wire. */
const WIRE = { hook: [1660, 60], deku: [600, 930], pull: [690, 760] };
/** Levi's pelvis in S16, dt s into the shot and dy s after the yank (S17 starts from its last value). */
function s16Levi(dt, dy) {
  const at = (k) => [lerp(1060, 1290, smooth(k / 1.2)), lerp(580, 470, smooth(k / 1.2))];
  if (dy <= 0) return at(dt);
  const c = at(dt - dy), yk = smooth(dy / 0.16), wob = Math.sin(dy * 16) * Math.exp(-dy * 3.5);
  return [c[0] - 150 * yk - 22 * wob, c[1] + 105 * yk + 14 * wob];
}
/** The point on Levi's wire where the tendrils bite, pulled toward Deku by yk (0..1). */
const wireKnot = (lp, yk) => mixP(mixP(add(lp, [8, 4]), WIRE.hook, 0.38), WIRE.pull, 0.22 * yk);

function s16(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0;
  const whipT = cue(P, 'whip', 0) ?? T0 + 0.2, yankT = cue(P, 'crackle', 0) ?? T0 + 0.4;
  const castT = Math.min(whipT - 0.2, T0 + 0.02);
  const bo = boilOf(t);
  const yk = smooth((t - yankT) / 0.16);

  const cv = keyed([[T0, 930, 640, 1.3, 0], [yankT, 905, 650, 1.36, -0.01], [S.t1, 890, 640, 1.52, -0.025]], t);
  const d = jolt(t, yankT, 14, 0.13, 4);
  const V = city.view(ctx, 'street_side', { cam: shaken(camAt(...cv), d), t, seed: 1 });
  const gy = 930, sc = 0.3;

  // Levi's flight: swinging away up-right until the yank arrests and jerks him back down-left
  const lp = s16Levi(t - T0, t - yankT);
  const lPose = poseAt([[T0, pose('odmSwing')], [yankT, pose('odmSwing')], [yankT + 0.12, pose('odmSwing', { rot: 0.6, headTurn: 0.2, lookY: 0.6 }), outCubic],
    [S.t1, pose('odmSwing', { rot: 0.35, headTurn: 0.1, lookY: 0.5 })]], t);

  // Deku: wind-up, the cast on the whip, the yank
  const [dx] = WIRE.deku;
  const dPose = poseAt([[T0, pose('punchWind')], [castT + 0.1, pose('blackwhipCast'), outCubic], [yankT, pose('blackwhipCast')],
    [yankT + 0.16, lerpPose(pose('blackwhipCast'), pose('punchWind', { lean: -0.25 }), 0.75), outCubic], [S.t1, lerpPose(pose('blackwhipCast'), pose('punchWind', { lean: -0.3 }), 0.8)]], t);

  ctx.save();
  V.apply(ctx);
  const LA = drawFighter(ctx, 'levi', lPose, { x: lp[0], y: lp[1], anchor: 'pelvis', scale: sc, facing: -1, t, boil: bo, wind: [-0.7, 0.3], expression: t < yankT ? 'focused' : 'annoyed' });
  const DA = drawFighter(ctx, 'deku', dPose, { x: dx, y: gy, scale: sc, facing: 1, ...HERO, t, boil: bo, wind: [-0.7, -0.2], expression: t < yankT + 0.1 ? 'shout' : 'determined', dirt: 0.3, cape: 'torn' });
  sleeveTear(ctx, DA, 1, 5);
  cowl(ctx, DA, t, { level: t > yankT ? 0.65 : 0.5, seed: 10 });

  // the wire and the point where the tendrils bite
  const hip = LA && LA.wireR ? LA.wireR : lp;
  const H0 = WIRE.hook;
  const W = wireKnot(lp, yk);
  if (t < whipT) FX.odmWire(ctx, hip[0], hip[1], H0[0], H0[1], { t, t0: T0 - 1, width: 3.2, seed: 2 });
  else {
    ctx.save();
    ctx.strokeStyle = '#18181E'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(hip[0], hip[1]); ctx.lineTo(W[0], W[1]); ctx.lineTo(H0[0], H0[1]); ctx.stroke();
    ctx.restore();
  }
  // the tendrils: from the forearm, arcing up to the wire, coiling round it
  if (DA && DA.forearmR) {
    const f0 = DA.forearmR[1];
    const mid = [lerp(f0[0], W[0], 0.5), lerp(f0[1], W[1], 0.5) - 90 * (1 - yk) + 20 * yk];
    FX.blackwhip(ctx, [f0, mid, W], { t, t0: castT, seed: 21, width: 20, strands: 4, crackle: t > yankT ? 1.6 : 1, wrap: { x: W[0] - 16, y: W[1] - 24, w: 32, h: 48, coils: 3 } });
  }
  dustBurst(ctx, t, yankT, dx - 20, gy - 3, 28, { seed: 12, grow: 0.25, life: 0.7, alpha: 0.7, flat: 0.55 });
  ctx.restore();
  V.front(ctx);

  FX.impactFlash(ctx, { t, t0: whipT, color: '#C8FFD9', dur: 0.12, alpha: 0.25 });
  K.speedStreaks(ctx, { angle: Math.PI - 0.6, n: 22, color: '#FFFFFF', alpha: 0.3 * bell(t, yankT + 0.05, 0.05, 0.35), seed: 18, t, speed: 2400, w: SW, h: SH, thick: 3 });
  ash(ctx, t, 20, 0.75);
  drawLines(g, t, P, S, {}, { attackAt: { deku: [640, 220] } });
}

// ============================================================================================ S17
// Still hauled toward Deku, Levi calmly cuts his own wire on the slash cue (the hook end whips away, the held end
// drops slack), spins free on the whoosh in a whirl of blade arcs, arcs over and lands crouched on top of a lamp
// post on the land cue. "Tch."

function s17(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0;
  const cutT = cue(P, 'slash', 0) ?? T0 + 0.2, spinT = cue(P, 'whoosh', 0) ?? T0 + 0.4, landT = cue(P, 'land', 0) ?? T0 + 1.2;
  const bo = boilOf(t);
  const gy = 930, sc = 0.3;
  const lamp = { x: 1560, h: 640 };
  const lampTop = [lamp.x, gy - lamp.h];

  // Levi's path: hanging where S16 left him, a small drop as the wire goes, the spin up and over onto the lamp
  const hang = s16Levi(1.6, 1.2);                   // where S16 leaves him
  const perch = pose('perch');
  const pj = joints('levi', perch, { x: lampTop[0], y: lampTop[1], scale: sc, facing: -1 });
  const land = pj.pelvis;
  let lp;
  if (t < cutT) lp = [hang[0] - 18 * smooth((t - T0) / 0.2), hang[1] + 8 * smooth((t - T0) / 0.2)];
  else if (t < spinT) lp = [hang[0] - 18, hang[1] + 8 + 40 * ((t - cutT) / (spinT - cutT)) ** 2];
  else {
    const s = clamp((t - spinT) / (landT - spinT));
    lp = bez([hang[0] - 18, hang[1] + 48], [1330, 70], land, 1 - (1 - s) ** 1.4);
  }
  const spinK = clamp((t - spinT) / 0.42);
  const lPose = t >= landT ? perch
    : t >= spinT ? lerpPose(pose('spin', { rot: 1.45 - TAU * outCubic(spinK) }), pose('perch', { air: 1, lift: 140 }), smooth((t - spinT - 0.42) / 0.3))
    : poseAt([[T0, pose('odmSwing', { rot: 0.35, headTurn: 0.1, lookY: 0.5 })], [cutT, pose('slashA', { air: 1, lift: 100 }), inCubic], [spinT, pose('slashC')]], t);
  const after = t - landT;
  const settle = after > 0 ? Math.exp(-after * 9) * Math.cos(after * 30) : 0;

  // camera: on Levi, following the arc up, settling low on the lamp post
  const cv = keyed([[T0, 1020, 600, 1.45, 0], [spinT, 1080, 560, 1.45, 0], [landT - 0.15, 1420, 360, 1.58, 0.02], [landT, 1450, 340, 1.66, 0.02], [S.t1, 1465, 330, 1.75, 0.02]], t);
  const V = city.view(ctx, 'street_side', { cam: camAt(...cv), t, seed: 1 });

  ctx.save();
  V.apply(ctx);
  // the lamp post (in the fighter plane), wobbling from the landing
  const top = city.lampPost(ctx, lamp.x, gy, lamp.h, { dir: -1, bend: 0.05 * settle, lit: true });
  // Deku, still holding the tendrils, staggers as the tension goes
  const rel = smooth((t - cutT) / 0.25);
  const dPose = lerpPose(lerpPose(pose('blackwhipCast'), pose('punchWind', { lean: -0.3 }), 0.8), pose('stagger'), 0.5 * rel);
  const DA = drawFighter(ctx, 'deku', dPose, { x: WIRE.deku[0], y: gy, scale: sc, facing: 1, ...HERO, t, boil: bo, wind: [-0.6, -0.2], expression: 'determined', dirt: 0.3, cape: 'torn' });
  sleeveTear(ctx, DA, 1, 5);
  cowl(ctx, DA, t, { level: 0.5, seed: 10 });

  // spin trails
  if (t >= spinT && t < landT) {
    FX.slashArc(ctx, lp[0], lp[1], 120, -0.5, -0.5 + 3.4, { t, t0: spinT + 0.02, width: 22, life: 0.35 });
    FX.slashArc(ctx, lp[0], lp[1], 105, 2.6, 2.6 + 3.4, { t, t0: spinT + 0.16, width: 18, life: 0.32 });
  }
  const lo = t >= landT ? { x: lampTop[0], y: lampTop[1] + 4 * settle } : { x: lp[0], y: lp[1], anchor: 'pelvis' };
  const LA = drawFighter(ctx, 'levi', lPose, { ...lo, scale: sc, facing: -1, t, boil: bo, wind: t < landT ? [-0.6, 0.6] : [-0.5, -0.1], expression: t < landT + 0.05 ? 'neutral' : 'annoyed' });

  // the wire: whole until the cut; then the hook end whips up and away, the held end falls slack toward Deku
  const H0 = WIRE.hook;
  const hand = DA ? DA.handR : [WIRE.deku[0] + 60, gy - 180];
  const hip = LA && LA.wireR ? LA.wireR : lp;
  const W = wireKnot(hang, 1);                       // held by the tendrils: it stays put, then drops slack
  ctx.save();
  ctx.strokeStyle = '#18181E'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
  if (t < cutT) {
    ctx.beginPath(); ctx.moveTo(hip[0], hip[1]); ctx.lineTo(W[0], W[1]); ctx.lineTo(H0[0], H0[1]); ctx.stroke();
  } else {
    const k = clamp((t - cutT) / 0.5);
    const cut = [hip[0] - 10, hip[1] - 10];
    const free = [lerp(cut[0], H0[0] - 80, outCubic(k)), lerp(cut[1], H0[1] + 260, outCubic(k)) + 60 * Math.sin(k * 7) * (1 - k)];
    ctx.beginPath(); ctx.moveTo(H0[0], H0[1]); ctx.quadraticCurveTo(lerp(H0[0], free[0], 0.5) + 40, lerp(H0[1], free[1], 0.5) + 60 * k, free[0], free[1]); ctx.stroke();
    const sag = [W[0] - 70 * k, W[1] + 160 * k];
    ctx.beginPath(); ctx.moveTo(sag[0], sag[1]); ctx.quadraticCurveTo(lerp(sag[0], cut[0], 0.5), lerp(sag[1], cut[1], 0.5) + 120 * k, lerp(cut[0], sag[0], 0.4 * k), lerp(cut[1], sag[1] + 200, k)); ctx.stroke();
  }
  ctx.restore();
  if (DA && DA.forearmR) {
    const f0 = DA.forearmR[1];
    const Wp = t < cutT ? W : [W[0] - 70 * clamp((t - cutT) / 0.5), W[1] + 160 * clamp((t - cutT) / 0.5)];
    const mid = [lerp(f0[0], Wp[0], 0.5), lerp(f0[1], Wp[1], 0.5) + 25 + 60 * rel];
    FX.blackwhip(ctx, [f0, mid, Wp], { t, t0: T0 - 1, seed: 21, width: 20, strands: 4, crackle: 1 - 0.6 * rel, alpha: 0.92 - 0.25 * rel, wrap: { x: Wp[0] - 16, y: Wp[1] - 24, w: 32, h: 48, coils: 3, u: 1 } });
  }
  // the cut: a short crescent at the wire by his hip, and a spark
  FX.slashArc(ctx, hip[0] + 30, hip[1] - 30, 70, -2.6, -0.2, { t, t0: cutT, width: 14, life: 0.3 });
  FX.metalSparks(ctx, hip[0], hip[1] - 10, { t, t0: cutT, dir: -1.2, n: 10, seed: 3, speed: 300, size: 0.4 });
  // the landing on the lamp: sparks off the metal, a puff of grit
  FX.metalSparks(ctx, top ? lampTop[0] : lampTop[0], lampTop[1], { t, t0: landT, dir: -Math.PI / 2, n: 18, seed: 5, spread: 2.6, speed: 420, size: 0.5 });
  dustBurst(ctx, t, landT, lampTop[0] + 6, lampTop[1] + 8, 20, { seed: 14, grow: 0.15, life: 0.5, alpha: 0.6, flat: 0.7 });
  groundRing(ctx, t, landT, lampTop[0], lampTop[1] + 2, 10, 110, { dur: 0.25, squash: 0.35, width: 8 });
  ctx.restore();
  V.front(ctx);

  if (t >= spinT && t < landT - 0.1) K.speedStreaks(ctx, { angle: -0.7, n: 20, color: '#FFFFFF', alpha: 0.22, seed: 16, t, speed: 2200, w: SW, h: SH, thick: 3 });
  ash(ctx, t, 22, 0.75);
  const head = LA ? V.toScreen(LA.head[0], LA.head[1]) : null;
  drawLines(g, t, P, S, { levi: head });
}
