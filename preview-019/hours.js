'use strict';
// Rules contain local minutes, Sunday=0. Do not expand today's hours to an arbitrary future date.
const VisitHours=(()=>{
 const {slotsAt}=typeof module==='object'&&module.exports?require('./daily-aco.js'):DailyACO;
 const week=['Su','Mo','Tu','We','Th','Fr','Sa'],days=['日','一','二','三','四','五','六'];
 const all=()=>Array.from({length:7},(_,i)=>i);
 const rawTime=t=>{const [h,m]=t.split(':').map(Number);return h*60+m};
 const fmt=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
 function parse(raw){
  if(typeof raw!=='string'||!raw.trim())return null;
  if(raw.trim()==='24/7')return [{days:all(),slots:[[0,1440]]}];
  const rules=[];
  const text=raw.replace(/(?:星期|周)([日天一二三四五六])/g,(_,day)=>week[days.indexOf(day==='天'?'日':day)])
   .replace(/[至–—~]/g,'-').replace(/休息|闭馆/g,'off').replace(/[；]/g,';').replace(/，/g,',').replace(/(Mo|Tu|We|Th|Fr|Sa|Su)[：:]/g,'$1 ');
  for(const item of text.split(';')){
   const match=item.trim().match(/^([A-Za-z,-]+\s+)?(.+)$/);
   if(!match)return null;
   const selected=match[1]?[]:all();
   if(match[1])for(const part of match[1].trim().split(',')){
    const [first,last=first,...extra]=part.split('-');
    const a=week.indexOf(first),b=week.indexOf(last);
    if(a<0||b<0||extra.length)return null;
    for(let i=a;i<=a+(b-a+7)%7;i++)selected.push(i%7);
   }
   const slots=[];
   if(!/^(off|closed)$/.test(match[2]))for(const span of match[2].split(/\s*,\s*/)){
    const m=span.match(/^((?:[01]?\d|2[0-3]):[0-5]\d)\s*-\s*((?:[01]?\d|2[0-3]):[0-5]\d|24:00)$/);
    if(!m||rawTime(m[1])>=rawTime(m[2]))return null;
    slots.push([rawTime(m[1]),rawTime(m[2])]);
   }
   rules.push({days:selected,slots:slots.sort((a,b)=>a[0]-b[0])});
  }
  return rules;
 }
 // Only city-specific aliases or nearby name variants, never proximity alone.
 const world=typeof module==='object'&&module.exports?require('./international.js'):globalThis.TravelWorld;
 const routes=typeof module==='object'&&module.exports?require('./routes.js'):TripRoutes;
 const aliases={
  东京:{東京タワー:'东京塔',tokyotower:'东京塔',浅草寺本堂:'浅草寺',浅草觀音:'浅草寺',東京スカイツリー:'东京晴空塔',明治神宮:'明治神宫',上野恩賜公園:'上野公园',渋谷スクランブル交差点:'涩谷十字路口'},
  大阪:{大阪城天守閣:'大阪城天守阁',通天閣:'通天阁',道頓堀:'道顿堀',心斎橋筋商店街:'心斋桥筋商店街',梅田スカイビル:'梅田蓝天大厦',海遊館:'大阪海游馆'},
  成都:{春熙路步行街:'春熙路',春熙路商业步行街:'春熙路',宽窄巷子景区:'宽窄巷子',成都武侯祠博物馆:'武侯祠',武侯祠博物馆:'武侯祠',
   成都杜甫草堂博物馆:'杜甫草堂',杜甫草堂博物馆:'杜甫草堂',成都大熊猫繁育研究基地:'大熊猫繁育研究基地',成都熊猫基地:'大熊猫繁育研究基地'},
  北京:{故宫博物院:'故宫',北京故宫:'故宫',天坛公园:'天坛'},
  杭州:{雷峰塔景区:'雷峰塔'},西安:{秦始皇帝陵博物院兵马俑博物馆:'秦始皇兵马俑',秦始皇兵马俑博物馆:'秦始皇兵马俑'}
 };
 function canonical(city,name){
  if(!Object.hasOwn(world.cities,city))city=city.replace(/市$/,'');
  const n=String(name||'').normalize('NFKC').replace(/[\s·•‐‑—-]/g,'').toLowerCase();
  const local=n.startsWith(city+'市')?n.slice(city.length+1):n;
  const map=aliases[city];
  if(map&&Object.hasOwn(map,local))return map[local];
  return world.city(city)?routes.landmark(city,local)?.[0]||local:local;
 }
 function meters(a,b){
  return 111320*Math.hypot(a.lat-b.lat,(a.lon-b.lon)*Math.cos((a.lat+b.lat)*Math.PI/360));
 }
 function same(city,a,b,allowCoords=true){
  if(a.amap?.id&&a.amap.id===b.amap?.id||a.osm&&a.osm===b.osm)return true;
  const x=canonical(city,a.name),y=canonical(city,b.name);
  const d=meters(a,b);
  if(allowCoords&&(d<0.08||Number.isFinite(d)&&a.lat.toFixed(6)===b.lat.toFixed(6)&&a.lon.toFixed(6)===b.lon.toFixed(6)))return true;
  if(!x||!y)return false;
  if(x===y)return true;
  const stem=n=>n.replace(/(?:商业步行街|步行街|风景名胜区|旅游景区|风景区|景区)$/,'');
  return d<=600&&stem(x).length>=2&&stem(x)===stem(y);
 }
 function published(p){
  const city=Object.hasOwn(world.cities,p.city)?p.city:p.city.replace(/市$/,''),name=canonical(city,p.name);
  const near=(lat,lon,r)=>meters(p,{lat,lon})<=r;
  if(world.city(city)?.code==='sel'){
   const url='https://royal.khs.go.kr/ENG/contents/R702000000.do';
   const season=(days,months,closing)=>({days,months,slots:[[540,closing,closing-60]]});
   const exceptMon=[0,2,3,4,5,6],exceptTue=[0,1,3,4,5,6];
   if(name==='景福宫'&&near(37.579884,126.9768,450))
    return {source:'景福宫 · 韩国宫陵遗迹本部',url,raw:'周二闭馆，09:00 开放，按季节于 17:00 至 18:30 闭馆，提前 1 小时停止入场。节假日调休另核',
     rules:[season(exceptTue,[11,12,1,2],1020),season(exceptTue,[3,4,5,9,10],1080),season(exceptTue,[6,7,8],1110)]};
   if(name==='昌德宫'&&near(37.579444,126.991667,450))
    return {source:'昌德宫 · 韩国宫陵遗迹本部',url,raw:'不含后苑。周一闭馆，09:00 开放，按季节于 17:30 至 18:30 闭馆，提前 1 小时停止入场。节假日调休另核',
     rules:[season(exceptMon,[11,12,1],1050),season(exceptMon,[2,3,4,5,9,10],1080),season(exceptMon,[6,7,8],1110)]};
   if(name==='德寿宫'&&near(37.566111,126.975,250))
    return {source:'德寿宫 · 韩国宫陵遗迹本部',url,raw:'宫区周一闭馆，09:00–21:00，20:00 停止入场。展馆开放时间与节假日调休另核',
     rules:[{days:exceptMon,slots:[[540,1260,1200]]}]};
  }
  if(city==='新加坡'&&name==='国家美术馆'&&near(1.29049,103.85186,180))
   return {source:'新加坡国家美术馆',url:'https://www.nationalgallery.sg/sg/en/visit/visitor-information.html',
    raw:'10:00–19:00，18:30 停止入场。部分展厅可能关闭',rules:[{days:all(),slots:[[600,1140,1110]]}]};
  if(city==='新加坡'&&name==='新加坡植物园'&&near(1.3151,103.8162,800))
   return {source:'新加坡植物园',url:'https://sbg.nparks.gov.sg/visit/general-info/',
    raw:'公共园区每日 05:00–24:00，专类园和展馆另核',rules:[{days:all(),slots:[[300,1440]]}]};
  if(city==='曼谷'&&name==='大皇宫'&&near(13.750139,100.492028,400))
   return {source:'曼谷大皇宫',url:'https://www.royalgrandpalace.th/en/buy-ticket',
    raw:'08:30–16:30，15:30 停止售票。王室活动期间另核',rules:[{days:all(),slots:[[510,990,930]]}]};
  if(city==='巴黎'&&name==='卢浮宫'&&near(48.861111,2.335833,400))
   return {source:'卢浮宫',url:'https://www.louvre.fr/en/visit/hours-admission',
    raw:'周二及 1 月 1 日、5 月 1 日、12 月 25 日闭馆。周三、五 21:00 闭馆，其余开放日 18:00 闭馆。排程预留提前 30 分钟清场时间',
    annualClosures:['01-01','05-01','12-25'],rules:[{days:[0,1,4,6],slots:[[540,1050,1020]]},{days:[3,5],slots:[[540,1230,1200]]}]};
  if(city==='东京'&&name==='浅草寺'&&near(35.714765,139.796655,350))
   return {source:'浅草寺 · 本堂',url:'https://www.senso-ji.jp/guide/guide04.html',raw:'4–9 月 06:00–17:00，10–3 月 06:30–17:00',
    rules:[{days:all(),months:[4,5,6,7,8,9],slots:[[360,1020]]},{days:all(),months:[10,11,12,1,2,3],slots:[[390,1020]]}]};
  if(city==='东京'&&name==='东京塔'&&near(35.65858,139.745433,250))
   return {source:'东京塔 · 主展望台',url:'https://ticket.tokyotower.co.jp/en/staff_column/',raw:'09:00–23:00，22:30 最后入场',rules:[{days:all(),slots:[[540,1380,1350]]}]};
  if(city==='大阪'&&name==='大阪城天守阁'&&near(34.687315,135.526203,200))
   return {source:'大阪城天守阁',url:'https://osakacastle.net/guide/',raw:'09:00–18:00，17:30 最后入场，12 月 28 日至 1 月 1 日休馆',
    annualClosures:['12-28','12-29','12-30','12-31','01-01'],rules:[{days:all(),slots:[[540,1080,1050]]}]};
  if(city==='大阪'&&name==='通天阁'&&near(34.6525,135.506302,180))
   return {source:'通天阁',url:'https://www.tsutenkaku.co.jp/annai/',raw:'09:00–21:45，21:15 最后入场',rules:[{days:all(),slots:[[540,1305,1275]]}]};
  if(city==='杭州'&&name==='灵隐寺'&&near(30.2428,120.0968,1200))
   return {source:'灵隐寺公告',url:'https://www.lingyinsi.org/list_57_2.html',raw:'07:30–18:00，17:30 停止入寺',rules:[{days:all(),slots:[[450,1080,1050]]}]};
  if(city==='北京'&&name==='故宫'&&near(39.9163,116.3972,1800))
   return {source:'故宫博物院',url:'https://www.dpm.org.cn/Visit.html',raw:'周一通常闭馆，4–10 月 08:30–17:00，其余月份 08:30–16:30。节假日另核',
    rules:[{days:[0,2,3,4,5,6],months:[4,5,6,7,8,9,10],slots:[[510,1020,960]]},
           {days:[0,2,3,4,5,6],months:[11,12,1,2,3],slots:[[510,990,930]]}]};
  if(city!=='成都')return null;
  if(name==='春熙路'&&near(30.6555,104.0811,1500)||name==='宽窄巷子'&&near(30.6697,104.0567,1000))
   return {source:'携程景点资料',url:'https://you.ctrip.com/sight/chengdu104/'+(name==='春熙路'?'138472':'63456')+'.html',
    raw:'街区全天开放，沿街商铺各有营业时间',rules:[{days:all(),slots:[[0,1440]]}]};
  if(name==='大熊猫繁育研究基地'&&near(30.7333,104.1458,2500))
   return {source:'成都大熊猫繁育研究基地',url:'https://www.panda.org.cn/en/service/opentime/',
    raw:'3–10 月 07:30–18:00，17:00 停止入园。11–2 月 08:00–17:30，16:30 停止入园',
    rules:[{days:all(),months:[3,4,5,6,7,8,9,10],slots:[[450,1080,1020]]},{days:all(),months:[11,12,1,2],slots:[[480,1050,990]]}]};
  if(name==='杜甫草堂'&&near(30.6600,104.0290,1000))
   return {source:'成都杜甫草堂博物馆',url:'https://www.cddfct.cn/go-c18.htm',raw:'常规 09:00–18:00，17:00 停止售票。节假日及暑期延时以公告为准',
    rules:[{days:all(),slots:[[540,1080]]}]};
  if(name==='武侯祠'&&near(30.6463,104.0431,1000))
   return {source:'成都武侯祠博物馆',url:'https://www.wuhouci.net.cn/',raw:'常规 09:00–18:00，17:00 停止售票。延时开放以公告为准',
    rules:[{days:all(),slots:[[540,1080]]}]};
  return null;
 }
 function fromAmap(data){
  if(!data)return null;
  const raw=data.weekly?.trim();
  if(!raw)return data.today?{source:'高德仅提供今日时段，其他日期待核实',raw:data.today}:null;
  const normalized=raw.replace(/^(?:全年|全周)\s*/,'').replace(/全天24小时(?:开放|营业)?|24小时(?:开放|营业)|全天开放|全天营业|全天/g,'00:00-24:00')
   .replace(/每天|每日/g,'').replace(/星期|礼拜/g,'周').replace(/～/g,'-').replace(/、/g,',').replace(/：/g,':').replace(/周([一二三四五六日天])\s*[-至~]\s*([一二三四五六日天])/g,'周$1-周$2')
   .replace(/(周[一二三四五六日天])\s*[-至~]\s*周/g,'$1-周')
   .replace(/([一二三四五六日天])\s*:?[ ]*(?=\d|闭馆|休息)/g,'$1 ')
   .replace(/(\d{1,2}:\d\d)\s+(?=\d{1,2}:)/g,'$1,');
  const rules=parse(normalized);
  if(rules&&data.today&&data.date){
   const today=parse(data.today.trim().replace(/^(?:全天开放|全天营业|24小时营业)$/,'24/7').replace(/^(?:闭馆|休息|暂停营业|不开放)$/,'off')
    .replace(/(\d{1,2}:\d\d)\s+(?=\d{1,2}:)/g,'$1,'));
   if(today?.length===1&&today[0].days.length===7){
    const slots=today[0].slots;
    if(JSON.stringify(slots)!==JSON.stringify(slotsAt({rules},data.date)))rules.push({...today[0],date:data.date});
   }
  }
  return {source:rules?'高德每周营业时间':'高德时段需核对',raw:rules?.at(-1)?.date?raw+'，'+data.date+' 例外时段为'+data.today:raw,rules};
 }
 function describe(slots){
  if(!slots.length)return '当日不开放';
  if(slots.length===1&&slots[0][0]===0&&slots[0][1]===1440&&!slots[0][2])return '全天开放';
  return slots.map(([a,b,last])=>fmt(a)+'–'+fmt(b)+(last?'（'+fmt(last)+' 停止入场）':'')).join('、');
 }
 function summary(h,date){
  if(!h.rules)return '开放时间待核实';
  const uniform=!h.annualClosures&&h.rules.length===1&&h.rules[0].days.length===7&&!h.rules[0].months;
  if(uniform)return describe(h.rules[0].slots);
  if(!date)return '按游览日期核对';
  return date.slice(5).replace('-','月')+'日 · '+describe(slotsAt(h,date));
 }
 function match(p,hits){
  const candidates=hits.filter(q=>same(p.city,p,q,false)&&meters(p,q)<600);
  return candidates.length===1?candidates[0]:null;
 }
 async function lookup(p,offline){
  const fixed=published(p);
  let info=world?.city(p.city)?null:fromAmap(p.amap);
  if(fixed){
   if(fixed.source==='携程景点资料'&&info?.rules&&summary(info)!=='全天开放')return info;
   return fixed;
  }
  if(info?.rules)return info;
  if(offline)return info||{source:'离线模式未查询'};
  if(!world?.city(p.city)&&Domestic.enabled()){
   try{
    const data=p.amap||match(p,await Domestic.places(p.city,p.name))?.amap;
    info=fromAmap(data)||info;
    if(!info?.rules&&data?.id)info=fromAmap(await Domestic.detail(data.id))||info;
    if(info?.rules)return info;
   }catch{}
  }
  try{
   const osm=p.osm||match(p,await TripRoutes.photon(p.city,p.name))?.osm;
   if(!/^(node|way|relation)\/\d+$/.test(osm))return info||{source:'未找到唯一匹配的地点'};
   const response=await fetch('https://api.openstreetmap.org/api/0.6/'+osm+'.json',{credentials:'omit',signal:AbortSignal.timeout(9000)});
   if(!response.ok)throw Error();
   const raw=(await response.json()).elements?.[0]?.tags?.opening_hours;
   const rules=parse(raw);
   if(info&&!rules)return info;
   return {source:rules?'OpenStreetMap':raw?'地图时段需核对':'地图未注明时段',raw,rules,url:'https://www.openstreetmap.org/'+osm};
  }catch{return info||{source:'未能查询到开放时间'}}
 }
 const field=(row,k)=>row.querySelector('[data-visit="'+k+'"]');
 function show(row,plannedDate){
  const h=row.hours,note=row.querySelector('.hours-note'),label=row.querySelector('.hours-value');
  const auto=row.querySelector('.auto-hours').checked;
  label.parentElement.hidden=!auto;
  for(const input of ['open','close'])field(row,input).parentElement.hidden=auto;
  row.querySelector('.retry-hours').hidden=!auto||!h||!!h.rules;
  row.classList.toggle('hours-missing',auto&&!!h&&!h.rules);
  if(!auto){note.textContent='手动时段 · 每天适用';return}
  if(!h){row.querySelector('.hours-readout span').textContent='开放时间';label.textContent=row.pending?'正在查询开放时间…':'请补齐地点信息';note.textContent='';return}
  const date=plannedDate||stations.find(t=>t.id===row.dataset.id)?.arrivalDate;
  const value=summary(h,date);
  const dated=/^\d{2}月/.test(value);
  row.querySelector('.hours-readout span').textContent=dated?(plannedDate?'游览日开放时间':'到达日开放时间'):'开放时间';
  label.replaceChildren();
  for(const part of value.split(/(\d{2}:\d{2}–\d{2}:\d{2})/)){
   if(!part.includes('–'))label.append(part);
   else{const range=document.createElement('span');range.textContent=part;label.append(range)}
  }
  note.textContent=h.source+(h.raw?' · '+h.raw:'')+(!h.rules?'。暂按行程空档安排，可取消自动查询后手填。':'');
  if(h.url){
   const a=document.createElement('a');a.textContent=' 查看来源';a.href=h.url;a.target='_blank';a.rel='noreferrer';note.append(a);
  }
  // Pre-fill a manual override only for a single, invariant time window.
  const slots=!h.annualClosures&&h.rules?.length===1&&h.rules[0].days.length===7&&!h.rules[0].months?h.rules[0].slots:[];
  const single=slots.length===1&&slots[0][1]<1440?slots[0]:null;
  field(row,'open').value=single?fmt(single[0]):'';
  field(row,'close').value=single?fmt(single[1]):'';
 }
 function clear(row){
  row.pending=null;row.hours=null;row.lookupId=null;
  clearTimeout(row.delay);
 }
 function update(row,force=false){
  if(!row.querySelector('.auto-hours').checked){clear(row);show(row);return}
  const p={city:row.dataset.city,name:field(row,'name').value.trim(),lat:field(row,'lat').valueAsNumber,
   lon:field(row,'lon').valueAsNumber,amap:row.amap,osm:row.dataset.osm};
  if(!p.name||!TripRoutes.valid(p)){clear(row);show(row);return}
  const offline=$('routingMode').value==='offline';
  const id=JSON.stringify([p,offline,Domestic.enabled()]);
  if(!force&&row.lookupId===id){show(row);return row.pending}
  clear(row);row.lookupId=id;
  const job=lookup(p,offline).catch(()=>({source:'开放时间查询失败'})).then(h=>{
   if(row.pending!==job)return;
   row.hours=h;row.pending=null;show(row);
  });
  row.pending=job;show(row);
  return job;
 }
 function reset(row,k){
  if(['name','lat','lon'].includes(k)){
   delete row.dataset.osm;delete row.amap;clear(row);
   field(row,'open').value='';field(row,'close').value='';
   show(row);row.delay=setTimeout(()=>{if(row.isConnected&&!row.hidden)update(row)},500);
  }else if(k==='auto')update(row);
 }
 async function load(visits,offline,progress,rows){
  for(const [i,p] of visits.entries()){
   if(!p.autoHours){p.hours={source:'手动时段',raw:p.open+'–'+p.close};continue}
   progress('核对开放时间 · '+p.name+' （'+(i+1)+' / '+visits.length+'）');
   const row=rows[i];
   await update(row);
   p.hours=row.hours||{source:'开放时间待核实'};
   // Automatic schedules use the complete rules. Unknown hours remain unknown.
   p.open=null;p.close=null;
  }
 }
 return {parse,published,fromAmap,load,reset,update,show,clear,same,canonical,summary,slotsAt,describe};
})();
if(typeof module==='object'&&module.exports)module.exports=VisitHours;
