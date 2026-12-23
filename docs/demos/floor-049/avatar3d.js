// The player's body in third person: the shared Kirito rig (shared/avatar/kirito-rig.js, wired the way floor 15 does it) standing at cam.pos,
// facing cam.heading. The sword is the rig's own, in its right hand. Loads in the background: until it arrives (or if it cannot load) the
// view simply has no body (the camera and the controls work the same).
import {loadKiritoAvatar} from '../../shared/avatar/kirito-rig.js';
import {SWING_TOTAL} from './scenes/sword.js';
import {rigSpeed} from './walk3d.js';

const HEIGHT = 1.74, SWING_CLIP = 'Slash1';

export function mountAvatar(G, THREE, scene, cam){
  const out = {rig: null, hand: new THREE.Vector3(), update: () => {}};
  let last = null, vy = 0, atk = 0;
  loadKiritoAvatar({form: 'combat', targetHeight: HEIGHT, weaponPreset: 'straight_sword', offhandPreset: null}).then(rig => {
    if (!rig || !rig.group) return;
    out.rig = rig; scene.add(rig.group);
    cam.hideBody = vis => { rig.group.visible = vis; };
    G.on('sword:swing', () => rig.playAction(SWING_CLIP, {duration: SWING_TOTAL, fadeIn: 0.05}));
  }).catch(e => console.warn('avatar unavailable', e));
  /** Once per frame after the scene's update and before cam.apply. */
  out.update = dt => {
    const rig = out.rig; if (!rig) return;
    const f = G.state.scene === 'boss' && G.state.ext.boss && G.state.ext.boss.f;   // the fight's own state: a fresh Attack cooldown is a cut, a held Crouch lowers the body
    if (f && f.atkCd > atk) rig.playAction(SWING_CLIP, {fadeIn: 0.05});
    atk = f ? f.atkCd : 0;
    const p = cam.pos;
    const v = last && dt > 0 ? Math.hypot(p.x - last.x, p.z - last.z) / dt : 0;
    vy = last && dt > 0 ? (p.y - last.y) / dt : 0;
    (last ||= new THREE.Vector3()).copy(p);
    rig.group.position.copy(p);
    rig.group.rotation.y = -cam.heading + Math.PI / 2;   // the rig faces +z; heading runs from +x toward +z
    rig.group.scale.y = f && f.crouch ? 0.7 : 1;
    rig.update(dt, {speed: rigSpeed(v), grounded: vy > -4});
    rig.rightHandSocket && rig.rightHandSocket.updateWorldMatrix(true, false);
    if (rig.leftHandSocket) rig.leftHandSocket.getWorldPosition(out.hand);
  };
  return out;
}
