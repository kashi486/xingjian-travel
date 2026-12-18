(function(root){
'use strict';
const node=typeof module==='object'&&module.exports;
const world=node?require('./international'):root.TravelWorld;
const journey=node?require('./journey'):root.TravelJourney;
const airports=node?require('./airports'):root.TravelAirports;
const rail=node?require('./rail-network'):root.TravelRail;
const transit=node?require('./transit'):Transit;
const roads=node?require('./routes'):TripRoutes;
const coord=p=>[p.lat,p.lon].join(',');
function provider(name){
 const area=world.city(name);
 return area?.iso==='JP'?'日本铁路':area?.iso==='CH'?'瑞士公共交通':area?.code==='ber'?'柏林 BVG':null;
}
function reference(name,time){
 return world.instant(name,Date.parse(time.replace(' ','T')+'Z'));
}
function request(name,a,b,ms,back){
 const swiss=provider(name)==='瑞士公共交通';
 const url=new URL(swiss?'https://transport.opendata.ch/v1/connections':'https://v6.bvg.transport.rest/journeys');
 const iso=world.localStamp(name,ms).toISOString();
 const args=swiss?{from:coord(a),to:coord(b),date:iso.slice(0,10),time:iso.slice(11,16),isArrivalTime:+back,limit:3}:
  {[back?'arrival':'departure']:new Date(ms).toISOString(),results:3,stopovers:false};
 if(!swiss)for(const [side,p] of [['from',a],['to',b]]){
  args[side+'.type']='location';args[side+'.latitude']=p.lat;args[side+'.longitude']=p.lon;args[side+'.address']=side;
 }
 url.search=new URLSearchParams(args);
 return url;
}
function parse(data,ms,back,change=0){
 const rows=[];
 for(const item of data.connections||data.journeys||[]){
  const legs=item.legs||item.sections||[];
  if(item.cancelled||item.canceled||!legs.length||legs.some(l=>l.cancelled||l.canceled||l.journey?.cancelled))continue;
  const vehicles=legs.filter(l=>l.line||l.journey);
  const gaps=vehicles.slice(1).map((l,i)=>{
   const prev=vehicles[i];
   return (Date.parse(l.departure?.departure||l.departure)-Date.parse(prev.arrival?.arrival||prev.arrival))/60000;
  });
  if(gaps.some(n=>!Number.isFinite(n)||n<change))continue;
  const start=Date.parse(item.from?.departure||legs[0].departure);
  const end=Date.parse(item.to?.arrival||legs.at(-1).arrival);
  const minutes=Math.ceil((back?ms-start:end-ms)/60000);
  if(!(end>start&&minutes>0&&minutes<=360)||(back?end>ms:start<ms))continue;
  const parts=legs.map(l=>{
   const line=l.line?.name||(l.journey?.category?[l.journey.category,l.journey.number].filter(Boolean).join(' '):l.journey?.name);
   if(!line)return l.walking||l.walk?'步行':null;
   return [l.origin?.name||l.departure?.station?.name,line,l.destination?.name||l.arrival?.station?.name].filter(Boolean).join(' → ');
  });
  if(parts.every(Boolean))rows.push({minutes,walkOnly:vehicles.length===0,detail:parts.join(' · ')+(gaps.length?' · 最短换乘 '+Math.floor(Math.min(...gaps))+' 分钟':''),source:'timetable'});
 }
 return rows.sort((a,b)=>a.minutes-b.minutes)[0];
}
async function bus(name,a,b,ms,back,options){
 const label=provider(name);
 if(label==='日本铁路')return rail.route(a,b);
 if(!label||!Number.isFinite(ms))return null;
 const timeout=AbortSignal.timeout(12000);
 const signal=options.signal?AbortSignal.any([options.signal,timeout]):timeout;
 const res=await fetch(request(name,a,b,ms,back),{signal,credentials:'omit',referrerPolicy:'no-referrer'});
 if(!res.ok)throw Error(label+' 查询失败 '+res.status);
 const data=await res.json();
 if(!Array.isArray(data?.connections??data?.journeys)||data.errors?.length||data.error)throw Error(label+' 返回数据异常');
 const r=parse(data,ms,back,options.change);
 if(r)r.detail=label+' · '+world.localStamp(name,ms).toISOString().slice(0,16).replace('T',' ')+(back?' 前到达':' 出发')+' · '+r.detail+'（含等待或到达余量）';
 return r;
}
async function tables(groups,c,progress,options){
 const out={},domestic=groups.filter(g=>!world.city(g.city.name));
 if(domestic.length)Object.assign(out,await transit.prepare(domestic,c,progress,options));
 let count=0;
 for(const g of groups.filter(g=>world.city(g.city.name))){
  const name=g.city.name,label=provider(name);
  if(!label)throw Error(name+' 暂无境外公交数据，请改选手填路线、步行或驾车。');
  const pairs=transit.pairs(g);
  if(label!=='日本铁路'&&(count+=pairs.length)>48)throw Error('境外公交查询超过 48 段，请减少候选酒店或景点。');
  const t=out[g.id]=transit.skeleton(g,label);
  const ms=reference(name,(g.city.arrivalDate||c.start)+' '+(options.clock||'09:00'));
  for(const [k,{a,b,i,j}] of pairs.entries()){
   options.signal?.throwIfAborted();
   progress(label+' · '+(k+1)+' / '+pairs.length);
   let r;
   try{r=await bus(name,a,b,ms,false,{...options,change:c.journey?.change})}catch(e){options.signal?.throwIfAborted();throw Error(label+' 查询失败，请重试或手填路线。')}
   if(!r)throw Error(name+' '+a.name+' → '+b.name+' 未找到公交路线，请手填或更换方式。');
   t.edges[i][j]={time:r.minutes,walkOnly:r.walkOnly,km:r.km||0,distanceUnknown:!r.km,details:r.detail};
   if(k%20===19)await new Promise(resolve=>setTimeout(resolve,0));
  }
 }
 return out;
}
async function transfers(s,c,mode,progress=()=>{},options={}){
 const byFlight=s.flights.map(()=>({in:{},out:{}})),cache=new Map();
 const names=new Map(s.cities.map(p=>[p.id,p.name]));
 const hotels=[...s.hotels,...(s.hotelStays||[])];
 let queries=0;
 const roadCache=new Map();
 for(const [i,f] of s.flights.entries())for(const side of ['from','to']){
  if(journey.ground(f))continue;
  const id=f[side],name=names.get(id),back=side==='from',airport=airports.resolve(f,side,name);
  if(!airport)continue;
  const points=id===c.home?[options.home]:hotels.filter(h=>h.city===id);
  for(const p of points){
   if(!roads.valid(p))continue;
   if(world.city(name)&&!world.within(world.city(name),p))continue;
   const [a,b]=back?[p,airport]:[airport,p];
   const ms=reference(name,back?f.departure:f.arrival)+60000*(back?-c.buffer*60:journey.exit(c,f,names.get(f.from),names.get(f.to)));
   const useBus=mode==='transit'&&provider(name);
   const key=[airport.code,airport.terminal,coord(a),coord(b),useBus&&useBus!=='日本铁路'?ms:''].join('|');
   if(!cache.has(key)){
    options.signal?.throwIfAborted();
    progress('计算机场接驳 · '+airport.code+' · '+(cache.size+1));
    let r;
    try{
     if(useBus==='日本铁路'||++queries<=40){
      if(useBus){
       r=await bus(name,a,b,ms,back,{...options,change:c.journey?.change});
       if(!r&&useBus!=='日本铁路')r={unavailable:true,source:'timetable'};
      }
      else{
       const pair=coord(airport)+'/'+coord(p);
       if(!roadCache.has(pair)){
        const t=await roads.table([airport,p],'car',options.signal);
        roadCache.set(pair,t.edges);
       }
       const edges=roadCache.get(pair),edge=back?edges[1][0]:edges[0][1];
       if(edge)r={source:'OSRM',minutes:edge.time,detail:'OSRM 驾车估算，不含实时路况'};
       else r={unavailable:true};
      }
     }
    }catch(e){options.signal?.throwIfAborted()}
    options.signal?.throwIfAborted();
    const prefix=airport.code+' · '+airport.point+' · ';
    cache.set(key,r?.unavailable?r:r?{...r,detail:prefix+r.detail}:{source:'manual',minutes:c.ground*60,detail:prefix+'未取得路线，按预留时间'});
   }
   byFlight[i][back?'out':'in'][id===c.home?'@home':p.hotel+'@'+roads.key(p)]=cache.get(key);
  }
 }
 return {byFlight};
}
// Check only edges actually used by the Pareto set. Timetable requests never
// run inside fitness evaluation. A longer journey triggers a new allocation
// of the visit windows. Unverified and infeasible departures stay distinct.
async function verify(plans,c,cache,progress=()=>{},options={}){
 const conflicts=new Set(),pending=new Set(),limit=32;
 const checks=[];
 for(const p of plans){
  p.v.checkedRides=0;p.v.pendingRides=0;
  for(const st of p.v.stays){
   const t=c.routing.tables[st.city];
   if(!['柏林 BVG','瑞士公共交通'].includes(t?.source))continue;
   const points=Object.fromEntries(Object.entries(t.index).map(([xy,i])=>{const [lon,lat]=xy.split(',').map(Number);return [i,{lon,lat}]}));
   for(const day of st.schedule?.days||[])for(const l of day.legs){
    if(!l.minutes||!l.edge)continue;
    const [i,j]=l.edge,ms=reference(st.name,day.date+' '+l.start);
    const a=points[i],b=points[j],key=[st.name,coord(a),coord(b),ms].join('|');
    checks.push({p,l,key,ms,a,b,st,edge:t.edges[i][j]});
   }
  }
 }
 // Process sequentially to respect public service request limits.
 const updates=new Map();
 for(const {p,l,key,ms,a,b,st,edge} of checks){
  options.signal?.throwIfAborted();
  if(!cache.has(key)&&cache.size<limit){
   progress('按实际出发时刻复核 '+st.name+' · '+(cache.size+1));
   try{cache.set(key,await bus(st.name,a,b,ms,false,{...options,change:c.journey?.change})||false)}
   catch(e){options.signal?.throwIfAborted();cache.set(key,null)}
  }
  const r=cache.get(key);
  if(r==null){
   pending.add(p);p.v.pendingRides++;continue;
  }
  if(!r||r.minutes>l.minutes){
   conflicts.add(p);
   if(r)updates.set(edge,Math.max(updates.get(edge)||0,r.minutes));
  }else{
   l.details=r.detail+(r.minutes<l.minutes?' · 另留 '+(l.minutes-r.minutes)+' 分钟':'');
   p.v.checkedRides++;
  }
 }
 return {conflicts,pending,updates};
}
async function optimize(s,c,progress,message){
 const doRun=()=>root.TravelMOEA.optimize(s,c,progress);
 let result=await doRun(),count=result.evaluations;
 if(c.routing?.mode!=='transit'||c.routing.source!=='regional'||!result.plans.length)return result;
 const cache=new Map(),controller=new AbortController(),cancel=document.getElementById('stopTransit');
 cancel.hidden=false;cancel.disabled=false;cancel.onclick=()=>controller.abort();
 try{
  for(let pass=0;pass<3;pass++){
   const {conflicts,updates}=await verify(result.plans,c,cache,message,{signal:controller.signal});
   if(!conflicts.size)break;
   if(pass===2||!updates.size){
    result.plans=result.plans.filter(p=>!conflicts.has(p));
    result.diagnostics=['按实际出发时刻未找到能衔接景点的班次，请放宽时段或减少景点。'];
    break;
   }
   for(const [edge,time] of updates)edge.time=time;
   result=await doRun();count+=result.evaluations;
  }
  result.evaluations=count;return result;
 }finally{cancel.hidden=true;cancel.onclick=null}
}
const api={verify,optimize,tables,transfers,provider,parse,request,reference,bus};
if(node)module.exports=api;else root.TravelMobility=api;
})(globalThis);
