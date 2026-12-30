import * as R from './rules.js?v=2';
import { makeScene } from './scene.js?v=2';
import { makeAudio } from './audio.js?v=2';
const $ = q => document.querySelector(q), KEY = 'ninth-lantern-v1', TEST = new URLSearchParams(location.search).has('test');
const RUN = [
  { pick: ['steps'], copies: 2, knots: 2, bright: 170, note: 'A gentle start. You can always finish this one.' },
  { pick: ['lotus', 'bridge'], copies: 4, knots: 5, bright: 350, note: 'Four of each tile now. Choose which pair to take.' },
  { pick: ['gate', 'pagoda', 'peaks'], copies: 4, knots: 5, bright: 480, note: 'A tall one. Dig out the high stacks early.' }];
const store = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })();
const set = { music: true, sound: true, links: true, dim: true, calm: matchMedia('(prefers-reduced-motion:reduce)').matches, ...store.set };
let run = store.run || null, best = store.best || {}, s = null, chosen = -1, history = [], busy = false, view = null, hintTimer, saved = true;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ set, run, best, board: s && run ? { ...s, history, undos: s.undos } : null })); saved = true; } catch { if (saved) coach('This browser is not saving progress.'); saved = false; } };
const snd = makeAudio(set);
const coach = t => { const c = $('#coach'); if (c.textContent !== t) c.textContent = t; };
const pan = i => { const p = view.where(i); return p ? p[0] / innerWidth * 2 - 1 : 0; };

function layout() { const app = $('#app'), a = app.getBoundingClientRect(), playing = app.dataset.screen === 'play'; let r; if (playing) r = $('#space').getBoundingClientRect(); else { const t = $('#tag').getBoundingClientRect().bottom, f = $('.foot').getBoundingClientRect().top; r = { left: a.left, width: a.width, top: t + 10, height: Math.max(120, f - t - 20) }; }
  view.resize({ x: r.left, y: r.top, w: Math.min(innerWidth, a.width), h: r.height });
  const l = $('.threadline').getBoundingClientRect(); Object.assign(view.strand, { x0: a.left + 16, x1: a.right - 16, y: l.top - 15, show: playing }); const f = $('#lamps').getBoundingClientRect(); Object.assign(view.flames, { x: f.left + 11, y: f.top + 21, show: playing }); }
const go = n => { $('#app').dataset.screen = n; opts.tray = n === 'play'; layout(); };

function hud() {
  $('#kept').text = String(run.kept + s.kept); $('#where').textContent = `Board ${run.board + 1} of ${RUN.length}: ${R.LAYOUTS[s.layout].name}`;
  $('#risk').textContent = s.pot ? `${s.pot} at risk` : s.kept || s.moves ? 'No thread' : ''; view.strand.beads = s.thread; view.flames.n = run.flames; $('#lamps').setAttribute('aria-label', `${run.flames} ${run.flames === 1 ? 'flame' : 'flames'} left`);
  $('#undo span').textContent = `Undo ${s.undos}`; $('#undo').disabled = !history.length || !s.undos; mark();
}
// Soft light on tiles that keep the thread going, and shade on tiles that are boxed in
function mark() { s.P.forEach((_, i) => { if (!s.on[i] || !view.has(i)) return; const f = R.isFree(s.P, s.on, i); view.setDim(i, set.dim && !f); const k = f && set.links && s.thread ? R.preview(s, i) : ''; view.rim(i, i === chosen ? 1 : k === 'link' ? .42 : 0); }); }
const words = { start: 'Next, find a pair with the same suit or the same number.', link: '' };
function talk(e) {
  if (e.kind === 'break' && e.lost >= 15) return coach(`The thread broke. You kept ${e.gained} and lost ${e.lost}.`);
  if (e.kind === 'knot') return coach(e.tied ? `Knot tied. ${e.gained} kept safe.` : 'Winds and dragons tie knots. Save them for a long thread.');
  if (e.kind === 'start' || s.thread === 1) return coach(words.start);
  if (s.thread === 2) return coach('Same suit or same number. The thread grows.');
  if (s.thread >= 3) coach(`Thread of ${s.thread}. A wind or dragon pair would tie it off and keep ${s.pot}.`);
}
function tap(i) {
  if (busy) return; if (i < 0 || !s.on[i]) { if (chosen >= 0) { view.lift(chosen, 0); chosen = -1; mark(); } return; }
  if (!R.isFree(s.P, s.on, i)) { view.nope(i); return boxed(i); }
  if (chosen === i) { view.lift(i, 0); chosen = -1; return mark(); }
  if (chosen >= 0 && s.face[chosen] === s.face[i]) return take(chosen, i);
  if (chosen >= 0) view.lift(chosen, 0); const was = chosen; chosen = i; view.lift(i, 1); mark();
  if (was >= 0) coach(`${R.nameOf(s.face[was])} and ${R.nameOf(s.face[i])} are different.`); else if (!s.moves) coach(`${R.nameOf(s.face[i])}. Now find its twin.`);
}
function take(a, b) {
  const keep = JSON.stringify({ on: s.on, last: s.last, thread: s.thread, pot: s.pot, kept: s.kept, best: s.best, moves: s.moves, P: s.P, face: s.face }), e = R.match(s, a, b); if (!e) return; history.push(keep); if (history.length > 12) history.shift(); chosen = -1; clearTimeout(hintTimer);
  const n = s.thread, from = view.lastPoint, x = pan(a), tied = e.tied; view.join(a, b, { power: e.kind === 'knot' ? 4 : Math.min(6, n), impact: p => {
    snd.slam(x); navigator.vibrate?.(14); if (e.kind === 'knot') { snd.knot(tied); if (tied) { for (let i = 0; i < Math.min(9, tied); i++) view.cord(view.beadAt(i), centre('#kept'), { ms: 420 + i * 60, w: .7, bow: 20 }); } } else { if (e.kind === 'break' && e.lost >= 15) snd.snap(); setTimeout(() => snd.note(n, x), 90); if (from && e.kind === 'link') view.cord(from, p, { w: 1 + n * .08 }); view.cord(p, view.beadAt(n - 1), { ms: 560, w: .8, done: () => { view.strand.pop = 1; } }); }
    view.lastPoint = e.kind === 'knot' ? null : p; } });
  snd.heat(n >= 5 ? 3 : n >= 3 ? 2 : 0); hud(); talk(e); save();
  if (e.clear) { busy = true; setTimeout(cleared, 1500); } else if (e.stuck) { busy = true; setTimeout(stuck, 1300); }
}
// Dragging. A short touch is a tap; anything longer picks the tile up.
let hold = null;
function down(e) {
  if (hold || !s || $('#app').dataset.screen !== 'play' || busy) return; const i = view.pick(e.clientX, e.clientY); if (i < 0 || !s.on[i]) return tap(-1);
  hold = { id: e.pointerId, i, x: e.clientX, y: e.clientY, free: R.isFree(s.P, s.on, i), touch: e.pointerType === 'touch', near: -1, twins: s.face.map((f, j) => j).filter(j => j !== i && s.on[j] && s.face[j] === s.face[i] && R.isFree(s.P, s.on, j)) }; try { $('#table').setPointerCapture(e.pointerId); } catch {}
}
function move(e) {
  const h = hold; if (!h || e.pointerId !== h.id) return;
  if (!h.moved) { if (Math.hypot(e.clientX - h.x, e.clientY - h.y) < 7) return; h.moved = true; if (chosen >= 0 && chosen !== h.i) view.lift(chosen, 0); chosen = h.free ? h.i : -1; view.grab(h.i, h.x, h.y, !h.free, h.touch); clearTimeout(hintTimer); mark(); if (!h.free) boxed(h.i); }
  view.drag(h.i, e.clientX, e.clientY); if (h.free) { const n = view.over(h.i, h.twins); if (n !== h.near) { h.near = n; mark(); if (n >= 0) view.rim(n, 1, 70); } }
}
function up(e) {
  const h = hold; if (!h || e.pointerId !== h.id) return; hold = null; if (!h.moved) return e.type === 'pointercancel' ? null : tap(h.i); if (!h.free) return view.release(h.i);
  const n = view.over(h.i, h.twins); if (n >= 0 && e.type !== 'pointercancel') return take(h.i, n); chosen = -1; view.release(h.i); mark();
  const o = view.over(h.i, R.freeTiles(s.P, s.on)); if (o >= 0 && s.face[o] !== s.face[h.i]) coach(`${R.nameOf(s.face[h.i])} and ${R.nameOf(s.face[o])} are different.`);
}
const boxed = i => coach(R.neighbours(s.P)[i].up.some(j => s.on[j]) ? 'That tile has another on top of it.' : 'That tile is boxed in on both sides.');
const centre = q => { const r = $(q).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
function undo() { if (busy || hold || !history.length || !s.undos) return; const u = s.undos - 1; Object.assign(s, JSON.parse(history.pop())); s.undos = u; chosen = -1; view.lastPoint = null; view.show(s.P, s.face, s.on, 'cut', 2); hud(); coach('Taken back.'); save(); }
function hint() { if (busy || hold) return; const m = R.pairs(s); if (!m.length) return; if (chosen >= 0) { view.lift(chosen, 0); chosen = -1; } mark(); const score = p => ({ link: 3, knot: s.thread >= 3 ? 4 : 1, start: 2, break: 0 })[R.preview(s, p[0])], p = m.sort((a, b) => score(b) - score(a))[0]; for (const i of p) { view.rim(i, 1); view.nope(i); } coach(`Try ${R.nameOf(s.face[p[0]])}.`); clearTimeout(hintTimer); hintTimer = setTimeout(mark, 1600); }

function board(n) {
  const b = RUN[n]; run.board = n; const L = b.pick[Math.floor(R.random(run.seed + n * 77)() * b.pick.length)]; s = R.deal(L, run.seed + n * 1013, b); s.undos = 3; history = []; chosen = -1; busy = true; view.lastPoint = null; go('play'); hud(); snd.tune(n % 2); snd.heat(0); coach(b.note);
  const wait = view.show(s.P, s.face, s.on, 'deal'); hud(); save(); setTimeout(() => { busy = false; if (!n) coach('Drag a tile onto its twin, or tap them both. Each needs a free side.'); }, wait);
}
function resume(b) { s = b; history = b.history || []; delete s.history; chosen = -1; busy = false; view.lastPoint = null; go('play'); view.show(s.P, s.face, s.on); hud(); snd.tune(run.board % 2); coach(s.thread ? `Your thread is ${s.thread} long, with ${s.pot} at risk.` : 'Carry on where you left off.'); if (!s.on.some(Boolean)) cleared(); else if (!R.pairs(s).length) stuck(); }
function begin() { run = { seed: TEST ? 7 : Date.now() % 1e9, board: 0, kept: 0, flames: 3, best: 0 }; board(0); }

const show = (h, fn = {}) => { $('#panel').innerHTML = h; $('#veil').hidden = false; for (const [q, f] of Object.entries(fn)) $('#panel').querySelector(q).onclick = f; $('#panel').querySelector('button')?.focus({ preventScroll: true }); }, hide = () => { $('#veil').hidden = true; };
const h2 = t => `<h2><gold-text size="22" center>${t}</gold-text></h2>`;
function cleared() {
  const b = RUN[run.board], bright = s.kept >= b.bright, end = run.board === RUN.length - 1, was = best[s.layout] || 0; best[s.layout] = Math.max(was, s.kept); snd.gong(); snd.heat(0);
  const done = () => { hide(); run.kept += s.kept; run.best = Math.max(run.best, s.best); };
  show(`${h2(end ? 'Lanterns lit' : 'Board cleared')}<p class="score"><gold-text size="44" center>${s.kept}</gold-text></p><p>${bright ? 'A bright lantern. That is a strong score for this board.' : `A bright lantern needs ${b.bright}. Longer threads, tied with a wind or dragon, get you there.`}</p><p class="soft">Longest thread ${s.best}${was && s.kept > was ? '. A new best here.' : was ? `. Your best here is ${was}.` : '.'}</p>${end ? `<p>You kept ${run.kept + s.kept} over three boards. This is the end of the test.</p>` : ''}<button class="plate wide" id="next">${end ? 'Play a new run' : 'Next board'}</button>${end ? '<button class="line" id="home">Title screen</button>' : ''}`,
    { '#next': () => { done(); if (end) begin(); else board(run.board + 1); }, ...(end ? { '#home': () => { done(); run = null; s = null; save(); title(); } } : {}) });
}
function stuck() {
  snd.heat(0); const f = run.flames;
  show(`${h2(f ? 'No pairs left' : 'The flames are out')}<p>${f ? `One flame will mix the tiles into a board you can clear. You have ${f}.` : 'You can take a move back, or play this board again.'}</p>${f ? '<button class="plate wide" id="mix">Use a flame</button>' : '<button class="plate wide" id="again">Play this board again</button>'}${history.length && s.undos ? `<button class="line" id="back">Take back a move (${s.undos} left)</button>` : ''}`, {
    ...(f ? { '#mix': () => { hide(); run.flames--; const lost = s.pot - Math.floor(s.pot / 2); R.reshuffle(s, run.seed + s.moves * 31 + f); history = []; view.lastPoint = null; const w = view.show(s.P, s.face, s.on, 'deal'); hud(); coach(lost ? `Mixed. The thread broke and ${lost} was lost.` : 'Mixed. This one can be cleared.'); save(); busy = true; setTimeout(() => { busy = false; }, w); } } : { '#again': () => { hide(); run.flames = 1; run.seed++; board(run.board); } }),
    ...(history.length && s.undos ? { '#back': () => { hide(); busy = false; undo(); } } : {}) });
}
function settings() {
  const row = (k, t) => `<label class="set"><span>${t}</span><input type="checkbox" role="switch" class="switch" data-k="${k}" ${set[k] ? 'checked' : ''}></label>`;
  show(`${h2('Settings')}${row('music', 'Music')}${row('sound', 'Tile sounds')}${row('links', 'Light up tiles that link')}${row('dim', 'Shade boxed-in tiles')}${row('calm', 'Fewer effects')}<button class="plate wide" id="ok">Done</button><button class="line" id="rules">How to play</button><button class="line" id="quit">Title screen</button>`, { '#ok': hide, '#rules': () => how(), '#quit': () => { hide(); save(); title(); } });
  for (const c of $('#panel').querySelectorAll('[data-k]')) c.onchange = () => { set[c.dataset.k] = c.checked; opts.calm = set.calm; sync(); };
}
const sync = () => { snd.apply(); $('#mute').setAttribute('aria-pressed', String(!set.music)); $('#mute span').textContent = set.music ? 'Music on' : 'Music off'; if (s && $('#app').dataset.screen === 'play') mark(); save(); };
function how() { show(`${h2('How to play')}<ul class="how"><li><b>Match two tiles that look the same.</b> Drag one onto the other, or tap both. Each needs nothing on top and a free left or right side.</li><li><b>Grow the thread.</b> If your next pair shares a suit or a number with the last, each match is worth more.</li><li><b>Tie a knot.</b> A wind or dragon pair keeps everything on the thread. Break it instead and you lose half.</li><li><b>No pairs left?</b> A flame mixes the tiles. You have three.</li></ul><p class="soft small">The number in the corner is the tile's number. E, S, W and N are winds. A diamond means a dragon.</p><button class="plate wide" id="ok">Got it</button>`, { '#ok': hide }); }

const opts = { calm: set.calm, tray: false }, SHOW = { P: [[0, 1, 0], [2, 1, 0], [4, 1, 0], [1, 1, 1], [3, 1, 1], [2, 1, 2]], face: [0, 9, 33, 30, 4, 32] };
function title() { s = null; go('title'); view.strand.beads = 0; view.show(SHOW.P, SHOW.face, SHOW.P.map(() => true)); const b = readBoard(); $('#go').textContent = run && b ? 'Carry on' : 'Play'; $('#go').disabled = false; $('#fresh').hidden = !(run && b); }
const readBoard = () => { try { const b = JSON.parse(localStorage.getItem(KEY))?.board; return b && Array.isArray(b.P) && b.P.length === b.face.length && b.P.length === b.on.length && R.LAYOUTS[b.layout] ? b : null; } catch { return null; } };
(async () => {
  try { view = await makeScene($('#table'), $('#light'), opts); } catch (e) { console.error(e); $('#tag').textContent = 'This browser could not draw the table. Try Safari or Chrome, up to date.'; $('#go').textContent = 'Try again'; $('#go').disabled = false; $('#go').onclick = () => location.reload(); return; }
  sync0(); addEventListener('resize', () => layout()); title();
  addEventListener('pointerdown', () => snd.start(), true);
  $('#table').addEventListener('pointerdown', down); for (const [n, f] of [['pointermove', move], ['pointerup', up], ['pointercancel', up]]) $('#table').addEventListener(n, f); view.onhit(h => snd.hit(h));
  $('#go').onclick = () => { snd.start(); const b = readBoard(); run && b ? resume(b) : begin(); }; $('#fresh').onclick = begin; $('#how').onclick = how; $('#menu').onclick = settings; $('#undo').onclick = undo; $('#hint').onclick = hint; $('#mute').onclick = () => { set.music = !set.music; sync(); };
  if (TEST) window.NL = { get s() { return s; }, get run() { return run; }, get busy() { return busy; }, R, view, snd, tap, set };
})();
function sync0() { $('#mute').setAttribute('aria-pressed', String(!set.music)); $('#mute span').textContent = set.music ? 'Music on' : 'Music off'; }
