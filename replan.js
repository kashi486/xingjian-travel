'use strict';
// Keep only public product choices in memory for this page. Every new run
// still has to obtain its own usable quote and recompute route feasibility.
(function(root){
 let kept=[];
 const proof=p=>[p?.provider,p?.basis,p?.party,p?.accountDiscounts,p?.tax,p?.verification,p?.estimated,
  p?.localTaxCny,p?.taxCharge?.reserveCny,p?.evidence?.fees,p?.evidence?.expandedOffer];
 const ticket=f=>JSON.stringify([f.from,f.to,f.mode,f.number,f.airline,f.service,f.originStation,f.destinationStation,
  f.departure,f.arrival,f.connections,f.price,f.bagFare,f.outFare,f.inFare,proof(f.provenance)]);
 const room=h=>JSON.stringify([h.city,h.hotel,h.name,h.roomType,h.checkIn,h.checkOut,h.totalPrice,proof(h.provenance)]);
 const sameSource=s=>[s.mode,s.fixture||'',!!s.automatic,!!s.comparison,!!s.manual].join('/');
 function apply(s,c){
  if(!kept.length)return s;
  const cities=new Set([c.home,...Object.keys(c.cities)]);
  const names=Object.fromEntries(s.cities.map(x=>[x.id,x.name]));
  let flights=s.flights,hotelStays=s.hotelStays||[],hotels=s.hotels;
  for(const choice of kept){
   const {kind,id,key,places,source,label}=choice;
   const changed=()=>{throw Error('固定的报价或行程已变更，无法保留「'+label+'」。请核对报价，或在第 4 步解除固定后重算。')};
   if(source!==sameSource(s)||places.some(([city,name])=>!cities.has(city)||names[city]!==name))changed();
   if(kind==='ticket'){
    // Every visited city, including home, must have exactly one departure.
    const match=flights.find(f=>f.from===id&&ticket(f)===key);
    if(!match)changed();
    flights=flights.filter(f=>f.from!==id||f===match);
   }else{
    const match=hotelStays.find(h=>h.city===id&&room(h)===key);
    if(!match||id===c.home)changed();
    hotelStays=hotelStays.filter(h=>h.city!==id||h===match);
    hotels=hotels.filter(h=>h.city!==id);
   }
  }
  return {...s,flights,hotelStays,hotels};
 }
 function summary(){
  const box=$('keptItems');
  box.hidden=!kept.length;
  box.querySelector('ul').replaceChildren(...kept.map(({label})=>{
   const li=document.createElement('li');li.textContent=label;return li;
  }));
 }
 function render(){
  const box=$('keepOptions'),list=$('keepList');
  list.replaceChildren();
  const v=result?.plans?.[selected]?.v,s=result?.pricing;
  box.hidden=!v||!s;
  if(box.hidden)return;
  const names=Object.fromEntries(s.cities.map(c=>[c.id,c.name]));
  const options=[];
  function option(kind,i,ids,key,label){
   const input=document.createElement('input'),line=document.createElement('label');
   input.type='checkbox';input.dataset[kind]=i;input.checked=kept.some(x=>x.kind===kind&&x.key===key);
   const choice={kind,id:ids[0],key,label,places:ids.map(id=>[id,names[id]]),source:sameSource(s)};
   options.push({input,choice});
   line.className='check';
   line.append(input,document.createTextNode(label));list.append(line);
  }
  v.legs.forEach((f,i)=>{
   if(f.number||f.service)option('ticket',i,[f.from,f.to],ticket(f),
    names[f.from]+' → '+names[f.to]+' · '+(f.number||f.service)+' · '+f.departure+' · ¥'+f.price);
   const h=v.stays[i];
   if(!h)return;
   const key=room({city:h.city,hotel:h.hotelId,name:h.hotel,roomType:h.roomType,checkIn:h.checkIn,checkOut:h.checkOut,
    totalPrice:h.hotelPrice,provenance:h.hotelProvenance});
   if(s.hotelStays?.some(stay=>room(stay)===key))option('stay',i,[h.city],key,
    h.name+' · '+h.hotel+(h.roomType?' · '+h.roomType:'')+' · '+h.checkIn+' 起 '+h.nights+' 晚 · ¥'+h.hotelPrice);
  });
  box.hidden=!options.length;
  const submit=$('applyKeep');
  function toggle(){
   const n=options.filter(o=>o.input.checked).length;
   submit.hidden=!n&&!kept.length;
   submit.textContent=n?'固定 '+n+' 项并重新规划':'解除固定并重算';
  }
  list.onchange=toggle;toggle();
  submit.onclick=()=>{
   if(busy||box.hidden)return;
   kept=options.filter(o=>o.input.checked).map(o=>o.choice);
   summary();box.open=false;
   $('run').click();
  };
 }
 function clear(){
  kept=[];summary();
  $('keepOptions').open=false;
 }
 $('clearKeep').onclick=()=>{if(!busy){clear();invalidateSetup()}};
 root.addEventListener('travel-route-restored',clear);
 for(const id of ['loadIntercityExample','demo'])$(id).addEventListener('click',()=>{
  if(!busy&&!extBusy)clear();
 },true);
 root.addEventListener('travel-plan-selected',render);
 root.addEventListener('travel-plan-cleared',()=>{
  $('keepList').replaceChildren();$('keepOptions').hidden=true;$('applyKeep').onclick=null;
 });
 root.TripKeep={apply,clear};
})(globalThis);
