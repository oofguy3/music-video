// The 'levi' and 'mikasa' fighters of the fight-vs video and their wire-grapple gear. These are OUR OWN
// original character designs (two officers of a fictional sky-patrol unit), drawn in code on the shared rig;
// the names are only the slot identifiers the shot plan uses. Nothing is traced or copied; no emblems.
//   'levi' (160 cm, the shortest): a compact, stern veteran. Short black hair, a sleek flat top with curtain
//     bangs parted in the middle (the parting shows as a small V of forehead); narrow steel-blue eyes, heavy
//     lids, faint tired lines; a dark-green shoulder mantle and short capelet with a brass clasp. Holds his
//     blades in a REVERSE grip.
//   'mikasa' (170 cm): calm and quick. Plum-black hair in a high ponytail with long side locks; violet-grey
//     eyes; a long red scarf wrapped at the throat, its two tails streaming as cloth (scarfUp pulls it up
//     over her chin). Holds her blades FORWARD; forearm-mounted lance launchers (spears) for one sequence.
//   Shared uniform: an ivory cropped field jacket with charcoal piping, a diagonal leather strap, black
//   gloves, charcoal trousers, black knee boots with steel toe caps.
//   Grapple rig (both): a broad leather belt with a brass cable reel on each hip (the wires leave there),
//   a gunmetal gas cylinder across the small of the back with a vent nozzle, slim blade holsters strapped to
//   the outer thighs, a trigger handle in each fist with a thin cable to its reel, and a long thin steel
//   blade (single-edged, chisel tip) on each handle.
//
// Options (drawFighter opts; a pose may carry the same keys as defaults, e.g. sitRest sets scarfUp):
//   blades = 'ok' | 'broken' | 'none' (both); bladeR / bladeL per side (broken = a snapped half-blade,
//     none = the bare handle). Handles and blades only show in 'fist' / 'grip' hands; handles = false hides them.
//   grip = 'reverse' | 'forward' (default: levi reverse, mikasa forward); gripR / gripL per side.
//   spears = true | 'empty' (lance launchers on both forearms; empty = fired tubes); spearR / spearL per side.
//   scarfUp = false | true (mikasa: the scarf pulled up over the chin and mouth); scarf = false hides it.
//   cape = true | false (levi's mantle and capelet).
// Extra anchors (canvas coordinates; absent when the part is not drawn):
//   wireR / wireL   where an ODM-style wire leaves the reel on each hip
//   nozzle          the gas vent at the back (gas puffs come out here)
//   bladeR / bladeL [base, tip] of each blade (slash trails, sparks, glints)
//   spearR / spearL the lance tips (or the empty tube mouths)
// Pose keys (besides the rig's): gaR / gaL = extra blade angle in the hand (rad, + = clockwise on screen when
//   facing +x; mirrors with facing like every pose angle). A pose may also carry blades, spears, scarfUp, handles.
// Expressions: levi: neutral (flat), annoyed ('tch'), focused, shout, hurt, eyesShut, smirk (+ determined,
//   shocked, smile, tired aliases); mikasa: neutral, determined, angry, hurt, tired (+ shout, focused, shocked, smile).
// Poses (both): odmSwing, odmLaunch, bladeStance, slashA, slashB, slashC, xSlash, spin (shots set rot),
//   bladeBlock, reload, kneelSpent, perch; mikasa: spearAim, sitRest.
// Registered with the rig on import; shots use fighters.mjs. Everything is a pure function of its arguments.

import { Path2D } from '../../../engine/canvas.mjs';
import {
  TAU, clamp, lerp, sstep, mid, hash01, hsgn, crClosed, lockPoly, dirA, nrmA,
  T_ROWS, scaleRows, solve, reachPose, registerDesign, scuffs, BASE,
} from './rig.mjs';

// ================================================================================================ helpers
const pth = (R, pts) => { const p = new Path2D(); crClosed(p, R.wob(pts)); return p; };
const nrm = (v) => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
const ax2 = (c, a, ka, b, kb) => [c[0] + a[0] * ka + b[0] * kb, c[1] + a[1] * ka + b[1] * kb];
export const pick = (...v) => { for (const x of v) if (x !== undefined && x !== null) return x; return undefined; };
const rot2 = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [v[0] * c - v[1] * s, v[0] * s + v[1] * c]; };

/** Ellipse outline: semi-axis ax along unit u, ay across it. */
export function ellPts(c, ax, ay, u, n = 14) {
  const w = [-u[1], u[0]], pts = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; pts.push([c[0] + u[0] * Math.cos(a) * ax + w[0] * Math.sin(a) * ay, c[1] + u[1] * Math.cos(a) * ax + w[1] * Math.sin(a) * ay]); }
  return pts;
}
/** Stadium outline from a to b with radius r. */
export function capsulePts(a, b, r, n = 5) {
  let d = [b[0] - a[0], b[1] - a[1]];
  d = Math.hypot(d[0], d[1]) < 1e-6 ? [1, 0] : nrm(d);
  const w = [-d[1], d[0]], pts = [];
  for (let i = 0; i <= n; i++) { const t = -Math.PI / 2 + (i / n) * Math.PI; pts.push(ax2(b, d, Math.cos(t) * r, w, Math.sin(t) * r)); }
  for (let i = 0; i <= n; i++) { const t = Math.PI / 2 + (i / n) * Math.PI; pts.push(ax2(a, d, Math.cos(t) * r, w, Math.sin(t) * r)); }
  return pts;
}
/** A thin ribbon along a polyline (cables, straps), half-width hw. */
export function ribbon(pts, hw) {
  const L = [], Rr = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const t = nrm([b[0] - a[0], b[1] - a[1]]), n = [-t[1], t[0]];
    L.push(ax2(pts[i], n, hw, n, 0)); Rr.push(ax2(pts[i], n, -hw, n, 0));
  }
  return [...L, ...Rr.reverse()];
}
/** A point on / off the torso in body coordinates (xb across to his left, zb forward) at spine height h. */
export function bodyPt(M, h, xb, zb) {
  const s = M.spine(h), th = s.th, x = xb * Math.cos(th) + zb * Math.sin(th);
  return { p: [s.x + s.lx * x, s.y + s.ly * x], depth: -xb * Math.sin(th) + zb * Math.cos(th), th, lat: [s.lx, s.ly], up: [s.ly, -s.lx] };
}

// a jagged tear in a costume, only for dirt > ~0.4
function tear(R, c, size, seed, C) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    const k = size * (i % 2 ? 0.3 + 0.25 * hash01(seed, i, 1) : 0.75 + 0.45 * hash01(seed, i, 2));
    pts.push([c[0] + Math.cos(a) * k * 1.3, c[1] + Math.sin(a) * k * 0.75]);
  }
  const p = R.poly(pts, C.tear);
  if (p) R.stroke(p, R.fw * 1.1);
}
/** Costume dirt for a part (call from its details): scuffs, then tears above dirt ~0.4. */
export function grime(K, R2, P, spots, size, seed) {
  if (!(K.dirt > 0.02) || !P) return;
  R2.ctx.save();
  R2.ctx.clip(P.path);
  spots.forEach((c, i) => scuffs(R2, c, size, K.dirt, seed + i * 13));
  if (K.dirt > 0.4) spots.slice(0, Math.ceil((K.dirt - 0.4) * 5)).forEach((c, i) => tear(R2, [c[0] + size * 0.3, c[1] - size * 0.2], size * 0.32 * K.dirt, seed + i * 7, K.C));
  R2.flush();
  R2.ctx.restore();
}
/** Smudges on a face (dirt 0..1). */
export function faceDirt(KH) {
  const d = clamp(KH.opts.dirt || 0, 0, 1);
  if (!(d > 0.05) || KH.rc < 18) return;
  const { R, C, S, r } = KH;
  R.flush();
  R.ctx.save();
  [[0.62, 0.62], [-0.55, -0.4], [-0.3, 0.95], [0.3, -0.62]].slice(0, 1 + Math.floor(d * 3)).forEach(([x, y], i) => {
    const c = S(x, y, 0.02), pts = [];
    for (let j = 0; j < 7; j++) { const a = (j / 7) * TAU, k = r * (0.07 + 0.05 * hash01(37, i, j)) * (0.6 + d * 0.6); pts.push([c[0] + Math.cos(a) * k * 1.4, c[1] + Math.sin(a) * k * 0.8]); }
    R.ctx.globalAlpha = 0.25 + 0.3 * d;
    R.blob(pts, C.dirt);
  });
  R.flush();
  R.ctx.restore();
}
/** Sweat drops on a face (0..1). */
export function sweatDrops(KH, amount) {
  if (!(amount > 0.05) || KH.rc < 20) return;
  const { R, C, S, r, fs } = KH;
  const spots = [[fs * 0.7, -0.3, 0.075], [-fs * 0.62, -0.4, 0.06], [fs * 0.8, 0.12, 0.05]];
  for (const [i, [x, y, s]] of spots.entries()) {
    if (i >= Math.ceil(amount * 3)) break;
    const c = S(x, y, 0.05), k = s * r;
    const p = R.blob([[c[0], c[1] - k * 1.5, 1], [c[0] + k * 0.75, c[1] + k * 0.1], [c[0] + k * 0.6, c[1] + k * 0.75], [c[0], c[1] + k], [c[0] - k * 0.6, c[1] + k * 0.75], [c[0] - k * 0.75, c[1] + k * 0.1]], C.sweat);
    R.stroke(p, KH.hfw * 1.1);
    R.blob([[c[0] - k * 0.32, c[1] - k * 0.1], [c[0] - k * 0.12, c[1] - k * 0.35], [c[0] - k * 0.1, c[1] + k * 0.25], [c[0] - k * 0.35, c[1] + k * 0.35]], C.white);
  }
}
/** Crease marks at the eye corners of a squeezed-shut face. */
export function squeezeMarks(KH, k = 1) {
  if (KH.rc < 22) return;
  const { R, S } = KH, es = KH.D.eye;
  for (const sd of [-1, 1]) {
    const x0 = sd * (es.x + es.w * 0.62), y0 = es.y + es.h * 0.05;
    R.ink([S(x0, y0 - 0.07 * k), S(x0 + sd * 0.09, y0 - 0.1 * k)], KH.hfw * 1.2, 0.2, 0.5);
    R.ink([S(x0 + sd * 0.01, y0 + 0.03), S(x0 + sd * 0.1, y0 + 0.06 * k)], KH.hfw * 1.2, 0.2, 0.5);
    R.ink([S(sd * (es.x - es.w * 0.5), y0 - 0.17), S(sd * (es.x - es.w * 0.62), y0 - 0.1)], KH.hfw, 0.3, 0.4);
  }
}
/** A forehead vein mark (anger), drawn over the hair like a manga symbol. Call from headExtras. */
export function veinMark(KH, amount) {
  if (!(amount > 0.2) || KH.rc < 24) return;
  const { C, S, r } = KH;
  const c = S(KH.fs * 0.5, -0.5, 0.14), k = r * 0.1;
  const strokes = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.6, d = [Math.cos(a), Math.sin(a)], n = [-d[1], d[0]];
    strokes.push([ax2(c, d, k * 0.35, n, k * 0.5), ax2(c, d, k * 0.8, n, 0), ax2(c, d, k * 0.35, n, -k * 0.5)]);
  }
  KH.group(KH.z + 0.07, 'vein').after = (R) => { for (const st of strokes) R.ink(st, KH.hiw * 1.3, 0.3, 0.3, C.vein); };
}

/**
 * A hair tail (ponytail) from a tie on the head, hanging under gravity and streaming with the wind.
 * spec: { a (deg around the head; mirrored to the back side), y (head-local), rel, len, w (head radii),
 *         lift (how far it rises from the tie), z (relative to the head), seed, tie (colour key), tieW }
 */
export function hairTail(KH, spec) {
  const { T, P3l, r, ns, t, C } = KH;
  const ang = KH.H.ang, wind = KH.wind;
  const q = P3l(ns * spec.a, spec.y, spec.rel ?? 0.05, false);
  const root = T(q[0], q[1]);
  const back = [ns * Math.cos(ang), ns * Math.sin(ang)], up = [Math.sin(ang), -Math.cos(ang)];
  const L = spec.len * r, W = spec.w * r, sd = spec.seed ?? 1;
  const wx = clamp(wind[0], -2.5, 2.5), wy = clamp(wind[1], -2.5, 2.5);
  const ws = Math.min(1, Math.hypot(wx, wy) * 0.9), wd = ws > 1e-3 ? nrm([wx, wy]) : [0, 1];
  const sway = (0.05 + 0.1 * ws) * (Math.sin(t * (2.1 + 2 * ws) + sd) + 0.5 * Math.sin(t * (3.7 + 2 * ws) + sd * 2.3));
  const lift = spec.lift ?? 0.2;
  const polys = [], spines = [];
  for (const [k, wk, lk, off] of [[0, 1, 1, 0], [1, 0.55, 0.8, 0.18]]) {
    if (k && spec.single) break;
    const s2 = sway * (1 + 0.6 * k) + (k ? 0.05 : 0);
    const R0 = ax2(root, back, off * W * 0.3, up, -off * W * 0.2);
    const P1 = ax2(R0, back, L * 0.26, up, L * lift);
    const free = [back[0] * L * 0.32 * (1 - ws), L * (0.96 - 0.15 * k) * (1 - ws)];
    const tip = [R0[0] + free[0] + wd[0] * L * 0.95 * ws * lk + s2 * L * (ws > 0.2 ? -wd[1] : 1), R0[1] + free[1] + wd[1] * L * 0.95 * ws * lk + s2 * L * (ws > 0.2 ? wd[0] : 0) * 0.6];
    const P2 = [lerp(P1[0], tip[0], 0.55) + back[0] * L * 0.12, lerp(P1[1], tip[1], 0.45) + L * 0.06 * (1 - ws)];
    polys.push(lockPoly(R0, P1, P2, tip, W * wk, 9, 0.75));
    spines.push([R0, P1, P2, tip]);
  }
  const g = KH.group(KH.z + (spec.z ?? -0.76), 'tail');
  KH.part(g, polys, {
    fill: C.hair, shade: C.hairShade, sh: 0.12 * r, rimW: 0.035 * r, rim: C.hairRim || C.hairHi,
    details: (R2) => {
      const [R0, P1, P2, tip] = spines[0];
      const bz = (u, o) => { const a = 1 - u; return [a * a * a * R0[0] + 3 * a * a * u * P1[0] + 3 * a * u * u * P2[0] + u * u * u * tip[0] + o[0], a * a * a * R0[1] + 3 * a * a * u * P1[1] + 3 * a * u * u * P2[1] + u * u * u * tip[1] + o[1]]; };
      for (const o of [[W * 0.12, 0], [-W * 0.1, W * 0.05]]) R2.ink([0.2, 0.45, 0.7, 0.88].map((u) => bz(u, o)), KH.hfw * 1.2, 0.3, 0.5, C.hairLine || C.ink);
      if (!R2.flat) R2.ink([0.12, 0.3, 0.46].map((u) => bz(u, [-W * 0.06 * KH.lx, -W * 0.08])), KH.hiw * 1.1, 0.4, 0.4, C.hairHi);
    },
  });
  if (spec.tie) {
    const tc = ax2(root, back, W * 0.12, up, 0);
    const p = ellPts(tc, W * 0.3, W * 0.55, nrm(ax2([0, 0], back, 1, up, 0.4)), 10);
    KH.part(KH.group(KH.z + (spec.z ?? -0.76) + 0.002, 'tie'), p, { fill: C[spec.tie], shade: C[spec.tie + 'Shade'] || C[spec.tie], sh: 0.04 * r, rimW: 0.015 * r });
  }
  return { root, tip: spines[0][3] };
}

// ================================================================================================ palettes
const TEAM_C = {
  coat: '#D9D3C5', coatShade: '#A59E90', coatLine: '#8B8478', piping: '#2E3039', pipingShade: '#1A1B21',
  trousers: '#3A3D48', trousersShade: '#23252D', boot: '#1F1E24', bootShade: '#0E0D11', bootCuff: '#34323A',
  toe: '#9DA8B4', toeShade: '#5E6874',
  leather: '#3A2E27', leatherShade: '#1F1814', holster: '#4A3B31', holsterShade: '#2A211B',
  brass: '#CC9C3E', brassShade: '#8E6623', brassHi: '#F6DC94',
  metal: '#6A747F', metalShade: '#3E4650', metalHi: '#D2DBE4', metalDark: '#2A3038',
  steel: '#E9F0F7', steelShade: '#AAB6C4', steelSpine: '#7C8898', glint: '#FFFFFF',
  spear: '#B8673C', spearShade: '#7A3F1F', spearBand: '#2A3038',
  glove: '#1F1E24', gloveShade: '#0D0C11', gloveLine: '#4A4852', cable: '#18171C',
  tear: '#15161B', vein: '#C8303A', suit: '#D9D3C5', suitShade: '#A59E90',
};

const KES_C = {
  ...TEAM_C,
  skin: '#F1D6C2', skinShade: '#C8A093', skinRim: '#FFEAD8', skinDeep: '#A57A70', underEye: '#D7B3A7',
  hair: '#17181C', hairShade: '#060709', hairHi: '#3D4350', hairRim: '#596170', hairLine: '#000000', brow: '#101114',
  eye: '#5E87AA', eyeDark: '#29415B', eyeLight: '#AACBE4', eyeLine: '#131E2A', eyeGlow: '#DDF2FF',
  cape: '#2F4A35', capeShade: '#1B2E20', capeInner: '#101C13', capeFold: '#28402D',
};

const WREN_C = {
  ...TEAM_C,
  skin: '#F3D5C1', skinShade: '#CB9D91', skinRim: '#FFEBD9', skinDeep: '#A8776F', blush: '#EE9A8C',
  hair: '#2B2030', hairShade: '#160F19', hairHi: '#64506C', hairRim: '#83688B', hairLine: '#0B070D', brow: '#251A2B',
  eye: '#7B70A0', eyeDark: '#3A3259', eyeLight: '#C3B9E2', eyeLine: '#150E22', eyeGlow: '#E6E0FF',
  scarf: '#C8202E', scarfShade: '#8C1420', scarfFold: '#A91B28', scarfInner: '#5C0B14', scarfStripe: '#E05561',
};

// ================================================================================================ gear
const GRIPPY = new Set(['fist', 'grip']);

// reel / tank / nozzle positions (figure coordinates), computed once per draw
function gear(K) {
  if (K._gear) return K._gear;
  const M = K.M, G = {};
  for (const [sd, sg] of [['R', -1], ['L', 1]]) {
    const s = M.sec(22);
    G['reel' + sd] = { ...bodyPt(M, 22, sg * (s.w + 18), 8), sg };
  }
  // two gas tanks angled at the back of the hips: tops in by the spine, bottoms out over the hips
  for (const [sd, sg] of [['R', -1], ['L', 1]]) {
    const top = bodyPt(M, 96, sg * 24, -(M.sec(96).db + 22)), bot = bodyPt(M, -16, sg * (M.sec(-16).w + 4), -(M.sec(-16).db + 18));
    G['tank' + sd] = { a: top.p, b: bot.p, depth: top.depth + bot.depth, top, r: 22 };
  }
  G.vent = bodyPt(M, 34, 0, -(M.sec(34).db + 30));
  K._gear = G;
  return G;
}

function teamGear(K) {
  if (!K.M) return;
  const G = gear(K), C = K.C;
  for (const sd of ['R', 'L']) {
    const rl = G['reel' + sd], th = rl.th, s = Math.abs(Math.sin(th)), c = Math.abs(Math.cos(th));
    const rr = 27, wd = 24, L = rl.lat, U = rl.up;
    const body = ellPts(ax2(rl.c = rl.p, L, 0, U, 0), rr * s + wd * c * 0.5 + 3, rr, L, 16);
    const faceVis = -rl.sg * Math.sin(th) > 0.08;
    const fc = ax2(rl.p, L, rl.sg * wd * 0.5 * c, U, 0);
    K.part(K.group(rl.depth > 0 ? 0.12 : -0.42, 'reel' + sd), body, {
      fill: C.metal, shade: C.metalShade, sh: 6, rimW: 2.5,
      details: (R2) => {
        if (faceVis) {
          const f = R2.blob(ellPts(fc, Math.max(rr * s * 0.86, 3), rr * 0.86, L, 14), C.brass);
          if (f) R2.stroke(f, R2.fw * 1.2);
          const hub = R2.blob(ellPts(fc, Math.max(rr * s * 0.3, 2), rr * 0.3, L, 8), C.brassShade);
          if (hub) R2.stroke(hub, R2.fw);
          for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.4; R2.ink([ax2(fc, L, Math.cos(a) * rr * s * 0.32, U, Math.sin(a) * rr * 0.32), ax2(fc, L, Math.cos(a) * rr * s * 0.8, U, Math.sin(a) * rr * 0.8)], R2.fw * 1.3, 0.1, 0.1); }
          R2.ink([ax2(fc, L, -rr * s * 0.5 * KH_lx(R2), U, rr * 0.55), ax2(fc, L, -rr * s * 0.7 * KH_lx(R2), U, rr * 0.1)], R2.iw * 0.8, 0.3, 0.3, C.brassHi);
        }
        R2.ink([ax2(rl.p, U, rr * 0.92, L, 0), ax2(rl.p, U, -rr * 0.92, L, 0)].map((q, i) => ax2(q, L, (i ? -1 : 1) * 0, U, 0)), R2.fw, 0.2, 0.2, C.metalDark);
      },
    });
    K.anchors['wire' + sd] = ax2(rl.p, U, rr * 0.7, L, rl.sg * wd * 0.2 * c);
  }
  // the two gas tanks (the nearer one drawn last), brass bands, a valve cap on top
  const nearR = G.tankR.depth >= G.tankL.depth;
  for (const sd of ['R', 'L']) {
    const T = G['tank' + sd], ta = T.a, tb = T.b, tr = T.r;
    const d = Math.hypot(tb[0] - ta[0], tb[1] - ta[1]) > 1 ? nrm([tb[0] - ta[0], tb[1] - ta[1]]) : [-T.top.up[0], -T.top.up[1]], w = [-d[1], d[0]];
    const z = -0.7 + ((sd === 'R') === nearR ? 0.004 : -0.004);
    K.part(K.group(z, 'tank' + sd), capsulePts(ta, tb, tr, 6), {
      fill: C.metal, shade: C.metalShade, sh: 7, rimW: 3,
      details: (R2) => {
        for (const u of [0.3, 0.74]) { const q = mid(ta, tb, u); R2.ink([ax2(q, w, -tr * 1.02, d, 0), ax2(q, w, tr * 1.02, d, 0)], R2.ow * 0.85, 0.05, 0.05, C.brass); }
        R2.ink([ax2(mid(ta, tb, 0.06), w, -tr * 0.5, d, 0), ax2(mid(ta, tb, 0.94), w, -tr * 0.5, d, 0)], R2.iw * 0.9, 0.3, 0.3, C.metalHi);
      },
    });
    K.part(K.group(z + 0.001, 'valve' + sd), capsulePts(ax2(ta, d, -tr * 0.6, w, 0), ax2(ta, d, -tr * 1.25, w, 0), tr * 0.42, 3), { fill: C.brass, shade: C.brassShade, sh: 3, rimW: 1.5 });
  }
  const V = G.vent, tr = 22;
  const back = [-V.lat[0] * Math.sin(V.th), -V.lat[1] * Math.sin(V.th)], down = [-V.up[0], -V.up[1]];
  const nb = ax2(V.p, down, tr * 0.4, back, 0), nt = ax2(nb, down, 18, back, 24);
  const nd = nrm([nt[0] - nb[0], nt[1] - nb[1]]), nw = [-nd[1], nd[0]];
  K.part(K.group(-0.72, 'nozzle'), [ax2(nb, nw, -9, nd, 0), ax2(nt, nw, -6, nd, 0), ax2(nt, nw, 6, nd, 0), ax2(nb, nw, 9, nd, 0)], { fill: C.metalShade, shade: C.metalDark, sh: 3, rimW: 1.5 });
  K.anchors.nozzle = nt;
}
const KH_lx = (R2) => (R2.light[0] < 0 ? -1 : 1);

// the trigger handle in a fist, its cable to the hip reel and the blade
function handleProp(K, side, Hd, HF) {
  if (!GRIPPY.has(Hd.kind)) return;
  const o = K.opts, p = K.p, C = K.C;
  if (pick(o.handles, p.handles, true) === false) return;
  const grip = pick(o['grip' + side], o.grip, p['grip' + side], p.grip, K.D.defaults?.grip, 'forward');
  const rev = grip === 'reverse';
  const state = pick(o['blade' + side], o.blades, p['blade' + side], p.blades, 'ok');
  const d = HF.d, n = HF.n, hs = Hd.hs;
  let ax = rev ? nrm(ax2([0, 0], d, -0.94, n, -0.34)) : nrm(ax2([0, 0], d, 0.3, n, 0.95));
  const ga = p['ga' + side] || 0;
  if (ga) ax = rot2(ax, ga);
  const g0 = HF.o;
  const pom = ax2(g0, ax, -40 * hs, d, 0), guard = ax2(g0, ax, 34 * hs, d, 0);
  const wv = [-ax[1], ax[0]];
  const z = HF.z;
  // the cable to the reel (thin, sagging), under the hand
  if (K.M) {
    const rl = gear(K)['reel' + side];
    const b = rl.p, dist = Math.hypot(b[0] - pom[0], b[1] - pom[1]);
    const c = [lerp(pom[0], b[0], 0.5), Math.max(pom[1], b[1]) + dist * 0.12 + 8];
    const pts = [];
    for (let i = 0; i <= 10; i++) { const t = i / 10, u = 1 - t; pts.push([u * u * pom[0] + 2 * u * t * c[0] + t * t * b[0], u * u * pom[1] + 2 * u * t * c[1] + t * t * b[1]]); }
    K.part(K.group(z - 0.03, 'cable' + side), ribbon(pts, 2.1), { fill: C.cable, noOutline: true });
  }
  // the blade: single-edged, a chisel tip on the spine side; broken = a snapped half
  if (state !== 'none') {
    const L = K.D.bladeLen || 400, base = ax2(guard, ax, 3, d, 0);
    let e = wv;
    const out = rev ? [-n[0], -n[1]] : d;
    if (e[0] * out[0] + e[1] * out[1] < 0) e = [-e[0], -e[1]];
    const B = (s, t2, sh) => { const q = ax2(base, ax, s, e, t2); if (sh) q.push(1); return q; };
    const broken = state === 'broken', Lb = broken ? L * 0.44 : L;
    let poly;
    if (broken) {
      const jag = [];
      for (let i = 0; i <= 5; i++) { const t2 = lerp(10, -9, i / 5); jag.push(B(Lb + (i % 2 ? -9 : 7) + 4 * hsgn(K.D.seed, i, side === 'R' ? 3 : 4), t2, 1)); }
      poly = [B(0, -9, 1), B(Lb, -9, 1), ...jag.slice(1), B(0, 11, 1)];
    } else poly = [B(0, -9, 1), B(L, -8.5, 1), B(L - 52, 10, 1), B(0, 11, 1)];
    const gB = K.group(z - 0.012, 'blade' + side);
    gB.ow = 0.62;
    K.part(gB, poly, {
      fill: C.steel, shade: C.steelShade, sh: 3.5, rimW: 1.5, rim: C.glint,
      details: (R2) => {
        R2.ink([B(8, -4.5), B(Lb - (broken ? 6 : 12), -4.2)], R2.fw * 1.3, 0.1, 0.4, C.steelSpine);
        if (!R2.flat) R2.ink([B(24, 6), B(Math.min(Lb - 20, L - 70), 5.5)], R2.iw * 1.2, 0.4, 0.6, C.glint);
      },
    });
    K.anchors['blade' + side] = [base, broken ? B(Lb, 0) : B(L, -8.5)];
  }
  // the handle: grip shaft through the fist, a guard plate at the blade end, a brass pommel cap
  const gH = K.group(z - 0.008, 'handle' + side);
  gH.ow = 0.7;
  K.part(gH, capsulePts(pom, guard, 9.5, 4), {
    fill: C.metal, shade: C.metalShade, sh: 3, rimW: 1.5,
    details: (R2) => { R2.ink([ax2(pom, wv, 3.5, ax, 6), ax2(guard, wv, 3.5, ax, -6)], R2.fw, 0.3, 0.3, C.metalHi); },
  });
  K.part(gH, [ax2(guard, wv, -15, ax, -3, 1), ax2(guard, wv, 15, ax, -3), ax2(guard, wv, 14, ax, 4), ax2(guard, wv, -14, ax, 4)].map((q) => [q[0], q[1], 1]), { fill: C.metalShade, shade: C.metalDark, sh: 2, rimW: 1 });
  K.part(gH, ellPts(ax2(pom, ax, -3, wv, 0), 8, 11, ax, 8), { fill: C.brass, shade: C.brassShade, sh: 3, rimW: 1.5 });
}

// lance launchers on the forearms (spears)
function spearProp(K, side, A, PF) {
  const st = pick(K.opts['spear' + side], K.opts.spears, K.p['spear' + side], K.p.spears, false);
  if (!st) return;
  const C = K.C, loaded = st !== 'empty';
  const g = K.group(PF.z + 0.012, 'spear' + side);
  const v0 = -33, u0 = 2, u1 = 168, rr = 13;
  K.part(g, [PF(u0, v0 - rr, 1), PF(u1, v0 - rr - 1, 1), PF(u1 + 5, v0), PF(u1, v0 + rr + 1, 1), PF(u0, v0 + rr, 1), PF(u0 - 7, v0)], {
    fill: C.metal, shade: C.metalShade, sh: 5, rimW: 2.5,
    details: (R2) => {
      R2.blob([PF(u1 - 16, v0 - rr - 1), PF(u1, v0 - rr - 1), PF(u1, v0 + rr + 1), PF(u1 - 16, v0 + rr + 1)], C.brass);
      R2.ink([PF(u0 + 10, v0 - rr * 0.45), PF(u1 - 20, v0 - rr * 0.45)], R2.iw * 0.8, 0.3, 0.3, C.metalHi);
      for (const u of [30, 118]) R2.ink([PF(u, v0 - rr - 3), PF(u, v0 + rr + 4)], R2.ow * 0.85, 0.05, 0.05, C.leather);
    },
  });
  // the straps around the forearm (over the sleeve, under the tube)
  const gs = K.group(PF.z + 0.011, 'spearStrap' + side);
  for (const u of [30, 118]) K.part(gs, [PF(u - 7, v0, 1), PF(u - 7, 30, 1), PF(u + 7, 30, 1), PF(u + 7, v0, 1)], { fill: C.leather, shade: C.leatherShade, sh: 3, rimW: 1 });
  if (loaded) {
    const head = [PF(u1 - 4, v0 - 9), PF(u1 + 24, v0 - 13), PF(u1 + 72, v0, 1), PF(u1 + 24, v0 + 13), PF(u1 - 4, v0 + 9)];
    K.part(g, head, {
      fill: C.spear, shade: C.spearShade, sh: 4, rimW: 2,
      details: (R2) => { R2.blob([PF(u1 + 8, v0 - 11), PF(u1 + 16, v0 - 12), PF(u1 + 16, v0 + 12), PF(u1 + 8, v0 + 11)], C.spearBand); R2.ink([PF(u1 + 28, v0 - 5), PF(u1 + 62, v0 - 1)], R2.iw * 0.8, 0.3, 0.5, C.brassHi); },
    });
  }
  K.anchors['spear' + side] = loaded ? PF(u1 + 72, v0) : PF(u1 + 5, v0);
}

// ================================================================================================ uniform
function teamTorso(K) {
  const { R, C, M } = K;
  const row = (h, n = 9) => Array.from({ length: n }, (_, i) => [h, lerp(-100, 100, i / (n - 1))]);
  const band = (h0, p0, h1, p1, wph, n = 6) => {
    const A = [], B = [];
    for (let i = 0; i <= n; i++) { const u = i / n, h = lerp(h0, h1, u), ph = lerp(p0, p1, u); A.push([h, ph - wph]); B.push([h, ph + wph]); }
    return pth(R, K.surfRegion(A, B, 1));
  };
  const trousers = pth(R, K.surfRegion(row(40), row(-40)));
  const belt = pth(R, K.surfRegion(row(66), row(34), 3));
  const hem = pth(R, K.surfRegion(row(78), row(66), 2));
  const placket = band(318, -12, 78, 14, 3.2);
  const strap = band(306, -62, 70, 64, 8.5, 8);
  const pocket = M.surf(232, 52).vis > 0.25 ? pth(R, K.surfRegion([[246, 34], [246, 68]], [[226, 36], [226, 66]], 2)) : null;
  const buckle = M.surf(50, 0).vis > 0.2 ? pth(R, [[64, -11, 1], [64, 11, 1], [36, 11, 1], [36, -11, 1]].map(([h, p2, s]) => [...M.surf(h, p2, 6).p, s])) : null;
  const ringP = M.surf(188, 2, 9);
  return {
    fill: C.coat, shade: C.coatShade, sh: 34, rimW: 6,
    paint: (R2, mode) => {
      const ctx = R2.ctx, lit = mode === 'lit';
      ctx.fillStyle = lit ? C.coat : C.coatShade; ctx.fillRect(-1e4, -1e4, 2e4, 2e4);
      ctx.fillStyle = lit ? C.trousers : C.trousersShade; ctx.fill(trousers);
      ctx.fillStyle = lit ? C.piping : C.pipingShade; ctx.fill(hem); ctx.fill(placket); if (pocket) ctx.fill(pocket);
      ctx.fillStyle = lit ? C.leather : C.leatherShade; ctx.fill(belt); ctx.fill(strap);
      if (buckle) { ctx.fillStyle = lit ? C.brass : C.brassShade; ctx.fill(buckle); }
    },
    details: (R2, P) => {
      const ctx = R2.ctx;
      R2.flush();
      ctx.strokeStyle = C.ink; ctx.lineWidth = R2.fw * 1.4;
      for (const p of [belt, strap, hem]) ctx.stroke(p);
      if (buckle) ctx.stroke(buckle);
      if (pocket) ctx.stroke(pocket);
      if (ringP.vis > 0.2) {
        const c = ringP.p, rr = 11;
        const pr = R2.blob(Array.from({ length: 10 }, (_, i) => [c[0] + Math.cos((i / 10) * TAU) * rr, c[1] + Math.sin((i / 10) * TAU) * rr * 0.85]), C.brass);
        if (pr) R2.stroke(pr, R2.fw * 1.3);
        R2.blob(Array.from({ length: 8 }, (_, i) => [c[0] + Math.cos((i / 8) * TAU) * rr * 0.45, c[1] + Math.sin((i / 8) * TAU) * rr * 0.4]), C.leatherShade);
      }
      for (const sg of [-1, 1]) for (const run of K.surfLine([[214, sg * 64], [196, sg * 44], [188, sg * 24], [192, sg * 8]], 1)) R2.ink(run, R2.iw * 0.6, 0.2, 0.4, C.coatLine);
      for (const run of K.surfLine([[132, -40], [118, -20], [112, 0]], 1)) R2.ink(run, R2.iw * 0.55, 0.3, 0.4, C.coatLine);
      grime(K, R2, P, [M.surf(150, -30).p, M.surf(96, 34).p, M.surf(236, 14).p], 46, 101);
    },
  };
}

function teamArm(K, side, A) {
  const { C } = K;
  const FF = A.FF, FU = A.FU;
  const upperDeco = (R2) => {
    R2.ink([FU(18, -38), FU(10, 0), FU(18, 38)], R2.iw * 0.7, 0.3, 0.3, C.coatLine);
    R2.ink([FU(150, 22), FU(172, 14), FU(186, 22)], R2.iw * 0.6, 0.3, 0.3, C.coatLine);
  };
  const foreDeco = (R2, P) => {
    if (!P) return;
    R2.ctx.save(); R2.ctx.clip(P.path);
    R2.blob([FF(126, -44), FF(158, -44), FF(158, 44), FF(126, 44)], C.piping);
    R2.flush(); R2.ctx.restore();
    R2.ink([FF(126, -30), FF(124, 0), FF(126, 30)], R2.fw * 1.2, 0.2, 0.2);
    R2.ink([FF(60, 18), FF(96, 16)], R2.iw * 0.55, 0.3, 0.4, C.coatLine);
    grime(K, R2, P, [FU(110, 0)], 30, 200 + (side === 'R' ? 0 : 50));
  };
  return {
    upper: { fill: C.coat, shade: C.coatShade }, fore: { fill: C.coat, shade: C.coatShade },
    detailsU: (R2) => upperDeco(R2),
    details: (R2, A2, P) => { foreDeco(R2, P); if (A.gU === A.gF) upperDeco(R2); },
  };
}

function holster(K, side, LL) {
  const { C, p } = K;
  const { FT, lv } = LL;
  const out = side === 'R' ? -1 : 1;
  const vc = lerp(out * 64, -14, lv);
  const g = K.group(p['zl' + side] + (side === 'R' ? 0.012 : -0.012), 'bladeBox' + side);
  // a box case for spare blades: square top with a lid band and blade hilts, the bottom slightly tapered
  const box = [FT(26, vc - 22, 1), FT(26, vc + 22, 1), FT(200, vc + 18, 1), FT(212, vc + 12, 1), FT(212, vc - 15, 1), FT(200, vc - 20, 1)];
  K.part(g, box, {
    fill: C.holster, shade: C.holsterShade, sh: 7, rimW: 2.5,
    details: (R2) => {
      for (const dv of [-12, -4, 4, 12]) R2.blob([FT(10, vc + dv - 3.2), FT(10, vc + dv + 3.2), FT(28, vc + dv + 3.2), FT(28, vc + dv - 3.2)], C.steelShade);
      const lid = R2.blob([FT(26, vc - 23), FT(26, vc + 23), FT(48, vc + 22.5), FT(48, vc - 22.5)], C.metal);
      if (lid) R2.stroke(lid, R2.fw * 1.2);
      R2.ink([FT(60, vc), FT(192, vc - 1)], R2.fw * 1.1, 0.3, 0.3, C.holsterShade);
      R2.ink([FT(64, vc - 15), FT(188, vc - 13)], R2.fw, 0.3, 0.3, C.brassShade);
      R2.blob([FT(194, vc - 17), FT(194, vc + 16), FT(210, vc + 11), FT(210, vc - 14)], C.metal);
    },
  });
}

function teamLeg(K, side, LL) {
  const { C } = K;
  holster(K, side, LL);
  return {
    fill: C.trousers, shade: C.trousersShade,
    details: (R2, LL2, P) => {
      const { FT, FS, lv } = LL2;
      const hw = (u) => lerp(52, 40, u / 250) * lerp(1, 0.95, lv);
      for (const u of [62, 172]) R2.ink([FT(u, -hw(u) - 2), FT(u + 3, 0), FT(u, hw(u) + 2)], R2.ow * 0.95, 0.05, 0.05, C.leather);
      R2.ink([FS(-10, -14), FS(6, 0), FS(-10, 14)], R2.iw * 0.5, 0.3, 0.3, C.trousersShade);
      grime(K, R2, P, [FT(120, -10), FS(10, 0)], 36, 300 + (side === 'R' ? 0 : 40));
    },
    boot: {
      top: 30, fill: C.boot, shade: C.bootShade, sole: C.leatherShade,
      details: (R2, LL2, FF, sv) => {
        const FS = LL2.FS;
        const cuff = R2.blob([FS(28, -36), FS(56, -34), FS(56, 34), FS(28, 36)], C.bootCuff);
        if (cuff) R2.stroke(cuff, R2.fw * 1.1);
        const cap = R2.blob([FF(lerp(10, 6, sv), lerp(-28, 64, sv)), FF(lerp(30, 26, sv), lerp(-32, 66, sv)), FF(lerp(40, 38, sv), lerp(0, 98, sv)), FF(lerp(34, 26, sv), lerp(28, 110, sv)), FF(lerp(12, 8, sv), lerp(26, 98, sv))], C.toe);
        if (cap) R2.stroke(cap, R2.fw * 1.1);
        R2.ink([FF(lerp(14, 10, sv), lerp(-14, 74, sv)), FF(lerp(20, 16, sv), lerp(4, 92, sv))], R2.iw * 0.8, 0.3, 0.3, C.metalHi);
      },
    },
  };
}

// the stand collar (under the mantle / the scarf)
function standCollar(K) {
  const { C, M } = K;
  const top = [], bot = [];
  for (let i = 0; i <= 8; i++) {
    const ph = lerp(-100, 100, i / 8);
    top.push(M.surf(346, ph, 9, true).p);
    bot.push(M.surf(304 - 8 * Math.cos(ph * Math.PI / 180), ph, 11, true).p);
  }
  K.part(K.group(0.04, 'collar'), [...top, ...bot.slice().reverse()], {
    fill: C.coat, shade: C.coatShade, sh: 8, rimW: 3,
    details: (R2) => { R2.ink(top.map((q) => [q[0], q[1] + 5]), R2.iw * 1.2, 0.15, 0.15, C.piping); },
  });
}

function teamBust(K, KB) {
  const { C } = K, { B, r } = KB;
  const pts = [B(-0.55, 1.62), B(-1.6, 1.9), B(-2.6, 2.28), B(-3.12, 2.95), B(-3.32, 6.5), B(3.32, 6.5), B(3.12, 2.95), B(2.6, 2.28), B(1.6, 1.9), B(0.55, 1.62)];
  K.part(K.group(0, 'bust'), pts, {
    fill: C.coat, shade: C.coatShade, sh: 0.3 * r, rimW: 0.05 * r,
    details: (R2, P) => {
      R2.ctx.save(); R2.ctx.clip(P.path);
      const a = B(-2.4, 2.25), b = B(1.9, 6.6), dd = nrm([b[0] - a[0], b[1] - a[1]]), nn = [-dd[1] * 0.2 * r, dd[0] * 0.2 * r];
      const sp = R2.blob([[a[0] + nn[0], a[1] + nn[1], 1], [b[0] + nn[0], b[1] + nn[1], 1], [b[0] - nn[0], b[1] - nn[1], 1], [a[0] - nn[0], a[1] - nn[1], 1]], C.leather);
      if (sp) R2.stroke(sp, R2.iw);
      const rc = mid(a, b, 0.55), rr = 0.2 * r;
      const ring = R2.blob(ellPts(rc, rr, rr * 0.85, [1, 0], 12), C.brass);
      if (ring) R2.stroke(ring, R2.iw * 0.9);
      R2.blob(ellPts(rc, rr * 0.45, rr * 0.38, [1, 0], 8), C.leatherShade);
      R2.blob([B(0.12, 1.9), B(0.34, 1.9), B(0.86, 6.6), B(0.64, 6.6)], C.piping);
      R2.flush(); R2.ctx.restore();
      for (const sd of [-1, 1]) R2.ink([B(sd * 2.0, 2.5), B(sd * 2.4, 3.3), B(sd * 2.5, 4.4)], R2.iw * 0.7, 0.3, 0.4, C.coatLine);
    },
  });
  K.part(K.group(0.05, 'collar'), [B(-0.66, 1.0), B(0.66, 1.0), B(0.84, 1.88), B(0, 2.02), B(-0.84, 1.88)], {
    fill: C.coat, shade: C.coatShade, sh: 0.12 * r, rimW: 0.03 * r,
    details: (R2) => { R2.ink([B(-0.7, 1.12), B(0, 1.08), B(0.7, 1.12)], R2.iw * 1.3, 0.15, 0.15, C.piping); },
  });
}

// ================================================================================================ LEVI slot
// black hair: a sleek top with a middle part, falling into a fringe over the brow; short sides and back
const KES_CREST = [
  // th (deg from straight up, + toward screen-right), len, w, tilt, bend, hook, droop, back
  [-150, 0.1, 0.34, 0.0, 0.1, 0.1, 0.5, 1], [-126, 0.12, 0.38, 0.0, 0.1, 0.1, 0.45, 1], [-104, 0.16, 0.42, 0.05, 0.12, 0.15, 0.42, 1],
  [-82, 0.22, 0.46, 0.1, 0.14, 0.2, 0.4, 0], [-58, 0.26, 0.5, 0.12, 0.14, 0.2, 0.32, 0], [-34, 0.28, 0.52, 0.1, 0.12, 0.15, 0.22, 0],
  [-12, 0.26, 0.52, 0.05, 0.1, 0.1, 0.14, 0], [12, 0.26, 0.52, -0.05, -0.1, -0.1, 0.14, 0], [34, 0.28, 0.52, -0.1, -0.12, -0.15, 0.22, 0],
  [58, 0.26, 0.5, -0.12, -0.14, -0.2, 0.32, 0], [82, 0.22, 0.46, -0.1, -0.14, -0.2, 0.4, 0], [104, 0.16, 0.42, -0.05, -0.12, -0.15, 0.42, 1],
  [126, 0.12, 0.38, 0.0, -0.1, -0.1, 0.45, 1], [150, 0.1, 0.34, 0.0, -0.1, -0.1, 0.5, 1],
].map(([th, len, w, tilt, bend, hook, droop, back], i) => ({
  th: th + 2 * hsgn(41, i, 1), len: len * 0.7 * (0.94 + 0.12 * hash01(41, i, 2)), w: w * 1.15, tilt, bend, hook, droop, back: !!back, pow: 0.6, rr: 0.9, yawK: 0.25,
}));

const KES = {
  name: 'levi', height: 160, seed: 41, bladeLen: 400,
  colors: KES_C,
  build: { shoulders: 0.98, arm: 1.0, leg: 1.04, hand: 1.0, head: 1.1, neck: 1.0 },
  rows: scaleRows(T_ROWS, { shoulders: 1.0, chest: 1.0, waist: 0.94, hips: 0.98 }),
  defaults: { expression: 'neutral', grip: 'reverse' },
  eye: {
    x: 0.41, y: 0.27, w: 0.37, h: 0.27, lash: 1.0, lowW: 0.9,
    up: [[-1, 0.2], [-0.72, -0.18], [-0.28, -0.4], [0.28, -0.46], [0.74, -0.38], [1.06, -0.1]],
    lo: [[-1, 0.2], [-0.55, 0.56], [0.05, 0.66], [0.6, 0.54], [0.92, 0.22], [1.06, -0.1]],
    iris: { rx: 0.44, ry: 0.62, cy: 0.12 }, flick: [[0.96, -0.16], [1.24, -0.26]],
  },
  browShape: { x0: 0.13, x1: 0.7, y: -0.05, arch: 0.012, w: 0.95 },
  browsOverHair: true,
  mouthY: 0.8,
  expressions: {
    neutral: { open: 0.58, slant: 0.12, low: 0.2, iris: 0.9, pupil: 0.8, brow: { y: 0.07, tilt: 0.2 }, mouth: { type: 'line', w: 0.095, curve: -0.08 } },
    annoyed: { open: 0.5, slant: 0.32, low: 0.24, iris: 0.88, pupil: 0.78, brow: { y: 0.06, tilt: 0.75, lift: [0, -0.03] }, mouth: { type: 'line', w: 0.085, curve: -0.6, skew: 0.5 } },
    focused: { open: 0.66, slant: 0.5, low: 0.2, iris: 0.92, pupil: 0.82, brow: { y: 0.05, tilt: 0.8 }, mouth: { type: 'line', w: 0.1, curve: -0.22 } },
    shout: { open: 0.86, slant: 0.65, low: 0.1, iris: 0.82, pupil: 0.62, brow: { y: 0.02, tilt: 1.0 }, mouth: { type: 'open', w: 0.16, h: 0.2, lowerTeeth: true } },
    hurt: { open: [0.46, 0.2], slant: 0.3, low: 0.3, iris: 0.9, brow: { y: 0.02, tilt: -0.15, arch: 0.03 }, mouth: { type: 'grit', w: 0.15, h: 0.065 }, sweat: 0.5 },
    eyesShut: { open: 0, brow: { y: 0.08, tilt: 0.95 }, mouth: { type: 'grit', w: 0.14, h: 0.06 }, squeeze: 1 },
    smirk: { open: 0.56, slant: 0.2, low: 0.24, iris: 0.9, brow: { y: 0.05, tilt: 0.3, lift: [0, 0.05] }, mouth: { type: 'smirk', w: 0.1, side: 1 } },
    // aliases so the shared poses' default faces stay in character
    determined: { open: 0.64, slant: 0.42, low: 0.2, iris: 0.92, pupil: 0.82, brow: { y: 0.05, tilt: 0.7 }, mouth: { type: 'line', w: 0.1, curve: -0.2 } },
    shocked: { open: 0.9, slant: 0, low: 0.05, iris: 0.7, pupil: 0.55, brow: { y: -0.04, tilt: 0.1 }, mouth: { type: 'line', w: 0.08, curve: -0.35 } },
    smile: { open: 0.56, slant: 0.1, low: 0.3, brow: { y: 0.04, tilt: 0.1 }, mouth: { type: 'smirk', w: 0.09, side: 1 } },
    tired: { open: 0.44, slant: 0, low: 0.3, iris: 0.92, brow: { y: 0.05, tilt: -0.1 }, mouth: { type: 'line', w: 0.08, curve: -0.1 }, sweat: 0.35 },
  },
  hair: {
    vol: 0.08, sideburn: 0.16, napeY: 0.42, nape: 0.04,
    hairline: [[-82, -0.04], [-66, -0.36], [-44, -0.54], [-20, -0.64], [0, -0.66], [20, -0.64], [44, -0.54], [66, -0.36], [82, -0.04]],
    bangs: [
      // the middle part: two curtains falling over the brow, with a gap at the centre
      { x: -0.14, y: -0.74, len: 0.62, w: 0.4, dx: -0.36, bend: -0.4, hook: -0.2, lift: 0.05, pow: 0.7 },
      { x: -0.46, y: -0.64, len: 0.56, w: 0.38, dx: -0.22, bend: -0.3, hook: -0.15, lift: 0.07, pow: 0.7 },
      { x: -0.76, y: -0.44, len: 0.48, w: 0.3, dx: -0.06, bend: -0.2, hook: -0.1, lift: 0.1, pow: 0.75 },
      { x: 0.14, y: -0.74, len: 0.6, w: 0.4, dx: 0.36, bend: 0.4, hook: 0.2, lift: 0.05, pow: 0.7 },
      { x: 0.46, y: -0.64, len: 0.54, w: 0.38, dx: 0.22, bend: 0.3, hook: 0.15, lift: 0.07, pow: 0.7 },
      { x: 0.76, y: -0.44, len: 0.46, w: 0.3, dx: 0.06, bend: 0.2, hook: 0.1, lift: 0.1, pow: 0.75 },
    ],
    clumps: KES_CREST,
    side: [{ a: 86, y: -0.14, len: 0.2, w: 0.14, da: 4, bend: 0.2, hook: 0.25 }],
  },
  hairTop: 0.34,
  // the middle part: a thin gap at the centre of the fringe, showing the forehead
  hairDetails: (KH, R2) => {
    const { C, S } = KH;
    if (Math.abs(KH.psi || 0) > 0.6) return;
    R2.blob([S(-0.02, -0.98), S(0.02, -0.98), S(0.16, -0.36), S(0.12, -0.14), S(-0.12, -0.14), S(-0.16, -0.36)], C.skin);
    R2.ink([S(0.02, -0.98), S(0.09, -0.66), S(0.16, -0.36)], KH.hfw * 0.9, 0.2, 0.4);
    R2.ink([S(-0.02, -0.98), S(-0.09, -0.66), S(-0.16, -0.36)], KH.hfw * 0.9, 0.2, 0.4);
  },
  torso: teamTorso,
  arm: teamArm,
  hand: (K) => ({ fill: K.C.glove, shade: K.C.gloveShade, line: K.C.gloveLine }),
  leg: teamLeg,
  props: { hand: handleProp, forearm: spearProp },
  cloth: kesCape,
  extras: (K) => { teamGear(K); standCollar(K); kesMantle(K); },
  faceOver: (KH, E) => {
    const { R, C, S } = KH;
    if (KH.rc >= 22 && !(E.open === 0)) for (const sd of [-1, 1]) R.ink([S(sd * 0.26, 0.5), S(sd * 0.42, 0.535), S(sd * 0.58, 0.5)], KH.hfw * 0.8, 0.4, 0.4, C.skinDeep);
    if (E.squeeze) squeezeMarks(KH, E.squeeze);
    faceDirt(KH);
    sweatDrops(KH, Math.max(E.sweat || 0, KH.opts.sweat || 0));
  },
  bust: (K, KB) => { teamBust(K, KB); kesBustMantle(K, KB); },
  poses: {},
};

const capeOn = (K) => pick(K.opts.cape, K.p.cape, true) !== false && K.opts.cape !== 'none';

function kesCape(K) {
  if (!capeOn(K)) return;
  const { C, J } = K, M = J.M;
  const n = 6, roots = [];
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    let ph = lerp(-102, -258, u);
    if (ph < -180) ph += 360;
    const h = 300 - 18 * Math.pow(Math.abs(2 * u - 1), 2);
    const q = M.surf(h, ph).p, c = M.at(h, 0);
    roots.push([c[0] + (q[0] - c[0]) * 1.2, c[1] + (q[1] - c[1]) * 1.2]);
  }
  const sh = K.sheet({ roots, len: 330, segs: 6, ragged: 0.06 + 0.4 * K.dirt, spread: 0.45, stiff: 0.5, seed: 4 });
  K.part(K.group(-3, 'cape'), sh.outline, {
    fill: C.cape, shade: C.capeShade, sh: 22, rimW: 5,
    details: (R2, P) => {
      R2.ctx.save(); R2.ctx.clip(P.path);
      for (const f of sh.folds) R2.blob(f, C.capeFold);
      R2.flush(); R2.ctx.restore();
      for (let i = 1; i < n - 1; i++) R2.ink(sh.strands[i].slice(2, -1), R2.iw * 0.8, 0.4, 0.3);
    },
  });
}

function kesMantle(K) {
  if (!capeOn(K)) return;
  const { C, M } = K;
  const top = [], bot = [];
  for (let i = 0; i <= 10; i++) {
    const ph = lerp(-108, 108, i / 10);
    const fr = Math.max(0, Math.cos(ph * Math.PI / 180));
    top.push(M.surf(lerp(330, 312, fr * fr), ph, 16, true).p);
    bot.push(M.surf(lerp(262, 244, Math.pow(fr, 1.4)), ph, 18, true).p);
  }
  K.part(K.group(0.3, 'mantle'), [...top, ...bot.reverse()], {
    fill: C.cape, shade: C.capeShade, sh: 12, rimW: 4,
    details: (R2) => {
      const cl = M.surf(306, -4, 20);
      if (cl.vis > 0.2) {
        const c = cl.p, rr = 10;
        const p = R2.blob(Array.from({ length: 10 }, (_, i) => [c[0] + Math.cos((i / 10) * TAU) * rr, c[1] + Math.sin((i / 10) * TAU) * rr]), C.brass);
        if (p) R2.stroke(p, R2.fw * 1.3);
        R2.blob(Array.from({ length: 6 }, (_, i) => [c[0] + Math.cos((i / 6) * TAU) * rr * 0.4, c[1] + Math.sin((i / 6) * TAU) * rr * 0.4]), C.brassShade);
      }
      for (const ph of [-62, 46]) for (const run of K.surfLine([[318, ph], [292, ph + 5], [264, ph + 3]], 18)) R2.ink(run, R2.iw * 0.7, 0.3, 0.4);
    },
  });
}

function kesBustMantle(K, KB) {
  if (!capeOn(K)) return;
  const { C } = K, { B, r } = KB;
  const pts = [B(-0.7, 1.32), B(-1.5, 1.55), B(-2.5, 1.95), B(-3.25, 2.6), B(-3.45, 3.25), B(-2.4, 3.5), B(-1.2, 3.62), B(0, 3.7), B(1.2, 3.62), B(2.4, 3.5), B(3.45, 3.25), B(3.25, 2.6), B(2.5, 1.95), B(1.5, 1.55), B(0.7, 1.32), B(0.55, 1.95), B(0, 2.12), B(-0.55, 1.95)];
  K.part(K.group(0.3, 'mantle'), pts, {
    fill: C.cape, shade: C.capeShade, sh: 0.2 * r, rimW: 0.045 * r,
    details: (R2) => {
      for (const x of [-2.2, -1.1, 1.0, 2.2]) R2.ink([B(x, 1.95), B(x * 1.06, 2.8), B(x * 1.03, 3.4)], R2.iw * 0.8, 0.3, 0.4);
      const c = B(0, 2.3), rr = 0.13 * r;
      const p = R2.blob(ellPts(c, rr, rr, [1, 0], 10), C.brass);
      if (p) R2.stroke(p, R2.iw);
      R2.blob(ellPts(c, rr * 0.4, rr * 0.4, [1, 0], 6), C.brassShade);
    },
  });
}

// ---- shared specials (registered with the levi slot; mikasa adjusts them with poseTweaks)
const G2 = (o) => ({ handR: 'grip', handL: 'grip', ...o });
const TEAM_POSES = {
  // swinging on the wires: body angled back, legs together and forward, arms forward on the handles
  odmSwing: G2({ air: 1, lift: 120, rot: -0.3, turn: 0.78, lean: 0.12, bend: 0.05, head: 0.25, headTurn: 0.72, lookX: 0.4,
    sR: 1.45, eR: 0.35, wR: 0.15, sL: 1.2, eL: 0.5, wL: 0.15, hR: 1.0, kR: 0.75, aR: 0.6, hL: 0.88, kL: 0.85, aL: 0.6, ftR: 0.9, ftL: 0.9,
    zlR: -0.45, windX: -1.3, windY: 0.2, expr: 'focused' }),
  // kicking off a rooftop: the rear leg driving, the lead knee up, arms swept back
  odmLaunch: G2({ turn: 0.8, rot: 0.2, lean: 0.4, bend: 0.1, head: -0.3, headTurn: 0.7, lookY: -0.3,
    sR: -0.95, eR: 0.5, wR: 0.1, sL: -0.6, eL: 0.6, hR: -0.8, kR: 0.25, aR: 0.95, ftR: 0.9, hL: 1.3, kL: 1.55, aL: 0.4, ftL: 0.9, windX: -0.9, expr: 'focused' }),
  // low crouch, blades ready
  bladeStance: G2({ turn: 0.7, lean: 0.55, bend: 0.15, neck: -0.25, head: -0.05, headTurn: 0.65, lookX: 0.45, lookY: -0.25,
    sR: 0.45, eR: 1.75, wR: 0.25, sL: 1.3, eL: 1.15, wL: 0.1, hR: -0.25, kR: 1.5, aR: 0.25, ftR: 0.8, hL: 1.2, kL: 1.9, aL: -0.3, ftL: 0.9, expr: 'focused' }),
  // a big horizontal cut, follow-through across the body
  slashA: G2({ turn: 0.75, twist: 0.35, lean: 0.3, bend: 0.1, head: 0.05, headTurn: 0.62, lookX: 0.5,
    sR: 1.75, eR: 0.12, wR: -0.35, sL: -1.1, eL: 0.6, hL: 0.75, kL: 0.75, aL: -0.1, ftL: 1, hR: -0.6, kR: 0.2, aR: 0.4, ftR: 0.8, windX: -0.7, expr: 'shout' }),
  // a rising diagonal cut, both arms carried high
  slashB: G2({ turn: 0.62, twist: -0.25, lean: -0.1, bend: -0.15, head: -0.1, headTurn: 0.58, lookY: -0.3,
    sR: 2.75, eR: 0.3, wR: 0.2, sL: 2.05, eL: 0.75, hL: 0.4, kL: 0.3, aL: 0.1, hR: -0.35, kR: 0.4, aR: 0.5, ftL: 0.9, ftR: 0.7, windY: 0.3, expr: 'focused' }),
  // airborne spinning cut, arms flung wide
  slashC: G2({ air: 1, lift: 90, rot: 0.35, turn: 0.45, twist: 0.3, lean: 0.25, head: 0.1, headTurn: 0.5,
    sR: 1.95, eR: 0.15, sL: -1.85, eL: 0.25, hR: 1.2, kR: 1.6, aR: 0.6, hL: 0.2, kL: 1.3, aL: 0.6, ftR: 0.7, ftL: 0.7, windX: -1, expr: 'shout' }),
  // diving in, both blades crossing in front
  xSlash: G2({ air: 1, lift: 60, rot: 0.5, turn: 0.55, lean: 0.25, head: -0.3, headTurn: 0.6,
    sR: 1.7, eR: 0.85, wR: 0.25, sL: 1.5, eL: 1.05, wL: 0.25, zL: [-1, 1.2, 1.2], gaR: 0.45, gaL: -0.55, hR: 0.5, kR: 1.2, aR: 0.6, hL: 0.1, kL: 0.9, aL: 0.6, ftR: 0.8, ftL: 0.8,
    windY: -0.8, windX: -0.6, expr: 'shout' }),
  // the spin attack: body horizontal, arms out, blades out (shots set rot to spin it)
  spin: G2({ air: 1, lift: 120, rot: 1.45, turn: 0.25, lean: 0, head: 0.1, headTurn: 0.4,
    sR: 1.75, eR: 0.1, wR: 0, sL: -1.75, eL: 0.1, wL: 0, hR: 0.15, kR: 0.5, aR: 0.6, hL: -0.1, kL: 0.4, aL: 0.6, ftR: 0.3, ftL: 0.3,
    gaR: 1.3, gaL: 1.3, windX: -0.6, expr: 'focused' }),
  // blades crossed in front
  bladeBlock: G2({ turn: 0.6, lean: 0.12, head: 0.12, headTurn: 0.55,
    sR: 1.35, eR: 1.55, wR: -0.2, sL: 1.55, eL: 1.35, wL: -0.2, zL: [-1, 1.1, 1.1], gaR: 0.5, gaL: -0.5, hL: 0.45, kL: 0.55, ftL: 0.9, hR: -0.4, kR: 0.45, aR: 0.3, ftR: 0.7, expr: 'focused' }),
  // one knee down, slamming the handles into the thigh holsters
  reload: () => {
    const p = { ...BASE, handR: 'grip', handL: 'grip', turn: 0.62, lean: 0.3, bend: 0.12, head: 0.22, headTurn: 0.55, lookY: 0.35,
      hR: 0.2, kR: 2.25, aR: -0.2, ftR: 0.9, hL: 1.45, kL: 1.75, aL: -0.3, ftL: 0.9, sR: 0.1, eR: 0.3, sL: 0.3, eL: 0.4, zL: [-1, -1, -1], blades: 'none', expr: 'focused' };
    const J = solve(p, KES);
    const tgt = (sd) => { const L = J.leg[sd], d = dirA(L.At), n = nrmA(L.At), v = sd === 'R' ? -46 : 40; return [L.H[0] + d[0] * 10 + n[0] * v, L.H[1] + d[1] * 10 + n[1] * v - 30]; };
    return reachPose(reachPose(p, 'R', tgt('R'), KES, { bend: -1 }), 'L', tgt('L'), KES, { bend: -1 });
  },
  // on one knee, exhausted, gear spent
  kneelSpent: G2({ turn: 0.55, lean: 0.35, bend: 0.25, neck: 0.2, head: 0.3, headTurn: 0.45, lookY: 0.4,
    hR: 0.2, kR: 2.3, aR: -0.1, ftR: 0.8, hL: 1.4, kL: 1.7, aL: -0.25, ftL: 0.9, sR: 0.15, eR: 0.3, sL: 0.9, eL: 0.9, breathe: 2, expr: 'tired' }),
  // crouched on a ledge / lamp post
  perch: G2({ turn: 0.7, lean: 0.75, bend: 0.2, neck: -0.35, head: -0.25, headTurn: 0.6, lookX: 0.3, lookY: 0.2,
    hR: 2.05, kR: 2.7, aR: -0.55, ftR: 0.9, hL: 1.85, kL: 2.6, aL: -0.5, ftL: 0.9, zlR: -0.45,
    sR: 0.9, eR: 1.0, wR: 0.1, sL: 0.7, eL: 1.2, expr: 'neutral' }),
  // forearms up, aiming the lance launchers
  spearAim: { turn: 0.7, lean: 0.1, head: 0.05, headTurn: 0.68, lookX: 0.5,
    sR: 1.62, eR: 0.08, wR: 0.05, handR: 'fist', sL: 1.5, eL: 0.25, wL: 0.05, handL: 'fist', zL: [-1, 1.1, 1.1],
    hL: 0.5, kL: 0.5, aL: -0.1, ftL: 0.9, hR: -0.5, kR: 0.3, aR: 0.4, ftR: 0.7, spears: true, blades: 'none', expr: 'determined' },
  // sitting against rubble, exhausted, scarf pulled up
  sitRest: { turn: 0.45, lean: -0.3, bend: 0.05, neck: 0.25, head: 0.15, headTurn: 0.35, lookY: 0.2,
    hR: 1.75, kR: 2.2, aR: -0.2, ftR: 0.7, hL: 1.62, kL: 0.02, aL: 0.3, ftL: 0.7, zlR: -0.45,
    sR: 0.85, eR: 0.9, handR: 'open', sL: 0.1, eL: 0.15, handL: 'open', scarfUp: true, breathe: 2, expr: 'tired' },
};
KES.poses = TEAM_POSES;
KES.poseTweaks = {
  stance: { handR: 'grip', handL: 'grip', expr: 'focused' },
  idle: { handR: 'grip', handL: 'grip' },
};
registerDesign(KES);

// ================================================================================================ MIKASA slot
const WREN_CAP = [
  [-150, 0.3, 0.4, -0.1, 0.1, 0.2, 0.5, 1], [-122, 0.3, 0.44, -0.15, 0.15, 0.25, 0.3, 1], [-96, 0.26, 0.46, -0.2, 0.15, 0.3, 0.1, 1],
  [-70, 0.22, 0.5, -0.1, 0.1, 0.3, 0, 0], [-40, 0.2, 0.52, 0, 0.1, 0.2, 0, 0], [-10, 0.2, 0.52, 0.05, 0.1, 0.2, 0, 0],
  [20, 0.2, 0.52, 0.1, -0.1, -0.2, 0, 0], [50, 0.22, 0.5, 0.15, -0.1, -0.3, 0, 0], [80, 0.26, 0.46, 0.2, -0.15, -0.3, 0.1, 0],
  [108, 0.3, 0.44, 0.15, -0.15, -0.25, 0.3, 1], [136, 0.3, 0.4, 0.1, -0.1, -0.2, 0.5, 1],
].map(([th, len, w, tilt, bend, hook, droop, back]) => ({ th, len, w, tilt, bend, hook, droop, back: !!back, pow: 0.7, rr: 0.84 }));

const scarfOn = (K) => pick(K.opts.scarf, true) !== false;
const scarfUp = (K) => scarfOn(K) && !!pick(K.opts.scarfUp, K.p?.scarfUp, false);

const WREN = {
  name: 'mikasa', height: 170, seed: 53, bladeLen: 390,
  colors: WREN_C,
  build: { shoulders: 0.94, arm: 0.95, leg: 1.0, hand: 0.95, head: 1.06, neck: 0.92 },
  rows: scaleRows(T_ROWS, { shoulders: 0.95, chest: 0.98, waist: 0.88, hips: 1.0 }),
  defaults: { expression: 'neutral', grip: 'forward' },
  eye: {
    x: 0.4, y: 0.25, w: 0.37, h: 0.36, lash: 1.2,
    up: [[-1, 0.22], [-0.76, -0.24], [-0.32, -0.56], [0.24, -0.66], [0.7, -0.53], [1.06, -0.2]],
    lo: [[-1, 0.22], [-0.56, 0.62], [0.05, 0.76], [0.6, 0.62], [0.92, 0.28], [1.06, -0.2]],
    iris: { rx: 0.5, ry: 0.72, cy: 0.1 }, flick: [[0.96, -0.26], [1.32, -0.48]],
  },
  browShape: { x0: 0.16, x1: 0.68, y: -0.1, arch: 0.05, w: 0.7 },
  browsOverHair: true,
  mouthY: 0.81,
  expressions: {
    neutral: { open: 0.78, low: 0.12, iris: 0.95, brow: { tilt: 0.12 }, mouth: { type: 'line', w: 0.095, curve: -0.04 } },
    determined: { open: 0.78, slant: 0.45, low: 0.16, iris: 0.94, pupil: 0.88, brow: { y: 0.03, tilt: 0.62 }, mouth: { type: 'line', w: 0.105, curve: -0.25 } },
    angry: { open: 0.86, slant: 0.8, low: 0.1, iris: 0.85, pupil: 0.68, brow: { y: 0.03, tilt: 1.0 }, mouth: { type: 'grit', w: 0.15, h: 0.07 } },
    hurt: { open: [0.5, 0.28], slant: -0.2, low: 0.3, iris: 0.92, brow: { y: -0.01, tilt: -0.5, arch: 0.04 }, mouth: { type: 'grit', w: 0.13, h: 0.06 }, sweat: 0.5 },
    tired: { open: 0.42, slant: -0.1, low: 0.3, iris: 0.95, brow: { y: 0.02, tilt: -0.28 }, mouth: { type: 'line', w: 0.075, curve: -0.08 }, sweat: 0.3 },
    // aliases for the shared poses' faces
    shout: { open: 0.95, slant: 0.6, low: 0.06, iris: 0.85, pupil: 0.7, brow: { y: 0.02, tilt: 0.85 }, mouth: { type: 'open', w: 0.15, h: 0.2, lowerTeeth: true } },
    focused: { open: 0.72, slant: 0.5, low: 0.2, iris: 0.94, pupil: 0.86, brow: { y: 0.03, tilt: 0.66 }, mouth: { type: 'line', w: 0.1, curve: -0.18 } },
    shocked: { open: 1.1, slant: -0.1, iris: 0.66, pupil: 0.48, brow: { y: -0.07, tilt: -0.3, arch: 0.06 }, mouth: { type: 'o', w: 0.06, h: 0.08 }, sweat: 0.5 },
    smile: { open: 0.66, slant: -0.1, low: 0.36, brow: { tilt: -0.1, arch: 0.03 }, mouth: { type: 'smile', w: 0.1, curve: 0.5 } },
  },
  hair: {
    vol: 0.11, sideburn: 0.5, napeY: 0.6, nape: 0.12,
    hairline: [[-82, -0.02], [-66, -0.32], [-44, -0.5], [-20, -0.6], [0, -0.62], [20, -0.6], [44, -0.5], [66, -0.32], [82, -0.02]],
    bangs: [
      { x: -0.74, y: -0.56, len: 1.12, w: 0.3, dx: -0.04, bend: -0.25, hook: -0.25, pow: 0.85, lift: 0.08 },
      { x: -0.46, y: -0.72, len: 0.74, w: 0.36, dx: -0.14, bend: -0.35, hook: -0.45 },
      { x: -0.16, y: -0.8, len: 0.62, w: 0.36, dx: -0.2, bend: -0.35, hook: -0.55 },
      { x: 0.14, y: -0.8, len: 0.5, w: 0.34, dx: -0.16, bend: -0.3, hook: -0.5 },
      { x: 0.44, y: -0.73, len: 0.62, w: 0.33, dx: 0.04, bend: 0.25, hook: 0.35 },
      { x: 0.74, y: -0.56, len: 1.1, w: 0.28, dx: 0.06, bend: 0.25, hook: 0.25, pow: 0.85, lift: 0.08 },
    ],
    clumps: WREN_CAP,
    side: [{ a: 86, y: -0.08, len: 0.82, w: 0.2, da: 3, bend: 0.2, hook: 0.2 }],
  },
  hairTop: 0.5,
  torso: teamTorso,
  arm: teamArm,
  hand: (K) => ({ fill: K.C.glove, shade: K.C.gloveShade, line: K.C.gloveLine }),
  leg: teamLeg,
  props: { hand: handleProp, forearm: spearProp },
  cloth: wrenScarfTails,
  extras: (K) => { teamGear(K); standCollar(K); wrenScarfWrap(K); },
  headwear: (KH, stage) => {
    if (stage === 'pre') { if (scarfUp(KH.K)) KH.mouthHidden = true; return; }
    if (scarfUp(KH.K)) scarfMuffle(KH);
  },
  headExtras: (KH) => hairTail(KH, { a: 150, y: -0.7, rel: 0.06, len: 2.4, w: 0.5, lift: 0.08, z: -0.76, seed: 5, tie: 'scarf' }),
  faceOver: (KH, E) => { faceDirt(KH); sweatDrops(KH, Math.max(E.sweat || 0, KH.opts.sweat || 0)); },
  bust: (K, KB) => { teamBust(K, KB); wrenBustScarf(K, KB); },
  poseTweaks: {
    stance: { handR: 'grip', handL: 'grip', expr: 'determined' },
    idle: { handR: 'grip', handL: 'grip', gaR: 0.75, gaL: 0.75 },
    bladeStance: { sR: 0.9, eR: 1.2, wR: 0.9, sL: 1.45, eL: 0.7, wL: 0.8, expr: 'determined' },
    bladeBlock: { wR: 0.2, wL: 0.2, gaR: -0.8, gaL: 0.75, expr: 'determined' },
    xSlash: { gaR: -0.7, gaL: 0.6 },
    perch: { wR: 0.7, wL: 0.7, expr: 'determined' },
    odmSwing: { expr: 'determined' },
    odmLaunch: { expr: 'determined' },
    spin: { gaR: -0.2, gaL: -0.2 },
  },
};

function wrenScarfTails(K) {
  if (!scarfOn(K)) return;
  const { C, J } = K, M = J.M;
  const sp = M.spine(306), th = M.th1, lat = [sp.lx, sp.ly], up = [sp.ly, -sp.lx];
  const base = ax2(J.N0, lat, -Math.sin(th) * 26, up, scarfUp(K) ? 20 : 6);
  const tails = [[-18, 1, 640, 3], [10, 0.86, 560, 6]];
  const g = K.group(-3.2, 'scarfTails');
  const sheets = tails.map(([off, , len, seed]) => {
    const r0 = ax2(base, lat, Math.cos(th) * off, up, 0);
    const roots = [ax2(r0, lat, -Math.cos(th) * 18 - 6, up, 4), ax2(r0, lat, Math.cos(th) * 18 + 6, up, -4)];
    return K.sheet({ roots, len, segs: 8, ragged: 0.04, spread: 0.12, stiff: 0.32, flutter: 1.25, seed });
  });
  for (const sh of sheets) {
    K.part(g, sh.outline, {
      fill: C.scarf, shade: C.scarfShade, sh: 9, rimW: 3.5,
      details: (R2, P) => {
        R2.ctx.save(); R2.ctx.clip(P.path);
        for (const f of sh.folds) R2.blob(f, C.scarfFold);
        const m = sh.strands[0].length - 1;
        for (const k of [0.78, 0.86]) R2.ink([mid(sh.strands[0][m - 1], sh.strands[0][m], k), mid(sh.strands[1][m - 1], sh.strands[1][m], k)].map((q, i) => ax2(q, [1, 0], 0, [0, 1], 0 * i)), R2.iw * 1.4, 0.05, 0.05, C.scarfStripe);
        R2.flush(); R2.ctx.restore();
        R2.ink(sh.strands[0].map((q, i) => mid(q, sh.strands[1][i], 0.5)).slice(2, -1), R2.iw * 0.6, 0.4, 0.4, C.scarfInner);
      },
    });
  }
}

// the scarf wrapped at the throat (full figure)
function wrenScarfWrap(K) {
  if (!scarfOn(K)) return;
  const { C, J } = K, M = J.M;
  const sp = M.spine(306), lat = [sp.lx, sp.ly], up = [sp.ly, -sp.lx];
  const hi = scarfUp(K);
  const c = ax2(J.N0, up, hi ? 26 : 12, lat, 0);
  const rx = hi ? 54 : 58, ry = hi ? 34 : 26;
  const pts = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU, k = 1 + 0.07 * Math.sin(i * 2.7 + 1) + (Math.sin(a) > 0.3 ? 0.08 : 0);
    pts.push(ax2(c, lat, Math.cos(a) * rx * k, up, -Math.sin(a) * ry * k));
  }
  K.part(K.group(0.08, 'scarfWrap'), pts, {
    fill: C.scarf, shade: C.scarfShade, sh: 9, rimW: 3.5,
    details: (R2) => {
      R2.ink([ax2(c, lat, -rx * 0.7, up, ry * 0.2), ax2(c, lat, -rx * 0.1, up, -ry * 0.1), ax2(c, lat, rx * 0.6, up, ry * 0.25)], R2.iw * 0.9, 0.3, 0.3, C.scarfInner);
      R2.ink([ax2(c, lat, -rx * 0.5, up, -ry * 0.55), ax2(c, lat, rx * 0.1, up, -ry * 0.7), ax2(c, lat, rx * 0.7, up, -ry * 0.45)], R2.iw * 0.7, 0.3, 0.3, C.scarfInner);
    },
  });
}

// pulled up over the chin (head kit: works for the full figure and the close-up)
function scarfMuffle(KH) {
  const { C, T, S, ext, r } = KH;
  const pts = [];
  for (const X of [-1.0, -0.66, -0.33, 0, 0.33, 0.66, 1.0]) pts.push(S(X, 0.63 + 0.05 * X * X, 0.12));
  const e = ext(0.78), xr = Math.max(e.xr + 0.16, 0.9), xl = Math.min(e.xl - 0.16, -0.9);
  pts.push(T(e.xr + 0.14, 0.76), T(xr + 0.02, 1.08), T(xr + 0.1, 1.45), T(0.55, 1.92), T(-0.55, 1.92), T(xl - 0.1, 1.45), T(xl - 0.02, 1.08), T(e.xl - 0.14, 0.76));
  KH.part(KH.group(KH.z + 0.012, 'muffle'), pts, {
    fill: C.scarf, shade: C.scarfShade, sh: 0.1 * r, rimW: 0.035 * r,
    details: (R2) => {
      R2.ink([S(-0.8, 0.86, 0.14), S(-0.2, 0.92, 0.16), S(0.5, 0.88, 0.15), S(0.86, 0.8, 0.13)], KH.hiw * 0.9, 0.3, 0.3, C.scarfInner);
      R2.ink([S(-0.6, 1.08, 0.12), S(0.1, 1.14, 0.14), S(0.66, 1.05, 0.12)], KH.hiw * 0.8, 0.3, 0.3, C.scarfInner);
      R2.ink([S(-0.9, 0.7, 0.13), S(-0.2, 0.74, 0.15), S(0.6, 0.73, 0.14)], KH.hfw * 1.3, 0.3, 0.3, C.scarfFold);
    },
  });
}

function wrenBustScarf(K, KB) {
  if (!scarfOn(K)) return;
  const { C } = K, { B, r } = KB;
  const hi = scarfUp(K);
  const y0 = hi ? 1.1 : 1.28;
  const pts = [B(-1.12, y0 + 0.1), B(-0.55, y0), B(0.1, y0 + 0.06), B(0.7, y0 - 0.02), B(1.16, y0 + 0.12), B(1.34, y0 + 0.5), B(1.08, y0 + 0.9), B(0.4, y0 + 1.04), B(-0.36, y0 + 0.98), B(-1.05, y0 + 0.82), B(-1.36, y0 + 0.46)];
  K.part(K.group(0.08, 'scarfWrap'), pts, {
    fill: C.scarf, shade: C.scarfShade, sh: 0.16 * r, rimW: 0.04 * r,
    details: (R2) => {
      R2.ink([B(-0.95, y0 + 0.45), B(-0.2, y0 + 0.55), B(0.6, y0 + 0.44), B(1.1, y0 + 0.3)], R2.iw * 1.1, 0.3, 0.3, C.scarfInner);
      R2.ink([B(-0.7, y0 + 0.78), B(0.2, y0 + 0.86), B(0.95, y0 + 0.7)], R2.iw * 0.9, 0.3, 0.3, C.scarfInner);
    },
  });
  // a tail falling over the near shoulder
  const tail = [B(0.9, y0 + 0.75), B(1.4, y0 + 0.7), B(1.75, y0 + 1.6), B(1.95, y0 + 3.2), B(1.5, y0 + 3.3), B(1.25, y0 + 1.8)];
  K.part(K.group(0.07, 'scarfTail'), tail, {
    fill: C.scarf, shade: C.scarfShade, sh: 0.14 * r, rimW: 0.035 * r,
    details: (R2) => { R2.ink([B(1.35, y0 + 1.0), B(1.55, y0 + 2.0), B(1.7, y0 + 3.0)], R2.iw * 0.8, 0.3, 0.3, C.scarfInner); R2.ink([B(1.52, y0 + 2.9), B(1.9, y0 + 2.85)], R2.iw * 1.3, 0.1, 0.1, C.scarfStripe); },
  });
}

registerDesign(WREN);

export { KES, WREN, TEAM_POSES };
