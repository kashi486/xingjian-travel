(function(root) {
'use strict';
const clean=(v,len=100)=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').trim().slice(0,len):'';
function link(raw) {
  // Official FlyAI redirects are nested, e.g. /multi/webview?url=https://router.feizhu.com/ws/....
  if (typeof raw!=='string'||raw.length>1200)return '';
  try {
    const u=new URL(raw);
    const short=x=>x.origin==='https://router.feizhu.com' && !x.username && !x.password &&
      /^\/ws\/[A-Za-z0-9_-]{1,100}$/.test(x.pathname) && !x.search && !x.hash;
    if(short(u))return u.href;
    if(u.origin==='https://router.feizhu.com' && !u.username && !u.password && !u.hash &&
       u.pathname==='/multi/webview' && [...u.searchParams].length===1 && short(new URL(u.searchParams.get('url'))))return u.href;
  }catch{}
  return '';
}
function amount(row,value) {
  if([row.currency,row.currencyCode,row.priceCurrency].some(s=>s!=null && !/^(CNY|RMB|人民币)$/i.test(String(s))))return null;
  if(typeof value==='string' && value.length>45)return null;
  const raw=typeof value==='number'?String(value):clean(value,45);
  // Never parseFloat a masked hotel rate, range, partial figure or third-party currency.
  if(!/^(?:人民币|￥|¥|CNY|RMB)?\s*[0-9]{1,8}(?:\.\d{1,2})?$/.test(raw))return null;
  const n=Number(raw.replace(/^(?:人民币|￥|¥|CNY|RMB)?\s*/,''));return n>0?n:null;
}
function local(raw) {
  if(typeof raw!=='string'||!/^\d{4}-\d\d-\d\d [0-2]\d:[0-5]\d(?::00)?$/.test(raw))return '';
  const stamp=raw.slice(0,16),date=new Date(stamp.replace(' ','T')+':00Z');
  return Number.isFinite(date.valueOf())&&date.toISOString().slice(0,16).replace('T',' ')===stamp?stamp:'';
}
function sameCity(code,name,knownCode,knownName) {
  const normalize=s=>clean(s).replace(/市$/,'');
  if(knownCode&&code)return clean(code).toUpperCase()===clean(knownCode).toUpperCase();
  return Boolean(normalize(name)) && normalize(name)===normalize(knownName);
}
function flight(t,row) {
  if(!Array.isArray(row?.journeys)||row.journeys.length!==1)return;
  const j=row.journeys[0];
  if(j?.journeyType!=='直达'||!Array.isArray(j.segments)||j.segments.length!==1)return;
  const s=j.segments[0];
  if(!s||s.transportType!=='飞机'||(s.stopInfos!=null&&(!Array.isArray(s.stopInfos)||s.stopInfos.length)))return;
  if(!sameCity(s.depCityCode,s.depCityName,t.fromCode,t.fromName)||!sameCity(s.arrCityCode,s.arrCityName,t.toCode,t.toName))return;
  const departure=local(s.depDateTime),arrival=local(s.arrDateTime),number=clean(s.marketingTransportNo).toUpperCase();
  const d=arrival.slice(0,10),gap=(Date.parse(d)-Date.parse(t.date))/86400000;
  if(!departure||!arrival||departure.slice(0,10)!==t.date||!Number.isFinite(gap)||gap< -1||gap>2||
    (t.arrivalDate&&t.arrivalDate!==d)||(t.returnBy&&d>t.returnBy)||!/[A-Z]/.test(number)||!/^[A-Z0-9]{2}\d{1,5}[A-Z]?$/.test(number))return;
  if(s.seatClassName&&s.seatClassName!=='经济舱')return;
  const price=amount(row,row.ticketPrice);
  const route=[clean(s.depStationName,36),clean(s.arrStationName,36)].filter(Boolean).join(' → ');
  const subtitle=[route,clean(s.seatClassName,18),price==null?'请核实人民币总价':'票面显示价，税费与行李待核'].filter(Boolean).join(' · ');
  return {price,basis:'flight',number,airline:clean(s.marketingTransportName,60),departure,arrival,subtitle,url:link(row.jumpUrl)};
}
function hotel(t,row) {
  const name=clean(row?.name,120);
  if(!name||row.journeys)return;
  const nightly=typeof row.price==='string'&&row.price.match(/^([¥￥]\d{1,8}(?:\.\d{1,2})?)起\/晚$/);
  if(row.marriott===true){
    const city=clean(t.cityName).replace(/市$/,'');
    if(!city||(!name.includes(city)&&!clean(row.address,180).includes(city)))return;
  }
  const price=amount(row,nightly?nightly[1]:row.price);
  const note=price==null?'未披露确切人民币价格，请打开详情核对':nightly?'每晚起价，不能据此推算整段总价':'显示价，需核实是否为每晚价及整段含税金额';
  return {name,price,basis:nightly&&price!==null?'night':'unknown',subtitle:[row.marriott===true?'万豪集团':'',note,clean(row.address,90)].filter(Boolean).join(' · '),url:link(row.detailUrl)};
}
function parse(task,payload) {
  if(typeof payload==='string'){
    if(payload.length>1500000)throw Error('飞猪返回内容太长。');
    try {payload=JSON.parse(payload);}catch{throw Error('请输入飞猪官方 CLI 的 JSON 搜索结果。');}
  }
  if(!['flight','hotel'].includes(task?.type))throw Error('请选择航段或住宿。');
  if(![0,'0'].includes(payload?.status)||!Array.isArray(payload.data?.itemList))throw Error('飞猪返回格式不符或没有可用数据。');
  const trial=payload.trial===true||String(payload.systemMessage||'').includes('体验模式');
  const items=[],seen=new Set();
  for(const row of payload.data.itemList.slice(0,60)) {
    const it=task.type==='flight'?flight(task,row):hotel(task,row);
    if(!it)continue;
    const key=JSON.stringify([it.number,it.departure,it.arrival,it.name,it.subtitle,it.price]);
    if(seen.has(key))continue;
    seen.add(key);items.push(it);
    if(items.length>=6)break;
  }
  const intro=trial?'飞猪体验模式，结果可能不完整。':'';
  const message=intro+(!items.length?'未找到与本次行程匹配的候选。':task.type==='flight'?
    '机票显示价仅供参考。请在飞猪核对税费、行李及可订总价。':
    '请核对所在城市、入住日期、房型及整段支付总额。未披露的价格不会计入行程。');
  return {items,message};
}
async function search(task) {
  if(!root.XingjianBuild?.localCompanion||root.location?.protocol!=='chrome-extension:'||typeof createVisionExtractor!=='function')
    throw Error('请在行间个人版扩展内使用飞猪查询。');
  if(!['flight','hotel'].includes(task?.type))throw Error('请选择航段或住宿。');
  const {type,fromName,toName,date,cityName,checkIn,checkOut}=task;
  const query=type==='flight'?{type,fromName,toName,date}:{type,cityName,checkIn,checkOut};
  const companion=createVisionExtractor();
  if(!companion.paired&&!companion.flyaiPaired)throw Error('请在扩展中配对本机服务。飞猪查询无需登录 ChatGPT。');
  try {return parse(task,await companion.request('/flyai',query));}
  catch(e) {
    if(e.message==='操作不存在。')throw Error('请更新本机伴生服务并安装飞猪查询。');
    throw e;
  }
}
const api=Object.freeze({search,parse});
if(typeof module==='object'&&module.exports)module.exports=api;
else root.TravelFlyai=api;
})(globalThis);
