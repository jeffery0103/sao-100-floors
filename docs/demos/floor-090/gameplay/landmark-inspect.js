/**
 * 第 90 層《蒼穹迴廊》— Phase 2 地標環境銘牌與觀景台出征青銅牌輕量互動模組（按 [E] 查看）
 *
 * 設計重點：
 * 1. 直接複用主倉 S14 共用目標選取器（../../shared/interact/target.js#createInteractTargets），零重複造輪子！
 * 2. 100% 純環境五感與建築空間描寫（68.2 kPa 氣壓、89.2°C 沸點、12s 巨鐘心跳、下層萬家星火），
 *    絕不綁死任何尚未定案的 NPC 名字、任務劇情或 Boss 招式，日後劇情怎麼改都完全相容！
 * 3. 行近自動浮現低調 SAO 冷鋼玻璃提示膠囊「[E] 檢視銘牌」，按 E 展開／收起，走遠或開系統選單時自動收合。
 */

import { createInteractTargets } from '../../shared/interact/target.js';
import {
  HERO_LANDMARK_SLOTS,
  OUTSKIRTS_AND_BOSS_SLOTS,
  mapToWorld
} from '../config/world-data.js';

const LANDMARK_LORE = {
  // [類別 A：真實碑刻與留信 — 全城僅 4 處真正有牌／有信的位置出現引號原句]
  'keepers-vestibule': {
    title: '守燈人託付迴廊',
    tag: '南崖避風拱廊 · 家書木格',
    desc: '石拱擋去了崖外呼嘯的寒風。整面木格塞滿封好火漆的羊皮信與備用結晶袋，最舊的一格邊緣已被摩挲得發亮，底下留著一行淺淺的刀刻：「若滿月前未取回，請拆封寄往第 50 層。」'
  },
  'lantern-rim-overlook': {
    title: '白大理石燈火觀景長廊 · 出征立約青銅牌',
    tag: '正南外懸 45m · 俯瞰 1–89 層星河',
    desc: '手掌扶上結霜鐵欄時傳來刺骨涼意，整排青銅小牌在夜風裡輕撞出細碎清響。最外側一枚牌面還留著新刻的銀亮痕跡：「第九十層先鋒第三小隊——願歸來時，腳下萬家燈火一盞未滅。」'
  },
  'recruitment-board-wall': {
    title: '千人公會招募公告牆',
    tag: '西門防風石牆 · 委託羊皮單',
    desc: '十幾張東南礦場護衛與裂谷巡檢的懸賞單在風裡獵獵作響。角落剛釘上一張墨跡未乾的急招木牌：「明晨北上試劍原，缺一名熟練重盾換手的副坦；不問公會出身，戰利品均分。」'
  },
  'north-apothecary-gate': {
    title: '星樞北門雙塔防風城門樓',
    tag: '守燈廊北界 · 出城拱洞',
    desc: '踏入雙塔拱洞的瞬間，零下十多度的平流層狂風立刻灌進領口。門柱被一柄斷匕首釘著最後一塊鐵皮警告牌：「出了此門再無遮蔽——檢查冰爪、收緊披風扣、記住身後燈塔方位。」'
  },

  // [類別 B：純動態瞬間留白 — 無告示牌、無說教，只捕捉眼前正在發生的無聲畫面]
  'whitesteel-foundry': {
    title: '白鋼鑄鐘坊大鍛廳',
    tag: '三連開放拱廊 · 38 Hz 共振鍛台',
    desc: '爐火烤乾了肩頭積雪，鐵砧旁卻安靜得異乎尋常——老匠人正高舉重錘懸停半空屏息等待，直到第十二秒天頂巨擺低沉的 38 Hz 震波穿透鞋底，鍛錘才轟然砸落炸開漫天火星。'
  },
  'cloudmist-bathhouse': {
    title: '雲霧暖湯大浴場',
    tag: '地熱蒸汽圓頂 · 休整石館',
    desc: '乳白色地熱水霧從石門縫隙湧出，在冰冷的護甲邊緣凝成細密水珠。門廊木架整齊排著十幾雙沾滿冰渣的鐵齒戰靴，霧氣瀰漫的石窗內偶爾傳來卸下重裝後的長長嘆息。'
  },
  'north-apothecary-tavern': {
    title: '北門急救藥鋪 & 壯行酒亭',
    tag: '誓師廣場西側 · 出征前哨',
    desc: '綠百葉窗下混雜著苦澀草藥與烈酒氣味，幾名披掛齊整的前衛正低頭一圈圈纏緊護腕繃帶，誰也沒有多說話。吧檯木沿整齊疊著數十隻喝空倒扣的粗陶酒碗。'
  },
  'windbreak-arch-camp': {
    title: '西郊・斷拱守風營',
    tag: '雙跨古斷拱 · 荒原駐營',
    desc: '兩道覆霜古石拱勉強劈開高空橫風，火堆旁木箱上的積雪剛被掃開不久，吊鍋裡翻滾著鹹肉乾與雪水煮成的濃湯，巡邏小隊顯然剛離開去附近換班。'
  },
  'last-camp-before-blade': {
    title: '劍前最後孤營',
    tag: '決戰環牆百步外',
    desc: '低矮單帳外只剩半熄的暗紅炭燼與一隻反扣的鐵皮水壺；雪地上留著一排筆直走向北方環牆、再也沒有折返的深靴印。'
  },

  // [類別 C：硬核攻略組冷數據／貨單／沙盤標記 — 純實務紀錄，不煽情]
  'barometric-clocktower': {
    title: '氣壓報時鐘樓',
    tag: '中軸石塔 · 即時水銀儀表',
    desc: '塔基水銀氣壓計與風速盤正隨天頂配重鏈規律微顫——當前讀數：68.2 kPa（平流層低壓穩定）、北荒原陣風 13.8 m/s、距下一輪天頂主齒輪換向尚餘 4 次巨擺週期。'
  },
  'vanguard-conclave-hall': {
    title: '公會聯合前哨總部',
    tag: '聯席議事大殿 · 等高石雕沙盤',
    desc: '長桌中央的第九十層立體石雕沙盤插滿標示巡邏線的鐵旗：東南礦索線標為暢通綠旗，東側配重深谷邊緣則被紅蠟封死並插上三支代表強風落石的黑鐵短旗。'
  },
  'cloudsail-terminal': {
    title: '雲帆商會大倉棧',
    tag: '西南 250° 運補高架終點',
    desc: '剛從懸崖吊臂卸下的貨箱還帶著下層雲海的濕霜，箱蓋烙著第 76 層黑炭四十箱、第 85 層粗鹽十八桶與生鐵錠十二捆的商隊火印，滑輪組仍在頭頂吃力運轉。'
  },

  // [類別 D：高寒山城的生活煙火切片 — 日常細節與生存智慧]
  'starfire-tavern-inn': {
    title: '星火大酒館 & 十夜亭',
    tag: '16 肋拱玻璃穹頂暖廳',
    desc: '因低氣壓令水在 89.2°C 便會沸騰，大廳中央鎮著一座厚壁冷鋼高壓巨型湯爐。隔著結霜花窗能看見冒險者圍坐烘手，門邊粉筆牌記著北上小隊可免費續湯的慣例。'
  },
  'high-pressure-bakery': {
    title: '89 層高壓麵包坊 & 熱飲亭',
    tag: '雙層鑄鐵密封烤爐',
    desc: '密封爐門彈開卡榫時噴出濃郁焦香的黑麥蒸氣。剛買到熱圓麵包的年輕劍士沒急著吃，而是先塞進胸甲內襯當暖爐暖手，領口頓時冒出一縷白煙。'
  },
  'skybridge-teahouse': {
    title: '天橋提燈茶座 & 磨刀攤',
    tag: '凌空雙拱石橋交匯',
    desc: '立於兩層石屋屋頂之間的拱橋交匯點，往下看是提燈穿行的深巷，抬頭便是遮天冷白鋼齒輪。橋頭磨刀石還留著水痕，矮几上擱著半碗冒熱氣的薑茶與兩枚壓碗的柯爾銅幣。'
  },
  'starlight-greenhouse': {
    title: '溫室微光花房',
    tag: '雙層保溫鍛鐵玻璃館',
    desc: '結霜玻璃內透出柔和溫潤的蜂蜜色燈光，一排排耐寒高山止血草與苦薄荷在暖氣裡舒展葉片，後屋窗台整齊晾著剛剪下陰乾的草藥束。'
  },
  'outfitters-row': {
    title: '防滑齒靴與耐寒大衣老街',
    tag: '冰爪戰靴與厚蠟披風工坊',
    desc: '櫥窗掛滿厚羊毛領防風大衣與嵌鋼齒皮靴。工坊門前特意鋪了一塊潑水結冰的斜石板供買家試踩抓地力，冰面上已留下密密麻麻深淺不一的鋼齒刮痕。'
  },

  // [類別 E：巨構與荒原的純物理敬畏感 — 尺度、寒風與金屬聲景]
  'sky-winch-supply-depot': {
    title: '蒼穹外懸物資匯集站',
    tag: '西南 250° 懸崖 · 三座巨型絞盤',
    desc: '腳下岩板隨三座暗鋼絞盤的咬合傳來沉重震顫，粗如手臂的鋼纜筆直沒入下方無邊雲海；極目下望，雲隙深處隱約閃動著第八十九層吊運站的橘紅信號燈。'
  },
  'meteoric-iron-quarry': {
    title: '天穹隕鐵露天礦場',
    tag: '東南高崖 +55m · 冷白鋼礦脈',
    desc: '高崖橫風捲起冰晶打在面甲上啪啪作響，斷層岩壁裸露著泛冷銀寒光的隕鐵礦脈。避風石凹裡擱著磨損的十字鎬與一壺凍出冰碴的淡茶，鋼索滑車在深谷上空拉出悠長嗡鳴。'
  },
  'starlight-blade-cairn': {
    title: '無頂星海圓形劍塚（外環銘石）',
    tag: '正北 Ø96m · 91 層底盤退開處',
    desc: '壓在整座山城頭頂的第九十一層鋼鐵底盤在此自然收束退開，無雲平流層的深藍星海毫無遮攔地傾瀉而下。寒風穿過環牆內斜插的百柄覆霜古劍，激起低沉如潮的金屬共鳴。'
  }
};

function buildLandmarkTargets() {
  const list = [];
  const allSlots = [...HERO_LANDMARK_SLOTS, ...OUTSKIRTS_AND_BOSS_SLOTS];
  for (const slot of allSlots) {
    const lore = LANDMARK_LORE[slot.id];
    if (!lore || !slot.mapPos) continue;
    const w = mapToWorld(slot.mapPos.x, slot.mapPos.y, slot.mapPos.floorZ || 0);
    const span = Array.isArray(slot.size) ? Math.max(slot.size[0] || 12, slot.size[2] || 12) : 16;
    const range = Math.min(28.0, Math.max(9.5, span * 0.34));
    list.push({
      id: slot.id,
      wx: w.x,
      wy: w.y,
      wz: w.z,
      range,
      lore
    });
  }
  return list;
}

export function createFloor090LandmarkInspector({ onTriggerCue = null } = {}) {
  const targets = buildLandmarkTargets();
  let cardOpenForId = null;
  let disposed = false;

  // 建立輕量 SAO 冷鋼毛玻璃 UI（零侵入既有 style.css）
  const styleEl = document.createElement('style');
  styleEl.textContent = `
    .f090-inspect-pill {
      position: fixed; left: 50%; bottom: 88px; transform: translateX(-50%);
      z-index: 40; padding: 7px 16px; border-radius: 999px;
      background: rgba(14, 23, 42, 0.84); border: 1px solid rgba(240, 168, 84, 0.55);
      color: #f3efe6; font: 600 13px/1.35 "Noto Serif TC", sans-serif;
      letter-spacing: 0.04em; backdrop-filter: blur(8px);
      box-shadow: 0 6px 20px rgba(0, 0, 0, 0.42); pointer-events: auto; cursor: pointer;
      transition: opacity 0.18s ease, transform 0.18s ease;
    }
    .f090-inspect-pill.hidden { opacity: 0; pointer-events: none; transform: translateX(-50%) translateY(6px); }
    .f090-inspect-key {
      display: inline-block; padding: 1px 7px; margin-right: 7px; border-radius: 4px;
      background: rgba(240, 168, 84, 0.22); border: 1px solid rgba(240, 168, 84, 0.72);
      color: #ffd28a; font-family: "JetBrains Mono", monospace; font-size: 12px;
    }
    .f090-inspect-card {
      position: fixed; left: 50%; bottom: 132px; transform: translateX(-50%);
      z-index: 41; width: min(460px, 90vw); padding: 16px 20px; border-radius: 10px;
      background: linear-gradient(165deg, rgba(16, 26, 46, 0.94), rgba(10, 17, 32, 0.96));
      border: 1px solid rgba(200, 212, 224, 0.38); border-left: 3px solid #f0a854;
      color: #ece8df; backdrop-filter: blur(10px);
      box-shadow: 0 14px 36px rgba(0, 0, 0, 0.55);
      transition: opacity 0.2s ease;
    }
    .f090-inspect-card.hidden { opacity: 0; pointer-events: none; }
    .f090-inspect-card-tag {
      color: #8ad8ff; font: 600 11px/1.3 "JetBrains Mono", monospace;
      letter-spacing: 0.06em; margin-bottom: 4px;
    }
    .f090-inspect-card-title {
      color: #fff6e8; font: 700 16px/1.35 "Noto Serif TC", serif; margin-bottom: 8px;
    }
    .f090-inspect-card-desc {
      color: #d7e0ec; font: 400 13.5px/1.65 "Noto Serif TC", serif; margin: 0;
    }
  `;
  document.head.appendChild(styleEl);

  const pillEl = document.createElement('button');
  pillEl.type = 'button';
  pillEl.className = 'f090-inspect-pill hidden';
  document.body.appendChild(pillEl);

  const cardEl = document.createElement('aside');
  cardEl.className = 'f090-inspect-card hidden';
  cardEl.setAttribute('aria-live', 'polite');
  cardEl.innerHTML = `
    <div class="f090-inspect-card-tag"></div>
    <div class="f090-inspect-card-title"></div>
    <p class="f090-inspect-card-desc"></p>
  `;
  document.body.appendChild(cardEl);

  const dialogEl = document.getElementById('window');
  let activeMode = 'explore';

  const picker = createInteractTargets({
    margin: 0.8,
    range: 14.0,
    blocked: () => Boolean(dialogEl?.open) || activeMode !== 'explore'
  });

  function closeCard() {
    cardOpenForId = null;
    cardEl.classList.add('hidden');
  }

  function openOrToggleCard(item) {
    if (!item) return;
    if (cardOpenForId === item.id) {
      closeCard();
      return;
    }
    cardOpenForId = item.id;
    cardEl.querySelector('.f090-inspect-card-tag').textContent = item.lore.tag;
    cardEl.querySelector('.f090-inspect-card-title').textContent = item.lore.title;
    cardEl.querySelector('.f090-inspect-card-desc').textContent = item.lore.desc;
    cardEl.classList.remove('hidden');
    if (typeof onTriggerCue === 'function') {
      try { onTriggerCue(item.id); } catch {}
    }
  }

  pillEl.addEventListener('click', () => {
    const cur = picker.current;
    if (!cur) return;
    const found = targets.find((t) => t.id === cur.id);
    openOrToggleCard(found);
  });

  function onKeyDown(e) {
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.code === 'Escape' && cardOpenForId) {
      closeCard();
      return;
    }
    if (e.code === 'KeyE' && activeMode === 'explore' && !dialogEl?.open) {
      const cur = picker.current;
      if (!cur) return;
      const found = targets.find((t) => t.id === cur.id);
      openOrToggleCard(found);
    }
  }
  window.addEventListener('keydown', onKeyDown);

  function update(playerState) {
    if (disposed || !playerState?.playerPos) return;
    activeMode = playerState.mode || 'explore';
    const px = playerState.playerPos.x;
    const pz = playerState.playerPos.z;

    const candidates = targets.map((t) => ({
      id: t.id,
      distance: Math.hypot(px - t.wx, pz - t.wz),
      range: t.range,
      available: true,
      prompt: t.lore.title,
      use: () => openOrToggleCard(t)
    }));

    const shown = picker.update(candidates);
    if (!shown) {
      pillEl.classList.add('hidden');
      if (cardOpenForId) closeCard();
      return;
    }

    if (cardOpenForId && cardOpenForId !== shown.id) {
      closeCard();
    }
    const actionVerb = cardOpenForId === shown.id ? '收起銘牌' : '檢視銘牌';
    pillEl.innerHTML = `<span class="f090-inspect-key">E</span>${actionVerb} · ${shown.prompt}`;
    pillEl.classList.remove('hidden');
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    window.removeEventListener('keydown', onKeyDown);
    pillEl.remove();
    cardEl.remove();
    styleEl.remove();
  }

  return {
    update,
    closeCard,
    dispose
  };
}
