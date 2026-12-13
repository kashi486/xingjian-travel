'use strict';
const extPanel=document.createElement('section');extPanel.className='card extension-panel';extPanel.innerHTML=`<div class="title"><h2>采集页面价格并检查数据</h2><span>机酒报价与截图识别</span></div><p class="hint">完整报价返回后自动导入 GA，无需逐条录入。按卡片顺序查询所列日期：境外首程查最早出发日，国内首程查首站到达日，城际段为上一站离开日，返程为末站离开日；酒店使用该站入住与退房日期。勾选下方选项可按最短推迟上限与假期余量追加整组日期。只查填写的城市顺序。本版自动导入按1成人、无儿童、1间房核对口径。每段按出门、机场往返和最晚到店时间筛选，每段最多采集 3 条直飞航班，每站最多采纳 3 家酒店。仅比较有实际报价的候选。</p><label class="check"><input id="includeFlex" type="checkbox">同时查询可推迟日期（每批最多24项，需补齐所选各日的报价）</label><div class="actions"><a class="filebutton" href="xingjian-extension.zip" download>下载本机扩展</a><a class="filebutton" href="xingjian-companion.zip" download>下载本机识别服务</a><a class="filebutton" href="extension-install.txt" target="_blank" rel="noopener">安装说明</a><button id="extPing">检测扩展</button></div><div id="extPlan" aria-live="polite"></div><div class="actions"><button id="extQuery">查询并读取页面价格</button><button id="extResume" disabled>登录或验证完成，继续</button><button id="extCancel">取消查询</button><button id="extExport" disabled>下载查询记录</button></div><div id="extReadback" aria-live="polite"></div><p id="extStatus" class="hint" role="status" aria-live="polite">先安装扩展并在同一浏览器登录携程。查询会自动展开候选产品并读取预订前费用摘要。国内机票核对套餐、机建和燃油税，境外机票核对展开的含税套餐。酒店核对逐晚费用、优惠及全程总额。完整报价须核对税费与资格。自动选择优先使用完整含税价，酒店只有结算参考价时使用已对账的整段在线支付额估算，优惠资格及最终税费仍需核对。不会提交订单。完整数据不足时会列出缺项，不使用演示价格补齐。</p><p class="hint">扩展 0.11.2 支持多国行程、跨日航班和人民币含税机票套餐。境外酒店按独立客房整段在线支付金额估算，排除宿舍床位、胶囊房和限定人群房型。住宿税、优惠资格和行李需另核。扩展会读取酒店地图位置，整批查价后自动关闭本次打开的携程页面。手动打开的页面会保留，可用查询页链接逐项核对。字段校验不代表库存、价格和行李规则已由供应商确认，各站预计当地支出取自城市卡片。<a href="data-sources.txt" target="_blank" rel="noopener">城市目录来源与范围</a></p>`;
document.querySelector('.results .notice').after(extPanel);
let extObservations=[],extBusy=false,autoQuoteGate=null;const extPending=new Map();
function showReadback(results){
 const records=results.flatMap(r=>r.observations||[]).sort((a,b)=>Number(!!b.evidence?.totalReconciled)-Number(!!a.evidence?.totalReconciled));
 const labels={expanded_tax_included:'直飞经济舱含税套餐参考价（行李另核）',listed_fare_from:'航班起价',listed_room_from:'酒店起价',nightly_average:'每晚均价',displayed_unspecified:'口径未明确',explicit_total:'页面总价（仍需核对）',checkout_payable:'预订页在线支付全程金额（含税依据另核对）',checkout_total:'所选套餐含税总额'};
 const notes=results.map(r=>r.message).filter(Boolean);
 $('extReadback').innerHTML=(notes.length?'<h3>采集核对结果</h3>'+notes.map(n=>`<p class="hint">${esc(n)}</p>`).join(''):'')+(records.length?'<h3>页面价格与费用明细</h3><p class="hint">行程优先使用完整含税报价。某站酒店只有可对账的整段结算价时，自动模式会采用参考价，并在住宿金额旁标出待核对项。所选机票套餐可能包含服务包，费用全部计入，不等于裸票最低价。</p>'+records.slice(0,30).map(q=>{
  const fees=q.evidence?.fees,details=fees?`票价 ¥${fees.adult} ＋ 服务包 ¥${fees.services.reduce((s,x)=>s+x.price,0)} ＋ 机建 ¥${fees.airport} ＋ 燃油税 ¥${fees.fuel}`:'';
  return `<div class="query-task">${esc(q.type==='flight'?[q.airline,q.number].filter(Boolean).join(' '):q.name||'酒店')}<br>${esc(q.roomType||'')} ${esc(q.departureDate||q.departure?.slice(0,10)||q.checkIn||'')} ${esc(q.departureTime||'')}<br>${esc(labels[q.priceBasis]||'口径未明确')}：¥${esc(q.displayedPrice??'未识别')}${details?'<br>'+esc(details):''}</div>`;
 }).join(''):'');
}
function extSignature(){const cities=currentCities();return JSON.stringify({cities:cities.map(c=>({id:c.id,name:c.name})),start:$('start').value,end:$('end').value,...($('includeFlex').checked?{flex:stations.map(s=>s.flex)}:{}),dates:stations.map(s=>({id:s.id,arrivalDate:s.arrivalDate,departureDate:s.departureDate})),party:{adults:1,children:0,rooms:1}});}
function extPlan(){collect();return TravelQuery.build({home:{id:$('home').value,name:$('homeName').value},start:$('start').value,end:$('end').value,stations,includeFlex:$('includeFlex').checked});}
function assertAutoQuotes(){
 if(!autoQuoteGate)return;
 if(autoQuoteGate.state==='incomplete'&&snapshot.manual&&autoQuoteGate.tasks?.length){autoQuoteGate.missing=TravelQuoteIngest.missingFromSnapshot(autoQuoteGate.tasks,snapshot);if(!autoQuoteGate.missing.length){autoQuoteGate.state='ready';snapshot.automaticReady=true;snapshot.automaticMissing=[];}}
 if(autoQuoteGate.state!=='ready')throw Error('本次查询尚无完整报价，已停止使用演示价格。请重新查询；需要测试界面时请明确选择“恢复演示数据”。'+(autoQuoteGate.missing?.length?'\n缺少：'+autoQuoteGate.missing.join('；'):''));
 if(autoQuoteGate.signature!==extSignature())throw Error('城市或日期已变化，请重新查询后生成行程，不能继续使用上一批报价。');
}
function extCodes(){try{const {tasks}=extPlan();$('extPlan').innerHTML=tasks.map(t=>`<div class="query-task">${t.type==='flight'?`机票 · ${esc(t.fromName)} → ${esc(t.toName)}<small>起飞 ${esc(t.date)}${t.arrivalDate?" · 当地抵达 "+esc(t.arrivalDate):t.returnBy?" · 最晚回家 "+esc(t.returnBy):""}</small>`:`酒店 · ${esc(t.cityName)}<small>入住 ${esc(t.checkIn)} · 退房 ${esc(t.checkOut)}</small>`}<a href="${esc(t.url)}" target="_blank" rel="noopener">打开此查询页</a></div>`).join('');$('extQuery').disabled=extBusy;}catch(e){$('extPlan').innerHTML=`<p class="query-error">${esc(e.message)}</p>`;$('extQuery').disabled=true;}}
function extCall(action,tasks){const id=crypto.randomUUID();return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{extPending.delete(id);reject(Error(action==='PING'?'未检测到扩展。请安装或更新后刷新本页，使用 Chrome 或 Edge。':'查询响应超时，请取消并重试。'));},action==='HOTEL_POSITIONS'?10500:action==='PING'?2500:action==='WAKE_COMPANION'?8000:Math.max(240000,(tasks?.length||24)*150000));extPending.set(id,{resolve,reject,timer});window.postMessage({channel:'xingjian-query-v1',id,action,tasks},location.origin);});}
window.addEventListener('message',e=>{if(e.source!==window||e.origin!==location.origin)return;const m=e.data;if(m?.channel==='xingjian-progress-v1'){$('extStatus').textContent=`${m.index+1}/${m.total} · ${m.message}`;return;}if(m?.channel!=='xingjian-result-v1'||!extPending.has(m.id))return;const p=extPending.get(m.id);clearTimeout(p.timer);extPending.delete(m.id);p.resolve(m.result);});
async function extResult(r,context=autoQuoteGate){
 if(r.status==='connected'){showExtensionVersion(r.version);$('extStatus').textContent=`扩展已连接（${r.version}）。完整报价可自动导入，产品费用自动采集仍在在线联调；不能保证每个页面均能读取。`;return;}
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
 if(paused){context.state='paused';$('extStatus').textContent=r.message||'请完成携程登录或验证后继续。';return;}
 if(r.status!=='completed'){context.state=context.retryTasks?'incomplete':'failed';$('status').textContent=$('extStatus').textContent=r.message||'查询未完成，没有导入新报价。';$('run').disabled=false;return;}
 const report=TravelQuoteIngest.ingest(context,r.results,snapshot);TravelGA.validate(report.snapshot);
 context.state=report.ready?'ready':'incomplete';context.missing=report.missing;
 if(typeof rememberPricing==='function')rememberPricing(snapshot);
 snapshot={...report.snapshot,automaticReady:report.ready,automaticSignature:context.signature,automaticTasks:context.tasks,automaticMissing:report.missing};
 if(typeof rememberPricing==='function')rememberPricing(snapshot);
 homeRegion();rules();invalidate();quoteOptions();manualBadge();$('run').disabled=false;
 let saveWarning='';try{writeLocal();}catch{saveWarning=' 本机保存失败，当前内存中数据仍可使用，请下载备份。';}
 window.dispatchEvent(new Event('travel-quote-updated'));
 const counts=`已导入 ${report.counts.flights} 条航班、${report.counts.hotels} 条整段住宿报价。`;
 if(!report.ready){const message=counts+' 缺少 '+report.missing.length+' 项报价：'+report.missing.join('；')+'。还没开始计算（不会用示例价格凑数）。'+(report.issues.length?'\n采集提示：\n· '+report.issues.map(x=>String(x).replace(/。$/,'')).join('\n· '):'');$('extStatus').textContent=message+saveWarning;const review=TravelQuoteIngest.reviewMessage(context.tasks,snapshot);$('status').className=review?'':'error';$('status').textContent=review||message;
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
 $('extStatus').textContent=counts+(result?.plans.length?(result.config.positionNotice||' 已按本批报价生成参考行程。'):' 已交给 GA；本次未找到满足要求的行程，请查看搜索提示。')+' 库存与成交价尚未核实。'+saveWarning;
}
$('extPing').onclick=async()=>{try{await extResult(await extCall('PING'));}catch(e){$('extStatus').textContent=e.message;}};
$('extQuery').onclick=async()=>{
 if(extBusy||busy)return;
 if(autoQuoteGate?.state==='paused'){$('extStatus').textContent='已有暂停的查询，请先点击“继续”或“取消查询”。';return;}
 let context;try{
  const {tasks}=extPlan(),signature=extSignature();
  const retry=snapshot.automatic && !snapshot.automaticReady && snapshot.automaticSignature===signature;
  context={tasks,cities:currentCities(),party:{adults:1,children:0,rooms:1},signature,state:'pending'};
  const missing=retry?($('priceSource').value==='auto'?TravelQuoteIngest.missingReferenceTasks(tasks,snapshot):TravelQuoteIngest.missingTasks(tasks,snapshot)):[];
  // Once a whole reference batch is usable, an explicit query should refresh it.
  if(missing.length)context.retryTasks=missing;
  else{extObservations=[];showReadback([]);$('extExport').disabled=true;}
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
   const earliest=Math.min(1440,Math.ceil(earliestLeave+60*(constraints.ground+constraints.buffer)));
   const latest=Math.max(0,Math.floor(60*(constraints.arrive-constraints.ground)));
   return {...t,flightWindow:{earliest,latest}};
  });
  await extResult(await extCall('QUERY',requested),context);
 }catch(e){if(context && context===autoQuoteGate && context.state!=='cancelled'){context.state=context.retryTasks?'incomplete':'failed';$('run').disabled=false;$('modeBadge').textContent='未取得完整查询报价';$('status').className='error';$('status').textContent='没有取得页面报价：'+e.message+(isInternational()?'\n请检查扩展后重试，也可手动录入人民币实际报价。':'\n也可以手动录入，或恢复示例数据体验。');}$('extStatus').textContent=e.message;}
 finally{extBusy=false;extCodes();}
};
$('extResume').onclick=async()=>{if(extBusy||busy)return;const context=autoQuoteGate;extBusy=true;$('extResume').disabled=true;try{if(context)context.state='pending';await extResult(await extCall('RESUME'),context);}catch(e){if(context===autoQuoteGate&&context)context.state=context.retryTasks?'incomplete':'failed';$('run').disabled=false;$('extStatus').textContent=e.message;}finally{extBusy=false;extCodes();}};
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
 autoQuoteGate=gateFromSnapshot();extObservations=[];showReadback([]);$('extExport').disabled=true;
 extBaseSetup();$('run').disabled=false;extCodes();
};
window.addEventListener('travel-config-change',()=>{if(!extBusy)extCodes();});
for(const target of [document.querySelector('aside'),$('demo'),$('import'),$('qRestore')])target.addEventListener('change',()=>{if(!extBusy)extCodes();});
for(const target of [$('addCity'),$('cityRules'),$('demo'),$('qRestore')])target.addEventListener('click',()=>{if(!extBusy)extCodes();});extCodes();

const extensionBanner=document.createElement('div');
extensionBanner.id='extensionCompatibility';extensionBanner.className='hint';extensionBanner.setAttribute('role','status');
document.querySelector('header').after(extensionBanner);
const extensionVersions=location.protocol==='file:'?Promise.resolve({minimum:'0.11.2',latest:'0.11.2'}):fetch('extension-version.json',{cache:'no-cache'}).then(r=>{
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

$('includeFlex').addEventListener('change',()=>{extCodes();invalidate();});
$('cityRules').addEventListener('change',e=>{if(e.target.dataset.field==='flex')extCodes();});
