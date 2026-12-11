// The 'naoya' fighter slot of the fight-vs video: a tall, lean (180 cm) unarmed speed fighter in traditional
// dress, drawn in code on the shared rig. Appearance (hair, face, palette) is a simple PLACEHOLDER of our own;
// the structure is final: a haori over a kimono with an obi, the haori's skirt and wide sleeves as wind-driven
// cloth, wide pleated hakama over each leg, tabi with thong sandals, earrings on both ears.
//
// Options (drawFighter opts): sleeves = 'full' | 'torn' (ragged sleeve hems) | 'none' (no hanging sleeves);
//   haori = true | false (false: kimono only, no haori skirt); earrings = number per ear (default 3).
//   (dirt, sweat, wind, flat, silhouette, colors, ... as for every fighter)
// Poses: sleeves (smug stand, hands inside the sleeves), sit (on a ledge / tank edge, hands in the sleeves),
//   dash (low sprint, arms trailing), palmTouch (arm out, palm reaching), palmStrike, frameKick (spinning kick),
//   bored (slouched, head tilted), furious (hunched, fists clenched).
// Expressions: smirk (default), bored, angry (vein), shout, hurt, shocked, out (eyes closed, dazed);
//   aliases for the shared poses: neutral, determined, focused, smile.
// Registered with the rig on import; shots use fighters.mjs. Everything is a pure function of its arguments.

import { Path2D } from '../../../engine/canvas.mjs';
import { TAU, clamp, lerp, sstep, crClosed, hsgn, T_ROWS, scaleRows, registerDesign } from './rig.mjs';
import { pick, ellPts, grime, faceDirt, sweatDrops, veinMark } from './aot.mjs';

const pth = (R, pts) => { const p = new Path2D(); crClosed(p, R.wob(pts)); return p; };

// ================================================================================================ palette (placeholder)
const NAO_C = {
  skin: '#F0D3BF', skinShade: '#C79C8F', skinRim: '#FFE9D6', skinDeep: '#A3736A',
  hair: '#F2DA8C', hairShade: '#BE9F52', hairHi: '#FFF4C8', hairRim: '#FFF8DE', hairLine: '#5A4518', brow: '#2A2316',
  eye: '#6A5546', eyeDark: '#3A2C22', eyeLight: '#B8A08A', eyeLine: '#1A120C', eyeGlow: '#F2E6D8',
  haori: '#22232B', haoriShade: '#121318', haoriFold: '#1A1B22', haoriLining: '#3A3644', haoriTrim: '#3C3D49',
  kimono: '#2F2E38', kimonoShade: '#1C1B22', collar: '#E6E1D6', collarShade: '#B2AC9F',
  obi: '#4A4757', obiShade: '#2C2A35', himo: '#D7D1C2', himoShade: '#9E9888',
  hakama: '#282730', hakamaShade: '#16161B', pleat: '#3D3C48',
  tabi: '#ECE8E0', tabiShade: '#B5AFA5', sole: '#4C3828', strap: '#2C2A33',
  earring: '#D9C57E', earringShade: '#8E7B3C',
  vein: '#C8303A', tear: '#0E0F14', suit: '#22232B', suitShade: '#121318',
};

// placeholder hair: short, swept back
const NAO_CLUMPS = [-150, -126, -102, -78, -54, -30, -6, 18, 42, 66, 90, 114, 138, 160].map((th, i) => ({
  th, len: 0.5 + 0.18 * Math.cos((th + 20) * Math.PI / 180) + 0.06 * hsgn(61, i, 1), w: 0.44, tilt: -0.75, bend: 0.25, hook: -0.5,
  droop: Math.abs(th) > 110 ? 0.35 : 0, back: Math.abs(th) > 118, pow: 0.8, rr: 0.86, yawK: 0.25,
}));

const sleeveMode = (K) => pick(K.opts.sleeves, 'full');
const haoriOn = (K) => pick(K.opts.haori, true) !== false;

const NAOYA = {
  name: 'naoya', height: 180, seed: 61,
  colors: NAO_C,
  build: { shoulders: 1.02, arm: 1.22, leg: 1.0, hand: 1.0, head: 0.98, neck: 1.02 },
  rows: scaleRows(T_ROWS, { shoulders: 1.04, chest: 0.98, waist: 0.92, hips: 1.0 }),
  defaults: { expression: 'smirk' },
  eye: {
    x: 0.41, y: 0.25, w: 0.4, h: 0.32, lash: 1.1, lowW: 0.8,
    up: [[-1, 0.3], [-0.7, -0.04], [-0.2, -0.3], [0.35, -0.42], [0.8, -0.45], [1.12, -0.4]],
    lo: [[-1, 0.3], [-0.55, 0.55], [0.05, 0.6], [0.6, 0.42], [0.95, 0.06], [1.12, -0.4]],
    iris: { rx: 0.42, ry: 0.62, cy: 0.08 }, flick: [[1.06, -0.42], [1.4, -0.66]],
  },
  browShape: { x0: 0.15, x1: 0.72, y: -0.1, arch: 0.03, w: 0.75, rise: 0.06 },
  browsOverHair: true,
  mouthY: 0.81,
  expressions: {
    smirk: { open: 0.6, slant: 0.4, low: 0.26, iris: 0.92, pupil: 0.78, brow: { tilt: 0.25, lift: [0.06, 0] }, mouth: { type: 'smirk', w: 0.17, side: 1 } },
    bored: { open: 0.38, slant: 0.1, low: 0.15, iris: 0.95, brow: { y: 0.04, tilt: -0.05 }, mouth: { type: 'line', w: 0.1, curve: -0.12, skew: 0.25 } },
    angry: { open: 0.86, slant: 0.85, low: 0.12, iris: 0.8, pupil: 0.58, brow: { y: 0.03, tilt: 1.05 }, mouth: { type: 'grit', w: 0.2, h: 0.08, snarl: 1 }, vein: 1 },
    shout: { open: 0.92, slant: 0.75, low: 0.06, iris: 0.82, pupil: 0.6, brow: { y: 0.02, tilt: 0.95 }, mouth: { type: 'open', w: 0.2, h: 0.22, fangs: true, lowerTeeth: true }, vein: 0.5 },
    hurt: { open: [0.5, 0.25], slant: 0.2, low: 0.3, iris: 0.9, brow: { tilt: -0.3, arch: 0.04 }, mouth: { type: 'grit', w: 0.16, h: 0.07 }, sweat: 0.6 },
    shocked: { open: 1.15, slant: 0, iris: 0.6, pupil: 0.4, brow: { y: -0.08, tilt: -0.2, arch: 0.06 }, mouth: { type: 'open', w: 0.12, h: 0.14 }, sweat: 0.7 },
    out: { open: 0, brow: { y: 0.03, tilt: -0.35 }, mouth: { type: 'o', w: 0.055, h: 0.06 } },
    // aliases so the shared poses' default faces stay in character
    neutral: { open: 0.56, slant: 0.3, low: 0.22, iris: 0.92, brow: { tilt: 0.15 }, mouth: { type: 'smirk', w: 0.13, side: 1 } },
    determined: { open: 0.72, slant: 0.6, low: 0.18, iris: 0.88, pupil: 0.7, brow: { tilt: 0.7 }, mouth: { type: 'smirk', w: 0.16, side: 1 } },
    focused: { open: 0.62, slant: 0.55, low: 0.24, iris: 0.9, brow: { tilt: 0.6 }, mouth: { type: 'line', w: 0.11, curve: -0.15 } },
    smile: { open: 0.5, slant: 0.2, low: 0.34, brow: { tilt: 0.1, lift: [0.05, 0] }, mouth: { type: 'smirk', w: 0.18, side: 1 } },
  },
  hair: {
    vol: 0.12, sideburn: 0.26, napeY: 0.6, nape: 0.12,
    hairline: [[-82, -0.04], [-66, -0.36], [-44, -0.56], [-20, -0.68], [0, -0.7], [20, -0.68], [44, -0.56], [66, -0.36], [82, -0.04]],
    bangs: [
      { x: 0.3, y: -0.76, len: 0.5, w: 0.2, dx: 0.2, bend: 0.4, hook: 0.6, lift: 0.12 },
      { x: -0.5, y: -0.66, len: 0.3, w: 0.24, dx: -0.1, bend: -0.2, hook: -0.3, lift: 0.14 },
    ],
    clumps: NAO_CLUMPS,
    side: [{ a: 86, y: -0.1, len: 0.36, w: 0.15, da: 4, bend: 0.2, hook: 0.3 }],
  },
  hairTop: 0.55,
  torso: naoTorso,
  arm: naoArm,
  hand: (K) => ({ fill: K.C.skin, shade: K.C.skinShade, rim: K.C.skinRim }),
  leg: naoLeg,
  cloth: naoCloth,
  headExtras: (KH) => { earrings(KH); veinMark(KH, KH.E.vein || 0); },
  faceOver: (KH, E) => { faceDirt(KH); sweatDrops(KH, Math.max(E.sweat || 0, KH.opts.sweat || 0)); },
  bust: naoBust,
  poseTweaks: {
    stance: { handR: 'palm', handL: 'open', wR: 0.6, expr: 'smirk' },
    idle: { expr: 'smirk' },
  },
  poses: {
    // smug stand, hands tucked into the opposite sleeves (hands hidden behind the forearms)
    sleeves: { turn: 0.4, lean: -0.06, bend: -0.04, head: -0.12, headTurn: 0.35, lookX: 0.2,
      sR: 0.22, eR: 1.38, wR: 0, handR: 'fist', sL: 0.12, eL: -1.42, wL: 0, handL: 'fist', zR: [1, 0.9, -0.4], zL: [-1, 0.6, -0.4],
      hR: -0.12, kR: 0.04, hL: 0.2, kL: 0.15, ftR: 0.1, ftL: 0.5, expr: 'smirk' },
    // sitting on an edge, legs hanging, hands in the sleeves (anchor 'pelvis' on the edge)
    sit: { turn: 0.4, lean: -0.08, bend: 0.02, head: -0.08, headTurn: 0.35, lookX: 0.15,
      sR: 0.25, eR: 1.32, handR: 'fist', sL: 0.15, eL: -1.45, handL: 'fist', zR: [1, 0.9, -0.4], zL: [-1, 0.6, -0.4],
      hR: 1.5, kR: 1.3, aR: 0.25, ftR: 0.6, hL: 1.32, kL: 1.12, aL: 0.3, ftL: 0.8, expr: 'smirk' },
    // low sprint, arms trailing behind
    dash: { turn: 0.85, rot: 0.25, lean: 0.55, bend: 0.1, neck: -0.2, head: -0.22, headTurn: 0.75, lookX: 0.4,
      sR: -1.25, eR: 0.25, wR: -0.2, handR: 'open', sL: -1.05, eL: 0.35, handL: 'open',
      hR: 1.15, kR: 1.3, aR: 0.2, ftR: 1, hL: -0.95, kL: 0.65, aL: 0.8, ftL: 1, windX: -1.6, expr: 'smirk' },
    // arm extended, palm reaching
    palmTouch: { turn: 0.7, lean: 0.2, bend: 0.05, headTurn: 0.68, lookX: 0.6,
      sR: 1.62, eR: 0.06, wR: 1.25, handR: 'palm', sL: -0.3, eL: 0.4, handL: 'open',
      hL: 0.55, kL: 0.5, aL: -0.1, ftL: 0.95, hR: -0.5, kR: 0.25, aR: 0.4, ftR: 0.75, expr: 'smirk' },
    // a driving palm strike, the other fist pulled back to the hip
    palmStrike: { turn: 0.75, twist: 0.2, lean: 0.25, bend: 0.08, headTurn: 0.7, lookX: 0.6,
      sR: 1.6, eR: 0.04, wR: 1.35, handR: 'palm', sL: -0.65, eL: 1.7, handL: 'fist',
      hL: 0.75, kL: 0.75, aL: -0.15, ftL: 1, hR: -0.75, kR: 0.12, aR: 0.5, ftR: 0.85, windX: -0.8, expr: 'shout' },
    // spinning kick: airborne, the near leg whipping round high
    frameKick: { air: 1, lift: 40, rot: -0.2, turn: 0.95, twist: -0.4, lean: -0.5, bend: -0.15, head: 0.25, headTurn: 0.8, lookX: 0.6,
      hR: 1.8, kR: 0.1, aR: 0.5, ftR: 1, hL: -0.15, kL: 1.1, aL: 0.6, ftL: 0.8, zlR: 0.6,
      sR: -1.5, eR: 0.5, handR: 'open', sL: 0.9, eL: 1.0, handL: 'fist', windX: -1.2, windY: -0.3, expr: 'shout' },
    // slouched, head tilted, arms hanging
    bored: { turn: 0.3, lean: -0.04, bend: 0.18, neck: 0.1, head: 0.28, headTurn: 0.25, lookX: -0.3, lookY: 0.1,
      sR: -0.04, eR: 0.12, wR: 0.1, handR: 'open', sL: 0.06, eL: 0.15, handL: 'open',
      hR: -0.16, kR: 0.02, hL: 0.22, kL: 0.2, aL: 0.1, ftR: 0.1, ftL: 0.6, expr: 'bored' },
    // hunched, fists clenched
    furious: { turn: 0.55, lean: 0.35, bend: 0.25, neck: -0.25, head: 0.05, headTurn: 0.5, lookY: -0.3,
      sR: 0.35, eR: 0.55, wR: -0.1, handR: 'fist', sL: 0.45, eL: 0.6, handL: 'fist',
      hR: -0.4, kR: 0.4, aR: 0.25, ftR: 0.6, hL: 0.45, kL: 0.5, ftL: 0.85, expr: 'angry' },
  },
};

// ================================================================================================ costume hooks
function band(K, h0, p0, h1, p1, wph, n = 6) {
  const A = [], B = [];
  for (let i = 0; i <= n; i++) { const u = i / n, h = lerp(h0, h1, u), ph = lerp(p0, p1, u); A.push([h, ph - wph]); B.push([h, ph + wph]); }
  return pth(K.R, K.surfRegion(A, B, 1));
}

function naoTorso(K) {
  const { R, C, M } = K;
  const on = haoriOn(K);
  // the front opening between the haori lapels (kimono), the crossed under-collar, the throat, the obi
  const opening = pth(R, K.surfRegion([[322, -36], [250, -27], [170, -21], [100, -18], [-30, -16]], [[322, 36], [250, 27], [170, 21], [100, 18], [-30, 16]]));
  const throat = pth(R, K.surfRegion([[324, -26], [276, -13], [226, 2]], [[324, 26], [276, 13], [232, 1]]));
  const colR = band(K, 324, -30, 214, 8, 4.5), colL = band(K, 324, 30, 226, -4, 4.5);
  const row = (h, n = 9) => Array.from({ length: n }, (_, i) => [h, lerp(-100, 100, i / (n - 1))]);
  const obi = pth(R, K.surfRegion(row(104), row(66), 2));
  const hak = pth(R, K.surfRegion(row(66), row(-40)));
  const lapR = band(K, 322, -38, -30, -18, 5), lapL = band(K, 322, 38, -30, 18, 5);
  const knot = M.surf(196, 0, 8);
  return {
    fill: C.haori, shade: C.haoriShade, sh: 34, rimW: 6,
    paint: (R2, mode) => {
      const ctx = R2.ctx, lit = mode === 'lit';
      ctx.fillStyle = lit ? C.haori : C.haoriShade; ctx.fillRect(-1e4, -1e4, 2e4, 2e4);
      ctx.save();
      if (on) ctx.clip(opening);
      ctx.fillStyle = lit ? C.kimono : C.kimonoShade; ctx.fillRect(-1e4, -1e4, 2e4, 2e4);
      ctx.fillStyle = lit ? C.obi : C.obiShade; ctx.fill(obi);
      ctx.fillStyle = lit ? C.hakama : C.hakamaShade; ctx.fill(hak);
      ctx.restore();
      ctx.fillStyle = lit ? C.skin : C.skinShade; ctx.fill(throat);
      ctx.fillStyle = lit ? C.collar : C.collarShade; ctx.fill(colR); ctx.fill(colL);
      if (on) { ctx.fillStyle = lit ? C.haoriTrim : C.haoriShade; ctx.fill(lapR); ctx.fill(lapL); }
    },
    details: (R2, P) => {
      const ctx = R2.ctx;
      R2.flush();
      ctx.strokeStyle = C.ink; ctx.lineWidth = R2.fw * 1.3;
      for (const p of [colR, colL, obi]) ctx.stroke(p);
      if (on) { ctx.stroke(lapR); ctx.stroke(lapL); }
      // the haori tie cord across the opening
      if (on && knot.vis > 0.25) {
        const a = M.surf(198, -22, 8).p, b = M.surf(198, 22, 8).p, c = knot.p;
        R2.ink([a, [c[0], c[1] + 5], b], R2.iw * 1.4, 0.1, 0.1, C.himo);
        R2.blob(ellPts(c, 9, 7, [1, 0], 8), C.himo);
        R2.ink([c, [c[0] - 4, c[1] + 22]], R2.iw * 1.2, 0.1, 0.6, C.himo);
      }
      for (const sg of [-1, 1]) for (const run of K.surfLine([[290, sg * 60], [230, sg * 70], [150, sg * 66]], 1)) R2.ink(run, R2.iw * 0.6, 0.3, 0.4, C.haoriFold);
      grime(K, R2, P, [M.surf(150, -40).p, M.surf(90, 40).p, M.surf(240, 30).p], 46, 701);
    },
  };
}

// the hanging part of a wide sleeve: a cloth sheet from the forearm's lower edge (under the forearm)
function sleeveFlap(K, side, A) {
  const mode = sleeveMode(K);
  if (mode === 'none' || !K.M) return;
  const { C } = K, FF = A.FF;
  const vs = FF.n[1] >= 0 ? 1 : -1;
  const roots = [];
  for (let i = 0; i < 5; i++) roots.push(FF(lerp(-8, 140, i / 4), vs * 26));
  const torn = mode === 'torn';
  const sh = K.sheet({ roots, len: 150, segs: 4, ragged: clamp((torn ? 0.6 : 0.03) + 0.3 * K.dirt, 0, 1), spread: 0.15, stiff: 0.35, flutter: 1.4, seed: side === 'R' ? 11 : 12,
    lens: [0.5, 0.85, 1, 1, 0.92] });
  const g = K.group(A.z[1] - 0.003, 'sleeve' + side);
  const tube = [FF(-10, -30 * vs), FF(146, -28 * vs), FF(146, 28 * vs), FF(-10, 30 * vs)];
  K.part(g, [tube, sh.outline], {
    fill: C.haori, shade: C.haoriShade, sh: 14, rimW: 4,
    details: (R2, P) => {
      R2.ctx.save(); R2.ctx.clip(P.path);
      for (const f of sh.folds) R2.blob(f, C.haoriFold);
      R2.flush(); R2.ctx.restore();
      R2.ink(sh.strands[2].slice(1, -1), R2.iw * 0.7, 0.4, 0.3, C.haoriLining);
    },
  });
}

function naoArm(K, side, A) {
  const { C } = K;
  const FF = A.FF, FU = A.FU;
  sleeveFlap(K, side, A);
  const upperDeco = (R2) => { R2.ink([FU(150, 24), FU(176, 14), FU(190, 24)], R2.iw * 0.6, 0.3, 0.3, C.haoriFold); };
  const foreDeco = (R2, P) => {
    if (!P) return;
    R2.ctx.save(); R2.ctx.clip(P.path);
    R2.blob([FF(136, -44), FF(160, -44), FF(160, 44), FF(136, 44)], C.haoriLining);
    R2.flush(); R2.ctx.restore();
    grime(K, R2, P, [FU(110, 0)], 30, 720 + (side === 'R' ? 0 : 50));
  };
  return {
    upper: { fill: C.haori, shade: C.haoriShade }, fore: { fill: C.haori, shade: C.haoriShade },
    detailsU: (R2) => upperDeco(R2),
    details: (R2, A2, P) => { foreDeco(R2, P); if (A.gU === A.gF) upperDeco(R2); },
  };
}

// wide pleated hakama over each leg, tabi with thong sandals
function naoLeg(K, side, LL) {
  const { C, p } = K;
  const { FT, FS, tA, tB, sA, sB } = LL;
  const kT = 1.42, fl = (u) => 1.45 + 1.15 * sstep(10, 205, u);
  const thigh = [FT(-36, 0), ...tA.map(([u, v]) => FT(u, v * kT + 6)), FT(268, 0), ...tB.slice().reverse().map(([u, v]) => FT(u, -v * kT - 6))];
  const sa = sA.filter(([u]) => u <= 190), sb = sB.filter(([u]) => u <= 190);
  const va = sA[sA.length - 1][1], vb = sB[sB.length - 1][1];
  const hem = 208;
  const shin = [FS(-24, 0), ...sa.map(([u, v]) => FS(u, v * fl(u) + 8)), FS(hem, va * fl(hem) + 12, 1), FS(hem + 4, 0),
    FS(hem, -vb * fl(hem) - 12, 1), ...sb.slice().reverse().map(([u, v]) => FS(u, -v * fl(u) - 8))];
  K.part(K.group(p['zl' + side] + 0.004, 'hakama' + side), [thigh, shin], {
    fill: C.hakama, shade: C.hakamaShade, sh: 22, rimW: 5,
    details: (R2, P) => {
      for (const k of [-0.55, -0.15, 0.3, 0.7]) {
        R2.ink([FT(60, k * 40), FT(180, k * 50), FS(40, k * 50), FS(hem - 10, k * (k < 0 ? vb : va) * fl(hem))], R2.iw * 0.7, 0.4, 0.2, C.pleat);
      }
      grime(K, R2, P, [FT(130, 0), FS(120, 0)], 40, 760 + (side === 'R' ? 0 : 40));
    },
  });
  return {
    fill: C.hakama, shade: C.hakamaShade,
    boot: {
      top: 196, fill: C.tabi, shade: C.tabiShade, sole: C.sole,
      details: (R2, LL2, FF, sv) => {
        // thong strap: from between the toes back to both sides of the instep
        const t0 = FF(lerp(30, 22, sv), lerp(-6, 84, sv));
        R2.ink([FF(lerp(26, 26, sv), lerp(-30, 40, sv)), t0, FF(lerp(26, 22, sv), lerp(26, 52, sv))], R2.ow * 0.8, 0.1, 0.1, C.strap);
        R2.ink([FF(lerp(10, 6, sv), lerp(2, 88, sv)), FF(lerp(28, 24, sv), lerp(2, 90, sv))], R2.fw * 1.2, 0.3, 0.3, C.tabiShade);
      },
    },
  };
}

// the haori skirt: a back panel (behind the legs) and the near front panel (over the near thigh)
function naoCloth(K) {
  if (!haoriOn(K)) return;
  const { C, J } = K, M = J.M;
  const n = 7, roots = [];
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    let ph = lerp(-96, -264, u);
    if (ph < -180) ph += 360;
    const q = M.surf(56, ph).p, c = M.at(56, 0);
    roots.push([c[0] + (q[0] - c[0]) * 1.12, c[1] + (q[1] - c[1]) * 1.12]);
  }
  const rag = clamp(0.03 + 0.45 * K.dirt, 0, 1);
  const back = K.sheet({ roots, len: 400, segs: 6, ragged: rag, spread: 0.55, stiff: 0.55, seed: 8 });
  const deco = (sh, nn) => (R2, P) => {
    R2.ctx.save(); R2.ctx.clip(P.path);
    for (const f of sh.folds) R2.blob(f, C.haoriFold);
    R2.flush(); R2.ctx.restore();
    for (let i = 1; i < nn - 1; i++) R2.ink(sh.strands[i].slice(2, -1), R2.iw * 0.7, 0.4, 0.3, C.haoriLining);
  };
  K.part(K.group(-3, 'haoriBack'), back.outline, { fill: C.haori, shade: C.haoriShade, sh: 24, rimW: 5, details: deco(back, n) });
  const fr = [];
  for (let i = 0; i < 4; i++) fr.push(M.surf(58, lerp(-20, -98, i / 3), 6, true).p);
  const front = K.sheet({ roots: fr, len: 380, segs: 6, ragged: rag, spread: 0.3, stiff: 0.6, seed: 9 });
  K.part(K.group(-0.3, 'haoriFront'), front.outline, { fill: C.haori, shade: C.haoriShade, sh: 18, rimW: 5, details: deco(front, 4) });
}

// earrings: a row of small rings down each visible ear (opts.earrings = count per ear)
function earrings(KH) {
  const n = clamp(Math.round(pick(KH.K.opts.earrings, 3)), 0, 5);
  if (!n) return;
  const { C, T, P3l, r } = KH;
  for (const sd of [-1, 1]) {
    const dep = KH.depthAt(sd * 97, 0.22);
    if (dep < -0.3) continue;
    const rings = [];
    for (let k = 0; k < n; k++) {
      const q = P3l(sd * 101, 0.44 - k * 0.11, 0.08, false), c = T(q[0], q[1]);
      const rr = r * (k === 0 ? 0.06 : 0.04);
      rings.push(ellPts([c[0], c[1] + (k === 0 ? rr * 0.6 : 0)], rr, rr, [1, 0], 8));
    }
    const g = KH.group(dep > 0.1 ? KH.z + 0.012 : KH.z - 0.04, 'earrings');
    g.ow = 0.45;
    KH.part(g, rings, { fill: C.earring, shade: C.earringShade, sh: 0.02 * r, rimW: 0.008 * r });
  }
}

function naoBust(K, KB) {
  const { C } = K, { B, r } = KB;
  const on = haoriOn(K);
  K.part(K.group(0, 'bust'), [B(-0.55, 1.62), B(-1.7, 1.9), B(-2.75, 2.3), B(-3.3, 3.0), B(-3.5, 6.5), B(3.5, 6.5), B(3.3, 3.0), B(2.75, 2.3), B(1.7, 1.9), B(0.55, 1.62)], {
    fill: on ? C.haori : C.kimono, shade: on ? C.haoriShade : C.kimonoShade, sh: 0.3 * r, rimW: 0.05 * r,
    details: (R2, P) => {
      R2.ctx.save(); R2.ctx.clip(P.path);
      if (on) R2.blob([B(-1.15, 1.6), B(1.15, 1.6), B(0.85, 6.6), B(-0.85, 6.6)], C.kimono);
      R2.blob([B(-0.6, 1.5), B(0.6, 1.5), B(0.12, 3.3), B(-0.05, 3.3)], C.skin);
      for (const sd of [-1, 1]) {
        const cb = R2.blob([B(sd * 0.62, 1.5), B(sd * 0.86, 1.56), B(sd * -0.02, 3.45), B(sd * -0.22, 3.35)], C.collar);
        if (cb) R2.stroke(cb, R2.iw * 0.9);
        if (on) { const lp = R2.blob([B(sd * 1.15, 1.6), B(sd * 1.42, 1.66), B(sd * 1.05, 6.6), B(sd * 0.82, 6.6)], C.haoriTrim); if (lp) R2.stroke(lp, R2.iw * 0.9); }
      }
      R2.flush(); R2.ctx.restore();
      for (const sd of [-1, 1]) R2.ink([B(sd * 2.1, 2.5), B(sd * 2.6, 3.4), B(sd * 2.8, 4.6)], R2.iw * 0.7, 0.3, 0.4, C.haoriFold);
    },
  });
}

registerDesign(NAOYA);

export { NAOYA };
