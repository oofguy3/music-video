// The fighters of the fight-vs video: the public facade every shot imports. Our own original anime designs
// drawn in code on the shared rig (rig.mjs); heroes.mjs registers 'deku' and 'bakugo', later files add
// 'levi', 'mikasa' and 'naoya' (import them below). Everything is pure: same arguments, same pixels.
//
//   import { drawFighter, drawFace, POSES, pose, lerpPose, reach, joints, duotone } from './lib/anime/fighters.mjs';
//   const a = drawFighter(ctx, 'deku', 'stance', { x: 600, y: 900, scale: 0.8, t, boil: Math.floor(t * 12), wind: [-0.6, 0] });
//   drawFighter(ctx, 'bakugo', 'run', { x, y, phase: (t * 1.6) % 1, facing: -1 });
//   drawFace(ctx, 'bakugo', 960, 560, 300, { expression: 'grin', turn: 0.3, look: [0.4, 0] });
//
// drawFighter(ctx, who, pose, opts) -> anchors | null
//   who   'deku' | 'bakugo' (later 'levi' | 'mikasa' | 'naoya')
//   pose  a pose name (POSES, plus 'run' / 'sprint' cycles driven by opts.phase) or a pose object
//   opts  x, y; scale = 1 (1000 px = 180 cm; Deku is 166 cm, Bakugo 172 cm); facing = 1 (faces +x; -1 mirrored)
//         anchor = 'feet' (x, y = the ground point: the lowest sole / knee / hand / body point touches y;
//                  airborne poses put the pelvis at standing height above y, plus the pose's lift)
//                | 'pelvis' (x, y = the pelvis)
//         phase = 0..1 (run cycles), expression (see below; default: the pose's own), t = seconds (breathing,
//         cloth and hair flutter), boil = integer seed of the ink wobble (e.g. floor(t * 12)),
//         wind = [wx, wy] in screen space (~1 = strong; cloth and hair stream along it),
//         alpha = 1 (< 1 composites through a fixed offscreen buffer), silhouette = null | colour (one flat
//         shape, for impact frames), flat = false (frozen-cel look: flat fills, no shading, thicker ink),
//         colors = null | {key: hex} overrides | function(hex, key) (e.g. duotone('#101830', '#CFE8FF')),
//         lineW = null (outline px; default 6 * scale, x1.7 when flat), light = [x, y] (screen direction
//         toward the key light; default the low sun at screen-left), glowEyes = 0..1, sweat = 0..1,
//         dirt = 0..1 (scuffs, then tears in the costume), props = {handR, handL, forearmR, forearmL}
//         Deku:   hood = false | true | 'up' | 'down'; mask (mouth guard) = false | true | 'up' | 'down';
//                 cape = 'full' | 'torn' | 'shredded' | 'none'
//         Bakugo: mask (eye mask) = true | false; gauntletR / gauntletL = 'ok' | 'cracked' | 'broken'
//   returns (canvas coordinates) { head, headR, eyes, eyeR, eyeL, mouth, chest, pelvis, neck,
//         handR, handL (middle of the hand), tipR, tipL (fingertips / knuckles), aimR, aimL (unit vectors
//         along the hands), forearmR, forearmL ([elbow, wrist]), shoulderR, shoulderL, footR, footL,
//         kneeR, kneeL, top, bottom, bbox: [x0, y0, x1, y1], scale (px per rig unit), facing }
//   R is the fighter's own right side: the side nearer the camera when facing +x.
//
// drawFace(ctx, who, x, y, r, opts) -> { eyeL, eyeR, eyes, mouth, top, chin, center, r }
//   A close-up head; r = skull radius in px (the chin is ~1.13 r below (x, y); hair adds ~0.4-1 r on top).
//   opts: expression, look = [x, y] (-1..1), turn = -1..1 (1 = near-profile toward +x), tilt (rad),
//   t, boil, glowEyes = 0..1 (Deku's eyes flare green, Bakugo's get a red glint), hood, mask, dirt, sweat,
//   alpha, colors, silhouette, flat, facing, lineW, light, wind, bust = true (neck, shoulders and collar
//   running off the bottom of the frame; false = the head alone).
//
// Expressions: deku: neutral, determined, shout, hurt, smile, shocked, focused;
//              bakugo: grin, angry, shout, smirk, hurt, focused, shocked (also determined, neutral, smile).
//
// POSES: shared (every fighter):
//   idle, stance, run, sprint, jump, air, fall, land, punch, punchWind, kick, flyingKick, block, dodge, hit,
//   knockdown, lying, kneel, getUp, crouch, shout, point, lookBack, stagger, sway, spinKick, catchArm, faceDown
//   deku: blackwhipCast, float, smashWind, smashDown, stLouisKick, delawareFlick, groundPunch
//   bakugo: apShot, blastFly, howitzerSpin, clusterHands, grenade, trapGrin, launchThrow
// pose(name, overrides) -> a full pose object (overrides.phase drives run / sprint)
// lerpPose(a, b, u) -> blend (numbers linearly, joint angles the short way, strings switch at 0.5)
// reach(pose, side, target, opts) -> the pose with one limb re-aimed by two-bone IK.
//   side: 'handR' | 'handL' (or 'R' | 'L') moves the wrist (opts.palm: the middle of the hand) to target;
//   'footR' | 'footL' moves the ankle. With opts.who (and the same x, y, scale, facing, anchor you will pass
//   to drawFighter) target is a canvas point; without, it is in rig units (pelvis origin, +x = the way the
//   fighter faces, y down, 1000 = the fighter's height). opts.bend = ±1 flips the elbow / knee;
//   opts.handAngle (rad) sets the wrist.
// joints(who, pose, opts) -> canvas positions of every joint without drawing (pelvis, neck, head, headR,
//   shoulderR/L, elbowR/L, wristR/L, hipR/L, kneeR/L, ankleR/L, toRig(pt), toCanvas(pt), scale)
// The pose keys and the design / prop / cloth hooks for new fighters are documented in rig.mjs.

import {
  DESIGNS, POSES, BASE, drawFigure, drawHeadCU, lerpPose, namedPose, reachPose, placeFigure, registerDesign, registerProp,
  duotone, HAND_KINDS, clothSheet, scuffs,
} from './rig.mjs';
import './heroes.mjs';
import './aot.mjs';
// import './naoya.mjs';   // the third rival: add this import back when the file exists

export { POSES, lerpPose, duotone, registerDesign, registerProp, DESIGNS, HAND_KINDS, clothSheet, scuffs };

function design(who) {
  const D = DESIGNS[who];
  if (!D) throw new Error(`fighters: unknown fighter "${who}" (have ${Object.keys(DESIGNS).join(', ')})`);
  return D;
}

/** Draw a full fighter (see the header). */
export function drawFighter(ctx, who, p, opts = {}) {
  return drawFigure(ctx, design(who), p, opts);
}

/** Draw a close-up head (see the header). */
export function drawFace(ctx, who, x, y, r, opts = {}) {
  return drawHeadCU(ctx, design(who), x, y, r, opts);
}

/** A full pose object: a named pose plus overrides. */
export function pose(name, overrides = {}) {
  return namedPose(name, overrides);
}

/** Two-bone IK (see the header). */
export function reach(p, side, target, opts = {}) {
  const D = opts.who ? design(opts.who) : {};
  let q = typeof p === 'string' ? namedPose(p, {}, opts.phase ?? 0) : { ...BASE, ...p };
  if (!opts.who) return reachPose(q, side, target, D, opts);
  for (let i = 0; i < 3; i++) {
    const pl = placeFigure(D, q, opts);
    q = reachPose(q, side, pl.toRig(target), D, opts);
  }
  return q;
}

/** Canvas positions of a pose's joints without drawing it. */
export function joints(who, p, opts = {}) {
  const D = design(who);
  const pl = placeFigure(D, p, opts);
  const { J, toCanvas: C } = pl;
  const o = { pelvis: [pl.px, pl.py], neck: C(J.N0), head: C(J.HC), headR: J.headR * pl.s, scale: pl.s, toRig: pl.toRig, toCanvas: C };
  for (const sd of ['R', 'L']) {
    const a = J.arm[sd], l = J.leg[sd];
    Object.assign(o, { ['shoulder' + sd]: C(a.S), ['elbow' + sd]: C(a.E), ['wrist' + sd]: C(a.W), ['hip' + sd]: C(l.H), ['knee' + sd]: C(l.K), ['ankle' + sd]: C(l.A) });
  }
  return o;
}

/** The names of the registered fighters. */
export const fighters = () => Object.keys(DESIGNS);
