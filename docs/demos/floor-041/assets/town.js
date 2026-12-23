import {workshop} from './materials/workshop.js'
import {awning,tiledRoof} from './architecture/craft.js'
import { lampGlass } from './materials/palette.js'
import * as signs from './signage.js'
import { tableware } from './tableware.js'
import { fruits, fruitKit } from './fruit.js'
import { confectionery } from './confections.js'
import { TextureLoader, SRGBColorSpace, CatmullRomCurve3, Vector3, TubeGeometry } from '../three.module.min.js'
import { boards, finishAs, turned, smoothProfile, sceneProfiles } from './profiles.js'
import { archStone } from './architecture/stone.js'

const stones = new Map(), tiles=tiledRoof()
const arm = new TubeGeometry(new CatmullRomCurve3([
  [0,.394,.216],[0,.547,.205],[0,.723,.132],[0,.772,.022],[0,.767,-.17],[0,.755,-.32],
].map(v=>new Vector3(...v))),16,.032,8)
const bowl = turned([[.273,.044],[.3,.094],[.38,.172],[.444,.29],[.469,.43],
  [.46,.545],[.427,.656],[.359,.767],[.352,.821],[.369,.857]],32)
const lip = turned([[.351,.792],[.39,.809],[.408,.845],[.4,.879],[.377,.9],
  [.34,.902],[.321,.877],[.323,.816]],32)

// Wall lantern: rolled drip edge, shouldered glass and a scrolled bracket.
const hood = smoothProfile([[.15,.012],[.2,.008],[.212,.02],[.205,.037],[.15,.095],
  [.095,.158],[.058,.208],[.045,.24]],48)
const lantern = smoothProfile([[.84,-.5],[.95,-.47],[1,-.38],[1,.38],[.95,.47],[.84,.5]],40)
const tray = smoothProfile([[0,-.388],[.1,-.386],[.165,-.372],[.178,-.352],[.174,-.316],
  [.155,-.3],[0,-.3]],48)
const shade = smoothProfile([[.2,2.752],[.25,2.748],[.262,2.765],[.255,2.79],[.215,2.86],
  [.13,2.94],[.06,3],[.036,3.07]],48)
const scrollCurve = new CatmullRomCurve3([
  [0,.13,-.32],[0,.16,-.2],[0,.25,-.09],[0,.345,.03],[0,.372,.15],
].map(v=>new Vector3(...v)))
const scroll = new TubeGeometry(scrollCurve,24,.018,10)
sceneProfiles.set(scroll,new TubeGeometry(scrollCurve,10,.018,6))
for (const g of [scroll,sceneProfiles.get(scroll)]) g.userData.smoothFinish = true

for(const g of [hood,tray,shade]) finishAs(g,3)
finishAs(scroll,1)
finishAs(lantern,4)
for(const g of [bowl,lip]) finishAs(g,5)

// Share one face between the street, the gallery model and its thumbnails.
const sign = await new TextureLoader().loadAsync(new URL('./cafe-sign.svg', import.meta.url).href)
  .catch(() => null)
if (sign) {
  sign.colorSpace = SRGBColorSpace
  sign.anisotropy = 8
}

// The scene and gallery supply their own geometry sink and random stream.
export function townKit({T, box, cyl, ball, rod, obj, cone, leaf, rim, cluster, texture, mesh, rnd}) {
  const {sin, cos, PI:pi} = Math
  const pick = a => a[Math.floor(rnd()*a.length)]

  const cream = 0xffefcf,
    white = 0xfff8ec,
    blue = 0x225497,
    iron = 0x243d53,
    gold = 0xd09039,
    stone = 0xd9af82,
    wood = 0x945230,
    roof = 0xc05a32
  const brass = 0xf4b958
  const mahogany = 0x60331e

  function arch(x, y, z, R, w, c, depth = w*1.3) {
    const trim = w < .1, count = trim ? 1 : 19, step = pi/count
    const key = [R,w,depth].join('/')
    if (!stones.has(key)) {
      const shape = (extra,bevel) =>
        archStone(R-w/2-extra,R+w/2+extra,step,depth,bevel,trim ? 56 : 3,trim ? 0 : .003)
      stones.set(key,trim ? [shape(0,.006)] : [shape(0,.013),shape(0,.021),shape(.062,.021)])
    }
    const cuts = stones.get(key)
    const hues = c===stone ? [c,0xe1b889,0xd5ab80,0xe5bf94] : [c,0xffe2b6,0xf6d39f,0xffebc2]
    for (let j=0; j<count; j++) {
      const a = (j+.5)*step, crown = !trim && j===(count-1)/2
      const cut = crown ? 2 : !trim && j%3===1 ? 1 : 0
      const dz = trim ? 0 : crown ? .042 : .012*sin(j*4.3+x)
      obj(cuts[cut],crown ? cream : hues[j%4],x,y,z+dz,1+.004*sin(j*17),1+.006*sin(j*4),crown ? 1.1 : 1+.058*sin(j*23),.009*sin(j*31),0,a)
    }
  }

  function windowAt(x, y, z, w = 1.1) {
    box(cream, x, y, z, w + 0.26, 1.94, 0.21)
    box(0x164268, x, y, z + 0.12, w, 1.68, 0.12)
    box(cream, x, y, z + 0.2, 0.06, 1.69, 0.06)
    box(cream, x, y + 0.18, z + 0.21, w, 0.07, 0.06)
    for (let s of [-1, 1]) {
      box(blue, x + s * w * 0.8, y, z + 0.13, w * 0.47, 1.76, 0.17,0,s*.075,.009*s)
      for (let j = 0; j < 6; j++) box(0x386ca4, x + s * w * 0.8, y - 0.65 + j * 0.26, z + 0.23, w * 0.41, 0.056, 0.078,.24+.055*sin(j*17+x),s*.075,.009*s)
    }
    box(stone, x, y - 0.96, z + 0.18, w + 0.5, 0.16, 0.48)
  }

  function flowers(x, y, z, s = 1, n = 30) {
    let k = n > 10 ? 4 : 2
    for (let j = 0; j < k; j++)
      cluster(
        'pink',
        x + (rnd() - 0.5) * s * 1.3,
        y + s * (0.18 + rnd() * 0.28),
        z + rnd() * 0.17 * s,
        s * 1.56,
        s * 1.28,
        (j * pi) / k,
        rnd() - 0.5,
      )
  }
  function pot(x, z) {
    obj(bowl,cream,x,0,z,1,1,1)
    obj(lip,blue,x,0,z,1,1,1)
    cyl(x,.042,z,.3,.084,blue)
    cyl(x,.833,z,.326,.032,0x57341c)
    for (const [h,r] of [[.245,.426],[.64,.437],[.69,.409]]) rim(x,h,z,r,.014,blue,pi/2)
    for (let j = 0; j < 24; j++) {
      let a = (j * pi) / 12
      const r = .464+.004*sin(j*3)
      ball(j%3 ? blue : 0x3677a2,x+r*cos(a),.44+.023*sin(3*a+x),z+r*sin(a),
        .036,.087+.009*cos(5*a),.014,0,pi/2-a,j%2 ? .54 : -.54)
    }
    flowers(x, 0.9, z, 0.8)
  }

  function swags(a, b, dip, count, beads) {
    let prev = a
    for (let k = 1; k <= count; k++) {
      let f = k / count,
        v = a.map((n, i) => n + (b[i] - n) * f)
      v[1] -= 4 * dip * f * (1 - f)
      rod(prev, v, 0.014, iron)
      prev = v
      if (beads && k % 2 === 1) {
        let [x, y, z] = v
        let dy = 0.13 + 0.13 * rnd()
        cyl(x, y - dy / 2, z, 0.013, dy, wood)
        cyl(x, y - dy, z, 0.055, 0.079, gold)
        ball(lampGlass(0xffe6a2), x, y - dy - 0.1, z, 0.084, 0.11, 0.084)
        if (k % 4 === 1) {
          cyl(x, y - dy - 0.3, z, 0.009, 0.2, gold)
          box(pick([0x277ea3, 0xe67354, 0xffdda2]), x, y - dy - 0.51, z, 0.1, 0.31, 0.014, 0.22, rnd(), 0.09)
        }
      }
    }
  }
  function plaque(x,y,z,w,h,paint=signs.cafe) {
    const map=texture(768,paint)
    map.anisotropy=8
    box(0x593421,x,y,z-.045,w+.08,h+.09,.08)
    const face=new T.MeshStandardMaterial({map,roughness:.79})
    face.onBeforeCompile=sh=>workshop(sh,'craft=position;',`
      float stain=sampleCraft(craft.xy,4.);
      diffuseColor.rgb*=1.+strength*.14*stain;
      roughnessFactor-=strength*.21*stain;
      bump=stain*.00025;
    `)
    mesh(new T.PlaneGeometry(w,h),face,x,y,z)
  }
  function wallLamp(x, y, z) {
    box(iron, x, y + 0.27, z - 0.33, 0.13, 0.42, 0.04)
    for (const h of [0.11, 0.43]) ball(brass, x, y + h, z - 0.305, 0.024, 0.024, 0.016)
    rod([x, y + 0.38, z - 0.33], [x, y + 0.38, z + 0.34], 0.034, iron)
    ball(brass, x, y + 0.38, z + 0.355, 0.048, 0.048, 0.048)
    obj(scroll, iron, x, y, z, 1, 1, 1)
    cyl(x, y + 0.3, z + 0.32, 0.026, 0.18, iron)
    let u = z + 0.32
    obj(hood, iron, x, y, u, 1, 1, 1)
    obj(lantern, lampGlass(0xffdf8a), x, y - 0.14, u, 0.14, 0.35, 0.14)
    obj(tray, iron, x, y, u, 1, 1, 1)
    for (let j = 0; j < 4; j++)
      cyl(x + 0.14 * sin((j * pi) / 2), y - 0.15, u + 0.14 * cos((j * pi) / 2), 0.014, 0.38, iron)
    ball(brass, x, y - 0.413, u, 0.053, 0.07, 0.053)
  }
  function railing(x, y, z, w) {
    for (let j = 0; j < 2; j++) box(iron, x, y + j * 0.63, z, w, 0.055, 0.066)
    for (let j = 0; j <= 10; j++) {
      let u = x - w * 0.5 + (w * j) / 10
      cyl(u, y + 0.32, z, 0.019, 0.68, iron)
      if (!(j % 2)) ball(gold, u, y + 0.7, z, 0.04, 0.051, 0.04)
    }
    for (let j = 0; j < 5; j++) rim(x - w * 0.4 + j * w * 0.2, y + 0.32, z, w * 0.09, 0.017, iron)
  }

  function gardenWall(x, z, w, h) {
    box(stone, x, h / 2, z, w, h, 0.73)
    for (let i = 0; i < w; i++) {
      box(cream, x - w * 0.5 + i + 0.5, h+.011*sin(i*7), z, 0.993, 0.12, 0.89,0,.014*sin(i*4),.012*sin(i*5))
      cluster(i % 4 ? 'lemon' : 'pink', x - w * 0.5 + i + 0.5, h + 0.36, z + 0.27, 1.81, 1.41, 0.45 * sin(i), 0.12)
    }
  }

  const fruit = fruitKit({obj,ball,leaf,rod})
  const pastry = confectionery({box,cyl,ball,obj,leaf,rim},fruit)

  function produce(j, i, x, z) {
    if (j === 2) return
    if (j === 3) {
      for (let k = 0; k < 7; k++) {
        let u = x + ((k % 3) - 1) * 0.236,
          v = z - 0.34 + Math.floor(k / 3) * 0.34
        ball(k % 2 ? 0xcd752c : 0xe4973b, u, 1.31, v, 0.132, 0.134, 0.237, 0.13, 0, 0.11)
        for (let l of [-1, 0, 1]) ball(0xffdb9c, u, 1.421, v + l * 0.096, 0.077, 0.021, 0.012, 0, 0.5, 0.17)
      }
      return
    }
    const id=j*4+i, [, , , radius,bottom,top]=fruits[id]
    for (let k=0;k<18;k++) {
      const u=x+((k%3)-1)*.235+.022*(rnd()-.5)
      const v=z-.377+Math.floor((k%12)/3)*.25+(k>=12?.112:0)
      const base=1.16+(k<12?0:radius*(bottom+top)*.84)
      fruit(id,u,base,v,k*2.4)
    }
  }

  const {bottle,mug}=tableware({obj,cyl,box,ball,rim})
  function bench(x) {
    for (let j=0; j<4; j++)
      obj(boards[j%3],[0xaf703e,0xb57949,0xaa6739,0xb07141][j],x,.43,8.09+j*.135,1.94+.012*sin(x+j),.075,.122)
    for (let j=0; j<3; j++)
      obj(boards[j],[wood,0x9f5b34,0xac693e][j],x,.63+j*.157,8.043,1.94,.13,.07,0,0,.003*cos(j+x))
    for (let q of [-0.77, 0.77]) {
      box(iron, x + q, 0.51, 8, 0.063, 1.02, 0.069)
      box(iron, x + q, 0.214, 8.57, 0.067, 0.43, 0.064)
      box(iron,x+q,.368,8.29,.081,.063,.644)
      obj(arm,iron,x+q,0,8.32,1,1,1)
      obj(boards[0],wood,x+q,.805,8.294,.48,.044,.095,0,pi/2)
      for (const y of [.63,.944]) ball(gold,x+q,y,8.08,.022,.022,.013)
      for (const z of [8,8.57]) cyl(x+q,.024,z,.068,.048,iron)
    }
  }

  function catSign() {
    const face = new T.MeshBasicMaterial({ map: sign, color: sign ? 0xffffff : cream, side: T.DoubleSide })
    mesh(new T.CircleGeometry(0.645, 96), face, -9.55, 3.38, -1.604)
    box(iron, -9.55, 4.22, -2.29, 0.074, 0.085, 1.62)
    box(iron, -9.55, 4.22, -1.604, 0.71, 0.058, 0.065)
    for (const s of [-1, 1]) {
      const x = -9.55 + s * .29
      cyl(x, 4.09, -1.604, .018, .26, iron)
      ball(brass, x, 4.22, -1.604, .045, .045, .045)
    }
    obj(new T.TorusGeometry(.65, .042, 12, 80), brass, -9.55, 3.38, -1.604, 1, 1, 1)
  }

  function menu() {
    plaque(-9.89, 0.82, 0.84, 0.94, 1.19, c=>signs.menu(c))
    for (let dx of [-0.45, 0.45]) box(wood, -9.89 + dx, 0.72, 0.78, 0.066, 1.41, 0.071)
  }

  function coffeeMenu() {
    plaque(-15, 2.63, -8.81, 1.94, 1.7, c=>signs.menu(c, [
      ['Espresso', '6'],
      ['Café au lait', '9'],
      ['Tarte au citron', '12'],
      ['Brioche', '8'],
    ]))
  }

  function pendant(u) {
    cyl(u, 3.31, -4.69, 0.024, 1.22, iron)
    obj(shade, iron, u, 0, -4.69, 1, 1, 1)
    ball(lampGlass(0xffdf8a), u, 2.675, -4.69, 0.116, 0.134, 0.116)
  }

  function balcony(x) {
    box(cream, x, 4.79, -2.7, 2.96, 0.16, 0.85)
    railing(x, 4.95, -2.24, 2.84)
    for (let k = 0; k < 3; k++) {
      let u = x - 0.83 + k * 0.84
      box(0xa45030, u, 5.05, -2.34, 0.7, 0.28, 0.26)
      flowers(u, 5.17, -2.23, 0.5)
    }
  }

  function counter(x) {
    box(wood, x, 0.52, -8, 3.7, 1.04, 1)
    box(stone, x, 1.1, -8, 3.78, 0.13, 1.15)
    for (let y of [1.33, 1.48]) box(0xd8a359, x, y, -9, 3.85, 0.043, 0.14)
    box(0x723918, x, 0.6, -7.48, 3.58, 0.93, 0.054)
    for (let k = 0; k < 12; k++) box(0xaf6533, x - 1.65 + k * 0.3, 0.57, -7.435, 0.259, 0.82, 0.06)
    for (let j = 0; j < 2; j++) box(0x48231b, x, 1.272 + j * 0.5, -7.501, 3.45, 0.037, 0.059)

    mesh(
      new T.PlaneGeometry(3.43, 0.49),
      new T.MeshPhongMaterial({ transparent: true, opacity: 0.169, color: 0xc5ecff, depthWrite: false }),
      x,
      1.52,
      -7.51,
    )
    for (let j = 0; j < 3; j++) {
      box(0xe1b778, x, 0.235 + j * 0.295, -7.39, 3.49, 0.02, 0.022)
      for (let k = 0; k < 10; k++) {
        let a = x - 1.51 + k * 0.331
        if (x === -15 && k > 1 && k < 8) continue
        let y = 1.605 + j * 0.68
        if ((k + j) % 4 === 0) {
          for (let q = 0; q < 4; q++) cyl(a, y + 0.033 + q * 0.046, -9.114, 0.136, 0.036, q % 2 ? white : blue)
        } else bottle(a, y, -9.113, pick([0,1,2,3]), 0.77 + rnd() * 0.48)
      }
    }
    for (let i = 0; i < 6; i++) {
      let a = x - 1.46 + 0.58 * i
      pastry(a, 1.165, -7.87, i + (x === -15 ? 1 : 0))
      if (i % 2 === 1) mug(a, 1.802, -7.73, (i-1)/2)
    }
    box(mahogany, x, 1.772, -7.95, 3.56, 0.059, 0.98)
    box(gold, x, 1.78, -7.445, 3.61, 0.036, 0.047)
    for (let i = 0; i < 4; i++) cyl(x - 1.71 + 1.14 * i, 1.475, -7.49, 0.025, 0.595, brass)
  }

  function column(x) {
    box(stone, x, 1.23, -3, 0.53, 2.46, 0.72)
    box(cream, x, 2.29, -3, 0.72, 0.23, 0.86)
    box(cream, x, 0.27, -3, 0.82, 0.54, 0.88)
    for (let i = 0; i < 9; i++) box(i % 3 ? 0xf7dab7 : 0xe9ca9c, x, 0.62 + i * 0.175, -2.622, 0.514, 0.162, 0.063+.018*sin(i*13+x),0,.023*sin(i*2+x),.009*sin(i*7))
  }

  function globe(x) {
    cyl(x, 3.48, -5, 0.026, 1.1, iron)
    ball(0xffcb58, x, 2.9, -5, 0.27, 0.34, 0.27)
  }

  function cafeShell() {
    box(white, -15, 5.75, -6.5, 13, 3.7, 7)
    box(cream, -15, 2, -9.78, 13, 4, 0.4)
    box(roof, -15, 7.88, -6.5, 13.7, 0.43, 7.7)
    // Close both gables under the overhanging pans.
    for(const side of [-1,1]){
      box(0x884128,-15,8.40,-6.5+side*1.96,13.78,.115,4.06,side*.19)
      for(let j=0;j<12;j++){
        const y=.785*(1-j/12)
        for(const end of [-1,1]) box(0xc57148,-15+end*6.76,8.08+y*.5,-6.5+side*(j+.5)*.32,.16,y,.33)
      }
    }
    obj(tiles,roof,-15,8.065,-6.5,1,1,1)
    rod([-21.98,8.98,-6.5],[-8.02,8.98,-6.5],.135,0x9b4127)
    box(cream, -15, 4, -3, 13.3, 0.4, 0.6)
    for (let j = 0; j < 4; j++) {
      let x = -21.15 + j * 4.1
      column(x)
      flowers(x, 4, -2.6, 1.08)
      for (let i = 0; i < 6; i++) flowers(x + 0.26 * sin(i), 4.3 - i * 0.32, -2.58, 0.48, 8)
      if (j === 3) break
      arch(x + 2.05, 2.24, -3, 2.04, 0.49, stone)
      windowAt(x + 2.05, 5.85, -2.99, 1.35)
      globe(x + 2)
    }
  }

  function cafeDetails() {
    for (let j = 0; j < 3; j++) {
      let x = -19.1 + j * 4.1
      balcony(x)
      arch(x,2.24,-2.645,2.046,.416,0xf7d5a2,.12)
      arch(x, 2.24, -2.56, 1.84, 0.055, 0xaf7846)

      for (let k = 0; k < 2; k++) {
        let u = x - 1.04 + k * 2.08
        pendant(u)
      }
    }
    for (let j = 0; j < 4; j++) {
      let x = -21.15 + j * 4.1
      wallLamp(x, 2.07, -2.5)
      for (let k = 0; k < 12; k++) {
        let y = 7.4 - k * 0.278
        cluster(
          k % 3 ? 'pink' : 'lemon',
          x + 0.24 * sin(k * 0.66),
          y,
          -2.64,
          0.8 + rnd() * 0.65,
          1.14,
          0.27 * sin(k),
          k,
        )
      }
    }
    for (let k = 0; k < 65; k++) {
      let x = -21.7 + k * 0.21
      // Retain one palette draw per pan to keep the shared town seed stable.
      const clay=pick([0xa84321, 0xcb5432, 0xde6e40])
      box(clay,x,8.121+.008*sin(k*3),-2.615,.206,.113,.228,.17,0,.021*sin(k))
    }
    box(cream, -15, 7.39, -2.73, 13.44, 0.155, 0.62)
    plaque(-15, 4.37, -2.126, 2.75, 0.62)
  }

  function cafeInterior() {
    for (let x of [-19.1, -15, -10.9]) {
      for (let i = 0; i < 12; i++) box(0x834027, x - 1.65 + i * 0.3, 3.849, -6.23, 0.284, 0.052, 6.69)
      for (let s of [-1, 1]) {
        box(mahogany, x + 1.83 * s, 2.1, -9.18, 0.15, 3.56, 0.25)
        box(brass, x + 1.83 * s, 3.4, -9.035, 0.093, 0.112, 0.063)
        wallLamp(x + 1.82 * s, 2.89, -8.91)
      }
      for (let i = 0; i < 3; i++) box(0x5c321b, x, 3.748, -3.46 - i * 2.39, 4.1, 0.2, 0.214)
      counter(x)
    }
    for (let x of [-21.29, -17.06, -12.95, -8.71]) {
      box(mahogany, x, 3.704, -6.36, 0.225, 0.286, 6.5)
      box(wood, x, 1.864, -9.35, 0.295, 3.74, 0.29)
    }
    for (let s of [-1, 1]) {
      let x = -15 + 6.45 * s
      box(cream, x, 1.946, -7.9, 0.145, 3.9, 3.7)
      box(mahogany, x - s * 0.09, 0.525, -7.9, 0.101, 1.05, 3.76)
      box(brass, x - s * 0.17, 1.07, -7.9, 0.1, 0.053, 3.76)
    }
    for (let z of [-6.82, -3.63]) box(blue, -15, 0.012, z, 12.54, 0.022, 0.06)
    for (let i = 0; i < 8; i++) {
      let x = -20.6 + i * 1.58
      box(0xf1cf8c, x, 0.015, -6.41, 0.39, 0.017, 0.39, 0, 0.785)
      box(blue, x, 0.025, -6.41, 0.26, 0.015, 0.26, 0, 0.785)
    }
  }

  const panels=[0,2,4].map(seed=>awning(2.03,.72,.19,0,seed))

  function parasol(x) {
    cyl(x, 1.55, 0.35, 0.053, 3.1, wood)
    for (let i = 0; i < 12; i++) obj(panels[i%3], i % 2 ? blue : white, x, 2.88, 0.35, 1, 1, 1, 0, (i * pi) / 6)
    for (let j = 0; j < 24; j++) {
      let a = (j * pi) / 12

      if (j % 2 === 0) rod([x, 3.218, 0.35], [x + 2.013 * sin(a), 2.495, 0.35 + 2.013 * cos(a)], 0.017, cream)
    }
    ball(gold, x, 3.31, 0.35, 0.09, 0.125, 0.09)

  }

  function chair(x,s) {
    const u = x + s * 1.42
    cyl(u, 0.47, 0.35, 0.42, 0.13, wood)
    for (let a of [-0.23, 0.23]) for (let b of [-0.21, 0.21]) cyl(u + a, 0.24, 0.35 + b, 0.043, 0.48, wood)
    cyl(u, 0.544, 0.35, 0.394, 0.072, blue)
    // Bentwood hoops connect directly to the seat and replace the solid chair panel.
    for (const r of [0.33, 0.217]) {
      const point = a => [u + s * (0.37 + 0.06 * sin(a)), 1 + r * sin(a), 0.35 + r * cos(a)]
      for (let i = 0; i < 24; i++) rod(point(i * pi / 24), point((i + 1) * pi / 24), 0.031, wood)
      for (const a of [0, pi]) rod([u + s * 0.26, 0.48, 0.35 + r * cos(a)], point(a), 0.033, wood)
    }
    for (let a of [-0.3, 0.3]) box(0xcb8855, u, 0.38, 0.35 + a, 0.51, 0.042, 0.066)
    for (let side of [-1, 1]) {
      const z = 0.35 + side * 0.33
      rod([u + s * 0.33, 0.855, z], [u - s * 0.18, 0.76, z], 0.03, wood)
      rod([u - s * 0.18, 0.76, z], [u - s * 0.18, 0.51, z], 0.029, wood)
    }
  }

  function tart(x) {
    cyl(x - 0.14, 0.931, 0.96, 0.23, 0.018, white)
    cyl(x - 0.14, 0.973, 0.96, 0.175, 0.074, 0xd66f29)
    cyl(x - 0.14, 1.015, 0.96, 0.151, 0.017, 0xffdc54)
    for (let i = 0; i < 8; i++)
      ball(white, x - 0.14 + 0.124 * sin((i * pi) / 4), 1.044, 0.96 + 0.124 * cos((i * pi) / 4), 0.032, 0.04, 0.032)
  }

  function table(x) {
    cyl(x, 0.85, 0.35, 0.93, 0.12, cream)
    cyl(x, 0.41, 0.35, 0.12, 0.84, wood)
    let cup = 0
    for (let [dx, dz] of [
      [-0.43, 0.23],
      [0.26, -0.46],
      [0.33, 0.23],
    ]) {
      let u = x + dx,
        z = 0.35 + dz
      mug(u, .91, z, cup++)
    }
    tart(x)
  }

  function terrace(x) {
    parasol(x)
    table(x)
    for (const s of [-1,1]) chair(x,s)
  }

  function cafe() {
    cafeShell()
    cafeDetails()
    cafeInterior()
    for (const x of [-19,-13]) terrace(x)
    for (const x of [-22,-8.3]) pot(x,2.7)
    coffeeMenu()
    catSign()
    menu()
    swags([-21,6.6,-2.18],[-8.7,6.45,-2.18],1.77,32,true)
  }

  return {
    arch, column, globe, windowAt, flowers, pot, swags, plaque, wallLamp, railing, gardenWall, produce, fruit,
    bottle, pastry, mug, bench, catSign, menu, coffeeMenu, pendant, balcony, counter,
    cafeShell, cafeDetails, cafeInterior, cafe, parasol, chair, table, tart, terrace
  }
}
