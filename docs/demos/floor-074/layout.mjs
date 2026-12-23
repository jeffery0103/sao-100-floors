// Ground plan (metres). Every solid is [centre X, centre Z, width, depth].
// Shared by the buildings, player collision, street fit and tests.
export const shops=[
  {id:'forge',x:-6.6,z:-8,cloth:'#a43c29',title:'IRON  &  RIVET'},
  {id:'bread',x:6.6,z:-8,cloth:'#d27a29',title:'HEARTH  BREAD'},
  {id:'tools',x:-6.6,z:-17,cloth:'#346b78',title:'TRAIL  GOODS'},
  {id:'tonic',x:6.6,z:-17,cloth:'#55735a',title:'APOTHECARY'}
];
export const stalls=[[-10,-25],[10,-25],[-11,-33],[11,-33]];
export const seats=[[-6.36,-24],[6.36,-24],[-4,-34]];
export const cargo=[[-6,-12.5],[6.4,-20.8],[-8,-28.6],[12,-29],[1,-36],[15,-39],[-13,-36]];
export const notice=[-6.6,-31,4.4,.86];
export const market=[
  ...shops.flatMap(({x,z})=>[[x,z,1,4.4],[Math.sign(x)*7.62,z,1.14,1.1]]),
  ...stalls.map(([x,z])=>[x,z,4.1,2.5]),
  ...seats.map(([x,z])=>[x,z,2.2,.63]),
  ...cargo.map(([x,z])=>[x,z,2,.95]),notice
];
export const shell=[
  [2,-37,6,.32],[10,-37,6,.32],[6,-49,14,.32],
  [-1,-43,.32,12],[13,-43,.32,12],
  [9.4,-47.25,.2,3.5],[9.4,-42.25,.2,2.5],[11.2,-41,3.6,.2]
];
export const beds=[[10.55,-47.44],[11.92,-47.44]];
export const tables=[[1.6,-40],[1.6,-44],[10.9,-39]];
export const furnishing=[
  ['bar',5.7,-45.98,4.45,.88],['shelf',5.9,-48.43,5.2,.66],
  ['hearth',1.4,-48,2.8,1.55],['chest',11.9,-41.65,1.56,.86],
  ...tables.flatMap(([x,z])=>[['table',x,z,1.94,.91],
    ['bench',x,z+.92,1.8,.45],['bench',x,z-.92,1.8,.45]]),
  ...beds.map(([x,z])=>['bed',x,z,1.14,2.36])
];
export const inside=(x,z)=>z< -37 && z> -49 && x> -1 && x<13;
export function area(x,z){
  if(inside(x,z))return x>9.4&&z< -41?'room':'inn';
  if(z>-.9)return 'gate';
  if(z> -21)return 'street';
  if(x< -3.4&&x> -8.6&&z< -28&&z> -31)return 'board';
  return 'square';
}
