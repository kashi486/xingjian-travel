'use strict';

const DailyACO = (() => {
  const DAY = 86400000, MINUTE = 60000;
  const speeds = {walk:4.5, transit:18, car:25};
  const paceStops = {relaxed:3, normal:5, tight:8};
  const clock = minutes => String(Math.floor(minutes/60)).padStart(2,'0') + ':' + String(minutes%60).padStart(2,'0');
  const dateOf = stamp => new Date(stamp).toISOString().slice(0,10);
  // Follow PlacePool's city normalization when matching raw GA and anchor labels.
  const cityKey = name => typeof name==='string' ? name.normalize('NFKC').trim().replace(/市$/,'') : '';
  function minutes(value) {
    if (value === '24:00') return 1440;
    if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return NaN;
    return Number(value.slice(0,2))*60 + Number(value.slice(3));
  }
  function timestamp(value) {
    if (Number.isFinite(value)) return value;
    if (typeof value !== 'string') return NaN;
    const iso = value.replace(' ','T');
    return Date.parse(/(?:Z|[+-]\d{2}:\d{2})$/.test(iso) ? iso : iso+'Z');
  }
  function validLocation(p) {
    return !!p && Number.isFinite(p.lat) && Math.abs(p.lat)<=90 && Number.isFinite(p.lon) && Math.abs(p.lon)<=180;
  }
  function kilometers(a,b) {
    const rad = Math.PI/180;
    const h = Math.sin((a.lat-b.lat)*rad/2)**2 +
      Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((a.lon-b.lon)*rad/2)**2;
    return 12742 * Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))));
  }
  function randomGenerator(seed) {
    let state = (Number(seed) || 0) >>> 0;
    return () => {
      state = (Math.imul(1664525,state) + 1013904223) >>> 0;
      return state/4294967296;
    };
  }
  function legacyWindows(stay,leg,restHours) {
    const arrive = timestamp(stay.arrival), depart = timestamp(leg?.leave);
    if (!Number.isFinite(arrive) || !Number.isFinite(depart) || depart<arrive || depart-arrive>62*DAY) return [];
    const first = Math.floor(arrive/DAY)*DAY, last = Math.floor(depart/DAY)*DAY, result = [];
    for (let day=first; day<=last; day+=DAY) {
      let restEnd = arrive;
      if (day>first) {
        if (Number.isFinite(restHours) && restHours>=0) {
          const sleep = day===first+DAY ? Math.max(day-60*MINUTE,arrive,first+15*60*MINUTE) : day-60*MINUTE;
          restEnd = sleep + restHours*60*MINUTE;
        } else {
          // A legacy result stores the final ready time but no intermediate rest boundaries.
          restEnd = day===last && Number.isFinite(timestamp(stay.ready)) ? timestamp(stay.ready) : day+DAY;
        }
      }
      const end = Math.max(0,Math.min(1200,Math.floor((depart-day)/MINUTE)));
      const start = Math.min(end,Math.max(540,Math.ceil((restEnd-day)/MINUTE),Math.ceil((arrive-day)/MINUTE)));
      result.push({date:dateOf(day),start:clock(start),end:clock(end)});
    }
    return result;
  }
  function makeWindows(value,preferences,dayStart,dayEnd) {
    const result = [];
    for (const [i,stay] of (value.stays||[]).entries()) {
      const windows = stay.playWindows ?? legacyWindows(stay,value.legs?.[i+1],preferences.restHours);
      const hotel = validLocation(stay.hotelLocation)
        ? {...stay.hotelLocation,key:'h'+i,id:null,name:stay.hotel || '酒店'} : null;
      for (const span of windows) {
        const lo=minutes(span.start), hi=minutes(span.end);
        if (!Number.isFinite(lo+hi) || !/^\d{4}-\d{2}-\d{2}$/.test(span.date)) continue;
        const end=Math.min(dayEnd,hi);
        const city=stay.name||stay.city;
        const key=cityKey(city);
        const selected=preferences.anchors?.find(a=>a.date===span.date && (a.city===key || cityKey(a.city)===key));
        const anchor=(location,side,name)=>validLocation(location)
          ? {...location,key:side+result.length,id:null,name:location.name||name} : hotel;
        result.push({date:span.date,city,cityKey:key,
          from:anchor(selected ? selected.start : span.startLocation,'s','当日起点'),
          to:anchor(selected ? selected.end : span.endLocation,'e','当日终点'),
          start:Math.min(end,Math.max(lo,dayStart)),end});
      }
    }
    return result.sort((a,b)=>a.date.localeCompare(b.date)||a.start-b.start);
  }
  // Return the latest permissible start for this exact interval too. A delayed
  // prefix may not cross last admission, a lunch closure or a seasonal boundary.
  function slotsAt(hours,date) {
    if(hours.annualClosures?.includes(date.slice(5)))return [];
    const d=new Date(date+'T00:00:00Z');
    const rule=hours.rules.findLast(r=>(!r.date||r.date===date)&&r.days.includes(d.getUTCDay())&&(!r.months||r.months.includes(d.getUTCMonth()+1)));
    return rule?.slots||[];
  }
  function service(arrival,p,date) {
    const slots=p.hours?.rules?slotsAt(p.hours,date):
      p.openAt<=p.closeAt?[[p.openAt,p.closeAt]]:[[0,p.closeAt],[p.openAt,1440]];
    for(const [open,close,entry=close] of slots){
      const start=Math.max(arrival,open),limit=Math.min(close-p.minutes,entry);
      if(start<=limit)return {start,limit};
    }
    return {start:Infinity,limit:-Infinity};
  }
  function reason(point,code,message) {
    return {id:point.id,name:point.name,city:point.city,required:!!point.required,code,reason:message};
  }
  function plan(value,places=[],preferences={}) {
    const speed=speeds[preferences.mode] ?? speeds.walk;
    const mode=Object.hasOwn(speeds,preferences.mode) ? preferences.mode : 'walk';
    const stopLimit=paceStops[preferences.pace] ?? paceStops.normal;
    const start=minutes(preferences.start??'09:00'), end=minutes(preferences.end??'18:00');
    const maxKm=preferences.maxKm??Infinity, maxMinutes=preferences.maxMinutes??Infinity;
    const assumptions=[
      '距离为 WGS84 经纬度间的大圆直线估算；'+({walk:'步行',transit:'公共交通',car:'驾车'}[mode])+'按 '+speed+' 公里/小时估时，每段向上取整。实际道路、班次及拥堵可能增加耗时。',
      '每日最多 '+stopLimit+' 站。同一自然日的各城市共用距离及外出时长上限。指定起终点位置不同时，即使未安排景点也计入两端间的交通。外出时长含已知接驳、游览及途中等候。',
      '蚁群限定次数搜索，优先满足必去地点，再比较偏好与路程。结果为候选安排。'
    ];
    const table=preferences.table;
    if(mode==='transit'&&!table)throw Error('缺少公交时间表，无法安排。');
    if(mode==='transit')assumptions[0]=table.source==='manual'?'按手动输入的公交总耗时，距离未统计。':table.source!=='AMap'?table.source+' · 参考路线，非实时。':'高德公交换乘，按参考日和出发时刻查询，含接驳与候车。';
    else if(table)assumptions[0]=(table.source==='AMap'?'高德':'OSRM')+' 路网规划，'+(mode==='walk'?'步行':'驾车')+'，分方向取整到分钟。不含实时路况及道路到入口的接驳。';
    function invalid(code,message) {
      return {status:'conflict',days:[],unscheduled:places.map(p=>reason(p,code,message)),conflicts:[{code,reason:message}],assumptions};
    }
    if (!value || value.feasible===false) return invalid('ga_conflict',value?.reasons?.join('；')||'跨城行程不可行');
    if (!Number.isFinite(start+end)||end<=start||!(maxKm>=0)||!(maxMinutes>=0)) return invalid('invalid_preferences','请检查每日起止时间、距离和时长上限。');
    const windows=makeWindows(value,preferences,start,end);
    if (windows.some(w=>!w.from||!w.to)) assumptions.push('缺少酒店或指定端点坐标时，该端与景点之间的交通距离和耗时未知。该日总量只覆盖已知路段。');
    const cities=new Set((value.stays||[]).map(s=>cityKey(s.name||s.city)));
    const preferred=new Set(preferences.preferredCategories||[]);
    const byCity=new Map(), skipped=[];
    for (const [i,p] of places.entries()) {
      const key=cities.has(p.city) ? p.city : cityKey(p.city);
      let issue;
      if (p.excluded) issue=reason(p,'excluded',p.required?'同时设为必去和排除，请调整选择。':'已设为排除。');
      else if (!cities.has(key)) issue=reason(p,'outside_trip','该地点所在城市不在此次跨城行程内。');
      else if (!validLocation(p)) issue=reason(p,'missing_location','缺少有效经纬度，无法估算路程。');
      else if (!Number.isFinite(p.minutes)||p.minutes<=0) issue=reason(p,'invalid_duration','缺少有效的游览时长。');
      const openAt=p.open==null ? 0 : minutes(p.open), closeAt=p.close==null ? 1440 : minutes(p.close);
      if (!issue && !Number.isFinite(openAt+closeAt)) issue=reason(p,'invalid_hours','开放或关闭时刻格式无效。');
      if (issue) { skipped.push(issue); continue; }
      const point={...p,key:'p'+i,minutes:Math.ceil(p.minutes),openAt,closeAt,
        reward:Math.max(1,Math.min(5,Number(p.priority)||3))+(preferred.has(p.category)?3:0)};
      if (!byCity.has(key)) byCity.set(key,[]);
      byCity.get(key).push(point);
    }
    const random=randomGenerator(preferences.seed??42), transfers=new Map(), pheromone=new Map();
    const edge=(from,to)=>from.key+'>'+to.key;
    function transfer(from,to) {
      if (!from||!to) return {km:0,time:0};
      const key=edge(from,to);
      if (!transfers.has(key)) {
        if(table){
          const index=p=>table.index[p.lon.toFixed(6)+','+p.lat.toFixed(6)];
          const route=table.edges[index(from)]?.[index(to)];
          if(!route||!Number.isFinite(route.time)||!Number.isFinite(route.km))throw Error(from.name+' 到 '+to.name+' 缺少路网时间。');
          transfers.set(key,route);
          return route;
        }
        const km=kilometers(from,to);
        const travel={km,time:Math.ceil(km*60/speed)};
        transfers.set(key,travel);
        transfers.set(edge(to,from),travel);
      }
      return transfers.get(key);
    }
    // A selected, located endpoint and its located counterpart imply a mandatory journey.
    // Reserve all such journeys before any ant spends the shared daily allowance on visits.
    const reservations=new Map(), blockedDates=new Set(), anchorConflicts=[];
    for (const w of windows) {
      w.direct=transfer(w.from,w.to);
      if (!w.direct.time) continue;
      if (w.direct.time>w.end-w.start) {
        w.blocked=true;
        anchorConflicts.push({date:w.date,city:w.city,code:'anchor_window',
          reason:w.date+' '+w.city+'：'+w.from.name+'至'+w.to.name+'的直接交通约需 '+w.direct.time+' 分钟，可用时段仅 '+(w.end-w.start)+' 分钟。'});
        continue;
      }
      const reserved=reservations.get(w.date)??{km:0,time:0,stops:0};
      reserved.km+=w.direct.km;reserved.time+=w.direct.time;
      reservations.set(w.date,reserved);
    }
    for (const [date,reserved] of reservations) {
      if (reserved.km<=maxKm && reserved.time<=maxMinutes) continue;
      blockedDates.add(date);
      anchorConflicts.push({date,code:'anchor_budget',
        reason:date+'：各站指定起终点间的直接交通合计约 '+reserved.km.toFixed(2)+' 公里、'+reserved.time+' 分钟，超过每日距离或时长上限。'});
    }
    function emptyDay(w) {
      return {date:w.date,city:w.city,windowStart:clock(w.start),windowEnd:clock(w.end),start:null,end:null,
        anchorKnown:!!w.from && !!w.to,startAnchorKnown:!!w.from,endAnchorKnown:!!w.to,
        startAnchor:w.from?.name??null,endAnchor:w.to?.name??null,
        nodes:[],legs:[],visitMinutes:0,travelMinutes:0,distanceKm:0,waitMinutes:0,elapsedMinutes:0};
    }
    function leg(a,b,travel,begin) {
      const xy=p=>p.lon.toFixed(6)+','+p.lat.toFixed(6);
      return {...(table&&['柏林 BVG','瑞士公共交通'].includes(table.source)?{edge:[table.index[xy(a)],table.index[xy(b)]]}:{}),
        ...(Number.isFinite(travel.fare)?{fare:travel.fare}:{}),...(travel.walkOnly?{walkOnly:true}:{}),
        from:a.name,to:b.name,source:table?.source||(table?'OSRM':'offline'),details:travel.details,distanceUnknown:travel.distanceUnknown,fromId:a.id,toId:b.id,mode,minutes:travel.time,distanceKm:travel.km,
        start:clock(begin),end:clock(begin+travel.time)};
    }
    function buildDay(w,used,budget,greedy) {
      const day=emptyDay(w), trail=[];
      if (w.blocked || blockedDates.has(w.date)) return {day,trail,required:0,reward:0};
      const points=byCity.get(w.cityKey)??[];
      let current=w.from, cursor=w.start, departure=w.start, shiftRoom=Infinity, required=0,reward=0;
      while (day.nodes.length+budget.stops<stopLimit && cursor<w.end) {
        const choices=[];
        let weightSum=0;
        for (const p of points) {
          if (used.has(p.key)) continue;
          const next=transfer(current,p), home=transfer(p,w.to);
          const {start:visit,limit}=service(cursor+next.time,p,w.date), finish=visit+p.minutes;
          if(!Number.isFinite(visit))continue;
          // Delay the existing prefix into an opening-time wait, up to its earliest closing deadline.
          const delay=day.nodes.length ? Math.min(shiftRoom,visit-cursor-next.time) : 0;
          const leave=day.nodes.length ? departure+delay : visit-next.time;
          if (finish+home.time>w.end || budget.time+finish+home.time-leave>maxMinutes ||
              budget.km+day.distanceKm+next.km+home.km>maxKm) continue;
          const link=(current?.key??'start')+'>'+p.key;
          const wait=visit-cursor-next.time-delay;
          const desirability=p.reward*(p.required?9:1)/(1+next.time/20+wait/45);
          const weight=(pheromone.get(link)??1)*desirability;
          choices.push({p,next,visit,limit,finish,leave,delay,link,weight});
          weightSum+=weight;
        }
        if (!choices.length) break;
        let chosen=choices[0];
        if (greedy) {
          for (const alt of choices) if (alt.weight>chosen.weight) chosen=alt;
        } else {
          let ticket=random()*weightSum;
          for (const alt of choices) {chosen=alt;ticket-=alt.weight;if (ticket<=0) break;}
        }
        const {p,next,visit,limit,finish,leave,delay,link}=chosen;
        if (!day.nodes.length) cursor=leave;
        if (delay>0) {
          for (const scheduled of [...day.nodes,...day.legs]) {
            scheduled.start=clock(minutes(scheduled.start)+delay);
            scheduled.end=clock(minutes(scheduled.end)+delay);
          }
          cursor+=delay;shiftRoom-=delay;
        }
        departure=leave;day.start=clock(departure);
        shiftRoom=Math.min(shiftRoom,limit-visit);
        if (current) day.legs.push(leg(current,p,next,cursor));
        day.waitMinutes+=visit-cursor-next.time;
        day.visitMinutes+=p.minutes; day.travelMinutes+=next.time; day.distanceKm+=next.km;
        day.nodes.push({id:p.id,name:p.name,city:p.city,category:p.category,lat:p.lat,lon:p.lon,
          start:clock(visit),end:clock(finish),minutes:p.minutes,required:!!p.required});
        current=p;cursor=finish;
        used.add(p.key);trail.push(link);required+=Number(!!p.required);reward+=p.reward;
      }
      if (day.nodes.length || w.direct.time) {
        if (!day.nodes.length) day.start=clock(departure);
        const back=transfer(current,w.to);
        if (w.to) {day.legs.push(leg(current,w.to,back,cursor));trail.push(edge(current,w.to));}
        cursor+=back.time;day.distanceKm+=back.km;day.travelMinutes+=back.time;
        day.end=clock(cursor);day.elapsedMinutes=cursor-departure;
      }
      return {day,trail,required,reward};
    }
    function better(a,b) {
      if(preferences.planVisits){
        if(!b||a.required!==b.required)return !b||a.required>b.required;
        if(a.visit!==b.visit)return a.visit>b.visit;
        if(a.travel!==b.travel)return a.travel<b.travel;
        return a.time<b.time;
      }
      return !b || a.required>b.required ||
        a.required===b.required && (a.reward>b.reward || a.reward===b.reward &&
           (a.km<b.km-1e-8 || Math.abs(a.km-b.km)<1e-8 && a.time<b.time));
    }
    function ant(greedy) {
      const used=new Set(), perDate=new Map(), dates=windows.map((_,i)=>i);
      if (!greedy) for (let j=dates.length-1;j>0;j--) {
        const k=Math.floor(random()*(j+1));
        [dates[j],dates[k]]=[dates[k],dates[j]];
      }
      const result={used,days:[],trail:[],required:0,reward:0,km:0,time:0,visit:0,travel:0};
      for (const i of dates) {
        const w=windows[i];
        const budget=perDate.get(w.date)??{km:0,time:0,stops:0,...reservations.get(w.date)};
        if (!w.blocked && !blockedDates.has(w.date)) {
          // The full route computed below replaces this window's reserved direct leg.
          budget.km-=w.direct.km;budget.time-=w.direct.time;
        }
        const route=buildDay(w,used,budget,greedy);
        const day=route.day;
        result.days[i]=day;result.trail.push(...route.trail);
        result.required+=route.required;result.reward+=route.reward;
        result.visit+=day.visitMinutes;result.travel+=day.travelMinutes;
        result.km+=day.distanceKm;result.time+=day.elapsedMinutes;
        budget.km+=day.distanceKm;budget.time+=day.elapsedMinutes;budget.stops+=day.nodes.length;
        perDate.set(w.date,budget);
      }
      return result;
    }
    let best=ant(true);
    if (byCity.size && windows.length) {
      for (let round=0;round<12;round++) {
        let champion;
        for (let i=0;i<8;i++) {
          const route=ant(false);
          if (better(route,champion)) champion=route;
          if (better(route,best)) best=route;
        }
        for (const [key,amount] of pheromone) pheromone.set(key,Math.max(0.15,amount*0.78));
        for (const route of [champion,best]) {
          for (const key of route.trail) pheromone.set(key,Math.min(8,(pheromone.get(key)??1)+0.8));
        }
      }
    }
    for (const [city,points] of byCity) {
      const cityWindows=windows.filter(w=>w.cityKey===city);
      const available=cityWindows.filter(w=>!w.blocked && !blockedDates.has(w.date));
      const spans=available.filter(w=>w.end>w.start);
      for (const p of points) {
        if (best.used.has(p.key)) continue;
        const opens=spans.filter(w=>service(w.start,p,w.date).start+p.minutes<=w.end);
        const reachable=opens.filter(w=>transfer(w.from,p).km+transfer(p,w.to).km<=maxKm);
        const fits=reachable.some(w=>{
          const entry=transfer(w.from,p), exit=transfer(p,w.to), begin=service(w.start+entry.time,p,w.date).start;
          return begin+p.minutes+exit.time<=w.end && entry.time+exit.time+p.minutes<=maxMinutes;
        });
        if (cityWindows.length && !available.length) skipped.push(reason(p,'anchor_conflict','指定起终点交通与可用时段或每日上限冲突。'));
        else if (!opens.length) skipped.push(reason(p,'time_window','停留日期的可用时段与开放时间不足以容纳完整游览。'));
        else if (!reachable.length) skipped.push(reason(p,'distance_limit','经该点往返已知起终点的估算距离超过每日上限。'));
        else if (!fits) skipped.push(reason(p,'time_limit','游览及已知往返交通无法同时满足时段和每日时长上限。'));
        else skipped.push(reason(p,'not_selected','与其他地点竞争每日时间、距离或站点名额，本轮搜索未排入。'));
      }
    }
    const conflicts=[...anchorConflicts,...skipped.filter(p=>p.required)];
    return {status:conflicts.length?'conflict':'ok',days:best.days,unscheduled:skipped,conflicts,assumptions};
  }
  return {plan,slotsAt};
})();
if (typeof globalThis!=='undefined') globalThis.DailyACO=DailyACO;
if (typeof module!=='undefined' && module.exports) module.exports=DailyACO;
