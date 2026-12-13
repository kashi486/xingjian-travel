// The web service is retired. Keep itinerary details local.
(function(root,build){
 const api=build();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.TravelQunar=api;
})(globalThis,function(){
 'use strict';
 const date=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
 const city=s=>typeof s==='string'&&s.length<=100&&s.trim()!==''&&!/[\x00-\x1f]/.test(s);
 function link(t){
  const url='https://www.qunar.com/assist';
  if(t?.type==='hotel'&&city(t.cityName)&&date(t.checkIn)&&date(t.checkOut)&&t.checkIn<t.checkOut){
   return {url,prefilled:false,note:'在去哪儿 App 查询'+t.cityName+'，'+t.checkIn+' 入住、'+t.checkOut+' 退房，1 位成人 1 间房。请核对房型、税费和取消条件后录入整段总价。'};
  }
  if(t?.type!=='flight'||!date(t.date)||![t.fromName,t.toName].every(city)||t.fromName===t.toName)throw Error('请核对去哪儿查询城市和日期。');
  return {url,prefilled:false,note:'去哪儿已停止网页版机票查询。请在 App 查询 '+t.fromName+' → '+t.toName+'，'+t.date+'，1 位成人单程直飞，核对含税总价。'};
 }
 return {link};
});
