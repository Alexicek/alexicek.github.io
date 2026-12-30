// The table: carved 3D tiles, lamplight, and the light effects drawn over them.
import * as T from '../vendor/three.js';
const TW = .966, TH = 1.296, TD = .74, PX = 1, PY = 1.33;            // tile size, and spacing on the table
const ease = { out: t => 1 - (1 - t) ** 3, inOut: t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2, back: t => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2 };
export async function makeScene(canvas, over, opts) {
  const gl = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.02; gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap; gl.shadowMap.autoUpdate = false;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(20, 1, 1, 200), fx = over.getContext('2d');
  // a dark room with a paper lantern, for the reflections
  const room = new T.Scene(); room.background = new T.Color(0x0b0806);
  for (const [c, i, w, h, x, y, z] of [[0xffc37a, 14, 5, 3, -7, 8, 7], [0xffe2b8, 5, 2, 7, 9, 2, 6], [0x86a8c8, 1.6, 9, 3, 2, -9, 6], [0xffa050, 9, 1.4, 1.4, 3, 9, 5], [0x6b4a2c, 1, 20, 20, 0, 0, 14]]) { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m); }
  scene.environment = new T.PMREMGenerator(gl).fromScene(room, .03).texture; scene.environmentIntensity = 1;
  const key = new T.DirectionalLight(0xffd9a6, 2.2); key.position.set(-6, 8, 17); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -6, right: 6, top: 7, bottom: -7, near: 1, far: 40 }); key.shadow.radius = 3.5; key.shadow.bias = -.0005; key.shadow.normalBias = .02;
  const fill = new T.DirectionalLight(0xffc890, 1.05); fill.position.set(3, -12, 9); scene.add(key, fill);
  const floor = new T.Mesh(new T.PlaneGeometry(60, 60), new T.ShadowMaterial({ opacity: .8 })); floor.receiveShadow = true; scene.add(floor);

  const tex = (u, srgb) => new T.TextureLoader().loadAsync(u).then(t => { t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy()); if (srgb) t.colorSpace = T.SRGBColorSpace; return t; });
  const [faces, carve] = await Promise.all([tex('data/faces.webp', 1), tex('data/carve.webp')]);
  const mats = [1, .56].map(k => { const c = new T.Color(k, k, k * .98); return { face: new T.MeshPhysicalMaterial({ map: faces, normalMap: carve, normalScale: new T.Vector2(1.1, 1.1), color: c, roughness: .4, clearcoat: .45, clearcoatRoughness: .18 }), body: new T.MeshPhysicalMaterial({ vertexColors: true, color: c, roughness: .3, clearcoat: .6, clearcoatRoughness: .15 }) }; });
  // One shape per face: bone front, jade back, sharing two materials
  const front = new T.RoundedBoxGeometry(TW, TH, TD * .62, 4, .09).toNonIndexed(), rear = new T.RoundedBoxGeometry(TW, TH, TD * .44, 4, .09).toNonIndexed(); front.translate(0, 0, TD * .69); rear.translate(0, 0, TD * .22);
  const bone = new T.Color(0xe6d5b3), jade = new T.Color(0x157a52), shapes = {};
  function shape(f) {
    if (shapes[f]) return shapes[f];
    const nf = front.attributes.position.count, nr = rear.attributes.position.count, side = nf / 6, order = [[front, 4 * side, side], [front, 0, 4 * side], [front, 5 * side, side], [rear, 0, nr]], n = nf + nr, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3); let o = 0;
    for (const [g, s, c] of order) { pos.set(g.attributes.position.array.subarray(s * 3, (s + c) * 3), o * 3); nor.set(g.attributes.normal.array.subarray(s * 3, (s + c) * 3), o * 3); const q = g === front ? bone : jade; for (let i = 0; i < c; i++) q.toArray(col, (o + i) * 3); o += c; }
    const cx = f % 7, cy = Math.floor(f / 7); for (let i = 0; i < side; i++) { const u = pos[i * 3] / TW + .5, v = pos[i * 3 + 1] / TH + .5; uv[i * 2] = (cx + .004 + u * .992) / 7; uv[i * 2 + 1] = 1 - (cy + 1 - (.003 + v * .994)) / 5; }
    const g = new T.BufferGeometry(); for (const [k, a, s] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(k, new T.BufferAttribute(a, s)); g.addGroup(0, side, 0); g.addGroup(side, n - side, 1); return shapes[f] = g;
  }
  const c2 = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); return c; };
  const rimTex = new T.CanvasTexture(c2(160, 208, x => { for (let i = 12; i > 0; i--) { x.strokeStyle = `rgba(255,${190 + (12 - i) * 5},${90 + (12 - i) * 11},${.045 + (12 - i) * .012})`; x.lineWidth = i * 1.9; x.beginPath(); x.roundRect(17, 17, 126, 174, 15); x.stroke(); } })); rimTex.colorSpace = T.SRGBColorSpace;
  const rimGeo = new T.PlaneGeometry(TW * 1.27, TH * 1.195);

  const tiles = []; let W = 0, H = 0, dpr = 1, dirty = true, area = null, anims = [], origin = [0, 0], shadowDirty = true;
  const place = ([x, y, z]) => new T.Vector3((x + 1 - origin[0]) * PX / 2, -(y + 1 - origin[1]) * PY / 2, z * TD);
  function bounds(P) { const X = P.map(p => p[0]), Y = P.map(p => p[1]); return [Math.min(...X), Math.max(...X) + 2, Math.min(...Y), Math.max(...Y) + 2, Math.max(...P.map(p => p[2])) + 1]; }
  let box = [0, 12, 0, 12, 3];
  function fit() {
    if (!area || !W) return; cam.aspect = W / H; const v = new T.Vector3(), tilt = opts.tilt ?? .24, [x0, x1, y0, y1, zz] = box, w = (x1 - x0) * PX / 4, h = (y1 - y0) * PY / 4;
    let lo = 3, hi = 120, cy = 0, sx = 0; cam.clearViewOffset();
    for (let k = 0; k < 26; k++) { const d = (lo + hi) / 2; cam.position.set(0, -Math.sin(tilt) * d, Math.cos(tilt) * d); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); let a = 1e9, b = -1e9, c = 1e9, e = -1e9; for (const X of [-w, w]) for (const Y of [-h, h]) for (const Z of [0, zz * TD]) { v.set(X, Y, Z).project(cam); const px = (v.x + 1) * W / 2, py = (1 - v.y) * H / 2; a = Math.min(a, px); b = Math.max(b, px); c = Math.min(c, py); e = Math.max(e, py); } cy = (c + e) / 2; if (b - a > area.w - 12 || e - c > area.h - 8) lo = d; else hi = d; }
    cam.setViewOffset(W, H, sx, cy - (area.y + area.h / 2), W, H); cam.updateProjectionMatrix(); dirty = true;
  }
  function resize(a) { const r = canvas.getBoundingClientRect(); W = r.width; H = r.height; area = a; dpr = Math.min(devicePixelRatio || 1, opts.low ? 1.5 : 2.5); gl.setPixelRatio(dpr); gl.setSize(W, H, false); over.width = W * dpr; over.height = H * dpr; fit(); }
  const screen = v => { const p = v.clone().project(cam); return [(p.x + 1) * W / 2, (1 - p.y) * H / 2]; };

  const run = (ms, f, done, delay = 0) => { const a = { t: -delay, ms, f, done }; anims.push(a); return a; };
  function setMat(t, dim) { if (t.dim === dim) return; t.dim = dim; t.mesh.material = [mats[dim].face, mats[dim].body]; dirty = true; }
  function drop(t) { scene.remove(t.mesh); t.gone = true; }
  // Put a whole board on the table. how: 'deal' rains the tiles in, 'cut' just shows them
  function show(P, face, on, how = 'cut') {
    for (const t of tiles) if (t && !t.gone) drop(t); tiles.length = 0; anims = [];
    box = bounds(P); origin = [(box[0] + box[1]) / 2, (box[2] + box[3]) / 2]; fit();
    P.forEach((p, i) => { if (!on[i]) { tiles[i] = null; return; }
      const mesh = new T.Mesh(shape(face[i]), [mats[0].face, mats[0].body]); mesh.castShadow = mesh.receiveShadow = true; const home = place(p); mesh.position.copy(home); mesh.userData.i = i;
      const rim = new T.Mesh(rimGeo, new T.MeshBasicMaterial({ map: rimTex, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false })); rim.position.z = TD + .012; rim.visible = false; rim.raycast = () => {}; mesh.add(rim); scene.add(mesh); tiles[i] = { mesh, rim, home, lift: 0, glow: 0, dim: 0 };
      if (how === 'deal' && !opts.calm) { const d = p[2] * 170 + (p[0] + p[1]) * 16 + (i * 37 % 60), far = home.clone().add(new T.Vector3(0, 0, 5)), rz = (i * 53 % 17 - 8) / 14; mesh.visible = false; run(300, k => { mesh.visible = true; const e = k < .72 ? (k / .72) ** 2 : 1, b = k < .72 ? 0 : Math.sin((k - .72) / .28 * Math.PI) * .06; mesh.position.lerpVectors(far, home, e); mesh.position.z += b; mesh.rotation.z = rz * (1 - e); }, () => { mesh.position.copy(home); mesh.rotation.z = 0; }, d); }
    }); dirty = shadowDirty = true; return how === 'deal' && !opts.calm ? Math.max(...P.map(p => p[2] * 170 + (p[0] + p[1]) * 16)) + 360 : 0;
  }
  const lift = (i, up) => { const t = tiles[i]; if (!t || t.gone) return; const from = t.lift, to = up ? .34 : 0; run(up ? 130 : 150, k => { t.lift = from + (to - from) * (up ? ease.back(k) : ease.out(k)); if (!t.busy) { t.mesh.position.z = t.home.z + t.lift; t.mesh.rotation.x = -t.lift * .3; } }); };
  const rim = (i, to, ms = 160) => { const t = tiles[i]; if (!t || t.gone || t.want === to) return; t.want = to; const from = t.glow; run(ms, k => { if (t.gone) { t.rim.visible = false; return; } t.glow = from + (to - from) * k; t.rim.material.opacity = t.glow; t.rim.visible = t.glow > .01; }); };
  const nope = i => { const t = tiles[i]; if (!t) return; run(230, k => { t.mesh.position.x = t.home.x + Math.sin(k * Math.PI * 5) * .045 * (1 - k); }, () => { t.mesh.position.x = t.home.x; }); };

  // Two tiles rise, meet with a knock, and turn to light
  function join(i, j, { impact, power = 1 }) {
    const a = tiles[i], b = tiles[j]; if (!a || !b) return; a.busy = b.busy = true; tiles[i] = tiles[j] = null; a.gone = b.gone = true; setMat(a, 0); setMat(b, 0);
    a.rim.visible = b.rim.visible = false; const A = a.mesh.position.clone(), B = b.mesh.position.clone(), top = box[4] * TD + 1.1, mid = A.clone().add(B).multiplyScalar(.5); mid.z = top; mid.x = Math.max(-2, Math.min(2, mid.x));
    const s = A.x <= B.x ? -1 : 1, goA = mid.clone().add(new T.Vector3(s * TW * .505, 0, 0)), goB = mid.clone().add(new T.Vector3(-s * TW * .505, 0, 0)), move = opts.calm ? 1 : 235; let hit = false;
    run(move, k => { const e = ease.inOut(k), z = Math.sin(Math.min(1, k * 1.15) * Math.PI / 2); for (const [m, F, G, d] of [[a.mesh, A, goA, s], [b.mesh, B, goB, -s]]) { m.position.set(F.x + (G.x - F.x) * e, F.y + (G.y - F.y) * e, F.z + (G.z - F.z) * z); m.rotation.set(-.12 * (1 - k), d * -.35 * Math.sin(k * Math.PI), 0); } }, () => {
      if (!hit) { hit = true; const p = screen(mid); burst(p, power); impact?.(p); } const n = opts.calm ? 120 : 300;
      run(n, k => { const r = k < .22 ? Math.sin(k / .22 * Math.PI) * .035 : 0, q = k < .3 ? 1 : 1 - ease.inOut((k - .3) / .7); a.mesh.position.x = goA.x + s * r; b.mesh.position.x = goB.x - s * r; for (const m of [a.mesh, b.mesh]) { m.scale.setScalar(Math.max(.001, q)); m.position.z = top + (1 - q) * .6; } }, () => { scene.remove(a.mesh); scene.remove(b.mesh); });
    });
  }

  // ---- light: gold leaf, the thread, beads and flames. All on one flat canvas above the table.
  const dot = c2(64, 64, x => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,246,214,1)'); g.addColorStop(.18, 'rgba(255,214,120,.85)'); g.addColorStop(.5, 'rgba(255,150,50,.22)'); g.addColorStop(1, 'rgba(255,120,20,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
  const leaf = [0, 1, 2, 3].map(n => c2(28, 28, x => { const g = x.createLinearGradient(0, 0, 28, 28); g.addColorStop(0, '#fff3c0'); g.addColorStop(.4, '#e9b44a'); g.addColorStop(1, '#7c4a10'); x.fillStyle = g; x.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283, r = 6 + ((n * 31 + i * 47) % 8); x.lineTo(14 + Math.cos(a) * r, 14 + Math.sin(a) * r); } x.fill(); }));
  let bits = [], cords = [], rings = [];
  function burst(p, power) { if (opts.calm) return; rings.push({ p, t: 0, s: 38 + 16 * power }); const n = Math.min(26, 6 + power * 4); for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = 50 + Math.random() * 130; bits.push({ x: p[0], y: p[1], vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, a: Math.random() * 6, w: (Math.random() - .5) * 9, s: 3 + Math.random() * 5, t: 0, life: .7 + Math.random() * .7, k: i % 4, f: Math.random() * 6 }); } }
  const cord = (a, b, o = {}) => cords.push({ a, b, t: 0, ms: o.ms || 620, w: o.w || 1, bow: o.bow ?? (Math.random() - .5) * 90, done: o.done, hit: false });
  const along = (c, k) => { const mx = (c.a[0] + c.b[0]) / 2 + c.bow, my = (c.a[1] + c.b[1]) / 2 - Math.abs(c.bow) * .5; return [(1 - k) ** 2 * c.a[0] + 2 * (1 - k) * k * mx + k * k * c.b[0], (1 - k) ** 2 * c.a[1] + 2 * (1 - k) * k * my + k * k * c.b[1]]; };
  const strand = { beads: 0, x0: 0, x1: 0, y: 0, snap: 0, show: false, pop: 0 }, flames = { n: 3, lit: [1, 1, 1], x: 0, y: 0, show: false };
  const beadAt = i => { const n = Math.max(8, strand.beads + 1), k = (i + 1) / (n + 1); return [strand.x0 + (strand.x1 - strand.x0) * k, strand.y + Math.sin(k * Math.PI) * 9]; };
  let time = 0, idle = 0, fps = [];
  function drawOver(dt) {
    fx.setTransform(dpr, 0, 0, dpr, 0, 0); fx.clearRect(0, 0, W, H);
    if (strand.show) { fx.strokeStyle = 'rgba(190,150,88,.75)'; fx.lineWidth = 1.4; fx.beginPath(); fx.moveTo(strand.x0, strand.y); fx.quadraticCurveTo((strand.x0 + strand.x1) / 2, strand.y + 18, strand.x1, strand.y); fx.stroke(); }
    fx.globalCompositeOperation = 'lighter';
    if (strand.show) { strand.pop = Math.max(0, strand.pop - dt * 3); for (let i = 0; i < strand.beads; i++) { const [x, y] = beadAt(i), last = i === strand.beads - 1, r = 15 + Math.sin(time * 2.2 + i * 1.3) * 1.2 + (last ? strand.pop * 16 : 0) + Math.min(6, strand.beads * .6); fx.drawImage(dot, x - r, y - r, r * 2, r * 2); } }
    if (flames.show) for (let i = 0; i < 3; i++) { const x = flames.x + i * 19, y = flames.y, l = flames.lit[i] += ((i < flames.n ? 1 : 0) - flames.lit[i]) * Math.min(1, dt * 4); if (l < .03) continue; const s = Math.sin(time * 9 + i * 2) * .6 + Math.sin(time * 5.3 + i) * .7; fx.globalAlpha = l; fx.drawImage(dot, x - 15, y - 17, 30, 30); fx.fillStyle = '#ffdf96'; fx.beginPath(); fx.moveTo(x + s, y - 11 * l); fx.quadraticCurveTo(x + 5, y - 1, x, y + 3); fx.quadraticCurveTo(x - 5, y - 1, x + s, y - 11 * l); fx.fill(); fx.globalAlpha = 1; }
    for (const r of rings) { r.t += dt * 3.2; const k = Math.min(1, r.t), s = r.s * (1 + k * 1.3); fx.globalAlpha = (1 - k) ** 1.5; fx.drawImage(dot, r.p[0] - s, r.p[1] - s, s * 2, s * 2); } fx.globalAlpha = 1; rings = rings.filter(r => r.t < 1);
    for (const c of cords) { c.t += dt * 1000 / c.ms; const h = Math.min(1, c.t * 1.7), t0 = Math.max(0, (c.t - .42) / .58); if (h >= 1 && !c.hit) { c.hit = true; c.done?.(); } fx.lineCap = 'round'; for (const [w, col] of [[9, 'rgba(255,150,40,.14)'], [4, 'rgba(255,190,90,.4)'], [1.6, 'rgba(255,244,205,.95)']]) { fx.strokeStyle = col; fx.lineWidth = w * c.w; fx.beginPath(); for (let i = 0; i <= 18; i++) fx.lineTo(...along(c, t0 + (h - t0) * i / 18)); fx.stroke(); } const p = along(c, h); if (h < 1) fx.drawImage(dot, p[0] - 16, p[1] - 16, 32, 32); } cords = cords.filter(c => c.t < 1);
    fx.globalCompositeOperation = 'source-over';
    for (const b of bits) { b.t += dt; b.vy += 210 * dt; b.vx *= 1 - 1.6 * dt; b.vy *= 1 - 1.2 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.w * dt; const k = b.t / b.life; if (k >= 1) continue; fx.save(); fx.translate(b.x, b.y); fx.rotate(b.a); fx.scale(1, .25 + .75 * Math.abs(Math.sin(b.f + b.t * 9))); fx.globalAlpha = k > .6 ? (1 - k) / .4 : 1; fx.drawImage(leaf[b.k], -b.s, -b.s, b.s * 2, b.s * 2); fx.restore(); } bits = bits.filter(b => b.t < b.life);
  }
  let prev = 0;
  function frame(now) {
    requestAnimationFrame(frame); const dt = Math.min(.05, (now - prev) / 1000 || 0); prev = now; if (document.hidden) return; time += dt;
    if (anims.length) { const live = anims; anims = []; for (const a of live) { a.t += dt * 1000; if (a.t < 0) { anims.push(a); continue; } const k = Math.min(1, a.t / a.ms); a.f(k); if (k < 1) anims.push(a); else a.done?.(); } dirty = shadowDirty = true; }
    if (dirty) { gl.shadowMap.needsUpdate = shadowDirty; gl.render(scene, cam); dirty = shadowDirty = false; fps.push(dt); if (fps.length > 240) fps.shift(); }
    const busy = bits.length || cords.length || rings.length || strand.pop; idle += dt; if (busy || idle > .05) { drawOver(busy ? dt : idle); idle = 0; }
  }
  requestAnimationFrame(frame);

  const ray = new T.Raycaster(), v2 = new T.Vector2();
  function pick(x, y) {
    const list = tiles.filter(Boolean).map(t => t.mesh), at = (a, b) => { v2.set(a / W * 2 - 1, 1 - b / H * 2); ray.setFromCamera(v2, cam); const h = ray.intersectObjects(list, false)[0]; return h ? h.object.userData.i : -1; };
    let i = at(x, y); for (let k = 0; i < 0 && k < 8; k++) i = at(x + Math.cos(k * .785) * 13, y + Math.sin(k * .785) * 13); return i;
  }
  return { show, lift, rim, nope, join, cord, burst, resize, pick, strand, flames, beadAt, run, setDim: (i, d) => tiles[i] && setMat(tiles[i], d ? 1 : 0), where: i => tiles[i] && screen(tiles[i].mesh.position.clone().add(new T.Vector3(0, 0, TD))), has: i => !!tiles[i], redraw: () => { dirty = shadowDirty = true; }, stats: () => ({ calls: gl.info.render.calls, tris: gl.info.render.triangles, ms: 1000 * fps.reduce((a, b) => a + b, 0) / (fps.length || 1) }) };
}
