// A fast drop-in for makefun-diff 1.0.0: the same patch, decided the same way, over interned line ids.
//
// The reference walks its edit search with a fresh path object on every diagonal; that is
// where its time goes. This module keeps the search's decisions identical — the same
// diagonals, the same furthest reach, deletion wins a tie, no edge diagonal pruned, every
// snake followed to its end — but holds the frontier in flat Int32Arrays and the lines as
// small integers, so the hot loop allocates nothing and compares integers instead of
// strings.

/** The patch's first word. */
const FORMAT = 'makefun-diff/1';

/** The kept lines a hunk shows before and after each change run. */
const CONTEXT = 3;

/** A diagonal with no path yet. */
const UNDEF = -2;

/** Run kinds: a kept, a deleted and an inserted line. */
const KEEP = 0;
const DEL = 1;
const INS = 2;

/**
 * A text's lines, each with its "\n" (the last one without, when the text does not end in
 * one). The empty text has no lines; "\n" has one, an empty line.
 */
function tokenize(text) {
  const parts = text.split('\n');
  const lines = [];
  const last = parts.length - 1;
  for (let i = 0; i < last; i++) lines.push(parts[i] + '\n');
  if (parts[last] !== '') lines.push(parts[last]);
  return lines;
}

/**
 * The edit script's runs for two interned line arrays: [kind, count] pairs, in order.
 * The caller already trimmed the common prefix and suffix, so this runs Myers's greedy
 * search over what is left, with the reference's rule: on each diagonal the path reaching
 * furthest into the old text wins, a deletion wins when deletion and insertion reach the
 * same point, no move passes either text's end, no edge diagonal is pruned, and every
 * run of lines equal in both is followed as far as it goes.
 */
function myersRuns(A, B) {
  const n = A.length;
  const m = B.length;
  const max = n + m;
  if (max === 0) return [];
  // hist[d] holds the frontier after d edits, diagonals -d..d, as a fresh array, so the
  // walk back can re-decide every step from the stored frontiers. Row d sits at index
  // k + d; the two parents of diagonal k sit at k + d - 2 and k + d in the row before.
  const hist = new Array(max + 1);
  // d = 0: the opening snake from before both texts' first lines.
  let x = -1;
  let y = -1;
  while (x + 1 < n && y + 1 < m && A[x + 1] === B[y + 1]) { x++; y++; }
  hist[0] = new Int32Array(1);
  hist[0][0] = x;
  if (x + 1 >= n && y + 1 >= m) return x >= 0 ? [[KEEP, x + 1]] : [];
  let D = -1;
  let kD = 0;
  for (let d = 1; d <= max; d++) {
    const row = new Int32Array(2 * d + 1);
    const prevRow = hist[d - 1];
    const lastJ = 2 * d;
    let done = false;
    // j = k + d runs 0..2d step 2; the deletion parent sits at j - 2 (a path exists
    // there only when j >= 2) and the insertion parent at j (only when j <= 2d - 2).
    for (let j = 0; j <= lastJ; j += 2) {
      const k = j - d;
      const rm = j >= 2 ? prevRow[j - 2] : UNDEF;
      const ad = j <= lastJ - 2 ? prevRow[j] : UNDEF;
      // Each move's landing, or -2 when that move cannot be taken: a stored reach of
      // -1 is a real path (no old line consumed yet), UNDEF is none.
      const r = rm >= -1 && rm + 1 < n ? rm + 1 : -2;
      const a = ad >= -1 && ad - k < m ? ad : -2;
      if (r === -2 && a === -2) { row[j] = UNDEF; continue; }
      let nx = r >= a ? r : a;
      let ny = nx - k;
      while (nx + 1 < n && ny + 1 < m && A[nx + 1] === B[ny + 1]) { nx++; ny++; }
      row[j] = nx;
      if (nx + 1 >= n && ny + 1 >= m) { D = d; kD = k; done = true; break; }
    }
    hist[d] = row;
    if (done) break;
  }
  if (D < 0) throw new Error('makefun-diff: the search ended without reaching both ends');
  // Walk the search back from the first (d, k) that reached both ends, re-deciding each
  // step from the stored frontiers with the same rule the forward pass used.
  const rev = [];
  let k = kD;
  let px = hist[D][kD + D];
  for (let d = D; d >= 1; d--) {
    const row = hist[d - 1];
    const j = k + d;
    const rm = j >= 2 ? row[j - 2] : UNDEF;
    const ad = j <= 2 * d - 2 ? row[j] : UNDEF;
    const r = rm >= -1 && rm + 1 < n ? rm + 1 : -2;
    const a = ad >= -1 && ad - k < m ? ad : -2;
    let x0;
    let edit;
    let kPrev;
    if (r >= a) { x0 = rm + 1; edit = DEL; kPrev = k - 1; }
    else { x0 = ad; edit = INS; kPrev = k + 1; }
    const snake = px - x0;
    if (snake > 0) rev.push([KEEP, snake]);
    rev.push([edit, 1]);
    px = r >= a ? rm : ad;
    k = kPrev;
  }
  const first = hist[0][0];
  if (first >= 0) rev.push([KEEP, first + 1]);
  rev.reverse();
  const runs = [];
  for (const r of rev) {
    const last = runs[runs.length - 1];
    if (last !== undefined && last[0] === r[0]) last[1] += r[1];
    else runs.push([r[0], r[1]]);
  }
  return runs;
}

/** A line as the patch writes it: its op, the line, a newline, and "%" on a line of its own when it had none. */
function written(op, line) {
  return line.endsWith('\n') ? op + line : op + line + '\n%\n';
}

/** make.fun's own patch of input.old into input.new, as one string. */
export function run(input) {
  if (input === null || typeof input !== 'object' || typeof input.old !== 'string' || typeof input.new !== 'string') {
    throw new TypeError('makefun-diff: the input is { old, new }, two strings');
  }
  const a = tokenize(input.old);
  const b = tokenize(input.new);
  const n = a.length;
  const m = b.length;
  // Intern every line once: the search then compares small integers, and equal lines in
  // the two texts share one id.
  const ids = new Map();
  const A = new Int32Array(n);
  const B = new Int32Array(m);
  let next = 0;
  for (let i = 0; i < n; i++) {
    let id = ids.get(a[i]);
    if (id === undefined) { id = next++; ids.set(a[i], id); }
    A[i] = id;
  }
  for (let i = 0; i < m; i++) {
    let id = ids.get(b[i]);
    if (id === undefined) { id = next++; ids.set(b[i], id); }
    B[i] = id;
  }
  // The common prefix, then the common suffix of what is left.
  let prefix = 0;
  while (prefix < n && prefix < m && A[prefix] === B[prefix]) prefix++;
  let suffix = 0;
  while (suffix < n - prefix && suffix < m - prefix && A[n - 1 - suffix] === B[m - 1 - suffix]) suffix++;
  const runs = [];
  if (prefix > 0) runs.push([KEEP, prefix]);
  runs.push(...myersRuns(A.subarray(prefix, n - suffix), B.subarray(prefix, m - suffix)));
  if (suffix > 0) runs.push([KEEP, suffix]);
  // Merge any runs of one kind that touch (the middle's first run can only follow the
  // prefix when the middle is empty, and the same holds at the suffix).
  const merged = [];
  for (const r of runs) {
    const last = merged[merged.length - 1];
    if (last !== undefined && last[0] === r[0]) last[1] += r[1];
    else merged.push([r[0], r[1]]);
  }
  // The change runs: each a stretch of deletions and insertions between two kept lines,
  // at old line o and new line p.
  const changes = [];
  let o = 0;
  let p = 0;
  let deleted = 0;
  let inserted = 0;
  for (const r of merged) {
    if (r[0] === KEEP) { o += r[1]; p += r[1]; continue; }
    let c = changes[changes.length - 1];
    if (c === undefined || c.o + c.dels !== o || c.p + c.ins !== p) {
      c = { o, p, dels: 0, ins: 0 };
      changes.push(c);
    }
    if (r[0] === DEL) { c.dels += r[1]; o += r[1]; deleted += r[1]; }
    else { c.ins += r[1]; p += r[1]; inserted += r[1]; }
  }
  // The hunks: change runs at most 2 * CONTEXT kept lines apart share one.
  const hunks = [];
  for (const c of changes) {
    const h = hunks[hunks.length - 1];
    const prevC = h !== undefined ? h[h.length - 1] : undefined;
    if (prevC !== undefined && c.o - (prevC.o + prevC.dels) <= 2 * CONTEXT) h.push(c);
    else hunks.push([c]);
  }
  const out = [FORMAT + ' old=' + n + ' new=' + m + ' hunks=' + hunks.length + ' deleted=' + deleted + ' inserted=' + inserted + '\n'];
  for (const h of hunks) {
    const first = h[0];
    const last = h[h.length - 1];
    const oldStart = Math.max(0, first.o - CONTEXT);
    const newStart = first.p - (first.o - oldStart);
    const after = Math.min(CONTEXT, n - (last.o + last.dels));
    const oldEnd = last.o + last.dels + after;
    const newEnd = last.p + last.ins + after;
    out.push('@ ' + (oldStart + 1) + ' ' + (oldEnd - oldStart) + ' ' + (newStart + 1) + ' ' + (newEnd - newStart) + '\n');
    let at = oldStart;
    for (const c of h) {
      for (; at < c.o; at++) out.push(written('=', a[at]));
      for (let i = 0; i < c.dels; i++) out.push(written('-', a[c.o + i]));
      for (let i = 0; i < c.ins; i++) out.push(written('+', b[c.p + i]));
      at = c.o + c.dels;
    }
    for (; at < oldEnd; at++) out.push(written('=', a[at]));
  }
  return out.join('');
}
