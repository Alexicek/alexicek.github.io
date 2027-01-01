// Everything Snare remembers lives on this device.
const KEY='snare.v1',H=3600e3;
export const GAPS=[4,24,72,168,384,840,2160].map(h=>h*H);
const fresh=()=>({v:1,cards:{},lines:{},rush:0,user:'',mine:{},sound:true,days:{}});
let s;try{s={...fresh(),...JSON.parse(localStorage.getItem(KEY)||'{}')}}catch{s=fresh()}
export const state=s;
export let saved=true;
export function save(){try{localStorage.setItem(KEY,JSON.stringify(s));saved=true}catch{saved=false}}
// level goes up only when a card was due, so drilling early can't fake progress
export function grade(k,right,now=Date.now()){
  const c=s.cards[k]||{l:-1,due:0,n:0,x:0},due=c.due<=now;
  c.n++;
  if(!right){c.x++;c.l=0;c.due=now+10*60e3}
  else if(due||c.l<0){c.l=Math.min(c.l+1,GAPS.length-1);c.due=now+GAPS[c.l]}
  s.cards[k]=c;const d=new Date(now).toLocaleDateString('en-CA');s.days[d]=(s.days[d]||0)+1;save();
}
export const isDue=(k,now=Date.now())=>!!s.cards[k]&&s.cards[k].due<=now;
export function makeDue(k){const c=s.cards[k]||{l:0,n:0,x:0};c.due=0;c.l=0;s.cards[k]=c;save()}
export const backup=()=>JSON.stringify(s);
export function restore(text){
  const o=JSON.parse(text);if(o?.v!==1||typeof o.cards!=='object'||typeof o.lines!=='object')throw new Error('That isn’t a Snare backup.');
  for(const c of Object.values(o.cards))if(!Number.isFinite(c.due)||!Number.isInteger(c.l)||c.l>=GAPS.length)throw new Error('That backup is damaged.');
  for(const k of Object.keys(s))delete s[k];Object.assign(s,fresh(),o);save();
}
