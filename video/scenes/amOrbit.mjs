// Low Earth orbit (the goofy victory tune has started). Deep space, the curve of the Earth across the
// bottom, a satellite drifting by; bin Laden floats curled up in zero-g, tumbling slowly, dizzy stars
// round his turban, his beard adrift. A green targeting HUD finds him on "located" (P.locatedT) and
// locks on at P.orbitT, tagging him LOW EARTH ORBIT.

import { drawBinLaden } from './lib/binladen.mjs';
import * as K from './lib/amkit.mjs';
import { letter, INK } from './lib/lettering.mjs';
import { W, H, seg, smooth, outCubic, boilOf, camera, reached, rrect } from './lib/amcam.mjs';

export const meta = { type: 'orbit', budgetMs: 300 };
export const defaults = { nameT: 36.37, locatedT: 37.43, lowT: 38.37, orbitT: 38.83 };

const HUD = '#5CFF9D';
const CX = 540, CY = 700;

function brackets(ctx, cx, cy, hw, hh, alpha) {
  const L = Math.min(hw, hh) * 0.42;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.lineCap = 'square';
  for (const [w, c] of [[16, 'rgba(92,255,157,0.25)'], [7, HUD]]) {
    ctx.lineWidth = w;
    ctx.strokeStyle = c;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const x = cx + sx * hw, y = cy + sy * hh;
      ctx.beginPath();
      ctx.moveTo(x, y - sy * L);
      ctx.lineTo(x, y);
      ctx.lineTo(x - sx * L, y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function hudTag(g, text, x, y, alpha) {
  if (alpha <= 0) return;
  const { ctx } = g;
  const w = text.length * 27 + 60, h = 74;
  ctx.save();
  ctx.globalAlpha *= alpha;
  rrect(ctx, x - w / 2, y - h / 2, w, h, 10);
  ctx.fillStyle = 'rgba(5,20,12,0.78)';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = HUD;
  ctx.stroke();
  ctx.restore();
  letter(g, text, x, y + 2, { size: 50, font: 'Anton', fill: HUD, strokeW: 0, extrude: 0, shine: 0, tracking: 0.08, alpha });
}

export function draw(g, t, F, P, S) {
  const { ctx } = g;
  const t0 = S ? S.t0 : P.nameT - 0.8;
  const u = t - t0;
  ctx.save();
  camera(ctx, { cx: CX, cy: CY, zoom: 1 + 0.06 * smooth(seg(t, t0, t0 + 4)) });
  ctx.fillStyle = '#05060F';
  ctx.fillRect(-100, -100, W + 200, H + 200);
  K.starfield(ctx, { seed: 5, n: 380, w: W, h: H, t, twinkle: 1 });
  K.earth(ctx, 540, 1380 + 1750, 1750, { rot: 0.6 + u * 0.015, t: u, atmosphere: 1.2 });
  K.satellite(ctx, 1180 - 55 * u, 300 + 8 * Math.sin(u), 0.75, { rot: -0.3 + 0.05 * u });
  // bin Laden, adrift
  const x = CX + 18 * Math.sin(u * 0.9), y = CY + 22 * Math.sin(u * 1.3);
  drawBinLaden(ctx, 'float', { x, y, anchor: 'pelvis', scale: 0.74, spin: -0.3 + 0.35 * Math.sin(u * 0.7), beardFloat: 1,
    expression: t < P.locatedT ? 'dizzy' : 'sad', stars: t < P.locatedT ? 3 : 0, t, boil: boilOf(t), look: [0.3, 0.2] });
  ctx.restore();

  // the targeting HUD
  if (reached(t, P.locatedT)) {
    const lu = t - P.locatedT;
    const lock = reached(t, P.orbitT);
    const conv = outCubic(lu / 0.45);
    let hw = 540 - (540 - 270) * conv, hh = 560 - (560 - 280) * conv;
    if (lock) { const k = outCubic((t - P.orbitT) / 0.12); hw -= 50 * k; hh -= 50 * k; }
    const blink = lock ? 1 : (Math.floor(lu * 6) % 2 === 0 || lu > 1.0 ? 1 : 0.35);
    // scan line and crosshair
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = HUD;
    ctx.lineWidth = 3;
    const sy = CY - hh + ((lu * 0.9) % 1) * 2 * hh;
    ctx.beginPath(); ctx.moveTo(CX - hw, sy); ctx.lineTo(CX + hw, sy); ctx.stroke();
    ctx.globalAlpha = 0.75;
    ctx.beginPath(); ctx.arc(CX, CY, 70, 0, Math.PI * 2); ctx.stroke();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      ctx.beginPath(); ctx.moveTo(CX + dx * 45, CY + dy * 45); ctx.lineTo(CX + dx * 110, CY + dy * 110); ctx.stroke();
    }
    ctx.restore();
    brackets(ctx, CX, CY, hw, hh, 1);
    hudTag(g, 'TARGET LOCATED', CX, CY - hh - 70, blink);
    if (lock) {
      const pu = (t - P.orbitT) / 0.6;
      if (pu < 1) K.shockRing(ctx, CX, CY, 120 + 420 * outCubic(pu), { width: 14 * (1 - pu) + 3, color: HUD, alpha: 1 - pu, outline: null });
      hudTag(g, 'LOW EARTH ORBIT', CX, CY + hh + 70, Math.min(1, (t - P.orbitT) / 0.1));
    }
  }
}
