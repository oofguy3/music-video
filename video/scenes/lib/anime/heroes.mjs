// Deku (season-6 "Dark Deku") and Bakugo for the fight-vs video: OUR OWN original anime designs that evoke
// the characters through their signature features (never traced or copied from official art).
//   Deku: messy, wild dark-green hair, big tired green eyes with shadows under them, freckles; a worn dark
//   green suit with black panels and a utility belt; a ragged hooded cloak (hood up or down; cape 'full' |
//   'torn' | 'shredded' | 'none'); a grey metal mouth guard (up or down); black gloves with iron knuckle
//   plates and forearm bracers; red-brown boots with iron soles.
//   Bakugo: explosive spiky ash-blond hair, sharp red eyes behind a black eye mask with orange trim, a manic
//   sharp-toothed grin; a black sleeveless top with an orange X; big olive-and-steel grenade gauntlets with
//   orange pins (gauntletR / gauntletL 'ok' | 'cracked' | 'broken'); cargo pants, knee guards, boots.
// Registered with the rig on import; shots use fighters.mjs.

import { Path2D } from '../../../engine/canvas.mjs';
import {
  TAU, D2R, clamp, lerp, sstep, mid, hash01, hsgn, mixHex, rgba, crClosed,
  T_ROWS, scaleRows, solve, reachPose, registerDesign, scuffs, BASE,
} from './rig.mjs';

const pth = (R, pts) => { const p = new Path2D(); crClosed(p, R.wob(pts)); return p; };
const isUp = (v) => v === true || v === 'up';
const capeMode = (o) => (o.cape === false ? 'none' : o.cape || 'full');

// a jagged tear in a costume (dark undersuit showing), only for dirt > ~0.35
function tear(R, c, size, seed, C) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    const k = size * (i % 2 ? 0.3 + 0.25 * hash01(seed, i, 1) : 0.75 + 0.45 * hash01(seed, i, 2));
    pts.push([c[0] + Math.cos(a) * k * 1.3, c[1] + Math.sin(a) * k * 0.75]);
  }
  const p = R.poly(pts, C.tear || '#0B0D0C');
  if (p) R.stroke(p, R.fw * 1.1);
}

// costume dirt for a part (call from its details; clips to the part)
function grime(K, R2, P, spots, size, seed) {
  if (!(K.dirt > 0.02)) return;
  R2.ctx.save();
  R2.ctx.clip(P.path);
  spots.forEach((c, i) => scuffs(R2, c, size, K.dirt, seed + i * 13));
  if (K.dirt > 0.4) spots.slice(0, Math.ceil((K.dirt - 0.4) * 5)).forEach((c, i) => tear(R2, [c[0] + size * 0.3, c[1] - size * 0.2], size * 0.32 * K.dirt, seed + i * 7, K.C));
  R2.ctx.restore();
}

// eye glow (Deku's green flare, Bakugo's red glint) in its own group over the hair
function eyeGlow(KH, out, star) {
  const glow = clamp(KH.opts.glow || 0, 0, 1);
  if (!(glow > 0.01)) return;
  const { C, r } = KH;
  const c0 = out.eyeC[-1], c1 = out.eyeC[1];
  KH.part(KH.group(KH.z + 0.08, 'glow'), [c0, c1, [c0[0], c0[1] + 1]], {
    noOutline: true, noTrack: true,
    glow: (R2) => {
      const ctx = R2.ctx;
      ctx.globalCompositeOperation = 'lighter';
      for (const sd of [-1, 1]) {
        const c = out.eyeC[sd];
        if (!c) continue;
        const rr = r * (0.16 + 0.26 * glow);
        const gr = ctx.createRadialGradient(c[0], c[1], 0, c[0], c[1], rr);
        gr.addColorStop(0, rgba(C.glowCore, 0.7 * glow));
        gr.addColorStop(0.3, rgba(C.eyeGlow, 0.4 * glow));
        gr.addColorStop(1, rgba(C.eyeGlow, 0));
        ctx.fillStyle = gr;
        ctx.beginPath(); ctx.arc(c[0], c[1], rr, 0, TAU); ctx.fill();
        ctx.fillStyle = rgba(C.eyeGlow, 0.55 * glow);
        ctx.beginPath(); ctx.ellipse(c[0], c[1], r * (0.18 + 0.5 * glow), r * 0.014 * (1 + glow), KH.H.ang, 0, TAU); ctx.fill();
        if (star) {
          ctx.fillStyle = rgba(C.glowCore, 0.9 * glow);
          const s = r * (0.05 + 0.08 * glow), q = [c[0] + r * 0.05 * KH.lx, c[1] - r * 0.04];
          ctx.beginPath();
          for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, k = i % 2 ? s * 0.18 : s; ctx.lineTo(q[0] + Math.cos(a) * k, q[1] + Math.sin(a) * k); }
          ctx.closePath(); ctx.fill();
        }
      }
    },
  });
}

function sweatDrops(KH, amount) {
  if (!(amount > 0.05) || KH.rc < 20) return;
  const { R, C, S, r, fs } = KH;
  const spots = [[fs * 0.68, -0.32, 0.075], [-fs * 0.6, -0.42, 0.06], [fs * 0.8, 0.12, 0.05]];
  for (const [i, [x, y, s]] of spots.entries()) {
    if (i >= Math.ceil(amount * 3)) break;
    const c = S(x, y, 0.05), k = s * r;
    const pts = [[c[0], c[1] - k * 1.5, 1], [c[0] + k * 0.75, c[1] + k * 0.1], [c[0] + k * 0.6, c[1] + k * 0.75], [c[0], c[1] + k], [c[0] - k * 0.6, c[1] + k * 0.75], [c[0] - k * 0.75, c[1] + k * 0.1]];
    const p = R.blob(pts, C.sweat);
    R.stroke(p, KH.hfw * 1.1);
    R.blob([[c[0] - k * 0.32, c[1] - k * 0.1], [c[0] - k * 0.12, c[1] - k * 0.35], [c[0] - k * 0.1, c[1] + k * 0.25], [c[0] - k * 0.35, c[1] + k * 0.35]], '#FFFFFF');
  }
}

function faceDirt(KH) {
  const d = clamp(KH.opts.dirt || 0, 0, 1);
  if (!(d > 0.05) || KH.rc < 18) return;
  const { R, C, S, r } = KH;
  const spots = [[0.62, 0.62], [-0.55, -0.4], [-0.3, 0.95], [0.3, -0.62]];
  R.flush();
  R.ctx.save();
  spots.slice(0, 1 + Math.floor(d * 3)).forEach(([x, y], i) => {
    const c = S(x, y, 0.02);
    const pts = [];
    for (let j = 0; j < 7; j++) { const a = (j / 7) * TAU, k = r * (0.07 + 0.05 * hash01(31, i, j)) * (0.6 + d * 0.6); pts.push([c[0] + Math.cos(a) * k * 1.4, c[1] + Math.sin(a) * k * 0.8]); }
    R.ctx.globalAlpha = 0.25 + 0.3 * d;
    R.blob(pts, C.dirt);
  });
  R.flush();
  R.ctx.restore();
}

// ================================================================================================ DEKU
const DEKU_C = {
  suit: '#2F5A3A', suitShade: '#1E3B27', black: '#141A17', blackShade: '#090C0B', blackLine: '#40504A',
  cape: '#2B2A26', capeShade: '#1A1916', capeFold: '#201F1B', capeInner: '#0F0E0D',
  boot: '#8C2F2A', bootShade: '#5A1D1B', metal: '#8C9AA6', metalShade: '#596570', metalHi: '#DDE6ED',
  skin: '#F3D2B8', skinShade: '#CD9D90', skinRim: '#FFE7CF', skinDeep: '#A8746E',
  hair: '#1F3B2C', hairShade: '#12251B', hairHi: '#4A7D5C', hairRim: '#5E8F6C', hairLine: '#0A150F', brow: '#13261B',
  eye: '#2FBF6A', eyeDark: '#126A36', eyeLight: '#8DF2B6', eyeLine: '#0A2A16', eyeGlow: '#5CFF8A', glowCore: '#E8FFF0',
  glove: '#151B18', gloveShade: '#070908', gloveLine: '#4A5A52',
  belt: '#363C3E', beltShade: '#1E2224', pouch: '#414C47', pouchShade: '#252D29',
  freckle: '#B47A64', underEye: '#DFB6A8', hoodShadow: '#3E3150', tear: '#0B0F0D',
};

// messy, curly, longer season-6 hair: clumps around the skull with curled tips, bangs over the eyes
const DEKU_CLUMPS = [
  // th (deg from straight up, + toward screen-right), len, w, tilt, bend, hook, droop, back
  [-168, 0.66, 0.42, -0.1, 0.3, 1.2, 0.6, 1], [-148, 0.62, 0.46, -0.2, -0.4, -1.3, 0.48, 1], [-128, 0.5, 0.44, -0.35, 0.45, 1.4, 0.3, 0],
  [-110, 0.58, 0.5, -0.15, -0.3, -1.1, 0.18, 0], [-92, 0.38, 0.4, -0.45, 0.5, 1.5, 0.05, 0], [-74, 0.56, 0.5, -0.2, -0.45, -1.3, 0, 0],
  [-55, 0.42, 0.42, -0.4, 0.4, 1.2, 0, 0], [-38, 0.6, 0.5, -0.1, -0.5, -1.4, 0, 0], [-18, 0.4, 0.42, -0.35, 0.45, 1.3, 0, 0],
  [-2, 0.56, 0.5, 0.15, -0.4, -1.2, 0, 0], [16, 0.44, 0.44, 0.4, 0.5, 1.5, 0, 0], [33, 0.6, 0.5, 0.15, -0.45, -1.3, 0, 0],
  [52, 0.4, 0.42, 0.45, 0.4, 1.3, 0, 0], [70, 0.56, 0.5, 0.25, -0.5, -1.4, 0, 0], [89, 0.4, 0.42, 0.45, 0.45, 1.4, 0.06, 0],
  [106, 0.56, 0.48, 0.2, -0.35, -1.2, 0.2, 0], [124, 0.5, 0.44, 0.3, 0.45, 1.3, 0.32, 0], [144, 0.62, 0.46, 0.2, -0.4, -1.2, 0.48, 1],
  [164, 0.66, 0.42, 0.1, 0.35, 1.1, 0.6, 1],
].map(([th, len, w, tilt, bend, hook, droop, back], i) => ({
  th: th + 5 * hsgn(11, i, 1), len: len * (0.9 + 0.2 * hash01(11, i, 2)), w, tilt, bend, hook: hook * (0.85 + 0.3 * hash01(11, i, 3)), droop,
  back: !!back || Math.abs(th) >= 100, pow: 0.72, rr: 0.84 + 0.12 * hash01(11, i, 4),
}));

const DEKU = {
  name: 'deku', height: 166, seed: 11,
  colors: DEKU_C,
  build: { shoulders: 1.0, arm: 1.04, leg: 1.1, hand: 1.04, head: 1.15, neck: 1.0 },
  rows: scaleRows(T_ROWS, { shoulders: 1.0, chest: 1.0, waist: 0.97, hips: 1.04 }),
  defaults: { expression: 'determined' },
  eye: {
    x: 0.4, y: 0.25, w: 0.37, h: 0.4, lash: 1,
    up: [[-1, 0.3], [-0.78, -0.35], [-0.4, -0.78], [0.1, -0.95], [0.58, -0.8], [0.9, -0.38], [1.02, 0.1]],
    lo: [[-1, 0.3], [-0.6, 0.78], [0, 0.98], [0.55, 0.86], [0.88, 0.5], [1.02, 0.1]],
    iris: { rx: 0.6, ry: 0.84, cy: 0.12 }, flick: [[0.86, -0.32], [1.2, -0.52]],
  },
  browShape: { x0: 0.16, x1: 0.68, y: -0.08, arch: 0.07, w: 0.85 },
  browsOverHair: true,
  mouthY: 0.8,
  expressions: {
    neutral: { open: 0.92, low: 0.08, brow: { tilt: 0.05 }, mouth: { type: 'line', w: 0.11, curve: 0 } },
    determined: { open: 0.82, slant: 0.4, low: 0.14, iris: 0.95, pupil: 0.9, brow: { y: 0.03, tilt: 0.6 }, mouth: { type: 'line', w: 0.13, curve: -0.3 } },
    shout: { open: 1.0, slant: 0.55, low: 0.1, iris: 0.85, pupil: 0.75, brow: { y: 0.02, tilt: 0.85 }, mouth: { type: 'open', w: 0.19, h: 0.24, lowerTeeth: true } },
    hurt: { open: [0.5, 0.28], slant: -0.45, low: 0.3, iris: 0.9, brow: { y: -0.02, tilt: -0.65, arch: 0.04 }, mouth: { type: 'grit', w: 0.16, h: 0.07 }, sweat: 0.6 },
    smile: { open: 0.78, slant: -0.15, low: 0.42, brow: { y: -0.03, tilt: -0.2, arch: 0.05 }, mouth: { type: 'smile', w: 0.17, curve: 0.9, open: 0.5 } },
    shocked: { open: 1.25, slant: -0.25, iris: 0.62, pupil: 0.45, brow: { y: -0.09, tilt: -0.45, arch: 0.08 }, mouth: { type: 'o', w: 0.07, h: 0.1 }, sweat: 0.8 },
    focused: { open: 0.68, slant: 0.3, low: 0.22, iris: 0.92, pupil: 0.85, brow: { y: 0.03, tilt: 0.4 }, mouth: { type: 'line', w: 0.1, curve: -0.12 } },
  },
  hair: {
    vol: 0.16, sideburn: 0.36, napeY: 0.72, nape: 0.5,
    hairline: [[-82, -0.02], [-66, -0.3], [-44, -0.47], [-20, -0.55], [0, -0.57], [20, -0.55], [44, -0.47], [66, -0.3], [82, -0.02]],
    bangs: [
      { x: -0.7, y: -0.64, len: 0.56, w: 0.34, dx: -0.16, bend: -0.5, hook: -1.0 },
      { x: -0.44, y: -0.74, len: 0.7, w: 0.38, dx: -0.04, bend: 0.5, hook: 0.9 },
      { x: -0.16, y: -0.8, len: 0.8, w: 0.4, dx: -0.14, bend: -0.45, hook: -0.8 },
      { x: 0.1, y: -0.8, len: 0.98, w: 0.32, dx: -0.02, bend: 0.35, hook: 0.6 },
      { x: 0.38, y: -0.76, len: 0.74, w: 0.4, dx: 0.14, bend: 0.45, hook: 0.9 },
      { x: 0.66, y: -0.64, len: 0.58, w: 0.34, dx: 0.18, bend: 0.55, hook: 1.05 },
    ],
    clumps: DEKU_CLUMPS,
    side: [{ a: 88, y: -0.1, len: 0.5, w: 0.16, da: 5, bend: 0.4, hook: 0.6 }],
  },
  torso: dekuTorso,
  arm: dekuArm,
  hand: (K, side, kind, F) => ({
    fill: K.C.glove, shade: K.C.gloveShade, line: K.C.gloveLine,
    details: (R2, F2, kd) => {
      const C = K.C;
      const fistLike = ['fist', 'grip', 'point', 'thumb', 'flick'].includes(kd);
      const pl = fistLike ? [F2(26, 16), F2(42, 21), F2(53, 19), F2(58, 10), F2(50, 7), F2(30, 9)] : [F2(41, -19), F2(51, -21), F2(55, 17), F2(45, 18)];
      const p = R2.blob(pl, C.metal);
      if (p) R2.stroke(p, R2.fw * 1.2);
      R2.ink(fistLike ? [F2(32, 14), F2(50, 16)] : [F2(46, -15), F2(48, 11)], R2.fw * 1.1, 0.3, 0.3, C.metalHi);
    },
  }),
  leg: dekuLeg,
  cloth: dekuCloth,
  headwear: dekuHeadwear,
  faceUnder: (KH) => {
    if (KH.rc < 22) return;
    const { R, C, S } = KH;
    for (const sd of [-1, 1]) {
      R.blob([S(sd * 0.22, 0.47), S(sd * 0.4, 0.5), S(sd * 0.6, 0.45), S(sd * 0.56, 0.53), S(sd * 0.4, 0.58), S(sd * 0.25, 0.53)], C.underEye);
    }
  },
  faceOver: (KH, E, out) => {
    const { R, C, S, r, rc } = KH;
    if (rc >= 22) {
      for (const sd of [-1, 1]) {
        R.ink([S(sd * 0.27, 0.55), S(sd * 0.42, 0.585), S(sd * 0.56, 0.55)], KH.hfw * 0.8, 0.4, 0.4, C.skinDeep);
        for (const [x, y, k] of [[0.48, 0.64, 1], [0.6, 0.62, 0.85], [0.55, 0.7, 0.9], [0.42, 0.7, 0.75], [0.66, 0.69, 0.7]]) {
          const c = S(sd * x, y, 0.02);
          R.flush();
          R.ctx.fillStyle = C.freckle;
          R.ctx.beginPath(); R.ctx.ellipse(c[0], c[1], r * 0.018 * k, r * 0.014 * k, 0, 0, TAU); R.ctx.fill();
        }
      }
    }
    faceDirt(KH);
    sweatDrops(KH, Math.max(E.sweat || 0, KH.opts.sweat || 0));
  },
  headExtras: (KH, out) => eyeGlow(KH, out, false),
  bust: dekuBust,
  poses: {
    // arm thrust forward, fingers spread: Blackwhip comes out of the forearm
    blackwhipCast: { turn: 0.7, twist: 0.15, lean: 0.22, head: 0.05, headTurn: 0.7, sR: 1.6, eR: 0.05, wR: -0.1, handR: 'palm', sL: -0.7, eL: 0.5, handL: 'fist',
      hL: 0.7, kL: 0.6, aL: -0.15, ftL: 1, hR: -0.55, kR: 0.2, aR: 0.4, ftR: 0.8, windX: -0.5, expr: 'focused' },
    // hovering, arms low and out, toes pointed
    float: { air: 1, lift: 140, turn: 0.25, lean: -0.05, head: 0.08, headTurn: 0.25, sR: -0.55, eR: -0.25, wR: -0.3, handR: 'open', sL: 0.55, eL: 0.25, wL: 0.3, handL: 'open',
      hR: 0.12, kR: 0.35, aR: 0.75, hL: -0.08, kL: 0.55, aL: 0.8, ftR: 0.3, ftL: 0.4, windY: -0.7, expr: 'focused' },
    // in the sky: body arched back, fist raised high behind the head
    smashWind: { air: 1, lift: 100, turn: 0.6, twist: -0.35, lean: -0.25, bend: -0.15, head: 0.1, headTurn: 0.55, sR: -2.6, eR: -0.6, handR: 'fist', sL: 1.1, eL: 0.2, handL: 'open',
      hR: -0.4, kR: 1.3, aR: 0.7, hL: 0.6, kL: 1.2, aL: 0.5, ftR: 0.8, ftL: 0.8, windY: -0.6, expr: 'shout' },
    // diving head-first, the fist leading straight down
    smashDown: { air: 1, lift: 60, rot: 2.1, turn: 0.65, lean: 0.15, neck: -0.3, head: -0.6, headTurn: 0.6, sR: 2.95, eR: 0.02, handR: 'fist', sL: 1.6, eL: 1.2, handL: 'fist',
      hR: -0.3, kR: 0.9, hL: 0.2, kL: 1.5, aR: 0.6, aL: 0.6, ftR: 0.8, ftL: 0.8, windX: 0.3, windY: -1.6, expr: 'shout' },
    // flying axe kick
    stLouisKick: { air: 1, lift: 60, rot: -0.35, turn: 0.8, lean: -0.15, head: 0.25, headTurn: 0.7, hR: 2.3, kR: 0.05, aR: 0.55, ftR: 1, hL: 0.3, kL: 1.6, aL: 0.5, ftL: 1,
      sR: -1.2, eR: 0.4, handR: 'fist', sL: -0.4, eL: 1.2, handL: 'fist', zlR: 0.6, windX: -1.2, expr: 'shout' },
    // arm straight out, finger flick
    delawareFlick: { turn: 0.65, lean: 0.12, headTurn: 0.65, sR: 1.65, eR: 0.02, handR: 'flick', sL: 1.2, eL: 1.5, handL: 'fist', zL: [-1, 0.95, 0.95],
      hL: 0.5, kL: 0.45, hR: -0.4, kR: 0.2, aR: 0.3, ftL: 0.9, ftR: 0.7, expr: 'focused' },
    // punching the ground from a kneel (Smokescreen)
    groundPunch: { turn: 0.6, lean: 0.85, bend: 0.3, neck: -0.3, head: -0.15, headTurn: 0.5, hR: 0.45, kR: 2.0, aR: 0, ftR: 0.9, hL: 1.5, kL: 2.0, aL: -0.4, ftL: 0.9,
      sR: 1.2, eR: 0.0, handR: 'fist', sL: -0.9, eL: 0.7, handL: 'fist', expr: 'shout' },
  },
};

function dekuTorso(K) {
  const { R, C, M } = K;
  const A = K.along, HS = [26, 62, 100, 140, 180, 220, 256, 290];
  const sides = [-1, 1].map((sg) => pth(R, K.surfRegion(A(HS, sg * 58), A(HS, sg * 178))));
  const row = (h, n = 9) => Array.from({ length: n }, (_, i) => [h, lerp(-100, 100, i / (n - 1))]);
  const collar = pth(R, K.surfRegion(row(322), row(296), 2));
  const belt = pth(R, K.surfRegion(row(42), row(14), 3));
  const pouches = [], pouchVis = [];
  for (const ph of [-66, -40, 40, 66]) {
    if (M.surf(28, ph).vis < 0.25) continue;
    const q = [[46, ph - 11, 1], [46, ph + 11, 1], [6, ph + 11, 1], [6, ph - 11, 1]].map(([h, p2, s]) => [...M.surf(h, p2, 7).p, s]);
    pouches.push(pth(R, q)); pouchVis.push(ph);
  }
  const buckle = M.surf(28, 0).vis > 0.2 ? pth(R, [[44, -9, 1], [44, 9, 1], [12, 9, 1], [12, -9, 1]].map(([h, p2, s]) => [...M.surf(h, p2, 6).p, s])) : null;
  return {
    fill: C.suit, shade: C.suitShade, sh: 34, rimW: 6,
    paint: (R2, mode) => {
      const ctx = R2.ctx, lit = mode === 'lit';
      ctx.fillStyle = lit ? C.suit : C.suitShade; ctx.fillRect(-1e4, -1e4, 2e4, 2e4);
      ctx.fillStyle = lit ? C.black : C.blackShade; for (const p of sides) ctx.fill(p); ctx.fill(collar);
      ctx.fillStyle = lit ? C.belt : C.beltShade; ctx.fill(belt);
      ctx.fillStyle = lit ? C.pouch : C.pouchShade; for (const p of pouches) ctx.fill(p);
      if (buckle) { ctx.fillStyle = lit ? C.metal : C.metalShade; ctx.fill(buckle); }
    },
    details: (R2, P) => {
      const ctx = R2.ctx;
      R2.flush();
      ctx.strokeStyle = C.ink; ctx.lineWidth = R2.fw * 1.5;
      for (const p of [...sides, belt, collar, ...pouches]) ctx.stroke(p);
      if (buckle) ctx.stroke(buckle);
      for (const sg of [-1, 1]) {
        for (const run of K.surfLine([[264, sg * 24], [210, sg * 27], [150, sg * 25], [70, sg * 20]], 1)) R2.ink(run, R2.iw * 0.6, 0.3, 0.3);
        for (const run of K.surfLine([[214, sg * 64], [196, sg * 44], [188, sg * 22], [192, sg * 6]], 1)) R2.ink(run, R2.iw * 0.75, 0.2, 0.4);
      }
      for (const ph of pouchVis) for (const run of K.surfLine([[38, ph - 10], [38, ph + 10]], 8)) R2.ink(run, R2.fw * 1.2, 0.1, 0.1);
      grime(K, R2, P, [M.surf(150, -30).p, M.surf(90, 34).p, M.surf(220, 12).p], 46, 101);
    },
  };
}

function dekuArm(K, side, A) {
  const { C } = K;
  const FF = A.FF, FU = A.FU;
  const g = K.group(A.z[1] + 0.004, 'glove' + side);
  const glove = [FF(54, -31, 1), FF(48, -10), FF(48, 10), FF(54, 31, 1), FF(68, 27), FF(100, 22), FF(132, 19), FF(156, 18), FF(166, 0), FF(156, -18), FF(132, -20), FF(100, -25), FF(68, -29)];
  K.part(g, glove, {
    fill: C.glove, shade: C.gloveShade, sh: 9, rimW: 3.5,
    details: (R2) => {
      const plate = [FF(70, -23), FF(108, -22), FF(140, -18), FF(146, -7), FF(108, -7), FF(72, -10)];
      const pp = R2.blob(plate, C.metal);
      if (pp) R2.stroke(pp, R2.fw * 1.3);
      R2.ink([FF(78, -19), FF(136, -15)], R2.fw * 1.1, 0.3, 0.3, C.metalHi);
      R2.ink([FF(61, -27), FF(59, 0), FF(61, 27)], R2.fw * 1.2, 0.2, 0.2, C.gloveLine);
    },
  });
  return {
    upper: { fill: C.suit, shade: C.suitShade },
    fore: { fill: C.suit, shade: C.suitShade },
    details: (R2, A2, P) => {
      if (!P) return;
      R2.ctx.save();
      R2.ctx.clip(P.path);
      R2.blob([FU(34, -44), FU(58, -42), FU(58, 42), FU(34, 44)], C.black);
      R2.blob([FU(150, -32), FU(184, -34), FF(14, -34), FF(30, -24), FF(10, -6), FU(176, -8)], C.black);
      R2.flush();
      R2.ctx.restore();
      grime(K, R2, P, [FU(110, 0)], 30, 200 + (side === 'R' ? 0 : 50));
    },
  };
}

function dekuLeg(K, side) {
  const { C } = K;
  return {
    fill: C.suit, shade: C.suitShade,
    details: (R2, LL, P) => {
      const { FS, FT, lv } = LL;
      const vc = lerp(0, 16, lv), hw = lerp(30, 22, lv);
      const pad = [FS(-34, vc - hw * 0.7), FS(-38, vc), FS(-34, vc + hw * 0.7), FS(6, vc + hw), FS(46, vc + hw * 0.75), FS(56, vc), FS(46, vc - hw * 0.75), FS(6, vc - hw)];
      const pp = R2.blob(pad, C.black);
      if (pp) R2.stroke(pp, R2.fw * 1.5);
      R2.ink([FS(-12, vc - hw * 0.55), FS(-2, vc), FS(-12, vc + hw * 0.55)], R2.fw * 1.2, 0.3, 0.3, C.blackLine);
      if (P) {
        R2.ctx.save(); R2.ctx.clip(P.path);
        R2.blob([FT(40, -80), FT(62, -80), FT(62, 80), FT(40, 80)], C.black);
        R2.flush(); R2.ctx.restore();
        grime(K, R2, P, [FT(130, 10), FS(110, 0)], 38, 300 + (side === 'R' ? 0 : 40));
      }
    },
    boot: {
      top: 148, fill: C.boot, shade: C.bootShade, sole: C.metal,
      details: (R2, LL, FF, sv) => {
        const FS = LL.FS;
        const s = R2.blob([FS(196, -30), FS(214, -30), FS(214, 30), FS(196, 30)], C.black);
        if (s) R2.stroke(s, R2.fw * 1.1);
        R2.ink([FF(lerp(8, 4, sv), lerp(-22, 30, sv)), FF(lerp(12, 14, sv), lerp(0, 62, sv)), FF(lerp(8, 22, sv), lerp(22, 86, sv))], R2.fw * 1.2, 0.3, 0.3);
      },
    },
  };
}

function dekuCloth(K) {
  const mode = capeMode(K.opts);
  if (mode === 'none') return;
  const { C, J, dirt } = K;
  const M = J.M;
  const n = 7;
  const roots = [];
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    let ph = lerp(-104, -256, u);
    if (ph < -180) ph += 360;
    const h = 296 - 26 * Math.pow(Math.abs(2 * u - 1), 2);
    const q = M.surf(h, ph).p, c = M.at(h, 0);
    roots.push([c[0] + (q[0] - c[0]) * 1.22, c[1] + (q[1] - c[1]) * 1.22]);
  }
  const torn = mode === 'torn', shred = mode === 'shredded';
  const lens = shred ? [0.52, 0.64, 0.4, 0.72, 0.46, 0.6, 0.42] : torn ? [1, 0.84, 0.5, 0.96, 0.9, 0.58, 0.92] : null;
  const sh = K.sheet({ roots, len: 560, segs: 7, ragged: clamp((shred ? 0.9 : torn ? 0.62 : 0.28) + 0.3 * dirt, 0, 1), spread: 0.4, stiff: 0.45, seed: 5, lens });
  const g = K.group(-3, 'cape');
  let shape = sh.outline;
  if (shred) {   // an intact yoke over the shoulders, tattered strips below
    const S2 = sh.strands, m = S2[0].length - 1;
    const yoke = [...S2[0].slice(0, 3), ...S2.slice(1, n - 1).map((s, i) => { const p = s[2 + (i % 2)]; return [p[0], p[1], 1]; }), ...S2[n - 1].slice(0, 3).reverse(), ...roots.slice(1, n - 1).reverse()];
    const strips = [yoke];
    for (let i = 0; i < n - 1; i++) {
      const a = S2[i], b = S2[i + 1];
      const right = a.map((p, j) => mid(p, b[j], 0.66));
      const tipJ = m;
      const tp = mid(a[tipJ], right[tipJ], 0.5);
      strips.push([...a.slice(1, tipJ), [tp[0], tp[1], 1], ...right.slice(1, tipJ).reverse()]);
    }
    shape = strips;
  }
  K.part(g, shape, {
    fill: C.cape, shade: C.capeShade, sh: 26, rimW: 5,
    details: (R2, P) => {
      R2.ctx.save();
      R2.ctx.clip(P.path);
      for (const f of sh.folds) R2.blob(f, C.capeFold);
      R2.flush();
      R2.ctx.restore();
      for (let i = 1; i < n - 1; i++) R2.ink(sh.strands[i].slice(2, -1), R2.iw * 0.8, 0.4, 0.3);
    },
  });
  // the hood (down): a bundle behind the neck; the cowl collar in front
  const sp = M.spine(306), th = M.th1;
  const lat = [sp.lx, sp.ly], up = [sp.ly, -sp.lx];
  if (!isUp(K.opts.hood)) {
    const c = [J.N0[0] + up[0] * 24 - lat[0] * Math.sin(th) * 46, J.N0[1] + up[1] * 24 - lat[1] * Math.sin(th) * 46];
    const rx = 44 + 14 * Math.sin(th), ry = 30;
    const lump = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU, k = 1 + 0.08 * hsgn(9, i, 1);
      lump.push([c[0] + (lat[0] * Math.cos(a) * rx + up[0] * Math.sin(a) * ry) * k, c[1] + (lat[1] * Math.cos(a) * rx + up[1] * Math.sin(a) * ry) * k + (Math.sin(a) > 0 ? 8 : 0)]);
    }
    K.part(K.group(-0.25, 'hoodDown'), lump, {
      fill: C.cape, shade: C.capeShade, sh: 16, rimW: 4,
      details: (R2) => { R2.ink([add2(c, lat, -rx * 0.5, up, -ry * 0.2), add2(c, lat, 0, up, ry * 0.3), add2(c, lat, rx * 0.5, up, -ry * 0.1)], R2.iw * 0.8, 0.3, 0.3); },
    });
  }
  const top = [], bot = [];
  for (let i = 0; i <= 10; i++) {
    const ph = lerp(-106, 106, i / 10);
    const fr = Math.max(0, Math.cos(ph * D2R));
    top.push(M.surf(lerp(334, 306, fr * fr), ph, 15, true).p);
    bot.push(M.surf(lerp(278, 246, Math.pow(fr, 1.5)) + (i % 2 ? 10 : -4) * (1 + dirt), ph, 17, true).p);
  }
  K.part(K.group(0.3, 'cowl'), [...top, ...bot.reverse()], {
    fill: C.cape, shade: C.capeShade, sh: 12, rimW: 4,
    details: (R2) => {
      const cl = M.surf(298, 0, 18);
      if (cl.vis > 0.25) {
        const c = cl.p, rr = 9;
        const p = R2.blob(Array.from({ length: 8 }, (_, i) => [c[0] + Math.cos((i / 8) * TAU) * rr, c[1] + Math.sin((i / 8) * TAU) * rr]), C.metal);
        if (p) R2.stroke(p, R2.fw * 1.2);
      }
      for (const ph of [-60, 40]) for (const run of K.surfLine([[318, ph], [290, ph + 6], [262, ph + 4]], 16)) R2.ink(run, R2.iw * 0.7, 0.3, 0.4);
    },
  });
}
const add2 = (c, a, ka, b, kb) => [c[0] + a[0] * ka + b[0] * kb, c[1] + a[1] * ka + b[1] * kb];

function dekuHeadwear(KH, stage) {
  const K = KH.K, o = KH.opts;
  const hood = isUp(o.hood) && capeMode(K.opts) !== 'none';
  const mask = isUp(o.mask);
  const { C, T, S, ext, r, z, fs, ns } = KH;
  if (stage === 'pre') {
    if (hood) {
      Object.assign(KH.hide, { clumps: true, back: true, side: true, cap: true, ears: true });
      KH.hood = { shadow: [S(-1, -0.75), S(1, -0.75), S(1, 0.32), S(0.62, 0.5), S(0.3, 0.44), S(0, 0.5), S(-0.3, 0.44), S(-0.62, 0.5), S(-1, 0.32)] };
    }
    if (mask) KH.mouthHidden = true;
    return;
  }
  if (hood) {
    const vol = 0.32, pts = [];
    for (const y of [1.6, 1.25, 0.9, 0.55, 0.2, -0.15, -0.5, -0.82]) { const e = ext(Math.min(y, 0.9)); pts.push(T((ns > 0 ? e.xr : e.xl) + ns * (vol + 0.1 * sstep(0.3, 1.5, y)), y)); }
    const e0 = ext(-1.05);
    pts.push(T((e0.xr + e0.xl) / 2 + ns * 0.22, -1.05 - vol - 0.06));
    for (const y of [-0.82, -0.5, -0.15, 0.2, 0.55, 0.9, 1.25]) { const e = ext(Math.min(y, 0.9)); pts.push(T((fs > 0 ? e.xr : e.xl) + fs * vol * 0.75, y)); }
    const faceC = T(0.05 * KH.sp, 0.05);
    KH.part(KH.group(z - 0.72, 'hood'), pts, {
      fill: C.cape, shade: C.capeShade, sh: 0.2 * r, rimW: 0.04 * r,
      details: (R2, P) => {
        R2.ctx.save(); R2.ctx.clip(P.path);
        const inner = [];
        for (const y of [-0.95, -0.6, -0.2, 0.2, 0.6, 1.0, 1.25]) { const e = ext(Math.min(y, 1.05)); inner.push(T(e.xr + 0.12, y)); }
        for (const y of [1.25, 1.0, 0.6, 0.2, -0.2, -0.6, -0.95]) { const e = ext(Math.min(y, 1.05)); inner.push(T(e.xl - 0.12, y)); }
        R2.blob(inner, C.capeInner);
        R2.flush(); R2.ctx.restore();
        R2.ink([T(ns * 0.6, -1.1), T(ns * 1.0, -0.6), T(ns * 1.15, 0.1)], R2.iw * 0.9, 0.3, 0.4);
        void faceC;
      },
    });
    // the hood's front rim around the face
    const line = [];
    for (const y of [1.0, 0.72, 0.44, 0.16]) line.push(KH.P3l(ns * 86, y, 0.24));
    for (let i = 0; i <= 8; i++) { const a = lerp(ns * 78, fs * 78, i / 8); line.push(KH.P3l(a, -0.68 + 0.18 * (Math.abs(a) / 78) ** 2, 0.26)); }
    for (const y of [0.16, 0.44, 0.72, 1.0]) line.push(KH.P3l(fs * 86, y, 0.24));
    const outer = [], innerE = [];
    for (let i = 0; i < line.length; i++) {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)];
      let nx = b[1] - a[1], ny = -(b[0] - a[0]);
      const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
      const q = line[i];
      if ((q[0] - 0.05 * KH.sp) * nx + (q[1] - 0.1) * ny < 0) { nx = -nx; ny = -ny; }
      const w = 0.15 + 0.03 * Math.sin(i * 1.7);
      outer.push(T(q[0] + nx * w, q[1] + ny * w)); innerE.push(T(q[0] - nx * 0.02, q[1] - ny * 0.02));
    }
    const upperShell = [...pts.slice(4, 8), pts[8], ...pts.slice(9, 13)];
    const opening = line.slice(3, line.length - 3).slice().reverse().map((q) => T(q[0], q[1]));
    KH.part(KH.group(z + 0.044, 'hoodTop'), [...upperShell, ...opening], {
      fill: C.cape, shade: C.capeShade, sh: 0.16 * r, rimW: 0.04 * r,
      details: (R2) => { R2.ink([T(ns * 0.2, -1.25), T(ns * 0.6, -0.95), T(ns * 0.85, -0.5)], R2.iw * 0.9, 0.3, 0.4); R2.ink([T(fs * 0.3, -1.2), T(fs * 0.62, -0.9)], R2.iw * 0.7, 0.3, 0.4); },
    });
    KH.part(KH.group(z + 0.045, 'hoodRim'), [...outer, ...innerE.reverse()], { fill: C.cape, shade: C.capeShade, sh: 0.07 * r, rimW: 0.03 * r });
  }
  // the mouth guard: up over the mouth, or hanging below the chin
  const g = KH.group(mask ? z + 0.015 : z - 0.18, 'guard');
  if (mask) {
    const rl = 0.07;
    const pts = [S(-0.8, 0.63, rl), S(-0.5, 0.58, rl), S(-0.18, 0.61, rl + 0.05), S(0, 0.63, rl + 0.08), S(0.18, 0.61, rl + 0.05), S(0.5, 0.58, rl), S(0.8, 0.63, rl),
      S(0.76, 0.86, rl), S(0.48, 1.03, rl), S(0, 1.14, rl), S(-0.48, 1.03, rl), S(-0.76, 0.86, rl)];
    KH.part(g, pts, {
      fill: C.metal, shade: C.metalShade, sh: 0.1 * r, rimW: 0.03 * r,
      details: (R2) => {
        R2.ink([S(0, 0.66, rl + 0.08), S(0, 0.9, rl + 0.05), S(0, 1.1, rl)], KH.hiw * 0.8, 0.2, 0.3);
        for (const sd of [-1, 1]) {
          for (const y of [0.74, 0.82, 0.9]) R2.ink([S(sd * 0.16, y, rl + 0.03), S(sd * 0.42, y - 0.01, rl + 0.02)], KH.hiw * 1.1, 0.15, 0.15);
          if (KH.rc > 30) {
            const c = S(sd * 0.6, 0.68, rl);
            R2.flush(); R2.ctx.fillStyle = C.ink; R2.ctx.beginPath(); R2.ctx.arc(c[0], c[1], r * 0.022, 0, TAU); R2.ctx.fill();
          }
        }
        R2.ink([S(-0.5, 0.64, rl + 0.01), S(-0.1, 0.66, rl + 0.08)], KH.hfw * 1.2, 0.3, 0.3, C.metalHi);
      },
    });
  } else {
    const ox = 0.42 * KH.sp;
    const pts = [T(ox - 0.46, 1.22), T(ox, 1.29), T(ox + 0.46, 1.22), T(ox + 0.4, 1.42), T(ox, 1.5), T(ox - 0.4, 1.42)];
    KH.part(g, pts, {
      fill: C.metal, shade: C.metalShade, sh: 0.08 * r, rimW: 0.025 * r,
      details: (R2) => { for (const y of [1.33, 1.41]) R2.ink([T(ox - 0.24, y), T(ox + 0.24, y)], KH.hfw * 1.3, 0.2, 0.2); },
    });
  }
}

function dekuBust(K, KB) {
  const { C } = K, { B, r } = KB;
  const pts = [B(-0.55, 1.62), B(-1.7, 1.9), B(-2.7, 2.3), B(-3.25, 3.0), B(-3.45, 6.5), B(3.45, 6.5), B(3.25, 3.0), B(2.7, 2.3), B(1.7, 1.9), B(0.55, 1.62)];
  K.part(K.group(0, 'bust'), pts, {
    fill: C.suit, shade: C.suitShade, sh: 0.3 * r, rimW: 0.05 * r,
    details: (R2, P) => {
      R2.ctx.save(); R2.ctx.clip(P.path);
      for (const sd of [-1, 1]) R2.blob([B(sd * 2.3, 2.4), B(sd * 3.6, 2.6), B(sd * 3.6, 6.6), B(sd * 2.55, 6.6), B(sd * 2.2, 4.0)], C.black);
      R2.blob([B(-0.66, 1.5), B(0.66, 1.5), B(0.78, 1.95), B(0, 2.08), B(-0.78, 1.95)], C.black);
      R2.flush(); R2.ctx.restore();
      for (const sd of [-1, 1]) R2.ink([B(sd * 0.9, 2.6), B(sd * 1.0, 4.2), B(sd * 0.95, 6.2)], R2.iw * 0.7, 0.3, 0.3);
    },
  });
  if (capeMode(K.opts) === 'none') return;
  const cow = [B(-0.62, 1.42), B(-1.4, 1.6), B(-2.4, 1.95), B(-3.2, 2.55), B(-3.45, 3.2), B(-2.8, 3.35), B(-2.1, 3.15), B(-1.4, 3.5), B(-0.7, 3.2), B(0, 3.55),
    B(0.7, 3.2), B(1.4, 3.5), B(2.1, 3.15), B(2.8, 3.35), B(3.45, 3.2), B(3.2, 2.55), B(2.4, 1.95), B(1.4, 1.6), B(0.62, 1.42), B(0.5, 2.0), B(0, 2.25), B(-0.5, 2.0)];
  K.part(K.group(0.3, 'cowl'), cow, {
    fill: C.cape, shade: C.capeShade, sh: 0.2 * r, rimW: 0.045 * r,
    details: (R2) => {
      for (const x of [-2.2, -1.2, 1.1, 2.3]) R2.ink([B(x, 2.0), B(x * 1.08, 2.7), B(x * 1.04, 3.2)], R2.iw * 0.8, 0.3, 0.4);
      const c = B(0, 2.35), rr = 0.11 * r;
      const p = R2.blob(Array.from({ length: 8 }, (_, i) => [c[0] + Math.cos((i / 8) * TAU) * rr, c[1] + Math.sin((i / 8) * TAU) * rr]), C.metal);
      if (p) R2.stroke(p, R2.iw);
    },
  });
}

registerDesign(DEKU);

// ================================================================================================ BAKUGO
const BAKU_C = {
  hair: '#F2E2A0', hairShade: '#C9B26A', hairHi: '#FFF9DE', hairRim: '#FFF3C8', hairLine: '#7A6532', brow: '#5E4A22',
  top: '#16171A', topShade: '#0A0B0D', x: '#FF7A1A', xShade: '#BC500C',
  gauntlet: '#5E6B4A', gauntletShade: '#3B4530', gauntletDark: '#252B1D', steel: '#9AA3A8', steelShade: '#5E676E', steelHi: '#E6ECEF',
  pin: '#FF7A1A', pinShade: '#A8480A',
  pants: '#2A2F27', pantsShade: '#181C16', pocket: '#353B31', knee: '#3C4046', kneeShade: '#222429',
  boot: '#1B1B1F', bootShade: '#0C0C0E', bootTrim: '#FF7A1A', sole: '#2E2E33',
  skin: '#F2CDB0', skinShade: '#C9968A', skinRim: '#FFE4C8', skinDeep: '#A06C64',
  eye: '#E0262B', eyeDark: '#8A0D13', eyeLight: '#FF8C7C', eyeLine: '#3A0508', eyeGlow: '#FF5A2A', glowCore: '#FFF2D6',
  mask: '#141416', maskTrim: '#FF7A1A', belt: '#26272B', beltShade: '#131417', buckle: '#FF7A1A', vein: '#D8222A',
  suit: '#16171A', suitShade: '#0A0B0D', tear: '#08090A',
};

const BAKU_SPIKES = [-152, -134, -117, -100, -84, -68, -52, -37, -22, -8, 6, 20, 35, 50, 66, 82, 98, 115, 132, 150].map((th, i) => ({
  th, len: 0.6 + 0.3 * hash01(5, i, 1) + (Math.abs(th) < 60 ? 0.14 : 0) - (Math.abs(th) > 125 ? 0.12 : 0),
  w: 0.4 + 0.1 * hash01(5, i, 2), tilt: 0.14 * Math.sign(th) * sstep(10, 40, Math.abs(th)) + 0.1 * hsgn(5, i, 3),
  bend: 0.14 * hsgn(5, i, 4), hook: 0.18 * hsgn(5, i, 5), pow: 0.95, droop: Math.abs(th) > 118 ? 0.2 : -0.05, back: Math.abs(th) > 126,
}));

const BAKUGO = {
  name: 'bakugo', height: 172, seed: 23,
  colors: BAKU_C,
  build: { shoulders: 1.07, arm: 1.14, leg: 1.12, hand: 1.06, head: 1.1, neck: 1.08 },
  rows: scaleRows(T_ROWS, { shoulders: 1.08, chest: 1.06, waist: 0.98, hips: 1.04 }),
  defaults: { expression: 'angry', mask: true },
  eye: {
    x: 0.41, y: 0.23, w: 0.38, h: 0.34, lash: 1.1, lowW: 1.2,
    up: [[-1, 0.12], [-0.7, -0.3], [-0.25, -0.58], [0.3, -0.66], [0.75, -0.5], [1.08, -0.22]],
    lo: [[-1, 0.12], [-0.55, 0.5], [0.05, 0.66], [0.6, 0.52], [0.92, 0.18], [1.08, -0.22]],
    iris: { rx: 0.4, ry: 0.56, cy: 0.04 }, flick: [[0.95, -0.3], [1.38, -0.66]],
  },
  browShape: { x0: 0.14, x1: 0.7, y: -0.12, arch: 0.02, w: 1.0, rise: 0.05 },
  browsOverHair: true,
  mouthY: 0.8,
  expressions: {
    grin: { open: 1.1, slant: 0.7, low: 0.12, iris: 0.82, pupil: 0.5, brow: { tilt: 0.95 }, mouth: { type: 'grin', w: 0.4, h: 0.19 }, vein: 0.5 },
    angry: { open: 0.95, slant: 0.9, low: 0.1, iris: 0.88, pupil: 0.62, brow: { tilt: 1.05 }, mouth: { type: 'grit', w: 0.22, h: 0.09, snarl: 1 }, vein: 1 },
    shout: { open: 1.05, slant: 0.85, iris: 0.82, pupil: 0.55, brow: { tilt: 1.05 }, mouth: { type: 'open', w: 0.24, h: 0.28, fangs: true, lowerTeeth: true }, vein: 0.7 },
    smirk: { open: 0.74, slant: 0.5, low: 0.22, iris: 0.92, brow: { tilt: 0.55, lift: [0, 0.07] }, mouth: { type: 'smirk', w: 0.2, side: 1 } },
    hurt: { open: [0.55, 0.32], slant: 0.25, low: 0.3, iris: 0.9, brow: { tilt: -0.15, arch: 0.04 }, mouth: { type: 'grit', w: 0.19, h: 0.07 }, sweat: 0.5 },
    focused: { open: 0.68, slant: 0.65, low: 0.24, iris: 0.9, brow: { tilt: 0.75 }, mouth: { type: 'line', w: 0.12, curve: -0.22 } },
    shocked: { open: 1.25, slant: 0.1, iris: 0.6, pupil: 0.35, brow: { y: -0.08, tilt: -0.1 }, mouth: { type: 'open', w: 0.13, h: 0.16 }, sweat: 0.7 },
    // aliases so shared poses' default faces read in character
    determined: { open: 0.85, slant: 0.8, low: 0.12, iris: 0.88, pupil: 0.65, brow: { tilt: 0.95 }, mouth: { type: 'smirk', w: 0.18, side: 1 } },
    neutral: { open: 0.78, slant: 0.45, low: 0.15, brow: { tilt: 0.5 }, mouth: { type: 'line', w: 0.12, curve: -0.15 } },
    smile: { open: 0.7, slant: 0.35, low: 0.3, brow: { tilt: 0.35, lift: [0, 0.05] }, mouth: { type: 'smirk', w: 0.2, side: 1 } },
  },
  hair: {
    vol: 0.12, sideburn: 0.22, napeY: 0.6, nape: 0.15,
    hairline: [[-82, -0.02], [-66, -0.3], [-44, -0.46], [-20, -0.54], [0, -0.56], [20, -0.54], [44, -0.46], [66, -0.3], [82, -0.02]],
    bangs: [
      { x: -0.66, y: -0.6, len: 0.5, w: 0.3, dx: -0.16, bend: -0.1, hook: -0.2, pow: 0.62, lift: 0.1 },
      { x: -0.4, y: -0.7, len: 0.64, w: 0.32, dx: -0.07, bend: 0.06, hook: 0.1, pow: 0.62 },
      { x: -0.12, y: -0.74, len: 0.72, w: 0.34, dx: 0.0, bend: 0, hook: 0, pow: 0.62 },
      { x: 0.16, y: -0.74, len: 0.7, w: 0.33, dx: 0.06, bend: -0.05, hook: 0, pow: 0.62 },
      { x: 0.44, y: -0.68, len: 0.58, w: 0.31, dx: 0.14, bend: 0.1, hook: 0.2, pow: 0.62 },
      { x: 0.68, y: -0.56, len: 0.46, w: 0.27, dx: 0.2, bend: 0.12, hook: 0.3, pow: 0.62, lift: 0.1 },
    ],
    clumps: BAKU_SPIKES,
    side: [{ a: 84, y: -0.08, len: 0.42, w: 0.2, da: 10, bend: 0.2, hook: 0.2 }],
  },
  hairTop: 0.9,
  torso: bakugoTorso,
  arm: (K) => ({
    upper: { fill: K.C.skin, shade: K.C.skinShade, rim: K.C.skinRim },
    fore: { fill: K.C.skin, shade: K.C.skinShade, rim: K.C.skinRim },
    details: (R2, A) => {
      const FU = A.FU;
      R2.ink([FU(-6, 38), FU(30, 34), FU(64, 20)], R2.iw * 0.7, 0.3, 0.5, K.C.skinDeep);
      R2.ink([FU(96, 30), FU(130, 26), FU(160, 14)], R2.iw * 0.65, 0.3, 0.5, K.C.skinDeep);
    },
  }),
  hand: (K) => ({ fill: K.C.skin, shade: K.C.skinShade, rim: K.C.skinRim }),
  props: { forearm: gauntlet },
  leg: bakugoLeg,
  extras: bakugoCollar,
  faceUnder: bakugoMask,
  faceOver: (KH, E, out) => {
    const { R, C, S, r } = KH;
    const v = Math.max(E.vein || 0, 0);
    if (v > 0.2 && KH.rc >= 24) {
      const c = S(KH.fs * 0.5, -0.5, 0.05), k = r * 0.075;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + 0.6;
        const d = [Math.cos(a), Math.sin(a)], nn = [-d[1], d[0]];
        R.ink([[c[0] + d[0] * k * 0.35 + nn[0] * k * 0.5, c[1] + d[1] * k * 0.35 + nn[1] * k * 0.5], [c[0] + d[0] * k * 0.8, c[1] + d[1] * k * 0.8], [c[0] + d[0] * k * 0.35 - nn[0] * k * 0.5, c[1] + d[1] * k * 0.35 - nn[1] * k * 0.5]], KH.hiw * 1.1, 0.3, 0.3, C.vein);
      }
    }
    faceDirt(KH);
    sweatDrops(KH, Math.max(E.sweat || 0, KH.opts.sweat || 0));
  },
  headExtras: (KH, out) => eyeGlow(KH, out, true),
  bust: bakugoBust,
  poseTweaks: {
    stance: { handR: 'claw', handL: 'claw', lean: 0.16, expr: 'grin' },
    idle: { expr: 'smirk' },
  },
  poses: {
    // one arm out with the palm forward, the other hand gripping its wrist
    apShot: () => {
      const p = { ...BASE, turn: 0.62, twist: 0.05, lean: -0.05, head: -0.1, headTurn: 0.6, sR: 1.85, eR: 0.02, wR: 1.25, handR: 'palm', sL: 1.5, eL: 0.6, handL: 'grip',
        zL: [-1, 1.1, 1.1], hL: 0.45, kL: 0.35, ftL: 0.9, hR: -0.45, kR: 0.25, aR: 0.35, ftR: 0.7, expr: 'grin' };
      const a = solve(p, BAKUGO).arm.R;
      return reachPose(p, 'L', [lerp(a.W[0], a.E[0], 0.16), lerp(a.W[1], a.E[1], 0.16)], BAKUGO, { bend: 1 });
    },
    // horizontal flight, arms back blasting
    blastFly: { air: 1, lift: 80, rot: 1.35, turn: 0.85, lean: 0.05, neck: -0.45, head: -0.85, headTurn: 0.7, sR: -0.25, eR: 0.1, wR: -1.3, handR: 'palm', sL: 0.2, eL: 0.15, wL: -1.3, handL: 'palm',
      hR: -0.1, kR: 0.5, aR: 0.9, hL: 0.12, kL: 0.9, aL: 0.8, ftR: 1, ftL: 1, windX: -1.5, expr: 'grin' },
    // spinning, arms out to the sides, palms blasting
    howitzerSpin: { air: 1, lift: 120, rot: -0.3, turn: 0.2, twist: 0.3, lean: 0.1, head: 0.1, headTurn: 0.3, sR: -1.6, eR: -0.1, wR: 1.2, handR: 'palm', sL: 1.6, eL: 0.1, wL: -1.2, handL: 'palm',
      hR: 0.5, kR: 1.4, aR: 0.6, hL: -0.1, kL: 0.9, aL: 0.7, ftR: 0.4, ftL: 0.4, expr: 'grin' },
    // both hands forward, palms out
    clusterHands: { turn: 0.6, lean: 0.2, headTurn: 0.6, sR: 1.5, eR: 0.08, wR: 1.2, handR: 'palm', sL: 1.65, eL: 0.1, wL: 1.2, handL: 'palm',
      hL: 0.5, kL: 0.55, ftL: 0.9, hR: -0.5, kR: 0.3, aR: 0.4, ftR: 0.7, expr: 'grin' },
    // palm thrust
    grenade: { turn: 0.7, twist: 0.15, lean: 0.2, headTurn: 0.7, sR: 1.62, eR: 0.05, wR: 1.35, handR: 'palm', sL: -0.7, eL: 1.3, handL: 'fist',
      hL: 0.65, kL: 0.6, ftL: 1, hR: -0.6, kR: 0.15, aR: 0.45, ftR: 0.8, expr: 'angry' },
    // arms spread wide, manic grin
    trapGrin: { turn: 0.15, lean: -0.08, head: 0.15, headTurn: 0.15, sR: -0.95, eR: -0.4, wR: 0.4, handR: 'palm', sL: 0.95, eL: 0.4, wL: -0.4, handL: 'palm',
      hR: -0.22, kR: 0.12, hL: 0.22, kL: 0.12, ftR: -0.3, ftL: 0.4, expr: 'grin' },
    // grabbing a partner's wrist and swinging up, the other palm blasting down
    launchThrow: { turn: 0.55, twist: 0.2, lean: 0.1, bend: -0.1, head: -0.3, headTurn: 0.5, sR: 2.7, eR: 0.15, wR: -0.1, handR: 'grip', sL: -0.25, eL: 0.1, wL: 1.3, handL: 'palm',
      hL: 0.55, kL: 0.75, ftL: 0.9, hR: -0.55, kR: 0.3, aR: 0.4, ftR: 0.7, expr: 'shout' },
  },
};

function bakugoTorso(K) {
  const { R, C, M } = K;
  const band = (h0, p0, h1, p1, wph) => {
    const A = [], B = [];
    for (let i = 0; i <= 6; i++) { const u = i / 6, h = lerp(h0, h1, u), ph = lerp(p0, p1, u); A.push([h, ph - wph]); B.push([h, ph + wph]); }
    return pth(R, K.surfRegion(A, B, 1));
  };
  const xs = [band(288, -70, 30, 50, 10), band(288, 70, 30, -50, 10)];
  const arms = [-1, 1].map((sg) => pth(R, K.surfRegion([[334, sg * 40], [304, sg * 50], [274, sg * 72], [244, sg * 96], [212, sg * 124]], [[334, sg * 140], [304, sg * 152], [274, sg * 164], [244, sg * 172], [212, sg * 179]])));
  const row = (h, n = 9) => Array.from({ length: n }, (_, i) => [h, lerp(-100, 100, i / (n - 1))]);
  const pants = pth(R, K.surfRegion(row(28), row(-70)));
  const belt = pth(R, K.surfRegion(row(50), row(24), 3));
  const buckle = M.surf(37, 0).vis > 0.2 ? pth(R, [[50, -8, 1], [50, 8, 1], [24, 8, 1], [24, -8, 1]].map(([h, p2, s]) => [...M.surf(h, p2, 6).p, s])) : null;
  return {
    fill: C.top, shade: C.topShade, sh: 34, rimW: 6,
    paint: (R2, mode) => {
      const ctx = R2.ctx, lit = mode === 'lit';
      ctx.fillStyle = lit ? C.top : C.topShade; ctx.fillRect(-1e4, -1e4, 2e4, 2e4);
      ctx.fillStyle = lit ? C.skin : C.skinShade; for (const p of arms) ctx.fill(p);
      ctx.fillStyle = lit ? C.x : C.xShade; for (const p of xs) ctx.fill(p);
      ctx.fillStyle = lit ? C.pants : C.pantsShade; ctx.fill(pants);
      ctx.fillStyle = lit ? C.belt : C.beltShade; ctx.fill(belt);
      if (buckle) { ctx.fillStyle = lit ? C.buckle : C.xShade; ctx.fill(buckle); }
    },
    details: (R2, P) => {
      const ctx = R2.ctx;
      R2.flush();
      ctx.strokeStyle = C.ink; ctx.lineWidth = R2.fw * 1.5;
      for (const p of [...xs, ...arms, belt]) ctx.stroke(p);
      if (buckle) ctx.stroke(buckle);
      for (const sg of [-1, 1]) for (const run of K.surfLine([[212, sg * 62], [196, sg * 42], [188, sg * 20], [192, sg * 6]], 1)) R2.ink(run, R2.iw * 0.7, 0.2, 0.4, '#3A3C44');
      grime(K, R2, P, [M.surf(140, -28).p, M.surf(96, 30).p, M.surf(230, 16).p], 46, 501);
    },
  };
}

function bakugoCollar(K) {
  const { C, M } = K;
  const top = [], bot = [];
  for (let i = 0; i <= 8; i++) {
    const ph = lerp(-96, 96, i / 8);
    top.push(M.surf(342, ph, 7, true).p);
    bot.push(M.surf(302 - 10 * Math.cos(ph * D2R), ph, 10, true).p);
  }
  K.part(K.group(0.05, 'collar'), [...top, ...bot.slice().reverse()], {
    fill: C.top, shade: C.topShade, sh: 8, rimW: 3,
    details: (R2) => { R2.ink(bot.map((q) => [q[0], q[1] - 7]), R2.iw * 1.3, 0.15, 0.15, C.x); R2.ink(top.map((q) => [q[0], q[1] + 6]), R2.iw, 0.15, 0.15, C.x); },
  });
}

// the grenade gauntlet on a forearm: an olive shell, steel caps, ridges, an orange pin ring and a lever
function gauntlet(K, side, A, F) {
  const C = K.C;
  const st = K.opts['gauntlet' + side] || 'ok';
  const g = K.group(F.z + 0.012, 'gauntlet' + side);
  const L0 = -8, L1 = 154, mu = (L0 + L1) / 2, hl = (L1 - L0) / 2;
  const hw = (u) => { const k = clamp((u - L0) / (L1 - L0), 0, 1); return 34 + 15 * Math.pow(Math.sin(k * Math.PI), 0.8) + 4 * k; };
  const shellAt = (a) => { const u = mu + Math.cos(a) * hl; return F(u, Math.sin(a) * hw(u)); };
  let shell = [];
  for (let i = 0; i < 20; i++) shell.push(shellAt((i / 20) * TAU));
  if (st === 'broken') {   // only the elbow half of the shell is left, with a jagged break
    const cut = 66;
    shell = [];
    for (let i = 0; i <= 10; i++) { const a = Math.PI / 2 + (i / 10) * Math.PI; shell.push(shellAt(a)); }
    shell = shell.filter((q, i) => i === 0 || i === 10 || true);
    const top = F(cut, hw(cut)), bot = F(cut, -hw(cut));
    const jag = [];
    for (let i = 0; i <= 6; i++) { const v = lerp(-hw(cut), hw(cut), i / 6); jag.push(F(cut + (i % 2 ? 16 : -6) + 8 * hsgn(41, i, side === 'R' ? 1 : 2), v, 1)); }
    shell = [F(L0, 0), ...[0.6, 0.75, 0.9].map((k) => F(lerp(L0, cut, 1 - k), -hw(lerp(L0, cut, 1 - k)) * Math.sin(k * Math.PI / 2 + 0.6))), bot, ...jag, top,
      ...[0.9, 0.75, 0.6].map((k) => F(lerp(L0, cut, 1 - k), hw(lerp(L0, cut, 1 - k)) * Math.sin(k * Math.PI / 2 + 0.6)))];
  }
  K.part(g, shell, {
    fill: C.gauntlet, shade: C.gauntletShade, sh: 13, rimW: 4.5,
    details: (R2, P) => {
      R2.ctx.save(); R2.ctx.clip(P.path);
      for (const u of [30, 62, 94, 124]) {
        if (st === 'broken' && u > 60) continue;
        const h = hw(u), pts = [];
        for (let i = 0; i <= 6; i++) { const v = lerp(-h, h, i / 6); pts.push(F(u + 7 * (1 - (v / h) ** 2), v)); }
        R2.ink(pts, R2.iw * 0.9, 0.1, 0.1);
      }
      R2.ink([F(20, -hw(20) * 0.55), F(70, -hw(70) * 0.6), F(120, -hw(120) * 0.55)], R2.iw * 1.4, 0.4, 0.4, mixHex(C.gauntlet, '#FFFFFF', 0.3));
      if (st === 'cracked') {
        const c = F(96, 14);
        const br = [[F(96, 14), F(108, 22), F(116, 18), F(128, 34)], [F(96, 14), F(84, 30), F(78, 46)], [F(96, 14), F(90, 2), F(98, -10), F(92, -22)]];
        for (const b of br) R2.ink(b, R2.iw * 1.1, 0.05, 0.5);
        R2.poly([c, F(104, 22), F(100, 30), F(92, 24)], C.gauntletDark);
      }
      if (st === 'broken') R2.blob([F(56, -hw(56)), F(74, -hw(56)), F(74, hw(56)), F(56, hw(56))], C.gauntletDark);
      R2.flush(); R2.ctx.restore();
    },
  });
  // steel caps at both ends
  const capP = (u0, u1, w0, w1) => [F(u0, -w0, 1), F(u1, -w1), F(u1 + 6, 0), F(u1, w1), F(u0, w0, 1), F(u0 - 4, 0)];
  const steel = { fill: C.steel, shade: C.steelShade, sh: 7, rimW: 3, rim: C.steelHi, edge: K.R.ow * 0.6 };
  K.part(g, capP(-16, 4, 26, 32), steel);
  if (st !== 'broken') {
    K.part(g, capP(134, 156, 38, 30), steel);
    // the pin: lever along the back of the gauntlet and an orange ring
    const hb = hw(110);
    K.part(g, [F(88, -hb - 2), F(146, -hw(146) - 6), F(150, -hw(146) + 2), F(92, -hb + 6)], { ...steel, edge: K.R.ow * 0.5 });
    const rc = F(128, -hw(128) - 14), rr = 12;
    const ring = Array.from({ length: 10 }, (_, i) => [rc[0] + Math.cos((i / 10) * TAU) * rr, rc[1] + Math.sin((i / 10) * TAU) * rr]);
    K.part(K.group(F.z + 0.014, 'pin' + side), ring, {
      fill: C.pin, shade: C.pinShade, sh: 4, rimW: 2,
      details: (R2) => { const h = R2.blob(ring.map((q) => [rc[0] + (q[0] - rc[0]) * 0.45, rc[1] + (q[1] - rc[1]) * 0.45]), C.gauntletDark); if (h) R2.stroke(h, R2.fw); },
    });
  } else {
    K.part(g, capP(136, 154, 30, 26), { ...steel, fill: C.steelShade });
  }
}

function bakugoLeg(K, side) {
  const { C } = K;
  return {
    fill: C.pants, shade: C.pantsShade,
    details: (R2, LL, P) => {
      const { FT, FS, lv } = LL;
      const vc = lerp(side === 'R' ? -24 : 24, 2, lv);
      const pk = [FT(74, vc - 22), FT(74, vc + 22), FT(148, vc + 20), FT(156, vc), FT(148, vc - 20)];
      const pp = R2.blob(pk, C.pocket);
      if (pp) R2.stroke(pp, R2.fw * 1.3);
      R2.ink([FT(90, vc - 22), FT(88, vc), FT(90, vc + 22)], R2.fw * 1.2, 0.2, 0.2);
      const kc = lerp(0, 15, lv), kw = lerp(30, 22, lv);
      const pad = [FS(-36, kc - kw * 0.7), FS(-40, kc), FS(-36, kc + kw * 0.7), FS(4, kc + kw), FS(44, kc + kw * 0.75), FS(54, kc), FS(44, kc - kw * 0.75), FS(4, kc - kw)];
      const kp = R2.blob(pad, C.knee);
      if (kp) R2.stroke(kp, R2.fw * 1.5);
      R2.ink([FS(-24, kc - kw * 0.4), FS(-10, kc), FS(-24, kc + kw * 0.4)], R2.iw * 0.9, 0.3, 0.3, C.steelHi);
      if (P) grime(K, R2, P, [FT(120, -10), FS(120, 0)], 38, 600 + (side === 'R' ? 0 : 40));
    },
    boot: {
      top: 160, fill: C.boot, shade: C.bootShade, sole: C.sole,
      details: (R2, LL, FF, sv) => {
        const FS = LL.FS;
        R2.blob([FS(160, -32), FS(176, -32), FS(176, 32), FS(160, 32)], C.bootTrim);
        R2.ink([FF(lerp(14, 6, sv), lerp(-28, 44, sv)), FF(lerp(24, 18, sv), lerp(0, 74, sv)), FF(lerp(30, 30, sv), lerp(28, 94, sv))], R2.iw * 1.5, 0.2, 0.2, C.bootTrim);
      },
    },
  };
}

function bakugoMask(KH, E) {
  const o = KH.opts;
  if (o.mask === false || o.mask === 'down') return;
  const { R, C, S, r } = KH;
  const tilt = E.brow?.tilt || 0;
  const pts = [];
  const tops = [[-1.0, -0.2, 1], [-0.82, -0.06], [-0.56, -0.08], [-0.28, -0.02 + tilt * 0.05], [0, 0.08 + tilt * 0.05, 1], [0.28, -0.02 + tilt * 0.05], [0.56, -0.08], [0.82, -0.06], [1.0, -0.2, 1]];
  for (const [x, y, s] of tops) pts.push(S(x, y, 0.03, !!s));
  for (const [x, y] of [[0.9, 0.24], [0.64, 0.43], [0.32, 0.45], [0.13, 0.35], [0, 0.32], [-0.13, 0.35], [-0.32, 0.45], [-0.64, 0.43], [-0.9, 0.24]]) pts.push(S(x, y, 0.03));
  const p = R.blob(pts, C.mask, 0.9);
  if (!p) return;
  R.ctx.save();
  R.ctx.clip(p);
  R.ctx.strokeStyle = C.maskTrim; R.ctx.lineWidth = Math.max(R.iw * 1.6, 0.06 * r);
  R.ctx.stroke(p);
  R.ctx.restore();
  R.stroke(p, KH.hfw * 1.2);
}

function bakugoBust(K, KB) {
  const { C } = K, { B, r } = KB;
  K.part(K.group(-0.02, 'shoulders'), [B(-0.55, 1.62), B(-1.7, 1.9), B(-2.75, 2.3), B(-3.3, 3.0), B(-3.5, 6.5), B(3.5, 6.5), B(3.3, 3.0), B(2.75, 2.3), B(1.7, 1.9), B(0.55, 1.62)], {
    fill: C.skin, shade: C.skinShade, sh: 0.28 * r, rimW: 0.05 * r, rim: C.skinRim,
    details: (R2) => { for (const sd of [-1, 1]) R2.ink([B(sd * 2.1, 2.5), B(sd * 2.6, 3.3), B(sd * 2.75, 4.4)], R2.iw * 0.8, 0.3, 0.4, C.skinDeep); },
  });
  const top = [B(-0.7, 1.62), B(-1.25, 1.78), B(-1.5, 2.35), B(-1.9, 3.25), B(-2.35, 4.25), B(-2.55, 6.6), B(2.55, 6.6), B(2.35, 4.25), B(1.9, 3.25), B(1.5, 2.35), B(1.25, 1.78), B(0.7, 1.62)];
  K.part(K.group(0, 'top'), top, {
    fill: C.top, shade: C.topShade, sh: 0.25 * r, rimW: 0.045 * r,
    details: (R2, P) => {
      R2.ctx.save(); R2.ctx.clip(P.path);
      for (const sd of [-1, 1]) {
        const a = B(sd * -1.35, 1.9), b = B(sd * 2.0, 6.4);
        const d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(d[0], d[1]), nn = [-d[1] / l * 0.2 * r, d[0] / l * 0.2 * r];
        const xb = R2.blob([[a[0] + nn[0], a[1] + nn[1], 1], [b[0] + nn[0], b[1] + nn[1], 1], [b[0] - nn[0], b[1] - nn[1], 1], [a[0] - nn[0], a[1] - nn[1], 1]], C.x);
        if (xb) R2.stroke(xb, R2.iw);
      }
      R2.flush(); R2.ctx.restore();
    },
  });
  K.part(K.group(0.05, 'collar'), [B(-0.64, 1.15), B(0.64, 1.15), B(0.78, 1.85), B(0, 1.98), B(-0.78, 1.85)], {
    fill: C.top, shade: C.topShade, sh: 0.1 * r, rimW: 0.03 * r,
    details: (R2) => { R2.ink([B(-0.74, 1.74), B(0, 1.86), B(0.74, 1.74)], R2.iw * 1.4, 0.15, 0.15, C.x); R2.ink([B(-0.6, 1.25), B(0.6, 1.25)], R2.iw, 0.15, 0.15, C.x); },
  });
}

registerDesign(BAKUGO);

export { DEKU, BAKUGO };
