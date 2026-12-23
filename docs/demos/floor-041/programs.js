import * as T from './three.module.min.js'

// Rendering links each new program and waits for it before the next one. Start
// every link first, so the driver can use its own threads, and then wait once.
export async function linkPrograms(renderer, scene, camera) {
  const target = new T.WebGLRenderTarget(1,1), waits = []
  renderer.setRenderTarget(target)
  for (const material of renderer.compile(scene,camera))
    waits.push(renderer.properties.get(material).currentProgram)
  renderer.setRenderTarget(null)
  target.dispose()
  const pending = new Set(waits), start = performance.now()
  // A timer keeps the loading bar moving. Never hold up the scene for a driver
  // that does not report completion.
  while (performance.now()-start<20000) {
    for (const program of pending) if (program.isReady()) pending.delete(program)
    if (!pending.size) break
    await new Promise(resolve=>setTimeout(resolve,10))
  }
}
