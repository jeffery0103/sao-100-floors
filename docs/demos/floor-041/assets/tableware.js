import { finishAs, smoothProfile } from './profiles.js'

// Measurements are in metres, from the shelf. The label height and the
// stopper radius follow the shoulder and mouth of each individual vessel.
const gold=0xe0a74e, ivory=0xfff1d6
export const bottles=[
  ['墨綠長頸瓶',0x315d55,smoothProfile([[0,0],[.074,0],[.08,.016],[.08,.219],[.077,.25],
    [.062,.275],[.033,.302],[.026,.32],[.026,.437],[.033,.44],[.033,.455],[0,.455]],20),.08,.133,.455,.026],
  ['棕紅藥劑瓶',0x7c3115,smoothProfile([[0,0],[.054,0],[.066,.018],[.093,.045],[.105,.09],
    [.108,.135],[.099,.18],[.065,.221],[.04,.24],[.04,.27],[.052,.282],[.052,.306],[0,.306]],20),.108,.121,.306,.04],
  ['海藍方瓶',0x28677b,smoothProfile([[0,0],[.099,0],[.113,.02],[.113,.255],[.099,.276],
    [.043,.292],[.034,.306],[.034,.356],[.046,.365],[.046,.386],[0,.386]],4,4),.08,.145,.386,.034],
  ['琥珀細口壺',0xcc7626,smoothProfile([[0,0],[.071,0],[.08,.014],[.082,.058],[.095,.124],
    [.097,.181],[.085,.222],[.05,.257],[.029,.287],[.031,.358],[.04,.37],[0,.37]],18),.097,.153,.37,.03],
]
export const cups=[
  ['直筒咖啡杯',0x225497,smoothProfile([[0,0],[.06,0],[.076,.019],[.078,.125],
    [.07,.125],[.068,.021],[0,.021]],24),.125,.078],
  ['瓷足茶杯',0xfff8ec,smoothProfile([[0,0],[.06,0],[.06,.012],[.041,.019],[.062,.033],
    [.082,.059],[.095,.102],[.087,.102],[.072,.061],[.05,.04],[0,.03]],24),.102,.095],
  ['薄荷濃縮杯',0x218f85,smoothProfile([[0,0],[.043,0],[.051,.014],[.063,.086],
    [.057,.086],[.046,.024],[0,.018]],20),.086,.063],
]
for(const [, ,g] of bottles) finishAs(g,9)
for(const [, ,g] of cups) finishAs(g,5)
export function tableware({obj,cyl,box,ball,rim}) {
  function bottle(x,y,z,id,s=1) {
    const [,col,profile,r,h,mouth,neck]=bottles[id]
    const front=z>-2 ? -1:1
    obj(profile,col,x,y,z,s,s,s,0,id===2?Math.PI/4:0)
    const ring=(v,rad,thick,tint)=>cyl(x,y+v*s,z,rad*s,thick*s,tint)
    ring(mouth-.01,neck+.011,.013,gold)
    ring(mouth+.008,neck*.89,.024,0xb47644)
    if(id===2) {
      box(ivory,x,y+h*s,z,.119*s,.13*s,.163*s)
      for(const side of [-1,1])box(gold,x,y+(h+.052*side)*s,z,.12*s,.007*s,.164*s)
    } else if(id===0) {
      ring(h,r+.001,.113,ivory)
      for(const side of [-1,1])ring(h+.045*side,r+.002,.007,gold)
    } else {
      ball(ivory,x,y+h*s,z+front*r*s,.056*s,.061*s,.007*s)
      if(id===3)rim(x+.076*s,y+.241*s,z,.052*s,.009*s,col)
      else ring(.252,.042,.012,gold)
    }
    ball(id===2?0x256797:0xb0353f,x,y+h*s,z+front*(r+.006)*s,.022*s,.029*s,.006*s)
  }
  function mug(x,y,z,id) {
    const [,col,shape,h,r]=cups[id]
    const foot=y+.024
    cyl(x,y+.012,z,r+.047,.024,ivory)
    rim(x,foot,z,r+.038,.0025,gold,Math.PI/2)
    obj(shape,col,x,foot,z,1,1,1)
    rim(x,foot+h,z,r-.003,.004,gold,Math.PI/2)
    cyl(x,foot+h-.009,z,r-.009,.004,id===1?0xb9611f:0x552910)
    rim(x+r+.015,foot+h*.56,z,h*.367,.009,col)
    if(id===1)rim(x,foot+.016,z,.049,.004,gold,Math.PI/2)
    if(id===2)for(let i=0;i<10;i++) {
      const a=i*Math.PI/5
      ball(0x57afa3,x+.054*Math.sin(a),foot+.045,z+.054*Math.cos(a),.009,.033,.008,-.14,a)
    }
  }
  return {bottle,mug}
}
