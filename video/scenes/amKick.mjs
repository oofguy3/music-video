// The drop kick. Colour slams back. Shot 1: a low two-shot, All Might cocked for the giant punch, bin
// Laden frozen in terror; "UNITED STATES OF..." at P.ussofT. At P.impactT the twist: a flying DROP
// KICK. Three black-and-white manga impact frames, then a shock ring, dust and DROP KICK!!!. At
// P.launchT bin Laden is launched spinning into the sky while All Might shades his eyes and watches;
// at P.twinkleT he vanishes in a cartoon twinkle. *ding*

import { POSES, lerpPose, drawAllMight } from './lib/allmight.mjs';
import { drawBinLaden } from './lib/binladen.mjs';
import * as K from './lib/amkit.mjs';
import { letter, slamIn, burst, FILLS, INK } from './lib/lettering.mjs';
import { W, H, lerp, seg, smooth, outCubic, pulse, boilOf, camera, frameOf, reached } from './lib/amcam.mjs';

export const meta = { type: 'kick', budgetMs: 300 };
export const defaults = { ussofT: 33.27, impactT: 34.07, launchT: 34.27, twinkleT: 35.3, endT: 35.57 };

const GROUND = 1450;
const OBL_X = 860, OBL_SCALE = 0.7;
const CONTACT = [835, 925];
const KICK_PELVIS = [388, 985];
const SKY_POINT = [930, 210];      // where he twinkles out

function world(ctx, t) {
  K.skyGradient(ctx, W, H + 400, [[0, '#2F8FFF'], [0.5, '#8FD3FF'], [0.78, '#F7DFA0'], [1, '#F3D9A4']], { y: -400 });
  K.cartoonCloud(ctx, 200 + t * 10, 260, 300, { seed: 3 });
  K.cartoonCloud(ctx, 820 - t * 8, 520, 240, { seed: 4 });
  K.dunes(ctx, { seed: 6, y: GROUND - 120, amp: 90, w: W, h: H + 600 });
  ctx.fillStyle = '#E2B36B';
  ctx.fillRect(-100, GROUND, W + 200, 900);
}

/** Bin Laden's flight after the launch: position, scale and spin at u (0..1). */
function flight(u) {
  const e = outCubic(u);
  const x = lerp(CONTACT[0], SKY_POINT[0], e) - 160 * Math.sin(Math.PI * e) * 0.6;
  const y = lerp(CONTACT[1], SKY_POINT[1], e) - 180 * Math.sin(Math.PI * e);
  return { x, y, s: lerp(OBL_SCALE, 0.035, Math.min(1, e * 1.08)), spin: 14 * e };
}

export function draw(g, t, F, P) {
  const { ctx } = g;
  const bo = boilOf(t);
  const f0 = frameOf(P.impactT);
  const f = Math.floor(t * 30 + 0.5);
  const hit = reached(t, P.impactT);
  const iu = t - P.impactT;
  const tilt = smooth(seg(t, P.launchT, P.twinkleT - 0.2));

  // ---- the impact frames: three black-and-white manga frames
  if (f >= f0 && f < f0 + 3) {
    const inv = f === f0 + 1;
    const paper = inv ? INK : '#FFFFFF', ink = inv ? '#FFFFFF' : INK;
    K.impactFrame(ctx, W, H, { cx: CONTACT[0], cy: CONTACT[1], paper, ink, seed: 7 + (f - f0), n: 56, inner: 160 });
    drawAllMight(ctx, POSES.dropkick, { x: KICK_PELVIS[0], y: KICK_PELVIS[1], anchor: 'pelvis', scale: 0.95, silhouette: ink });
    drawBinLaden(ctx, 'shock', { x: OBL_X + 30, y: GROUND, scale: OBL_SCALE, facing: -1, silhouette: ink, expression: 'squash', spin: 0.3 });
    return;
  }

  ctx.save();
  camera(ctx, { cx: 540, cy: 960, dy: 380 * tilt, zoom: hit && iu < 0.5 ? 1 + 0.05 * (1 - iu / 0.5) : 1 });
  world(ctx, t);

  if (!hit) {
    // ---------------- shot 1: the giant punch, cocked
    const charge = seg(t, P.ussofT, P.impactT);
    K.concentrationLines(ctx, { cx: 430, cy: 830, n: 120 + 60 * charge, inner: 420 - 180 * charge, outer: 2200, color: '#FFFFFF', alpha: 0.5 + 0.4 * charge, seed: 5, boil: Math.floor(t * 15) });
    K.auraFlames(ctx, 330, 1040, 640, 1000, { t, seed: 2, intensity: 0.8 + 0.5 * charge, colors: ['#FFC928', '#6FD3FF', '#FFFFFF'], n: 24 });
    drawBinLaden(ctx, 'shock', { x: OBL_X, y: GROUND, scale: OBL_SCALE, facing: -1, expression: 'scared', sweat: 1, t, boil: bo, tremble: 1 });
    const a = drawAllMight(ctx, POSES.windup, { x: 240, y: GROUND, scale: 0.95, expression: 'grit', t, boil: bo, glowEyes: 0.8 + 0.2 * charge });
    if (a) {
      const gl = ctx.createRadialGradient(a.fistR[0], a.fistR[1], 10, a.fistR[0], a.fistR[1], 160 + 120 * charge);
      gl.addColorStop(0, `rgba(255,255,255,${0.5 + 0.5 * charge})`);
      gl.addColorStop(1, 'rgba(255,214,90,0)');
      ctx.fillStyle = gl;
      ctx.fillRect(a.fistR[0] - 300, a.fistR[1] - 300, 600, 600);
    }
  } else {
    // ---------------- the kick, the launch, the twinkle
    const launched = reached(t, P.launchT);
    // dust and sand blast at the contact point
    const du = seg(t, P.impactT, P.impactT + 1.2);
    if (du < 1) {
      K.dustCloud(ctx, CONTACT[0] - 60, GROUND - 20, 160 + 320 * outCubic(du), { seed: 21, grow: outCubic(du * 2), alpha: 1 - du, flat: 0.55 });
      K.debris(ctx, { seed: 8, t, t0: P.impactT, x: CONTACT[0], y: GROUND - 10, n: 22, speed: 1400, spread: 2.2, angle: -Math.PI / 2 + 0.3, gravity: 2400, size: 26, ground: GROUND + 60 });
    }
    for (let k = 0; k < 3; k++) {
      const u = (iu - 0.05 * k) / 0.6;
      if (u > 0 && u < 1) K.shockRing(ctx, CONTACT[0], CONTACT[1], 80 + 900 * outCubic(u), { width: 40 * (1 - u) + 5, squash: 0.8, alpha: 1 - u });
    }
    // bin Laden
    if (!launched) {
      const squash = f < f0 + 5;
      drawBinLaden(ctx, 'shock', { x: OBL_X + 40 * seg(t, P.impactT, P.launchT), y: GROUND, scale: OBL_SCALE, facing: -1, expression: squash ? 'squash' : 'dizzy', t, boil: bo, spin: 0.25 });
    } else if (t < P.twinkleT) {
      const u = seg(t, P.launchT, P.twinkleT);
      // the smoke trail
      for (let k = 1; k <= 9; k++) {
        const uk = u - k * 0.035;
        if (uk <= 0) continue;
        const p = flight(uk);
        K.dustCloud(ctx, p.x, p.y, 30 + 120 * p.s, { seed: 40 + k, alpha: 0.75 * (1 - k / 10), puffs: 6, fill: '#FFFFFF', shade: '#DDE6F2' });
      }
      const p = flight(u);
      drawBinLaden(ctx, 'launched', { x: p.x, y: p.y, anchor: 'pelvis', scale: p.s, spin: p.spin, expression: 'dizzy', t, boil: bo, stars: 3 });
    }
    // All Might: the kick, then he lands and watches
    let pose, ax, ay, anchor = 'feet';
    if (t < P.launchT + 0.12) { pose = POSES.dropkick; ax = KICK_PELVIS[0]; ay = KICK_PELVIS[1]; anchor = 'pelvis'; }
    else {
      const lu = smooth(seg(t, P.launchT + 0.12, P.launchT + 0.45));
      pose = lu < 1 ? lerpPose(POSES.land, POSES.shade, lu) : POSES.shade;
      ax = 380; ay = GROUND;
    }
    drawAllMight(ctx, pose, { x: ax, y: ay, anchor, scale: 0.95, expression: t < P.launchT + 0.3 ? 'shout' : 'grin', t, boil: bo, glowEyes: 0.6 });
    // the twinkle
    if (reached(t, P.twinkleT)) {
      const tu = t - P.twinkleT;
      const r = 190 * Math.exp(-tu / 0.35) * (0.6 + 0.4 * Math.abs(Math.sin(tu * 40)));
      if (r > 3) {
        const gl = ctx.createRadialGradient(SKY_POINT[0], SKY_POINT[1], 0, SKY_POINT[0], SKY_POINT[1], r * 2.2);
        gl.addColorStop(0, `rgba(255,255,240,${Math.min(1, r / 120)})`);
        gl.addColorStop(1, 'rgba(255,255,240,0)');
        ctx.fillStyle = gl;
        ctx.fillRect(SKY_POINT[0] - r * 2.2, SKY_POINT[1] - r * 2.2, r * 4.4, r * 4.4);
        K.twinkle(ctx, SKY_POINT[0], SKY_POINT[1], r, { rot: tu * 3 });
      }
    }
  }
  ctx.restore();

  // ---- lettering (screen space)
  if (!hit) {
    const s = slamIn(t, P.ussofT, { from: 2.6, shake: 10 });
    if (s.alpha > 0) letter(g, 'UNITED STATES\nOF...', 540 + s.dx, 330 + s.dy, { size: 128, fill: FILLS.hero, outer: '#FFFFFF', scale: s.scale, rotate: -0.06 + s.rot, alpha: s.alpha, lineGap: 1.0, jitter: 2, boil: bo });
  } else if (t < P.twinkleT) {
    const s = slamIn(t, P.impactT + 0.1, { from: 3.2, shake: 22 });
    const out = 1 - seg(t, P.twinkleT - 0.35, P.twinkleT - 0.1);
    if (s.alpha > 0 && out > 0) {
      burst(ctx, 540 + s.dx, 330 + s.dy, 330 * s.scale, { spikes: 18, seed: 4 + (bo % 3), fill: '#FFC928', lineW: 9, alpha: s.alpha * out });
      letter(g, 'DROP\nKICK!!!', 540 + s.dx, 335 + s.dy, { size: 165, fill: FILLS.fire, outer: '#FFFFFF', scale: s.scale, rotate: -0.08 + s.rot, alpha: s.alpha * out, lineGap: 0.92, jitter: 3, boil: bo });
    }
  } else {
    const d = seg(t, P.twinkleT, P.twinkleT + 0.12);
    // the twinkle point after the camera tilt: SKY_POINT moved down by the tilt
    letter(g, '*ding*', SKY_POINT[0] - 150, SKY_POINT[1] + 380 * tilt - 60, { size: 70, fill: FILLS.white, alpha: d, rotate: -0.15, extrude: 0.04 });
  }
}
