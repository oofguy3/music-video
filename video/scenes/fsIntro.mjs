// fsIntro: the fight's intro standoff, shots S01-S09 (bars 0-13). The ruined city at dusk, the heroes
// landing, Bakugo's and Deku's close-ups, the trio on the rooftops, Naoya's and Levi's close-ups, the VS
// splash and the slow-motion chunk of concrete that hits the ground on the next shot's first frame.
// Plan: tools/fight_plan.py (S01-S09); look: treatments/fight-vs.md; brief: treatments/fight-shots-brief.md.
// Pure: every frame is a function of (t, P, S); randomness comes from seeded hashes.

import * as FX from './lib/anime/fx.mjs';
import * as city from './lib/anime/city.mjs';
import * as K from './lib/amkit.mjs';
import { drawFighter, drawFace, pose, lerpPose, joints } from './lib/anime/fighters.mjs';
import {
  SW, SH, FPS, clamp, lerp, seg, smooth, outCubic, inCubic, inOut, outBack, boilOf, reached, local, cue, cues,
  pulse, camera, shake, wash, letterbox, drawLines, VOICE,
} from './lib/anime/shotkit.mjs';
import { letter, slamIn, burst, measure, INK } from './lib/lettering.mjs';

export const meta = { type: 'fight', budgetMs: 300 };
export const defaults = {};

const TAU = Math.PI * 2;
const H = K.hash01;
const CITY = 1;                                     // the intro's street (one city seed for every shot)
const frameOf = (time) => Math.floor(time * FPS + 0.5);
/** A cue's time, or a fallback when the plan has none. */
const at = (P, name, k, fallback) => { const v = cue(P, name, k); return v === undefined ? fallback : v; };
/** The intro's wind in gusts: [wx, wy] with |wx| ~ amp, blowing toward `dir` (-1 = screen-left). */
function windAt(t, amp = 0.6, dir = -1, seed = 1) {
  const g = 0.78 + 0.22 * Math.sin(t * 1.7 + seed) + 0.12 * Math.sin(t * 4.1 + seed * 2.3);
  return [dir * amp * g, -0.08 - 0.07 * Math.sin(t * 2.3 + seed)];
}
/** Soft additive light (a radial glow) at (x, y). */
function glow(ctx, x, y, r, color, a) {
  if (a <= 0.003 || r <= 1) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, FX.rgba(color, a));
  gr.addColorStop(0.35, FX.rgba(color, a * 0.4));
  gr.addColorStop(1, FX.rgba(color, 0));
  ctx.fillStyle = gr;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.restore();
}
/** Wind-blown grit skimming the street (screen space, inside the band y0..y1). */
function grit(ctx, t, { y0 = 760, y1 = 1080, n = 26, seed = 3, speed = 520, alpha = 0.16, color = '#E7B9A8' } = {}) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const sp = speed * (0.6 + 0.8 * H(seed, i, 1));
    const len = 60 + 160 * H(seed, i, 2);
    const span = SW + len + 200;
    const x = SW + 100 - ((t * sp + H(seed, i, 3) * span) % span);
    const y = y0 + (y1 - y0) * H(seed, i, 4) + 6 * Math.sin(t * 3 + i);
    ctx.globalAlpha = alpha * (0.4 + 0.6 * H(seed, i, 5));
    ctx.lineWidth = 1.5 + 2.5 * H(seed, i, 6);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y - len * 0.04); ctx.stroke();
  }
  ctx.restore();
}

// =============================================================================================== S01
// Establishing wide: the city at dusk, a slow push-in tilting down from the skyline to the empty boulevard.
function s01(g, t, F, P, S) {
  const { ctx } = g;
  const L = local(t, S);
  const k = inOut(L.k);
  const cam = { x: lerp(-70, 10, k), y: lerp(-440, 70, k), zoom: lerp(1.0, 1.3, k), rot: lerp(-0.022, 0.004, k) };
  const V = city.view(ctx, 'wide_boulevard', { cam, t, seed: CITY });
  V.front(ctx);
  grit(ctx, t, { y0: lerp(1000, 820, k), y1: 1080, alpha: 0.1 + 0.1 * k, seed: 5 });
  FX.embers(ctx, { t, seed: 21, n: 80, wind: 70, rise: 45, ash: 0.6, alpha: 0.9 });
  drawLines(g, t, P, S, {});
}

// =============================================================================================== S02
// The heroes land. Deku drops in (a shadow and a green glint, a 2-frame smear, the crack on `land`), green
// sparks on `crackle`; Bakugo rockets down out of his own blast (`explode_m`) and lands in a skid (`land` #2).
const CAM02 = { x: -40, y: 120, zoom: 2.1 };
const DK02 = city.toWorld(CAM02, 880, 935, 1);      // Deku's landing point (fighter plane)
const BK02 = city.toWorld(CAM02, 470, 880, 1);      // Bakugo's touchdown point
const BLAST02 = city.toWorld(CAM02, 340, 700, 1);   // where Bakugo's feet are when he blasts
const SKID = 70;                                    // skid length (fighter-plane px)

const P_DROP = pose('air', { air: 0, lift: 0, sR: 2.7, eR: 0.5, sL: 2.4, eL: 0.6, handR: 'fist', handL: 'open', hR: 0.9, kR: 1.7, hL: 0.4, kL: 1.3, windY: -1.4, expr: 'determined' });
const P_BAKU_DIVE = pose('air', { air: 0, lift: 0, turn: 0.55, lean: 0.25, head: 0.1, sR: 3.95, eR: 0.2, wR: 1.2, handR: 'palm', sL: 3.75, eL: 0.3, wL: 1.2, handL: 'palm',
  hR: 1.1, kR: 1.6, hL: 0.5, kL: 1.2, expr: 'grin' });

function bakuPath(t, tBoom, tTouch) {
  const tIn = tBoom - 0.2;
  const A = [BLAST02[0] - 110, BLAST02[1] - 380];
  if (t < tBoom) {
    const u = clamp((t - tIn) / (tBoom - tIn));
    return { x: lerp(A[0], BLAST02[0], u), y: lerp(A[1], BLAST02[1], u * (0.6 + 0.4 * u)), u: 0, air: true };
  }
  if (t < tTouch) {
    const u = clamp((t - tBoom) / (tTouch - tBoom));
    const e = u * u * (2 - u) * 0.5 + u * 0.5;      // shot out fast, still fast on touchdown
    return { x: lerp(BLAST02[0], BK02[0], e), y: lerp(BLAST02[1], BK02[1], e), u, air: true };
  }
  const s = outCubic(clamp((t - tTouch) / 0.42));
  return { x: BK02[0] + SKID * s, y: BK02[1], u: 1, air: false, skid: s };
}

function s02(g, t, F, P, S) {
  const { ctx } = g;
  const L = local(t, S);
  const tLand = at(P, 'land', 0, S.t0 + 0.8);
  const tCrk = at(P, 'crackle', 0, tLand + 1 / 15);
  const tBoom = at(P, 'explode_m', 0, S.t0 + 1.833);
  const tTouch = at(P, 'land', 1, S.t0 + 2.0);
  const tRiseD = S.t1 - 0.82, tRiseB = S.t1 - 0.68;
  const bo = boilOf(t);
  const landed = reached(t, tLand), touched = reached(t, tTouch), boomed = reached(t, tBoom);

  // camera: a slow push, a dip on Deku's landing, then a drift left to take in Bakugo
  const dip = landed ? Math.exp(-(t - tLand) / 0.18) : 0;
  const cam = {
    x: CAM02.x - 30 * smooth(seg(t, tBoom - 0.1, tTouch + 0.7)),
    y: CAM02.y - 16 * (1 - smooth(seg(t, S.t0, tLand))) + 6 * dip,
    zoom: CAM02.zoom + 0.05 * smooth(L.k) + 0.16 * smooth(seg(t, tTouch + 0.2, S.t1)),   // pushing in as they rise
  };
  const V = city.view(ctx, 'wide_boulevard', { cam, t, seed: CITY });
  const sD = V.scaleAt(DK02[1]), sB = V.scaleAt(BK02[1]);
  const windD = windAt(t, 0.55, -1, 1);

  ctx.save();
  V.apply(ctx);

  // --- on the ground: Deku's growing shadow, the crack, Bakugo's skid marks
  if (!landed && t > tLand - 0.45) {
    const u = clamp((t - (tLand - 0.45)) / 0.45);
    ctx.fillStyle = `rgba(10,6,20,${(0.12 + 0.45 * u * u).toFixed(3)})`;
    ctx.beginPath(); ctx.ellipse(DK02[0] + 6, DK02[1] - 2, 26 + 74 * u, (26 + 74 * u) * 0.22, 0, 0, TAU); ctx.fill();
  }
  if (landed) {
    const dt = t - tLand;
    ctx.fillStyle = 'rgba(12,8,22,0.55)';
    ctx.beginPath(); ctx.ellipse(DK02[0] + 8, DK02[1] - 1, 80 * outCubic(dt / 0.1), 19 * outCubic(dt / 0.1), 0, 0, TAU); ctx.fill();
    K.groundCracks(ctx, DK02[0] + 8, DK02[1], 210, { seed: 5, n: 9, grow: outCubic(dt / 0.14), squash: 0.24, color: '#0E0918', lip: 'rgba(255,186,140,0.55)', width: 4.5 });
  }
  if (touched) {
    const p = bakuPath(t, tBoom, tTouch);
    ctx.strokeStyle = 'rgba(14,8,20,0.5)'; ctx.lineCap = 'round';
    for (const [o, w] of [[-14, 7], [10, 5]]) {
      ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(BK02[0] - 6, BK02[1] + o * 0.2 - 2); ctx.lineTo(p.x - 10, BK02[1] + o * 0.2 - 2); ctx.stroke();
    }
  }

  // --- Bakugo's blast, behind him: the rocket trail, then the medium explosion that shoots him down
  if (t > tBoom - 0.2 && t < tBoom + 1.6) {
    for (let i = 0; i < 4; i++) {                   // the pops that carried him in (a smoky trail)
      const ti = tBoom - 0.2 + i * 0.05;
      if (t < ti) continue;
      const q = bakuPath(ti, tBoom, tTouch);
      FX.explosion(ctx, q.x - 50, q.y - 160, 24, { t, t0: ti, seed: 60 + i, size: 'pop', alpha: 0.85, ring: false, embers: false });
    }
  }
  if (boomed) {
    const jb = joints('bakugo', P_BAKU_DIVE, { x: BLAST02[0], y: BLAST02[1], scale: sB, facing: 1 });
    const bx = (jb.wristR[0] + jb.wristL[0]) / 2 - 20, by = (jb.wristR[1] + jb.wristL[1]) / 2 - 12;
    FX.explosion(ctx, bx, by, 86, { t, t0: tBoom, seed: 7, size: 'blast', rise: 0.8, debris: 6 });
  }

  // --- Bakugo
  if (t > tBoom - 0.2) {
    const p = bakuPath(t, tBoom, tTouch);
    let ps, expression = 'grin';
    if (p.air) {
      const k2 = boomed ? smooth(clamp((p.u - 0.35) / 0.65)) : 0;
      ps = lerpPose(P_BAKU_DIVE, pose('land'), k2);
      if (boomed && !touched) {                    // smear: the two previous frames as ghosts
        for (const kf of [2, 1]) {
          const q = bakuPath(t - kf / FPS, tBoom, tTouch);
          if (q.air && t - kf / FPS >= tBoom) drawFighter(ctx, 'bakugo', ps, { x: q.x, y: q.y, scale: sB, t, boil: bo, alpha: 0.22 / kf, wind: [-0.3, -1.2] });
        }
      }
    } else {
      const ur = smooth(seg(t, tRiseB, tRiseB + 0.5));
      ps = ur > 0 ? lerpPose(pose('land'), pose('stance'), ur) : pose('land');
    }
    const a = drawFighter(ctx, 'bakugo', ps, { x: p.x, y: p.y, scale: sB, t, boil: bo, expression,
      wind: p.air ? [-0.3, -1.3] : windAt(t, 0.45, -1, 2) });
    if (touched && p.skid < 0.98) {
      const s = p.skid;
      K.dustCloud(ctx, p.x - 30, p.y - 6, 36 + 28 * s, { seed: 12, t, grow: 0.4 + s, alpha: 0.85 * (1 - s), fill: '#9A7E93', shade: '#685070', puffs: 7 });
      if (a && a.tipL) FX.metalSparks(ctx, a.tipL[0], a.tipL[1], { t, t0: tTouch, dir: Math.PI + 0.35, n: 14, seed: 4, spread: 0.9, speed: 700, life: 0.4, size: 0.7 });
    }
    if (a && !p.air) {                               // crackling palms once he is up
      const sk = smooth(seg(t, tRiseB + 0.2, tRiseB + 0.5));
      if (sk > 0) for (const h of [a.handR, a.handL]) K.sparkles(ctx, { seed: 31 + (h === a.handL ? 1 : 0), t, cx: h[0], cy: h[1] - 10, spread: 34, n: 4, size: 12, color: '#FFF1B0', glow: '#FF9A1F', alpha: sk, rate: 2.2 });
    }
  }

  // --- Deku
  let dekuA = null;
  if (t > tLand - 0.34) {
    if (!landed) {
      const u = clamp((t - (tLand - 0.34)) / 0.34);
      const y = DK02[1] - 820 * (1 - u * u);
      for (const kf of [2, 1]) {                    // smear
        const uk = clamp(u - kf / FPS / 0.34);
        if (uk > 0) drawFighter(ctx, 'deku', P_DROP, { x: DK02[0], y: DK02[1] - 820 * (1 - uk * uk), scale: sD, t, boil: bo, hood: 'up', wind: [0.1, -1.7], alpha: 0.25 / kf });
      }
      dekuA = drawFighter(ctx, 'deku', P_DROP, { x: DK02[0], y, scale: sD, t, boil: bo, hood: 'up', wind: [0.08, -1.8] });
    } else {
      const dt = t - tLand;
      const ur = smooth(seg(t, tRiseD, tRiseD + 0.55));
      const ps = ur > 0 ? lerpPose(pose('land'), pose('stance'), ur) : pose('land');
      const gust = Math.exp(-dt / 0.5);
      const w = [windD[0] - 0.9 * gust, windD[1] - 0.9 * gust];
      dekuA = drawFighter(ctx, 'deku', ps, { x: DK02[0], y: DK02[1], scale: sD, t, boil: bo, hood: 'up', wind: w, expression: 'determined', dirt: 0.2 });
    }
  }
  if (dekuA && reached(t, tCrk)) {                  // powered: Full Cowl crackling over him
    const lv = lerp(0.45, 0.95, Math.exp(-(t - tCrk) / 0.35));
    FX.cowlLightning(ctx, dekuA.bbox ? { x: dekuA.bbox[0], y: dekuA.bbox[1], w: dekuA.bbox[2] - dekuA.bbox[0], h: dekuA.bbox[3] - dekuA.bbox[1] } : [dekuA.chest], { t, seed: 3, level: lv });
  }

  // --- in front: the landing's dust, shock ring and debris
  if (landed) {
    const dt = t - tLand;
    if (dt < 0.42) K.shockRing(ctx, DK02[0], DK02[1] - 4, lerp(30, 300, outCubic(dt / 0.42)), { width: lerp(18, 4, dt / 0.42), squash: 0.24, alpha: 1 - dt / 0.42, halo: 0.3 });
    const fade = 1 - smooth(seg(dt, 0.7, 2.2));
    K.dustCloud(ctx, DK02[0] - 95, DK02[1] - 8, 50, { seed: 7, t, grow: outCubic(dt / 0.55), alpha: 0.85 * fade, fill: '#A08598', shade: '#6C5172', puffs: 8 });
    K.dustCloud(ctx, DK02[0] + 110, DK02[1] - 6, 42, { seed: 8, t, grow: outCubic(dt / 0.6), alpha: 0.8 * fade, fill: '#A08598', shade: '#6C5172', puffs: 7 });
    K.debris(ctx, { seed: 9, t, t0: tLand, x: DK02[0] + 8, y: DK02[1] - 4, n: 14, speed: 640, spread: 2.5, size: 7, gravity: 1900,
      colors: ['#6A5C80', '#3B3150'], ground: DK02[1] + 8 });
  }
  ctx.restore();
  V.front(ctx);

  // --- screen space: the glint before the drop, speed lines, flashes
  if (!landed && t > tLand - 0.62) {
    const [gx] = V.toScreen(DK02[0], 0);
    const u = clamp((t - (tLand - 0.62)) / 0.3);
    K.twinkle(ctx, gx + 6, 46 + 60 * u, 10 + 26 * u, { rot: t * 5, color: '#E9FFF1', glow: '#5CFF8A', alpha: smooth(u) * (1 - smooth(seg(t, tLand - 0.2, tLand - 0.1))) });
  }
  if (!landed && t > tLand - 0.12) {
    const [sx] = V.toScreen(DK02[0], 0);
    ctx.save(); ctx.translate(sx - 260, 0);
    K.speedStreaks(ctx, { angle: Math.PI / 2, n: 14, color: '#E9FFF1', alpha: 0.5, seed: 4, t, speed: 5200, w: 520, h: SH, thick: 5, len: [260, 900] });
    ctx.restore();
  }
  if (boomed && t < tBoom + 0.45) {
    const [ex, ey] = V.toScreen(BLAST02[0] - 50, BLAST02[1] - 170);
    glow(ctx, ex, ey, 900, '#FF8A2A', 0.42 * Math.exp(-(t - tBoom) / 0.16));
  }
  FX.impactFlash(ctx, { t, t0: tLand, dur: 0.15, alpha: 0.7 });
  if (reached(t, tCrk)) {
    const [dx, dy] = V.toScreen(DK02[0], DK02[1] - 120);
    glow(ctx, dx, dy, 380, '#5CFF8A', 0.35 * Math.exp(-(t - tCrk) / 0.25) + 0.06);
  }
  FX.embers(ctx, { t, seed: 22, n: 46, wind: 80, rise: 40, ash: 0.55, alpha: 0.8 });
  drawLines(g, t, P, S, {});
}

// =============================================================================================== S03
// Bakugo close-up, low angle: smirking, palms up, each palm popping on its `spark` cue.
const P03 = pose('stance', { turn: 0.25, twist: 0, lean: -0.08, bend: -0.05, head: -0.12, headTurn: 0.3, lookX: 0.35,
  sR: -0.2, eR: 2.4, wR: 0.85, handR: 'palm', sL: 0.3, eL: 2.3, wL: 0.9, handL: 'palm' });

function s03(g, t, F, P, S) {
  const { ctx } = g;
  const L = local(t, S);
  const bo = boilOf(t);
  const sp = cues(P, 'spark');
  const t1 = sp[0] ?? S.t0, t2 = sp[1] ?? S.t0 + 0.6;
  const cam = { x: lerp(10, 60, L.k), y: lerp(-690, -735, smooth(L.k)), zoom: lerp(1.48, 1.58, smooth(L.k)), rot: 0.11 };
  city.view(ctx, 'wide_boulevard', { cam, t, seed: CITY });
  // the palms recoil a little on each pop
  const kR = pulse(t, [t2], 0.12), kL = pulse(t, [t1], 0.12);
  const p = pose('stance', { ...P03, wR: 0.85 + 0.35 * kR, eR: 2.4 - 0.15 * kR, wL: 0.9 + 0.35 * kL, eL: 2.3 - 0.15 * kL });
  const lineT = (P.lines && P.lines[0] && P.lines[0][0]) ?? S.t0 + 0.4;
  const expression = reached(t, lineT + 0.75) ? 'grin' : 'smirk';
  const x = lerp(805, 780, smooth(L.k)), y = 1470 - 24 * smooth(L.k);
  const a = drawFighter(ctx, 'bakugo', p, { x, y, anchor: 'pelvis', scale: 2.9, t, boil: bo, expression, wind: windAt(t, 0.5, -1, 3) });
  // under-glow from the palms, the crackle, then the pops on the cues
  const live = 0.5 + 0.5 * Math.sin(t * 23);
  glow(ctx, a.handL[0], a.handL[1] - 60, 330, '#FF9A1F', 0.1 + 0.06 * live + 0.4 * kL);
  glow(ctx, a.handR[0], a.handR[1] - 60, 330, '#FF9A1F', 0.1 + 0.06 * live + 0.4 * kR);
  for (const [h, sd] of [[a.handL, 41], [a.handR, 42]]) K.sparkles(ctx, { seed: sd, t, cx: h[0], cy: h[1] - 80, spread: 70, n: 6, size: 18, color: '#FFF1B0', glow: '#FF9A1F', rate: 2.4 });
  FX.explosion(ctx, a.handL[0] + 10, a.handL[1] - 95, 96, { t, t0: t1, seed: 11, size: 'pop' });
  FX.explosion(ctx, a.handR[0] - 20, a.handR[1] - 90, 90, { t, t0: t2, seed: 12, size: 'pop', smoke: false, alpha: 1 - smooth(seg(t, t2 + 0.12, t2 + 0.3)) });
  FX.embers(ctx, { t, seed: 23, n: 40, wind: 60, rise: 60, ash: 0.4, alpha: 0.8 });
  const mouth = [a.mouth[0] + 0.75 * a.headR, a.mouth[1] + 30];   // the tail stops just off his cheek at mouth level
  drawLines(g, t, P, S, { bakugo: mouth }, { sayAt: { bakugo: [1390, 230] } });
}

// =============================================================================================== S04
// Extreme close-up of Deku's eyes under the hood: tired and shadowed, then the green flare on `crackle`.
function s04(g, t, F, P, S) {
  const { ctx } = g;
  const L = local(t, S);
  const tc = at(P, 'crackle', 0, S.t0 + 0.2);
  const on = reached(t, tc);
  const dt = t - tc;
  const bo = boilOf(t);
  ctx.fillStyle = '#060509';
  ctx.fillRect(0, 0, SW, SH);
  const r = 880;
  const zoom = 1 + 0.045 * smooth(L.k) + (on ? 0.04 * outCubic(dt / 0.22) : 0);
  const [jx, jy] = on ? shake(t, 7 * Math.exp(-dt / 0.2), 9) : [0, 0];
  // the flare: full on the crackle, then settling to a steady glow (a full-strength streak held for 1.4 s reads as a glitch)
  const glowE = on ? clamp(0.4 + dt / 0.1) * (0.52 + 0.45 * Math.exp(-dt / 0.35) + 0.05 * Math.sin(t * 31)) : 0;
  ctx.save();
  camera(ctx, { cx: 960, cy: 545, zoom, dx: jx, dy: jy });
  const f = drawFace(ctx, 'deku', 960, 545 - 0.28 * r, r, { expression: on ? 'determined' : 'neutral', hood: 'up', t, boil: bo,
    glowEyes: glowE, look: [0.04, 0.06], wind: windAt(t, 0.3, -1, 4), dirt: 0.35 });
  const hood = ctx.createLinearGradient(0, f.eyes[1] - 420, 0, f.eyes[1] + 140);   // the hood's shadow
  hood.addColorStop(0, 'rgba(4,3,9,0.82)'); hood.addColorStop(0.62, 'rgba(4,3,9,0.5)'); hood.addColorStop(1, 'rgba(4,3,9,0)');
  ctx.fillStyle = hood;
  ctx.fillRect(-200, f.eyes[1] - 600, SW + 400, 740);
  if (on) {
    for (const e of [f.eyeL, f.eyeR]) glow(ctx, e[0], e[1], 380, '#5CFF8A', 0.42 * Math.exp(-dt / 0.3) + 0.16);
    const [ex, ey] = f.eyes;
    FX.cowlLightning(ctx, [[ex - 760, ey - 170], [ex - 720, ey + 210], [ex + 760, ey - 170], [ex + 720, ey + 210], [ex - 120, ey + 300], [ex + 150, ey - 330]],
      { t, seed: 4, level: lerp(0.45, 0.8, Math.exp(-dt / 0.4)), width: 1.1 });
    if (dt < 0.4) {                                  // two big arcs across the face on the crackle
      const b = boilOf(t, 15);
      K.lightning(ctx, f.eyeR[0] - 330, f.eyeR[1] - 240, f.eyeL[0] + 320, f.eyeL[1] + 230, { seed: 5 + b, boil: b, width: 9, color: '#E9FFF1', glow: '#5CFF8A', branches: 3, alpha: 1 - dt / 0.4 });
    }
  } else if (t > tc - 0.12) {                        // a first tiny spark at the temple
    K.twinkle(ctx, f.eyeR[0] - 260, f.eyeR[1] - 120, 34, { rot: 0.4, color: '#E9FFF1', glow: '#5CFF8A', alpha: 0.8 });
  }
  ctx.restore();
  if (on) FX.impactFlash(ctx, { t, t0: tc, color: '#B8FFD0', dur: 0.2, alpha: 0.6 });
  letterbox(ctx, 1);
  drawLines(g, t, P, S, {});
}

// =============================================================================================== S05
// Reverse wide: the trio on the rooftops against the sunset, a slow pan from Levi to Naoya; Levi shifts on `gas`.
const P_LEVI_SHIFT = { lean: 0.6, head: -0.12, lookX: 0.55, sR: 1.15, eR: 0.75, gaR: 0.45, gaL: -0.35 };
const P_MIKASA_READY = pose('idle', { handR: 'grip', handL: 'grip', gaR: 1.3, gaL: 1.3 });

function s05(g, t, F, P, S) {
  const { ctx } = g;
  const L = local(t, S);
  const k = inOut(L.k);
  const bo = boilOf(t);
  const tg = at(P, 'gas', 0, S.t0 + 0.4);
  const cam = { x: lerp(0, 262, k), y: lerp(-34, -46, k), zoom: lerp(1.38, 1.46, k) };
  const V = city.view(ctx, 'rooftops', { cam, t, seed: CITY });
  const s = V.scale;
  const main = (V.ledges || []).find((l) => l.name === 'main') || { y: V.ground };
  const tank = V.tank || { x: 1560, top: 399 };
  const tq = Math.floor(t * 24) / 24;               // Naoya moves on 24-fps steps
  const w = windAt(t, 0.75, 1, 5);
  ctx.save();
  V.apply(ctx);
  drawFighter(ctx, 'naoya', 'sit', { x: tank.x - 8, y: tank.top, anchor: 'pelvis', scale: s, facing: -1, t: tq, boil: Math.floor(tq * 12), wind: windAt(tq, 0.5, 1, 6), expression: 'smirk' });
  // Mikasa's blades lowered along her legs (her idle angle points them at Levi's across the gap)
  drawFighter(ctx, 'mikasa', P_MIKASA_READY, { x: 1345, y: main.y, scale: s, facing: -1, t, boil: bo, wind: [w[0] * 1.25, w[1]], expression: 'determined' });
  const sh = smooth(seg(t, tg - 0.06, tg + 0.3));
  const hop = Math.sin(clamp((t - tg) / 0.3) * Math.PI) * 10;
  const pl = sh > 0 ? lerpPose(pose('perch'), pose('perch', P_LEVI_SHIFT), sh) : pose('perch');
  const a = drawFighter(ctx, 'levi', pl, { x: 1120 - 16 * sh, y: main.y - hop, scale: s, facing: -1, t, boil: bo, wind: w, expression: 'neutral' });
  if (a && a.nozzle) FX.gasPuff(ctx, a.nozzle[0], a.nozzle[1], { t, t0: tg, dir: 0.35, seed: 3, size: 0.75 });
  ctx.restore();
  V.front(ctx);
  FX.embers(ctx, { t, seed: 24, n: 50, wind: 60, rise: 50, ash: 0.45, alpha: 0.8 });
  drawLines(g, t, P, S, {});
}

// =============================================================================================== S06
// Naoya close-up: half-lidded and smug against the sunset sky; he moves on 24-fps steps.
function s06(g, t, F, P, S) {
  const { ctx } = g;
  const L = local(t, S);
  const tq = Math.floor(t * 24) / 24;
  const bo = Math.floor(tq * 12);
  city.view(ctx, 'rooftops', { cam: { x: lerp(560, 610, L.k), y: -420, zoom: 1.65 }, t, seed: CITY });
  const r = lerp(300, 318, smooth(L.k));
  const f = drawFace(ctx, 'naoya', lerp(1255, 1235, smooth(L.k)), 560, r, { expression: 'smirk', turn: -0.36, look: [-0.55, 0.12], tilt: -0.05,
    t: tq, boil: bo, wind: windAt(tq, 0.55, 1, 7) });
  FX.embers(ctx, { t, seed: 25, n: 36, wind: 60, rise: 50, ash: 0.4, alpha: 0.75 });
  drawLines(g, t, P, S, { naoya: [f.center[0] - 0.92 * r, f.mouth[1] + 30] }, { sayAt: { naoya: [560, 330] } });
}

// =============================================================================================== S07
// Levi close-up: a flat stare, the wind tugging his cravat; the flat look sours on his line.
function s07(g, t, F, P, S) {
  const { ctx } = g;
  const L = local(t, S);
  const bo = boilOf(t);
  city.view(ctx, 'rooftops', { cam: { x: lerp(130, 100, L.k), y: -360, zoom: 1.8 }, t, seed: CITY });
  const lineT = (P.lines && P.lines[0] && P.lines[0][0]) ?? S.t0 + 0.4;
  const r = lerp(296, 312, smooth(L.k));
  const w = windAt(t, 1.0, 1, 8);
  const f = drawFace(ctx, 'levi', 1170, 520, r, { expression: reached(t, lineT) ? 'annoyed' : 'neutral', turn: -0.26, look: [-0.6, 0.04],
    t, boil: bo, wind: [w[0] * (1 + 0.3 * Math.sin(t * 7.3)), w[1]] });
  FX.embers(ctx, { t, seed: 26, n: 36, wind: 70, rise: 50, ash: 0.45, alpha: 0.75 });
  drawLines(g, t, P, S, { levi: [f.center[0] - 0.95 * r, f.mouth[1] + 30] }, { sayAt: { levi: [700, 470] } });
}

// =============================================================================================== S08
// VS SPLASH: the frame splits diagonally; heroes left on lightning and explosions, the trio right on steel and
// film frames; busts with name plates; a big VS slams in on `impact` (2 black-and-white impact frames); the
// `riser` builds it to the cut.
const SPL = [1175, 745];                            // the split: x at the top and at the bottom of the frame
const SLANT = (SPL[1] - SPL[0]) / SH;
const splitX = (y) => SPL[0] + SLANT * y;
// Drawn in this order, back to front: each bust's shoulders run down the frame, so the upper faces go first and the
// lower ones cover their shoulders. The VS burst owns the middle (about x 745-1175, y 380-715).
const VS_CAST = [
  { who: 'bakugo', side: -1, x: 625, y: 245, r: 240, turn: 0.32, expression: 'grin', name: 'BAKUGO', plate: [600, 570], dt: 0.2 },
  { who: 'deku', side: -1, x: 375, y: 690, r: 262, turn: 0.28, expression: 'determined', name: 'DEKU', plate: [420, 1030], dt: 0.1, hood: 'down' },
  { who: 'mikasa', side: 1, x: 1470, y: 192, r: 232, turn: -0.3, expression: 'determined', name: 'MIKASA', plate: [1405, 505], dt: 0.4 },
  { who: 'naoya', side: 1, x: 1765, y: 640, r: 235, turn: -0.32, expression: 'smirk', name: 'NAOYA', plate: [1725, 955], dt: 0.5 },
  { who: 'levi', side: 1, x: 1232, y: 738, r: 258, turn: -0.3, expression: 'neutral', name: 'LEVI', plate: [1215, 1040], dt: 0.3 },
];

function panelPath(ctx, side) {
  const e = side < 0 ? -80 : SW + 80;
  ctx.beginPath();
  ctx.moveTo(e, -80); ctx.lineTo(splitX(-80), -80); ctx.lineTo(splitX(SH + 80), SH + 80); ctx.lineTo(e, SH + 80);
  ctx.closePath();
}

function vsFace(ctx, c, t, rise, drift, bo, extra = {}) {
  const k = drift;
  const wind = c.side < 0 ? windAt(t, 0.6, -1, 9) : windAt(t, 0.6, 1, 10);
  return drawFace(ctx, c.who, c.x - c.side * 18 * k, c.y, c.r * (1 + 0.035 * k), {
    expression: c.expression, turn: c.turn, look: [-c.side * 0.45, 0.02], t, boil: bo, wind, hood: c.hood,
    light: [-c.side, -0.35], glowEyes: c.who === 'deku' ? 0.35 + 0.65 * rise : c.who === 'bakugo' ? 0.25 + 0.6 * rise : 0, ...extra });
}

function heroPanel(ctx, t, tI, rise, bo) {
  const gr = ctx.createLinearGradient(0, 0, 1150, 300);
  gr.addColorStop(0, '#04100A'); gr.addColorStop(0.65, '#0D2B19'); gr.addColorStop(1, '#1C5A31');
  ctx.fillStyle = gr; ctx.fillRect(-80, -80, 1400, 1240);
  FX.speedBackground(ctx, { t, angle: 0, colors: ['#03100A', '#0C3620', '#2E7A43'], seed: 2, speed: 1300 + 2600 * rise, alpha: 0.85, w: 1260 });
  glow(ctx, 170, 170, 700, '#FF6A00', 0.22 + 0.12 * rise);
  for (const [i, ex, ey, er, per, off] of [[0, 1085, 80, 120, 1.1, 0], [1, 110, 120, 140, 1.3, 0.45], [2, 935, 320, 90, 0.9, 0.7]]) {   // in the gaps the busts leave
    const n = Math.floor((t - tI - off) / per);
    for (const m of n > 0 ? [n - 1, n] : [n]) {      // the last one's smoke outlives the period: let it finish, no pop
      FX.explosion(ctx, ex, ey, er, { t, t0: tI + off + m * per, seed: 30 + i * 7 + m * 3, size: 'blast', debris: false, ring: false, alpha: 0.9 });
    }
  }
  FX.cowlLightning(ctx, { x: 30, y: 40, w: 980, h: 1000 }, { t, seed: 12, level: 0.5 + 0.5 * rise, alpha: 0.85, width: 1.4 });
}

function trioPanel(ctx, t, tI, rise, bo) {
  const gr = ctx.createLinearGradient(1920, 0, 760, 300);
  gr.addColorStop(0, '#060C14'); gr.addColorStop(0.6, '#10263A'); gr.addColorStop(1, '#2C5E7A');
  ctx.fillStyle = gr; ctx.fillRect(600, -80, 1400, 1240);
  FX.speedBackground(ctx, { t, angle: Math.PI, colors: ['#050A12', '#122C44', '#4D93B4'], seed: 3, speed: 1300 + 2600 * rise, alpha: 0.85, x: 640, w: 1280 });
  FX.filmStrip(ctx, { t, seed: 3, y: 180, speed: 1400 + 1800 * rise, frames: 4, h: 140, angle: SLANT * -0.9, alpha: 0.6, dir: -1 });
  FX.filmStrip(ctx, { t, seed: 5, y: 430, speed: 1700 + 1800 * rise, frames: 5, h: 120, angle: SLANT * -0.9, alpha: 0.5, dir: 1 });
  for (let i = 0; i < 3; i++) {                      // steel: blade trails sweeping through, sparks where they meet
    const per = 0.8 + 0.15 * i, off = 0.15 + 0.3 * i;
    const n = Math.floor((t - tI - off) / per);
    const t0 = tI + off + n * per;
    const cy = 50 + 400 * H(70 + i, n, 2), cx = splitX(cy) + 40 + 120 * H(70 + i, n, 1), r = 150 + 120 * H(70 + i, n, 3);   // by the seam, where it shows
    const a0 = TAU * H(70 + i, n, 4);
    FX.slashArc(ctx, cx, cy, r, a0, a0 + 2.2 * (H(70 + i, n, 5) < 0.5 ? 1 : -1), { t, t0, width: 30, life: 0.36, alpha: 0.85 });
    FX.metalSparks(ctx, cx + Math.cos(a0 + 1.1) * r, cy + Math.sin(a0 + 1.1) * r, { t, t0: t0 + 0.04, n: 12, seed: 80 + i + n, speed: 900, size: 0.8 });
  }
}

function splitBand(ctx, t, rise, bo, bw = false, bwInk = INK) {
  const x0 = splitX(-80), x1 = splitX(SH + 80);
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.beginPath(); ctx.moveTo(x0, -80); ctx.lineTo(x1, SH + 80);
  ctx.strokeStyle = bw ? bwInk : INK; ctx.lineWidth = 40 + 12 * rise; ctx.stroke();
  ctx.strokeStyle = bw ? bwInk : '#FFFFFF'; ctx.lineWidth = 20 + 10 * rise; ctx.stroke();
  ctx.restore();
  if (bw) return;
  const b = boilOf(t, 15);
  for (let i = 0; i < 3; i++) {                     // energy crackling along the seam, stronger as the riser climbs
    const ya = 1080 * H(90 + i, b, 1), yb = ya + 160 + 260 * H(90 + i, b, 2);
    K.lightning(ctx, splitX(ya), ya, splitX(yb), yb, { seed: 90 + i * 13 + b, boil: b, width: 4 + 4 * rise, color: '#FFFFFF',
      glow: i % 2 ? '#BDEFFF' : '#5CFF8A', branches: 2, alpha: 0.3 + 0.7 * rise });
  }
}

function namePlate(g, t, c, t0) {
  const { ctx } = g;
  const u = clamp((t - t0) / 0.2);
  if (u <= 0) return;
  const v = VOICE[c.who];
  const size = c.name.length > 5 ? 64 : 72;
  const m = measure(g, c.name, { size, tracking: 0.08 });
  const w = m.w + 84, h = size * 1.12;
  const dx = c.side * 260 * (1 - outBack(u, 1.3));
  const a = clamp(u * 3);
  const [x, y] = [c.plate[0] + dx, c.plate[1]];
  ctx.save();
  ctx.globalAlpha *= a;
  ctx.translate(x, y);
  ctx.transform(1, 0, SLANT, 1, 0, 0);
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(-w / 2 + 12, -h / 2 + 12, w, h);
  ctx.fillStyle = INK; ctx.fillRect(-w / 2 - 7, -h / 2 - 7, w + 14, h + 14);
  ctx.fillStyle = v.burst; ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.fillStyle = v.outer; ctx.fillRect(-w / 2 + 6, -h / 2 + 6, w - 12, h - 12);
  const tx = c.side < 0 ? -w / 2 - 46 : w / 2 + 18;
  ctx.fillStyle = INK; ctx.fillRect(tx - 7, -h / 2 - 7, 42, h + 14);
  ctx.fillStyle = v.burst; ctx.fillRect(tx, -h / 2, 28, h);
  ctx.restore();
  letter(g, c.name, x, y + 2, { size, fill: v.fill, extrude: 0.06, extrudeColor: '#000000', tracking: 0.08, skew: SLANT * 0.6, alpha: a, shine: 0.3 });
}

function vsMark(g, t, tI, rise, beatTimes, bw = false) {
  const { ctx } = g;
  const s = slamIn(t, tI - 0.09, { from: 3.4, shake: 22, seed: 7, settle: 0.18 });
  if (s.alpha <= 0.01) return;
  const bo = boilOf(t);
  const pu = 1 + (0.035 + 0.06 * rise) * pulse(t, beatTimes, 0.1) + 0.06 * inCubic(rise);
  const sc = s.scale * pu;
  const x = 958 + s.dx, y = 548 + s.dy;
  burst(ctx, x, y, 215 * sc, { spikes: 18, seed: (bo % 3) + 3, fill: bw ? INK : '#FFC928', lineW: 10, alpha: s.alpha, squash: 0.78, rot: -0.12 });
  if (!bw) burst(ctx, x, y, 150 * sc, { spikes: 14, seed: (bo % 3) + 7, fill: '#FF5A1F', stroke: null, lineW: 0, alpha: s.alpha * 0.9, squash: 0.8, rot: 0.1 });
  letter(g, 'VS', x, y + 10, { size: 260, fill: bw ? ['#FFFFFF', '#FFFFFF', '#FFFFFF'] : ['#FFFFFF', '#FFE14D', '#FF6A00'], outer: bw ? null : '#FFFFFF',
    extrude: bw ? 0 : 0.1, extrudeColor: '#2A0E06', scale: sc, rotate: -0.1 + s.rot, alpha: s.alpha, jitter: 3, boil: bo, skew: -0.12, shine: bw ? 0 : 0.35 });
}

function s08(g, t, F, P, S) {
  const { ctx } = g;
  const tI = at(P, 'impact', 0, S.t0);
  const tR = at(P, 'riser', 0, S.t0 + 0.8);
  const rise = clamp((t - tR) / Math.max(0.1, S.t1 - tR));
  const dt = t - tI;
  const bo = boilOf(t);
  const beatTimes = P.beats || [];
  const planVS = (P.lines || []).some((l) => l[3] === 'attack' && /\bVS\b/i.test(String(l[2])));
  const fI = frameOf(t) - frameOf(tI);
  const drift = smooth(clamp((t - tI) / (S.t1 - tI)));

  if (fI >= 0 && fI < 2) {                           // two black-and-white impact frames on the slam: ink on paper, then negative
    const paper = fI ? INK : '#FFFFFF', ink = fI ? '#FFFFFF' : INK;
    K.impactFrame(ctx, SW, SH, { cx: 958, cy: 548, seed: 7, boil: fI, n: 50, inner: 300, paper, ink });
    for (const c of VS_CAST) vsFace(ctx, c, t, 0, 0, bo, { silhouette: ink, bust: false });   // heads only: the busts would black out the frame
    splitBand(ctx, t, 0, bo, true, ink);
    if (!planVS) vsMark(g, t, tI, 0, beatTimes, true);
    drawLines(g, t, P, S, {});
    return;
  }

  const zoom = 1 + 0.06 * inCubic(rise) + 0.05 * Math.exp(-Math.max(0, dt) / 0.12);
  ctx.save();
  camera(ctx, { cx: 958, cy: 548, zoom });
  for (const side of [-1, 1]) {
    ctx.save();
    panelPath(ctx, side);
    ctx.clip();
    ctx.translate(side * 50 * Math.exp(-Math.max(0, dt) / 0.1), 0);   // the panels slam together and settle
    if (side < 0) heroPanel(ctx, t, tI, rise, bo); else trioPanel(ctx, t, tI, rise, bo);
    for (const c of VS_CAST) if (c.side === side) vsFace(ctx, c, t, rise, drift, bo);
    if (side < 0) {                                  // Full Cowl crackling over Deku's bust
      const d = VS_CAST.find((c) => c.who === 'deku');
      FX.cowlLightning(ctx, [[d.x - d.r * 1.25, d.y + d.r * 1.25], [d.x - d.r * 1.3, d.y - d.r * 0.2], [d.x + d.r * 1.2, d.y + d.r * 1.3], [d.x + d.r * 1.25, d.y - d.r * 0.3]],
        { t, seed: 14, level: 0.45 + 0.5 * rise });
    }
    ctx.restore();
  }
  splitBand(ctx, t, rise, bo);
  ctx.restore();
  for (const c of VS_CAST) namePlate(g, t, c, tI + c.dt);
  if (!planVS) vsMark(g, t, tI, rise, beatTimes);
  FX.impactFlash(ctx, { t, t0: tI + 2 / FPS, dur: 0.2, alpha: 0.7 });
  if (rise > 0.75) wash(ctx, '#FFFFFF', 0.28 * inCubic((rise - 0.75) / 0.25));
  drawLines(g, t, P, S, {});
}

// =============================================================================================== S09
// Silence. Wide on the boulevard between the two sides: a chunk of concrete breaks off the right-hand facade
// and falls in slow motion; its pebbles land on `debris`, and the chunk meets the asphalt exactly at S.t1
// (the next shot's first frame).
const CAM09 = { x: 60, y: -110, zoom: 1.18 };
const DK09 = city.toWorld(CAM09, 600, 935, 1);
const BK09 = city.toWorld(CAM09, 410, 912, 1);
const CH = { X0: 13.3, Y0: 8.6, X1: 7.0, Z: 17, R: 1.35 };     // the chunk (street metres)
// the chunk's outline: a broken slab, unit radius, with two rebar stubs (index pairs into the outline)
const CHUNK = [[-1.0, -0.35], [-0.55, -0.62], [0.1, -0.5], [0.62, -0.7], [1.02, -0.22], [0.88, 0.32], [0.35, 0.55], [-0.3, 0.42], [-0.85, 0.3]];
const REBAR = [[[0.62, -0.7], [0.95, -1.18]], [[-0.55, -0.62], [-0.72, -1.05]], [[0.88, 0.32], [1.3, 0.52]]];

function chunkAt(V, t, tBreak, tHit) {
  const u = clamp((t - tBreak) / (tHit - tBreak));
  const s = V.scaleAt(V.ground3(0, CH.Z)[1]);
  const R = CH.R * (1000 / 1.8) * s;               // px per metre at that depth
  const rot = 0.25 + 0.95 * u;
  const rotAt = (uu) => 0.25 + 0.95 * uu;
  const low = (th) => Math.max(...CHUNK.map(([x, y]) => (x * Math.sin(th) + y * Math.cos(th)) * R));
  const A = V.project(CH.X0, CH.Y0, CH.Z), G = V.ground3(CH.X1, CH.Z);
  const B = [G[0], G[1] - low(rotAt(1))];           // the centre on contact: its lowest corner on the asphalt
  return { x: lerp(A[0], B[0], 1 - (1 - u) ** 1.25), y: lerp(A[1], B[1], u ** 1.7), rot, R, u, G, A };
}

function drawChunk(ctx, c, alpha = 1) {
  const { x, y, R, rot } = c;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.strokeStyle = '#4A3A2E';
  ctx.lineWidth = Math.max(2, R * 0.06);
  for (const [[ax, ay], [bx, by]] of REBAR) { ctx.beginPath(); ctx.moveTo(ax * R, ay * R); ctx.lineTo(bx * R, by * R); ctx.stroke(); }
  ctx.beginPath();
  CHUNK.forEach(([px, py], i) => (i ? ctx.lineTo(px * R, py * R) : ctx.moveTo(px * R, py * R)));
  ctx.closePath();
  ctx.lineWidth = Math.max(2, R * 0.07); ctx.strokeStyle = INK; ctx.stroke();
  ctx.fillStyle = '#5A4E68'; ctx.fill();
  ctx.save(); ctx.clip();
  ctx.fillStyle = '#B07A6E';                         // the face lit by the low sun (upper-left)
  ctx.beginPath();
  CHUNK.forEach(([px, py], i) => (i ? ctx.lineTo(px * R * 0.78 - R * 0.14, py * R * 0.7 - R * 0.16) : ctx.moveTo(px * R * 0.78 - R * 0.14, py * R * 0.7 - R * 0.16)));
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#2C2440'; ctx.lineWidth = Math.max(1.5, R * 0.035);
  ctx.beginPath(); ctx.moveTo(-0.2 * R, -0.5 * R); ctx.lineTo(0.05 * R, -0.05 * R); ctx.lineTo(-0.1 * R, 0.3 * R); ctx.stroke();
  ctx.restore();
  ctx.restore();
}

function s09(g, t, F, P, S) {
  const { ctx } = g;
  const L = local(t, S);
  const tHit = S.t1;
  const tDeb = at(P, 'debris', 0, S.t1 - 5 / FPS);
  const tBreak = S.t0 + 0.18;
  const ts = S.t0 + (t - S.t0) * 0.35;               // slow motion for everything alive in the frame
  const bo = boilOf(ts);
  const cam = { x: CAM09.x + 8 * L.k, y: CAM09.y + 5 * L.k, zoom: CAM09.zoom + 0.03 * smooth(L.k) };
  const V = city.view(ctx, 'wide_boulevard', { cam, t: ts, seed: CITY });
  const c = chunkAt(V, t, tBreak, tHit);

  ctx.save();
  V.apply(ctx);
  // the break on the facade: a crack ring and a dark scar where the chunk was
  const A = c.A;
  ctx.save();
  ctx.translate(A[0], A[1]);
  ctx.fillStyle = 'rgba(16,10,24,0.75)';
  ctx.beginPath();
  CHUNK.forEach(([px, py], i) => (i ? ctx.lineTo(px * c.R * 0.95, py * c.R * 0.95) : ctx.moveTo(px * c.R * 0.95, py * c.R * 0.95)));
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
  for (let i = 0; i < 6; i++) {
    const a0 = (i / 6) * TAU + 0.4 * H(5, i, 1), r0 = c.R * 1.0, r1 = c.R * (1.5 + 0.6 * H(5, i, 2));
    ctx.beginPath(); ctx.moveTo(Math.cos(a0) * r0, Math.sin(a0) * r0 * 0.8);
    ctx.lineTo(Math.cos(a0 + 0.2) * (r0 + r1) / 2, Math.sin(a0 + 0.2) * (r0 + r1) / 2 * 0.8);
    ctx.lineTo(Math.cos(a0 - 0.05) * r1, Math.sin(a0 - 0.05) * r1 * 0.8); ctx.stroke();
  }
  ctx.restore();
  if (reached(t, tBreak)) K.dustCloud(ctx, A[0] - c.R * 0.6, A[1] + c.R * 0.3, c.R * 0.7, { seed: 19, t: ts, grow: 0.3 + 1.2 * outCubic((t - tBreak) / 1.2), alpha: 0.75 * (1 - smooth(seg(t, tBreak + 0.6, tHit))), fill: '#9E8597', shade: '#6C5172', puffs: 6 });

  // the shadow on the asphalt, darker as the chunk comes down
  const gx = lerp(c.A[0], c.G[0], 1 - (1 - c.u) ** 1.25);
  ctx.fillStyle = `rgba(10,6,20,${(0.08 + 0.5 * c.u ** 2).toFixed(3)})`;
  ctx.beginPath(); ctx.ellipse(gx, c.G[1] + 2, c.R * (1.6 - 0.5 * c.u), c.R * (0.34 - 0.1 * c.u), 0, 0, TAU); ctx.fill();

  // the heroes, small at the left, watching
  const sB = V.scaleAt(BK09[1]), sD = V.scaleAt(DK09[1]);
  drawFighter(ctx, 'bakugo', 'stance', { x: BK09[0], y: BK09[1], scale: sB, t: ts, boil: bo, wind: windAt(ts, 0.5, -1, 11) });
  const d = drawFighter(ctx, 'deku', 'stance', { x: DK09[0], y: DK09[1], scale: sD, t: ts, boil: bo, hood: 'up', wind: windAt(ts, 0.6, -1, 12) });
  if (d) FX.cowlLightning(ctx, { x: d.bbox[0], y: d.bbox[1], w: d.bbox[2] - d.bbox[0], h: d.bbox[3] - d.bbox[1] }, { t: ts, seed: 6, level: 0.35, alpha: 0.8 });

  // pebbles that broke loose first: they land on the debris cue (the rattle)
  for (let i = 0; i < 5; i++) {
    const tl = tDeb + (i ? (i - 2) * 0.012 : 0);
    const u = clamp((t - tBreak) / (tl - tBreak));
    const p0 = [A[0] + (H(40, i, 1) - 0.5) * c.R, A[1] + c.R * 0.4];
    const p1 = [c.G[0] + (H(40, i, 2) - 0.5) * c.R * 3, c.G[1] + (H(40, i, 3) - 0.5) * 10];
    const r = c.R * (0.12 + 0.09 * H(40, i, 4));
    if (u < 1) {
      K.rock(ctx, lerp(p0[0], p1[0], 1 - (1 - u) ** 1.2), lerp(p0[1], p1[1], u ** 1.6) - r, r, { seed: 40 + i, rot: u * 4 + i, fill: '#9C8296', shade: '#5A4E68' });
    } else {
      const dt = t - tl;
      const bounce = Math.max(0, Math.sin(Math.min(1, dt / 0.25) * Math.PI)) * r * 2.2 * Math.exp(-dt * 2);
      K.rock(ctx, p1[0] + dt * 14 * (i - 2), p1[1] - r - bounce, r, { seed: 40 + i, rot: 4 + i + dt * 2, fill: '#9C8296', shade: '#5A4E68' });
      if (dt < 0.6) K.dustCloud(ctx, p1[0], p1[1] - 4, r * 3, { seed: 50 + i, t: ts, grow: outCubic(dt / 0.25), alpha: 0.85 * (1 - dt / 0.6), fill: '#9E8597', shade: '#6C5172', puffs: 5 });
    }
  }
  // the chunk, trailing dust as it tumbles down
  if (reached(t, tBreak)) {
    for (let j = 1; j <= 4; j++) {
      const q = chunkAt(V, t - j * 0.09, tBreak, tHit);
      if (q.u <= 0) continue;
      ctx.fillStyle = `rgba(158,133,151,${(0.16 - j * 0.03).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(q.x, q.y - c.R * 0.2, c.R * (0.5 + 0.15 * j), 0, TAU); ctx.fill();
    }
  }
  const shiver = !reached(t, tBreak) && t > tBreak - 0.12 ? (H(9, frameOf(t), 1) - 0.5) * 3 : 0;
  drawChunk(ctx, { ...c, x: c.x + shiver });
  ctx.restore();
  V.front(ctx);

  // the hush: a cool wash, slow ash, letterbox
  wash(ctx, '#140E26', 0.16);
  FX.embers(ctx, { t: ts, seed: 27, n: 60, wind: 22, rise: 12, ash: 0.85, alpha: 0.85 });
  letterbox(ctx, 0.75);
  drawLines(g, t, P, S, {});
}

// ============================================================================================ module
const SHOTS = { S01: s01, S02: s02, S03: s03, S04: s04, S05: s05, S06: s06, S07: s07, S08: s08, S09: s09 };
export function draw(g, t, F, P, S) { const f = SHOTS[P.shot]; if (f) f(g, t, F, P, S); }
