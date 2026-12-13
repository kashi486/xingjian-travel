/* Public one-way result pages for local price review. Only normalized fields
   leave this function. Never submit forms or access personal/checkout data. */
(function(root,build){
 const api=build();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.TravelQunar=api;
})(globalThis,function(){
 'use strict';
 const date=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
 const city=s=>typeof s==='string'&&s.length<=100&&s.trim()!==''&&!/[\x00-\x1f]/.test(s);
 function link(t){
  if(t?.type==='hotel'&&city(t.cityName)&&date(t.checkIn)&&date(t.checkOut)&&t.checkIn<t.checkOut){
   // Legacy hotel.qunar.com search URLs redirect to the home page without
   // carrying the itinerary over. Avoid pretending those dates are selected.
   return {url:'https://www.qunar.com/',prefilled:false,
    note:'请从去哪儿官网打开 App，搜索'+t.cityName+'，'+t.checkIn+' 入住、'+t.checkOut+' 退房，1 成人 1 间。核对房型、税费和取消条件后录入整段总价。'};
  }
  if(t?.type!=='flight'||!date(t.date)||![t.fromName,t.toName].every(city)||t.fromName===t.toName)throw Error('请核对去哪儿查询城市和日期。');
  const url=new URL('https://m.flight.qunar.com/ncs/page/'+(t.international?'interlist':'flightlist'));
  url.search=new URLSearchParams({depCity:t.fromName,arrCity:t.toName,goDate:t.date,flightType:'oneWay',isTotal:'true',
   adultNum:1,childNum:0,...(t.international?{}:{child:0,baby:0,cabinType:0})});
  return {url:url.href,prefilled:true,note:'请核对去哪儿单程航线、出发日及 1 名成人的含税价。遇到登录或页面变化，可从 App 核对后手动录入。'};
 }
 // Passed alone to chrome.scripting.executeScript, with no outside bindings.
 function read(task){
  const skip=message=>({items:[],message});
  if(task?.type!=='flight')return skip('请在去哪儿 App 或小程序核对整段住宿总价后手动录入。');
  const u=new URL(location.href),q=u.searchParams;
  if(u.origin!=='https://m.flight.qunar.com'||u.username||u.password||u.pathname!=='/ncs/page/'+(task.international?'interlist':'flightlist'))
   return skip('尚未进入去哪儿单程结果页。若需要登录或验证，请自行完成，或直接手动录入。');
  const fields={depCity:task.fromName,arrCity:task.toName,goDate:task.date,flightType:'oneWay',adultNum:'1',childNum:'0'};
  if(!/^\d{4}-\d{2}-\d{2}$/.test(task.date)||!Number.isFinite(Date.parse(task.date))||!task.fromName||!task.toName||
   !Object.entries(fields).every(([k,v])=>q.getAll(k).length===1&&q.get(k)===v)||
   ['child','baby','infantNum'].some(k=>q.getAll(k).some(x=>x!=='0'))||q.getAll('backDate').some(Boolean)||
   ['curr','currency'].some(k=>q.getAll(k).some(x=>x.toUpperCase()!=='CNY')))
   return skip('去哪儿的单程航线、日期、币种或乘机人数与本次查询不一致。');
  const normalize=s=>String(s||'').normalize('NFKC').replace(/\s+/g,' ').trim();
  const visible=e=>e?.getClientRects().length&&!e.closest?.('[hidden],[aria-hidden="true"],del,s,strike,form');
  const top=normalize(document.body?.innerText?.slice(0,850));
  if(/安全验证|人机验证|滑块验证|请完成验证|请先登录|手机号登录|登录后查看/.test(top))return skip('请在去哪儿完成登录或验证，再核对当前页面。');
  const plain=s=>normalize(s).replace(/[\s→—\-⇀↔›>\/·✈\uFE0F]/g,'');
  const variants=(name,aliases=[])=>[name,...aliases].map(s=>plain(s.replace(/[（(][^()（）]+[）)]$/,'').replace(/市$/,''))).filter(Boolean);
  const header=plain(top.slice(0,170));
  if(!variants(task.fromName,task.fromAliases).some(a=>variants(task.toName,task.toAliases).some(b=>['','至','到'].some(join=>header.includes(a+join+b))))||
     /往返|返程|多程/.test(top.slice(0,68)))return skip('可见航线与单程条件无法核对，请在去哪儿确认后手动录入。');
  const selected=[...document.querySelectorAll('[aria-selected="true"],[aria-current="date"],[class*="date"][class*="active"],[class*="date"][class*="selected"]')].filter(visible);
  const dayRE=/(?:^|[^\d])(?:(20\d\d)[年.\/-])?(0?[1-9]|1[012])[月.\/-](0?[1-9]|[12]\d|3[01])(?:日|号|[^\d]|$)/;
  const days=selected.map(e=>normalize(e.innerText).match(dayRE)).filter(Boolean);
  const first=top.slice(0,160).split(/\d{1,2}:\d{2}/)[0],calendar=first.match(dayRE);
  const ambiguous=calendar&&dayRE.test(' '+first.slice(calendar.index+calendar[0].length));
  const d=days.length===1?days[0]:!days.length&&!ambiguous?calendar:null;
  const [year,month,day]=task.date.split('-');
  if(!d||(d[1]&&d[1]!==year)||+d[2]!==+month||+d[3]!==+day)
   return skip('请确认去哪儿当前选中日期是 '+task.date+'。未读取其他日期的价格。');
  const items=[],seen=new Set();
  const ticket=/¥|人民币|\bCNY\b|\bRMB\b|\d\s*元/i;
  const money=/(?:¥|人民币|\bCNY\b|\bRMB\b)\s*((?:\d{1,3}(?:,\d{3})+|\d{1,7})(?:\.\d{1,2})?)(?![\d,.])|(?:^|[^\d.,])((?:\d{1,3}(?:,\d{3})+|\d{1,7})(?:\.\d{1,2})?)\s*元/g;
  const foreign=/[$€£₩฿]|日元|韩元|日圆|円|美元|港元|台币|港币|折合|折算|外币|(?:USD|JPY|HKD|KRW|EUR|GBP|SGD|CAD|NZD)/i;
  function candidate(s){
   if(/[\uE000-\uF8FF]|(?:¥|人民币|CNY|RMB)\s*\d[\d,]*\s+\d(?!\d*[:时分])/i.test(s))return;
   if(!ticket.test(s)||foreign.test(s)||/中转|换乘|经停|转\s*[1-9]|联程|往返|共享航班|已售完|已售罄|\d\s*(?:元\s*)?起|起价|最低|低至|会员专享|新客专享|券后|登录后|儿童价|商务舱|头等舱|仅剩候补/.test(s))return;
   const times=[...s.matchAll(/(?:^|[^0-9])((?:[01]?\d|2[0-3]):[0-5]\d)(?!\d)/g)].map(m=>m[1].padStart(5,'0'));
   const ids=[...s.matchAll(/(?:^|[^A-Za-z0-9])([A-Z][A-Z0-9]|\d[A-Z])\s?(\d{2,4})(?![A-Za-z0-9:.])/g)];
   const amounts=[...s.matchAll(money)];
   if(times.length!==2||ids.length!==1||amounts.length!==1)return;
   const price=Number((amounts[0][1]||amounts[0][2]).replaceAll(',',''));
   if(!Number.isFinite(price)||price<=0||price>999999)return;
   const number=ids[0][1]+ids[0][2];
   const flags=s.match(/(?:\+\s*\d+|[-−]1)\s*(?:天|日)?|次日|翌日|前一天|后天/g)||[];
   if(flags.length>1)return;
   const flag=(flags[0]||'').replace(/\s/g,'').replace(/^([+−-]\d+)[天日]$/,'$1');
   const offset=!flag?0:['次日','翌日','+1'].includes(flag)?1:['后天','+2'].includes(flag)?2:['前一天','-1','−1'].includes(flag)?-1:NaN;
   if(!Number.isInteger(offset))return;
   const arrivalDate=new Date(Date.parse(task.date)+offset*86400000).toISOString().slice(0,10);
   if(task.arrivalDate&&task.arrivalDate!==arrivalDate||task.returnBy&&arrivalDate>task.returnBy||!task.international&&(offset!==0||times[1]<=times[0]))return;
   const dep=task.date+' '+times[0],arr=arrivalDate+' '+times[1];
   const key=[number,dep,arr,price].join('/');
   if(seen.has(key))return;
   const carrier=s.match(/([\u3400-\u9fff]{1,10}航空|[\u3400-\u9fff]{1,4}航)\s*(?=[A-Z0-9]{2}\s?\d{2,4})/);
   const taxed=/含税|含机建燃油/.test(s)&&!/不含|未含|另付|另计|另收|税费待定|仅票价/.test(s);
   seen.add(key);
   const subtitle=['去哪儿列表参考价',taxed?'页面标有含税':'税费待核',/直飞/.test(s)?'直飞':'直飞待核','请核对舱位、行李和结算总价'].join(' · ');
   items.push({price,basis:taxed?'flight':'unknown',number,...carrier?{airline:carrier[1]}:{},departure:dep,arrival:arr,subtitle});
  }
  // Never combine adjacent cards or derive prices from hidden attributes.
  const targets=document.querySelectorAll('li,article,[class*="card" i],[class*="flight" i],[class*="price" i],[class*="fare" i],[role="listitem"]');
  const inspected=new Set();
  for(const el of targets){
   if(items.length>=6||inspected.size>1400)break;
   if(!visible(el)||!ticket.test(normalize(el.innerText)))continue;
   for(let node=el,level=0;node&&node!==document.body&&level<5;node=node.parentElement,level++){
    if(inspected.has(node))break;
    inspected.add(node);
    const s=normalize(node.innerText);
    if(s.length>440)break;
    if((s.match(/\d{1,2}:\d{2}/g)||[]).length>=2){candidate(s);break;}
    if(node.matches?.('li,article,[role="listitem"]'))break;
   }
  }
  return {items,message:items.length?'已读到去哪儿列表候选，请逐条核实直飞、含税价、行李及退改条件后再加入比价。':'没有可核对的单程航班。页面若还在加载，请稍后重试，或在去哪儿核实后手动录入。'};
 }
 return Object.freeze({link,read});
});
