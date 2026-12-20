'use strict';
const $=id=>document.getElementById(id),esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let snapshot=TravelGA.demo(),result=null,selected=0,frame=0,animation=0,busy=false;
let stations=[],nextCity=1;
function download(name,data){const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
const addDays=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
function freshDemo(){const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()),get=t=>parts.find(p=>p.type===t).value;const today=`${get('year')}-${get('month')}-${get('day')}`;$('start').value=today;$('end').value=addDays(today,7);const data=TravelGA.demo([{id:'HOME',name:'北京',x:12,y:60},{id:'A',name:'杭州',x:40,y:20},{id:'B',name:'成都',x:80,y:40}],today);data.defaultTrip=true;return data;}
snapshot=freshDemo();
function collect(){for(const input of document.querySelectorAll('[data-city]')){const st=stations.find(x=>x.id===input.dataset.city);if(st)st[input.dataset.field]=['name','arrivalDate','departureDate'].includes(input.dataset.field)?input.value:input.value===''?NaN:Number(input.value);}}
function cityLocked(id){if(snapshot.automatic)return false;return snapshot.mode==='imported'&&(!snapshot.manual||snapshot.flights.some(f=>f.from===id||f.to===id)||(snapshot.hotelStays||[]).some(h=>h.city===id)||(snapshot.activities||[]).some(a=>a.city===id));}
const worldCount=Object.values(TravelWorld.cities);
$('worldCount').textContent=`境外可选 ${Object.keys(TravelRegions.overseas).length} 个国家和地区、${worldCount.length.toLocaleString('zh-CN')} 座城市，其中 ${worldCount.filter(c=>!c.manualOnly).length.toLocaleString('zh-CN')} 座已接入携程查询。`;
const countryNames=Object.keys(TravelRegions.overseas).sort(new Intl.Collator('zh-CN').compare);
function regionFields(c,home=false){
 const found=TravelRegions.find(c.name),province=found?.province||c.province||'',name=found?.city||c.name||'',locked=cityLocked(c.id);
 const optionsFor=list=>list.map(p=>`<option value="${esc(p)}" ${p===province?'selected':''}>${esc(p)}</option>`).join('');
 const provinces='<optgroup label="境外国家 / 地区">'+optionsFor(countryNames)+'</optgroup><optgroup label="中国大陆">'+optionsFor(Object.keys(TravelRegions.data))+'</optgroup>';
 const names=TravelRegions.cities(province);let cities=names.map(n=>`<option value="${esc(locked&&n===name?c.name:n)}" ${n===name?'selected':''}>${esc(n)}${TravelWorld.city(n)?.manualOnly?' · 手动报价':''}</option>`).join('');
 if(name&&!names.includes(name))cities+=`<option value="${esc(name)}" selected>${esc(name)}（快照城市）</option>`;
 const searchId=home?'home-search':'city-search-'+esc(c.id);
 const subject=home?'出发地':esc(c.name||'目的地');
 const locationMenu=`<select ${home?'id="homeProvince"':`data-region="${esc(c.id)}"`} aria-label="${subject}省份或国家列表" ${locked?'disabled data-locked="true"':''}><option value="">请选择省份或国家</option>${provinces}</select>`;
 const region=locked?`<label>省份 / 国家或地区${locationMenu}</label>`:
  `<div class="city-finder">
    <label for="${searchId}">搜索省份、国家或城市</label>
    <div class="region-control">
     <input id="${searchId}" type="search" value="${esc(province)}" autocomplete="off" spellcheck="false" maxlength="100"
      role="combobox" aria-label="${subject}省份、国家或城市搜索" aria-autocomplete="list" aria-expanded="false"
      aria-controls="${searchId}-options" placeholder="地名、拼音或三字码" data-find-city>
     ${locationMenu}
    </div>
    <div id="${searchId}-options" class="city-matches" role="listbox" aria-label="匹配的地区与城市" hidden></div>
   </div>`;
 return `${region}<label>${home?'出发城市':'目的城市'}<select ${home?'id="homeCity"':`data-city="${esc(c.id)}" data-field="name"`} ${locked?'disabled data-locked="true"':''}><option value="" ${!name?'selected':''}>请选择城市</option>${cities}</select></label>`;
}
// The two native selects hold the committed route. Typing only changes the temporary suggestions.
const regionRoot=$('setup');
function closeFinder(field){
 const parent=field.closest('.city-finder'),box=parent.querySelector('.city-matches');
 field.value=parent.querySelector('select').value;
 field.setAttribute('aria-expanded','false');
 field.removeAttribute('aria-activedescendant');
 box.hidden=true;box.replaceChildren();
}
function showMatches(field){
 const parent=field.closest('.city-finder'),box=parent.querySelector('.city-matches');
 const term=field.value.trim(),current=parent.querySelector('select').value;
 const {cities,regions,cityFirst}=TravelRegions.suggest(term||current);
 const options=[];
 function option(kind,value,detail){
  options.push(`<button type="button" role="option" id="${esc(box.id)}-${options.length}" tabindex="-1" aria-selected="false" data-found-${kind}="${esc(value)}"><span>${esc(value)}</span><span>${esc(detail)}</span></button>`);
 }
 function regionOptions(){
  for(const area of regions){
   const names=TravelRegions.cities(area);
   if(names.length===1&&cities.some(x=>x.province===area))continue;
   option('region',area,names.length+' 座城市');
  }
 }
 if(term&&!cityFirst)regionOptions();
 for(const {city,province} of cities){
  const code=TravelQuery.city(city)?.code?.toUpperCase();
  const extra=TravelWorld.city(city)?.manualOnly?'手动报价':code;
  option('city',city,province+(extra?' · '+extra:''));
 }
 if(term&&cityFirst)regionOptions();
 if(!term&&!current){
  for(const area of [...Object.keys(TravelRegions.data),...countryNames])option('region',area,TravelRegions.cities(area).length+' 座城市');
 }
 box.innerHTML=options.join('')||'<p role="status">没有匹配的城市或地区</p>';
 const rect=field.getBoundingClientRect();
 box.classList.toggle('above',rect.bottom+210>innerHeight&&rect.top>360);
 box.hidden=false;box.scrollTop=0;
 field.setAttribute('aria-expanded','true');
 field.removeAttribute('aria-activedescendant');
}
function startFinder(field){
 field.value='';
 showMatches(field);
}
regionRoot.addEventListener('focusin',e=>{
 if(e.target.matches('[data-find-city]'))startFinder(e.target);
});
regionRoot.addEventListener('focusout',e=>{
 if(e.target.matches('[data-find-city]'))closeFinder(e.target);
});
// Do not let a draft search trigger quote refreshes or invalidate a generated plan.
regionRoot.addEventListener('change',e=>{
 if(e.target.matches('[data-find-city]'))e.stopPropagation();
},true);
regionRoot.addEventListener('input',e=>{
 if(e.target.matches('[data-find-city]')&&!e.isComposing)showMatches(e.target);
});
regionRoot.addEventListener('compositionend',e=>{
 if(e.target.matches('[data-find-city]')&&e.target===document.activeElement)showMatches(e.target);
});
regionRoot.addEventListener('keydown',e=>{
 const field=e.target;
 if(!field.matches('[data-find-city]')||e.isComposing||e.keyCode===229)return;
 const box=field.closest('.city-finder').querySelector('.city-matches');
 if(e.key==='Escape'){
  e.preventDefault();closeFinder(field);field.select();return;
 }
 if(e.key==='Enter'&&!box.hidden){
  e.preventDefault();(box.querySelector('[aria-selected=true]')||box.querySelector('button'))?.click();return;
 }
 if(!['ArrowDown','ArrowUp'].includes(e.key))return;
 e.preventDefault();
 if(box.hidden)startFinder(field);
 const options=box.querySelectorAll('button');
 if(!options.length)return;
 const selected=box.querySelector('[aria-selected=true]');
 const i=selected?Array.prototype.indexOf.call(options,selected):e.key==='ArrowDown'?-1:0;
 const option=options[(i+(e.key==='ArrowDown'?1:-1)+options.length)%options.length];
 selected?.setAttribute('aria-selected','false');
 option.setAttribute('aria-selected','true');
 field.setAttribute('aria-activedescendant',option.id);
 option.scrollIntoView({block:'nearest',behavior:'instant'});
});
// Keep focus on the combobox until the option click, including taps on mobile.
regionRoot.addEventListener('mousedown',e=>{
 if(e.target.closest('.city-matches'))e.preventDefault();
});
regionRoot.addEventListener('click',e=>{
 if(e.target.matches('[data-find-city]')&&e.target.getAttribute('aria-expanded')==='false')startFinder(e.target);
 const match=e.target.closest('[data-found-city],[data-found-region]');
 if(!match||busy||extBusy)return;
 const holder=match.closest('.two'),menu=holder.querySelector('.region-control select');
 const home=menu.id==='homeProvince',index=stations.findIndex(s=>s.id===menu.dataset.region);
 if(menu.disabled||(!home&&index<0))return;
 const getSelect=()=>home?$('homeCity'):document.querySelectorAll('[data-field="name"]')[index];
 closeFinder(holder.querySelector('[data-find-city]'));
 if(match.dataset.foundRegion){
  if(menu.value!==match.dataset.foundRegion){
   menu.value=match.dataset.foundRegion;
   menu.dispatchEvent(new Event('change',{bubbles:true}));
  }
 }else{
  const {city,province}=TravelRegions.find(match.dataset.foundCity);
  if(getSelect().value!==city){
   collect();
   if(home){$('homeName').value=city;homeRegion(province);}
   else{Object.assign(stations[index],{name:city,province});rules();}
   getSelect().dispatchEvent(new Event('change',{bubbles:true}));
  }
 }
 getSelect()?.focus({preventScroll:true});
});
function homeRegion(province=''){$('homeRegion').innerHTML=regionFields({id:$('home').value,name:$('homeName').value,province},true);}
function isInternational(){
 return !!TravelWorld.city($('homeName').value)||TravelWorld.international(stations);
}
function worldHint(){
 const abroad=isInternational(),hint=$('worldHint');
 hint.hidden=!abroad;
 if(abroad){
  const itinerary=[{name:$('homeName').value,arrivalDate:$('start').value},...stations].filter(s=>s.name);
  const manual=itinerary.filter(s=>TravelWorld.city(s.name)?.manualOnly);
  const times=itinerary.map(s=>{
   const ms=Date.parse(s.arrivalDate+'T12:00:00Z');
   const offset=TravelWorld.offset(s.name,Number.isFinite(ms)?ms:Date.now());
   const m=Math.abs(offset);
   return `${s.name} UTC${offset<0?'−':'+'}${Math.floor(m/60)}${m%60?':'+String(m%60).padStart(2,'0'):''}`;
  });
  hint.textContent=times.join(' → ')+'。按当地日期填写，费用用人民币。'+
   (manual.length?manual.map(s=>s.name).join('、')+' 需要手动录入实际机票和酒店报价。':'');
 }
 if(snapshot.mode==='demo'){
  $('modeBadge').textContent=abroad?'境外行程 · 等待实际报价':'合成数据演示';
  $('source').textContent=abroad?'未使用示例价格。请在第 3 步查询机酒或录入实际报价。':'来源：'+snapshot.source+' ｜采集时间：'+snapshot.capturedAt+' ｜币种：'+snapshot.currency;
 }
 if(abroad&&snapshot.mode==='demo'&&window.showSourceTab&&$('pane-demo')?.hidden===false)window.showSourceTab('ext');
}
function startJapan(){startPreset('北京','东京','大阪','日本双城')}
function startWorld(){startPreset('上海','首尔','东京','跨国行程')}
function startPreset(home,first,second,title){
 if(busy||extBusy||autoQuoteGate?.state==='paused')return;
 if((snapshot.mode!=='demo'||$('visitRows').children.length)&&
    !confirm(`将填入 ${home} → ${first} → ${second} → ${home}，并清空当前选点。已保存的报价仍可恢复。继续吗？`))return;
 const today=TravelWorld.localStamp(home).toISOString().slice(0,10);
 window.TripKeep?.clear();
 const start=$('start').value>today?$('start').value:addDays(today,30);
 const cities=TravelWorld.markCities([{id:'HOME',name:home,x:12,y:16},{id:'A',name:first,x:58,y:33},{id:'B',name:second,x:83,y:20}]);
 $('start').value=start;$('end').value=addDays(start,6);
 $('includeFlex').checked=false;$('priceSource').value='auto';
 Picker.reset();if(first==='东京'&&second==='大阪')$('routingMode').value='transit';savedAutomaticPricing=null;
 snapshot={schema:1,mode:'imported',manual:true,source:title+' · 等待实际报价',currency:'CNY',timezone:'city-local',capturedAt:new Date().toISOString(),cities,flights:[],hotels:[],hotelStays:[],activities:[]};
 setup();
 stations.forEach((t,i)=>{t.arrivalDate=addDays(start,i*3);t.departureDate=addDays(start,(i+1)*3);t.flex=0});
 rules();invalidate();quoteOptions();$('qTo').value='A';$('modeBadge').textContent=title+' · 等待实际报价';
 $('extStatus').textContent='已列出三段机票和两站住宿，确认日期后点击查询。';
 $('status').textContent=title+'路线已填入。请先选景点，再查询机票和酒店。';
 $('qMessage').textContent='使用人民币含税总额，起飞与到达时刻分别按两地当地时间填写。';
 window.showSourceTab('ext');
}
$('japanRoute').onclick=startJapan;
$('worldRoute').onclick=startWorld;
$('start').addEventListener('change',worldHint);
function quoteTime(p){
 const t=Date.parse(p?.capturedAt);
 if(!Number.isFinite(t))return '';
 const label=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}).format(t);
 return '报价记录 '+esc(label)+'（北京时间） · ';
}
function fareProof(leg,pricing){
 if(pricing.mode==='demo')return '';
 const p=leg.provenance,f=p?.evidence?.fees;
 const services=Array.isArray(f?.services)?f.services:[];
 const fees=[f?.adult,f?.airport,f?.fuel,...services.map(x=>x?.price)];
 const agrees=fees.every(x=>Number.isFinite(x)&&x>=0)&&fees.reduce((n,x)=>n+Math.round(x*100),0)===Math.round(leg.price*100);
 const bill=agrees?'票价已含 '+['成人票 ¥'+f.adult,...services.map(x=>esc(x.name||'服务')+' ¥'+x.price),
  '机建 ¥'+f.airport,'燃油费 ¥'+f.fuel].join('、')+'。<br>':'';
 return '<div class="fare-proof">'+bill+quoteTime(p)+(p?.userConfirmed?'请按所录条件复核退改规则':'退改规则待核对')+'。</div>';
}
// Display the supplier's local times verbatim, including a different arrival day.
function legCard(leg,names,pricing,missing,index){
 const ground=TravelJourney.ground(leg),mode=ground?TravelJourney.names[leg.mode]:'航班';
 const info=leg.provenance?.evidence;
 const zone=z=>z==='Asia/Tokyo'?'日本时间':z==='Asia/Shanghai'?'北京时间':z?z+' 当地时间':'当地时间';
 const connection=leg.connections?leg.connections+' 次中转':ground?'直达':'直飞';
 const duration=Number.isFinite(leg.flightMinutes)?leg.flightMinutes:
  !leg.departureZone&&Number.isFinite(leg.arr-leg.dep)?(leg.arr-leg.dep)/60000:0;
 const fare=ground?leg.source||'手填车票':info?.internationalFare?
  (TravelQuoteIngest.verifiedFare(leg)?'直飞含税套餐，行李另核':'含税套餐参考价，行李另核'):
  leg.provenance?.estimated?'估算':pricing.automatic?'含税总价':'';
 function endpoint(stamp,city,station,timeZone){
  const [day,time]=stamp.split(/[T ]/);
  return `<div class="leg-end">
   <span>${esc(city)}</span><strong>${esc(time||stamp)}</strong>
   ${time?'<span>'+esc(day)+'</span>':''}<span>${esc(zone(timeZone))}</span>
   ${station?'<span class="station-name">'+esc(station)+'</span>':''}
  </div>`;
 }
 return `<article class="leg" id="leg-${index+1}" tabindex="-1" data-vehicle="${ground?esc(leg.mode):'flight'}">
  <header class="travel-head">
   <h4><svg class="ico" aria-hidden="true"><use href="#ico-${ground?'rail':'flight'}"/></svg>${esc(names[leg.from])} → ${esc(names[leg.to])}</h4>
   <div><strong>¥${esc(leg.price)}</strong>${fare?'<span>'+esc(fare)+'</span>':''}</div>
  </header>
  <div class="leg-times">
   ${endpoint(leg.departure,names[leg.from],ground?leg.originStation:info?.originAirport,leg.departureZone)}
   <div class="leg-track"><span>${esc(connection)}</span><i aria-hidden="true"></i>${duration>0?'<span>'+spanText(duration)+'</span>':''}</div>
   ${endpoint(leg.arrival,names[leg.to],ground?leg.destinationStation:info?.destinationAirport,leg.arrivalZone)}
  </div>
  <div class="itinerary-detail flight-identity">${esc(mode)}${ground?'班次':'号'}：${esc(leg.number?.trim()||leg.service||missing)}<br>${ground?'运营方':'航空公司'}：${esc(leg.airline?.trim()||missing)}</div>
  ${fareProof(leg,pricing)}
  <details class="transfer-details"><summary>门到门 ${spanText(leg.doorHours*60)} · 接驳明细</summary>
   <div>离店/出门 ${esc(leg.leave)} → 到店/到家 ${esc(leg.reach)}${transferText(leg)}</div>
  </details>
 </article>`;
}
function stayCard(s,leg,pricing,estimate,missing,index){
 const p=s.hotelProvenance;
 const rate=p?.estimated&&pricing.comparison?'参考价，税费和优惠待核对':
  estimate&&p?.unitPrice!=null&&p.priceUnit!=='stay_total'?'每晚 ¥'+p.unitPrice+' × '+s.nights+' 晚':
  pricing.automatic?'含税总价':'';
 const bill=hotelPaymentText(s)||'整段住宿'+(p?.estimated?estimate:'')+' ¥'+esc(s.hotelPrice)+(rate?'（'+esc(rate)+'）':'');
 const link=pricing.mode!=='demo'&&window.DecisionMemory?.hotelLink(s);
 const city=s.cityFares;
 const fares=city?' · 市内交通'+(city.paid||!city.unknown?' 已计 ¥'+city.paid:'')+
  (city.estimated?'（含 '+city.estimated+' 段估算）':'')+
  (city.unknown?(city.paid?'，另有 ':' ')+city.unknown+' 段待核价，未计入':''):'';
 return `<article class="stay" id="stay-${index+1}" tabindex="-1">
  <header class="travel-head">
   <h4><svg class="ico" aria-hidden="true"><use href="#ico-bed"/></svg>${esc(s.name)} · ${s.nights} 晚</h4>
   <span>${esc(s.checkIn)} 入住 → ${esc(s.checkOut)} 退房</span>
  </header>
  <div class="itinerary-detail hotel-identity">酒店全名：${esc(s.hotel||missing)}${pricing.mode==='demo'?'（演示名称，非真实酒店）':''}<br>房型：${esc(s.roomType||missing)}</div>
  <div class="stay-payment">${bill}</div>
  ${pricing.mode==='demo'?'':'<div class="hotel-proof">'+
    (link?'<a href="'+esc(link)+'" rel="noopener noreferrer" target="_blank">在携程查看酒店</a> · ':'')+
    quoteTime(p)+(p?.userConfirmed?'请按所录房型核对取消条款':'取消政策待核对')+'，预订前请确认库存。</div>'}
  <div class="stay-summary">
   <p>${stayTimes(s)}</p>
   <p>预计当地支出 ¥${s.expectedLocalSpend}（按设置）${fares}</p>
   <p>本站合计 ¥${s.stationCost}（含到站${TravelJourney.ground(leg)?'车票':'机票'} ¥${s.inboundAirfare}） / 预算上限 ¥${s.budget} · 占用 ${percent(s.budgetUtilization)}</p>
  </div>
  ${scheduleHTML(s)}
 </article>`;
}
// Folding a station changes the editor only. Route history and the optimizer
// receive the original fields, including values in collapsed sections.
const foldedStations=new WeakSet();
function toggleStation(row,open){
 const station=stations[Number(row.dataset.index)];
 if(!station)return;
 if(open)foldedStations.delete(station);else foldedStations.add(station);
 row.querySelector('.city-toggle').setAttribute('aria-expanded',String(open));
 row.querySelector('.city-body').hidden=!open;
}
function foldLabel(){
 $('foldStops').hidden=stations.length<2;
 $('foldStops').textContent=stations.some(st=>!foldedStations.has(st))?'全部收起':'全部展开';
}
$('foldStops').onclick=()=>{
 const open=stations.every(st=>foldedStations.has(st));
 for(const row of $('cityRules').children)toggleStation(row,open);
 foldLabel();
};
$('cityRules').addEventListener('click',e=>{
 const button=e.target.closest('.city-toggle');
 if(button){
  toggleStation(button.closest('.city'),button.getAttribute('aria-expanded')!=='true');
  foldLabel();
 }
});
function rules(){
 worldHint();
 $('cityRules').innerHTML=stations.map((c,i)=>{
  const open=!foldedStations.has(c),id=esc(c.id);
  return `<div class="city" data-index="${i}">
   <div class="title">
    <button type="button" class="city-toggle" aria-expanded="${open}" aria-controls="fields-${i}">
     <span class="stop-num">${i+1}</span>
     <span class="station-text"><b>${esc(c.name||"选择城市")}</b><span class="station-dates"></span></span>
     <span class="station-stay"></span><svg class="ico" aria-hidden="true"><use href="#ico-down"/></svg>
    </button>
    <button type="button" class="remove-city" data-remove="${id}" aria-label="删除第 ${i+1} 站${esc(c.name||'')}" ${stations.length<=1?'disabled data-locked="true"':''}>删除</button>
   </div>
   <div class="city-body" id="fields-${i}" ${open?'':'hidden'}>
    <div class="two region-select">${regionFields(c)}</div>
    <div class="two station-period">
     <label>到达日期<input data-city="${id}" data-field="arrivalDate" type="date" value="${esc(c.arrivalDate)}"></label>
     <label>离开日期<input data-city="${id}" data-field="departureDate" type="date" value="${esc(c.departureDate)}"></label>
    </div>
    <div class="three"><label>当地花费（元）<input data-city="${esc(c.id)}" data-field="expectedLocalSpend" type="number" min="0" step="0.01" value="${esc(c.expectedLocalSpend??TravelGA.legacyLocalSpend(snapshot,c.id))}"></label><label>本站预算（元）<input data-city="${esc(c.id)}" data-field="budget" type="number" min="0.01" step="0.01" value="${esc(c.budget)}"></label><label>可推迟（天）<input data-city="${esc(c.id)}" data-field="flex" type="number" min="0" max="7" value="${c.flex}"></label><label>最少可用（小时）<input data-city="${esc(c.id)}" data-field="play" type="number" min="0" value="${c.play}"></label></div>
   </div>
  </div>`;
 }).join('');
 $('addCity').disabled=stations.length>=8;
 $('stopCount').textContent=stations.length+' 站';
 foldLabel();
 window.dispatchEvent(new Event('travel-config-change'));
}
function station(id,name,i){return {id,name,arrivalDate:addDays($('start').value,i*2),departureDate:addDays($('start').value,i*2+2),budget:5000,expectedLocalSpend:TravelGA.legacyLocalSpend(snapshot,id),flex:2,play:12};}
function setup(){TravelGA.validate(snapshot);$('routeMode').value='fixed';$('home').innerHTML=snapshot.cities.map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');$('homeName').value=snapshot.cities[0].name;homeRegion();stations=snapshot.cities.slice(1,9).map((c,i)=>station(c.id,c.name,i));if(snapshot.defaultTrip){stations.forEach((s,i)=>{s.arrivalDate=addDays($('start').value,Math.floor(i*7/stations.length));s.departureDate=addDays($('start').value,Math.floor((i+1)*7/stations.length));s.flex=0;});}$('source').textContent=`来源：${snapshot.source} ｜采集时间：${snapshot.capturedAt} ｜币种：${snapshot.currency}`;$('modeBadge').textContent=snapshot.mode==='demo'?'合成数据演示':'已导入快照 · 未联网核验';rules();invalidate();}
function prepareSnapshot(){
 collect();if(snapshot.manual){syncManualCities();}
 if(snapshot.fixture && !currentCities().every(c=>snapshot.cities.some(old=>old.id===c.id && old.name.replace(/市$/,'')===c.name.replace(/市$/,''))))
   throw Error('此教学示例仅含北京往返杭州的报价。其他城市请恢复演示数据，或选择对应的真实报价。');
 if(snapshot.mode==='demo' && !snapshot.fixture){
  const homeName=$('homeName').value.trim();if(!homeName||stations.some(s=>!s.name.trim()))throw Error('请填写出发城市与所有目的地名称');
  const names=[homeName,...stations.map(s=>s.name.trim())];if(new Set(names).size!==names.length)throw Error('城市名称不能重复');
  snapshot=TravelGA.demo([{id:$('home').value,name:homeName,x:12,y:60},...stations.map((s,i)=>({id:s.id,name:s.name.trim(),x:35+((i*29)%55),y:15+((i*37)%75)}))],$('start').value);
 }
}
function clearEstimateBadge(){
 const badge=$('modeBadge'),source=$('source');
 if(badge.dataset.previous!==undefined && badge.textContent===(badge.dataset.runLabel||'截图起价估算')){
  badge.textContent=badge.dataset.previous;source.textContent=source.dataset.previous;
 }
 delete badge.dataset.previous;delete badge.dataset.runLabel;delete source.dataset.previous;
}
function invalidate(){if(busy)return;if(result?.plans?.length)$('status').textContent='';window.dispatchEvent(new Event('travel-plan-cleared'));clearEstimateBadge();$('viewResult').hidden=true;cancelAnimationFrame(animation);result=null;$('plans').replaceChildren();$('timeline').className='empty';$('timeline').textContent='输入已更新，请重新搜索。';for(const id of ['cost','transport','budgetPressure','commute','play','fatigue'])$(id).textContent='—';$('animate').disabled=$('download').disabled=true;$('evaluation').textContent='尚未运行';$('progress').value=0;drawMap();drawCharts();}
function config(){
 collect();
 const c={home:$('home').value,start:$('start').value,end:$('end').value,mode:$('mode').value,cities:{},flex:Math.max(...stations.map(s=>s.flex))};
 for(const key of ['budget','leave','arrive','rest','connections','ground','buffer','population','generations','seed'])c[key]=Number($(key).value);
 c.homeLeave=$('homeLeave').value===''?c.leave:$('homeLeave').valueAsNumber;
 c.homeArrive=$('homeArrive').value===''?c.arrive:$('homeArrive').valueAsNumber;
 for(const st of stations){
  const nights=(Date.parse(st.departureDate)-Date.parse(st.arrivalDate))/86400000;
  c.cities[st.id]={...st,min:nights,max:nights};
 }
 c.journey=TravelJourney.read();
 return travelPreferences(c);
}
function canvas(id){const el=$(id),w=el.clientWidth,h=Number(el.dataset.logicalHeight||el.getAttribute('height')),dpr=devicePixelRatio||1;el.dataset.logicalHeight=String(h);el.style.height=h+'px';el.width=Math.round(w*dpr);el.height=Math.round(h*dpr);const ctx=el.getContext('2d');ctx.scale(dpr,dpr);ctx.clearRect(0,0,w,h);return {ctx,w,h};}
function drawMap(position=null){const {ctx,w,h}=canvas('map'),cities=(result?.pricing||snapshot).cities.filter(c=>c.id===$('home').value||stations.some(s=>s.id===c.id));const xs=cities.map(c=>c.x),ys=cities.map(c=>c.y);const minx=Math.min(...xs),miny=Math.min(...ys),sx=Math.max(...xs)-minx||1,sy=Math.max(...ys)-miny||1;const xy=c=>[45+(c.x-minx)/sx*(w-90),40+(c.y-miny)/sy*(h-80)],lookup=Object.fromEntries(cities.map(c=>[c.id,c]));let nodes=[];
 if(result&&result.plans.length){const p=result.plans[selected];nodes=[result.config.home,...p.g.route,result.config.home].map(id=>lookup[id]);ctx.strokeStyle='#c5584f';ctx.lineWidth=2;ctx.beginPath();nodes.forEach((c,i)=>{const [x,y]=xy(c);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.stroke();}
 for(const c of cities){const [x,y]=xy(c);ctx.fillStyle=c.id===$('home').value?'#b3834a':'#397a9f';ctx.beginPath();ctx.arc(x,y,6,0,7);ctx.fill();ctx.font='600 16px sans-serif';ctx.fillText(c.name,Math.max(5,Math.min(x+10,w-ctx.measureText(c.name).width-6)),y-10,w-10);}
 if(position!==null&&nodes.length){const index=Math.min(Math.floor(position),nodes.length-2),t=position-index;const a=xy(nodes[index]),b=xy(nodes[index+1]);ctx.fillStyle='#e08e41';ctx.beginPath();ctx.arc(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,6,0,7);ctx.fill();}
}
function drawCharts(){for(const id of ['curve','pareto']){const {ctx,w,h}=canvas(id);ctx.strokeStyle='#dce4d8';ctx.beginPath();ctx.moveTo(55,15);ctx.lineTo(55,h-35);ctx.lineTo(w-15,h-35);ctx.stroke();ctx.font='15px sans-serif';ctx.fillStyle='#486676';ctx.fillText(id==='curve'?'费用 / 元':'交通耗时 / 小时',8,15);ctx.fillText(id==='curve'?'迭代代数':'费用 / 元',w-80,h-8);if(!result||!result.plans.length)continue;
 const data=id==='curve'?result.history.filter(p=>p.best!==null).map(p=>[p.generation,p.best]):result.plans.map(p=>[p.v.cost,p.v.transport]);if(!data.length)continue;
 const minx=id==='curve'?0:Math.min(...data.map(p=>p[0])),maxx=Math.max(...data.map(p=>p[0]),minx+1),miny=Math.min(...data.map(p=>p[1])),maxy=Math.max(...data.map(p=>p[1]),miny+1);const point=p=>[55+(p[0]-minx)/(maxx-minx)*(w-80),h-40-(p[1]-miny)/(maxy-miny)*(h-65)];
 ctx.fillText(miny.toFixed(0),4,h-36);ctx.fillText(maxy.toFixed(0),4,30);ctx.fillText(minx.toFixed(0),55,h-17);ctx.fillText(maxx.toFixed(0),w-45,h-17);
 if(id==='curve'){ctx.strokeStyle='#397a9f';ctx.lineWidth=2;ctx.beginPath();data.forEach((p,i)=>{const [x,y]=point(p);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.stroke();}else data.forEach((p,i)=>{const [x,y]=point(p);ctx.fillStyle=i===selected?'#be8445':'#90ad89';ctx.beginPath();ctx.arc(x,y,i===selected?7:4,0,7);ctx.fill();});}}
function revealResult(){const section=$('itineraryResult');$('resultHeading').focus({preventScroll:true});section.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});}
$('viewResult').onclick=revealResult;
const percent=value=>(value*100).toFixed(1)+'%';
const hours=value=>Number.isFinite(value)?value.toFixed(1)+' h':'—';
function tradeoffLabels(plans){
 const labels=new Map(),five=Boolean(result?.objectives);
 const axes=five?[['cost','总费用最低',1],['transport','城际交通最快',1],['commute','通勤最短',1],['play','净游玩最长',-1],['fatigue','最轻松',1]]:[['cost','总费用最低',1],['transport','交通最快',1],['maxBudgetUtilization','预算最均衡',1]];
 const scores=plans.map(()=>0);
 for(const [axis,label,sense] of axes){
  if(axis==='commute'&&!result.comparable)continue;
  const values=plans.map(p=>p.v[axis]*sense),lo=Math.min(...values),range=Math.max(...values)-lo;
  if(!range&&(axis==='commute'||axis==='play'))continue;
  if(range)values.forEach((x,j)=>scores[j]+=((x-lo)/range)**2);
  const best=plans.reduce((winner,plan,i)=>sense*plan.v[axis]<sense*plans[winner].v[axis]?i:winner,0);
  labels.set(best,[...(labels.get(best)||[]),axis==='play'&&!result.comparable?'可用时段最长':label]);
 }
 if(plans.length>1){
  const balanced=scores.indexOf(Math.min(...scores));
  labels.set(balanced,[...(labels.get(balanced)||[]),'综合折中']);
 }
 return labels;
}
// A missing fare contributes nothing to the calculation but is not a free ride.
function pendingTravelFees(v){
 const fees=v.legs.flatMap(leg=>leg.charges?.pending||[]);
 const bags=fees.filter(label=>label==='额外行李').length;
 const transfers=fees.length-bags;
 const rides=v.stays.reduce((n,s)=>n+(s.cityFares?.unknown||0),0);
 const items=[transfers&&transfers+' 段接驳',rides&&rides+' 段市内交通',bags&&bags+' 项额外行李费'].filter(Boolean);
 return {count:fees.length+rides,notice:items.length?items.join('、')+'待核价，未计入预算。':''};
}
function transferText(leg){
 const station=TravelJourney.ground(leg);
 const timing=station?'提前到站 '+leg.leadMinutes+' 分钟':'提前到机场 '+leg.leadMinutes+' 分钟 · 落地后预留 '+leg.exitMinutes+' 分钟';
 const fees=leg.charges;
 const amount=(label,price)=>label+' '+(fees.pending.includes(label)?'待核价（未计入）':'¥'+price+(fees.estimated.includes(label)?'（估算）':''));
 const costLine=fees?'<br>'+[amount('去程接驳',fees.out),amount('到达接驳',fees.inbound),...(station?[]:[amount('额外行李',fees.bag)])].join(' · '):'';
 if(!leg.outTransfer)return '<br>'+timing+' · 接驳按备用时长'+costLine;
 return '<br>'+timing+[[station?'去车站':'去机场',leg.outTransfer],[station?'离开车站':'离开机场',leg.inTransfer]].map(([name,r])=>
  '<br>'+name+' '+Math.round(r.minutes)+' 分钟 · '+esc(r.detail||'机场或端点位置待核实，采用备用时长')).join('')+costLine;
}
// The quote ledger never absorbs a theoretical JPY charge. Only a budget
// carries a conversion, with the supplier's contemporaneous basis visible.
function hotelPaymentText(s){
 const p=s.hotelProvenance;
 if(p?.verification!=='reconciled_checkout_estimate')return '';
 const discount=p.accountDiscounts?.length?' · 优惠资格待核对 '+esc(p.accountDiscounts.join('、')):'';
 if(p.domesticPayable)return '国内整段公示应付 ¥'+s.hotelPrice+'（逐晚对账一致，可开票，税费未单列）'+discount;
 if(p.taxCharge){
  const c=p.taxCharge;
  const roomTax=p.roomTaxIncluded?'已含房费所列税费':'房费税费待核';
  return '整段在线支付 ¥'+s.hotelPrice+'（'+roomTax+'）'+discount+
   '<span class="tax-disclosure">'+esc(p.localTaxNote)+'。'+
   (c.mode==='range'?'按每人每晚 '+esc(c.daily.join(' / '))+' 日元分档，实际税额由酒店确认。':'')+'</span>';
 }
 if(p.localTaxCny)return '住宿合计 ¥'+s.hotelPrice+'（线上 ¥'+p.onlinePayable+' ＋ 到店住宿税 ¥'+p.localTaxCny+'）'+discount;
 return '整段在线支付 ¥'+s.hotelPrice+'（'+(p.localTaxPending?esc(p.localTaxNote||'住宿税可能到店另付，未计入'):p.tax==='included'?'页面已标含税':'税费待核对')+'）'+discount;
}
function paymentSummary(v){
 const stays=v.stays.map(s=>s.hotelProvenance);
 if(!stays.some(p=>p?.domesticPayable||p?.taxCharge))return '';
 const yen=stays.map(p=>p?.taxCharge).filter(Boolean);
 const total=(Math.round(v.air*100)+Math.round(v.lodging*100))/100;
 const local=stays.reduce((n,p)=>n+Math.round((p?.localTaxCny||p?.evidence?.localTaxCny||0)*100),0)/100;
 const label=v.legs.some(TravelJourney.ground)?'交通与住宿':'机酒';
 const note=[];
 let amount=label+'合计 ¥'+total;
 if(local)note.push('已含到店另付 ¥'+local);
 if(hasDomesticPayable(stays))note.push('国内房费按整段公示应付计入，页面未明示含税');
 if(yen.length){
  const min=yen.reduce((s,c)=>s+c.minJpy,0),max=yen.reduce((s,c)=>s+c.maxJpy,0);
  const range=min!==max;
  amount+=(yen.some(c=>c.mode==='range'&&!c.excluded)?' ＋ 可能另付住宿税 ':' ＋ 到店住宿税 ')+min+(range?' 至 '+max:'')+' 日元';
  if(v.lodgingTaxBudget){
   const combined=(Math.round(total*100)+Math.round(v.lodgingTaxBudget*100))/100;
   note.push('住宿税预留 ¥'+v.lodgingTaxBudget.toFixed(2)+' 已计入预算，'+label+'含预留 ¥'+combined.toFixed(2)+'，最终折算以支付时为准');
  }
  if(yen.some(c=>c.maxJpy&&!c.reserveCny))note.push('部分住宿税缺少换算依据，未纳入人民币预算');
  if(range)note.push('缺少日元计税房价，税额范围仅供预算');
 }
 if(stays.some(p=>p?.accountDiscounts?.length))note.push('含待核对的优惠');
 return '<div class="payable-summary"><strong>'+esc(amount)+'</strong>'+(note.length?'<small>'+esc(note.join('。'))+'。</small>':'')+'</div>';
}
function hasDomesticPayable(stays){return stays.some(p=>p?.domesticPayable);}
function quoteStatus(pricing){
 const stays=pricing.hotelStays?.map(s=>s.provenance)||[];
 if(stays.some(p=>p?.taxCharge))return '机酒报价和住宿税已分列。'+(stays.some(p=>p?.taxCharge?.maxJpy&&!p.taxCharge.reserveCny)?
  '缺少换算依据的税款只列日元，未计入人民币预算。':'预算按已知税款或当地税率上限预留，换算依据见行程。');
 if(hasDomesticPayable(stays))return '国内酒店按整段公示应付计入，税费未单列。';
 return pricing.internationalFare?'机酒含参考价，住宿税、优惠资格及行李需核对。':'按携程酒店整段结算参考价计算，最终税费和优惠资格待核对。';
}
function choose(i){cancelAnimationFrame(animation);selected=i;const pricing=result.pricing||snapshot, estimate=pricing.estimated?'估算':'';if(estimate && !pricing.comparison && !pricing.checkoutReference && !pricing.internationalFare && $('modeBadge').textContent!=='截图起价估算'){$('modeBadge').dataset.previous=$('modeBadge').textContent;$('source').dataset.previous=$('source').textContent;$('modeBadge').textContent='截图起价估算';$('source').textContent='费用依据：携程航班展示起价、酒店每晚展示起价 × 晚数。库存和最终支付价待核对。';}const p=result.plans[i],v=p.v;
 $('costHeading').textContent=v.lodgingTaxBudget?'预计总费用（含预留）':pricing.mode==='demo'?'示例总费用':estimate?'估算总费用':'预计总费用';
 $('cost').textContent='¥'+v.cost.toLocaleString('zh-CN',{maximumFractionDigits:2});
 $('transport').textContent=v.transport.toFixed(1)+' h';$('budgetPressure').textContent=percent(v.maxBudgetUtilization);$('commute').textContent=v.commuteKnown?spanText(v.commute*60):'未知';
 $('playLabel').textContent=v.commuteKnown?'计划净游玩时间':'可用时段上限';
 $('play').nextElementSibling.textContent=v.commuteKnown?'仅计安排好的景点停留':'未选景点，尚未扣除市内通勤';
 $('commute').nextElementSibling.textContent=!v.commuteKnown?'选择景点后计算':result.config.routing.mode==='transit'?(result.config.routing.source==='regional'?'各站公交 / 铁路':result.config.routing.source==='manual'?'手填公交时间':'高德公交 / 地铁'):result.config.routing.source!=='offline'?(result.config.routing.source==='AMap'?'高德路网 · ':'OSRM 路网 · ')+(result.config.routing.mode==='walk'?'步行':'驾车'):'离线直线估算';
 $('play').textContent=v.commuteKnown?spanText(v.visitMinutes):hours(v.availablePlay);$('fatigue').textContent=Number.isFinite(v.fatigue)?v.fatigue.toFixed(1)+' 分':'—';$('timeline').className='';const missing=pricing.mode==='demo'?'未提供（演示数据）':'未提供';
 const summary=$('paymentSummary');
 summary.innerHTML=paymentSummary(v);
 summary.hidden=!summary.textContent;
 const names=Object.fromEntries(pricing.cities.map(c=>[c.id,c.name]));
 let html=v.legs.map((leg,k)=>legCard(leg,names,pricing,missing,k)+
  (v.stays[k]?stayCard(v.stays[k],leg,pricing,estimate,missing,k):'')).join('');
 const pendingFees=pendingTravelFees(v);
 const extra=(v.extraCost||!pendingFees.count)?' ＋ 另付交通与行李'+(pendingFees.count?'（已计部分）':'')+' ¥'+v.extraCost:'';
 html+=`<p class="sub">${v.lodgingTaxBudget?'预算':estimate}费用拆分：${v.legs.some(TravelJourney.ground)?'城际票':'航班'} ¥${v.air} ＋ 酒店 ¥${v.lodging}${v.lodgingTaxBudget?' ＋ 住宿税预留 ¥'+v.lodgingTaxBudget.toFixed(2):''} ＋ 预计当地支出 ¥${v.expectedLocalSpend}（按设置）${extra} ＝ ¥${v.cost}。${pendingFees.notice}${v.legs.some(TravelJourney.ground)?'已含返程城际票。':'末站返程机票 ¥'+v.legs.at(-1).price+' 已计入全程机票。'}${pricing.comparison?'各项来源和条件见上方明细，税费、行李与优惠以预订时为准。':pricing.internationalFare?(estimate?'含参考价，未计入的税费见各站明细。请另核行李与优惠资格。':'机票取展开后的含税套餐价。请另核行李与库存。'):pricing.checkoutReference?'待核对的住宿费用已随各站金额标出，库存以预订时为准。':estimate?'机票税费、逐晚房价及库存待核对。':''}</p>`;
 $('timeline').innerHTML=html;
 if(pricing.comparison){
  const show=(target,p)=>{
   if(!target||!p)return;
   const line=document.createElement('div');line.className='cmp-source';
   line.textContent=[p.provider,p.estimated?'参考价':p.userConfirmed?'手动核价':'扩展查价',p.basis,...(p.accountDiscounts||[])].filter(Boolean).join(' · ');
   target.append(line);
  };
  $('timeline').querySelectorAll('.flight-identity').forEach((el,k)=>show(el,v.legs[k].provenance));
  $('timeline').querySelectorAll('.hotel-identity').forEach((el,k)=>show(el,v.stays[k].hotelProvenance));
 }
 const retainFocus=$('plans').contains(document.activeElement);
 const shortcut=$('shortcuts').contains(document.activeElement)?document.activeElement.textContent:'';
 const labels=result.config.mode!=='single'?tradeoffLabels(result.plans):new Map();
 showChoices(result,labels,i);
 $('plans').innerHTML=result.plans.map((plan,j)=>{
  const tags=labels.get(j)||[],value=plan.v;
  const route=plan.g.route.map(id=>pricing.cities.find(c=>c.id===id).name).join(' → ');
  const commute=Number.isFinite(value.commute)?`通勤 ${spanText(value.commute*60)} · 净游玩 ${spanText(value.netPlay*60)}`:'通勤未知 · 净游玩待核实';
  return `<button class="plan ${j===i?'active':''}" data-plan="${j}" aria-pressed="${j===i}">
    <span class="plan-route"><b>方案 ${j+1}</b> · ${esc(value.legs[0].departure.slice(5,10))} 出发 · ${esc(route)}</span>
    <strong class="plan-price">${value.lodgingTaxBudget?'预算':estimate}¥${value.cost.toLocaleString('zh-CN')}</strong>
    <span class="plan-metrics">跨城 ${spanText(value.transport*60)} · ${commute} · 疲劳 ${value.fatigue.toFixed(1)}</span>
    ${tags.length?'<span class="plan-tags">'+tags.map(t=>'<span>'+esc(t)+'</span>').join('')+'</span>':''}
  </button>`;
 }).join('');
 if(retainFocus)$('plans').querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
 if(shortcut)[...$('shortcuts').children].find(b=>b.textContent===shortcut)?.focus({preventScroll:true});
 drawMap();drawCharts();$('animate').disabled=$('download').disabled=false;
 window.dispatchEvent(new Event('travel-plan-selected'));
}
// 生成前检查所有输入：直接指出是哪一站、哪个字段有问题，并标红。
const daysBetween=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000);
function tripProblem(){
 collect();document.querySelectorAll('[aria-invalid="true"]').forEach(e=>e.removeAttribute('aria-invalid'));
 const mark=(...els)=>els.forEach(el=>{
  if(!el)return;
  const row=el.closest('.city');
  if(row){toggleStation(row,true);foldLabel()}
  el.setAttribute('aria-invalid','true');
 });
 const field=(s,f)=>document.querySelector(`[data-city="${CSS.escape(s.id)}"][data-field="${f}"]`);
 const label=(s,i)=>`第 ${i+1} 站${s.name?'（'+s.name+'）':''}`;
 const num=id=>$(id).value===''?NaN:Number($(id).value);
 const advanced=(el,msg)=>{const box=document.querySelector('details.advanced');if(box)box.open=true;mark(el);return msg;};
 // 城市
 const home=$('homeName').value.trim(),homeLocked=$('homeCity')?.disabled;
 if(!home&&!homeLocked){mark($('homeCity'));return '请先选择出发城市。';}
 for(const [i,s] of stations.entries()){
  if(!s.name?.trim()){mark(field(s,'name'));return `第 ${i+1} 站还没选城市。请选好省份或国家及城市，或点“删除”去掉这一站。`;}
  if(home&&s.name.trim()===home){mark(field(s,'name'));return `${label(s,i)}和出发城市相同。出发城市会自动作为终点，不用再加一站。`;}
  const j=stations.findIndex(o=>o!==s&&o.name.trim()===s.name.trim());
  if(j>=0&&j<i){mark(field(s,'name'));return `第 ${j+1} 站和第 ${i+1} 站都是${s.name}。同一个城市请合并成一站，多住几晚即可。`;}
 }
 // 预算与花费
 const budget=num('budget');
 if(!(budget>0)){mark($('budget'));return '“全程总预算”需要填写大于 0 的金额。';}
 for(const [i,s] of stations.entries()){
  if(!(s.budget>0)){mark(field(s,'budget'));return `${label(s,i)}的“本站预算”需要填写大于 0 的金额。`;}
  if(!(s.expectedLocalSpend>=0)){mark(field(s,'expectedLocalSpend'));return `${label(s,i)}的“当地花费”不能为空或负数，没有就填 0。`;}
  if(!(Number.isInteger(s.flex)&&s.flex>=0&&s.flex<=7)){mark(field(s,'flex'));return `${label(s,i)}的“可推迟”需要是 0–7 的整数天。`;}
  if(!(s.play>=0)){mark(field(s,'play'));return `${label(s,i)}的“最少可用”不能为空或负数。`;}
 }
 // 日期
 const start=$('start').value,end=$('end').value;
 if(!start||!end){mark(!start&&$('start'),!end&&$('end'));return '请先填写“最早出发”和“最晚回家”日期。';}
 if(end<start){mark($('end'));return `“最晚回家”（${end}）早于“最早出发”（${start}），请调整。`;}
 for(const [i,s] of stations.entries()){
  if(!s.arrivalDate||!s.departureDate){mark(!s.arrivalDate&&field(s,'arrivalDate'),!s.departureDate&&field(s,'departureDate'));return `${label(s,i)}还没填到达或离开日期。`;}
  if(s.departureDate<=s.arrivalDate){mark(field(s,'departureDate'));return `${label(s,i)}的离开日期要晚于到达日期，至少住一晚。`;}
  const incoming=TravelWorld.city(s.name)||TravelWorld.city(i?stations[i-1].name:home);
  const outgoing=TravelWorld.city(s.name)||TravelWorld.city(stations[i+1]?.name||home);
  if(!incoming&&s.arrivalDate<start){mark(field(s,'arrivalDate'),$('start'));return `${label(s,i)}的到达日期 ${s.arrivalDate} 早于“最早出发” ${start}。请把“最早出发”提前，或推迟这一站。`;}
  if(s.departureDate>(outgoing?addDays(end,1):end)){mark(field(s,'departureDate'),$('end'));return `${label(s,i)}的离开日期 ${s.departureDate} 晚于“最晚回家” ${end}。请把“最晚回家”改到 ${s.departureDate} 或更晚，或把这一站提前。`;}
 }
 // 各站需要首尾相连：出发当天到第一站，上一站离开当天到下一站（可推迟天数内允许错开）。
 if($('routeMode').value!=='free'&&isInternational()){
  for(const [i,s] of stations.entries()){
   const from=i?stations[i-1].name:home,dep=i?stations[i-1].departureDate:start;
   const gap=daysBetween(dep,s.arrivalDate);
   const foreign=TravelWorld.city(s.name)||TravelWorld.city(from);
   if(foreign?(gap< -1||gap>2):(i?gap!==0:gap<0||gap>s.flex)){
    mark(field(s,'arrivalDate'));return `${from} → ${s.name} 的日期未衔接。${foreign?'请按出发地和目的地的当地日期填写，落地日允许前一天至后两天。':'国内航段需要当天抵达。'}`;
   }
  }
 }else if($('routeMode').value!=='free'){
 const order=stations.map((s,i)=>({s,i})).sort((a,b)=>a.s.arrivalDate.localeCompare(b.s.arrivalDate));
 const maxFlex=Math.max(0,...stations.map(s=>s.flex));
 const first=order[0];
 if(first&&!($('includeFlex').checked&&$('priceSource').value==='auto'&&snapshot.automatic)&&daysBetween(start,first.s.arrivalDate)>maxFlex){mark(field(first.s,'arrivalDate'),$('start'));return `${label(first.s,first.i)}的到达日期 ${first.s.arrivalDate} 比“最早出发” ${start} 晚了 ${daysBetween(start,first.s.arrivalDate)} 天，中间没有安排。出发当天就会到达第一站：请把“最早出发”改成 ${first.s.arrivalDate}，或把这一站提前。`;}
 for(let k=1;k<order.length;k++){
  const a=order[k-1],b=order[k],gap=daysBetween(a.s.departureDate,b.s.arrivalDate);
  if(gap>a.s.flex){mark(field(b.s,'arrivalDate'));return `${label(a.s,a.i)}在 ${a.s.departureDate} 离开，${label(b.s,b.i)}却在 ${b.s.arrivalDate} 才到达，中间空了 ${gap} 天。各站需要首尾相连：请把${label(b.s,b.i)}的到达日期改成 ${a.s.departureDate}，或让上一站多住几晚。`;}
  if(-gap>b.s.flex){mark(field(b.s,'arrivalDate'));return `${label(b.s,b.i)}在 ${b.s.arrivalDate} 到达，但${label(a.s,a.i)}要到 ${a.s.departureDate} 才离开，两站时间重叠了。请把${label(b.s,b.i)}的到达日期改成 ${a.s.departureDate}。`;}
 }
 }
 // 高级设置
 if(!$('homeLeave').validity.valid)return advanced($('homeLeave'),'首日最早离家时间请填 0–23 的整数，或留空沿用离店时间。');
 if(!$('homeArrive').validity.valid)return advanced($('homeArrive'),'末日最晚到家时间请填 1–24 的整数，或留空沿用回店时间。');
 const checks=[['leave',0,23,true,'每天最早离店'],['arrive',1,24,true,'每天最晚到店或回店'],['rest',0,24,false,'每晚至少休息'],['ground',0,24,false,'去机场单程'],['buffer',0,24,false,'起飞前提前到'],['population',10,100,true,'种群规模'],['generations',1,150,true,'迭代代数']];
 for(const [id,min,max,int,name] of checks){const v=num(id);if(!Number.isFinite(v)||v<min||v>max||(int&&!Number.isInteger(v)))return advanced($(id),`高级设置里的“${name}”需要是 ${min}–${max} 之间的${int?'整数':'数字'}。`);}
 for(const id of ['domesticExit','borderExit','changeMinutes','linkFare','bagFare','rideFare']){
  const el=$(id);
  if(!el.validity.valid||(['domesticExit','borderExit','changeMinutes'].includes(id)&&!el.value))return advanced(el,'请核对交通设置中的时间和费用，分钟数取整数，金额最多精确到分。');
 }
 if(!Number.isFinite(num('seed')))return advanced($('seed'),'高级设置里的“随机种子”需要填写一个数字。');
 return '';
}
for(const type of ['input','change'])document.addEventListener(type,e=>{if(e.target.getAttribute?.('aria-invalid'))e.target.removeAttribute('aria-invalid');},true);
function showBudgetAdvice(advice,pricing){
 if(!advice)return;
 const {gap,cost,budget,v,g}=advice,box=$('budgetAdvice');
 const amount=n=>'¥'+n.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
 const route=v.stays.map(s=>s.name+' '+s.nights+' 晚').join('、');
 box.querySelector('h3').textContent='还差 '+amount(gap)+' 可覆盖本次找到的最低费用';
 const fees=pendingTravelFees(v);
 const type=pricing.mode==='demo'?'示例费用':pricing.estimated?'参考费用':'预计费用';
 box.querySelector('p').textContent=route+'，'+type+' '+amount(cost)+'，只有全程预算超限。'+
  (v.lodgingTaxBudget?'已含住宿税预留 '+amount(v.lodgingTaxBudget)+'。':'')+fees.notice+
  (pricing.estimated?'税费和优惠资格请在预订前核实。':'');
 const action=$('tryBudget');
 action.textContent='改为 '+amount(cost)+' 并重算';
 action.onclick=()=>{
  if(busy||box.hidden||$('budget').valueAsNumber!==budget)return;
  $('budget').value=String(cost);
  $('budget').dispatchEvent(new Event('input',{bubbles:true}));
  return generatePlan(g);
 };
 box.hidden=false;
}
function hideBudgetAdvice(){
 $('budgetAdvice').hidden=true;
 $('tryBudget').onclick=null;
}
window.addEventListener('travel-plan-cleared',hideBudgetAdvice);
window.addEventListener('travel-quote-updated',hideBudgetAdvice);
$('run').onclick=()=>generatePlan();
async function generatePlan(budgetSeed){
 if(busy)return;
 hideBudgetAdvice();
 clearEstimateBadge();busy=true;const controls=[...document.querySelectorAll('input,select,button')];controls.forEach(e=>e.disabled=true);$('status').className='';$('viewResult').hidden=true;$('status').textContent='正在搜索可行行程…';$('progress').value=0;cancelAnimationFrame(animation);let quoteContext,submitted=false;try{
const problem=tripProblem();if(problem)throw Error(problem);
const version=typeof quoteRevision==='number'?quoteRevision:0;
let pricing,sourceKind;
if(typeof preparePricingRun==='function'){
 quoteContext=inspectPricing();({pricing,source:sourceKind}=(typeof flexPricingRun==='function'&&flexPricingRun(quoteContext))||preparePricingRun(quoteContext));
}else{if(typeof assertAutoQuotes==='function')assertAutoQuotes();prepareSnapshot();pricing=snapshot;}
const estimates=sourceKind==='estimate',runConfig=config(),start=performance.now();
if(budgetSeed)runConfig.budgetSeed=budgetSeed;
if(typeof applyFlexDates==='function')applyFlexDates(pricing,runConfig);
if(typeof activeQuotes==='function')pricing=activeQuotes(pricing);
// Comparison already includes only tickets in fully priced date combinations.
if(!pricing.comparison&&window.TravelIntermodal?.active().length){
 if(pricing.mode==='demo')throw Error('车票不能与演示价格混用。请先查询或录入本次行程的实际住宿报价。');
 pricing=TravelIntermodal.merge(pricing);
}
if(window.TripKeep)pricing=TripKeep.apply(pricing,runConfig);
pricing=Picker.applyBases(withLocations(pricing),runConfig);
if(runConfig.freeRoute&&pricing.automatic)throw Error('自动报价只含指定顺序。自由排序请使用示例或覆盖多条路线的导入快照。');
pricing=await resolveHotelLocations(pricing,runConfig,msg=>$('status').textContent=msg);
if(quoteContext)reportPrices(quoteContext,'submitted',sourceKind,pricing);submitted=true;
await Picker.prepare(pricing,runConfig,msg=>$('status').textContent=msg);
$('status').textContent='正在比较机票、酒店与每日安排…';
if(!pricing.fixture)window.dispatchEvent(new Event('travel-route-used'));
result=await TravelMobility.optimize(pricing,runConfig,x=>$('progress').value=x,msg=>$('status').textContent=msg);
if(quoteContext && version!==quoteRevision){submitted=false;quoteContext=inspectPricing();throw Error('输入已更新，请重新生成行程。');}
result.pricing=pricing;if(result.plans.length)await window.DecisionMemory?.prepare(result);if(quoteContext&&version!==quoteRevision)throw Error('报价已更新，请重新生成行程。');result.elapsedMs=performance.now()-start;$('progress').value=1;$('evaluation').textContent=`${result.algorithmLabel?result.algorithmLabel+' · ':''}${result.evaluations} 次评价${result.budgetSeedEvaluations?' + 1 次复核':''} · ${result.elapsedMs.toFixed(0)} ms`;if(result.plans.length){$('status').textContent=(runConfig.positionNotice||'')+`找到 ${result.plans.length} 个${runConfig.positionNotice?'机酒参考方案':'可行候选'}。${pricing.comparison?(pricing.estimated?'本次包含携程参考价，预订前请核对含税总价、行李和优惠资格。':'已按核对的报价计算，预订前请确认库存和优惠资格。'):pricing.checkoutReference?quoteStatus(pricing):pricing.internationalFare?(pricing.estimated?'机酒含参考价，住宿税、优惠资格及行李需核对。':'已核对直飞套餐和整段住宿含税总价，行李与库存需另核。'):estimates?'按携程截图起价估算，税费、附加费及实际房价待核对。':'结果限于当前快照与搜索预算。'}`;choose(0);$('viewResult').hidden=false;revealResult();}else{
 const {diagnostics,budgetSuggestion}=result;
 invalidateResult();
 $('status').className='error';$('status').textContent=budgetSuggestion?'现有预算内未找到可行行程。':'本次搜索未找到可行行程，不代表数学上无解。\n可参考候选失败原因：\n'+diagnostics.join('\n');
 showBudgetAdvice(budgetSuggestion,pricing);
}
}catch(e){if(!submitted&&typeof reportPrices==='function')reportPrices(quoteContext,'blocked','',null,e.message);result=null;invalidateResult();$('status').className='error';$('status').textContent=e.message;}finally{busy=false;controls.forEach(e=>e.disabled=e.dataset.locked==='true');$('animate').disabled=$('download').disabled=!result?.plans.length;}}
function invalidateResult(){result=null;window.dispatchEvent(new Event('travel-plan-cleared'));$('viewResult').hidden=true;$('plans').replaceChildren();$('timeline').className='empty';$('timeline').textContent='没有可展示的可行行程。';for(const id of ['cost','transport','budgetPressure','commute','play','fatigue'])$(id).textContent='—';drawMap();drawCharts();}
$('home').onchange=()=>{const home=snapshot.cities.find(c=>c.id===$('home').value);$('homeName').value=home.name;homeRegion();stations=snapshot.cities.filter(c=>c.id!==home.id).slice(0,2).map((c,i)=>station(c.id,c.name,i));rules();invalidate();};
$('addCity').onclick=()=>{if(busy)return;collect();if(!$('start').value||stations.some(s=>!s.arrivalDate||!s.departureDate)){ $('status').textContent='请先补齐现有日期，再添加城市。';return;}if(stations.length>=8)return;let c;
 if(snapshot.mode==='imported'&&!snapshot.manual&&!snapshot.automatic){const available=snapshot.cities.filter(c=>c.id!==$('home').value&&!stations.some(s=>s.id===c.id));if(!available.length){$('status').textContent='快照中没有其他城市，请先导入包含新城市报价的数据。';return;}c=available[0];}
 else{let id;do{id='NEW'+nextCity++;}while(snapshot.cities.some(c=>c.id===id)||stations.some(c=>c.id===id));c={id,name:''};}
 const st=station(c.id,c.name,stations.length);if(stations.length){st.arrivalDate=stations.at(-1).departureDate;st.departureDate=addDays(st.arrivalDate,2);}stations.push(st);const extended=$('end').value&&st.departureDate>$('end').value;if(extended)$('end').value=st.departureDate;rules();invalidate();
 if(extended)$('end').dispatchEvent(new Event('change',{bubbles:true}));
 $('status').className='';$('status').textContent=`已添加第 ${stations.length} 站，安排在 ${st.arrivalDate} 至 ${st.departureDate}。`+(extended?`已把“最晚回家”顺延到 ${st.departureDate}。`:'')+'请为它选择城市。';
 $('cityRules').lastElementChild.scrollIntoView({behavior:'smooth',block:'nearest'});
};
$('cityRules').addEventListener('click',e=>{const b=e.target.closest('[data-remove]');if(b&&!busy&&stations.length>1){collect();
 const gone=stations.find(s=>s.id===b.dataset.remove),order=[...stations].sort((x,y)=>(x.arrivalDate||'').localeCompare(y.arrivalDate||'')),wasLast=order.at(-1)===gone;
 stations=stations.filter(s=>s!==gone);
 // 删除中间或第一站后，把后面各站整体前移，保持首尾相连，每站住的晚数不变。
 let shifted=false;
 if(!wasLast&&gone.arrivalDate&&gone.departureDate){const nights=daysBetween(gone.arrivalDate,gone.departureDate);for(const s of stations)if(s.arrivalDate&&s.departureDate&&s.arrivalDate>=gone.departureDate){s.arrivalDate=addDays(s.arrivalDate,-nights);s.departureDate=addDays(s.departureDate,-nights);shifted=true;}}
 rules();invalidate();$('status').className='';
 $('status').textContent=`已删除${gone.name?'“'+gone.name+'”':'这一站'}。`+(shifted?'后面各站已整体提前，保持首尾相连，每站住的晚数不变。':'')+'请重新生成。';}});
$('cityRules').addEventListener('input',()=>collect());
$('homeRegion').addEventListener('change',e=>{
 if(busy)return;if(e.target.id==='homeProvince'){$('homeName').value='';homeRegion(e.target.value);}else if(e.target.id==='homeCity'){$('homeName').value=e.target.value;}worldHint();
});
$('cityRules').addEventListener('change',e=>{
 if(e.target.dataset.region){collect();const st=stations.find(s=>s.id===e.target.dataset.region);st.province=e.target.value;st.name='';rules();}
 else if(['arrivalDate','departureDate','name'].includes(e.target.dataset.field)){collect();rules();}
});
function invalidateSetup(){
 invalidate();
 $('status').className='';
 // Shrink the previous run's price note while editing, before blur can move
 // the run button between pointerdown and pointerup at the end of the page.
 $('gaSourceStatus').textContent='尚未计算。';
 $('status').textContent='设置已更新，请重新搜索。';
}
// Clear the previous result while editing. Waiting for blur can move the Run button mid-click.
$('setup').addEventListener('input',e=>{
 if(!busy&&(result||$('status').classList.contains('error'))&&
    e.target.matches('input[type=number],input[type=date],input[type=time]'))invalidateSetup();
});
$('setup').addEventListener('change',e=>{if(!busy&&!e.target.matches('[data-find-city]'))invalidateSetup();});
$('plans').onclick=e=>{const b=e.target.closest('[data-plan]');if(b)choose(Number(b.dataset.plan));};
$('animate').onclick=()=>{cancelAnimationFrame(animation);const begin=performance.now(),segments=result.plans[selected].g.route.length+1;function tick(t){const p=Math.min((t-begin)/1500,segments-.00001);drawMap(p);if(p<segments-.00001)animation=requestAnimationFrame(tick);}animation=requestAnimationFrame(tick);};
$('demo').onclick=()=>{Picker.reset();if(snapshot.fixture)$('budget').value=14000;snapshot=freshDemo();setup();$('status').textContent='已恢复合成演示数据。';};$('exportData').onclick=()=>download('travel-snapshot-template.json',snapshot);
$('import').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;if(file.size>12000000)throw Error('文件过大，上限12MB');const next=JSON.parse(await file.text());TravelGA.validate(next);snapshot=next;setup();$('status').textContent='已导入快照，请确认日期范围与报价覆盖。';}catch(err){$('status').className='error';$('status').textContent=err.message;}e.target.value='';};
$('loadIntercityExample').onclick=async()=>{
 if(busy||extBusy)return;
 const fixture=exampleTrip($('start').value||new Date().toISOString().slice(0,10));
 const c=fixture.config;
 for(const key of ['start','end','mode','budget','leave','arrive','rest','ground','buffer','connections','population','generations','seed'])$(key).value=c[key];
 for(const key of ['homeLeave','homeArrive'])$(key).value=c[key]??'';
 Picker.reset();snapshot=fixture.snapshot;setup();stations=[{id:'A',...c.cities.A}];rules();invalidate();
 $('priceSource').value='snapshot';
 await $('run').onclick();
};
$('download').onclick=()=>download('travel-itinerary.json',{snapshotSource:(result.pricing||snapshot).source,capturedAt:(result.pricing||snapshot).capturedAt,estimated:!!result.pricing?.estimated,config:result.config,plan:result.plans[selected],evaluations:result.evaluations,elapsedMs:result.elapsedMs,history:result.history});
window.addEventListener('resize',()=>{drawMap();drawCharts();});setup();
