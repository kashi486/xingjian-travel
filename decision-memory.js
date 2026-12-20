'use strict';
// Reorder feasible plans only. Nothing below supplies price quotes to the optimizer.
(function(root){
 const criteria=[
  ['cost','少花钱',100],['travel','少赶路',60],['commute','少通勤',40],
  ['play','多游览',60],['fatigue','减轻疲劳',2],['early','少早起',90],
  ['changes','少换乘',1],['pace','每天少跑景点',2]
 ];
 const profiles={
  adaptive:{name:'沿用我的选择'},economy:{name:'节省费用',cost:5},
  easy:{name:'舒适出行',fatigue:3,early:2,changes:2,pace:2},
  fast:{name:'缩短交通时间',travel:4,commute:2},
  explore:{name:'增加游览时间',play:5,pace:0},
  discount:{name:'较上次降幅优先'}
 };
 const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
 const money=n=>'¥'+n.toLocaleString('zh-CN',{maximumFractionDigits:2});
 const minutes=n=>Math.round(60*n);
 const number=Number.isFinite;
 function hasCommute(v){
  return number(v.commute)&&v.commuteKnown!==false&&!v.unplannedCities?.length;
 }
 function early(legs){
  let total=0;
  for(const f of legs){
   const m=String(f.leave||'').match(/ (\d\d):(\d\d)$/);
   if(!m)return null;
   total+=Math.max(0,8*60-Number(m[1])*60-Number(m[2]));
  }
  return total;
 }
 // Each destination runs from arrival to the next departure in its own time zone.
 const world=typeof module==='object'?require('./international.js'):root.TravelWorld;
 function tripValue(v){
  const local=(city,stamp)=>world.instant(city,Date.parse(String(stamp).replace(' ','T')+'Z'));
  const stays=v.stays||[],legs=v.legs||[];
  const intervals=stays.map((s,i)=>(local(s.name,legs[i+1]?.departure)-local(s.name,legs[i]?.arrival))/60000);
  const stay=intervals.length&&intervals.every(t=>number(t)&&t>=0)?Math.round(intervals.reduce((a,b)=>a+b,0)):null;
  const scheduled=hasCommute(v)&&number(v.visitMinutes);
  return {cost:v.cost,stay,
   day:number(v.availablePlay)?Math.max(0,minutes(v.availablePlay-(scheduled?v.commute:0))-(scheduled?v.waitMinutes||0:0)):null,
   visits:scheduled?v.visitMinutes:null,
   early:legs.filter(f=>/ 0[0-7]:\d\d$/.test(f.leave)).length};
 }
 function contrast(a,b){
  const cost=(Math.round(b.cost*100)-Math.round(a.cost*100))/100;
  const diff=k=>number(a[k])&&number(b[k])?b[k]-a[k]:null;
  const day=diff('day');
  return {cost,day,stay:diff('stay'),visits:diff('visits'),early:diff('early'),
   perHour:day*cost>0?Math.round(cost*6000/day)/100:null};
 }
 function hotelLink(s){
  const p=s.hotelProvenance,id=String(s.hotelId);
  if(p?.provider!=='携程'||!/^\d{1,16}$/.test(id))return null;
  try{
   const u=new URL(p.sourceUrl);
   if(u.origin==='https://hotels.ctrip.com'&&u.pathname==='/hotels/detail/'&&u.searchParams.get('hotelId')===id)
    return 'https://hotels.ctrip.com/hotels/'+id+'.html';
  }catch{}
  return null;
 }
 function metrics(v,full){
  const legs=v.legs||[],days=(v.stays||[]).flatMap(s=>s.schedule?.days||[]);
  return {cost:v.cost,travel:minutes(v.transport+(full?v.commute:0)),
   commute:full?minutes(v.commute):null,
   play:full&&number(v.visitMinutes)?-v.visitMinutes:
    !full&&number(v.availablePlay)?-minutes(v.availablePlay):null,fatigue:v.fatigue,
   early:early(legs),changes:legs.reduce((a,f)=>a+f.connections,0),
   pace:full&&days.length?Math.max(...days.map(d=>d.nodes?.length||0)):null};
 }
 // A tiny difference in an almost constant criterion must not span the full scale.
 function losses(plans){
  const full=plans.every(p=>hasCommute(p.v)),xs=plans.map(p=>metrics(p.v,full));
  const rows=xs.map(()=>({}));
  for(const [k,,floor] of criteria){
   const a=xs.map(x=>x[k]);
   if(!a.every(number))continue;
   const lo=Math.min(...a),range=Math.max(...a)-lo;
   if(!range||(['travel','commute'].includes(k)&&range<=5))continue;
   rows.forEach((row,i)=>row[k]=(a[i]-lo)/Math.max(range,floor));
  }
  return rows;
 }
 function preference(plans,chosen){
  if(plans.length<2||!plans.includes(chosen))return null;
  const rows=losses(plans),i=plans.indexOf(chosen),out={};
  for(const k of Object.keys(rows[i])){
   const others=rows.reduce((sum,row,j)=>j===i?sum:sum+row[k],0)/(rows.length-1);
   out[k]=Math.round((others-rows[i][k])*1000)/1000;
  }
  return Object.keys(out).length?out:null;
 }
 function weights(samples,profile='adaptive'){
  const w={};
  for(const [k] of criteria){
   // Three neutral observations shrink early or sparse evidence toward equal weights.
   const xs=samples.map(row=>row[k]).filter(number);
   w[k]=profile==='adaptive'?2**(2*xs.reduce((a,b)=>a+b,0)/(3+xs.length)):(profiles[profile]?.[k]??1);
  }
  return w;
 }
 function rank(plans,samples=[],profile='adaptive'){
  if(plans.length<2||profile==='adaptive'&&!samples.length||profile==='discount')return plans.slice();
  const rows=losses(plans),w=weights(samples,profile);
  if(!Object.keys(rows[0]).some(k=>Math.abs(w[k]-1)>0.01))return plans.slice();
  return plans.map((p,i)=>({p,score:Object.entries(rows[i]).reduce((s,[key,x])=>s+w[key]*x,0)}))
   .sort((a,b)=>a.score-b.score).map(x=>x.p);
 }
 function difference(v,other){
  const complete=hasCommute(v)&&hasCommute(other);
  const amount=(Math.round(v.cost*100)-Math.round(other.cost*100))/100;
  const delta=minutes(v.transport-other.transport+(complete?v.commute-other.commute:0));
  const price=amount?(amount<0?'预计节省 ':'预计多花 ')+money(Math.abs(amount)):'总费用相同';
  const travel=(complete?'全程交通（含通勤）':'跨城交通')+(delta?(delta<0?'少 ':'多 ')+Math.abs(delta)+' 分钟':'用时相同');
  const pending=[v,other].some(x=>x.legs?.some(l=>l.charges?.pending?.length)||x.stays?.some(s=>s.cityFares?.unknown));
  return price+'，'+travel+'。'+(delta&&Math.abs(delta)<=5?'时间差不超过 5 分钟，估算时可视为接近。':'')+
   (complete?'':'市内通勤数据不全，未比较全程用时。')+(pending?'差额未计入待核实的交通或行李费用。':'');
 }

 // A price series represents the exact same ticket and room combination. A change
 // in a quote's party, local travel dates, fare terms or verification starts a new series.
 const classes={confirmed:'人工核价',collected:'扩展采集价',reference:'参考价',estimated:'估算价',mixed:'混合来源'};
 const nonempty=x=>typeof x==='string'&&!!x.trim();
 const demonstration=x=>/演示|示例|非真实报价|合成(?:测试|数据|报价)|\b(?:demo|fixture|synthetic)\b/i.test(x||'');
 function quoteType(p){
  if(p.verification==='reconciled_checkout_estimate'||(p.evidence?.internationalFare&&(p.estimated||!p.evidence.expandedOffer)))return 'reference';
  if(p.estimated)return 'estimated';
  if(p.userConfirmed)return 'confirmed';
  if(p.verification==='structural_fields_only')return 'collected';
  return null;
 }
 function terms(p,row,pricing){
  if(!p||!nonempty(p.provider)||p.provider==='其他人工查询来源'||!nonempty(p.basis)||demonstration(p.provider)||demonstration(p.basis)||
     [row.currency,p.currency].some(c=>c&&c!=='CNY'))return null;
  const kind=quoteType(p);
  if(!kind)return null;
  // The built-in reference and screenshot adapters are fixed to one adult and one room.
  const fixed=p.provider==='携程'&&p.verification==='reconciled_checkout_estimate'||
    p.provider.startsWith('携程截图')&&p.estimated&&p.batchId;
  const parties=[p.party,row.party,pricing.party,fixed?{adults:1,children:0,rooms:1}:null].filter(Boolean);
  const party=parties[0];
  if(!party||![party.adults,party.children,party.rooms].every(Number.isSafeInteger)||
     party.adults<1||party.children<0||party.rooms<1||
     parties.some(x=>['adults','children','rooms'].some(k=>x[k]!==party[k])))return null;
  const e=p.evidence||{};
  return {kind,party:[party.adults,party.children,party.rooms,party.childAges],provider:p.provider,
   basis:p.basis,verification:p.verification,estimated:!!p.estimated,confirmed:!!p.userConfirmed,
   tax:[p.tax,e.taxIncluded,p.localTaxPending,e.extraFees],unit:[p.priceUnit,e.priceBasis],
   discounts:[p.accountDiscounts,e.accountDiscounts],services:Array.isArray(e.fees?.services)?e.fees.services.map(x=>x?.name):null,
   details:['fareClass','cabin','baggage','bagIncluded','refund','changePolicy','breakfast','mealPlan','cancellation','seatClass','fareType','ticketType','terms']
    .map(k=>[row[k],p[k],e[k]])};
 }
 function identity(pricing,v){
  if(pricing?.mode!=='imported'||pricing.fixture||demonstration(pricing.source)||pricing.currency!=='CNY'||v?.feasible===false||
    !v?.stays?.length||v.legs?.length!==v.stays.length+1||!Array.isArray(pricing.cities))return null;
  const names=new Map(pricing.cities.map(c=>[c.id,c.name]));
  const products=[],times=[],kinds=new Set();
  let cents=0,party='';
  function add(row,p,price,key){
   const detail=terms(p,row,pricing),at=Date.parse(p?.capturedAt);
   if(!detail||!nonempty(p.capturedAt)||!number(at)||at<=0||at>Date.now()+60000||!number(price)||price<=0||!key.every(nonempty))return false;
   const group=JSON.stringify(detail.party);
   if(party&&group!==party)return false;
   party=group;
   cents+=Math.round(price*100);times.push(at);kinds.add(detail.kind);
   products.push([key,detail]);
   return true;
  }
  for(const leg of v.legs){
   const p=leg.provenance,ev=p?.evidence||{},mode=leg.mode==='air'?'flight':leg.mode||'flight';
   if(mode!=='flight'&&(!['rail','highspeed','bus'].includes(mode)||
      ![leg.originStation,leg.destinationStation,leg.seatClass||p?.seatClass].every(nonempty)))return null;
   if(demonstration(leg.airline)||demonstration(leg.number))return null;
   const key=[mode,names.get(leg.from),names.get(leg.to),leg.departure,leg.arrival,leg.number,leg.airline];
   if(!Number.isInteger(leg.connections)||!add(leg,p,leg.price,key))return null;
   products.push([leg.connections,leg.originStation,leg.destinationStation,leg.bagFare==null?null:leg.bagFare===0,
    leg.originAirport||p.originAirport||ev.originAirport,leg.destinationAirport||p.destinationAirport||ev.destinationAirport]);
  }
  for(const stay of v.stays){
   const p=stay.hotelProvenance;
   if(demonstration(stay.hotel))return null;
   if(!add(stay,p,stay.hotelPrice,[names.get(stay.city),stay.hotel,stay.roomType,stay.checkIn,stay.checkOut]))return null;
   // Generated manual and screenshot row IDs change on every refresh.
   if(p.provider==='携程'&&!p.userConfirmed&&!p.batchId)products.push([stay.hotelId]);
  }
  if(!Number.isSafeInteger(cents))return null;
  const kind=kinds.has('estimated')?'estimated':kinds.has('reference')?'reference':
   kinds.size>1?'mixed':[...kinds][0];
  return {key:JSON.stringify([!!pricing.estimated,!!pricing.checkoutReference,!!pricing.internationalFare,products]),kind,times,cents};
 }
 async function observation(pricing,v){
  const item=identity(pricing,v);
  if(!item)return null;
  const digest=await root.crypto.subtle.digest('SHA-256',new TextEncoder().encode(item.key));
  const id=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
  return {id,kind:item.kind,times:item.times,cents:item.cents};
 }
 function latest(row){return Math.max(...row.times)}
 function previous(history,entry){
  return history.filter(x=>x.id===entry.id&&x.kind===entry.kind&&x.times.length===entry.times.length&&
   x.times.every((t,i)=>t<=entry.times[i])&&x.times.some((t,i)=>t<entry.times[i]))
   .sort((a,b)=>latest(b)-latest(a)||Math.min(...b.times)-Math.min(...a.times));
 }
 function merge(history,entries){
  const unique=new Map();
  for(const item of history.concat(entries)){
   const id=item.id+'|'+item.times.join(',');
   if(!unique.has(id))unique.set(id,item);
  }
  return [...unique.values()].sort((a,b)=>latest(b)-latest(a)).slice(0,400);
 }
 // Every candidate needs its own earlier record. For equal ratios stable sort
 // retains the optimizer's order. The current cost and objective vector never change.
 function byDiscount(plans,ratios){
  if(!plans.every(p=>number(ratios.get(p))))return plans.slice();
  return plans.slice().sort((a,b)=>ratios.get(b)-ratios.get(a));
 }
 const api={preference,weights,rank,difference,observation,previous,merge,byDiscount,tripValue,contrast,hotelLink};
 if(typeof module==='object'&&module.exports){module.exports=api;return}

 // UI and local storage. Neither the learning samples nor the price records contain
 // city names, dates of travel, provider URLs, source text or a copy of the trip.
 const find=id=>document.getElementById(id);
 const optionsKey='xingjian.decision-settings.v1',samplesKey='xingjian.decision-samples.v1',pricesKey='xingjian.price-series.v1';
 const controls=document.createElement('details');
 controls.className='help';controls.id='decisionControls';
 controls.innerHTML='<summary><svg class="ico" aria-hidden="true"><use href="#ico-slider"/></svg>个性化排序与历史价格<span id="rankingHint"></span></summary>'+
  '<div class="decision-config"><label>排序侧重<select id="decisionProfile"></select></label>'+
  '<label><input type="checkbox" id="decisionLearning">从我点击「选用这套」的方案学习</label>'+
  '<p>仅影响多目标候选的排序，预算和时间限制不变。只在本浏览器保存最近 30 次明确选择的相对得分，停用后保留记录。</p>'+
  '<div><span id="decisionWeights"></span><button type="button" id="decisionForget">清空学习记录</button></div>'+
  '<label><input type="checkbox" id="decisionPrices">在本机记录城际票和住宿的历史合计</label>'+
  '<p>开启后记录本轮及后续候选，停用后保留记录。只比较出行日期、人数、班次、席位、酒店房型、平台和报价条件一致的组合。最多保存 400 条匹配摘要、核价类型、金额和采集时间。历史价不参与预算与报价。</p>'+
  '<p>选「较上次降幅优先」时，所有方案都有同条件的历史价才按降幅百分比排序。此处只看票价与住宿，不含另付的接驳、行李及当地花费。</p>'+
  '<div><span id="decisionCount"></span><button type="button" id="decisionErase">清空历史价格</button></div>'+
  '<p id="decisionNotice" role="status"></p></div>';
 for(const [id,p] of Object.entries(profiles))controls.querySelector('select').add(new Option(p.name,id));
 find('step3').querySelector('.run-row').before(controls);
 const summary=document.createElement('div');summary.id='decisionSummary';summary.hidden=true;
 summary.innerHTML='<div><strong id="decisionTitle"></strong><button type="button" id="decisionPick">选用这套</button></div>'+
  '<p id="decisionCompare"></p><p id="decisionFeedback" role="status"></p><p id="decisionPrice" role="status"></p>'+
  '<p id="decisionOrder" role="status"></p>'+
  '<button type="button" id="decisionEnable" hidden>开启本机比价记录</button>';
 find('shortcuts').after(summary);
 let opts,samples,current,active,issue='',sequence=0;
 const runs=new WeakMap();
 function read(key,fallback){
  try{return JSON.parse(localStorage.getItem(key)||'null')??fallback}
  catch{issue='本机存储不可用或数据异常。';return fallback}
 }
 function save(key,value){
  try{
   if(value===null)localStorage.removeItem(key);
   else localStorage.setItem(key,JSON.stringify(value));
   return true;
  }catch{issue='本机存储不可用或已满，变更仅在当前页面生效。';return false}
 }
 function loadOptions(){
  const x=read(optionsKey,{});
  opts={profile:own(profiles,x.profile)?x.profile:'adaptive',learning:x.learning!==false,prices:x.prices===true};
  const data=read(samplesKey,[]);
  samples=Array.isArray(data)?data.slice(-30).filter(row=>row&&typeof row==='object'&&Object.keys(row).length&&
   Object.keys(row).every(k=>criteria.some(([id])=>k===id)&&number(row[k])&&Math.abs(row[k])<=1)):[];
  if(current?.sample)current.sample=samples.findLast(x=>JSON.stringify(x)===JSON.stringify(current.sample))||null;
 }
 function readPrices(){
  const raw=read(pricesKey,[]);
  if(!Array.isArray(raw))return [];
  return raw.slice(0,400).filter(x=>x&&typeof x.id==='string'&&/^[a-f0-9]{64}$/.test(x.id)&&
   own(classes,x.kind)&&Number.isSafeInteger(x.cents)&&x.cents>0&&Array.isArray(x.times)&&
   x.times.length>0&&x.times.length<=17&&x.times.every(t=>Number.isInteger(t)&&t>0&&t<=Date.now()+60000))
   .map(({id,kind,cents,times})=>({id,kind,cents,times}));
 }
 // Share one source of truth with history, ranking and the advanced controls.
 find('tripFocus').onclick=e=>{
  const target=e.target.closest('[data-focus]');
  if(!target||busy)return;
  const select=find('decisionProfile');
  select.value=target.dataset.focus===opts.profile?'adaptive':target.dataset.focus;
  select.dispatchEvent(new Event('change',{bubbles:true}));
 };
 const focusText={
  adaptive:'可选一项调整多目标方案的排序，预算和作息限制保持不变。',
  explore:'优先比较景点停留时间。未选景点时，按白天可用时间比较。',
  economy:'优先考虑整趟旅行的预计费用，包括已计价的交通和住宿。',
  easy:'优先减少早起、换乘和连续赶路，放慢每天的游览节奏。',
  fast:'优先缩短门到门交通时间。有完整通勤数据时也会比较市内交通。',
  discount:'可在第 4 步查看同条件历史降幅和本机比价设置。'
 };
 const valueBox=find('tripValue'),selectOther=find('compareWith'),swap=find('switchPlan');
 const span=n=>number(n)?spanText(n).trim():'待核实';
 const cell=(tag,value)=>{
  const el=document.createElement(tag);el.textContent=value;return el;
 };
 function compareRow(parent,label,a,b,header=false){
  const row=parent.insertRow(),key=cell('th',label);
  key.scope=header?'col':'row';row.append(key);
  for(const item of [a,b])row.append(cell(header?'th':'td',item));
 }
 function showTripValue(){
  valueBox.hidden=true;
  if(!current||!active||current.r.plans.length<2)return;
  const {plans,config,pricing}=current.r,i=plans.indexOf(active);
  if(i<0)return;
  // A personal sort may put the least expensive choice anywhere in the list.
  const sorted=plans.filter(p=>p!==active).sort((x,y)=>x.v.cost-y.v.cost);
  const metric=p=>current.values.get(p);
  const longer=sorted.slice().sort((x,y)=>(metric(y).visits-metric(x).visits)||
   metric(y).day-metric(x).day||x.v.cost-y.v.cost||x.v.fatigue-y.v.fatigue||x.v.transport-y.v.transport);
  const alt=sorted.includes(current.pinned)?current.pinned:
   sorted[0].v.cost<active.v.cost?sorted[0]:longer[0];
  current.other=alt;
  const j=plans.indexOf(alt),a=metric(active),b=metric(alt),d=contrast(a,b);
  const v=active.v,w=alt.v,complete=number(a.visits)&&number(b.visits);
  const label=k=>'方案 '+(k+1);
  valueBox.hidden=false;
  selectOther.replaceChildren(...plans.flatMap((p,k)=>k===i?[]:[new Option(label(k)+' · '+money(p.v.cost),k)]));
  selectOther.value=String(j);
  const price=d.cost?(d.cost>0?'多花 ':'少花 ')+money(Math.abs(d.cost)):'费用相同';
  const timed=(key,amount)=>key+(amount?(amount>0?'多 ':'少 ')+span(Math.abs(amount)):'不变');
  const change=complete&&d.visits?timed('净游玩',d.visits):timed(complete?'白天可用时间':'白天可用上限',d.day);
  find('valueHeadline').textContent='换到'+label(j)+'，'+price+'，'+change;
  const detail=[];
  if(d.stay)detail.push(timed('在地时间',d.stay));
  if(d.perHour&&!d.visits)detail.push('按白天时段折算，每小时差约 '+money(d.perHour));
  if(d.early)detail.push('早于 8 点出门'+(d.early>0?'多 ':'少 ')+Math.abs(d.early)+' 次');
  if(!detail.length)detail.push(timed('跨城交通',minutes(w.transport-v.transport)));
  find('valueExplanation').textContent=detail.join('，')+'。';
  const table=valueBox.querySelector('table'),head=table.tHead,body=table.tBodies[0];
  head.replaceChildren();body.replaceChildren();
  compareRow(head,'本次候选',label(i)+' · 当前',label(j),true);
  const row=(title,left,right)=>compareRow(body,title,left,right);
  row(pricing.mode==='demo'?'示例总计':'预计总计',money(v.cost),money(w.cost));
  const margin=p=>money((Math.round(config.budget*100)-Math.round(p.cost*100))/100);
  row('预算余量',margin(v),margin(w));
  const compact=n=>span(n).replaceAll(' ','').replace('分钟','分');
  row('在地时间',compact(a.stay),compact(b.stay));
  row('白天可用',compact(a.day),compact(b.day));
  if(complete)row('计划净游玩',compact(a.visits),compact(b.visits));
  row('跨城交通',compact(minutes(v.transport)),compact(minutes(w.transport)));
  if(complete)row('市内通勤',compact(minutes(v.commute)),compact(minutes(w.commute)));
  if(a.early||b.early)row('8 点前出门',a.early+' 次',b.early+' 次');
  const list=find('valueBreakdown');list.replaceChildren();
  for(const [plan,k] of [[v,i],[w,j]]){
   const column=document.createElement('div');
   column.append(cell('strong',label(k)+' · 城际票 '+money(plan.air)+' · 住宿 '+money(plan.lodging)));
   plan.stays.forEach((s,n)=>{
    const at=val=>val.slice(5,16).replace('-','/');
    const inbound=plan.legs[n],outbound=plan.legs[n+1];
    column.append(cell('p',s.name+' · '+(inbound.number||inbound.service||'')+' '+at(inbound.arrival)+' 抵达，'+
      (outbound.number||outbound.service||'')+' '+at(outbound.departure)+' 离开'),
     cell('p',[s.hotel,s.roomType,s.nights+' 晚 '+money(s.hotelPrice)].filter(Boolean).join(' · ')));
   });
   list.append(column);
  }
  const notes=[];
  if(!complete)notes.push((config.visits?.length?'部分城市未排景点':'未排景点')+'，白天可用时间为上限，暂未扣市内通勤和等候。');
  if([v,w].some(x=>pendingTravelFees(x).count))notes.push('差额和余量未含待核价的交通或行李费。');
  if([v,w].some(x=>x.stays.some(s=>s.hotelProvenance?.estimated||s.hotelProvenance?.accountDiscounts?.length)))
   notes.push('请核对住宿税费与优惠资格。');
  find('valueNotice').textContent=notes.join('')||'仅比较本次候选，以预订时的价格和条件为准。';
  swap.textContent='切换到'+label(j);
 }
 selectOther.onchange=()=>{
  if(!current||busy)return;
  current.pinned=current.r.plans[Number(selectOther.value)];
  showTripValue();render();
 };
 swap.onclick=()=>{
  if(!current||busy)return;
  const index=Number(selectOther.value);
  current.pinned=active;
  choose(index);
  swap.focus({preventScroll:true});
 };
 function refresh(){
  for(const b of find('tripFocus').querySelectorAll('[data-focus]'))b.setAttribute('aria-pressed',String(b.dataset.focus===opts.profile));
  find('focusNote').textContent=find('mode').value==='single'?'单目标模式只找低价方案。切换到多目标后可按偏好排序。':focusText[opts.profile];
  find('decisionProfile').value=opts.profile;
  find('decisionLearning').checked=opts.learning;
  find('decisionPrices').checked=opts.prices;
  find('rankingHint').textContent=profiles[opts.profile].name+(opts.prices?' · 比价已开':'');
  const w=weights(samples);
  const preferred=criteria.filter(([k])=>w[k]>1.01).sort(([a],[b])=>w[b]-w[a]).map(([,label])=>label);
  find('decisionWeights').textContent='已记录 '+samples.length+' 次'+(preferred.length?' · 较看重'+preferred.slice(0,3).join('、'):'');
  find('decisionCount').textContent='本机共 '+readPrices().length+' 条';
  find('decisionNotice').textContent=issue;
 }
 const stamp=entry=>new Date(latest(entry)).toLocaleString('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
 function priceText(row,before){
  const label=classes[row.kind]+' · 城际票与住宿 '+money(row.cents/100)+'（最近采集 '+stamp(row)+'）';
  if(!before.length)return label+'。暂无同条件的更早记录。';
  const last=before[0],delta=row.cents-last.cents;
  const low=Math.min(...before.map(r=>r.cents));
  return label+'。与 '+stamp(last)+' 的 '+money(last.cents/100)+' 相比'+
    (delta?(delta>0?'上涨 ':'下降 ')+money(Math.abs(delta)/100)+'（'+(100*Math.abs(delta)/last.cents).toFixed(2)+'%）':'持平')+'。'+
    (before.length>1?'此前 '+before.length+' 次最低 '+money(low/100)+'。':'');
 }
 async function track(ctx){
  const seq=++sequence;
  if(!opts.prices||ctx.r.pricing.mode==='demo'||ctx.r.pricing.fixture)return;
  ctx.tracking=true;
  try{
   const entries=await Promise.all(ctx.base.map(p=>observation(ctx.r.pricing,p.v)));
   if(seq!==sequence||!opts.prices)return;
   const history=readPrices();
   if(entries.some(Boolean))save(pricesKey,merge(history,entries.filter(Boolean)));
   ctx.base.forEach((p,i)=>{
    const row=entries[i],before=row?previous(history,row):[];
    ctx.observations.set(p,row?priceText(row,before):'');
    if(before.length)ctx.ratios.set(p,(before[0].cents-row.cents)/before[0].cents);
   });
   refresh();
  }catch{ctx.priceFailure=true}finally{ctx.tracking=false}
  if(seq===sequence&&current===ctx)render();
 }
 function order(ctx){
  const r=ctx.r,learning=opts.learning?samples:[];
  ctx.profile=opts.profile;
  if(opts.profile==='discount'){
   ctx.personal=r.config.mode!=='single'&&ctx.base.length>1&&opts.prices&&ctx.ratios.size===ctx.base.length;
   r.plans=ctx.personal?byDiscount(ctx.base,ctx.ratios):ctx.base.slice();
   return;
  }
  const w=weights(learning,opts.profile);
  ctx.personal=r.config.mode!=='single'&&ctx.base.length>1&&Object.keys(losses(ctx.base)[0]).some(k=>Math.abs(w[k]-1)>0.01);
  r.plans=ctx.personal?rank(ctx.base,learning,opts.profile):ctx.base.slice();
 }
 async function prepare(r){
  if(!r?.plans?.length)return;
  const ctx={r,base:r.plans.slice(),observations:new Map(),ratios:new Map(),chosen:null,sample:null};
  ctx.values=new Map(r.plans.map(p=>[p,tripValue(p.v)]));
  runs.set(r,ctx);
  if(opts.prices)await track(ctx);
  order(ctx);
 }
 function render(){
  if(!current||!active){summary.hidden=true;return}
  const {r,chosen,personal,profile}=current;
  const plans=r.plans,i=plans.indexOf(active);
  if(i<0)return;
  summary.hidden=false;
  const button=find('decisionPick');
  button.hidden=!opts.learning||plans.length<2||r.config.mode==='single'||!Object.keys(losses(plans)[i]).length;
  button.textContent=chosen===active?'已选用这套':'选用这套';
  button.setAttribute('aria-pressed',String(chosen===active));
  const title='方案 '+(i+1);
  find('decisionTitle').textContent=title+(personal&&i===0?' · '+(profile==='adaptive'?'按你的偏好推荐':profiles[profile].name):'');
  const other=current.other;
  find('decisionCompare').textContent=other?'与方案 '+(plans.indexOf(other)+1)+' 相比，'+difference(active.v,other.v):
   r.config.mode==='single'?'单目标模式仅显示费用最低的候选。':'本次只找到一套可行方案。可以补查其他时段的直飞航班后再比较。';
  const reference=r.pricing.mode==='demo'||r.pricing.fixture;
  find('decisionEnable').hidden=!!reference||opts.prices;
  find('decisionPrice').textContent=reference?'示例价格不计入历史。':!opts.prices?'本机比价已关闭。开启后只在本机比较同条件下的城际票与住宿合计。':current.priceFailure?'历史价格暂不可用。':
   !current.observations.has(active)?current.tracking?'正在核对历史价格…':'下次生成时将比较同条件历史价。':
   current.observations.get(active)||'需核对人数、席位、房型或采集时间等条件，暂不比较历史价格。';
  find('decisionOrder').textContent=profile!=='discount'||plans.length<2?'':personal?
   '按各自城际票与住宿合计较上次的降幅百分比排序。预算仍按本次费用判断。':
   r.config.mode==='single'?'单目标模式不按降幅排序。':!opts.prices?'未启用本机比价，沿用原排序。':
   '仅 '+current.ratios.size+' / '+plans.length+' 个方案有可比历史价，沿用原排序。';
  find('decisionFeedback').textContent=button.hidden?'':chosen===active?issue||'已记录本次偏好。下次按「沿用我的选择」排序时生效。':
   chosen?'改选会替换本轮的偏好记录。':'点击选用后，本浏览器会记住你的偏好。';
 }
 find('decisionPick').onclick=()=>{
  if(!current||!opts.learning||current.chosen===active||current.r.config.mode==='single')return;
  const row=preference(current.base,active);
  if(!row)return;
  samples=samples.filter(x=>x!==current.sample).concat(row).slice(-30);
  current.sample=row;current.chosen=active;
  save(samplesKey,samples);refresh();render();
 };
 function reorder(keepSelection=false){
  if(!current||current.r!==result||busy)return;
  order(current);choose(keepSelection?Math.max(0,current.r.plans.indexOf(active)):0);
 }
 find('decisionEnable').onclick=()=>{if(!opts.prices)find('decisionPrices').click()};
 controls.addEventListener('change',async e=>{
  opts={learning:find('decisionLearning').checked,prices:find('decisionPrices').checked,profile:find('decisionProfile').value};
  save(optionsKey,opts);refresh();
  if(e.target.id==='decisionPrices'){
   ++sequence;
   const ctx=current;
   if(ctx&&opts.prices&&!ctx.observations.size)await track(ctx);
   if(current&&current===ctx&&opts.profile==='discount')reorder(true);
   render();
  }else reorder(e.target.id!=='decisionProfile');
 });
 find('decisionForget').onclick=()=>{
  if(!confirm('清空本浏览器的选择学习记录？路线和价格历史会保留。'))return;
  samples=[];save(samplesKey,null);
  if(current){current.chosen=null;current.sample=null}
  refresh();reorder(true);
 };
 find('decisionErase').onclick=()=>{
  if(!confirm('清空本浏览器的历史价格？当前方案和路线历史会保留。'))return;
  ++sequence;save(pricesKey,null);
  if(current){
   current.ratios.clear();
   for(const p of current.base)current.observations.set(p,'历史价格已清空。');
   if(opts.profile==='discount')reorder(true);
  }
  refresh();render();
 };
 root.addEventListener('travel-plan-selected',()=>{
  current=runs.get(result);active=result?.plans[selected];showTripValue();render();
 });
 root.addEventListener('travel-plan-cleared',()=>{
  ++sequence;current=active=null;summary.hidden=true;
  valueBox.hidden=true;find('valueDetails').open=false;
 });
 root.addEventListener('travel-route-restored',()=>{
  const id=find('decisionProfile').value;
  opts.profile=own(profiles,id)?id:'adaptive';
  save(optionsKey,opts);refresh();
 });
 root.addEventListener('storage',e=>{
  if(![optionsKey,samplesKey,pricesKey,null].includes(e.key))return;
  if(e.key!==pricesKey)loadOptions();
  if(!opts.prices||e.newValue===null)++sequence;
  if(current&&e.newValue===null&&(e.key===pricesKey||!e.key)){
   current.ratios.clear();
   for(const p of current.base)current.observations.set(p,'历史价格已清空。');
  }
  if(current&&e.newValue===null&&(e.key===samplesKey||!e.key))current.chosen=current.sample=null;
  if(e.key!==pricesKey||e.newValue===null)reorder(true);
  refresh();render();
 });
 loadOptions();refresh();
 find('mode').addEventListener('change',refresh);
 root.DecisionMemory={prepare,hotelLink};
})(globalThis);
