// 0–3 沿用原本的圓廳深連結，4、5 分別插在兩次換階之間。
export const stages = [0, 1, 4, 2, 5, 3];
export function eggDuration(phase) {
  return phase === 4 ? 10 : phase === 5 ? 15 : 0;
}
export function shellState(phase, elapsed) {
  const duration = eggDuration(phase);
  if (!duration) return null;
  const age = Math.max(0, Math.min(duration, elapsed));
  const remaining = duration - age;
  const pulse = age % 1;
  const beat =
    (remaining <= 3 ? 1 : 0.45) *
    (Math.exp(-15 * pulse) + 0.45 * Math.exp(-30 * Math.abs(pulse - 0.19)));
  const split = 0.15 + 0.85 * Math.min(1, age / (duration - 0.72));
  const burst = Math.max(0, 1 - remaining / 0.72);
  return { dual: phase === 5, age, beat, split, burst, remaining, next: phase === 4 ? 2 : 3 };
}
