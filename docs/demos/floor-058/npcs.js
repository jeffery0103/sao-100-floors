// Multi-part articulated humanoid characters (Player + Dominic + Victor + Kael) with floating nameplates
function makeNameplateSprite(T, title, subtitle) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 112;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(16, 22, 30, 0.78)';
  ctx.fillRect(16, 12, 480, 88);
  ctx.strokeStyle = '#c9a96e';
  ctx.lineWidth = 3;
  ctx.strokeRect(16, 12, 480, 88);
  ctx.fillStyle = '#ebe7df';
  ctx.font = 'bold 28px "Noto Sans TC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 50);
  ctx.fillStyle = '#4ca3dd';
  ctx.font = '20px "Noto Sans TC", sans-serif';
  ctx.fillText(subtitle, 256, 82);

  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  const mat = new T.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sp = new T.Sprite(mat);
  sp.scale.set(2.3, 0.5, 1);
  sp.position.y = 2.25;
  return sp;
}

function buildHumanoid(T, { coatColor, shirtColor = 0xebe7df, hairColor = 0x1b2028, accentColor = 0xc9a96e, cloak = false, sword = false, prop = 'none' }) {
  const root = new T.Group();
  const coatMat = new T.MeshStandardMaterial({ color: coatColor, roughness: 0.76 });
  const shirtMat = new T.MeshStandardMaterial({ color: shirtColor, roughness: 0.78 });
  const skinMat = new T.MeshStandardMaterial({ color: 0xe6cbb8, roughness: 0.62 });
  const hairMat = new T.MeshStandardMaterial({ color: hairColor, roughness: 0.68 });
  const bootMat = new T.MeshStandardMaterial({ color: 0x222024, roughness: 0.65 });
  const brassMat = new T.MeshStandardMaterial({ color: accentColor, metalness: 0.75, roughness: 0.25 });

  // Articulated legs
  const legL = new T.Group();
  legL.position.set(-0.12, 0.78, 0);
  const legLM = new T.Mesh(new T.CylinderGeometry(0.08, 0.065, 0.78, 10), bootMat);
  legLM.position.y = -0.39;
  legLM.castShadow = true;
  legL.add(legLM);

  const legR = new T.Group();
  legR.position.set(0.12, 0.78, 0);
  const legRM = new T.Mesh(new T.CylinderGeometry(0.08, 0.065, 0.78, 10), bootMat);
  legRM.position.y = -0.39;
  legRM.castShadow = true;
  legR.add(legRM);

  // Torso + Coat Tails
  const torso = new T.Mesh(new T.CylinderGeometry(0.2, 0.24, 0.62, 12), coatMat);
  torso.position.y = 1.09;
  torso.castShadow = true;

  const collar = new T.Mesh(new T.CylinderGeometry(0.15, 0.19, 0.14, 12), shirtMat);
  collar.position.y = 1.38;

  const coatTail = new T.Mesh(new T.CylinderGeometry(0.24, 0.34, 0.54, 12, 1, true), coatMat);
  coatTail.position.y = 0.66;

  // Head + Hair
  const head = new T.Mesh(new T.SphereGeometry(0.15, 14, 12), skinMat);
  head.position.y = 1.58;
  head.castShadow = true;
  const hair = new T.Mesh(new T.SphereGeometry(0.16, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
  hair.position.y = 1.61;

  // Arms
  const armL = new T.Group();
  armL.position.set(-0.26, 1.34, 0);
  const armLM = new T.Mesh(new T.CylinderGeometry(0.06, 0.05, 0.56, 8), coatMat);
  armLM.position.y = -0.28;
  armLM.castShadow = true;
  armL.add(armLM);

  const armR = new T.Group();
  armR.position.set(0.26, 1.34, 0);
  const armRM = new T.Mesh(new T.CylinderGeometry(0.06, 0.05, 0.56, 8), coatMat);
  armRM.position.y = -0.28;
  armRM.castShadow = true;
  armR.add(armRM);

  if (cloak) {
    const cape = new T.Mesh(new T.CylinderGeometry(0.22, 0.42, 1.05, 10, 1, true, Math.PI * 0.55, Math.PI * 0.9), coatMat);
    cape.position.set(0, 0.92, -0.06);
    root.add(cape);
  }
  if (sword) {
    const scabbard = new T.Mesh(new T.BoxGeometry(0.06, 1.05, 0.04), new T.MeshStandardMaterial({ color: 0x1a4b84, metalness: 0.6, roughness: 0.3 }));
    scabbard.position.set(-0.08, 1.02, -0.24);
    scabbard.rotation.z = -0.45;
    root.add(scabbard);
  }
  if (prop === 'tuningFork') {
    const fork = new T.Mesh(new T.BoxGeometry(0.04, 0.32, 0.04), brassMat);
    fork.position.set(0, -0.56, 0.08);
    armR.add(fork);
  } else if (prop === 'gavel') {
    const gavel = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 0.24, 8), brassMat);
    gavel.rotation.z = Math.PI / 2;
    gavel.position.set(0, -0.56, 0.1);
    armR.add(gavel);
  } else if (prop === 'spyglass') {
    const scope = new T.Mesh(new T.CylinderGeometry(0.04, 0.055, 0.36, 8), brassMat);
    scope.rotation.x = Math.PI / 2;
    scope.position.set(-0.18, 1.44, 0.14);
    root.add(scope);
  }

  root.add(legL, legR, torso, collar, coatTail, head, hair, armL, armR);
  return { root, legL, legR, armL, armR };
}

export function createPlayerAvatar(T, scene) {
  const rig = buildHumanoid(T, {
    coatColor: 0x1c2430,
    shirtColor: 0xd8dce2,
    hairColor: 0x16181e,
    cloak: true,
    sword: true,
  });
  rig.root.visible = false;
  scene.add(rig.root);

  return {
    setVisible(v) {
      rig.root.visible = v;
    },
    update(t, pos, yaw, speedMag) {
      rig.root.position.set(pos.x, pos.y - 1.58, pos.z);
      rig.root.rotation.y = yaw + Math.PI;
      const stride = Math.min(1, speedMag / 5.4);
      const swing = Math.sin(t * 9.5) * 0.55 * stride;
      rig.legL.rotation.x = swing;
      rig.legR.rotation.x = -swing;
      rig.armL.rotation.x = -swing * 0.7;
      rig.armR.rotation.x = swing * 0.7;
    },
  };
}

export function createFloor058NPCs(T, scene) {
  const npcDefs = [
    {
      id: 'dominic',
      name: '鐘樓調音師・Dominic',
      role: '北側鐘樓底座 / 聲學調音師',
      pos: new T.Vector3(11.5, 1.2, -22.0),
      coatColor: 0x1b365d,
      prop: 'tuningFork',
      hasCat: true,
      dialog: '「依序去東側拍賣行拿《潮汐調律信物》→ 西側外緣燈塔轉光束鎖定湖心 → 最後回這座北側鐘樓轉動排水閥門，水位退去後南側沉沒鏡廳的石階就會顯露！」',
    },
    {
      id: 'victor',
      name: '維克多・洛朗',
      role: '東側拍賣行 / 首席拍賣官',
      pos: new T.Vector3(24.5, 0, 5.5),
      coatColor: 0x1e2c3d,
      hairColor: 0x5c4b3c,
      prop: 'gavel',
      hasCat: false,
      dialog: '「拍賣行台座上放著《潮汐調律信物》【步驟 1】。拿完沿著東側凌空白石長橋（⚠️ 熱點 B）往南走時，千萬小心兩側開闊處的紅名夾擊與濕滑側滑。」',
    },
    {
      id: 'kael',
      name: '「灰隼」凱爾',
      role: '西礁柱廊哨站 (⚠️熱點A) / 情報販子',
      pos: new T.Vector3(-26.5, 0, 4.0),
      coatColor: 0x9aa3ab,
      hairColor: 0x2c3038,
      cloak: true,
      prop: 'spyglass',
      hasCat: false,
      dialog: '「西礁哨站石柱死角多（⚠️ 熱點 A），往南過橋到外緣斷崖燈塔（⚠️ 熱點 C）轉動光束鎖定湖心【步驟 2】時，提防紅名在高台堵截！」',
    },
  ];

  const npcs = [];
  for (const def of npcDefs) {
    const rig = buildHumanoid(T, def);
    rig.root.position.copy(def.pos);
    rig.root.add(makeNameplateSprite(T, def.name, def.role));

    let catTail = null;
    if (def.hasCat) {
      const cat = new T.Group();
      cat.position.set(0.58, 0, 0.38);
      const body = new T.Mesh(new T.BoxGeometry(0.22, 0.18, 0.34), new T.MeshStandardMaterial({ color: 0xebe7df, roughness: 0.8 }));
      body.position.y = 0.11;
      const scarf = new T.Mesh(new T.CylinderGeometry(0.09, 0.09, 0.06, 8), new T.MeshStandardMaterial({ color: 0x1a4b84 }));
      scarf.position.set(0, 0.19, 0.12);
      catTail = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 0.22, 6), new T.MeshStandardMaterial({ color: 0xc9a96e }));
      catTail.position.set(0, 0.22, -0.18);
      cat.add(body, scarf, catTail);
      rig.root.add(cat);
    }

    scene.add(rig.root);
    npcs.push({ ...def, rig, catTail });
  }

  return {
    findNearest(playerPos, maxDist = 4.2) {
      let best = null;
      let bestD = maxDist;
      for (const n of npcs) {
        const d = Math.hypot(playerPos.x - n.pos.x, playerPos.z - n.pos.z);
        if (d < bestD) {
          bestD = d;
          best = n;
        }
      }
      return best;
    },
    update(t, playerPos) {
      for (const n of npcs) {
        const dx = playerPos.x - n.pos.x;
        const dz = playerPos.z - n.pos.z;
        if (dx * dx + dz * dz < 81) {
          n.rig.root.rotation.y = Math.atan2(dx, dz);
        }
        n.rig.armR.rotation.x = Math.sin(t * 1.6 + n.pos.x) * 0.06;
        if (n.catTail) n.catTail.rotation.z = Math.sin(t * 3.5) * 0.35;
      }
    },
  };
}
