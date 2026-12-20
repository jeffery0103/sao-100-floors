// 已登錄的樓層與場景。網址只接受這裡登錄過的識別碼（RFC-0011 §2.4）。
// 欄位沿用 RFC-0011 §2.3 的描述檔草案；zone_id 先留空，對應世界包區域 id 時再補。
//
// 試驗範圍只放提案人自己的樓層。其他樓層照舊從原本的單層網址開啟。

export const FLOORS = {
  80: {
    floor: 80,
    module_api: 1,
    title: '第 80 層：雲層穿破點',
    renderer: 'three-r170',
    zone_id: null,
    entry: 'town',
    scenes: {
      // 城鎮／UI 場景：原本的單層頁面，用可嵌入舊頁的方式掛載，不改原檔
      town: {
        title: '赫利奧斯破雲站',
        safe_point: 'gate',
        load: async () => {
          const { createLegacyFrameModule } = await import('./adapters/legacy-frame.js');
          return createLegacyFrameModule({
            url: new URL('../../demos/floor-080/index.html', import.meta.url).href,
            params: { linkstart: '0' }, // 原頁已支援：主程式登入過一次，子頁不再重播
            forward: ['tdQ', 'tier', 'tdTime'], // 轉送畫質與天空時間參數，便於對照量測
            title: '第 80 層 赫利奧斯破雲站',
            // 用原頁現有的載入畫面判斷就緒，不改原頁
            readyWhen: (win) => !!win.document.getElementById('f80Loading')?.classList.contains('done'),
            progress: (win) => win.document.getElementById('f80LoadingText')?.textContent,
          });
        },
      },
      // 戰鬥場景：直接照樓層模組介面寫的原生模組，用來驗證掛載、卸載和輸入路由
      arena: {
        title: '戰鬥試驗場（測試場景）',
        safe_point: 'entrance',
        load: () => import('../../demos/floor-080/shell/arena.js'),
      },
    },
    required: ['input', 'ui', 'frame', 'travel'],
    optional: ['save', 'settings'],
    actions: ['move.forward', 'move.back', 'move.left', 'move.right', 'move.jump', 'combat.attack', 'combat.skill', 'combat.dodge', 'world.interact'],
    hud_slots: ['objective'],
  },
};

export function resolveDestination(floorParam, sceneParam) {
  const n = Number.parseInt(floorParam, 10);
  const floor = FLOORS[n];
  if (!floor) return null;
  const scene = sceneParam && Object.hasOwn(floor.scenes, sceneParam) ? sceneParam : floor.entry;
  return { floor: n, scene };
}

export function listDestinations() {
  const out = [];
  for (const f of Object.values(FLOORS)) {
    for (const [id, s] of Object.entries(f.scenes)) out.push({ floor: f.floor, scene: id, title: `${f.floor}F ${s.title}` });
  }
  return out;
}
