// A flight market can cover several airports. Never use a market, the airline,
// the flight number, the first nearby airport or a city centroid as airport evidence.
(function(root){
'use strict';
const commonJS=typeof module==='object'&&module.exports;
const query=commonJS?require('./query-plan.js'):root.TravelQuery;
const world=commonJS?require('./international.js'):root.TravelWorld;
const {airports,markets}=commonJS?require('./airport-data.js'):root.TravelAirportData;

// Project city codes which need explicit membership beyond the multi-airport directory.
// A list only validates an observed airport. Even a single member is not an automatic pick.
const additional={
 CTU:['CTU','TFU'],SIA:['XIY'],XRQ:['HLD'],BUH:['OTP','BBU'],YMQ:['YUL','YHU'],
 LON:[...markets.LON,'SEN'],PAR:[...markets.PAR,'BVA'],NYC:[...markets.NYC,'EWR'],
 WAS:[...markets.WAS,'BWI'],KUL:['KUL','SZB'],FRA:['FRA','HHN']
};
// Passenger access points from Wikidata P625, CC0, checked 2026-12-13.
// Source of each point: https://www.wikidata.org/wiki/ followed by its Q ID.
// The first entry is a reference station, not a claim about an unknown terminal.
// These points do not include travel inside the terminal or between terminals.
const stations={
 BER:[['12',52.364284,13.508157,'BER 机场 T1–T2 站','Q800759']],
 ZRH:[['',47.450382,8.562367,'Zürich Flughafen 站','Q40700']],
 NRT:[['1',35.765786,140.386347,'成田机场 T1 站','Q906732'],['23',35.772967,140.387639,'成田机场 T2–T3 站','Q841454']],
 HND:[['3',35.544612,139.767988,'羽田机场 T3 站','Q11284112'],['1',35.549083,139.784597,'羽田机场 T1 站','Q5647752'],['2',35.550849,139.78825,'羽田机场 T2 站','Q5647754']],
 KIX:[['1',34.435889,135.243472,'关西机场站','Q844023']],
 ITM:[['',34.7914,135.442,'大阪机场站','Q3968801']],
 PEK:[['3',40.051757,116.60985,'首都机场 T3 站','Q848119'],['2',40.078012,116.587133,'首都机场 T2 站','Q848128']],
 PKX:[['',39.512492,116.410712,'大兴机场站','Q120142108']],
 PVG:[['12',31.1539,121.801,'浦东机场 T1–T2 站','Q1038308']],
 SHA:[['2',31.1969,121.326,'虹桥机场 T2 站','Q997461'],['1',31.1933,121.342,'虹桥机场 T1 站','Q986492']],
 ICN:[['1',37.447383,126.452642,'仁川机场 T1 站','Q54255'],['2',37.46766,126.43415,'仁川机场 T2 站','Q31178924']],
 GMP:[['',37.5625,126.800833,'金浦机场站','Q54263']]
};
// Names on Chinese tickets often omit the city, e.g. “首都国际机场T3”.
// Only exact normalized names in the selected market can match.
const labels={
 PEK:'北京首都国际机场',PKX:'北京大兴国际机场',SHA:'上海虹桥国际机场',PVG:'上海浦东国际机场',
 TSN:'天津滨海国际机场',SJW:'石家庄正定国际机场',TYN:'太原武宿国际机场',SHE:'沈阳桃仙国际机场',DLC:'大连周水子国际机场',HRB:'哈尔滨太平国际机场',CGQ:'长春龙嘉国际机场',
 HGH:'杭州萧山国际机场',NGB:'宁波栎社国际机场',WNZ:'温州龙湾国际机场',NKG:'南京禄口国际机场',WUX:'苏南硕放国际机场',YTY:'扬州泰州国际机场',HFE:'合肥新桥国际机场',XMN:'厦门高崎国际机场',FOC:'福州长乐国际机场',JJN:'泉州晋江国际机场',
 KHN:'南昌昌北国际机场',TNA:'济南遥墙国际机场',TAO:'青岛胶东国际机场',YNT:'烟台蓬莱国际机场',CGO:'郑州新郑国际机场',WUH:'武汉天河国际机场',CSX:'长沙黄花国际机场',
 CAN:'广州白云国际机场',SZX:'深圳宝安国际机场',ZUH:'珠海金湾机场',SWA:'揭阳潮汕国际机场',NNG:'南宁吴圩国际机场',KWL:'桂林两江国际机场',HAK:'海口美兰国际机场',SYX:'三亚凤凰国际机场',
 CKG:'重庆江北国际机场',CTU:'成都双流国际机场',TFU:'成都天府国际机场',KWE:'贵阳龙洞堡国际机场',KMG:'昆明长水国际机场',LJG:'丽江三义国际机场',LXA:'拉萨贡嘎国际机场',
 XIY:'西安咸阳国际机场',LHW:'兰州中川国际机场',XNN:'西宁曹家堡国际机场',INC:'银川河东国际机场',URC:'乌鲁木齐天山国际机场',HLD:'呼伦贝尔海拉尔机场',
 HKG:'香港国际机场',MFM:'澳门国际机场',TPE:'台湾桃园国际机场',TSA:'台北松山机场',KHH:'高雄国际机场',
 HND:'东京羽田机场',NRT:'东京成田国际机场',KIX:'大阪关西国际机场',ITM:'大阪伊丹机场',UKB:'神户机场',CTS:'新千岁机场',OKD:'札幌丘珠机场',FUK:'福冈机场',NGO:'中部国际机场',OKA:'那霸机场',
 ICN:'仁川国际机场',GMP:'金浦国际机场',PUS:'金海国际机场',CJU:'济州国际机场',SIN:'新加坡樟宜机场',BKK:'素万那普机场',DMK:'廊曼国际机场',KUL:'吉隆坡国际机场',SZB:'苏丹阿都阿兹沙机场',HAN:'内排国际机场',SGN:'新山一国际机场',HKT:'普吉国际机场',DPS:'伍拉·赖国际机场',
 DXB:'迪拜国际机场',DWC:'阿勒马克图姆国际机场',DOH:'哈马德国际机场',IST:'伊斯坦布尔机场',SAW:'萨比哈·格克琴国际机场',
 BER:'柏林勃兰登堡机场',ZRH:'苏黎世机场',FRA:'法兰克福机场',HHN:'法兰克福哈恩机场',MUC:'慕尼黑机场',VIE:'维也纳国际机场',AMS:'阿姆斯特丹史基浦机场',
 LHR:'伦敦希思罗机场',LGW:'伦敦盖特威克机场',LCY:'伦敦城市机场',LTN:'伦敦卢顿机场',STN:'伦敦斯坦斯特德机场',SEN:'伦敦绍森德机场',
 CDG:'巴黎戴高乐机场',ORY:'巴黎奥利机场',BVA:'巴黎博韦机场',FCO:'罗马菲乌米奇诺机场',MXP:'米兰马尔彭萨机场',
 JFK:'纽约肯尼迪国际机场',EWR:'纽瓦克自由国际机场',LGA:'拉瓜迪亚机场',LAX:'洛杉矶国际机场',SFO:'旧金山国际机场',YVR:'温哥华国际机场',YYZ:'皮尔逊国际机场',SYD:'悉尼金斯福德·史密斯机场'
};
const aliases={
 PEK:['Capital','Beijing Capital'],PKX:['Daxing'],SHA:['Hongqiao'],PVG:['Pudong'],XIY:['咸阳'],WUX:['硕放','无锡硕放'],HKG:['赤鱲角','赤腊角','Chek Lap Kok'],TPE:['桃园','台北桃园'],TSA:['松山'],
 HND:['羽田','羽田空港','Haneda','東京国際空港'],NRT:['成田','Narita','Narita Airport','东京成田','成田空港','成田国際空港'],
 KIX:['关西','関西国際空港','Kansai','Osaka Kansai'],ITM:['伊丹','大阪国际机场','大阪国際空港','Itami','Osaka International Airport'],
 UKB:['神户','神戸空港','Kobe'],NGO:['名古屋中部','中部','Chubu Centrair'],OKA:['冲绳那霸','Naha'],
 ICN:['首尔仁川','仁川','Incheon','Seoul Incheon'],GMP:['首尔金浦','金浦','Gimpo','Kimpo'],PUS:['釜山金海'],
 SIN:['樟宜','Changi'],BKK:['曼谷素万那普','素万那普','Suvarnabhumi'],DMK:['曼谷廊曼','Don Mueang'],SZB:['梳邦'],DPS:['巴厘岛伍拉赖'],
 BER:['勃兰登堡','柏林勃兰登堡维利勃兰特','Brandenburg','Berlin Brandenburg Willy Brandt'],ZRH:['苏黎世克洛滕','克洛滕','Kloten','Zuerich Flughafen','Zurich Flughafen'],
 LHR:['希斯罗','伦敦希斯罗','Heathrow'],LGW:['盖特维克','盖特威克','Gatwick'],LCY:['London City'],LTN:['Luton'],STN:['斯坦斯德','Stansted'],SEN:['Southend'],
 CDG:['夏尔戴高乐','巴黎夏尔戴高乐','Paris Charles de Gaulle','Roissy Charles de Gaulle'],ORY:['奥利','Orly'],BVA:['博韦蒂耶','Beauvais'],
 JFK:['约翰肯尼迪','肯尼迪','John F Kennedy'],LGA:['纽约拉瓜迪亚','La Guardia'],EWR:['纽瓦克','Newark'],AMS:['史基浦','史菊浦','Schiphol']
};

function iata(value){
 const code=typeof value==='string'?value.trim().toUpperCase():'';
 return /^[A-Z]{3}$/.test(code)&&Object.hasOwn(airports,code)?code:null;
}
function get(value,terminal=''){
 const code=iata(value);
 if(!code)return null;
 const [lat,lon,name]=airports[code];
 const location={code,lat,lon,name:labels[code]||name,point:'机场参考点'};
 const options=stations[code];
 const t=String(terminal).toUpperCase().match(/^T?([1-9])[A-Z]?$/)?.[1];
 if(t)location.terminal='T'+t;
 if(!options)return location;
 const station=t&&options.find(([terminals])=>terminals.includes(t));
 const [served,y,x,point,stationId]=station||options[0];
 const note=station||!served?'':t?'（航站楼另需接驳）':options.length>1?'（默认站）':'';
 return {...location,lat:y,lon:x,point:point+note,stationId};
}
function codesFor(cityName){
 const key=query.city(cityName)?.code?.toUpperCase();
 if(!key)return [];
 return (additional[key]||markets[key]||[key]).filter(iata);
}
function forCity(cityName){
 return codesFor(cityName).map(code=>get(code));
}
function simplify(value){
 return value.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  .replace(/國/g,'国').replace(/際/g,'际').replace(/機/g,'机').replace(/場/g,'场')
  .replace(/關/g,'关').replace(/東/g,'东').replace(/橋/g,'桥').replace(/興/g,'兴')
  .replace(/羅/g,'罗').replace(/蘇/g,'苏').replace(/臺/g,'台').replace(/灣/g,'湾').replace(/園/g,'园')
  .replace(/[^\p{L}\p{N}]/gu,'').replace(/(?:机场|空港|airport)$/,'');
}
function byName(value,codes,cityName){
 const city=simplify(cityName.replace(/市$/,''));
 const english=simplify(world.city(cityName)?.english||'');
 const key=simplify(value);
 if(!key)return null;
 if((key===city||key===english)&&(codes.length>1||!/(?:机场|機場|空港|airport)\s*$/i.test(value)))return null;
 const matches=codes.filter(code=>{
  const names=[airports[code][2],labels[code],...(aliases[code]||[])].filter(Boolean);
  return names.some(name=>{
   const normal=simplify(name);
   const short=normal.replace(/(?:国际|international|intl)$/,'');
   const noIntl=key.replace(/(?:国际|international|intl)$/,'');
   if(normal===key)return true;
   if(!short||short===city||short===english)return false;
   if(noIntl===short||noIntl===city+short)return true;
   return short.startsWith(city)&&short.slice(city.length)===noIntl;
  });
 });
 return matches.length===1?matches[0]:null;
}
const endpointFields={
 from:['originAirport','departureAirport','fromAirport','depAirport','originIata','departureIata'],
 to:['destinationAirport','arrivalAirport','toAirport','arrAirport','destinationIata','arrivalIata']
};
function resolve(flight,side,cityName){
 if(!flight||!Object.hasOwn(endpointFields,side)||typeof cityName!=='string')return null;
 const codes=codesFor(cityName);
 if(!codes.length)return null;
 const ids=new Set(),terminals=new Set();
 function read(value,codeOnly=false){
  if(value==null||value==='')return true;
  if(typeof value==='object'&&!Array.isArray(value)){
   return read(value.iata,true)&&read(value.code,true)&&read(value.name);
  }
  if(typeof value!=='string'||value.length>180)return false;
  let name=value.normalize('NFKC').trim();
  if(!name)return true;
  // Terminal numbers only refine a verified airport. They cannot identify one.
  name=name.replace(/(?:terminal\s*|T\s*)([1-9])[a-z]?\s*(?:航站[楼樓])?|第?([1-9])号?航站[楼樓]/ig,(_,t,n)=>{
   terminals.add(t||n);return ' ';
  }).trim();
  if(codeOnly||iata(name)){
   const code=iata(name);if(!code)return false;
   ids.add(code);return true;
  }
  const named=byName(name,codes,cityName);
  if(named){ids.add(named);return true;}
  // Require the remaining airport name and any embedded codes to agree.
  let supplied=false;
  name=name.replace(/(?<![A-Za-z])([A-Z]{3})(?![A-Za-z])/g,(part,code)=>{
   if(!iata(code))return part;
   supplied=true;ids.add(code);return ' ';
  });
  if(!supplied)return false;
  if(!simplify(name))return true;
  const match=byName(name,codes,cityName);
  if(!match)return false;
  ids.add(match);return true;
 }
 for(const block of [flight.provenance?.evidence,flight.evidence,flight,flight.provenance]){
  if(!block||typeof block!=='object')continue;
  for(const key of endpointFields[side]){
   if(!read(block[key],key.endsWith('Iata'))||!read(block[key+'Code'],true)||!read(block[key+'Name']))return null;
  }
 }
 if(ids.size!==1||terminals.size>1)return null;
 const [code]=ids;
 return codes.includes(code)?get(code,[...terminals][0]):null;
}
const api={get,forCity,resolve};
if(commonJS)module.exports=api;else root.TravelAirports=api;
})(globalThis);
