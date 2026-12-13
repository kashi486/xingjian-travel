// Japan local rail planner. No API access, fares, live timetables or service checks.
// N02-25 graph and attribution: rail-data.js. Extra direct connections use reference
// running times from operators, with separate planning allowances for platform waits.
// 京成 Skyliner: medians of the published weekday and holiday tables, both directions.
// https://www.keisei.co.jp/keisei/tetudou/skyliner/us/traffic/skyliner_1126.php
// Tokyo Monorail: https://www.tokyo-monorail.co.jp/english/haneda-tokyo-access/company.html
// Tokyo Station Hotel access guide: Narita Express about 60 min to Tokyo.
// https://www.tokyostationhotel.jp/banquets/documents/pdf/Map_entranceguide.pdf
// Nankai Airport Express: https://www.nankai.co.jp/en_railway/access-timetable
(function(root){
 'use strict';
 const node=typeof module==='object'&&module.exports;
 const data=node?require('./rail-data.js'):root.TravelRailData;
 const pi=Math.PI/180;
 const distance=(a,b)=>111.195*Math.hypot(a.lat-b.lat,(a.lon-b.lon)*Math.cos((a.lat+b.lat)*pi/2));
 const inJapan=p=>Number.isFinite(p?.lat)&&Number.isFinite(p?.lon)&&p.lat>25&&p.lat<46&&p.lon>126&&p.lon<146;
 const walks=km=>km*1.25; // approximate street detour, walking 4.5 km/h
 const walkTime=km=>Math.ceil(km*60/4.5);
 const source='rail-estimate';
 const flights={
  NRT:['成田空港','空港第2ビル'],HND:['羽田空港第1ターミナル','羽田空港第2ターミナル','羽田空港第3ターミナル','羽田空港第1・第2ターミナル'],
  KIX:['関西空港'],ITM:['大阪空港'],UKB:['神戸空港'],NGO:['中部国際空港'],CTS:['新千歳空港'],
  FUK:['福岡空港'],OKA:['那覇空港'],SDJ:['仙台空港'],KMI:['宮崎空港'],YGJ:['米子空港']
 };
 const stations=[],grid=new Map(),byName=new Map(),cache=new Map();
 const cell=(x,y)=>x*10000+y;
 function addStation([name,y,x,line],special){
  const [tag,speed]=data.labels[line];
  const st={id:stations.length,name,lat:y/1e5,lon:x/1e5,line:special?.tag||tag,speed,express:!!special,wait:special?.wait??(speed===56?7:5),edges:[]};
  stations.push(st);
  const id=cell(Math.floor(st.lon*50),Math.floor(st.lat*50));
  if(!grid.has(id))grid.set(id,[]);
  grid.get(id).push(st);
  if(!byName.has(name))byName.set(name,[]);
  byName.get(name).push(st);
  return st;
 }
 function connect(a,b,metres,minutes){
  // A connection with no running time is a transfer, including a fresh boarding wait.
  const km=metres/1000;
  for(const [from,to] of [[a,b],[b,a]]){
   // Allow longer for locating airport express platforms and crossing ticket gates.
   const interchange=(from.express||to.express)?8:3;
   const leg=minutes==null?{km:walks(km),minutes:walkTime(walks(km))+interchange+to.wait,transfer:true}:{km,minutes};
   from.edges.push({...leg,to:to.id,from:from.id});
  }
 }
 function build(){
  for(const station of data.stations)addStation(station);
  for(const [a,b,m] of data.edges)connect(stations[a],stations[b],m,m*.06/stations[a].speed+.5);
  for(const [a,b,m] of data.transfer)connect(stations[a],stations[b],m);
  // Separate platforms keep reference express times from becoming a shortcut
  // between intermediate local stops and preserve interchange costs.
  for(const [a,b,tag,minutes,m,wait] of data.express){
   const pair=[a,b].map(id=>{
    const st=addStation(data.stations[id],{tag,wait}),base=stations[id];
    for(const edge of base.edges)if(edge.transfer)connect(st,stations[edge.to],edge.km*800);
    connect(st,base,0);
    return st;
   });
   connect(pair[0],pair[1],m,minutes);
  }
 }
 function nearby(p){
  const x=Math.floor(p.lon*50),y=Math.floor(p.lat*50);
  const links=[];
  for(let i=x-1;i<=x+1;i++)for(let j=y-1;j<=y+1;j++){
   for(const st of grid.get(cell(i,j))||[]){
    const d=distance(p,st);
    if(d<=1.35&&st.edges.length)links.push({id:st.id,minutes:walkTime(walks(d)),km:walks(d)});
   }
  }
  return links;
 }
 function access(p){
  const code=String(p.airportCode||p.code||'').toUpperCase();
  if(!Object.hasOwn(flights,code)){
   if(p.airportCode||(/^[A-Z]{3}$/.test(code)&&/机场|空港|airport/i.test([p.name,p.point].join(' '))))return [];
   return nearby(p);
  }
  const names=flights[code];
  const title=String(p.terminal||'').normalize('NFKC')+' '+String(p.name||'').normalize('NFKC');
  const terminal=Number(title.match(/(?:^|T(?:erminal)?\s*|第\s*)([1-9])(?=\D|$)/i)?.[1]||
   title.match(/([1-9])\s*号?航站楼/)?.[1])||0;
  if((['HND','NRT'].includes(code)&&terminal>3)||(code==='KIX'&&terminal>2))return [];
  let selected=names,minutes=8,detail=code+' 航站楼步行估算';
  if(code==='NRT')selected=[names[terminal>=2?1:0]];
  if(code==='HND')selected=!terminal||terminal===3?[names[2]]:[names[terminal===2?1:0],names[3]];
  if(code==='KIX'&&terminal===2){minutes=22;detail='KIX T2 接驳车与步行估算';}
  else if(code==='NRT'&&terminal===3){minutes=18;detail='NRT T3 经 T2 步行估算';}
  else if(!terminal&&['NRT','HND','KIX'].includes(code)){
   minutes=15;detail=code+' 航站楼待核实，按 '+(code==='HND'?'T3':'T1')+' 估算';
  }
  else if(terminal)detail=code+' T'+terminal+' 航站楼步行估算';
  // Never use a runway centroid as a walkable passenger entrance.
  return selected.flatMap(name=>byName.get(name)||[]).filter(s=>distance(p,s)<5&&s.edges.length)
   .map(s=>({id:s.id,km:0,minutes,detail}));
 }
 function push(heap,entry){
  let i=heap.length;
  while(i){
   const parent=(i-1)>>1;
   if(heap[parent][0]<=entry[0])break;
   heap[i]=heap[parent];i=parent;
  }
  heap[i]=entry;
 }
 function pop(heap){
  const first=heap[0],last=heap.pop();
  if(heap.length){
   let i=0;
   while(2*i+1<heap.length){
    let j=2*i+1;
    if(j+1<heap.length&&heap[j+1][0]<heap[j][0])j++;
    if(heap[j][0]>=last[0])break;
    heap[i]=heap[j];i=j;
   }
   heap[i]=last;
  }
  return first;
 }
 // One shortest-path tree per origin serves the whole destination matrix.
 function shortest(starts){
  const key=starts.map(s=>s.id+'@'+s.minutes).join(',');
  if(cache.has(key))return cache.get(key);
  const times=new Float64Array(stations.length).fill(Infinity),prev=[],heap=[];
  for(const s of starts){
   const time=s.minutes+stations[s.id].wait;
   times[s.id]=time;push(heap,[time,s.id]);
  }
  while(heap.length){
   const [time,id]=pop(heap);
   if(time!==times[id])continue;
   for(const edge of stations[id].edges){
    const next=time+edge.minutes;
    if(next>=times[edge.to]||next>240)continue;
    times[edge.to]=next;prev[edge.to]=edge;push(heap,[next,edge.to]);
   }
  }
  if(cache.size>=20)cache.delete(cache.keys().next().value);
  const tree={times,prev};
  cache.set(key,tree);return tree;
 }
 function route(a,b){
  if(!data||!inJapan(a)||!inJapan(b)||distance(a,b)>130)return null;
  if(!stations.length)build();
  const starts=access(a),ends=access(b);
  if(!starts.length||!ends.length)return null;
  const direct=distance(a,b);
  const walk=direct<=1.35&&!starts[0].detail&&!ends[0].detail?walkTime(walks(direct)):Infinity;
  const {times,prev}=shortest(starts);
  let best=null,total=Infinity;
  for(const end of ends){
   const t=times[end.id]+end.minutes;
   if(t<total){total=t;best=end;}
  }
  if(Number.isFinite(walk)&&walk<=total)return {minutes:walk,km:walks(direct),source,detail:'近距离步行估算 · 未核对街道与出入口'};
  if(!best||total>240)return null;
  const edges=[];let id=best.id;
  while(prev[id]){edges.push(prev[id]);id=prev[id].from;}
  const first=starts.find(s=>s.id===id),legs=[];
  let km=first.km+best.km,walksMin=first.minutes+best.minutes,wait=stations[first.id].wait;
  for(const edge of edges.reverse()){
   const from=stations[edge.from],to=stations[edge.to];
   km+=edge.km;
   if(edge.transfer){walksMin+=edge.minutes-to.wait;wait+=to.wait;continue;}
   const leg=legs.at(-1);
   if(leg?.to===edge.from){leg.to=edge.to;leg.minutes+=edge.minutes;}
   else legs.push({line:from.line,from:from.id,to:to.id,minutes:edge.minutes});
  }
  if(!legs.length||legs.length>5)return null;
  const labels=legs.map(l=>l.line+' '+stations[l.from].name+' → '+stations[l.to].name);
  const detail=[first.detail,labels.join('，换乘 '),best.detail,'乘车约 '+(Math.ceil(total)-walksMin-wait)+' 分钟，接驳步行及换乘约 '+walksMin+' 分钟，候车约 '+wait+' 分钟','日本轨道估算 · 非实时'].filter(Boolean).join(' · ');
  return {minutes:Math.ceil(total),km,source,detail};
 }
 const api={route};
 if(node)module.exports=api;else root.TravelRail=api;
})(globalThis);
