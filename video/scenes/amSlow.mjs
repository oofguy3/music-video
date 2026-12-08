// Time stops. The world freezes and drains to a cold blue-grey duotone; every heartbeat (P.heartbeats)
// pulses the frame. Shot 1: bin Laden's frozen, terrified face, sweat hanging in mid-air. Shot 2
// (~P.heT): All Might, the only thing in full colour, begins the wind-up at P.windsT: an aura
// grows, wind spirals in, rocks rise, the ground cracks; his eyes flare on "Smash" (P.smashT).
// Shot 3 (P.lastT): an extreme close-up of his grin and glowing eye; a glint on "second" (P.secondT).

import { POSES, lerpPose, drawAllMight, drawAllMightHead } from './lib/allmight.mjs';
import { drawBinLadenHead, duotone } from './lib/binladen.mjs';
import * as K from './lib/amkit.mjs';
import { W, H, lerp, seg, smooth, outCubic, pulse, boilOf, camera, jitter, vignette, reached } from './lib/amcam.mjs';

export const meta = { type: 'slow', budgetMs: 300 };
export const defaults = { timeT: 25.77, slowsT: 26.77, downT: 27.8, heT: 28.5, windsT: 28.7, unitedT: 29.27, smashT: 30.1, lastT: 30.83, secondT: 31.8, endT: 32.97, heartbeats: [] };

const DUO = duotone('#1A2233', '#C9D3E6', '#5B6B85');
const NIGHT = '#1A2233', STEEL = '#5B6B85', FROST = '#C9D3E6';

function frozenWorld(ctx, t, rise) {
  K.skyGradient(ctx, W, H, [[0, '#0F1522'], [0.55, '#2A3550'], [1, '#4A5874']]);
  K.dunes(ctx, { seed: 2, y: 1200, amp: 110, colors: [['#3B4866', '#2A3550'], ['#4A5874', '#3B4866'], ['#5B6B85', '#4A5874'], ['#6E7E99', '#5B6B85']], w: W, h: H });
  // hanging dust and pebbles; after the wind-up starts the pebbles rise
  for (let i = 0; i < 70; i++) {
    const x = 1080 * K.hash01(91, i), y0 = 1920 * K.hash01(92, i);
    const y = y0 - 6 * Math.sin(t * 0.3 + i) - rise * 160 * K.hash01(93, i);
    ctx.fillStyle = `rgba(201,211,230,${0.25 + 0.4 * K.hash01(94, i)})`;
    ctx.beginPath();
    ctx.arc(x, y, 2 + 4 * K.hash01(95, i), 0, Math.PI * 2);
    ctx.fill();
  }
}

function heartbeatZoom(t, hb) { return 1 + 0.03 * pulse(t, hb, 0.16); }

export function draw(g, t, F, P) {
  const { ctx } = g;
  const hb = pulse(t, P.heartbeats, 0.16);
  const shot2 = t >= P.heT - 0.05, shot3 = t >= P.lastT;
  const frozenT = P.timeT;   // the world's clock stops

  if (!shot2) {
    // ---------------- shot 1: his frozen face
    const u = seg(t, P.timeT, P.heT);
    ctx.save();
    camera(ctx, { cx: 540, cy: 860, zoom: heartbeatZoom(t, P.heartbeats) * (1 + 0.12 * smooth(u)) });
    frozenWorld(ctx, t, 0);
    drawBinLadenHead(ctx, 540, 800, 300, { expression: 'scared', colors: DUO, t: frozenT, boil: 3, look: [0.25, -0.1], sweat: 0 });
    // sweat drops frozen in mid-air
    for (const [x, y, s, r] of [[860, 640, 46, 0.5], [930, 560, 30, 0.7], [200, 700, 38, -0.5], [150, 600, 24, -0.8], [800, 470, 22, 0.3]]) {
      K.sweatDrop(ctx, x + 3 * Math.sin(t * 0.4 + x), y + 4 * Math.sin(t * 0.35 + y), s, { rot: r, fill: FROST, hi: '#FFFFFF' });
    }
    ctx.restore();
  } else if (!shot3) {
    // ---------------- shot 2: the wind-up, in full colour
    const wind = smooth(seg(t, P.windsT, P.windsT + 0.75));
    const power = seg(t, P.windsT, P.lastT);
    const flare = reached(t, P.smashT) ? 0.6 + 0.4 * Math.exp(-(t - P.smashT) / 0.4) : 0;
    const [jx, jy] = jitter(t, 2 + 8 * power * power, 5);
    ctx.save();
    camera(ctx, { cx: 540, cy: 1100, zoom: heartbeatZoom(t, P.heartbeats) * (1.0 + 0.08 * smooth(seg(t, P.heT, P.lastT))), dx: jx, dy: jy });
    frozenWorld(ctx, t, power);
    // the aura behind him
    if (power > 0) {
      K.auraFlames(ctx, 560, 1040, 760 + 200 * power, 1300, { t, seed: 3, intensity: 0.35 + 0.65 * power + 0.3 * hb, colors: ['#FFC928', '#6FD3FF', '#FFFFFF'], blend: 'lighter', n: 26 });
    }
    // wind spiralling in
    ctx.lineCap = 'round';
    for (let i = 0; i < 14 && power > 0; i++) {
      const ph = (t * (0.8 + 0.3 * K.hash01(61, i)) + K.hash01(62, i)) % 1;
      const r = lerp(900, 260, ph);
      const a0 = K.hash01(63, i) * Math.PI * 2 + ph * 2.4;
      ctx.strokeStyle = `rgba(230,240,255,${0.55 * power * Math.sin(Math.PI * ph)})`;
      ctx.lineWidth = 5 + 6 * (1 - ph);
      ctx.beginPath();
      ctx.ellipse(560, 1050, r, r * 0.9, 0, a0, a0 + 0.9);
      ctx.stroke();
    }
    K.groundCracks(ctx, 560, 1575, 360, { seed: 4, grow: outCubic(power * 1.3), lip: 'rgba(200,215,240,0.5)' });
    // rocks lifting off the ground
    for (let i = 0; i < 9; i++) {
      const lift = smooth(seg(t, P.windsT + 0.12 * i, P.windsT + 1.6 + 0.12 * i));
      if (lift <= 0) continue;
      const x = 120 + 860 * K.hash01(71, i);
      K.rock(ctx, x, 1620 - lift * (200 + 400 * K.hash01(72, i)), 18 + 24 * K.hash01(73, i), { seed: 80 + i, rot: t * 0.6 + i, fill: STEEL, shade: NIGHT });
    }
    const pose = lerpPose(POSES.hero, POSES.windup, wind);
    drawAllMight(ctx, pose, { x: 560, y: 1580, scale: 1.05, expression: wind > 0.3 ? 'grit' : 'grin', t, boil: boilOf(t), glowEyes: Math.max(0.35 + 0.4 * power, flare) });
    ctx.restore();
  } else {
    // ---------------- shot 3: the eye
    const u = seg(t, P.lastT, P.endT);
    const [jx, jy] = jitter(t, 4 + 6 * u, 9);
    K.skyGradient(ctx, W, H, [[0, '#0B0F1A'], [1, '#2A3550']]);
    K.concentrationLines(ctx, { cx: 420, cy: 820, n: 140, inner: 380, outer: 2300, color: '#C9D3E6', alpha: 0.45, seed: 3, boil: Math.floor(t * 10) });
    K.auraFlames(ctx, 540, 1000, 1300, 1900, { t, seed: 5, intensity: 1.1 + 0.3 * hb, colors: ['#FFC928', '#6FD3FF', '#FFFFFF'], blend: 'lighter', n: 30 });
    ctx.save();
    camera(ctx, { cx: 540, cy: 760, zoom: heartbeatZoom(t, P.heartbeats), dx: jx, dy: jy });
    const r = lerp(330, 430, smooth(u));
    const h = drawAllMightHead(ctx, 600, 740, r, { expression: 'grit', glowEyes: 1, turn: 0.22, t, boil: boilOf(t), neck: 'bust' });
    if (h && reached(t, P.secondT - 0.05)) {
      const ting = Math.exp(-Math.max(0, t - P.secondT) / 0.28);
      K.twinkle(ctx, h.eyeR[0], h.eyeR[1], 170 * ting + 30, { rot: 0.3, alpha: Math.min(1, ting + 0.3) });
    }
    ctx.restore();
  }
  vignette(ctx, 0.55 + 0.25 * hb, { inner: 0.3, outer: 0.85 });
}
