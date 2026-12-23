// AI-assisted original floor implementation for @Angus20030.
export const CELL = 8;
export const SIZE = 32;
export const STEP = 1 / 60;
export const MAX_HP = 100;
export const BOSS_HP = 500;
export const OUTER_RING_SAFE_RADIUS = 3.4;
export const PLAYER_START = [15, 0, 0];
export const BODY_CENTER = 0.89;
export const PALETTE = {
    sky: 0x25364c, fog: 0x43536c, dark: 0x202d43, stone: 0x526377,
    steel: 0x8199ad, bronze: 0xa76536, gold: 0xe8be72, cyan: 0x81e6ec,
    red: 0xe07852, plum: 0x7969b0, sun: 0xffd39e,
};
export const ZONES = [
    { name: '星穹王城', from: 1, to: 4, y: 0, end: 0, width: 3, type: 'town' },
    { name: '鉚火工棚', from: 5, to: 8, y: 0, end: 4, width: 2, type: 'forge' },
    { name: '三衡風橋', from: 9, to: 12, y: 4, end: 8, width: 1, type: 'bridge' },
    { name: '子午觀星台', from: 13, to: 16, y: 8, end: 11, width: 3, type: 'observatory' },
    { name: '配重井迷宮', from: 17, to: 22, y: 11, end: 14, width: 2, type: 'shaft' },
    { name: '鋼冠殿', from: 23, to: 28, y: 14, end: 14, width: 4, type: 'arena' },
    { name: '東側天梯', from: 29, to: 30, y: 14, end: 16, width: 1, type: 'exit' },
];
export const PHASES = [
    { name: '校準步', warning: '右肩下沉 · 擋住橫掃', windup: .95, reach: 5.6, damage: 15, recovery: 1.20 },
    { name: '外環啟動', warning: '警鐘兩響 · 進入內圈', windup: 1.15, reach: 10, damage: 19, recovery: 1.28 },
    { name: '配重倒置', warning: '導纜繃緊 · 離開軸線', windup: 1.08, reach: 13, damage: 21, recovery: 1.36 },
    { name: '拆下副軸', warning: '副軸刮地 · 拉開距離', windup: .91, reach: 7.5, damage: 23, recovery: 1.1 },
    { name: '歸零', warning: '羅盤三響 · 閃離衝撞線', windup: 1.12, reach: 16, damage: 26, recovery: 1.45 },
];
export const SPOTS = {
    gate: [8, 0], artisan: [43, -3], smith: [53, 6], wind: [75, 0],
    mirror: [116, -1], shortcut: [150, -16], worker: [157, -6],
    brake: [171, 0], arena: [211, 0], exit: [239, 0],
    records: [[32, -9], [104, 5], [136, -5]],
};
export function seedRandom(seed) {
    return () => {
        seed = (1664525 * seed + 1013904223) >>> 0;
        return seed / 4294967296;
    };
}
