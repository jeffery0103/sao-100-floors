import * as T from 'three';
import {shell,furnishing} from './layout.mjs';

const oak='#9f5932',wood='#572e21',honey='#d69754',cream='#f0d19b',brass='#f7bd50',ink='#224657',wine='#912e29';
export function inn({block:b,flat,ball,rod,paint,scene,pick}){
  // The doors are gaps between solids, with lintels above the sight line.
  for(const [x,z,w,d] of shell){
    b(cream,x,1.85,z,w,3.7,d);
    for(const y of [.22,2.74,3.52])b(wood,x,y,z,w+.059,.19,d+.059);
  }
  b(cream,6,3.05,-37,2,1.28,.32);
  b(cream,9.4,3.05,-44.5,.2,1.28,2);
  for(const s of [-1,1]){
    b(wood,6+s*1.05,1.25,-37,.16,2.52,.52);
    b(wood,9.4,1.24,-44.5+s*1.04,.3,2.48,.14);
    // A pair of doors folded against the outside wall.
    const x=6+s*1.57;
    for(let i=-2;i<=2;i++)b(oak,x+i*.179,1.21,-36.76,.17,2.37,.11);
    for(const h of [.4,1.98])b(wood,x,h,-36.68,.91,.12,.06);
    ball(brass,x+s*.26,1.14,-36.65,.12,.12,.1);
  }
  b(wood,6,2.44,-37,2.33,.19,.55);b(wood,9.4,2.44,-44.5,.32,.2,2.33);
  paint('GUEST ROOM',9.287,2.82,-44.5,1.85,.38,-Math.PI/2);
  b(wood,6,3.72,-43,14.54,.31,12.64);
  // Plank floor, beams, ridge and masonry chimney.
  for(let j=0;j<48;j++){
    flat(pick(['#a96741','#b87448','#b17a54','#966249']),6,.005,-37.125-j*.25,14,.04,.244);
  }
  for(let i=-1;i<=13;i+=2){
    b(wood,i,3.47,-43,.18,.27,12.8);
    for(const z of [-37,-49]){
      b(wood,i,1.81,z,.19,3.62,.45);
      b(wood,i,4.9,z,.19,2.6,.4);
    }
  }
  b('#e6af74',6,4.98,-43,14,2.32,12);
  for(const h of [3.96,6.12])b(wood,6,h,-43,14.46,.21,12.45);
  for(const x of [-1,1,3,5,7,9,11,13])for(const s of [-1,1]){
    const z=-43+s*6.08;
    b(wood,x,5.05,z,.16,2.25,.18);
    if(x!==13)b(wood,x+1,5.05,z,2.83,.12,.16,x%4===1?.79:-.79);
  }
  for(const s of [-1,1]){
    const z=-43+s*3.33;
    b('#873125',6,7.69,z,15.12,.24,7.54,0,0,s*.438);
    for(let k=0;k<18;k++){
      b(k%2?'#b95130':'#c35b35',6,9.37-k*.183,-43+s*k*.39,15.2,.125,.16,0,0,s*.438);
    }
    for(const x of [-1.32,13.32])b(wood,x,7.66,z,.25,.42,7.56,0,0,s*.438);
  }
  for(let i=0;i<20;i++)b('#c49665',6,6.25+i*.15,-43,14,.155,12-i*.6);
  b('#94533c',1.4,6.66,-47.9,1.33,5.95,1.28);
  for(const h of [9.25,9.65])b(cream,1.4,h,-47.9,1.61,.18,1.5);
  function windowAt(x,y,z,s){
    b(wood,x,y,z,1.49,1.69,.12);
    b(s<0?'#f9c478':'#416478',x,y,z+s*.078,1.22,1.39,.069);
    for(let j=-1;j<=1;j++)b(honey,x+j*.31,y,z+s*.13,.052,1.43,.055);
    for(const dy of [-.73,.09,.73])b(honey,x,y+dy,z+s*.13,1.32,.071,.068);
    b(wood,x,y-.86,z+s*.12,1.62,.135,.38);
    if(s<0)for(const d of [-1,1])b(wine,x+d*.69,y,z-.21,.26,1.88,.13);
  }
  for(const x of [0,2,4,6,8,10,12]){
    windowAt(x,5.04,-36.78,1);
    if(x!==4&&x!==6&&x!==8){
      windowAt(x,1.66,-36.77,1);windowAt(x,1.66,-37.24,-1);
    }
  }
  windowAt(11.2,1.93,-48.74,1);
  for(const x of [10.38,12.02]){
    b(wine,x,1.92,-48.48,.43,2.09,.13);
    b(brass,x,1.49,-48.39,.45,.094,.069);
  }
  b(oak,11.2,3.04,-48.46,2.54,.113,.12);
  for(const x of [10.55,11.92]){
    for(const s of [-1,1]){
      b(wood,x+s*.506,.433,-46.31,.105,.841,.107);
      ball(brass,x+s*.506,.885,-46.31,.118,.127,.118);
    }
  }
  b(wood,12.754,1.88,-44.7,.138,1.58,1.32);
  b(ink,12.662,1.88,-44.7,.062,1.43,1.17);
  b(brass,12.612,1.88,-44.7,.039,.561,.561,0,0,.785);
  b(ink,12.59,1.88,-44.7,.03,.35,.35,0,0,.785);
  b(brass,12.56,1.88,-44.7,.03,.97,.066);
  for(const z of [-39.45,-42.27,-45.25]){
    b(wood,-.69,1.96,z,.14,1.78,1.41);
    b('#f0b065',-.597,1.96,z,.045,1.59,1.22);
    for(let i=-1;i<=1;i++)b(oak,-.558,1.96,z+i*.33,.055,1.64,.065);
    for(let i=-1;i<=1;i++)b(oak,-.558,1.96+i*.43,z,.054,.06,1.29);
    for(const a of [-1,1])b(wine,-.51,1.93,z+a*.71,.13,2.18,.287);
    b(wood,-.53,1.04,z,.44,.125,1.77);
  }
  // Long blue fascia, gabled porch, brass diamond and suspended lanterns.
  for(const s of [-1,1]){
    b('#843825',6+s*1.33,3.89,-36.23,3.12,.18,2.6,-s*.47);
    b(wood,6+s*1.33,3.87,-34.92,3.18,.31,.14,-s*.47);
    for(let j=0;j<8;j++)b('#cd6637',6+s*j*.37,4.68-j*.188,-36.23,.13,.115,2.58);
    b(wood,6+s*2.23,2.92,-36.04,.14,.15,2,0,0,-.24);
    const x=6+s*2.29;
    for(const y of [2.3,2.9])rod(wood,x,y,-35.33,.41,.095,.41);
    rod('#ffde88',x,2.6,-35.33,.31,.55,.31);
    rod(brass,x,3.11,-35.33,.055,.45,.055);
  }
  for(let j=0;j<9;j++)b(wood,6,3.26+j*.13,-35,5-j*.55,.15,.17);
  b(wood,6,3,-34.88,4.44,.78,.23);
  paint('THE AMBER KEY    •    INN',6,3,-34.75,4.28,.65);
  b(brass,6,3.97,-34.82,.42,.42,.08,.785);
  b(ink,6,3.97,-34.77,.29,.29,.05,.785);

  function rug(x,z,w,d){
    flat(wine,x,.031,z,w,.01,d);
    for(const s of [-1,1]){
      flat(honey,x+s*(w/2-.14),.038,z,.043,.005,d-.21);
      flat(honey,x,.038,z+s*(d/2-.13),w-.24,.005,.043);
    }
    for(let i=-2;i<=2;i++){
      b(honey,x,.04,z+i*d/5,.39,.004,.39,0,.785);
      b(ink,x,.043,z+i*d/5,.28,.004,.28,0,.785);
    }
  }
  rug(6,-40.8,2.67,6.92);rug(11.22,-44,2.64,2.58);
  function candle(x,y,z){
    rod(cream,x,y+.12,z,.09,.24,.09);ball('#fff1a5',x,y+.3,z,.08,.17,.075);
  }
  for(const [kind,x,z,w,d] of furnishing){
    if(kind==='bench'||kind==='table'){
      const table=kind==='table',h=table?.78:.43;
      for(const a of [-1,1])for(const c of [-1,1])
        b(wood,x+a*(w*.5-.15),h/2,z+c*(d*.5-.09),.106,h,.106);
      for(let i=-1;i<=1;i++)b(oak,x,h,z+i*d/3,w,.105,d/3-.01);
      if(table){
        candle(x,.84,z);
        for(const s of [-1,1]){
          rod(cream,x+s*.49,.86,z,.44,.05,.44);
          ball('#ea9846',x+s*.49,.95,z,.33,.16,.25);
          rod(ink,x+s*.77,.926,z+.24,.144,.18,.144);
        }
      }
    }else if(kind==='bed'){
      b(wood,x,.26,z,w,.48,d);
      b(oak,x,.71,z-1.105,w,1,.13);
      b(cream,x,.56,z,w-.02,.2,2.17);
      ball('#ffeac0',x,.7,z-.73,.92,.23,.48);
      b(ink,x,.67,z+.34,w,.155,1.52);
      for(const t of [.85,.95,-.28])b(honey,x,.75,z+t,w,.021,.039);
    }else if(kind==='chest'){
      b(oak,x,.42,z,w,.8,d);b(wood,x,.8,z,w,.15,d);
      for(const s of [-1,1])b(brass,x+s*.51,.47,z,.084,.86,d+.02);
    }else if(kind==='bar'){
      b(wood,x,.56,z,w-.16,1.12,d-.14);
      for(let i=-4;i<=4;i++)b(oak,x+i*.441,.55,z+.39,.42,.91,.055);
      b(honey,x,1.1,z,w,.135,d);
      b(wine,x,1.19,z,.83,.045,.53);b(cream,x,1.214,z,.77,.016,.47);
      b(wood,x,1.23,z,.018,.01,.47);
      for(const s of [-1,1])candle(x+s*1.96,1.18,z);
      paint('GUESTS    /    3,200 COL',x,.75,z+.43,2,.35);
    }else if(kind==='shelf'){
      b(wood,x,1.25,z-.23,w,2.5,.15);
      for(let i=-3;i<=3;i++)b(oak,x+i*.82,1.28,z,.068,2.56,d);
      for(let j=0;j<=4;j++){
        b(oak,x,j*.62+.08,z,w,.083,d);
        if(j===4)break;
        for(let i=-8;i<=8;i++){
          const u=x+i*.276,y=j*.62+.14;
          if(j===3){
            b([cream,ink,'#312823'][(i+9)%3],u,y+.24,z,.18,.32,.1);
            ball(brass,u,y+.33,z+.068,.06,.06,.04);
          }else{
            const c=pick(['#2c6657','#7b3525','#466473']);
            rod(c,u,y+.15,z,.175,.3,.175);rod(c,u,y+.36,z,.087,.15,.087);
            rod(cream,u,y+.15,z,.178,.1,.178);
          }
        }
      }
    }else if(kind==='hearth'){
      b('#6a4940',x,1.75,z-.34,2.4,3.5,.79);
      b('#2c2223',x,.71,z+.11,2.1,1.42,.33);
      for(const a of [-1,1])for(let j=0;j<5;j++)
        b(j%2?'#bb8962':'#ae7351',x+a*1.07,j*.32+.16,z,.5,.3,1.4);
      b(wood,x,1.63,z,2.8,.23,1.55);
      b('#a06b4e',x,.12,z,2.8,.24,1.55);
      b(wood,x,2.52,z+.063,1.12,1.12,.09,.785);
      b(ink,x,2.52,z+.121,.92,.92,.065,.785);
      b(brass,x,2.52,z+.171,.43,.43,.05,.785);
      for(const a of [-1,1])candle(x+a*1.12,1.753,z+.364);
      for(let i=-3;i<=3;i++){
        ball('#fc6321',x+i*.19,.48,z+.45,.33,.61+.27*Math.cos(i*4),.29);
        ball('#ffcb57',x+i*.19,.43,z+.57,.19,.38,.18);
      }
    }
  }
  // Brass fire guard and a low log cradle.
  for(const y of [.265,.56])b('#452f26',1.4,y,-47.188,2.21,.071,.083);
  for(let k=-4;k<=4;k++)b('#51342b',1.4+.232*k,.431,-47.188,.047,.462,.065);
  for(const z of [-39.7,-43.46]){
    rod(wood,6,3.15,z,.063,.79,.063);
    rod(wood,6,2.77,z,1.37,.109,1.37);
    for(let i=0;i<8;i++)candle(6+Math.cos(i*.785)*.6,2.83,z+Math.sin(i*.785)*.6);
  }
  for(const [x,y,z,power] of [[6,2.56,-42.95,20],[1.4,.96,-46.9,12],[11.3,2.92,-45,9]]){
    const lamp=new T.PointLight(0xffaa58,power,7,1.65);
    lamp.position.set(x,y,z);scene.add(lamp);
  }
}
