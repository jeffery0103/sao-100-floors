// Injected before page scripts. Counts every render pass of a frame, so post
// effects and shadow passes are included. Reads window.__demo set by the floor.
(() => {
  const state = { frames: [], patched: null, frame: null };
  const begin = () => ({ t: performance.now(), calls: 0, triangles: 0 });
  function patch(renderer) {
    if (state.patched === renderer) return;
    state.patched = renderer;
    const render = renderer.render.bind(renderer);
    renderer.render = (...args) => {
      const before = [renderer.info.render.calls, renderer.info.render.triangles];
      const out = render(...args);
      // With autoReset each pass restarts counters; take what this pass added.
      const auto = renderer.info.autoReset;
      state.frame.calls += auto ? renderer.info.render.calls : renderer.info.render.calls - before[0];
      state.frame.triangles += auto ? renderer.info.render.triangles : renderer.info.render.triangles - before[1];
      return out;
    };
  }
  function tick() {
    if (state.frame && (state.frame.calls || state.frame.triangles)) state.frames.push(state.frame);
    if (state.frames.length > 600) state.frames.splice(0, 300);
    state.frame = begin();
    const r = window.__demo?.renderer;
    if (r) patch(r);
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  window.__acceptance = {
    ready: () => !!(window.__demo?.renderer && window.__demo?.scene && window.__demo?.camera),
    reset() { state.frames = []; },
    async view(v) {
      const d = window.__demo;
      if (typeof d.setView === "function") await d.setView(v);
      else if (v.camera) {
        const { position: p, target: t } = v.camera;
        if (p) d.camera.position.set(p[0], p[1], p[2]);
        if (t) d.camera.lookAt(t[0], t[1], t[2]);
        d.camera.updateMatrixWorld?.();
      }
    },
    sample() {
      const f = state.frames;
      if (!f.length) return null;
      const gaps = f.slice(1).map((s, i) => s.t - f[i].t).sort((a, b) => a - b);
      return {
        frames: f.length,
        draw_calls: Math.max(...f.map(s => s.calls)),
        triangles: Math.max(...f.map(s => s.triangles)),
        frame_ms_p95: gaps.length ? gaps[Math.floor(gaps.length * 0.95)] : null,
      };
    },
    // Texture memory estimate: unique image sources on materials and compiled
    // uniforms, RGBA8 with a full mip chain (x4/3). Compressed formats are overestimated.
    textureMB() {
      const { renderer, scene } = window.__demo, seen = new Set();
      const add = v => { if (v?.isTexture && !v.isRenderTargetTexture && !v.isDepthTexture) seen.add(v.source ?? v); };
      scene.traverse(o => {
        for (const m of [o.material].flat()) {
          if (!m) continue;
          Object.values(m).forEach(add);
          for (const u of [m.uniforms, renderer.properties?.get?.(m)?.uniforms]) {
            for (const x of Object.values(u ?? {})) [x?.value].flat().forEach(add);
          }
        }
      });
      if (scene.background?.isTexture) add(scene.background);
      if (scene.environment?.isTexture) add(scene.environment);
      let bytes = 0;
      for (const s of seen) {
        const d = s.data ?? s.image;
        const w = d?.width ?? d?.[0]?.width, h = d?.height ?? d?.[0]?.height;
        if (w && h) bytes += w * h * 4 * 4 / 3 * (Array.isArray(d) ? d.length : 1);
      }
      return bytes / 1048576;
    },
  };
})();
