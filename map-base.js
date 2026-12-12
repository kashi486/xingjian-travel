'use strict';
// Keep the Leaflet map, popup and markers alive when a basemap fails or changes.
const MapBase=(()=>{
 const credit='<a href="https://openfreemap.org">OpenFreeMap</a> © <a href="https://openmaptiles.org/">OpenMapTiles</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
 const online=/^https?:$/.test(location.protocol);
 const windows=/^Win/i.test(navigator.userAgentData?.platform||navigator.platform)||/Windows NT/.test(navigator.userAgent);
 const engines={amap:'高德地图',canvas:'兼容地图',raster:'标准地图',gl:'高清地图'};
 const scripts=new Map();
 function load(src){
  if(!scripts.has(src))scripts.set(src,new Promise((resolve,reject)=>{
   const el=document.createElement('script');el.src=src;el.onload=resolve;
   el.onerror=()=>{scripts.delete(src);el.remove();reject(Error(src))};
   document.head.append(el);
  }));
  return scripts.get(src);
 }
 function supportsGL(){
  try{
   const ctx=document.createElement('canvas').getContext('webgl2',{failIfMajorPerformanceCaveat:true});
   ctx?.getExtension('WEBGL_lose_context')?.loseContext();
   return !!ctx;
  }catch{return false}
 }
 function canvasLayer(url,maxDataZoom){
  const P=window.protomapsL;
  const types=(...kinds)=>(z,f)=>kinds.includes(f.props.class);
  const fill=(dataLayer,color,filter,minzoom=0)=>({dataLayer,filter,minzoom,symbolizer:new P.PolygonSymbolizer({fill:color})});
  const line=(dataLayer,color,width,minzoom=0,filter)=>({dataLayer,minzoom,filter,symbolizer:new P.LineSymbolizer({color,width})});
  const label=(dataLayer,minzoom,size,color,filter)=>({dataLayer,minzoom,filter,
   symbolizer:new (dataLayer==='transportation_name'?P.LineLabelSymbolizer:P.CenteredTextSymbolizer)({
    labelProps:['name:zh','name','name:en'],fill:color,stroke:'#ffffff',width:2,font:'500 '+size+'px "Microsoft YaHei", sans-serif'
   })});
  const main=types('motorway','trunk','primary','secondary');
  const base=P.leafletLayer({url,maxDataZoom,attribution:credit,backgroundColor:'#f7f4eb',
   paintRules:[
    fill('landuse','#eeeae2',types('residential','commercial','retail','industrial')),
    fill('landcover','#cae5c6',types('wood','grass','farmland','park','scrub')),
    fill('park','#d5ebcd'),fill('landuse','#c7e3bd',types('park','forest','cemetery','recreation_ground')),
    fill('water','#9dcff1'),line('waterway','#9dcff1',1.5,10),
    fill('building','#ddd7cf',null,15),
    line('boundary','#ceb9c3',0.8,4,types('country','state')),
    line('transportation','#d8d4cc',z=>z>=15?4:2,12),
    line('transportation','#fff',z=>z>=15?3:1.25,12),
    line('transportation','#ecb66b',z=>z>=15?6:3,6,main),
    line('transportation','#fff0c6',z=>z>=15?4:1.7,6,main),
    line('transportation','#95939a',1,11,types('rail','transit'))],
   labelRules:[
    label('place',3,15,'#25423c',types('country','state','city')),
    label('water_name',7,13,'#26658b'),
    label('place',9,13,'#35443e',types('town','suburb','quarter','district')),
    label('poi',12,12,'#176451',types('attraction','museum','park','railway','station','monument','place_of_worship')),
    label('transportation_name',13,11,'#685236',main),
    label('place',13,12,'#47504d'),label('poi',16,11,'#41524d'),label('transportation_name',16,11,'#64605c')]
  });
  // The renderer otherwise paints an empty tile on network failure.
  for(const view of base.views.values()){
   const getTile=view.getDisplayTile.bind(view);
   view.getDisplayTile=async coords=>{
    try{const data=await getTile(coords);base.fire('dataready');return data}
    catch(e){if(e.name!=='AbortError')base.fire('dataerror');throw e}
   };
  }
  return base;
 }
 // One official static image per settled viewport, never a tile grid.
 function amapLayer(map,ok,fail){
  const credit='<a href="https://www.amap.com/" rel="noreferrer">© 高德地图</a>';
  const group=L.layerGroup().addTo(map);
  let timer,request,url;
  async function render(){
   const size=map.getSize();
   if(!$('mapBox').open||!size.x||!size.y)return;
   const center=map.getCenter(),zoom=map.getZoom();
   const mid=map.project(center,zoom),half=size.divideBy(2);
   const bounds=[map.unproject(mid.subtract(half),zoom),map.unproject(mid.add(half),zoom)];
   const controller=request=new AbortController();
   try{
    const blob=await Domestic.request('v3/staticmap',{location:center.lng.toFixed(6)+','+center.lat.toFixed(6),
     size:size.x+'*'+size.y,zoom,scale:1},Domestic.key(),controller.signal,true);
    if(controller.signal.aborted)return;
    const next=URL.createObjectURL(blob);
    if(url)URL.revokeObjectURL(url);
    url=next;group.clearLayers();
    L.imageOverlay(next,bounds,{pane:'tilePane',interactive:false})
     .on('load',()=>{if(!controller.signal.aborted)ok()})
     .on('error',()=>{if(!controller.signal.aborted)fail()}).addTo(group);
   }catch{if(!controller.signal.aborted)fail()}
  }
  function update(){
   request?.abort();clearTimeout(timer);timer=setTimeout(render,350);
  }
  map.attributionControl.addAttribution(credit);
  map.on('moveend resize',update);$('mapBox').addEventListener('toggle',update);update();
  return ()=>{
   map.off('moveend resize',update);$('mapBox').removeEventListener('toggle',update);
   clearTimeout(timer);request?.abort();map.removeLayer(group);
   if(url)URL.revokeObjectURL(url);
   map.attributionControl.removeAttribution(credit);
  };
 }
 function attach(map,switchProjection){
  const menu=$('mapEngine'),status=$('mapStatus'),host=$('pickMap');
  let base=null,revision=0,timer,remove=()=>{};
  if(!online)menu.querySelector('[value=raster]').remove();
  function start(){
   const choice=menu.value;
   const preferCanvas=choice==='canvas'||(choice==='auto'&&windows);
   const gl=!preferCanvas&&choice!=='raster'&&supportsGL();
   const order=choice==='raster'?['raster','canvas']:gl?['gl','raster','canvas']:['canvas','raster'];
   const preferAmap=host.dataset.international!=='true'&&(choice==='amap'||choice==='auto'&&Domestic.enabled());
   if(preferAmap&&Domestic.key())order.unshift('amap');
   const queue=order.filter(k=>online||k!=='raster');
   async function next(){
    const token=++revision;
    clearTimeout(timer);remove();remove=()=>{};
    if(base){map.removeLayer(base);base=null}
    host.dataset.ready='false';
    const kind=queue.shift();
    host.dataset.engine=kind||'none';
    switchProjection(kind==='amap');
    if(!kind){
     status.textContent='底图未能加载。请重试或用上方搜索添加地点。';
     return;
    }
    const name=engines[kind];
    status.textContent='正在加载'+name+'…';
    let failed=false,ready=false,errors=0;
    function fail(){
     if(failed||token!==revision)return;
     failed=true;clearTimeout(timer);
     setTimeout(()=>{if(token===revision)next()},0);
    }
    function ok(){
     if(failed||token!==revision)return;
     clearTimeout(timer);errors=0;ready=true;host.dataset.ready='true';
     status.textContent=preferAmap&&kind!=='amap'?(Domestic.key()?'高德底图不可用':'未填高德 Key')+'，已切换至'+name:
      (choice!=='auto'&&choice!==kind?'已切换至':'当前使用')+name;
    }
    function issue(){if(++errors>=(ready?4:2))fail()}
    if(kind!=='amap')timer=setTimeout(fail,10000);
    try{
     if(kind==='amap'){remove=amapLayer(map,ok,fail)}else if(kind==='gl'){
      await load('maplibre-gl.js');
      await load('leaflet-maplibre-gl.js');
      if(token!==revision||failed)return;
      base=L.maplibreGL({style:'https://tiles.openfreemap.org/styles/liberty',attributionControl:false,interactive:false});
      // If WebGL initialization throws, Leaflet still needs to be able to remove the incomplete layer.
      const destroy=base.onRemove;
      base.onRemove=function(m){if(this.getMaplibreMap())destroy.call(this,m);else this.getContainer()?.remove()};
      base.addTo(map);
      const glMap=base.getMaplibreMap();
      map.attributionControl.addAttribution(credit);
      glMap.on('load',()=>{if(glMap.isStyleLoaded())ok()});
      glMap.on('idle',()=>{if(glMap.isStyleLoaded()&&glMap.getSource('openmaptiles'))ok()});
      glMap.on('error',()=>{if(!glMap.getStyle()?.sources?.openmaptiles)fail();else issue()});
      glMap.on('webglcontextlost',fail);
      remove=()=>map.attributionControl.removeAttribution(credit);
     }else if(kind==='canvas'){
      const [info]=await Promise.all([
       fetch('https://tiles.openfreemap.org/planet',{credentials:'omit'}).then(r=>r.json()),load('protomaps-leaflet.js')]);
      if(token!==revision||failed)return;
      const url=info.tiles?.[0];
      if(!url?.startsWith('https://tiles.openfreemap.org/planet/'))throw Error('Unexpected tile source');
      base=canvasLayer(url,info.maxzoom||14);
      base.on('dataready',ok).on('dataerror',issue).addTo(map);
     }else{
      base=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
       attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',maxZoom:19,updateWhenIdle:true});
      base.on('tileload',ok).on('tileerror',issue).addTo(map);
     }
    }catch{fail()}
   }
   next();
  }
  menu.onchange=start;$('retryMap').onclick=start;
  map.whenReady(start);
  return start;
 }
 return {attach,load};
})();
