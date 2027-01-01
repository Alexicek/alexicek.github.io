// Small wooden sounds, made on the device. No files.
import {state} from './store.js';
let a;
export function wake(){if(!state.sound)return;try{a??=new(window.AudioContext||window.webkitAudioContext)();if(a.state!=='running')a.resume()}catch{}}
function knock(t,f,v){
  const n=a.createBufferSource(),b=a.createBuffer(1,a.sampleRate*.05,a.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.exp(-i/(a.sampleRate*.006));
  const p=a.createBiquadFilter(),g=a.createGain();p.type='bandpass';p.frequency.value=f*3;p.Q.value=1;g.gain.value=v;n.buffer=b;n.connect(p).connect(g).connect(a.destination);n.start(t);
  for(const[m,l]of[[1,.09],[2.7,.045]]){const o=a.createOscillator(),k=a.createGain();o.frequency.value=f*m;k.gain.setValueAtTime(v*.5/m,t);k.gain.exponentialRampToValueAtTime(.0001,t+l);o.connect(k).connect(a.destination);o.start(t);o.stop(t+l)}
}
const on=()=>state.sound&&a?.state==='running';
export function play(m){if(!on())return;const t=a.currentTime;knock(t,m?.captured?250:310,.5);if(m?.captured)knock(t+.045,190,.35)}
export function no(){if(!on())return;knock(a.currentTime,110,.5)}
export function win(){if(!on())return;[392,523,659].forEach((f,i)=>{const o=a.createOscillator(),g=a.createGain(),t=a.currentTime+i*.09;o.type='triangle';o.frequency.value=f;g.gain.setValueAtTime(.12,t);g.gain.exponentialRampToValueAtTime(.0001,t+.4);o.connect(g).connect(a.destination);o.start(t);o.stop(t+.4)})}
export function test(){wake();setTimeout(()=>play(),80)}
