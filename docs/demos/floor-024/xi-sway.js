// Braid and cape: chains of bones that hang, lag behind and settle. Steps of 1/60 s.
import * as T from 'three';

// hold pulls a bone back to its built place, drag takes speed away, fall is the weight, all per step. widest: degrees from
// the bone above, up: degrees from hanging straight down, turn: degrees in one step.
// right, ahead: how far a bone may lean over her chest, per length. quiet: for reduced motion.
const kinds = {
  Braid:{count:6,hold:.0016,drag:.2,fall:.0034,widest:24,up:46,turn:9,quiet:{drag:.7,widest:3,turn:2.5}},
  Cape:{count:4,hold:.0045,drag:.24,fall:.0028,widest:20,up:40,turn:9,right:.03,ahead:.06,quiet:{drag:.7,widest:3,turn:30}}
};

// solids: capsules as [bone, bone, radius] which no chain may enter. calm: the chains hang and follow, but do not swing.
// own: the chains of somebody else, in the same terms.
export function createSway(root, solids, calm, own = kinds) {
  const chains = Object.entries(own).map(([name,kind]) => {
    const bones = Array.from({length:kind.count},(_,i) => root.getObjectByName(name+(i+1)));
    return {...kind,...calm && kind.quiet,links:bones.map((bone,i) => {
      const axis = (bones[i+1] ?? bone).position.clone();
      return {bone,rest:bone.quaternion.clone(),size:axis.length(),axis:axis.normalize(),own:new T.Vector3(),hung:new T.Vector3(),tail:new T.Vector3(),old:new T.Vector3()};
    })};
  });
  const head = new T.Vector3(), way = new T.Vector3(), next = new T.Vector3(), parent = new T.Quaternion(), swing = new T.Quaternion();
  const shift = new T.Vector3(), pushed = new T.Vector3(), limb = new T.Line3(), near = new T.Vector3(), last = new T.Vector3();
  const down = new T.Vector3(0,-1,0), still = new T.Quaternion(), aside = new T.Vector3(), chest = root.getObjectByName('Chest');
  // Her left and her front, as the chest bone sees them in the built pose.
  root.updateWorldMatrix(true,true);
  const built = chest.getWorldQuaternion(new T.Quaternion()).invert().multiply(root.getWorldQuaternion(new T.Quaternion()));
  const left = new T.Vector3(1,0,0).applyQuaternion(built), front = new T.Vector3(0,0,1).applyQuaternion(built);
  const chestward = chest.getWorldQuaternion(new T.Quaternion()).invert();
  for (const {links} of chains) for (const {bone,axis,own} of links) own.copy(axis).applyQuaternion(bone.getWorldQuaternion(swing)).applyQuaternion(chestward);
  let fresh = true;
  return {
    reset() { fresh = true; },
    step() {
      root.updateWorldMatrix(true,true);
      const jump = fresh || last.distanceTo(head.setFromMatrixPosition(root.matrixWorld)) > .6;
      // Most of the air goes along with her, or a walk would blow the cape out flat.
      shift.setFromMatrixPosition(root.matrixWorld).sub(last).multiplyScalar(.7);
      last.setFromMatrixPosition(root.matrixWorld);
      fresh = false;
      for (const {links,hold,drag,fall,widest,up,turn,right,ahead} of chains) for (const {bone,rest,size,axis,own,hung,tail,old} of links) {
        bone.parent.matrixWorld.decompose(next,parent,near);
        head.copy(bone.position).applyMatrix4(bone.parent.matrixWorld);
        way.copy(axis).applyQuaternion(swing.copy(parent).multiply(rest));
        if (jump) { tail.copy(head).addScaledVector(way,size); old.copy(tail); }
        next.copy(tail).sub(old).multiplyScalar(1-drag).addScaledVector(shift,drag).add(tail).addScaledVector(way,hold);
        next.y -= fall;
        pushed.set(0,0,0);
        for (const [a,b,radius] of solids) {
          limb.start.setFromMatrixPosition(a.matrixWorld);
          limb.end.setFromMatrixPosition(b.matrixWorld);
          limb.closestPointToPoint(next,true,near);
          const deep = radius-near.distanceTo(next);
          // A little per step, and without speed, or the braid is thrown from one side of her back to the other.
          if (deep > 0) pushed.addScaledVector(near.sub(next).normalize(),-Math.min(deep,.006));
        }
        next.add(pushed).sub(head).normalize();
        const angle = way.angleTo(next), most = widest*Math.PI/180;
        swing.setFromUnitVectors(way,next);
        if (angle > most) { swing.slerp(still,1-most/angle); next.copy(way).applyQuaternion(swing); }
        const turned = hung.angleTo(next), far = turn*Math.PI/180;
        if (!jump && turned > far) {
          next.copy(hung).applyQuaternion(swing.setFromUnitVectors(hung,next).slerp(still,1-far/turned));
          swing.setFromUnitVectors(way,next);
        }
        const lifted = down.angleTo(next), high = up*Math.PI/180;
        if (lifted > high) {
          next.copy(down).applyQuaternion(swing.setFromUnitVectors(down,next).slerp(still,1-high/lifted));
          swing.setFromUnitVectors(way,next);
        }
        // The cape stays outside the line of her shoulder.
        if (right !== undefined) {
          near.copy(own).applyQuaternion(chest.getWorldQuaternion(swing));
          aside.copy(left).applyQuaternion(swing);
          next.addScaledVector(aside,Math.max(0,near.dot(aside)-right-next.dot(aside)));
          aside.copy(front).applyQuaternion(swing);
          next.addScaledVector(aside,-Math.max(0,next.dot(aside)-near.dot(aside)-ahead)).normalize();
          swing.setFromUnitVectors(way,next);
        }
        hung.copy(next);
        old.copy(tail).add(pushed);
        tail.copy(head).addScaledVector(next,size);
        bone.quaternion.copy(parent).invert().multiply(swing).multiply(parent).multiply(rest);
        bone.updateMatrixWorld(true);
      }
    }
  };
}
