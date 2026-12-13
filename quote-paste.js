/* Only public product descriptions are supported. Raw pasted content is never
   stored, logged or passed to the comparison engine. No price recognition. */
(function(root){
 'use strict';
 const fail=warning=>({warning});
 const privateInfo=/乘机人|旅客|乘客|出行人|入住人|客人|住客|预订人|联系人|联系地址|常用旅客|姓名|手机|电话|邮箱|证件|身份证|护照|订单|预订号|确认号|票号|会员号|验证码|银行卡|支付账号|地址|密码|证号|短信|(?:^|\D)1[3-9]\d[ -]?\d{4}[ -]?\d{4}(?!\d)|@|https?:|passenger|passport|e-?mail|phone|order\s*(?:no|id)|booking\s*(?:id|ref)|guest\s*name|[*＊]{2,}|\d{7,}/i;
 const dates=/(?:^|[^\d])(?:(20\d\d)[年.\/-])?(\d{1,2})[月.\/-](\d{1,2})(?!\d)(?:日|号)?/g;
 const matchDay=(d,m)=>!!d&&(!m[1]||m[1]===d.slice(0,4))&&+m[2]===+d.slice(5,7)&&+m[3]===+d.slice(8,10);
 const mismatch=()=>fail('日期或路线不符，请只粘贴当前行程的产品信息。');
 function parse(task,text){
  if(!task||typeof text!=='string'||!text.trim()||text.length>3000)return fail('请只粘贴一条公开报价的简短描述。');
  const s=text.normalize('NFKC').trim();
  if(privateInfo.test(s)||/(?:\d[ -]?){10,}/.test(s.replace(dates,' ')))return fail('可能含有个人信息，请删除隐私内容后重试。');
  const days=[...s.matchAll(dates)].filter(m=>m[1]||!m[0].includes('.'));
  if(days.length>2)return mismatch();
  if(task.type==='hotel'){
   if(days.some((m,i)=>!matchDay(i?task.checkOut:task.checkIn,m)))return mismatch();
   const pieces=s.split(/[\n|·，,;]+/).map(x=>x.trim().replace(/^(?:酒店名称|酒店名|酒店|房型名称|房型|客房类型)\s*:\s*/,''))
    .filter(x=>/^[\p{L} '\-()]{2,66}$/u.test(x)&&!/早餐|含早|取消|费用|优惠|折扣|退款|税|退改|支付|免费|价格|地址|须知|入住|退房|间夜|不可|可退/.test(x));
   const names=pieces.filter(x=>/(酒店|宾馆|饭店|旅馆|民宿|度假村|公寓|Hotel|Resort)(?:\s*\([^()]+\))?$/i.test(x));
   const rooms=pieces.filter(x=>!/酒店|民宿|旅馆|Hotel|Resort/i.test(x)&&/(?:大床|双床|单人|双人|家庭|豪华|标准|行政|高级|景观|套|Queen|Twin|King|Double|Single).*(?:房|间|Room|Suite)(?:\s*\((?:禁烟|无烟|可吸烟)\))?$/i.test(x));
   if(names.length>1||rooms.length>1||!names.length&&!rooms.length)return fail('请分行粘贴一家酒店的全名和一种房型。');
   return {...names.length?{name:names[0]}:{},...rooms.length?{roomType:rooms[0]}:{}};
  }
  if(task.type!=='flight'||!Number.isFinite(Date.parse(task.date))||/转机|中转|经停|联程|返程|往返|多程|转\s*[1-9]|代码共享/.test(s))return fail('只支持单程直飞，请粘贴单个航班。');
  const route=s.match(/(?:^|\s)([\p{L}]{2,15})\s*(?:→|->|至|-)\s*([\p{L}]{2,15})(?=\s|$)/u);
  if(route&&task.fromName&&task.toName&&(route[1]!==task.fromName||route[2]!==task.toName))return mismatch();
  const flights=[...s.matchAll(/(?:^|[^A-Za-z0-9])([A-Z][A-Z0-9]|\d[A-Z])\s?(\d{2,4})(?![A-Za-z0-9:.])/g)];
  if(flights.length!==1)return fail('请只粘贴一条含航班号的直飞报价。');
  const info={number:flights[0][1]+flights[0][2]};
  const company=s.match(/(?:^|[\s:|])((?:中国)?(?:东方|南方|国际|西部|联合|四川|海南|厦门|深圳|山东|春秋|吉祥|华夏|天津|大韩|韩亚|日本|济州|全日空|国泰|新加坡|亚洲|泰国|阿联酋|土耳其|卡塔尔|马来西亚|法国|英国|美国|达美|澳洲|芬兰|汉莎|长荣|中华)航空(?:公司)?|东航|南航|国航|海航|深航|厦航|川航|吉祥航|春秋航)(?=[\s|]|[A-Z\d]{2}\d|$)/);
  if(company)info.airline=company[1];
  if(days.length&&!matchDay(task.date,days[0]))return mismatch();
  const marks=s.replace(dates,' ').match(/次日|翌日|后天|前一天|[+−-][12](?:天|日|(?=\s|$))/g)||[];
  if(marks.length>1)return mismatch();
  let target=task.date;
  if(marks.length){
   const delta=/^[-−前]/.test(marks[0])?-1:/2|后/.test(marks[0])?2:1;
   target=new Date(Date.parse(task.date)+delta*86400000).toISOString().slice(0,10);
  }else if(days[1]){
   const candidates=[-1,0,1,2].map(i=>new Date(Date.parse(task.date)+i*86400000).toISOString().slice(0,10));
   target=candidates.find(d=>matchDay(d,days[1]));
  }
  if(!target||days[1]&&!matchDay(target,days[1])||!task.international&&target!==task.date||task.returnBy&&target>task.returnBy||
    task.arrivalDate&&target!==task.arrivalDate&&(marks.length||days[1]))return mismatch();
  const times=[...s.matchAll(/(?:^|\D)((?:[01]?\d|2[0-3]):[0-5]\d)(?!\d)/g)].map(m=>m[1].padStart(5,'0'));
  if(!days.length||times.length!==2||task.arrivalDate&&target!==task.arrivalDate||
     !task.international&&times[1]<=times[0]||task.international&&!days[1]&&!marks.length&&!task.arrivalDate)
   return {...info,warning:'请按出发地和抵达地的当地日期、时刻手动填写。'};
  return {...info,departure:task.date+' '+times[0],arrival:target+' '+times[1]};
 }
 const api={parse};
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.TravelQuotePaste=api;
})(globalThis);
