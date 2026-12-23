// [east, south, trunk radius, height] in metres. Inside the south rails.
export const grove=[
  [9.65,6.6,.43,7.9],[15,11.8,.35,6.8],[16.9,4.8,.4,8.8],[7.7,14,.29,5.4],
  [-8.6,7.9,.36,7.2],[-14.6,5.1,.44,9],[-12.8,13.3,.31,6.4],[-17,10.7,.29,5.6]
];
export function randomField(seed){
  return ()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
}
export function density(x,z){
  const patch=Math.sin(x*1.81+z*.68)+Math.sin(z*2.21-x*.42)+Math.cos(x*.61+z*.93);
  return Math.min(1,Math.max(0,(Math.abs(x)-3.68)*2))*Math.max(.06,.61+.19*patch);
}
