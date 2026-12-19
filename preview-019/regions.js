(function(root){
'use strict';
// Province/city source: modood/Administrative-divisions-of-China, 2023-06-30 data.
const data={"北京市":["北京"],"天津市":["天津"],"河北省":["石家庄","唐山","秦皇岛","邯郸","邢台","保定","张家口","承德","沧州","廊坊","衡水"],"山西省":["太原","大同","阳泉","长治","晋城","朔州","晋中","运城","忻州","临汾","吕梁"],"内蒙古自治区":["呼和浩特","包头","乌海","赤峰","通辽","鄂尔多斯","呼伦贝尔","巴彦淖尔","乌兰察布","兴安盟","锡林郭勒盟","阿拉善盟"],"辽宁省":["沈阳","大连","鞍山","抚顺","本溪","丹东","锦州","营口","阜新","辽阳","盘锦","铁岭","朝阳","葫芦岛"],"吉林省":["长春","吉林","四平","辽源","通化","白山","松原","白城","延边朝鲜族自治州"],"黑龙江省":["哈尔滨","齐齐哈尔","鸡西","鹤岗","双鸭山","大庆","伊春","佳木斯","七台河","牡丹江","黑河","绥化","大兴安岭地区"],"上海市":["上海"],"江苏省":["南京","无锡","徐州","常州","苏州","南通","连云港","淮安","盐城","扬州","镇江","泰州","宿迁"],"浙江省":["杭州","宁波","温州","嘉兴","湖州","绍兴","金华","衢州","舟山","台州","丽水"],"安徽省":["合肥","芜湖","蚌埠","淮南","马鞍山","淮北","铜陵","安庆","黄山","滁州","阜阳","宿州","六安","亳州","池州","宣城"],"福建省":["福州","厦门","莆田","三明","泉州","漳州","南平","龙岩","宁德"],"江西省":["南昌","景德镇","萍乡","九江","新余","鹰潭","赣州","吉安","宜春","抚州","上饶"],"山东省":["济南","青岛","淄博","枣庄","东营","烟台","潍坊","济宁","泰安","威海","日照","临沂","德州","聊城","滨州","菏泽"],"河南省":["郑州","开封","洛阳","平顶山","安阳","鹤壁","新乡","焦作","濮阳","许昌","漯河","三门峡","南阳","商丘","信阳","周口","驻马店","济源"],"湖北省":["武汉","黄石","十堰","宜昌","襄阳","鄂州","荆门","孝感","荆州","黄冈","咸宁","随州","恩施土家族苗族自治州","仙桃","潜江","天门","神农架林区"],"湖南省":["长沙","株洲","湘潭","衡阳","邵阳","岳阳","常德","张家界","益阳","郴州","永州","怀化","娄底","湘西土家族苗族自治州"],"广东省":["广州","韶关","深圳","珠海","汕头","佛山","江门","湛江","茂名","肇庆","惠州","梅州","汕尾","河源","阳江","清远","东莞","中山","潮州","揭阳","云浮"],"广西壮族自治区":["南宁","柳州","桂林","梧州","北海","防城港","钦州","贵港","玉林","百色","贺州","河池","来宾","崇左"],"海南省":["海口","三亚","三沙","儋州","五指山","琼海","文昌","万宁","东方","定安县","屯昌县","澄迈县","临高县","白沙黎族自治县","昌江黎族自治县","乐东黎族自治县","陵水黎族自治县","保亭黎族苗族自治县","琼中黎族苗族自治县"],"重庆市":["重庆"],"四川省":["成都","自贡","攀枝花","泸州","德阳","绵阳","广元","遂宁","内江","乐山","南充","眉山","宜宾","广安","达州","雅安","巴中","资阳","阿坝藏族羌族自治州","甘孜藏族自治州","凉山彝族自治州"],"贵州省":["贵阳","六盘水","遵义","安顺","毕节","铜仁","黔西南布依族苗族自治州","黔东南苗族侗族自治州","黔南布依族苗族自治州"],"云南省":["昆明","曲靖","玉溪","保山","昭通","丽江","普洱","临沧","楚雄彝族自治州","红河哈尼族彝族自治州","文山壮族苗族自治州","西双版纳傣族自治州","大理白族自治州","德宏傣族景颇族自治州","怒江傈僳族自治州","迪庆藏族自治州"],"西藏自治区":["拉萨","日喀则","昌都","林芝","山南","那曲","阿里地区"],"陕西省":["西安","铜川","宝鸡","咸阳","渭南","延安","汉中","榆林","安康","商洛"],"甘肃省":["兰州","嘉峪关","金昌","白银","天水","武威","张掖","平凉","酒泉","庆阳","定西","陇南","临夏回族自治州","甘南藏族自治州"],"青海省":["西宁","海东","海北藏族自治州","黄南藏族自治州","海南藏族自治州","果洛藏族自治州","玉树藏族自治州","海西蒙古族藏族自治州"],"宁夏回族自治区":["银川","石嘴山","吴忠","固原","中卫"],"新疆维吾尔自治区":["乌鲁木齐","克拉玛依","吐鲁番","哈密","昌吉回族自治州","博尔塔拉蒙古自治州","巴音郭楞蒙古自治州","阿克苏地区","克孜勒苏柯尔克孜自治州","喀什地区","和田地区","伊犁哈萨克自治州","塔城地区","阿勒泰地区","石河子","阿拉尔","图木舒克","五家渠","北屯","铁门关","双河","可克达拉","昆玉","胡杨河","新星","白杨"]};
const world=typeof module==='object'&&module.exports?require('./international.js'):root.TravelWorld;
const commonJS=typeof module==='object'&&module.exports;
const query=commonJS?require('./query-plan.js'):root.TravelQuery;
const spellings=commonJS?require('./region-spellings.js'):root.RegionSpellings;
const overseas={},index=new Map(),initials=new Set(),areas=[];
const sort=new Intl.Collator('zh-CN').compare;
const countryNames=typeof Intl.DisplayNames==='function'?new Intl.DisplayNames(['en'],{type:'region'}):null;
for(const [name,area] of Object.entries(world.cities))(overseas[area.country]??=[]).push(name);
const destinations={...data,...overseas};
const otherNames={'英国':'UK','美国':'USA','阿联酋':'UAE','中国台湾':'台湾'};
const normalize=text=>String(text||'').normalize('NFKD').replace(/[\u0300-\u036f\s·'’\-]/g,'').toLowerCase();
const keys=(...names)=>[...new Set(names.map(normalize).filter(Boolean))];
function phonetic(name){
 const syllables=spellings?.[name]?.split(' ');
 if(!syllables)return [];
 return [syllables.join(''),syllables.map(x=>x[0]).join('')];
}
for(const [province,names] of Object.entries(destinations)){
 const domestic=Object.hasOwn(data,province);
 const iso=domestic?'':world.cities[names[0]].iso;
 const short=domestic?province.replace(/(?:壮族|回族|维吾尔)?自治区$|[省市]$/,''):province;
 const spelling=phonetic(province);
 const aliases=keys(province,short,iso,iso&&countryNames?.of(iso),otherNames[province],...spelling,
  domestic&&spelling[0]?.replace(/(?:sheng|shi|(?:zhuangzu|huizu|weiwuer)?zizhiqu)$/,''),
  domestic&&spelling[1]?.slice(0,short.length),province==='陕西省'&&'shaanxi');
 // Keep the original catalogue order for suggestions, and the alphabetical list for browsing.
 const rows=names.map(city=>{
  const item={province,city},c=world.cities[city];
  index.set(city,item);
  const letters=phonetic(city);
  if(domestic&&letters.length)initials.add(letters[1]);
  const fields=keys(city,c?.english,c?.local,c?.code||query?.city(city)?.code,...(c?.aliases||[]),
   ...letters,city==='六安'&&'liuan',city==='吕梁'&&'luliang');
  return {item,fields,manual:!!c?.manualOnly};
 });
 areas.push({province,aliases,rows});
 if(!domestic)names.sort((a,b)=>Number(!!world.cities[a].manualOnly)-Number(!!world.cities[b].manualOnly)||sort(a,b));
}
function rank(fields,key){
 if(fields.includes(key))return 0;
 if(fields.some(x=>x.startsWith(key)))return 2;
 return fields.some(x=>x.includes(key))?4:Infinity;
}
function suggest(text,limit=24){
 const typed=normalize(text);
 if(!typed)return {regions:[],cities:[]};
 if(['中国','中国大陆','cn','china'].includes(typed)){
  const cities=Object.values(data).flat().map(name=>index.get(name));
  if(typed==='中国'||typed==='china'||typed==='cn'){
   for(const area of ['中国香港','中国澳门','中国台湾'])cities.push(...overseas[area].map(name=>index.get(name)));
  }
  return {regions:[],cities};
 }
 const key=typed.replace(/^中国(?:大陆)?(?!香港|澳门|台湾)/,'');
 const cityKey=key.replace(/(.)市$/,'$1');
 const terms=String(text).trim().split(/\s+/).map(normalize).filter(Boolean);
 const groups=areas.map(area=>({area,score:rank(area.aliases,key)}));
 const matches=groups.filter(x=>x.score<=2||(x.score===4&&/[一-鿿]/.test(key))).sort((a,b)=>a.score-b.score);
 const exact=matches[0]?.score===0&&!initials.has(key);
 const results=[];
 for(const {area,score} of groups){
  // Do not mix in incidental substrings from outside a fully matched region.
  if(exact&&score!==0)continue;
  const suffixes=area.aliases.filter(x=>key.length>x.length&&key.startsWith(x)).map(x=>cityKey.slice(x.length)).filter(Boolean);
  for(const row of area.rows){
   const {item,fields,manual}=row;
   if(exact){
    results.push({item,score:(normalize(item.city)===cityKey?0:2)+Number(manual)});
    continue;
   }
   let distance=rank(fields,key);
   if(cityKey!==key)distance=Math.min(distance,rank(fields,cityKey));
   for(const suffix of suffixes)distance=Math.min(distance,rank(fields,suffix));
   if(distance===Infinity&&terms.length>1&&terms.every(t=>Number.isFinite(rank(area.aliases,t))||Number.isFinite(rank(fields,t))))distance=4;
   distance=Math.min(distance,score+6);
   if(Number.isFinite(distance))results.push({item,score:distance+Number(manual)});
  }
 }
 results.sort((a,b)=>a.score-b.score);
 // A country and a city elsewhere may have the very same name, e.g. 萨尔瓦多 in Brazil.
 const sameName=index.get(String(text).trim());
 if(exact&&sameName&&!results.some(r=>r.item===sameName))results.unshift({item:sameName,score:0});
 return {regions:(exact?matches.filter(x=>!x.score):matches.slice(0,3)).map(x=>x.area.province),
  cities:(exact?results:results.slice(0,limit)).map(m=>m.item),
  cityFirst:!exact&&results[0]?.score<=1};
}
function search(text,limit=12){return suggest(text,limit).cities.slice(0,limit);}
const api={data,overseas,search,suggest,cities:province=>Object.hasOwn(destinations,province)?destinations[province]:[],
 find(name){return index.get(name)||index.get(String(name||'').replace(/市$/,''))||null;}};
if(commonJS)module.exports=api;else root.TravelRegions=api;
})(globalThis);
