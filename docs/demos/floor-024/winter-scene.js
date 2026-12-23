// What the year-end event puts into the scene: the sail tree with its lanterns, lanterns along the harbour boat and the snow near the camera.
// The rules are in winter.js and winter-data.js; the crab is a foe (foe-data.js `frostcrab`) and is drawn by the foe view.
import * as T from 'three';
import { getSmartGltfLoader } from '../floor-001/glb-rig-loader.js';
import { mast, lit, coldZones } from './winter-data.js';
import { terrain } from './reed-ground.js';

const nearRange = {laptop:62,phone:30};

// `height(x, z)` is the ground under a point of the scene; `open` tells whether the event is on.
export async function placeWinter(scene, {height, open}) {
  const loader = getSmartGltfLoader();
  const [near,far,lamp] = await Promise.all(['winter_mast','winter_mast_low','winter_lantern'].map(n => loader.loadAsync(`./${n}.glb`)));
  const group = new T.Group(), [cx,cy] = mast.center, x = cx, z = -cy;
  group.position.set(x,height(x,z) ?? 0,z);
  group.add(near.scene,far.scene);
  let points = [], bulb = null;
  near.scene.traverse(o => { if (o.userData.winter_mast?.lanterns) points = o.userData.winter_mast.lanterns; });
  lamp.scene.traverse(o => { if (o.isMesh && !bulb) bulb = o; });
  // One draw call for all the lanterns on the tree, and one for those on the boat.
  const material = bulb.material.clone();
  material.emissive = material.emissive?.clone() ?? new T.Color(0xffb35a);
  if (material.emissive.getHex() === 0) material.emissive.set(0xffb35a);
  material.emissiveIntensity = .2;
  function lanterns(list) {
    const mesh = new T.InstancedMesh(bulb.geometry,material,list.length), m = new T.Matrix4();
    list.forEach((p,i) => mesh.setMatrixAt(i,m.makeTranslation(...p)));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.frustumCulled = false;
    return mesh;
  }
  // glTF axes are scene axes here, so the points of the file are used as they are.
  const tree = lanterns(points);
  group.add(tree);
  const glow = new T.PointLight(0xffb060,0,16,1.6);
  glow.position.set(0,2.6,0);
  group.add(glow);
  scene.add(group);

  let boatLamps = null;
  // The four points of a boat's gunwale, taken from its own mesh: the highest vertex of the outer rail near the quarter points of each side.
  function gunwale(boat) {
    boat.updateMatrixWorld(true);
    const back = new T.Matrix4().copy(boat.matrixWorld).invert(), v = new T.Vector3(), all = [];
    boat.traverse(o => {
      if (!o.isMesh) return;
      const m = new T.Matrix4().multiplyMatrices(back,o.matrixWorld), p = o.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) all.push(v.fromBufferAttribute(p,i).applyMatrix4(m).toArray());
    });
    const range = k => [Math.min(...all.map(p => p[k])),Math.max(...all.map(p => p[k]))];
    const [x0,x1] = range(0), [z0,z1] = range(2), along = x1-x0 >= z1-z0 ? 0 : 2, across = 2-along;
    const [a0,a1] = range(along), [c0,c1] = range(across), mid = (c0+c1)/2, half = (c1-c0)/2;
    const rail = all.filter(p => Math.abs(p[across]-mid) >= half*.8);
    const out = [];
    for (const u of [.25,.75]) for (const side of [-1,1]) {
      const want = [a0+(a1-a0)*u,mid+side*half];
      const near = rail.filter(p => Math.hypot(p[along]-want[0],p[across]-want[1]) <= .4 && Math.sign(p[across]-mid) === side);
      const top = (near.length ? near : rail.filter(p => Math.sign(p[across]-mid) === side)).reduce((a,b) => b[1] > a[1] ? b : a);
      const at = [0,top[1],0];
      at[along] = top[along];
      at[across] = top[across]-side*.06;
      out.push(at);
    }
    return out;
  }
  // Lanterns on the gunwale of a boat; `spots` are in the boat's own axes and come from its mesh unless they are given.
  function hang(boat, spots = gunwale(boat)) {
    if (boatLamps) return spots;
    boatLamps = lanterns(spots);
    boat.add(boatLamps);
    return spots;
  }

  // Thin sheets of ice on the leeward shallows of the reed shore. They only lie on the water and are not ground: nothing stands on them.
  const bay = {x:[-19,-14],y:[1443,1456]}, slabs = [];
  for (let gx = bay.x[0]; gx <= bay.x[1]; gx += .9) for (let gy = bay.y[0]; gy <= bay.y[1]; gy += .9) {
    const r = Math.sin(gx*12.9898+gy*78.233)*43758.5453, j = r-Math.floor(r), h = terrain(gx,gy);
    if (h < -.5 || h > -.05 || j < .45) continue;
    slabs.push({x:gx+(j-.5)*.5,y:gy+(j*7%1-.5)*.5,r:.35+j*.45,yaw:j*6.28});
  }
  const sheets = new T.InstancedMesh(new T.CylinderGeometry(1,1,.03,6),new T.MeshStandardMaterial({color:0xcfe6f2,roughness:.28,metalness:0,emissive:0x7fa6c0,emissiveIntensity:.45,transparent:true,opacity:.72,depthWrite:false}),Math.max(1,slabs.length));
  sheets.count = slabs.length;
  sheets.frustumCulled = false;
  sheets.visible = false;
  scene.add(sheets);
  let ice = -1;
  function freeze(amount) {
    if (Math.abs(amount-ice) < .02) return;
    ice = amount;
    const m = new T.Matrix4(), q = new T.Quaternion(), p = new T.Vector3(), s = new T.Vector3();
    slabs.forEach((k,i) => {
      q.setFromAxisAngle(new T.Vector3(0,1,0),k.yaw);
      m.compose(p.set(k.x,.015,-k.y),q,s.set(k.r*amount,1,k.r*amount*.8));
      sheets.setMatrixAt(i,m);
    });
    sheets.instanceMatrix.needsUpdate = true;
  }

  // The keepsake lamp is held in front of the camera while its page is open and turns with the page's choice.
  const held = lamp.scene.clone(true), heldMaterial = material.clone();
  heldMaterial.fog = false;
  held.traverse(o => { if (o.isMesh) o.material = heldMaterial; });
  const heldSize = new T.Box3().setFromObject(held).getSize(new T.Vector3()).y || .49;
  held.scale.setScalar(.3/heldSize);
  held.visible = false;
  let turned = 0;

  let want = 0;

  // `state`: player (position), camera, hours, zone, quality ('laptop', 'phone' or 'low'), time, dt.
  function update({player, camera, hours, zone, level, dt, quality = level, time, fine = false, keep = null, scale = 1}) {
    const on = open();
    group.visible = on;
    tree.visible = on;
    if (boatLamps) boatLamps.visible = on;
    const showing = on && keep !== null;
    if (showing && !held.parent) { if (!camera.parent) scene.add(camera); camera.add(held); held.position.set(.58,-.12,-.85); }
    held.visible = showing;
    if (showing) {
      turned += (keep.turn*Math.PI/2-turned)*(1-Math.exp(-dt*7));
      held.rotation.set(.18,turned+Math.sin(time*.8)*.12,0);
      heldMaterial.emissiveIntensity = .9;
    }
    const near2 = Math.hypot(player.x-bay.x[0],player.z+(bay.y[0]+bay.y[1])/2) < 140;
    sheets.visible = on && near2;
    if (sheets.visible) freeze(lit(hours) ? 1 : .35);
    if (!on) { want = 0; return; }
    const close = Math.hypot(group.position.x-player.x,group.position.z-player.z) < nearRange[level === 'laptop' ? 'laptop' : 'phone'];
    near.scene.visible = close;
    far.scene.visible = !close;
    const night = lit(hours), pulse = night ? 3.2+.35*Math.sin(time*2.1) : .25;
    material.emissiveIntensity = pulse;
    glow.intensity = night ? 9 : 0;
    // Snow falls only where the cold snap reaches, and at night more of it.
    const cold = coldZones.includes(zone);
    // How much snow the shared near-weather layer is asked for: a cold snap and its night, or fine snow in light rain.
    want = cold ? Math.min(1,(fine ? 1 : night ? 1 : .6)*scale)*(quality === 'low' ? .5 : 1) : 0;
  }
  return {group,tree,sheets,held,get snow() { return want; },hang,update,lantern:{geometry:bulb.geometry,material},get lit() { return material.emissiveIntensity; },dispose() { scene.remove(group,sheets); }};
}
