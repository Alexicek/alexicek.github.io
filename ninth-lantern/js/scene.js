// The table: carved marble tiles that are real rigid bodies, lamplight, and the light drawn over them.
import * as T from '../vendor/three.js?v=8';
import RAPIER from '../vendor/rapier.js?v=8';
const TW = .966, TH = 1.296, TD = .84, PX = 1, PY = 1.33;            // tile size, and spacing on the table
const ease = { out: t => 1 - (1 - t) ** 3, inOut: t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2, back: t => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2 };
const G = 46, STEP = 1 / 120, TRAY = { w: 5.3, d: 1.66, gap: .24, slots: 4, pitch: 1.26 };       // gravity is strong so stone feels heavy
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
  const [faces, carve, ink] = await Promise.all([tex('data/faces.webp?v=8', 1), tex('data/carve.webp?v=8'), new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = 'data/ink.webp?v=8'; })]);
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
  const BOARD = 1, LOOSE = 2, TABLE = 4, group = (a, b) => (a << 16) | b, byCollider = new Map(); let live = [];
  const fixed = (hx, hy, hz, x, y, z, g) => { const c = world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setFriction(.5).setRestitution(.18).setCollisionGroups(group(g, 0xffff))); byCollider.set(c.handle, { table: true }); return c; };
  fixed(40, 40, 1, 0, 0, -1, TABLE);
  // the tray: a shallow trough of black marble that collects your pairs
  const tray = new T.Group(), black = new T.MeshPhysicalMaterial({ color: 0x0b0a0a, roughness: .5, clearcoat: .5, clearcoatRoughness: .25 });
  for (const [w, d, h, x, y] of [[TRAY.w, .16, .44, 0, TRAY.d / 2], [TRAY.w, .16, .34, 0, -TRAY.d / 2], [.16, TRAY.d + .16, .4, TRAY.w / 2, 0], [.16, TRAY.d + .16, .4, -TRAY.w / 2, 0]]) { const m = new T.Mesh(new T.RoundedBoxGeometry(w, d, h, 3, .06), black); m.position.set(x, y, h / 2); m.castShadow = m.receiveShadow = true; tray.add(m); }
  { const m = new T.Mesh(new T.PlaneGeometry(TRAY.w, TRAY.d), new T.MeshStandardMaterial({ color: 0x120f0d, roughness: .95, envMapIntensity: .35 })); m.position.z = .012; m.receiveShadow = true; tray.add(m); } scene.add(tray); tray.visible = false;
  function setTray() { trayY = -(box[3] - box[2]) * PY / 4 - TRAY.gap - TRAY.d / 2; tray.position.y = trayY; tray.visible = !!opts.tray; }
  function solid(t, p) {
    const r = .07, b = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setCcdEnabled(true).setLinearDamping(.25).setAngularDamping(.7));
    t.col = world.createCollider(RAPIER.ColliderDesc.roundCuboid(TW / 2 - r, TH / 2 - r, TD / 2 - r, r).setDensity(2.7).setFriction(.38).setRestitution(.2).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS).setCollisionGroups(group(BOARD, BOARD | TABLE)), b); t.body = b; t.v = [0, 0, 0]; byCollider.set(t.col.handle, t); live.push(t);
  }
  function drop(t) { if (t.body) { byCollider.delete(t.col.handle); world.removeRigidBody(t.body); t.body = null; } scene.remove(t.mesh); t.gone = true; live = live.filter(q => q !== t); }
  const q0 = new T.Quaternion(), q1 = new T.Quaternion(), e0 = new T.Euler(), v0 = new T.Vector3();
  const mix = (a, b, k) => a + (b - a) * k, clamp = (v, m) => Math.max(-m, Math.min(m, v));
  // Turn a tile towards an angle without ever snapping it
  function steer(t, rx, ry, rz, k, cap) { const r = t.body.rotation(), w = t.body.angvel(); q0.set(r.x, r.y, r.z, r.w).invert(); q1.setFromEuler(e0.set(rx, ry, rz)).multiply(q0); if (q1.w < 0) q1.set(-q1.x, -q1.y, -q1.z, -q1.w); const n = 2 * k; t.body.setAngvel({ x: mix(w.x, clamp(q1.x * n, cap), .3), y: mix(w.y, clamp(q1.y * n, cap), .3), z: mix(w.z, clamp(q1.z * n, cap), .3) }, true); return Math.abs(q1.x) + Math.abs(q1.y) + Math.abs(q1.z); }
  const FIX = RAPIER.RigidBodyType.Fixed, DYN = RAPIER.RigidBodyType.Dynamic;
  const free = t => { if (t.locked) { t.locked = false; t.body.setBodyType(DYN, true); t.quiet = 0; } t.since = 0; };
  function lock(t) { t.locked = true; t.body.setTranslation(t.home, false); t.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, false); t.body.setBodyType(FIX, false); t.mesh.position.copy(t.home); t.mesh.quaternion.identity(); t.v[0] = t.v[1] = t.v[2] = 0; }
  const SKIP = { fly: 1, stir: 1, dance: 1, out: 1 };
  function roof(x, y, me, mate) { let z = 0; for (const o of live) { if (o === me || o === mate || SKIP[o.mode] || !o.body || (o.mode === 'back' && me.mode === 'back')) continue; const p = o.mesh.position; if (Math.abs(p.x - x) < TW * .97 && Math.abs(p.y - y) < TH * .97) z = Math.max(z, p.z + TD / 2); } return z; }
  // Pull a carried tile towards a point. It lags, leans and swings, because it has weight.
  function carry(t, x, y, z, k = 17, max = 34) { const p = t.body.translation(), v = t.body.linvel(), g = .24; const vx = clamp((x - p.x) * k, max), vy = clamp((y - p.y) * k, max), vz = clamp((z - p.z) * 20, 24); t.body.setLinvel({ x: mix(v.x, vx, g), y: mix(v.y, vy, g), z: mix(v.z, vz, .34) + G * STEP }, true); steer(t, clamp(-v.y * .035, .42), clamp(v.x * .035, .42), clamp((t.gx || 0) * v.y * .02 - (t.gy || 0) * v.x * .02, .3), 13, 14); }
  function control(t) {
    if (t.mode === 'home') { if (t.locked) return; const p = t.body.translation(), v = t.body.linvel(), dx = t.home.x - p.x, dy = t.home.y - p.y, off = steer(t, 0, 0, 0, 16, 12); t.body.setLinvel({ x: mix(v.x, clamp(dx * 15, 9), .16), y: mix(v.y, clamp(dy * 15, 9), .16), z: v.z }, true); t.quiet = Math.abs(dx) + Math.abs(dy) < .02 && off < .03 && Math.abs(v.z) < .5 && Math.abs(p.z - t.home.z) < .06 ? (t.quiet || 0) + 1 : 0; if (t.quiet > 8) return lock(t); t.since = (t.since || 0) + STEP;
      // jammed at a slight angle for a moment: ease it straight, as a hand would
      if (t.since > .75 && (t.since > 1.7 || Math.abs(v.z) < 2.5 && Math.hypot(dx, dy, t.home.z - p.z) < .4)) { const a = t.body.rotation(), from = new T.Vector3(p.x, p.y, p.z), q = new T.Quaternion(a.x, a.y, a.z, a.w), one = new T.Quaternion(); lock(t); t.mesh.position.copy(from); t.mesh.quaternion.copy(q); run(170, k => { if (!t.locked) return; const e = ease.inOut(k); t.mesh.position.lerpVectors(from, t.home, e); t.mesh.quaternion.slerpQuaternions(q, one, e); shadowDirty = true; }); } }

    else if (t.mode === 'held') carry(t, t.tx, t.ty, Math.max(t.home.z + .3, roof(t.tx, t.ty, t) + TD / 2 + .12, roof(t.mesh.position.x, t.mesh.position.y, t) + TD / 2 + .1));
    else if (t.mode === 'strain') { const dx = clamp(t.tx - t.home.x, 1.6) * .07, dy = clamp(t.ty - t.home.y, 1.6) * .07, p = t.body.translation(), v = t.body.linvel(), n = Math.sin(time * 47) * .012; t.body.setLinvel({ x: mix(v.x, (t.home.x + dx + n - p.x) * 34, .4), y: mix(v.y, (t.home.y + dy - p.y) * 34, .4), z: v.z }, true); steer(t, -dy * .35, dx * .35, 0, 14, 8); }
    else if (t.mode === 'fall') { t.age += STEP; if (t.age > .38) t.mode = 'back'; }
    else if (t.mode === 'back') { const p = t.body.translation(), near = Math.abs(p.x - t.home.x) < .07 && Math.abs(p.y - t.home.y) < .07; if (near) { t.mode = 'home'; t.body.setLinvel({ x: 0, y: 0, z: -3 }, true); } else carry(t, t.home.x, t.home.y, Math.max(roof(t.home.x, t.home.y, t), roof(p.x, p.y, t)) + TD / 2 + .22 + (t.hid != null && t.top ? TD : 0), 12, 26); }
    else if (t.mode === 'seek') { const m = t.mate, p = t.body.translation(), q = m.body.translation(), d = Math.hypot(q.x - p.x, q.y - p.y); t.age += STEP; if (d < .17 || t.age > .45) { t.mode = 'strike'; t.age = 0; t.body.setLinvel({ x: (q.x - p.x) * 12, y: (q.y - p.y) * 12, z: -20 }, true); } else carry(t, q.x, q.y, Math.max(q.z + TD * 1.25, roof(p.x, p.y, t, m) + TD / 2 + .1), 30, 60); }
    else if (t.mode === 'strike') { t.age += STEP; const p = t.body.translation(), q = t.mate.body.translation(); steer(t, 0, 0, 0, 20, 16); { const v = t.body.linvel(); t.body.setLinvel({ x: (q.x - p.x) * 20, y: (q.y - p.y) * 20, z: v.z }, true); } if (p.z - q.z < TD * 1.06 || t.age > .2) meet(t); }
    else if (t.mode === 'pressed') { const p = t.body.translation(), v = t.body.linvel(), w = t.body.angvel(); if (t.px == null) { t.px = clamp(p.x, 2.5); t.py = p.y; } t.body.setLinvel({ x: mix(v.x, clamp((t.px - p.x) * 14, 8), .3), y: mix(v.y, clamp((t.py - p.y) * 14, 8), .3), z: v.z }, true); t.body.setAngvel({ x: w.x * .9, y: w.y * .9, z: w.z * .9 }, true); }
    // stirring the box: the tile is held low, so it shoves the others about
    else if (t.mode === 'stir') carry(t, clamp(t.tx, TRAY.w / 2 - .62), trayY + clamp(t.ty - trayY, TRAY.d / 2 - .3), TD * 1.5 + .28, 13, 15);
    // on its way to the box: free flight first, then it finds its place
    else if (t.mode === 'fly') { t.age += STEP; if (t.age > t.air) { t.mode = 'back'; t.col.setCollisionGroups(group(BOARD, BOARD | TABLE)); } }
    // a finished set gathers above the table
    else if (t.mode === 'dance') { t.age += STEP; carry(t, t.tx, t.ty + Math.sin(t.age * 5 + t.tx) * .05, t.tz, 11, 30); }
  }
  function meet(t) {
    const m = t.mate, p = m.body.translation(), job = t.job; t.mode = m.mode = 'pressed'; t.age = m.age = 0; t.onmeet?.(screen(v0.set(p.x, p.y, p.z + TD)).slice()); t.onmeet = null;
    run(opts.calm ? 60 : 130, () => {}, () => { if (job.out != null) eject(byId(job.out)); if (job.set) return party(job); shelve(rack); toss(m); run(45, () => {}, () => toss(t)); });
  }
  // ---- the box. Each matched pair is a stack of two in its own place, oldest on the left.
  let rack = [];
  const byId = id => live.filter(t => t.hid === id), spot = (k, up) => new T.Vector3((k - (TRAY.slots - 1) / 2) * TRAY.pitch, trayY, TD / 2 + (up ? TD : 0));
  // Give every stack its place, and slide along the ones that have moved
  function shelve(ids) { ids.forEach((id, k) => { for (const t of byId(id)) { const h = spot(k, t.top); if (t.home.distanceTo(h) < .01) continue; t.home = h; if (t.mode === 'home') { free(t); t.gx = t.gy = 0; t.mode = 'back'; } } }); }
  // Throw a matched tile towards its place in the box
  function toss(t) { if (!t.body || t.mode !== 'pressed') return; const p = t.body.translation(), air = .36; free(t); t.mode = 'fly'; t.age = 0; t.air = air; t.gx = t.gy = 0; t.col.setCollisionGroups(group(LOOSE, TABLE)); t.body.setLinvel({ x: (t.home.x - p.x) / air, y: (t.home.y - p.y) / air, z: G * air / 2 + (t.home.z + 1.1 - p.z) / air }, true); t.body.setAngvel({ x: (Math.random() - .3) * 8, y: (Math.random() - .5) * 9, z: (Math.random() - .5) * 5 }, true); }
  // The oldest pair has no room left and slides off the front of the table
  function eject(l) { l.forEach((t, n) => { free(t); t.mode = 'out'; t.hid = null; t.rim.visible = false; t.col.setCollisionGroups(0); t.body.setLinvel({ x: -3 - n, y: -7, z: 9 + n * 2 }, true); t.body.setAngvel({ x: 9, y: -5 - n * 3, z: 4 }, true); run(620, () => {}, () => drop(t)); }); }
  // A finished set: three stacks rise, line up in the lamplight, and crack one after another
  function party(job) {
    const top = box[4] * TD + 1.5, all = job.set.ids.map(byId), y = Math.max(trayY + 3, 0); if (all.flat().some(t => t.mode === 'seek' || t.mode === 'strike')) return run(60, () => {}, () => party(job)); shelve(rack);
    all.forEach((l, k) => l.forEach(t => { free(t); t.mode = 'dance'; t.age = 0; t.hid = null; t.gx = t.gy = 0; t.want = 0; t.rim.visible = false; setMat(t, 0); t.col.setCollisionGroups(0); t.tx = (k - 1) * 1.3; t.ty = y; t.tz = top + (t.top ? TD * 1.02 : 0); }));
    job.gather?.(screen(new T.Vector3(0, y + 1.1, top + TD))); const hold = opts.calm ? 500 : 760;
    all.forEach((l, k) => run(hold + k * 130, () => {}, () => { const p = screen(new T.Vector3((k - 1) * 1.3, y, top + TD)); burst(p, 4 + job.set.times); job.crack?.(k, p); l.forEach(t => { if (!t.body) return; t.body.setAngvel({ x: 0, y: 0, z: (k - 1 || .6) * 9 }, true); run(230, q => { t.mesh.scale.setScalar(Math.max(.001, 1 + q * .18 - ease.inOut(q) * 1.18)); dirty = shadowDirty = true; }, () => drop(t)); }); }));
    if (!opts.calm) run(hold + 390, () => {}, () => shock(new T.Vector3(0, y, 1), .55)); run(hold + 420, () => {}, () => job.done?.());
  }
  function shock(c, power) { for (const t of live) { if (t.mode !== 'home' || !t.body) continue; const q = t.mesh.position, dx = q.x - c.x, dy = q.y - c.y, d = Math.max(.6, Math.hypot(dx, dy)), k = 7 * power / (d + .6); free(t); t.body.setLinvel({ x: dx / d * k * .5, y: dy / d * k * .5, z: 2.5 * power + k * .9 }, true); t.body.setAngvel({ x: -dy / d * k * .35, y: dx / d * k * .35, z: 0 }, true); } }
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
    if (moved) { for (const t of live) if (t.body) { const p = t.body.translation(), r = t.body.rotation(); t.mesh.position.set(p.x, p.y, p.z); t.mesh.quaternion.set(r.x, r.y, r.z, r.w); } dirty = shadowDirty = true; }
  }
  function make(face, stone, blank, home) {
    const st = { stone, face, blank }, mesh = new T.Mesh(shape(face), coat(st, 0)); mesh.castShadow = mesh.receiveShadow = true; mesh.position.copy(home);
    const rim = new T.Mesh(rimGeo, new T.MeshBasicMaterial({ map: rimTex, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false })); rim.position.z = TD / 2 + .012; rim.visible = false; rim.raycast = () => {}; mesh.add(rim); const t = { ...st, mesh, rim, home, glow: 0, dim: 0, mode: 'home', age: 0 }; mesh.userData.t = t; return t;
  }
  // Put a whole board on the table. how: 'deal' pours the tiles in, 'cut' just shows them
  function show(P, face, on, how = 'cut', hand = [], mat = [], blank = () => false) {
    for (const t of live.slice()) drop(t); tiles.length = 0; anims = []; stirred = null; rack = hand.map(h => h.id);
    box = bounds(P); origin = [(box[0] + box[1]) / 2, (box[2] + box[3]) / 2]; setTray(); fit(); let last = 0;
    P.forEach((p, i) => { if (!on[i]) { tiles[i] = null; return; }
      const home = place(p), t = tiles[i] = make(face[i], mat[i] || 0, blank(i), home), mesh = t.mesh; t.i = i;
      if (how === 'deal' && !opts.calm) { const d = p[2] * 300 + (p[0] * 11 + p[1] * 19) + (i * 37 % 70); last = Math.max(last, d); mesh.visible = false; run(1, () => {}, () => { const q = home.clone(); q.z += 3.2; solid(t, q); t.body.setLinvel({ x: 0, y: 0, z: -9 }, true); t.body.setAngvel({ x: (i * 53 % 17 - 8) * .22, y: (i * 31 % 13 - 6) * .22, z: (i * 29 % 11 - 5) * .3 }, true); mesh.position.copy(q); mesh.visible = true; scene.add(mesh); }, d); }
      else { solid(t, home); lock(t); scene.add(mesh); }
    });
    hand.forEach((h, k) => [0, 1].forEach(up => { const t = make(h.f, up ? h.gold ? 1 : h.jade ? 2 : 0 : 0, false, spot(k, up)); t.hid = h.id; t.top = !!up; solid(t, t.home); lock(t); scene.add(t.mesh); }));
    dirty = shadowDirty = true; return how === 'deal' && !opts.calm ? last + 420 : 0;
  }
  const plane = (x, y, z) => { v2.set(x / W * 2 - 1, 1 - y / H * 2); ray.setFromCamera(v2, cam); const o = ray.ray.origin, d = ray.ray.direction, k = (z - o.z) / d.z; return [o.x + d.x * k, o.y + d.y * k]; };
  const get = i => { const t = tiles[i]; return t && !t.gone && t.body ? t : null; };
  // Take hold of a tile where the finger is. strain: it is boxed in, so it only grinds against its neighbours
  function grab(i, x, y, strain, touch) { const t = get(i); if (!t) return; const p = t.mesh.position, [a, b] = plane(x, y, p.z + TD / 2); t.gx = clamp(a - p.x, TW / 2); t.gy = clamp(b - p.y, TH / 2); t.up = touch && !strain ? .32 : 0; t.mode = strain ? 'strain' : 'held'; free(t); t.body.wakeUp(); drag(i, x, y); }
  function drag(i, x, y) { const t = get(i); if (!t) return; const [a, b] = plane(x, y, t.mode === 'strain' ? t.home.z + TD / 2 : t.mesh.position.z + TD / 2); t.tx = clamp(a - t.gx, 4); t.ty = Math.max(trayY - .6, Math.min(-trayY + 1, b - t.gy + t.up)); }
  function release(i, throwIt = true) { const t = get(i); if (!t || t.mode === 'home') return; if (t.mode === 'strain') { t.mode = 'home'; return; } const v = t.body.linvel(); t.age = 0; t.mode = throwIt && !opts.calm ? 'fall' : 'back'; t.body.setLinvel({ x: clamp(v.x * .55, 6), y: clamp(v.y * .55, 6), z: Math.min(v.z, 0) }, true); }
  let stirred = null;
  function stir(x, y) { v2.set(x / W * 2 - 1, 1 - y / H * 2); ray.setFromCamera(v2, cam); const l = live.filter(t => t.body && t.hid != null && (t.mode === 'home' || t.mode === 'back')), h = ray.intersectObjects(l.map(t => { t.mesh.updateMatrixWorld(); return t.mesh; }), false)[0]; if (!h) return false; const id = h.object.userData.t.hid, t = stirred = l.find(q => q.hid === id && q.top) || h.object.userData.t, p = t.mesh.position, [a, b] = plane(x, y, p.z); t.gx = clamp(a - p.x, TW / 2); t.gy = clamp(b - p.y, TH / 2); free(t); t.mode = 'stir'; t.body.wakeUp(); stirTo(x, y); return true; }
  function stirTo(x, y) { const t = stirred; if (!t || t.gone || t.mode !== 'stir') return; const [a, b] = plane(x, y, TD); t.tx = a - t.gx; t.ty = b - t.gy; }
  function stirEnd() { const t = stirred; stirred = null; if (t && !t.gone && t.mode === 'stir') { t.gx = t.gy = 0; t.mode = 'back'; } }
  const lift = (i, up) => { const t = get(i); if (!t) return; if (!up) return release(i, false); t.gx = t.gy = 0; t.mode = 'held'; t.tx = t.home.x; t.ty = t.home.y + .06; free(t); t.body.wakeUp(); };
  // Which of these tiles is the carried one over?
  function over_(i, list) { const t = get(i); if (!t) return -1; let b = 1.02, o = -1; for (const j of list) { const m = get(j); if (!m || j === i) continue; const d = Math.hypot((m.home.x - t.mesh.position.x) / 1, (m.home.y - t.mesh.position.y) / 1.2); if (d < b) { b = d; o = j; } } return o; }
  const rim = (i, to, ms) => glow(tiles[i], to, ms), rackRim = ids => { for (const t of live) if (t.hid != null && t.top) glow(t, ids.includes(t.hid) ? .5 : 0); };
  const glow = (t, to, ms = 160) => { if (!t || t.gone || t.want === to) return; t.want = to; const from = t.glow; run(ms, k => { if (t.want !== to) return; if (t.gone || !t.body || SKIP[t.mode] && t.mode !== 'stir') { t.rim.visible = false; return; } t.glow = from + (to - from) * k; t.rim.material.opacity = t.glow; t.rim.visible = t.glow > .01; }); };
  const nope = i => { const t = get(i); if (!t || t.mode !== 'home') return; free(t); t.body.setLinvel({ x: 2.6, y: .4, z: 0 }, true); t.body.setAngvel({ x: 0, y: 0, z: 1.6 }, true); };

  // A night tile can be read at last: it hops and turns over to show its face
  function reveal(i) { const t = get(i); if (!t || !t.blank) return; t.blank = false; if (opts.calm) { t.mesh.material = coat(t, t.dim); dirty = true; return; } if (t.mode === 'home') { free(t); t.body.setLinvel({ x: 0, y: 0, z: 7 }, true); } run(110, () => {}, () => { t.mesh.material = coat(t, t.dim); dirty = true; const p = screen(t.mesh.position); burst(p, 0); }); }
  // An ember blast: everything nearby jumps, and one more pair is thrown clear
  function blast(p, pair, done) {
    const c = new T.Vector3(...plane(p[0], p[1], 1), 1); if (!opts.calm) { burst(p, 6); rings.push({ p, t: 0, s: 105 }); shock(c, 1); }
    if (pair) pair.forEach((i, n) => { const t = get(i); if (!t) return; tiles[i] = null; t.rim.visible = false; setMat(t, 0); t.mode = 'pressed'; free(t); run(140 + n * 90, () => {}, () => { const q = screen(t.mesh.position); cord(p, q, { ms: 380, w: 1.4, bow: 12 }); burst(q, 2); eject([t]); if (n) done?.(); }); });
  }

  // The carried tile flies to its twin and comes down on it, then both go in the tray
  function join(i, j, { impact, power = 1, ...job }) {
    const a = get(i), b = get(j); if (!a || !b) return impact?.([W / 2, H / 2]); tiles[i] = tiles[j] = null; for (const t of [a, b]) { t.rim.visible = false; setMat(t, 0); t.want = t.glow = 0; } a.mate = b; b.mate = a; rack = job.rack; a.job = job; a.hid = b.hid = job.id; a.top = true; b.top = false; if (a.stone === 0 && b.stone) { a.top = false; b.top = true; } a.age = 0; a.mode = 'seek'; b.mode = 'pressed'; free(a); free(b); a.body.wakeUp(); b.body.wakeUp();
    a.onmeet = p => { burst(p, power); impact?.(p); };
  }

  // ---- light: gold leaf, threads of light and flames. All on one flat canvas above the table.
  const dot = c2(64, 64, x => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,246,214,1)'); g.addColorStop(.18, 'rgba(255,214,120,.85)'); g.addColorStop(.5, 'rgba(255,150,50,.22)'); g.addColorStop(1, 'rgba(255,120,20,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
  const leaf = [0, 1, 2, 3].map(n => c2(28, 28, x => { const g = x.createLinearGradient(0, 0, 28, 28); g.addColorStop(0, '#fff3c0'); g.addColorStop(.4, '#e9b44a'); g.addColorStop(1, '#7c4a10'); x.fillStyle = g; x.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283, r = 6 + ((n * 31 + i * 47) % 8); x.lineTo(14 + Math.cos(a) * r, 14 + Math.sin(a) * r); } x.fill(); }));
  let bits = [], cords = [], rings = [];
  function burst(p, power) { if (opts.calm) return; rings.push({ p, t: 0, s: 38 + 16 * power }); const n = Math.min(26, 6 + power * 4); for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = 50 + Math.random() * 130; bits.push({ x: p[0], y: p[1], vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, a: Math.random() * 6, w: (Math.random() - .5) * 9, s: 3 + Math.random() * 5, t: 0, life: .7 + Math.random() * .7, k: i % 4, f: Math.random() * 6 }); } }
  const cord = (a, b, o = {}) => cords.push({ a, b, t: 0, ms: o.ms || 620, w: o.w || 1, bow: o.bow ?? (Math.random() - .5) * 90, done: o.done, hit: false });
  const along = (c, k) => { const mx = (c.a[0] + c.b[0]) / 2 + c.bow, my = (c.a[1] + c.b[1]) / 2 - Math.abs(c.bow) * .5; return [(1 - k) ** 2 * c.a[0] + 2 * (1 - k) * k * mx + k * k * c.b[0], (1 - k) ** 2 * c.a[1] + 2 * (1 - k) * k * my + k * k * c.b[1]]; };
  const flames = { n: 3, lit: [1, 1, 1], x: 0, y: 0, show: false };
  // The streak: fire along the front of the box. It grows with every set in a row and dies when a pair falls out.
  const glowA = new T.PointLight(0xff7a26, 0, 7, 1.6), glowB = glowA.clone(); scene.add(glowA, glowB);
  // Flames are worked out once from drifting noise as a loop of frames, a few at a time so nothing stalls
  const FW = 300, FH = 72, FN = 44, film = [], fire = { n: 0, lit: 0, due: 0, p: [] };
  { const R = (() => { let a = 9; return Array.from({ length: 4096 }, () => { a = (a * 16807) % 2147483647; return a / 2147483647; }); })();
    const at = (x, y, py, k) => R[((x * 57 + ((y % py + py) % py) * 131 + k * 977) % 4096 + 4096) % 4096], ez = t => t * t * (3 - 2 * t);
    const noise = (x, y, py, k) => { const i = Math.floor(x), j = Math.floor(y), u = ez(x - i), v = ez(y - j); return (at(i, j, py, k) * (1 - u) + at(i + 1, j, py, k) * u) * (1 - v) + (at(i, j + 1, py, k) * (1 - u) + at(i + 1, j + 1, py, k) * u) * v; };
    const cook = n => { const T0 = n / FN; film[n] = c2(FW, FH, x => { const im = x.createImageData(FW, FH), d = im.data; for (let j = 0; j < FH; j++) { const v = 1 - j / (FH - 1); for (let i = 0; i < FW; i++) {
      const u = i / 12, sway = (noise(u * .55, v * 2.2 - T0 * 4, 4, 1) - .5) * 2.6 * v, q = u + sway, tall = .22 + .95 * noise(q * 1.15, v * .9 - T0 * 3, 3, 2) ** 1.5, f = noise(q * 2.4, v * 4.2 - T0 * 9, 9, 3) * .62 + noise(q * 5, v * 7.5 - T0 * 16, 16, 4) * .38;
      const ends = Math.min(1, i / 12, (FW - 1 - i) / 12), foot = Math.min(1, v * 7 + .12); let c = Math.max(0, 1 - v / tall) ** .75 * (.42 + 1.05 * f) * ends * foot; c = Math.max(0, Math.min(1, (c - .15) * 1.45)); const o = (j * FW + i) * 4;
      d[o] = 255 * Math.min(1, .55 + c * 1.3); d[o + 1] = 255 * Math.min(1, c ** 1.5 * .9); d[o + 2] = 255 * Math.min(1, c ** 4 * .5); d[o + 3] = 255 * Math.min(1, c * 1.6); } } x.putImageData(im, 0, 0); }); if (n + 1 < FN) setTimeout(cook, 12, n + 1); };
    setTimeout(cook, 400, 0); }
  function burn(n) { n = Math.min(5, n); if (fire.n === n) return; fire.n = n; const from = glowA.intensity, to = n ? 5 + n * 3.4 : 0; for (const [l, x] of [[glowA, -1], [glowB, 1]]) l.position.set(x * TRAY.w * .36, trayY - TRAY.d / 2 - .5, 1.5); run(opts.calm ? 1 : 700, k => { glowA.intensity = glowB.intensity = from + (to - from) * ease.inOut(k); }); }
  function drawFire(dt) {
    fire.lit += (fire.n - fire.lit) * Math.min(1, dt * (fire.n > fire.lit ? 2.2 : 3.6)); const l = fire.lit; if (l < .04 && !fire.p.length || !opts.tray) { fire.p = []; return; }
    const y = trayY - TRAY.d / 2 - .06, a = screen(new T.Vector3(-TRAY.w / 2 - .05, y, .32)), b = screen(new T.Vector3(TRAY.w / 2 + .05, y, .32)), w = b[0] - a[0];
    const tall = 13 + l * 6.4, n = film.length === FN ? opts.calm ? 0 : time * 21 : -1; fx.globalAlpha = Math.min(1, l * 1.4);
    if (n >= 0) { fx.drawImage(film[Math.floor(n) % FN], a[0], a[1] - tall + 3, w, tall); fx.save(); fx.translate(b[0], 0); fx.scale(-1, 1); fx.globalAlpha *= .6; fx.drawImage(film[Math.floor(n * .83 + 17) % FN], 0, a[1] - tall * .72 + 3, w, tall * .72); fx.restore(); } fx.globalAlpha = 1; if (opts.calm) return;
    for (fire.due += dt * l * 1.5; fire.due > 1; fire.due--) fire.p.push({ x: a[0] + Math.random() * w, y: a[1] - tall * .4, vx: (Math.random() - .5) * 26, vy: -34 - Math.random() * 48, s: 1.6 + Math.random() * 1.5, t: 0, life: 1 + Math.random() * 1.2, w: Math.random() * 6 });
    for (const q of fire.p) { q.t += dt; const k = q.t / q.life; if (k >= 1) continue; q.x += (q.vx + Math.sin(q.w + q.t * 7) * 16) * dt; q.y += q.vy * dt; const s = q.s * (1 - k * .4) * 2; fx.globalAlpha = 1 - k; fx.drawImage(dot, q.x - s, q.y - s, s * 2, s * 2); }
    fx.globalAlpha = 1; fire.p = fire.p.filter(q => q.t < q.life);
  }
  let time = 0, idle = 0, fps = [];
  function drawOver(dt) {
    fx.setTransform(dpr, 0, 0, dpr, 0, 0); fx.clearRect(0, 0, W, H);
    fx.globalCompositeOperation = 'lighter';
    if (flames.show) for (let i = 0; i < 3; i++) { const x = flames.x + i * 19, y = flames.y, l = flames.lit[i] += ((i < flames.n ? 1 : 0) - flames.lit[i]) * Math.min(1, dt * 4); if (l < .03) continue; const s = Math.sin(time * 9 + i * 2) * .6 + Math.sin(time * 5.3 + i) * .7; fx.globalAlpha = l; fx.drawImage(dot, x - 15, y - 17, 30, 30); fx.fillStyle = '#ffdf96'; fx.beginPath(); fx.moveTo(x + s, y - 11 * l); fx.quadraticCurveTo(x + 5, y - 1, x, y + 3); fx.quadraticCurveTo(x - 5, y - 1, x + s, y - 11 * l); fx.fill(); fx.globalAlpha = 1; }
    drawFire(dt);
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
    const busy = bits.length || cords.length || rings.length || fire.lit > .05 && !opts.calm; idle += dt; if (busy || idle > .05) { drawOver(busy ? dt : idle); idle = 0; }
  }
  requestAnimationFrame(frame);

  const ray = new T.Raycaster(), v2 = new T.Vector2();
  function pick(x, y) {
    const list = tiles.filter(t => t && t.body).map(t => t.mesh), at = (a, b) => { v2.set(a / W * 2 - 1, 1 - b / H * 2); ray.setFromCamera(v2, cam); const h = ray.intersectObjects(list, false)[0]; return h ? h.object.userData.t.i : -1; };
    let i = at(x, y); for (let k = 0; i < 0 && k < 8; k++) i = at(x + Math.cos(k * .785) * 13, y + Math.sin(k * .785) * 13); return i;
  }
  return { show, stir, stirTo, stirEnd, rackRim, rack: () => live.filter(t => t.hid != null), reveal, blast, setBacks, lift, grab, drag, release, over: over_, rim, nope, join, cord, burst, resize, pick, flames, burn, run, onhit: f => { heard = f; }, setDim: (i, d) => tiles[i] && setMat(tiles[i], d ? 1 : 0), where: i => tiles[i] && screen(tiles[i].home.clone().add(new T.Vector3(0, 0, TD / 2))), has: i => !!tiles[i], redraw: () => { dirty = shadowDirty = true; }, stats: () => ({ calls: gl.info.render.calls, tris: gl.info.render.triangles, bodies: live.length, awake: live.filter(t => t.body && !t.locked && !t.body.isSleeping()).length}), debug: { live: () => live, trayY: () => trayY, TRAY, tick: sec => { for (let t = 0; t < sec; t += 1 / 60) { time += 1 / 60; tick(1 / 60); } }, world, speed: n => { const a = performance.now(); for (let i = 0; i < n; i++) world.step(events); return (performance.now() - a) / n; } } };
}
