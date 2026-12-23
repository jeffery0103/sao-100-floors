import * as T from './three.module.min.js'
import { englishUI } from './options.js'
import { townStops } from './places.js'
import { railPins, railPath, stations } from './rail.js'

const $ = (s) => document.querySelector(s),
  pi = Math.PI,
  V = T.Vector3

// Project the four stations and rail route onto the nine-district overview.
export function railMap(cam, visit) {
  const pins = document.createElement('div')
  pins.id = 'pins'
  document.body.append(pins)
  {
    const route = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    route.setAttribute('aria-hidden', 'true')
    for (const stroke of ['#513255','#ffebc8']) {
      const line = document.createElementNS(route.namespaceURI, 'polyline')
      line.setAttribute('stroke', stroke)
      route.append(line)
    }
    pins.append(route)
    for (const [name, x, z, angle] of stations) {
      const pin = document.createElement('button')
      pin.textContent = name
      pin.onclick = () => visit(x, z, angle)
      pins.append(pin)
    }
  }
  function frame() {
    cam.position.set(0, 70 + 405 / Math.max(0.4, Math.min(1, cam.aspect)), 20.01)
    cam.lookAt(0, 0, 20)
    cam.updateMatrixWorld()
    const project = point => {
      const v = new V(...point).project(cam)
      return [(1 + v.x) * innerWidth / 2, (1 - v.y) * innerHeight / 2]
    }
    const points = railPath.map(point => project(point).join(',')).join(' ')
    for (const line of pins.firstChild.children) line.setAttribute('points', points)
    railPins.forEach((point, i) => {
      const [x, y] = project(point)
      const pin = pins.children[i + 1]
      pin.style.left = x + 'px'
      pin.style.top = y + 'px'
      pin.textContent = innerWidth < 650 ? String(i + 1) : stations[i][0]
      pin.title = stations[i][0]
      pin.setAttribute('aria-label', pin.title)
    })
  }
  return { pins, frame }
}

export function setupTravel(stops, visit) {
  const menu = $('#fastTravel')
  menu.add(new Option(englishUI ? 'Fast travel' : '快速移動', ''))
  menu.ariaLabel = menu.options[0].textContent
  const town = document.createElement('optgroup')
  town.label = englishUI ? 'Harbour town' : '港灣小鎮'
  townStops.forEach(([name, label], i) => town.append(new Option(englishUI ? label : name, 'town' + i)))
  menu.append(town)
  const groups = new Map([[0, englishUI ? 'Districts' : '各區入口'], [9, englishUI ? 'Railway' : '山谷鐵路'],
    [13, englishUI ? 'Landmarks' : '自然與建築'], [22, englishUI ? 'Coast and bridges' : '海岸與橋梁']])
  let group
  stops.forEach(([name], i) => {
    if(groups.has(i)) {
      group = document.createElement('optgroup')
      group.label = groups.get(i)
      menu.append(group)
    }
    group.append(new Option(name, i))
  })
  menu.onchange = () => {
    if (menu.value.startsWith('town')) visit(...townStops[Number(menu.value.slice(4))].slice(2))
    else if (menu.value !== '') visit(...stops[Number(menu.value)].slice(1))
    menu.value = ''
    menu.blur()
  }
  menu.hidden = false
}

// Short ferry transfer between the square's pier and the outer promenade, and the
// railway between the four stations.
export function transport({ state, warp, visit, resetControls }) {
  const ferry = $('#ferry')
  const train = $('#train')
  function currentStation() {
    return stations.findIndex(([, x, z]) => Math.hypot(state.pos.x - x, state.pos.z - z) < 3.2)
  }
  function chooseStation(origin) {
    resetControls()
    $('#trainTitle').textContent = stations[origin][0] + (englishUI ? ' · Choose destination' : '　選擇目的地')
    const route = $('#trainRoute')
    route.replaceChildren()
    stations.forEach(([name, ...point], i) => {
      const b = document.createElement('button')
      b.disabled = i === origin
      b.textContent = name + (b.disabled ? (englishUI ? ' · Here' : '　本站') : '')
      b.onclick = () => {
        train.close()
        visit(...point)
      }
      route.append(b)
    })
    $('#trainClose').textContent = englishUI ? 'Cancel' : '取消'
    train.showModal()
  }
  ferry.onclick = () => {
    const origin = currentStation()
    if (origin >= 0) return chooseStation(origin)
    const returning = state.pos.z > 60
    warp(0)
    if (returning) state.pos.set(0, 1.62, 23.7)
    else {
      state.pos.set(-14, 1.62, 69)
      state.yaw = pi
      state.pitch = 0.24
    }
  }
  // Offer the nearest departure while the visitor walks.
  function update(walking) {
    const atPier = Math.abs(state.pos.x) < 6.3 && state.pos.z > 21 && state.pos.z < 27
    const origin = currentStation()
    const atFerry = atPier || (Math.abs(state.pos.x + 14) < 3 && state.pos.z >= 68 && state.pos.z < 73)
    ferry.hidden = !walking || (!atFerry && origin < 0)
    if (!ferry.hidden) {
      const label = origin >= 0
        ? (englishUI ? 'Board train' : stations[origin][0] + '　搭乘列車')
        : atPier
          ? (englishUI ? 'Ferry to South Shore' : '搭渡船往南岸吊橋')
          : (englishUI ? 'Ferry to Square' : '搭渡船回白貓廣場')
      if (ferry.textContent !== label) ferry.textContent = label
    }
  }
  return update
}
