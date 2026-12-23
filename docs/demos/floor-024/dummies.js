// The dummies of the training yard. They are pieces of the town's single mesh, so each only moves a matrix.
import * as T from 'three';
import { dummies } from './combat-data.js';
import { createDrill } from './drill.js';

const red = new T.Color(3.2,.9,.6), wood = new T.Color(2.6,2.5,2.4), tint = new T.Color();

// The list for buildCity. The arm and the red plate of the drill dummy are pieces of their own.
export const dummyPieces = objects => objects.flatMap(o => o.kind === 'drill-dummy'
  ? ['drill-dummy','drill-arm','drill-plate'].map(kind => ({kind,center:o.center,level:o.level,moves:true}))
  : [{...o,moves:o.kind === 'straw-dummy'}]);

export function createDummies(pieces, {objects,level}) {
  const pen = new T.Object3D(), base = new T.Matrix4(), part = new T.Matrix4(), axis = new T.Vector3(), forward = new T.Vector3(0,0,1);
  const find = (kind,[x,y]) => pieces.find(p => p.kind === kind && p.center[0] === x && p.center[1] === y);
  return objects.filter(o => o.kind.endsWith('dummy')).map((o,i) => {
    const {radius,height,spring:{rate,damping,limit}} = dummies[o.kind === 'straw-dummy' ? 'straw' : 'drill'];
    const [x,y,z] = [o.center[0],level,-o.center[1]], tilt = new T.Vector2(), speed = new T.Vector2();
    const body = find(o.kind,o.center), turn = o.rot*Math.PI/180;
    const drill = o.kind === 'drill-dummy' ? createDrill([x,y,z],turn) : null;
    const arm = drill && find('drill-arm',o.center), plate = drill && find('drill-plate',o.center);
    return {
      id:o.kind+'-'+i,foot:[x,y,z],tilt,radius,drill,
      capsules:[{a:[x,y+radius,z],b:[x,y+height-radius,z],radius}],
      // Slowed for this many steps.
      hold(steps) { drill?.slow(steps); },
      // Leans the way the blade goes, and a little away from the attacker.
      push(along, away, heavy) {
        const to = new T.Vector2(along.x+away.x*.45,along.z+away.z*.45).normalize();
        speed.copy(to).multiplyScalar(heavy ? 4.6 : 2.4);
      },
      step(dt) {
        speed.addScaledVector(tilt,-rate*rate*dt).multiplyScalar(Math.exp(-2*damping*rate*dt));
        tilt.addScaledVector(speed,dt).clampLength(0,limit);
      },
      draw() {
        pen.position.set(x,y,z);
        pen.rotation.set(tilt.y,0,-tilt.x);
        pen.updateMatrix();
        base.copy(pen.matrix);
        body.place(base.clone().multiply(part.makeRotationY(drill?.yaw ?? turn)));
        if (!drill) return;
        // Its wood is so dark that by day only the outline would be left.
        body.tint(wood);
        const [hilt,tip] = drill.blade(), {warning} = drill;
        pen.position.set(hilt[0]-x,hilt[1]-y,hilt[2]-z);
        pen.quaternion.setFromUnitVectors(forward,axis.set(...tip).sub(axis.clone().set(...hilt)).normalize());
        pen.updateMatrix();
        arm.place(part.multiplyMatrices(base,pen.matrix));
        arm.tint(tint.lerpColors(wood,red,warning));
        // The plate turns its red side out for as long as a blow is coming.
        const {yaw} = drill;
        pen.position.set(Math.sin(yaw)*.335,1.27,Math.cos(yaw)*.335);
        pen.rotation.set(0,yaw+Math.PI*(1-warning),0);
        pen.updateMatrix();
        plate.place(part.multiplyMatrices(base,pen.matrix));
        plate.tint(tint.lerpColors(wood,red,warning));
      }
    };
  });
}
