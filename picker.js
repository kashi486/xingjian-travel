'use strict';
const Picker=(()=>{
 const bases=new Map(),rows=() => [...$('visitRows').children];
 const cityName=name=>{
  const raw=String(name||'').trim();
  return Object.hasOwn(TravelWorld.cities,raw)?raw:raw.replace(/市$/,'');
 };
 const current=()=>stations.find(t=>t.id===active);
 const val=(box,key)=>box.querySelector('[data-visit="'+key+'"]');
 let active,searchId=0;
 function pointOf(row){
  return {name:val(row,'name').value.trim(),lat:val(row,'lat').valueAsNumber,lon:val(row,'lon').valueAsNumber,osm:row.dataset.osm,amap:row.amap};
 }
 function duplicate(point,city,except){
  return rows().find(r=>r!==except&&!r.hidden&&r.dataset.city===city&&VisitHours.same(city,pointOf(r),point));
 }
 function unique(points,city){
  const out=[];
  for(const p of points){
   const i=out.findIndex(q=>VisitHours.same(city,q,p));
   if(i<0)out.push(p);
   else if(!out[i].amap?.weekly&&p.amap?.weekly)out[i]=p;
  }
  return out;
 }
 function button(label,action){
  const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=action;return b;
 }
 function explore(term){
  const link=$('amapExplore'),city=current()?.name;
  link.hidden=!city;
  const area=TravelWorld.city(city);
  link.textContent=area?'在开放地图查看 ↗':'在高德查看 ↗';
  if(area){
   link.href='https://www.openstreetmap.org/search?'+new URLSearchParams({query:[area.local||area.english||city,TripRoutes.searchTerm(city,term),area.country].filter(Boolean).join(' ')});
   return;
  }
  link.href='https://uri.amap.com/search?'+new URLSearchParams({city:city||'',keyword:term||'风景名胜',view:'map',src:'xingjian'});
 }
 function clearSearch(){
  explore();searchId++;PickMap.results([]);$('placeQuery').value='';$('placeHits').replaceChildren();
 }
 function changed(){
  invalidate();refresh();$('status').className='';$('status').textContent='地点已更新，请生成新行程。';
 }
 function sync(){
  const choices=stations.filter(t=>t.name);
  if(!current()?.name)active=choices[0]?.id;
  for(const row of rows()){
   const city=choices.find(t=>cityName(t.name)===row.dataset.city);
   row.hidden=!city;
   if(city){row.dataset.id=city.id;VisitHours.update(row)}
   else VisitHours.clear(row);
  }
  clearSearch();refresh();
 }
 function refresh(){
  const city=current(),list=rows().filter(r=>!r.hidden);
  const count=t=>list.filter(r=>r.dataset.id===t.id).length;
  const tabs=$('placeTabs'),bar=$('suggestions'),base=$('demoOrigin');
  tabs.replaceChildren();bar.replaceChildren();base.replaceChildren();
  for(const t of stations.filter(t=>t.name)){
   const b=button(t.name+' · '+count(t),()=>{active=t.id;clearSearch();refresh()});
   b.setAttribute('aria-pressed',String(active===t.id));tabs.append(b);
  }
  if(!city)tabs.textContent='请先在第 1 步选择目的地。';
  const name=cityName(city?.name);
  if(!name)$('amapExplore').hidden=true;
  const area=TravelWorld.city(name),international=TravelWorld.international(stations),demo=!isInternational()&&snapshot.mode==='demo';
  $('domesticSettings').parentElement.hidden=!!area;
  $('placeQuery').placeholder=area?'输入景点、酒店的中文、英文或当地名称':'搜索景点或酒店';
  $('popularPlaces').textContent=area?'附近景点':'热门景点';
  const engine=$('mapEngine'),routing=$('routingMode');
  engine.querySelector('[value=amap]').disabled=!!area;
  if(area&&engine.value==='amap')engine.value='auto';
  routing.querySelector('[value=transit]').disabled=false;
  $('busStrategy').parentElement.hidden=international;
  const spots=area?TripRoutes.landmarks(name):TravelMOEA.PLACES[name]?.spots||[];
  const sameCity=city&&snapshot.cities.some(c=>c.id===city.id&&cityName(c.name)===name);
  const own=(sameCity&&Array.isArray(snapshot.attractions)?snapshot.attractions:[]).filter(p=>p?.city===city.id&&TripRoutes.valid(p)&&(!area||TravelWorld.within(area,p))).map(p=>[p.name,p.lat,p.lon]);
  const suggestions=unique([...own,...spots].filter(([label])=>label).map(([name,lat,lon])=>({name,lat,lon})),name);
  for(const point of suggestions){
   const row=duplicate(point,name);
   const b=button((row?'✓ ':'＋ ')+point.name,()=>{
    if(row&&val(row,'name').value===point.name){row.remove();changed()}
    else add(point);
   });
   b.setAttribute('aria-pressed',String(!!row));bar.append(b);
  }
  if(city&&!suggestions.length)bar.textContent=area?'可查附近景点、在地图上点选或填写 WGS84 坐标。':'可在线搜索景点，或手动添加坐标。';
  if(city&&demo){
   const p=bases.get(name);
   if(p)base.append('示例住宿点 · '+p.name+' ',button('取消',()=>{bases.delete(name);changed()}));
   else base.textContent=spots.length?'示例住宿点 · 模拟位置':'请搜索酒店，指定示例住宿点。';
  }
  const total=list.reduce((sum,r)=>sum+(val(r,'minutes').valueAsNumber||0),0);
  $('visitCount').textContent=list.length?'已选 '+list.length+' 个景点 · 计划 '+total+' 分钟':'尚未选择景点';
  const mode=$('routingMode').value;
  $('serviceHint').textContent=Domestic.enabled()?'已填 Key · 优先高德':$('mapService').value==='open'?'已选开放地图':'未填 Key · 开放地图';
  $('transitSettings').hidden=mode!=='transit';$('manualBox').hidden=mode!=='manual';
  $('routePrivacy').textContent=mode==='offline'?'生成时不查地图。离线直线估算不含绕行。':
   mode==='transit'&&international?'日本按铁路站点和线路估算，非实时班次。柏林与瑞士向 BVG 或 transport.opendata.ch 发送坐标和当地参考时刻。其他境外城市请手填。':
   mode==='transit'?'查询会将城市、地点坐标、参考日期和时刻发送到高德。结果为参考路线，并非实时班次。':
   mode==='manual'?'手填模式不请求公交接口。勾选自动查开放时间的地点仍可能联网。':
   !international&&Domestic.enabled()?'优先向高德查询酒店与景点间的双向路线，每批最多 100 条。超限或失败时整批改用 OSRM，结果会标明来源。':
   '生成时将所选景点和候选酒店坐标发送至 OSRM。各段按分钟向上取整，不含实时路况、停车或入口接驳。';
  if(international)$('routePrivacy').textContent+=' 境外地点使用开放地图，时间按各站当地时间显示。';
  const chosen=list.filter(r=>r.dataset.id===active);
  PickMap.update({city,cityKey:name,points:chosen.map(pointOf),
   demo,base:demo?bases.get(name):null,
   spots:suggestions.filter(p=>!duplicate(p,name)),add,
   remove(p){const row=chosen.find(r=>val(r,'name').value===p.name);row?.remove();changed()},
   basePoint(p){bases.set(name,p);changed()}});

 }
 function add(point){
  const city=current();
  if(!city){$('placeHits').textContent='请先选择目的地。';return}
  const area=TravelWorld.city(city.name);
  if(point&&area&&!TravelWorld.within(area,point)){
   $('placeHits').textContent='该地点超出 '+city.name+' 的选点范围，请检查当前城市。';return;
  }
  const existing=point&&duplicate(point,cityName(city.name));
  if(existing){
   if(!existing.amap?.weekly&&point.amap?.weekly)existing.amap=point.amap;
   if(!existing.dataset.osm&&point.osm)existing.dataset.osm=point.osm;
   VisitHours.update(existing);
   invalidate();
   $('placeHits').textContent=point.name+' 与已选的「'+pointOf(existing).name+'」是同一地点，已保留原来的停留时间。';
   return;
  }
  const row=makeRow(city,point);
  $('visitRows').append(row);changed();
  VisitHours.update(row);
  if(!point)val(row,'name').focus();
 }
 function makeRow(city,point,custom=!point){
  const row=document.createElement('div');row.className='visit-input';row.dataset.id=city.id;row.dataset.city=cityName(city.name);
  row.innerHTML='<div class="stop-head"><b></b><label><input type="checkbox" checked data-visit="required">必去</label><button type="button">移除</button></div>'+
   '<div class="two" '+(custom?'':'hidden')+'><label style="grid-column:1/-1">地点名称<input data-visit="name" maxlength="80"></label>'+
   '<label>纬度<input type="number" step="any" data-visit="lat"></label><label>经度<input type="number" step="any" data-visit="lon"></label></div>'+
   '<div class="stop-fields"><div class="hours-readout"><span>开放时间</span><strong class="hours-value" role="status"></strong></div>'+
   '<label hidden>开门<input type="time" data-visit="open"></label><label hidden>关门<input type="time" data-visit="close"></label><label>停留（分钟）<input type="number" min="1" value="90" data-visit="minutes"></label></div>'+
   '<div class="hours-row"><label><input type="checkbox" class="auto-hours" checked>自动查开放时间</label><button type="button" class="retry-hours" hidden>重新查询</button><span class="hours-note"></span></div>';
  row.querySelector('.retry-hours').onclick=()=>{invalidate();VisitHours.update(row,true)};
  if(point?.osm)row.dataset.osm=point.osm;
  if(point?.amap)row.amap=point.amap;
  for(const key of ['name','lat','lon'])val(row,key).value=point?.[key]??'';
  const title=()=>row.querySelector('b').textContent=row.dataset.city+' · '+(val(row,'name').value||'自定义景点');
  title();row.querySelector('button').onclick=()=>{row.remove();changed()};
  row.addEventListener('input',e=>{
   const k=e.target.dataset.visit||'auto';
   VisitHours.reset(row,k);title();changed();
   if(['name','lat','lon'].includes(k)){
    const prior=duplicate(pointOf(row),row.dataset.city,row);
    $('placeHits').textContent=prior?'与「'+pointOf(prior).name+'」重复，请移除其中一项或修改地点。':'';
   }
  });
  return row;
 }
 // Store user choices only. Automatic opening hours depend on the new travel dates.
 function historyVisits(){
  const visits=rows().filter(row=>!row.hidden).map(row=>{
   const stationIndex=stations.findIndex(t=>t.id===row.dataset.id&&cityName(t.name)===row.dataset.city);
   const {name,lat,lon}=pointOf(row);
   return {stationIndex,name,lat,lon,custom:!val(row,'name').closest('.two').hidden,
    minutes:val(row,'minutes').valueAsNumber,required:val(row,'required').checked,
    autoHours:row.querySelector('.auto-hours').checked,open:val(row,'open').value,close:val(row,'close').value};
  });
  return checkHistoryVisits(visits,stations);
 }
 function checkHistoryVisits(visits,cities=stations){
  if(!Array.isArray(visits)||visits.length>500)throw Error('景点列表无效或过长。');
  const clock=x=>typeof x==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(x);
  const checked=[];
  for(const p of visits){
   const {stationIndex,name,lat,lon,minutes,required,autoHours,custom=false,open,close}=p||{};
   const stop=Number.isInteger(stationIndex)&&cities[stationIndex];
   const city=typeof stop==='string'?stop:stop?.name;
   if(!city||typeof name!=='string'||!name.trim()||name.length>240||!TripRoutes.valid({lat,lon})||
      !Number.isSafeInteger(minutes)||minutes<1||[required,autoHours,custom].some(x=>typeof x!=='boolean'))
    throw Error('请检查景点名称、坐标、所属城市和停留时间。');
   const area=TravelWorld.city(city);
   if(area&&!TravelWorld.within(area,p))throw Error(name+' 的位置超出 '+city+' 的选点范围。');
   if(!autoHours&&(!clock(open)||!clock(close)||open>=close))throw Error(name+' 的手填开放时间无效。');
   const item={stationIndex,name:name.trim(),lat,lon,minutes,required,autoHours,custom};
   if(checked.some(q=>q.stationIndex===stationIndex&&VisitHours.same(city,item,q)))throw Error(city+' 有重复景点，请检查。');
   if(!autoHours)Object.assign(item,{open,close});
   checked.push(item);
  }
  return checked;
 }
 function restoreVisits(visits){
  const checked=checkHistoryVisits(visits);
  const restored=checked.map(p=>{
   const row=makeRow(stations[p.stationIndex],p,p.custom);
   val(row,'minutes').value=p.minutes;
   val(row,'required').checked=p.required;
   row.querySelector('.auto-hours').checked=p.autoHours;
   if(!p.autoHours){val(row,'open').value=p.open;val(row,'close').value=p.close}
   return row;
  });
  for(const row of rows())VisitHours.clear(row);
  $('visitRows').replaceChildren(...restored);
  active=stations[0]?.id;
  invalidate();sync();
  return checked;
 }
 function configure(c){
  c.planVisits=true;
  const seen=[];
  c.visits=rows().filter(row=>!row.hidden).map(row=>{
   const p={autoHours:row.querySelector('.auto-hours').checked,osm:row.dataset.osm,amap:row.amap,cityId:row.dataset.id,city:c.cities[row.dataset.id]?.name};
   for(const el of row.querySelectorAll('[data-visit]'))p[el.dataset.visit]=el.type==='number'?el.valueAsNumber:el.type==='checkbox'?el.checked:el.value.trim();
   if(!p.city||cityName(p.city)!==row.dataset.city)throw Error('目的地已更改，请重新选择景点。');
   if(!p.name||!TripRoutes.valid(p)||!Number.isInteger(p.minutes)||p.minutes<=0)
    throw Error(p.city+' 请检查景点名称、坐标和停留分钟。');
   const area=TravelWorld.city(p.city);
   if(area&&!TravelWorld.within(area,p))throw Error(p.name+' 的位置超出 '+p.city+' 的选点范围，请检查 WGS84 坐标。');
   if(!p.autoHours&&(!p.open||!p.close||p.open>=p.close))
    throw Error(p.name+' 请填写完整的开门和关门时间，或勾选自动查询。');
   const prior=seen.find(q=>p.cityId===q.cityId&&VisitHours.same(p.city,p,q));
   if(prior)throw Error(p.name+' 与 '+prior.name+' 重复，请移除其中一项。');
   seen.push(p);return p;
  });
  return c;
 }
 function showDates(stays=[]){
  for(const row of rows()){
   if(row.hidden||!row.hours)continue;
   const stay=stays.find(s=>s.city===row.dataset.id);
   const day=stay?.schedule?.days.find(d=>d.nodes.some(n=>n.name===val(row,'name').value.trim()));
   VisitHours.show(row,day?.date);
  }
 }
 function applyBases(s,c){
  const data=TravelMOEA.attachGeo(s);
  if(s.mode!=='demo')return data;
  for(const t of Object.values(c.cities)){
   const base=bases.get(cityName(t.name));
   if(base)t.demoBase=base;
  }
  const patch=h=>{
   const base=c.cities[h.city]?.demoBase;
   return base?{...h,lat:base.lat,lon:base.lon}:h;
  };
  return {...data,hotels:data.hotels.map(patch),hotelStays:data.hotelStays?.map(patch)};
 }
 async function lookup(container,city,q,select,origin,kind=''){
  const label=q||(kind==='hotel'?'酒店':'热门景点');
  const area=TravelWorld.city(city);
  if(origin){explore(q||(kind==='hotel'?(area?'hotel':'酒店'):(area?'attraction':'风景名胜')));PickMap.results([])}
  const id=++searchId;
  if(!city||!q&&!kind){container.textContent='请选择城市并输入地点名称。';return}
  container.textContent='正在查找 '+city+' · '+label+'…';
  try{
   const hits=await TripRoutes.search(city,q,kind);
   const points=origin&&kind!=='hotel'?unique(hits,cityName(city)):hits;
   if(id!==searchId)return;
   if(origin)PickMap.results(points);
   const source=points[0]?.amap?'高德地图':hits.notice||'开放地图';
   const hint=area?'未找到匹配地点，请尝试英文或当地名称，也可'+(origin?'在地图上点选或':'')+'填写坐标。':'没有找到，请换关键词或手动选点。';
   container.textContent=source+' · '+(points.length?(kind==='spot'?(area?'按地标及市中心附近的地图结果列出。':'按地图搜索顺序推荐。'):'')+'请核对城市、街道和入口后再添加。':hint);
   for(const p of points){
    const line=document.createElement('div');
    line.innerHTML='<span>'+esc(p.name)+'<small>'+esc([p.address,p.amap?.weekly].filter(Boolean).join(' · '))+' · '+p.lat.toFixed(5)+', '+p.lon.toFixed(5)+'</small></span>';
    const selected=origin&&duplicate(p,cityName(city));
    line.append(button(selected?'已选 · '+pointOf(selected).name:origin?'加为景点':'使用位置',()=>{if(!busy)select(p)}));
    if(origin)line.append(button('地图定位',()=>{if(!busy)PickMap.focus(p)}));
    if(origin&&!isInternational()&&snapshot.mode==='demo')line.append(button('设为住宿点',()=>{if(!busy){bases.set(cityName(city),p);clearSearch();changed()}}));
    container.append(line);
   }
  }catch{if(id===searchId)container.textContent=origin?'在线搜索暂不可用，请在地图上选点或手动填写 WGS84 坐标。':'在线搜索暂不可用，请手动填写酒店 WGS84 坐标。'}
 }
 function hotelSearch(row,city,hotel){
  const box=document.createElement('div');box.className='hits';
  const query=document.createElement('input');query.value=hotel;query.type='search';
  query.setAttribute('aria-label',city+' · 酒店搜索关键词');
  const b=button('在线查找酒店',()=>lookup(box,city,query.value.trim(),p=>{
   row.dataset.source=p.amap?'高德地图手选':'开放地图手选';
   row.querySelector('[data-axis=lat]').value=p.lat;row.querySelector('[data-axis=lon]').value=p.lon;
   box.textContent='已选择 '+p.name+' · '+p.address;invalidate();
  },false,'hotel'));
  row.append(query,b,box);
 }
 function find(kind=''){
  const q=kind==='spot'?'':$('placeQuery').value.trim();
  if(kind==='spot')$('placeQuery').value='';
  return lookup($('placeHits'),current()?.name,q,p=>{clearSearch();add(p)},true,kind);
 }
 $('searchPlace').onclick=()=>find();
 $('popularPlaces').onclick=()=>find('spot');
 $('nearHotels').onclick=()=>find('hotel');
 $('placeQuery').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('searchPlace').click()}};
 $('placeQuery').oninput=()=>{explore($('placeQuery').value.trim());searchId++;PickMap.results([]);$('placeHits').replaceChildren()};
 $('routingMode').onchange=()=>{
  if($('routingMode').value==='transit'&&!TravelWorld.international(stations)&&!Domestic.key())$('domesticSettings').open=true;
  for(const row of rows())if(!row.hidden)VisitHours.update(row);
  changed();
 };
 $('addVisit').onclick=()=>add();
 for(const key of ['busClock','busStrategy'])$(key).oninput=()=>invalidate();
 function updateService(){
  Transit.clearCache();clearSearch();invalidate();refresh();
 }
 $('createAmapKey').addEventListener('click',()=>{$('domesticSettings').open=true});
 $('amapKey').oninput=updateService;
 function reloadMap(){
  PickMap.reload();
  for(const row of rows())if(!row.hidden)VisitHours.update(row,true);
 }
 $('amapKey').onchange=reloadMap;
 $('mapService').onchange=()=>{updateService();reloadMap()};
 for(const id of ['airportMode','homePoint'])$(id).oninput=()=>invalidate();
 window.addEventListener('travel-config-change',sync);
 sync();
 return {configure,applyBases,hotelSearch,showDates,historyVisits,checkHistoryVisits,restoreVisits,async prepare(s,c,progress){
  const mode=$('routingMode').value,controller=new AbortController();
  const cancel=$('stopTransit');
  if(mode==='transit'&&c.visits.length){
   if(c.visits.some(p=>!TravelWorld.city(p.city))&&!$('amapKey').value.trim())throw Error('请在第 2 步填写高德 Web 服务 Key，或选择公交手填模式。');
   if(!$('busClock').value)throw Error('请设置参考出发时刻。');
  }
  try{
   const automatic=$('airportMode').value==='auto'&&!['offline','manual'].includes(mode)&&s.mode!=='demo';
   let home;
   if(automatic&&$('homePoint').value.trim()){
    const xy=$('homePoint').value.trim().split(/[,，]/);
    home={lat:Number(xy[0]),lon:Number(xy[1])};
    if(xy.length!==2||xy.some(x=>!x.trim())||!TripRoutes.valid(home))throw Error('请按纬度,经度填写出发地坐标。');
   }
   if(automatic||mode==='transit'||Domestic.enabled()&&['car','walk'].includes(mode)){cancel.hidden=false;cancel.disabled=false;cancel.onclick=()=>controller.abort()}
   c.routing=await TripRoutes.prepare(s,c,mode,progress,{key:Domestic.key(),preferAmap:!TravelWorld.international(stations)&&Domestic.enabled(),clock:$('busClock').value,strategy:$('busStrategy').value,signal:controller.signal});
   if(automatic)c.airportTransfers=await TravelMobility.transfers(s,c,mode,progress,{home,signal:controller.signal});
  }catch(e){throw Error(controller.signal.aborted?'已取消路线查询。':e.message)}
  finally{cancel.hidden=true;cancel.onclick=null}
  const scheduled=new Set(c.visits.map(p=>p.cityId));
  await VisitHours.load(c.visits,mode==='offline',progress,rows().filter(row=>!row.hidden&&scheduled.has(row.dataset.id)));
 },reset(){$('homePoint').value='';bases.clear();Transit.clear();$('manualEdges').replaceChildren();$('visitRows').replaceChildren();$('routingMode').value='car';sync()}};
})();
