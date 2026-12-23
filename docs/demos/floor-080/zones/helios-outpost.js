import { arcWall, box, circle } from "./collision-shapes.js?v=f1a";
// 主城（赫利奧斯破雲站）：剪影、防風穹頂、道具。從 index.html 原樣搬來。
import * as THREE from "three";
import { camera, ctx, moodUniforms, scene, state } from "../core/ctx.js?v=f1a";
import { TD_LIGHT, tdAttachLight } from "../lighting.js?v=f1a";
import { pbrMats, tdPropLoader } from "../materials.js?v=f1a";
import { addCollider, clearColliders } from "../collision.js?v=f1a";
import { HALL, TD_HALL_PLAN, tdHallInside, tdHallPlaceOk } from "./helios-outpost/ember-hall.js?v=f1a";
import { buildMotionActors } from "../actors.js?v=f1a";
import { TIER_CFG } from "../tier.js?v=f1a";

// 建築剪影（程序化屋頂、煙囪、外掛管線、屋頂桁架、齒輪中樞外牆設備）
let townSilhouetteGroup = null;
function tdHashId(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h / 4294967296;
}
function mergeTriBuffers(geos) {
  const nonIdx = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  let totalVerts = 0;
  for (const g of nonIdx) totalVerts += g.attributes.position.count;
  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);
  let off = 0;
  for (const g of nonIdx) {
    const p = g.attributes.position.array;
    const n = g.attributes.normal?.array;
    const u = g.attributes.uv?.array;
    const cnt = g.attributes.position.count;
    pos.set(p, off * 3);
    if (n) norm.set(n, off * 3);
    if (u) uv.set(u, off * 2);
    off += cnt;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(norm, 3));
  out.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  out.computeVertexNormals();
  return out;
}

function buildTownSilhouettes() {
  if (townSilhouetteGroup) {
    scene.remove(townSilhouetteGroup);
    townSilhouetteGroup.traverse((o) => {
      if (o.isMesh || o.isInstancedMesh) o.geometry?.dispose();
    });
    townSilhouetteGroup = null;
  }
  townSilhouetteGroup = new THREE.Group();
  townSilhouetteGroup.name = "TD4f_TownSilhouettes";
  scene.add(townSilhouetteGroup);

  const townY = 0.4;
  const helios = ctx.runtime.zones?.helios || { x: 0, y: -740, r: 300 };
  const blocks = Array.isArray(helios.townLayout?.blocks) ? helios.townLayout.blocks : [];

  const roofGeos = [];
  const chimneys = []; // { x, y, z, r, h }
  const pipes = []; // { x, y, z, r, len, rx, ry, rz }
  const brackets = []; // { x, y, z, ry }
  const roofTrusses = []; // { x, y, z, sx, sy, sz, ry }

  for (const b of blocks) {
    const id = String(b.id || "blk");
    if (id === "ember-pavilion") continue;
    const bx = Number(b.center?.x);
    const by = Number(b.center?.y);
    const bh = Number(b.height_m) || 10.0;
    const topY = townY + bh;
    if (!Number.isFinite(bx) || !Number.isFinite(by)) continue;

    // 測風塔：圓形塔不加屋頂，改加頂部風速計桁架
    if (id === "wind-tower" || (!b.size_m && b.radius_m)) {
      roofTrusses.push({ x: bx, y: topY + 1.8, z: -by, sx: 4.5, sy: 3.6, sz: 4.5, ry: 0 });
      continue;
    }

    const sx = Number(b.size_m?.x);
    const sy = Number(b.size_m?.y);
    if (!Number.isFinite(sx) || !Number.isFinite(sy)) continue;
    const hVal = tdHashId(id);
    const isDock = /caravan-dock|dock|碼頭/i.test(id);
    const roofType = isDock ? 2 : (hVal < 0.40 ? 0 : (hVal < 0.75 ? 1 : 2)); // 0=單斜, 1=雙斜, 2=筒形拱頂

    const longX = sx >= sy;
    const longL = longX ? sx : sy;
    const shortW = longX ? sy : sx;
    let roofPeakH = 0.0;

    if (roofType === 0) {
      // 單斜屋頂：8° 朝背風側（+x/+z）傾斜，出簷 0.6 m
      const wE = sx + 1.2;
      const dE = sy + 1.2;
      const drop = Math.tan(THREE.MathUtils.degToRad(8.0)) * shortW;
      roofPeakH = drop;
      const box = new THREE.BoxGeometry(wE, 0.35, dE);
      box.rotateZ(longX ? 0 : -THREE.MathUtils.degToRad(8.0));
      box.rotateX(longX ? THREE.MathUtils.degToRad(8.0) : 0);
      box.translate(bx, topY + drop * 0.5, -by);
      roofGeos.push(box);
    } else if (roofType === 1) {
      // 雙斜屋頂：22° 坡度，屋脊沿長邊，出簷 0.6 m
      const ridgeH = Math.tan(THREE.MathUtils.degToRad(22.0)) * (shortW * 0.5);
      roofPeakH = ridgeH;
      const halfSpan = shortW * 0.5 + 0.6;
      const slopeLen = Math.hypot(halfSpan, ridgeH);
      const slopeAng = Math.atan2(ridgeH, halfSpan);
      for (const sgn of [-1, 1]) {
        const panel = longX
          ? new THREE.BoxGeometry(longL + 1.2, 0.3, slopeLen)
          : new THREE.BoxGeometry(slopeLen, 0.3, longL + 1.2);
        if (longX) {
          panel.rotateX(sgn * slopeAng);
          panel.translate(bx, topY + ridgeH * 0.5, -by + sgn * halfSpan * 0.5);
        } else {
          panel.rotateZ(-sgn * slopeAng);
          panel.translate(bx + sgn * halfSpan * 0.5, topY + ridgeH * 0.5, -by);
        }
        roofGeos.push(panel);
      }
      // 山牆
      const gableW = shortW;
      for (const endSgn of [-1, 1]) {
        const gBox = longX
          ? new THREE.BoxGeometry(0.4, ridgeH * 0.75, gableW * 0.72)
          : new THREE.BoxGeometry(gableW * 0.72, ridgeH * 0.75, 0.4);
        if (longX) gBox.translate(bx + endSgn * (longL * 0.5 - 0.2), topY + ridgeH * 0.38, -by);
        else gBox.translate(bx, topY + ridgeH * 0.38, -by + endSgn * (longL * 0.5 - 0.2));
        roofGeos.push(gBox);
      }
    } else {
      // 筒形拱頂：矢高 = 短邊 × 0.22
      const sag = shortW * 0.22;
      roofPeakH = sag;
      const arch = new THREE.CylinderGeometry(shortW * 0.5, shortW * 0.5, longL + 0.8, 12, 1, false, 0, Math.PI);
      arch.rotateZ(Math.PI * 0.5);
      if (!longX) arch.rotateY(Math.PI * 0.5);
      arch.scale(1.0, (sag / (shortW * 0.5)), 1.0);
      arch.translate(bx, topY, -by);
      roofGeos.push(arch);
    }

    // 煙囪（依面積 1..3 根，Ø0.8..1.4 m，高出屋頂 3..6 m）
    const area = sx * sy;
    const nChim = area < 600 ? 1 : (area <= 1500 ? 2 : 3);
    for (let ci = 0; ci < nChim; ci++) {
      const u = (ci + 0.5) / nChim - 0.5;
      const cx = bx + (longX ? u * sx * 0.55 : (ci % 2 === 0 ? -sx * 0.2 : sx * 0.2));
      const cz = -by + (longX ? (ci % 2 === 0 ? -sy * 0.2 : sy * 0.2) : u * sy * 0.55);
      const chH = 3.0 + ((hVal * 10 + ci * 1.7) % 3.0);
      const chR = 0.4 + ((hVal * 7 + ci * 0.3) % 0.3);
      chimneys.push({ x: cx, y: topY + roofPeakH * 0.4, z: cz, r: chR, h: chH });
    }

    // 外掛管線（2..4 根，Ø0.3 m，僅裝在背風面 +x / +z 與側面，避開迎風面）
    const nPipes = 2 + Math.floor((hVal * 10) % 3);
    for (let pi = 0; pi < nPipes; pi++) {
      const onEast = (pi % 2 === 0);
      const px = onEast ? (bx + sx * 0.5 + 0.22) : (bx + ((pi / nPipes) - 0.5) * sx * 0.7);
      const pz = onEast ? (-by + ((pi / nPipes) - 0.5) * sy * 0.7) : (-by + sy * 0.5 + 0.22);
      const vLen = bh - 0.6;
      pipes.push({ x: px, y: townY + vLen * 0.5, z: pz, r: 0.15, len: vLen, rx: 0, ry: 0, rz: 0 });
      for (let byP = townY + 1.5; byP < topY - 1.0; byP += 3.0) {
        brackets.push({ x: px, y: byP, z: pz, ry: onEast ? 0 : Math.PI * 0.5 });
      }
      const hLen = 4.0 + ((pi * 1.3) % 2.0);
      pipes.push({
        x: onEast ? (px + hLen * 0.5) : px,
        y: topY - 0.8,
        z: onEast ? pz : (pz + hLen * 0.5),
        r: 0.15, len: hLen,
        rx: onEast ? 0 : Math.PI * 0.5, ry: 0, rz: onEast ? Math.PI * 0.5 : 0,
      });
    }

    // 屋頂桁架（30% 建築加 3 m 高鋼桁架）或碼頭門型吊車（18 m 高）
    if (isDock) {
      const span = shortW + 4.0;
      const gH = 18.0;
      for (const sgn of [-1, 1]) {
        roofTrusses.push({ x: bx - longL * 0.15, y: townY + gH * 0.5, z: -by + sgn * span * 0.5, sx: 1.4, sy: gH, sz: 1.4, ry: 0 });
      }
      roofTrusses.push({ x: bx - longL * 0.15, y: townY + gH, z: -by, sx: 2.0, sy: 2.4, sz: span + 1.6, ry: 0 });
    } else if ((hVal * 10) % 1.0 < 0.30) {
      roofTrusses.push({ x: bx, y: topY + roofPeakH + 1.5, z: -by, sx: Math.min(8.0, sx * 0.4), sy: 3.0, sz: 1.2, ry: 0 });
    }
  }

  // 1. 屋頂合併為 1 個 BufferGeometry（1 draw call，套用 hullTown，參與 bakeRoofMap）
  if (roofGeos.length > 0) {
    const mergedRoof = mergeTriBuffers(roofGeos);
    const roofMesh = new THREE.Mesh(mergedRoof, pbrMats.hullTown);
    roofMesh.castShadow = true;
    roofMesh.receiveShadow = true;
    townSilhouetteGroup.add(roofMesh);
  }

  // 2. 煙囪（1 InstancedMesh，含帽緣，參與 bakeRoofMap）
  if (chimneys.length > 0) {
    const shaft = new THREE.CylinderGeometry(1.0, 1.0, 1.0, 10);
    shaft.translate(0, 0.5, 0);
    const cap = new THREE.CylinderGeometry(1.35, 1.35, 0.08, 10);
    cap.translate(0, 1.0, 0);
    const chGeo = mergeTriBuffers([shaft, cap]);
    const chMesh = new THREE.InstancedMesh(chGeo, pbrMats.instancedSteel, chimneys.length);
    chMesh.castShadow = true;
    chMesh.receiveShadow = true;
    const d = new THREE.Object3D();
    chimneys.forEach((c, i) => {
      d.position.set(c.x, c.y, c.z);
      d.rotation.set(0, 0, 0);
      d.scale.set(c.r, c.h, c.r);
      d.updateMatrix();
      chMesh.setMatrixAt(i, d.matrix);
    });
    chMesh.instanceMatrix.needsUpdate = true;
    townSilhouetteGroup.add(chMesh);
  }

  // 3. 齒輪中樞圓筒外牆設備（24 根 Ø0.8 m 垂直管線 + 6 組外露齒輪 + 8 條配重鏈）
  const gw = ctx.runtime.zones?.gearwork || { x: 0, y: 680, r: 160 };
  const gwX = gw.x, gwZ = -gw.y, gwR = (gw.r || 160) + 0.5;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    pipes.push({
      x: gwX + Math.cos(a) * gwR, y: 32.0, z: gwZ + Math.sin(a) * gwR,
      r: 0.4, len: 64.0, rx: 0, ry: 0, rz: 0,
    });
  }

  if (pipes.length > 0) {
    const pMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 8), pbrMats.instancedSteel, pipes.length);
    pMesh.castShadow = true;
    pMesh.receiveShadow = true;
    pMesh.userData.tdSkipRoofBake = true;
    const d = new THREE.Object3D();
    pipes.forEach((p, i) => {
      d.position.set(p.x, p.y, p.z);
      d.rotation.set(p.rx, p.ry, p.rz);
      d.scale.set(p.r, p.len, p.r);
      d.updateMatrix();
      pMesh.setMatrixAt(i, d.matrix);
    });
    pMesh.instanceMatrix.needsUpdate = true;
    townSilhouetteGroup.add(pMesh);
  }

  if (brackets.length > 0) {
    const bMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.4, 0.3), pbrMats.instancedSteel, brackets.length);
    bMesh.castShadow = false;
    bMesh.receiveShadow = true;
    bMesh.userData.tdSkipRoofBake = true;
    const d = new THREE.Object3D();
    brackets.forEach((b, i) => {
      d.position.set(b.x, b.y, b.z);
      d.rotation.set(0, b.ry, 0);
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      bMesh.setMatrixAt(i, d.matrix);
    });
    bMesh.instanceMatrix.needsUpdate = true;
    townSilhouetteGroup.add(bMesh);
  }

  if (roofTrusses.length > 0) {
    const rtMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), pbrMats.instancedGirderWarren, roofTrusses.length);
    rtMesh.castShadow = true;
    rtMesh.receiveShadow = true;
    rtMesh.userData.tdSkipRoofBake = true;
    const d = new THREE.Object3D();
    roofTrusses.forEach((t, i) => {
      d.position.set(t.x, t.y, t.z);
      d.rotation.set(0, t.ry, 0);
      d.scale.set(t.sx, t.sy, t.sz);
      d.updateMatrix();
      rtMesh.setMatrixAt(i, d.matrix);
    });
    rtMesh.instanceMatrix.needsUpdate = true;
    townSilhouetteGroup.add(rtMesh);
  }

  // 6 組外露齒輪（ExtrudeGeometry 程序化齒形輪廓擠出 1.2 m 厚，Ø12..24 m）
  {
    const gearShape = new THREE.Shape();
    const teeth = 28;
    const rIn = 0.88, rOut = 1.0;
    for (let ti = 0; ti < teeth; ti++) {
      const a0 = (ti / teeth) * Math.PI * 2;
      const a1 = ((ti + 0.35) / teeth) * Math.PI * 2;
      const a2 = ((ti + 0.50) / teeth) * Math.PI * 2;
      const a3 = ((ti + 0.85) / teeth) * Math.PI * 2;
      if (ti === 0) gearShape.moveTo(Math.cos(a0) * rIn, Math.sin(a0) * rIn);
      else gearShape.lineTo(Math.cos(a0) * rIn, Math.sin(a0) * rIn);
      gearShape.lineTo(Math.cos(a1) * rOut, Math.sin(a1) * rOut);
      gearShape.lineTo(Math.cos(a2) * rOut, Math.sin(a2) * rOut);
      gearShape.lineTo(Math.cos(a3) * rIn, Math.sin(a3) * rIn);
    }
    gearShape.closePath();
    const gearGeo = new THREE.ExtrudeGeometry(gearShape, { depth: 1.2, bevelEnabled: false });
    gearGeo.translate(0, 0, -0.6);
    const gMesh = new THREE.InstancedMesh(gearGeo, pbrMats.instancedSteel, 6);
    gMesh.castShadow = true;
    gMesh.receiveShadow = true;
    gMesh.userData.tdSkipRoofBake = true;
    const d = new THREE.Object3D();
    for (let gi = 0; gi < 6; gi++) {
      const ang = THREE.MathUtils.degToRad(25 + gi * 55);
      const rad = 6.0 + (gi % 3) * 3.0; // 半徑 6..12 m (Ø12..24 m)
      d.position.set(gwX + Math.cos(ang) * (gwR + 0.4), 16.0 + (gi % 2) * 24.0, gwZ + Math.sin(ang) * (gwR + 0.4));
      d.rotation.set(0, -ang + Math.PI * 0.5, 0);
      d.scale.set(rad, rad, 1.0);
      d.updateMatrix();
      gMesh.setMatrixAt(gi, d.matrix);
    }
    gMesh.instanceMatrix.needsUpdate = true;
    townSilhouetteGroup.add(gMesh);
  }

  // 8 條垂直配重鏈（y = 10..62 m，shader 鏈節紋）
  {
    const chMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 52.0, 0.45), pbrMats.gearChain, 8);
    chMesh.castShadow = true;
    chMesh.receiveShadow = true;
    chMesh.userData.tdSkipRoofBake = true;
    const d = new THREE.Object3D();
    for (let ci = 0; ci < 8; ci++) {
      const ang = (ci / 8) * Math.PI * 2 + 0.2;
      d.position.set(gwX + Math.cos(ang) * (gwR + 0.35), 36.0, gwZ + Math.sin(ang) * (gwR + 0.35));
      d.rotation.set(0, -ang + Math.PI * 0.5, 0);
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      chMesh.setMatrixAt(ci, d.matrix);
    }
    chMesh.instanceMatrix.needsUpdate = true;
    townSilhouetteGroup.add(chMesh);
  }
  buildHeliosDome();
}

// 赫利奧斯防風穹頂（半徑 300 m、頂高 42 m、36 經線×8 緯線鋼肋 + 磨砂玻璃 + 南端 24×18 m 防風門框）
let heliosDomeGroup = null;

function buildHeliosDome() {
  if (heliosDomeGroup) {
    scene.remove(heliosDomeGroup);
    heliosDomeGroup.traverse((o) => {
      if (o.isMesh || o.isInstancedMesh) o.geometry?.dispose();
    });
    heliosDomeGroup = null;
  }
  heliosDomeGroup = new THREE.Group();
  heliosDomeGroup.name = "TD4g_HeliosDome";
  scene.add(heliosDomeGroup);

  const helios = ctx.runtime.zones?.helios || { x: 0, y: -740, r: 300 };
  const cx = helios.x;
  const cz = -helios.y; // +740
  const baseR = helios.r || 300.0;
  const topZ = 42.0;
  const sphR = (baseR * baseR + topZ * topZ) / (2.0 * topZ); // 1092.4286 m
  const sphYc = topZ - sphR; // -1050.4286 m
  const thetaMax = Math.asin(baseR / sphR);

  const ptOnDome = (r, azRad) => {
    const y = sphYc + Math.sqrt(Math.max(0.0, sphR * sphR - r * r));
    return new THREE.Vector3(cx + r * Math.sin(azRad), y, cz + r * Math.cos(azRad));
  };

  // 1. 鋼肋（36 經線 × 8 緯線，約 1,600 實例，1 draw call，castShadow=true，參與 bakeRoofMap）
  const ribSegs = [];
  const nMeridians = 36;
  const nRings = 8;
  const subPerMeridian = 24;

  for (let mi = 0; mi < nMeridians; mi++) {
    const az = (mi / nMeridians) * Math.PI * 2.0; // az=0 為正南 (+Z)
    // 使用者回報（12-19）：原本整根正南經線都拿掉，南側留下 20° 寬、從頂到緣都沒有鋼肋的玻璃帶，從 H1 抬頭看是一大片發亮的平面。
    // 改成只在南端開口內拿掉（下面逐段的開口判斷），開口外照常有肋。
    for (let si = 0; si < subPerMeridian; si++) {
      const r0 = (si / subPerMeridian) * baseR;
      const r1 = ((si + 1) / subPerMeridian) * baseR;
      const p0 = ptOnDome(r0, az);
      const p1 = ptOnDome(r1, az);
      if (p0.z > cz + 250 && Math.abs(p0.x - cx) < 12.0 && p0.y < 18.0) continue;
      ribSegs.push({ p0, p1 });
    }
  }
  const ringSegs = 72;
  for (let ri = 1; ri <= nRings; ri++) {
    const r = (ri / nRings) * baseR;
    for (let si = 0; si < ringSegs; si++) {
      const az0 = (si / ringSegs) * Math.PI * 2.0;
      const az1 = ((si + 1) / ringSegs) * Math.PI * 2.0;
      const p0 = ptOnDome(r, az0);
      const p1 = ptOnDome(r, az1);
      const midZ = (p0.z + p1.z) * 0.5;
      const midX = (p0.x + p1.x) * 0.5;
      const midY = (p0.y + p1.y) * 0.5;
      if (midZ > cz + 250 && Math.abs(midX - cx) < 12.0 && midY < 18.0) continue;
      ribSegs.push({ p0, p1 });
    }
  }

  // 南端開口在玻璃上切出的缺口（|x| < 12、z > cz + 250）原本邊緣沒有鋼材，玻璃直接斷在半空中。
  // 沿缺口兩側和內側端各補一根肋，讓玻璃收在鋼框上（跟其他格子一樣）。
  {
    const slotZ0 = cz + 250.0;
    const onDomeXZ = (x, z) => {
      const r = Math.hypot(x - cx, z - cz);
      return new THREE.Vector3(x, sphYc + Math.sqrt(Math.max(0.0, sphR * sphR - r * r)), z);
    };
    const zEnd = cz + Math.sqrt(Math.max(0.0, baseR * baseR - 12.0 * 12.0)); // x = ±12 碰到圓頂外緣的位置
    const nSide = 4;
    for (const sx of [-12.0, 12.0]) {
      for (let k = 0; k < nSide; k++) {
        const z0 = slotZ0 + (zEnd - slotZ0) * (k / nSide);
        const z1 = slotZ0 + (zEnd - slotZ0) * ((k + 1) / nSide);
        ribSegs.push({ p0: onDomeXZ(cx + sx, z0), p1: onDomeXZ(cx + sx, z1) });
      }
    }
    ribSegs.push({ p0: onDomeXZ(cx - 12.0, slotZ0), p1: onDomeXZ(cx + 12.0, slotZ0) });
  }

  // 加上南端 24 × 18 m 鋼製防風門框（左右門柱 + 門楣）
  ribSegs.push({ p0: new THREE.Vector3(cx - 12.0, 0.0, cz + baseR - 1.0), p1: new THREE.Vector3(cx - 12.0, 18.0, cz + baseR - 1.0), thick: 1.8 });
  ribSegs.push({ p0: new THREE.Vector3(cx + 12.0, 0.0, cz + baseR - 1.0), p1: new THREE.Vector3(cx + 12.0, 18.0, cz + baseR - 1.0), thick: 1.8 });
  ribSegs.push({ p0: new THREE.Vector3(cx - 13.0, 18.0, cz + baseR - 1.0), p1: new THREE.Vector3(cx + 13.0, 18.0, cz + baseR - 1.0), thick: 2.2 });

  if (ribSegs.length > 0) {
    const ribMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1.0, 1.6, 1.0), pbrMats.instancedSteel, ribSegs.length);
    ribMesh.castShadow = true;
    ribMesh.receiveShadow = true;
    const d = new THREE.Object3D();
    const dir = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const zAxis = new THREE.Vector3(0, 0, 1);
    ribSegs.forEach((s, i) => {
      dir.subVectors(s.p1, s.p0);
      const len = dir.length();
      if (len < 1e-4) return;
      dir.divideScalar(len);
      q.setFromUnitVectors(zAxis, dir);
      d.position.copy(s.p0).add(s.p1).multiplyScalar(0.5);
      d.quaternion.copy(q);
      const wScale = s.thick || 1.0;
      d.scale.set(wScale, wScale, len + 0.2);
      d.updateMatrix();
      ribMesh.setMatrixAt(i, d.matrix);
    });
    ribMesh.instanceMatrix.needsUpdate = true;
    heliosDomeGroup.add(ribMesh);
  }

  // 2. 磨砂玻璃球冠（64 × 16 段，opacity 0.10, roughness 0.9, depthWrite:false, castShadow:false，不進 bakeRoofMap）
  const glassGeo = new THREE.SphereGeometry(sphR, 64, 16, 0, Math.PI * 2, 0, thetaMax);
  const glassMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0.80, 0.84, 0.88),
    transparent: true,
    opacity: 0.10,
    roughness: 0.90,
    metalness: 0.05,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  glassMat.onBeforeCompile = (shader) => {
    shader.uniforms.uDomeCenter = { value: new THREE.Vector2(cx, cz) };
    shader.vertexShader =
      "varying vec3 vDomeWp;\nvarying vec3 vDomeWn;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvDomeWp = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvDomeWn = normalize(mat3(modelMatrix) * normal);"
      );
    shader.fragmentShader =
      "uniform vec2 uDomeCenter;\nvarying vec3 vDomeWp;\nvarying vec3 vDomeWn;\n" +
      shader.fragmentShader
        .replace(
          "#include <map_fragment>",
          `#include <map_fragment>
          // 南端 24 × 18 m 防風門開口移除玻璃
          if (vDomeWp.z > uDomeCenter.y + 250.0 && abs(vDomeWp.x - uDomeCenter.x) < 12.0 && vDomeWp.y < 18.0) discard;
          float rDome = length(vDomeWp.xz - uDomeCenter);
          float rimFrost = smoothstep(295.0, 300.0, rDome) * 0.20;
          float topSnow = smoothstep(0.60, 0.80, vDomeWn.y) * 0.18;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.78, 0.82), clamp(rimFrost + topSnow, 0.0, 1.0));
          diffuseColor.a = clamp(0.10 + rimFrost + topSnow * 0.5, 0.10, 0.35);`
        );
  };
  // low／mobile／minimal 換成不算燈光的便宜材質。不透明度只有 0.10，完整的標準材質（4 盞點光、太陽、環境反射）是白花；
  // 而且「透明＋雙面」three 預設畫兩次、每次都設 needsUpdate（每幀重查 shader），forceSinglePass 一次畫完。
  // 顏色由 main.js 每幀設：白天＝霧色的一小部分，夜晚＝固定微亮藍灰（見那裡的註解）；南端開口 discard 和邊緣霜、頂部雪造成的透明度（0.10～0.35）跟原本一樣，
  // 原本那段把顏色往霜色混的部分沒有複製（便宜材質的顏色只由 main.js 決定）
  let glassMesh;
  if (TIER_CFG?.cull) { // 只有 low／mobile／minimal（有 cull 的檔位）；high／medium 不動
    const cheap = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.80, 0.84, 0.88),
      transparent: true,
      opacity: 0.10,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });
    cheap.forceSinglePass = true;
    cheap.onBeforeCompile = (shader) => {
      shader.uniforms.uDomeCenter = { value: new THREE.Vector2(cx, cz) };
      shader.vertexShader =
        "varying vec3 vDomeWp;\nvarying vec3 vDomeWn;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nvDomeWp = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvDomeWn = normalize(mat3(modelMatrix) * normal);"
        );
      shader.fragmentShader =
        "uniform vec2 uDomeCenter;\nvarying vec3 vDomeWp;\nvarying vec3 vDomeWn;\n" +
        shader.fragmentShader.replace(
          "#include <map_fragment>",
          `#include <map_fragment>
          if (vDomeWp.z > uDomeCenter.y + 250.0 && abs(vDomeWp.x - uDomeCenter.x) < 12.0 && vDomeWp.y < 18.0) discard;
          float rDome = length(vDomeWp.xz - uDomeCenter);
          float rimFrost = smoothstep(295.0, 300.0, rDome) * 0.20;
          float topSnow = smoothstep(0.60, 0.80, vDomeWn.y) * 0.18;
          diffuseColor.a = clamp(0.10 + rimFrost + topSnow * 0.5, 0.10, 0.35);`
        );
    };
    glassMesh = new THREE.Mesh(glassGeo, cheap);
    heliosDomeGroup.userData.glassMat = cheap;
  } else {
    glassMesh = new THREE.Mesh(glassGeo, glassMat);
  }
  glassMesh.position.set(cx, sphYc, cz);
  glassMesh.castShadow = false;
  glassMesh.receiveShadow = false;
  glassMesh.userData.tdSkipRoofBake = true;
  heliosDomeGroup.add(glassMesh);
}

// 主城微景觀批次化（InstancedMesh，「有人住」的感覺）
let townPropsGroup = null;
let townAwningMat = null;
let townWarnLightsMesh = null;
let townWarnRedIndices = [];
let townFlagSpecs = [];
let townPropColliders = [];
let townLampHeadTargets = [];
const TOWN_RED_ON_COLOR = new THREE.Color(0xff3a20).multiplyScalar(3.0);
const TOWN_RED_OFF_COLOR = new THREE.Color(0x2a0804);

function buildTownProps() {
  clearColliders("town-glb-props");
  if (townPropsGroup) {
    scene.remove(townPropsGroup);
    townPropsGroup.traverse((o) => {
      if (o.isInstancedMesh) o.geometry?.dispose();
    });
    townPropsGroup = null;
  }
  townWarnLightsMesh = null;
  townWarnRedIndices = [];
  townFlagSpecs = [];
  townLampHeadTargets = [];

  const townY = 0.4;
  const helios = ctx.runtime.zones?.helios || { x: 0, y: -740, r: 300 };
  const layout = helios.townLayout || {};
  const blocks = Array.isArray(layout.blocks) ? layout.blocks : [];
  const gatePlaza = layout.gate_plaza || { center: { x: 0, y: -1017.5 }, size_m: { x: 60, y: 45 } };
  const guideSpacing = Number(ctx.runtime.groundDetails?.anchor_rings_and_guide_posts?.spacing_m) || 24.0;

  // 改寫自 floor-041（michaelthwan, LICENSE-CODE）：固定種子 LCG 亂數產生器
  let seed = 80080;
  const rand = () => {
    seed = (seed * 48271) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const inCentralAvenue = (mx, my, pad = 0.8) =>
    Math.abs(mx) < 4.0 + pad || Math.abs(my + 740.0) < 4.0 + pad;
  const inTownRim = (mx, my, margin = 3.0) => {
    const dx = mx - helios.x;
    const dy = my - helios.y;
    return Math.hypot(dx, dy) <= (helios.r - margin);
  };

  townPropsGroup = new THREE.Group();
  townPropsGroup.name = "TD3d_TownProps";
  scene.add(townPropsGroup);

  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();

  // 收集各類實例資料
  const steelCyls = []; // { x, y, z, r, h, rx, ry, rz }
  const procLampPosts = []; // { x, y, z, ry }
  const steelBoxes = []; // { x, y, z, sx, sy, sz, rx, ry, rz }
  const awnings = []; // { x, y, z, w, ry, color }
  const warnLights = []; // { x, y, z, isRed }
  const halos = []; // { x, y, z, size }
  const stringBulbs = []; // { x, y, z }
  const crates = []; // { x, y, z, ry, color }
  const barrels = []; // { x, y, z, color }

  // 1. 英雄前景組（H1 專用）
  // 燈桿和門框貼著炭盆光源，用跟大廳燈具一樣的深色鐵，才不會整枝被照成白色；只有燈頭自己發光
  const heroIron = new THREE.MeshStandardMaterial({ color: 0x383a3e, roughness: 0.75, metalness: 0.65 });
  tdAttachLight(heroIron);
  const addHeroIron = (geo, list) => {
    const m = new THREE.InstancedMesh(geo, heroIron, list.length);
    m.castShadow = false;
    m.receiveShadow = true;
    list.forEach((s, i) => {
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(0, s.ry || 0, 0);
      dummy.scale.set(s.sx || 1, s.sy || 1, s.sz || 1);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    townPropsGroup.add(m);
  };
  addHeroIron(new THREE.CylinderGeometry(0.07, 0.07, 3.0, 8), [{ x: -14.2, y: townY + 1.5, z: 1006.7 }]);
  halos.push({ x: -14.2, y: townY + 2.6, z: 1006.7, size: 2.0 });
  const beamYaw = Math.atan2(1007.9 - 1005.0, -8.4 - (-9.6));
  addHeroIron(new THREE.BoxGeometry(1, 1, 1), [
    { x: -9.6, y: townY + 2.1, z: 1005.0, sx: 0.18, sy: 4.2, sz: 0.18 },
    { x: -8.4, y: townY + 2.1, z: 1007.9, sx: 0.18, sy: 4.2, sz: 0.18 },
    { x: -9.0, y: townY + 4.1, z: 1006.45, sx: 3.2, sy: 0.22, sz: 0.18, ry: -beamYaw },
  ]);

  // 2 & 3. 建築物衍生：防風帆布棚、桁架斜撐、窗帶光暈、店門口貨箱
  const awningPalette = [0x6e2f26, 0x8a6a2e, 0x3d4a55, 0x4f5a3a];
  const cratePalette = [0x4a4e3a, 0x5c4632];
  const barrelPalette = [0x37404a, 0x6b3a1e];
  let awningIdx = 0;

  for (const b of blocks) {
    if (b.id === "ember-pavilion") continue;
    const bx = Number(b.center?.x);
    const by = Number(b.center?.y);
    const sx = Number(b.size_m?.x);
    const sy = Number(b.size_m?.y);
    const bh = Number(b.height_m) || 10.0;
    if (!Number.isFinite(bx) || !Number.isFinite(by) || !Number.isFinite(sx) || !Number.isFinite(sy)) continue;

    // 判斷面向最近大道（x=0 或 my=-740）的那一面
    const distNS = Math.abs(bx);
    const distEW = Math.abs(by + 740.0);
    const faceNS = distNS <= distEW;
    const faceDir = faceNS ? (bx >= 0 ? -1 : 1) : (by >= -740.0 ? -1 : 1);
    const faceWidth = faceNS ? sy : sx;
    const faceDepth = faceNS ? sx : sy;

    // 防風帆布棚（面向大道的建築／商店，以及碼頭 2 個）
    const isDock = /dock|pier|berth|wharf|碼頭|泊/i.test(`${b.id || ""} ${b.name_zh || ""} ${b.role || ""}`);
    const awningCount = isDock ? 2 : 1;
    const aw = Math.min(8.0, faceWidth * 0.5);
    for (let ai = 0; ai < awningCount; ai++) {
      const alongOff = awningCount === 2 ? (ai === 0 ? -faceWidth * 0.22 : faceWidth * 0.22) : 0;
      const mx = faceNS ? (bx + faceDir * (sx * 0.5 + 1.05)) : (bx + alongOff);
      const my = faceNS ? (by + alongOff) : (by + faceDir * (sy * 0.5 + 1.05));
      if (!inCentralAvenue(mx, my, 1.0)) {
        const ry = faceNS ? (faceDir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5) : (faceDir > 0 ? Math.PI : 0);
        awnings.push({
          x: mx, y: townY + 3.2, z: -my, w: isDock ? Math.min(6.0, aw) : aw, ry,
          color: awningPalette[awningIdx++ % awningPalette.length],
        });
      }
    }

    // 桁架斜撐（每棟建築兩個短邊牆面各 1 組 X，共 2 根/面）
    const xShort = sx <= sy;
    const shortSpan = xShort ? sx : sy;
    const longHalf = (xShort ? sy : sx) * 0.5 + 0.12;
    const braceH = Math.min(bh - 0.4, 8.0);
    const diagLen = Math.hypot(shortSpan * 0.85, braceH);
    const tilt = Math.atan2(shortSpan * 0.85, braceH);
    for (const endSign of [-1, 1]) {
      const mx = xShort ? bx : (bx + endSign * longHalf);
      const my = xShort ? (by + endSign * longHalf) : by;
      const baseRy = xShort ? 0 : Math.PI * 0.5;
      steelBoxes.push({ x: mx, y: townY + braceH * 0.5, z: -my, sx: 0.22, sy: diagLen, sz: 0.22, rx: 0, ry: baseRy, rz: tilt });
      steelBoxes.push({ x: mx, y: townY + braceH * 0.5, z: -my, sx: 0.22, sy: diagLen, sz: 0.22, rx: 0, ry: baseRy, rz: -tilt });
    }

    // 窗帶中心每 12 m 一個光暈
    const nWin = Math.max(1, Math.floor(faceWidth / 12.0));
    for (let wi = 0; wi < nWin; wi++) {
      const u = (wi + 0.5) / nWin - 0.5;
      const mx = faceNS ? (bx + faceDir * (sx * 0.5 + 0.35)) : (bx + u * faceWidth * 0.8);
      const my = faceNS ? (by + u * faceWidth * 0.8) : (by + faceDir * (sy * 0.5 + 0.35));
      halos.push({ x: mx, y: townY + Math.min(bh * 0.5, 4.2), z: -my, size: 1.4 });
    }

    // 每間門口 2～3 個貨箱／油桶
    const frontCount = 2 + Math.floor(rand() * 2);
    for (let ci = 0; ci < frontCount; ci++) {
      const along = (rand() - 0.5) * Math.max(2.0, faceWidth - 4.0);
      const out = faceDepth * 0.5 + 0.9 + rand() * 0.9;
      const mx = faceNS ? (bx + faceDir * out) : (bx + along);
      const my = faceNS ? (by + along) : (by + faceDir * out);
      if (inCentralAvenue(mx, my, 1.2) || !inTownRim(mx, my, 4.0)) continue;
      if (rand() < 0.72) {
        crates.push({
          x: mx, y: townY + 0.4, z: -my, ry: rand() * Math.PI,
          color: cratePalette[Math.floor(rand() * cratePalette.length)],
        });
      } else {
        barrels.push({
          x: mx, y: townY + 0.45, z: -my,
          color: barrelPalette[Math.floor(rand() * barrelPalette.length)],
        });
      }
    }
  }

  // 4. 警示燈柱（大道兩側每 24 m 距離邊緣 1.0 m = ±9.0 m；轉移門廣場四角各 1 根；燈頭全為暖色，紅燈與旗子移到獨立旗桿）
  const plazaLampVecs = [];
  const addWarnPost = (mx, my, isPlaza = false) => {
    if (inCentralAvenue(mx, my, 0.5) || !inTownRim(mx, my, 3.0)) return;
    const ry = (Math.abs(mx) >= Math.abs(my + 740.0)) ? (mx > 0 ? -Math.PI * 0.5 : Math.PI * 0.5) : (my > -740.0 ? Math.PI : 0);
    procLampPosts.push({ x: mx, y: townY, z: -my, ry });
    townLampHeadTargets.push({ x: mx, y: townY + 3.95, z: -my });
    halos.push({ x: mx, y: townY + 3.95, z: -my, size: 1.0 });
    if (isPlaza && plazaLampVecs.length < 4) {
      plazaLampVecs.push(new THREE.Vector3(mx, townY + 3.95, -my));
    }
  };
  for (let my = -1020; my <= -460; my += guideSpacing) {
    if (Math.abs(my + 740.0) < 11.0) continue; // 避開十字路口
    addWarnPost(-9.0, my);
    addWarnPost(9.0, my);
  }
  for (let mx = -276; mx <= 276; mx += guideSpacing) {
    if (Math.abs(mx) < 11.0) continue;
    addWarnPost(mx, -740.0 - 9.0);
    addWarnPost(mx, -740.0 + 9.0);
  }
  const gpCx = Number(gatePlaza.center?.x) || 0;
  const gpCy = Number(gatePlaza.center?.y) || -1017.5;
  const gpHx = (Number(gatePlaza.size_m?.x) || 60) * 0.5 - 3.0;
  const gpHy = (Number(gatePlaza.size_m?.y) || 45) * 0.5 - 2.0;
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      addWarnPost(gpCx + sx * gpHx, gpCy + sy * gpHy, true);
    }
  }
  TD_LIGHT.uTdLampY.value = townY + 3.95;
  for (let i = 0; i < 4; i++) {
    if (plazaLampVecs[i]) TD_LIGHT.uTdPlazaLamps.value[i].copy(plazaLampVecs[i]);
    else TD_LIGHT.uTdPlazaLamps.value[i].set(0, -1000, 0);
  }

  // 獨立旗桿（大道西側兩燈中點、十字街北側兩燈中點、轉移門廣場兩側）與桿頂紅色警示燈
  const flagPoleCoords = [];
  for (let my = -1020 + 12; my <= -460; my += 48) {
    if (Math.abs(my + 740.0) < 14.0 || !inTownRim(-9.0, my, 3.0)) continue;
    flagPoleCoords.push({ mx: -9.0, my });
  }
  for (let mx = -276 + 12; mx <= 276; mx += 48) {
    if (Math.abs(mx) < 14.0 || !inTownRim(mx, -740.0 + 9.0, 3.0)) continue;
    flagPoleCoords.push({ mx, my: -740.0 + 9.0 });
  }
  for (const sx of [-1, 1]) {
    const fpx = sx * 26.0, fpy = -1017.5;
    if (inTownRim(fpx, fpy, 3.0)) flagPoleCoords.push({ mx: fpx, my: fpy, needPlaceOk: true });
  }

  // 6. 纜繩＋燈串（橫跨兩條大道，每 36 m 一條，8 段垂度 = 跨距 × 0.04，每 1.5 m 一顆燈泡）
  const addCatenary = (x1, y1, z1, x2, y2, z2) => {
    const span = Math.hypot(x2 - x1, z2 - z1);
    const sag = span * 0.04;
    const segs = 8;
    const up = new THREE.Vector3(0, 1, 0);
    const dir = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs;
      const t1 = (i + 1) / segs;
      const ax = x1 + (x2 - x1) * t0;
      const az = z1 + (z2 - z1) * t0;
      const ay = y1 + (y2 - y1) * t0 - 4.0 * sag * t0 * (1.0 - t0);
      const bx = x1 + (x2 - x1) * t1;
      const bz = z1 + (z2 - z1) * t1;
      const by = y1 + (y2 - y1) * t1 - 4.0 * sag * t1 * (1.0 - t1);
      dir.set(bx - ax, by - ay, bz - az);
      const len = dir.length();
      if (len < 1e-4) continue;
      dir.divideScalar(len);
      q.setFromUnitVectors(up, dir);
      e.setFromQuaternion(q, "XYZ");
      steelCyls.push({
        x: (ax + bx) * 0.5, y: (ay + by) * 0.5, z: (az + bz) * 0.5,
        r: 0.015, h: len, rx: e.x, ry: e.y, rz: e.z,
      });
    }
    const nBulbs = Math.max(2, Math.floor(span / 1.5));
    for (let bi = 1; bi < nBulbs; bi++) {
      const t = bi / nBulbs;
      stringBulbs.push({
        x: x1 + (x2 - x1) * t,
        y: y1 + (y2 - y1) * t - 4.0 * sag * t * (1.0 - t) - 0.06,
        z: z1 + (z2 - z1) * t,
      });
    }
  };
  for (let my = -990; my <= -480; my += 36.0) {
    if (Math.abs(my + 740.0) < 12.0) continue;
    addCatenary(-9.0, townY + 4.0, -my, 9.0, townY + 4.0, -my);
  }
  for (let mx = -252; mx <= 252; mx += 36.0) {
    if (Math.abs(mx) < 12.0) continue;
    addCatenary(mx, townY + 4.0, 740.0 - 9.0, mx, townY + 4.0, 740.0 + 9.0);
  }

  // 7. 碼頭周圍 40 個貨箱／油桶（對齊 town_layout.blocks 的 caravan-dock，由底座 lv=0 往上疊層，零浮空、避開中央 8 m）
  const dockBlock = blocks.find((b) => /caravan-dock|dock|碼頭/i.test(`${b.id || ""} ${b.name_zh || ""}`));
  const dockCx = Number(dockBlock?.center?.x) || 155.0;
  const dockCy = Number(dockBlock?.center?.y) || -670.0;
  const dockHx = (Number(dockBlock?.size_m?.x) || 80.0) * 0.5;
  const dockHy = (Number(dockBlock?.size_m?.y) || 52.0) * 0.5;
  const dockClusters = [
    { mx: dockCx - dockHx - 2.5, my: dockCy - dockHy * 0.45 },
    { mx: dockCx - dockHx - 2.5, my: dockCy + dockHy * 0.45 },
    { mx: dockCx - dockHx * 0.45, my: dockCy - dockHy - 2.5 },
    { mx: dockCx + dockHx * 0.45, my: dockCy - dockHy - 2.5 },
    { mx: dockCx - dockHx * 0.45, my: dockCy + dockHy + 2.5 },
  ];
  let dockPlaced = 0;
  let stackGuard = 0;
  while (dockPlaced < 40 && stackGuard < 64) {
    const dc = dockClusters[stackGuard % dockClusters.length];
    const slot = Math.floor(stackGuard / dockClusters.length);
    stackGuard++;
    const mx = dc.mx + ((slot % 3) - 1) * 1.45 + (rand() - 0.5) * 0.2;
    const my = dc.my + (Math.floor(slot / 3) - 1) * 1.15 + (rand() - 0.5) * 0.2;
    if (inCentralAvenue(mx, my, 1.0) || !inTownRim(mx, my, 4.0)) continue;
    const isCrate = rand() < 0.70;
    const stackH = Math.min(isCrate ? (1 + Math.floor(rand() * 3)) : (1 + Math.floor(rand() * 2)), 40 - dockPlaced);
    const colHex = isCrate
      ? cratePalette[Math.floor(rand() * cratePalette.length)]
      : barrelPalette[Math.floor(rand() * barrelPalette.length)];
    const baseRy = (rand() - 0.5) * 0.25;
    for (let lv = 0; lv < stackH; lv++) {
      if (isCrate) {
        crates.push({ x: mx, y: townY + 0.4 + lv * 0.8, z: -my, ry: baseRy, color: colHex });
      } else {
        barrels.push({ x: mx, y: townY + 0.45 + lv * 0.9, z: -my, color: colHex });
      }
      dockPlaced++;
    }
  }

  let procLampPostsMesh = null;
  let procLampHeadsMesh = null;
  let procLampHeadMat = null;
  if (procLampPosts.length > 0) {
    procLampPostsMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.07, 4.0, 8), pbrMats.instancedSteel, procLampPosts.length);
    procLampPostsMesh.castShadow = false;
    procLampPostsMesh.receiveShadow = true;
    procLampPosts.forEach((p, i) => {
      dummy.position.set(p.x, p.y + 2.0, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      procLampPostsMesh.setMatrixAt(i, dummy.matrix);
    });
    procLampPostsMesh.instanceMatrix.needsUpdate = true;
    townPropsGroup.add(procLampPostsMesh);

    const nf = state.isDayMode ? 0.0 : 1.0;
    procLampHeadMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.0, 0.70, 0.42).multiplyScalar(0.15 + 4.85 * nf),
    });
    procLampHeadsMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.32, 0.45, 0.32), procLampHeadMat, procLampPosts.length);
    procLampHeadsMesh.castShadow = false;
    procLampHeadsMesh.receiveShadow = false;
    procLampPosts.forEach((p, i) => {
      dummy.position.set(p.x, p.y + 3.95, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      procLampHeadsMesh.setMatrixAt(i, dummy.matrix);
    });
    procLampHeadsMesh.instanceMatrix.needsUpdate = true;
    townPropsGroup.add(procLampHeadsMesh);
  }

  // 建立 InstancedMesh（總計 <= 9 個 draw calls，全 castShadow=false, receiveShadow=true）
  if (steelCyls.length > 0) {
    const m = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 8), pbrMats.instancedSteel, steelCyls.length);
    m.castShadow = false;
    m.receiveShadow = true;
    steelCyls.forEach((s, i) => {
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(s.rx, s.ry, s.rz);
      dummy.scale.set(s.r, s.h, s.r);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    townPropsGroup.add(m);
  }

  if (steelBoxes.length > 0) {
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), pbrMats.instancedSteel, steelBoxes.length);
    m.castShadow = false;
    m.receiveShadow = true;
    steelBoxes.forEach((s, i) => {
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(s.rx, s.ry, s.rz);
      dummy.scale.set(s.sx, s.sy, s.sz);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    townPropsGroup.add(m);
  }

  if (awnings.length > 0) {
    if (!townAwningMat) {
      townAwningMat = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0.0, side: THREE.DoubleSide });
      townAwningMat.userData.tdMotion = { uAwningTime: { value: 0 }, uAwningAmp: { value: 0.05 } };
      tdAttachLight(townAwningMat);
      const prevCompile = townAwningMat.onBeforeCompile;
      townAwningMat.onBeforeCompile = (shader, rendererRef) => {
        if (prevCompile) prevCompile(shader, rendererRef);
        shader.uniforms.uAwningTime = townAwningMat.userData.tdMotion.uAwningTime;
        shader.uniforms.uAwningAmp = townAwningMat.userData.tdMotion.uAwningAmp;
        shader.vertexShader = "uniform float uAwningTime;\nuniform float uAwningAmp;\n" + shader.vertexShader;
        shader.vertexShader = shader.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          float tdEdge = clamp(0.5 - position.y / 2.2, 0.0, 1.0);
          transformed.z += sin(uAwningTime + float(gl_InstanceID) * 1.7) * uAwningAmp * tdEdge;`
        );
      };
    }
    const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 2.2, 2, 2), townAwningMat, awnings.length);
    m.castShadow = false;
    m.receiveShadow = true;
    awnings.forEach((a, i) => {
      dummy.position.set(a.x, a.y, a.z);
      dummy.rotation.order = "YXZ";
      dummy.rotation.set(-Math.PI * 0.5 + (15 * Math.PI) / 180, a.ry, 0);
      dummy.scale.set(a.w, 1, 1);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      m.setColorAt(i, cTmp.setHex(a.color));
    });
    dummy.rotation.order = "XYZ";
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    townPropsGroup.add(m);
  }

  // 英雄燈籠（1 個，0xffb060 * 4.0）
  {
    const lm = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(0.32, 0.45, 0.32), lm, 1);
    m.castShadow = false;
    m.receiveShadow = false;
    dummy.position.set(-14.2, townY + 2.6, 1006.7);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    m.setMatrixAt(0, dummy.matrix);
    m.setColorAt(0, new THREE.Color(0xffb060).multiplyScalar(4.0));
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    townPropsGroup.add(m);
  }

  if (halos.length > 0) {
    // 改寫自 floor-041（michaelthwan, LICENSE-CODE）：面向相機的加法混合光暈貼片（夜間隨距離維持 >=3 px）
    const haloMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uDusk: moodUniforms.uDusk,
        uNight: { value: state.isDayMode ? 0.0 : 1.0 },
      },
      vertexShader: /* glsl */`
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec4 centerView = viewMatrix * modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float d = length(centerView.xyz);
          float sz = max(1.0, d * 0.004);
          centerView.xy += position.xy * sz;
          gl_Position = projectionMatrix * centerView;
        }
      `,
      fragmentShader: /* glsl */`
        uniform float uDusk;
        uniform float uNight;
        varying vec2 vUv;
        void main() {
          float r = length(vUv - 0.5) * 2.0;
          if (r >= 1.0) discard;
          float a = pow(1.0 - r, 2.2) * (0.25 + 0.55 * uDusk) * uNight;
          if (a <= 0.001) discard;
          gl_FragColor = vec4(1.0, 0.70, 0.40, a);
        }
      `,
    });
    const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), haloMat, halos.length);
    m.castShadow = false;
    m.receiveShadow = false;
    m.frustumCulled = false;
    halos.forEach((h, i) => {
      dummy.position.set(h.x, h.y, h.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(h.size, h.size, 1);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    townPropsGroup.add(m);
    if (window.__td) { window.__td._haloMat = haloMat; window.__td._haloMesh = m; }
  }

  if (stringBulbs.length > 0) {
    const bm = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const m = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 6, 4), bm, stringBulbs.length);
    m.castShadow = false;
    m.receiveShadow = false;
    const warm = new THREE.Color(0xffc070).multiplyScalar(2.5);
    stringBulbs.forEach((b, i) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      m.setColorAt(i, warm);
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    townPropsGroup.add(m);
  }

  let procCratesMesh = null;
  if (crates.length > 0) {
    const cm = new THREE.MeshStandardMaterial({ roughness: 0.88, metalness: 0.05 });
    tdAttachLight(cm);
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1.2, 0.8, 0.8), cm, crates.length);
    m.castShadow = false;
    m.receiveShadow = true;
    crates.forEach((c, i) => {
      dummy.position.set(c.x, c.y, c.z);
      dummy.rotation.set(0, c.ry, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      m.setColorAt(i, cTmp.setHex(c.color));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    townPropsGroup.add(m);
    procCratesMesh = m;
  }

  let procBarrelsMesh = null;
  if (barrels.length > 0) {
    const brm = new THREE.MeshStandardMaterial({ roughness: 0.65, metalness: 0.45 });
    tdAttachLight(brm);
    const m = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.3, 0.3, 0.9, 10), brm, barrels.length);
    m.castShadow = false;
    m.receiveShadow = true;
    barrels.forEach((b, i) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      m.setColorAt(i, cTmp.setHex(b.color));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    townPropsGroup.add(m);
    procBarrelsMesh = m;
  }

  // 在 LINK START 遮罩期間非同步載入 11 個 CC0 GLB 道具並以 InstancedMesh 替換程序化方塊／圓柱
  const woodenCrates = [];
  const woodenCratesProc = [];
  const militaryCrates = [];
  crates.forEach((c, i) => {
    const item = { x: c.x, y: c.y - 0.4, z: c.z, ry: c.ry };
    if (i % 3 === 0) militaryCrates.push(item);
    else { woodenCrates.push(item); woodenCratesProc.push(c); }
  });
  const barrelInsts = barrels.map((b, i) => ({ x: b.x, y: b.y - 0.45, z: b.z, ry: (i * 1.37) % (Math.PI * 2) }));
  // 擺放規則與暖爐歇腳處（移除戶外長椅、道具不佔路面）
  const distToNearestBlock = (mx, my) => {
    let minD = 1e9;
    for (const b of blocks) {
      const bx = Number(b.center?.x), by = Number(b.center?.y);
      const bsx = Number(b.size_m?.x), bsy = Number(b.size_m?.y);
      if (!Number.isFinite(bx) || !Number.isFinite(by) || !Number.isFinite(bsx) || !Number.isFinite(bsy)) continue;
      const dx = Math.max(0, Math.abs(mx - bx) - bsx * 0.5);
      const dy = Math.max(0, Math.abs(my - by) - bsy * 0.5);
      minD = Math.min(minD, Math.hypot(dx, dy));
    }
    return minD;
  };

  // 3 座戶外暖爐移到路邊 mx = ±13.5（若撞到建築則沿 my 移 ±6 m 或放立面前）
  const rawRoadStoves = [
    { mx: -13.5, my: -620.0 },
    { mx:  13.5, my: -620.0 },
    { mx: -13.5, my: -480.0 },
  ];
  const placedRoadStoves = [];
  for (const rs of rawRoadStoves) {
    let chosen = null;
    for (const dy of [0, -3, 3, -6, 6]) {
      const ty = rs.my + dy;
      if (distToNearestBlock(rs.mx, ty) >= 1.2 && Math.abs(ty + 740.0) >= 11.0 && inTownRim(rs.mx, ty, 3.0)) {
        chosen = { mx: rs.mx, my: ty };
        break;
      }
    }
    if (!chosen) chosen = { mx: rs.mx, my: rs.my };
    placedRoadStoves.push(chosen);
  }
  const stoveInsts = [
    { x: 40.0, y: townY, z: 840.0, ry: 0.3 },
    ...placedRoadStoves.map((s, idx) => ({ x: s.mx, y: townY, z: -s.my, ry: idx * 0.9 })),
    { x: -12.0, y: 68.0, z: -670.0, ry: 0.0 },
    { x: 12.0, y: 68.0, z: -670.0, ry: Math.PI },
  ];
  const townStoves = stoveInsts.slice(0, 4).map((s) => ({ mx: s.x, my: -s.z }));

  // §7.4 tdPropPlaceOk(mx, my, footR)
  const tdPropPlaceOk = (mx, my, footR = 0.45) => {
    // 室內大廳走室內分支（不套戶外規則）
    if (tdHallInside(mx, my)) return tdHallPlaceOk(mx, my, false);
    // 1. 通行區不能放
    if (my >= -1020.0 && my <= -460.0 && Math.abs(mx) < 10.0 + footR + 0.5) return false;
    if (Math.abs(my + 740.0) < 10.0 + footR + 0.5) return false;
    // 登入門廣場：僅邊緣 3 m 內帶狀區可放，且 |mx| < 8 軸線禁放
    const gpX0 = gpCx - (Number(gatePlaza.size_m?.x) || 60) * 0.5;
    const gpX1 = gpCx + (Number(gatePlaza.size_m?.x) || 60) * 0.5;
    const gpY0 = gpCy - (Number(gatePlaza.size_m?.y) || 45) * 0.5;
    const gpY1 = gpCy + (Number(gatePlaza.size_m?.y) || 45) * 0.5;
    if (mx >= gpX0 && mx <= gpX1 && my >= gpY0 && my <= gpY1) {
      if (Math.abs(mx) < 8.0 + footR) return false;
      const edgeDist = Math.min(mx - gpX0, gpX1 - mx, my - gpY0, gpY1 - my);
      if (edgeDist > 3.0) return false;
    }
    // 2. 燈柱淨距 >= 1.5 m + footR
    for (const p of procLampPosts) {
      if (Math.hypot(mx - p.x, my - (-p.z)) < 1.5 + footR) return false;
    }
    // 3. 只能放在三種位置之一：靠牆、暖爐群組、看雲海欄杆
    const rimDist = helios.r - Math.hypot(mx - helios.x, my - helios.y);
    const nearWall = distToNearestBlock(mx, my) <= (1.5 + footR) || rimDist <= (1.5 + footR);
    let nearStove = false;
    for (const st of townStoves) {
      const d = Math.hypot(mx - st.mx, my - st.my);
      if (d >= 1.6 && d <= 2.6) { nearStove = true; break; }
    }
    const nearRailing = rimDist >= 0.8 && rimDist <= 2.0;
    return nearWall || nearStove || nearRailing;
  };

  // 餘燼亭舊道具（2 提燈、2 吊燈、1 工具箱、2 桌、2 木箱座位）已清除，室內道具改由 TD_HALL_PLAN 擺放
  const lanternInsts = [];
  const HANGING_LAMP_H = 0.55;
  // 吊燈只能吊在真實結構下（y = 吊點 - 模型高度），移除大道中央無結構懸空燈與外緣懸空燈
  const hangingLampInsts = [];
  const toolboxInsts = [
    { x: 135.0, y: townY, z: 670.0, ry: -0.4 },
    { x: 136.4, y: townY, z: 671.5, ry: 0.9 },
    { x: -58.0, y: townY, z: 790.0, ry: 0.3 },
  ];
  const tableInsts = [
    { x: 138.0, y: townY, z: 672.0, ry: 0.2 },
  ];

  // 暖爐歇腳處（3 座路邊暖爐各 3～4 件；餘燼亭的 2 個木箱座位已由室內大廳的座位取代）
  // （保留 rand() 消耗次數，避免其他歇腳處的隨機擺位改變）
  for (let _i = 0; _i < 2; _i++) rand();
  // 2. 3 座路邊暖爐各 1 組（背對大道 150° 扇形、距暖爐 1.6～2.4 m、相鄰 >= 1.0 m）
  for (const st of placedRoadStoves) {
    const outAng = st.mx < 0 ? Math.PI : 0.0;
    const offsets = [-1.05, 0.0, 1.05];
    const pts = offsets.map((da) => {
      const a = outAng + da;
      const r = 1.85 + rand() * 0.35;
      return { mx: st.mx + Math.cos(a) * r, my: st.my + Math.sin(a) * r };
    });
    // 兩座木箱座位面向暖爐，一側邊桌（工具箱或油桶）＋橫放防風燈
    [0, 2].forEach((si, idx) => {
      const p = pts[si];
      const ry = Math.atan2(st.mx - p.mx, (-st.my) - (-p.my)) + (rand() - 0.5) * 0.4;
      if (idx === 0) woodenCrates.push({ x: p.mx, y: townY, z: -p.my, ry });
      else militaryCrates.push({ x: p.mx, y: townY, z: -p.my, ry });
    });
    const tp = pts[1];
    if (rand() < 0.5) {
      toolboxInsts.push({ x: tp.mx, y: townY, z: -tp.my, ry: rand() * Math.PI });
      lanternInsts.push({ x: tp.mx, y: townY + 0.42, z: -tp.my, rx: Math.PI * 0.5, ry: rand() * Math.PI });
    } else {
      barrelInsts.push({ x: tp.mx, y: townY, z: -tp.my, ry: rand() * Math.PI });
      lanternInsts.push({ x: tp.mx, y: townY + 0.88, z: -tp.my, rx: Math.PI * 0.5, ry: rand() * Math.PI });
    }
  }
  // 3. 看雲海的歇腳處 2 組（外緣欄杆內側 1.4 m、面向欄杆法線看雲海）
  for (const angDeg of [-135, -45]) {
    const rad = (angDeg * Math.PI) / 180;
    const r = helios.r - 1.4;
    const cx0 = helios.x + Math.cos(rad) * r;
    const cy0 = helios.y + Math.sin(rad) * r;
    const tx = -Math.sin(rad), ty = Math.cos(rad);
    const outYaw = Math.atan2(Math.cos(rad), -Math.sin(rad));
    woodenCrates.push({ x: cx0 - tx * 1.1, y: townY, z: -(cy0 - ty * 1.1), ry: outYaw + 0.15 });
    woodenCrates.push({ x: cx0 + tx * 1.1, y: townY, z: -(cy0 + ty * 1.1), ry: outYaw - 0.15 });
    barrelInsts.push({ x: cx0, y: townY, z: -cy0, ry: rand() * Math.PI });
  }

  const validFlagPoles = flagPoleCoords.filter((fp) => !fp.needPlaceOk || tdPropPlaceOk(fp.mx, fp.my, 0.45));
  if (validFlagPoles.length > 0) {
    const fpMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.04, 0.04, 6.0, 8), pbrMats.instancedRail, validFlagPoles.length);
    fpMesh.castShadow = false;
    fpMesh.receiveShadow = true;
    const redMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }), validFlagPoles.length);
    redMesh.castShadow = false;
    redMesh.receiveShadow = false;
    validFlagPoles.forEach((fp, i) => {
      dummy.position.set(fp.mx, townY + 3.0, -fp.my);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      fpMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(fp.mx, townY + 6.05, -fp.my);
      dummy.updateMatrix();
      redMesh.setMatrixAt(i, dummy.matrix);
      townWarnRedIndices.push(i);
      redMesh.setColorAt(i, TOWN_RED_ON_COLOR);

      townFlagSpecs.push({ x: fp.mx, y: townY + 5.5, z: -fp.my });
    });
    fpMesh.instanceMatrix.needsUpdate = true;
    redMesh.instanceMatrix.needsUpdate = true;
    if (redMesh.instanceColor) redMesh.instanceColor.needsUpdate = true;
    townWarnLightsMesh = redMesh;
    townPropsGroup.add(fpMesh);
    townPropsGroup.add(redMesh);
  }
  if (window.__td && procLampHeadMat) window.__td._procLampHeadMat = procLampHeadMat;
  if (window.__td) {
    window.__td._lampCoords = procLampPosts.map((p) => ({ mx: p.x, my: -p.z }));
    window.__td._townStoves = placedRoadStoves;
    window.__td._flagCoords = validFlagPoles;
  }

  // 依 tdPropPlaceOk 與防呆（模型不低於甲板、無 rx 翻轉、不超出外緣欄杆）過濾所有戶外道具
  let propViolations = 0;
  const isPropSafe = (item) => {
    if (item.y < townY - 0.05) return false;
    if (Math.abs(item.rx || 0) > 1.65) return false; // 防止 rx ~ PI 上下翻轉
    return true;
  };
  const filterPropList = (arr, footR) => {
    const kept = [];
    for (const item of arr) {
      if (isPropSafe(item) && tdPropPlaceOk(item.x, -item.z, footR)) kept.push(item);
      else propViolations++;
    }
    return kept;
  };
  const validLamps = procLampPosts.filter((p) => isPropSafe(p) && inTownRim(p.x, -p.z, 3.0));
  // 極簡檔仍畫程序化的路燈。街道暖爐只在模型成功載入後登錄。
  townPropColliders = validLamps.map(p => circle("主城路燈", p.x, p.z, 0.08, townY - 0.4, townY + 4.2));
  const validHangingLamps = hangingLampInsts.filter((h) => isPropSafe(h) && inTownRim(h.x, -h.z, 3.0));
  // 大廳道具併進同 slug 的清單（只附加在戶外清單後面，戶外 LOD 的 proc 索引不受影響）
  const hallGlbItem = (it) => ({
    x: it.x, y: townY + it.dy, z: -it.my, ry: it.ry, sx: it.sx, sy: it.sy, sz: it.sz, lodR2: 80.0 * 80.0, hall: true,
  });
  const hallGlb = (kind) => TD_HALL_PLAN.items.filter((it) => it.kind === kind).map(hallGlbItem);
  const hallViolations = TD_HALL_PLAN.items.filter((it) => !tdHallPlaceOk(it.x, it.my, it.exempt)).length;
  const validWoodenCrates = [...filterPropList(woodenCrates, 0.55), ...hallGlb("crate")];
  const validMilitaryCrates = [...filterPropList(militaryCrates, 0.50), ...hallGlb("mil")];
  const validBarrels = [...filterPropList(barrelInsts, 0.35), ...hallGlb("barrel")];
  const validToolboxes = [...filterPropList(toolboxInsts, 0.30), ...hallGlb("toolbox")];
  const validTables = [...filterPropList(tableInsts, 0.70), ...hallGlb("table")];
  const hallBenches = TD_HALL_PLAN.items.filter((it) => it.kind === "bench");
  const validBenches = hallBenches.map(hallGlbItem);
  const validLanterns = filterPropList(lanternInsts, 0.25);
  const hallPropBoxes = (kind, label) => TD_HALL_PLAN.items
    .filter(it => it.kind === kind && (kind !== "mil" || it.dy === 0))
    .map(it => {
      const c = Math.abs(Math.cos(it.ry)), s = Math.abs(Math.sin(it.ry));
      return box(label, it.x, -it.my, c * it.fw + s * it.fd, c * it.fd + s * it.fw, -Infinity, HALL.wallTop + 1);
    });
  const loadedPropColliders = new Map([
    [stoveInsts, placedRoadStoves.map(p => circle("主城街道暖爐", p.mx, -p.my, 0.5, townY - 0.4, townY + 1.2))],
    [validBarrels, hallPropBoxes("barrel", "餘燼亭油桶")],
    [validMilitaryCrates, hallPropBoxes("mil", "餘燼亭落地軍用箱")],
    [validToolboxes, hallPropBoxes("toolbox", "餘燼亭工具箱")],
    [validTables, hallPropBoxes("table", "餘燼亭長桌")],
    [validBenches, hallBenches.map(it =>
      box("餘燼亭木長椅", it.x, -it.my, it.fw, it.fd, HALL.wallBot, HALL.wallBot + 0.45, -it.ry))],
  ]);
  if (propViolations > 0) {
    console.warn(`[floor-080] Filtered ${propViolations} outdoor prop placement(s) that break the placement rules (tdPropPlaceOk).`);
  }
  window.__td.propViolations = hallViolations; // 戶外違規已被過濾（0）；室內大廳道具照室內分支計數，必須為 0
  window.__td.propFilteredCount = propViolations;

  const propJobs = [
    ["street_lamp_01", validLamps, { targetHeight: 4.2, sinkY: 0.02 }],
    ["barrel_stove", stoveInsts, { targetHeight: 1.1, sinkY: 0.02 }],
    ["Barrel_01", validBarrels, { targetHeight: 0.88, sinkY: 0.02 }],
    ["wooden_crate_01", validWoodenCrates, { targetHeight: 0.8, sinkY: 0.02 }],
    ["wooden_military_crate", validMilitaryCrates, { targetHeight: 0.65, sinkY: 0.02 }],
    ["Lantern_01", validLanterns, { targetHeight: 0.45, sinkY: 0.01 }],
    ["hanging_industrial_lamp", validHangingLamps, { targetHeight: HANGING_LAMP_H, sinkY: 0.0 }],
    ["metal_toolbox", validToolboxes, { targetHeight: 0.42, sinkY: 0.01 }],
    ["WoodenTable_03", validTables, { targetHeight: 0.78, sinkY: 0.02 }],
    ["painted_wooden_bench", validBenches, { targetHeight: 0.5, sinkY: 0.02 }],
  ];
  const targetGroup = townPropsGroup;
  window.__td.propsReady = Promise.all(
    (TIER_CFG && !TIER_CFG.props ? [] : propJobs).map(([slug, list, opts]) => tdPropLoader.createInstancedProp(slug, list, opts)
      .then((meshes) => (townPropsGroup === targetGroup && window.__td.compileProp ? window.__td.compileProp(meshes) : meshes)))
  ).then((results) => {
    if (townPropsGroup !== targetGroup) return null;
    let loadedSlugs = 0;
    let totalMeshes = 0;
    let totalInstances = 0;
    results.forEach((meshes, idx) => {
      if (meshes && meshes.length > 0) {
        loadedSlugs++;
        meshes.forEach((im) => {
          targetGroup.add(im);
          totalMeshes++;
        });
        totalInstances += propJobs[idx][1].length;
        // 模型與碰撞共用成功加入場景的條件。重建道具時會清除舊登錄。
        for (const shape of loadedPropColliders.get(propJobs[idx][1]) ?? []) addCollider("town-glb-props", shape);
      }
    });
    const glbLampEmissiveMats = [];
    if (results[0]) {
      const nf = state.isDayMode ? 0.0 : 1.0;
      for (const im of results[0]) {
        const real = window.__td.realMaterial ? window.__td.realMaterial(im) : im.material; // 可能還掛著替代材質
        const mats = Array.isArray(real) ? real : [real];
        for (const mat of mats) {
          if (mat && (mat.userData?.isPropEmissive || mat.isMeshBasicMaterial || /(glass|bulb|emit|glow)/.test((mat.name || "").toLowerCase()))) {
            if (mat.isMeshBasicMaterial) {
              mat.color.setRGB(1.0, 0.70, 0.42).multiplyScalar(0.15 + 4.85 * nf);
            } else {
              mat.emissive = new THREE.Color(1.0, 0.70, 0.42);
              mat.emissiveIntensity = 5.0 * nf;
            }
            glbLampEmissiveMats.push(mat);
          }
        }
      }
    }
    if (window.__td) window.__td._glbLampEmissiveMats = glbLampEmissiveMats;

    const lodEntries = [];
    const registerLod = (glbMeshes, allItems, procMesh, procTransforms, procColorFn = null, procHeadsMesh = null, radiusM = 25.0, procYOffset = 0.0) => {
      if (!glbMeshes || glbMeshes.length === 0) return;
      lodEntries.push({ glbMeshes, allItems, procMesh, procTransforms, procColorFn, procHeadsMesh, procYOffset, r2: radiusM * radiusM });
    };
    registerLod(results[0], validLamps, procLampPostsMesh, validLamps, null, procLampHeadsMesh, 60.0, 2.0);
    registerLod(results[1], stoveInsts, null, null, null, null, 75.0);
    registerLod(results[2], validBarrels, procBarrelsMesh, barrels, (b) => b.color, null, 25.0);
    registerLod(results[3], validWoodenCrates, procCratesMesh, woodenCratesProc, (c) => c.color, null, 25.0);
    registerLod(results[4], validMilitaryCrates, null, null, null, null, 25.0);
    registerLod(results[5], validLanterns, null, null, null, null, 45.0);
    registerLod(results[6], validHangingLamps, null, null, null, null, 60.0);
    registerLod(results[7], validToolboxes, null, null, null, null, 45.0);
    registerLod(results[8], validTables, null, null, null, null, 45.0);
    registerLod(results[9], validBenches, null, null, null, null, 45.0);

    const _lodTmp = new THREE.Object3D();
    const _lodCol = new THREE.Color();
    const _lastLodPos = new THREE.Vector3(1e9, 1e9, 1e9);
    const updatePropLod = (force = false) => {
      if (townPropsGroup !== targetGroup) return;
      const refPos = (ctx.mode === "walk") ? ctx.player.pos : camera.position;
      if (!force && refPos.distanceToSquared(_lastLodPos) < 100.0) return;
      _lastLodPos.copy(refPos);
      const cx = refPos.x, cz = refPos.z;
      for (const e of lodEntries) {
        let nearN = 0;
        let farN = 0;
        for (let i = 0; i < e.allItems.length; i++) {
          const t = e.allItems[i];
          const dx = t.x - cx, dz = t.z - cz;
          if (dx * dx + dz * dz <= (t.lodR2 ?? e.r2)) {
            _lodTmp.position.set(t.x, t.y, t.z);
            _lodTmp.rotation.set(t.rx || 0, t.ry || 0, t.rz || 0);
            _lodTmp.scale.set(t.sx ?? t.s ?? 1, t.sy ?? t.s ?? 1, t.sz ?? t.s ?? 1);
            _lodTmp.updateMatrix();
            for (const gm of e.glbMeshes) gm.setMatrixAt(nearN, _lodTmp.matrix);
            nearN++;
          } else if (e.procMesh && e.procTransforms) {
            const pt = e.procTransforms[i];
            if (pt) {
              _lodTmp.position.set(pt.x, pt.y + (e.procYOffset || 0.0), pt.z);
              _lodTmp.rotation.set(0, pt.ry || 0, 0);
              _lodTmp.scale.set(1, 1, 1);
              _lodTmp.updateMatrix();
              e.procMesh.setMatrixAt(farN, _lodTmp.matrix);
              if (e.procColorFn && e.procMesh.instanceColor) {
                e.procMesh.setColorAt(farN, _lodCol.setHex(e.procColorFn(pt)));
              }
              if (e.procHeadsMesh) {
                _lodTmp.position.set(pt.x, pt.y + 3.95, pt.z);
                _lodTmp.rotation.set(0, 0, 0);
                _lodTmp.scale.set(1, 1, 1);
                _lodTmp.updateMatrix();
                e.procHeadsMesh.setMatrixAt(farN, _lodTmp.matrix);
              }
              farN++;
            }
          }
        }
        for (const gm of e.glbMeshes) {
          gm.count = nearN;
          gm.visible = nearN > 0;
          gm.instanceMatrix.needsUpdate = true;
        }
        if (e.procMesh) {
          e.procMesh.count = farN;
          e.procMesh.visible = farN > 0;
          e.procMesh.instanceMatrix.needsUpdate = true;
          if (e.procColorFn && e.procMesh.instanceColor) e.procMesh.instanceColor.needsUpdate = true;
        }
        if (e.procHeadsMesh) {
          e.procHeadsMesh.count = farN;
          e.procHeadsMesh.visible = farN > 0;
          e.procHeadsMesh.instanceMatrix.needsUpdate = true;
        }
      }
    };
    window.__td.updatePropLod = updatePropLod;
    updatePropLod(true);
    if (results[1]?.length && window.__td._deckBrazierBowls) {
      window.__td._deckBrazierBowls.forEach((b) => { b.visible = false; });
    }
    window.__td.propStats = { loadedSlugs, totalMeshes, totalInstances };
    console.info("[td4j2]", JSON.stringify(window.__td.propStats));
    return window.__td.propStats;
  });

  buildMotionActors();
  buildTownSilhouettes();
}

export { TOWN_RED_OFF_COLOR, TOWN_RED_ON_COLOR, buildTownProps, heliosDomeGroup, townAwningMat, townFlagSpecs, townLampHeadTargets, townPropsGroup, townSilhouetteGroup, townWarnLightsMesh, townWarnRedIndices };

// 主城其他炭盆（A01 轉移門廣場前景兩座燈籠籃 + 廣場四側，餘燼亭以外）；lighting.js 依原順序串接
export const EMBERS_TOWN = [
  // A01 轉移門廣場前景兩座燈籠籃 + 廣場四側（強度跟大廳燈具同一級；原本 320／180 會把地面和旁邊的結構照到全白）
  { x: -9.0, y: 1.5, z: 1006.5, w: 24.0 },
  { x: -14.2, y: 2.6, z: 1006.7, w: 24.0 },
  { x: 11.0, y: 1.4, z: 1016.0, w: 24.0 },
  { x: -11.0, y: 1.4, z: 1020.0, w: 24.0 },
  // 主城其他炭盆（餘燼亭以外）
  { x: -41.5, y: 1.4, z: 528.0, w: 60.0 },
  { x: -62.0, y: 1.4, z: 790.0, w: 60.0 },
  { x: 118.0, y: 1.4, z: 670.0, w: 60.0 },
];

export default {
  id: "helios-outpost",
  get subZoneId() { return ctx.runtime.zones.helios.subId; },
  priority: 30,
  contains(mx, my, mz) {
    const z = ctx.runtime.zones;
    return Math.hypot(mx - z.helios.x, my - z.helios.y) <= z.helios.r;
  },
  info() { const z = ctx.runtime.zones.helios; return { id: z.subId, label: `${z.subId}（${z.name}）` }; },
  build() {},
  lod: { props: [25, 60, 90], interior: 90 },
  audio: { lowpassHz: 400, atten: 0.38, layers: {} },
  get warm() { return { rate: ctx.runtime.warm.townRate }; },
  shots: {},
  routes: {
    town: [
      [0, 1030, 0.4],
      [0, 875, 0.4],
      [40, 875, 0.4],
      [40, 866, 0.4],
      [40, 850, 0.4],
      [40, 844, 0.4],
      [36, 841.5, 0.4],
      [31, 840, 0.4],
      [19, 840, 0.4],
      [19, 816, 0.4],
      [44, 816, 0.4],
      [49.55, 816, 0.4],
      [49.55, 825, 0.4],
      [49.55, 839, 0.4],
      [46, 841.5, 0.4],
      [40, 844, 0.4],
      [40, 866, 0.4],
      [0, 875, 0.4],
      [0, 740, 0.4],
      [0, 550, 0.4],
      [-35, 546, 0.4],
      [0, 550, 0.4],
      [0, 740, 0.4],
      [0, 1030, 0.4]
    ],
  },

  colliders(rt) {
    const h = rt.zones.helios, r = h.r, z = -h.y;
    const gates = [[-Math.PI / 2, 0.12], [Math.atan2(-665 - h.y, 290 - h.x), 0.03],
      [45.7 * Math.PI / 180, 5 / r], [Math.PI / 2, 6 / r], [134.3 * Math.PI / 180, 5 / r], [143.1 * Math.PI / 180, 5 / r]];
    const result = [];
    gates.forEach(([angle, half], i) => {
      const [nextAngle, nextHalf] = gates[(i + 1) % gates.length];
      const start = angle + half;
      const end = nextAngle - nextHalf + (i === gates.length - 1 ? Math.PI * 2 : 0);
      result.push(...arcWall("主城防風外牆", h.x, z, r - 2.5, start, end,
        Math.max(1, Math.round((end - start) * 180 / Math.PI / 6)), 5, 0, 9));
    });
    for (const i of [3, 5]) {
      const [angle, half] = gates[i];
      for (const sign of [-1, 1]) {
        const a = angle + sign * (half + 0.70 / r);
        result.push(box("主城門柱", h.x + (r - 2.5) * Math.cos(a), z - (r - 2.5) * Math.sin(a), 5.6, 1.5, 0, 9.1, -a));
      }
    }
    for (const blk of h.townLayout?.blocks ?? []) {
      if (blk.id === "ember-pavilion") continue;
      const { x, y } = blk.center, top = 0.4 + blk.height_m, label = blk.name_zh ?? blk.id;
      result.push(blk.radius_m ? circle(label, x, -y, blk.radius_m, 0, top)
        : box(label, x, -y, blk.size_m.x, blk.size_m.y, 0, top));
    }
    result.push(box("卡蓮鍛造坊", -35, 530, 34, 24, 0, 10));
    for (const x of [-7.5, 7.5]) result.push(box("轉移門拱門柱", x, 1036, 2.5, 2.5, 0, 13));
    return result.concat(townPropColliders);
  },
  walkable: [{ mesh: "helios_outpost", name: "主城門外接坡",
    includes: (a, b, c) => Math.max(a.y, b.y, c.y) < 0.67 && Math.min(a.y, b.y, c.y) > -0.01
      && Math.max(a.y, b.y, c.y) - Math.min(a.y, b.y, c.y) > 0.1 }],
};
