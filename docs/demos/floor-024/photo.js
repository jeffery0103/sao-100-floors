// `?photo=xmas`: a still-picture mode for the year-end poster. It never runs in normal play.
// Highest quality, softer and finer shadows, warm lights around the fir, steady snow, no interface,
// and window.__photo to stand the hero and the camera (used by the headless capture script).
import * as T from 'three';
import { fir } from './xmas-data.js';

export const photoMode = params => params.get('photo') === 'xmas' ? 'xmas' : null;

export function setupPhoto({renderer, scene, sun, clock, camera}) {
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  sun.shadow.mapSize.setScalar(4096);
  sun.shadow.radius = 4;
  sun.shadow.bias = -.0004;
  sun.shadow.map?.dispose(); sun.shadow.map = null;
  // Christmas Eve, nine at night in Aincrad's clock (JST).
  clock.setMs(Date.UTC(2026,11,24,12,0));
  // index.html hides everything but the picture under this class.
  document.documentElement.classList.add('xmas-still');
  // Warm string lights on the fir: a ring of small point lights at three heights, plus one low fill toward the plaza.
  const [fx,fy] = fir.center, base = new T.Vector3(fx,0,-fy), lights = new T.Group();
  const rings = [[1.6,2.1,4],[3.6,1.5,3],[5.6,.9,3]];
  for (const [h,r,n] of rings) for (let i = 0; i < n; i++) {
    const a = i/n*Math.PI*2+h, l = new T.PointLight(i%2 ? 0xffb35c : 0xffd08a,3.2,7,1.6);
    l.position.set(Math.cos(a)*r,h,Math.sin(a)*r); lights.add(l);
  }
  const fill = new T.PointLight(0xffa04a,14,16,1.4); fill.position.set(-3,2.2,2.5); lights.add(fill);
  scene.add(lights);
  const key = new T.SpotLight(0xffc58a,9,8,.5,.6,1.5), rim = new T.SpotLight(0xa8c8ff,7,8,.6,.5,1.5);
  key.visible = rim.visible = false;
  scene.add(key,key.target,rim,rim.target);
  let shot = null;
  const api = {
    lights,
    base,
    // Camera: position and look target in world space (null hands it back to the follow camera).
    frame(pos, look, fov) { shot = pos ? {pos:new T.Vector3(...pos),look:new T.Vector3(...look),fov} : null; },
    hours(h) { clock.setHours(h); },
    // Hides whatever stands between the camera and the hero (townsfolk, the notice board), never the hero or the fir lights.
    clearView(from, to, keep) {
      const a = new T.Vector3(...from), b = new T.Vector3(...to), box = new T.Box3(), pt = new T.Vector3(), hidden = [];
      const skip = o => { for (let p = o; p; p = p.parent) if (p === keep || p === lights) return true; return false; };
      scene.traverse(o => {
        if (!o.visible || !(o.isMesh || o.isSkinnedMesh) || skip(o) || o.isInstancedMesh) return;
        box.setFromObject(o);
        if (box.isEmpty() || box.getSize(pt).length() > 12) return;
        box.expandByScalar(.25);
        for (let i = 1; i < 20; i++) if (box.containsPoint(pt.lerpVectors(a,b,i/20))) { o.visible = false; hidden.push(o.name || o.type); break; }
      });
      return hidden;
    },
    // A warm key light on the face from the camera side, and a cool rim from behind.
    faceLight(at, from) {
      const t = new T.Vector3(...at), c = new T.Vector3(...from);
      key.position.copy(t).lerp(c,.45).add(new T.Vector3(0,.5,0)); key.target.position.copy(t); key.visible = true;
      rim.position.copy(t).lerp(c,-.6).add(new T.Vector3(0,1.2,0)); rim.target.position.copy(t); rim.visible = true;
    },
  };
  window.__photo = api;
  return {
    // Ground y of the plaza is resolved by main.js; this only re-aims the camera before the picture is drawn.
    aim() {
      if (!shot) return;
      camera.position.copy(shot.pos); camera.lookAt(shot.look);
      if (shot.fov && camera.fov !== shot.fov) { camera.fov = shot.fov; camera.updateProjectionMatrix(); }
    },
    api,
  };
}
