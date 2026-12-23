// ?fight=debug: the swept blade in white, how far around it counts in yellow, and the target in red.
import * as T from 'three';

export function createStrikeDebug(scene, posts) {
  const swept = new T.LineSegments(new T.BufferGeometry(),new T.LineBasicMaterial({color:0xffffff,depthTest:false}));
  const extra = new T.InstancedMesh(new T.CapsuleGeometry(1,1,3,8),new T.MeshBasicMaterial({color:0xffd24a,wireframe:true,transparent:true,opacity:.25}),40);
  const red = new T.MeshBasicMaterial({color:0xff4040,wireframe:true,depthTest:false});
  const a = new T.Vector3(), b = new T.Vector3(), up = new T.Vector3(0,1,0), pen = new T.Object3D();
  let points = [], shown = 0;
  swept.frustumCulled = extra.frustumCulled = false;
  swept.renderOrder = 9;
  extra.count = 0;
  scene.add(swept,extra);
  for (const {capsules} of posts) for (const {a:from,b:to,radius} of capsules) {
    const body = new T.Mesh(new T.CapsuleGeometry(radius,to[1]-from[1],4,12),red);
    body.position.set(from[0],(from[1]+to[1])/2,from[2]);
    body.renderOrder = 8;
    scene.add(body);
  }
  return {
    clear() { points = []; shown = 0; },
    // One step of a blade that can hit.
    add([hilt,tip], slack) {
      points.push(...hilt,...tip);
      swept.geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
      if (shown === extra.instanceMatrix.count) return;
      a.fromArray(hilt);
      b.fromArray(tip);
      // A unit capsule stretched to the blade: the ends are only roughly round.
      pen.position.copy(a).lerp(b,.5);
      pen.quaternion.setFromUnitVectors(up,b.clone().sub(a).normalize());
      pen.scale.set(slack,(a.distanceTo(b)+2*slack)/3,slack);
      pen.updateMatrix();
      extra.setMatrixAt(shown++,pen.matrix);
      extra.count = shown;
      extra.instanceMatrix.needsUpdate = true;
    }
  };
}
