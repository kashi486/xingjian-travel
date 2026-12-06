'use strict';
(() => {
  const poolKey='xingjian.places.v1';
  let saved=[], example=[], exampleActive=false, teachingSnapshot=null, editing=null;
  function notice(message){ $('placeNotice').textContent=message; }
  try {
    const stored=JSON.parse(localStorage.getItem(poolKey)||'[]');
    if(!Array.isArray(stored)) throw Error('地点池格式错误');
    saved=stored;
  } catch(e) { notice('读取本机地点池失败：'+e.message); }
  const activePool=()=>exampleActive?example:saved;
  const fields={name:'placeName',city:'placeCity',category:'placeCategory',minutes:'placeMinutes',
    lat:'placeLat',lon:'placeLon',address:'placeAddress',open:'placeOpen',close:'placeClose',priority:'placePriority'};
  function edit(place={}) {
    editing=place.id||null;
    const values={city:stations[0]?.name||'',minutes:60,priority:3,...place};
    for(const [key,id] of Object.entries(fields)) $(id).value=values[key]??'';
    $('placeRule').value=place.required?'required':place.excluded?'excluded':'optional';
  }
  function drawPool(){
    $('poolMode').textContent=exampleActive?'正在编辑教学示例地点池。插件发来的地点另存于你的个人地点池。':'个人地点池保存在当前浏览器。已核对的经纬度可用于估算路程；未知地点可先保存。';
    const list=$('placeRows');list.replaceChildren();
    for(const p of activePool()){
      const line=document.createElement('p'),button=document.createElement('button');
      button.type='button';button.textContent='编辑 '+p.name;
      button.onclick=()=>{edit(p);$('placeEditor').open=true;$('placeName').focus();};
      const location=p.locationStatus==='resolved'?[p.lat,p.lon].join(', '):'待补全位置';
      line.title=p.coordinateSource||p.source||'';
      line.append(button,' '+p.city+' · '+location+' · '+(p.required?'必去':p.excluded?'已排除':'备选')+' · '+p.minutes+' 分钟');
      list.append(line);
    }
    if(!activePool().length)list.textContent='暂无地点。可手动添加，或从插件导入景点截图。';
  }
  function drawAnchors(){
    const container=$('dayAnchors'), old=new Map([...container.querySelectorAll('select')].map(s=>[s.id,s.value]));
    container.replaceChildren();
    for(const st of result?.plans[selected]?.v.stays||[]){
      const points=activePool().filter(p=>p.city===st.name.normalize('NFKC').trim().replace(/市$/,'') && p.locationStatus==='resolved');
      if(!points.length)continue;
      for(const w of st.playWindows){
        if(w.start===w.end)continue;
        const group=document.createElement('div');group.className='form two';
        const title=document.createElement('p');title.textContent=w.date+' · '+st.name;container.append(title,group);
        for(const [side,label] of [['start','当日起点'],['end','当日终点']]){
          const wrapper=document.createElement('label'), select=document.createElement('select');
          select.id='anchor-'+st.city+'-'+w.date+'-'+side;
          select.dataset.city=st.name;select.dataset.date=w.date;select.dataset.side=side;
          select.add(new Option(st.hotelLocation?'住宿酒店：'+st.hotel:'酒店位置待补',''));
          for(const p of points)select.add(new Option(p.name,p.id));
          if(points.some(p=>p.id===old.get(select.id)))select.value=old.get(select.id);
          wrapper.append(label,select);group.append(wrapper);
        }
      }
    }
  }
  function preferences(){
    const anchors=new Map();
    for(const s of $('dayAnchors').querySelectorAll('select')){
      const p=activePool().find(p=>p.id===s.value);if(!p)continue;
      const {city,date,side}=s.dataset,key=city+'|'+date, pair=anchors.get(key)||{city,date};
      pair[side]={name:p.name,lat:p.lat,lon:p.lon};
      anchors.set(key,pair);
    }
    return {anchors:[...anchors.values()],start:$('cityStart').value,end:$('cityEnd').value,pace:$('cityPace').value,
      mode:$('cityMode').value,maxKm:$('cityMaxKm').valueAsNumber,maxMinutes:$('cityMaxMinutes').valueAsNumber,
      preferredCategories:$('cityCategories').value.split(/[,，、]/).map(t=>t.trim()).filter(Boolean),
      seed:result?.seed??Number($('seed').value)};
  }
  function line(parent,tag,text){
    const node=document.createElement(tag);node.textContent=text;parent.append(node);return node;
  }
  function drawDays(daily){
    const out=$('dailyOutput');out.replaceChildren();
    for(const c of daily.conflicts)line(out,'p','约束冲突 · '+[c.name,c.reason].filter(Boolean).join('：'));
    for(const day of daily.days){
      const box=document.createElement('details');box.open=!!day.nodes.length;
      line(box,'summary',day.date+' · '+day.city+' · '+day.nodes.length+' 站 · '+day.windowStart+' 至 '+day.windowEnd);
      const segments=day.nodes.map(n=>({start:n.start,kind:1,text:n.start+'–'+n.end+' 游览 '+n.name+'（'+n.minutes+' 分钟）'}));
      for(const l of day.legs)segments.push({start:l.start,kind:0,text:l.start+'–'+l.end+' '+l.from+' → '+l.to+' · 约 '+l.distanceKm.toFixed(1)+' 公里 / '+l.minutes+' 分钟'});
      segments.sort((a,b)=>a.start.localeCompare(b.start)||a.kind-b.kind);
      for(const s of segments)line(box,'div',s.text);
      line(box,'p','游览 '+day.visitMinutes+' 分钟，已知交通 '+day.travelMinutes+' 分钟 / '+day.distanceKm.toFixed(1)+' 公里，途中等候 '+day.waitMinutes+' 分钟。'+(day.anchorKnown?'':'酒店接驳待补。'));
      out.append(box);
    }
    if(daily.unscheduled.length){
      line(out,'h3','未排入的地点');
      for(const p of daily.unscheduled)line(out,'div',p.city+' · '+p.name+'：'+p.reason);
    }
    for(const text of daily.assumptions)line(out,'p',text).className='hint';
  }
  function clearDaily(){
    $('dailyStatus').dataset.state='idle';$('dailyStatus').textContent='生成跨城方案后，可在每站的可用时段内安排景点。';
    $('dailyOutput').replaceChildren();$('dayAnchors').replaceChildren();
    if(exampleActive && snapshot!==teachingSnapshot){exampleActive=false;edit();drawPool();}
  }
  function updateDaily(){
    const route=result?.plans[selected];
    if(!route){clearDaily();return;}
    const banner=$('status'), state=$('dailyStatus');
    if(banner.dataset.dailyPrefix)banner.textContent=banner.dataset.dailyPrefix;
    if(!activePool().length){
      delete route.daily;state.dataset.state='empty';state.textContent='跨城方案已生成。加入景点后可安排每日游览。';
      $('dailyOutput').replaceChildren();return;
    }
    const prefs=preferences();
    const daily=DailyACO.plan(route.v,activePool(),prefs);
    daily.preferences=prefs;
    route.daily=daily;state.dataset.state=daily.status;
    const summary=daily.status==='conflict'?'所选行程存在约束冲突，请核对下列原因。':'所选行程已生成逐日安排，共 '+daily.days.reduce((n,d)=>n+d.nodes.length,0)+' 个游览地点。';
    state.textContent=summary;banner.textContent=daily.status==='conflict'
      ? '跨城层找到 '+result.plans.length+' 个机酒候选。'+summary : (banner.dataset.dailyPrefix||'')+' '+summary;
    drawDays(daily);
  }
  window.addEventListener('travel-plan-cleared',()=>{delete $('status').dataset.dailyPrefix;clearDaily();});
  window.addEventListener('travel-plan-selected',()=>{
    const b=$('status');
    if(!result.dailyBaseStatus)result.dailyBaseStatus=b.textContent;
    b.dataset.dailyPrefix=result.dailyBaseStatus;
    const useExample=result.pricing===teachingSnapshot;
    if(exampleActive!==useExample){exampleActive=useExample;edit();$('dayAnchors').replaceChildren();}
    drawPool();drawAnchors();updateDaily();
  });
  $('regenerateDaily').onclick=updateDaily;
  $('dailySettings').addEventListener('change',updateDaily);
  $('resetPlace').onclick=()=>edit();
  function applyRows(rows,personal){
    // Re-read before merging so a second open tab does not overwrite an older in-memory pool.
    const previous=personal?JSON.parse(localStorage.getItem(poolKey)||'[]'):example;
    const imported=PlacePool.merge(previous,rows);
    const rejected=new Set(imported.issues.filter(i=>i.code==='invalid').map(i=>i.row));
    const count=rows.length-rejected.size;
    if(personal){localStorage.setItem(poolKey,JSON.stringify(imported.places));saved=imported.places;}
    else example=imported.places;
    drawPool();
    if(personal!==exampleActive){drawAnchors();updateDaily();}
    const pending=imported.places.filter(p=>p.locationStatus==='pending').length;
    const report='已处理 '+count+' 条，地点池共 '+imported.places.length+' 处，其中 '+pending+' 处待补全位置。';
    const details=imported.issues.map(i=>'第 '+i.row+' 条（'+i.field+'）：'+i.message);
    notice([report,...details].join(' '));
    return {ok:count>0,count,issues:imported.issues,error:count?undefined:details.join(' ')||'无可导入地点'};
  }
  $('placeForm').onsubmit=e=>{
    e.preventDefault();
    const row={};for(const [key,id] of Object.entries(fields))row[key]=$(id).value.trim();
    if(editing)row.id=editing;
    row.required=$('placeRule').value==='required';row.excluded=$('placeRule').value==='excluded';
    row.source='手动核对';
    try{const report=applyRows([row],!exampleActive);if(report.ok)edit();}catch(err){notice('保存失败：'+err.message);}
  };
  window.addEventListener('message',e=>{
    const m=e.data;
    if(e.source!==window || e.origin!==location.origin || m?.type!=='XINGJIAN_PLACES_IMPORT' || typeof m.requestId!=='string')return;
    let report;
    try{
      if(!Array.isArray(m.rows)||!m.rows.length||m.rows.length>500)throw Error('单批请提交 1 至 500 条地点。');
      report=applyRows(m.rows,true);
      if(exampleActive)notice($('placeNotice').textContent+' 当前显示教学示例，个人地点已另存。');
    }catch(err){report={ok:false,error:err.message};notice('插件地点保存失败：'+err.message);}
    window.postMessage({type:'XINGJIAN_PLACES_SAVED',requestId:m.requestId,...report},location.origin);
  });
  window.addEventListener('storage',e=>{
    if(e.key!==poolKey)return;
    try{saved=JSON.parse(e.newValue||'[]');drawPool();if(!exampleActive){drawAnchors();updateDaily();}}catch(err){notice(err.message);}
  });
  $('loadDualExample').onclick=async()=>{
    if(busy||extBusy)return;
    const fixture=exampleTrip($('start').value||new Date().toISOString().slice(0,10));
    const c=fixture.config;
    for(const key of ['start','end','mode','budget','leave','arrive','rest','ground','buffer','connections','population','generations','seed'])$(key).value=c[key];
    teachingSnapshot=fixture.snapshot;snapshot=teachingSnapshot;setup();stations=[{id:'A',...c.cities.A}];rules();invalidate();
    $('priceSource').value='snapshot';
    const rows=PlacePool.example();rows[0].required=true;
    example=PlacePool.merge([],rows).places;exampleActive=true;edit();drawPool();
    const defaults={cityStart:'09:00',cityEnd:'18:00',cityMode:'transit',cityPace:'normal',cityMaxKm:30,cityMaxMinutes:540,cityCategories:''};
    for(const [id,v] of Object.entries(defaults))$(id).value=v;
    $('dailySettings').open=true;
    await $('run').onclick();
  };
  edit();drawPool();
})();
