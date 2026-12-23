# 共用劍光（sword-trail）

普通攻擊的刀光：白色刃芯、帶顏色尾巴的動漫風斬擊帶，命中處的鏡片形斬痕（重擊加光環與火花），以及突刺的光束。three.js 由樓層傳入，不直接匯入。來源：第 24 層普通攻擊特效。

## 用法

```js
import * as THREE from 'three';
import { createSwordTrail } from '../../shared/sword-trail/sword-trail.js';

const fx = createSwordTrail({
  THREE, scene, camera,
  colors: { kirito: { color: '#5ab8ff', inner: .35 }, asuna: { color: '#ffc8da', inner: .72 } },
  level: isPhone ? 'phone' : 'full',
});

// 揮劍期間每幀：劍柄與劍尖的世界座標（[x,y,z] 或 Vector3）
fx.sample(hilt, tip, 'kirito', { hand: 0 });
// 揮完
fx.end(0);
// 命中：位置、刀刃移動方向、是否重擊、顏色、表面法線（給火花用，可省略）
fx.mark(point, along, heavy, 'kirito', normal);
// 突刺
fx.thrust(hilt, tip, 'asuna', heavy);
// 每幀
fx.update(dt);
// 換場或離開
fx.dispose();
```

- `colors` 每種顏色給 `color` 與 `inner`（刀光從刀身哪裡開始，0 為劍柄、1 為劍尖）。`DEFAULT_COLORS` 只是範例。
- 雙手武器用 `hand: 0`／`1` 分開畫。每隻手輪流用兩條帶子，新一刀不會吃掉還在淡出的上一刀。
- `clear()` 立即清空，暫停選單或傳送時使用。

## 效能

- 繪製次數：`full` 3 次（斬擊帶、斬痕與光束、火花），`phone` 2 次（無火花、取樣數較少、亮度稍低）。`fx.drawCalls` 可讀。
- 所有緩衝在建立時配置好，每幀不再配置物件。

## 不含

招式專屬特效、傷害判定與音效。招式特效可以疊在這個模組上，或由樓層自己畫。

## 測試

```
node --test "docs/shared/sword-trail/tests/*.test.mjs"
```

驗取樣插補、淡出、緩衝不溢出與手機設定。畫面需在瀏覽器實際揮劍確認。
