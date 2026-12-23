// 色調與後製：AgX 高對比曲線（對齊 Blender 版的檢視轉換）、HalfFloat 場景緩衝與輕量光暈。
// MIT. ai_assisted: true, human_reviewed: false
import * as THREE from 'three';

const AGX = /* glsl */`
vec3 CustomToneMapping( vec3 color ) {
  const mat3 IN = mat3( vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ), vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ), vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 ) );
  const mat3 OUT = mat3( vec3( 1.1271005818144368, -0.1413297634984383, -0.14132976349843826 ), vec3( -0.11060664309660323, 1.157823702216272, -0.11060664309660294 ), vec3( -0.016493938717834573, -0.016493938717834257, 1.2519364065950405 ) );
  color = LINEAR_SRGB_TO_LINEAR_REC2020 * ( color * toneMappingExposure );
  color = max( IN * color, 1e-10 );
  color = clamp( ( log2( color ) + 12.47393 ) / 16.5, 0., 1. );
  color = clamp( ( color - F87_PIVOT ) * F87_CONTRAST + F87_PIVOT, 0., 1. );
  vec3 x2 = color * color, x4 = x2 * x2;
  color = 15.5 * x4 * x2 - 40.14 * x4 * color + 31.96 * x4 - 6.868 * x2 * color + .4298 * x2 + .1191 * color - .00232;
  float l = dot( color, vec3( .2126, .7152, .0722 ) );
  color = OUT * ( l + F87_SAT * ( color - l ) );
  color = LINEAR_REC2020_TO_LINEAR_SRGB * pow( max( vec3( 0. ), color ), vec3( 2.2 ) );
  return clamp( color, 0., 1. );
}`;
export function installToneMapping({ contrast = 1.42, pivot = .655, sat = 1.01 } = {}) {
  const f = (x) => x.toFixed(4), k = 'vec3 CustomToneMapping( vec3 color ) { return color; }';
  const c = THREE.ShaderChunk.tonemapping_pars_fragment;
  if (c.includes(k)) THREE.ShaderChunk.tonemapping_pars_fragment = c.replace(k, AGX.replaceAll('F87_PIVOT', f(pivot)).replaceAll('F87_CONTRAST', f(contrast)).replaceAll('F87_SAT', f(sat)));
  return THREE.CustomToneMapping;
}

const VS = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4( position.xy, 0., 1. ); }';
export class Post {
  constructor(renderer, { msaa = 4 } = {}) {
    this.r = renderer;
    const o = { type: THREE.HalfFloatType, generateMipmaps: false };
    this.main = new THREE.WebGLRenderTarget(4, 4, { ...o, samples: msaa });
    this.mips = Array.from({ length: 5 }, () => new THREE.WebGLRenderTarget(4, 4, { ...o, depthBuffer: false }));
    this.scene = new THREE.Scene();
    this.cam = new THREE.Camera();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    const mk = (uniforms, fragmentShader, extra = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
    this.down = mk({ t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } }, `varying vec2 u; uniform sampler2D t; uniform vec2 px; uniform float first;
      vec3 s( vec2 o ) { vec3 c = min( texture2D( t, u + o * px ).rgb, vec3( 24. ) ); return first > .5 ? c * smoothstep( 1.05, 2.4, max( c.r, max( c.g, c.b ) ) ) : c; }
      void main(){ gl_FragColor = vec4( ( s( vec2( -1., -1. ) ) + s( vec2( 1., -1. ) ) + s( vec2( -1., 1. ) ) + s( vec2( 1., 1. ) ) ) * .25, 1. ); }`);
    this.upm = mk({ t: { value: null }, px: { value: new THREE.Vector2() } }, `varying vec2 u; uniform sampler2D t; uniform vec2 px;
      void main(){ vec3 c = texture2D( t, u ).rgb * 4.;
        c += ( texture2D( t, u + vec2( px.x, 0. ) ).rgb + texture2D( t, u - vec2( px.x, 0. ) ).rgb + texture2D( t, u + vec2( 0., px.y ) ).rgb + texture2D( t, u - vec2( 0., px.y ) ).rgb ) * 2.;
        c += texture2D( t, u + px ).rgb + texture2D( t, u - px ).rgb + texture2D( t, u + vec2( px.x, - px.y ) ).rgb + texture2D( t, u + vec2( - px.x, px.y ) ).rgb;
        gl_FragColor = vec4( c / 16. * .82, 1. ); }`, { blending: THREE.AdditiveBlending, transparent: true });
    this.out = mk({ t: { value: null }, b: { value: null }, k: { value: .30 }, dim: { value: 0 } }, `varying vec2 u; uniform sampler2D t, b; uniform float k, dim;
      void main(){ vec3 c = texture2D( t, u ).rgb + texture2D( b, u ).rgb * k; vec2 v = u - .5; c *= 1. - dot( v, v ) * .34;
        gl_FragColor = vec4( c * ( 1. - dim ), 1. );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb += ( fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ) - .5 ) / 255.;
      }`, { toneMapped: true });
  }

  setSize(w, h) {
    this.main.setSize(w, h);
    this.mips.forEach((m, i) => m.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))));
  }

  pass(mat, target) {
    this.quad.material = mat;
    this.r.setRenderTarget(target);
    this.r.render(this.scene, this.cam);
  }

  render(scene, camera) {
    const r = this.r, auto = r.autoClear;
    r.setRenderTarget(this.main);
    r.clear();
    r.render(scene, camera);
    r.autoClear = false;
    let src = this.main;
    this.mips.forEach((m, i) => {
      this.down.uniforms.t.value = src.texture;
      this.down.uniforms.px.value.set(.5 / src.width, .5 / src.height);
      this.down.uniforms.first.value = i ? 0 : 1;
      this.pass(this.down, m);
      src = m;
    });
    for (let i = this.mips.length - 1; i > 0; i--) {
      const s = this.mips[i];
      this.upm.uniforms.t.value = s.texture;
      this.upm.uniforms.px.value.set(1 / s.width, 1 / s.height);
      this.pass(this.upm, this.mips[i - 1]);
    }
    this.out.uniforms.t.value = this.main.texture;
    this.out.uniforms.b.value = this.mips[0].texture;
    this.pass(this.out, null);
    r.autoClear = auto;
  }

  dispose() {
    [this.main, ...this.mips].forEach((t) => t.dispose());
    [this.down, this.upm, this.out].forEach((m) => m.dispose());
    this.quad.geometry.dispose();
  }
}
