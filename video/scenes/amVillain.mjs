// Red corner: bin Laden. Shot 1: a WANTED poster slams onto a weathered wooden wall, his shifty
// portrait inside; on "the world's most wanted man" more posters slam on around it, one per beat.
// Shot 2 (P.undefeatedT): the "undefeated hide-and-seek champion" hides behind a cactus far too thin
// for him; on "champion" a confetti cannon fires and he poses on a podium holding a giant gold trophy.

import { drawBinLaden, drawBinLadenBust } from './lib/binladen.mjs';
import * as K from './lib/amkit.mjs';
import { letter, popIn, burst, FILLS, INK } from './lib/lettering.mjs';
import { W, H, lerp, seg, outBack, smooth, spring, pulse, boilOf, camera, reached } from './lib/amcam.mjs';

export const meta = { type: 'villain', budgetMs: 300 };
export const defaults = { thatT: 10.3, worldsT: 11.73, wantedT: 12.33, undefeatedT: 13.2, hideSeekT: 13.87, championT: 14.4, beats: [] };

const PLANKS = ['#8B5A2B', '#7E5026', '#94633A', '#86562A', '#7A4C24', '#90603A', '#835428'];

function wall(ctx) {
  const pw = 170;
  for (let i = 0; i * pw < W + 60; i++) {
    const x = i * pw - 20;
    ctx.fillStyle = PLANKS[i % PLANKS.length];
    ctx.fillRect(x, -40, pw, H + 80);
    ctx.strokeStyle = 'rgba(40,22,10,0.35)';
    ctx.lineWidth = 3;
    for (let k = 0; k < 7; k++) {
      const gx = x + 20 + 130 * K.hash01(5, i, k);
      ctx.beginPath();
      ctx.moveTo(gx, -40);
      ctx.bezierCurveTo(gx + 18, 500, gx - 22, 1200, gx + 10, H + 40);
      ctx.stroke();
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.strokeRect(x, -40, pw, H + 80);
    for (const ny of [140, 960, 1780]) {
      ctx.fillStyle = '#3A2414';
      ctx.beginPath();
      ctx.arc(x + 22, ny, 7, 0, Math.PI * 2);
      ctx.arc(x + pw - 22, ny + 30, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const gr = ctx.createRadialGradient(540, 700, 200, 540, 900, 1300);
  gr.addColorStop(0, 'rgba(255,214,150,0.28)');
  gr.addColorStop(1, 'rgba(30,14,4,0.55)');
  ctx.fillStyle = gr;
  ctx.fillRect(-40, -40, W + 80, H + 80);
}

/** One WANTED poster with his portrait; `land` is 0..1 of its slam (1 = on the wall). */
function poster(g, t, x, y, w, h, rot, seed, land, big) {
  if (land <= 0) return;
  const { ctx } = g;
  const s = lerp(1.7, 1, outBack(land, 1.6));
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.translate(-x, -y);
  ctx.globalAlpha *= Math.min(1, land * 3);
  // drop shadow on the wall
  ctx.save();
  ctx.translate(x + 14, y + 18);
  ctx.rotate(rot);
  ctx.fillStyle = 'rgba(20,10,4,0.4)';
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.restore();
  const r = K.wantedPoster(ctx, x, y, w, h, { seed, rot });
  ctx.save();
  ctx.translate(r.cx, r.cy);
  ctx.rotate(r.rot);
  ctx.translate(-r.cx, -r.cy);
  const pr = r.portrait;
  ctx.save();
  ctx.beginPath();
  ctx.rect(pr.x, pr.y, pr.w, pr.h);
  ctx.clip();
  ctx.fillStyle = '#E8CF98';
  ctx.fillRect(pr.x, pr.y, pr.w, pr.h);
  const look = big ? [Math.sin(t * 3.2) > 0 ? 0.85 : -0.85, -0.1] : [Math.sin(t * 2 + seed) * 0.8, 0];
  drawBinLadenBust(ctx, pr.x + pr.w / 2, pr.y + pr.h + 4, pr.h / 470, { expression: 'shifty', look, t, boil: boilOf(t, 8), lineW: big ? 6 : 3.5 });
  ctx.fillStyle = 'rgba(160,110,50,0.22)';            // a sepia print tone
  ctx.fillRect(pr.x, pr.y, pr.w, pr.h);
  ctx.restore();
  ctx.strokeStyle = '#3A2414';
  ctx.lineWidth = big ? 6 : 4;
  ctx.strokeRect(pr.x, pr.y, pr.w, pr.h);
  const gl = { ...g, ctx };
  letter(gl, 'WANTED', r.title.x + r.title.w / 2, r.title.y + r.title.h / 2 + 4, { size: r.title.h * 0.95, font: 'Anton', fill: '#3A2414',
    strokeW: 0, extrude: 0, shine: 0, tracking: 0.08, maxWidth: r.title.w * 0.95 });
  if (big) letter(gl, 'REWARD $$$', r.footer.x + r.footer.w / 2, r.footer.y + r.footer.h / 2 + 2, { size: r.footer.h * 0.7, font: 'Anton',
    fill: '#6B2A14', strokeW: 0, extrude: 0, shine: 0, tracking: 0.06, maxWidth: r.footer.w * 0.9 });
  ctx.restore();
  ctx.restore();
}

const SMALL = [
  [200, 330, -0.12], [880, 360, 0.1], [170, 1060, 0.08], [905, 1080, -0.09], [300, 1600, -0.05], [790, 1620, 0.07],
];

export function draw(g, t, F, P) {
  const { ctx } = g;
  const bo = boilOf(t);

  if (t < P.undefeatedT) {
    // ---------------- shot 1: the WANTED wall
    ctx.save();
    camera(ctx, { cx: 540, cy: 760, zoom: 1 + 0.07 * smooth(seg(t, P.thatT, P.undefeatedT)) });
    wall(ctx);
    const later = (P.beats || []).filter((b) => b >= P.worldsT - 0.05);
    SMALL.forEach(([x, y, rot], k) => {
      const t0 = later[k] ?? P.worldsT + 0.43 * k;
      const land = seg(t, t0 - 0.08, t0 + 0.14);
      poster(g, t, x, y, 330, 440, rot, 20 + k, land, false);
      const u = (t - t0) / 0.3;
      if (u >= 0 && u < 1) burst(ctx, x + 120, y - 190, 40 + 40 * u, { spikes: 8, seed: k, fill: '#FFE14D', lineW: 4, alpha: 1 - u });
    });
    const land = seg(t, P.thatT - 0.1, P.thatT + 0.16);
    poster(g, t, 540, 700, 640, 860, -0.03, 7, land, true);
    const du = (t - P.thatT) / 0.5;
    if (du > 0 && du < 1) {
      for (const sx of [-1, 1]) K.dustCloud(ctx, 540 + sx * 330, 1130, 90 + 60 * du, { seed: 3 + sx, grow: du, alpha: 1 - du, fill: '#D9B98A', shade: '#A8875A' });
    }
    ctx.restore();
    return;
  }

  // ---------------- shot 2: the hide-and-seek champion
  const champ = reached(t, P.championT);
  const cu = t - P.championT;
  K.skyGradient(ctx, W, H, [[0, '#6FC3F2'], [0.7, '#F7D28C'], [1, '#F3D9A4']]);
  if (champ) {
    ctx.save();
    ctx.globalAlpha = smooth(cu / 0.25) * 0.9;
    K.sunburst(ctx, 540, 900, { rays: 22, colors: ['#FFC928', '#FFE27A'], rot: t * 0.4, radius: 2000 });
    ctx.restore();
  }
  K.dunes(ctx, { seed: 4, y: 1330, amp: 110, w: W, h: H });
  if (!champ) {
    // he "hides" behind a cactus far too thin for him, trying to look casual
    const a = drawBinLaden(ctx, 'stand', { x: 540, y: 1560, scale: 1.0, expression: 'shifty', look: [Math.sin(t * 2.6) * 0.9, 0], t, boil: bo, tremble: 0.6 });
    K.cactus(ctx, 545, 1580, 960, { seed: 8, arms: 2, width: 64 });
    const qs = [P.undefeatedT + 0.15, P.undefeatedT + 0.4, P.undefeatedT + 0.62];
    qs.forEach((q0, k) => {
      const p = popIn(t, q0, 0.2);
      if (p.alpha > 0) letter(g, '?', [330, 760, 560][k], [470, 430, 330][k] + Math.sin(t * 5 + k) * 8, { size: 120 + 20 * k, fill: FILLS.white, scale: p.scale, alpha: p.alpha, rotate: [-0.2, 0.18, 0][k] });
    });
    if (t >= P.hideSeekT) {
      const ph = ((t - P.hideSeekT) * 1.6) % 1;
      K.sweatDrop(ctx, 600 + 18 * ph, 700 + 160 * ph, 34, { alpha: 1 - ph * 0.6 });
      K.sweatDrop(ctx, 486 - 14 * ph, 820 + 120 * ph, 26, { alpha: 1 - ph * 0.6 });
    }
    return;
  }
  // the podium and the trophy
  const pop = spring(cu / 0.5, 1.8, 5);
  ctx.fillStyle = '#E3262B';
  ctx.fillRect(330, 1520, 420, 420);
  ctx.fillStyle = '#9E1220';
  ctx.fillRect(330, 1520, 420, 26);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 8;
  ctx.strokeRect(330, 1520, 420, 420);
  letter(g, '1', 540, 1660, { size: 170, fill: FILLS.gold });
  K.cactus(ctx, 905, 1560, 520, { seed: 8, arms: 2, width: 52 });
  K.sweatDrop(ctx, 925, 1150 + 40 * ((t * 1.5) % 1), 26);
  drawBinLaden(ctx, 'holdTrophy', { x: 540, y: 1522, scale: 0.95, expression: 'smug', t, boil: bo,
    prop: (c, A) => {
      if (!A.trophy) return;
      const th = A.trophy.h * (0.4 + 0.6 * pop);
      const tr = K.trophy(c, A.trophy.x, A.trophy.y, th, { shine: (t * 0.8) % 1 });
      if (tr && tr.plaque) {
        const p = tr.plaque;
        letter({ ...g, ctx: c }, 'HIDE & SEEK', p.x + p.w / 2, p.y + p.h / 2 + 1, { size: p.h * 0.62, font: 'Anton', fill: '#3A2416', strokeW: 0, extrude: 0, shine: 0, maxWidth: p.w * 0.9 });
      }
    } });
  K.confetti(ctx, { seed: 9, t: cu + 0.4, n: 160, fall: 420, colors: ['#FFC928', '#1F5BD8', '#FFFFFF', '#4FB3FF', '#7CE38B'] });   // no red near his face
  if (cu < 0.35) burst(ctx, 540, 600, 200 + 500 * cu, { spikes: 18, seed: 2, fill: '#FFFFFF', lineW: 0, alpha: 0.8 * (1 - cu / 0.35) });
  K.sparkles(ctx, { seed: 12, t, cx: 540, cy: 560, spread: 380, n: 14, size: 34 });
}
