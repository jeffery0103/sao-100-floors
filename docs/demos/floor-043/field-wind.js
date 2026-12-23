// 風向為花田當地的 X、-R。位相是風速的積分，陣風結束後不會倒播。
export const breeze = { value: 1 },
  flow = { value: 0 };
export const currentGLSL = `
uniform float gardenTime, breeze, flow;
float current(vec2 p){
 float stream=dot(p,vec2(.36,-.19))-flow*1.47;
 float front=.5+.5*sin(stream+.72*sin(.37*p.y+.18*p.x-flow*.39));
 float wake=sin(2.1*stream+.53*sin(.64*p.x-flow));
 float micro=sin(dot(p,vec2(.94,.71))-flow*3.7);
 return min(3.65,breeze)*(.16+.68*front*front+.135*wake+.095*micro);
}
`;
