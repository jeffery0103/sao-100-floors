/**
 * 第 90 層《蒼穹迴廊》— 三態熱插拔建築槽位系統 & 語義白模工具箱（Asset Slots & Whitebox Kit）
 *
 * 設計目標：
 * 1. AAA 四階語義灰盒材質（石造建築 / 冷白鋼巨構 / 可行走動線面 / 暖琥珀燈源），注入世界空間微顆粒與局部地基接觸 AO。
 * 2. 空間輪廓線框（EdgesGeometry Wireframe）與浮動 3D 地標尺寸名牌（可透過 HUD 一鍵開關 [B] 線框、[L] 名牌）。
 * 3. Tripo / Blender .glb 零代碼熱插拔：當槽位設定 glbUrl 時，自動透過共用 Meshopt 載入器讀取、計算原始包圍盒、
 *    將底面強制貼齊槽位原點 y=0（微沉 3cm 防浮空）、按槽位真實公尺高度等比縮放，並注入世界空間風化。
 * 4. 引擎解耦匯出器：支援一鍵將全層地形與白模槽位匯出為標準 glTF 2.0 (.glb)，直通 Blender / Unreal Engine 5 / Godot。
 */

import * as THREE from 'three';
import { PALETTE } from '../config/world-data.js';
import { getSmartGltfLoader } from '../../floor-001/glb-rig-loader.js?v=17';

/**
 * 注入支援普通 Mesh、InstancedMesh 與 BatchedMesh 的世界空間灰盒微風化與局部牆根 AO
 */
export function injectClayShader(material, { baseAoHeight = 2.4, baseAoStrength = 0.24, grainStrength = 0.06, cacheKey = 'clay' } = {}) {
  material.customProgramCacheKey = () => `f090-blockout-${cacheKey}`;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vF090WorldPos;\nvarying float vF090LocalY;'
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
         vec4 f090Wp = vec4(transformed, 1.0);
         vF090LocalY = transformed.y;
         #ifdef USE_BATCHING
           f090Wp = batchingMatrix * f090Wp;
         #endif
         #ifdef USE_INSTANCING
           f090Wp = instanceMatrix * f090Wp;
         #endif
         vF090WorldPos = (modelMatrix * f090Wp).xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vF090WorldPos;\nvarying float vF090LocalY;'
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
         float g1 = sin(vF090WorldPos.x * 0.21 + vF090WorldPos.z * 0.17) * cos(vF090WorldPos.z * 0.23 - vF090WorldPos.y * 0.13);
         float g2 = sin(vF090WorldPos.x * 0.67 - vF090WorldPos.z * 0.59 + vF090WorldPos.y * 0.41);
         float macro = (g1 * 0.65 + g2 * 0.35) * ${grainStrength.toFixed(3)};
         float localAo = 1.0 - (1.0 - smoothstep(0.0, ${baseAoHeight.toFixed(2)}, max(0.0, vF090LocalY))) * ${baseAoStrength.toFixed(2)};
         diffuseColor.rgb *= (1.0 + macro) * localAo;`
      );
  };
  return material;
}

export function createBlockoutMaterials() {
  const stone = injectClayShader(
    new THREE.MeshStandardMaterial({
      color: PALETTE.clayStone,
      roughness: 0.78,
      metalness: 0.04
    }),
    { cacheKey: 'stone', baseAoHeight: 2.6, baseAoStrength: 0.25 }
  );

  const monument = injectClayShader(
    new THREE.MeshStandardMaterial({
      color: PALETTE.clayMonument,
      roughness: 0.68,
      metalness: 0.06
    }),
    { cacheKey: 'monument', baseAoHeight: 3.2, baseAoStrength: 0.22 }
  );

  const coldSteel = injectClayShader(
    new THREE.MeshStandardMaterial({
      color: PALETTE.clayColdSteel,
      roughness: 0.42,
      metalness: 0.84
    }),
    { cacheKey: 'cold-steel', baseAoHeight: 3.5, baseAoStrength: 0.18, grainStrength: 0.045 }
  );

  const silverSteel = injectClayShader(
    new THREE.MeshStandardMaterial({
      color: PALETTE.claySteelAccent,
      roughness: 0.36,
      metalness: 0.88
    }),
    { cacheKey: 'silver-steel', baseAoHeight: 2.0, baseAoStrength: 0.12, grainStrength: 0.04 }
  );

  const traversal = injectClayShader(
    new THREE.MeshStandardMaterial({
      color: PALETTE.clayTraversal,
      roughness: 0.72,
      metalness: 0.05
    }),
    { cacheKey: 'traversal', baseAoHeight: 0.8, baseAoStrength: 0.12, grainStrength: 0.07 }
  );

  const glassDome = new THREE.MeshStandardMaterial({
    color: 0xaad0ef,
    roughness: 0.18,
    metalness: 0.15,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    side: THREE.DoubleSide
  });

  const warmEmissive = new THREE.MeshStandardMaterial({
    color: PALETTE.clayWarmCore,
    emissive: new THREE.Color(PALETTE.starfireAmber),
    emissiveIntensity: 1.75,
    roughness: 0.35,
    metalness: 0.1
  });

  const bronzeAccent = new THREE.MeshStandardMaterial({
    color: PALETTE.hearthBrass,
    roughness: 0.38,
    metalness: 0.82
  });

  const wireStone = new THREE.LineBasicMaterial({
    color: PALETTE.wireStone,
    transparent: true,
    opacity: 0.45
  });

  const wireSteel = new THREE.LineBasicMaterial({
    color: PALETTE.wireSteel,
    transparent: true,
    opacity: 0.38
  });

  const boundsWire = new THREE.LineBasicMaterial({
    color: 0xf0a854,
    transparent: true,
    opacity: 0.55
  });

  return {
    stone,
    monument,
    coldSteel,
    silverSteel,
    traversal,
    glassDome,
    warmEmissive,
    bronzeAccent,
    wireStone,
    wireSteel,
    boundsWire
  };
}

/**
 * 建立世界空間註冊管理器：統一管理所有空間線框、尺寸包絡框、3D 名牌與碰撞網格收集
 */
export function createAssetSlotRegistry(materials) {
  const edgeLines = [];
  const boundBoxes = [];
  const labelSprites = [];
  const colliderMeshes = [];
  const slotGroups = new Map();

  // Milestone 1 PBR 實景階段：預設隱藏工程線框與浮動名牌，呈現純淨沉浸畫面（按 [B] / [L] 可隨時一鍵喚出）
  let wireframeVisible = false;
  let labelsVisible = false;

  /** 將幾何體原點平移至底面正中心（Bottom-Center Pivot y=0） */
  function groundGeometry(geo) {
    geo.computeBoundingBox();
    if (geo.boundingBox) {
      const minY = geo.boundingBox.min.y;
      if (Math.abs(minY) > 1e-4) {
        geo.translate(0, -minY, 0);
      }
    }
    return geo;
  }

  /** 建立帶輪廓框線與靜態碰撞標記的白模網格 */
  function makeBlockMesh(geometry, material = materials.stone, {
    wireframeMat = materials.wireStone,
    thresholdAngle = 22,
    collide = true,
    castShadow = true,
    receiveShadow = true,
    groundPivot = false
  } = {}) {
    if (groundPivot) groundGeometry(geometry);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;

    if (wireframeMat) {
      const edges = new THREE.EdgesGeometry(geometry, thresholdAngle);
      const line = new THREE.LineSegments(edges, wireframeMat);
      line.visible = wireframeVisible;
      line.raycast = () => {};
      mesh.add(line);
      edgeLines.push(line);
    }

    if (collide) {
      colliderMeshes.push(mesh);
    }
    return mesh;
  }

  /** 建立空間包絡體積框（Bounding Volume Box），清晰標示地標佔地與高度尺規 */
  function makeBoundsFrame(w, h, d, mat = materials.boundsWire) {
    const boxGeo = new THREE.BoxGeometry(w, h, d);
    boxGeo.translate(0, h * 0.5, 0);
    const edges = new THREE.EdgesGeometry(boxGeo);
    boxGeo.dispose();
    const line = new THREE.LineSegments(edges, mat);
    line.visible = wireframeVisible;
    line.raycast = () => {};
    boundBoxes.push(line);
    return line;
  }

  /** 建立高辨識度建築師沙盤地標尺寸名牌（Canvas Sprite，零 DOM 重排開銷） */
  function makeLabelSprite(title, dimsText, yOffset) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = 'rgba(12, 19, 34, 0.82)';
    ctx.strokeStyle = 'rgba(240, 168, 84, 0.78)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(8, 12, 496, 104, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f0a854';
    ctx.fillRect(8, 12, 8, 104);

    ctx.font = '600 26px "Noto Serif TC", "Microsoft JhengHei", sans-serif';
    ctx.fillStyle = '#f3efe6';
    ctx.textBaseline = 'middle';
    ctx.fillText(title.slice(0, 18), 30, 48);

    ctx.font = '500 20px "JetBrains Mono", monospace';
    ctx.fillStyle = '#a8cce0';
    ctx.fillText(dimsText, 30, 86);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
      depthWrite: false
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(0, yOffset, 0);
    sprite.scale.set(18, 4.5, 1);
    sprite.renderOrder = 20;
    sprite.visible = labelsVisible;
    labelSprites.push(sprite);
    return sprite;
  }

  /**
   * 註冊一個標準 AssetSlot（Build-It-Once）：
   * - 若 slot.glbUrl 存在，非同步載入外部 .glb 並自動貼地、等比縮放替換代理白模；
   * - 否則執行 buildProxyFn(group, slot) 建立 1:1 語義白模。
   */
  function mountSlot(parent, slot, worldY, buildProxyFn, { showBounds = true, showLabel = true } = {}) {
    const group = new THREE.Group();
    group.name = `slot_${slot.id}`;
    group.position.set(slot.mapPos.x, worldY, -slot.mapPos.y);
    group.rotation.y = slot.rotY || 0;
    group.userData.slotMeta = { ...slot, worldY };

    const proxyContainer = new THREE.Group();
    proxyContainer.name = `proxy_${slot.id}`;
    group.add(proxyContainer);

    const [w, h, d] = slot.size;
    if (buildProxyFn) {
      buildProxyFn(proxyContainer, slot);
    } else {
      const box = new THREE.BoxGeometry(w, h, d);
      box.translate(0, h * 0.5, 0);
      proxyContainer.add(makeBlockMesh(box, materials.monument));
    }

    if (showBounds) {
      group.add(makeBoundsFrame(w, h, d));
    }
    if (showLabel) {
      const shortName = slot.nameZh.split('（')[0];
      group.add(makeLabelSprite(shortName, `${w}m × ${d}m × H ${h}m | Y=${worldY.toFixed(1)}m`, h + 4.2));
    }

    // Tripo / Blender .glb 自動貼地縮放熱插拔路徑
    if (slot.glbUrl) {
      const loader = getSmartGltfLoader();
      loader.load(
        slot.glbUrl,
        (gltf) => {
          const model = gltf.scene;
          model.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(model);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);

          const scale = size.y > 0.001 ? h / size.y : 1.0;
          model.scale.setScalar(scale);
          model.position.set(-center.x * scale, -box.min.y * scale - 0.03, -center.z * scale);

          model.traverse((n) => {
            if (n.isMesh) {
              n.castShadow = true;
              n.receiveShadow = true;
              const mats = Array.isArray(n.material) ? n.material : [n.material];
              mats.forEach((m) => {
                if (m) injectClayShader(m, { cacheKey: `glb-${slot.id}` });
              });
            }
          });

          proxyContainer.visible = false;
          group.add(model);
        },
        undefined,
        (err) => console.warn(`[F090 Slot] GLB fallback to whitebox for ${slot.id}:`, err)
      );
    }

    parent.add(group);
    slotGroups.set(slot.id, group);
    return group;
  }

  function registerCollider(mesh) {
    colliderMeshes.push(mesh);
    return mesh;
  }

  function setWireframeVisible(visible) {
    wireframeVisible = visible;
    for (const l of edgeLines) l.visible = visible;
    for (const b of boundBoxes) b.visible = visible;
  }

  function setLabelsVisible(visible) {
    labelsVisible = visible;
    for (const s of labelSprites) s.visible = visible;
  }

  /**
   * 開發與跨引擎遷移工具：將全層地形與白模結構匯出為標準 glTF 2.0 (.glb)
   * 可直接匯入 Blender 作為 1:1 建模底圖，或匯入 Unreal Engine 5 / Godot 進行 3A 引擎遷移！
   */
  async function exportWorldBlockoutGlb(worldRoot) {
    const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
    const exporter = new GLTFExporter();
    const prevLabels = labelsVisible;
    const prevWire = wireframeVisible;
    setLabelsVisible(false);
    setWireframeVisible(false);

    return new Promise((resolve, reject) => {
      exporter.parse(
        worldRoot,
        (result) => {
          setLabelsVisible(prevLabels);
          setWireframeVisible(prevWire);
          const blob = new Blob([result], { type: 'model/gltf-binary' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'floor-090-celestial-corridor-blockout.glb';
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 5000);
          resolve();
        },
        (err) => {
          setLabelsVisible(prevLabels);
          setWireframeVisible(prevWire);
          reject(err);
        },
        { binary: true, onlyVisible: true }
      );
    });
  }

  return {
    materials,
    makeBlockMesh,
    makeBoundsFrame,
    makeLabelSprite,
    mountSlot,
    getSlotGroups: () => slotGroups,
    registerCollider,
    getColliderMeshes: () => colliderMeshes,
    setWireframeVisible,
    setLabelsVisible,
    isWireframeVisible: () => wireframeVisible,
    isLabelsVisible: () => labelsVisible,
    exportWorldBlockoutGlb
  };
}
