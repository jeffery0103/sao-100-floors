# 研究與出處

查閱日期：2026-12-23。

## 官方倉庫

- 倉庫：<https://github.com/waterdolphinkiller/sao-100-floors>
- 場景依據的 `main`：`76f69027db7a0b14c2fad0c7617a9e42ab21df38`
- 玩法依據的 `main`：`0f88f91c2054517a074245f1bca5763d280ccef3`（2026-12-23）
- 層主認領：PR #740，其 head `0ee2e7c22fdd543f199baa4621af358f8036c602` 已在上述 `main` 內
- 既有原型：`docs/demos/floor-074/` v0.2.0-alpha.3

## 世界觀來源

| 來源 | 用途 | 授權 |
|---|---|---|
| [SAO Wiki：74th Floor](https://swordartonline.fandom.com/wiki/74th_Floor_(Aincrad)) | 地貌、迷宮入口、卡姆戴特概述 | 站方文字授權未逐頁確認，只作事實查閱 |
| [SAO Wiki：Kamdet Houses](https://swordartonline.fandom.com/wiki/File:Kamdet_Houses.png) | 主城文字描述。未下載圖片 | 圖片屬原權利人，未使用 |
| [Otapedia：Aincrad](https://otakumode.com/otapedia/anime/sword_art_online/aincrad_sao) | 確認第 75 層主城為科力尼亞（Collinia） | 只作事實查閱 |
| `floors/floor-074/README.md`、`map.yaml` | 本層既有考據與座標 | CC BY-SA 4.0 |

## 哪些是正典、哪些是本專案原創

| 項目 | 分類 | 說明 |
|---|---|---|
| 丘陵、平原、老林、藍花草甸、山壁中的迷宮入口 | 有來源 | 依 Wiki 與本層 README。配置與外形為原創 |
| 黑曜石質感的迷宮內部、多色路徑、枯白樹 | 有來源 | 同上 |
| 卡姆戴特的褐色房屋、陶瓦、石板廣場、雙塔磚門 | 有來源 | 同上。實際造型為原創 |
| 主城城牆環、花園、鐘樓、市集、二樓房屋 | **與來源不同** | 來源描述為一層樓房屋、綠意很少。本版依層主規格加入 |
| 風脊望台、退路營、林地測繪點、休整區 | 專案既有原創 | 來自 `map.yaml` |
| 風車丘、鏡灣湖、三條水系、沉柱遺跡與地下廳、南方引道 | **本次原創提案** | 沒有正典依據 |
| 升降石 | **本次原創提案** | 用來連接 `map.yaml` 的不同高度，不代表正典的迷宮走法 |
| 迷宮樓層數、內部平面、Boss 房尺寸 | **不確定** | 查不到可靠資料，沒有宣稱為官方設定 |

## 玩法內容的依據

| 項目 | 分類 | 說明 |
|---|---|---|
| 蜥蜴人領主 Lv.82、經驗 8,120、1,000 Col，會學習對手的招式 | 專案既有資料 | `floors/floor-074/README.md` |
| 惡魔僕從：骷髏、身高超過兩公尺、直劍與圓盾、抗劍擊 | 專案既有資料 | 同上 |
| 兩種怪物的 HP、攻擊力、招式時間，僕從的等級與獎勵 | **本次自訂** | 沒有來源，供試玩平衡 |
| 怪物出現在草甸、老林與沉柱大廳 | **本次原創提案** | 來源只提到迷宮 |
| 四位居民與四個任務 | 專案既有原創 | `npcs/`、`quests/`。台詞依文件縮寫或補寫 |
| 退路營隊長、衛兵、賣花的姑娘、老陶匠、搬運工的台詞 | **本次原創** | |
| 「三個名字」的戰後時間點 | 專案既有設定 | 以「歷史回顧」呈現。本層的頭目戰沒有實作 |
| 蜥蜴人的外形 | **本次原創設計** | 依文字描述設計，沒有參考動畫截圖製作 |

## 與第 75 層的區分

第 75 層主城是科力尼亞，與卡姆戴特是不同城市。本層沒有使用圓形競技場或羅馬式主題。
科力尼亞的外觀在本次查到的頁面中沒有詳細描述，因此這項區分只依名稱與樓層歸屬，外觀部分**未確認**。

## 現實參考（只供觀看）

| 參考 | 學到什麼 | 授權 |
|---|---|---|
| Wikimedia Commons「Blick über Rothenburg vom Rathausturm 2014」，Tuxyso | 屋頂密度、街道彎曲 | CC BY-SA 3.0 |
| Wikimedia Commons「Rothenburg BW 4.JPG」，Berthold Werner | 木構架比例 | 未確認 |
| Hallerbos 藍鈴花林照片（Getty、Photo12） | 林下花海的分布 | 圖庫授權，只觀看 |
| Wikimedia Commons「Istanbul - Basilica Cistern - 01.JPG」，Josep Llauradó | 列柱與水面的空間感 | 未確認 |
| World History Encyclopedia 地下水宮照片 | 同上 | CC BY-NC-SA |

層主提供的四張圖（遺跡門、風車花田、城牆小鎮、森林小徑）來源與授權不明，只用於氣氛與空間方向。
