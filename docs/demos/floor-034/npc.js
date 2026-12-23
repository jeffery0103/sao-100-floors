// 第 34 層 3D 哨站鎮 — NPC 具象（程序版首幀＋全服擴充模型庫 GLB 延遲熱替換，見 main.js loadNpcGlbs）與人格卡資料
// ai_assisted: true | ai_role: 人類層主定 NPC 定位，AI 協助人格卡與實作，待層主逐字審校 | human_curator: @jacky013579
// 資料來源：floors/floor-034/npcs/ 五張人格卡（作息、對話鉤子、知識邊界）
export const NPC_DEFS = [
  {
    id: "harrow", name: "哈洛・芬恩", role: "獵場監", color: 0x5a6e8c, accent: 0xd8c98a, skin: 0xd9a37e, hair: 0x4a3a28,
    route: [["board", 26], ["office", 20], ["scale", 14], ["auction", 12]],
    model: { file: "npcs/npc_assault_light_knight.glb", height: 1.76, label: "攻略組制式輕甲騎士" },
    greet: "新面孔。轉移門那頭來的？我是哈洛，獵場監。\n先講清楚：這層樓的獵場不是無主之地，獵得太狠，整層樓會反過來獵你。數字不會說謊——告示板上的族群指數，就是這座鎮的命。",
    topics: [
      { label: "領取獵照與驅獸哨", quest: true },
      { label: "告示板怎麼看？", lines: "五個獵區，A 到 D 每週競標獵權，E 區古森邊緣禁獵。\n指數 70 以上繁盛、40 到 69 穩定、20 到 39 枯竭，跌破 20 就是崩落——獸群會沿獸道遷徙，鄰接鎮子的區會衝擊護欄線。\nC 區現在 44，旁邊那個向下箭頭，是我今早畫的。畫得很用力。" },
      { label: "C 區帳目異常", needFlag: "flag_f034_hunting_license_issued",
        lines: "……你也看出來了。秤重帳目和告示板指數對不上，差額不大，但一直都在。\n我的人全是嫌疑人，我需要局外人。先在鎮上走走，聽聽各方說法——米拉、塞西、圖克、凜，他們每個人都只握著一塊拼圖。\n（主線第一幕後段：調查將於後續版本開放）" },
      { label: "舊哨站事件", lines: "制度是踩著那次過度獵殺建立的。細節……官方說法寫在紀錄裡，你去查得到。\n我能說的只有：攻略再急，也不能把獵場獵到崩落。這不是權力，是贖罪。" }
    ]
  },
  {
    id: "mira", name: "米拉・哨", role: "哨站長", color: 0x3f5a4a, accent: 0xc0c8cc, skin: 0xc98d64, hair: 0x22201e,
    route: [["tower", 22], ["gateN", 14], ["board", 10], ["gateNW", 14]],
    model: { file: "npcs/npc_town_gate_guard.glb", height: 1.82, label: "主城城門衛兵" },
    greet: "站住。……新來的，腳步聲沒受過訓練。\n米拉，哨站長。護欄線內歸我管。聽聲音，不要看數字。",
    topics: [
      { label: "獸群動向", lines: "北邊草原，蹄聲成片，速度慢，遷徙主幹道正常。\n東北溪谷——獸鳴比上週少。先聽不見獸鳴，只剩水聲，那就是崩落前兆。告示板要晚半天才寫得出來。" },
      { label: "守鎮事件", lines: "任一區崩落，獸群衝護欄線，我指揮，你聽令或自行其是，自己選。\n命令可以被質疑，但要在打完之後。護欄線內的人，一個都不能少。" },
      { label: "夜哨（支線）", lines: "入夜後上哨塔，我教你聽方位。東北兩百，獸群，速度快——聽得懂這種句子，再來。\n（支線《夜哨》將於後續版本開放）" }
    ]
  },
  {
    id: "ceci", name: "塞西・帳", role: "競標師", color: 0x7a4a5e, accent: 0xe8d8a8, skin: 0xe8b48f, hair: 0x6e3a2a,
    route: [["auction", 30], ["inn", 16], ["board", 10]],
    model: { file: "npcs/npc_potion_crystal_merchant.glb", height: 1.70, label: "藥水＆結晶道具商人" },
    greet: "歡迎來到競標所。我是塞西，獵權競標由我主持。\n價高者得，童叟無欺。——你剛才是不是想問我各公會的底價？每個人第一次都想問。",
    topics: [
      { label: "競標規則", lines: "密封投標，每週一輪，A 到 D 四區。防壟斷：單一公會同時最多兩區、同區連續持有上限兩週。\n散人有 20% 配額抽籤，不可轉讓；每日試獵照 300 Col 上下，依當日族群狀態浮動。保證金依獵區而定，得標後計入獵權費用。" },
      { label: "買情報", lines: "（微笑，敲兩下桌面）競標所的信譽是我唯一的資產。賣一次情報，密封投標就沒人信了，我跟著完蛋。\n倒是有人借我的名聲在賣——行為特徵我可以告訴你：只收現金、從不在競標所附近交易、報價永遠比市價低一成。剩下的，自己查。" },
      { label: "休獵補償", lines: "休獵決議通過，補償由哨站基金支付，競標收入與試獵照費用都進基金。\n制度活著，我才有飯吃。所以我站在制度這一邊——不是清高，是生意。" }
    ]
  },
  {
    id: "tuck", name: "圖克・皮", role: "皮革工匠", color: 0x6e4a2f, accent: 0x3a2a1c, skin: 0xb57a4e, hair: 0x8a8a86,
    route: [["workshop", 34], ["scale", 10]],
    model: null, // 圖克約五十歲男性，共用庫無合適模型，保留程序版（層主決定）
    greet: "看皮還是看人？工坊只收帶獵照印記的貨。\n圖克。皮不會說謊，秤會——這句話你遲早會懂。",
    topics: [
      { label: "皮革加工與收購", lines: "合法皮貨依成色計價，防具訂製 1,500 Col 起，依素材階梯浮動。\n走私品不收，任何價格都不行。摸一下邊緣就知道是不是洗白貨——經我手的皮，我認得。" },
      { label: "秤重所的異常", lines: "（繼續手上的活，沉默一會兒）秤重所每個人的手我都認得。哪隻手在秤桿上停留得久一點，我比誰都清楚。\n但上次我說真話，換來的是制度。拿證據來，再談。" },
      { label: "舊哨站事件", lines: "制度踩著死人建立，就不該拿來表演贖罪。\n……現在不談。等你證明這次說出來會有不一樣的結果。" }
    ]
  },
  {
    id: "rin", name: "凜・錄", role: "生態紀錄員兼獸醫", color: 0x4a7a6e, accent: 0xf0e6cc, skin: 0xe0aa84, hair: 0x2e4a3a,
    route: [["record", 28], ["board", 12], ["gateNW", 12]],
    model: { file: "npcs/npc_intel_ranger.glb", height: 1.72, label: "情報游俠" },
    greet: "噓，收容棚裡有幼獸在睡。我是凜，生態紀錄員，兼獸醫。\n先說好：我不是馴獸師。救好的幼獸一律野放，不建立夥伴關係。",
    topics: [
      { label: "遷徙情報", lines: "告示板寫的是昨天，獸群走的是今天。我的紀錄比告示板和哨塔都準。\n但情報只給證明過自己的人——公會出多少錢我都不賣。獵團的人看幼獸的眼神是秤重的眼神，我拉門簾就是做給他們看的。" },
      { label: "族群狀態判讀", lines: "C 區 44，還在往下掉。溪谷水邊獸鳴先消失，這是崩落徵兆，米拉也聽到了。\n休獵決議的關鍵票在我手上——數據支持休獵，我就投休獵。就這麼簡單。" },
      { label: "支線《幼獸》", lines: "在獵區發現受傷幼獸，先固定、止血，不要抱著跑。處置抉擇會決定我信不信你。\n最近 C 區溪谷溪邊有幼獸的嗚咽——你若遇見，帶回來給我，或至少告訴我你的選擇。" }
    ]
  }
];

function makeNameSprite(THREE, text, sub) {
  const c = document.createElement("canvas"); c.width = 512; c.height = 160;
  const g = c.getContext("2d");
  g.textAlign = "center";
  g.font = "700 54px 'Noto Sans TC',sans-serif";
  g.shadowColor = "rgba(0,0,0,.85)"; g.shadowBlur = 10;
  g.fillStyle = "#ffffff"; g.fillText(text, 256, 62);
  g.font = "400 36px 'Noto Sans TC',sans-serif"; g.fillStyle = "#ffd98a";
  g.fillText(sub, 256, 118);
  // SAO 菱形游標
  g.shadowBlur = 0; g.fillStyle = "#7fd95e";
  g.beginPath(); g.moveTo(256, 128); g.lineTo(272, 144); g.lineTo(256, 158); g.lineTo(240, 144); g.closePath(); g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(2.6, 0.81, 1);
  sp.position.y = 2.35;
  return sp;
}

// 程序化 humanoid：關節 Group 姿態，步態擺臂擺腿
export function createNpcFigure(THREE, def) {
  const group = new THREE.Group();
  const mat = (color, rough = 0.85) => new THREE.MeshStandardMaterial({ color, roughness: rough });
  const coat = mat(def.color), accent = mat(def.accent, 0.6), skin = mat(def.skin, 0.7), hairM = mat(def.hair, 0.95);
  const box = (w, h, d, m, x, y, z) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z); mesh.castShadow = true;
    return mesh;
  };
  // 軀幹（長外套）+ 腰帶 + 圍巾/領巾
  const torso = box(0.46, 0.78, 0.27, coat, 0, 1.12, 0);
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.38, 0.55, 8), coat);
  skirt.position.y = 0.62; skirt.castShadow = true;
  const belt = box(0.48, 0.09, 0.29, accent, 0, 0.92, 0);
  const scarf = box(0.34, 0.13, 0.3, accent, 0, 1.5, 0);
  // 頭 + 髮 + 五官（眼睛/眉/鼻/嘴/耳）+ 頸
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.14, 10), skin);
  neck.position.y = 1.56;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 16), skin);
  head.scale.set(0.92, 1.08, 0.98);
  head.position.y = 1.74; head.castShadow = true;
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.175, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58), hairM);
  hair.scale.set(0.95, 1.05, 1.0);
  hair.position.set(0, 1.78, -0.018);
  const hairBack = box(0.3, 0.42, 0.09, hairM, 0, 1.52, -0.13);
  const face = new THREE.Group(); face.name = "npc-face";
  const dark = mat(0x241a14, 0.6);
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), dark);
    eye.position.set(0.055 * sx, 1.755, 0.148); face.add(eye);
    const brow = box(0.05, 0.012, 0.012, hairM, 0.055 * sx, 1.80, 0.15);
    brow.rotation.z = -0.12 * sx; face.add(brow);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), skin);
    ear.scale.set(0.45, 1, 0.7); ear.position.set(0.148 * sx, 1.73, 0); face.add(ear);
  }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.055, 8), skin);
  nose.rotation.x = Math.PI / 2.4; nose.position.set(0, 1.71, 0.16); face.add(nose);
  const mouth = box(0.055, 0.011, 0.012, mat(0x8a4a3a, 0.7), 0, 1.645, 0.145); face.add(mouth);
  const beard = def.id === "tuck" // 圖克：灰鬍（約五十歲工匠）
    ? box(0.17, 0.16, 0.05, hairM, 0, 1.60, 0.115) : null;
  if (beard) face.add(beard);
  // 手臂（肩關節 pivot）
  function arm(side) {
    const pivot = new THREE.Group();
    pivot.position.set(0.29 * side, 1.44, 0);
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), coat);
    const upper = box(0.115, 0.34, 0.135, coat, 0, -0.18, 0);
    const elbow = new THREE.Group(); elbow.position.y = -0.36; elbow.rotation.x = -0.28;
    const fore = box(0.095, 0.30, 0.115, coat, 0, -0.14, 0);
    const cuff = box(0.11, 0.07, 0.13, accent, 0, -0.27, 0);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 10), skin);
    hand.scale.set(0.85, 1.25, 0.9); hand.position.y = -0.36;
    elbow.add(fore, cuff, hand);
    pivot.add(shoulder, upper, elbow);
    pivot.rotation.z = 0.10 * side;
    pivot.userData.elbow = elbow;
    return pivot;
  }
  function leg(side) {
    const pivot = new THREE.Group();
    pivot.position.set(0.13 * side, 0.82, 0);
    const thigh = box(0.155, 0.40, 0.175, mat(0x3a3f45), 0, -0.20, 0);
    const knee = new THREE.Group(); knee.position.y = -0.42;
    const shin = box(0.125, 0.34, 0.145, mat(0x33383f), 0, -0.17, 0);
    const boot = box(0.145, 0.09, 0.29, mat(0x2c2118), 0, -0.375, 0.055);
    knee.add(shin, boot);
    pivot.add(thigh, knee);
    pivot.userData.knee = knee;
    return pivot;
  }
  const armL = arm(-1), armR = arm(1), legL = leg(-1), legR = leg(1);
  // 道具：米拉長槍、哈洛鑰匙串/粉筆袋、塞西帳本、圖克剝皮刀、凜筆記本
  const props = new THREE.Group(); props.name = "npc-props";
  if (def.id === "mira") {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 2.3, 8), mat(0x6d5136));
    shaft.position.set(0.42, 1.15, 0);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.34, 8), mat(0xc9cdd4, 0.35));
    tip.position.set(0.42, 2.45, 0);
    props.add(shaft, tip);
  } else if (def.id === "harrow") {
    props.add(box(0.16, 0.2, 0.08, mat(0xf2efe4), 0.3, 0.86, 0.1));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.014, 8, 20), mat(0xc9a84c, 0.4));
    ring.position.set(-0.3, 0.84, 0.08); props.add(ring);
  } else if (def.id === "ceci") {
    props.add(box(0.3, 0.4, 0.06, mat(0x4a2f3a), 0.34, 1.05, 0.16));
  } else if (def.id === "tuck") {
    props.add(box(0.05, 0.3, 0.02, mat(0xc9cdd4, 0.3), 0.34, 0.82, 0.12));
    props.add(box(0.44, 0.6, 0.04, mat(0x8a6a48), 0, 1.05, 0.16)); // 皮圍裙
  } else if (def.id === "rin") {
    props.add(box(0.26, 0.34, 0.05, mat(0x7a5a3e), -0.34, 1.02, 0.14));
  }
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.02; shadow.name = "npc-shadow";
  const nameSprite = makeNameSprite(THREE, def.name, def.role);
  nameSprite.name = "npc-name";
  const bodyParts = [torso, skirt, belt, scarf, neck, head, hair, hairBack, face, armL, armR, legL, legR];
  group.add(...bodyParts, props, shadow, nameSprite);
  let phase = Math.random() * 6;
  return {
    group, bodyParts, props, shadow, nameSprite,
    update(dt, speed) {
      phase += dt * (speed > 0.05 ? speed * 3.4 : 1.2);
      const swing = speed > 0.05 ? Math.min(0.65, speed * 0.42) : 0.03;
      armL.rotation.x = Math.sin(phase) * swing;
      armR.rotation.x = -Math.sin(phase) * swing;
      armL.userData.elbow.rotation.x = -0.28 - Math.max(0, Math.sin(phase)) * swing * 0.7;
      armR.userData.elbow.rotation.x = -0.28 - Math.max(0, -Math.sin(phase)) * swing * 0.7;
      legL.rotation.x = -Math.sin(phase) * swing * 0.9;
      legR.rotation.x = Math.sin(phase) * swing * 0.9;
      legL.userData.knee.rotation.x = Math.max(0, Math.sin(phase)) * swing * 1.1;
      legR.userData.knee.rotation.x = Math.max(0, -Math.sin(phase)) * swing * 1.1;
      torso.position.y = 1.12 + Math.abs(Math.sin(phase)) * (speed > 0.05 ? 0.035 : 0.008);
      head.position.y = 1.74 + Math.abs(Math.sin(phase)) * (speed > 0.05 ? 0.035 : 0.008);
    }
  };
}
