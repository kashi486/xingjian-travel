'use strict';
// All prices in the demo are synthetic. Optimization always uses a fixed snapshot.
const TravelGA=(()=>{
 const world=typeof module==='object'&&module.exports?require('./international.js'):TravelWorld;
 const journey=typeof module==='object'?require('./journey'):TravelJourney;
 const DAY=86400000, H=3600000;
 const stamp=(date,hour)=>Date.parse(date+'T00:00:00Z')+hour*H;
 const date=t=>new Date(t).toISOString().slice(0,10);
 const clock=t=>new Date(t).toISOString().slice(0,16).replace('T',' ');
 function demo(cityList=null,startDate="2027-02-01"){
  const cities=cityList||[{id:'HOME',name:'上海',x:12,y:60},{id:'A',name:'杭州',x:40,y:20},{id:'B',name:'成都',x:80,y:40}];
  const flights=[],hotels=[];
  for(let day=0;day<63;day++){
   const d=date(stamp(startDate,0)+day*DAY);
   for(let i=0;i<cities.length;i++)for(let j=0;j<cities.length;j++)if(i!==j){
    const duration=2+(i+j)%2;
    const standardFare=260+(day*79+i*97+j*53+113)%760;
    [6,11,15,20,12].forEach((hour,k)=>{
     const express=k===4;
     flights.push({id:`F-${day}-${i}-${j}-${k}`,from:cities[i].id,to:cities[j].id,
      departure:clock(stamp(d,hour)),arrival:clock(stamp(d,hour+duration-(express?0.5:0))),
      price:express?standardFare+170+(i+j)*15:260+(day*79+i*97+j*53+k*113)%760,connections:k===2?1:0});
    });
   }
   for(let i=1;i<cities.length;i++)for(let level=0;level<2;level++)hotels.push({city:cities[i].id,hotel:'H'+level,name:level?'舒适型酒店':'标准型酒店',date:d,price:180+(day*31+i*43)%240+level*140});
  }
  return {schema:1,mode:'demo',source:'内置合成演示数据，不是真实航班或酒店报价',capturedAt:'2026-11-23',currency:'CNY',timezone:'Asia/Shanghai',cities,flights,hotels,activities:[]};
 }
 function validate(s){
  if(!s||!Array.isArray(s.cities)||s.cities.length<2||s.cities.length>9)throw Error('快照需包含2—9座城市（含出发地）');
  if(s.schema!==1||s.currency!=='CNY')throw Error('请使用 schema=1 和人民币 CNY 报价');
  const international=world.international(s.cities);
  if(international&&s.mode==='demo')throw Error('境外行程请使用实际报价，不能套用国内示例价格。');
  if(s.timezone!==(international?'city-local':'Asia/Shanghai')||s.cities.some(c=>
   (international||c.timezone!=null)&&c.timezone!==world.zone(c.name)||
   !world.city(c.name)&&(c.iso&&c.iso!=='CN'||c.countryId&&String(c.countryId)!=='1')))
   throw Error('请核对快照的城市和时区。境外行程用 city-local，每座城市填写目录中对应的 IANA 时区，航班按起降城市当地时间填写。');
  if(!s.source||!s.capturedAt||!['demo','imported'].includes(s.mode))throw Error('请提供来源、采集时间和 mode（demo 或 imported）');
  const ids=s.cities.map(c=>c.id);if(new Set(ids).size!==ids.length)throw Error('城市编号不能重复');
  if(s.cities.some(c=>!c.name||typeof c.id!=='string'||!Number.isFinite(c.x)||!Number.isFinite(c.y)))throw Error('城市需有 id、name 和示意坐标 x/y');
  if(!Array.isArray(s.flights)||!Array.isArray(s.hotels)||s.flights.length>50000||s.hotels.length>50000)throw Error('航班、酒店数组缺失或过大');
  if(s.activities!==undefined&&(!Array.isArray(s.activities)||s.activities.length>50000))throw Error('旧活动费用数组无效或过大');
  for(const rows of [s.flights,s.hotels,s.hotelStays,s.activities]){
   if(Array.isArray(rows)&&rows.some(q=>q.currency!=null&&q.currency!=='CNY'||q.provenance?.currency!=null&&q.provenance.currency!=='CNY'))
    throw Error('所有报价均须为人民币 CNY，不能把其他币种直接计入预算。');
  }
  const names=Object.fromEntries(s.cities.map(c=>[c.id,c.name]));
  const utcWall=x=>Date.parse(x.replace(' ','T')+'Z');
  const validElapsed=f=>{
   const minutes=world.flightMinutes(names[f.from],names[f.to],utcWall(f.departure),utcWall(f.arrival));
   const e=f.provenance?.evidence;
   return minutes>0&&(!e?.internationalFare||minutes===e.flightMinutes);
  };
  const validTime=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(x)&&Number.isFinite(utcWall(x))&&clock(utcWall(x))===x;
  const money=x=>Number.isFinite(x)&&x>=0;
  const optionalText=x=>x===undefined||x===null||typeof x==='string'&&x.length<=300;
  if(s.flights.some(f=>!optionalText(f.number)||!optionalText(f.airline)))throw Error('航班号、航空公司必须是文本且不超过300字');
  if(s.hotels.some(h=>!optionalText(h.roomType))||(Array.isArray(s.hotelStays)&&s.hotelStays.some(h=>!optionalText(h.roomType))))throw Error('酒店房型必须是文本且不超过300字');
  if(s.flights.some(f=>!ids.includes(f.from)||!ids.includes(f.to)||f.from===f.to||!validTime(f.departure)||!validTime(f.arrival)||!validElapsed(f)||!money(f.price)||!Number.isInteger(f.connections)||f.connections<0))throw Error('航班字段无效：检查起降城市、当地日期、夏令时、总价和中转次数');
  s.flights.forEach(journey.validate);
  if(s.hotels.some(h=>!ids.includes(h.city)||!h.hotel||!h.name||!/^\d{4}-\d\d-\d\d$/.test(h.date)||!money(h.price)))throw Error('酒店字段无效');
  if(s.hotelStays!==undefined&&(!Array.isArray(s.hotelStays)||s.hotelStays.some(h=>!ids.includes(h.city)||!h.hotel||!h.name||!/^\d{4}-\d\d-\d\d$/.test(h.checkIn)||!/^\d{4}-\d\d-\d\d$/.test(h.checkOut)||h.checkOut<=h.checkIn||!money(h.totalPrice))))throw Error('整段酒店报价无效');
  const keys=s.hotels.map(h=>[h.city,h.hotel,h.date].join('|'));if(new Set(keys).size!==keys.length)throw Error('同一酒店同一晚只能有一个可比报价');
  if((s.activities||[]).some(a=>!ids.includes(a.city)||!a.name||!money(a.price)))throw Error('活动字段无效');
  return s;
 }
 function rng(seed){let a=seed>>>0;return ()=>{a+=0x6D2B79F5;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};}
 const moneySum=(...values)=>values.reduce((sum,value)=>sum+Math.round(value*100),0)/100;
 // Keep the CNY checkout ledger separate from any FX-based lodging-tax
 // allowance. Use the latter in every budget comparison, once per stay.
 function lodgingReserve(p){
  if(p?.verification!=='reconciled_checkout_estimate'||p.provider!=='携程'||p.localTaxPending!==true)return 0;
  const q=p.taxCharge;
  if(q?.reserveCny==null)return 0;
  if(!['stated','tariff','range'].includes(q.mode)||!Number.isSafeInteger(q.maxJpy)||q.maxJpy<=0||
   !Number.isSafeInteger(q.fx?.yen)||q.fx.yen<=0||!Number.isFinite(q.fx.cny)||q.fx.cny<=0||
   !Number.isFinite(q.reserveCny)||q.reserveCny<=0||Math.ceil(q.maxJpy*Math.round(q.fx.cny*100)/q.fx.yen)/100!==q.reserveCny)
   throw Error('住宿税预留与携程折算依据不符，请重新查价');
  return q.reserveCny;
 }
 function legacyLocalSpend(snapshot,city){
  return moneySum(...(snapshot.activities||[]).filter(row=>row.city===city).map(row=>row.price));
 }
 // Transfers and rest consume real hours. Curfews and hotel dates use local
 // clocks, which may jump while the traveller is on the way or asleep.
 function afterHours(name,wall,hours){
  if(!world.city(name))return wall+hours*H;
  const t=world.instant(name,wall)+hours*H;
  return world.localStamp(name,t).getTime();
 }
 // Decode the same hotel gene for a flight's destination and for the stay.
 // Arrival on another local date can change both availability and price order.
 function hotelOptions(s,cache,target,at,nights){
  const checkIn=date(at),checkOut=date(at+nights*DAY);
  const key=JSON.stringify([target,checkIn,nights]);
  const cached=cache?.hotels.get(key);
  if(cached)return cached;
  const ids=[...new Set(s.hotels.filter(h=>h.city===target).map(h=>h.hotel))];
  const nightly=ids.map(id=>{
   const entries=Array.from({length:nights},(_,d)=>s.hotels.find(h=>h.city===target&&h.hotel===id&&h.date===date(at+d*DAY)));
   if(!entries.every(h=>h&&(h.roomType??null)===(entries[0]?.roomType??null)))return null;
   const {name,roomType,lat,lon}=entries[0];
   return {id,name,roomType:roomType??null,price:moneySum(...entries.map(h=>h.price)),lat,lon};
  }).filter(Boolean);
  const stays=(s.hotelStays||[]).filter(h=>h.city===target&&h.checkIn===checkIn&&h.checkOut===checkOut)
   .map(h=>({id:h.hotel,name:h.name,roomType:h.roomType??null,price:h.totalPrice,taxBudget:lodgingReserve(h.provenance),provenance:h.provenance,lat:h.lat,lon:h.lon}));
  const options=nightly.concat(stays).sort((a,b)=>moneySum(a.price,a.taxBudget||0)-moneySum(b.price,b.taxBudget||0));
  cache?.hotels.set(key,options);
  return options;
 }
 function endpoint(hotel){
  if(!hotel)return ['@home'];
  const {id,lon,lat}=hotel;
  return Number.isFinite(lon)&&Number.isFinite(lat)?
   [id+'@'+lon.toFixed(6)+','+lat.toFixed(6),String(id)]:[String(id)];
 }
 function transfer(table,keys,ground){
  for(const key of keys){
   if(!table||!Object.hasOwn(table,key))continue;
   const route=table[key];
   if(route?.unavailable)return null;
   if(Number.isFinite(route?.minutes)&&route.minutes>=0)return route;
  }
  return {source:'manual',minutes:ground*60};
 }
 // Prices and schedules are fixed during a search. Keep the original quote
 // index for transfers and the local arrival day for decoding the hotel gene.
 function scheduleFor(s,cache,current,target,departDate,abroad,connections){
  const key=JSON.stringify([current,target,departDate,connections]);
  const cached=cache?.flights.get(key);
  if(cached)return cached;
  const flights=[],arrivals=new Map();
  for(let i=0;i<s.flights.length;i++){
   const f=s.flights[i];
   if(f.from!==current||f.to!==target||f.departure.slice(0,10)!==departDate||
      (!abroad&&!journey.ground(f)&&f.arrival.slice(0,10)!==departDate)||f.connections>connections)continue;
   const dep=Date.parse(f.departure.replace(' ','T')+'Z'),arr=Date.parse(f.arrival.replace(' ','T')+'Z');
   const day=f.arrival.slice(0,10);
   if(!arrivals.has(day))arrivals.set(day,arrivals.size);
   flights.push({i,dep,arr,day});
  }
  flights.sort((a,b)=>s.flights[a.i].price-s.flights[b.i].price||a.dep-b.dep);
  const schedule={flights,arrivals,windows:new Map()};
  cache?.flights.set(key,schedule);
  return schedule;
 }
 function evaluate(g,s,c,cache){
  const lookup=Object.fromEntries(s.cities.map(x=>[x.id,x]));
  const transfers=c.airportTransfers;
  const option=c.dateOptions?.[g.dateIndex];
  if(transfers&&!cache)cache={flights:new Map(),hotels:new Map()};
  let originHotel=null;
  let now=stamp(c.start,g.offset*24),current=c.home,cost=0,transport=0,playTotal=0;
  const legs=[],stays=[],reasons=[];let lodging=0,lodgingTaxBudget=0,air=0,extraCost=0,expectedLocalSpend=0,maxBudgetUtilization=0;
  const welcomeOffers=new Set();let party;
  function checkOffer(p){
   if(p?.party){
    const {adults,children,rooms}=p.party;
    if(party&&(adults!==party.adults||children!==party.children||rooms!=null&&party.rooms!=null&&rooms!==party.rooms))reasons.push('城际票和住宿的出行人数或房间数不同');
    party={adults,children,rooms:rooms??party?.rooms};
   }
   if(!p?.accountDiscounts?.includes('新人首单价'))return;
   const key=p.provider||'携程';
   if(welcomeOffers.has(key))reasons.push('同一次行程不能重复使用新人首单价，请核对不含首单优惠的总额或更换产品。');
   welcomeOffers.add(key);
  }
  function fail(message){return {feasible:false,reasons:[...reasons,message],violation:100+reasons.length,legs,stays,cost,transport};}
  if(c.dateOptions&&(!option||option.offset!==g.offset||option.route.some((id,i)=>g.route[i]!==id||option.nights[id]!==g.nights[id])))return fail('日期和住宿组合不匹配');
  for(let leg=0;leg<=g.route.length;leg++){
   const target=leg<g.route.length?g.route[leg]:c.home;
   const fromName=lookup[current].name,toName=lookup[target].name;
   const abroad=!!(world.city(fromName)||world.city(toName));
   const departDate=date(now), earliest=leg===0?stamp(departDate,c.homeLeave??c.leave):now;
   const latestHour=target===c.home?(c.homeArrive??c.arrive):c.arrive;
   const schedule=scheduleFor(s,cache,current,target,departDate,abroad,c.connections);
   const origin=transfers?endpoint(originHotel):null;
   const destinations=transfers?[...schedule.arrivals.keys()].map(day=>{
    if(target===c.home)return endpoint(null);
    const options=hotelOptions(s,cache,target,stamp(day,0),g.nights[target]);
    return options.length?endpoint(options[g.hotel[target]%options.length]):null;
   }):null;
   // Separate windows for each actual pair of endpoints, not for each of
   // the many integer genes that can select the same pair.
   const expectedDay=option?.arrivalDates[target];
   const windowKey=JSON.stringify([earliest,latestHour,origin,destinations,expectedDay]);
   let group=schedule.windows.get(windowKey);
   if(!group){
    group={candidates:[]};
    for(const {i,dep,arr,day} of schedule.flights){
     let out=c.ground,inbound=c.ground,rides;
     const trip=s.flights[i],surface=journey.ground(trip);
     if(expectedDay&&day!==expectedDay)continue;
     const leadMinutes=surface?trip.leadMinutes:c.buffer*60;
     const exitMinutes=journey.exit(c,trip,fromName,toName);
     if(surface){
      out=trip.outMinutes/60;inbound=trip.inMinutes/60;
      rides={outTransfer:{minutes:trip.outMinutes,source:'station',detail:trip.originStation},inTransfer:{minutes:trip.inMinutes,source:'station',detail:trip.destinationStation}};
     }else if(transfers){
      const destination=destinations[schedule.arrivals.get(day)];
      if(!destination){group.noHotel=true;continue;}
      const table=transfers.byFlight?.[i];
      const outTransfer=transfer(table?.out,origin,c.ground);
      const inTransfer=transfer(table?.in,destination,c.ground);
      if(!outTransfer||!inTransfer){group.unavailable=true;continue;}
      out=outTransfer.minutes/60;inbound=inTransfer.minutes/60;
      rides={outTransfer,inTransfer};
     }
     const leave=afterHours(fromName,dep,-(out+leadMinutes/60)),reach=afterHours(toName,arr,inbound+exitMinutes/60);
     if(!Number.isFinite(leave)||!Number.isFinite(reach))continue;
     if(!surface&&c.journey&&(c.journey.first||c.journey.last)){
      const startRide=afterHours(toName,arr,exitMinutes/60);
      if((out>0&&!journey.windowOK(c.journey,leave))||(inbound>0&&!journey.windowOK(c.journey,startRide))){group.serviceWindow=true;continue;}
     }
     if(!(leave>=earliest&&reach<=stamp(day,latestHour)))continue;
     if(abroad||transfers||surface||c.journey){
      if(target===c.home){
       if(reach>stamp(c.end,24))continue;
      }else{
       const rule=c.cities[target];
       if(date(reach)!==day||rule.arrivalDate&&
          (day<rule.arrivalDate||reach>=stamp(rule.arrivalDate,24*(rule.flex+1))))continue;
      }
     }
     group.candidates.push({...trip,dep,arr,leave,reach,...rides,leadMinutes,exitMinutes});
    }
    schedule.windows.set(windowKey,group);
   }
   const {candidates}=group;
   if(!candidates.length){
    if(group.serviceWindow)return fail(`${fromName}→${toName} ${departDate}：机场接驳出发时间不在设定的首末班范围内`);
    if(group.unavailable)return fail(`${fromName}→${toName} ${departDate}：机场接驳不可达或时间无法衔接`);
    if(group.noHotel)return fail(`${toName}：没有覆盖全部住宿夜晚的同一家酒店报价`);
    return fail(`${fromName}→${toName} ${departDate}：无符合条件的航班或车次。最早 ${clock(earliest).slice(11)} ${leg===0?'离家':'离店'}，最晚 ${String(latestHour).padStart(2,'0')}:00 ${target===c.home?'到家':'到店'}，请核对接驳、提前到站和出站时间。`);
   }
   const f=candidates[g.flight[leg]%candidates.length];
   const {leave,reach}=f;
   checkOffer(f.provenance);
   const flightMinutes=world.flightMinutes(fromName,toName,f.dep,f.arr);
   const doorHours=f.outTransfer?(flightMinutes+f.outTransfer.minutes+f.inTransfer.minutes+f.leadMinutes+f.exitMinutes)/60:
    abroad?(flightMinutes+f.exitMinutes)/60+2*c.ground+c.buffer:(reach-leave)/H;
   const localTimes=abroad?{
    departureZone:world.zone(fromName),arrivalZone:world.zone(toName),
    flightMinutes
   }:{};
   const charges=journey.charge(c,f,f.outTransfer,f.inTransfer);
   extraCost=moneySum(extraCost,charges.total);
   transport+=doorHours;cost=moneySum(cost,f.price,charges.total);air=moneySum(air,f.price);
   legs.push({...f,charges,optionCount:candidates.length,leave:clock(leave),reach:clock(reach),doorHours,...localTimes});
   if(target===c.home){now=reach;break;}
   const rule=c.cities[target], nights=g.nights[target],endDate=date(reach+nights*DAY);
   if(rule.arrivalDate){
    const planned=stamp(rule.arrivalDate,0),delta=(stamp(date(reach),0)-planned)/DAY;
    if(delta<0||delta>rule.flex)return fail(`${lookup[target].name}：到达日期超出本站计划及可推迟范围`);
    if(!option&&endDate!==date(stamp(rule.departureDate,0)+delta*DAY))return fail(`${lookup[target].name}：住宿晚数与本站离开日期不一致`);
   }
   const roomAccess=Math.max(reach,stamp(date(reach),15));
   const lastSleep=Math.max(stamp(date(reach+(nights-1)*DAY),23),roomAccess);
   const ready=Math.max(stamp(endDate,c.leave),afterHours(toName,lastSleep,c.rest));
   if(!Number.isFinite(ready)||date(ready)!==endDate)return fail(`${lookup[target].name}：休息时间不足以衔接离店日期，请核对当地时刻`);
   const options=hotelOptions(s,cache,target,reach,nights);
   if(!options.length)return fail(`${lookup[target].name}：没有覆盖全部住宿夜晚的同一家酒店报价`);
   const hotel=options[g.hotel[target]%options.length];
   originHotel=hotel;
   const local=rule.expectedLocalSpend===undefined?legacyLocalSpend(s,target):rule.expectedLocalSpend;
   checkOffer(hotel.provenance);
   const taxBudget=hotel.taxBudget||0;
   const stationCost=moneySum(f.price,hotel.price,taxBudget,local,charges.total);
   lodgingTaxBudget=moneySum(lodgingTaxBudget,taxBudget);
   const budgetUtilization=rule.budget===undefined?null:stationCost/rule.budget;
   lodging=moneySum(lodging,hotel.price);
   expectedLocalSpend=moneySum(expectedLocalSpend,local);
   cost=moneySum(cost,hotel.price,taxBudget,local);
   if(budgetUtilization!==null){
    maxBudgetUtilization=Math.max(maxBudgetUtilization,budgetUtilization);
    if(stationCost>rule.budget)reasons.push(`${lookup[target].name}：本站预计 ¥${stationCost}，超过本站预算上限 ¥${rule.budget}`);
   }
   stays.push({optionCount:options.length,taxBudget,stationCost,inboundAirfare:f.price,expectedLocalSpend:local,budget:rule.budget??null,budgetUtilization,
    city:target,name:lookup[target].name,nights,arrival:reach,ready,hotel:hotel.name,roomType:hotel.roomType??null,
    hotelProvenance:hotel.provenance??null,hotelPrice:hotel.price,hotelId:hotel.id??null,hotelLat:Number.isFinite(hotel.lat)?hotel.lat:null,hotelLon:Number.isFinite(hotel.lon)?hotel.lon:null,minPlay:rule.play});
   current=target;now=ready;
  }
  // Apply the same hotel hours to free time and daily sightseeing.
  const playStart=Math.max(9,c.leave),playEnd=Math.min(20,c.arrive);
  for(let i=0;i<stays.length;i++){
   const st=stays[i],leave=Date.parse(legs[i+1].leave.replace(' ','T')+'Z');let hours=0;
   if(world.city(st.name)||playStart>9||playEnd<20)st.playWindows=[];
   for(let d=stamp(date(st.arrival),0);d<=leave;d+=DAY){
    const firstDay=stamp(date(st.arrival),0);
    const sleep=Math.max(d-H,d===firstDay+DAY?Math.max(st.arrival,firstDay+15*H):0);
    const restEnd=d>firstDay?afterHours(st.name,sleep,c.rest):st.arrival;
    if(!Number.isFinite(restEnd))return fail(st.name+'：休息时间落在当地时钟切换时段，请调整时间。');
    const start=Math.max(st.arrival,d+playStart*H,restEnd), end=Math.min(leave,d+playEnd*H);
    if(st.playWindows){
     const hi=Math.floor(end/60000)*60000,lo=Math.min(Math.ceil(start/60000)*60000,hi);
     st.playWindows.push({date:date(d),start:clock(lo).slice(11),end:clock(hi).slice(11)});
    }
    hours+=Math.max(0,end-start)/H;
   }
   st.play=hours;st.checkIn=date(st.arrival);st.checkOut=date(leave);playTotal+=hours;
   if(hours<st.minPlay)reasons.push(`${st.name}可游玩时间 ${hours.toFixed(1)}h，少于要求 ${st.minPlay}h`);
  }
  if(now>stamp(c.end,24))reasons.push('超出假期最晚返回时间');
  if(cost>c.budget)reasons.push('超过总预算');
  return {feasible:!reasons.length,reasons,violation:reasons.length,cost,extraCost,transport,playTotal,air,lodging,lodgingTaxBudget,expectedLocalSpend,maxBudgetUtilization,legs,stays,returnTime:clock(now)};
 }
 const objectives=['cost','transport','maxBudgetUtilization'];
 const dominates=(a,b)=>a.feasible!==b.feasible?a.feasible:!a.feasible?a.violation<b.violation:
  objectives.every(key=>a[key]<=b[key])&&objectives.some(key=>a[key]<b[key]);
 function rank(pop){
  const remaining=new Set(pop.map((_,i)=>i)),fronts=[];
  while(remaining.size){const front=[...remaining].filter(i=>![...remaining].some(j=>i!==j&&dominates(pop[j].v,pop[i].v)));front.forEach(i=>remaining.delete(i));fronts.push(front);}
  fronts.forEach((front,r)=>{front.forEach(i=>{pop[i].rank=r;pop[i].crowd=0;});for(const key of objectives){
   const order=front.slice().sort((i,j)=>pop[i].v[key]-pop[j].v[key]);if(!order.length)continue;
   const range=pop[order.at(-1)].v[key]-pop[order[0]].v[key];if(!range)continue;
   pop[order[0]].crowd=pop[order.at(-1)].crowd=Infinity;
   for(let k=1;k<order.length-1;k++)pop[order[k]].crowd+=(pop[order[k+1]].v[key]-pop[order[k-1]].v[key])/range;
  }});return pop.sort((a,b)=>a.rank-b.rank||b.crowd-a.crowd);
 }
 function checkConfig(s,c){
  journey.check(c.journey);
  if(c.homeLeave!=null&&(!Number.isInteger(c.homeLeave)||c.homeLeave<0||c.homeLeave>23))throw Error('首日最早离家时间应为 0–23 的整数');
  if(c.homeArrive!=null&&(!Number.isInteger(c.homeArrive)||c.homeArrive<1||c.homeArrive>24))throw Error('末日最晚到家时间应为 1–24 的整数');
  validate(s);const ids=Object.keys(c.cities);if(!ids.length||ids.includes(c.home)||!s.cities.some(x=>x.id===c.home)||ids.some(id=>!s.cities.some(x=>x.id===id)))throw Error('请选择有效且不同于出发地的目的地');
  if(c.end<c.start||!Number.isFinite(stamp(c.start,0))||!Number.isFinite(stamp(c.end,0))||stamp(c.end,0)-stamp(c.start,0)>60*DAY)throw Error('假期需为有效日期且不超过60天');
  for(const r of Object.values(c.cities)){
   if(r.expectedLocalSpend!==undefined&&(!Number.isFinite(r.expectedLocalSpend)||r.expectedLocalSpend<0))throw Error('预计当地支出必须为非负金额');
   if(r.budget!==undefined&&(!Number.isFinite(r.budget)||r.budget<=0))throw Error('本站预算上限必须为正数');
  }
  for(const r of Object.values(c.cities))if(r.arrivalDate&&(!Number.isFinite(stamp(r.arrivalDate,0))||!Number.isFinite(stamp(r.departureDate,0))||r.departureDate<=r.arrivalDate||!Number.isInteger(r.flex)||r.flex<0||r.flex>7||!Number.isFinite(r.budget)||r.budget<=0))throw Error('请检查各城市的到达/离开日期、预算及0—7天推迟范围');
  for(const r of Object.values(c.cities))if(!Number.isInteger(r.min)||!Number.isInteger(r.max)||r.min<1||r.max<r.min||r.max>14||!Number.isFinite(r.play)||r.play<0)throw Error('住宿范围需为1—14晚，最低游玩时间不得为负');
  if(![c.leave,c.arrive,c.rest,c.ground,c.buffer,c.budget,c.connections,c.population,c.generations,c.seed,c.flex].every(Number.isFinite)||c.budget<=0||c.leave<0||c.leave>23||c.arrive<1||c.arrive>24||c.rest<0||c.rest>24||c.ground<0||c.buffer<0||![0,1,2].includes(c.connections)||!Number.isInteger(c.flex)||c.flex<0||c.flex>7||!Number.isInteger(c.population)||c.population<10||c.population>100||!Number.isInteger(c.generations)||c.generations<1||c.generations>150)throw Error('请检查时间、预算和算法参数范围');
  return c;
 }
 // Date genes are atomic. A mutation may select another priced itinerary,
 // never an arbitrary mix of nights and flights from two different searches.
 function setDate(g,c,index){
  if(!c.dateOptions)return g;
  const o=c.dateOptions[index];
  return Object.assign(g,{dateIndex:index,route:o.route.slice(),offset:o.offset,nights:{...o.nights}});
 }
 async function optimize(s,c,progress=()=>{},score=evaluate){
  checkConfig(s,c);const ids=Object.keys(c.cities);
  const random=rng(c.seed),int=n=>Math.floor(random()*n),shuffle=a=>{a=a.slice();for(let i=a.length-1;i;i--){const j=int(i+1);[a[i],a[j]]=[a[j],a[i]];}return a;};
  const make=()=>({route:shuffle(ids),nights:Object.fromEntries(ids.map(id=>[id,c.cities[id].min+int(c.cities[id].max-c.cities[id].min+1)])),hotel:Object.fromEntries(ids.map(id=>[id,int(100)])),flight:Array.from({length:ids.length+1},()=>int(100)),offset:int(c.flex+1)});
  let evaluations=0;const cache=new Map(),assess=g=>{if(c.dateOptions)setDate(g,c,g.dateIndex??int(c.dateOptions.length));const k=JSON.stringify(g);if(!cache.has(k)){cache.set(k,score(g,s,c));evaluations++;}return {g,v:cache.get(k)};};
  const single=(a,b)=>Number(b.v.feasible)-Number(a.v.feasible)||(!a.v.feasible?a.v.violation-b.v.violation:0)||a.v.cost-b.v.cost;
  const sort=p=>c.mode!=='single'?rank(p):p.sort(single);
  let pop=sort(Array.from({length:c.population},(_,i)=>assess(c.dateOptions?setDate(make(),c,i%c.dateOptions.length):make()))),archive=[],history=[];
  function record(gen){
   const unique=new Map();
   for(const p of [...archive,...pop]){
    if(!p.v.feasible)continue;
    const key=objectives.map(axis=>p.v[axis]).join('|');
    if(!unique.has(key))unique.set(key,{g:p.g,v:p.v});
   }
   archive=sort([...unique.values()]);
   archive=c.mode!=='single'?archive.filter(p=>p.rank===0).slice(0,160):archive.slice(0,30);
   const feasible=pop.filter(p=>p.v.feasible);history.push({generation:gen,best:archive.length?Math.min(...archive.map(p=>p.v.cost)):null,feasible:feasible.length});
  }
  record(0);
  for(let gen=1;gen<=c.generations;gen++){
   const children=[];const select=()=>{const a=pop[int(pop.length)],b=pop[int(pop.length)];return c.mode!=='single'?(a.rank<b.rank||a.rank===b.rank&&a.crowd>b.crowd?a:b):(single(a,b)<=0?a:b);};
   while(children.length<c.population){
    const a=select().g,b=select().g;let g=JSON.parse(JSON.stringify(a));
    if(random()<.85){const cut=int(ids.length)+1;g.route=a.route.slice(0,cut).concat(b.route.filter(id=>!a.route.slice(0,cut).includes(id)));for(const id of ids)if(random()<.5){g.nights[id]=b.nights[id];g.hotel[id]=b.hotel[id];}g.flight=g.flight.map((x,i)=>random()<.5?x:b.flight[i]);if(random()<.5)g.offset=b.offset;}
    if(random()<.4){const i=int(ids.length),j=int(ids.length);[g.route[i],g.route[j]]=[g.route[j],g.route[i]];}
    if(random()<.4){const id=ids[int(ids.length)],r=c.cities[id];g.nights[id]=r.min+int(r.max-r.min+1);}
    if(random()<.4)g.flight[int(g.flight.length)]=int(100);
    if(random()<.2)g.hotel[ids[int(ids.length)]]=int(100);
    if(random()<.2)g.offset=int(c.flex+1);
    if(c.dateOptions)g.dateIndex=random()<.25?int(c.dateOptions.length):random()<.5?a.dateIndex:b.dateIndex;
    children.push(assess(g));
   }
   pop=sort([...pop,...children]).slice(0,c.population);record(gen);
   if(gen%5===0){progress(gen/c.generations);await new Promise(r=>setTimeout(r,0));}
  }
  const plans=archive.sort((a,b)=>a.v.cost-b.v.cost||a.v.transport-b.v.transport||a.v.maxBudgetUtilization-b.v.maxBudgetUtilization);
  return {plans,history,evaluations,diagnostics:pop[0].v.reasons,config:c,source:s.source,capturedAt:s.capturedAt,seed:c.seed};
 }
 return {journey,setDate,demo,validate,checkConfig,optimize,evaluate,legacyLocalSpend,rng};
})();
if(typeof module!=='undefined')module.exports=TravelGA;
