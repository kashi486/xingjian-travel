(function(root){
'use strict';
const node=typeof module==='object'&&module.exports;
const world=node?require('./international'):root.TravelWorld;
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
function parse(data,ms,back){
 const rows=[];
 for(const item of data.connections||data.journeys||[]){
  const legs=item.legs||item.sections||[];
  if(!legs.length||legs.some(l=>l.cancelled||l.canceled))continue;
  const start=Date.parse(item.from?.departure||legs[0].departure);
  const end=Date.parse(item.to?.arrival||legs.at(-1).arrival);
  const minutes=Math.ceil((back?ms-start:end-ms)/60000);
  if(!(end>start&&minutes>0&&minutes<=360)||(back?end>ms:start<ms))continue;
  const parts=legs.map(l=>{
   const line=l.line?.name||(l.journey?.category?[l.journey.category,l.journey.number].filter(Boolean).join(' '):l.journey?.name);
   if(!line)return l.walking||l.walk?'步行':null;
   return [l.origin?.name||l.departure?.station?.name,line,l.destination?.name||l.arrival?.station?.name].filter(Boolean).join(' → ');
  });
  if(parts.every(Boolean))rows.push({minutes,detail:parts.join(' · '),source:'timetable'});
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
 const r=parse(await res.json(),ms,back);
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
   try{r=await bus(name,a,b,ms,false,options)}catch(e){options.signal?.throwIfAborted();throw Error(label+' 查询失败，请重试或手填路线。')}
   if(!r)throw Error(name+' '+a.name+' → '+b.name+' 未找到公交路线，请手填或更换方式。');
   t.edges[i][j]={time:r.minutes,km:r.km||0,distanceUnknown:!r.km,details:r.detail};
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
  const id=f[side],name=names.get(id),back=side==='from',airport=airports.resolve(f,side,name);
  if(!airport)continue;
  const points=id===c.home?[options.home]:hotels.filter(h=>h.city===id);
  for(const p of points){
   if(!roads.valid(p))continue;
   if(world.city(name)&&!world.within(world.city(name),p))continue;
   const [a,b]=back?[p,airport]:[airport,p];
   const ms=reference(name,back?f.departure:f.arrival)-(back?c.buffer*3600000:0);
   const useBus=mode==='transit'&&provider(name);
   const key=[airport.code,airport.terminal,coord(a),coord(b),useBus&&useBus!=='日本铁路'?ms:''].join('|');
   if(!cache.has(key)){
    options.signal?.throwIfAborted();
    progress('计算机场接驳 · '+airport.code+' · '+(cache.size+1));
    let r;
    try{
     if(useBus==='日本铁路'||++queries<=40){
      if(useBus)r=await bus(name,a,b,ms,back,options);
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
const api={tables,transfers,provider,parse,request,reference,bus};
if(node)module.exports=api;else root.TravelMobility=api;
})(globalThis);
