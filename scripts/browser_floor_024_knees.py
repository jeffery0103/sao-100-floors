"""Knees follow the feet: while every hero walks, runs and turns, the knee points the way its foot points.
Measures, from the bones, the angle between where each knee bends to and where its foot points (seen from above),
and saves a front view of the legs mid-turn for each hero (F024_TAG names the set) in .omc/floor-024-work/target-shots/."""
import os
from pathlib import Path

SHOTS = Path(os.environ.get("F024_SHOTS_T") or Path(__file__).resolve().parents[2] / "sao-100-floors/.omc/floor-024-work/target-shots")
TAG = os.environ.get("F024_TAG", "after")
SAMPLE = """() => {
  const {poser,gait} = test24.fight.probe(), V = test24.player.constructor, out = [];
  let o = poser.bone('hips'); while (o && o.position !== test24.player) o = o.parent;
  const yaw = o.rotation.y, pose = gait.pose();
  for (const s of ['R','L']) {
    const p = k => poser.bone(k+s).getWorldPosition(new V());
    const hip = p('thigh'), knee = p('calf'), ankle = p('foot');
    const line = ankle.clone().sub(hip), t = knee.clone().sub(hip).dot(line)/line.lengthSq();
    const bend = knee.clone().sub(hip.clone().addScaledVector(line,t));
    bend.y = 0;
    // A nearly straight leg has no knee direction to speak of.
    if (bend.length() < .025) continue;
    // Where the foot points, from the gait (a foot kicked up behind would point its toes backwards).
    const a = yaw-pose[s === 'R' ? 'right' : 'left'][4]*Math.PI/180, foot = new V(-Math.cos(a),0,Math.sin(a));
    out.push(bend.angleTo(foot)*180/Math.PI);
  }
  return out;
}"""
FRONT = """() => {
  const p = test24.player, c = test24.camera.position;
  const dx = p.x-c.x, dz = p.z-c.z, l = Math.hypot(dx,dz) || 1;
  window.shotCamera = [[p.x+dx/l*2.4,p.y+.55,p.z+dz/l*2.4],[p.x,p.y+.5,p.z]];
}"""
MOVES = (("walk", ("w",)), ("run", ("Shift", "w")), ("turn", ("w", "ArrowRight")))


def run(opened):
    SHOTS.mkdir(parents=True, exist_ok=True)
    worst = {}
    with opened(viewport={"width": 960, "height": 540}) as page:
        for slot, name in ((1, "kirito"), (2, "asuna"), (3, "yuuki")):
            page.evaluate("s => test24.actions.dispatch({id:'party.select',slot:s})", slot)
            page.wait_for_timeout(1500)
            for move, keys in MOVES:
                page.evaluate("test24.teleport(0,-60); test24.face(0); window.shotCamera = null")
                page.wait_for_timeout(400)
                for k in keys:
                    page.keyboard.down(k)
                angles = []
                for i in range(40):
                    page.wait_for_timeout(50)
                    angles += page.evaluate(SAMPLE)
                    if move == "turn" and i == 30:
                        page.evaluate(FRONT)
                        page.wait_for_timeout(30)
                        page.screenshot(path=str(SHOTS / f"knees-{name}-{TAG}.png"), clip={"x": 280, "y": 120, "width": 400, "height": 400})
                        page.evaluate("window.shotCamera = null")
                for k in reversed(keys):
                    page.keyboard.up(k)
                angles.sort()
                worst[f"{name}-{move}"] = (round(angles[len(angles)//2], 1), round(angles[int(len(angles)*.95)], 1), len(angles)) if angles else None
    for k, v in worst.items():
        print(f"  {k}: knee off its foot median {v[0]} deg, 95% {v[1]} deg ({v[2]} samples)" if v else f"  {k}: no bent knee sampled")
    limit = float(os.environ.get("F024_KNEE_LIMIT", "8"))
    bad = {k: v for k, v in worst.items() if v and v[1] > limit}
    assert not bad, bad
