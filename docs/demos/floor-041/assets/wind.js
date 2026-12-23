import { BufferGeometry, Float32BufferAttribute, PlaneGeometry } from '../three.module.min.js'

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

// How a batched shape gives way, by geometry.userData.sway.
// 1 a rooted clump, 2 cloth pegged along its top, 3 tall reeds, 4 a pennant on a pole.
const ways = {
  1: `{
    float lift=clamp(position.y*.5+.5,0.,1.5), beat=windClock*1.9+home.x*1.7+home.z*2.3;
    float push=(.05*gustAt(home.xz)+.022*sin(beat+position.x*2.))*lift*lift;
    transformed+=windIn(instanceMatrix,vec3(windWay.x,0.,windWay.y)*push);
  }`,
  2: `{
    float drop=-position.y, own=home.x*3.1+home.z*2.7;
    float gust=gustAt(home.xz)*(.75+.25*sin(own+windClock*.7));
    float fold=sin(windClock*3.7+own+drop*3.4+position.x*4.2)+.5*sin(windClock*5.3+own*1.7-position.x*7.);
    float push=drop*(.30*gust+.16*sin(windClock*1.45+own))+drop*drop*.075*fold*(.35+gust);
    float side=dot(normalize(instanceMatrix[2].xz),windWay)<0. ? -1. : 1.;
    transformed.z+=side*push/length(instanceMatrix[2].xyz);
    transformed.y+=drop*.22*gust*gust;
    vNormal=normalize(vNormal+vec3(.42*cos(windClock*3.7+own+drop*3.4+position.x*4.2),0.,0.)*drop);
  }`,
  3: `{
    float own=home.x*5.3+home.z*4.1;
    float push=(.20*gustAt(home.xz)+.05*sin(windClock*2.6+own+position.x*9.))*position.y*position.y;
    transformed+=windIn(instanceMatrix,vec3(windWay.x,-.25*push,windWay.y)*push);
  }`,
  4: `{
    float gust=gustAt(home.xz), way=position.x*5.6-windClock*7.4+home.x;
    transformed.z+=position.x*(.16+.12*gust)*sin(way)+.05*position.x*sin(1.9*way);
    transformed.y+=position.x*(.05*sin(way*.7)-.16*(1.-gust));
  }`,
}
export function giveWay(shader, sway) {
  if (!ways[sway]) return
  blow(shader)
  shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    { vec3 home=instanceMatrix[3].xyz; ${ways[sway]} }`)
}

// A sheet that hangs from its top edge, one metre each way before scaling.
export const cloth = new PlaneGeometry(1, 1, 7, 8).translate(0, -.5, 0)
Object.assign(cloth.userData, {smoothFinish: true, workshop: 8, sway: 2})
// A swallow-tailed pennant that flies along x from its pole.
export const streamer = (() => {
  const g = new PlaneGeometry(1, 1, 14, 2).translate(.5, 0, 0), p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i)
    p.setXYZ(i, x === 1 && y === 0 ? .8 : x, y * (1 - .62 * x), 0)
  }
  Object.assign(g.userData, {smoothFinish: true, workshop: 8, sway: 4})
  return g
})()
// Triangular bunting, pegged at its two upper corners.
export const bunting = (() => {
  const g = new BufferGeometry(), position = []
  const at = (i, j, n = 4) => [(i / n - .5) * (1 - j / n), -j / n, .21 * (j / n) ** 2]
  for (let j = 0; j < 4; j++) for (const [a, b, c] of [[[0, j], [0, j + 1], [4, j]], [[4, j], [0, j + 1], [4, j + 1]]])
    position.push(...at(...a), ...at(...b), ...at(...c))
  g.setAttribute('position', new Float32BufferAttribute(position, 3))
  g.setAttribute('uv', new Float32BufferAttribute(new Float32Array(position.length / 3 * 2), 2))
  g.computeVertexNormals()
  Object.assign(g.userData, {smoothFinish: true, workshop: 8, sway: 2})
  return g
})()
