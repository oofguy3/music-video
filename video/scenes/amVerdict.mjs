// The verdict. All Might, triumphant from the knees up, winks and gives a thumbs up on a rotating gold
// sunburst while confetti falls. A bump on "The verdict?" (P.verdictT); on "wins" (P.winsT) a red
// ribbon swings in, ALL MIGHT WINS, and a K.O. burst pops; on "CLOSE" (P.closeT) a stamp slams down:
// NOT EVEN CLOSE. A tiny star twinkles in the sky behind him: bin Laden, still up there.

import { POSES, drawAllMight } from './lib/allmight.mjs';
import * as K from './lib/amkit.mjs';
import { letter, popIn, burst, ribbon, stamp, FILLS } from './lib/lettering.mjs';
import { W, H, seg, smooth, spring, pulse, boilOf, camera, reached, wash } from './lib/amcam.mjs';

export const meta = { type: 'verdict', budgetMs: 300 };
export const defaults = { verdictT: 39.77, winsT: 40.9, wasntT: 41.53, closeT: 42.2, endT: 44.5 };

export function draw(g, t, F, P, S) {
  const { ctx } = g;
  const t0 = S ? S.t0 : P.verdictT - 0.3;
  const bo = boilOf(t);
  const bump = Math.sin(Math.PI * seg(t, P.verdictT, P.verdictT + 0.28));
  ctx.save();
  camera(ctx, { cx: 540, cy: 900, zoom: 1.02 + 0.05 * bump + 0.03 * smooth(seg(t, t0, P.endT)) });
  ctx.fillStyle = '#FFC928';
  ctx.fillRect(-100, -100, W + 200, H + 200);
  K.sunburst(ctx, 540, 640, { rays: 26, colors: ['#FFB400', '#FFE27A'], rot: t * 0.3, radius: 2400 });
  K.halftoneFill(ctx, 0, 0, W, H, { color: '#E08A00', amount: 0.22, cell: 18, key: 'verdict' });
  const glow = ctx.createRadialGradient(540, 560, 60, 540, 560, 700);
  glow.addColorStop(0, 'rgba(255,255,255,0.75)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-100, -100, W + 200, 1500);
  // the callback: a tiny star twinkling high in the sky
  const tw = pulse(t, [P.closeT + 0.6, P.closeT + 1.5], 0.25);
  if (tw > 0.03) K.twinkle(ctx, 940, 150, 40 * tw + 6, { rot: t, alpha: Math.min(1, tw * 1.5) });
  K.sparkles(ctx, { seed: 21, t, cx: 540, cy: 700, spread: 520, n: 16, size: 32 });
  const a = drawAllMight(ctx, POSES.thumbsup, { x: 540, y: 1985, scale: 1.72, expression: 'smug', t, boil: bo, glowEyes: 0.4 });
  if (a) {
    const ting = pulse(t, [P.winsT + 0.2, P.closeT + 0.35], 0.22);
    if (ting > 0.02) K.twinkle(ctx, a.mouth[0] + 60, a.mouth[1] - 8, 120 * ting, { rot: t * 2, alpha: ting });
  }
  K.confetti(ctx, { seed: 31, t: t - t0 + 1.2, n: 170, fall: 360, colors: ['#1F5BD8', '#FFFFFF', '#4FB3FF', '#FFF3A0', '#7CE38B'] });
  ctx.restore();

  // ALL MIGHT WINS, K.O.
  if (reached(t, P.winsT)) {
    const sw = spring((t - P.winsT) / 0.7, 1.6, 4.5);
    const rot = (1 - sw) * -0.5;
    ctx.save();
    ctx.translate(540, 235);
    ctx.rotate(rot);
    ctx.scale(0.4 + 0.6 * Math.min(1.2, sw), 0.4 + 0.6 * Math.min(1.2, sw));
    ctx.translate(-540, -235);
    ribbon(ctx, 540, 235, 820, 150, { lineW: 8 });
    ctx.restore();
    letter(g, 'ALL MIGHT WINS', 540, 238, { size: 104, fill: FILLS.white, rotate: rot, scale: 0.4 + 0.6 * Math.min(1.2, sw), extrude: 0.05, maxWidth: 760 });
    const ko = popIn(t, P.winsT + 0.25, 0.22);
    if (ko.alpha > 0) {
      burst(ctx, 880, 520, 105 * ko.scale, { spikes: 14, seed: 5 + (bo % 2), fill: '#E3262B', lineW: 7, rot: t * 0.5 });
      letter(g, 'K.O.', 880, 524, { size: 92, fill: FILLS.gold, scale: ko.scale, alpha: ko.alpha, rotate: 0.12 });
    }
  }
  // NOT EVEN CLOSE
  if (reached(t, P.closeT)) {
    stamp(g, 'NOT EVEN CLOSE', 540, 1470, { size: 98, color: '#E3262B', rotate: -0.16, appear: smooth(seg(t, P.closeT, P.closeT + 0.12)), seed: 6 });
  }
  // fade out: fully black on the last frame
  wash(ctx, '#000000', smooth(seg(t, P.endT - 0.55, P.endT - 0.02)));
}
