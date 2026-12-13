'use strict';
(()=>{
const M=TravelCompare,box=$('pane-compare'),storeKey='xingjian.checked.v1';
const enabled=new Set(M.providers),drafts=new Map(),requests=new Map();
let entries=[],tasks=[],signature='',selectedTask=0,editor=null;
const fmt=v=>'¥'+v.toLocaleString('zh-CN',{maximumFractionDigits:2});
const notice=(s,error=false)=>{$('cmpStatus').textContent=s;$('cmpStatus').className=error?'message error':'message';};
const jump=(url,text)=>`<a target="_blank" rel="noopener noreferrer" href="${esc(url)}">${esc(text)} ↗</a>`;
const options=M.providers.map(p=>`<label class="check"><input type="checkbox" data-provider="${p}" checked>${M.names[p]}</label>`).join('');
box.innerHTML=`<div class="cmp-head"><h3>比价平台</h3><span>1 位成人 · 1 间房 · 人民币</span></div>
<div class="cmp-pills">${options}</div>
<div class="cmp-head"><label class="check"><input type="checkbox" id="cmpRefs">允许携程参考价参与计算</label>
<div>请另行核对行李、到店税费和优惠资格</div></div>
<div class="cmp-tools"><button type="button" id="cmpCtrip">查携程全程</button><button type="button" id="cmpFly">查飞猪全程</button><button type="button" id="cmpRestore">恢复上次机酒报价</button></div>
<p id="cmpStatus" role="status" aria-live="polite"></p>
<div class="cmp-overview" id="cmpOverview"></div>
<label>航段或住宿<select id="cmpTask"></select></label>
<div id="cmpBoard"></div>
<section id="cmpEditor" hidden></section>
<div class="cmp-head"><span id="cmpCount"></span><button type="button" class="primary" id="cmpRun">用已选报价生成行程 →</button></div>
<details class="help"><summary>比价规则与报价有效期</summary>
<p>机票按单人直飞含税价，酒店按一间独立客房全程含税价。请核对航班、分店、舱位、行李、餐食和退改条件。不同产品只能比较预算，不能计算同款差价。</p>
<p>展示价不参与计算。勾选携程参考价后，行间会单列估算。请在预订前重新查价。</p>
<p>手动核对的报价按城市和日期保存在本浏览器，可逐条删除，超过 24 小时不再参与计算。扩展展示价仅保留在当前页面。</p>
<p>扩展可查携程和飞猪。飞猪需要 Mac 本机服务和官方工具。去哪儿请用 App，Booking.com 和 Agoda 请打开官网。粘贴商品信息后，仍需手填含税总价和预订条件。</p></details>
<details class="help"><summary>导入飞猪报价</summary>
<label>当前航段或住宿的单次查询结果（JSON）<input type="file" accept=".json" id="cmpFile"></label></details>`;
try{
 const saved=JSON.parse(localStorage.getItem(storeKey)||'[]');
 if(Array.isArray(saved))entries=saved.filter(d=>d&&typeof d.taskKey==='string').slice(-500);
}catch{notice('浏览器本机存储不可用，仅在当前页面保存。',true);}
function save(){
 try{localStorage.setItem(storeKey,JSON.stringify(entries));}
 catch{notice('本机存储失败，请保留当前页面。',true);}
}
function input(){
 const offers=snapshot.freshSearchSince?entries.filter(d=>Date.parse(d.capturedAt)>=snapshot.freshSearchSince):entries;
 return {tasks,cities:currentCities(),snapshot,signature,entries:offers,enabled:[...enabled],references:$('cmpRefs').checked};
}
function selectMode(){
 if($('priceSource').value!=='compare')$('priceSource').value='compare';
}
function changed(){selectMode();quoteRevision++;invalidate();render();}
function closeEditor(){editor=null;$('cmpEditor').hidden=true;$('cmpEditor').replaceChildren();}
function extraLink(p,t){
 if(p==='ctrip')return {url:t.url,prefilled:!!t.url,note:t.url?'按单人报价。请核对税费和优惠资格。':'该城市没有携程查询标识。'};
 return p==='qunar'?TravelQunar.link(t):TravelPartnerLinks.link(p,t);
}
// A city without a Ctrip ID still has a calendar for manual comparison.
function itinerary(){
 try{return extPlan().tasks;}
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
 try{
  const sig=extSignature(),next=itinerary();
  if(sig!==signature){signature=sig;selectedTask=0;closeEditor();requests.clear();drafts.clear();notice('');}
  tasks=next;
  $('cmpTask').innerHTML=tasks.map((t,i)=>`<option value="${i}">${i+1} · ${esc(M.label(t))}</option>`).join('');
  $('cmpTask').value=String(selectedTask);
  render();
 }catch(e){
  tasks=[];signature='';closeEditor();requests.clear();drafts.clear();
  for(const id of ['cmpBoard','cmpTask','cmpCount','cmpOverview'])$(id).replaceChildren();
  notice(e.message,true);
 }
}
const sourceKey=(t,p)=>p+M.key(t);
function info(row,t){
 return t.type==='flight'?[row.airline,row.number,row.departure,row.arrival&&'→ '+row.arrival].filter(Boolean).join(' '):[row.name,row.roomType].filter(Boolean).join(' · ');
}
function record(o,t){
 const p=o.row.provenance;
 return `<div class="cmp-offer ${o.use?'':'cmp-muted'}"><strong>${fmt(o.price)}</strong><div>${esc(info(o.row,t))}
 <div>${o.expired?'已过期':o.manual?'已手动核价':o.reference?'携程参考价':'含税报价'} · ${esc(p.basis)}${p.accountDiscounts?.length?' · '+esc(p.accountDiscounts.join('、')):''} · ${esc(new Date(p.capturedAt).toLocaleString('zh-CN'))}</div></div>
 ${o.manual?`<button type="button" data-delete="${esc(o.row.id)}">删除</button>`:''}</div>`;
}
function draft(d,t,p,i){
 const price=M.amount(d.price)?fmt(d.price)+(d.basis==='night'?' 起/晚':' 展示价'):'总价未披露';
 const link=typeof d.url==='string'&&/^https:\/\/router\.feizhu\.com\//.test(d.url)?jump(d.url,'查看详情'):'';
 return `<div class="cmp-offer"><strong>${price}</strong><div>${esc(info(d,t))}<div>${esc(d.subtitle||'请核对含税总价')} ${link}</div></div>
 <button type="button" data-add="${p}" data-draft="${i}">核价</button></div>`;
}
function card({task:t,offers},p){
 const link=extraLink(p,t),rows=offers.filter(o=>o.provider===p),batch=drafts.get(sourceKey(t,p));
 const can=!!t.url&&p==='fliggy';
 const mode=p==='ctrip'&&t.url?'全程查询':can?'候选报价':'手动核价';
 return `<article class="cmp-card"><div class="cmp-head"><h4>${M.names[p]}</h4><div>${mode}</div>
 <div class="cmp-tools">${link.url?jump(link.url,p==='qunar'?'下载 App':link.prefilled?'打开查询':'官网'):''}
 ${can?`<button type="button" data-query="${p}">查${M.names[p]}</button>`:''}
 <button type="button" data-add="${p}">${can||p==='ctrip'?'录入总价':'粘贴或录入报价'}</button></div></div>
 ${!link.prefilled?`<div>${esc(link.note)}</div>`:''}
 ${rows.map(o=>record(o,t)).join('')}
 ${batch?`<p>${esc(batch.message)} · ${esc(batch.time)}</p>${batch.items.map((d,i)=>draft(d,t,p,i)).join('')}`:''}</article>`;
}
function parallel(t,offers){
 // Display unconfirmed observations alongside checked totals without ranking them together.
 const groups=new Map(),flight=t.type==='flight';
 function note(p,d,price,state){
  if(!enabled.has(p)||!M.amount(price))return;
  if(flight&&(!d.number||!d.departure||!d.arrival))return;
  if(!flight&&!d.name)return;
  const id=flight?d.number.replace(/\s/g,'').toUpperCase()+' · '+d.departure+' → '+d.arrival:d.name.trim();
  if(!groups.has(id))groups.set(id,new Map());
  const row=groups.get(id);
  if(!row.has(p))row.set(p,new Set());
  row.get(p).add(fmt(price)+' '+state);
 }
 for(const o of offers)if(!o.expired)note(o.provider,o.row,o.price,(o.reference?'参考价':'已核总价')+(flight?'':' · '+o.row.roomType));
 const batch=drafts.get(sourceKey(t,'fliggy'));
 for(const d of batch?.items||[])note('fliggy',d,d.price,d.basis==='night'?'起/晚':'展示价');
 const both=[...groups].filter(([,row])=>row.size>1);
 if(!both.length)return '';
 return '<section class="cmp-matches"><h4>'+(flight?'同一航班对照':'同名酒店对照')+'</h4>'+
 both.map(([id,row])=>'<div><strong>'+esc(id)+'</strong><div class="cmp-pills">'+[...row].map(([p,v])=>'<span>'+M.names[p]+' '+esc([...v].join(' / '))+'</span>').join('')+'</div></div>').join('')+
 '<div>'+(flight?'请核对税费、舱位、行李和退改条件。':'请核对酒店地址、房型、晚数和取消条件。')+'展示价仅供对照。</div></section>';
}
function render(){
 if(!tasks.length)return;
 const rows=M.matrix(input()),active=rows[selectedTask];if(!active)return;
 let count=0;
 $('cmpOverview').innerHTML=rows.map(({task,offers},i)=>{
  const use=offers.filter(o=>o.use),low=use[0];
  if(low)count++;
  return `<button type="button" data-task="${i}" aria-pressed="${selectedTask===i}"><span>${esc(M.label(task))}</span>
   <span>${low?(low.reference?'参考 ':'')+fmt(low.price)+' · '+M.names[low.provider]+' / '+use.length+' 条':offers.some(o=>o.reference)?'有待核参考价':'待核价'}</span></button>`;
 }).join('');
 $('cmpCount').textContent=`可用 ${count} / ${rows.length} 项 · 显示各项最低可用价`;
 $('cmpBoard').innerHTML=parallel(active.task,active.offers)+M.providers.filter(p=>enabled.has(p)).map(p=>card(active,p)).join('')||'<p>请至少选择一个平台。</p>';
 $('cmpCtrip').hidden=!enabled.has('ctrip')||!active.task.url;
 $('cmpFly').hidden=!enabled.has('fliggy')||!active.task.url;
}
function edit(p,i){
 const t=tasks[selectedTask],flight=t.type==='flight',d=drafts.get(sourceKey(t,p))?.items[i]||{};
 editor={task:t,provider:p,signature};
 const input=(name,title,value='',type='text')=>`<label>${title}<input type="${type}" name="${name}" maxlength="160" required value="${esc(value)}"></label>`;
 const area=$('cmpEditor');
 area.hidden=false;
 area.innerHTML=`<h3>${M.names[p]} · ${esc(M.label(t))}</h3>
 <p>${flight?'填写单人直飞含税总价。起降时刻按各地时间填写。':'填写一间独立客房的全程总价，含到店必付税费。'}${i!=null?'请对照预订页核实已填信息。':''}</p>
 ${i!=null?'':`<details class="help" id="cmpPastePanel" ${['qunar','booking','agoda'].includes(p)?'open':''}>
 <summary>粘贴识别${flight?'航班':'酒店和房型'}</summary>
 <label>只粘贴一条报价，请去除订单、证件和联系方式。
 <textarea id="cmpPaste" rows="3" maxlength="2000" autocomplete="off" spellcheck="false" placeholder="仅在本机识别，金额和预订条件需手动核对"></textarea></label>
 <button type="button" id="cmpParse">识别并填入</button>
 <p id="cmpPasteNotice" role="status"></p></details>`}
 <form id="cmpForm">
 <div class="form two">${flight?
 input('number','航班号',d.number)+input('airline','航空公司',d.airline)+
 '<label>起飞机场代码（可选）<input name="originAirport" placeholder="如 PEK" maxlength="3" pattern="[a-zA-Z]{3}"></label><label>到达机场代码（可选）<input name="destinationAirport" placeholder="如 NRT" maxlength="3" pattern="[a-zA-Z]{3}"></label>'+input('departure','起飞时间（当地）',d.departure?.replace(' ','T'),'datetime-local')+input('arrival','抵达时间（当地）',d.arrival?.replace(' ','T'),'datetime-local'):
 input('name','酒店全名（含分店）',d.name)+input('roomType','完整房型',d.roomType)}
 <label>含税总价 / 人民币<input name="price" type="number" required min="0.01" step="0.01" placeholder="核对后填入，不填起价"></label>
 ${input('terms',flight?'舱位、行李及退改条件':'早餐及取消条件')}</div>
 <label class="check"><input type="checkbox" name="welcome">使用该平台新人首单优惠</label>
 <label class="check"><input required name="confirmed" type="checkbox">已核对行程、人数、含税总价、附加费用及优惠资格</label>
 <div class="cmp-tools"><button class="primary" type="submit">保存并参与比价</button><button type="button" id="cmpClose">取消</button></div>
 <p role="alert" id="cmpError" class="error"></p></form>`;
 $('cmpClose').onclick=closeEditor;
 if(i==null)$('cmpParse').onclick=()=>{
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
 $('cmpForm').onsubmit=ev=>{
  ev.preventDefault();
  try{
   if(busy||extBusy||!editor||editor.signature!==extSignature())throw Error('行程已变化或正在查询，请稍后重新核价。');
   const data=Object.fromEntries(new FormData(ev.target));
   const item={...data,provider:p,taskKey:M.key(t),confirmed:data.confirmed==='on',welcome:data.welcome==='on',
    price:Number(data.price),currency:'CNY',id:'cmp-'+crypto.randomUUID(),capturedAt:new Date().toISOString()};
   if(flight)for(const k of ['departure','arrival'])item[k]=data[k].replace('T',' ');
   const id=M.identity(M.checked(t,item));
   entries=entries.filter(x=>{
    if(x.taskKey!==item.taskKey)return true;
    try{return M.identity(M.checked(t,x,Date.parse(x.capturedAt)))!==id;}catch{return false;}
   });
   if(entries.length>=500)throw Error('本机比价记录已满，请先删除过期记录。');
   entries.push(item);closeEditor();notice('已核对 '+M.names[p]+' 总价 '+fmt(item.price)+'。同平台同条件仅保留最新报价。');
   save();changed();$('cmpOverview').scrollIntoView({block:'nearest'});
  }catch(e){$('cmpError').textContent=e.message;}
 };
 area.scrollIntoView({block:'nearest'});($('cmpPastePanel')?.open?$('cmpPaste'):$('cmpForm').querySelector('input')).focus({preventScroll:true});
}
function receive(p,t,data){
 const items=Array.isArray(data?.items)?data.items.filter(it=>it&&typeof it==='object').slice(0,6):[];
 drafts.set(sourceKey(t,p),{items,time:new Date().toLocaleTimeString('zh-CN'),message:String(data?.message||'未取得候选').slice(0,260)});
 render();
}
async function search(provider,all=false){
 if(!tasks.length||busy||extBusy)return;
 selectMode();
 const items=(all?tasks:[tasks[selectedTask]]).map(task=>({task,provider})),sig=signature;
 try{
  const ping=await extCall('PING');
  if(!ping.comparison)throw Error('请安装并重新加载新版个人版扩展。');
  if(sig!==extSignature())throw Error('查询条件已变动。');
  window.dispatchEvent(new Event('travel-route-used'));
  const result=await extCall('COMPARE',items);
  if(result?.status!=='opened')throw Error(result?.message||'扩展未打开，请刷新后重试。');
  requests.set(result.request,{sig,items,done:new Set()});
  notice('请在扩展页开始查询。展示价只用于核对，不自动计入行程。');
 }catch(e){notice(e.message,true);}
}
window.addEventListener('message',e=>{
 const m=e.data;
 if(e.source!==window||e.origin!==location.origin||m?.channel!=='xingjian-compare-result')return;
 const request=requests.get(m.request);
 if(!request||!Number.isInteger(m.index)||request.sig!==extSignature())return;
 const item=request.items[m.index];if(!item)return;
 request.done.add(m.index);receive(item.provider,item.task,m.payload);
 const count=request.items.reduce((n,i)=>n+(drafts.get(sourceKey(i.task,i.provider))?.items?.length||0),0);
 notice(M.names[item.provider]+' 已回传 '+request.done.size+' / '+request.items.length+' 项，共 '+count+' 条候选。请核对总价后再参与计算。');
});
function go(i){selectedTask=i;$('cmpTask').value=String(i);closeEditor();render();}
$('cmpTask').onchange=()=>go(Number($('cmpTask').value));
box.addEventListener('change',e=>{
 const p=e.target.dataset.provider;
 if(p){e.target.checked?enabled.add(p):enabled.delete(p);closeEditor();changed();}
 else if(e.target.id==='cmpRefs')changed();
});
box.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b||busy||extBusy)return;
 if(b.dataset.task)go(Number(b.dataset.task));
 if(b.dataset.add)edit(b.dataset.add,b.dataset.draft);
 if(b.dataset.query)search(b.dataset.query);
 if(b.dataset.delete){entries=entries.filter(x=>x.id!==b.dataset.delete);save();changed();}
});
$('cmpFile').onchange=async e=>{
 const file=e.target.files[0],t=tasks[selectedTask],sig=signature;if(!file)return;
 try{
  if(!t||file.size>1500000)throw Error('请先选择行程，文件不能超过 1.5 MB。');
  const data=TravelFlyai.parse(t,await file.text());
  if(sig!==extSignature())throw Error('行程已变更。');
  receive('fliggy',t,data);notice('已导入飞猪候选，手动核实日期、城市与价格后才可使用。');
 }catch(e){notice(e.message,true);}finally{$('cmpFile').value='';}
};
$('cmpFly').onclick=()=>search('fliggy',true);
$('cmpCtrip').onclick=async()=>{
 if(!tasks.length||busy||extBusy)return;
 selectMode();notice('携程查询中。登录、重试或取消请切换到浏览器扩展。');
 await $('extQuery').onclick();
 refresh();notice($('extStatus').textContent.slice(0,220));
};
$('cmpRestore').onclick=()=>{
 if(busy||extBusy)return;
 $('qRestore').click();showSourceTab('compare');selectMode();refresh();notice($('qMessage').textContent);
};
$('cmpRun').onclick=()=>{
 if(busy||extBusy)return;
 try{selectMode();window.comparePricing();$('run').click();}catch(e){notice(e.message,true);}
};
window.comparePricing=()=>{
 if(extBusy||busy&&autoQuoteGate?.state==='pending')throw Error('请等待本次查询结束。');
 if(signature!==extSignature())refresh();
 if(!tasks.length)throw Error('请检查城市、日期并重新核价。');
 return M.pricing(input());
};
window.addEventListener('travel-route-restored',({detail})=>{
 enabled.clear();
 for(const el of box.querySelectorAll('input[data-provider]')){
  el.checked=detail.providers.includes(el.dataset.provider);
  if(el.checked)enabled.add(el.dataset.provider);
 }
 signature='';tasks=[];drafts.clear();requests.clear();closeEditor();notice('');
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
for(const type of ['travel-config-change','travel-quote-updated'])window.addEventListener(type,()=>{if(!box.hidden)refresh();});
document.querySelector('aside').addEventListener('change',e=>{
 if(!box.hidden&&!box.contains(e.target))refresh();
});
$('priceSource').addEventListener('change',()=>{if($('priceSource').value==='compare')showSourceTab('compare');});
if(new URLSearchParams(location.search).get('view')==='compare')showSourceTab('compare');
})();
