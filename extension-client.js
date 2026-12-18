'use strict';
const extPanel=document.createElement('section');extPanel.className='card extension-panel';extPanel.innerHTML=`<div class="title"><h2>携程查价</h2><span>1 位成人 · 1 间房</span></div>
<label class="check"><input id="includeFlex" type="checkbox">弹性日期比价 · 同时查询可推迟日期</label>
<div id="flexSettings" hidden>
 <label class="check"><input id="flexNights" type="checkbox">允许各站增减 1 晚（每站 1 至 14 晚）</label>
 <p id="flexSummary" role="status"></p>
 <div id="flexPrices"></div>
</div>
<div class="actions"><a class="filebutton" href="xingjian-extension.zip" download>下载本机扩展</a><a class="filebutton" href="xingjian-companion.zip" download>下载本机服务</a><a class="filebutton" href="extension-install.txt" target="_blank" rel="noopener">安装说明</a><button id="extPing">检测扩展</button></div>
<div id="extPlan" aria-live="polite"></div>
<div class="actions"><button id="extQuery" class="primary">查询携程报价</button><button id="extResume" disabled>登录或验证后继续</button><button id="extCancel">取消查询</button><button id="extExport" disabled>下载查询记录</button></div>
<div id="extReadback" aria-live="polite"></div>
<p id="extStatus" role="status" aria-live="polite">请在此浏览器登录携程。查价不会下单，完成后只关闭本次自动打开的页面。</p>
<details class="help"><summary>查询范围与费用</summary>
<p>扩展按行程顺序查价，自动导入完整报价。国内首程查首站到达日，境外首程查最早出发日。后续航段和返程查上一站离开日，酒店按入住和退房日期查询。</p>
<p>弹性日期按各站允许的推迟天数和假期余量计算。调整住宿晚数时保留跨日航班的当地日期差，后续入住日仍须在各站范围内。每批最多查询 24 项，有完整报价的日期可先参与计算。</p>
<p>扩展初筛航班，生成时再按实际接驳核对时间。自动查价只覆盖部分直飞航班和住宿，页面结果以核验成功的候选为准。</p>
<p>国内航班核对套餐、机建和燃油费，境外航班按含税套餐估算。扩展读取酒店位置、逐晚房费、优惠和整段总额。境外只选独立客房，排除床位、胶囊房和限定人群房型。</p>
<p>自动计算优先使用含税总价。酒店只有整段结算参考价时，按已核对的在线支付额估算。缺项不以示例价补齐。当地花费按各站填写的金额计算。</p>
<p>请在预订前核对库存、成交价、行李、优惠资格及到店另付的税费。<a href="data-sources.txt" target="_blank" rel="noopener">城市目录与来源</a></p></details>`;
document.querySelector('.results .notice').after(extPanel);
let extObservations=[],extBusy=false,autoQuoteGate=null;const extPending=new Map();
function showReadback(results){
 const records=results.flatMap(r=>r.observations||[]).sort((a,b)=>Number(!!b.evidence?.totalReconciled)-Number(!!a.evidence?.totalReconciled));
 const labels={expanded_tax_included:'直飞经济舱含税套餐参考价（行李另核）',listed_fare_from:'航班起价',listed_room_from:'酒店起价',nightly_average:'每晚均价',displayed_unspecified:'口径未明确',explicit_total:'页面总价（仍需核对）',checkout_payable:'预订页在线支付全程金额（含税依据另核对）',checkout_total:'所选套餐含税总额'};
 const notes=results.map(r=>r.message).filter(Boolean);
 $('extReadback').innerHTML=(notes.length?'<h3>查价结果</h3>'+notes.map(n=>`<p>${esc(n)}</p>`).join(''):'')+(records.length?'<h3>费用明细</h3><p>优先采用含税总价，机票已计入所选服务包费用。酒店仅有结算参考价时，自动计算会标出待核对项。</p>'+records.slice(0,30).map(q=>{
  const fees=q.evidence?.fees,details=fees?`票价 ¥${fees.adult} ＋ 服务包 ¥${fees.services.reduce((s,x)=>s+x.price,0)} ＋ 机建 ¥${fees.airport} ＋ 燃油税 ¥${fees.fuel}`:'';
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
 info.textContent='按出发日列出各段最低报价之和，含住宿。未筛时刻衔接、优惠资格及预算，实际方案见生成结果。';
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
 const actual=globalThis.TravelIntermodal?.merge(data)||data;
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
 const options=pricedDates.get(pricing)||(pricing.comparison&&extPlan().dateOptions);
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
function extCodes(){
 showFlex(null);
 try{
 const plan=extPlan(),{tasks}=plan;
 const coverage=plan.dateOptions&&snapshot.automatic&&snapshot.automaticSignature===extSignature()?itineraryCoverage(plan,snapshot):null;
 showFlex(plan,coverage);
 const html=tasks.map(t=>`<div class="query-task">${t.type==='flight'?`机票 · ${esc(t.fromName)} → ${esc(t.toName)}<div>起飞 ${esc(t.date)}${t.arrivalDate?" · 当地抵达 "+esc(t.arrivalDate):t.returnBy?" · 最晚回家 "+esc(t.returnBy):""}</div>`:`酒店 · ${esc(t.cityName)}<div>入住 ${esc(t.checkIn)} · 退房 ${esc(t.checkOut)}</div>`}<a href="${esc(t.url)}" target="_blank" rel="noopener">查看携程</a></div>`).join('');
 $('extPlan').innerHTML=tasks.length>10?'<details><summary>查看 '+tasks.length+' 项查询</summary>'+html+'</details>':html;
 $('extQuery').disabled=extBusy;
 }catch(e){$('extPlan').innerHTML=`<p class="query-error">${esc(e.message)}</p>`;$('extQuery').disabled=true;}}
function extCall(action,tasks){const id=crypto.randomUUID();return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{extPending.delete(id);reject(Error(action==='PING'?'未检测到扩展。请安装或更新后刷新本页，使用 Chrome 或 Edge。':'查询响应超时，请取消并重试。'));},action==='HOTEL_POSITIONS'?10500:action==='PING'?2500:action==='WAKE_COMPANION'?8000:Math.max(240000,(tasks?.length||24)*150000));extPending.set(id,{resolve,reject,timer});window.postMessage({channel:'xingjian-query-v1',id,action,tasks},location.origin);});}
window.addEventListener('message',e=>{if(e.source!==window||e.origin!==location.origin)return;const m=e.data;if(m?.channel==='xingjian-progress-v1'){$('extStatus').textContent=(autoQuoteGate?.batchLabel||'')+`${m.index+1}/${m.total} · ${m.message}`;return;}if(m?.channel!=='xingjian-result-v1'||!extPending.has(m.id))return;const p=extPending.get(m.id);clearTimeout(p.timer);extPending.delete(m.id);p.resolve(m.result);});
// Keep the bridge's 24-task limit. A suspended batch resumes in place before
// the next one starts. Only results belonging to that exact slice may enter it.
async function runQuoteBatches(context,resume=false){
 const {requested,collected}=context;
 const total=Math.ceil(requested.length/batchLimit);
 while(context.cursor<requested.length){
  if(context!==autoQuoteGate||context.state==='cancelled')return;
  if(context.signature!==extSignature())return extResult({status:'stale'},context);
  const batch=requested.slice(context.cursor,context.cursor+batchLimit);
  const label=total>1?'第 '+(1+context.cursor/batchLimit)+' / '+total+' 批 · ':'';
  context.batchLabel=label;
  $('extStatus').textContent=label+'正在查询 '+batch.length+' 项报价。';
  let response;
  try{response=await extCall(resume?'RESUME':'QUERY',resume?undefined:batch)}
  catch(err){
   if(!collected.size)throw err;
   response={status:'failed',message:err.message};
  }
  resume=false;
  if(context!==autoQuoteGate||context.state==='cancelled'||context.signature!==extSignature())
   return extResult({status:'stale'},context);
  const paused=['login_required','verification_required','page_changed'].includes(response.status);
  if(paused||response.status==='completed'){
   const allowed=new Set(batch.map(t=>t.url));
   for(const item of response.results||[])if(allowed.has(item?.task?.url))collected.set(item.task.url,item);
  }
  if(paused)return extResult({...response,results:[...collected.values()]},context);
  if(response.status!=='completed'){
   if(response.status==='cancelled'||!collected.size)return extResult(response,context);
   context.interrupted=(label||'本批')+(response.message||'查询未完成')+'，只采用已返回的完整日期。';
   break;
  }
  context.cursor+=batchLimit;
 }
 const results=[...collected.values()];
 delete context.collected;delete context.requested;delete context.batchLabel;
 return extResult({status:'completed',results},context);
}
async function extResult(r,context=autoQuoteGate){
 if(r.status==='connected'){showExtensionVersion(r.version);$('extStatus').textContent=`扩展 ${r.version} 已连接。部分页面可能需要手动核价。`;return;}
 if(!context||context!==autoQuoteGate)return;
 if(context.state==='cancelled'){$('extStatus').textContent='已取消查询，忽略后续返回的数据。';return;}
 if(context.signature!==extSignature()){context.state='stale';$('extStatus').textContent='查询期间城市或日期已变化，未采用旧结果，请重新查询。';$('run').disabled=false;return;}
 const paused=['login_required','verification_required','page_changed'].includes(r.status);$('extResume').disabled=!paused;
 if(r.results){
  const expectedUrls=new Set((context.retryTasks||context.tasks).map(t=>t.url));
  const byUrl=new Map(extObservations.map(item=>[item.task.url,item]));
  for(const item of r.results)if(expectedUrls.has(item?.task?.url))byUrl.set(item.task.url,item);
  extObservations=[...byUrl.values()];showReadback(extObservations);$('extExport').disabled=!extObservations.length;
 }
 if(paused){context.state='paused';$('extStatus').textContent=(context.batchLabel||'')+(r.message||'请完成携程登录或验证后继续。');return;}
 if(r.status!=='completed'){context.state=context.retryTasks?'incomplete':'failed';$('status').textContent=$('extStatus').textContent=r.message||'查询未完成，没有导入新报价。';$('run').disabled=false;return;}
 const report=TravelQuoteIngest.ingest(context,r.results,snapshot);TravelGA.validate(report.snapshot);
 context.state=report.ready?'ready':'incomplete';context.missing=report.missing;
 if(typeof rememberPricing==='function')rememberPricing(snapshot);
 snapshot={...report.snapshot,...(snapshot.freshSearchSince?{freshSearchSince:snapshot.freshSearchSince}:{}),automaticReady:report.ready,automaticSignature:context.signature,automaticTasks:context.tasks,automaticMissing:report.missing};
 if(typeof rememberPricing==='function')rememberPricing(snapshot);
 homeRegion();rules();invalidate();quoteOptions();manualBadge();$('run').disabled=false;
 let saveWarning='';try{writeLocal();}catch{saveWarning=' 本机保存失败，当前内存中数据仍可使用，请下载备份。';}
 window.dispatchEvent(new Event('travel-quote-updated'));
 const counts=(context.interrupted||'')+`已导入 ${report.counts.flights} 条航班、${report.counts.hotels} 条整段住宿报价。`;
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
 if(!report.ready){const message=counts+' 缺少 '+report.missing.length+' 项报价：'+report.missing.join('；')+'。等待补齐，不使用示例价。'+(report.issues.length?'\n采集提示：\n· '+report.issues.map(x=>String(x).replace(/。$/,'')).join('\n· '):'');$('extStatus').textContent=message+saveWarning;const review=TravelQuoteIngest.reviewMessage(context.tasks,snapshot);$('status').className=review?'':'error';$('status').textContent=review||message;
  if($('priceSource').value==='auto' && !TravelQuoteIngest.missingReferenceTasks(context.tasks,snapshot).length){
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
 $('extStatus').textContent=(result.config.positionNotice||'')+(pricing.internationalFare?'机票按含税套餐价，住宿税可能到店另付。':'')+'本次 GA 使用 '+pricing.flights.length+' 条航班、'+pricing.hotelStays.length+' 条整段住宿，其中 '+preview+' 条住宿按整段结算参考价计算。税费、优惠资格及库存以预订时为准。';
});
async function runCollectedQuotes(counts,saveWarning=''){
 const choice=$('priceSource').value;
 if(choice==='snapshot'||choice==='compare'){
  $('extStatus').textContent=counts+' 自动报价已就绪，请选择本次价格来源并点击生成。'+saveWarning;return;
 }
 $('extStatus').textContent=counts+' 正在自动计算行程…'+saveWarning;
 await $('run').onclick();
 $('extStatus').textContent=counts+(result?.plans.length?(result.config.positionNotice||' 已按本批报价生成参考行程。'):' 未找到符合条件的行程，请查看搜索提示。')+' 库存与成交价尚未核实。'+saveWarning;
}
$('extPing').onclick=async()=>{try{await extResult(await extCall('PING'));}catch(e){$('extStatus').textContent=e.message;}};
$('extQuery').onclick=async()=>{
 if(extBusy||busy)return;
 if(autoQuoteGate?.state==='paused'){$('extStatus').textContent='已有暂停的查询，请先点击“继续”或“取消查询”。';return;}
 let context;try{
  const {tasks}=extPlan(),signature=extSignature();
  const retry=snapshot.automatic && !snapshot.automaticReady && snapshot.automaticSignature===signature;
  context={tasks,cities:currentCities(),party:{adults:1,children:0,rooms:1},signature,state:'pending'};
  const missing=retry?($('priceSource').value==='auto'?TravelQuoteIngest.missingReferenceTasks(tasks,snapshot).filter(t=>!trainCovers(t)):TravelQuoteIngest.missingTasks(tasks,snapshot)):[];
  // Once a whole reference batch is usable, an explicit query should refresh it.
  if(missing.length)context.retryTasks=missing;
  else{extObservations=[];showReadback([]);$('extExport').disabled=true;}
  window.dispatchEvent(new Event('travel-route-used'));
  autoQuoteGate=context;
  invalidate();extBusy=true;$('run').disabled=true;$('extQuery').disabled=true;$('modeBadge').textContent='正在采集 · 暂停演示计算';$('status').textContent='正在查询报价，完整数据返回后会自动开始计算。';
  const ping=await extCall('PING');if(ping.status!=='connected'||!['compatible','newer','updateAvailable'].includes(ExtensionCompatibility.state(ping.version,{minimum:'0.4.0',latest:'0.4.0'})))throw Error('请先安装 v0.4 或更新版本、重新加载扩展并刷新网页。');
  if(context!==autoQuoteGate || context.state==='cancelled')return;
  const constraints=config();
  if(tasks.some(t=>t.international)&&(!ping.internationalFares||!['compatible','newer'].includes(ExtensionCompatibility.state(ping.version,{minimum:'0.10.0',latest:'0.10.0'}))))throw Error('境外行程需要 v0.10.0 或更新版本，请更新并重新加载机酒扩展，然后刷新网页。');
  const instant=Date.now();
  const requested=(context.retryTasks||tasks).map(t=>{
   if(t.type!=='flight')return t;
   const now=TravelWorld.localStamp(t.fromName,instant),today=now.toISOString().slice(0,10);
   const minuteNow=now.getUTCHours()*60+now.getUTCMinutes()+1;
   const first=t.from===constraints.home;
   const earliestLeave=Math.max(constraints.leave*60,t.date===today?minuteNow:0,
     first?0:(23+constraints.rest-24)*60);
   // Actual airport and hotel are only known after quote collection.
   const auto=$('airportMode').value==='auto'&&!['manual','offline'].includes($('routingMode').value);
   const reserve=id=>auto&&(id!==constraints.home||$('homePoint').value.trim())?0:constraints.ground;
   const earliest=Math.min(1440,Math.ceil(earliestLeave+60*(reserve(t.from)+constraints.buffer)));
   const latest=Math.max(0,Math.floor(60*(constraints.arrive-reserve(t.to))-TravelJourney.exit(constraints,t,t.fromName,t.toName)));
   return {...t,flightWindow:{earliest,latest}};
  });
  Object.assign(context,{requested,cursor:0,collected:new Map()});
  await runQuoteBatches(context);
 }catch(e){if(context && context===autoQuoteGate && context.state!=='cancelled'){context.state=context.retryTasks?'incomplete':'failed';$('run').disabled=false;$('modeBadge').textContent='未取得完整查询报价';$('status').className='error';$('status').textContent='没有取得页面报价：'+e.message+(isInternational()?'\n请检查扩展后重试，也可手动录入人民币实际报价。':'\n也可以手动录入，或恢复示例数据体验。');}$('extStatus').textContent=e.message;}
 finally{extBusy=false;extCodes();}
};
$('extResume').onclick=async()=>{if(extBusy||busy)return;const context=autoQuoteGate;if(context?.state!=='paused'||!context.requested)return;extBusy=true;$('extResume').disabled=true;try{context.state='pending';await runQuoteBatches(context,true);}catch(e){if(context===autoQuoteGate&&context)context.state=context.retryTasks?'incomplete':'failed';$('run').disabled=false;$('extStatus').textContent=e.message;}finally{extBusy=false;extCodes();}};
$('extCancel').onclick=async()=>{
 if(busy)return;
 const context=autoQuoteGate;
 if(context && ['pending','paused'].includes(context.state)){
  context.state='cancelled';
  if(context.retryTasks && snapshot.automaticSignature===context.signature)autoQuoteGate=gateFromSnapshot();
 }
 $('run').disabled=false;
 try{
  await extCall('CANCEL');
  $('extStatus').textContent=$('status').textContent='已取消查询。此前保存的报价仍可使用。';
  $('extResume').disabled=true;
 }catch(e){$('extStatus').textContent=e.message;}
};
$('extExport').onclick=()=>download('ctrip-query-records.json',{capturedAt:new Date().toISOString(),status:'query_records_not_inventory_verification',results:extObservations});
function gateFromSnapshot(){
 if(!snapshot.automatic)return null;
 return {state:snapshot.automaticReady?'ready':'incomplete',signature:snapshot.automaticSignature,tasks:snapshot.automaticTasks,missing:snapshot.automaticMissing};
}
const extBaseSetup=setup;setup=function(){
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
window.addEventListener('travel-config-change',()=>{if(!extBusy)extCodes();});
for(const target of [document.querySelector('aside'),$('demo'),$('import'),$('qRestore')])target.addEventListener('change',()=>{if(!extBusy)extCodes();});
for(const target of [$('addCity'),$('cityRules'),$('demo'),$('qRestore')])target.addEventListener('click',()=>{if(!extBusy)extCodes();});extCodes();

const extensionBanner=document.createElement('div');
extensionBanner.id='extensionCompatibility';extensionBanner.className='hint';extensionBanner.setAttribute('role','status');
extensionBanner.textContent='正在检测报价扩展…';
document.querySelector('header').after(extensionBanner);
const extensionVersions=location.protocol==='file:'?Promise.resolve({minimum:'0.13.0',latest:'0.13.0'}):fetch('extension-version.json',{cache:'no-cache'}).then(r=>{
 if(!r.ok)throw Error('版本清单未加载');
 return r.json();
}).catch(()=>null);
async function showExtensionVersion(installed){
 try {
  const versions=await extensionVersions;
  if(!versions)throw Error('版本清单不可用');
  const state=installed?ExtensionCompatibility.state(installed,versions):'missing';
  const messages={outdated:'本机文件同步后请重新加载扩展，或更新商店版。',unknown:'无法匹配版本，请检查扩展。',newer:'插件较新，请刷新网站以更新页面。',compatible:'机酒报价协议兼容。',updateAvailable:'当前兼容，可更新插件。',missing:'尚未连接。使用插件采集前请安装或刷新页面。'};
  extensionBanner.dataset.state=state;
  extensionBanner.textContent='机酒插件 '+(installed||'未检测到')+' · 网站最低要求 '+versions.minimum+' · '+messages[state];
  for(const link of extPanel.querySelectorAll('a[download]'))link.search='?v='+encodeURIComponent(versions.latest);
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
  const link=document.createElement('a');link.href=extPanel.querySelector('a[href^="xingjian-companion.zip"]').href;link.download='xingjian-companion.zip';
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
