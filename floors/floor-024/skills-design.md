# 第 24 層技能設計

## 目前如何取得

[戰鬥資料](../../docs/demos/floor-024/combat-data.js)載入兩名角色共 44 招，桐人（kirito）29 招、亞絲娜（asuna）15 招。[學習紀錄](../../docs/demos/floor-024/learned.js)只記兩人共用的欄別。初次進入或紀錄無法讀取時四欄全開，打開[技能書](../../docs/demos/floor-024/skill-book.js)選欄、預覽並裝備即可使用。若有效紀錄只開部分欄，未開欄的招式可預覽和配裝，施放時才會被擋下。目前沒有逐招讀書、交任務或打首領的學習條件。

[技能註記](../../docs/demos/floor-024/skill-notes.js)的 used 表示資料標為原著中本人用過，kind 表示同類武器招式，own 表示本作設計。這些標籤不代表已核實出處。每人各欄第一招為現行初裝。末欄的任務、技能書與首領皆為**原創補完**，僅供未來成長模式使用。

| 角色 | 欄別 | 名稱 | 技能 ID | 來源標籤 | 成長模式取得途徑（草案） |
| --- | --- | --- | --- | --- | --- |
| kirito | dash | 音速衝擊 | `sonic_leap` | used | 初裝 |
| kirito | main | 垂直弧斬 | `vertical_arc` | used | 初裝 |
| kirito | guard | 格擋 | `guard` | own | 初裝 |
| kirito | burst | 水平四方斬 | `horizontal_square` | kind | 初裝 |
| kirito | main | 斜斬 | `slant` | kind | 技能書 |
| kirito | main | 水平斬 | `horizontal` | used | 技能書 |
| kirito | main | 垂直斬 | `vertical` | kind | 技能書 |
| kirito | main | 水平弧斬 | `horizontal_arc` | kind | 技能書 |
| kirito | main | 蛇咬 | `snake_bite` | used | 技能書 |
| kirito | main | 銳爪 | `sharp_nail` | kind | 技能書 |
| kirito | main | 兇猛支點 | `savage_fulcrum` | kind | 技能書 |
| kirito | dash | 憤怒刺擊 | `rage_spike` | kind | 任務 |
| kirito | dash | 奪命擊 | `vorpal_strike` | used | 任務 |
| kirito | dash | 雷霆墜 | `lightning_fall` | kind | 任務 |
| kirito | dash | 雙重環斬 | `double_circular` | used | 任務 |
| kirito | main | 鋸齒波 | `serration_wave` | kind | 技能書 |
| kirito | main | 閃打 | `senda` | kind | 技能書 |
| kirito | main | 水月 | `suigetsu` | kind | 技能書 |
| kirito | main | 弦月 | `gengetsu` | kind | 技能書 |
| kirito | main | 擁抱者 | `embracer` | used | 技能書 |
| kirito | guard | 旋轉盾 | `spinning_shield` | kind | 任務 |
| kirito | guard | 十字格擋 | `cross_block` | kind | 任務 |
| kirito | burst | 垂直四方斬 | `vertical_square` | used | 首領 |
| kirito | burst | 流星碎擊 | `meteor_break` | kind | 首領 |
| kirito | burst | 七大罪 | `deadly_sins` | used | 首領 |
| kirito | burst | 咆哮八度 | `howling_octave` | kind | 首領 |
| kirito | burst | 新星升騰 | `nova_ascension` | kind | 首領 |
| kirito | burst | 星爆氣流斬 | `starburst_stream` | used | 首領 |
| kirito | burst | 日蝕 | `the_eclipse` | used | 首領 |
| asuna | dash | 流星 | `shooting_star` | used | 初裝 |
| asuna | main | 線性突刺 | `linear` | used | 初裝 |
| asuna | guard | 架開 | `parry` | own | 初裝 |
| asuna | burst | 星屑飛濺 | `star_splash` | kind | 初裝 |
| asuna | dash | 閃光穿刺 | `flashing_penetrator` | kind | 任務 |
| asuna | main | 疾紋 | `streak` | kind | 技能書 |
| asuna | main | 斜刺 | `oblique` | used | 技能書 |
| asuna | main | 葉紋 | `folium` | kind | 技能書 |
| asuna | main | 平行刺 | `parallel_sting` | used | 技能書 |
| asuna | main | 對角刺 | `diagonal_sting` | kind | 技能書 |
| asuna | main | 三角刺 | `triangular` | used | 技能書 |
| asuna | burst | 四重痛 | `quadruple_pain` | used | 首領 |
| asuna | burst | 中子 | `neutron` | used | 首領 |
| asuna | burst | 星淚 | `starry_tear` | used | 首領 |
| yuuki | dash | 燕返迴旋 | `swallow_turn` | own | 初裝 |
| yuuki | main | 菫花四連 | `violet_quartet` | own | 初裝 |
| yuuki | guard | 迴身撥 | `whirl_parry` | own | 初裝 |
| yuuki | burst | 聖母聖詠 | `mothers_rosario` | used | 初裝（自亞絲娜移入） |
| yuuki | main | 天翻斬 | `sky_flip` | own | 初裝（客串角色沒有熟練度，兩招主力都直接可用） |

有紀（yuuki）是客串角色，組隊時才加入戰鬥資料。聖母聖詠從亞絲娜移給有紀；亞絲娜存檔裡裝著或預備著它時，讀檔回退星屑飛濺並從預備欄移除。

## 裝備與施放現況

- [配裝](../../docs/demos/floor-024/loadout.js)依角色分存於 `floor-024:loadout`，每欄一招，只能換成本人同欄技能。未知或放錯欄的 ID 讀檔時回退該欄初裝。學習紀錄另存於 `floor-024:skills`，兩份格式皆為 v1。
- 最後一次交戰後須等 480 格（8 秒）才可換裝。拒絕函式可接收賽事名稱，目前呼叫端只傳經過格數。換裝保留能量、清除待發攻擊，該欄重新冷卻。
- [施放規則](../../docs/demos/floor-024/skills.js)每秒 60 格。突進 dash 冷卻 360 格，主力 main 240 格，防守 guard 放下後 60 格，大招 burst 須滿 100 能量，施放歸零。能量只供大招使用。攻擊最多預存 24 格，只留最新一招。
- 防守涵蓋正前方左右各 70 度，起手依各招 `parry` 格數判彈刀，之後承受原傷害乘 `factor`。格擋前 10 格可彈刀，後續承傷 30%。架開前 15 格可彈刀，後續承傷 50%。

## 成長與學習流程（原創補完）

[核心規範 §1、§3](../../systems/CORE_MECHANICS_SPEC.md)要求升級自動增加技能槽，完整施放且命中敵怪時，對應武器熟練度增加 1 至 3，上限 1000。以下槽數、門檻及結算方式為本層暫案。

1. 每位角色 Lv.1 有 4 個技能槽，對應戰鬥四欄。核心規範 §1 與[技能系統說明](../../systems/skills/README.md)只寫槽位隨等級增加，未定幾級加一欄，以下為本層提案（**暫定，原創補完**，層主 2026-12-19 決定採用）：達 Lv.40、45、50 各加一欄，之後每 10 級加一欄（Lv.60、70、80、90、100），Lv.100 共 12 欄。本層等級範圍內，Lv.38–39 為 4 欄，Lv.40–44 為 5 欄，Lv.45–49 為 6 欄。新增槽放備選招式，須換入對應戰鬥欄才可出手。更換備選同樣受脫戰限制。升級不需配點，讀檔按等級重算，不重複加槽。
2. 依角色與武器類別分記熟練度，體術另計。從起手到收招完成，只要至少一段命中敵怪就結算一次。按命中不同段數 1、2、3 以上分別加 1、2、3，同段掃中多名敵人只算一段。空揮、中斷、木人、決鬥與單純防守不計。初裝門檻為 0，確保有可練習的起手招。尚無初裝的類別須先由訓練場提供零門檻練習招。
3. 初裝自動習得。技能書途徑由帕納雷澤訓練場提供指定招式的教材，閱讀並在木人前完成一次教學預演。任務途徑由城鎮守衛發放突進或防守試課，依招式完成一次穿越標線或成功彈刀並回報。試課可暫用目標招，不寫入配裝。
4. 首次擊敗撞鐘背甲取得 `flag_f024_bellback_defeated` 後，回訓練場開放兩人表列的首領教材，逐招選讀。既有通關紀錄可補領，無須重打或搶最後一擊。
5. 完成來源條件後，技能書、任務、首領三路分別要求熟練度 50、100、300。未達標保留資格，達標時自動登記角色與技能 ID，重複觸發不重發。已學清單不占槽，裝入備選或戰鬥欄才占槽。上述門檻不追溯既有試玩存檔。

## 技能傷害倍率

層主核准：每一招劍技都要明顯高於普攻。倍率 = 逐段傷害 ÷ 同角色普攻四段（亞絲娜五下）平均每下傷害，即 RFC #494 的 `hit_multiplier`。實際傷害再依等級乘 [combat-edge.js](../../docs/demos/floor-024/combat-edge.js) 的倍率，兩邊同乘，倍率不變。

- 單段技：約為普攻平均每下的 2.5 倍以上。層主定的音速衝擊 850 是 2.27 倍，若不計第四段重擊（平均 313）則為 2.7 倍。
- 多段技：每段至少 1.5 倍，合計明顯高於同時間的普攻連段。層主定的水平四方斬前兩段 480 為 1.28 倍，照定值保留。
- 大招：合計高於該角色每一招一般技能。咆哮八度、星屑飛濺同一級距。
- 全塔沒有技能冷卻的上位規則可依，傷害較高的招多 1 至 2 格 `recover`；初裝突進與主力、亞絲娜的一般技能仍守 15 格以內，保持手感俐落。
- 同欄換招時，一次施放扣掉同時間普攻後的淨收益與初裝招相差一成內（亞絲娜各招已有測試），所以耗時長的招合計較高。
- 層主定值：`sonic_leap` 850；`vertical_arc` 600、950；`horizontal_square` 480、480、520、900；`shooting_star` 850；`linear` 1050。其餘依同一原則換算，並讓同欄任一招換上後一分鐘總傷差距在一成內（主力欄因上述兩個定值本身差約 11%，放寬到 12%）。
- RFC #494 建議範圍（`validate_skills.py` 的 dash 1.3–2.0、normal 2.0–3.5、advanced 5.0–8.5）低於本層定值，突進、主力與大招皆超出，須於轉成技能檔時附 `balance_note` 說明。本層尚無 `floors/floor-024/skills/*.md`，檢查器目前不會掃到。
桐人（有紀沿用同一套）：普攻平均每下 375。

| 技能 ID | 欄 | 逐段傷害 | 合計 | 逐段倍率 | 合計倍率 | recover |
| --- | --- | --- | --- | --- | --- | --- |
| `sonic_leap` | dash | 850 | 850 | 2.27 | 2.27 | 15 |
| `vertical_arc` | main | 600、950 | 1550 | 1.60、2.53 | 4.13 | 15 |
| `howling_octave` | burst | 540×7、1090 | 4870 | 1.44×7、2.91 | 12.99 | 36 |
| `horizontal_square` | main | 480、480、520、900 | 2380 | 1.28、1.28、1.39、2.40 | 6.35 | 15 |
| `slant` | main | 1350 | 1350 | 3.60 | 3.60 | 16 |
| `horizontal` | main | 1350 | 1350 | 3.60 | 3.60 | 16 |
| `vertical` | main | 1350 | 1350 | 3.60 | 3.60 | 16 |
| `horizontal_arc` | main | 600、950 | 1550 | 1.60、2.53 | 4.13 | 16 |
| `snake_bite` | main | 600、950 | 1550 | 1.60、2.53 | 4.13 | 16 |
| `sharp_nail` | main | 570、570、740 | 1880 | 1.52、1.52、1.97 | 5.01 | 16 |
| `savage_fulcrum` | main | 570、570、760 | 1900 | 1.52、1.52、2.03 | 5.07 | 16 |
| `rage_spike` | dash | 900 | 900 | 2.40 | 2.40 | 16 |
| `vorpal_strike` | dash | 1100 | 1100 | 2.93 | 2.93 | 20 |
| `lightning_fall` | dash | 1100 | 1100 | 2.93 | 2.93 | 20 |
| `double_circular` | dash | 570、690 | 1260 | 1.52、1.84 | 3.36 | 20 |
| `serration_wave` | main | 1400 | 1400 | 3.73 | 3.73 | 16 |
| `senda` | main | 1350 | 1350 | 3.60 | 3.60 | 15 |
| `suigetsu` | main | 1350 | 1350 | 3.60 | 3.60 | 16 |
| `gengetsu` | main | 1400 | 1400 | 3.73 | 3.73 | 22 |
| `embracer` | main | 1750 | 1750 | 4.67 | 4.67 | 20 |
| `vertical_square` | burst | 980、980、980、1960 | 4900 | 2.61、2.61、2.61、5.23 | 13.07 | 36 |
| `meteor_break` | burst | 610×6、1230 | 4890 | 1.63×6、3.28 | 13.04 | 36 |
| `deadly_sins` | burst | 610×6、1230 | 4890 | 1.63×6、3.28 | 13.04 | 36 |
| `nova_ascension` | burst | 450×9、890 | 4940 | 1.20×9、2.37 | 13.17 | 36 |
| `starburst_stream` | burst | 290×15、870 | 5220 | 0.77×15、2.32 | 13.92 | 36 |
| `the_eclipse` | burst | 220×26、660 | 6380 | 0.59×26、1.76 | 17.01 | 36 |

亞絲娜：普攻平均每下 306。

| 技能 ID | 欄 | 逐段傷害 | 合計 | 逐段倍率 | 合計倍率 | recover |
| --- | --- | --- | --- | --- | --- | --- |
| `shooting_star` | dash | 850 | 850 | 2.78 | 2.78 | 15 |
| `linear` | main | 1050 | 1050 | 3.43 | 3.43 | 15 |
| `star_splash` | burst | 540×7、1620 | 5400 | 1.76×7、5.29 | 17.65 | 36 |
| `flashing_penetrator` | dash | 1250 | 1250 | 4.08 | 4.08 | 15 |
| `streak` | main | 1100 | 1100 | 3.59 | 3.59 | 15 |
| `oblique` | main | 1200 | 1200 | 3.92 | 3.92 | 15 |
| `folium` | main | 1250 | 1250 | 4.08 | 4.08 | 15 |
| `parallel_sting` | main | 560、740 | 1300 | 1.83、2.42 | 4.25 | 15 |
| `diagonal_sting` | main | 580、820 | 1400 | 1.90、2.68 | 4.58 | 15 |
| `triangular` | main | 470、470、560 | 1500 | 1.54、1.54、1.83 | 4.90 | 15 |
| `quadruple_pain` | burst | 900、900、900、1950 | 4650 | 2.94、2.94、2.94、6.37 | 15.20 | 36 |
| `neutron` | burst | 740×4、1660 | 4620 | 2.42×4、5.42 | 15.10 | 36 |
| `starry_tear` | burst | 860×4、1570 | 5010 | 2.81×4、5.13 | 16.37 | 36 |

有紀：普攻四段 260／260／180＋180／480，平均每下 272，76 格一輪（每格 17.9，桐人約 16.0）。

| 技能 ID | 欄 | 逐段傷害 | 合計 | 逐段倍率 | 合計倍率 | recover |
| --- | --- | --- | --- | --- | --- | --- |
| `swallow_turn` | dash | 480、640 | 1120 | 1.76、2.35 | 4.12 | 10 |
| `violet_quartet` | main | 410、410、410、540 | 1770 | 1.51×3、1.99 | 6.51 | 13 |
| `sky_flip` | main | 1000 | 1000 | 3.68 | 3.68 | 11 |
| `mothers_rosario` | burst | 410×10、1700 | 5800 | 1.51×10、6.25 | 21.32 | 36 |

## [RFC #494](https://github.com/waterdolphinkiller/sao-100-floors/issues/494) 欄位對照

以下按提案正文對照，尚待定案。轉換建議為原創補完。

| RFC 欄位 | 現有資料與待辦 |
| --- | --- |
| `skill_id` | 沿用 `id`，另查全塔 snake_case ID 衝突。 |
| `name_zh`、`name_en`、`name_ja` | 中文取 `name`，英文待補。日文僅在原著來源核實後取註記首欄，略過占位符。 |
| `weapon_category` | 逐招對照共用武器清單，須區分單手劍、雙劍、細劍與體術。 |
| `tags` | 依 `dash` 位移、`thrust` 與多段 `hits` 建議標籤，再人工核對。 |
| `required_proficiency` | 現行無逐招門檻，草案採上節數值，限 0–1000。 |
| `combat_spec.frames_60fps` | 依序取 `windup`、`active`、`recover`，秒數由格數除以 60。 |
| `combat_spec.hit_frames_60fps` | 取 `hits` 各段起訖格，確認兩端是否含入。 |
| `combat_spec.hit_multiplier` | `damage` 為逐段傷害，須除以同角色同條件普攻平均傷害，逐段對齊。 |
| `connect` | 預設 false，連段索引 `then` 不直接換算成接技許可。 |
| `source` | own 對應 original，used、kind 待考證後再填 canon 或 original。 |
| `source_ref` | 原著招式需補逐招出處，來源標籤不足以代替引用。 |
| `unique` | 逐招審核獨有資格，角色限定配裝不足以判定。 |
| `floors_usable` | 目前只確認第 24 層 demo，跨層範圍待共用資料確認。 |
| `floor_tuning` | 記本層欄別、冷卻、能量與換裝限制，保留防守參數，待防守範本定案。 |

## 實作缺口與驗收

- 成長與存檔尚缺逐招資格、熟練度、備選槽與升級連動。建議 v2 將 v1 已開欄全部招式保留給兩名角色，維持現有配裝，明確區分新成長檔與舊試玩檔。測試跨角色隔離、升級重讀及 熟練度從 999 增加 3 時封頂於 1000。
- 教材、試課、首領補領與未達門檻提示尚未接入。測試重複交件、先通關後開書、滿槽學習和未習得時禁止正式配裝。
- 補齊來源、武器分類、普攻基準與防守格式，再驗證格秒一致、命中窗與倍率等長。超過 RFC 上位連擊建議的 8 擊者須逐招說明代價或另走獨有技審查。核對賽事換裝封鎖是否接線。
