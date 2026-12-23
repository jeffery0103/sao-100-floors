"""The loop of four attacks, what a hit sets off and how far it reaches, in exact steps of 1/60 s on the real page."""
from math import cos, pi, sin

STEPS = """() => {
  // The music fades on the same clock, so every waiting callback is kept, not just the last.
  let queue = new Map(), last = 0, now = performance.now();
  window.requestAnimationFrame = run => { queue.set(++last,run); return last; };
  window.cancelAnimationFrame = id => { queue.delete(id); };
  const step = at => { const due = queue; queue = new Map(); for (const run of due.values()) run(at); };
  const {fight,player,actions} = test24, {renderer} = review24, draw = renderer.render;
  window.tick = (count = 1, see = () => {}, show = false) => {
    if (!show) renderer.render = () => {};
    for (let i = 0; i < count; i++) { now += 1000/60; step(now); see(i); }
    renderer.render = draw;
  };
  window.click = () => actions.dispatch({id:'combat.attack',phase:'fire'});
  window.put = (x,z) => { test24.teleport(x,z); test24.face(0); tick(150); };
  const V = () => new (Object.getPrototypeOf(test24.camera.position).constructor)();
  window.sword = () => {
    const {poser,length} = fight.probe(), node = poser.grip.children.find(o => !o.isBone);
    node.updateWorldMatrix(true,false);
    return [node.localToWorld(V()),node.localToWorld(V().set(0,length,0))];
  };
  const keys = ['spine','chest','upper','lower','hand','offUpper','offLower','thighR','calfR','thighL','calfL'];
  window.turns = last => Object.fromEntries(keys.map(k => [k,fight.probe().poser.bone(k)?.quaternion.clone()]).filter(e => e[1]));
  // A busy machine may take a while to hand over the next picture.
  return new Promise(done => { const look = () => queue.size ? done() : setTimeout(look,50); setTimeout(look,300); });
}"""
# The middle straw dummy of the yard.
DUMMY = (116.6,-34)


def spot(away, angle=0):
    return [DUMMY[0]+away*cos(angle),DUMMY[1]+away*sin(angle)]


def loops(page, hero):
    page.evaluate("([x,z]) => put(x,z)",spot(1.8))
    row = page.evaluate("""() => {
      const {fight,player} = test24, order = [], joins = [], began = fight.probe().swings;
      let clicks = 0, last = null, before = sword(), at = player.clone(), bones = turns(), worst = [0,''], idle = 0;
      for (let i = 0; i < 900; i++) {
        if (clicks < 12 && click() === 'accepted') clicks++;
        tick();
        const p = fight.probe(), now = sword(), after = turns();
        for (const k in after) { const a = bones[k].angleTo(after[k])*180/Math.PI; if (a > worst[0]) worst = [a,k+' in '+p.move+' at '+p.t]; }
        if (p.confirmed && p.move !== last) {
          order.push(p.move+1);
          // The tip against the body, so the step forward does not count.
          if (last !== null) joins.push([now[1].clone().sub(player).distanceTo(before[1].clone().sub(at)),
            now[1].clone().sub(now[0]).angleTo(before[1].clone().sub(before[0]))*180/Math.PI]);
        }
        last = p.confirmed ? p.move : last === null ? null : -1;
        before = now; at.copy(player); bones = after;
        if (order.length === 12 && !p.confirmed) idle++;
        if (idle && !p.settling) break;
      }
      const p = fight.probe();
      return {order,clicks,idle,worst,swings:p.swings-began,tip:Math.max(...joins.map(j => j[0])),aim:Math.max(...joins.map(j => j[1]))};
    }""")
    assert row["order"] == [1,2,3,4]*3 and row["clicks"] == 12, row
    # The exact joint is checked in Node. Here the first 1/60 s of the new swing is already in it.
    assert row["tip"] <= .25 and row["aim"] <= 15, f"{hero}: the next attack starts elsewhere: {row}"
    assert row["idle"] <= 30, f"{hero} needs {row['idle']} steps back to the guard"
    # The forearm of a thrust is the fastest joint: it opens by a quarter turn within two or three steps.
    assert row["worst"][0] < 75, f"{hero} jumps: {row['worst']}"
    print(f"  {hero}: first step after a joint {row['tip']*100:.1f} cm and {row['aim']:.1f} degrees, guard after {row['idle']} steps,"
          f" at most {row['worst'][0]:.0f} degrees a step ({row['worst'][1]})",flush=True)


def reach(page, hero):
    """Every attack of the loop from 20 sides at 1.8 m, then from too far away."""
    play = """([x,z,move]) => {
      const {fight} = test24;
      put(x,z);
      for (let i = 0; i < 400; i++) {
        const p = fight.probe();
        if (!p.confirmed && p.next === move) break;
        if (!p.confirmed || p.t > 2) click();
        tick();
      }
      // The attacks before this one may have moved the hero.
      test24.teleport(x,z);
      click(); tick();
      const hits = fight.probe().hits;
      let move0 = fight.probe().move;
      for (let i = 0; i < 80 && fight.probe().confirmed; i++) tick();
      return [move0,fight.probe().hits-hits];
    }"""
    counts = []
    for move in range(4):
        got = [page.evaluate(play,[*spot(1.8,i*pi/10),move]) for i in range(20)]
        assert all(m == move for m, _ in got), got
        want = 2 if hero == "asuna" and move == 2 else 1
        counts.append(sum(n == want for _, n in got))
        assert counts[-1] >= 19, f"{hero} {move+1} hits {counts[-1]} of 20: {got}"
        far = [page.evaluate(play,[*spot(4,a),move])[1] for a in (-.2,0,.2,pi-.1,pi,pi+.1)]
        assert not any(far), f"{hero} {move+1} hits from 4 m: {far}"
    near = page.evaluate(play,[*spot(3.3),0])[1]
    assert near == 1, f"{hero} does not close in from 3.3 m"
    print(f"  {hero}: hits of 20 from 1.8 m {counts}, none from 4 m, one step closes in from 3.3 m",flush=True)


def impact(page, hero):
    page.evaluate("([x,z]) => put(x,z)",spot(1.8))
    rows = page.evaluate("""() => {
      const {fight,camera} = test24, rows = [];
      let hits = fight.probe().hits, number = null;
      for (let i = 0; i < 500 && rows.length < 4; i++) {
        const before = sword()[1];
        click(); tick();
        const p = fight.probe();
        if (p.hits === hits) continue;
        hits = p.hits;
        const row = {move:p.move+1,stop:p.stop,kick:fight.kick.length(),count:p.count,marks:review24.scene.children.filter(o => o.isInstancedMesh && o.geometry.attributes.info)[0].count};
        const n = fight.view(camera).numbers.at(-1);
        Object.assign(row,{value:n.value,x:n.x,y:n.y});
        const still = p.t;
        let held = 0, high = 0, lean;
        while (fight.probe().stop) { tick(); held++; }
        for (let k = 0; k < 12; k++) { tick(); const [x,z] = fight.probe().tilt, l = Math.hypot(x,z); if (l > high) [high,lean] = [l,[x,z]]; }
        hits = fight.probe().hits;
        if (!rows.some(r => r.move === row.move)) rows.push({...row,held,lean:high,dir:lean});
      }
      return rows;
    }""")
    assert sorted(r["move"] for r in rows) == [1,2,3,4], rows
    for r in rows:
        assert r["stop"] == (6 if r["move"] == 4 else 3) and r["marks"] > 0 and 0 < r["x"] < 1 and 0 < r["y"] < 1, r
    heavy = next(r for r in rows if r["move"] == 4)
    assert all(heavy["lean"] > 1.3*r["lean"] and heavy["kick"] > 2*r["kick"] for r in rows if r is not heavy), rows
    print(f"  {hero}: "+", ".join(f"{r['move']}: stop {r['stop']}, damage {r['value']}, lean {r['lean']*57.3:.0f} deg" for r in rows),flush=True)


def miss(page):
    page.evaluate("([x,z]) => put(x,z)",spot(4.3))
    row = page.evaluate("""() => { const {fight} = test24, h = fight.probe().hits; let stop = 0, light = 0;
      click(); tick(40,() => { stop = Math.max(stop,fight.probe().stop); light = Math.max(light,...review24.scene.children.filter(o => o.isMesh && o.geometry.attributes.shade).map(o => o.geometry.drawRange.count)); });
      return [fight.probe().hits-h,stop,light,fight.view(test24.camera).numbers.filter(n => !n.miss).length]; }""")
    # Since the empty-swing change a miss floats a MISS tag (no damage number); only damage numbers count here.
    assert row[0] == 0 and row[1] == 0 and row[3] == 0 and row[2] > 0, f"a miss: {row}"


def late(page):
    """A click a moment after the end goes on, a later one starts again. The count ends by itself."""
    for wait, want in ((10,1),(20,0)):
        page.evaluate("([x,z]) => put(x,z)",spot(1.8))
        got = page.evaluate("""wait => { const {fight} = test24; click(); tick(2); for (let i = 0; i < 60 && fight.probe().confirmed; i++) tick();
          tick(wait); click(); tick(2); return fight.probe().move; }""",wait)
        assert got == want, f"{wait} steps after the end: attack {got+1}"
    page.evaluate("tick(30)")
    assert page.evaluate("test24.fight.probe().count") > 0
    page.evaluate("tick(2,() => {},true)")
    assert page.locator("#combo").is_visible()
    page.evaluate("tick(110,() => {},true)")
    assert page.evaluate("test24.fight.probe().count") == 0 and not page.locator("#combo").is_visible()


def first(session):
    """The first attack after loading, with real rendering: no shader is built during it."""
    with session() as page:
        page.evaluate(STEPS)
        page.evaluate("([x,z]) => { put(x,z); tick(3,() => {},true); }",spot(1.8))
        # The tailor's keeper streams in once the quay is near; her shader is built when she is added, not by the attack.
        page.wait_for_load_state("networkidle")
        page.evaluate("tick(3,() => {},true)")
        row = page.evaluate("""() => { const {renderer} = review24, built = renderer.info.programs.length, times = [];
          click(); for (let i = 0; i < 40; i++) { const t = performance.now(); tick(1,() => {},true); renderer.getContext().finish(); times.push(performance.now()-t); }
          return {built:renderer.info.programs.length-built,worst:Math.max(...times),usual:times.sort((a,b) => a-b)[20]}; }""")
        assert row["built"] == 0, f"{row['built']} shaders built by the first attack"
        print(f"  first attack: no new shader, slowest picture {row['worst']:.1f} ms, usual {row['usual']:.1f} ms",flush=True)


def phone(session):
    for width, height in ((390,844),(844,390),(320,568)):
        with session(has_touch=True,is_mobile=True,viewport=dict(width=width,height=height)) as page:
            page.evaluate(STEPS)
            page.evaluate("([x,z]) => put(x,z)",spot(1.8))
            page.evaluate("() => { for (let i = 0; i < 60; i++) { click(); tick(); } tick(1,() => {},true); }")
            count = page.locator("#combo").bounding_box()
            for button in page.locator("#combat button").all()+[page.locator("#stick")]:
                b = button.bounding_box()
                assert (count["x"]+count["width"] <= b["x"] or b["x"]+b["width"] <= count["x"]
                        or count["y"]+count["height"] <= b["y"] or b["y"]+b["height"] <= count["y"]), f"the count covers a button at {width}x{height}"


def run(session):
    first(session)
    with session() as page:
        page.evaluate(STEPS)
        for hero, key in (("kirito","1"),("asuna","2")):
            page.keyboard.press(key)
            for _ in range(100):
                page.wait_for_timeout(200)
                page.evaluate("tick()")
                if page.evaluate("test24.fight.probe().id") == hero:
                    break
            loops(page,hero)
            impact(page,hero)
            reach(page,hero)
        miss(page)
        late(page)
    phone(session)
