// 單手直劍的四招劍技。集中在這個檔，上游共用劍技上線後只換這裡（上游分工公告，Discussion #700）。
// 時間換算自上游 systems/skills/sword-skills/ 的 60 FPS 格數；倍率以普通攻擊平均單擊為 1。
// 音速衝擊與水平四方斬的倍率照上游，其餘兩招上游沒有寫，是試作值。沒有冷卻，代價是出招到收招都不能動。
// name、note 是中文備援；畫面上的文字以 i18n 為準。
export const SKILLS = {
    slant: { name: '斜斬', key: '1', t: .6, hits: [[.25, 1.6]], step: .9, note: '快，硬直短' },
    sonic_leap: { name: '音速衝擊', key: '2', t: .65, hits: [[.35, 1.65]], leap: 5, from: .17, note: '躍進 5 m' },
    vertical_arc: { name: '垂直弧形斬', key: '3', t: .93, hits: [[.32, 1.4], [.45, 1.9]], step: .9, note: '兩連擊' },
    horizontal_square: { name: '水平四方斬', key: '4', t: 1.6, hits: [[.35, 1.49], [.53, 1.49], [.72, 1.71], [.94, 3.31]], step: .35, note: '四連擊，硬直長' },
};
