'use strict';
// All durations are minutes, wall clocks are local. Additional costs are CNY for
// the quoted party. The same ledger is used by both the GA and the MOEA.
(function(root){
 const world=typeof module==='object'?require('./international'):root.TravelWorld;
 const ground=f=>['highspeed','rail','bus'].includes(f.mode);
 const names={highspeed:'高铁',rail:'铁路',bus:'长途巴士',flight:'飞机'};
 const value=x=>Number.isFinite(x)&&x>=0;
 const sum=(...xs)=>xs.reduce((a,b)=>a+Math.round(100*b),0)/100;
 const iso=name=>world.city(name)?.iso||'CN';
 function exit(c,f,a,b){
  if(ground(f)||!c.journey)return 0;
  return iso(a)===iso(b)?c.journey.domesticExit:c.journey.borderExit;
 }
 function validate(f){
  if(f.mode!=null&&!['flight','air','rail','highspeed','bus'].includes(f.mode))throw Error('请检查城际交通方式。');
  if(['bagFare','outFare','inFare'].some(k=>f[k]!=null&&!value(f[k])))throw Error('接驳费和行李费应为非负人民币金额。');
  if(!ground(f))return;
  if(!['outMinutes','inMinutes','leadMinutes'].every(k=>Number.isInteger(f[k])&&value(f[k])&&f[k]<=1440)||
     !['originStation','destinationStation'].every(k=>typeof f[k]==='string'&&f[k].trim()&&f[k].length<=160))
    throw Error('请补齐车站、两端接驳分钟数和提前到站时间。');
 }
 function check(j){
  if(!j)return;
  if(![j.domesticExit,j.borderExit,j.change].every(x=>Number.isInteger(x)&&x>=0&&x<=360)||
    ![j.transfer,j.local,j.bag].every(x=>x==null||value(x)&&x<=100000))throw Error('请检查出站、换乘余量和交通费用。');
  for(const k of ['first','last'])if(j[k]&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(j[k]))throw Error('请核对首末班时刻。');
 }
 function windowOK(j,wall){
  if(!j?.first&&!j?.last)return true;
  const time=new Date(wall).toISOString().slice(11,16);
  if(j.first&&j.last&&j.first>j.last)return time>=j.first||time<=j.last;
  return (!j.first||time>=j.first)&&(!j.last||time<=j.last);
 }
 function charge(c,f,outTransfer,inTransfer){
  const j=c.journey||{},pending=[],estimated=[];
  function fare(kind,quote,allowance){
   if(value(quote))return quote;
   if(value(allowance)){estimated.push(kind);return allowance}
   if(c.journey)pending.push(kind);
   return 0;
  }
  const out=j.coverTransfers||outTransfer?.walkOnly?0:fare('去程接驳',f.outFare??outTransfer?.fare,j.transfer);
  const inbound=j.coverTransfers||inTransfer?.walkOnly?0:fare('到达接驳',f.inFare??inTransfer?.fare,j.transfer);
  const bag=ground(f)||f.bagIncluded===true||f.provenance?.bagIncluded===true?0:
   fare('额外行李',f.bagFare,j.bag);
  return {out,inbound,bag,total:sum(out,inbound,bag),estimated,pending};
 }
 // City fares are only known after scheduling. Do not count unused matrix edges.
 function cityCosts(v,c){
  const j=c.journey;
  if(!j||j.coverLocal||c.routing?.mode==='walk')return;
  for(const st of v.stays){
   let paid=0,unknown=0,estimated=0;
   for(const day of st.schedule?.days||[])for(const leg of day.legs){
    if(leg.mode==='walk'||leg.minutes===0||leg.walkOnly)continue;
    if(value(leg.fare))paid=sum(paid,leg.fare);
    else if(value(j.local)){paid=sum(paid,j.local);estimated++}
    else unknown++;
   }
   st.cityFares={paid,unknown,estimated};
   st.stationCost=sum(st.stationCost,paid);
   v.cost=sum(v.cost,paid);v.extraCost=sum(v.extraCost,paid);
   if(st.budget){
    st.budgetUtilization=st.stationCost/st.budget;
    v.maxBudgetUtilization=Math.max(v.maxBudgetUtilization,st.budgetUtilization);
    if(st.stationCost>st.budget&&sum(st.stationCost,-paid)<=st.budget)v.reasons.push(st.name+'计入市内交通后超过本站预算上限');
   }
  }
  if(v.cost>c.budget&&!v.reasons.includes('超过总预算'))v.reasons.push('超过总预算');
  if(v.reasons.length)v.feasible=false;
 }
 function read(){
  const field=k=>document.getElementById(k),num=k=>field(k).valueAsNumber;
  const fee=k=>field(k).value===''?null:num(k);
  const j={domesticExit:num('domesticExit'),borderExit:num('borderExit'),change:num('changeMinutes'),
   first:field('firstRide').value,last:field('lastRide').value,transfer:fee('linkFare'),local:fee('rideFare'),bag:fee('bagFare'),
   coverTransfers:field('coverTransfers').checked,coverLocal:field('coverLocal').checked};
  check(j);return j;
 }
 const api={ground,names,exit,validate,check,windowOK,charge,cityCosts,read};
 if(typeof module==='object')module.exports=api;else root.TravelJourney=api;
})(globalThis);
