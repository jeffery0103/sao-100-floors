// Original Kamdet residents. Metre-space rest pose, +Z forward, Y up.
import * as T from 'three';
import {DEFAULT_OUTFITS,crowdLook} from '../../shared/town-life/looks.js';

// One shared atlas, with a blank corner for all non-face surfaces.
export function portrait(){
  const canvas=document.createElement('canvas');
  canvas.width=1536;canvas.height=512;
  const c=canvas.getContext('2d');
  c.fillStyle='white';c.fillRect(0,0,1536,512);
  const ellipse=(x,y,w,h,color)=>{
    c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,0,0,2*Math.PI);c.fill();
  };
  function drawFace(offset,top,base,light,shape){
    c.save();c.translate(offset+256,256);c.scale(1,shape);c.translate(0,-256);
    for(const side of [-1,1]){
      c.save();c.scale(side,1);
      const blush=c.createRadialGradient(103,314,0,103,314,52);
      blush.addColorStop(0,'#ff898c95');blush.addColorStop(1,'#ff969600');
      ellipse(103,314,52,51,blush);
      ellipse(77,256,43,31,'#fffefe');
      ellipse(74,256,26,32,'#382139');
      const iris=c.createLinearGradient(74,232,74,285);
      iris.addColorStop(0,top);iris.addColorStop(.6,base);iris.addColorStop(1,light);
      ellipse(74,257,22,28,iris);ellipse(74,252,12,21,'#142138');
      ellipse(65,243,8,9,'white');ellipse(84,269,4,4,'#ecffff');
      c.fillStyle='#311d30';
      c.fill(new Path2D('M32 250 Q65 205 114 226 L129 219 L120 237 L133 233 L119 265 Q116 242 97 237 Q62 226 32 250'));
      c.fill(new Path2D('M35 208 Q73 173 126 195 Q79 188 35 208'));
      c.restore();
    }
    c.fillStyle='#a95654';c.fill(new Path2D('M-23 364 Q0 373 24 362 Q3 382 -23 364 M0 310 L-5 322 L5 324'));
    c.restore();
  }
  drawFace(0,'#1c253e','#238b96','#97fff5',1);
  drawFace(512,'#471c27','#a45a31','#ffd973',.86);
  drawFace(1024,'#221844','#5057bc','#b3ceff',1.06);
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;
  return tex;
}

export function character(i,maren,material){
  const style=crowdLook(i,['A','B']);
  const [shirt,coat]=maren?['#ffedd3','#325263']:DEFAULT_OUTFITS[style.outfit].map(x=>'#'+x);
  const hair=maren?'#ad4331':['#433451','#573636','#bf7845','#3d415d','#875038','#a398aa','#73354a'][i%7];
  const skin=maren?'#ffe2cd':['#ffe1cd','#d99375','#ffd1ac','#e6ac85','#ae7056'][i%5];
  const gold='#ffce72',leather='#643333',boot='#352334',scarf=maren?'#9f3541':['#21697d','#b63d42','#36558d','#c47132'][i%4];
  const bones=[],bind=[],pos=[],uv=[],colors=[],index=[],ids=[],weights=[];
  function joint(name,parent,x,y,z=0){
    const b=new T.Bone();b.name=name;
    b.position.set(x,y,z);
    if(parent!=null){parent.add(b);b.position.sub(bind[parent.slot])}
    b.slot=bones.length;bones.push(b);bind.push(new T.Vector3(x,y,z));return b;
  }
  // Each row is [height, half-width, half-depth, offset X, offset Z, parent weight].
  function loft(b,color,rows,n=10,face=false){
    const start=pos.length/3, rgb=new T.Color(color);
    rows.forEach(([y,w,d,x=0,z=0,mix=0],r)=>{
      for(let j=0;j<=n;j++){
        const a=(2*j/n-1)*Math.PI;
        pos.push(x+w*Math.sin(a),y,z+d*Math.cos(a));
        colors.push(...rgb.toArray());
        uv.push(...(face?[((i%3)+T.MathUtils.clamp(.5+a/3,.01,.99))/3,(y-1.36)/.37]:[.015,.015]));
        ids.push(b.slot,b.parent?.slot??0,0,0);weights.push(1-mix,mix,0,0);
        if(r&&j<n){
          const p=start+r*(n+1)+j;
          index.push(p-n-1,p-n,p,p-n,p+1,p);
        }
      }
    });
  }
  function gem(b,col,x,y,z,w,h,d,n=8){
    loft(b,col,[[y-h,0,0,x,z],[y,w,d,x,z],[y+h,0,0,x,z]],n);
  }
  const hip=joint('Pelvis',null,0,.86),chest=joint('Spine',hip,0,.98),head=joint('Head',chest,0,1.37);
  const skirt=maren||i%3===2,hem=skirt ? .5:.727;
  loft(hip,coat,[[hem,.255,.196],[.81,.198,.142],[1,.15,.12]],16);
  loft(hip,gold,[[hem+.014,.258,.201],[hem+.03,.255,.199]],16);
  loft(chest,coat,[[.95,.162,.125,0,0,1],[1.03,.15,.121,0,0,.5],[1.23,.207,.14],[1.31,.201,.105],[1.355,.083,.084]],16);
  loft(hip,leather,[[.916,.183,.144],[.99,.173,.135]]);
  gem(hip,gold,0,.95,.145,.066,.049,.018,4);
  loft(chest,skin,[[1.3,.071,.071],[1.46,.067,.073]]);
  loft(chest,scarf,[[1.24,.196,.158],[1.32,.243,.154],[1.39,.116,.109]],16);
  loft(chest,gold,[[1.24,.201,.16],[1.252,.208,.162]],16);
  gem(chest,gold,0,1.29,.164,.047,.057,.018,4);
  gem(chest,'#41bcbc',0,1.29,.18,.025,.035,.01,4);
  loft(head,skin,[[1.365,.016,.028,0,.084],[1.411,.083,.097,0,.047],[1.47,.135,.141,0,.023],
    [1.545,.154,.158,0,.014],[1.62,.161,.152],[1.719,.059,.083]],32,true);
  loft(head,hair,[[1.395,.113,.102,0,-.081],[1.518,.181,.156,0,-.055],[1.629,.19,.19,0,-.012],
    [1.706,.15,.15,0,-.009],[1.747,.093,.099],[1.76,0,0]],20);
  const shine=new T.Color(hair).multiplyScalar(1.55);
  for(let k=-3;k<=3;k++){
    const x=.042*k,z=.18-.006*k*k,tip=1.614-.012*(Math.abs(k)*2%3)-.014*(k===0);
    const shift=i%2 ? .023:-.026;
    loft(head,k%2?hair:shine,[[tip-(i%3===1 ? .009:0),0,0,x+shift,z+.009],[1.649,.042,.021,x,z],
      [1.697,.045,.035,x*.83,z*.84],[1.744,.013,.009,x*.48,.054]],7);
  }
  if(!maren&&i%4===1){
    loft(head,coat,[[1.641,.194,.193],[1.711,.204,.2],[1.806,.159,.153,.036],[1.837,0,0,.077]]);
    loft(head,leather,[[1.648,.32,.284],[1.67,.22,.214],[1.699,.206,.203]],20);
    loft(head,gold,[[1.678,.216,.213],[1.687,.218,.211]],20);
    gem(head,scarf,.134,1.709,.164,.057,.071,.039,5);
  }
  if(!maren&&i%4===0){
    loft(chest,leather,[[.933,0,0,0,-.228],[.974,.166,.103,0,-.216],
      [1.246,.168,.088,0,-.207],[1.269,0,0,0,-.203]]);
    loft(chest,'#d4af7a',[[1.182,.181,.107,0,-.225],[1.261,.18,.098,0,-.216],[1.279,0,0,0,-.22]]);
    gem(chest,gold,0,1.17,-.328,.023,.038,.012);
  }
  if(maren){
    loft(hip,shirt,[[.563,.263,.202],[.89,.187,.154],[.917,.17,.139]],16);
    for(let j=-1;j<=1;j++)gem(hip,[gold,leather,scarf][j+1],.065*j,.846,.166,.022,.068,.018);
  }
  for(const y of [1.055,1.125,1.195])gem(chest,gold,0,y,.128+(y-1.055)*.09,.011,.013,.012);
  const limbs=[];
  for(const s of [-1,1]){
    loft(head,hair,[[skirt?1.32:1.45,0,0,s*.137,.119],[1.536,.032,.056,s*.148,.087],
      [1.645,.044,.071,s*.141,.062],[1.721,.016,.045,s*.096,.032]],8);
    if(skirt)gem(head,gold,s*.154,1.503,.121,.016,.036,.019);
    gem(head,skin,s*.146,1.494,.013,.025,.048,.03);
    const leg=joint('Thigh'+s,hip,s*.093,.85),knee=joint('Knee'+s,leg,s*.093,.475),foot=joint('Foot'+s,knee,s*.093,.105);
    const arm=joint('Arm'+s,chest,s*.211,1.27),elbow=joint('Elbow'+s,arm,s*.279,1.006);
    limbs.push({s,leg,knee,foot,arm,elbow});
    const x=s*.093;
    loft(leg,'#443449',[[.425,.061,.07,x],[.535,.074,.081,x],[.834,.093,.096,x]]);
    loft(knee,boot,[[.07,.056,.064,x],[.335,.076,.088,x],[.467,.067,.075,x,0,.45],[.502,.06,.06,x,0,.85]]);
    loft(knee,leather,[[.36,.081,.093,x],[.407,.085,.096,x]]);
    loft(foot,boot,[[.01,0,0,x],[.012,.078,.142,x,.045],[.083,.076,.143,x,.045],[.143,.056,.069,x]],12);
    loft(arm,shirt,[[.987,.051,.051,s*.279],[1.115,.084,.079,s*.254],[1.221,.101,.096,s*.221],[1.302,.071,.064,s*.204],[1.316,0,0,s*.2]]);
    loft(elbow,leather,[[.811,.048,.049,s*.297],[.973,.065,.063,s*.279],[1.039,.049,.049,s*.272,0,.55]]);
    loft(elbow,gold,[[.828,.051,.052,s*.296],[.851,.055,.055,s*.294]]);
    loft(elbow,skin,[[.699,0,0,s*.286,.028],[.74,.043,.051,s*.296,.012],[.841,.037,.041,s*.297]]);
  }
  if(skirt||i%4===0){
    loft(head,hair,[[1.226,.027,.018,0,-.211],[1.391,.116,.113,0,-.166],[1.62,.127,.121,0,-.154],[1.703,0,0,0,-.13]]);
    gem(head,scarf,0,1.589,-.213,.154,.068,.077);
  }
  const g=new T.BufferGeometry();
  for(const [name,data,size] of [['position',pos,3],['color',colors,3],['uv',uv,2],['skinWeight',weights,4]])
    g.setAttribute(name,new T.Float32BufferAttribute(data,size));
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(ids,4));g.setIndex(index);g.computeVertexNormals();
  const mesh=new T.SkinnedMesh(g,material);
  mesh.name=maren?'Maren':'Kamdet-'+i;
  mesh.add(hip);mesh.updateMatrixWorld(true);mesh.bind(new T.Skeleton(bones));
  mesh.boundingSphere=new T.Sphere(new T.Vector3(0,.9,0),1.13);
  mesh.receiveShadow=true;
  function pose(time,phase,walk,wave){
    const t=phase+i*2.5,turn=Math.sin(t)*walk,breath=Math.sin(time*2+i);
    hip.position.y=.86-.023*turn*turn;
    hip.rotation.y=turn*.1;
    chest.rotation.set(.018*breath,-turn*.19,.02*turn);
    head.rotation.set(-.025*breath,.1*Math.sin(time*.87+i)-chest.rotation.y*.38,0);
    for(const {s,leg,knee,foot,arm,elbow} of limbs){
      const lift=Math.max(0,s*Math.cos(t))*walk;
      leg.rotation.x=-.43*s*turn-.26*lift;
      knee.rotation.x=.69*lift;
      foot.rotation.x=-leg.rotation.x-knee.rotation.x+.15*lift;
      const greet=s===1?wave:0;
      arm.rotation.set(.34*s*turn-.48*greet,0,s*(.035+.023*breath)+.89*greet);
      elbow.rotation.set(-.15-.15*walk-.91*greet,0,greet*(1+.28*Math.sin(6*time)));
    }
  }
  return {mesh,pose};
}
