---
floor: 41
ai_assisted: true
ai_role: "協助撰寫材質製作提案"
human_curator: "@michaelthwan"
---

# 第 41 層模型材質製作計畫

P0 至 P3 的實作方式與本提案有差異。請參閱[新版實景、前後對照與測試紀錄](texture-review.md)。

依據 [樓層美術規格](art.md) 與 [逐項清單](texture-inventory.md)。這是製作提案。以下參數及效能門檻是試作起點，尚未實測。

## 先讓光線說明材質

保留明亮的海港、乾淨的輪廓及藍金配色。正常遊玩距離要看得出金屬、琺瑯和石頭的分別。轉動鏡頭時，金屬高光沿加工方向斷續移動，釉面反射較連續。放大後才看得見髮絲紋、針孔和微小擦痕。磨損依接觸、排水和接縫分布。避免把整座城市做舊。

## 盤點範圍

- 以三張截圖所在的第 41 層展廳為主。Chrome 已建立 10 類、77 項、155 種造型的最高細節模型。15 項含平滑標記，24 項含無標準 UV 的網格，9 項含地標雕件。11 項未檢出清單所列的材質訊號，包括杯子、蛋糕及水果。這些數字用於安排檢查順序。
- 另讀取全庫 34 個 GLB 的 glTF 材質欄位。第 1 層 22 個及第 80 層 10 個模型的全部材質均有底色、法線及金屬粗糙度貼圖。第 80 層 hanging_industrial_lamp 有一個材質僅有法線圖，先查用途。floor-080-greybox 沒有這三種圖。兩者不列入本層批次。
- 本次逐項檢查是模型結構盤點。視覺判讀限於提供的三張圖。其他樓層的程序場景、未列入展廳的場景物件、每種遠景與日夜效果，尚未逐一目視驗收。

## P0 三件樣板

以下路徑相對於 docs/demos/floor-041。先固定展廳相機、環境反射及曝光。依序比較原版、只修材質分類、加入貼圖、加入局部磨損四種結果。每次只改一層，確認哪一步改善了高光。

### 黃銅壁燈 wall-lamp

圖中背板有顆粒，燈罩卻有一整條光滑亮帶。assets/town.js 的 hood、tray、lantern 使用 smoothProfile，scroll 也手動標記平滑。展廳 15 個網格中，這 4 個略過共用表面。assets/registry.js 仍給鐵色金屬度 0.8、粗糙度 0.3。實景 materials.js 的 SMOOTH_FINISH 分支則把金屬度留在 0。兩個場景需一起修。

1. 保留幾何平滑。把燈罩、底托、捲曲支架指定為深藍烤漆鐵，背板用同色較粗版本。玻璃獨立。球頭與螺釘用黃銅。先用現有 coast.webp 測試映射與比例。
2. 燈罩按旋轉軸鋪紋。以實際周長及剖面弧長換算 UV，讓細紋沿捲邊走。漆層金屬度 0，粗糙度先試 0.36–0.52。只在捲邊和螺釘接觸點露出少量金屬。黃銅先試金屬度 0.95、粗糙度 0.24–0.40，減弱球頭目前的大塊斑駁。
3. 暖玻璃用厚邊、中央透亮和支架附近的暗部表達厚度。夜間保留色階。驗收時看燈罩與背板是否像同一套工藝，燈體是否仍像一塊實心黃柱。

### 廣場傳送門 gate

assets/architecture/gate.js 組合石材、金邊與藍釉。assets/architecture/sculpt.js 以 finish 屬性合併材質。金屬已有雲狀變化，藍釉不進入石材或金屬的 carved 凹凸計算。展廳有 5 個這類合併網格。

- 金圈依圓心角展開，沿周向留下細磨紋，凹槽較霧，外緣較亮。檢查現有金屬間接反光倍率 3.4 是否沖淡細節。
- 波浪飾板保留深淺藍分區。釉面只有柔和起伏，交界處略厚。白石以細孔和塊間色差連接現有石階。白貓雕像使用獨立瓷釉，保留臉部與金紋。
- 遮罩排除門內海景、星點、月光與自發光。遠看先讀到門洞和月相，斜看能分辨金屬包邊和釉板。

### 月光天文台 observatory

landmarks.js 的穹頂半徑 4.85 m、高 4.12 m。teal 在 sculpt.js 的粗糙度基值為 0.17、金屬度為 0。大面積反射僅有低頻變化。直接放大壁燈紋會讓建築像縮小模型。

- 沿既有金肋分片。每片加入輕微燒色差，粗糙度先試 0.24–0.38。沿下坡方向放淡水痕，肋下保留窄接觸暗部。頂極改用局部平面投影並漸變混合，避免經線夾紋。
- 金肋沿長度拋磨。望遠鏡銅筒保留軸向拉絲，套環沿周向加工。遠景關閉細紋後，屋頂仍須讀出板片尺度。轉動時檢查高光是否跨片自然變化。

## 共用材質與生圖流程

1. 先建立明確材質代號。以零件指定表面，顏色只負責染色。對個別網格及 InstancedMesh 分別傳入材質代號，批次依實例儲存。地標另加緊湊的頂點屬性，保留 finish.zw 的砌石座標。既有模型未指定時沿用舊路徑。展廳與實景共用相同參數及著色器片段。
2. 首批只做烤漆鐵、拉絲黃銅、海藍琺瑯三張母材。每種先生成兩版，分別偏乾淨與輕度使用。先試現有 limestone.webp、stone-nr.webp 及 facade-nr.webp。玻璃先調反射及透光。GI、環境反射圖和招牌不重畫。
3. 用 ImageGen 生成正方形、正視、均勻漫射、可平鋪的表面母圖。每張只含一種材質。保存原圖、提示詞、實際像素、代表尺寸與選版原因。原圖留在製作區，僅將壓縮成品接入網頁。
4. 用 3×3 拼貼與半幅偏移檢查四邊。淘汰帶固定高光、陰影、邊框或明顯重複斑點的版本。先在球、圓筒、平板試光，再放回三個樣板。若只在固定角度好看，回查母圖光照。
5. 母圖提供底色與紋理參考。分開製作高度、粗糙度與金屬遮罩。高度只表示實際起伏，排除色斑、陰影和釉色。從同一高度場計算法線，避免獨立生圖造成錯位。依 scripts/bake_floor_041_pbr.js 的格式把切線法線 XY 放 RG、粗糙度放 B。資料圖用線性色彩，底色用 sRGB。純材質用金屬度常數，露底才需遮罩。
6. assets/materials/pbr.js 的 attachFinish 依賴 material.map 和 UV。可沿用封裝格式。合併雕件需另寫取樣，依零件局部座標或新增 UV 建立切線方向。旋轉件不能使用固定世界座標。先以棋盤格檢查接縫、拉伸和移動時的紋理漂移。
7. 近景保留微法線，中景保留粗糙度與接縫，遠景只留大色差。使用 mipmap 與圖集留邊，依畫面像素淡出細節。不要因每種金屬拆出新的繪製批次。

### 第一輪生圖提示詞

共用前綴加下列單一材質描述。尺寸指圖面涵蓋的實物寬度。

> Seamless square tile, orthographic straight-on material scan, uniform diffuse illumination, edge-to-edge homogeneous surface, restrained stylized Mediterranean craftsmanship, physically plausible fine detail. No object silhouette, cast shadows, specular highlights, seams, border, text or large unique marks.

|母材|寬度|追加描述|
|---|---:|---|
|深藍烤漆鐵|25 cm|Deep navy stove enamel over wrought iron, subtle orange peel, fine horizontal finishing traces, intact coating, no rust.|
|拉絲黃銅|20 cm|Warm satin brass, predominantly horizontal fine brushing with sparse interrupted polishing marks, faint tonal variation, no green corrosion.|
|海藍琺瑯|80 cm|Blue teal vitreous enamel, very soft kiln mottling, sparse tiny pinpricks, smooth continuous glaze, no cracks or panel boundaries.|

磨邊、螺釘印與排水痕留給模型遮罩，避免每次平鋪重現。若琺瑯母圖在實際視距沒有可辨識改善，只保留粗糙度和分片控制。

## 排程與放行

|批次|項數|交付與放行條件|
|---|---:|---|
|P0|3|先完成壁燈，再測傳送門與穹頂。交付三組相同視角的前後對照及材質參數。確認方向後才量產。|
|P1|19|把樣板套用到燈具、地標、器皿及組合展品。檢查相同零件單獨展示與放回咖啡屋時的差異。|
|P2|34|補木材、繩、帆布、石材與車漆。優先使用既有圖集，逐一檢查重複與方向。|
|P3|21|逐項處理食品、植栽、招牌與特殊效果。保護文字、毛色及水流。可記錄「保留原樣」與理由。|

- 在 showcase.html#wall-lamp、#gate、#observatory 與實景各取相同構圖。拍正面、斜光、近景和遊玩距離，實景另拍黃昏。鎖定時間與動態物件後比較。以掠射角轉一圈，檢查亮點閃爍、接縫、漂移及過曝。
- 依專案限制，單張圖不超過 500 KiB。試作目標為新增下載合計不超過 1 MiB，優先共用一張細節圖集和一張線性資料圖。記錄解壓後顯存，不能只看 WebP 體積。
- 同裝置、解析度、相機路線及暖機條件各跑三次。記錄繪製次數、紋理數與第 95 百分位幀時間。建議幀時間增幅不超過 5%。超出先減少遠景取樣。保留切回舊材質的開關。
- 實作後執行 python scripts/test_floor_041.py 與 python scripts/validate_demos.py。另補材質代號、資料圖載入失敗、展廳與實景一致性的測試。幾何測試無法取代畫面驗收。
