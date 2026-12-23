---
quest_id: "quest-f058-salt-etched-rubbing"
floor: 58
version: "v0.6"
title_zh: "鹽蝕的銘文拓本與 11:58 的懷錶"
title_en: "The Salt-Etched Rubbing & The 11:58 Pocket Watch"
type: "side_quest_state_machine"
recommended_level: 77 # 原建議區間 76-78（見正文觸發說明與備註）
recommended_level_range: "76-78"
prerequisites:
- "完成基礎線《霧角鐘聲下的護航委託》"
- "潮汐時間窗口：T+38m 至 T+52m（漲潮濃霧期）"
- "地點：西礁柱廊哨站"
world_flags_set:
- "flag_f058_kagami_mizu_rubbing"
- "flag_f058_red_guild_hostile"
- "flag_f058_auctioneer_trust"
- "flag_f058_blade_status"
- "flag_f058_kagami_mizu_loaned"
- "flag_f058_kyle_pocket_watch_returned"
- "cross_floor_hint_next"
world_flags_affected:
- "flag_f058_kagami_mizu_rubbing"
- "flag_f058_red_guild_hostile"
- "flag_f058_auctioneer_trust"
- "flag_f058_blade_status"
- "flag_f058_kagami_mizu_loaned"
- "flag_f058_kyle_pocket_watch_returned"
- "flag_f058_bell_valve_calibrated"
- "cross_floor_hint_next"
curator: "@dominickwan1025"
ai_assisted: true
---

# 📜 支線狀態機劇本：鹽蝕的銘文拓本與 11:58 的懷錶

## 0. 前情提要：《鏡水之夜》拍賣會起承轉合
- **【起】試作名劍現世**：中立商會首席拍賣官維克多・洛朗於《海鹽琉璃圓頂拍賣行》壓軸拍出全服唯一的「第三把試作劍《鏡水》」，其偏移重心劍脊與聖殿微雕銘文引起前線公會瘋狂競標，也吸引了紅名公會暗中埋伏。
- **【承】槌音共鳴誘發大潮**：落槌成交的瞬間，黃銅拍賣槌的金屬聲波與《鏡水》劍脊產生同頻共振，擴散出的次聲波提前引爆了本該晚點才到來的猛烈漲潮，高鹽度湖水漫過白石長橋，濃霧翻湧吞沒拍賣行周邊。
- **【轉】霧中交接與紅名伏擊**：拍賣會被迫提前散場，拍賣得標者攜劍在護衛掩護下沿西礁石橋撤離，卻在 `2.0 公尺` 濃霧與濕滑白石地形中遭紅名公會截擊，雙方陷入混戰。
- **【合】三方抉擇與鐘樓修復**：玩家於此時趕抵西礁柱廊哨站，在「灰隼」凱爾、拍賣官維克多與得標隊伍之間做出不可逆抉擇，並在事後尋回 `11:58` 懷錶與校準鐘樓排水閥門。

## 1. 觸發條件與感官現場（Trigger & Sensory Anchor）
- **建議等級備註**：原建議等級區間 `76–78`（Frontmatter `recommended_level: 77` 為中位整數）。
- **觸發條件**：完成《霧角鐘聲下的護航委託》後，於 90 分鐘潮汐週期的 `T+38m` 至 `T+52m`（漲潮濃霧期）抵達**西礁柱廊哨站**與情報販子「灰隼」凱爾對話。
- **五感現場**：漲潮瞬間，刺鼻的海鹽鐵鏽腥味隨 `2.0 公尺` 高的平流低霧漫過腳踝，濕滑白石地磚產生約 `0.4 公尺` 側滑慣性；遠方中央神殿鐘樓傳來每 15 秒一次的失調減五度低頻共鳴，震得護手金屬微微發麻。

## 2. 三重互斥代價抉擇（Meaningful Choices）

玩家必須在濃霧混戰中從以下三條路線擇一執行（三者互斥，各有不可逆代價）：

### 路線 A｜情報談判（與「灰隼」凱爾交易）
- **行動**：在濃霧中利用鐘樓調音師 **Dominic** 借出的「黃銅共鳴音叉」干擾紅名公會的聽聲辨位，趁亂與拍賣得標者達成「護送撤離換取《鏡水》劍柄拓印」的現場協議。
- **代價**：無法獲得《鏡水》實體，且遭紅名公會標記 72 小時野外追殺。
- **寫入狀態旗標（`world_flags`）**：
  - `flag_f058_kagami_mizu_rubbing: true`
  - `flag_f058_red_guild_hostile: true`
  - `cross_floor_hint_next: "unlocked_steel_beam_coordinates"`

### 路線 B｜生活技介入（鍛造／鑑定專精專屬）
- **行動**：不參與石橋混戰，潛入中央神殿拍賣行後方封存室，消耗 3 份高純度海鹽結晶與蜂蠟，在拍賣官維克多默許的 30 秒交接空檔中「無損拓印」劍柄微雕。
- **代價**：隨身武器耐久工具組全數耗盡，且得標者在石橋混戰中遭紅名公會劫走《鏡水》。
- **寫入狀態旗標（`world_flags`）**：
  - `flag_f058_kagami_mizu_rubbing: true`
  - `flag_f058_auctioneer_trust: 15`
  - `flag_f058_blade_status: "stolen_by_red_guild"`

### 路線 C｜武力突圍（正面迎戰紅名伏擊隊）
- **行動**：配合退潮暗礁卡位硬扛紅名交叉火力，強行殺出重圍保住得標隊伍。
- **代價**：全隊裝備耐久度平均損耗 `35%` 以上，且混戰中劍柄護手遭重擊刮損導致指向高層的銘文部分模糊；但得標者會將《鏡水》的 **72 小時臨時借用權**交給玩家（可帶入「沉沒鏡廳」觸發對鎮守首領《鏡甲無頭騎士》的破水膜與排氣閥共鳴機制）。
- **寫入狀態旗標（`world_flags`）**：
  - `flag_f058_kagami_mizu_rubbing: "damaged"`
  - `flag_f058_kagami_mizu_loaned: true`

## 3. 情感轉折與後設世界連動（11:58 懷錶與鐘樓校準）
- **懷錶事件**：混戰結束後，玩家在被海鹽腐蝕的低窪舊址暗礁邊拾獲一隻**指針停在 `11:58` 的生鏽黃銅懷錶**並交還給凱爾。平日冷酷算計的凱爾在觸碰錶殼刻痕時指尖微顫，低聲道出真相——當年鐘樓排水閥門崩塌、湖水漫過舊屋門檻的那一刻正是 `11:58`，他與擔任聖殿鐘樓學徒的妻子莉亞（Leah）約定在鐘樓下重聚的 12:00 永遠只差兩分鐘。他死守霧邊編織情報網，只為等待她某天穿過濃霧歸來。
  - **寫入旗標**：`flag_f058_kyle_pocket_watch_returned: true`（凱爾永久免除情報手續費，並贈予「安全圈外圍避霧暗礁圖」）。
- **環境與聲景連動（Sensory Hooks）**：
  - 若玩家後續於「沉沒鏡廳」擊破守層 Boss《鏡甲無頭騎士》並以隱藏掉落物《裂開的潮汐校準儀》交由中央鐘樓底座的調音師 **Dominic** 重新焊接校準排水閥門（`flag_f058_bell_valve_calibrated: true`），將即時連動 `environment.yaml` 與 `audio.md`：漲潮平流低霧最高高度由 `2.0 公尺` 永久降至 `1.1 公尺`，且中空神殿石柱恢復為穩定的 **D 大調純五度（D–A）海風和聲**（亦為送往第 060 層《築夢之層・小琉璃的家》的海鹽群青玻璃圓窗提供同頻共鳴基準）。
  
