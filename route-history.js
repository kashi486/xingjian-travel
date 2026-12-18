'use strict';
// Save user choices only. Never serialize a pricing snapshot or the whole form.
(() => {
 const key='xingjian.route-history.v1',paused=key+'.paused',limit=20;
 const dialog=$('routeHistory'),dateInput=$('historyStart'),list=$('historyList');
 const numbers=['budget','leave','arrive','rest','ground','buffer','population','generations','seed','domesticExit','borderExit','changeMinutes'];
 const charges=['bagFare','rideFare','linkFare'],hoursKeys=['firstRide','lastRide'];
 const selects=['connections','airportMode','routeMode','mode','routingMode','busStrategy','mapService','mapEngine','decisionProfile'];
 const flags=['includeFlex','cmpRefs','flexNights','coverLocal','coverTransfers'],oldKeys=[quoteKey,quoteKey+'.jp',quoteKey+'.world'];
 const message=text=>{$('historyMessage').textContent=text};
 const locked=()=>busy||extBusy||['pending','paused'].includes(autoQuoteGate?.state);
 let selected,records=[],broken=0,saveError='';
 function check(ok,reason='路线数据不完整，请检查日期和偏好。'){
  if(!ok)throw Error(reason);
 }
 function cityName(value){
  check(typeof value==='string'&&value.trim()&&value.length<=100,'请先补齐城市。');
  return TravelRegions.find(value.trim())?.city||value.trim();
 }
 function settings(defaults=false){
  const prefs={};
  for(const id of numbers)prefs[id]=defaults?Number($(id).defaultValue):$(id).valueAsNumber;
  for(const id of selects)prefs[id]=defaults?([...$(id).options].find(o=>o.defaultSelected)||$(id).options[0]).value:$(id).value;
  for(const id of flags)prefs[id]=defaults?$(id).defaultChecked:$(id).checked;
  for(const id of [...charges,...hoursKeys])prefs[id]=defaults?'':$(id).value;
  prefs.busClock=defaults?$('busClock').defaultValue:$('busClock').value;
  prefs.providers=[...document.querySelectorAll('#pane-compare input[data-provider]')].filter(el=>defaults||el.checked).map(el=>el.dataset.provider);
  prefs.compare=!defaults&&$('priceSource').value==='compare';
  return prefs;
 }
 function date(d){check(typeof d==='string');return TravelQuery.date(d)}
 // Rebuild every object from allowed fields, including records read from localStorage.
 function sanitize(raw){
  const home=cityName(raw.home),start=date(raw.start),end=date(raw.end);
  check(start<=end&&Array.isArray(raw.stops)&&raw.stops.length>=1&&raw.stops.length<=8);
  const stops=raw.stops.map(({name,arrivalDate,departureDate,budget,expectedLocalSpend,flex,play})=>{
   check(date(departureDate)>date(arrivalDate));
   check([budget,expectedLocalSpend,flex,play].every(Number.isFinite)&&budget>0&&expectedLocalSpend>=0&&play>=0&&Number.isInteger(flex)&&flex>=0&&flex<=7);
   return {name:cityName(name),arrivalDate,departureDate,budget,expectedLocalSpend,flex,play};
  });
  check(new Set([home,...stops.map(s=>s.name)]).size===stops.length+1,'城市不能重复。');
  const input=raw.prefs,prefs={};
  for(const id of numbers){
   const field=$(id),v=input[id]??Number(field.defaultValue);
   check(Number.isFinite(v)&&(!field.min||v>=Number(field.min))&&(!field.max||v<=Number(field.max)));
   prefs[id]=v;
  }
  for(const id of selects){
   if(id==='decisionProfile'&&input[id]==null){prefs[id]='adaptive';continue}
   check([...$(id).options].some(o=>o.value===input[id]));
   prefs[id]=input[id];
  }
  for(const id of flags)prefs[id]=input[id]===undefined?$(id).defaultChecked:input[id]===true;
  for(const id of [...charges,...hoursKeys]){
   const v=input[id]??'';
   check(typeof v==='string'&&(v===''||(hoursKeys.includes(id)?/^([01]\d|2[0-3]):[0-5]\d$/.test(v):/^\d+(\.\d{1,2})?$/.test(v)&&Number(v)<=100000)));
   prefs[id]=v;
  }
  check(typeof input.busClock==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(input.busClock));
  prefs.busClock=input.busClock;
  check(Array.isArray(input.providers));
  prefs.providers=TravelCompare.providers.filter(p=>input.providers.includes(p));
  // Restore an obsolete-only choice to the current defaults. An intentional
  // empty selection, or any remaining supported choices, must survive.
  if(input.providers.length&&!prefs.providers.length)prefs.providers=[...TravelCompare.providers];
  prefs.compare=input.compare===true;
  const visits=Picker.checkHistoryVisits(raw.visits,stops);
  return {home,start,end,stops,prefs,visits,legacy:raw.legacy===true};
 }
 function shift(r,start){
  const delta=daysBetween(r.start,date(start)),move=d=>date(addDays(d,delta));
  return {start,end:move(r.end),home:{id:'HOME',name:r.home},includeFlex:r.prefs.includeFlex,flexNights:r.prefs.flexNights,
   stations:r.stops.map((s,i)=>({...s,id:'ABCDEFGH'[i],arrivalDate:move(s.arrivalDate),departureDate:move(s.departureDate)}))};
 }
 // An identical trip moved to a different departure day updates its history slot.
 const signature=r=>JSON.stringify([shift(r,'2020-01-01'),r.prefs,r.visits]);
 function read(){
  broken=0;
  const saved=JSON.parse(localStorage.getItem(key)||'[]');
  check(Array.isArray(saved),'历史格式有误，可清空后重新保存。');
  const items=[];
  for(const item of saved.slice(0,limit)){
   try{const r=sanitize(item);signature(r);items.push(r)}catch{broken++}
  }
  return items;
 }
 function write(items){
  if(items.length)localStorage.setItem(key,JSON.stringify(items.slice(0,limit)));
  else localStorage.removeItem(key);
  saveError='';
 }
 function save(manual){
  const route=sanitize({home:$('homeName').value,start:$('start').value,end:$('end').value,
   stops:stations,prefs:settings(),visits:Picker.historyVisits()});
  const id=signature(route),items=read();
  write([route,...items.filter(old=>signature(old)!==id)]);
  if(manual)browse('已保存当前路线和偏好。');
 }
 window.addEventListener('travel-route-used',()=>{
  try{
   if(localStorage.getItem(paused)!=='1'){collect();save(false)}
  }catch(e){saveError=storageMessage(e)}
 });
 function storageMessage(e){
  if(e.name==='QuotaExceededError'||e.name==='SecurityError')return '浏览器存储不可用或已满，无法保存历史。';
  return e instanceof SyntaxError?'历史格式有误，可清空后重新保存。':e.message;
 }
 const title=r=>[r.home,...r.stops.map(t=>t.name),r.home].join(' → ');
 const modes={car:'驾车',walk:'步行',transit:'公共交通',manual:'手填公交',offline:'离线估算'};
 function summary(r){
  return [daysBetween(r.start,r.end)+1+' 天','¥'+r.prefs.budget.toLocaleString('zh-CN'),
   ...(r.legacy?['旧报价路线，其他偏好用默认值']:[modes[r.prefs.routingMode],r.visits.length+' 个景点'])].join(' · ');
 }
 function showPreferences(r){
  const opts=r.prefs,details=$('historyPrefs'),body=details.querySelector('div');
  const hour=h=>String(h).padStart(2,'0')+':00';
  details.open=false;body.replaceChildren();
  const lines=[
   ...r.stops.map(s=>s.name+'预算 ¥'+s.budget+'，当地花费 ¥'+s.expectedLocalSpend+'，至少可用 '+s.play+' 小时，可推迟 '+s.flex+' 天'),
   '最早 '+hour(opts.leave)+' 出发，最晚 '+hour(opts.arrive)+' 抵达，每晚休息至少 '+opts.rest+' 小时。',
   (opts.connections==='0'?'只坐直飞':'最多中转 '+opts.connections+' 次')+'，提前 '+opts.buffer+' 小时到机场。'+(opts.airportMode==='auto'?'自动接驳，备用时长 ':'固定接驳 ')+opts.ground+' 小时。',
   (opts.routeMode==='free'?'自由排序':'按站点日期')+' · '+({multi:'多目标 NSGA-III',nsga2:'多目标 NSGA-II',single:'费用最低'}[opts.mode])
  ];
  lines.push('落地后预留 '+opts.domesticExit+' 分钟，跨境 '+opts.borderExit+' 分钟。换乘至少 '+opts.changeMinutes+' 分钟。',
   '接驳 '+(opts.coverTransfers?'已含':opts.linkFare?'每段 ¥'+opts.linkFare:'待核价')+' · 市内交通 '+(opts.coverLocal?'已含':opts.rideFare?'每段 ¥'+opts.rideFare:'待核价')+' · 行李 '+(opts.bagFare?'每张 ¥'+opts.bagFare:'待核价'));
  const selectedProfile=[...$('decisionProfile').options].find(o=>o.value===opts.decisionProfile);
  if(selectedProfile)lines.push('排序侧重 · '+selectedProfile.textContent);
  if(opts.includeFlex)lines.push(opts.flexNights?'弹性日期 · 各站可增减一晚':'弹性日期 · 整程顺延');
  if(opts.compare)lines.push('比价平台 · '+(opts.providers.map(id=>TravelCompare.names[id]).join('、')||'未选择'));
  for(const text of lines){const line=document.createElement('p');line.textContent=text;body.append(line)}
 }
 function browse(note=''){
  selected=null;list.replaceChildren();dialog.scrollTop=0;
  $('historyBrowse').hidden=false;$('historyPreview').hidden=true;
  $('historyClear').hidden=true;$('historyImport').hidden=true;
  try{
   $('historyAuto').checked=localStorage.getItem(paused)!=='1';
   $('historyClear').hidden=!localStorage.getItem(key);
   $('historyImport').hidden=!oldKeys.some(k=>localStorage.getItem(k));
   records=read();
   for(const [i,r] of records.entries()){
    const row=document.createElement('article');row.className='history-item';
    row.innerHTML='<h3>'+esc(title(r))+'</h3><p>'+r.start+' 至 '+r.end+'</p><p>'+esc(summary(r))+'</p>'+
     '<div class="history-actions"><button type="button" data-reuse="'+i+'">沿用偏好 →</button>'+
     '<button type="button" class="remove-route" data-remove-route="'+i+'">删除</button></div>';
    list.append(row);
   }
   if(!records.length)list.innerHTML='<p class="empty-routes">'+($('historyAuto').checked?'查价或生成行程后，路线会出现在这里。':'自动记录已关闭。你仍可手动保存路线。')+'</p>';
   message(note||saveError||(broken?'已跳过无法读取的历史记录。':''));
  }catch(e){message(storageMessage(e))}
 }
 function queryProblem(plan){
  if(selected.prefs.routeMode==='free')return '自由排序需要完整报价快照，请先填入行程。';
  if(selected.prefs.compare&&!selected.prefs.providers.includes('ctrip'))return '你未选择携程，请填入行程后到多平台比价重新核价。';
  try{TravelQuery.build(plan);return ''}catch(e){return e.message}
 }
 function preview(){
  const dates=$('historyDates');
  dates.replaceChildren();message('');
  $('historyApply').disabled=$('historySearch').disabled=true;
  $('historyHint').textContent='';
  try{
   check(dateInput.validity.valid,'请选择今天或以后的出发日期。');
   const plan=shift(selected,dateInput.value),reason=queryProblem(plan);
   for(const [i,stop] of plan.stations.entries()){
    const li=document.createElement('li');
    const spots=selected.visits.filter(p=>p.stationIndex===i).map(p=>p.name+' '+p.minutes+' 分钟'+(p.required?'（必去）':''));
    li.innerHTML='<b>'+esc(stop.name)+' · '+daysBetween(stop.arrivalDate,stop.departureDate)+' 晚</b><span>'+stop.arrivalDate+' 至 '+stop.departureDate+'</span>';
    if(spots.length)li.append(spots.join('、'));
    dates.append(li);
   }
   const last=document.createElement('li');
   last.textContent='最晚返回 '+plan.home.name+' · '+plan.end;dates.append(last);
   $('historyHint').textContent=(selected.start<dateInput.min?'原日期已过，请确认新日期。':'')+
    '将替换当前行程和未保存的输入，不沿用旧报价。'+
    reason+(selected.prefs.routingMode==='manual'?'手填公交时间需按新酒店重新填写。':'');
   $('historySearch').disabled=!!reason;
   $('historyApply').disabled=false;
  }catch(e){message(e.message)}
 }
 function choose(r){
  selected=r;const today=TravelWorld.localStamp(r.home).toISOString().slice(0,10);
  $('historyBrowse').hidden=true;$('historyPreview').hidden=false;
  $('historyRoute').textContent=title(r);
  $('historySummary').textContent=summary(r);showPreferences(r);
  dateInput.min=today;dateInput.value=r.start<today?addDays(today,7):r.start;
  preview();dialog.scrollTop=0;$('historyBack').focus({preventScroll:true});
 }
 function restore(search){
  check(!locked(),'正在查价或计算，请先完成或取消当前任务。');
  check(dateInput.validity.valid,'请检查新的出发日期。');
  const r=selected,plan=shift(r,dateInput.value),reason=queryProblem(plan);
  check(!search||!reason,reason);
  const cities=TravelWorld.markCities([plan.home,...plan.stations].map(({id,name},i)=>({id,name,x:i?35+i*5:12,y:i?20+i*8:60})));
  const next={schema:1,mode:'imported',manual:true,source:'路线历史 · 等待新报价',currency:'CNY',
   timezone:TravelWorld.international(cities)?'city-local':'Asia/Shanghai',capturedAt:new Date().toISOString(),
   cities,flights:[],hotels:[],hotelStays:[],activities:[],freshSearchSince:Date.now()};
  TravelGA.validate(next);
  // Run the normal setup hooks to discard prior query state, then apply the saved dates.
  showSourceTab('ext');
  $('priceSource').value='auto';$('start').value=plan.start;$('end').value=plan.end;
  Picker.reset();locationInputs.clear();savedAutomaticPricing=null;
  snapshot=next;setup();
  for(const id of [...numbers,...selects,...charges,...hoursKeys,'busClock'])$(id).value=r.prefs[id];
  for(const id of flags)$(id).checked=r.prefs[id];
  stations=plan.stations;
  rules();quoteOptions();Picker.restoreVisits(r.visits);PickMap.reload();
  window.dispatchEvent(new CustomEvent('travel-route-restored',{detail:r.prefs}));
  $('modeBadge').textContent='已沿用路线 · 等待新报价';
  $('extResume').disabled=true;
  $('status').className='';
  $('status').textContent=$('extStatus').textContent=reason||'已填入路线与偏好，请按新日期查询报价。';
  if(r.prefs.compare)showSourceTab('compare');
  else if(reason)showSourceTab('manual');
  dialog.close();
  $(search?'step2':'step1').scrollIntoView({block:'start'});
  if(search)$(r.prefs.compare?'cmpCtrip':'extQuery').click();
 }
 function importRoutes(){
  const items=read(),seen=new Set(items.map(title));let count=0;
  for(const k of oldKeys){
   if(items.length===limit)break;
   const raw=localStorage.getItem(k);if(!raw)continue;
   try{
    const old=JSON.parse(raw),home=old.snapshot.cities.find(c=>c.id===old.home).name;
    const r=sanitize({home,start:old.start,end:old.end,stops:old.stations,prefs:{...settings(true),budget:Number(old.budget)},visits:[],legacy:true});
    if(!seen.has(title(r))){items.push(r);seen.add(title(r));count++}
   }catch{ /* A missing date or city makes an old route unusable. */ }
  }
  if(count)write(items);
  browse(count?'已补入 '+count+' 条路线，仅使用旧记录中的城市、日期和预算。':'没有可补入的新路线。');
 }
 function guard(action){
  try{action()}catch(e){message(storageMessage(e))}
 }
 $('openHistory').onclick=()=>{browse();dialog.showModal()};
 $('historySave').onclick=()=>guard(()=>{
  const error=tripProblem();if(error)throw Error(error);save(true);
 });
 $('historyAuto').onchange=()=>guard(()=>{
  const on=$('historyAuto').checked;
  if(on)localStorage.removeItem(paused);else localStorage.setItem(paused,'1');
  browse(on?'已恢复自动记录。':'已暂停自动记录，已有历史保留。');
 });
 $('historyImport').onclick=()=>guard(importRoutes);
 $('historyClear').onclick=()=>guard(()=>{
  if(confirm('清空此浏览器中的全部路线历史？已保存的机酒报价不受影响。')){write([]);browse('已清空路线历史。')}
 });
 list.onclick=e=>guard(()=>{
  const button=e.target.closest('button');if(!button)return;
  if(button.hasAttribute('data-reuse'))choose(records[Number(button.dataset.reuse)]);
  else{
   const r=records[Number(button.dataset.removeRoute)];
   if(confirm('删除这条路线历史？\n'+title(r))){
    write(read().filter(t=>signature(t)!==signature(r)));browse('已删除这条路线。');
   }
  }
 });
 dateInput.oninput=dateInput.onchange=preview;
 $('historyBack').onclick=()=>browse();
 $('historyApply').onclick=()=>guard(()=>restore(false));
 $('historySearch').onclick=()=>guard(()=>restore(true));
 window.addEventListener('storage',e=>{
  if(dialog.open&&[key,paused,null].includes(e.key))browse('其他标签页更新了路线历史。');
 });
})();
