'use strict';
// 页面布局层：只整理已有面板的位置和显示，不改变计算与报价逻辑。
(() => {
  const byId = id => document.getElementById(id);
  const setup = document.querySelector('aside');
  const panes = { compare: byId('pane-compare'), demo: byId('pane-demo'), manual: byId('pane-manual'), ext: byId('pane-ext') };
  const tabs = [...document.querySelectorAll('[data-tab]')];

  // 1. 把各脚本注入的面板放进对应的标签页。
  const quotePanel = document.querySelector('.quote-panel');
  const extPanel = document.querySelector('.extension-panel');
  const shotBox = extPanel && extPanel.previousElementSibling?.querySelector('.shot-list') ? extPanel.previousElementSibling : null;
  if (quotePanel) panes.manual.append(quotePanel);
  if (extPanel) panes.ext.append(extPanel);
  if (shotBox) { shotBox.classList.add('shot-panel'); panes.ext.append(shotBox); }
  for (const panel of [quotePanel, extPanel, shotBox]) if (panel) panel.classList.add('embedded');

  // 2. 把很长的说明段落折叠起来，需要时再展开。
  for (const panel of [quotePanel, extPanel, shotBox]) {
    if (!panel) continue;
    const intro = panel.querySelector(':scope > p.hint, :scope > p');
    if (!intro || intro.id || intro.textContent.length < 70) continue;
    const box = document.createElement('details');
    box.className = 'help';
    box.innerHTML = '<summary>查看详细说明</summary>';
    intro.replaceWith(box);
    box.append(intro);
  }

  // 3. 价格来源标签页。
  const badge = byId('modeBadge');
  function syncBadge() {
    badge.hidden = panes.demo.hidden && ['合成数据演示', '合成演示数据'].includes(badge.textContent);
  }
  new MutationObserver(syncBadge).observe(badge, {childList:true});
  function showTab(name, focus = false) {
    for (const tab of tabs) {
      const on = tab.dataset.tab === name;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
      if (on && focus) tab.focus();
    }
    for (const [key, pane] of Object.entries(panes)) pane.hidden = key !== name;
    syncBadge();
  }
  window.showSourceTab = showTab;
  for (const tab of tabs) {
    tab.addEventListener('click', () => showTab(tab.dataset.tab));
    tab.addEventListener('keydown', e => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!step && !['Home','End'].includes(e.key)) return;
      e.preventDefault();
      const i = e.key==='Home'?0:e.key==='End'?tabs.length-1:(tabs.indexOf(tab) + step + tabs.length) % tabs.length;
      showTab(tabs[i].dataset.tab, true);
    });
  }
  const current = typeof snapshot === 'object' && snapshot ? snapshot : {};
  showTab(current.automatic ? 'ext' : current.manual ? 'manual' : current.mode==='demo' ? 'ext' : 'demo');
  // Opening the live panel does not initiate a quote request.
  for (const link of document.querySelectorAll('[data-quote-jump]')) {
    link.addEventListener('click',e=>{
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      showTab('ext');
      byId('tab-ext').focus({preventScroll:true});
    });
  }
  if(new URLSearchParams(location.search).get('route')==='japan')startJapan();
  if(new URLSearchParams(location.search).get('route')==='world')startWorld();

  // 截图候选“填入录入表”时，自动切到手动录入页。
  const qPrice = byId('qPrice');
  if (qPrice) {
    for (const method of ['scrollIntoView', 'focus']) {
      const original = qPrice[method].bind(qPrice);
      qPrice[method] = (...args) => { showTab('manual'); return original(...args); };
    }
  }

  // 4. 第 4 步里的价格来源也属于设置：修改时与第 1 步一样提示重新生成。
  byId('step3').addEventListener('change', e => {
    if (e.target.id === 'priceSource') setup.dispatchEvent(new Event('change'));
  });

  // 5. 结果区：未生成前只显示简短提示；生成后展开并重绘图表。
  const result = byId('itineraryResult');
  const redraw = () => requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  window.addEventListener('travel-plan-selected', () => {
    const wasEmpty = result.classList.contains('is-empty');
    result.classList.remove('is-empty');
    if (wasEmpty) redraw();
  });
  // 配置有变时隐藏旧方案，下一次生成后再展开。
  result.classList.add('is-empty');
  byId('insights').addEventListener('toggle', redraw);

  // 6. 方案很多时（如单目标模式）只先显示前 6 个，其余可展开。
  const plans = byId('plans'), LIMIT = 6;
  const more = document.createElement('button');
  more.type = 'button'; more.className = 'more-plans'; more.hidden = true;
  plans.after(more);
  let expanded = false;
  function fold() {
    const items = [...plans.querySelectorAll('.plan')];
    const activeIndex = items.findIndex(b => b.classList.contains('active'));
    items.forEach((b, i) => { b.hidden = !expanded && i >= LIMIT && i !== activeIndex; });
    more.hidden = items.length <= LIMIT;
    more.textContent = expanded ? '收起' : `显示全部 ${items.length} 个方案`;
  }
  more.addEventListener('click', () => { expanded = !expanded; fold(); });
  new MutationObserver(fold).observe(plans, { childList: true });
  window.addEventListener('travel-plan-cleared', () => {
    expanded = false; result.classList.add('is-empty');
    byId('journeyWarning').hidden=true;
  });

  // 7. 自动查询只拿到部分报价时，逐项列出缺少的报价，点一下即可在“手动录入”里预填补录。
  const missingBox = byId('missingQuotes');
  const missingTasks = () => {
    const gate = typeof autoQuoteGate === 'object' ? autoQuoteGate : null;
    if (!gate || gate.state !== 'incomplete' || !gate.tasks?.length || gate.signature !== extSignature()) return [];
    return TravelQuoteIngest.missingTasks(gate.tasks, snapshot).filter(t=>!window.TravelIntermodal?.covers(t));
  };
  const taskName = t => t.type === 'flight' ? `${t.fromName} → ${t.toName} 航班 · ${t.date}` : `${t.cityName} 酒店 · ${t.checkIn} 至 ${t.checkOut}`;
  let pendingCheckout = null;
  const confirmation = byId('qConfirmed').closest('label').lastChild;
  const genericConfirmation = confirmation.textContent;
  window.addEventListener('travel-route-restored',()=>{
    pendingCheckout=null;confirmation.textContent=genericConfirmation;
    if(byId('fillGuide'))byId('fillGuide').hidden=true;
    for(const el of quotePanel.querySelectorAll('input,textarea')){
      if(el.type==='checkbox')el.checked=false;
      else el.value=el.defaultValue;
    }
    byId('qTime').value=qNow();
    byId('qType').value='flight';byId('qType').onchange();
    byId('qFrom').selectedIndex=0;byId('qTo').selectedIndex=1;
    byId('qCity').selectedIndex=byId('qProvider').selectedIndex=0;
    byId('qMessage').textContent='请按新行程录入机票和住宿报价。';
    resume.hidden=true;renderMissing();
  });
  function fillMissing(t, checkout = null) {
    if (!missingTasks().some(task => task.url === t.url)) return;
    pendingCheckout = checkout ? { gate:autoQuoteGate, task:t, checkout } : null;
    confirmation.textContent = checkout ? '我已核对这家酒店的入住和退房日期、人数、房间数、本人可用的优惠及全部税费（含到店另付费用），表中金额是实际全程总额。' : genericConfirmation;
    showTab('manual');
    quoteOptions();
    const set = (id, value) => { const el = byId(id); if (el) el.value = value; };
    set('qType', t.type); byId('qType').onchange();
    set('qProvider', '携程'); set('qUrl', t.url); set('qBasis', t.type === 'flight' ? '1成人' : '1成人，1间房');
    set('qPrice', ''); byId('qConfirmed').checked = false;
    if (t.type === 'flight') {
      set('qFrom', t.from); set('qTo', t.to);
      for (const id of ['qDeparture', 'qArrival', 'qNumber', 'qAirline']) set(id, '');
      set('qConnections', '0');
    } else {
      set('qCity', t.city); set('qCheckIn', t.checkIn); set('qCheckOut', t.checkOut);
      set('qHotelName', checkout?.name || ''); set('qRoomType', checkout?.roomType || '');
      set('qLat',checkout?.lat??'');set('qLon',checkout?.lon??'');
      if (checkout) {
        set('qPrice',checkout.totalPrice);
        set('qRaw','');
        const detail = new URL('https://hotels.ctrip.com/hotels/detail/');
        for (const [k,v] of Object.entries({cityId:t.cityId,hotelId:checkout.hotel,checkIn:t.checkIn,checkOut:t.checkOut,adult:1,children:0,crn:1})) detail.searchParams.set(k,v);
        if(t.international)detail.searchParams.set('curr','CNY');
        set('qUrl',detail.href);
        const captured = new Date(checkout.capturedAt);
        set('qTime',new Date(captured.getTime()-captured.getTimezoneOffset()*60000).toISOString().slice(0,16));
      }
    }
    // 补录说明放在录入表上方，和光标所在位置在同一屏。
    let msg = byId('fillGuide');
    if (!msg) {
      msg = document.createElement('div'); msg.id = 'fillGuide'; msg.className = 'fill-guide'; msg.setAttribute('role', 'status');
      const anchor = quotePanel?.querySelector('.form');
      anchor ? anchor.before(msg) : panes.manual.prepend(msg);
    }
    msg.hidden = false;
    byId('qMessage').textContent = '';
    msg.replaceChildren();
    if (checkout) {
      const discounts = checkout.accountDiscounts?.length ? '页面列有' + checkout.accountDiscounts.join('、') + '。' : '';
      const observedAt = new Date(checkout.capturedAt).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'});
      msg.append(`正在核对：${checkout.name} · ${checkout.roomType}，整段在线支付 ¥${checkout.totalPrice}（${observedAt} 采集）。`,document.createElement('br'),
        discounts + '请在酒店页核实当前价格、税费、到店另付费用和本人可用的优惠。将含税的实际全程总额填入下方，核对后勾选并保存。');
    } else msg.append(`正在补录：${taskName(t)}。`, document.createElement('br'),
      t.type === 'flight' ? (t.international?'请按起飞地和落地地的当地日期与时刻录入，确保落地日与入住日或返程期限一致，并核对航班号、航空公司和人民币含税总价。':'打开下面的携程查询页，挑一个当天到达的航班，照录起飞/到达时间、航班号、航空公司和含税总价。')
                          : '打开下面的携程查询页，挑一家酒店，照录酒店全名和这几晚的含税总价。');
    const link = document.createElement('a');
    link.href = checkout ? byId('qUrl').value : t.url; link.target = '_blank'; link.rel = 'noopener'; link.textContent = checkout ? '打开这家酒店核对 ↗' : '打开携程查询页 ↗';
    msg.append(document.createElement('br'), link);
    const first = byId(t.type === 'flight' ? 'qDeparture' : 'qHotelName');
    first.scrollIntoView({ block: 'center' }); first.focus({ preventScroll: true });
  }
  function renderMissing() {
    const tasks = missingTasks();
    const wasOpen = missingBox.querySelector('details')?.open;
    missingBox.hidden = !tasks.length;
    missingBox.replaceChildren();
    if (!tasks.length) return;
    const head = document.createElement('p');
    head.textContent = TravelQuoteIngest.reviewMessage(tasks, snapshot) ? '选择要核对的住宿报价' : `还缺 ${tasks.length} 项报价。可以用扩展重试，也可以点下面的航班或酒店补录。`;
    const retry = document.createElement('button');
    retry.type = 'button';
    const candidates=(snapshot.hotelCheckoutCandidates||[]).filter(TravelQuoteIngest.ctripCandidate);
    const reference=byId('priceSource').value==='auto' && candidates.length>0;
    const toRetry=reference?TravelQuoteIngest.missingReferenceTasks(tasks,snapshot):tasks;
    retry.textContent = reference?`重试缺少的 ${toRetry.length} 项参考报价`:`重试缺少的 ${tasks.length} 项报价`;
    retry.hidden=!toRetry.length;
    if(reference && toRetry.length)head.textContent='自动排程还缺 '+toRetry.length+' 项报价，可重试或逐项补录。';
    retry.addEventListener('click', () => { showTab('ext'); byId('extQuery').click(); });
    if(toRetry.length)missingBox.append(head, retry);
    const optional=tasks.filter(t=>!toRetry.includes(t));
    const reviewGroup=document.createElement('details');
    if(optional.length){
      const summary=document.createElement('summary');
      summary.textContent='核对 '+optional.length+' 段住宿的税费和优惠';
      reviewGroup.append(summary);
      reviewGroup.open=!!wasOpen;
    }
    for (const t of tasks) {
      const group=optional.includes(t)?reviewGroup:missingBox;
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = '补录 · ' + taskName(t);
      b.addEventListener('click', () => fillMissing(t));
      group.append(b);
      if (t.type === 'hotel') for (const row of candidates) {
        if (row.city !== t.city || row.checkIn !== t.checkIn || row.checkOut !== t.checkOut) continue;
        const review = document.createElement('button');
        review.type = 'button'; review.textContent = `核对这笔结算价 · ${row.name} · ${row.roomType} · ¥${row.totalPrice}`;
        review.addEventListener('click', () => fillMissing(t,row));
        group.append(review);
      }
    }
    if(optional.length)missingBox.append(reviewGroup);
  }
  // The restore prompt and the button must use the same regional storage key.
  const resume = document.createElement('button');
  resume.type = 'button'; resume.hidden = true;
  missingBox.before(resume);
  function syncResume() {
    resume.hidden = true;
    if (extBusy || snapshot.automatic) return;
    try {
      const saved = JSON.parse(localStorage.getItem(quoteStorageKey()) || 'null')?.snapshot;
      if (!saved?.automatic || saved.automaticReady || !saved.automaticTasks?.length) return;
      resume.textContent = isInternational() ? (quoteStorageKey().endsWith('.jp')?'恢复上次日本机酒报价':'恢复上次境外机酒报价') : '继续上次未完成的行程';
      resume.hidden = false;
    } catch { /* Manual restore displays its validation error if the saved data is invalid. */ }
  }
  resume.addEventListener('click', () => byId('qRestore').click());
  window.addEventListener('travel-config-change', syncResume);
  byId('homeRegion').addEventListener('change', syncResume);
  byId('extQuery').addEventListener('click', () => { resume.hidden = true; });
  syncResume();
  byId('qRestore').addEventListener('click', () => {
    renderMissing();
    if (!autoQuoteGate || autoQuoteGate.state !== 'incomplete' || autoQuoteGate.signature !== extSignature()) return;
    const review = TravelQuoteIngest.reviewMessage(autoQuoteGate.tasks, snapshot);
    if (review) {
      byId('status').className = '';
      byId('status').textContent = review;
      byId('extStatus').textContent = '已恢复本机记录。' + review;
    }
  });
  window.addEventListener('travel-intermodal-change',renderMissing);
  new MutationObserver(renderMissing).observe(byId('status'), { childList: true, characterData: true, subtree: true });
  function refreshEditedQuotes(afterSave) {
    const gate = autoQuoteGate;
    if (!snapshot.automatic || !gate?.tasks?.length || !['ready','incomplete'].includes(gate.state) ||
        gate.signature !== extSignature() || gate.signature !== snapshot.automaticSignature) return;
    const wasIncomplete = gate.state === 'incomplete';
    gate.missing = TravelQuoteIngest.missingFromSnapshot(gate.tasks,snapshot);
    snapshot.automaticMissing = gate.missing;
    snapshot.automaticReady = !gate.missing.length;
    gate.state = snapshot.automaticReady ? 'ready' : 'incomplete';
    manualBadge();
    let warning = '';
    try { writeLocal(); } catch (error) { warning = error.message; }
    if (wasIncomplete && snapshot.automaticReady && afterSave) {
      byId('status').className = '';
      byId('status').textContent = '缺少的报价都补齐了。';
      runCollectedQuotes('缺少的报价都补齐了。', warning).catch(error => { byId('status').textContent = error.message; });
    } else if (!snapshot.automaticReady) {
      const message = '还缺 ' + gate.missing.length + ' 项报价：' + gate.missing.join('；') + '。' + warning;
      byId('status').textContent = byId('extStatus').textContent = message;
    }
    renderMissing();
  }
  byId('qSave').addEventListener('click', e => {
    if (!pendingCheckout) return;
    const {gate,task:t,checkout} = pendingCheckout;
    if (gate === autoQuoteGate && gate.signature === extSignature() && gate.state === 'incomplete' &&
        snapshot.hotelCheckoutCandidates?.includes(checkout) && byId('qType').value === 'hotel' &&
        byId('qCity').value === t.city && byId('qCheckIn').value === t.checkIn && byId('qCheckOut').value === t.checkOut) return;
    e.stopImmediatePropagation(); byId('qConfirmed').checked = false;
    byId('qMessage').textContent = '行程、日期或报价已变化，请重新查询或重新选择本次要核对的报价。';
  },true);
  byId('qSave')?.addEventListener('click', () => {
    if (!/已保存/.test(byId('qMessage').textContent)) return;
    pendingCheckout = null; confirmation.textContent = genericConfirmation;
    if (byId('fillGuide')) byId('fillGuide').hidden = true;
    refreshEditedQuotes(true);
  });
  byId('qList')?.addEventListener('click', e => {
    if (e.target.closest('[data-delete-quote]')) refreshEditedQuotes(false);
  });
  renderMissing();

  // 8. 顶部步骤导航高亮当前所在步骤。
  const links = [...document.querySelectorAll('[data-nav]')];
  // 以页头下方的步骤为准，结果区算作第 4 步。
  const sections = [['step1', 'step1'], ['places', 'places'], ['step2', 'step2'], ['step3', 'step3'], ['itineraryResult', 'step3']].map(([id, nav]) => [byId(id), nav]);
  let ticking = false;
  function markStep() {
    ticking = false;
    const line = Math.min(innerHeight * .4, 190);
    let active = null, distance = Infinity;
    for (const [el, nav] of sections) {
      const box = el.getBoundingClientRect();
      if (!box.height) continue;
      const d = box.top > line ? box.top - line : box.bottom < line ? line - box.bottom : 0;
      if (d < distance || (d === distance && nav !== 'step1')) { distance = d; active = nav; }
    }
    // On tall screens both final anchors can land at the same scroll position.
    if (Math.ceil(scrollY + innerHeight) >= document.documentElement.scrollHeight - 2) {
      const atPrices = location.hash === '#step2' &&
        byId('step2').getBoundingClientRect().top >= document.querySelector('.topbar').offsetHeight - 1;
      active = atPrices ? 'step2' : 'step3';
    }
    for (const link of links) link.classList.toggle('active', link.dataset.nav === active);
  }
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(markStep); } }, { passive: true });
  addEventListener('resize', markStep);
  addEventListener('hashchange', markStep);
  new ResizeObserver(markStep).observe(byId('setup'));
  markStep();
})();
