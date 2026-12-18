'use strict';
// 仅在用户明确开启自由排序或指定景点时扩展原有机酒搜索。
function routeHint(){
 $('routeHelp').textContent=$('routeMode').value==='free'
 ?'以输入日期之差作为各站基准晚数，在 1 至 14 晚内增减一晚。忽略各站到达日，保留全程日期、分站预算与整段当地支出。请使用示例或完整快照。'
 :'按日期窗口搜索。推迟日期只有在相应机票和住宿都有报价时才可选。';
}
$('routeMode').onchange=routeHint;
function travelPreferences(c){
 c.freeRoute=$('routeMode').value==='free';
 if(c.freeRoute){
  c.flex=Math.min(...Object.values(c.cities).map(t=>t.flex));
  for(const t of Object.values(c.cities)){
   delete t.arrivalDate;delete t.departureDate;
   t.min=Math.max(1,t.min-1);t.max=Math.min(14,t.max+1);
  }
 }
 return Picker.configure(c);
}
function spanText(minutes){
 const m=Math.round(minutes);
 return (m>=60?Math.floor(m/60)+' 小时 ':'')+(m%60||!m?m%60+' 分钟':'');
}
function stayTimes(s){
 const budget='可用 '+hours(s.play)+' / 至少 '+s.minPlay+' h';
 if(!s.schedule)return budget+(result.config.pendingVisits?.some(p=>p.cityId===s.city)?'，酒店待定位，所选景点尚未排程':'，未选景点，通勤与游玩待定');
 const base=result.config.cities[s.city].demoBase;
 return budget+' ｜净游玩 '+spanText(s.visitMinutes)+' ｜通勤 '+spanText(s.commute*60)+' ｜等候 '+spanText(s.waitMinutes)+' ｜空档 '+spanText(s.freeMinutes)+(base?' ｜示例住宿点 '+esc(base.name):'');
}
function scheduleHTML(st){
 if(!st.schedule)return '';
 const mode={walk:'步行',car:'驾车',transit:'公交 / 地铁'}[result.config.routing.mode];
 const table=result.config.routing.tables[st.city];
 const reference=table?.source==='AMap'&&table.clock?'<p class="tip">高德参考出发时间 '+esc(table.date+' '+table.clock)+'，各天沿用。出行前请核对班次。</p>':'';
 const sources=result.config.visits.filter(p=>p.cityId===st.city).map(p=>{
  const {source,raw}=p.hours;
  const label=source===p.name||source.startsWith(p.name+' · ')?source:p.name+' · '+source;
  return '<div class="tip">'+esc(label+(raw?' · '+raw:''))+'</div>';
 }).join('');
 function opening(node,date){
  const p=result.config.visits.find(p=>p.cityId===st.city&&p.name===node.name);
  if(!p?.autoHours)return '';
  if(!p.hours.rules)return ' · 开放时间待核实';
  const desc=VisitHours.describe(VisitHours.slotsAt(p.hours,date));
  return ' · '+(desc==='全天开放'?desc:'开放时段 '+desc);
 }
 const skipped=st.schedule.unscheduled.map(p=>'<p class="tip">未排入 · '+esc(p.name)+'　'+esc(p.reason)+'</p>').join('');
 return reference+sources+st.schedule.days.filter(d=>d.nodes.length).map(d=>{
  const items=[...d.nodes.map(p=>[p.start,p.end,p.name+' · 游览 '+p.minutes+' 分钟'+opening(p,d.date),'stop']),
   ...d.legs.map(l=>[l.start,l.end,l.from+' → '+l.to+' · '+mode+' '+l.minutes+' 分钟'+(l.distanceUnknown?'':' · '+l.distanceKm.toFixed(1)+' km')+(l.details?' ｜'+l.details:''),'road'])].sort((a,b)=>a[0].localeCompare(b[0])||a[1].localeCompare(b[1]));
  let last=d.start,html='';
  for(const [start,end,text,cls] of items){
   if(last<start)html+='<div class="wait">'+esc(last+'–'+start)+'　等候</div>';
   html+='<div class="'+cls+'">'+esc(start+'–'+end+'　'+text)+'</div>';last=end;
  }
  return '<div class="visit-day"><b>'+esc(d.date)+' · 游览 '+d.visitMinutes+' 分钟 · 通勤 '+d.travelMinutes+' 分钟</b>'+html+'</div>';
 }).join('')+skipped;
}
function ledger(v){
 const box=$('timeLedger');box.hidden=!v.commuteKnown;
 if(box.hidden)return;
 const entries=[['净游玩',v.visitMinutes,'#1f7a5c'],['通勤',Math.round(v.commute*60),'#537ba2'],['等候',v.waitMinutes,'#de964d'],['未安排',v.freeMinutes,'#b9cec4']];
 box.innerHTML='<b>各站可用时段合计 '+spanText(v.availablePlay*60)+'</b><div class="strip" aria-hidden="true">'+entries.map(([,n,color])=>'<span style="flex:'+n+';background:'+color+'"></span>').join('')+'</div><div class="keys">'+entries.map(([name,n,color])=>'<span><i style="background:'+color+'"></i>'+name+' '+spanText(n)+'</span>').join('')+'</div>';
}
function showChoices(r,labels,selectedIndex){
 const notes=[r.config.mode==='single'?'本次最低价方案。':'标签仅比较本次候选。综合折中按各项归一化后距理想点最近选取。'];
 const source=$('resultSource');
 source.textContent=r.pricing.mode==='demo'?'示例价格':r.pricing.estimated?'估算价格':'';
 source.hidden=!source.textContent;
 const v=r.plans[selectedIndex].v,route=r.config.routing;
 Picker.showDates(v.stays);
 ledger(v);
 const pending=r.config.pendingVisits?.length;
 $('pickPrompt').hidden=v.commuteKnown||!!pending;
 $('fixHotelLocation').hidden=!pending&&!r.config.excludedHotels;
 if(pending){
  notes.push(r.config.positionNotice);
  if(!v.commuteKnown){
   $('play').nextElementSibling.textContent='酒店待定位，尚未扣除通勤';
   $('commute').nextElementSibling.textContent='确认酒店位置后计算';
  }
 }
 if(r.config.hotelSources?.length)notes.push('酒店位置来源：'+r.config.hotelSources.join('、')+'。坐标为近似值，请核对酒店入口。');
 const partial=v.commuteKnown&&v.unplannedCities.length;
 $('commuteLabel').textContent=partial?'已选城市通勤':'市内通勤';
 if(partial)$('playLabel').textContent='已选城市净游玩';
 if(v.commuteKnown&&r.pricing.mode==='demo')$('commute').nextElementSibling.textContent+=' · 示例住宿';
 if(!r.config.visits.length&&!pending)notes.push('未选景点，通勤和净游玩待核实。仅比较 9 至 20 时的可用时段。');
 else if(r.config.visits.length){
  if(route.fallback)notes.push(route.fallback);
  notes.push(route.source==='manual'?'按手填公交总耗时排程。':route.source==='regional'?'柏林和瑞士先用参考时刻排程，再按计划出发时间复核。日本按铁路网估时，首末班待核实。':route.mode==='transit'?'高德公交 / 地铁，按各站参考时刻查询，含步行与等车，不随实际出发时刻更新。':route.source!=='offline'?(route.source==='AMap'?'高德 · ':'OSRM · ')+(route.mode==='walk'?'步行':'驾车')+'路网时间，不含实时路况和停车。':'离线估算 · 直线距离按 25 公里/小时换算，未查询路网。');
  const distances=Object.values(route.tables).flatMap(t=>t.snap);
  if(distances.length)notes.push('候选地点至路网最远约 '+Math.max(...distances)+' 米，接驳未计入。');
  const unsure=r.config.visits.filter(p=>p.autoHours&&!p.hours.rules);
  if(unsure.length)notes.push(unsure.map(p=>p.name).join('、')+' 开放时间待核实，仅按行程空档暂排，请出发前确认。');
  notes.push('净游玩只计计划停留，不含等候、空档或排队。');
  if(v.unplannedCities.length)notes.push(v.unplannedCities.join('、')+(pending?' 未排景点':' 未选景点')+'，时段计入未安排，通勤和净游玩仅汇总其他城市。');
  if(r.config.excludedHotels)notes.push('已排除未定位的酒店。可在第 4 步补充位置后重新比较。');
 }
 if(r.pricing.mode==='demo')notes.push('机酒价格为示例，未指定酒店时使用模拟坐标。');
 const missing=v.legs.reduce((n,l)=>n+l.charges.pending.length,0)+v.stays.reduce((n,st)=>n+(st.cityFares?.unknown||0),0);
 const uncertain=v.legs.some(l=>!l.outTransfer||[l.outTransfer,l.inTransfer].some(t=>['manual','rail-estimate','OSRM'].includes(t.source)));
 if(missing)notes.push('有 '+missing+' 项费用待核价，尚未计入总费用和预算判断。');
 if(uncertain)notes.push('部分机场接驳为估计或备用时长，请核实首末班及实际路况。');
 if(v.checkedRides)notes.push('已按出发时间复核 '+v.checkedRides+' 段市内班次。');
 if(v.pendingRides)notes.push(v.pendingRides+' 段市内班次尚未复核，沿用参考时刻。');
 $('qualityNote').textContent=notes.join(' ');
 const warnings=$('journeyWarning');
 warnings.hidden=!(missing||uncertain||v.pendingRides);
 warnings.textContent=[missing?'待核价 '+missing+' 项，未计入预算。':'',uncertain?'部分接驳为估时，请核对首末班。':'',v.pendingRides?v.pendingRides+' 段市内班次待核实。':''].join(' ');
 if(pending||r.config.excludedHotels||route?.fallback)$('calculationNotes').open=true;
 const bar=$('shortcuts');bar.replaceChildren();
 for(const [i,items] of labels)for(const item of items){
  const b=document.createElement('button');b.type='button';b.textContent=item;
  b.setAttribute('aria-pressed',String(i===selectedIndex));b.onclick=()=>choose(i);bar.append(b);
 }
}
window.addEventListener('travel-plan-cleared',()=>{
 Picker.showDates();
 $('fixHotelLocation').hidden=true;
 $('resultSource').hidden=true;
 $('calculationNotes').open=false;
 $('timeLedger').hidden=$('pickPrompt').hidden=true;$('shortcuts').replaceChildren();$('qualityNote').textContent='请生成新方案。';routeHint();
});

// 在报价之外保留本次页面的位置补录，避免修改原始报价和价格来源。
$('fixHotelLocation').onclick=()=>{
 $('geoEditor').open=true;
 $('geoEditor').scrollIntoView({block:'center'});
};
const locationInputs=new Map();
function locationKey(h,s){
 return JSON.stringify([h.city,s.cities.find(t=>t.id===h.city)?.name,h.hotel,h.name]);
}
function hotelInCity(h,s){
 const area=TravelWorld.city(s.cities.find(t=>t.id===h.city)?.name);
 return TripRoutes.valid(h)&&(!area||TravelWorld.within(area,h));
}
function listLocations(s){
 const panel=$('geoEditor'),list=$('geoRows');
 const rows=[...(s.hotels||[]),...(s.hotelStays||[]),...(s.hotelCheckoutCandidates||[])];
 const missing=new Map();
 if(s.mode==='imported')for(const h of rows){
  if(!hotelInCity(h,s))missing.set(locationKey(h,s),h);
 }
 const keys=[...missing.keys()];
 if(JSON.stringify(keys)===list.dataset.keys)return;
 list.dataset.keys=JSON.stringify(keys);list.replaceChildren();panel.hidden=!keys.length;
 for(const [key,h] of missing){
  if(!locationInputs.has(key)){
   const row=document.createElement('div');row.className='visit-input';
   row.innerHTML='<b>'+esc(s.cities.find(t=>t.id===h.city)?.name)+' · '+esc(h.name)+'</b><div class="two"><label>纬度<input type="number" data-axis="lat" min="-90" max="90" step="any"></label><label>经度<input type="number" data-axis="lon" min="-180" max="180" step="any"></label></div>';
   Picker.hotelSearch(row,s.cities.find(t=>t.id===h.city)?.name,h.name);
   locationInputs.set(key,row);
  }
  list.append(locationInputs.get(key));
 }
}
function withLocations(s){
 listLocations(s);
 if(s.mode!=='imported'||$('geoEditor').hidden)return s;
 const patch=h=>{
  const row=locationInputs.get(locationKey(h,s));
  if(hotelInCity(h,s)||!row||!row.isConnected)return h;
  const [a,b]=row.querySelectorAll('[data-axis]');
  if(!a.value&&!b.value)return h;
  const lat=a.valueAsNumber,lon=b.valueAsNumber;
  if(!(Math.abs(lat)<=90&&Math.abs(lon)<=180))throw Error(h.name+' 请补齐经纬度或同时留空。');
  if(!hotelInCity({...h,lat,lon},s))throw Error(h.name+' 的坐标超出当前城市范围，请核对 WGS84 位置。');
  return {...h,lat,lon,locationSource:row.dataset.source||'手动补充'};
 };
 return {...s,hotels:s.hotels.map(patch),hotelStays:s.hotelStays?.map(patch)};
}
$('geoRows').addEventListener('input',e=>{
 if(e.target.matches('[data-axis]')){
  const row=e.target.closest('.visit-input');delete row.dataset.source;
  row.querySelector('.hits').replaceChildren();
  invalidate();
 }
});
window.addEventListener('travel-config-change',()=>listLocations(snapshot));

// Use only the current batch's hotel identity. Never infer a real hotel from
// the city centre, a sight, a different branch, or the price of the room.
async function resolveHotelLocations(s,c,progress){
 if(s.mode!=='imported')return s;
 const auto=$('airportMode').value==='auto'&&!['manual','offline'].includes($('routingMode').value);
 const cities=new Set(c.visits.map(p=>p.cityId));
 const targets=new Set(cities);
 if(auto)for(const f of s.flights)for(const side of ['from','to']){
  const city=c.cities[f[side]];
  if(city&&TravelAirports.resolve(f,side,city.name))targets.add(f[side]);
 }
 if(!targets.size)return s;
 const records=[...s.hotels,...(s.hotelStays||[])].filter(h=>targets.has(h.city));
 const known=new Map(),missing=new Map();
 for(const h of records){
  const id=locationKey(h,s);
  if(hotelInCity(h,s))known.set(id,{lat:h.lat,lon:h.lon,locationSource:h.locationSource});
  else missing.set(id,h);
 }
 for(const id of known.keys())missing.delete(id);
 const online=!['offline','manual'].includes($('routingMode').value);
 const entries=[...missing].map(([id,h])=>({id,h,cityName:c.cities[h.city].name}));
 function accept(item,point,source){
  const row=locationInputs.get(item.id);
  if(!row?.isConnected||!point||!hotelInCity({...point,city:item.h.city},s))return;
  const [lat,lon]=row.querySelectorAll('[data-axis]');
  if(lat.value||lon.value)return;
  lat.value=point.lat;lon.value=point.lon;
  row.dataset.source=source;
  row.querySelector('.hits').textContent='已定位 · '+source;
  known.set(item.id,{lat:point.lat,lon:point.lon,locationSource:source});
 }
 // FlyAI supplies a property point without a datum. Only use it as an
 // editable estimate for this exact property, never as a city centroid.
 for(const item of entries){
  const {h,cityName}=item,point=h.flyPoint;
  if(h.provenance?.provider!=='飞猪'||!Number.isFinite(point?.lat)||!Number.isFinite(point?.lon)||!TripRoutes.valid(point))continue;
  const area=TravelWorld.city(cityName);
  if(area){
   if(TravelWorld.within(area,point))accept(item,point,'飞猪酒店参考点（按 WGS84 估算）');
  }else{
   // Check market proximity as a coarse rejection filter, not a location source.
   const city=cityName.replace(/市$/,'');
   if(!city||!h.name.includes(city)||point.lon<73||point.lon>135||point.lat<18||point.lat>54)continue;
   if(!TravelAirports.forCity(cityName).some(a=>Math.hypot((point.lat-a.lat)*111,(point.lon-a.lon)*111*Math.cos(a.lat*Math.PI/180))<85))continue;
   accept(item,Domestic.unproject(point),'飞猪酒店参考点（按 GCJ-02 转换估算）');
  }
 }
 if(online&&entries.length){
  progress('正在按城市和酒店名称核对住宿位置…');
  const old=entries.filter(({h})=>s.automatic&&h.provenance?.provider==='携程'&&/^\d{1,20}$/.test(h.hotel));
  if(old.length&&typeof extCall==='function'){
   const ping=await extCall('PING').catch(()=>null);
   if(ping?.hotelPositions){
    for(let i=0;i<old.length;i+=3){
     const batch=old.slice(i,i+3);
     const reply=await extCall('HOTEL_POSITIONS',batch.map(({cityName,h})=>({cityName,hotel:h.hotel}))).catch(()=>null);
     batch.forEach((item,j)=>{
      const p=reply?.points?.[j];
      const area=TravelWorld.city(item.cityName);
      if(area&&p?.crs==='WGS84'&&TravelWorld.within(area,p))accept(item,Domestic.hotelPoint(p),'携程境外酒店地图（近似位置）');
      else if(!area&&p?.crs==='BD09')accept(item,Domestic.hotelPoint(p),'携程酒店地图（百度坐标转换）');
     });
    }
   }
  }
  const normalize=name=>name.normalize('NFKC').toLowerCase().replace(/\s+/g,'');
  for(const item of entries.filter(x=>!known.has(x.id)).slice(0,12)){
   const {cityName,h}=item;
   if(typeof h.name!=='string'||!h.name.trim())continue;
   try{
    const hits=await TripRoutes.search(cityName,h.name,'hotel');
    const exact=hits.filter(p=>normalize(p.name)===normalize(h.name));
    if(exact.length===1)accept(item,exact[0],exact[0].amap?'高德地图同名酒店':'开放地图同名酒店');
   }catch{break} // A map outage should not block the remaining quotes.
  }
 }
 const patch=h=>hotelInCity(h,s)?h:{...h,...known.get(locationKey(h,s))};
 const hotels=s.hotels.map(patch),hotelStays=(s.hotelStays||[]).map(patch);
 const located=[...hotels,...hotelStays].filter(h=>targets.has(h.city)&&hotelInCity(h,s));
 c.hotelSources=[...new Set(located.map(h=>h.locationSource).filter(Boolean))];
 const available=new Set(located.map(h=>h.city));
 c.pendingVisits=c.visits.filter(p=>!available.has(p.cityId));
 if(c.pendingVisits.length){
  const names=[...new Set(c.pendingVisits.map(p=>p.city))].join('、');
  c.positionNotice=names+'的酒店尚未定位，暂时只比较该站机酒，不核算该站景点、通勤和净游玩时间。请在第 4 步确认酒店位置后重新生成。';
  c.visits=c.visits.filter(p=>available.has(p.cityId));
  $('geoEditor').open=true;
 }
 const usable=h=>!available.has(h.city)||hotelInCity(h,s);
 c.excludedHotels=hotels.some(h=>!usable(h))||hotelStays.some(h=>!usable(h));
 return {...s,hotels:hotels.filter(usable),hotelStays:hotelStays.filter(usable)};
}
