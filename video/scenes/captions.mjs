// Word-by-word captions for narrated (vertical) videos, in the short-form style: a few big words at a
// time, a thick black outline, the spoken word highlighted. Drawn by the engine after post-processing,
// so the letters stay crisp. One of the three modules allowed to draw text (with title.mjs and
// lib/lettering.mjs).
//
// Spec (treatment.captions):
//   { style: { y, size, maxWidth, font, fill, active, emph, stroke, strokeW, shadow, hold, lead, pop,
//              tilt, upper, rowGap, hideFrom: [[t0, t1], ...] },
//     lines: [{ t0, t1, words: [[t0, t1, text], ...], chunks: [nWords, ...] }] }
// A line is shown in chunks (by default broken at punctuation, pauses, 3 words or 16 letters; or
// `chunks`, the number of words in each). A chunk pops in as its first word starts and stays until
// the next chunk (or `hold` seconds after its last word). Words written in ALL CAPS in the script keep
// the `emph` colour; the word being spoken is drawn in `active` and slightly larger.

export const meta = { type: 'captions', budgetMs: 4 };
export const defaults = {};

const DEF = {
  y: 0.655, size: 104, maxWidth: 900, font: 'Anton', fill: '#FFFFFF', active: '#FFE135', emph: '#FF4632',
  stroke: '#000000', strokeW: 0.1, shadow: 0.055, hold: 0.4, lead: 0.04, pop: 0.13, tilt: 0, upper: true,
  rowGap: 1.02, maxWords: 3, maxChars: 16, gap: 0.32, hideFrom: [],
};

const chunkCache = new WeakMap();

const isEmph = (raw) => {
  const letters = String(raw).replace(/[^A-Za-z]/g, '');
  return letters.length >= 2 && letters === letters.toUpperCase();
};

/** Splits a caption line into display chunks: arrays of {t0, t1, text, emph}. Cached per line. */
export function chunksOf(line, st = DEF) {
  let out = chunkCache.get(line);
  if (out) return out;
  const words = (line.words || []).map(([t0, t1, raw]) => ({
    t0: Number(t0), t1: Number(t1), text: st.upper ? String(raw).toUpperCase() : String(raw), emph: isEmph(raw),
  }));
  out = [];
  if (Array.isArray(line.chunks) && line.chunks.length) {
    let i = 0;
    for (const n of line.chunks) { if (i < words.length) out.push(words.slice(i, i + n)); i += n; }
    if (i < words.length) out.push(words.slice(i));
  } else {
    let cur = [];
    for (const w of words) {
      const prev = cur[cur.length - 1];
      const chars = cur.reduce((s, x) => s + x.text.length + 1, 0) + w.text.length;
      if (prev && (w.t0 - prev.t1 > st.gap || cur.length >= st.maxWords || chars > st.maxChars)) { out.push(cur); cur = []; }
      cur.push(w);
      if (/[.!?,:;…]$/.test(w.text)) { out.push(cur); cur = []; }
    }
    if (cur.length) out.push(cur);
  }
  chunkCache.set(line, out);
  return out;
}

/** The chunk on screen at t (with its timing), or null. */
export function activeChunk(spec, t) {
  const st = { ...DEF, ...(spec.style || {}) };
  const all = [];
  for (const line of spec.lines || []) for (const c of chunksOf(line, st)) all.push(c);
  for (let i = 0; i < all.length; i++) {
    const c = all[i];
    const start = c[0].t0 - st.lead;
    const next = i + 1 < all.length ? all[i + 1][0].t0 - st.lead : Infinity;
    const end = Math.min(next, c[c.length - 1].t1 + st.hold);
    if (t >= start && t < end) return { chunk: c, index: i, start, end, replaced: end === next };
  }
  return null;
}

function layout(ctx, chunk, st, size) {
  ctx.font = `${size}px "${st.font}"`;
  const space = Math.max(ctx.measureText(' ').width * 1.5, 0.24 * size);
  const ws = chunk.map((w) => ctx.measureText(w.text).width);
  const rows = [];
  let row = { items: [], w: 0 };
  chunk.forEach((w, i) => {
    const add = (row.items.length ? space : 0) + ws[i];
    if (row.items.length && row.w + add > st.maxWidth) { rows.push(row); row = { items: [], w: 0 }; }
    row.items.push({ i, w: ws[i], x: row.w + (row.items.length ? space : 0) });
    row.w += (row.items.length > 1 ? space : 0) + ws[i];
  });
  rows.push(row);
  return { rows, widest: Math.max(...rows.map((r) => r.w)), widestWord: Math.max(...ws) };
}

export function draw(g, t, F, spec) {
  const { ctx, ease, noise } = g;
  if (!spec || !Array.isArray(spec.lines)) return;
  const st = { ...DEF, ...(spec.style || {}) };
  for (const [a, b] of st.hideFrom || []) if (t >= a && t < b) return;
  const on = activeChunk(spec, t);
  if (!on) return;
  const { chunk, index, start, end, replaced } = on;

  let size = st.size;
  let L = layout(ctx, chunk, st, size);
  if (L.widestWord > st.maxWidth) { size *= st.maxWidth / L.widestWord; L = layout(ctx, chunk, st, size); }
  if (L.rows.length > 2) { size *= 0.82; L = layout(ctx, chunk, st, size); }

  const age = t - start;
  const pop = ease.outBack(age / st.pop);
  const inA = ease.clamp(age / 0.05);
  const outA = replaced ? 1 : ease.clamp((end - t) / 0.12);
  const alpha = inA * outA;
  if (alpha <= 0.002) return;
  const s = 0.62 + 0.38 * pop;
  const tilt = st.tilt ? (noise.hash01(77, index) - 0.5) * 2 * st.tilt * Math.PI / 180 : 0;

  const cx = g.W / 2, cy = st.y * g.H;
  const lineH = size * st.rowGap;
  const top = -((L.rows.length - 1) * lineH) / 2;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tilt);
  ctx.scale(s, s);
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;

  // the word being spoken: the last whose start has passed
  let activeI = -1;
  chunk.forEach((w, i) => { if (t >= w.t0 - st.lead) activeI = i; });

  const items = [];
  L.rows.forEach((row, r) => {
    for (const it of row.items) {
      const w = chunk[it.i];
      const x = -row.w / 2 + it.x + it.w / 2;
      const y = top + r * lineH;
      const isActive = it.i === activeI;
      const wAge = t - (w.t0 - st.lead);
      const k = isActive ? 1 + 0.1 * ease.outBack(wAge / 0.09) : 1;
      items.push({ w, x, y, k, isActive });
    }
  });

  ctx.font = `${size}px "${st.font}"`;
  // drop shadow, outline, fill: each as a pass over all words so outlines never cover a neighbour's fill
  const sh = st.shadow * size;
  for (const pass of ['shadow', 'stroke', 'fill']) {
    for (const { w, x, y, k, isActive } of items) {
      ctx.save();
      ctx.translate(x, y + (pass === 'shadow' ? sh : 0));
      ctx.scale(k, k);
      if (pass === 'fill') {
        ctx.fillStyle = isActive ? st.active : w.emph ? st.emph : st.fill;
        ctx.fillText(w.text, 0, 0);
      } else {
        ctx.strokeStyle = st.stroke;
        ctx.fillStyle = st.stroke;
        ctx.lineWidth = 2 * st.strokeW * size;
        if (pass === 'shadow') ctx.globalAlpha = alpha * 0.55;
        ctx.strokeText(w.text, 0, 0);
        if (pass === 'shadow') ctx.fillText(w.text, 0, 0);
      }
      ctx.restore();
    }
  }
  ctx.restore();
}
