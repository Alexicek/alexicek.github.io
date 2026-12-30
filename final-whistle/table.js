// The live table. ESPN's own table only changes some time after full time, so this takes that table and
// adds the games being played. A finished game is added until ESPN has counted it, so it never counts twice.
const Table=(()=>{
  const URL_='https://site.api.espn.com/apis/v2/sports/soccer/eng.1/standings'
  const RESULTS=id=>API+'eng.1/teams/'+id+'/schedule'
  let entries=null, at=0, base={}, unsure=false
  try{base=JSON.parse(localStorage.getItem('fw-base'))||{}}catch{}
  const keep=()=>{const k=Object.keys(base);for(const x of k.slice(0,Math.max(0,k.length-60)))delete base[x];try{localStorage.setItem('fw-base',JSON.stringify(base))}catch{}}
  const json=async u=>{const r=await fetch(u,{cache:'no-store',signal:AbortSignal.timeout(9000)});if(!r.ok)throw Error(r.status);return r.json()}

  async function load(){
    const d=await json(URL_), list=(d.children?.[0]?.standings||d.standings)?.entries
    if(!Array.isArray(list)||list.length<10)throw Error('No table')
    const next=list.map(e=>{
      const v=n=>{const x=e.stats.find(s=>s.name===n)?.value;if(!Number.isFinite(x))throw Error('Missing '+n);return x}
      const logo=e.team.logos?.[0]?.href||''
      return {id:String(e.team.id),name:e.team.shortDisplayName||e.team.displayName,abbr:e.team.abbreviation,logo:/^https:/.test(logo)?logo:'',
        rank:v('rank'),p:v('gamesPlayed'),w:v('wins'),d:v('ties'),l:v('losses'),f:v('pointsFor'),a:v('pointsAgainst'),pts:v('points'),zone:e.note?.description||''}
    }).sort((x,y)=>x.rank-y.rank)
    entries=next; at=Date.now()
  }
  const sides=g=>[[g.home,g.away],[g.away,g.home]]
  const counts=g=>(g.phase==='live'||g.phase==='done')&&g.home.score!==''&&g.away.score!==''
  const recent=g=>Date.now()-g.date<20*3600e3

  // How many games had each club played before this one? Seen before or during the game, ESPN's table says.
  // Opened for the first time after full time, the club's list of results says.
  async function learn(games){
    if(!entries)return
    let changed=false; unsure=false
    for(const g of games.filter(recent)){
      const known=base[g.id]||={}
      for(const [t] of sides(g)){
        if(known[t.id]!==undefined)continue
        const e=entries.find(x=>x.id===t.id); if(!e)continue
        if(g.phase==='live'||(g.phase==='pre'&&g.date-Date.now()<3*3600e3)){known[t.id]=e.p;changed=true}
      }
    }
    const ask=games.filter(g=>g.phase==='done'&&recent(g)).flatMap(g=>sides(g).filter(([t])=>base[g.id][t.id]===undefined&&entries.some(e=>e.id===t.id)).map(([t])=>[g,t]))
    const got=await Promise.allSettled(ask.map(async([g,t])=>{
      const d=await json(RESULTS(t.id)); if(!Array.isArray(d.events))throw Error('No results')
      base[g.id][t.id]=d.events.filter(e=>String(e.id)!==g.id&&e.competitions?.[0]?.status?.type?.completed&&!/POSTPON|ABANDON|CANCEL/.test(e.competitions[0].status.type.name||'')&&new Date(e.date)<g.date).length
      changed=true
    }))
    unsure=got.some(r=>r.status==='rejected')
    if(changed)keep()
  }

  function build(games){
    const now=entries.map(e=>({...e})), then=entries.map(e=>({...e}))
    const add=(t,gf,ga,n)=>{t.p+=n;t.f+=gf*n;t.a+=ga*n;if(gf>ga){t.w+=n;t.pts+=3*n}else if(gf===ga){t.d+=n;t.pts+=n}else t.l+=n}
    for(const g of games)if(counts(g)&&(g.phase==='live'||recent(g)))for(const [t,o] of sides(g)){
      const x=now.find(e=>e.id===t.id), y=then.find(e=>e.id===t.id), before=base[g.id]?.[t.id]
      if(!x)continue
      const gf=+t.score, ga=+o.score, included=before!==undefined&&entries.find(e=>e.id===t.id).p>before
      if(g.phase==='live')x.live=gf+'-'+ga
      if(g.phase==='done'&&before===undefined)continue
      if(included)add(y,gf,ga,-1); else add(x,gf,ga,1)
    }
    const order=(a,b)=>b.pts-a.pts||(b.f-b.a)-(a.f-a.a)||b.f-a.f||a.rank-b.rank
    now.sort(order); then.sort(order)
    now.forEach((t,i)=>{t.pos=i+1;t.move=then.findIndex(e=>e.id===t.id)-i;t.zone=entries[i].zone})
    return now
  }
  const kind=z=>/champions/i.test(z)?'cl':/europa/i.test(z)?'el':/conference/i.test(z)?'co':/relegat/i.test(z)?'rel':''
  function html(games){
    if(!entries)return '<p class="soft">'+(at?'':'The table hasn’t loaded yet. Tap Refresh to try again.')+'</p>'
    const rows=build(games), playing=games.filter(g=>g.phase==='live'&&counts(g)).length
    const note=playing?'As it stands, counting '+(playing===1?'the game':'the '+playing+' games')+' being played now.':'Latest table.'
    const gd=n=>n>0?'+'+n:n<0?'−'+-n:'0'
    const move=n=>n>0?'<span class="up" role="img" aria-label="up '+n+' today">▲'+n+'</span>':n<0?'<span class="down" role="img" aria-label="down '+-n+' today">▼'+-n+'</span>':''
    const crest=t=>t.logo?'<img class="crest" alt="" src="'+esc(t.logo)+'" data-abbr="'+esc(t.abbr)+'">':''
    const zones=[...new Map(rows.filter(t=>kind(t.zone)).map(t=>[kind(t.zone),t.zone])).entries()]
    return '<p class="day soft small">'+note+(unsure?' Some of today’s results may not be counted yet.':'')+'</p>'
      +'<table class="league"><thead><tr><th scope="col"><span class="said">Position</span></th><th scope="col"><span class="said">Change today</span></th><th scope="col" class="club">Club</th><th scope="col"><span class="said">Score now</span></th><th scope="col"><abbr title="Played">P</abbr></th><th scope="col" class="wide-only">W</th><th scope="col" class="wide-only">D</th><th scope="col" class="wide-only">L</th><th scope="col"><abbr title="Goal difference">GD</abbr></th><th scope="col"><abbr title="Points">Pts</abbr></th></tr></thead><tbody>'
      +rows.map(t=>'<tr class="'+kind(t.zone)+(t.live?' playing':'')+'"><td class="pos">'+t.pos+'</td><td class="move">'+move(t.move)+'</td><th scope="row" class="club"><span>'+crest(t)+'<span'+(/\S{11}/.test(t.name)?' class="long"':'')+'>'+esc(t.name)+'</span></span></th><td class="now">'+(t.live||'')+'</td><td>'+t.p+'</td><td class="wide-only">'+t.w+'</td><td class="wide-only">'+t.d+'</td><td class="wide-only">'+t.l+'</td><td>'+gd(t.f-t.a)+'</td><td class="pts">'+t.pts+'</td></tr>').join('')
      +'</tbody></table><p class="zones soft small">'+zones.map(([k,z])=>'<span class="'+k+'">'+esc(z)+'</span>').join('')+(playing?'<span class="g">Green score: playing now, that club’s goals first</span>':'')+'</p>'
  }
  return {load,learn,html,build,get age(){return Date.now()-at},get ready(){return !!entries},stale(){at=0}}
})()
