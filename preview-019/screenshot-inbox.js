(() => {
  const key=screenshotKey;
  const box=document.createElement('section');
  box.className='card';
  box.innerHTML='<h2>截图报价</h2><details class="help"><summary>如何识别和估算？</summary><p>在携程结果页打开行间扩展。本机版可用 ChatGPT 识别截图，请先遮挡个人信息，再逐条核对识别结果。</p><p>机票按单人展示价估算。酒店按一间房的整段价，或按每晚价乘以晚数估算。税费须另核。</p></details><details id="quoteAudit"></details><div class="shot-list"></div>';
  extPanel.before(box);
  const list=box.querySelector('.shot-list');
  const batches=storedScreenshotBatches;
  function refreshInputs() {
    quoteRevision++;
    try { reportPrices(inspectPricing(),'pending'); }
    catch (err) { reportPrices(null,'blocked','',null,err.message); }
  }
  let since;
  window.addEventListener('travel-config-change',()=>{
    if(since!==snapshot.freshSearchSince){
      since=snapshot.freshSearchSince;
      try{draw()}catch{list.replaceChildren()}
    }
    refreshInputs();
  });
  document.querySelector('aside').addEventListener('change',refreshInputs);
  $('qList').addEventListener('click',refreshInputs);
  window.addEventListener('storage',e=>{if(e.key===key||e.key===null){draw();invalidate();refreshInputs();}});

  function fill(b,r){
    const t=extPlan().tasks.find(t=>t.url===b.task.url);
    if(!t)throw Error('当前行程的城市或日期与截图不一致，请核对查询设置。');
    quoteOptions();$('qType').value=t.type;$('qType').onchange();
    $('qProvider').value='携程';$('qUrl').value=t.url;$('qRaw').value=r.raw;
    $('qPrice').value='';$('qConfirmed').checked=false;$('qBasis').value='';
    $('qTime').value=new Date(Date.parse(b.capturedAt)-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16);
    if(t.type==='flight'){
      $('qFrom').value=t.from;$('qTo').value=t.to;$('qNumber').value=r.number;$('qAirline').value=r.name;
      $('qDeparture').value=r.times[0]?t.date+'T'+r.times[0].replace('：',':'):'';
      $('qArrival').value='';$('qConnections').value='';
    }else{
      $('qCity').value=t.city;$('qHotelName').value=r.name;$('qRoomType').value=r.vision?.roomType||'';
      $('qCheckIn').value=t.checkIn;$('qCheckOut').value=t.checkOut;
    }
    $('qPrice').scrollIntoView({block:'center'});$('qPrice').focus();
  }
  function draw(){
    list.replaceChildren();
    for(const b of currentScreenshotBatches()){
      if(!b?.task||!Array.isArray(b.rows))continue;
      const group=document.createElement('details'),title=document.createElement('summary'),t=b.task;
      title.textContent=(t.type==='flight'?t.fromName+' → '+t.toName+' '+t.date:t.cityName+' '+t.checkIn+' 至 '+t.checkOut)+' · '+b.rows.length+' 条 · '+b.frames+(b.captureMode==='hotel-rank'?' 张 · ':' 屏 · ')+b.coverage;
      group.append(title);
      for(const entry of b.rows){
        const r=entry&&typeof entry==='object'?entry:{};
        const item=document.createElement('details'),label=document.createElement('summary'),raw=document.createElement('pre'),use=document.createElement('button');
        label.textContent=['第'+r.frame+(b.captureMode==='hotel-rank'?'名':'屏'),r.number,r.name,r.score&&r.score+'分',...(Array.isArray(r.times)?r.times:[]),...(Array.isArray(r.prices)?r.prices:[]).map(p=>(b.captureMode==='hotel-rank'&&!b.currentPriceChecked?'OCR 金额待核对 ¥':'¥')+p)].filter(Boolean).join(' · ');
        raw.textContent=r.raw||'文字未识别，请核对截图';raw.style.whiteSpace='pre-wrap';
        if(b.captureMode==='vision'){
          const problems=TravelVision.diagnostics(t,r.vision);
          const unit={per_stay:'每间整段',per_night:'每间每晚',per_person:'单人',other:'其他'};
          const tax={unknown:'未知',excluded:'不含税',included:'含税'};
          raw.textContent=[r.vision?.roomType,unit[r.vision?.priceUnit]||'计价单位未知','税费：'+(tax[r.vision?.tax]||'未知'),
            problems.join('；'),r.raw,'原图与逐字段校对保存在采集此截图的本机扩展中。'].filter(Boolean).join('\n');
        }
        use.textContent='填入报价核对表';use.onclick=()=>{try{fill(b,r);}catch(e){label.textContent=e.message;}};
        item.append(label,raw,use);group.append(item);
      }
      list.append(group);
    }
  }
  window.addEventListener('message',e=>{
    if(e.source!==window||e.origin!==location.origin||e.data?.channel!=='xingjian-ocr-inbox')return;
    let result;
    try{
      const b=e.data.batch;const task=TravelQuery.checkTask(b.task);
      if(typeof b.id!=='string'||!b.id||!Number.isFinite(Date.parse(b.capturedAt))||!Array.isArray(b.rows))throw Error('截图识别数据无效。');
      if(b.captureMode==='vision'){
        TravelVision.validate(task.type,{rows:b.rows.map(r=>r.vision)});
        for(const row of b.rows)if(row.originalVision!=null)TravelVision.validate(task.type,{rows:[row.originalVision]});
      }
      const all=batches().filter(x=>x?.id!==b.id);all.unshift({...b,task});localStorage.setItem(key,JSON.stringify(all));draw();invalidate();refreshInputs();result={ok:true};
    }catch(err){result={ok:false,error:'未保存截图候选。'+err.message};}
    window.postMessage({channel:'xingjian-ocr-ack',id:e.data.id,result},location.origin);
  });
  try {draw();refreshInputs();} catch(err){reportPrices(null,'blocked','',null,err.message);}
})();
