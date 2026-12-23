// 三頭漩渦戰的台詞（原創）：以字幕顯示，不暫停戰鬥。
// 旁白（開場、階段、勝利）與回城台詞依序排隊；桐人、亞絲娜的喊聲有冷卻（同句 12 秒、任一喊聲間隔 5 秒）。
export const BOSS_LINES = [
 {
  "group": "opening",
  "event": "hall_enter",
  "speaker": "旁白",
  "cue": "鏡頭沿石脊推進",
  "text": "石脊到了盡頭，腳下的水卻還在往前走。"
 },
 {
  "group": "opening",
  "event": "floor_rings",
  "speaker": "旁白",
  "cue": "俯拍圓廳刻紋",
  "text": "水沿石縫繞了一圈，在三道深深的刮痕前停住。"
 },
 {
  "group": "opening",
  "event": "heads_rise",
  "speaker": "旁白",
  "cue": "由水面抬至鰭冠",
  "text": "三顆蛇頭從白霧裡升起，第一雙紅眼已經盯住了你。"
 },
 {
  "group": "phase1",
  "event": "combat_start",
  "speaker": "旁白",
  "cue": "切回玩家視角",
  "text": "三條長頸交錯探出，先聽哪一顆頭吸氣。"
 },
 {
  "group": "phase1",
  "event": "first_windup",
  "speaker": "旁白",
  "cue": "點亮首擊部位標籤",
  "text": "迎著咬來的方向舉劍，抓準那一瞬就能彈開牠。"
 },
 {
  "group": "phase2",
  "event": "six_bars",
  "speaker": "旁白",
  "cue": "帶到外圈石槽",
  "text": "蛇身盤緊了，牠得靠右頭咬住石槽才能借力。"
 },
 {
  "group": "phase2",
  "event": "sweep_hint",
  "speaker": "旁白",
  "cue": "標出蛇的右頭與退路",
  "text": "攻破右頭能封住捲浪，趕不及就沿乾紋上高階。"
 },
 {
  "group": "kirito",
  "event": "parry",
  "speaker": "桐人",
  "cue": "成功彈開頭擊",
  "text": "擋開了，趁現在斬！"
 },
 {
  "group": "kirito",
  "event": "right_charge",
  "speaker": "桐人",
  "cue": "右頭開始借力",
  "text": "牠咬住了，斬右頭！"
 },
 {
  "group": "kirito",
  "event": "charge_broken",
  "speaker": "桐人",
  "cue": "蓄力被打斷",
  "text": "浪退了，跟我上！"
 },
 {
  "group": "kirito",
  "event": "three_bars",
  "speaker": "桐人",
  "cue": "最後三條血，節奏加快",
  "text": "間隔短了，別貪刀！"
 },
 {
  "group": "asuna",
  "event": "left_hiss",
  "speaker": "亞絲娜",
  "cue": "左頭短嘶",
  "text": "左頭要橫咬了！"
 },
 {
  "group": "asuna",
  "event": "neck_bubbles",
  "speaker": "亞絲娜",
  "cue": "頸根出現重生氣泡",
  "text": "看氣泡，那顆頭要回來了！"
 },
 {
  "group": "asuna",
  "event": "sweep_escape",
  "speaker": "亞絲娜",
  "cue": "捲浪蓄力仍在持續",
  "text": "踩乾的地方，上石階！"
 },
 {
  "group": "asuna",
  "event": "all_heads_down",
  "speaker": "亞絲娜",
  "cue": "三頭同時倒下",
  "text": "守住兩側，我攻軀幹！"
 },
 {
  "group": "victory",
  "event": "body_zero",
  "speaker": "旁白",
  "cue": "停止預警，切至頸根",
  "text": "最後一串氣泡破了，水面再也沒有鼓起來。"
 },
 {
  "group": "victory",
  "event": "exit_open",
  "speaker": "旁白",
  "cue": "沿退水方向望向出口",
  "text": "水從圓廳中央退去，露出通往上層的第一級石階。"
 },
 {
  "group": "victory",
  "event": "map_closeup",
  "speaker": "旁白",
  "cue": "特寫巡路圖的空白處",
  "text": "你在圖上添了一支朝上的箭頭，又在旁邊畫了一支回家的。"
 },
 {
  "group": "return",
  "event": "heqing",
  "speaker": "禾青",
  "cue": "北門木桶旁，指著桶沿",
  "text": "兩個孩子說好要比誰的鞋乾，出門前倒先把我這桶沿拍得全是泥。"
 },
 {
  "group": "return",
  "event": "cenzhou",
  "speaker": "岑舟",
  "cue": "回城時交給禾青的圖邊附言",
  "text": "四朵花我都畫上根了，這回誰要是走進湖裡，可得算他自己想游泳啦！"
 },
 {
  "group": "return",
  "event": "shaoheng",
  "speaker": "邵衡",
  "cue": "回城時夾在巡路圖裡的炭筆字條",
  "text": "你畫的回程箭頭我照著刻了，個子矮的也摸得到。"
 }
];
const SHOUT = new Set(['kirito', 'asuna']);
export const SHOUT_SAME = 12, SHOUT_ANY = 5, LINE_SEC = 3.2;

export class BossLines {
  constructor({ show = () => {}, now = () => performance.now() / 1000 } = {}) {
    this.show = show; this.now = now; this.queue = []; this.until = 0; this.once = new Set(); this.last = {}; this.lastShout = -1e9;
  }
  byEvent(ev) { return BOSS_LINES.find((l) => l.event === ev); }
  // 觸發一個事件：回傳是否排入。once=true 的事件整場只說一次
  fire(ev, { once = true } = {}) {
    const l = this.byEvent(ev); if (!l) return false;
    const t = this.now();
    if (SHOUT.has(l.group)) {
      if (t - (this.last[ev] ?? -1e9) < SHOUT_SAME || t - this.lastShout < SHOUT_ANY) return false;
      this.last[ev] = t; this.lastShout = t;
      this.queue.unshift(l); return true; // 喊聲插隊
    }
    if (once && this.once.has(ev)) return false;
    this.once.add(ev); this.queue.push(l); return true;
  }
  group(g) { for (const l of BOSS_LINES.filter((x) => x.group === g)) this.fire(l.event); }
  reset() { this.queue = []; this.once.clear(); this.last = {}; this.lastShout = -1e9; this.until = 0; }
  update() {
    const t = this.now();
    if (t < this.until || !this.queue.length) { if (t >= this.until && this.cur) { this.cur = null; this.show(null); } return; }
    this.cur = this.queue.shift(); this.until = t + LINE_SEC; this.show(this.cur);
  }
}
