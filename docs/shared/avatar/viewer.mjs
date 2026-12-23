// AI-assisted, human_reviewed: false. Loaded only when a resource is opened.
import * as T from 'three'
import { loadKiritoAvatar, WEAPON_PRESETS } from './kirito-rig.js'
import { getSmartGltfLoader } from '../models/rig-loader.js'

const loader = getSmartGltfLoader()
if (globalThis.avatarOffline) loader.manager.setURLModifier(globalThis.avatarOffline.resolve)
const styles = { RapierFlurry: 'lambent_light', IaidoSlash: 'crimson_katana', AxeHeavyCleave: 'battleaxe' }
function release(root) {
  const seen = new Set()
  function dispose(o) {
    if (o && !seen.has(o)) {
      seen.add(o)
      o.dispose?.()
    }
  }
  root.traverse((n) => {
    dispose(n.geometry)
    dispose(n.skeleton)
    for (const m of [n.material].flat().filter(Boolean)) {
      for (const t of Object.values(m)) if (t?.isTexture) dispose(t)
      dispose(m)
    }
  })
}
export function mount(stage, data, x, file) {
  const view = stage.querySelector('.viewport'),
    tools = stage.querySelector('.tools')
  const info = x.info,
    preset = WEAPON_PRESETS[info.preset]
  if (preset) {
    const target = document.querySelector('#mount')
    target.textContent =
      (preset.mountPoint === 'leftForeArm'
        ? '左前臂'
        : preset.style === 'crystal'
          ? '右手道具'
          : '右手預設') +
      ' · 長度 ' +
      preset.targetLength +
      ' m · 握點比例 ' +
      preset.gripRatio
  }
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75))
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(34, 1, 0.001, 5000)
  const hemi = new T.HemisphereLight(0xfffaff, 0xb9cce0, 2.05),
    sun = new T.DirectionalLight(0xfff1df, 2.3)
  sun.position.set(4, 7, 4)
  scene.add(hemi, sun)
  const back = new T.DirectionalLight(0xb5dcff, 1.8)
  back.position.set(-4, 3, -4)
  scene.add(back)
  const canvas = renderer.domElement,
    label = document.createElement('span')
  canvas.setAttribute('aria-label', '拖曳旋轉，滾輪縮放')
  view.replaceChildren(canvas, label)
  let seq = 0,
    avatar,
    group,
    skeleton,
    mixer,
    frame,
    playing = false,
    speed = 1,
    seconds = 0,
    duration = 0,
    clip,
    embedded,
    active = false
  let yaw = 0,
    pitch = 0.04,
    zoom = 1,
    anchor,
    radius = 1,
    disposed = false
  const center = new T.Vector3()
  function cameraAt() {
    const dist = (radius * zoom * 1.9) / Math.min(camera.aspect, 1)
    camera.position
      .set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
      .multiplyScalar(dist)
      .add(center)
    camera.lookAt(center)
    camera.near = dist / 120
    camera.far = dist * 120
    camera.updateProjectionMatrix()
  }
  const resize = new ResizeObserver(() => {
    const w = view.clientWidth,
      h = view.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    cameraAt()
  })
  resize.observe(view)
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    anchor = [e.clientX, e.clientY]
  }
  canvas.onlostpointercapture = () => (anchor = null)
  canvas.onpointermove = (e) => {
    if (!anchor) return
    yaw -= (e.clientX - anchor[0]) * 0.011
    pitch = T.MathUtils.clamp(pitch + (e.clientY - anchor[1]) * 0.009, -1.4, 1.4)
    anchor = [e.clientX, e.clientY]
  }
  const scale = (n) => (zoom = T.MathUtils.clamp(zoom * n, 0.3, 4))
  canvas.onwheel = (e) => {
    e.preventDefault()
    scale(Math.exp(e.deltaY * 0.001))
  }
  function clear() {
    playing = false
    active = false
    avatar?.dispose()
    mixer?.stopAllAction()
    for (const o of [group, skeleton])
      if (o) {
        scene.remove(o)
        release(o)
      }
    group = skeleton = avatar = mixer = embedded = null
    tools.replaceChildren()
  }
  function row() {
    const el = document.createElement('div')
    el.className = 'row'
    tools.append(el)
    return el
  }
  function button(parent, title, click) {
    const b = document.createElement('button')
    b.textContent = title
    b.onclick = () => click(b)
    parent.append(b)
    return b
  }
  function select(parent, name, items, v, onchange) {
    const el = document.createElement('select')
    el.setAttribute('aria-label', name)
    items.forEach(([k, t]) => el.add(new Option(t, k)))
    el.value = v
    el.onchange = () => onchange(el.value)
    parent.append(el)
    return el
  }
  let timeline, play, time
  function sync() {
    if (!timeline) return
    timeline.value = seconds
    play.textContent = playing ? '暫停' : '播放'
    time.textContent = seconds.toFixed(2) + ' / ' + duration.toFixed(2) + ' s'
  }
  function begin() {
    if (avatar) {
      avatar.playAction(clip.name, { fadeIn: 0, loop: true, duration })
      if (avatar.mixer)
        for (const c of avatar.animations) {
          const a = avatar.mixer.existingAction(c)
          if (a) {
            if (c.name === clip.name) a.time = 0
            a.stopFading()
            a.setEffectiveWeight(c.name === clip.name ? 1 : 0)
          }
        }
    } else if (mixer) {
      mixer.stopAllAction()
      mixer.clipAction(embedded).reset().play()
    }
    seconds = 0
  }
  function advance(delta) {
    const next = seconds + delta
    if (avatar)
      avatar.update(delta, {
        time: next,
        walkPhase: (next / duration) * Math.PI * 2,
        speed: clip.category === 'locomotion' && clip.name !== 'Idle' ? 0.6 : 0,
      })
    else mixer?.update(delta)
    seconds = next
  }
  function seek(t) {
    playing = false
    begin()
    const goal = Math.min(duration - 0.00001, Math.max(0, t))
    while (goal - seconds > 0.09) advance(0.09)
    advance(goal - seconds)
    sync()
  }
  function controls() {
    const r = row()
    play = button(r, '播放', () => {
      if (seconds >= duration - 0.0001) seek(0)
      playing = !playing
      sync()
    })
    const step = () => 1 / (clip?.cue?.fps || 24)
    button(r, '−1 格', () => seek(seconds - step()))
    button(r, '+1 格', () => seek(seconds + step()))
    select(
      r,
      '速度',
      [0.25, 0.5, 1, 1.5, 2].map((n) => [n, n + '×']),
      speed,
      (v) => (speed = Number(v)),
    )
    const bar = row()
    timeline = document.createElement('input')
    timeline.type = 'range'
    timeline.min = 0
    timeline.max = duration
    timeline.step = 'any'
    timeline.setAttribute('aria-label', '動畫秒數')
    timeline.oninput = () => seek(Number(timeline.value))
    time = document.createElement('small')
    bar.append(timeline, time)
    seek(0)
    playing = !matchMedia('(prefers-reduced-motion: reduce)').matches
    sync()
  }
  function frameModel() {
    group.updateMatrixWorld(true)
    const box = new T.Box3().setFromObject(group)
    box.getCenter(center)
    const size = box.getSize(new T.Vector3())
    radius = Math.max(size.x, size.y, size.z, 0.05)
    if (avatar) {
      center.set(0, 0.95, 0)
      radius = 2.2
    }
    zoom = 1
    cameraAt()
  }
  async function load(asset, action, rig = '46', weapon) {
    const id = ++seq
    clear()
    timeline = null
    clip = action
    label.textContent = '載入中…'
    try {
      let object, model, raw
      if (action) {
        const left = action.name.startsWith('Shield')
          ? 'paladin_shield'
          : action.category === 'dual'
            ? 'dark_repulser'
            : null
        const main = weapon ?? (styles[action.name] || 'elucidator')
        model = await loadKiritoAvatar({
          forceFallback: rig === '11',
          form:
            action.category === 'dual'
              ? 'dual'
              : ['combat', 'styles'].includes(action.category)
                ? 'combat'
                : 'relaxed',
          weaponPreset: main || null,
          offhandPreset: left,
          enableFallback: rig === '11',
        })
        if (!model) throw Error('角色載入失敗')
        object = model.group
      } else {
        raw = await loader.loadAsync(file(asset.path))
        object = raw.scene
      }
      if (id !== seq || disposed) {
        model?.dispose()
        release(object)
        return
      }
      group = object
      avatar = model
      scene.add(group)
      if (model && rig === '46' && !model.animations.some((c) => c.name === action.name))
        throw Error('找不到動作片段')
      frameModel()
      const cam = row()
      for (const [n, v] of [
        ['正面', 0],
        ['側面', Math.PI / 2],
        ['背面', Math.PI],
      ])
        button(cam, n, () => {
          yaw = v
          pitch = 0.04
          zoom = 1
        })
      button(cam, '＋', () => scale(0.8))
      button(cam, '−', () => scale(1.25))
      if (asset?.skins?.length || avatar) {
        skeleton = new T.SkeletonHelper(group)
        skeleton.visible = false
        skeleton.renderOrder = 100
        skeleton.material.depthTest = false
        scene.add(skeleton)
        button(cam, '骨架', (b) => {
          skeleton.visible = !skeleton.visible
          b.classList.toggle('active', skeleton.visible)
        })
      }
      const r = row()
      if (action) {
        label.textContent = action.zh + ' · ' + rig + ' 骨'
        select(
          r,
          '角色骨架',
          [
            ['46', '預設玩家 · 46 骨'],
            ['11', '降級玩家 · 11 骨'],
          ],
          rig,
          (v) => load(null, action, v, weapon),
        )
        select(
          r,
          '右手武器',
          [
            ['', '空手'],
            ...Object.values(WEAPON_PRESETS)
              .filter((p) => !p.mountPoint && p.style !== 'crystal')
              .map((p) => [p.id, p.label.split(' ')[0]]),
          ],
          weapon ?? (styles[action.name] || 'elucidator'),
          (v) => load(null, action, rig, v),
        )
        select(
          r,
          '試播動作',
          data.clips.map((c) => [c.name, c.zh]),
          action.name,
          (n) => {
            location.hash = 'item/' + encodeURIComponent('avatar@2/' + n)
          },
        )
        duration = action.duration
        controls()
      } else {
        label.textContent =
          (asset.low ? '遠距版' : '原始模型') + ' · ' + asset.triangles.toLocaleString() + ' 面'
        if (x.low)
          select(
            r,
            '模型精細度',
            [
              ['normal', '一般版'],
              ['low', '遠距版'],
            ],
            asset.low ? 'low' : 'normal',
            (v) => load(v === 'low' ? x.low : info),
          )
        for (const expr of asset.expressions)
          button(r, expr === 'Blink' ? '眨眼' : expr === 'Smile' ? '微笑' : expr, (b) => {
            const on = b.classList.toggle('active')
            group.traverse((n) => {
              const i = n.morphTargetDictionary?.[expr]
              if (i != null) n.morphTargetInfluences[i] = on ? 1 : 0
            })
          })
        if (raw.animations.length) {
          const choose = (n) => {
            embedded = raw.animations.find((a) => a.name === n)
            duration = embedded.duration
            timeline.max = duration
            seek(0)
            playing = true
            sync()
          }
          select(
            r,
            '模型內嵌動畫',
            raw.animations.map((c) => [c.name, c.name]),
            raw.animations[0].name,
            choose,
          )
          mixer = new T.AnimationMixer(group)
          embedded = raw.animations[0]
          duration = embedded.duration
          controls()
        }
      }
      active = true
    } catch (error) {
      if (seq === id) {
        clear()
        label.textContent = '無法載入，請核對檔案或 WebGL 支援'
        console.error(error)
      }
    }
  }
  let previous = performance.now()
  function tick(now) {
    if (disposed) return
    frame = requestAnimationFrame(tick)
    if (active) {
      if (playing) {
        const dt = Math.min(0.095, ((now - previous) / 1000) * speed)
        if (seconds + dt >= duration) {
          if (clip && !clip.loop) seek(duration)
          else {
            const t = seconds + dt - duration
            begin()
            advance(t)
          }
        } else advance(dt)
        sync()
      }
      cameraAt()
      renderer.render(scene, camera)
    }
    previous = now
  }
  frame = requestAnimationFrame(tick)
  if (x.type === 'motion') load(null, info)
  else load(info)
  return () => {
    disposed = true
    seq++
    cancelAnimationFrame(frame)
    resize.disconnect()
    clear()
    renderer.dispose()
    renderer.forceContextLoss()
  }
}
