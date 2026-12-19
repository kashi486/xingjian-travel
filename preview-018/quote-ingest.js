(function(root){
'use strict';
const world=typeof module==='object'&&module.exports?require('./international.js'):root.TravelWorld;
// Structural checks only. This does not verify provider inventory or calibrate a DOM adapter.
const text=(v,label,limit=300)=>{if(typeof v!=='string'||!v.trim()||v.length>limit)throw Error(label+'缺失或无效');return v.trim();};
const day=v=>{if(typeof v!=='string'||!/^\d{4}-\d\d-\d\d$/.test(v)||!Number.isFinite(Date.parse(v+'T00:00:00Z'))||new Date(v+'T00:00:00Z').toISOString().slice(0,10)!==v)throw Error('日期无效');return v;};
const time=v=>{if(typeof v!=='string'||!/^\d{4}-\d\d-\d\d (?:[01]\d|2[0-3]):[0-5]\d$/.test(v))throw Error('航班时间不完整');day(v.slice(0,10));return v;};
const money=v=>{if(typeof v!=='number'||!Number.isFinite(v)||v<0||Math.abs(v*100-Math.round(v*100))>1e-6)throw Error('缺少有效的含税总价');return v;};
const key=t=>t.type==='flight'?JSON.stringify(['flight',t.from,t.to,t.date]):JSON.stringify(['hotel',t.city,t.checkIn,t.checkOut]);
const label=t=>t.type==='flight'?`${t.fromName}→${t.toName} ${t.date}${t.arrivalDate&&t.arrivalDate!==t.date?' 至 '+t.arrivalDate:''}`:`${t.cityName}酒店 ${t.checkIn}至${t.checkOut}`;
function datesMatch(t,q){
 if(q.departure?.slice(0,10)!==t.date)return false;
 const arrival=q.arrival?.slice(0,10);
 if(!t.international)return arrival===t.date;
 const delta=(Date.parse(arrival)-Date.parse(t.date))/86400000;
 return Number.isInteger(delta)&&delta>=-1&&delta<=2&&
   (!t.arrivalDate||arrival===t.arrivalDate)&&(!t.returnBy||arrival<=t.returnBy);
}
function validateHotelCheckout(q,t,party,sourceUrl){
  const e=q.evidence;
  if(t.international&&(sourceUrl.searchParams.getAll('curr').length!==1||sourceUrl.searchParams.get('curr')!=='CNY'||q.totalPrice<=0))throw Error('境外酒店须有人民币整段在线支付金额');
  if(!e||e.searchUrl!==t.url||e.detailUrl!==sourceUrl.href||e.checkoutUrl!=='https://hotels.ctrip.com/hotels/booknew'||e.totalReconciled!==true)throw Error('缺少对应酒店的结算记录');
  if(sourceUrl.origin!=='https://hotels.ctrip.com'||sourceUrl.pathname!=='/hotels/detail/'||sourceUrl.username||sourceUrl.password)throw Error('酒店产品链接不匹配');
  for(const [p,v] of Object.entries({cityId:t.cityId,hotelId:q.hotel,checkIn:t.checkIn,checkOut:t.checkOut,adult:party.adults,children:party.children,crn:party.rooms}))if(sourceUrl.searchParams.getAll(p).length!==1||sourceUrl.searchParams.get(p)!==String(v))throw Error('产品链接的城市、日期或人数不匹配');
  const nights=(Date.parse(t.checkOut)-Date.parse(t.checkIn))/86400000;
  if(!Array.isArray(e.nightly)||e.nightly.length!==nights||!Array.isArray(e.adjustments))throw Error('酒店逐晚明细不完整');
  let cents=0;for(let i=0;i<nights;i++){if(e.nightly[i].date!==new Date(Date.parse(t.checkIn)+i*86400000).toISOString().slice(5,10))throw Error('逐晚费用日期不匹配');cents+=Math.round(money(e.nightly[i].price)*100);}
  for(const value of e.adjustments){if(typeof value!=='number'||!Number.isFinite(value)||Math.abs(value*100-Math.round(value*100))>1e-6)throw Error('酒店费用调整无效');cents+=Math.round(value*100);}
  const paid=money(e.onlinePayable??q.totalPrice);
  if(paid<=0||cents!==Math.round(paid*100))throw Error('酒店明细与在线支付额不一致');
  if(q.status==='complete_quote'){
   const included=e.localTaxBasis==='included'&&e.localTaxCny===0&&e.localTaxDisclosure==='included';
   const separate=e.localTaxBasis==='explicit_stay_cny'&&e.localTaxDisclosure==='excluded'&&money(e.localTaxCny)>=0;
   if((!included&&!separate)||!['checkout','offer'].includes(e.taxSource)||e.onlinePayable!==paid||
      e.taxIncluded!==true||e.extraFees!==false||e.localTaxPending!==false||e.localTaxJpy!=null||
      !Array.isArray(e.accountDiscounts)||e.accountDiscounts.length||
      cents+Math.round(e.localTaxCny*100)!==Math.round(money(q.totalPrice)*100))
    throw Error('整段税费、在线支付额、到店应付金额或优惠资格尚未核齐');
  }else if(q.totalPrice!==paid)throw Error('参考价与在线支付额不一致');
}
// Only use a disclosed per-person, per-night taxable JPY base. A converted
// selling price or the average after platform discounts is not that base.
// https://www.tax.metro.tokyo.lg.jp/kazei/leisure/shuk/shuk_minaoshi
// https://www.pref.osaka.lg.jp/o070070/toshimiryoku/syukuhakuzei/index.html
function localTaxNote(t,e){
 if(e.localTaxPending!==true||!t.international)return '';
 if(e.localTaxBasis==='explicit_stay_jpy'&&e.localTaxJpy>0&&Number.isSafeInteger(e.localTaxJpy))
  return '到店另付住宿税 '+e.localTaxJpy+' 日元，未折算进人民币';
 const nights=(Date.parse(t.checkOut)-Date.parse(t.checkIn))/86400000;
 const note=e.localTaxDisclosure==='excluded'?'住宿税另计':'住宿税待核';
 const tokyo=t.cityName==='东京'&&t.checkIn>='2025-09-01'&&t.checkOut<='2027-04-01';
 const osaka=t.cityName==='大阪'&&t.checkIn>='2025-09-01';
 if(!tokyo&&!osaka)return note+'，未计入';
 const bases=e.taxableNightlyJpy;
 if(e.localTaxDisclosure==='excluded'&&Array.isArray(bases)&&bases.length===nights&&
    bases.every(n=>Number.isSafeInteger(n)&&n>0)){
  const taxes=bases.map(n=>tokyo?(n<10000?0:n<15000?100:200):(n<5000?0:n<15000?200:n<20000?400:500));
  return '按逐晚日元计税房价计算住宿税 '+taxes.reduce((a,b)=>a+b,0)+' 日元，未折算进人民币';
 }
 return note+'，缺少逐晚日元计税房价，按当地税率每人 '+nights+' 晚最多 '+nights*(tokyo?200:500)+' 日元，未计入';
}
function verifiedFare(q){
 const e=q.provenance?.evidence,offer=e?.expandedOffer;
 return e?.internationalFare===true&&e.priceBasis==='expanded_tax_included'&&e.taxIncluded===true&&
  offer!=null&&offer.number===q.number&&offer.cabin==='economy'&&offer.adults===1&&offer.children===0&&
  offer.infants===0&&offer.currency==='CNY'&&offer.price===q.price&&offer.taxLabel==='含税价';
}
function hotelGeo(q,t){
 const area=world?.city(t?.cityName);
 if(area)return q.crs==='WGS84'&&world.within(area,q)?{lat:q.lat,lon:q.lon,locationSource:'携程境外酒店地图（近似位置）'}:{};
 const maps=typeof module==='object'&&module.exports?require('./domestic.js'):Domestic;
 const point=maps.hotelPoint(q);
 return point&&q.crs==='BD09'?{...point,locationSource:'携程酒店地图（百度坐标转换）'}:point||{};
}
function normalize(q,t,party){
 if(q.status!=='complete_quote'||q.type!==t.type)throw Error('记录尚未完成解析核验');
 if(q.provider!=='携程'||q.currency!=='CNY')throw Error('来源或币种不匹配');
 if(!q.party||['adults','children','rooms'].some(k=>q.party[k]!==party[k]))throw Error('人数或房间数不匹配');
 const basis=text(q.basis,'人数、房间及行李口径'),sourceUrl=new URL(text(q.sourceUrl,'来源链接',2000)),target=new URL(t.url);
 if(sourceUrl.protocol!=='https:'||sourceUrl.hostname!==target.hostname)throw Error('来源链接不匹配');
 const product=t.type==='hotel'&&sourceUrl.pathname==='/hotels/detail/';
 if(product){
  validateHotelCheckout(q,t,party,sourceUrl);
  if(!world.privateRoom(text(q.roomType,'房型')))throw Error('必须为独立客房');
 }else{
  if(t.type==='hotel')throw Error('酒店报价须来自本次实际结算页');
  if(sourceUrl.pathname!==target.pathname)throw Error('来源链接不匹配');
  for(const p of t.type==='flight'?['depdate']:['cityId','checkin','checkout'])if(sourceUrl.searchParams.get(p)!==target.searchParams.get(p))throw Error('来源链接的城市或日期不匹配');
 }
 const capturedAt=text(q.capturedAt,'采集时间');if(!Number.isFinite(Date.parse(capturedAt)))throw Error('采集时间无效');
 const provenance={provider:q.provider,sourceUrl:sourceUrl.href,capturedAt,basis,party:{...party},verification:'structural_fields_only',inventoryVerified:false};
 if(q.evidence)provenance.evidence=q.evidence;
 if(t.type==='flight'){
  if(q.from!==t.from||q.to!==t.to)throw Error('航班城市不匹配');
  const departure=time(q.departure),arrival=time(q.arrival);
  if(!datesMatch(t,q)||(!t.international&&arrival<=departure))throw Error('航班当地日期与出发、入住或返程要求不匹配');
  if(t.international){
   const ms=wall=>Date.parse(wall.replace(' ','T')+'Z');
   const elapsed=world.flightMinutes(t.fromName,t.toName,ms(departure),ms(arrival)),e=q.evidence;
   if(e?.internationalFare!==true||e.priceBasis!=='expanded_tax_included'||e.taxIncluded!==true||
      !(elapsed>0)||elapsed!==e.flightMinutes||sourceUrl.href!==target.href||q.connections!==0||q.price<=0||
      !/^(?:[A-Z][A-Z0-9]|[0-9][A-Z])\d{2,4}$/.test(q.number)||!text(e.originAirport,'起飞机场',80)||!text(e.destinationAirport,'到达机场',80))
    throw Error('境外航班的直飞时长、当地时刻或含税套餐无法核对');
   if(!verifiedFare({number:q.number,price:q.price,provenance})||party.adults!==1||party.children!==0)
    throw Error('缺少同航班已展开的单人经济舱含税价证据，请更新扩展重查');
   provenance.tax='included';
  }else{
   const e=q.evidence,f=e?.fees;
   if(e?.totalReconciled!==true||e.taxIncluded!==true||e.searchUrl!==target.href||
      e.checkoutUrl!=='https://flights.ctrip.com/itinerary/checkout/passenger'||!Array.isArray(f?.services)||
      !(money(f.adult)>0)||[f.adult,f.airport,f.fuel,...f.services.map(s=>s.price)].reduce((n,v)=>n+Math.round(money(v)*100),0)!==Math.round(money(q.price)*100))
    throw Error('未核齐成人票、已选服务、机建和燃油税');
   provenance.tax='included';
  }
  if(!Number.isInteger(q.connections)||q.connections<0||q.connections>2)throw Error('中转次数不完整');
  return {from:t.from,to:t.to,number:text(q.number,'航班号'),airline:text(q.airline,'航空公司'),departure,arrival,price:money(q.price),connections:q.connections,provenance};
 }
 if(q.city!==t.city||day(q.checkIn)!==t.checkIn||day(q.checkOut)!==t.checkOut)throw Error('酒店城市或入住退房日期不匹配');
 provenance.tax='included';
 provenance.priceUnit='stay_total';
 const geo=hotelGeo(q,t);
 return {...geo,city:t.city,hotel:text(q.hotel,'酒店标识'),name:text(q.name,'酒店全名'),roomType:text(q.roomType,'房型'),checkIn:q.checkIn,checkOut:q.checkOut,totalPrice:money(q.totalPrice),provenance};
}
// Store only public product identifiers and the observed amount for explicit manual review.
const discountLabels=['新人首单价','门店首单','白银贵宾价','黄金贵宾价','铂金贵宾价','钻石贵宾价','黑钻贵宾价'];
function hotelReviewCandidates(item,t,party){
 if(t.type!=='hotel'||item.task.url!==t.url||!Array.isArray(item.observations))return [];
 const candidates=new Map();
 for(const q of item.observations){
  if(q?.type!=='hotel'||q.status!=='unverified_observation'||q.priceBasis!=='checkout_payable'||q.provider!=='携程'||q.currency!=='CNY')continue;
  if(q.city!==t.city||q.checkIn!==t.checkIn||q.checkOut!==t.checkOut||q.evidence?.extraFees===true||q.displayedPrice!==q.totalPrice)continue;
  if(!/^\d{1,24}$/.test(q.hotel)||['adults','children','rooms'].some(k=>q.party?.[k]!==party[k]))continue;
  try{
   validateHotelCheckout(q,t,party,new URL(q.sourceUrl));
   const name=text(q.name,'酒店名称'),roomType=text(q.roomType,'房型');
   if(!world.privateRoom(roomType))continue;
   const capturedAt=new Date(text(q.capturedAt,'采集时间',64)).toISOString();
   const accountDiscounts=discountLabels.filter(label=>Array.isArray(q.evidence.accountDiscounts)&&q.evidence.accountDiscounts.includes(label));
   const row={...hotelGeo(q,t),city:t.city,checkIn:t.checkIn,checkOut:t.checkOut,hotel:String(q.hotel),name,roomType,totalPrice:q.totalPrice,capturedAt,accountDiscounts};
   // Older saved rows lack this evidence and remain available for manual review only.
   const taxPending=q.reviewReason==='已对账在线支付总额，但页面没有明确含税依据。';
   const discountPending=accountDiscounts.length>0 && q.reviewReason==='结算价含'+accountDiscounts.join('、')+'，请核对本人优惠资格和含税总额。';
   const e=q.evidence;
   if(e.onlinePayable!=null&&e.extraFees===false&&typeof e.localTaxPending==='boolean'){
    row.referenceTax=e.taxIncluded===true&&!e.localTaxPending?'included':'unknown';
    row.localTaxPending=!!t.international&&e.localTaxPending;
    row.localTaxNote=localTaxNote(t,e);
    if(e.localTaxBasis==='explicit_stay_cny'&&!e.localTaxPending&&e.localTaxDisclosure==='excluded'){
     row.localTaxCny=money(e.localTaxCny);
     row.onlinePayable=q.totalPrice;
     row.totalPrice=(Math.round(q.totalPrice*100)+Math.round(row.localTaxCny*100))/100;
    }
   }else if(t.international&&q.evidence.localTaxPending===true&&q.evidence.extraFees===false){
    row.referenceTax='unknown';row.localTaxPending=true;
   }else if(!t.international&&q.evidence.extraFees===false && (taxPending||discountPending))row.referenceTax=q.evidence.taxIncluded===true?'included':'unknown';
   candidates.set(JSON.stringify([row.hotel,roomType,row.totalPrice,accountDiscounts]),row);
   if(candidates.size===6)break;
  }catch{continue;}
 }
 return [...candidates.values()];
}
function sameStay(q,t){return t.type==='hotel'&&q.city===t.city&&q.checkIn===t.checkIn&&q.checkOut===t.checkOut;}
// Historical imports can carry display names or provider IDs. Never treat a
// retired source as a current quote, even when restoring a partially filled trip.
function archivedQuote(row){
 const retired=/^(?:飞猪(?:旅行)?|fliggy|flyai|去哪[儿兒]?(?:网|網|旅行)?|(?:qunar|booking|agoda)(?:\.com)?|缤客|繽客|安可达|安可達)$/i;
 return [row?.provider,row?.provenance?.provider].some(p=>typeof p==='string'&&retired.test(p.trim()));
}
function ctripCandidate(q){
 // Earlier releases emitted checkout observations without a provider field.
 return q && [q.provider,q.provenance?.provider].every(p=>p==null||p==='携程'||p==='ctrip');
}
function matchesTask(q,t){
 if(archivedQuote(q))return false;
 if(q.provenance?.userConfirmed!==true && q.provenance?.verification!=='structural_fields_only')return false;
 if(t.type==='flight')return q.from===t.from && q.to===t.to && datesMatch(t,q) && q.number && q.airline;
 return q.city===t.city && q.checkIn===t.checkIn && q.checkOut===t.checkOut && q.name;
}
function missingTasks(tasks,snapshot){
 return (tasks||[]).filter(t=>!(t.type==='flight'?snapshot.flights:snapshot.hotelStays||[]).some(q=>matchesTask(q,t)));
}
function ingest(request,results,previous){
 if(!request?.tasks?.length||!request.cities?.length)throw Error('查询上下文缺失，请重新查询');
 const party=request.party||{adults:1,children:0,rooms:1};
 const retry=Array.isArray(request.retryTasks);
 if(retry && (!request.signature || !previous?.automatic || previous.automaticSignature!==request.signature))throw Error('报价不属于当前行程，请重新查询');
 const retained=(rows,type)=>retry?(rows||[]).filter(q=>request.tasks.some(t=>t.type===type && matchesTask(q,t))):[];
 const flights=retained(previous?.flights,'flight'),hotelStays=retained(previous?.hotelStays,'hotel');
 const expected=new Map((retry?request.retryTasks:request.tasks).map(t=>[key(t),t])),seen=new Set(),issues=[],bases={};
 for(const [type,rows] of [['flight',flights],['hotel',hotelStays]]){
  for(const q of rows)if(q.provenance.verification==='structural_fields_only'){
   bases[q.provenance.evidence?.internationalFare?'internationalFlight':type]=q.provenance.basis;
  }
 }
 const reviewCandidates=retry?(previous.hotelCheckoutCandidates||[]).filter(q=>ctripCandidate(q)&&!request.retryTasks.some(t=>sameStay(q,t))):[];
 const ids=new Set([...flights,...hotelStays].map(q=>q.id));let nextId=ids.size+1;
 for(const item of results||[]){
  const t=item?.task&&expected.get(key(item.task));if(!t){issues.push('忽略不属于本次查询的记录');continue;}
  reviewCandidates.push(...hotelReviewCandidates(item,t,party));
  const quotes=Array.isArray(item.quotes)?item.quotes:[];
  if(!quotes.length){issues.push(label(t)+'：'+(typeof item.message==='string'?item.message:'尚无完整报价'));continue;}
  for(const q of quotes){try{
   const bucket=t.type==='flight'&&t.international?'internationalFlight':t.type;
   const normalized=normalize(q,t,party);if(t.type==='flight'&&bases[bucket]&&bases[bucket]!==normalized.provenance.basis)throw Error('同类报价口径不一致');
   const identity=JSON.stringify([key(t),normalized]);if(seen.has(identity))continue;seen.add(identity);bases[bucket]=normalized.provenance.basis;
   do{normalized.id='collected-'+t.type+'-'+nextId++;}while(ids.has(normalized.id));
   ids.add(normalized.id);(t.type==='flight'?flights:hotelStays).push(normalized);
  }catch(e){issues.push(label(t)+'：'+e.message);}}
 }
 const outstanding=missingTasks(request.tasks,{flights,hotelStays}),missing=outstanding.map(label);
 const previousNames=new Map((previous?.cities||[]).map(c=>[c.id,c.name]));
 const keep=new Set(request.cities.filter(c=>previousNames.get(c.id)===c.name).map(c=>c.id));
 const activities=previous?.mode==='imported'?(previous.activities||[]).filter(a=>keep.has(a.city)).map(a=>({...a})):[];
 const timestamps=[...flights,...hotelStays].map(x=>x.provenance.capturedAt).sort((a,b)=>Date.parse(a)-Date.parse(b));
 const snapshot={schema:1,mode:'imported',automatic:true,source:'携程页面采集（仅字段校验，未核实库存）',capturedAt:timestamps.at(-1)||new Date().toISOString(),currency:'CNY',timezone:world?.international(request.cities)?'city-local':'Asia/Shanghai',cities:world?world.markCities(request.cities.map(c=>({...c}))):request.cities.map(c=>({...c})),flights,hotels:[],hotelStays,activities};
 snapshot.hotelCheckoutCandidates=outstanding.flatMap(t=>reviewCandidates.filter(q=>sameStay(q,t)).slice(0,6));
 if([...flights,...hotelStays].some(q=>q.provenance.userConfirmed)){
  snapshot.manual=true;
  snapshot.source='携程页面采集与人工补录（未核实库存）';
 }
 return {ready:missing.length===0,missing,issues,snapshot,counts:{flights:flights.length,hotels:hotelStays.length}};
}
function missingFromSnapshot(tasks,snapshot){
 return missingTasks(tasks,snapshot).map(label);
}
function reviewMessage(tasks,snapshot){
 const missing=missingTasks(tasks,snapshot),rows=(snapshot.hotelCheckoutCandidates||[]).filter(ctripCandidate);
 if(!missing.length||!missing.every(t=>t.type==='hotel'&&rows.some(q=>sameStay(q,t))))return '';
 const count=rows.filter(q=>missing.some(t=>sameStay(q,t))).length;
 return '已取得 '+snapshot.flights.length+' 条航班报价。'+missing.map(t=>t.cityName).join('、')+'共有 '+count+' 笔整段住宿结算价待核对。'+(missingReferenceTasks(tasks,snapshot).length?'请逐站核对或重新采集。':'可按参考价生成，也可逐站核实税费及优惠资格后使用完整含税价。');
}
function referenceRows(t,snapshot){
 return (snapshot.hotelCheckoutCandidates||[]).filter(q=>ctripCandidate(q)&&sameStay(q,t)&&['unknown','included'].includes(q.referenceTax)&&(!t.international||world.privateRoom(q.roomType)&&typeof q.localTaxPending==='boolean'));
}
function missingReferenceTasks(tasks,snapshot){
 return missingTasks(tasks,snapshot).filter(t=>!referenceRows(t,snapshot).length);
}
function referenceStays(t,snapshot){
 const rows=referenceRows(t,snapshot),stays=[];
  for(const row of rows){
   const {hotel,name,roomType,checkIn,checkOut,totalPrice,city,capturedAt,accountDiscounts,referenceTax}=row;
   stays.push({...hotelGeo({...row,crs:'WGS84'},t),locationSource:row.locationSource,hotel,name,roomType,checkIn,checkOut,totalPrice,city,provenance:{provider:'携程',estimated:true,
    verification:'reconciled_checkout_estimate',priceUnit:'stay_total',tax:referenceTax,capturedAt,
    ...(row.localTaxPending?{localTaxPending:true,localTaxNote:row.localTaxNote}:{}),accountDiscounts,sourceUrl:t.url,
    basis:row.localTaxCny?'整段在线支付 ¥'+row.onlinePayable+' ＋ 到店住宿税 ¥'+row.localTaxCny:
     '单间整段在线支付金额，'+(row.localTaxNote||(referenceTax==='included'?'已含税，优惠资格待核对':'税费待核对'))}});
  }
 return stays;
}
function checkoutReference(tasks,snapshot){
 if(!snapshot?.automatic || !tasks?.length)throw Error('请先查询本次行程的携程报价。');
 const missing=missingTasks(tasks,snapshot),stays=[...snapshot.hotelStays];
 if(!missing.length)throw Error('完整报价已就绪，请用扩展自动报价生成。');
 for(const t of missing){
  const rows=referenceRows(t,snapshot);
  if(!rows.length)throw Error(label(t)+' 缺少可用于参考的结算报价，请重新采集。');
  stays.push(...referenceStays(t,snapshot));
 }
 return {...snapshot,estimated:true,checkoutReference:true,source:'携程机票及整段酒店结算参考价',hotelStays:stays};
}
// Completeness for the optimizer differs from completeness for retry. Keep
// the original ledger untouched so later retries only request uncovered tasks.
function dateCoverage({tasks,dateOptions},snapshot,allowReference=true){
 const byTask=tasks.map(t=>{
  const flight=t.type==='flight';
  const offers=(flight?snapshot.flights:snapshot.hotelStays||[]).filter(q=>matchesTask(q,t)||
   flight&&!archivedQuote(q)&&['rail','highspeed','bus'].includes(q.mode)&&q.provenance?.userConfirmed===true&&
   q.from===t.from&&q.to===t.to&&datesMatch(t,q));
  const rows=offers.length||flight||!allowReference?offers:referenceStays(t,snapshot);
  const cents=rows.reduce((min,q)=>Math.min(min,Math.round((flight?q.price+(q.outFare||0)+(q.inFare||0):q.totalPrice)*100)),Infinity);
  return {rows,cents,reference:!offers.length&&rows.length>0};
 });
 const selected=new Set(),options=[],days=new Map();
 for(const o of dateOptions){
  const first=tasks[o.taskIndexes[0]],last=tasks[o.taskIndexes.at(-1)];
  if(!days.has(first.date))days.set(first.date,{date:first.date,total:0,covered:0});
  const day=days.get(first.date);
  day.total++;
  if(!o.taskIndexes.every(i=>Number.isFinite(byTask[i].cents)))continue;
  day.covered++;
  const cents=o.taskIndexes.reduce((sum,i)=>sum+byTask[i].cents,0);
  if(day.cents===undefined||cents<day.cents){
   day.cents=cents;day.returnDate=last.date;
   day.reference=o.taskIndexes.some(i=>byTask[i].reference);
   day.nights=o.route.map(id=>o.nights[id]);
  }
  options.push(o);
  for(const i of o.taskIndexes)selected.add(i);
 }
 const flights=[],hotelStays=[];
 let checkoutReference=false;
 for(const i of selected){
  const {rows,reference}=byTask[i];
  if(reference)checkoutReference=true;
  (tasks[i].type==='flight'?flights:hotelStays).push(...rows);
 }
 const internationalFare=flights.some(q=>q.provenance?.evidence?.internationalFare);
 const ground=flights.some(q=>['rail','highspeed','bus'].includes(q.mode));
 const farePending=flights.some(q=>q.provenance?.estimated||q.provenance?.evidence?.internationalFare&&!verifiedFare(q));
 const source=[internationalFare?(farePending?'境外机票参考价':'境外直飞含税套餐'):ground?'交通与住宿报价':'携程机酒报价',
  ground?'已核对城际车票':'',checkoutReference?'含整段住宿结算参考价':'',snapshot.manual?'含人工补录':'',
  '完整日期组合'].filter(Boolean).join(' · ');
 const pricing=options.length?{...snapshot,flights,hotels:[],hotelStays,hotelCheckoutCandidates:[],
  automaticTasks:tasks.filter((_,i)=>selected.has(i)),automaticMissing:[],automaticReady:!checkoutReference,
  estimated:checkoutReference||farePending,checkoutReference,internationalFare,source}:null;
 return {days:[...days.values()],options,pricing,missing:byTask.filter(r=>!r.rows.length).length};
}
const api={verifiedFare,localTaxNote,archivedQuote,ctripCandidate,ingest,dateCoverage,referenceStays,missingTasks,missingFromSnapshot,reviewMessage,checkoutReference,missingReferenceTasks};if(typeof module==='object'&&module.exports)module.exports=api;else root.TravelQuoteIngest=api;
})(globalThis);
