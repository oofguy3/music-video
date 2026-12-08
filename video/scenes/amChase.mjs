// The chase. A side-scrolling desert chase on the phonk beat: bin Laden runs left to right, panicked,
// kicking up dust on every beat while the world whizzes past. At P.fasterT All Might blasts past him
// in flight (a smear and a blue-gold trail). At P.soundT, a sonic boom: a vapour cone, a shock ring,
// BOOM, and All Might is suddenly standing dead ahead; bin Laden skids to a stop at his chest.

import { POSES, drawAllMight } from './lib/allmight.mjs';
import { drawBinLaden } from './lib/binladen.mjs';
import * as K from './lib/amkit.mjs';
import { letter, slamIn, burst, FILLS } from './lib/lettering.mjs';
import { W, H, lerp, seg, outCubic, smooth, pulse, boilOf, camera, reached } from './lib/amcam.mjs';

export const meta = { type: 'chase', budgetMs: 300 };
export const defaults = { runT: 22.2, butT: 23.33, fasterT: 24.5, soundT: 25.1, beats: [] };

const V = 1500, TAU_STOP = 0.18;
/** Camera x (world px) at time t: constant speed, then a quick stop after the boom. */
function camX(t, P, t0) {
  if (t < P.soundT) return V * (t - t0);
  return V * (P.soundT - t0) + V * TAU_STOP * (1 - Math.exp(-(t - P.soundT) / TAU_STOP));
}

function mesas(ctx, scroll) {
  ctx.fillStyle = '#D9A87A';
  ctx.strokeStyle = '#0B0B12';
  ctx.lineWidth = 4;
  for (let i = -1; i < 5; i++) {
    const x = ((i * 420 - scroll * 0.08) % 1680 + 1680) % 1680 - 300;
    const w = 220 + 90 * K.hash01(31, i & 7), h = 120 + 70 * K.hash01(32, i & 7);
    ctx.beginPath();
    ctx.moveTo(x, 960);
    ctx.lineTo(x + 30, 960 - h);
    ctx.lineTo(x + w - 30, 960 - h);
    ctx.lineTo(x + w, 960);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

export function draw(g, t, F, P, S) {
  const { ctx } = g;
  const bo = boilOf(t);
  const t0 = S ? S.t0 : P.runT - 0.1;
  const X = camX(t, P, t0);
  const boom = reached(t, P.soundT);
  const beat = pulse(t, P.beats, 0.12);
  const bu = t - P.soundT;

  ctx.save();
  camera(ctx, { cx: 540, cy: 900, zoom: 1.04, dy: boom ? 0 : -10 * beat });
  K.skyGradient(ctx, W, H, [[0, '#7EC8F2'], [0.55, '#F7DFA0'], [1, '#F3D9A4']]);
  K.cartoonCloud(ctx, 260 - ((X * 0.04) % 1400), 300, 320, { seed: 5 });
  K.cartoonCloud(ctx, 900 - ((X * 0.03) % 1400), 520, 260, { seed: 6 });
  mesas(ctx, X);
  K.dunes(ctx, { seed: 2, y: 1020, amp: 100, scroll: X * 0.45, w: W + 40, h: H });
  // the running ground: sand with streaks
  ctx.fillStyle = '#E2B36B';
  ctx.fillRect(-60, 1100, W + 120, H);
  ctx.strokeStyle = 'rgba(122,78,42,0.45)';
  ctx.lineWidth = 5;
  for (let i = 0; i < 26; i++) {
    const y = 1125 + (i % 13) * 62 + (i % 3) * 9;
    const len = 60 + 140 * K.hash01(41, i);
    const x = (((i * 197 - X) % 1400) + 1400) % 1400 - 160;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y);
    ctx.stroke();
  }
  // roadside props whizzing past
  for (let i = 0; i < 8; i++) {
    const far = i % 2 === 0;
    const x = (((i * 520 + 300 - X * (far ? 1.0 : 1.7)) % 4160) + 4160) % 4160 - 400;
    if (x < -300 || x > W + 300) continue;
    if (far) K.cactus(ctx, x, 1150, 240 + 60 * (i % 3), { seed: 50 + i, arms: 1 + (i % 2) });
    else K.rock(ctx, x, 1640 + 60 * (i % 3), 60 + 30 * (i % 3), { seed: 60 + i });
  }
  if (!boom) K.speedStreaks(ctx, { angle: Math.PI, n: 34, color: '#FFFFFF', alpha: 0.55, seed: 7, t, w: W, h: H, thick: 6 });

  // dust kicked up on each beat, left behind by the scroll
  for (const b of P.beats || []) {
    if (b > t || t - b > 0.7 || (boom && b > P.soundT)) continue;
    const u = (t - b) / 0.7;
    const x = 470 - (X - camX(b, P, t0));
    K.dustCloud(ctx, x, 1100, 40 + 70 * u, { seed: 70 + Math.round(b * 10), grow: outCubic(u * 2), alpha: 1 - u, flat: 0.5 });
  }

  // All Might's fly-past (a smear with a trail)
  const fu = seg(t, P.fasterT - 0.15, P.fasterT + 0.45);
  if (fu > 0 && fu < 1) {
    const x = lerp(-450, 1550, fu);
    const gr = ctx.createLinearGradient(x - 900, 0, x, 0);
    gr.addColorStop(0, 'rgba(31,91,216,0)');
    gr.addColorStop(0.7, 'rgba(255,201,40,0.55)');
    gr.addColorStop(1, 'rgba(255,255,255,0.9)');
    ctx.fillStyle = gr;
    ctx.fillRect(x - 900, 640, 900, 140);
    for (let k = 3; k >= 1; k--) drawAllMight(ctx, POSES.fly, { x: x - k * 120, y: 700, anchor: 'pelvis', scale: 0.66, t, boil: bo, alpha: 0.18 * (4 - k) });
    drawAllMight(ctx, POSES.fly, { x, y: 700, anchor: 'pelvis', scale: 0.66, expression: 'grin', t, boil: bo });
  }

  // bin Laden: running, then skidding to a stop
  const skid = boom ? 1 - Math.exp(-bu / 0.16) : 0;
  if (!boom) {
    drawBinLaden(ctx, 'run', { x: 520, y: 1110, scale: 0.7, runPhase: (t * 3.1) % 1, expression: 'scared', sweat: 1, t, boil: bo, look: t > P.fasterT ? [1, -0.2] : [-0.8, 0] });
  } else {
    const sx = 520 + 30 * skid;
    drawBinLaden(ctx, 'skid', { x: sx, y: 1110, scale: 0.7, expression: 'scared', sweat: 1, t, boil: bo, look: [1, -0.7] });
    if (bu < 0.6) {
      for (let i = 0; i < 16; i++) {
        const a = Math.PI + 0.2 + 0.9 * K.hash01(81, i);
        const sp = 300 + 500 * K.hash01(82, i);
        const u = bu;
        const px = sx - 40 + Math.cos(a) * sp * u, py = 1100 + Math.sin(a) * sp * u + 900 * u * u;
        ctx.fillStyle = `rgba(217,165,90,${1 - u / 0.6})`;
        ctx.beginPath();
        ctx.arc(px, py, 6 + 6 * K.hash01(83, i), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // All Might, suddenly ahead, and the sonic boom
  if (boom) {
    const ax = 905 + (camX(1e9, P, t0) - X);
    if (bu < 0.5) {
      K.vaporCone(ctx, ax - 40, 760, 520, { angle: 0, alpha: 1 - bu / 0.5, t });
      K.shockRing(ctx, ax, 760, 100 + 900 * outCubic(bu / 0.5), { width: 34 * (1 - bu / 0.5) + 5, squash: 0.85, alpha: 1 - bu / 0.5 });
    }
    drawAllMight(ctx, POSES.crossed, { x: ax, y: 1115, scale: 0.82, facing: -1, expression: 'grin', t, boil: bo, glowEyes: 0.6 });
    if (bu < 0.35) burst(ctx, ax, 760, 150 + 700 * bu, { spikes: 18, seed: 5, fill: '#FFFFFF', lineW: 0, alpha: 0.9 * (1 - bu / 0.35) });
  }
  ctx.restore();

  if (boom) {
    const s = slamIn(t, P.soundT - 0.05, { from: 3, shake: 18 });   // on screen from the boom's own frame
    burst(ctx, 540 + s.dx, 380 + s.dy, 250 * s.scale, { spikes: 16, seed: 3 + (bo % 3), fill: '#6FD3FF', lineW: 9, alpha: s.alpha });
    letter(g, 'BOOM!', 540 + s.dx, 385 + s.dy, { size: 190, fill: FILLS.hero, outer: '#FFFFFF', scale: s.scale, rotate: -0.08 + s.rot, alpha: s.alpha, jitter: 3, boil: bo });
  }
}
