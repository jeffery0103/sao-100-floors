// 只調整 WebGL 畫布。文字、按鈕依舊使用 CSS 像素。
export function screenBudget(
  w,
  h,
  dpr,
  quality,
  budget,
  touch = matchMedia('(pointer: coarse)').matches,
) {
  const mobile = w < 800 || touch;
  const cap =
    quality === 'high'
      ? mobile
        ? 1800000
        : 4194304
      : quality === 'eco' || budget < 0.75
        ? 950000
        : mobile
          ? 950000
          : 2600000;
  return Math.min(dpr, mobile ? 1.25 : 1.55, Math.sqrt(cap / Math.max(1, w * h)));
}

// 主場景含陰影。整幀另含平面倒影、後製。只在 ?perf=1 產生畫面文字。
export function performanceMeter(renderer) {
  const { info, domElement: canvas } = renderer;
  const enabled = new URLSearchParams(location.search).get('perf') === '1';
  const hud = enabled ? document.createElement('output') : null;
  if (hud) {
    hud.id = 'perf';
    document.body.append(hud);
  }
  let snapshot = {},
    updated = -Infinity;
  return {
    read: () => ({ ...snapshot }),
    record(view, quality, budget, main) {
      const { calls, triangles } = info.render;
      Object.assign(snapshot, {
        view,
        quality,
        budget,
        width: canvas.width,
        height: canvas.height,
        mainCalls: main?.calls ?? calls,
        mainTriangles: main?.triangles ?? triangles,
        calls,
        triangles,
        programs: info.programs.length,
        textures: info.memory.textures,
        geometries: info.memory.geometries,
      });
      if (!hud) return;
      const now = performance.now();
      if (now - updated < 400 && hud.dataset.view === view) return;
      updated = now;
      hud.dataset.view = view;
      hud.textContent = [
        view + '  ' + canvas.width + '×' + canvas.height + '  ' + quality + ' ×' + budget,
        'Main ' + snapshot.mainCalls + ' / ' + snapshot.mainTriangles,
        'Total ' + calls + ' / ' + triangles,
        'Tex ' + snapshot.textures + '  Geo ' + snapshot.geometries + '  GL ' + snapshot.programs,
      ].join('\n');
    },
  };
}
