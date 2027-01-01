// The rules and the money. No drawing here, so they can be simulated: node tests/play.mjs
export const BEACH = 9167324722000000; // grains, at 0.5 mm each: about a million cubic metres
export const TOOLS = [
  { id: 'finger', name: 'Fingertip', g: 1, f: 1, cost: 0, say: 'One grain at a time.' },
  { id: 'damp', name: 'Damp finger', g: 11, f: 1, cost: 40, say: 'Grains stick to it. Sweep up eleven at once.' },
  { id: 'pinch', name: 'Pinch', g: 138, f: 1.3, cost: 630, say: 'Now drag through the sand to dig.' },
  { id: 'shell', name: 'Tiny shell', g: 1833, f: 8, cost: 26000, say: 'Your first real scoop.' },
  { id: 'spoon', name: 'Teaspoon', g: 45837, f: 40, cost: 2400000, say: 'Forty-five thousand grains a go.' },
  { id: 'jar', name: 'Jam jar', g: 550039, f: 420, cost: 500000000, say: 'Half a million grains a go.' },
  { id: 'spade', name: 'Spade', g: 7333860, f: 2400, cost: 60000000000, say: 'Seven million grains a go.' },
  { id: 'bucket', name: 'Bucket', g: 91673247, f: 9000, cost: 6000000000000, say: 'Ninety million grains a go.' },
  { id: 'digger', name: 'Digger', g: 9167324722, f: 40000, cost: 400000000000000, say: 'Nine billion grains a go.' }];
export const LAST = TOOLS.length - 1;
export const SCOOP = 1.25, RATE = 1.7; // sand volume in one level scoop, and dug per second
// Coin upgrades. Few, and each one big enough to feel. Scoop belongs to the tool in hand; sand price and crabs stay with you, and each
// new tool raises their limit. With the last tool, price and crabs have no limit, so coins always buy something.
const unit = s => TOOLS[s.tool].g * TOOLS[s.tool].f;
export const UPS = {
  grip: { name: 'Bigger scoop', gain: '×1.5 sand', about: 'Half as much sand again in every scoop', max: () => 4, cost: (s, n) => unit(s) * 9 * 1.8 ** n },
  price: { name: 'Clean sand', gain: '×1.5 coins', about: 'All sand sells for half as much again', max: s => s.tool === LAST ? Infinity : 2 * (s.tool - 1), cost: (s, n) => unit(s) * 15 * 2.1 ** (n - 2 * (s.tool - 2)) },
  crab: { name: 'Crab', gain: '+1 digger', about: 'Digs for you, even while you rest', max: s => s.tool === LAST ? Infinity : Math.max(0, 2 * (s.tool - 2)), cost: (s, n) => unit(s) * 13 * 2 ** (n - 2 * (s.tool - 3)) },
};
// Jewel upgrades. Permanent.
export const GEMS = {
  slide: { name: 'Loose slopes', about: 'Every landslide bonus grows by half', max: 3, cost: n => 4 + 7 * n },
  hold: { name: 'Long rumble', about: 'Landslide bonus lasts 3 seconds longer', max: 3, cost: n => 3 + 6 * n },
  twice: { name: 'Lucky grains', about: '1 scoop in 8 counts five times', max: 3, cost: n => 5 + 8 * n },
  heat: { name: 'Hotter kiln', about: 'Glass melts a quarter faster', max: 3, cost: n => 3 + 6 * n },
  sieve: { name: 'Finer sieve', about: '+40% jewels from the sieve', max: 3, cost: n => 4 + 7 * n },
  boots: { name: 'Crab boots', about: 'Crabs dig half as fast again', max: 3, cost: n => 4 + 7 * n },
  care: { name: 'Soft hands', about: 'Relics survive two more knocks', max: 1, cost: () => 4 },
  drum: { name: 'Tremor drum', about: 'Shake the whole beach into a landslide whenever you like. Each beat costs jewels', max: 1, cost: () => 12 },
  shelf: { name: 'Third shelf space', about: 'Use three relics at once, for three pairs', max: 1, cost: () => 40 },
  // These three never fill up, so a jewel always has somewhere to go.
  pack: { name: 'Packed scoops', about: 'Half as much sand again, with every tool', max: Infinity, each: 1.5, cost: n => Math.round(15 * 1.8 ** n) },
  claws: { name: 'Bigger claws', about: 'Crabs dig twice as much', max: Infinity, each: 2, cost: n => Math.round(12 * 1.6 ** n) },
  clear: { name: 'Clearer glass', about: 'Glass sells for double', max: Infinity, each: 2, cost: n => Math.round(12 * 1.6 ** n) },
};
export const beat = n => 10 * 2 ** n; // jewels for the next tremor; doubles each time on the same stretch
export const RELICS = {
  bell: { name: 'Tide Bell', about: 'Landslide bonus is one step higher' },
  fish: { name: 'Glass Fish', about: 'Glass sells for double' },
  cup: { name: "Smuggler's Cup", about: 'All sand sells for double' },
  crown: { name: 'Crab Crown', about: 'Crabs dig twice as fast' } };
// Two relics on the shelf at once. Every pair does something extra.
export const PAIRS = {
  'bell+fish': { name: 'Resonance', about: 'A landslide finishes the glass in the kiln' },
  'bell+cup': { name: 'High Tide', about: 'Landslide bonus lasts twice as long' },
  'bell+crown': { name: 'Stampede', about: 'Crabs dig four times faster in a landslide' },
  'cup+fish': { name: 'Glass Trade', about: 'Selling glass doubles sand coins for 12 seconds' },
  'crown+fish': { name: 'Glassblowers', about: "Crabs' sand also feeds the kiln" },
  'crown+cup': { name: 'Royal Tax', about: "Crabs' sand sells for double" } };
export const fresh = () => ({ v: 1, tool: 0, coins: 0, dug: 0, jewels: 0, up: { grip: 0, price: 0, crab: 0 }, gem: {}, relics: {}, shelf: [], kiln: { in: 0, t: 0 }, sift: 0, bal: 2, patch: 0, cleared: 0, bestSlide: 0, seen: {}, time: 0, to: 'sell', ended: false });
// Saves from 0.1 had twice as many, smaller upgrades. Nobody loses any power.
export function revive(old) { const s = { ...fresh(), ...old }; if (!old.bal) { s.up = { grip: Math.ceil(s.up.grip / 2), price: Math.ceil(s.up.price / 2), crab: s.up.crab }; s.ended = false; s.bal = 2; } return s; }
export const gem = (s, k) => s.gem[k] || 0, has = (s, k) => s.shelf.includes(k), paired = (s, k) => k.split('+').every(x => s.shelf.includes(x)), pairs = s => Object.keys(PAIRS).filter(k => paired(s, k)), slots = s => 2 + gem(s, 'shelf');
export const more = (s, k) => GEMS[k].each ** gem(s, k), load = s => TOOLS[s.tool].g * (s.tool < 2 ? 1 : more(s, 'pack') * (1.5 / GRIP) ** s.up.grip), canGem = (s, k) => gem(s, k) < GEMS[k].max && s.jewels >= GEMS[k].cost(gem(s, k)), canGems = s => Object.keys(GEMS).filter(k => canGem(s, k)).length;
export const GRIP = 1.28, grip = s => GRIP ** s.up.grip, price = s => 1.5 ** s.up.price * (has(s, 'cup') ? 2 : 1);
export const scoopGrains = s => s.tool < 2 ? load(s) : load(s) * grip(s);
export const upCost = (s, k) => Math.round(UPS[k].cost(s, s.up[k])), upMax = (s, k) => UPS[k].max(s);
export const canUp = (s, k) => s.tool > 1 && s.up[k] < upMax(s, k);
export function buy(s, k) { if (!canUp(s, k)) return false; const c = upCost(s, k); if (s.coins < c) return false; s.coins -= c; s.up[k]++; return true; }
export function buyTool(s) { const t = TOOLS[s.tool + 1]; if (!t || s.coins < t.cost) return false; s.coins -= t.cost; s.tool++; s.up.grip = 0; return true; }
export function buyGem(s, k) { const n = gem(s, k); if (n >= GEMS[k].max) return false; const c = GEMS[k].cost(n); if (s.jewels < c) return false; s.jewels -= c; s.gem[k] = n + 1; return true; }
// Where sand goes. grains = how many, m = landslide multiplier. Returns what happened, for the screen.
export const KILN = 8, MELT = 20, GLASS = 3.2, SIFT = 13; // scoops that fill it, seconds, price against raw sand, scoops per jewel
export const kilnSize = s => load(s) * grip(s) * KILN, melt = s => MELT * .75 ** gem(s, 'heat');
export const crabRate = (s, sliding) => s.up.crab * .4 * (1 + .5 * gem(s, 'boots')) * (has(s, 'crown') ? 2 : 1) * more(s, 'claws') * (sliding && paired(s, 'bell+crown') ? 4 : 1); // of your own bare digging
export function deliver(s, grains, m = 1, to = s.to, crab = false) {
  s.dug = Math.min(BEACH, s.dug + grains); const out = { grains, coins: 0, jewels: 0, filled: false };
  if (to === 'kiln' && s.kiln.t <= 0 && s.kiln.in < kilnSize(s)) { s.kiln.in += grains * m; if (s.kiln.in >= kilnSize(s)) { s.kiln.t = melt(s); out.filled = true; } out.kiln = true; return out; }
  if (to === 'sieve') { s.sift += grains / (load(s) * SIFT) / grip(s) ** .5 * (1 + (m - 1) * .5) * (1 + .4 * gem(s, 'sieve')); const n = Math.floor(s.sift); s.sift -= n; s.jewels += n; out.jewels = n; out.coins = Math.round(grains * price(s) * m * .25); s.coins += out.coins; out.sieve = true; return out; }
  let p = price(s) * m; if (s.trade > 0) p *= 2; if (crab && paired(s, 'crown+cup')) p *= 2; out.coins = Math.max(1, Math.round(grains * p)); s.coins += out.coins; return out;
}
export const glassWorth = s => Math.round(s.kiln.in * price(s) * GLASS * (has(s, 'fish') ? 2 : 1) * more(s, 'clear'));
export function tick(s, dt) { s.time += dt; if (s.trade > 0) s.trade -= dt; if (s.kiln.t > 0) { s.kiln.t -= dt; if (s.kiln.t <= 0) return pour(s); } return 0; }
export function pour(s) { const c = glassWorth(s); s.coins += c; s.kiln = { in: 0, t: 0 }; if (paired(s, 'cup+fish')) s.trade = 12; return c; }
// Landslides: how much sand moved, in scoops of the patch, to a step from 0 to 6
const STEPS = [24, 48, 82, 130, 190, 270], WORTH = [1, 2, 4, 7, 11, 16, 22];
export const slideStep = v => { let n = 0; while (n < 6 && v >= STEPS[n]) n++; return n; };
export const slideMult = (s, n) => n ? Math.round(WORTH[Math.min(6, n + (has(s, 'bell') ? 1 : 0))] * (1 + .5 * gem(s, 'slide'))) : 1;
export const slideTime = (s, n = 2) => (2.5 + 2 * n + 3 * gem(s, 'hold')) * (paired(s, 'bell+cup') ? 2 : 1);
export const away = (s, secs) => { const t = Math.min(secs, 7200); if (t < 60 || !s.up.crab) return 0; const g = crabRate(s) * RATE / SCOOP * load(s) * t * .25; s.dug += g; const c = Math.round(g * price(s)); s.coins += c; return c; };
const W = ['', ' thousand', ' million', ' billion', ' trillion', ' quadrillion'], S = ['', 'k', 'm', 'bn', 'tn', 'qd', 'qn', 'sx', 'sp', 'oc'];
export function short(n) { if (n < 10000) return Math.floor(n).toLocaleString('en-GB'); let i = 0; while (n >= 999.5 && i < 9) { n /= 1000; i++; } return (n < 10 ? n.toFixed(2) : n < 100 ? n.toFixed(1) : Math.floor(n)) + S[i]; }
export const long = n => Math.floor(n).toLocaleString('en-GB');
export function cleared(s) { const p = s.dug / BEACH * 100; if (!p) return '0%'; if (p >= .01) return p.toFixed(2) + '%'; const d = Math.min(18, 1 - Math.floor(Math.log10(p))); return p.toFixed(d) + '%'; }
export const random = seed => { let r = (seed * 7919 + 13) % 2147483646 + 1; for (let i = 0; i < 6; i++) r = r * 16807 % 2147483647; return () => (r = r * 16807 % 2147483647) / 2147483647; };
