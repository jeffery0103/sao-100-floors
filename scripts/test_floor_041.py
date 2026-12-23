"""Run with python scripts/test_floor_041.py using Playwright and local Chrome or Edge."""

from functools import partial
import gzip
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import math
import os
from pathlib import Path
from threading import Thread
import unittest
import xml.etree.ElementTree as ET

try:
    from playwright.sync_api import sync_playwright
except ImportError:
    sync_playwright = None


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class Server(ThreadingHTTPServer):
    # The default backlog of five refuses connections while the modules load.
    request_queue_size = 128


@unittest.skipUnless(sync_playwright, "Requires Python Playwright")
class WhitecatCoast(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        docs = Path(__file__).resolve().parents[1] / "docs"
        server = Server(("127.0.0.1", 0), partial(Handler, directory=str(docs)))
        Thread(target=server.serve_forever, daemon=True).start()
        cls.addClassCleanup(server.server_close)
        cls.addClassCleanup(server.shutdown)
        driver = sync_playwright().start()
        cls.addClassCleanup(driver.stop)
        browser = driver.chromium.launch(
            channel=os.getenv("F041_BROWSER", "chrome"), args=["--enable-unsafe-swiftshader"]
        )
        cls.addClassCleanup(browser.close)
        cls.page = browser.new_page(viewport={"width": 800, "height": 500})
        cls.errors = []
        cls.page.on("pageerror", lambda exc: cls.errors.append(str(exc)))
        cls.page.on("console", lambda msg: cls.errors.append(msg.text) if msg.type == "error" else None)
        cls.url = f"http://127.0.0.1:{server.server_port}/demos/floor-041/?debug"
        cls.page.goto(cls.url)
        cls.page.wait_for_function("!!window.f041", timeout=90000)

    def tearDown(self):
        self.assertEqual(self.errors, [])

    def test_rail_and_valley(self):
        page = self.page.context.browser.new_page(viewport={"width": 800, "height": 500})
        self.addCleanup(page.close)
        page.on("pageerror", lambda exc: self.errors.append(str(exc)))
        page.on("console", lambda msg: self.errors.append(msg.text) if msg.type == "error" else None)
        page.goto(self.url.split("?")[0])
        page.locator("#openPlan").wait_for(state="visible", timeout=90000)
        self.assertEqual(page.locator("#pins button").count(), 4)
        self.assertEqual(page.url, self.url.split("?")[0])
        page.goto(self.url + "&stop=白岩東岬")
        page.wait_for_function("!!window.f041", timeout=90000)
        self.assertEqual(page.evaluate("[f041.pos.x, f041.pos.z]"), [167, 10])
        stats = page.evaluate("f041.districtStats")
        for item in ("vines", "lavender", "arbours", "fountains", "benches", "vergePlants", "signs"):
            self.assertGreater(stats[item], 0, item)
        # Check routes independently of the map's fast travel actions.
        unreachable = page.evaluate("""() => {
          const {passable, surfaceY, free} = f041
          const width = 960, seen = new Uint8Array(width * width)
          const cell = (x,z) => Math.round((x+240)*2) + width*Math.round((z+220)*2)
          const queue = new Int32Array(seen.length)
          let count = 1
          queue[0] = cell(0,5)
          seen[queue[0]] = 1
          for (let i = 0; i < count; ++i) {
            const k = queue[i], y = surfaceY((k%width)/2-240, Math.floor(k/width)/2-220)
            for (const j of [k-1,k+1,k-width,k+width]) {
              if (j<0 || j>=seen.length || seen[j] || Math.abs(j%width-k%width)>1) continue
              if (!passable((j%width)/2-240, Math.floor(j/width)/2-220, y)) continue
              seen[j] = 1
              queue[count++] = j
            }
          }
          for (const [x,z] of [[2,-87],[119,-73],[172,-88],[184,-80],[174,-70],[116,218],[42,4.3]])
            if (free(x,z)) throw Error('Unexpected walkable surface at ' + [x,z])
          const stops = f041.stops.map(([,x,z]) => [x,z])
          return [...stops, [155,-186],[168,-84],[178,-80],[173,-74],[64,37],
                  [121,215.7],[-14,159],[131,174],[0,24],[-80,-14],[80,30]]
            .filter(([x,z]) => !free(x,z) || !seen[cell(x,z)])
        }""")
        self.assertEqual(unreachable, [])
        page.locator("#openPlan").click()
        page.wait_for_function("document.querySelector('#plan img').naturalWidth > 0")
        self.assertTrue(page.locator("#planPoint").is_visible())
        page.locator("#fitPlan").click()
        self.assertLessEqual(page.locator("#plan img").bounding_box()["height"], 500)
        before = page.evaluate("[f041.pos.x, f041.pos.z]")
        page.keyboard.press("5")
        page.keyboard.press("Escape")
        self.assertTrue(page.locator("#plan").is_hidden())
        self.assertEqual(page.evaluate("[f041.pos.x, f041.pos.z]"), before)
        page.keyboard.press("m")
        pins = page.locator("#pins button")
        self.assertEqual(pins.count(), 4)
        pins.first.click()
        for index in [1, 2, 3, 0]:
            page.locator("#ferry").click()
            choices = page.locator("#trainRoute button")
            self.assertEqual(choices.count(), 4)
            self.assertTrue(choices.nth((index-1) % 4).is_disabled())
            choices.nth(index).click()
            page.wait_for_function(
                """i => {
                  const {pos,stops,free} = f041
                  const [,x,z] = stops[9+i]
                  return pos.x===x && pos.z===z && free(x,z)
                }""", arg=index, timeout=5000)
        page.select_option("select", label="潮汐眺台")
        self.assertTrue(page.locator("#enterTower").is_hidden())
        page.keyboard.press("8")
        page.locator("#enterTower").click()
        self.assertTrue(page.locator("#trial article").is_visible())
        page.keyboard.press("Escape")
        self.assertTrue(page.locator("#trial").is_hidden())

        # Step the exact 3D decks, including the curve onto the lighthouse
        # bridge. A flood fill alone could pass via an alternate route.
        broken = page.evaluate("""async () => {
          const {bridges} = await (await fetch('./blockout.json')).json()
          const {passable, surfaceY} = f041
          const lines = [...bridges, [-2.4,-46,-2.4,-62], [-60,-14,-78,-14],
            [71,30,89,30], [-29,92.5,-40,92.5], [47,92.5,57,92.5],
            [155,200,121,215.7]]
          const paths = lines.map(([x,z,u,v]) => t => [x+t*(u-x),z+t*(v-z)])
          paths.push(t => [165-4*t-6*t*t,189+12*t-t*t])
          const bad = []
          for(const point of paths) {
            let y=surfaceY(...point(0))
            for(let i=0;i<=440;i++) {
              const [x,z]=point(i/440)
              if (!passable(x,z,y)) {bad.push([x,z,y,surfaceY(x,z)]); break}
              y=surfaceY(x,z)
            }
          }
          return bad
        }""")
        self.assertEqual(broken, [])

    def test_plan_matches_houses(self):
        """Every house stands on its SVG footprint, clear of its neighbours, with a reachable door."""
        root = Path(__file__).resolve().parents[1]
        plan = root / "floors/floor-041/assets/20261216_coast-plan.svg"
        demo = root / "docs/demos/floor-041"
        self.assertEqual(plan.read_bytes(), (demo / "coast-plan.svg").read_bytes())
        drawn = []
        for rect in ET.parse(plan).iter("{http://www.w3.org/2000/svg}rect"):
            if "data-lot" in rect.attrib:
                angle, x, z = map(float, rect.get("transform")[7:-1].split())
                drawn.append((x, z, float(rect.get("width")), float(rect.get("height")), angle))
        raw = gzip.decompress((demo / "layout-v2.bin.gz").read_bytes())
        size = int.from_bytes(raw[-4:], "little")
        parcels = json.loads(raw[-4 - size:-4])["parcels"]
        built = [(p["x"], p["z"], p["w"], p["d"], -math.degrees(p["a"])) for p in parcels]
        self.assertEqual(len(drawn), len(built))
        for one, two in zip(sorted(drawn), sorted(built)):
            for a, b in zip(one, two):
                self.assertAlmostEqual(a, b, places=2)
        problems = self.page.evaluate("""parcels => {
          const {free,passable,surfaceY} = f041
          const at = ({x,z,a},u,v) => [x+u*Math.cos(a)+v*Math.sin(a), z-u*Math.sin(a)+v*Math.cos(a)]
          const bad = []
          for (const p of parcels) for (const q of parcels) {
            if (p === q || Math.hypot(p.x-q.x,p.z-q.z) > 16) continue
            // Curved rows may share a sliver of wall, never a room.
            let hits = 0
            for (let u=-9;u<=9;u++) for (let v=-9;v<=9;v++) {
              const [x,z] = at(p,u*p.w/20,v*p.d/20)
              const du=x-q.x, dz=z-q.z
              if (Math.abs(du*Math.cos(q.a)-dz*Math.sin(q.a))<q.w/2 && Math.abs(du*Math.sin(q.a)+dz*Math.cos(q.a))<q.d/2) hits++
            }
            if (hits > 361*.08) bad.push(['overlap',p.x,p.z,hits/361])
          }
          const width=960, seen=new Uint8Array(width*width), queue=[]
          const point = k => [(k%width)/2-240, Math.floor(k/width)/2-220]
          const [,sx,sz] = f041.stops[0]
          queue[0] = Math.round((sx+240)*2)+width*Math.round((sz+220)*2)
          seen[queue[0]] = 1
          for (let i=0;i<queue.length;i++) {
            const k=queue[i], y=surfaceY(...point(k))
            for (const j of [k-1,k+1,k-width,k+width]) {
              if (j<0 || j>=seen.length || seen[j] || Math.abs(j%width-k%width)>1 || !passable(...point(j),y)) continue
              seen[j]=1; queue.push(j)
            }
          }
          for (const p of parcels.filter(p => p.row)) {
            const [x,z] = at(p,p.door,p.d/2+1.1)
            let near = false
            for (let i=-2;i<=2;i++) for (let j=-2;j<=2;j++)
              near ||= !!seen[Math.round((x+240)*2)+i+width*(Math.round((z+220)*2)+j)]
            if (!near) bad.push(['door',p.x,p.z])
          }
          return bad
        }""", parcels)
        self.assertEqual(problems, [])

    def test_market_clearance(self):
        problems = self.page.evaluate("""() => {
          const {free} = f041, errors = []
          // Cross the hall, walk behind the bottles and approach every shop label.
          for (const z of [-3, 0.22, 3.92]) {
            for (let i = 150; i <= 330; i++)
              if (!free(i/10, z)) errors.push(['aisle', i/10, z])
          }
          for (const x of [18, 22, 26, 30]) {
            for (const u of [-1.33, -0.44, 0.45, 1.34])
              if (!free(x+u, 3.21)) errors.push(['shop', x+u])
            for (const z of [-4.77, -1.14, 1.85])
              if (free(x, z)) errors.push(['counter', x, z])
          }
          for (const x of [16, 20, 24, 28, 32])
            if (free(x, 3.26)) errors.push(['post', x])
          return errors
        }""")
        self.assertEqual(problems, [])

    def test_plaza_and_pier(self):
        self.page.evaluate("""() => {
          const {warp, pos, zoneAt, passable, surfaceY, walkSpeed} = f041
          // A 28 x 12.5 m gathering space, including both future NPC pockets.
          for (let i=-140; i<=140; i++) for (let j=-52; j<=73; j++) {
            const x=i/10, z=j/10
            if (zoneAt(x,z)!==0 || !passable(x,z,0)) throw Error('Plaza blocked ' + [x,z])
          }
          // The shore path links the west approach to the foot of the bridge.
          for (let i=-300; i<=270; i++) for (const z of [5.6,6.4,7.2])
            if (!passable(i/10,z,0)) throw Error('Promenade blocked ' + [i/10,z])
          warp(0)
          if (pos.x!==-0.3 || pos.z!==9 || walkSpeed!==10.2) throw Error('Ferry timing changed')
          for (let i=90; i<=240; i++) {
            if (!passable(pos.x,i/10,surfaceY(pos.x,(i-1)/10))) throw Error('Pier blocked ' + i)
          }
        }""")

    def test_routes(self):
        # Flood-fill from the square, using the same collision check as the player.
        # Testing exact grid lines also catches gaps at the shared edges of platforms.
        missing = self.page.evaluate("""() => {
          const {warp, pos, passable, surfaceY, landmarkAt} = f041
          const targets = [
            // Café, market, terraces, net wharf and sunset lane.
            [-58.4,-10],[-42.4,28.2],[-46.2,2.6],
            [0,-46],[70,30],[0,24],[64,37],
            // Both ends of the orchard switchback, the café junction and both piers.
            [-58,-10],[-44,-14],[-59,-18.2],[-42,-18.2],
            [-46.2,3.4],[-46,13.8],[-39.7,26.8],[-37.5,40.6],[-27.8,28.8],
          ]
          for (let i=0; i<9; i++) {
            warp(i)
            if (landmarkAt(pos.x,pos.z) !== i) throw Error('Wrong landmark ' + i)
            // The full-map traversal verifies the distant destinations.
            if (i) {
              if (!f041.free(pos.x,pos.z)) throw Error('Blocked arrival ' + i)
            } else targets.push([pos.x,pos.z])
          }
          const visited = new Set(), queue = [[0,0]]
          for (const [x,z] of queue) {
            const y = surfaceY(x/5,z/5)
            for (const [u,v] of [[x+1,z],[x-1,z],[x,z+1],[x,z-1]]) {
              // Retain 20 cm precision within the harbour and its exits.
              if (u < -350 || u > 380 || v < -270 || v > 280) continue
              const key = u*1000+v
              if (visited.has(key) || !passable(u/5,v/5,y)) continue
              queue.push([u,v])
              visited.add(key)
            }
          }
          return targets.filter(([x,z]) => !visited.has(Math.round(x*5)*1000+Math.round(z*5)))
        }""")
        self.assertEqual(missing, [])

    def test_west_shore(self):
        # Walk the route itself. Flood fill could hide an obstruction by taking a detour.
        self.page.evaluate("""() => {
          const {passable, surfaceY, zoneAt} = f041
          const junction = [-46.2, 3.4]
          const walk = points => {
            let [x,z] = points[0]
            for (const [u,v] of points.slice(1)) {
              const n = Math.ceil(Math.hypot(u-x, v-z) / 0.15)
              const dx = (u-x)/n, dz = (v-z)/n
              for (let i=0; i<n; i++) {
                if (!passable(x+dx, z+dz, surfaceY(x,z))) throw Error('Blocked at ' + [x,z])
                x += dx
                z += dz
              }
            }
          }
          walk([[-23.4,3.4], junction])
          walk([[-46.8,-10], [-46.8,-7.5], [-45.25,-4], [-46.2,0], junction,
                [-45,9], [-46,13.8], [-43.5,18.8], [-39.7,23.8], [-39.7,28.8],
                [-37.5,28.8], [-37.5,40.5]])
          walk([[-37.5,28.8], [-27.8,28.8]])
          if (zoneAt(-46.8,-10)!==3 || zoneAt(...junction)!==6 || zoneAt(-37.5,28.8)!==5)
            throw Error('Unexpected west shore district')
        }""")

    def test_detail_budgets_and_shadow_cache(self):
        p = self.page
        p.wait_for_function("f041.detailStats().house?.counts.reduce((a,b)=>a+b,0)>300")
        stats = p.evaluate("f041.detailStats()")
        for kind, budget in [('house', [15000,4000,800,150]), ('rock', [600,180,48,12]),
                             ('lamp', [3600,300,60,12])]:
            for actual, limit in zip(stats[kind]['peak'], budget):
                self.assertGreater(actual, 0)
                self.assertLessEqual(actual, limit)
        trees = p.evaluate("""async () => {
          const {treeGeometry,species,forms}=await import('./assets/vegetation/trees.js')
          return [0,1,2,3].map(i=>Math.max(...Object.keys(species).flatMap(k=>
            forms.map((_,f)=>treeGeometry(k,f,i).index.count/3))))
        }""")
        for actual, limit in zip(trees, [8000,2000,400,40]):
            self.assertLessEqual(actual, limit)
        p.evaluate("f041.look(0, 10, 15, 0, -.3)")
        p.wait_for_function("f041.detailStats().lamp.counts[0]>0")
        updates = p.evaluate("f041.lighting.cascades.updates")
        p.evaluate("f041.look(0, 155, 15, 0, -1.3)")
        p.wait_for_function("f041.detailStats().lamp.counts[0]===0")
        far = p.evaluate("f041.detailStats()")
        for kind in stats:
            self.assertEqual(sum(stats[kind]['counts']), sum(far[kind]['counts']))
            self.assertGreater(far[kind]['counts'][3], 0)
        after = p.evaluate("f041.lighting.cascades.updates")
        self.assertGreater(after[0], updates[0])
        self.assertEqual(after[2], updates[2])
        p.evaluate("f041.warp(0)")

    def test_parts_added_after_the_first_level(self):
        # Walking while the outer districts load gives a house its level before its parts arrive.
        counts = self.page.evaluate("""async () => {
          const T=await import('./three.module.min.js'), {createDetail}=await import('./detail.js')
          const scene=new T.Scene(), camera=new T.PerspectiveCamera(), detail=createDetail(scene)
          const box=new T.BoxGeometry(), paint=new T.MeshBasicMaterial()
          const house=detail.group('house',0,0,0)
          const add=()=>detail.trim(house,box,true,paint,new T.Matrix4(),new T.Color())
          const shown=()=>scene.children.reduce((n,o)=>n+(o.isInstancedMesh && o.visible ? o.count : 0),0)
          const result=[]
          detail.update(camera)
          for(let i=0;i<3;i++){
            add()
            detail.update(camera)
            result.push(shown())
          }
          return result
        }""")
        self.assertEqual(counts, [1, 2, 3])

    def test_forest_levels(self):
        p = self.page
        p.evaluate("f041.warp(3)")
        p.wait_for_function("f041.treeCounts()[0] > 0")
        near = p.evaluate("f041.treeCounts()")
        p.evaluate("f041.look(-15, 105, 22, 0, -1.3)")
        p.wait_for_function("f041.treeCounts()[0] === 0")
        far = p.evaluate("f041.treeCounts()")
        self.assertEqual(sum(near), sum(far))
        self.assertGreater(far[3], near[3])
        p.evaluate("f041.warp(0)")

    def test_asset_shapes(self):
        errors = self.page.evaluate("""async () => {
          const {catalogue, previewLibrary} = await import('./assets/registry.js')
          const {treeLibrary, forms} = await import('./assets/vegetation/trees.js')
          const {lemonShape} = await import('./assets/fruit.js')
          const {sceneProfiles} = await import('./assets/profiles.js')
          const get = previewLibrary({apply() {}}, null), tree = treeLibrary()
          const bad = [], ids = new Set(catalogue.map(a => a.id))
          if (ids.size !== catalogue.length) bad.push('duplicate exhibit id')
          for (const id of ['lighthouse','watermill','tram','station','sanctuary','house','gate',
                             'vine','grapes','lavender','trade-sign','courtyard'])
            if (!ids.has(id)) bad.push(id)
          // Compare geometry, ignoring paint and materials.
          for (const [id,min] of Object.entries({fruit:8,produce:8,pastry:4,bottle:4,mug:3,courtyard:3,'trade-sign':3})) {
            const labels = catalogue.find(a => a.id === id).forms
            const shapes = labels.map((_, i) => {
              const {size, triangles} = get(id,i,0)
              return [triangles,...size.toArray().map(v => v.toFixed(5))].join('/')
            })
            if (labels.length < min || new Set(shapes).size !== labels.length) bad.push(id)
          }
          // Each baked lemon must be a uniformly scaled copy, even on a tall tree.
          for (const lod of [0,1]) {
            const profile = (lod ? sceneProfiles.get(lemonShape) : lemonShape).attributes.position
            for (let f=0; f<forms.length; f++) {
              const {color,position} = tree('lemon',f,lod).geometry.attributes
              let count = 0
              for (let i=0; i<color.count; i++) {
                if (color.getX(i)<.99 || color.getY(i)<.49 || color.getZ(i)>.01) continue
                const scale = (position.getY(i)-position.getY(i+profile.count-1)) /
                              (profile.getY(0)-profile.getY(profile.count-1))
                for (let j=0; j<profile.count; j++) {
                  for (const axis of ['getX','getY','getZ']) {
                    const delta = position[axis](i+j)-position[axis](i)
                    if (Math.abs(delta-scale*(profile[axis](j)-profile[axis](0))) > .00001)
                      return ['distorted lemon', f, lod, i, j, axis]
                  }
                }
                count++
                i += profile.count-1
              }
              if (!count) bad.push('missing lemons ' + f + '/' + lod)
            }
          }
          return bad
        }""")
        self.assertEqual(errors, [])

    def test_daylight_defaults(self):
        expected = dict(span=0, exposure=1.18, contact=1.05, clouds=.38, direct=4.4,
                        fill=.26, haze=1.05, saturation=1.05, contrast=1)
        self.assertEqual(self.page.evaluate("f041.lighting.settings"), expected)
        values = self.page.evaluate("""() => {
            const fields = document.querySelectorAll('#lighting-panel input')
            for(const field of fields){
                field.value=field.min
                field.dispatchEvent(new Event('input'))
            }
            document.querySelector('#lighting-reset').click()
            return Object.fromEntries([...fields].map(f=>[f.id.slice(9),f.valueAsNumber]))
        }""")
        self.assertEqual(self.page.evaluate("f041.lighting.settings"), expected)
        self.assertEqual(values, {k:v for k,v in expected.items() if k!='span'})

    def test_frame_meter(self):
        p = self.page
        p.evaluate("document.querySelector('#perf-open').click()")
        p.wait_for_selector('#perf-stats b')
        self.assertRegex(p.locator('#perf-open').inner_text(), r'\d+\.\d FPS')
        self.assertIn('MiB', p.locator('#perf-stats').inner_text())
        p.keyboard.press('p')
        self.assertTrue(p.locator('#perf-stats').is_hidden())

    def test_gallery(self):
        gallery = self.page.context.browser.new_page()
        self.addCleanup(gallery.close)
        gallery.on("pageerror", lambda e: self.errors.append(str(e)))
        gallery.on("console", lambda m: self.errors.append(m.text) if m.type == "error" else None)
        gallery.goto(self.url.replace("?debug", "showcase.html#fruit/7"))
        gallery.wait_for_selector("#stage canvas")
        self.assertEqual(gallery.locator('#forms [aria-pressed="true"]').inner_text(), "草莓")
        gallery.locator("#lod-only").check()
        supported = gallery.locator("#catalogue button:visible")
        self.assertEqual(set(supported.evaluate_all("bs=>bs.map(b=>b.dataset.id)")),
                         {'house','lamp','rock','oak','lemon','cherry','cypress'})
        gallery.locator("#search").fill("住宅")
        self.assertEqual(supported.count(), 1)
        supported.first.click()
        gallery.wait_for_function("location.hash==='#house'")
        gallery.locator("#search").fill("")
        for key in ['house', 'lamp', 'rock', 'cherry']:
            gallery.locator(f'nav [data-id="{key}"]').click()
            gallery.wait_for_function("key=>document.querySelector('nav [aria-pressed=true]').dataset.id===key", arg=key)
            triangles = []
            for level in range(4):
                gallery.locator("#lod button").nth(level+1).click()
                self.assertIn(f"LOD {level}", gallery.locator("#metres").inner_text())
                triangles.append(int(gallery.locator("#tris").inner_text().replace(",", "")))
            self.assertTrue(all(a>b>0 for a,b in zip(triangles,triangles[1:])), triangles)
        gallery.locator("#lod button").first.click()
        gallery.locator("#lod-only").uncheck()
        # Shared models download on demand and have their own test.
        gallery.locator(".sources label").nth(1).click()
        gallery.locator("#folds").click()
        choices = gallery.locator("#catalogue button:visible")
        self.assertGreaterEqual(choices.count(), 8)
        for button in choices.all():
            button.click()
            gallery.wait_for_function("name => document.querySelector('h1').textContent === name",
                                      arg=button.inner_text().strip())
            self.assertGreater(int(gallery.locator("#tris").inner_text().replace(",", "")), 0)
        gallery.set_viewport_size({"width": 390, "height": 844})
        gallery.locator('nav [data-id="cat"]').click()
        self.assertEqual(gallery.locator("#resident option").count(), 16)
        gallery.locator("#resident").select_option("4")
        self.assertEqual(gallery.locator("#visit").get_attribute("href"), "./?cat=4")
        gallery.locator("#frame").press("Home")
        self.assertEqual(gallery.locator("#play").inner_text(), "播放")
        gallery.locator("#frame").press("ArrowRight")
        self.assertEqual(gallery.locator("#frameNumber").inner_text(), "2 / 120")
        gallery.locator('#actions [data-action="pounce"]').click()
        gallery.locator("#rate").select_option("0.5")
        gallery.locator("#restart").click()
        gallery.wait_for_function("Number(document.querySelector('#frame').value) > 2")
        gallery.locator("#play").click()
        frame = gallery.locator("#frame").input_value()
        gallery.locator("#wire").click()
        self.assertEqual(gallery.locator("#frame").input_value(), frame)
        gallery.locator("#wire").click()
        self.assertTrue(gallery.evaluate("document.body.scrollWidth <= innerWidth"))
        choices.first.click()
        gallery.locator("#catControls").wait_for(state="hidden")
        gallery.locator("#forms button").nth(3).click()
        distance = gallery.locator("#distance")
        distance.press("End")
        self.assertIn("LOD 3", gallery.locator("#metres").inner_text())
        gallery.locator("#lod button").nth(1).click()
        self.assertIn("LOD 0", gallery.locator("#metres").inner_text())
        self.assertTrue(gallery.evaluate("document.body.scrollWidth <= innerWidth"))

    def test_shared_assets(self):
        gallery = self.page.context.browser.new_page()
        self.addCleanup(gallery.close)
        gallery.on("pageerror", lambda e: self.errors.append(str(e)))
        downloads = []
        gallery.on("request", lambda r: downloads.append(r.url) if ".glb" in r.url else None)
        gallery.goto(self.url.replace("?debug", "showcase.html"))
        shown = gallery.locator("#catalogue button:visible")
        gallery.wait_for_function("document.querySelector('h1').textContent")
        # Only the chosen asset's category starts open.
        folds = gallery.locator("#catalogue details")
        self.assertEqual(folds.evaluate_all("d=>d.filter(x=>x.open).length"), 1)
        gallery.locator("#folds").click()
        everything = shown.count()
        gallery.locator(".sources label").nth(1).click()
        own = shown.count()
        gallery.locator("#folds").click()
        self.assertEqual(shown.count(), 0)
        self.assertEqual(downloads, [])
        library = Path(__file__).resolve().parents[1] / "docs/shared/models/manifest.json"
        models = {m["id"]: m for m in json.loads(library.read_text(encoding="utf-8"))["models"]}
        loaded = "() => document.querySelector('#status').hidden && /^\\d/.test(document.querySelector('#tris').textContent)"
        gallery.locator(".sources label").nth(2).click()
        gallery.wait_for_function(loaded)
        # A search unfolds its matches, then restores the previous folds.
        before = folds.evaluate_all("d=>d.map(x=>x.open)")
        gallery.locator("#search").fill("寶箱")
        self.assertEqual(shown.count(), 2)
        gallery.locator("#search").fill("")
        self.assertEqual(folds.evaluate_all("d=>d.map(x=>x.open)"), before)
        if gallery.locator("#folds").inner_text() == "全部展開":
            gallery.locator("#folds").click()
        self.assertEqual(set(shown.evaluate_all("bs=>bs.map(b=>b.dataset.id)")), set(models))
        self.assertEqual(everything, own + len(models))
        self.assertTrue(gallery.locator("#lod-only").is_hidden())
        names = shown.all_inner_texts()
        self.assertEqual(len(names), len(set(names)))
        gallery.locator('#catalogue [data-id="monster_crab"]').click()
        gallery.wait_for_function("document.querySelectorAll('#clips button').length === 9")
        triangles = lambda: int(gallery.locator("#tris").inner_text().replace(",", ""))
        self.assertEqual(triangles(), models["monster_crab"]["triangles"])
        gallery.locator("#clips button").nth(2).click()
        self.assertEqual(gallery.locator("#clips [aria-pressed=true]").count(), 1)
        gallery.locator("#forms button").nth(1).click()
        gallery.wait_for_function(loaded)
        self.assertEqual(triangles(), models["monster_crab"]["low_detail_triangles"])
        # A failed download offers a retry and leaves the gallery usable.
        gallery.route("**/arms.glb", lambda route: route.abort())
        gallery.locator('#catalogue [data-id="arms"]').click()
        gallery.locator("#retry").wait_for(state="visible")
        gallery.unroute("**/arms.glb")
        gallery.locator("#retry").click()
        gallery.wait_for_function(loaded)
        self.assertEqual(triangles(), models["arms"]["triangles"])
        # The full page lists every model. Choosing one returns to the viewer.
        gallery.locator("#browse").click()
        self.assertTrue(gallery.locator("#stage").is_hidden())
        self.assertEqual(shown.count(), len(models))
        gallery.locator('#catalogue [data-id="arms"]').click()
        gallery.locator("#stage").wait_for(state="visible")
        gallery.wait_for_function("document.querySelector('#stage canvas').getBoundingClientRect().width > 100")
        # The last choice wins when two downloads overlap.
        gallery.evaluate("location.hash='npc_town_gate_guard'; setTimeout(()=>location.hash='arms_yuuki')")
        gallery.wait_for_function("document.querySelector('h1').textContent.startsWith('優希')")
        gallery.wait_for_function(loaded)
        self.assertEqual(triangles(), models["arms_yuuki"]["triangles"])
        gallery.set_viewport_size({"width": 390, "height": 844})
        self.assertTrue(gallery.evaluate("document.body.scrollWidth <= innerWidth"))
        gallery.locator(".sources label").nth(1).click()
        gallery.locator("#origin").wait_for(state="hidden")

    def test_ferry(self):
        p = self.page
        p.keyboard.press("1")
        p.keyboard.down("s")
        p.wait_for_function("f041.pos.z > 22")
        p.keyboard.up("s")
        p.locator("#ferry").click()
        p.keyboard.down("w")
        p.wait_for_function("f041.pos.z > 91.5")
        p.keyboard.up("w")
        self.assertTrue(p.evaluate("""() => {
          for (let x=-30.5; x<48; x+=0.1)
            if (!f041.passable(x,92.5,f041.surfaceY(x-0.1,92.5))) return false
          return true
        }"""))
        p.keyboard.down("s")
        p.wait_for_function("f041.pos.z < 72")
        p.keyboard.up("s")
        p.locator("#ferry").click()
        self.assertLess(p.evaluate("f041.pos.z"), 27)

    def test_map_and_wildlife(self):
        p = self.page
        p.keyboard.press("1")
        p.keyboard.press("m")
        for width, height in [(390, 844), (1366, 768), (800, 500)]:
            p.set_viewport_size({"width": width, "height": height})
            p.wait_for_function("""() => [...document.querySelectorAll('#pins button')].every(b => {
              const r=b.getBoundingClientRect()
              return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2) === b
            })""")
        pins = p.locator("#pins button")
        self.assertEqual(pins.count(), 4)
        pins.nth(3).click()
        self.assertTrue(p.evaluate("f041.pos.x===f041.stops[12][1] && f041.pos.z===f041.stops[12][2]"))
        p.select_option("#fastTravel", label="檸檬梯田")
        self.assertTrue(p.evaluate("f041.zoneAt(f041.pos.x, f041.pos.z) === 3 && f041.pos.z <= -9"))
        p.keyboard.press("c")
        p.keyboard.press("ArrowRight")
        self.assertIn("白桃", p.locator("#catLabel").text_content())
        p.locator("#catJump").click()
        p.wait_for_function("f041.cats[1].act === 'pounce'")
        p.keyboard.press("ArrowLeft")
        self.assertIn("看船椅", p.locator("#catLabel").text_content())
        p.keyboard.press("l")
        actions = p.evaluate("""() => {
          const {cats,animateCats,animateAir,free} = f041
          const actions = new Set(), start=performance.now()/1000
          const bird = animateAir.where('gull',0)
          animateAir(start+5)
          if (bird[0] === animateAir.where('gull',0)[0]) throw Error('Static bird')
          const walked = new Set(), jumped = new Set(), landed = new Set(), returned = new Set()
          for(let i=0;i<800;i++){
            animateCats(start+i/10)
            for (const cat of cats) {
              const {x,y,z}=cat.root.position
              const {bounds:[w,e,n,s],perch,name}=cat.home
              if (!Number.isFinite(x+y+z+cat.yaw)) throw Error('Invalid pose '+name)
              if (cat.jump && y>Math.max(cat.jump.from.y,cat.jump.to.y)+0.15) jumped.add(name)
              if (perch && (cat.perched || cat.jump)) {
                const [a,b]=perch.from, [u,v,h]=perch.to
                const t=((x-a)*(u-a)+(z-b)*(v-b))/((u-a)**2+(v-b)**2)
                if (t < -0.001 || t > 1.001 || Math.hypot(x-a-t*(u-a),z-b-t*(v-b))>0.001)
                  throw Error('Left jump corridor '+name)
                if (!cat.jump) {
                  if (Math.hypot(x-u,y-h,z-v)>0.001) throw Error('Missed perch '+name)
                  landed.add(name)
                }
              } else {
                if (!free(x,z) || x<w-0.001 || x>e+0.001 || z<n-0.001 || z>s+0.001)
                  throw Error('Left territory '+name)
                if (landed.has(name)) returned.add(name)
              }
              if (cat.travel>1) walked.add(name)
              actions.add(cat.act)
            }
          }
          if (walked.size!==16 || jumped.size!==16 || returned.size!==10)
            throw Error('Incomplete routes '+[walked.size,jumped.size,returned.size])
          return [...actions]
        }""")
        self.assertTrue({"walk", "trot", "jump", "pounce"}.issubset(actions))
        self.assertTrue({"sit", "loaf"}.intersection(actions))
        p.keyboard.press("c")
        p.keyboard.press("l")

    def test_trial(self):
        p = self.page
        p.keyboard.press("8")
        p.locator("#enterTower").click()
        choices = p.locator("#choices button")
        for _ in range(2):
            choices.first.click()
        self.assertIn("→", p.locator("#trial p").inner_text())
        p.locator("#rings button").nth(2).click()
        choices.nth(3).click()
        p.goto(self.url + "&lang=en")
        p.wait_for_function("!!window.f041", timeout=90000)
        p.keyboard.press("8")
        p.locator("#enterTower").click()
        self.assertTrue(p.locator("#rings button").nth(2).is_disabled())
        for i in [1, 0, 2, 0, 1]:
            choices.nth(i).click()
        self.assertIn("Mio wakes", p.locator("#trial p").inner_text())
        choices.first.click()
        self.assertEqual(p.locator("#rings button:enabled").count(), 3)
        p.keyboard.press("Escape")
        self.assertTrue(p.locator("#trial").is_hidden())

    def test_view_links(self):
        p = self.page
        p.goto(self.url + "&view=market")
        p.wait_for_function("!!window.f041 && f041.cam.rotation.y < 0", timeout=90000)
        self.assertIn("市集外廊", p.locator("#survey").text_content())
        # A reversed camera here frames the harbour instead of the stalls.
        self.assertTrue(p.evaluate("f041.cam.getWorldDirection(f041.cam.position.clone()).z < -0.8"))
        for label in ["玻璃市集", "鏡湖觀瀑台", "翡翠瀑布", "燈塔公會旗"]:
            p.keyboard.press("v")
            self.assertIn(label, p.locator("#survey").text_content())
        p.keyboard.press("f")
        self.assertTrue(p.locator("#survey").is_hidden())


if __name__ == "__main__":
    unittest.main()
