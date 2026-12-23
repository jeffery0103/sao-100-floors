# 桌面鍵鼠接入 · RFC-0004 v0.8

<!-- ai_assisted: true · human_reviewed: false -->

適用已有 3D 畫布的探索、戰鬥與王房。從 [S08](../../../systems/integration/README.md#s08鍵鼠手把與觸控) 進來，先查 [手冊 §9](../../../TECH_STACK_AND_ENGINE_MANUAL.md) 與 [完整鍵表及候選方案](../../../rfcs/0004-unified-desktop-input.md)。模組只派送動作，不替遊戲扣血、扣道具、繪製介面、改寫進度或調整戰鬥時間。沒有 DOM 副作用，掛載才開始監聽。

## 一個頁面只留一個桌面入口

在註冊舊監聽**之前**選版。停用舊鍵鼠、技能欄監聽與 HUD 的 bindKeyboard，保留畫面按鈕和其他裝置。無法拆除匿名監聽時用重載切版。回退也需重載，禁止重送已派送的動作。原操作先留在舊版，兩版各驗一次。

以下從 docs/demos/floor-NNN/ 匯入。scene 是樓層提供的物件，將名稱對應到自己的遊戲。畫布需可聚焦（tabindex="0"），登入和開場結束後由玩家點選取得焦點。首次鎖鼠的點擊由宿主先消化，取得鎖定後再設 ready。

```js
import { mountDesktop } from '../../shared/desktop-input/desktop.mjs';
import { createSettings } from '../../shared/desktop-input/settings.mjs';

const prefs = createSettings(); // 訪客，預設不讀寫儲存
const input = mountDesktop({
  canvas, floor: scene.floorNumber, snapshot: prefs.snapshot(),
  active: () => scene.ready && !scene.modal && !scene.editing,
  getInteractTarget: () => scene.currentTarget?.id,
  canUse: e => e.id !== 'item.gadget' || scene.gadgetAvailable(e.phase, e.time),
  isGameFocus: el => !!el.closest('[data-game-hud]'),
  adapter: {
    dispatch(e) {
      if (e.id === 'world.interact')
        return scene.interactOnce(e.target) ? 'accepted' : 'rejected';
      if (e.id === 'move.forward') {
        scene.forward = e.phase === 'start';
        return 'accepted';
      }
      return 'unsupported'; // 逐項接回本層已有的其他能力
    },
    reset(reason) { scene.forward = false; scene.clearInput(reason); }
  },
  present: state => scene.drawInputOverlay(state),
  onError: error => scene.offerLegacyReload(error)
});
// 每一幀在遊戲更新前呼叫 input.tick()，時間使用 performance.now()。
// 開選單、換場、改設定或換玩家前立即 input.reset('scene')。
// 卸載時 input.dispose()。重新套用設定先卸載，再用新 snapshot 掛載。
```

## 鍵鼠和觸控同時使用

把同一個 bridge 實例傳給兩邊，不另綁 bindKeyboard。共用 adapter 但建立兩個 bridge 仍會重複互動。以下替代上例的掛載部分，沿用同一份 prefs 和 canvas。沿用已有 HUD 時直接傳原實例的橋接器，不重建 HUD。

```js
import { createActionBridge } from '../../shared/aincrad-hud/action-bridge.js';
import { createTouchHud } from '../../shared/aincrad-hud/hud.js';
import { createInteractTargets } from '../../shared/interact/target.js';

const active = () => scene.ready && !scene.modal && !scene.editing;
const pick = createInteractTargets({blocked: () => !active()});
const adapter = {
  dispatch: e => e.id === 'world.interact' ? pick.dispatch(e) : scene.dispatch(e),
  reset: reason => scene.clearInput(reason)
};
const bridge = createActionBridge(adapter, {scheme:'a'});
const hud = createTouchHud({bridge, root:scene.hudRoot});
const input = mountDesktop({
  canvas, adapter, bridge, active, snapshot:prefs.snapshot(), floor:scene.floorNumber,
  getInteractTarget: pick.getInteractTarget,
  canUse: e => e.id !== 'item.gadget' || scene.gadgetAvailable(e.phase, e.time),
  isGameFocus: el => scene.hudRoot.contains(el),
  present: state => scene.drawInputOverlay(state),
  onError: error => scene.offerLegacyReload(error)
});
let removePrompt;
const unsubscribe = pick.onChange(item => {
  removePrompt?.();
  removePrompt = item && hud.registerInteract({id:item.id, label:[item.prompt,item.prompt]});
});
// 每幀先 pick.update(scene.nearby)，再 input.tick()。離場時執行
// unsubscribe(); removePrompt?.(); input.dispose(); hud.destroy();
```

- [S14 互動目標](../interact/README.md) 的 update、畫面提示、桌面 F 與手指共用同一個目標 ID。沒有目標或目標已變更時拒絕。手指先按互動時 F 不搶走目標。移動、跳躍、衝刺依改鍵後的動作接回橋接器，最後一個來源放開才結束。橋接器決定衝刺方案與門檻。任一端整體 reset 同時清除雙方輸入。
- isGameFocus 只允許明確指定的非模態控制區。hudRoot 必須是專用容器，不傳整個 body。點按該區無焦點表面後，即使焦點落在 body 也保留鍵盤。按鈕與連結保留 Space、Enter、Tab。表單、組字、模態視窗及失焦取消。非原生面板開啟前呼叫 reset 並讓 active 回傳 false。畫布外移鼠、按滑鼠或捲動會取消左 Ctrl 的走跑切換，不中斷 W。

## 長按與冷卻

用 DOM event.timeStamp 判定按放間隔。自訂 now 必須與 performance.now() 同時間原點。瀏覽器有獨立計時器，不依賴幀率，在門檻後讓出事件處理機會並檢查待處理的輸入。主執行緒阻塞時仍可能延後派送，放開時按原始間隔補判。

canUse({id,phase,time,pressedAt}) 是同步、無副作用的資格查詢。桌面短長按在按下時分別檢查 tap 與 hold，執行前再查該階段，必須明確回傳 true。未提供時停用道具 Z 的兩階段，其他動作維持原判定。道具使用和開選單可以有不同條件。場景應按 time 比對冷卻截止，dispatch 仍需驗證當下庫存與狀態，只有真正受理才扣資源。已受理的 hold 不因冷卻而吞掉 stop。共用橋接器的疾跑由原橋接器處理。

## 事件與回報

- 同步回傳 accepted、rejected、unsupported。拒絕或無能力時由樓層顯示原因，不改送其他動作。例外或無效回傳會卸載並呼叫 onError。reset 必須可重複，清除按住狀態、蓄力及未提交操作，保留已受理的結算。時間為單調毫秒 time。
- 從 [bindings.mjs](bindings.mjs) 讀取 id 和雙語提示。實際按鍵用 snapshot.table.actions 的 bindings，勿寫死預設。方向、跳、下降送 start，受理後放開送 stop。飛行時由場景合成上下方向，步行只在 start 跳一次。鏡頭送 fire 和 dx/dy 或 delta/unit（WheelEvent.deltaMode）。隊伍帶 slot。普攻、劍技預設 fire，原本有蓄力可傳 charged: ['combat.attack','combat.skill'] 改用 start/stop。stop 若 cancelled 為真只取消，不出招。
- 左 Shift 與右鍵共用起算點，最後放開結束。scheme 'a'（預設試行）短放 tap，達 180 ms 送 hold。'b' 按下 tap，達門檻另送 hold。中鍵、Z、V 以 350 ms 分 tap/hold。只對受理的 hold 發 stop。保留實際閃避方向、體力與冷卻判定，禁止用候選參數覆蓋原機制。
- present 接收 wheel、cursor、selection、相對位移 x/y。宿主繪製輪盤和虛擬游標，自行處理游標點擊與命中測試。Tab 按住後方向鍵或滑鼠選取，上彈反、左換手、右鎖敵、下結晶，回中心或 Esc 取消，放開只送所選動作一次。無能力的格子留空並拒絕。左 Alt 顯示游標，左 Alt + 1–4 只送隊員爆發。F2 只開放數字樓層 100。登入、表單、面板及線上功能權限仍由宿主把關。
- 沿用原有畫面按鈕或提供可聚焦的替代入口。若輪盤無法在原時限內完成彈反、換手等，保留原版並記錄時差，不得直接切版。

## 改鍵與移植

玩家明確選取獨立設定檔後才傳 createSettings({player, storage, readLegacy})。player 是設定檔名稱，不以登入暱稱自動選檔。storage 需由宿主處理瀏覽器拒絕存取。僅寫 sao.input.desktop.v1/ 下的個別設定。訪客不持久化。

1. remap('world.interact','KeyE',{swap:true}) 預覽交換。衝突顯示 conflicts 雙方。restore() 預覽還原。固定修飾鍵、軸、焦點與系統鍵限制見 settings.mjs。
2. 自願匯入 001 時傳 readLegacy: () => storage.getItem('f001.palette.v1')，呼叫 previewLegacy(readLegacy(), {codes:['Digit6','Digit7','Digit8']}) 預覽三格替代鍵。比對數字列和數字鍵盤，保留原檔，空槽也保留。skill.slot 帶 slot 與 skill。
3. 顯示預覽，取消用 cancel()，本人同意才 confirm()。檢查 ok、error、warning、persistent；無法持久化要提示。損毀或版本未知則停用該設定，不覆寫。跨頁使用同來源同設定檔，重新掛載前先檢查最新快照。

## 驗收

執行 node --test docs/shared/desktop-input/tests/*.test.mjs 及 python3 scripts/validate_integration.py。另用瀏覽器逐場景檢查登入、略過、探索、文字、選單、失焦、鎖鼠、重入及實際消耗。各用舊版、新預設、自訂版測 10 次；依 RFC 試行門檻，新版各至少 9 次成功且不低於舊版，零誤耗、零雙發。未測記 PENDING。自動測試不代表樓層已採用或通過實戰。
