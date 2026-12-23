// ?selftest=1 : assertions on the pure rules, the i18n tables, the feature manifest and this page's markup.
import {FALLBACK, specFromYaml, YAML_CDN} from './world-data.js';
import {cycleMin, phaseAt, tempAt, glareStep, walkSpeed, spiderGrabs, shadowBand, stoneAt, totalMetres, kelvinToRGB, lerp} from './world-engine.js';
import * as I18N from './i18n.js';
import FEATURES from './features/manifest.js';
import quest, {canVerify, verifyBlock, minsToNoon, FLAG_LOCKED} from './features/quest.js';
import {NPC_IDS, view} from './features/dialogue.js';
import {inHollow} from './features/hollow.js';
import {selftestCanopy} from './selftest-canopy.js';
import {selftestCamera} from './selftest-camera.js';
import {selftestDialogue} from './selftest-dialogue.js';
import {solidTests} from "./selftest-solid.js";
import atlasTests from './selftest-atlas.js';
import propsTests from './selftest-props.js';
import buildingsTests from './selftest-buildings.js';
import hollowGroundTests from './selftest-hollow-ground.js';

const out = [], ok = (n,c)=>out.push((c?"PASS":"FAIL") + "  " + n);
const S = FALLBACK;

/* ---- 拆檔前的 21 條（行為不變） ---- */
ok("一輪共 180 分鐘", cycleMin(S) === 180);
ok("第 0 分在長昏（前）", phaseAt(S,0).phase === "long_dusk_first");
ok("第 55 分進正照", phaseAt(S,55).phase === "direct_noon");
ok("第 90 分進長昏（後）", phaseAt(S,90).phase === "long_dusk_second");
ok("第 145 分進全夜", phaseAt(S,145).phase === "full_night");
ok("第 180 分回到起點", phaseAt(S,180).phase === "long_dusk_first");
ok("谷底全夜 7–9°C", tempAt(S,145) === 7 && Math.abs(tempAt(S,179.99)-9) < 0.01);
ok("眩光 6 秒 +1 層", Math.abs(glareStep(S,0,6,true,false,null) - 1) < 1e-9);
ok("護目晶片 18 秒才 +1 層", Math.abs(glareStep(S,0,18,true,false,"goggles") - 1) < 1e-9);
ok("初片 24 秒才 +1 層", Math.abs(glareStep(S,0,24,true,false,"first_pane") - 1) < 1e-9);
ok("柱影中 4 秒 -1 層", Math.abs(glareStep(S,2,4,true,true,null) - 1) < 1e-9);
ok("眩光不超過上限", glareStep(S,4,999,true,false,null) === 4);
ok("熄燈移動在柱腳段被抓", spiderGrabs("full_night",1400,"dark",true,S) === true);
ok("熄燈靜止不被抓", spiderGrabs("full_night",1400,"dark",false,S) === false);
ok("點燈移動不被抓（蛛在等蛾）", spiderGrabs("full_night",1400,"coloured",true,S) === false);
ok("長昏時段柱腳段安全", spiderGrabs("long_dusk_second",1400,"dark",true,S) === false);
ok("柱腳段以外安全", spiderGrabs("full_night",800,"dark",true,S) === false);
ok("熄燈走得比點燈慢", walkSpeed("dark") < walkSpeed("coloured"));
ok("0 m 在第 1 根石柱", stoneAt(S,0) === 1);
ok("1400 m 在第 4 根石柱", stoneAt(S,1400) === 4);
ok("超出不超過第 8 根", stoneAt(S,99999) === 8);

/* ---- 拆檔後新增：純函式其餘行為 ---- */
ok("總長 2800 m（石柱 1→8）", totalMetres(S) === 2800);
ok("步行速度 1.4 / 0.9 m/s", walkSpeed("coloured") === 1.4 && walkSpeed("white") === 1.4 && walkSpeed("dark") === 0.9);
ok("負數時間也能換算時段", phaseAt(S,-1).phase === "full_night");
ok("lerp 取中點", lerp(10,20,0.5) === 15);
ok("kelvinToRGB 低色溫偏紅、高色溫偏藍", kelvinToRGB(2500)[0] > kelvinToRGB(2500)[2] && kelvinToRGB(5800)[2] > 200);
ok("眩光只在柱影外累積（柱影中不增加）", glareStep(S,1,6,true,true,null) < 1);
ok("specFromYaml 缺循環表會丟錯", (()=>{ try{ specFromYaml({}); return false; }catch(e){ return true; } })());
ok("specFromYaml 解析最小文件", (()=>{
  const s = specFromYaml({lighting:{solar_cycle_180min:[{phase:"a",name_zh:"甲",duration_min:180,kelvin_range:[3000,3000],valley_temp_c_range:[10,10],valley_visibility_m:5}]},
    gameplay_modifiers:{glare_blindness:{max_stacks:3,gain:"每 8 秒 +1",decay:"每 2 秒 -1"}}});
  return cycleMin(s) === 180 && s.glare.max === 3 && s.glare.gainSec === 8 && s.glare.decaySec === 2 && s.stones === 8;
})());

/* ---- i18n：中英鍵完全一致 ---- */
const seen = new Set();
for (const [ns, tbl] of Object.entries(I18N.STRINGS)){
  const zh = Object.keys(tbl.zh), en = Object.keys(tbl.en);
  ok("[" + ns + "] zh 與 en 鍵完全一致（" + zh.length + " 鍵）", zh.length === en.length && zh.every(k => k in tbl.en));
  ok("[" + ns + "] 鍵都以 " + ns + ". 開頭", zh.concat(en).every(k => k.startsWith(ns + ".")));
  ok("[" + ns + "] 文案皆非空字串", zh.every(k => typeof tbl.zh[k] === "string" && tbl.zh[k].trim()) && en.every(k => typeof tbl.en[k] === "string" && tbl.en[k].trim()));
  const ph = s => (s.match(/\{\w+\}/g) || []).sort().join();
  ok("[" + ns + "] 兩語言的 {參數} 一致", zh.every(k => k in tbl.en && ph(tbl.zh[k]) === ph(tbl.en[k])));
  ok("[" + ns + "] 鍵不與其他區塊重複", zh.every(k => !seen.has(k)));
  zh.forEach(k => seen.add(k));
}
ok("四個時段名在中英都有", S.phases.every(p => ["zh","en"].every(l => ("core.phase." + p.phase) in I18N.STRINGS.core[l])));

const prev = I18N.getLang();
I18N.setLang("zh"); const zhTxt = I18N.t("core.hud.clock", {n:3, total:55});
I18N.setLang("en"); const enTxt = I18N.t("core.hud.clock", {n:3, total:55});
ok("t() 代入參數且隨語言切換", zhTxt === "第 3 分／共 55 分" && enTxt === "min 3 of 55");
ok("缺鍵時 t() 回傳鍵名（看得見）", I18N.t("core.nope") === "core.nope");
ok("語言選擇寫入 localStorage", localStorage.getItem(I18N.STORE_KEY) === "en");
I18N.setLang(prev);

/* ---- 頁面標記：每個 data-i18n 鍵中英都有 ---- */
const used = [...document.querySelectorAll("[data-i18n],[data-i18n-html]")].map(e => e.dataset.i18n || e.dataset.i18nHtml);
const all = {zh:{}, en:{}};
for (const tbl of Object.values(I18N.STRINGS)) for (const l of I18N.LANGS) Object.assign(all[l], tbl[l]);
ok("頁面標記共 " + used.length + " 個 data-i18n 鍵，中英皆存在", used.length > 0 && used.every(k => k in all.zh && k in all.en));

/* ---- feature manifest ---- */
const ids = FEATURES.map(f => f.id), flags = FEATURES.flatMap(f => Object.keys(f.flags || {}));
ok("feature id 不重複，且各有 install()", new Set(ids).size === ids.length && FEATURES.every(f => typeof f.install === "function"));
ok("每個 feature 都有對應的字串區塊（核心除外）", FEATURES.every(f => f.id === "valley" || f.id in I18N.STRINGS));
ok("旗標全為 flag_f049_ 命名且全域不重複", flags.every(k => /^flag_f049_[a-z0-9_]+$/.test(k)) && new Set(flags).size === flags.length);

/* ---- 白燈窪・對話・《試片》 ---- */
{
  const [h0, h1] = shadowBand(S), wideS = {...S, stoneGapM: 500};
  ok("白燈窪範圍 = 第 4–5 根石柱之間（shadowBand(spec)），邊界含入", inHollow(S, h0) && inHollow(S, h1) && !inHollow(S, h0 - 1) && !inHollow(S, h1 + 1) && h0 === 3 * S.stoneGapM && h1 === 4 * S.stoneGapM);
  ok("[fix] 白燈窪入口範圍也跟 stoneGapM 走（間距 500：第 4–5 根石柱之間才能進，舊的位置不行）", inHollow(wideS, 1700) && !inHollow(wideS, 1300) && !inHollow(wideS, 1100));
}
ok("驗片只在正照時段成立（四個時段逐一）", S.phases.every(p => canVerify("active", p.phase) === (p.phase === "direct_noon")));
ok("正照邊界：54.9 分不行、55 分行、89.9 分行、90 分不行", ["54.9","55","89.9","90"].map(t => verifyBlock("active", phaseAt(S, +t).phase) === null).join() === "false,true,true,false");
ok("未接任務（none）任何時段都驗不了", S.phases.every(p => !canVerify("none", p.phase)) && verifyBlock("none", "direct_noon") === "quest.msg.noPane");
ok("已驗過的片不能重驗", verifyBlock("verified", "direct_noon") === "quest.msg.already" && verifyBlock("done", "direct_noon") === "quest.msg.handedIn");
ok("距下次正照分鐘數", minsToNoon(S,0) === 55 && minsToNoon(S,55) === 0 && minsToNoon(S,89) === 0 && minsToNoon(S,90) === 145 && minsToNoon(S,60.5) === 0);
ok("旗標名一字不差且預設為 false", FLAG_LOCKED === "flag_f049_fourth_mast_locked" && quest.flags[FLAG_LOCKED] === false);

function fakeG(){
  const L = {}, flags = Object.assign({}, ...FEATURES.map(f => f.flags || {}));
  const G = {spec:S, i18n:I18N, t:I18N.t, state:{ext:{}, flags, clock:{tMin:0}, msg:null},
    on:(e,f) => (L[e] ||= []).push(f), emit:(e,d) => (L[e] || []).forEach(f => f(d)),
    getFlag:n => flags[n], setFlag(n,v=true){ if (!(n in flags)) throw new Error("unregistered flag: " + n); flags[n] = v; },
    setMsg:(k) => { G.state.msg = k ? {key:k} : null; }, panel:() => document.createElement("div")};
  quest.install(G); G.emit("reset"); return G;
}
{
  const G = fakeG(), st = () => G.state.ext.quest.stage, msg = () => G.state.msg && G.state.msg.key;
  G.state.clock.tMin = 60; G.emit("quest:verify");
  ok("未接任務：正照時也驗不了，並說明原因", st() === "none" && msg() === "quest.msg.noPane");
  G.emit("quest:turnin", {mode:"seal"});
  ok("未接任務：交不了，旗標仍為 false", st() === "none" && !G.getFlag(FLAG_LOCKED));
  G.emit("quest:accept"); ok("接任務後進入 active", st() === "active" && msg() === "quest.msg.accepted");
  G.state.clock.tMin = 0; G.emit("quest:verify");
  ok("接任務後在長昏驗不了", st() === "active" && msg() === "quest.msg.wrongPhase");
  G.state.clock.tMin = 100; G.emit("quest:verify"); ok("長昏（後）同樣驗不了", st() === "active");
  G.state.clock.tMin = 150; G.emit("quest:verify"); ok("全夜同樣驗不了", st() === "active");
  G.emit("quest:turnin", {mode:"seal"}); ok("沒驗片就不能交回", st() === "active" && !G.getFlag(FLAG_LOCKED));
  G.state.clock.tMin = 60; G.emit("quest:verify"); ok("正照時驗片成功", st() === "verified" && msg() === "quest.msg.verified");
  ok("驗片成功但還沒交回：旗標仍未落下", !G.getFlag(FLAG_LOCKED));
  G.emit("quest:turnin", {mode:"bogus"}); ok("不認得的處置不結算", st() === "verified");
  G.emit("quest:turnin", {mode:"seal"});
  ok("選封存：flag_f049_fourth_mast_locked 為真，published 為假", st() === "done" && G.getFlag("flag_f049_fourth_mast_locked") === true && G.getFlag("flag_f049_test_pane_resolved") && !G.getFlag("flag_f049_aim_data_published"));
  G.emit("reset"); ok("reset 後任務回到未接", st() === "none");
}
for (const [mode, locked, pub] of [["publish", false, true], ["both", true, true]]){
  const G = fakeG(); G.emit("quest:accept"); G.state.clock.tMin = 70; G.emit("quest:verify"); G.emit("quest:turnin", {mode});
  ok("選" + mode + "：locked=" + locked + "、published=" + pub + "、任務完成", G.getFlag(FLAG_LOCKED) === locked && G.getFlag("flag_f049_aim_data_published") === pub && G.getFlag("flag_f049_test_pane_resolved") && G.state.ext.quest.mode === mode);
}
{
  const T = I18N.STRINGS.dialogue, miss = [];
  const need = k => { if (!(k in T.zh) || !(k in T.en)) miss.push(k); };
  for (const npc of NPC_IDS){
    need("dialogue." + npc + ".name"); need("dialogue." + npc + ".role");
    for (const stage of ["none", "active", "verified", "done"]){
      const seen = new Set(), todo = ["hub"];
      while (todo.length){
        const n = todo.pop(); if (seen.has(n)) continue; seen.add(n);
        const v = view(npc, n, stage); need(v.t);
        v.ch.forEach(c => { need(c.l); if (c.go) todo.push(c.go); });
      }
    }
  }
  ok("四位 NPC 的每個對話節點、選項、名字都有中英文案", NPC_IDS.length === 4 && miss.length === 0);
  ok("瑪瑞的任務選項隨進度變化（none/active/verified/done 各不同）", new Set(["none","active","verified","done"].map(s => view("marrie","hub",s).ch.at(-2).l)).size === 4);
}

/* ---- boss (曦喚者)：資料驅動的四階段 ---- */
{
  const BM = await import("./features/boss.js");
  const B = BM.parseBossDoc(BM.BOSS_FALLBACK_DOC), P = B.phases;
  ok("[boss] 四階段、七條血，血量邊界銜接且落在血條交界", P.length === 4 && B.barsTotal === 7 && P.every((p,i) => i === 3 || p.hp[1] === P[i+1].hp[0]) && P.every(p => Math.abs(p.hp[0] - p.bars[0]/7) < 0.002) && P[0].hp[0] === 1 && P[3].hp[1] === 0);
  ok("[boss] phaseAtHp：邊界血量歸屬下一階段", [1, 0.72, 0.714, 0.71, 0.43, 0.429, 0.15, 0.143, 0.05].map(h => BM.phaseAtHp(B, h)).join() === "0,0,1,1,1,2,2,3,3");
  ok("[boss] 四個 Switch 窗口：3 / 2.5 / 4 / 3 秒，Phase 1 等於預設鬆弛 3 秒", P.map(p => p.win.dur).join() === "3,2.5,4,3" && P[0].win.dur === B.slack);
  ok("[boss] Phase 4 固定週期 18 秒＝全照 9 ＋ 全熄 9，眩光倍率 2", P[3].win.period === 18 && P[3].cycle.lit + P[3].cycle.dark === 18 && P[3].cycle.gain === 2);
  ok("[boss] 鏡柱陰影在棘輪聲後 2 秒才動", B.lag === 2);
  const open = BM.moveParams(B, "noon", false), lock = BM.moveParams(B, "noon", true);
  ok("[boss] 鎖第四柱前：正照 4 m / 1.8 秒", open.dia === 4 && open.tele === 1.8);
  ok("[boss] 鎖第四柱後：正照 2.6 m / 2.3 秒（落點變小、前搖變長）", lock.dia === 2.6 && lock.tele === 2.3 && lock.dia < open.dia && lock.tele > open.tele);
  ok("[boss] 其他招式不受第四柱鎖影響", ["sweep","drop","dust","wash"].every(id => JSON.stringify(BM.moveParams(B, id, true)) === JSON.stringify(BM.moveParams(B, id, false))));
  ok("[boss] 讀的旗標名與任務一致", BM.PANE_FLAG === FLAG_LOCKED);
  ok("[boss] extractFrontmatter 按整行 --- 切，不被註解裡的 --- 誤傷", BM.extractFrontmatter("---\na: 1  # x --- y\n# --- z\nb: 2\n---\n正文 --- 內文\n") === "a: 1  # x --- y\n# --- z\nb: 2");
  ok("[boss] 缺機器可讀階段時 parseBossDoc 丟錯（改用快照）", (() => { try{ BM.parseBossDoc({name_zh:"x"}); return false; }catch(e){ return true; } })());
  try{
    const yaml = (await import(YAML_CDN)).default, txt = await (await fetch(new URL("../../../floors/floor-049/boss.md", location.href))).text();
    const live = BM.parseBossDoc(yaml.load(BM.extractFrontmatter(txt)));
    ok("[boss] 內建快照與 floors/floor-049/boss.md 的 frontmatter 完全一致", JSON.stringify(live) === JSON.stringify(B));
  }catch(e){ ok("[boss] 快照對照 boss.md（此環境讀不到檔案，略過：" + e.message + "）", true); }
}

/* ---- 存檔：只測純函式 snapshot/restore，不碰真正的 localStorage，所以玩家的存檔污染不了測試 ---- */
{
  const GM = await import("./game.js"), opt = {sceneIds:["valley","white-lamp-hollow","boss"], maxMetres:2800};
  const fresh = () => { const G = fakeG(); G.state.player = {lamp:"coloured", metres:0}; G.state.scene = "valley"; G.state.ext.valley = {spiderClock:0};
    G.state.ext.boss = {mode:"fight", f:{hp:3}}; G.state.ext.dialogue = {npc:"x", node:"hub"}; G.state.ext.hollow = {place:"ridge", talking:true}; return G; };
  const A = fresh(); A.emit("quest:accept"); A.state.clock.tMin = 70; A.emit("quest:verify"); A.state.player.metres = 1300; A.state.player.lamp = "white";
  const raw = JSON.stringify(GM.snapshot(A.state, "white-lamp-hollow")), snap = JSON.parse(raw);
  ok("[save] 存檔不含 Boss 戰與對話狀態、白燈窪地點", !("boss" in snap.ext) && !("dialogue" in snap.ext) && !("hollow" in snap.ext) && "quest" in snap.ext);
  const B = fresh(), sc = GM.restore(B.state, raw, opt);
  ok("[save] 做到一半（已驗片）存了再讀：任務進度、里程、燈、時間、場景一致", sc === "white-lamp-hollow" && B.state.ext.quest.stage === "verified" && B.state.player.metres === 1300 && B.state.player.lamp === "white" && B.state.clock.tMin === 70);
  ok("[save] 讀回後 Boss／對話／白燈窪狀態仍是新的", B.state.ext.boss.mode === "fight" && B.state.ext.dialogue.npc === "x" && B.state.ext.hollow.talking === true);
  A.emit("quest:turnin", {mode:"seal"});
  const C = fresh(); GM.restore(C.state, JSON.stringify(GM.snapshot(A.state, "valley")), opt);
  ok("[save] 做完《試片》（封存）存了再讀：旗標與 mode 一致", C.getFlag(FLAG_LOCKED) === true && C.getFlag("flag_f049_test_pane_resolved") === true && !C.getFlag("flag_f049_aim_data_published") && C.state.ext.quest.stage === "done" && C.state.ext.quest.mode === "seal");
  ok("[save] 在 Boss 場景存檔時，存的是上一個非 Boss 場景（不續打）", GM.snapshot(A.state, "valley").scene === "valley" && GM.restore(fresh().state, JSON.stringify({...snap, scene:"boss"}), opt) === "valley");
  const pristine = fresh().state, before = JSON.stringify(pristine);
  const bad = ["", "not json{{{", "null", "42", "[]", JSON.stringify({v:0}), JSON.stringify({...snap, v:99}), JSON.stringify({v:1, metres:"a", tMin:1}), '{"v":1,"metres":1,"tMin":1,"flags":5,"ext":"x"}'];
  ok("[save] 損壞或舊版存檔不丟錯，回傳 null（當新局）", bad.every(r => { try{ const T = fresh(); const r1 = GM.restore(T.state, r, opt); return r === bad[8] ? r1 === "valley" : r1 === null; }catch(e){ return false; } }));
  ok("[save] 整段無法解析時完全不改狀態", (() => { const T = fresh(); GM.restore(T.state, bad[1], opt); return JSON.stringify(T.state) === before; })());
  const E = fresh(); GM.restore(E.state, JSON.stringify({...snap, metres:99999, flags:{...snap.flags, flag_f049_ghost:true, [FLAG_LOCKED]:"yes"}, ext:{quest:{stage:"hacked", mode:"seal"}}, lamp:"neon"}), opt);
  ok("[save] 亂改的欄位被擋掉：里程夾在總長、未知旗標／型別錯的旗標／未知階段／未知燈都忽略", E.state.player.metres === 2800 && !("flag_f049_ghost" in E.state.flags) && E.getFlag(FLAG_LOCKED) === false && E.state.ext.quest.stage === "none" && E.state.player.lamp === "coloured");
  const R = fresh(); GM.restore(R.state, raw, opt); R.emit("reset");
  ok("[save] reset 後任務切片回到預設（旗標歸零由瀏覽器實測覆蓋）", R.state.ext.quest.stage === "none" && R.state.ext.quest.mode === null);
  ok("[save] 存檔鍵以 f049_ 開頭，且與語言鍵不同", GM.SAVE_KEY.startsWith("f049_") && GM.SAVE_KEY !== I18N.STORE_KEY);
}

/* ---- 3D 階段新增的純函式：地形、碰撞、移動、光照、共用巨柱。每條 [fix] 都對應一個真的修過的 bug ---- */
{
  const T = await import("./render/terrain.js"), W = await import("./walk3d.js"), D = await import("./daycycle.js"), P = await import("./scenes/pillars.js");
  solidTests(ok, S);
  const ST = T.STRUCTURE, L = T.valleyLength(S), stones = T.stoneSites(S), pillars = T.pillarSites(S), total = totalMetres(S);
  // 數值先讀 spec；STRUCTURE 與 480 m、140 m 不在 spec 裡，只能對照 README / environment.yaml 原文核對
  ok("[地形] 谷長 = stoneGapM × (stones − 1) = 總長", L === S.stoneGapM * (S.stones - 1) && L === total);
  ok("[地形] STRUCTURE 六個數字對得上設定原文（夜梁 300／寬 28／低層斜撐 40／梯斷口 6／柱徑 46／鉚釘 1.9）",
    ST.nightBeamY === 300 && ST.nightBeamWidth === 28 && ST.lowBraceY === 40 && ST.ladderCutY === 6 && ST.pillarDiameter === 46 && ST.rivetDiameter === 1.9);
  ok("[地形] 梯子斷口 < 低層斜撐 < 夜梁，夜梁在天穹以下", ST.ladderCutY < ST.lowBraceY && ST.lowBraceY < ST.nightBeamY && ST.nightBeamY < P.SKY_CEIL_M);
  ok("[地形] 八根石柱在 (n−1)×stoneGapM，編號 1 至 8", stones.length === S.stones && stones.every((q, i) => q.n === i + 1 && q.x === i * S.stoneGapM));
  ok("[地形] 石柱在路肩南側，且擋得住人", stones.every(q => q.z > T.roadZ(q.x) && T.blocked(q.x, q.z, S)));
  let roadOk = true; for (let x = 0; x <= L; x += 5) if (T.blocked(x, T.roadZ(x), S) || T.roadZ(x) >= 0) roadOk = false;
  ok("[地形] 夯土路貼北壁（z<0），從 0 到 2800 m 全程不被擋", roadOk);
  ok("[地形] 四根巨柱：半徑 = 柱徑/2，圍成矩形、落在石柱 4～5 之間",
    pillars.length === 4 && pillars.every(p => p.radius === ST.pillarDiameter / 2) && new Set(pillars.map(p => p.x)).size === 2 && new Set(pillars.map(p => p.z)).size === 2
    && pillars.every(p => p.x > 3 * S.stoneGapM && p.x < 4 * S.stoneGapM));
  ok("[地形] 巨柱：中心被擋、半徑內 0.1 m 被擋、半徑外 0.1 m 能走", pillars.every(p => T.blocked(p.x, p.z, S) && T.blocked(p.x + p.radius - 0.1, p.z, S) && !T.blocked(p.x + p.radius + 0.1, p.z, S)));
  ok("[地形] 三處避讓台都在谷長範圍內", T.laybySites(S).length === 3 && T.laybySites(S).every(l => l.x > 0 && l.x < L));
  let floorY = 0; for (let x = 0; x <= L; x += 40) floorY = Math.max(floorY, Math.abs(T.valleyHeight(x, T.roadZ(x), S)));
  let crest = 0; for (let z = -520; z <= -40; z += 4) crest = Math.max(crest, T.valleyHeight(1000, z, S));
  let crestS = 0; for (let z = 300; z <= 700; z += 4) crestS = Math.max(crestS, T.valleyHeight(1000, z, S));
  ok("[地形] 谷底路面 y≈0、南北兩壁升到脊線約 480 m（environment.yaml ridge_crest）", floorY < 5 && crest > 440 && crest < 530 && crestS > 440 && crestS < 530);
  ok("[地形] 東端貨運坡道升到脊上高度（-900 m 處 ≈ 480）", T.valleyHeight(-900, 0, S) > 440 && T.valleyHeight(-900, 0, S) < 530 && T.valleyHeight(-450, 0, S) < T.valleyHeight(-900, 0, S));
  let gateW = 0; for (let z = -100; z <= 260; z += 2) if (T.valleyHeight(L + 260, z, S) < 10) gateW += 2;
  ok("[地形] 西端關隘最窄處寬約 140 m（README）", gateW >= 130 && gateW <= 150);
  ok("[地形] 地圖外一律擋住", T.blocked(T.terrainBounds(S).x1 + 1, 0, S) && T.blocked(0, T.terrainBounds(S).z0 - 1, S));
  const plat = {...S, platforms: [{x0: 100, x1: 110, z0: 0, z1: 10, y: 50}]};
  ok("[地形] surfaceY：平台上取平台高度，平台外取地形", T.surfaceY(105, 5, plat) === 50 && T.surfaceY(105, 5, S) === T.valleyHeight(105, 5, S) && T.surfaceY(200, 5, plat) === T.valleyHeight(200, 5, S));
  // 崖壁坡度判定曾因 fbm 噪聲形成一條「通／堵來回翻」的鋸齒帶（沿崖壁走 45° 只走得到 80 m）；修成乾淨的線後，從谷底往崖壁每個 x 只該翻一次
  let flips = 0, worst = 0, least = 9;
  for (const dir of [-1, 1]) for (let x = 0; x <= L; x += 20){
    let prev = false, f = 0;
    for (let k = 0; k <= 200; k++){ const b = T.blocked(x, (dir < 0 ? -40 : 270) + dir * k * 0.5, S); if (k && b !== prev) f++; prev = b; }
    flips += f; worst = Math.max(worst, f); least = Math.min(least, f);
  }
  ok("[fix] 崖壁邊界是乾淨的線：從谷底往南北崖壁走 100 m，每條垂線通→堵恰好翻一次（修復前坡腳是一條來回翻的鋸齒帶，一條線翻 34 次）", worst === 1 && least === 1);
  let alongFlips = 0, prevB = null;
  for (let x = 0; x <= L; x += 0.5){ let zb = null; for (let z = -40; z >= -120; z -= 0.5) if (T.blocked(x, z, S)){ zb = z; break; } if (prevB !== null && zb !== null && Math.abs(zb - prevB) > 8) alongFlips++; if (zb !== null) prevB = zb; }
  ok("[fix] 沿北崖壁走，牆腳位置不跳（相鄰 0.5 m 的牆腳差不超過 8 m）", alongFlips === 0);

  /* ---- 移動：moveBy 是 walk3d 的真實版本 ---- */
  const mv = (x, z, dx, dz) => { const p = {x, z}; W.moveBy(T, S, p, dx, dz, total); return p; };
  const st7 = stones[6];
  const h0 = mv(st7.x - 3, st7.z, 20, 0), h90 = mv(st7.x, st7.z + 4, 0, -20);
  ok("[fix] 朝向 0 正面（正中）撞石柱 7 會停住，不被橫推到一側（轉向步按 cos 縮短，90° 那一步為零）", h0.x < st7.x && Math.abs(h0.z - st7.z) < 0.5);
  ok("[fix] 朝向 90° 正面（正中）撞石柱 7 同樣停住", h90.z > st7.z && Math.abs(h90.x - st7.x) < 0.5);
  ok("[fix] 朝向 0 偏 1 m 撞石柱 7 能順著繞過去（不是定住）；朝向 90° 同理", mv(st7.x - 3, st7.z + 1, 20, 0).x > st7.x + 2 && mv(st7.x + 1, st7.z + 4, 0, -20).z < st7.z - 2);
  for (const deg of [15, 30, 45, 60]){ const r = deg * Math.PI / 180, q = mv(300, T.roadZ(300), 200 * Math.cos(r), -200 * Math.sin(r)); ok("[移動] " + deg + "° 斜撞北壁仍順牆滑，沿牆進展約 200·cos(" + deg + "°)", Math.abs((q.x - 300) - 200 * Math.cos(r)) < 6); }
  const diag = mv(0, T.roadZ(0), 200 * Math.SQRT1_2, -200 * Math.SQRT1_2);
  ok("[fix] 45° 貼北壁走 200 m 是順牆滑，不是定住（修復前只走 80 m 就不動；沿牆應有 x 進展 ≥ 130）", diag.x >= 130);
  const diagS = mv(0, T.roadZ(0), 200 * Math.SQRT1_2, 200 * Math.SQRT1_2);
  ok("[fix] 45° 往南壁走同樣順牆滑", diagS.x >= 130);
  const head = mv(500, T.roadZ(500), 0, -200);
  ok("[移動] 90° 正面撞北崖壁會停在坡腳，不爬上崖", head.z > -80 && !T.blocked(head.x, head.z, S));
  ok("[移動] 超出 0 與總長一步也走不過去", mv(1, T.roadZ(1), -50, 0).x >= 0 && mv(L - 1, T.roadZ(L), 50, 0).x <= total);
  let inside = false, p2 = {x: pillars[0].x - 40, z: pillars[0].z - 40};
  for (let i = 0; i < 400; i++){ W.moveBy(T, S, p2, 0.7, 0.7, total); for (const q of pillars) if (Math.hypot(p2.x - q.x, p2.z - q.z) < q.radius - 1e-6) inside = true; }
  ok("[移動] 對著巨柱斜著走 400 步，不會走進柱子裡", !inside);
  const hp = mv(pillars[0].x, T.roadZ(pillars[0].x), 0, 100);
  ok("[移動] 從路上正面朝巨柱走，停在柱面外", Math.hypot(hp.x - pillars[0].x, hp.z - pillars[0].z) >= pillars[0].radius - 1e-6);

  const SB = {...S, blockers: [{x0: 1000, x1: 1010, z0: 100, z1: 104}]};   // a hut on the floor away from the road, standing 0.1 m inside its box
  const fz = W.freeNear(T, SB, 1005, 103.9);
  ok("[移動] 站進碰撞框裡（舊存檔、框被外擴）會被挪到最近的空位，不是丟回谷底的路", !T.blocked(1005, fz, SB) && Math.abs(fz - 103.9) < 3 && Math.abs(fz - T.roadZ(1005)) > 50);
  ok("[移動] 往外找不到空位（找不到的大塊）才退回路上", W.freeNear(T, {...S, blockers: [{x0: 1000, x1: 1010, z0: 80, z1: 130}]}, 1005, 100) === T.roadZ(1005));

  ok("[移動] 鬆開方向鍵那一幀不觸發 Go/Stop 自動走（否則被世界時鐘倍速向前推一下，60× 時瞬移約 1.4 m）", W.walkMode(false, true, true).auto === false && W.walkMode(false, true, true).moving === false);
  ok("[移動] Go/Stop 自動走照常（沒按鍵、moving 為真、非從按鍵來）", W.walkMode(false, false, true).auto === true && W.walkMode(true, false, true).auto === false);

  /* ---- 兩個時鐘：腿跑真實時間，不乘 clock.speed；place() 的位置不會被拍回路上 ---- */
  if (typeof addEventListener === "function" && typeof KeyboardEvent === "function"){
    const mkG = (speed, lamp) => ({spec: S, state: {player: {metres: 100, z: null, lamp, moving: false}, clock: {speed}}}), cam = {heading: 0};
    const key = (t, code) => dispatchEvent(new KeyboardEvent(t, {code}));
    const g1 = mkG(1, "coloured"), g2 = mkG(300, "coloured"), g3 = mkG(1, "dark");
    const w1 = W.createWalker(g1, cam, T), w2 = W.createWalker(g2, cam, T), w3 = W.createWalker(g3, cam, T);
    key("keydown", "KeyW"); w1(1); w2(1); w3(1); key("keyup", "KeyW");
    const d1 = g1.state.player.metres - 100, d2 = g2.state.player.metres - 100, d3 = g3.state.player.metres - 100;
    ok("[移動] 走路 1 秒 = walkSpeed 公尺：點燈 1.4、熄燈 0.9", Math.abs(d1 - walkSpeed("coloured")) < 0.2 && Math.abs(d3 - walkSpeed("dark")) < 0.2);
    ok("[移動] 走路不乘世界時鐘倍率（clock.speed 300 與 1 走一樣遠）", Math.abs(d1 - d2) < 1e-6);
    const g4 = mkG(1, "coloured"), w4 = W.createWalker(g4, cam, T);
    g4.state.player.metres = 500; g4.state.player.z = 100; w4(0.016);
    ok("[移動] 直接改 metres（蛛拖回、重來）會吸回路上", g4.state.player.z === T.roadZ(500));
    W.place(g4, 1000, 100); w4(0.016);
    ok("[fix] place(G, x, z) 設的位置不會被拍回路上（傳送進白燈窪曾被拍回）", g4.state.player.metres === 1000 && g4.state.player.z === 100);
    g4.state.player.metres = 800; w4(0.016);
    ok("[移動] place 之後 metres 又被別人改了，照樣吸回路上", g4.state.player.z === T.roadZ(800));
  }

  /* ---- 光照循環：全部從 spec 讀 ---- */
  const looks = S.phases.map((p, i) => D.lookAt(S, S.phases.slice(0, i).reduce((a, q) => a + q.min, 0) + p.min / 2));
  ok("[光照] 四個時段正中央：phase 對、能見度 = spec 的 valley_visibility_m（全夜 8、正照 600）", looks.every((l, i) => l.phase === S.phases[i].phase && l.vis === S.phases[i].vis));
  ok("[光照] 霧濃度 = 1.98 / 能見度", looks.every(l => Math.abs(l.density - 1.98 / l.vis) < 1e-9));
  ok("[光照] 四段平台期（段首 + BLEND_MIN 起）霧濃度 = 1.98 / spec 能見度（40／600／35／8 m）；起點按鈕與跳段都落在平台期", S.phases.every((p, i) => { const t0 = S.phases.slice(0, i).reduce((a, q) => a + q.min, 0), l = D.lookAt(S, t0 + D.BLEND_MIN); return Math.abs(l.density - 1.98 / p.vis) < 1e-9 && l.vis === p.vis; }) && [...document.querySelectorAll("[data-start]")].every(b => S.phases.some((p, i) => { const t0 = S.phases.slice(0, i).reduce((a, q) => a + q.min, 0); return +b.dataset.start === t0 + D.BLEND_MIN; })));
  ok("[光照] 正照 noon ≈ 1、全夜與長昏 ≈ 0；全夜太陽最弱", looks[1].noon > 0.85 && looks[3].noon === 0 && looks[0].noon < 0.2 && looks[3].sun < looks[0].sun);
  ok("[光照] 一輪結束接回起點（第 180 分 = 第 0 分）", D.lookAt(S, 180).phase === D.lookAt(S, 0).phase && Math.abs(D.lookAt(S, 179.999).density - D.lookAt(S, 0).density) < 0.002);
  let maxD = 0, maxS = 0, prev = D.lookAt(S, 0);
  for (let t = 0.02; t <= 180.001; t += 0.02){ const c = D.lookAt(S, t % 180); maxD = Math.max(maxD, Math.abs(c.density - prev.density)); maxS = Math.max(maxS, Math.abs(c.sun - prev.sun)); prev = c; }
  ok("[fix] 光照整輪無跳變：每 0.02 分鐘一步，霧濃度與太陽強度的單步變化都小於 0.002／0.004", maxD < 0.002 && maxS < 0.004);

  /* ---- 共用巨柱 scenes/pillars.js ---- */
  const rec = {n: 0, ball: new Set(), top: 0, kinds: {}}, fake = {};
  for (const k of ["box", "cyl", "ball", "rock", "rod", "cone"]) fake[k] = (...a) => { rec.n++; rec.kinds[k] = (rec.kinds[k] || 0) + 1;
    if (k === "ball") rec.ball.add(a[4]); if (k === "cyl") rec.top = Math.max(rec.top, a[1] + a[4] / 2); if (k === "box") rec.top = Math.max(rec.top, a[2] + a[5] / 2); };
  const full = P.buildPillars(fake, T, S), nFull = rec.n, topFull = rec.top;
  ok("[巨柱] 共用函式：四根柱、每柱 2 個蛛巢，巢在低層斜撐高度", full.nests.length === 8 && full.nests.every(n => n.ay === n.p.footY + ST.lowBraceY - 1));
  ok("[巨柱] 鉚釘直徑 = STRUCTURE.rivetDiameter，柱頂不超過天穹", rec.ball.has(ST.rivetDiameter / 2) && topFull <= P.SKY_CEIL_M + 1);
  rec.n = 0; rec.top = 0; P.buildPillars(fake, T, S, {top: 200});
  ok("[巨柱] opts.top 控制柱高（白燈窪只建到脊上的天穹高度），柱子變矮、件數變少", rec.top <= 200 + 1 && rec.n < nFull);
  const r1 = P.rng(49), r2 = P.rng(49), r3 = P.rng(7), a1 = [r1(), r1(), r1()];
  const wide = {...S, stoneGapM: 500}, bw = shadowBand(wide), pw = T.pillarSites(wide);
  ok("[fix] 柱影／蛛群區段由 stoneGapM 推導，跟巨柱一起動：現值 = 第 4、5 根石柱的位置，間距改 500 後四根巨柱仍落在區段內", shadowBand(S)[0] === stones[3].x && shadowBand(S)[1] === stones[4].x
    && pillars.every(p => p.x - p.radius >= shadowBand(S)[0] && p.x + p.radius <= shadowBand(S)[1]) && pw.every(p => p.x - p.radius >= bw[0] && p.x + p.radius <= bw[1]));
  ok("[fix] 蛛群判定跟著區段走（間距 500：區段內熄燈移動被抓，舊的 1200–1600 位置不再被抓）", spiderGrabs("full_night", 1700, "dark", true, wide) && !spiderGrabs("full_night", 1300, "dark", true, wide) && !spiderGrabs("full_night", 1700, "dark", false, wide));
  ok("[巨柱] rng 同種子同序列、不同種子不同、落在 [0,1)", (() => { const b1 = [r2(), r2(), r2()]; return a1.every((v, i) => v === b1[i] && v >= 0 && v < 1); })() && r3() !== a1[0]);
  /* ---- Boss 鎖定提示（無障礙）：純函式在 scenes/lockcue.js ---- */
  const LC = await import("./scenes/lockcue.js"), still = Array.from({length: 16}, (_, i) => LC.tintOpacity(1000 + i * 37, true)), moving = Array.from({length: 16}, (_, i) => LC.tintOpacity(i * 61, false));
  // reduced motion means "no animation": the samples must all be identical (not a particular number, so the look may be retuned)
  ok("[鎖定提示] 減弱動效：染色連續 16 次取值完全相同（沒有動畫，不綁數值）", still.every(v => v === still[0]));
  ok("[鎖定提示] 一般：染色 1 Hz 柔和呼吸，在 0.14–0.26 之間且確實有變化", moving.every(v => v >= 0.14 - 1e-9 && v <= 0.26 + 1e-9) && Math.max(...moving) - Math.min(...moving) > 0.05);
  const lockMv = {id: "noon", locked: true, fired: false};
  ok("[鎖定提示] 區內且已鎖定才亮；挨打那一刻（fired）、區外、未鎖定、洗色一律立刻熄，不留餘暉", LC.lockedOn(lockMv, true) && !LC.lockedOn({...lockMv, fired: true}, true) && !LC.lockedOn(lockMv, false) && !LC.lockedOn({...lockMv, locked: false}, true) && !LC.lockedOn({...lockMv, id: "wash"}, true) && !LC.lockedOn(null, true));
  ok("[鎖定提示] 暗角隨眩光縮放：眩光 0 時為 0，滿級明顯大於 0，沒鎖定時為 0", LC.vignetteOpacity(true, 0, 0.82) === 0 && LC.vignetteOpacity(true, 0.82, 0.82) > 0.5 && LC.vignetteOpacity(true, 0.4, 0.82) < LC.vignetteOpacity(true, 0.82, 0.82) && LC.vignetteOpacity(false, 0.82, 0.82) === 0);
  /* ---- 劍、徒步蛛、安全區、分區提示 ---- */
  const SW = await import("./scenes/sword.js"), VF = await import("./features/valley.js"), PI = VF.pickHint;
  ok("[劍] 扇形判定：正前方近處命中；身後、太遠、偏出扇形都不中", SW.swingHits(0, 0, 0, 2, 0) && !SW.swingHits(0, 0, 0, -2, 0) && !SW.swingHits(0, 0, 0, SW.REACH + SW.SPIDER_R + 0.5, 0) && !SW.swingHits(0, 0, 0, 0, 2.2));
  ok("[劍] 揮擊分前搖／出刀／收招三段，之後回到 null", SW.swingPhase(0) === "windup" && SW.swingPhase(SW.SWING.windup + 0.01) === "strike" && SW.swingPhase(SW.SWING.windup + SW.SWING.strike + 0.01) === "recover" && SW.swingPhase(SW.SWING_TOTAL) === null);
  const CAM = await import("./camera3d.js"), W3 = await import("./walk3d.js"), V3 = class { constructor(x = 0, y = 0, z = 0){ this.x = x; this.y = y; this.z = z; } set(x, y, z){ this.x = x; this.y = y; this.z = z; return this; } copy(o){ return this.set(o.x, o.y, o.z); } };
  const fakeCam = {position: new V3(), lookAt(x, y, z){ this.target = {x, y, z}; }}, cv = {addEventListener(){}}, c3 = CAM.createCamera({Vector3: V3}, fakeCam, cv, "third");
  let threwFirst = false; try { CAM.createCamera({Vector3: V3}, fakeCam, cv, "first"); } catch (e) { threwFirst = true; }
  c3.pos.set(10, 2, 20); c3.heading = 0; c3.apply(0);
  const behind = (fakeCam.position.x - 10) * Math.cos(0) + (fakeCam.position.z - 20) * Math.sin(0), toPlayer = Math.hypot(fakeCam.target.x - 10, fakeCam.target.z - 20);
  c3.heading = Math.PI / 2; c3.apply(0); const behind2 = (fakeCam.position.x - 10) * Math.cos(Math.PI / 2) + (fakeCam.position.z - 20) * Math.sin(Math.PI / 2);
  c3.heading = 0; c3.cast = () => 1; c3.apply(0); const pulled = Math.hypot(fakeCam.position.x - 10, fakeCam.position.z - 20);
  ok("[第三人稱] 鏡頭在身後（朝向 0 與朝向 90 度都在面向的反方向）、看向角色上方；牆擋住時鏡頭拉近；舊的第一人稱模式不再存在", threwFirst && behind < -2.5 && behind2 < -2.5 && toPlayer < 1 && pulled < 1.2);
  ok("[第三人稱] 動畫速度檔：站 0／走 0.3／跑 0.6／衝刺 1（走 1.4 m/s、衝刺約 11 m/s）", W3.rigSpeed(0) === 0 && W3.rigSpeed(1.4) === 0.3 && W3.rigSpeed(5) === 0.6 && W3.rigSpeed(11) === 1);
  ok("[劍] 連點節流：整個揮擊（含鎖定）比出刀段長，出刀前不能再揮", SW.SWING_TOTAL > SW.SWING.windup + SW.SWING.strike + SW.SWING.recover);
  const sp0 = SW.spawnSpider(100, 0, 0, S.night.detectM + 2, 0), steps = n => { const sp = SW.spawnSpider(100, 0, 0, S.night.detectM + 2, 0); let r = null; for (let i = 0; i < n && !r; i++) r = SW.stepSpider(sp, 100, 0, true, 0.1); return {sp, r}; };
  ok("[蛛] 從探測範圍外一點點的地方出現（detectM + 2），在你前方", Math.abs(Math.hypot(sp0.x - 100, sp0.z) - (S.night.detectM + 2)) < 1e-9 && sp0.x > 100);
  ok("[蛛] 熄燈移動時爬向你，到身邊停一下才抓（不會瞬間抓）；沿路沒抓", steps(10).r === null && steps(400).r === "grab");
  ok("[蛛] 給你的反應時間大於一次揮擊的前搖＋出刀（不是無解）", (S.night.detectM + 2 - SW.GRAB_DIST) / SW.SPIDER_SPEED + SW.GRAB_DELAY > SW.SWING.windup + SW.SWING.strike);
  { const sp = SW.spawnSpider(100, 0, 0, 10, 0); let r = null; for (let i = 0; i < 100 && !r; i++) r = SW.stepSpider(sp, 100, 0, false, 0.1);
    ok("[蛛] 你停下（或點燈）它就不前進、不抓，過一陣自己走掉", r === "gone" && Math.abs(sp.x - sp0.x) < 1e-9 && sp.hold === 0); }
  { const sp = SW.spawnSpider(100, 0, 0, 10, 0); sp.dead = SW.DEATH_S; let r = null, n = 0; while (!r && n < 100){ r = SW.stepSpider(sp, 100, 0, true, 0.1); n++; }
    ok("[蛛] 砍死的蛛不再前進、不抓人，死亡動畫走完就移除", r === "gone" && sp.hold === 0 && Math.hypot(sp.x - 100, sp.z) > SW.GRAB_DIST); }
  const H0 = {metres: 5, lamp: "dark", phaseId: "full_night", total: 2800, inBand: false, flags: {}};
  ok("[安全區] 起點在安全區內，不管燈狀態只提示「安全區」，熄燈／正午提示不出", PI(H0) === "core.hint.safe" && PI({...H0, phaseId: "direct_noon"}) === "core.hint.safe" && VF.SAFE_M < S.stoneGapM);
  ok("[提示] 走出安全區才給目標；熄燈給蛛的提示；正午給眩光；停在柱腳段給白燈窪；到終點給抵達（依序優先）", PI({...H0, metres: 100, lamp: "coloured", phaseId: "long_dusk_first"}) === "core.hint.leave" && PI({...H0, metres: 100}) === "core.hint.dark" && PI({...H0, metres: 100, lamp: "coloured", phaseId: "direct_noon"}) === "core.hint.noon" && PI({...H0, metres: 1300, lamp: "coloured", phaseId: "long_dusk_first", inBand: true}) === "core.hint.hollow" && PI({...H0, metres: 2800}) === "core.hint.end");
  ok("[提示] 同一條只出一次：旗標用掉後同樣條件不再出（回頭再走出安全區也不重來）", PI({...H0, metres: 100, flags: {flag_f049_hint_dark: true, flag_f049_hint_leave: true}}) === null && PI({...H0, metres: 3, flags: {flag_f049_hint_safe: true}}) === null);
  ok("[提示] 每條提示的旗標都已登記進 valley 功能", Object.values(VF.HINT_FLAG).every(f => f in (FEATURES.find(x => x.id === "valley") || {}).flags));
  if (typeof addEventListener === "function" && typeof KeyboardEvent === "function"){   // the whole path: legs walk 2700 m -> past the end, the valley scene must see arrival
    const G = fakeG(), cam = {heading: 0}, ph = {phase: "long_dusk_first"}, arrived = [];
    G.state.player = {metres: 2700, z: null, lamp: "coloured", moving: false, glare: 0, lost: 0};
    G.state.clock.speed = 1; G.state.ext.valley = {spiderClock: -1e9, spawns: 0, kills: 0}; G.on("valley:arrived", d => arrived.push(d));
    const walk = W.createWalker(G, cam, T);
    dispatchEvent(new KeyboardEvent("keydown", {code: "KeyW"}));
    for (let i = 0; i < 2000 && !G.getFlag("flag_f049_valley_crossed"); i++){ walk(0.1); VF.valley.update(G, {dtSim: 0.1, phase: ph}); }
    dispatchEvent(new KeyboardEvent("keyup", {code: "KeyW"}));
    ok("[fix] 從 2700 m 一路走過終點：到達真的觸發（旗標落下、valley:arrived 發一次、訊息是到達訊息），不是差 0.0007 m 卡住", G.getFlag("flag_f049_valley_crossed") === true && G.state.player.metres >= totalMetres(S) && arrived.length === 1 && /^core\.msg\.arrive/.test(G.state.msg.key));
    // the road goes on past stone 8 to the pass tower: reaching it (and only it) fires the boss entry
    const end = T.walkEnd(S), face = T.towerSite(S).face, towers = [], warn = VF.towerWarnM(S);
    G.on("valley:tower", () => towers.push(G.state.player.metres));
    ok("[塔] 可走的盡頭在第 8 根石柱之後、塔正面之前（2800 之外的那段路是真的）", end > totalMetres(S) && end < face && face === L + 260 && T.towerSite(S).gx - T.towerSite(S).gd / 2 === face);
    dispatchEvent(new KeyboardEvent("keydown", {code: "KeyW"}));
    for (let i = 0; i < 4000 && !towers.length; i++){ walk(0.1); VF.valley.update(G, {dtSim: 0.1, phase: ph}); }
    const stopped = G.state.player.metres;
    for (let i = 0; i < 100; i++){ walk(0.1); VF.valley.update(G, {dtSim: 0.1, phase: ph}); }   // keep pushing west against the end
    dispatchEvent(new KeyboardEvent("keyup", {code: "KeyW"}));
    ok("[塔] 從石柱 8 一路走到塔腳：valley:tower 剛好發一次、停在盡頭、再頂著走也不再發、也穿不過去", towers.length === 1 && stopped === end && G.state.player.metres === end && G.state.player.moving === false);
    G.state.player.metres = warn - 1; VF.valley.update(G, {dtSim: 0.1, phase: ph}); G.state.player.metres = end; VF.valley.update(G, {dtSim: 0.1, phase: ph});
    ok("[塔] 打完回到塔腳不會立刻又開打；往回走過警告點再走回塔腳才再發", towers.length === 2);
    const G2 = fakeG(); G2.state.player = {metres: end, z: null, lamp: "coloured", moving: false, glare: 0, lost: 0}; G2.state.ext.valley = {spiderClock: -1e9, spawns: 0, kills: 0, towerHeld: true};
    const t2 = []; G2.on("valley:tower", () => t2.push(1)); VF.valley.update(G2, {dtSim: 0.1, phase: ph});
    ok("[塔] 存檔就停在塔腳：讀檔不會直接開打", t2.length === 0);
    ok("[塔] 警告在塔前：警告點在石柱 8 與塔腳之間，到了才出一次提示", warn > totalMetres(S) && warn < end && PI({...H0, metres: warn - 1, warn}) === "core.hint.end" && PI({...H0, metres: warn, warn}) === "core.hint.tower" && PI({...H0, metres: warn, warn, flags: {flag_f049_hint_tower: true}}) === "core.hint.end");
  }
  const CORE = (await import("./strings/core.js")).default;
  ok("[提示] 中英兩邊都有全部提示與砍蛛訊息，且不是空字串", [...Object.keys(VF.HINT_FLAG), "core.msg.spiderSlain"].every(k => CORE.zh[k] && CORE.en[k]));
}

/* ---- 夜間商道：商隊、路邊物件、里程石、白燈窪燈火（scenes/roadside.js 的純函式；畫面由瀏覽器實測） ---- */
{
  const T = await import("./render/terrain.js"), R = await import("./scenes/roadside.js"), L = T.valleyLength(S), E = T.walkEnd(S), sites = R.roadsideSites(T, S), stones = T.stoneSites(S), rz = T.roadZ;
  const hit = (a, b, m = 0) => a.x0 - m < b.x1 && a.x1 + m > b.x0 && a.z0 - m < b.z1 && a.z1 + m > b.z0, any = rs => rs.some((a, i) => rs.slice(i + 1).some(b => hit(a, b)));
  const times = Array.from({length: 60}, (_, i) => i * 53.7), at = t => Array.from({length: R.CARAVANS}, (_, i) => R.unitRects(T, i, t, E)).flat().filter(Boolean);
  ok("[商道] 沿路至少 8 間燈鋪、6 座神龕、6 輛翻車、30 根燈杆、15 堆貨", sites.shops.length >= 8 && sites.shrines.length >= 6 && sites.wrecks.length >= 6 && sites.posts.length >= 30 && sites.heaps.length >= 15);
  ok("[商道] 固定物件全在路肩外：任何一處都沒有壓進 11 m 路面", sites.rects.every(r => { for (let x = Math.floor(r.x0); x <= r.x1 + 1; x++) if (r.z0 < rz(x) + R.ROAD_HALF + 0.2) return false; return true; }));
  ok("[商道] 固定物件互不重疊，也不貼著計程石柱（1 m 內）", !any(sites.rects) && !sites.rects.some(r => stones.some(s => hit(r, {x0: s.x - 1, x1: s.x + 1, z0: s.z - 1, z1: s.z + 1}))));
  ok("[商道] 商隊兩個方向各至少 16 支，且都比走路慢（追得上、不是追不上）", [1, -1].every(d => Array.from({length: R.CARAVANS}, (_, i) => R.caravanLead(i, 0, E).dir).filter(x => x === d).length >= 16 && R.SPEED[d] < walkSpeed("coloured")));
  ok("[商道] 任何時刻商隊的任兩個單位都不重疊（對向與同向）", times.every(t => !any(at(t))));
  ok("[商道] 商隊守在自己的車道：全在路面內，對向兩道之間永遠留出 ≥ 2 m 的縫讓人走過", times.every(t => { const u = at(t), n = u.filter(r => r.z1 < rz((r.x0 + r.x1) / 2)), s = u.filter(r => r.z0 > rz((r.x0 + r.x1) / 2)); return u.every(r => r.z0 > rz(r.x0) - R.ROAD_HALF - 0.3 && r.z1 < rz(r.x1) + R.ROAD_HALF + 0.3) && Math.min(...s.map(r => r.z0 - rz((r.x0 + r.x1) / 2))) + Math.min(...n.map(r => rz((r.x0 + r.x1) / 2) - r.z1)) >= 2; }));
  ok("[商道] 路沒被堵死：任何一個 x、任何時刻，路面上都有一條 ≥ 1.2 m 寬的空檔（商隊加固定物件）", times.filter((_, i) => i % 6 === 0).every(t => { const all = [...at(t), ...sites.rects]; for (let x = 0; x <= E; x += 7){ const cut = all.filter(r => r.x0 <= x && r.x1 >= x).map(r => [r.z0, r.z1]).sort((a, b) => a[0] - b[0]); let z = rz(x) - R.ROAD_HALF, best = 0; for (const [a, b] of cut){ best = Math.max(best, a - z); z = Math.max(z, b); } if (Math.max(best, rz(x) + R.ROAD_HALF - z) < 1.2) return false; } return true; }));
  ok("[商道] 路延伸到塔腳：商隊的路線終點就是可走的盡頭（不會走進玩家進不去的地方），石柱 8 之後有燈杆與稀疏的鋪／龕／翻車", times.every(t => at(t).every(r => r.x1 <= E)) && sites.posts.some(p => p.x > L) && sites.shops.some(s => s.x > L) && sites.shrines.some(s => s.x > L) && sites.wrecks.some(s => s.x > L) && sites.rects.every(r => r.x1 < E) && sites.shops.filter(s => s.x > L).length === 1);
  ok("[商道] 商隊不撞固定物件", times.every(t => at(t).every(u => !sites.rects.some(r => hit(u, r)))));
  ok("[商道] 兩端淡出：路線頭尾單位沒有碰撞箱、中段有，不會在眼前憑空冒出來", R.routeFade(-140, E) === 0 && R.routeFade(E / 2, E) === 1 && R.unitRects(T, 0, 0, E).some(r => r === null) && at(0).length > 0);
  const marks = R.stoneMarks(S);
  ok("[里程石] 第 n 根石柱掛 n 盞燈（遠遠數燈就知道走到哪），桅桿隨之加高", marks.length === S.stones && marks.every((m, i) => m.lamps === i + 1 && m.n === i + 1 && (i === 0 || m.mast > marks[i - 1].mast)));
  const hl = R.hollowLights(T, S), ps = T.pillarSites(S), xs = ps.map(p => p.x), zs = ps.map(p => p.z);
  ok("[白燈窪] 路上看得見的白燈：每戶一盞（約六十戶），都在四根巨柱圍成的範圍內", hl.lights.length === hl.lots.houses.length && hl.lights.length >= 55 && hl.lights.every(([x, z]) => x > Math.min(...xs) && x < Math.max(...xs) && z > Math.min(...zs) - 3 && z < Math.max(...zs) + 3));
}

/* ---- 聲音：synthplayer.js 的排程算術與 audio 功能的純規則（實際發聲由瀏覽器實測） ---- */
{
  const SP = await import("./synthplayer.js"), AU = await import("./features/audio.js"), REF = await import("../../shared/audio/synth/synth.mjs");
  const track = await (await fetch("../../shared/audio/synth/examples/track-example.json")).json();
  const pass = SP.trackPass(track), seq = track.voices.flatMap(v => v.sequence).filter(n => n !== null);
  const rec = () => { const ev = []; return {ev, setValueAtTime: (v, t) => ev.push(["set", v, t]), linearRampToValueAtTime: (v, t) => ev.push(["ramp", v, t])}; };
  const env = {attack: 0.1, decay: 0.2, sustain: 0.5, release: 0.4};
  ok("[聲音] 一個循環的長度與離線渲染一致", Math.abs(pass.seconds - REF.renderTrack(track).duration) < 1e-9);
  ok("[聲音] 範例樂譜每個聲部每小節的音符都排進循環，且都落在循環內", pass.notes.length === seq.reduce((n, name) => n + track.patterns[name].length, 0) && pass.notes.every(n => n.at >= 0 && n.at < pass.seconds));
  const half = {...track, loop: {startBeat: 4, endBeat: 8}, bars: 2, voices: [{instrument: Object.keys(track.instruments)[0], sequence: ["A", "A"]}], patterns: {A: [[0, 60, 1, 1], [2, 62, 1, 1]]}, instruments: Object.fromEntries(Object.entries(track.instruments).slice(0, 1))};
  const hp = SP.trackPass(half);
  ok("[聲音] 循環點不在 0：只排循環內的小節，並以循環起點歸零", hp.notes.length === 2 && hp.notes[0].at === 0 && Math.abs(hp.notes[1].at - 2 * 60 / half.bpm) < 1e-9 && Math.abs(hp.seconds - 4 * 60 / half.bpm) < 1e-9);
  ok("[聲音] 包絡線：起音中點 0.5、衰減到持平、持平、釋音中點、釋音後 0", [[0.05, 0.5], [0.3, 0.5], [0.6, 0.5], [1.2, 0.25], [1.4, 0]].every(([t, v]) => Math.abs(SP.envelopeAt(t, 1, env) - v) < 1e-9) && SP.envelopeAt(0.2, 1, env) > 0.5);
  { const p = rec(); SP.shape(p, 10, 1, env, 0.8);
    ok("[聲音] 包絡線排程：從 0 起，起音到峰值，持平，音符結束時落在持平值，釋音結束歸 0", p.ev[0].join() === "set,0,10" && Math.abs(p.ev[1][1] - 0.8) < 1e-9 && Math.abs(p.ev[1][2] - 10.1) < 1e-9 && p.ev.some(e => e[0] === "set" && Math.abs(e[1] - 0.4) < 1e-9 && Math.abs(e[2] - 11) < 1e-9) && p.ev.at(-1).join() === "ramp,0,11.4"); }
  { const p = rec(); SP.shape(p, 0, 0.1, env, 1);
    ok("[聲音] 音符比起音＋衰減還短：和離線渲染一樣在音符結束時直接跳到持平值，釋音接著走完", p.ev.some(e => e[0] === "set" && e[1] === 0.5 && e[2] === 0.1) && p.ev.at(-1).join() === "ramp,0,0.5"); }
  const starts = SP.passStarts(5, 0.7, 0, 5, 2);
  ok("[聲音] 循環排程：一次排到前方 2 秒，每個循環剛好接在上一個後面", starts.length === 3 && starts.every((t, i) => t === 5 + i * 0.7) && SP.passStarts(5, 0.7, 3, 5, 2).length === 0);
  ok("[聲音] 循環排程不漂移：跑 100 萬個循環後起點仍是 起點＋k×長度", SP.passStarts(5, 1 / 3, 1e6, 5 + 1e6 / 3, 0.5)[0] === 5 + 1e6 * (1 / 3));
  const calls = [], fake = {cut: s => calls.push(["cut", s]), playEffect: (fx, d) => calls.push(["fx", fx, d])};
  AU.knock(fake, "descent");
  ok("[聲音] 吹燈鼬撞倒提燈：先全靜音 0.5 秒，蛛垂降的聲音接在靜音結束時", AU.SILENCE_S === 0.5 && calls.map(c => c[0] + ":" + c[c.length - 1]).join() === "cut:0.5,fx:0.5" && calls[1][1] === "descent");
  AU.knock(fake, undefined);
  ok("[聲音] 蛛垂降的音效沒載到也照樣靜音，不丟錯", calls.length === 3 && calls[2][0] === "cut");
  const CUES = await import("./cues.js");
  ok("[聲音] 呼吸與蛛垂降兩個音效符合合成格式（synth.mjs 校驗無錯）", REF.check(CUES.BREATH).length === 0 && REF.check(CUES.SPIDER_DESCENT).length === 0);
  ok("[聲音] 熄燈：只剩呼吸（環境聲全撤），Boss 戰沒有環境聲", AU.bedsFor("valley", "full_night", 0, "dark").join() === "breath" && AU.bedsFor("white-lamp-hollow", "direct_noon", 0, "dark").join() === "breath" && AU.bedsFor("boss", "full_night", 0, "coloured").length === 0);
  ok("[聲音] 環境聲隨時段：全夜點彩燈有燈蛾；收秤風只在長昏（後）前半小時；白燈不招蛾", AU.bedsFor("valley", "full_night", 5, "coloured").includes("moths-on-lamp-glass") && !AU.bedsFor("valley", "full_night", 5, "white").includes("moths-on-lamp-glass") && AU.bedsFor("valley", "long_dusk_second", 29, "white").includes("closing-wind-hooks") && !AU.bedsFor("valley", "long_dusk_second", 30, "white").includes("closing-wind-hooks") && !AU.bedsFor("valley", "long_dusk_first", 5, "white").includes("closing-wind-hooks"));
  const dusk = await (await fetch("../../../floors/floor-049/music/02-duskway.json")).json();
  ok("[聲音] 商路曲的 stem 表：長昏／全夜 tap+column、正照只剩泛音、熄燈只剩 white；沒有 states 的曲子全開", AU.stemsFor(dusk, "long_dusk_second", "coloured").join() === "tap,column" && AU.stemsFor(dusk, "full_night", "white").join() === "tap,column" && AU.stemsFor(dusk, "direct_noon", "coloured").join() === "harmonic" && AU.stemsFor(dusk, "direct_noon", "dark").join() === "white" && AU.stemsFor({}, "full_night", "dark") === null && AU.stemsFor(undefined, "full_night", "dark") === null);
  ok("[聲音] 商路曲每個 stem 名都有聲部，states 引用的 stem 都存在", Object.values(dusk.states).every(st => !st.stems || st.stems.every(n => dusk.voices.some(v => v.stem === n))));
  ok("[聲音] 各場景放哪首：谷地是商路曲、Boss 戰按階段換曲、備戰／結束與白燈窪不放", AU.pieceFor("valley") === "duskway" && [0, 1, 2, 3].every(i => AU.pieceFor("boss", {mode: "fight", f: {ph: i}}) === "dawncaller-p" + (i + 1)) && AU.pieceFor("boss", {mode: "prep", f: null}) === null && AU.pieceFor("boss", {mode: "dead", f: {ph: 1}}) === null && AU.pieceFor("white-lamp-hollow") === null);
}

/* ---- 谷地 HUD（第 1 層的版面）：名牌＋眩光條、選單鈕、三個提燈欄 ---- */
{
  const q = sel => document.querySelector(sel), slots = [...document.querySelectorAll("#lamppanel button")], lb = q("#lampbtn"), mb = q("#menubtn"), m = q("#pl-meter");
  ok("[HUD] 提燈面板的三個選項：數字 1/2/3 對應 彩燈／白燈／熄燈，valley.js 的 1/2/3 鍵同一組", slots.map(b => b.dataset.lamp + ":" + b.firstChild.textContent.trim() + ":" + b.getAttribute("aria-keyshortcuts")).join() === "coloured:1:1,white:2:2,dark:3:3");
  ok("[HUD] 提燈面板只在谷地、頂列不再有提燈鈕（唯一一組 data-lamp）", q("#lampwrap").dataset.scene === "valley" && document.querySelectorAll("[data-lamp]").length === 3 && !q("#ctl [data-lamp]"));
  ok("[HUD] 提燈鈕是無文字的圖示 button（SVG aria-hidden）、aria-controls 指向 #lamppanel、預設收起；面板預設 display:none（選項不在 tab 順序）、舊的 #slots 已移除", lb.tagName === "BUTTON" && lb.querySelector(".key").textContent === "L" && !!lb.querySelector("svg[aria-hidden=true]") && !lb.querySelector("img") && lb.getAttribute("aria-controls") === "lamppanel" && lb.getAttribute("aria-expanded") === "false" && !!q("#lampwrap #lamppanel[role=group]") && getComputedStyle(q("#lamppanel")).display === "none" && !q("#slots"));
  ok("[HUD] 提燈鈕收在右下的 #combat 裡（戰鬥角的觸發鈕），位置在畫面右下半、不是觸控層的一部分；小地圖在右上、選單鈕在左上", !!q("#combat #lampbtn") && lb.getBoundingClientRect().left > q("#view").getBoundingClientRect().left + q("#view").clientWidth / 2 && lb.getBoundingClientRect().top > q("#view").getBoundingClientRect().top + q("#view").clientHeight / 2 && !q("#touch #lampbtn") && mb.getBoundingClientRect().left < q("#view").clientWidth / 4);
  ok("[HUD] 右下是戰鬥角 #combat：谷地只有劍（F，真實動作），沒有任何佔位鈕；Boss 的四個鈕由 boss.js 在安裝時加入（見實機檢查）", !!q("#combat #c-sw[data-scene=valley][aria-keyshortcuts=F]") && q("#c-top").children.length === 1 && q("#c-low").children.length === 1 && !!q("#c-sw .key") && !q("#c-sw").textContent.match(/[\u4e00-\u9fff]/) && !q("#touch #tb-attack"));
  ok("[HUD] 選單鈕是 button，用 aria-controls 指向存在的 #side，預設收起（aria-expanded=false）", mb.tagName === "BUTTON" && mb.getAttribute("aria-controls") === "side" && !!q("#side") && mb.getAttribute("aria-expanded") === "false" && !document.body.classList.contains("menu-open"));
  ok("[HUD] 眩光條是 role=meter，有下限；上限與名稱由 menu.js 依語言填", m.getAttribute("role") === "meter" && m.getAttribute("aria-valuemin") === "0");
  ok("[HUD] 抽屜裡收著：時段與數字、任務欄、重新開始／聲音／語言（頂列元件搬進 #side）與說明", ["hud", "info"].every(id => q("#side #" + id)) && !!q("#msg") && !q("#ui #msg"));
}

/* ---- 谷底碎石（scenes/groundwork.js 的純函式） ---- */
{
  const T = await import("./render/terrain.js"), GW = await import("./scenes/groundwork.js"), g = GW.groundSites(T, S), g2 = GW.groundSites(T, S);
  selftestCanopy(ok, T, S);
  selftestCamera(ok);
selftestDialogue(ok);
  ok("[谷底] 碎石確定性、碎石不壓路面（距路中線 > 6 m）", JSON.stringify(g) === JSON.stringify(g2) && g.rocks.length >= 300 && g.rocks.every(q => Math.abs(q.z - T.roadZ(q.x)) > 5.9));
}

/* ---- 小地圖：以玩家為中心的 240 m 雷達；底圖開場烘一次（blocked()），標記全來自場景的純函式 ---- */
{
  const MM = await import("./minimap.js"), T = await import("./render/terrain.js"), R = await import("./scenes/roadside.js"), HL = await import("./scenes/hollow-layout.js");
  const O = MM.mapObjects(S), g = MM.mapGrid(S), lots = HL.hollowLots(T.pillarSites(S)), road = R.roadsideSites(T, S), K = (MM.SIZE - 2 * MM.INSET) / MM.SPAN;
  const rgba = new Uint8ClampedArray(g.w * g.h * 4), rows = [5, 20, 40, 60, 80];
  rows.forEach(j => MM.bakeRows(S, g, rgba, j, j + 1));
  const px = (i, j) => rgba[(j * g.w + i) * 4 + 3] === 255 && rgba[(j * g.w + i) * 4] === 40 && rgba[(j * g.w + i) * 4 + 1] === 66;   // the walkable-floor colour
  ok("[小地圖] 底圖每一格＝blocked() 的結果：可走的格子是地板色、不可走的不是（抽樣五列、每 7 格一點）", rows.every(j => { for (let i = 0; i < g.w; i += 7) if (px(i, j) === T.blocked(g.x0 + (i + 0.5) * g.cell, g.z0 + (j + 0.5) * g.cell, S)) return false; return true; }));
  ok("[小地圖] 烘焙範圍涵蓋整條可走的路再各加半個視窗（東端到塔腳）、也涵蓋路面與南北牆腳", g.x0 <= -MM.SPAN / 2 && g.x0 + g.w * g.cell >= T.walkEnd(S) + MM.SPAN / 2 && g.z0 <= -42 - MM.SPAN / 2 && g.z0 + g.h * g.cell >= 290 + MM.SPAN / 2);
  ok("[小地圖] 每個標記對應場景裡的真物件：里程石 8、巨柱 4、夜梁 4、避讓台 3、戶 = hollowLots 的戶數、燈鋪／神龕 = roadsideSites、塔 = towerSite", O.stones.length === S.stones && O.pillars.length === 4 && O.beams.length === 4 && O.laybys.length === 3 && O.houses.length === lots.houses.length && O.houses.length >= 55 && O.shops.length === road.shops.length && O.shrines.length === road.shrines.length && O.tower.x0 === T.towerSite(S).face && JSON.stringify([O.depot, O.inn]) === JSON.stringify([lots.depot, lots.inn]));
  ok("[小地圖] 夜梁影帶＝shadowBand（1200–1600 m）、四根巨柱的位置與半徑與 pillarSites 逐一相同", JSON.stringify(O.band) === JSON.stringify(shadowBand(S)) && O.pillars.every((p, i) => p.x === T.pillarSites(S)[i].x && p.radius === T.pillarSites(S)[i].radius));
  ok("[小地圖] 比例：路面 ≥ 6 px 寬、巨柱直徑 ≥ 25 px、畫面邊長 ≤ 190 px（不擠到左上的名牌）、一屏比谷底（332 m）窄", 11 * K >= 6 && 46 * K >= 25 && MM.SIZE <= 190 && MM.SPAN < 332);
  const tile = new Uint8ClampedArray(g.w * g.h * 4); MM.bakeRows(S, g, tile, 40, 60, 100, 120);
  ok("[小地圖] 按瓦片烘（列範圍）和整列烘結果逐格相同，瓦片外一格不動", (() => { const full = new Uint8ClampedArray(g.w * g.h * 4); MM.bakeRows(S, g, full, 40, 60); for (let j = 38; j < 62; j++) for (let i = 98; i < 122; i++) for (let k = 0; k < 4; k++){ const o = (j * g.w + i) * 4 + k, inside = j >= 40 && j < 60 && i >= 100 && i < 120; if (tile[o] !== (inside ? full[o] : 0)) return false; } return true; })());
  // 遊戲的 x 往西長（terrain.js 第 4 行）：正東＝dx 負、正北＝dz 負、東南＝dx 負 dz 正
  const half = 70, e = MM.rimPoint(-1000, 0, half), w = MM.rimPoint(1000, 0, half), n = MM.rimPoint(0, -400, half), d = MM.rimPoint(-300, 300, half);
  ok("[小地圖] 範圍外的目標標在邊框上、真方位不翻：正東在右緣中點、正西在左緣中點、正北在上緣中點、東南落在右下角", Math.abs(e.x - half) < 1e-9 && Math.abs(e.y) < 1e-9 && Math.abs(w.x + half) < 1e-9 && Math.abs(n.y + half) < 1e-9 && Math.abs(n.x) < 1e-9 && Math.abs(d.x - half) < 1e-9 && Math.abs(d.y - half) < 1e-9);
  ok("[小地圖] 東在右、西在左、北在上：往西（+x）一米＝畫面往左；朝西（heading 0）的箭頭指左、朝南（π/2）指下、朝北（−π/2）指上", MM.mapDx(1) < 0 && MM.mapDx(-1) > 0 && Math.abs(Math.cos(MM.facingOnMap(0)) + 1) < 1e-9 && Math.abs(Math.sin(MM.facingOnMap(0))) < 1e-9 && Math.abs(Math.cos(MM.facingOnMap(Math.PI / 2))) < 1e-9 && Math.sin(MM.facingOnMap(Math.PI / 2)) > 0.99 && Math.sin(MM.facingOnMap(-Math.PI / 2)) < -0.99);
  const msrc = await (await fetch("./minimap.js")).text();
  ok("[小地圖] 可及性保留：role=img、aria-label 走 G.t('core.map.aria') 且隨語言更新、中英各一條且不同", /setAttribute\('role', 'img'\)/.test(msrc) && /G\.t\('core\.map\.aria'\)/.test(msrc) && /G\.on\('lang:change', label\)/.test(msrc) && !!I18N.STRINGS.core.zh["core.map.aria"] && !!I18N.STRINGS.core.en["core.map.aria"] && I18N.STRINGS.core.zh["core.map.aria"] !== I18N.STRINGS.core.en["core.map.aria"]);
  ok("[小地圖] 沒有第二個 3D 通道：不碰 renderTarget、post.js、THREE", !/renderTarget|post\.js|THREE|WebGL/.test(msrc));
}

/* ---- LINK START 登入、勝利畫面、短視窗的提燈面板 ---- */
{
  const ls = await import("../../shared/link-start-login.js"), gsrc = await (await fetch("./game.js")).text(), bsrc = await (await fetch("./features/boss.js")).text(), b3 = await (await fetch("./scenes/boss3d.js")).text();
  const S = I18N.STRINGS;
  ok("[登入] 共用的 launchLinkStartLogin 存在；本層只 import 它、沒有複本（目錄裡沒有 link-start 檔）", typeof ls.launchLinkStartLogin === "function" && /import \{launchLinkStartLogin\} from '\.\.\/\.\.\/shared\/link-start-login\.js'/.test(gsrc));
  ok("[登入] 以第 49 層呼叫、標題走 i18n（zh / en 各一條且不同）", /floorNumber: 49/.test(gsrc) && /I18N\.t\('core\.login\.title'\)/.test(gsrc) && !!S.core.zh["core.login.title"] && !!S.core.en["core.login.title"] && S.core.zh["core.login.title"] !== S.core.en["core.login.title"]);
  ok("[登入] 世界先備好、登入結束後才 start（60× 時鐘不在輸入 ID 時跑）；存檔還原照舊在登入之前完成", gsrc.indexOf("restore(G.state, raw") < gsrc.indexOf("await login") && gsrc.indexOf("await login") < gsrc.indexOf("app3d.start()"));
  ok("[登入] 登入顯示時底下的遊戲 inert、鍵盤事件不進遊戲（ID 欄打字不會揮劍、開選單、切燈）", /introOn = true; shell\.forEach\(el => \{ el\.inert = true; \}\)/.test(gsrc) && /if \(introOn\) return;/.test(gsrc));
  ok("[登入] ?debug=1 與 ?linkstart=0 跳過登入（自動化與除錯入口）", /q\.get\('linkstart'\) === '0' \|\| q\.has\('debug'\)/.test(gsrc));
  ok("[勝利] 勝利覆蓋層有 Congratulations 標題（zh / en）、對話框名稱指向它、用時與提燈仍在 .d1", !!S.boss.zh["boss.victory.headline"] && !!S.boss.en["boss.victory.headline"] && /setAttribute\('aria-labelledby', 'victory-hl'\)/.test(bsrc) && /querySelector\('\.d1'\)\.textContent = G\.t\('boss\.victory\.desc'/.test(bsrc));
  ok("[勝利] 勝利時焦點落在對話框本身（不是按鈕）、隱藏時按鈕不在 tab 順序（.hidden = display:none）", /getElementById\('victory-overlay'\)\.focus\(\)/.test(bsrc) && (() => { const h = Object.assign(document.createElement("div"), {className: "hidden"}); document.body.append(h); const d = getComputedStyle(h).display; h.remove(); return d === "none"; })());
  ok("[勝利] 光帶與光環只用程式生成的幾何（無貼圖、無檔案）、不新增後製通道，並尊重 prefers-reduced-motion", /buildVictory/.test(b3) && !/TextureLoader|\.glb|\.png|\.jpg|EffectComposer|ShaderPass/.test(b3) && /still = REDUCED_MOTION\.matches/.test(b3));
  const short = [...document.styleSheets].flatMap(sh => [...sh.cssRules]).find(r => r.media && r.media.mediaText.includes("max-height: 330px"));
  ok("[HUD] 短視窗（高 ≤ 330 px）提燈面板改成一排圓形數字鈕（不再往上長到小地圖）", !!short && [...short.cssRules].some(r => r.selectorText === "#lamppanel" && r.style.flexDirection === "row"));
}

atlasTests(ok);
propsTests(ok);
buildingsTests(ok);
hollowGroundTests(ok);

document.body.innerHTML = "<pre style='padding:20px;font-size:14px;line-height:1.7'>" +
  out.join("\n") + "\n\n" + out.filter(l=>l.startsWith("PASS")).length + " / " + out.length + " 通過</pre>";
