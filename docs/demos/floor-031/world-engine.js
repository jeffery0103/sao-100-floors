/**
 * Floor 31 — GLB Scene Engine, Lighting, Weather, Camera Framing & Teardown
 * Uses pinned three@0.170.0 import map and Timer from three/addons/misc/Timer.js.
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Timer } from 'three/addons/misc/Timer.js';
import { WEATHER_PRESETS } from './world-data.js';

const MODEL_URL = new URL('./models/greystone_village_twin_crest_citadel.glb', import.meta.url);
const COLOR_TEXTURES = new Set(['map', 'emissiveMap']);

function disposeObjectResources(root) {
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  const skeletons = new Set();

  root.traverse((object) => {
    if (object.geometry) geometries.add(object.geometry);
    if (object.skeleton && object.skeleton.dispose) skeletons.add(object.skeleton);
    const objectMaterials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of objectMaterials) {
      if (!material || materials.has(material)) continue;
      materials.add(material);
      for (const value of Object.values(material)) {
        if (value && value.isTexture) textures.add(value);
      }
    }
  });

  for (const skeleton of skeletons) skeleton.dispose();
  for (const texture of textures) texture.dispose();
  for (const material of materials) material.dispose();
  for (const geometry of geometries) geometry.dispose();
}

function configureModelMaterials(root) {
  const materials = new Set();
  const mistMaterials = new Set();

  root.traverse((object) => {
    if (!object.isMesh) return;
    object.castShadow = true;
    object.receiveShadow = true;

    const objectMaterials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of objectMaterials) {
      if (!material || materials.has(material)) continue;
      materials.add(material);

      if (material.transparent === true) {
        material.depthWrite = false;
        if (/(smoke|mist)/i.test(material.name || '')) mistMaterials.add(material);
      }

      for (const property of Object.keys(material)) {
        const tex = material[property];
        if (tex && tex.isTexture) {
          tex.colorSpace = COLOR_TEXTURES.has(property) ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          if (tex.magFilter === THREE.NearestFilter || tex.minFilter === THREE.NearestFilter) {
            tex.magFilter = THREE.LinearFilter;
            tex.minFilter = THREE.LinearMipmapLinearFilter;
          }
          tex.needsUpdate = true;
        }
      }
    }
  });

  return mistMaterials;
}

export function startFloor31Viewer(canvas, ui = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const fog = new THREE.FogExp2(WEATHER_PRESETS.canopy_gloom.fogColor, WEATHER_PRESETS.canopy_gloom.fogDensity);
  scene.fog = fog;

  const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1200);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.maxPolarAngle = Math.PI * 0.52;

  const skyUniforms = {
    topColor: { value: new THREE.Color(WEATHER_PRESETS.canopy_gloom.skyTop) },
    midColor: { value: new THREE.Color(WEATHER_PRESETS.canopy_gloom.skyMid) },
    bottomColor: { value: new THREE.Color(WEATHER_PRESETS.canopy_gloom.skyBottom) },
  };
  const skyGeo = new THREE.SphereGeometry(560, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: skyUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 bottomColor;
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        vec3 col = h >= 0.0
          ? mix(midColor, topColor, pow(clamp(h, 0.0, 1.0), 0.72))
          : mix(midColor, bottomColor, pow(clamp(-h, 0.0, 1.0), 0.65));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  scene.add(new THREE.Mesh(skyGeo, skyMat));

  const hemi = new THREE.HemisphereLight(0x9ac6e2, 0x3b433c, 0.92);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xf4e6d2, 2.05);
  sun.position.set(...WEATHER_PRESETS.canopy_gloom.sunPos);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -165;
  sun.shadow.camera.right = 165;
  sun.shadow.camera.top = 165;
  sun.shadow.camera.bottom = -165;
  sun.shadow.camera.near = 20;
  sun.shadow.camera.far = 420;
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  const rim = new THREE.DirectionalLight(0x7ca6c8, 0.45);
  rim.position.set(-130, 50, -110);
  scene.add(rim);

  const timer = new Timer();
  const loader = new GLTFLoader();
  const modelCenter = new THREE.Vector3();
  const modelBounds = new THREE.Box3();
  let modelRoot = null;
  let modelRadius = 0;
  let mistMaterials = new Set();
  let activeWeather = 'canopy_gloom';
  let rafId = 0;
  let disposed = false;

  function frameModel() {
    if (!modelRoot || modelBounds.isEmpty()) return false;

    const verticalFov = THREE.MathUtils.degToRad(camera.fov);
    const horizontalFov = 2 * Math.atan(Math.tan(verticalFov * 0.5) * camera.aspect);
    const limitingHalfFov = Math.min(verticalFov, horizontalFov) * 0.5;
    const distance = (modelRadius / Math.sin(limitingHalfFov)) * 1.18;
    const viewDirection = new THREE.Vector3(1, 0.72, 1).normalize();

    modelBounds.getCenter(modelCenter);
    controls.target.copy(modelCenter);
    camera.position.copy(modelCenter).addScaledVector(viewDirection, distance);
    camera.near = Math.max(modelRadius / 1000, 0.01);
    camera.far = Math.max(distance + modelRadius + 100, camera.position.length() + 600);
    camera.updateProjectionMatrix();
    controls.minDistance = Math.max(modelRadius * 0.01, 0.1);
    controls.maxDistance = Math.max(distance * 4, distance + modelRadius);
    controls.update();
    return true;
  }

  function setWeather(key) {
    const weather = WEATHER_PRESETS[key];
    if (!weather) return false;

    activeWeather = key;
    skyUniforms.topColor.value.setHex(weather.skyTop);
    skyUniforms.midColor.value.setHex(weather.skyMid);
    skyUniforms.bottomColor.value.setHex(weather.skyBottom);
    fog.color.setHex(weather.fogColor);
    fog.density = weather.fogDensity;
    hemi.color.setHex(weather.hemiSky);
    hemi.groundColor.setHex(weather.hemiGround);
    hemi.intensity = weather.hemiIntensity;
    sun.color.setHex(weather.sunColor);
    sun.intensity = weather.sunIntensity;
    sun.position.set(...weather.sunPos);
    for (const material of mistMaterials) material.opacity = weather.mistOpacity;
    return true;
  }

  function reportLoadError(error) {
    const message = `Unable to load the Floor 31 GLB (${MODEL_URL.pathname}): ${error && error.message ? error.message : String(error)}`;
    console.error(message, error);
    if (ui.onLoadError) ui.onLoadError(message);
  }

  loader.load(
    MODEL_URL.href,
    (gltf) => {
      const root = gltf.scene;
      if (disposed) {
        disposeObjectResources(root);
        return;
      }

      root.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(root);
      if (bounds.isEmpty()) {
        disposeObjectResources(root);
        reportLoadError(new Error('The loaded GLB contains no renderable bounds.'));
        return;
      }

      modelRoot = root;
      modelBounds.copy(bounds);
      const size = new THREE.Vector3();
      bounds.getSize(size);
      modelRadius = size.length() * 0.5;
      mistMaterials = configureModelMaterials(root);
      scene.add(root);
      frameModel();
      setWeather(activeWeather);
    },
    undefined,
    (error) => {
      if (!disposed) reportLoadError(error);
    }
  );

  setWeather(activeWeather);

  function onResize() {
    if (disposed) return;
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    if (modelRoot) frameModel();
  }
  window.addEventListener('resize', onResize);

  function animate(timestamp) {
    if (disposed) return;
    rafId = requestAnimationFrame(animate);
    timer.update(timestamp);
    const dt = Math.min(timer.getDelta(), 0.05);
    controls.update(dt);
    renderer.render(scene, camera);
    if (ui.onStats) {
      ui.onStats({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles });
    }
  }
  rafId = requestAnimationFrame(animate);

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(rafId);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('pagehide', dispose);
    timer.dispose?.();
    controls.dispose();
    disposeObjectResources(scene);
    renderer.renderLists.dispose();
    renderer.dispose();
  }

  window.addEventListener('pagehide', dispose);
  return { frameModel, setWeather, dispose };
}

