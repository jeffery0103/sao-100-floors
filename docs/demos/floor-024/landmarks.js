import * as T from 'three';

import { loadTree } from './foliage.js';

export function landmarks(scene, world, land, harbor) {
  const sluice = world.zones.find(zone => zone.id === 'old-sluice').center;
  // Sluice tower blockout, 96.8 m to the tip: shaft, gallery and copper cap. It is a landmark for afar only: its 16 m footing
  // covers the end of the causeway and the control desk, so within 160 m the LOD draws nothing (a flat gray wall otherwise).
  const tower = new T.Group(), far = new T.LOD();
  far.addLevel(new T.Group(),0);
  far.addLevel(tower,160);
  far.position.set(sluice.x,0,-sluice.y);
  scene.add(far);
  for (const [low,high,bottom,top,color] of [[8,6.4,.8,78.8,0x565861],[7.6,7.6,78.8,84.8,0x4e504d],[8.2,1,84.8,96.8,0x33515b]]) {
    const mesh = new T.Mesh(new T.CylinderGeometry(high*Math.SQRT2,low*Math.SQRT2,top-bottom,4,1).rotateY(Math.PI/4),
      new T.MeshStandardMaterial({color,flatShading:true}));
    mesh.position.y = (top+bottom)/2;
    tower.add(mesh);
  }

  // Duel island — 大樹小島 (canon: small island with large tree, SAO wiki).
  const [x,y] = land.islands.find(i => i.ring).spots.tree.center;
  loadTree(scene,x,-y);
  for (const {center:[x,y]} of land.props.filter(p => p.kind === 'willow')) loadTree(scene,x,-y,'willow.glb');
  const lamps3d = [[-430.9,3.25,-2.9,9],[x-1,4.2,-y-3,14],[4,4,2.5,14]].map(([x,y,z,range]) => {
    const lamp = new T.PointLight(0xffb469,0,range,1.6);
    lamp.position.set(x,y,z);
    scene.add(lamp);
    return lamp;
  });
  return (hours, fog) => {
    const eve = fog || hours < 6 || hours >= 17;
    harbor.update(eve);
    for (const lamp of lamps3d) lamp.intensity = eve ? 16 : 0;
  };
}
