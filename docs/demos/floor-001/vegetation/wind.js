// Ported from the Floor 041 vegetation set. Floor 001 loads Three from its import map.
// One breeze for the whole coast. Gust fronts cross the land from the west, so a
// field, the trees beside it and the washing behind them answer one after another.
export const windClock = {value:0}
export const windGLSL = `
  uniform float windClock;
  const vec2 windWay=vec2(.86,.51);
  // Strength between .1 and 1 at a place in the plan.
  float gustAt(vec2 at){
    float along=dot(at,windWay), across=dot(at,vec2(-windWay.y,windWay.x));
    float front=sin(along*.17-windClock*1.25+1.4*sin(across*.09+windClock*.11));
    return .55+.33*front+.12*sin(along*.61-windClock*2.3+across*.37);
  }
  // Turn a push along the ground into the frame of an instance.
  vec3 windIn(mat4 place,vec3 push){
    mat3 basis=mat3(place);
    return vec3(dot(basis[0],push)/dot(basis[0],basis[0]),dot(basis[1],push)/dot(basis[1],basis[1]),dot(basis[2],push)/dot(basis[2],basis[2]));
  }
`
export function blow(shader) {
  shader.uniforms.windClock = windClock
  shader.vertexShader = windGLSL + shader.vertexShader
}
