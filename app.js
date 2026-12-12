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
function regionFields(c,home=false){
 const found=TravelRegions.find(c.name),province=found?.province||c.province||'',name=found?.city||c.name||'',locked=cityLocked(c.id);
 const optionsFor=list=>Object.keys(list).map(p=>`<option value="${esc(p)}" ${p===province?'selected':''}>${esc(p)}</option>`).join('');
 const provinces='<optgroup label="境外">'+optionsFor(TravelRegions.overseas)+'</optgroup><optgroup label="中国大陆">'+optionsFor(TravelRegions.data)+'</optgroup>';
 const names=TravelRegions.cities(province);let cities=names.map(n=>`<option value="${esc(locked&&n===name?c.name:n)}" ${n===name?'selected':''}>${esc(n)}</option>`).join('');
 if(name&&!names.includes(name))cities+=`<option value="${esc(name)}" selected>${esc(name)}（快照城市）</option>`;
 return `<label>省份 / 国家<select ${home?'id="homeProvince"':`data-region="${esc(c.id)}"`} ${locked?'disabled data-locked="true"':''}><option value="">请选择省份或国家</option>${provinces}</select></label><label>城市<select ${home?'id="homeCity"':`data-city="${esc(c.id)}" data-field="name"`} ${locked?'disabled data-locked="true"':''}><option value="" ${!name?'selected':''}>请选择城市</option>${cities}</select></label>`;
}
function homeRegion(province=''){$('homeRegion').innerHTML=regionFields({id:$('home').value,name:$('homeName').value,province},true);}
function isInternational(){
 return !!TravelWorld.city($('homeName').value)||TravelWorld.international(stations);
}
function worldHint(){
 const abroad=isInternational(),hint=$('worldHint');
 hint.hidden=!abroad;
 if(abroad)hint.textContent='日本比北京快 1 小时。起降、住宿和景点开放时间按当地时间显示，航程按时差换算。预算与报价均为人民币，住宿税可能另付。';
 if(snapshot.mode==='demo'){
  $('modeBadge').textContent=abroad?'日本行程 · 等待实际报价':'合成数据演示';
  $('source').textContent=abroad?'未使用示例价格。请在第 3 步查询机酒或录入实际报价。':'来源：'+snapshot.source+' ｜采集时间：'+snapshot.capturedAt+' ｜币种：'+snapshot.currency;
 }
 if(abroad&&snapshot.mode==='demo'&&window.showSourceTab&&$('pane-demo')?.hidden===false)window.showSourceTab('ext');
}
function startJapan(){
 if(busy||extBusy||autoQuoteGate?.state==='paused')return;
 if((snapshot.mode!=='demo'||$('visitRows').children.length)&&
    !confirm('将重新填写北京、东京和大阪的日期与城市，并清空当前选点。已保存的报价仍可恢复。继续吗？'))return;
 const today=TravelWorld.localStamp('北京').toISOString().slice(0,10);
 const start=$('start').value>today?$('start').value:addDays(today,30);
 const cities=TravelWorld.markCities([{id:'HOME',name:'北京',x:12,y:16},{id:'A',name:'东京',x:83,y:51},{id:'B',name:'大阪',x:66,y:70}]);
 $('start').value=start;$('end').value=addDays(start,6);
 $('includeFlex').checked=false;$('priceSource').value='auto';
 Picker.reset();savedAutomaticPricing=null;
 snapshot={schema:1,mode:'imported',manual:true,source:'日本双城 · 等待实际报价',currency:'CNY',timezone:'city-local',capturedAt:new Date().toISOString(),cities,flights:[],hotels:[],hotelStays:[],activities:[]};
 setup();
 stations.forEach((t,i)=>{t.arrivalDate=addDays(start,i*3);t.departureDate=addDays(start,(i+1)*3);t.flex=0});
 rules();invalidate();quoteOptions();$('qTo').value='A';$('modeBadge').textContent='日本双城 · 等待实际报价';
 $('extStatus').textContent='已列出三段机票和两站住宿，确认日期后点击查询。';
 $('status').textContent='日本双城路线已填入。请先选景点，再查询机票和酒店。';
 $('qMessage').textContent='使用人民币含税总额，起飞与到达时刻分别按两地当地时间填写。';
 window.showSourceTab('ext');
}
$('japanRoute').onclick=startJapan;
function localFlightText(leg){
 if(!leg.departureZone)return esc(leg.departure)+' 起飞 · '+esc(leg.arrival)+' 落地';
 const zone=z=>z==='Asia/Tokyo'?'日本时间':'北京时间';
 const info=leg.provenance?.evidence;
 const airports=info?.originAirport&&info?.destinationAirport?esc(info.originAirport)+' → '+esc(info.destinationAirport)+'<br>':'';
 return airports+esc(leg.departure)+' '+zone(leg.departureZone)+' 起飞<br>'+esc(leg.arrival)+' '+zone(leg.arrivalZone)+' 落地 · 航程 '+spanText(leg.flightMinutes);
}
function rules(){
 worldHint();
 $('cityRules').innerHTML=stations.map((c,i)=>`<div class="city"><div class="title"><b>第 ${i+1} 站</b><button class="remove-city" data-remove="${esc(c.id)}" ${stations.length<=1?'disabled':''}>删除</button></div><div class="two region-select">${regionFields(c)}</div><div class="two"><label>到达<input data-city="${esc(c.id)}" data-field="arrivalDate" type="date" value="${c.arrivalDate}"></label><label>离开<input data-city="${esc(c.id)}" data-field="departureDate" type="date" value="${c.departureDate}"></label><label>当地花费 (元)<input data-city="${esc(c.id)}" data-field="expectedLocalSpend" type="number" min="0" step="0.01" value="${esc(c.expectedLocalSpend??TravelGA.legacyLocalSpend(snapshot,c.id))}"></label><label>本站预算 (元)<input data-city="${esc(c.id)}" data-field="budget" type="number" min="0.01" step="0.01" value="${esc(c.budget)}"></label><label>可推迟 (天)<input data-city="${esc(c.id)}" data-field="flex" type="number" min="0" max="7" value="${c.flex}"></label></div><div class="three"><label>住几晚<input value="${Math.max(0,(Date.parse(c.departureDate)-Date.parse(c.arrivalDate))/86400000)||0}" readonly></label><label>最少可用 (小时)<input data-city="${esc(c.id)}" data-field="play" type="number" min="0" value="${c.play}"></label></div></div>`).join('');
 $('addCity').disabled=stations.length>=8;window.dispatchEvent(new Event('travel-config-change'));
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
function invalidate(){if(busy)return;window.dispatchEvent(new Event('travel-plan-cleared'));clearEstimateBadge();$('viewResult').hidden=true;cancelAnimationFrame(animation);result=null;$('plans').replaceChildren();$('timeline').className='empty';$('timeline').textContent='输入已更新，请重新搜索。';for(const id of ['cost','transport','budgetPressure','commute','play','fatigue'])$(id).textContent='—';$('animate').disabled=$('download').disabled=true;$('evaluation').textContent='尚未运行';$('progress').value=0;drawMap();drawCharts();}
function config(){collect();let c={home:$('home').value,start:$('start').value,end:$('end').value,mode:$('mode').value,cities:{},flex:Math.max(...stations.map(s=>s.flex))};for(const key of ['budget','leave','arrive','rest','connections','ground','buffer','population','generations','seed'])c[key]=Number($(key).value);for(const st of stations){const nights=(Date.parse(st.departureDate)-Date.parse(st.arrivalDate))/86400000;c.cities[st.id]={...st,min:nights,max:nights};}return travelPreferences(c);}
function canvas(id){const el=$(id),w=el.clientWidth,h=Number(el.dataset.logicalHeight||el.getAttribute('height')),dpr=devicePixelRatio||1;el.dataset.logicalHeight=String(h);el.style.height=h+'px';el.width=Math.round(w*dpr);el.height=Math.round(h*dpr);const ctx=el.getContext('2d');ctx.scale(dpr,dpr);ctx.clearRect(0,0,w,h);return {ctx,w,h};}
function drawMap(position=null){const {ctx,w,h}=canvas('map'),cities=(result?.pricing||snapshot).cities.filter(c=>c.id===$('home').value||stations.some(s=>s.id===c.id));const xs=cities.map(c=>c.x),ys=cities.map(c=>c.y);const minx=Math.min(...xs),miny=Math.min(...ys),sx=Math.max(...xs)-minx||1,sy=Math.max(...ys)-miny||1;const xy=c=>[45+(c.x-minx)/sx*(w-90),40+(c.y-miny)/sy*(h-80)],lookup=Object.fromEntries(cities.map(c=>[c.id,c]));let nodes=[];
 if(result&&result.plans.length){const p=result.plans[selected];nodes=[result.config.home,...p.g.route,result.config.home].map(id=>lookup[id]);ctx.strokeStyle='#668a70';ctx.lineWidth=2;ctx.beginPath();nodes.forEach((c,i)=>{const [x,y]=xy(c);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.stroke();}
 for(const c of cities){const [x,y]=xy(c);ctx.fillStyle=c.id===$('home').value?'#b3834a':'#386952';ctx.beginPath();ctx.arc(x,y,6,0,7);ctx.fill();ctx.font='12px sans-serif';ctx.fillText(c.name,x+10,y-10);}
 if(position!==null&&nodes.length){const index=Math.min(Math.floor(position),nodes.length-2),t=position-index;const a=xy(nodes[index]),b=xy(nodes[index+1]);ctx.fillStyle='#e08e41';ctx.beginPath();ctx.arc(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,6,0,7);ctx.fill();}
}
function drawCharts(){for(const id of ['curve','pareto']){const {ctx,w,h}=canvas(id);ctx.strokeStyle='#dce4d8';ctx.beginPath();ctx.moveTo(55,15);ctx.lineTo(55,h-35);ctx.lineTo(w-15,h-35);ctx.stroke();ctx.font='11px sans-serif';ctx.fillStyle='#7b8c7a';ctx.fillText(id==='curve'?'费用 / 元':'交通耗时 / 小时',8,12);ctx.fillText(id==='curve'?'迭代代数':'费用 / 元',w-80,h-8);if(!result||!result.plans.length)continue;
 const data=id==='curve'?result.history.filter(p=>p.best!==null).map(p=>[p.generation,p.best]):result.plans.map(p=>[p.v.cost,p.v.transport]);if(!data.length)continue;
 const minx=id==='curve'?0:Math.min(...data.map(p=>p[0])),maxx=Math.max(...data.map(p=>p[0]),minx+1),miny=Math.min(...data.map(p=>p[1])),maxy=Math.max(...data.map(p=>p[1]),miny+1);const point=p=>[55+(p[0]-minx)/(maxx-minx)*(w-80),h-40-(p[1]-miny)/(maxy-miny)*(h-65)];
 ctx.fillText(miny.toFixed(0),4,h-36);ctx.fillText(maxy.toFixed(0),4,30);ctx.fillText(minx.toFixed(0),55,h-17);ctx.fillText(maxx.toFixed(0),w-45,h-17);
 if(id==='curve'){ctx.strokeStyle='#487d5d';ctx.lineWidth=2;ctx.beginPath();data.forEach((p,i)=>{const [x,y]=point(p);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.stroke();}else data.forEach((p,i)=>{const [x,y]=point(p);ctx.fillStyle=i===selected?'#be8445':'#90ad89';ctx.beginPath();ctx.arc(x,y,i===selected?7:4,0,7);ctx.fill();});}}
function revealResult(){const section=$('itineraryResult');$('resultHeading').focus({preventScroll:true});section.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});}
$('viewResult').onclick=revealResult;
const percent=value=>(value*100).toFixed(1)+'%';
const hours=value=>Number.isFinite(value)?value.toFixed(1)+' h':'—';
function tradeoffLabels(plans){
 const labels=new Map(),five=Boolean(result?.objectives);
 const axes=five?[['cost','总费用最低',1],['transport','交通最快',1],['commute','通勤最短',1],['play','净游玩最长',-1],['fatigue','最轻松',1]]:[['cost','总费用最低',1],['transport','交通最快',1],['maxBudgetUtilization','预算最均衡',1]];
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
function choose(i){cancelAnimationFrame(animation);selected=i;const pricing=result.pricing||snapshot, estimate=pricing.estimated?'估算':'';if(estimate && !pricing.checkoutReference && !pricing.internationalFare && $('modeBadge').textContent!=='截图起价估算'){$('modeBadge').dataset.previous=$('modeBadge').textContent;$('source').dataset.previous=$('source').textContent;$('modeBadge').textContent='截图起价估算';$('source').textContent='费用依据：携程航班展示起价、酒店每晚展示起价 × 晚数。库存和最终支付价待核对。';}const p=result.plans[i],v=p.v;$('cost').textContent=estimate+'¥ '+v.cost.toLocaleString();$('transport').textContent=v.transport.toFixed(1)+' h';$('budgetPressure').textContent=percent(v.maxBudgetUtilization);$('commute').textContent=v.commuteKnown?spanText(v.commute*60):'未知';
 $('playLabel').textContent=v.commuteKnown?'计划净游玩时间':'可用时段上限';
 $('play').nextElementSibling.textContent=v.commuteKnown?'仅计安排好的景点停留':'未选景点，尚未扣除市内通勤';
 $('commute').nextElementSibling.textContent=!v.commuteKnown?'选择景点后计算':result.config.routing.mode==='transit'?(result.config.routing.source==='manual'?'手填公交时间':'高德公交 / 地铁'):result.config.routing.source!=='offline'?(result.config.routing.source==='AMap'?'高德路网 · ':'OSRM 路网 · ')+(result.config.routing.mode==='walk'?'步行':'驾车'):'离线直线估算';
 $('play').textContent=v.commuteKnown?spanText(v.visitMinutes):hours(v.availablePlay);$('fatigue').textContent=Number.isFinite(v.fatigue)?v.fatigue.toFixed(1)+' 分':'—';$('timeline').className='';const missing=pricing.mode==='demo'?'未提供（演示数据）':'未提供';let html='';
 v.legs.forEach((leg,k)=>{const names=Object.fromEntries(pricing.cities.map(c=>[c.id,c.name]));html+=`<div class="leg">${esc(names[leg.from])} → ${esc(names[leg.to])}<div class="itinerary-detail flight-identity">航班号：${esc(leg.number?.trim()||missing)}<br>航空公司：${esc(leg.airline?.trim()||missing)}</div>${localFlightText(leg)}<br>离店/出门 ${esc(leg.leave)} → 到店/到家 ${esc(leg.reach)} ｜ ${leg.connections?leg.connections+'次中转':'直飞'} ｜ ¥${leg.price}${leg.provenance?.evidence?.internationalFare?'（含税套餐参考价，行李另核）':leg.provenance?.estimated?'（估算）':pricing.automatic?'（含税总价）':''} ｜ 门到门 ${leg.doorHours.toFixed(1)}h</div>`;if(k<v.stays.length){const s=v.stays[k];html+=`<div class="stay"><b>${esc(s.name)} · ${s.nights}晚</b><div class="sub">${esc(s.checkIn)} 入住 → ${esc(s.checkOut)} 退房 ｜${stayTimes(s)}<div class="itinerary-detail hotel-identity">酒店全名：${esc(s.hotel||missing)}${pricing.mode==='demo'?'（演示名称，非真实酒店）':''}<br>房型：${esc(s.roomType||missing)}</div>整段住宿${s.hotelProvenance?.estimated?estimate:''} ¥${s.hotelPrice}${s.hotelProvenance?.verification==='reconciled_checkout_estimate'?'（整段在线支付；'+(s.hotelProvenance.localTaxPending?'住宿税可能到店另付，未计入':s.hotelProvenance.tax==='included'?'页面已标含税':'税费待核对')+(s.hotelProvenance.accountDiscounts?.length?'；优惠资格待核对：'+esc(s.hotelProvenance.accountDiscounts.join('、')):'')+'）':estimate&&s.hotelProvenance?.unitPrice!=null&&s.hotelProvenance.priceUnit!=='stay_total'?'（每晚 ¥'+esc(s.hotelProvenance.unitPrice)+' × '+s.nights+' 晚）':pricing.automatic?'（含税总价）':''} ｜预计当地支出 ¥${s.expectedLocalSpend}<br>本站合计 ¥${s.stationCost}（含到站机票 ¥${s.inboundAirfare}） / 预算上限 ¥${s.budget} · 占用 ${percent(s.budgetUtilization)}</div>${scheduleHTML(s)}</div>`;}});
 html+=`<p class="sub">${estimate}费用拆分：航班 ¥${v.air} ＋ 酒店 ¥${v.lodging} ＋ 预计当地支出 ¥${v.expectedLocalSpend} ＝ ¥${v.cost}。末站返程机票 ¥${v.legs.at(-1).price} 已计入全程机票。${pricing.internationalFare?'机票取展开后的含税套餐价。请另核托运行李、住宿税与优惠资格。':pricing.checkoutReference?'待核对的住宿费用已随各站金额标出，库存以预订时为准。':estimate?'机票税费、逐晚房价及库存待核对。':''}</p>`;
 $('timeline').innerHTML=html;
 const labels=result.config.mode!=='single'?tradeoffLabels(result.plans):new Map();
 showChoices(result,labels,i);
 $('plans').innerHTML=result.plans.map((plan,j)=>{
  const tags=(labels.get(j)||[]).join(' · ');
  return `<button class="plan ${j===i?'active':''}" data-plan="${j}" aria-pressed="${j===i}"><span>方案 ${j+1} · ${esc(plan.g.route.map(id=>pricing.cities.find(c=>c.id===id).name).join(' → '))}${tags?'<br>'+tags:''}</span><span>${estimate}¥${plan.v.cost} / ${plan.v.transport.toFixed(1)}h<br>${Number.isFinite(plan.v.commute)?`通勤 ${plan.v.commute.toFixed(1)}h · 净游玩 ${plan.v.netPlay.toFixed(1)}h · 疲劳 ${plan.v.fatigue.toFixed(1)}`:`通勤未知 · 净游玩待核实 · 疲劳 ${plan.v.fatigue.toFixed(1)}`}</span></button>`;
 }).join('');drawMap();drawCharts();$('animate').disabled=$('download').disabled=false;window.dispatchEvent(new Event('travel-plan-selected'));}
// 生成前检查所有输入：直接指出是哪一站、哪个字段有问题，并标红。
const daysBetween=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000);
function tripProblem(){
 collect();document.querySelectorAll('[aria-invalid="true"]').forEach(e=>e.removeAttribute('aria-invalid'));
 const mark=(...els)=>els.forEach(el=>el&&el.setAttribute('aria-invalid','true'));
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
  if(s.arrivalDate<start){mark(field(s,'arrivalDate'),$('start'));return `${label(s,i)}的到达日期 ${s.arrivalDate} 早于“最早出发” ${start}。请把“最早出发”提前，或推迟这一站。`;}
  if(s.departureDate>end){mark(field(s,'departureDate'),$('end'));return `${label(s,i)}的离开日期 ${s.departureDate} 晚于“最晚回家” ${end}。请把“最晚回家”改到 ${s.departureDate} 或更晚，或把这一站提前。`;}
 }
 // 各站需要首尾相连：出发当天到第一站，上一站离开当天到下一站（可推迟天数内允许错开）。
 if($('routeMode').value!=='free'){
 const order=stations.map((s,i)=>({s,i})).sort((a,b)=>a.s.arrivalDate.localeCompare(b.s.arrivalDate));
 const maxFlex=Math.max(0,...stations.map(s=>s.flex));
 const first=order[0];
 if(first&&daysBetween(start,first.s.arrivalDate)>maxFlex){mark(field(first.s,'arrivalDate'),$('start'));return `${label(first.s,first.i)}的到达日期 ${first.s.arrivalDate} 比“最早出发” ${start} 晚了 ${daysBetween(start,first.s.arrivalDate)} 天，中间没有安排。出发当天就会到达第一站：请把“最早出发”改成 ${first.s.arrivalDate}，或把这一站提前。`;}
 for(let k=1;k<order.length;k++){
  const a=order[k-1],b=order[k],gap=daysBetween(a.s.departureDate,b.s.arrivalDate);
  if(gap>a.s.flex){mark(field(b.s,'arrivalDate'));return `${label(a.s,a.i)}在 ${a.s.departureDate} 离开，${label(b.s,b.i)}却在 ${b.s.arrivalDate} 才到达，中间空了 ${gap} 天。各站需要首尾相连：请把${label(b.s,b.i)}的到达日期改成 ${a.s.departureDate}，或让上一站多住几晚。`;}
  if(-gap>b.s.flex){mark(field(b.s,'arrivalDate'));return `${label(b.s,b.i)}在 ${b.s.arrivalDate} 到达，但${label(a.s,a.i)}要到 ${a.s.departureDate} 才离开，两站时间重叠了。请把${label(b.s,b.i)}的到达日期改成 ${a.s.departureDate}。`;}
 }
 }
 // 高级设置
 const checks=[['leave',0,23,true,'最早几点离开酒店'],['arrive',1,24,true,'最晚几点到达酒店'],['rest',0,24,false,'每晚至少休息'],['ground',0,24,false,'去机场单程'],['buffer',0,24,false,'起飞前提前到'],['population',10,100,true,'种群规模'],['generations',1,150,true,'迭代代数']];
 for(const [id,min,max,int,name] of checks){const v=num(id);if(!Number.isFinite(v)||v<min||v>max||(int&&!Number.isInteger(v)))return advanced($(id),`高级设置里的“${name}”需要是 ${min}–${max} 之间的${int?'整数':'数字'}。`);}
 if(!Number.isFinite(num('seed')))return advanced($('seed'),'高级设置里的“随机种子”需要填写一个数字。');
 return '';
}
for(const type of ['input','change'])document.addEventListener(type,e=>{if(e.target.getAttribute?.('aria-invalid'))e.target.removeAttribute('aria-invalid');},true);
$('run').onclick=async()=>{if(busy)return;clearEstimateBadge();busy=true;const controls=[...document.querySelectorAll('input,select,button')];controls.forEach(e=>e.disabled=true);$('status').className='';$('viewResult').hidden=true;$('status').textContent='正在搜索可行行程…';$('progress').value=0;cancelAnimationFrame(animation);let quoteContext,submitted=false;try{
const problem=tripProblem();if(problem)throw Error(problem);
const version=typeof quoteRevision==='number'?quoteRevision:0;
let pricing,sourceKind;
if(typeof preparePricingRun==='function'){
 quoteContext=inspectPricing();({pricing,source:sourceKind}=preparePricingRun(quoteContext));
}else{if(typeof assertAutoQuotes==='function')assertAutoQuotes();prepareSnapshot();pricing=snapshot;}
const estimates=sourceKind==='estimate',runConfig=config(),start=performance.now();
pricing=Picker.applyBases(withLocations(pricing),runConfig);
if(runConfig.freeRoute&&pricing.automatic)throw Error('自动报价只含指定顺序。自由排序请使用示例或覆盖多条路线的导入快照。');
pricing=await resolveHotelLocations(pricing,runConfig,msg=>$('status').textContent=msg);
if(quoteContext)reportPrices(quoteContext,'submitted',sourceKind,pricing);submitted=true;
await Picker.prepare(pricing,runConfig,msg=>$('status').textContent=msg);
$('status').textContent='正在比较机票、酒店与每日安排…';
result=await TravelMOEA.optimize(pricing,runConfig,x=>$('progress').value=x);
if(quoteContext && version!==quoteRevision){submitted=false;quoteContext=inspectPricing();throw Error('输入已更新，请重新生成行程。');}
result.pricing=pricing;result.elapsedMs=performance.now()-start;$('progress').value=1;$('evaluation').textContent=`${result.algorithmLabel?result.algorithmLabel+' · ':''}${result.evaluations} 次评价 · ${result.elapsedMs.toFixed(0)} ms`;if(result.plans.length){$('status').textContent=(runConfig.positionNotice||'')+`找到 ${result.plans.length} 个${runConfig.positionNotice?'机酒参考方案':'可行候选'}。${pricing.internationalFare?'采用携程含税套餐参考价。行李、住宿税及优惠资格待核对。':pricing.checkoutReference?'按携程酒店整段结算参考价计算，最终税费和优惠资格待核对。':estimates?'按携程截图起价估算，税费、附加费及实际房价待核对。':'结果限于当前快照与搜索预算。'}`;choose(0);$('viewResult').hidden=false;revealResult();}else{const diagnostics=result.diagnostics;invalidateResult();$('status').className='error';$('status').textContent='本次搜索未找到可行行程，不代表数学上无解。\n可参考候选失败原因：\n'+diagnostics.join('\n');}}catch(e){if(!submitted&&typeof reportPrices==='function')reportPrices(quoteContext,'blocked','',null,e.message);result=null;invalidateResult();$('status').className='error';$('status').textContent=e.message;}finally{busy=false;controls.forEach(e=>e.disabled=e.dataset.locked==='true');$('animate').disabled=$('download').disabled=!result?.plans.length;}};
function invalidateResult(){result=null;window.dispatchEvent(new Event('travel-plan-cleared'));$('viewResult').hidden=true;$('plans').replaceChildren();$('timeline').className='empty';$('timeline').textContent='没有可展示的可行行程。';for(const id of ['cost','transport','budgetPressure','commute','play','fatigue'])$(id).textContent='—';drawMap();drawCharts();}
$('home').onchange=()=>{const home=snapshot.cities.find(c=>c.id===$('home').value);$('homeName').value=home.name;homeRegion();stations=snapshot.cities.filter(c=>c.id!==home.id).slice(0,2).map((c,i)=>station(c.id,c.name,i));rules();invalidate();};
$('addCity').onclick=()=>{if(busy)return;collect();if(!$('start').value||stations.some(s=>!s.arrivalDate||!s.departureDate)){ $('status').textContent='请先补齐现有日期，再添加城市。';return;}if(stations.length>=8)return;let c;
 if(snapshot.mode==='imported'&&!snapshot.manual){const available=snapshot.cities.filter(c=>c.id!==$('home').value&&!stations.some(s=>s.id===c.id));if(!available.length){$('status').textContent='快照中没有其他城市，请先导入包含新城市报价的数据。';return;}c=available[0];}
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
document.querySelector('aside').addEventListener('change',()=>{if(!busy){invalidate();$('status').textContent='设置已更新，请重新搜索。';}});
$('plans').onclick=e=>{const b=e.target.closest('[data-plan]');if(b)choose(Number(b.dataset.plan));};
$('animate').onclick=()=>{cancelAnimationFrame(animation);const begin=performance.now(),segments=result.plans[selected].g.route.length+1;function tick(t){const p=Math.min((t-begin)/1500,segments-.00001);drawMap(p);if(p<segments-.00001)animation=requestAnimationFrame(tick);}animation=requestAnimationFrame(tick);};
$('demo').onclick=()=>{Picker.reset();if(snapshot.fixture)$('budget').value=14000;snapshot=freshDemo();setup();$('status').textContent='已恢复合成演示数据。';};$('exportData').onclick=()=>download('travel-snapshot-template.json',snapshot);
$('import').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;if(file.size>12000000)throw Error('文件过大，上限12MB');const next=JSON.parse(await file.text());TravelGA.validate(next);snapshot=next;setup();$('status').textContent='已导入快照，请确认日期范围与报价覆盖。';}catch(err){$('status').className='error';$('status').textContent=err.message;}e.target.value='';};
$('loadIntercityExample').onclick=async()=>{
 if(busy||extBusy)return;
 const fixture=exampleTrip($('start').value||new Date().toISOString().slice(0,10));
 const c=fixture.config;
 for(const key of ['start','end','mode','budget','leave','arrive','rest','ground','buffer','connections','population','generations','seed'])$(key).value=c[key];
 Picker.reset();snapshot=fixture.snapshot;setup();stations=[{id:'A',...c.cities.A}];rules();invalidate();
 $('priceSource').value='snapshot';
 await $('run').onclick();
};
$('download').onclick=()=>download('travel-itinerary.json',{snapshotSource:(result.pricing||snapshot).source,capturedAt:(result.pricing||snapshot).capturedAt,estimated:!!result.pricing?.estimated,config:result.config,plan:result.plans[selected],evaluations:result.evaluations,elapsedMs:result.elapsedMs,history:result.history});
window.addEventListener('resize',()=>{drawMap();drawCharts();});setup();
