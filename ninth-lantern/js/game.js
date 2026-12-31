import * as R from './rules.js?v=3';
import { makeScene } from './scene.js?v=3';
import { makeAudio } from './audio.js?v=3';
const $ = q => document.querySelector(q), KEY = 'ninth-lantern-v1', TEST = new URLSearchParams(location.search).has('test');
const RUN = [
  { pick: ['steps'], copies: 2, knots: 2, bright: 170, special: { gold: 1, ember: 1 }, note: 'A gentle start. You can always finish it.' },
  { pick: ['lotus', 'bridge'], copies: 4, knots: 5, bright: 340, special: { gold: 2, ember: 1, night: 2, jade: 1 }, note: 'Four of each now. Choose your pairs.' },
  { pick: ['gate', 'pagoda', 'peaks'], copies: 4, knots: 5, bright: 480, special: { gold: 2, ember: 2, night: 4, jade: 2 }, note: 'A tall one. Dig out the high stacks.' }];
const store = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })();
const set = { music: false, sound: true, notes: true, place: 'garden', black: false, links: true, dim: true, calm: matchMedia('(prefers-reduced-motion:reduce)').matches, ...store.set }; if (!store.set?.v) set.music = false; set.v = 3;
let run = store.run || null, best = store.best || {}, s = null, chosen = -1, history = [], busy = false, view = null, hintTimer, saved = true;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ set, run, best, board: s && run ? { ...s, history, undos: s.undos } : null })); saved = true; } catch { if (saved) coach('This browser is not saving progress.'); saved = false; } };
const snd = makeAudio(set);
// One line of help. Passing remarks give way to the standing advice after a moment.
let coachTimer; const coach = (t, stay) => { const c = $('#coach'); if (c.textContent !== t) c.textContent = t; clearTimeout(coachTimer); if (!stay) coachTimer = setTimeout(() => { if (s && s.on.some(Boolean) && $('#app').dataset.screen === 'play') coach(advice(), true); }, 2600); };
const advice = () => !s.moves ? 'Drag a tile onto its twin, or tap both.' : s.thread ? `Next for +${R.STEP * (s.thread + 1)}: any ${R.NAMES[R.suitOf(s.last)]}, or any ${R.numberOf(s.last)}` : 'Match any pair to start a streak.';
const pan = i => { const p = view.where(i); return p ? p[0] / innerWidth * 2 - 1 : 0; };

function layout() { const app = $('#app'), a = app.getBoundingClientRect(), playing = app.dataset.screen === 'play'; let r; if (playing) r = $('#space').getBoundingClientRect(); else { const t = $('#tag').getBoundingClientRect().bottom, f = $('.foot').getBoundingClientRect().top; r = { left: a.left, width: a.width, top: t + 10, height: Math.max(120, f - t - 20) }; }
  view.resize({ x: r.left, y: r.top, w: Math.min(innerWidth, a.width), h: r.height });
  const l = $('.threadline').getBoundingClientRect(); Object.assign(view.strand, { x0: a.left + 10, x1: a.right - (innerWidth < 360 ? 92 : 104), y: l.top + 2, show: playing }); const f = $('#lamps').getBoundingClientRect(); Object.assign(view.flames, { x: f.left + 11, y: f.top + 21, show: playing }); }
const go = n => { $('#app').dataset.screen = n; opts.tray = n === 'play'; layout(); };

function hud() {
  $('#kept').text = String(run.kept + s.kept); $('#risk').textContent = s.thread ? `Streak ${s.thread}: ${s.pot}` : ''; view.strand.beads = s.thread; view.flames.n = run.flames; { const c = $('#last'), f = s.thread ? s.last : null; c.hidden = f == null; if (f != null) { c.style.backgroundPosition = `${f % 7 / 6 * 100}% ${Math.floor(f / 7) / 4 * 100}%`; c.setAttribute('aria-label', `Last match: ${R.nameOf(f)}`); } } $('#lamps').setAttribute('aria-label', `${run.flames} ${run.flames === 1 ? 'flame' : 'flames'} left`);
  $('#undos').textContent = s.undos; $('#undo').setAttribute('aria-label', `Undo, ${s.undos} left`); $('#undo').disabled = !history.length || !s.undos; mark();
}
// Soft light on tiles that keep the thread going, and shade on tiles that are boxed in
function mark() { s.P.forEach((_, i) => { if (!s.on[i] || !view.has(i)) return; const f = R.isFree(s.P, s.on, i) || (chosen >= 0 && R.opens(s, chosen, i)); view.setDim(i, set.dim && !f); const k = f && R.isFree(s.P, s.on, i) && set.links && s.thread ? R.preview(s, i) : ''; view.rim(i, i === chosen ? 1 : k === 'link' ? .42 : 0); }); }
function talk(e) {
  if (e.swept) return coach('Ember! It blasted another pair away.');
  if (e.kind === 'break' && e.lost >= 15) return coach(`Streak broken. ${e.gained} banked, ${e.lost} lost.`);
  if (e.kind === 'knot') return coach(e.tied ? `Banked ${e.gained}! Start a new streak.` : 'Winds and dragons bank a streak.');
  if (e.gold) return coach('Gold. That one counted double.');
  if (e.jade && s.thread > 1) return coach('Jade. It keeps any streak going.');
  if (s.thread >= 4 && s.thread % 2 === 0) return coach(`A wind or dragon pair would bank ${s.pot}.`);
  coach(advice(), true);
}
function teach() { set.taught = true; save(); show(`${h2('Streaks')}<p>You matched <b>${R.nameOf(s.last)}</b>. Now keep it going.</p><ul class="how"><li><b>Match any ${R.NAMES[R.suitOf(s.last)]}, or any ${R.numberOf(s.last)}, next.</b> Each match in a row is worth 10 more: 10, 20, 30, 40.</li><li><b>Bank it</b> with a pair of winds or dragons. The points are then safe.</li><li><b>Match anything else</b> and the streak breaks. You keep half.</li></ul><p class="soft small">Tiles that continue your streak glow softly. The line at the bottom always says what comes next.</p><button class="plate wide" id="ok">Got it</button>`, { '#ok': hide }); }
function tap(i) {
  if (busy) return; if (i < 0 || !s.on[i]) { if (chosen >= 0) { view.lift(chosen, 0); chosen = -1; mark(); } return; }
  if (chosen >= 0 && chosen !== i && s.face[chosen] === s.face[i] && R.opens(s, chosen, i)) return take(chosen, i);
  if (!R.isFree(s.P, s.on, i)) { view.nope(i); snd.locked(pan(i)); return boxed(i); }
  if (chosen === i) { view.lift(i, 0); chosen = -1; return mark(); }
  if (chosen >= 0 && s.face[chosen] === s.face[i]) return take(chosen, i);
  if (chosen >= 0) view.lift(chosen, 0); const was = chosen; chosen = i; view.lift(i, 1); mark();
  if (was >= 0) coach(`${R.nameOf(s.face[was])} and ${R.nameOf(s.face[i])} don't match.`); else if (!s.moves) coach(`${R.nameOf(s.face[i])}. Now find its twin.`);
}
function take(a, b) {
  const keep = JSON.stringify({ on: s.on, last: s.last, thread: s.thread, pot: s.pot, kept: s.kept, best: s.best, moves: s.moves, P: s.P, face: s.face, mat: s.mat }), e = R.match(s, a, b); if (!e) return; history.push(keep); s.gone = [...(s.gone || []), e.swept ? 4 : 2].slice(-12); if (history.length > 12) history.shift(); chosen = -1; clearTimeout(hintTimer);
  const opened = () => { if (!s) return; const l = R.reveal(s); if (l.length) { for (const i of l) view.reveal(i); snd.reveal(); save(); } };
  const n = s.thread, from = view.lastPoint, x = pan(a), tied = e.tied; view.join(a, b, { power: e.kind === 'knot' ? 4 : Math.min(6, n), impact: p => {
    snd.slam(x); navigator.vibrate?.(14); if (e.kind === 'knot') { if (set.notes) snd.knot(tied); if (tied) { for (let i = 0; i < Math.min(9, tied); i++) view.cord(view.beadAt(i), centre('#kept'), { ms: 420 + i * 60, w: .7, bow: 20 }); } } else { if (e.kind === 'break' && e.lost >= 15 && set.notes) snd.snap(); setTimeout(() => snd.note(n, x), 90); if (from && e.kind === 'link') view.cord(from, p, { w: 1 + n * .08 }); view.cord(p, view.beadAt(n - 1), { ms: 560, w: .8, done: () => { view.strand.pop = 1; } }); }
    view.lastPoint = e.kind === 'knot' ? null : p;
    if (e.gold) view.burst(p, 6); if (e.ember) setTimeout(() => { snd.blast(x); navigator.vibrate?.([20, 40, 30]); view.blast(p, e.swept, opened); if (!e.swept) opened(); mark(); }, 210); else opened(); } });
  snd.heat(n >= 5 ? 3 : n >= 3 ? 2 : 0); hud(); talk(e); save();
  if (!set.taught && !TEST && s.thread === 1 && !e.clear) setTimeout(() => { if (s?.thread && $('#veil').hidden && !hold) teach(); }, 1500);
  if (e.clear) { busy = true; setTimeout(cleared, e.ember ? 2200 : 1500); } else if (e.stuck) { busy = true; setTimeout(stuck, e.ember ? 2000 : 1300); }
}
// Dragging. A short touch is a tap; anything longer picks the tile up.
let hold = null;
function down(e) {
  if (hold || !s || $('#app').dataset.screen !== 'play') return; const i = view.pick(e.clientX, e.clientY); if (i < 0 && view.stir(e.clientX, e.clientY)) { hold = { id: e.pointerId, stir: true }; try { $('#table').setPointerCapture(e.pointerId); } catch {} return; } if (busy) return; if (i < 0 || !s.on[i]) return tap(-1);
  hold = { id: e.pointerId, i, x: e.clientX, y: e.clientY, free: R.isFree(s.P, s.on, i), touch: e.pointerType === 'touch', near: -1, twins: s.face.map((f, j) => j).filter(j => j !== i && s.on[j] && s.face[j] === s.face[i] && R.opens(s, i, j)) }; try { $('#table').setPointerCapture(e.pointerId); } catch {}
}
function move(e) {
  const h = hold; if (!h || e.pointerId !== h.id) return; if (h.stir) return view.stirTo(e.clientX, e.clientY);
  if (!h.moved) { if (Math.hypot(e.clientX - h.x, e.clientY - h.y) < 7) return; h.moved = true; if (chosen >= 0 && chosen !== h.i) view.lift(chosen, 0); chosen = h.free ? h.i : -1; view.grab(h.i, h.x, h.y, !h.free, h.touch); clearTimeout(hintTimer); mark(); if (!h.free) { snd.locked(pan(h.i)); boxed(h.i); } }
  view.drag(h.i, e.clientX, e.clientY); if (h.free) { const n = view.over(h.i, h.twins); if (n !== h.near) { h.near = n; mark(); if (n >= 0) view.rim(n, 1, 70); } }
}
function up(e) {
  const h = hold; if (!h || e.pointerId !== h.id) return; hold = null; if (h.stir) return view.stirEnd(); if (!h.moved) return e.type === 'pointercancel' ? null : tap(h.i); if (!h.free) return view.release(h.i);
  const n = view.over(h.i, h.twins); if (n >= 0 && e.type !== 'pointercancel') return take(h.i, n); chosen = -1; view.release(h.i); mark();
  const o = view.over(h.i, R.freeTiles(s.P, s.on)); if (o >= 0 && s.face[o] !== s.face[h.i]) coach(`${R.nameOf(s.face[h.i])} and ${R.nameOf(s.face[o])} don't match.`);
}
const boxed = i => coach(R.neighbours(s.P)[i].up.some(j => s.on[j]) ? 'Locked. There\'s a tile on top.' : 'Locked. It\'s boxed in on both sides.');
const centre = q => { const r = $(q).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
const lay = (how, keep = 0) => { R.reveal(s); return view.show(s.P, s.face, s.on, how, keep, s.mat, i => R.hidden(s, i)); };
function undo() { if (busy || hold || !history.length || !s.undos) return; const u = s.undos - 1; Object.assign(s, JSON.parse(history.pop())); s.undos = u; const n = s.gone?.pop() || 2; chosen = -1; view.lastPoint = null; lay('cut', n); hud(); coach('Taken back.'); save(); }
function hint() { if (busy || hold) return; const m = R.pairs(s); if (!m.length) return; if (chosen >= 0) { view.lift(chosen, 0); chosen = -1; } mark(); const score = p => ({ link: 3, knot: s.thread >= 3 ? 4 : 1, start: 2, break: 0 })[R.preview(s, p[0])], p = m.sort((a, b) => score(b) - score(a))[0]; for (const i of p) { view.rim(i, 1); view.nope(i); } coach(`Try ${R.nameOf(s.face[p[0]])}.`); clearTimeout(hintTimer); hintTimer = setTimeout(mark, 1600); }

function board(n) {
  const b = RUN[n]; run.board = n; const L = b.pick[Math.floor(R.random(run.seed + n * 77)() * b.pick.length)]; s = R.deal(L, run.seed + n * 1013, b); R.enchant(s, b.special, run.seed + n * 31); s.undos = 3; s.gone = []; history = []; chosen = -1; busy = true; view.lastPoint = null; go('play'); hud(); snd.tune(n % 2); snd.heat(0); coach(`${R.LAYOUTS[L].name}, board ${n + 1} of ${RUN.length}. ${n ? '' : b.note}`);
  const wait = lay('deal'); hud(); save(); setTimeout(() => { busy = false; if (!s.moves) n ? coach(b.note) : coach(advice(), true); }, wait + (n ? 900 : 0));
}
function resume(b) { s = b; history = b.history || []; delete s.history; chosen = -1; busy = false; view.lastPoint = null; go('play'); lay('cut'); hud(); snd.tune(run.board % 2); coach(advice(), true); if (!s.on.some(Boolean)) cleared(); else if (!R.pairs(s).length) stuck(); }
function begin() { run = { seed: TEST ? 7 : Date.now() % 1e9, board: 0, kept: 0, flames: 3, best: 0 }; board(0); }

const show = (h, fn = {}) => { $('#panel').innerHTML = h; $('#veil').hidden = false; for (const [q, f] of Object.entries(fn)) $('#panel').querySelector(q).onclick = f; $('#panel').querySelector('button')?.focus({ preventScroll: true }); }, hide = () => { $('#veil').hidden = true; };
const h2 = t => `<h2><gold-text size="22" center>${t}</gold-text></h2>`;
function cleared() {
  const b = RUN[run.board], bright = s.kept >= b.bright, end = run.board === RUN.length - 1, was = best[s.layout] || 0; best[s.layout] = Math.max(was, s.kept); snd.gong(); snd.heat(0);
  const done = () => { hide(); run.kept += s.kept; run.best = Math.max(run.best, s.best); };
  show(`${h2(end ? 'Lanterns lit' : 'Board cleared')}<p class="score"><gold-text size="44" center>${s.kept}</gold-text></p><p>${bright ? 'A bright lantern. That is a strong score for this board.' : `A bright lantern needs ${b.bright}. Longer streaks, banked with a wind or dragon, get you there.`}</p><p class="soft">Longest streak ${s.best}${was && s.kept > was ? '. A new best here.' : was ? `. Your best here is ${was}.` : '.'}</p>${end ? `<p>You kept ${run.kept + s.kept} over three boards. This is the end of the test.</p>` : ''}<button class="plate wide" id="next">${end ? 'Play a new run' : 'Next board'}</button>${end ? '<button class="line" id="home">Title screen</button>' : ''}`,
    { '#next': () => { done(); if (end) begin(); else board(run.board + 1); }, ...(end ? { '#home': () => { done(); run = null; s = null; save(); title(); } } : {}) });
}
function stuck() {
  snd.heat(0); const f = run.flames;
  show(`${h2(f ? 'No pairs left' : 'The flames are out')}<p>${f ? `One flame will mix the tiles into a board you can clear. You have ${f}.` : 'You can take a move back, or play this board again.'}</p>${f ? '<button class="plate wide" id="mix">Use a flame</button>' : '<button class="plate wide" id="again">Play this board again</button>'}${history.length && s.undos ? `<button class="line" id="back">Take back a move (${s.undos} left)</button>` : ''}`, {
    ...(f ? { '#mix': () => { hide(); run.flames--; const lost = s.pot - Math.floor(s.pot / 2); R.reshuffle(s, run.seed + s.moves * 31 + f); history = []; view.lastPoint = null; const w = lay('deal'); hud(); coach(lost ? `Mixed. The streak broke. ${lost} lost.` : 'Mixed. This one can be cleared.'); save(); busy = true; setTimeout(() => { busy = false; }, w); } } : { '#again': () => { hide(); run.flames = 1; run.seed++; board(run.board); } }),
    ...(history.length && s.undos ? { '#back': () => { hide(); busy = false; undo(); } } : {}) });
}
const PLACES = [['garden', 'Garden'], ['rain', 'Rain'], ['fire', 'Fire'], ['off', 'Off']];
function settings() {
  const row = (k, t) => `<label class="set"><span>${t}</span><input type="checkbox" role="switch" class="switch" data-k="${k}" ${set[k] ? 'checked' : ''}></label>`;
  show(`${h2('Settings')}<p class="lab">Background sound</p><div class="seg">${PLACES.map(([k, t]) => `<button class="pick" data-p="${k}" aria-pressed="${set.place === k}">${t}</button>`).join('')}</div>${row('sound', 'Tile sounds')}${row('notes', 'A note for each match')}${row('music', 'Music')}${row('black', 'Black tile backs')}${row('links', 'Light up streak tiles')}${row('dim', 'Shade locked tiles')}${row('calm', 'Fewer effects')}<button class="plate wide" id="ok">Done</button><button class="line" id="rules">How to play</button><button class="line" id="quit">Title screen</button>`, { '#ok': hide, '#rules': () => how(), '#quit': () => { hide(); save(); title(); } });
  for (const c of $('#panel').querySelectorAll('[data-k]')) c.onchange = () => { set[c.dataset.k] = c.checked; opts.calm = set.calm; if (c.dataset.k === 'black') { opts.black = set.black; view.setBacks(); } sync(); };
  for (const c of $('#panel').querySelectorAll('[data-p]')) c.onclick = () => { set.place = c.dataset.p; for (const o of $('#panel').querySelectorAll('[data-p]')) o.setAttribute('aria-pressed', String(o === c)); sync(); };
}
// Full screen. Phones and tablets that allow it do it on Play. iPhone Safari doesn't, so show the Home Screen way.
const root = document.documentElement, canFull = !!(document.fullscreenEnabled && root.requestFullscreen), alone = () => matchMedia('(display-mode:standalone),(display-mode:fullscreen)').matches || navigator.standalone === true, small = matchMedia('(pointer:coarse)').matches;
const goFull = () => { if (canFull && small && !alone() && !document.fullscreenElement) root.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); };
function fullHelp() { show(`${h2('Play full screen')}<p>iPhone browsers don't let a game do this by itself. Adding it to your Home Screen does, and gives the board much more room.</p><ul class="how"><li>In Safari, tap <b>Share</b>.</li><li>Tap <b>Add to Home Screen</b>, then <b>Add</b>.</li><li>Open Ninth Lantern from its new icon.</li></ul><p class="soft small">The icon keeps its own progress, so finish this board first if you want to.</p><button class="plate wide" id="ok">Got it</button>`, { '#ok': hide }); }
const sync = () => { snd.apply(); if (s && $('#app').dataset.screen === 'play') mark(); save(); };
function how() { show(`${h2('How to play')}<ul class="how"><li><b>Match two tiles that look the same.</b> Drag one onto the other, or tap both. Each needs nothing on top and a free left or right side.</li><li><b>Lifting a tile frees the one it was covering.</b> So a tile can match its twin underneath.</li><li><b>Build a streak.</b> Follow each pair with the same suit or the same number. Each one in a row is worth 10 more.</li><li><b>Bank it</b> with a wind or dragon pair. Match anything else and the streak breaks, and you keep half.</li><li><b>No pairs left?</b> A flame mixes the tiles.</li></ul><p class="lab"><b>Special tiles</b></p><ul class="how"><li><b>Gold</b> is worth double.</li><li><b>Jade</b> keeps any streak going.</li><li><b>Ember</b> blasts another pair off the board.</li><li><b>Night</b> hides its face until it's free.</li></ul><p class="soft small">They match by their face, like any other tile. E, S, W and N are winds. A diamond means a dragon.</p><button class="plate wide" id="ok">Got it</button>`, { '#ok': hide }); }

const opts = { calm: set.calm, tray: false, black: set.black }, SHOW = { P: [[0, 1, 0], [2, 1, 0], [4, 1, 0], [1, 1, 1], [3, 1, 1], [2, 1, 2]], face: [0, 9, 33, 30, 4, 32] };
function title() { s = null; go('title'); view.strand.beads = 0; view.show(SHOW.P, SHOW.face, SHOW.P.map(() => true)); const b = readBoard(); $('#go').textContent = run && b ? 'Carry on' : 'Play'; $('#go').disabled = false; $('#fresh').hidden = !(run && b); }
const readBoard = () => { try { const b = JSON.parse(localStorage.getItem(KEY))?.board; return b && Array.isArray(b.P) && b.P.length === b.face.length && b.P.length === b.on.length && R.LAYOUTS[b.layout] ? b : null; } catch { return null; } };
(async () => {
  try { view = await makeScene($('#table'), $('#light'), opts); } catch (e) { console.error(e); $('#tag').textContent = 'This browser could not draw the table. Try Safari or Chrome, up to date.'; $('#go').textContent = 'Try again'; $('#go').disabled = false; $('#go').onclick = () => location.reload(); return; }
  $('#full').hidden = alone() || canFull || !small; $('#full').onclick = fullHelp; addEventListener('resize', () => layout()); title();
  addEventListener('pointerdown', () => snd.start(), true);
  $('#table').addEventListener('pointerdown', down); for (const [n, f] of [['pointermove', move], ['pointerup', up], ['pointercancel', up]]) $('#table').addEventListener(n, f); view.onhit(h => snd.hit(h));
  $('#go').onclick = () => { snd.start(); goFull(); const b = readBoard(); run && b ? resume(b) : begin(); }; $('#fresh').onclick = () => { goFull(); begin(); }; $('#how').onclick = how; $('#menu').onclick = settings; $('#undo').onclick = undo; $('#hint').onclick = hint;
  if (TEST) window.NL = { get s() { return s; }, get run() { return run; }, get busy() { return busy; }, R, view, snd, tap, set };
})();
