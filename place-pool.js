'use strict';
(function (root) {
  // WGS84 landmark reference points. See the P625 statements in the cited records;
  // these points represent the landmarks, not specific visitor entrances.
  const catalog = [
    { name:'灵隐寺', lat:30.242778, lon:120.096667, category:'寺庙', wikidata:'Q1070228', minutes:90 },
    { name:'雷峰塔', lat:30.233889, lon:120.145, category:'古迹', wikidata:'Q1155765', minutes:60 },
    { name:'保俶塔', lat:30.263333, lon:120.143611, category:'古迹', wikidata:'Q977249', minutes:45 },
    { name:'六和塔', lat:30.198333, lon:120.126667, category:'古迹', wikidata:'Q1195294', minutes:60 }
  ];
  const defaults = {category:'景点', minutes:60, open:null, close:null, priority:3,
    required:false, excluded:false, address:'', source:'手动录入'};
  const text = value => typeof value === 'string' ? value.normalize('NFKC').trim() : '';
  const same = (a,b) => a.name.toLowerCase()===b.name.toLowerCase() && a.city===b.city;
  const numeric = value => (typeof value==='number' || typeof value==='string' && /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value.trim())) ? Number(value) : NaN;
  const blank = value => value==null || typeof value==='string' && !value.trim();
  const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  function fail(field,message) { throw Object.assign(new Error(message),{field}); }

  function normalize(row, places) {
    if (!row || typeof row!=='object' || Array.isArray(row)) fail('row','地点必须是对象');
    if (row.id!=null && (typeof row.id!=='string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(row.id))) fail('id','地点编号无效');
    const byId = places.find(p=>row.id && p.id===row.id);
    const name = text(row.name ?? byId?.name);
    const city = text(row.city ?? byId?.city).replace(/市$/,'');
    if (!name || name.length>120) fail('name','请填写 1 至 120 字的地点名称');
    if (!city || city.length>64) fail('city','请填写有效的城市名称');
    const byName = places.find(p=>same(p,{name,city}));
    if (byName && row.id && byName.id!==row.id) fail('name','同一城市已有此名称的地点');
    const previous = byId || byName;
    const known = city==='杭州' ? catalog.find(p=>p.name===name) : undefined;
    const base = {...defaults,category:known?.category || defaults.category,...previous,...row};
    const p = {id:previous?.id || row.id || root.crypto.randomUUID(), name, city};
    for (const key of ['category','source','address']) {
      if (typeof base[key]!=='string' || base[key].length>500) fail(key,'类别、来源或地址格式有误');
      p[key] = text(base[key]);
    }
    for (const key of ['minutes','priority']) {
      p[key] = numeric(base[key]);
      if (!Number.isInteger(p[key]) || p[key]<1 || p[key]>(key==='minutes'?1440:5))
        fail(key,key==='minutes'?'游览时长须为 1 至 1440 分钟的整数':'优先级须为 1 至 5 的整数');
    }
    for (const key of ['open','close']) {
      if (blank(base[key])) { p[key]=null; continue; }
      p[key]=text(base[key]);
      if (!time.test(p[key]) && !(key==='close' && p[key]==='24:00')) fail(key,'时段请按 HH:mm 填写');
    }
    if (p.open && p.close && p.open>=p.close) fail('close','结束时间须晚于开始时间');
    for (const key of ['required','excluded']) {
      if (typeof base[key]!=='boolean') fail(key,'必去和排除须为布尔值');
      p[key] = base[key];
    }
    if (p.required && p.excluded) fail('excluded','地点不能同时设为必去和排除');
    const explicit = Object.hasOwn(row,'lat') || Object.hasOwn(row,'lon');
    const reference = previous && same(previous,p) && previous.locationStatus==='resolved' ? previous : known;
    const coords = explicit ? row : reference;
    if (!coords || blank(coords.lat) && blank(coords.lon)) {
      // Empty form fields may still resolve against a known exact city/name pair.
      p.lat=known?.lat ?? null; p.lon=known?.lon ?? null;
    } else {
      p.lat=numeric(coords.lat); p.lon=numeric(coords.lon);
      if (!Number.isFinite(p.lat) || Math.abs(p.lat)>90) fail('lat','纬度须为 −90 至 90 之间的数值');
      if (!Number.isFinite(p.lon) || Math.abs(p.lon)>180) fail('lon','经度须为 −180 至 180 之间的数值');
    }
    p.locationStatus=p.lat===null?'pending':'resolved';
    if (p.locationStatus==='pending') p.coordinateSource=null;
    else if (previous && p.lat===previous.lat && p.lon===previous.lon && previous.coordinateSource)
      p.coordinateSource=previous.coordinateSource;
    else if (known && p.lat===known.lat && p.lon===known.lon)
      p.coordinateSource='https://www.wikidata.org/wiki/'+known.wikidata;
    else p.coordinateSource='手动坐标';
    return p;
  }
  function merge(existing,rows) {
    const places = existing.slice(), issues=[];
    if (!Array.isArray(rows)) return {places,issues:[{row:0,field:'rows',code:'invalid',message:'地点应为数组'}]};
    rows.forEach((row,index)=>{
      try {
        const p=normalize(row,places);
        const match=places.findIndex(prev=>prev.id===p.id);
        if (match<0) places.push(p); else places[match]=p;
      } catch (error) {
        issues.push({row:index+1,field:error.field || 'row',code:'invalid',message:error.message});
      }
    });
    return {places,issues};
  }
  function example() {
    return catalog.map(({name,lat,lon,category,minutes,wikidata})=>({name,city:'杭州',lat,lon,category,minutes,
      open:'09:00',close:'18:00',source:'示例 · 时段与时长为规划假设；坐标 https://www.wikidata.org/wiki/'+wikidata}));
  }
  const api={merge,example};
  if (typeof module==='object' && module.exports) module.exports=api;
  root.PlacePool=api;
})(globalThis);
