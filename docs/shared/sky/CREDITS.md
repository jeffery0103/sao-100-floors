# Credits · 資料來源與授權

## 星表：Yale Bright Star Catalogue, 5th Revised Edition（BSC5）

- **檔案**：`data/bsc5.bin`（90,968 bytes，9,096 顆星）
- **來源**：Hoffleit, D. & Warren, W. H. Jr. (1991), *The Bright Star Catalogue, 5th Revised Ed.*, Yale University Observatory。經由 Harvard–Smithsonian Center for Astrophysics 的 Telescope Data Center 取得：`http://tdc-www.harvard.edu/catalogs/bsc5.dat.gz`（2026-12-15 下載）。同一份資料也由 CDS／NASA ADC 以 V/50 發布。
- **授權**：公有領域（天文目錄的事實資料，無著作權限制）。保留以上出處，方便查核。
- **我們做了什麼**：只保留每顆星的 HR 編號、J2000 赤經赤緯、V 星等、B−V 色指數；捨棄其他欄位。原始 9,110 筆中有 14 筆沒有座標或星等（新星、已刪除的天體），沒有收錄；310 顆沒有 B−V，畫面上當作 0.6（白偏黃）。
- **格式**（little-endian）：`'BSC1'`、`uint32` 筆數，接著每顆星 10 bytes：`uint16` HR、`uint16` RA×65536/360、`int16` Dec×32767/90、`int16` V×100、`int16` (B−V)×1000（−32768＝未知）。精度約 20″，肉眼看不出差別。
- **檔案內是真實、未旋轉的地球天空**。全塔共用的「旋轉＋鏡像」在 `sky-core.js` 的 `SKY_TRANSFORM_SPEC` 執行，原始資料不改，方便查核和切回地球星空比較。
- 轉檔程式邏輯：讀 BSC5 固定欄寬（HR 1–4、RA 76–83、Dec 84–90、V 103–107、B−V 110–114），寫成上述格式。

## 日月蝕：NASA Five Millennium Catalogs（2001～2100 年）

- **檔案**：`data/eclipses.json`（日蝕 224 次、月蝕 228 次）
- **來源**：NASA Goddard Space Flight Center 的日月蝕網站：
  - 日蝕：*Five Millennium Catalog of Solar Eclipses*，`https://eclipse.gsfc.nasa.gov/SEcat5/SE2001-2100.html`
  - 月蝕：*Five Millennium Catalog of Lunar Eclipses*，`https://eclipse.gsfc.nasa.gov/LEcat5/LE2001-2100.html`
  - 兩份都在 2026-12-15 下載。
- **授權與致謝**：網站聲明，只要附上致謝就可以自由轉載這些資料。依網站要求的文字：
  - 日蝕：**"Eclipse Predictions by Fred Espenak (NASA's GSFC)"**
  - 月蝕：**"Eclipse Predictions by Fred Espenak and Jean Meeus (NASA's GSFC)"**
- **我們做了什麼**：只把表格的欄位轉成 JSON，數值沒有改動。
  - 日蝕：日期、食甚的 TD 時刻、ΔT、類型、gamma、食分、食甚點經緯度、該點太陽高度、路徑寬、中心食時長。
  - 月蝕：日期、食甚的 TD 時刻、ΔT、類型、gamma、半影食分、本影食分、半影／偏食／全食時長。
  - 表上的資料都是全球性的（何時、在哪裡最大）。塔上（北緯 35°、東經 135°）實際看到什麼，由 `sky-core.js` 依這些數值和月球視差另外算出。
  - 驗算時，跟 NASA 自己的欄位比對：
    - 月蝕：本影、半影食分的誤差都在 0.0004 以內；全食時長的誤差最多 0.5 分鐘，偏食時長最多 1.2 分鐘。
    - 日蝕：在表上的食甚點，食分誤差中位數 0.001。表上的經緯度取到整數度，這是主要的誤差來源。
- 地影大小依 Danjon 法（地球半徑放大 1/85），跟 NASA 月蝕表相同。
- 驗算用：NASA 的 JavaScript Solar Eclipse Explorer（`https://eclipse.gsfc.nasa.gov/JSEX/JSEX-AS.html`），在北緯 35°、東經 135°、UTC+9 算出的當地日蝕情況（35 次），用來跟塔上算出的初虧、食甚、復圓時刻和食分比對。這 35 列結果收在 `scripts/fixtures/sky/jsex-35n135e-utc9.json`，給 `scripts/test_sky_core.mjs` 自動比對用。Eclipse Predictions by Fred Espenak (NASA's GSFC)。

## 層高：各層的天幕高度

- **檔案**：`data/dome-heights.json`。由 `scripts/build_sky_dome_heights.py` 從各層 `floors/floor-XXX/environment.yaml` 的 `sky_dome_ceiling_height_m` 收集而來，第 57 層用的是舊鍵 `sky_dome_height_m`，也一併讀取。數值屬於各層作者，這裡只是彙整。
- 底盤厚度預設 25 m，是暫定值，取自第 80 層草案（`floors/floor-080/map.yaml` 的 `slab_bottom_z_m: -25`）。全塔還沒有定案。

## 物理模型的文獻（v0.3，只參考公式與數值，沒有收錄任何資料檔）

- **星星閃爍**：
  - Reiger, S. H. 1963, AJ 68, 395。
  - Young, A. T. 1967, *Photometric error analysis. VI. Confirmation of Reiger's theory of scintillation*, AJ 72, 747。
  - Dravins, D., Lindegren, L., Mezey, E. & Young, A. T. 1997, *Atmospheric Intensity Scintillation of Stars*：I（PASP 109, 173）、II（PASP 109, 725）；III 1998（PASP 110, 610）。
- **大氣質量（airmass）**：Kasten, F. & Young, A. T. 1989, Applied Optics 28, 4735。
- **月華（水滴繞射）**：
  - Laven, P. 2003, *Simulation of rainbows, coronas, and glories by use of Mie theory*, Applied Optics 42, 436。
  - Gedzelman, S. D. & Lock, J. A. 2003, *Simulating coronas in color*, Applied Optics 42。
- **22° 暈、幻日（冰晶折射）**：
  - Greenler, R. 1980, *Rainbows, Halos, and Glories*, Cambridge University Press。
  - Tape, W. 1994, *Atmospheric Halos*, AGU Antarctic Research Series 64。
  - 冰的折射率：紅光 1.306、藍光 1.317（最小偏向角 21.54°～22.37°）。
- **自然夜空（大氣輝光、黃道光、對日照、van Rhijn 函數）**：
  - Leinert, Ch. et al. 1998, *The 1997 reference of diffuse night sky brightness*, A&AS 127, 1。
  - Jensen, H. W., Durand, F., Stark, M. M., Premože, S., Dorsey, J. & Shirley, P. 2001, *A Physically-Based Night Sky Model*, SIGGRAPH 2001。
- **夜視（浦金野效應）**：
  - Jensen et al. 2001（同上）。
  - Thompson, W. B., Shirley, P. & Ferwerda, J. A. 2002, *A Spatial Post-Processing Algorithm for Images of Night Scenes*, Journal of Graphics Tools 7(1), 1。
  - 照度的參考值（日落約 400 lux、民用曙暮光結束約 3 lux、滿月約 0.25 lux、星光約 0.001 lux 以下）是常用的天文與照明數值。

## 雲的畫法：第 43 層的天空

- **來源**：`docs/demos/floor-043/sky.js`，第 43 層，作者 @waterdolphinkiller。
- **授權**：MIT（本 repo 的 `LICENSE-CODE`）。由作者在 Discord 提議，並同意放進共用天空。
- **參考了什麼**：用細的雜訊沿著粗的雜訊撕開雲的邊緣（包括把粗雜訊的值加進細雜訊取樣位置的做法），以及比較粗雜訊在光源方向的高低，分出受光面和背光面。
- **我們做了什麼**：改寫成 `sky-render.js` 的 `fbm3Rise`、`cloudEdge`、`domeCloudField`、`layerTauBase`。雜訊改用共用天空有週期的 value noise，跟著塔鐘和風移動；高低差跟第一次取樣一起算出，不用再取樣一次；遠處比像素還細的部分會淡掉；沿用 preset 的雲量、密度和顏色。

## 其他

- 流星雨的輻射點、極大日（以太陽黃經表示）和 ZHR：取整後的公開天文常識數值（International Meteor Organization 年度流星雨表的常用值），只用來排程與決定方向。
- 太陽、月亮位置：Meeus《Astronomical Algorithms》第 25、47 章的低精度公式（截斷到主要項；月球距離也取主要項），月球的周日視差用 IAU 1976 的地球扁率。
- 大氣散射：Nishita 等人（1993）的單次散射模型，參數取自 Hillaire（2020）。
- 環境光照：three.js 的 `PMREMGenerator`（預過濾的環境貼圖），做法參考 #301（第 15 層用 HDRI 加 PMREM），差別在於這裡的環境貼圖是即時的天空。
- 色溫換算：Ballesteros（2012）B−V → 溫度公式；溫度 → RGB 用 Tanner Helland 的近似式。
- 極光切片的逐像素錯開：interleaved gradient noise，Jimenez, J. 2014, *Next Generation Post Processing in Call of Duty: Advanced Warfare*, SIGGRAPH 2014 Advances in Real-Time Rendering。
