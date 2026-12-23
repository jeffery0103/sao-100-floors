import * as T from '../../three.module.min.js'

// Hands that show the visitor's own time. The second hand steps and settles like
// a real escapement, so the face is alive even when the other two seem still.
export function clockHands({scene, at, yaw, r, navy, honey}) {
  const face = new T.Group(), tau = 2 * Math.PI
  face.position.set(...at)
  face.rotation.y = yaw
  scene.add(face)
  function hand(colour, long, wide, back, z) {
    const s = new T.Shape()
    s.moveTo(-wide * .5, -back)
    s.lineTo(-wide, long * .62)
    s.lineTo(0, long)
    s.lineTo(wide, long * .62)
    s.lineTo(wide * .5, -back)
    const mesh = new T.Mesh(new T.ExtrudeGeometry(s, {depth: .03, bevelSize: .008, bevelThickness: .008, bevelSegments: 1}),
      new T.MeshStandardMaterial({color: colour, roughness: .4, metalness: .3}))
    mesh.position.z = z
    face.add(mesh)
    return mesh
  }
  const hour = hand(navy, r * .52, .085, r * .1, 0), minute = hand(navy, r * .80, .06, r * .13, .045), second = hand(honey, r * .84, .022, r * .24, .09)
  const boss = new T.Mesh(new T.CylinderGeometry(.11, .11, .2, 20), second.material)
  boss.rotation.x = Math.PI / 2
  boss.position.z = .06
  face.add(boss)
  const zone = new Date().getTimezoneOffset() * 60
  return () => {
    const now = Date.now() / 1000 - zone, beat = now % 1
    const tick = Math.floor(now) % 60 - Math.exp(-beat * 9) * Math.cos(beat * 34)
    second.rotation.z = -tau * tick / 60
    minute.rotation.z = -tau * (now % 3600) / 3600
    hour.rotation.z = -tau * (now % 43200) / 43200
  }
}
