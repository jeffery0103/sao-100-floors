"""Yue on his review page: both hands close around the shaft in every step, and no joint snaps."""
from urllib.parse import urljoin

HOLD = """() => {
  const {T,step,hold,play,figure,motion} = rivalReview, got = {}, {root,spear} = figure, bones = figure.face.skeleton.bones;
  const named = name => bones.find(b => b.name === name), at = b => b.getWorldPosition(new T.Vector3()), turned = new T.Quaternion();
  hold();
  for (const name of ['idle','walk','run','guard','steps','combo','lunge','whirl','block','parry','left','right','back','hurt','stagger','kneel','win','greet']) {
    const one = got[name] = {hands:[9,0],turn:[0],low:9}, last = {};
    play(name);
    for (let t = 0; t < 240; t++) {
      step();
      root.updateMatrixWorld(true);
      const {pose} = motion, line = v => Math.hypot(...spear.worldToLocal(v).toArray().filter((_,i) => i !== 1));
      for (const side of ['R',...(pose.free ? [] : ['L'])]) {
        const off = line(at(named('Fingers'+side)));
        one.hands = [Math.min(one.hands[0],off),Math.max(one.hands[1],off)];
      }
      for (const end of [1.388,-.762]) one.low = Math.min(one.low,spear.localToWorld(new T.Vector3(0,end,0)).y);
      for (const key of ['Chest','Head','ArmR','ForearmR','ArmL','ForearmL','ThighR','CalfR','ThighL','CalfL']) {
        named(key).getWorldQuaternion(turned).premultiply(root.getWorldQuaternion(new T.Quaternion()).invert());
        const by = last[key] && t > 1 ? last[key].angleTo(turned)*180/Math.PI : 0;
        if (by > one.turn[0]) one.turn = [by,key,t];
        last[key] = turned.clone();
      }
    }
  }
  return got;
}"""


def run(opened):
    with opened() as page:
        page.goto(urljoin(page.url,"rival-review.html"))
        page.wait_for_function("window.rivalReview")
        got = page.evaluate(HOLD)
    for name, one in got.items():
        near, far = one["hands"]
        turn, bone, step = one["turn"]
        print(f"  {name}: knuckles {near*100:.1f} to {far*100:.1f} cm from the middle of the shaft, {bone} {turn:.0f} degrees in step {step}, lowest {one['low']*100:.1f} cm")
        assert .02 < near and far < .05, (name, one)
        assert turn < 45 and one["low"] > -.03, (name, one)
