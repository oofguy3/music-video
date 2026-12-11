#!/usr/bin/env bash
# The fight video's final pipeline, from the tests to the delivery copies. It stops at the first failing step
# and always ends with a short summary.
#
#   video/tools/fight_deliver.sh                   every step, in order
#   video/tools/fight_deliver.sh --from render     start at a step (re-run from the middle)
#   video/tools/fight_deliver.sh --to bench        stop after a step
#   video/tools/fight_deliver.sh --only avcheck    one step (--from avcheck --to avcheck)
#   video/tools/fight_deliver.sh --skip bench,web  leave steps out (comma-separated, repeatable)
#   video/tools/fight_deliver.sh --dry-run         print every command, run nothing
#   video/tools/fight_deliver.sh --workers 2       threads for the full render (default 3, as render.mjs)
#   video/tools/fight_deliver.sh --list            the step names
#
# Steps:
#   tests      node --test test/*.test.mjs (in video/)
#   plan       the shot-table check: uv run python video/tools/fight_plan.py
#   treatment  regenerate video/treatments/fight-vs.json: uv run python video/tools/fight_treatment.py
#   purity     every shot's scene module loads (no debug-scene fallback), then node render.mjs purity --entry ID
#              for every shot: purity takes one --entry per run (without one it checks a frame range instead)
#   bench      node render.mjs bench: every shot in one run -> out/fight-vs/video/work/bench.json; reports the
#              slowest shots and any over the 300 ms p95 budget (a warning, not a failure)
#   render     node render.mjs full -> out/fight-vs/video/fight-vs.mp4
#   avcheck    uv run python -m audiotool.avcheck (from the repo root) with the big hits as --events frames;
#              fails on a missed hit, an A/V offset, or a wrong size, rate or frame count -> out/fight-vs/deliver/
#   web        the whole video at 1280x720 under 28 MiB -> out/fight-vs/video/fight-vs-720p.mp4
#   parts      render.mjs cut at frame 2976 (99.2 s) into two 1080p parts, then render.mjs web on each, each under
#              28 MiB -> out/fight-vs/video/fight-vs-part1.mp4, fight-vs-part2.mp4 (the cuts: fight-vs-part*-cut.mp4)
#
# Each step's output is also written to out/fight-vs/deliver/logs/<step>.log.
# Exit status: 0 every selected step passed, 1 a step failed, 2 bad arguments or a missing tool or input.

set -uo pipefail

HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
VIDEO=$(dirname "$HERE")
REPO=$(dirname "$VIDEO")
SLUG=fight-vs
SONG=$REPO/out/$SLUG
OUT=$SONG/video                      # render.mjs's output folder for this slug
MOTION=$SONG/stages/motion.json
MIX=$SONG/audio/mix.wav
TREATMENT=$VIDEO/treatments/$SLUG.json
WORK=$SONG/deliver
LOGS=$WORK/logs
FULL=$OUT/$SLUG.mp4
WEB720=$OUT/$SLUG-720p.mp4
PART1=$OUT/$SLUG-part1.mp4
PART2=$OUT/$SLUG-part2.mp4
CAP_MIB=28
SPLIT_FRAME=2976                     # 99.2 s
BUDGET_MS=300                        # p95 per 1080p frame, one thread (the scenes' meta.budgetMs)
# The picture's big hits (each lands on its sound cue in fight_plan.py): VS, first impact, BLACKWHIP, ST. LOUIS SMASH,
# Deku's surge, SMOKESCREEN, STUN GRENADE, the spears, the trap, HOWITZER, DETROIT SMASH, the whiteout, the end card.
# (32.0, 163.2 and 188.8 are cuts, not hits: avcheck's spike test is for hits.)
HIT_TIMES=(17.6 22.4 32.2 54.8 91.2 98.0 110.8 118.4 141.8 170.0 178.4 179.2 198.4)   # seconds; avcheck takes frames
STEPS=(tests plan treatment purity bench render avcheck web parts)

usage() { awk 'NR == 1 { next } /^#/ { sub(/^# ?/, ""); print; next } { exit }' "${BASH_SOURCE[0]}"; }
die() { echo "fight_deliver: $*" >&2; exit 2; }
index_of() { local i; for i in "${!STEPS[@]}"; do [[ ${STEPS[$i]} == "$1" ]] && { echo "$i"; return 0; }; done; return 1; }

FROM=${STEPS[0]} TO=${STEPS[-1]} DRY=0 WORKERS=3
SKIP=()
while (($#)); do
  case $1 in
    --from | --to | --only | --skip | --workers) [[ $# -ge 2 && $2 != -* ]] || die "$1 needs a value" ;;&
    --from) FROM=$2; shift 2 ;;
    --to) TO=$2; shift 2 ;;
    --only) FROM=$2; TO=$2; shift 2 ;;
    --skip) IFS=, read -ra s <<<"$2"; SKIP+=("${s[@]}"); shift 2 ;;
    --workers) WORKERS=$2; shift 2 ;;
    -n | --dry-run) DRY=1; shift ;;
    --list) printf '%s\n' "${STEPS[@]}"; exit 0 ;;
    -h | --help) usage; exit 0 ;;
    *) die "unknown argument '$1' (see --help)" ;;
  esac
done
for s in "$FROM" "$TO" ${SKIP[@]+"${SKIP[@]}"}; do index_of "$s" >/dev/null || die "no step '$s' (steps: ${STEPS[*]})"; done
I_FROM=$(index_of "$FROM") I_TO=$(index_of "$TO")
((I_FROM <= I_TO)) || die "--from $FROM comes after --to $TO"
[[ $WORKERS =~ ^[1-9][0-9]*$ ]] || die "bad --workers '$WORKERS'"

for tool in node ffmpeg ffprobe uv; do command -v "$tool" >/dev/null || die "$tool is not on PATH"; done
for f in "$MOTION" "$MIX" "$TREATMENT"; do [[ -s $f ]] || die "missing input $f"; done
read -r FPS NFRAMES < <(node -e 'const m = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")); console.log(m.fps, m.n_frames)' "$MOTION") ||
  die "cannot read $MOTION"

# ---------------------------------------------------------------------------------------------------------------
# helpers (steps run in their own subshell with set -e, so a failing command ends the step)

# Print a command and where it runs, then run it (not with --dry-run).
run() {
  local where=${PWD#"$REPO"} a
  where=${where#/}
  {
    printf '+ [%s]' "${where:-.}"
    for a in "$@"; do if [[ $a =~ ^[A-Za-z0-9_./:,=@%+-]+$ ]]; then printf ' %s' "$a"; else printf ' %q' "$a"; fi; done
    printf '\n'
  } >&2
  if ((DRY)); then return 0; fi
  "$@"
}
# Print what a command does, where a full trace would not help (an inline script, a loop).
say() {
  local where=${PWD#"$REPO"}
  where=${where#/}
  printf '+ [%s] %s\n' "${where:-.}" "$*" >&2
}
note() { if ((!DRY)); then printf '%s\n' "$*" >>"$NOTES/$STEP"; fi; }
rel() { printf '%s' "${1#"$REPO"/}"; }
need() {   # FILE WHAT
  [[ -s $1 ]] && return 0
  if ((DRY)); then echo "  (dry run: $(rel "$1") does not exist yet: $2)" >&2; return 0; fi
  echo "missing $(rel "$1"): $2" >&2
  return 1
}
shots() { node -e 'for (const e of JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).timeline) console.log(e.id)' "$TREATMENT"; }
hit_frames() {   # the landing frame of each hit time: floor(t * fps + 0.5)
  node -e 'const [fps, ...ts] = process.argv.slice(1).map(Number); console.log(ts.map((t) => Math.floor(t * fps + 0.5)).join(","))' "$FPS" "${HIT_TIMES[@]}"
}

# A delivery file: under the cap, the right frame size and length, with audio. Prints one line about it.
check_delivery() {   # FILE WxH FRAMES
  [[ -s $1 ]] || { echo "missing $(rel "$1")" >&2; return 1; }
  ffprobe -v error -print_format json -show_format -show_streams "$1" | node -e '
    const [file, size, frames, fps, cap] = process.argv.slice(1);
    const p = JSON.parse(require("fs").readFileSync(0, "utf8"));
    const v = p.streams.find((s) => s.codec_type === "video") || {};
    const bytes = Number(p.format.size), dur = Number(p.format.duration), want = Number(frames) / Number(fps);
    const bad = [];
    if (!(bytes < Number(cap) * 1048576)) bad.push(`${(bytes / 1048576).toFixed(2)} MiB is not under ${cap} MiB`);
    if (`${v.width}x${v.height}` !== size) bad.push(`frame ${v.width}x${v.height}, expected ${size}`);
    if (!(Math.abs(dur - want) < 0.1)) bad.push(`${dur.toFixed(2)} s long, expected ${want.toFixed(2)} s`);
    if (!p.streams.some((s) => s.codec_type === "audio")) bad.push("no audio");
    const name = file.split("/").pop();
    console.log(`${name}: ${(bytes / 1048576).toFixed(1)} MiB, ${v.width}x${v.height}, ${dur.toFixed(2)} s`);
    if (bad.length) { console.log(`FAIL ${name}: ${bad.join("; ")}`); process.exit(1); }' "$1" "$2" "$3" "$FPS" "$CAP_MIB"
}

# check_delivery, keeping its lines for the summary; fails the step if the file is wrong.
deliverable() {   # FILE WxH FRAMES
  local out rc=0
  out=$(check_delivery "$@" 2>&1) || rc=$?
  echo "$out"
  while IFS= read -r line; do note "$line"; done <<<"$out"
  return $rc
}

# ---------------------------------------------------------------------------------------------------------------
# steps

step_tests() {
  cd "$VIDEO"
  run node --test test/*.test.mjs
}

step_plan() {
  cd "$REPO"
  run uv run python video/tools/fight_plan.py
}

step_treatment() {
  cd "$REPO"
  local before
  before=$(sha256sum "$TREATMENT")
  run uv run python video/tools/fight_treatment.py
  if ((DRY)); then return 0; fi
  if [[ $(sha256sum "$TREATMENT") == "$before" ]]; then note "regenerated, unchanged"
  else note "regenerated and CHANGED: see git diff $(rel "$TREATMENT")"; fi
}

step_purity() {
  cd "$VIDEO"
  # A shot whose module is missing would silently render (and pass) as the debug scene.
  say "node --input-type=module -e <every shot's scene module is registered and loads>"
  if ((!DRY)); then
    node --input-type=module -e '
      import fs from "fs";
      import { loadScenes } from "./scenes/index.mjs";
      const reg = await loadScenes();
      const tl = JSON.parse(fs.readFileSync(process.argv[1], "utf8")).timeline;
      const bad = [...new Set(tl.map((e) => e.scene))].filter((s) => !reg[s] || typeof reg[s].draw !== "function");
      for (const s of bad) console.error(`scene module ${s} is missing: shots ${tl.filter((e) => e.scene === s).map((e) => e.id).join(" ")} would draw the debug scene`);
      if (!bad.length) console.log(`all ${new Set(tl.map((e) => e.scene)).size} scene modules of the ${tl.length} shots load`);
      process.exit(bad.length ? 1 : 0);' "$TREATMENT"
  fi
  local ids id out bad=()
  mapfile -t ids < <(shots)
  ((${#ids[@]})) || { echo "no shots in $(rel "$TREATMENT")" >&2; return 1; }
  say "node render.mjs purity --slug $SLUG --entry ID   for each of the ${#ids[@]} shots ${ids[0]}..${ids[-1]}"
  if ((DRY)); then return 0; fi
  for id in "${ids[@]}"; do
    if out=$(node render.mjs purity --slug "$SLUG" --entry "$id" 2>&1); then
      echo "$id $out"
    else
      printf '%s FAILED\n%s\n' "$id" "$out"
      bad+=("$id")
    fi
  done
  if ((${#bad[@]})); then
    note "not pure: ${bad[*]}"
    echo "purity failed for ${#bad[@]} of ${#ids[@]} shots: ${bad[*]}" >&2
    return 1
  fi
  note "all ${#ids[@]} shots render identically forward/1 worker and reverse/2 workers"
}

step_bench() {
  cd "$VIDEO"
  run node render.mjs bench --slug "$SLUG" >/dev/null   # the same report is written to work/bench.json
  if ((DRY)); then return 0; fi
  local summary
  summary=$(node -e '
    const fs = require("fs");
    const [file, trFile, fps, workers, budget] = process.argv.slice(1);
    const m = JSON.parse(fs.readFileSync(file, "utf8"));
    const tl = JSON.parse(fs.readFileSync(trFile, "utf8")).timeline;
    const rows = Object.entries(m.entries).sort((a, b) => b[1].p95 - a[1].p95);
    const over = rows.filter(([, r]) => r.p95 > Number(budget));
    let ms = 0;
    for (const e of tl) if (m.entries[e.id]) ms += m.entries[e.id].p50 * Math.round((Number(e.t1) - Number(e.t0)) * Number(fps));
    console.log(`slowest p95 at 1080p: ${rows.slice(0, 5).map(([id, r]) => `${id} ${Math.round(r.p95)} ms`).join(", ")}`);
    console.log(over.length ? `WARNING ${over.length} shot(s) over the ${budget} ms p95 budget: ${over.map(([id]) => id).join(" ")}` : `every shot within the ${budget} ms p95 budget`);
    console.log(`full render: about ${Math.max(1, Math.round(ms / 1000 / Number(workers) / 60))} min of drawing at ${workers} workers, plus encoding`);' \
    "$OUT/work/bench.json" "$TREATMENT" "$FPS" "$WORKERS" "$BUDGET_MS")
  echo "$summary"
  while IFS= read -r line; do note "$line"; done <<<"$summary"
}

step_render() {
  cd "$VIDEO"
  run node render.mjs full --slug "$SLUG" --workers "$WORKERS"
  if ((DRY)); then return 0; fi
  local size
  size=$(du -m "$FULL" | cut -f1)
  note "$(rel "$FULL"): $size MiB"
}

step_avcheck() {
  cd "$REPO"
  need "$FULL" "run the render step first"
  local events
  events=$(hit_frames)
  run uv run python -m audiotool.avcheck "$(rel "$FULL")" --motion "$(rel "$MOTION")" --mix "$(rel "$MIX")" \
    --events "$events" --json "$(rel "$WORK")/avcheck.json" --plot "$(rel "$WORK")/avcheck.png" >/dev/null
  if ((DRY)); then return 0; fi
  # avcheck only reports (it always exits 0): judge its report here
  local verdict rc=0
  verdict=$(node -e '
    const fs = require("fs");
    const [file, fps, nFrames, nHits] = process.argv.slice(1);
    const r = JSON.parse(fs.readFileSync(file, "utf8"));
    const v = r.probe.video, bad = [];
    if (`${v.width}x${v.height}` !== "1920x1080") bad.push(`frame ${v.width}x${v.height}, expected 1920x1080`);
    if (v.r_frame_rate !== `${fps}/1`) bad.push(`frame rate ${v.r_frame_rate}, expected ${fps}/1`);
    if (Number(v.nb_read_frames) !== Number(nFrames)) bad.push(`${v.nb_read_frames} frames, expected ${nFrames}`);
    if (!r.probe.audio.codec_name) bad.push("no audio stream");
    const ev = r.events || [], missed = ev.filter((e) => !e.ok);
    if (ev.length !== Number(nHits)) bad.push(`${ev.length} of ${nHits} hits were checked`);
    for (const e of missed) bad.push(`no picture spike within 1 frame of the hit at f${e.frame} (${(e.frame / fps).toFixed(2)} s): ${e.spike}x, needs 3x`);
    if (!r.av.ok) bad.push(`audio is off mix.wav by [${r.av.lags_48k}] samples at 48 kHz (allowed 48)`);
    if (r.stop && !r.stop.ok) bad.push(`the hard stop at f${r.stop.stop_frame} is not clean`);
    console.log(`hits: ${ev.length - missed.length}/${ev.length} show a picture spike; a/v lag [${r.av.lags_48k}] samples at 48 kHz`);
    const off = (r.sync || []).filter((s) => s.best_lag !== 0 && s.best_lag !== -1);
    if (off.length) console.log(`note: picture change leads/lags the hit column in ${off.map((s) => `${s.section} (${s.best_lag} f)`).join(", ")}`);
    for (const b of bad) console.log(`FAIL ${b}`);
    process.exit(bad.length ? 1 : 0);' "$WORK/avcheck.json" "$FPS" "$NFRAMES" "${#HIT_TIMES[@]}" 2>&1) || rc=$?
  echo "$verdict"
  while IFS= read -r line; do note "$line"; done <<<"$verdict"
  return $rc
}

step_web() {
  cd "$VIDEO"
  need "$FULL" "run the render step first"
  run node render.mjs web --slug "$SLUG" --src "$FULL" --cap "$CAP_MIB" --size 1280x720 --tune animation --name "$(basename "$WEB720")"
  if ((DRY)); then return 0; fi
  deliverable "$WEB720" 1280x720 "$NFRAMES"
}

step_parts() {
  cd "$VIDEO"
  need "$FULL" "run the render step first"
  local cut1=$OUT/$SLUG-part1-cut.mp4 cut2=$OUT/$SLUG-part2-cut.mp4
  # cut re-encodes --src frame-exactly and re-cuts the audio from mix.wav by sample (both get a short fade-in)
  run node render.mjs cut --slug "$SLUG" --src "$FULL" --start 0 --end "$SPLIT_FRAME" --name "$(basename "$cut1")"
  run node render.mjs cut --slug "$SLUG" --src "$FULL" --start "$SPLIT_FRAME" --end "$NFRAMES" --name "$(basename "$cut2")"
  run node render.mjs web --slug "$SLUG" --src "$cut1" --cap "$CAP_MIB" --tune animation --name "$(basename "$PART1")"
  run node render.mjs web --slug "$SLUG" --src "$cut2" --cap "$CAP_MIB" --tune animation --name "$(basename "$PART2")"
  if ((DRY)); then return 0; fi
  deliverable "$PART1" 1920x1080 "$SPLIT_FRAME"
  deliverable "$PART2" 1920x1080 "$((NFRAMES - SPLIT_FRAME))"
}

# ---------------------------------------------------------------------------------------------------------------
# run

NOTES=$(mktemp -d)
trap 'rm -rf "$NOTES"' EXIT
trap 'echo "interrupted" >&2' INT   # the running step fails, and the summary still prints
((DRY)) || mkdir -p "$LOGS"
declare -A STATUS=() TOOK=()
FAILED=

took() { local s=$1; if ((s >= 3600)); then printf '%dh%02dm' $((s / 3600)) $((s % 3600 / 60)); elif ((s >= 60)); then printf '%dm%02ds' $((s / 60)) $((s % 60)); else printf '%ds' "$s"; fi; }

for i in "${!STEPS[@]}"; do
  STEP=${STEPS[$i]}
  skip=0
  for s in ${SKIP[@]+"${SKIP[@]}"}; do [[ $s == "$STEP" ]] && skip=1; done
  if ((i < I_FROM || i > I_TO || skip)); then STATUS[$STEP]=skipped; continue; fi
  echo "== $STEP"
  t0=$SECONDS
  if ((DRY)); then
    (set -e; "step_$STEP")
    rc=$?
  else
    (set -e; "step_$STEP") 2>&1 | tee "$LOGS/$STEP.log"
    rc=${PIPESTATUS[0]}
  fi
  TOOK[$STEP]=$(took $((SECONDS - t0)))
  if ((rc == 0)); then
    STATUS[$STEP]=$( ((DRY)) && echo dry-run || echo ok)
  else
    STATUS[$STEP]=FAILED
    FAILED=$STEP
    break
  fi
done

echo
echo "== $SLUG delivery summary$( ((DRY)) && echo ' (dry run: nothing was run)')"
for STEP in "${STEPS[@]}"; do
  first=1
  if [[ -s $NOTES/$STEP ]]; then mapfile -t lines <"$NOTES/$STEP"; else lines=(''); fi
  for line in "${lines[@]}"; do
    if ((first)); then printf '  %-10s %-8s %7s  %s\n' "$STEP" "${STATUS[$STEP]:-not run}" "${TOOK[$STEP]:-}" "$line"
    else printf '  %-10s %-8s %7s  %s\n' '' '' '' "$line"; fi
    first=0
  done
done
if [[ $FAILED ]]; then
  echo "stopped at '$FAILED' (log: $(rel "$LOGS/$FAILED.log")); resume with: $(rel "$HERE")/fight_deliver.sh --from $FAILED"
  exit 1
fi
