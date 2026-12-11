// fsCounterA: shots S41-S50 of "Deku & Bakugo vs Levi, Mikasa & Naoya" (treatments/fight-vs.md): the counter, a
// seesaw inside the smoke (smoke_street plus the smokescreen), then out in the cleared street.
//   S41 Inside the smoke: Levi drifts at the top of a blind swing while Mikasa crosses behind him; his hook flies into
//       the murk on `zip`, nothing bites, and it falls back on a slack wire; a gas burst on `gas`. "Smoke... tch."
//   S42 Danger Sense: Deku's eyes flare on `crackle`; a negative flash cuts to his sense of the street, grey-black,
//       with the three opponents as glowing white outlines pinging on the beats, locking onto Mikasa.
//   S43 Blackwhip lashes out of the murk and snaps around Mikasa's ankle mid-swing on `whip`; her swing is arrested.
//   S44 Deku hauls her over and down onto a parked box truck (`crash`, impact frame, the roof caves in); her blades
//       skitter off and clatter on the asphalt on `clang`.
//   S45 Levi bursts out of the smoke behind Deku on `whoosh`, cuts an X across his back on the two `slash`es (the
//       cape shreds), and kicks him into a stumble on `thud`, then flips back into the murk.
//   S46 Naoya steps in at 24 fps; Danger Sense; Deku spins and flicks: DELAWARE SMASH (`smash_m`, impact frame).
//       Naoya is blasted up out of the smoke and slams into the rooftop billboard on `crash` (S54's dent).
//   S47 Bakugo in the smoke: "Clear!", and on `explode_m` he spins in a ring of blasts whose shock ring tears the smoke
//       away from the street, revealing Levi in mid-air; on `whoosh` the camera tilts up after him.
//   S48 Bakugo points his palm at Levi: STUN GRENADE, a blinding white flash on `flash`.
//   S49 Blind (eyes squeezed shut) Levi still slashes: his blade bites Bakugo's right gauntlet on `clang` (impact
//       frame): the gauntlet cracks, Levi's right blade snaps, and the crack spits sparks on `spark`.
//   S50 CLUSTER: pops climb to Levi on the three `explode_s`, two blasts on `explode_m` (the second, an impact frame,
//       on his gas tank); the tank sputters on `gas`, he drops, hits the street on `thud`, rolls, ends on one knee.
// Costume states: Deku's cape 'torn' until S45's first slash, 'shredded' after; Bakugo's gauntletR 'cracked' from
// S49's clang; Levi's right blade broken from S49's clang, the left from S50's second blast; Mikasa loses her blades
// in S44; Naoya's sleeves torn (since S26).
// Pure: every frame is a function of (t, P, S); randomness from seeded hashes; all words come from drawLines.

import { drawFighter, drawFace, pose, lerpPose, reach, joints, duotone } from './lib/anime/fighters.mjs';
import * as FX from './lib/anime/fx.mjs';
import * as city from './lib/anime/city.mjs';
import {
  SW, SH, FPS, clamp, lerp, smooth, outCubic, inCubic, inOut, boilOf, reached, cue, pulse, shake, wash, drawLines,
} from './lib/anime/shotkit.mjs';
import * as K from './lib/amkit.mjs';

export const meta = { type: 'fight', budgetMs: 300 };
export const defaults = {};

const SHOTS = { S41: s41, S42: s42, S43: s43, S44: s44, S45: s45, S46: s46, S47: s47, S48: s48, S49: s49, S50: s50 };
export function draw(g, t, F, P, S) { const f = SHOTS[P.shot]; if (f) f(g, t, F, P, S); }

// ============================================================================================ helpers

const INK = '#0B0B12';
const PAPER = '#FFFFFF';
const TAU = Math.PI * 2;
const H = K.hash01;
const CITY = 1;
const DUST = { fill: '#BCA19B', shade: '#6F5B6B' };          // street dust in the dusk light
const MURK_DUST = { fill: '#6E6170', shade: '#3A3340' };     // dust kicked up inside the smoke
const ROCK = ['#6C5C70', '#4A3E52', '#857487'];
const METAL = ['#B9B2BA', '#6E6880', '#3E5276'];
const PANEL = ['#7E6E86', '#3E6A78'];                        // billboard shards (as in fsCounterB)
const GHOST = duotone('#16323E', '#DDFBFF');                  // Naoya's afterimages
const XDARK = duotone('#060608', '#2C2C34');
const GHOST_SMEAR = duotone('#2A2436', '#C9C0D8');              // smear frames on fast moves
/** Danger Sense x-ray: every fill near-black, every ink line white. */
const XRAY = (hex, key) => (key === 'ink' || /Line$/.test(key) ? '#FFFFFF' : XDARK(hex));

// costume states
const DEKU = { hood: 'down', mask: 'down' };
const BAKU = { mask: true };
const NAOYA = { sleeves: 'torn' };

const fr = (t) => Math.floor(t * FPS + 0.5);
/** Frames since an event (0 on the event's own frame; negative before). */
const fIn = (t, t0) => (t0 === undefined ? -999 : fr(t) - fr(t0));
/** A camera that centres the fighter-plane point (x, y). */
const camAt = (x, y, zoom = 1, rot = 0) => ({ x: x - SW / 2, y: y - SH / 2, zoom, rot });
const mixP = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
const add = (a, d, k = 1) => [a[0] + d[0] * k, a[1] + d[1] * k];
const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const unit = (a, b) => { const d = dist(a, b); return d > 1e-6 ? [(b[0] - a[0]) / d, (b[1] - a[1]) / d] : [1, 0]; };
const okP = (p) => !!p && Number.isFinite(p[0]) && Number.isFinite(p[1]);
const fract = (x) => x - Math.floor(x);
const bell = (t, t0, a, b) => (t < t0 ? smooth((t - (t0 - a)) / a) : 1 - smooth((t - t0) / b));
const bez = (p0, p1, p2, s) => {
  const a = (1 - s) * (1 - s), b = 2 * s * (1 - s), c = s * s;
  return [a * p0[0] + b * p1[0] + c * p2[0], a * p0[1] + b * p1[1] + c * p2[1]];
};
/** Body rotation (pose.rot) that lays a figure's feet-to-head axis along the unit vector ax. */
const rotAlong = (ax, facing) => Math.atan2(facing * ax[0], -ax[1]);

/** Catmull-Rom through keyed values [[time, v1, v2, ...]], held at both ends. */
function keyed(keys, t) {
  const n = keys.length;
  if (t <= keys[0][0]) return keys[0].slice(1);
  if (t >= keys[n - 1][0]) return keys[n - 1].slice(1);
  let i = 0;
  while (i < n - 2 && t > keys[i + 1][0]) i++;
  const k0 = keys[Math.max(0, i - 1)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(n - 1, i + 2)];
  const span = k2[0] - k1[0];
  const u = span > 1e-9 ? (t - k1[0]) / span : 1, u2 = u * u, u3 = u2 * u;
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
function cowl(ctx, A, t, { level = 0.45, seed = 5, alpha = 1 } = {}) {
  if (!A) return;
  const pts = [A.head, A.chest, A.pelvis, A.handR, A.handL, A.kneeR, A.kneeL, A.footR, A.footL, A.shoulderR, A.shoulderL];
  if (A.forearmR) pts.push(A.forearmR[0]);
  if (A.forearmL) pts.push(A.forearmL[0]);
  FX.cowlLightning(ctx, pts.filter(okP), { t, seed, level, alpha });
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

/** A burst of dust at (x, y): grows over `grow` s and fades by `life` s. */
function dustBurst(ctx, t, t0, x, y, r, { seed = 1, grow = 0.35, life = 1.1, alpha = 0.95, flat = 0.45, col = DUST } = {}) {
  const dt = t - t0;
  if (t0 === undefined || dt < 0 || dt > life) return;
  const rr = r * (0.45 + 0.75 * outCubic(dt / grow));
  K.dustCloud(ctx, x, y, rr, {
    seed, t, fill: col.fill, shade: col.shade, outline: '#3A2E40', lineW: Math.max(1.2, rr * 0.03),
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

/** A thin stroked ring (pings, air rings). */
function ring(ctx, x, y, r, w, alpha, color = '#FFFFFF', squash = 1) {
  if (alpha <= 0.01 || r <= 1 || w <= 0.2) return;
  ctx.save();
  ctx.globalAlpha *= clamp(alpha);
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * squash, 0, 0, TAU);
  ctx.stroke();
  ctx.restore();
}

/** A gas trail: puffs spawned every `every` s from tA to tB at nozzleAt(time), each blowing against the motion. */
function gasTrail(ctx, t, tA, tB, nozzleAt, { every = 0.05, seed = 1, size = 0.5 } = {}) {
  for (let k = 0; k < 60; k++) {
    const tk = tA + k * every;
    if (tk > tB || tk > t + 1e-6) break;
    if (t - tk > 0.8) continue;
    const p = nozzleAt(tk), q = nozzleAt(tk + 0.02);
    if (!okP(p) || !okP(q)) continue;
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

/** Scraps of torn fabric flying off (x, y) from t0. */
function scraps(ctx, { t, t0, x, y, n = 6, seed = 1, speed = 260, angle = -2.4, spread = 1.4, size = 10, colors = ['#2B2A26', '#1A1916'] }) {
  const dt = t - t0;
  if (t0 === undefined || dt < 0 || dt > 1.2) return;
  ctx.save();
  ctx.globalAlpha *= clamp((1.2 - dt) / 0.4);
  ctx.lineJoin = 'round';
  for (let i = 0; i < n; i++) {
    const a = angle + (H(seed, i, 1) - 0.5) * spread, sp = speed * (0.4 + 0.6 * H(seed, i, 2));
    const drag = (1 - Math.exp(-dt * 3)) / 3;
    const px = x + Math.cos(a) * sp * drag, py = y + Math.sin(a) * sp * drag + 220 * dt * dt;
    const r = size * (0.6 + 0.8 * H(seed, i, 3)), rot = H(seed, i, 4) * TAU + 9 * dt * (H(seed, i, 5) - 0.5);
    ctx.save();
    ctx.translate(px, py); ctx.rotate(rot);
    ctx.beginPath();
    ctx.moveTo(-r, -r * 0.3); ctx.lineTo(r * 0.8, -r * 0.55); ctx.lineTo(r, r * 0.2); ctx.lineTo(r * 0.1, r * 0.35); ctx.lineTo(-r * 0.3, r * 0.5);
    ctx.closePath();
    ctx.fillStyle = colors[i % colors.length];
    ctx.fill();
    ctx.lineWidth = Math.max(1, r * 0.16); ctx.strokeStyle = INK; ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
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

/** A thin dark wire from a to b sagging by `sag` px (a quadratic curve), with a faint steel glint. */
function wire(ctx, a, b, sag = 0, { width = 3, alpha = 1 } = {}) {
  if (!okP(a) || !okP(b) || alpha <= 0.01) return;
  const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + sag * 2];
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#18181E'; ctx.lineWidth = width;
  ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(m[0], m[1], b[0], b[1]); ctx.stroke();
  ctx.strokeStyle = 'rgba(214,224,236,0.4)'; ctx.lineWidth = Math.max(0.8, width * 0.33);
  ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(m[0], m[1], b[0], b[1]); ctx.stroke();
  ctx.restore();
}

/** A grapple hook at (x, y) pointing along ang, s px long: a steel spike and two curled claws. */
function hookClaw(ctx, x, y, ang, s, alpha = 1) {
  if (!Number.isFinite(x) || !Number.isFinite(y) || alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y); ctx.rotate(ang);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-s * 0.12, -s * 0.12); ctx.quadraticCurveTo(-s * 0.15, -s * 0.5, -s * 0.5, -s * 0.52);
  ctx.moveTo(-s * 0.12, s * 0.12); ctx.quadraticCurveTo(-s * 0.15, s * 0.5, -s * 0.5, s * 0.52);
  ctx.lineWidth = Math.max(2.5, s * 0.16); ctx.strokeStyle = INK; ctx.stroke();
  ctx.lineWidth = Math.max(1, s * 0.06); ctx.strokeStyle = '#AEB9C4'; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(s * 0.6, 0); ctx.lineTo(-s * 0.15, -s * 0.17); ctx.lineTo(-s * 0.42, 0); ctx.lineTo(-s * 0.15, s * 0.17); ctx.closePath();
  ctx.fillStyle = '#8C9AA6'; ctx.fill();
  ctx.lineWidth = Math.max(1.5, s * 0.08); ctx.strokeStyle = INK; ctx.stroke();
  ctx.fillStyle = '#E8F0F8';
  ctx.beginPath(); ctx.moveTo(s * 0.5, -s * 0.02); ctx.lineTo(-s * 0.05, -s * 0.1); ctx.lineTo(-s * 0.05, -s * 0.03); ctx.closePath(); ctx.fill();
  ctx.restore();
}

/** A loose ODM blade centred at (x, y) along ang (tip toward +ang), len x w px; broken = a snapped jagged half. */
function looseBlade(ctx, x, y, ang, len, w, { alpha = 1, broken = false, glint = 0 } = {}) {
  if (!Number.isFinite(x) || !Number.isFinite(y) || alpha <= 0.01) return;
  const d = [Math.cos(ang), Math.sin(ang)], n = [-d[1], d[0]];
  const P = (u, v) => [x + d[0] * u + n[0] * v, y + d[1] * u + n[1] * v];
  const a = -len / 2, b = len / 2;
  const body = broken
    ? [P(a, -w / 2), P(b - w * 0.9, -w / 2), P(b - w * 0.3, -w * 0.05), P(b, w * 0.25), P(b - w * 0.6, w / 2), P(a, w / 2)]
    : [P(a, -w / 2), P(b - w * 1.8, -w / 2), P(b, w / 2), P(a, w / 2)];
  const path = (pts) => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); };
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.lineJoin = 'round';
  path(body); ctx.fillStyle = '#C9D4DE'; ctx.fill();
  path([P(a, w * 0.05), P(b - (broken ? w * 0.6 : 0), w * 0.05), P(b - (broken ? w * 0.6 : 0), w / 2), P(a, w / 2)]);
  ctx.fillStyle = '#F2F7FC'; ctx.fill();
  path(body); ctx.lineWidth = Math.max(1.5, w * 0.18); ctx.strokeStyle = INK; ctx.stroke();
  // the tang stub
  path([P(a - w * 1.1, -w * 0.32), P(a, -w * 0.32), P(a, w * 0.32), P(a - w * 1.1, w * 0.32)]);
  ctx.fillStyle = '#3A3444'; ctx.fill(); ctx.stroke();
  if (glint > 0.01) {
    const q = P(len * 0.15, w * 0.2);
    ctx.globalCompositeOperation = 'lighter';
    K.twinkle(ctx, q[0], q[1], w * 3.2 * glint, { rot: 0.3, color: '#FFFFFF', glow: '#DDEBFF' });
  }
  ctx.restore();
}

// ------------------------------------------------------------------------------------------- smoke

const SMK = ['#141217', '#29242D', '#3A3340', '#5A4E5C'];

/** The smokescreen filling the street (fighter plane): fully grown (S40) and rolling. */
function smokeMass(ctx, t, { cx = 960, cy = 560, w = 3000, h = 1400, seed = 1, density = 0.85, alpha = 1 } = {}) {
  FX.smokescreen(ctx, { t, t0: t - 3, cx, cy, w, h, seed, density, alpha });
}

/**
 * Drifting bands of smoke over the box (x, y, w, h): soft cloud rows of overlapping puffs filled once (so overlaps
 * never stack) at `alpha`, with a lit rim on top and a dark underside; they drift along x at ~speed px/s and wrap.
 */
function wisps(ctx, t, { seed = 1, n = 8, x = -200, y = 0, w = 2320, h = 1080, r = [140, 300], alpha = 0.55, speed = 30, body = SMK[1], lit = SMK[3], dark = SMK[0] } = {}) {
  if (alpha <= 0.01) return;
  const C = [];
  for (let i = 0; i < n; i++) {
    const rr = lerp(r[0], r[1], H(seed, i, 1));
    const span = w + 4 * rr;
    const v = speed * (0.6 + 0.8 * H(seed, i, 3));
    const px = x - 2 * rr + fract(H(seed, i, 2) + (t * v) / span) * span;
    const py = y + H(seed, i, 4) * h + Math.sin(t * 0.6 + i * 2.3) * rr * 0.06;
    for (let j = 0; j < 4; j++) {
      const ox = (j - 1.3) * rr * 0.72, oy = (j % 2 ? -0.18 : 0.08) * rr + S01(seed, i * 4 + j) * rr * 0.1;
      const cr = rr * (j === 1 || j === 2 ? 0.78 : 0.56) * (1 + 0.05 * Math.sin(t * 1.1 + i * 1.7 + j));
      C.push([px + ox, py + oy, cr]);
    }
  }
  ctx.save();
  ctx.globalAlpha *= clamp(alpha);
  ctx.fillStyle = body;
  ctx.beginPath();
  for (const [cx, cy, cr] of C) { ctx.moveTo(cx + cr, cy); ctx.arc(cx, cy, cr, 0, TAU); }
  ctx.fill();
  ctx.lineCap = 'round';
  ctx.strokeStyle = lit;
  ctx.lineWidth = 5;
  ctx.beginPath();
  for (const [cx, cy, cr] of C) { const a0 = -2.5, a1 = -1.1; ctx.moveTo(cx + Math.cos(a0) * cr * 0.9, cy + Math.sin(a0) * cr * 0.9); ctx.arc(cx, cy, cr * 0.9, a0, a1); }
  ctx.stroke();
  ctx.strokeStyle = dark;
  ctx.lineWidth = 6;
  ctx.beginPath();
  for (const [cx, cy, cr] of C) { const a0 = 0.5, a1 = 2.0; ctx.moveTo(cx + Math.cos(a0) * cr * 0.88, cy + Math.sin(a0) * cr * 0.88); ctx.arc(cx, cy, cr * 0.88, a0, a1); }
  ctx.stroke();
  ctx.restore();
}
const S01 = (seed, i) => H(seed, i, 77) * 2 - 1;

/** Inside the smoke: a dark violet veil and a heavy vignette (screen space). */
function murk(ctx, a = 1) {
  wash(ctx, '#1A1420', 0.14 * a);
  const gr = ctx.createRadialGradient(SW / 2, SH / 2, 320, SW / 2, SH / 2, 1180);
  gr.addColorStop(0, 'rgba(12,9,16,0)');
  gr.addColorStop(1, FX.rgba('#0C0910', 0.7 * a));
  ctx.save();
  ctx.fillStyle = gr;
  ctx.fillRect(-10, -10, SW + 20, SH + 20);
  ctx.restore();
}

/** Fires glowing orange through the smoke (fighter plane), flickering. */
function fireGlows(ctx, t, pts, alpha = 1) {
  for (let i = 0; i < pts.length; i++) {
    const [x, y, r] = pts[i];
    const fl = 0.75 + 0.15 * Math.sin(t * 13 + i * 2.1) + 0.1 * Math.sin(t * 29 + i);
    glow(ctx, x, y, r, '#FF7A2A', 0.34 * fl * alpha);
  }
}

/** Drains the colour from the frame and darkens it (Danger Sense). */
function greyOut(ctx, dark = 0.6) {
  ctx.save();
  ctx.globalCompositeOperation = 'saturation';
  ctx.fillStyle = '#808080';
  ctx.fillRect(-10, -10, SW + 20, SH + 20);
  ctx.globalCompositeOperation = 'multiply';
  const v = Math.round(255 * (1 - dark));
  ctx.fillStyle = `rgb(${v},${v},${v + 6})`;
  ctx.fillRect(-10, -10, SW + 20, SH + 20);
  ctx.restore();
}

// ============================================================================================ S41
// Inside the smoke. A slow push through the murk onto Levi, coasting at the top of a blind swing; Mikasa crosses high
// behind him on her wire, the red scarf the only colour in the grey. On `zip` he aims and fires a hook up-left: it
// streaks into the murk, the wire runs out, nothing bites, and the hook tumbles back down out of the smoke on a slack
// wire. On `gas` a burst kicks him up; the push ends on his face for "Smoke... tch."

const S41 = { sc: 0.42, msc: 0.2, mAnchor: [860, -900], hookDir: [-0.8, -0.6] };

function s41Levi(t, T0, zipT, gasT, T1) {
  return keyed([[T0, 1330, 600], [zipT, 1190, 525], [gasT, 1110, 548], [gasT + 0.14, 1066, 496], [T1, 996, 466]], t);
}
/** The hook fired on `zip`: out along the aim for `run` s, then (nothing bit) falling. */
function s41Hook(t, zipT, from) {
  const run = 0.22, sp = 2500, dir = S41.hookDir;
  const dt = t - zipT;
  if (dt < 0) return null;
  if (dt <= run) return { p: add(from, dir, sp * dt), ang: Math.atan2(dir[1], dir[0]), slack: 0 };
  const M = add(from, dir, sp * run), e = dt - run, gr = 2100;
  const vx = dir[0] * 240, vy = dir[1] * 240;
  return { p: [M[0] + vx * e, M[1] + vy * e + 0.5 * gr * e * e], ang: Math.atan2(vy + gr * e, vx) + 0.6 * Math.sin(e * 9), slack: smooth(e / 0.35) };
}

const s41MikAt = (t, T0, T1) => keyed([[T0, 1620, 150], [T0 + 0.8, 990, 235], [T1, 400, 165]], t);

function s41(g, t, F, P, S) {
  const T0 = S.t0;
  const lineT = (P.lines && P.lines[0] && P.lines[0][0]) ?? T0 + 1.0;
  const cutB = lineT - 0.08;
  if (t < cutB) s41Murk(g, t, P, S, cutB);
  else s41Face(g, t, P, S, cutB);
}

/** B: close on Levi adrift in the murk for the line, the slack wire hanging off below him. */
function s41Face(g, t, P, S, cutB) {
  const { ctx } = g;
  const T1 = S.t1;
  const u = clamp((t - cutB) / Math.max(0.1, T1 - cutB));
  const bo = boilOf(t);
  ctx.fillStyle = '#1C1722';
  ctx.fillRect(-10, -10, SW + 20, SH + 20);
  wisps(ctx, t, { seed: 416, n: 6, x: -400, y: 40, w: 2700, h: 1000, r: [260, 420], alpha: 0.9, speed: 60 });
  glow(ctx, 1500, 900, 700, '#FF7A2A', 0.22 + 0.04 * Math.sin(t * 13));
  const r = 290 + 16 * u, hx = 1060 - 20 * u, hy = 520;
  const f = drawFace(ctx, 'levi', hx, hy, r, {
    expression: 'annoyed', turn: -0.32, look: [-0.7, 0.05], tilt: 0.03, t, boil: bo, wind: [0.5, -0.25], dirt: 0.3,
  });
  wisps(ctx, t, { seed: 417, n: 4, x: -500, y: 820, w: 2900, h: 300, r: [260, 380], alpha: 0.6, speed: 80 });
  murk(ctx, 0.8);
  const mouth = f && okP(f.mouth) ? f.mouth : [hx - 0.3 * r, hy + 0.6 * r];
  drawLines(g, t, P, S, { levi: [mouth[0] - 0.25 * r, mouth[1]] }, { sayAt: { levi: [500, 250] } });
}

/** A: the murk, the blind hook, the gas burst. */
function s41Murk(g, t, P, S, cutB) {
  const { ctx } = g;
  const T0 = S.t0, T1 = S.t1;
  const zipT = cue(P, 'zip', 0) ?? T0 + 0.4, gasT = cue(P, 'gas', 0) ?? T0 + 0.8;
  const bo = boilOf(t);
  const lp = s41Levi(t, T0, zipT, gasT, T1);
  const cv = keyed([[T0, 1095, 560, 1.14, 0.02], [zipT, 1010, 480, 1.18, 0.01], [gasT, 1040, 500, 1.26, 0], [cutB, 1050, 470, 1.4, -0.01]], t);
  const d = sumJ(jolt(t, zipT, 5, 0.1, 3), jolt(t, gasT, 8, 0.12, 4));
  const V = city.view(ctx, 'smoke_street', { cam: shaken(camAt(...cv), d), t, seed: CITY });

  // Levi: coasting, a sharp aim on the zip, a look down after the hook, the gas kick, then the line to camera
  const lPose = poseAt([
    [T0, pose('odmSwing', { rot: -0.12 })],
    [zipT - 0.08, pose('odmSwing', { rot: -0.2, headTurn: -0.2 })],
    [zipT + 0.04, pose('odmSwing', { rot: -0.36, lookY: -0.4 }), outCubic],
    [gasT - 0.1, pose('air', { lookY: 0.7, headTurn: -0.1 })],
    [gasT + 0.08, pose('odmLaunch', { rot: 0.12 }), outCubic],
    [T1, pose('odmSwing', { rot: -0.04, headTurn: -0.4, lookX: -0.5 })],
  ], t);
  const lExpr = t < gasT - 0.15 ? 'focused' : t < gasT + 0.12 ? 'neutral' : 'annoyed';
  const mp = s41MikAt(t, T0, T1);
  const mSwing = pose('odmSwing', { rot: -0.18 + 0.2 * Math.sin((t - T0) * 2) });

  ctx.save();
  V.apply(ctx);
  smokeMass(ctx, t, { cx: 960, cy: 520, w: 3100, h: 1500, seed: 41, density: 0.8 });
  fireGlows(ctx, t, [[260, 860, 460], [1720, 780, 420], [1100, 1050, 500]], 1.4);
  // Mikasa, high and behind
  const MA = drawFighter(ctx, 'mikasa', mSwing, { x: mp[0], y: mp[1], anchor: 'pelvis', scale: S41.msc, facing: -1, t, boil: bo, wind: [0.9, -0.1], expression: 'determined', dirt: 0.3 });
  if (MA && MA.wireR) wire(ctx, MA.wireR, S41.mAnchor, 0, { width: 2, alpha: 0.85 });
  gasTrail(ctx, t, T0 - 0.3, T1, (tt) => add(s41MikAt(tt, T0, T1), [14, 10]), { seed: 5, size: 0.35, every: 0.07 });
  wisps(ctx, t, { seed: 412, n: 6, x: -300, y: 20, w: 2600, h: 380, r: [130, 230], alpha: 0.55, speed: 45 });

  // the hook and its wire, then Levi
  const from0 = add(s41Levi(zipT, T0, zipT, gasT, T1), [-18, 20]);
  const hk = s41Hook(t, zipT, from0);
  const LA = drawFighter(ctx, 'levi', lPose, {
    x: lp[0], y: lp[1], anchor: 'pelvis', scale: S41.sc, facing: -1, t, boil: bo, wind: [0.8, -0.15], expression: lExpr, dirt: 0.3,
  });
  if (hk) {
    const reel = LA && LA.wireL ? LA.wireL : add(lp, [-18, 20]);
    wire(ctx, reel, hk.p, 160 * hk.slack, { width: 3.8 });
    // a bright streak behind the hook while it flies, a glint as it turns over
    const fl = t - zipT;
    if (fl < 0.24) {
      const tail = add(hk.p, S41.hookDir, -Math.min(180, 2500 * fl));
      ctx.save(); ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(235,242,255,0.7)'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(tail[0], tail[1]); ctx.lineTo(hk.p[0], hk.p[1]); ctx.stroke(); ctx.restore();
    }
    hookClaw(ctx, hk.p[0], hk.p[1], hk.ang, 44);
    if (fl > 0.22 && fl < 0.36) K.twinkle(ctx, hk.p[0], hk.p[1], 40, { rot: 0.3, color: '#FFFFFF', glow: '#DDEBFF', alpha: 1 - (fl - 0.22) / 0.14 });
    // the shot: a muzzle puff at the reel on the zip
    if (LA && LA.wireL) FX.gasPuff(ctx, LA.wireL[0], LA.wireL[1], { t, t0: zipT, dir: Math.atan2(-S41.hookDir[1], -S41.hookDir[0]), seed: 9, size: 0.45, n: 6, dur: 0.4 });
  }
  if (LA && LA.nozzle) {
    FX.gasPuff(ctx, LA.nozzle[0], LA.nozzle[1], { t, t0: gasT, dir: 0.45, seed: 5, size: 1.0 });
    FX.gasPuff(ctx, LA.nozzle[0], LA.nozzle[1], { t, t0: gasT + 0.07, dir: 0.6, seed: 6, size: 0.6 });
  }
  // the murk swallowing the hook at the end of its run
  wisps(ctx, t, { seed: 413, n: 3, x: 380, y: 100, w: 640, h: 200, r: [130, 200], alpha: 0.7, speed: 25 });
  ctx.restore();
  V.front(ctx);

  // drifting murk right at the lens (dense on the cut in, then parting)
  const frontA = lerp(0.92, 0.42, smooth((t - T0) / 0.4));
  wisps(ctx, t, { seed: 414, n: 5, x: -400, y: 760, w: 2700, h: 420, r: [240, 380], alpha: frontA, speed: 70 });
  wisps(ctx, t, { seed: 415, n: 3, x: -400, y: -120, w: 2700, h: 260, r: [220, 340], alpha: frontA * 0.8, speed: 55 });
  murk(ctx, 1);
  K.speedStreaks(ctx, { angle: Math.PI - 0.5, n: 16, color: '#D8D0E0', alpha: 0.22 * bell(t, gasT + 0.1, 0.06, 0.4), seed: 41, t, speed: 2000, w: SW, h: SH, thick: 3 });
  drawLines(g, t, P, S, { levi: LA ? V.toScreen(LA.head[0], LA.head[1]) : null });
}

// ============================================================================================ S42
// Danger Sense. A: on `crackle`, an extreme close-up of Deku in the murk, his eyes flaring green inside jagged white
// Danger Sense lines. A negative flash cuts to B: his sense of the street, everything grey-black, the smoke a dim fog,
// and the three opponents as glowing white outlines (Levi drifting overhead, Mikasa swinging through, Naoya prowling
// on the asphalt), pinging on every beat; the view drifts and locks onto Mikasa.

function s42(g, t, F, P, S) {
  const T0 = S.t0;
  const crk = cue(P, 'crackle', 0) ?? T0;
  const cutB = crk + 0.3;
  if (t < cutB) s42Face(g, t, P, S, crk, cutB);
  else s42Sense(g, t, P, S, cutB);
}

function s42Face(g, t, P, S, crk, cutB) {
  const { ctx } = g;
  const u = clamp((t - S.t0) / Math.max(0.05, cutB - S.t0));
  const bo = boilOf(t);
  ctx.fillStyle = '#17131C';
  ctx.fillRect(-10, -10, SW + 20, SH + 20);
  wisps(ctx, t, { seed: 421, n: 6, x: -400, y: 40, w: 2700, h: 1000, r: [260, 420], alpha: 0.9, speed: 90 });
  const flare = Math.exp(-Math.max(0, t - crk) / 0.14);
  glow(ctx, 960, 470, 900, '#5CFF8A', 0.16 + 0.22 * flare);
  const r = 330 + 30 * u, hx = 960 - 12 * u, hy = 500;
  const f = drawFace(ctx, 'deku', hx, hy, r, {
    ...DEKU, expression: 'focused', turn: 0.12, look: [0.2, -0.05], tilt: -0.04, glowEyes: 1, t, boil: bo, wind: [0.25, -0.35], dirt: 0.5, sweat: 0.35,
  });
  if (f) for (const e of [f.eyeL, f.eyeR]) if (okP(e)) glow(ctx, e[0], e[1], 150, '#5CFF8A', 0.45 + 0.3 * flare);
  FX.cowlLightning(ctx, { x: hx - r * 1.3, y: hy - r * 1.2, w: r * 2.6, h: r * 2.5 }, { t, seed: 9, level: 0.6, alpha: 0.85 });
  FX.dangerSense(ctx, hx, hy - 0.15 * r, r * 1.3, { t, t0: crk, dur: 0.9, n: 9, seed: 4 });
  FX.impactFlash(ctx, { t, t0: crk, color: '#B8FFD0', dur: 0.12, alpha: 0.3 });
  murk(ctx, 0.7);
}

const S42_FIG = [
  { who: 'levi', keys: [[0, 1440, 250], [1, 1320, 238]], o: { anchor: 'pelvis', scale: 0.29, facing: -1 }, p: (t) => pose('odmSwing', { rot: -0.2 + 0.08 * Math.sin(t * 3) }), seed: 1 },
  { who: 'mikasa', keys: [[0, 1160, 400], [1, 860, 436]], o: { anchor: 'pelvis', scale: 0.37, facing: -1 }, p: (t) => pose('odmSwing', { rot: -0.1 + 0.1 * Math.sin(t * 2.4) }), seed: 2, target: true, hook: [700, -800] },
  { who: 'naoya', keys: [[0, 1470, 900], [1, 1430, 904]], o: { anchor: 'feet', scale: 0.3, facing: -1 }, p: (t) => pose('sleeves', { headTurn: 0.5 * Math.sin(t * 1.7) }), seed: 3 },
];

function s42Sense(g, t, P, S, cutB) {
  const { ctx } = g;
  const T1 = S.t1;
  const bo = boilOf(t);
  const k = smooth((t - cutB) / Math.max(0.1, T1 - cutB));
  const lock = smooth((t - (T1 - 0.55)) / 0.4);
  const fig = S42_FIG.map((f) => ({ ...f, at: keyed(f.keys, k) }));
  const mik = fig[1].at;
  const cv = [lerp(1110, 1040, k) + (mik[0] - 1040) * 0.4 * lock, lerp(560, 520, k) + (mik[1] - 520) * 0.4 * lock, lerp(1.06, 1.18, k) + 0.22 * lock, 0];
  const V = city.view(ctx, 'smoke_street', { cam: camAt(...cv), t, seed: CITY });
  ctx.save();
  V.apply(ctx);
  smokeMass(ctx, t, { cx: 960, cy: 600, w: 3000, h: 1300, seed: 42, density: 0.7 });
  ctx.restore();
  greyOut(ctx, 0.58);

  const beats = (P.beats || []).filter((b) => b > cutB - 0.01);
  const ping = pulse(t, beats, 0.16);
  const sprite = g.sprites && g.sprites.glow ? g.sprites.glow('#E6F0FF') : null;
  ctx.save();
  V.apply(ctx);
  for (const f of fig) {
    const pz = f.p(t);
    const o = { ...f.o, x: f.at[0], y: f.at[1], t, boil: bo, wind: [0.6, -0.2] };
    const hot = 0.55 + 0.45 * ping + (f.target ? 0.7 * lock : 0);
    const J = joints(f.who, pz, o);
    const c = mixP(J.pelvis, J.neck, 0.5), R = 330 * o.scale / 0.3;
    if (sprite && okP(c)) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = clamp(0.1 * hot);
      ctx.drawImage(sprite, c[0] - R, c[1] - R, R * 2, R * 2);
      ctx.restore();
    }
    if (f.hook) wire(ctx, J.hipL, f.hook, 0, { width: 1.6, alpha: 0.35 * hot });
    drawFighter(ctx, f.who, pz, { ...o, silhouette: '#FFFFFF', lineW: 12, alpha: clamp(0.13 * hot) });
    drawFighter(ctx, f.who, pz, { ...o, colors: XRAY, lineW: 3.4 });
    // a ping ring on each beat
    const sb = Math.min(...beats.map((b) => (t >= b - 1e-6 ? t - b : 9)), 9);
    if (sb < 0.4 && okP(c)) { const q = sb / 0.4; ring(ctx, c[0], c[1], R * (0.3 + 0.7 * outCubic(q)), 4 * (1 - q) + 1, 0.4 * (1 - q)); }
    if (f.target && lock > 0.01 && okP(c)) ring(ctx, c[0], c[1], R * (1.1 - 0.3 * lock), 3, 0.45 * lock);
  }
  ctx.restore();

  // the edge of his sense: white tension lines, a green Full Cowl rim
  K.concentrationLines(ctx, { cx: SW / 2, cy: SH / 2, n: 80, inner: 700, outer: 1500, color: '#FFFFFF', alpha: 0.08 + 0.12 * ping, seed: 42, boil: Math.floor(fr(t) / 2), width: 0.7 });
  const gr = ctx.createRadialGradient(SW / 2, SH / 2, 420, SW / 2, SH / 2, 1150);
  gr.addColorStop(0, 'rgba(92,255,138,0)');
  gr.addColorStop(1, FX.rgba('#5CFF8A', 0.07 + 0.05 * ping));
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = gr;
  ctx.fillRect(-10, -10, SW + 20, SH + 20);
  ctx.restore();
  FX.cowlLightning(ctx, { x: -60, y: 120, w: 120, h: SH - 240 }, { t, seed: 17, level: 0.2, alpha: 0.3, glow: false });
  FX.cowlLightning(ctx, { x: SW - 60, y: 120, w: 120, h: SH - 240 }, { t, seed: 18, level: 0.2, alpha: 0.3, glow: false });

  // the negative flash into the sense
  const fB = fIn(t, cutB);
  if (fB === 0 || fB === 1) {
    wash(ctx, fB === 0 ? PAPER : INK, 0.92);
    K.concentrationLines(ctx, { cx: SW / 2, cy: SH / 2, n: 120, inner: 260, outer: 1500, color: fB === 0 ? INK : PAPER, alpha: 0.9, seed: 43 + fB, boil: fB });
  }
}

// ============================================================================================ S43
// Mikasa swings right to left through the murk, the camera tracking her. Blackwhip shoots out of the smoke from the
// lower left, chasing her, and on `whip` it snaps around her trailing ankle: a crash zoom, a green flash, crackle at
// the ankle; her swing is arrested with a jerk, she looks down at it, and the tendril starts to haul.

const S43 = { src: [330, 1300], hook: [430, -760], sc: 0.37 };

function s43Mik(t, T0, whipT) {
  if (t < whipT) { const k = clamp((t - T0) / Math.max(0.05, whipT - T0)); return [lerp(1520, 1070, k), 330 + 80 * Math.sin(k * Math.PI * 0.5)]; }
  const e = t - whipT;
  const stop = 1 - Math.exp(-e / 0.07), yank = smooth((e - 0.75) / 0.45);
  return [1070 - 75 * stop - 70 * yank, 410 + 18 * stop + 80 * yank + 12 * Math.sin(e * 22) * Math.exp(-e * 5)];
}

function s43(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0, T1 = S.t1;
  const whipT = cue(P, 'whip', 0) ?? T0 + 0.4;
  const bo = boilOf(t);
  const mp = s43Mik(t, T0, whipT);
  const e = t - whipT;
  const zIn = e < 0 ? 1.12 + 0.06 * smooth((t - T0) / (whipT - T0)) : 1.18 + 0.3 * outCubic(e / 0.1) + 0.08 * smooth((e - 0.1) / 1.0);
  const cv = [mp[0] - 10 - 60 * clamp(e / 0.3), mp[1] + 70 + 40 * clamp(e / 0.3), zIn, -0.02];
  const d = jolt(t, whipT, 18, 0.12, 6);
  const V = city.view(ctx, 'smoke_street', { cam: shaken(camAt(...cv), d), t, seed: CITY });

  const swing = pose('odmSwing', { rot: -0.08 });
  // caught: still on the handles, the body hauled round toward the tendril, looking down at the ankle
  const pull = rotAlong(unit(S43.src, s43Mik(whipT + 0.3, T0, whipT)), -1);
  const caught = pose('odmSwing', { rot: lerp(-0.08, pull, 0.55), lookY: 0.9, head: 0.4, hL: 0.6, kL: 0.2, hR: 1.1, kR: 1.3 });
  const mPose = poseAt([[T0, swing], [whipT, pose('odmSwing', { rot: -0.15 })], [whipT + 0.09, lerpPose(swing, caught, 0.75), outCubic], [T1, lerpPose(swing, caught, 0.6)]], t);
  const mo = { x: mp[0], y: mp[1], anchor: 'pelvis', scale: S43.sc, facing: -1 };
  const J = joints('mikasa', mPose, mo);
  const ank = mixP(J.ankleL, J.kneeL, 0.16);
  const src = S43.src;
  const c1 = [src[0] + 170, src[1] - 470];
  const taut = smooth(e / 0.15);
  const c2 = add(mixP(c1, ank, 0.55), [-70 * (1 - taut), 90 * (1 - taut)]);
  const wrapU = e < -0.03 ? 0 : outCubic((e + 0.03) / 0.1);
  const wrapBox = { x: ank[0] - 15, y: ank[1] - 16, w: 30, h: 32, coils: 3, u: wrapU };

  ctx.save();
  V.apply(ctx);
  smokeMass(ctx, t, { cx: 960, cy: 560, w: 3100, h: 1500, seed: 43, density: 0.8 });
  fireGlows(ctx, t, [[300, 900, 460], [1600, 700, 380]]);
  wisps(ctx, t, { seed: 431, n: 6, x: -300, y: 120, w: 2600, h: 500, r: [130, 230], alpha: 0.5, speed: 40 });
  const okTendril = okP(ank) && okP(c2);
  if (okTendril) FX.blackwhip(ctx, [src, c1, c2, ank], { t, t0: whipT - 0.22, seed: 43, width: 26, strands: 4, part: 'back', wrap: wrapBox, crackle: 1.2 });
  const MA = drawFighter(ctx, 'mikasa', mPose, {
    ...mo, t, boil: bo, wind: e < 0 ? [1, -0.15] : [0.2, 0.7], dirt: 0.3, expression: e < 0 ? 'determined' : e < 0.5 ? 'shocked' : 'angry',
  });
  if (MA && MA.wireR) wire(ctx, MA.wireR, S43.hook, 0, { width: 2.8 });
  if (MA && MA.nozzle) gasTrail(ctx, t, T0 - 0.3, whipT, (tt) => add(s43Mik(tt, T0, whipT), [20, 6]), { seed: 7, size: 0.45, every: 0.06 });
  if (okTendril) FX.blackwhip(ctx, [src, c1, c2, ank], { t, t0: whipT - 0.22, seed: 43, width: 26, strands: 4, part: 'front', wrap: wrapBox, crackle: 1.2 });
  // the snap: crackle and a star at the ankle
  if (e >= 0 && okP(ank)) {
    FX.cowlLightning(ctx, { x: ank[0] - 60, y: ank[1] - 60, w: 120, h: 120 }, { t, seed: 31, level: 0.9, alpha: clamp(1 - e / 0.6) });
    const fw = fIn(t, whipT);
    if (fw < 4) K.twinkle(ctx, ank[0], ank[1], 70 * (1 - fw / 5), { rot: 0.4, color: '#FFFFFF', glow: '#B8FFD0' });
  }
  ctx.restore();
  V.front(ctx);

  wisps(ctx, t, { seed: 432, n: 4, x: -500, y: 820, w: 1500, h: 320, r: [260, 380], alpha: 0.72, speed: 30 });
  murk(ctx, 0.9);
  const as = okP(ank) ? V.toScreen(ank[0], ank[1]) : [SW / 2, SH / 2];
  K.speedStreaks(ctx, { angle: Math.PI, n: 18, color: '#D8D0E0', alpha: e < 0 ? 0.24 : 0.24 * (1 - smooth(e / 0.15)), seed: 43, t, speed: 2400, w: SW, h: SH, thick: 3 });
  const fw = fIn(t, whipT);
  if (fw >= 0 && fw < 4) K.concentrationLines(ctx, { cx: as[0], cy: as[1], n: 70, inner: 220, outer: 1500, color: '#FFFFFF', alpha: 0.5 * (1 - fw / 4), seed: 44, boil: fw });
  FX.impactFlash(ctx, { t, t0: whipT, color: '#C8FFD9', dur: 0.14, alpha: 0.35 });
  drawLines(g, t, P, S, {});
}

// ============================================================================================ S44
// The haul. At street level in the smoke: Deku, a dark shape with green lightning and glowing eyes on the left,
// sweeps his arm over and down; Mikasa, held by the ankle, is whipped through a big arc and slammed down onto the roof
// of a parked box truck on `crash` (impact frame; the roof caves in, the truck bucks, dust and metal fly). Her blades
// skitter off the roof and hit the asphalt on `clang` with sparks, bouncing away. The tendril lets go and slithers
// back into the murk.

const S44 = { deku: [330, 1150], ds: 0.42, truck: [1380, 935], ts: 1.0, land: [1362, 596], from: [600, 130], ctrl: [1150, -90] };
const S44_BLADES = [{ land: [1040, 950], slide: -120, spin: 13, seed: 1 }, { land: [1180, 956], slide: 80, spin: -11, seed: 2 }];

function s44Mik(t, T0, crashT) {
  if (t >= crashT) {
    const e = t - crashT;
    return [S44.land[0], S44.land[1] - 18 * Math.exp(-e * 7) * Math.abs(Math.sin(e * 18))];
  }
  const s = clamp((t - T0) / Math.max(0.05, crashT - T0)) ** 1.55;
  return bez(S44.from, S44.ctrl, S44.land, s);
}
/** Mikasa's pose: whipped through the arc by the ankle (feet toward Deku's hand), then flat on the dented roof. */
function s44MikPose(t, T0, crashT, mp, hand) {
  if (t >= crashT) {
    const e = t - crashT;
    return lerpPose(pose('knockdown'), pose('lying', { head: -0.25, lookY: -0.3 }), smooth(e / 0.22));
  }
  const ax = unit(hand, mp);
  return pose('fall', { rot: rotAlong(ax, -1), lookY: 0.4 });
}
function s44Truck(ctx, crush, bump = 0, ink = null) {
  const [x, y] = S44.truck;
  if (ink) {
    const s = S44.ts, d = 70 * crush;
    ctx.save(); ctx.translate(x, y + bump); ctx.scale(s, s);
    ctx.fillStyle = ink;
    ctx.beginPath(); ctx.moveTo(-380, -30); ctx.lineTo(-380, -380); ctx.lineTo(-60, -380 + d * 0.3); ctx.lineTo(-20, -380 + d); ctx.lineTo(20, -380 + d * 0.3);
    ctx.lineTo(130, -380); ctx.lineTo(140, -300); ctx.lineTo(250, -300); ctx.lineTo(330, -190); ctx.lineTo(340, -30); ctx.closePath(); ctx.fill();
    ctx.restore();
    return;
  }
  city.boxTruck(ctx, x, y + bump, S44.ts, { dir: 1, color: '#8E8698', cab: '#2E3E5A', crush });
}

function s44(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0, T1 = S.t1;
  const crashT = cue(P, 'crash', 0) ?? T0 + 0.4, clangT = cue(P, 'clang', 0) ?? T0 + 0.6;
  const bo = boilOf(t);
  const e = t - crashT;
  const cv = keyed([[T0, 930, 560, 1.0, -0.01], [crashT, 1010, 600, 1.06, 0], [T1, 1120, 640, 1.18, 0.01]], t);
  const d = sumJ(jolt(t, crashT, 30, 0.16, 7), jolt(t, clangT, 8, 0.1, 8));
  const V = city.view(ctx, 'smoke_street', { cam: shaken(camAt(...cv), d), t, seed: CITY });
  const crush = e < 0 ? 0 : outCubic((fIn(t, crashT) + 1) / 3);
  const bump = e < 0 ? 0 : 9 * Math.exp(-e * 6) * Math.cos(e * 26);

  // Deku: hauling over and down; the hand leads the tendril toward her
  const ds = S44.ds;
  const dO = { x: S44.deku[0], y: S44.deku[1], scale: ds, facing: 1 };
  const mp = s44Mik(t, T0, crashT);
  const dJ = joints('deku', pose('blackwhipCast'), dO);
  const sh = dJ.shoulderR;
  const aim = unit(sh, e < 0 ? mp : S44.land);
  const dHand = add(sh, aim, 130 * ds / 0.3);
  let dPose = lerpPose(pose('blackwhipCast'), pose('punchWind', { lean: 0.25 }), e < 0 ? 0 : 0.45 * smooth(e / 0.3));
  dPose = reach(dPose, 'handR', dHand, { who: 'deku', ...dO });
  const handGuess = add(dHand, aim, 20);
  const mPose = s44MikPose(t, T0, crashT, mp, handGuess);
  const mO = { x: mp[0], y: mp[1], anchor: 'pelvis', scale: 0.29, facing: -1 };
  const mJ = joints('mikasa', mPose, mO);

  ctx.save();
  V.apply(ctx);
  smokeMass(ctx, t, { cx: 980, cy: 470, w: 3000, h: 1200, seed: 44, density: 0.75 });
  fireGlows(ctx, t, [[1650, 620, 420], [180, 780, 360]]);
  // the asphalt under the murk, the truck's shadow on it
  ctx.fillStyle = '#1E1A23';
  ctx.fillRect(-1200, 938, 4300, 900);
  ctx.fillStyle = 'rgba(122,104,130,0.5)';
  ctx.fillRect(-1200, 936, 4300, 3);
  ctx.fillStyle = 'rgba(8,6,12,0.55)';
  ctx.beginPath(); ctx.ellipse(S44.truck[0] - 20, 944, 420, 22, 0, 0, TAU); ctx.fill();
  s44Truck(ctx, crush, bump);
  wisps(ctx, t, { seed: 441, n: 5, x: -300, y: 300, w: 2600, h: 500, r: [140, 240], alpha: 0.4, speed: 35 });

  // Deku, the tendril, Mikasa
  glow(ctx, S44.deku[0] + 30, S44.deku[1] - 260, 380, '#5CFF8A', 0.2 + 0.06 * Math.sin(t * 17));
  const DA = drawFighter(ctx, 'deku', dPose, { ...dO, ...DEKU, cape: 'torn', t, boil: bo, wind: [-0.6, -0.3], expression: 'shout', dirt: 0.5, glowEyes: 0.9 });
  cowl(ctx, DA, t, { level: 0.6, seed: 12 });
  const wrist = DA && DA.forearmR ? DA.forearmR[1] : dHand;
  const ank = mixP(mJ.ankleL, mJ.kneeL, 0.16);
  const rel = e < 0 ? 0 : smooth((e - 0.1) / 0.32);
  const okT = okP(wrist) && okP(ank);
  const tendril = () => {
    if (!okT || rel >= 0.99) return null;
    const mid = add(mixP(wrist, ank, 0.5), e < 0 ? [0, -90] : [0, 60 + 120 * rel]);
    return [wrist, mid, ank];
  };
  const tp = tendril();
  const wrapB = { x: ank[0] - 14, y: ank[1] - 15, w: 28, h: 30, coils: 3, u: 1 };
  if (tp) FX.blackwhip(ctx, tp, { t, t0: T0 - 1, seed: 44, width: 24, strands: 4, extend: 1 - rel, part: 'back', wrap: rel > 0.05 ? null : wrapB, crackle: 1.3 });
  // smear ghosts trailing her down the arc
  if (e < 0 && t > T0 + 0.12) {
    for (let k = 3; k >= 1; k--) {
      const tk = t - k * 0.035, pk = s44Mik(tk, T0, crashT);
      drawFighter(ctx, 'mikasa', s44MikPose(tk, T0, crashT, pk, handGuess), { ...mO, x: pk[0], y: pk[1], t, colors: GHOST_SMEAR, alpha: 0.16 * (4 - k), blades: 'ok' });
    }
  }
  const MA = drawFighter(ctx, 'mikasa', mPose, {
    ...mO, t, boil: bo, wind: e < 0 ? [-0.4, 0.9] : [0.4, -0.5], dirt: e < 0 ? 0.3 : 0.4, expression: e < 0 ? 'shocked' : 'hurt',
    blades: e < 0 ? 'ok' : 'none',
  });
  if (tp) FX.blackwhip(ctx, tp, { t, t0: T0 - 1, seed: 44, width: 24, strands: 4, extend: 1 - rel, part: 'front', wrap: rel > 0.05 ? null : wrapB, crackle: 1.3 });

  // the crash: metal sparks, a ring, crumpled dust and flying panels
  const dentP = [S44.truck[0] - 20 * S44.ts, S44.truck[1] - 380 * S44.ts + 50];
  FX.metalSparks(ctx, dentP[0], dentP[1], { t, t0: crashT, dir: -Math.PI / 2, n: 30, seed: 41, spread: 2.6, speed: 900, size: 0.8 });
  dustBurst(ctx, t, crashT + 0.03, dentP[0] - 150, dentP[1] + 10, 70, { seed: 42, grow: 0.3, life: 0.9, alpha: 0.7, flat: 0.5, col: MURK_DUST });
  dustBurst(ctx, t, crashT + 0.03, dentP[0] + 160, dentP[1] + 10, 60, { seed: 48, grow: 0.3, life: 0.9, alpha: 0.7, flat: 0.5, col: MURK_DUST });
  K.debris(ctx, { seed: 43, t, t0: crashT, x: dentP[0], y: dentP[1], n: 14, speed: 900, spread: 2.4, angle: -Math.PI / 2, gravity: 2600, size: 14, colors: METAL, ground: 940 });
  if (e >= 0 && e < 0.3) K.shockRing(ctx, dentP[0], dentP[1] + 10, 40 + 420 * outCubic(e / 0.3), { width: 26 * (1 - e / 0.3), alpha: 0.85 * (1 - e / 0.3), squash: 0.35, halo: 0.25 });

  // her blades: off the roof at the crash, hitting the asphalt on the clang (the second a beat behind), skittering
  let hands = null;
  if (e >= 0) {
    const tb = crashT - 1 / FPS, pb = s44Mik(tb, T0, crashT);
    const jc = joints('mikasa', s44MikPose(tb, T0, crashT, pb, handGuess), { ...mO, x: pb[0], y: pb[1] });
    hands = [jc.wristR, jc.wristL];
  }
  S44_BLADES.forEach((b, i) => {
    if (!hands || !okP(hands[i])) return;
    const tL = clangT + i * 0.07, dl = Math.max(0.08, tL - crashT), gr = 2600;
    const p0 = hands[i];
    const vx = (b.land[0] - p0[0]) / dl, vy = (b.land[1] - p0[1] - 0.5 * gr * dl * dl) / dl;
    let p, ang;
    if (t < tL) { const q = t - crashT; p = [p0[0] + vx * q, p0[1] + vy * q + 0.5 * gr * q * q]; ang = b.seed * 1.7 + b.spin * q; }
    else {
      const q = t - tL, sl = 1 - Math.exp(-q / 0.2);
      p = [b.land[0] + b.slide * sl, b.land[1] - 24 * Math.abs(Math.sin(Math.min(q, 0.36) / 0.36 * Math.PI * 2)) * Math.exp(-q * 5)];
      ang = b.seed * 1.7 + b.spin * dl + b.spin * 0.25 * sl;
      if (q > 0.5) ang = lerp(ang, Math.round(ang / Math.PI) * Math.PI, smooth((q - 0.5) / 0.3));
    }
    looseBlade(ctx, p[0], p[1], ang, 120, 11, { glint: t >= tL && t < tL + 0.12 ? 1 : 0 });
    FX.metalSparks(ctx, b.land[0], b.land[1] - 4, { t, t0: tL, dir: -Math.PI / 2 + (i ? 0.5 : -0.5), n: i ? 14 : 22, seed: 45 + i, spread: 1.8, speed: 650, size: 0.6 });
  });
  dustBurst(ctx, t, clangT, S44_BLADES[0].land[0], 946, 40, { seed: 47, grow: 0.2, life: 0.6, alpha: 0.6, flat: 0.6, col: MURK_DUST });
  ctx.restore();
  V.front(ctx);

  // the murk over Deku's corner and drifting back in
  wisps(ctx, t, { seed: 442, n: 4, x: -500, y: 960, w: 1700, h: 200, r: [200, 300], alpha: 0.45, speed: 30 });
  wisps(ctx, t, { seed: 443, n: 4, x: -400, y: -100, w: 2700, h: 240, r: [200, 320], alpha: 0.55, speed: 50 });
  murk(ctx, 0.85);
  FX.impactFlash(ctx, { t, t0: crashT, color: '#FFF4E0', dur: 0.16, alpha: 0.4 });
  const ds2 = V.toScreen(dentP[0], dentP[1]);
  impactBW(ctx, t, crashT, { at: ds2, seed: 44, frames: 2, neg: [false, true], inner: 180 }, (ink) => {
    V.apply(ctx);
    s44Truck(ctx, 1, 0, ink);
    drawFighter(ctx, 'mikasa', s44MikPose(crashT, T0, crashT, S44.land, handGuess), { ...mO, x: S44.land[0], y: S44.land[1], t, silhouette: ink, blades: 'none' });
    drawFighter(ctx, 'deku', dPose, { ...dO, ...DEKU, cape: 'torn', t, silhouette: ink });
  });
  drawLines(g, t, P, S, {});
}

// ============================================================================================ S45
// The trio answers. Deku, breathing hard, watches the truck; behind him the murk bulges and Levi bursts out of it on
// `whoosh` (Danger Sense flickers too late). Two cuts on the `slash`es, an X across Deku's back: the cape is shredded,
// scraps fly (impact frame on the second). On `thud` Levi's boot drives into his back and Deku stumbles forward onto
// one knee as Levi flips back up into the smoke; Deku turns to glare after him.

const S45 = { deku: [930, 1000] };

function s45Levi(t, T0, whooT, s1, s2, thudT, T1) {
  return keyed([[T0, 300, 600], [whooT, 400, 650], [s1, 690, 790], [s2, 752, 822], [thudT - 0.14, 770, 812], [thudT, 812, 792], [thudT + 0.3, 600, 620], [T1, 380, 500]], t);
}

function s45(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0, T1 = S.t1;
  const whooT = cue(P, 'whoosh', 0) ?? T0 + 0.2;
  const s1 = cue(P, 'slash', 0) ?? T0 + 0.4, s2 = cue(P, 'slash', 1) ?? T0 + 0.6;
  const thudT = cue(P, 'thud', 0) ?? T0 + 1.0;
  const bo = boilOf(t);
  const ds = 0.298;
  // Deku's feet: a step forward at each cut, the stumble on the kick
  const dx = S45.deku[0] + 14 * smooth((t - s1) / 0.1) + 12 * smooth((t - s2) / 0.1) + 120 * outCubic((t - thudT) / 0.35);
  const turnT = thudT + 0.32;
  const cv = keyed([[T0, 970, 780, 1.72, 0], [whooT, 860, 750, 1.62, -0.01], [s1, 850, 775, 1.95, -0.03], [s2, 860, 785, 2.02, -0.035], [thudT, 930, 800, 1.8, -0.01], [T1, 990, 810, 1.7, 0]], t);
  const d = sumJ(jolt(t, s1, 12, 0.1, 3), jolt(t, s2, 16, 0.12, 4), jolt(t, thudT, 22, 0.15, 5));
  const V = city.view(ctx, 'smoke_street', { cam: shaken(camAt(...cv), d), t, seed: CITY });

  // Deku: guard up, jolted twice, the stumble, a knee, then the turn to look back (facing flips through square-on)
  const stance = pose('stance', { lookX: 0.4 });
  const jerk = pose('stance', { lean: 0.15, head: -0.35, bend: -0.2, sR: 0.8, sL: 0.6, expr: 'hurt' });
  const flipT = turnT + 0.12;
  const dKeys = [[T0, stance], [whooT, pose('stance', { headTurn: -0.4, lookX: -0.6 })], [s1 - 0.02, pose('stance', { headTurn: -0.5 })],
    [s1 + 0.05, jerk, outCubic], [s2 - 0.03, lerpPose(jerk, stance, 0.4)], [s2 + 0.05, jerk, outCubic], [thudT - 0.02, lerpPose(jerk, stance, 0.3)],
    [thudT + 0.12, pose('stagger'), outCubic], [turnT, pose('crouch', { turn: 0.5 })], [flipT, pose('crouch', { turn: 0, headTurn: -0.1 })]];
  let dp;
  let dFacing = 1;
  if (t < flipT) dp = poseAt(dKeys, t);
  else { dFacing = -1; dp = lerpPose(pose('crouch', { turn: 0, headTurn: -0.1 }), pose('crouch', { lookX: 0.4 }), smooth((t - flipT) / 0.2)); }
  const cape = reached(t, s1) ? 'shredded' : 'torn';
  const dExpr = t < whooT ? 'focused' : t < s1 ? 'shocked' : t < thudT + 0.3 ? 'hurt' : 'determined';
  const dO = { x: dx, y: S45.deku[1], scale: ds, facing: dFacing };

  // Levi: out of the murk, two cuts, the kick, the flip back
  const lp = s45Levi(t, T0, whooT, s1, s2, thudT, T1);
  const lPose = poseAt([[T0, pose('odmLaunch')], [whooT, pose('odmLaunch', { rot: 0.3 })], [s1 - 0.07, pose('slashB', { air: 1 })], [s1 + 0.01, pose('slashC', { air: 1 }), inCubic],
    [s2 - 0.06, pose('slashB', { air: 1, rot: 0.15 })], [s2 + 0.01, pose('xSlash', { air: 1 }), inCubic], [thudT - 0.1, pose('air', { rot: -0.3 })], [thudT, pose('flyingKick'), inCubic],
    [thudT + 0.2, pose('spin', { rot: -1.2 }), outCubic], [T1, pose('odmLaunch', { rot: -0.5 })]], t);
  const lAlpha = t < whooT - 0.06 ? 0 : t > T1 - 0.25 ? clamp((T1 - t) / 0.25) : 1;

  ctx.save();
  V.apply(ctx);
  smokeMass(ctx, t, { cx: 900, cy: 620, w: 2800, h: 1300, seed: 45, density: 0.8 });
  fireGlows(ctx, t, [[1500, 760, 420], [250, 900, 300]]);
  // the murk bulging and tearing open where Levi comes through
  const burst = smooth((t - whooT + 0.1) / 0.3);
  dustBurst(ctx, t, whooT - 0.04, 420, 640, 210, { seed: 45, grow: 0.25, life: 0.9, alpha: 0.95, flat: 0.1, col: { fill: SMK[2], shade: SMK[0] } });
  const DA = drawFighter(ctx, 'deku', dp, { ...dO, ...DEKU, cape, t, boil: bo, wind: [-0.4 * dFacing, -0.3], expression: dExpr, dirt: reached(t, s1) ? 0.6 : 0.5, glowEyes: 0.6 });
  cowl(ctx, DA, t, { level: 0.5, seed: 14 });
  FX.dangerSense(ctx, DA ? DA.head[0] : dx, DA ? DA.head[1] : 700, 46, { t, t0: whooT + 0.02, dur: 0.45, seed: 3, n: 7 });
  let LA = null;
  if (lAlpha > 0.01) {
    gasTrail(ctx, t, whooT - 0.05, s1, (tt) => add(s45Levi(tt, T0, whooT, s1, s2, thudT, T1), [-30, -6]), { seed: 9, size: 0.6, every: 0.04 });
    LA = drawFighter(ctx, 'levi', lPose, { x: lp[0], y: lp[1], anchor: 'pelvis', scale: ds, facing: 1, t, boil: bo, wind: [-0.8, -0.1], expression: t < thudT ? 'focused' : 'neutral', dirt: 0.3, alpha: lAlpha });
  }
  // the X across his back, the shredded cape flying off, sparks off the suit's plates
  if (DA) {
    const back = add(DA.chest, [-34 * ds / 0.3, 6]);
    FX.slashArc(ctx, back[0] + 120, back[1] + 90, 190, -2.35, -3.75, { t, t0: s1 - 0.03, width: 22, life: 0.34 });
    FX.slashArc(ctx, back[0] + 120, back[1] - 110, 190, 2.35, 3.75, { t, t0: s2 - 0.03, width: 26, life: 0.36 });
    scraps(ctx, { t, t0: s1, x: back[0] - 20, y: back[1] + 30, n: 8, seed: 11, speed: 320, angle: -2.6, spread: 1.6, size: 9 });
    scraps(ctx, { t, t0: s2, x: back[0] - 10, y: back[1] - 10, n: 7, seed: 12, speed: 300, angle: 2.6, spread: 1.4, size: 8, colors: ['#2B2A26', '#2F5A3A'] });
    FX.metalSparks(ctx, back[0], back[1] + 20, { t, t0: s2, dir: -2.6, n: 14, seed: 13, spread: 1.2, speed: 520, size: 0.5 });
    // the kick: a star where the boot lands
    const fk = fIn(t, thudT);
    if (fk >= 0 && fk < 4) K.twinkle(ctx, back[0] - 10, back[1] + 10, 64 * (1 - fk / 5), { rot: 0.5, color: '#FFFFFF', glow: '#FFE6C0' });
  }
  dustBurst(ctx, t, thudT + 0.12, S45.deku[0] + 110, S45.deku[1] - 4, 70, { seed: 15, grow: 0.3, life: 0.8, alpha: 0.7, flat: 0.55, col: MURK_DUST });
  groundRing(ctx, t, thudT + 0.3, S45.deku[0] + 120, S45.deku[1], 20, 180, { dur: 0.3, width: 10, alpha: 0.6 });
  ctx.restore();
  V.front(ctx);

  wisps(ctx, t, { seed: 451, n: 4, x: -500, y: 760, w: 2800, h: 360, r: [260, 380], alpha: 0.5, speed: 60 });
  wisps(ctx, t, { seed: 452, n: 3, x: -600, y: -60, w: 1500, h: 300, r: [240, 340], alpha: 0.7 * (1 - 0.6 * burst) + 0.25, speed: 40 });
  murk(ctx, 0.85);
  FX.impactFlash(ctx, { t, t0: s1, color: '#FFFFFF', dur: 0.1, alpha: 0.3 });
  FX.impactFlash(ctx, { t, t0: thudT, color: '#FFF0E0', dur: 0.1, alpha: 0.2 });
  K.speedStreaks(ctx, { angle: 0.35, n: 22, color: '#E8E0F0', alpha: 0.32 * bell(t, s1 - 0.06, 0.15, 0.2), seed: 45, t, speed: 2800, w: SW, h: SH, thick: 4 });
  const bs = DA ? V.toScreen(DA.chest[0], DA.chest[1]) : [SW / 2, SH / 2];
  impactBW(ctx, t, s2, { at: bs, seed: 45, frames: 2, neg: [false, true], inner: 150 }, (ink) => {
    V.apply(ctx);
    drawFighter(ctx, 'deku', dp, { ...dO, ...DEKU, cape: 'shredded', t, silhouette: ink });
    drawFighter(ctx, 'levi', lPose, { x: lp[0], y: lp[1], anchor: 'pelvis', scale: ds, facing: 1, t, silhouette: ink });
  });
  drawLines(g, t, P, S, {});
}

// ============================================================================================ S46
// A (street, in the smoke): Deku on one knee glaring left after Levi; Naoya steps in from the right at 24 fps,
// afterimages in film frames. Danger Sense; Deku spins round and flicks: DELAWARE SMASH on `smash_m` (impact frame),
// a cone of compressed air that blasts Naoya back and up, tearing a tunnel in the smoke. B (rooftops): Naoya bursts up
// out of the smoke that fills the street and slams back-first into the rooftop billboard on `crash`, punching the
// dent S54 opens on.

const S46 = { deku: [860, 1000], ds: 0.298, nFrom: [1780, 1000], nTo: [1150, 1000] };
const S54B = { x: 1290, y: 668, w: 780, h: 430, legs: 0.08, sc: 0.36, in: [1288, 432] };   // fsCounterB's billboard
const NAOYA_PINNED = { turn: 0.1, headTurn: 0.1, sR: 1.6, sL: 1.4, eR: 1.1, eL: 1.2, head: 0.1 };

function craterPts(x, y, rx, ry, seed, n = 16, jag = 0.3) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + (H(seed, i, 1) - 0.5) * 0.25;
    const k = 1 - jag * 0.5 + jag * H(seed, i, 2);
    pts.push([x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k]);
  }
  return pts;
}
function polyPath(ctx, pts) {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
  ctx.closePath();
}

function s46(g, t, F, P, S) {
  const T0 = S.t0;
  const aftT = cue(P, 'afterimage', 0) ?? T0;
  const smashT = cue(P, 'smash_m', 0) ?? T0 + 0.4, crashT = cue(P, 'crash', 0) ?? T0 + 1.0;
  const cutB = smashT + 0.16;
  if (t < cutB) s46Street(g, t, P, S, aftT, smashT, cutB);
  else s46Roof(g, t, P, S, smashT, cutB, crashT);
  drawLines(g, t, P, S, {}, { attackAt: { deku: [780, 180] } });
}

function s46Street(g, t, P, S, aftT, smashT, cutB) {
  const { ctx } = g;
  const T0 = S.t0;
  const bo = boilOf(t);
  const e = t - smashT;
  const cv = keyed([[T0, 1120, 810, 1.55, 0], [smashT - 0.02, 1030, 800, 1.72, 0.02], [cutB, 1130, 770, 1.62, 0.05]], t);
  const d = jolt(t, smashT, 30, 0.14, 9);
  const V = city.view(ctx, 'smoke_street', { cam: shaken(camAt(...cv), d), t, seed: CITY });

  // Deku: still on one knee looking left; Danger Sense; the spin round and the flick
  const dsT = aftT + 0.08, flipT = smashT - 0.2;
  let dp, dFacing;
  if (t < flipT) { dFacing = -1; dp = poseAt([[T0, pose('crouch', { lookX: 0.4 })], [dsT + 0.05, pose('crouch', { headTurn: -0.5, lookX: -0.7 })], [flipT, pose('crouch', { turn: 0 })]], t); }
  else { dFacing = 1; dp = poseAt([[flipT, pose('crouch', { turn: 0 })], [smashT - 0.04, pose('delawareFlick', { lean: -0.1 }), outCubic], [smashT + 0.06, pose('delawareFlick', { lean: 0.1 }), outCubic]], t); }
  const dO = { x: S46.deku[0], y: S46.deku[1], scale: S46.ds, facing: dFacing };

  // Naoya: 24-fps steps in, then blasted back and up
  const steps = FX.afterimageSteps(t, aftT, smashT - 0.06, 4, { fps: 24, ease: (v) => v ** 1.3, alpha: 0.7 });
  const nPose = (us) => lerpPose(pose('dash'), pose('palmTouch'), smooth((us - 0.6) / 0.4));
  const nAt = (us) => mixP(S46.nFrom, S46.nTo, us);
  const hitP = pose('hit', { rot: -0.4 });

  ctx.save();
  V.apply(ctx);
  smokeMass(ctx, t, { cx: 1000, cy: 640, w: 3000, h: 1300, seed: 46, density: 0.8 });
  fireGlows(ctx, t, [[1650, 800, 400], [300, 760, 360]]);
  wisps(ctx, t, { seed: 461, n: 5, x: -300, y: 380, w: 2600, h: 420, r: [140, 240], alpha: 0.45, speed: 40 });
  let NA = null;
  if (e < 0) {
    for (const st of steps) {
      const pp = nAt(st.u);
      const o = { x: pp[0], y: pp[1], scale: S46.ds, facing: -1, t, boil: bo, wind: [0.9, -0.2], ...NAOYA, dirt: 0.2, expression: 'smirk' };
      if (st.ghost) {
        drawFighter(ctx, 'naoya', nPose(st.u), { ...o, colors: GHOST, alpha: st.alpha * 0.8 });
        filmFrame(ctx, pp[0], pp[1] - S46.ds * 520, S46.ds * 640, S46.ds * 760, st.alpha * 0.5);
      } else NA = drawFighter(ctx, 'naoya', nPose(st.u), o);
    }
  } else {
    const np = [S46.nTo[0] + 2600 * e, S46.nTo[1] - 210 - 1100 * e];
    NA = drawFighter(ctx, 'naoya', hitP, { x: np[0], y: np[1], anchor: 'pelvis', scale: S46.ds, facing: -1, t, boil: bo, wind: [-1, 0.5], ...NAOYA, dirt: 0.3, expression: 'shocked' });
  }
  const DA = drawFighter(ctx, 'deku', dp, { ...dO, ...DEKU, cape: 'shredded', t, boil: bo, wind: [-0.4 * dFacing, -0.3], expression: t < flipT ? 'determined' : 'shout', dirt: 0.6, glowEyes: t < dsT ? 0.6 : 1 });
  cowl(ctx, DA, t, { level: t < flipT ? 0.5 : 0.8, seed: 16 });
  if (DA) FX.dangerSense(ctx, DA.head[0], DA.head[1], 50, { t, t0: dsT, dur: 0.6, seed: 5, n: 7 });
  // the blast: air rings and a cone of compressed air off the fingertip
  const tip = DA && okP(DA.tipR) ? DA.tipR : [S46.deku[0] + 120, S46.deku[1] - 200];
  if (e >= 0) {
    for (let i = 0; i < 4; i++) {
      const q = clamp((e - i * 0.025) / 0.22);
      if (q <= 0 || q >= 1) continue;
      const r = 40 + 520 * outCubic(q), cx = tip[0] + r * 0.55;
      ctx.save();
      ctx.globalAlpha = 0.9 * (1 - q);
      ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 18 * (1 - q) + 2;
      ctx.beginPath(); ctx.ellipse(cx, tip[1], r * 0.35, r * 0.75, 0, -1.3, 1.3); ctx.stroke();
      ctx.strokeStyle = '#B8FFD0'; ctx.lineWidth = 4 * (1 - q) + 1;
      ctx.beginPath(); ctx.ellipse(cx - 10, tip[1], r * 0.33, r * 0.72, 0, -1.2, 1.2); ctx.stroke();
      ctx.restore();
    }
    K.shockRing(ctx, tip[0], tip[1], 30 + 240 * outCubic(e / 0.18), { width: 30 * (1 - clamp(e / 0.18)), alpha: 0.9 * (1 - clamp(e / 0.18)), squash: 1, halo: 0.3 });
  }
  ctx.restore();
  V.front(ctx);

  wisps(ctx, t, { seed: 462, n: 4, x: -500, y: 800, w: 2800, h: 320, r: [260, 380], alpha: 0.5, speed: 50 });
  murk(ctx, 0.85);
  if (e >= 0) {
    const ts = V.toScreen(tip[0], tip[1]);
    K.speedStreaks(ctx, { angle: -0.35, n: 34, color: '#FFFFFF', alpha: 0.55, seed: 46, t, speed: 3600, w: SW, h: SH, thick: 5 });
    glow(ctx, ts[0], ts[1], 380, '#B8FFD0', 0.6 * Math.exp(-e / 0.1));
  }
  if (fIn(t, aftT) === 0) wash(ctx, '#CFF6FF', 0.14);
  const tS = V.toScreen(tip[0], tip[1]);
  impactBW(ctx, t, smashT, { at: [tS[0] + 120, tS[1]], seed: 46, frames: 2, neg: [false, true], inner: 160 }, (ink) => {
    V.apply(ctx);
    drawFighter(ctx, 'deku', dp, { ...dO, ...DEKU, cape: 'shredded', t, silhouette: ink });
    drawFighter(ctx, 'naoya', hitP, { x: S46.nTo[0] + 40, y: S46.nTo[1] - 220, anchor: 'pelvis', scale: S46.ds, facing: -1, t, ...NAOYA, silhouette: ink });
  });
}

/** Naoya's flight in S46 B: up out of the smoke at the lower left, back-first into the billboard on `crash`. */
function s46Fly(t, cutB, crashT) {
  const s = clamp((t - cutB) / Math.max(0.05, crashT - cutB));
  const q = s * (1.2 - 0.2 * s);                       // still fast when he hits
  return { p: bez([300, 1080], [640, 160], S54B.in, q), sc: lerp(0.52, S54B.sc, q), q };
}

function s46Roof(g, t, P, S, smashT, cutB, crashT) {
  const { ctx } = g;
  const T1 = S.t1;
  const bo = boilOf(t);
  const e = t - crashT;
  const cv = keyed([[cutB, 1060, 430, 0.92, -0.02], [crashT, 1200, 390, 1.04, 0], [T1, 1250, 380, 1.12, 0.01]], t);
  const d = jolt(t, crashT, 26, 0.16, 11);
  const V = city.view(ctx, 'rooftops', { cam: shaken(camAt(...cv), d), t, seed: CITY });
  const fl = s46Fly(t, cutB, crashT);
  const top = S54B.y - S54B.h * S54B.legs - S54B.h;

  ctx.save();
  V.apply(ctx);
  // the smoke filling the street below, welling up over the roofline
  smokeMass(ctx, t, { cx: 520, cy: 1060, w: 2300, h: 620, seed: 47, density: 0.75 });
  city.billboard(ctx, S54B.x, S54B.y, S54B.w, S54B.h, { seed: 4, damage: 0.15, legs: S54B.legs, lit: 0.5 });
  // the dent (S54's), snapping in on the crash
  const [cx, cy] = S54B.in;
  if (e >= 0) {
    ctx.save();
    ctx.beginPath(); ctx.rect(S54B.x - S54B.w / 2, top, S54B.w, S54B.h); ctx.clip();
    const k = outCubic((fIn(t, crashT) + 1) / 3);
    polyPath(ctx, craterPts(cx, cy - 40, 150 * k, 210 * k, 77, 18, 0.35));
    ctx.fillStyle = 'rgba(30,20,40,0.35)'; ctx.fill();
    K.groundCracks(ctx, cx, cy - 60, 360, { seed: 78, n: 10, grow: outCubic(e / 0.2), squash: 1, color: '#1E1426', lip: 'rgba(255,220,180,0.45)', width: 5 });
    ctx.restore();
  }
  // Naoya: tumbling up out of the smoke, trailing it; pinned in the panel from the crash
  let NA;
  if (e < 0) {
    for (let i = 7; i >= 1; i--) {
      const tk = t - i * 0.035;
      if (tk < cutB) continue;
      const f = s46Fly(tk, cutB, crashT);
      const r = 46 * f.sc / 0.36 * (1 + i * 0.18);
      ctx.save();
      ctx.globalAlpha = 0.55 * (1 - i / 8);
      ctx.fillStyle = SMK[2];
      ctx.beginPath(); ctx.arc(f.p[0], f.p[1], r, 0, TAU); ctx.fill();
      ctx.restore();
    }
    const spinR = lerp(-1.1, 0, smooth(fl.q * 1.15));
    NA = drawFighter(ctx, 'naoya', lerpPose(pose('hit', { rot: spinR }), pose('hit', NAOYA_PINNED), smooth((fl.q - 0.5) / 0.5)), {
      x: fl.p[0], y: fl.p[1], anchor: 'pelvis', scale: fl.sc, facing: 1, t, boil: bo, wind: [-0.8, 0.9], ...NAOYA, dirt: 0.3, expression: 'shocked',
    });
  } else {
    NA = drawFighter(ctx, 'naoya', pose('hit', NAOYA_PINNED), {
      x: cx + 3 * Math.exp(-e * 8) * Math.sin(e * 40), y: cy, anchor: 'pelvis', scale: S54B.sc, facing: 1, t, boil: bo, wind: [0.3, -0.5], ...NAOYA, dirt: 0.35, expression: 'hurt',
    });
    FX.metalSparks(ctx, cx, cy - 40, { t, t0: crashT, dir: -Math.PI / 2, n: 28, seed: 48, spread: 3.0, speed: 800, size: 0.7 });
    K.debris(ctx, { seed: 49, t, t0: crashT, x: cx, y: cy - 40, n: 18, speed: 820, spread: 2.6, angle: -Math.PI / 2, gravity: 2200, size: 15, colors: PANEL, ground: S54B.y });
    dustBurst(ctx, t, crashT, cx - 170, cy + 120, 70, { seed: 50, grow: 0.3, life: 0.8, alpha: 0.65, flat: 0.3 });
    dustBurst(ctx, t, crashT, cx + 180, cy - 160, 60, { seed: 51, grow: 0.3, life: 0.8, alpha: 0.6, flat: 0.3 });
    if (e < 0.3) K.shockRing(ctx, cx, cy - 40, 60 + 380 * outCubic(e / 0.3), { width: 30 * (1 - e / 0.3), alpha: 0.85 * (1 - e / 0.3), squash: 0.8, halo: 0.25 });
  }
  ctx.restore();
  V.front(ctx);

  if (e < 0) K.speedStreaks(ctx, { angle: -0.85, n: 26, color: '#FFFFFF', alpha: 0.35, seed: 47, t, speed: 3000, w: SW, h: SH, thick: 4 });
  FX.impactFlash(ctx, { t, t0: crashT, color: '#FFF4DC', dur: 0.16, alpha: 0.45 });
  ash(ctx, t, 46, 0.75);
}

// ============================================================================================ S47
// Bakugo, low in the smoke, palms popping: "Clear!" On `explode_m` he spins in a ring of blasts and the shock ring
// tears the smoke off the street from him outward (the smoke street drawn on its own layer with a widening ragged
// hole over the clear boulevard), the last of it rolling away. Levi is caught exposed in mid-air; on `whoosh` he swings
// across and the camera tilts up after him.

const S47 = { b: [820, 990], hook: [1760, -380] };

function s47Levi(t, T0, swT, T1) {
  return keyed([[T0, 1520, 360], [swT - 0.2, 1440, 330], [swT, 1330, 285], [T1, 1150, 250]], t);
}

function s47(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0, T1 = S.t1;
  const blastT = cue(P, 'explode_m', 0) ?? T0 + 0.4, swT = cue(P, 'whoosh', 0) ?? T0 + 0.8;
  const bo = boilOf(t);
  const e = t - blastT;
  const cv = keyed([[T0, 880, 770, 1.42, 0], [blastT, 860, 760, 1.48, 0], [blastT + 0.22, 940, 650, 1.08, -0.01], [swT, 1030, 520, 1.0, -0.02], [T1, 1070, 450, 1.06, -0.02]], t);
  const d = sumJ(jolt(t, blastT, 28, 0.16, 12), jolt(t, swT, 6, 0.1, 13));
  const cam = shaken(camAt(...cv), d);
  const V = city.view(ctx, 'wide_boulevard', { cam, t, seed: CITY });
  const bs = V.scaleAt ? V.scaleAt(S47.b[1]) : 0.28;
  const center = [S47.b[0], S47.b[1] - 150 * bs / 0.28];
  const R = e < 0 ? 0 : 3900 * Math.pow(e, 0.9);

  // Levi (behind the smoke until the hole reaches him)
  const lp = s47Levi(t, T0, swT, T1);
  const lPose = poseAt([[T0, pose('odmSwing', { rot: -0.1 })], [swT - 0.15, pose('odmSwing', { rot: -0.25, lookY: 0.6, headTurn: -0.3 })], [swT + 0.1, pose('odmSwing', { rot: 0.1, lookY: 0.7 }), outCubic], [T1, pose('odmSwing', { rot: 0.05, lookY: 0.8 })]], t);
  ctx.save();
  V.apply(ctx);
  const LA = drawFighter(ctx, 'levi', lPose, { x: lp[0], y: lp[1], anchor: 'pelvis', scale: 0.29, facing: -1, t, boil: bo, wind: [0.9, -0.1], expression: e < 0.25 ? 'focused' : 'shocked', dirt: 0.3 });
  if (LA && LA.wireR) wire(ctx, LA.wireR, S47.hook, 0, { width: 2.6 });
  if (LA && LA.nozzle) FX.gasPuff(ctx, LA.nozzle[0], LA.nozzle[1], { t, t0: swT - 0.04, dir: 0.4, seed: 14, size: 1.0 });
  ctx.restore();

  // the smoke street on its own layer, holed out by the blast
  if (R < 2700 && e < 0.66 && g.layer) {
    const L = g.layer('fsCounterA-smoke');
    const lc = L.ctx;
    city.view(lc, 'smoke_street', { cam, t, seed: CITY });
    lc.save();
    V.apply(lc);
    smokeMass(lc, t, { cx: 960, cy: 560, w: 3000, h: 1300, seed: 47, density: 0.8 });
    wisps(lc, t, { seed: 471, n: 6, x: -300, y: 300, w: 2600, h: 600, r: [150, 260], alpha: 0.55, speed: 40 });
    if (R > 0) {
      lc.globalCompositeOperation = 'destination-out';
      lc.fillStyle = '#000';
      lc.beginPath();
      lc.arc(center[0], center[1], R * 0.9, 0, TAU);
      const n = 26;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + H(47, i, 1) * 0.2, rr = R * (0.08 + 0.09 * H(47, i, 2));
        const px = center[0] + Math.cos(a) * R * 0.9, py = center[1] + Math.sin(a) * R * 0.9;
        lc.moveTo(px + rr, py); lc.arc(px, py, rr, 0, TAU);
      }
      lc.fill();
      lc.globalCompositeOperation = 'source-over';
    }
    lc.restore();
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 1 - smooth((e - 0.45) / 0.2);
    ctx.drawImage(L.canvas, 0, 0);
    ctx.restore();
  }

  // Bakugo: palms popping in the smoke, the spin, a crouch looking up
  const spinOn = e > -0.06 && e < 0.32;
  const bFacing = spinOn ? (Math.floor(fr(t) / 2) % 2 ? -1 : 1) : 1;
  const bPose = e < -0.06 ? poseAt([[T0, pose('crouch')], [T0 + 0.18, pose('clusterHands', { lean: 0.1 })], [blastT - 0.06, pose('crouch', { sR: 1.4, sL: 1.3 })]], t)
    : spinOn ? pose('howitzerSpin', { air: 0.3, lift: 60 }) : lerpPose(pose('crouch', { headTurn: 0.2, lookY: -0.7, lookX: 0.6 }), pose('stance', { lookY: -0.8, lookX: 0.7, head: -0.3 }), smooth((e - 0.6) / 0.4));
  const bO = { x: S47.b[0], y: S47.b[1], scale: bs, facing: bFacing };
  ctx.save();
  V.apply(ctx);
  // the ring of blasts round him
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.3, t0 = blastT + i * 0.025;
    FX.explosion(ctx, center[0] + Math.cos(a) * 150 * bs / 0.28, center[1] + Math.sin(a) * 90 * bs / 0.28, 95 * bs / 0.28, { t, t0, seed: 470 + i, size: 'blast', debris: false, smoke: false, alpha: 1 - smooth((t - t0 - 0.28) / 0.3) });
  }
  FX.explosion(ctx, center[0], center[1] - 20, 160 * bs / 0.28, { t, t0: blastT + 0.01, seed: 486, size: 'blast', debris: true, smoke: false, ground: S47.b[1], alpha: 1 - smooth((e - 0.32) / 0.3) });
  const BA = drawFighter(ctx, 'bakugo', bPose, { ...bO, ...BAKU, t, boil: bo, wind: e < 0 ? [0.2, -0.4] : [0.6, -0.8], expression: e < -0.25 ? 'grin' : e < 0.3 ? 'shout' : 'grin', dirt: 0.45 });
  if (BA && e < 0) {
    for (const [hand, t0, sd] of [[BA.handR, T0 + 0.05, 1], [BA.handL, T0 + 0.25, 2], [BA.handR, blastT - 0.12, 3]]) {
      if (okP(hand)) FX.explosion(ctx, hand[0], hand[1], 34, { t, t0, seed: 480 + sd, size: 'pop', debris: false, smoke: false });
    }
    for (const hand of [BA.handR, BA.handL]) if (okP(hand)) glow(ctx, hand[0], hand[1], 90, '#FFB13B', 0.45 + 0.2 * Math.sin(t * 31));
  }
  ctx.restore();

  // the smoke rolling away with the ring, the ring itself
  if (e >= 0 && e < 0.7) {
    const q = clamp(e / 0.7);
    const sc = V.toScreen(center[0], center[1]);
    const Rs = R * (cam.zoom || 1);
    ctx.save();
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * TAU + H(48, i, 1) * 0.25;
      const rr = (120 + 120 * H(48, i, 2)) * (1 + q);
      const px = sc[0] + Math.cos(a) * (Rs + rr * 0.4), py = sc[1] + Math.sin(a) * (Rs + rr * 0.4) * 0.8;
      ctx.globalAlpha = 0.75 * (1 - q);
      ctx.fillStyle = SMK[2];
      ctx.beginPath(); ctx.arc(px, py, rr, 0, TAU); ctx.fill();
      ctx.globalAlpha = 0.6 * (1 - q);
      ctx.strokeStyle = SMK[3]; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(px, py, rr * 0.9, a - 0.9, a + 0.2); ctx.stroke();
    }
    ctx.restore();
    if (e < 0.45) K.shockRing(ctx, sc[0], sc[1], Rs * 0.92, { width: 60 * (1 - e / 0.45), alpha: 0.9 * (1 - e / 0.45), squash: 0.8, halo: 0.35 });
  }
  V.front(ctx);
  if (e < 0) murk(ctx, 0.7);
  FX.impactFlash(ctx, { t, t0: blastT, color: '#FFE9B0', dur: 0.18, alpha: 0.55 });
  K.speedStreaks(ctx, { angle: Math.PI * 0.85, n: 18, color: '#FFFFFF', alpha: 0.28 * bell(t, swT + 0.05, 0.1, 0.35), seed: 47, t, speed: 2400, w: SW, h: SH, thick: 3 });
  ash(ctx, t, 47, e < 0 ? 0.3 : 0.8);
  drawLines(g, t, P, S, { bakugo: BA ? V.toScreen(BA.head[0], BA.head[1]) : null });
}

// ============================================================================================ S48
// Low and close on Bakugo, the cleared street and the dusk sky behind: Levi dives in from the upper right on his
// wire. Bakugo's right palm comes up at him, the camera pushes in as it charges, and on `flash` STUN GRENADE whites
// out the frame; as it fades Levi is reeling, an arm over his eyes.

const S48 = { b: [600, 1000], bs: 0.47, hook: [1900, -300] };

function s48Levi(t, T0, flashT, T1) {
  return keyed([[T0, 1700, 430], [flashT, 1460, 560], [flashT + 0.35, 1440, 575], [T1, 1420, 610]], t);
}

function s48(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0, T1 = S.t1;
  const flashT = cue(P, 'flash', 0) ?? T0 + 0.4;
  const bo = boilOf(t);
  const e = t - flashT;
  const cv = keyed([[T0, 960, 570, 1.1, 0.03], [flashT - 0.03, 1010, 560, 1.28, 0.05], [flashT + 0.3, 990, 570, 1.2, 0.04], [T1, 980, 575, 1.16, 0.03]], t);
  const d = jolt(t, flashT, 16, 0.14, 15);
  const V = city.view(ctx, 'wide_boulevard', { cam: shaken(camAt(...cv), d), t, seed: CITY });

  const lp = s48Levi(t, T0, flashT, T1);
  const lsc = lerp(0.22, 0.28, smooth((t - T0) / Math.max(0.05, flashT - T0)));
  const blind = pose('hit', { sR: 2.6, eR: 2.2, head: -0.2, rot: -0.2 });
  const lPose = poseAt([[T0, pose('odmLaunch', { rot: 0.35 })], [flashT - 0.02, pose('slashC', { air: 1, rot: 0.2 })], [flashT + 0.1, blind, outCubic], [T1, lerpPose(blind, pose('fall'), 0.3)]], t);
  const bO = { x: S48.b[0], y: S48.b[1], scale: S48.bs, facing: 1 };
  const bJ = joints('bakugo', pose('grenade'), bO);
  const aim = unit(bJ.shoulderR, lp);
  const raise = smooth((t - T0 - 0.05) / 0.25);
  let bPose = lerpPose(pose('stance', { lookY: -0.5, lookX: 0.6 }), pose('grenade', { lookY: -0.6, lookX: 0.7 }), raise);
  if (raise > 0.01) bPose = reach(bPose, 'handR', add(bJ.shoulderR, aim, 175 * raise + 60), { who: 'bakugo', ...bO });

  ctx.save();
  V.apply(ctx);
  // leftover smoke drifting off at the edges
  wisps(ctx, t, { seed: 481, n: 5, x: -400, y: 700, w: 2800, h: 400, r: [160, 260], alpha: 0.35, speed: 60 });
  const LA = drawFighter(ctx, 'levi', lPose, { x: lp[0], y: lp[1], anchor: 'pelvis', scale: lsc, facing: -1, t, boil: bo, wind: [0.9, -0.3], expression: e < 0.05 ? 'focused' : 'eyesShut', dirt: 0.35 });
  if (LA && LA.wireR && e < 0.2) wire(ctx, LA.wireR, S48.hook, 0, { width: 2.4, alpha: 1 - smooth(e / 0.2) });
  const BA = drawFighter(ctx, 'bakugo', bPose, { ...bO, ...BAKU, t, boil: bo, wind: [-0.5, -0.4], expression: t < T0 + 0.5 ? 'shout' : 'grin', dirt: 0.45 });
  const palm = BA && okP(BA.handR) ? BA.handR : add(bJ.shoulderR, aim, 200);
  // the charge: sparks crackling in the palm, a growing white-hot glow
  const ch = smooth((t - T0 - 0.12) / Math.max(0.05, flashT - T0 - 0.12));
  if (e < 0) {
    glow(ctx, palm[0], palm[1], 60 + 160 * ch, '#FFF1B0', 0.4 + 0.5 * ch);
    K.sparkles(ctx, { seed: 48, t, cx: palm[0], cy: palm[1], spread: 50 + 60 * ch, n: 8, size: 18, color: '#FFFFFF', glow: '#FFD27A', rate: 3 });
  }
  FX.stunFlash(ctx, palm[0], palm[1], { t, t0: flashT, size: 1.2 });
  ctx.restore();
  V.front(ctx);
  ash(ctx, t, 48, 0.6);
  drawLines(g, t, P, S, { bakugo: BA ? V.toScreen(BA.head[0], BA.head[1]) : null }, { attackAt: { bakugo: [SW / 2, 170] } });
}

// ============================================================================================ S49
// A: close on Levi in the white glare, eyes squeezed shut, his head tilting to listen; a blade glints up past his
// face. On `slash` it cuts to B (street_side): Levi drops on Bakugo from the right in a reverse-grip cut; Bakugo
// throws up his right gauntlet; on `clang` the blade bites (impact frame, sparks): the gauntlet cracks, Levi's right
// blade snaps and the half spins away; Levi rebounds to a crouch, still blind; on `spark` the crack spits sparks.

const S49 = { b: [760, 930], sc: 0.3 };

function s49(g, t, F, P, S) {
  const T0 = S.t0;
  const slashT = cue(P, 'slash', 0) ?? T0 + 0.4;
  const clangT = cue(P, 'clang', 0) ?? T0 + 0.6, sparkT = cue(P, 'spark', 0) ?? T0 + 0.8;
  const cutB = slashT - 0.04;
  if (t < cutB) s49Face(g, t, P, S, cutB);
  else s49Strike(g, t, P, S, cutB, slashT, clangT, sparkT);
}

function s49Face(g, t, P, S, cutB) {
  const { ctx } = g;
  const T0 = S.t0;
  const u = clamp((t - T0) / Math.max(0.05, cutB - T0));
  const bo = boilOf(t);
  // the flash's afterglow: a white field cooling to a pale violet, lens rings drifting
  ctx.fillStyle = '#F4F1FA';
  ctx.fillRect(-10, -10, SW + 20, SH + 20);
  const gr = ctx.createRadialGradient(1300, 380, 50, 1300, 380, 1400);
  gr.addColorStop(0, '#FFFFFF'); gr.addColorStop(1, '#C9BFD8');
  ctx.save(); ctx.globalAlpha = 0.6 + 0.3 * u; ctx.fillStyle = gr; ctx.fillRect(-10, -10, SW + 20, SH + 20); ctx.restore();
  for (let i = 0; i < 3; i++) ring(ctx, 1300 - i * 260 - 60 * u, 380 + i * 150, 90 + i * 60, 6, 0.25, '#B8C8FF');
  const r = 300 + 20 * u;
  drawFace(ctx, 'levi', 930, 560, r, {
    expression: 'eyesShut', turn: lerp(-0.2, -0.42, smooth(u)), tilt: lerp(0.04, -0.08, smooth(u)), look: [-0.4, 0], t, boil: bo, wind: [0.4, -0.3], dirt: 0.35, sweat: 0.4,
  });
  // the blade rising past his face
  const gu = smooth((u - 0.45) / 0.5);
  if (gu > 0.01) looseBlade(ctx, lerp(1500, 1280, gu), lerp(1180, 640, gu), -1.25, 900, 46, { glint: gu > 0.6 ? 1 : 0 });
  K.concentrationLines(ctx, { cx: 930, cy: 520, n: 110, inner: 520, outer: 1500, color: '#2A2440', alpha: 0.35, seed: 49, boil: Math.floor(fr(t) / 2) });
  wash(ctx, '#FFFFFF', 0.35 * (1 - u));
}

function s49Strike(g, t, P, S, cutB, slashT, clangT, sparkT) {
  const { ctx } = g;
  const T1 = S.t1;
  const bo = boilOf(t);
  const e = t - clangT;
  const cv = keyed([[cutB, 1020, 690, 1.5, 0], [clangT, 920, 680, 1.78, -0.02], [clangT + 0.25, 960, 700, 1.6, -0.01], [T1, 1030, 730, 1.36, 0]], t);
  const d = sumJ(jolt(t, clangT, 26, 0.14, 16), jolt(t, sparkT, 8, 0.1, 17));
  const V = city.view(ctx, 'street_side', { cam: shaken(camAt(...cv), d), t, seed: CITY });

  // Bakugo: the guard up on the cut, rocked back on the clang, then a look at the cracked gauntlet
  const bx = S49.b[0] - 46 * outCubic(e / 0.18);
  const bO = { x: bx, y: S49.b[1], scale: S49.sc, facing: 1 };
  const bPose = poseAt([[cutB, pose('stance')], [slashT + 0.05, pose('block', { lookY: -0.3 }), outCubic], [clangT + 0.06, pose('block', { lean: -0.2, head: -0.2 }), outCubic],
    [sparkT + 0.1, pose('block', { lean: -0.1, lookX: 0.3, lookY: 0.4, headTurn: 0.2 })], [T1, pose('stance', { sR: 0.9, eR: 1.6, lookX: 0.3, lookY: 0.3 })]], t);
  const bJ = joints('bakugo', bPose, bO);
  const C = mixP(bJ.elbowR, bJ.wristR, 0.55);           // where the blade bites the gauntlet

  // Levi: dropping in from the upper right, the strike, the rebound to a crouch
  const lpK = [[cutB, 1300, 520], [clangT, C[0] + 190, C[1] - 10], [clangT + 0.06, C[0] + 215, C[1] - 40], [clangT + 0.42, 1260, 760], [T1, 1275, 800]];
  const lp = keyed(lpK, t);
  const landed = t > clangT + 0.42;
  const lPose = landed ? pose('land', { expr: 'eyesShut' })
    : poseAt([[cutB, pose('slashC', { air: 1, rot: 0.3 })], [clangT, pose('slashA', { air: 1 }), inCubic], [clangT + 0.15, pose('spin', { rot: 1.2 }), outCubic], [clangT + 0.42, pose('land')]], t);
  const lO = landed ? { x: 1275, y: S49.b[1] } : { x: lp[0], y: lp[1], anchor: 'pelvis' };
  const cracked = reached(t, clangT);

  ctx.save();
  V.apply(ctx);
  wisps(ctx, t, { seed: 491, n: 4, x: -300, y: 500, w: 2600, h: 300, r: [120, 200], alpha: 0.3, speed: 50 });
  const BA = drawFighter(ctx, 'bakugo', bPose, { ...bO, ...BAKU, gauntletR: cracked ? 'cracked' : 'ok', t, boil: bo, wind: [-0.5, -0.3], expression: e < 0 ? 'angry' : e < 0.35 ? 'shocked' : 'angry', dirt: 0.5 });
  const LA = drawFighter(ctx, 'levi', lPose, { ...lO, scale: S49.sc, facing: -1, t, boil: bo, wind: [0.7, -0.4], expression: 'eyesShut', dirt: 0.35, bladeR: cracked ? 'broken' : 'ok' });
  // the cut's arc, the bite, the snapped half-blade spinning away
  FX.slashArc(ctx, C[0] + 90, C[1] - 60, 150, -0.6, 2.3, { t, t0: slashT, width: 26, life: 0.3, sweep: 0.12 });
  FX.metalSparks(ctx, C[0], C[1], { t, t0: clangT, dir: -2.3, n: 36, seed: 49, spread: 2.2, speed: 900, size: 0.8 });
  const fc = fIn(t, clangT);
  if (fc >= 0 && fc < 4) K.twinkle(ctx, C[0], C[1], 90 * (1 - fc / 5), { rot: 0.3, color: '#FFFFFF', glow: '#FFF3B0' });
  if (e >= 0 && e < 1.2) {
    const q = e;
    const bp = [C[0] + 260 * q, C[1] - 620 * q + 1300 * q * q];
    if (bp[1] < S49.b[1] - 6) looseBlade(ctx, bp[0], bp[1], 0.5 + 17 * q, 110, 10, { broken: true });
    else looseBlade(ctx, Math.min(bp[0], C[0] + 520), S49.b[1] - 6, 0.08, 110, 10, { broken: true });
  }
  // the crack spitting sparks
  const g0 = BA && BA.forearmR ? mixP(BA.forearmR[0], BA.forearmR[1], 0.55) : C;
  if (cracked) {
    FX.explosion(ctx, g0[0], g0[1], 26, { t, t0: sparkT, seed: 491, size: 'pop', debris: false, smoke: false, alpha: 1 - smooth((t - sparkT - 0.15) / 0.15) });
    FX.metalSparks(ctx, g0[0], g0[1], { t, t0: sparkT, dir: -1.4, n: 18, seed: 492, spread: 2.4, speed: 520, size: 0.55 });
    FX.metalSparks(ctx, g0[0], g0[1], { t, t0: sparkT + 0.33, dir: -1.8, n: 8, seed: 493, spread: 2, speed: 380, size: 0.45 });
  }
  dustBurst(ctx, t, clangT + 0.42, 1275, S49.b[1] - 3, 60, { seed: 494, grow: 0.25, life: 0.7, alpha: 0.7, flat: 0.55 });
  dustBurst(ctx, t, clangT, bx - 20, S49.b[1] - 3, 50, { seed: 495, grow: 0.2, life: 0.6, alpha: 0.65, flat: 0.6 });
  ctx.restore();
  V.front(ctx);

  K.speedStreaks(ctx, { angle: Math.PI * 0.8, n: 20, color: '#FFFFFF', alpha: 0.3 * bell(t, slashT, 0.06, 0.18), seed: 49, t, speed: 2600, w: SW, h: SH, thick: 4 });
  wash(ctx, '#FFFFFF', 0.4 * (1 - smooth((t - cutB) / 0.35)));
  FX.impactFlash(ctx, { t, t0: clangT, color: '#FFF6E0', dur: 0.14, alpha: 0.4 });
  FX.impactFlash(ctx, { t, t0: sparkT, color: '#FFD08A', dur: 0.1, alpha: 0.2 });
  ash(ctx, t, 49, 0.7);
  const cS = V.toScreen(C[0], C[1]);
  impactBW(ctx, t, clangT, { at: cS, seed: 49, frames: 2, neg: [false, true], inner: 150 }, (ink) => {
    V.apply(ctx);
    drawFighter(ctx, 'bakugo', bPose, { ...bO, ...BAKU, gauntletR: 'cracked', t, silhouette: ink });
    drawFighter(ctx, 'levi', lPose, { ...lO, scale: S49.sc, facing: -1, t, silhouette: ink, bladeR: 'broken' });
  });
  drawLines(g, t, P, S, {});
}

// ============================================================================================ S50
// CLUSTER, side-on (street_side). Bakugo plants and thrusts both palms: on each `explode_s` a pop climbs the air toward
// Levi, who has zipped up onto a facade wire; the first `explode_m` bursts under him, the second right on his gas
// tank (impact frame) and his left blade snaps. On `gas` the dented tank sputters in coughs of gas and black smoke,
// the wire's hook tears out and he drops; on `thud` he hits the street, rolls and comes up on one knee, blades broken.

const S50 = { b: [760, 930], sc: 0.3, hook: [1700, -260], land: [1560, 930] };

/** Levi's pelvis in S50: rising on the wire, then blown up by the second blast and falling to the street on `thud`. */
function s50Levi(t, T0, m0, hitT, thudT) {
  if (t < hitT) return keyed([[T0, 1290, 560], [T0 + 0.4, 1390, 400], [m0, 1458, 335], [hitT, 1480, 322]], t);
  const e = Math.min(t, thudT) - hitT, T = Math.max(0.2, thudT - hitT);
  const y1 = S50.land[1] - 70, gr = 1500;
  const vy = (y1 - 322 - 0.5 * gr * T * T) / T;
  return [lerp(1480, S50.land[0], e / T), 322 + vy * e + 0.5 * gr * e * e];
}

function s50(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0, T1 = S.t1;
  const pops = [0, 1, 2].map((i) => cue(P, 'explode_s', i) ?? T0 + 0.4 + 0.2 * i);
  const m0 = cue(P, 'explode_m', 0) ?? T0 + 1.0, hitT = cue(P, 'explode_m', 1) ?? T0 + 1.2;
  const gasT = cue(P, 'gas', 0) ?? T0 + 1.6, thudT = cue(P, 'thud', 0) ?? T0 + 2.4;
  const bo = boilOf(t);
  const cv = keyed([[T0, 900, 700, 1.3, 0], [pops[0], 990, 620, 1.12, -0.01], [pops[2], 1200, 480, 1.02, -0.02], [m0, 1370, 420, 1.1, -0.02],
    [hitT, 1450, 390, 1.24, -0.03], [gasT, 1530, 430, 1.3, -0.02], [thudT, 1570, 760, 1.3, 0], [T1, 1610, 790, 1.72, 0.01]], t);
  const d = sumJ(...pops.map((p, i) => jolt(t, p, 6, 0.08, 20 + i)), jolt(t, m0, 16, 0.12, 24), jolt(t, hitT, 26, 0.16, 25), jolt(t, thudT, 20, 0.14, 26));
  const V = city.view(ctx, 'street_side', { cam: shaken(camAt(...cv), d), t, seed: CITY });

  // Bakugo
  const bO = { x: S50.b[0], y: S50.b[1], scale: S50.sc, facing: 1 };
  const bPose = poseAt([[T0, pose('stance')], [T0 + 0.2, pose('clusterHands', { lean: 0.15, lookY: -0.5 }), outCubic], [hitT + 0.2, pose('clusterHands', { lean: 0.1, lookY: -0.6 })], [T1, pose('stance', { lookY: -0.2 })]], t);
  // Levi
  const lp = s50Levi(t, T0, m0, hitT, thudT);
  const rolled = t > thudT;
  const rollK = clamp((t - thudT) / 0.42);
  const kneel = pose('kneelSpent', { expr: 'tired' });
  let lPose, lO;
  if (!rolled) {
    const blown = pose('fall', { rot: -0.6 + 1.5 * smooth((t - hitT) / 0.8) });
    lPose = poseAt([[T0, pose('odmSwing', { rot: -0.2 })], [m0 - 0.05, pose('odmSwing', { rot: -0.1, lookY: 0.6 })], [m0 + 0.08, pose('air', { lookY: 0.8 }), outCubic], [hitT, pose('air', { lookY: 0.6 })], [hitT + 0.1, pose('hit', { rot: -0.6 }), outCubic], [gasT + 0.1, blown]], t);
    lO = { x: lp[0], y: lp[1], anchor: 'pelvis' };
  } else if (rollK < 1) {
    const rx = lerp(S50.land[0], S50.land[0] + 60, rollK);
    lPose = pose('crouch', { rot: -TAU * outCubic(rollK), air: 1, lift: -260 });
    lO = { x: rx, y: S50.land[1] - 110 + 30 * Math.sin(rollK * Math.PI), anchor: 'pelvis' };
  } else {
    lPose = lerpPose(pose('crouch'), kneel, smooth((t - thudT - 0.42) / 0.25));
    lO = { x: S50.land[0] + 60, y: S50.land[1] };
  }
  const lHit = reached(t, hitT);

  ctx.save();
  V.apply(ctx);
  wisps(ctx, t, { seed: 501, n: 4, x: -300, y: 520, w: 2900, h: 300, r: [120, 200], alpha: 0.28, speed: 50 });
  // the wire to the facade (until the hook tears out on the sputter)
  const BA = drawFighter(ctx, 'bakugo', bPose, { ...bO, ...BAKU, gauntletR: 'cracked', t, boil: bo, wind: [-0.4, -0.5], expression: t < T0 + 0.2 ? 'grin' : t < hitT + 0.3 ? 'shout' : 'grin', dirt: 0.5 });
  if (BA && BA.forearmR) {
    const g0 = mixP(BA.forearmR[0], BA.forearmR[1], 0.55);
    for (let i = 0; i < 4; i++) FX.metalSparks(ctx, g0[0], g0[1], { t, t0: T0 + 0.5 + i * 0.7, dir: -1.6, n: 6, seed: 500 + i, spread: 2, speed: 300, size: 0.4 });
  }
  const LA = drawFighter(ctx, 'levi', lPose, {
    ...lO, scale: S50.sc, facing: -1, t, boil: bo, wind: t < hitT ? [0.6, 0.4] : [0.2, -1], expression: t < m0 ? 'annoyed' : rolled && rollK >= 1 ? 'annoyed' : 'hurt',
    dirt: lHit ? 0.45 : 0.35, bladeR: 'broken', bladeL: lHit ? 'broken' : 'ok',
  });
  if (LA && LA.wireR && t < gasT) wire(ctx, LA.wireR, S50.hook, t > hitT ? 30 * smooth((t - hitT) / 0.3) : 0, { width: 2.6 });
  if (t >= gasT && t < gasT + 0.6 && LA && LA.wireR) {
    const q = (t - gasT) / 0.6;
    const tipW = [lerp(S50.hook[0], LA.wireR[0] + 120, outCubic(q)), lerp(S50.hook[1], LA.wireR[1] - 260, outCubic(q)) + 300 * q * q];
    wire(ctx, LA.wireR, tipW, 80 * q, { width: 2.4, alpha: 1 - q });
  }
  // the chain: pops climbing from his palms to Levi, then the two blasts
  const hands = BA && okP(BA.handR) ? BA.handR : [S50.b[0] + 100, S50.b[1] - 220];
  const target = s50Levi(m0, T0, m0, hitT, thudT);
  const pathAt = (s) => bez(hands, [1060, 400], add(target, [-30, 60]), s);
  pops.forEach((tp, i) => {
    const p = pathAt([0.25, 0.5, 0.73][i]);
    FX.explosion(ctx, p[0], p[1], [60, 72, 84][i], { t, t0: tp, seed: 510 + i, size: 'pop', debris: false });
    if (t >= tp - 0.12 && t < tp) { const q = (t - tp + 0.12) / 0.12; glow(ctx, p[0], p[1], 40 + 40 * q, '#FFD27A', 0.6 * q); }
  });
  FX.explosion(ctx, target[0] - 20, target[1] + 70, 120, { t, t0: m0, seed: 520, size: 'blast', debris: false, smoke: false, alpha: 1 - smooth((t - m0 - 0.35) / 0.35) });
  const tankAtHit = add(s50Levi(hitT, T0, m0, hitT, thudT), [26, -6]);
  FX.explosion(ctx, tankAtHit[0], tankAtHit[1], 140, { t, t0: hitT, seed: 521, size: 'blast', debris: true, smoke: false, alpha: 1 - smooth((t - hitT - 0.35) / 0.35) });
  // the sputtering tank: coughs of gas, black smoke, a falling trail
  if (LA && okP(LA.nozzle)) {
    [0, 0.12, 0.21, 0.36, 0.52].forEach((dt, i) => FX.gasPuff(ctx, LA.nozzle[0], LA.nozzle[1], { t, t0: gasT + dt, dir: 0.3 + 0.9 * H(50, i, 1), seed: 530 + i, size: [1.1, 0.7, 0.9, 0.5, 0.35][i], dur: 0.5, n: 8 }));
    for (let k = 0; k < 14; k++) {
      const tk = hitT + 0.05 + k * 0.08;
      if (tk > t || tk > thudT) break;
      const age = t - tk;
      if (age > 1) continue;
      const p = add(s50Levi(tk, T0, m0, hitT, thudT), [26, -6]);
      K.dustCloud(ctx, p[0] + 20 * age, p[1] - 70 * age, 16 + 40 * age, { seed: 540 + k, t, fill: '#3A3036', shade: '#1E181E', outline: null, alpha: 0.75 * (1 - age), grow: 1, flat: 0.1 });
    }
  }
  // the landing and the roll
  dustBurst(ctx, t, thudT, S50.land[0] - 40, S50.land[1] - 4, 70, { seed: 550, grow: 0.3, life: 0.8, alpha: 0.7, flat: 0.6 });
  groundRing(ctx, t, thudT, S50.land[0], S50.land[1], 30, 260, { dur: 0.3, width: 14 });
  K.debris(ctx, { seed: 551, t, t0: thudT, x: S50.land[0], y: S50.land[1] - 6, n: 10, speed: 600, spread: 2.2, angle: -Math.PI / 2, gravity: 2400, size: 8, colors: ROCK, ground: S50.land[1] });
  dustBurst(ctx, t, thudT + 0.42, S50.land[0] + 80, S50.land[1] - 4, 60, { seed: 552, grow: 0.25, life: 0.7, alpha: 0.6, flat: 0.6 });
  ctx.restore();
  V.front(ctx);

  for (const tp of [...pops, m0]) FX.impactFlash(ctx, { t, t0: tp, color: '#FFE2B0', dur: 0.08, alpha: 0.16 });
  FX.impactFlash(ctx, { t, t0: thudT, color: '#FFF0E0', dur: 0.12, alpha: 0.25 });
  K.speedStreaks(ctx, { angle: -Math.PI / 2, n: 18, color: '#FFFFFF', alpha: 0.3 * bell(t, thudT - 0.25, 0.3, 0.1), seed: 50, t, speed: 2600, w: SW, h: SH, thick: 3 });
  ash(ctx, t, 50, 0.8);
  const hS = V.toScreen(tankAtHit[0], tankAtHit[1]);
  impactBW(ctx, t, hitT, { at: hS, seed: 50, frames: 2, neg: [false, true], inner: 150 }, (ink) => {
    V.apply(ctx);
    drawFighter(ctx, 'levi', pose('hit', { rot: -0.6 }), { x: lp[0], y: lp[1], anchor: 'pelvis', scale: S50.sc, facing: -1, t, silhouette: ink, bladeR: 'broken', bladeL: 'broken' });
  });
  drawLines(g, t, P, S, {}, { attackAt: { bakugo: [SW / 2, 190] } });
}
