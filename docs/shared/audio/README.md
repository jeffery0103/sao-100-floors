# 🎵 全服共用流媒體背景音樂交叉淡化器（`BgmCrossfader`）

> 路徑：`docs/shared/audio/bgm-player.js`
> 授權：`MIT`（程式模組）／`CC BY-SA 4.0`（第 1 層示範 `.ogg` 音軌，位於 `docs/demos/floor-001/audio/`，**單次放置於 `docs/` 供全百層相對路徑複用**）

---

## 1. 為什麼設計 `BgmCrossfader`

- **C¹ 平滑餘弦曲線淡入／淡出（Raised-Cosine Crossfade）**：在切換安全區、野外與戰鬥曲目時，起點與終點斜率皆為 0，避免生硬切歌或爆音。
- **快速穿梭邊界防抖**：玩家反覆進出城門（安全區 ↔ 圈外）時，會自動取消未完成的淡出/淡入動畫，從當下即時音量平滑反轉，不會重疊打架。
- **自動解鎖瀏覽器 Autoplay 限制**：若頁面載入時尚未有使用者手勢，遇 `NotAllowedError` 會暫存目標曲目，待下次 `pointerdown` / `keydown` / `touchstart` 自動淡入補播。
- **自動降級鉤子 (`onFallback`)**：若瀏覽器不支援 `.ogg` 或離線載入失敗，可無縫轉交 Web Audio API 合成音景。
- **頁籤切換與靜音同步**：切背景自動淡出暫停、切回淡入恢復；支援總音量滑桿 (`setMasterVolume`) 與階段強弱倍率 (`setIntensity`)。

---

## 2. 快速引用範例（第 2～100 層 Demo 即插即用）

在任何 `docs/demos/floor-XXX/*.js` 中引用：

```js
import { BgmCrossfader } from '../../shared/audio/bgm-player.js?v=1';

const bgm = new BgmCrossfader({
  tracks: {
    town: '../floor-001/audio/floor-001-town-beginnings.ogg',
    plains: '../floor-001/audio/floor-001-emerald-plains.ogg',
    combat: '../floor-001/audio/floor-001-field-combat.ogg',
    boss: '../floor-001/audio/floor-001-boss-illfang.ogg',
  },
  baseVolumes: {
    town: 0.44,
    plains: 0.48,
    combat: 0.52,
    boss: 0.56,
  },
  fadeInMs: 1800,
  fadeOutMs: 1400,
});

// 1) 進入遊戲 / 回到主城（淡入）
bgm.unlock();
bgm.play('town', { fadeInMs: 2200 });

// 2) 踏出城門進入野外（雙軌交叉淡入淡出）
bgm.play('plains', { fadeInMs: 1800, fadeOutMs: 1400 });

// 3) 觸發打怪戰鬥（快速切入戰鬥曲）
bgm.play('combat', { fadeInMs: 900, fadeOutMs: 1100 });

// 4) Boss 戰開戰／二階段昇華／勝負淡出
bgm.play('boss', { fadeInMs: 1200, restart: true });
bgm.setIntensity(1.08, 1200);   // Phase 2 音量微幅推升
bgm.stop({ fadeMs: 1200 });     // 勝利碎裂與結算前平順淡出
```

---

## 3. 現成可用第 1 層原創壓縮音軌（OGG Vorbis 44.1 kHz Stereo）

| 曲目 ID | 檔案路徑（相對 `docs/`） | 用途場景 | 時長 | 壓縮後大小 | 原始來源命名 |
| :--- | :--- | :--- | :---: | :---: | :--- |
| `town` | `demos/floor-001/audio/floor-001-town-beginnings.ogg` | 進入遊戲＆起點之鎮安全區 BGM | `169.1 s` | `1,630 KB` | `进入游戏在城镇内` |
| `plains` | `demos/floor-001/audio/floor-001-emerald-plains.ogg` | 踏出城鎮／翡翠草原野外 BGM | `170.0 s` | `1,613.6 KB` | `出了城镇范围` |
| `combat` | `demos/floor-001/audio/floor-001-field-combat.ogg` | 一般打怪／圈外戰鬥 BGM | `172.0 s` | `1,707.3 KB` | `打怪音效` |
| `boss` | `demos/floor-001/audio/floor-001-boss-illfang.ogg` | 守層 Boss 死鬥 BGM | `64.1 s` | `869.0 KB` | `打boss音效` |

### 季節／全塔共用主題曲（節慶特別篇）

| 曲目 ID | 檔案路徑（相對 `docs/`） | 用途場景 | 時長 | 壓縮後大小 | 備註 |
| :--- | :--- | :--- | :---: | :---: | :--- |
| `christmas` | `demos/floor-001/audio/bgm-christmas.ogg` | 聖誕節專用遊戲背景音樂／雪景與冬季節慶活動 | `57.7 s` | `927.3 KB` | 完整全塔共用曲目清單見 [`audio/bgm/README.md`](../../../audio/bgm/README.md) |
