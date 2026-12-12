// Shared verbatim by the local companion, extension, and Sites candidate pool.
(function(root){
  'use strict';
  const nullable=type=>({type:[type,'null']});
  const choice=(...values)=>({type:values.includes(null)?['string','null']:'string',enum:values});
  const common={
    price:nullable('number'), currency:choice('CNY','other',null),
    priceUnit:choice('per_person','per_night','per_stay','other',null),
    tax:choice('included','excluded','unknown'), evidence:{type:'string'}
  };
  const fields={
    flight:{number:nullable('string'),airline:nullable('string'),from:nullable('string'),to:nullable('string'),
      date:nullable('string'),departure:nullable('string'),arrival:nullable('string'),arrivalDayOffset:nullable('integer'),connections:nullable('integer')},
    hotel:{name:nullable('string'),city:nullable('string'),checkIn:nullable('string'),checkOut:nullable('string'),roomType:nullable('string')}
  };
  function object(properties) {
    return {type:'object',properties,required:Object.keys(properties),additionalProperties:false};
  }
  function schemaFor(kind) {
    if(!Object.hasOwn(fields,kind))throw Error('不支持的截图类型。');
    return object({rows:{type:'array',items:object({...fields[kind],...common})}});
  }
  function matches(value,rule) {
    if(rule.enum)return rule.enum.includes(value);
    return [rule.type].flat().some(t=>t==='null'?value===null:t==='string'?typeof value==='string' && value.length<=2400:
      t==='integer'?Number.isSafeInteger(value):t==='number'&&Number.isFinite(value));
  }
  function exactObject(value,keys) {
    return value && typeof value==='object' && !Array.isArray(value) && Object.keys(value).length===keys.length &&
      keys.every(k=>Object.hasOwn(value,k));
  }
  function validate(kind,result) {
    const schema=schemaFor(kind).properties.rows.items;
    if(!exactObject(result,['rows'])||!Array.isArray(result.rows)||result.rows.length>80)throw Error('识别结果应包含最多 80 条记录。');
    result.rows.forEach((r,i)=>{
      if(!exactObject(r,schema.required))throw Error('第 '+(i+1)+' 条结构不完整或含额外字段。');
      for(const [key,rule] of Object.entries(schema.properties))if(!matches(r[key],rule))throw Error('第 '+(i+1)+' 条字段无效：'+key);
    });
    return result;
  }
  function blank(kind) {
    return Object.fromEntries(schemaFor(kind).properties.rows.items.required.map(k=>[k,k==='tax'?'unknown':k==='evidence'?'':null]));
  }
  const city=s=>typeof s==='string'?s.trim().replace(/市$/,''):'';
  const time=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
  function diagnostics(task,r) {
    const issues=[];
    try {validate(task.type,{rows:[r]});}catch(e){return [e.message];}
    if(!r.evidence.trim())issues.push('缺少可核对的截图文字');
    if(typeof r.price!=='number'||r.price<=0||!Number.isSafeInteger(Math.round(r.price*100))||Math.abs(Math.round(r.price*100)-r.price*100)>1e-6)issues.push('价格须为正数，最多两位小数');
    if(r.currency!=='CNY')issues.push('仅支持明确的人民币报价');
    if(task.type==='hotel'){
      if(!r.name?.trim())issues.push('缺少酒店名称');
      if(!r.roomType?.trim())issues.push('缺少房型');
      if(!city(r.city)||city(r.city)!==city(task.cityName))issues.push('酒店城市缺失或与查询不符');
      if(r.checkIn!==task.checkIn||r.checkOut!==task.checkOut)issues.push('入离日期缺失或与查询不符');
      if(!['per_stay','per_night'].includes(r.priceUnit))issues.push('须确认每晚单间价或整段单间总价');
    }else{
      if(!/^(?:[A-Z][A-Z0-9]|[0-9][A-Z])\d{3,4}(?:\s*\/\s*(?:[A-Z][A-Z0-9]|[0-9][A-Z])\d{3,4})*$/.test(r.number||''))issues.push('航班号缺失或格式无效');
      if(!city(r.from)||!city(r.to)||city(r.from)!==city(task.fromName)||city(r.to)!==city(task.toName))issues.push('出发或到达城市缺失，或与查询不符');
      if(r.date!==task.date)issues.push('航班日期缺失或与查询不符');
      if(!time.test(r.departure)||!time.test(r.arrival))issues.push('起降时间须为 HH:MM');
      if(r.arrivalDayOffset!==0 || (r.departure&&r.arrival&&r.arrival<=r.departure))issues.push('须核实为当日抵达航班');
      if(!Number.isSafeInteger(r.connections)||r.connections<0)issues.push('须核对中转次数，直飞为 0');
      if(r.priceUnit!=='per_person')issues.push('须确认单人机票价格');
    }
    return issues;
  }
  const api={schemaFor,validate,blank,diagnostics};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.TravelVision=api;
})(globalThis);
