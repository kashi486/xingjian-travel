// Only verified city pairs are exposed. Times on tickets are local to each endpoint.
// Keep civil calendar values separate from elapsed time and never use the browser zone.
(function(root){
 'use strict';
 const cities={
  东京:{country:'日本',iso:'JP',cityId:'228',code:'tyo',countryId:'78',zone:'Asia/Tokyo',local:'東京',english:'Tokyo',
    center:[35.681236,139.767125],bounds:[139.49,35.50,139.95,35.87],
    spots:[['浅草寺',35.714765,139.796655],['东京塔',35.65858,139.745433],['东京晴空塔',35.710063,139.8107],['涩谷十字路口',35.659482,139.700559],['上野公园',35.715592,139.773033],['明治神宫',35.676398,139.699326]]},
  大阪:{country:'日本',iso:'JP',cityId:'219',code:'osa',countryId:'78',zone:'Asia/Tokyo',local:'大阪',english:'Osaka',
    center:[34.702485,135.495951],bounds:[135.34,34.55,135.66,34.82],
    spots:[['大阪城天守阁',34.687315,135.526203],['通天阁',34.6525,135.506302],['道顿堀',34.668723,135.501317],['心斋桥筋商店街',34.672873,135.50106],['梅田蓝天大厦',34.70535,135.49016],['大阪海游馆',34.654518,135.428962]]}
 };
 const placeNames={
  东京:{浅草寺:'浅草寺',东京塔:'東京タワー',东京晴空塔:'東京スカイツリー',涩谷十字路口:'渋谷スクランブル交差点',上野公园:'上野恩賜公園',明治神宫:'明治神宮'},
  大阪:{大阪城天守阁:'大阪城天守閣',通天阁:'通天閣',道顿堀:'道頓堀',心斋桥筋商店街:'心斎橋筋商店街',梅田蓝天大厦:'梅田スカイビル',大阪海游馆:'海遊館'}
 };
 function localName(cityName,term=''){
  const map=placeNames[String(cityName||'').replace(/市$/,'')];
  return map&&Object.hasOwn(map,term)?map[term]:term;
 }
 function city(name){
  const key=String(name||'').trim().replace(/市$/,'');
  return Object.hasOwn(cities,key)?cities[key]:null;
 }
 const zone=name=>city(name)?.zone||'Asia/Shanghai';
 const international=places=>places.some(c=>city(c.name));
 const within=(area,p)=>!!area&&Number.isFinite(p?.lon)&&Number.isFinite(p.lat)&&
   p.lon>=area.bounds[0]&&p.lon<=area.bounds[2]&&p.lat>=area.bounds[1]&&p.lat<=area.bounds[3];
 // Both zones have constant offsets for the travel dates supported here.
 // Do not add DST-observing destinations without a date-aware conversion.
 function offset(name){return city(name)?.zone==='Asia/Tokyo'?540:480}
 function localStamp(name,ms=Date.now()){return new Date(ms+offset(name)*60000)}
 function flightMinutes(from,to,dep,arr){
  return (arr-dep)/60000+offset(from)-offset(to);
 }
 function markCities(list){
  return international(list)?list.map(c=>({...c,timezone:zone(c.name)})):list;
 }
 // One room must be comparable across hotels. A single hostel bed is not a room.
 const roomRestrictions=/宿舍|床位|多人间|混合间|男女混住|合住房|胶囊|太空舱|太空艙|仅限[男女]|只限[男女]|[男女](?:性|士|生|子)(?:专用|限定|专属|专享|専用|房|間)|女宾|男宾|ドミトリー|カプセル|dormitor|\bdorm\b|bed in (?:a |an )?|(?:male|female|women|men)[ -]only|capsule/i;
 const privateRoom=room=>typeof room==='string'&&!!room.trim()&&!roomRestrictions.test(room.normalize('NFKC'));
 const api={cities,city,localName,within,privateRoom,zone,international,offset,localStamp,flightMinutes,markCities};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.TravelWorld=api;
})(globalThis);
