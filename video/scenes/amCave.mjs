// The plan. Shot 1: bin Laden tiptoes into a cave at the foot of a big desert mountain; the camera
// pushes in until only his two eyes blink in the dark and a drip falls (P.caveT). Shot 2 (P.amPlanT):
// All Might stands beside the mountain, cracks his knuckles, winds up on "Remove..." and at
// P.explosionT punches the whole mountain away: rocks, shock rings, a rolling dust cloud, KA-BOOM.
// When the dust clears bin Laden is crouched in the open under a tiny rock. At P.iamhereT All Might
// lands beside him: "I AM HERE!"

import { POSES, lerpPose, reachPose, drawAllMight } from './lib/allmight.mjs';
import { drawBinLaden, drawBinLadenEyes } from './lib/binladen.mjs';
import * as K from './lib/amkit.mjs';
import { letter, slamIn, popIn, burst, balloon, FILLS } from './lib/lettering.mjs';
import { W, H, lerp, seg, outBack, outCubic, inOut, smooth, pulse, boilOf, camera, reached, wash } from './lib/amcam.mjs';

export const meta = { type: 'cave', budgetMs: 300 };
export const defaults = { planT: 15.3, hideT: 16.33, caveT: 16.73, amPlanT: 17.5, removeT: 19, mountainT: 19.4, explosionT: 20.13, iamhereT: 20.83, beats: [] };

const SKY = [[0, '#86CDEF'], [0.5, '#F5DDA0'], [1, '#F3D9A4']];
const PUNCH = reachPose({ ...POSES.windup, twist: 0.25, lean: 0.12 }, 'R', [365, -235], 1);

function sun(ctx, x, y) {
  const gr = ctx.createRadialGradient(x, y, 20, x, y, 360);
  gr.addColorStop(0, 'rgba(255,250,225,1)');
  gr.addColorStop(0.25, 'rgba(255,240,190,0.85)');
  gr.addColorStop(1, 'rgba(255,230,160,0)');
  ctx.fillStyle = gr;
  ctx.fillRect(x - 400, y - 400, 800, 800);
}

function ground(ctx, y) {
  ctx.fillStyle = '#E2B36B';
  ctx.fillRect(-200, y, W + 400, H);
  ctx.fillStyle = '#D9A55A';
  for (let i = 0; i < 9; i++) {
    const yy = y + 60 + i * 55;
    ctx.fillRect(-200, yy, W + 400, 6 + i);
  }
}

export function draw(g, t, F, P) {
  const { ctx } = g;
  const bo = boilOf(t);

  if (t < P.amPlanT) {
    // ---------------- shot 1: the cave
    const push = inOut(seg(t, P.hideT + 0.2, P.caveT));
    K.skyGradient(ctx, W, H, SKY);
    ctx.save();
    const cave0 = { x: 470, w: 230, h: 210 };
    const cx = 470, cy = 1350 - 105;
    camera(ctx, { cx: lerp(540, cx, push), cy: lerp(960, cy, push), zoom: 1 + 2.6 * push, dx: (540 - lerp(540, cx, push)), dy: (960 - lerp(960, cy, push)) });
    sun(ctx, 820, 330);
    ground(ctx, 1350);
    const cave = K.mountain(ctx, 540, 1350, 1500, 1120, { seed: 3, cave: cave0 });
    K.cactus(ctx, 960, 1420, 300, { seed: 2, arms: 2 });
    K.rock(ctx, 160, 1420, 40, { seed: 4 });
    K.rock(ctx, 230, 1440, 26, { seed: 5 });
    // he tiptoes in from the right and vanishes into the dark
    const walk = smooth(seg(t, P.planT, P.hideT + 0.2));
    const into = seg(t, P.hideT + 0.05, P.hideT + 0.22);
    if (into < 1) {
      drawBinLaden(ctx, 'sneak', { x: lerp(1180, cave.cx + 10, walk), y: 1350, scale: 0.42 * (1 - 0.15 * into), facing: -1,
        expression: 'shifty', look: [-0.8, 0], runPhase: (t * 1.7) % 1, t, boil: bo, alpha: 1 - into });
    }
    // in the dark: two eyes, and a drip
    if (t >= P.hideT + 0.3) {
      const blink = Math.max(pulse(t, [P.caveT + 0.32, P.caveT + 0.62], 0.05), t < P.hideT + 0.45 ? 1 - seg(t, P.hideT + 0.3, P.hideT + 0.45) : 0);
      drawBinLadenEyes(ctx, cave.cx - 6, cave.cy + 12, 30, { blink, look: [Math.sin(t * 2.5) * 0.6, 0], scaredness: 1 });
    }
    const d0 = P.caveT + 0.05, d1 = P.caveT + 0.25;
    if (t >= d0 - 0.4 && t < d1 + 0.6) {
      const dx = cave.cx + 62, top = cave.y + 14, floor = cave.y + cave.h - 18;
      const grow = seg(t, d0 - 0.4, d0);
      const fall = seg(t, d0, d1);
      if (t < d1) K.sweatDrop(ctx, dx, lerp(top, floor, fall * fall), 9 + 4 * grow, { fill: '#9FD8FF' });
      else {
        const u = seg(t, d1, d1 + 0.5);
        ctx.strokeStyle = `rgba(170,220,255,${1 - u})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(dx, floor + 4, 8 + 40 * u, 3 + 10 * u, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
    return;
  }

  // ---------------- shot 2: remove the mountain
  const boom = reached(t, P.explosionT);
  const eu = t - P.explosionT;
  const dolly = smooth(seg(t, P.removeT, P.explosionT));
  ctx.save();
  camera(ctx, { cx: 540, cy: 1250, zoom: 1 + 0.08 * dolly - (boom ? 0.05 * outCubic(eu / 0.4) : 0) });
  K.skyGradient(ctx, W, H, SKY);
  sun(ctx, 880, 260);
  ground(ctx, 1500);
  const MX = 720, MY = 1500;
  if (!boom) {
    K.mountain(ctx, MX, MY, 980, 1000, { seed: 3, cave: { x: 690, w: 140, h: 130 } });
    if (t > P.removeT) {
      // the ground starts to lift around him
      for (let i = 0; i < 4; i++) {
        const u = seg(t, P.removeT + 0.15 * i, P.explosionT);
        K.dustCloud(ctx, 230 + (i - 1.5) * 90, 1500, 30 + 40 * u, { seed: 30 + i, grow: u, alpha: 0.8 * u });
      }
    }
  } else {
    // rubble mounds where the mountain stood
    for (let i = 0; i < 7; i++) K.rock(ctx, MX - 380 + i * 130, 1500 - 10 * (i % 2), 50 + 30 * K.hash01(7, i), { seed: 60 + i });
  }
  // bin Laden, exposed once the dust clears
  const exposed = seg(t, P.explosionT + 0.3, P.explosionT + 0.55);
  if (boom && exposed > 0) {
    const shock = reached(t, P.iamhereT);
    const jump = shock ? Math.sin(Math.PI * seg(t, P.iamhereT, P.iamhereT + 0.3)) : 0;
    drawBinLaden(ctx, shock ? 'shock' : 'hide', { x: 720, y: 1500 - 120 * jump, scale: 0.52, facing: -1,
      expression: shock ? 'scared' : 'nervous', blink: shock ? 0 : pulse(t, [P.explosionT + 1.0, P.explosionT + 1.35], 0.05),
      sweat: shock ? 1 : 0.5, t, boil: bo, alpha: exposed, look: shock ? [-0.6, -0.3] : [-0.3, 0] });
  }
  // All Might
  let pose = POSES.hero, ax = 250, ay = 1500, show = true, expr = 'grin';
  if (t >= P.amPlanT + 0.75 && t < P.removeT) pose = lerpPose(POSES.hero, POSES.knuckles, smooth(seg(t, P.amPlanT + 0.75, P.amPlanT + 1.0)));
  else if (t >= P.removeT && !boom) { pose = lerpPose(POSES.knuckles, POSES.windup, smooth(seg(t, P.removeT, P.removeT + 0.35))); expr = 'grit'; }
  else if (boom) {
    if (eu < 0.4) { pose = PUNCH; expr = 'shout'; }
    else if (t < P.iamhereT - 0.16) show = false;   // he has leapt out of frame
    else {
      const fallU = seg(t, P.iamhereT - 0.16, P.iamhereT);
      ax = 470; ay = lerp(-300, 1500, fallU * fallU);
      const rise = smooth(seg(t, P.iamhereT + 0.12, P.iamhereT + 0.42));
      pose = rise > 0 ? lerpPose(POSES.land, POSES.hero, rise) : POSES.land;
      expr = 'shout';
    }
  }
  if (boom && eu >= 0.32 && eu < 0.55) K.speedStreaks(ctx, { angle: -Math.PI / 2, n: 20, alpha: 0.6, seed: 4, t, w: W, h: H });
  let am = null;
  if (show) am = drawAllMight(ctx, pose, { x: ax, y: ay, scale: 0.62, expression: expr, t, boil: bo, glowEyes: expr === 'grin' ? 0.3 : 0.9 });
  // the landing
  if (reached(t, P.iamhereT)) {
    const lu = seg(t, P.iamhereT, P.iamhereT + 0.6);
    const hu = (t - P.iamhereT) / 0.18;
    if (hu < 1) burst(ctx, 470, 1420, 160 + 520 * hu, { spikes: 16, seed: 12, fill: '#FFFFFF', lineW: 0, alpha: 0.85 * (1 - hu) });
    K.groundCracks(ctx, 470, 1505, 260, { seed: 5, grow: outCubic(lu * 2.5) });
    if (lu < 1) K.dustCloud(ctx, 470, 1490, 120 + 220 * lu, { seed: 8, grow: lu, alpha: 1 - lu, flat: 0.6 });
  }
  // the explosion
  if (boom) {
    K.debris(ctx, { seed: 3, t, t0: P.explosionT, x: MX, y: 1150, n: 34, speed: 2600, spread: 2.9, angle: -Math.PI / 2, gravity: 2600, size: 70, ground: 1560 });
    for (let k = 0; k < 3; k++) {
      const u = (eu - 0.06 * k) / 0.7;
      if (u > 0 && u < 1) K.shockRing(ctx, MX, 1250, 150 + 1100 * outCubic(u), { width: 40 * (1 - u) + 6, squash: 0.45, alpha: 1 - u });
    }
    const du = seg(t, P.explosionT, P.explosionT + 1.6);
    const dustA = 1 - smooth(seg(t, P.explosionT + 0.3, P.explosionT + 0.68));
    if (dustA > 0) {
      K.dustCloud(ctx, MX, 1250, 300 + 500 * outCubic(du), { seed: 11, t, grow: outCubic(du * 1.4), alpha: dustA, puffs: 13 });
      K.dustCloud(ctx, MX - 260, 1430, 200 + 260 * outCubic(du), { seed: 12, t, grow: outCubic(du * 1.4), alpha: dustA, puffs: 9 });
      K.dustCloud(ctx, MX + 280, 1420, 200 + 260 * outCubic(du), { seed: 13, t, grow: outCubic(du * 1.4), alpha: dustA, puffs: 9 });
    }
    if (eu < 0.2) burst(ctx, MX, 1150, 200 + 1600 * eu, { spikes: 20, seed: 4, fill: '#FFF6D0', lineW: 0, alpha: 1 - eu / 0.2 });
  }
  ctx.restore();

  // lettering (screen space)
  if (boom && t < P.iamhereT) {
    const s = slamIn(t, P.explosionT + 0.03, { from: 3, shake: 20 });
    const out = 1 - seg(t, P.iamhereT - 0.15, P.iamhereT);
    burst(ctx, 540 + s.dx, 360 + s.dy, 300 * s.scale, { spikes: 18, seed: 9 + (bo % 3), fill: '#FFC928', lineW: 9, alpha: s.alpha * out });
    letter(g, 'KA-BOOM!', 540 + s.dx, 365 + s.dy, { size: 175, fill: FILLS.fire, outer: '#FFFFFF', scale: s.scale, rotate: -0.1 + s.rot, alpha: s.alpha * out, jitter: 3, boil: bo });
  }
  if (reached(t, P.iamhereT)) {
    const p = popIn(t, P.iamhereT + 0.04, 0.22);
    if (p.alpha > 0) {
      ctx.save();
      ctx.translate(540, 420);
      ctx.scale(p.scale, p.scale);
      ctx.translate(-540, -420);
      balloon(ctx, 540, 420, 430, 175, { tx: 470, ty: am ? Math.max(am.head[1] - 60, 640) : 700, shout: true, lineW: 9, seed: 3 + (bo % 2) });
      ctx.restore();
      letter(g, 'I AM HERE!', 540, 425, { size: 150, fill: FILLS.red, outer: '#FFFFFF', scale: p.scale, alpha: p.alpha, rotate: -0.04, jitter: 2.5, boil: bo });
    }
  }
}
