// Optional ground services, held in this page only. A timetable alone never covers a fare.
(function(root){
'use strict';
const node=typeof module==='object'&&module.exports;
const world=node?require('./international'):root.TravelWorld;
const modes={highspeed:'高铁',rail:'普通铁路',bus:'长途巴士'};
const fields=['originStation','destinationStation','service','airline','source'];
const durations=['outMinutes','leadMinutes','inMinutes'],amounts=['price','outFare','inFare'];
const validAmount=n=>Number.isFinite(n)&&n>=0&&n<=1e8&&Math.abs(n*100-Math.round(n*100))<1e-6;
const text=v=>typeof v==='string'&&v.trim()&&v.length<=120&&!/[\x00-\x1f]|:\/\/|[?=]/.test(v);
const wall=t=>Date.parse(t.replace(' ','T')+'Z');
const stamp=t=>typeof t==='string'&&/^\d{4}-\d\d-\d\d [0-2]\d:[0-5]\d$/.test(t)&&Number.isFinite(wall(t))&&
 new Date(wall(t)).toISOString().slice(0,16).replace('T',' ')===t;
function elapsed(r,a,b){
 if(!stamp(r.departure)||!stamp(r.arrival))throw Error('请使用当地的完整日期和时刻。');
 const days=(Date.parse(r.arrival.slice(0,10))-Date.parse(r.departure.slice(0,10)))/86400000;
 if(world.city(a)||world.city(b)){
  if(days< -1||days>2)throw Error('请核对跨时区到达日。');
 }else if(days!==0)throw Error('境内行程当前仅支持当天抵达的班次。');
 const minutes=world.flightMinutes(a,b,wall(r.departure),wall(r.arrival));
 if(!(minutes>0))throw Error('抵达须晚于发车，请核对两地时区与夏令时。');
 return minutes;
}
function validate(r,cities){
 const a=cities.find(c=>c.id===r.from),b=cities.find(c=>c.id===r.to);
 if(!a||!b||a===b||!a.name||!b.name||a.name===b.name||r.fromName&&r.fromName!==a.name||r.toName&&r.toName!==b.name)
  throw Error('请核对班次与行程的出发及到达城市。');
 if(typeof r.mode!=='string'||!Object.hasOwn(modes,r.mode)||r.connections!==0||fields.some(k=>!text(r[k])))
  throw Error('请填写直达班次、运营方、车站和票价来源，勿粘贴链接或订单。');
 if(r.currency!=='CNY'||amounts.some(k=>!validAmount(r[k]))||!r.price)throw Error('票价请输入实际人民币总价，两端接驳费无费用请填 0。');
 if(!durations.every(k=>Number.isInteger(r[k])&&r[k]>=0&&r[k]<=1440))throw Error('接驳和提前到站时间请填 0 至 1440 的整数分钟。');
 if(r.provenance?.userConfirmed!==true)throw Error('请先核对票价和接驳条件。');
 elapsed(r,a.name,b.name);
 return true;
}
function checked(input,leg,id,reference){
 const row={id,from:leg.from,to:leg.to,fromName:leg.fromName,toName:leg.toName,mode:input.mode,currency:'CNY',connections:0};
 for(const k of [...fields,...durations,...amounts,'departure','arrival'])row[k]=typeof input[k]==='string'?input[k].trim():input[k];
 if(input.seatClass){
  if(!text(input.seatClass))throw Error('请核对席位等级。');
  row.seatClass=input.seatClass.trim();
 }
 row.number=row.service;
 row.provenance={provider:row.source,party:{adults:1,children:0,rooms:1},seatClass:row.seatClass,currency:'CNY',capturedAt:new Date().toISOString(),basis:'直达 · 1 位成人 · 人民币含税票价，接驳另计',verification:'user_checked_total',userConfirmed:input.confirmed===true,inventoryVerified:false};
 if(reference&&['departure','arrival','originStation','destinationStation','airline','mode','service'].every(k=>reference[k]===row[k]))
  row.provenance.timetable=reference.provider;
 validate(row,[{id:leg.from,name:leg.fromName},{id:leg.to,name:leg.toName}]);
 return row;
}
function matches(task,row){
 return task.type==='flight'&&task.from===row.from&&task.to===row.to&&
  (!task.fromName||task.fromName===row.fromName)&&(!task.toName||task.toName===row.toName)&&
  row.departure.slice(0,10)===task.date&&(!task.arrivalDate||row.arrival.slice(0,10)===task.arrivalDate)&&
  (!task.returnBy||row.arrival.slice(0,10)<=task.returnBy);
}
const swiss={'苏黎世':'Zürich HB','伯尔尼':'Bern','洛桑':'Lausanne','日内瓦':'Genève','巴塞尔':'Basel SBB','卢塞恩':'Luzern','因特拉肯':'Interlaken Ost','卢加诺':'Lugano','温特图尔':'Winterthur','圣加仑':'St. Gallen','蒙特勒':'Montreux','采尔马特':'Zermatt'};
const berlin={'柏林':'900003201','波茨坦':'900230999'};
function network(a,b){
 if(a===b)return '';
 if([a,b].every(n=>Object.hasOwn(swiss,n)&&world.city(n)?.iso==='CH'))return 'CH';
 if([a,b].every(n=>Object.hasOwn(berlin,n)))return 'DE';
 return '';
}
function endpoint(leg,date,clock){
 const {fromName:a,toName:b}=leg,code=network(a,b);
 const t=date+' '+clock;
 if(!code||!stamp(t)||!Number.isFinite(world.instant(a,wall(t))))throw Error('请检查线路、发车日期和时间。');
 const url=new URL(code==='CH'?'https://transport.opendata.ch/v1/connections':'https://v6.bvg.transport.rest/journeys');
 url.search=new URLSearchParams(code==='CH'?{from:swiss[a],to:swiss[b],date,time:clock,limit:6}:
  {from:berlin[a],to:berlin[b],departure:new Date(world.instant(a,wall(t))).toISOString(),results:6,transfers:0,stopovers:false});
 return url;
}
const rawTrips=new WeakMap();
const chSource='opentransportdata.swiss · transport.opendata.ch';
function parse(data,leg,date){
 const {fromName:a,toName:b}=leg,code=network(a,b),ch=code==='CH';
 const result=[];
 if(!code)return result;
 for(const trip of (ch?data.connections:data.journeys)||[]){
  const legs=ch?trip.sections:trip.legs;
  if(!Array.isArray(legs)||legs.length!==1||trip.cancelled||trip.canceled)continue;
  const l=legs[0];
  if(!l||l.cancelled||l.canceled||l.walking||l.walk||l.journey?.cancelled)continue;
  const start=ch?l.departure?.departure:l.plannedDeparture;
  const end=ch?l.arrival?.arrival:l.plannedArrival;
  const origin=ch?l.departure?.station:l.origin,dest=ch?l.arrival?.station:l.destination;
  if(!origin||!dest||!Number.isFinite(Date.parse(start))||!Number.isFinite(Date.parse(end)))continue;
  if(ch?(origin.name!==swiss[a]||dest.name!==swiss[b]):(origin.id!==berlin[a]||dest.id!==berlin[b]))continue;
  const line=ch?l.journey:l.line;
  if(!line)continue;
  const cat=ch?line.category:line.product;
  if(ch?!/^(IC|ICE|EC|IR|RE|R|S|TGV|RJX?|PE|BUS|B)$/i.test(cat):!['express','regional','suburban','bus'].includes(cat))continue;
  const service=ch?[line.category+String(line.number||''),String(line.name||'').replace(/^0+(?=\d)/,'')].filter(Boolean).join(' · '):line.name;
  if(!text(service)||!text(origin.name)||!text(dest.name))continue;
  const local=(city,x)=>world.localStamp(city,Date.parse(x)).toISOString().slice(0,16).replace('T',' ');
  const r={originStation:origin.name,destinationStation:dest.name,departure:local(a,start),arrival:local(b,end),
   mode:/^ICE|^TGV/i.test(service)?'highspeed':/^(B|bus)$/i.test(cat)?'bus':'rail',
   airline:ch?line.operator:line.operator?.name,service,provider:ch?chSource:'BVG · v6.bvg.transport.rest'};
  if(r.departure.slice(0,10)!==date)continue;
  try{elapsed(r,a,b)}catch{continue}
  if(ch)rawTrips.set(r,trip);
  result.push(r);
 }
 return result;
}
async function request(url,options={}){
 const res=await fetch(url,{...options,credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(15000)});
 if(!res.ok)throw Error('交通服务暂时不可用，请重试或手填。');
 return res.json();
}
async function search(leg,date,clock){
 const url=endpoint(leg,date,clock);
 return parse(await request(url),leg,date);
}
// NOVA expects the original public connection, with no user-entered data or credentials.
async function swissFare(r){
 if(!rawTrips.has(r))return null;
 const data=await request('https://transport.opendata.ch/v1/fare',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(rawTrips.get(r))});
 const amount=data?.fares?.['2nd']?.full;
 return data?.currency==='CHF'&&data.product==='Streckenbillett'&&validAmount(amount)&&amount>0?amount:null;
}
function convertedFare(chf,rate,source,date){
 if(!validAmount(chf)||!chf||!Number.isFinite(rate)||rate<=0||rate>10000)
  throw Error('请填写 1 瑞士法郎对应的人民币金额。');
 if(!text(source)||!stamp(date+' 00:00')||date>world.localStamp('北京').toISOString().slice(0,10))
  throw Error('请核对汇率发布机构和日期，不能使用未来日期。');
 const price=Math.round((chf*rate+Number.EPSILON)*100)/100;
 if(!price||!validAmount(price))throw Error('请核对汇率与折算票价。');
 return {price,originalCurrency:'CHF',originalAmount:chf,rate,rateSource:source.trim(),rateDate:date,
  fareSource:'NOVA · opentransportdata.swiss',fareClass:'二等座成人全价'};
}
const records=[];
let current=()=>[];
function active(){return current()}
function covers(task){return active().some(r=>matches(task,r))}
function merge(s,rows=active()){
 if(s.mode==='demo'||!rows.length)return s;
 const seen=new Set(s.flights.map(r=>r.id));
 const extra=[];
 for(const r of rows){
  if(seen.has(r.id)||!s.cities.some(c=>c.id===r.from&&c.name===r.fromName)||
      !s.cities.some(c=>c.id===r.to&&c.name===r.toName))continue;
  validate(r,s.cities);seen.add(r.id);extra.push(r);
 }
 if(!extra.length)return s;
 return {...s,flights:s.flights.concat(extra),source:s.source+' · 已核对城际车票'};
}
const api={active,covers,merge,validate,checked,matches,network,endpoint,parse,search,swissFare,convertedFare};
if(node){module.exports=api;return}
root.TravelIntermodal=api;
const panel=document.getElementById('intermodal');
if(!panel)return;
const labels={seatClass:'座席（可选）',originStation:'出发站',destinationStation:'到达站',service:'车次或班次',airline:'运营方',source:'票价来源（平台名称）',outMinutes:'去车站（分钟）',inMinutes:'离开车站（分钟）',leadMinutes:'提前到站（分钟）',price:'含税票价（元）',outFare:'去车站（元）',inFare:'离开车站（元）'};
const inputs=keys=>keys.map(k=>'<label>'+labels[k]+'<input id="im-'+k+'" '+(k==='seatClass'?'':'required ')+(amounts.includes(k)?'type="number" step="0.01" min="'+(k==='price'?0.01:0)+'"':durations.includes(k)?'type="number" min="0" max="1440"':'maxlength="120"')+'></label>').join('');
panel.innerHTML=`<details id="imPanel"><summary><svg class="ico" aria-hidden="true"><use href="#ico-rail"/></svg>高铁、普通铁路与长途巴士 <span id="imCount"></span></summary>
 <p>添加直达班次，与同日航班一起比较。只在当前页面保留，刷新后需重填。请另外提供实际住宿报价。</p>
 <div id="imList"></div>
 <form id="imForm" autocomplete="off">
 <div class="im-grid"><label>城际路段<select id="imLeg" required></select></label>
 <label>交通方式<select id="im-mode"><option value="highspeed">高铁</option><option value="rail">普通铁路</option><option value="bus">长途巴士</option></select></label>
 <label>发车（当地时间）<input id="im-departure" type="datetime-local" required></label>
 <label>抵达（当地时间）<input id="im-arrival" type="datetime-local" required></label></div>
 <div id="imOnline" hidden>
  <button id="imSearch" type="button">查询直达班次</button><p id="imPrivacy"></p>
  <div id="imResults"></div><p id="imFare" role="status"></p>
  <div id="imFx" hidden>
   <div class="im-grid">
    <label>1 瑞士法郎折合人民币（元）<input id="imRate" type="number" step="any" inputmode="decimal"></label>
    <label>汇率日期<input type="date" id="imRateDate"></label>
    <label>汇率发布机构<input id="imRateSource" maxlength="120"></label>
   </div>
   <div class="actions">
    <button type="button" id="imConvert">按汇率换算票价</button>
    <button type="button" id="imOwnFare" hidden>改用手填票价</button>
   </div>
   <p id="imFxNote" role="status"></p>
  </div>
 </div>
 <div class="im-grid">${inputs(fields.slice(0,4).concat('seatClass','price','source'))}</div>
 <h3>车站接驳</h3>
 <p>接驳时间和费用按该班次固定，适用于所有候选住宿。步行或已含费用请填 0 元，勿在当地花费中重复计入。</p>
 <div class="im-grid">${inputs(['outMinutes','outFare','inMinutes','inFare','leadMinutes'])}</div>
 <details id="imImport"><summary>批量导入已核价的班次</summary>
 <p>粘贴 JSON 数组，每条需填写以下字段。出发、到达城市必须与上方路段一致，时间用当地日期及 24 小时时刻，金额以人民币元计。不要粘贴订单、凭证或链接。</p>
 <p>fromName、toName、mode（highspeed、rail 或 bus）、service、airline、originStation、destinationStation、departure、arrival、price、source、currency（CNY）、outMinutes、outFare、inMinutes、inFare、leadMinutes。可选 seatClass 表示座席。</p>
 <label>班次数据<textarea id="imJson" rows="3" placeholder="日期格式 YYYY-MM-DD HH:mm，金额和分钟用数字" maxlength="100000" spellcheck="false"></textarea></label>
 </details>
 <label class="check"><input type="checkbox" id="imConfirm" required>已核对直达车次、单人含税总价、两端接驳与提前到站时间。</label>
 <div class="actions"><button type="submit" class="primary" id="imSave">加入比较</button><button type="button" id="imBatch">导入班次</button></div>
 </form>
 <p class="message" id="imStatus" role="status" aria-live="polite"></p>
</details>`;
const el=k=>document.getElementById('im-'+k),select=$('imLeg'),form=$('imForm'),list=$('imList');
let legs=[],signature='',generation=0,selected=null,chf=null,conversion=null;
const leg=()=>legs[select.selectedIndex];
function notice(message,error=false){
 $('imStatus').textContent=message;$('imStatus').className=error?'message error':'message';
}
function action(title,handler){
 const b=document.createElement('button');
 b.type='button';b.textContent=title;b.onclick=handler;return b;
}
function route(){
 const cities=currentCities(),free=$('routeMode').value==='free';
 if(cities.some(c=>!c.name)||new Set(cities.map(c=>c.name)).size!==cities.length)return [];
 const stops=[null,...stations];
 const result=[];
 for(const [i,a] of cities.entries())for(const [j,b] of cities.entries()){
  if(i===j||!free&&j!==(i+1)%cities.length)continue;
  const from=stops[i],to=stops[j],abroad=world.city(a.name)||world.city(b.name);
  const date=from?from.departureDate:abroad?$('start').value:to.arrivalDate;
  const day=to?to.arrivalDate:date;
  result.push({from:a.id,to:b.id,fromName:a.name,toName:b.name,date,day,free,
   outFlex:from?.flex??to?.flex??0,inFlex:to?.flex??0,returnHome:j===0});
 }
 return result;
}
function fits(r,l){
 if(!l||l.from!==r.from||l.to!==r.to||l.fromName!==r.fromName||l.toName!==r.toName)return false;
 const dep=r.departure.slice(0,10),arr=r.arrival.slice(0,10);
 if(!l.date||!l.day||!$('start').value||!$('end').value)return false;
 if(!Number.isInteger(l.outFlex)||l.outFlex<0||l.outFlex>7||!Number.isInteger(l.inFlex)||l.inFlex<0||l.inFlex>7)return false;
 if(l.free)return dep>=$('start').value&&dep<=$('end').value&&arr<=$('end').value;
 if($('includeFlex')?.checked&&$('flexNights')?.checked){
  let plan;
  try{plan=extPlan()}catch{} // Manual-only cities have no extension search.
  if(plan?.dateOptions)return plan.tasks.some(task=>matches(task,r));
 }
 const within=(d,base,n)=>d>=base&&d<=addDays(base,n);
 return within(dep,l.date,l.outFlex)&&(l.returnHome?arr<=$('end').value:within(arr,l.day,l.inFlex));
}
function applicable(item,routeLegs){
 const captured=Date.parse(item.row.provenance.capturedAt);
 return captured>=(snapshot.freshSearchSince||0)&&Date.now()-captured<86400000&&routeLegs.some(l=>fits(item.row,l));
}
current=()=>{
 if(!records.length)return [];
 const routeLegs=route();
 return records.filter(item=>item.enabled&&applicable(item,routeLegs)).map(item=>item.row);
};
function render(){
 const routeLegs=route();
 list.replaceChildren();
 let count=0;
 for(const item of records){
  const r=item.row,valid=applicable(item,routeLegs);
  if(item.enabled&&valid)count++;
  const entry=document.createElement('div'),description=document.createElement('div');
  entry.className='im-entry';
  const title=document.createElement('strong'),body=document.createElement('p');
  title.textContent=[r.fromName+' → '+r.toName,modes[r.mode],r.service,r.seatClass,'¥'+r.price].filter(Boolean).join(' · ');
  body.textContent=r.originStation+' '+r.departure+' → '+r.destinationStation+' '+r.arrival+' · '+r.airline+' · '+r.source+
   ' · 接驳 '+r.outMinutes+' + '+r.inMinutes+' 分钟，¥'+((r.outFare+r.inFare).toFixed(2))+' · 提前 '+r.leadMinutes+' 分钟'+
   (r.provenance.timetable?' · '+r.provenance.timetable:'')+(valid?'':' · 日期或线路已变更，或报价已失效');
  const fx=r.provenance.conversion;
  if(fx)body.textContent+=' · '+fx.originalAmount+' CHF × '+fx.rate+'（'+fx.rateSource+'，'+fx.rateDate+'）';
  description.append(title,body);entry.append(description);
  if(valid)entry.append(action(item.enabled?'停用':'启用',()=>{if(!busy){item.enabled=!item.enabled;changed()}}));
  entry.append(action('移除',()=>{if(!busy){records.splice(records.indexOf(item),1);changed()}}));
  list.append(entry);
 }
 $('imCount').textContent=count?'已选 '+count+' 班':'';
}
function changed(){
 if(typeof quoteRevision==='number')quoteRevision++;
 invalidate();render();window.dispatchEvent(new Event('travel-intermodal-change'));
}
function clearConversion(){
 if(conversion)for(const k of ['price','source','seatClass']){el(k).value='';el(k).readOnly=false}
 conversion=null;$('imOwnFare').hidden=true;$('imFxNote').textContent='';$('imConfirm').checked=false;
}
function resetFare(){
 clearConversion();chf=null;$('imFx').hidden=true;
 for(const id of ['imRate','imRateDate','imRateSource'])$(id).value='';
}
for(const id of ['imRate','imRateDate','imRateSource'])$(id).oninput=clearConversion;
$('imOwnFare').onclick=clearConversion;
$('imConvert').onclick=()=>{
 try{
  if(!selected||!chf||busy)return;
  const fx=convertedFare(chf,$('imRate').valueAsNumber,$('imRateSource').value,$('imRateDate').value);
  conversion=fx;$('imConfirm').checked=false;$('imOwnFare').hidden=false;
  el('price').value=fx.price.toFixed(2);el('source').value='NOVA 二等座全价（汇率换算）';el('seatClass').value=fx.fareClass;
  for(const k of ['price','source','seatClass'])el(k).readOnly=true;
  $('imFxNote').textContent=chf+' CHF × '+fx.rate+' = ¥'+fx.price.toFixed(2)+'。这是换算价，实际支付金额可能不同。请核对后加入比较。';
 }catch(e){clearConversion();$('imFxNote').textContent=e.message}
};
function deselect(){
 resetFare();
 generation++;selected=null;$('imFare').textContent='';$('imResults').replaceChildren();
}
function updateLeg(){
 const l=leg();
 deselect();notice('');form.reset();select.selectedIndex=legs.indexOf(l);
 if(!l){notice('请先选好出发城市和目的地。');$('imOnline').hidden=true;return}
 el('departure').value=l.date?l.date+'T09:00':'';
 const code=network(l.fromName,l.toName);
 $('imOnline').hidden=!code;
 $('imPrivacy').textContent=code==='CH'?'向 transport.opendata.ch 发送车站和发车时刻。选中班次后仅提交该公开班次查询二等座全价。数据来自 opentransportdata.swiss。':'向 v6.bvg.transport.rest 发送车站与发车时刻。请另查车票价格。';
}
function refresh(){
 const next=route(),s=JSON.stringify([next,$('start').value,$('end').value,snapshot.freshSearchSince]);
 if(signature!==s){
  signature=s;legs=next;
  select.replaceChildren(...legs.map((l,i)=>new Option(l.fromName+' → '+l.toName,String(i))));
  updateLeg();
 }
 render();
}
function localValue(k){return el(k).value.replace('T',' ')}
function add(entries){
 if(busy||!leg())throw Error('请在选择城市、完成当前计算后添加班次。');
 if(!$('imConfirm').checked)throw Error('请先确认班次与金额。');
 if(!Array.isArray(entries)||!entries.length||entries.length>100||records.length+entries.length>300)throw Error('每批可导入 1 到 100 条班次，当前页最多 300 条。');
 const prepared=entries.map(({data,ref})=>{
  const r=checked({...data,confirmed:true},leg(),'ground-'+crypto.randomUUID(),ref);
  if(ref&&conversion){
   if(!r.provenance.timetable||r.price!==conversion.price||r.seatClass!==conversion.fareClass)throw Error('班次或票价已变更，请重新查询。');
   r.provenance.conversion={...conversion};
  }
  if(!fits(r,leg()))throw Error('班次日期与出发、到达或允许推迟的日期不符。');
  return r;
 });
 for(const row of prepared){
  const same=records.findIndex(item=>['fromName','toName','departure','arrival','mode','service','seatClass','source','originStation','destinationStation'].every(k=>item.row[k]===row[k]));
  if(same>=0)records.splice(same,1);
  records.push({row,enabled:true});
 }
 changed();$('imConfirm').checked=false;
 notice('已核对 '+prepared.length+' 条记录。同一来源的重复班次只保留最新报价。可与其他路段和住宿报价一起生成方案。');
}
form.onsubmit=e=>{
 e.preventDefault();
 try{
  const data={mode:el('mode').value,departure:localValue('departure'),arrival:localValue('arrival')};
  for(const k of [...fields,'seatClass'])data[k]=el(k).value.trim();
  for(const k of [...durations,...amounts])data[k]=el(k).valueAsNumber;
  add([{data,ref:selected}]);
 }catch(e){notice(e.message,true)}
};
$('imBatch').onclick=()=>{
 try{
  $('imImport').open=true;
  const imported=JSON.parse($('imJson').value);
  if(!Array.isArray(imported)||!leg()||imported.some(d=>!d||d.fromName!==leg().fromName||d.toName!==leg().toName||
    d.currency!=='CNY'||(d.connections!=null&&d.connections!==0)))throw Error('请导入所选路段的人民币直达报价数组。');
  add(imported.map(data=>({data})));$('imJson').value='';
 }catch(e){notice(e instanceof SyntaxError?'请在批量导入中填写有效的 JSON 数组。':e.message,true)}
};
async function choose(r){
 resetFare();
 const id=++generation;selected=r;$('imConfirm').checked=false;
 for(const k of ['originStation','destinationStation','service','airline','mode','departure','arrival'])
  el(k).value=['departure','arrival'].includes(k)?r[k].replace(' ','T'):r[k]||'';
 for(const k of ['source','seatClass',...amounts,...durations])el(k).value='';
 $('imFare').textContent='已填入公开班次，需核对票价和接驳。';
 if(!rawTrips.has(r))return;
 const amount=await swissFare(r).catch(()=>null);
 if(id!==generation)return;
 chf=amount;$('imFx').hidden=!amount;
 $('imFare').textContent=amount?'NOVA 二等座成人全价 '+amount+' CHF。可按下方汇率换算，或直接填写已核对的人民币票价。':'没有查到该班次的公开票价，请自行核对人民币总价。';
}
$('imSearch').onclick=async()=>{
 const l=leg();
 if(!l||busy)return;
 deselect();
 const id=generation,button=$('imSearch');
 button.disabled=true;$('imFare').textContent='正在查询直达班次…';
 try{
  const [date,clock]=localValue('departure').split(' ');
  const options=await search(l,date,clock);
  if(id!==generation)return;
  const label=options.length?'选择班次可填入站名和当地时间。':'未找到当日直达班次，可改时间或手填。';
  $('imFare').textContent=label;
  for(const r of options)$('imResults').append(action(r.service+' · '+r.originStation+' '+r.departure.slice(-5)+' → '+r.destinationStation+' '+r.arrival.slice(-5),()=>choose(r)));
 }catch(e){if(id===generation)$('imFare').textContent='班次查询失败，请检查日期或手填。'}
 finally{button.disabled=false}
};
form.addEventListener('input',e=>{
 if(e.target!==$('imConfirm'))$('imConfirm').checked=false;
 if(['im-mode','im-departure','im-arrival','im-originStation','im-destinationStation','im-service','im-airline'].includes(e.target.id))deselect();
});
select.onchange=updateLeg;
for(const name of ['travel-config-change','travel-quote-updated'])window.addEventListener(name,refresh);
for(const k of ['routeMode','start','end','includeFlex','flexNights'])$(k)?.addEventListener('change',refresh);
$('cityRules').addEventListener('change',refresh);
$('imPanel').addEventListener('toggle',()=>{if($('imPanel').open)refresh()});
refresh();
})(globalThis);
