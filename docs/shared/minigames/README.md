# 生活技能小遊戲（釣魚、採藥、煉金、採礦、鍛打、料理、捕蟲、伐木）

採集與製作時用的小遊戲。每種都照實際動作拆成步驟，而不是只按一次時機條。規則與畫面分開：規則是純 ES module，不依賴 DOM 或 three.js；`panel.js` 是可選的觸控面板（各遊戲的擬真畫面在 `scenes.js`），`sfx.js` 是可選的音效。試玩：`docs/shared/minigames/demo.html`。

| 類型 | 建立 | 步驟 | 結果欄位 |
|---|---|---|---|
| `fishing` | `createFishing({species, zone, hour, weather, rod, line, bait})` | 按住蓄力拋竿（往返，附弧線預覽）→ 等待，小抖動是試咬，提早揚竿會嚇跑魚 → 大幅下沉時揚竿 → 拉扯：按住收線、放開放線，魚有體力與動作（休息、游動、猛衝、逃竄），張力過高斷線、太鬆脫鉤、線放光逃走 → 上岸 | `species, name, size, rarity, item` |
| `herbs` | `createHerbGathering({herb, field, decoys, hour})` | 在相似植物中認出正確那株 → 按住撥土（過頭會刮傷）→ 選工具：挖根、剪莖、摘花 → 依根向拖曳方向、按住施力，壓力停在綠區；太猛一段段斷根 | `intact, freshness, toolOk` |
| `alchemy` | `createBrew({recipe, names})` | 按住研缽研磨到目標細度 → 按住加火控溫 → 依序投料 → 依方向攪拌、看顏色變化 → 對的顏色出鍋。錯序、過攪、太冷做出失敗品；過熱、逆攪可得變種 | `item, variant, color, orderErrors` |
| `mining` | `createMining({ore})` | 敲礦面聽聲（清脆＝裂縫）→ 礦石轉動，裂縫轉到鎬下時放手下鎬，力道依硬度 → 打偏或過猛崩角降純度 | `purity` |
| `smithing` | `createSmithing({recipe})` | 按住鼓風燒到指定火色 → 出爐，點部位，短按輕敲、長按重敲 → 冷了回爐，冷敲會裂 → 降到淬火溫度時淬火 | `accuracy, reheats` |
| `cooking` | `createCooking({dish})` | 依食譜步驟：等速切塊、按住加火讓指針停在火力區、熟度到標記時加料／翻面／加蓋、起鍋 | `doneness, burnt` |
| `bugs` | `createBugCatching({bug})` | 按住慢慢靠近（蟲在動時容易發現你）→ 進入範圍後點位置揮網；停著時網到翅膀完整 | `intact` |
| `woodcutting` | `createWoodcutting({tree})` | 看樹幹傾向，選倒向 → 在倒向那側砍缺口（長按舉斧、放手砍，力道看硬度，約三分之一深）→ 按住鋸背面，鉸鏈剩一成左右放手 → 樹倒時及時退開。缺口開錯邊會順傾向倒錯側；鋸穿沒留鉸鏈會失控 | `dir, retreated` |

`createMinigame(type, opts)` 依類型建立。範例資料在 `sample-data.js`（魚 12、礦 8、鍛造 4、料理 10、草藥 10、煉金 10、蟲 8、樹 4，全為原創），樓層請換成自己的資料，欄位說明見各檔開頭註解。

## 共通介面

- 時間只靠 `step(dt秒)` 推進，大步會拆成 50ms 小步；亂數用 `seed` 或注入 `rng`。同種子、同操作，結果相同。
- 輸入只有三種：`press()`、`release()`（單鍵按住／放開，滑鼠、觸控、空白鍵都可）、`choose({...})`（點選位置或按鈕）。錯誤回傳 `{ok:false, reason}`，不丟錯；結束後回 `reason:'finished'`。
- `state`：目前階段與畫面需要的數值。`result()`：`{status, score, quality, ...}`，`status` 為 `success`、`fail`、`skipped`、`aborted`；`quality` 為 `poor`、`normal`、`good`、`perfect`，與 S17、S18 相同。
- 事件：`on(type, fn)`，`'*'` 收全部。可接音效、動畫或鏡頭震動，例如釣魚的 `cast`、`splash`、`nibble`、`bite`、`hook`、`fish-mode`、`tension-warn`、`reel`、`snap`、`escape`、`land`。
- `hints()`：目前階段的提示文字。煉金傳 `names`（`{材料ID: 名稱}` 或 `id => 名稱`）時提示顯示名稱，缺名時顯示 ID。

## 無障礙

- `difficulty: 'easy'|'normal'|'hard'` 或 0–1，`assist: true` 再放寬一級：判定窗、溫度帶、容差都跟著變寬。
- `autoComplete(quality)` 直接以指定品質完成（`status:'skipped'`），給無法操作的玩家或測試用；`abort()` 放棄。
- 面板顏色只用藍（安全）與橙（危險），危險區另加斜線紋與文字；`reducedMotion: true`（預設跟隨系統）關閉畫面震動與浮標晃動。按鈕最小 52px。

## 接到 S17 生活技能

```js
import { createMinigame, grantToInventory, craftWithOutcome } from '../../shared/minigames/index.js';
import { mountMinigamePanel } from '../../shared/minigames/panel.js';
import { createMinigameSfx } from '../../shared/minigames/sfx.js';

const sfx = createMinigameSfx({ volume: settings.sfx });       // 可省略，省略時無聲
const game = createMinigame('herbs', { herb: myHerb, hour: clock.hour(), seed: Date.now() });
sfx.attach(game);
const panel = mountMinigamePanel(overlay, game, {
  art: new URL('../../shared/minigames/assets/', import.meta.url),  // 可省略，省略時畫向量圖形
  onDone(r) {
    grantToInventory(life.inventory, r, { proficiency: life.proficiency, kind: 'gather' }); // 存成 item@good
    panel.destroy();
  },
});
// 煉金：成功才 craft，品質與變種寫入
craftWithOutcome(life.recipes, recipeDefs, recipeId, brewGame.result());
```

- `grantToInventory` 把不同品質分開堆疊（`item@good`；普通品質不加後綴），可用 `idFor` 自訂。失敗、放棄不給。
- `craftWithOutcome` 只在成功時呼叫 `recipes.craft`，暫時以小遊戲品質與變種成品取代配方預設；失敗不扣材料，是否另扣由樓層決定。
- 鍛打接 S20：`forge.craft` 後以 `smithingBonus(outcome)` 取得建議耐久倍率，是否採用由樓層決定。

## 圖與音效

- 樓層換圖：`art` 可傳 `{base, background, props}`。`background` 取代本遊戲背景（捕蟲為三種場景），`props` 以道具名取代單張圖，例如 `{mortar: url, 'cooking/pot': url, 'bugs/net-ready': url}`；未指定的沿用 `base` 預設圖，不必複製模組。URL 建議用 `new URL('./my-art/x.webp', import.meta.url)`。
- 樓層標題疊在畫面左上時，傳 `insetTop`（畫布座標，0–120，例如 40）：畫面等比縮小、上方留空，不會壓到畫面文字。

- `assets/`：七張面板背景與道具圖，`assets/{smithing,cooking,bugs,woodcutting}/` 為鍛打、料理、捕蟲、伐木的分件圖（伐木樹圖以 `<樹 id>.webp` 命名，另有 `_notch`、`_saw`；倒下時用同一張樹圖切口以上旋轉）；成功時成品圖示顯示在畫面右上；`assets/icons/<資料 id>.webp`：範例資料圖示（草藥另有 `<id>_lookalike`）。草藥資料可帶 `art`／`lookalikeArt`（圖檔 URL）：圖鑑卡顯示 `art`；兩張都有時田間正確株與相似株才用圖，否則田間與圖鑑卡都畫同一套向量葉形（圖鑑卡另放 `art` 小圖），圖鑑卡不會空白。缺圖時面板照常運作；資料不在範例中時傳 `icons: false` 避免多餘請求。
- 面板畫面：釣魚有岸邊、釣竿、拋竿弧線與落水、漣漪、浮標晃動與下沉、拉扯時竿彎與線色（藍安全、橙危險且變虛線）、魚往兩側拉；採藥有草叢撥開、圖鑑葉形對照、撥土土塊、土中根系剖面與順根方向；煉金有研缽晃動與粉堆、火焰隨溫度、溫度計、投料落鍋、攪拌漩渦、顏色漸變與目標色對照；採礦有轉動的岩塊、敲擊火花或塵土、礦脈裂縫、舉鎬高度＝力道、崩角與碎石；鍛打有六色火色溫標、爐火隨溫度換圖、鐵坯三階發光並隨降溫變暗、舉錘與砧上火花、回爐用火鉗、淬火入水冒蒸氣；料理有砧板三階切塊與菜刀、火焰大小隨火力、平底鍋翻炒、加蓋燉煮（鍋蓋隨火力抖動）、起鍋擺盤；捕蟲有草地、樹幹、花叢三種背景，四種蟲停棲與飛行，驚動時旁邊的蟲會飛走，揮網三格動畫。伐木有四種樹圖、鉛垂線對照傾向、倒向側缺口逐斧加深、背面鋸口與楔子、鉸鏈厚度（藍＝剛好）、樹往缺口側點頭、嘎吱聲後順勢倒下、落地塵土；沒有樹圖的資料改畫向量版。料理資料可加 `vessel:'pan'|'pot'`，捕蟲可加 `look`、`scene` 指定外觀與背景，省略時自動選。
- 直式手機畫面較窄時，畫面文字與條自動放大；觸控採藥第一下撥開草叢，同一株再點一下才採。
- `sfx/`：35 個 synth v1 音效 JSON，瀏覽器內以 `docs/shared/audio/synth` 合成，不含音檔。事件與音效對照在 `SFX_MAP`，樓層可改。
- 全部為原創，不含任何既有遊戲的名稱、圖或文字。

## 驗證

```bash
node --test docs/shared/minigames/tests/
node docs/shared/audio/synth/cli.mjs check docs/shared/minigames/sfx
```

測試涵蓋每種遊戲的成功、失敗、邊界與固定種子重現。存檔：小遊戲是短流程，不提供 `toJSON`；中斷時樓層直接重開即可。
