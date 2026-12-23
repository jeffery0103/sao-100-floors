// Front-line provisions, fabricated locally. Small painted signs share one atlas.
import * as T from 'three';
import {shops,stalls,seats,cargo} from './layout.mjs';
const oak='#995831', dark='#51322a', edge='#d79350', iron='#3f4750', flax='#ffe4ab';
export function signPainter(scene){
  const sheet=document.createElement('canvas');
  sheet.width=1024;sheet.height=1024;
  const ctx=sheet.getContext('2d'),verts=[],uv=[];
  let row=0;
  function paint(title,x,y,z,w,h,yaw=0,bg='#16394b'){
    const v=row++*64;
    ctx.fillStyle=bg;ctx.fillRect(0,v,1024,64);
    ctx.strokeStyle='#f3c47c';ctx.lineWidth=2;ctx.strokeRect(6,v+4,1012,56);
    ctx.fillStyle='#ffe6ac';ctx.font='bold 40px Georgia, serif';ctx.textAlign='center';
    ctx.save();ctx.translate(512,v+46);
    ctx.scale(Math.min(930/ctx.measureText(title).width,16*h/w),1);
    ctx.fillText(title,0,0);ctx.restore();
    for(const [a,b] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
      verts.push(x+(a-.5)*w*Math.cos(yaw),y+(b-.5)*h,z-(a-.5)*w*Math.sin(yaw));
      uv.push(a,1-(v+62-b*60)/1024);
    }
  }
  function finish(){
    const map=new T.CanvasTexture(sheet);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    const signs=new T.Mesh(geo,new T.MeshBasicMaterial({map}));
    scene.add(signs);
    return ()=>{geo.dispose();map.dispose();signs.material.dispose()};
  }
  return {paint,finish};
}

export function market({block:b,ball,rod,paint}){
  function bottle(x,y,z,c){
    rod(c,x,y+.123,z,.154,.24,.154);
    ball(c,x,y+.23,z,.16,.15,.16);
    rod(c,x,y+.305,z,.075,.18,.075);
    rod(edge,x,y+.394,z,.081,.05,.081);
    rod(flax,x,y+.14,z,.158,.095,.158);
  }
  function wares(id,x,z,r){
    const X=u=>x+u*Math.cos(r),Z=u=>z-u*Math.sin(r);
    for(let k=-2;k<=2;k++){
      const u=k*.64;
      b(dark,X(u),.967,Z(u),.59,.11,.65,0,r);
      if(id==='tonic'){
        for(const a of [-.16,0,.16])bottle(X(u+a),1.02,Z(u+a),['#237482','#a53027','#40915d'][Math.abs(k)]);
      }else if(id==='bread'){
        for(let i=0;i<3;i++){
          const v=u+(i===2?0:i?-.115:.115);
          ball(i===2?'#fbb353':'#c47b37',X(v),1.1+(i===2?.13:0),Z(v),.25,.19,.56,0,r);
          for(let j=-1;j<=1;j++)b(flax,X(v)+Math.sin(r)*j*.094,1.185+(i===2?.13:0),Z(v)+Math.cos(r)*j*.094,.13,.017,.025,0,r+.2);
        }
      }else if(id==='forge'){
        if(!k){
          b(iron,x,1.22,z,.41,.4,.38);b(iron,x,1.47,z,.48,.14,.8);
        }else{
          b('#a0a6ab',X(u),1.12,Z(u),.35,.2,.28,0,r);
          b(oak,X(u),1.28,Z(u),.07,.07,.63,0,r);
          b(iron,X(u)+Math.sin(r)*.24,1.28,Z(u)+Math.cos(r)*.24,.3,.18,.13,0,r);
        }
      }else{
        for(let i=0;i<3;i++)rod(i===1?oak:flax,X(u),1.07+i*.09,Z(u),.43,.085,.43);
        b('#936248',X(u),1.2,Z(u),.08,.33,.45,0,r);
      }
    }
  }
  // r rotates a four-metre counter so that its display faces the walking lane.
  function counter(x,z,r,id,cloth,title){
    b(dark,x,.46,z,3.94,.9,.82,0,r);
    for(let k=-6;k<=6;k++){
      const X=x+k*.3*Math.cos(r),Z=z-k*.3*Math.sin(r);
      b(k%2?'#b66b3a':oak,X,.48,Z,.29,.78,.85,0,r);
      const col=k%3===0?flax:cloth;
      b(col,X,2.74,Z,.305,.095,2.9,0,r,.21);
      b(col,X+1.38*Math.sin(r),2.28,Z+1.38*Math.cos(r),.305,.32,.079,0,r);
      ball(col,X+1.38*Math.sin(r),2.12,Z+1.38*Math.cos(r),.31,.21,.079,0,r);
    }
    b(edge,x,.91,z,4.04,.095,1,0,r);
    for(const s of [-1,1]){
      const u=x+s*1.88*Math.cos(r),v=z-s*1.88*Math.sin(r);
      b(dark,u,1.39,v,.135,2.78,.135);
      b(edge,u,1.86,v,.17,.065,.17);
      b(dark,u,2.67,v,.105,.12,2.97,0,r,.21);
    }
    b(dark,x,2.82,z,4.18,.16,.16,0,r);
    if(title){
      b(dark,x+Math.sin(r)*1.43,2.42,z+Math.cos(r)*1.43,2.58,.52,.1,0,r);
      paint(title,x+Math.sin(r)*1.49,2.42,z+Math.cos(r)*1.49,2.5,.46,r);
    }
    wares(id,x,z,r);
  }
  for(const {id,x,z,cloth,title} of shops)counter(x,z,-Math.sign(x)*Math.PI/2,id,cloth,title);
  stalls.forEach(([x,z],i)=>counter(x,z+.42,0,['bread','tonic','tools','bread'][i],
    ['#993835','#366d82','#638265','#af5929'][i]));
  for(const [x,z] of seats){
    for(const u of [-.77,.77])b(dark,x+u,.22,z,.12,.44,.53);
    for(const v of [-.19,0,.19])b(oak,x,.46,z+v,2.2,.105,.18);
  }
  for(const [x,z] of cargo){
    rod(oak,x+.52,.53,z,.88,1.06,.88);
    for(const y of [.1,.33,.88,1.04])rod(iron,x+.52,y,z,.91,.06,.91);
    for(let i=0;i<2;i++){
      b(oak,x-.48,.4+i*.8,z,.94,.78,.84);
      for(const d of [-1,1]){
        b(edge,x-.48,.4+i*.8,z+d*.43,1,.085,.05,.67);
        b(edge,x-.48,.4+i*.8+d*.34,z,.96,.085,.9);
      }
    }
  }
  // Three columns and Maren's short ladder.
  for(const x of [-8.2,-5])b(dark,x,1.3,-31,.18,2.6,.2);
  b(oak,-6.6,1.5,-31,3.74,1.72,.14);
  b(dark,-6.6,2.47,-31,4,.12,.86,0,0,.18);
  ['SURVEY','PARTIES','RETREAT'].forEach((s,i)=>{
    const x=-7.78+i*1.18;
    paint(s,x,2.08,-30.91,1.1,.32);
    for(let j=0;j<4;j++){
      const a=x+(j%2?-.26:.26),y=1.62-Math.floor(j/2)*.49;
      b(i===2&&j===1?'#7399a8':flax,a,y,-30.91,.45,.42,.022,(j-1)*.03);
      for(let k=0;k<4;k++)b(oak,a,y+.1-k*.065,-30.892,.24+.05*(k%2),.018,.018);
      ball(iron,a,y+.169,-30.88,.05,.05,.05);
    }
  });
  for(const x of [-8.59,-8.11])b(edge,x,.94,-30.76,.072,1.95,.08,0,0,-.13);
  for(let i=1;i<=5;i++)b(oak,-8.35,.32*i,-30.64-i*.042,.55,.068,.08);
  // Pennants on sagging cords, clear of the sight line through the gate.
  for(const z of [-10,-19]){
    for(let i=-10;i<=10;i++){
      const x=i*.8,y=4.26+.015*x*x;
      b(dark,x,y,z,.83,.033,.033,.03*x);
      if(i%2===0)continue;
      const c=['#a33f30','#f3c57d','#20546a'][(i+9)%3];
      for(let j=0;j<6;j++)b(c,x,y-.05-j*.09,z,.56-j*.085,.096,.038,.03*x);
    }
  }
}
