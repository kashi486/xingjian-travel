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
 if(!s.schedule)return budget+'，未选景点，通勤与游玩待定';
 const base=result.config.cities[s.city].demoBase;
 return budget+' ｜净游玩 '+spanText(s.visitMinutes)+' ｜通勤 '+spanText(s.commute*60)+' ｜等候 '+spanText(s.waitMinutes)+' ｜空档 '+spanText(s.freeMinutes)+(base?' ｜示例住宿点 '+esc(base.name):'');
}
function scheduleHTML(st){
 if(!st.schedule)return '';
 const mode={walk:'步行',car:'驾车',transit:'公交 / 地铁'}[result.config.routing.mode];
 const table=result.config.routing.tables[st.city];
 const reference=table?.source==='AMap'&&table.clock?'<p class="tip">高德参考出发时间 '+esc(table.date+' '+table.clock)+'，各天沿用。出行前请核对班次。</p>':'';
 const sources=result.config.visits.filter(p=>p.cityId===st.city).map(p=>'<div class="tip">'+esc(p.name+' · '+p.hours.source+(p.hours.raw?' · '+p.hours.raw:''))+'</div>').join('');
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
 const notes=[r.config.mode==='single'?'仅展示本次搜索发现的最低价方案。':'标签仅比较本次候选。综合折中按各项归一化后距理想点最近选取。'];
 const v=r.plans[selectedIndex].v,route=r.config.routing;
 Picker.showDates(v.stays);
 ledger(v);
 $('pickPrompt').hidden=v.commuteKnown;
 const partial=v.commuteKnown&&v.unplannedCities.length;
 $('commuteLabel').textContent=partial?'已选城市通勤':'市内通勤';
 if(partial)$('playLabel').textContent='已选城市净游玩';
 if(v.commuteKnown&&r.pricing.mode==='demo')$('commute').nextElementSibling.textContent+=' · 示例住宿';
 if(!r.config.visits.length)notes.push('尚未选择景点，通勤和净游玩待核实。只比较各站 9 至 20 时之间的可用时段。');
 else{
  if(route.fallback)notes.push(route.fallback);
  notes.push(route.source==='manual'?'按手填公交总耗时排程。':route.mode==='transit'?'高德公交 / 地铁，按各站参考时刻查询，含步行与等车，不随实际出发时刻更新。':route.source!=='offline'?(route.source==='AMap'?'高德 · ':'OSRM · ')+(route.mode==='walk'?'步行':'驾车')+'路网时间，不含实时路况和停车。':'离线估算 · 直线距离按 25 公里/小时换算，未查询路网。');
  const distances=Object.values(route.tables).flatMap(t=>t.snap);
  if(distances.length)notes.push('候选地点至路网最远约 '+Math.max(...distances)+' 米，接驳未计入。');
  const unsure=r.config.visits.filter(p=>p.autoHours&&!p.hours.rules);
  if(unsure.length)notes.push(unsure.map(p=>p.name).join('、')+' 开放时间待核实，仅按行程空档暂排，请出发前确认。');
  notes.push('净游玩只计计划停留，不含等候、空档或排队。');
  if(v.unplannedCities.length)notes.push(v.unplannedCities.join('、')+' 未选景点，时段计入未安排，通勤和净游玩仅汇总其他城市。');
  if(r.pricing.mode==='imported'&&[...r.pricing.hotels,...(r.pricing.hotelStays||[])].some(h=>!TripRoutes.valid(h)&&r.config.visits.some(p=>p.cityId===h.city)))notes.push('有景点的城市已排除缺少位置的酒店。');
 }
 if(r.pricing.mode==='demo')notes.push('机酒报价为演示数据，未指定住宿点时使用模拟酒店坐标。');
 $('qualityNote').textContent=notes.join(' ');
 const bar=$('shortcuts');bar.replaceChildren();
 for(const [i,items] of labels)for(const item of items){
  const b=document.createElement('button');b.type='button';b.textContent=item;
  b.setAttribute('aria-pressed',String(i===selectedIndex));b.onclick=()=>choose(i);bar.append(b);
 }
}
window.addEventListener('travel-plan-cleared',()=>{
 Picker.showDates();
 $('timeLedger').hidden=$('pickPrompt').hidden=true;$('shortcuts').replaceChildren();$('qualityNote').textContent='请生成新方案。';routeHint();
});

// 在报价之外保留本次页面的位置补录，避免修改原始报价和价格来源。
const locationInputs=new Map();
function locationKey(h,s){
 return JSON.stringify([h.city,s.cities.find(t=>t.id===h.city)?.name,h.hotel,h.name]);
}
function listLocations(s){
 const panel=$('geoEditor'),list=$('geoRows');
 const rows=[...(s.hotels||[]),...(s.hotelStays||[])];
 const missing=new Map();
 if(s.mode==='imported')for(const h of rows){
  if(!TripRoutes.valid(h))missing.set(locationKey(h,s),h);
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
  if(!row||!row.isConnected)return h;
  const [a,b]=row.querySelectorAll('input');
  if(!a.value&&!b.value)return h;
  const lat=a.valueAsNumber,lon=b.valueAsNumber;
  if(!(Math.abs(lat)<=90&&Math.abs(lon)<=180))throw Error(h.name+' 请补齐经纬度或同时留空。');
  return {...h,lat,lon};
 };
 return {...s,hotels:s.hotels.map(patch),hotelStays:s.hotelStays?.map(patch)};
}
$('geoRows').addEventListener('input',invalidate);
window.addEventListener('travel-config-change',()=>listLocations(snapshot));
