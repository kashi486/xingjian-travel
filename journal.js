'use strict';
// The ticket projects the existing planner fields. It holds no independent trip state.
(() => {
 const nav = [...document.querySelectorAll('[data-nav]')], forward=$('nextStep'), stops=$('tripStops');
 const date = value => {
  const [,m,d] = (value || '').split('-');
  return m && d ? Number(m)+'月'+Number(d)+'日' : '待定';
 };
 const nights = (start,end) => (Date.parse(end)-Date.parse(start))/86400000;
 function updateTicket(){
  const start=$('start').value,end=$('end').value,home=$('homeName').value||'出发地';
  const days=nights(start,end),amount=$('budget').valueAsNumber;
  $('tripBudget').textContent=amount>0?'¥'+amount.toLocaleString('zh-CN'):'待定';
  $('tripSpan').textContent=days>=0?(days+1)+' 天 '+days+' 晚':'日期待定';
  const points=[[home,'出发',date(start)],...[...$('cityRules').querySelectorAll('.city')].map((row,i)=>{
   row.id='station-'+(i+1);
   const field=name=>row.querySelector('[data-field="'+name+'"]').value;
   const arrival=field('arrivalDate'),count=nights(arrival,field('departureDate'));
   return [field('name')||'第 '+(i+1)+' 站',count>=0?count+' 晚':'待定',date(arrival)];
  }),[home,'返回',date(end)]];
  const old=stops.scrollTop;
  stops.replaceChildren(...points.map(([city,duration,day],i)=>{
   const li=document.createElement('li'),link=document.createElement('a');
   link.href=i===0||i===points.length-1?'#step1':'#station-'+i;
   const dot=document.createElement('i'),title=document.createElement('strong'),stay=document.createElement('span'),time=document.createElement('time');
   title.textContent=city;stay.textContent=duration;time.textContent=day;
   link.append(dot,title,stay,time);li.append(link);
   return li;
  }));
  stops.scrollTop=old;
 }
 function updateForward(){
  const current=Math.max(0,nav.findIndex(link=>link.classList.contains('active')));
  const target=current===3?($('plans').childElementCount?'itineraryResult':'step1'):nav[current+1].dataset.nav;
  forward.href='#'+target;
  forward.querySelector('span').textContent={places:'选择景点',step2:'机酒报价',step3:'生成方案',step1:'修改行程',itineraryResult:'查看方案'}[target];
  nav.forEach((item,i)=>i===current?item.setAttribute('aria-current','step'):item.removeAttribute('aria-current'));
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
 // Share one status (including its interactive retry actions) between the toolbar and price tab.
 const tools=$('tools'),info=$('toolInfo'),version=$('extensionCompatibility'),companion=$('companionStatus');
 const dock=document.createElement('div');
 dock.className='extension-state';
 $('pane-ext').prepend(dock);
 const moveStatus=()=> (tools.open?info:dock).append(version,companion);
 function showConnection(){
  $('toolLight').dataset.state=version.dataset.state||'unknown';
  for(const a of tools.querySelectorAll('[download]')){
   const source=document.querySelector('#pane-ext a[download][href^="'+a.getAttribute('href').split('?')[0]+'"]');
   if(source)a.href=source.href;
  }
 }
 new MutationObserver(showConnection).observe(version,{attributes:true,attributeFilter:['data-state']});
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
