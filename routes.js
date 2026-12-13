'use strict';
// One directed table per city, shared by every generation. Only coordinates leave the page.
const TripRoutes = (() => {
 const world=typeof module==='object'&&module.exports?require('./international.js'):globalThis.TravelWorld;
 const providers={
  car:'https://router.project-osrm.org/table/v1/driving/',
  walk:'https://routing.openstreetmap.de/routed-foot/table/v1/foot/'
 };
 // Landmark reference points, not gates. Each Q identifier links to Wikidata
 // https://www.wikidata.org/wiki/Q... property P625 (CC0), checked 2026-12-13.
 // Rows: Chinese label, WGS84 latitude and longitude, Q id, names for lookup.
 const landmarksByCode={
  akl:[["天空塔",-36.848472,174.762306,"Q722125","Sky Tower (Auckland)"],
       ["奥克兰战争纪念博物馆",-36.8606,174.7778,"Q758657","Auckland War Memorial Museum"]],
  ala:[["升天主教座堂",43.258611,76.953333,"Q1078589","Ascension Cathedral, Almaty"],
       ["阿拉木图电视塔",43.228889,76.976111,"Q960515","Almaty Tower"]],
  ams:[["荷兰国立博物馆",52.36,4.885278,"Q190804","Rijksmuseum"],
       ["梵高博物馆",52.358333,4.881111,"Q224124","Van Gogh Museum"]],
  ath:[["帕特农神庙",37.971527,23.726601,"Q10288","Parthenon"],
       ["雅典卫城博物馆",37.968417,23.728472,"Q421084","Acropolis Museum"]],
  auh:[["阿布扎比卢浮宫",24.533,54.40001,"Q3176133","Louvre Abu Dhabi"],
       ["谢赫扎耶德大清真寺",24.412,54.474,"Q695604","Sheikh Zayed Grand Mosque"]],
  bcn:[["圣家堂",41.40369,2.17433,"Q48435","Sagrada Família","圣家族大教堂"],
       ["巴特罗之家",41.39158,2.16492,"Q461371","Casa Batlló"]],
  ber:[["勃兰登堡门",52.516272,13.377722,"Q82425","Brandenburg Gate","Brandenburger Tor"],
       ["柏林大教堂",52.519167,13.401111,"Q154563","Berlin Cathedral","Berliner Dom"]],
  bki:[["沙巴州立博物馆",5.960556,116.071667,"Q2209383","Sabah Museum"],
       ["艾京生钟楼",5.982186,116.077333,"Q4281727","Atkinson Clock Tower"]],
  bkk:[["大皇宫",13.750139,100.492028,"Q873769","Grand Palace","พระบรมมหาราชวัง","曼谷大皇宫"],
       ["卧佛寺",13.746389,100.493611,"Q1059910","Wat Pho","วัดพระเชตุพนวิมลมังคลารามราชวรมหาวิหาร","Wat Phra Chetuphon"],
       ["郑王庙",13.743689,100.488919,"Q724970","Wat Arun","วัดอรุณราชวรารามราชวรมหาวิหาร"],
       ["曼谷国家博物馆",13.757826,100.492307,"Q1255815","Bangkok National Museum"],
       ["四面佛",13.744361,100.540444,"Q1235886","Erawan Shrine","ศาลท้าวมหาพรหม"]],
  bne:[["故事桥",-27.463752,153.035699,"Q914048","Story Bridge"],
       ["昆士兰美术馆",-27.4727,153.018,"Q7270900","Queensland Art Gallery"]],
  bom:[["印度门",18.921836,72.834705,"Q864862","Gateway of India"]],
  bos:[["波士顿美术博物馆",42.339444,-71.094167,"Q49133","Museum of Fine Arts, Boston"],
       ["波士顿公共花园",42.3541,-71.0699,"Q894579","Boston Public Garden"]],
  bru:[["布鲁塞尔大广场",50.846708,4.352538,"Q215429","Grand-Place"],
       ["原子球塔",50.895,4.341389,"Q180901","Atomium"]],
  bud:[["匈牙利国会大厦",47.506944,19.045556,"Q11819","Hungarian Parliament Building"],
       ["渔人堡",47.50222,19.03472,"Q493117","Fisherman's Bastion"]],
  bue:[["五月广场",-34.608333,-58.371944,"Q1126357","Plaza de Mayo"],
       ["布宜诺斯艾利斯方尖碑",-34.60376,-58.38162,"Q831389","Obelisco de Buenos Aires"]],
  cai:[["埃及博物馆",30.047778,31.233333,"Q201219","Egyptian Museum"],
       ["开罗塔",30.045833,31.224444,"Q614684","Cairo Tower"],
       ["吉萨大金字塔",29.97915,31.13422,"Q37200","Great Pyramid of Giza"]],
  chi:[["云门",41.8827,-87.6233,"Q589099","Cloud Gate"],
       ["芝加哥艺术博物馆",41.879444,-87.623889,"Q239303","Art Institute of Chicago"]],
  cju:[["济州石文化公园",33.448569,126.658664,"Q55734281","Jeju Stone Park"],
       ["三姓穴",33.504256,126.528874,"Q7410332","Samseonghyeol"]],
  cnx:[["契迪龙寺",18.786944,98.986389,"Q1454288","Wat Chedi Luang"],
       ["帕辛寺",18.78875,98.981211,"Q1657130","Wat Phra Singh"]],
  cph:[["小美人鱼雕像",55.69286,12.59926,"Q214619","The Little Mermaid (statue)"],
       ["趣伏里公园",55.673611,12.568333,"Q110289","Tivoli Gardens"]],
  cpt:[["好望堡",-33.925908,18.427725,"Q1049562","Castle of Good Hope"],
       ["两大洋水族馆",-33.908056,18.417667,"Q1783786","Two Oceans Aquarium"]],
  dad:[["龙桥",16.061111,108.226667,"Q5305270","Dragon Bridge (Da Nang)"],
       ["占婆雕刻博物馆",16.059894,108.222641,"Q6940790","Museum of Cham Sculpture"]],
  del:[["印度门",28.612864,77.229306,"Q245347","India Gate"],
       ["红堡",28.655833,77.240278,"Q45957","Red Fort"]],
  doh:[["伊斯兰艺术博物馆",25.295019,51.539265,"Q1148353","Museum of Islamic Art, Doha"],
       ["卡塔尔国家博物馆",25.288469,51.549263,"Q3084218","National Museum of Qatar"]],
  dps:[["海神庙",-8.621139,115.08675,"Q515253","Tanah Lot"],
       ["乌鲁瓦图寺",-8.82939,115.084405,"Q1381933","Uluwatu Temple"],
       ["乌布猴林",-8.518822,115.258383,"Q3025956","Ubud Monkey Forest"]],
  dub:[["都柏林城堡",53.343109,-6.267394,"Q742767","Dublin Castle"],
       ["圣三一学院",53.3444,-6.2577,"Q258464","Trinity College Dublin"]],
  dxb:[["迪拜塔",25.197222,55.274167,"Q12495","Burj Khalifa","哈利法塔"],
       ["迪拜购物中心",25.1975,55.279167,"Q1133309","Dubai Mall"],
       ["迪拜博物馆",25.263056,55.297222,"Q2125281","Dubai Museum"]],
  edi:[["爱丁堡城堡",55.9487,-3.20073,"Q212065","Edinburgh Castle"],
       ["苏格兰国家博物馆",55.946944,-3.19,"Q1633842","National Museum of Scotland"]],
  flr:[["圣母百花大教堂",43.773056,11.256944,"Q191739","Florence Cathedral"],
       ["乌菲齐美术馆",43.768333,11.255278,"Q51252","Uffizi"]],
  fuk:[["福冈塔",33.593306,130.3515,"Q847033","Fukuoka Tower"],
       ["大濠公园",33.58609,130.37643,"Q846710","Ōhori Park"]],
  gva:[["日内瓦大喷泉",46.207388,6.155904,"Q684661","Jet d'Eau"],
       ["万国宫",46.226564,6.140478,"Q594846","Palace of Nations"]],
  han:[["还剑湖",21.028889,105.8525,"Q1151254","Hoàn Kiếm Lake"],
       ["河内文庙",21.028611,105.835556,"Q1202019","Temple of Literature, Hanoi"],
       ["河内大剧院",21.024167,105.857778,"Q1186043","Hanoi Opera House"]],
  hel:[["赫尔辛基大教堂",60.170388,24.952124,"Q738015","Helsinki Cathedral"],
       ["岩石教堂",60.172985,24.925238,"Q1132809","Temppeliaukio Church"]],
  hkg:[["维多利亚山顶",22.275469,114.143828,"Q17541","Victoria Peak"],
       ["香港文化中心",22.293949,114.170387,"Q598086","Hong Kong Cultural Centre"],
       ["香港太空馆",22.2944,114.172,"Q1144740","Hong Kong Space Museum"],
       ["星光大道",22.2931,114.175,"Q782876","Avenue of Stars, Hong Kong"]],
  hkt:[["查龙寺",7.846667,98.336667,"Q461025","Wat Chalong"],
       ["卡伦海滩",7.8426,98.2938,"Q13424404","Karon Beach"]],
  hnl:[["伊奥拉尼宫",21.306622,-157.858958,"Q423525","ʻIolani Palace"],
       ["毕夏普博物馆",21.333333,-157.870617,"Q826520","Bishop Museum"]],
  ist:[["圣索菲亚大教堂",41.008333,28.98,"Q12506","Hagia Sophia","Ayasofya"],
       ["蓝色清真寺",41.005385,28.976825,"Q80541","Blue Mosque, Istanbul","Sultan Ahmed Mosque"],
       ["托普卡帕宫",41.013,28.984,"Q170495","Topkapı Palace"]],
  jkt:[["印尼国家纪念塔",-6.175389,106.827139,"Q145151","National Monument (Indonesia)"],
       ["伊斯蒂克拉尔清真寺",-6.169722,106.830833,"Q475379","Istiqlal Mosque, Jakarta"]],
  khh:[["高雄市立美术馆",22.6565,120.2863,"Q3846600","Kaohsiung Museum of Fine Arts"],
       ["驳二艺术特区",22.6199,120.282,"Q10566573","Pier-2 Art Center"]],
  ktm:[["斯瓦扬布纳特寺",27.715,85.29,"Q12946982","Swayambhunath"]],
  kul:[["双子塔",3.157778,101.711667,"Q83063","Petronas Towers","吉隆坡双子塔","双峰塔","Petronas Twin Towers"],
       ["吉隆坡塔",3.152828,101.703749,"Q745016","Kuala Lumpur Tower"],
       ["国家清真寺",3.141944,101.691667,"Q1356818","National Mosque of Malaysia","Masjid Negara"],
       ["城中城公园",3.155647,101.714997,"Q6332465","KLCC Park"],
       ["独立广场",3.14882,101.69367,"Q3043065","Independence Square (Kuala Lumpur)","Dataran Merdeka"]],
  las:[["百乐宫",36.11201,-115.17534,"Q25007","Bellagio (resort)"],
       ["拉斯维加斯球馆",36.1212,-115.16207,"Q60749353","Sphere (venue)"]],
  lax:[["格里菲斯天文台",34.118561,-118.300369,"Q575901","Griffith Observatory"],
       ["盖蒂中心",34.0775,-118.475,"Q29247","Getty Center"]],
  led:[["冬宫",59.940278,30.313889,"Q182147","Winter Palace"],
       ["滴血救世主教堂",59.94,30.328611,"Q215208","Church of the Savior on Blood"]],
  lgk:[["兰卡威天空之桥",6.386442,99.662406,"Q1164611","Langkawi Sky Bridge"],
       ["兰卡威缆车",6.37136,99.6716,"Q6486155","Langkawi Cable Car"]],
  lim:[["拉尔科博物馆",-12.072496,-77.070862,"Q1954240","Larco Museum"]],
  lis:[["贝伦塔",38.691389,-9.215833,"Q215003","Belém Tower","Torre de Belém"],
       ["热罗尼莫斯修道院",38.697846,-9.205601,"Q272781","Jerónimos Monastery"]],
  lon:[["大英博物馆",51.519444,-0.126944,"Q6373","British Museum"],
       ["伦敦眼",51.503333,-0.119722,"Q160659","London Eye"],
       ["伦敦塔桥",51.505556,-0.075278,"Q83125","Tower Bridge"],
       ["白金汉宫",51.501,-0.142,"Q42182","Buckingham Palace"],
       ["大本钟",51.50067,-0.12457,"Q41225","Big Ben"]],
  mad:[["马德里王宫",40.417955,-3.714312,"Q171517","Royal Palace of Madrid","Palacio Real de Madrid"],
       ["普拉多博物馆",40.413889,-3.692222,"Q160112","Museo del Prado"]],
  man:[["曼彻斯特美术馆",53.478611,-2.241389,"Q2638817","Manchester Art Gallery"],
       ["老特拉福德球场",53.463056,-2.291389,"Q83457","Old Trafford"]],
  mel:[["维多利亚州立图书馆",-37.8098,144.965,"Q1200052","State Library Victoria"],
       ["联邦广场",-37.817798,144.968714,"Q923304","Federation Square"]],
  mex:[["墨西哥城艺术宫",19.435278,-99.141389,"Q1139081","Palacio de Bellas Artes"],
       ["墨西哥国家人类学博物馆",19.426111,-99.186111,"Q524249","National Museum of Anthropology (Mexico)"]],
  mfm:[["大三巴牌坊",22.197468,113.54086,"Q1551411","Ruins of Saint Paul's"],
       ["澳门旅游塔",22.179722,113.536667,"Q1568304","Macau Tower"],
       ["议事亭前地",22.193583,113.539667,"Q837935","Senado Square"]],
  mia:[["维兹卡亚博物馆",25.743611,-80.210278,"Q2095464","Vizcaya Museum and Gardens"],
       ["佩雷斯艺术博物馆",25.7743,-80.1963,"Q3026874","Pérez Art Museum Miami"]],
  mil:[["米兰大教堂",45.463968,9.190578,"Q18068","Milan Cathedral","Duomo di Milano"],
       ["斯福尔扎城堡",45.471005,9.179693,"Q23354","Sforza Castle","Castello Sforzesco"]],
  mnl:[["圣奥古斯丁教堂",14.58886,120.97535,"Q1306513","San Agustin Church (Manila)"],
       ["圣地亚哥堡",14.595,120.969444,"Q478181","Fort Santiago"]],
  mow:[["红场",55.754167,37.62,"Q41116","Red Square","Красная площадь"],
       ["圣瓦西里大教堂",55.7525,37.623056,"Q129846","Saint Basil's Cathedral"]],
  muc:[["玛利亚广场",48.137222,11.575278,"Q252648","Marienplatz"],
       ["宁芬堡宫",48.158056,11.503611,"Q131631","Nymphenburg Palace","Schloss Nymphenburg"]],
  nbo:[["长颈鹿中心",-1.374469,36.742324,"Q5564103","Giraffe Centre"]],
  ngo:[["名古屋城",35.185556,136.898611,"Q648629","Nagoya Castle"],
       ["热田神宫",35.126509,136.908698,"Q482065","Atsuta Shrine"]],
  nyc:[["时代广场",40.7575,-73.985833,"Q11259","Times Square","时报广场"],
       ["帝国大厦",40.748333,-73.985556,"Q9188","Empire State Building"],
       ["大都会艺术博物馆",40.779444,-73.963333,"Q160236","Metropolitan Museum of Art"],
       ["洛克菲勒中心",40.758611,-73.979194,"Q11277","Rockefeller Center"],
       ["纽约现代艺术博物馆",40.761667,-73.9775,"Q188740","Museum of Modern Art"]],
  oka:[["首里城",26.217031,127.719475,"Q907052","Shuri Castle"],
       ["波上宫",26.220636,127.671352,"Q704636","Naminoue Shrine"]],
  osl:[["奥斯陆歌剧院",59.906944,10.753611,"Q43280","Oslo Opera House"],
       ["蒙克博物馆",59.90575,10.755306,"Q844926","Munch Museum"]],
  par:[["埃菲尔铁塔",48.858296,2.294479,"Q243","Eiffel Tower","Tour Eiffel","艾菲尔铁塔"],
       ["卢浮宫",48.861111,2.335833,"Q19675","Louvre","Musée du Louvre","Louvre Museum"],
       ["凯旋门",48.87378,2.29504,"Q64436","Arc de Triomphe"],
       ["奥赛博物馆",48.859972,2.326527,"Q23402","Musée d'Orsay"],
       ["巴黎圣母院",48.853,2.3498,"Q2981","Notre-Dame de Paris"]],
  pen:[["极乐寺",5.398333,100.273056,"Q822518","Kek Lok Si"],
       ["康华丽斯堡",5.42062,100.34349,"Q5470991","Fort Cornwallis"]],
  per:[["西澳大利亚美术馆",-31.950588,115.860943,"Q4796833","Art Gallery of Western Australia"],
       ["天鹅钟塔",-31.958903,115.858243,"Q7653429","Swan Bells"]],
  pnh:[["金边王宫",11.563681,104.931119,"Q420618","Royal Palace of Cambodia"],
       ["塔山寺",11.576036,104.923067,"Q1818101","Wat Phnom"]],
  prg:[["查理大桥",50.086389,14.411944,"Q204871","Charles Bridge","Karlův most"],
       ["布拉格城堡",50.09,14.4,"Q193369","Prague Castle","Pražský hrad"]],
  pus:[["海云台海水浴场",35.158552,129.160539,"Q491203","Haeundae Beach","해운대해수욕장"],
       ["釜山塔",35.101222,129.032306,"Q490777","Busan Tower","부산타워"],
       ["广安里海水浴场",35.154167,129.120556,"Q495370","Gwangalli Beach","광안리해수욕장"]],
  rak:[["巴伊亚宫",31.621592,-7.982231,"Q2465115","Bahia Palace"],
       ["库图比亚清真寺",31.624124,-7.993541,"Q1137533","Kutubiyya Mosque"]],
  rek:[["哈尔格林姆教堂",64.141944,-21.926944,"Q271466","Hallgrímskirkja"]],
  rep:[["吴哥窟",13.4125,103.866667,"Q43473","Angkor Wat"],
       ["巴戎寺",13.441252,103.858738,"Q654024","Bayon"]],
  rgn:[["仰光大金塔",16.798333,96.149444,"Q464535","Shwedagon Pagoda"],
       ["苏雷佛塔",16.774389,96.158778,"Q1209410","Sule Pagoda"]],
  rio:[["塞勒隆阶梯",-22.915406,-43.179414,"Q2200939","Escadaria Selarón"],
       ["马拉卡纳体育场",-22.912222,-43.230278,"Q155174","Maracanã Stadium"]],
  rmq:[["台中国家歌剧院",24.1628,120.641,"Q555338","National Taichung Theater"],
       ["台中公园",24.145,120.683333,"Q276764","Taichung Park"]],
  rom:[["罗马斗兽场",41.890278,12.492222,"Q10285","Colosseum","Colosseo"],
       ["万神殿",41.898611,12.476944,"Q99309","Pantheon, Rome","Pantheon"],
       ["特雷维喷泉",41.900932,12.483313,"Q185382","Trevi Fountain","Fontana di Trevi"]],
  sao:[["圣保罗艺术博物馆",-23.561111,-46.655833,"Q82941","São Paulo Museum of Art"],
       ["圣保罗主教座堂",-23.551247,-46.634374,"Q1050668","São Paulo Cathedral"]],
  scl:[["莫内达宫",-33.443018,-70.65387,"Q1146881","La Moneda Palace"],
       ["武器广场",-33.437967,-70.6504,"Q602232","Plaza de Armas (Santiago)"]],
  sea:[["太空针塔",47.6204,-122.3491,"Q5317","Space Needle"],
       ["派克市场",47.609444,-122.341667,"Q1373418","Pike Place Market"]],
  sel:[["景福宫",37.579884,126.9768,"Q482485","Gyeongbokgung","경복궁","景福宮","Gyeongbokgung Palace"],
       ["昌德宫",37.579444,126.991667,"Q477157","Changdeokgung","창덕궁","昌德宮","Changdeokgung Palace"],
       ["德寿宫",37.566111,126.975,"Q482631","Deoksugung","덕수궁","德壽宮","Deoksugung Palace"],
       ["东大门设计广场",37.5669,127.0094,"Q5295847","Dongdaemun Design Plaza","동대문디자인플라자"],
       ["光化门广场",37.572778,126.976667,"Q5623300","Gwanghwamun Square","광화문광장"],
       ["首尔塔",37.551216,126.988276,"Q69134","Namsan Seoul Tower","남산서울타워","南山首尔塔","首爾塔","N首尔塔","N Seoul Tower"]],
  sfo:[["金门大桥",37.819722,-122.478611,"Q44440","Golden Gate Bridge"],
       ["旧金山艺术宫",37.802778,-122.448333,"Q966263","Palace of Fine Arts"]],
  sgn:[["西贡中心邮局",10.78,106.7,"Q2227270","Saigon Central Post Office"],
       ["统一宫",10.77705,106.69537,"Q933384","Independence Palace"],
       ["西贡圣母大教堂",10.779722,106.699167,"Q428129","Notre-Dame Cathedral Basilica of Saigon"]],
  sin:[["鱼尾狮公园",1.28683,103.855,"Q6819812","Merlion Park"],
       ["滨海湾花园",1.283319,103.86527,"Q630135","Gardens by the Bay"],
       ["国家美术馆",1.29049,103.85186,"Q6970475","National Gallery Singapore","新加坡国家美术馆"],
       ["新加坡摩天观景轮",1.289389,103.863222,"Q752407","Singapore Flyer"],
       ["佛牙寺龙华院",1.28155,103.844,"Q839965","Buddha Tooth Relic Temple and Museum"],
       ["新加坡植物园",1.3151,103.8162,"Q3046409","Singapore Botanic Gardens"]],
  spk:[["札幌电视塔",43.061111,141.356389,"Q1063319","Sapporo TV Tower"],
       ["札幌钟楼",43.062602,141.353681,"Q1140619","Sapporo Clock Tower"]],
  sto:[["瓦萨博物馆",59.32807,18.09139,"Q901371","Vasa Museum"],
       ["斯德哥尔摩王宫",59.326667,18.071667,"Q750444","Stockholm Palace"]],
  syd:[["悉尼歌剧院",-33.857058,151.214897,"Q45178","Sydney Opera House"],
       ["维多利亚女王大厦",-33.8718,151.207,"Q54518","Queen Victoria Building"],
       ["悉尼塔",-33.870278,151.208889,"Q827268","Sydney Tower"]],
  tas:[["塔什干电视塔",41.345569,69.284603,"Q868874","Tashkent Tower"],
       ["帖木儿博物馆",41.313611,69.278889,"Q4120971","Amir Timur Museum"]],
  tbs:[["和平桥",41.692983,44.808262,"Q27574","Bridge of Peace"],
       ["纳里卡拉要塞",41.687778,44.808611,"Q155453","Narikala"]],
  tnn:[["赤崁楼",22.9975,120.202811,"Q714431","Fort Provintia"],
       ["安平古堡",23.001747,120.160919,"Q20706255","Fort Zeelandia (Taiwan)"]],
  tpe:[["台北101",25.033611,121.564722,"Q83101","Taipei 101"],
       ["台北故宫博物院",25.102222,121.548611,"Q540668","National Palace Museum"],
       ["国立台湾博物馆",25.042753,121.515039,"Q706692","National Taiwan Museum"]],
  uln:[["苏赫巴托广场",47.9189,106.918,"Q1348864","Sükhbaatar Square"],
       ["甘丹寺",47.923056,106.895,"Q965633","Gandantegchinlen Monastery"]],
  vce:[["里亚托桥",45.438008,12.335639,"Q52505","Rialto Bridge"],
       ["圣马可广场",45.434,12.338,"Q217527","Piazza San Marco"]],
  vie:[["美泉宫",48.18479,16.31227,"Q131330","Schönbrunn Palace","Schloss Schönbrunn"],
       ["维也纳国家歌剧院",48.203333,16.369167,"Q209937","Vienna State Opera","Wiener Staatsoper"]],
  vte:[["凯旋门",17.970556,102.618611,"Q1442518","Patuxai"],
       ["塔銮",17.976167,102.63425,"Q1059720","Pha That Luang"]],
  was:[["林肯纪念堂",38.889278,-77.050139,"Q213559","Lincoln Memorial"],
       ["美国国会大厦",38.889722,-77.009167,"Q54109","United States Capitol"]],
  waw:[["华沙王宫",52.247778,21.014167,"Q756098","Royal Castle, Warsaw"],
       ["科学文化宫",52.231667,21.006389,"Q167566","Palace of Culture and Science"]],
  ymq:[["圣母圣殿",45.504444,-73.556111,"Q887686","Notre-Dame Basilica (Montreal)"],
       ["圣约瑟夫圣堂",45.491667,-73.616667,"Q284716","Saint Joseph's Oratory"]],
  yto:[["加拿大国家电视塔",43.642753,-79.387147,"Q134883","CN Tower"],
       ["皇家安大略博物馆",43.667572,-79.394683,"Q649250","Royal Ontario Museum"]],
  yvr:[["加拿大广场",49.2886,-123.111,"Q1032014","Canada Place"],
       ["温哥华美术馆",49.2829,-123.12,"Q371960","Vancouver Art Gallery"]],
  zrh:[["苏黎世大教堂",47.37,8.544167,"Q684948","Grossmünster"],
       ["瑞士国家博物馆",47.379167,8.539722,"Q691896","Swiss National Museum"]]
 };
 const fold=s=>s.normalize('NFKC').toLowerCase().replace(/[\s·•‐‑—-]/g,'');
 // Some airport codes changed while the destination and landmarks remained.
 const markets={kti:'pnh',sai:'rep',ubn:'uln'};
 function landmarks(city){
  const area=world?.city(city);
  if(!area)return [];
  const code=markets[area.code]||area.code;
  const rows=landmarksByCode[code]||[];
  return [...(area.spots||[]),...rows].filter(([,lat,lon])=>world.within(area,{lat,lon}));
 }
 const labels=(city,row)=>[row[0],world.localName(city,row[0]),...row.slice(4)];
 function landmark(city,term){
  const q=fold(term);
  return landmarks(city).find(row=>labels(city,row).some(s=>fold(s)===q));
 }
 function searchTerm(city,term=''){
  const row=landmark(city,term);
  return row?.[4]||world.localName(city,term);
 }
 const key=p=>p.lon.toFixed(6)+','+p.lat.toFixed(6);
 const valid=p=>Number.isFinite(p?.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180;
 const cache=new Map();
 let nextRequest=0;
 async function read(url,headers={},signal){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),18000);
  try{
   const res=await fetch(url,{signal:signal?AbortSignal.any([controller.signal,signal]):controller.signal,credentials:'omit',headers});
   if(res.ok)return await res.json();
   throw Error('HTTP '+res.status);
  }finally{clearTimeout(timer)}
 }
 async function search(city,term,kind=''){
  let reason='';
  const area=world?.city(city||term);
  if(area&&city&&kind!=='hotel'){
   const q=fold(term);
   const local=landmarks(city).filter(row=>!q||labels(city,row).some(s=>fold(s).includes(q)))
    .map(([name,lat,lon,id,local])=>({name,lat,lon,address:[area.local,local||world.localName(city,name),id?'Wikidata '+id:''].filter(Boolean).join(' · ')}));
   try{
    const online=await photon(city,term,kind);
    if(!local.length)return online;
    if(online.length){
     const both=[...local,...online];
     both.notice='常去景点与开放地图';return both;
    }
   }catch(e){
    if(!local.length)throw e;
    local.notice='搜索服务暂不可用，以下为常去景点';
   }
   local.notice||='常去景点';return local;
  }
  if(!area&&typeof Domestic!=='undefined'&&Domestic.enabled()){
   try{
    const points=city?await Domestic.places(city,term,kind):await Domestic.center(term);
    if(points.length)return points;
    reason='高德未找到匹配地点。';
   }catch(e){reason=e.message}
  }
  const hits=await photon(city,term,kind);
  if(reason)hits.notice=reason+' 已改用开放地图。';
  return hits;
 }
 async function photon(city,term,kind=''){
  const area=world?.city(city||term);
  // Area-only requests use a nearby POI query, not a name search for the
  // city itself. The latter misses most attractions whose names omit the city.
  const nearby=area&&city&&kind&&!term.trim();
  const url=new URL(nearby?'https://photon.komoot.io/reverse':'https://photon.komoot.io/api/');
  if(area){
   if(nearby)url.searchParams.set('radius','20');
   else{
    url.searchParams.set('q',city&&term?(kind==='hotel'?term:searchTerm(city,term)):area.local||area.english||city);
    url.searchParams.set('bbox',area.bounds.join(','));
    url.searchParams.set('countrycode',area.iso);
   }
   url.searchParams.set('lat',area.center[0]);url.searchParams.set('lon',area.center[1]);
  }else url.searchParams.set('q',(city+' '+term).trim());
  url.searchParams.set('limit',kind?'30':'8');
  const tags=kind==='hotel'?['tourism:hotel','tourism:guest_house']:kind==='spot'?['tourism:attraction','tourism:museum','tourism:viewpoint','historic:monument','leisure:park']:[];
  for(const tag of tags)url.searchParams.append('osm_tag',tag);
  const {features}=await read(url,{'Accept-Language':'zh-CN,zh'});
  return features.filter(({properties:a,geometry})=>{
   if(!a?.name||!Array.isArray(geometry?.coordinates))return false;
   if(area){
    const [lon,lat]=geometry.coordinates;
    return a.countrycode?.toUpperCase()===area.iso&&world.within(area,{lon,lat});
   }
   if(!city)return true;
   if(a.countrycode&&a.countrycode!=='CN')return false;
   const names=[a.state,a.city,a.county,a.district].filter(Boolean);
   if(names.some(n=>n.replace(/市$/,'')===city.replace(/市$/,'')))return true;
   return !kind&&!a.city;
  }).slice(0,12).map(f=>{
   const a=f.properties,[lon,lat]=f.geometry.coordinates;
   const address=[a.state,a.city,a.district,a.street,a.housenumber].filter(Boolean).join(' ');
   const type={N:'node',W:'way',R:'relation'}[a.osm_type];
   return {lat,lon,name:a.name,address,osm:type&&Number.isSafeInteger(a.osm_id)?type+'/'+a.osm_id:null};
  }).filter(p=>valid(p)&&p.name);
 }
 async function table(points,mode,signal){
  const coordinates=points.map(key),url=providers[mode]+coordinates.join(';')+'?annotations=duration,distance';
  if(cache.has(url))return cache.get(url);
  await new Promise(r=>setTimeout(r,Math.max(0,nextRequest-Date.now())));
  nextRequest=Date.now()+1100;
  let data;
  try{data=await read(url,{},signal)}catch{throw Error('路网服务暂时无法连接，请重试，或手动选择离线估算。')}
  if(data.code!=='Ok')throw Error('未取得路网数据，请检查地点或更换出行方式。');
  const snap=points.map((p,i)=>{
   const d=data.sources?.[i]?.distance;
   if(!Number.isFinite(d)||d<0||d>500)throw Error(p.name+' 距可用道路过远或定位失败，请改选入口或切换出行方式。');
   return Math.round(d);
  });
  const edges=points.map((p,i)=>points.map((q,j)=>{
   if(i===j)return {time:0,km:0};
   const seconds=data.durations?.[i]?.[j],metres=data.distances?.[i]?.[j];
   if(!Number.isFinite(seconds)||seconds<=0||!Number.isFinite(metres)||metres<=0)return null;
   return {time:Math.ceil(seconds/60),km:metres/1000};
  }));
  const result={index:Object.fromEntries(coordinates.map((id,i)=>[id,i])),edges,snap,at:new Date().toISOString()};
  if(cache.size>=16)cache.delete(cache.keys().next().value);
  cache.set(url,result);
  return result;
 }
 async function prepare(s,c,mode,progress=()=>{},options={}){
  const transit=mode==='transit'||mode==='manual';
  if(!transit&&!Object.hasOwn(providers,mode)&&mode!=='offline')throw Error('请选择通勤方式。');
  const routing={mode:mode==='offline'?'car':mode,source:mode==='offline'?'offline':'OSRM',tables:{}};
  const groups=[];
  for(const [id,city] of Object.entries(c.cities)){
   const visits=c.visits.filter(p=>p.cityId===id);
   if(!visits.length)continue;
   const rows=[...s.hotels,...(s.hotelStays||[])].filter(h=>h.city===id);
   const hotels=rows.filter(valid);
   const area=world?.city(city.name);
   if(area&&[...hotels,...visits].some(p=>!world.within(area,p)))throw Error(city.name+' 有坐标超出当前选点范围，请核对酒店和景点位置。');
   if(!hotels.length)throw Error(city.name+' 需要酒店位置，请在生成区补充酒店坐标或搜索酒店。');
   if(s.mode==='demo'&&!city.demoBase&&!Object.hasOwn(TravelMOEA.PLACES,city.name.replace(/市$/,'')))
    throw Error(city.name+' 没有内置示例位置。请搜索酒店并设为示例住宿点。');
   if(mode==='offline')continue;
   const points=[...new Map([...hotels,...visits].map(p=>[key(p),p])).values()];
   if(points.length>100)throw Error(city.name+' 的酒店和景点合计超过 100 个，请减少候选。');
   groups.push({id,city,points,visits,hotels});
  }
  const abroad=groups.some(g=>world?.city(g.city.name));
  if(abroad&&mode==='transit'){
   const mobility=typeof module==='object'&&module.exports?require('./mobility'):TravelMobility;
   return {mode,source:'regional',tables:await mobility.tables(groups,c,progress,options)};
  }
  if(transit){
   const adapter=typeof module==='object'&&module.exports?require('./transit.js'):Transit;
   const tables=mode==='manual'?adapter.entered(groups):groups.length?await adapter.prepare(groups,c,progress,options):{};
   return {mode:'transit',source:mode==='manual'?'manual':'AMap',tables};
  }
  if(!abroad&&groups.length&&options.key&&options.preferAmap){
   const adapter=typeof module==='object'&&module.exports?require('./transit.js'):Transit;
   try{
    const tables=await adapter.prepare(groups,c,progress,{...options,mode});
    return {mode,source:'AMap',tables};
   }catch(e){
    if(options.signal?.aborted)throw e;
    routing.fallback=e.message+' 已改用 OSRM 路网。';
    progress(routing.fallback);
   }
  }
  for(const [i,g] of groups.entries()){
   options.signal?.throwIfAborted();
   progress('正在查询 '+g.city.name+' 的'+(mode==='walk'?'步行':'驾车')+'路线 · '+(i+1)+' / '+groups.length);
   let t;
   try{t=await table(g.points,mode)}catch(e){throw Error((routing.fallback||'')+e.message)}
   options.signal?.throwIfAborted();
   const edge=(a,b)=>t.edges[t.index[key(a)]][t.index[key(b)]];
   for(const p of g.visits){
    for(const h of g.hotels){
     if(!edge(h,p)||!edge(p,h))throw Error(h.name+' 与 '+p.name+' 之间缺少往返路线，请更换位置或交通方式。');
    }
    for(const q of g.visits)if(!edge(p,q))throw Error(p.name+' 到 '+q.name+' 无可用路线，请更换位置或交通方式。');
   }
   routing.tables[g.id]=t;
  }
  return routing;
 }
 return {table,search,photon,prepare,valid,key,landmarks,landmark,searchTerm};
})();
if(typeof module==='object'&&module.exports)module.exports=TripRoutes;
