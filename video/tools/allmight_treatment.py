"""Writes video/treatments/allmight-vs.json from the soundtrack's timeline (out/allmight-vs/raw/timeline.json).

The scene times, captions and every event the scenes react to come from the timeline that
allmight_build.py wrote, so the picture follows the soundtrack exactly. Event times are snapped to the
frame they land on (frame = floor(t * 30 + 0.5)), so `t >= P.impactT` is true from the event's own frame.

    uv run python video/tools/allmight_treatment.py
"""

from __future__ import annotations

import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TIMELINE = ROOT / "out" / "allmight-vs" / "raw" / "timeline.json"
OUT = ROOT / "video" / "treatments" / "allmight-vs.json"
FPS = 30

# Words per caption chunk, one row per narration line (a chunk is what is on screen at once).
CHUNKS = [
    [2, 2, 2, 3],   # could prime / all might / beat up / the name
    [2, 2],
    [3, 2, 2],
    [2, 2, 2],
    [4, 2, 3],
    [1, 1, 1],
    [3, 4],
    [3, 1, 2],
    [4, 4, 2, 2],
    [1, 1, 1],
    [3, 3, 2],
    [3, 3],
    [2, 4, 4],
    [2, 3, 3, 1],
]


def snap(t: float) -> float:
    return math.floor(t * FPS + 0.5) / FPS


def r3(t: float) -> float:
    # exactly the frame's time (frame / 30), so `t >= P.x` in a scene is true from the event's own frame
    return snap(t)


def main() -> None:
    tl = json.loads(TIMELINE.read_text())
    ev = {k: float(v) for k, v in tl["events"].items()}
    seg = tl["segments"]
    caps = tl["captions"]
    assert len(caps) == len(CHUNKS), (len(caps), len(CHUNKS))

    lines = []
    for ws, ch in zip(caps, CHUNKS):
        assert sum(ch) == len(ws), ([w[0] for w in ws], ch)
        lines.append({"t0": round(ws[0][1], 3), "t1": round(ws[-1][2], 3),
                      "words": [[round(a, 3), round(b, 3), w] for w, a, b in ws], "chunks": ch})

    def word(line: int, k: int) -> float:
        """Start of word k of caption line `line` (0-based)."""
        return r3(caps[line][k][1])

    def find(line: int, text: str) -> float:
        for w, a, _ in caps[line]:
            if w.strip(".,!?").lower() == text.lower():
                return r3(a)
        raise KeyError((line, text))

    E = {k: r3(v) for k, v in ev.items()}
    beats = [round(b, 4) for b in tl["beats"]]
    heartbeats = [round(h, 4) for h in tl["heartbeats"]]
    end = E["end"]

    def beats_in(a: float, b: float) -> list[float]:
        return [x for x in beats if a - 0.01 <= x < b]

    # scene boundaries (snapped)
    b_hero = E["bell"]
    b_villain = r3(caps[4][0][1] - 0.18)          # just before "And in THAT corner"
    b_cave = r3(seg["plan"]["at"])
    b_chase = r3(seg["run"]["at"])
    b_slow = E["time"]
    b_kick = E["slow_end"]
    b_orbit = r3(seg["orbit"]["at"])
    b_verdict = r3(seg["verdict"]["at"])

    PAL_HERO = {"blue": "#1F5BD8", "blueDeep": "#123A9A", "red": "#E3262B", "redDeep": "#9E1220", "gold": "#FFC928",
                "goldDeep": "#E08A00", "white": "#FFFFFF", "sky": "#4FB3FF", "ink": "#0B0B12"}
    PAL_DESERT = {"sand": "#E2B36B", "rock": "#B5793A", "rockDeep": "#7A4E2A", "haze": "#F3D9A4", "sky": "#7EC8F2",
                  "skyHot": "#F7D28C", "camo1": "#6E7B3A", "camo2": "#A89A5B", "camo3": "#4C4A2A", "ink": "#0B0B12"}
    PAL_SLOW = {"night": "#1A2233", "steel": "#5B6B85", "frost": "#C9D3E6", "aura": "#FFD23F", "auraBlue": "#6FD3FF",
                "ink": "#05070D"}
    PAL_SPACE = {"void": "#05060F", "earth": "#2F7DE1", "earthDeep": "#173E8A", "cloud": "#F4F8FF", "glow": "#7FE3FF",
                 "hud": "#5CFF9D", "ink": "#0B0B12"}

    timeline = [
        {
            "id": "hook", "scene": "amHook", "t0": 0, "t1": b_hero, "palette": {**PAL_HERO, **{k: PAL_DESERT[k] for k in ("sand", "rock", "rockDeep", "haze")}},
            "params": {"vsT": E["vs"], "couldT": word(0, 0), "nameT": find(0, "Osama"), "letsT": word(1, 0),
                       "downT": find(1, "down"), "bellT": E["bell"], "beats": beats_in(0, b_hero)},
            "post": {"bloom": 0.16, "vignette": 0.22, "shake": [[0, 16], [0.45, 0, "smooth"]], "rgbSplit": [[0, 10], [0.25, 0, "smooth"]]},
            "brief": (
                "THE HOOK: a 'WHO WOULD WIN?' meme card, the scroll-stopper. Layout (1080x1920): a jagged diagonal lightning DIVIDER "
                "(white-hot core, cyan/gold glow, crackling, boiling every 2-3 frames) splits the screen into a TOP panel (y 0 to ~1000, "
                "All Might's side: a rotating blue-and-gold sunburst, sparkles, a little halftone) and a BOTTOM panel (y ~1000 to 1920, "
                "bin Laden's side: a dusty ochre/orange sunburst with sand haze drifting). At P.vsT (0.0 s, the slam in the soundtrack) "
                "everything SLAMS in at once: a big 'VS' (Bangers, fire gradient, thick outline, a red/yellow burst behind it) lands on the "
                "divider at the centre (slamIn), the divider cracks open with a white flash, and 'WHO WOULD WIN?' (Bangers, hero gradient, "
                "slightly slanted) pops in at the top (y ~170). ALL MIGHT (lib/allmight.mjs, pose 'hero', grin) occupies the top panel, big "
                "(head around y 330-450, body to the divider, cropped by it), sliding in from the left with speed lines and settling by "
                "~0.2 s; a 'ting' sparkle glints on his teeth at ~0.9 s. BIN LADEN (lib/binladen.mjs, pose 'stand', nervous) is in the "
                "bottom panel as a bust/three-quarter shot, his head around y 1420-1600 (below the caption band), sliding in from the right "
                "at ~0.1 s; sweat drops appear when the narrator says his name (P.nameT). Name plates: 'PRIME ALL MIGHT' on a small "
                "tilted plate near the top-left of the top panel (y ~560, Anton, white on blue with gold border) and 'OSAMA BIN LADEN' on a "
                "plate near y ~1090 left side (white on rust-red), both popping in with popIn shortly after their names are spoken "
                "(P.couldT+0.6 and P.nameT). At P.letsT ('Let's break it down!'): a punch-in zoom (scale the whole composition 1.0->1.08 "
                "quickly), All Might switches to 'flex', bin Laden flinches (bigger sweat, eyes wide). Pulse the sunbursts and the VS "
                "slightly on P.beats (a muffled intro beat). The last ~0.15 s before P.bellT: a white glow builds for the bell cut."),
        },
        {
            "id": "hero", "scene": "amHero", "t0": b_hero, "t1": b_villain, "palette": PAL_HERO,
            "params": {"cornerT": word(2, 0), "symbolT": find(2, "Symbol"), "peaceT": find(2, "Peace"), "punchesT": word(3, 0),
                       "literallyT": find(3, "literally"), "weatherT": E["weather"], "beats": beats_in(b_hero, b_villain)},
            "post": {"bloom": 0.18, "vignette": 0.2, "grain": 0.03,
                     "shake": [[E["weather"], 0], [E["weather"], 18, "step"], [E["weather"] + 0.7, 0, "smooth"]]},
            "brief": (
                "BLUE CORNER: ALL MIGHT. Starts on the bell (a fresh 'round'). 'In this corner... the Symbol of Peace!' then 'His punches "
                "literally change the WEATHER.' SHOT 1 (start to ~P.punchesT): a heroic low-angle full figure of All Might (pose 'hero', "
                "grin) centred, huge (feet near y ~1600, hair tips near y ~250), on a sunny bright-blue sky with a slowly rotating gold "
                "sunburst behind him, cartoon clouds drifting, light rays; a boxing-ring corner post with blue padding and ropes in the "
                "foreground at the bottom-left corner sells 'in this corner'. At P.symbolT..P.peaceT: a gleaming 'ting' sparkle on his "
                "grin and a sparkle burst around him; a TALE-OF-THE-TAPE stat card (a blue card with a gold border, top-right, y ~250-700, "
                "three stat bars labelled with tiny Anton labels 'POWER', 'SPEED', 'SMILE') slides in and each bar fills and OVERFLOWS, "
                "bursting through the card's right edge with a pop (bars stagger on P.beats). SHOT 2 (from P.punchesT): the camera tilts "
                "up/zooms as he crouches into an UPPERCUT wind-up (pose blending toward 'uppercut'), clouds gathering above. At P.weatherT "
                "(the thunder + rain sound): he fires the uppercut into the sky — a huge white ring of air blasts upward, the clouds above "
                "are punched open into a swirling vortex hole, a lightning flash, the sky turns stormy blue-grey and it starts RAINING "
                "(slanted rain streaks over everything, splashes at his feet). He stays in the finished uppercut, grinning in the rain, "
                "then gives a thumbs up just before the end (~P.weatherT+0.5). Pulse the sunburst/rays on P.beats in shot 1."),
        },
        {
            "id": "villain", "scene": "amVillain", "t0": b_villain, "t1": b_cave, "palette": PAL_DESERT,
            "params": {"thatT": word(4, 0), "worldsT": find(4, "world's"), "wantedT": find(4, "wanted"),
                       "undefeatedT": word(5, 0), "hideSeekT": word(5, 1), "championT": E["champion"],
                       "beats": beats_in(b_villain, b_cave)},
            "post": {"bloom": 0.12, "vignette": 0.26, "grain": 0.04, "paper": 0.15},
            "brief": (
                "RED CORNER: BIN LADEN. 'And in THAT corner... the world's most wanted man.' then 'Undefeated hide-and-seek champion.' "
                "SHOT 1 (start to ~P.undefeatedT-0.1): a weathered wooden board / dusty wall in warm desert light. At P.thatT a parchment "
                "WANTED POSTER (old-west style, torn edges, nail holes, sepia; the word 'WANTED' in big Anton lettering at its top) SLAMS "
                "onto the wall (dust puff, slight bounce), filling the middle of the frame (y ~250-1100). Inside it, bin Laden's caricature "
                "portrait (lib/binladen.mjs bust, pose 'stand', looking shifty, eyes darting side to side). At P.worldsT/P.wantedT more "
                "WANTED posters slam on around it one by one on the beats (P.beats), smaller and overlapping, until the wall is covered "
                "('most wanted'), each with a little '!' burst; a slow push-in. SHOT 2 (from P.undefeatedT): a goofy desert scene: bin "
                "Laden 'hiding' behind a skinny cactus that is far too small for him (his turban, beard and robe stick out on both sides), "
                "trying to look casual, with comic '?' marks popping over the cactus; at P.hideSeekT a second sight gag: the cactus "
                "sweats too. At P.championT (the word 'champion'): a confetti cannon burst and a giant shiny GOLD TROPHY pops in (popIn, "
                "sparkles, a sunburst behind it) — he holds it up proudly in pose 'smug' on a little first-place podium; the trophy's "
                "plaque reads 'HIDE & SEEK' (small Anton). Keep him goofy and harmless; no weapons anywhere."),
        },
        {
            "id": "cave", "scene": "amCave", "t0": b_cave, "t1": b_chase, "palette": PAL_DESERT,
            "params": {"planT": word(6, 0), "hideT": find(6, "Hide"), "caveT": E["cave"], "amPlanT": word(7, 0),
                       "removeT": find(7, "Remove"), "mountainT": find(7, "mountain"), "explosionT": E["explosion"],
                       "iamhereT": E["iamhere"], "beats": beats_in(b_cave, b_chase)},
            "post": {"bloom": 0.15, "vignette": 0.22, "grain": 0.03,
                     "shake": [[E["explosion"], 0], [E["explosion"], 26, "step"], [E["explosion"] + 1.2, 0, "smooth"],
                               [E["iamhere"], 0], [E["iamhere"], 12, "step"], [E["iamhere"] + 0.5, 0, "smooth"]],
                     "invert": [[E["explosion"], 0], [E["explosion"], 1, "step"], [E["explosion"] + 2 / 30, 0, "step"]],
                     "flash": [[E["explosion"], 0], [E["explosion"] + 2 / 30, 0.9, "step"], [E["explosion"] + 0.5, 0, "smooth"],
                               [E["iamhere"], 0], [E["iamhere"], 0.5, "step"], [E["iamhere"] + 0.3, 0, "smooth"]]},
            "brief": (
                "THE PLAN. 'Bin Laden's plan? Hide in a cave.' then 'All Might's plan? Remove... the mountain.' SHOT 1 (start to "
                "P.amPlanT): a big cartoon desert MOUNTAIN (layered ochre/brown rock strata, chunky outlined shapes, a hot pale sky, "
                "heat shimmer, a few rocks and a cactus) fills the frame, with a dark CAVE mouth at its base (y ~1000-1150). Bin Laden "
                "(pose 'sneak') tiptoes across from the right and scurries into the cave (by ~P.hideT+0.6). At P.caveT the camera has "
                "pushed in on the black cave mouth: only his two big white cartoon EYES blink in the darkness, and a single water DRIP "
                "falls from the cave roof with a tiny splash ring (the drip sound is ~0.25 s after P.caveT). SHOT 2 (from P.amPlanT): pull "
                "back to a wider view: ALL MIGHT stands on the plain to the left of the mountain (pose 'hero' then cracking his knuckles), "
                "grinning, dwarfed by the mountain but completely confident. At P.removeT ('Remove...') he plants his feet and draws back "
                "his fist (pose toward 'windup'), the camera dollies slowly; dust starts lifting. At P.explosionT: ONE PUNCH — the post "
                "gives 2 inverted impact frames and a flash; the WHOLE MOUNTAIN blows apart: chunky outlined rock fragments fly outward "
                "and up in all directions (spinning, big to small), concentric shockwave rings, a huge puffy CARTOON DUST CLOUD billows "
                "and rolls outward (outlined puffs, NOT fire, NOT a mushroom cloud), a 'KA-BOOM!' (Bangers, fire gradient, burst behind) "
                "slams in at the top. As the dust thins (~P.explosionT+0.5), where the mountain was there is only flat ground and BIN "
                "LADEN in pose 'hide' (crouched, holding one small rock over his head as cover), totally exposed, blinking. At P.iamhereT "
                "(brass hit): ALL MIGHT lands right behind/beside him in a superhero landing (pose 'land', ground cracks, dust ring), "
                "then rises with expression 'shout' and a big jagged shout balloon 'I AM HERE!' (Bangers, red gradient, white outer "
                "outline) pops in at the top (y ~300-520); bin Laden jumps out of his skin (pose 'shock', sweat drops flying, jaw "
                "dropped). Hold the gag to the end of the entry."),
        },
        {
            "id": "chase", "scene": "amChase", "t0": b_chase, "t1": b_slow, "palette": PAL_DESERT,
            "params": {"runT": word(8, 0), "butT": find(8, "but"), "fasterT": E["faster"], "soundT": E["sound"],
                       "beats": beats_in(b_chase, b_slow + 0.6)},
            "post": {"bloom": 0.14, "vignette": 0.2, "grain": 0.03, "zoom": [[E["sound"], 0], [E["sound"], 0.05, "step"], [E["sound"] + 0.4, 0, "smooth"]],
                     "shake": [[E["sound"], 0], [E["sound"], 20, "step"], [E["sound"] + 0.6, 4, "smooth"]]},
            "brief": (
                "THE CHASE. 'He tries to run... but prime All Might is FASTER than sound!' A side-scrolling desert chase with a driving "
                "phonk beat (rolls). BIN LADEN (pose 'run': legs a blurred cartoon wheel, robe and jacket flapping, turban tail streaming, "
                "arms flailing, sweat flying, panicked face) runs left-to-right in the middle of the frame (y ~600-1150), the camera "
                "tracking him: parallax layers whizz past (far dunes slow, near rocks/cacti/scrub fast with motion blur), dust puffs kicked "
                "up behind each footfall on P.beats, horizontal speed streaks. Bounce the camera slightly on the beats. At P.fasterT (the "
                "WHOOSH): ALL MIGHT blasts past him from the left in pose 'fly' as a streaking blur (a smear frame, a long motion trail of "
                "blue/gold, speed lines), overtaking him. At P.soundT (the BOOM): a SONIC BOOM — a white conical vapour cone flares around "
                "All Might, a big shockwave ring, sand blasted outward, a 'BOOM!' (Bangers, white/blue gradient with a burst) slams at the "
                "top; All Might is suddenly standing dead ahead (pose 'hero', arms crossed or fists on hips) and bin Laden SKIDS to a stop "
                "(pose 'skid', heels dug in, sand spraying) right at his chest, looking up in pure terror. Hold that for the last ~0.6 s."),
        },
        {
            "id": "slow", "scene": "amSlow", "t0": b_slow, "t1": b_kick, "palette": PAL_SLOW,
            "params": {"timeT": E["time"], "slowsT": find(9, "slows"), "downT": find(9, "down"), "heT": word(10, 0),
                       "windsT": E["winds"], "unitedT": find(10, "United"), "smashT": E["smash"], "lastT": word(11, 0),
                       "secondT": E["second"], "endT": b_kick, "heartbeats": heartbeats},
            "post": {"bloom": 0.2, "vignette": 0.38, "grain": 0.06},
            "brief": (
                "TIME STOPS. A tape-stop at P.timeT, then a sub drone and HEARTBEATS (P.heartbeats, every 1.0 s, then every 0.62 s after "
                "the wind-up starts). 'Time... slows... down.' then 'He winds up the United States of Smash...' then 'and at the very last "
                "second...'. The world freezes and drains to a cold blue-grey duotone (night/steel/frost from the palette) with heavy grain "
                "and halftone; dust grains, pebbles and sweat drops HANG in mid-air (tiny drift only). Each heartbeat gives a subtle zoom "
                "pulse and a darkening vignette pulse (do it in the scene: scale the composition 1.0->1.025 and back over ~0.25 s at each "
                "beat time). SHOT 1 (P.timeT to ~P.downT+0.5): close-up of bin Laden's frozen terrified face (huge white eyes, tiny "
                "pupils, a sweat drop frozen beside him, beard strands mid-air), slow push-in. SHOT 2 (from ~P.heT): a slow pan/cut to "
                "ALL MIGHT, the only thing in FULL COLOUR. At P.windsT he begins the wind-up (pose 'windup', expression 'grit'): his right "
                "fist pulls far back, the torso twists, muscles bulge, a CHARGING AURA grows around him (gold and electric-blue energy "
                "flames, wind lines spiralling inward, small rocks rising off the ground, the ground cracking under his boots), the aura "
                "and the shake grow with every heartbeat. At P.smashT ('Smash'): his shadowed eyes FLARE bright blue. From P.lastT to "
                "P.secondT: an extreme close-up push-in on his face — the grin and one glowing eye fill the frame; at P.secondT a sharp "
                "'ting' glint flashes in the eye. Hold the tension (everything trembling) until the end of the entry."),
        },
        {
            "id": "kick", "scene": "amKick", "t0": b_kick, "t1": b_orbit, "palette": {**PAL_HERO, **PAL_DESERT},
            "params": {"ussofT": E["ussof"], "impactT": E["impact"], "launchT": E["launch"], "twinkleT": E["twinkle"],
                       "endT": b_orbit},
            "post": {"bloom": 0.2, "vignette": 0.2, "grain": 0.03,
                     "shake": [[E["ussof"], 0], [E["ussof"], 6, "step"], [E["impact"], 8, "smooth"], [E["impact"], 30, "step"],
                               [E["impact"] + 0.9, 0, "smooth"]],
                     "rgbSplit": [[E["impact"] + 3 / 30, 0], [E["impact"] + 3 / 30, 24, "step"], [E["impact"] + 0.45, 0, "smooth"]],
                     "zoom": [[E["impact"], 0], [E["impact"], 0.06, "step"], [E["impact"] + 0.5, 0, "smooth"]]},
            "brief": (
                "THE DROP KICK. Colour slams back to full saturation. SHOT 1 (start to P.impactT): a dynamic low-angle two-shot: ALL "
                "MIGHT (pose 'windup', aura blazing, the giant punch cocked) towering over BIN LADEN (pose 'shock'), concentration lines "
                "converging on All Might's fist. At P.ussofT (808 hit + reverse swell): 'UNITED STATES OF...' (Bangers, hero gradient, two "
                "lines, slamIn) at the top (y ~260-480), everything shaking harder as the swell rises. At P.impactT: THE TWIST — instead "
                "of the punch, All Might LEAPS and lands a flying DROP KICK (pose 'dropkick', both boots into bin Laden's chest). Draw "
                "IMPACT FRAMES in the scene: the impact frame itself and the next 2 frames are pure black-and-white manga frames (white "
                "background, black silhouettes of both, black radial impact lines from the contact point), then colour returns with a "
                "huge shockwave ring, a dust explosion and sand blasting outward, and 'DROP KICK!!!' (Bangers, fire gradient, burst "
                "behind, slamIn) at the top replacing the previous lettering. Bin Laden's face squashes comically for 2 frames (no "
                "injury). At P.launchT: bin Laden is LAUNCHED up and away toward the upper right of the sky, spinning (pose 'launched'), "
                "shrinking fast with a smoke/speed trail while All Might lands and stands (pose 'shade', hand over his eyes) watching "
                "him go, the sky above opening up. At P.twinkleT (the 'ding'): bin Laden, now a tiny dot high in the sky, vanishes in a "
                "classic cartoon TWINKLE — a bright four-point star sparkle flashing (with a small '*ding*' in Bangers next to it). The "
                "camera holds on the empty sky with All Might's silhouette until the end of the entry."),
        },
        {
            "id": "orbit", "scene": "amOrbit", "t0": b_orbit, "t1": b_verdict, "palette": PAL_SPACE,
            "params": {"nameT": word(12, 0), "locatedT": find(12, "located"), "lowT": find(12, "low"), "orbitT": E["orbit"]},
            "post": {"bloom": 0.22, "vignette": 0.24, "grain": 0.03},
            "brief": (
                "LOW EARTH ORBIT (the goofy victory tune has started). 'Bin Laden has now been located... in low Earth orbit.' Deep space "
                "(near-black, a rich starfield with a few twinkling stars), the curve of EARTH filling the bottom of the frame (y ~1350 "
                "down; blue oceans, white swirling clouds, a glowing cyan atmosphere rim; it rotates very slowly). BIN LADEN floats in the "
                "middle of the frame (y ~600-1000) in pose 'float' (slowly tumbling, curled up, beard and turban tail drifting in zero-g, "
                "dizzy cartoon stars circling his head, a sad, sheepish face; at ~P.locatedT he gives a tiny embarrassed wave). A small "
                "satellite drifts slowly past in the background. At P.locatedT a green targeting HUD appears around him (corner brackets "
                "converging, scan lines, a crosshair, blinking 'TARGET LOCATED' in small Anton at the top of the HUD box); at P.orbitT the "
                "brackets SNAP tight onto him (lock-on, a ping ring) and a tag 'LOW EARTH ORBIT' appears below the box. Gentle and funny, "
                "slow camera float."),
        },
        {
            "id": "verdict", "scene": "amVerdict", "t0": b_verdict, "t1": end, "palette": PAL_HERO,
            "params": {"verdictT": E["verdict"], "winsT": E["wins"], "wasntT": word(13, 5), "closeT": E["close"], "endT": end},
            "post": {"bloom": 0.18, "vignette": 0.2, "grain": 0.03,
                     "shake": [[E["close"], 0], [E["close"], 10, "step"], [E["close"] + 0.4, 0, "smooth"]]},
            "brief": (
                "THE VERDICT. 'The verdict? All Might wins. It wasn't even CLOSE!' A triumphant hero shot: ALL MIGHT centre (pose "
                "'thumbsup', expression 'smug' — a wink and his giant grin) from the knees up, big (head y ~380-560), on a rotating "
                "gold/blue sunburst with sparkles and light rays; confetti and streamers fall throughout. At P.verdictT: a quick zoom-in "
                "bump. At P.winsT: a red RIBBON BANNER swings in at the top with 'ALL MIGHT WINS' (Bangers, white with an ink outline) and "
                "a 'K.O.' burst pops beside it; a big sparkle glints on his teeth. At P.closeT: a red rubber STAMP 'NOT EVEN CLOSE' slams "
                "down diagonally across the lower-middle area (y ~1450, below the caption band) with a little shake. In the sky behind "
                "him, a tiny star twinkles once (bin Laden, a callback) at ~P.closeT+0.6. Keep everything gently moving (breathing idle, "
                "rotating sunburst, falling confetti) to the end; the engine fades to black over the last half second."),
        },
    ]

    transitions = [
        {"type": "flash", "t": b_hero, "dur": "0.3s", "params": {"peak": 0.85, "tau": 0.09, "color": "#FFFFFF"}, "why": "the bell: a new round"},
        {"type": "flash", "t": b_villain, "dur": "0.2s", "params": {"peak": 0.5, "tau": 0.06, "color": "#FFE6B0"}, "why": "the other corner"},
        {"type": "flash", "t": b_chase, "dur": "0.2s", "params": {"peak": 0.45, "tau": 0.06, "color": "#FFFFFF"}, "why": "the chase starts"},
        {"type": "flash", "t": b_kick, "dur": "0.25s", "params": {"peak": 0.7, "tau": 0.07, "color": "#FFFFFF"}, "why": "colour slams back"},
        {"type": "flash", "t": b_verdict, "dur": "0.3s", "params": {"peak": 0.6, "tau": 0.08, "color": "#FFF3C0"}, "why": "the verdict"},
        {"type": "fade_to_black", "t": round(end - 0.5, 4), "dur": "0.56s"},   # runs past the last frame (44.5 s)
    ]

    spec = {
        "song": "allmight-vs (our own narration, phonk beat, sound effects and a closing tune)",
        "title_of_film": "Could prime All Might drop-kick Osama bin Laden?",
        "notes": ("A 44.5 s vertical short. Style bible, characters, taste rules and safe areas: video/treatments/allmight-vs.md. "
                  "Generated by video/tools/allmight_treatment.py from out/allmight-vs/raw/timeline.json; edit the generator, "
                  "not this file."),
        "global": {"canvas": [1080, 1920], "originalAudio": True, "degPerSemi": 0, "seed": 44},
        "title": None,
        "post": {"bloom": 0.15, "bloomRadius": 16, "vignette": 0.18, "grain": 0.025},
        "captions": {"style": {"y": 0.655, "size": 104, "tilt": 2, "hold": 0.4}, "lines": lines},
        "timeline": timeline,
        "transitions": transitions,
    }
    OUT.write_text(json.dumps(spec, indent=1, ensure_ascii=False) + "\n")
    print(f"wrote {OUT.relative_to(ROOT)}: {len(timeline)} entries, {len(lines)} caption lines, end {end}")
    for e in timeline:
        print(f"  {e['id']:8s} {e['scene']:10s} {e['t0']:7.3f} - {e['t1']:7.3f}  frames {round(e['t0'] * FPS)}-{round(e['t1'] * FPS)}")


if __name__ == "__main__":
    main()
