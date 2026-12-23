// Ported from the Floor 041 vegetation set. Floor 001 loads Three from its import map.
import { Vector3 as V } from 'three'

// Each scaffold attaches to a numbered joint on the leader. The bearing,
// reach and two heights describe a woody limb, not a scale of the canopy.
// Entries: [joint, bearing in degrees, reach, elbow height, tip height, spread].
const shapes = [
  { // Round crown, low vase with five main arms.
    leader: [[0,-.06,0],[.08,1.39,-.06],[-.07,2.16,.03],[.05,3.13,.1],[-.12,4.01,.04]],
    arms: [[1,14,1.27,1.88,2.68,.97],[1,155,1.21,1.99,2.84,.94],
      [1,255,1.25,1.96,2.61,.91],[2,87,1.07,2.52,3.26,.97],[2,207,1.18,2.6,3.24,.96],
      [2,318,1.11,2.75,3.35,.97],[3,39,.78,3.43,3.91,.86],[3,162,.81,3.52,3.87,.91],
      [3,267,.79,3.45,3.87,.87]],
  },
  { // Tall leader. Stagger short, ascending arms up the trunk.
    leader: [[0,-.06,0],[-.05,1.69,.03],[.04,2.33,.01],[.12,3.12,-.07],
      [.03,3.84,-.11],[-.08,4.52,.01],[.03,5.09,.02]],
    arms: [[1,31,.92,2.25,2.96,.77],[1,190,.89,2.37,3.02,.75],
      [2,288,.91,2.81,3.37,.78],[2,108,.93,2.94,3.48,.79],
      [3,226,.83,3.49,3.99,.75],[3,8,.78,3.53,4.11,.8],
      [3,137,.67,3.67,4.27,.7],[4,295,.56,4.2,4.62,.68],
      [4,80,.51,4.3,4.82,.68],[5,171,.41,4.75,5.08,.61]],
  },
  { // Leeward growth. A crooked trunk, long sheltered limbs and short spurs.
    leader: [[0,-.06,0],[.04,1.27,-.04],[.39,2.08,.06],[.78,2.76,-.12],[1.57,3.58,-.18]],
    arms: [[1,167,.86,1.68,2.48,.75],[1,39,1.48,1.89,2.49,.91],
      [2,6,1.82,2.29,2.62,.89],[2,133,.84,2.36,2.97,.8],[2,269,1.02,2.42,2.82,.83],
      [3,314,1.41,2.94,3.16,.86],[3,61,1.21,3.09,3.42,.84],
      [3,206,.64,3.23,3.64,.8],[4,9,.62,3.62,3.71,.7]],
  },
  { // Low spreading fork. Open centre with several secondary leaders.
    leader: [[0,-.06,0],[-.06,1.04,.08],[-.41,1.66,.12],[-.76,2.31,-.13],[-.58,3.15,-.29]],
    arms: [[1,8,1.73,1.59,2.39,.93],[1,74,1.39,1.64,2.52,.88],
      [1,317,1.63,1.65,2.29,.93],[1,253,1.42,1.55,2.49,.96],
      [2,158,1.34,1.79,2.34,.94],[2,208,1.23,2.09,2.59,.83],
      [2,23,1.53,2.41,3.13,.94],[3,113,.93,2.79,3.19,.85],
      [3,267,.82,2.66,3.13,.84],[3,4,1.04,2.94,3.55,.94]],
  },
]

// Cypress leaders have a different habit. Each entry is an axis joint with
// its own ring of upright shoots. The spreading variety has a second spire.
const spires = [
  [[[0,.96,.52],[.04,1.96,.75],[-.02,3.03,.71],[.04,4.09,.54],[-.04,5.13,.32],[0,5.65,.16]]],
  [[[0,1.23,.39],[-.04,2.16,.56],[0,3.24,.57],[.04,4.36,.48],[0,5.39,.35],[.02,6.23,.18]]],
  [[[0,1.01,.55],[.07,2.12,.69],[.21,3.03,.64],[.39,4.08,.51],[.72,4.91,.34],[1.04,5.51,.18]]],
  [[[-.1,1.06,.55],[-.28,1.95,.62],[-.38,2.98,.61],[-.32,4.11,.43],[-.3,5.09,.22]],
   [[.16,1.33,.45],[.51,2.23,.54],[.68,3.19,.41],[.7,4.13,.18]]],
]

export function skeleton(kind,form,lod,branch) {
  const buds=[]
  const base=new V(0,-.06,0)
  if (lod===0) for(let j=0;j<6;j++)
    branch(new V(0,.25+.09*Math.cos(j*4),0),new V(.36*Math.cos(j),-.06,.34*Math.sin(j)),.093)
  if(kind==='cypress') {
    for(const spire of spires[form]) {
      let last=base
      for(const [i,[x,y,r]] of spire.entries()) {
        const tip = new V(x,y,0)
        if(lod<2) branch(last,tip,.17-.022*i)
        const count=i===spire.length-1?1:3
        for(let j=0;j<count;j++) {
          const a=i*2.4+j*2.094
          const b=tip.clone().add(new V(r*.47*Math.cos(a),.23+.14*j,r*.47*Math.sin(a)))
          if(!lod) branch(last.clone().lerp(tip,.7),b,.037)
          buds.push({q:b,a,size:r,height:.47+r*.68})
        }
        last=tip
      }
      if(lod>=2) branch(base,new V(spire[1][0],2.7,0),.16)
    }
    return buds
  }
  const {leader,arms}=shapes[form]
  const trunk=leader.map(p=>new V(...p))
  const oak=kind==='oak', blossom=kind==='cherry'
  // Evergreen trees carry thicker limbs, with repeated forks on the
  // windward side. Cherries have a raised fork and drooping flower spurs.
  if (oak) {
    trunk[1].x-=.15
    trunk[2].z+=.17
    if (!lod) for(const a of [0,2.15,4.2])
      branch(new V(.05,.69,0),new V(.39*Math.cos(a),.01,.39*Math.sin(a)),.13)
  }
  if (blossom) {
    trunk[1].y+=.18
    trunk[1].z+=.15
    trunk[2].x+=.19
  }
  for(let i=1;i<trunk.length;i++)
    branch(trunk[i-1],trunk[i],(oak?.254:blossom?.176:.21)-.121*(i-1)/(trunk.length-2))
  for (const [joint,degrees,reach,low,high,size] of arms) {
    const a=degrees*Math.PI/180, root=trunk[joint]
    const point=(r,y,d)=>new V(root.x+r*Math.cos(d),y,root.z+r*Math.sin(d))
    const elbow=point(reach*(oak?.72:.61),low,a-(oak?.36:.17))
    const q=point(reach,high,a)
    if (oak && joint>=2) {
      const offshoot=point(reach+.24,high-.28,a-.67)
      if(lod<2)branch(elbow,offshoot,.067)
      buds.push({q:offshoot,a:a-.67,size:.68,height:.59,secondary:true})
    }
    if (blossom && joint<=2) {
      const fork=point(reach+.23,high+.18,a-.4)
      const pendant=point(reach+.51,high-.24,a-.56)
      if(lod<2) {
        branch(elbow,fork,.049)
        branch(fork,pendant,.032)
      }
      buds.push({q:pendant,a:a-.56,size:.57,height:.51,secondary:true})
    }
    if(lod<2) {
      branch(root,elbow,.091)
      branch(elbow,q,.057)
    } else if(lod===2 || joint===1) branch(root,q,.065)
    buds.push({q,a,size,height:size*.88})
    if (joint<=2 && !oak) {
      const twig=point(reach*.99,high+.23,a+.68)
      if(lod<2)branch(elbow,twig,.046)
      buds.push({q:twig,a:a+.68,size:size*.79,height:size*.74,secondary:true})
    }
  }
  buds.push({q:trunk.at(-1),a:1.2,size:.76,height:.78,terminal:true})
  return buds
}
