'use strict';
const Picker=(()=>{
 const bases=new Map(),rows=() => [...$('visitRows').children];
 const cityName=name=>String(name||'').trim().replace(/市$/,'');
 const current=()=>stations.find(t=>t.id===active);
 const val=(box,key)=>box.querySelector('[data-visit="'+key+'"]');
 let active,searchId=0;
 function button(label,action){
  const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=action;return b;
 }
 function explore(term){
  const link=$('amapExplore'),city=current()?.name;
  link.hidden=!city;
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
   if(city)row.dataset.id=city.id;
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
  const spots=TravelMOEA.PLACES[name]?.spots||[];
  const own=(Array.isArray(snapshot.attractions)?snapshot.attractions:[]).filter(p=>p?.city===city?.id&&TripRoutes.valid(p)).map(p=>[p.name,p.lat,p.lon]);
  const seen=new Set();
  for(const [label,lat,lon] of [...own,...spots]){
   if(!label||seen.has(label))continue;
   seen.add(label);
   const row=list.find(r=>r.dataset.id===active&&val(r,'name').value===label);
   const b=button((row?'✓ ':'＋ ')+label,()=>{if(row){row.remove();changed()}else add({name:label,lat,lon})});
   b.setAttribute('aria-pressed',String(!!row));bar.append(b);
  }
  if(city&&!seen.size)bar.textContent='可在线搜索景点，或手动添加坐标。';
  if(city&&snapshot.mode==='demo'){
   const p=bases.get(name);
   if(p)base.append('示例住宿点 · '+p.name+' ',button('取消',()=>{bases.delete(name);changed()}));
   else base.textContent=spots.length?'示例酒店位置为模拟值。搜索酒店可指定实际出发点。':'请搜索酒店，指定示例住宿点。';
  }
  const total=list.reduce((sum,r)=>sum+(val(r,'minutes').valueAsNumber||0),0);
  $('visitCount').textContent=list.length?'已选 '+list.length+' 个景点 · 计划 '+total+' 分钟':'尚未选择景点';
  const mode=$('routingMode').value;
  $('serviceHint').textContent=Domestic.enabled()?'已填 Key · 优先高德':$('mapService').value==='open'?'已选开放地图':'未填 Key · 开放地图';
  $('transitSettings').hidden=mode!=='transit';$('manualBox').hidden=mode!=='manual';
  $('routePrivacy').textContent=mode==='offline'?'生成时不查地图。离线直线估算不含绕行。':
   mode==='transit'?'查询会将城市、地点坐标、参考日期和时刻发送到高德。结果为参考路线，并非实时班次。':
   mode==='manual'?'手填模式不请求公交接口。勾选自动查开放时间的地点仍可能联网。':
   Domestic.enabled()?'优先向高德查询酒店与景点间的双向路线，每批最多 100 条。超限或失败时整批改用 OSRM，结果会标明来源。':
   '生成时将所选景点和候选酒店坐标发送至 OSRM。各段按分钟向上取整，不含实时路况、停车或入口接驳。';
  const chosen=list.filter(r=>r.dataset.id===active);
  PickMap.update({city,cityKey:name,points:chosen.map(r=>({name:val(r,'name').value,lat:val(r,'lat').valueAsNumber,lon:val(r,'lon').valueAsNumber})),
   demo:snapshot.mode==='demo',base:snapshot.mode==='demo'?bases.get(name):null,
   spots:[...own,...spots].map(([name,lat,lon])=>({name,lat,lon})),add,
   remove(p){const row=chosen.find(r=>val(r,'name').value===p.name);row?.remove();changed()},
   basePoint(p){bases.set(name,p);changed()}});

 }
 function add(point){
  const city=current();
  if(!city){$('placeHits').textContent='请先选择目的地。';return}
  if(point&&rows().some(r=>!r.hidden&&r.dataset.id===active&&val(r,'name').value===point.name)){
   $('placeHits').textContent='该景点已经在行程中。';return;
  }
  const row=document.createElement('div');row.className='visit-input';row.dataset.id=active;row.dataset.city=cityName(city.name);
  row.innerHTML='<div class="stop-head"><b></b><label><input type="checkbox" checked data-visit="required">必去</label><button type="button">移除</button></div>'+
   '<details><summary>名称与位置 · WGS84</summary><div class="two"><label style="grid-column:1/-1">地点名称<input data-visit="name" maxlength="80"></label>'+
   '<label>纬度<input type="number" step="any" data-visit="lat"></label><label>经度<input type="number" step="any" data-visit="lon"></label></div></details>'+
   '<div class="stop-fields"><label>开门<input type="time" value="09:00" data-visit="open"></label><label>关门<input type="time" value="18:00" data-visit="close"></label><label>停留 (分钟)<input type="number" min="1" value="90" data-visit="minutes"></label></div>';
  row.insertAdjacentHTML('beforeend','<div class="hours-row"><label><input type="checkbox" class="auto-hours" checked>自动查开放时间</label><span class="hours-note">生成时自动核对</span></div>');
  if(point?.osm)row.dataset.osm=point.osm;
  if(point?.amap)row.amap=point.amap;
  for(const key of ['name','lat','lon'])val(row,key).value=point?.[key]??'';
  const fixed=point&&(VisitHours.published({...point,city:city.name})||VisitHours.fromAmap(point.amap));
  if(fixed){VisitHours.display(row,fixed);row.autoRule=!!fixed.rules}
  const title=()=>row.querySelector('b').textContent=row.dataset.city+' · '+(val(row,'name').value||'自定义景点');
  title();row.querySelector('button').onclick=()=>{row.remove();changed()};
  row.addEventListener('input',e=>{
   VisitHours.reset(row,e.target.dataset.visit||'auto');title();changed();
  });
  $('visitRows').append(row);changed();
  if(!point){row.querySelector('details').open=true;val(row,'name').focus()}
 }
 function configure(c){
  c.planVisits=true;
  const seen=new Set();
  c.visits=rows().filter(row=>!row.hidden).map(row=>{
   const p={autoHours:row.querySelector('.auto-hours').checked,osm:row.dataset.osm,amap:row.amap,cityId:row.dataset.id,city:c.cities[row.dataset.id]?.name};
   for(const el of row.querySelectorAll('[data-visit]'))p[el.dataset.visit]=el.type==='number'?el.valueAsNumber:el.type==='checkbox'?el.checked:el.value.trim();
   if(!p.city||cityName(p.city)!==row.dataset.city)throw Error('目的地已更改，请重新选择景点。');
   if(!p.name||!TripRoutes.valid(p)||!Number.isInteger(p.minutes)||p.minutes<=0||!p.open||!p.close||p.open>=p.close){
    row.querySelector('details').open=true;throw Error(p.city+' 请检查景点名称、坐标、开放时间和停留分钟。');
   }
   const k=p.cityId+'|'+p.name;
   if(seen.has(k)||seen.has(p.cityId+'@'+TripRoutes.key(p)))throw Error(p.name+' 已重复选择，请移除重复的景点。');
   seen.add(k);seen.add(p.cityId+'@'+TripRoutes.key(p));return p;
  });
  return c;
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
  if(origin){explore(q||(kind==='hotel'?'酒店':'风景名胜'));PickMap.results([])}
  const id=++searchId;
  if(!city||!q&&!kind){container.textContent='请选择城市并输入地点名称。';return}
  container.textContent='正在查找 '+city+' · '+label+'…';
  try{
   const points=await TripRoutes.search(city,q,kind);
   if(id!==searchId)return;
   if(origin)PickMap.results(points);
   const source=points[0]?.amap?'高德地图':points.notice||'开放地图';
   container.textContent=source+' · '+(points.length?(kind==='spot'?'按地图搜索顺序推荐。':'')+'请核对城市、街道和入口后再添加。':'没有找到，请换关键词或手动选点。');
   for(const p of points){
    const line=document.createElement('div');
    line.innerHTML='<span>'+esc(p.name)+'<small>'+esc([p.address,p.amap?.weekly].filter(Boolean).join(' · '))+' · '+p.lat.toFixed(5)+', '+p.lon.toFixed(5)+'</small></span>';
    line.append(button(origin?'加为景点':'使用位置',()=>{if(!busy)select(p)}));
    if(origin)line.append(button('地图定位',()=>{if(!busy)PickMap.focus(p)}));
    if(origin&&snapshot.mode==='demo')line.append(button('设为住宿点',()=>{if(!busy){bases.set(cityName(city),p);clearSearch();changed()}}));
    container.append(line);
   }
  }catch{if(id===searchId)container.textContent='在线搜索暂不可用，请使用常去景点或手动填写 WGS84 坐标。'}
 }
 function hotelSearch(row,city,hotel){
  const box=document.createElement('div');box.className='hits';
  const b=button('在线查找酒店',()=>lookup(box,city,hotel,p=>{
   row.querySelector('[data-axis=lat]').value=p.lat;row.querySelector('[data-axis=lon]').value=p.lon;
   box.textContent='已选择 '+p.name+' · '+p.address;invalidate();
  },false,'hotel'));
  row.append(b,box);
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
  if($('routingMode').value==='transit'&&!Domestic.key())$('domesticSettings').open=true;
  changed();
 };
 $('addVisit').onclick=()=>add();
 for(const key of ['busClock','busStrategy'])$(key).oninput=()=>invalidate();
 function updateService(){
  Transit.clearCache();clearSearch();invalidate();refresh();
 }
 $('createAmapKey').addEventListener('click',()=>{$('domesticSettings').open=true});
 $('amapKey').oninput=updateService;
 $('amapKey').onchange=()=>PickMap.reload();
 $('mapService').onchange=()=>{updateService();PickMap.reload()};
 window.addEventListener('travel-config-change',sync);
 sync();
 return {configure,applyBases,hotelSearch,async prepare(s,c,progress){
  const mode=$('routingMode').value,controller=new AbortController();
  const cancel=$('stopTransit');
  if(mode==='transit'&&c.visits.length){
   if(!$('amapKey').value.trim())throw Error('请在第 2 步填写高德 Web 服务 Key，或选择公交手填模式。');
   if(!$('busClock').value)throw Error('请设置参考出发时刻。');
  }
  try{
   if(mode==='transit'||Domestic.enabled()&&['car','walk'].includes(mode)){cancel.hidden=false;cancel.disabled=false;cancel.onclick=()=>controller.abort()}
   c.routing=await TripRoutes.prepare(s,c,mode,progress,{key:Domestic.key(),preferAmap:Domestic.enabled(),clock:$('busClock').value,strategy:$('busStrategy').value,signal:controller.signal});
  }catch(e){throw Error(controller.signal.aborted?'已取消路线查询。':e.message)}
  finally{cancel.hidden=true;cancel.onclick=null}
  await VisitHours.load(c.visits,mode==='offline',progress,rows().filter(row=>!row.hidden));
 },reset(){bases.clear();Transit.clear();$('manualEdges').replaceChildren();$('visitRows').replaceChildren();$('routingMode').value='car';sync()}};
})();
