'use strict';
(()=>{
const M=TravelCompare,box=$('pane-compare'),storeKey='xingjian.checked.v1';
let entries=[],tasks=[],dateOptions,signature='',selectedTask=0,editor=null,preview=false;
const fmt=v=>'¥'+v.toLocaleString('zh-CN',{maximumFractionDigits:2});
const notice=(s,error=false)=>{$('cmpStatus').textContent=s;$('cmpStatus').className=error?'message error':'message';};
const jump=(url,text)=>`<a target="_blank" rel="noopener noreferrer" href="${esc(url)}">${esc(text)} ↗</a>`;
box.innerHTML=`<div class="cmp-head"><h3>核对各段机票和住宿</h3><span>1 位成人 · 1 间房 · 人民币</span></div>
<div class="cmp-tools cmp-flex">
 <label class="check"><input type="checkbox" id="cmpFlex">同时比较可推迟的日期</label>
 <label class="check" id="cmpNightOption" hidden><input type="checkbox" id="cmpNights">各站可增减一晚</label>
</div>
<div class="cmp-head"><label class="check"><input type="checkbox" id="cmpRefs">允许携程参考价参与计算</label>
<div>请另行核对行李、到店税费和优惠资格</div></div>
<div class="cmp-tools"><button type="button" id="cmpCtrip">查携程全程</button><button type="button" id="cmpRestore">恢复上次机酒报价</button></div>
<p class="tip">缺价时默认再查一轮。可在「浏览器扩展」关闭补查，或加查早到、晚返的直飞航班。</p>
<p id="cmpStatus" role="status" aria-live="polite"></p>
<section class="cmp-summary" aria-label="核价进度">
 <div class="cmp-head"><strong id="cmpCount"></strong><span id="cmpDates"></span></div>
 <p id="cmpHint"></p>
 <div class="cmp-tools">
  <button type="button" id="cmpNext">查看下一项缺价</button>
  <button type="button" id="cmpPreview" hidden>用参考价估算行程</button>
  <button type="button" class="primary" id="cmpRun">用已选报价生成行程 →</button>
 </div>
</section>
<div class="cmp-overview" id="cmpOverview"></div>
<label>航段或住宿<select id="cmpTask"></select></label>
<div class="cmp-conditions"><span id="cmpConditions"></span><button type="button" id="cmpCopy">复制查询条件</button></div>
<div id="cmpBoard"></div>
<section id="cmpEditor" hidden></section>

<details class="help"><summary>核价规则与有效期</summary>
<p>机票按单人直飞含税价，酒店按一间独立客房全程含税价。请核对航班、分店、舱位、行李、餐食和退改条件。</p>
<p>默认只使用已核总价和完整含税报价。可单独勾选携程参考价，或点“用参考价估算行程”，只在缺少已核总价时采用携程参考价。请另核房型、税费和行李。未标明计价单位的金额不参与估算。</p>
<p>手动核对的报价按城市和日期保存在本浏览器，可逐条删除，超过 24 小时不再参与计算。</p>
<p>查询后可以逐项查看携程报价。粘贴航班或酒店信息时，金额和预订条件仍需自行核对填写。</p></details>`;
let volatile=false;
function readQuotes(){
 if(volatile)return entries;
 try{
  const saved=JSON.parse(localStorage.getItem(storeKey)||'[]');
  if(!Array.isArray(saved))throw Error();
  return saved.filter(d=>d&&typeof d.taskKey==='string');
 }catch{volatile=true;return entries;}
}
entries=readQuotes();
if(volatile)notice('暂时无法读取本机报价，本次修改仅在当前页面有效。',true);
// Serialize read-modify-write across tabs. A deletion acts on the exact ID
// the user saw, so it cannot delete a fresher revision of the same quote.
async function mutateQuotes(update){
 const commit=()=>{
  // Keep records from earlier releases intact, outside the active quote quota.
  const saved=readQuotes(),inactive=saved.filter(d=>!M.providers.includes(d.provider));
  const next=inactive.concat(update(saved.filter(d=>M.providers.includes(d.provider))));
  if(!volatile)try{localStorage.setItem(storeKey,JSON.stringify(next));}
  catch{volatile=true;}
  entries=next;
 };
 if(navigator.locks)await navigator.locks.request(storeKey,commit);
 else commit();
}
window.addEventListener('storage',e=>{
 if(e.key!==null&&e.key!==storeKey||volatile)return;
 const next=readQuotes();
 const relevant=list=>JSON.stringify(list.filter(x=>M.providers.includes(x.provider)&&tasks.some(t=>M.key(t)===x.taskKey)));
 const affected=relevant(next)!==relevant(entries);
 entries=next;
 if(affected){
  // Do not change the active source of another open route.
  if($('priceSource').value==='compare'){quoteRevision++;invalidate();}
  if(!box.hidden){render();notice('其他标签页已更新本次报价，已同步。');}
 }
});
function input(){
 const offers=entries.filter(d=>M.providers.includes(d.provider)&&
  (!snapshot.freshSearchSince||Date.parse(d.capturedAt)>=snapshot.freshSearchSince));
 return {tasks,dateOptions,preview,cities:currentCities(),snapshot,signature,entries:offers,references:$('cmpRefs').checked};
}
function selectMode(){
 if($('priceSource').value!=='compare')$('priceSource').value='compare';
}
function changed(){selectMode();quoteRevision++;invalidate();render();}
function closeEditor(){editor=null;$('cmpEditor').hidden=true;$('cmpEditor').replaceChildren();}
function date(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||
   !Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value)
  throw Error('请确认查价日期');
 return value;
}
function city(name){
 if(typeof name!=='string'||!name.trim()||name.length>120||/[\x00-\x1f\x7f]/.test(name))throw Error('请确认查价城市');
 return name.trim();
}
function conditions(t){
 if(t?.type==='flight')return city(t.fromName)+' → '+city(t.toName)+' · '+date(t.date)+' · 单程直飞 · 1 位成人 · 人民币含税总价';
 if(t?.type!=='hotel')throw Error('请先选择机票或酒店');
 const checkin=date(t.checkIn),checkout=date(t.checkOut);
 if(checkin>=checkout)throw Error('退房日应晚于入住日');
 const nights=(Date.parse(checkout)-Date.parse(checkin))/86400000;
 return city(t.cityName)+' · '+checkin+' 入住，'+checkout+' 退房 · '+nights+' 晚 · 1 位成人 · 1 间房 · 人民币含税总价';
}
// A city without a Ctrip ID still has a calendar for manual comparison.
function itinerary(){
 dateOptions=undefined;try{const plan=extPlan();dateOptions=plan.dateOptions;return plan.tasks;}
 catch(e){
  const home={name:$('homeName').value,id:$('home').value},all=[home,...stations,home];
  if(!all.some(x=>TravelWorld.city(x.name)?.manualOnly)||tripProblem())throw e;
  const out=[];
  for(let i=0;i<all.length-1;i++){
   const a=all[i],b=all[i+1],international=!!(TravelWorld.city(a.name)||TravelWorld.city(b.name));
   out.push({type:'flight',international,from:a.id,to:b.id,fromName:a.name,toName:b.name,
    date:i?a.departureDate:international?$('start').value:b.arrivalDate,
    ...(b===home?{returnBy:$('end').value}:{arrivalDate:b.arrivalDate})});
   if(b!==home)out.push({type:'hotel',city:b.id,cityName:b.name,checkIn:b.arrivalDate,checkOut:b.departureDate});
  }
  return out;
 }
}
function refresh(){
 $('cmpFlex').checked=$('includeFlex').checked;
 $('cmpNights').checked=$('flexNights').checked;
 $('cmpNightOption').hidden=!$('cmpFlex').checked;
 try{
  const sig=extSignature(),next=itinerary();
  if(sig!==signature){signature=sig;selectedTask=0;closeEditor();notice('');}
  tasks=next;
  $('cmpTask').innerHTML=tasks.map((t,i)=>`<option value="${i}">${i+1} · ${esc(M.label(t))}</option>`).join('');
  $('cmpTask').value=String(selectedTask);
  render();
 }catch(e){
  tasks=[];signature='';closeEditor();
  for(const id of ['cmpBoard','cmpTask','cmpCount','cmpOverview','cmpHint','cmpDates','cmpConditions'])$(id).replaceChildren();
  $('cmpPreview').hidden=$('cmpNext').hidden=true;notice(e.message,true);
 }
}
function info(row,t){
 return t.type==='flight'?[row.airline,row.number,row.departure,row.arrival&&'→ '+row.arrival].filter(Boolean).join(' '):[row.name,row.roomType].filter(Boolean).join(' · ');
}
function record(o,t){
 const p=o.row.provenance;
 return `<div class="cmp-offer ${o.use?'':'cmp-muted'}"><strong>${fmt(o.price)}</strong><div>${esc(info(o.row,t))}
 <div>${o.expired?'已过期':o.manual?'已手动核价':o.reference?'携程参考价':'含税报价'} · ${esc(p.basis)}${p.accountDiscounts?.length?' · '+esc(p.accountDiscounts.join('、')):''} · ${esc(new Date(p.capturedAt).toLocaleString('zh-CN'))}</div></div>
 ${o.manual?`<button type="button" data-delete="${esc(o.row.id)}">删除</button>`:''}</div>`;
}
function card({task:t,offers}){
 return `<article class="cmp-card"><div class="cmp-head"><h4>携程${t.type==='flight'?'机票':'住宿'}</h4>
 <div class="cmp-tools">${t.url?jump(t.url,'打开携程查询'):''}
 <button type="button" data-add="ctrip">录入总价</button></div></div>
 ${t.url?'':'<p>该城市暂无携程查询链接，可录入已核实的携程总价。</p>'}
 ${offers.map(o=>record(o,t)).join('')}
 </article>`;
}
function render(){
 if(!tasks.length)return;
 const ctx={...input(),preview:false},rows=M.matrix(ctx),active=rows[selectedTask];if(!active)return;
 const strict=M.coverage(ctx,rows);
 const approximate={...ctx,preview:true};
 const estimates=M.matrix(approximate),available=M.coverage(approximate,estimates);
 let count=0,pending=0;
 $('cmpOverview').innerHTML=rows.map(({task,offers},i)=>{
  const ground=strict.ground[i].map(row=>({price:row.price,label:TravelJourney.names[row.mode],row}));
  const use=strict.usable[i].map(o=>({...o,label:M.names[o.provider]}));
  const sorted=use.concat(ground).sort((a,b)=>a.price-b.price);
  const estimate=available.usable[i].find(o=>o.reference);
  const low=sorted[0]||estimate;
  if(sorted.length)count++;else if(estimate)pending++;
  const state=sorted.length?'ready':estimate?'pending':'missing';
  const price=low?(low.reference?'参考 ':'')+fmt(low.price)+' · '+(low.label||M.names[low.provider]):'缺报价';
  const gap=sorted.filter(o=>!o.reference),diff=gap.length>1?gap.at(-1).price-gap[0].price:0;
  const detail=diff>0?'含税价相差 '+fmt(Math.round(diff*100)/100):sorted.length?sorted.length+' 条可选':'去补价';
  return `<button type="button" data-task="${i}" data-state="${state}" aria-pressed="${selectedTask===i}"><span>${esc(M.label(task))}</span>
   <span class="cmp-price">${esc(price)}<small>${esc(detail)}</small></span></button>`;
 }).join('');
 $('cmpCount').textContent=`可用 ${count} / ${rows.length} 项`+(pending?' · 另有 '+pending+' 项可估算':'');
 $('cmpDates').textContent=strict.total>1?'完整日期组合 '+strict.options.length+' / '+strict.total:strict.options.length?'全程已覆盖':'';
 const gaps=strict.missing,missing=available.missing;
 const ready=available.options.length>0;
 const estimated=available.usable.some((list,i)=>available.selected.has(i)&&list.some(o=>o.reference));
 $('cmpPreview').hidden=!ready||!estimated;
 $('cmpRun').classList.toggle('primary',!!strict.options.length||$('cmpPreview').hidden);
 $('cmpPreview').classList.toggle('primary',!strict.options.length);
 $('cmpRun').textContent=ctx.references?'按所选报价及携程参考价生成 →':'用已选报价生成行程 →';
 $('cmpNext').hidden=!gaps.length;
 $('cmpNext').textContent=missing.length?'去补缺少的报价':'去核对参考价';
 const focus=missing.length?missing:gaps;
 $('cmpNext').onclick=()=>{
  const target=focus.find(t=>tasks.indexOf(t)>selectedTask)||focus[0];
  if(target){go(tasks.indexOf(target));$('cmpTask').scrollIntoView({block:'start'});}
 };
 $('cmpHint').textContent=[
  strict.options.length?(strict.total>1?'已覆盖的日期可以直接计算。':'已覆盖往返交通和住宿，可生成行程。'):ready?'已可估算参考行程，核齐总价后可再生成。':'补齐 '+missing.length+' 项即可比较一组完整行程。'+(missing.length?'下一项为 '+M.label(missing[0])+'。':''),
  estimated?'携程参考价仅补齐缺价项，税费和行李仍需核对。':'',
  rows.some(({offers})=>offers.filter(o=>o.use&&!o.reference).length>1)?'价差按同一段的最高和最低含税总价计算，航班、房型和退改条件可能不同。':''
 ].filter(Boolean).join(' ');
 const rail=strict.ground[selectedTask];
 $('cmpBoard').innerHTML=(rail.length?'<p class="cmp-ground">'+rail.map(r=>esc(TravelJourney.names[r.mode]+' '+r.service+' · '+fmt(r.price))).join('　')+' · 已覆盖本段，接驳另计</p>':'')+
  card(active);
 $('cmpCtrip').hidden=!active.task.url;
 $('cmpConditions').textContent=conditions(active.task);
}
function edit(){
 const p='ctrip';
 const t=tasks[selectedTask],flight=t.type==='flight';
 const revisions=new Map();
 for(const x of entries)if(x.taskKey===M.key(t)&&x.provider===p){
  try{revisions.set(M.identity(M.checked(t,x,Date.parse(x.capturedAt))),x.id);}catch{}
 }
 editor={task:t,provider:p,signature,revisions};
 const input=(name,title,type='text')=>`<label>${title}<input type="${type}" name="${name}" maxlength="160" required></label>`;
 const area=$('cmpEditor');
 area.hidden=false;
 area.innerHTML=`<h3>${M.names[p]} · ${esc(M.label(t))}</h3>
 <p>${flight?'填写单人直飞含税总价。起降时刻按各地时间填写。':'填写一间独立客房的全程总价，含到店必付税费。'}</p>
 <details class="help" id="cmpPastePanel">
 <summary>粘贴识别${flight?'航班':'酒店和房型'}</summary>
 <label>只粘贴一条报价，请去除订单、证件和联系方式。
 <textarea id="cmpPaste" rows="3" maxlength="2000" autocomplete="off" spellcheck="false" placeholder="仅在本机识别，金额和预订条件需手动核对"></textarea></label>
 <button type="button" id="cmpParse">识别并填入</button>
 <p id="cmpPasteNotice" role="status"></p></details>
 ${flight?`<p class="cmp-airports">请核对两端机场，缺少代码时该端将使用备用接驳时长。</p>`:''}
 <form id="cmpForm">
 <div class="form two">${flight?
 input('number','航班号')+input('airline','航空公司')+
 `<label>起飞机场代码（可选）<input name="originAirport" placeholder="如 PEK" maxlength="3" pattern="[a-zA-Z]{3}"></label><label>到达机场代码（可选）<input name="destinationAirport" placeholder="如 NRT" maxlength="3" pattern="[a-zA-Z]{3}"></label>`+input('departure','起飞时间（当地）','datetime-local')+input('arrival','抵达时间（当地）','datetime-local'):
 input('name','酒店全名（含分店）')+input('roomType','完整房型')}
 <label>含税总价 / 人民币<input name="price" type="number" required min="0.01" step="0.01" placeholder="核对后填入，不填起价"></label>
 ${input('terms',flight?'舱位、行李及退改条件':'早餐及取消条件')}</div>
 <label class="check"><input type="checkbox" name="welcome">使用携程新人首单优惠</label>
 <label class="check"><input required name="confirmed" type="checkbox">已核对行程、人数、含税总价、附加费用及优惠资格</label>
 <div class="cmp-tools"><button class="primary" type="submit">保存核价</button><button type="button" id="cmpClose">取消</button></div>
 <p role="alert" id="cmpError" class="error"></p></form>`;
 $('cmpClose').onclick=closeEditor;
 $('cmpParse').onclick=()=>{
  const raw=$('cmpPaste'),tip=$('cmpPasteNotice'),fields=$('cmpForm').elements;
  const text=raw.value.trim();
  raw.value='';
  if(!text){tip.textContent='请先粘贴一条商品信息。';return;}
  const data=TravelQuotePaste.parse(t,text);
  const keys=flight?['number','airline','departure','arrival']:['name','roomType'];
  if(!keys.some(k=>data[k])){tip.textContent=data.warning||'未识别到可用信息，请按下方字段填写。';return;}
  // A newly pasted product must never inherit a previously entered price or confirmation.
  $('cmpForm').reset();
  for(const k of keys)if(data[k])fields.namedItem(k).value=['departure','arrival'].includes(k)?data[k].replace(' ','T'):data[k];
  tip.textContent=data.warning||'已填入识别结果。请核对并填写含税总价和预订条件。';
 };
 $('cmpForm').onsubmit=async ev=>{
  ev.preventDefault();
  try{
   if(busy||extBusy||!editor||editor.signature!==extSignature())throw Error('行程已变化或正在查询，请稍后重新核价。');
   const data=Object.fromEntries(new FormData(ev.target));
   const item={...data,provider:p,taskKey:M.key(t),confirmed:data.confirmed==='on',welcome:data.welcome==='on',
    price:Number(data.price),currency:'CNY',id:'cmp-'+crypto.randomUUID(),capturedAt:new Date().toISOString()};
   if(flight)for(const k of ['departure','arrival'])item[k]=data[k].replace('T',' ');
   const id=M.identity(M.checked(t,item)),opened=editor;
   await mutateQuotes(latest=>{
    if(opened.signature!==extSignature())throw Error('行程已变化，请重新核价。');
    const old=opened.revisions.get(id);
    if(old&&!latest.some(x=>x.id===old))throw Error('其他页面已删除或更新这笔报价，请关闭后重新核对。');
    const next=latest.filter(x=>{
     if(x.taskKey!==item.taskKey)return true;
     let same=false;
     try{same=M.identity(M.checked(t,x,Date.parse(x.capturedAt)))===id;}catch{return false;}
     if(same&&old!==x.id)throw Error('其他页面已更新这笔报价，请关闭后重新核对。');
     return !same;
    });
    if(next.length>=500)throw Error('本机核价记录已满，请先删除过期记录。');
    return [...next,item];
   });
   if(editor===opened)closeEditor();
   changed();
   notice('已核对 '+M.names[p]+' 总价 '+fmt(item.price)+'。'+(volatile?'本机存储失败，仅本页有效。':'同一产品和条件只保留最新报价。'),volatile);
   if(!editor)$('cmpCount').scrollIntoView({block:'center'});
  }catch(e){if($('cmpError')&&editor?.task===t)$('cmpError').textContent=e.message;else notice(e.message,true);}
 };
 area.scrollIntoView({block:'nearest'});($('cmpPastePanel')?.open?$('cmpPaste'):$('cmpForm').querySelector('input')).focus({preventScroll:true});
}
function go(i){selectedTask=i;$('cmpTask').value=String(i);closeEditor();render();}
$('cmpTask').onchange=()=>go(Number($('cmpTask').value));
box.addEventListener('change',e=>{
 if(e.target.id==='cmpRefs')changed();
 else if(['cmpFlex','cmpNights'].includes(e.target.id)){
  const target=$(e.target.id==='cmpFlex'?'includeFlex':'flexNights');
  target.checked=e.target.checked;
  target.dispatchEvent(new Event('change',{bubbles:true}));
  refresh();
 }
});
box.addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b||busy||extBusy)return;
 if(b.dataset.task)go(Number(b.dataset.task));
 if(b.dataset.add==='ctrip')edit();
 if(b.dataset.delete){
  const id=b.dataset.delete;
  await mutateQuotes(latest=>latest.filter(x=>x.id!==id));changed();
  notice(volatile?'已从本页移除，本机存储不可用。':'已删除所选报价。',volatile);
 }
});
$('cmpCopy').onclick=async()=>{
 const text=$('cmpConditions').textContent;
 try{await navigator.clipboard.writeText(text);$('cmpCopy').textContent='已复制';}
 catch{
  const range=document.createRange();range.selectNodeContents($('cmpConditions'));
  const selection=getSelection();selection.removeAllRanges();selection.addRange(range);
  $('cmpCopy').textContent='已选中，请复制';
 }
 setTimeout(()=>$('cmpCopy').textContent='复制查询条件',2000);
};
$('cmpCtrip').onclick=async()=>{
 if(!tasks.length||busy||extBusy)return;
 selectMode();notice('携程查询中。登录、重试或取消请切换到浏览器扩展。');
 await $('extQuery').onclick();
 refresh();notice($('extStatus').textContent.slice(0,220)+(autoQuoteGate?.state==='paused'?' 请切换到“浏览器扩展”继续或取消。':''),['failed','stale'].includes(autoQuoteGate?.state));
};
$('cmpRestore').onclick=()=>{
 if(busy||extBusy)return;
 $('qRestore').click();showSourceTab('compare');selectMode();refresh();notice($('qMessage').textContent);
};
async function generate(usePreview){
 if(busy||extBusy)return;
 preview=usePreview;
 try{
  selectMode();entries=readQuotes();window.comparePricing();
  if($('run').disabled)throw Error('请先在浏览器扩展中完成或取消当前查询。');
  notice(usePreview?'正在估算参考行程。机票税费、行李及逐晚住宿价格待核。':'已提交本次报价。');
  await $('run').onclick();
  const ok=result?.pricing?.comparison&&result.plans?.length;
  notice(ok?'已生成 '+result.plans.length+' 个'+(result.pricing.estimated?'参考':'')+'方案，请在第 4 步查看费用和接驳。':$('status').textContent,!ok);
  }catch(e){
  if(result?.pricing?.comparison){invalidate();$('gaSourceStatus').textContent='报价已变化，请重新计算。';}
  render();notice(e.message,true);
 }
 finally{preview=false;}
}
$('cmpRun').onclick=()=>generate(false);
$('cmpPreview').onclick=()=>generate(true);
window.comparePricing=()=>{
 if(extBusy||busy&&autoQuoteGate?.state==='pending')throw Error('请等待本次查询结束。');
 if(signature!==extSignature())refresh();
 if(!tasks.length)throw Error('请检查城市、日期并重新核价。');
 return M.pricing(input());
};
window.addEventListener('travel-query-state',({detail})=>{
 if(!detail?.message)return;
 notice('携程 · '+detail.message+(detail.state==='paused'?' 请切换到“浏览器扩展”继续或取消。':''),['stale','failed'].includes(detail.state));
 if(!box.hidden)refresh();
});
window.addEventListener('travel-route-restored',()=>{
 signature='';tasks=[];closeEditor();notice('');
});
const start=window.showSourceTab;
window.showSourceTab=function(name,...args){
 start(name,...args);
 if(name==='compare'){selectMode();refresh();}
};
new MutationObserver(()=>{
 if(!box.hidden){selectMode();refresh();}
 else if($('priceSource').value==='compare')$('priceSource').value='auto';
}).observe(box,{attributes:true,attributeFilter:['hidden']});
for(const type of ['travel-config-change','travel-quote-updated','travel-intermodal-change'])window.addEventListener(type,()=>{if(!box.hidden)refresh();});
document.querySelector('aside').addEventListener('change',e=>{
 if(!box.hidden&&!box.contains(e.target))refresh();
});
$('priceSource').addEventListener('change',()=>{if($('priceSource').value==='compare')showSourceTab('compare');});
if(new URLSearchParams(location.search).get('view')==='compare')showSourceTab('compare');
})();
