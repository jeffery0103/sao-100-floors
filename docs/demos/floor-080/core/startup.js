const MESSAGES = {
  model: "無法下載或讀取地形模型。請檢查網路後重試。",
  world: "無法建立可行走的地形。請重試。",
  graphics: "無法準備遊戲畫面。請重試。",
};

export class StartupError extends Error {
  constructor(stage, status, cause, programCount = 0) {
    super(stage + ": " + status, { cause });
    this.stage = stage;
    this.status = status;
    this.programCount = programCount;
  }
}

export function withDeadline(work, ms, onTimeout) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(onTimeout()), ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

export async function loadRequiredModel(url, parse, { timeoutMs = 15000, fetchModel = fetch } = {}) {
  const controller = new AbortController();
  try {
    return await withDeadline((async () => {
      const response = await fetchModel(url, { signal: controller.signal });
      if (!response.ok) throw new StartupError("model", "http-" + response.status);
      const data = await response.arrayBuffer();
      controller.signal.throwIfAborted();
      return parse(data);
    })(), timeoutMs, () => {
      controller.abort();
      return new StartupError("model", "timeout");
    });
  } catch (error) {
    throw error instanceof StartupError ? error : new StartupError("model", "invalid", error);
  }
}

function readVertex(position, index, offset, limit, point) {
  const i = index ? index.getX?.(offset) : offset;
  if (!Number.isInteger(i) || i < 0 || i >= limit) return false;
  point.x = position.getX?.(i);
  point.y = position.getY?.(i);
  point.z = position.getZ?.(i);
  return Number.isFinite(point.x) && Number.isFinite(point.y) && Number.isFinite(point.z);
}

function hasDrawableTriangle(node) {
  if (!node?.isMesh || !node.geometry) return false;
  const { attributes, index, drawRange } = node.geometry;
  const position = attributes?.position;
  if (position?.itemSize !== 3 || !Number.isSafeInteger(position.count) || position.count < 3) return false;
  let limit = position.count;
  if (index !== null) {
    if (index?.itemSize !== 1 || index.normalized) return false;
    const { array } = index;
    if (!(array instanceof Uint8Array || array instanceof Uint16Array || array instanceof Uint32Array)
        || index.count !== array.length) return false;
    // WebGL2 保留索引型別的最大值作為 primitive restart。
    limit = Math.min(limit, 2 ** (8 * array.BYTES_PER_ELEMENT) - 1);
  }
  const { start, count } = drawRange ?? {};
  if (!Number.isSafeInteger(start) || start < 0 || (count !== Infinity && !Number.isSafeInteger(count))) return false;
  const end = Math.min(start + count, index ? index.count : position.count);
  const a = {}, b = {}, c = {};
  for (let i = start; i + 2 < end; i += 3) {
    if (!readVertex(position, index, i, limit, a) || !readVertex(position, index, i + 1, limit, b)
        || !readVertex(position, index, i + 2, limit, c)) return false;
    // 叉積為零的三點重合或共線，繼續找下一面。
    const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z;
    const u = c.x - a.x, v = c.y - a.y, w = c.z - a.z;
    if (y * w !== z * v || z * u !== x * w || x * v !== y * u) return true;
  }
  return false;
}

export function requireWorldGeometry(scene) {
  for (const name of ["slab_and_rim", "helios_outpost"]) {
    if (!hasDrawableTriangle(scene?.getObjectByName?.(name))) {
      throw new StartupError("model", "missing-geometry");
    }
  }
}

export function createLoadScreen(doc, reload) {
  const mask = doc.getElementById("f80Loading");
  const text = doc.getElementById("f80LoadingText");
  const retry = doc.getElementById("f80LoadingRetry");
  let status = "loading";
  let retrying = false;
  retry.addEventListener("click", () => {
    if (status !== "failed" || retrying) return;
    retrying = true;
    retry.disabled = true;
    reload();
  });
  return {
    get status() { return status; },
    progress(message) {
      if (status === "loading") text.textContent = message;
    },
    reveal() {
      if (status !== "loading") return false;
      status = "ready";
      mask.classList.add("done");
      return true;
    },
    fail(error) {
      if (status !== "loading") return false;
      status = "failed";
      mask.classList.add("failed");
      for (const item of doc.querySelectorAll(".sao-ls-overlay, #toggleUi, #toggleHud, #ui, #hud")) item.inert = true;
      text.textContent = MESSAGES[error?.stage] ?? MESSAGES.graphics;
      retry.hidden = false;
      retry.focus({ preventScroll: true });
      return true;
    },
  };
}

// Three r170 建立 program 是同步的。記錄新增、重新引用及材質的目前 program，
// 同時涵蓋快取命中與同一材質的不同幾何版本。
function submit(renderer, target, object, camera, lightScene, parallel) {
  const previous = renderer.getRenderTarget();
  const before = new Map(renderer.info.programs.map((p) => [p, p.usedTimes]));
  let ready, pendingMaterials;
  const compile = renderer.compile;
  try {
    renderer.setRenderTarget(target);
    if (parallel) {
      // Three r170 的 compileAsync 同步向 compile 取 Set，清空它便能停止逾時後的內部輪詢。
      renderer.compile = function (...args) {
        pendingMaterials = compile.apply(this, args);
        return pendingMaterials;
      };
    }
    ready = parallel ? renderer.compileAsync(object, camera, lightScene) : renderer.compile(object, camera, lightScene);
  } catch (error) {
    pendingMaterials?.clear();
    throw error;
  } finally {
    if (parallel) renderer.compile = compile;
    renderer.setRenderTarget(previous);
  }
  const programs = new Set(renderer.info.programs.filter((p) => !before.has(p) || before.get(p) !== p.usedTimes));
  object.traverse((item) => {
    if (!(item.isMesh || item.isPoints || item.isLine || item.isSprite) || !item.material) return;
    for (const mat of [].concat(item.material)) {
      const program = renderer.properties.get(mat).currentProgram;
      if (program) programs.add(program);
    }
  });
  return { ready, programs, pendingMaterials };
}

export function compilePrograms(renderer, target, object, camera, lightScene, { parallel, timeoutMs, onSubmit }) {
  let programs = new Set();
  try {
    const submission = submit(renderer, target, object, camera, lightScene, parallel);
    programs = submission.programs;
    onSubmit?.(programs);
    const gl = renderer.getContext();
    const checkLink = () => {
      if (!programs.size) throw new StartupError("graphics", "missing-program");
      for (const p of programs) {
        if (gl.getProgramParameter(p.program, gl.LINK_STATUS) !== true) {
          throw new StartupError("graphics", "link-failed", undefined, programs.size);
        }
      }
      return { programCount: programs.size };
    };
    if (!parallel) return checkLink();

    // compileAsync 只等材質目前的 program。多個幾何版本須各自確認完成，再查 LINK_STATUS。
    const ext = renderer.extensions.get("KHR_parallel_shader_compile");
    let expired = false, poll;
    const checked = Promise.resolve(submission.ready).then(() => new Promise((resolve, reject) => {
      const inspect = () => {
        if (expired) return;
        try {
          if ([...programs].some((p) => !gl.getProgramParameter(p.program, ext.COMPLETION_STATUS_KHR))) {
            poll = setTimeout(inspect, 10);
          } else {
            resolve(checkLink());
          }
        } catch (error) { reject(error); }
      };
      inspect();
    }));
    return withDeadline(checked, timeoutMs, () => new StartupError("graphics", "timeout", undefined, programs.size))
      .catch((error) => {
        throw error instanceof StartupError ? error : new StartupError("graphics", "compile-failed", error, programs.size);
      })
      .finally(() => {
        expired = true;
        clearTimeout(poll);
        submission.pendingMaterials?.clear();
      });
  } catch (error) {
    throw error instanceof StartupError ? error : new StartupError("graphics", "compile-failed", error, programs.size);
  }
}
