# Shared Multi-Form Kirito Avatar & Animation Pack (`docs/shared/avatar/` · v2.0.0)

全層共用的主角多形態骨架與動作系統：在不改動原 `player-run.glb` 網格與紋理壓縮體積的前提下，以配套動畫庫 `kirito-anims.glb`＋統一掛載／切換執行期（**71 個動作 Clip**），補齊單手劍戰鬥、雙劍二刀流／星爆氣流斬、細劍／戰斧／打刀／重盾全武器流派、結晶回復／異常狀態／爬梯墜落，以及艾恩葛朗特日常互動與生活姿勢，並對 `player_swordsman.glb`（11 骨）維持完整 71 動作程序化降級相容。

- **Interactive Showcase / Lab (`v2.0.0`)**: [index.html](./index.html)
- **Cross-Floor URL Rig Loader (Issue #326)**: [`../models/rig-loader.js`](../models/rig-loader.js)

---

## 角色素材庫

用 HTTP 開啟 [角色素材庫](library.html)，例如在專案根目錄執行 `python3 -m http.server 8000 --bind 127.0.0.1 -d docs`，瀏覽 `http://127.0.0.1:8000/shared/avatar/library.html`。以 [AI 接入](library.html#ai) 取得任務或在 [製作中心](library.html#make) 查規格。收藏只存在此瀏覽器。預覽在開啟詳情後才使用 WebGL，未綁骨模型只檢視原檔。動畫以預設玩家或程序降級示範，逐格用事件表幀率，沒有事件表時採 24 Hz。未核實的服裝、授權與實機效果均須另查。

網站和命令列共用 `library-data.mjs`。清冊格式 2 加入外觀樣本、預覽、幾何及提交紀錄。低模合併在角色詳情，非人形跨庫項目獨立列示。模型清單源自共用 manifest 和 `scripts/avatar/build.mjs` 的樓層補充檔。增修 GLB 後，在 `scripts/avatar/provenance.json` 按路徑記錄該檔提交者、完整提交 ID、日期、檔案 SHA-256，可用 `git log -1 --format="%an %H %as" -- <path>` 和 `shasum -a 256 <path>` 核對。提交者不等同原作者。未提交資源前三欄填 null。再執行 `node scripts/avatar/build.mjs --write`，核對清冊差異與測試的庫存數量。詳情網址使用 `#item/` 加上 URL 編碼後的鍵。

瀏覽器驗收可用已安裝 Playwright 和 Chromium 的環境，在專案根目錄執行 `node docs/shared/avatar/tests/library.browser.cjs`。可用 `CHROME_BIN` 指向 Chrome。測試以暫時的本機 HTTP 連線載入 42 個檔案，驗證桌面與手機尺寸、舊碼防誤用、盾牌掛點、播放、逐格、換骨架、表情、遠距版、收藏及 AI 摘要。設 `AVATAR_OFFLINE` 為已打包 HTML 絕對路徑時改測離線操作，略過批次載入。測試不代表人工審閱或真機效能。

## AVATAR 資源查詢與舊資料遷移

AI 協作，`human_reviewed: false`。從 [catalog.json](catalog.json) 找入口。程式與素材遵循專案各自授權，清冊沒有替素材補授權。

```sh
node scripts/avatar/find.mjs 鐵匠
node scripts/avatar/find.mjs 眨眼
node scripts/avatar/find.mjs avatar@2/M11
node scripts/avatar/find.mjs legacy@0.2/M11
```

查詢以專案根為準。成功回傳 JSON，查無關鍵字結束碼 1，裸碼、未知鍵或缺查詢為 2。無 Node 時直接讀 JSON。搜尋詞是檢索提示，需由實際使用者核對。

|欄位|使用方式|
|---|---|
|routes|依任務查建模、髮型、換裝、NPC、武器、動作與規格。056 是 HCS 外觀討論樣本。|
|assets|查來源、完整或低面版本、蒙皮、缺骨、父鏈、表情、預設及來源授權註記。license 為空應回查原檔。001 的跑步參考見 [來源](../../demos/floor-001/models/player-run.md)。樓層樣本需另核對重用條件。|
|library、clips|動畫檔、秒數、分類、預設循環、空手、視覺標記與 v2 代碼。沒有代碼仍可查片名。direct 僅表示可由 visualChoice 以片名選取。DodgeStep 請用 playAction。|
|legacy|只供比對的 60 Hz 歷史描述，未分發舊模型或動作。sameCode 僅顯示代碼碰撞。target 是語義候選，並未承諾骨架、時長或事件等價。|

例如鐵匠模型顯示 needs-rig，不能直接套用 BlacksmithHammer。眨眼的 Blink 是變形目標，並非動畫片段。hierarchy-match-only 只比較骨名和父鏈。needs-retarget-review 表示缺骨或父鏈不符。procedural-11 需載入器生成骨架。實機仍要驗靜止姿勢、握柄、左右手、腳底、衣物及表情。

### 保留 v2 呼叫，外部資料先辨識來源

```js
import { resolveMotion, selectMotion } from './catalog.mjs'
const catalog = await (await fetch(new URL('./catalog.json', import.meta.url))).json()
const old = resolveMotion(catalog, 'legacy@0.2/S01') // review → avatar@2/SkillSlant
const choice = selectMotion(catalog, 'avatar@2/S01', new Set(['SkillHorizontal']))
if (choice.mode === 'clip') avatar.playAction(choice.clipName)
```

以上假設同目錄模組，實際請使用目前服裝已驗證的片名 Set。解析錯誤請停止外部派發並回報來源。舊 M11 為左轉，v2 是跳躍。舊 D01–03 防禦與 v2 拔收劍分開。舊 S01、S02 對調後仍需重新驗收。舊 A01–03 的普攻節奏沒有直接替換。既有 v2 的 dispatchAction 仍接受裸碼，只供已知為 v2 的呼叫端使用，不得傳入來源未知的資料。

- #384 保留 46 骨父鏈與巡邏順序檢查。舊 148 格換裝在第一個步行片段第 32 格。切換保留樓層的路程及時間，不重發 start。舊四段播放器、角色及檢視器不再複製。
- #385 的 outfitChoice(host, approvedIds) 適用於步態、衝刺、定向閃避、基本連擊與招架。這裡使用 v2 **代碼** Set。未提交或換衣更新回 keep，缺清單或未知狀態回 native。這是選用的嚴格入口，原 visualChoice 保持原有行為。
- #406 的 timeline.mjs 是選用的視覺時間表。timingFor 接受非循環片段的 id、fps、frames、events，支援 24 與 60 Hz，預設 60。v2 需用 cue.total 作 frames 並傳 cue.fps。分段需 active、recovery，停格預設取第一個 hit 或 peak。duration **包含**停格，原 createClipCueClock 的 duration **另加**停格，勿將兩個時鐘疊用。cueClock(map) 先 restart 再 advance 秒數，seek 不重播事件。傷害及碰撞仍由樓層管理。

### 維護清冊

用 Node 22.18+ 或 24，無額外套件。scripts/avatar/labels.json 為片名和檢索詞，legacy.json 依序為舊碼、片名、顯示名、格數、循環、起姿、終姿與候選。parents.json 取自 #384 的骨架規格。修改來源後執行：

```sh
node scripts/avatar/build.mjs --write
node scripts/avatar/build.mjs
node --test docs/shared/avatar/tests/*.test.mjs
node scripts/avatar/smoke.mjs
python3 scripts/validate_integration.py
```

預設檢查不寫檔。smoke.mjs 使用 Lab 的 Three.js 與實際 GLB，在記憶體略過材質和貼圖，核對主模型與降級路徑的動作狀態、節點有限值及巡邏順序。GLB 檢查涵蓋 JSON 結構、節點、父鏈與檔案指紋，未代替視覺和權利審閱。資料變動需同步審核清冊差異與測試基準。

## 檔案清單

| 檔案 | 用途 |
| :--- | :--- |
| `kirito-anims.glb` | 46 骨專用伴生動畫庫（約 2.19 MB，≤ 3 MB 紅線；內含 **69 個新 Clip**，配合 `player-run.glb` 原有 `Idle` / `Run` 共 **71 個動作**） |
| `kirito-rig.js` | 統一載入（零 Floor-1 鎖定）、形態狀態機（`relaxed` / `combat` / `dual`）、動畫交叉淡入、拔收劍手背／左小臂大盾／轉移結晶切換、外套飄動 |
| `acal-compat.js` | **ACAL / RFC-0004 / PR #384 / PR #385 / PR #406 相容層**：`M01..E19` ID 對映、46 骨↔VRM 映射、`visualChoice` 時裝 `Set` 降級回退、Cue 時鐘與 `Hitstop` 頓幀 |
| `weapon-profiles.js` | 共用武器庫 8 款武器（直劍／闡釋者／逐闇者／閃爍之光／精鋼細劍／緋紅打刀／重型雙手戰斧／聖騎士大盾）＋多面體結晶、X/Z 劍鍔自動補償、`HandR` / `HandL` / `ForearmL` / `Back` 插座 |
| `pose-fallback.js` | 11 骨程序化主角（`player_swordsman.glb`）的 **71 動作**對等姿勢評估器 |
| `../models/rig-loader.js` | 全樓層通用 URL 載入器（支援 `MeshoptDecoder`、11 骨自動綁骨、`frustumCulled: true` 靜態包圍球計算，無跨層路徑寫死） |
| `index.html` | 互動式 3D Avatar Lab（71 動作＋8 武器＋左手大盾/結晶＋v2 ID＋Hitstop 頓幀按鈕＋RFC-0004 `#376` 輸入焦點防撞＋`Forearm.L` 特寫視角） |

---

## 3 行快速接入

```js
import { loadKiritoAvatar } from '../../shared/avatar/kirito-rig.js';

const kirito = await loadKiritoAvatar({ form: 'combat', weaponPreset: 'elucidator' });
scene.add(kirito.group); // 每幀呼叫 kirito.update(dt, { speed, walkPhase, wade, grounded })
```

### 二刀流、流派技能、Shield / Crystal 與 AVATAR 派發

```js
kirito.setForm('dual');                               // DualDraw ＋ 雙劍同時從背鞘移入手心
kirito.playAction('StarburstStream');                 // 二刀流十六連斬與終結十字斬
kirito.dispatchAction('S01');                         // 透過 AVATAR v2 ID 觸發 SkillHorizontal
await kirito.equipWeapon('paladin_shield', 'left');   // 自動掛載至左小臂插座 ForearmL
kirito.playAction('ShieldGuard');                     // 持盾防禦（右手維持主手劍）
kirito.playAction('UseCrystal');                      // 自動顯示轉移／回復多面體結晶
kirito.triggerHitstop(0.12);                          // 命中頓幀（freezeFrames）
```

---

## 臉部表情（expression.js）

眨眼、受擊時短暫痛苦、好消息時微笑，寫入模型的變形目標。不需 three.js。預設名稱 `Blink`、`Hurt`、`Smile`，與共用英雄模型的 `expressions` 一致；模型沒有的表情自動略過，名稱不同時用第三個參數指定。

```js
import { createExpression, paintExpression, findFaces } from '../../shared/avatar/expression.js';
const face = createExpression();               // 選填 {timing, rng}
const meshes = findFaces(model);
hero.onHit = () => face.hurt();                // 0.4 秒，蓋過微笑
quest.onDone = () => face.smile(2);            // 秒數選填，預設 1.6
// 每幀，time 為秒
paintExpression(meshes, face.weights(time));   // 痛苦或微笑時眨眼讓位
```

測試：`node --test docs/shared/avatar/tests/expression.test.mjs`

## 71 個動畫 Clip 清單（6 大分類）

| 分類 | 數量 | Clips |
| :--- | :---: | :--- |
| **Locomotion** | 14 | `Idle`, `WalkStart`, `Walk`, `Run`, `Sprint`, `StopBrake`, `WalkBackward`, `StrafeLeft`, `StrafeRight`, `Jump`, `Wade`, `ClimbUp`, `FallLoop`, `LandHard` |
| **Combat & System** | 22 | `DrawSword`, `SheatheSword`, `CombatIdle`, `Slash1`, `Slash2`, `Slash3`, `SkillCharge`, `SkillHorizontal`, `SkillSlant`, `SkillVertical`, `SkillThrust`, `SkillPostStiffness`, `Parry`, `ParryDeflect`, `DodgeStep`, `DodgeForward`, `DodgeBackstep`, `DodgeLeft`, `DodgeRight`, `DodgeRoll`, `HitStagger`, `SwitchCall` |
| **Weapon Styles** | 5 | `RapierFlurry`, `IaidoSlash`, `AxeHeavyCleave`, `ShieldGuard`, `ShieldBash` |
| **Dual Blades** | 6 | `DualDraw`, `DualSheathe`, `DualIdle`, `DualSlash`, `DualParry`, `StarburstStream` |
| **Survival & Status** | 5 | `UseCrystal`, `DrinkPotion`, `StatusParalysis`, `LowHpKneel`, `KnockdownGetup` |
| **Daily / Social / World** | 19 | `SitBench`, `SitGround`, `LeanWall`, `LeanRail`, `ArmsCrossed`, `TalkPoint`, `Wave`, `KneelInspect`, `Victory`, `OpenSystemMenu`, `HandoverItem`, `BlacksmithHammer`, `InspectChestOpen`, `BrowseNoticeBoard`, `GrassNap`, `FishCastReel`, `EatSnack`, `CheerApplaud`, `ShiverCold` |

---

## 共用架構與修復重點

1. **跨樓層完全解耦（#326）**：`docs/shared/models/rig-loader.js` 以絕對／相對 URL 載入任意樓層或共享 `.glb`，統一計算靜態 `boundingBox`/`boundingSphere` 並預設 `frustumCulled: true`；`floor-001/glb-rig-loader.js` 改為向上兼容轉接層。
2. **ACAL / RFC-0004 / PR #384 / #385 / #406 對齊**：`acal-compat.js` 提供 `M01..E19` ID、46 骨↔VRM 對應、`visualChoice()` 時裝減配自動降級，以及 `createClipCueClock()` 處理 `hit/recovery` 事件與 `Hitstop`。
3. **`HandR` / `HandL` / `ForearmL` 全修復（#334）**：修正 `floor-001`、`floor-007` 與 `floor-015/shared-rig-loader.js` 骨骼正則，`HandR`/`HandL`/`ForearmL` 不再誤退回背部。
4. **刀光即時座標**：`kirito.getBladeWorldSegment('right' | 'left')` 支援單手劍、戰斧、細劍與雙刀軌跡。
5. **動作物理安全性與自動暫時收刀／幾何防穿規則**：
   - `DrinkPotion`（治療藥水瓶）、`UseCrystal`（多面體結晶）、`ClimbUp`、`KnockdownGetup` 及所有非 `Victory` 日常互動動作，即使在 `combat`／`dual` 戰鬥形態下觸發，執行期也會**自動將雙手武器暫時收歸背後雙劍鞘**，避免長劍穿透喉部、胸部或地面，動作結束後自動恢復原持劍狀態；`DrinkPotion` 亦會在 `Hand.R` 自動生成 SAO 翡翠藥水瓶。
   - `LowHpKneel`、`SwitchCall`、`AxeHeavyCleave`、`RapierFlurry`、`IaidoSlash`、`Slash3`、`SkillVertical` 等單右手／雙手握持同一兵器動作會自動收起副手劍（`AxeHeavyCleave` 與攀爬/日常姿勢亦會暫隱左小臂大盾）；`GrassNap`、`KnockdownGetup`、`LeanWall` 會自動暫隱背鞘避免刺穿牆面或草地，`SitBench` 則自動前傾背鞘閃避長椅靠座。
   - `paladin_shield` 使用依 `Forearm.L` 靜止基準反解的防穿軸向與腕側偏移避免左肩穿模；`battleaxe` 啟用 `gripOffsetZ` 軸心補償並於 `AxeHeavyCleave` 鎖定雙手握持長柄；循環移動 Clip（`Walk`、`Sprint`、`Jump`、`Wade`、`WalkBackward`、`StrafeLeft/Right`、`ClimbUp`、`FallLoop`）全數採用 C1 連續循環貝茲斜率平滑過渡。
