'use strict';
// Trip records use WGS84. The domestic map and AMap POIs use GCJ-02.
// Local projection is approximate and used only for display and POI import.
// Routing uses the provider's coordinate conversion service.
const Domestic=(()=>{
 const key=()=>$('amapKey').value.trim();
 const enabled=()=>!!key()&&$('mapService').value==='auto';
 const text=x=>typeof x==='string'?x.trim():'';
 const plain=s=>s.replace(/市$/,'');
 const round=x=>+x.toFixed(6);
 function project({lon,lat}){
  if(lon<72||lon>138||lat<0.8||lat>56)return {lon,lat};
  const {sin,cos,sqrt,PI}=Math,x=lon-105,y=lat-35,r=lat*PI/180;
  const waves=(n,a,b,c,d)=>(a*sin(n*PI/b)+c*sin(n*PI/d))*2/3;
  const ripple=waves(x,20,1/6,20,1/2);
  const dy=-100+2*x+3*y+0.2*y*y+0.1*x*y+0.2*sqrt(Math.abs(x))+ripple+waves(y,20,1,40,3)+waves(y,160,12,320,30);
  const dx=300+x+2*y+0.1*x*x+0.1*x*y+0.1*sqrt(Math.abs(x))+ripple+waves(x,20,1,40,3)+waves(x,150,12,300,30);
  const e=0.006693421622965943,a=6378245,m=1-e*sin(r)**2;
  return {lon:round(lon+dx*180*sqrt(m)/(a*cos(r)*PI)),lat:round(lat+dy*180*m*sqrt(m)/(a*(1-e)*PI))};
 }
 function unproject({lon,lat}){
  const p={lon,lat};
  for(let i=0;i<4;i++){
   const q=project(p);p.lon+=lon-q.lon;p.lat+=lat-q.lat;
  }
  return {lon:round(p.lon),lat:round(p.lat)};
 }
 // Ctrip labels its mainland hotel points "bd". Convert BD-09 to GCJ-02
 // before the existing inverse projection. Unknown coordinate systems are rejected.
 function hotelPoint(p){
  if(!Number.isFinite(p?.lon)||!Number.isFinite(p.lat))return null;
  if(!p.crs||p.crs==='WGS84')return Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180?{lat:p.lat,lon:p.lon}:null;
  if(p.crs!=='BD09'||p.lon<72||p.lon>138||p.lat<0.8||p.lat>56)return null;
  const x=p.lon-0.0065,y=p.lat-0.006,k=Math.PI*3000/180;
  const r=Math.hypot(x,y)-0.00002*Math.sin(y*k),a=Math.atan2(y,x)-0.000003*Math.cos(x*k);
  return unproject({lon:r*Math.cos(a),lat:r*Math.sin(a)});
 }
 function locationOf(value){
  if(typeof value!=='string'||!/^\d+(\.\d+)?,\d+(\.\d+)?$/.test(value))return null;
  const [lon,lat]=value.split(',').map(Number);
  return lon>=72&&lon<=138&&lat>=0.8&&lat<=56?unproject({lon,lat}):null;
 }
 async function request(path,args,token,signal,image=false){
  const url=new URL('https://restapi.amap.com/'+path);
  url.search=new URLSearchParams({...args,key:token});
  const controller=new AbortController(),abort=()=>controller.abort();
  const timer=setTimeout(abort,15000);
  try{
   signal?.throwIfAborted();signal?.addEventListener('abort',abort);
   const res=await fetch(url,{credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',redirect:'error',signal:controller.signal});
   if(!res.ok)throw Error();
   if(image&&res.headers.get('content-type')?.startsWith('image/'))return await res.blob();
   const data=await res.json();
   if(!image&&String(data.status)==='1')return data;
   const code=String(data.infocode||'').replace(/\D/g,'').slice(0,6);
   throw Object.assign(Error('高德查询失败'+(code?'（'+code+'）':'')+'，请核对 Key、权限和配额。'),{amap:true,code});
  }catch(e){
   if(e.amap)throw e;
   throw Error(signal?.aborted?'已取消地图查询。':'暂时无法连接高德。');
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort)}
 }
 async function center(city){
  const data=await request('v3/config/district',{keywords:city,subdistrict:0,extensions:'base'},key());
  const district=data.districts?.find(d=>plain(text(d.name))===plain(city));
  const point=locationOf(district?.center);
  return point?[{...point,name:city}]:[];
 }
 function business(poi){
  return {id:text(poi.id),date:new Date(Date.now()+8*3600000).toISOString().slice(0,10),weekly:text(poi.business?.opentime_week),today:text(poi.business?.opentime_today)};
 }
 async function detail(id){
  if(!/^[a-z0-9_-]{3,64}$/i.test(id))return null;
  const data=await request('v5/place/detail',{id,show_fields:'business'},key());
  const hit=data.pois?.find(poi=>poi.id===id);
  return hit?business(hit):null;
 }
 async function places(city,term,kind=''){
  const args=term?{keywords:term}:{};
  if(kind)args.types=kind==='hotel'?'100000':'110000';
  const token=key();
  let data;
  try{
   data=await request('v5/place/text',{...args,region:city,city_limit:true,page_size:12,show_fields:'business'},token);
  }catch(e){
   if(!['10012','10041','10044'].includes(e.code))throw e;
   data=await request('v3/place/text',{...args,city,citylimit:true,offset:12,extensions:'all'},token);
  }
  const hits=[],seen=new Set();
  for(const poi of data.pois||[]){
   const point=locationOf(poi.location),name=text(poi.name);
   const id=JSON.stringify([name,poi.location]);
   if(!point||!name||seen.has(id))continue;
   if(text(poi.cityname)&&![poi.cityname,poi.adname].some(n=>plain(text(n))===plain(city)))continue;
   seen.add(id);
   const address=[poi.cityname,poi.adname,poi.address].map(text).filter(Boolean).join(' ');
   hits.push({...point,name,address,amap:business(poi)});
  }
  return hits;
 }
 return {hotelPoint,enabled,key,request,places,detail,center,project,unproject};
})();
if(typeof module==='object'&&module.exports)module.exports=Domestic;
