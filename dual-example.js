// All prices, schedules and the hotel anchor in this teaching fixture are synthetic.
function exampleTrip(start) {
  const end = new Date(Date.parse(start+'T00:00:00Z') + 2*86400000).toISOString().slice(0,10);
  const cities = [{id:'HOME',name:'北京',x:12,y:60},{id:'A',name:'杭州',x:40,y:20}];
  function flight(id,from,to,date,departure,arrival,price) {
    return {id,number:id,airline:'教学示例航司',from,to,departure:date+' '+departure,
      arrival:date+' '+arrival,connections:0,price};
  }
  return {
    snapshot:{schema:1,mode:'demo',fixture:'beijing-hangzhou',currency:'CNY',timezone:'Asia/Shanghai',
      cities,capturedAt:start,source:'北京往返杭州教学示例（合成航班、房价与酒店位置）',
      flights:[flight('示例去程甲','HOME','A',start,'11:30','14:10',460),
        flight('示例去程乙','HOME','A',start,'11:30','13:30',780),
        flight('示例返程甲','A','HOME',end,'16:30','19:10',480),
        flight('示例返程乙','A','HOME',end,'16:30','18:30',760)],
      hotels:[],hotelStays:[{id:'demo-stay',city:'A',hotel:'h',name:'西湖周边教学示例酒店',checkIn:start,
        checkOut:end,totalPrice:720,location:{lat:30.251,lon:120.163,datum:'WGS84',source:'模拟酒店位置'}}],activities:[]},
    config:{home:'HOME',start,end,cities:{A:{name:'杭州',arrivalDate:start,departureDate:end,min:2,max:2,play:8,flex:0,budget:5000}},
      budget:7000,flex:0,leave:8,arrive:22,rest:8,connections:0,ground:1,buffer:2,mode:'multi',population:24,generations:12,seed:3}
  };
}
if(typeof module==='object') module.exports={exampleTrip};
