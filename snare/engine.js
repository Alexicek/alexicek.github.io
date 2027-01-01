// Stockfish 19 Lite in a worker. One job at a time; a new job replaces the old one.
import {Chess} from './chess.js';
let w=null,ready=null,job=null,idle=null;
function start(){
  if(ready)return ready;
  return ready=new Promise((ok,no)=>{
    const fail=()=>{ready=null;w=null;no(new Error('The engine couldn’t start. Check your signal and try again.'))};
    const t=setTimeout(fail,45000);
    try{w=new Worker(new URL('engine/stockfish-19-lite-single.js',location.href))}catch{clearTimeout(t);fail();return}
    w.onerror=()=>{clearTimeout(t);fail()};
    w.onmessage=e=>{const s=String(e.data);if(s==='uciok'){w.postMessage('setoption name Hash value 16');w.postMessage('isready')}else if(s==='readyok'&&!job){clearTimeout(t);w.onmessage=hear;ok()}};
    w.postMessage('uci');
  });
}
function hear(e){
  const s=String(e.data);if(!job)return;
  if(s.startsWith('info')&&s.includes(' pv ')){
    const sc=s.match(/score (cp|mate) (-?\d+)/),n=+(s.match(/multipv (\d+)/)?.[1]||1),d=+(s.match(/ depth (\d+)/)?.[1]||0);
    if(!sc||/bound/.test(s))return;
    const v=+sc[2],sign=job.turn==='w'?1:-1;
    job.out[n]={depth:d,mate:sc[1]==='mate'?v*sign:null,cp:(sc[1]==='mate'?(v>0?100000-v:-100000-v):v)*sign,pv:s.split(' pv ')[1].trim().split(/\s+/)};
    if(job.live&&performance.now()-job.at>140){job.at=performance.now();job.live(job.out.slice(1).filter(Boolean))}
  }else if(s.startsWith('bestmove')){
    const j=job;job=null;const r=j.out.slice(1).filter(Boolean);j.ok({best:s.split(' ')[1],lines:r});idle?.();
  }
}
export function stop(){if(job){job.live=null;w?.postMessage('stop')}}
// cp and mate are always from White's side
export async function think(fen,{ms=1500,depth=0,lines=1,elo=0,live=null}={}){
  await start();
  while(job){stop();await new Promise(r=>{idle=r});idle=null}
  return new Promise(ok=>{
    job={ok,live,out:[],at:0,turn:fen.split(' ')[1]};
    w.postMessage('setoption name MultiPV value '+lines);
    w.postMessage('setoption name UCI_LimitStrength value '+(elo?'true':'false'));
    if(elo)w.postMessage('setoption name UCI_Elo value '+elo);
    w.postMessage('position fen '+fen);
    w.postMessage('go '+(depth?'depth '+depth+' ':'')+'movetime '+ms);
  });
}
export function san(fen,pv,n=8){
  const c=new Chess(fen),o=[];
  for(const u of pv.slice(0,n)){try{const no=c.moveNumber(),t=c.turn(),m=c.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});o.push((t==='w'?no+'. ':o.length?'':no+'… ')+m.san)}catch{break}}
  return o.join(' ');
}
