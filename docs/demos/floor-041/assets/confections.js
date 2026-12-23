import { finishAs, smoothProfile } from './profiles.js'

const {sin, cos, PI} = Math
const sponge=0xe4ab60, cream=0xfff1d7, jam=0xc82241, dark=0x512817
const shell=smoothProfile([[0,0],[.82,0],[1,.81],[.97,1],[.86,1],[.78,.4],[0,.4]],36)
const mousse=smoothProfile([[0,0],[1,0],[.99,.31],[.91,.57],[.75,.8],[.47,.95],[.2,1],[0,1]],24)
const drop=smoothProfile([[0,0],[.8,.01],[1,.18],[.91,.52],[.64,.76],[.22,.89],[0,1.18]],12)
export const cakes = ['草莓鮮奶油蛋糕','香橙果醬塔','可可千層方糕','覆盆子慕斯']

finishAs(shell,7)
finishAs(mousse,5)
finishAs(drop,5)
export function confectionery({box,cyl,ball,obj,leaf,rim}, fruit) {
  function rosette(x,y,z,r) {
    for(let j=0;j<5;j++) {
      const a=j*PI*.4
      obj(drop,cream,x+.39*r*sin(a),y,z+.39*r*cos(a),r*.62,r*1.11,r*.59,-.24,a,.31)
    }
  }
  function shortcake(x,y,z) {
    for(const h of [.023,.081]) cyl(x,y+h,z,.15,.046,sponge)
    cyl(x,y+.052,z,.151,.013,jam)
    cyl(x,y+.108,z,.154,.022,cream)
    cyl(x,y+.12,z,.119,.008,jam)
    for(let j=0;j<9;j++)rosette(x+.129*sin(j*2*PI/9),y+.115,z+.129*cos(j*2*PI/9),.025)
    for(const a of [0,2.09,4.19])fruit(7,x+.048*sin(a),y+.12,z+.048*cos(a),a,.039)
  }
  function marmalade(x,y,z) {
    obj(shell,0xc57a32,x,y,z,.16,.062,.16)
    for(let i=0;i<28;i++) {
      const a=i*PI/14
      ball(0xdf923e,x+.148*sin(a),y+.036,z+.148*cos(a),.014,.03,.013,.27,a)
    }
    cyl(x,y+.051,z,.146,.027,0xf47c13)
    // Thin candied orange wheels, each with a rind, pith and radial segments.
    for(let i=0;i<3;i++) {
      const a=2*PI*i/3,X=x+.066*sin(a),Z=z+.066*cos(a),Y=y+.069+i*.008
      cyl(X,Y,Z,.067,.009,0xffb21d)
      cyl(X,Y+.004,Z,.061,.004,cream)
      cyl(X,Y+.006,Z,.057,.004,0xff9219)
      for(let j=0;j<5;j++) box(cream,X,Y+.008,Z,.113,.0015,.0022,0,a+j*PI/5)
      cyl(X,Y+.008,Z,.009,.003,cream)
    }
    rosette(x,y+.09,z,.03)
  }
  function cocoa(x,y,z) {
    for(let j=0;j<3;j++) {
      box(0x713a25,x,y+.019+j*.046,z,.268,.038,.221)
      box(j===0?jam:cream,x,y+.042+j*.046,z,.267,.009,.22)
    }
    box(dark,x,y+.145,z,.274,.015,.226)
    for(let j=-2;j<=2;j++) {
      rosette(x+j*.051,y+.153,z-.057,.024)
      box(0xaa633e,x+j*.049,y+.155,z+.048,.008,.005,.106,0,.3)
    }
    for(let j=0;j<3;j++)box(dark,x-.028+j*.041,y+.181,z-.04,.058,.072,.008,-.4,j*.4,.48)
  }
  function raspberry(x,y,z) {
    cyl(x,y+.015,z,.141,.03,sponge)
    cyl(x,y+.036,z,.143,.015,0x9f1e4b)
    obj(mousse,0xed7a99,x,y+.043,z,.136,.117,.136)
    rim(x,y+.048,z,.138,.007,cream,PI/2)
    for(let j=0;j<3;j++) {
      const a=j*2*PI/3, u=x+.034*sin(a),v=z+.034*cos(a)
      for(let row=0;row<3;row++)for(let i=0;i<7;i++) {
        const b=i*2*PI/7+row*.43, d=.018-row*.002
        ball((i+row)%2?0xd42451:0xad123b,u+d*sin(b),y+.164+row*.014,v+d*cos(b),.011,.011,.011)
      }
    }
    for(const s of [-1,1])leaf(0x619635,x+s*.042,y+.176,z-.048,.048,.008,.02,0,s*.62,s*.48)
  }
  const recipes=[shortcake,marmalade,cocoa,raspberry]
  return (x,y,z,k)=>{
    cyl(x,y+.009,z,.207,.019,0xfff8ec)
    rim(x,y+.019,z,.196,.003,0xd59f48,PI/2)
    recipes[k%recipes.length](x,y+.019,z)
  }
}
