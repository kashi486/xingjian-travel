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
 function metrics(v,full){
  const legs=v.legs||[],days=(v.stays||[]).flatMap(s=>s.schedule?.days||[]);
  return {cost:v.cost,travel:minutes(v.transport+(full?v.commute:0)),
   commute:full?minutes(v.commute):null,
   play:full&&number(v.visitMinutes)?-v.visitMinutes:null,fatigue:v.fatigue,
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
 const api={preference,weights,rank,difference,observation,previous,merge,byDiscount};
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
 function refresh(){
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
  const other=plans[i===0?1:0];
  find('decisionCompare').textContent=other?'与方案 '+(plans.indexOf(other)+1)+' 相比，'+difference(active.v,other.v):'';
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
  current=runs.get(result);active=result?.plans[selected];render();
 });
 root.addEventListener('travel-plan-cleared',()=>{
  ++sequence;current=active=null;summary.hidden=true;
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
 root.DecisionMemory={prepare};
})(globalThis);
