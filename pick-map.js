'use strict';
const PickMap=(()=>{
 let map,layer,state,shownCity,found=[],revision=0,pending;
 const box=$('mapBox'),note=$('mapNote');
 const xy=p=>[p.lat,p.lon];
 let loading;
 function loadScript(src){
  return new Promise((ok,fail)=>{
   const script=document.createElement('script');
   script.src=src;script.onload=ok;script.onerror=fail;document.head.append(script);
  });
 }
 async function loadMap(){
  if(!window.L)await loadScript('leaflet.js');
  if(!window.maplibregl)await loadScript('maplibre-gl.js');
  if(!L.maplibreGL)await loadScript('leaflet-maplibre-gl.js');
 }
 function init(){
  map=L.map('pickMap',{scrollWheelZoom:false,zoomControl:true,worldCopyJump:true,minZoom:3,maxZoom:19});
  map.attributionControl.setPrefix(false);
  map.attributionControl.addAttribution('<a href="https://openfreemap.org">OpenFreeMap</a> © <a href="https://openmaptiles.org/">OpenMapTiles</a> © <a href="https://www.openstreetmap.org/copyright">OSM</a>');
  map.whenReady(()=>{
   try{
    const base=L.maplibreGL({style:'https://tiles.openfreemap.org/styles/liberty',attributionControl:false,interactive:false}).addTo(map);
    const gl=base.getMaplibreMap();
    gl.on('error',()=>{note.textContent='部分底图加载失败，请检查网络或改用搜索。'});
    gl.on('idle',()=>{$('pickMap').dataset.ready='true'});
   }catch{note.textContent='请启用浏览器硬件加速，或改用搜索选点。'}
  });
  layer=L.layerGroup().addTo(map);
  map.on('click',e=>{if(!busy&&state?.city)popup({lat:+e.latlng.lat.toFixed(6),lon:+e.latlng.wrap().lng.toFixed(6),name:''})});
 }
 function popup(p,selected=false){
  if(busy)return;
  const div=document.createElement('div');div.className='point-menu';
  const label=document.createElement('input');label.maxLength=80;label.placeholder='填写地点名';label.value=p.name;label.setAttribute('aria-label','地图地点名称');
  const info=document.createElement('small');info.textContent=state.city.name+' · '+p.lat.toFixed(5)+', '+p.lon.toFixed(5);
  div.append(label,info);
  function action(text,fn){
   const btn=document.createElement('button');btn.type='button';btn.textContent=text;
   btn.onclick=()=>{
    if(busy)return;
    const name=label.value.trim();
    if(!name){label.focus();return}
    map.closePopup();fn({...p,name,osm:name===p.name?p.osm:null});
   };div.append(btn);
  }
  if(selected){label.readOnly=true;action('移除景点',()=>state.remove(p))}
  else action('加为景点',state.add);
  if(state.demo)action('设为住宿点',state.basePoint);
  L.popup({minWidth:205,maxWidth:225}).setLatLng(xy(p)).setContent(div).openOn(map);
  if(!p.name)label.focus({preventScroll:true});
 }
 function draw(refit=false){
  if(!box.open||!state)return;
  if(!map)return;
  map.invalidateSize();layer.clearLayers();
  const {city,points,spots,base}=state;
  if(!city){map.setView([34,108],4);note.textContent='请先选择目的地。';return}
  const keys=new Set(),bounds=[];
  function pin(p,kind,icon){
   if(!TripRoutes.valid(p)||keys.has(TripRoutes.key(p)))return;
   keys.add(TripRoutes.key(p));bounds.push(xy(p));
   const el=document.createElement('span');el.textContent=p.name;
   const marker=L.marker(xy(p),{icon:L.divIcon({className:'point-pin '+kind,html:icon,iconSize:[26,26]}),title:p.name,alt:p.name});
   marker.bindTooltip(el,{direction:'top',offset:[0,-11],permanent:kind==='picked'||kind==='base'});
   marker.on('click',()=>popup(p,kind==='picked')).addTo(layer);
  }
  points.forEach((p,i)=>pin(p,'picked',String(i+1)));
  if(base)pin(base,'base','住');
  found.forEach(p=>pin(p,'found','?'));
  spots.forEach(p=>pin(p,'spot','+'));
  const signature=city.id+':'+city.name;
  if(shownCity!==signature||refit){
   shownCity=signature;map.closePopup();const id=++revision;
   note.textContent='点击标记或地图空白处添加地点。数字表示选点顺序，最终顺序见行程。';
   if(bounds.length)map.fitBounds(bounds,{padding:[36,38],maxZoom:15,animate:false});
   else{
    map.setView([34,108],4);
    TripRoutes.search('',city.name).then(matches=>{
     if(revision!==id)return;
     const hit=matches.find(p=>p.name.replace(/市$/,'')===city.name.replace(/市$/,''));
     if(hit)map.setView(xy(hit),12);else note.textContent='请搜索具体地点定位城市。';
    }).catch(()=>{if(revision===id)note.textContent='城市定位失败，请手动移动地图。'});
   }
  }
 }
 function update(data){
  if(state?.cityKey!==data.cityKey){pending=null;found=[];shownCity='';revision++;map?.closePopup()}
  state=data;draw();
 }
 function results(points){
  found=points;revision++;draw();
  if(map&&box.open&&points.length)map.setView(xy(points[0]),15);
 }
 box.ontoggle=async()=>{
  if(!box.open)return;
  if(!map){
   note.textContent='正在加载地图…';
   try{await (loading??=loadMap())}
   catch{loading=null;note.textContent='地图库加载失败，收起再展开可重试。';return}
   if(!box.open)return;
   if(!map)init();
  }
  draw(true);
  if(pending){const p=pending;pending=null;focusPoint(p)}
 };
 function focusPoint(p){
  if(!box.open||!map){pending=p;box.open=true;return}
  revision++;map.setView(xy(p),16,{animate:false});popup(p);
 }
 $('fitPlaces').onclick=()=>draw(true);
 return {update,results,focus:focusPoint};
})();
