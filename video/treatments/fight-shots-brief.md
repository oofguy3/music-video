# Building the fight's shots: brief for each shot builder

The video is a 3:21 widescreen anime fight at 1920×1080 and 30 fps, all drawn in code. Your module is one sequence of
consecutive shots.

- **The plan:** `video/tools/fight_plan.py`. Each shot has a brief, its sound cues and its lines.
- **The style bible:** `video/treatments/fight-vs.md`. Read the look, taste rules and signature effects.
- **The treatment:** `video/treatments/fight-vs.json` has one timeline entry per shot. Its `params` are:
  - `shot`: the shot id;
  - `cues`: `{sound: [absolute times]}`;
  - `lines`: `[[time, speaker, text, kind]]`;
  - `beats`: the shot's beat times.

  Post shake (and impact-frame inversion on the two biggest hits) is added automatically for heavy cues.

## Libraries: read their header comments only, not whole files

| file | what |
|---|---|
| `video/scenes/lib/anime/fighters.mjs` | The fighters 'deku', 'bakugo', 'levi', 'mikasa' and 'naoya', with `drawFighter`, `drawFace`, `POSES`, `pose`, `lerpPose`, `reach` (IK), `joints` and `duotone`. Shared poses and each fighter's specials and options are in the headers of `rig.mjs`, `heroes.mjs`, `aot.mjs` (levi and mikasa: gear, blades, spears, scarf, cape) and `naoya.mjs`. |
| `video/scenes/lib/anime/fx.mjs` | Every effect, with durations in its header: explosions, apBeam, howitzer, stunFlash, cowlLightning, blackwhip, smokescreen, dangerSense, floatRipple, odmWire, gasPuff, slashArc, metalSparks, spinCyclone, thunderSpear, celFrame, filmStrip, afterimageSteps, speedBackground, embers, impactFlash. |
| `video/scenes/lib/anime/city.mjs` | `view(ctx, name, {cam, t, seed, part})` returns anchors (ground, faces for wire hooks, scaleAt for depth, …). Call `V.front(ctx)` after the fighters. The views are wide_boulevard, smoke_street, crater, street_side, rooftops, sky_between and high_sky. |
| `video/scenes/lib/anime/shotkit.mjs` | `local(t, S)`, `cue(P, name, k)`, `cues`, `reached`, `camera`, `shake`, `wash`, `letterbox`, `pulse`, `since`, and `drawLines(g, t, P, S, heads, opts)`, which draws every speech balloon, shout and attack name for the shot. Pass `heads = {who: anchors.head}` for the speakers on screen. |
| `video/scenes/lib/lettering.mjs`, `video/scenes/lib/amkit.mjs` | Extra lettering, plus amkit's impactFrame, impactLines, concentrationLines, speedStreaks, dustCloud, debris, shockRing, sparkles and twinkle. |

## Module shape

```js
export const meta = { type: 'fight', budgetMs: 300 };
export const defaults = {};
const SHOTS = { S10: s10, S11: s11 /* ... */ };
export function draw(g, t, F, P, S) { const f = SHOTS[P.shot]; if (f) f(g, t, F, P, S); }
```

The usual order inside a shot:
1. the city view, under its camera;
2. effects that sit behind the fighters;
3. the fighters (keep their anchors);
4. effects that sit in front;
5. `V.front(ctx)`;
6. screen-space overlays (speed lines, impact frames, flashes);
7. `drawLines(...)` last.

The module names are already registered in `video/scenes/index.mjs`.

## Direction

- **Sync.** Every visible hit lands on its sound: use `cue(P, 'clang', k)` and `reached(t, time)` (frame-exact). A
  sound's `t` is the hit itself; whooshes and beams start a little before it.
- **Camera.** Cinematic and alive. Push in, track, whip pan, and cut on the action. Anime fight grammar: an
  anticipation hold, then a smear on the fast move, then the impact with a 2–3 frame black-and-white impact frame on
  the big ones, then the follow-through.
- **Clarity.** Strong silhouettes and a clear screen direction: the heroes mostly fight from screen-left, the trio
  from screen-right. Faces are readable in close-ups (`drawFace` holds up at r ≥ 260).
- **Never static.**
  - Cloth and hair blow: pass `wind`.
  - Breathing: pass `t`.
  - Background embers, ash and dust.
  - Full Cowl lightning on Deku whenever he is powered.
- **Lines and lettering.** The plan's lines and attack names come from `drawLines`. Don't add other text.
- **Taste.**
  - Hits make sparks, dust, impact frames and torn or dirty costumes.
  - No blood, gore, cuts on skin, death, logos or flags.
- **Purity.** No `Math.random`, `Date` or state between frames. Use seeded hashes, and never `fillText`.

## Checking your work (from `video/`)

- `node render.mjs sheet --slug fight-vs --entry S10 --count 6` writes `out/fight-vs/video/sheets/sheet-S10.png`, one
  sheet per shot.
- `node render.mjs strip --slug fight-vs --around <frame> --radius 3` shows a hit frame by frame. A shot's frame is
  `round(t × 30)`.
- `node render.mjs purity --slug fight-vs --entry S10` must report identical frames.
- `node render.mjs bench --slug fight-vs --entry S10`: aim for p95 < 300 ms at 1080p.
- `node --test test/*.test.mjs` must pass.

Two hazards:
- A NaN coordinate that reaches the canvas aborts the whole render with a fatal runtime error, not a catchable
  exception. Guard divisions and normalisations.
- `drawFace(...)` returns `top` as a y value, not a point.

Be economical: the user has a usage limit. Read headers rather than whole libraries, look at each sheet once per
iteration (they are ≤1600 px wide), and aim for strong first drafts. Only create your own module file. Don't edit the
libraries (report anything missing instead), and don't commit.

**Report:** one line per shot on what it shows, any timing notes, bench numbers, and known issues.
