// Tile knocks, the thread's notes, and music played live from recorded instruments.
const N = { C: 0, Cs: 1, D: 2, Ds: 3, E: 4, F: 5, Fs: 6, G: 7, Gs: 8, A: 9, As: 10, B: 11 }, midi = n => { const [, a, o] = n.match(/^([A-G]s?)(\d)$/); return 12 * (+o + 1) + N[a]; };
const KIT = { z: ['B2', 'Cs3', 'Ds3', 'Fs3', 'Gs3', 'B3', 'Cs4', 'Ds4', 'Fs4', 'Gs4', 'B4', 'Cs5', 'Ds5', 'Fs5', 'Gs5', 'B5'], h: ['B1', 'F2', 'C3', 'G3', 'D4', 'A4'], m: ['G3', 'F4', 'C5', 'G5', 'B5'], g: ['Ds5', 'Fs5'] };
// The zither only has five notes to the octave: B C# D# F# G#. Tunes count along that scale, 0 = middle B.
const SCALE = [0, 2, 4, 7, 9], deg = d => 59 + 12 * Math.floor(d / 5) + SCALE[((d % 5) + 5) % 5];
// Each tune: phrases of [beat, step, length]. Written for this game.
export const TUNES = [
  { name: 'Lamplight', bpm: 63, phrases: { a: [[0, 3], [1.5, 4], [2, 5], [4, 4], [5, 3], [6, 1], [8, 2], [9.5, 3], [10, 1], [12, 0]], b: [[0, 5], [1, 6], [2, 7], [3.5, 6], [4, 5], [6, 4], [8, 3], [9, 4], [10, 5], [11, 3], [12, 2]], c: [[0, 7], [2, 6], [3, 5], [4, 6], [6, 4], [8, 5], [10, 3], [11, 2], [12, 1], [14, 0]], d: [[2, 3], [3, 2], [6, 1], [10, 2], [11, 1], [12, 0]] }, form: 'aa-bad-cbad--', chords: [[35, 47, 54, 59, 63], [32, 44, 51, 56, 59], [40, 47, 52, 56, 59], [30, 42, 49, 54, 58]], arp: [0, 2, 3, 4, 3, 2, 3, 1], pulse: 0 },
  { name: 'Night Market', bpm: 88, phrases: { a: [[0, -1], [.5, 0], [1, 2], [2.5, 2], [3, 3], [4, 4], [5, 3], [6, 2], [8, 0], [8.5, 2], [9, 3], [11, 2], [12, 0], [13, -1]], b: [[0, 4], [1, 4], [1.5, 5], [2, 7], [4, 5], [5, 4], [6, 3], [8, 4], [9, 3], [10, 2], [11, 0], [12, -1]], c: [[0, 2], [2, 4], [3, 5], [4, 4], [6, 2], [8, 3], [10, 0], [12, 2], [13, 0], [14, -1]], d: [[0, -1], [3, 0], [4, 2], [8, 0], [11, -1], [12, -3]] }, form: '-aab-cadb-c--', chords: [[32, 44, 51, 56, 59], [28, 40, 47, 52, 56], [35, 47, 54, 59, 63], [30, 42, 49, 54, 58]], arp: [0, 3, 2, 3, 1, 3, 2, 4], pulse: 1 },
];
export function makeAudio(set) {
  let ctx, out, music, fx, wet, bufs = {}, ready = null, timer = null, last = -1;
  const q = { tune: 0, bar: 0, next: 0, note: 0, heat: 0 };
  function graph(c) {
    out = c.createDynamicsCompressor(); out.threshold.value = -12; out.ratio.value = 5; out.attack.value = .004; out.release.value = .18; const top = c.createGain(); top.gain.value = .92; out.connect(top).connect(c.destination);
    music = c.createGain(); fx = c.createGain(); music.gain.value = set.music ? 1.3 : 0; fx.gain.value = set.sound ? 1 : 0; music.connect(out); fx.connect(out);
    const ir = c.createBuffer(2, c.sampleRate * 2.1, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let lp = 0; for (let i = 0; i < d.length; i++) { const t = i / c.sampleRate; lp += ((Math.random() * 2 - 1) - lp) * (.55 * Math.exp(-t * 1.6) + .06); d[i] = lp * Math.exp(-t * 3.1) * (t < .012 ? .2 : 1); } }
    const con = c.createConvolver(); con.buffer = ir; wet = c.createGain(); wet.gain.value = .55; wet.connect(con).connect(out);
  }
  const files = () => { const l = []; for (const k in KIT) for (const n of KIT[k]) l.push(`${k}-${n}.mp3`); for (const [n, k] of [['clink', 12], ['land', 6], ['slam', 5], ['locked', 4], ['blast', 2]]) for (let i = 0; i < k; i++) l.push(n + i + '.wav'); l.push('gliss.mp3', 'gong.mp3', 'chime.mp3'); return l; };
  const load = c => { const one = f => fetch('data/sound/' + f + '?v=8').then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => new Promise((ok, no) => c.decodeAudioData(b, ok, no))).then(b => { bufs[f.split('.')[0]] = b; }).catch(() => {}), l = files(), a = l.filter(f => /wav/.test(f)), b = l.filter(f => !/wav/.test(f)); return Promise.all(a.map(one)).then(() => Promise.all(b.map(one))); };
  function voice(name, { t = 0, rate = 1, vol = 1, pan = 0, to = fx, send = 0, stop, fade = 0 } = {}) {
    const b = bufs[name]; if (!b || !ctx) return; const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.playbackRate.value = rate; const at = Math.max(ctx.currentTime, t); g.gain.setValueAtTime(fade ? 0 : vol, at); if (fade) g.gain.linearRampToValueAtTime(vol, at + fade); let e = g; if (ctx.createStereoPanner && pan) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); e = p; } s.connect(g); e.connect(to); if (send) { const w = ctx.createGain(); w.gain.value = send * (to === music ? music.gain.value > 0 ? 1.3 : 0 : 1); e.connect(w); w.connect(wet); }
    s.start(at); if (stop) { g.gain.setValueAtTime(vol, at + stop); g.gain.linearRampToValueAtTime(0, at + stop + (fade || .4)); s.stop(at + stop + (fade || .4) + .05); }
  }
  function play(k, m, o = {}) { let b = KIT[k][0]; for (const n of KIT[k]) if (Math.abs(midi(n) - m) < Math.abs(midi(b) - m)) b = n; voice(`${k}-${b}`, { ...o, rate: 2 ** ((m - midi(b)) / 12) }); }
  const vary = (v, a = .18) => v * (1 - a + Math.random() * a * 2);
  // Four bars at a time: harp underneath, zither tune on top, more players as the thread grows
  function phrase(T, t0, beat) {
    const p = T.form[q.bar % T.form.length], to = music, sw = () => (Math.random() - .5) * .018, hot = q.heat;
    if (q.bar % 4 === 0) voice('gong', { t: t0, vol: .2, to, send: .5, rate: T.pulse ? 1.12 : .94 });
    for (let b = 0; b < 4; b++) { const ch = T.chords[(b + (q.bar % 8 > 5 ? 1 : 0)) % 4], tb = t0 + b * 4 * beat;
      if (!T.pulse || q.bar % 3 !== 1) play('g', b % 2 ? 78 : 75, { t: tb, vol: .055 + hot * .008, to, stop: 4 * beat - .3, fade: .9, send: .4 });
      for (let i = 0; i < 8; i++) { if (i && Math.random() < (T.pulse ? .2 : .26)) continue; const n = ch[T.arp[i]]; if (T.pulse) { play('m', n + 12, { t: tb + i * beat / 2 + sw(), vol: vary(i % 4 ? .14 : .2), to, pan: .28, send: .16 }); if (i === 0) play('h', n + 12, { t: tb, vol: .26, to, pan: -.2, send: .3 }); } else play('h', n + (i ? 0 : 0), { t: tb + i * beat / 2 + sw(), vol: vary(i ? .2 : .32), to, pan: -.22 + i * .05, send: .34 }); }
      if (hot > 1 && !T.pulse) for (const i of [1, 2.5, 3.5]) play('m', ch[2 + (i | 0) % 3] + 12, { t: tb + i * beat, vol: vary(.09 + hot * .012), to, pan: .34, send: .2 });
      if (hot > 2) play('h', ch[3] + 12, { t: tb + 2 * beat, vol: .13, to, pan: -.4, send: .4 }); }
    if (p !== '-') { const oct = q.bar > T.form.length && Math.random() < .3 ? 5 : 0; for (const [b, d] of T.phrases[p]) { if (Math.random() < .06) continue; const t = t0 + b * beat + sw(); play('z', deg(d - 5 + oct), { t, vol: vary(.4, .14), to, pan: .08, send: .38 }); if (Math.random() < .12) play('z', deg(d - 4 + oct), { t: t - .07, vol: .16, to, send: .3 }); } }
    q.bar++;
  }
  function tick() { if (!ctx || ctx.state !== 'running') return; if (q.next < ctx.currentTime - .5) q.next = ctx.currentTime + .15; while (q.next < ctx.currentTime + .7) { const T = TUNES[q.tune], beat = 60 / T.bpm; if (q.bar >= T.form.length * 2) { q.tune = (q.tune + 1) % TUNES.length; q.bar = 0; q.note = 0; q.next += 5; continue; } phrase(T, q.next, beat); q.next += 16 * beat; } }
  // Ambience: one long recording at a time, overlapped with itself so the join can't be heard
  let amb = null, bolt = -9, lastBolt = -1; const FADE = 3.5, LEVEL = { garden: .3, rain: .3, fire: .42 };
  function settle() {
    if (!ctx) return; const want = LEVEL[set.place] ? set.place : null; if (amb?.name === want) return;
    if (amb) { const old = amb; clearTimeout(old.timer); old.bus.gain.setTargetAtTime(0, ctx.currentTime, .5); setTimeout(() => { for (const s of old.on) try { s.stop(); } catch {} old.bus.disconnect(); }, 2600); amb = null; } if (!want) return;
    const me = amb = { name: want, on: [], bus: ctx.createGain(), timer: 0, next: 0 }; me.bus.gain.value = 0; me.bus.connect(out); const id = 'amb-' + want;
    const go = b => { if (amb !== me) return; me.bus.gain.setTargetAtTime(LEVEL[want], ctx.currentTime, 1.2); me.next = ctx.currentTime + .05; const turn = () => { if (amb !== me) return; while (me.next < ctx.currentTime + 8) { const s = ctx.createBufferSource(), g = ctx.createGain(), at = me.next, end = at + b.duration; s.buffer = b; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(.72, at + FADE / 2); g.gain.linearRampToValueAtTime(1, at + FADE); g.gain.setValueAtTime(1, end - FADE); g.gain.linearRampToValueAtTime(.72, end - FADE / 2); g.gain.linearRampToValueAtTime(0, end); s.connect(g).connect(me.bus); s.start(at); me.on.push(s); if (me.on.length > 3) me.on.shift(); me.next = end - FADE; } me.timer = setTimeout(turn, 3000); }; turn(); };
    if (bufs[id]) go(bufs[id]); else fetch(`data/sound/${id}.mp3?v=8`).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => new Promise((ok, no) => ctx.decodeAudioData(b, ok, no))).then(b => { bufs[id] = b; go(b); }).catch(() => { if (amb === me) amb = null; });
  }
  const recent = [], pyre = { n: 0, bus: null };
  function stone(name, vol, cut, rate, pan) { const b = bufs[name]; if (!b || !ctx) return; const s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter(), w = ctx.createGain(); s.buffer = b; s.playbackRate.value = rate; f.type = 'lowpass'; f.frequency.value = Math.min(cut, ctx.sampleRate * .45); f.Q.value = .3; g.gain.value = vol; w.gain.value = .07; let e = s.connect(f).connect(g); if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan * .6; e = e.connect(p); } e.connect(fx); e.connect(w).connect(wet); s.start(); }
  const api = {
    // Must be called from a tap. iPhones stay silent otherwise.
    start() { if (!ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ctx = new C(); graph(ctx); ready = load(ctx).then(() => { q.next = ctx.currentTime + .4; timer = setInterval(tick, 180); }); } if (ctx.state !== 'running') ctx.resume().catch(() => {}); settle(); },
    ready: () => ready, heat(n) { q.heat = n; }, tune(i) { if (q.tune !== i) { q.tune = i; q.bar = 0; q.note = 0; if (ctx) q.next = Math.max(q.next, ctx.currentTime + .3); } },
    apply() { if (!ctx) return; const t = ctx.currentTime; music.gain.setTargetAtTime(set.music ? 1.3 : 0, t, .12); fx.gain.setTargetAtTime(set.sound ? 1 : 0, t, .03); settle(); },
    // One stone touching another. The harder the knock, the louder, brighter and heavier it is
    hit({ speed, table, pan, press }) {
      if (!ctx || press || !set.sound) return; const now = ctx.currentTime; while (recent.length && now - recent[0] > .09) recent.shift(); if (recent.length > 6 || now - (recent[recent.length - 1] ?? -1) < .009) return; recent.push(now);
      const f = Math.min(1, speed / 13), v = .05 + .95 * f ** 1.35; let i; const n = table ? 6 : 12; do i = Math.floor(Math.random() * n); while (i === last); last = i;
      stone((table ? 'land' : 'clink') + i, v * (table ? .95 : .85), 1500 + 15000 * f ** .8, .94 + Math.random() * .12, pan);
    },
    // A tile that will not move: a short grind and two dull knocks
    locked(pan = 0) { const n = ctx ? ctx.currentTime : 0; if (n - bolt < .22) return; bolt = n; let i; do i = Math.floor(Math.random() * 4); while (i === lastBolt); lastBolt = i; stone('locked' + i, 1, 20000, .95 + Math.random() * .1, pan); },
    blast(pan = 0) { stone('blast' + (Math.random() * 2 | 0), 1, 20000, .95 + Math.random() * .1, pan); },
    reveal() { voice('chime', { vol: .16, rate: .75, send: .5 }); },
    place() { settle(); },
    slam(pan = 0) { stone('slam' + (Math.random() * 5 | 0), 1, 20000, .96 + Math.random() * .07, pan); },
    // each pair in the box is the next note of the tune
    note(n, pan = 0) { if (!set.notes) return; const T = TUNES[q.tune], l = [...T.phrases.a, ...T.phrases.b, ...T.phrases.c], d = l[q.note++ % l.length][1]; play('z', deg(d + 5), { vol: .3 + n * .03, pan: pan * .4, send: .5 }); },
    // a finished set: a sweep as it gathers, then three knocks climbing the scale, higher for each set in a row
    gather() { if (set.notes) voice('gliss', { vol: .42, send: .5 }); },
    crack(k, times, pan = 0) { stone('slam' + (Math.random() * 5 | 0), 1, 20000, .9 + k * .07, pan); if (!set.notes) return; const d = [0, 2, 4][k] + times - 1; play('z', deg(d + 5), { vol: .5, pan, send: .6 }); play('h', deg(d), { vol: .4, pan, send: .6 }); if (k === 2) { voice('chime', { vol: .32, send: .8 }); voice('gong', { vol: .3 + times * .06, send: .6 }); } },
    out() { stone('land' + (Math.random() * 6 | 0), .4, 2600, .8, -.4); },
    // the streak's fire: a recorded crackle that gets louder with every set in a row
    burn(n) { pyre.n = n; if (!ctx || (!n && !pyre.bus)) return; const level = () => pyre.bus?.gain.setTargetAtTime(pyre.n ? .1 + .07 * Math.min(5, pyre.n) : 0, ctx.currentTime, pyre.n ? .5 : .18); if (pyre.bus) return level(); pyre.bus = ctx.createGain(); pyre.bus.gain.value = 0; pyre.bus.connect(fx);
      const go = b => { bufs['amb-fire'] = b; const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = 1; s.loopEnd = b.duration - 1; s.connect(pyre.bus); s.start(0, 1); level(); }; if (bufs['amb-fire']) go(bufs['amb-fire']); else fetch('data/sound/amb-fire.mp3?v=8').then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => new Promise((ok, no) => ctx.decodeAudioData(b, ok, no))).then(go).catch(() => { pyre.bus = null; }); },
    gong() { voice('gong', { vol: .7, send: .6 }); },
    async render(sec, tune, heat) { const C = new OfflineAudioContext(2, 44100 * sec, 44100), keep = [ctx, out, music, fx, wet]; ctx = C; graph(C); if (!Object.keys(bufs).length) await load(C); Object.assign(q, { tune, bar: 0, note: 0, heat }); const T = TUNES[tune], b = 60 / T.bpm; for (let t = .2; t < sec; t += 16 * b) phrase(T, t, b); const r = await C.startRendering();[ctx, out, music, fx, wet] = keep; return r; },
    state: () => ctx?.state, loaded: () => Object.keys(bufs).length,
  };
  document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend().catch(() => {}); else ctx.resume().catch(() => {}); });
  return api;
}
