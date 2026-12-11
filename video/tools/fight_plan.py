"""The fight's shot table: the single source of truth for the score, the sound effects and the treatment.

Tempo is 150 BPM in 4/4: a beat is 0.4 s and a bar 1.6 s. Every shot starts on a beat (`beat`, from the
top) and lasts `beats`. Each shot has:

- cues: (beat offset within the shot, sound effect, options) for the sound designer;
- lines: (beat offset, speaker, text, kind) for the lettering, where kind is 'say' (speech balloon),
  'shout' (jagged balloon) or 'attack' (an attack name slammed in big).

Scene modules (`mod`) each draw a run of consecutive shots.
"""

BPM = 150
BEAT = 60.0 / BPM
BAR = 4 * BEAT

# Sound effects the score builder synthesises (name: what it is).
SFX = {
    "wind": "low wind bed with gusts",
    "land": "heavy landing thud with debris crunch",
    "spark": "small crackling palm pops (Bakugo)",
    "crackle": "electric green lightning crackle (Full Cowl, Danger Sense)",
    "crackle_big": "big electric surge",
    "zip": "ODM wire: hook fire, fast reel whine",
    "gas": "ODM gas burst hiss",
    "whoosh": "fast air whoosh",
    "slash": "blade swish",
    "clang": "blade striking metal: bright ring",
    "snap": "blade snapping",
    "click": "blade reload clack",
    "explode_s": "small explosion pop-boom",
    "explode_m": "medium explosion",
    "explode_l": "large explosion with debris tail",
    "explode_huge": "colossal explosion",
    "beam": "AP Shot: charged hiss into focused blast",
    "whip": "Blackwhip lash: wet whip crack with electric tail",
    "thud": "body impact punch",
    "smash_s": "super-strength kick or punch boom",
    "smash_m": "air-pressure smash: big boom and gust",
    "smash_huge": "100% Detroit Smash: enormous boom, sub drop, long tail",
    "crash": "body through wall, concrete crumble",
    "glass": "window shatter",
    "debris": "falling rubble rattle",
    "freeze": "Projection Sorcery: film projector clatter into a hard shutter thunk",
    "shatter": "frozen cel shattering like glass",
    "afterimage": "stuttering 24-fps whoosh",
    "smoke": "thick smoke whoomp",
    "flash": "stun grenade: rising whine into a white bang and ringing",
    "spin": "whirling blade cyclone",
    "spear": "Thunder Spear launch hiss, stick, then a delayed blast",
    "float": "airy rising swell",
    "impact": "a cinematic hit: boom with sub",
    "riser": "noise and pitch riser over the given beats",
    "heartbeat": "slow heartbeat thumps",
    "silence": "duck all music for the given beats",
}


def S(id, beat, beats, mod, brief, cues=(), lines=()):
    return {"id": id, "beat": beat, "beats": beats, "mod": mod, "brief": brief, "cues": list(cues), "lines": list(lines)}


SHOTS = [
    # ---------------- INTRO (bars 0-13): standoff
    S("S01", 0, 12, "fsIntro",
      "Establishing wide: a ruined city at dusk. Broken skyscrapers against an orange-violet sky, smoke columns rising, "
      "ash drifting, fires glowing far off. A slow push-in down to a cracked empty boulevard.",
      [(0, "wind", {"beats": 56})]),
    S("S02", 12, 8, "fsIntro",
      "The heroes land in the boulevard. Deku drops in first (beat 2): a crouched landing that cracks the asphalt, cape "
      "billowing, green sparks. Bakugo rockets down behind him on an explosion (beat 5) and lands in a skid. Both rise.",
      [(2, "land", {}), (2.2, "crackle", {}), (4.6, "explode_m", {}), (5, "land", {})]),
    S("S03", 20, 4, "fsIntro",
      "Close-up of Bakugo, low angle, smirking, palms popping with sparks.",
      [(0, "spark", {}), (1.5, "spark", {})],
      [(1, "bakugo", "Three of 'em? Tch. Easy.", "say")]),
    S("S04", 24, 4, "fsIntro",
      "Extreme close-up of Deku's eyes under the hood: tired, shadowed, then green light flares in them as lightning "
      "crackles across his face.",
      [(0.5, "crackle", {})]),
    S("S05", 28, 8, "fsIntro",
      "Reverse wide: across the street, on rooftop ledges against the sunset. Levi crouches on a ledge, blades drawn "
      "reverse-grip; Mikasa stands, red scarf streaming; Naoya sits on a water tank, hands in his sleeves, smirking. "
      "Slow pan across them. Gas hisses as Levi shifts.",
      [(1, "gas", {})]),
    S("S06", 36, 4, "fsIntro",
      "Close-up of Naoya, eyes half-lidded, smug.",
      [],
      [(0.5, "naoya", "Two brats. This'll take one second.", "say")]),
    S("S07", 40, 4, "fsIntro",
      "Close-up of Levi: a flat stare, the wind tugging his cravat.",
      [],
      [(1, "levi", "Tch.", "say")]),
    S("S08", 44, 8, "fsIntro",
      "VS SPLASH: the screen splits diagonally. Left half: DEKU and BAKUGO busts with name plates. Right half: LEVI, "
      "MIKASA and NAOYA busts with name plates. A big VS slams in the middle; lightning and explosion textures on one "
      "side, steel and film frames on the other.",
      [(0, "impact", {}), (2, "riser", {"beats": 6})]),
    S("S09", 52, 4, "fsIntro",
      "Silence: wide on the boulevard between the two sides. A chunk of concrete breaks off a building and falls in "
      "slow motion, hitting the ground on the downbeat of bar 14 (the next shot's start).",
      [(0, "silence", {"beats": 4}), (3.6, "debris", {})]),

    # ---------------- CLASH (bars 14-37)
    S("S10", 56, 4, "fsClashA",
      "GO. Wide: Levi and Mikasa fire their ODM hooks into the buildings and launch off the rooftops in swinging arcs, "
      "gas trailing. Naoya vanishes in a stutter of 24-fps afterimages.",
      [(0, "zip", {}), (0.5, "zip", {}), (1, "gas", {}), (2, "afterimage", {})]),
    S("S11", 60, 4, "fsClashA",
      "Bakugo plants his feet and fires AP SHOT: arm out, other hand on the wrist, a focused orange beam lancing up "
      "toward Mikasa.",
      [(1, "beam", {})],
      [(0.5, "bakugo", "AP SHOT!", "attack")]),
    S("S12", 64, 4, "fsClashA",
      "Mid-air: Mikasa jets sideways with a gas burst and the beam misses by a hair, blowing out the corner of a "
      "building behind her. Concrete and glass rain down.",
      [(0.5, "gas", {}), (1.5, "explode_l", {}), (2.2, "debris", {})]),
    S("S13", 68, 4, "fsClashA",
      "Over Deku's shoulder: Levi swings down at him out of the sun, blades out. Danger Sense: jagged white lines "
      "around Deku's head.",
      [(0, "zip", {}), (2, "whoosh", {}), (2.5, "crackle", {})]),
    S("S14", 72, 2, "fsClashA",
      "Slow-motion micro-moment: Deku leans back and Levi's blade passes an inch from his face; a few hair strands are "
      "cut and float.",
      [(0.5, "slash", {})]),
    S("S15", 74, 6, "fsClashA",
      "A rapid exchange in quick cuts (one every two beats): Levi's blades against Deku's iron gauntlets, sparks flying. "
      "Deku is pushed back step by step, and Levi's last cut opens a long tear in Deku's sleeve: Levi wins this exchange.",
      [(0, "clang", {}), (1, "clang", {}), (2, "clang", {}), (3, "clang", {}), (4, "slash", {}), (5, "clang", {})]),
    S("S16", 80, 4, "fsClashA",
      "Deku's arm snaps forward: black tendrils shoot out and lash around Levi's ODM wire, and Deku yanks.",
      [(0.5, "whip", {}), (1, "crackle", {})],
      [(0.2, "deku", "BLACKWHIP!", "attack")]),
    S("S17", 84, 4, "fsClashA",
      "Levi, yanked, calmly cuts his own wire, spins free and lands on top of a lamp post in a crouch.",
      [(0.5, "slash", {}), (1, "whoosh", {}), (3, "land", {})],
      [(2.6, "levi", "Tch.", "say")]),
    S("S18", 88, 12, "fsClashB",
      "Aerial chase between the skyscrapers. Bakugo rockets on explosions while Mikasa swings on her wires, "
      "intercepting. Neither can land a hit: blast, dodge, swipe, block (blade on gauntlet at beat 7). Wide sky shot, "
      "then a tracking shot alongside them.",
      [(0, "explode_s", {}), (1, "zip", {}), (2, "explode_s", {}), (3, "gas", {}), (4, "explode_s", {}),
       (5, "zip", {}), (7, "slash", {}), (7.5, "clang", {}), (9, "explode_s", {}), (10, "zip", {})]),
    S("S19", 100, 4, "fsClashB",
      "Mikasa slips under a blast and lands a spinning kick to Bakugo's chest. He spirals down toward the street.",
      [(0.5, "whoosh", {}), (1.5, "thud", {}), (2, "whoosh", {})]),
    S("S20", 104, 4, "fsClashB",
      "Inches above the asphalt Bakugo stops his fall with a blast, then fires back point-blank: a huge explosion. "
      "Mikasa crosses her blades and is blown back through an office window.",
      [(0.3, "explode_m", {}), (1.5, "explode_l", {}), (3, "glass", {}), (3.1, "crash", {})],
      [(0.4, "bakugo", "Not bad, scarf girl! But— DIE!!!", "shout")]),
    S("S21", 108, 4, "fsClashB",
      "Naoya on a rooftop edge, watching Deku and Levi clash below, bored. He leans forward and is gone.",
      [(2, "afterimage", {})],
      [(0.5, "naoya", "Boring.", "say")]),
    S("S22", 112, 8, "fsClashB",
      "Naoya's dash: zig-zagging down the building and across the street in stuttering 24-fps steps, a trail of "
      "afterimages, until he is standing right behind Bakugo, who has just landed.",
      [(0, "afterimage", {}), (1, "afterimage", {}), (2, "afterimage", {}), (3, "afterimage", {}), (4, "whoosh", {})],
      [(5.5, "naoya", "Too slow.", "say")]),
    S("S23", 120, 4, "fsClashB",
      "Naoya taps Bakugo's shoulder, and Bakugo freezes mid-turn into a flat 2D animation cel with a thick frame "
      "border and sprocket holes. Big lettering: PROJECTION SORCERY.",
      [(0.5, "freeze", {})],
      [(0.6, "naoya", "PROJECTION SORCERY", "attack")]),
    S("S24", 124, 4, "fsClashB",
      "Naoya spin-kicks the frozen cel. It shatters and Bakugo is launched through a storefront wall in a burst of dust.",
      [(0.5, "shatter", {}), (1.5, "crash", {}), (2, "debris", {})]),
    S("S25", 128, 8, "fsClashB",
      "Deku turns, sees it, and his lightning flares to 45%: green arcs everywhere, eyes blazing. He kicks off toward "
      "Naoya, cracking the street.",
      [(0, "crackle", {}), (2, "crackle_big", {}), (6, "whoosh", {})],
      [(0.5, "deku", "KACCHAN!", "shout")]),
    S("S26", 136, 4, "fsClashB",
      "Deku's flying kick: ST. LOUIS SMASH. Naoya steps aside in a 24-fps stutter and the kick hits only his "
      "afterimage, but the shockwave rips Naoya's sleeve to shreds and flattens a car. Naoya glances at the torn "
      "sleeve, annoyed: a near miss.",
      [(0.5, "whoosh", {}), (1, "smash_s", {}), (1.2, "afterimage", {})],
      [(0.2, "deku", "ST. LOUIS SMASH!", "attack")]),
    S("S27", 140, 12, "fsClashB",
      "Surrounded: Levi drops onto a car roof on Deku's left, Mikasa lands on his right, Naoya strolls in ahead. A slow "
      "circling camera as tension rises.",
      [(0, "zip", {}), (1, "land", {}), (2, "land", {}), (6, "riser", {"beats": 6})],
      [(4, "levi", "Brat's alone now.", "say")]),

    # ---------------- FREEZE (bars 38-53)
    S("S28", 152, 4, "fsFreeze",
      "Naoya is suddenly right in front of Deku. Danger Sense screams: white jagged lines everywhere and a negative "
      "flash.",
      [(0, "afterimage", {}), (1, "crackle", {})]),
    S("S29", 156, 4, "fsFreeze",
      "Naoya's palm touches Deku's forehead, and Deku freezes into a flat cel, mid-motion.",
      [(2, "freeze", {})],
      [(1, "naoya", "Keep up.", "say")]),
    S("S30", 160, 8, "fsFreeze",
      "Levi and Mikasa dive from both sides and cross their blades through the frozen cel: an X-slash with two white "
      "arcs and sparks. The cel shatters; Danger Sense lets Deku get his gauntlets up at the last instant, but the "
      "blow still smashes him down.",
      [(0, "zip", {}), (3, "slash", {}), (3.25, "slash", {}), (3.5, "clang", {}), (4, "shatter", {})]),
    S("S31", 168, 4, "fsFreeze",
      "Deku slams down into the street, making a crater; his cape tears.",
      [(1, "crash", {}), (1.5, "debris", {})]),
    S("S32", 172, 4, "fsFreeze",
      "Bakugo bursts out of the storefront rubble on an explosion, furious, launching at Naoya.",
      [(1, "explode_m", {})],
      [(0.5, "bakugo", "OI!!", "shout")]),
    S("S33", 176, 8, "fsFreeze",
      "Naoya catches Bakugo mid-leap with one touch. Frozen cel again; Naoya kicks it and the cel shatters, dropping "
      "Bakugo face-first next to Deku.",
      [(2, "freeze", {}), (4.5, "shatter", {}), (6, "thud", {})],
      [(5, "naoya", "Like I said. One second.", "say")]),
    S("S34", 184, 8, "fsFreeze",
      "Wide: the trio stands over the two fallen heroes, embers drifting, the sun low behind them.",
      [],
      [(3, "mikasa", "It's over.", "say")]),
    S("S35", 192, 8, "fsFreeze",
      "Close-up: Deku's gloved hand in the rubble slowly clenches into a fist; a green spark flickers.",
      [(5, "crackle", {})]),
    S("S36", 200, 16, "fsFreeze",
      "Extreme close-up: Bakugo's eye snaps open, red and furious. A long slow breath; dust drifts; the music drops "
      "out.",
      [(0, "heartbeat", {"beats": 16})]),

    # ---------------- RISE (bars 54-61)
    S("S37", 216, 8, "fsRise",
      "Bakugo pushes himself up, scratched and dirty, grinning; his palms build bigger and bigger explosions.",
      [(1, "spark", {}), (3, "spark", {}), (6, "explode_s", {})],
      [(2, "bakugo", "...Hah. You think THAT'S enough?", "say")]),
    S("S38", 224, 8, "fsRise",
      "Deku rises (hood already down since S15). His eyes glow green, lightning surges, his torn cape whips out, and Blackwhip coils around his arms.",
      [(2, "crackle", {}), (4, "crackle_big", {})],
      [(3, "deku", "Kacchan... let's finish this.", "say")]),
    S("S39", 232, 8, "fsRise",
      "Low-angle hero shot, back to back. Wind, debris lifting off the ground, green lightning and orange sparks "
      "mixing.",
      [(1, "wind", {"beats": 7})],
      [(2, "bakugo", "Don't slow me down, Deku!", "shout")]),
    S("S40", 240, 8, "fsRise",
      "Deku punches the ground, SMOKESCREEN: thick dark smoke erupts and swallows the whole street (transition into "
      "the next act).",
      [(4, "riser", {"beats": 2}), (5, "smash_s", {}), (6, "smoke", {})],
      [(4.5, "deku", "SMOKESCREEN!", "attack")]),

    # ---------------- COUNTER (bars 62-85): a seesaw, every win answered
    S("S41", 248, 4, "fsCounterA",
      "Inside the smoke: Levi and Mikasa swinging blind; a hook fired into the murk hits nothing and falls.",
      [(1, "zip", {}), (2, "gas", {})],
      [(2.5, "levi", "Smoke... tch.", "say")]),
    S("S42", 252, 4, "fsCounterA",
      "Deku's Danger Sense view: everything grey-black, the three opponents glowing as white outlines through the "
      "smoke.",
      [(0, "crackle", {})]),
    S("S43", 256, 4, "fsCounterA",
      "Blackwhip shoots out of the smoke and snaps around Mikasa's ankle mid-swing.",
      [(1, "whip", {})]),
    S("S44", 260, 4, "fsCounterA",
      "Deku swings her down into a parked truck, which crumples; her blades clatter away. (Heroes score.)",
      [(1, "crash", {}), (1.5, "clang", {})]),
    S("S45", 264, 4, "fsCounterA",
      "Levi uses the smoke against them: he bursts out of the murk behind Deku and slashes across his back. The cape "
      "shreds and Deku stumbles forward. (The trio answers.)",
      [(0.5, "whoosh", {}), (1, "slash", {}), (1.5, "slash", {}), (2.5, "thud", {})]),
    S("S46", 268, 4, "fsCounterA",
      "Naoya stutters in through the smoke at Deku. Danger Sense, and Deku turns and flicks: DELAWARE SMASH, an air "
      "blast that blows Naoya out of the smoke and into a billboard.",
      [(0, "afterimage", {}), (1, "smash_m", {}), (2.5, "crash", {})],
      [(0.6, "deku", "DELAWARE SMASH!", "attack")]),
    S("S47", 272, 4, "fsCounterA",
      "Bakugo spins with explosions and the blast ring blows all the smoke away, revealing Levi in mid-air.",
      [(1, "explode_m", {}), (2, "whoosh", {})],
      [(0.5, "bakugo", "Clear!", "shout")]),
    S("S48", 276, 4, "fsCounterA",
      "Bakugo points his palm at Levi: STUN GRENADE, a blinding white flash.",
      [(1, "flash", {})],
      [(0.2, "bakugo", "Gotcha, shorty! STUN GRENADE!", "attack")]),
    S("S49", 280, 4, "fsCounterA",
      "Levi, eyes squeezed shut, still slashes on instinct. His blade bites into Bakugo's right gauntlet, which cracks "
      "and sparks. Even blind, he lands it.",
      [(1, "slash", {}), (1.5, "clang", {}), (2, "spark", {})]),
    S("S50", 284, 8, "fsCounterA",
      "CLUSTER: a chain of explosions climbing up to Levi. One hits his gas tank, which sputters; Levi drops and rolls.",
      [(1, "explode_s", {}), (1.5, "explode_s", {}), (2, "explode_s", {}), (2.5, "explode_m", {}), (3, "explode_m", {}),
       (4, "gas", {}), (6, "thud", {})],
      [(0.5, "bakugo", "CLUSTER!!", "attack")]),
    S("S51", 292, 8, "fsCounterB",
      "Mikasa, up again, fires two Thunder Spears at Bakugo. They stick, and a beat later explode square on him in a "
      "huge double blast that hurls him into a building facade. (The trio answers, hard.)",
      [(2, "spear", {}), (2.5, "spear", {}), (4, "explode_l", {}), (4.5, "explode_l", {}), (6, "crash", {})]),
    S("S52", 300, 8, "fsCounterB",
      "Bakugo staggers out of the crater in the wall: one gauntlet cracked, smoking, swaying, but laughing.",
      [(0, "debris", {}), (2, "spark", {})],
      [(1, "bakugo", "EXPLOSIONS? You're fighting ME with explosions?!", "shout")]),
    S("S53", 308, 8, "fsCounterB",
      "Mikasa against Deku: a blade flurry against Full Cowl dodges. Deku's gauntlet snaps her blade in two, but she "
      "spins straight into a kick that cracks across his jaw. Both slide back, even.",
      [(0, "slash", {}), (1, "clang", {}), (2, "slash", {}), (3, "clang", {}), (4, "snap", {}), (5, "thud", {})]),
    S("S54", 316, 8, "fsCounterB",
      "Naoya peels himself out of the billboard: hair a mess, furious, a vein on his forehead.",
      [(1, "debris", {})],
      [(2, "naoya", "You... annoying... BRATS.", "shout")]),
    S("S55", 324, 8, "fsCounterB",
      "Levi on one knee swaps to his last gas tank and slams fresh blades into his handles, calm and focused.",
      [(2, "click", {}), (3, "click", {}), (4, "gas", {})],
      [(5, "levi", "Mikasa. Naoya. Together.", "say")]),
    S("S56", 332, 12, "fsCounterB",
      "The trio regroups on a high rooftop against the dusk sky, looking down at the two battered heroes. A slow push "
      "as the music tightens.",
      [(0, "zip", {}), (2, "land", {}), (6, "riser", {"beats": 6})]),

    # ---------------- STANDS (bars 86-101): the trio takes it back, near misses
    S("S57", 344, 8, "fsStands",
      "Naoya at full speed: the screen fills with 24-fps afterimages and a film-strip motif racing across the frame. "
      "He lands three palm strikes on Deku in one second, and Deku reels. Then he turns on Bakugo.",
      [(0, "afterimage", {}), (1, "thud", {}), (1.5, "thud", {}), (2, "thud", {}), (3, "afterimage", {}), (5, "afterimage", {})],
      [(0.5, "naoya", "Real speed... like THIS.", "say")]),
    S("S58", 352, 4, "fsStands",
      "Naoya's palm touches Bakugo, but Bakugo was waiting and detonates point-blank. Naoya's own cel frame cracks and "
      "he is blown away.",
      [(2, "freeze", {}), (2.5, "explode_l", {}), (2.7, "shatter", {})],
      [(0.5, "bakugo", "Touch me and you EXPLODE.", "say")]),
    S("S59", 356, 8, "fsStands",
      "Levi's SPIN attack: a whirling cyclone of blade arcs descending on Deku. Its edge catches him: costume "
      "shredded, he is thrown across the street. (The trio scores.)",
      [(0, "zip", {}), (1, "spin", {"beats": 5}), (5, "thud", {}), (6, "crash", {})]),
    S("S60", 364, 4, "fsStands",
      "The cyclone comes round for a second pass; Deku FLOATs straight up out of its path by a hair.",
      [(0.5, "float", {})],
      [(0.2, "deku", "FLOAT!", "attack")]),
    S("S61", 368, 4, "fsStands",
      "Blackwhip catches both of Levi's blades mid-spin. Levi lets them go and kicks Deku square in the face, a clean hit.",
      [(0.5, "whip", {}), (2.5, "thud", {})]),
    S("S62", 372, 4, "fsStands",
      "Levi lands lightly; Deku wipes his mouth and smiles. Mutual respect.",
      [],
      [(1, "levi", "Not bad, brat.", "say")]),
    S("S63", 376, 8, "fsStands",
      "Mikasa dives on Bakugo and pins his cracked gauntlet to a wall with her blade. He blasts free with the other "
      "hand; both are knocked sprawling.",
      [(1, "clang", {}), (2, "slash", {}), (4, "explode_m", {}), (5, "thud", {})]),
    S("S64", 384, 8, "fsStands",
      "The three take positions in a pincer: Levi left, Mikasa right, Naoya above. The heroes are breathing hard, "
      "back to back. Slow push.",
      [(0, "zip", {}), (2, "zip", {}), (4, "afterimage", {})]),
    S("S65", 392, 16, "fsStands",
      "All three attack at once from three sides, and time slows to a crawl (the music drops). Blade tips glint and "
      "Naoya's palm reaches.",
      [(0, "zip", {}), (0.5, "zip", {}), (1, "afterimage", {}), (2, "riser", {"beats": 12}), (14, "silence", {"beats": 2})]),

    # ---------------- FINALE (bars 102-117): down to the last second
    S("S66", 408, 8, "fsFinale",
      "Slow motion, back to back: the three closing in from all sides; the heroes' eyes meet.",
      [(0, "heartbeat", {"beats": 8})],
      [(1, "deku", "Kacchan!", "shout"), (3, "bakugo", "I KNOW!", "shout")]),
    S("S67", 416, 4, "fsFinale",
      "Blackwhip explodes out of Deku and binds Levi and Mikasa in mid-air, wrapping them tight.",
      [(0, "whip", {}), (0.5, "whip", {}), (1, "crackle_big", {})]),
    S("S68", 420, 8, "fsFinale",
      "Bakugo spins into the air, explosions building into a tornado: HOWITZER IMPACT blasts Naoya into the sky.",
      [(0, "explode_s", {}), (1, "explode_s", {}), (2, "explode_m", {}), (3, "riser", {"beats": 2}), (5, "explode_huge", {})],
      [(1, "bakugo", "HOWITZER...", "attack"), (5, "bakugo", "IMPACT!!!", "attack")]),
    S("S69", 428, 4, "fsFinale",
      "Bakugo, his gauntlet finally shattering, grabs Deku's wrist and launches him straight up with his last big "
      "explosion.",
      [(1, "explode_m", {}), (1.5, "whoosh", {})],
      [(0.5, "bakugo", "GO, DEKU!!", "shout")]),
    S("S70", 432, 8, "fsFinale",
      "Deku in the sky at 100%, his arm blazing with lightning. Below, Levi spins free of the Blackwhip on his last gas "
      "and rockets straight up at him, blade first.",
      [(0, "crackle_big", {}), (2, "gas", {}), (3, "zip", {}), (4, "riser", {"beats": 4})]),
    S("S71", 440, 8, "fsFinale",
      "DETROIT SMASH against Levi's blade. In slow motion the blade tip stops an inch from Deku's eye as the punch "
      "lands. The blade shatters, and the air-pressure cone parts the clouds.",
      [(3, "clang", {}), (5, "silence", {"beats": 1}), (6, "smash_huge", {})],
      [(1, "deku", "DETROIT...", "attack"), (6, "deku", "SMASH!!!", "attack")]),
    S("S72", 448, 8, "fsFinale",
      "The shockwave hits the street, blasting Levi and Mikasa away; buildings sway and the frame goes white.",
      [(0, "impact", {}), (1, "debris", {})]),
    S("S73", 456, 8, "fsFinale",
      "A huge dust cloud rolls over the city. Silence and wind. Two silhouettes are still standing in the dust: "
      "Bakugo, swaying, and Naoya, battered, behind him.",
      [(0, "wind", {"beats": 8})]),
    S("S74", 464, 8, "fsFinale",
      "The last second. Naoya stutters forward for one final touch; Bakugo, without turning, snaps his fingers: one "
      "tiny pop of an explosion, all he has left. A beat of silence, then Naoya topples.",
      [(0, "heartbeat", {"beats": 4}), (2, "afterimage", {}), (4.5, "explode_s", {}), (7, "thud", {})]),

    # ---------------- OUTRO (bars 118-125)
    S("S75", 472, 8, "fsOutro",
      "Levi on one knee in the rubble, gas tanks empty, both blades snapped. He exhales.",
      [],
      [(2, "levi", "...Tch. You win, brats.", "say")]),
    S("S76", 480, 4, "fsOutro",
      "Mikasa sits against rubble, scarf pulled up over her chin, exhausted, and gives a small nod."),
    S("S77", 484, 4, "fsOutro",
      "Naoya face-down in the dust, out cold, one hand still reaching.",
      [(0, "debris", {})],
      [(1, "naoya", "...ngh.", "say")]),
    S("S78", 488, 8, "fsOutro",
      "Bakugo, swaying, trying to look unbothered. Then his knees give out; Deku catches his arm and laughs, and they "
      "hold each other up, both wrecked.",
      [(4, "thud", {})],
      [(1, "bakugo", "...Told ya. Easy.", "say")]),
    S("S79", 496, 8, "fsOutro",
      "Final card: WINNER: DEKU & BAKUGO over both silhouettes against the sunset, then a fade out.",
      [(0, "impact", {})],
      [(0.5, "card", "WINNER: DEKU & BAKUGO", "attack")]),
]

TOTAL_BEATS = 504
# act boundaries in bars, for the score
ACTS = [("intro", 0, 14), ("clash", 14, 38), ("freeze", 38, 54), ("rise", 54, 62), ("counter", 62, 86),
        ("stands", 86, 102), ("finale", 102, 118), ("outro", 118, 126)]


def check() -> None:
    b = 0
    for s in SHOTS:
        assert s["beat"] == b, (s["id"], s["beat"], b)
        b += s["beats"]
        for c in s["cues"]:
            assert c[1] in SFX, (s["id"], c)
            assert 0 <= c[0] < s["beats"], (s["id"], c)
        for ln in s["lines"]:
            assert 0 <= ln[0] < s["beats"], (s["id"], ln)
    assert b == TOTAL_BEATS, b
    assert ACTS[-1][2] * 4 == TOTAL_BEATS


if __name__ == "__main__":
    check()
    print(f"{len(SHOTS)} shots, {TOTAL_BEATS} beats = {TOTAL_BEATS * BEAT:.1f} s")
