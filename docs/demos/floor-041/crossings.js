// Deck, railings and collision share a station along the same centreline.
// Local +X follows the route. All lengths and bearing offsets are in metres.
import { boardwalks } from './assets/shore.js'
import { jetties } from './fishing.js'

export function buildCrossings(bridges, elevation, kit, batch) {
  const decks = []
  const {deck,villa}=boardwalks(kit,batch,elevation,decks)
  for(const link of bridges) deck(link)
  for(const link of [[-186.4,38.5,-165,36],[-144,9,-151,23],[-178,8,-167,19],
    [-128,57,-111,77],[131,153,131,174],[116,165,131,174],[-14,182,-14,158],...jetties]) deck(link,true)
  // Overwater suites face each other along a common pier.
  for(const sign of [-1,1]) for(const z of [160,166,172])
    villa(-14+4*sign,z,sign)
  function at(x,z,margin=0) {
    if(z<37 && (x<95 || x>160 || (z < -101 && z > -180))) return null
    for(const d of decks) {
      const u=x-d.x,v=z-d.z
      const s=u*d.dx+v*d.dz
      if(s>=-.25-margin && s<=d.len+.25+margin && Math.abs(v*d.dx-u*d.dz)<d.half-.27+margin)
        return d.height(s)
    }
    return null
  }
  return at
}
