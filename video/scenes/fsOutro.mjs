// fsOutro: the aftermath, shots S75-S79 (bars 118-125) of "Deku & Bakugo vs Levi, Mikasa & Naoya"
// (treatments/fight-vs.md). The dust of the finale settles and the low sun breaks through: everything is graded
// to a dusty gold, with god rays from the sun at screen-left, dust banks and motes, and the wind still blowing
// toward screen-left as in fsFinale.
//   S75 Levi on one knee in the rubble, out of gas, both blades snapped. A slow push in: he breathes in, lets it
//       out with his eyes shut, a last wisp sputters from his empty tank, and he looks up at the heroes off
//       screen-left: "...Tch. You win, brats."
//   S76 Mikasa sits against a rubble heap, her red scarf pulled up over her chin, and gives a small nod.
//   S77 Low on the ground where S74 left him: Naoya face-down in the dust, out cold, one hand still reaching past
//       Bakugo's swaying boots. Pebbles trickle off the crater lip on `debris`; his fingers twitch on "...ngh."
//   S78 Bakugo sways over him, chin up: "...Told ya. Easy." His knees go; on `thud` his knee hits the dirt as
//       Deku lunges in on a last flicker of Full Cowl and catches his arm. Deku laughs, hauls him up and slings
//       the arm over his own shoulders: they hold each other up, both wrecked.
//   S79 The final card: two black-and-white impact frames on `impact`, then both silhouettes against the huge
//       setting sun, Deku's fist going up as WINNER: DEKU & BAKUGO slams in. The card is held to the end and the
//       engine fades to black over the last second.
// Plan: tools/fight_plan.py (S75-S79); look: treatments/fight-vs.md; brief: treatments/fight-shots-brief.md.
// Pure: every frame is a function of (t, P, S); randomness comes from seeded hashes; all words via drawLines.

import * as FX from './lib/anime/fx.mjs';
import * as city from './lib/anime/city.mjs';
import * as K from './lib/amkit.mjs';
import { drawFighter, pose, lerpPose, reach, joints } from './lib/anime/fighters.mjs';
import {
  SW, SH, FPS, clamp, lerp, seg, smooth, outCubic, inOut, outBack, boilOf, reached, local, cue, drawLines,
} from './lib/anime/shotkit.mjs';

export const meta = { type: 'fight', budgetMs: 300 };
export const defaults = {};

const SHOTS = { S75: s75, S76: s76, S77: s77, S78: s78, S79: s79 };
export function draw(g, t, F, P, S) { const f = SHOTS[P.shot]; if (f) f(g, t, F, P, S); }

// ============================================================================================ helpers

const TAU = Math.PI * 2;
const H = K.hash01;
const CITY = 1;                                     // the fight's street (fsIntro's and fsFinale's seed)
const INK = '#0B0B12';
const PAPER = '#FFFFFF';
const SUN_P = 0.03;                                 // the sun's parallax depth in the street views
// costumes as fsFinale leaves them
const DEKU_X = { hood: 'down', mask: 'down', cape: 'shredded', dirt: 0.8, sweat: 0.5 };
const BAKU_X = { mask: true, gauntletR: 'broken', dirt: 0.8, sweat: 0.5 };
const NAOYA_X = { sleeves: 'torn', dirt: 0.65 };
// where S74 leaves them on the crater street (fighter plane): Bakugo's feet, and Naoya face-down past him
const BKP = [831, 911];
const NYP = [980, 835];

const fr = (t) => Math.floor(t * FPS + 0.5);
/** Frames since an event (0 on the event's own frame; negative before). */
const fIn = (t, t0) => (t0 === undefined ? -999 : fr(t) - fr(t0));
/** A cue's time, or a fallback when the plan has none. */
const at = (P, name, k, fb) => { const v = cue(P, name, k); return v === undefined ? fb : v; };
/** The time of a speaker's first line in this shot, or a fallback. */
const lineAt = (P, who, fb) => { for (const l of P.lines || []) if (l[1] === who) return l[0]; return fb; };
/** A view camera that puts fighter-plane point (x, y) at the frame centre. */
const camAt = (x, y, zoom = 1, rot = 0) => ({ x: x - SW / 2, y: y - SH / 2, zoom, rot });
const okP = (p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]);
const mixP = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
const mod = (a, m) => ((a % m) + m) % m;

/** Catmull-Rom through keyed values [[time, v1, v2, ...]], held at both ends. */
function keyed(keys, t) {
  const n = keys.length;
  if (t <= keys[0][0]) return keys[0].slice(1);
  if (t >= keys[n - 1][0]) return keys[n - 1].slice(1);
  let i = 0;
  while (i < n - 2 && t > keys[i + 1][0]) i++;
  const k0 = keys[Math.max(0, i - 1)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(n - 1, i + 2)];
  const span = k2[0] - k1[0];
  const u = span > 1e-9 ? (t - k1[0]) / span : 0, u2 = u * u, u3 = u2 * u;
  const out = [];
  for (let j = 1; j < k1.length; j++) {
    const p0 = k0[j], p1 = k1[j], p2 = k2[j], p3 = k3[j];
    out.push(0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (-p0 + 3 * p1 - 3 * p2 + p3) * u3));
  }
  return out;
}

/** Pose keyframes [[time, pose, ease?]]: each segment blends into the next key with that key's ease (default smooth). */
function poseAt(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [ta, pa] = keys[i], [tb, pb, e] = keys[i + 1];
    if (t < tb) return lerpPose(pa, pb, (e || smooth)((t - ta) / Math.max(1e-6, tb - ta)));
  }
  return keys[keys.length - 1][1];
}

/** The evening wind in gusts: [wx, wy] with |wx| ~ amp, blowing toward screen-left as in fsFinale (dir -1). */
function windAt(t, amp = 0.5, seed = 1, dir = -1, up = 0.06) {
  const g = 0.75 + 0.25 * Math.sin(t * 1.3 + seed) + 0.12 * Math.sin(t * 3.7 + seed * 2.1);
  return [dir * amp * g, -up - 0.05 * Math.sin(t * 2.1 + seed)];
}

/** Soft additive light (a radial glow) at (x, y). */
function glow(ctx, x, y, r, color, a) {
  if (a <= 0.003 || r <= 1 || !Number.isFinite(x) || !Number.isFinite(y)) return;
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

/** A full-frame vertical gradient filled with a blend mode. */
function gradeFill(ctx, mode, alpha, c0, c1, c2) {
  ctx.globalCompositeOperation = mode;
  ctx.globalAlpha = clamp(alpha);
  const g = ctx.createLinearGradient(0, 0, 0, SH);
  g.addColorStop(0, c0); g.addColorStop(0.55, c1); g.addColorStop(1, c2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, SW, SH);
}

/**
 * The aftermath's golden hour over the finished frame (screen space): a multiply / colour / soft-light grade that
 * turns the violet dusk to dusty gold, the low sun's bloom, slow god rays fanning from it and a dusty haze.
 */
function golden(ctx, t, { sun = [300, 160], amt = 1, rays = 0.7, haze = 0.6, hazeY = 760, seed = 1, bloom = 1, fan = [-0.3, 1.45], n = 9 } = {}) {
  const s = okP(sun) ? sun : [300, 160];
  ctx.save();
  if (amt > 0) {
    gradeFill(ctx, 'multiply', 0.42 * amt, '#FFE6B8', '#FFD898', '#FFC880');
    gradeFill(ctx, 'color', 0.22 * amt, '#E8A848', '#E09A38', '#C88030');
    gradeFill(ctx, 'soft-light', 0.42 * amt, '#FFCC70', '#FFB050', '#E09040');
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'screen';
  if (bloom > 0) {
    const b = ctx.createRadialGradient(s[0], s[1], 0, s[0], s[1], 1150);
    b.addColorStop(0, `rgba(255,214,140,${(0.42 * bloom).toFixed(3)})`);
    b.addColorStop(0.35, `rgba(255,172,92,${(0.15 * bloom).toFixed(3)})`);
    b.addColorStop(1, 'rgba(255,150,80,0)');
    ctx.fillStyle = b;
    ctx.fillRect(0, 0, SW, SH);
  }
  if (rays > 0) {                                    // god rays: thin wedges fanning from the sun over `fan` (rad)
    ctx.globalCompositeOperation = 'lighter';
    const L = 2700;
    const rg = ctx.createRadialGradient(s[0], s[1], 0, s[0], s[1], L);
    rg.addColorStop(0, `rgba(255,226,160,${(0.12 * rays).toFixed(3)})`);
    rg.addColorStop(0.45, `rgba(255,200,124,${(0.055 * rays).toFixed(3)})`);
    rg.addColorStop(1, 'rgba(255,190,110,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = fan[0] + (i / Math.max(1, n - 1)) * (fan[1] - fan[0]) + 0.05 * Math.sin(t * 0.35 + i * 1.9) + 0.14 * (H(seed, i, 1) - 0.5);
      const w = (0.016 + 0.036 * H(seed, i, 2)) * (0.75 + 0.25 * Math.sin(t * 0.8 + i));
      ctx.moveTo(s[0], s[1]);
      ctx.lineTo(s[0] + Math.cos(a - w) * L, s[1] + Math.sin(a - w) * L);
      ctx.lineTo(s[0] + Math.cos(a + w) * L, s[1] + Math.sin(a + w) * L);
      ctx.closePath();
    }
    ctx.fill();
  }
  if (haze > 0) {                                    // the dust hanging in the air, thickest just above the ground
    ctx.globalCompositeOperation = 'screen';
    const y0 = hazeY - 300;
    const hg = ctx.createLinearGradient(0, y0, 0, SH);
    hg.addColorStop(0, 'rgba(255,190,130,0)');
    hg.addColorStop(0.5, `rgba(255,186,124,${(0.2 * haze).toFixed(3)})`);
    hg.addColorStop(1, `rgba(214,150,110,${(0.1 * haze).toFixed(3)})`);
    ctx.fillStyle = hg;
    ctx.fillRect(0, y0, SW, SH - y0);
  }
  ctx.restore();
}

/** Golden dust motes drifting in the low sun (screen space, additive; closed form in t; wind < 0 = leftward). */
function motes(ctx, t, { n = 70, seed = 5, x = 0, y = 0, w = SW, h = SH, wind = -22, rise = 7, size = 1, alpha = 1, color = '#FFE3A6' } = {}) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = color;
  for (let i = 0; i < n; i++) {
    const vx = wind * (0.4 + 0.9 * H(seed, i, 1)), vy = -rise * (0.3 + H(seed, i, 2));
    const px = x + mod(H(seed, i, 3) * w + vx * t + 14 * Math.sin(t * (0.5 + 0.6 * H(seed, i, 4)) + i), w + 40) - 20;
    const py = y + mod(H(seed, i, 5) * h + vy * t + 10 * Math.sin(t * (0.4 + 0.5 * H(seed, i, 6)) + i * 1.7), h + 40) - 20;
    const tw = 0.4 + 0.6 * Math.sin(t * (1.5 + 2.5 * H(seed, i, 7)) + i * 2.1) ** 2;
    const r = size * (1.1 + 2.6 * H(seed, i, 8) ** 2);
    ctx.globalAlpha = alpha * tw * (0.25 + 0.5 * H(seed, i, 9));
    ctx.beginPath(); ctx.arc(px, py, r, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

/** Low drifting banks of dust (screen space): soft warm clouds hugging the ground line y, sliding with the wind. */
function dustBanks(ctx, t, { y = 900, n = 6, seed = 3, alpha = 0.3, speed = -26, rx = 460, ry = 110, color = '222,170,124' } = {}) {
  if (alpha <= 0.01) return;
  ctx.save();
  for (let i = 0; i < n; i++) {
    const span = SW + 2 * rx;
    const px = mod(H(seed, i, 1) * span + speed * (0.6 + 0.8 * H(seed, i, 2)) * t, span) - rx;
    const py = y + (H(seed, i, 3) - 0.5) * ry * 1.4 + 8 * Math.sin(t * 0.5 + i);
    const r = rx * (0.6 + 0.7 * H(seed, i, 4));
    const a = alpha * (0.5 + 0.5 * H(seed, i, 5));
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(1, ry / r);
    const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    gr.addColorStop(0, `rgba(${color},${a.toFixed(3)})`);
    gr.addColorStop(0.6, `rgba(${color},${(a * 0.45).toFixed(3)})`);
    gr.addColorStop(1, `rgba(${color},0)`);
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

/** Where the street views draw their sun, in screen coordinates. */
const sunOf = (V) => city.toScreen(V.cam, V.sun[0], V.sun[1], SUN_P);

/** A soft contact shadow on the ground (fighter plane). */
function shadow(ctx, x, y, rx, ry, a = 0.4) {
  if (!Number.isFinite(x) || !Number.isFinite(y) || rx <= 0 || ry <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  gr.addColorStop(0, `rgba(30,14,26,${a})`);
  gr.addColorStop(0.65, `rgba(30,14,26,${(a * 0.6).toFixed(3)})`);
  gr.addColorStop(1, 'rgba(30,14,26,0)');
  ctx.fillStyle = gr;
  ctx.beginPath(); ctx.arc(0, 0, rx, 0, TAU); ctx.fill();
  ctx.restore();
}

/** A few concrete chunks lying on the ground line y around x (fighter plane; s = size in px). */
function chunks(ctx, x, y, s, { n = 5, spread = 4, seed = 1 } = {}) {
  ctx.save();
  ctx.lineJoin = 'round';
  for (let i = 0; i < n; i++) {
    const cx = x + (H(seed, i, 1) - 0.5) * spread * s, r = s * (0.35 + 0.65 * H(seed, i, 2));
    const m = 5 + Math.floor(H(seed, i, 3) * 3), pts = [];
    for (let j = 0; j < m; j++) {
      const a = Math.PI + (j / (m - 1)) * Math.PI, rr = r * (0.7 + 0.45 * H(seed, i, 10 + j));
      pts.push([cx + Math.cos(a) * rr * 1.25, y + Math.sin(a) * rr * 0.9]);
    }
    ctx.fillStyle = '#2C2440';
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.5, s * 0.08);
    ctx.beginPath();
    ctx.moveTo(pts[0][0], y + s * 0.06);
    for (const p of pts) ctx.lineTo(p[0], p[1]);
    ctx.lineTo(pts[m - 1][0], y + s * 0.06);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = H(seed, i, 4) < 0.5 ? '#B07A6E' : '#8A6670';          // the sunlit facet (the sun is to the left)
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let j = 1; j <= Math.floor(m / 2); j++) ctx.lineTo(pts[j][0], pts[j][1]);
    ctx.lineTo(cx - r * 0.1, y - r * 0.25);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** A snapped blade fragment stuck in the dirt at (x, y), leaning by ang (rad), len px long; glints now and then. */
function bladeShard(ctx, t, x, y, len, ang, { seed = 1, glint = 1 } = {}) {
  const dx = Math.sin(ang), dy = -Math.cos(ang), nx = -dy, ny = dx, w = len * 0.11;
  const tip = [x + dx * len, y + dy * len];
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#C9D4DE';
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.5, len * 0.04);
  ctx.beginPath();
  ctx.moveTo(x - nx * w * 0.5, y - ny * w * 0.5);
  ctx.lineTo(x + nx * w * 0.5, y + ny * w * 0.5);
  ctx.lineTo(tip[0] + nx * w * 0.5 - dx * w * 0.9, tip[1] + ny * w * 0.5 - dy * w * 0.9);    // the chisel tip
  ctx.lineTo(tip[0] - nx * w * 0.5, tip[1] - ny * w * 0.5);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,248,230,0.85)';                          // the edge catching the sun
  ctx.lineWidth = Math.max(1, len * 0.025);
  ctx.beginPath();
  ctx.moveTo(x - nx * w * 0.32, y - ny * w * 0.32);
  ctx.lineTo(tip[0] - nx * w * 0.32, tip[1] - ny * w * 0.32);
  ctx.stroke();
  ctx.fillStyle = 'rgba(30,22,34,0.45)';                               // a little dirt heaped at the base
  ctx.beginPath(); ctx.ellipse(x, y + w * 0.2, w * 1.4, w * 0.45, 0, 0, TAU); ctx.fill();
  ctx.restore();
  const ph = mod(t * 0.6 + H(seed, 1, 1), 1);                           // a glint sliding up the edge every ~1.7 s
  if (glint > 0 && ph < 0.18) {
    const u = ph / 0.18;
    const p = mixP([x, y], tip, 0.2 + 0.7 * u);
    K.twinkle(ctx, p[0] - nx * w * 0.3, p[1] - ny * w * 0.3, len * 0.22 * Math.sin(Math.PI * u), { rot: 0.3, color: '#FFFFFF', glow: '#FFE3A6', alpha: glint });
  }
}

// ------------------------------------------------------------------------------- the pair holding each other up
// Side by side (Deku screen-left, Bakugo screen-right), Bakugo's left arm over Deku's shoulders with Deku holding
// that wrist at his own shoulder, Deku's left arm round Bakugo's back. Shared by the end of S78 and S79.
const BK_HOLD = pose('sway', { turn: 0.22, rot: -0.02, lean: 0.12, bend: 0.08, neck: 0.1, head: 0.06, headTurn: 0.25, lookX: 0.3,
  sR: 0.06, eR: 0.3, handR: 'open', handL: 'open', expr: 'smirk' });
const DK_HOLD = pose('sway', { turn: 0.25, rot: -0.03, lean: 0.06, bend: 0.04, neck: -0.02, head: -0.1, headTurn: 0.3, lookX: 0.3,
  sR: 0.1, eR: 0.4, handR: 'grip', handL: 'open', expr: 'smile' });
const HOLD_GAP = 0.8;                               // metres between their feet when side by side

/** Rig px per metre at a fighter scale (1000 rig units = 180 cm). */
const pxm = (s) => (s * 1000) / 1.8;

/**
 * IK targets of the hold, from the two body poses: Bakugo's left hand draped over Deku's right shoulder, Deku's
 * right hand on that wrist, Deku's left hand at Bakugo's right hip (behind his back).
 */
function holdTargets(dp, bp, dO, bO) {
  const JD = joints('deku', dp, dO), JB = joints('bakugo', bp, bO);
  if (!JD || !JB || !okP(JD.shoulderR) || !okP(JB.hipR)) return null;
  const hd = dO.scale * 1000;
  const bkHand = [JD.shoulderR[0] - 0.012 * hd, JD.shoulderR[1] + 0.045 * hd];
  return { bkHand, dkHandR: [bkHand[0] + 0.01 * hd, bkHand[1] + 0.03 * hd], dkHandL: [JB.hipR[0] + 0.005 * hd, JB.hipR[1] - 0.1 * hd] };
}

/**
 * Draw the pair: Deku, then Bakugo, then Deku's head and hands again on top (clipped), so Bakugo's arm runs behind
 * Deku's neck but over his shoulder, and Deku's arm runs behind Bakugo's back with his hand showing at the hip.
 * Returns {DA, BA} (anchors in the current transform).
 */
function drawPair(ctx, dp, bp, dO, bO) {
  const DA = drawFighter(ctx, 'deku', dp, dO);
  const BA = drawFighter(ctx, 'bakugo', bp, bO);
  if (DA && okP(DA.head) && Number.isFinite(DA.headR) && !dO.silhouette) {
    const hr = Math.max(2, 0.055 * dO.scale * 1000);
    ctx.save();
    ctx.beginPath();
    const R = DA.headR * 1.85;
    ctx.moveTo(DA.head[0] + R, DA.head[1] - 0.1 * DA.headR); ctx.arc(DA.head[0], DA.head[1] - 0.1 * DA.headR, R, 0, TAU);
    for (const h of [DA.handR, DA.handL]) if (okP(h)) { ctx.moveTo(h[0] + hr, h[1]); ctx.arc(h[0], h[1], hr, 0, TAU); }
    ctx.clip();
    drawFighter(ctx, 'deku', dp, dO);
    ctx.restore();
  }
  return { DA, BA };
}

// =============================================================================================== S75
// Levi kneels in front of a rubble heap on the right of the street, the sun low in his face. A slow push in from
// the kneeling figure (the far street and the sky behind) to his face: he breathes in, lets it out with his eyes
// shut (a last wisp sputters from his empty tank), then lifts his head toward the heroes off screen-left.
const LV = [1460, 760];                             // Levi's knee on the street (fighter plane)
const LV_CHEAT = 1.45;                              // drawn larger than the ground there: a longer lens
const LV_BASE = pose('kneelSpent');
const LV_IN = pose('kneelSpent', { lean: 0.26, bend: 0.18, neck: 0.12, head: 0.2, lookY: 0.25 });
const LV_OUT = pose('kneelSpent', { lean: 0.45, bend: 0.34, neck: 0.3, head: 0.45, lookY: 0.55 });
const LV_UP = pose('kneelSpent', { lean: 0.3, bend: 0.16, neck: 0.04, head: 0.0, headTurn: 0.62, lookX: 0.55, lookY: 0.02 });
const LV_END = pose('kneelSpent', { lean: 0.33, bend: 0.2, neck: 0.1, head: 0.1, headTurn: 0.55, lookX: 0.35, lookY: 0.15 });

function s75(g, t, F, P, S) {
  const { ctx } = g;
  const L = local(t, S);
  const bo = boilOf(t);
  const tl = lineAt(P, 'levi', S.t0 + 0.8);
  const k = inOut(L.k);
  const V = city.view(ctx, 'crater', { cam: camAt(lerp(1400, 1405, k), lerp(560, 570, k), lerp(1.85, 2.45, k)), t, seed: CITY });
  const sc = V.scaleAt(LV[1]) * LV_CHEAT, u = sc / 0.4;
  const keys = [[S.t0, LV_BASE], [tl - 0.42, LV_IN], [tl - 0.08, LV_OUT], [tl + 0.2, LV_UP], [S.t1 - 0.5, LV_END]];
  const ps = poseAt(keys, t);
  const ex = t < tl - 0.3 ? 'tired' : t < tl - 0.02 ? 'eyesShut' : t < tl + 0.6 ? 'annoyed' : 'neutral';

  ctx.save();
  V.apply(ctx);
  city.rubblePile(ctx, LV[0] - 40 * u, LV[0] + 300 * u, LV[1] - 14 * u, 112 * u, { seed: 75 });
  chunks(ctx, LV[0] + 190 * u, LV[1] - 10 * u, 26 * u, { n: 4, spread: 6, seed: 7 });
  shadow(ctx, LV[0] - 40 * u, LV[1] + 4 * u, 150 * u, 22 * u, 0.42);
  bladeShard(ctx, t, LV[0] - 160 * u, LV[1] + 6 * u, 56 * u, -0.42, { seed: 3 });
  const a = drawFighter(ctx, 'levi', ps, { x: LV[0], y: LV[1], scale: sc, facing: -1, t, boil: bo, wind: windAt(t, 0.5, 3), blades: 'broken', dirt: 0.5, sweat: 0.3, expression: ex });
  if (a && okP(a.nozzle)) {                          // the empty tank's last gasp
    FX.gasPuff(ctx, a.nozzle[0], a.nozzle[1], { t, t0: tl - 0.36, dir: -0.15, seed: 7, size: 0.38 * u, n: 5, dur: 0.6 });
  }
  bladeShard(ctx, t, LV[0] + 90 * u, LV[1] + 26 * u, 46 * u, 0.55, { seed: 4 });
  chunks(ctx, LV[0] - 80 * u, LV[1] + 34 * u, 18 * u, { n: 3, spread: 7, seed: 9 });
  ctx.restore();
  V.front(ctx);
  golden(ctx, t, { sun: sunOf(V), rays: 0.8, haze: 0.55, hazeY: V.toScreen(0, LV[1])[1] - 80, seed: 75 });
  dustBanks(ctx, t, { y: V.toScreen(0, LV[1] + 30)[1], n: 5, seed: 75, alpha: 0.22, rx: 520, ry: 120 });
  motes(ctx, t, { n: 80, seed: 75, alpha: 0.9 });
  drawLines(g, t, P, S, { levi: a ? V.toScreen(a.head[0], a.head[1]) : null }, { side: { levi: -1 } });
}

// =============================================================================================== S76
// Mikasa sits against a rubble heap on the left of the street, her scarf pulled up over her chin, her near
// forearm over her raised knee; a gust lifts the scarf's tails out over the heap behind her. A slow push in; she
// looks toward the heroes, then gives a small nod.
const MK = [420, 770];                              // Mikasa's seat on the street (fighter plane)
const MK_CHEAT = 1.6;
const MK_LOOK = pose('sitRest', { head: 0.1, neck: 0.2, headTurn: 0.45, lookX: 0.45, lookY: 0.12 });
const MK_NOD = pose('sitRest', { head: 0.46, neck: 0.34, headTurn: 0.42, lookX: 0.3, lookY: 0.5 });
const MK_BACK = pose('sitRest', { head: 0.06, neck: 0.18, headTurn: 0.44, lookX: 0.5, lookY: 0.08 });

function s76(g, t, F, P, S) {
  const { ctx } = g;
  const L = local(t, S);
  const bo = boilOf(t);
  const k = inOut(L.k);
  const V = city.view(ctx, 'crater', { cam: camAt(lerp(474, 492, k), lerp(561, 556, k), lerp(2.2, 2.42, k)), t, seed: CITY });
  const sc = V.scaleAt(MK[1]) * MK_CHEAT, u = sc / 0.45;
  const tn = S.t0 + 0.62;                            // the nod's low point
  let ps = poseAt([[S.t0, MK_LOOK], [tn - 0.3, MK_LOOK], [tn, MK_NOD, inOut], [tn + 0.36, MK_BACK, outCubic]], t);
  const ex = t > tn - 0.14 && t < tn + 0.14 ? 'neutral' : 'tired';
  const o = { x: MK[0], y: MK[1], scale: sc, facing: -1 };
  const J = joints('mikasa', ps, o);
  if (J && okP(J.kneeR)) ps = reach(ps, 'handR', [J.kneeR[0] - 0.05 * sc * 1000, J.kneeR[1] + 0.03 * sc * 1000], { who: 'mikasa', ...o });
  const back = J && okP(J.pelvis) ? J.pelvis[0] : MK[0] + 120 * u;

  ctx.save();
  V.apply(ctx);
  city.rubblePile(ctx, back - 70 * u, back + 330 * u, MK[1] + 4 * u, 250 * u, { seed: 76 });
  chunks(ctx, back + 250 * u, MK[1] - 4 * u, 26 * u, { n: 3, spread: 5, seed: 11 });
  shadow(ctx, back - 120 * u, MK[1] + 4 * u, 230 * u, 26 * u, 0.42);
  const a = drawFighter(ctx, 'mikasa', ps, { ...o, t, boil: bo, wind: windAt(t, 1.25, 6, 1, 0.62), scarfUp: true, dirt: 0.5, sweat: 0.3, expression: ex });
  chunks(ctx, MK[0] - 150 * u, MK[1] + 26 * u, 20 * u, { n: 4, spread: 8, seed: 12 });
  ctx.restore();
  V.front(ctx);
  golden(ctx, t, { sun: sunOf(V), rays: 0.7, haze: 0.5, hazeY: V.toScreen(0, MK[1])[1] - 120, seed: 76 });
  dustBanks(ctx, t, { y: V.toScreen(0, MK[1] + 20)[1], n: 5, seed: 76, alpha: 0.2, rx: 520, ry: 120, speed: 30 });
  motes(ctx, t, { n: 70, seed: 76, alpha: 0.85, wind: 30 });
  drawLines(g, t, P, S, { mikasa: a ? V.toScreen(a.head[0], a.head[1]) : null });
}

// =============================================================================================== S77
// Low on the ground where S74 left him: Naoya face-down in the dust, out cold, his near hand still stretched out
// past Bakugo's swaying boots (foreground right). On `debris` pebbles trickle off the crater lip behind his head;
// on his line his fingers curl and his head stirs, then he is still. He keeps his 24-fps step, even now.
const NY_BASE = pose('faceDown', { rot: 1.57, sL: -0.15, eL: 0.2, sR: 3.0, eR: 0.08, expr: 'out' });
const NY_TWITCH = pose('faceDown', { rot: 1.57, sL: -0.15, eL: 0.2, sR: 2.94, eR: 0.3, wR: -0.5, head: -0.12, handR: 'claw', expr: 'out' });
const BK_SWAY = pose('sway', { neck: 0.02, head: -0.05, headTurn: 0.4, lookX: 0.45, lookY: 0.04, lean: 0.1, bend: 0.06, expr: 'smirk' });
/** A foreground figure in shadow: every colour pulled toward a warm dark. */
const FG_SHADE = (hex) => K.mixHex(hex, '#24161E', 0.55);
/** Bakugo's sway (as in S74): a slow rock about the ankles and a drift of the feet. */
const bkSway = (t) => Math.sin((t - 195.2) * 3.1);

function naoyaDown(ctx, t, V, { twitch = 0 } = {}) {
  const tq = Math.floor(t * 24) / 24;
  const sN = V.scaleAt(NYP[1]);
  const ps = twitch > 0 ? lerpPose(NY_BASE, NY_TWITCH, twitch) : NY_BASE;
  shadow(ctx, NYP[0] - 520 * sN, NYP[1] + 2, 620 * sN, 50 * sN, 0.45);
  return drawFighter(ctx, 'naoya', ps, { x: NYP[0], y: NYP[1], scale: sN, facing: -1, t: tq, boil: Math.floor(tq * 12), wind: windAt(tq, 0.3, 7), expression: 'out', ...NAOYA_X });
}

function s77(g, t, F, P, S) {
  const { ctx } = g;
  const L = local(t, S);
  const bo = boilOf(t);
  const td = at(P, 'debris', 0, S.t0);
  const tl = lineAt(P, 'naoya', S.t0 + 0.4);
  const k = inOut(L.k);
  const V = city.view(ctx, 'crater', { cam: camAt(lerp(692, 680, k), lerp(787, 782, k), lerp(3.35, 3.6, k)), t, seed: CITY });
  const sB = V.scaleAt(BKP[1]);
  const tw = clamp((t - tl) / 0.12) * (1 - smooth(seg(t, tl + 0.25, tl + 0.6)));     // the twitch on his line
  const lip = [652, 790];                           // the crater's near lip, just behind his head and hand

  ctx.save();
  V.apply(ctx);
  chunks(ctx, NYP[0] - 430, NYP[1] + 10, 5, { n: 4, spread: 9, seed: 13 });
  const NA = naoyaDown(ctx, t, V, { twitch: tw });
  // the trickle off the lip, in front of him: pebbles bouncing down round his head and outstretched hand
  K.debris(ctx, { seed: 77, t, t0: td, x: lip[0], y: lip[1], n: 9, speed: 110, spread: 1.3, angle: Math.PI * 0.55, gravity: 520, size: 4.6,
    colors: ['#8A7480', '#4E4252'], ground: NYP[1] + 7, lineW: 1, spin: 6 });
  K.debris(ctx, { seed: 78, t, t0: td + 0.2, x: lip[0] + 34, y: lip[1] - 2, n: 6, speed: 90, spread: 1.0, angle: Math.PI * 0.52, gravity: 520, size: 3.2,
    colors: ['#9A8490', '#5A4C5E'], ground: NYP[1] + 9, lineW: 0.8, spin: 7 });
  const dd = t - (td + 0.3);
  if (dd > 0 && dd < 1.2) K.dustCloud(ctx, lip[0] + 6, NYP[1] + 6, 6 + 9 * outCubic(dd / 1.2), { seed: 77, t, grow: 0.4 + dd, alpha: 0.7 * (1 - dd / 1.2), fill: '#D2AE8E', shade: '#8E6E72', puffs: 6, lineW: 0.8 });
  // Bakugo's boots in the foreground, still swaying, in his own shadow so Naoya stays the subject
  const sw = bkSway(t);
  shadow(ctx, BKP[0] + 6 * sw, BKP[1] + 2, 70 * sB / 0.37, 12 * sB / 0.37, 0.4);
  drawFighter(ctx, 'bakugo', { ...BK_SWAY, rot: (BK_SWAY.rot || 0) + 0.045 * sw }, { x: BKP[0] + 6 * sw, y: BKP[1], scale: sB, facing: -1, t, boil: bo, wind: windAt(t, 0.5, 8), ...BAKU_X,
    expression: 'smirk', colors: FG_SHADE });
  chunks(ctx, BKP[0] - 120, BKP[1] + 18, 8, { n: 3, spread: 8, seed: 15 });
  ctx.restore();
  V.front(ctx);
  golden(ctx, t, { sun: sunOf(V), rays: 0.6, haze: 0.7, hazeY: V.toScreen(0, NYP[1])[1], seed: 77 });
  dustBanks(ctx, t, { y: V.toScreen(0, NYP[1] + 10)[1], n: 6, seed: 77, alpha: 0.28, rx: 480, ry: 90, speed: -34 });
  motes(ctx, t, { n: 70, seed: 77, alpha: 0.85, wind: -30 });
  drawLines(g, t, P, S, { naoya: NA ? V.toScreen(NA.head[0], NA.head[1]) : null }, { side: { naoya: -1 } });
}

// =============================================================================================== S78
// Bakugo sways where S74 left him, Naoya out cold in the dust behind, chin up: "...Told ya. Easy." His knees go,
// he pitches forward and his far arm flails toward screen-left; on `thud` his knee hits the dirt as Deku, lunging
// in on a last flicker of Full Cowl, catches that wrist. The camera eases out to the two-shot: Deku laughs, hauls
// him up and slings the arm over his own shoulders, and they stand holding each other up.
const BK_GIVE = pose('sway', { lean: 0.34, bend: 0.2, neck: 0.25, head: 0.3, hR: 0.6, kR: 1.25, aR: -0.3, hL: 0.5, kL: 1.15, aL: -0.3,
  sR: 0.3, eR: 0.4, handR: 'open', handL: 'open', expr: 'shocked' });
const BK_KNEE = pose('kneel', { lean: 0.42, bend: 0.22, neck: 0.25, head: 0.3, headTurn: 0.4, lookY: 0.3, sR: 0.35, eR: 0.5, handR: 'open', handL: 'open', expr: 'hurt' });
const BK_LOOK = pose('kneel', { lean: 0.3, bend: 0.14, neck: 0.04, head: -0.06, headTurn: 0.5, lookX: 0.6, lookY: -0.12, sR: 0.3, eR: 0.6, handR: 'open', handL: 'open', expr: 'angry' });
const DK_RUN = pose('stagger', { lean: 0.6, bend: 0.2, sR: 1.45, eR: 0.15, handR: 'open', expr: 'shocked' });
const DK_CATCH = pose('catchArm', { lean: 0.4, bend: 0.14, expr: 'determined' });
const DK_LAUGH = pose('catchArm', { lean: 0.2, bend: 0.06, neck: -0.12, head: -0.18, headTurn: 0.5, lookX: 0.4, lookY: -0.05, expr: 'smile' });

function s78(g, t, F, P, S) {
  const { ctx } = g;
  const bo = boilOf(t);
  const th = at(P, 'thud', 0, S.t0 + 1.6);
  const tGive = th - 0.42, tRun = th - 0.3;
  const tHaul = th + 0.55, tStood = S.t1 - 0.42;
  const hit = reached(t, th);
  const [cx, cy, z] = keyed([[S.t0, 846, 694, 2.0], [tGive, 838, 698, 2.1], [th, 790, 700, 2.0], [th + 0.8, 742, 688, 1.62], [S.t1, 738, 684, 1.7]], t);
  const V = city.view(ctx, 'crater', { cam: camAt(cx, cy, z), t, seed: CITY });
  const s = V.scaleAt(BKP[1]), m = pxm(s), hp = s * 1000;
  const w = windAt(t, 0.5, 8);

  // --- Bakugo: the sway, the buckle, the knee, the look up, the haul to his feet beside Deku
  const sway = bkSway(t) * (1 - smooth(seg(t, tGive, th)));
  const haul = smooth(seg(t, tHaul, tStood));
  const bx = BKP[0] + 6 * sway - 0.25 * m * haul;
  let bp = poseAt([[S.t0, BK_SWAY], [tGive, BK_SWAY], [th, BK_KNEE, (u) => u * u], [th + 0.3, BK_KNEE], [tHaul, BK_LOOK], [tStood, BK_HOLD]], t);
  bp = { ...bp, rot: (bp.rot || 0) + 0.045 * sway };
  const bO = { x: bx, y: BKP[1], scale: s, facing: -1, t, boil: bo, wind: w, ...BAKU_X,
    expression: t < tGive + 0.05 ? 'smirk' : t < th ? 'shocked' : t < th + 0.35 ? 'hurt' : t < tStood - 0.25 ? 'angry' : 'smirk' };

  // --- Deku: the lunge in from screen-left, the catch, the laugh, the step in to stand beside him
  const JB = joints('bakugo', bp, bO);
  const shL = JB && okP(JB.shoulderL) ? JB.shoulderL : [bx - 0.1 * m, BKP[1] - 1.3 * m];
  const clasp = [shL[0] - 0.42 * m, shL[1] + 0.18 * m];          // where his flung wrist is caught
  const dkCatch = clasp[0] - 0.82 * m;                           // Deku's feet for the catch
  const dkHold = bx - HOLD_GAP * m;
  const runU = clamp((t - tRun) / Math.max(0.05, th - tRun));
  const dx = !hit ? dkCatch - 1.5 * m * (1 - outCubic(runU)) : lerp(dkCatch, dkHold, haul);
  const laugh = smooth(seg(t, th + 0.35, th + 0.6));
  let dp = poseAt([[tRun, DK_RUN], [th, DK_CATCH, (u) => u], [th + 0.3, DK_CATCH], [th + 0.6, DK_LAUGH], [tHaul, DK_LAUGH], [tStood, DK_HOLD]], t);
  const bob = laugh * Math.sin((t - th) * 21) * (1 - 0.4 * haul);
  dp = { ...dp, head: (dp.head || 0) - 0.06 * bob, neck: (dp.neck || 0) - 0.03 * bob };
  const dO = { x: dx, y: BKP[1] + 4, scale: s, facing: 1, t, boil: bo, wind: w, ...DEKU_X,
    expression: !hit ? 'shocked' : laugh > 0.5 ? 'smile' : 'determined' };

  // --- the arms: Bakugo's flung wrist, caught at the clasp, then carried over Deku's shoulders
  const fling = smooth(seg(t, tGive + 0.06, th));
  const restL = [shL[0] - 0.05 * m, shL[1] + 0.6 * m];
  if (fling > 0) {
    const T = hit ? holdTargets(dp, bp, dO, bO) : null;
    const lift = T ? smooth(seg(t, tHaul - 0.1, tStood - 0.1)) : 0;
    // the wrist rises over Deku's head on its way to his far shoulder
    const over = T ? [lerp(clasp[0], T.bkHand[0], lift), lerp(clasp[1], T.bkHand[1], lift) - 0.32 * m * Math.sin(Math.PI * lift)] : clasp;
    bp = reach(bp, 'handL', mixP(restL, over, fling), { who: 'bakugo', ...bO, palm: true });
    if (hit) {
      dp = reach(dp, 'handR', T ? [lerp(over[0], T.dkHandR[0], lift), lerp(over[1], T.dkHandR[1], lift)] : clasp, { who: 'deku', ...dO, palm: true });
      if (T && haul > 0) {
        const JD = joints('deku', dp, dO);
        const rest = JD && okP(JD.hipL) ? [JD.hipL[0] + 0.02 * hp, JD.hipL[1] + 0.05 * hp] : T.dkHandL;
        dp = reach(dp, 'handL', mixP(rest, T.dkHandL, smooth(seg(t, tHaul + 0.2, tStood))), { who: 'deku', ...dO, palm: true });
      }
    }
  }

  ctx.save();
  V.apply(ctx);
  naoyaDown(ctx, t, V);
  chunks(ctx, BKP[0] + 300, BKP[1] - 26, 14, { n: 3, spread: 6, seed: 14 });
  shadow(ctx, bx - 0.1 * m, BKP[1] + 3, 0.5 * m, 0.08 * m, 0.42);
  let DA = null, BA = null;
  if (t >= tRun) {
    shadow(ctx, dx + 0.1 * m, BKP[1] + 6, 0.45 * m, 0.08 * m, 0.4 * clamp((t - tRun) / 0.15));
    if (!hit) {                                      // smear: two ghosts of the lunge
      for (const kf of [2, 1]) {
        const u2 = clamp((t - kf / FPS - tRun) / Math.max(0.05, th - tRun));
        if (u2 > 0) drawFighter(ctx, 'deku', dp, { ...dO, x: dkCatch - 1.5 * m * (1 - outCubic(u2)), alpha: 0.22 / kf, wind: [0, 0] });
      }
    }
    ({ DA, BA } = drawPair(ctx, dp, bp, dO, bO));
    const flick = (1 - smooth(seg(t, th + 0.05, th + 0.6))) * smooth(seg(t, tRun, tRun + 0.08));
    if (DA && flick > 0.01) {                        // the last flicker of Full Cowl that got him there
      const pts = [DA.head, DA.chest, DA.pelvis, DA.handR, DA.handL, DA.kneeR, DA.kneeL, DA.footR, DA.footL].filter(okP);
      FX.cowlLightning(ctx, pts, { t, seed: 78, level: 0.35, alpha: flick });
    }
    if (hit && DA && okP(DA.handR) && t - th < 0.3) {
      const dt = t - th;
      K.shockRing(ctx, DA.handR[0], DA.handR[1], (0.08 + 0.32 * outCubic(dt / 0.3)) * m, { width: 0.025 * m * (1 - dt / 0.3), color: '#FFF1D0', alpha: 1 - dt / 0.3, outline: null });
    }
  } else {
    BA = drawFighter(ctx, 'bakugo', bp, bO);
  }
  if (hit && BA) {                                   // his knee hits the dirt
    const dt = t - th;
    const kn = okP(BA.kneeR) ? BA.kneeR : [bx, BKP[1]];
    if (dt < 1.1) K.dustCloud(ctx, kn[0] + 0.05 * m, BKP[1] - 6, (0.14 + 0.2 * outCubic(dt / 0.6)) * m, { seed: 78, t, grow: 0.3 + dt * 1.6, alpha: 0.85 * (1 - dt / 1.1), fill: '#D2AE8E', shade: '#8E6E72', puffs: 8, lineW: 2 });
    K.debris(ctx, { seed: 79, t, t0: th, x: kn[0], y: BKP[1] - 6, n: 7, speed: 1.1 * m, spread: 1.6, angle: -Math.PI / 2, gravity: 5 * m, size: 0.016 * m, colors: ['#7A6670', '#4E4252'], ground: BKP[1] + 4, lineW: 1.2 });
  }
  ctx.restore();
  V.front(ctx);
  golden(ctx, t, { sun: sunOf(V), rays: 0.75, haze: 0.6, hazeY: V.toScreen(0, BKP[1])[1] - 60, seed: 78 });
  dustBanks(ctx, t, { y: V.toScreen(0, BKP[1] + 10)[1], n: 6, seed: 78, alpha: 0.22, rx: 500, ry: 110 });
  motes(ctx, t, { n: 80, seed: 78, alpha: 0.85 });
  drawLines(g, t, P, S, { bakugo: BA ? V.toScreen(BA.head[0], BA.head[1]) : null, deku: DA ? V.toScreen(DA.head[0], DA.head[1]) : null });
}

// =============================================================================================== S79
// The final card. On `impact` two black-and-white impact frames of the pair, then the reveal: both heroes as
// silhouettes on a rubble ridge against the huge setting sun, Bakugo's arm over Deku's shoulders, Deku's arm round
// his back. Deku's free fist goes up as the card slams in and Bakugo lifts his chin, unbothered; a slow push and
// rise, god rays, a lens flare and drifting embers to the engine's fade.
const HZ = 760;                                     // the horizon
const SUN79 = [960, 690];
const SUN_R = 150;
const RIDGE = 962;                                  // where the pair stand
const S79S = 0.45;                                  // their scale
const DUO = { dk: [960 - (HOLD_GAP * pxm(S79S)) / 2, RIDGE], bk: [960 + (HOLD_GAP * pxm(S79S)) / 2, RIDGE] };
const DK_FIST = pose('sway', { turn: 0.25, rot: -0.03, lean: 0.0, bend: 0.0, neck: -0.06, head: -0.12, headTurn: 0.3, lookX: 0.3,
  sR: 2.75, eR: 0.3, handR: 'fist', handL: 'open', expr: 'smile' });
const BK_CHIN = pose('sway', { turn: 0.22, rot: -0.03, lean: 0.06, bend: 0.03, neck: -0.04, head: -0.14, headTurn: 0.25, lookX: 0.3,
  sR: 0.06, eR: 0.3, handR: 'open', handL: 'open', expr: 'smirk' });

/** The far city against the sun: flat tower silhouettes (tops broken here and there), a gap left around the sun. */
function skyline79(ctx, { seed, base, h, fill, rimCol = null, lit = 0, gap = 230, slot = 120 }) {
  ctx.save();
  ctx.fillStyle = fill;
  ctx.beginPath();
  const towers = [];
  for (let x = -200, i = 0; x < SW + 200; i++) {
    const w = slot * (0.55 + 0.6 * H(seed, i, 1));
    const cxm = x + w / 2;
    const near = Math.abs(cxm - SUN79[0]) < gap;
    const hh = (near ? 0.25 : 1) * (h[0] + (h[1] - h[0]) * H(seed, i, 2)) * (0.9 + 0.2 * Math.min(1, Math.abs(cxm - SUN79[0]) / 900));
    const top = base - hh;
    towers.push([x, top, w, i]);
    ctx.moveTo(x, base + 400); ctx.lineTo(x, top);
    if (H(seed, i, 3) < 0.35) {                      // a broken top
      ctx.lineTo(x + w * 0.3, top + hh * 0.06); ctx.lineTo(x + w * 0.5, top - hh * 0.04); ctx.lineTo(x + w * 0.72, top + hh * 0.12);
    } else if (H(seed, i, 4) < 0.3) {               // a mast
      ctx.lineTo(x + w * 0.46, top); ctx.lineTo(x + w * 0.48, top - hh * 0.18); ctx.lineTo(x + w * 0.52, top - hh * 0.18); ctx.lineTo(x + w * 0.54, top);
    }
    ctx.lineTo(x + w, top); ctx.lineTo(x + w, base + 400); ctx.closePath();
    x += w + slot * 0.12 * H(seed, i, 5);
  }
  ctx.fill();
  if (rimCol) {                                      // a short hot rim at the top of each tower's sun-facing edge
    ctx.strokeStyle = rimCol;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (const [x, top, w] of towers) {
      const ex = x + w / 2 < SUN79[0] ? x + w : x;
      ctx.moveTo(ex, top + 2); ctx.lineTo(ex, top + 46);
    }
    ctx.stroke();
  }
  if (lit > 0) {                                     // a few lit windows
    ctx.fillStyle = '#FFC56A';
    for (const [x, top, w, i] of towers) {
      for (let r = 0; r < 8; r++) for (let c = 0; c < 3; c++) {
        if (H(seed, i * 31 + r, c + 7) > lit) continue;
        ctx.fillRect(x + w * (0.18 + 0.27 * c), top + 26 + r * 34, w * 0.12, 12);
      }
    }
  }
  ctx.restore();
}

/** The foreground ridge of rubble the pair stand on, as one dark silhouette with a hot rim along its crest. */
function ridge79(ctx, ink = '#160C18', rim = '#FFB866') {
  const pts = [];
  const n = 26;
  for (let i = 0; i <= n; i++) {
    const x = -60 + (i / n) * (SW + 120);
    const d = (x - SW / 2) / 760;
    const y = RIDGE + 6 + 150 * d * d + 26 * (H(79, i, 1) - 0.5) + (i % 3 === 0 ? -18 * H(79, i, 2) : 0);
    pts.push([x, y]);
  }
  ctx.save();
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.moveTo(-80, SH + 80);
  for (const p of pts) ctx.lineTo(p[0], p[1]);
  ctx.lineTo(SW + 80, SH + 80);
  ctx.closePath();
  ctx.fill();
  if (rim) {
    ctx.strokeStyle = rim;
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1] + 1) : ctx.moveTo(p[0], p[1] + 1)));
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.strokeStyle = ink;                            // bent rebar against the sky
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const [x0, dx, dy] of [[260, 40, -70], [330, -24, -54], [1500, 50, -64], [1600, -30, -90], [1690, 36, -46]]) {
    const y0 = pts[Math.max(0, Math.min(n, Math.round(((x0 + 60) / (SW + 120)) * n)))][1] + 4;
    ctx.moveTo(x0, y0); ctx.quadraticCurveTo(x0 + dx * 0.2, y0 + dy * 0.7, x0 + dx, y0 + dy);
  }
  ctx.stroke();
  ctx.restore();
}

/** The pair's poses at t: the hold, Deku's free fist going up from tf, Bakugo's chin lifting from tb. */
function duoPoses(t, tf, tb) {
  const fu = outBack(clamp((t - tf) / 0.2), 1.4);
  const bu = smooth(clamp((t - tb) / 0.3));
  let dp = fu > 0 ? lerpPose(DK_HOLD, DK_FIST, fu) : DK_HOLD;
  let bp = bu > 0 ? lerpPose(BK_HOLD, BK_CHIN, bu) : BK_HOLD;
  const sway = 0.012 * Math.sin(t * 1.4);
  dp = { ...dp, rot: dp.rot + sway };
  bp = { ...bp, rot: bp.rot + sway };
  const dO = { x: DUO.dk[0], y: DUO.dk[1], scale: S79S, facing: 1 };
  const bO = { x: DUO.bk[0], y: DUO.bk[1], scale: S79S, facing: -1 };
  const T = holdTargets(dp, bp, dO, bO);
  if (T) {
    bp = reach(bp, 'handL', T.bkHand, { who: 'bakugo', ...bO, palm: true });
    dp = reach(dp, 'handL', T.dkHandL, { who: 'deku', ...dO, palm: true });
    if (fu <= 0) dp = reach(dp, 'handR', T.dkHandR, { who: 'deku', ...dO, palm: true });
    else if (fu < 1) {                               // let go of the wrist on the way up
      const JD = joints('deku', dp, dO);
      if (JD && okP(JD.wristR)) dp = reach(dp, 'handR', mixP(T.dkHandR, JD.wristR, clamp(fu)), { who: 'deku', ...dO });
    }
  }
  return { dp, bp, dO, bO };
}

function drawDuo(ctx, t, D, { silhouette, rim = null, bo = 0 }) {
  const w = windAt(t, 0.7, 9);
  const go = (dx, dy, col) => {
    drawFighter(ctx, 'bakugo', D.bp, { ...D.bO, x: D.bO.x + dx, y: D.bO.y + dy, t, boil: bo, wind: w, silhouette: col, ...BAKU_X });
    drawFighter(ctx, 'deku', D.dp, { ...D.dO, x: D.dO.x + dx, y: D.dO.y + dy, t, boil: bo, wind: w, silhouette: col, ...DEKU_X });
  };
  if (rim) { go(-3, -3, rim); go(3, -3, rim); }
  go(0, 0, silhouette);
}

function s79(g, t, F, P, S) {
  const { ctx } = g;
  const L = local(t, S);
  const bo = boilOf(t);
  const ti = at(P, 'impact', 0, S.t0);
  const tc = lineAt(P, 'card', S.t0 + 0.2);
  const D = duoPoses(t, tc, tc + 0.5);
  const fi = fIn(t, ti);
  const mid = [SW / 2, RIDGE - 300];

  if (fi >= 0 && fi < 2) {                           // the impact frames: paper, speed lines, the pair in ink
    const neg = fi === 1;
    const paper = neg ? INK : PAPER, ink = neg ? PAPER : INK;
    ctx.save();
    ctx.fillStyle = paper;
    ctx.fillRect(-80, -80, SW + 160, SH + 160);
    K.impactLines(ctx, mid[0], mid[1], { n: 60, seed: 79 + fi * 3, color: ink, inner: 300, w: SW, h: SH, boil: fi });
    ridge79(ctx, ink, null);
    drawDuo(ctx, t, D, { silhouette: ink, bo });
    ctx.restore();
    return;
  }

  // the camera: a slow push and rise into the pair (parallax: the sky barely moves)
  const k = inOut(L.k);
  const zoom = lerp(1.0, 1.08, k), lift = lerp(0, -24, k);
  const layer = (p, fn) => {
    ctx.save();
    const zp = 1 + (zoom - 1) * p;
    ctx.translate(mid[0], mid[1] + lift * p);
    ctx.scale(zp, zp);
    ctx.translate(-mid[0], -mid[1]);
    fn();
    ctx.restore();
  };

  layer(0.25, () => {                               // the sky, the clouds and the sun
    const sk = ctx.createLinearGradient(0, -120, 0, HZ + 40);
    sk.addColorStop(0, '#24163F'); sk.addColorStop(0.3, '#4E2463'); sk.addColorStop(0.55, '#A8406A');
    sk.addColorStop(0.75, '#EE7A44'); sk.addColorStop(0.9, '#FFB25A'); sk.addColorStop(1, '#FFD98E');
    ctx.fillStyle = sk;
    ctx.fillRect(-200, -200, SW + 400, SH + 400);
    const cc = ['#57305F', '#91506E', '#FFB772'];
    city.cloudBank(ctx, 330 + 6 * Math.sin(t * 0.2), 300, 760, 74, 791, { sunX: SUN79[0], colors: cc });
    city.cloudBank(ctx, 1590 - 5 * Math.sin(t * 0.17), 270, 820, 84, 792, { sunX: SUN79[0], colors: cc });
    city.cloudBank(ctx, 1260, 470, 520, 40, 793, { sunX: SUN79[0], colors: cc, alpha: 0.9 });
    city.cloudBank(ctx, 640, 500, 460, 34, 794, { sunX: SUN79[0], colors: cc, alpha: 0.9 });
    city.sunDisc(ctx, SUN79[0], SUN79[1], SUN_R);
  });
  layer(0.4, () => {                                 // the far towers, hazy in the glare
    skyline79(ctx, { seed: 795, base: HZ + 10, h: [110, 300], fill: '#B9667A', gap: 220 });
    city.smokeColumn(ctx, 300, HZ - 140, { t, seed: 796, h: 600, w: 60, lean: 0.4, alpha: 0.7 });
    city.smokeColumn(ctx, 1660, HZ - 200, { t, seed: 797, h: 660, w: 66, lean: 0.35, alpha: 0.65 });
  });
  layer(0.6, () => {                                 // the near towers, dark with a hot rim
    skyline79(ctx, { seed: 798, base: HZ + 120, h: [230, 560], fill: '#2B1832', rimCol: 'rgba(255,176,96,0.7)', lit: 0.035, gap: 320, slot: 170 });
  });
  layer(0.75, () => {                                // the glare washing over the towers' feet
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const gg = ctx.createLinearGradient(0, HZ - 220, 0, HZ + 170);
    gg.addColorStop(0, 'rgba(255,170,96,0)'); gg.addColorStop(0.6, 'rgba(255,176,100,0.5)'); gg.addColorStop(1, 'rgba(255,150,90,0.18)');
    ctx.fillStyle = gg;
    ctx.fillRect(-200, HZ - 220, SW + 400, 390);
    ctx.restore();
  });
  // the sun's bloom and a full fan of god rays, behind the pair so their silhouettes stay solid
  const sunS = [SUN79[0], SUN79[1] + lift * 0.25];
  golden(ctx, t, { sun: sunS, amt: 0, rays: 1.1, haze: 0, seed: 79, bloom: 0.7, fan: [-Math.PI, Math.PI * 0.94], n: 18 });
  layer(1, () => {                                   // the ridge and the pair
    ridge79(ctx);
    drawDuo(ctx, t, D, { silhouette: '#120A14', rim: '#FFC27A', bo });
  });

  // in front: a little low dust, a soft lens flare off toward the upper right, embers
  golden(ctx, t, { sun: sunS, amt: 0, rays: 0, haze: 0.3, hazeY: 1000, seed: 79, bloom: 0 });
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const [u, r, col, a] of [[0.45, 30, '#FFB070', 0.1], [0.8, 56, '#FF8A5A', 0.07], [1.1, 20, '#FFE0A0', 0.12], [1.45, 84, '#E07AA0', 0.05]]) {
    const p = mixP(sunS, [1640, 150], u);
    ctx.fillStyle = FX.rgba(col, a * (0.85 + 0.15 * Math.sin(t * 2 + u * 5)));
    ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, TAU); ctx.fill();
  }
  ctx.restore();
  FX.embers(ctx, { t, seed: 79, n: 54, wind: -46, rise: 40, ash: 0.5, alpha: 0.9 });
  motes(ctx, t, { n: 60, seed: 79, alpha: 0.8 });
  if (fi >= 2 && fi < 8) FX.impactFlash(ctx, { t, t0: ti + 2 / FPS, color: '#FFE3A0', dur: 0.2, alpha: 0.85 });

  // the card, held once it has landed: its natural span would end ~1.4 s before the shot (and the film) does
  const settle = tc + 0.62;
  const tCard = t < settle ? t : settle + mod(t - settle, 0.5);
  drawLines(g, tCard, P, S, {}, { attackAt: { card: [SW / 2, 170] }, scale: 0.66 });
}
