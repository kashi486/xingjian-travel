(function(root){
'use strict';
// Embedded from Ctrip's public city directory, retrieved 2026-11-26. See data-sources.txt.
const catalog={"北京":{"code":"bjs","id":"1"},"上海":{"code":"sha","id":"2"},"广州":{"code":"can","id":"32"},"深圳":{"code":"szx","id":"30"},"成都":{"code":"ctu","id":"28"},"杭州":{"code":"hgh","id":"17"},"武汉":{"code":"wuh","id":"477"},"西安":{"code":"sia","id":"10"},"重庆":{"code":"ckg","id":"4"},"青岛":{"code":"tao","id":"7"},"长沙":{"code":"csx","id":"206"},"南京":{"code":"nkg","id":"12"},"厦门":{"code":"xmn","id":"25"},"昆明":{"code":"kmg","id":"34"},"大连":{"code":"dlc","id":"6"},"天津":{"code":"tsn","id":"3"},"郑州":{"code":"cgo","id":"559"},"三亚":{"code":"syx","id":"43"},"济南":{"code":"tna","id":"144"},"福州":{"code":"foc","id":"258"},"阿勒泰":{"code":"aat","id":"175"},"阿克苏":{"code":"aku","id":"173"},"鞍山":{"code":"aog","id":"178"},"安庆":{"code":"aqg","id":"177"},"安顺":{"code":"ava","id":"179"},"阿拉善左旗":{"code":"axf","id":"21269"},"澳门":{"code":"mfm","id":"59"},"阿里":{"code":"ngq","id":"97"},"阿拉善右旗":{"code":"rht","id":"21863"},"阿尔山":{"code":"yie","id":"1658"},"百色":{"code":"aeb","id":"1140"},"包头":{"code":"bav","id":"141"},"毕节":{"code":"bfj","id":"22031"},"北海":{"code":"bhy","id":"189"},"博乐":{"code":"bpl","id":"2548"},"保山":{"code":"bsd","id":"197"},"白城":{"code":"dbc","id":"1116"},"布尔津":{"code":"kji","id":"3326"},"白山":{"code":"nbs","id":"199"},"巴彦淖尔":{"code":"rlk","id":"3887"},"昌都":{"code":"bpx","id":"575"},"承德":{"code":"cde","id":"562"},"常德":{"code":"cgd","id":"201"},"长春":{"code":"cgq","id":"158"},"朝阳":{"code":"chg","id":"211"},"赤峰":{"code":"cif","id":"202"},"长治":{"code":"cih","id":"137"},"沧源":{"code":"cwj","id":"21741"},"常州":{"code":"czx","id":"213"},"池州":{"code":"juh","id":"218"},"潮州":{"code":"swa","id":"215"},"潮汕":{"code":"swa","id":"956"},"大同":{"code":"dat","id":"136"},"达县":{"code":"dax","id":"234"},"达州":{"code":"dax","id":"234"},"稻城":{"code":"dcy","id":"1222"},"丹东":{"code":"ddg","id":"221"},"迪庆":{"code":"dig","id":"93"},"大理":{"code":"dlu","id":"36"},"敦煌":{"code":"dnh","id":"11"},"东营":{"code":"doy","id":"236"},"大庆":{"code":"dqa","id":"231"},"德令哈":{"code":"hxd","id":"2542"},"德宏":{"code":"lum","id":"3997"},"鄂尔多斯":{"code":"dsn","id":"3976"},"额济纳旗":{"code":"ejn","id":"21339"},"恩施":{"code":"enh","id":"245"},"二连浩特":{"code":"erl","id":"7626"},"阜阳":{"code":"fug","id":"257"},"抚远":{"code":"fyj","id":"21943"},"富蕴":{"code":"fyn","id":"255"},"果洛":{"code":"gmq","id":"21862"},"格尔木":{"code":"goq","id":"132"},"广元":{"code":"gys","id":"267"},"固原":{"code":"gyu","id":"321"},"高雄":{"code":"khh","id":"720"},"赣州":{"code":"kow","id":"268"},"贵阳":{"code":"kwe","id":"38"},"桂林":{"code":"kwl","id":"33"},"红原":{"code":"ahj","id":"7835"},"海口":{"code":"hak","id":"42"},"河池":{"code":"hcj","id":"3969"},"邯郸":{"code":"hdg","id":"275"},"黑河":{"code":"hek","id":"281"},"呼和浩特":{"code":"het","id":"103"},"合肥":{"code":"hfe","id":"278"},"淮安":{"code":"hia","id":"577"},"怀化":{"code":"hjj","id":"282"},"海拉尔":{"code":"hld","id":"142"},"哈密":{"code":"hmi","id":"21395"},"衡阳":{"code":"hny","id":"297"},"哈尔滨":{"code":"hrb","id":"5"},"和田":{"code":"htn","id":"294"},"花土沟":{"code":"htt","id":"83679"},"花莲":{"code":"hun","id":"6954"},"霍林郭勒":{"code":"huo","id":"21091"},"惠阳":{"code":"huz","id":"298"},"惠州":{"code":"huz","id":"299"},"汉中":{"code":"hzg","id":"129"},"黄山":{"code":"txn","id":"23"},"呼伦贝尔":{"code":"xrq","id":"4255"},"嘉义":{"code":"cyi","id":"5152"},"景德镇":{"code":"jdz","id":"305"},"加格达奇":{"code":"jgd","id":"1143"},"嘉峪关":{"code":"jgn","id":"326"},"井冈山":{"code":"jgs","id":"307"},"景洪":{"code":"jhg","id":"309"},"金昌":{"code":"jic","id":"1158"},"九江":{"code":"jiu","id":"24"},"晋江":{"code":"jjn","id":"406"},"佳木斯":{"code":"jmu","id":"317"},"济宁":{"code":"jng","id":"318"},"锦州":{"code":"jnz","id":"327"},"建三江":{"code":"jsj","id":"1623"},"鸡西":{"code":"jxa","id":"157"},"九寨沟":{"code":"jzh","id":"91"},"金门":{"code":"knh","id":"7203"},"揭阳":{"code":"swa","id":"956"},"库车":{"code":"kca","id":"329"},"康定":{"code":"kgt","id":"4130"},"喀什":{"code":"khg","id":"21358"},"凯里":{"code":"kjh","id":"333"},"库尔勒":{"code":"krl","id":"330"},"克拉玛依":{"code":"kry","id":"166"},"黎平":{"code":"hzh","id":"3852"},"澜沧":{"code":"jmj","id":"21596"},"连城":{"code":"lcx","id":"348"},"龙岩":{"code":"lcx","id":"348"},"临汾":{"code":"lfq","id":"139"},"兰州":{"code":"lhw","id":"100"},"丽江":{"code":"ljg","id":"37"},"荔波":{"code":"llb","id":"1708"},"吕梁":{"code":"llv","id":"7631"},"临沧":{"code":"lnj","id":"1236"},"陇南":{"code":"lnl","id":"7707"},"六盘水":{"code":"lpf","id":"605"},"拉萨":{"code":"lxa","id":"41"},"洛阳":{"code":"lya","id":"350"},"连云港":{"code":"lyg","id":"353"},"临沂":{"code":"lyi","id":"569"},"柳州":{"code":"lzh","id":"354"},"泸州":{"code":"lzo","id":"355"},"林芝":{"code":"lzy","id":"108"},"芒市":{"code":"lum","id":"3997"},"牡丹江":{"code":"mdg","id":"150"},"马祖":{"code":"mfk","id":"7808"},"绵阳":{"code":"mig","id":"370"},"梅县":{"code":"mxz","id":"3053"},"梅州":{"code":"mxz","id":"3053"},"马公":{"code":"mzg","id":"5383"},"满洲里":{"code":"nzh","id":"1083"},"漠河":{"code":"ohe","id":"155"},"南昌":{"code":"khn","id":"376"},"南竿":{"code":"lzn","id":"91804"},"南充":{"code":"nao","id":"377"},"宁波":{"code":"ngb","id":"375"},"宁蒗":{"code":"nlh","id":"1161"},"南宁":{"code":"nng","id":"380"},"南阳":{"code":"nny","id":"385"},"南通":{"code":"ntg","id":"82"},"澎湖列岛":{"code":"mzg","id":"5383"},"攀枝花":{"code":"pzi","id":"1097"},"普洱":{"code":"sym","id":"3996"},"琼海":{"code":"bar","id":"52"},"秦皇岛":{"code":"bpe","id":"147"},"祁连":{"code":"hbq","id":"20892"},"且末":{"code":"iqm","id":"399"},"庆阳":{"code":"iqn","id":"404"},"黔江":{"code":"jiq","id":"7708"},"泉州":{"code":"jjn","id":"406"},"衢州":{"code":"juz","id":"407"},"齐齐哈尔":{"code":"ndg","id":"149"},"日照":{"code":"riz","id":"1106"},"日喀则":{"code":"rkz","id":"92"},"若羌":{"code":"rqa","id":"21737"},"神农架":{"code":"hpg","id":"657"},"石狮":{"code":"jjn","id":"406"},"莎车":{"code":"qsz","id":"21827"},"沈阳":{"code":"she","id":"451"},"石河子":{"code":"shf","id":"426"},"石家庄":{"code":"sjw","id":"428"},"上饶":{"code":"sqd","id":"411"},"三明":{"code":"sqj","id":"437"},"汕头":{"code":"swa","id":"447"},"十堰":{"code":"wds","id":"452"},"邵阳":{"code":"wgn","id":"1111"},"松原":{"code":"ysq","id":"1303"},"台州":{"code":"hyn","id":"578"},"台中":{"code":"rmq","id":"3849"},"塔城":{"code":"tcg","id":"455"},"腾冲":{"code":"tcz","id":"1819"},"铜仁":{"code":"ten","id":"1227"},"通辽":{"code":"tgo","id":"458"},"天水":{"code":"thq","id":"464"},"吐鲁番":{"code":"tlq","id":"21811"},"通化":{"code":"tnh","id":"456"},"台南":{"code":"tnn","id":"3847"},"台北":{"code":"tpe","id":"617"},"台东":{"code":"ttt","id":"3848"},"唐山":{"code":"tvs","id":"468"},"太原":{"code":"tyn","id":"105"},"泰州":{"code":"yty","id":"579"},"五大连池":{"code":"dtu","id":"473"},"乌兰浩特":{"code":"hlh","id":"484"},"乌兰察布":{"code":"ucb","id":"7518"},"乌鲁木齐":{"code":"urc","id":"39"},"潍坊":{"code":"wef","id":"475"},"威海":{"code":"weh","id":"479"},"文山":{"code":"wnh","id":"20963"},"温州":{"code":"wnz","id":"491"},"乌海":{"code":"wua","id":"1133"},"武夷山":{"code":"wus","id":"26"},"无锡":{"code":"wux","id":"13"},"梧州":{"code":"wuz","id":"492"},"万州":{"code":"wxn","id":"487"},"乌拉特中旗":{"code":"wzq","id":"21184"},"兴义":{"code":"acx","id":"1139"},"香格里拉":{"code":"dig","id":"93"},"夏河":{"code":"gxh","id":"497"},"香港":{"code":"hkg","id":"58"},"西双版纳":{"code":"jhg","id":"35"},"新源":{"code":"nlt","id":"3360"},"咸阳":{"code":"sia","id":"10"},"忻州":{"code":"wut","id":"513"},"信阳":{"code":"xai","id":"510"},"襄阳":{"code":"xfn","id":"496"},"西昌":{"code":"xic","id":"494"},"锡林浩特":{"code":"xil","id":"500"},"西宁":{"code":"xnn","id":"124"},"徐州":{"code":"xuz","id":"512"},"延安":{"code":"eny","id":"110"},"银川":{"code":"inc","id":"99"},"伊春":{"code":"lds","id":"517"},"永州":{"code":"llf","id":"970"},"榆林":{"code":"uyn","id":"527"},"宜宾":{"code":"ybp","id":"514"},"运城":{"code":"ycu","id":"140"},"宜春":{"code":"yic","id":"518"},"宜昌":{"code":"yih","id":"515"},"伊犁":{"code":"yin","id":"529"},"伊宁":{"code":"yin","id":"529"},"义乌":{"code":"yiw","id":"536"},"营口":{"code":"ykh","id":"1300"},"延吉":{"code":"ynj","id":"523"},"烟台":{"code":"ynt","id":"533"},"盐城":{"code":"ynz","id":"1200"},"扬州":{"code":"yty","id":"15"},"玉树":{"code":"yus","id":"21114"},"张家界":{"code":"dyg","id":"27"},"芷江":{"code":"hjj","id":"3229"},"舟山":{"code":"hsn","id":"19"},"扎兰屯":{"code":"nzl","id":"1135"},"遵义茅台":{"code":"wmt","id":"669329"},"张掖":{"code":"yzy","id":"663"},"昭通":{"code":"zat","id":"555"},"湛江":{"code":"zha","id":"547"},"中卫":{"code":"zhy","id":"556"},"张家口":{"code":"zqz","id":"550"},"珠海":{"code":"zuh","id":"31"},"遵义":{"code":"zyi","id":"558"}};
const world=typeof module==='object'&&module.exports?require('./international.js'):root.TravelWorld;
for(const [name,c] of Object.entries(world.cities)){
 if(!c.manualOnly&&c.code&&c.cityId&&c.countryId)catalog[name]={code:c.code,id:c.cityId,countryId:c.countryId};
}
function city(name){
 const area=world.city(name);
 if(area&&(area.manualOnly||!area.code||!area.cityId||!area.countryId))return null;
 const raw=String(name||'').trim(),key=Object.hasOwn(catalog,raw)?raw:raw.replace(/市$/,'');
 return Object.hasOwn(catalog,key)?catalog[key]:null;
}
const DAY=86400000;
const shift=(d,n)=>new Date(Date.parse(d)+n*DAY).toISOString().slice(0,10);
const delta=(from,to)=>(Date.parse(to)-Date.parse(from))/DAY;
function date(value){if(!/^\d{4}-\d\d-\d\d$/.test(value)||!Number.isFinite(Date.parse(value+'T00:00:00Z'))||new Date(value+'T00:00:00Z').toISOString().slice(0,10)!==value)throw Error('查询日期无效，请补齐真实日期');return value;}
function checkTask(t){
 if(!t||!['flight','hotel'].includes(t.type))throw Error('不支持的查询类型');
 if(t.type==='flight'){
  const a=city(t.fromName),b=city(t.toName);
  if(!a||!b||t.fromCode!==a.code||t.toCode!==b.code||a.code===b.code)throw Error('航班城市与查询代码不匹配');
  if(![t.from,t.to].every(x=>typeof x==='string'&&x.length>0&&x.length<80))throw Error('查询城市标识无效');
  let bounds={};
  if(t.flightWindow){
   const {earliest,latest}=t.flightWindow;
   if(!Number.isInteger(earliest)||!Number.isInteger(latest)||earliest<0||earliest>1440||latest<0||latest>1440)throw Error('航班查询时段无效');
   bounds={flightWindow:{earliest,latest}};
  }
  const foreign=a.countryId||b.countryId;
  const local={};
  date(t.date);
  if(foreign){
   if(t.arrivalDate!=null&&t.returnBy!=null)throw Error('请分别指定到达日期或最晚回家日期');
   if(t.arrivalDate!=null){
    local.arrivalDate=date(t.arrivalDate);
    const gap=delta(t.date,local.arrivalDate);
    if(gap< -1||gap>2)throw Error('境外航班日期衔接不一致，请核对起飞地和目的地的当地日期（前一日至后两日）。');
   }
   if(t.returnBy!=null){
    local.returnBy=date(t.returnBy);
    if(delta(t.date,local.returnBy)< -1)throw Error('返程起飞日期过晚，请核对最晚回家日期。');
   }
   // The extension independently rebuilds these tables from the verified cities
   // and local calendar. No caller-provided offset can override the time zone.
   local.international=true;
   local.fromZone=world.zone(t.fromName);local.toZone=world.zone(t.toName);
   for(const side of ['from','to']){
    const aliases=world.city(t[side+'Name'])?.aliases;
    if(Array.isArray(aliases))local[side+'Aliases']=aliases.filter(x=>typeof x==='string'&&x.trim());
   }
   local.departureClock=world.clockRanges(t.fromName,Date.parse(t.date));
   local.arrivalClocks={};
   for(const n of [-1,0,1,2]){
    const d=shift(t.date,n);
    if(local.arrivalDate&&local.arrivalDate!==d||local.returnBy&&d>local.returnBy)continue;
    local.arrivalClocks[d]=world.clockRanges(t.toName,Date.parse(d));
   }
  }
  return {...bounds,...local,type:'flight',from:t.from,to:t.to,fromName:t.fromName,toName:t.toName,fromCode:a.code,toCode:b.code,date:date(t.date),url:`https://flights.ctrip.com/online/list/oneway-${a.code}-${b.code}?depdate=${t.date}`};
 }
 const c=city(t.cityName);if(!c||c.id!==String(t.cityId))throw Error('酒店城市与查询标识不匹配');
 date(t.checkIn);date(t.checkOut);if(t.checkOut<=t.checkIn)throw Error('酒店退房日期必须晚于入住日期');
 const url=new URL('https://hotels.ctrip.com/hotels/list');
 for(const [k,v] of Object.entries({flexType:'1',cityId:c.id,provinceId:'0',districtId:'0',countryId:c.countryId||'1',checkin:t.checkIn,checkout:t.checkOut}))url.searchParams.set(k,v);
 return {...(c.countryId?{international:true,countryId:c.countryId}:{}),type:'hotel',city:t.city,cityName:t.cityName,cityId:c.id,checkIn:t.checkIn,checkOut:t.checkOut,url:url.href};
}
function build({home,start,end,stations,includeFlex=false,flexNights=false}){
 date(start);date(end);if(end<start)throw Error('假期结束日期不能早于开始日期');
 if(!stations?.length||stations.length>8)throw Error('请选择1至8个目的地');
 const all=[home,...stations];
 const missing=all.filter(x=>!city(x.name));if(missing.length)throw Error('暂不支持这些城市的携程自动定位：'+missing.map(x=>x.name||'未选择城市').join('、')+'。可手动录入实际报价或更换城市，不会替换为附近机场。');
 if(new Set(all.map(x=>city(x.name).id)).size!==all.length)throw Error('城市不能重复');
 stations.forEach((s,i)=>{
  date(s.arrivalDate);date(s.departureDate);
  if(s.departureDate<=s.arrivalDate)throw Error('目的地离开日期必须晚于当地到达日期');
  if(s.arrivalDate<shift(start,-1)||s.departureDate>shift(end,1))throw Error('目的地日期超出假期范围，请检查当地日期。');
  if(!world.city(s.name)&&!world.city(all[i].name)){
   if(i&&stations[i-1].departureDate!==s.arrivalDate)throw Error('相邻城市日期衔接不一致：国内航段上一站离开日必须等于下一站到达日（当天飞当天到）');
   if(!i&&s.arrivalDate<start)throw Error('首站到达日期早于假期开始日期');
  }
 });
 const order=[home,...stations,home],tasks=[];
 for(let i=0;i<order.length-1;i++){
  const a=order[i],b=order[i+1],foreign=world.city(a.name)||world.city(b.name);
  const departure=i?a.departureDate:foreign?start:b.arrivalDate;
  if(!foreign&&b===home&&departure>end)throw Error('返程起飞日期不能晚于最晚回家日期。');
  tasks.push(checkTask({type:'flight',from:a.id,to:b.id,fromName:a.name,toName:b.name,
   fromCode:city(a.name).code,toCode:city(b.name).code,date:departure,
   ...(b===home?{returnBy:end}:{arrivalDate:b.arrivalDate})}));
  if(i<stations.length){const s=stations[i];tasks.push(checkTask({type:'hotel',city:s.id,cityName:s.name,cityId:city(s.name).id,checkIn:s.arrivalDate,checkOut:s.departureDate}));}
 }
 if(!includeFlex)return {tasks};
 return expandDates(tasks,stations,start,end,flexNights);
}
// A date option is a complete chain of flight and hotel task indexes.
// Adjacent cities keep their local overnight / date-line gap. Different chains
// can share an identical query, but never an isolated price for another date.
function expandDates(base,stations,start,end,flexNights){
 const shifts=stations.map(s=>s.flex??0);
 if(shifts.some(v=>!Number.isInteger(v)||v<0||v>7))throw Error('请检查各站可推迟天数（0 至 7 天）。');
 const route=stations.map(s=>s.id),tasks=[],dateOptions=[],indexes=new Map();
 const lengths=stations.map(s=>delta(s.arrivalDate,s.departureDate));
 const last=base.at(-1),maxReturn=Math.max(0,delta(last.date,end));
 const offsets=[],changes=[];
 // Each flight shifts by exactly the same amount as its arrival. Each hotel
 // shifts with its inbound flight and checks out on the next flight date.
 function index(i,offset,change=0){
  const k=i+'/'+offset+'/'+change;
  if(!indexes.has(k)){
   const t=base[i];
   const moved=t.type==='flight'?
     {...t,date:shift(t.date,offset),...(t.arrivalDate?{arrivalDate:shift(t.arrivalDate,offset)}:{})}:
     {...t,checkIn:shift(t.checkIn,offset),checkOut:shift(t.checkOut,offset+change)};
   indexes.set(k,tasks.length);
   tasks.push(checkTask(moved));
  }
  return indexes.get(k);
 }
 function visit(i,offset){
  if(i===stations.length){
   if(offset>maxReturn)return;
   const taskIndexes=[],nights={},arrivalDates={};
   for(let j=0;j<route.length;j++){
    const flight=index(2*j,offsets[j]),hotel=index(2*j+1,offsets[j],changes[j]);
    taskIndexes.push(flight,hotel);
    nights[route[j]]=lengths[j]+changes[j];
    arrivalDates[route[j]]=tasks[hotel].checkIn;
   }
   taskIndexes.push(index(base.length-1,offset));
   dateOptions.push({route,nights,arrivalDates,offset:delta(start,tasks[taskIndexes[0]].date),taskIndexes});
   return;
  }
  if(offset<0||offset>shifts[i])return;
  offsets[i]=offset;
  for(const change of flexNights?[0,-1,1]:[0]){
   if(lengths[i]+change<1||lengths[i]+change>14)continue;
   changes[i]=change;
   visit(i+1,offset+change);
  }
 }
 for(let d=0;d<=shifts[0]&&shift(base[0].date,d)<=end;d++)visit(0,d);
 if(!dateOptions.length)throw Error('假期内没有可用日期组合，请检查各站住宿范围（1 至 14 晚）。');
 return {tasks,dateOptions};
}
function readerTask(value){
 const u=new URL(value);if(u.protocol!=='https:')return null;
 const named=code=>Object.entries(catalog).find(([,v])=>v.code===code)?.[0];
 const route=u.pathname.match(/^\/online\/list\/oneway-([a-z]+)-([a-z]+)$/);
 if(u.hostname==='flights.ctrip.com'&&route){const a=named(route[1]),b=named(route[2]);return checkTask({type:'flight',from:'reader-from',to:'reader-to',fromName:a,toName:b,fromCode:route[1],toCode:route[2],date:u.searchParams.get('depdate')});}
 if(u.hostname==='hotels.ctrip.com'&&u.pathname==='/hotels/list'){const name=Object.entries(catalog).find(([,v])=>v.id===u.searchParams.get('cityId'))?.[0];return checkTask({type:'hotel',city:'reader-city',cityName:name,cityId:u.searchParams.get('cityId'),checkIn:u.searchParams.get('checkin'),checkOut:u.searchParams.get('checkout')});}return null;
}
const api={city,date,checkTask,build,readerTask};if(typeof module==='object'&&module.exports)module.exports=api;else root.TravelQuery=api;
})(globalThis);
