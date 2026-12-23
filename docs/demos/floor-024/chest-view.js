import * as T from 'three';

const tiers = {1:0x9a7048,2:0x7e8a92,3:0xc0954a,4:0xd8c15a};
const near = 140; // metres; farther away the chests are not drawn at all, so the plaza pays nothing for them

// A box with a lid at each chest of the wilds: one InstancedMesh for all of them (body and lid), the colour tells the tier, an open lid stands up.
export function createChestView(scene, {chests, height}) {
  const nodes = chests.nodes(), geometry = new T.BoxGeometry(1,1,1);
  const mesh = new T.InstancedMesh(geometry,new T.MeshStandardMaterial({color:0xffffff,roughness:.7,metalness:.2}),nodes.length*2);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.name = 'chests';
  scene.add(mesh);
  const ground = new Map(), dummy = new T.Object3D(), colour = new T.Color();
  let clock = 0;
  function refresh(player) {
    nodes.forEach((n,i) => {
      const [x,y] = n.at, d = Math.hypot(player.x-x,-player.z-y);
      let y0 = ground.get(n.id);
      if (y0 === undefined && d < near) { y0 = height(x,-y); if (y0 !== null && y0 !== undefined) ground.set(n.id,y0); }
      const show = y0 !== undefined && y0 !== null, state = chests.status(n.id), open = state !== 'closed';
      const base = colour.set(tiers[n.tier]);
      dummy.position.set(x,(y0 ?? 0)+.3,-y);
      dummy.rotation.set(0,.4+i,0);
      dummy.scale.set(show ? .9 : 0,show ? .6 : 0,show ? .6 : 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i*2,dummy.matrix);
      mesh.setColorAt(i*2,base);
      dummy.position.set(x,(y0 ?? 0)+(open ? .78 : .66),-y);
      dummy.rotation.set(open ? -1.0 : 0,.4+i,0);
      dummy.scale.set(show ? .94 : 0,show ? .16 : 0,show ? .64 : 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i*2+1,dummy.matrix);
      mesh.setColorAt(i*2+1,open ? colour.multiplyScalar(.7) : base.clone().multiplyScalar(1.15));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
  return {
    mesh,
    update(player) {
      mesh.visible = nodes.some(n => Math.hypot(player.x-n.at[0],-player.z-n.at[1]) < near);
      if (!mesh.visible) return;
      clock++;
      if (clock % 20 === 1) refresh(player);
    }
  };
}
