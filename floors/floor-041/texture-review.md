---
floor: 41
ai_assisted: true
ai_role: "整理材質對照與測試紀錄"
human_curator: "@michaelthwan"
---

# 第 41 層材質實作與對照

[製作提案](texture-plan.md) · [原始盤點](texture-inventory.md) · [共用著色器](../../docs/demos/floor-041/assets/materials/workshop.js)

展廳以相同相機與燈光重新渲染。左欄採用開始製作前保存的程式，右欄為本次實作。圖片可點開查看。展廳的「紋理」按鈕可切換共用細節，無法還原所有舊版光照或程序材質。

|原版|新版|
|---|---|
|![黃銅壁燈原版](assets/previews/material-wall-lamp-before.jpg)|![黃銅壁燈新版](assets/previews/material-wall-lamp-after.jpg)|
|**黃銅壁燈**|燈罩高光出現細小起伏，球頭降低斑駁程度。|
|![廣場傳送門原版](assets/previews/material-gate-before.jpg)|![廣場傳送門新版](assets/previews/material-gate-after.jpg)|
|**廣場傳送門**|金圈沿圓周拉絲，藍釉與石柱分開取樣。門內動畫維持原有著色。|
|![月光天文台原版](assets/previews/material-observatory-before.jpg)|![月光天文台新版](assets/previews/material-observatory-after.jpg)|
|**月光天文台**|金肋之間加入釉面色差與排水痕，望遠鏡銅筒沿軸取樣。|
|![金邊咖啡杯原版](assets/previews/material-mug-before.jpg)|![金邊咖啡杯新版](assets/previews/material-mug-after.jpg)|
|**金邊咖啡杯**|釉面與金屬杯緣使用不同粗糙度。|
|![帆船原版](assets/previews/material-sail-before.jpg)|![帆船新版](assets/previews/material-sail-after.jpg)|
|**帆船**|織紋隨帆移動，船殼木紋沿船身延伸。|
|![麵包原版](assets/previews/material-bread-before.jpg)|![麵包新版](assets/previews/material-bread-after.jpg)|
|**麵包**|在既有麵包色上疊加烘烤色差與氣孔。|

## 遊戲實景

|咖啡屋壁燈|月光天文台|
|---|---|
|![壁燈](assets/previews/material-daylamp.jpg)|![天文台](assets/previews/material-daydome.jpg)|
|傳送門日間|傳送門黃昏|
|![日間](assets/previews/material-daygate.jpg)|![黃昏](assets/previews/material-duskgate.jpg)|

日間咖啡屋的遮蔭區域可見明顯的燈罩明暗分界。展廳的高光比實景清楚。

## 實作範圍

- P0 三項。壁燈的燈罩、底托、支架和玻璃分開處理。地標合併網格保留旋轉件的 UV，砌石座標仍用原本的 finish 屬性。天文台沿 16 道金肋分片。
- P1 十九項。路燈、吊燈、欄杆、餐具和建築共用金屬與釉面。燈罩採烤漆設定。玻璃以邊緣和發光衰減模擬厚度，未增加折射渲染。
- P2 三十四項。補上石材、木材、遮陽布、船身、鐵路與立面細節。保留原有牆面資料圖、水面和濕地反射。船和鐵路沿用 Phong 光照，以局部座標加入色差和凹凸。
- P3 二十一項。加入果皮、餅皮、釉面、招牌底板、樹幹和花葉細節。保留海岸貓咪的毛色、招牌文字與瀑布水流。複合展品沿用零件設定。原始清單的「製作或檢查重點」屬於美術方向，並非逐一手繪的磨損遮罩。

## 資源與驗證

|資源|內容|大小|
|---|---|---:|
|[工藝圖集](../../docs/demos/floor-041/assets/materials/workshop.webp)|烤漆鐵、黃銅、琺瑯、亞麻|243,276 B|
|[天然材質圖集](../../docs/demos/floor-041/assets/materials/natural.webp)|橡木、石灰岩、烘烤表皮、岩石|446,824 B|

兩張 ImageGen 圖集各為 1024 × 1024。使用鏡射平鋪、內縮邊界與遠距淡出。合計下載 690,100 B。以 RGBA8 加完整 mipmap 估算約 10.7 MiB，不含幾何和原有貼圖。以掃描紋理的亮度調變原色、粗糙度與局部法線，金屬度取決於材質和局部遮罩。本次沒有額外下載獨立法線圖與粗糙度圖。

- `python scripts/test_floor_041_materials.py` 在 Chrome 渲染 77 項、155 種造型。八項檢查紋理開關前後的畫面差異與繪製次數。另測試天然圖集無法解碼時，展廳能否繼續開啟。
- `python scripts/test_floor_041.py` 全部 16 項通過。`python scripts/validate_demos.py` 通過 19 個展示與素材體積檢查。
- 三個樣板的繪製次數維持壁燈 20、傳送門 88、天文台 7。展廳載入的紋理數由 26 增至 28。
- Chrome 展廳 640 × 640 旋轉測試，三輪各 60 幀，每幀讀回一個像素。原版三輪 P95 為 1.5、1.6、1.5 ms，新版為 1.7、1.3、1.3 ms。這是局部測試，不能據此判定完整場景或手機的效能。
