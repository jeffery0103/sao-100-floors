---
ai_assisted: true
ai_role: "ChatGPT 協助場景、程式與測試，參照朵朵 Kamdet Explore Demo v0.1"
human_curator: "@waqas86812"
human_reviewed: false
---

# Kamdet · 補給街與琥珀鑰匙旅舍 / The Amber Key — v0.2.0-alpha.3

原創探索原型，參照 Floor 074 設計（先驅 @roblox01011，層主 @waqas86812）。
在倉庫根目錄執行 `python -m http.server 8074 --bind 127.0.0.1 --directory docs`，
開啟 http://127.0.0.1:8074/demos/floor-074/ 。需 HTTP、WebGL 2 及 import map。
在舊版 checkout 上會使用該版 S25、S28。新版動線與解析度回升行為已在
`accbef1e` 的兩個共用目錄上測試，未在樓層中複製共用檔案。

從南門穿過商店街，繞引路碑右側進入藍牌旅舍。左側有壁爐，客房在櫃檯右邊。
退路告示板位於廣場西北側。拖曳轉向，WASD 移動，左 Shift 奔跑，Esc 或 Ⅱ 暫停。
觸控用左圓盤和拖曳。可隨時切中英文，重來會清空探索並重置居民。
Go through the south gate. Pass the waystone on the right and enter the blue-signed inn.
Turn right before the desk to find the twin room. Use WASD, left Shift, drag, Esc or the touch pad.
Switch with EN / 中文 or start with ?lang=en. This is a local exploration prototype.

## 實作界線

- 原型範圍 38 × 68 m。以門中心為局部原點，+X 東、-Z 北、+Y 上。視高 1.64 m，
  出生 (0,10)，引路碑 (0,-28)，旅舍門 (6,-37)，客房門 (9.4,-44.5)。
  `layout.mjs` 定義牆、家具和攤位。`movement.mjs` 使用半徑 0.32 m 的平面圓形足跡。
  `world.js` 組裝，`market.js`、`inn.js` 建模。門扇固定敞開，窗戶為裝飾。
  旅舍開放一樓，樓上與商店內部尚未開放。無住宿扣款、買賣、戰鬥或正式任務。
- S04/S05 沿用共用天空、F001 cinema、F041 Three r170。固定午後與靜態日影。
  S08 使用 mountDesktop，移動 dt 上限 0.05 秒。S13 使用 storage:null，無正式存檔。
  S12 沿用 Studio 0.1.0 尺度，本機專用伺服器可用 ?studio=1 載入兩個門牆 GLB，
  透過 F010 GLTFLoader 保留底色合批。模型不進本層，普通伺服器請勿加此參數。
- S25 採 createDynres，取未截斷幀時間，暫停、恢復和縮放時重置樣本。
  ?dynres=0 停用。S28 的 routeFrom、fit、createCrowd、createWalker、stopsFor
  負責路線、步速與避讓。`life.mjs` 傳入玩家位置與地圖北向座標。
  `residents.js` 只畫原創程序人物、服裝及步態，每位一個蒙皮網格，無外來角色素材。
  桌面 13 位背景行人、2 位逛攤者、9 位駐點人物，觸控版背景減至 6 位。
  行人為柔性避讓，奔跑可穿過，無硬碰撞。S28+ 表示偵測到新版 chat API，
  不代表已驗證任意上游 SHA。舊版無圓弧、結伴及背景人群避讓。
- S22 用 ?dev=1 檢查 fps、calls、tris、解析度比例及人數。tests/views.json 的
  window.__demo.setView 機位僅供 QA，重載回正常遊玩。
  在根目錄執行 `node --test "docs/demos/floor-074/tests/*.test.mjs"`，
  另跑 scripts/validate_floors.py、validate_demos.py、validate_integration.py。
  人工檢查兩種模式的門柱、牆、家具、失焦、暫停、重來、雙語與持續移動效能。

## 南門植被與居民美術原型 / Art study

- `character.js` 用 13 根骨頭、程序網格與共用臉部圖集製作原創居民，包含抬腿、
  屈膝、手臂擺動和瑪蓮招手。S34 近景描邊，S28 仍負責路線。未使用角色 GLB。
- `grove.mjs` 共用樹位與樹幹碰撞，`nature.js` 負責地面色斑、石板顆粒、樹冠、
  藍白花與彎曲草葉。南門東西兩側為平地樣區，未開放森林、丘陵或完整草甸。
  日影為靜態，樹根及低矮植被無獨立碰撞。觸控版減少草葉、花叢及冠層細節。
- 開始探索後風場才推進。暫停、失焦會停止。加 `?wind=0` 或開啟系統減少動態效果再重載可停風。
  QA 定格視角用 `?dev=1&view=portrait`、`?dev=1&view=maren`、
  `?dev=1&view=meadow` 或 `?dev=1&view=grove`，移除 view 再載入即可遊玩。
  Portrait assumes the S28+ desktop spawn. Remove view to resume normal play.
- Node 測試使用倉庫內的 Three，建議 Node 22.12 以上，無需安裝外部套件。
