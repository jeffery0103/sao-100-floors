// 存檔服務：樓層只拿唯讀快照，用具名請求提出變更（RFC-0011 §2.7）。
// 後端可抽換。雛形只有 memory（展示直達用的隔離暫時進度，不動正式存檔）；
// 共用存檔（#386）發出後，再加一個把具名請求翻成 openSave().patch() 的後端。

const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

// 具名請求：名稱 → (文件, 內容, 呼叫者) → 新文件或丟出錯誤
const HANDLERS = {
  'flag.set'(doc, { name, value }, { floor }) {
    if (typeof name !== 'string' || !/^[a-z0-9_.-]{1,64}$/i.test(name)) throw new Error('旗標名稱不合法');
    if (!['string', 'number', 'boolean'].includes(typeof value)) throw new Error('旗標值只接受字串、數字或布林');
    const key = `f${String(floor).padStart(3, '0')}.${name}`; // 只能改本層的旗標
    doc.world_flags[key] = value;
  },
  'travel.commit'(doc, { floor, scene }) {
    doc.progression.current_floor = floor;
    doc.progression.safe_point = scene;
  },
};

export function memoryBackend() {
  let doc = { schema_version: '1.0', progression: { current_floor: null, safe_point: null }, world_flags: {} };
  return {
    kind: 'memory',
    persistent: false,
    async read() { return clone(doc); },
    async update(fn) { const next = clone(doc); fn(next); doc = next; return clone(doc); },
  };
}

export function createSaveService({ backend = memoryBackend(), log }) {
  const subs = new Set();
  let queue = Promise.resolve();
  return {
    get backend() { return backend.kind; },
    get persistent() { return backend.persistent; },
    // 每次掛載拿到一份限域的介面；離場後 revoke，晚到的請求改不到資料
    forMount({ floor, scene }) {
      let live = true;
      const api = {
        async snapshot() {
          const d = await backend.read();
          const prefix = `f${String(floor).padStart(3, '0')}.`;
          const flags = Object.fromEntries(Object.entries(d.world_flags).filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k.slice(prefix.length), v]));
          return Object.freeze({ floor, scene, flags, persistent: backend.persistent });
        },
        request(name, payload = {}) {
          if (!live) return Promise.resolve({ ok: false, status: 'revoked' });
          const h = HANDLERS[name];
          if (!h || name === 'travel.commit') return Promise.resolve({ ok: false, status: 'unsupported' });
          const run = queue.then(async () => {
            if (!live) return { ok: false, status: 'revoked' };
            try {
              await backend.update((d) => h(d, payload, { floor, scene }));
              for (const fn of subs) fn({ name, floor });
              return { ok: true, status: 'ok', persistent: backend.persistent };
            } catch (err) {
              log.warn(`[shell] 存檔請求 ${name} 被拒`, err);
              return { ok: false, status: 'rejected', reason: String(err?.message ?? err) };
            }
          });
          queue = run.catch(() => {});
          return run;
        },
      };
      return { api, revoke: () => { live = false; } };
    },
    // 只有主程式本身會呼叫（換層提交）
    async commitTravel(floor, scene) {
      await (queue = queue.then(() => backend.update((d) => HANDLERS['travel.commit'](d, { floor, scene }))).catch((e) => log.warn('[shell] 安全點保存失敗', e)));
    },
    onChange(fn) { subs.add(fn); return () => subs.delete(fn); },
  };
}
