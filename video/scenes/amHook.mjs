// The hook: a "WHO WOULD WIN?" VS card. A crackling diagonal divider splits the frame: All Might's
// blue side on top, bin Laden's dusty side below. Everything slams in on the opening hit (P.vsT); the
// name plates pop in as the narrator says them; "Let's break it down!" punches the camera in.

import { POSES, lerpPose, drawAllMight } from './lib/allmight.mjs';
import { drawBinLadenBust } from './lib/binladen.mjs';
import * as K from './lib/amkit.mjs';
import { letter, slamIn, popIn, burst, FILLS, INK } from './lib/lettering.mjs';
import { W, H, lerp, seg, outBack, outCubic, smooth, pulse, boilOf, camera, wash, rrect } from './lib/amcam.mjs';

export const meta = { type: 'hook', budgetMs: 250 };
export const defaults = { vsT: 0, couldT: 0.33, nameT: 2, letsT: 3.43, downT: 4.03, bellT: 4.63, beats: [] };

/** The divider's zigzag, left (y 1060) to right (y 880); re-rolled every 2 frames. */
function dividerPts(b) {
  const n = 13, pts = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const jag = i === 0 || i === n ? 0 : (K.hash01(11, i, b) - 0.5) * 64 + (i % 2 ? 18 : -18);
    pts.push([-40 + u * (W + 80), lerp(1060, 880, u) + jag]);
  }
  return pts;
}

function panelPath(ctx, pts, top) {
  ctx.beginPath();
  const yEdge = top ? -60 : H + 60;
  ctx.moveTo(-60, yEdge);
  ctx.lineTo(W + 60, yEdge);
  for (let i = pts.length - 1; i >= 0; i--) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

function plate(g, text, x, y, { fill, border, rot = 0, s = 1, alpha = 1, size = 46 }) {
  if (s <= 0.01) return;
  const { ctx } = g;
  const w = text.length * size * 0.52 + 70, h = size * 1.55;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(s, s);
  ctx.globalAlpha *= alpha;
  rrect(ctx, -w / 2 + 8, -h / 2 + 10, w, h, 14);
  ctx.fillStyle = 'rgba(11,11,18,0.55)';
  ctx.fill();
  rrect(ctx, -w / 2, -h / 2, w, h, 14);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = border;
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  rrect(ctx, -w / 2 - 4, -h / 2 - 4, w + 8, h + 8, 17);
  ctx.stroke();
  ctx.restore();
  letter(g, text, x, y + 2, { size, font: 'Anton', fill: '#FFFFFF', strokeW: 0.05, extrude: 0, shine: 0, tracking: 0.04, rotate: rot, scale: s, alpha });
}

export function draw(g, t, F, P) {
  const { ctx } = g;
  const b = boilOf(t, 15);
  const beat = pulse(t, P.beats, 0.14);
  const punch = outCubic(seg(t, P.letsT, P.letsT + 0.16));
  const pts = dividerPts(Math.floor(t * 15));

  ctx.save();
  camera(ctx, { cx: W / 2, cy: 960, zoom: 1 + 0.08 * punch });

  // ---- top panel: All Might's side
  ctx.save();
  panelPath(ctx, pts, true);
  ctx.clip();
  ctx.fillStyle = '#1F5BD8';
  ctx.fillRect(-60, -60, W + 120, 1200);
  K.sunburst(ctx, 330, 560, { rays: 22, colors: ['#1A50C8', '#2C6CEB'], rot: t * 0.22, radius: 1800 });
  const glow = ctx.createRadialGradient(330, 520, 40, 330, 520, 640);
  glow.addColorStop(0, `rgba(255,214,90,${0.55 + 0.25 * beat})`);
  glow.addColorStop(1, 'rgba(255,214,90,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-60, -60, W + 120, 1200);
  K.halftoneFill(ctx, 0, 0, W, 1100, { color: '#123A9A', amount: 0.32, cell: 18, key: 'hook-top' });
  K.sparkles(ctx, { seed: 4, t, cx: 330, cy: 560, spread: 520, n: 14, size: 26, color: '#FFFFFF', glow: '#FFE27A' });
  const inA = outBack(seg(t, P.vsT - 0.06, P.vsT + 0.24), 1.3);
  if (t < P.vsT + 0.45) K.speedStreaks(ctx, { angle: 0, n: 26, color: '#FFFFFF', alpha: 0.55 * (1 - seg(t, P.vsT + 0.15, P.vsT + 0.45)), seed: 5, t, w: W, h: 1100, thick: 7 });
  const amPose = lerpPose(POSES.hero, POSES.flex, smooth(seg(t, P.letsT, P.letsT + 0.2)));
  const am = drawAllMight(ctx, amPose, { x: lerp(-420, 330, inA), y: 1430, scale: 1.0, expression: 'grin', t, boil: boilOf(t),
    glowEyes: 0.25 + 0.5 * beat });
  if (am) {
    const ting = pulse(t, [P.vsT + 0.9, P.letsT + 0.25], 0.18);
    if (ting > 0.02) K.twinkle(ctx, am.mouth[0] + 34, am.mouth[1] - 6, 70 * ting, { rot: t * 2, alpha: ting });
  }
  ctx.restore();

  // ---- bottom panel: bin Laden's side
  ctx.save();
  panelPath(ctx, pts, false);
  ctx.clip();
  ctx.fillStyle = '#D9A55A';
  ctx.fillRect(-60, 800, W + 120, H);
  K.sunburst(ctx, 720, 1560, { rays: 20, colors: ['#C98B45', '#E2B36B'], rot: -t * 0.18, radius: 1600 });
  for (let i = 0; i < 6; i++) {
    const y = 1000 + i * 150 + Math.sin(t * 0.8 + i) * 20;
    const x = ((t * (40 + 12 * i) + i * 300) % (W + 600)) - 300;
    ctx.fillStyle = 'rgba(243,217,164,0.18)';
    ctx.beginPath();
    ctx.ellipse(x, y, 420, 46, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  K.halftoneFill(ctx, 0, 820, W, H - 820, { color: '#7A4E2A', amount: 0.3, cell: 18, key: 'hook-bottom' });
  const obIn = outBack(seg(t, P.vsT - 0.02, P.vsT + 0.3), 1.1);
  const scared = t >= P.letsT;
  const flinch = scared ? Math.exp(-(t - P.letsT) / 0.35) : 0;
  drawBinLadenBust(ctx, lerp(1500, 740, obIn) + 14 * flinch, 1935, 1.22, {
    expression: scared ? 'scared' : t >= P.nameT ? 'nervous' : 'shifty',
    look: scared ? [-0.4, -0.5] : [-0.7, -0.4 + 0.2 * Math.sin(t * 3)],
    sweat: t >= P.nameT ? 1 : 0, t, boil: boilOf(t), shrug: Math.max(flinch, scared ? 0.5 : 0),
  });
  ctx.restore();

  // ---- the divider: glow, gold edge, white-hot core
  const crack = Math.exp(-Math.max(0, t - P.vsT) / 0.25);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const stroke = (w, c) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.lineWidth = w; ctx.strokeStyle = c; ctx.stroke(); };
  stroke(54 + 40 * crack, `rgba(111,211,255,${0.25 + 0.3 * crack})`);
  stroke(30, INK);
  stroke(22, '#FFC928');
  stroke(9 + 6 * crack, '#FFFFFF');
  ctx.restore();

  // ---- VS
  const vs = slamIn(t, P.vsT - 0.05, { from: 3.2, shake: 18 });   // lands on frame 1, so frame 0 is never empty
  if (vs.alpha > 0) {
    const s = vs.scale * (1 + 0.06 * beat);
    burst(ctx, 540 + vs.dx, 968 + vs.dy, 190 * s, { spikes: 16, seed: 3 + (b % 3), fill: '#E3262B', lineW: 9, rot: t * 0.6 });
    burst(ctx, 540 + vs.dx, 968 + vs.dy, 140 * s, { spikes: 12, seed: 8 + (b % 3), fill: '#FFC928', lineW: 6, rot: -t * 0.9 });
    letter(g, 'VS', 540 + vs.dx, 972 + vs.dy, { size: 210, fill: FILLS.fire, outer: '#FFFFFF', scale: s, rotate: -0.08 + vs.rot, alpha: vs.alpha, jitter: 2, boil: b });
  }

  // ---- WHO WOULD WIN?
  const q = popIn(t, P.vsT - 0.03, 0.24);
  if (q.alpha > 0) {
    letter(g, 'WHO WOULD WIN?', 540, 172, { size: 132, fill: FILLS.gold, outer: '#FFFFFF', skew: -0.14, scale: q.scale * (1 + 0.025 * beat),
      alpha: q.alpha, wave: 5, wavePhase: t * 7, maxWidth: 1000, rotate: -0.03 });
  }

  // ---- name plates
  const pa = popIn(t, P.couldT + 0.5, 0.22);
  plate(g, 'PRIME ALL MIGHT', 770, 770, { fill: '#1F5BD8', border: '#FFC928', rot: -0.07, s: pa.scale, alpha: pa.alpha });
  const pb = popIn(t, P.nameT, 0.22);
  plate(g, 'OSAMA BIN LADEN', 300, 1118, { fill: '#9E1220', border: '#E2B36B', rot: -0.07, s: pb.scale, alpha: pb.alpha });

  ctx.restore();
  // the bell: a white glow builds into the cut
  wash(ctx, '#FFFFFF', 0.7 * smooth(seg(t, P.bellT - 0.16, P.bellT)));
}
