#!/usr/bin/env node
// Join sheets: the frames either side of each cut, to check that one shot hands over to the next.
//
//   node tools/joins.mjs --slug fight-vs                  every cut where the scene module changes
//   node tools/joins.mjs --slug fight-vs --all            every shot change
//   node tools/joins.mjs --slug fight-vs --range 600:900  only cuts landing on frames 600..899
//   node tools/joins.mjs --slug fight-vs --workers 2      renderer processes (default 2)
//
// A join is the outgoing shot's last frame beside the incoming shot's first frame (the cut frame, which is what
// --range tests). Both are rendered at half size through the engine as render.mjs renders them (createRenderer,
// post and dither on), four joins to a sheet, labelled with shot ids, scene modules, frame numbers and times:
//
//   out/<slug>/joins/joins-modules[-f<a>-<b>]-01.png ...   (joins-all-... with --all)
//   out/<slug>/joins/joins-modules[-f<a>-<b>].json         the joins, their sheets and any problems
//
// Also as in render.mjs: --motion PATH --treatment PATH, and --out DIR (default out/<slug>/joins).
//
// Each renderer is a child process (not a worker thread: a NaN that reaches the canvas aborts the whole process).
// A scene module that is missing, fails to import, throws, hangs or crashes its renderer costs only the frames it
// draws: they become red cells with the reason, and are listed at the end. The sheets are deterministic: the same
// inputs give the same PNG bytes, whatever --workers is.
// Exit status: 0 every frame rendered; 1 sheets written but some frames could not be rendered; 2 the run failed.

import { fork, spawnSync } from 'child_process';
import fs from 'fs';
import { register } from 'module';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { createCanvas, ImageData } from '../engine/canvas.mjs';
import { parseRange, stamp } from '../engine/clock.mjs';
import { Features } from '../engine/features.mjs';
import { createRenderer } from '../engine/frame.mjs';
import { Treatment } from '../engine/treatment.mjs';
import { SCENE_NAMES } from '../scenes/index.mjs';

const SELF = fileURLToPath(import.meta.url);
const VIDEO = path.resolve(path.dirname(SELF), '..');
const REPO = path.resolve(VIDEO, '..');
const SCENES = path.join(VIDEO, 'scenes');
const CHILD_FLAG = '--joins-child';
const PER_SHEET = 4;
const JOB_TIMEOUT_S = 180;    // one half-size frame normally takes well under a second
const INIT_TIMEOUT_S = 300;   // importing every scene module
const IMPORTING = 'joins-child: importing ';
const log = (...a) => console.error('[joins]', ...a);

// ---------------------------------------------------------------------------------------------------------------
// Shared helpers

/** One line describing an error, with the first place in scenes/ it came from. */
function describeError(e) {
  const msg = String((e && e.message) || e).split('\n')[0].replaceAll(`file://${VIDEO}/`, '').replaceAll(`${VIDEO}/`, '');
  const name = e && e.name && e.name !== 'Error' && !msg.startsWith(e.name) ? `${e.name}: ` : '';
  const at = String((e && e.stack) || '').match(/video\/(scenes\/[\w./-]+\.mjs):(\d+)/);
  return `${name}${msg}${at ? ` (${at[1]}:${at[2]})` : ''}`;
}

/** Why a renderer process died, from its exit and the tail of its stderr. Only stable details (no thread ids). */
function crashMessage(code, signal, stderr, timedOut, limitS) {
  if (timedOut) return `timed out after ${limitS} s, renderer killed`;
  let s = `renderer process crashed (${signal ? `signal ${signal}` : `exit code ${code}`})`;
  const panic = stderr.match(/panicked at ([^\n]*?):?\n([^\n]+)/);
  const fatal = stderr.match(/(FATAL ERROR: [^\n]+|fatal runtime error: [^\n]+)/);
  if (panic) s += `: panicked at ${panic[1]}: ${panic[2]}${/sk\.rs/.test(panic[1]) ? ' (a NaN coordinate reaching the canvas?)' : ''}`;
  else if (fatal) s += `: ${fatal[1]}`;
  return s;
}

// ---------------------------------------------------------------------------------------------------------------
// Child: one renderer process. Scene modules that fail to import are swapped for stubs whose draw() throws the
// import error, so loadScenes() (which imports every registered module) still succeeds for everything else.

const STUB_HOOKS = `
let stubs = new Map();
export async function initialize(data) { stubs = new Map(Object.entries(data.stubs)); }
export async function resolve(specifier, context, nextResolve) {
  const r = await nextResolve(specifier, context);
  if (!stubs.has(r.url)) return r;
  const src = 'export const meta = { type: "broken", budgetMs: 0 }; export const defaults = {}; ' +
    'export function draw() { throw new Error(' + JSON.stringify(stubs.get(r.url)) + '); }';
  return { url: 'data:text/javascript,' + encodeURIComponent(src), format: 'module', shortCircuit: true };
}`;

/** Where a SyntaxError is: an ESM SyntaxError carries no location, so `node --check` the module and its relative
 *  imports until one fails. Returns "scenes/x.mjs:123" or null. */
function syntaxLocation(file, seen = new Set()) {
  if (seen.has(file) || !fs.existsSync(file)) return null;
  seen.add(file);
  const r = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  const at = r.status !== 0 && /^(\/[^\n]*?):(\d+)$/m.exec(r.stderr || '');
  if (at) return `${path.relative(VIDEO, at[1])}:${at[2]}`;
  const src = fs.readFileSync(file, 'utf8');
  for (const [, , spec] of src.matchAll(/\b(import|export)\s*(?:[^'"]*?\sfrom\s*)?['"](\.{1,2}\/[^'"]+)['"]/g)) {
    const found = syntaxLocation(path.resolve(path.dirname(file), spec), seen);
    if (found) return found;
  }
  return null;
}

/** Import every registered scene module the way loadScenes() will; returns {name: {url, msg}} for the broken ones. */
async function probeScenes(force) {
  const broken = {};
  for (const name of SCENE_NAMES) {
    const file = path.join(SCENES, `${name}.mjs`);
    const url = pathToFileURL(file).href;
    if (force[name]) { broken[name] = { url, msg: force[name] }; continue; }
    if (!fs.existsSync(file)) continue;   // loadScenes() skips it; its entries fall back to the debug scene
    fs.writeSync(2, `${IMPORTING}${name}\n`);   // synchronous, so the parent knows whom to blame if this aborts
    try {
      await import(url);
    } catch (e) {
      const where = e && e.name === 'SyntaxError' && !/video\/scenes\//.test(String(e.stack)) ? syntaxLocation(file) : null;
      broken[name] = { url, msg: `${name}.mjs failed to import: ${describeError(e)}${where ? ` (${where})` : ''}` };
    }
  }
  return broken;
}

async function child() {
  let opts = null;
  let r = null;
  let queue = Promise.resolve();
  process.on('disconnect', () => process.exit(0));
  process.on('message', (m) => {
    // one message at a time; anything unexpected ends this process, and the parent starts a fresh one
    queue = queue.then(() => handle(m)).catch((e) => { fs.writeSync(2, `${e && e.stack ? e.stack : e}\n`); process.exit(1); });
  });

  async function handle(m) {
    if (m.type === 'init') {
      try {
        const feats = Features.load(m.opts.motion);
        const broken = await probeScenes(m.forceBroken || {});
        if (Object.keys(broken).length) {
          register(`data:text/javascript,${encodeURIComponent(STUB_HOOKS)}`,
            { data: { stubs: Object.fromEntries(Object.values(broken).map((b) => [b.url, b.msg])) } });
        }
        opts = { ...m.opts, motion: feats };
        r = await createRenderer(opts);
        process.send({ type: 'ready' });
      } catch (e) {
        process.send({ type: 'fatal', error: describeError(e) }, () => process.exit(1));
      }
    } else if (m.type === 'job') {
      let res;
      try {
        res = { type: 'done', frame: m.frame, rgba: Buffer.from(r.renderFrame(m.frame)) };
      } catch (e) {
        res = { type: 'done', frame: m.frame, error: describeError(e) };
      }
      process.send(res);
      // a scene that threw part-way may have left saves, clips or transforms behind: start the next frame clean
      if (res.error) r = await createRenderer(opts);
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Parent: a pool of renderer processes. Every job gets exactly one result: {rgba} or {error}.

function renderJobs(jobs, { workers, init, onResult }) {
  return new Promise((resolve, reject) => {
    const queue = [...jobs];
    let left = jobs.length;
    let failed = false;
    const procs = new Set();
    const forceBroken = {};
    if (!left) { resolve(); return; }

    const retire = (p) => { p.retired = true; clearTimeout(p.timer); p.child.kill(); };
    const fail = (err) => {
      if (failed) return;
      failed = true;
      for (const p of procs) retire(p);
      reject(err);
    };
    const settle = (job, res) => {
      try { onResult(job, res); } catch (e) { fail(e); return; }
      if (--left === 0) { for (const p of procs) retire(p); resolve(); }
    };
    const arm = (p, s) => { clearTimeout(p.timer); p.timer = setTimeout(() => { p.timedOut = s; p.child.kill('SIGKILL'); }, s * 1000); };
    const dispatch = (p) => {
      if (failed || p.retired) return;
      const job = queue.shift();
      if (!job) { retire(p); return; }
      p.job = job;
      arm(p, JOB_TIMEOUT_S);
      p.child.send({ type: 'job', frame: job.frame });
    };
    const spawn = () => {
      const child = fork(SELF, [CHILD_FLAG], { cwd: VIDEO, serialization: 'advanced', stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
      const p = { child, job: null, ready: false, retired: false, timer: null, timedOut: 0, err: '', skipped: new Set(Object.keys(forceBroken)) };
      procs.add(p);
      child.stdout.resume();
      child.stderr.setEncoding('utf8');
      child.stderr.on('data', (d) => { p.err = (p.err + d).slice(-16384); });
      child.on('error', (e) => {
        // could not start at all: give up; otherwise (a send to a process that just died) 'close' sorts it out
        if (!child.pid) fail(new Error(`cannot start a renderer process: ${e.message}`));
        else child.kill('SIGKILL');
      });
      child.on('message', (m) => {
        if (m.type === 'ready') { clearTimeout(p.timer); p.ready = true; dispatch(p); }
        else if (m.type === 'fatal') fail(new Error(`the renderer could not start: ${m.error}`));
        else if (m.type === 'done') { clearTimeout(p.timer); const job = p.job; p.job = null; settle(job, m); dispatch(p); }
      });
      child.on('close', (code, signal) => {   // 'close', not 'exit': stderr has been read to the end
        procs.delete(p);
        clearTimeout(p.timer);
        if (failed || p.retired) return;
        const why = crashMessage(code, signal, p.err, p.timedOut > 0, p.timedOut);
        if (!p.ready) {
          // It died importing scene modules: blame the one it was importing and start again with that one stubbed.
          // (Several processes can die on the same module; each is replaced.)
          const marks = [...p.err.matchAll(new RegExp(`^${IMPORTING}(\\w+)$`, 'gm'))];
          const name = marks.length ? marks[marks.length - 1][1] : null;
          if (!name || p.skipped.has(name)) {
            fail(new Error(`a renderer process died while starting: ${why}\n${p.err.trim().split('\n').slice(-12).join('\n')}`));
            return;
          }
          if (!forceBroken[name]) {
            forceBroken[name] = `${name}.mjs failed to import: ${why}`;
            log(`${name}.mjs took its renderer down while importing (${why}); carrying on without it`);
          }
          if (queue.length) spawn();
          return;
        }
        if (p.job) {
          const job = p.job;
          p.job = null;
          const tail = p.err.trim().split('\n').filter((l) => l && !l.startsWith(IMPORTING)).slice(-8).join('\n');
          log(`f${job.frame}: ${why}${tail ? `\n${tail}` : ''}`);
          settle(job, { error: why });
        }
        if (queue.length && !failed) spawn();
      });
      arm(p, INIT_TIMEOUT_S);
      child.send({ type: 'init', opts: init, forceBroken: { ...forceBroken } });
    };
    for (let k = 0; k < Math.min(workers, queue.length); k++) spawn();
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Sheets

const FONT = '"DejaVu Sans Mono", monospace';
const COL = { bg: '#161616', text: '#e8e8e8', dim: '#9a9a9a', ok: '#5ad17a', bad: '#ff5c5c', badBg: '#3b1212', badText: '#ffd6d6' };

function text(ctx, s, x, y, size, color, { bold = false, align = 'left' } = {}) {
  ctx.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(s, x, y);
  ctx.textAlign = 'left';
}

function wrapLines(ctx, s, width) {
  const out = [];
  let line = '';
  for (const word of s.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) { out.push(line); line = word; } else line = next;
  }
  if (line) out.push(line);
  return out;
}

function layout(cw, ch) {
  const M = 24, G = 28, TITLE = 72, HEAD = 92, TAIL = 34;
  return { M, G, TITLE, HEAD, TAIL, rowH: HEAD + ch + TAIL, width: 2 * M + 2 * cw + G };
}

function cellXY(L, cw, row, side) {
  return [L.M + (side === 'in' ? cw + L.G : 0), L.TITLE + row * L.rowH + L.HEAD];
}

function drawProblemCell(ctx, x, y, cw, ch, problem) {
  ctx.fillStyle = COL.badBg;
  ctx.fillRect(x, y, cw, ch);
  ctx.strokeStyle = COL.bad;
  ctx.lineWidth = 4;
  ctx.strokeRect(x + 2, y + 2, cw - 4, ch - 4);
  text(ctx, 'NOT RENDERED', x + 28, y + 64, 34, COL.bad, { bold: true });
  ctx.font = `24px ${FONT}`;
  const lines = wrapLines(ctx, problem, cw - 56).slice(0, 12);
  lines.forEach((l, k) => text(ctx, l, x + 28, y + 118 + k * 34, 24, COL.badText));
}

/** Title, row headers, labels and the cut markers: everything but the frames. */
function drawFrame(ctx, sheet, L, cw, ch, fps, title) {
  text(ctx, title, L.M, 46, 30, COL.text, { bold: true });
  sheet.joins.forEach((j, row) => {
    const y = L.TITLE + row * L.rowH;
    const ok = !j.cells.some((c) => c.problem);
    const scenes = j.out.scene === j.in.scene ? j.out.scene : `${j.out.scene} → ${j.in.scene}`;
    text(ctx, `#${j.n}  ${j.out.shot} → ${j.in.shot}   ${scenes}   cut at f${j.in.frame} (${stamp(j.in.frame / fps)})`, L.M, y + 36, 28, COL.text, { bold: true });
    text(ctx, ok ? 'ok' : 'NOT ALL RENDERED', L.width - L.M, y + 36, 28, ok ? COL.ok : COL.bad, { bold: true, align: 'right' });
    text(ctx, `${j.out.shot} · last frame f${j.out.frame} · ${stamp(j.out.frame / fps)}`, L.M, y + 76, 24, COL.dim);
    text(ctx, `${j.in.shot} · first frame f${j.in.frame} · ${stamp(j.in.frame / fps)}`, L.M + cw + L.G, y + 76, 24, COL.dim);
    ctx.fillStyle = ok ? COL.ok : COL.bad;
    ctx.fillRect(L.M + cw + L.G / 2 - 3, y + L.HEAD, 6, ch);
  });
}

function guardIgnored(dir) {
  // Renders are only ever written where git ignores them (as render.mjs does for video).
  fs.mkdirSync(dir, { recursive: true });
  const inside = spawnSync('git', ['rev-parse', '--is-inside-work-tree'], { cwd: dir });
  if (inside.status !== 0) return;
  const r = spawnSync('git', ['check-ignore', '-q', dir], { cwd: dir });
  if (r.status !== 0) throw new Error(`refusing to write renders to ${dir}: it is not gitignored`);
}

function writeAtomic(file, data) {
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, file);
}

// ---------------------------------------------------------------------------------------------------------------
// Parent main

class UsageError extends Error {}

function parseArgs(argv) {
  const VALUE = new Set(['slug', 'range', 'workers', 'out', 'motion', 'treatment']);
  const FLAG = new Set(['all', 'help']);
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const k = a.startsWith('--') ? a.slice(2) : a === '-h' ? 'help' : null;
    if (k !== null && FLAG.has(k)) out[k] = true;
    else if (k !== null && VALUE.has(k)) {
      if (argv[i + 1] === undefined || argv[i + 1].startsWith('--')) throw new UsageError(`--${k} needs a value`);
      out[k] = argv[++i];
    } else throw new UsageError(`unknown argument "${a}"`);
  }
  return out;
}

/** The header comment (everything up to the first line that is not a comment). */
function usage() {
  const lines = fs.readFileSync(SELF, 'utf8').split('\n').slice(1);
  return lines.slice(0, lines.findIndex((l) => !l.startsWith('//'))).map((l) => l.replace(/^\/\/ ?/, '')).join('\n');
}

async function main() {
  const t0 = performance.now();
  const args = parseArgs(process.argv.slice(2));
  if (args.help) { console.log(usage()); return 0; }
  const slug = args.slug || 'fight-vs';
  const songDir = path.join(REPO, 'out', slug);
  const motionPath = path.resolve(args.motion || path.join(songDir, 'stages', 'motion.json'));
  const treatmentPath = path.resolve(args.treatment || path.join(VIDEO, 'treatments', `${slug}.json`));
  const outDir = path.resolve(args.out || path.join(songDir, 'joins'));
  const workers = Number(args.workers ?? 2);
  if (!Number.isInteger(workers) || workers < 1) throw new UsageError(`bad --workers ${args.workers}`);

  const feats = Features.load(motionPath);
  const fps = feats.fps;
  const spec = JSON.parse(fs.readFileSync(treatmentPath, 'utf8'));
  const tl = new Treatment(spec, feats, null).timeline;   // times only: no scene module is needed for this
  const canvas = Array.isArray(spec.global?.canvas) && spec.global.canvas.length === 2 ? spec.global.canvas : [1920, 1080];
  const [cw, ch] = canvas.map((v) => 2 * Math.max(1, Math.round((v * 0.5) / 2)));   // half size, as render.mjs
  let ra, rb;
  try { [ra, rb] = parseRange(typeof args.range === 'string' ? args.range : null, feats.n); } catch (e) { throw new UsageError(e.message); }

  const joins = [];
  for (let i = 1; i < tl.length; i++) {
    const A = tl[i - 1], B = tl[i];
    if (!args.all && A.scene === B.scene) continue;
    const fIn = Math.round(B.t0 * fps);
    const fOut = Math.min(feats.n - 1, Math.max(Math.round(A.t0 * fps), Math.round(A.t1 * fps) - 1));
    if (fIn < ra || fIn >= rb) continue;
    joins.push({ n: joins.length + 1, out: { shot: A.id, scene: A.scene, frame: fOut }, in: { shot: B.id, scene: B.scene, frame: fIn } });
  }
  const mode = args.all ? 'all' : 'modules';
  const what = args.all ? 'every shot change' : 'scene module changes';
  const rangeTag = args.range ? `-f${ra}-${rb}` : '';
  const prefix = `joins-${mode}${rangeTag}`;
  if (!joins.length) {
    console.log(`${slug}: no joins (${what}) with a cut in frames ${ra}..${rb - 1}`);
    return 0;
  }

  // A scene that loadScenes() won't load (no file, or not registered) would be drawn as the debug scene: say so.
  const missing = {};
  for (const name of new Set(joins.flatMap((j) => [j.out.scene, j.in.scene]))) {
    if (!SCENE_NAMES.includes(name)) missing[name] = `scene module ${name} is not registered in scenes/index.mjs (render.mjs draws the debug scene here)`;
    else if (!fs.existsSync(path.join(SCENES, `${name}.mjs`))) missing[name] = `scene module ${name}.mjs not found: video/scenes/${name}.mjs does not exist yet (render.mjs draws the debug scene here)`;
  }

  // sheets, cells and the frames to render (each frame once, in sheet order)
  const L = layout(cw, ch);
  const sheets = [];
  for (let k = 0; k * PER_SHEET < joins.length; k++) {
    sheets.push({ k, joins: joins.slice(k * PER_SHEET, (k + 1) * PER_SHEET), canvas: null, waiting: 0, file: path.join(outDir, `${prefix}-${String(k + 1).padStart(2, '0')}.png`) });
  }
  const jobs = new Map();
  for (const sheet of sheets) {
    sheet.joins.forEach((j, row) => {
      j.sheet = sheet.k;
      j.cells = ['out', 'in'].map((side) => ({ sheet, row, side, ...j[side], problem: missing[j[side].scene] || null }));
      for (const c of j.cells) {
        if (c.problem) continue;
        if (!jobs.has(c.frame)) jobs.set(c.frame, { frame: c.frame, cells: [] });
        jobs.get(c.frame).cells.push(c);
        sheet.waiting++;
      }
    });
  }

  guardIgnored(outDir);
  const title = (sheet) => `${slug}: joins, ${what}${rangeTag ? ` (cuts in f${ra}..${rb - 1})` : ''} · sheet ${sheet.k + 1}/${sheets.length} · ${cw}x${ch}`;
  const ctxOf = (sheet) => {
    if (!sheet.canvas) {
      sheet.canvas = createCanvas(L.width, L.TITLE + sheet.joins.length * L.rowH);
      const ctx = sheet.canvas.getContext('2d');
      ctx.fillStyle = COL.bg;
      ctx.fillRect(0, 0, sheet.canvas.width, sheet.canvas.height);
    }
    return sheet.canvas.getContext('2d');
  };
  const finish = (sheet) => {
    const ctx = ctxOf(sheet);
    for (const j of sheet.joins) for (const c of j.cells) if (c.problem) drawProblemCell(ctx, ...cellXY(L, cw, c.row, c.side), cw, ch, c.problem);
    drawFrame(ctx, sheet, L, cw, ch, fps, title(sheet));
    writeAtomic(sheet.file, sheet.canvas.toBuffer('image/png'));
    sheet.canvas = null;
    log(`sheet ${sheet.k + 1}/${sheets.length} -> ${sheet.file}`);
  };

  const nMissing = joins.reduce((s, j) => s + j.cells.filter((c) => c.problem).length, 0);
  log(`${slug}: ${joins.length} joins (${what}), ${jobs.size} frames to render at ${cw}x${ch} with ` +
    `${Math.min(workers, jobs.size)} renderer process(es)${nMissing ? `, ${nMissing} cell(s) whose scene module is missing` : ''}`);
  for (const sheet of sheets) if (!sheet.waiting) finish(sheet);
  await renderJobs([...jobs.values()], {
    workers,
    init: { width: cw, height: ch, motion: motionPath, treatment: spec, sceneOverride: null, dither: true, post: true },
    onResult: (job, res) => {
      for (const c of job.cells) {
        const ctx = ctxOf(c.sheet);
        const [x, y] = cellXY(L, cw, c.row, c.side);
        if (res.error) c.problem = res.error;
        else ctx.putImageData(new ImageData(new Uint8ClampedArray(res.rgba.buffer, res.rgba.byteOffset, res.rgba.length).slice(), cw, ch), x, y);
        if (--c.sheet.waiting === 0) finish(c.sheet);
      }
    },
  });

  // pages left over from an earlier, longer run of the same kind
  const page = new RegExp(`^${prefix}-(\\d+)\\.png$`);
  for (const f of fs.readdirSync(outDir)) {
    const m = page.exec(f);
    if (m && Number(m[1]) > sheets.length) fs.rmSync(path.join(outDir, f));
  }
  const problems = joins.flatMap((j) => j.cells.filter((c) => c.problem).map((c) => ({ join: j.n, side: c.side, shot: c.shot, scene: c.scene, frame: c.frame, problem: c.problem })));
  const index = {
    slug, joins_of: what, frames: [ra, rb], size: [cw, ch], treatment: path.relative(REPO, treatmentPath),
    sheets: sheets.map((s) => path.basename(s.file)),
    joins: joins.map((j) => ({ n: j.n, sheet: path.basename(sheets[j.sheet].file), out: j.out, in: j.in, ok: !j.cells.some((c) => c.problem) })),
    problems,
  };
  writeAtomic(path.join(outDir, `${prefix}.json`), JSON.stringify(index, null, 1) + '\n');

  const bad = new Set(problems.map((p) => p.join));
  console.log(`${slug}: ${joins.length} joins (${what}) on ${sheets.length} sheet(s), ${joins.length - bad.size} fully rendered, ` +
    `in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
  for (const s of sheets) console.log(`  ${s.file}`);
  if (problems.length) {
    console.log(`${problems.length} frame(s) not rendered, in ${bad.size} join(s):`);
    for (const p of problems) {
      const j = joins[p.join - 1];
      console.log(`  #${p.join} ${j.out.shot} → ${j.in.shot}  ${p.side === 'out' ? 'last ' : 'first'} f${p.frame} ${p.shot} (${p.scene}): ${p.problem}`);
    }
  }
  return problems.length ? 1 : 0;
}

if (process.argv.includes(CHILD_FLAG)) {
  child();
} else {
  main().then((code) => process.exit(code), (e) => {
    console.error(e instanceof UsageError ? `[joins] ${e.message} (see --help)` : `[joins] ${e && e.stack ? e.stack : e}`);
    process.exit(2);
  });
}
