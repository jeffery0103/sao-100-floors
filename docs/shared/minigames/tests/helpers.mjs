// 測試用：以固定 50ms 推進並在每步呼叫 bot。
export function run(g, bot, max = 120) {
  for (let t = 0; t < max && !g.done; t += 0.05) { bot(g.state, g); g.step(0.05); }
  return g.result();
}
