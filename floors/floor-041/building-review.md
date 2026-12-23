---
floor: 41
ai_assisted: true
ai_role: "整理建築細節對照與驗證紀錄"
human_curator: "@michaelthwan"
---

# 第 41 層建築細節對照

## 咖啡屋實景

![白天的三拱咖啡屋](assets/previews/building-buildcafe.jpg)
![暮色中的三拱咖啡屋](assets/previews/building-duskcafe.jpg)

## 展廳對照

下列 13 組影像使用相同視角與展廳光源。先看屋簷、石拱邊緣和傘布的輪廓，再看牆腳、柱面和穹頂的明暗變化。車站與部分地標保留規整的結構，遠景差異較小。

| 素材 | 改版前 | 改版後 |
| --- | --- | --- |
| 三拱咖啡屋 | ![三拱咖啡屋改版前](assets/previews/building-cafe-before.jpg) | ![三拱咖啡屋改版後](assets/previews/building-cafe-after.jpg) |
| 條紋陽傘 | ![條紋陽傘改版前](assets/previews/building-parasol-before.jpg) | ![條紋陽傘改版後](assets/previews/building-parasol-after.jpg) |
| 山城住宅 | ![山城住宅改版前](assets/previews/building-house-before.jpg) | ![山城住宅改版後](assets/previews/building-house-after.jpg) |
| 石砌拱門 | ![石砌拱門改版前](assets/previews/building-arch-before.jpg) | ![石砌拱門改版後](assets/previews/building-arch-after.jpg) |
| 車站 | ![車站改版前](assets/previews/building-station-before.jpg) | ![車站改版後](assets/previews/building-station-after.jpg) |
| 天文台 | ![天文台改版前](assets/previews/building-observatory-before.jpg) | ![天文台改版後](assets/previews/building-observatory-after.jpg) |
| 傳送門 | ![傳送門改版前](assets/previews/building-gate-before.jpg) | ![傳送門改版後](assets/previews/building-gate-after.jpg) |
| 神殿 | ![神殿改版前](assets/previews/building-temple-before.jpg) | ![神殿改版後](assets/previews/building-temple-after.jpg) |
| 水車磨坊 | ![水車磨坊改版前](assets/previews/building-watermill-before.jpg) | ![水車磨坊改版後](assets/previews/building-watermill-after.jpg) |
| 鐘樓 | ![鐘樓改版前](assets/previews/building-clocktower-before.jpg) | ![鐘樓改版後](assets/previews/building-clocktower-after.jpg) |
| 燈塔 | ![燈塔改版前](assets/previews/building-lighthouse-before.jpg) | ![燈塔改版後](assets/previews/building-lighthouse-after.jpg) |
| 別墅 | ![別墅改版前](assets/previews/building-villa-before.jpg) | ![別墅改版後](assets/previews/building-villa-after.jpg) |
| 聖所 | ![聖所改版前](assets/previews/building-sanctuary-before.jpg) | ![聖所改版後](assets/previews/building-sanctuary-after.jpg) |

## 製作方式與範圍

- 涵蓋建築、海岸建築、九區地標和山谷鐵路中的固定設施，另含陽傘與露天雅座。排除列車與瀑布。
- 咖啡屋使用逐片搭接的弧瓦。住宅調整瓦端、牆角砌石與百葉窗。陽傘讓布面在傘骨之間下垂。石材調整倒角，保留接合面。
- 組裝時將主要表面展開至第二組 UV。展廳按模型分配貼圖，實景按材質與載入批次分配。以生成的石灰粉刷底圖搭配位置遮罩，調整色差、積垢、磨邊與粗糙度。部分立面依窗台位置加入水痕。
- 三環燈塔以錯縫石塊包覆塔身。水上別墅的棧台有獨立木板、斜撐和繩索。白貓聖所的兩側屋面共鋪設 360 片釉瓦。

## 查看獨立底色圖

開啟[素材展廳](../../docs/demos/floor-041/showcase.html#villa)，選擇造型後按「下載底色圖」。有細節層級的模型可先選 LOD 0。圖集依面積從 128 × 128 到 1024 × 1024 分配。水上別墅的窗、瓦、牆面與棧板各自占用獨立區域。

展廳將底色、來源圖案與局部風化烘焙成 sRGB。下載的 PNG 僅含底色，使用模型的第二組座標。實景按批次打包以保留共用繪製。動態窗光、細小五金、部分飾面及遠景仍使用原材質。未輸出獨立 GLB、高模法線或光照貼圖。

## 驗證

在專案根目錄執行以下指令。

```powershell
python -X utf8 scripts/test_floor_041_materials.py
python -X utf8 scripts/test_floor_041.py
python -X utf8 scripts/validate_demos.py
```

材質測試渲染 77 項素材的 155 種造型。35 項建築相關素材共 49 個造型，各有獨立底色圖，共 35,638 個打包區域。這項統計未量測各模型的表面覆蓋率。實際下載的 49 張 PNG 均可解碼，檔案內容互異。
