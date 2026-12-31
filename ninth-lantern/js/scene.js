// The table: carved marble tiles that are real rigid bodies, lamplight, and the light drawn over them.
import * as T from '../vendor/three.js?v=3';
import RAPIER from '../vendor/rapier.js?v=3';
const TW = .966, TH = 1.296, TD = .84, PX = 1, PY = 1.33;            // tile size, and spacing on the table
const ease = { out: t => 1 - (1 - t) ** 3, inOut: t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2, back: t => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2 };
const G = 46, STEP = 1 / 120, TRAY = { w: 5.3, d: 1.66, gap: .22, keep: 5 };       // gravity is strong so stone feels heavy
export async function makeScene(canvas, over, opts) {
  await RAPIER.init({});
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
  const [faces, carve, ink] = await Promise.all([tex('data/faces.webp?v=3', 1), tex('data/carve.webp?v=3'), new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = 'data/ink.webp?v=3'; })]);
  const mats = [1, .6].map(k => { const c = new T.Color(k, k * 1.01, k * 1.06); return { face: new T.MeshPhysicalMaterial({ map: faces, normalMap: carve, normalScale: new T.Vector2(.85, .85), color: c, roughness: .42, clearcoat: .6, clearcoatRoughness: .1 }), body: new T.MeshPhysicalMaterial({ vertexColors: true, color: c, roughness: .2, clearcoat: .9, clearcoatRoughness: .07 }) }; });
  // One shape per face: bone front, jade back, sharing two materials
  const front = new T.RoundedBoxGeometry(TW, TH, TD * .62, 4, .09), rear = new T.RoundedBoxGeometry(TW, TH, TD * .44, 4, .09); front.translate(0, 0, TD * .19); rear.translate(0, 0, -TD * .28);
  const bone = new T.Color(0xe9e2d3), jade = new T.Color(0x157a52), onyx = new T.Color(0x0c0b0b), shapes = {};
  function shape(f) {
    if (shapes[f]) return shapes[f];
    const nf = front.attributes.position.count, nr = rear.attributes.position.count, side = nf / 6, order = [[front, 4 * side, side], [front, 0, 4 * side], [front, 5 * side, side], [rear, 0, nr]], n = nf + nr, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3); let o = 0;
    for (const [g, s, c] of order) { pos.set(g.attributes.position.array.subarray(s * 3, (s + c) * 3), o * 3); nor.set(g.attributes.normal.array.subarray(s * 3, (s + c) * 3), o * 3); const q = g === front ? bone : opts.black ? onyx : jade; for (let i = 0; i < c; i++) q.toArray(col, (o + i) * 3); o += c; }
    const cx = f % 7, cy = Math.floor(f / 7); for (let i = 0; i < side; i++) { const u = pos[i * 3] / TW + .5, v = pos[i * 3 + 1] / TH + .5; uv[i * 2] = (cx + .004 + u * .992) / 7; uv[i * 2 + 1] = 1 - (cy + 1 - (.003 + v * .994)) / 5; }
    const g = new T.BufferGeometry(); for (const [k, a, s] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(k, new T.BufferAttribute(a, s)); g.addGroup(0, side, 0); g.addGroup(side, n - side, 1); return shapes[f] = g;
  }
  function setBacks() { const q = opts.black ? onyx : jade, nf = front.attributes.position.count; for (const g of Object.values(shapes)) { const c = g.attributes.color; for (let i = nf; i < c.count; i++) q.toArray(c.array, i * 3); c.needsUpdate = true; } dirty = true; }
  const c2 = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); return c; };
  const rimTex = new T.CanvasTexture(c2(160, 208, x => { for (let i = 12; i > 0; i--) { x.strokeStyle = `rgba(255,${190 + (12 - i) * 5},${90 + (12 - i) * 11},${.045 + (12 - i) * .012})`; x.lineWidth = i * 1.9; x.beginPath(); x.roundRect(17, 17, 126, 174, 15); x.stroke(); } })); rimTex.colorSpace = T.SRGBColorSpace;
  // Special stones: gold, jade, ember and night. Each is painted once per face, then kept.
  const STONE = { 1: { base: '#f0b445', ink: '#241102', side: 0xe9a93a, metal: 1, rough: .3 }, 2: { base: '#2f9c74', ink: '#ffe3a0', side: 0x23855f, metal: 0, rough: .2 }, 3: { base: '#1b1412', ink: '#ff8a2a', side: 0x1a1211, metal: 0, rough: .55, hot: true }, 4: { base: '#101014', ink: '#e9c98a', side: 0x0d0d11, metal: 0, rough: .16 } }, stones = {};
  function special(k, f, blank) {
    const id = k + ':' + (blank ? 'x' : f); if (stones[id]) return stones[id]; const q = STONE[k], w = 288, h = 384, cx = f % 7, cy = Math.floor(f / 7), rnd = (n => () => (n = n * 16807 % 2147483647) / 2147483647)(f * 37 + k * 911 + 5);
    const mark = (col, blur) => c2(w, h, x => { if (blur) { x.shadowColor = col; x.shadowBlur = blur; } if (blank) { x.fillStyle = col; x.beginPath(); x.arc(w / 2, h / 2, 54, .9, 5.4); x.arc(w / 2 + 26, h / 2, 44, 5.1, 1.2, true); x.fill(); } else { x.shadowBlur = 0; x.drawImage(ink, cx * w, cy * h, w, h, 0, 0, w, h); const d = x.getImageData(0, 0, w, h), a = d.data; for (let i = 0; i < a.length; i += 4) { const l = (a[i] * .3 + a[i + 1] * .59 + a[i + 2] * .11) / 255; a[i + 3] *= Math.max(0, Math.min(1, (.86 - l) / .3)); } x.putImageData(d, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, w, h); } });
    const cracks = x => { for (let i = 0; i < 7; i++) { let a = rnd() * w, b = rnd() * h, t = rnd() * 6.3; x.beginPath(); x.moveTo(a, b); for (let j = 0; j < 9; j++) { t += (rnd() - .5) * 1.5; a += Math.cos(t) * 21; b += Math.sin(t) * 21; x.lineTo(a, b); } x.stroke(); } };
    const face = c2(w, h, x => { x.fillStyle = q.base; x.fillRect(0, 0, w, h); for (let i = 0; i < 34; i++) { const a = rnd() * w, b = rnd() * h, z = 24 + rnd() * 90, g = x.createRadialGradient(a, b, 0, a, b, z); g.addColorStop(0, rnd() > .5 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.13)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); } if (k === 2) { x.strokeStyle = 'rgba(190,255,215,.16)'; x.lineWidth = 3; cracks(x); } if (k === 4) { x.strokeStyle = 'rgba(233,201,138,.2)'; x.lineWidth = 1.5; cracks(x); } x.drawImage(mark(q.ink), 0, 0); });
    const wrap = (c, srgb) => { const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = 1000; t.repeat.set(7, 5); t.offset.set(-cx, -(4 - cy)); t.anisotropy = 4; return t; };
    const map = wrap(face, 1), glow = q.hot ? wrap(c2(w, h, x => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.strokeStyle = '#7a1c02'; x.lineWidth = 7; cracks(x); x.drawImage(mark('#ff7a1c'), 0, 0); }), 1) : null;
    return stones[id] = [1, .62].map(d => { const c = new T.Color(d, d, d); return [new T.MeshPhysicalMaterial({ map, color: c, normalMap: blank ? null : carve, normalScale: new T.Vector2(.8, .8), metalness: q.metal, roughness: q.rough, clearcoat: .7, clearcoatRoughness: .1, ...(glow ? { emissive: 0xffffff, emissiveMap: glow, emissiveIntensity: d === 1 ? 1.5 : .7 } : {}) }), new T.MeshPhysicalMaterial({ color: new T.Color(q.side).multiplyScalar(d), metalness: q.metal, roughness: q.rough * .8, clearcoat: .8, clearcoatRoughness: .08 })]; });
  }
  const rimGeo = new T.PlaneGeometry(TW * 1.27, TH * 1.195);

  const tiles = []; let W = 0, H = 0, dpr = 1, dirty = true, area = null, anims = [], origin = [0, 0], shadowDirty = true, trayY = -6;
  const place = ([x, y, z]) => new T.Vector3((x + 1 - origin[0]) * PX / 2, -(y + 1 - origin[1]) * PY / 2, z * TD + TD / 2);
  function bounds(P) { const X = P.map(p => p[0]), Y = P.map(p => p[1]); return [Math.min(...X), Math.max(...X) + 2, Math.min(...Y), Math.max(...Y) + 2, Math.max(...P.map(p => p[2])) + 1]; }
  let box = [0, 12, 0, 12, 3];
  function fit() {
    if (!area || !W) return; cam.aspect = W / H; const v = new T.Vector3(), tilt = opts.tilt ?? .24, [x0, x1, y0, y1, zz] = box, w = Math.max(opts.tray ? TRAY.w / 2 + .1 : 0, (x1 - x0) * PX / 4), h = (y1 - y0) * PY / 4, low = opts.tray ? trayY - TRAY.d / 2 - .2 : -h;
    let lo = 3, hi = 120, cy = 0, sx = 0; cam.clearViewOffset();
    for (let k = 0; k < 26; k++) { const d = (lo + hi) / 2; cam.position.set(0, -Math.sin(tilt) * d, Math.cos(tilt) * d); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); let a = 1e9, b = -1e9, c = 1e9, e = -1e9; for (const X of [-w, w]) for (const [Y, Z] of [[low, 0], [low, .5], [-h, zz * TD], [h, 0], [h, zz * TD]]) { v.set(X, Y, Z).project(cam); const px = (v.x + 1) * W / 2, py = (1 - v.y) * H / 2; a = Math.min(a, px); b = Math.max(b, px); c = Math.min(c, py); e = Math.max(e, py); } cy = (c + e) / 2; if (b - a > area.w - 8 || e - c > area.h - 4) lo = d; else hi = d; }
    cam.setViewOffset(W, H, sx, cy - (area.y + area.h / 2), W, H); cam.updateProjectionMatrix(); dirty = true;
  }
  function resize(a) { const r = canvas.getBoundingClientRect(); W = r.width; H = r.height; area = a; dpr = Math.min(devicePixelRatio || 1, opts.low ? 1.5 : 2.5); gl.setPixelRatio(dpr); gl.setSize(W, H, false); over.width = W * dpr; over.height = H * dpr; fit(); }
  const screen = v => { const p = v.clone().project(cam); return [(p.x + 1) * W / 2, (1 - p.y) * H / 2]; };

  const run = (ms, f, done, delay = 0) => { const a = { t: -delay, ms, f, done }; anims.push(a); return a; };
  function setMat(t, dim) { if (t.dim === dim) return; t.dim = dim; t.mesh.material = coat(t, dim); dirty = true; }
  const coat = (t, d) => t.stone ? special(t.stone, t.face, t.blank)[d] : [mats[d].face, mats[d].body];

  // ---- physics. Every tile is a rounded marble block with mass, friction and a little bounce.
  const world = new RAPIER.World({ x: 0, y: 0, z: -G }), events = new RAPIER.EventQueue(true); world.timestep = STEP;
  const BOARD = 1, LOOSE = 2, TABLE = 4, WALL = 8, group = (a, b) => (a << 16) | b, byCollider = new Map(); let live = [], loose = [];
  const fixed = (hx, hy, hz, x, y, z, g) => { const c = world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setFriction(.5).setRestitution(.18).setCollisionGroups(group(g, 0xffff))); byCollider.set(c.handle, { table: true }); return c; };
  fixed(40, 40, 1, 0, 0, -1, TABLE);
  // the tray: a shallow trough of black marble that collects your pairs
  const tray = new T.Group(), black = new T.MeshPhysicalMaterial({ color: 0x0b0a0a, roughness: .5, clearcoat: .5, clearcoatRoughness: .25 }), walls = [];
  for (const [w, d, h, x, y] of [[TRAY.w, .16, .44, 0, TRAY.d / 2], [TRAY.w, .16, .34, 0, -TRAY.d / 2], [.16, TRAY.d + .16, .4, TRAY.w / 2, 0], [.16, TRAY.d + .16, .4, -TRAY.w / 2, 0]]) { const m = new T.Mesh(new T.RoundedBoxGeometry(w, d, h, 3, .06), black); m.position.set(x, y, h / 2); m.castShadow = m.receiveShadow = true; tray.add(m); walls.push([w, d, x, y]); }
  { const m = new T.Mesh(new T.PlaneGeometry(TRAY.w, TRAY.d), new T.MeshStandardMaterial({ color: 0x120f0d, roughness: .95, envMapIntensity: .35 })); m.position.z = .012; m.receiveShadow = true; tray.add(m); } scene.add(tray); tray.visible = false; let wallCols = [];
  function setTray() { trayY = -(box[3] - box[2]) * PY / 4 - TRAY.gap - TRAY.d / 2; tray.position.y = trayY; tray.visible = !!opts.tray; for (const c of wallCols) { byCollider.delete(c.handle); world.removeCollider(c, false); } wallCols = !opts.tray ? [] : walls.map(([w, d, x, y]) => fixed(w / 2, d / 2, 2.5, x, trayY + y, 2.5, WALL)); }
  function solid(t, p) {
    const r = .07, b = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setCcdEnabled(true).setLinearDamping(.25).setAngularDamping(.7));
    t.col = world.createCollider(RAPIER.ColliderDesc.roundCuboid(TW / 2 - r, TH / 2 - r, TD / 2 - r, r).setDensity(2.7).setFriction(.38).setRestitution(.2).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS).setCollisionGroups(group(BOARD, BOARD | TABLE)), b); t.body = b; t.v = [0, 0, 0]; byCollider.set(t.col.handle, t); live.push(t);
  }
  function drop(t) { if (t.body) { byCollider.delete(t.col.handle); world.removeRigidBody(t.body); t.body = null; } scene.remove(t.mesh); t.gone = true; live = live.filter(q => q !== t); loose = loose.filter(q => q !== t); }
  const q0 = new T.Quaternion(), q1 = new T.Quaternion(), e0 = new T.Euler(), v0 = new T.Vector3();
  const mix = (a, b, k) => a + (b - a) * k, clamp = (v, m) => Math.max(-m, Math.min(m, v));
  // Turn a tile towards an angle without ever snapping it
  function steer(t, rx, ry, rz, k, cap) { const r = t.body.rotation(), w = t.body.angvel(); q0.set(r.x, r.y, r.z, r.w).invert(); q1.setFromEuler(e0.set(rx, ry, rz)).multiply(q0); if (q1.w < 0) q1.set(-q1.x, -q1.y, -q1.z, -q1.w); const n = 2 * k; t.body.setAngvel({ x: mix(w.x, clamp(q1.x * n, cap), .3), y: mix(w.y, clamp(q1.y * n, cap), .3), z: mix(w.z, clamp(q1.z * n, cap), .3) }, true); return Math.abs(q1.x) + Math.abs(q1.y) + Math.abs(q1.z); }
  const FIX = RAPIER.RigidBodyType.Fixed, DYN = RAPIER.RigidBodyType.Dynamic;
  const free = t => { if (t.locked) { t.locked = false; t.body.setBodyType(DYN, true); t.quiet = 0; } t.since = 0; };
  function lock(t) { t.locked = true; t.body.setTranslation(t.home, false); t.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, false); t.body.setBodyType(FIX, false); t.mesh.position.copy(t.home); t.mesh.quaternion.identity(); t.v[0] = t.v[1] = t.v[2] = 0; }
  function roof(x, y, me, mate) { let z = 0; for (const o of live) { if (o === me || o === mate || o.mode === 'loose' || o.mode === 'turn' || o.mode === 'stir' || !o.body) continue; const p = o.mesh.position; if (Math.abs(p.x - x) < TW * .97 && Math.abs(p.y - y) < TH * .97) z = Math.max(z, p.z + TD / 2); } return z; }
  // Pull a carried tile towards a point. It lags, leans and swings, because it has weight.
  function carry(t, x, y, z, k = 17, max = 34) { const p = t.body.translation(), v = t.body.linvel(), g = .24; const vx = clamp((x - p.x) * k, max), vy = clamp((y - p.y) * k, max), vz = clamp((z - p.z) * 20, 24); t.body.setLinvel({ x: mix(v.x, vx, g), y: mix(v.y, vy, g), z: mix(v.z, vz, .34) + G * STEP }, true); steer(t, clamp(-v.y * .035, .42), clamp(v.x * .035, .42), clamp((t.gx || 0) * v.y * .02 - (t.gy || 0) * v.x * .02, .3), 13, 14); }
  // The emptiest spot along the tray, near where the tile already is
  function gap(t) { let b = 0, best = 1e9; for (let x = -TRAY.w / 2 + .62; x <= TRAY.w / 2 - .6; x += .2) { let c = Math.abs(x - t.mesh.position.x) * .12; for (const o of loose) if (o !== t && o.body) { const d = Math.abs((o.mode === 'turn' ? o.tx : o.mesh.position.x) - x); if (d < 1.15) c += (1.15 - d) * (loose.indexOf(o) >= loose.length - 2 ? 4 : 1); } if (c < best) { best = c; b = x; } } return b; }
  function control(t) {
    if (t.mode === 'home') { if (t.locked) return; const p = t.body.translation(), v = t.body.linvel(), dx = t.home.x - p.x, dy = t.home.y - p.y, off = steer(t, 0, 0, 0, 16, 12); t.body.setLinvel({ x: mix(v.x, clamp(dx * 15, 9), .16), y: mix(v.y, clamp(dy * 15, 9), .16), z: v.z }, true); t.quiet = Math.abs(dx) + Math.abs(dy) < .02 && off < .03 && Math.abs(v.z) < .5 && Math.abs(p.z - t.home.z) < .06 ? (t.quiet || 0) + 1 : 0; if (t.quiet > 8) return lock(t); t.since = (t.since || 0) + STEP;
      // jammed at a slight angle for a moment: ease it straight, as a hand would
      if (t.since > .75 && (t.since > 1.7 || Math.abs(v.z) < 2.5 && Math.hypot(dx, dy, t.home.z - p.z) < .4)) { const a = t.body.rotation(), from = new T.Vector3(p.x, p.y, p.z), q = new T.Quaternion(a.x, a.y, a.z, a.w), one = new T.Quaternion(); lock(t); t.mesh.position.copy(from); t.mesh.quaternion.copy(q); run(170, k => { if (!t.locked) return; const e = ease.inOut(k); t.mesh.position.lerpVectors(from, t.home, e); t.mesh.quaternion.slerpQuaternions(q, one, e); shadowDirty = true; }); } }

    else if (t.mode === 'held') carry(t, t.tx, t.ty, Math.max(t.home.z + .3, roof(t.tx, t.ty, t) + TD / 2 + .12, roof(t.mesh.position.x, t.mesh.position.y, t) + TD / 2 + .1));
    else if (t.mode === 'strain') { const dx = clamp(t.tx - t.home.x, 1.6) * .07, dy = clamp(t.ty - t.home.y, 1.6) * .07, p = t.body.translation(), v = t.body.linvel(), n = Math.sin(time * 47) * .012; t.body.setLinvel({ x: mix(v.x, (t.home.x + dx + n - p.x) * 34, .4), y: mix(v.y, (t.home.y + dy - p.y) * 34, .4), z: v.z }, true); steer(t, -dy * .35, dx * .35, 0, 14, 8); }
    else if (t.mode === 'fall') { t.age += STEP; if (t.age > .38) t.mode = 'back'; }
    else if (t.mode === 'back') { const p = t.body.translation(), near = Math.abs(p.x - t.home.x) < .07 && Math.abs(p.y - t.home.y) < .07; if (near) { t.mode = 'home'; t.body.setLinvel({ x: 0, y: 0, z: -3 }, true); } else carry(t, t.home.x, t.home.y, Math.max(roof(t.home.x, t.home.y, t), roof(p.x, p.y, t)) + TD / 2 + .22, 12, 26); }
    else if (t.mode === 'seek') { const m = t.mate, p = t.body.translation(), q = m.body.translation(), d = Math.hypot(q.x - p.x, q.y - p.y); t.age += STEP; if (d < .17 || t.age > .45) { t.mode = 'strike'; t.age = 0; t.body.setLinvel({ x: (q.x - p.x) * 12, y: (q.y - p.y) * 12, z: -20 }, true); } else carry(t, q.x, q.y, Math.max(q.z + TD * 1.25, roof(p.x, p.y, t, m) + TD / 2 + .1), 30, 60); }
    else if (t.mode === 'strike') { t.age += STEP; const p = t.body.translation(), q = t.mate.body.translation(); steer(t, 0, 0, 0, 20, 16); { const v = t.body.linvel(); t.body.setLinvel({ x: (q.x - p.x) * 20, y: (q.y - p.y) * 20, z: v.z }, true); } if (p.z - q.z < TD * 1.06 || t.age > .2) meet(t); }
    else if (t.mode === 'pressed') { const p = t.body.translation(), v = t.body.linvel(), w = t.body.angvel(); if (t.px == null) { t.px = clamp(p.x, 2.5); t.py = p.y; } t.body.setLinvel({ x: mix(v.x, clamp((t.px - p.x) * 14, 8), .3), y: mix(v.y, clamp((t.py - p.y) * 14, 8), .3), z: v.z }, true); t.body.setAngvel({ x: w.x * .9, y: w.y * .9, z: w.z * .9 }, true); }
    // stirring the tray: the tile is held low, so it shoves the others about
    else if (t.mode === 'stir') carry(t, clamp(t.tx, TRAY.w / 2 - .62), trayY + clamp(t.ty - trayY, TRAY.d / 2 - .3), TD / 2 + .5, 13, 15);
    // the newest pair turns itself face up, so you can read what you just matched
    else if (t.mode === 'turn') { t.age += STEP; const p = t.body.translation(), v = t.body.linvel(), down = t.age > .3; carry(t, t.tx, t.ty, down ? Math.max(TD / 2, 2.1 - (t.age - .3) * 6) : 2.1, 11, 9); if (t.age > .5 && (p.z < TD * .56 || Math.abs(v.z) < .3) || t.age > 1) { t.mode = 'loose'; t.wait = -.2; } }
    else if (t.mode === 'loose' && t.inside) { if ((t.turns || 0) > 6 || loose.filter(o => o.mode === 'turn').length > 1) return; t.wait = (t.wait || 0) + STEP; if (t.wait > .34) { const a = t.body.rotation(), up = 1 - 2 * (a.x * a.x + a.y * a.y); t.wait = 0; if (up < .9) { t.turns = (t.turns || 0) + 1; t.mode = 'turn'; t.age = 0; t.gx = t.gy = 0; t.tx = gap(t); t.ty = trayY; t.body.wakeUp(); } } }
    // over the tray it is let in by the walls, and the walls then keep it there
    else if (t.mode === 'loose' && !t.inside) { const p = t.body.translation(), v = t.body.linvel(); t.age += STEP; if (Math.abs(p.x) < TRAY.w / 2 - .62 && Math.abs(p.y - trayY) < TRAY.d / 2 - .5) { t.inside = true; t.col.setCollisionGroups(group(LOOSE, LOOSE | TABLE | WALL)); } else if (t.age > .3) t.body.setLinvel({ x: mix(v.x, -clamp(p.x, 1) * 6, .1), y: mix(v.y, clamp(trayY - p.y, 1) * 8, .12), z: v.z }, true); }
  }
  function meet(t) { const m = t.mate, p = m.body.translation(); t.mode = m.mode = 'pressed'; t.age = m.age = 0; t.onmeet?.(screen(v0.set(p.x, p.y, p.z + TD)).slice()); t.onmeet = null; const go = opts.calm ? 60 : 130; run(go, () => {}, () => { fling(m, -.62); run(45, () => {}, () => fling(t, .62)); }); }
  // Toss a matched tile into the tray, where it tumbles and knocks against the others
  function fling(t, side) {
    if (!t.body) return; if (!opts.tray) return drop(t); const p = t.body.translation(), air = .44 + Math.random() * .05, x = clamp(p.x * .72 + side + (Math.random() - .5) * 1.5, TRAY.w / 2 - .85), y = trayY + (Math.random() - .5) * .3; t.mode = 'loose'; loose.push(t); setMat(t, 0); t.rim.visible = false;
    free(t); t.age = 0; t.inside = false; t.col.setCollisionGroups(group(LOOSE, TABLE)); t.body.setTranslation({ x: p.x, y: p.y, z: p.z + .05 }, true); t.body.setLinvel({ x: (x - p.x) / air, y: (y - p.y) / air, z: G * air / 2 + (.9 - p.z) / air }, true); t.body.setAngvel({ x: (Math.random() - .3) * 7, y: (Math.random() - .5) * 8, z: (Math.random() - .5) * 5 }, true); t.turns = t.wait = 0;
    while (loose.length > TRAY.keep) { const o = loose.shift(); o.mode = 'going'; o.col.setCollisionGroups(0); o.body.setGravityScale(0, true); o.body.setLinvel({ x: 0, y: 0, z: 0 }, true); run(240, k => o.mesh.scale.setScalar(Math.max(.001, 1 - ease.inOut(k))), () => drop(o)); }
  }
  let heard = null;
  let bank = 0;
  function simulate(dt) {
    bank = Math.min(bank + dt, .05); let moved = false;
    while (bank >= STEP) {
      bank -= STEP; for (const t of live) if (t.body) control(t); for (const t of live) if (t.body && !t.locked && !t.body.isSleeping()) { const v = t.body.linvel(); t.v[0] = v.x; t.v[1] = v.y; t.v[2] = v.z; moved = true; } else if (t.body) t.v[0] = t.v[1] = t.v[2] = 0;
      world.step(events);
      events.drainCollisionEvents((a, b, on) => { if (!on || !heard) return; const A = byCollider.get(a), B = byCollider.get(b); if (!A || !B) return; const va = A.v || [0, 0, 0], vb = B.v || [0, 0, 0], s = Math.hypot(va[0] - vb[0], va[1] - vb[1], va[2] - vb[2]), t = A.table ? B : A; for (const [q, o] of [[A, B], [B, A]]) if (q.locked && s > .5 && o.mode !== 'home') { free(q); const v = o.v || [0, 0, 0]; q.body.setLinvel({ x: clamp(v[0] * .28, 3), y: clamp(v[1] * .28, 3), z: 0 }, true); }
        if (s > .4 && t.mesh) heard({ speed: s, table: !!(A.table || B.table), pan: clamp(t.mesh.position.x / 3.2, 1), press: A.mode === 'strike' || B.mode === 'strike' || A.mode === 'pressed' }); });
    }
    if (moved) { for (const t of live) if (t.body) { const p = t.body.translation(), r = t.body.rotation(); t.mesh.position.set(p.x, p.y, p.z); t.mesh.quaternion.set(r.x, r.y, r.z, r.w); if (t.mode === 'loose' && t.inside && !inTray(t)) { t.inside = false; t.age = .3; t.col.setCollisionGroups(group(LOOSE, TABLE)); } if (t.mode === 'loose' && (p.z < -2 || Math.abs(p.x) > 9 || p.y < trayY - 4)) { t.body.setTranslation({ x: 0, y: trayY, z: 2.4 }, true); t.body.setLinvel({ x: 0, y: 0, z: 0 }, true); } } dirty = shadowDirty = true; }
  }
  const inTray = t => Math.abs(t.mesh.position.x) < TRAY.w / 2 && Math.abs(t.mesh.position.y - trayY) < TRAY.d / 2;
  // Put a whole board on the table. how: 'deal' pours the tiles in, 'cut' just shows them
  function show(P, face, on, how = 'cut', keep = 0, mat = [], blank = () => false) {
    for (const t of live.slice()) if (!(keep && loose.includes(t))) drop(t); tiles.length = 0; anims = [];
    if (keep) for (let i = 0; i < keep && loose.length; i++) drop(loose[loose.length - 1]);
    box = bounds(P); origin = [(box[0] + box[1]) / 2, (box[2] + box[3]) / 2]; setTray(); fit(); let last = 0;
    P.forEach((p, i) => { if (!on[i]) { tiles[i] = null; return; }
      const st = { stone: mat[i] || 0, face: face[i], blank: blank(i) }, mesh = new T.Mesh(shape(face[i]), coat(st, 0)); mesh.castShadow = mesh.receiveShadow = true; const home = place(p); mesh.position.copy(home);
      const rim = new T.Mesh(rimGeo, new T.MeshBasicMaterial({ map: rimTex, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false })); rim.position.z = TD / 2 + .012; rim.visible = false; rim.raycast = () => {}; mesh.add(rim); const t = tiles[i] = { ...st, mesh, rim, home, glow: 0, dim: 0, mode: 'home', age: 0 }; mesh.userData.t = t; t.i = i;
      if (how === 'deal' && !opts.calm) { const d = p[2] * 300 + (p[0] * 11 + p[1] * 19) + (i * 37 % 70); last = Math.max(last, d); mesh.visible = false; run(1, () => {}, () => { const q = home.clone(); q.z += 3.2; solid(t, q); t.body.setLinvel({ x: 0, y: 0, z: -9 }, true); t.body.setAngvel({ x: (i * 53 % 17 - 8) * .22, y: (i * 31 % 13 - 6) * .22, z: (i * 29 % 11 - 5) * .3 }, true); mesh.position.copy(q); mesh.visible = true; scene.add(mesh); }, d); }
      else { solid(t, home); lock(t); scene.add(mesh); }
    }); dirty = shadowDirty = true; return how === 'deal' && !opts.calm ? last + 420 : 0;
  }
  const plane = (x, y, z) => { v2.set(x / W * 2 - 1, 1 - y / H * 2); ray.setFromCamera(v2, cam); const o = ray.ray.origin, d = ray.ray.direction, k = (z - o.z) / d.z; return [o.x + d.x * k, o.y + d.y * k]; };
  const get = i => { const t = tiles[i]; return t && !t.gone && t.body ? t : null; };
  // Take hold of a tile where the finger is. strain: it is boxed in, so it only grinds against its neighbours
  function grab(i, x, y, strain, touch) { const t = get(i); if (!t) return; const p = t.mesh.position, [a, b] = plane(x, y, p.z + TD / 2); t.gx = clamp(a - p.x, TW / 2); t.gy = clamp(b - p.y, TH / 2); t.up = touch && !strain ? .32 : 0; t.mode = strain ? 'strain' : 'held'; free(t); t.body.wakeUp(); drag(i, x, y); }
  function drag(i, x, y) { const t = get(i); if (!t) return; const [a, b] = plane(x, y, t.mode === 'strain' ? t.home.z + TD / 2 : t.mesh.position.z + TD / 2); t.tx = clamp(a - t.gx, 4); t.ty = Math.max(trayY - .6, Math.min(-trayY + 1, b - t.gy + t.up)); }
  function release(i, throwIt = true) { const t = get(i); if (!t || t.mode === 'home') return; if (t.mode === 'strain') { t.mode = 'home'; return; } const v = t.body.linvel(); t.age = 0; t.mode = throwIt && !opts.calm ? 'fall' : 'back'; t.body.setLinvel({ x: clamp(v.x * .55, 6), y: clamp(v.y * .55, 6), z: Math.min(v.z, 0) }, true); }
  let stirred = null;
  function stir(x, y) { v2.set(x / W * 2 - 1, 1 - y / H * 2); ray.setFromCamera(v2, cam); const h = ray.intersectObjects(loose.filter(t => t.body && t.inside && t.mode !== 'going').map(t => { t.mesh.updateMatrixWorld(); return t.mesh; }), false)[0]; if (!h) return false; const t = stirred = h.object.userData.t, p = t.mesh.position, [a, b] = plane(x, y, p.z); t.gx = clamp(a - p.x, TH / 2); t.gy = clamp(b - p.y, TH / 2); t.mode = 'stir'; t.body.wakeUp(); stirTo(x, y); return true; }
  function stirTo(x, y) { const t = stirred; if (!t || t.gone || t.mode !== 'stir') return; const [a, b] = plane(x, y, TD); t.tx = a - t.gx; t.ty = b - t.gy; }
  function stirEnd() { const t = stirred; stirred = null; if (t && !t.gone && t.mode === 'stir') t.mode = 'loose'; }
  const lift = (i, up) => { const t = get(i); if (!t) return; if (!up) return release(i, false); t.gx = t.gy = 0; t.mode = 'held'; t.tx = t.home.x; t.ty = t.home.y + .06; free(t); t.body.wakeUp(); };
  // Which of these tiles is the carried one over?
  function over_(i, list) { const t = get(i); if (!t) return -1; let b = 1.02, o = -1; for (const j of list) { const m = get(j); if (!m || j === i) continue; const d = Math.hypot((m.home.x - t.mesh.position.x) / 1, (m.home.y - t.mesh.position.y) / 1.2); if (d < b) { b = d; o = j; } } return o; }
  const rim = (i, to, ms = 160) => { const t = tiles[i]; if (!t || t.gone || t.want === to) return; t.want = to; const from = t.glow; run(ms, k => { if (t.gone || !t.body || t.mode === 'loose') { t.rim.visible = false; return; } t.glow = from + (to - from) * k; t.rim.material.opacity = t.glow; t.rim.visible = t.glow > .01; }); };
  const nope = i => { const t = get(i); if (!t || t.mode !== 'home') return; free(t); t.body.setLinvel({ x: 2.6, y: .4, z: 0 }, true); t.body.setAngvel({ x: 0, y: 0, z: 1.6 }, true); };

  // A night tile can be read at last: it hops and turns over to show its face
  function reveal(i) { const t = get(i); if (!t || !t.blank) return; t.blank = false; if (opts.calm) { t.mesh.material = coat(t, t.dim); dirty = true; return; } if (t.mode === 'home') { free(t); t.body.setLinvel({ x: 0, y: 0, z: 7 }, true); } run(110, () => {}, () => { t.mesh.material = coat(t, t.dim); dirty = true; const p = screen(t.mesh.position); burst(p, 0); }); }
  // An ember blast: everything nearby jumps, and one more pair is thrown clear
  function blast(p, pair, done) {
    const c = new T.Vector3(...plane(p[0], p[1], 1), 1); if (!opts.calm) { burst(p, 6); rings.push({ p, t: 0, s: 105 }); for (const t of live) { if (t.mode !== 'home' || !t.body) continue; const q = t.mesh.position, dx = q.x - c.x, dy = q.y - c.y, d = Math.max(.6, Math.hypot(dx, dy)), k = 7 / (d + .6); free(t); t.body.setLinvel({ x: dx / d * k * .5, y: dy / d * k * .5, z: 2.5 + k * .9 }, true); t.body.setAngvel({ x: -dy / d * k * .35, y: dx / d * k * .35, z: 0 }, true); } }
    if (pair) pair.forEach((i, n) => { const t = get(i); if (!t) return; tiles[i] = null; t.rim.visible = false; setMat(t, 0); t.mode = 'pressed'; free(t); run(140 + n * 90, () => {}, () => { const q = screen(t.mesh.position); cord(p, q, { ms: 380, w: 1.4, bow: 12 }); burst(q, 2); fling(t, n ? .6 : -.6); if (n) done?.(); }); });
  }

  // The carried tile flies to its twin and comes down on it, then both go in the tray
  function join(i, j, { impact, power = 1 }) {
    const a = get(i), b = get(j); if (!a || !b) return impact?.([W / 2, H / 2]); tiles[i] = tiles[j] = null; for (const t of [a, b]) { t.rim.visible = false; setMat(t, 0); t.want = 0; } a.mate = b; b.mate = a; a.age = 0; a.mode = 'seek'; b.mode = 'pressed'; free(a); free(b); a.body.wakeUp(); b.body.wakeUp();
    a.onmeet = p => { burst(p, power); impact?.(p); };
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
  function tick(dt) {
    if (anims.length) { const was = anims; anims = []; for (const a of was) { a.t += dt * 1000; if (a.t < 0) { anims.push(a); continue; } const k = Math.min(1, a.t / a.ms); a.f(k); if (k < 1) anims.push(a); else a.done?.(); } dirty = true; }
    simulate(dt);
  }
  function frame(now) {
    requestAnimationFrame(frame); const dt = Math.min(.05, (now - prev) / 1000 || 0); prev = now; if (document.hidden) return; time += dt;
    tick(dt);
    if (dirty) { gl.shadowMap.needsUpdate = shadowDirty; gl.render(scene, cam); dirty = shadowDirty = false; fps.push(dt); if (fps.length > 240) fps.shift(); }
    const busy = bits.length || cords.length || rings.length || strand.pop; idle += dt; if (busy || idle > .05) { drawOver(busy ? dt : idle); idle = 0; }
  }
  requestAnimationFrame(frame);

  const ray = new T.Raycaster(), v2 = new T.Vector2();
  function pick(x, y) {
    const list = tiles.filter(t => t && t.body).map(t => t.mesh), at = (a, b) => { v2.set(a / W * 2 - 1, 1 - b / H * 2); ray.setFromCamera(v2, cam); const h = ray.intersectObjects(list, false)[0]; return h ? h.object.userData.t.i : -1; };
    let i = at(x, y); for (let k = 0; i < 0 && k < 8; k++) i = at(x + Math.cos(k * .785) * 13, y + Math.sin(k * .785) * 13); return i;
  }
  return { show, stir, stirTo, stirEnd, loose: () => loose, reveal, blast, setBacks, lift, grab, drag, release, over: over_, rim, nope, join, cord, burst, resize, pick, strand, flames, beadAt, run, onhit: f => { heard = f; }, setDim: (i, d) => tiles[i] && setMat(tiles[i], d ? 1 : 0), where: i => tiles[i] && screen(tiles[i].home.clone().add(new T.Vector3(0, 0, TD / 2))), has: i => !!tiles[i], redraw: () => { dirty = shadowDirty = true; }, stats: () => ({ calls: gl.info.render.calls, tris: gl.info.render.triangles, bodies: live.length, awake: live.filter(t => t.body && !t.locked && !t.body.isSleeping()).length, tray: loose.length }), debug: { live: () => live, trayY: () => trayY, TRAY, tick: sec => { for (let t = 0; t < sec; t += 1 / 60) { time += 1 / 60; tick(1 / 60); } }, world, speed: n => { const a = performance.now(); for (let i = 0; i < n; i++) world.step(events); return (performance.now() - a) / n; } } };
}
