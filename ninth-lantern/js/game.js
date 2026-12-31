import * as R from './rules.js?v=8';
import { makeScene } from './scene.js?v=8';
import { makeAudio } from './audio.js?v=8';
const $ = q => document.querySelector(q), KEY = 'ninth-lantern-v1', TEST = new URLSearchParams(location.search).has('test');
const RUN = [
  { pick: ['steps'], copies: 2, knots: 0, bright: 900, special: { gold: 1, ember: 1 }, note: 'A gentle start. You can always finish it.' },
  { pick: ['lotus', 'bridge'], copies: 4, knots: 0, bright: 2200, special: { gold: 2, ember: 1, night: 2, jade: 1 }, note: 'Four of each now. Choose your pairs.' },
  { pick: ['gate', 'pagoda', 'peaks'], copies: 4, knots: 0, bright: 2700, special: { gold: 2, ember: 2, night: 4, jade: 2 }, note: 'A tall one. Dig out the high stacks.' }];
const store = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })();
const set = { music: false, sound: true, notes: true, place: 'garden', black: false, links: true, dim: true, calm: matchMedia('(prefers-reduced-motion:reduce)').matches, ...store.set }; if (!store.set?.v) set.music = false; set.v = 4;
let run = store.run || null, best = store.set?.v >= 4 && store.best || {}, s = null, chosen = -1, history = [], busy = false, view = null, hintTimer, saved = true;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ set, run, best, board: s && run ? { ...s, history, undos: s.undos } : null })); saved = true; } catch { if (saved) coach('This browser is not saving progress.'); saved = false; } };
const snd = makeAudio(set);
// One line of help. Passing remarks give way to the standing advice after a moment.
let coachTimer; const coach = (t, stay) => { const c = $('#coach'); if (c.textContent !== t) c.textContent = t; clearTimeout(coachTimer); if (!stay) coachTimer = setTimeout(() => { if (s && s.on.some(Boolean) && $('#app').dataset.screen === 'play') coach(advice(), true); }, 2600); };
// What the box is waiting for, in as few words as possible. Only tiles that can still be seen on the board count.
function needs() {
  const seen = new Set(s.face.filter((f, i) => s.on[i] && !R.hidden(s, i))), w = R.wanted(s).filter(f => seen.has(f)); if (!w.length) return '';
  const out = [], nums = w, or = l => l.length > 1 ? `${l.slice(0, -1).join(', ')} or ${l[l.length - 1]}` : `${l[0]}`;
  const any = [...new Set(nums.map(R.numberOf))].filter(n => { const l = [0, 1, 2].map(k => k * 9 + n - 1).filter(f => seen.has(f)); return l.length > 1 && l.every(f => w.includes(f)); });
  if (any.length) out.push(`any ${or(any.slice(0, 2))}`); for (const k of [0, 1, 2]) { const l = nums.filter(f => R.suitOf(f) === k && !any.includes(R.numberOf(f))).map(R.numberOf).sort(); if (l.length) out.push(`${R.NAMES[k]} ${or(l)}`); }
  return out.slice(0, 2).join(', or ');
}
const ready = () => R.pairs(s).filter(([a, b]) => !R.hidden(s, a) && !R.hidden(s, b) && R.finishes(s, a, b));
function advice() {
  if (!s.moves) return 'Drag a tile onto its twin, or tap both.'; const h = s.hand; if (!h.length) return 'Each pair goes in the box. Three make a set.';
  if (ready().length) return 'A glowing pair finishes a set.'; const n = needs(); if (n) return `Needed for a set: ${n}`;
  const f = h[h.length - 1].f; return h.length === R.BOX ? s.streak ? `${R.nameOf(h[0].f)} drops next, ending the streak.` : `Box full. ${R.nameOf(h[0].f)} drops out next.` : `Collect ${R.NAMES[R.suitOf(f)]} near ${R.numberOf(f)}, or other ${R.numberOf(f)}s.`;
}
const pan = i => { const p = view.where(i); return p ? p[0] / innerWidth * 2 - 1 : 0; };

function layout() { const app = $('#app'), a = app.getBoundingClientRect(), playing = app.dataset.screen === 'play'; let r; if (playing) r = $('#space').getBoundingClientRect(); else { const t = $('#tag').getBoundingClientRect().bottom, f = $('.foot').getBoundingClientRect().top; r = { left: a.left, width: a.width, top: t + 10, height: Math.max(120, f - t - 20) }; }
  view.resize({ x: r.left, y: r.top, w: Math.min(innerWidth, a.width), h: r.height });
  const f = $('#lamps').getBoundingClientRect(); Object.assign(view.flames, { x: f.left + 11, y: f.top + 21, show: playing }); }
const go = n => { $('#app').dataset.screen = n; opts.tray = n === 'play'; layout(); };

function hud() {
  $('#kept').text = String(run.kept + s.kept); $('#times').textContent = s.streak ? `Streak ${s.streak} \u00b7 next \u00d7${R.times(s.streak)}` : 'No streak yet'; view.burn(s.streak); snd.burn(s.streak); view.flames.n = run.flames; $('#lamps').setAttribute('aria-label', `${run.flames} ${run.flames === 1 ? 'flame' : 'flames'} left`);
  $('#undos').textContent = s.undos; $('#undo').setAttribute('aria-label', `Undo, ${s.undos} left`); $('#undo').disabled = !history.length || !s.undos; mark();
}
// Light on pairs that would finish a set, and shade on tiles that are boxed in
function mark() {
  const lit = new Set(set.links ? ready().flat() : []); s.P.forEach((_, i) => { if (!s.on[i] || !view.has(i)) return; const f = R.isFree(s.P, s.on, i) || (chosen >= 0 && R.opens(s, chosen, i)); view.setDim(i, set.dim && !f && !lit.has(i)); view.rim(i, i === chosen ? 1 : lit.has(i) ? .55 : 0); });
  const q = chosen >= 0 && set.links ? R.finishes(s, chosen) : null; view.rackRim(q ? q.at.slice(0, 2).map(k => s.hand[k].id) : []);
}
const plural = n => `${n} ${n === 1 ? 'set' : 'sets'}`, ofSet = (q, hand) => q.type === 'number' ? `Three ${R.numberOf(hand.find(h => !h.jade)?.f ?? hand[0].f)}s` : R.TYPES[q.type].name;
function talk(e, name) {
  if (e.set) return coach(e.set.flame ? `Three in a row! You won a flame back.` : `Streak ${s.streak}! The next set is worth \u00d7${R.times(s.streak)}.`);
  if (e.lost) return coach(`Streak over. ${R.nameOf(e.outFace)} fell out of the box.`);
  if (e.swept) return coach('Ember! It blasted another pair away.');
  if (e.gold) return coach('Gold. It doubles the set it joins.'); if (e.jade) return coach('Jade. It fits any set.');
  coach(advice(), true);
}
const chips = l => `<span class="chips">${l.map(f => `<i class="chip" style="background-position:${f % 7 / 6 * 100}% ${Math.floor(f / 7) / 4 * 100}%"></i>`).join('')}</span>`;
const SETS = `<div class="sets">${[[[11, 12, 13], 'Run', 'Three in a row, same suit', 100], [[4, 13, 22], 'Same number', 'Any suits', 150]].map(([l, n, t, w]) => `<div>${chips(l)}<p><b>${n}</b><small>${t}</small></p><b>${w}</b></div>`).join('')}</div>`;
function teach() { set.hands = true; save(); show(`${h2('Your box')}<p>Each pair you match drops into the box. <b>Three that belong together make a set.</b></p>${SETS}<ul class="how"><li><b>Keep the streak alive.</b> Every set in a row is worth more: \u00d71, \u00d72, \u00d73, up to \u00d75.</li><li><b>The box holds four.</b> If a fifth pair pushes one out, the streak ends.</li></ul><button class="plate wide" id="ok">Got it</button>`, { '#ok': hide }); }
// The name and score of a set, large, over the table
let shoutTimer; function shout(name, score, y, n) { const b = $('#shout'), top = $('#space').getBoundingClientRect(); b.querySelector('p').textContent = name; b.querySelector('gold-text').text = `+${score}`; b.style.top = `${Math.max(top.top + 4, y - 96)}px`; b.style.setProperty('--k', 1 + .05 * (n - 1)); b.hidden = false; b.classList.remove('go'); void b.offsetWidth; b.classList.add('go'); clearTimeout(shoutTimer); shoutTimer = setTimeout(() => { b.hidden = true; }, 1700); }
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
  const was = s.hand, keep = JSON.stringify({ on: s.on, hand: s.hand, sets: s.sets, streak: s.streak, longest: s.longest, kept: s.kept, moves: s.moves, P: s.P, face: s.face, mat: s.mat, flames: run.flames }), e = R.match(s, a, b); if (!e) return; history.push(keep); if (history.length > 12) history.shift(); chosen = -1; clearTimeout(hintTimer);
  const q = e.set, name = q ? ofSet(q, [...was, { f: e.face, jade: e.jade }].filter((_, k) => q.at.includes(k))) : ''; if (e.out != null) e.outFace = was[0]?.f; if (q && s.streak === 3 && run.flames < 3) { run.flames++; q.flame = true; }
  const opened = () => { if (!s) return; const l = R.reveal(s); if (l.length) { for (const i of l) view.reveal(i); snd.reveal(); save(); } };
  const x = pan(a), n = s.hand.length; view.join(a, b, { power: q ? 4 : 2, id: e.id, out: e.out, set: q, rack: s.hand.map(h => h.id), gather: p => { snd.gather(); shout(q.times > 1 ? `${name} \u00b7 streak \u00d7${q.times}` : name, q.score, p[1], q.times); }, crack: (k, p) => { snd.crack(k, q.times, (k - 1) * .4); navigator.vibrate?.(k === 2 ? [20, 30, 50] : 14); view.cord(p, centre('#kept'), { ms: 620 + k * 80, w: 1.1, bow: (k - 1) * 40 }); }, impact: p => {
    snd.slam(x); navigator.vibrate?.(14); if (!q) setTimeout(() => snd.note(n, x), 90); if (e.out != null) setTimeout(() => snd.out(), 420);
    if (e.gold) view.burst(p, 6); if (e.ember) setTimeout(() => { snd.blast(x); navigator.vibrate?.([20, 40, 30]); view.blast(p, e.swept, opened); if (!e.swept) opened(); mark(); }, 210); else opened(); } });
  snd.heat(Math.min(3, s.streak)); hud(); talk(e, name); save();
  if (!set.hands && !TEST && s.moves === 1 && !e.clear) setTimeout(() => { if (s?.hand.length && $('#veil').hidden && !hold) teach(); }, 1500);
  if (e.clear) { busy = true; setTimeout(cleared, q ? 2900 : e.ember ? 2200 : 1500); } else if (e.stuck) { busy = true; setTimeout(stuck, q ? 2700 : e.ember ? 2000 : 1300); }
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
const lay = how => { R.reveal(s); return view.show(s.P, s.face, s.on, how, s.hand, s.mat, i => R.hidden(s, i)); };
function undo() { if (busy || hold || !history.length || !s.undos) return; const u = s.undos - 1; const { flames, ...was } = JSON.parse(history.pop()); Object.assign(s, was); s.undos = u; run.flames = flames; chosen = -1; lay('cut'); hud(); coach('Taken back.'); save(); }
function hint() { if (busy || hold) return; const m = R.pairs(s); if (!m.length) return; if (chosen >= 0) { view.lift(chosen, 0); chosen = -1; } mark(); const near = f => s.hand.filter(h => R.numberOf(h.f) === R.numberOf(f) || R.suitOf(h.f) === R.suitOf(f) && Math.abs(h.f - f) <= 2).length, score = p => R.hidden(s, p[0]) ? 0 : (R.finishes(s, ...p)?.worth || 0) + near(s.face[p[0]]), p = m.sort((a, b) => score(b) - score(a))[0]; for (const i of p) { view.rim(i, 1); view.nope(i); } coach(`Try ${R.nameOf(s.face[p[0]])}.`); clearTimeout(hintTimer); hintTimer = setTimeout(mark, 1600); }

function board(n) {
  const b = RUN[n]; run.board = n; const L = b.pick[Math.floor(R.random(run.seed + n * 77)() * b.pick.length)]; s = (n ? R.deal : R.generous)(L, run.seed + n * 1013, b); R.enchant(s, b.special, run.seed + n * 31); s.undos = 3; history = []; chosen = -1; busy = true; go('play'); hud(); snd.tune(n % 2); snd.heat(0); coach(`${R.LAYOUTS[L].name}, board ${n + 1} of ${RUN.length}. ${n ? '' : b.note}`);
  const wait = lay('deal'); hud(); save(); setTimeout(() => { busy = false; if (!s.moves) n ? coach(b.note) : coach(advice(), true); }, wait + (n ? 900 : 0));
}
function resume(b) { s = b; history = b.history || []; if (!s.hand) { s.hand = []; s.sets = 0; history = []; } s.streak ??= 0; if (s.face.some(R.isHonour)) return board(run.board); delete s.history; chosen = -1; busy = false; go('play'); lay('cut'); hud(); snd.tune(run.board % 2); coach(advice(), true); if (!s.on.some(Boolean)) cleared(); else if (!R.pairs(s).length) stuck(); }
function begin() { run = { seed: TEST ? 7 : Date.now() % 1e9, board: 0, kept: 0, flames: 3, sets: 0 }; board(0); }

const show = (h, fn = {}) => { $('#panel').innerHTML = h; $('#veil').hidden = false; for (const [q, f] of Object.entries(fn)) $('#panel').querySelector(q).onclick = f; $('#panel').querySelector('button')?.focus({ preventScroll: true }); }, hide = () => { $('#veil').hidden = true; };
const h2 = t => `<h2><gold-text size="22" center>${t}</gold-text></h2>`;
function cleared() {
  const b = RUN[run.board], bright = s.kept >= b.bright, end = run.board === RUN.length - 1, was = best[s.layout] || 0; best[s.layout] = Math.max(was, s.kept); snd.gong(); snd.heat(0); snd.burn(0);
  const done = () => { hide(); run.kept += s.kept; run.sets = (run.sets || 0) + s.sets; };
  show(`${h2(end ? 'Lanterns lit' : 'Board cleared')}<p class="score"><gold-text size="44" center>${s.kept}</gold-text></p><p>${bright ? 'A bright lantern. That is a strong score for this board.' : `A bright lantern needs ${b.bright}. Longer streaks get you there.`}</p><p class="soft">${plural(s.sets)}, longest streak ${s.longest || 0}${was && s.kept > was ? '. A new best here.' : was ? `. Your best here is ${was}.` : '.'}</p>${end ? `<p>You scored ${run.kept + s.kept} over three boards, with ${plural((run.sets || 0) + s.sets)}. This is the end of the test.</p>` : ''}<button class="plate wide" id="next">${end ? 'Play a new run' : 'Next board'}</button>${end ? '<button class="line" id="home">Title screen</button>' : ''}`,
    { '#next': () => { done(); if (end) begin(); else board(run.board + 1); }, ...(end ? { '#home': () => { done(); run = null; s = null; save(); title(); } } : {}) });
}
function stuck() {
  snd.heat(0); const f = run.flames;
  show(`${h2(f ? 'No pairs left' : 'The flames are out')}<p>${f ? `One flame will mix the tiles into a board you can clear. You have ${f}.` : 'You can take a move back, or play this board again.'}</p>${f ? '<button class="plate wide" id="mix">Use a flame</button>' : '<button class="plate wide" id="again">Play this board again</button>'}${history.length && s.undos ? `<button class="line" id="back">Take back a move (${s.undos} left)</button>` : ''}`, {
    ...(f ? { '#mix': () => { hide(); run.flames--; R.reshuffle(s, run.seed + s.moves * 31 + f); history = []; const w = lay('deal'); hud(); coach('Mixed. This one can be cleared.'); save(); busy = true; setTimeout(() => { busy = false; }, w); } } : { '#again': () => { hide(); run.flames = 1; run.seed++; board(run.board); } }),
    ...(history.length && s.undos ? { '#back': () => { hide(); busy = false; undo(); } } : {}) });
}
const PLACES = [['garden', 'Garden'], ['rain', 'Rain'], ['fire', 'Fire'], ['off', 'Off']];
function settings() {
  const row = (k, t) => `<label class="set"><span>${t}</span><input type="checkbox" role="switch" class="switch" data-k="${k}" ${set[k] ? 'checked' : ''}></label>`;
  show(`${h2('Settings')}<p class="lab">Background sound</p><div class="seg">${PLACES.map(([k, t]) => `<button class="pick" data-p="${k}" aria-pressed="${set.place === k}">${t}</button>`).join('')}</div>${row('sound', 'Tile sounds')}${row('notes', 'A note for each match')}${row('music', 'Music')}${row('black', 'Black tile backs')}${row('links', 'Light up pairs that finish a set')}${row('dim', 'Shade locked tiles')}${row('calm', 'Fewer effects')}<button class="plate wide" id="ok">Done</button><button class="line" id="rules">How to play</button><button class="line" id="quit">Title screen</button>`, { '#ok': hide, '#rules': () => how(), '#quit': () => { hide(); save(); title(); } });
  for (const c of $('#panel').querySelectorAll('[data-k]')) c.onchange = () => { set[c.dataset.k] = c.checked; opts.calm = set.calm; if (c.dataset.k === 'black') { opts.black = set.black; view.setBacks(); } sync(); };
  for (const c of $('#panel').querySelectorAll('[data-p]')) c.onclick = () => { set.place = c.dataset.p; for (const o of $('#panel').querySelectorAll('[data-p]')) o.setAttribute('aria-pressed', String(o === c)); sync(); };
}
// Full screen. Phones and tablets that allow it do it on Play. iPhone Safari doesn't, so show the Home Screen way.
const root = document.documentElement, canFull = !!(document.fullscreenEnabled && root.requestFullscreen), framed = window.parent !== window, alone = () => framed || matchMedia('(display-mode:standalone),(display-mode:fullscreen)').matches || navigator.standalone === true, small = matchMedia('(pointer:coarse)').matches;
const goFull = () => { if (canFull && small && !alone() && !document.fullscreenElement) root.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); };
function fullHelp() { show(`${h2('Play full screen')}<p>iPhone browsers don't let a game do this by itself. Adding it to your Home Screen does, and gives the board much more room.</p><ul class="how"><li>In Safari, tap <b>Share</b>.</li><li>Tap <b>Add to Home Screen</b>, then <b>Add</b>.</li><li>Open Ninth Lantern from its new icon.</li></ul><p class="soft small">The icon keeps its own progress, so finish this board first if you want to.</p><button class="plate wide" id="ok">Got it</button>`, { '#ok': hide }); }
const sync = () => { snd.apply(); if (s && $('#app').dataset.screen === 'play') mark(); save(); };
function how() { show(`${h2('How to play')}<ul class="how"><li><b>Match two tiles that look the same.</b> Drag one onto the other, or tap both. Each needs nothing on top and a free left or right side.</li><li><b>Lifting a tile frees the one it was covering.</b> So a tile can match its twin underneath.</li><li><b>Each pair goes in the box.</b> Three that belong together make a set.</li></ul>${SETS}<ul class="how"><li><b>Keep the streak alive.</b> Every set in a row is worth more: \u00d71, \u00d72, \u00d73, up to \u00d75.</li><li><b>The box holds four.</b> If a fifth pair pushes one out, the streak ends.</li><li><b>Three sets in a row</b> wins back a flame.</li><li><b>No pairs left?</b> A flame mixes the tiles.</li></ul><p class="lab"><b>Special tiles</b></p><ul class="how"><li><b>Gold</b> doubles the set it joins.</li><li><b>Jade</b> fits any set.</li><li><b>Ember</b> blasts another pair off the board.</li><li><b>Night</b> hides its face until it's free.</li></ul><p class="soft small">They match by their face, like any other tile.</p><button class="plate wide" id="ok">Got it</button>`, { '#ok': hide }); }

const opts = { calm: set.calm, tray: false, black: set.black }, SHOW = { P: [[0, 1, 0], [2, 1, 0], [4, 1, 0], [1, 1, 1], [3, 1, 1], [2, 1, 2]], face: [0, 13, 24, 17, 4, 22] };
function title() { s = null; view.burn(0); snd.burn(0); go('title'); view.show(SHOW.P, SHOW.face, SHOW.P.map(() => true)); const b = readBoard(); $('#go').textContent = run && b ? 'Carry on' : 'Play'; $('#go').disabled = false; $('#fresh').hidden = !(run && b); }
const readBoard = () => { try { const b = JSON.parse(localStorage.getItem(KEY))?.board; return b && Array.isArray(b.P) && b.P.length === b.face.length && b.P.length === b.on.length && R.LAYOUTS[b.layout] ? b : null; } catch { return null; } };
(async () => {
  try { view = await makeScene($('#table'), $('#light'), opts); } catch (e) { console.error(e); $('#tag').textContent = 'This browser could not draw the table. Try Safari or Chrome, up to date.'; $('#go').textContent = 'Try again'; $('#go').disabled = false; $('#go').onclick = () => location.reload(); return; }
  $('#full').hidden = alone() || canFull || !small; $('#full').onclick = fullHelp; $('#deck').hidden = !framed; $('#deck').onclick = () => parent.postMessage('deck-close', location.origin); addEventListener('resize', () => layout()); title();
  addEventListener('pointerdown', () => snd.start(), true);
  $('#table').addEventListener('pointerdown', down); for (const [n, f] of [['pointermove', move], ['pointerup', up], ['pointercancel', up]]) $('#table').addEventListener(n, f); view.onhit(h => snd.hit(h));
  $('#go').onclick = () => { snd.start(); goFull(); const b = readBoard(); run && b ? resume(b) : begin(); }; $('#fresh').onclick = () => { goFull(); begin(); }; $('#how').onclick = how; $('#menu').onclick = settings; $('#undo').onclick = undo; $('#hint').onclick = hint;
  if (TEST) window.NL = { get s() { return s; }, get run() { return run; }, get busy() { return busy; }, R, view, snd, tap, set };
})();
