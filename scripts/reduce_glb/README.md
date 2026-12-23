# 共用模型減面工具 reduce_glb

把一個 `.glb` 模型減少面數，原貼圖、材質、節點名稱、骨架權重與動畫都保留。只用 Blender，不需付費工具。任何樓層都能用。

## 檔案

- `reduce_glb.py`：Blender 背景腳本，一次處理一個檔案。
- `batch.py`：對整個資料夾逐一處理，輸出彙整摘要。
- `glbtools.py`：不需 Blender 的輔助：偵測壓縮、呼叫 gltf-transform、更新清冊。
- `compare_views.py`：產生減面前後三視圖對照圖。
- `test_reduce_glb.py`：自動測試；找不到 Blender 時略過。

## 單檔

```
blender -b --factory-startup -P scripts/reduce_glb/reduce_glb.py -- 輸入.glb --ratio 0.4 --low
```

參數：

| 參數 | 說明 |
|---|---|
| `--ratio 0.4` | 保留約 40% 面數（與 `--tris` 擇一） |
| `--tris 20000` | 整個檔案的目標面數，換算成同一比例套到每個網格 |
| `--out 路徑` | 輸出位置；預設 `<名稱>_reduced.glb` |
| `--low` | 輸出為同目錄的 `<名稱>_low.glb`，給遠距或手機版用 |
| `--max-texture 1024` | 貼圖最長邊超過時縮小；不給就完全不動貼圖 |
| `--symmetry X` | 左右對稱減面，適合人物 |
| `--no-seam-lock` | 不鎖 UV 接縫（面數降得更多，但貼圖接縫可能錯位） |
| `--recompress meshopt` | 輸出後再壓縮（`meshopt` 或 `draco`）；找不到 gltf-transform 時略過並記在摘要 |
| `--compare 對照.png` | 輸出減面前後的正面、側面、俯視對照圖，每格標示三角面數 |
| `--inventory 清冊.json` | 把輸出檔的 `triangles` 與 `size_kb` 寫回清冊中 `path` 對應的那一列 |

最後一行是 `REDUCE_GLB_SUMMARY=` 開頭的 JSON，包含減面前後面數、每個網格的面數、貼圖尺寸、檔案大小、動畫名稱、略過的網格、輸入的壓縮方式、重壓縮結果與清冊更新前後的值。

## 壓縮過的模型

倉庫模型多半用 `EXT_meshopt_compression` 壓縮，Blender 讀不了。腳本偵測到 meshopt 或 Draco 時，會先用 [gltf-transform](https://gltf-transform.dev/)（免費、開源）的 `copy` 指令解開再匯入。找工具的順序：環境變數 `GLTF_TRANSFORM`、PATH 上的 `gltf-transform`、`npx --yes @gltf-transform/cli`。

- meshopt 輸入但找不到工具：腳本停止並說明原因。
- Draco 輸入但找不到工具：交給 Blender 直接讀。
- 要維持原本的壓縮，加 `--recompress meshopt`。

## 對照圖

`--compare` 用 Blender Workbench 繪製，上排是減面前、下排是減面後。對照圖在重壓縮之前產生。標籤用英文（Before／After、Front／Side／Top），因為 Blender 內建字型沒有中文。

## 清冊

`--inventory` 只接受 JSON 清冊，例如 `docs/shared/models/manifest.json`。依 `path` 欄位的檔名找列，同名多筆時再比對路徑。只改該列的 `triangles` 與 `size_kb`（KB 四捨五入），面數取自輸出檔本身。總計欄位不動，請用清冊檢查工具另外核對。原檔的縮排、換行符號與鍵順序都保留。找不到對應列時腳本停止，不會新增列。

## 資料夾

```
python scripts/reduce_glb/batch.py 模型資料夾 --out-dir 輸出資料夾 -- --ratio 0.4
```

`--` 後面的參數原樣交給 `reduce_glb.py`。已是 `_low.glb` 的檔案會略過。Blender 位置用 `--blender` 或環境變數 `BLENDER` 指定，否則找 PATH 上的 `blender`。

## 做法

1. 匯入後先依位置焊回被拆開的頂點；UV 是逐角保存，焊接不會弄亂貼圖。
2. 找出 UV 島的邊界頂點，減面時不動它們，避免貼圖接縫裂開。
3. 用 Blender「塌陷」減面。有骨架的網格會把減面排在骨架變形之前套用，權重跟著保留。
4. 有形態鍵（表情等）的網格無法安全減面，會原樣保留並列在摘要的 `skipped`。
5. 匯出時貼圖預設沿用原檔位元組；給了 `--max-texture` 才會重新編碼。

## 能重現到什麼程度

- 同一個輸入、同一組參數、同一版 Blender：三角面數一定相同；測試中輸出檔逐位元組也相同。
- 換 Blender 版本後面數可能差幾個百分點，檔案位元組不保證相同。請在提交說明寫上 Blender 版本與參數。
- 減面不是固定比例的精確結果：鎖住的接縫頂點會讓實際面數略高於目標。

## 限制

- 對照圖只是輔助，減面後仍請自行目視檢查。
- `batch.py` 傳 `--compare` 時每個檔案會寫到同一張圖，請逐檔執行。

## 測試

```
BLENDER=Blender路徑 python scripts/reduce_glb/test_reduce_glb.py
```

測試會在 Blender 裡做一顆有材質、貼圖、骨架與動畫的小球，檢查面數有減少、兩次結果一致、動畫與骨架與材質仍在、貼圖位元組未改，以及 `--tris`、`--max-texture`、`--compare`、`--inventory` 生效。有 gltf-transform 時再測 meshopt 輸入的解壓與重壓。壓縮偵測與清冊更新不需 Blender，找不到 Blender 時仍會執行。
