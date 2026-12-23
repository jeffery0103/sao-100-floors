// 天空全景（等距長方 2:1）與兩圈遠景岩嶺（4:1 透明、水平平鋪兩次）。桌機 2048、手機 1024。
import * as T from '../floor-041/three.module.min.js';

export function buildSky(lowSpec) {
  const res = lowSpec ? 1024 : 2048, L = new T.TextureLoader();
  const tex = (name, wrap) => {
    const t = L.load(`./textures/${name}-${res}.webp`);
    t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    if (wrap) { t.wrapS = T.RepeatWrapping; t.repeat.set(2, 1); }
    return t;
  };
  const maps = { day: tex('sky-day'), night: tex('sky-night') };
  const mat = new T.MeshBasicMaterial({ map: maps.day, side: T.BackSide, fog: false, depthWrite: false });
  const sky = new T.Mesh(new T.SphereGeometry(650, lowSpec ? 24 : 32, lowSpec ? 10 : 16), mat);
  sky.renderOrder = -3; sky.name = 'sky';
  // 岩嶺：開口圓柱，貼圖下緣埋在地平線以下
  const ridges = new T.Group(); ridges.name = 'ridges';
  for (const [name, R, H, y0] of [['ridge-far', 600, 170, -40], ['ridge-near', 540, 95, -30]]) {
    const g = new T.CylinderGeometry(R, R, H, lowSpec ? 48 : 96, 1, true); g.translate(0, y0 + H / 2, 0);
    const m = new T.Mesh(g, new T.MeshBasicMaterial({ map: tex(name, true), transparent: true, side: T.BackSide, fog: false, depthWrite: false }));
    m.renderOrder = name === 'ridge-far' ? -2 : -1; ridges.add(m);
  }
  return {
    sky, ridges,
    setNight(on) {
      mat.map = on ? maps.night : maps.day;
      ridges.children.forEach((m, i) => m.material.color.set(on ? (i ? '#26324a' : '#34446a') : '#ffffff'));
    },
    follow(cam) { sky.position.copy(cam.position); ridges.position.set(cam.position.x, 0, cam.position.z); },
  };
}
