// 本機記住的玩家名稱：登入過一次就記著，略過登入動畫時從這裡拿。
// 只用自己的鍵；儲存區不能用時當作沒記住，不出錯。

export const SESSION_KEY = 'aincrad-shell.session.v1';
const MAX_LENGTH = 64; // 照字數算

const valid = (name) => typeof name === 'string' && name.trim() !== '' && [...name].length <= MAX_LENGTH;

export function createSessionStore({ storage } = {}) {
  try {
    // 瀏覽器擋住儲存時，光是讀 localStorage 這個屬性就會丟錯
    if (storage === undefined) storage = globalThis.localStorage;
  } catch { storage = null; }
  return {
    load() {
      try {
        const name = JSON.parse(storage?.getItem(SESSION_KEY) ?? 'null')?.playerId;
        return valid(name) ? name : null;
      } catch { return null; }
    },
    remember(playerId) {
      if (!storage || !valid(playerId)) return false;
      try { storage.setItem(SESSION_KEY, JSON.stringify({ playerId })); return true; } catch { return false; }
    },
  };
}
