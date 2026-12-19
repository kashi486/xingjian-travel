'use strict';
const screenshotKey = 'xingjian.screenshot.candidates.v1';
const auditReasons = {
  included:'报价字段完整', superseded:'同一查询已有更新的完整采集，或同一产品已有更新截图',
  date_mismatch:'截图日期与本次查询不匹配', route_mismatch:'截图城市、航段或查询页与本次行程不匹配',
  malformed:'截图记录格式无效，无法核对', price_missing:'缺少可核对的展示起价', price_ambiguous:'存在多个不同金额，起价不明确',
  price_invalid:'起价无效，需要大于零且最多两位小数', hotel_unchecked:'酒店当前每晚展示价未核对',
  hotel_name:'缺少酒店名称', flight_number:'航班号缺失或格式不完整', flight_time:'缺少有效的起飞或到达时间',
  overnight:'抵达时间不晚于起飞时间或标记跨日，截图估算仅处理国内当天抵达'
};
function taskLabel(t) {
  if (!t) return '未知查询';
  return t.type==='hotel' ? (t.cityName||t.city)+'住宿 '+t.checkIn+' 至 '+t.checkOut :
    (t.fromName||t.from)+' → '+(t.toName||t.to)+' '+t.date;
}
function sameQueryRoute(a,b) {
  if (!a || !b || a.type!==b.type) return false;
  if (a.type==='hotel') return (a.cityId||a.cityName||a.city)===(b.cityId||b.cityName||b.city);
  return (a.fromCode||a.fromName||a.from)===(b.fromCode||b.fromName||b.from) &&
    (a.toCode||a.toName||a.to)===(b.toCode||b.toName||b.to);
}
function sameQueryDate(a,b) {
  return a.type==='hotel' ? a.checkIn===b.checkIn && a.checkOut===b.checkOut : a.date===b.date;
}
function visionEstimate(task,batch,row,id) {
  const schema=typeof module==='object'&&module.exports?require('./vision-schema.js'):TravelVision;
  const r=row.vision, problems=schema.diagnostics(task,r);
  if(problems.length)return {code:'vision_fields',reason:problems.join('；')};
  const taxLabel={unknown:'税费未知',excluded:'不含税',included:'已含税'}[r.tax];
  const provenance={provider:'携程截图 · ChatGPT 订阅识别',sourceUrl:task.url,capturedAt:batch.capturedAt,
    estimated:true,batchId:batch.id,frame:row.frame,unitPrice:r.price,priceUnit:r.priceUnit,tax:r.tax,evidence:r.evidence};
  if(task.type==='hotel'){
    const nights=(Date.parse(task.checkOut)-Date.parse(task.checkIn))/86400000;
    if(!Number.isInteger(nights)||nights<=0)return {code:'date_mismatch'};
    const nightly=r.priceUnit==='per_night';
    return {code:'included',reason:taxLabel,record:{id,city:task.city,hotel:id,name:r.name,roomType:r.roomType,
      checkIn:r.checkIn,checkOut:r.checkOut,totalPrice:Math.round(r.price*100)*(nightly?nights:1)/100,
      provenance:{...provenance,nights,basis:(nightly?'每间每晚展示价 × 晚数':'单间整段展示总价')+' · '+taxLabel}}};
  }
  const numbers=r.number.split(/\s*\/\s*/);
  return {code:'included',reason:taxLabel,record:{id,from:task.from,to:task.to,departure:r.date+' '+r.departure,
    arrival:r.date+' '+r.arrival,number:numbers.join(' / '),airline:r.airline,connections:r.connections,price:r.price,
    provenance:{...provenance,basis:'单人航班展示价 · '+taxLabel}}};
}
function estimateRow(task,batch,row,id) {
  if (!row || typeof row!=='object' || Array.isArray(row)) return {code:'malformed'};
  if(batch.captureMode==='vision')return visionEstimate(task,batch,row,id);
  const hotel=task.type==='hotel';
  if (hotel && !batch.currentPriceChecked) return {code:'hotel_unchecked'};
  const observed=hotel ? row.prices : row.fareFrom ? [row.fareFrom] :
    Array.from(String(row.raw||'').normalize('NFKC').matchAll(/[¥￥]\s*(\d[\d,]*(?:\.\d{1,2})?)\s*起/g),m=>m[1]);
  if (observed!=null && !Array.isArray(observed)) return {code:'malformed'};
  const amounts=[...new Set((observed||[]).map(p=>String(p).replace(/,/g,'').trim()).filter(Boolean))];
  if (!amounts.length) return {code:'price_missing'};
  if (amounts.length!==1) return {code:'price_ambiguous'};
  const price=Number(amounts[0]);
  if (!/^\d+(?:\.\d{1,2})?$/.test(amounts[0]) || !Number.isFinite(price) || price<=0) return {code:'price_invalid'};
  const provenance={provider:'携程截图',sourceUrl:task.url,capturedAt:row.priceObservedAt||batch.capturedAt,
    batchId:batch.id,frame:row.frame,estimated:true,unitPrice:price};
  if (hotel) {
    if (typeof row.name!=='string' || !row.name.trim()) return {code:'hotel_name'};
    const nights=(Date.parse(task.checkOut)-Date.parse(task.checkIn))/86400000;
    if (!Number.isInteger(nights) || nights<=0) return {code:'date_mismatch'};
    return {code:'included',record:{id,city:task.city,hotel:id,name:row.name.trim(),checkIn:task.checkIn,checkOut:task.checkOut,
      totalPrice:Math.round(price*nights*100)/100,provenance:{...provenance,basis:'每晚展示起价 × 住宿晚数',nights}}};
  }
  const numbers=String(row.number||'').normalize('NFKC').trim().split(/\s*\/\s*/);
  if (!numbers.every(n=>/^(?:[A-Z][A-Z0-9]|\d[A-Z])\d{3,4}$/.test(n))) return {code:'flight_number'};
  const times=Array.isArray(row.times) ? row.times.map(t=>String(t).normalize('NFKC').trim()) : [];
  if (times.length!==2 || !times.every(t=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t))) return {code:'flight_time'};
  if (row.nextDay || times[1]<=times[0] || /次日|翌日|\+\s*[1-9]\s*天/.test(row.raw||'')) return {code:'overnight'};
  const airline=String(row.name||'').trim();
  return {code:'included',record:{id,from:task.from,to:task.to,departure:task.date+' '+times[0],arrival:task.date+' '+times[1],
    number:numbers.join(' / '),airline:row.airline||(/^[\p{Script=Han}·]{2,16}(航空|航司)$|^(国航|东航|南航)$/u.test(airline)?airline:null),
    connections:numbers.length-1,price,provenance:{...provenance,basis:'单人航班展示起价'}}};
}
// Each vision batch is one viewport. A later capture replaces matching products only.
// A legacy whole-query scan still replaces all older observations of that query.
function screenshotProduct(task,row) {
  if(!row)return null;
  const r=row.vision;
  const city=s=>typeof s==='string'?s.trim().replace(/市$/,''):'';
  const mismatches=(actual,expected)=>actual!=null && actual!=='' && (typeof actual!=='string'||actual!==expected);
  const differentCity=(actual,expected)=>actual!=null && (typeof actual!=='string'||city(actual)!==city(expected));
  if(r && (task.type==='hotel'?differentCity(r.city,task.cityName)||mismatches(r.checkIn,task.checkIn)||mismatches(r.checkOut,task.checkOut):
    differentCity(r.from,task.fromName)||differentCity(r.to,task.toName)||mismatches(r.date,task.date)))return null;
  const keys=task.type==='hotel'?[r?.name||row.name,r?.roomType||row.roomType]:
    [r?.number||row.number,r?.departure||row.times?.[0],r?.arrival||row.times?.[1]];
  return keys.every(v=>typeof v==='string'&&v.trim())?JSON.stringify(keys.map(v=>v.replace(/\s/g,''))):null;
}
function screenshotReport(tasks,cities,batches,activities=[]) {
  const newest=new Map(), covered=new Set(), flights=[],hotelStays=[],quoteAudit=[];
  const matched=batches.map(b=>tasks.find(t=>sameQueryRoute(t,b?.task) && sameQueryDate(t,b.task) && t.url===b.task.url));
  const valid=b=>b && typeof b.id==='string' && b.id && Array.isArray(b.rows) && Number.isFinite(Date.parse(b.capturedAt));
  const full=new Map(), products=new Map();
  const newer=(candidate,previous)=>!previous||Date.parse(candidate.capturedAt)>Date.parse(previous.capturedAt);
  batches.forEach((b,i)=>{
    const task=matched[i];if(!task||!valid(b))return;
    if(newer(b,newest.get(task)))newest.set(task,b);
    if(b.captureMode!=='vision'){
      if(newer(b,full.get(task)))full.set(task,b);
      return;
    }
    if(!products.has(task))products.set(task,new Map());
    for(const row of b.rows){
      const key=screenshotProduct(task,row);
      if(key && newer(b,products.get(task).get(key)))products.get(task).set(key,b);
    }
  });
  batches.forEach((batch,i)=>{
    const task=matched[i], sameRoute=tasks.filter(t=>sameQueryRoute(t,batch?.task));
    let issue='';
    if (!valid(batch) || !batch.task) issue='malformed';
    else if (!task) issue=sameRoute.length && !sameRoute.some(t=>sameQueryDate(t,batch.task)) ? 'date_mismatch' : 'route_mismatch';
    else if (full.has(task) && (batch.captureMode==='vision' ?
      Date.parse(full.get(task).capturedAt)>Date.parse(batch.capturedAt) : full.get(task)!==batch)) issue='superseded';
    const rows=Array.isArray(batch?.rows)?batch.rows:[null];
    rows.forEach((row,index)=>{
      const id=(batch?.id||'invalid-'+i)+'-'+index;
      const latestProduct=!issue&&products.get(task)?.get(screenshotProduct(task,row));
      const replaced=latestProduct && latestProduct!==batch && Date.parse(latestProduct.capturedAt)>=Date.parse(batch.capturedAt);
      const {code,record,reason}=issue||replaced?{code:issue||'superseded'}:estimateRow(task,batch,row,id);
      if (record) { (task.type==='hotel'?hotelStays:flights).push(record); covered.add(task); }
      quoteAudit.push({id,batchId:batch?.id,rowIndex:index,task:taskLabel(batch?.task),identity:row?.number||row?.name||'未识别名称',
        capturedAt:batch?.capturedAt||'',code,reason:reason||auditReasons[code],price:record?.price??record?.totalPrice});
    });
  });
  const missing=tasks.filter(t=>!covered.has(t)).map(taskLabel);
  const capturedAt=[...newest.values()].map(b=>b.capturedAt).sort((a,b)=>Date.parse(b)-Date.parse(a))[0]||'';
  return {missing,quoteAudit,pricing:{schema:1,mode:'imported',estimated:true,source:'携程截图展示起价估算',capturedAt,
    currency:'CNY',timezone:'Asia/Shanghai',cities,flights,hotels:[],hotelStays,activities,quoteAudit}};
}
function screenshotEstimate(tasks,cities,batches,activities=[]) {
  const report=screenshotReport(tasks,cities,batches,activities);
  if (report.missing.length) throw Object.assign(Error('以下查询缺少含明确价格的截图候选：'+report.missing.join('；')+'。请打开对应携程查询页采集。'),{quoteAudit:report.quoteAudit,missing:report.missing});
  return report.pricing;
}
function resolvePriceSource(choice,{screens,imported,automatic}) {
  if (choice==='automatic' && !automatic) throw Error('尚无可用的自动报价，请先查询。');
  if (choice!=='auto') return choice;
  if (automatic) return 'automatic';
  if (screens && imported) throw Error('有多种报价来源，请在“行程价格来源”中明确选择后重新生成。');
  if (screens) return 'estimate';
  return 'snapshot';
}
if (typeof module==='object' && module.exports) module.exports={screenshotEstimate,screenshotReport,resolvePriceSource};

let savedBasePricing=null, savedAutomaticPricing=null, quoteRevision=0;
function rememberPricing(data) {
  if (data.automatic) savedAutomaticPricing=data;
  else savedBasePricing=data;
}
function resetPricingSelection(data) {
  if (data.mode==='demo') savedAutomaticPricing=null;
  rememberPricing(data);
}
function storedScreenshotBatches() {
  const records=JSON.parse(localStorage.getItem(screenshotKey)||'[]');
  if (!Array.isArray(records)) throw Error('截图候选存储格式无效，请重新导入。');
  return records;
}
function currentScreenshotBatches() {
  // Keep older batches in storage, but do not show or apply them during a replay.
  return storedScreenshotBatches().filter(b=>!snapshot.freshSearchSince||Date.parse(b?.capturedAt)>=snapshot.freshSearchSince);
}
function inspectPricing() {
  // Foreign currency and tax labels on screenshots are not unambiguous.
  const batches=isInternational()?[]:currentScreenshotBatches();
  let tasks=[],planError='';
  if (batches.length) {
    try { tasks=extPlan().tasks; } catch (e) { planError=e.message; }
  }
  const cities=currentCities();
  const knownFees=snapshot.mode==='demo'?[]:(snapshot.activities||[]).filter(a=>cities.some(c=>c.id===a.city &&
    snapshot.cities.some(old=>old.id===c.id && old.name===c.name)));
  const report=screenshotReport(tasks,cities,batches,knownFees);
  const base=snapshot.automatic?savedBasePricing:snapshot;
  const automatic=snapshot.automatic?snapshot:savedAutomaticPricing;
  return {batches,report,base,automatic,planError};
}
function priceAvailability(context) {
  const {automatic,batches,report,planError}=context;
  const screenshotReason=!batches.length?'尚未提交本行程的截图报价。':
    planError || (report.missing.length?'缺少有效截图：'+report.missing.join('、'):'');
  let strictReason='', referenceReady=false;
  if(autoQuoteGate && !['ready','incomplete'].includes(autoQuoteGate.state)){
    strictReason={
      failed:'上次查询失败，请重试或补录报价。',
      cancelled:'上次查询已取消，请重新查询或手动录入报价。',
      stale:'行程或日期已变化，请重新查询。',
      paused:'查询已暂停，请完成登录或验证后继续，也可取消本次查询。'
    }[autoQuoteGate.state]||'查询仍在进行，请等待完成或取消本次查询。';
  }else if(!automatic){
    strictReason='尚未采集本行程的完整含税报价。';
  }else if(automatic.automaticSignature!==extSignature()){
    strictReason='行程或日期已变化，请重新查询。';
  }else if(!automatic.automaticReady){
    const tasks=automatic.automaticTasks||[];
    const missing=TravelQuoteIngest.missingFromSnapshot(tasks,automatic);
    strictReason='缺少完整含税报价：'+(missing.join('、')||'请重新查询');
    referenceReady=automatic===snapshot && autoQuoteGate?.state==='incomplete' && missing.length>0 &&
      !TravelQuoteIngest.missingReferenceTasks(tasks,automatic).length;
  }
  return {screenshotReason,strictReason,referenceReady};
}
function reportPrices(context,state,source='',pricing=null,message='') {
  const panel=document.getElementById('quoteAudit'),summary=document.getElementById('gaSourceStatus');
  if (!panel || !summary) return;
  const sourceNames={compare:'携程核价',checkout:'酒店结算参考价',estimate:'截图估算',automatic:'自动报价',snapshot:pricing?.mode==='demo'?'合成演示数据':'导入快照（含人工录入）'};
  const sent=state==='submitted', used=sent && source==='estimate';
  if (sent) {
    const badge=$('modeBadge'),description=$('source');
    badge.dataset.previous=badge.textContent;description.dataset.previous=description.textContent;
    badge.dataset.runLabel=pricing.comparison&&pricing.estimated?'携程核价 · 含未核参考价':
      pricing.internationalFare?(pricing.estimated?'境外机酒参考价':'含税机酒报价'):used?'截图起价估算':sourceNames[source];
    badge.textContent=badge.dataset.runLabel;
    description.textContent='本次费用依据：'+pricing.source+' ｜采集时间：'+pricing.capturedAt+
      (used?' ｜航班按单人展示价，酒店按单间整段总价或每晚价乘以晚数估算，税费以记录为准。':'');
  }
  const sourceLabel=source==='compare'?pricing?.source:sourceNames[source]+' · '+pricing?.source;
  const surface=sent?pricing.flights.filter(row=>['highspeed','rail','bus'].includes(row.mode)).length:0;
  summary.textContent=sent ? '本次计算使用：'+sourceLabel+' · 航班 '+(pricing.flights.length-surface)+
    (surface?' 条、城际车票 '+surface:'')+
    ' 条、整段住宿 '+(pricing.hotelStays||[]).length+' 条、逐晚住宿 '+pricing.hotels.length+' 条。当地费用按各站填写的预计当地支出计算。' :
    state==='blocked'?'':'尚未计算。';
  const report=context?.report;
  const rows=report?.quoteAudit||[];
  const rendered=rows.map(row=>{
    let flag='excluded',status='已排除',reason=row.reason;
    if (row.code==='included') {
      if (used) {flag='included';status='已采用';reason='已作为本次 GA 输入，¥'+row.price+' · '+row.reason;}
      else if (sent) reason='本次已选择'+sourceNames[source];
      else if (state==='blocked') reason='本次未提交 GA。'+message;
      else {flag='pending';status='待计算';reason=row.reason;}
    } else if (context.planError && row.code==='route_mismatch') reason='行程设置无法匹配查询。'+context.planError;
    return '<div class="query-task" data-audit-state="'+flag+'">'+esc(status+' · '+row.task+' · '+row.identity)+'<small>'+
      esc('批次 '+(row.batchId||'未知')+' · 第 '+(row.rowIndex+1)+' 条 · '+reason)+'</small></div>';
  });
  panel.innerHTML='<summary>机酒截图逐条核对（共 '+rows.length+' 条，已采用 '+(used?rows.filter(r=>r.code==='included').length:0)+' 条）</summary>'+
    (rendered.join('')||'<p class="hint">当前没有机酒截图记录。</p>');
}
function preparePricingRun(context) {
  const choice=$('priceSource').value;
  if(choice==='compare'){
    const pricing=window.comparePricing();
    TravelGA.validate(pricing);
    return {pricing,source:'compare'};
  }
  const {base,automatic,report}=context;
  const availability=priceAvailability(context);
  let source=choice;
  if(choice==='auto'){
    if(!availability.strictReason)source='automatic';
    else if(availability.referenceReady)source='checkout';
    else if(availability.screenshotReason && (autoQuoteGate || automatic)){
      throw Error(availability.strictReason);
    }else{
      source=resolvePriceSource('auto',{screens:context.batches.length>0,
        imported:base?.mode==='imported' && !automatic,automatic:false});
    }
  }
  if(isInternational()&&source==='snapshot'&&base?.mode==='demo')throw Error('境外行程不使用示例价格，请查询携程或录入实际机酒报价。');
  if(isInternational()&&source==='snapshot'&&base?.manual&&!base.flights.length&&!window.TravelIntermodal?.active().length)throw Error('境外路线尚无机票报价。请在第 3 步使用浏览器扩展查询，或录入实际机票和住宿。');
  let pricing;
  if (source==='estimate') {
    if(availability.screenshotReason)throw Error(availability.screenshotReason);
    pricing=report.pricing;
  } else if (source==='checkout') {
    if (!automatic || automatic.automaticSignature!==extSignature() || automatic!==snapshot || autoQuoteGate?.state!=='incomplete') throw Error('请先采集当前行程的结算价。');
    pricing=TravelQuoteIngest.checkoutReference(extPlan().tasks,automatic);
  } else if (source==='automatic') {
    if(availability.strictReason)throw Error(availability.strictReason);
    if (automatic===snapshot && autoQuoteGate) assertAutoQuotes();
    if (!automatic.automaticReady) throw Error('自动报价尚不完整，请补齐：'+(automatic.automaticMissing||[]).join('；'));
    if (automatic.automaticSignature!==extSignature()) throw Error('城市或日期已变化，请重新查询自动报价。');
    pricing=automatic;
  } else if (base===snapshot) {
    prepareSnapshot();pricing=snapshot;
  } else if (base?.mode==='demo' && base.fixture==='beijing-hangzhou') {
    const cities=currentCities();
    if (!cities.every(c=>base.cities.some(old=>old.id===c.id && old.name.replace(/市$/,'')===c.name.replace(/市$/,''))))
      throw Error('所选教学示例的城市与当前行程不一致，请核对城市或更换来源。');
    pricing=base;
  } else if (base?.mode==='imported') {
    pricing=base;
  } else if (base?.mode==='demo') {
    pricing=TravelGA.demo(currentCities(),$('start').value);
  } else {
    throw Error('尚无导入快照，请先导入，或选择自动报价。');
  }
  if (pricing.mode==='imported' && !currentCities().every(c=>pricing.cities.some(old=>old.id===c.id && old.name===c.name)))
    throw Error('所选报价的城市与当前行程不一致，请核对城市或更换来源。');
  if(pricing.flights.some(q=>q.provenance?.evidence?.internationalFare)){
    const pending=pricing.flights.some(q=>q.provenance?.evidence?.internationalFare&&!TravelQuoteIngest.verifiedFare(q));
    pricing={...pricing,internationalFare:true,estimated:!!pricing.estimated||pending,
      source:pending?'境外航班待核价':pricing.checkoutReference?'携程直飞含税套餐与整段住宿参考价':'携程直飞含税套餐与整段住宿含税报价'};
  }
  return {pricing,source};
}
