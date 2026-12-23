---
ai_assisted: true
ai_role: "六首主題曲製作、聖誕節背景音樂轉檔與音軌索引更新"
human_reviewed: false
---

# 🎼 全塔通用主題配樂（Global BGM Themes）

> 這裡收錄不屬於特定單一樓層、而是貫穿整個 100 層艾恩葛朗特體驗的**全服共用原創音樂規格與 MIDI / 音訊索引**。

## 全塔原創主題曲

| 曲目 ID | 場景用途 | 情緒與配器方向 | 狀態 | 音軌 |
| :--- | :--- | :--- | :---: | :--- |
| `bgm-link-start` | 登入與浮游鋼鐵之城主標題 | 莊嚴弦樂＋空靈女聲／鋼琴，仰望高空雲海的宏大與孤獨 | ✅ 已認領／已提交 | [`bgm-link-start.ogg`](../../docs/demos/floor-001/audio/bgm-link-start.ogg) |
| `bgm-monument-of-life` | 黑鐵宮生命之碑 | 肅穆管風琴、低音大提琴、遠處鐘聲 | ✅ 已認領／已提交 | [`bgm-monument-of-life.ogg`](../../docs/demos/floor-001/audio/bgm-monument-of-life.ogg) |
| `bgm-teleport-plaza` | 轉移門廣場與跨層啟程 | 溫暖木管與希望感弦樂過門 | ✅ 已認領／已提交 | [`bgm-teleport-plaza.ogg`](../../docs/demos/floor-001/audio/bgm-teleport-plaza.ogg) |
| `bgm-boss-cleared` | 守層 Boss 擊破 & Last Attack 結算 | 史詩銅管釋放後轉為溫柔凱旋餘韻 | ✅ 已認領／已提交 | [`bgm-boss-cleared.ogg`](../../docs/demos/floor-001/audio/bgm-boss-cleared.ogg) |
| `bgm-guild-hall` | 公會據點與作戰會議 | 沉穩中提琴、魯特琴與壁爐柴火感 | ✅ 已認領／已提交 | [`bgm-guild-hall.ogg`](../../docs/demos/floor-001/audio/bgm-guild-hall.ogg) |
| `bgm-requiem` | 陣亡悼念與悲劇過場 | 極簡獨奏大提琴與鋼琴留白 | ✅ 已認領／已提交 | [`bgm-requiem.ogg`](../../docs/demos/floor-001/audio/bgm-requiem.ogg) |
| `bgm-christmas` | 聖誕節專用／冬季節慶活動與雪景城鎮 | 聖誕風鈴、長笛與木管旋律、豎琴／鐘琴與溫暖管弦漸強，溫馨奇幻節慶氛圍（`57.7 s` · `927.3 KB`） | ✅ 已認領／已提交 | [`bgm-christmas.ogg`](../../docs/demos/floor-001/audio/bgm-christmas.ogg) |

認領與署名：[@waterdolphinkiller](https://github.com/waterdolphinkiller)。依 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 授權公開（`bgm-link-start` 至 `bgm-requiem` 六首標註為 AI 輔助創作；`bgm-christmas` 由 repo 擁有者提供並經轉檔與裁切尾端靜音上架，若涉及 AI 輔助請於審核時補充註記）。

音軌規格為 Ogg Vorbis、44.1 kHz 立體聲。各樓層 Demo 可從 `../floor-001/audio/` 引用。

---

## 🎧 已上架全服共用 BGM 實機音訊套件（來自第 1 層，第 2～100 層可直接引用）

> 為遵守單倉輕量化與不重複存放二進位檔規範，音檔實體僅存放於 `docs/demos/floor-001/audio/`（隨 GitHub Pages 發布）。第 2～100 層可搭配 [`docs/shared/audio/bgm-player.js`](../../docs/shared/audio/bgm-player.js) 的 `BgmCrossfader` 以相對路徑 `../floor-001/audio/...` 直接淡入淡出複用（`CC BY-SA 4.0`）。

| 曲目 ID | 實體音檔（`docs/demos/` 下以 `../floor-001/audio/` 引用） | 場景定位（對應原始命名） | 規格與大小 | 建議淡入／淡出 | 狀態 |
| :--- | :--- | :--- | :---: | :---: | :---: |
| `bgm-f001-town` | [`floor-001-town-beginnings.ogg`](../../docs/demos/floor-001/audio/floor-001-town-beginnings.ogg) | 進入遊戲／主城安全區（`进入游戏在城镇内`） | 44.1 kHz Stereo OGG · `169.1 s` · `1,630 KB` | 進場 `2200 ms`／離城 `1400 ms` | ✅ 已實裝 |
| `bgm-f001-plains` | [`floor-001-emerald-plains.ogg`](../../docs/demos/floor-001/audio/floor-001-emerald-plains.ogg) | 出城踏入原野探索（`出了城镇范围`） | 44.1 kHz Stereo OGG · `170.0 s` · `1,613.6 KB` | 出城 `1800 ms`／回城 `1400 ms` | ✅ 已實裝 |
| `bgm-f001-combat` | [`floor-001-field-combat.ogg`](../../docs/demos/floor-001/audio/floor-001-field-combat.ogg) | 一般野外打怪戰鬥（`打怪音效`） | 44.1 kHz Stereo OGG · `172.0 s` · `1,707.3 KB` | 入戰 `900 ms`／脫戰 `1500 ms` | ✅ 已實裝 |
| `bgm-f001-boss` | [`floor-001-boss-illfang.ogg`](../../docs/demos/floor-001/audio/floor-001-boss-illfang.ogg) | 守層 Boss 死鬥主題（`打boss音效`） | 44.1 kHz Stereo OGG · `64.1 s` · `869.0 KB` | 開戰 `1200 ms`／勝敗 `1200 ms` | ✅ 已實裝 |

快速引入交叉淡化播放器文件見 [`docs/shared/audio/README.md`](../../docs/shared/audio/README.md) 與第 1 層音樂規格 [`floors/floor-001/audio.md`](../../floors/floor-001/audio.md)。

