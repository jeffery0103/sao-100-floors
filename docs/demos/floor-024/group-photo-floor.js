// The group photo of this floor: the shared S37 module with the three heroes, their poses (group-poses.js), the swords of
// the fight, and the checks of the floor (no fight, no foe within 15 m, not in the guardian's chamber).
import * as T from 'three';
import { createGroupPhoto } from '../../shared/group-photo/group-photo.js';
import { findFaces, paintExpression } from '../../shared/avatar/expression.js';
import { createGait } from './gait.js';
import { groupPoses, poseFor } from './group-poses.js';

const lerp = T.MathUtils.lerp;
// A heading faces (sin h, cos h); the player's yaw faces (-cos y, sin y).
const toYaw = heading => heading+Math.PI/2, toHeading = yaw => yaw-Math.PI/2;

// Mixes a photo pose into the standing pose by k: numbers and lists of numbers go part of the way, the rest is taken.
function mix(base, want, k) {
  const out = {...base};
  for (const [key,value] of Object.entries(want)) {
    const from = base[key];
    if (typeof value === 'number' && (typeof from === 'number' || from === undefined)) out[key] = lerp(from ?? 0,value,k);
    else if (Array.isArray(value) && Array.isArray(from)) out[key] = from.map((v,i) => i < value.length ? lerp(v,value[i],k) : v);
    else if (value && typeof value === 'object' && !Array.isArray(value) && from && typeof from === 'object') out[key] = mix(from,value,k);
    else out[key] = value;
  }
  return out;
}

export function createFloorPhoto({renderer, scene, camera, render, player, hero, fight, ground, free, level, notify, landmarks,
  canShoot, hideForShot, lights, look, floorName = '第 24 層 帕納雷澤', root}) {
  const actors = new Map();
  function actor(id, lead) {
    const model = hero.models()[id], kit = fight.photoKit(id), {poser,gear} = kit;
    const holder = lead ? player : new T.Group();
    if (!lead) { holder.name = 'GroupPhoto '+id; holder.add(model.group); scene.add(holder); }
    const gait = createGait(kit.gait), faces = findFaces(model.group);
    const kept = ['sword','scabbard'].map(k => [k,gear[k].parent,gear[k].position.clone(),gear[k].rotation.clone(),gear[k].visible]);
    if (!lead && !poser.rig.sheath.short && !gear.scabbard.parent) poser.sheath.add(gear.scabbard);
    const body = () => ({x:holder.position.x,y:holder.position.y,z:holder.position.z,yaw:holder.rotation.y});
    gait.reset({...body(),mode:'walk'});
    const lit = [], shadows = [];
    // A companion casts no shadow: the shadow pass would draw it a second time, and the floor's limit (phone 50,000,
    // laptop 120,000 faces a view) holds for what the photo adds. The leader keeps the shadow under the group.
    if (!lead) model.group.traverse(n => { if (n.isMesh && n.castShadow) { n.castShadow = false; shadows.push(n); } });
    let held = null, last = null;
    function hold(inHand) {
      if (held === inHand) return;
      held = inHand;
      (inHand ? poser.grip : poser.sheath).add(gear.sword);
      gear.sword.position.set(0,inHand ? 0 : gear.sheathed,0);
      gear.sword.rotation.set(0,0,inHand ? 0 : Math.PI);
      gear.hide(!inHand && Boolean(poser.rig.sheath.short));
    }
    if (!lead) hold(false);
    function apply(pose, arms, dt) {
      poser.apply(pose,arms,dt,true);
    }
    return {
      id, object:holder,
      where:() => ({x:holder.position.x,y:holder.position.y,z:holder.position.z,heading:toHeading(holder.rotation.y)}),
      place({x,y,z,heading}) {
        const was = last;
        holder.position.set(x,y,z);
        holder.rotation.y = toYaw(heading);
        last = {x,z,t:performance.now()};
        return was;
      },
      walk({speed,dt}) {
        const yaw = holder.rotation.y, vx = -Math.cos(yaw)*speed, vz = Math.sin(yaw)*speed;
        if (dt) gait.step({...body(),vx,vz,mode:'walk',top:1},dt);
        apply(gait.pose(),0,dt || 1/60);
      },
      pose(set, {since, dt, slot}) {
        const want = poseFor(set,id,slot);
        if (dt) gait.step({...body(),vx:0,vz:0,mode:'walk',top:1},dt);
        if (!want) return apply(gait.pose(),0,dt || 1/60);
        hold(Boolean(want.sword));
        const {sword,...rest} = want, k = Math.min(1,since/.3);
        apply(mix(gait.pose(),rest,k*k*(3-2*k)),sword ? 1 : 0,dt || 1/60);
      },
      // paintExpression lets a smile hold the eyes open; the blink for the picture closes them over the smile.
      face({smile,blink}) {
        paintExpression(faces,{smile,blink:0,hurt:0});
        if (blink) for (const f of faces) { const i = f.morphTargetDictionary?.Blink; if (i !== undefined) f.morphTargetInfluences[i] = blink; }
      },
      opacity(v) {
        if (v >= 1 && !lit.length) return;
        if (!lit.length) model.group.traverse(n => { for (const m of [n.material].flat().filter(Boolean)) lit.push([m,m.transparent,m.opacity,m.depthWrite]); });
        for (const [m,transparent,opacity,depthWrite] of lit) {
          m.transparent = v < 1 || transparent; m.opacity = opacity*v; m.depthWrite = v >= 1 ? depthWrite : depthWrite && v > .6;
          m.needsUpdate = true;
        }
        if (v >= 1) lit.length = 0;
      },
      // Back where they were: the sword where the fight had it, a companion off the stage with its model at rest.
      leave() {
        this.opacity(1);
        for (const [k,parent,p,r,visible] of kept) {
          const o = gear[k];
          if (parent) parent.add(o); else o.removeFromParent();
          o.position.copy(p); o.rotation.copy(r); o.visible = visible;
        }
        shadows.forEach(n => { n.castShadow = true; });
        if (!lead) {
          model.group.removeFromParent();
          model.group.position.set(0,0,0);
          holder.removeFromParent();
        }
        actors.delete(id);
      },
      release() { this.leave(); }
    };
  }
  const leader = {
    // The leader is whoever is playing; it is looked up when the button is pressed.
    get current() { const id = hero.activeId; if (!actors.has(id)) actors.set(id,actor(id,true)); return actors.get(id); }
  };
  const lead = new Proxy({},{get:(_,k) => {
    if (k === 'release') return () => { actors.get(hero.activeId)?.leave(); };
    const a = leader.current, v = a[k];
    return typeof v === 'function' ? v.bind(a) : v;
  }});
  const photo = createGroupPhoto({
    THREE:T, renderer, scene, camera, render, root,
    leader:lead,
    companions:() => hero.party().filter(h => !h.active).map(h => h.id),
    loadCompanion:async id => {
      await hero.load(id);
      const a = actor(id,false);
      actors.set(id,a);
      return a;
    },
    poses:groupPoses,
    ground, free, level, notify, landmarks, canShoot, hideForShot, look,
    key:null,
    defaults:{inward:0},
    quality:{pixelRatio:2,phoneRatio:1.5,shadow:2048,lights},
    watermark:{floor:floorName,date:true}
  });
  return photo;
}
