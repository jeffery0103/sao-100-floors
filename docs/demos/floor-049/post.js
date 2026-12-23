// Bloom for the 3D shell. Only things whose colour is pushed to white (lantern, moths, spider eyes, fixed lamps) pass the threshold;
// lit ground, cliffs and pillars never reach it. No tone mapping and no environment map: the picture is unchanged except for the glow.
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {FXAAShader} from 'three/addons/shaders/FXAAShader.js';

const MSAA = 0;           // samples of the scene target. 4 gives multisampled edges but is very expensive on an integrated GPU (the scene and the resolve both pay); at 0 the FXAA pass below smooths the edges
const BLOOM_SCALE = 0.5;   // resolution of the bloom chain relative to the picture
const THRESHOLD = 0.9;     // on a clamped target only the pixels the scene pushed past white reach this; lit ground, cliffs and pillars stay below it
const STRENGTH = {coloured: 0.85, white: 1.0, dark: 0.4};   // a lit lantern glows clearly; with it out only the faint specks are left

export function createPost(THREE, renderer, scene, camera){
  // A byte target, not half-float: UnrealBloomPass blurs its mip chain in the target's format, and filtering a half-float
  // texture falls off a cliff on an integrated GPU — measured on an Intel iGPU, the same frame costs 652 ms half-float
  // against 29 ms byte. Colours therefore clamp at 1, so the threshold below is just under 1 instead of above it.
  const target = new THREE.WebGLRenderTarget(2, 2, {samples: MSAA});
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(2, 2), 0.8, 0.55, THRESHOLD);
  const fxaa = MSAA ? null : new ShaderPass(FXAAShader);   // after OutputPass: FXAA wants the final, display-encoded colours
  composer.addPass(bloom); composer.addPass(new OutputPass()); if (fxaa) composer.addPass(fxaa);
  let k = 0.8;
  return {
    resize(w, h, pr){ composer.setPixelRatio(pr); composer.setSize(w, h);
      bloom.setSize(Math.max(1, w * pr * BLOOM_SCALE), Math.max(1, h * pr * BLOOM_SCALE));   // the glow is a blur, so computing it at a lower resolution costs frames back without a visible change
      if (fxaa) fxaa.material.uniforms.resolution.value.set(1 / (w * pr), 1 / (h * pr)); },
    render(lamp, noon, dt){
      k += ((STRENGTH[lamp] ?? 0.4) - k) * Math.min(1, dt * 4);
      bloom.strength = k * (1 - 0.85 * noon);
      composer.render(dt);
      // layer 1 (screen overlays, boss labels) goes on top of the finished picture, straight to the canvas
      camera.layers.set(1); renderer.autoClear = false; renderer.render(scene, camera); renderer.autoClear = true; camera.layers.set(0);
    }
  };
}
