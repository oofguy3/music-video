# "Could prime All Might drop-kick Osama bin Laden?" — style bible

A 44.5-second vertical short (1080×1920, 30 fps) for TikTok, Reels and Shorts. A hype sports-announcer
narrator asks whether prime All Might could beat up Osama bin Laden, runs through a "tale of the tape", and
then the fight happens. Bin Laden hides in a cave, All Might removes the mountain, chases him down faster than
sound, winds up his famous punch in slow motion, and then drop-kicks him into low Earth orbit instead. The
tone is **hype, then goofy**. It starts as an epic anime build-up (speed lines, slow motion, impact frames)
and ends with him twinkling away like a star, with a dopey victory tune.

The soundtrack is finished (`out/allmight-vs/audio/mix.wav`). It is our own narration, a phonk beat, sound
effects and a goofy closing tune. Every event time below comes from it, and each scene gets its times in `P`
(treatment params; never hard-code a time).

## Format and safe areas

- Draw in logical **1080×1920**: `g.W = 1080`, `g.H = 1920`. Previews render at half size.
- **The caption band.** The narrator's word-by-word captions (white Anton letters with black outlines, the
  spoken word in yellow) are drawn by the engine over your scene. They are centred at y ≈ 1258 and fill
  about y 1180–1340. Don't put faces or comic lettering in that band. Bodies, backgrounds and action can
  pass through it.
- **Phone UI.** Keep anything important out of the bottom 260 px (y > 1660) and the right-hand 130 px
  between y 900 and 1660. The app's buttons cover those areas. Backgrounds should still fill them.
- Each shot's composition should read on a phone at a glance. Use one clear subject, big shapes and
  strong silhouettes. Put the main action in the upper 60% (y 150–1150), or frame it around the centre.

## Look

- **The comic and anime hybrid**, all drawn in code:
  - **Line.** Bold black ink outlines, ~7–9 px at full size on characters and 4–5 px on props, with round
    joins. Inner detail lines (muscle definition, folds) are thinner, 3–4 px.
  - **Colour.** Flat cel colours with **one hard shadow tone** and a light **rim light** on the edge facing
    the light.
  - **Comic textures.** Halftone dots in shadows and skies, screen tones, manga **speed lines** and
    **concentration lines**, **impact frames** (a 1–3 frame inverted black-and-white silhouette), sunbursts,
    sparkles, puffy outlined dust clouds, and cartoon debris (outlined chunky polygons).
- **Colour script.**
  - All Might's world is saturated primaries: hero blue `#1F5BD8` (shade `#123A9A`), red `#E3262B` (shade
    `#9E1220`), gold `#FFC928` (shade `#E08A00`), white, sky `#4FB3FF`, and sunburst gold and orange.
  - Bin Laden's world is dusty desert ochre: sand `#E2B36B`, rock `#B5793A`, deep rock `#7A4E2A`, haze
    `#F3D9A4`. His camo is olive and khaki: `#6E7B3A`, `#A89A5B`, `#4C4A2A`.
  - The slow-motion world is a cold blue-grey duotone: `#1A2233`, `#5B6B85`, `#C9D3E6`, with **All Might
    alone in full colour**.
  - Space is near black `#05060F`, Earth blue `#2F7DE1` with white clouds, and a cyan atmosphere glow.
- **Motion.** Something always moves: breathing idles, slow parallax, rotating sunbursts, boiling lines.
  Ink lines and effects can **boil** at 8–12 fps (re-seed their wobble every 3 frames) for a hand-drawn
  feel. Characters move at full 30 fps. Hits get anticipation, a smear, impact frames, overshoot and settle.
  Use squash and stretch.
- **Lettering** is only through `scenes/lib/lettering.mjs`:
  - **Functions:** `letter`, `slamIn`, `popIn`, `popOut`, `burst`, `balloon`, `ribbon`, `stamp`.
  - **Fonts:** Bangers for shouts and sound effects; Anton for plates, HUDs and stamps.
  - **Keep it short.** Use only the words given in the briefs. The captions already carry the narration,
    so never repeat whole caption lines as lettering.
  - **No other module may call `fillText` or `strokeText`.** A test enforces this.

## Characters

Both are drawn as **our own original cartoon designs**. They evoke the person through their signature
features. Never trace or copy official art, logos or screenshots.

### All Might (prime): `scenes/lib/allmight.mjs`

- **Build.** An enormous heroic physique: a gigantic V-shaped torso, boulder shoulders and deltoids, huge
  arms, a narrow waist, and long powerful legs. The head is small for the body (about 1/8 of his height).
  He stands about 1.6× bin Laden's mass and a head taller.
- **Hair.** Bright blond (`#FFE14A`, shade `#F2B21B`), slicked back. Its signature is **two tall tufts that
  rise from the forehead and sweep up into a big "V"**, like antennae, each a long pointed curved spike.
  There are a few smaller spikes at the back.
- **Face.**
  - A square jaw, a big chin and strong cheekbones.
  - **His eyes sit in deep shadow**: a dark navy band over the sockets, with small glowing blue pupils
    (`#9FE3FF`) that flare when he powers up.
  - **A huge, wide, toothy grin**, always (white teeth with outlined individual teeth), and deep smile
    lines.
- **Costume.** Our version of a red, white, blue and gold hero suit:
  - a blue bodysuit with bold red-and-white stripe panels on the chest and sides;
  - a gold belt and gold wrist cuffs;
  - white gloves;
  - red boots with white tops.
  - Muscle definition (pecs, six-pack, biceps, quads) is drawn as ink lines on the suit. There is no cape.
- **Expressions:** `grin` (default), `grit` (teeth clenched, eyes glowing, powering up), `shout` (mouth wide
  open, "I AM HERE!"), `smug` (grin and a wink).
- **Poses:**
  - `hero`: fists on hips, chest out.
  - `flex`: double biceps.
  - `uppercut`: fist to the sky.
  - `fly`: horizontal, one fist forward.
  - `run`: a sprinting lean.
  - `land`: a superhero landing, one knee and one fist on the ground.
  - `windup`: the torso twisted back, the right fist pulled far back and charging.
  - `dropkick`: airborne, body horizontal, both feet driving forward.
  - `thumbsup`: the classic grin with a thumbs up beside the face.
  - `shade`: a hand over his eyes, looking up at the sky.

### Osama bin Laden (caricature): `scenes/lib/binladen.mjs`

- **Build.** Very tall and very thin, with a long narrow face, a big hooked nose and heavy-lidded eyes.
- **Beard.** A long scraggly beard to mid-chest, black with grey-white streaks.
- **Clothes.** A white wrapped turban (wrap lines), an olive-and-khaki **camo field jacket** over a long
  off-white robe to the ankles, and sandals.
- **Personality.** He is a goofy coward: nervous, sweaty and easily startled. When scared his eyes go huge
  and white with tiny pupils, his jaw drops, and sweat drops fly.
- **Poses:**
  - `stand`: nervous, shoulders hunched.
  - `smug`: arms crossed, chin up, at the "champion" moment.
  - `sneak`: tiptoeing.
  - `peek`: only the eyes and turban showing.
  - `hide`: crouched, holding a small rock over his head.
  - `run`: a cartoon run, the legs a blurred wheel, the robe flapping, the arms flailing.
  - `skid`: heels dug in, sand spraying.
  - `shock`: arms up, jaw dropped.
  - `launched`: spinning, limp, dizzy.
  - `float`: curled up in zero-g, the beard drifting, sad.
- **Mood.** His palette is muted (khaki, olive, off-white) against All Might's saturated colours.

## Taste rules (hard constraints)

- **No harm shown.**
  - It is cartoon slapstick only: **no blood, no gore, no visible injuries, no death.**
  - The worst he gets is dizzy stars, a squashed face for 2 frames, and being sad in orbit.
- **No weapons** of any kind: no guns, no knives, no bombs.
  - The mountain "explosion" is a cartoon punch shockwave with flying rocks and dust clouds. There is no
    fireball and no mushroom cloud.
- **No religious symbols, text or practices, and no Arabic or other real script.**
  - Lettering is English only, from the briefs.
- **No terror imagery.** No 9/11 references: no towers, no planes, no real-world attack imagery.
- **No flags.**
  - All Might's suit may carry generic stars-and-stripes styling.
  - "United States of Smash" is a pun on his move, and the lettering can say it.
- **The joke is on bin Laden** being comically outclassed. Never mock a religion or a people.
- **No copied art.** Use original designs only, with no logos, no studio art and no screenshots.

## Engine notes (read `video/README.md` for the full contract)

- **Scenes are pure.** Every scene is `draw(g, t, F, P, S)`, and the same inputs must give the same pixels.
  - Use no `Math.random`, `Date` or state between frames.
  - For randomness use `g.noise.hash01(seed, …)`.
  - Module-level caches are allowed only when they are keyed by everything they depend on.
- **Event times come from `P`.** Use `P.impactT` and the like, given in each entry's `params`. Use `P.beats`
  (exact beat times of the phonk beat) and `P.heartbeats` for pulses. The drum columns in `F` are noisy on
  this track (the narration confuses the drum detector), so prefer the exact times in `P`.
- **Shared kit.** `scenes/lib/amkit.mjs` holds the shared comic FX and backgrounds:
  - sunburst, speed and concentration lines, halftone, dust clouds, debris, cartoon clouds, twinkle stars,
    shockwave rings, impact-frame helpers, desert and mountain, Earth and space.
  - `scenes/lib/kaiser.mjs` also has `speedLines` and `streakLines`, and `scenes/lib/fx.mjs` has
    `halftone`, `rings` and `slam`.
- **Looking at your work.** From `video/`:
  - `node render.mjs stills --slug allmight-vs --frames 140,300 --label mine` writes PNGs to
    `out/allmight-vs/video/stills/mine/` at 540×960. View them with the Read tool.
  - Other useful commands: `node render.mjs sheet --slug allmight-vs --entry hero`, `node render.mjs strip
    --slug allmight-vs --around 1022 --radius 4`, `node render.mjs purity --slug allmight-vs --entry kick`,
    `node render.mjs bench --slug allmight-vs --entry kick`.
  - Frame = round(t × 30).
- **Budget.** Aim for a p95 under ~250 ms per 1080×1920 frame on one thread. The video is short, so
  richness beats speed, but cache static layers (backgrounds, sprites) keyed by their inputs.

## Timeline (output seconds; frames = t × 30)

| entry | scene | t | what |
|---|---|---|---|
| hook | amHook | 0 – 4.63 | "WHO WOULD WIN?" VS card. The slam is at 0. "Let's break it down!" is at 3.43. |
| hero | amHero | 4.63 – 10.13 | Blue corner, All Might. The weather punch is at 9.42. |
| villain | amVillain | 10.13 – 15.20 | Red corner, a WANTED poster, then the hide-and-seek champion trophy at 14.42. |
| cave | amCave | 15.20 – 22.10 | He hides in a cave. The mountain is removed at 20.13, then "I AM HERE!" at 20.83. |
| chase | amChase | 22.10 – 25.77 | The desert chase. All Might passes at 24.50 and the sonic boom is at 25.10. |
| slow | amSlow | 25.77 – 32.97 | Time stops (heartbeats). The wind-up starts at 28.70. "Last second" is at 31.80. |
| kick | amKick | 32.97 – 35.57 | "UNITED STATES OF…" at 33.27. The DROP KICK lands at 34.07, the launch is at 34.27 and the twinkle at 35.30. |
| orbit | amOrbit | 35.57 – 39.47 | Located in low Earth orbit. The lock-on is at 38.83. |
| verdict | amVerdict | 39.47 – 44.50 | ALL MIGHT WINS at 40.90, then NOT EVEN CLOSE at 42.20. |
