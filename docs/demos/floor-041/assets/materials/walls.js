import * as T from '../../three.module.min.js'
import { windowGlow } from '../../lamplight.js'
import { facadeFinish } from './pbr.js'

// One atlas of stucco, stone, tile, doors and windows for every building, with
// the glazing mask for evening. rand and pick advance the coast's own stream.
export function wallPaint({ texture, rand, pick, twilight, noiseField, cityLight }) {
  const { sin, cos, PI: pi } = Math
  let surfaceSeed = 5021
  const scar = () => (surfaceSeed = (surfaceSeed * 48271) % 2147483647) / 2147483647
  const atlas = texture(2048, (c) => {
    function rect(x, y, w, h, t) {
      c.fillStyle = t
      c.fillRect(x, y, w, h)
    }
    function path(x, y, w, h, t, b = 0) {
      c.beginPath()
      c.moveTo(x, y + h)
      c.lineTo(x, y + b)
      c.bezierCurveTo(x, y - b * 0.32, x + w, y - b * 0.32, x + w, y + b)
      c.lineTo(x + w, y + h)
      c.closePath()
      c.fillStyle = t
      c.fill()
    }
    function grad(y, h, a, b) {
      let g = c.createLinearGradient(0, y, 0, y + h)
      g.addColorStop(0, a)
      g.addColorStop(1, b)
      return g
    }
    for (let id = 0; id < 16; id++) {
      c.save()
      c.translate((id % 4) * 512, Math.floor(id / 4) * 512)
      c.beginPath()
      c.rect(0, 0, 512, 512)
      c.clip()
      rect(0, 0, 512, 512, '#fff')
      if (id === 0) {
        // stucco
        for (let i = 0; i < 2800; i++) rect(rand() * 512, rand() * 512, rand() * 11, rand() * 17, '#60442107')
        rect(0, 0, 512, 77, grad(0, 77, '#522e1f91', '#ac7b3b00'))
        rect(0, 400, 512, 112, grad(400, 112, '#5b4d4c00', '#63505566'))
        // Mortar shows through the limewash near the base and along corners.
        for (let y = 0; y < 512; y += 19)
          for (let x = -20; x < 512; x += 43) {
            const u = x + (y % 2) * 21
            if (scar() > 0.086 + 0.39 * (y / 512) ** 4 + 0.13 * (Math.abs(x - 256) / 256) ** 5) continue
            c.fillStyle = scar() < 0.6 ? '#ae6b3840' : '#6b5b4b30'
            c.beginPath()
            c.roundRect(u + 1, y + 2, 39 + scar() * 3, 13 + scar() * 4, scar() * 5)
            c.fill()
            rect(u + 4, y + 2, 32, 1, '#fff9dfb0')
          }
        for (let j = 0; j < 50; j++) {
          const x = scar() * 512,
            h = 14 + scar() ** 3 * 214
          rect(x, 0, 1 + scar() * 7, h, grad(0, h, '#60432a32', '#82583200'))
        }
      }
      if (id === 1 || id === 2) {
        rect(0, 0, 512, 512, '#806a65')
        for (let y = 0; y < 512; y += 64)
          for (let x = -64; x < 512; x += 128) {
            let X = x + ((y / 64) % 2) * 64
            rect(
              X + 1,
              y + 2,
              125,
              61,
              grad(y, 63, pick(['#fff6e8', '#e6ceba', '#fffdfa', '#bfaea0', '#dfded9']), '#ccbbb0'),
            )
            rect(X + 2, y + 2, 122, 4, '#fffffa')
            rect(X + 2, y + 7, 5, 52, '#fff7')
            for (let k = 0; k < 9; k++)
              rect(X + rand() * 120, y + rand() * 58, rand() * 18, rand() * 7, '#91715528')
          }
        if (id === 2) rect(0, 240, 512, 272, grad(240, 272, '#36433c00', '#214446dc'))
      }
      if (id === 3) {
        for (let i = 0; i < 8; i++)
          for (let k = 0; k < 16; k++) {
            let x = 32 * k,
              y = 64 * i,
              g = c.createLinearGradient(x, y, x + 32, y)
            for (let [u, t] of [
              [0, '#884f40'],
              [0.12, '#bf8e79'],
              [0.3, '#fff7dc'],
              [0.53, '#fffffe'],
              [0.84, '#daa18d'],
              [1, '#ad8072'],
            ])
              g.addColorStop(u, t)
            rect(x, y, 32, 64, g)
            rect(x, y, 32, 63, pick(['#ffb47351', '#66182157', '#fac18b22', '#90393264', '#ffe15941']))
            rect(x, y, 32, 21, grad(y, 21, '#501a167f', '#6e402100'))
            const lip = 57 + scar() * 4
            rect(x, y + lip, 32, 64 - lip, '#552911a6')
            rect(x, y + lip, 32, 2, '#ffdabe')
            for (let j = 0; j < 5; j++)
              rect(x + scar() * 28, y + lip - scar() * 9, 1 + scar() * 3, scar() * 7, '#64261448')
            rect(x, y + 63, 32, 1, '#592520')
          }
      }
      if (id >= 4 && id < 10) {
        let ar = id % 2,
          door = id >= 8,
          shutter = ['#294d8d', '#156a76', '#708e84', '#336581', '#98432b', '#11526b'][id - 4]
        rect(0, 0, 512, 512, grad(0, 512, '#cab196', '#fff9e7'))
        for (let k = 0; k < 4; k++)
          path(
            12 + 17 * k,
            7 + 17 * k,
            488 - k * 34,
            495 - k * 18,
            ['#98755d', '#fff9e9', '#d3b287', '#fff5d5'][k],
            ar * (242 - 17 * k),
          )
        path(77, 72, 358, 415, door ? shutter : grad(70, 420, '#102b54', '#387c96'), ar * 180)
        c.save()
        c.clip()
        if (door) {
          for (let x = 81; x < 435; x += 35) {
            rect(x, 73, 4, 420, '#18171a74')
            rect(x + 5, 73, 2, 420, '#fff7')
          }
          for (let x of [100, 268])
            for (let y of [253, 375]) {
              rect(x, y, 145, 98, '#132a4090')
              rect(x + 9, y + 8, 128, 83, shutter)
              rect(x, y + 92, 145, 5, '#ffc771')
            }
          rect(79, 76, 355, 149, '#174169')
          rect(79, 222, 355, 12, '#efbc74')
          for (let i = 0; i < 7; i++) {
            c.beginPath()
            c.moveTo(256, 224)
            c.lineTo(256 + 230 * cos((i * pi) / 6), 224 - 156 * sin((i * pi) / 6))
            c.strokeStyle = '#ffd790'
            c.lineWidth = 6
            c.stroke()
          }
          rect(380, 290, 21, 32, '#ffcf76')
        } else {
          for (let x of [82, 347])
            for (let i = 0; i < 6; i++) rect(x + i * 15, 74, 14, 413, grad(79, 380, '#fbefcb56', '#ffce8822'))
          for (let y of [220, 350]) rect(74, y, 366, 10, '#f6d6a5')
          rect(250, 60, 12, 433, '#fef1cc')
          if (ar)
            for (let a of [-1, 1]) {
              c.beginPath()
              c.moveTo(256, 222)
              c.lineTo(256 + 130 * a, 111)
              c.strokeStyle = '#ffebb9'
              c.lineWidth = 9
              c.stroke()
            }
          c.transform(1, 0, -0.7, 1, 210, 0)
          rect(175, 80, 42, 420, '#c4fcff23')
          rect(226, 80, 19, 420, '#d6faff26')
        }
        c.restore()
      }
      if (id === 10) {
        rect(0, 0, 512, 512, '#b09e84')
        for (let y = 22; y < 490; y += 24) rect(39, y, 434, 23, grad(y, 23, '#796553', '#fff9ef'))
        for (let x of [0, 467]) rect(x, 0, 45, 512, grad(0, 512, '#edddce', '#bcaf9a'))
        for (let y of [0, 244, 486]) rect(0, y, 512, 25, '#fff8dd')
        for (let y of [41, 451]) {
          rect(0, y, 210, 14, '#2b2832')
          rect(148, y + 3, 9, 8, '#ffe69c')
        }
      }
      if (id === 11 || id === 15) {
        rect(0, 0, 512, 512, grad(0, 512, id === 11 ? '#fff6e9' : '#f8ffce', id === 11 ? '#bea89c' : '#bbc5a9'))
        for (let i = 0; i < 630; i++) {
          const x = rand() * 512,
            y = rand() * 512,
            d = rand() * 51,
            a = rand() * 0.71 - 0.32
          c.save()
          c.translate(x, y)
          c.rotate(a)
          rect(
            0,
            0,
            d,
            rand() * 20,
            id === 11 ? pick(['#634d3c16', '#ffffff36']) : pick(['#48722725', '#cef46832']),
          )
          c.restore()
        }
        if (id === 11)
          for (let i = 0; i < 14; i++) {
            c.beginPath()
            let x = rand() * 482,
              y = rand() * 460
            c.moveTo(x, y)
            for (let j = 0; j < 8; j++) {
              x += rand() * 34 - 9
              y += rand() * 29 - 4
              c.lineTo(x, y)
            }
            c.lineWidth = 1 + rand() * 4
            c.strokeStyle = '#2f223325'
            c.stroke()
          }
      }

      if (id === 12 || id === 13) {
        rect(0, 0, 512, 512, '#f6e3c6')
        for (let i = 0; i < 145; i++) {
          let y = rand() * 512,
            x = rand() * 510,
            w = rand() * 470
          c.beginPath()
          c.moveTo(x, y)
          c.bezierCurveTo(x + w * 0.3, y - 18, x + w * 0.4, y + 13, x + w, y - 1)
          c.strokeStyle = pick(['#58270f55', '#fff8dcc2', '#7535153e'])
          c.lineWidth = 1.5 + rand() * 7
          c.stroke()
        }
        for (let j = 0; j < (id === 12 ? 2 : 0); j++) {
          let x = rand() * 512,
            y = rand() * 512
          for (let k = 0; k < 5; k++) {
            c.beginPath()
            c.ellipse(x, y, 4 + 2.8 * k, 7 + 8 * k, 0, 0, 2 * pi)
            c.strokeStyle = '#5127184a'
            c.stroke()
          }
        }
        for (let y of [0, 490]) rect(0, y, 512, 22, y ? '#392515bc' : '#fff4da')
      }
      c.restore()
    }
    const data = c.getImageData(0, 0, 2048, 2048)
    for (let i = 0; i < data.data.length; i += 4) {
      const d = (rand() - 0.54) * 23
      for (let j = 0; j < 3; j++) data.data[i + j] += d
    }
    c.putImageData(data, 0, 0)
  })
  const paint = new T.MeshStandardMaterial({ vertexColors: true, map: atlas, side: T.DoubleSide })
  paint.onBeforeCompile = (sh) => {
    sh.uniforms.evening = twilight
    sh.uniforms.weatherMap = { value: noiseField }
    // Every face is one quad of four consecutive vertices, whatever its LOD.
    sh.vertexShader =
      'varying vec3 site;flat varying float roomSeed;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n site=position;roomSeed=fract(float(gl_VertexID/4)*.618034);')
    facadeFinish(sh)
    sh.fragmentShader = 'flat varying float roomSeed;\n' + windowGlow + sh.fragmentShader
    sh.fragmentShader = sh.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
   if(pane)
    outgoingLight=mix(outgoingLight,outgoingLight*.35+windowGlow(roomSeed,local)*(.22+vColor.r*.86),evening);
   if(evening>.1&&site.y<3.8&&site.z>9.82&&site.z<27.&&abs(site.x)<7.){
    vec2 v=vec2(abs(site.x),site.z);
    float light=exp(-.57*length(v-vec2(1.86,13.)))+
     exp(-.51*length(v-vec2(1.86,22.)))+exp(-.56*length(v-vec2(6.64,22.)));
    light+=.29*exp(-.51*abs(v.x-1.86))*smoothstep(10.,14.,v.y)*(1.-smoothstep(20.,24.,v.y));
    outgoingLight+=diffuseColor.rgb*vec3(1.26,.71,.26)*light*(1.-smoothstep(1.34,3.7,site.y));
   }
   #include <opaque_fragment>`,
      )
    cityLight?.apply(sh, 'site', twilight)
  }
  return paint
}
