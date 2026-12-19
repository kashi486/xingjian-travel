// The optimizer only sees checked totals and explicitly enabled Ctrip rates.
(function(root){
'use strict';
const node=typeof module==='object'&&module.exports;
const world=node?require('./international.js'):root.TravelWorld;
const ingest=node?require('./quote-ingest.js'):root.TravelQuoteIngest;
const airports=node?require('./airports.js'):root.TravelAirports;
const names=Object.freeze({ctrip:'携程'});
const providers=Object.freeze(Object.keys(names));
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
// The checkbox confirms a total. Explicitly conflicting conditions still disqualify it.
function validateTerms(terms){
 if(typeof terms!=='string')return;
 const text=terms.normalize('NFKC').replace(/[:\s]+/g,' ').trim(),compact=text.replace(/ /g,'');
 const unverified=/未核实|未核对|待确认|未确认|裸票价|税前价/.test(compact);
 const tax=/(?:不|未)(?:包?含|计入?)(?:当地|城市|住宿|酒店)?(?:税|服务费)|另收税/.test(compact)||
  /(?:税费?|服务费)(?:(?:需要?|须|要)?(?:到店)?另|待核|未知|不详|未明|未计入|(?:未|不)包?含(?:在|于|$|[,。.;、]))/.test(compact);
 const taxEn=/\b(?:tax(?:es)?(?: (?:and|&) fees)?|vat|service fees?) (?:are |is )?(?:not incl(?:uded)?|excluded|extra|unknown|pending)\b/i.test(text)||
  /\b(?:excl(?:uding|udes?)?\.?|not includ(?:e|ing)|plus|before) (?:local |city |all )?(?:tax(?:es)?|vat|service fees?)\b/i.test(text);
 const nightly=/每(?:间)?[晚夜日](?:含税)?(?:起价|均价|平均价|单价|价|¥|\d+(?:\.\d+)?(?:元|$|[,。;、]))|(?:元|\d)\/(?:间)?[晚夜]/.test(compact)||
  /\bnightly (?:average|rate|price)\b|(?:^|\b(?:price|rate|average) |\d )per night\b/i.test(text);
 if(unverified||tax||taxEn||nightly)throw Error('请先核对全部必付费用，填写含税总价，不能使用每晚均价。');
}
function checked(t,d,now=Date.now()){
 const {provider,price,capturedAt}=d;
 if(!providers.includes(provider)||!ingest.ctripCandidate(d)||d.taskKey!==key(t))throw Error('携程报价来源或查询条件已变化，请重新核价');
 if(d.confirmed!==true||d.currency!=='CNY'||!amount(price))throw Error('请输入实际人民币含税总价并核对条件，不能使用起价或每晚均价');
 if(!fresh(capturedAt,now))throw Error('报价已过期或时间无效，请重新核价');
 const terms=need(d.terms,t.type==='flight'?'舱位、行李和退改条件':'早餐、税费和取消条件');
 validateTerms(terms);
 if(d.taxIncluded===false||d.tax==='unknown'||[d.priceBasis,d.priceUnit].some(unit=>['nightly_average','nightly','night','per_night'].includes(unit)))
  throw Error('请核对含税总价和计价单位');
 const party={adults:1,children:0,rooms:1};
 if(d.party&&Object.keys(party).some(k=>d.party[k]!==party[k]))throw Error('携程核价只适用于一位成人、一间客房');
 const provenance={provider:names[provider],party,basis:terms,capturedAt,userConfirmed:true,inventoryVerified:false,verification:'user_checked_total',currency:'CNY',tax:'included',accountDiscounts:d.welcome===true?['新人首单价']:[]};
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
 if(d.checkIn&&d.checkIn!==t.checkIn||d.checkOut&&d.checkOut!==t.checkOut)throw Error('住宿日期与行程不符');
 if(!world.privateRoom(roomType))throw Error('请选择一间独立客房，不能按床位计价');
 return {id,hotel:id,name,roomType,city:t.city,checkIn:t.checkIn,checkOut:t.checkOut,totalPrice:price,provenance};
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
function matrix({tasks,cities,signature,snapshot:s,entries,enabled=providers,references=false,preview=false,now=Date.now()}){
 const current=s?.automatic===true&&s.mode==='imported'&&s.automaticSignature===signature&&!!signature&&
  cities.every(c=>s.cities?.some(x=>x.id===c.id&&x.name===c.name));
 return tasks.map(task=>{
  const seen=new Map();
  function add(row,provider,manual=false){
   const price=row.price??row.totalPrice,expired=!fresh(row.provenance.capturedAt,now);
   if(!amount(price)||!Number.isFinite(Date.parse(row.provenance.capturedAt))||Date.parse(row.provenance.capturedAt)>now+60000)return;
   const reference=!!row.provenance.estimated;
   const use=!expired&&enabled.includes(provider)&&(!reference||preview||references);
   const offer={row,provider,price,manual,reference,expired,use},id=(reference?'reference:':'checked:')+identity(row);
   const old=seen.get(id);
   if(!old||Date.parse(old.row.provenance.capturedAt)<=Date.parse(row.provenance.capturedAt))seen.set(id,offer);
  }
  if(current){
   const rows=task.type==='flight'?s.flights:s.hotelStays;
   for(const q of rows||[])if(ingest.ctripCandidate(q)&&match(task,q)&&q.provenance?.provider===names.ctrip&&
      q.provenance.verification==='structural_fields_only')add(q,'ctrip');
   if(task.type==='hotel')for(const q of ingest.referenceStays(task,s))add(q,'ctrip');
  }
  for(const d of entries)if(providers.includes(d?.provider)&&d.taskKey===key(task)){
   try{add(checked(task,d,Date.parse(d.capturedAt)),d.provider,true);}catch{}
  }
  // Reference prices only fill gaps. A confirmed total takes priority.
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
  if(ingest.archivedQuote(r)||!fresh(at,now)||Date.parse(at)<(ctx.snapshot?.freshSearchSince||0))return false;
  try{return transit.validate(r,ctx.cities);}catch{return false;}
 }):[];
 const ground=rows.map(({task})=>tickets.filter(r=>transit.matches(task,r)));
 const usable=rows.map(({offers},i)=>offers.filter(o=>o.use&&o.provider==='ctrip'&&
  ingest.ctripCandidate(o.row)&&o.row.provenance?.provider===names.ctrip&&(!o.reference||!ground[i].length)));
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
  const next=total>1?'没有完整日期组合。请补齐以下行程的报价。':'请补齐以下行程的报价。';
  throw Error('携程核价还缺少可用总价。'+next+(missing.map(label).join('、')||'请检查行程和日期。'));
 }
 const flights=[],hotelStays=[],used=new Set();
 for(const i of selected){
  const {task}=rows[i];
  for(const o of usable[i]){
   (task.type==='flight'?flights:hotelStays).push(o.row);
   used.add('携程核价');
  }
  if(ground[i].length){flights.push(...ground[i]);used.add('已核对城际车票');}
 }
 const all=[...flights,...hotelStays],estimated=all.some(q=>q.provenance.estimated);
 return {schema:1,mode:'imported',comparison:true,automatic:true,estimated,source:[...used].join('、')+(estimated?'（含未核参考价）':'（含税总价）'),
  ...(ctx.dateOptions?{comparisonDates:options}:{}),
  capturedAt:all.map(q=>q.provenance.capturedAt).sort((a,b)=>Date.parse(a)-Date.parse(b)).at(-1),
  currency:'CNY',timezone:world.international(ctx.cities)?'city-local':'Asia/Shanghai',cities:ctx.cities,
  flights,hotelStays,hotels:[],activities:[]};
}
const api={providers,names,amount,key,label,validateTerms,checked,identity,matrix,coverage,pricing,fresh};
if(node)module.exports=api;else root.TravelCompare=api;
})(globalThis);
