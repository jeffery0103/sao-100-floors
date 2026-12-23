/**
 * SAO 100 Floors — Floor 015 Linear 4× MSAA Depth Contact AO + Golden-Angle Bloom Pipeline
 * Modeled directly after Floor 041's lightweight 3-pass film composite architecture:
 *   Pass 1: Single geometry pass into 4× MSAA HalfFloat render target + DepthTexture
 *   Pass 2: 1/4-resolution 4-tap highlight extraction into linear light buffer
 *   Pass 3: 14-tap golden-angle spiral Contact AO (IGN jitter + depth-slope normal reconstruction)
 *           + 10-tap golden-angle soft Bloom (highlight-protected against salt-flat washout)
 *           + soft HDR shoulder rolloff + sRGB gamma + Hermite S-curve + air-blue shadow lift + vignette
 *
 * Strictly native Three.js r170 + WebGL 2 + raw GLSL (zero EffectComposer overhead, zero double scene pass).
 */

import * as THREE from 'three';

export const BLOOM_LAYER = 1;

export function createFloor15PostPipeline(renderer, scene, camera) {
  if (!renderer.capabilities.isWebGL2) return null;

  const samples = 0; // Avoid MSAA + DepthTexture incomplete FBO issues on mobile/Safari/ANGLE WebGL2 drivers
  const supportsFloatRt = !!(
    renderer.extensions.has('EXT_color_buffer_float') ||
    renderer.extensions.has('EXT_color_buffer_half_float')
  );
  const rtType = supportsFloatRt ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const surface = new THREE.WebGLRenderTarget(2, 2, {
    type: rtType,
    samples,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter
  });
  surface.depthTexture = new THREE.DepthTexture(2, 2, THREE.UnsignedIntType);

  let broken = false;
  let needsFboCheck = true;

  const light = new THREE.WebGLRenderTarget(2, 2, {
    type: rtType,
    depthBuffer: false,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter
  });

  const texel = { value: new THREE.Vector2(1 / 1280, 1 / 720) };
  const stretch = { value: new THREE.Vector2(1, 1) };
  const frustum = { value: new THREE.Vector2(camera.near, camera.far) };
  const uDusk = { value: 0.0 };
  const uMoodTint = { value: new THREE.Vector3(1.016, 1.0, 0.976) };
  const uAirLift = { value: new THREE.Vector3(0.018, 0.026, 0.056) };
  const uBloomStrength = { value: 0.165 };
  const uVignette = { value: 0.34 };
  const uDangerPulse = { value: 0.0 };

  const orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.PlaneGeometry(2, 2);
  const vertexShader = /* glsl */ `
    varying vec2 coord;
    void main() {
      coord = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `;

  function makePass(fragmentShader, uniforms) {
    const mat = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms,
      depthTest: false,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(quad, mat);
    mesh.frustumCulled = false;
    const passScene = new THREE.Scene();
    passScene.add(mesh);
    return { passScene, mat };
  }

  // Pass 2: 1/4-res highlight extractor (catches HDR lantern/resonance glows + sunlit rims)
  const bloomPassObj = makePass(
    /* glsl */ `
      varying vec2 coord;
      uniform sampler2D picture;
      uniform vec2 texel;
      void main() {
        vec3 acc = vec3(0.0);
        for (int i = 0; i < 4; i++) {
          vec2 p = vec2(float(i - (i / 2) * 2), float(i / 2)) * 2.0 - 1.0;
          vec3 c = max(texture2D(picture, coord + texel * p).rgb, vec3(0.0));
          float lum = dot(c, vec3(0.32, 0.52, 0.16));
          float w = smoothstep(0.56, 0.96, lum);
          // Cap extreme HDR emissives so bloom stays velvety rather than harsh
          vec3 softC = c / (1.0 + c * 0.28);
          acc += softC * w;
        }
        gl_FragColor = vec4(acc * 0.25, 1.0);
      }
    `,
    { picture: { value: surface.texture }, texel }
  );

  // Pass 3: Depth-reconstructed 14-tap Contact AO + 10-tap golden-angle soft Bloom + film color curve
  const compositePassObj = makePass(
    /* glsl */ `
      varying vec2 coord;
      uniform sampler2D picture, depth, light;
      uniform vec2 texel, stretch, frustum;
      uniform float dusk;
      uniform vec3 uMoodTint, uAirLift;
      uniform float uBloomStrength, uVignette, uDangerPulse;

      float zAt(vec2 uv) {
        float d = texture2D(depth, uv).r;
        return frustum.x * frustum.y / (frustum.y + d * (frustum.x - frustum.y));
      }

      vec3 eye(vec2 uv) {
        return vec3((uv - 0.5) * stretch, -1.0) * zAt(uv);
      }

      vec3 slope(vec3 p, vec2 delta) {
        vec3 a = eye(coord + delta) - p;
        vec3 b = p - eye(coord - delta);
        return abs(a.z) < abs(b.z) ? a : b;
      }

      float contact() {
        vec3 p = eye(coord);
        if (-p.z > 108.0) return 1.0;
        vec3 n = normalize(cross(slope(p, vec2(texel.x, 0.0)), slope(p, vec2(0.0, texel.y))));
        float r = clamp(-p.z * 0.076, 0.24, 2.15);
        float occlusion = 0.0;
        float initial = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00583)))) * 3.0;
        vec2 dir = vec2(cos(initial), sin(initial));
        for (int i = 0; i < 14; i++) {
          float s = (float(i) + 1.0) / 14.0;
          vec2 xy = coord + dir * (0.057 + s * s * 0.943) * r / (-p.z * stretch);
          vec3 d = eye(xy) - p;
          float dist = max(0.00001, length(d));
          occlusion += max(0.0, dot(n, d) / dist - 0.108) * (1.0 - smoothstep(0.0, r, dist));
          dir = mat2(-0.73739, 0.67549, -0.67549, -0.73739) * dir;
        }
        return 1.0 - min(0.62, occlusion * 0.148) * (1.0 - smoothstep(52.0, 108.0, -p.z));
      }

      void main() {
        vec3 c = max(texture2D(picture, coord).rgb, vec3(0.0));

        // 10-tap golden-angle (2.39996 rad) spiral soft bloom
        vec3 glow = texture2D(light, coord).rgb * 2.0;
        for (int j = 0; j < 10; j++) {
          float a = float(j) * 2.39996;
          glow += texture2D(light, coord + vec2(cos(a), sin(a)) * texel * (4.0 + float(j) * 1.55)).rgb;
        }
        glow /= 12.0;

        // 14-tap depth-reconstructed cool crevice Contact AO
        float ao = contact();
        c *= mix(vec3(0.93, 0.96, 1.0), vec3(1.0), ao) * ao;

        // Soft highlight-protected additive glow (keeps salt flats & sunlit clouds crisp)
        vec3 cBounded = c / (1.0 + c * 0.34);
        c += glow * (uBloomStrength + 0.22 * dusk) * (1.0 - clamp(cBounded, 0.0, 1.0) * 0.78);

        // Gentle linear HDR shoulder compression before display encoding (preserves Floor 041 midtones)
        vec3 over = max(c - vec3(0.78), vec3(0.0));
        c = min(c, vec3(0.78)) + over / (1.0 + over * 1.25);

        // Linear -> sRGB gamma + anime-film Hermite S-curve contrast
        c = pow(max(vec3(0.0), c), vec3(0.45455));
        c = mix(c, c * c * (3.0 - 2.0 * c), 0.22);

        // Cool air-blue shadow lift + mood white-balance + subtle optical lens vignette
        c += uAirLift * (1.0 - c) * (1.0 - 0.52 * dusk);
        c *= uMoodTint;
        vec2 r = coord - 0.5;
        float r2 = dot(r, r);
        c *= (1.0 + uVignette * 0.095) - uVignette * r2;

        // SAO Critical HP (<20%) pulsing crimson heartbeat peripheral vignette
        if (uDangerPulse > 0.001) {
          float edge = smoothstep(0.10, 0.46, r2);
          c = mix(c, vec3(0.76, 0.06, 0.12), edge * uDangerPulse * 0.62);
        }

        gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
      }
    `,
    {
      picture: { value: surface.texture },
      depth: { value: surface.depthTexture },
      light: { value: light.texture },
      frustum,
      dusk: uDusk,
      texel,
      stretch,
      uMoodTint,
      uAirLift,
      uBloomStrength,
      uVignette,
      uDangerPulse
    }
  );

  const drawSize = new THREE.Vector2();

  function syncTargets() {
    renderer.getDrawingBufferSize(drawSize);
    const w = Math.max(2, Math.floor(drawSize.x));
    const h = Math.max(2, Math.floor(drawSize.y));
    if (surface.width !== w || surface.height !== h) {
      surface.setSize(w, h);
      light.setSize(Math.max(2, Math.ceil(w / 4)), Math.max(2, Math.ceil(h / 4)));
      texel.value.set(1 / w, 1 / h);
      needsFboCheck = true;
    }
    const p0 = camera.projectionMatrix.elements[0] || 1;
    const p5 = camera.projectionMatrix.elements[5] || 1;
    stretch.value.set(2 / p0, 2 / p5);
    frustum.value.set(camera.near, camera.far);
  }

  return {
    uDusk,
    uDangerPulse,
    setDangerPulse(v = 0) {
      uDangerPulse.value = Math.max(0, Math.min(1, v));
    },
    setMood(mood = 'afternoon') {
      if (mood === 'dusk') {
        uDusk.value = 1.0;
        uMoodTint.value.set(1.035, 0.985, 0.945);
        uAirLift.value.set(0.022, 0.016, 0.044);
        uBloomStrength.value = 0.19;
        uVignette.value = 0.38;
      } else if (mood === 'dawn') {
        uDusk.value = 0.42;
        uMoodTint.value.set(1.028, 0.998, 0.968);
        uAirLift.value.set(0.024, 0.024, 0.052);
        uBloomStrength.value = 0.175;
        uVignette.value = 0.34;
      } else if (mood === 'warning') {
        uDusk.value = 0.72;
        uMoodTint.value.set(1.055, 0.925, 0.915);
        uAirLift.value.set(0.032, 0.010, 0.018);
        uBloomStrength.value = 0.22;
        uVignette.value = 0.44;
      } else {
        uDusk.value = 0.0;
        uMoodTint.value.set(1.016, 1.0, 0.976);
        uAirLift.value.set(0.018, 0.026, 0.056);
        uBloomStrength.value = 0.155;
        uVignette.value = 0.34;
      }
    },
    setSize() {
      syncTargets();
    },
    isBroken() {
      return broken;
    },
    render() {
      if (broken) {
        const callsBefore = renderer.info.render.calls;
        renderer.setRenderTarget(null);
        renderer.render(scene, camera);
        return renderer.info.render.calls - callsBefore;
      }
      try {
        syncTargets();
        const prevTone = renderer.toneMapping;
        renderer.toneMapping = THREE.NoToneMapping;

        const callsBeforeMain = renderer.info.render.calls;
        renderer.setRenderTarget(surface);
        if (needsFboCheck) {
          needsFboCheck = false;
          const gl = renderer.getContext?.();
          if (gl && gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
            broken = true;
            renderer.toneMapping = prevTone;
            renderer.setRenderTarget(null);
            renderer.render(scene, camera);
            return renderer.info.render.calls - callsBeforeMain;
          }
        }
        renderer.render(scene, camera);
        const mainDrawCalls = renderer.info.render.calls - callsBeforeMain;

        renderer.setRenderTarget(light);
        renderer.render(bloomPassObj.passScene, orthoCam);

        renderer.setRenderTarget(null);
        renderer.render(compositePassObj.passScene, orthoCam);

        renderer.toneMapping = prevTone;
        return mainDrawCalls;
      } catch {
        broken = true;
        try {
          renderer.setRenderTarget(null);
          renderer.render(scene, camera);
        } catch {}
        return 0;
      }
    },
    dispose() {
      surface.depthTexture?.dispose();
      surface.dispose();
      light.dispose();
      quad.dispose();
      bloomPassObj.mat.dispose();
      compositePassObj.mat.dispose();
    }
  };
}
