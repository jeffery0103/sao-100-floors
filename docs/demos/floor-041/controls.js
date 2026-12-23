import * as T from './three.module.min.js'

const $ = (s) => document.querySelector(s),
  { sin, cos } = Math,
  V = T.Vector3
export const WALK_SPEED = 10.2
const RUN_SPEED = 18

// Keyboard, pointer and touch-stick input. A dialog that is open keeps its own keys.
export function bindControls({ canvas, cam, view, ground, cats, cueJump, changeLight, comparisons, plan, meter, panel, mio }) {
  const { state, mode, select, warp, visit, inspectCat, flyMode, nextSurvey, toggle, resetControls } = view
  const { free, passable, surfaceY, landmarkAt } = ground
  const train = $('#train')
  let stick = null
  for (const b of $('#vertical').children) {
    b.onpointerdown = (e) => {
      b.setPointerCapture(e.pointerId)
      state.lift = Number(b.value)
    }
    b.onlostpointercapture = b.onpointerup = b.onpointercancel = () => (state.lift = 0)
  }
  onkeydown = (e) => {
    if (plan.open || train.open) return
    if (e.code==='KeyP' && !e.ctrlKey && !e.metaKey && !e.altKey){
      if(!e.repeat) meter.toggle()
      return
    }
    if (e.code === 'KeyO' && !e.ctrlKey && !e.metaKey && !e.altKey && mio.panel.hidden) {
      if (!e.repeat) panel.toggle()
      return
    }
    if (e.target.closest?.('#lighting-panel,select')) return
    if (!mio.panel.hidden) {
      if (e.code === 'Escape') mio.leave.click()
      return
    }
    state.keys[e.code] = true
    if (e.repeat) return
    if (/^Digit[1-9]$/.test(e.code)) warp(Number(e.code.slice(-1)) - 1)
    if (
      !['ArrowLeft', 'ArrowRight'].includes(e.code) &&
      ['KeyW', 'KeyS', 'KeyA', 'KeyD'].includes(e.code) &&
      (state.air || state.closeCat >= 0)
    )
      mode(false)
    if (e.code === 'KeyL') changeLight()
    comparisons.get(e.code)?.click()
    if (e.code === 'KeyM') mode(!state.air)
    if (e.code === 'KeyH' || (state.hidden && e.code === 'Escape')) toggle()
    if (e.code === 'KeyF') flyMode()
    if (e.code === 'KeyV') nextSurvey()
    if (state.flying && e.code === 'Escape') mode(false)
    if (e.code === 'KeyR') warp(0)
    if (e.code === 'KeyC') state.closeCat < 0 ? inspectCat() : mode(false)
    if (e.code === 'KeyJ' && state.closeCat >= 0) cueJump(cats[state.closeCat])
    if (state.closeCat >= 0 && (e.code === 'ArrowRight' || e.code === 'ArrowLeft'))
      inspectCat(state.closeCat + (e.code === 'ArrowRight' ? 1 : -1))
    if (state.closeCat >= 0 && e.code === 'Escape') mode(false)
  }
  onkeyup = (e) => (state.keys[e.code] = false)
  window.onblur = resetControls
  canvas.onpointerdown = (e) => {
    if (state.hidden && !state.flying) {
      toggle()
      return
    }
    if (state.air) {
      const ray = new T.Raycaster()
      ray.setFromCamera({ x: 2 * e.clientX / innerWidth - 1, y: 1 - 2 * e.clientY / innerHeight }, cam)
      const target = new V()
      for (let i = 0; i < 6; i++) {
        ray.ray.at((target.y - ray.ray.origin.y) / ray.ray.direction.y, target)
        target.y = surfaceY(target.x, target.z)
      }
      if (free(target.x, target.z)) visit(target.x, target.z)
    }
    if (state.air) return
    canvas.setPointerCapture(e.pointerId)
    state.drag = [e.clientX, e.clientY, e.pointerId]
    if (state.hidden) state.drag.tap = true
  }
  canvas.onpointermove = (e) => {
    if (state.drag && e.pointerId === state.drag[2] && !state.air) {
      if (state.closeCat >= 0) {
        state.orbit -= (e.clientX - state.drag[0]) * 0.007
        state.elev = T.MathUtils.clamp(state.elev + (e.clientY - state.drag[1]) * 0.004, -0.105, 1.44)
      } else {
        state.yaw -= (e.clientX - state.drag[0]) * 0.005
        state.pitch = T.MathUtils.clamp(
          state.pitch - (e.clientY - state.drag[1]) * 0.004,
          state.flying ? -1.563 : -1.32,
          state.flying ? 1.563 : 1.2,
        )
      }
      state.drag = [e.clientX, e.clientY, e.pointerId]
    }
  }
  canvas.onpointerup = () => {
    if (state.drag?.tap) toggle()
    state.drag = null
  }
  canvas.onpointercancel = () => (state.drag = null)
  let pad = $('#stick')
  pad.onpointerdown = (e) => {
    pad.setPointerCapture(e.pointerId)
    stick = e.pointerId
    pad.onpointermove(e)
  }
  pad.onpointermove = (e) => {
    if (e.pointerId !== stick) return
    let b = pad.getBoundingClientRect(),
      x = e.clientX - b.left - 51,
      y = e.clientY - b.top - 51,
      k = Math.max(32, Math.hypot(x, y))
    state.joy = [x / k, -y / k]
    $('#dot').style.transform = 'translate(' + state.joy[0] * 32 + 'px,' + -state.joy[1] * 32 + 'px)'
  }
  pad.onpointerup = pad.onpointercancel = () => {
    state.joy = [0, 0]
    stick = null
    $('#dot').style.transform = ''
  }
  // Move the walking or flying camera by one frame of held input.
  return function move(dt) {
    let dx = (state.keys.KeyD || state.keys.ArrowRight ? 1 : 0) - (state.keys.KeyA || state.keys.ArrowLeft ? 1 : 0) + state.joy[0],
      dz = (state.keys.KeyW || state.keys.ArrowUp ? 1 : 0) - (state.keys.KeyS || state.keys.ArrowDown ? 1 : 0) + state.joy[1]
    const fast = state.keys.ShiftLeft || state.keys.ShiftRight
    cam.rotation.set(state.pitch, state.yaw, 0, 'YXZ')
    if (state.flying) {
      const up = (state.keys.KeyE || state.keys.Space ? 1 : 0) - (state.keys.KeyQ ? 1 : 0) + state.lift
      const delta = new V(dx, 0, -dz).applyQuaternion(cam.quaternion)
      delta.y += up
      const distance = (fast ? 36 : WALK_SPEED) * dt
      cam.position.addScaledVector(delta, distance / Math.max(1, delta.length()))
    } else {
      const distance = ((fast ? RUN_SPEED : WALK_SPEED) * dt) / Math.max(1, Math.hypot(dx, dz))
      // Keep thin railings solid even when running at low frame rates.
      const steps = Math.max(1, Math.ceil(distance / 0.16))
      const vx = (distance * (dx * cos(state.yaw) - dz * sin(state.yaw))) / steps
      const vz = (-distance * (dx * sin(state.yaw) + dz * cos(state.yaw))) / steps
      for (let step = 0; step < steps; step++) {
        if (passable(state.pos.x + vx, state.pos.z, surfaceY(state.pos.x, state.pos.z))) state.pos.x += vx
        if (passable(state.pos.x, state.pos.z + vz, surfaceY(state.pos.x, state.pos.z))) state.pos.z += vz
      }
      cam.position.copy(state.pos)
      cam.position.y += surfaceY(state.pos.x, state.pos.z)
      const place = landmarkAt(state.pos.x, state.pos.z)
      if (state.active !== place) select(place)
    }
  }
}
