import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { createAnimeLook } from '../../../shared/anime/anime-material.js'
import { createOutline } from '../../../shared/outline/outline.js'

// Models shared by every floor. The list and the files stay in docs/shared/models.
const root = new URL('../../../shared/models/', import.meta.url)
const local = path => new URL(path.replace(/^docs\/shared\/models\//, ''), root).href
const sections = {players:'主角', npcs:'人物', monsters:'魔物', weapons:'武器', landmarks:'地標', props:'道具'}

export async function publicModels() {
  const response = await fetch(new URL('manifest.json', root))
  if (!response.ok) throw Error('Shared model list: ' + response.status)
  const order = Object.keys(sections), rank = ({category}) => (order.indexOf(category) + 1) || 99
  const {models} = await response.json()
  // Titles carry a usage note in brackets. Show it below the name.
  const parts = entry => entry.name_zh.match(/^(.*?)(?: NPC)?(?:（(.*)）)?$/).slice(1)
  return models.sort((a,b) => rank(a) - rank(b)).map(entry => {
    const [title, note = ''] = parts(entry)
    // Two outfits of one character, or an open and a closed chest, share a title.
    const repeated = models.some(other => other !== entry && parts(other)[0] === title)
    const name = repeated && note ? title + '・' + note.split('・')[0] : title
    const low = entry.low_detail_path
    return {
      id:entry.id, name, note, en:entry.name_en, shared:true,
      category:sections[entry.category] ?? entry.category,
      forms:low ? ['完整','低面數'] : ['標準'],
      files:[entry.path, low].filter(Boolean).map(local),
      preview:local(entry.preview_path),
      height:entry.target_height_m, license:entry.license, look:entry.look,
    }
  })
}

// Weapon sets keep every sword and scabbard at one grip point. Lay them side by side.
function spread(model) {
  const pieces = []
  model.traverse(o => { if (/^(Sword|Scabbard)_/.test(o.name)) pieces.push(o) })
  if (pieces.length < 2) return
  pieces.forEach((piece,i) => {
    const {min} = new T.Box3().setFromObject(piece)
    piece.position.x += (i - (pieces.length-1)/2) * .28
    piece.position.y -= min.y
  })
}
// Characters listed with a look get flat anime light and thin coloured outlines.
function anime(model, {hair_outline_hex:hair}) {
  createAnimeLook(T).apply(model)
  const outline = createOutline(T), parts = []
  model.traverse(o => { if (o.isMesh && !/^Eyes/.test(o.material.name)) parts.push(o) })
  parts.forEach((part,i) => {
    // The look paints its own shade. A cast shadow on top turns the neck grey.
    part.receiveShadow = false
    const {name} = part.material
    outline.add(i, part, {color:/^Hair/.test(name) ? hair : /^Face/.test(name) ? 0xb0605a : 0x7a4238, width:1.1})
  })
  return outline
}
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const loaded = new Map()
function release({model}) {
  model.traverse(o => {
    if (!o.isMesh) return
    o.geometry.dispose()
    for (const material of [o.material].flat()) {
      for (const value of Object.values(material)) if (value?.isTexture) value.dispose()
      material.dispose()
    }
  })
}
async function load(url, height, look) {
  const response = await fetch(url)
  if (!response.ok) throw Error(url + ': ' + response.status)
  const data = await response.arrayBuffer()
  const {scene:model, animations} = await loader.parseAsync(data, new URL('.', url).href)
  spread(model)
  const box = new T.Box3().setFromObject(model), size = box.getSize(new T.Vector3())
  const scale = height && size.y ? height / size.y : 1, centre = box.getCenter(new T.Vector3())
  const holder = new T.Group()
  model.scale.multiplyScalar(scale)
  model.position.sub(centre.setY(box.min.y)).multiplyScalar(scale)
  holder.add(model)
  let triangles = 0
  model.traverse(o => {
    if (!o.isMesh) return
    triangles += (o.geometry.index ?? o.geometry.attributes.position).count / 3
    o.castShadow = o.receiveShadow = true
    // An animated limb can leave the box measured in the rest pose.
    if (o.isSkinnedMesh) o.frustumCulled = false
  })
  const outline = look && anime(model, look)
  return {model:holder, outline, size:size.multiplyScalar(scale), triangles, bytes:data.byteLength, animations}
}
// Keep the last few models. One landmark can hold 200,000 triangles.
export function publicModel({files,height,look}, form) {
  const url = files[form]
  const pending = loaded.get(url) ?? load(url,height,look)
  loaded.delete(url)
  loaded.set(url,pending)
  pending.catch(() => { if (loaded.get(url) === pending) loaded.delete(url) })
  if (loaded.size > 3) {
    const [oldest, item] = loaded.entries().next().value
    loaded.delete(oldest)
    item.then(release, () => {})
  }
  return pending
}
