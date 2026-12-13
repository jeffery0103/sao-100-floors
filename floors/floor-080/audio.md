---
floor: 80
audio_pack_id: "audio-floor-080"
composer_or_curator: "@jeffery0103"
license: "CC-BY-SA-4.0"
ai_assisted: true
human_curator: "@jeffery0103"
---

# 🎵 第 80 層音樂與聲景規格（Floor 80 Audio Spec）

> 本檔案定義第 80 層原創配樂與聲景的風格藍圖。嚴禁官方 OST 或未授權音檔；歡迎提交原創 MIDI / OGG 連結或改進編曲。本層的聲音靈魂是**「極寒寂靜 × 鋼鐵共振 × 暖爐微光」**：平流層的空曠感要靠留白與冷峻低頻撐起來，只有在走進餘燼亭暖爐旁時，音樂才真正帶回人的溫度。

---

## 1. 主城主題曲《雲上餘燼》（Helios Outpost — Hearth Above the Clouds）
- **情緒關鍵詞**：高空孤寂中的溫暖歇腳處、重逢與喘息、鐵與木炭的氣息
- **BPM / 拍號 / 調性**：84 BPM · 3/4 拍 · D 大調（帶微妙 B 小調轉折）
- **核心配器**：獨奏大提琴溫暖長音、原聲尼龍吉他分解和弦、微弱的手風琴持續音；背景層混入防風門外遙遠的低風聲與室內鑄鐵暖爐的木炭噼啪聲
- **動態變奏**：玩家離開「餘燼亭」防風門踏上「星穹觀測懸橋」時，吉他與手風琴在 2 秒內淡出，只留下獨奏大提琴的單音延留與驟然放大的平流層冷風聲——完整烘托「雲上第一眼」的靜默震撼。
- **結構與循環點（Loop）**：0:00–1:47.1（完整 50 小節無縫循環）
- **AI / 編曲參考 Prompt**：`Intimate high-altitude outpost town theme, warm solo cello melody, soft nylon acoustic guitar arpeggios, subtle accordion pad, faint crackling iron stove fire indoors contrasting with distant stratospheric wind outside, peaceful yet bittersweet, 84 BPM, 3/4 time, D major, seamless loop`

---

## 2. 野外與外殼棧道氛圍《八十層的鋼骨》（Outer Truss Walkway）
- **情緒關鍵詞**：渺小、清冽、暴露在星穹與巨型鋼鐵結構之間的敬畏感
- **BPM / 拍號 / 調性**：76 BPM · 4/4 拍 · F# 小調
- **核心配器**：極簡冷色調鋼琴高音點綴、低音大提琴 52 Hz 模擬鋼樑共振的長弓泛音、金屬風鈴般的鐵片敲擊；無鼓組
- **動態變奏**：陣風升至 24 m/s 以上時，音樂自動套用低通濾波退居幕後，讓外殼鋼索升高半音的金屬嗡鳴清晰浮現作為 1.0 秒前兆；若世界旗標 `flag_f080_brazier_network_lit` 已啟用，經過暖爐台時會柔和淡入一小段木吉他動機。
- **AI / 編曲參考 Prompt**：`Minimalist high-altitude industrial-fantasy exploration ambience, sparse cold high-register piano notes, deep 52Hz bowed contrabass steel girder resonance, howling stratospheric wind, vast clear sky above cloud sea, no drums, loopable, 76 BPM, F# minor`

---

## 3. 迷宮氛圍《齒輪風道節拍》（Gearwork Wind-Tunnel Core）
- **情緒關鍵詞**：精密機械的壓迫感、20 秒一輪的呼吸節律、等待時機的屏息
- **BPM / 拍號 / 調性**：90 BPM · 4/4 拍 · C 小調（每 30 拍 = 20 秒，精準對齊風道換向週期！）
- **核心配器**：低沉金屬棘輪與配重鏈條的規律節奏、低音銅管斷奏、模擬高壓氣體洩放的白噪音掃頻、大提琴十六分音符緊湊低音線
- **結構與循環點（Loop）**：0:00–1:20（完整涵蓋 4 次風道換向週期）
- **AI / 編曲參考 Prompt**：`Mechanical clockwork wind-tunnel dungeon ambience, rhythmic iron gear ticks and counterweight chain clanks locked to a 20-second pressure cycle, tense cello ostinato, brass stabs, pressurized air hisses, metallic cavern reverb, no magic chimes, 90 BPM, C minor, seamless loop`

---

## 4. 守層 Boss 戰《蒼穹鋼翼・阿爾泰爾》（Altair, the Stratos Truss Warden）
- **Phase 1（破雲外甲板）**：128 BPM · E 小調。厚重定音鼓與鐵砧打擊撐出數十噸鋼鐵巨像的壓迫感，搭配高張力小提琴切分弦樂；當 Boss 張翼截風前 1.4 秒，全曲低頻驟降、只剩高空強風抽氣聲，讓玩家能直覺抓緊錨環。
- **Phase 2（齒輪風道中樞）**：轉 132 BPM · 4/4 拍 · D 小調（每 20 秒 = 完整 11 小節，精準對齊風道換向週期），加入機械棘輪拍點與銅管齊奏；成功拉下雙側配重煞車拉桿卡死飛輪的 6 秒內，打擊組瞬間退場、高音弦樂拉出昂揚英雄主題，明確提示全團 Switch 總攻！
- **Phase 3（破頂星穹桁架）**：加速至 148 BPM 並轉 F# 小調（呼應野外鋼骨主題的升華變奏）。加入緊湊的 4 拍重音呼應「星鋼四連突刺」的 4 坦輪替節奏；終末配重墜落前 1.6 秒全曲收束為單一高頻金屬震音與急促呼吸般的風聲，墜地瞬間重鼓炸響。
- **AI / 編曲參考 Prompt**：`Epic mechanical colossus boss battle above the clouds, heavy anvil percussion and timpani, urgent slicing string ostinato, brass fanfares, rhythmic gearwork clanks, sudden wind-vacuum silence before heavy sweeps, heroic string surge during stagger windows, no sci-fi synths, no magic choir, 128 to 148 BPM, E minor to F# minor`
