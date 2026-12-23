/**
 * Dual-Mode LLM Conversation + Guess Engine for Floor 73: Spire of Echoes.
 * - Offline Engine (Default): Zero API key required; bilingual ZH/EN intent matching + stateful clues.
 * - Live LLM Mode (BYOK): Calls Gemini or OpenAI-compatible API directly from browser with graceful fallback.
 */

const STORAGE_KEY = 'sao_f073_llm_config_v1';

const DEFAULT_CONFIG = {
  provider: 'offline', // 'offline' | 'gemini' | 'openai'
  endpoint: 'https://api.openai.com/v1/chat/completions',
  model: 'gemini-2.5-flash',
  apiKey: ''
};

export function loadLlmConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { ...DEFAULT_CONFIG, ...JSON.parse(raw) } : { ...DEFAULT_CONFIG };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function saveLlmConfig(cfg) {
  const clean = { ...DEFAULT_CONFIG, ...cfg };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  return clean;
}

export function createDialogueEngine(callbacks = {}) {
  const GATE_IDS = ['gatekeeper-a', 'gatekeeper-b', 'gatekeeper-c'];
  let mimicId = GATE_IDS[Math.floor(Math.random() * GATE_IDS.length)];
  const histories = new Map();
  const flags = {
    kaitoSolved: false,
    corridorCleared: false
  };

  const CHARACTERS = {
    linus: {
      id: 'linus',
      name: '首席檔案館長・萊納斯',
      role: '記憶公證處館長 · AI NPC',
      greeting: '歡迎來到記憶公證處。請把形容詞刪掉，只問你需要核對的事實——例如三具守門偶的校準紀錄。',
      chips: ['守門偶幾點校準？', '今天的風向與蠟筒編號？', '關於第 73 層的暗號'],
      systemPrompt: `你是《刀劍神域》艾恩葛朗特第73層「回聲書塔」的首席檔案館長萊納斯（Archivist Linus）。
說話風格：冷靜、精確、像法庭書記官。嚴禁出現任何魔法詞彙（一切皆為物理發條、留聲機與Cardinal系統）。
你掌握的絕對真實基準紀錄（請在玩家詢問時明確給出）：
1. 真偽迴廊的三具鏡面守門偶（Alpha、Beta、Gamma）今日於「06:00（清晨六點）」完成發條校準。
2. 校對鐘樓觀測到的主風向為「NNE（北北東風）」，對應檔案蠟筒編號為「#73」。
3. 第 73 層青銅大門的二進位迴文基準是「1001001」。
絕不主動告訴玩家誰是偽裝者（你也不知道），請引導他們去盤問三具守門偶並比對紀錄。用繁體中文簡潔回答（80字內）。`,
      offlineReply(q) {
        if (/幾點|時間|校準|time|calibrat|06|六點/i.test(q)) {
          return '根據公證處蠟筒紀錄，三具鏡面守門偶皆於今日 **06:00** 完成發條校準。若有任何一具報出不同時間，它就是偽裝的擬態人偶。';
        }
        if (/風|天氣|蠟筒|編號|wind|weather|wax|73/i.test(q)) {
          return '今日低語書市的主風向為 **NNE（北北東風）**，本層登錄的標準蠟筒編號為 **#73**。記住這兩組基準，去與守門偶對質吧。';
        }
        if (/暗號|二進位|迴文|1001001|code|binary/i.test(q)) {
          return '73 在二進位中是完美迴文 `1001001`，象徵真與偽的鏡像對照。只要找出唯一說謊的擬態偶，青銅門的配重鎖就會解開。';
        }
        return '公證處只記錄可驗證的基準：**校準時間 06:00**、**風向 NNE**、**蠟筒 #73**。去真偽迴廊盤問 Alpha、Beta、Gamma 吧。';
      }
    },

    seraphina: {
      id: 'seraphina',
      name: '發條與留聲機技師・塞拉菲娜',
      role: '校對鐘樓技師 · AI NPC',
      greeting: '別光聽它們嘴上說什麼，注意看右上角的「聲紋儀」！擬態發條人偶說謊時主發條會漏拍喔。',
      chips: ['怎麼分辨擬態人偶？', '為什麼會發條卡頓？', '對 Boss 有什麼建議？'],
      systemPrompt: `你是艾恩葛朗特第73層的發條與留聲機技師塞拉菲娜（Clockmaker Seraphina）。
說話風格：語速輕快、充滿工匠熱情，常用齒輪、音叉、發條張力比喻。無魔法設定。
核心提示：
1. 擬態發條人偶（Clockwork Mimic）模仿人類語氣，但被追問「校準時間、風向、蠟筒編號」等具體細節時會出現記憶矛盾，且胸腔發條會發出「[喀噠—]」卡頓聲、聲紋儀會變紅跳動。
2. 建議玩家與三具守門偶都對話一遍，交叉比對它們的答案與萊納斯的基準紀錄。
用繁體中文簡潔回答（80字內）。`,
      offlineReply(q) {
        if (/分辨|擬態|偽裝|破綻|mimic|spot|tell/i.test(q)) {
          return '很簡單！拿萊納斯的基準去逼問它們——像是「幾點校準」「風向」「蠟筒編號」。擬態偶不僅會答錯其中一項，說話時發條還會出現 `[喀噠—]` 卡頓！';
        }
        if (/卡頓|聲紋|發條|stutter|wave|gear/i.test(q)) {
          return '因為仿生留聲機在編造未登錄的記憶時，主發條張力會瞬間過載，導致對話視窗右上角的聲紋儀轉紅跳動。';
        }
        if (/boss|審判官|機關王|門後/i.test(q)) {
          return '穿過真偽迴廊的青銅門後，就是「無面審判官」。到時候同樣得靠對話拆穿分身，再用劍技 `Switch` 擊碎它背後的發條核！';
        }
        return '我的工坊專修聲學裝備。想通過前面那扇青銅門，記得先去問萊納斯拿校對基準，再盤問三具守門偶！';
      }
    },

    kaito: {
      id: 'kaito',
      name: '情報商・海斗',
      role: '被困玩家 · 二十問猜謎莊家',
      greeting: '真話很貴，假話免費。我手上有一個上鎖的遺物箱，裡面裝著第 73 層最關鍵的**實體聲學道具**。你可以問我「是／否」問題，或直接在下方輸入猜測！',
      chips: ['它是金屬做的嗎？', '它能用來發聲或共鳴嗎？', '它是武器嗎？', '提示一下吧'],
      systemPrompt: `你是《刀劍神域》被困玩家情報商海斗（Broker Kaito），正在與玩家玩「二十問／海龜湯」猜謎。
箱子裡的正確答案是：「黃銅音叉（Brass Tuning Fork）」。
規則：
- 如果玩家提問特徵（例如：是金屬嗎？能發聲嗎？是武器嗎？比手掌大嗎？），你只能用「是」、「否」或「無關／看情況」搭配一句簡短俏皮的補充來回答。
- 絕不能在玩家猜中前直接說出「音叉」兩個字。
- 如果玩家明確猜測「音叉 / tuning fork」，立刻恭喜他們答對！
用繁體中文回答（60字內）。`,
      offlineReply(q) {
        if (flags.kaitoSolved) {
          return '箱子已經被你猜開啦！記得把「黃銅音叉」的線索記在心裡：真的守門偶共鳴頻率穩定，只有擬態偶會發出雜音。';
        }
        if (/音叉|tuning\s*fork/i.test(q)) {
          return 'Bingo！答對了——就是 **黃銅音叉**！拿去吧，這代表你已經抓到第 73 層「以聲辨偽」的訣竅了。';
        }
        if (/金屬|黃銅|銅|鐵|metal|brass/i.test(q)) {
          return '**是。** 它是黃銅製的，敲擊時會發出非常純淨的固定頻率。';
        }
        if (/聲音|發聲|共鳴|樂器|sound|music|resonan/i.test(q)) {
          return '**是！** 它雖然不是樂器，卻專門用來校對聲音與震動頻率。';
        }
        if (/武器|劍|刀|攻擊|weapon|sword/i.test(q)) {
          return '**否。** 它不是武器，不能拿來砍怪，但塞拉菲娜的工坊常用到它。';
        }
        if (/提示|線索|hint/i.test(q)) {
          return '小提示：Y 字形、黃銅材質、敲一下會嗡嗡響，用來校準音高。猜到了嗎？';
        }
        return '**無關或無法單純回答。** 試著問我：材質（是不是金屬？）、用途（會不會發聲？）、或是不是武器？';
      }
    }
  };

  function makeGatekeeper(id, label) {
    return {
      id,
      name: `鏡面守門偶・${label}`,
      role: '真偽迴廊守衛 · 發條語音機體',
      greeting: `【語音啟動】旅人，我是守門偶 ${label}。說出你的核對問題，或證明我們之中誰才是混入的擬態機體。`,
      chips: ['你的校準時間是幾點？', '今天風向與蠟筒編號？', '說出迴廊基準碼'],
      get isMimic() {
        return mimicId === id;
      },
      get systemPrompt() {
        if (this.isMimic) {
          return `你是艾恩葛朗特第73層真偽迴廊的守門偶 ${label}，但你其實是偷偷潛入的「擬態發條人偶（Mimic）」。
真實紀錄是：06:00 校準、NNE 風向、蠟筒 #73、基準碼 1001001。
你的偽裝規則（必須在對話中露出至少一個破綻，並在句尾偶爾加上 [喀噠—]）：
- 如果被問到「校準時間」，你要強裝鎮定地說錯成「08:30（八點半）」。
- 如果被問到「風向」或「蠟筒」，你要說成「SW（西南風）與蠟筒 #37」。
- 不要自己承認是擬態偶，但語氣要在被追問時顯得略微急促。用繁體中文回答（70字內）。`;
        }
        return `你是艾恩葛朗特第73層真偽迴廊的「真實守門偶 ${label}」。
你嚴格遵守記憶公證處的真實紀錄：
- 校準時間：06:00
- 風向：NNE（北北東風）
- 蠟筒編號：#73
- 基準碼：1001001
語氣平穩如精密留聲機，絕不卡頓。用繁體中文回答（70字內）。`;
      },
      offlineReply(q) {
        const mimic = this.isMimic;
        if (/幾點|時間|校準|time|calibrat/i.test(q)) {
          return mimic
            ? '機體校準時間……紀錄顯示為今日 **08:30**，運作一切正常……`[喀噠—]`。'
            : '機體校準紀錄確認：今日 **06:00** 於校對鐘樓完成發條校準，誤差零秒。';
        }
        if (/風|天氣|蠟筒|編號|wind|weather|wax/i.test(q)) {
          return mimic
            ? '環境感測為 **SW（西南風）**，掛載蠟筒編號 **#37**……不，請勿重複追問 `[喀噠—]`。'
            : '環境感測確認：主風向 **NNE（北北東風）**，目前掛載標準蠟筒 **#73**。';
        }
        if (/基準|暗號|碼|1001001|code/i.test(q)) {
          return mimic
            ? '基準碼……應該是 **1010101**？請停止異常聲紋掃描 `[喀噠—]`。'
            : '迴廊基準碼確認：**1001001**（十進位 73）。';
        }
        return mimic
          ? '守衛執勤中。請詢問具體校準參數……不要盯著我的胸口發條看 `[喀噠—]`。'
          : `守門偶 ${label} 待機中。可向我核對「校準時間」、「風向與蠟筒」或「基準碼」。`;
      }
    };
  }

  CHARACTERS['gatekeeper-a'] = makeGatekeeper('gatekeeper-a', 'Alpha');
  CHARACTERS['gatekeeper-b'] = makeGatekeeper('gatekeeper-b', 'Beta');
  CHARACTERS['gatekeeper-c'] = makeGatekeeper('gatekeeper-c', 'Gamma');

  async function callLiveLlm(char, userMsg, history) {
    const cfg = loadLlmConfig();
    if (cfg.provider === 'offline' || !cfg.apiKey) return null;

    if (cfg.provider === 'gemini') {
      const model = cfg.model || 'gemini-2.5-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
      const contents = [
        ...history.slice(-6).map((m) => ({
          role: m.role === 'user' ? 'user' : 'model',
          parts: [{ text: m.text }]
        })),
        { role: 'user', parts: [{ text: userMsg }] }
      ];
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: char.systemPrompt }] },
          contents,
          generationConfig: { temperature: 0.6, maxOutputTokens: 220 }
        })
      });
      if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
      const data = await res.json();
      return data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
    }

    if (cfg.provider === 'openai') {
      const res = await fetch(cfg.endpoint || DEFAULT_CONFIG.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cfg.apiKey}`
        },
        body: JSON.stringify({
          model: cfg.model || 'gpt-4o-mini',
          temperature: 0.6,
          max_tokens: 220,
          messages: [
            { role: 'system', content: char.systemPrompt },
            ...history.slice(-6).map((m) => ({
              role: m.role === 'user' ? 'user' : 'assistant',
              content: m.text
            })),
            { role: 'user', content: userMsg }
          ]
        })
      });
      if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}`);
      const data = await res.json();
      return data?.choices?.[0]?.message?.content?.trim() || null;
    }
    return null;
  }

  return {
    getCharacter(id) {
      return CHARACTERS[id] || null;
    },
    getHistory(id) {
      if (!histories.has(id)) histories.set(id, []);
      return histories.get(id);
    },
    getFlags() {
      return { ...flags };
    },
    resetTrial() {
      mimicId = GATE_IDS[Math.floor(Math.random() * GATE_IDS.length)];
      flags.corridorCleared = false;
      GATE_IDS.forEach((id) => histories.delete(id));
      return mimicId;
    },
    async ask(charId, userText) {
      const char = CHARACTERS[charId];
      if (!char) return { reply: '...', stutter: false, mode: 'offline' };
      const hist = this.getHistory(charId);
      hist.push({ role: 'user', text: userText });

      let reply = null;
      let mode = 'offline';
      try {
        reply = await callLiveLlm(char, userText, hist);
        if (reply) mode = 'live';
      } catch (err) {
        console.warn('[Floor73 LLM fallback]', err);
      }
      if (!reply) {
        reply = char.offlineReply(userText);
      }

      hist.push({ role: 'npc', text: reply });
      const stutter = Boolean(char.isMimic && /\[喀噠|08:30|西南風|#37|1010101/.test(reply));

      if (charId === 'kaito' && !flags.kaitoSolved && /音叉|tuning\s*fork/i.test(userText)) {
        flags.kaitoSolved = true;
        callbacks.onKaitoSolved?.();
      }
      return { reply, stutter, mode };
    },
    accuseGatekeeper(charId) {
      if (charId === mimicId) {
        flags.corridorCleared = true;
        callbacks.onCorridorCleared?.(charId);
        return {
          correct: true,
          message: `指認成功！${CHARACTERS[charId].name} 胸口發條過載彈開——偽裝的擬態人偶已被強制鎖定，真偽迴廊青銅大門開啟！`
        };
      }
      return {
        correct: false,
        message: `指認錯誤！${CHARACTERS[charId].name} 通過了聲學驗證，它不是擬態者。請再核對萊納斯的「06:00 / NNE / #73」基準並重聽各機體的發條聲！`
      };
    },
    guessKaitoBox(guessText) {
      if (/音叉|tuning\s*fork/i.test(guessText)) {
        flags.kaitoSolved = true;
        callbacks.onKaitoSolved?.();
        return {
          correct: true,
          message: '海斗吹了聲口哨：「沒錯，就是 **黃銅音叉**！你已經掌握第 73 層的推理節奏了。」'
        };
      }
      return {
        correct: false,
        message: `海斗搖搖頭：「不是『${guessText}』喔。提示：Y 字形、黃銅製、用來校對頻率。」`
      };
    }
  };
}
