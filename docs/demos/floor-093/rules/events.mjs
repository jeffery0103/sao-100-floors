// 規則送給畫面的事件。規則用 say() 推進 g.events，區域每一步交給 HUD、閃光、音訊、鏡頭，然後清空。
// 消費者不認得的事件直接忽略。欄位以各處 say() 的呼叫為準。
export const say = (g, type, o = {}) => g.events.push({ type, ...o });
export const EVENTS = ['allySwing', 'bar', 'bind', 'bored', 'cut', 'damage', 'dim', 'dodge', 'echo', 'evade', 'gone', 'guard', 'hit', 'late', 'parry', 'root', 'rootGone', 'scatter', 'sealed', 'skill', 'skillEnd', 'skillHit', 'sleep', 'stagger', 'step', 'strike', 'sweep', 'swing', 'switch', 'switchBack', 'tankEnd', 'tele', 'trail', 'unbind', 'wake', 'win', 'lose'];
