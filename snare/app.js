import {Chess} from './chess.js';
import {Board} from './board.js';
import {think,stop,san as toSan} from './engine.js';
import {state,save,saved,grade,isDue,makeDue,backup,restore,GAPS} from './store.js';
import {fetchGames,read,splitPgn,record,follow,slip,posKey} from './games.js';
import * as sound from './sound.js';

const $=s=>document.querySelector(s),wait=ms=>new Promise(r=>setTimeout(r,ms));
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const dots=(san,side)=>side==='b'?'…'+san:san;
const plural=(n,w)=>n+' '+w+(n===1?'':'s');

/* ---------- the course ---------- */
function prepare(c){
  for(const l of c.lines){
    const g=new Chess();l.steps=l.moves.split(' ').map((san,i)=>{const fen=g.fen(),mine=g.turn()===c.side,m=g.move(san);return{san,fen,mine,from:m.from,to:m.to,i,key:posKey(fen)}});
    l.end=g.fen();
  }
  const order=Object.fromEntries(c.chapters.map((h,i)=>[h.id,i]));
  c.lines=c.lines.map((l,i)=>[l,i]).sort((a,b)=>order[a[0].ch]-order[b[0].ch]||a[1]-b[1]).map(x=>x[0]);
  return c;
}
const C=prepare((window.COURSES||[])[0]),card=k=>C.id+'|'+k,lineOf=id=>C.lines.find(l=>l.id===id);
const learned=()=>C.lines.filter(l=>state.lines[C.id+'|'+l.id]);
const nextLine=()=>C.lines.find(l=>!state.lines[C.id+'|'+l.id]);
const dueKeys=()=>Object.keys(C.pos).filter(k=>isDue(card(k)));
const dueMine=()=>Object.keys(state.mine).filter(k=>isDue('mine|'+k));
const dueCount=()=>dueKeys().length+dueMine().length;

/* ---------- pages ---------- */
let view='train';
function tabs(v){
  view=v;for(const b of document.querySelectorAll('.tabs button'))b.setAttribute('aria-pressed',b.dataset.view===v);
  for(const s of['train','lines','games'])$('#'+s).hidden=s!==v;
  ({train:drawTrain,lines:drawLines,games:drawGames})[v]();
}
function soonest(){
  const t=Object.entries(state.cards).filter(([k])=>k.startsWith(C.id+'|')||state.mine[k.slice(5)]).map(([,c])=>c.due).filter(d=>d>Date.now());
  if(!t.length)return'';const m=(Math.min(...t)-Date.now())/6e4;
  return m<60?'in '+plural(Math.max(1,Math.round(m)),'minute'):m<36*60?'in '+plural(Math.round(m/60),'hour'):'in '+plural(Math.round(m/1440),'day');
}
function drawTrain(){
  const due=dueCount(),known=learned().length,next=nextLine(),all=C.lines.length,n=due||known;
  $('#train').innerHTML=`
  <div class="count"><gold-number size="104">${n}</gold-number>
  <p>${due?`<b>${due===1?'move':'moves'} ready to review</b>`:`<b>of ${all} lines learned</b>`}<br><span class="soft">${due?`${known} of ${all} lines learned`:known?(soonest()?'Next review '+soonest():''):'The first one takes about a minute'}</span></p></div>
  ${due?`<button class="plate wide" data-do="review">Review now</button>${next?`<button class="line" data-do="next">Learn: ${esc(next.title)}</button>`:''}`
       :next?`<button class="plate wide" data-do="next">${known?'Learn the next line':'Start learning'}</button>`:`<button class="plate wide" data-do="rush">60-second rush</button>`}
  ${known&&(due||next)?`<button class="line" data-do="rush">60-second rush${state.rush?` <span class="soft">best ${state.rush}</span>`:''}</button>`:''}
  <button class="line" data-do="spar">Play a practice game</button>
  <hr class="rule">
  <h2><gold-text size="19" oneline>The whole idea</gold-text></h2>
  <ol class="plan">${C.setupNames.map((n,i)=>`<li><b>${n}</b> <span class="soft">${dots(C.setup[i],C.side)}</span></li>`).join('')}</ol>
  <p>Then the heist: <b>take on f3, check on h2, take the queen.</b> If it isn’t there yet, play …h5 and …Nf6 and wait for it.</p>
  <p class="soft small">This gambit is a surprise weapon. With perfect play White is about a pawn and a half better. People don’t play perfectly, least of all in quick games.</p>
  ${saved?'':'<p class="small">This browser isn’t saving your progress. Private tabs often don’t.</p>'}
  <details class="more"><summary>Sound, backup and credits</summary>
    <label class="opt">Move sounds<input type="checkbox" class="switch" role="switch" id="snd" ${state.sound?'checked':''}></label>
    <p class="soft small">Progress stays on this device. To move it, save a backup here and load it there.</p>
    <button class="line" data-do="backup">Save a backup</button><button class="line" data-do="restore">Load a backup</button><input type="file" id="file" accept=".json,application/json" hidden>
    <p class="soft small">${esc(C.checked)}. Likely replies come from Maia, a University of Toronto model of how people play, set to about 1500. <a href="engine/credits.html">Stockfish credits and source</a>. Chess rules by <a href="chess-LICENSE.txt">chess.js</a>. Pieces by Colin Burnett, CC BY-SA 3.0. Not connected with Chess.com or Chessable.</p>
  </details>`;
}
function drawLines(){
  $('#lines').innerHTML=C.chapters.map(h=>`<section class="chap"><h2><gold-text size="19" oneline>${esc(h.title)}</gold-text></h2><p class="soft">${esc(h.about)}</p><ul class="rows">${C.lines.filter(l=>l.ch===h.id).map(l=>{
    const k=state.lines[C.id+'|'+l.id],d=k&&l.steps.some(s=>s.mine&&isDue(card(s.key)));
    return`<li><button class="lrow" data-line="${l.id}"><span><b>${esc(l.title)}</b></span>${k?(d?'<small>review</small>':'<gold-icon name="tick" size="24" aria-label="Learned"></gold-icon>'):'<small class="soft">new</small>'}</button></li>`}).join('')}</ul></section>`).join('');
}

/* ---------- the board screen ---------- */
const board=new Board($('#board'),m=>onmove?.(m));
let onmove=null,run=0,closing=null;
function open(title,close){closing=close;document.body.classList.add('playing');$('#pages').hidden=true;$('#play').hidden=false;$('#ptitle').textContent=title;scrollTo(0,0)}
function leave(){run++;onmove=null;board.can=false;stop();clearInterval(tick);document.body.classList.remove('playing');$('#play').hidden=true;$('#pages').hidden=false;const c=closing;closing=null;tabs(c||view)}
const say=(h,kind='')=>{const e=$('#say');e.className=kind;e.innerHTML=h};
const buttons=h=>{$('#btns').innerHTML=h};
const bar=(n,of)=>{$('#bar').style.width=of?100*n/of+'%':'0'};
function chips(g){
  const el=$('#chips');if(!g){el.innerHTML='';return}
  const mine=g.history().filter((m,i)=>(i%2?'b':'w')===C.side),left=[...mine];
  if(!mine.includes(C.setup[0])){el.innerHTML='';return}
  el.innerHTML=C.setup.map((s,i)=>{const j=left.indexOf(s);if(j>=0)left[j]='';return`<span class="${j>=0?'on':''}">${C.setupNames[i]}</span>`}).join('');
}
// Plays one line. ask(step): should you find this move? Returns the keys you missed, or null if you left.
async function playLine(line,{from=0,ask,guide=false,fast=false,onRight,onMiss}){
  const me=++run,g=new Chess();let last=null;const missed=new Set();
  for(const s of line.steps.slice(0,from))last=g.move(s.san);
  board.arrow();board.can=false;board.show(g,last,false);chips(g);
  await wait(from?260:120);
  for(const s of line.steps.slice(from)){
    if(me!==run)return null;
    if(!s.mine||!ask(s)){
      last=g.move(s.san);board.show(g,last);sound.play(last);chips(g);await wait(s.mine||fast?190:300);continue;
    }
    const p=C.pos[s.key];
    if(guide){board.arrow(s.from,s.to);say(`<b class="mv">${dots(s.san,C.side)}</b> ${esc(p.why)}`)}else say('Your move.','ask');
    await new Promise(done=>{
      let wrong=false;board.can=true;
      onmove=m=>{
        if(me!==run)return;
        if(m.from===s.from&&m.to===s.to){
          board.can=false;onmove=null;board.arrow();last=g.move(s.san);board.show(g,last,false);board.mark(s.to,'good');sound.play(last);chips(g);
          if(!guide&&!wrong)onRight?.(s);if(!guide)say(`<b class="mv">${dots(s.san,C.side)}</b> ${esc(p.why)}`);
          setTimeout(done,guide?240:wrong?650:330);return;
        }
        const t=new Chess(g.fen()),o=t.move(m);board.show(g,null,false);
        if(p.alts.some(a=>a[0]===o.san)&&!wrong){say(`${dots(o.san,C.side)} is a good move too. This course plays something else, so your plan stays the same. Try again.`,'ask');return}
        board.mark(m.to,'bad');sound.no();
        if(!guide&&!wrong){missed.add(s.key);onMiss?.(s)}wrong=true;
        board.arrow(s.from,s.to);say(`It’s <b class="mv">${dots(s.san,C.side)}</b> ${esc(p.why)}`,'miss');
      };
    });
    if(me!==run)return null;
  }
  board.can=false;return missed;
}
async function learn(line,back){
  open(line.title,back);buttons('');bar(0,1);
  const fresh=line.steps.filter(s=>s.mine&&!state.cards[card(s.key)]),first=fresh[0]?.i??line.steps.find(s=>s.mine).i;
  const asked=s=>s.i>=first,start=Math.max(0,first-1);
  say(esc(line.idea));
  if(first>1){buttons('<button class="plate wide" id="go">Show me</button>');const me=++run;
    const g=new Chess();let last;for(const s of line.steps.slice(0,start))last=g.move(s.san);board.show(g,last,false);chips(g);board.arrow();
    await new Promise(r=>{$('#go').onclick=r});if(me!==run)return;buttons('')}
  if(fresh.length){const r=await playLine(line,{from:start,ask:asked,guide:true});if(!r)return;bar(1,2);await wait(450)}
  for(let t=0;;t++){
    say(t?'Once more, without mistakes.':'Now from memory.','ask');await wait(t?700:550);
    const r=await playLine(line,{from:start,ask:asked});if(!r)return;
    if(!r.size)break;
  }
  const now=Date.now();for(const s of line.steps)if(s.mine&&(asked(s)||!state.cards[card(s.key)]))if(!state.cards[card(s.key)]||s.i>=first)grade(card(s.key),true,now);
  state.lines[C.id+'|'+line.id]=now;save();bar(1,1);sound.win();
  const n=nextLine();
  say(`<b>Learned.</b> ${esc(line.idea)}`);
  buttons(`${n?`<button class="plate wide" id="n">Next: ${esc(n.title)}</button>`:''}<button class="line" id="o">Play it out against the engine</button><button class="line" id="a">Look deeper with the engine</button>`);
  if(n)$('#n').onclick=()=>learn(n,'train');
  $('#o').onclick=()=>spar(line.moves,line.title);$('#a').onclick=()=>analyse(line,line.steps.length);
}
async function review(){
  open('Review','train');buttons('');
  const total=dueCount();let right=0,wrong=0;const again=[];
  const tickbar=()=>bar(right+wrong,total);tickbar();
  const todo=new Set(dueKeys());
  const pass=async(set,first)=>{
    while(set.size){
      const best=C.lines.map(l=>[l,l.steps.filter(s=>s.mine&&set.has(s.key))]).filter(x=>x[1].length).sort((a,b)=>b[1].length-a[1].length||Math.random()-.5)[0];if(!best){set.clear();break}
      const[line,hits]=best,keys=new Set(hits.map(s=>s.key)),cut={...line,steps:line.steps.slice(0,hits.at(-1).i+1)};
      const r=await playLine(cut,{from:Math.max(0,hits[0].i-1),ask:s=>keys.has(s.key),fast:true,
        onRight:s=>{if(first){grade(card(s.key),true);right++;tickbar()}},onMiss:s=>{if(first){grade(card(s.key),false);wrong++;tickbar()}}});
      if(!r)return false;
      for(const k of keys)set.delete(k);for(const k of r)again.push(k);await wait(260);
    }
    return true;
  };
  if(!await pass(todo,true))return;
  for(const k of dueMine()){const ok=await fixOne(k);if(ok===null)return;$('#ptitle').textContent='Review';grade('mine|'+k,ok);ok?right++:wrong++;tickbar()}
  while(again.length){say('Again, the ones you missed.','ask');await wait(700);const s=new Set(again.splice(0));if(!await pass(s,false))return}
  board.can=false;sound.win();const n=nextLine();
  say(`<b>${wrong?`${right} of ${right+wrong} right first time.`:`All right, first time.`}</b> ${wrong?'You’ll see the others again soon.':soonest()?'Next review '+soonest()+'.':''}`);
  buttons(`${n?`<button class="plate wide" id="n">Learn: ${esc(n.title)}</button>`:''}<button class="${n?'line':'plate wide'}" id="d">Done</button>`);
  if(n)$('#n').onclick=()=>learn(n,'train');$('#d').onclick=leave;
}
// A position from one of your own games: find the better move
function fixOne(k){
  const x=state.mine[k],me=++run,g=new Chess(x.fen);$('#ptitle').textContent='From your game against '+x.opp;
  board.arrow();board.show(g,null,false);chips(null);buttons('');
  say(`You played <b>${esc(x.playedText)}</b> here. Find something better.`,'ask');
  return new Promise(done=>{
    const poll=setInterval(()=>{if(me!==run){clearInterval(poll);done(null)}},200);let wrong=false;board.can=true;
    onmove=m=>{
      const hit=(x.good||[x.best]).find(u=>u.slice(0,4)===m.from+m.to);if(hit){clearInterval(poll);board.can=false;board.arrow();const l=g.move({from:m.from,to:m.to,promotion:hit[4]||'q'});board.show(g,l,false);board.mark(l.to,'good');sound.play(l);say(`<b class="mv">${dots(l.san,C.side)}</b> ${hit===x.best?esc(x.line):'That works too.'}`);setTimeout(()=>done(!wrong),1100);return}
      wrong=true;board.show(g,null,false);board.mark(m.to,'bad');sound.no();board.arrow(x.best.slice(0,2),x.best.slice(2,4));say(`Better is <b class="mv">${esc(x.bestText)}</b>. Play it.`,'miss');
    };
  });
}
/* ---------- 60-second rush ---------- */
let tick=0;
async function rush(){
  open('60-second rush','train');buttons('');chips(null);
  const pool=learned().length?learned():C.lines.slice(0,1),cards=new Map();for(const l of pool)for(const s of l.steps)if(s.mine&&s.i>1)cards.set(s.key,[l,s]);
  let score=0,miss=0,over=false;const me=++run,end=Date.now()+60e3,list=[...cards.values()];let bag=[];
  clearInterval(tick);tick=setInterval(()=>{const t=Math.max(0,end-Date.now());bar(t,60e3);if(!t&&!over){over=true;clearInterval(tick);finish()}},100);
  const finish=()=>{
    if(me!==run)return;run++;onmove=null;board.can=false;board.arrow();const best=score>(state.rush||0);if(best){state.rush=score;save()}
    bar(0,1);sound.win();say(`<b>${score} right${miss?`, ${miss} missed`:''}.</b> ${best?'That’s your best yet.':'Your best is '+state.rush+'.'}`);
    buttons('<button class="plate wide" id="r">Go again</button><button class="line" id="d">Done</button>');$('#r').onclick=rush;$('#d').onclick=leave;
  };
  const ask=()=>{
    if(me!==run||over)return;if(!bag.length)bag=[...list].sort(()=>Math.random()-.5);
    const[l,s]=bag.pop(),g=new Chess(l.steps[s.i-1].fen),last=g.move(l.steps[s.i-1].san);
    board.arrow();board.show(g,last);say(`<b>${score}</b>`,'score');let wrong=false;board.can=true;
    onmove=m=>{
      if(me!==run||over)return;
      if(m.from===s.from&&m.to===s.to){board.can=false;const o=g.move(s.san);board.show(g,o,false);board.mark(s.to,'good');sound.play(o);if(!wrong)score++;say(`<b>${score}</b>`,'score');setTimeout(ask,wrong?250:150);return}
      if(!wrong){miss++;makeDue(card(s.key))}wrong=true;board.show(g,last,false);board.mark(m.to,'bad');sound.no();board.arrow(s.from,s.to);
    };
  };
  ask();
}
/* ---------- practice game: White plays like a person, then the engine takes over ---------- */
const LEVELS=[1320,1450,1600,1800,2000,2300];
async function spar(from='',title='Practice game'){
  open(title,view);const me=++run,g=new Chess();let last=null,out=false,note='';
  for(const m of from?from.split(' '):[])last=g.move(m);if(!from)last=g.move(C.entry);
  let level=state.level||1450;
  const draw=()=>{
    buttons(`<div class="duo"><button class="pick" id="lv">Level ${level}</button><button class="pick" id="bk">Take back</button></div><button class="line" id="an">Look with the engine</button>`);
    $('#lv').onclick=()=>{level=LEVELS[(LEVELS.indexOf(level)+1)%LEVELS.length];state.level=level;save();draw()};
    $('#bk').onclick=()=>{if(!board.can&&!g.isGameOver())return;if(g.history().length<3)return;if(g.turn()===C.side)g.undo();g.undo();last=g.history({verbose:true}).at(-1);note='';board.show(g,last,false);chips(g);you()};
    $('#an').onclick=()=>{run++;analyse({title,moves:g.history().join(' '),steps:g.history({verbose:true}).map(m=>({san:m.san,fen:m.before,mine:m.color===C.side,key:posKey(m.before),from:m.from,to:m.to})),end:g.fen()},g.history().length)};
  };
  const ended=()=>{if(!g.isGameOver())return false;board.can=false;onmove=null;say(g.isCheckmate()?(g.turn()===C.side?'<b>Checkmate.</b> White won this one.':'<b>Checkmate. You win.</b>'):'<b>A draw.</b>');sound.win();return true};
  const you=()=>{if(ended())return;board.can=true;const p=C.pos[posKey(g.fen())];say(note||(p?'Your move.':out?'Your move. You’re past the course now, so play chess.':'Your move.'),'ask');if(!p)out=true};
  const them=async()=>{
    if(ended())return;board.can=false;const r=C.replies[posKey(g.fen())];let m;
    if(r){let x=Math.random()*Object.values(r).reduce((a,b)=>a+b,0);m=Object.entries(r).find(([,p])=>(x-=p)<=0)?.[0]||Object.keys(r)[0];await wait(420)}
    else{say('White is thinking…','soft');const t=Date.now();try{const a=await think(g.fen(),{ms:700,elo:level});m={from:a.best.slice(0,2),to:a.best.slice(2,4),promotion:a.best[4]}}catch(e){if(me===run)say(esc(e.message));return}await wait(Math.max(0,500-Date.now()+t))}
    if(me!==run)return;last=g.move(m);board.show(g,last);sound.play(last);you();
  };
  onmove=m=>{
    const p=C.pos[posKey(g.fen())];last=g.move(m);board.show(g,last,false);sound.play(last);chips(g);
    note=p&&last.san!==p.m&&!p.alts.some(a=>a[0]===last.san)?`The course plays <b class="mv">${dots(p.m,C.side)}</b> there. Take back to try it, or carry on.`:'';
    them();
  };
  board.arrow();board.show(g,last,false);chips(g);draw();g.turn()===C.side?you():them();
}
/* ---------- look at any position with the engine ---------- */
function analyse(line,at=0,extra=''){
  open(line.title,view);run++;const me=run;let on=false,i=at,g,free=null;
  const verdict=l=>{const s=C.side==='b'?-1:1,v=l.cp*s;if(l.mate!==null)return l.mate*s>0?'You have mate in '+Math.abs(l.mate):'White mates in '+Math.abs(l.mate);const a=Math.abs(v/100).toFixed(1);return Math.abs(v)<30?'Level':v>0?`You’re ahead by ${a}`:`White is ahead by ${a}`};
  const draw=()=>{
    stop();if(!free){g=new Chess();if(line.start)g.load(line.start);for(const s of line.steps.slice(0,i))g.move(s.san)}
    const last=g.history({verbose:true}).at(-1);board.arrow();board.show(g,last||null,false);chips(line.start?null:g);board.can=true;
    const done=!free&&i?line.steps[i-1]:null,p=done?.mine?C.pos[done.key]:null,next=!free?line.steps[i]:null;
    say((free?'You’re trying your own moves.':p?`<b class="mv">${dots(done.san,C.side)}</b> ${esc(p.why)}`:i&&done?`${done.mine?'You':'White'} played <b class="mv">${done.mine?dots(done.san,C.side):esc(done.san)}</b>.`:extra||esc(line.idea||''))+`<span id="ev" class="soft">${on?'Thinking…':p?verdict({cp:p.ev*(C.side==='b'?-1:1),mate:null})+' here with best play.':''}</span>`);
    $('#pv').disabled=!free&&!i;$('#nx').disabled=!!free||!next;
    if(on&&!g.isGameOver())ask();
  };
  const ask=async()=>{
    const fen=g.fen(),paint=ls=>{if(me!==run||!on||g.fen()!==fen||!$('#ev')||!ls.length)return;$('#ev').innerHTML=`<b>${verdict(ls[0])}</b>${ls.map(l=>`<br>${esc(toSan(fen,l.pv,6))}`).join('')}<br>depth ${ls[0].depth}`;const b=ls[0].pv[0];board.arrow(b.slice(0,2),b.slice(2,4))};
    try{const r=await think(fen,{ms:4000,lines:2,live:paint});paint(r.lines)}catch(e){if(me===run&&$('#ev'))$('#ev').textContent=e.message}
  };
  buttons(`<div class="duo"><button class="pick" id="pv" aria-label="Back one move"><gold-icon name="back" size="26"></gold-icon></button><button class="pick" id="eng" aria-pressed="false">Engine</button><button class="pick" id="nx" aria-label="Forward one move"><gold-icon name="next" size="26"></gold-icon></button></div>${line.id?'<button class="line" id="ln">Learn this line</button>':''}<button class="line" id="po">Play on from here</button>`);
  $('#pv').onclick=()=>{if(free){g.undo();if(g.history().length<=free.base)free=null}else i--;draw()};
  $('#nx').onclick=()=>{i++;const s=line.steps[i-1];draw();board.show(g,s,true);if(on)0;sound.play(g.history({verbose:true}).at(-1))};
  $('#eng').onclick=e=>{on=!on;$('#eng').setAttribute('aria-pressed',on);draw()};
  if(line.id)$('#ln').onclick=()=>learn(line,view);
  if(line.start)$('#po').remove();else $('#po').onclick=()=>spar(g.history().join(' '),line.title);
  onmove=m=>{if(!free){const s=line.steps[i];if(s&&s.from===m.from&&s.to===m.to){i++;draw();return}free={base:g.history().length}}g.move(m);draw()};
  draw();
}
/* ---------- your games ---------- */
let found=null,busy='',err='';
function drawGames(){
  const r=found&&record(found,C),pct=x=>x.n?Math.round(100*(x.won+x.draw/2)/x.n)+'%':'–';
  $('#games').innerHTML=`<p>Finds your games with this opening, shows who left the course first, and turns your mistakes into practice.</p>
  <form id="gf"><label for="user" class="soft small">Your Chess.com username</label><input class="field" id="user" autocomplete="username" autocapitalize="none" spellcheck="false" value="${esc(state.user||'')}"><button class="plate wide" ${busy?'disabled':''}>${busy?'Checking…':'Check my games'}</button></form>
  <p role="status" id="gs" class="${err?'':'soft'}">${esc(err||busy)}</p>
  ${r?`<hr class="rule"><table class="score"><caption class="soft small">As ${C.side==='b'?'Black':'White'} against 1.${C.entry}, last 6 months</caption><tr><th></th><th>Games</th><th>Won</th><th>Drew</th><th>Lost</th><th>Score</th></tr>
  <tr><th>1…${C.answer}</th><td>${r.course.n}</td><td>${r.course.won}</td><td>${r.course.draw}</td><td>${r.course.lost}</td><td><b>${pct(r.course)}</b></td></tr><tr><th>Anything else</th><td>${r.other.n}</td><td>${r.other.won}</td><td>${r.other.draw}</td><td>${r.other.lost}</td><td><b>${pct(r.other)}</b></td></tr></table>
  ${r.games.length?`<ul class="rows">${r.games.slice(0,20).map(gameRow).join('')}</ul>`:`<p>No 1…${C.answer} games yet. Play a few, then come back.</p>`}`:''}
  <details class="more"><summary>Paste a game instead</summary><label for="pgn" class="soft small">PGN from any site. Put your username above first</label><textarea class="field" id="pgn" rows="5"></textarea><button class="line" data-do="paste">Check this game</button></details>`;
  $('#gf').onsubmit=e=>{e.preventDefault();check($('#user').value)};
}
const slips=new Map();
function gameRow(g,i){
  const f=follow(g,C);g.f=f;const n=p=>Math.floor(p/2)+1,day=g.end?new Date(g.end).toLocaleDateString('en-GB',{day:'numeric',month:'short'}):'';
  const t=!f||f.who==='none'?'':f.who==='you'?`You left the course on move ${n(f.ply)}. You played <b>${dots(f.played,C.side)}</b>, the course plays <b>${dots(f.want,C.side)}</b>.`:f.who==='fine'?`On move ${n(f.ply)} you played ${dots(f.played,C.side)}, which is fine. The course plays ${dots(f.want,C.side)}.`:f.who==='them'?`You knew it all. White left the course on move ${n(f.ply)} with ${f.played}.`:`You played the whole line.`;
  const s=slips.get(g);
  return`<li class="game"><p><b>${esc(g.opp)}</b> <span class="soft">${g.res}${day?', '+day:''}</span></p><p>${t}</p>${s===undefined?'':s===null?'<p class="soft">The engine found no big mistakes in the opening.</p>':`<p>Biggest slip: move ${n(s.ply)}, <b>${dots(s.played,C.side)}</b>. Better was <b>${dots(s.bestSan,C.side)}</b>.</p>`}
  <div class="duo">${f?.who==='you'?`<button class="pick" data-g="${i}" data-a="fix">Practise it</button>`:''}${s===undefined?`<button class="pick" data-g="${i}" data-a="slip">Find my mistakes</button>`:s?`<button class="pick" data-g="${i}" data-a="mine">${state.mine[posKey(s.fen)]?'Added to reviews':'Add to my reviews'}</button>`:''}<button class="pick" data-g="${i}" data-a="look">Look</button></div></li>`;
}
async function check(name){
  err='';busy='Asking Chess.com…';state.user=name.trim();save();drawGames();
  try{found=await fetchGames(name,6,(n,of)=>{busy=`Reading month ${n} of ${of}…`;$('#gs').textContent=busy});
    for(const g of record(found,C).games){const f=follow(g,C);const id='seen|'+(g.url||g.end);if(f?.who==='you'&&state.cards[card(f.key)]&&!state.days[id]){makeDue(card(f.key));state.days[id]=1}}save();
  }catch(e){err=e.message}
  busy='';if(view==='games')drawGames();
}
async function gameDo(i,a,btn){
  const g=record(found,C).games[i],f=follow(g,C);
  if(a==='fix'){makeDue(card(f.key));const l=C.lines.find(l=>l.steps.some(s=>s.key===f.key));learn(l,'games')}
  else if(a==='look'){const c=new Chess(),steps=[];for(const m of g.moves){const fen=c.fen(),x=c.move(m);steps.push({san:x.san,fen,mine:x.color===C.side,key:posKey(fen),from:x.from,to:x.to})}
    const s=slips.get(g);analyse({title:'Against '+g.opp,steps,idea:''},s?s.ply:f?f.ply:0)}
  else if(a==='slip'){btn.disabled=true;
    try{const s=await slip(g,C,Math.max(4,f?.who==='you'?f.ply:(f?.ply||4)),34,think,(n,of)=>{btn.textContent=`Move ${n} of ${of}`});if(s){const c=new Chess(s.fen);s.bestSan=c.move({from:s.best.slice(0,2),to:s.best.slice(2,4),promotion:s.best[4]}).san}slips.set(g,s);if(view==='games'&&$('#play').hidden)drawGames()}
    catch(e){btn.disabled=false;btn.textContent='Try again';$('#gs').textContent=e.message}}
  else if(a==='mine'){const s=slips.get(g),k=posKey(s.fen);state.mine[k]={fen:s.fen,best:s.best,good:s.good,bestText:dots(s.bestSan,C.side),playedText:dots(s.played,C.side),opp:g.opp,line:toSan(s.fen,s.pv,5)};makeDue('mine|'+k);drawGames()}
}
/* ---------- buttons ---------- */
document.addEventListener('click',async e=>{
  sound.wake();const t=e.target.closest('button,[data-do]');if(!t)return;
  if(t.dataset.view)tabs(t.dataset.view);
  else if(t.id==='out')leave();
  else if(t.dataset.line){const l=lineOf(t.dataset.line);state.lines[C.id+'|'+l.id]?analyse(l,0):learn(l,'lines')}
  else if(t.dataset.a)gameDo(+t.dataset.g,t.dataset.a,t);
  else switch(t.dataset.do){
    case'next':learn(nextLine(),'train');break;case'review':review();break;case'rush':rush();break;case'spar':spar();break;
    case'backup':{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([backup()],{type:'application/json'}));a.download='snare-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5e3);break}
    case'restore':$('#file').click();break;
    case'paste':{state.user=$('#user').value.trim();save();const gs=splitPgn($('#pgn').value).map(p=>read(p,state.user.toLowerCase())).filter(Boolean);if(!gs.length){err='That game doesn’t have your username in it.';drawGames();break}err='';found=gs;drawGames();break}
  }
});
document.addEventListener('change',async e=>{
  if(e.target.id==='snd'){state.sound=e.target.checked;save();if(state.sound)sound.test()}
  if(e.target.id==='file'){const f=e.target.files[0];if(!f)return;try{restore(await f.text());drawTrain()}catch(x){alert(x.message||'That file couldn’t be read.')}}
});
addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#play').hidden)leave()});
tabs('train');
window.snare={state,C,GAPS,board,follow,read,record}; // for the tests
