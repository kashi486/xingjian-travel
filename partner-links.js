/* User-opened search links only. No page access, tracking code or inferred price. */
(function(root){
 'use strict';
 const node=typeof module==='object'&&module.exports;
 const world=()=>node?require('./international.js'):root.TravelWorld;
 const query=()=>node?require('./query-plan.js'):root.TravelQuery;
 // Markets in this release that cover multiple airports or use a city-only IATA
 // code. Sources: airportsdata, OurAirports; notices in international.js.
 const countries=typeof Intl.DisplayNames==='function'?new Intl.DisplayNames('en',{type:'region'}):null;
 const cities=new Set(('ANK BFS BHZ BJS BKK BRU BUE BUH CHI CTU DFW DKR DXB HOU IEV IST JKT JNB JOG '+
   'LON MEL MIL MOW NGO NYC OSA OSL PAR REK RIO ROM SAO SEL SHA SIA SLU SPK STO TPE TYO WAS YMQ YTO').split(' '));
 const uncertain=new Set(['EJN','AHJ','XRQ','WZQ']);
 function linkTo(url,params,prefilled,note){
  const dest=new URL(url);
  for(const [key,value] of Object.entries(params))dest.searchParams.set(key,String(value));
  return {url:dest.href,prefilled,note};
 }
 function date(value){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||
    !Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value)
   throw Error('请确认查价日期');
  return value;
 }
 function city(name){
  if(typeof name!=='string'||!name.trim()||name.length>120||/[\x00-\x1f\x7f]/.test(name))throw Error('请确认查价城市');
  return name.trim();
 }
 function endpoint(name,code){
  if(typeof code!=='string'||!/^[a-zA-Z]{3}$/.test(code))return null;
  code=code.toUpperCase();
  const info=world()?.city(name),match=query()?.city(name);
  if(uncertain.has(code)||info?.manualOnly||!match||match.code.toUpperCase()!==code)return null;
  const iso=info?.iso||(code==='MZG'?'TW':'CN');
  if(!info&&match.countryId)return null;
  return {name,iso,code,kind:cities.has(code)?'CITY':'AIRPORT'};
 }
 function flight(provider,t){
  const day=date(t.date),a=endpoint(city(t.fromName),t.fromCode),b=endpoint(city(t.toName),t.toCode);
  if(!a||!b||a.code===b.code){
   const home=provider==='booking'?'https://www.booking.com/flights/':provider==='agoda'?'https://www.agoda.com/':'https://www.fliggy.com/';
   return linkTo(home,{},false,'请在机票页选择出发地、目的地和出发日期，查 1 位成人的单程直飞。');
  }
  const note='请核对出发地、目的地、日期和直飞条件，按 1 位成人的含税总价录入。';
  if(provider==='fliggy'){
   const overseas=a.iso!=='CN'||b.iso!=='CN';
   const url=overseas?'https://sijipiao.fliggy.com/ie/flight_search_result.htm':'https://sjipiao.fliggy.com/flight_search_result.htm';
   return linkTo(url,{tripType:0,depCity:a.code,arrCity:b.code,depDate:day,depCityName:a.name,arrCityName:b.name},true,note);
  }
  if(provider==='agoda'){
   // Agoda's airport selector requires airport codes. A metropolitan code
   // (e.g. SHA) must not silently constrain a city search to one airport.
   if(a.kind!=='AIRPORT'||b.kind!=='AIRPORT')
    return linkTo('https://www.agoda.com/',{},false,'请切换到机票，按城市选择机场和日期，查询 1 位成人的单程直飞。');
   return linkTo('https://www.agoda.com/flights/results',{departureFrom:a.code,departureFromType:1,arrivalTo:b.code,arrivalToType:1,
    departDate:day,searchType:1,cabinType:'Economy',adults:1,children:0,infants:0},true,note);
  }
  const from=a.code+'.'+a.kind,to=b.code+'.'+b.kind;
  return linkTo('https://flights.booking.com/flights/'+from+'-'+to+'/',{type:'ONEWAY',adults:1,cabinClass:'ECONOMY',children:'',
   from,to,fromCountry:a.iso,toCountry:b.iso,fromLocationName:a.name,toLocationName:b.name,depart:day,sort:'BEST'},true,note);
 }
 function hotel(provider,t){
  const name=city(t.cityName),checkin=date(t.checkIn),checkout=date(t.checkOut);
  if(checkin>=checkout)throw Error('退房日应晚于入住日');
  if(provider==='fliggy')return linkTo('https://www.fliggy.com/',{tab:'hotel'},false,'请在酒店页选择城市和入住、退房日期，查询 1 位成人、1 间房。');
  // Provider city IDs are unrelated. Let the traveller verify the text match.
  const place=world()?.city(name);
  const region=place?.iso&&countries?.of(place.iso);
  const text=place?.english&&region?place.english+', '+region:name;
  if(provider==='booking')return linkTo('https://www.booking.com/searchresults.html',{ss:text,checkin,checkout,
   group_adults:1,no_rooms:1,group_children:0,selected_currency:'CNY'},true,'请核对城市、日期、人数和到店税费，按 1 间房整段金额录入。');
  return linkTo('https://www.agoda.com/',{textToSearch:text,checkIn:checkin,checkOut:checkout,
   los:(Date.parse(checkout)-Date.parse(checkin))/86400000,rooms:1,adults:1,children:0,currencyCode:'CNY'},true,
   '请确认下拉列表中的城市和日期，再点搜索，核对整段住宿及税费。');
 }
 function link(provider,task){
  if(!['fliggy','booking','agoda'].includes(provider))throw Error('不支持的查价平台');
  if(task?.type==='flight')return flight(provider,task);
  if(task?.type==='hotel')return hotel(provider,task);
  throw Error('请先选择机票或酒店');
 }
 const api=Object.freeze({link});
 if(node)module.exports=api;else root.TravelPartnerLinks=api;
})(globalThis);
