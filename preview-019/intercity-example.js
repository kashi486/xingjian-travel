// All prices, schedules in this teaching fixture are synthetic.
function exampleTrip(start) {
  const day = n => new Date(Date.parse(start+'T00:00:00Z') + n*86400000).toISOString().slice(0,10);
  const end=day(2);
  const cities = [{id:'HOME',name:'北京',x:12,y:60},{id:'A',name:'杭州',x:40,y:20}];
  function flight(id,from,to,date,departure,arrival,price) {
    return {id,number:id,airline:'教学示例航司',from,to,departure:date+' '+departure,
      arrival:date+' '+arrival,connections:0,price};
  }
  return {
    snapshot:{schema:1,mode:'demo',fixture:'beijing-hangzhou',currency:'CNY',timezone:'Asia/Shanghai',
      cities,capturedAt:start,source:'北京往返杭州教学示例（合成航班与房价）',
      flights:[flight('示例去程甲','HOME','A',start,'11:30','14:10',460),
        flight('示例去程乙','HOME','A',start,'11:30','13:30',780),
        flight('示例返程甲','A','HOME',end,'16:30','19:10',480),
        flight('示例返程乙','A','HOME',end,'16:30','18:30',760),
        flight('示例延后去程','HOME','A',day(1),'11:30','14:20',300),
        flight('示例延后返程','A','HOME',day(3),'16:30','19:10',850)],
      hotels:[],hotelStays:[{id:'demo-stay',city:'A',hotel:'h',name:'西湖周边教学示例酒店',checkIn:start,
        checkOut:end,totalPrice:720},
        {id:'demo-later-stay',city:'A',hotel:'h',name:'杭州教学示例酒店',checkIn:day(1),checkOut:day(3),totalPrice:650}],activities:[]},
    config:{home:'HOME',start,end:day(3),cities:{A:{name:'杭州',arrivalDate:start,departureDate:end,min:2,max:2,play:8,flex:1,budget:2300,expectedLocalSpend:360}},
      budget:3500,flex:1,leave:8,arrive:22,rest:8,connections:0,ground:1,buffer:2,mode:'multi',population:24,generations:12,seed:3}
  };
}
if(typeof module==='object') module.exports={exampleTrip};
