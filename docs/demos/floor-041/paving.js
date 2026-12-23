import { squares } from './courtyards.js'

// Small-scale detail remains in world metres, independent of the SVG raster.
// Keep the paving edge, the land mask and the building shadows in one texture.
export function districtMaterial(T, map, clock, noise, cityLight, twilight, lines) {
  const mat = new T.MeshLambertMaterial({map,alphaTest:.5})
  mat.userData.flights = {value:null}
  mat.onBeforeCompile = shader => {
    shader.uniforms.tileTime = clock
    shader.uniforms.pavingDusk = twilight
    // Every square keeps the blue lozenge and has a second colour of its own.
    shader.uniforms.squareTint = {value:[0xc98a4b,0xe0b04a,0x4fa39a,0xb9c4d6,0xc4574a,0x8d9f4a].map(c=>new T.Color(c))}
    shader.uniforms.squares = {value:squares.map(s=>new T.Vector3(...s))}
    shader.uniforms.grit = {value:noise}
    shader.uniforms.groundLines = {value:lines}
    shader.uniforms.flights = mat.userData.flights
    shader.vertexShader = 'attribute float beach;varying float sand;varying vec3 groundPoint;varying vec2 groundTilt;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n groundPoint = position; sand=beach; groundTilt=normal.xz/max(.2,normal.y);')
    shader.fragmentShader = `
      varying float sand;
      varying vec3 groundPoint;
      varying vec2 groundTilt;
      uniform sampler2D grit,groundLines,flights;
      uniform float tileTime;
      uniform float pavingDusk;
      uniform vec3 squares[${squares.length}],squareTint[${squares.length}];
      float fleck(vec2 p) {
        vec3 q = fract(p.xyx * vec3(.1031,.103,.0973));
        q += dot(q,q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      // Distances in metres to the road, bank and courtyard edges.
      vec3 edges(vec2 p) {
        return (texture2D(groundLines,(p+vec2(240.,220.))/480.).rgb*255.-128.)/24.;
      }
      // Where lanes climb in steps, from 0 to 1. A cubic filter hides the grid.
      float flightAt(vec2 p) {
        vec2 cell = p+vec2(240.,220.), base = floor(cell), t = cell-base, s = 1.-t;
        vec2 a = s*s*s/6., d = t*t*t/6., b = (4.-6.*t*t+3.*t*t*t)/6., near = a+b, far = 1.-near;
        vec2 lo = (base-.5+b/near)/481., hi = (base+1.5+d/far)/481.;
        return near.y*(near.x*texture2D(flights,lo).r+far.x*texture2D(flights,vec2(hi.x,lo.y)).r)
          +far.y*(near.x*texture2D(flights,vec2(lo.x,hi.y)).r+far.x*texture2D(flights,hi).r);
      }
      // Coursed setts. x is the joint, y a value for each stone.
      vec2 setts(vec2 p, vec2 scale, vec2 wobble) {
        vec2 tile = p*scale + wobble;
        tile.x += .5*mod(floor(tile.y),2.);
        vec2 joint = abs(fract(tile)-.5);
        float aa = min(.095,.48*max(fwidth(tile.x),fwidth(tile.y)));
        return vec2(smoothstep(.465-aa,.492+aa,max(joint.x,joint.y)),fleck(floor(tile))-.5);
      }
    ` + shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      vec2 ground = groundPoint.xz;
      vec3 dye = diffuseColor.rgb;
      vec3 grain = texture2D(grit,ground*.064).rgb-.5;
      float broad = texture2D(grit,ground*.004).r-.5;
      float nearGround = 1.-smoothstep(17.,68.,distance(groundPoint,cameraPosition));
      vec3 edge = edges(ground);
      float road = edge.r, bank = edge.g, court = edge.b;
      float seam = max(.02,.7*fwidth(road)), courtSeam = max(.02,.7*fwidth(court));
      bool meadowDye = dye.g>dye.r*1.02 && dye.g>dye.b;
      // Grass shows through at every seam, so its colour cannot come from the raster.
      if(!meadowDye && min(road,court)>-.05 && min(road,court)<.75 && sand<.2 && bank>.6)
        dye = vec3(.31,.43,.15);
      // Setts stay on level ground. A steep bank beside a house is turf.
      float turfed = smoothstep(.46,.62,length(groundTilt)+.25*grain.r+.32*smoothstep(-1.7,-.5,court))*smoothstep(.05,.35,road)*step(.6,bank);
      if(turfed>.5 && court<.75 && sand<.2) { dye = vec3(.31,.43,.15); diffuseColor.rgb = vec3(.225,.42,.15); meadowDye = true; }
      // The raster's beach colour gives way to grass where the sand frays out.
      bool onSand = sand>.34+.3*grain.r;
      if(!onSand && sand>.001 && !meadowDye && road>.3 && court>.3 && dye.r>dye.b*1.25) { dye = vec3(.31,.43,.15); meadowDye = true; }
      if(onSand) {
        vec2 tide = vec2(ground.x-.019*pow(abs(ground.y-125.),2.),ground.y);
        float ripple = sin(tide.x*17.+tide.y*1.7+grain.g*9.+broad*13.);
        float wet = 1.-smoothstep(-.83,-.23,groundPoint.y+.05*ripple);
        vec3 beachColor = mix(vec3(.99,.78,.47),vec3(.54,.315,.14),wet);
        diffuseColor.rgb = beachColor*(1.+grain.b*.2+broad*.21+nearGround*(
          ripple*.027 + .18*(texture2D(grit,ground*.36).g-.5)));
        diffuseColor.rgb *= clamp(dye.g*1.5,.46,1.);
      } else if(bank<.35 && groundPoint.y>-1.4) {
        // The bed below river.js: dark pebbles with paler gravel along the bank.
        vec3 pebble = texture2D(grit,ground*.55).rgb-.5;
        diffuseColor.rgb = mix(vec3(.10,.12,.085),vec3(.33,.28,.20),smoothstep(-4.,-1.1,bank))*(1.+pebble.r*.9+grain.g*.5);
      } else if(dye.b>dye.r+.12 && dye.g>dye.r+.08) {
        // The stream above the falls has no mesh of its own.
        float flow = texture2D(grit,ground*.033+vec2(.02,-.035)*tileTime).r;
        float froth = .5+.5*sin(ground.y*5.+ground.x*1.1+tileTime*2.+flow*18.);
        diffuseColor.rgb = mix(vec3(.041,.35,.39),vec3(.17,.62,.62),flow)
          +.12*broad + .23*pow(froth,14.)*flow;
      } else if (dye.g>dye.r*1.02 && dye.g>dye.b) {
        float meadow = grain.g*.54 + broad*.61;
        // Clumps and paler seed heads keep a lawn lively beyond the planted blades.
        float reach = 1.-smoothstep(60.,210.,distance(groundPoint,cameraPosition));
        vec3 clump = texture2D(grit,ground*.21).rgb-.5, turf = texture2D(grit,ground*.55+.3).rgb-.5;
        diffuseColor.rgb *= vec3(.81,.88,.88)*(1.+meadow+nearGround*.5*grain.r+reach*(.42*clump.g+.3*turf.r));
        diffuseColor.rgb += reach*vec3(.05,.045,.008)*smoothstep(.12,.34,clump.r+.4*turf.b);
        diffuseColor.rgb += vec3(.06,.031,.002)*smoothstep(.08,.32,meadow);
        float grassLight=dot(diffuseColor.rgb,vec3(.213,.715,.072));
        diffuseColor.rgb=mix(diffuseColor.rgb,.72*mix(diffuseColor.rgb,vec3(grassLight),.28),1.-pavingDusk);
        // The flower drifts of meadow.js, seen from beyond the planted ring.
        float drift = sin(ground.x*.19+1.3*sin(ground.y*.13))*sin(ground.y*.17+2.1);
        float blooms = smoothstep(.3,.55,drift+.25*grain.g)*smoothstep(26.,44.,distance(groundPoint,cameraPosition))
          *smoothstep(.4,1.4,min(road,court))*smoothstep(.7,2.,bank);
        if(blooms>.01) {
          float kind = mod(floor(ground.x/23.)*3.+floor(ground.y/19.)*5.+500.,5.);
          vec3 petal = kind<.5 ? vec3(.9,.86,.74) : kind<1.5 ? vec3(.85,.55,.05) : kind<2.5 ? vec3(.68,.06,.03) : kind<3.5 ? vec3(.17,.22,.62) : vec3(.75,.24,.42);
          vec2 cellEdge = abs(fract(vec2(ground.x/23.,ground.y/19.))-.5)*vec2(23.,19.);
          blooms *= 1.-smoothstep(5.5,9.,max(cellEdge.x-2.,cellEdge.y)+4.*grain.b);
          float speck = smoothstep(-.04,.12,texture2D(grit,ground*.31+.17).b-.5+texture2D(grit,ground.yx*.117).g-.5);
          diffuseColor.rgb = mix(diffuseColor.rgb,petal*.75,blooms*(.03+.6*speck));
        }
      } else if (dye.b>dye.r*1.15 && dye.r>dye.g*1.2) {
        // Lavender rows, in step with the plants of landscape.js.
        float row = abs(fract((ground.x+.48*ground.y+325.)/2.5+.5)-.5)*2.5;
        float bloom = 1.-smoothstep(.42,.78,row+.25*grain.g), wide = smoothstep(.5,1.6,fwidth(ground.x)*2.);
        vec3 earth = mix(vec3(.30,.215,.145),vec3(.19,.245,.085),smoothstep(-.05,.2,grain.g+.5*broad))*(1.+.5*grain.r);
        // Underfoot the row is leaf litter. From afar it takes the colour of the flowers.
        float remote = smoothstep(18.,60.,distance(groundPoint,cameraPosition));
        vec3 flowers = mix(vec3(.16,.155,.10),vec3(.265,.175,.47),remote)*(1.+.7*(texture2D(grit,ground*.4).g-.5));
        diffuseColor.rgb = mix(earth,flowers,mix(bloom*.85,.52,wide));
      } else if (dye.r > dye.b) {
        vec2 tile = ground*vec2(1.29,2.1) + grain.rg*.034;
        tile.x += .5*mod(floor(tile.y),2.);
        vec2 joint = abs(fract(tile)-.5);
        float aa = min(.095,.48*max(fwidth(tile.x),fwidth(tile.y)));
        float grout = smoothstep(.475-aa,.492+aa,max(joint.x,joint.y));
        float variation = fleck(floor(tile))-.5;
        bool golden = dye.r>dye.g*1.19;
        vec3 limestone = golden ? vec3(.88,.92,1.04) : vec3(.89,.84,.78);
        diffuseColor.rgb = dye*limestone*(1.+.12*broad+.14*grain.r
          +nearGround*(variation*.19+grain.b*.18-grout*.29));
      }
      // A lane stays paved where it crosses the beach.
      if((sand<.2 || road<.12) && groundPoint.y>-.9) {
        vec3 pebble = texture2D(grit,ground*.55).rgb-.5;
        // A strip of washed gravel and damp soil follows the water.
        float shore = (1.-smoothstep(.5,1.5+grain.g*1.6,bank))*step(.35,bank);
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.29,.235,.155)*(1.+pebble.r*.9+grain.b*.5),shore*.9);
        // Shared courts: small warm setts inside a single row of edging stones.
        float inside = (1.-smoothstep(-courtSeam,courtSeam,court))*(1.-turfed);
        if(inside>0. && road>-.2 && bank>.35) {
          vec2 sett = setts(ground.yx+grain.gr*.05,vec2(2.35,3.6),vec2(0.));
          float ao = clamp(dot(dye,vec3(.3,.6,.1))/.52,.55,1.12);
          if(meadowDye) ao = 1.;
          vec3 floorTone = mix(vec3(.50,.385,.27),vec3(.42,.335,.255),smoothstep(-.12,.16,broad+grain.r*.4));
          floorTone *= ao*(1.+.16*grain.r+nearGround*(sett.y*.24+grain.b*.2-sett.x*.34));
          float curb = smoothstep(-.3-courtSeam,-.3+courtSeam,court);
          floorTone = mix(floorTone,vec3(.61,.52,.405)*ao*(1.+.2*grain.b),curb);
          diffuseColor.rgb = mix(diffuseColor.rgb,floorTone,inside);
        }
        // A worn earth verge, then a pale kerb with a dark joint, then the road.
        float worn = 1.-smoothstep(.1,.72+grain.g*1.1+broad*.5,road);
        if(court>0.) diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.27,.225,.125)*(1.+pebble.g*.6),worn*.62*step(.35,bank));
        float lane = 1.-smoothstep(-seam,seam,road-.12);
        if(lane>0. && bank>.1) {
          float ao = clamp(dot(dye,vec3(.3,.6,.1))/.56,.5,1.1);
          vec2 slab = setts(ground+grain.rg*.034,vec2(1.29,2.1),vec2(0.));
          vec3 stone = mix(vec3(.60,.505,.385),vec3(.53,.465,.38),smoothstep(-.15,.15,broad));
          if(sand>.05) ao = 1.;
          bool plaza = !meadowDye && sand<.05 && (abs(dye.r-dye.g)>.16 || dye.b>dye.r);
          if(plaza) { stone = dye; ao = 1.; }
          // Feet polish the middle of a lane and leave its sides darker.
          stone *= .88+.14*smoothstep(-.35,-1.25,road);
          stone *= ao*(1.+.12*broad+.14*grain.r+nearGround*(slab.y*.2+grain.b*.18-slab.x*.31));
          // Steep lanes climb in broad stone steps that follow the contours.
          // A row of border stones closes each flight where it meets level paving.
          float stairs = flightAt(ground);
          vec2 lean = stairs>.02 && stairs<.98 ? 2.*vec2(flightAt(ground+vec2(.5,0.))-stairs,flightAt(ground+vec2(0.,.5))-stairs) : vec2(0.);
          float ends = (stairs-.47)/max(.09,length(lean)), crisp = .02+.7*length(fwidth(ground));
          float climb = smoothstep(-crisp,crisp,ends);
          float border = 1.-smoothstep(.13,.13+crisp,abs(ends));
          if(climb>0. && !plaza) {
            float rise = groundPoint.y/.165+.07*grain.r, blur = min(.5,fwidth(rise)), tread = fract(rise);
            float riser = smoothstep(-blur,blur,tread)*(1.-smoothstep(.27-blur,.27+blur,tread));
            float lip = smoothstep(.27,.27+blur,tread)*(1.-smoothstep(.44,.5+blur,tread));
            // Joints keep one of eight directions, or they would shear with the slope.
            float facing = floor(atan(groundTilt.x,-groundTilt.y)*8./3.14159+.5)*3.14159/8.;
            vec2 across = vec2(cos(facing),sin(facing));
            float joint = abs(fract(dot(ground,across)*.8+.37*floor(rise))-.5);
            float block = smoothstep(.47,.49+.8*fwidth(ground.x),joint)*nearGround;
            vec3 step = vec3(.60,.525,.41)*(1.+.12*broad+.16*grain.b+nearGround*.12*(fleck(vec2(floor(rise),3.))-.5));
            step *= ao*(1.-.52*riser+.2*lip-.22*block);
            stone = mix(stone,step,climb);
          }
          if(border>0. && !plaza) {
            float seamed = smoothstep(.17,.17+.5*crisp,abs(ends)+.06);
            stone = mix(stone,vec3(.655,.58,.46)*ao*(1.+.16*grain.b+.12*broad)*(1.-.5*seamed),border);
          }
          // Rings of setts around a landmark, inside a border of blue and cream tiles.
          for(int i=0;i<${squares.length};i++) {
            vec2 spoke = ground-squares[i].xy;
            float reach = length(spoke), inset = squares[i].z-reach, soft = max(.012,.6*length(fwidth(ground)));
            if(inset<.02) continue;
            float turn = atan(spoke.y,spoke.x)/6.28318+.5;
            float ring = floor(inset/.62), stones = floor(6.28318*(squares[i].z-(ring+.5)*.62)/.95);
            float cut = abs(fract(turn*stones+.5*mod(ring,2.))-.5), span = 6.28318*reach/max(1.,stones);
            float gap = max(1.-smoothstep(.012,.02+soft,(.5-cut)*span),1.-smoothstep(.012,.02+soft,.31-abs(fract(inset/.62)-.5)*.62));
            float shadeOf = fleck(vec2(floor(turn*stones+.5*mod(ring,2.)),ring+17.*float(i)))-.5;
            stone = mix(vec3(.66,.56,.42),vec3(.56,.49,.39),smoothstep(-.15,.15,broad))*(1.+.12*grain.r+nearGround*(shadeOf*.22-gap*.34));
            // Twelve pale rays point at the centre.
            float ray = abs(fract(turn*12.)-.5)*6.28318*reach/12.;
            float rays = (1.-smoothstep(.16-soft,.16+soft,abs(6.28318*reach/24.-ray)))*smoothstep(1.9,2.,inset);
            stone = mix(stone,vec3(.76,.68,.53)*(1.+.12*grain.b),rays*.8);
            float tiles = floor(6.28318*(squares[i].z-.95)/.52/2.)*2., tile = turn*tiles;
            float band = smoothstep(.62-soft,.62+soft,inset)*(1.-smoothstep(1.26-soft,1.26+soft,inset));
            // The tiles are lozenges, so the border sparkles instead of flickering.
            vec2 cell = vec2((fract(tile)-.5)*6.28318*reach/tiles,inset-.94);
            float lozenge = 1.-smoothstep(.27-soft,.27+soft,abs(cell.x)+abs(cell.y));
            vec3 glaze = mix(vec3(.72,.62,.46),mod(floor(tile),2.)<.5 ? vec3(.055,.19,.29) : squareTint[i],lozenge);
            stone = mix(stone,glaze*(1.+.2*grain.g),band);
            float line = (1.-smoothstep(.035,.035+soft,abs(inset-.56)))+(1.-smoothstep(.035,.035+soft,abs(inset-1.32)));
            stone = mix(stone,vec3(.07,.21,.30),min(1.,line)*min(1.,.05/soft));
            ao = 1.;
          }
          float curb = smoothstep(-.17-seam,-.17+seam,road);
          float groove = (1.-smoothstep(.02,.05+seam,abs(road+.19)))*min(1.,.05/seam);
          vec3 curbStone = vec3(.70,.625,.50)*(1.+.16*grain.b+.12*(fleck(floor(ground*1.15))-.5));
          stone = mix(stone,curbStone,curb)*(1.-.45*groove);
          // Wind carries a little of the beach over the kerb.
          if(sand>.05) stone = mix(stone,vec3(.80,.62,.38)*(1.+grain.b*.2),.85*smoothstep(-.9,.1,road+1.1*grain.g+.6*pebble.r));
          diffuseColor.rgb = mix(diffuseColor.rgb,stone,lane);
        }
      }
    `)
    cityLight?.apply(shader, 'groundPoint', twilight)
  }
  return mat
}

// Share the original grid's vertex buffers, UVs and smoothed normals.
// Each tile has a tight bound for both the main camera and reflected views.
export function addTerrainTiles(T,scene,grid,material,road){
  const {widthSegments:width,heightSegments:height}=grid.parameters
  const indices=grid.index.array, pos=grid.attributes.position, point=new T.Vector3()
  // Steps need a steep, even fall. Where lanes meet, the slope turns too fast.
  const ease=(t,a,b)=>{t=Math.min(1,Math.max(0,(t-a)/(b-a)));return t*t*(3-2*t)}
  const normal=grid.attributes.normal, stair=new Float32Array(pos.count), row=width+1
  for(let i=0;i<pos.count;i++){
    const x=i%row, z=Math.floor(i/row)
    let u=0, v=0, total=0
    for(let b=Math.max(0,z-2);b<=Math.min(height,z+2);b++) for(let a=Math.max(0,x-2);a<=Math.min(width,x+2);a++){
      const k=b*row+a, y=Math.max(.2,normal.getY(k)), p=normal.getX(k)/y, q=normal.getZ(k)/y
      u+=p; v+=q; total+=Math.hypot(p,q)
    }
    const fall=Math.hypot(u,v)
    stair[i]=ease(fall/25,.2,.27)*ease(fall/Math.max(total,.001),.965,.99)
    if(!stair[i] || !road) continue
    // A lane that runs along a hillside tilts sideways. It needs no steps.
    const X=pos.getX(i), Z=pos.getZ(i), du=road(X+1,Z)-road(X-1,Z), dv=road(X,Z+1)-road(X,Z-1), side=Math.hypot(du,dv)
    if(side>.5) stair[i]*=1-ease(Math.abs(du*u+dv*v)/(side*fall),.42,.62)
  }
  // Nobody could climb the steepest pitches without steps, however they turn.
  for(let i=0;i<pos.count;i++) stair[i]=Math.max(stair[i],ease(Math.hypot(normal.getX(i),normal.getZ(i))/Math.max(.2,normal.getY(i)),.46,.56))
  // A flight fills its lane or is left out, so share the value across the paving.
  const lane=road ? Array.from({length:pos.count},(_,i)=>i).filter(i=>road(pos.getX(i),pos.getZ(i))<.3) : []
  const paved=new Uint8Array(pos.count)
  for(const i of lane) paved[i]=1
  for(let pass=0;pass<3;pass++){
    const from=stair.slice()
    for(const i of lane){
      let sum=0, count=0
      for(let b=-1;b<=1;b++) for(let a=-1;a<=1;a++) if(paved[i+b*row+a]){sum+=from[i+b*row+a];count++}
      stair[i]=sum/count
    }
  }
  for(let i=0;i<stair.length;i++) stair[i]=paved[i] ? ease(stair[i],.42,.62) : 0
  // Leave out scraps of two or three steps.
  const seen=new Uint8Array(pos.count)
  for(const start of lane){
    if(seen[start] || stair[start]<.4) continue
    const flight=[start]; seen[start]=1
    for(let n=0;n<flight.length;n++) for(let b=-1;b<=1;b++) for(let a=-1;a<=1;a++){
      const k=flight[n]+b*row+a
      if(paved[k] && !seen[k] && stair[k]>=.4){seen[k]=1;flight.push(k)}
    }
    if(flight.length<26) for(const k of flight) stair[k]=0
  }
  // The verge repeats its lane, so a flight runs right up to the kerb.
  if(road) for(let pass=2;pass<4;pass++) for(let i=row+1;i<pos.count-row-1;i++){
    if(paved[i]) continue
    let sum=0, count=0
    for(let b=-1;b<=1;b++) for(let a=-1;a<=1;a++){
      const k=i+b*row+a
      if(paved[k] && paved[k]<pass){sum+=stair[k];count++}
    }
    if(count){stair[i]=sum/count;paved[i]=pass}
  }
  // Round the ends of each flight. The verge only takes part, it is never drawn.
  for(let pass=0;pass<3;pass++){
    const from=stair.slice()
    for(let i=row+1;i<pos.count-row-1;i++){
      if(!paved[i]) continue
      let sum=0, count=0
      for(let b=-1;b<=1;b++) for(let a=-1;a<=1;a++) if(paved[i+b*row+a]){sum+=from[i+b*row+a];count++}
      stair[i]=sum/count
    }
  }
  // A flight ends along a step, not askew. Average each end along its contour.
  for(let pass=0;pass<2;pass++){
    const from=stair.slice()
    for(let i=4*row+4;i<pos.count-4*row-4;i++){
      if(!paved[i]) continue
      let low=1, high=0
      for(let b=-4;b<=4;b+=2) for(let a=-4;a<=4;a+=2) if(paved[i+b*row+a]){const v=from[i+b*row+a];low=Math.min(low,v);high=Math.max(high,v)}
      if(high-low<.05) continue
      let sum=0, count=0
      for(let b=-4;b<=4;b++) for(let a=-4;a<=4;a++){
        const k=i+b*row+a
        if(!paved[k] || a*a+b*b>17) continue
        const share=Math.exp(-(((pos.getY(k)-pos.getY(i))/.14)**2))
        sum+=share*from[k];count+=share
      }
      stair[i]=sum/count
    }
  }
  const flights=new T.DataTexture(Uint8Array.from(stair,v=>255*v),row,height+1,T.RedFormat)
  flights.minFilter=flights.magFilter=T.LinearFilter
  flights.unpackAlignment=1
  flights.needsUpdate=true
  if(material.userData.flights) material.userData.flights.value=flights
  const step=80
  for(let z=0;z<height;z+=step) for(let x=0;x<width;x+=step){
    const w=Math.min(width-x,step), h=Math.min(height-z,step)
    const tile=new T.BufferGeometry()
    for(const [name,attr] of Object.entries(grid.attributes)) tile.setAttribute(name,attr)
    const local=new indices.constructor(6*w*h)
    const box=new T.Box3()
    for(let row=0;row<=h;row++){
      if(row<h){
        const start=((z+row)*width+x)*6
        local.set(indices.subarray(start,start+6*w),row*6*w)
      }
      const first=(z+row)*(width+1)+x
      for(let i=first;i<=first+w;i++) box.expandByPoint(point.fromBufferAttribute(pos,i))
    }
    tile.setIndex(new T.BufferAttribute(local,1))
    tile.boundingBox=box
    tile.boundingSphere=box.getBoundingSphere(new T.Sphere())
    const mesh=new T.Mesh(tile,material)
    mesh.receiveShadow=true
    scene.add(mesh)
  }
}
