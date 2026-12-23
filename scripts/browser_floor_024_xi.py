"""Xi on her review page: how far braid and cape swing in her fast cuts, and how much calmer with reduced motion."""
from urllib.parse import urljoin

SWING = """play => {
  const {T,poser,step,hold} = xiReview, got = {};
  hold(); xiReview.play(play);
  let root = poser.grip;
  while (root.parent) root = root.parent;
  const at = name => root.getObjectByName(name).getWorldPosition(new T.Vector3()), last = {};
  for (let i = 0; i < 300; i++) {
    step();
    for (const [chain,top,end,holder] of [['braid','Braid1','Braid6','Head'],['cape','Cape1','Cape4','Chest']]) {
      const hang = at(end).sub(at(top)), was = last[chain];
      const seen = hang.clone().applyQuaternion(root.getObjectByName(holder).getWorldQuaternion(new T.Quaternion()).invert());
      const one = got[chain] ??= {high:0,fastest:0,mean:0,right:0};
      one.high = Math.max(one.high,hang.angleTo(new T.Vector3(0,-1,0))*180/Math.PI);
      if (was) {
        const speed = seen.distanceTo(was)*60;
        one.fastest = Math.max(one.fastest,speed);
        one.mean += speed/300;
      }
      last[chain] = seen;
    }
    const across = at('ClavicleL').sub(at('ClavicleR')).normalize();
    got.cape.right = Math.max(got.cape.right,at('Cape1').sub(at('Cape4')).dot(across)/at('Cape1').distanceTo(at('Cape4')));
  }
  return got;
}"""


def run(opened):
    swings = {}
    for mode in ("no-preference", "reduce"):
        with opened(reduced_motion=mode) as page:
            page.goto(urljoin(page.url,"xi-review.html"))
            page.wait_for_function("window.xiReview")
            swings[mode] = {play: page.evaluate(SWING,play) for play in ("combo","tide","hurt")}
    for play, full in swings["no-preference"].items():
        calm = swings["reduce"][play]
        print(f"  {play}: " + ", ".join(f"{k} {full[k]['high']:.0f} degrees up, {full[k]['fastest']:.1f} m/s (calm {calm[k]['high']:.0f}, {calm[k]['fastest']:.1f})" for k in full)
              + f", cape {full['cape']['right']:.2f} across")
        assert full["braid"]["high"] < 50 and full["cape"]["high"] < 45, (play, full)
        assert full["cape"]["right"] < .25, (play, full)
        assert all(calm[k]["high"] <= full[k]["high"] + .5 for k in full), (play, full, calm)
        assert all(calm[k]["mean"] < full[k]["mean"] * .9 and calm[k]["fastest"] < full[k]["fastest"] * .9 for k in full), (play, full, calm)
