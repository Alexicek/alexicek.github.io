// Reads public Chess.com games and compares them with the course. Nothing is sent anywhere else.
import {Chess} from './chess.js';
const API='https://api.chess.com/pub/player/';
export const posKey=fen=>fen.split(' ').slice(0,4).join(' ');
async function get(u){
  let r;try{r=await fetch(u,{credentials:'omit',referrerPolicy:'no-referrer'})}catch{throw new Error('Couldn’t reach Chess.com. Check your signal and try again.')}
  if(r.status===404)throw new Error('Chess.com doesn’t know that username.');
  if(r.status===429)throw new Error('Chess.com is busy. Try again in a minute.');
  if(!r.ok)throw new Error('Chess.com couldn’t send your games ('+r.status+').');
  return r.json();
}
export async function fetchGames(name,months,step){
  name=name.trim().toLowerCase().replace(/^@/,'');
  if(!/^[a-z0-9_-]{2,40}$/.test(name))throw new Error('Type just your username, without a link.');
  const all=(await get(API+name+'/games/archives')).archives||[],out=[];
  for(const[i,u]of all.slice(-months).reverse().entries()){
    step?.(i+1,Math.min(months,all.length));
    if(!/^https:\/\/api\.chess\.com\/pub\/player\//.test(u))continue;
    for(const g of(await get(u)).games||[])if(g.rules==='chess'&&g.pgn&&!g.initial_setup?.match(/^(?!rnbqkbnr\/pppppppp\/8\/8\/8\/8\/PPPPPPPP\/RNBQKBNR)/))out.push(read(g.pgn,name,g));
  }
  return out.filter(Boolean);
}
export function read(pgn,name,g={}){
  const h=k=>pgn.match(new RegExp('\\['+k+' "([^"]*)"'))?.[1]||'';
  const white=g.white?.username||h('White'),black=g.black?.username||h('Black');
  const side=white.toLowerCase()===name?'w':black.toLowerCase()===name?'b':null;if(!side)return null;
  const moves=pgn.replace(/^\s*\[.*\]\s*$/gm,' ').replace(/\{[^}]*\}|\([^)]*\)|;[^\n]*/g,' ').replace(/\d+\.+|\$\d+|[!?]+/g,' ').replace(/(1-0|0-1|1\/2-1\/2|\*)\s*$/,'').trim().split(/\s+/).filter(Boolean);
  const r=h('Result'),res=r==='1/2-1/2'?'draw':r==='1-0'?(side==='w'?'won':'lost'):r==='0-1'?(side==='b'?'won':'lost'):'';
  const link=String(g.url||h('Link'));
  return{side,opp:side==='w'?black:white,moves,res,end:g.end_time?g.end_time*1000:Date.parse(h('UTCDate').replace(/\./g,'-')+'T'+(h('UTCTime')||'00:00:00')+'Z')||0,
    url:/^https:\/\/www\.chess\.com\/game\/(live|daily)\/[\w-]+$/.test(link)?link:'',speed:h('TimeControl')};
}
export function splitPgn(text){return text.split(/(?=^\[Event )/m).map(s=>s.trim()).filter(Boolean)}
const starts=(g,line)=>line.split(' ').every((m,i)=>g.moves[i]===m);
// How this opening is doing against everything else you play to the same first move
export function record(games,course){
  const mine=games.filter(g=>g.side===course.side&&g.moves[0]===course.entry),sum=a=>({n:a.length,won:a.filter(g=>g.res==='won').length,draw:a.filter(g=>g.res==='draw').length,lost:a.filter(g=>g.res==='lost').length});
  return{course:sum(mine.filter(g=>g.moves[1]===course.answer)),other:sum(mine.filter(g=>g.moves[1]!==course.answer)),games:mine.filter(g=>g.moves[1]===course.answer).sort((a,b)=>b.end-a.end)};
}
// Follow one game through the course and say who left it first
export function follow(g,course){
  const c=new Chess();let deep=0;
  for(const[i,san]of g.moves.entries()){
    const k=posKey(c.fen()),mine=c.turn()===course.side,book=course.pos[k];
    if(mine){
      if(!book)return{who:deep?'end':'none',ply:i,fen:c.fen(),deep};
      if(book.m!==san){
        const ok=book.alts.some(a=>a[0]===san);let played;try{played=c.move(san)}catch{return null}
        return{who:ok?'fine':'you',ply:i,key:k,played:san,want:book.m,why:book.why,fen:played.before,deep};
      }
      deep++;
    }
    const more=!mine&&i>0&&!course.replies[k];
    try{c.move(san)}catch{return null}
    if(more)return{who:'end',ply:i,fen:c.fen(),deep};
    if(!mine&&i>0&&!course.pos[posKey(c.fen())]&&i+1<g.moves.length)return{who:'them',ply:i,played:san,fen:c.fen(),deep};
  }
  return{who:'end',ply:g.moves.length,fen:c.fen(),deep};
}
// Your biggest slip between two points of the game. think() gives scores from White's side.
export async function slip(g,course,from,to,think,step){
  const c=new Chess(),sign=course.side==='w'?1:-1,at=[];
  for(const[i,san]of g.moves.slice(0,to).entries()){if(c.turn()===course.side&&i>=from)at.push([i,c.fen(),san]);try{c.move(san)}catch{break}}
  let worst=null;const cap=v=>Math.max(-1000,Math.min(1000,v));
  for(const[n,[i,fen,san]]of at.entries()){
    step?.(n+1,at.length);
    const a=await think(fen,{ms:800,depth:13,lines:3}),t=new Chess(fen),m=t.move(san);if(!a.lines[0]||a.best===m.lan)continue;
    if(t.isGameOver())continue;
    const b=await think(t.fen(),{ms:600,depth:12});if(!b.lines[0])continue;
    const drop=cap(a.lines[0].cp*sign)-cap(b.lines[0].cp*sign);
    if(drop>=150&&(!worst||drop>worst.drop+80))worst={ply:i,fen,played:san,best:a.best,good:a.lines.filter(l=>a.lines[0].cp*sign-l.cp*sign<=50).map(l=>l.pv[0]),pv:a.lines[0].pv,before:a.lines[0].cp,after:b.lines[0].cp,drop};
  }
  return worst;
}
