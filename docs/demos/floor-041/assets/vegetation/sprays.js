// Shared cutouts for both the gallery and the harbour. The scene supplies its
// seeded stream so creating the gallery cannot change the town layout.
export function plantSprays(T,texture,rnd) {
  const {sin,cos} = Math
  const pick = a => a[Math.floor(rnd()*a.length)]
  function bouquet(kind) {
    const palette =
      kind === 'lemon'
        ? ['#2c581c', '#457627', '#74a52d', '#a9c637', '#e1db58']
        : ['#193f27', '#266023', '#479035', '#70ad38', '#a5c947']
    return texture(512, c => {
      function petal(x, y, w, h, a, color) {
        c.save()
        c.translate(x, y)
        c.rotate(a)
        c.fillStyle = color
        c.beginPath()
        c.moveTo(0, 0)
        c.bezierCurveTo(-w, -h * 0.55, -w * 0.36, -h * 0.68, 0, -h)
        c.bezierCurveTo(w * 0.7, -h * 0.66, w * 0.87, -h * 0.45, 0, 0)
        c.fill()
        c.clip()
        const fold=c.createLinearGradient(-w*.6,0,w*.6,0)
        fold.addColorStop(0,'rgba(255,249,203,.16)')
        fold.addColorStop(.48,'rgba(255,251,220,.04)')
        fold.addColorStop(.52,'rgba(43,39,23,.21)')
        fold.addColorStop(1,'rgba(43,39,23,.04)')
        c.fillStyle=fold
        c.fillRect(-w,-h,2*w,h)
        c.restore()
      }
      const dots = []
      for (let k = 0; k < 145; k++) {
        let a = rnd() * 6.28,
          l = Math.sqrt(rnd()),
          x = 256 + 174 * l * cos(a),
          y = 268 + 158 * l * sin(a)
        dots.push([x, y, l])
      }
      dots.sort((a, b) => b[1] - a[1])
      for (let [x, y] of dots) {
        let j = Math.max(0, Math.min(3, Math.floor(2.6 - y / 149 + rnd() * 2)))
        for (let i = -2; i <= 2; i++)
          petal(
            x,
            y,
            14 + rnd() * 8,
            30 + rnd() * 32,
            i * 0.88 + rnd() * 0.7,
            palette[Math.min(4, j + Math.floor(rnd() * 2))],
          )
        if (kind === 'pink' && rnd() < 0.65) {
          let hue = pick([
            ['#b61055', '#fa297e', '#ff82b8'],
            ['#b80a47', '#ec165b', '#ff6695'],
            ['#a00e61', '#da1d77', '#f762a9'],
          ])
          for (let t = 0; t < 5; t++) {
            let u = x + rnd() * 56 - 28,
              v = y + rnd() * 48 - 32
            for (let k = 0; k < 4; k++) petal(u, v, 13, 15 + rnd() * 11, k * 1.57 + 0.3, hue[k % 3])
            c.fillStyle = '#fff2b1'
            c.fillRect(u - 2, v - 2, 4, 4)
          }
        }
        if (kind === 'lemon' && rnd() < 0.057) {
          let g = c.createRadialGradient(x - 4, y - 6, 1, x, y, 19)
          g.addColorStop(0, '#fff876')
          g.addColorStop(0.6, '#ffcd00')
          g.addColorStop(1, '#d2820b')
          c.fillStyle = g
          c.beginPath()
          c.ellipse(x, y, 13, 18, 0.24, 0, 7)
          c.fill()
        }
      }
    })
  }
  // Sunlit tips on the outer leaves, cool undersides and small gaps between sprays.
  function canopy(kind) {
    const bloom = kind === 'rose'
    const colors = bloom
      ? ['#692742', '#983352', '#c94768', '#ec6684', '#ff9baf', '#ffbcc4', '#ffe2d5']
      : ['#113c3a', '#1e5039', '#276d41', '#4c8a39', '#73a839', '#b6ce4c', '#e7ea85']
    return texture(512, c => {
      let tufts = []
      for (let i = 0; i < 84; i++) {
        let a = i * 2.4,
          u = Math.sqrt(rnd()),
          r = (0.85 + 0.13 * sin(a * 4)) * u
        let x = 256 + 201 * r * cos(a),
          y = 275 + 172 * r * sin(a)
        tufts.push({ x, y, r })
      }
      tufts.sort((a, b) => b.y - a.y)
      for (let { x, y } of tufts) {
        let light = Math.max(0, Math.min(4, Math.floor((1 - y / 490) * 4.4 + 0.76 * rnd())))
        for (let i = 0; i < 42; i++) {
          const a = i * 2.4,
            l = Math.sqrt(rnd()) * 55
          const p = x + cos(a) * l,
            q = y + sin(a) * l
          const k = Math.max(0, Math.min(6, Math.round(light + 1.23 * rnd() - 0.58 + (0.42 - sin(a)) * 0.73)))
          c.fillStyle = colors[k]
          c.beginPath()
          if (bloom) {
            const rad = 4 + 9 * rnd()
            for (let j = 0; j < 5; j++) {
              const t = a + j * 1.257
              c.moveTo(p, q)
              c.quadraticCurveTo(
                p + cos(t - 0.53) * rad * 1.6,
                q + sin(t - 0.53) * rad * 1.6,
                p + cos(t) * rad,
                q + sin(t) * rad,
              )
              c.quadraticCurveTo(p + cos(t + 0.52) * rad * 0.92, q + sin(t + 0.52) * rad * 0.92, p, q)
            }
          } else {
            const rad = 12 + rnd() * 15
            c.moveTo(p, q)
            c.quadraticCurveTo(
              p + rad * cos(a - 0.72),
              q + rad * sin(a - 0.72),
              p + rad * 1.45 * cos(a),
              q + rad * 1.45 * sin(a),
            )
            c.quadraticCurveTo(p + rad * cos(a + 0.52), q + rad * sin(a + 0.52), p, q)
          }
          c.fill()
          if (bloom && i % 3 === 0) {
            c.fillStyle = '#ffdf9c'
            c.fillRect(p - 1.7, q - 1.7, 3.5, 3.5)
          }
        }
      }
    })
  }
  function sprayGeometry() {
    const plume = new T.PlaneGeometry(1, 1, 3, 3)
    const position = plume.attributes.position
    for (let i = 0; i < position.count; i++) {
      let x = position.getX(i),
        y = position.getY(i)
      position.setZ(i, 0.17 - 0.63 * (x * x + y * y))
    }
    plume.computeVertexNormals()
    return plume
  }
  return {bouquet,canopy,sprayGeometry}
}
