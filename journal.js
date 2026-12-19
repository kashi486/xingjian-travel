'use strict';
// The ticket projects the existing planner fields. It holds no independent trip state.
(() => {
 const nav = [...document.querySelectorAll('[data-nav]')], forward=$('nextStep'), stops=$('tripStops');
 const date = value => {
  const [,m,d] = (value || '').split('-');
  return m && d ? Number(m)+'月'+Number(d)+'日' : '待定';
 };
 const nights = (start,end) => (Date.parse(end)-Date.parse(start))/86400000;
 const short=d=>d?d.slice(5).replace('-','/'):'待定';
 function updateTicket(){
  const start=$('start').value,end=$('end').value,home=$('homeName').value||'出发地';
  const days=nights(start,end),amount=$('budget').valueAsNumber;
  $('tripBudget').textContent=amount>0?'¥'+amount.toLocaleString('zh-CN'):'待定';
  $('tripSpan').textContent=days>=0?(days+1)+' 天 '+days+' 晚':'日期待定';
  const points=[[home,'出发',date(start)],...[...$('cityRules').querySelectorAll('.city')].map((row,i)=>{
   row.id='station-'+(i+1);
   const field=name=>row.querySelector('[data-field="'+name+'"]').value;
   const arrival=field('arrivalDate'),departure=field('departureDate'),count=nights(arrival,departure);
   const stay=count>=0?count+' 晚':'待定';
   row.querySelector('.station-stay').textContent=stay;
   row.querySelector('.station-dates').textContent=short(arrival)+' – '+short(departure);
   return [field('name')||'第 '+(i+1)+' 站',stay,date(arrival)];
  }),[home,'返回',date(end)]];
  const peek=$('routePeek'),offset=peek.scrollLeft;
  peek.replaceChildren(...points.slice(0,-1).map(([city],i)=>{
   const a=document.createElement('a');
   a.href=i?'#station-'+i:'#homeEditLabel';
   a.textContent=city;
   a.setAttribute('aria-label',i?'编辑第 '+i+' 站 '+city:'编辑出发地 '+city);
   return a;
  }));
  peek.scrollLeft=offset;
  // The editor keeps its original order. In the results, follow the selected
  // route and its actual local dates, including any date shifts or overnight legs.
  const plan=nav[3].classList.contains('active')&&!$('itineraryResult').classList.contains('is-empty')&&result?.plans?.[selected]?.v;
  $('ticketTitle').textContent=plan?'方案 '+(selected+1):'行程概览';
  let rows=points;
  if(plan){
   const first=plan.legs[0].leave.slice(0,10),last=plan.legs.at(-1).reach.slice(0,10);
   const length=nights(first,last);
   if(length>=0)$('tripSpan').textContent=(length+1)+' 天 '+length+' 晚';
   rows=planStops(plan);
  }
  const old=stops.scrollTop;
  stops.replaceChildren(...rows.map(([city,duration,day,href],i)=>{
   const li=document.createElement('li'),link=document.createElement('a');
   link.href=href||(i===0||i===points.length-1?'#step1':'#station-'+i);
   const dot=document.createElement('i'),title=document.createElement('strong'),stay=document.createElement('span'),time=document.createElement('time');
   title.textContent=city;stay.textContent=duration;time.textContent=day;
   link.append(dot,title,stay,time);li.append(link);
   return li;
  }));
  stops.scrollTop=old;
 }
 function planStops(plan){
  const home=$('homeName').value||'出发地';
  return [
   [home,'出发',date(plan.legs[0].leave.slice(0,10)),'#leg-1'],
   ...plan.stays.map((s,k)=>[s.name,s.nights+' 晚',date(s.checkIn),'#stay-'+(k+1)]),
   [home,'返回',date(plan.legs.at(-1).reach.slice(0,10)),'#leg-'+plan.legs.length]
  ];
 }
 function updateForward(){
  const current=Math.max(0,nav.findIndex(link=>link.classList.contains('active')));
  const ready=!$('itineraryResult').classList.contains('is-empty')&&!!$('plans').childElementCount;
  const hasPlans=current===3&&ready;
  const target=current===3?(hasPlans?'planChoices':'step1'):nav[current+1].dataset.nav;
  forward.href='#'+target;
  forward.querySelector('span').textContent={places:'选择景点',step2:'交通与住宿',step3:'前往生成设置',step1:'返回行程设置',planChoices:'比较方案'}[target];
  if(hasPlans&&$('plans').childElementCount===1)forward.querySelector('span').textContent='方案详情';
  $('jumpDetail').hidden=!ready;
  nav[3].href=ready?'#itineraryResult':'#step3';
  nav[3].lastChild.textContent=ready?'查看方案':'生成方案';
  if(current===2&&ready){
   forward.href='#itineraryResult';
   forward.querySelector('span').textContent='查看方案';
  }
  nav.forEach((item,i)=>i===current?item.setAttribute('aria-current','step'):item.removeAttribute('aria-current'));
  updateTicket();
 }
 const active=new MutationObserver(updateForward);
 nav.forEach(link=>active.observe(link,{attributes:true,attributeFilter:['class']}));
 active.observe($('plans'),{childList:true});
 for(const event of ['travel-config-change','travel-quote-updated'])window.addEventListener(event,updateTicket);
 for(const event of ['input','change'])$('setup').addEventListener(event,e=>{
  if(!e.target.matches('[data-find-city]'))updateTicket();
 });
 $('advancedLink').onclick=()=>{
  const panel=$('advanced');
  panel.open=true;panel.querySelector('summary').focus({preventScroll:true});
  panel.scrollIntoView({block:'start'});
 };
 $('closeAdvanced').onclick=()=>{
  $('advanced').open=false;
  const summary=$('advanced').querySelector('summary');
  summary.focus({preventScroll:true});
  summary.scrollIntoView({block:'center'});
 };
 function jumpToQuotes(target){
  window.showSourceTab('ext');
  target.focus({preventScroll:true});
  target.scrollIntoView({block:'center'});
 }
 $('flexJump').onclick=()=>jumpToQuotes($('includeFlex'));
 $('priceJump').onclick=()=>jumpToQuotes($('tab-ext'));
 function syncReminder(){
  const demo=['合成数据演示','合成演示数据','示例价格'].includes($('modeBadge').textContent.trim());
  $('demoReminder').hidden=!demo||$('priceSource').value==='compare';
 }
 new MutationObserver(syncReminder).observe($('modeBadge'),{childList:true,subtree:true,characterData:true});
 $('priceSource').addEventListener('change',syncReminder);
 for(const name of ['travel-plan-cleared','travel-config-change','travel-route-restored'])window.addEventListener(name,syncReminder);
 syncReminder();
 // Reopen a folded stop before the browser follows the anchor.
 for(const root of [stops,$('routePeek')])root.addEventListener('click',e=>{
  const link=e.target.closest('a');
  if(!link||!link.hash.startsWith('#station-')||e.metaKey||e.ctrlKey||e.shiftKey)return;
  $(link.hash.slice(1))?.querySelector('.city-toggle[aria-expanded=false]')?.click();
 });
 function invalidField(){
  return $('setup').querySelector('[aria-invalid=true]');
 }
 const correction=$('fixSetting');
 const showCorrection=()=>{correction.hidden=!invalidField()};
 new MutationObserver(showCorrection).observe($('setup'),{subtree:true,childList:true,attributes:true,attributeFilter:['aria-invalid']});
 correction.onclick=()=>{
  const field=invalidField();
  if(!field)return;
  const panel=field.closest('details');
  if(panel)panel.open=true;
  field.closest('.city')?.querySelector('.city-toggle[aria-expanded=false]')?.click();
  field.focus({preventScroll:true});
  field.scrollIntoView({block:'center'});
 };
 function showCosts(){
  const v=result.plans[selected].v;
  const money=value=>'¥'+value.toLocaleString('zh-CN',{maximumFractionDigits:2});
  const limit=result.config.budget;
  $('planCount').textContent=result.plans.length+' 个';
  const jumps=$('timelineNav');
  jumps.replaceChildren(...planStops(v).map(([city,stay,day,href])=>{
   const a=document.createElement('a');
   a.href=href;
   a.textContent=city+' · '+stay;
   a.setAttribute('aria-label',day+' '+a.textContent);
   return a;
  }));
  jumps.hidden=false;
  $('ticketUsage').hidden=!(Number.isFinite(limit)&&limit>0);
  $('ticketPlan').textContent='方案 '+(selected+1)+' · '+$('costHeading').textContent.replace('（含预留）','');
  $('costHeading').parentElement.setAttribute('aria-label','方案 '+(selected+1));
  $('comparePlans').textContent=result.plans.length>1?'比较方案':'方案详情';
  $('ticketTotal').textContent=money(v.cost);
  if(!$('ticketUsage').hidden){
   const meter=$('budgetMeter');
   meter.max=limit;meter.value=v.cost;
   meter.setAttribute('aria-valuetext',money(v.cost)+'，占预算 '+Math.round(v.cost/limit*100)+'%');
  }
  const pending=v.legs.some(leg=>leg.charges?.pending?.length)||v.stays.some(stay=>stay.cityFares?.unknown);
  const items=[['城际交通',v.air],['住宿',v.lodging],['当地花费',v.expectedLocalSpend],['另付交通与行李',v.extraCost,pending]];
  if(v.lodgingTaxBudget)items.push(['住宿税预留',v.lodgingTaxBudget]);
  const bar=$('costBar'),list=$('costItems');
  const highlights=$('costHighlights');
  bar.replaceChildren();list.replaceChildren();highlights.replaceChildren();
  for(const [label,amount,partial] of items){
   const side=document.createElement('i');
   side.style.flexGrow=amount;
   bar.append(side);
   const row=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');
   dt.textContent=label;
   const price=money(amount);
   dd.textContent=partial?(amount?'已计 '+price:'待核价'):price;
   row.append(dt,dd);list.append(row);
   if(amount>0){
    const highlight=document.createElement('div');
    const name=document.createElement('span'),value=document.createElement('strong');
    name.textContent=label;value.textContent=price;
    highlight.dataset.item=String(list.childElementCount);
    highlight.append(name,value);highlights.append(highlight);
   }
  }
  updateForward();
 }
 window.addEventListener('travel-plan-selected',showCosts);
 window.addEventListener('travel-plan-cleared',()=>{
  $('costDetails').open=false;
  $('ticketUsage').hidden=$('paymentSummary').hidden=true;
  $('planCount').textContent='';
  $('timelineNav').hidden=true;$('timelineNav').replaceChildren();
  updateForward();
  $('costHighlights').replaceChildren();$('paymentSummary').replaceChildren();
  $('costItems').replaceChildren();$('costBar').replaceChildren();
 });
 // Share one status (including its interactive retry actions) between the toolbar and price tab.
 const tools=$('tools'),info=$('toolInfo'),version=$('extensionCompatibility'),companion=$('companionStatus');
 const dock=$('connectionInfo');
 dock.className='extension-state';
 $('pane-ext').prepend($('extConnection'));
 const moveStatus=()=> (tools.open?info:dock).append(version,companion);
 function showConnection(){
  const state=version.dataset.state;
  const labels={compatible:'已连接',updateAvailable:'已连接，可更新',outdated:'需要更新',newer:'已连接，请刷新',missing:'未连接扩展',unknown:'请检查扩展'};
  $('toolLight').dataset.state=$('extConnection').dataset.state=state||'unknown';
  const label=state?(labels[state]||'请检查扩展'):'正在检测扩展…';
  $('connectionLabel').textContent=label+(state==='compatible'&&version.dataset.version?' '+version.dataset.version:'');
  $('openTools').title='报价扩展 · '+label;
  for(const a of tools.querySelectorAll('[download]')){
   const source=document.querySelector('#pane-ext a[download][href^="'+a.getAttribute('href').split('?')[0]+'"]');
   if(source)a.href=source.href;
  }
 }
 new MutationObserver(showConnection).observe(version,{attributes:true,attributeFilter:['data-state','data-version']});
 $('openTools').onclick=()=>{tools.showModal();moveStatus();showConnection();};
 tools.addEventListener('close',moveStatus);
 tools.addEventListener('click',e=>{
  if(e.target!==tools)return;
  const r=tools.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)tools.close();
 });
 $('checkTools').onclick=async e=>{
  const button=e.currentTarget;
  button.disabled=true;button.textContent='检测中…';
  try{await handshakeExtension();}
  finally{button.disabled=false;button.textContent='检测连接';}
 };
 moveStatus();showConnection();updateTicket();updateForward();
})();
