'use strict';
// 多目标行程优化：五个目标、预算等约束，以及 NSGA-II、SPEA2 与改进版 SPEA2。
// 解码沿用 engine.js 的 TravelGA.evaluate；本文件只负责目标计算、约束度量和进化算法。
(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./engine.js'));
 // engine.js 用顶层 const 声明 TravelGA，它不挂在 window 上，只能按名字读取。
 else root.TravelMOEA=factory(typeof TravelGA!=='undefined'?TravelGA:root.TravelGA);
})(typeof self!=='undefined'?self:this,function(TravelGA){
 const DAY=86400000,H=3600000;
 // sense=-1 表示越大越好，进入目标向量时取相反数，所有目标统一为最小化。
 const OBJECTIVES=[
  {key:'cost',label:'总花费',unit:'元',sense:1},
  {key:'transport',label:'门到门交通时间',unit:'h',sense:1},
  {key:'commute',label:'酒店到景点通勤',unit:'h',sense:1},
  {key:'play',label:'有效游玩时间',unit:'h',sense:-1},
  {key:'fatigue',label:'旅途疲劳度',unit:'分',sense:1}
 ];
 const M=OBJECTIVES.length;
 // 城市中心与代表性景点的近似 WGS84 坐标，仅用于估算通勤距离。
 const PLACES={
  北京:{center:[39.9042,116.4074],spots:[['故宫',39.9163,116.3972],['天坛',39.8822,116.4066],['颐和园',39.9999,116.2755],['南锣鼓巷',39.9370,116.4030]]},
  上海:{center:[31.2304,121.4737],spots:[['外滩',31.2400,121.4900],['豫园',31.2272,121.4921],['陆家嘴',31.2397,121.4998],['新天地',31.2196,121.4747]]},
  杭州:{center:[30.2741,120.1551],spots:[['灵隐寺',30.242778,120.096667],['雷峰塔',30.233889,120.145],['保俶塔',30.263333,120.143611],['六和塔',30.198333,120.126667],['河坊街',30.2420,120.1690]]},
  成都:{center:[30.6574,104.0657],spots:[['宽窄巷子',30.6697,104.0567],['武侯祠',30.6463,104.0431],['大熊猫繁育研究基地',30.7333,104.1458],['春熙路',30.6555,104.0811],['杜甫草堂',30.6600,104.0290]]},
  西安:{center:[34.2658,108.9541],spots:[['钟楼',34.2610,108.9423],['大雁塔',34.2192,108.9640],['秦始皇兵马俑',34.3841,109.2785],['回民街',34.2640,108.9400],['永宁门',34.2530,108.9470]]},
  厦门:{center:[24.4798,118.0894],spots:[['鼓浪屿',24.4475,118.0662],['厦门大学',24.4370,118.0960],['南普陀寺',24.4413,118.0953],['曾厝垵',24.4258,118.1278],['中山路',24.4560,118.0790]]}
 };
 const ROAD=1.35,SPEED=25; // 直线距离换算道路距离的系数，市内平均车速 km/h

 function hash(text){let h=2166136261;for(const ch of String(text)){h^=ch.codePointAt(0);h=Math.imul(h,16777619);}return h>>>0;}
 function km(a,b){const r=Math.PI/180,dl=(b[0]-a[0])*r,dn=(b[1]-a[1])*r,x=Math.sin(dl/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin(dn/2)**2;return 12742*Math.asin(Math.sqrt(x));}
 function offset(center,distance,angle){const dLat=distance*Math.cos(angle)/111.2,dLon=distance*Math.sin(angle)/(111.2*Math.cos(center[0]*Math.PI/180));return [center[0]+dLat,center[1]+dLon];}
 function placeOf(name){
  const key=String(name||'').replace(/市$/,'');
  if(PLACES[key])return PLACES[key];
  // 未收录的城市：生成确定性的示意中心和景点，只在合成演示数据中使用。
  const h=hash(key),center=[24+(h%1500)/100,102+((h>>>11)%1800)/100];
  return {synthetic:true,center,spots:[0,1,2,3].map(k=>{const p=offset(center,1.5+((h>>>(k*3))%45)/10,(k*1.7+(h%7))%(2*Math.PI));return [key+'景点'+(k+1),p[0],p[1]];})};
 }
 // 为缺少坐标的合成演示酒店补上示意位置：越便宜的档次离景点越远。
 function attachGeo(s){
  if(s.mode!=='demo')return s;
  const names=Object.fromEntries(s.cities.map(c=>[c.id,c.name]));
  const tiers=new Map();
  for(const h of s.hotels)if(!Number.isFinite(h.lat)){const k=h.city+'|'+h.hotel;if(!tiers.has(k))tiers.set(k,[]);tiers.get(k).push(h.price);}
  for(const h of s.hotelStays||[])if(!Number.isFinite(h.lat)){const k=h.city+'|'+h.hotel,n=Math.max(1,(Date.parse(h.checkOut)-Date.parse(h.checkIn))/DAY);if(!tiers.has(k))tiers.set(k,[]);tiers.get(k).push(h.totalPrice/n);}
  const levels={};
  for(const [k,prices] of tiers){const city=k.split('|')[0];(levels[city]||=[]).push([k,prices.reduce((a,b)=>a+b,0)/prices.length]);}
  const where=new Map();
  for(const [city,list] of Object.entries(levels)){
   list.sort((a,b)=>a[1]-b[1]);const place=placeOf(names[city]);
   list.forEach(([k],i)=>{const far=list.length>1?9-7.5*i/(list.length-1):3;where.set(k,offset(place.center,far,(hash(k)%628)/100));});
  }
  const fix=h=>{const p=where.get(h.city+'|'+h.hotel);return p&&!Number.isFinite(h.lat)?{...h,lat:p[0],lon:p[1]}:h;};
  return {...s,hotels:s.hotels.map(fix),hotelStays:s.hotelStays&&s.hotelStays.map(h=>Number.isFinite(h.lat)?h:fix(h))};
 }
 const located=p=>Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180;
 function context(s,c){
  let comparable=true;
  const spots={};
  for(const city of s.cities){
   const own=(s.attractions||[]).filter(a=>a.city===city.id&&located(a)).map(a=>[a.name,a.lat,a.lon]);
   const place=placeOf(city.name);
   spots[city.id]=own.length?own:place.synthetic&&s.mode!=='demo'?[]:place.spots;
   const hotels=[...(s.hotels||[]),...(s.hotelStays||[])].filter(h=>h.city===city.id);
   if((!c||c.cities[city.id])&&hotels.length&&((!spots[city.id].length&&!c?.visits?.some(p=>p.city.replace(/市$/,'')===city.name.replace(/市$/,'')))||!hotels.every(located)))comparable=false;
  }
  if(c?.planVisits)comparable=!!c.visits?.length;
  return {spots,comparable,schedules:new Map(),flights:new Map(),hotels:new Map()};
 }
 // 每住一晚对应一个游玩日：从酒店往返景点群的平均车程（小时）。
 function dailyCommute(lat,lon,spots){
  if(!located({lat,lon})||!spots||!spots.length)return null;
  const mean=spots.reduce((sum,p)=>sum+km([lat,lon],[p[1],p[2]]),0)/spots.length;
  return 2*mean*ROAD/SPEED;
 }
 const hourOf=text=>{const [d,t]=text.split(' ');const [h,m]=t.split(':').map(Number);return h+m/60;};
 const stampOf=text=>Date.parse(text.replace(' ','T')+'Z');

 // 解码并计算五个目标与约束违反量 CV（可行解 CV=0）。
 function evaluate(g,s,c,ctx=context(s,c)){
  const v=TravelGA.evaluate(g,s,c,ctx);
  if(v.returnTime===undefined){
   // 结构性失败：航班或住宿无法衔接。按未完成的航段数给出梯度。
   return {...v,feasible:false,cv:100+10*(g.route.length+1-v.legs.length),f:null};
  }
  let commute=0,commuteKnown=true;
  for(const st of v.stays){
   let per=c.planVisits?null:dailyCommute(st.hotelLat,st.hotelLon,ctx.spots[st.city]);
   const visits=c.visits?.filter(p=>p.cityId!=null?p.cityId===st.city:p.city.replace(/市$/,'')===st.name.replace(/市$/,''));
   if(visits?.length){
    const leg=v.legs[v.stays.indexOf(st)+1];
    if(!located({lat:st.hotelLat,lon:st.hotelLon})){
     v.feasible=false;v.reasons.push(st.name+'有必去景点，需补齐酒店坐标才能核对行程。');
    }else{
     const key=JSON.stringify([st.city,st.hotel,st.hotelLat,st.hotelLon,st.arrival,leg.leave]);
     if(!ctx.schedules.has(key)){
      const planner=typeof module==='object'&&module.exports?require('./daily-aco.js'):globalThis.DailyACO;
      const stay={...st,hotel:c.cities[st.city].demoBase?.name||st.hotel,hotelLocation:{lat:st.hotelLat,lon:st.hotelLon}};
      const table=c.routing?.tables?.[st.city];
      if((['AMap','OSRM'].includes(c.routing?.source)||c.routing?.mode==='transit')&&!table)throw Error(st.name+' 缺少地图路线，请重新生成。');
      const plan=planner.plan({stays:[stay],legs:[null,leg]},visits,{restHours:c.rest,seed:c.seed,start:'09:00',end:'20:00',mode:c.routing?.mode||'car',table,planVisits:c.planVisits});
      ctx.schedules.set(key,plan);
     }
     st.schedule=ctx.schedules.get(key);
     if(st.schedule.status==='conflict'){
      v.feasible=false;v.reasons.push(st.name+'必去景点排不下：'+st.schedule.conflicts[0].reason);
     }
     if(!c.planVisits)per=st.schedule.days.reduce((sum,d)=>sum+d.legs.reduce((t,l)=>t+l.minutes,0),0)/60/st.nights;
    }
   }
   st.availablePlay=st.play;
   if(c.planVisits){
    // The minimum is a time budget. Only visits actually scheduled count towards the objective.
    st.visitMinutes=0;st.waitMinutes=0;st.commute=null;st.netPlay=null;
    if(st.schedule){
     const sum=field=>st.schedule.days.reduce((n,d)=>n+d[field],0);
     st.visitMinutes=sum('visitMinutes');st.waitMinutes=sum('waitMinutes');
     st.commute=sum('travelMinutes')/60;commute+=st.commute;
     st.netPlay=st.visitMinutes/60;
    }else if(visits?.length||!c.visits?.length)commuteKnown=false;
    st.play=Math.max(0,st.availablePlay-(st.commute||0)-st.waitMinutes/60);
    st.freeMinutes=Math.max(0,Math.round(st.play*60)-st.visitMinutes);
    if(st.availablePlay>=st.minPlay&&st.play+1e-9<st.minPlay){
     v.feasible=false;v.reasons.push(st.name+' 扣除通勤与等候后可用 '+st.play.toFixed(1)+' h，低于 '+st.minPlay+' h');
    }
    continue;
   }
   if(per===null){commuteKnown=false;st.dailyCommute=st.commute=st.netPlay=null;continue;}
   st.dailyCommute=per;st.commute=per*st.nights;commute+=st.commute;
   st.play=st.netPlay=Math.max(0,st.availablePlay-st.commute);
   if(st.availablePlay>=st.minPlay&&st.play<st.minPlay){
    v.feasible=false;v.reasons.push(st.name+'扣除往返通勤后仅余 '+st.play.toFixed(1)+' h，低于 '+st.minPlay+' h');
   }
  }
  TravelGA.journey.cityCosts(v,c);
  let fatigue=0;
  for(const leg of v.legs){
   const early=Math.max(0,8-hourOf(leg.leave)),late=Math.max(0,hourOf(leg.reach)-21);
   leg.fatigue=early+late+2*leg.connections+Math.max(0,leg.doorHours-6);fatigue+=leg.fatigue;
  }
  for(const st of v.stays)if(st.nights===1)fatigue+=1;
  const availablePlay=v.playTotal;
  const netPlay=commuteKnown?v.stays.reduce((t,x)=>t+(x.netPlay??0),0):null;
  const play=ctx.comparable&&commuteKnown?netPlay:availablePlay;
  v.violation=v.reasons.length;
  let cv=0;
  if(!v.feasible){
   cv+=Math.max(0,v.cost/c.budget-1);
   for(const st of v.stays){
    if(st.budget)cv+=Math.max(0,st.stationCost/st.budget-1);
    if(st.minPlay)cv+=Math.max(0,(st.minPlay-st.play)/Math.max(1,st.minPlay));
   }
   const back=stampOf(v.returnTime),limit=Date.parse(c.end+'T00:00:00Z')+DAY;
   cv+=Math.max(0,(back-limit)/DAY);
   cv=Math.max(cv,1e-3);
  }
  const out={...v,commute:commuteKnown?commute:null,commuteKnown,fatigue,availablePlay,netPlay,play,playTotal:play,cv};
  if(c.planVisits){
   out.unplannedCities=v.stays.filter(st=>!st.schedule).map(st=>st.name);
   for(const field of ['visitMinutes','waitMinutes','freeMinutes'])out[field]=v.stays.reduce((t,st)=>t+st[field],0);
  }
  out.f=OBJECTIVES.map(o=>o.key==="commute"&&!ctx.comparable?0:+(o.sense*out[o.key]).toFixed(9));
  // 所有完整行程都已检查全程预算（含排程后的市内交通）。仅有这一项
  // 违规时，单独记录本次搜索遇到的最低报价，不让它参与可行解档案。
  if(!out.feasible&&out.cost>c.budget&&out.reasons.length===1&&out.cost<(ctx.overBudget?.v.cost??Infinity))
   ctx.overBudget={g,v:out};
  return out;
 }

 // 约束支配（Deb 规则）：可行优于不可行；均不可行比 CV；均可行比 Pareto 支配。
 function paretoDominates(a,b){let better=false;for(let m=0;m<M;m++){if(a[m]>b[m])return false;if(a[m]<b[m])better=true;}return better;}
 function dominates(a,b){
  if(a.feasible!==b.feasible)return a.feasible;
  if(!a.feasible)return a.cv<b.cv;
  return paretoDominates(a.f,b.f);
 }
 const keyOf=v=>v.f?v.f.join('|'):'cv'+v.cv.toFixed(4);

 // 快速非支配排序 O(MN^2)
 function fastSort(pop){
  const n=pop.length,S=Array.from({length:n},()=>[]),count=new Array(n).fill(0),fronts=[[]];
  for(let p=0;p<n;p++)for(let q=p+1;q<n;q++){
   if(dominates(pop[p].v,pop[q].v)){S[p].push(q);count[q]++;}
   else if(dominates(pop[q].v,pop[p].v)){S[q].push(p);count[p]++;}
  }
  for(let p=0;p<n;p++)if(!count[p]){pop[p].rank=0;fronts[0].push(p);}
  for(let i=0;fronts[i].length;i++){
   const next=[];
   for(const p of fronts[i])for(const q of S[p])if(!--count[q]){pop[q].rank=i+1;next.push(q);}
   fronts.push(next);
  }
  fronts.pop();return fronts;
 }
 function crowding(pop,front){
  for(const i of front)pop[i].crowd=0;
  if(front.length<3){for(const i of front)pop[i].crowd=Infinity;return;}
  const vec=i=>pop[i].v.f||[pop[i].v.cv,0,0,0,0];
  for(let m=0;m<M;m++){
   const order=front.slice().sort((a,b)=>vec(a)[m]-vec(b)[m]);
   const lo=vec(order[0])[m],hi=vec(order.at(-1))[m];
   pop[order[0]].crowd=pop[order.at(-1)].crowd=Infinity;
   if(hi===lo)continue;
   for(let k=1;k<order.length-1;k++)pop[order[k]].crowd+=(vec(order[k+1])[m]-vec(order[k-1])[m])/(hi-lo);
  }
 }
 // 归一化目标向量；结构性失败个体放在 2 处，远离可行区域。
 function normalized(pop){
  const lo=new Array(M).fill(Infinity),hi=new Array(M).fill(-Infinity);
  for(const p of pop)if(p.v.f)for(let m=0;m<M;m++){lo[m]=Math.min(lo[m],p.v.f[m]);hi[m]=Math.max(hi[m],p.v.f[m]);}
  return pop.map(p=>p.v.f?p.v.f.map((x,m)=>hi[m]>lo[m]?(x-lo[m])/(hi[m]-lo[m]):0):new Array(M).fill(2));
 }
 const dist=(a,b)=>{let d=0;for(let m=0;m<M;m++)d+=(a[m]-b[m])**2;return Math.sqrt(d);};
 // SPEA2 精细适应度：F(i)=R(i)+D(i)，D(i)=1/(σ_i^k+2)，k=⌊√(N+N̄)⌋
 function spea2Fitness(U,archiveSize){
  const n=U.length,S=new Array(n).fill(0),R=new Array(n).fill(0);
  const dom=Array.from({length:n},()=>[]);
  for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(i!==j&&dominates(U[i].v,U[j].v)){S[i]++;dom[j].push(i);}
  for(let j=0;j<n;j++)for(const i of dom[j])R[j]+=S[i];
  const z=normalized(U),k=Math.min(n-1,Math.floor(Math.sqrt(n)));
  const D=new Array(n);
  const matrix=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i===j?0:dist(z[i],z[j])));
  for(let i=0;i<n;i++){const row=matrix[i].filter((_,j)=>j!==i).sort((a,b)=>a-b);D[i]=1/((row[k-1]??0)+2);}
  for(let i=0;i<n;i++){U[i].S=S[i];U[i].R=R[i];U[i].D=D[i];U[i].F=R[i]+D[i];}
  return matrix;
 }
 // 环境选择：先复制 F<1 的非支配解；不足则按 F 补足，过多则用 k 近邻截断。
 function spea2Select(U,size,matrix){
  const idx=U.map((_,i)=>i);
  let chosen=idx.filter(i=>U[i].F<1);
  if(chosen.length<size){
   const rest=idx.filter(i=>U[i].F>=1).sort((a,b)=>U[a].F-U[b].F);
   chosen=chosen.concat(rest.slice(0,size-chosen.length));
  }else{
   while(chosen.length>size){
    const lists=chosen.map(i=>chosen.filter(j=>j!==i).map(j=>matrix[i][j]).sort((a,b)=>a-b));
    let worst=0;
    for(let a=1;a<chosen.length;a++){
     const x=lists[a],y=lists[worst];let k=0;
     while(k<x.length&&x[k]===y[k])k++;
     if(k<x.length&&x[k]<y[k])worst=a;
    }
    chosen.splice(worst,1);
   }
  }
  return chosen.map(i=>U[i]);
 }
 function unique(pop){const seen=new Set(),out=[];for(const p of pop){const k=keyOf(p.v);if(!seen.has(k)){seen.add(k);out.push(p);}}return out;}
 function nondominatedFeasible(pop){
  const feas=unique(pop.filter(p=>p.v.feasible));
  return feas.filter(p=>!feas.some(q=>q!==p&&paretoDominates(q.v.f,p.v.f)));
 }

 // NSGA-III：Das-Dennis 参考点、自适应归一化、关联与小生境保留
 function referencePoints(m,H){const out=[];const rec=(left,depth,cur)=>{if(depth===m-1){out.push([...cur,left/H]);return;}for(let i=0;i<=left;i++)rec(left-i,depth+1,[...cur,i/H]);};rec(H,0,[]);return out;}
 function solve(A,b){const n=b.length,a=A.map((r,i)=>[...r,b[i]]);for(let c=0;c<n;c++){let p=c;for(let r=c+1;r<n;r++)if(Math.abs(a[r][c])>Math.abs(a[p][c]))p=r;if(Math.abs(a[p][c])<1e-12)return null;[a[c],a[p]]=[a[p],a[c]];for(let r=0;r<n;r++)if(r!==c){const k=a[r][c]/a[c][c];for(let j=c;j<=n;j++)a[r][j]-=k*a[c][j];}}return a.map((r,i)=>r[n]/r[i]);}
 function nsga3Select(R,N,refs,random){
  const fronts=fastSort(R),S=[];let last=null;
  for(const f of fronts){if(S.length+f.length<=N){S.push(...f);if(S.length===N)break;}else{last=f;break;}}
  if(!last)return S.map(i=>R[i]);
  if(last.some(i=>!R[i].v.feasible))return S.concat(last.slice().sort((a,b)=>R[a].v.cv-R[b].v.cv).slice(0,N-S.length)).map(i=>R[i]);
  const pool=S.concat(last).filter(i=>R[i].v.feasible),ideal=new Array(M).fill(Infinity);
  for(const i of pool)for(let m=0;m<M;m++)ideal[m]=Math.min(ideal[m],R[i].v.f[m]);
  const t=new Map(pool.map(i=>[i,R[i].v.f.map((x,m)=>x-ideal[m])]));
  // 极值点：对每个坐标轴求使 ASF 最小的个体，再由超平面截距确定归一化尺度。
  const extremes=Array.from({length:M},(_,j)=>{let best=null,bv=Infinity;for(const i of pool){const v=Math.max(...t.get(i).map((x,m)=>x/(m===j?1:1e-6)));if(v<bv){bv=v;best=i;}}return t.get(best);});
  const worst=new Array(M).fill(0);for(const i of pool)for(let m=0;m<M;m++)worst[m]=Math.max(worst[m],t.get(i)[m]);
  let a=null;const w=solve(extremes,new Array(M).fill(1));
  if(w&&w.every(x=>x>1e-9)){a=w.map(x=>1/x);if(a.some((x,m)=>!(x>1e-6)||x>worst[m]*1.0001+1e-9))a=null;}
  if(!a)a=worst.map(x=>x>1e-9?x:1);
  const info=new Map();
  for(const i of pool){const z=t.get(i).map((x,m)=>x/a[m]);let bj=0,bd=Infinity;
   refs.forEach((r,j)=>{const rr=r.reduce((u,x)=>u+x*x,0),k=z.reduce((u,x,m)=>u+x*r[m],0)/rr;let d=0;for(let m=0;m<M;m++)d+=(z[m]-k*r[m])**2;if(d<bd){bd=d;bj=j;}});
   info.set(i,{ref:bj,d:Math.sqrt(bd)});}
  const count=new Array(refs.length).fill(0);for(const i of S)if(info.has(i))count[info.get(i).ref]++;
  const left=new Set(last),open=new Set(refs.map((_,j)=>j));
  while(S.length<N){
   let min=Infinity;for(const j of open)min=Math.min(min,count[j]);
   const ties=[...open].filter(j=>count[j]===min),j=ties[Math.floor(random()*ties.length)];
   const members=[...left].filter(i=>info.get(i).ref===j);
   if(!members.length){open.delete(j);continue;}
   const pick=count[j]===0?members.reduce((x,y)=>info.get(y).d<info.get(x).d?y:x):members[Math.floor(random()*members.length)];
   S.push(pick);left.delete(pick);count[j]++;
  }
  return S.map(i=>R[i]);
 }
 // base：nsga2 / spea2 / nsga3；repair：按到达日期修复路线；step：价格档位邻域变异；dedup：表现型去重；ls：模拟退火局部搜索
 const ALGORITHMS={
  'nsga2':{label:'NSGA-II（原版）',base:'nsga2'},
  'spea2':{label:'SPEA2',base:'spea2'},
  'nsga3':{label:'NSGA-III',base:'nsga3'},
  'spea2-r':{label:'SPEA2 + 路线修复',base:'spea2',repair:true},
  'spea2-rs':{label:'SPEA2 + 路线修复 + 邻域变异',base:'spea2',repair:true,step:true},
  'spea2-rsd':{label:'SPEA2 + 修复 + 邻域变异 + 去重',base:'spea2',repair:true,step:true,dedup:true},
  'sa-spea2':{label:'SPEA2 + 修复 + 邻域变异 + 去重 + SA',base:'spea2',repair:true,step:true,dedup:true,ls:true},
  'nsga3-r':{label:'NSGA-III + 路线修复',base:'nsga3',repair:true},
  'nsga3-rs':{label:'NSGA-III + 路线修复 + 邻域变异',base:'nsga3',repair:true,step:true},
  'nsga3-rsd':{label:'NSGA-III + 修复 + 邻域 + 去重',base:'nsga3',repair:true,step:true,dedup:true},
  'nsga3-a':{label:'NSGA-III + 档案',base:'nsga3',archive:true},
  'travel':{label:'改进 NSGA-III（跨代档案与低价初始化）',base:'nsga3',repair:true,step:true,dedup:true,archive:true,cheap:true},
  'improved':{label:'改进 NSGA-III（跨代档案）',base:'nsga3',repair:true,step:true,dedup:true,archive:true}
 };
 const DEFAULTS={pc:0.9,pm:0.3,stepShare:0.5,H:4,lsEvery:5,lsCount:3,lsLength:8,T0:0.08,cooling:0.85,gene:100};

 // 以解码后的实际档位为中心，边界反射，避免最低价跳到最高价。
 function neighbor(x,n,step){
  if(n<=1)return 0;
  const i=x%n,delta=Math.sign(step)*Math.min(n-1,Math.abs(step));
  return i+delta<0||i+delta>=n?Math.max(0,Math.min(n-1,i-delta)):i+delta;
 }
 // 全部可行评价参与档案更新。仅在输出时限制数量，截断不影响后续支配判断。
 function remember(archive,p,full=archive){
  if(!p.v.feasible)return;
  const f=p.v.f;
  for(const q of full){
   const a=q.v.f;
   if(a[0]<=f[0]&&a[1]<=f[1]&&a[2]<=f[2]&&a[3]<=f[3]&&a[4]<=f[4])return;
  }
  let n=0;
  for(const q of archive)if(!paretoDominates(f,q.v.f))archive[n++]=q;
  archive.length=n;archive.push(p);
 }
 function represent(archive,n){
  if(archive.length<=n)return archive.slice();
  const z=normalized(archive),chosen=[],d=new Float64Array(z.length).fill(Infinity);
  function take(i){
   if(d[i]<0)return;
   chosen.push(archive[i]);d[i]=-1;
   for(let k=0;k<z.length;k++)if(d[k]>=0){
    let a=0;for(let m=0;m<M;m++)a+=(z[i][m]-z[k][m])**2;
    if(a<d[k])d[k]=a;
   }
  }
  for(let m=0;m<M&&chosen.length<n;m++){
   let best=0;for(let i=1;i<z.length;i++)if(z[i][m]<z[best][m])best=i;
   take(best);
  }
  while(chosen.length<n){
   let best=0;for(let i=1;i<d.length;i++)if(d[i]>d[best])best=i;
   take(best);
  }
  return chosen;
 }
 // 进化主体：生成器，每代 yield 一次，Node 实验同步迭代，网页异步迭代。
 function* search(s,c,options){
  const o={...DEFAULTS,...options};
  const alg=ALGORITHMS[o.algorithm];
  if(!alg)throw Error('未知算法：'+o.algorithm);
  const ctx=o.ctx||context(s,c),ids=Object.keys(c.cities),N=o.N,maxFE=o.maxFE;
  const random=TravelGA.rng(o.seed),int=n=>Math.floor(random()*n);
  const shuffle=a=>{a=a.slice();for(let i=a.length-1;i;i--){const j=int(i+1);[a[i],a[j]]=[a[j],a[i]];}return a;};
  const nightsOf=id=>c.cities[id].min+int(c.cities[id].max-c.cities[id].min+1);
  const make=()=>({route:shuffle(ids),nights:Object.fromEntries(ids.map(id=>[id,nightsOf(id)])),hotel:Object.fromEntries(ids.map(id=>[id,int(o.gene)])),flight:Array.from({length:ids.length+1},()=>int(o.gene)),offset:int(c.flex+1)});
  const clone=g=>({...g,route:g.route.slice(),nights:{...g.nights},hotel:{...g.hotel},flight:g.flight.slice(),offset:g.offset});
  let fe=0;const cache=new Map(),archive=[];
  const dated=ids.every(id=>c.cities[id].arrivalDate),order=dated?ids.slice().sort((x,y)=>c.cities[x].arrivalDate.localeCompare(c.cities[y].arrivalDate)):ids;
  // 只有日期窗口能证明先后顺序时，才固定路线。
  const uniqueOrder=dated&&order.every((id,i)=>!i||
   Date.parse(c.cities[order[i-1]].arrivalDate)+c.cities[order[i-1]].flex*DAY<Date.parse(c.cities[id].arrivalDate));
  const dates=c.dateOptions;
  const assess=g=>{if(dates)TravelGA.setDate(g,c,g.dateIndex??int(dates.length));
    else if(alg.repair&&uniqueOrder)g.route=order.slice();fe++;const k=JSON.stringify(g);let v=cache.get(k);if(!v){v=evaluate(g,s,c,ctx);cache.set(k,v);if(alg.archive)remember(archive,{g,v});}return {g,v};};
  // 交叉：路线采用单切点顺序交叉，其余基因均匀交叉。
  function crossover(a,b){
   const g=clone(a);
   if(random()<o.pc){
    const cut=int(ids.length)+1,head=a.route.slice(0,cut);
    g.route=head.concat(b.route.filter(id=>!head.includes(id)));
    for(const id of ids)if(random()<.5){g.nights[id]=b.nights[id];g.hotel[id]=b.hotel[id];}
    g.flight=g.flight.map((x,i)=>random()<.5?x:b.flight[i]);
    if(random()<.5){g.offset=b.offset;if(dates)g.dateIndex=b.dateIndex;}
   }
   return g;
  }
  // 变异：五类基因各以概率 pm 发生一次变化。
  function mutate(g,parent){
   if(random()<o.pm&&ids.length>1){const i=int(ids.length),j=int(ids.length);[g.route[i],g.route[j]]=[g.route[j],g.route[i]];}
   if(random()<o.pm){const id=ids[int(ids.length)];g.nights[id]=nightsOf(id);}
   // 邻域变异：候选按价格排序，下标 ±1、±2 即换到相邻价位；其余情况随机重置。
   const move=(x,n)=>alg.step&&n>1&&random()<o.stepShare?neighbor(x,n,(random()<.5?-1:1)*(1+int(2))):int(o.gene);
   if(random()<o.pm){const i=int(g.flight.length);g.flight[i]=move(g.flight[i],parent.legs[i]?.optionCount);}
   if(random()<o.pm){const id=ids[int(ids.length)];g.hotel[id]=move(g.hotel[id],parent.stays.find(t=>t.city===id)?.optionCount);}
   if(random()<o.pm){if(dates)g.dateIndex=int(dates.length);else g.offset=int(c.flex+1);}
   return g;
  }
  const better=(a,b)=>alg.base==='nsga2'?(a.rank<b.rank||a.rank===b.rank&&a.crowd>b.crowd):alg.base==='nsga3'?a.rank<b.rank:a.F<b.F;
  const refs=alg.base==='nsga3'?referencePoints(M,o.H):null;
  const tournament=pool=>{const a=pool[int(pool.length)],b=pool[int(pool.length)];return better(a,b)?a:better(b,a)?b:(random()<.5?a:b);};
  function offspring(pool,count){const out=[];while(out.length<count&&fe<maxFE){const a=tournament(pool);out.push(assess(mutate(crossover(a.g,tournament(pool).g),a.v)));}return out;}
  // 模拟退火局部搜索：在随机权重的加权和上，对酒店、航班或出发偏移做 ±1 邻域移动。
  function localSearch(archive){
   const pool=[],elite=archive.filter(p=>p.v.feasible);
   if(!elite.length)return pool;
   const lo=new Array(M).fill(Infinity),hi=new Array(M).fill(-Infinity);
   for(const p of elite)for(let m=0;m<M;m++){lo[m]=Math.min(lo[m],p.v.f[m]);hi[m]=Math.max(hi[m],p.v.f[m]);}
   for(let chain=0;chain<o.lsCount&&fe<maxFE;chain++){
    const w=Array.from({length:M},()=>-Math.log(1-random()));const sum=w.reduce((a,b)=>a+b,0);
    const score=v=>v.feasible?v.f.reduce((t,x,m)=>t+w[m]/sum*(hi[m]>lo[m]?(x-lo[m])/(hi[m]-lo[m]):0),0):10+v.cv;
    let cur=elite[int(elite.length)],T=o.T0;
    for(let step=0;step<o.lsLength&&fe<maxFE;step++){
     const g=clone(cur.g),r=random(),dir=random()<.5?-1:1;
     if(r<.4){const id=ids[int(ids.length)];g.hotel[id]=(g.hotel[id]+dir+o.gene)%o.gene;}
     else if(r<.8){const i=int(g.flight.length);g.flight[i]=(g.flight[i]+dir+o.gene)%o.gene;}
     else if(dates)g.dateIndex=(g.dateIndex+dir+dates.length)%dates.length;
     else g.offset=Math.max(0,Math.min(c.flex,g.offset+dir));
     const next=assess(g);pool.push(next);
     const delta=score(next.v)-score(cur.v);
     if(delta<=0||random()<Math.exp(-delta/T))cur=next;
     T*=o.cooling;
    }
   }
   return pool;
  }
  let P=[];
  // 以计划顺序试探每个日期的最低价组合，再逐段尝试次低价；至少三分之二保持随机初始化。
  if(dates){
   // Start with a cheap representative of each fully priced date combination.
   // Spread seeds across the date window when population size is limited.
   const count=Math.min(dates.length,N,maxFE);
   for(let i=0;i<count;i++){
    const index=count===1?0:Math.round(i*(dates.length-1)/(count-1));
    P.push(assess({dateIndex:index,hotel:Object.fromEntries(ids.map(id=>[id,0])),flight:Array(ids.length+1).fill(0)}));
   }
  }else if(alg.cheap){
   const cap=Math.min(Math.floor(N/3),maxFE);
   for(let k=-1;k<ids.length+1&&P.length<cap;k++){
    for(let offset=0;offset<=c.flex&&P.length<cap;offset++){
     const g={route:order.slice(),offset,nights:{},hotel:{},flight:Array(ids.length+1).fill(0)};
     for(const id of ids){g.nights[id]=c.cities[id].min;g.hotel[id]=0;}
     if(k>=0)g.flight[k]=1;
     P.push(assess(g));
    }
   }
  }
  while(P.length<N&&fe<maxFE)P.push(assess(make()));
  let A=[],gen=0,extra=[];
  const pop=()=>alg.base==='spea2'?A:P;
  const output=()=>nondominatedFeasible(alg.base==='spea2'?A:P.filter(p=>p.rank===0));
  if(alg.base!=='spea2'){const fronts=fastSort(P);for(const f of fronts)crowding(P,f);}
  while(true){
   if(alg.base==='nsga2'){
    if(gen>0){
     const Q=offspring(P,N);
     let R=[...P,...Q,...extra];
     if(alg.dedup){const u=unique(R);if(u.length>=N)R=u;}
     const fronts=fastSort(R);const next=[];
     for(const f of fronts){
      crowding(R,f);
      if(next.length+f.length<=N)next.push(...f.map(i=>R[i]));
      else{next.push(...f.slice().sort((a,b)=>R[b].crowd-R[a].crowd).slice(0,N-next.length).map(i=>R[i]));break;}
     }
     P=next;const fs=fastSort(P);for(const f of fs)crowding(P,f);
    }
   }else if(alg.base==='nsga3'){
    if(gen>0){
     let R=[...P,...offspring(P,N),...extra];
     if(alg.dedup){const u=unique(R);if(u.length>=N)R=u;}
     P=nsga3Select(R,N,refs,random);fastSort(P);
    }
   }else{
    let U=[...P,...A,...extra];
    if(alg.dedup){const u=unique(U);if(u.length>=Math.min(N,U.length))U=u;}
    const matrix=spea2Fitness(U,N);
    A=spea2Select(U,N,matrix);
   }
   extra=[];
   const saved=alg.archive?archive.slice():null;
   if(o.keepArchive&&saved&&fe>=maxFE)ctx.finalArchive=saved;
   let shown=saved?null:output();
   yield {gen,fe,get front(){return shown??=represent(saved,N);},population:pop(),archiveSize:saved?.length};
   if(fe>=maxFE)break;
   gen++;
   if(alg.base==='spea2')P=offspring(A,N);
   if(alg.ls&&gen%o.lsEvery===0)extra=localSearch(pop());
  }
  return {gen,fe};
 }
 function runSync(s,c,options,onStep=null){
  let last=null;
  for(const step of search(s,c,options)){last=step;if(onStep)onStep(step);}
  return last;
 }

 function budgetSuggestion(candidate,c,plans){
  if(plans.length||!candidate||c.positionNotice)return null;
  const {g,v}=candidate;
  // Mobility 只为可行方案做出发时刻复核，不能把待复核的班次视为已能衔接。
  if(c.routing?.source==='regional'&&v.stays.some(st=>
   ['柏林 BVG','瑞士公共交通'].includes(c.routing.tables?.[st.city]?.source)&&
   st.schedule?.days.some(d=>d.legs.some(l=>l.minutes&&l.edge))))return null;
  const budget=c.budget,cost=v.cost,cents=Math.round(budget*100);
  if(cents/100!==budget)return null;
  return {budget,cost,gap:(Math.round(cost*100)-cents)/100,g,v};
 }
 // 只接受覆盖当前所有站点的选择编号。按新快照重新解码，不接收旧金额或评分。
 function readBudgetSeed(g,c){
  if(!g||c.positionNotice)return null;
  const ids=Object.keys(c.cities),index=x=>Number.isSafeInteger(x)&&x>=0;
  if(!Array.isArray(g.route)||g.route.length!==ids.length||!ids.every(id=>g.route.includes(id))||
    !Array.isArray(g.flight)||g.flight.length!==ids.length+1||
    !index(g.offset)||g.offset>c.flex||!g.nights||!g.hotel)return null;
  const flight=Array.from(g.flight);
  if(!flight.every(index))return null;
  for(const id of ids){
   const n=g.nights[id],rule=c.cities[id];
   if(!index(n)||n<rule.min||n>rule.max||!index(g.hotel[id]))return null;
  }
  const select=field=>Object.fromEntries(ids.map(id=>[id,g[field][id]]));
  const seed={route:g.route.slice(),flight,hotel:select('hotel'),nights:select('nights'),offset:g.offset};
  if(c.dateOptions){
   if(!index(g.dateIndex)||!c.dateOptions[g.dateIndex])return null;
   seed.dateIndex=g.dateIndex;
  }else if(g.dateIndex!==undefined)return null;
  return seed;
 }
 // 网页入口：与 TravelGA.optimize 返回相同结构，额外附带目标说明与算法名。
 async function optimize(snapshot,c,progress=()=>{}){
  TravelGA.checkConfig(snapshot,c);
  const g=readBudgetSeed(c.budgetSeed,c),budgetSeedEvaluations=g?1:0;
  if(c.budgetSeed!==undefined){c={...c};delete c.budgetSeed;}
  const s=attachGeo(snapshot),ctx=context(s,c);
  // 复核在搜索结束后独立执行，不消耗种群名额、随机序列或迭代的评价次数。
  if(c.mode==='single'){
   const result=await TravelGA.optimize(s,c,progress,g=>evaluate(g,s,c,ctx)),plans=result.plans.slice(0,1);
   if(g){
    const v=evaluate(g,s,c,ctx),best=plans[0]?.v;
    if(v.feasible&&(!best||v.cost<best.cost||v.cost===best.cost&&paretoDominates(v.f,best.f)))plans[0]={g,v};
   }
   return {...result,plans,diagnostics:plans.length?[]:result.diagnostics,budgetSeedEvaluations,
    budgetSuggestion:budgetSuggestion(ctx.overBudget,c,plans),comparable:ctx.comparable};
  }
  const algorithm=c.mode==='nsga2'?'nsga2':'travel';
  const maxFE=c.population*c.generations,history=[];
  let last=null,steps=0;
  for(const step of search(s,c,{algorithm,ctx,N:c.population,maxFE,seed:c.seed,keepArchive:!!g})){
   last=step;
   history.push({generation:step.gen,best:step.front.length?Math.min(...step.front.map(p=>p.v.cost)):null,feasible:step.population.filter(p=>p.v.feasible).length});
   if(++steps%5===0){progress(Math.min(1,step.fe/maxFE));await new Promise(r=>setTimeout(r,0));}
  }
  const plans=last.front.slice();
  // 即使最终列表经过截取，被完整档案支配的原组合也不应重新进入列表。
  if(g)remember(plans,{g,v:evaluate(g,s,c,ctx)},ctx.finalArchive);
  plans.sort((a,b)=>a.v.cost-b.v.cost||a.v.transport-b.v.transport);
  const failed=last.population.slice().sort((a,b)=>a.v.cv-b.v.cv)[0];
  return {plans,history,budgetSeedEvaluations,budgetSuggestion:budgetSuggestion(ctx.overBudget,c,plans),evaluations:last.fe,diagnostics:!plans.length&&failed?failed.v.reasons:[],config:c,source:snapshot.source,capturedAt:snapshot.capturedAt,seed:c.seed,
   algorithm,algorithmLabel:ALGORITHMS[algorithm].label,comparable:ctx.comparable,archiveSize:last.archiveSize,objectives:ctx.comparable?OBJECTIVES:OBJECTIVES.filter(o=>o.key!=='commute').map(o=>o.key==='play'?{...o,label:'可用时段'}:o),commuteKnown:plans.every(p=>p.v.commuteKnown)};
 }

 // 实验用合成算例：真实城市与景点的近似坐标，合成航班与酒店报价。
 function benchmark(name='M',start='2027-03-01'){
  const plans={S:[['杭州',3],['成都',3]],M:[['杭州',3],['成都',2],['西安',3]],L:[['杭州',2],['成都',3],['西安',2],['厦门',3]]};
  const stops=plans[name];if(!stops)throw Error('未知算例：'+name);
  const iso=t=>new Date(t).toISOString().slice(0,10),day=(n,base=start)=>iso(Date.parse(base+'T00:00:00Z')+n*DAY);
  const clock=(d,h)=>`${d} ${String(Math.floor(h)).padStart(2,'0')}:${String(Math.round((h%1)*60)).padStart(2,'0')}`;
  const cities=[{id:'HOME',name:'北京',x:12,y:60},...stops.map(([n],i)=>({id:'C'+(i+1),name:n,x:30+i*18,y:20+(i%2)*40}))];
  const total=stops.reduce((t,[,n])=>t+n,0),flex=1;
  const center=id=>placeOf(cities.find(c=>c.id===id).name).center;
  const slots=[[6.75,0,.62],[8,0,.8],[10,0,1.08],[12.5,0,1.15],[14.5,0,1],[17,0,1.05],[19.5,0,.86],[9,1,.6],[13,1,.55]];
  const flights=[],hotels=[],attractions=[];
  for(let d=-1;d<=total+flex+1;d++){
   const date=day(d);
   for(const a of cities)for(const b of cities)if(a!==b){
    const dist=km(center(a.id),center(b.id)),base=300+.55*dist,dur=.75+dist/780;
    slots.forEach(([h,stop,factor],k)=>{
     const arr=h+dur+stop*2.2;if(arr>23.9)return;
     const noise=.85+(hash(date+a.id+b.id+k)%300)/1000;
     flights.push({id:`${a.id}-${b.id}-${date}-${k}`,number:`MO${(hash(a.id+b.id+k)%9000)+1000}`,airline:'合成航司',from:a.id,to:b.id,
      departure:clock(date,h),arrival:clock(date,arr),connections:stop,price:Math.round(base*factor*noise/10)*10});
    });
   }
  }
  const rings=[0.8,1.6,2.6,4,6,8.5,12,16];
  for(const c of cities.slice(1)){
   const place=placeOf(c.name);
   for(const [n,lat,lon] of place.spots)attractions.push({city:c.id,name:n,lat,lon});
   rings.forEach((r,k)=>{
    const [lat,lon]=offset(place.center,r,(hash(c.name+k)%628)/100),tier=hash(c.name+'t'+k)%3;
    const nightly=150+520*Math.exp(-r/5)+tier*45;
    for(let d=-1;d<=total+flex+1;d++){
     const date=day(d),weekday=new Date(date+'T00:00:00Z').getUTCDay(),weekend=weekday===5||weekday===6?1.15:1;
     hotels.push({city:c.id,hotel:'H'+k,name:`${c.name}·H${k+1}（距市中心${r}km）`,date,lat,lon,price:Math.round(nightly*weekend*(.95+(hash(date+c.id+k)%100)/1000))});
    }
   });
  }
  const snapshot={schema:1,mode:'imported',source:`合成算例 ${name}：城市与景点为近似真实坐标，航班与酒店报价为合成数据`,capturedAt:start,currency:'CNY',timezone:'Asia/Shanghai',cities,flights,hotels,attractions,activities:[]};
  const local=260,config={home:'HOME',start,end:day(total+flex),budget:0,flex,leave:5,arrive:24,rest:6,connections:1,ground:.75,buffer:1,mode:'multi',population:60,generations:100,seed:1,cities:{}};
  let at=0,sumBudget=0;
  stops.forEach(([,n],i)=>{
   const id='C'+(i+1),from=i?'C'+i:'HOME';
   const fare=300+.55*km(center(from),center(id)),mid=150+520*Math.exp(-4/5)+45;
   const budget=Math.round((fare+n*mid+n*local)*1.05/10)*10;sumBudget+=budget;
   config.cities[id]={name:stops[i][0],arrivalDate:day(at),departureDate:day(at+n),min:n,max:n,flex,play:6*n,budget,expectedLocalSpend:n*local};
   at+=n;
  });
  config.budget=Math.round((sumBudget+300+.55*km(center('C'+stops.length),center('HOME')))*1.0/10)*10;
  return {name,snapshot,config};
 }

 return {neighbor,referencePoints,nsga3Select,OBJECTIVES,ALGORITHMS,DEFAULTS,PLACES,evaluate,context,attachGeo,dominates,paretoDominates,fastSort,crowding,spea2Fitness,spea2Select,nondominatedFeasible,search,runSync,optimize,benchmark,km,dailyCommute};
});
