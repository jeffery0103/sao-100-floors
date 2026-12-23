// MIT · Floor 045 blockout · AI assisted. Metres, +Y up, -Z north.
export const R=2800, eye=1.62, cell=20, roofY=900;
export const places=[
 // name, waypoint x,z, initial yaw, land use
 ['轉移門廣場',550,-1250,2.73,'澄階上城 · 安全區'],
 ['穹頂市場',550,-1360,0,'玻璃穹頂與中央商街'],
 ['研磨工坊',850,-1150,0,'東岸工藝街'],
 ['千瀑花園',-350,-630,.15,'下園 · 三層八渠與花階步道'],
 ['花槽村',-1100,-900,0,'西岸染料花田'],
 ['分水庭',600,-550,.42,'水閘與中城運河'],
 ['迷宮塔',0,196,0,'中央塔基 · 外徑 300 m · 塔頂 900 m'],
 ['舊引水廊',250,-200,1.23,'瀑後入口與引水拱廊'],
 ['高山水源',160,-1790,1.79,'北部源湖 · 山脊'],
 ['高地森林',-1650,-1100,0,'西北林道'],
 ['溪谷濕地',-985,850,-1.57,'蘆葦灘與木棧道'],
 ['蘆灣渡口',-1100,1550,-2.1,'下游船埠'],
 ['下游湖泊',450,875,Math.PI,'南湖觀景岸'],
 ['水力遺跡',1500,650,0,'東側水工遺址'],
 ['外緣棧台',0,2775,Math.PI,'南端鋼環與雲海'],
 ['觀瀑迴廊',-1000,-873,0,'西岸玻璃棚 · 雙向石階'],
 ['乾街',-993,-899,1.12,'花槽村下緣 · 乾涸支槽'],
 ['西橋市',-100,-1250,1.57,'城河西埠 · 玻璃與花材轉運'],
 ['染織里',-500,-1080,1.57,'染坊街與曬布院'],
 ['花渠埠',-800,-900,1.57,'上行觀瀑迴廊 · 西行乾街'],
 ['水輪街',750,-1150,1.57,'工坊支渠與磨坊'],
 ['引花堰',-1000,-1000,3.14,'山崖上游 · 花園引水口'],
 ['中城河階',300,-650,1.57,'分水庭與花田之間的渡街'],
 ['上城望瀑臺',-230,-1150,2.79,'俯望花階與西岸村落'],
 ['水位橋',-810,1260,2.2,'西側木棧臺與七道刻痕'],
 ['蓄水堰',400,-1250,3.087,'上城蓄水池與浮標'],
 ['水橋下街',550,-1278,0,'彩玻璃渡槽與貨艇'],
 ['蘆灣船階',-864,1550,-1.03,'南湖西岸 · 貨棧與繫船樁'],
 ['舊石堤',-820,1030,0,'踏石、木棧道與檢修井'],
 ['瀑幕側階',201,-234,1.57,'東崖 · 沿欄索向西入山'],
 ['檢修廊',164,-234,1.57,'浮尺、踏石與雙側維修道'],
 ['攔網室',122,-234,1.02,'絞盤、短網與解扣鉤'],
 ['蓄水圓廳',96,-234,1.57,'雙閘高台、中央石床與採光井'],
 ['分水閘臺',595,-573,1.95,'階梯盤、研磨輪與交班桌']
];
export const arrivalTilt=i=>({5:.12,33:-.13,26:.93,27:-.07,28:-.02,29:.11,30:.025,31:.008,32:.095,0:-.024,1:.115,7:.38,15:-.095,16:-.08,8:-.22,23:-.23,24:-.13,25:-.034}[i]??.015);
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=v=>{v=clamp(v,0,1);return v*v*(3-2*v)};
export const distance=(x,z)=>Math.hypot(x,z);
// The old plateau remains available for side-by-side walks.
export const plateau=new URLSearchParams(globalThis.location?.search).get('village')==='high';
// Three garden shelves share one header and eight spillways. Each outlet drops
// on the same 20 m grid interval as its supporting masonry and walkable grade.
export const spillways=Array.from({length:8},(_,i)=>-605+i*50);
export const drops=[-800,-740,-680];
const rawLevels=plateau?[79,71,63,55.5]:[64.5,61.5,58.5,55.5];
export const levels=rawLevels.map(h=>h+20);
const bands=[[-2800,161],[-2400,150],[-1820,150],[-1600,85],[-900,85],[-800,80],[-760,56],[-550,55],[-200,35],[220,35],[850,20],[1020,10],[2020,10],[2800,4]];
function terrain(x,z){
 // A boundary cell may sample a node beyond the last latitude.
 // Extend the southern grade flat instead of wrapping to the northern summit.
 let y=bands.at(-1)[1];
 for(let i=1;i<bands.length;i++){
  let [a,h]=bands[i-1],[b,k]=bands[i];
  if(z<=b){y=h+(k-h)*clamp((z-a)/(b-a),0,1);break}
 }
 const {sin,cos,abs}=Math;
 const flank=smooth((abs(x)-1050)/1150),north=smooth((-z-1770)/700);
 const noise=sin(x/165)*cos(z/119)+.42*sin((x+z)/57)+.22*cos((x-z)/31);
 const ridge=Math.max(flank,north*smooth((distance(x*.55,z+2100)-267)/245));
 const city=smooth((Math.max(abs(x-550)-450,abs(z+1250)-372))/150);
 const west=smooth((distance(x+1100,z+900)-180)/320);
 const hills=(40+noise*16+26*cos((x+z)/390))*ridge;
 const bank=smooth((abs(x)-600)/620);
 // Blend the western valley back into the northern highlands and lower gardens.
 const valley=smooth((-x-180)/420)*smooth((x+1640)/320);
 const villageY=z<=-1000?85-20*clamp((z+1340)/340,0,1)
  :z<=-900?65:65-9*clamp((z+900)/140,0,1);
 if(!plateau && z>=-1600 && z<=-760)y+=(villageY-y)*valley;
 const channel=smooth((distance(x+1080,z+1240)-360)/140)*smooth((Math.max(abs(x+850)-270,abs(z+820)-44))/100);
 const floodplain=smooth((abs(x)-880)/220)+smooth((-z-1580)/120)*smooth((abs(x)-120)/500);
 y=y+Math.min(1,floodplain)*smooth((abs(z+1760)-20)/70)*city*west*channel*(hills+bank*(3+noise*2))*(1-smooth((distance(x,z)-2550)/240));
 // A rock spur carries the high leat. Its toe sits under the lowest cascade.
 const lip=(plateau?85:65)+30;
 // Approach the upper weir from the back on a climbing street rather than
 // crossing the cliff face. Keep the west bypass at its own original grade.
 const back=smooth((200-abs(x+1000))/60)*smooth((z+1320)/140)*smooth((-z-880)/20);
 const rise=clamp((-z-900)/280,0,1);
 y+=((lip-30)+rise*(30+220*.009)-y)*back;
 const shoulder=smooth((100-abs(x+1000))/20)*smooth((-z-920)/40)*smooth((z+1760)/40);
 const crest=lip+(-z-960)*.009;
 y+=(crest-y)*shoulder;
 // Level building benches on the central river terrace, sloping down to the cross street.
 const apron=smooth((x+130)/180)*smooth((1050-x)/150)*smooth((z+790)/60)*smooth((-z-550)/50);
 y+=(55+(-z-550)/180-y)*apron;
 // Ease the upper-city escarpment into the southern cross-street.
 const east=smooth((x+100)/160)*smooth((1360-x)/230);
 if(z>=-940&&z<=-560)y+=((85-30*clamp((z+940)/300,0,1))-y)*east;
 // The old village drains east to the shared head race. On either flank
 // a long incline bypasses the steepest parts of the planted terraces.
 if(z>=-1140&&z<=-580){
  const start=plateau?85:65;
  const n=clamp((z+900)/80,0,1);
  const foot=rawLevels[3];
  const level=rawLevels[0]+drops.reduce((h,a,i)=>h+(rawLevels[i+1]-rawLevels[i])*clamp((z-a)/20,0,1),0);
  const ramp=rawLevels[0]+(foot-rawLevels[0])*clamp((z+820)/180,0,1);
  const terrace=smooth((x+680)/40)*smooth((-x-220)/20);
  const target=z< -820?start+n*(rawLevels[0]-start):ramp+(level-ramp)*terrace;
  const climb=clamp((-z-840)/260,0,1);
  const north=target+(85-target)*climb*smooth((x+620)/220);
  const bankY=rawLevels[0]+(85-rawLevels[0])*clamp((x+240)/240,0,1);
  const eastRamp=bankY+(foot-bankY)*clamp((z+840)/200,0,1);
  const basin=x> -240?Math.max(eastRamp+(85-eastRamp)*climb,north):north;
  const mix=smooth((60-x)/100)*smooth((-z-580)/40)*smooth((x+1320)/120)
   *smooth((z+1140)/120)*smooth((x+830)/120)+smooth((-x-710)/120)*smooth((z+920)/20)*smooth((-z-580)/40)*smooth((x+1320)/120);
  y+=(basin-y)*mix;
 }
 // Keep local stair dimensions independent of the regional uplift.
 const t=clamp((-z-200)/440,0,1);
 const eastBank=clamp((x+220)/220,0,1);
 const upland=clamp((-z-840)/380,0,1)*clamp((x+800)/600,0,1);
 const shelf=Math.max(eastBank,upland);
 const southGrade=clamp((-z-940)/260,0,1);
 const uplift=t*(20+shelf*(70+40*southGrade));
 const northRise=clamp((-z-1600)/220,0,1);
 // Level lake shelf, broken ridges outside its watershed.
 const source=clamp((-z-1760)/60,0,1);
 const peak=(a,b,w,d)=>Math.exp(-(((x-a)/w)**2+((z-b)/d)**2));
 const peaks=peak(-1080,-2140,480,390)+peak(980,-2100,430,440)+.65*peak(80,-2530,460,270);
 const rock=smooth((distance(x*.5,z+2100)-280)/150);
 const divide=source*rock*(158+noise*23)*peaks;
 const forest=178*peak(-1850,-1330,410,520)*smooth((-x-1320)/310);
 const meadow=peak(-1670,260,430,670)*(21+8*sin(x/74)+6*cos(z/49))*smooth((-x-1200)/220);
 let land=y+uplift+(250-uplift)*northRise+divide+forest+meadow;
 // Bench for the final turn. Keep the foot of the trestle perpendicular
 // to the towpath so the railings cannot run through the walking lane.
 if(z===-1620)land+=(215-land)*smooth((104-abs(x-550))/60);
 // Pin pond beds through a full grid cell beyond each shoreline.
 const shelfAt=(a,b,w,h,level)=>{
  const r=distance((x-a)/w,(z-b)/h);
  land+=(level-land)*smooth((1.45-r)/.35);
 };
 shelfAt(400,-1200,96,72,215);
 shelfAt(-810,825,168,112,20);
 shelfAt(450,1510,674,498,10);
 shelfAt(0,-2100,548,283,400);
 // Keep the lake dam intact except at the gorge. The western feeder
 // follows a graded shelf at the foot, below the old switchbacks.
 if(z>=-1820&&z<=-1600&&abs(x)<=140){
  const northEdge=400-185*clamp((z+1780)/180,0,1);
  land+=(Math.max(land,northEdge)-land)*smooth((160-abs(x))/40);
 }
 if(x<=-200&&x>=-1200&&z>=-1640&&z<=-1500){
  const inlet=lip+20+620*.009;
  const bench=x>=-1000?215+(inlet-215)*clamp((-x-200)/780,0,1)
   :inlet+(105+(plateau?20:0)-inlet)*clamp((-x-1020)/160,0,1);
  land+=(bench-land)*smooth((80-abs(z+1580))/60);
 }
 // The rock mass surrounds the north tower foot. Leave the south door,
 // ring road and existing waterways outside the buttresses.
 if(z< -540||z>120||x< -260||x>200)return land;
 const skirt=smooth((x+260)/130)*smooth((120-z)/210)*smooth((160-x)/50)*smooth((z+520)/180);
 const cliff=smooth((180-x)/40);
 const saddle=peak(-85,-94,88,140)*142+peak(-148,-292,64,100)*63;
 const spine=122+( -z-200)*.009+saddle*smooth((60-x)/60);
 const head=smooth((x-20)/40)*smooth((-z-160)/40)*smooth((z+560)/20);
 return land+(Math.max(land,spine)-land)*cliff*Math.max(skirt,head);
}
// Use the same triangles for rendering, road placement and walking.
const grid=new Map();
function node(x,z){
 const id=x+z*10000;
 if(!grid.has(id))grid.set(id,terrain(x,z));
 return grid.get(id);
}
function groundGrid(x,z){
 const a=Math.floor(x/cell)*cell,b=Math.floor(z/cell)*cell;
 const u=(x-a)/cell,v=(z-b)/cell;
 const l=node(a,b),r=node(a+cell,b+cell);
 return (1-Math.max(u,v))*l+Math.min(u,v)*r+Math.abs(u-v)*(u>v?node(a+cell,b):node(a,b+cell));
}
// Each survey row has a shared water elevation across its entire width.
// The two long drops cut into the face, with wider plunge pools below them.
// X, Z, bed elevation, half width. North and south seams meet the 20 m mesh.
export const outlet=[
 [0,-1840,400,16],[3,-1820,398,15],[0,-1800,393,12],
 [-8,-1780,387,12],[-12,-1772,352,13],[-17,-1760,349,23],
 [-22,-1740,346,19],[-15,-1720,331,15],[0,-1700,316,14],
 [10,-1692,312,12],[12,-1684,262,13],[17,-1674,259,23],
 [29,-1660,256,21],[38,-1640,246,15],[43,-1620,220,18],
 [40,-1600,215,21]
];
const rim=120;
export const gorgeRows=outlet.map(([x,z,y,w],i)=>{
 const end=!i||i===outlet.length-1;
 function bank(s){
  const edge=x+s*w, crest=groundGrid(s*rim,z);
  const shoulder=Math.max(y+9,crest+3+5*Math.sin(i*.93+s));
  const mark=(a,h)=>[edge+(s*rim-edge)*a,end?y:h,z];
  return [mark(0,y),mark(.055,y+2.5),mark(.20+.046*Math.sin(i*1.71+s),y+7+(shoulder-y)*.26),
   mark(.46+.10*Math.cos(i*1.31+s),shoulder),mark(.76,(crest+shoulder)/2),[s*rim,crest,z]];
 }
 return [...bank(-1).reverse(),...bank(1)];
});
function gorgeAt(z){
 return outlet.findIndex((p,i)=>i>0&&p[1]>=z)-1;
}
// Slice the rendered quads along their actual NW–SE diagonal. Reuse this
// section for walking and for checking the freeboard on both sides.
export function ground(x,z){
 if(x<=-rim||x>=rim||z<=-1840||z>=-1600)return groundGrid(x,z);
 const i=gorgeAt(z),a=gorgeRows[i],b=gorgeRows[i+1];
 const t=(z-a[0][2])/(b[0][2]-a[0][2]);
 const mix=(p,q,k)=>p[k]+t*(q[k]-p[k]);
 const sample=(p,q,r,s)=>{
  const u=mix(p,q,0),v=mix(r,s,0);
  return mix(p,q,1)+(mix(r,s,1)-mix(p,q,1))*(x-u)/(v-u);
 };
 for(let j=1;j<a.length;j++){
  if(x>mix(a[j],b[j],0))continue;
  return x<=mix(a[j-1],b[j],0)
   ?sample(a[j-1],b[j-1],a[j-1],b[j])
   :sample(a[j-1],b[j],a[j],b[j]);
 }
 return groundGrid(x,z);
}
export const roads=[],streams=[];
function line(list,w,pts){
 for(let i=1;i<pts.length;i++)list.push([...pts[i-1],...pts[i],w]);
}
const road=(w,...p)=>line(roads,w,p.map(i=>Array.isArray(i)?i:places[i].slice(1,3)));
// Fold the ascent across the contour instead of running straight up the scarp.
// Circular returns keep both edges of the mountain walk clear of each other.
export const ridgeTrail=[[160,-1790]];
for(const [x,z,s] of [[525,-1785,1],[302,-1742,-1],[674,-1690,1],[200,-1640,-1]]){
 for(let i=0;i<=10;i++){
  const t=i*Math.PI/10;
  ridgeTrail.push([x+4.3*s*Math.sin(t),z-4.3*Math.cos(t)]);
 }
}
ridgeTrail.push([544,-1610],[548,-1609],[550,-1606],[550,-1598]);
road(12,[550,-1598],1,0,[550,-1150],2,[850,-910],[1070,-720],[1060,-570],5,7,[165,-140],[186,32],[148,134],6);
road(12,0,[150,-1250],[-500,-1250],[-740,-900],4,[-1300,-896],[-1440,-1090],[-1570,-1010],9,[-1830,-1050],[-1690,-842],[-1960,-780],[-1790,-626],[-2020,-295],[-1800,520],10,11,[-540,1840],[-290,2130],[0,2270],14);
road(7,4,[-1100,-840],[-800,-840],[-740,-840],[-740,-580],3,[-40,-550],5);
road(8,3,[-560,60],[-510,410],[-621,650],[-886,650],10);
road(8,[-621,650],[-614,750],[-240,750],12,13,[1880,80],[1520,-510],[1060,-570]);
road(12,6,[0,590],12,[1160,1170],[1230,1820],[740,2220],[0,2270]);
road(9,6,[-220,130],[-560,60]);
road(10,13,[1030,300],[400,300],6);
for(const x of [150,250,350,450,550,650,750,850,950]){
 if(x===350||x===450){
  const bank=x===350?320:480;
  road(7,[x,-1598],[x,-1290],[bank,-1250],[bank,-1150],[x,-1110],[x,-900]);
 }else road(x===550?12:7,[x,-1598],[x,-900]);
}
// North-bank towpath serves the bridge heads and the lower trestle landing.
road(4,[150,-1598],[950,-1598]);
for(let z=-1550;z<=-950;z+=100)road(z===-1250?12:7,[150,z],[950,z]);
road(6,[350,-900],[650,-900]);
road(6,[750,-900],[850,-900],[950,-900]);
road(5,[-1260,-920],[-1260,-790]);
for(const z of [-920,-900,-790])road(7,[-1260,z],[z===-920?-1100:-940,z]);
road(9,[-1100,-920],[-1100,-790]);
road(7,11,[-875,1550]);
// The east ramp joins the road from the upper city. Both stairways return to the village.
road(7,[-800,-900],[-800,-866],[-1000,-866],15);
for(const x of [-1036,-964])road(6,[x,-900],[x,-866]);
// North market street and southern carriage route form a loop through both banks.
export const avenues=[
 [[450,-1350],[150,-1350],[-100,-1350],[-360,-1350],[-500,-1250]],
 [[450,-1050],[150,-1050],[-130,-1080],[-500,-1080],[-740,-1080],[-800,-980],[-800,-900]],
 [[-100,-1350],[-130,-1080],[-40,-950],[150,-950]],
 [[-360,-1350],[-360,-1080],[-360,-940],[-500,-940],[-500,-1250]],
 [[-740,-900],[-500,-940]], [[-740,-1080],[-740,-900]],
 [[-800,-866],[-740,-840],[-740,-580]],
 [[-1100,-790],[-740,-790]], [[-1100,-900],[-1160,-900],[-1160,-790]],
 [[150,-950],[150,-650],[300,-650],[600,-650],[850,-650],[1060,-570]],
 [[550,-950],[550,-550]], [[850,-910],[850,-650]],
 [[300,-650],[300,-550]], [[600,-650],[600,-550]],
 [[-1100,-920],[-1100,-1180],[-1020,-1180],[-1020,-1000],[-980,-1000],[-980,-1180],[-900,-1180],[-900,-900]],
 [[-100-30*200/270,-1150],[-360,-1150]], [[-230,-1350],[-230,-1080]],
 [[-740,-980],[-500,-980]], [[-620,-1080],[-620,-920]]
];
for(const path of avenues)road(8,...path);
// Join the terrace walks to the west landing, dye district and east bank.
export const gardenWalks=[
 [[-800,-840],[-680,-700]],
 [[-800,-866],[-800,-840],[-680,-840],[-680,-630],[-350,-630]],
 [[-740,-790],[-680,-790]], [[-680,-760],[-380,-760],[-240,-760]],
 [[-680,-700],[-380,-700],[-240,-700]],
 [[-380,-630],[-380,-700],[-380,-760],[-380,-840],[-360,-940]],
 [[-680,-840],[-380,-840],[-240,-840],[-311,-946],[-360,-1080]],
 [[-240,-840],[-240,-760],[-240,-700],[-240,-630],[-350,-630]],
 [[-240,-630],[-40,-650],[150,-650]], [[-240,-840],[-40,-950]]
];
for(const path of gardenWalks)road(5,...path);
// Low stone causeway, ferry access, and a separate high return via the east road.
road(6,11,[-1010,1440],[-870,1260],[-766,1260],[-665,1160],[-450,1020],12);
road(5,10,[-927,940],[-855,940],[-742,940],[-450,1020]);
road(5,7,[228,-234],[200,-234]);
// Narrow trade lanes and rural circuits. Each end joins an existing route.
export const circuits=[
 [[-360,-1350],[-485,-1350],[-500,-1250]],
 [[-740,-1080],[-610,-1190],[-500,-1250]],
 [[-500,-940],[-220,-965],[-130,-1080]],
 [[150,-950],[350,-850],[600,-850],[850,-910]],
 [[-1650,-1100],[-2020,-1260],[-2310,-890],[-2200,-540],[-2020,-295]],
 [[-1800,520],[-1710,970],[-1440,1350],[-1100,1550]],
 [[1500,650],[1880,960],[1580,1440],[1230,1820]],
 [[1160,1170],[980,940],[770,855],[450,875]],
 [[1060,-570],[1340,-950],[1800,-820],[2080,-420],[1880,80]]
];
for(const path of circuits)road(5,...path);
// Canonicalise coincident axes before placing railings, crossings or housing.
const corridors=[];
for(const e of [...roads].sort((a,b)=>b[4]-a[4])){
 const [x,z,u,v,w]=e,L=Math.hypot(u-x,v-z),dx=(u-x)/L,dz=(v-z)/L;
 let spans=[[0,L]];
 for(const [a,b,c,d] of corridors){
  if(Math.abs((a-x)*dz-(b-z)*dx)>1e-6||Math.abs((c-x)*dz-(d-z)*dx)>1e-6)continue;
  const l=(a-x)*dx+(b-z)*dz,r=(c-x)*dx+(d-z)*dz;
  spans=spans.flatMap(([p,q])=>[[p,Math.min(q,l,r)],[Math.max(p,l,r),q]].filter(([i,j])=>j-i>.001));
 }
 for(const [i,j] of spans)corridors.push([x+i*dx,z+i*dz,x+j*dx,z+j*dz,w]);
}
roads.splice(0,roads.length,...corridors);
export const ridgeLinks=[];
line(ridgeLinks,4.2,ridgeTrail);
roads.push(...ridgeLinks);
// Keep the original seed corridors for parcel and planting generation.
export const seedRoads=roads.slice();
function traverse(x,z,u,v,width,via){
 const i=roads.findIndex(e=>e[0]===x&&e[1]===z&&e[2]===u&&e[3]===v);
 const path=[[x,z],...via,[u,v]];
 if(i<0)throw Error("Missing traverse");
 if(x===-240)gardenWalks[gardenWalks.length-1]=path;
 else avenues.push(path);
 roads.splice(i,1,...via.concat([[u,v]]).map((p,j)=>[...path[j],...p,width]));
}
traverse(-1440,-1090,-1570,-1010,6,[[-1495,-1175],[-1530,-1000],[-1570,-1060]]);
traverse(-240,-840,-40,-950,5,[[-136,-897.2],[-102,-825],[-82,-953],[-62,-895]]);

export const isRidge=e=>ridgeLinks.includes(e);
// Survey both edges and propagate the clearance required by the next bent.
// The same piecewise-linear deck is used for rendering and foot height.
export const bents=[];
const trailBins=new Map();
for(const [x,z,u,v] of ridgeLinks){
 const n=Math.ceil(Math.hypot(u-x,v-z)/4);
 for(let i=0;i<n;i++)bents.push([x+(u-x)*i/n,z+(v-z)*i/n]);
}
bents.push(ridgeTrail.at(-1).slice());
for(const [i,p] of bents.entries()){
 const [x,z]=p,prev=bents[i-1]||p,next=bents[i+1]||p;
 const angle=q=>Math.atan2(q[1],q[0]);
 const a=angle([x-prev[0],z-prev[1]]),b=angle([next[0]-x,next[1]-z]);
 const t=!i?b:!bents[i+1]?a:Math.atan2(Math.sin(a)+Math.sin(b),Math.cos(a)+Math.cos(b));
 const dx=-Math.sin(t),dz=Math.cos(t);
 const top=Math.max(...[-2.18,0,2.18].map(s=>ground(x+dx*s,z+dz*s)));
 p.push(top+Math.min(1.35,.52+Math.min(x-160,Math.hypot(x-550,z+1598))*.055),dx,dz);
}
// Lower end meets the main headrace span (214.04 m water + 2.5 m clear + .5 m deck).
bents.at(-1)[2]=217.04;
for(const rows of [bents,[...bents].reverse()]){
 for(let i=1;i<rows.length;i++){
  const p=rows[i-1],q=rows[i];
  q[2]=Math.max(q[2],p[2]-.175*Math.hypot(q[0]-p[0],q[1]-p[1]));
 }
}
for(let i=1;i<bents.length;i++){
 const [a,b]=bents[i-1],[x,z]=bents[i];
 for(let u=Math.floor((Math.min(a,x)-3)/10);u<=Math.floor((Math.max(a,x)+3)/10);u++)
 for(let v=Math.floor((Math.min(b,z)-3)/10);v<=Math.floor((Math.max(b,z)+3)/10);v++){
  const k=u*1000+v;
  if(!trailBins.has(k))trailBins.set(k,[]);
  trailBins.get(k).push(i);
 }
}
export function ridgeHeight(x,z){
 let best=2.11,h;
 for(const i of trailBins.get(Math.floor(x/10)*1000+Math.floor(z/10))||[]){
  const [a,b,c]=bents[i-1],[u,v,y]=bents[i],dx=u-a,dz=v-b;
  const t=clamp(((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz),0,1);
  const d=Math.hypot(x-a-dx*t,z-b-dz*t);
  if(d<best){best=d;h=c+t*(y-c)}
 }
 return h;
}
// Physical widths in metres. Colour follows hydraulic role, never a width threshold.
export const waterColors={main:'#176ab2',branch:'#76e0f5'};
export const trunks=[],branches=[];
function course(group,w,...points){
 const start=streams.length;
 line(streams,w,points);
 group.push(...streams.slice(start));
}
const main=(...args)=>course(trunks,...args);
const canal=(...args)=>course(branches,...args);
export const lakes=[[0,-2100,510,257],[450,1510,640,465],[-690,1520,180,108],[-810,825,135,80],[400,-1200,68,44]];
// Preserve the two bridge axes through the market, narrow at the city walls.
main(32,[0,-2100],[0,-1840]);
export const gorgeEdges=new Set();
for(let i=1;i<outlet.length;i++){
 const a=outlet[i-1],b=outlet[i];
 main(a[3]+b[3],a.slice(0,2),b.slice(0,2));
 gorgeEdges.add(trunks.at(-1));
}
main(42,[40,-1600],[40,-1580]);
main(38,[40,-1580],[25,-1410],[20,-1240],[-62,-1100],[-160,-970],[-180,-810],[-180,-720]);
main(44,[-180,-720],[-213,-596],[-270,-470],[-320,-340],[-365,-210],[-383,-60],[-420,80]);
main(52,[-420,80],[-545,220],[-603,363],[-750,560],[-786,685],[-810,825]);
// Eastern branch follows the milling district and receives the tower tailrace.
main(30,[40,-1580],[400,-1580],[700,-1580]);
main(30,[700,-1580],[700,-1200],[700,-940],[680,-800],[680,-555],[480,-310],[340,20]);
main(44,[340,20],[405,172],[555,295],[650,530],[614,688],[692,850],[700,1100],[700,1300]);
// The gauge bridge lies on the principal outflow. A smaller relief channel
// skirts the marsh. Both reach the same southern lake before the rim.
main(36,[-810,825],[-810,1280],[-690,1520],[-462,1570],[-277,1520],[250,1550]);
canal(16,[-810,825],[-671,892],[-575,1010],[-408,1080],[-285,1245],[205,1440]);
main(48,[430,1720],[410,2020],[268,2130],[90,2280],[28,2440],[-120,2640],[-120,2796]);
// The broad headrace is artificial even though it exceeds 20 m.
canal(24,[80,-550],[80,-490],[80,-225],[140,-225],[180,-225],[220,-180],[340,20]);
canal(16,[400,-1200],[70,-1200],[20,-1240]);
canal(16,[400,-1200],[700,-1200]);
canal(20,[400,-1580],[400,-1200]);
// Feed both ends of the garden header. Collect pairs of falls, then
// reunite four pairs at two separate bends rather than one radial fan.
canal(14,[-160,-970],[-240,-900],[-255,-820],[-305,-820],[-355,-820],[-405,-820]);
canal(14,[-605,-820],[-555,-820],[-505,-820],[-455,-820],[-405,-820]);
for(const x of spillways)canal(10,[x,-820],[x,-710],[x,-600],[x,-580]);
for(let i=0;i<4;i++){
 const x=spillways[2*i]+25;
 for(const dx of [-25,25])canal(10,[x+dx,-580],[x,-548]);
 const outlet=i<2?[-430,-452]:[-315,-505];
 canal(13,[x,-548],outlet);
}
canal(18,[-430,-452],[-361,-401],[-320,-340]);
canal(18,[-315,-505],[-270,-470]);
// Branches rejoin existing watercourses. Point order is upstream to downstream.
export const canals=[
 [[-1000,-1580],[-1200,-1580],[-1200,-1390],[-1200,-1090],[-1200,-900],[-1200,-820],[-1082,-820],[-918,-820],[-605,-820]],
 [[20,-1240],[-80,-1200],[-280,-1200],[-460,-1170],[-560,-1110],[-560,-980],[-605,-820]],
 [[400,-1200],[400,-910],[360,-810],[360,-710],[430,-610],[520,-550],[510,-480],[480,-310]],
 [[700,-1200],[800,-1200],[800,-1000],[700,-940]],
 [[20,-1240],[0,-880],[40,-760],[80,-600],[80,-550],[-40,-510],[-270,-470]],
 [[700,-940],[612,-618],[616,-592],[600,-574],[510,-480],[250,-220],[340,20]]
];
for(const path of canals)canal(12,...path);
// High, gravity-fed water reaches the header behind the moving curtains.
// Catch basins on either side of the dry bays return to the southern collector.
export const flowerFeed=[[-1000,-1500],[-1000,-1080],[-1000,-954]];
canal(14,[40,-1580],[-200,-1580],[-600,-1580],[-1000,-1580],flowerFeed[0],...flowerFeed.slice(1));
for(const sign of [-1,1]){
 canal(9,[-1000,-954],[-1000+sign*70,-954],[-1000+sign*76,-924],[-1000+sign*76,-907]);
 const x=-1000+sign*82;
 canal(6,[-1000+sign*76,-907],[x,-907],[x,-840],[x,-820]);
}
export function nearest(x,z,[a,b,c,d]){
 const t=clamp(((x-a)*(c-a)+(z-b)*(d-b))/((c-a)**2+(d-b)**2),0,1);
 return Math.hypot(x-a-t*(c-a),z-b-t*(d-b));
}
export const hits=(x,z,list,pad=0)=>list.some(e=>nearest(x,z,e)<e[4]/2+pad);
export function wet(x,z,pad=0){
 if(z> -1840&&z< -1600&&Math.abs(x)<rim){
  const i=gorgeAt(z),a=outlet[i],b=outlet[i+1],t=(z-a[1])/(b[1]-a[1]);
  return Math.abs(x-a[0]-t*(b[0]-a[0]))<=a[3]+t*(b[3]-a[3])+pad;
 }
 return lakes.some(([a,b,w,d])=>((x-a)/(w+pad))**2+((z-b)/(d+pad))**2<1)||hits(x,z,streams,pad);
}
// Same priority as survey clipping. Limit per-frame probes to nearby roads.
const streets=new Map(),streetKey=(x,z)=>Math.floor(x/32)*1000+Math.floor(z/32);
for(const e of roads){
 const [a,b,c,d,w]=e;
 for(let i=Math.floor((Math.min(a,c)-w)/32);i<=Math.floor((Math.max(a,c)+w)/32);i++)
 for(let j=Math.floor((Math.min(b,d)-w)/32);j<=Math.floor((Math.max(b,d)+w)/32);j++){
  const k=i*1000+j;
  if(!streets.has(k))streets.set(k,[]);
  streets.get(k).push(e);
 }
}
const localRoads=(x,z)=>streets.get(streetKey(x,z))||[];
export const paved=(x,z)=>hits(x,z,localRoads(x,z));
export const bridge=(x,z)=>paved(x,z)&&wet(x,z);
export const freeboard=.96;
// Shared pool elevations in metres. The high village uses the plateau datum.
const datum=new Map([
 ['0,-2100',399.04],
 ['0,-1840',399.04],
 ['3,-1820',397.04],
 ['0,-1800',392.04],
 ['-8,-1780',386.04],
 ['-12,-1772',351.04],
 ['-17,-1760',348.04],
 ['-22,-1740',345.04],
 ['-15,-1720',330.04],
 ['0,-1700',315.04],
 ['10,-1692',311.04],
 ['12,-1684',261.04],
 ['17,-1674',258.04],
 ['29,-1660',255.04],
 ['38,-1640',245.04],
 ['43,-1620',219.04],
 ['40,-1600',214.04],
 ['40,-1580',214.04],
 ['25,-1410',214.04],
 ['20,-1240',214.04],
 ['-62,-1100',172.44],
 ['-160,-970',plateau?129.61:122.77],
 ['-180,-810',plateau?109.46:99.27],
 ['-180,-720',plateau?97.71:92.92],
 ['-213,-596',73.2],
 ['-270,-470',61.74],
 ['-320,-340',48.4],
 ['-365,-210',35.07],
 ['-383,-60',34.04],
 ['-420,80',34.04],
 ['-545,220',34.04],
 ['-603,363',30.64],
 ['-750,560',25.94],
 ['-786,685',20.93],
 ['-810,825',19.04],
 ['400,-1580',214.04],
 ['700,-1580',214.04],
 ['700,-1200',214.04],
 ['700,-940',174.04],
 ['680,-800',160.04],
 ['680,-555',126.51],
 ['480,-310',62.83],
 ['340,20',34.04],
 ['405,172',34.04],
 ['555,295',32.25],
 ['650,530',26.66],
 ['614,688',22.9],
 ['692,850',17.64],
 ['700,1100',9.04],
 ['700,1300',9.04],
 ['-810,1280',9.04],
 ['-690,1520',9.04],
 ['-462,1570',9.04],
 ['-277,1520',9.04],
 ['250,1550',9.04],
 ['-671,892',19.03],
 ['-575,1010',9.63],
 ['-408,1080',9.04],
 ['-285,1245',9.04],
 ['205,1440',9.04],
 ['430,1720',9.04],
 ['410,2020',9.04],
 ['268,2130',8.61],
 ['90,2280',7.04],
 ['28,2440',5.81],
 ['-120,2640',4.27],
 ['-120,2796',3.07],
 ['80,-550',125.89],
 ['80,-490',123.65],
 ['80,-225',121.27],
 ['140,-225',121.27],
 ['180,-225',40.58],
 ['220,-180',34.04],
 ['400,-1200',214.04],
 ['70,-1200',214.04],
 ['-240,-900',plateau?114.36:98.97],
 ['-255,-820',plateau?98.04:83.54],
 ['-305,-820',plateau?98.04:83.54],
 ['-355,-820',plateau?98.04:83.54],
 ['-405,-820',plateau?98.04:83.54],
 ['-605,-820',plateau?98.04:83.54],
 ['-555,-820',plateau?98.04:83.54],
 ['-505,-820',plateau?98.04:83.54],
 ['-455,-820',plateau?98.04:83.54],
 ['-605,-710',plateau?82.04:77.54],
 ['-605,-600',72.59],
 ['-605,-580',71.46],
 ['-555,-710',plateau?82.04:77.54],
 ['-555,-600',72.59],
 ['-555,-580',71.46],
 ['-505,-710',plateau?82.04:77.54],
 ['-505,-600',72.59],
 ['-505,-580',71.46],
 ['-455,-710',plateau?82.04:77.54],
 ['-455,-600',72.59],
 ['-455,-580',71.46],
 ['-405,-710',plateau?82.04:77.54],
 ['-405,-600',72.59],
 ['-405,-580',71.46],
 ['-355,-710',plateau?82.04:77.54],
 ['-355,-600',72.59],
 ['-355,-580',71.46],
 ['-305,-710',plateau?82.04:77.54],
 ['-305,-600',72.59],
 ['-305,-580',71.46],
 ['-255,-710',plateau?82.04:77.54],
 ['-255,-600',72.59],
 ['-255,-580',71.46],
 ['-580,-548',69.53],
 ['-430,-452',59.89],
 ['-480,-548',69.53],
 ['-380,-548',69.53],
 ['-315,-505',65.33],
 ['-280,-548',69.53],
 ['-361,-401',54.66],
 ['-1000,-1580',plateau?139.62:119.62],
 ['-1200,-1580',plateau?124.04:104.04],
 ['-1200,-1390',104.04],
 ['-1200,-1090',plateau?104.04:89.33],
 ['-1200,-900',plateau?104.04:84.04],
 ['-1200,-820',plateau?98.04:83.54],
 ['-1082,-820',plateau?98.04:83.54],
 ['-918,-820',plateau?98.04:83.54],
 ['-80,-1200',208.25],
 ['-280,-1200',plateau?194.36:193.18],
 ['-460,-1170',plateau?155.92:148.52],
 ['-560,-1110',plateau?131.38:117.73],
 ['-560,-980',plateau?115.26:97.23],
 ['400,-910',171.04],
 ['360,-810',161.04],
 ['360,-710',151.04],
 ['430,-610',137.9],
 ['520,-550',125.35],
 ['510,-480',107.31],
 ['800,-1200',214.04],
 ['800,-1000',183.27],
 ['0,-880',172.48],
 ['40,-760',156.26],
 ['80,-600',135.86],
 ['-40,-510',106.54],
 ['612,-618',139.54],['616,-592',125.46],['600,-574',125.46],
 ['250,-220',34.04],
 ['-200,-1580',214.04],
 ['-600,-1580',plateau?175.88:165.62],
 ['-1000,-1500',plateau?138.9:118.9],
 ['-1000,-1080',plateau?135.12:115.12],
 ['-1000,-954',plateau?130.2:110.2],
 ['-1070,-954',plateau?130.2:110.2],
 ['-1076,-924',plateau?109.31:89.31],
 ['-1076,-907',plateau?104.84:84.84],
 ['-1082,-907',plateau?104.84:84.84],
 ['-1082,-840',plateau?99.54:83.67],
 ['-930,-954',plateau?130.2:110.2],
 ['-924,-924',plateau?109.31:89.31],
 ['-924,-907',plateau?104.84:84.84],
 ['-918,-907',plateau?104.84:84.84],
 ['-918,-840',plateau?99.54:83.67],
]);
function axis(e){
 const [x,z,u,v,width]=e,L=Math.hypot(u-x,v-z),dx=(u-x)/L,dz=(v-z)/L;
 return {e,x,z,L,dx,dz,width,at:(a,b)=>(a-x)*dx+(b-z)*dz,
  point:(s,t=0)=>[x+s*dx-t*dz,z+s*dz+t*dx]};
}
export const basins=lakes.map(([x,z,w,d],i)=>({x,z,w,d,y:[399.04,9.04,9.04,19.04,214.04][i]}));
export const channels=new Map();
for(const e of [...trunks,...branches]){
 const a=axis(e),[x,z,u,v,w]=e;
 const head=datum.get(x+','+z),tail=datum.get(u+','+v);
 const cuts=[{s:0,y:head}];
 // Keep the full width of each confluence at one datum. Place weirs between mouths.
 const fall=head-tail,margin=Math.min(a.L*.36,w*.56+1);
 // Surveyed knickpoints. The lower floodplain and the lake inlet have
 // already bottomed out well before the downstream graph node.
 const stations={
  '480,-310':[[23,53],[54,41],[99,tail]],
  '692,850':[[21,12.4],[68,tail]],
  '180,-225':[[14,tail]],
  '-560,-1110':[[11,head-fall*.37],[55,head-fall*.70],[88,tail]],
  '-560,-980':[[24,head-fall*.47],[87,tail]],
  '510,-480':u===480?[[29,96],[64,81],[112,tail]]:[[17,96],[66,84],[139,66],[210,51],[299,tail]],
  '680,-555':[[19,115],[72,99],[149,85],[222,72],[272,tail]]
 }[x+','+z];
 const n=Math.min(Math.ceil(fall/(gorgeEdges.has(e)?3.5:9)),Math.max(1,Math.floor((a.L-2*margin)/18)));
 if(stations){
  for(const [s,y] of stations)cuts.push({s,y});
 }else if(x===-120&&z===2640){
  cuts.push({s:50,y:tail});
 }else if(x===-160&&z===-970&&u===-180){
  for(let j=1;j<=5;j++)cuts.push({s:11*j,y:head-fall*j/5});
 }else if(x===-810&&z===825&&u===-810){
  for(let j=1;j<=4;j++)cuts.push({s:80+j*28,y:head-fall*j/4});
 }else if(x===612&&z===-618){
  // Divert below the sluice approach before passing beneath the east court.
  for(let j=1;j<=3;j++)cuts.push({s:j*7,y:head-fall*j/3});
 }else if(x===-180&&z===-720){
  // The low garden bridge follows the last plunge, not the upstream basin.
  for(let j=1;j<=5;j++)cuts.push({s:j*10,y:head-fall*j/5});
 }else if(x===-240&&z===-900){
  for(let j=1;j<=5;j++)cuts.push({s:6*j,y:head-fall*j/5});
 }else if(spillways.includes(x)&&x===u&&z>=-820&&v<=-600){
  for(let i=0;i<drops.length;i++){
   const lip=drops[i]+20;
   if(lip>z&&lip<v)cuts.push({s:lip-z,y:levels[i+1]-freeboard});
  }
  if(tail<cuts.at(-1).y-.01)cuts.push({s:a.L-11,y:tail});
 }else for(let i=1;i<=n;i++){
  const shift=gorgeEdges.has(e)?0:.16*Math.sin(x+z+i*4)-.22;
  const s=margin+(a.L-2*margin)*(i-.5+shift)/n;
  cuts.push({s,y:i===n?tail:head-fall*i/n});
 }
 a.cuts=cuts;
 a.level=s=>cuts.findLast(p=>p.s<=s)?.y??head;
 channels.set(e,a);
}
export function waterLevelAt(x,z){
 for(const b of basins)if(((x-b.x)/b.w)**2+((z-b.z)/b.d)**2<=1)return b.y;
 for(const [e,a] of channels)if(nearest(x,z,e)<=e[4]/2)return a.level(a.at(x,z));
}
// Horizontal reservations are shared by every arm. Work in road chainage,
// so a transverse hillside can only affect the height of a retaining wall.
export const profiles=new Map(roads.filter(e=>!isRidge(e)).map(e=>[e,axis(e)]));
function root(p){
 while(p.parent){p.parent=p.parent.parent||p.parent;p=p.parent}
 return p;
}
function reserve(a,l,r,node){
 a.pads.push({l:Math.max(0,l),r:Math.min(a.L,r),node});
}
const axes=[...profiles.values()];
for(const a of axes)a.pads=[];
// Intersection of a line with a buffered segment is a single interval.
// Use the closest centreline stations, including clipped endpoint caps.
function overlap(a,b){
 const radius=(a.width+b.width)/2;
 let l=Math.max(0,Math.min(a.at(b.x,b.z),a.at(...b.point(b.L)))-radius);
 let r=Math.min(a.L,Math.max(a.at(b.x,b.z),a.at(...b.point(b.L)))+radius);
 if(l>r)return;
 const hit=s=>nearest(...a.point(s),b.e)<radius;
 while(l<=r&&!hit(l))l+=.5;
 if(l>r)return;
 while(r>l&&!hit(r))r-=.5;
 // Project the actual strip overlap. A right-angle crossing needs the
 // other road's half-width, not the sum of both radii on every arm.
 const cross=a.dx*b.dz-a.dz*b.dx;
 if(Math.abs(cross)>.01){
  const mid=((b.x-a.x)*b.dz-(b.z-a.z)*b.dx)/cross;
  const half=(b.width+a.width*Math.abs(a.dx*b.dx+a.dz*b.dz))/(2*Math.abs(cross));
  l=Math.max(l,mid-half);r=Math.min(r,mid+half);
 }
 const margin=Math.abs(cross)>.999 ? 1 : 1.5;
 return [l-margin,r+margin];
}
for(const [i,a] of axes.entries()){
 for(const b of axes.slice(i+1)){
  const ab=overlap(a,b);
  if(!ab)continue;
  const ba=overlap(b,a);
  if(!ba)continue;
  const node={};
  reserve(a,...ab,node);reserve(b,...ba,node);
 }
 // Inspect the whole width, including oblique crossings. Retain dry abutments.
 let span;
 const near=[...channels.values()].filter(b=>nearest(a.x,a.z,b.e)<=a.L+(a.width+b.width)/2+2);
 for(let s=0;s<=a.L+1;s++){
  const [x,z]=a.point(Math.min(s,a.L));
  if(!near.some(b=>nearest(x,z,b.e)<(a.width+b.width)/2+.5)){span=null;continue}
  let min=-Infinity;
  for(const b of near)if(nearest(x,z,b.e)<(a.width+b.width)/2+.5){
   min=Math.max(min,b.level(b.at(x,z)-a.width/2)+(b.width>=28?2.5:1.2)+.5);
  }
  if(!span){
   span={min};reserve(a,s-2,s+2,span);
  }
  span.min=Math.max(min,span.min);
  a.pads.at(-1).r=Math.min(a.L,s+2);
 }
 const pads=[];
 for(const p of a.pads.sort((u,v)=>u.l-v.l)){
  const last=pads.at(-1);
  if(!last||p.l>last.r+4){pads.push(p);continue}
  const u=root(last.node),v=root(p.node);
  if(u!==v){u.min=Math.max(u.min??-Infinity,v.min??-Infinity);v.parent=u}
  last.r=Math.max(last.r,p.r);
 }
 a.pads=pads;
}
for(const a of axes)for(const p of a.pads){
 const node=root(p.node);
 if(a.e[2]===600&&a.e[3]===-550&&p.r===a.L)node.target=127.16;
 if(a.x===-240&&a.z===-630&&p.l===0)node.target=Math.max(node.min??0,76.24);
 if(a.x===-240&&a.z===-840&&a.e[2]===-40&&p.l>40&&p.l<60)node.target=Math.max(node.min,plateau?114:102.4);
 if(a.x===-40&&a.z===-650&&p.l===0)node.target=124;
 (node.heights??=[]).push(ground(...a.point((p.l+p.r)/2))+.52);
}
// Maximum climb with two approaches, uniform treads and a rest every 16 rises.
// Set pad levels jointly, so short links cannot turn into nearly vertical ramps.
function capacity(d){
 let n=Math.floor(d/.30);
 while(n>0&&n*.30+2*Math.ceil(n/16)>d-1e-5)n--;
 return Math.max(.1799*d,n*.16999);
}
const links=[];
for(const a of axes)for(const [i,p] of a.pads.entries()){
 const node=root(p.node),v=node.heights.sort((a,b)=>a-b);
 node.h=node.target??Math.max(node.min??-Infinity,v[Math.floor(v.length/2)]);
 node.low=node.target??Math.max(node.min??-Infinity,node.h-11);
 node.high=node.target??node.h+14;
 if(i){
  const prev=a.pads[i-1];
  links.push([root(prev.node),node,capacity(p.l-prev.r)]);
 }
}
// Share cut/fill between adjacent landings, never lower a bridge below
// clearance or move a fixed gate. Limit earthworks near existing buildings.
links.sort((a,b)=>b[2]-a[2]);
for(let pass=0;pass<48;pass++){
 for(const [a,b,rise] of links){
  const [lo,hi]=a.h<b.h?[a,b]:[b,a];
  const excess=hi.h-lo.h-rise;
  if(excess<=0)continue;
  const cut=Math.min(hi.h-hi.low,Math.max(excess/2,excess-(lo.high-lo.h)));
  hi.h-=cut;
  lo.h=Math.min(lo.high,lo.h+excess-cut);
 }
}
function buildRoad(a){
 const sections=a.sections=[];
 const bed=s=>ground(...a.point(s))+.52;
 function put(l,r,y,end=y,kind='road',rise=0){
  if(r-l>1e-6)sections.push({l,r,y,end,kind,rise});
 }
 function link(l,r,y,end){
  const D=r-l,H=end-y;
  if(D<1e-6)return;
  const count=Math.ceil(Math.abs(H)/.17),flights=Math.ceil(count/16);
  const tread=D>=count*.32+2*flights ? .32 : .30;
  const length=count*tread+2*(flights-1);
  // A flight needs two level approaches and a real destination at either end.
  if(Math.abs(H)/D<=.18||count<3||length+2>D){
   put(l,r,y,end);return;
  }
  const run=(D-length)/2,rise=H/count;
  let s=l+run;
  put(l,s,y);
  for(let i=0;i<count;i++){
   const h=y+i*rise;
   if(i&&i%16===0){put(s,s+2,h,h,'landing');s+=2}
   put(s,s+tread,h,h,'step',rise);s+=tread;
  }
  put(s,r,end);
 }
 let start=0,y=bed(0);
 for(const p of [...a.pads,{l:a.L,r:a.L}]){
  const node=p.node&&root(p.node);
  const h=node?.h??bed(a.L);
  // Follow long undulations only along the walking axis, between reservations.
  const overall=Math.abs(h-y)/Math.max(.001,p.l-start);
  const n=overall>.18?1:Math.ceil((p.l-start)/38);
  for(let i=0;i<n;i++){
   const l=start+(p.l-start)*i/n,r=start+(p.l-start)*(i+1)/n;
   const grade=Math.max(.31,Math.abs(h-y)/(p.l-l));
   const end=i===n-1?h:clamp(bed(r),Math.max(y-grade*(r-l),h-grade*(p.l-r)),Math.min(y+grade*(r-l),h+grade*(p.l-r)));
   link(l,r,y,end);y=end;
  }
  put(p.l,p.r,h,h,Number.isFinite(node?.min)?'bridge':'landing');
  start=p.r;y=h;
 }
 a.section=s=>{
  let l=0,r=sections.length-1;
  while(l<r){const m=(l+r)>>1;if(s<sections[m].r)r=m;else l=m+1}
  return sections[l];
 };
 a.level=s=>{
  const p=a.section(s);
  return p.y+(p.end-p.y)*clamp((s-p.l)/(p.r-p.l),0,1);
 };
}
for(const a of axes)buildRoad(a);
export function roadBed(x,z){
 for(const e of localRoads(x,z)){
  const a=profiles.get(e);
  if(a&&nearest(x,z,e)<=e[4]/2){
   const s=a.at(x,z),p=a.section(s);
   if(p.kind==='step'&&Math.abs((z-a.z)*a.dx-(x-a.x)*a.dz)>4)return p.y+p.rise*(s-p.l)/(p.r-p.l);
   return a.level(s);
  }
 }
 return ground(x,z)+.52;
}
export const villageFloor=(plateau?105:85)+.52;
export function gardenFloor(x,z){
 const u=x+1000,v=z+900;
 if(Math.abs(u)<=50&&v>=26&&v<=42)return villageFloor+14;
 if(u>50&&u<=190&&v>=30&&v<=38){
  const t=(190-u)/140;
  return (ground(-810,-866)+.52)*(1-t)+(villageFloor+14)*t;
 }
 if(Math.abs(Math.abs(u)-36)<=3&&v>=3&&v<26)
  return villageFloor+Math.floor((v-3)*80/23)*.175;
 if(Math.abs(u)<=63&&v>=-10&&v<=18)return villageFloor;
}


// Walk decks use the same metre profiles as the built masonry. The roof
// remains part of the mountain for flying and the atlas.
export const hallX=68,axisZ=-234;
export const galleryY=x=>37.5+(8/48)*Math.floor(clamp(x-130,0,48));
export const hallY=r=>37.5-.16*Math.floor(clamp((22-r)*15/7,0,15));
export const pierY=x=>11.22-.18*Math.floor(clamp((x+864)*2,0,3));
export const gaugeY=roadBed(-810,1260);
export const marshY=z=>Math.max(ground(-821,z)+.53,gaugeY-Math.max(0,1256-z)*.09);
export const courtSteps=[];
for(let i=0;i<30;i++)courtSteps.push({z:-554-i*.32-(i>=15?3.4:0),y:127.16+i*(4.64/30)});
export function courtY(z){
 const i=courtSteps.findLastIndex(p=>z<=p.z);
 return i<0?127.16:z<=-567?131.8:courtSteps[i].y;
}
export function worksFloor(x,z){
 if(z< -1595){
  const h=ridgeHeight(x,z);
  if(h!==undefined)return h;
 }
 const v=Math.abs(z-axisZ),r=Math.hypot(x-hallX,v);
 if(x>=592.5&&x<=597.5&&z<=-552&&z> -569)return courtY(z);
 if(x>=580&&x<=597.5&&z<=-569&&z>=-575.5)return 131.8;
 if(r<29.25)return hallY(r);
 if(x>=96&&x<=200&&v<(x>=106&&x<=126?8.4:x<177?5.28:2.65)){
  if(x>194)return 45.5+(ground(200,z)+.52-45.5)*(x-194)/6;
  return galleryY(x);
 }
 if(z>=1260&&z<=1270&&Math.abs(x+821)<1.38)return gaugeY;
 if(z>1267&&z<=1270&&x>=-821&&x<=-812)return gaugeY;
 if(z>=940&&z<=1260&&(Math.abs(x+821)<2.05||Math.abs(x+833)<1.92||
    x>=-833&&x<=-821&&[940,1030,1150,1259].some(b=>Math.abs(z-b)<1.65)))return marshY(z);
 if(x>=-875&&x<=-854&&Math.abs(z-1550)<3.75)return pierY(x);
 if(x> -854&&x<=-851.82&&Math.abs(z-1550)<2.05)return 10.38-.24*Math.floor((x+854.47)/.86);
}
export function height(x,z){
 const deck=worksFloor(x,z);
 if(deck!==undefined)return deck;
 if(x>=-1063&&x<=-810&&z>=-910&&z<=-858){
  const y=gardenFloor(x,z);
  if(y!==undefined)return y;
 }
 if(Math.abs(x-550)<=46&&z>=-1443&&z<=-1231)return 215.52;
 return paved(x,z)?roadBed(x,z):ground(x,z);
}
export const blocks=[];
export function clearBlocks(){blocks.length=0;bins.clear()}
// Include player clearance in every touched cell, also across negative coordinates.
const bins=new Map(), bin=v=>Math.floor(v/64), clearance=.31;
export function block(x,z,w,d){
 const item=[x,z,w/2,d/2];
 blocks.push(item);
 indexBlock(item);
 return item;
}
export function moveBlock(item,x,z,w,d){
 for(const list of bins.values()){
  const i=list.indexOf(item);
  if(i>=0)list.splice(i,1);
 }
 item.splice(0,4,x,z,w,d);
 indexBlock(item);
}
function indexBlock(item){
 const [x,z,hw,hd]=item,w=hw*2,d=hd*2;
 for(let i=bin(x-w/2-clearance);i<=bin(x+w/2+clearance);i++){
  for(let j=bin(z-d/2-clearance);j<=bin(z+d/2+clearance);j++){
   const key=i+','+j;
   if(!bins.has(key))bins.set(key,[]);
   bins.get(key).push(item);
  }
 }
}
function galleryWall(x,z){
 const v=Math.abs(z-axisZ);
 return v>4.32&&[100,106,126,132,140,148,156,164,172].some(a=>Math.abs(x-a)<.76)
   || v>3.68&&x>170&&x<177;
}
export function canWalk(x,z){
 if(distance(x,z)>R-3||distance(x,z)<151)return false;
 const deck=worksFloor(x,z);
 if(deck===undefined&&wet(x,z)&&!bridge(x,z))return false;
 for(const e of localRoads(x,z)){
  const a=profiles.get(e);
  if(!a||nearest(x,z,e)>a.width/2)continue;
  if(a.section(a.at(x,z)).kind==='step'&&Math.abs((z-a.z)*a.dx-(x-a.x)*a.dz)>Math.min(4,a.width/2)-.23)return false;
  break;
 }
 if(deck!==undefined){
  if(x>=96&&x<=178&&Math.abs(z-axisZ)<10&&galleryWall(x,z))return false;
  const r=Math.hypot(x-hallX,z-axisZ);
  if(r<29.25){
   if(r<15&&r>5&&Math.min(Math.abs(x-hallX),Math.abs(z-axisZ))>2.12)return false;
   if(r>=15&&r<22&&Math.min(Math.abs(x-hallX),Math.abs(z-axisZ))>2.38)return false;
   if(r<3.1)return false;
  }
  if(x>=130&&x<169&&Math.abs(z-axisZ)>1.32&&Math.abs(z-axisZ)<3.15)return false;
 }
 if(z< -1595&&Math.hypot(x-160,z+1790)>2&&Math.hypot(x-550,z+1598)>3.3&&
    ridgeLinks.some(e=>nearest(x,z,e)<2.5)&&ridgeLinks.every(e=>nearest(x,z,e)>1.73))return false;
 return !bins.get(bin(x)+","+bin(z))?.some(item=>{
  const [a,b,w,d]=item;
  if(item.bottom!==undefined&&item.bottom>=height(x,z)+eye+.2)return false;
  return Math.abs(x-a)<w+clearance&&Math.abs(z-b)<d+clearance;
 });
}
// Start at the projected flight coordinate. Use close rings near obstacles
// and wider spacing only over large expanses of water.
export function landingNear(x,z){
 const scale=Math.max(1,Math.hypot(x,z)/(R-3.1));
 x/=scale;z/=scale;
 if(canWalk(x,z))return [x,z];
 for(let r=.5;r<=512;r+=r<12?.5:r<60?1:3){
  const count=Math.ceil(Math.PI*2*r/(r<30?.75:3));
  for(let i=0;i<count;i++){
   const t=2*Math.PI*i/count,u=x+Math.cos(t)*r,v=z+Math.sin(t)*r;
   if(canWalk(u,v))return [u,v];
  }
 }
 // If no nearby ground is available, leave the player in flight.
 return null;
}
export function walk(p,dx,dz){
 // Prevent entering the sides of raised decks and stepping over their edges.
 const step=(x,z)=>canWalk(x,z)&&Math.abs(height(x,z)-height(p.x,p.z))<.72;
 const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.25));
 for(let i=0;i<n;i++){
  if(step(p.x+dx/n,p.z))p.x+=dx/n;
  if(step(p.x,p.z+dz/n))p.z+=dz/n;
 }
}

// Frontage bands, in metres. The map and the scene share the very same parcels.
// name, limits, spacing, eaves, roof, storeys
export const quarters=[
 ['橋市',-374,-42,-1372,-1030,27,0xecd4a2,0x237e7a,3],
 ['河倉',-42,110,-1380,-942,32,0xd4b493,0x41646f,2],
 ['染織',-787,-374,-1300,-910,31,0xe6c298,0xaa573d,2],
 ['花圃',-908,-787,-1120,-842,29,0xf4dea6,0x548576,1],
 ['磨坊',710,979,-1320,-926,31,0xd5bc9c,0x41646f,3],
 ['河階',95,899,-741,-560,33,0xefd7b3,0x217878,2],
 ['中城',102,953,-910,-790,32,0xe4b896,0x9e5646,2]
];
// Frontages are allocated in descending street width, not independently
// by each renderer. Include corner clearance, eaves and the entrance stoop.
export const lots=[];
export const districts=[...quarters,['上城',110,999,-1590,-898,14,0xe3d3ac,0x316866,3],
 ['蘆灣',-1090,-884,1517,1583,12,0xd8b68c,0x4a6666,2]];
for(const [a,b,c,e,width] of seedRoads){
 const length=Math.hypot(c-a,e-b),dx=(c-a)/length,dz=(e-b)/length;
 if(Math.min(Math.abs(dx),Math.abs(dz))>.001)continue;
 for(const s of [-1,1])for(let k=10;k<length-7;k+=12){
  const X=a+k*dx,Z=b+k*dz,x=X+dz*s*(width/2+8.8),z=Z-dx*s*(width/2+8.8);
  const id=districts.findIndex(([,l,r,t,bottom])=>x>=l&&x<=r&&z>=t&&z<=bottom);
  if(id<0)continue;
  if(Math.abs(x-550)<85&&z< -1210&&z> -1460||
     Math.abs(x-550)<(z+1240)*.52&&z> -1240&&z< -870||
     z> -1150&&z< -840&&Math.abs(x+230+(z+1150)*.52)<32+(z+1150)*.22||
     Math.abs(x-850)<36&&Math.abs(z+1175)<16||
     Math.abs(x-588)<37&&Math.abs(z+565)<30)continue;
  const key=Math.abs(Math.round(x*19+z*53));
  const [name,,,,,,wall,roof,floors]=districts[id];
  const w=dx?10:11,d=dx?11:10;
  if(wet(x,z,8)||hits(x,z,seedRoads,7.9)||places.some(([,u,v])=>distance(x-u,z-v)<14))continue;
  if(lots.some(p=>Math.abs(p.x-x)<(w+p.w)*.5+1.9&&Math.abs(p.z-z)<(d+p.d)*.5+1.9))continue;
  const corners=[-1,1].flatMap(i=>[-1,1].map(j=>ground(x+i*w/2,z+j*d/2)));
  const y=Math.max(...corners),base=Math.min(...corners);
  if(y-base>2.55||y-ground(X,Z)>1.84)continue;
  const side=dx?(Z>z?0:2):(X>x?1:3);
  lots.push({id,name,x,z,w,d,y,base,wall,roof,side,floors:floors+(key%5===1?1:0),key});
 }
}
