// Rules only. No drawing, sound or saving, so the tests can play thousands of boards.
// A tile sits at x,y,z. x and y are in half tiles, z is the layer.
export const SUITS = ['dots', 'bamboo', 'characters'];
// Faces 0-26: dots 1-9, bamboo 1-9, characters 1-9. 27-30: winds. 31-33: dragons.
export const isHonour = f => f >= 27;
export const suitOf = f => f >= 27 ? 3 : Math.floor(f / 9);
export const numberOf = f => f >= 27 ? 0 : f % 9 + 1;
export const NAMES = ['Dots', 'Bamboo', 'Characters'];
export const nameOf = f => f < 27 ? `${NAMES[suitOf(f)]} ${numberOf(f)}` : ['East wind', 'South wind', 'West wind', 'North wind', 'White dragon', 'Green dragon', 'Red dragon'][f - 27];

export function random(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const shuffle = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// rows: one string per row, one character per half tile. "#" is the top left of a tile.
const block = (cols, rows, z, x, y, skip = []) => { const o = []; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (!skip.includes(r * cols + c)) o.push([x + 2 * c, y + 2 * r, z]); return o; };
export const LAYOUTS = {
  steps: { name: 'First Light', tiles: [...block(5, 4, 0, 0, 0, [0, 4, 15, 19]), ...block(3, 2, 1, 2, 2), ...block(2, 1, 2, 3, 3)] },
  lotus: { name: 'Lotus Pond', tiles: [...block(5, 6, 0, 0, 0, [0, 4, 25, 29]), ...block(3, 4, 1, 2, 2), ...block(1, 2, 2, 4, 4)] },
  bridge: { name: 'The Bridge', tiles: [...block(5, 2, 0, 0, 0), ...block(5, 2, 0, 0, 8), ...block(2, 2, 0, 3, 4), ...block(2, 5, 1, 3, 1), ...block(1, 3, 2, 4, 3), ...block(1, 1, 3, 4, 5), ...block(1, 1, 1, 0, 1), ...block(1, 1, 1, 8, 9)] },
  peaks: { name: 'Twin Peaks', tiles: [...block(5, 6, 0, 0, 0, [12, 17]), ...block(2, 4, 1, 0, 2), ...block(2, 4, 1, 6, 2), ...block(1, 3, 2, 1, 3), ...block(1, 3, 2, 7, 3), ...block(1, 1, 3, 1, 5), ...block(1, 1, 3, 7, 5)] },
  gate: { name: 'Moon Gate', tiles: [...block(5, 6, 0, 0, 0, [12, 17]), ...block(5, 1, 1, 0, 1), ...block(5, 1, 1, 0, 9), ...block(1, 2, 1, 1, 4), ...block(1, 2, 1, 7, 4), ...block(3, 1, 2, 2, 1), ...block(1, 1, 3, 4, 1)] },
  pagoda: { name: 'Pagoda', tiles: [...block(5, 6, 0, 0, 0), ...block(4, 4, 1, 1, 2), ...block(2, 3, 2, 3, 3), ...block(1, 2, 3, 4, 4)] },
};
for (const l of Object.values(LAYOUTS)) if (l.tiles.length % 2) throw new Error(l.name + ' has an odd number of tiles');

const maps = new WeakMap();
export function neighbours(P) {
  if (maps.has(P)) return maps.get(P);
  const m = P.map(([x, y, z], i) => { const up = [], down = [], left = [], right = []; P.forEach(([a, b, c], j) => { if (i === j || Math.abs(b - y) > 1) return; if (Math.abs(a - x) < 2) { if (c > z) up.push(j); if (c < z) down.push(j); } if (c === z && a === x - 2) left.push(j); if (c === z && a === x + 2) right.push(j); }); return { up, down, left, right }; });
  maps.set(P, m); return m;
}
export function isFree(P, on, i) { const n = neighbours(P)[i], any = l => l.some(j => on[j]); return !any(n.up) && !(any(n.left) && any(n.right)); }
export const freeTiles = (P, on) => P.map((_, i) => i).filter(i => on[i] && isFree(P, on, i));
// House rule: lifting a tile frees whatever it was covering or blocking, so a tile can match the one beneath it.
export function opens(s, i, j) { if (!s.on[i] || !s.on[j] || i === j || !isFree(s.P, s.on, i)) return false; if (isFree(s.P, s.on, j)) return true; if (hidden(s, j)) return false; s.on[i] = false; const ok = isFree(s.P, s.on, j); s.on[i] = true; return ok; }
// Every pair that can be taken now. The first of the two is always the one to lift.
export function pairs(s) {
  const by = {}, fr = freeTiles(s.P, s.on), out = [], is = new Set(fr); for (const i of fr) (by[s.face[i]] ??= []).push(i);
  for (const l of Object.values(by)) for (let a = 0; a < l.length; a++) { for (let b = a + 1; b < l.length; b++) out.push([l[a], l[b]]); const i = l[a], n = neighbours(s.P)[i]; for (const j of [...n.left, ...n.right, ...n.down]) if (!is.has(j) && s.on[j] && s.face[j] === s.face[i] && opens(s, i, j)) out.push([i, j]); }
  return out;
}

// Deals by taking the board apart backwards, so there is always at least one way to clear it.
function lay(P, on, faces, r) {
  for (let t = 0; t < 300; t++) {
    const left = on.slice(), face = Array(P.length).fill(null), q = shuffle(faces.slice(), r); let ok = true;
    for (const f of q) { const fr = freeTiles(P, left); if (fr.length < 2) { ok = false; break; } shuffle(fr, r); left[fr[0]] = left[fr[1]] = false; face[fr[0]] = face[fr[1]] = f; }
    if (ok) return face;
  }
  return null;
}
// copies 2: can never get stuck. copies 4: it can. knots: how many wind and dragon pairs.
// Number tiles are chosen in neighbourly groups, so that there are always sets to be found.
function family(n, r) { const o = new Set(); let v = 1 + Math.floor(r() * 7); while (o.size < n) { const su = Math.floor(r() * 3), a = Math.max(1, Math.min(7, v + Math.floor(r() * 3) - 1)); for (let k = 0; k < 3 && o.size < n; k++) o.add(su * 9 + a + k - 1); if (r() < .3) v = 1 + Math.floor(r() * 7); } return shuffle([...o], r); }
export function deal(layout, seed, { copies = 4, knots = 4, opening = 3 } = {}) {
  const P = LAYOUTS[layout].tiles, r = random(seed), n = P.length / 2, on = P.map(() => true); let best = null, most = -1;
  for (let t = 0; t < 40; t++) {
    const each = copies / 2, hon = shuffle([27, 28, 29, 30, 31, 32, 33], r), num = family(Math.min(27, Math.ceil((n - Math.min(knots, 7 * each)) / each)), r), f = [];
    for (const h of hon) for (let i = 0; i < each && f.length < knots; i++) f.push(h);
    for (const h of num) for (let i = 0; i < each && f.length < n; i++) f.push(h);
    const face = lay(P, on, f, r); if (!face) continue;
    const s = { layout, seed, P, face, on: on.slice(), copies, hand: [], sets: 0, streak: 0, kept: 0, moves: 0 }, o = pairs(s).length;
    if (o > most) { best = s; most = o; } if (o >= opening) break;
  }
  return best;
}
// Special tiles. The face still decides what matches; the stone it is carved from decides what else happens.
export const GOLD = 1, JADE = 2, EMBER = 3, NIGHT = 4;
export function enchant(s, want, seed) {
  const r = random(seed), num = shuffle(s.face.map((f, i) => i).filter(i => !isHonour(s.face[i])), r), mat = s.face.map(() => 0), used = {};
  const give = (k, n, ok) => { for (const i of num) { if (!n) break; if (mat[i] || used[s.face[i]] === k || !ok(i)) continue; mat[i] = k; used[s.face[i]] = k; n--; } };
  give(NIGHT, want.night || 0, i => !isFree(s.P, s.on, i)); give(EMBER, want.ember || 0, i => !isFree(s.P, s.on, i) || !want.late); give(GOLD, want.gold || 0, () => true); give(JADE, want.jade || 0, () => true);
  s.mat = mat; s.seen = s.face.map((_, i) => isFree(s.P, s.on, i)); return s;
}
export const hidden = (s, i) => s.mat?.[i] === NIGHT && !s.seen?.[i];
// Night tiles that can now be read
export function reveal(s) { if (!s.mat) return []; const o = []; s.P.forEach((_, i) => { if (s.on[i] && hidden(s, i) && isFree(s.P, s.on, i)) { s.seen[i] = true; o.push(i); } }); return o; }
// Can this board still be cleared? Tries many quick games. True is certain, false is only likely.
export function clearable(s, r, tries = 50) {
  for (let t = 0; t < tries; t++) { const c = { P: s.P, face: s.face, on: s.on.slice() }, left = {}; for (let i = 0; i < c.on.length; i++) if (c.on[i]) left[c.face[i]] = (left[c.face[i]] || 0) + 1;
    for (;;) { const m = pairs(c); if (!m.length) break; const sure = m.find(p => left[c.face[p[0]]] === 2), q = sure || m[Math.floor(r() * m.length)]; c.on[q[0]] = c.on[q[1]] = false; left[c.face[q[0]]] -= 2; }
    if (!c.on.some(Boolean)) return true; }
  return false;
}
// An ember pair blasts one more open pair off the board, choosing one that leaves the board winnable if it can
export function sweep(s, seed) {
  const r = random(seed), m = shuffle(pairs(s), r); if (!m.length) return null; let pick = m[0];
  for (const p of m.slice(0, 8)) { s.on[p[0]] = s.on[p[1]] = false; const ok = clearable(s, r, 25); s.on[p[0]] = s.on[p[1]] = true; if (ok) { pick = p; break; } }
  s.on[pick[0]] = s.on[pick[1]] = false; s.kept += STEP; return pick;
}
export const STEP = 10;
// The box. Every matched pair adds its face. Three that belong together make a set and leave with a score.
export const BOX = 4, TYPES = { run: { name: 'Run', worth: 100 }, number: { name: 'Three of a number', worth: 150 } };
// The streak: sets made without a pair falling out of the box. Each is worth one more times, up to 5.
export const times = streak => Math.min(5, streak + 1);
export function kindOf(three) {                                       // each: { f, jade }
  const t = three.filter(q => !q.jade), n = t.map(q => numberOf(q.f)).sort((a, b) => a - b); if (n.every(v => v === n[0])) return 'number';
  if (new Set(t.map(q => suitOf(q.f))).size > 1 || new Set(n).size < n.length) return null; return n[n.length - 1] - n[0] <= 2 ? 'run' : null;
}
// The best set in the box that uses its newest face, or null
export function findSet(hand) {
  const z = hand.length - 1; let best = null; for (let a = 0; a < z; a++) for (let b = a + 1; b < z; b++) { const three = [hand[a], hand[b], hand[z]], k = kindOf(three); if (!k) continue; const worth = TYPES[k].worth * (three.some(q => q.gold) ? 2 : 1); if (!best || worth > best.worth) best = { type: k, at: [a, b, z], worth }; } return best;
}
const asTile = (s, i, j = i) => ({ f: s.face[i], jade: s.mat?.[i] === JADE || s.mat?.[j] === JADE, gold: s.mat?.[i] === GOLD || s.mat?.[j] === GOLD });
export const finishes = (s, i, j = i) => hidden(s, i) ? null : findSet([...s.hand.slice(-BOX), asTile(s, i, j)]);
// Every face that would finish a set now, best first
export const wanted = s => [...Array(27).keys()].map(f => [f, findSet([...s.hand, { f }])]).filter(q => q[1]).sort((a, b) => b[1].worth - a[1].worth).map(q => q[0]);
export function match(s, i, j) {
  if (i === j || !s.on[i] || !s.on[j] || s.face[i] !== s.face[j] || !(opens(s, i, j) || opens(s, j, i))) return null;
  const t = asTile(s, i, j), e = { face: s.face[i], gold: t.gold, jade: t.jade, ember: s.mat?.[i] === EMBER || s.mat?.[j] === EMBER, id: s.moves };
  s.on[i] = s.on[j] = false; s.moves++; s.kept += STEP; s.hand = [...s.hand, { ...t, id: e.id }];
  const set = findSet(s.hand);
  if (set) { const x = times(s.streak), at = new Set(set.at); e.set = { ...set, times: x, score: set.worth * x, ids: set.at.map(k => s.hand[k].id) }; s.kept += e.set.score; s.sets++; s.streak++; s.longest = Math.max(s.longest || 0, s.streak); s.hand = s.hand.filter((_, k) => !at.has(k)); }
  else if (s.hand.length > BOX) { e.out = s.hand[0].id; e.lost = s.streak; s.streak = 0; s.hand = s.hand.slice(1); }
  if (e.ember && s.on.some(Boolean)) e.swept = sweep(s, (s.seed || 1) + s.moves * 97);
  if (!s.on.some(Boolean)) e.clear = true; else if (!pairs(s).length) e.stuck = true;
  return e;
}
// Stuck: shuffle what is left into a board that can be cleared. If the tiles are stacked so that no deal works, set them out flat.
export function reshuffle(s, seed) {
  const r = random(seed), left = s.P.map((_, i) => i).filter(i => s.on[i]), c = {}, faces = [];
  for (const i of left) c[s.face[i]] = (c[s.face[i]] || 0) + 1;
  for (const [f, n] of Object.entries(c)) for (let i = 0; i < n / 2; i++) faces.push(+f);
  let face = lay(s.P, s.on, faces, r);
  if (!face) { const P = s.P.slice(); left.forEach((i, k) => { P[i] = [2 + 2 * (k % 4), 2 + 2 * Math.floor(k / 4), 0]; }); s.P = P; face = lay(P, s.on, faces, r); }
  for (const i of left) s.face[i] = face[i];
  if (s.mat) s.mat = s.mat.map((k, i) => s.on[i] && isHonour(s.face[i]) ? 0 : k);
  return s;
}
// For the first board: lay out several and keep the one where an untutored player makes the most sets
export function generous(id, seed, o, tries = 10) {
  let best = null; for (let k = 0; k < tries; k++) { const s = deal(id, seed + k * 71, o); let low = 9, sum = 0;
    for (let g = 0; g < 6; g++) { const c = { ...s, on: s.on.slice(), hand: [], streak: 0 }, r = random(seed + g * 7 + k); for (;;) { const m = pairs(c); if (!m.length) break; match(c, ...(m.find(p => finishes(c, ...p)) || m[Math.floor(r() * m.length)])); } low = Math.min(low, c.sets); sum += c.sets; }
    const v = low * 6 + sum; if (!best || v > best.v) best = { v, s }; } return best.s;
}
