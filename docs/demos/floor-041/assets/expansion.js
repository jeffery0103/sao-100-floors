import {attachFinish} from './materials/pbr.js'
import {streetFurniture} from './street/courts.js'
import {gateBase, gateDetails} from './architecture/gate.js'
import {streetLamp} from './street/lamp.js'
import {springBasins} from './springs.js'
import { buildCoast } from '../scenery.js'
import { harbourLine } from '../harbour.js'
import { stations } from '../rail.js'
import { landmarkExhibits, buildLandmarks } from '../landmarks.js'
import { boardwalks, shoreProps } from './shore.js'
import { waveMosaic } from './mosaic.js'

// All exhibit instances share the same atlas. Construction stays lazy so
// a turntable needs neither the district terrain nor a second render loop.
export function modelTools(T,texture) {
  const twilight={value:0}
  let atlas, waves, noiseField
  function options({kit,group,town}) {
    noiseField ??= texture(64,(ctx,n)=>{
      for(let y=0;y<n;y++)for(let x=0;x<n;x++) {
        const v=128+Math.round(65*Math.sin(x*117.8+y*4.7))
        ctx.fillStyle='rgb('+[v,v,v]+')'
        ctx.fillRect(x,y,1,1)
      }
    })
    return {...kit,scene:group,swags:town.swags,noiseField,twilight}
  }
  function model(context) {
    const {kit,trees}=context
    const plant=(kind,x,y,z,scale)=>{
      const {geometry,material}=trees(kind,0,1)
      const tree=kit.mesh(geometry,material,x,y,z)
      tree.scale.setScalar(scale)
    }
    waves ??= waveMosaic(texture,colors=>colors[Math.floor(kit.rand()*colors.length)])
    const coast=buildCoast({...options(context),modelsOnly:true,plant,waves,
      texture:(n,paint)=> n===2048 ? (atlas ??= texture(n,paint)) : texture(n,paint)})
    attachFinish(coast.paint,'./assets/materials/facade-nr.webp')
    return {...coast,rand:kit.rand}
  }
  return {options,model,twilight}
}

function coast(id,name,en,draw,forms=['標準']) {
  return {category:'海岸建築',id,name,en,forms,draw(context,f) {
    const model=context.tools.model(context)
    draw(model,context.kit,f)
    model.flush()
  }}
}
function rail(id,name,en,forms=['標準']) {
  return {category:'山谷鐵路',id,name,en,forms,draw(context,form) {
    harbourLine({...context.tools.options(context),exhibit:id,form})
  }}
}
export const expansionExhibits=[
  ...landmarkExhibits.map((entry,i)=>({
    category:'九區地標',...entry,forms:['標準'],
    draw({kit,group,tools}){
      buildLandmarks({T:kit.T,scene:group,batch:kit,twilight:tools.twilight,
        elevation:()=>0,exhibit:i})
    },
  })),
  {category:'九區地標',id:'gate',name:'廣場傳送門',en:'Transfer gate',forms:['標準'],
    draw({kit,town,group,tools}) {
      const colors={cream:0xffefcf,stone:0xd9af82,gold:0xd09039,blue:0x225497,iron:0x243d53,brass:0xf4b958}
      const clock={value:0}
      gateBase({...kit,...colors,pot:town.pot,clock})
      gateDetails({...kit,scene:group,clock,twilight:tools.twilight})
    }},
  {category:'九區地標',id:'spring',name:'霧泉湯池',en:'Thermal bath',forms:['標準'],
    draw(context) {
      springBasins({...context.tools.options(context),clock:{value:0},lamp:streetLamp(context.kit),
        level:()=>0,pools:[[0,0,4]],live:true})
    }},
  coast('trade-sign','商店吊牌','Trade signs',(m,k,f)=>streetFurniture(m,k).sign(0,0,0,-1.13,f),
    ['鮮魚','陶壺','葡萄']),
  coast('courtyard','街角庭院','Courtyard seating and fountain',(m,k,f)=>streetFurniture(m,k).court(0,0,0,0,f),
    ['花蔭涼棚','雙泉水缽','陶甕長椅']),
  coast('falls','翡翠瀑布','Emerald falls',m=>m.emeraldFalls()),
  coast('house','住宅・山城街屋','Hilltown houses',(m,k,f)=>{
    const [width,depth,floors,x]=[[4.4,4,1,0],[6,4.8,2,3],[7.7,5.6,3,1]][f]
    m.house(x,0,0,width,depth,floors,0,true)
  },['單層小屋','雙層街屋','屋頂露台']),
  coast('clocktower','山城鐘塔','Hilltown clock tower',m=>m.belvedere(0,0,0,13,3.3,true)),
  coast('lighthouse','三環燈塔','Three-ring lighthouse',m=>m.lighthouse()),
  coast('lookout','潮汐眺台','Tide lookout',m=>m.buildCrossing('lookout')),
  coast('beacon-bridge','引航燈橋','Lantern bridge',m=>m.buildCrossing('beacon-bridge')),
  coast('watermill','水車磨坊','Watermill',m=>m.watermill([0,0,0,0])),
  coast('villa','水上別墅','Overwater villa',(m,k)=>boardwalks(m,k).villa(0,0,-1)),
  coast('footbridge','跨島步橋','Island footbridges',(m,k,f)=>{
    const {deck}=boardwalks(m,k)
    if(f===0)deck([-88,155,-46,115])
    else if(f===1)deck([-163,186,-119,177])
    else deck([-14,182,-14,158],true)
  },['南岸吊橋','月牙橋','木棧橋']),
  coast('sunshade','沙灘躺椅與陽傘','Beach loungers and shade',(m,k)=>shoreProps(m,k).sunshade(0,0,0,0x147381)),
  coast('shore-stall','海岸攤檔','Coastal stalls',(m,k,f)=>shoreProps(m,k).stall(0,0,0,f),['漁獲','陶器','扇貝']),
  coast('ruin','沉波古城','Sunken colonnade',(m,k)=>shoreProps(m,k).ruin(0,0,0)),
  rail('tram','山谷列車','Valley train'),
  rail('station','鐵路車站','Railway stations',stations.map(([name])=>name)),
  rail('viaduct','霧溪拱橋','Mist brook viaduct'),
  rail('tunnel','山谷隧道口','Tunnel portal'),
]
