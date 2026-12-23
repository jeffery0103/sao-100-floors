// 全場景共用材質：MeshStandardMaterial + 材質表。色票與紋理規則照 Blender 版 scripts/f087_materials.py。
// 頂點帶有 Cycles 烘好的三種間接光（天光可見度、日照反彈、燈火），地面改讀由上往下的光照圖。
// MIT. ai_assisted: true, human_reviewed: false
import * as THREE from 'three';
import { LAYER as L } from './textures.js';

export const SUN_COLOR = [1, .945, .87], SUN_POWER = 5.6;
export const SKY_UP = [.0338, .0753, .1871], SKY_SIDE = [.1088, .1843, .3847];   // 由天空全景積分而得（輻照度 / π）
const lin = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };

// 種類：0 共用 PBR、1 鋼板地表、2 層疊斷面、3 聖殿折板、4 單色、5 布、6 窗、7 發光、8 外緣鋼骨
const T = { pbr: 0, steel: 1, strata: 2, petal: 3, simple: 4, cloth: 5, glass: 6, glow: 7, anchor: 8 };
const m = (type, a, b, metal, rough, o = {}) => ({ type: T[type], a, b, metal, rough, layer: 0, tile: 1, nrm: 1, grime: 0, tintf: 0, val: 1, sat: 1, rvar: 0, ao: 0, em: 0, ...o });
const pbr = (layer, tile, tint, tintf, sat, val, metal, rough, nrm, grime, o) => m('pbr', tint, tint, metal, rough, { layer: L[layer], tile, tintf, sat, val, nrm, grime, rvar: .25, ...o });
const TABLE = {
  steel_plate: m('steel', '#8D93A0', '#D3D6DC', .42, .30),
  steel_mesa: m('steel', '#8D93A0', '#D3D6DC', .42, .30, { sat: 1 }),
  steel_court: m('steel', '#8D93A0', '#D3D6DC', .42, .30, { sat: 2 }),
  strata: m('strata', '#4A505C', '#A9AEB9', .45, .56, { nrm: 1 }),
  hull: m('strata', '#2B303A', '#6C7381', .75, .56, { nrm: .8 }),
  petal_wall: m('strata', '#7C8290', '#C6CAD2', .5, .56, { nrm: .7 }),
  petal: m('petal', '#B3B8C2', '#E6E4DD', .46, .36),
  petal_in: m('petal', '#8A919F', '#BEC2CB', .46, .36),
  petal_edge: m('simple', '#D9DBE0', '#D9DBE0', .85, .26, { rvar: .10 }),
  steel_edge: m('simple', '#B1B6C0', '#B1B6C0', .60, .40, { rvar: .22 }),
  steel_dark: m('simple', '#565D6B', '#565D6B', .80, .42, { rvar: .25 }),
  brass: m('simple', '#C39A5C', '#C39A5C', 1, .30, { rvar: .22 }),
  iron: m('simple', '#24272E', '#24272E', .85, .48, { rvar: .15 }),
  lead: m('simple', '#4A4F5A', '#4A4F5A', .6, .5, { rvar: .2 }),
  rock: m('simple', '#8B909B', '#8B909B', .35, .60, { rvar: .30, nrm: 1.6 }),
  road_slab: m('simple', '#BBBFC8', '#BBBFC8', .42, .44, { rvar: .30 }),
  silver_thread: m('simple', '#D7D9DE', '#D7D9DE', .75, .35, { rvar: .1 }),
  produce_a: m('simple', '#9A3B2A', '#9A3B2A', 0, .5, { rvar: .3 }),
  produce_b: m('simple', '#B98A3A', '#B98A3A', 0, .55, { rvar: .3 }),
  produce_c: m('simple', '#5E6E3C', '#5E6E3C', 0, .6, { rvar: .3 }),
  paving: pbr('cobble', 2.6, '#B4B3B1', .72, .35, 1.12, .05, .85, 1, .35),
  wall_stone: pbr('castle_stone', 2.7, '#D6CDBE', .78, .55, 1.75, 0, 1, 1.15, .45, { ao: 1 }),
  wall_dark: pbr('castle_stone', 2.4, '#A5A2A0', .78, .4, 1.35, 0, 1, 1.15, .5, { ao: 1 }),
  trim_stone: pbr('castle_stone', 6, '#DDD6C9', .82, .4, 1.75, 0, .95, .35, .35),
  plaster: pbr('plaster', 3, '#D3CBBB', .55, .6, .92, 0, 1, 1, .5, { ao: 1 }),
  slate: pbr('roof', 1.4, '#8593AB', .96, .25, 1.55, .12, .75, .45, .35, { rvar: .75 }),
  oak: pbr('oak_wood', 1.6, '#6A4A33', .35, .85, 1.25, 0, 1, .9, .3, { em: 1 }),
  ruin_stone: pbr('castle_stone', 6.2, '#BDBEC2', .85, .45, 1.22, .12, .95, 1.25, .85, { ao: 1 }),
  ruin_floor: pbr('cobble', 3.4, '#B9BCC4', .85, .3, 1.35, .12, .85, 1, .5),
  banner_red: m('cloth', '#7E1F26', '#7E1F26', 0, .82, { em: 1 }),
  cloth_cream: m('cloth', '#CFC5B0', '#CFC5B0', 0, .82),
  cloth_red: m('cloth', '#8A2C2C', '#CFC5B0', 0, .82, { sat: 2 }),
  cloth_blue: m('cloth', '#33415F', '#CFC5B0', 0, .82, { sat: 2 }),
  glass_lit: m('glass', '#1D222B', '#FFAE58', 0, .14, { em: 2.3 }),
  glass_dark: m('glass', '#1D222B', '#FFB463', 0, .12, { em: .12 }),
  lamp: m('glow', '#14161A', '#FFB862', 0, .4, { em: 9 }),
  sanctum_glow: m('glow', '#14161A', '#FFA648', 0, .4, { em: 5.0 }),
  anchor_dark: m('anchor', '#4A505D', '#5B4A41', .8, .45),
  anchor_plate: m('anchor', '#6E7482', '#5B4A41', .75, .48),
  anchor_edge: m('anchor', '#A4A9B5', '#5B4A41', .7, .4)
};

function tableTexture(names) {
  const n = names.length, d = new Float32Array(n * 4 * 4);
  names.forEach((k, i) => {
    const t = TABLE[k];
    if (!t) throw new Error(`material table: ${k}`);
    [...lin(t.a), t.type, ...lin(t.b), t.metal, t.rough, t.layer, 1 / t.tile, t.nrm, t.grime, t.tintf, t.val, t.sat].forEach((x, j) => { d[Math.floor(j / 4) * n * 4 + i * 4 + (j % 4)] = x; });
  });
  // 第五列：rvar, ao, em
  const e = new Float32Array(n * 5 * 4);
  e.set(d);
  names.forEach((k, i) => { const t = TABLE[k]; e.set([t.rvar, t.ao, t.em, 0], n * 16 + i * 4); });
  const tx = new THREE.DataTexture(e, n, 5, THREE.RGBAFormat, THREE.FloatType);
  tx.minFilter = tx.magFilter = THREE.NearestFilter;
  tx.needsUpdate = true;
  return tx;
}

const VERT_PARS = /* glsl */`
attribute vec4 _mat;
flat varying int vMat;
flat varying float vRnd;
flat varying float vGround;
varying vec3 vW;
varying vec3 vNw;
varying vec2 vT;
varying vec3 vBake;
uniform float uTime;
uniform float uWind;
`;
const VERT_BEGIN = /* glsl */`
  vec3 transformed = vec3( position );
  mat4 f87M = modelMatrix;
  float f87Seed = _mat.y / 255.;
  #ifdef USE_INSTANCING
    f87M = modelMatrix * instanceMatrix;
    f87Seed = fract( f87Seed + dot( floor( instanceMatrix[ 3 ].xz ), vec2( .137, .311 ) ) );
  #endif
  int f87Id = int( _mat.x + .5 );
  vec2 f87Uv = uv * F87_UV;
  if ( f87Id == F87_BANNER ) {                                    // 旗面：越往下擺動越大
    float w = clamp( f87Uv.y * .42, 0., 1. ), ph = uTime * 1.9 + f87Seed * 40.;
    vec3 mv = normal * ( ( int( _mat.z + .5 ) & 4 ) == 4 ? 1. : - 1. ) * ( sin( ph - f87Uv.y * 2.6 + f87Uv.x * 1.4 ) * .14 + sin( ph * .63 + 1.3 ) * .08 + .22 ) * w * uWind;   // 只往離開旗桿的一側擺
    transformed += mv / max( length( f87M[ 0 ].xyz ), 1e-6 );
  }
`;
const VERT_WORLD = /* glsl */`
  vec4 f87W = f87M * vec4( transformed, 1. );
  vW = f87W.xyz;
  vec3 f87N = normalize( mat3( f87M ) * normal );
  vNw = f87N;
  int f87Flag = int( _mat.z + .5 );
  if ( ( f87Flag & 1 ) == 1 ) {                                   // 平面投影 UV，單位公尺
    if ( abs( f87N.y ) > .9 ) f87Uv = vec2( vW.x, - vW.z );
    else f87Uv = vec2( dot( vW, normalize( cross( vec3( 0., 1., 0. ), f87N ) ) ), vW.y );
  }
  vT = f87Uv;
  vMat = f87Id;
  vRnd = f87Seed;
  vGround = float( ( f87Flag & 2 ) >> 1 );
  vBake = color.rgb;
`;
// 天空貼圖在高仰角偏深，提亮並略降飽和，接近各視角算圖的天色
export const SKY_LIFT = /* glsl */`
vec3 f87Lift( vec3 c, float y ) {
  float k = smoothstep( .14, .62, y );
  return mix( c, mix( c, vec3( dot( c, vec3( .2126, .7152, .0722 ) ) ), .10 ) * 1.75 + vec3( .020, .028, .034 ), k );
}`;
const FRAG_PARS = /* glsl */`
flat varying int vMat;
flat varying float vRnd;
flat varying float vGround;
varying vec3 vW;
varying vec3 vNw;
varying vec2 vT;
varying vec3 vBake;
uniform highp sampler2DArray tC;
uniform highp sampler2DArray tN;
uniform highp sampler2D tMat;
uniform sampler2D tFloor;
uniform sampler2D tTown;
uniform sampler2D tSky;
uniform vec3 uSunDir;
uniform vec3 uSunE;
uniform float uTime;
#ifdef F87_FAR
  uniform highp sampler2DShadow tFar;
  uniform mat4 uFar;
#endif
vec3 f87Lin( vec3 c ) { return pow( c, vec3( 2.2 ) ); }
${SKY_LIFT}
vec3 f87Sky( vec3 d, float lod ) {
  vec2 e = vec2( atan( d.x, - d.z ) * .15915494 + .5, asin( clamp( d.y, -1., 1. ) ) * .31830989 + .5 );
  return f87Lift( pow( textureLod( tSky, e, lod ).rgb, vec3( 2.2 ) ) * 2., d.y );
}
float f87Line( float d, float a, float b ) {                      // 以公尺計的線寬，遠處自動淡化避免閃爍
  float w = max( fwidth( d ), 1e-5 );
  return ( 1. - smoothstep( a, max( b, a + w * 1.4 ), d ) ) * min( 1., ( a + b ) / ( w * 1.6 ) );
}
float f87FarShadow( vec3 p, vec3 n ) {
  #ifdef F87_FAR
    vec3 q = ( uFar * vec4( p + n * .55, 1. ) ).xyz;
    if ( any( lessThan( q, vec3( 0. ) ) ) || any( greaterThan( q, vec3( 1. ) ) ) ) return 1.;
    vec2 px = 1. / vec2( textureSize( tFar, 0 ) );
    #ifdef F87_LITE
      return texture( tFar, q );
    #endif
    float s = 0.;
    s += texture( tFar, vec3( q.xy + px * vec2( -.6, -.4 ), q.z ) );
    s += texture( tFar, vec3( q.xy + px * vec2( .4, -.6 ), q.z ) );
    s += texture( tFar, vec3( q.xy + px * vec2( .6, .4 ), q.z ) );
    s += texture( tFar, vec3( q.xy + px * vec2( -.4, .6 ), q.z ) );
    return s * .25;
  #else
    return 1.;
  #endif
}
vec3 f87Nw, f87Glow, f87Bake, f87Through;
float f87Rough, f87Metal;
`;
const SHADOW_FN = /* glsl */`
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  #define F87_SHADOW( map, size, k, bias, rad, coord ) f87Sun( getShadow( map, size, k, bias, rad, coord ), coord )
#endif
float f87Sun( float s, vec4 c ) {
  vec2 e = abs( c.xy / c.w * 2. - 1. );
  float k = smoothstep( .80, .97, max( e.x, e.y ) );
  if ( k <= 0. ) return s;
  return mix( s, f87FarShadow( vW, normalize( vNw ) ), k );
}
`;
const FRAG_SURFACE = /* glsl */`
  vec4 m0 = texelFetch( tMat, ivec2( vMat, 0 ), 0 ), m1 = texelFetch( tMat, ivec2( vMat, 1 ), 0 ), m2 = texelFetch( tMat, ivec2( vMat, 2 ), 0 );
  vec4 m3 = texelFetch( tMat, ivec2( vMat, 3 ), 0 ), m4 = texelFetch( tMat, ivec2( vMat, 4 ), 0 );
  int kind = int( m0.w + .5 );
  f87Nw = normalize( vNw );
  f87Glow = vec3( 0. ); f87Through = vec3( 0. );
  f87Bake = vBake;
  if ( vGround > .5 ) {
    vec2 a = vec2( vW.x + 852., - vW.z + 852. ) / 1704.;
    f87Bake = texture2D( tFloor, a ).rgb;
    vec2 b = vec2( vW.x + 236., - vW.z + 836. ) / 300., e = min( b, 1. - b );
    float k = smoothstep( 0., .03, min( e.x, e.y ) );
    if ( k > 0. ) f87Bake = mix( f87Bake, texture2D( tTown, b ).rgb, k );
  }
  f87Bake = f87Bake * f87Bake * vec3( 1., .5, 6. );
  vec3 col = m0.rgb;
  f87Rough = m2.x; f87Metal = m1.w;
  float nk = m2.w;
  vec2 nt = vec2( 0. );
  float viewD = length( vViewPosition );
  float nearK = 1. - smoothstep( 14., 46., viewD );                // 近看細節只在近處取樣
  if ( kind == 0 ) {
    vec2 u = vT * m2.z;
    if ( m4.z > .5 ) u = vec2( u.y, - u.x );
    vec4 t1 = texture( tC, vec3( u, m2.y ) );
    vec2 u2 = mat2( .7987, .6018, -.6018, .7987 ) * u * .37 + vec2( .31, .17 );
    vec3 c = f87Lin( t1.rgb );
    #ifndef F87_LITE
      c = mix( c, f87Lin( texture( tC, vec3( u2, m2.y ) ).rgb ), .28 );
    #endif
    float lum0 = dot( c, vec3( .2126, .7152, .0722 ) );
    c = max( mix( vec3( lum0 ), c, m3.w ), 0. ) * m3.z;
    float lum = dot( c, vec3( .2126, .7152, .0722 ) );
    c = mix( c, m0.rgb * lum * 2.2, m3.y );
    vec3 g0 = texture( tC, vec3( vT / 11. + vRnd * .3, F87_STRATA ) ).rgb;
    float g = smoothstep( .3, .95, g0.g * .75 + g0.b * .45 ) * m3.x;
    if ( m4.y > .5 ) g = max( g, ( 1. - smoothstep( .2, 1.5, vW.y + g0.r * 1.2 - .5 ) ) * .5 );
    c = mix( c, vec3( .0168, .0185, .0242 ), g );
    c *= 1. - m4.x * .5 + vRnd * m4.x;
    col = c;
    f87Rough = clamp( t1.a * m2.x + g * .1, .05, 1. );
    nt = texture( tN, vec3( u, m2.y ) ).rg * 2. - 1.;
    if ( m4.z > .5 ) nt = vec2( - nt.y, nt.x );
  } else if ( kind == 1 ) {
    bool mesa = m3.w < 1.5 && vW.z > 480.;
    vec2 q = vW.xz - ( mesa ? vec2( 42., 572. ) : vec2( 0., -110. ) );
    float rad = length( q ), ang = atan( - q.y, q.x );
    float ra = floor( vRnd * 6. ) * 1.0472, cs = cos( ra ), sn = sin( ra );
    mat2 R = mat2( cs, sn, - sn, cs );
    vec2 u = R * vec2( vW.x, - vW.z ) / 48. + vRnd * vec2( 7.3, 3.1 );
    vec3 s = texture( tC, vec3( u, F87_STEEL ) ).rgb;
    vec3 b = texture( tC, vec3( vec2( vW.x, - vW.z ) / 310. + .37, F87_STRATA ) ).rgb;
    float st = mesa ? 9. : 17.;
    float rr = abs( fract( rad / st + vRnd * 3.7 ) - .5 ) * st;
    float ring = f87Line( rr, .13, .26 );
    float na = mesa ? 28. : 120.;
    float ad = abs( fract( ang * na / 6.2831853 + vRnd * 5.3 ) - .5 ) * rad * 6.2831853 / na;
    float radl = f87Line( ad, .07, .17 );
    float pat = m3.w > 1.5 || mesa ? 1. : smoothstep( .42, .62, b.r );
    float geo = max( ring, radl ) * pat;
    float groove = max( s.r, geo );
    vec3 d = texture( tC, vec3( vec2( vW.x, - vW.z ) / 3., F87_DETAIL ) ).rgb;
    float wear = s.g;
    col = mix( m0.rgb, m1.rgb, clamp( vRnd * .75 + b.g * .2, 0., 1. ) );
    col = mix( col, vec3( .1274, .1470, .1912 ), wear * .55 );
    col = mix( col, vec3( .7913, .7758, .7305 ), smoothstep( .45, .8, s.b * .5 + d.r * .5 ) * .22 );
    col *= .90 + .20 * d.g;
    col = mix( col, vec3( .0144, .0176, .0252 ), groove * .9 );
    float near = m3.w > 1.5 ? .8 : mesa ? mix( .9, .10, smoothstep( 14., 60., rad ) ) : mix( .9, .10, smoothstep( 120., 175., rad ) );
    float gold = max( geo, s.r ) * smoothstep( .45, .62, b.r * .6 + b.g * .4 ) * near;
    col = mix( col, m1.rgb * 0. + vec3( .5457, .3231, .1070 ), gold );
    f87Metal = max( mix( .42, .78, wear ), gold );
    f87Rough = clamp( mix( .30, .52, s.b ) + ( d.r - .5 ) * .30 + d.b * .10 + groove * .25, .08, 1. );
    vec2 n1 = texture( tN, vec3( u, F87_STEEL ) ).rg * 2. - 1.;
    nt = vec2( n1.x * cs + n1.y * sn, - n1.x * sn + n1.y * cs ) * 1.3;
    #ifndef F87_LITE
      if ( nearK > 0. ) nt += ( texture( tN, vec3( vec2( vW.x, - vW.z ) / 3., F87_DETAIL ) ).rg * 2. - 1. ) * 1.1 * nearK;
    #endif
  } else if ( kind == 2 ) {
    vec2 u = vT / vec2( 78., 27. ) + vRnd * vec2( 5.7, .13 ), v = vT / vec2( 23., 6.4 ) + vRnd * 3.1;
    vec3 s = texture( tC, vec3( u, F87_STRATA ) ).rgb;
    vec3 s2 = texture( tC, vec3( v, F87_STRATA ) ).rgb;
    float f = clamp( s.r * .72 + s2.r * .24 + vRnd * .26 - .12, 0., 1. );
    col = mix( m0.rgb, m1.rgb, smoothstep( .15, .85, f ) );
    col = mix( col, vec3( .0252, .0307, .0437 ), s.g * .5 );
    col = mix( col, vec3( .0168, .0194, .0273 ), ( s.b * .75 + s2.b * .25 ) * .40 );
    col = mix( col, vec3( .0075, .0086, .0110 ), ( 1. - smoothstep( .03, .12, vRnd ) ) * .85 );
    f87Metal = m1.w - .2 + s.g * .35;
    col *= .66;
    f87Rough = .46 + s2.r * .24;
    nt = ( texture( tN, vec3( v, F87_STRATA ) ).rg * 2. - 1. ) * .8;
    #ifndef F87_LITE
      nt = nt * .7 + ( texture( tN, vec3( u, F87_STRATA ) ).rg * 2. - 1. ) * 1.1;
    #endif
  } else if ( kind == 3 ) {
    vec2 u = vT / 44. + vRnd * vec2( 7.7, 3.9 );
    vec3 s = texture( tC, vec3( u, F87_PETAL ) ).rgb;
    vec3 b = texture( tC, vec3( vT / 37. + vRnd, F87_STRATA ) ).rgb;
    vec3 d = texture( tC, vec3( vT / 3., F87_DETAIL ) ).rgb;
    col = mix( m0.rgb, m1.rgb, s.g );
    col = mix( col, vec3( .2086, .2346, .2961 ), b.g * .32 );
    col *= .92 + .16 * d.g;
    col = mix( col, vec3( .0423, .0497, .0704 ), s.r * .62 );
    col = mix( col, vec3( .6308, .3763, .1221 ), s.b );
    f87Metal = max( mix( .30, .62, s.g ), s.b );
    f87Rough = clamp( mix( .28, .46, s.g ) + ( d.r - .5 ) * .22, .08, 1. );
    nt = ( texture( tN, vec3( u, F87_PETAL ) ).rg * 2. - 1. ) * 1.3;
    #ifndef F87_LITE
      if ( nearK > 0. ) nt += ( texture( tN, vec3( vT / 3., F87_DETAIL ) ).rg * 2. - 1. ) * .8 * nearK;
    #endif
  } else if ( kind == 4 || kind == 8 ) {
    vec3 s = texture( tC, vec3( vT / 7. + vRnd, F87_STRATA ) ).rgb;
    vec3 d = texture( tC, vec3( vT / 1.6 + vRnd, F87_DETAIL ) ).rgb;
    col = kind == 8 ? mix( m0.rgb, m1.rgb, smoothstep( .1, 1., s.g * .6 + d.b * .4 ) * .55 ) : mix( m0.rgb, m0.rgb * .45, clamp( s.g * m4.x * 2., 0., 1. ) );
    col *= .92 + .16 * d.r;
    f87Rough = clamp( m2.x + ( d.r - .5 ) * .35, .06, 1. );
    nt = ( texture( tN, vec3( vT / 7. + vRnd, F87_STRATA ) ).rg * 2. - 1. ) * .35 * nk + ( texture( tN, vec3( vT / 1.6 + vRnd, F87_DETAIL ) ).rg * 2. - 1. ) * .6 * nearK * nk;
  } else if ( kind == 5 ) {
    vec3 s = texture( tC, vec3( vT / 5. + vRnd, F87_STRATA ) ).rgb;
    if ( m3.w > 1.5 ) col = mix( m0.rgb, m1.rgb, smoothstep( -.02, .02, abs( fract( vT.x * 1.55 ) - .5 ) - .25 ) );
    if ( m4.z > .5 ) {                                             // 八芒折星紋章與銀邊（原創圖樣）
      vec2 p = vec2( vT.x, vT.y - 1.05 );
      float a = atan( p.x, p.y ), r = length( p );
      float seg = abs( mod( a + .3927, .7854 ) - .3927 );
      float odd = step( 1., mod( floor( ( a + .3927 ) / .7854 ), 2. ) );
      float star = r * ( cos( seg ) + sin( seg ) * ( 2.1 + odd * .9 ) );
      float w = fwidth( star ) + .004;
      float e = 1. - smoothstep( .33 - w, .33 + w, star );
      e *= 1. - .55 * smoothstep( - w, w, sin( a * 8. ) * r );
      e = max( e, 1. - smoothstep( .008, .016 + fwidth( r ), abs( r - .36 ) ) );
      float bd = 1. - smoothstep( .010, .018 + fwidth( vT.x ), abs( abs( vT.x ) - .43 ) );
      col = mix( col, vec3( .60, .62, .66 ), clamp( max( e, bd * step( .06, vT.y ) ), 0., 1. ) * .85 );
    }
    col = mix( col, vec3( .0232, .0176, .0160 ), smoothstep( .35, .9, s.g ) * .28 );
    f87Through = col * .28;
  } else if ( kind == 6 ) {
    vec2 g = vT, e = min( g, 1. - g );
    float w = .035;
    float fr = max( 1. - smoothstep( w, w + .02, e.x ), 1. - smoothstep( w, w + .015, e.y ) );
    fr = max( fr, max( 1. - smoothstep( .018, .034, abs( g.x - .5 ) ), 1. - smoothstep( .014, .027, abs( g.y - .56 ) ) ) );
    vec2 q = abs( fract( vec2( g.x * 3. + g.y * 4., g.x * 3. - g.y * 4. ) ) - .5 );
    float lead = ( 1. - smoothstep( .025, .06 + fwidth( g.x ) * 3., min( q.x, q.y ) ) ) * .55 * nearK;
    float blot = texture( tC, vec3( g * .11 + vRnd * 3., F87_STRATA ) ).r;
    col = mix( m0.rgb, vec3( .035, .024, .016 ), fr );
    float k = m4.z * mix( .45, 1.35, blot ) * ( .45 + 1.1 * vRnd ) * ( 1. - .35 * e.y );
    f87Glow = m1.rgb * k * ( 1. - fr ) * ( 1. - lead );
    f87Rough = mix( .12, .7, fr );
    nt = ( texture( tN, vec3( g * .3 + vRnd, F87_STRATA ) ).rg * 2. - 1. ) * .3;
  } else {
    f87Glow = m1.rgb * m4.z;
  }
  // 以螢幕導數求切線座標，直接在世界座標做法線擾動
  if ( dot( nt, nt ) > 1e-6 ) {
    vec3 p1 = dFdx( vW ), p2 = dFdy( vW );
    vec2 t1 = dFdx( vT ), t2 = dFdy( vT );
    vec3 q1 = cross( p2, f87Nw ), q2 = cross( f87Nw, p1 );
    vec3 tt = q1 * t1.x + q2 * t2.x, bb = q1 * t1.y + q2 * t2.y;
    float dd = max( dot( tt, tt ), dot( bb, bb ) );
    if ( dd > 0. ) { float iv = inversesqrt( dd ); f87Nw = normalize( f87Nw + ( tt * nt.x + bb * nt.y ) * iv * nk ); }
  }
  diffuseColor.rgb = col;
`;
const FRAG_LIGHT_END = /* glsl */`
  {
    float up = f87Nw.y * .5 + .5;
    vec3 amb = mix( vec3( ${SKY_SIDE.join(',')} ), vec3( ${SKY_UP.join(',')} ) * 1.35, up * up );
    irradiance = 3.14159265 * ( amb * f87Bake.x + vec3( 1., .52, .20 ) * f87Bake.z ) + uSunE * f87Bake.y;
    iblIrradiance = vec3( 0. );
    float vis = clamp( f87Bake.x * 1.25 + f87Bake.y, 0., 1. );
    float nv = saturate( dot( geometryNormal, geometryViewDir ) );
    radiance *= clamp( pow( nv + vis, exp2( -16. * material.roughness - 1. ) ) - 1. + vis, 0., 1. );
    radiance += vec3( 1., .52, .20 ) * f87Bake.z * .5;
  }
`;
const FRAG_OUT = /* glsl */`
  if ( dot( f87Through, f87Through ) > 0. ) outgoingLight += f87Through * uSunE * .3183 * max( - dot( normalize( vNw ), uSunDir ), 0. ) * f87FarShadow( vW, uSunDir );
  outgoingLight += f87Glow;
  {
    vec3 vd = vW - cameraPosition;
    float dl = length( vd );
    vd /= dl;
    if ( kind == 8 ) outgoingLight = mix( outgoingLight, f87Sky( vd, 0. ), smoothstep( 160., 640., dl ) );
    // 遠處薄霧取同方向地平線的天空色；谷底另加一層冷霧
    float hz = .34 * clamp( ( dl - 220. ) / 1700., 0., 1. );
    outgoingLight = mix( outgoingLight, vec3( .36, .49, .74 ), hz );
    float low = ( 1. - smoothstep( -86., -14., vW.y ) ) * ( 1. - exp( - dl / 150. ) );
    outgoingLight = mix( outgoingLight, vec3( .115, .165, .26 ), low * .55 );
  }
`;

export function createWorldMaterial(names, tex) {
  const id = (k) => names.indexOf(k);
  const uniforms = {
    tC: { value: tex.arrays.color.texture }, tN: { value: tex.arrays.normal.texture }, tMat: { value: tableTexture(names) },
    tFloor: { value: tex.floor }, tTown: { value: tex.town }, tSky: { value: tex.sky },
    uSunDir: { value: new THREE.Vector3() }, uSunE: { value: new THREE.Vector3(...SUN_COLOR).multiplyScalar(SUN_POWER) },
    uTime: { value: 0 }, uWind: { value: 1 }, tFar: { value: null }, uFar: { value: new THREE.Matrix4() }
  };
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 1, vertexColors: false });
  material.shadowSide = THREE.FrontSide;
  material.defines = {
    ...material.defines, F87_UV: '.00390625', F87_BANNER: id('banner_red'),
    F87_STEEL: `${L.steel}.`, F87_STRATA: `${L.strata}.`, F87_PETAL: `${L.petal}.`, F87_DETAIL: `${L.detail}.`
  };
  const need = (src, a, b) => { if (!src.includes(a)) throw new Error(`three.js shader changed: ${a}`); return src.replace(a, () => b); };
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = need(s.vertexShader, '#include <common>', `#include <common>\nattribute vec4 color;\n${VERT_PARS}`);
    s.vertexShader = need(s.vertexShader, '#include <begin_vertex>', VERT_BEGIN);
    s.vertexShader = need(s.vertexShader, '#include <project_vertex>', `#include <project_vertex>\n${VERT_WORLD}`);
    let f = s.fragmentShader;
    f = need(f, '#include <common>', `#include <common>\n${FRAG_PARS}`);
    f = need(f, '#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>\n${SHADOW_FN}`);
    f = need(f, '#include <map_fragment>', FRAG_SURFACE);
    f = need(f, '#include <roughnessmap_fragment>', 'float roughnessFactor = f87Rough;');
    f = need(f, '#include <metalnessmap_fragment>', 'float metalnessFactor = clamp( f87Metal, 0., 1. );');
    f = need(f, '#include <normal_fragment_maps>', 'normal = normalize( ( viewMatrix * vec4( f87Nw, 0. ) ).xyz );');
    const begin = THREE.ShaderChunk.lights_fragment_begin;
    f = need(f, '#include <lights_fragment_begin>', need(begin, 'getShadow( directionalShadowMap[ i ]', 'F87_SHADOW( directionalShadowMap[ i ]'));
    f = need(f, '#include <lights_fragment_end>', `${FRAG_LIGHT_END}\n#include <lights_fragment_end>`);
    f = need(f, '#include <opaque_fragment>', `${FRAG_OUT}\n#include <opaque_fragment>`);
    s.fragmentShader = f;
  };
  if (tex.lite) material.defines.F87_LITE = '';
  material.customProgramCacheKey = () => `f087-world-${material.defines.F87_FAR ?? 0}`;
  return { material, uniforms };
}
