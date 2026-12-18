'use strict';
// Manual observations, not live provider verification. Never mix them with synthetic offers.
const quoteKey='xingjian.manual-quotes.v1';
const quotePanel=document.createElement('section');quotePanel.className='card quote-panel';
quotePanel.innerHTML=`<p>首次保存将移除示例价。报价仅用于所填日期，由本浏览器保存，不自动上传。</p>
<div class="form two"><label>报价类型<select id="qType"><option value="flight">机票</option><option value="hotel">酒店整段住宿</option></select></label><label>来源<select id="qProvider"><option>携程</option><option>去哪儿</option><option>Booking.com</option><option>Agoda</option><option>航旅纵横</option><option>其他人工查询来源</option></select></label><label>采集时间<input id="qTime" type="datetime-local"></label><label>来源链接（可选）<input id="qUrl" type="url" placeholder="https://…"></label></div>
<div id="qFlight" class="form two"><label>出发城市<select id="qFrom"></select></label><label>到达城市<select id="qTo"></select></label><label>起飞时间（出发地）<input id="qDeparture" type="datetime-local"></label><label>到达时间（目的地）<input id="qArrival" type="datetime-local"></label><label>航班号<input id="qNumber" maxlength="300" placeholder="中转时填各段航班号"></label><label>航空公司<input id="qAirline" maxlength="300" placeholder="按报价页填写"></label><label>中转次数<input id="qConnections" type="number" min="0" max="2" value="0"></label>
<label>额外行李费 / 元<input id="qBagFare" type="number" min="0" step="0.01" placeholder="选填"></label>
<label>前往机场接驳费 / 元<input id="qOutFare" type="number" min="0" step="0.01" placeholder="选填"></label>
<label>落地后接驳费 / 元<input id="qInFare" type="number" min="0" step="0.01" placeholder="选填"></label>
<p class="tip" style="grid-column:1/-1">附加费只填本段全部旅客另付的金额，已含或免费填 0，未知请留空。含税票价中不要重复计入。</p></div>
<div id="qHotel" class="form two" hidden><label>入住城市<select id="qCity"></select></label><label>酒店全名<input id="qHotelName" maxlength="300" placeholder="含分店名"></label><label>房型（可选）<input id="qRoomType" maxlength="300" placeholder="完整房型"></label><label>纬度（WGS84，选填）<input id="qLat" type="number" step="any" min="-90" max="90"></label><label>经度（选填）<input id="qLon" type="number" step="any" min="-180" max="180"></label><label>入住日期<input id="qCheckIn" type="date"></label><label>退房日期<input id="qCheckOut" type="date"></label></div>
<div class="form two"><label>成人数<input id="qAdults" type="number" min="1" step="1" required value="1"></label><label>儿童数<input id="qChildren" type="number" min="0" step="1" required value="0"></label><label>全程房间数<input id="qRooms" type="number" min="1" step="1" required value="1"></label><label id="qPriceLabel">含税总价 / 元<input id="qPrice" type="number" min="0" step="0.01" placeholder="全部旅客或全部房间的总额"></label></div>
<label>报价条件<input id="qBasis" maxlength="300" placeholder="如经济舱含托运 20 kg，或含早餐、可退款"></label>
<label>报价原文（选填）<textarea id="qRaw" maxlength="5000" placeholder="仅供留存，不自动识别。请勿粘贴个人信息。"></textarea></label><label class="check"><input type="checkbox" id="qConfirmed">已核对日期、人数、房间数及报价条件，金额是全部旅客或全部房间的含税总价。</label>
<div class="actions"><button id="qSave">保存报价</button><button id="qBackup">下载备份</button><button id="qRestore">恢复本机报价</button><button id="restoreJP" hidden>恢复上次日本报价</button><button id="restoreWorld" hidden>恢复上次跨国 / 其他境外报价</button></div><p class="message" id="qMessage" role="status" aria-live="polite"></p><div id="qList"></div>`;
document.querySelector('.results .notice').after(quotePanel);
const qNow=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16);$('qTime').value=qNow();
function currentCities(){collect();return TravelWorld.markCities([{id:$('home').value,name:$('homeName').value.trim(),x:12,y:60},...stations.map((st,i)=>({id:st.id,name:st.name.trim(),x:35+i*5,y:20+i*10}))]);}
function quoteOptions(){const cities=currentCities();for(const id of ['qFrom','qTo','qCity']){const selected=$(id).value;const options=id==='qCity'?cities.slice(1):cities;$(id).innerHTML=options.map(c=>`<option value="${esc(c.id)}">${esc(c.name||'未填写城市')}</option>`).join('');if(options.some(c=>c.id===selected))$(id).value=selected;}}
function syncManualCities(){const cities=currentCities();if(cities.some(c=>!c.name)||new Set(cities.map(c=>c.name)).size!==cities.length)throw Error('先填写互不重复的城市名称');
 for(const old of snapshot.cities){const updated=cities.find(c=>c.id===old.id);const used=snapshot.flights.some(f=>f.from===old.id||f.to===old.id)||(snapshot.hotelStays||[]).some(h=>h.city===old.id)||(snapshot.activities||[]).some(a=>a.city===old.id);if(used&&(!updated||updated.name!==old.name))throw Error('已录入报价的城市不能直接改名或移除；请先删除关联报价');}
 snapshot.cities=TravelWorld.markCities([...snapshot.cities.filter(c=>!cities.some(n=>n.id===c.id)),...cities]);snapshot.timezone=TravelWorld.international(snapshot.cities)?'city-local':'Asia/Shanghai';}
// Old backups can contain manual quotes outside the comparison ledger.
// Preserve the original for backup and deletion, but do not price with it.
function archivedQuote(row){
 const name=row?.provenance?.provider??row?.provider;
 return typeof name==='string'&&/^(?:飞猪(?:旅行)?|fliggy|flyai)$/i.test(name.trim());
}
function activeQuotes(data){
 if(!data||data.mode!=='imported')return data;
 let result=data;
 for(const field of ['flights','hotels','hotelStays','activities']){
  if(!Array.isArray(data[field])||!data[field].some(archivedQuote))continue;
  if(result===data)result={...data};
  result[field]=data[field].filter(row=>!archivedQuote(row));
 }
 return result;
}
function recordList(){const entries=[...snapshot.flights.map(x=>({type:'flight',x,label:`${snapshot.cities.find(c=>c.id===x.from)?.name} → ${snapshot.cities.find(c=>c.id===x.to)?.name} · ${x.number||'航班号未提供'} · ${x.airline||'航空公司未提供'} · ${x.departure} · ¥${x.price}`})),...(snapshot.hotelStays||[]).map(x=>({type:'hotel',x,label:`${x.name} · ${x.checkIn}—${x.checkOut} · 整段 ¥${x.totalPrice}`})),...(snapshot.activities||[]).map(x=>({type:'activity',x,label:`旧活动记录 · ${x.name} · ¥${x.price}（仅供核对，以预计当地支出为准）`}))];return entries;}
function manualDescription(row){
 const p=row.provenance,group=p?.party;
 const parts=[p?.basis||''];
 if(p?.userConfirmed&&group)parts.push(group.adults+' 成人、'+group.children+' 儿童、'+group.rooms+' 间房');
 for(const [k,title] of Object.entries({bagFare:'行李',outFare:'出发接驳',inFare:'到达接驳'})){
  if(Number.isFinite(row[k]))parts.push(title+' ¥'+row[k]);
 }
 return parts.join(' · ');
}
function quoteList(){if(!snapshot.manual&&!snapshot.automatic){$('qList').textContent='尚未录入实际报价。';return;}const entries=recordList();$('qList').innerHTML=entries.map(e=>`<div class="row"><div>${esc(e.label)}<div>${esc(archivedQuote(e.x)?'历史平台（已停用，不参与计算）':e.x.provenance?.provider||'人工录入')} · ${esc(e.x.provenance?.capturedAt||'')} · ${esc(manualDescription(e.x))}</div></div><button data-delete-quote="${esc(e.x.id)}">删除</button></div>`).join('')||'实际报价集为空。';}
// Preserve the 0.9.1 Japan cache when collecting a new multi-country trip.
function quoteStorageKey(abroad=isInternational(),cities=[{name:$('homeName').value},...stations]){
 if(!abroad)return quoteKey;
 const areas=cities.map(c=>TravelWorld.city(c.name)).filter(Boolean);
 return quoteKey+(areas.length&&areas.every(a=>a.iso==='JP')?'.jp':'.world');
}
function updateRestoreButtons(){
 try{
  const key=quoteStorageKey();
  for(const [id,suffix] of [['restoreJP','.jp'],['restoreWorld','.world']]){
   const other=quoteKey+suffix;
   $(id).hidden=other===key||!localStorage.getItem(other);
  }
 }catch{}
}
window.addEventListener('travel-config-change',updateRestoreButtons);
$('homeRegion').addEventListener('change',updateRestoreButtons);
let restoreKey='';
for(const [id,suffix] of [['restoreJP','.jp'],['restoreWorld','.world']]){
 $(id).onclick=()=>{restoreKey=quoteKey+suffix;try{$('qRestore').click()}finally{restoreKey=''}};
}
function writeLocal(){try{localStorage.setItem(quoteStorageKey(TravelWorld.international(snapshot.cities),snapshot.cities),JSON.stringify({snapshot,stations,home:$('home').value,start:$('start').value,end:$('end').value,budget:$('budget').value}));}catch{throw Error('本机存储不可用或已满，请立即下载备份');}}
function manualBadge(){
 $('source').textContent=(snapshot.automatic?'来源：携程页面采集（仅字段校验，未核实库存）｜最近采集：':'来源：手动录入报价（非联网验价）｜最近保存：')+snapshot.capturedAt;
 const references=snapshot.automatic&&!snapshot.automaticReady&&snapshot.automaticTasks?.length&&
  !TravelQuoteIngest.missingReferenceTasks(snapshot.automaticTasks,snapshot).length;
 $('modeBadge').textContent=!snapshot.automatic?'人工录入 · 未核实库存':snapshot.automaticReady?'页面采集 · 未核实库存':
  references?'参考报价已齐 · 税费待核对':'缺少报价 · 未运行GA';
 quoteList();
}
function need(id){const value=$(id).value.trim();if(!value)throw Error('请补齐当前报价的必要字段');return value;}
function manualParty(basis){
 const party={adults:$('qAdults').valueAsNumber,children:$('qChildren').valueAsNumber,rooms:$('qRooms').valueAsNumber};
 if(!Object.values(party).every(Number.isSafeInteger)||party.adults<1||party.children<0||party.rooms<1)
  throw Error('请核对成人数、儿童数和房间数。成人和房间至少为 1，儿童可以为 0。');
 // Structured counts are confirmed by the user. Never infer party size from pasted text.
 const description=basis.normalize('NFKC').replace(/\s+/g,'');
 for(const [,n,unit] of description.matchAll(/(\d+|[零一二两三四五六七八九十])(?:位|名|个)?(成人|大人|儿童|小孩|间|人(?!民币|间|房|床|套)|大(?!床)|小(?!时))/gu)){
  const count=Number.isNaN(Number(n))?'零一二三四五六七八九十'.indexOf(n.replace('两','二')):Number(n);
  const expected=unit==='间'?party.rooms:unit==='人'?party.adults+party.children:
   ['儿童','小孩','小'].includes(unit)?party.children:party.adults;
  if(count!==expected)throw Error('报价条件中的人数或房间数与表单不一致，请核对。');
 }
 if(snapshot.manual||snapshot.automatic){
  const other=[...snapshot.flights,...(snapshot.hotelStays||[])].some(row=>{
   if(archivedQuote(row))return false;
   const group=row.provenance?.party;
   return group&&Object.keys(party).some(k=>group[k]!==party[k]);
  });
  if(other||snapshot.automatic&&(party.adults!==1||party.children!==0||party.rooms!==1))
   throw Error('请与已有报价保持相同的人数和房间数，或先移除不同条件的报价。');
 }
 return party;
}
const manualFees={qBagFare:'bagFare',qOutFare:'outFare',qInFare:'inFare'};
function clearManualFees(){for(const id of Object.keys(manualFees))$(id).value=''}
function readManualFees(item){
 for(const [id,key] of Object.entries(manualFees)){
  const field=$(id);
  if(!field.value&&!field.validity.badInput)continue;
  if(!field.validity.valid||!Number.isSafeInteger(Math.round(field.valueAsNumber*100)))
   throw Error('附加费应为非负人民币金额，最多两位小数，未知请留空。');
  item[key]=field.valueAsNumber;
 }
}
for(const id of ['qAdults','qChildren','qRooms','qBasis',...Object.keys(manualFees)])$(id).addEventListener('input',()=>{$('qConfirmed').checked=false;});
$('qType').onchange=()=>{
 const t=$('qType').value;$('qFlight').hidden=t!=='flight';$('qHotel').hidden=t!=='hotel';
 clearManualFees();$('qConfirmed').checked=false;
};
$('qSave').onclick=()=>{if(busy)return;try{
 quoteOptions();const type=$('qType').value,price=Number(need('qPrice'));if(!Number.isFinite(price)||price<0||Math.round(price*100)!==price*100&&Math.abs(price*100-Math.round(price*100))>1e-7)throw Error('总价必须是非负数，最多两位小数');if(!$('qConfirmed').checked)throw Error('请先核对日期、总价和报价口径');
 const captured=need('qTime');if(!Number.isFinite(Date.parse(captured)))throw Error('采集时间无效');const link=$('qUrl').value.trim();if(link&&!/^https?:\/\//.test(link))throw Error('来源链接需为HTTP或HTTPS');
 const id='manual-'+crypto.randomUUID(),basis=need('qBasis');const provenance={provider:$('qProvider').value,capturedAt:captured,sourceUrl:link,basis,party:manualParty(basis),currency:'CNY',tax:'included',rawText:$('qRaw').value,userConfirmed:true};let item;
 if(type==='flight'){const departure=need('qDeparture').replace('T',' '),arrival=need('qArrival').replace('T',' ');const names=Object.fromEntries(currentCities().map(c=>[c.id,c.name]));
 const wall=t=>Date.parse(t.replace(' ','T')+'Z');
 if(!(TravelWorld.flightMinutes(names[$('qFrom').value],names[$('qTo').value],wall(departure),wall(arrival))>0))throw Error('到达时间必须晚于起飞时间，请核对两地时区。');item={id,from:$('qFrom').value,to:$('qTo').value,departure,arrival,price,connections:Number($('qConnections').value),number:need('qNumber'),airline:need('qAirline'),provenance};}
 if(type==='hotel'){const checkIn=need('qCheckIn'),checkOut=need('qCheckOut');if(checkOut<=checkIn)throw Error('退房日期必须晚于入住日期');item={id,city:$('qCity').value,hotel:id,name:need('qHotelName'),roomType:$('qRoomType').value.trim()||null,checkIn,checkOut,totalPrice:price,provenance};}
 if(type==='flight')readManualFees(item);
 if(type==='hotel'&&($('qLat').value||$('qLon').value)){
  const lat=$('qLat').valueAsNumber,lon=$('qLon').valueAsNumber;
  if(!(Math.abs(lat)<=90&&Math.abs(lon)<=180))throw Error('请同时填写有效经纬度，或两项都留空。');
  Object.assign(item,{lat,lon});
 }
 const old=snapshot;try{if(!snapshot.manual&&!snapshot.automatic)snapshot={schema:1,mode:'imported',manual:true,source:'用户手动录入（非实时接口）',capturedAt:captured,currency:'CNY',timezone:'Asia/Shanghai',cities:currentCities(),flights:[],hotels:[],hotelStays:[],activities:[]};else{snapshot=structuredClone(snapshot);snapshot.manual=true;}syncManualCities();const key=type==='flight'?'flights':'hotelStays';snapshot[key]??=[];snapshot[key].push(item);snapshot.capturedAt=captured;TravelGA.validate(snapshot);}catch(e){snapshot=old;throw e;}
 homeRegion();rules();invalidate();manualBadge();writeLocal();$('qMessage').className='message';$('qMessage').textContent='已保存。餐饮和市内交通请填入各站的当地花费。';$('qPrice').value='';$('qConfirmed').checked=false;$('qTime').value=qNow();clearManualFees();
 }catch(e){$('qMessage').className='message error';$('qMessage').textContent=e.message;}};
$('qList').onclick=e=>{const b=e.target.closest('[data-delete-quote]');if(!b||busy)return;for(const key of ['flights','hotelStays','activities'])snapshot[key]=(snapshot[key]||[]).filter(x=>x.id!==b.dataset.deleteQuote);invalidate();manualBadge();try{writeLocal();}catch(e){$('qMessage').textContent=e.message;}};
$('qBackup').onclick=()=>{if(!snapshot.manual&&!snapshot.automatic){$('qMessage').textContent='尚未录入实际报价。';return;}download('manual-travel-quotes.json',snapshot);};
$('qRestore').onclick=()=>{try{const raw=localStorage.getItem(restoreKey||quoteStorageKey());if(!raw)throw Error('此浏览器中还没有保存的实际报价');const saved=JSON.parse(raw);TravelGA.validate(saved.snapshot);snapshot=saved.snapshot;$('start').value=saved.start;$('end').value=saved.end;$('budget').value=saved.budget;setup();$('home').value=saved.home;$('homeName').value=snapshot.cities.find(c=>c.id===saved.home).name;stations=saved.stations;homeRegion();rules();invalidate();quoteOptions();manualBadge();$('qMessage').textContent='已恢复本机报价及城市设置。'+(recordList().some(e=>archivedQuote(e.x))?'已停用平台的报价仅供查阅。':'');}catch(e){$('qMessage').textContent=e.message;}};
updateRestoreButtons();$('qType').onchange();quoteOptions();if(stations.length)$('qTo').value=stations[0].id;quoteList();
const baseSetup=setup;setup=function(){
 baseSetup();quoteOptions();quoteList();clearManualFees();$('qConfirmed').checked=false;
 const party=[...(snapshot.flights||[]),...(snapshot.hotelStays||[])].find(row=>!archivedQuote(row)&&row.provenance?.party)?.provenance.party;
 for(const [id,k] of [['qAdults','adults'],['qChildren','children'],['qRooms','rooms']])
  $(id).value=Number.isSafeInteger(party?.[k])?party[k]:$(id).defaultValue;
};
try{if(localStorage.getItem(quoteKey))$('qMessage').textContent='可恢复本机已保存的报价。';}catch{}
quotePanel.addEventListener('focusin',e=>{if(e.target.tagName==='SELECT')quoteOptions();});

for(const id of ['qHotelName','qCity'])$(id).addEventListener('input',()=>{$('qLat').value=$('qLon').value='';});
