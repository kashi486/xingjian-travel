// The optimizer only sees checked totals and explicitly enabled Ctrip rates.
(function(root){
'use strict';
const node=typeof module==='object'&&module.exports;
const world=node?require('./international.js'):root.TravelWorld;
const ingest=node?require('./quote-ingest.js'):root.TravelQuoteIngest;
const flyai=node?require('./flyai.js'):root.TravelFlyai;
const airports=node?require('./airports.js'):root.TravelAirports;
const names=Object.freeze({ctrip:'携程',fliggy:'飞猪',qunar:'去哪儿',booking:'Booking.com',agoda:'Agoda'});
const providers=Object.keys(names);
const key=t=>JSON.stringify(t.type==='flight'?['f',t.fromName,t.toName,t.date,t.arrivalDate||'',t.returnBy||'']:['h',t.cityName,t.checkIn,t.checkOut]);
const label=t=>t.type==='flight'?t.fromName+' → '+t.toName+' · '+t.date:t.cityName+'酒店 · '+t.checkIn+' 至 '+t.checkOut;
const fresh=(at,now=Date.now())=>typeof at==='string'&&Date.parse(at)<=now+60000&&now-Date.parse(at)<86400000;
const amount=v=>typeof v==='number'&&Number.isFinite(v)&&v>0&&v<=1e8&&Math.abs(Math.round(v*100)-v*100)<1e-6;
function need(v,field){
 if(typeof v!=='string'||!v.trim()||v.length>160||/[\x00-\x1F]/.test(v))throw Error('请核对'+field);
 return v.trim();
}
function wall(s){
 if(!/^\d{4}-\d{2}-\d{2} ([01]\d|2[0-3]):[0-5]\d$/.test(s))throw Error('请填写两地当地日期与时刻');
 const ms=Date.parse(s.replace(' ','T')+'Z');
 if(!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,10)!==s.slice(0,10))throw Error('航班日期无效');
 return ms;
}
function flightFields(t,d){
 const number=need(d.number,'直飞航班号').toUpperCase().replace(/\s+/g,'');
 if(!/^(?:[A-Z][A-Z0-9]|[0-9][A-Z])\d{1,4}[A-Z]?$/.test(number))throw Error('请填写单段直飞航班号');
 const depart=wall(d.departure),arrival=wall(d.arrival),day=d.arrival.slice(0,10);
 if(d.departure.slice(0,10)!==t.date||(!t.international&&day!==t.date)||(t.arrivalDate&&day!==t.arrivalDate)||(t.returnBy&&day>t.returnBy))throw Error('航班当地日期与行程不符');
 const minutes=world.flightMinutes(t.fromName,t.toName,depart,arrival);
 if(!(minutes>0&&minutes<=24*60))throw Error('请按起降地当地时间核对直飞时长');
 return {from:t.from,to:t.to,number,airline:need(d.airline,'航空公司'),departure:d.departure,arrival:d.arrival,connections:0,price:d.price};
}
function checked(t,d,now=Date.now()){
 const {provider,price,capturedAt}=d;
 if(!providers.includes(provider)||d.taskKey!==key(t))throw Error('平台或查询条件已变化，请重新核价');
 if(d.confirmed!==true||d.currency!=='CNY'||!amount(price))throw Error('请输入实际人民币含税总价并核对条件，不能使用起价或每晚均价');
 if(!fresh(capturedAt,now))throw Error('报价已过期或时间无效，请重新核价');
 const terms=need(d.terms,t.type==='flight'?'舱位、行李和退改条件':'早餐、税费和取消条件');
 if(/未含税|不含税|税费另|未计税|税费待核|每晚起价|未核实|未核对|裸票价|另收税|待确认|未确认|不含服务费/.test(terms))throw Error('请先核对并计入所有强制费用，再填写含税总价');
 const provenance={provider:names[provider],party:{adults:1,children:0,rooms:1},basis:terms,capturedAt,userConfirmed:true,inventoryVerified:false,verification:'user_checked_total',currency:'CNY',tax:'included',accountDiscounts:d.welcome===true?['新人首单价']:[]};
 const id=need(d.id,'报价编号');
 if(t.type==='flight'){
  for(const key of ['originAirport','destinationAirport'])if(d[key]){
   if(!/^[a-z]{3}$/i.test(d[key]))throw Error('机场代码应为三位字母');
   provenance[key]=d[key].toUpperCase();
   const side=key==='originAirport'?'from':'to',city=t[side+'Name'];
   if(airports.forCity(city).length&&!airports.resolve(provenance,side,city))throw Error('请核对'+city+'的机场代码');
   const name=key+'Name';
   if(d[name]&&airports.resolve({...provenance,[name]:d[name]},side,city))provenance[name]=d[name];
  }
  return {id,...flightFields(t,d),provenance};
 }
 const name=need(d.name,'酒店全名和分店'),roomType=need(d.roomType,'房型');
 if(!world.privateRoom(roomType))throw Error('请选择一间独立客房，不能按床位计价');
 const flyPoint=d.provider==='fliggy'&&d.flyPoint?d.flyPoint:undefined;
 return {id,hotel:id,name,roomType,...(flyPoint?{flyPoint}:{}),city:t.city,checkIn:t.checkIn,checkOut:t.checkOut,totalPrice:price,provenance};
}
function identity(row){
 const p=row.provenance;
 return JSON.stringify([p.provider,row.number,row.airline,row.departure,row.arrival,row.name,row.roomType,row.checkIn,row.checkOut,p.basis,p.accountDiscounts]);
}
function match(t,r){
 if(t.type==='flight')return r.from===t.from&&r.to===t.to&&r.departure?.slice(0,10)===t.date&&
  (!t.arrivalDate||r.arrival?.slice(0,10)===t.arrivalDate)&&(!t.returnBy||r.arrival?.slice(0,10)<=t.returnBy);
 return r.city===t.city&&r.checkIn===t.checkIn&&r.checkOut===t.checkOut;
}
// Live extension observations are a separate, opt-in estimate. Imported files
// have no reliable capture time and are only offered for manual verification.
function flyEstimate(t,d,batch,index){
 if(!amount(d.price)||!batch.live||d.currency&&d.currency!=='CNY')return;
 const provenance={provider:names.fliggy,capturedAt:batch.capturedAt,party:{adults:1,children:0,rooms:1},
  currency:'CNY',estimated:true,verification:'display_estimate',tax:'unknown',inventoryVerified:false,unitPrice:d.price};
 const id='fly-'+batch.id+'-'+index;
 if(t.type==='flight'&&d.basis==='flight'){
  Object.assign(provenance,flyai.airports(t,d),{basis:'单人直飞展示价，税费和行李待核'});
  return {id,...flightFields(t,d),provenance};
 }
 if(t.type!=='hotel'||d.basis!=='night')return;
 const nights=(Date.parse(t.checkOut)-Date.parse(t.checkIn))/86400000;
 const totalPrice=Math.round(d.price*100)*nights/100;
 if(!Number.isInteger(nights)||nights<=0||!amount(totalPrice))return;
 Object.assign(provenance,{nights,basis:'每晚起价 ¥'+d.price+' × '+nights+' 晚估算，房型、逐晚房价和税费待核'});
 return {id,hotel:id,...(d.point?{flyPoint:d.point}:{}),name:need(d.name,'酒店名'),city:t.city,checkIn:t.checkIn,checkOut:t.checkOut,totalPrice,provenance};
}
function matrix({tasks,cities,signature,snapshot:s,entries,enabled=providers,references=false,flyBatches,preview=false,now=Date.now()}){
 const current=s?.automatic===true&&s.mode==='imported'&&s.automaticSignature===signature&&!!signature&&
  cities.every(c=>s.cities?.some(x=>x.id===c.id&&x.name===c.name));
 return tasks.map(task=>{
  const seen=new Map();
  function add(row,provider,manual=false){
   const price=row.price??row.totalPrice,expired=!fresh(row.provenance.capturedAt,now);
   if(!amount(price)||!Number.isFinite(Date.parse(row.provenance.capturedAt))||Date.parse(row.provenance.capturedAt)>now+60000)return;
   const reference=!!row.provenance.estimated;
   const use=!expired&&enabled.includes(provider)&&(!reference||preview||provider==='ctrip'&&references);
   const offer={row,provider,price,manual,reference,expired,use},id=(reference?'reference:':'checked:')+identity(row);
   const old=seen.get(id);
   if(!old||Date.parse(old.row.provenance.capturedAt)<=Date.parse(row.provenance.capturedAt))seen.set(id,offer);
  }
  if(current){
   const rows=task.type==='flight'?s.flights:s.hotelStays;
   for(const q of rows||[])if(match(task,q)&&q.provenance?.provider==='携程'&&
      q.provenance.verification==='structural_fields_only')add(q,'ctrip');
   if(task.type==='hotel')for(const q of ingest.referenceStays(task,s))add(q,'ctrip');
  }
  for(const d of entries)if(d?.taskKey===key(task)){
   try{add(checked(task,d,Date.parse(d.capturedAt)),d.provider,true);}catch{}
  }
  const batch=flyBatches?.get(key(task));
  if(batch&&fresh(batch.capturedAt,now)){
   for(const [i,d] of batch.items.entries()){
    try{const row=flyEstimate(task,d,batch,i);if(row)add(row,'fliggy');}catch{/* Exclude malformed candidates individually. */}
   }
  }
  // Never let a nightly floor or untaxed fare undercut a checked total
  // for a leg which is already covered. Keep it visible for review.
  if((preview||references)&&[...seen.values()].some(o=>o.use&&!o.reference)){
   for(const o of seen.values())if(o.reference)o.use=false;
  }
  const offers=[...seen.values()].sort((a,b)=>Number(b.use)-Number(a.use)||a.price-b.price);
  return {task,offers};
 });
}
// A flexible search shares tasks between itineraries. Check whole chains, then
// keep all alternatives for the optimizer, including confirmed surface legs.
function coverage(ctx,rows=matrix(ctx)){
 const transit=node?require('./intermodal.js'):root.TravelIntermodal;
 const now=ctx.now??Date.now(),tickets=transit?(ctx.ground??transit.active()).filter(r=>{
  const at=r?.provenance?.capturedAt;
  if(!fresh(at,now)||Date.parse(at)<(ctx.snapshot?.freshSearchSince||0))return false;
  try{return transit.validate(r,ctx.cities);}catch{return false;}
 }):[];
 const ground=rows.map(({task})=>tickets.filter(r=>transit.matches(task,r)));
 const usable=rows.map(({offers},i)=>offers.filter(o=>o.use&&(!o.reference||!ground[i].length)));
 const covered=usable.map((offers,i)=>ground[i].length>0||offers.length>0);
 const dates=ctx.dateOptions??(rows.length?[{taskIndexes:rows.map((_,i)=>i)}]:[]);
 const options=[],selected=new Set();
 let nearest;
 for(const option of dates){
  const indexes=option.taskIndexes;
  if(!indexes?.length||indexes.some(i=>!Number.isInteger(i)||!rows[i]))continue;
  const gaps=indexes.filter(i=>!covered[i]);
  if(gaps.length){
   if(!nearest||gaps.length<nearest.length)nearest=gaps;
   continue;
  }
  options.push(option);
  for(const i of indexes)selected.add(i);
 }
 const missing=options.length?[]:(nearest||[]).map(i=>rows[i].task);
 return {options,total:dates.length,missing,ground,usable,selected};
}
function pricing(ctx){
 const rows=matrix(ctx),{options,total,missing,ground,usable,selected}=coverage(ctx,rows);
 if(!options.length){
  const next=total>1?'没有完整日期组合。补齐以下行程所缺的报价即可计算：':'请核价或调整勾选的平台。';
  throw Error('比价还缺少可用总价。'+next+(missing.map(label).join('、')||'请检查行程和日期。'));
 }
 const flights=[],hotelStays=[],used=new Set();
 for(const i of selected){
  const {task}=rows[i];
  for(const o of usable[i]){
   (task.type==='flight'?flights:hotelStays).push(o.row);
   used.add(names[o.provider]);
  }
  if(ground[i].length){flights.push(...ground[i]);used.add('已核对城际车票');}
 }
 const all=[...flights,...hotelStays],estimated=all.some(q=>q.provenance.estimated);
 return {schema:1,mode:'imported',comparison:true,automatic:true,estimated,source:'多平台比价 · '+[...used].join('、')+(estimated?'（含未核参考价）':'（含税总价）'),
  ...(ctx.dateOptions?{comparisonDates:options}:{}),
  capturedAt:all.map(q=>q.provenance.capturedAt).sort((a,b)=>Date.parse(a)-Date.parse(b)).at(-1),
  currency:'CNY',timezone:world.international(ctx.cities)?'city-local':'Asia/Shanghai',cities:ctx.cities,
  flights,hotelStays,hotels:[],activities:[]};
}
const api={providers,names,amount,key,label,checked,identity,matrix,coverage,pricing,fresh};
if(node)module.exports=api;else root.TravelCompare=api;
})(globalThis);
