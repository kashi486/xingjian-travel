'use strict';
const extPanel=document.createElement('section');extPanel.className='card extension-panel';extPanel.innerHTML=`<div class="title"><h2>携程查价</h2><span>1 位成人 · 1 间房</span></div>
<label class="check"><input id="includeFlex" type="checkbox">弹性日期比价 · 含可推迟日期</label>
<div id="flexSettings" hidden>
 <label class="check"><input id="flexNights" type="checkbox">允许各站增减 1 晚（每站 1 至 14 晚）</label>
 <p id="flexSummary" role="status"></p>
 <div id="flexPrices"></div>
</div>
<div id="extPlan" aria-live="polite"></div>
<label class="check"><input id="extAutoFill" type="checkbox" checked>缺价时自动补查一轮</label>
<label class="check"><input id="extMoreFlights" type="checkbox">另查其他时段的直飞航班</label>
<p class="tip">两项合计最多加查 3 项，优先补缺。不会调整日期或放宽作息。</p>
<div class="actions query-actions">
 <button id="extQuery" class="primary"><svg class="ico" aria-hidden="true"><use href="#ico-ticket"/></svg><span>查询携程报价</span></button>
 <button id="extResume" class="primary" disabled>登录或验证后继续</button>
 <button id="extCancel" disabled>取消查询</button>
 <button id="extExport" disabled>下载查询记录</button>
</div>
<div id="extProgress" hidden>
 <progress id="extProgressBar" aria-label="当前查询项"></progress>
 <div class="query-update"><span id="extProgressCount"></span><span>上次更新 <time id="extUpdated"></time></span></div>
 <p id="extSilence" role="status" hidden>超过 90 秒没有收到新进度。请查看携程页面是否需要登录或验证。若查询已中断，可以取消后重查。</p>
</div>
<p id="extStatus" role="status" aria-live="polite">请先登录携程。查价不会下单，只关闭本次自动打开的页面。</p>
<details id="quoteReceipts" class="quote-fold" hidden>
 <summary id="quoteReceiptLabel">查价记录与费用明细</summary>
 <div id="extReadback" tabindex="0" role="region" aria-labelledby="quoteReceiptLabel"></div>
</details>
<details id="extConnection" class="quote-fold">
 <summary><span id="connectionLabel">正在检测扩展…</span><span>安装与连接</span></summary>
 <div id="connectionInfo"></div>
 <div class="actions"><a class="filebutton" href="xingjian-extension.zip?v=0.19.1" download>下载本机扩展</a><a class="filebutton" href="xingjian-companion.zip?v=0.19.1" download>下载本机服务</a><a class="filebutton" href="extension-install.txt" target="_blank" rel="noopener">安装说明</a><button id="extPing">检测扩展</button></div>
</details>
<details class="help"><summary>查询范围与费用</summary>
<p>扩展按行程顺序查价，自动导入完整报价。国内首程查首站到达日，境外首程查最早出发日。后续航段和返程查上一站离开日，酒店按入住和退房日期查询。</p>
<p>弹性日期按各站允许的推迟天数和假期余量计算。调整住宿晚数时保留跨日航班的当地日期差，后续入住日仍须在各站范围内。每批最多查询 24 项，有完整报价的日期可先参与计算。</p>
<p>扩展初筛航班，生成时再按实际接驳核对时间。自动查价只覆盖部分直飞航班和住宿，页面结果以核验成功的候选为准。</p>
<p>首轮正常结束后，缺少可用报价的项目可再查一次。已有酒店结算参考价或已核车票的区段不自动补查。另查航班时，优先找更早抵达目的地或更晚返程的直飞航班。遇到登录、验证或页面异常时，恢复原查询后不再自动加查。</p>
<p>国内核对成人票、已选服务、机建和燃油税，境外核对展开后的单人直飞经济舱含税价。扩展读取酒店位置、逐晚房费、优惠和整段总额。境外只选独立客房，排除床位、胶囊房和限定人群房型。</p>
<p>自动查询优先采用明确含税、无需额外资格的房价。国内酒店核对整段公示应付。东京、大阪另收住宿税时会单列实额或范围，预算预留与酒店报价分开显示。</p>
<p>请在预订前核对库存、成交价、行李、优惠资格及到店另付的税费。<a href="data-sources.txt" target="_blank" rel="noopener">城市目录与来源</a></p></details>`;
document.querySelector('.results .notice').after(extPanel);
let extObservations=[],extBusy=false,autoQuoteGate=null;const extPending=new Map();
let extStopping=false;
// Silence means only that no update arrived. Never infer a result or trigger a retry.
let lastProgressAt=0,progressTimer;
function updateProgressAge(){
 clearTimeout(progressTimer);
 const pending=lastProgressAt&&autoQuoteGate?.state==='pending'&&autoQuoteGate.requested;
 const delay=90000-Math.max(0,Date.now()-lastProgressAt);
 $('extSilence').hidden=!pending||delay>0;
 if(pending&&delay>0&&!document.hidden)progressTimer=setTimeout(updateProgressAge,delay);
}
function markProgress(index,total){
 const now=new Date();
 lastProgressAt=now.getTime();
 const stamp=$('extUpdated');
 stamp.parentElement.hidden=false;
 stamp.dateTime=now.toISOString();
 stamp.textContent=now.toLocaleTimeString('zh-CN',{hour12:false,hour:'2-digit',minute:'2-digit',second:'2-digit'});
 $('extProgressCount').textContent='当前第 '+index+' / '+total+' 项';
 updateProgressAge();
}
// Timers can be suspended while on the supplier tab or while the laptop sleeps.
document.addEventListener('visibilitychange',updateProgressAge);
window.addEventListener('pageshow',updateProgressAge);
const queryActive=context=>['pending','paused'].includes(context?.state);
function syncQueryButtons(){
 const paused=autoQuoteGate?.state==='paused';
 const active=queryActive(autoQuoteGate);
 extPanel.dataset.state=paused?'paused':active?'pending':'idle';
 $('extQuery').querySelector('span').textContent=active?'正在查询报价':'查询携程报价';
 $('extQuery').setAttribute('aria-busy',String(!!active));
 if(!active||paused){
  if(paused)$('extProgress').hidden=true;
  lastProgressAt=0;
  updateProgressAge();
 }
 if(!active){
  $('extProgress').hidden=true;
  $('extProgressBar').removeAttribute('value');
  $('extPlan').querySelector('[aria-current]')?.removeAttribute('aria-current');
 }
 if(paused&&!busy)$('run').disabled=$('priceSource').value!=='compare';
 for(const [id,disabled] of [['extResume',!paused||extBusy],['extCancel',!queryActive(autoQuoteGate)||extStopping],['extExport',!extObservations.length]]){
  // The optimizer temporarily disables all controls and resets them by data-locked.
  $(id).dataset.locked=String(disabled);
  $(id).disabled=disabled||busy;
 }
}
// A paused Ctrip search must not block a complete, independently checked
// comparison. The comparison module switches the active source on tab changes.
new MutationObserver(()=>{
 if(autoQuoteGate?.state==='paused'&&!busy)$('run').disabled=$('pane-compare').hidden;
}).observe($('pane-compare'),{attributes:true,attributeFilter:['hidden']});
function announceQuoteState(state){
 const message=$('extStatus').textContent;
 window.dispatchEvent(new CustomEvent('travel-query-state',{detail:{state,message}}));
}
function showReadback(results,checkedStays=[]){
 const priority=q=>Number(!!(q.evidence?.totalReconciled||q.evidence?.expandedOffer));
 const records=results.flatMap(r=>r.observations||[]).sort((a,b)=>priority(b)-priority(a));
 const labels={expanded_tax_included:'直飞经济舱展开含税价（行李另核）',listed_fare_from:'航班起价',listed_room_from:'酒店起价',nightly_average:'每晚均价',displayed_unspecified:'口径未明确',explicit_total:'页面总价（仍需核对）',checkout_payable:'整段在线支付金额',checkout_total:'单人机票含税总额'};
 const notes=results.map(r=>r.message).filter(Boolean);
 const receipts=$('quoteReceipts');
 receipts.hidden=!records.length&&!notes.length;
 if(receipts.hidden)receipts.open=false;
 const hotels=records.filter(q=>q.type==='hotel'&&q.evidence?.totalReconciled).length;
 const flights=records.filter(q=>q.type==='flight'&&(q.evidence?.expandedOffer||q.evidence?.fees)).length;
 const counts=[flights?flights+' 条航班':'',hotels?hotels+' 笔住宿账单':''].filter(Boolean);
 $('quoteReceiptLabel').textContent=counts.length?'查价记录 · '+counts.join('、'):'查价记录与提示';
 const scopes=new Map(results.flatMap(r=>(r.observations||[]).map(q=>[q,r.task])));
 $('extReadback').innerHTML=(notes.length?'<h3>查价结果</h3>'+notes.map(n=>`<p>${esc(n)}</p>`).join(''):'')+(records.length?'<h3>费用明细</h3><p>优先采用含税总价，机票已计入所选服务包费用。酒店仅有结算参考价时，自动计算会标出待核对项。</p>'+records.slice(0,30).map(q=>{
  const e=q.evidence,fees=e?.fees;
  let details=fees?`票价 ¥${fees.adult} ＋ 服务包 ¥${fees.services.reduce((s,x)=>s+x.price,0)} ＋ 机建 ¥${fees.airport} ＋ 燃油税 ¥${fees.fuel}`:'';
  if(fees&&Number.isFinite(e.appliedDiscount)&&e.appliedDiscount>0)details+='（已减 ¥'+e.appliedDiscount+'，已计入票价）';
  if(q.priceBasis==='checkout_payable'&&e?.totalReconciled){
   const checked=checkedStays.find(s=>s.city===q.city&&s.hotel===q.hotel&&s.roomType===q.roomType&&
    s.checkIn===q.checkIn&&s.checkOut===q.checkOut&&s.capturedAt===q.capturedAt&&s.totalPrice===q.totalPrice);
   const tax=checked?.taxCharge?checked.localTaxNote:TravelQuoteIngest.localTaxNote(scopes.get(q)||{},e);
   const breakdown=Array.isArray(e.nightly)&&Array.isArray(e.adjustments)?
    '逐晚 '+e.nightly.map(n=>n.date+' ¥'+n.price).join('、')+
     (e.adjustments.length?'，调整 '+e.adjustments.map(n=>(n<0?'−':'+')+'¥'+Math.abs(n)).join(' '):''):'';
   details=[breakdown,tax&&e.localTaxPending&&scopes.get(q)?.international&&['offer','checkout'].includes(e.taxSource)?'房费已含一般税费':'',tax||(!e.taxIncluded?'税费待核对':e.localTaxCny?'到店住宿税 ¥'+e.localTaxCny+'，合计 ¥'+((Math.round(e.onlinePayable*100)+Math.round(e.localTaxCny*100))/100):'已含税费'),
    e.accountDiscounts?.length?'优惠资格待核对：'+e.accountDiscounts.join('、'):'',e.extraFees?'另有收费待核对':''].filter(Boolean).join(' · ');
  }
  return `<div class="query-task">${esc(q.type==='flight'?[q.airline,q.number].filter(Boolean).join(' '):q.name||'酒店')}<br>${esc(q.roomType||'')} ${esc(q.departureDate||q.departure?.slice(0,10)||q.checkIn||'')} ${esc(q.departureTime||'')}<br>${esc(labels[q.priceBasis]||'口径未明确')}：¥${esc(q.displayedPrice??'未识别')}${details?'<br>'+esc(details):''}</div>`;
 }).join(''):'');
}
function extSignature(){const cities=currentCities();return JSON.stringify({cities:cities.map(c=>({id:c.id,name:c.name})),start:$('start').value,end:$('end').value,...($('includeFlex').checked?{flex:stations.map(s=>s.flex),...($('flexNights').checked?{flexNights:true}:{})}:{}),dates:stations.map(s=>({id:s.id,arrivalDate:s.arrivalDate,departureDate:s.departureDate})),party:{adults:1,children:0,rooms:1}});}
let cachedQuery;
function extPlan(){
 const signature=extSignature();
 if(cachedQuery?.signature!==signature){
  const plan=TravelQuery.build({home:{id:$('home').value,name:$('homeName').value},start:$('start').value,end:$('end').value,stations,includeFlex:$('includeFlex').checked,flexNights:$('flexNights').checked});
  cachedQuery={signature,plan};
 }
 return cachedQuery.plan;
}
const batchLimit=24;
function showFlex(plan,coverage){
 const summary=$('flexSummary'),box=$('flexPrices');
 box.replaceChildren();
 $('flexSettings').hidden=!$('includeFlex').checked;
 summary.textContent='';
 if(!plan?.dateOptions)return;
 const n=plan.tasks.length;
 summary.textContent=plan.dateOptions.length+' 种日期组合 · 合并为 '+n+' 项查询 · '+Math.ceil(n/batchLimit)+' 批。'+(coverage?'已齐 '+coverage.options.length+' 种，缺 '+coverage.missing+' 项报价。':'相同航班日期和住宿区间只查一次。');
 if(!coverage)return;
 const info=document.createElement('p');
 info.textContent='按出发日列出各段最低预算之和，含住宿及可折算的住宿税预留。未筛时刻衔接、优惠资格和预算上限，实际方案见生成结果。';
 box.append(info);
 for(const d of coverage.days){
  const row=document.createElement('div');
  row.className='query-task';
  row.textContent=d.date+' 出发 · '+d.covered+'/'+d.total+' 组合已齐';
  if(d.covered){
   const detail=document.createElement('div');
   detail.textContent='¥'+(d.cents/100).toLocaleString('zh-CN')+(d.reference?'（含参考价）':'')+' · '+d.nights.map((n,i)=>stations[i].name+' '+n+' 晚').join('、')+' · '+d.returnDate+' 返程';
   row.append(detail);
  }
  box.append(row);
 }
}
const trainCovers=t=>t.type==='flight'&&globalThis.TravelIntermodal?.covers(t);
const pricedDates=new WeakMap();
function itineraryCoverage(plan,data){
 const active=activeQuotes(data);
 const actual=globalThis.TravelIntermodal?.merge(active)||active;
 // A single-date query can also use a confirmed train in place of a flight.
 const fixed=[{route:[],nights:{},taskIndexes:plan.tasks.map((_,i)=>i)}];
 return TravelQuoteIngest.dateCoverage({tasks:plan.tasks,dateOptions:plan.dateOptions||fixed},actual);
}
function flexPricingRun(context){
 const data=context.automatic;
 if($('priceSource').value!=='auto'||!data?.automatic||data!==snapshot||
    !['ready','incomplete'].includes(autoQuoteGate?.state)||autoQuoteGate.signature!==data.automaticSignature||
    data.automaticSignature!==extSignature())return null;
 const plan=extPlan();
 if(!plan.dateOptions&&!plan.tasks.some(trainCovers))return null;
 const coverage=itineraryCoverage(plan,data),pricing=coverage.pricing;
 if(!pricing){
  if(context.batches?.length&&!context.planError&&!context.report.missing.length)return null;
  throw Error('没有日期组合拥有完整交通与住宿报价。请重试缺项或补录真实报价。');
 }
 TravelGA.validate(pricing);
 if(plan.dateOptions)pricedDates.set(pricing,coverage.options);
 return {pricing,source:pricing.checkoutReference?'checkout':'automatic'};
}
function applyFlexDates(pricing,c){
 if(!pricing.automatic||!$('includeFlex').checked||c.freeRoute)return;
 const options=pricing.comparison?pricing.comparisonDates:pricedDates.get(pricing);
 if(!options?.length)return;
 // For a domestic itinerary the first planned departure may be later than
 // the start of the holiday. Its first flight is the actual offset origin.
 const origin=options[0].offset;
 if(origin)c.start=addDays(c.start,origin);
 c.dateOptions=options.map(({route,nights,arrivalDates,offset})=>({route,nights,arrivalDates,offset:offset-origin}));
 c.flex=c.dateOptions.at(-1).offset;
 for(const [id,city] of Object.entries(c.cities)){
  city.min=14;city.max=1;
  for(const o of options){
   city.min=Math.min(city.min,o.nights[id]);city.max=Math.max(city.max,o.nights[id]);
  }
 }
}
function assertAutoQuotes(){
 if(!autoQuoteGate)return;
 if(autoQuoteGate.state==='incomplete'&&snapshot.manual&&autoQuoteGate.tasks?.length){autoQuoteGate.missing=TravelQuoteIngest.missingFromSnapshot(autoQuoteGate.tasks,snapshot);if(!autoQuoteGate.missing.length){autoQuoteGate.state='ready';snapshot.automaticReady=true;snapshot.automaticMissing=[];}}
 if(autoQuoteGate.state!=='ready')throw Error('本次查询尚无完整报价，已停止使用演示价格。请重新查询；需要测试界面时请明确选择“恢复演示数据”。'+(autoQuoteGate.missing?.length?'\n缺少：'+autoQuoteGate.missing.join('；'):''));
 if(autoQuoteGate.signature!==extSignature())throw Error('城市或日期已变化，请重新查询后生成行程，不能继续使用上一批报价。');
}
const surfaceFare=q=>['rail','highspeed','bus'].includes(q.mode);
function coverageLabel(t,{rows,reference}){
 if(!rows.length)return '缺价';
 if(t.type==='hotel')return reference?rows.length+' 条结算参考价，税费或优惠待核':rows.length+' 条整段住宿报价';
 const trains=rows.filter(surfaceFare).length,flights=rows.length-trains;
 return [flights?flights+' 条航班报价':'',trains?trains+' 条已核车票':''].filter(Boolean).join('、');
}
function extCodes(){
 syncQueryButtons();
 showFlex(null);
 try{
 const plan=extPlan(),{tasks}=plan;
 const coverage=snapshot.automatic&&snapshot.automaticSignature===extSignature()?itineraryCoverage(plan,snapshot):null;
 showFlex(plan,coverage);
 const html=tasks.map((t,i)=>{
  const flight=t.type==='flight';
  const title=flight?'机票 · '+t.fromName+' → '+t.toName:'酒店 · '+t.cityName;
  const dates=flight?'起飞 '+t.date+(t.arrivalDate?' · 当地抵达 '+t.arrivalDate:t.returnBy?' · 最晚回家 '+t.returnBy:''):'入住 '+t.checkIn+' · 退房 '+t.checkOut;
  const label=coverage?' · '+coverageLabel(t,coverage.byTask[i]):'';
  return `<div class="query-task">${esc(title+label)}<div>${esc(dates)}</div><a href="${esc(t.url)}" target="_blank" rel="noopener">查看携程</a></div>`;
 }).join('');
 const open=$('extPlan').querySelector('details')?.open;
 const fares=tasks.filter(t=>t.type==='flight').length;
 const route=[$('homeName').value,...stations.map(s=>s.name),$('homeName').value].map(esc).join(' → ');
 const dates=esc($('start').value)+' 至 '+esc($('end').value);
 const refs=coverage?.byTask.filter(d=>d.reference).length;
 const summary=coverage?'有报价 '+(tasks.length-coverage.missing)+' / '+tasks.length+' 项'+
  (refs?' · 其中 '+refs+' 项仅参考价':'')+(coverage.missing?' · 缺价 '+coverage.missing+' 项':''):
  fares+' 项机票 · '+(tasks.length-fares)+' 项住宿';
 $('extPlan').innerHTML='<details class="quote-fold"'+(open?' open':'')+'><summary><span><b>'+route+'</b><span>'+dates+
   '</span><span>'+summary+'</span></span></summary>'+html+'</details>';
 $('extQuery').disabled=extBusy;
 }catch(e){$('extPlan').innerHTML=`<p class="query-error">${esc(e.message)}</p>`;$('extQuery').disabled=true;}}
const hostedTravelSite='https://kashi486.github.io/xingjian-travel/';
const localFileNotice='本地文件无法连接报价扩展，请用 Chrome 或 Edge 打开行间正式站。';
function extCall(action,tasks,context){
 if(location.protocol==='file:')return Promise.reject(Error(localFileNotice));
 const id=crypto.randomUUID();
 if(action==='QUERY'&&context)context.queryId=id;
 const querying=action==='QUERY'||action==='RESUME';
 const count=querying?Math.min(batchLimit,context.requested.length-context.cursor):0;
 const timeout={HOTEL_POSITIONS:10500,PING:2500,WAKE_COMPANION:8000,CANCEL:4000}[action]||
  Math.max(240000,count*150000);
 return new Promise((resolve,reject)=>{
  const request={resolve,reject,context};
  const started=Date.now(),limit=started+2*timeout;
  let deadline=started+timeout;
  function expire(){
   if(extPending.get(id)!==request)return;
   const left=deadline-Date.now();
   if(left>0){request.timer=setTimeout(expire,left);return;}
   extPending.delete(id);
   reject(Error(action==='PING'?'未检测到扩展。请安装或更新后刷新本页，使用 Chrome 或 Edge。':'扩展响应超时，请重试。'));
  }
  if(querying){
   // A slow hotel checkout can consume the entire original batch allowance.
   // Leave at least four minutes after progress, subject to a fixed upper bound.
   // RESUME uses a new request id but progress retains the original query id.
   request.queryId=context.queryId;
   // A background tab can receive the reply before its overdue timer fires on wake.
   request.resolve=result=>{
    if(result?.status!=='cancelled'&&Date.now()>=limit)
     reject(Error('本批查询耗时过长，未采用过期结果，请重新查价。'));
    else resolve(result);
   };
   let lastIndex=-1;
   request.progress=(index,total)=>{
    if(total!==count||index<lastIndex||index>count||Date.now()>=limit)return false;
    lastIndex=index;
    deadline=Math.min(limit,Math.max(deadline,Date.now()+240000));
    return true;
   };
  }
  request.timer=setTimeout(expire,timeout);
  extPending.set(id,request);
  window.postMessage({channel:'xingjian-query-v1',id,action,tasks},location.origin);
 });
}
window.addEventListener('message',e=>{
 if(e.source!==window||e.origin!==location.origin)return;
 const m=e.data;
 if(m?.channel==='xingjian-progress-v1'){
  if(autoQuoteGate?.state!=='pending'||!m.id||m.id!==autoQuoteGate.queryId)return;
  if(!Number.isInteger(m.index)||!Number.isInteger(m.total)||m.index<0||m.total<=0)return;
  const pending=[...extPending.values()].find(p=>p.context===autoQuoteGate&&p.queryId===m.id);
  if(!pending?.progress(m.index,m.total))return;
  const step=Math.min(m.index+1,m.total);
  const cursor=autoQuoteGate.cursor||0,all=autoQuoteGate.requested||[];
  const task=all[cursor+step-1];
  if(task&&Number.isInteger(step)&&step>0){
   const meter=$('extProgressBar');
   meter.max=all.length;meter.value=cursor+step;
   meter.setAttribute('aria-valuetext','正在查询第 '+(cursor+step)+' 项，共 '+all.length+' 项');
   $('extProgress').hidden=false;
   markProgress(cursor+step,all.length);
   const index=autoQuoteGate.tasks.findIndex(t=>t.url===task.url);
   const rows=$('extPlan').querySelectorAll('.query-task');
   for(const row of rows)row.removeAttribute('aria-current');
   rows[index]?.setAttribute('aria-current','step');
  }
  if(typeof m.message==='string'&&m.message.trim())$('extStatus').textContent=(autoQuoteGate.batchLabel||'')+m.message;
  return;
 }
 if(m?.channel!=='xingjian-result-v1'||!extPending.has(m.id))return;
 const p=extPending.get(m.id);clearTimeout(p.timer);extPending.delete(m.id);
 p.resolve(m.result??{status:'error',message:'扩展返回的数据异常，请重新查询。'});
});
function endQuoteQuery(context,state,message){
 if(!context||context!==autoQuoteGate)return;
 context.state=state;
 // Restore only the already validated data. A changed itinerary remains
 // ineligible until the saved signature matches the form again.
 const previous=gateFromSnapshot();
 autoQuoteGate=previous||{state,signature:context.signature};
 const retained=previous&&previous.signature===extSignature();
 // Users may have generated a comparison from confirmed prices while the
 // extension was waiting for login. Keep the displayed plan's own source.
 const comparison=state!=='stale'&&result?.pricing?.comparison&&result.plans?.length;
 const badge=$('modeBadge'),source=$('source');
 const visible=comparison&&{badge:badge.textContent,source:source.textContent};
 if(retained){
  manualBadge();
  message+=previous.state==='ready'?' 保留此前完整报价，可重新生成行程。':' 保留此前记录，可继续补齐缺项。';
 }else badge.textContent='尚无本次行程报价';
 if(visible){
  badge.dataset.previous=badge.textContent;source.dataset.previous=source.textContent;
  badge.textContent=visible.badge;source.textContent=visible.source;
 }
 if(state==='stale'||!retained){
  extObservations=[];showReadback([]);
 }else if(context.previousObservations){
  extObservations=context.previousObservations;showReadback(extObservations);
 }
 $('status').className=state==='failed'?'error':'';
 $('status').textContent=$('extStatus').textContent=message;
 $('run').disabled=extStopping;
 syncQueryButtons();
}
async function stopQuoteQuery(context,stale=false){
 if(!queryActive(context)||context!==autoQuoteGate||extStopping)return;
 extStopping=extBusy=true;
 // Resolve the outstanding local request even if the extension stopped responding.
 for(const [id,p] of extPending)if(p.context===context){
  clearTimeout(p.timer);extPending.delete(id);p.resolve({status:'cancelled'});
 }
 const reason=stale?'查询期间城市或日期已变化，未采用旧结果，请重新查询。':'已取消查询。';
 endQuoteQuery(context,stale?'stale':'cancelled',context.queryId?'正在停止本次查询…':reason);
 const restored=autoQuoteGate;
 try{
  if(!context.queryId)return;
  const r=await extCall('CANCEL',{queryId:context.queryId});
  if(restored!==autoQuoteGate)return;
  if(r.status!=='cancelled'&&r.code!=='expired')throw Error(r.message||'扩展未确认取消。');
  const suffix=restored.state==='ready'&&restored.signature===extSignature()?' 保留此前完整报价，可重新生成行程。':'';
  $('status').textContent=$('extStatus').textContent=(stale||r.status==='cancelled'?reason:r.message)+suffix;
 }catch(err){
  if(restored===autoQuoteGate){
   $('status').className='error';
   $('status').textContent=$('extStatus').textContent='已忽略原任务的后续结果。'+err.message+' 请检查扩展后重新查询。';
  }
 }finally{
  if(restored===autoQuoteGate)$('run').disabled=busy;
  extStopping=extBusy=false;extCodes();
  if(restored===autoQuoteGate)announceQuoteState($('status').className==='error'?'failed':context.state);
 }
}
// Keep the bridge's 24-task limit. A suspended batch resumes in place before
// the next one starts. Only results belonging to that exact slice may enter it.
async function runQuoteBatches(context,resume=false){
 const {requested,collected}=context;
 const total=Math.ceil(requested.length/batchLimit);
 while(context.cursor<requested.length){
  if(context!==autoQuoteGate||context.state==='cancelled')return;
  if(context.signature!==extSignature())return extResult({status:'stale'},context);
  const batch=requested.slice(context.cursor,context.cursor+batchLimit);
  const label=context.supplement?'补查 · ':total>1?'第 '+(1+context.cursor/batchLimit)+' / '+total+' 批 · ':'';
  context.batchLabel=label;
  $('extStatus').textContent=label+'正在查询 '+batch.length+' 项报价。';
  // A fresh batch is pending, but the supplier has not reported its first step.
  $('extProgress').hidden=false;
  $('extProgressBar').removeAttribute('value');
  $('extProgressBar').removeAttribute('aria-valuetext');
  $('extProgressCount').textContent='等待扩展返回进度';
  $('extUpdated').parentElement.hidden=true;
  lastProgressAt=Date.now();updateProgressAge();
  let response;
  try{response=await extCall(resume?'RESUME':'QUERY',resume?{queryId:context.queryId}:batch,context)}
  catch(err){
   if(context!==autoQuoteGate)return;
   let message=err.message;
   try{
    const stopped=await extCall('CANCEL',{queryId:context.queryId});
    if(stopped.status!=='cancelled'&&stopped.code!=='expired')message+=' 扩展未确认停止。';
   }catch{message+=' 扩展未确认停止。';}
   response={status:'failed',message};
  }
  resume=false;
  if(context!==autoQuoteGate||context.state==='cancelled'||context.signature!==extSignature())
   return extResult({status:'stale'},context);
  const paused=['login_required','verification_required','page_changed'].includes(response.status);
  if(!paused)delete context.queryId;
  if(Array.isArray(response.results)&&(paused||['completed','error','failed'].includes(response.status))){
   const allowed=new Set(batch.map(t=>t.url));
   for(const item of response.results)if(allowed.has(item?.task?.url))collected.set(item.task.url,item);
  }
  if(paused){
   context.wasPaused=true;
   return extResult({...response,results:[...collected.values()]},context);
  }
  if(response.status==='completed'&&!Array.isArray(response.results))
   response={status:'error',message:'未收到可读取的报价记录，请重新查询。'};
  if(response.status!=='completed'){
   if(response.status==='cancelled'||!collected.size)return extResult({status:'failed',message:response.message||'查询未完成，请重新查询。'},context);
   context.interrupted=(label||'本批')+(response.message||'查询中断')+'。查询未全部完成，仅处理已返回的记录。';
   break;
  }
  context.cursor+=batchLimit;
 }
 const results=[...collected.values()];
 lastProgressAt=0;updateProgressAge();
 $('extProgress').hidden=true;
 delete context.collected;delete context.requested;delete context.batchLabel;
 return extResult({status:'completed',results,requested},context);
}
// The extension checks only a few products per search. Exclude times it has
// already priced to give earlier arrivals or later departures a chance.
const clockMinute=s=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s)?Number(s.slice(0,2))*60+Number(s.slice(3)):NaN;
function anotherFlightWindow(t,flights,returning){
 const {earliest,latest}=t.flightWindow;
 const before=Math.min(...flights.map(f=>clockMinute(f.arrival.slice(11))))-1;
 const after=Math.max(...flights.map(f=>clockMinute(f.departure.slice(11))))+1;
 const early=before>=0&&before<latest&&(t.international||before>earliest)&&{earliest,latest:before};
 const late=after<1440&&after>earliest&&(t.international||after<latest)&&{earliest:after,latest};
 return returning?late||early:early||late;
}
// Domestic list rows sometimes carry only starting prices. If several times
// were visible, search the earlier-arriving or later-departing half next.
// No amount or product from this list ever becomes a fare.
function missingSearch(t,item){
 if(t.type!=='flight'||t.international||!Array.isArray(item.observations))return t;
 const {earliest,latest}=t.flightWindow,returning=t.to===$('home').value;
 const slots=new Set();
 for(const q of item.observations){
  if(q?.type!=='flight'||q.departureDate!==t.date||q.nextDay)continue;
  const dep=clockMinute(q.departureTime),arr=clockMinute(q.arrivalTime);
  if(dep>=earliest&&arr<=latest&&dep<arr)slots.add(returning?dep:arr);
 }
 if(slots.size<4)return t;
 const ordered=[...slots].sort((a,b)=>returning?b-a:a-b);
 const cutoff=ordered[Math.ceil(ordered.length/2)-1];
 return {...t,flightWindow:returning?{earliest:cutoff,latest}:{earliest,latest:cutoff}};
}
function supplementTasks(context,response){
 if(context.retryTasks||context.interrupted||context.wasPaused||!response.requested||
    context.signature!==extSignature()||response.results.length!==response.requested.length)return [];
 const fill=context.autoFill&&$('extAutoFill').checked;
 const expand=context.moreFlights&&$('extMoreFlights').checked;
 if(!fill&&!expand)return [];
 // A completed bridge request may still carry a page mismatch or challenge.
 // In particular the international adapter uses one message for unfinished
 // headers, mismatched itineraries and blocked pages. Never retry those here.
 const blocked=/验证|登录|风控|访问异常|被拒绝|频繁|whaleguard|售罄|跳转|变化|不匹配|不符|未核对当地日期|未核对 1 成人/i;
 if(response.results.some(item=>!['adapter_pending','observations_only','complete_quote'].includes(item.status)||blocked.test(item.message)))return [];
 const results=new Map(response.results.map(item=>[item.task.url,item]));
 const {byTask}=itineraryCoverage(extPlan(),snapshot);
 const missing=[],more=[];
 for(const [i,t] of response.requested.entries()){
  const {rows}=byTask[i],item=results.get(t.url);
  if(!rows.length){
   if(fill&&item&&item.status!=='complete_quote')missing.push(missingSearch(t,item));
   continue;
  }
  if(!expand||t.type!=='flight')continue;
  const flights=rows.filter(q=>!surfaceFare(q));
  if(!flights.length)continue;
  const flightWindow=anotherFlightWindow(t,flights,t.to===$('home').value);
  if(flightWindow)more.push({task:{...t,flightWindow},count:flights.length});
 }
 more.sort((a,b)=>a.count-b.count);
 return missing.concat(more.map(o=>o.task)).slice(0,3);
}
async function extResult(r,context=autoQuoteGate){
 if(!context||context!==autoQuoteGate)return;
 if(!queryActive(context))return;
 if(r.status==='stale'||context.signature!==extSignature())return stopQuoteQuery(context,true);
 const paused=['login_required','verification_required','page_changed'].includes(r.status);$('extResume').disabled=!paused;
 if(r.results){
  const expectedUrls=new Set((context.retryTasks||context.tasks).map(t=>t.url));
  const baseline=context.supplement?context.previousObservations:extObservations;
  const byUrl=new Map(baseline.map(item=>[item.task.url,item]));
  for(const item of r.results)if(expectedUrls.has(item?.task?.url)){
   const first=context.supplement&&byUrl.get(item.task.url);
   byUrl.set(item.task.url,first?{...item,observations:[...(first.observations||[]),...(item.observations||[])],
    quotes:[...(first.quotes||[]),...(item.quotes||[])]}:item);
  }
  extObservations=[...byUrl.values()];showReadback(extObservations);$('extExport').disabled=!extObservations.length;
 }
 if(paused){
  context.state='paused';
  $('extResume').textContent=r.code==='tab_lost'?'继续查询当前项':'登录或验证后继续';
  $('modeBadge').textContent='查询已暂停';
  $('status').textContent=$('extStatus').textContent=(context.batchLabel||'')+(r.message||'请完成携程登录或验证后继续。');
  return;
 }
 if(r.status!=='completed')return endQuoteQuery(context,'failed','本次查询未完成。'+(r.message||'没有导入新报价。'));
 const report=TravelQuoteIngest.ingest(context,r.results,snapshot);TravelGA.validate(report.snapshot);
 if(report.snapshot.hotelCheckoutCandidates?.length)showReadback(extObservations,report.snapshot.hotelCheckoutCandidates);
 const saved=snapshot.automatic&&snapshot.automaticSignature===context.signature;
 if(saved&&!report.ready){
  // A refresh with no usable route must not replace a usable saved one.
  // Never mix prices from two full refreshes. A deliberate retry fills gaps only.
  const plan=extPlan();
  const lostRoute=itineraryCoverage(plan,snapshot).pricing&&!itineraryCoverage(plan,report.snapshot).pricing;
  const noNewRows=!report.counts.flights&&!report.counts.hotels&&!report.snapshot.hotelCheckoutCandidates?.length;
  if(lostRoute||noNewRows){
   const message=(context.interrupted||'')+'本次未取得可用的完整报价，缺少 '+report.missing.length+' 项。'+(report.issues[0]||'');
   return endQuoteQuery(context,'failed',message);
  }
 }
 delete context.previousObservations;
 context.state=report.ready?'ready':'incomplete';context.missing=report.missing;
 if(typeof rememberPricing==='function')rememberPricing(snapshot);
 snapshot={...report.snapshot,...(snapshot.freshSearchSince?{freshSearchSince:snapshot.freshSearchSince}:{}),automaticReady:report.ready,automaticSignature:context.signature,automaticTasks:context.tasks,automaticMissing:report.missing};
 if(typeof rememberPricing==='function')rememberPricing(snapshot);
 homeRegion();rules();invalidate();quoteOptions();manualBadge();$('run').disabled=false;
 let saveWarning='';try{writeLocal();}catch{saveWarning=' 本机保存失败，当前内存中数据仍可使用，请下载备份。';}
 window.dispatchEvent(new Event('travel-quote-updated'));
 const bills=(snapshot.hotelCheckoutCandidates||[]).filter(TravelQuoteIngest.ctripCandidate).length;
 const extra=supplementTasks(context,r);
 if(extra.length){
  // Persist the first round before starting this single bounded follow-up.
  // Cancellation, a pause or a failed read can then restore the same ledger.
  Object.assign(context,{state:'pending',previousObservations:extObservations,retryTasks:extra,
   requested:extra,cursor:0,collected:new Map(),supplement:{count:extra.length,...report.counts,bills}});
  $('run').disabled=true;
  $('status').textContent='首轮报价已保留，正在补查 '+extra.length+' 项。'+saveWarning;
  $('modeBadge').textContent='正在补查';
  extCodes();
  return runQuoteBatches(context);
 }
 let extraNote='';
 if(context.supplement&&!context.interrupted){
  const prev=context.supplement;
  const gains=[[report.counts.flights-prev.flights,'条航班'],[report.counts.hotels-prev.hotels,'条整段住宿报价'],
   [bills-prev.bills,'笔待核住宿账单']].filter(([n])=>n>0).map(([n,label])=>n+' '+label);
  extraNote='已补查 '+prev.count+' 项，'+(gains.length?'新增 '+gains.join('、'):'未新增报价')+'。';
 }
 const counts=(context.interrupted||'')+extraNote+(report.counts.flights||report.counts.hotels||bills?
  `已取得 ${report.counts.flights} 条航班、${report.counts.hotels} 条已核税整段住宿报价。`+
  (bills?`另有 ${bills} 条整段住宿账单已对账，税费或优惠资格待核实。`:''):'未取得完整含税报价。');
 if($('priceSource').value==='auto'&&($('includeFlex').checked||context.tasks.some(trainCovers))){
  const plan=extPlan(),coverage=itineraryCoverage(plan,snapshot);
  showFlex(plan,coverage);
  if(coverage.pricing){
   const summary=' 可计算 '+coverage.options.length+' / '+(plan.dateOptions?.length||1)+' 种日期组合。'+
    (coverage.missing?'仍缺 '+coverage.missing+' 项报价，可单独重试。':'');
   $('modeBadge').textContent=coverage.pricing.checkoutReference?'结算参考价 · 税费待核对':'已取得完整日期组合';
   await runCollectedQuotes(counts+summary,saveWarning);
   return;
  }
 }
 if(!report.ready){
  const auto=$('priceSource').value==='auto';
  const pending=auto?TravelQuoteIngest.missingReferenceTasks(context.tasks,snapshot).filter(t=>!trainCovers(t)):null;
  const missing=auto?TravelQuoteIngest.missingFromSnapshot(pending,snapshot):report.missing;
  const relevant=issue=>missing.some(label=>String(issue).startsWith(label+'：'));
  const issues=[...report.issues.filter(relevant),...report.issues.filter(x=>!relevant(x))];
  const retryHint='保持行程不变，再点“查询携程报价”只重查缺项。';
  const message=counts+(missing.length?(auto?' 自动排程尚缺 ':' 还缺 ')+missing.length+' 项报价：'+missing.join('；')+'。'+retryHint+'不使用示例价。':'')+
   (issues.length?'\n采集提示：\n· '+issues.map(x=>String(x).replace(/。$/,'')).join('\n· '):'');
  $('extStatus').textContent=message+saveWarning;
  const review=TravelQuoteIngest.reviewMessage(context.tasks,snapshot);
  $('status').className=review?'':'error';$('status').textContent=review||message;
  if(auto&&!pending.length){
   $('extStatus').textContent=review+' 正在按参考价计算。'+saveWarning;
   await $('run').onclick();
   if(!result?.plans?.length)$('extStatus').textContent='已尝试按酒店结算参考价计算。'+$('status').textContent+saveWarning;
  }
  return;}
 await runCollectedQuotes(counts,saveWarning);
}
window.addEventListener('travel-plan-selected',()=>{
 const pricing=result?.pricing;
 if(!pricing?.checkoutReference)return;
 const preview=pricing.hotelStays.filter(h=>h.provenance?.verification==='reconciled_checkout_estimate').length;
 $('extStatus').textContent=(result.config.positionNotice||'')+'本次使用 '+pricing.flights.length+' 条航班、'+pricing.hotelStays.length+' 条整段住宿，其中 '+preview+' 条采用结算参考价。'+quoteStatus(pricing);
});
async function runCollectedQuotes(counts,saveWarning=''){
 const choice=$('priceSource').value;
 if(choice==='snapshot'||choice==='compare'){
  $('status').className='';
  $('status').textContent=$('extStatus').textContent=counts+
   (choice==='compare'?' 请在「携程核价」中查看各段报价并生成行程。':' 已选择导入快照，使用携程报价请切换到自动选择。')+saveWarning;
  return;
 }
 $('extStatus').textContent=counts+' 正在自动计算行程…'+saveWarning;
 await $('run').onclick();
 $('extStatus').textContent=counts+(result?.plans?.length?(result.config.positionNotice||' 已按本批报价生成参考行程。'):' 未生成行程。'+$('status').textContent)+' 库存与成交价尚未核实。'+saveWarning;
}
$('extPing').onclick=async()=>{
 try{
  const r=await extCall('PING');
  if(r.status!=='connected')throw Error(r.message||'未连接到扩展。');
  showExtensionVersion(r.version);
  if(!queryActive(autoQuoteGate))$('extStatus').textContent='扩展 '+r.version+' 已连接。部分页面可能需要手动核价。';
 }catch(e){
  await showExtensionVersion(null);
  if(!queryActive(autoQuoteGate))$('extStatus').textContent=e.message;
 }
};
function queryError(context,error){
 if(!context){$('extStatus').textContent=error.message;return;}
 if(context!==autoQuoteGate)return;
 endQuoteQuery(context,'failed','查询未完成。'+error.message);
 if(['missing','outdated'].includes($('extConnection').dataset.state)){
  $('extConnection').open=true;
  if(!$('pane-ext').hidden)$('extConnection').scrollIntoView({block:'nearest'});
 }
}
function finishQuoteRequest(context){
 if(context&&context!==autoQuoteGate&&queryActive(autoQuoteGate))return;
 if(!extStopping)extBusy=false;
 extCodes();
 if(!extStopping&&context&&!['cancelled','stale'].includes(context.state))
  announceQuoteState(context.interrupted?'incomplete':context.state);
}
$('extQuery').onclick=async()=>{
 if(extBusy||busy)return;
 if(autoQuoteGate?.state==='paused'&&autoQuoteGate.signature!==extSignature())await stopQuoteQuery(autoQuoteGate,true);
 if(autoQuoteGate?.state==='paused'){$('extStatus').textContent='已有暂停的查询，请先点击“继续”或“取消查询”。';return;}
 let context;try{
  const {tasks}=extPlan(),signature=extSignature();
  const retry=snapshot.automatic && !snapshot.automaticReady && snapshot.automaticSignature===signature;
  context={tasks,cities:currentCities(),party:{adults:1,children:0,rooms:1},signature,state:'pending',
   autoFill:$('extAutoFill').checked,moreFlights:$('extMoreFlights').checked};
  if(snapshot.automaticSignature===signature)context.previousObservations=extObservations;
  const missing=retry?($('priceSource').value==='auto'?TravelQuoteIngest.missingReferenceTasks(tasks,snapshot).filter(t=>!trainCovers(t)):TravelQuoteIngest.missingTasks(tasks,snapshot)):[];
  // Once a whole reference batch is usable, an explicit query should refresh it.
  if(missing.length)context.retryTasks=missing;
  else{extObservations=[];showReadback([]);$('extExport').disabled=true;}
  window.dispatchEvent(new Event('travel-route-used'));
  autoQuoteGate=context;
  invalidate();extBusy=true;$('run').disabled=true;$('extQuery').disabled=true;$('modeBadge').textContent='正在查价';$('status').textContent='正在查询报价，完整数据返回后会自动开始计算。';
  syncQueryButtons();$('status').className='';$('extStatus').textContent='正在检测扩展…';
  const ping=await extCall('PING',undefined,context);
  if(context!==autoQuoteGate || context.state==='cancelled')return;
  if(ping.status!=='connected'||!['compatible','newer','updateAvailable'].includes(ExtensionCompatibility.state(ping.version,{minimum:'0.19.1',latest:'0.19.1'})))throw Error(ping.message||'请先安装 0.19.1 或更新版本，重新加载扩展并刷新网页。');
  const constraints=config();
  if(tasks.some(t=>t.international)&&!ping.internationalFares)throw Error('请更新并重新加载机酒扩展，然后刷新网页。');
  const instant=Date.now();
  const requested=(context.retryTasks||tasks).map(t=>{
   if(t.type!=='flight')return t;
   const now=TravelWorld.localStamp(t.fromName,instant),today=now.toISOString().slice(0,10);
   const minuteNow=now.getUTCHours()*60+now.getUTCMinutes()+1;
   const first=t.from===constraints.home;
   const earliestLeave=Math.max((first?constraints.homeLeave:constraints.leave)*60,t.date===today?minuteNow:0,
     first?0:(23+constraints.rest-24)*60);
   // Actual airport and hotel are only known after quote collection.
   const auto=$('airportMode').value==='auto'&&!['manual','offline'].includes($('routingMode').value);
   const reserve=id=>auto&&(id!==constraints.home||$('homePoint').value.trim())?0:constraints.ground;
   const earliest=Math.min(1440,Math.ceil(earliestLeave+60*(reserve(t.from)+constraints.buffer)));
   const arrivalHour=t.to===constraints.home?constraints.homeArrive:constraints.arrive;
   const latest=Math.max(0,Math.floor(60*(arrivalHour-reserve(t.to))-TravelJourney.exit(constraints,t,t.fromName,t.toName)));
   return {...t,flightWindow:{earliest,latest}};
  });
  Object.assign(context,{requested,cursor:0,collected:new Map()});
  await runQuoteBatches(context);
 }catch(e){queryError(context,e);}
 finally{finishQuoteRequest(context);}
};
$('extResume').onclick=async()=>{
 const context=autoQuoteGate;
 if(extBusy||busy||context?.state!=='paused'||!context.requested)return;
 if(context.signature!==extSignature())return stopQuoteQuery(context,true);
 extBusy=true;context.state='pending';syncQueryButtons();
 $('extQuery').disabled=$('run').disabled=true;
 $('modeBadge').textContent='正在采集';
 $('status').textContent='正在继续原查询。';
 try{
  await runQuoteBatches(context,true);
 }catch(e){queryError(context,e);}
 finally{finishQuoteRequest(context);}
};
$('extCancel').onclick=()=>{if(!busy)return stopQuoteQuery(autoQuoteGate);};
$('extExport').onclick=()=>download('ctrip-query-records.json',{capturedAt:new Date().toISOString(),status:'query_records_not_inventory_verification',results:extObservations});
function gateFromSnapshot(){
 if(!snapshot.automatic)return null;
 return {state:snapshot.automaticReady?'ready':'incomplete',signature:snapshot.automaticSignature,tasks:snapshot.automaticTasks,missing:snapshot.automaticMissing};
}
const extBaseSetup=setup;setup=function(){
 if(queryActive(autoQuoteGate))void stopQuoteQuery(autoQuoteGate,true);
 if(typeof resetPricingSelection==='function')resetPricingSelection(snapshot);
 if(snapshot.automatic&&snapshot.automaticSignature){
  // Restore both controls along with a locally saved, partly priced search.
  // The signature is verified again after setup installs the saved stations.
  let prefs;
  try{prefs=JSON.parse(snapshot.automaticSignature)}catch{}
  $('includeFlex').checked=Array.isArray(prefs?.flex);
  $('flexNights').checked=$('includeFlex').checked&&prefs?.flexNights===true;
 }else if(!$('includeFlex').checked)$('flexNights').checked=false;
 autoQuoteGate=gateFromSnapshot();extObservations=[];showReadback([]);$('extExport').disabled=true;
 extBaseSetup();$('run').disabled=false;extCodes();
};
function quoteFormChanged(){
 if(queryActive(autoQuoteGate)&&autoQuoteGate.signature!==extSignature())void stopQuoteQuery(autoQuoteGate,true);
 if(!extBusy)extCodes();
}
window.addEventListener('travel-config-change',quoteFormChanged);
for(const target of [document.querySelector('aside'),$('demo'),$('import'),$('qRestore'),$('includeFlex'),$('flexNights')])target.addEventListener('change',quoteFormChanged);
for(const target of [$('addCity'),$('cityRules'),$('demo'),$('qRestore'),$('qSave'),$('qList')])target.addEventListener('click',quoteFormChanged);extCodes();

function linkToHostedTravel(node){
 const link=document.createElement('a');
 link.href=hostedTravelSite;link.target='_blank';link.rel='noopener noreferrer';link.textContent='打开行间正式站 ↗';
 node.replaceChildren(localFileNotice,' ',link);
}
const extensionBanner=document.createElement('div');
extensionBanner.id='extensionCompatibility';extensionBanner.className='hint';extensionBanner.setAttribute('role','status');
extensionBanner.textContent='正在检测报价扩展…';
document.querySelector('header').after(extensionBanner);
const extensionVersions=location.protocol==='file:'?Promise.resolve({minimum:'0.19.1',latest:'0.19.1'}):fetch('extension-version.json',{cache:'no-cache'}).then(r=>{
 if(!r.ok)throw Error('版本清单未加载');
 return r.json();
}).catch(()=>null);
async function showExtensionVersion(installed){
 try {
  const versions=await extensionVersions;
  if(!versions)throw Error('版本清单不可用');
  const state=installed?ExtensionCompatibility.state(installed,versions):'missing';
  const messages={outdated:'本机文件同步后请重新加载扩展，或更新商店版。',unknown:'无法匹配版本，请检查扩展。',newer:'插件较新，请刷新网站以更新页面。',compatible:'机酒报价协议兼容。',updateAvailable:'当前兼容，可更新插件。',missing:'尚未连接。使用插件采集前请安装或刷新页面。'};
  extensionBanner.dataset.version=installed||'';
  extensionBanner.dataset.state=state;
  extensionBanner.textContent='机酒插件 '+(installed||'未检测到')+' · 网站最低要求 '+versions.minimum+' · '+messages[state];
  if(!installed&&location.protocol==='file:')linkToHostedTravel(extensionBanner);
  for(const link of $('extConnection').querySelectorAll('a[download]'))link.search='?v='+encodeURIComponent(versions.latest);
 } catch {extensionBanner.dataset.state='unknown';extensionBanner.textContent='无法读取插件版本要求，请刷新重试。';}
}
let handshakeSequence=0;
const companionStatus=document.createElement('div');
companionStatus.id='companionStatus';companionStatus.className='hint';companionStatus.setAttribute('role','status');
extensionBanner.after(companionStatus);
async function handshakeExtension(){
 const sequence=++handshakeSequence;
 let reply;
 try{reply=await extCall('PING');}catch{}
 if(sequence!==handshakeSequence)return;
 await showExtensionVersion(reply?.status==='connected'?reply.version:null);
 if(sequence!==handshakeSequence)return;
 if(!reply?.localWake){
  if(location.protocol==='file:'){companionStatus.textContent='';return;}
  companionStatus.textContent=reply?.status==='connected'?'本机识别自动启动需要 0.8.1 或更新的本机版扩展。':'本机识别需要先连接行间的本机版扩展。';
  return;
 }
 companionStatus.textContent='正在唤起本机识别服务…';
 let state;
 try{state=(await extCall('WAKE_COMPANION')).status;}catch{state='offline';}
 if(sequence!==handshakeSequence)return;
 const messages={ready:'本机识别服务已就绪。',permission_needed:'打开行间扩展 → 账号与本机配对 → 允许行间打开时连接本机服务，再刷新此页。',offline:'未连接到本机识别服务。在 Mac 上首次使用请下载本机识别服务，运行「安装按需启动.command」后刷新。'};
 companionStatus.textContent=messages[state]||messages.offline;
 if(state==='offline'){
  const link=document.createElement('a');link.href=$('extConnection').querySelector('a[href^="xingjian-companion.zip"]').href;link.download='xingjian-companion.zip';
  link.textContent='下载 Mac 本机服务';companionStatus.append(' ',link);
 }
 if(state!=='ready'){
  const retry=document.createElement('button');retry.type='button';retry.textContent='重新检测本机服务';
  retry.addEventListener('click',handshakeExtension,{once:true});companionStatus.append(' ',retry);
 }
}
window.addEventListener('message',e=>{
 if(e.source===window && e.origin===location.origin && e.data?.channel==='xingjian-bridge-ready')handshakeExtension();
});
handshakeExtension();

for(const id of ['includeFlex','flexNights'])$(id).addEventListener('change',()=>{
 if(!$('includeFlex').checked)$('flexNights').checked=false;
 extCodes();invalidate();
});
window.addEventListener('travel-intermodal-change',()=>{if(!extBusy)extCodes()});
$('cityRules').addEventListener('change',e=>{if(e.target.dataset.field==='flex')extCodes();});
