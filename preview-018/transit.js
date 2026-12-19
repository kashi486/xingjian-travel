'use strict';
// Directed AMap route matrices. Never add the Web Service key to a trip or cache key.
const Transit=(()=>{
 const coord=p=>p.lon.toFixed(6)+','+p.lat.toFixed(6);
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 const manual=new Map();
 const cache=new Map();
 function pairs(g){
  const stops=new Set(g.visits.map(coord)),out=[];
  g.points.forEach((a,i)=>g.points.forEach((b,j)=>{
   if(i!==j&&(stops.has(coord(a))||stops.has(coord(b))))out.push({a,b,i,j});
  }));
  return out;
 }
 function skeleton(g,source){
  return {index:Object.fromEntries(g.points.map((p,i)=>[coord(p),i])),source,snap:[],
   edges:g.points.map((a,i)=>g.points.map((b,j)=>i===j?{time:0,km:0}:null)),at:new Date().toISOString()};
 }
 function entered(groups){
  const list=$('manualEdges');list.replaceChildren();
  const tables={};let missing=false;
  for(const g of groups){
   const t=tables[g.id]=skeleton(g,'manual');
   for(const {a,b,i,j} of pairs(g)){
    const id=JSON.stringify([g.city.name,coord(a),coord(b)]);
    let row=manual.get(id);
    if(!row){
     row=document.createElement('div');row.className='manual-leg';
     row.innerHTML='<b></b><label>全程分钟<input type="number" min="1" max="1440" step="1"></label><label>线路或换乘（选填）<input type="text" maxlength="180" placeholder="含两端步行与等车"></label>';
     row.oninput=()=>invalidate();
     manual.set(id,row);
    }
    row.firstChild.textContent=g.city.name+' · '+a.name+' → '+b.name;
    list.append(row);
    const [time,lines]=row.querySelectorAll('input');
    if(!Number.isInteger(time.valueAsNumber)||time.valueAsNumber<1||time.valueAsNumber>1440)missing=true;
    else t.edges[i][j]={time:time.valueAsNumber,km:0,details:lines.value.trim(),distanceUnknown:true};
   }
  }
  if(missing){
   $('manualBox').open=true;list.scrollIntoView({block:'center'});
   throw Error('请在第 2 步补齐双向公交时间，再生成行程。');
  }
  return tables;
 }
 function parse(data){
  for(const t of data.route?.transits||[]){
   const seconds=Number(t.cost?.duration??t.duration),metres=Number(t.distance);
   if(!Number.isFinite(seconds)||seconds<=0||!Number.isFinite(metres)||metres<=0)continue;
   const parts=[];let rides=0,unsupported=false,fares=[];
   for(const s of t.segments||[]){
    if(s.taxi?.distance||s.railway?.name)unsupported=true;
    if(Number(s.walking?.distance)>0)parts.push('步行 '+Math.round(s.walking.distance)+' 米');
    const line=s.bus?.buslines?.[0]??s.bus?.busline?.[0];
    if(line?.name){
     rides++;
     // AMap v5 reports transit_fee per segment. A missing segment is
     // unknown, not a free ride. Do not sum alternative lines in a segment.
     const raw=s.cost?.transit_fee;
     if((typeof raw==='string'&&/^\d+(\.\d{1,2})?$/.test(raw))||(Number.isFinite(raw)&&raw>=0))
      fares.push(Math.round(Number(raw)*100));
     parts.push([line.departure_stop?.name,line.name,line.arrival_stop?.name].filter(Boolean).join(' → '));
    }
   }
   const fee=fares.length===rides?fares.reduce((a,b)=>a+b,0)/100:null;
   if(!unsupported&&parts.length)return {...(rides&&Number.isFinite(fee)&&fee>=0?{fare:fee}:{}),...(!rides?{walkOnly:true}:{}),km:metres/1000,time:Math.ceil(seconds/60),details:parts.join(' · '),rides};
  }
  return null;
 }
 function road(data){
  for(const p of data.route?.paths||[]){
   const sec=Number(p.cost?.duration??p.duration),m=Number(p.distance);
   if(Number.isFinite(sec)&&sec>0&&Number.isFinite(m)&&m>0)return {time:Math.ceil(sec/60),km:m/1000};
  }
  return null;
 }
 async function prepare(groups,c,progress,options){
  const {key,clock,strategy,signal,mode='transit'}=options;
  const api=typeof module==='object'&&module.exports?require('./domestic.js'):Domestic;
  const bus=mode==='transit',label=bus?'公交':mode==='walk'?'步行':'驾车';
  if(!key)throw Error('请在第 2 步填写高德 Web 服务 Key，或切换至公交手填模式。');
  const count=groups.reduce((n,g)=>n+pairs(g).length,0);
  if(count>100)throw Error('本次需查 '+count+' 条'+label+'路线，超过高德单批 100 条上限。');
  let last=0,done=0;
  async function request(path,args){
   await sleep(Math.max(0,400+last-Date.now()));
   signal?.throwIfAborted();last=Date.now();
   return api.request(path,args,key,signal);
  }
  const tables={};
  for(const g of groups){
   const date=g.city.arrivalDate||stationsDate(g.id)||c.start;
   const cacheId=JSON.stringify([mode,g.city.name,bus?[date,clock,strategy]:null,g.points.map(coord),g.visits.map(coord)]);
   const saved=cache.get(cacheId);
   if(saved&&Date.now()-Date.parse(saved.at)<900000){tables[g.id]=saved;done+=pairs(g).length;continue}
   progress('正在确认 '+g.city.name+' 的高德'+label+'坐标…');
   let city;
   if(bus){
    const district=await request('v3/config/district',{keywords:g.city.name,subdistrict:'0',extensions:'base'});
    city=district.districts?.find(d=>d.name.replace(/市$/,'')===g.city.name.replace(/市$/,'')&&/^0?\d{2,4}$/.test(d.citycode));
    if(!city)throw Error('高德未能确认 '+g.city.name+' 的公交城市编码。');
   }
   const locations=[];
   for(let i=0;i<g.points.length;i+=40){
    const chunk=g.points.slice(i,i+40);
    const result=await request('v3/assistant/coordinate/convert',{coordsys:'gps',locations:chunk.map(coord).join('|')});
    const coords=String(result.locations).split(';');
    if(coords.length!==chunk.length||coords.some(p=>!/^\d+(\.\d+)?,\d+(\.\d+)?$/.test(p)))throw Error('高德坐标转换失败，请检查地点。');
    locations.push(...coords.map(p=>p.split(',').map(v=>Number(v).toFixed(6)).join(',')));
   }
   const t=tables[g.id]=skeleton(g,'AMap');
   if(bus)Object.assign(t,{date,clock,strategy});
   for(const {a,b,i,j} of pairs(g)){
    progress('查询高德'+label+' '+(++done)+' / '+count+' · '+a.name+' → '+b.name);
    const args={origin:locations[i],destination:locations[j],show_fields:'cost'};
    if(bus)Object.assign(args,{city1:city.citycode,city2:city.citycode,strategy,date,time:clock.replace(':','-'),AlternativeRoute:3});
    const path=bus?'transit/integrated':mode==='walk'?'walking':'driving';
    const response=await request('v5/direction/'+path,args);
    const plan=bus?parse(response):road(response);
    if(!plan)throw Error(a.name+' → '+b.name+' 未取得可用'+label+'方案，请调整地点或出行方式。');
    t.edges[i][j]=plan;
   }
   if(cache.size>=12)cache.delete(cache.keys().next().value);
   cache.set(cacheId,t);
  }
  return tables;
 }
 function stationsDate(id){return typeof stations==='undefined'?null:stations.find(t=>t.id===id)?.arrivalDate}
 return {skeleton,prepare,entered,parse,pairs,road,clearCache(){cache.clear()},clear(){cache.clear();manual.clear()}};
})();
if(typeof module==='object'&&module.exports)module.exports=Transit;
