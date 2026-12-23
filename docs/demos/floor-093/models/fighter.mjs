// 玩家與隊友的人形（sd-api §3 轉接層）。上游共用 Avatar（接入索引 S03）上線後只換這個檔。
// 目前沿用團長模型的「plain」版本：沒有翼、光環、主根，換髮色、衣色與甲色。
import { buildCaptain } from './captain.mjs';

const LOOK = {
  player: { hair: '#4a5160', hairDark: '#272c36', cloth: '#31405a', skirt: .42, armorTint: '#b9c8e6' },
  ally: { hair: '#7a6248', hairDark: '#453526', cloth: '#5a5138', skirt: .42, armorTint: '#e6d9b4' },
};

// 回傳和 buildCaptain 相同的介面：root、world、pose()、update()、reset()、sword、dispose()
export function createFighter({ role, env }) {
  const f = buildCaptain({ env, plain: true, short: true, ...LOOK[role] });
  f.root.name = 'fighter.' + role;
  return f;
}
