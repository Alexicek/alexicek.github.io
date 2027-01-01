// The board: tap or drag. Draws only what changed, so fast drilling stays smooth.
import {PIECES} from './pieces.js';
const NAME={p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen',k:'king'},still=matchMedia('(prefers-reduced-motion: reduce)');
export class Board{
  constructor(el,onmove){
    this.el=el;this.onmove=onmove;this.flip=true;this.can=false;this.sq={};this.now={};this.picked=null;
    el.classList.add('board');this.layout();this.input();
  }
  layout(){
    this.el.innerHTML='';this.sq={};this.now={};
    for(let y=0;y<8;y++)for(let x=0;x<8;x++){
      const f='abcdefgh'[this.flip?7-x:x],r=this.flip?y+1:8-y,s=f+r,b=document.createElement('button');
      b.type='button';b.dataset.sq=s;b.className='sq '+((x+y)%2?'dark':'light');
      if(x===0)b.dataset.rank=r;if(y===7)b.dataset.file=f;
      const p=document.createElement('span');p.className='pc';b.append(p);this.el.append(b);this.sq[s]=b;
    }
    this.layer=document.createElement('div');this.layer.className='arrow';this.el.append(this.layer);
  }
  xy(s){const f='abcdefgh'.indexOf(s[0]),r=+s[1]-1;return this.flip?[7-f,r]:[f,7-r]}
  // chess: a chess.js game. last: {from,to} to highlight and slide
  show(chess,last,slide=true){
    this.chess=chess;this.pick(null);
    for(const s in this.sq){
      const p=chess.get(s),k=p?(p.color==='w'?p.type.toUpperCase():p.type):'';
      const b=this.sq[s];
      if(this.now[s]!==k){b.firstChild.innerHTML=k?PIECES[k]:'';this.now[s]=k}
      b.setAttribute('aria-label',s+(p?' '+(p.color==='w'?'white ':'black ')+NAME[p.type]:''));
      b.classList.toggle('last',!!last&&(s===last.from||s===last.to));
      b.classList.remove('good','bad');
    }
    const king=chess.inCheck()&&chess.findPiece({type:'k',color:chess.turn()})[0];
    for(const s in this.sq)this.sq[s].classList.toggle('check',s===king);
    if(last&&slide&&!still.matches){
      const[a,b]=this.xy(last.from),[c,d]=this.xy(last.to);
      this.sq[last.to].firstChild.animate([{transform:`translate(${(a-c)*100}%,${(b-d)*100}%)`},{transform:'none'}],{duration:170,easing:'ease-out'});
    }
  }
  mark(s,c){this.sq[s]?.classList.add(c)}
  arrow(from,to){
    if(!from){this.layer.innerHTML='';return}
    const[a,b]=this.xy(from),[c,d]=this.xy(to),L=Math.hypot(c-a,d-b)*100,t=Math.atan2(d-b,c-a)*180/Math.PI;
    this.layer.innerHTML=`<svg viewBox="0 0 800 800" aria-hidden="true"><g transform="translate(${a*100+50} ${b*100+50}) rotate(${t})"><path d="M20 -9H${L-38}V-25L${L-4} 0L${L-38} 25V9H20Q12 0 20 -9Z"/></g></svg>`;
  }
  pick(s){
    this.picked=s;const to=s?this.chess.moves({square:s,verbose:true}):[];this.legal=to;
    for(const q in this.sq)this.sq[q].classList.remove('picked','to','take');
    if(s)this.sq[s].classList.add('picked');
    for(const m of to)this.sq[m.to].classList.add(m.captured?'take':'to');
  }
  go(s){
    const m=this.legal?.find(m=>m.to===s);if(!m)return false;
    const mv={from:m.from,to:m.to};if(m.promotion)mv.promotion='q';
    this.pick(null);this.onmove(mv);return true;
  }
  mine(s){const p=this.chess?.get(s);return p&&p.color===this.chess.turn()}
  tap(s){if(!this.can)return;if(this.picked&&this.go(s))return;this.pick(this.mine(s)&&s!==this.picked?s:null)}
  input(){
    const el=this.el;let d=null;
    const at=e=>{const r=el.getBoundingClientRect(),x=Math.floor((e.clientX-r.left)*8/r.width),y=Math.floor((e.clientY-r.top)*8/r.height);
      if(x<0||x>7||y<0||y>7)return null;return'abcdefgh'[this.flip?7-x:x]+(this.flip?y+1:8-y)};
    const drop=()=>{if(d?.p){d.p.style.transform='';d.p.parentNode.style.zIndex=''}el.querySelector('.over')?.classList.remove('over');d=null};
    el.addEventListener('pointerdown',e=>{
      if(!this.can||e.button||!e.isPrimary)return;const s=at(e);if(!s)return;e.preventDefault();
      if(this.picked&&this.legal.some(m=>m.to===s)){this.go(s);return}
      if(!this.mine(s)){this.pick(null);return}
      const was=this.picked;this.pick(s);el.setPointerCapture(e.pointerId);
      d={s,was,x:e.clientX,y:e.clientY,p:this.sq[s].firstChild};
    });
    el.addEventListener('pointermove',e=>{
      if(!d)return;const x=e.clientX-d.x,y=e.clientY-d.y;if(!d.on&&Math.hypot(x,y)<7)return;
      d.on=true;d.p.parentNode.style.zIndex=5;d.p.style.transform=`translate(${x}px,${y}px) scale(1.35)`;
      el.querySelector('.over')?.classList.remove('over');const s=at(e);if(s)this.sq[s].classList.add('over');
    });
    el.addEventListener('pointerup',e=>{
      if(!d)return;const s=at(e),{on,was,s:from}=d;drop();
      if(on){if(!s||!this.go(s))this.pick(null)}else if(was===from)this.pick(null);
    });
    el.addEventListener('pointercancel',drop);
    el.addEventListener('click',e=>{if(e.detail===0){const s=e.target.closest('[data-sq]')?.dataset.sq;if(s)this.tap(s)}});
  }
}
