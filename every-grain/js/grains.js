// The first minutes, under the microscope: a heap of single grains, each a small solid ball that rolls, stacks and falls in.
export const KINDS = [ // colour, worth, how common, shape
  { name: 'Quartz', c: '#b9d6ea', v: 1, w: 13, s: 2 }, { name: 'Rose quartz', c: '#ff8fa6', v: 1, w: 13, s: 1 }, { name: 'Amber', c: '#ff9a1c', v: 1, w: 17, s: 0 }, { name: 'Olivine', c: '#7fcb35', v: 1, w: 11, s: 0 }, { name: 'Coral', c: '#ff5f43', v: 1, w: 13, s: 1 },
  { name: 'Amethyst', c: '#9b4dff', v: 3, w: 9, s: 2 }, { name: 'Lapis', c: '#2f6bff', v: 3, w: 7, s: 0 }, { name: 'Tiny shell', c: '#ffd9b8', v: 4, w: 5, s: 4 }, { name: 'Garnet', c: '#e3063a', v: 8, w: 6, s: 3 }, { name: 'Star sand', c: '#ffe39a', v: 5, w: 3, s: 5, jewel: 1 }];
const SUM = KINDS.reduce((a, k) => a + k.w, 0), pick = () => { let r = Math.random() * SUM, i = 0; while ((r -= KINDS[i].w) > 0) i++; return i; };
export const COUNT = 340, BX = 5.1, BZ = 7.2;
export function makeGrains() {
  const P = Array.from({ length: COUNT }, () => { const p = { x: (Math.random() - .5) * 2 * BX, y: .5 + Math.random() * 5, z: (Math.random() - .5) * 2 * BZ, vx: 0, vy: 0, vz: 0, q: [0, 0, 0, 1], held: null, away: 0, grow: 1 }; born(p); const a = Math.random() * 6, b = Math.random() * 6; p.q = [Math.sin(a) * .7, Math.cos(b) * .5, Math.sin(b) * .5, .5]; norm(p.q); return p; });
  function born(p) { p.k = pick(); p.r = KINDS[p.k].s === 5 ? .4 : .42 + Math.random() * .16; p.held = null; }
  function norm(q) { const l = Math.hypot(...q) || 1; for (let i = 0; i < 4; i++) q[i] /= l; }
  const G = new Map(), key = (i, j, k) => (i + 20) * 4096 + (j + 4) * 64 + k + 20; let quiet = 0;
  const api = { P, hits: [], awake: () => quiet < 40, wake() { quiet = 0; },
    respawn(p) { born(p); p.x = (Math.random() - .5) * 1.8 * BX; p.z = (Math.random() - .5) * 1.7 * BZ; p.y = 5 + Math.random() * 2; p.vx = p.vz = 0; p.vy = -2; p.grow = 0; quiet = 0; },
    step(dt) {
      if (quiet > 40) return; const H = 3, h = dt / H; api.hits.length = 0; let fast = 0;
      for (let s = 0; s < H; s++) {
        G.clear(); for (const p of P) { if (p.away) continue; p.ox = p.x; p.oy = p.y; p.oz = p.z; if (p.held) { const t = p.held; p.x += (t.x - p.x) * Math.min(1, h * 26); p.y += (t.y - p.y) * Math.min(1, h * 26); p.z += (t.z - p.z) * Math.min(1, h * 26); } else { p.vy -= 26 * h; p.x += p.vx * h; p.y += p.vy * h; p.z += p.vz * h; } const c = key(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z)); let l = G.get(c); if (!l) G.set(c, l = []); l.push(p); }
        for (let it = 0; it < 2; it++) for (const p of P) { if (p.away) continue; const a = Math.floor(p.x), b = Math.floor(p.y), c = Math.floor(p.z);
          for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) { const l = G.get(key(a + i, b + j, c + k)); if (!l) continue; for (const o of l) { if (o === p || o.away) continue; const dx = p.x - o.x, dy = p.y - o.y, dz = p.z - o.z, R = (p.r + o.r) * .97, d2 = dx * dx + dy * dy + dz * dz; if (d2 >= R * R || d2 < 1e-9) continue; const d = Math.sqrt(d2), f = (R - d) / d * .5, wp = p.held ? 0 : o.held ? 2 : 1, wo = o.held ? 0 : p.held ? 2 : 1; p.x += dx * f * wp; p.y += dy * f * wp; p.z += dz * f * wp; o.x -= dx * f * wo; o.y -= dy * f * wo; o.z -= dz * f * wo; p.touch = o.touch = 1; const imp = Math.abs((p.vx - o.vx) * dx + (p.vy - o.vy) * dy + (p.vz - o.vz) * dz) / d; if (it === 0 && s === 0 && imp > 2.4 && api.hits.length < 5) api.hits.push({ v: imp, x: p.x, r: p.r }); } }
          if (p.held) continue; if (p.y < p.r) { p.y = p.r; p.touch = 1; } if (p.x < -BX) p.x = -BX; if (p.x > BX) p.x = BX; if (p.z < -BZ) p.z = -BZ; if (p.z > BZ) p.z = BZ; }
        for (const p of P) { if (p.away) continue; let vx = (p.x - p.ox) / h, vy = (p.y - p.oy) / h, vz = (p.z - p.oz) / h; const m = p.touch && !p.held ? Math.exp(-h * 9) : 1; vx *= m; vz *= m; if (p.touch) vy *= Math.exp(-h * 5); const sp = Math.hypot(vx, vy, vz); if (sp > 14) { vx *= 14 / sp; vy *= 14 / sp; vz *= 14 / sp; } if (p.touch && sp < .12 && !p.held) { p.x = p.ox; p.y = p.oy; p.z = p.oz; vx = vy = vz = 0; } else fast = Math.max(fast, sp);
          p.vx = vx; p.vy = vy; p.vz = vz; p.touch = 0; const w = Math.hypot(vx, vz); if (w > .05) { const a = Math.min(.5, w * h / p.r) / 2, S = Math.sin(a) / w, C = Math.cos(a), ax = vz * S, az = -vx * S, [x, y, z, q] = p.q; p.q[0] = C * x + ax * q - az * y; p.q[1] = C * y + az * x - ax * z; p.q[2] = C * z + az * q + ax * y; p.q[3] = C * q - ax * x - az * z; norm(p.q); } if (p.grow < 1) p.grow = Math.min(1, p.grow + h * 5); }
      }
      quiet = fast < .25 ? quiet + 1 : 0;
    } };
  for (let i = 0; i < 260; i++) api.step(1 / 60); quiet = 0; return api;
}
