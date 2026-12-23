// Dual planar reflection (mirrorRT / wetRT) + dual-layer ripple normal + shore salt foam + sunken hall steps + drifting mist particles
export function createMirrorLake(T, scene, renderer, cam, noiseField) {
  const mirrorRT = new T.WebGLRenderTarget(512, 512, { depthBuffer: true });
  const wetRT = new T.WebGLRenderTarget(512, 512, { depthBuffer: true });
  const reflectCam = cam.clone();

  const waterUniforms = {
    uMirrorMap: { value: mirrorRT.texture },
    uWetMap: { value: wetRT.texture },
    uNoise: { value: noiseField },
    uTime: { value: 0 },
    uTideLevel: { value: 0.2 },
    uMistHeight: { value: 2.0 },
    uDusk: { value: 0.0 },
  };

  const waterMat = new T.ShaderMaterial({
    uniforms: waterUniforms,
    transparent: true,
    vertexShader: `
      varying vec4 vProj;
      varying vec3 vWorld;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        vProj = projectionMatrix * viewMatrix * wp;
        gl_Position = vProj;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMirrorMap, uWetMap, uNoise;
      uniform float uTime, uTideLevel, uMistHeight, uDusk;
      varying vec4 vProj;
      varying vec3 vWorld;
      void main() {
        vec2 uv = (vProj.xy / vProj.w) * 0.5 + 0.5;
        uv.y = 1.0 - uv.y;
        // Dual-layer subtle dynamic wave normal perturbation
        vec2 r1 = texture2D(uNoise, vWorld.xz * 0.042 + vec2(uTime * 0.014, -uTime * 0.011)).rg - 0.5;
        vec2 r2 = texture2D(uNoise, vWorld.xz * 0.095 + vec2(-uTime * 0.019, uTime * 0.013)).rg - 0.5;
        vec2 ripple = (r1 * 0.65 + r2 * 0.35);
        vec2 ruv = clamp(uv + ripple * 0.011, 0.002, 0.998);

        vec3 refl = mix(texture2D(uMirrorMap, ruv).rgb, texture2D(uWetMap, ruv).rgb, smoothstep(0.6, 1.3, uTideLevel));
        vec3 baseCol = mix(vec3(0.09, 0.22, 0.32), vec3(0.05, 0.09, 0.16), uDusk);
        float fresnel = 0.52 + 0.38 * smoothstep(8.0, 85.0, length(vWorld.xz));
        vec3 col = mix(baseCol, refl, fresnel * 0.80);

        // White sea-salt foam rim around central plaza & causeway piers
        float plazaDist = max(abs(vWorld.x) - 29.0, abs(vWorld.z) - 29.0);
        float bridgeDist = max(abs(vWorld.x + 74.0) - 37.0, abs(vWorld.z) - 3.1);
        float shore = min(abs(plazaDist), abs(bridgeDist));
        float foam = (1.0 - smoothstep(0.0, 1.6, shore)) * (0.55 + 0.45 * sin(uTime * 2.2 + vWorld.x * 0.5 + r1.x * 6.0));
        col = mix(col, vec3(0.88, 0.90, 0.91), clamp(foam, 0.0, 0.65));

        gl_FragColor = vec4(col, 0.88);
      }
    `,
  });

  const lakeMesh = new T.Mesh(new T.PlaneGeometry(540, 540), waterMat);
  lakeMesh.rotation.x = -Math.PI / 2;
  lakeMesh.position.y = -0.18;
  scene.add(lakeMesh);

  // Submerged Sunken Mirror Hall (48m x 22m boss hall entrance) steps at South (Z: 20 -> 38)
  const subMat = new T.MeshStandardMaterial({ color: 0x8d99a4, roughness: 0.78 });
  const subGroup = new T.Group();
  for (let i = 0; i < 8; i++) {
    const step = new T.Mesh(new T.BoxGeometry(10.0, 0.32, 2.2), subMat);
    step.position.set(0, -0.08 - i * 0.24, 21.0 + i * 2.0);
    subGroup.add(step);
  }
  const bossDoor = new T.Mesh(
    new T.BoxGeometry(8.2, 6.0, 0.8),
    new T.MeshStandardMaterial({ color: 0x3b4d5e, metalness: 0.55, roughness: 0.35 })
  );
  bossDoor.position.set(0, 1.0, 38.0);
  subGroup.add(bossDoor);
  scene.add(subGroup);

  // Multi-layer advection mist
  const mistMat1 = new T.MeshBasicMaterial({ color: 0xd0dce6, transparent: true, opacity: 0.0, depthWrite: false });
  const mistMat2 = new T.MeshBasicMaterial({ color: 0xc2d0de, transparent: true, opacity: 0.0, depthWrite: false });
  const mistPlane1 = new T.Mesh(new T.PlaneGeometry(460, 460), mistMat1);
  const mistPlane2 = new T.Mesh(new T.PlaneGeometry(460, 460), mistMat2);
  mistPlane1.rotation.x = mistPlane2.rotation.x = -Math.PI / 2;
  scene.add(mistPlane1, mistPlane2);

  // Drifting luminous salt-mist particles (SE wind)
  const pCount = 260;
  const pGeo = new T.BufferGeometry();
  const pPos = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) {
    pPos[i * 3] = (Math.random() - 0.5) * 140;
    pPos[i * 3 + 1] = 0.4 + Math.random() * 14;
    pPos[i * 3 + 2] = (Math.random() - 0.5) * 140;
  }
  pGeo.setAttribute('position', new T.BufferAttribute(pPos, 3));
  const particles = new T.Points(
    pGeo,
    new T.PointsMaterial({ color: 0xebe7df, size: 0.16, transparent: true, opacity: 0.48, depthWrite: false })
  );
  scene.add(particles);

  return {
    update(dt, tideLevel, mistHeight, dusk) {
      waterUniforms.uTime.value += dt;
      waterUniforms.uTideLevel.value = tideLevel;
      waterUniforms.uMistHeight.value = mistHeight;
      waterUniforms.uDusk.value = dusk;
      lakeMesh.position.y = -0.25 + tideLevel * 0.35;

      const floodFactor = Math.max(0, Math.min(1, (tideLevel - 0.8) / 1.0));
      mistPlane1.position.y = Math.min(mistHeight * 0.42, 1.15);
      mistPlane2.position.y = Math.min(mistHeight * 0.72, 1.85);
      mistMat1.opacity = floodFactor * (mistHeight > 1.5 ? 0.34 : 0.14);
      mistMat2.opacity = floodFactor * (mistHeight > 1.5 ? 0.22 : 0.06);

      const posAttr = pGeo.attributes.position;
      for (let i = 0; i < pCount; i++) {
        let x = posAttr.getX(i) - dt * 1.4;
        let z = posAttr.getZ(i) - dt * 1.1;
        if (x < -70) x = 70;
        if (z < -70) z = 70;
        posAttr.setX(i, x);
        posAttr.setZ(i, z);
      }
      posAttr.needsUpdate = true;
    },
    renderReflections(activeScene, activeCam) {
      lakeMesh.visible = false;
      mistPlane1.visible = false;
      mistPlane2.visible = false;

      reflectCam.position.copy(activeCam.position);
      reflectCam.position.y = -activeCam.position.y + lakeMesh.position.y * 2;
      reflectCam.rotation.copy(activeCam.rotation);
      reflectCam.rotation.x = -activeCam.rotation.x;
      reflectCam.rotation.z = -activeCam.rotation.z;
      reflectCam.updateMatrixWorld();

      const target = waterUniforms.uTideLevel.value > 1.15 ? wetRT : mirrorRT;
      renderer.setRenderTarget(target);
      renderer.render(activeScene, reflectCam);
      renderer.setRenderTarget(null);

      lakeMesh.visible = true;
      mistPlane1.visible = true;
      mistPlane2.visible = true;
    },
  };
}
