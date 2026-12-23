import { navy, honey, lampGlass } from '../materials/palette.js'
import { turned } from '../profiles.js'
import { CylinderGeometry } from '../../three.module.min.js'

// Cast foot, flared drip edge and spun cap. The pier lamps share the head.
const foot = turned([[.212,0],[.212,.067],[.189,.085],[.176,.1],[.153,.38],
  [.135,.45],[.117,.49],[.1,.56],[.081,.64],[.072,.67]],32)
const basin = turned([[.075,2.85],[.11,2.94],[.16,2.98],[.255,3.005],
  [.27,3.024],[.27,3.053],[.24,3.067],[0,3.067]],40)
const roof = turned([[0,3.61],[.36,3.61],[.378,3.627],[.361,3.65],
  [.288,3.677],[.213,3.73],[.137,3.817],[.079,3.925],[.068,3.985]],40)
const finial = turned([[.072,3.95],[.085,3.98],[.051,4.011],[.064,4.049],
  [.061,4.083],[.04,4.117],[0,4.16]],24)
const glass = turned([[.167,3.05],[.2,3.15],[.221,3.48],[.212,3.622]],32)

// The near level of the instanced lamp, as coloured parts for detail.js to merge.
export const lampParts = [
  [foot,navy],[basin,navy],[glass,lampGlass(0xffde91)],[roof,navy],[finial,honey],
  ...[[.073,.63,2.92,navy],[.13,.459,.502,honey],[.13,.619,.662,honey],[.108,2.826,2.878,honey],
    [.242,3.057,3.081,honey],[.342,3.595,3.616,honey]].map(([r,a,b,c]) => [new CylinderGeometry(r,r,b-a,32).translate(0,(a+b)/2,0),c]),
  ...[0,1,2,3,4,5].map(i => {
    const a = i*Math.PI/3
    return [new CylinderGeometry(.016,.016,.58,8).translate(.222*Math.sin(a),3.34,.222*Math.cos(a)),navy]
  }),
]

export function streetLamp({cyl,obj}) {
  function lamp(x, y, z, onPile = false) {
    if(obj.detail) return obj.detail.post(x,y,z)
    const cast = (g,c) => obj(g,c,x,y,z,1,1,1)
    if (!onPile) cast(foot,navy)
    const start = onPile ? 1.03 : .63
    cyl(x,y+(start+2.92)/2,z,.073,2.92-start,navy)
    for (const h of onPile ? [1.12,1.26] : [.48,.64]) cyl(x,y+h,z,.13,.043,honey)
    cyl(x,y+2.852,z,.108,.052,honey)
    cast(basin,navy)
    cast(glass,lampGlass(0xffde91))
    for (const s of [-1,1]) for (const t of [-1,1])
      cyl(x+s*.157,y+3.34,z+t*.157,.018,.58,navy)
    cyl(x,y+3.069,z,.242,.024,honey)
    cyl(x,y+3.605,z,.342,.021,honey)
    cast(roof,navy)
    cast(finial,honey)
  }
  return lamp
}
