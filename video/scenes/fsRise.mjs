// fsRise: shots S37-S40 of "Deku & Bakugo vs Levi, Mikasa & Naoya" (treatments/fight-vs.md): the rise.
//   S37 Low across the crater floor: Bakugo, face down, pushes himself up; a palm pop off the ground (spark) kicks him
//       up onto one knee, grinning ("...Hah. You think THAT'S enough?"); a bigger pop in his raised palm (spark); he
//       stands as the camera tilts up with him, his palms crackling hotter, and both palms blow out (explode_s).
//   S38 Deku on one knee, head bowed (hood down, as since S15); he rises; Full Cowl flickers on (crackle); he lifts his
//       head ("Kacchan... let's finish this."); on the surge (crackle_big) his eyes flare green, lightning bursts off
//       him, his torn cape whips out behind him and Blackwhip lashes out of both forearms and coils around his arms; a
//       snap zoom, rubble lifting, a push in.
//   S39 Low angle against the dusk sky, back to back: Deku facing left, Bakugo right. Wind (a gust on the cue), rubble
//       lifting off the ground, green arcs and orange sparks swirling up between them; Bakugo looks back over his
//       shoulder ("Don't slow me down, Deku!").
//   S40 Deku drops to one knee and cocks his fist, lightning gathering through the riser (SMOKESCREEN!); the fist hits
//       the ground on smash_s (two impact frames, cracks, a shock ring, rubble) and smoke pours out of the cracks; on
//       the smoke whoomp, the wide: the smoke erupts out of the crater, swallows the heroes, the trio and the street,
//       and fills the frame for S41.
// Plan: tools/fight_plan.py (S37-S40); look: treatments/fight-vs.md; brief: treatments/fight-shots-brief.md.
// Pure: every frame is a function of (t, P, S); randomness from seeded hashes; all words come from drawLines.

import { drawFighter, pose, lerpPose, joints } from './lib/anime/fighters.mjs';
import * as FX from './lib/anime/fx.mjs';
import * as city from './lib/anime/city.mjs';
import { SW, SH, FPS, clamp, lerp, smooth, outCubic, inCubic, boilOf, reached, cue, shake, drawLines } from './lib/anime/shotkit.mjs';
import * as K from './lib/amkit.mjs';

export const meta = { type: 'fight', budgetMs: 300 };
export const defaults = {};

const SHOTS = { S37: s37, S38: s38, S39: s39, S40: s40 };
export function draw(g, t, F, P, S) { const f = SHOTS[P.shot]; if (f) f(g, t, F, P, S); }

// ============================================================================================ helpers

const INK = '#0B0B12';
const PAPER = '#FFFFFF';
const TAU = Math.PI * 2;
const H = K.hash01;
const SG = (a, b, c) => H(a, b, c) * 2 - 1;
const CITY = 1;                                               // the street every fight shot uses
const DUST = { fill: '#BCA19B', shade: '#6F5B6B' };
const ROCK = ['#6C5C70', '#4A3E52', '#857487'];
const GREEN = '#5CFF8A', GREEN_HI = '#B8FFD0', GREEN_CORE = '#E9FFF1';
const DEKU = { hood: 'down', mask: 'down', cape: 'torn', dirt: 0.5 };
const BAKU = { dirt: 0.5 };
const NAO = { sleeves: 'torn' };                              // the sleeve Deku's kick shredded in S26

const fr = (t) => Math.floor(t * FPS + 0.5);
/** Frames since an event (0 on the event's own frame; negative before). */
const fIn = (t, t0) => (t0 === undefined ? -999 : fr(t) - fr(t0));
const camAt = (x, y, zoom = 1, rot = 0) => ({ x: x - SW / 2, y: y - SH / 2, zoom, rot });
const mixP = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
const add = (a, d, k = 1) => [a[0] + d[0] * k, a[1] + d[1] * k];
const finite = (p) => !!p && Number.isFinite(p[0]) && Number.isFinite(p[1]);
const span = (t, a, b) => clamp((t - a) / Math.max(1e-6, b - a));
const bell = (t, t0, a, b) => (t < t0 ? smooth((t - (t0 - a)) / a) : 1 - smooth((t - t0) / b));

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

/** A decaying per-frame jolt [dx, dy] in screen px from t0. */
function jolt(t, t0, amp, tau = 0.14, seed = 1) {
  if (t0 === undefined || t < t0 - 1e-6) return [0, 0];
  return shake(t, amp * Math.exp(-(t - t0) / tau), seed);
}
const sumJ = (...js) => js.reduce((a, b) => [a[0] + b[0], a[1] + b[1]], [0, 0]);
/** A city camera nudged by a screen-space shake. */
const shaken = (cam, d) => ({ ...cam, x: cam.x + d[0] / cam.zoom, y: cam.y + d[1] / cam.zoom });

/**
 * The near-plane camera of the close shots: the point c of the near plane sits at the frame centre (plus the screen
 * offset d), zoomed by z and turned by rot (clockwise). apply(ctx) multiplies it in; scr(p) maps a near point to the
 * screen.
 */
function nearCam(c, z, rot = 0, d = [0, 0]) {
  const cs = Math.cos(rot) * z, sn = Math.sin(rot) * z;
  const e = SW / 2 + d[0] - (cs * c[0] - sn * c[1]), f = SH / 2 + d[1] - (sn * c[0] + cs * c[1]);
  return {
    z,
    apply: (ctx) => ctx.transform(cs, sn, -sn, cs, e, f),
    scr: (p) => (finite(p) ? [cs * p[0] - sn * p[1] + e, sn * p[0] + cs * p[1] + f] : null),
  };
}

/** The pelvis that rests pose p on the ground line gy with the pelvis moved to x (draw with anchor 'pelvis'). */
function restOn(who, p, x, gy, scale, facing = 1) {
  const J = joints(who, p, { x: 0, y: gy, scale, facing });
  const py = J.pelvis[1];
  return [x, Number.isFinite(py) ? py : gy - 500 * scale];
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

/** Clip out an oval around a fighter's head (face and hair), so lightning drawn after it routes round the face. */
function clipOutHead(ctx, A, k = 1.4) {
  if (!A || !finite(A.head) || !(A.headR > 0)) return;
  const r = A.headR * k, cx = A.head[0] + A.headR * 0.1 * (A.facing || 1), cy = A.head[1] + A.headR * 0.1;
  ctx.beginPath();
  ctx.rect(-6000, -6000, 14000, 14000);
  ctx.moveTo(cx + r, cy);
  ctx.ellipse(cx, cy, r, r * 1.12, 0, 0, TAU, true);
  ctx.clip('evenodd');
}

/** Full Cowl lightning over a fighter's anchors. */
function cowl(ctx, A, t, { level = 0.45, seed = 5, alpha = 1, width = 1, face = true } = {}) {
  if (!A) return;
  const pts = [A.chest, A.pelvis, A.handR, A.handL, A.kneeR, A.kneeL, A.footR, A.footL, A.shoulderR, A.shoulderL];
  if (face) pts.push(A.head);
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
function groundRing(ctx, t, t0, x, y, r0, r1, { dur = 0.3, squash = 0.28, width = 16, alpha = 0.9, color = '#FFFFFF' } = {}) {
  const dt = t - t0;
  if (t0 === undefined || dt < 0 || dt > dur) return;
  const k = outCubic(dt / dur);
  K.shockRing(ctx, x, y, lerp(r0, r1, k), { width: width * (1 - k * 0.7), alpha: alpha * (1 - k), squash, halo: 0.25, color });
}

/** Screen-space dusk embers and ash. */
function ash(ctx, t, seed = 2, alpha = 0.85, n = 46, wind = 60) {
  FX.embers(ctx, { t, seed, n, wind, rise: 70, alpha, ash: 0.4 });
}

/** A low warm light from the sun at the upper left of the frame (additive). */
function sunWash(ctx, a = 0.2, x = 0, y = 0) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const lb = ctx.createLinearGradient(x, y, x + SW * 0.75, y + SH * 0.55);
  lb.addColorStop(0, `rgba(255,160,100,${a.toFixed(3)})`); lb.addColorStop(1, 'rgba(255,160,100,0)');
  ctx.fillStyle = lb; ctx.fillRect(0, 0, SW, SH);
  ctx.restore();
}

/** A dark frame edge (heavier at the bottom), for the close shots. */
function vignette(ctx, a = 0.45) {
  const vg = ctx.createRadialGradient(960, 470, 420, 960, 540, 1250);
  vg.addColorStop(0, 'rgba(12,6,20,0)'); vg.addColorStop(1, `rgba(12,6,20,${a.toFixed(3)})`);
  ctx.fillStyle = vg; ctx.fillRect(0, 0, SW, SH);
}

/**
 * The crater seen low across its floor (near-plane coordinates): the far rim of broken asphalt slabs standing on yRim,
 * lit along the top by the low sun at the left, then the floor running down past the frame: cracks, grit and stones
 * with long shadows to the right. x0..x1 is the span to cover.
 */
function craterFloor(ctx, { x0 = -700, x1 = 2700, yRim = 905, yBot = 1900, seed = 37 } = {}) {
  const dep = (y) => clamp((y - yRim) / (yBot - yRim));
  const g = ctx.createLinearGradient(0, yRim - 60, 0, yBot);
  g.addColorStop(0, '#7A5560'); g.addColorStop(0.1, '#5B4459'); g.addColorStop(0.4, '#3C2D46'); g.addColorStop(1, '#1D1527');
  ctx.fillStyle = g;
  ctx.fillRect(x0, yRim - 60, x1 - x0, yBot - yRim + 60);
  // raking bands of low sunlight
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 4; i++) {
    const y = yRim + 40 + 170 * i + 60 * H(seed, i, 1), hh = 30 + 40 * H(seed, i, 2);
    ctx.fillStyle = FX.rgba('#FF9F6A', 0.07 * (1 - 0.18 * i));
    ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y + 160); ctx.lineTo(x1, y + 160 + hh * 2.4); ctx.lineTo(x0, y + hh); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // cracks radiating from the crater's middle, foreshortened
  K.groundCracks(ctx, 960, yRim + 150, 1500, { seed: seed + 1, n: 9, squash: 0.22, width: 6, color: '#120C1A', lip: 'rgba(255,190,150,0.28)' });
  // grit
  ctx.fillStyle = '#2A2134';
  ctx.beginPath();
  for (let i = 0; i < 90; i++) {
    const u = H(seed, i, 3) ** 1.5, x = x0 + (x1 - x0) * H(seed, i, 4), y = yRim + 8 + (yBot - yRim) * u, r = (1.5 + 3 * H(seed, i, 5)) * (0.5 + 2.4 * u);
    ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU);
  }
  ctx.fill();
  ctx.fillStyle = '#9A7C8C';
  ctx.beginPath();
  for (let i = 0; i < 50; i++) {
    const u = H(seed, i, 6) ** 1.5, x = x0 + (x1 - x0) * H(seed, i, 7), y = yRim + 8 + (yBot - yRim) * u, r = (1.2 + 2 * H(seed, i, 8)) * (0.5 + 2 * u);
    ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU);
  }
  ctx.fill();
  // stones with long shadows away from the sun
  for (let i = 0; i < 16; i++) {
    const u = 0.04 + 0.96 * H(seed, i, 9) ** 1.6, y = yRim + (yBot - yRim) * u, x = x0 + (x1 - x0) * H(seed, i, 10);
    const r = (8 + 16 * H(seed, i, 11)) * (0.6 + 2.6 * dep(y));
    ctx.fillStyle = 'rgba(12,6,20,0.45)';
    ctx.beginPath(); ctx.ellipse(x + r * 1.4, y + r * 0.1, r * 1.9, r * 0.35, 0.05, 0, TAU); ctx.fill();
    const col = ROCK[i % 3];
    K.rock(ctx, x, y - r * 0.45, r, { seed: seed * 31 + i, rot: H(seed, i, 12) * TAU, fill: col, shade: K.shadeHex(col, 0.6), light: [-1, -0.55], lineW: Math.max(2, r * 0.09) });
  }
  // the far rim: broken slabs tipped up, a hazy warm band behind them
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const hz = ctx.createLinearGradient(0, yRim - 160, 0, yRim + 30);
  hz.addColorStop(0, 'rgba(255,150,110,0)'); hz.addColorStop(0.75, 'rgba(255,150,110,0.16)'); hz.addColorStop(1, 'rgba(255,150,110,0)');
  ctx.fillStyle = hz; ctx.fillRect(x0, yRim - 160, x1 - x0, 190);
  ctx.restore();
  ctx.lineJoin = 'round';
  const n = 18;
  for (let i = 0; i < n; i++) {
    const w = 140 + 170 * H(seed, i, 20), xm = x0 + ((x1 - x0) * (i + 0.6 * H(seed, i, 21))) / n;
    const h = 26 + 84 * H(seed, i, 22), lean = SG(seed, i, 23) * 0.45, base = yRim + 10 + 8 * SG(seed, i, 25);
    const a = [xm - w / 2, base], b = [xm + w / 2, base];
    const c = [xm + w / 2 + lean * h, base - h * (0.35 + 0.5 * H(seed, i, 24))], d = [xm - w / 2 + lean * h + w * 0.08, base - h];
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.closePath();
    ctx.fillStyle = i % 2 ? '#2E2338' : '#352841'; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
    // the top edge catches the sun; the face toward the sun is warmer
    const tk = Math.max(5, h * 0.12);
    ctx.beginPath(); ctx.moveTo(d[0], d[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(c[0], c[1] + tk * 0.6); ctx.lineTo(d[0], d[1] + tk); ctx.closePath();
    ctx.fillStyle = '#D9876A'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(d[0], d[1] + tk); ctx.lineTo(d[0] + w * 0.1, d[1] + tk * 1.4); ctx.lineTo(a[0] + w * 0.12, a[1]); ctx.closePath();
    ctx.fillStyle = 'rgba(200,120,110,0.35)'; ctx.fill();
  }
  for (let i = 0; i < 12; i++) {                              // chunks along the foot of the rim
    const x = x0 + (x1 - x0) * H(seed, i, 30), r = 14 + 30 * H(seed, i, 31), col = ROCK[(i + 1) % 3];
    K.rock(ctx, x, yRim + 16 - r * 0.3, r, { seed: seed * 17 + i, rot: H(seed, i, 32) * TAU, fill: col, shade: K.shadeHex(col, 0.6), light: [-1, -0.55], lineW: 3 });
  }
}

/** Sky-coloured backdrop of the crater street (the city view under its own camera, with parallax). */
function backdrop(ctx, t, cam) {
  return city.view(ctx, 'crater', { cam, t, seed: CITY });
}

/** Stones lifting off the ground line gy (a power aura): each rises, turns and drifts with the wind, then fades. */
function liftDebris(ctx, t, t0, { seed = 1, n = 16, x0 = 600, x1 = 1300, gy = 1000, speed = [70, 220], size = [5, 20], wind = 0, life = 2.4, loop = false, alpha = 1 } = {}) {
  if (t0 === undefined || t < t0) return;
  for (let i = 0; i < n; i++) {
    const per = life * (0.75 + 0.5 * H(seed, i, 1));
    let age;
    if (loop) age = (((t - t0 + H(seed, i, 2) * per) % per) + per) % per;
    else { age = t - t0 - 0.35 * H(seed, i, 2); if (age < 0 || age > per) continue; }
    const v = lerp(speed[0], speed[1], H(seed, i, 3)), r = lerp(size[0], size[1], H(seed, i, 4) ** 1.5);
    const x = lerp(x0, x1, H(seed, i, 5)) + wind * age * (0.6 + 0.8 * H(seed, i, 6)) + 10 * Math.sin(age * 3 + i);
    const y = gy - r * 0.6 - v * age * (0.55 + 0.45 * Math.min(1, age / 0.6));
    const a = alpha * Math.min(1, age / 0.12) * clamp((per - age) / (per * 0.3));
    if (a <= 0.02) continue;
    const col = ROCK[i % 3];
    K.rock(ctx, x, y, r, { seed: seed * 53 + i, rot: H(seed, i, 7) * TAU + age * (1.5 + 2 * H(seed, i, 8)), fill: col, shade: K.shadeHex(col, 0.6), light: [-1, -0.6], lineW: Math.max(1.5, r * 0.12), alpha: a });
  }
}

/**
 * A wall of rolling smoke (screen space), lit faintly from above: rows of big puffs drifting against each other, each
 * with a dark underside, a lit upper rim and ink arcs (the look of S41's smoke street). rise 0..1 rolls it up from
 * below the frame until it covers everything.
 */
function smokeWall(ctx, t, { seed = 1, rise = 1 } = {}) {
  if (rise <= 0.001) return;
  const oy = (1 - clamp(rise)) * 1750;
  ctx.save();
  ctx.fillStyle = '#221D25';
  ctx.fillRect(-20, oy + 180, SW + 40, SH + 140);
  ctx.lineCap = 'round';
  for (let row = 0; row < 4; row++) {
    const n = 6 + row, P = [];
    for (let i = 0; i < n; i++) {
      const dir = row % 2 ? 1 : -1, r = (230 + 120 * H(seed, i, row + 20)) * (1 - row * 0.07), w = SW + 2 * r;
      const ph = ((((i + 0.3 * H(seed, i, row + 1)) / n + dir * t * 0.035) % 1) + 1) % 1;
      P.push([-r + ph * w, oy - 150 + row * 330 + 45 * SG(seed, i, row + 5) + 22 * Math.sin(t * 0.7 + i * 1.7 + row), r, i]);
    }
    const shell = (col, k, ox, oy) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      for (const [x, y, r] of P) { const cx = x + ox * r, cy = y + oy * r; ctx.moveTo(cx + r * k, cy); ctx.arc(cx, cy, r * k, 0, TAU); }
      ctx.fill();
    };
    shell('#110E14', 1, 0.07, 0.1);
    shell(row === 0 ? '#4A3A42' : '#342B34', 0.97, -0.08, -0.12);
    shell(row % 2 ? '#221D25' : '#252028', 0.93, 0, 0);
    ctx.strokeStyle = '#110E14';
    for (const [x, y, r, i] of P) {
      if (H(seed, i, row + 40) < 0.35) continue;
      ctx.lineWidth = 4 + row;
      ctx.beginPath(); ctx.arc(x - r * 0.04, y - r * 0.06, r * 0.84, 0.2 + 0.3 * H(seed, i, row + 41), 1.4 + 0.5 * H(seed, i, row + 42)); ctx.stroke();
    }
  }
  ctx.restore();
  glow(ctx, 960, oy + 1250, 900, '#FF7A3A', 0.1);                // the fires below, glowing up through the murk
}

/** Bakugo's crackling palm: an orange glow and sparkles of size k (0..1+), boiling. */
function palmCrackle(ctx, t, p, k, seed = 1) {
  if (!finite(p) || k <= 0.01) return;
  const live = 0.7 + 0.3 * Math.sin(t * 37 + seed * 2.1);
  glow(ctx, p[0], p[1], 60 + 150 * k, '#FF9A1F', (0.18 + 0.3 * k) * live);
  glow(ctx, p[0], p[1], 20 + 50 * k, '#FFF1B0', (0.25 + 0.35 * k) * live);
  K.sparkles(ctx, { seed, t: t * 1.6, cx: p[0], cy: p[1], spread: 30 + 70 * k, n: 4 + Math.round(6 * k), size: 10 + 16 * k, color: '#FFF1B0', glow: '#FF9A1F', rate: 2.4 });
}

// ============================================================================================ S37
// Low across the crater floor, the low sun at the upper left: Bakugo face down in the grit. His hands press; on the
// first spark a palm pop off the ground kicks him up onto one knee, grit falling off him, grinning ("...Hah. You think
// THAT'S enough?"). He raises a palm: the second spark is a bigger pop that lights his face. He stands, the camera
// tilting up with him, palms crackling hotter and hotter at his sides; on explode_s he flings his arms out and both
// palms blow out in real explosions.

const B37 = 0.85;                                             // Bakugo's scale on the near plane
const B_DOWN = pose('faceDown', { sR: 1.75, eR: 1.9, wR: -1.0, handR: 'open', sL: 1.6, eL: 1.7, wL: -1.0, handL: 'open', neck: -0.35, head: -0.35, lookY: -0.5, expr: 'angry' });
const B_PUSH = pose('faceDown', { rot: 1.05, lean: 0, neck: -0.5, head: -0.5, sR: 1.65, eR: 0.15, wR: -1.3, handR: 'open', sL: 1.55, eL: 0.2, wL: -1.3, handL: 'open',
  hR: -0.05, kR: 0.3, hL: 0.1, kL: 0.4, aR: 0.9, aL: 0.8, expr: 'angry' });
const B_UP = pose('getUp', { head: -0.25, lookX: 0.5, expr: 'grin' });
const B_KNEEL = pose('kneel', { sR: 1.5, eR: 0.65, wR: 1.25, handR: 'palm', sL: 0.4, eL: 1.0, handL: 'claw', head: -0.05, lookX: 0.5, expr: 'grin' });
const B_RISE = pose('trapGrin', { turn: 0.35, lean: 0.12, bend: 0.06, head: 0.05, headTurn: 0.35, sR: -0.25, eR: -0.75, wR: 1.3, sL: 0.3, eL: 0.8, wL: -1.3, hR: -0.3, kR: 0.45, hL: 0.3, kL: 0.45, aR: 0.1, aL: 0.1 });
const B_SPREAD = pose('trapGrin', { sR: -0.75, eR: -0.35, wR: 1.15, sL: 0.75, eL: 0.35, wL: -1.15, lean: -0.04, head: -0.05, hR: -0.26, kR: 0.2, hL: 0.26, kL: 0.2 });

function s37(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0, T1 = S.t1;
  const sp1 = cue(P, 'spark', 0) ?? T0 + 0.4, sp2 = cue(P, 'spark', 1) ?? T0 + 1.2, ex = cue(P, 'explode_s', 0) ?? T0 + 2.4;
  const bo = boilOf(t);
  const gy = 1000;
  const lineT = (P.lines && P.lines[0] && P.lines[0][0]) ?? T0 + 0.8;
  // the pose and the pelvis path
  const keys = [[T0, B_DOWN], [sp1 - 0.06, lerpPose(B_DOWN, B_PUSH, 0.4)], [sp1 + 0.14, B_PUSH, outCubic], [sp1 + 0.42, B_UP], [sp2 - 0.14, B_KNEEL],
    [sp2 + 0.12, lerpPose(B_KNEEL, B_UP, 0.25), outCubic], [ex - 0.42, B_RISE], [ex - 0.08, lerpPose(B_RISE, pose('crouch', { expr: 'grin' }), 0.25)],
    [ex, B_SPREAD, outCubic], [T1, lerpPose(B_SPREAD, B_RISE, 0.12)]];
  let p = poseAt(keys, t);
  if (t > ex) p = { ...p, lean: (p.lean || 0) - 0.06 * Math.exp(-(t - ex) / 0.25), breathe: 1.5 };
  const [px] = keyed([[T0, 740], [sp1 + 0.14, 768], [sp1 + 0.42, 846], [sp2 - 0.14, 878], [ex - 0.42, 902], [T1, 912]], t);
  const pel = restOn('bakugo', p, px, gy, B37, 1);
  pel[1] -= 26 * bell(t, sp1 + 0.1, 0.08, 0.3);                // the pop lifts him off the ground for an instant
  const expression = t < sp1 ? 'angry' : 'grin';
  const wind = [-0.55 - 0.25 * Math.sin(t * 1.7), -0.1];
  const handsHot = clamp(span(t, sp2 + 0.3, ex - 0.05) ** 1.4);
  // camera: close and low on him lying in the grit, pulling back and tilting up as he rises; a snap punch-in on his
  // grin for the line (following his head up as he stands), then a pull back to the full figure for the double blast
  const [ccx, ccy, cz] = keyed([[T0, 990, 760, 1.28], [sp1 + 0.25, 975, 700, 1.2], [sp2 + 0.2, 960, 600, 1.1], [ex - 0.1, 950, 522, 1.02], [T1, 946, 505, 1.0]], t);
  const headAt = (tt) => { const q = poseAt(keys, tt), x = keyed([[T0, 740], [sp1 + 0.14, 768], [sp1 + 0.42, 846], [sp2 - 0.14, 878], [ex - 0.42, 902], [T1, 912]], tt)[0];
    return joints('bakugo', q, { x, y: restOn('bakugo', q, x, gy, B37, 1)[1], anchor: 'pelvis', scale: B37 }).head; };
  const pk = outCubic(span(t, lineT - 0.04, lineT + 0.1)) * (1 - smooth(span(t, ex - 0.62, ex - 0.14)));
  let c = [ccx, ccy], z = cz;
  if (pk > 0) {
    const now = joints('bakugo', p, { x: pel[0], y: pel[1], anchor: 'pelvis', scale: B37 }).head;
    const ref = mixP(headAt(sp2 - 0.14), headAt(ex - 0.42), smooth(span(t, sp2 + 0.12, ex - 0.42)));
    const hd = finite(now) ? mixP(ref, now, 0.65) : ref;    // follow his head up, keeping some of the pop's recoil
    const tgt = [hd[0] + 100, hd[1] + 75];
    if (finite(tgt)) { c = mixP(c, tgt, pk); z = lerp(cz, lerp(2.45, 2.6, span(t, lineT, ex - 0.62)), pk); }
  }
  const d = sumJ(jolt(t, sp1, 6, 0.12, 371), jolt(t, sp2, 9, 0.12, 372), jolt(t, ex, 18, 0.16, 373));
  const N = nearCam(c, z, 0, d);
  const tilt = clamp((760 - ccy) / 255);
  backdrop(ctx, t, shaken({ x: lerp(-110, -150, tilt), y: lerp(-290, -430, tilt), zoom: 1.5 + 0.55 * pk, rot: 0 }, mixP([0, 0], d, 0.5)));

  ctx.save();
  N.apply(ctx);
  craterFloor(ctx, { yRim: 905, seed: 37 });
  // his shadow toward the right, long in the low sun
  ctx.fillStyle = 'rgba(12,6,20,0.42)';
  ctx.beginPath(); ctx.ellipse(pel[0] + 300, gy + 6, 470, 34, 0, 0, TAU); ctx.fill();
  // the first pop: off the ground under his right palm
  const A0 = joints('bakugo', poseAt(keys, sp1), { x: px, y: pel[1], anchor: 'pelvis', scale: B37 });
  const pop1 = [A0.wristR[0] + 30, gy - 22];
  dustBurst(ctx, t, sp1, pop1[0] + 20, gy - 10, 150, { seed: 374, life: 0.9, alpha: 0.75 });
  const A = drawFighter(ctx, 'bakugo', p, { x: pel[0], y: pel[1], anchor: 'pelvis', scale: B37, facing: 1, ...BAKU, t, boil: bo, wind, expression, glowEyes: 0.25 + 0.5 * handsHot, sweat: 0.3 });
  FX.explosion(ctx, pop1[0], pop1[1], 70, { t, t0: sp1, seed: 375, size: 'pop', flat: 0.55, ground: gy, rise: 0.8 });
  K.debris(ctx, { seed: 376, t, t0: sp1, x: pop1[0], y: gy - 10, n: 9, speed: 650, spread: 1.6, angle: -1.9, gravity: 2600, size: 11, colors: ROCK, ground: gy + 4 });
  // grit falling off him as he comes up
  if (t > sp1 && t < sp1 + 1.2 && A) {
    ctx.fillStyle = '#6E5A66';
    for (let i = 0; i < 16; i++) {
      const t0 = sp1 + 0.05 + 0.5 * H(377, i, 1), dt = t - t0;
      if (dt < 0 || dt > 0.7) continue;
      const from = mixP(A.chest, A.pelvis, H(377, i, 2));
      const x = from[0] + SG(377, i, 3) * 60 + 40 * dt, y = Math.min(gy, from[1] + 30 + 1500 * dt * dt);
      ctx.beginPath(); ctx.arc(x, y, 3 + 4 * H(377, i, 4), 0, TAU); ctx.fill();
    }
  }
  if (A) {
    // the second pop: in the raised palm; then the palms heating up at his sides; then the blasts
    const aim = (h, a) => (finite(a) ? add(h, a, 34 * B37) : h);
    const A2 = joints('bakugo', poseAt(keys, sp2), { x: px, y: restOn('bakugo', poseAt(keys, sp2), px, gy, B37, 1)[1], anchor: 'pelvis', scale: B37 });
    const pop2 = [A2.wristR[0] + 40, A2.wristR[1] - 46];
    if (t > sp1 + 0.25 && t < sp2) palmCrackle(ctx, t, A.handR, 0.25 + 0.3 * span(t, sp1 + 0.25, sp2), 378);
    FX.explosion(ctx, pop2[0], pop2[1], 96, { t, t0: sp2, seed: 379, size: 'pop', rise: 1.2 });
    if (t > sp2 + 0.3 && t < ex + 0.05) {
      palmCrackle(ctx, t, aim(A.handR, A.aimR), 0.3 + 0.9 * handsHot, 380);
      palmCrackle(ctx, t, aim(A.handL, A.aimL), 0.3 + 0.9 * handsHot, 381);
    }
    const AE = joints('bakugo', B_SPREAD, { x: 912, y: restOn('bakugo', B_SPREAD, 912, gy, B37, 1)[1], anchor: 'pelvis', scale: B37 });
    const thin = 1 - 0.7 * smooth(span(t, ex + 0.3, ex + 0.75));  // the smoke thins so he stays readable
    for (const [w, sd, dx] of [[AE.wristR, 382, -1], [AE.wristL, 383, 1]]) {
      FX.explosion(ctx, w[0] + dx * 120, w[1] - 10, 140, { t, t0: ex, seed: sd, size: 'blast', rise: 1.25, alpha: thin });
    }
    // the fire lights him up
    const fl = Math.exp(-Math.max(0, t - sp1) / 0.25) * (t >= sp1 ? 1 : 0) * 0.4 + Math.exp(-Math.max(0, t - sp2) / 0.3) * (t >= sp2 ? 1 : 0) * 0.55
      + (t >= ex ? 0.5 + 0.5 * Math.exp(-(t - ex) / 0.35) : 0) + 0.35 * handsHot * (t < ex ? 1 : 0);
    glow(ctx, A.chest[0], A.chest[1] - 40, 520, '#FF8A2A', 0.22 * fl);
  }
  ctx.restore();

  ash(ctx, t, 371, 0.85, 48, 50);
  sunWash(ctx, 0.16);
  vignette(ctx, 0.42);
  const head = A ? N.scr(A.head) : null;
  drawLines(g, t, P, S, { bakugo: head }, { sayAt: { bakugo: [1450, 200] } });
}

// ============================================================================================ S38
// Deku on one knee in the crater, head bowed (his hood down, as it has been since S15), his fist in the grit; green
// sparks flicker over the knuckles. He rises; Full Cowl flickers on with the crackle and the grit jumps; he lifts his
// head, eyes glinting ("Kacchan... let's finish this."). On crackle_big the lightning surges: a snap zoom, a green flash
// and shock ring, his eyes flare, the torn cape whips out behind him, Blackwhip lashes out of both forearms and coils
// around his arms, rubble lifts.

const D38 = 0.9;
const D_KNEEL = pose('kneel', { lean: 0.35, neck: 0.25, head: 0.45, sR: 0.9, eR: 0.3, handR: 'fist', sL: 0.5, eL: 0.9, handL: 'open', lookY: 0.6, expr: 'neutral' });
const D_RISE = pose('idle', { turn: 0.3, lean: 0.02, head: 0.35, neck: 0.15, sR: -0.45, eR: -0.35, handR: 'fist', sL: 0.45, eL: 0.35, handL: 'fist',
  hR: -0.18, kR: 0.1, hL: 0.18, kL: 0.1, lookY: 0.5, expr: 'focused' });
const D_LIFT = { ...D_RISE, head: -0.04, neck: 0, lookY: 0, lookX: 0.3, expr: 'focused' };
const D_POWER = pose('idle', { turn: 0.25, lean: -0.04, head: -0.08, neck: -0.05, sR: -0.55, eR: -0.5, handR: 'fist', sL: 0.6, eL: 0.55, handL: 'fist',
  hR: -0.25, kR: 0.12, hL: 0.25, kL: 0.12, lookX: 0.25, expr: 'determined' });

/** Blackwhip coiled around a forearm [elbow, wrist]: the far half (part 'back') or the near half and the tips ('front'). */
function whipCoil(ctx, t, t0, fa, part, { seed = 1, width = 26, reach = 1, alpha = 0.95 } = {}) {
  if (!fa || !finite(fa[0]) || !finite(fa[1])) return;
  const [e, w] = fa, dx = w[0] - e[0], dy = w[1] - e[1], L = Math.hypot(dx, dy);
  if (L < 4) return;
  const ang = Math.atan2(dy, dx) - Math.PI / 2;               // local +y runs from elbow to wrist
  ctx.save();
  ctx.translate((e[0] + w[0]) / 2, (e[1] + w[1]) / 2);
  ctx.rotate(ang);
  const sway = Math.sin(t * 6 + seed) * 0.25;
  const pts = [[0, -L * 0.62], [0, L * 0.1], [L * 0.12 * sway, L * 0.5 + 40 * reach], [L * 0.3 * sway, L * 0.5 + 120 * reach]];
  FX.blackwhip(ctx, pts, { t, t0, seed, width, strands: 3, part, alpha, wrap: { x: -width * 1.7, y: -L * 0.5, w: width * 3.4, h: L * 0.95, coils: 3 }, crackle: 0.8 });
  ctx.restore();
}

function s38(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0, T1 = S.t1;
  const cr = cue(P, 'crackle', 0) ?? T0 + 0.8, big = cue(P, 'crackle_big', 0) ?? T0 + 1.6;
  const surged = reached(t, big), fs = fIn(t, big);
  const bo = boilOf(t);
  const gy = 1000;
  // camera: the kneeling figure, drifting up with him; a snap zoom on the surge, then a slow push in
  let c, z;
  if (!surged) { const k = keyed([[T0, 925, 560, 1.05], [cr, 925, 528, 1.07], [big, 925, 470, 1.13]], t); c = [k[0], k[1]]; z = k[2]; }
  else {
    const k = outCubic((t - big) / 0.1), k2 = smooth(span(t, big + 0.1, T1));
    c = [925, lerp(lerp(470, 405, k), 380, k2)]; z = lerp(lerp(1.13, 1.36, k), 1.5, k2);
  }
  const d = sumJ(jolt(t, cr, 5, 0.1, 381), jolt(t, big, 20, 0.16, 382));
  const N = nearCam(c, z, 0, d);
  const tilt = clamp((560 - c[1]) / 180);
  backdrop(ctx, t, shaken({ x: -60, y: lerp(-360, -470, tilt), zoom: lerp(1.5, 1.62, tilt), rot: 0 }, mixP([0, 0], d, 0.5)));

  const keys = [[T0, D_KNEEL], [T0 + 0.7, D_RISE], [cr + 0.15, D_RISE], [big - 0.2, D_LIFT], [big - 0.04, { ...D_LIFT, lean: 0.12, head: 0.06 }], [big + 0.07, D_POWER, outCubic]];
  let p = poseAt(keys, t);
  if (surged) p = { ...p, breathe: 1.5, sR: p.sR - 0.08 * Math.sin(t * 2.2), sL: p.sL + 0.08 * Math.sin(t * 2.2 + 0.4) };
  const [px] = keyed([[T0, 890], [T0 + 0.7, 918], [T1, 924]], t);
  const pel = restOn('deku', p, px, gy, D38, 1);
  const glowE = surged ? clamp(0.65 + (t - big) / 0.08) * (0.92 + 0.08 * Math.sin(t * 29)) : 0.35 * smooth(span(t, cr, big - 0.1));
  const lineT = (P.lines && P.lines[0] && P.lines[0][0]) ?? T0 + 1.2;
  const faceClear = t >= lineT - 0.1;                           // while the line is up, the arcs route round his face
  const level = surged ? lerp(0.8, 0.5, smooth(span(t, big, big + 0.8))) : t >= cr ? 0.22 + 0.12 * smooth(span(t, cr, big)) : 0;
  const gust = surged ? Math.exp(-(t - big) / 0.55) : 0;
  const wind = [-0.5 - 2.0 * gust - 0.15 * Math.sin(t * 1.9) - 0.25 * (surged ? 1 : 0), -0.12 - 1.1 * gust];
  const o = { x: pel[0], y: pel[1], anchor: 'pelvis', scale: D38, facing: 1, ...DEKU, t, boil: bo, wind, glowEyes: glowE, sweat: 0.2 };
  const J = joints('deku', p, o);

  ctx.save();
  N.apply(ctx);
  craterFloor(ctx, { yRim: 905, seed: 38 });
  ctx.fillStyle = 'rgba(12,6,20,0.4)';
  ctx.beginPath(); ctx.ellipse(pel[0] + 260, gy + 6, 400, 30, 0, 0, TAU); ctx.fill();
  // the green aura behind him once he is powered
  if (t >= cr) glow(ctx, J.neck[0], J.neck[1] + 120, 420 + 200 * gust, GREEN, (surged ? 0.2 + 0.16 * gust : 0.1) * (0.85 + 0.15 * Math.sin(t * 23)));
  liftDebris(ctx, t, big, { seed: 383, n: 18, x0: pel[0] - 520, x1: pel[0] + 520, gy, speed: [90, 260], size: [6, 22], wind: -40, life: 2.2 });
  // Blackwhip: the far halves of the coils, behind the arms
  if (surged) {
    whipCoil(ctx, t, big, [J.elbowL, J.wristL], 'back', { seed: 384, width: 24 });
    whipCoil(ctx, t, big, [J.elbowR, J.wristR], 'back', { seed: 385, width: 26 });
  }
  if (surged) {
    // a green backlight behind the cape, then a lit rim along his whole silhouette (the cape's edge included)
    glow(ctx, J.shoulderL[0] - 160, J.shoulderL[1] + 150, 380, GREEN, 0.32 + 0.25 * gust);
    drawFighter(ctx, 'deku', p, { ...o, x: o.x - 7, y: o.y - 4, silhouette: '#A6FFC6' });
  }
  const A = drawFighter(ctx, 'deku', p, o);
  // the cape whipping out behind him on the surge: streaks trailing off its ragged edge
  if (fs >= 0 && fs < 8 && A) {
    const k = fs / 8, x0 = Math.min(A.shoulderL[0], A.pelvis[0]) - 60, y0 = A.shoulderL[1], y1 = A.pelvis[1] + 160;
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const y = lerp(y0, y1, (i + 0.5 * H(386, i, 3)) / 9) - 60 * k, L = (180 + 240 * H(386, i, 2)) * (1 - 0.5 * k);
      const x = x0 - 40 * H(386, i, 1) - 120 * k;
      ctx.strokeStyle = i % 3 ? `rgba(26,25,22,${(0.6 * (1 - k)).toFixed(3)})` : `rgba(184,255,208,${(0.5 * (1 - k)).toFixed(3)})`;
      ctx.lineWidth = i % 3 ? 7 + 5 * H(386, i, 4) : 3;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - L, y - L * 0.32); ctx.stroke();
    }
    ctx.restore();
  }
  if (A) {
    // green sparks over the knuckles before he is up; the cowl once it ignites
    if (!surged && t < cr + 0.2) {
      const kn = A.tipR || A.handR;
      for (const [ft, a] of [[T0 + 0.15, 0.7], [T0 + 0.5, 0.45], [cr - 0.1, 0.6]]) {
        const dt = t - ft;
        if (dt < 0 || dt > 0.2) continue;
        K.twinkle(ctx, kn[0] + 20 * SG(387, ft * 10, 1), kn[1] - 16, 34 * a * (1 - dt / 0.2), { color: GREEN_CORE, glow: GREEN, alpha: 1 - dt / 0.2, rot: 0.3 });
        glow(ctx, kn[0], kn[1], 140 * a, GREEN, 0.5 * (1 - dt / 0.2));
      }
    }
    ctx.save();
    if (faceClear) clipOutHead(ctx, A);
    if (t >= cr) {
      const flick = surged ? 1 : (fIn(t, cr) < 6 ? 1 : 0.55 + 0.45 * (Math.floor(t * 15) % 3 !== 0));
      cowl(ctx, A, t, { level: level * flick, seed: 388, width: 1.0, face: false });
      if (t < cr + 0.3) {                                      // the first crackle: two arcs across his body
        const b = boilOf(t, 15), u = 1 - (t - cr) / 0.3;
        K.lightning(ctx, A.shoulderL[0] - 60, A.shoulderL[1] - 40, A.handR[0] + 40, A.handR[1] + 30, { seed: 389 + b, boil: b, width: 6, color: GREEN_CORE, glow: GREEN, branches: 2, alpha: u });
        K.debris(ctx, { seed: 390, t, t0: cr, x: pel[0], y: gy - 6, n: 10, speed: 360, spread: 2.6, angle: -Math.PI / 2, gravity: 2200, size: 7, colors: ROCK, ground: gy + 2 });
      }
    }
    // the surge: bolts bursting off him, a shock ring, the ground ring
    if (surged) {
      const dt = t - big;
      if (dt < 0.45) {
        const b = boilOf(t, 15), u = 1 - dt / 0.45;
        for (let i = 0; i < 6; i++) {
          const a = -Math.PI / 2 + (i - 2.5) * 0.62 + 0.2 * SG(391, i + b * 7, 1);
          const from = i % 2 ? A.chest : (i % 4 === 0 ? A.shoulderL : A.shoulderR), L = 420 + 260 * H(391, i + b * 7, 2);
          K.lightning(ctx, from[0], from[1], from[0] + Math.cos(a) * L, from[1] + Math.sin(a) * L * 0.9, { seed: 392 + i * 5 + b, boil: b, width: 8, color: GREEN_CORE, glow: GREEN, branches: 3, alpha: u });
        }
        K.shockRing(ctx, A.chest[0], A.chest[1], 60 + 760 * outCubic(dt / 0.45), { width: 26 * u + 4, color: GREEN_HI, alpha: 0.85 * u, halo: 0.25 });
      }
    }
    ctx.restore();
    if (surged) {
      groundRing(ctx, t, big, pel[0], gy, 60, 760, { dur: 0.4, squash: 0.16, width: 18, color: GREEN_HI });
      dustBurst(ctx, t, big, pel[0] - 300, gy - 20, 170, { seed: 393, life: 1.0, alpha: 0.65, grow: 0.3 });
      dustBurst(ctx, t, big, pel[0] + 320, gy - 20, 170, { seed: 394, life: 1.0, alpha: 0.65, grow: 0.3 });
      whipCoil(ctx, t, big, [A.forearmL[0], A.forearmL[1]], 'front', { seed: 384, width: 24 });
      whipCoil(ctx, t, big, [A.forearmR[0], A.forearmR[1]], 'front', { seed: 385, width: 26 });
      for (const e of [A.eyeR, A.eyeL]) if (finite(e)) glow(ctx, e[0], e[1], 30 + 40 * gust, GREEN, 0.35 * glowE);
    } else if (glowE > 0.05) {
      for (const e of [A.eyeR, A.eyeL]) if (finite(e)) glow(ctx, e[0], e[1], 26, GREEN, 0.4 * glowE);
    }
  }
  ctx.restore();

  ash(ctx, t, 381, 0.85, 46, surged ? -140 : 40);
  sunWash(ctx, 0.14);
  if (surged && t - big < 0.3) K.concentrationLines(ctx, { cx: 930, cy: 420, n: 110, inner: 430, outer: 2300, color: '#FFFFFF', alpha: 0.3 * (1 - (t - big) / 0.3), seed: 395, boil: boilOf(t, 15) });
  vignette(ctx, 0.42);
  FX.impactFlash(ctx, { t, t0: big + 2 / FPS, color: '#B8FFD0', dur: 0.15, alpha: 0.35 });
  FX.impactFlash(ctx, { t, t0: cr, color: '#B8FFD0', dur: 0.1, alpha: 0.25 });
  // the surge's two impact frames: his silhouette in ink on paper, then negative
  const chestS = A ? N.scr(A.chest) : [930, 540];
  impactBW(ctx, t, big, { at: chestS, seed: 396, frames: 2, neg: [false, true], inner: 230, n: 58 }, (ink) => {
    N.apply(ctx);
    drawFighter(ctx, 'deku', p, { ...o, silhouette: ink });
  });
  const head = A ? N.scr(A.head) : null;
  drawLines(g, t, P, S, { deku: head }, { sayAt: { deku: [1460, 190] } });
}

// ============================================================================================ S39
// Low angle against the dusk sky, the camera on the ground: Deku and Bakugo back to back, Deku facing left, Bakugo
// right, towering over the frame. The wind picks up on its cue (capes and hair streaming, dust skimming the ground),
// rubble lifts off the ground and floats up, green arcs and orange sparks swirl up together between them. Bakugo looks
// back over his shoulder: "Don't slow me down, Deku!". A slow push in with a slight roll.

const S39S = 0.87;
const D39 = pose('stance', { lean: 0.06, head: 0.02, lookX: 0.25, expr: 'determined' });
const B39 = pose('stance', { lean: 0.1, handR: 'claw', handL: 'claw', sR: 0.75, eR: 1.6, wR: 0.9, sL: 1.15, eL: 1.0, wL: 0.9, expr: 'grin' });
const B39_LOOK = pose('lookBack', { handR: 'claw', handL: 'claw', lookY: -0.05, expr: 'shout' });

function s39(g, t, F, P, S) {
  const { ctx } = g;
  const T0 = S.t0, T1 = S.t1;
  const wT = cue(P, 'wind', 0) ?? T0 + 0.4;
  const lineT = (P.lines && P.lines[0] && P.lines[0][0]) ?? T0 + 0.8;
  const bo = boilOf(t);
  const gy = 1000;
  const k = smooth(span(t, T0, T1));
  const rot = lerp(-0.02, 0.015, k);
  const d = jolt(t, wT, 5, 0.2, 391);
  const zN = lerp(1.0, 1.08, k);
  const N = nearCam([965, 1000 - lerp(520, 515, k) / zN], zN, rot, d);
  const V = backdrop(ctx, t, shaken({ x: -100, y: lerp(-560, -600, k), zoom: lerp(1.4, 1.46, k), rot }, mixP([0, 0], d, 0.4)));
  void V;
  const gustK = smooth(span(t, wT, wT + 0.35));
  const gust = 0.55 + 0.75 * gustK + 0.18 * gustK * Math.sin(t * 3.1) + 0.1 * Math.sin(t * 1.3);
  const wind = [0.9 * gust, -0.25 - 0.15 * gustK];

  // the sun low between them, and the two auras: green on Deku's side, orange on Bakugo's
  ctx.save();
  N.apply(ctx);
  glow(ctx, 960, 560, 900, '#FFB070', 0.22);
  const pulseG = 0.85 + 0.15 * Math.sin(t * 19);
  glow(ctx, 760, 520, 620, GREEN, 0.2 * pulseG);
  glow(ctx, 1180, 520, 620, '#FF8A2A', 0.2 * (0.85 + 0.15 * Math.sin(t * 23 + 1)));
  // the ground: rubble at a grazing angle, dust skimming along it
  const gr = ctx.createLinearGradient(0, gy - 70, 0, gy + 300);
  gr.addColorStop(0, '#5E4558'); gr.addColorStop(0.3, '#3A2B44'); gr.addColorStop(1, '#1C1426');
  ctx.fillStyle = gr;
  ctx.beginPath(); ctx.moveTo(-600, gy - 40);
  for (let i = 0; i <= 24; i++) { const x = -600 + (3200 * i) / 24; ctx.lineTo(x, gy - 40 - 34 * H(396, i, 1) - (i % 3 === 0 ? 30 : 0)); }
  ctx.lineTo(2600, gy + 600); ctx.lineTo(-600, gy + 600); ctx.closePath(); ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = 'rgba(255,170,120,0.45)'; ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i <= 24; i++) { const x = -600 + (3200 * i) / 24; const y = gy - 38 - 34 * H(396, i, 1) - (i % 3 === 0 ? 30 : 0); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
  ctx.stroke();
  ctx.restore();
  liftDebris(ctx, t, T0 - 2, { seed: 397, n: 26, x0: 120, x1: 1800, gy: gy - 20, speed: [60, 170], size: [7, 26], wind: 90 * gust, life: 2.6, loop: true, alpha: 0.95 });
  // the heroes, back to back
  const lookK = smooth(span(t, lineT - 0.15, lineT + 0.15)) * (1 - smooth(span(t, lineT + 1.9, lineT + 2.2)));
  const bp = lerpPose(B39, B39_LOOK, lookK);
  const dp = lerpPose(D39, { ...D39, headTurn: 0.2, lookX: -0.5 }, smooth(span(t, lineT + 0.4, lineT + 0.8)));
  const breath = Math.sin(t * TAU * 0.9);
  const pd = restOn('deku', dp, 775, gy, S39S, -1), pb = restOn('bakugo', bp, 1150, gy, S39S, 1);
  const DA = drawFighter(ctx, 'deku', dp, { x: pd[0], y: pd[1] + 3 * breath, anchor: 'pelvis', scale: S39S, facing: -1, ...DEKU, t, boil: bo, wind, glowEyes: 0.7 + 0.1 * Math.sin(t * 13), sweat: 0.3 });
  const BA = drawFighter(ctx, 'bakugo', bp, { x: pb[0], y: pb[1] - 3 * breath, anchor: 'pelvis', scale: S39S, facing: 1, ...BAKU, t, boil: bo, wind, glowEyes: 0.35, sweat: 0.3 });
  if (DA) {
    cowl(ctx, DA, t, { level: 0.5, seed: 398, width: 1.0, face: false });
    whipCoil(ctx, t, T0 - 2, DA.forearmL, 'front', { seed: 399, width: 18, reach: 0.4, alpha: 0.8 });
    whipCoil(ctx, t, T0 - 2, DA.forearmR, 'front', { seed: 400, width: 18, reach: 0.4, alpha: 0.8 });
  }
  if (BA) for (const [h, a, sd] of [[BA.handR, BA.aimR, 401], [BA.handL, BA.aimL, 402]]) palmCrackle(ctx, t, finite(a) ? add(h, a, 26) : h, 0.75 + 0.2 * Math.sin(t * 9 + sd), sd);
  // green arcs and orange sparks swirling up between them
  if (DA && BA) {
    const cx = (DA.chest[0] + BA.chest[0]) / 2, top = Math.min(DA.top, BA.top) - 140;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const at = (i, tt) => {
      const per = 1.3 + 1.1 * H(403, i, 1), ph = ((tt / per + H(403, i, 2)) % 1 + 1) % 1;
      const sw = 70 + 180 * H(403, i, 3) * (0.4 + ph);
      return [cx + Math.sin(ph * TAU * (1 + H(403, i, 4)) + i) * sw + 60 * wind[0] * ph, lerp(gy - 40, top, ph), ph];
    };
    glow(ctx, cx, (gy + top) / 2, 420, GREEN, 0.1);
    glow(ctx, cx, (gy + top) / 2 - 80, 380, '#FF9A1F', 0.1);
    ctx.lineCap = 'round';
    for (let i = 0; i < 62; i++) {
      const [x, y, ph] = at(i, t), [x0, y0, ph0] = at(i, t - 0.05);
      const isG = i % 2 === 0, r = (3 + 4.5 * H(403, i, 5)) * (1 - 0.45 * ph), a = Math.sin(Math.PI * ph);
      ctx.fillStyle = isG ? FX.rgba(GREEN, 0.42 * a) : FX.rgba('#FF9A1F', 0.42 * a);
      ctx.beginPath(); ctx.arc(x, y, r * 3.4, 0, TAU); ctx.fill();
      if (ph0 < ph) {                                         // a short streak along its path
        ctx.strokeStyle = isG ? FX.rgba(GREEN, 0.75 * a) : FX.rgba('#FFB13B', 0.75 * a);
        ctx.lineWidth = r * 1.1;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x, y); ctx.stroke();
      }
      ctx.fillStyle = isG ? FX.rgba(GREEN_HI, a) : FX.rgba('#FFF1B0', a);
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    }
    ctx.restore();
    // an arc jumping from his shoulder to Bakugo's palm every few beats
    const b = boilOf(t, 15), slot = Math.floor(t * 2.5), u = t * 2.5 - slot;
    if (u < 0.3 && H(404, slot, 1) < 0.8) {
      const from = H(404, slot, 2) < 0.5 ? DA.shoulderL : DA.head, to = H(404, slot, 3) < 0.5 ? BA.handR : BA.handL;
      if (finite(from) && finite(to)) K.lightning(ctx, from[0], from[1], to[0], to[1] - 20, { seed: 405 + slot, boil: b, width: 5, color: GREEN_CORE, glow: GREEN, branches: 2, alpha: 1 - u / 0.3 });
    }
  }
  // dust skimming low along the ground with the wind, in front of their boots
  for (let i = 0; i < 6; i++) {
    const per = 1.6 + 0.8 * H(406, i, 1), ph = (((t - T0) / per + H(406, i, 2)) % 1 + 1) % 1;
    const x = lerp(-200, 2200, ph), y = gy + 30 + 40 * H(406, i, 3);
    K.dustCloud(ctx, x, y, 70 + 60 * H(406, i, 4), { seed: 407 + i, t, fill: DUST.fill, shade: DUST.shade, outline: null, alpha: 0.35 * Math.sin(Math.PI * ph) * (0.5 + 0.5 * gustK), flat: 0.6 });
  }
  ctx.restore();

  // rubble right in front of the lens: dark, big, rim-lit along the top
  for (const [x, y, r, sd] of [[90, 1080, 190, 1], [330, 1110, 120, 2], [1720, 1090, 210, 3], [1500, 1120, 110, 4]]) {
    K.rock(ctx, x + 6 * Math.sin(t * 0.7 + sd), y, r, { seed: 409 + sd, rot: sd * 1.3, fill: '#2A2034', shade: '#16101E', light: [-1, -0.8], lineW: 6 });
  }
  ash(ctx, t, 392, 0.9, 60, 120 + 160 * gustK);
  K.speedStreaks(ctx, { angle: 0.04, n: 16, color: '#FFE2C8', alpha: 0.12 * gustK, seed: 408, t, speed: 2600, w: SW, h: SH, thick: 3, len: [160, 520] });
  vignette(ctx, 0.36);
  const head = BA ? N.scr(BA.head) : null;
  drawLines(g, t, P, S, { bakugo: head }, { sayAt: { bakugo: [1530, 330] } });
}

// ============================================================================================ S40
// Medium and low, the back-to-back stance of S39: Deku drops to one knee and cocks his fist high, Full Cowl gathering
// into it through the riser (concentration lines, rubble trembling up, SMOKESCREEN!). On smash_s a one-frame smear, two
// impact frames, then cracks shooting out from the fist, a ring, rubble and dust; smoke starts pouring out of the
// cracks. On the smoke whoomp, the wide of the crater: the smoke erupts, swallows the heroes, the trio on the rim and
// the street, and rolls over the camera until the frame is all smoke.

const D40 = 0.9, B40 = 0.72;
const D40_READY = pose('stance', { lean: 0.08, lookX: 0.2, expr: 'determined' });
const D40_WIND = pose('groundPunch', { lean: 0.45, bend: 0.1, neck: -0.2, head: -0.3, sR: -2.5, eR: -0.9, handR: 'fist', sL: 0.9, eL: 0.6, handL: 'open', expr: 'shout' });
const D40_HIT = pose('groundPunch', { expr: 'shout' });
const B40_P = pose('stance', { lean: 0.1, handR: 'claw', handL: 'claw', lookX: 0.4, expr: 'grin' });
const DX40 = 930;                                             // Deku's pelvis x on the near plane
const ATTACK40 = { attackAt: { deku: [1395, 178] }, scale: 0.8 };   // SMOKESCREEN! at the upper right, clear of the fist

function s40(g, t, F, P, S) {
  const smokeT = cue(P, 'smoke', 0) ?? S.t0 + 2.4;
  if (!reached(t, smokeT)) s40Punch(g, t, P, S, smokeT);
  else s40Wide(g, t, P, S, smokeT);
}

function s40Punch(g, t, P, S, smokeT) {
  const { ctx } = g;
  const T0 = S.t0;
  const rT = cue(P, 'riser', 0) ?? T0 + 1.6, hitT = cue(P, 'smash_s', 0) ?? T0 + 2.0;
  const bo = boilOf(t);
  const gy = 1000;
  const fh = fIn(t, hitT);
  const hit = fh >= 0;
  const gather = smooth(span(t, rT - 0.3, hitT));
  const [ccx, ccy, cz] = keyed([[T0, 1000, 480, 0.93], [rT - 0.3, 905, 545, 1.06], [hitT, 845, 575, 1.15], [smokeT, 845, 575, 1.12]], t);
  const trem = t > rT && !hit ? shake(t, 4 * gather, 409) : [0, 0];
  const d = sumJ(trem, jolt(t, hitT, 10, 0.18, 410));
  const N = nearCam([ccx, ccy], cz, 0.01, d);
  const tilt = clamp((ccy - 480) / 95);
  backdrop(ctx, t, shaken({ x: -120, y: lerp(-400, -340, tilt), zoom: lerp(1.5, 1.56, tilt), rot: 0.01 }, mixP([0, 0], d, 0.5)));

  // Deku: drop and cock the fist, then the punch (one smear frame before the hit)
  const keys = [[T0, D40_READY], [T0 + 0.45, D40_READY], [T0 + 0.9, lerpPose(D40_READY, D40_WIND, 0.7), inCubic], [T0 + 1.25, D40_WIND, outCubic], [hitT - 0.067, D40_WIND],
    [hitT, D40_HIT, (u) => u]];
  let dp = poseAt(keys, t);
  if (!hit && t > T0 + 1.25) dp = { ...dp, sR: dp.sR - 0.1 * gather, eR: dp.eR - 0.1 * gather };
  const smear = fh === -1;
  if (smear) dp = lerpPose(D40_WIND, D40_HIT, 0.55);
  const pd = restOn('deku', dp, DX40, gy, D40, -1);
  const DO = { x: pd[0], y: pd[1], anchor: 'pelvis', scale: D40, facing: -1, ...DEKU, t, boil: bo, wind: [0.5 + 0.3 * Math.sin(t * 1.7), -0.15 - 0.5 * gather], glowEyes: 0.7 + 0.3 * gather, sweat: 0.3 };
  const bp = lerpPose(B40_P, pose('lookBack', { handR: 'claw', handL: 'claw', expr: 'grin' }), smooth(span(t, T0 + 0.2, T0 + 0.7)) * (1 - smooth(span(t, rT, rT + 0.3))));
  const pb = restOn('bakugo', bp, 1440, gy - 75, B40, 1);
  const BO = { x: pb[0], y: pb[1], anchor: 'pelvis', scale: B40, facing: 1, ...BAKU, t, boil: bo, wind: [0.5, -0.15], glowEyes: 0.3, sweat: 0.3 };
  const JH = joints('deku', D40_HIT, { ...DO, ...restOnXY('deku', D40_HIT, DX40, gy, D40, -1) });
  const fist = [JH.wristR[0] - 40, gy - 8];

  ctx.save();
  N.apply(ctx);
  craterFloor(ctx, { yRim: 880, seed: 40 });
  ctx.fillStyle = 'rgba(12,6,20,0.4)';
  ctx.beginPath(); ctx.ellipse(1000, gy + 8, 620, 34, 0, 0, TAU); ctx.fill();
  glow(ctx, 860, 640, 600, GREEN, (0.12 + 0.3 * gather) * (0.85 + 0.15 * Math.sin(t * 21)));
  liftDebris(ctx, t, rT - 0.25, { seed: 411, n: 16, x0: 420, x1: 1450, gy, speed: [40, 110], size: [5, 15], wind: 0, life: 1.6, alpha: hit ? 0 : 1 });
  if (hit) {
    K.groundCracks(ctx, fist[0], gy + 4, 900, { seed: 412, n: 10, grow: outCubic((t - hitT) / 0.16), squash: 0.26, width: 9, color: '#0E0A14', lip: 'rgba(184,255,208,0.55)' });
    const b = boilOf(t, 15), u = clamp(1 - (t - hitT) / 0.35);
    for (let i = 0; i < 5 && u > 0; i++) {
      const a = Math.PI + (i - 2) * 0.55 + 0.15 * SG(413, i + b, 1), L = 260 + 300 * H(413, i + b, 2);
      K.lightning(ctx, fist[0], fist[1], fist[0] + Math.cos(a) * L, fist[1] + Math.sin(a) * L * 0.22 + 10, { seed: 414 + i + b * 3, boil: b, width: 6, color: GREEN_CORE, glow: GREEN, branches: 2, alpha: u });
    }
  }
  const BA = drawFighter(ctx, 'bakugo', bp, BO);
  if (BA) for (const [h, sd] of [[BA.handR, 415], [BA.handL, 416]]) palmCrackle(ctx, t, h, 0.55 + 0.35 * gather, sd);
  // the punch's smear: a green-black wedge along the fist's path
  if (smear) {
    const JW = joints('deku', D40_WIND, { ...DO, ...restOnXY('deku', D40_WIND, DX40, gy, D40, -1) });
    const a0 = JW.wristR, a1 = fist;
    if (finite(a0)) {
      ctx.save();
      ctx.beginPath(); ctx.moveTo(a0[0] - 40, a0[1]); ctx.lineTo(a0[0] + 40, a0[1]); ctx.lineTo(a1[0] + 70, a1[1] - 30); ctx.lineTo(a1[0] - 70, a1[1] - 30); ctx.closePath();
      ctx.fillStyle = 'rgba(20,40,28,0.75)'; ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = FX.rgba(GREEN, 0.7); ctx.lineWidth = 6;
      for (let i = 0; i < 4; i++) { const o = (i - 1.5) * 26; ctx.beginPath(); ctx.moveTo(a0[0] + o, a0[1]); ctx.lineTo(a1[0] + o * 1.6, a1[1] - 30); ctx.stroke(); }
      ctx.restore();
    }
  }
  const DA = drawFighter(ctx, 'deku', dp, DO);
  if (DA) {
    cowl(ctx, DA, t, { level: 0.55 + 0.45 * gather, seed: 417, width: 1.05 });
    if (!hit) {
      // Full Cowl gathering into the raised fist
      const fp = DA.tipR || DA.handR;
      glow(ctx, fp[0], fp[1], 90 + 260 * gather, GREEN, 0.25 + 0.6 * gather);
      glow(ctx, fp[0], fp[1], 30 + 70 * gather, GREEN_CORE, 0.3 + 0.6 * gather);
      if (gather > 0.05) {
        const b = boilOf(t, 15);
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * TAU + b * 0.9, L = 380 * (1 - 0.5 * gather);
          K.lightning(ctx, fp[0] + Math.cos(a) * L, fp[1] + Math.sin(a) * L, fp[0], fp[1], { seed: 418 + i + b * 5, boil: b, width: 4 + 3 * gather, color: GREEN_CORE, glow: GREEN, branches: 1, alpha: gather });
        }
      }
    }
  }
  if (hit) {
    groundRing(ctx, t, hitT, fist[0], gy, 40, 900, { dur: 0.32, squash: 0.2, width: 20, color: GREEN_HI });
    dustBurst(ctx, t, hitT, fist[0], gy - 30, 170, { seed: 419, life: 0.7, alpha: 0.55, grow: 0.25 });
    K.debris(ctx, { seed: 420, t, t0: hitT, x: fist[0], y: gy - 10, n: 14, speed: 1100, spread: 2.2, angle: -Math.PI / 2, gravity: 2600, size: 16, colors: ROCK, ground: gy + 20 });
    // smoke pouring out of the cracks
    FX.smokescreen(ctx, { t, t0: hitT + 0.03, cx: fist[0] + 120, cy: gy - 140, w: 1700, h: 560, seed: 421, density: 0.85, src: [fist[0], gy] });
  }
  ctx.restore();

  ash(ctx, t, 422, 0.8, 44, 60);
  sunWash(ctx, 0.12);
  const fistS = N.scr(fist);
  if (!hit && t > rT) K.concentrationLines(ctx, { cx: fistS[0], cy: fistS[1] - 200, n: 120, inner: 380, outer: 2400, color: '#FFFFFF', alpha: 0.35 * gather, seed: 423, boil: boilOf(t, 10) });
  vignette(ctx, 0.4);
  impactBW(ctx, t, hitT, { at: fistS, seed: 424, frames: 2, neg: [false, true], inner: 160, n: 60 }, (ink) => {
    N.apply(ctx);
    drawFighter(ctx, 'bakugo', bp, { ...BO, silhouette: ink });
    drawFighter(ctx, 'deku', D40_HIT, { ...DO, ...restOnXY('deku', D40_HIT, DX40, gy, D40, -1), silhouette: ink });
  });
  if (hit && fh >= 2) FX.impactFlash(ctx, { t, t0: hitT + 2 / FPS, color: '#B8FFD0', dur: 0.15, alpha: 0.3 });
  drawLines(g, t, P, S, {}, ATTACK40);
}

/** {x, y} of the pelvis that rests a pose on the ground (for joints / silhouettes of a pose other than the drawn one). */
function restOnXY(who, p, x, gy, scale, facing) { const q = restOn(who, p, x, gy, scale, facing); return { x: q[0], y: q[1], anchor: 'pelvis' }; }

function s40Wide(g, t, P, S, smokeT) {
  const { ctx } = g;
  const T1 = S.t1;
  const bo = boilOf(t);
  const u = clamp((t - smokeT) / Math.max(0.1, T1 - smokeT));
  const cam = camAt(lerp(1120, 1060, smooth(u)), lerp(565, 625, smooth(u)), lerp(1.0, 1.3, inCubic(u) * 0.6 + u * 0.4));
  const d = jolt(t, smokeT, 14, 0.2, 425);
  const V = city.view(ctx, 'crater', { cam: shaken(cam, d), t, seed: CITY });
  const piles = V.piles || [];
  const heap = piles[1] ? [piles[1].x, piles[1].top + 6] : [1560, 700];
  const deku = [1000, 818], baku = [1150, 832];
  const sD = V.scaleAt(deku[1]), sB = V.scaleAt(baku[1]);
  const tt = smokeT + (t - smokeT) * 1.25;                    // the eruption, sped up to swallow the street in time

  ctx.save();
  V.apply(ctx);
  const nRim = [1745, 740], mRim = [1590, 705];
  const react = smooth(span(t, smokeT + 0.08, smokeT + 0.3));
  drawFighter(ctx, 'levi', lerpPose(pose('bladeStance'), pose('bladeBlock'), react), { x: heap[0], y: heap[1], scale: piles[1] ? piles[1].scale : V.scaleAt(700), facing: -1, t, boil: bo, wind: [-0.9, -0.3], expression: 'focused' });
  drawFighter(ctx, 'mikasa', lerpPose(pose('bladeStance'), pose('block'), react), { x: mRim[0], y: mRim[1], scale: V.scaleAt(mRim[1]), facing: -1, t, boil: bo, wind: [-0.9, -0.3], expression: 'determined' });
  drawFighter(ctx, 'naoya', lerpPose(pose('sleeves'), pose('dodge'), react), { x: nRim[0], y: nRim[1], scale: V.scaleAt(nRim[1]), facing: -1, ...NAO, t, boil: bo, wind: [-0.9, -0.3], expression: 'smirk' });
  const DA = drawFighter(ctx, 'deku', D40_HIT, { x: deku[0], y: deku[1], scale: sD, facing: -1, ...DEKU, t, boil: bo, wind: [0.6, -0.6], glowEyes: 0.9 });
  drawFighter(ctx, 'bakugo', B40_P, { x: baku[0], y: baku[1], scale: sB, facing: 1, ...BAKU, t, boil: bo, wind: [0.6, -0.6] });
  if (DA) cowl(ctx, DA, t, { level: 0.6, seed: 426, alpha: 1 - smooth(span(t, smokeT, smokeT + 0.3)) });
  const src = DA && finite(DA.handR) ? [DA.handR[0], deku[1]] : [deku[0] - 40, deku[1]];
  // the eruption: a dark dome bursting out of the crater, then the smokescreen rolling over everything
  const dt = t - smokeT;
  if (dt < 0.4) {
    const k = outCubic(dt / 0.4);
    K.shockRing(ctx, src[0], src[1] - 10, 40 + 900 * k, { width: 40 * (1 - k) + 6, color: '#5A4E5C', alpha: 0.8 * (1 - k), squash: 0.3, halo: 0.2 });
  }
  // the first burst: a dark column punching up out of the crater, lit green from inside
  if (dt < 0.5) {
    const k = outCubic(dt / 0.22), fade = 1 - smooth((dt - 0.25) / 0.25);
    glow(ctx, src[0], src[1] - 80, 260 * k + 10, GREEN, 0.5 * fade);
    ctx.save();
    ctx.globalAlpha *= fade;
    FX.smokescreen(ctx, { t: smokeT + dt * 3, t0: smokeT, cx: src[0], cy: src[1] - 150 * k, w: 380 + 300 * k, h: 260 + 380 * k, seed: 431, density: 0.7, src });
    ctx.restore();
  }
  FX.smokescreen(ctx, { t: tt, t0: smokeT, cx: src[0] + 40, cy: 620, w: 2300, h: 1000, seed: 427, density: 1, src });
  ctx.restore();
  V.front(ctx);
  // the smoke rolling over the camera: a wall of it rising from below until the frame is all smoke
  const cover = smooth(span(t, smokeT + 0.36, T1 - 0.1));
  smokeWall(ctx, t, { seed: 429, rise: cover });
  ash(ctx, t, 430, 0.7 * (1 - cover * 0.6), 36, 40);
  drawLines(g, t, P, S, {}, ATTACK40);
}
