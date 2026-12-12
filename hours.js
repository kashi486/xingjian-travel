'use strict';
// Rules contain local minutes, Sunday=0. Do not expand today's hours to an arbitrary future date.
const VisitHours=(()=>{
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
 function published(p){
  const city=p.city.replace(/市$/,'');
  if(city==='杭州'&&p.name==='灵隐寺'&&Math.hypot(p.lat-30.2428,p.lon-120.0968)<0.012)
   return {source:'灵隐寺公告',url:'https://www.lingyinsi.org/list_57_2.html',raw:'07:30–18:00，17:30 停止入寺',rules:[{days:all(),slots:[[450,1080,1050]]}]};
  if(city==='北京'&&['故宫','故宫博物院'].includes(p.name)&&Math.hypot(p.lat-39.9163,p.lon-116.3972)<0.018)
   return {source:'故宫博物院',url:'https://www.dpm.org.cn/Visit.html',raw:'周一通常闭馆，4–10 月 08:30–17:00，其余月份 08:30–16:30。节假日另核',
    rules:[{days:[0,2,3,4,5,6],months:[4,5,6,7,8,9,10],slots:[[510,1020,960]]},
           {days:[0,2,3,4,5,6],months:[11,12,1,2,3],slots:[[510,990,930]]}]};
  return null;
 }
 function fromAmap(data){
  if(!data)return null;
  const raw=data.weekly?.trim();
  if(!raw)return data.today?{source:'高德仅提供今日时段，不外推，按输入值',raw:data.today}:null;
  const normalized=raw.replace(/全天开放|24小时开放|全天24小时/g,'00:00-24:00')
   .replace(/每天|每日/g,'').replace(/：/g,':').replace(/周([一二三四五六日天])\s*[-至~]\s*([一二三四五六日天])/g,'周$1-周$2')
   .replace(/(周[一二三四五六日天])\s*[-至~]\s*周/g,'$1-周')
   .replace(/([一二三四五六日天])\s*:?[ ]*(?=\d|闭馆|休息)/g,'$1 ')
   .replace(/(\d{1,2}:\d\d)\s+(?=\d{1,2}:)/g,'$1,');
  const rules=parse(normalized);
  return {source:rules?'高德每周营业时间':'高德时段需核对，按输入值',raw,rules};
 }
 const memo=new Map();
 async function lookup(p,offline){
  const fixed=published(p);
  if(fixed)return fixed;

  let info=fromAmap(p.amap);
  if(info?.rules)return info;
  if(!offline&&!p.amap&&Domestic.enabled()){
   try{
    const hits=await Domestic.places(p.city,p.name);
    const nearby=hits.filter(q=>q.name===p.name&&Math.hypot(q.lat-p.lat,q.lon-p.lon)<0.003);
    if(nearby.length===1)info=fromAmap(nearby[0].amap);
    if(info?.rules)return info;
   }catch{}
  }
  if(info)return info;
  const cacheKey=JSON.stringify([p.city,p.name,p.osm,TripRoutes.key(p)]);
  if(memo.has(cacheKey))return memo.get(cacheKey);
  if(offline)return {source:'离线未查，按输入值'};
  let osm=p.osm;
  if(!osm){
   const hits=await TripRoutes.photon(p.city,p.name);
   const nearby=hits.filter(q=>q.name===p.name&&q.osm&&Math.hypot(q.lat-p.lat,q.lon-p.lon)<0.005);
   if(nearby.length===1)osm=nearby[0].osm;
  }
  if(!/^(node|way|relation)\/\d+$/.test(osm))return {source:'未唯一匹配地点，按输入值'};
  const response=await fetch('https://api.openstreetmap.org/api/0.6/'+osm+'.json',{credentials:'omit',signal:AbortSignal.timeout(9000)});
  if(!response.ok)throw Error('查询失败');
  const raw=(await response.json()).elements?.[0]?.tags?.opening_hours;
  const rules=parse(raw);
  const result={source:rules?'OpenStreetMap':raw?'规则复杂，按输入值':'地图未注明，按输入值',raw,rules,url:'https://www.openstreetmap.org/'+osm};
  memo.set(cacheKey,result);return result;
 }
 function display(row,h){
  const note=row.querySelector('.hours-note');
  note.textContent=h.source+(h.raw?' · '+h.raw:'');
  if(h.url){
   const a=document.createElement('a');a.textContent=' 查看来源';a.href=h.url;a.target='_blank';a.rel='noreferrer';note.append(a);
  }
  const slots=h.rules?.find(r=>r.slots.length)?.slots,slot=slots?.[0];
  if(slot){
   row.querySelector('[data-visit=open]').value=fmt(slot[0]);
   row.querySelector('[data-visit=close]').value=fmt(Math.min(1439,slots.at(-1)[1]));
  }
 }
 function reset(row,field){
  if(['name','lat','lon'].includes(field)){
   delete row.dataset.osm;delete row.amap;
   if(row.autoRule){
    row.querySelector('[data-visit=open]').value='09:00';
    row.querySelector('[data-visit=close]').value='18:00';
    delete row.autoRule;
   }
  }
  if(['open','close'].includes(field)){
   row.querySelector('.auto-hours').checked=false;
   delete row.autoRule;
  }
  if(['open','close','name','lat','lon'].includes(field)||field==='auto'){
   row.querySelector('.hours-note').textContent=row.querySelector('.auto-hours').checked?'生成时自动核对':'手动时段 · 每天适用';
  }
 }
 async function load(visits,offline,progress,rows){
  for(const [i,p] of visits.entries()){
   if(!p.autoHours){p.hours={source:'手动时段'};continue}
   progress('查询开放时间 · '+p.name+' （'+(i+1)+' / '+visits.length+'）');
   try{p.hours=await lookup(p,offline)}catch{p.hours={source:'查询失败，按输入值'}}
   const row=rows[i];
   if(p.hours.rules)row.autoRule=true;
   display(row,p.hours);
   p.open=row.querySelector('[data-visit=open]').value;p.close=row.querySelector('[data-visit=close]').value;
  }
 }
 return {parse,published,fromAmap,load,display,reset};
})();
if(typeof module==='object'&&module.exports)module.exports=VisitHours;
