"""Render the entire gallery using the same builders as the turntable."""
from pathlib import Path
from threading import Thread
import os
import unittest

from functools import partial
from test_floor_041 import Handler, Server, sync_playwright


@unittest.skipUnless(sync_playwright, "Requires Python Playwright")
class GalleryMaterials(unittest.TestCase):
    def test_finishes(self):
        docs = Path(__file__).resolve().parents[1] / "docs"
        folder = docs / "demos/floor-041/assets/materials"
        sizes = [(folder / name).stat().st_size for name in ("workshop.webp", "natural.webp", "limewash.webp")]
        self.assertLessEqual(max(sizes), 500 * 1024)
        self.assertLessEqual(sum(sizes), 1024 * 1024)
        server = Server(("127.0.0.1", 0), partial(Handler, directory=str(docs)))
        Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        with sync_playwright() as driver:
            browser = driver.chromium.launch(
                channel=os.getenv("F041_BROWSER", "chrome"), args=["--enable-unsafe-swiftshader"]
            )
            page = browser.new_page()
            errors = []
            page.on("response", lambda r: errors.append(r.url) if r.status >= 400 else None)
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            url = f"http://127.0.0.1:{server.server_port}/demos/floor-041/"
            page.route(url + "fixture.html", lambda route: route.fulfill(
                content_type="text/html", body='<link rel="icon" href="data:,">'
            ))
            page.goto(url + "fixture.html")
            result = page.evaluate("""async () => {
              const T=await import('./three.module.min.js')
              const {catalogue,previewLibrary,isBuilding}=await import('./assets/registry.js')
              const {surfaceAtlas}=await import('./assets/materials/surfaces.js')
              const {loadWorkshop}=await import('./assets/materials/workshop.js')
              const atlas=surfaceAtlas()
              const scans=await loadWorkshop()
              if(!(await atlas.ready) || scans.length!==2 || !scans.every(Boolean)) throw Error('Missing texture')
              const get=previewLibrary(atlas,await new T.TextureLoader().loadAsync('./assets/limestone.webp'))
              const renderer=new T.WebGLRenderer()
              renderer.setSize(192,192)
              const scene=new T.Scene(), camera=new T.PerspectiveCamera(35,1,.005,1000)
              const sun=new T.DirectionalLight(0xffefd4,2.45)
              sun.position.set(4,9,5)
              scene.add(sun,new T.HemisphereLight(0xfffefa,0xc6deed,1.35))
              const samples=new Set(['wall-lamp','gate','observatory','mug','sail','tram','fruit','bread',
                'house','parasol','cafe','station','arch','spring'])
              const pages=new Set()
              let forms=0, structures=0, islands=0
              for(const {id,forms:variants} of catalogue) for(let i=0;i<variants.length;i++){
                const {model,size}=get(id,i,0)
                if(isBuilding(id)){
                  structures++
                  const map=model.userData.albedo
                  if(!map?.isDataTexture || pages.has(map) || map.colorSpace!==T.SRGBColorSpace)
                    throw Error('Missing or reused albedo: '+id)
                  pages.add(map)
                  const {width,height,data}=map.image
                  if(data.length!==4*width*height || !data.some((n,k)=>k%4===0 && n!==data[k+2]))
                    throw Error('Empty albedo: '+id)
                  let charts=0
                  model.traverse(o=>{
                    if(!o.userData.baked) return
                    const {fabricUV,position,fabricRect}=o.geometry.attributes
                    const attr=fabricUV??fabricRect
                    if(!attr || attr.count!==(fabricRect?o.count:position.count) ||
                       !attr.array.some(n=>n>0)) throw Error('Invalid UV chart: '+[id,o.geometry.userData.structure,attr?.count,o.count,position.count,attr?.array.some(n=>n>0)])
                    charts+=o.userData.baked
                  })
                  if(!charts) throw Error('No baked surfaces: '+id+'/'+i)
                  islands+=charts
                }
                const span=Math.max(size.x,size.y,size.z)
                camera.position.set(span,size.y*.45+span,2.25*span)
                camera.lookAt(0,size.y*.45,0)
                scene.add(model)
                renderer.render(scene,camera)
                if(samples.has(id) && !i){
                  const before=renderer.domElement.toDataURL()
                  const calls=renderer.info.render.calls
                  atlas.enabled.value=0
                  renderer.render(scene,camera)
                  if(renderer.info.render.calls!==calls || before===renderer.domElement.toDataURL())
                    throw Error('Check texture switch: '+id)
                  atlas.enabled.value=1
                }
                scene.remove(model)
                forms++
              }
              renderer.dispose()
              return [catalogue.length,forms,structures,islands]
            }""")
            self.assertGreaterEqual(result[0], 77)
            self.assertGreaterEqual(result[1], 155)
            self.assertGreaterEqual(result[2], 49)
            self.assertEqual(errors, [])
            # A missing optional scan must not stop the gallery from opening.
            page.route("**/natural.webp", lambda route: route.fulfill(status=200, body=b""))
            page.route("**/limewash.webp", lambda route: route.fulfill(status=200, body=b""))
            page.goto(url + "showcase.html#cafe")
            page.wait_for_selector("#stage canvas")
            page.wait_for_function("document.querySelector('#tris').textContent.match(/[1-9]/)")
            loaded = page.evaluate("""async () => (await (await import('./assets/materials/workshop.js'))
              .loadWorkshop()).map(Boolean)""")
            self.assertEqual(loaded, [True, False])
            self.assertEqual(errors, [])
            print(f"{result[0]} exhibits, {result[1]} variants, {sum(sizes)} bytes, "
                  f"{result[2]} architectural variants, {result[3]} charts")


if __name__ == "__main__":
    unittest.main()
