// Rules only. No drawing, sound or saving, so the tests can play thousands of boards.
// A tile sits at x,y,z. x and y are in half tiles, z is the layer.
export const SUITS = ['dots', 'bamboo', 'characters'];
// Faces 0-26: dots 1-9, bamboo 1-9, characters 1-9. 27-30: winds. 31-33: dragons.
export const isHonour = f => f >= 27;
export const suitOf = f => f >= 27 ? 3 : Math.floor(f / 9);
export const numberOf = f => f >= 27 ? 0 : f % 9 + 1;
export const NAMES = ['Dots', 'Bamboo', 'Characters'];
export const nameOf = f => f < 27 ? `${NAMES[suitOf(f)]} ${numberOf(f)}` : ['East wind', 'South wind', 'West wind', 'North wind', 'White dragon', 'Green dragon', 'Red dragon'][f - 27];
export const links = (a, b) => a != null && b != null && !isHonour(a) && !isHonour(b) && (suitOf(a) === suitOf(b) || numberOf(a) === numberOf(b));

export function random(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const shuffle = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// rows: one string per row, one character per half tile. "#" is the top left of a tile.
const block = (cols, rows, z, x, y, skip = []) => { const o = []; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (!skip.includes(r * cols + c)) o.push([x + 2 * c, y + 2 * r, z]); return o; };
export const LAYOUTS = {
  steps: { name: 'First Light', tiles: [...block(5, 4, 0, 1, 2, [0, 4, 15, 19]), ...block(3, 2, 1, 3, 4), ...block(2, 1, 2, 4, 5)] },
  lotus: { name: 'Lotus Pond', tiles: [...block(6, 5, 0, 0, 0, [0, 5, 24, 29]), ...block(4, 3, 1, 2, 2), ...block(2, 1, 2, 4, 4)] },
  bridge: { name: 'The Bridge', tiles: [...block(6, 2, 0, 0, 0), ...block(6, 2, 0, 0, 8), ...block(2, 2, 0, 4, 4), ...block(2, 5, 1, 4, 0), ...block(1, 2, 2, 5, 3)] },
  peaks: { name: 'Twin Peaks', tiles: [...block(6, 5, 0, 0, 1, [12, 17]), ...block(2, 4, 1, 1, 2), ...block(2, 4, 1, 7, 2), ...block(1, 3, 2, 2, 3), ...block(1, 3, 2, 8, 3), ...block(1, 1, 3, 2, 5), ...block(1, 1, 3, 8, 5)] },
  gate: { name: 'Moon Gate', tiles: [...block(6, 6, 0, 0, 0, [14, 15, 20, 21]), ...block(6, 1, 1, 0, 1), ...block(6, 1, 1, 0, 9), ...block(1, 3, 1, 1, 3), ...block(1, 3, 1, 9, 3), ...block(4, 1, 2, 2, 1), ...block(2, 1, 3, 4, 1)] },
  pagoda: { name: 'Pagoda', tiles: [...block(6, 5, 0, 0, 0), ...block(4, 4, 1, 2, 1), ...block(2, 3, 2, 4, 2), ...block(2, 1, 3, 4, 4)] },
};
for (const l of Object.values(LAYOUTS)) if (l.tiles.length % 2) throw new Error(l.name + ' has an odd number of tiles');

const maps = new WeakMap();
export function neighbours(P) {
  if (maps.has(P)) return maps.get(P);
  const m = P.map(([x, y, z], i) => { const up = [], left = [], right = []; P.forEach(([a, b, c], j) => { if (i === j || Math.abs(b - y) > 1) return; if (c > z && Math.abs(a - x) < 2) up.push(j); if (c === z && a === x - 2) left.push(j); if (c === z && a === x + 2) right.push(j); }); return { up, left, right }; });
  maps.set(P, m); return m;
}
export function isFree(P, on, i) { const n = neighbours(P)[i], any = l => l.some(j => on[j]); return !any(n.up) && !(any(n.left) && any(n.right)); }
export const freeTiles = (P, on) => P.map((_, i) => i).filter(i => on[i] && isFree(P, on, i));
export function pairs(s) { const by = {}, out = []; for (const i of freeTiles(s.P, s.on)) (by[s.face[i]] ??= []).push(i); for (const l of Object.values(by)) for (let a = 0; a < l.length; a++) for (let b = a + 1; b < l.length; b++) out.push([l[a], l[b]]); return out; }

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
export function deal(layout, seed, { copies = 4, knots = 4, opening = 3 } = {}) {
  const P = LAYOUTS[layout].tiles, r = random(seed), n = P.length / 2, on = P.map(() => true); let best = null, most = -1;
  for (let t = 0; t < 40; t++) {
    const each = copies / 2, hon = shuffle([27, 28, 29, 30, 31, 32, 33], r), num = shuffle([...Array(27).keys()], r), f = [];
    for (const h of hon) for (let i = 0; i < each && f.length < knots; i++) f.push(h);
    for (const h of num) for (let i = 0; i < each && f.length < n; i++) f.push(h);
    const face = lay(P, on, f, r); if (!face) continue;
    const s = { layout, seed, P, face, on: on.slice(), copies, last: null, thread: 0, pot: 0, kept: 0, best: 0, moves: 0 }, o = pairs(s).length;
    if (o > most) { best = s; most = o; } if (o >= opening) break;
  }
  return best;
}
export const STEP = 10;
// What a match would do, without doing it
export function preview(s, i) { const f = s.face[i]; return isHonour(f) ? 'knot' : !s.thread ? 'start' : links(s.last, f) ? 'link' : 'break'; }
export function match(s, i, j) {
  if (i === j || !s.on[i] || !s.on[j] || s.face[i] !== s.face[j] || !isFree(s.P, s.on, i) || !isFree(s.P, s.on, j)) return null;
  const kind = preview(s, i), f = s.face[i], e = { kind, face: f, gained: 0, lost: 0 };
  s.on[i] = s.on[j] = false; s.moves++;
  if (kind === 'knot') { e.gained = s.pot + STEP; s.kept += e.gained; e.tied = s.thread; s.pot = 0; s.thread = 0; s.last = null; }
  else {
    if (kind === 'break') { e.gained = Math.floor(s.pot / 2); e.lost = s.pot - e.gained; s.kept += e.gained; s.pot = 0; s.thread = 0; }
    s.thread++; s.pot += STEP * s.thread; s.last = f; s.best = Math.max(s.best, s.thread);
  }
  if (!s.on.some(Boolean)) { e.clear = true; e.final = s.pot; s.kept += s.pot; s.pot = 0; }
  else if (!pairs(s).length) e.stuck = true;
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
  s.pot = Math.floor(s.pot / 2); s.kept += s.pot; s.pot = 0; s.thread = 0; s.last = null;
  return s;
}
