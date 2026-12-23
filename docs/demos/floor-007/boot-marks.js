// boot-marks.js — 開場標記（performance.mark 時間線）
// 只做量測標記，不改載入流程：compileAsync 預熱與大廳延遲建構為既有實作，不在此重做。
// boot generator 佇列：任務以 generator 分段 yield，runBoot 以時間預算推進
// （步行期 2ms、選單期 6-8ms），分批期間不卡互動。
export function createBootQueue() {
  const queue = [];
  return {
    push(task) { queue.push(typeof task === 'function' && task.constructor?.name === 'GeneratorFunction' ? task() : task); },
    get size() { return queue.length; },
    runBoot(budgetMs = 2) {
      const start = performance.now();
      while (queue.length && performance.now() - start < budgetMs) {
        const task = queue[0];
        if (task && typeof task.next === 'function') {
          if (task.next().done) queue.shift();
        } else { queue.shift(); task?.(); }
      }
      return queue.length;
    },
    drain() { while (queue.length) this.runBoot(1e9); },
  };
}

export function createBootMarks(t0 = performance.now()) {
  const marks = {};
  return {
    t0,
    marks,
    mark(name) {
      try { performance.mark('f007:' + name); } catch {}
      marks[name] = Math.round(performance.now() - t0);
      return marks[name];
    },
    timeline() { return { ...marks }; },
  };
}
