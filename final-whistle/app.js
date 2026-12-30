// Final Whistle: one request per competition gives scores, scorers, cards and stats together.
const API='https://site.api.espn.com/apis/site/v2/sports/soccer/'
const ENGLAND='448'
const ENGLAND_COMPS=['uefa.nations','uefa.euroq','fifa.worldq.uefa','fifa.friendly','fifa.world','uefa.euro']
const LIVE=15e3, IDLE=5*60e3, SOON=10*60e3, ENGLAND_CHECK=10*60e3, OLD=50e3
const STATS=[['possessionPct','Possession','%'],['totalShots','Shots',''],['shotsOnTarget','On target',''],['wonCorners','Corners',''],['foulsCommitted','Fouls','']]
const $=id=>document.getElementById(id)
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const uk=(d,o)=>new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',...o}).format(d)
const clock=d=>uk(d,{hour:'2-digit',minute:'2-digit'})
const dayKey=d=>uk(d,{year:'numeric',month:'2-digit',day:'2-digit'}).split('/').reverse().join('')
const minute=t=>String(t||'').replace(/'/g,'')+"'"
const open=new Set(), rows=new Map(), scores=new Map(), goalAt=new Map()
let league=[], england=[], englandComps=ENGLAND_COMPS, englandAt=0, englandDay='', englandOK=false, goodAt=0, failed=false, tableFailed=false, view=location.hash==='#table'?'table':'scores', timer

// Spurs' navy badge disappears on black, so use the light one the feed also has.
const badge=u=>/^https:/.test(u||'')?u.replace('/500/367.png','/500-dark/367.png'):''
async function board(slug,dates){
  const r=await fetch(API+slug+'/scoreboard'+(dates?'?dates='+dates:''),{cache:'no-store',signal:AbortSignal.timeout(9000)})
  if(!r.ok)throw Error(r.status)
  const d=await r.json()
  if(!Array.isArray(d.events))throw Error('No events')
  return d.events.map(e=>{try{return read(e)}catch{return null}}).filter(Boolean)
}
function read(e){
  const c=e.competitions[0], s=e.status||c.status, t=s.type
  const side=w=>{
    const x=c.competitors.find(k=>k.homeAway===w), stats={}
    for(const k of x.statistics||[])stats[k.name]=k.displayValue
    return {id:String(x.team.id),name:x.team.shortDisplayName||x.team.displayName,abbr:x.team.abbreviation,logo:badge(x.team.logo),score:x.score??'',pens:x.shootoutScore,stats}
  }
  const home=side('home'),away=side('away'),odd=/POSTPON|SUSPEND|ABANDON|DELAY|CANCEL|INTERRUPT/.test(t.name||'')
  const phase=odd?'off':t.completed||t.state==='post'?'done':t.state==='in'?'live':'pre'
  const date=new Date(e.date)
  let when=''
  if(phase==='off')when=t.description||'Off'
  else if(phase==='done')when=/PEN/.test(t.name)?'Pens':/EXTRA|AET/.test(t.name)?'After extra time':'Full time'
  else if(phase==='live')when=/HALF_?TIME/.test(t.name)?'Half-time':/SHOOTOUT/.test(t.name)?'Penalties':minute(s.displayClock)
  const events=(c.details||[]).filter(d=>!d.shootout&&(d.scoringPlay||d.redCard||d.yellowCard)).map(d=>({
    at:minute(d.clock?.displayValue),side:String(d.team?.id)===home.id?'h':'a',goal:!!d.scoringPlay,red:!!d.redCard,
    who:d.athletesInvolved?.[0]?.shortName||'',note:d.ownGoal?' (own goal)':d.penaltyKick?' (pen)':''}))
  return {id:String(e.id),date,phase,when,home,away,events}
}

let running=null
const refresh=()=>running||=check().finally(()=>{running=null})
async function check(){
  clearTimeout(timer)
  const now=Date.now(), today=dayKey(now)
    // The feed files late kick-offs under the American date, so mornings also ask for yesterday. It refuses date ranges.
    , days=+uk(now,{hour:'2-digit',hourCycle:'h23'})<12?[today,dayKey(now-864e5)]:[today]
  try{
  if(today!==englandDay){england=england.filter(onNow);englandAt=0;englandOK=false}
  const askEngland=england.some(hot)||now-englandAt>ENGLAND_CHECK
  const wide=now-englandAt>ENGLAND_CHECK
  const comps=wide?ENGLAND_COMPS:englandComps
  const wantTable=Table.age>(view==='table'?60e3:ENGLAND_CHECK)
  const [pl,tab,...eng]=await Promise.allSettled([board('eng.1'),wantTable?Table.load():null,...(askEngland?comps.map(c=>Promise.all(days.map(d=>board(c,d))).then(x=>x.flat())):[])])
  const at=Date.now()
  failed=pl.status==='rejected'
  if(!failed)league=pl.value
  if(wantTable)tableFailed=tab.status==='rejected'
  if(askEngland){
    const got=eng.filter(r=>r.status==='fulfilled')
    if(got.length===eng.length){
      england=got.flatMap(r=>r.value).filter(g=>isEngland(g)&&onNow(g))
      englandComps=comps.filter((c,i)=>eng[i].value.some(isEngland))
      englandOK=true; if(wide)englandAt=at
      englandDay=today
    }else{englandDay=today;if(england.length)failed=true}
  }
  if(!failed)goodAt=at
  for(const g of [...england,...league]){
    const total=(+g.home.score||0)+(+g.away.score||0), before=scores.get(g.id)
    if(g.phase==='live'&&before!==undefined&&total>before)goalAt.set(g.id,at)
    if(before!==undefined&&total<before)goalAt.delete(g.id)
    scores.set(g.id,total)
  }
  await Table.learn(league)
  draw()
  }catch(e){failed=true;console.error(e);status()}
  finally{schedule()}
}
const isEngland=g=>g.home.id===ENGLAND||g.away.id===ENGLAND
const onNow=g=>g.phase==='live'||dayKey(g.date)===dayKey(Date.now())||(g.date<Date.now()&&Date.now()-g.date<12*3600e3)
const hot=g=>g.phase==='live'||(g.phase==='pre'&&g.date-Date.now()<SOON)
const anyHot=()=>[...england,...league].some(hot)
function schedule(){
  clearTimeout(timer)
  if(document.hidden)return
  let wait=failed||anyHot()?LIVE:IDLE
  for(const g of [...england,...league])if(g.phase==='pre'){const d=g.date-SOON-Date.now();if(d>0)wait=Math.min(wait,d+1000)}
  timer=setTimeout(refresh,wait)
}

function draw(){
  const box=$('games'), order={live:0,pre:1,off:2,done:3}
  const sort=l=>[...l].sort((a,b)=>order[a.phase]-order[b.phase]||a.date-b.date)
  const parts=[]
  if(england.length)parts.push(['england','England',sort(england)])
  parts.push(['league','Premier League',sort(league)])
  const seen=new Set()
  for(const [key,title,list] of parts){
    let s=$(key)
    if(!s){s=document.createElement('section');s.id=key;s.innerHTML='<h2><gold-text size="19" oneline>'+title+'</gold-text></h2><p class="day soft small"></p><div class="rows"></div>'}
    const days=[...new Set(list.map(g=>dayKey(g.date)))], one=days.length===1
    const label=d=>dayKey(d)===dayKey(Date.now())?'Today':uk(d,{weekday:'long',day:'numeric',month:'long'})
    s.querySelector('.day').textContent=!list.length?(goodAt?'No games listed right now.':'Scores will appear here once the connection works.'):one?label(list[0].date):''
    const holder=s.querySelector('.rows')
    list.forEach((g,i)=>{seen.add(g.id);const el=row(g,one);if(holder.children[i]!==el)holder.insertBefore(el,holder.children[i]||null)})
    if(!s.isConnected)key==='england'?box.prepend(s):box.append(s)
  }
  for(const [id,el] of rows)if(!seen.has(id)){el.remove();rows.delete(id)}
  if(!england.length)$('england')?.remove()
  put($('league-table'),Table.html(league))
  status()
}
function row(g,one){
  let el=rows.get(g.id)
  if(!el){
    el=document.createElement('div')
    el.innerHTML='<button class="game" aria-expanded="false" aria-controls="d'+esc(g.id)+'"></button><div class="detail" id="d'+esc(g.id)+'" hidden></div>'
    el.firstChild.onclick=()=>{open.has(g.id)?open.delete(g.id):open.add(g.id);show(el,g.id)}
    rows.set(g.id,el); show(el,g.id)
  }
  const goal=Date.now()-(goalAt.get(g.id)||0)<60e3
  el.className=g.phase+(goal?' goal':'')
  const crest=t=>t.logo?'<img class="crest" alt="" src="'+esc(t.logo)+'" data-abbr="'+esc(t.abbr)+'">':'<span class="crest none">'+esc(t.abbr)+'</span>'
  const team=(t,w)=>'<span class="team '+w+'"><span'+(/\S{11}/.test(t.name)?' class="long"':'')+'>'+esc(t.name)+'</span>'+crest(t)+'</span>'
  const has=g.home.score!==''&&g.away.score!=='', result=g.home.score+'-'+g.away.score
  const kick=(one?'':uk(g.date,{weekday:'short',day:'numeric',month:'short'}))
  const mid=g.phase==='pre'?'<span class="score">'+clock(g.date)+'</span>'+(kick?'<span class="when">'+kick+'</span>':'')
    :g.phase==='off'?'<span class="when">'+esc(g.when)+'</span>'
    :(g.phase==='live'&&has?'<gold-number size="25">'+esc(result)+'</gold-number>':'<span class="score">'+esc(has?result:'-')+'</span>')
     +'<span class="when">'+esc(goal?'Goal! '+g.when:g.when)+'</span>'
     +(g.home.pens!=null&&g.away.pens!=null?'<span class="when">Pens '+esc(g.home.pens)+'-'+esc(g.away.pens)+'</span>':'')
  put(el.firstChild,team(g.home,'h')+'<span class="mid">'+mid+'</span>'+team(g.away,'a')+'<gold-icon class="more" name="next" size="15"></gold-icon>')
  put(el.lastChild,detail(g))
  return el
}
// Redraw only what changed, so nothing flickers and an open game stays open.
function put(el,html){if(el.was===html)return;el.was=html;el.innerHTML=html}
function show(el,id){const on=open.has(id);el.firstChild.setAttribute('aria-expanded',on);el.lastChild.hidden=!on}
function detail(g){
  if(g.phase==='pre')return '<p class="soft key">Goals, cards and stats appear here after kick-off.</p>'
  if(g.phase==='off')return '<p class="soft key">No stats for this game yet.</p>'
  const ev=g.events.map(e=>{
    const icon=e.goal?'':'<span class="card'+(e.red?' red':'')+'" role="img" aria-label="'+(e.red?'Red card':'Yellow card')+'"></span>'
    const who=esc(e.who||(e.goal?'Goal':'Card'))+esc(e.note), text=e.goal?'<b>'+who+'</b>':e.side==='h'?who+icon:icon+who
    return '<li><span class="at">'+esc(e.at)+'</span><span class="'+e.side+'">'+text+'</span></li>'}).join('')
  const st=STATS.map(([k,label,unit])=>{
    const h=parseFloat(g.home.stats[k]),a=parseFloat(g.away.stats[k])
    if(!Number.isFinite(h)||!Number.isFinite(a))return ''
    const sum=h+a, w=sum?h/sum*100:50, n=v=>Math.round(v)+unit
    const hh=unit?Math.round(h):h, aa=unit?100-hh:a
    return '<div class="stat"><div><b>'+n(hh)+'</b><span>'+label+'</span><b>'+n(aa)+'</b></div><div class="bar" aria-hidden="true"><i class="'+(h>=a&&sum?'lead':'')+'" style="width:'+w+'%"></i><i class="'+(a>=h&&sum?'lead':'')+'" style="width:'+(100-w)+'%"></i></div></div>'}).join('')
  return (ev?'<ul class="events">'+ev+'</ul>':'<p class="soft key" style="margin-bottom:14px">'+(+g.home.score||+g.away.score?'Scorers aren’t listed yet.':'No goals or cards.')+'</p>')+(st||'<p class="soft key">No stats available for this game.</p>')
}
function status(){
  const s=$('status'), live=[...england,...league].filter(g=>g.phase==='live').length
  const old=goodAt&&live&&Date.now()-goodAt>OLD
  const lost=failed&&(!goodAt||old)||old
  s.classList.toggle('lost',!!lost); document.body.classList.toggle('stale',!!lost)
  const text=lost?(goodAt?'Not updating. Scores are from '+clock(goodAt)+'. Trying again…':'Can’t reach the scores. Trying again…')
    :!goodAt?'Getting the scores…':(live?live+(live===1?' game':' games')+' live. ':'')+'Updated '+uk(goodAt,{hour:'2-digit',minute:'2-digit',second:'2-digit'})
      +(englandDay&&!englandOK?'. Couldn’t check for an England game.':'')
  if(s.textContent!==text)s.textContent=text
}
document.addEventListener('error',e=>{const i=e.target;if(i.classList?.contains('crest')){const x=document.createElement('span');x.className='crest none';x.textContent=i.dataset.abbr;i.replaceWith(x)}},true)
document.addEventListener('visibilitychange',()=>document.hidden?clearTimeout(timer):refresh())
addEventListener('pageshow',e=>e.persisted&&refresh())
addEventListener('online',refresh)
// The Refresh button always makes a new check, and says plainly whether it worked.
let resting
$('now').onclick=async()=>{
  const b=$('now'),say=(t,c='')=>{b.textContent=t;b.className=c}
  if(b.getAttribute('aria-disabled')==='true')return
  clearTimeout(resting); b.setAttribute('aria-disabled','true'); say('Checking…')
  const shown=new Promise(r=>setTimeout(r,500))
  if(running)await running
  englandAt=0; Table.stale(); await refresh(); await shown
  const bad=failed||(view==='table'&&tableFailed)
  say(bad?'No signal':'Up to date',bad?'bad':'good')
  $('said').textContent=bad?'Could not reach the scores':'Scores are up to date'
  b.removeAttribute('aria-disabled')
  resting=setTimeout(()=>{say('Refresh');$('said').textContent=''},3000)
}
function look(v){
  view=v
  for(const b of document.querySelectorAll('[data-view]'))b.setAttribute('aria-pressed',b.dataset.view===v)
  $('games').hidden=v!=='scores'; $('table').hidden=v!=='table'
}
for(const b of document.querySelectorAll('[data-view]'))b.onclick=()=>{look(b.dataset.view);history.replaceState(null,'',view==='table'?'#table':location.pathname+location.search);if(view==='table'&&Table.age>60e3)refresh()}
look(view)
setInterval(status,5000)
refresh()
