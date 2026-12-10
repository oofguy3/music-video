# "Deku & Bakugo vs Levi, Mikasa & Naoya": style bible and plan

A 3:21 widescreen anime fight (1920×1080, 30 fps), drawn entirely in code, set to our own score and sound effects.

- **The cast.** Season-6 "Dark Deku" and Bakugo (My Hero Academia) fight prime Levi Ackerman and Mikasa
  Ackerman (Attack on Titan) and Naoya Zen'in (Jujutsu Kaisen).
- **How it plays out.** The trio wins the opening with speed and teamwork, and Naoya freezes both heroes.
  The heroes adapt with Smokescreen, Danger Sense, Blackwhip, explosion traps and Float, and win with a
  combined finale: Blackwhip binds, then HOWITZER IMPACT, then DETROIT SMASH.
- **Nobody dies.** The losers end out of gas, blades broken, exhausted or buried in rubble.

## Format

- **Canvas.** Logical 1920×1080 (the engine default) at 30 fps; previews render at half size.
- **Captions.** There is no narrator and no captions track. All words are comic lettering through
  `scenes/lib/lettering.mjs`:
  - **Attack names** (`letter`/`slamIn`): Bangers, big, with a burst behind.
  - **Trash talk** (`balloon` plus `letter`): speech balloons pointing at the speaker. Shout balloons for
    yelling.
  - **Keep lines exactly as written in the plan.** They are short, our own writing, and used once.
- **Composition.** It reads like a TV anime fight:
  - strong silhouettes and clear screen direction: the heroes mostly fight from screen-left, the trio from
    screen-right;
  - an establishing wide shot every few shots;
  - close-ups for reactions and lines.

## Look

- **Anime cel style.**
  - **Line.** Clean black ink outlines (~6 px at scale 1 on bodies, thinner inside) with round joins.
  - **Colour.** Flat colours with one hard shadow tone and a light rim on the edge facing the key light.
  - **Faces.** Expressive faces with big anime eyes, plus manga effects: speed lines, concentration lines,
    impact frames and smear frames.
- **Light.** The city is at dusk, so the key light is warm orange from the low sun (screen-left, low).
  Fill is cool blue-violet and shadows are deep indigo. Fires glow orange, and smoke columns rise.
- **Each fighter's colour.**
  - Deku: green lightning `#5CFF8A` / `#B8FFD0` and black Blackwhip with a green rim.
  - Bakugo: orange-yellow explosions `#FFB13B` / `#FF6A00` / `#FFF1B0` with smoky grey-brown.
  - Levi and Mikasa: white steel blade glints, white gas puffs, thin dark wires.
  - Naoya: pale cyan-white "film" frames, with afterimages stepping at 24 fps (one every 1.25 video frames,
    so they visibly stutter).
- **Motion.**
  - Anticipation, smear frames on fast moves, impact frames (2–3 frames of inverted black and white) on
    the big hits, overshoot and settle.
  - Camera shake comes in through post.
  - Ink can boil at 10–12 fps. Characters move at 30 fps, but Naoya's dashes deliberately step at 24 fps.
- **Taste rules (hard).**
  - It's fantasy anime action. Hits make sparks, dust, impact frames, torn and dirty costumes and
    scratches.
  - **No blood, gore, cuts on skin, dismemberment or death.**
  - **No real-world logos or flags, and no copied official art.** Every design is our own drawing of the
    characters' signature features.
  - **Short attack names from the shows are fine** (DETROIT SMASH, HOWITZER IMPACT, BLACKWHIP). Dialogue
    is our own.

## The fighters (our own designs evoking their signature features)

Heights at scale 1: 1000 px means 180 cm, so pass `scale` and the design does the rest.

| who | height | signature features | palette |
|---|---|---|---|
| **Deku** (season 6, "Dark Deku") | 166 cm | Messy dark-green hair, longer and wild. Freckles and big green eyes, tired, with shadows under them. His hero suit is worn, dark green with black panels, torn and dirty. A ragged dark hooded cape-cloak with a torn hem flutters behind him (hood up only in the intro). A grey metal mouth guard can be up or down. Black gloves with iron knuckle plates, iron-soled red-brown boots. Green Full Cowl lightning crackles over him, and Blackwhip comes from his forearms. | suit `#2F5A3A` / `#1E3B27`, black `#141A17`, cape `#2B2A26` / `#1A1916`, boots `#8C2F2A`, metal `#8C9AA6`, skin `#F3D2B8`, hair `#1F3B2C` with highlight `#3E6B4F`, eyes `#2FBF6A` |
| **Bakugo** | 172 cm | Spiky ash-blond hair exploding outward. Sharp red eyes, angry brows, a manic grin with sharp canines. Black sleeveless top with an orange X across the chest. Big grenade-shaped gauntlets on the forearms (olive and steel, orange pins). A black eye mask with orange trim, dark green-black cargo pants, knee guards, black-and-orange boots. Sparks pop from his palms. | hair `#F2E2A0` / `#C9B26A`, top `#16171A`, X `#FF7A1A`, gauntlets `#5E6B4A` / `#9AA3A8`, pants `#2A2F27`, skin `#F2CDB0`, eyes `#E0262B` |
| **Levi** (prime) | 160 cm, the shortest | Black undercut, parted and falling over the brow. Narrow grey eyes with dark under-eye lines and a flat, unimpressed expression. White cravat, short tan Survey-style jacket, leather harness straps, white trousers, tall brown boots, a short dark-green cloak (plain, no emblem). ODM gear: gas tanks at the back of the hips, blade boxes on the thighs, two handles with long thin blades held reverse-grip, wires with hook anchors. | jacket `#B89466`, straps `#5A3B22`, trousers `#ECE6DA`, boots `#4A2E1C`, cloak `#2F4A35`, hair `#121214`, eyes `#8A929A`, blades `#E8F0F8` |
| **Mikasa** | 170 cm | Black chin-length bob. Calm dark-grey eyes, determined. A **red scarf** (her key identifier) flutters long behind her and is sometimes pulled up over her chin. The same Survey-style uniform and ODM gear as Levi, plus Thunder Spears (rocket-spear tubes) on the forearms in one sequence. | scarf `#C8202E` / `#8E1420`, hair `#121318`, otherwise like Levi |
| **Naoya** | 180 cm, tall and lean | Bleached blond swept-back hair with black undercut roots. Narrow fox eyes and a constant smug smirk. Several earrings in each ear. A dark charcoal-black haori over a dark kimono and wide hakama, with sleeves that whip in the wind; tabi and sandals. He fights with his hands, palm strikes and kicks, with his speed shown as 24-fps afterimages. | hair `#F1D98A` / `#B89A4E`, roots `#1A1712`, haori `#1C1C22`, kimono `#2B2A33`, hakama `#24232B`, skin `#F1D3BE`, eyes `#3B2F2A` |

### Signature effects

- **Full Cowl:** green lightning arcs over Deku's body; brighter means more power (45% normally, 100% in
  the finale).
- **Blackwhip:** black, slightly translucent tendrils with green edges that whip, wrap and bind.
- **Float:** a soft upward air ripple under him.
- **Smokescreen:** thick dark-grey smoke erupting from him.
- **Danger Sense:** jagged white lines around his head and a brief negative flash of the threat.
- **Bakugo's explosions** come at several sizes:
  - palm pops;
  - AP SHOT, a focused beam from the palm, his other hand on the wrist;
  - CLUSTER, chained blasts;
  - STUN GRENADE, a white flash;
  - HOWITZER IMPACT, a spinning tornado of explosions.
  - He flies by blasting behind himself.
- **ODM gear:**
  - a hook fires, the wire goes taut, a gas puff, then a whipping swing;
  - landings come with a skid;
  - Levi's SPIN attack is a whirling cyclone of blade arcs;
  - Mikasa's Thunder Spears launch, stick, and blow up a beat later.
- **Naoya's Projection Sorcery:**
  - He moves in 24-fps steps with afterimages.
  - When his palm touches someone who can't keep up, they freeze for a second as a **flat 2D animation
    cel**: flat colours, a thick frame border with film sprocket holes, the world moving around them.
  - He then strikes the cel and it shatters like glass.

## The plan

There are 79 shots at 150 BPM (a bar is 1.6 s), 126 bars in all, for a total of 201.6 s. The shot table,
with every cue, line and beat, lives in `video/tools/fight_plan.py`:

| act | bars | what happens |
|---|---|---|
| Intro | 0–13 | A ruined city at dusk. The heroes land. "Three of 'em? Easy." Levi, Mikasa and Naoya are on the rooftops. A VS splash, a falling piece of debris, then GO. |
| Clash | 14–37 | ODM launch and AP SHOT. Levi wins the blade exchange; Blackwhip grabs his wire and he cuts it. In the air, Mikasa kicks Bakugo down and he blasts her through a window. Naoya freezes Bakugo in a cel and kicks it. ST. LOUIS SMASH only shreds Naoya's sleeve. Deku is surrounded. |
| Freeze | 38–53 | Naoya freezes Deku, and Levi and Mikasa X-slash the cel. Bakugo is frozen again. Both heroes are down. |
| Rise | 54–61 | Bakugo gets up: "You think THAT'S enough?" Deku's eyes glow and they stand back to back. SMOKESCREEN. |
| Counter | 62–85 | A seesaw where every win is answered. Blackwhip slams Mikasa, but Levi ambushes Deku out of the smoke. DELAWARE SMASH hits Naoya. Bakugo clears the smoke and hits Levi with STUN GRENADE, but blind Levi still cracks his gauntlet. CLUSTER takes out Levi's gas, then Thunder Spears hurl Bakugo into a wall and he staggers out laughing. Mikasa's blade snaps, but she kicks Deku's jaw. The trio regroups. |
| Stands | 86–101 | Naoya at full speed lands three strikes on Deku, but Bakugo's trap blows up his touch. Levi's SPIN catches Deku; Deku FLOATs out of the second pass, catches the blades and takes a kick: "Not bad, brat." Mikasa pins Bakugo and he blasts free. A three-way pincer, then slow motion. |
| Finale | 102–117 | Back to back: "Kacchan!" "I KNOW!" Blackwhip binds Levi and Mikasa. HOWITZER IMPACT blasts Naoya skyward. Bakugo's gauntlet shatters as he launches Deku. Levi breaks free and rockets up, and DETROIT SMASH meets his blade an inch from Deku's eye. Whiteout and dust. The last second: Naoya's final touch against Bakugo's last tiny pop. |
| Outro | 118–125 | Levi kneels, out of gas: "...Tch. You win, brats." Mikasa rests, Naoya is out cold. "...Told ya. Easy." Bakugo's knees give and Deku holds him up. WINNER: DEKU & BAKUGO. |

## Engine notes (see `video/README.md` for the full contract)

- **Scene modules are sequences.** `scenes/fs*.mjs` each draw several consecutive shots. Every timeline
  entry is one shot: `params.shot` is its id, plus its cue and line times.
- **Scenes are pure.** `draw(g, t, F, P, S)` gives the same pixels for the same inputs:
  - no `Math.random`, `Date` or state between frames;
  - use seeded hashes;
  - module caches must be keyed by every input.
  - Offscreen buffers must reset their drawing state and composite 1:1 without smoothing. The All Might
    libraries showed how a shared buffer leaks state otherwise.
- **Text** may be drawn only by `title.mjs`, `captions.mjs` and `lib/lettering.mjs`.
- **Libraries:**
  - `scenes/lib/anime/fighters.mjs`: the rig, poses and five designs, with faces for close-ups.
  - `scenes/lib/anime/gear.mjs`: ODM gear, blades, Thunder Spears, gauntlets and cloth.
  - `scenes/lib/anime/fx.mjs`: explosions, lightning, Blackwhip, smoke, wires, slashes, frames, afterimages.
  - `scenes/lib/anime/city.mjs`: the ruined dusk city with parallax layers.
  - Reuse `scenes/lib/amkit.mjs` (dust, debris, rings, speed and concentration lines, impact frames,
    clouds, lightning, sparkles) and `scenes/lib/lettering.mjs`.
- **Looking at frames.** From `video/`:
  - `node render.mjs stills --slug fight-vs --frames 100,300 --label x` writes 960×540 PNGs to
    `out/fight-vs/video/stills/x/`.
  - `node render.mjs sheet --slug fight-vs --entry S23` and `node render.mjs strip --slug fight-vs --around 600 --radius 4`.
  - Look at images small: one contact sheet per check, not full-resolution crops of everything.
