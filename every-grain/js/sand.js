// A bed of real, slumping sand: a height for every cell, a steeper angle to start sliding than to stop, and damp crust that
// holds until it is undercut. No drawing here. node tests/sand.mjs
export const CELL = .075, NX = 150, NZ = 200, N = NX * NZ, X0 = -(NX - 1) * CELL / 2, Z0 = -(NZ - 1) * CELL / 2;
const REST = .6, START = .8, WET = 2.9, A = CELL * CELL;
export function makeSand() {
  const h = new Float32Array(N), floor = new Float32Array(N), damp = new Float32Array(N), col = new Float32Array(N), flow = new Float32Array(N), act = new Uint8Array(N);
  const nor = new Int16Array(N * 4), aux = new Uint8Array(N * 4), sh = new Float32Array(N), pos = new Float32Array(N), dig0 = { x: 99, z: 99, r: 0 };
  let flip = 0, awake = 0, r = 1, loose = 0; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647, S = { h, floor, damp, col, flow, nor, aux, pos, dig0, moved: 0, spots: [], busy: () => awake > 0, dirty: true };
  const cx = x => (x - X0) / CELL, cz = z => (z - Z0) / CELL;
  const noise = (x, z, k) => Math.sin(x * 1.3 + k) * Math.sin(z * 1.1 - k * 1.7) + .5 * Math.sin(x * 2.9 - z * 1.7 + k * 3) + .25 * Math.sin(x * 5.3 + z * 4.1 + k * 5);
  // A new stretch of beach. cliffs: how many damp faces, tall: how high. Everything repeats for the same seed.
  S.lay = (seed, { cliffs = 2, tall = 2.6, base = 1.5, hump = null } = {}) => {
    r = (seed * 7919 + 13) % 2147483646 + 1; for (let i = 0; i < 9; i++) rnd(); const k = rnd() * 40, C = [];
    for (let i = 0; i < cliffs; i++) { const side = cliffs === 1 ? 0 : i % 2 ? 1 : -1; C.push({ x: side * (1.7 + rnd() * .7), z: -2.6 + i * 1.7 + rnd() * .8, w: 1.7 + rnd() * .7, t: tall * (.8 + rnd() * .35), a: (rnd() - .5) * .5 }); }
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const n = j * NX + i, x = X0 + i * CELL, z = Z0 + j * CELL; floor[n] = .1 * noise(x * .8, z * .8, k + 9) + .1; let y = base + .16 * noise(x * .7, z * .7, k) + .05 * noise(x * 2.1, z * 2.3, k + 4), w = 0;
      for (const c of C) { const dx = x - c.x, dz = z - c.z - dx * c.a, across = Math.exp(-((dx / c.w) ** 4)), L = c.t / 1.42, face = Math.max(0, Math.min(1, .5 - dz / L)), back = Math.max(0, Math.min(1, 1 + (dz + L * 1.1) / 5.2)), up = c.t * across * face * back; if (up > .02) { y += up * (1 - Math.min(1, w) * .5); w = Math.max(w, across > .25 ? Math.min(1, up * 2) : 0); } }
      if (hump) { const d = Math.hypot(x - hump.x, z - hump.z); y = Math.max(y, 2.35 + .12 * noise(x, z, k)) * Math.min(1, Math.max(0, 2.1 - d)) + y * (1 - Math.min(1, Math.max(0, 2.1 - d))); }
      h[n] = Math.max(floor[n], y); damp[n] = w; col[n] = y; flow[n] = 0; act[n] = 0; }
    settle(); for (let n = 0; n < N; n++) { col[n] = h[n]; flow[n] = 0; act[n] = 0; } awake = 0; loose = 0; S.moved = 0; S.start = S.volume(); S.prepare(); };
  // A tremor: the crust cracks and for a moment sand can't hold its usual slope.
  S.quake = () => { loose = 1; awake = 1; act.fill(20); for (let n = 0; n < N; n++) damp[n] *= .12; };
  function settle() { act.fill(4); awake = 1; for (let i = 0; i < 40; i++) S.step(true); }
  S.volume = () => { let v = 0; for (let j = 14; j < NZ - 26; j++) for (let i = 13; i < NX - 13; i++) { const n = j * NX + i; v += h[n] - floor[n]; } return v * A; };
  // One small step. Sand moves between a cell and its neighbours whenever the slope is too steep.
  const DI = [1, 0, 1, -1], DJ = [0, 1, 1, 1], DD = [CELL, CELL, CELL * 1.414, CELL * 1.414];
  S.step = quiet => {
    if (!awake) return; if (loose) { loose *= .986; if (loose < .04) loose = 0; } const rest = REST * (1 - .5 * loose), start = START * (1 - .5 * loose); let live = 0; flip++; const fx = flip & 1, fz = flip & 2; let mv = 0; const gx = cx(dig0.x), gz = cz(dig0.z), gr = (dig0.r / CELL * 1.25 + 3) ** 2;
    for (let q = 0; q < NZ; q++) { const j = fz ? NZ - 1 - q : q; for (let p = 0; p < NX; p++) {
      const i = fx ? NX - 1 - p : p, n = j * NX + i; if (!act[n]) continue; act[n]--; live = 1; let hn = h[n];
      for (let e = 0; e < 8; e++) { const s = e < 4 ? 1 : -1, di = DI[e & 3] * s, dj = DJ[e & 3] * s, a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= NX || b >= NZ) continue;
        const m = b * NX + a, d = hn - h[m], D = DD[e & 3], ad = d < 0 ? -d : d; if (ad <= rest * D) continue;
        const hi = d > 0 ? n : m, lo = d > 0 ? m : n; const w = damp[hi], limit = (w > .15 ? start + (WET - start) * w : flow[hi] > .02 ? rest : start) * D; if (ad <= limit) continue;
        let t = .17 * (ad - rest * D * .96); const av = h[hi] - floor[hi]; if (t > av) t = av; if (t <= 1e-5) continue;
        h[hi] -= t; h[lo] += t; hn = h[n]; const mix = Math.min(1, t / .07); col[lo] += (col[hi] - col[lo]) * mix; col[hi] = Math.min(col[hi], h[hi] + .25); damp[hi] *= .8; damp[lo] *= 1 - mix * .5;
        const f = Math.min(1, t * 26); if (f > flow[hi]) flow[hi] = f; if (f > flow[lo]) flow[lo] = f; act[hi] = act[lo] = 9; for (let y = -1; y < 2; y++) for (let x = -1; x < 2; x++) { const u = hi + y * NX + x; if (u >= 0 && u < N && act[u] < 5) act[u] = 5; }
        if ((i - gx) ** 2 + (j - gz) ** 2 > gr) { mv += t * D; if (t > .012 && S.spots.length < 90 && Math.random() < .05) S.spots.push(lo, d > 0 ? di : -di, d > 0 ? dj : -dj); } }
    } }
    S.moved += mv * A * 14; awake = live; S.dirty = true; if (quiet) { S.moved = 0; S.spots.length = 0; }
  };
  S.fade = dt => { const k = Math.exp(-dt * 5); if (S.dirty || awake) for (let n = 0; n < N; n++) if (flow[n]) { flow[n] *= k; if (flow[n] < .01) flow[n] = 0; } };
  S.at = (x, z) => { const a = Math.max(0, Math.min(NX - 1.001, cx(x))), b = Math.max(0, Math.min(NZ - 1.001, cz(z))), i = a | 0, j = b | 0, u = a - i, v = b - j, n = j * NX + i; return (h[n] * (1 - u) + h[n + 1] * u) * (1 - v) + (h[n + NX] * (1 - u) + h[n + NX + 1] * u) * v; };
  S.bed = (x, z) => floor[Math.max(0, Math.min(NZ - 1, Math.round(cz(z)))) * NX + Math.max(0, Math.min(NX - 1, Math.round(cx(x))))];
  const each = (x, z, rad, f) => { const a = cx(x), b = cz(z), R = rad / CELL; for (let j = Math.max(0, Math.ceil(b - R)); j <= Math.min(NZ - 1, b + R); j++) for (let i = Math.max(0, Math.ceil(a - R)); i <= Math.min(NX - 1, a + R); i++) { const q = ((i - a) ** 2 + (j - b) ** 2) / (R * R); if (q < 1) f(j * NX + i, 1 - q, i, j); } };
  // Take sand out under a round tool. Digs down the high side first. Returns how much came out and its average layer.
  S.dig = (x, z, rad, vol, deep = .75) => {
    const top = S.at(x, z), low = top - deep; let W = 0; each(x, z, rad, (n, w) => { const a = Math.min(h[n] - floor[n], h[n] - low); if (a > 0) W += w * Math.min(1.6, a); }); if (W < 1e-6) return { v: 0, c: 0 };
    const k = vol / (W * A); let got = 0, c = 0; each(x, z, rad, (n, w) => { const a = Math.min(h[n] - floor[n], h[n] - low); if (a <= 0) return; const t = Math.min(a, k * w * Math.min(1.6, a)); h[n] -= t; got += t; c += col[n] * t; col[n] = Math.min(col[n], h[n] + .06); damp[n] *= .97; act[n] = 9; });
    each(x, z, rad + CELL * 3, n => { if (act[n] < 6) act[n] = 6; }); awake = 1; S.dirty = true; return { v: got * A, c: got ? c / got : 0 };
  };
  // Push sand ahead of a brush or the edge of a scoop.
  S.push = (x, z, dx, dz, rad, amount) => { const d = Math.hypot(dx, dz) || 1, a = Math.round(dx / d * rad * 1.15 / CELL), b = Math.round(dz / d * rad * 1.15 / CELL); each(x, z, rad, (n, w, i, j) => { const u = i + a, v = j + b; if (u < 1 || v < 1 || u > NX - 2 || v > NZ - 2) return; const t = Math.min(h[n] - floor[n], amount * w); if (t <= 0) return; const m = v * NX + u; h[n] -= t; h[m] += t; col[m] += (col[n] - col[m]) * Math.min(1, t * 9); flow[m] = Math.max(flow[m], .35); act[n] = act[m] = 9; }); awake = 1; S.dirty = true; };
  S.pile = (x, z, rad, vol) => { let W = 0; each(x, z, rad, (n, w) => { W += w; }); each(x, z, rad, (n, w) => { h[n] += vol * w / W / A; act[n] = 9; }); awake = 1; S.dirty = true; };
  // Slopes, hollows and long shadows, ready for the graphics card.
  const TAN = .56;
  S.prepare = () => {
    for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) { const n = j * NX + i; if (!i) { sh[n] = h[n]; continue; } const m = n - 1, m2 = j < NZ - 1 ? m + NX : m, s = sh[m] * .62 + sh[m2] * .38 - CELL * 1.07 * TAN; sh[n] = s > h[n] ? s : h[n]; }
    for (let j = 0; j < NZ; j++) { const jl = j > 0 ? NX : 0, jr = j < NZ - 1 ? NX : 0, jw = j > 6 ? 6 * NX : 0, je = j < NZ - 7 ? 6 * NX : 0; for (let i = 0; i < NX; i++) {
      const n = j * NX + i, dx = (h[i < NX - 1 ? n + 1 : n] - h[i ? n - 1 : n]) / (2 * CELL), dz = (h[n + jr] - h[n - jl]) / (2 * CELL), l = 32767 / Math.sqrt(dx * dx + 1 + dz * dz), q = n * 4;
      nor[q] = -dx * l; nor[q + 1] = l; nor[q + 2] = -dz * l; const o = (h[i > 6 ? n - 6 : n] + h[i < NX - 7 ? n + 6 : n] + h[n - jw] + h[n + je]) * .25 - h[n];
      aux[q] = flow[n] * 255; aux[q + 1] = damp[n] * 255; aux[q + 2] = Math.min(255, Math.max(0, (sh[n] - h[n]) * 700)); aux[q + 3] = Math.min(255, Math.max(0, 90 + o * 300)); pos[n] = h[n]; } }
    S.dirty = false;
  };
  return S;
}
