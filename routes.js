'use strict';
// One directed table per city, shared by every generation. Only coordinates leave the page.
const TripRoutes = (() => {
 const world=typeof module==='object'&&module.exports?require('./international.js'):globalThis.TravelWorld;
 const providers={
  car:'https://router.project-osrm.org/table/v1/driving/',
  walk:'https://routing.openstreetmap.de/routed-foot/table/v1/foot/'
 };
 const key=p=>p.lon.toFixed(6)+','+p.lat.toFixed(6);
 const valid=p=>Number.isFinite(p?.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180;
 const cache=new Map();
 let nextRequest=0;
 async function read(url,headers={}){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),18000);
  try{
   const res=await fetch(url,{signal:controller.signal,credentials:'omit',headers});
   if(res.ok)return await res.json();
   throw Error('HTTP '+res.status);
  }finally{clearTimeout(timer)}
 }
 async function search(city,term,kind=''){
  let reason='';
  const area=world?.city(city||term);
  if(area&&kind!=='hotel'){
   const q=term.trim().toLowerCase();
   const matches=area.spots.filter(([name])=>!q||name.includes(q)||world.localName(city,name).includes(q));
   if(matches.length){
    const local=matches.map(([name,lat,lon])=>({name,lat,lon,address:area.local+' · '+world.localName(city,name)}));
    local.notice='常去景点';return local;
   }
  }
  if(!area&&typeof Domestic!=='undefined'&&Domestic.enabled()){
   try{
    const points=city?await Domestic.places(city,term,kind):await Domestic.center(term);
    if(points.length)return points;
    reason='高德未找到匹配地点。';
   }catch(e){reason=e.message}
  }
  const hits=await photon(city,term,kind);
  if(reason)hits.notice=reason+' 已改用开放地图。';
  return hits;
 }
 async function photon(city,term,kind=''){
  const url=new URL('https://photon.komoot.io/api/');
  const area=world?.city(city||term);
  if(area){
   url.searchParams.set('q',(area.local+' '+(city?world.localName(city,term):'')).trim());
   url.searchParams.set('bbox',area.bounds.join(','));
   url.searchParams.set('lat',area.center[0]);url.searchParams.set('lon',area.center[1]);
  }else url.searchParams.set('q',(city+' '+term).trim());
  url.searchParams.set('limit',kind?'30':'8');
  const tags=kind==='hotel'?['tourism:hotel','tourism:guest_house']:kind==='spot'?['tourism:attraction','tourism:museum','tourism:viewpoint','historic:monument','leisure:park']:[];
  for(const tag of tags)url.searchParams.append('osm_tag',tag);
  const {features}=await read(url,{'Accept-Language':'zh-CN,zh'});
  return features.filter(({properties:a,geometry})=>{
   if(area){
    const [lon,lat]=geometry.coordinates;
    return (!a.countrycode||a.countrycode.toUpperCase()===area.iso)&&world.within(area,{lon,lat});
   }
   if(!city)return true;
   if(a.countrycode&&a.countrycode!=='CN')return false;
   const names=[a.state,a.city,a.county,a.district].filter(Boolean);
   if(names.some(n=>n.replace(/市$/,'')===city.replace(/市$/,'')))return true;
   return !kind&&!a.city;
  }).slice(0,12).map(f=>{
   const a=f.properties,[lon,lat]=f.geometry.coordinates;
   const address=[a.state,a.city,a.district,a.street,a.housenumber].filter(Boolean).join(' ');
   const type={N:'node',W:'way',R:'relation'}[a.osm_type];
   return {lat,lon,name:a.name,address,osm:type&&Number.isSafeInteger(a.osm_id)?type+'/'+a.osm_id:null};
  }).filter(p=>valid(p)&&p.name);
 }
 async function table(points,mode){
  const coordinates=points.map(key),url=providers[mode]+coordinates.join(';')+'?annotations=duration,distance';
  if(cache.has(url))return cache.get(url);
  await new Promise(r=>setTimeout(r,Math.max(0,nextRequest-Date.now())));
  nextRequest=Date.now()+1100;
  let data;
  try{data=await read(url)}catch{throw Error('路网服务暂时无法连接，请重试，或手动选择离线估算。')}
  if(data.code!=='Ok')throw Error('未取得路网数据，请检查地点或更换出行方式。');
  const snap=points.map((p,i)=>{
   const d=data.sources?.[i]?.distance;
   if(!Number.isFinite(d)||d<0||d>500)throw Error(p.name+' 距可用道路过远或定位失败，请改选入口或切换出行方式。');
   return Math.round(d);
  });
  const edges=points.map((p,i)=>points.map((q,j)=>{
   if(i===j)return {time:0,km:0};
   const seconds=data.durations?.[i]?.[j],metres=data.distances?.[i]?.[j];
   if(!Number.isFinite(seconds)||seconds<=0||!Number.isFinite(metres)||metres<=0)return null;
   return {time:Math.ceil(seconds/60),km:metres/1000};
  }));
  const result={index:Object.fromEntries(coordinates.map((id,i)=>[id,i])),edges,snap,at:new Date().toISOString()};
  if(cache.size>=16)cache.delete(cache.keys().next().value);
  cache.set(url,result);
  return result;
 }
 async function prepare(s,c,mode,progress=()=>{},options={}){
  const transit=mode==='transit'||mode==='manual';
  if(!transit&&!Object.hasOwn(providers,mode)&&mode!=='offline')throw Error('请选择通勤方式。');
  const routing={mode:mode==='offline'?'car':mode,source:mode==='offline'?'offline':'OSRM',tables:{}};
  const groups=[];
  for(const [id,city] of Object.entries(c.cities)){
   const visits=c.visits.filter(p=>p.cityId===id);
   if(!visits.length)continue;
   const rows=[...s.hotels,...(s.hotelStays||[])].filter(h=>h.city===id);
   const hotels=rows.filter(valid);
   const area=world?.city(city.name);
   if(area&&[...hotels,...visits].some(p=>!world.within(area,p)))throw Error(city.name+' 有坐标超出当前选点范围，请核对酒店和景点位置。');
   if(!hotels.length)throw Error(city.name+' 需要酒店位置，请在生成区补充酒店坐标或搜索酒店。');
   if(s.mode==='demo'&&!city.demoBase&&!Object.hasOwn(TravelMOEA.PLACES,city.name.replace(/市$/,'')))
    throw Error(city.name+' 没有内置示例位置。请搜索酒店并设为示例住宿点。');
   if(mode==='offline')continue;
   const points=[...new Map([...hotels,...visits].map(p=>[key(p),p])).values()];
   if(points.length>100)throw Error(city.name+' 的酒店和景点合计超过 100 个，请减少候选。');
   groups.push({id,city,points,visits,hotels});
  }
  const abroad=groups.some(g=>world?.city(g.city.name));
  if(abroad&&mode==='transit')throw Error('日本暂不支持高德公交，请手填公交时间或选择其他通勤方式。');
  if(transit){
   const adapter=typeof module==='object'&&module.exports?require('./transit.js'):Transit;
   const tables=mode==='manual'?adapter.entered(groups):groups.length?await adapter.prepare(groups,c,progress,options):{};
   return {mode:'transit',source:mode==='manual'?'manual':'AMap',tables};
  }
  if(!abroad&&groups.length&&options.key&&options.preferAmap){
   const adapter=typeof module==='object'&&module.exports?require('./transit.js'):Transit;
   try{
    const tables=await adapter.prepare(groups,c,progress,{...options,mode});
    return {mode,source:'AMap',tables};
   }catch(e){
    if(options.signal?.aborted)throw e;
    routing.fallback=e.message+' 已改用 OSRM 路网。';
    progress(routing.fallback);
   }
  }
  for(const [i,g] of groups.entries()){
   options.signal?.throwIfAborted();
   progress('正在查询 '+g.city.name+' 的'+(mode==='walk'?'步行':'驾车')+'路线 · '+(i+1)+' / '+groups.length);
   let t;
   try{t=await table(g.points,mode)}catch(e){throw Error((routing.fallback||'')+e.message)}
   options.signal?.throwIfAborted();
   const edge=(a,b)=>t.edges[t.index[key(a)]][t.index[key(b)]];
   for(const p of g.visits){
    for(const h of g.hotels){
     if(!edge(h,p)||!edge(p,h))throw Error(h.name+' 与 '+p.name+' 之间缺少往返路线，请更换位置或交通方式。');
    }
    for(const q of g.visits)if(!edge(p,q))throw Error(p.name+' 到 '+q.name+' 无可用路线，请更换位置或交通方式。');
   }
   routing.tables[g.id]=t;
  }
  return routing;
 }
 return {search,photon,prepare,valid,key};
})();
if(typeof module==='object'&&module.exports)module.exports=TripRoutes;
