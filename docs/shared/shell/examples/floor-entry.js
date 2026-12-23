// 樓層描述檔範例。
// 樓層編號和名稱只是示範，不代表那一層的內容；請換成你自己的樓層。
// 這一筆通得過 descriptor.js 的 checkFloorEntry 檢查。
// 還沒實作的欄位和檢查，每一行註解都會註明。

export const exampleFloor = {
  floor: 99,                    // 1 到 100 的整數；這裡只是示範
  module_api: 1,                // 介面版本；主程式不支援就不掛載
  title: '示範樓層（不是真實的樓層內容）',
  renderer: 'canvas2d',         // 只是說明用
  zone_id: null,                // 世界包的區域編號，還沒有就填 null

  entry: 'hall',                // 預設場景的 ID
  scenes: {
    hall: {
      title: '示範大廳',
      safe_point: 'gate',       // 玩家回到這個場景時站的位置，和場景 ID 不同
      load: () => import('./minimal-module.js'),   // 回傳樓層模組（匯出 mount）
    },
  },

  required: ['input', 'ui', 'frame', 'travel'],   // 缺了就不掛載
  optional: ['save', 'settings'],                 // 有就用
  actions: ['move.forward', 'move.back', 'move.left', 'move.right', 'move.jump', 'world.interact'],
  hud_slots: ['objective'],     // HUD 欄位的內容預留，尚未實作

  // 草案，尚未定案：關掉兩個共用系統。鍵名用共用目錄名。主程式現在還沒有掛任何這類系統。
  shared: { 'quest-log': false, 'shop': false },
};
