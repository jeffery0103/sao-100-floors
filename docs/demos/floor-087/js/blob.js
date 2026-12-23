// 會走動的角色用的地面影子：沿日照反方向拉長的柔邊影，不必每幀重畫整張陰影圖。
// MIT. ai_assisted: true, human_reviewed: false
import * as THREE from 'three';
import { SUN_DIR } from './world.js';

const W = 32, H = 80, L = 2.6, HALF = .55;                         // 影長 = 身高 ÷ tan(日照仰角)
export const BLOB = { strength: 1 };                                // 低畫質在 sRGB 空間混色，同樣的不透明度看起來較重
let texture = null;
function shape() {
  if (texture) return texture;
  const px = new Uint8Array(W * H * 4);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = ((i + .5) / W * 2 - 1) * HALF, y = (j + .5) / H * (L + .8) - .4;
    const t = Math.min(1, Math.max(0, y / L)), r = t < .55 ? .17 + t * .10 : t < .82 ? .24 : .15, soft = .07 + t * .14;
    const d = Math.hypot(x, y - Math.min(L, Math.max(0, y))), k = Math.min(1, Math.max(0, (r + soft - d) / (2 * soft)));
    px[(j * W + i) * 4 + 3] = 255 * k * k * (3 - 2 * k) * (1 - .25 * t);
  }
  texture = new THREE.DataTexture(px, W, H, THREE.RGBAFormat);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createBlob(scene, world) {
  const g = new THREE.PlaneGeometry(HALF * 2, L + .8).translate(0, (L + .8) / 2 - .4, 0).rotateX(Math.PI / 2);      // +z 為影子方向
  const m = new THREE.MeshBasicMaterial({ color: 0x1c2f52, map: shape(), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const o = new THREE.Mesh(g, m), eye = new THREE.Vector3();
  o.rotation.y = Math.atan2(-SUN_DIR.x, -SUN_DIR.z);
  o.renderOrder = 2;
  scene.add(o);
  let lit = 0, wait = 0;
  return {
    update(dt, p, ground, visible) {
      o.visible = visible;
      if (!visible) return;
      wait -= dt;
      if (wait <= 0) { wait = .2; lit = world.cast(eye.copy(p).setY(p.y + 1), SUN_DIR, 260) ? 0 : 1; }       // 在建築陰影裡就只留淡淡一圈
      const want = (.16 + .66 * lit) * BLOB.strength * Math.max(0, 1 - (p.y - ground) / 2.5);
      m.opacity += (want - m.opacity) * Math.min(1, dt * 8);
      o.position.set(p.x, ground + .025, p.z);
    },
    dispose() { o.removeFromParent(); g.dispose(); m.dispose(); }
  };
}
