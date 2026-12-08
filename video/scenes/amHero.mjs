// Blue corner: All Might. Shot 1: a heroic low angle in a sunny sky with a gold sunburst, a ring corner
// post, a gleam on his grin, and a tale-of-the-tape card whose stat bars overflow. Shot 2 (P.punchesT):
// he crouches, clouds gather, and at P.weatherT his uppercut punches a hole in the sky: an air blast,
// lightning, a storm and rain. He grins in the rain and gives a thumbs up.

import { POSES, lerpPose, drawAllMight } from './lib/allmight.mjs';
import * as K from './lib/amkit.mjs';
import { letter, burst, FILLS, INK } from './lib/lettering.mjs';
import { W, H, clamp, lerp, seg, outBack, outCubic, smooth, spring, pulse, boilOf, camera, wash, rrect, reached } from './lib/amcam.mjs';

export const meta = { type: 'hero', budgetMs: 250 };
export const defaults = { cornerT: 5.27, symbolT: 6.5, peaceT: 7.03, punchesT: 7.73, literallyT: 8.5, weatherT: 9.4, beats: [] };

const SUNNY = [[0, '#2F8FFF'], [0.55, '#6CC4FF'], [1, '#CDEEFF']];
const STORM = [[0, '#1C2740'], [0.6, '#3A4A66'], [1, '#6F7F99']];

function sky(ctx, storm) {
  K.skyGradient(ctx, W, H, SUNNY);
  if (storm > 0) { ctx.save(); ctx.globalAlpha = storm; K.skyGradient(ctx, W, H, STORM); ctx.restore(); }
}

function statCard(g, t, P) {
  const { ctx } = g;
  const slide = outBack(seg(t, P.cornerT + 0.35, P.cornerT + 0.75), 1.2);
  if (slide <= 0) return;
  const cx = lerp(1500, 808, slide), cy = 330, w = 420, h = 330;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.05);
  rrect(ctx, -w / 2 + 10, -h / 2 + 12, w, h, 22);
  ctx.fillStyle = 'rgba(11,11,18,0.45)';
  ctx.fill();
  rrect(ctx, -w / 2, -h / 2, w, h, 22);
  ctx.fillStyle = '#123A9A';
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#FFC928';
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.strokeStyle = INK;
  rrect(ctx, -w / 2 - 6, -h / 2 - 6, w + 12, h + 12, 26);
  ctx.stroke();
  ctx.restore();
  const rows = ['POWER', 'SPEED', 'SMILE'];
  rows.forEach((label, k) => {
    const y = cy - 92 + k * 96;
    const x0 = cx - 190;
    letter(g, label, x0 + 6, y - 26, { size: 34, font: 'Anton', fill: '#FFFFFF', strokeW: 0.06, extrude: 0, shine: 0, align: 'left', rotate: -0.05 });
    const start = P.symbolT + 0.15 + 0.32 * k;
    const fill = clamp(spring(seg(t, start, start + 0.9), 1.6, 4.5) * 1.32, 0, 1.5);
    const tw = 360, bh = 30;
    ctx.save();
    ctx.translate(x0, y + 12);
    ctx.rotate(-0.05);
    rrect(ctx, 0, -bh / 2, tw, bh, 12);
    ctx.fillStyle = '#0B1B4A';
    ctx.fill();
    if (fill > 0.01) {
      const fw = tw * fill;
      const gr = ctx.createLinearGradient(0, 0, fw, 0);
      gr.addColorStop(0, '#FFC928');
      gr.addColorStop(1, fill > 1 ? '#FF5A1F' : '#FFE27A');
      rrect(ctx, 0, -bh / 2, Math.max(bh, fw), bh, 12);
      ctx.fillStyle = gr;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = INK;
      ctx.stroke();
    }
    ctx.restore();
    // the bar bursts out through the card: a pop at the overflow moment
    const over = start + 0.42;
    if (t >= over) {
      const u = (t - over) / 0.35;
      if (u < 1) burst(ctx, x0 + tw * 1.3, y + 12, 34 + 50 * u, { spikes: 9, seed: 5 + k, fill: '#FFF3A0', lineW: 4, alpha: 1 - u });
    }
  });
}

function stormClouds(ctx, t, P) {
  // dark clouds ringed round a vortex hole that the punch tears open above him
  const open = outCubic(seg(t, P.weatherT, P.weatherT + 0.5));
  const gather = smooth(seg(t, P.punchesT, P.weatherT));
  const hx = 540, hy = 230, hole = 30 + 360 * open;
  const n = 14;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + t * 0.35 * (0.3 + open);
    const rr = hole + 140 + 60 * K.hash01(3, i) + (1 - gather) * 500;
    const x = hx + Math.cos(a) * rr * 1.15, y = hy + Math.sin(a) * rr * 0.42;
    const dark = K.mixHex('#E6EEF8', '#4A5670', Math.max(gather * 0.7, open));
    K.cartoonCloud(ctx, x, y, 330 + 120 * K.hash01(4, i), { seed: 20 + i, fill: dark, shade: K.shadeHex(dark, 0.8), alpha: Math.max(gather, open) });
  }
  if (open > 0) {
    const gr = ctx.createRadialGradient(hx, hy, 0, hx, hy, hole * 1.2);
    gr.addColorStop(0, `rgba(255,250,220,${0.9 * open})`);
    gr.addColorStop(0.7, `rgba(190,230,255,${0.5 * open})`);
    gr.addColorStop(1, 'rgba(190,230,255,0)');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.ellipse(hx, hy, hole * 1.25, hole * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function draw(g, t, F, P) {
  const { ctx } = g;
  const bo = boilOf(t);
  const beat = pulse(t, P.beats, 0.15);

  if (t < P.punchesT) {
    // ---------------- shot 1: the heroic portrait
    const u = seg(t, 4.6, P.punchesT);
    ctx.save();
    camera(ctx, { cx: 540, cy: 1100, zoom: 1 + 0.05 * u });
    sky(ctx, 0);
    ctx.save();
    ctx.globalAlpha = 0.6 + 0.2 * beat;
    K.sunburst(ctx, 420, 640, { rays: 24, colors: ['#FFD84A', '#FFF0A8'], rot: t * 0.25, radius: 2000 });
    ctx.restore();
    for (let i = 0; i < 4; i++) {
      const x = ((80 + i * 330 + t * (14 + 6 * i)) % 1500) - 200;
      K.cartoonCloud(ctx, x, 1150 + (i % 2) * 140 - i * 30, 300 + 60 * (i % 3), { seed: 40 + i, alpha: 0.95 });
    }
    // floor of the ring
    ctx.fillStyle = '#E9EEF6';
    ctx.fillRect(-60, 1640, W + 120, 400);
    ctx.fillStyle = '#C9D3E6';
    ctx.fillRect(-60, 1640, W + 120, 16);
    const sym = pulse(t, [P.symbolT], 0.5);
    if (t >= P.symbolT) K.sparkles(ctx, { seed: 9, t, cx: 420, cy: 900, spread: 560, n: 22, size: 34 + 18 * sym });
    const a = drawAllMight(ctx, POSES.hero, { x: 410, y: 1700, scale: 1.25, expression: 'grin', t, boil: bo, glowEyes: 0.3 + 0.3 * beat });
    if (a) {
      const ting = pulse(t, [P.symbolT + 0.12, P.peaceT + 0.1], 0.2);
      if (ting > 0.02) K.twinkle(ctx, a.mouth[0] + 40, a.mouth[1] - 4, 95 * ting, { rot: t * 1.5, alpha: ting });
    }
    K.cornerPost(ctx, 70, 1960, 860, { color: '#1F5BD8', side: 1, ropeLen: 1200 });
    statCard(g, t, P);
    ctx.restore();
    return;
  }

  // ---------------- shot 2: the weather punch
  const hit = reached(t, P.weatherT);
  const storm = hit ? smooth(seg(t, P.weatherT, P.weatherT + 0.35)) : 0.35 * smooth(seg(t, P.punchesT, P.weatherT));
  const crouch = smooth(seg(t, P.punchesT, P.punchesT + 0.4));
  const thumbs = smooth(seg(t, P.weatherT + 0.55, P.weatherT + 0.8));
  ctx.save();
  camera(ctx, { cx: 540, cy: 1200, zoom: 1.08 - 0.08 * smooth(seg(t, P.punchesT, P.weatherT)) });
  sky(ctx, storm);
  stormClouds(ctx, t, P);
  // lightning from the torn sky, a few frames after the hit
  const lf = Math.floor((t - P.weatherT) * 30);
  if (hit && (lf === 2 || lf === 3 || lf === 7)) {
    wash(ctx, '#DDEBFF', lf === 7 ? 0.25 : 0.45);
    K.lightning(ctx, 470, 260, 150, 1250, { seed: 4 + lf, width: 12, boil: lf });
    K.lightning(ctx, 640, 250, 960, 1100, { seed: 9 + lf, width: 9, boil: lf });
  }
  // the ground (a wet ring floor once it rains)
  ctx.fillStyle = K.mixHex('#E9EEF6', '#7C8BA6', storm);
  ctx.fillRect(-60, 1700, W + 120, 400);
  let pose;
  if (!hit) pose = lerpPose(POSES.hero, POSES.windup, crouch);
  else pose = lerpPose(POSES.uppercut, POSES.thumbsup, thumbs);
  const a = drawAllMight(ctx, pose, { x: 540, y: 1760, scale: 1.05, expression: hit && thumbs < 0.5 ? 'shout' : 'grin', t, boil: bo,
    glowEyes: hit ? 0.9 * Math.exp(-(t - P.weatherT) / 0.6) + 0.3 : 0.2 + 0.6 * crouch });
  // charge: wind lines curling into the cocked fist
  if (!hit && a && crouch > 0.3) {
    K.auraFlames(ctx, a.fistR[0], a.fistR[1], 150, 150, { t, seed: 3, intensity: 0.4 + 0.6 * seg(t, P.literallyT, P.weatherT), alpha: 0.9 });
  }
  // the air blast: rings rising from the fist into the sky
  if (hit && a) {
    const dt = t - P.weatherT;
    for (let k = 0; k < 4; k++) {
      const u = (dt - k * 0.07) / 0.45;
      if (u < 0 || u > 1) continue;
      const y = lerp(a.fistR[1] - 40, 200, outCubic(u));
      K.shockRing(ctx, lerp(a.fistR[0], 540, u), y, 90 + 300 * u, { width: 26 * (1 - u) + 6, squash: 0.32, alpha: 1 - u });
    }
    if (dt < 0.6) K.speedStreaks(ctx, { angle: -Math.PI / 2, n: 34, color: '#FFFFFF', alpha: 0.7 * (1 - dt / 0.6), seed: 8, t, w: W, h: H, thick: 7 });
    if (dt < 0.25) burst(ctx, a.fistR[0], a.fistR[1], 150 + 300 * dt, { spikes: 14, seed: 6, fill: '#FFFFFF', lineW: 6, alpha: 1 - dt / 0.25 });
  }
  if (storm > 0.05 && hit) {
    K.rain(ctx, { seed: 6, t, angle: 0.22, n: 220, alpha: 0.65 * storm });
    // splashes on the floor
    for (let i = 0; i < 18; i++) {
      const ph = (t * 2.2 + K.hash01(17, i)) % 1;
      const x = 40 + 1000 * K.hash01(18, i), y = 1730 + 150 * K.hash01(19, i);
      ctx.strokeStyle = `rgba(230,240,255,${0.7 * (1 - ph) * storm})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(x, y, 10 + 30 * ph, 4 + 9 * ph, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}
