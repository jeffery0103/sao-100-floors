---
floor: 85
name_zh: "第 85 層：尼德拉特與清流石窟"
name_en: "Floor 85: Nidrat and the Stream Grotto"
status: "claimed"
version: "0.2"
floor_keeper: "@YiShan8787"
canon_anchor: true
diameter_km: 1.80
recommended_level: "105-108"
biome: "霧林 / 林道 / 湖畔 / 流水迴廊 / 石窟"
ai_assisted: true
ai_role: "Claude Code 協助整理原作資料、起草樓層文件與建置 Demo，原創補完部分依層主指示。"
---

# 第 085 層｜尼德拉特與清流石窟

> 霧林深處流水不歇，循著藍花走到湖畔，水聲會帶你進入石窟。

[認領提案 #653](https://github.com/waterdolphinkiller/sao-100-floors/issues/653) · v0.2 · [3D Demo](../../docs/demos/floor-085/)

依據：《刀劍神域 虛空斷章》（Hollow Fragment）第 85 層。標「原創補完」的部分是原作沒有交代、由本層自行補上的設定。

## 主城：尼德拉特（ニドラト）

- 原作只看得到共用的轉移門廣場：淺色石造轉移門、石碑、白藍色水晶柱、花圃。
- 街道格局、店家與居民：**原創補完**，待後續版本撰寫。

## 野外路線

依序前進：

1. 霧天之陰伏森道（霧天の陰に伏し森道）：高直樹幹、藍灰濃霧，路旁長著發光的藍色花。
2. 喧響豐饒林道（さざめく豊穣の林道）。
3. 惑人彷徨迷樹（惑わせし彷徨の迷樹）。
4. 幻燈搖曳湖畔（幻燈のたゆたう湖畔）：原作只有區域名稱和一張 2D 事件圖（平靜的青綠湖水、林木環繞的對岸）。湖的形狀、水深與岸邊細節：**原創補完**。
5. 盈滿流水迴廊（満ちし流水の回廊）。

## 空間地圖

- **尼德拉特**：主城，轉移門廣場、石碑與花圃。
- **霧天之陰伏森道**：霧林入口，路旁長著發光藍花。
- **幻燈搖曳湖畔**：湖岸淺灘，鮮蟹出沒。
- **盈滿流水迴廊**：通往石窟的分流水道。
- **清流石窟**：迷宮區，以機關改變水流方向。
- **Boss 圓廳**：地面有紋陣的圓形石廳。

## 迷宮區：清流石窟（清流たる石窟）

- 石壁刻紋、淡色水晶燈、藍白色的水色通道。
- 有改變水流方向的機關。
- Boss 房間為圓形石廳，地面有紋陣。

## 魔物

樹人、狂熱蕈菇、鮮蟹（湖畔）、毒蟹、名號飛龍「希爾文」（Sylvern，石窟）。

## 守層 Boss：三頭漩渦（トライメイルストローム）

- 三頭水蛇，三個頭輪流連續攻擊並附帶異常狀態。
- 每個頭可以各自破壞，破壞後會重生；弱斬擊。
- 詳細數值與階段：見 [boss.md](boss.md)。

## 文件

| 檔案 | 內容 |
| --- | --- |
| [story.md](story.md) | 主線五章與兩條支線（原創補完） |
| [environment.yaml](environment.yaml) | 物理、氣候、光照、區域、霧與湖岸、感官細節 |
| [ecology.md](ecology.md) | 魔物生態與分布 |
| [boss.md](boss.md) | 三頭漩渦的階段與戰術 |
| [audio.md](audio.md) | 區域配樂與聲景 |
| [npcs/](npcs/) | 禾青、岑舟、邵衡人格卡（原創補完） |
| [items/shop.md](items/shop.md) | 商販的貨架、收購價、每日收購額與交易台詞（原創補完） |
| [items/life-skills.md](items/life-skills.md) | 釣魚、採藥、採礦、煉金的魚種、草藥、礦石、配方與帶路人（原創補完） |
| [items/codex.md](items/codex.md) | 生活物品圖鑑 41 項的取得方式與記述（原創補完） |
| [quests/skill-quests.md](quests/skill-quests.md) | 三條生活技能入門支線（原創補完，Demo 尚未接入） |

## Demo

[`docs/demos/floor-085/`](../../docs/demos/floor-085/)：主城、五段野外、石窟與 Boss 戰，主線五章、兩條支線、商販、日誌與圖鑑。生活技能（釣魚、採藥、採礦、煉金）要等共用小遊戲 `docs/shared/minigames` 合併、`FLOOR.minigames` 改成 `true` 後才開啟。操作與網址參數見 Demo README。

## 待辦

- Last Attack 獎勵與 Boss 經驗、Col 定案。
- 名號飛龍「希爾文」放進石窟。
- 料理、鍛造與裝備。
- 主城格局寫成文件（目前只在 Demo 裡）。
