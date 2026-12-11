// fsCounterB: shots S51-S56 of "Deku & Bakugo vs Levi, Mikasa & Naoya" (treatments/fight-vs.md): the seesaw goes on.
//   S51 Mikasa, up again, raises the lance launchers and fires twice; the spears stick in Bakugo's gauntlets, the
//       fuses blink for a beat, then the double blast (an impact frame each) hurls him into a facade: a crater.
//   S52 Bakugo staggers out of the crater, smoking and swaying, laughing; his palms pop on `spark`.
//   S53 Mikasa against Deku: two cuts dodged, two clangs on his bracers, his punch snaps her right blade, she spins
//       straight into a kick across his jaw (impact frame) and both slide back, even.
//   S54 Naoya peels himself out of the dented billboard and drops to the roof; close-up: hair a mess, the vein out.
//   S55 Levi on one knee: drops the broken blades and the spent tank, two clicks lock fresh blades, a test burst of
//       gas; close-up for his line.
//   S56 Levi and Mikasa zip up onto a high rooftop, Naoya steps onto the water tank at 24 fps; the trio looks down
//       at the battered heroes (backlit in the foreground) in a slow push over the riser.
// Pure: every frame is a function of (t, P, S); randomness from seeded hashes; all words come from drawLines.

import { drawFighter, drawFace, pose, lerpPose, reach, joints, duotone } from './lib/anime/fighters.mjs';
import * as FX from './lib/anime/fx.mjs';
import * as city from './lib/anime/city.mjs';
import {
  SW, SH, FPS, clamp, lerp, smooth, outCubic, inCubic, inOut, outBack, boilOf, reached, cue, shake, wash, letterbox, drawLines,
} from './lib/anime/shotkit.mjs';
import * as K from './lib/amkit.mjs';

export const meta = { type: 'fight', budgetMs: 300 };
export const defaults = {};

const SHOTS = { S51: s51, S52: s52, S53: s53, S54: s54, S55: s55, S56: s56 };
export function draw(g, t, F, P, S) { const f = SHOTS[P.shot]; if (f) f(g, t, F, P, S); }

// ============================================================================================ helpers

const INK = '#0B0B12';
const PAPER = '#FFFFFF';
const TAU = Math.PI * 2;
const H = K.hash01;
const CITY = 1;
const DUST = { fill: '#BCA19B', shade: '#6F5B6B' };          // street dust in the dusk light
const CONCRETE = ['#8E7C8C', '#5E4E62'];
const PANEL = ['#7E6E86', '#3E6A78'];

// costume states for this whole sequence
const DEKU = { hood: 'down', mask: 'down', cape: 'shredded', dirt: 0.6 };
const BAKU = { gauntletR: 'cracked', dirt: 0.6 };
const NAOYA = { sleeves: 'torn', dirt: 0.35 };

// street_side's facade layer (mirrors city.mjs): depth, and the ground line of a layer at depth p (layer coordinates).
// A thing at depth p sits at layer x = 960 + p * (W - 960) for a world x W, and is drawn at 0.3 * p scale.
const FAC = 0.6;
const ssGround = (p) => 600 + 330 * p;

const fr = (t) => Math.floor(t * FPS + 0.5);
/** Frames since an event (0 on the event's own frame; negative before). */
const fIn = (t, t0) => (t0 === undefined ? -999 : fr(t) - fr(t0));
/** A camera that centres the fighter-plane point (x, y). */
const camAt = (x, y, zoom = 1, rot = 0) => ({ x: x - SW / 2, y: y - SH / 2, zoom, rot });
/** A camera that centres the point (x, y) of the layer at depth p. */
const camOn = (x, y, p, zoom = 1, rot = 0) => ({ x: (x - SW / 2) / p, y: (y - SH / 2) / p, zoom, rot });
const mixP = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
const add = (a, d, k = 1) => [a[0] + d[0] * k, a[1] + d[1] * k];
const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const okP = (p) => !!p && Number.isFinite(p[0]) && Number.isFinite(p[1]);
const bell = (t, t0, a, b) => (t < t0 ? smooth((t - (t0 - a)) / a) : 1 - smooth((t - t0) / b));
const zAt = (cam, p) => Math.pow(cam.zoom || 1, 0.25 + 0.75 * p);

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
    if (t < tb) return tb - ta > 1e-9 ? lerpPose(pa, pb, (e || smooth)((t - ta) / (tb - ta))) : pb;
  }
  return keys[keys.length - 1][1];
}

/** One arm of `base` blended toward the same arm of `other` (u 0..1); side 'R' | 'L'. */
function armBlend(base, other, side, u) {
  if (u <= 0) return base;
  const m = lerpPose(base, other, clamp(u));
  const out = { ...base };
  for (const k of ['s', 'e', 'w', 'us', 'fs', 'ga', 'hand', 'hf', 'z']) { const key = k + side; if (key in m) out[key] = m[key]; }
  return out;
}

/** A decaying per-frame camera jolt [dx, dy] in screen px from t0. */
function jolt(t, t0, amp, tau = 0.14, seed = 1) {
  if (t0 === undefined || t < t0 - 1e-6) return [0, 0];
  return shake(t, amp * Math.exp(-(t - t0) / tau), seed);
}
const sumJ = (...js) => js.reduce((a, b) => [a[0] + b[0], a[1] + b[1]], [0, 0]);
/** A camera nudged by a screen-space shake. */
const shaken = (cam, d) => ({ ...cam, x: cam.x + d[0] / (cam.zoom || 1), y: cam.y + d[1] / (cam.zoom || 1) });

/** Full Cowl lightning over a fighter's anchors. */
function cowl(ctx, A, t, { level = 0.45, seed = 5, alpha = 1, face = true } = {}) {
  if (!A) return;
  const pts = face ? [A.head, A.chest, A.pelvis, A.handR, A.handL, A.kneeR, A.kneeL, A.footR, A.footL, A.shoulderR, A.shoulderL]
    : [A.chest, A.pelvis, A.kneeR, A.kneeL, A.footR, A.footL, A.handR, A.handL];
  if (A.forearmR) pts.push(A.forearmR[0]);
  if (A.forearmL) pts.push(A.forearmL[0]);
  const ok = pts.filter(okP);
  if (ok.length > 2) FX.cowlLightning(ctx, ok, { t, seed, level, alpha });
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

/** A jagged star burst (n spikes between r0 and r1) filled `fill`, outlined `ink`: the blast in an impact frame. */
function burstShape(ctx, x, y, r0, r1, { n = 14, seed = 1, fill = PAPER, ink = INK, lineW = 8 } = {}) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * TAU + (H(seed, i, 1) - 0.5) * 0.2;
    const r = i % 2 ? r0 * (0.85 + 0.3 * H(seed, i, 2)) : r1 * (0.7 + 0.45 * H(seed, i, 3));
    const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
  ctx.lineJoin = 'round'; ctx.lineWidth = lineW; ctx.strokeStyle = ink; ctx.stroke();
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

/** Screen-space dusk embers and ash drifting over the frame. */
function ash(ctx, t, seed = 2, alpha = 0.85, n = 46, wind = 60) {
  FX.embers(ctx, { t, seed, n, wind, rise: 70, alpha, ash: 0.4 });
}

/** An additive radial glow. */
function glow(ctx, x, y, r, color, alpha) {
  if (alpha <= 0.003 || r <= 1 || !Number.isFinite(x + y)) return;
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

/** Smoke curling up off a scorched body: puffs that rise from each point, drift, swell and thin (closed form in t). */
function smokeWisps(ctx, pts, t, { seed = 1, size = 16, rise = 110, drift = 30, rate = 1.1, n = 4, alpha = 0.55 } = {}) {
  ctx.save();
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (!okP(p)) continue;
    for (let j = 0; j < n; j++) {
      const life = (t * rate * (0.85 + 0.3 * H(seed, i, j)) + j / n + H(seed, i, j + 9)) % 1;
      const x = p[0] + drift * life + Math.sin(t * 2.3 + i * 1.7 + j) * size * 0.5 * life;
      const y = p[1] - rise * life;
      const r = size * (0.4 + 1.2 * life);
      const a = alpha * Math.sin(Math.PI * Math.min(1, life * 1.15)) * (1 - 0.4 * life);
      if (a <= 0.004) continue;
      ctx.globalAlpha = a;
      ctx.fillStyle = '#3A3036'; ctx.beginPath(); ctx.arc(x + r * 0.12, y + r * 0.1, r, 0, TAU); ctx.fill();
      ctx.fillStyle = '#7C6A6C'; ctx.beginPath(); ctx.arc(x - r * 0.2, y - r * 0.18, r * 0.62, 0, TAU); ctx.fill();
    }
  }
  ctx.restore();
}

/** The ragged outline of a crater at (x, y): rx, ry radii, `n` points. */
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

/**
 * A body-sized crater punched into a wall at (x, y) (screen), radius r, from t0 (it snaps open in 2 frames): a
 * darkened dish, radial cracks, a ragged black hole and a cracked concrete lip lit from the low sun at screen-left.
 * part 'back' draws the dish, cracks and hole; 'front' the chunks of the lower lip (over whoever is in it).
 */
function wallCrater(ctx, x, y, r, { t, t0, seed = 1, part = 'back', alpha = 1 } = {}) {
  if (t0 === undefined || t < t0 - 1e-6 || r <= 2) return;
  const g = outCubic((t - t0) / 0.07);
  const rx = r * 0.82 * g, ry = r * 1.1 * g;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.lineJoin = 'round';
  if (part === 'back') {
    polyPath(ctx, craterPts(x, y, rx * 1.5, ry * 1.38, seed + 3, 18, 0.35));
    ctx.fillStyle = 'rgba(26,16,30,0.42)'; ctx.fill();
    K.groundCracks(ctx, x, y, r * 2.3, { seed, n: 9, grow: outCubic((t - t0) / 0.22), squash: 1.05, color: '#140C18', lip: 'rgba(255,214,170,0.5)', width: Math.max(2, r * 0.035) });
    const hole = craterPts(x, y, rx, ry, seed, 16, 0.32);
    polyPath(ctx, hole);
    const gr = ctx.createRadialGradient(x - rx * 0.2, y - ry * 0.2, r * 0.1, x, y, r * 1.2);
    gr.addColorStop(0, '#05030A'); gr.addColorStop(0.7, '#160E1C'); gr.addColorStop(1, '#2C1E30');
    ctx.fillStyle = gr; ctx.fill();
    ctx.lineWidth = Math.max(3, r * 0.06); ctx.strokeStyle = '#B79A9C'; ctx.stroke();
    ctx.lineWidth = Math.max(2, r * 0.03); ctx.strokeStyle = INK; ctx.stroke();
    // the sunlit upper-left lip
    ctx.beginPath();
    for (let i = 8; i <= 13; i++) { const p = hole[i % hole.length]; if (i === 8) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); }
    ctx.lineWidth = Math.max(2, r * 0.035); ctx.strokeStyle = 'rgba(255,190,130,0.85)'; ctx.stroke();
  } else {
    for (let i = 0; i < 7; i++) {
      const a = 0.35 + (i / 6) * (Math.PI - 0.7) + (H(seed, i, 7) - 0.5) * 0.2;
      const px = x + Math.cos(a) * rx * 0.95, py = y + Math.sin(a) * ry * 0.95;
      K.rock(ctx, px, py, r * (0.08 + 0.07 * H(seed, i, 8)), { seed: seed * 5 + i, rot: H(seed, i, 9) * TAU, fill: CONCRETE[0], shade: CONCRETE[1], outline: INK, lineW: Math.max(1.5, r * 0.02) });
    }
  }
  ctx.restore();
}

/** A long thin steel blade piece from `a` (the broken end) to `b` (the chisel tip). */
function bladePiece(ctx, a, b, w, { alpha = 1, glint = false } = {}) {
  const L = dist(a, b);
  if (L < 1) return;
  const d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [-d[1], d[0]];
  const P = (u, v) => [a[0] + d[0] * u + n[0] * v, a[1] + d[1] * u + n[1] * v];
  const body = [P(0, -w * 0.5), P(L * 0.06, w * 0.15), P(0, w * 0.5), P(L - w * 1.6, w * 0.5), P(L, -w * 0.5)];
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.lineJoin = 'round';
  polyPath(ctx, body);
  ctx.fillStyle = '#D5DEE8'; ctx.fill();
  polyPath(ctx, [P(w * 0.2, w * 0.05), P(L - w * 1.4, w * 0.05), P(L - w * 1.6, w * 0.5), P(w * 0.2, w * 0.5)]);
  ctx.fillStyle = '#F6FAFF'; ctx.fill();
  polyPath(ctx, body);
  ctx.lineWidth = Math.max(1.5, w * 0.2); ctx.strokeStyle = INK; ctx.stroke();
  if (glint) {
    const q = P(L * 0.6, 0);
    ctx.globalCompositeOperation = 'lighter';
    K.twinkle(ctx, q[0], q[1], w * 3, { rot: 0.3, color: '#FFFFFF', glow: '#DDEBFF' });
  }
  ctx.restore();
}

function rrPath(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}

/** A spent gunmetal gas cylinder (len px long) at (x, y), turned by ang. */
function canister(ctx, x, y, ang, len, { alpha = 1 } = {}) {
  const w = len * 0.36;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y); ctx.rotate(ang);
  ctx.lineJoin = 'round';
  ctx.beginPath(); rrPath(ctx, -len / 2, -w / 2, len, w, w * 0.45); ctx.fillStyle = '#5E6670'; ctx.fill();
  ctx.save(); ctx.clip();
  ctx.fillStyle = '#3B4149'; ctx.fillRect(-len / 2, w * 0.1, len, w);
  ctx.fillStyle = 'rgba(255,196,150,0.55)'; ctx.fillRect(-len / 2, -w / 2, len, w * 0.16);
  ctx.restore();
  ctx.fillStyle = '#B08A3A'; ctx.fillRect(len / 2 - 2, -w * 0.2, len * 0.14, w * 0.4);
  ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1.5, len * 0.045);
  ctx.beginPath(); rrPath(ctx, -len / 2, -w / 2, len, w, w * 0.45); ctx.stroke();
  ctx.strokeRect(len / 2 - 2, -w * 0.2, len * 0.14, w * 0.4);
  ctx.beginPath(); ctx.moveTo(-len * 0.22, -w / 2); ctx.lineTo(-len * 0.22, w / 2); ctx.moveTo(len * 0.18, -w / 2); ctx.lineTo(len * 0.18, w / 2);
  ctx.lineWidth = Math.max(1, len * 0.025); ctx.stroke();
  ctx.restore();
}

/** Skid marks: two dark dragged lines on the ground behind a sliding foot, from x0 to x1 at y. */
function skid(ctx, x0, x1, y, w, alpha = 0.7) {
  if (Math.abs(x1 - x0) < 2 || alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = '#1E1626'; ctx.lineCap = 'round';
  ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
  ctx.lineWidth = w * 0.5; ctx.beginPath(); ctx.moveTo(x0, y + w * 1.4); ctx.lineTo(lerp(x0, x1, 0.8), y + w * 1.4); ctx.stroke();
  ctx.restore();
}

/** Flat tumbling shards (triangles with an ink edge) thrown from (x, y) at t0; they come to rest on `ground`. */
function shards(ctx, { t, t0, x, y, n = 16, seed = 1, speed = 700, spread = 2.2, angle = -Math.PI / 2, gravity = 2000, size = 16, colors = PANEL, ground = null, life = 1.6 }) {
  const dt = t - t0;
  if (t0 === undefined || dt < 0 || dt > life) return;
  ctx.save();
  ctx.lineJoin = 'round';
  for (let i = 0; i < n; i++) {
    const a = angle + (H(seed, i, 1) - 0.5) * spread, sp = speed * (0.35 + 0.65 * H(seed, i, 2));
    const vx = Math.cos(a) * sp, vy = Math.sin(a) * sp;
    let T = dt;
    if (ground !== null && ground > y) {
      const land = (-vy + Math.sqrt(vy * vy + 2 * gravity * (ground - y))) / gravity;
      if (Number.isFinite(land) && land < dt) T = land;
    }
    const px = x + vx * T, py = y + vy * T + 0.5 * gravity * T * T;
    const rot = H(seed, i, 4) * TAU + (H(seed, i, 5) - 0.5) * 14 * T;
    const r = size * (0.5 + H(seed, i, 3));
    ctx.save();
    ctx.translate(px, py); ctx.rotate(rot);
    ctx.globalAlpha = clamp((life - dt) / 0.4);
    ctx.beginPath(); ctx.moveTo(-r * 0.7, -r * 0.25); ctx.lineTo(r * 0.8, -r * 0.45); ctx.lineTo(r * 0.15, r * 0.6); ctx.closePath();
    ctx.fillStyle = colors[i % colors.length]; ctx.fill();
    ctx.lineWidth = Math.max(1, r * 0.12); ctx.strokeStyle = INK; ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

// ============================================================================================ S51
// Thunder Spears, in three cuts on one street (street_side, fighter plane ground 930, scale 0.3).
// A: Mikasa (screen-right, facing left) rises into the aim, holds, and fires on each `spear` (recoil, back-blast, a
// muzzle flash; the spears streak out of frame left). B: Bakugo, gauntlets up: spear one is already stuck, spear two
// thuds in; fuses blink for a beat; each explode_l blows one (an impact frame each, the second a huge double blast)
// and the second hurls him out of frame left as the camera whips after him. C: the facade: he flies in from the
// right, smoking, and slams into the wall on `crash`, punching the crater S52 opens on.

const S51 = { xM: 2150, xB: 760, gy: 930, sc: 0.3 };
const SPEAR_TIP = { R: [-135, -215], L: [-159, -209] };   // Mikasa's launcher tips (spearAim, scale 0.3, facing -1)
const GAUNT = { R: [80, -250], L: [124, -206] };          // where the spears bite (Bakugo's block, scale 0.3, facing 1)
// the crater (world x W and height h above the facade sidewalk in rig units at the facade's 0.18 scale); S51-S52
const CRATER = { W: -985, h: 700, r: 112 };
const craterLayer = () => [960 + FAC * (CRATER.W - 960), ssGround(FAC) - 4 - CRATER.h * 0.3 * FAC];

/** Bakugo's feet in the street through S51 B: rocked back by blast one, hurled left and up by blast two. */
function s51Baku(t, b1, b2) {
  let x = S51.xB, y = S51.gy;
  if (t > b1) x -= 46 * outCubic((t - b1) / 0.18);
  if (t > b2) { const d = t - b2; x -= 2700 * d; y -= 460 * d - 380 * d * d; }
  return [x, y];
}

function s51(g, t, F, P, S) {
  const T0 = S.t0;
  const sp1 = cue(P, 'spear', 0) ?? T0 + 0.8, sp2 = cue(P, 'spear', 1) ?? T0 + 1.0;
  const b1 = cue(P, 'explode_l', 0) ?? T0 + 1.6, b2 = cue(P, 'explode_l', 1) ?? T0 + 1.8;
  const crash = cue(P, 'crash', 0) ?? T0 + 2.4;
  const spears = [
    { t0: sp1, side: 'R', hit: 'L', blast: b1, seed: 3 },
    { t0: sp2, side: 'L', hit: 'R', blast: b2, seed: 7 },
  ].map((s) => ({ ...s, from: add([S51.xM, S51.gy], SPEAR_TIP[s.side]), at: (tt) => add(s51Baku(Math.min(tt, s.blast), b1, b2), GAUNT[s.hit]) }));
  const cutB = sp2 + 0.12, cutC = b2 + 0.22;
  if (t < cutB) s51Aim(g, t, P, S, spears, cutB);
  else if (t < cutC) s51Blast(g, t, P, S, spears, cutB, b1, b2);
  else s51Wall(g, t, P, S, cutC, crash);
  drawLines(g, t, P, S, {});
}

function spearFx(ctx, t, s) {
  const a = s.at(t);
  FX.thunderSpear(ctx, s.from[0], s.from[1], a[0], a[1], { t, t0: s.t0, blastT: s.blast, seed: s.seed, flight: 0.28, scale: 1.1, blastR: 150 });
}

function s51Aim(g, t, P, S, spears, cutB) {
  const { ctx } = g;
  const T0 = S.t0;
  const bo = boilOf(t);
  const [s1, s2] = spears;
  const k = smooth((t - T0) / (cutB - T0));
  const d = sumJ(jolt(t, s1.t0, 14, 0.12, 3), jolt(t, s2.t0, 14, 0.12, 4));
  const V = city.view(ctx, 'street_side', { cam: shaken(camAt(S51.xM - 50 - 50 * k, 778, 2.35 + 0.35 * inOut(k), -0.035 - 0.02 * k), d), t, seed: CITY });

  // up again: from a crouch into the aim (anticipation hold), a kick of recoil on each launch
  const aim = pose('spearAim');
  const low = lerpPose(pose('crouch'), aim, 0.3);
  const recoil = { ...aim, sR: aim.sR + 0.34, sL: aim.sL + 0.3, lean: aim.lean - 0.14, head: aim.head - 0.1 };
  const mp = poseAt([[T0, low], [T0 + 0.42, aim, outCubic], [s1.t0, aim], [s1.t0 + 0.05, recoil, outCubic],
    [s2.t0 - 0.02, lerpPose(recoil, aim, 0.7)], [s2.t0 + 0.05, recoil, outCubic], [s2.t0 + 0.4, lerpPose(recoil, aim, 0.6)]], t);
  const gust = 0.7 + 0.25 * Math.sin(t * 5.3);

  ctx.save();
  V.apply(ctx);
  const MA = drawFighter(ctx, 'mikasa', mp, {
    x: S51.xM, y: S51.gy, scale: S51.sc, facing: -1, t, boil: bo, wind: [gust, -0.2], expression: 'determined', dirt: 0.35,
    blades: 'none', spearR: reached(t, s1.t0) ? 'empty' : true, spearL: reached(t, s2.t0) ? 'empty' : true,
  });
  for (const s of spears) {
    const dt = t - s.t0;
    if (dt < -1e-6) continue;
    // back-blast out of the tube's rear, the muzzle flash, the spear itself
    const fa = MA && MA['forearm' + s.side];
    if (fa && okP(fa[0])) FX.gasPuff(ctx, fa[0][0] + 22, fa[0][1] + 10, { t, t0: s.t0, dir: 0.35, seed: s.seed, size: 0.5, n: 8, dur: 0.5 });
    glow(ctx, s.from[0], s.from[1], 120, '#FFB13B', 0.9 * Math.exp(-dt / 0.07));
    const fs = fIn(t, s.t0);
    if (fs >= 0 && fs < 3) K.twinkle(ctx, s.from[0] - 10, s.from[1], 58 * (1 - fs / 4), { rot: 0.4, color: '#FFFFFF', glow: '#FFD08A' });
    spearFx(ctx, t, s);
  }
  ctx.restore();
  V.front(ctx);
  for (const s of spears) FX.impactFlash(ctx, { t, t0: s.t0, color: '#FFE2B8', dur: 0.1, alpha: 0.28 });
  ash(ctx, t, 31, 0.75);
}

function s51Blast(g, t, P, S, spears, cutB, b1, b2) {
  const { ctx } = g;
  const bo = boilOf(t);
  const k = smooth((t - cutB) / (b1 - cutB));
  const whip = t > b2 ? smooth((t - b2) / 0.22) : 0;
  const cv = [S51.xB + 120 + 24 * k - 760 * whip, 784 - 40 * whip, 2.05 + 0.2 * k, 0.02 + (t > b1 ? 0.035 : 0)];
  const d = sumJ(jolt(t, b1, 30, 0.16, 5), jolt(t, b2, 40, 0.2, 6), jolt(t, spears[1].t0 + 0.28, 9, 0.1, 7));
  const V = city.view(ctx, 'street_side', { cam: shaken(camAt(...cv), d), t, seed: CITY });

  const pos = s51Baku(t, b1, b2);
  const flying = t > b2;
  const bp = t < b1 ? pose('block')
    : !flying ? lerpPose(pose('block'), pose('hit'), 0.45 * outCubic((t - b1) / 0.1))
      : lerpPose(pose('hit'), pose('knockdown'), smooth((t - b2) / 0.12));
  const opts = { ...BAKU, scale: S51.sc, facing: 1, t, boil: bo, wind: [-0.4 - (flying ? 0.6 : 0), -0.3] };
  const place = flying ? { x: pos[0], y: pos[1] - 150, anchor: 'pelvis' } : { x: pos[0], y: pos[1] };
  const blastAt = (s) => s.at(s.blast);
  const chestB2 = add(s51Baku(b2, b1, b2), [50, -190]);

  ctx.save();
  V.apply(ctx);
  const BA = drawFighter(ctx, 'bakugo', bp, { ...place, ...opts, expression: t < b1 ? 'shocked' : 'hurt', sweat: t < b1 ? 0.7 : 0 });
  // smoke streaming off him as he is hurled
  if (flying && BA) smokeWisps(ctx, [BA.chest, BA.head, BA.handR], t, { seed: 4, size: 22, rise: 60, drift: 160, rate: 1.6, alpha: 0.6 });
  spearFx(ctx, t, spears[1]);
  spearFx(ctx, t, spears[0]);
  // the second blast swells into a huge one square on him
  FX.explosion(ctx, chestB2[0], chestB2[1], 210, { t, t0: b2, seed: 11, size: 'huge', ground: S51.gy });
  // ground dust under the blasts
  dustBurst(ctx, t, b1, pos[0] + 20, S51.gy - 2, 70, { seed: 21, grow: 0.3, life: 1.0, alpha: 0.8 });
  dustBurst(ctx, t, b2, S51.xB - 10, S51.gy - 2, 120, { seed: 22, grow: 0.3, life: 1.2, alpha: 0.85 });
  ctx.restore();
  V.front(ctx);

  if (flying) K.speedStreaks(ctx, { angle: Math.PI, n: 26, color: '#FFE6C8', alpha: 0.4 * whip, seed: 15, t, speed: 3200, w: SW, h: SH, thick: 4 });
  ash(ctx, t, 32, 0.75);
  // an impact frame on each blast: the fireball as a white star, Bakugo in ink
  for (const [bt, s, frames, neg, sd] of [[b1, spears[0], 2, [false, true], 51], [b2, spears[1], 3, [true, false, true], 57]]) {
    const at = blastAt(s);
    impactBW(ctx, t, bt, { at: V.toScreen(at[0], at[1]), seed: sd, frames, neg, inner: 220 }, (ink, paper, f) => {
      V.apply(ctx);
      burstShape(ctx, at[0], at[1], 60 + 20 * f, 170 + 40 * f, { n: 13, seed: sd + f, fill: paper, ink, lineW: 6 });
      drawFighter(ctx, 'bakugo', bp, { ...place, ...opts, silhouette: ink });
    });
  }
}

function s51Wall(g, t, P, S, cutC, crash) {
  const { ctx } = g;
  const bo = boilOf(t);
  const CL = craterLayer();
  const after = Math.max(0, t - crash);
  const cam0 = camOn(CL[0] + 60 - 30 * smooth(after / 0.8), CL[1] - 10, FAC, 2.95 + 0.15 * smooth(after / 0.8), -0.03);
  const d = jolt(t, crash, 26, 0.2, 9);
  const V = city.view(ctx, 'street_side', { cam: shaken(cam0, d), t, seed: CITY });
  const z6 = zAt(V.cam, FAC);
  const C = city.toScreen(V.cam, CL[0], CL[1], FAC), Cr = CRATER.r * z6;
  const walk = city.toScreen(V.cam, CL[0], ssGround(FAC) - 4, FAC)[1];
  const sIn = 0.3 * FAC * z6;                       // his scale on screen, embedded

  wallCrater(ctx, C[0], C[1], Cr, { t, t0: crash, seed: 5, part: 'back' });
  // the dust bursts out round the rim, behind him
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i - 2) * 0.9;
    dustBurst(ctx, t, crash, C[0] + Math.cos(a) * Cr * 0.95, C[1] + Math.sin(a) * Cr * 1.15, 0.55 * Cr, { seed: 9 + i, grow: 0.22, life: 0.9, alpha: 0.75, flat: 0.15 });
  }
  let BA = null;
  if (t < crash) {
    // in flight: from off screen right, shrinking toward the wall (he is flying away from us), smoke trailing
    const u = clamp((t - cutC) / (crash - cutC));
    const at = (uu) => [lerp(SW + 330, C[0] + 6, uu), lerp(C[1] - 140, C[1] + 0.12 * Cr, uu) - Math.sin(Math.PI * uu) * 60];
    const p = at(u);
    for (let i = 1; i <= 6; i++) {
      const q = at(clamp(u - i * 0.08));
      smokeWisps(ctx, [q], t, { seed: 40 + i, size: 26 * (1 - u * 0.4), rise: 30, drift: 40, rate: 2, n: 2, alpha: 0.5 * (1 - i / 7) });
    }
    BA = drawFighter(ctx, 'bakugo', pose('knockdown', { rot: lerp(-0.25, -0.75, u) }), {
      x: p[0], y: p[1], anchor: 'pelvis', scale: lerp(sIn * 1.9, sIn, u), facing: 1, ...BAKU, t, boil: bo, wind: [0.9, 0.2], expression: 'hurt',
    });
    K.speedStreaks(ctx, { angle: Math.PI + 0.12, n: 20, color: '#FFFFFF', alpha: 0.28, seed: 17, t, speed: 2800, w: SW, h: SH, thick: 3 });
  } else {
    const sl = outCubic(after / 0.45);
    const bp = lerpPose(pose('hit', { turn: 0.12, headTurn: 0.15, lookY: 0.3 }), pose('hit', { turn: 0.12, head: 0.45, neck: 0.3, lean: 0.2, sR: 2.3, sL: 2.1 }), sl);
    BA = drawFighter(ctx, 'bakugo', bp, { x: C[0] + 4, y: C[1] + 0.12 * Cr + 10 * sl, anchor: 'pelvis', scale: sIn, facing: 1, ...BAKU, t, boil: bo, wind: [0.3, -0.4], expression: 'hurt' });
    wallCrater(ctx, C[0], C[1], Cr, { t, t0: crash, seed: 5, part: 'front' });
    if (BA) smokeWisps(ctx, [BA.head, BA.chest, BA.handR, BA.handL], t, { seed: 6, size: 9 * z6, rise: 90 * z6, drift: 20 * z6, alpha: 0.55 });
    K.debris(ctx, { seed: 8, t, t0: crash, x: C[0], y: C[1], n: 22, speed: 520 * z6, spread: 2.8, angle: -Math.PI / 2 + 0.3, gravity: 1300 * z6, size: 10 * z6, colors: CONCRETE, ground: walk });
    dustBurst(ctx, t, crash + 0.06, C[0] + 0.2 * Cr, walk, 0.6 * Cr, { seed: 15, grow: 0.3, life: 0.75, alpha: 0.6, flat: 0.55 });
  }
  V.front(ctx);
  FX.impactFlash(ctx, { t, t0: crash, color: '#FFF0D8', dur: 0.14, alpha: 0.5 });
  if (t >= crash && t < crash + 0.3) K.concentrationLines(ctx, { cx: C[0], cy: C[1], n: 90, inner: 1.5 * Cr, outer: 1500, color: '#FFFFFF', alpha: 0.5 * (1 - after / 0.3), seed: 3 + bo, boil: bo, width: 1.2 });
  ash(ctx, t, 33, 0.7);
}

// ============================================================================================ S52
// The facade crater (street_side, the camera trailing him): on `debris` Bakugo pushes off the rim, chunks rain down
// and he drops to the pavement; then he staggers out toward us (depth 0.6 -> 0.86, growing in frame), swaying,
// smoke curling off his shoulders, head thrown back laughing. His palms pop on `spark` and again on the off-beats.

/** Bakugo in S52 at time t: world x W, depth p, pelvis lift above the ground (rig units) and the stagger phase. */
function s52Baku(t, T0, tOut) {
  const u = t - tOut;
  if (u < 0) return { W: CRATER.W, p: FAC, lift: CRATER.h - 470, sway: 0 };
  const drop = clamp(u / 0.26);
  const walkK = clamp((u - 0.3) / 2.6);
  const p = FAC + 0.26 * smooth(walkK) + 0.015 * drop;
  const W = CRATER.W + 40 * drop + 160 * smooth(walkK) + 22 * Math.sin(u * 4.6);
  const lift = drop < 1 ? (CRATER.h - 470) * (1 - drop * drop) : 0;
  return { W, p, lift, sway: Math.sin(u * 4.6), drop };
}

function s52(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0;
  const bo = boilOf(t);
  const tOut = cue(P, 'debris', 0) ?? T0;
  const tSpark = cue(P, 'spark', 0) ?? T0 + 0.8;
  const lineT = (P.lines && P.lines[0] && P.lines[0][0]) ?? T0 + 0.4;
  const B = s52Baku(t, T0, tOut);
  const Bc = s52Baku(t - 0.12, T0, tOut);              // the camera trails him a little
  const chestOf = (b) => [960 + b.p * (b.W - 960), ssGround(b.p) - 4 - (b.lift + 640) * 0.3 * b.p];
  const cc = chestOf(Bc);
  const k = smooth((t - T0) / (S.t1 - T0));
  const cam0 = camOn(cc[0] + 40 + 50 * k, cc[1] + 10 - 20 * k, Bc.p, 2.35 + 0.55 * k, -0.02 + 0.03 * Math.sin(t * 1.3));
  const d = sumJ(jolt(t, tOut, 10, 0.15, 3), jolt(t, tOut + 0.26, 12, 0.12, 4));
  const V = city.view(ctx, 'street_side', { cam: shaken(cam0, d), t, seed: CITY });
  const z6 = zAt(V.cam, FAC);
  const CL = craterLayer();
  const C = city.toScreen(V.cam, CL[0], CL[1], FAC), Cr = CRATER.r * z6;
  const walk6 = city.toScreen(V.cam, CL[0], ssGround(FAC) - 4, FAC)[1];

  wallCrater(ctx, C[0], C[1], Cr, { t, t0: T0 - 2, seed: 5, part: 'back' });
  // the crater's chunks rain down as he pushes off
  K.debris(ctx, { seed: 12, t, t0: tOut, x: C[0], y: C[1] + 0.4 * Cr, n: 16, speed: 260 * z6, spread: 2.2, angle: -Math.PI / 2 + 0.6, gravity: 1400 * z6, size: 9 * z6, colors: CONCRETE, ground: walk6 });

  // his pose: embedded -> pushing off -> dropping -> a stagger landing -> swaying and laughing, arms out to pop
  const u = t - tOut;
  const laugh = 0.5 + 0.5 * Math.sin((t - lineT) * 17);
  const swayP = (s) => pose('sway', { rot: 0.05 * s, lean: -0.16 - 0.06 * s, head: -0.2 + 0.1 * laugh, neck: -0.12, headTurn: 0.22, lookY: -0.15, lookX: 0.2, sR: 0.55, eR: 0.5, sL: 0.7, eL: 0.6 });
  const pop = pose('trapGrin', { lean: -0.16, head: -0.18, neck: -0.1, headTurn: 0.2, lookY: -0.1 });
  let bp;
  if (u < 0) bp = pose('hit', { turn: 0.12, head: 0.45, neck: 0.3, lean: 0.2, sR: 2.3, sL: 2.1 });
  else {
    bp = poseAt([[tOut, pose('hit', { turn: 0.12, head: 0.45, neck: 0.3, lean: 0.2, sR: 2.3, sL: 2.1 })],
      [tOut + 0.12, pose('hit', { turn: 0.2, lean: 0.35, sR: 1.2, sL: 1.0 }), outCubic],
      [tOut + 0.26, pose('stagger'), inCubic], [tOut + 0.42, pose('stagger')], [lineT + 0.15, swayP(B.sway), smooth],
      [tSpark - 0.08, swayP(B.sway)], [tSpark + 0.04, pop, outCubic], [tSpark + 0.5, lerpPose(pop, swayP(B.sway), 0.5)], [tSpark + 1.0, swayP(B.sway)]], t);
    if (t > tSpark + 1.0) bp = swayP(B.sway);
  }
  const expr = u < 0.3 ? 'hurt' : t < lineT ? 'grin' : (Math.floor((t - lineT) * 5.6) % 3 === 2 ? 'grin' : 'shout');
  const lx = 960 + B.p * (B.W - 960), ly = ssGround(B.p) - 4 - B.lift * 0.3 * B.p;
  ctx.save();
  city.applyCam(ctx, V.cam, B.p);
  const BA = drawFighter(ctx, 'bakugo', bp, { x: lx, y: ly, scale: 0.3 * B.p, facing: 1, ...BAKU, t, boil: bo, wind: [0.35, -0.45], expression: expr, sweat: 0.4 });
  if (BA) {
    smokeWisps(ctx, [BA.shoulderL, BA.forearmR && BA.forearmR[1], BA.forearmL && BA.forearmL[1]], t, { seed: 14, size: 21 * B.p, rise: 240 * B.p, drift: 90 * B.p, rate: 0.9, n: 3, alpha: 0.45 });
    // the palm pops: both hands on `spark`, then one hand on each off-beat as he laughs
    const pops = [[tSpark, 'R', 1], [tSpark, 'L', 1], [tSpark + 0.6, 'R', 0.6], [tSpark + 1.2, 'L', 0.6], [tSpark + 1.8, 'R', 0.6]];
    pops.forEach(([pt, sd, s], i) => {
      const h = BA['hand' + sd];
      if (okP(h)) FX.explosion(ctx, h[0], h[1], 55 * B.p * s, { t, t0: pt, seed: 30 + i, size: 'pop', smoke: false, debris: false, alpha: clamp(1 - (t - pt - 0.16) / 0.2) });
    });
    // the cracked gauntlet spits sparks now and then
    const fa = BA.forearmR;
    if (fa && okP(fa[1])) for (let i = 0; i < 4; i++) FX.metalSparks(ctx, lerp(fa[0][0], fa[1][0], 0.6), lerp(fa[0][1], fa[1][1], 0.6), { t, t0: T0 + 0.35 + i * 0.7, dir: -1.2, n: 8, seed: 60 + i, spread: 1.2, speed: 380 * B.p, life: 0.35, size: 0.5 });
  }
  ctx.restore();
  if (u < 0.12) wallCrater(ctx, C[0], C[1], Cr, { t, t0: T0 - 2, seed: 5, part: 'front' });
  const footY = city.toScreen(V.cam, lx, ssGround(B.p) - 4, B.p);
  dustBurst(ctx, t, tOut + 0.26, footY[0], footY[1], 60 * zAt(V.cam, B.p) * B.p, { seed: 15, grow: 0.25, life: 0.8, alpha: 0.75, flat: 0.55 });
  V.front(ctx);
  ash(ctx, t, 34, 0.8);
  const head = BA ? city.toScreen(V.cam, BA.head[0], BA.head[1], B.p) : null;
  drawLines(g, t, P, S, { bakugo: head }, { sayAt: { bakugo: [1395, 300] } });
}

// ============================================================================================ S53
// Mikasa against Deku, side-on in the street (street_side), in three cuts. 1 (two-shot): the slash is dodged (Deku
// sways back, a green afterimage), the clang meets his raised bracer (his hand placed on her blade by IK), the second
// slash flies over his duck, the second clang. 2 (insert): his punch meets the flat of her right blade on `snap`; the
// outer half spins away glinting and the blade stays broken. 3 (wide): her body whips round and the kick cracks
// across his jaw on `thud` (an impact frame), and both slide apart, ending in guard: even.

const S53 = { x: 2900, gy: 930, sc: 0.3 };
// Mikasa's per-design tweaks of the shared blade poses (pose objects skip them, so they are applied here)
const MIK_TW = { bladeStance: { sR: 0.9, eR: 1.2, wR: 0.9, sL: 1.45, eL: 0.7, wL: 0.8, expr: 'determined' } };
const mPose = (name, o = {}) => ({ ...pose(name), ...(MIK_TW[name] || {}), ...o });
const SNAP_BLADE = { base: [-151, -198], tip: [-225, -280], f: 0.5 };   // slashA's right blade (scale 0.3, facing -1)
// where each clang meets his bracer: 62% along the right blade of that strike's pose (measured; scale 0.3, facing -1)
const CLANG_AT = { 1: [-186, -257], 2: [-165, -277] };

function s53(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0, T1 = S.t1;
  const bo = boilOf(t);
  const E = [cue(P, 'slash', 0) ?? T0, cue(P, 'clang', 0) ?? T0 + 0.4, cue(P, 'slash', 1) ?? T0 + 0.8,
    cue(P, 'clang', 1) ?? T0 + 1.2, cue(P, 'snap', 0) ?? T0 + 1.6, cue(P, 'thud', 0) ?? T0 + 2.0];
  const [eS1, eC1, eS2, eC2, eSnap, eKick] = E;
  const gy = S53.gy, sc = S53.sc;

  // positions: Deku gives ground a step per hit; Mikasa presses, spins in close for the kick; both slide apart
  const xDAt = (tt) => {
    let x = S53.x;
    for (const e of [eC1, eC2]) x -= 22 * smooth((tt - e) / 0.12);
    x -= 14 * smooth((tt - eSnap) / 0.1);
    x -= 210 * outCubic((tt - eKick) / 0.75);
    return x;
  };
  const gapAt = (tt) => keyed([[T0 - 0.2, 300], [eC2, 300], [eSnap, 318], [eSnap + 0.12, 300], [eKick - 0.02, 178], [eKick + 0.05, 182]], tt)[0];
  const xMAt = (tt) => xDAt(tt) + gapAt(tt) + 170 * outCubic((tt - eKick - 0.03) / 0.75);
  const xD = xDAt(t), xM = xMAt(t);

  // cuts
  const cut2 = eSnap - 0.12, cut3 = eKick - 0.14;
  const brk = add([xMAt(eSnap), gy], mixP(SNAP_BLADE.base, SNAP_BLADE.tip, SNAP_BLADE.f));
  let cv;
  if (t < cut2) {
    const flip = t < eC1 ? -1 : t < eC2 ? 1 : -1;
    cv = [(xD + xM) / 2 + 10, 790, 2.2 + 0.16 * smooth((t - T0) / (cut2 - T0)), 0.025 * flip];
  } else if (t < cut3) cv = [brk[0] + 20, brk[1] + 10, 3.3 + 0.25 * smooth((t - cut2) / (cut3 - cut2)), 0.06];
  else { const u = smooth((t - cut3) / (T1 - cut3)); cv = [(xD + xM) / 2, 800 - 10 * u, 1.85 - 0.18 * u, -0.03 + 0.02 * u]; }
  const d = sumJ(jolt(t, eC1, 10, 0.1, 3), jolt(t, eC2, 10, 0.1, 4), jolt(t, eSnap, 16, 0.12, 5), jolt(t, eKick, 26, 0.18, 6));
  const V = city.view(ctx, 'street_side', { cam: shaken(camAt(...cv), d), t, seed: CITY });

  // Mikasa: ready -> strike (snapped in) -> follow-through; after the snap, the spin and the kick
  const ready = mPose('bladeStance');
  const sA1 = pose('slashA', { gaR: 0.25 });
  const sA2 = pose('slashA', { rot: -0.15, gaR: 0.5 });
  const sC = pose('slashC');
  const sA3 = pose('slashA', { rot: -0.08, gaR: -0.2 });
  const sA4 = pose('slashA');
  const recoil = pose('slashA', { lean: -0.1, rot: -0.15, sR: 2.4, eR: 0.3, head: -0.2 });
  const chamber = pose('spinKick', { hR: 0.6, kR: 2.2, rot: -0.15 });
  const mk = [[T0 - 0.25, ready], [eS1, sA1, inCubic], [eS1 + 0.1, lerpPose(sA1, ready, 0.3), outCubic],
    [eC1 - 0.12, ready], [eC1, sA2, inCubic], [eC1 + 0.1, lerpPose(sA2, ready, 0.3), outCubic],
    [eS2 - 0.14, ready], [eS2, sC, inCubic], [eS2 + 0.14, lerpPose(sC, ready, 0.45), outCubic],
    [eC2 - 0.12, ready], [eC2, sA3, inCubic], [eC2 + 0.1, lerpPose(sA3, ready, 0.3), outCubic],
    [eSnap - 0.12, ready], [eSnap, sA4, inCubic], [eSnap + 0.1, recoil, outCubic], [eKick - 0.07, chamber, smooth],
    [eKick + 0.14, pose('spinKick', { rot: -0.1 }), outCubic], [eKick + 0.5, lerpPose(ready, pose('crouch'), 0.3), smooth], [T1, mPose('bladeStance')]];
  let mp = poseAt(mk, t);
  let mFacing = -1;
  // the spin: a quick turn away (profile the other way) and back, carried by a smear
  const spinA = eSnap + 0.13, spinB = eKick - 0.07;
  if (t >= spinA && t < spinB) {
    const u = (t - spinA) / (spinB - spinA);
    mFacing = u > 0.3 && u < 0.72 ? 1 : -1;
    mp = { ...mp, turn: mFacing > 0 ? 0.55 : 0.15 + 0.2 * u, headTurn: mFacing > 0 ? 0.6 : 0.2, windX: 1.2 * mFacing };
  }
  // Deku: dodges, guards, the punch, the hit
  const dodgeP = pose('dodge', { expr: 'focused' });
  const guard = pose('block', { expr: 'focused' });
  const duck = pose('crouch', { expr: 'focused', head: 0.2 });
  const punchP = pose('punch', { expr: 'shout' });
  const hitP = pose('hit', { air: 0, lift: 0, expr: 'hurt' });
  const dk = [[T0 - 0.25, pose('stance')], [eS1 + 0.02, dodgeP, outCubic], [eC1 - 0.12, lerpPose(dodgeP, guard, 0.7)], [eC1, guard],
    [eS2 - 0.1, guard], [eS2 + 0.02, duck, outCubic], [eC2 - 0.1, guard, outCubic], [eC2 + 0.12, guard],
    [eSnap - 0.1, pose('punchWind', { expr: 'shout' })], [eSnap, punchP, inCubic], [eKick - 0.02, lerpPose(punchP, guard, 0.35)],
    [eKick + 0.07, hitP, outCubic], [eKick + 0.45, pose('stagger', { expr: 'hurt' })], [T1 - 0.2, lerpPose(pose('stance', { expr: 'determined', head: 0.05 }), guard, 0.12)]];
  let dp = poseAt(dk, t);
  const dO = { x: xD, y: gy, scale: sc, facing: 1 };
  const hD = sc * 1000 * (166 / 180);
  const rest = { R: [xD + hD * 0.24, gy - hD * 0.74], L: [xD + hD * 0.3, gy - hD * 0.68] };

  // the kick lands on his jaw: her foot is placed by IK on the jaw at the cue
  const kickW = bell(t, eKick, 0.07, 0.12);
  if (t > eKick - 0.08 && t < eKick + 0.14) {
    const J = joints('deku', dp, dO);
    const jaw = add(J.head, [0.35 * J.headR, 0.75 * J.headR]);
    const mO = { x: xM, y: gy, scale: sc, facing: -1, who: 'mikasa' };
    const kick = pose('spinKick', { rot: -0.1 });
    mp = lerpPose(mp, reach(kick, 'footR', jaw, mO), kickW > 0.01 ? 1 : 0);
  }
  const bladeR = reached(t, eSnap) ? 'broken' : 'ok';
  const mOpts = { x: xM, y: gy, scale: sc, facing: mFacing, t, boil: bo, wind: [0.65, -0.15], expression: t < eSnap ? 'determined' : t < eKick + 0.3 ? 'angry' : 'determined', bladeR, dirt: 0.4 };

  ctx.save();
  V.apply(ctx);
  // Full Cowl afterimages behind his dodges
  for (const [et, src] of [[eS1, pose('stance')], [eS2, guard]]) {
    const fg = fIn(t, et);
    if (fg >= 0 && fg < 5) drawFighter(ctx, 'deku', src, { ...dO, x: xD + 26, ...DEKU, t, silhouette: '#5CFF8A', alpha: 0.4 * (1 - fg / 5) });
  }
  const kickPhase = t >= eKick - 0.1;
  let MA = null, DA = null;
  const drawM = () => { MA = drawFighter(ctx, 'mikasa', mp, mOpts); };
  const drawD = (contact) => {
    if (contact) dp = reach(dp, 'hand' + contact.hand, mixP(rest[contact.hand], contact.at, contact.w), { who: 'deku', ...dO });
    const dExpr = t < eKick ? (dp.expr || 'focused') : t < eKick + 0.35 ? 'hurt' : 'determined';
    DA = drawFighter(ctx, 'deku', dp, { ...dO, ...DEKU, t, boil: bo, wind: [-0.6, -0.15], expression: dExpr });
    cowl(ctx, DA, t, { level: 0.55, seed: 8, face: false });
  };
  if (!kickPhase) {
    drawM();
    // which contact is live: the clangs (on her live blade) and the snap (on the measured break point)
    let contact = null;
    for (const [et, hand] of [[eC1, 'L'], [eC2, 'R']]) {
      if (Math.abs(t - et) < 0.2 && MA && MA.bladeR) contact = { hand, at: mixP(MA.bladeR[0], MA.bladeR[1], 0.62), w: bell(t, et, 0.14, 0.16) };
    }
    if (Math.abs(t - eSnap) < 0.2) contact = { hand: 'R', at: brk, w: bell(t, eSnap, 0.1, 0.12) };
    drawD(contact);
  } else {
    drawD(null);
    drawM();
  }
  // the blade trails: the two cuts (misses), the spin smear, and the kick's arc
  if (MA) {
    // the two cuts sweep flat across head height and stop short of him: clear misses
    FX.slashArc(ctx, xM - 60, gy - 100, 160, -0.9, -2.4, { t, t0: eS1 - 0.05, width: 22, life: 0.28 });
    FX.slashArc(ctx, xM - 40, gy - 180, 150, -0.4, -2.9, { t, t0: eS2 - 0.05, width: 24, life: 0.3 });
    // the spin: a full turn of smear round her, scarf-red at the edge
    FX.slashArc(ctx, xM + 10, gy - 170, 105, 0.3, 0.3 - 5.4, { t, t0: spinA, width: 18, life: 0.2, sweep: 0.12, edge: '#E0404C' });
  }
  if (DA && t > eKick - 0.1 && t < eKick + 0.3) {
    // the kick's arc: from high behind her, over, down onto his jaw
    const hip = [xM + 45, gy - 146], jaw = add(DA.head, [12, 24]);
    const a1 = Math.atan2(jaw[1] - hip[1], jaw[0] - hip[0]), rr = Math.max(60, dist(hip, jaw));
    FX.slashArc(ctx, hip[0], hip[1], rr, a1 + 2.3, a1, { t, t0: eKick - 0.06, width: 26, life: 0.26 });
  }
  // contacts: sparks on each clang, the snap, the kick
  for (const [et, sd] of [[eC1, 1], [eC2, 2]]) {
    if (!reached(t, et) || t > et + 0.6) continue;
    const at = add([xMAt(et), gy], CLANG_AT[sd]);
    FX.metalSparks(ctx, at[0], at[1], { t, t0: et, dir: -2.3, n: 24, seed: 50 + sd, spread: 1.9, speed: 520, size: 0.55 });
    const fh = fIn(t, et);
    if (fh >= 0 && fh < 4) K.twinkle(ctx, at[0], at[1], 46 * (1 - fh / 5), { rot: 0.3 + sd, color: '#FFFFFF', glow: '#FFF3B0' });
  }
  if (reached(t, eSnap)) {
    // the outer half of the blade spins away up and over her shoulder
    const ds = t - eSnap;
    if (ds < 1.3) {
      const a0 = Math.atan2(SNAP_BLADE.tip[1] - SNAP_BLADE.base[1], SNAP_BLADE.tip[0] - SNAP_BLADE.base[0]);
      const half = dist(SNAP_BLADE.base, SNAP_BLADE.tip) * (1 - SNAP_BLADE.f);
      const c = [brk[0] + 260 * ds + Math.cos(a0) * half * 0.5, brk[1] - 620 * ds + 900 * ds * ds + Math.sin(a0) * half * 0.5];
      const a = a0 + 15 * ds;
      const e = [Math.cos(a) * half * 0.5, Math.sin(a) * half * 0.5];
      bladePiece(ctx, add(c, e, -1), add(c, e), 7, { glint: Math.sin(a * 2) > 0.85 });
    }
    FX.metalSparks(ctx, brk[0], brk[1], { t, t0: eSnap, dir: -1.6, n: 34, seed: 55, spread: 2.6, speed: 620, size: 0.7 });
    const fh = fIn(t, eSnap);
    if (fh >= 0 && fh < 4) K.twinkle(ctx, brk[0], brk[1], 70 * (1 - fh / 5), { rot: 0.2, color: '#FFFFFF', glow: '#FFF3B0' });
  }
  if (DA && reached(t, eKick) && t < eKick + 0.5) {
    const jaw = add(DA.head, [10, 22]);
    const fk = fIn(t, eKick);
    if (fk < 4) K.twinkle(ctx, jaw[0], jaw[1], 70 * (1 - fk / 5), { rot: 0.5, color: '#FFFFFF', glow: '#FFE7B0' });
    if (fk < 8) K.shockRing(ctx, jaw[0], jaw[1], 18 + 14 * fk, { width: 8 * (1 - fk / 8), alpha: 1 - fk / 8, squash: 0.8, halo: 0.2 });
    dustBurst(ctx, t, eKick + 0.05, xD - 20, gy - 3, 46, { seed: 31, grow: 0.3, life: 0.9, alpha: 0.75, flat: 0.55 });
  }
  // the slide apart: skid marks and dust at both
  if (t > eKick) {
    const u = clamp((t - eKick) / 0.75), a = 0.8 * (1 - clamp((t - eKick - 0.9) / 0.3));
    skid(ctx, xDAt(eKick) - 10, xD - 10, gy - 2, 5, a);
    skid(ctx, xMAt(eKick + 0.03) + 10, xM + 10, gy - 2, 5, a);
    if (u < 1) {
      dustBurst(ctx, t, eKick + 0.1, xD - 30, gy - 3, 30, { seed: 32, grow: 0.2, life: 0.6, alpha: 0.6, flat: 0.6 });
      dustBurst(ctx, t, eKick + 0.12, xM + 30, gy - 3, 30, { seed: 33, grow: 0.2, life: 0.6, alpha: 0.6, flat: 0.6 });
    }
  }
  ctx.restore();
  V.front(ctx);

  for (const et of [eC1, eC2, eSnap]) FX.impactFlash(ctx, { t, t0: et, color: '#FFF6E0', dur: 0.1, alpha: et === eSnap ? 0.35 : 0.22 });
  if (t >= cut2 && t < cut3) K.speedStreaks(ctx, { angle: Math.PI + 0.3, n: 16, color: '#FFFFFF', alpha: 0.2, seed: 12, t, speed: 1800, w: SW, h: SH, thick: 3 });
  ash(ctx, t, 35, 0.7);
  // the kick: a two-frame impact frame
  if (DA) {
    const jawS = V.toScreen(DA.head[0] + 10, DA.head[1] + 22);
    impactBW(ctx, t, eKick, { at: jawS, seed: 41, frames: 2, neg: [false, true], inner: 150 }, (ink) => {
      V.apply(ctx);
      drawFighter(ctx, 'deku', dp, { ...dO, ...DEKU, t, silhouette: ink });
      drawFighter(ctx, 'mikasa', mp, { ...mOpts, silhouette: ink });
    });
  }
  drawLines(g, t, P, S, {});
}

// ============================================================================================ S54
// A: the billboard on the main rooftop (rooftops view): Naoya pressed into a body-shaped dent, cracks radiating; he
// strains, and on `debris` rips himself out in a burst of panel shards and drops to the roof in a crouch, leaving
// his imprint. B: close-up as he straightens into frame: hair a mess, the vein out, gritting through "You...
// annoying..." and snapping open on "BRATS" with a punch-in and concentration lines.

const S54 = { x: 1290, y: 668, w: 780, h: 430, legs: 0.08, sc: 0.36 };
const S54_IN = [1288, 432];          // his pelvis pressed into the panel

function billboardDent(ctx, t, tOut, bo) {
  const top = S54.y - S54.h * S54.legs - S54.h;
  city.billboard(ctx, S54.x, S54.y, S54.w, S54.h, { seed: 4, damage: 0.15, legs: S54.legs, lit: 0.5 });
  ctx.save();
  ctx.beginPath(); ctx.rect(S54.x - S54.w / 2, top, S54.w, S54.h); ctx.clip();
  // the dent: crumpled shading around his imprint, radial cracks across the panel
  const [cx, cy] = S54_IN;
  polyPath(ctx, craterPts(cx, cy - 40, 150, 210, 77, 18, 0.35));
  ctx.fillStyle = 'rgba(30,20,40,0.35)'; ctx.fill();
  K.groundCracks(ctx, cx, cy - 60, 360, { seed: 78, n: 10, grow: 1, squash: 1, color: '#1E1426', lip: 'rgba(255,220,180,0.45)', width: 5 });
  drawFighter(ctx, 'naoya', pose('hit', { turn: 0.1, headTurn: 0.1 }), { x: cx + 6, y: cy + 8, anchor: 'pelvis', scale: S54.sc * 1.04, facing: 1, ...NAOYA, t: 0, silhouette: '#2A2034' });
  ctx.restore();
  return top;
}

function s54(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0;
  const tOut = cue(P, 'debris', 0) ?? T0 + 0.4;
  const cutB = tOut + 0.28;
  if (t < cutB) s54Board(g, t, P, S, tOut);
  else s54Face(g, t, P, S, tOut, cutB);
}

function s54Board(g, t, P, S, tOut) {
  const { ctx } = g;
  const T0 = S.t0;
  const bo = boilOf(t);
  const u = t - tOut;
  const k = smooth((t - T0) / (tOut - T0));
  const cv = [S54.x + 30, 470 + 40 * smooth(u / 0.25), 1.5 + 0.1 * k, 0.03];
  const d = sumJ(jolt(t, tOut, 16, 0.14, 3), shake(t, u < 0 ? 2.5 * k : 0, 4));
  const V = city.view(ctx, 'rooftops', { cam: shaken(camAt(...cv), d), t, seed: CITY });
  ctx.save();
  V.apply(ctx);
  billboardDent(ctx, t, tOut, bo);
  // Naoya: straining in the dent, then torn out and dropping to a crouch on the ledge
  const strain = pose('hit', { turn: 0.1, headTurn: 0.1, sR: 1.6 + 0.15 * Math.sin(t * 40), sL: 1.4, eR: 1.1, eL: 1.2, head: 0.1 });
  let A;
  if (u < 0) {
    A = drawFighter(ctx, 'naoya', strain, { x: S54_IN[0], y: S54_IN[1], anchor: 'pelvis', scale: S54.sc, facing: 1, ...NAOYA, t, boil: bo, wind: [0.3, -0.5], expression: 'angry' });
  } else {
    const q = clamp(u / 0.24);
    const px = lerp(S54_IN[0], S54_IN[0] - 40, q), py = lerp(S54_IN[1], S54.y - 60, q * q);
    const np = q < 1 ? lerpPose(pose('fall', { rot: -0.2 }), pose('crouch'), q * q) : pose('crouch');
    A = drawFighter(ctx, 'naoya', np, { x: px, y: q < 1 ? py : S54.y, anchor: q < 1 ? 'pelvis' : 'feet', scale: S54.sc, facing: -1, ...NAOYA, t, boil: bo, wind: [0.4, -0.8], expression: 'angry' });
    shards(ctx, { seed: 21, t, t0: tOut, x: S54_IN[0], y: S54_IN[1] - 40, n: 26, speed: 820, spread: 2.5, angle: -Math.PI / 2 - 0.3, gravity: 2200, size: 24, colors: ['#7E6E86', '#3E6A78', '#C98A4A', '#5E4E66'], ground: S54.y });
    dustBurst(ctx, t, tOut + 0.22, px, S54.y - 3, 80, { seed: 22, grow: 0.25, life: 0.6, alpha: 0.75, flat: 0.55 });
  }
  // grit trickling from the dent while he strains
  if (u < 0) shards(ctx, { seed: 23 + Math.floor((t - T0) * 5), t, t0: T0 + Math.floor((t - T0) * 5) / 5, x: S54_IN[0] + 40, y: S54_IN[1] + 20, n: 3, speed: 120, spread: 1.2, angle: Math.PI / 2, gravity: 1600, size: 7, colors: PANEL, life: 0.6 });
  ctx.restore();
  V.front(ctx);
  FX.impactFlash(ctx, { t, t0: tOut, color: '#E6FBFF', dur: 0.12, alpha: 0.3 });
  if (u >= 0 && u < 0.2) K.speedStreaks(ctx, { angle: Math.PI / 2, n: 18, color: '#FFFFFF', alpha: 0.35 * (1 - u / 0.2), seed: 19, t, speed: 2600, w: SW, h: SH, thick: 3 });
  ash(ctx, t, 36, 0.75);
  drawLines(g, t, P, S, { naoya: A ? V.toScreen(A.head[0], A.head[1]) : null });
}

function s54Face(g, t, P, S, tOut, cutB) {
  const { ctx } = g;
  const T1 = S.t1;
  const bo = boilOf(t);
  const lineT = (P.lines && P.lines[0] && P.lines[0][0]) ?? cutB + 0.1;
  const brats = lineT + 1.2;                          // "...BRATS." lands on the shot's fifth beat
  const u = smooth((t - cutB) / (T1 - cutB));
  const cam = camAt(S54.x + 20 - 60 * u, 330, 2.05 + 0.1 * u, 0.02);
  const d = sumJ(jolt(t, brats, 16, 0.16, 7), shake(t, 1.6, 8));
  city.view(ctx, 'rooftops', { cam: shaken(cam, d), t, seed: CITY });
  ctx.save();
  city.applyCam(ctx, shaken(cam, d), 1);
  billboardDent(ctx, t, tOut, bo);
  ctx.restore();
  // a soft defocus veil over the background
  wash(ctx, '#1A1030', 0.28);
  if (reached(t, brats)) {
    const bk = 1 - clamp((t - brats) / 0.7);
    K.concentrationLines(ctx, { cx: 1180, cy: 520, n: 120, inner: 430, outer: 1500, color: '#FFFFFF', alpha: 0.55 * bk + 0.12, seed: 4 + (bo % 3), boil: bo, width: 1.3 });
  }
  const rise = outCubic((t - cutB) / 0.16);
  const punch = reached(t, brats) ? 28 * outBack(clamp((t - brats) / 0.14)) : 0;
  const r = 282 + 14 * u + punch;
  const fx = 1185 - 25 * u, fy = lerp(790, 596, rise) - punch * 0.4;
  const expr = t >= brats - 0.04 && t < brats + 0.62 ? 'shout' : 'angry';
  const wob = Math.sin(t * 9) * 0.04;
  const f = drawFace(ctx, 'naoya', fx, fy, r, {
    expression: expr, turn: -0.28, look: [-0.55, 0.06], tilt: 0.07 + wob, t, boil: bo,
    wind: [0.55 + 0.25 * Math.sin(t * 6.1), -0.55 + 0.15 * Math.sin(t * 4.3)], dirt: 0.55, sweat: 0.25,
  });
  ash(ctx, t, 37, 0.7);
  drawLines(g, t, P, S, { naoya: f ? [f.mouth[0] - 0.4 * r, f.mouth[1]] : null }, { sayAt: { naoya: [560, 300] } });
}

// ============================================================================================ S55
// A (medium, low, a slow push): Levi on one knee in the street drops his broken blades, pulls the spent tank and lets it
// clatter away, then slams the handles into the holsters: each `click` locks a fresh blade (a flash at the holster)
// and he draws it. On `gas` a test burst from the fresh tank kicks up dust and his cape. B: close-up for the line.

const S55 = { x: 1420, gy: 930, sc: 0.3 };

function s55(g, t, F, P, S) {
  const T0 = S.t0;
  const c1 = cue(P, 'click', 0) ?? T0 + 0.8, c2 = cue(P, 'click', 1) ?? T0 + 1.2;
  const tg = cue(P, 'gas', 0) ?? T0 + 1.6;
  const lineT = (P.lines && P.lines[0] && P.lines[0][0]) ?? T0 + 2.0;
  const cutB = lineT - 0.2;
  if (t < cutB) s55Kneel(g, t, P, S, c1, c2, tg, cutB);
  else s55Face(g, t, P, S, c1, c2, tg, cutB);
}

/** Levi's kneeling pose at time t in S55 (shared by both cuts so the blades and the tank line up). */
function s55Pose(t, T0, c1, c2, tg, lineT) {
  const base = pose('reload', { expr: 'focused' });
  const drawn = { ...base, sR: 0.55, eR: 1.5, wR: 0.25, handR: 'grip', gaR: 0.2, sL: 1.0, eL: 1.1, wL: 0.15, handL: 'grip', gaL: 0.1 };
  let p = base;
  // first the right hand goes back for the spent tank
  const back = { ...base, sR: -0.6, eR: 1.4, wR: 0.3 };
  p = armBlend(p, back, 'R', bell(t, T0 + 0.3, 0.16, 0.22));
  // the clicks: each hand dips into the holster on its click, then draws the fresh blade up
  p = armBlend(p, drawn, 'R', smooth((t - c1 - 0.04) / 0.2));
  p = armBlend(p, drawn, 'L', smooth((t - c2 - 0.04) / 0.2));
  const look = smooth((t - (lineT - 0.35)) / 0.3);
  return { ...p, head: lerp(0.22, -0.12, look), lookY: lerp(0.35, -0.25, look), lookX: lerp(0, 0.3, look), headTurn: lerp(0.55, 0.62, look) };
}

function s55Kneel(g, t, P, S, c1, c2, tg, cutB) {
  const { ctx } = g;
  const T0 = S.t0;
  const bo = boilOf(t);
  const k = inOut((t - T0) / (cutB - T0));
  const d = sumJ(jolt(t, c1, 7, 0.08, 3), jolt(t, c2, 7, 0.08, 4), jolt(t, tg, 9, 0.14, 5));
  const V = city.view(ctx, 'street_side', { cam: shaken(camAt(S55.x - 20 + 20 * k, 845 - 5 * k, 2.95 + 0.45 * k, 0.025), d), t, seed: CITY });
  const lp = s55Pose(t, T0, c1, c2, tg, cutB + 0.2);
  const dip = (tc) => (t >= tc - 0.06 && t < tc + 0.04 ? 6 : 0);
  const gust = t > tg ? 1.2 * Math.exp(-(t - tg) / 0.5) : 0;
  const bladeR = t < T0 + 0.18 ? 'broken' : reached(t, c1) ? 'ok' : 'none';
  const bladeL = t < T0 + 0.18 ? 'broken' : reached(t, c2) ? 'ok' : 'none';
  ctx.save();
  V.apply(ctx);
  // the dropped broken blades and the spent tank, on the asphalt
  const tDrop = T0 + 0.18, tTank = T0 + 0.42;
  for (let i = 0; i < 2; i++) {
    const dt = t - tDrop - i * 0.04;
    if (dt < 0) continue;
    const fall = Math.min(dt, 0.2);
    const bx = S55.x - 30 + i * 50 + 60 * Math.min(dt, 0.25), by = Math.min(S55.gy - 4, S55.gy - 90 + 2200 * fall * fall);
    const ang = i ? 0.2 + 3 * Math.min(dt, 0.25) : 2.8 - 2.5 * Math.min(dt, 0.25);
    bladePiece(ctx, [bx, by], [bx + Math.cos(ang) * 38, by + Math.sin(ang) * 10], 4);
  }
  if (t >= tTank) {
    const dt = t - tTank;
    const yy = dt < 0.22 ? (S55.gy - 92) + 1800 * dt * dt : S55.gy - 7 - 18 * Math.abs(Math.sin((dt - 0.22) * 9)) * Math.exp(-(dt - 0.22) * 6);
    canister(ctx, S55.x + 40 + 150 * (1 - Math.exp(-dt * 2.2)), Math.min(S55.gy - 7, yy), dt < 0.22 ? lerp(1.1, 3.6, dt / 0.22) : lerp(3.6, Math.PI, smooth((dt - 0.22) / 0.15)), 34);
  }
  const LA = drawFighter(ctx, 'levi', lp, {
    x: S55.x, y: S55.gy + dip(c1) * 0 + dip(c2) * 0, scale: S55.sc, facing: -1, t, boil: bo,
    wind: [0.5 + gust, -0.2 - 0.3 * gust], expression: 'focused', dirt: 0.45, bladeR, bladeL,
  });
  if (LA) {
    // a white flash at each holster as the blade locks
    for (const [tc, sd] of [[c1, 'R'], [c2, 'L']]) {
      const fh = fIn(t, tc);
      const h = LA['hand' + sd];
      if (fh >= 0 && fh < 4 && okP(h)) K.twinkle(ctx, h[0], h[1] + 6, 30 * (1 - fh / 5), { rot: 0.4, color: '#FFFFFF', glow: '#DDEBFF' });
      if (okP(h)) FX.metalSparks(ctx, h[0], h[1] + 6, { t, t0: tc, dir: -1.4, n: 9, seed: 70 + (sd === 'R' ? 1 : 2), spread: 1.4, speed: 260, life: 0.3, size: 0.4 });
      const bl = LA['blade' + sd];
      if (bl && okP(bl[1]) && t > tc + 0.18 && t < tc + 0.42) K.twinkle(ctx, lerp(bl[0][0], bl[1][0], (t - tc - 0.18) / 0.24), lerp(bl[0][1], bl[1][1], (t - tc - 0.18) / 0.24), 20, { rot: 0.2, color: '#FFFFFF', glow: '#DDEBFF' });
    }
    if (okP(LA.nozzle)) FX.gasPuff(ctx, LA.nozzle[0], LA.nozzle[1], { t, t0: tg, dir: -0.25, seed: 5, size: 1.2, n: 14 });
  }
  dustBurst(ctx, t, tg + 0.03, S55.x + 70, S55.gy - 3, 70, { seed: 41, grow: 0.3, life: 0.9, alpha: 0.6, flat: 0.55 });
  ctx.restore();
  V.front(ctx);
  ash(ctx, t, 38, 0.75);
  drawLines(g, t, P, S, { levi: LA ? V.toScreen(LA.head[0], LA.head[1]) : null });
}

function s55Face(g, t, P, S, c1, c2, tg, cutB) {
  const { ctx } = g;
  const T1 = S.t1;
  const bo = boilOf(t);
  const u = smooth((t - cutB) / (T1 - cutB));
  city.view(ctx, 'street_side', { cam: camAt(S55.x + 120 - 40 * u, 700, 1.5 + 0.06 * u, 0.02), t, seed: CITY });
  wash(ctx, '#1A1030', 0.22);
  // a last wisp of the test burst drifting through
  FX.gasPuff(ctx, 1650, 900, { t, t0: tg, dir: -2.6, seed: 9, size: 2.2, n: 10, dur: 1.4 });
  const r = 292 + 14 * u;
  const f = drawFace(ctx, 'levi', 1110 - 20 * u, 545, r, {
    expression: 'focused', turn: -0.3, look: [-0.55, -0.08], tilt: -0.03, t, boil: bo,
    wind: [0.7 + 0.25 * Math.sin(t * 6.3), -0.15], dirt: 0.4,
  });
  // the fresh blades held low across the foreground, catching the sun
  bladePiece(ctx, [1560 - 30 * u, 1150], [900 - 30 * u, 900], 24, { glint: t > cutB + 0.5 && t < cutB + 0.75 });
  bladePiece(ctx, [1700 - 30 * u, 1130], [1990 - 30 * u, 820], 22);
  ash(ctx, t, 39, 0.65);
  drawLines(g, t, P, S, { levi: f ? [f.mouth[0] - 0.45 * r, f.mouth[1]] : null }, { sayAt: { levi: [560, 330] } });
}

// ============================================================================================ S56
// The regroup (rooftops view), from the street below: the two battered heroes, backlit in the foreground (bottom-left,
// a nearer parallax layer), look up at the rooftop. On `zip` Levi's and Mikasa's hooks bite the parapet and they swing
// up into frame, landing on `land` with a skid; Naoya steps onto the water tank at 24 fps. Then the three stand against
// the dusk sky, looking down, as the camera pushes slowly in over the riser; the heroes slide out of frame edge.

const S56 = { mik: 1140, levi: 1330, gy: 668 };
const FORE = 1.55;                                     // the heroes' parallax depth (nearer than the fighter plane)
const DARK = (hex) => K.mixHex(hex, '#120C1E', 0.62);

function s56(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0, T1 = S.t1;
  const bo = boilOf(t);
  const tz = cue(P, 'zip', 0) ?? T0, tl = cue(P, 'land', 0) ?? T0 + 0.8, tr = cue(P, 'riser', 0) ?? T0 + 2.4;
  const pushA = smooth((t - tl) / (tr - tl)), pushB = inOut((t - tr) / (T1 - tr));
  const cam = { x: 280 + 30 * pushA + 60 * pushB, y: -120 - 10 * pushA - 30 * pushB, zoom: 1.0 + 0.06 * pushA + 0.24 * pushB, rot: -0.02 + 0.015 * pushB };
  const d = jolt(t, tl, 10, 0.14, 3);
  const camS = shaken(cam, d);
  const V = city.view(ctx, 'rooftops', { cam: camS, t, seed: CITY });
  const main = (V.ledges || []).find((l) => l.name === 'main') || { y: V.ground };
  const gy = main.y, s = V.scale;
  const tank = V.tank || { x: 1560, top: 399 };
  const wind = [0.75 + 0.3 * Math.sin(t * 2.7), -0.12];

  ctx.save();
  V.apply(ctx);
  // Levi and Mikasa: hooks into the parapet on zip, swinging up from below, a landing skid on `land`
  const riders = [
    { who: 'mikasa', x: S56.mik, hook: [S56.mik - 70, gy - 6], from: [S56.mik - 260, gy + 520], seed: 2, delay: 0.05, opts: { bladeR: 'broken', expression: 'determined', dirt: 0.45 } },
    { who: 'levi', x: S56.levi, hook: [S56.levi + 40, gy - 6], from: [S56.levi - 160, gy + 560], seed: 3, delay: 0, opts: { expression: 'neutral', dirt: 0.45 } },
  ];
  const anchors = {};
  for (const R of riders) {
    const t0 = tz + R.delay, tL = tl + R.delay * 0.5;
    const fly = clamp((t - t0) / (tL - t0));
    let A;
    if (t < tL) {
      // a rising arc: up past the ledge, then dropping onto it
      const top = [R.x - 30, gy - 190];
      const q = fly, pos = q < 0.75 ? mixP(R.from, top, smooth(q / 0.75)) : mixP(top, [R.x, gy - 140], smooth((q - 0.75) / 0.25));
      const sw = lerpPose(pose('odmSwing'), pose('odmLaunch'), smooth(q));
      A = drawFighter(ctx, R.who, sw, { x: pos[0], y: pos[1], anchor: 'pelvis', scale: s, facing: -1, t, boil: bo, wind: [0.5, 0.8], ...R.opts });
      if (A && A.wireR && t >= t0) FX.odmWire(ctx, A.wireR[0], A.wireR[1], R.hook[0], R.hook[1], { t, t0, seed: R.seed, width: 2.4 });
      if (A && okP(A.nozzle)) FX.gasPuff(ctx, A.nozzle[0], A.nozzle[1], { t, t0: t0 + 0.18, dir: 1.9, seed: R.seed + 4, size: 0.6, n: 8 });
    } else {
      const lk = smooth((t - tL) / 0.4);
      const stand = R.who === 'levi' ? pose('stance', { expr: 'neutral', head: 0.22, lookY: 0.45, lookX: 0.3 }) : { ...mPose('bladeStance'), lean: 0.3, head: 0.18, lookY: 0.4 };
      const p = lerpPose(pose('land'), stand, lk);
      const skidX = 26 * outCubic((t - tL) / 0.25);
      A = drawFighter(ctx, R.who, p, { x: R.x + skidX, y: gy, scale: s, facing: -1, t, boil: bo, wind, ...R.opts });
      dustBurst(ctx, t, tL, R.x + 10, gy - 2, 50, { seed: R.seed + 10, grow: 0.25, life: 0.8, alpha: 0.7, flat: 0.55 });
    }
    anchors[R.who] = A;
  }
  // Naoya: 24-fps steps along the ledge and up onto the tank rim, afterimages trailing
  const nFrom = [tank.x + 360, gy], nTo = [tank.x, tank.top];
  const steps = FX.afterimageSteps(t, tz + 0.1, tl, 4, { ease: (u) => smooth(u) });
  const ghost = duotone('#16323E', '#DDFBFF');
  const tq = Math.floor(t * 24) / 24;
  for (const st of steps) {
    const p = [lerp(nFrom[0], nTo[0], st.u), lerp(nFrom[1], nTo[1], st.u) - Math.sin(Math.PI * st.u) * 70];
    const pz = st.u < 1 ? pose('dash') : pose('sleeves', { head: 0.25, lookY: 0.5, lookX: 0.3, expr: 'angry' });
    drawFighter(ctx, 'naoya', pz, { x: p[0], y: p[1], scale: s, facing: -1, t: st.ghost ? st.t : tq, boil: Math.floor(tq * 12), wind: [wind[0], wind[1]], ...NAOYA,
      expression: 'angry', ...(st.ghost ? { colors: ghost, alpha: st.alpha } : {}) });
  }
  if (!steps.length && t >= tl) {
    drawFighter(ctx, 'naoya', pose('sleeves', { head: 0.25, lookY: 0.5, lookX: 0.3 }), { x: nTo[0], y: nTo[1], scale: s, facing: -1, t: tq, boil: Math.floor(tq * 12), wind, ...NAOYA, expression: 'angry' });
  }
  ctx.restore();
  V.front(ctx);
  FX.embers(ctx, { t, seed: 40, n: 60, wind: 70, rise: 60, ash: 0.45, alpha: 0.85 });

  // the heroes in the foreground: a nearer layer, darkened against the light, looking up at the roof
  ctx.save();
  city.applyCam(ctx, camS, FORE);
  const hp = { turn: 0.8, headTurn: 0.85, head: -0.42, neck: -0.25, lookY: -0.8, lookX: 0.5, lean: -0.08 };
  const DA = drawFighter(ctx, 'deku', pose('stance', hp), { x: 870, y: 1390, scale: 0.95, facing: 1, ...DEKU, t, boil: bo, wind: [0.6, -0.2], expression: 'determined', colors: DARK, glowEyes: 0.6 });
  cowl(ctx, DA, t, { level: 0.4, seed: 12, face: false });
  const BA = drawFighter(ctx, 'bakugo', pose('stance', { ...hp, sR: 0.4, eR: 1.4 }), { x: 1190, y: 1500, scale: 1.0, facing: 1, ...BAKU, t, boil: bo, wind: [0.6, -0.2], expression: 'grin', colors: DARK });
  if (BA && okP(BA.handR)) for (let i = 0; i < 6; i++) FX.explosion(ctx, BA.handR[0] + 10, BA.handR[1] - 6, 26, { t, t0: T0 + 0.3 + i * 0.75, seed: 90 + i, size: 'pop', debris: false });
  ctx.restore();

  // the riser: the light warms and the frame tightens
  const rk = clamp((t - tr) / (T1 - tr));
  wash(ctx, '#FF9A50', 0.06 * rk);
  letterbox(ctx, 0.5 * smooth(rk));
  drawLines(g, t, P, S, {});
}
