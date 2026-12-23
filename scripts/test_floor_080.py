#!/usr/bin/env python3
"""
Floor 080「雲層穿破點」自動化跨檔一致與 GLB 回歸測試套件（unittest）

執行方式：
  python scripts/test_floor_080.py
  或 python -m unittest scripts/test_floor_080.py -v

檢查項目：
  1. 與 systems/progression-curve.yaml 第 VIII 幕數值對齊
  2. map.yaml 與 environment.yaml 空間幾何、暖爐弧長位置、子區域與天穹高度一致
  3. 任務世界旗標、所有 .md Frontmatter、內部相對連結與角色卡內嵌 YAML 人格卡
  4. floor-080-greybox.glb 二進位結構、13 個節點邊界、面數與檔案大小預算
  5. heightmap.png 16-bit 規格（以 repo 根目錄相對路徑讀取）、index.html importmap JSON 與 demo YAML 複本逐位元組一致

License: MIT
"""

from __future__ import annotations

import json
import math
import re
import shutil
import struct
import subprocess
import unittest
from pathlib import Path
from typing import Any

import yaml
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
F80 = ROOT / "floors" / "floor-080"
DEMO_DIR = ROOT / "docs" / "demos" / "floor-080"
CURVE_PATH = ROOT / "systems" / "progression-curve.yaml"


def parse_frontmatter(path: Path) -> dict[str, Any]:
    text = path.read_text(encoding="utf-8")
    m = re.match(r"^---\r?\n(.*?)\r?\n---", text, re.S)
    if not m:
        raise AssertionError(f"Missing YAML frontmatter in {path.relative_to(ROOT)}")
    data = yaml.safe_load(m.group(1))
    if not isinstance(data, dict):
        raise AssertionError(f"Frontmatter is not a mapping in {path.relative_to(ROOT)}")
    return data


def glb_triangles(path: Path) -> list[tuple[str, tuple, tuple, tuple]]:
    """讀 GLB，回傳 (節點名, v0, v1, v2)，座標轉回地圖座標 (x 東, y 北, z 上)。"""
    raw = path.read_bytes()
    jlen = struct.unpack_from("<I", raw, 12)[0]
    gltf = json.loads(raw[20:20 + jlen])
    base = 28 + jlen
    tris = []
    for node in gltf["nodes"]:
        prim = gltf["meshes"][node["mesh"]]["primitives"][0]
        acc = gltf["accessors"][prim["attributes"]["POSITION"]]
        start = base + gltf["bufferViews"][acc["bufferView"]]["byteOffset"]
        pos = []
        for i in range(acc["count"]):
            x, y, z = struct.unpack_from("<fff", raw, start + i * 12)
            pos.append((x, -z, y))
        iacc = gltf["accessors"][prim["indices"]]
        istart = base + gltf["bufferViews"][iacc["bufferView"]]["byteOffset"]
        fmt = {5123: "H", 5125: "I"}[iacc["componentType"]]
        idx = struct.unpack_from(f"<{iacc['count']}{fmt}", raw, istart)
        for k in range(0, len(idx), 3):
            tris.append((node["name"], pos[idx[k]], pos[idx[k + 1]], pos[idx[k + 2]]))
    return tris


def segment_blocked(tris: list, o: tuple, e: tuple) -> str | None:
    """線段 o→e 是否碰到任何三角形（Möller–Trumbore）；碰到回傳節點名。"""
    d = (e[0] - o[0], e[1] - o[1], e[2] - o[2])
    lo = [min(o[i], e[i]) for i in range(3)]
    hi = [max(o[i], e[i]) for i in range(3)]
    for name, v0, v1, v2 in tris:
        if any(min(v0[i], v1[i], v2[i]) > hi[i] or max(v0[i], v1[i], v2[i]) < lo[i] for i in range(3)):
            continue
        e1 = (v1[0] - v0[0], v1[1] - v0[1], v1[2] - v0[2])
        e2 = (v2[0] - v0[0], v2[1] - v0[1], v2[2] - v0[2])
        p = (d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0])
        det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2]
        if abs(det) < 1e-9:
            continue
        s = (o[0] - v0[0], o[1] - v0[1], o[2] - v0[2])
        u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) / det
        if u < -1e-6 or u > 1 + 1e-6:
            continue
        q = (s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0])
        v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det
        if v < -1e-6 or u + v > 1 + 1e-6:
            continue
        w = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det
        if 0.0 < w < 1.0:
            return name
    return None


class TestFloor080Consistency(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.curve = yaml.safe_load(CURVE_PATH.read_text(encoding="utf-8"))
        cls.act8 = next(b for b in cls.curve["strata_bands"] if b["act"] == 8)
        cls.env = yaml.safe_load((F80 / "environment.yaml").read_text(encoding="utf-8"))
        cls.mp = yaml.safe_load((F80 / "map.yaml").read_text(encoding="utf-8"))
        cls.readme_fm = parse_frontmatter(F80 / "README.md")
        cls.boss_fm = parse_frontmatter(F80 / "boss.md")
        cls.mon_fm = parse_frontmatter(F80 / "monsters.md")
        cls.eco_fm = parse_frontmatter(F80 / "economy.md")

    def test_progression_curve_alignment(self) -> None:
        f_min, f_max = self.act8["floors"]
        self.assertTrue(f_min <= 80 <= f_max)

        lv_lo, lv_hi = self.act8["player_level_range"]
        for label, rng in [("README", self.readme_fm["recommended_level"]),
                           ("monsters", self.mon_fm["level_range"])]:
            a, b = (int(x) for x in str(rng).split("-"))
            self.assertGreaterEqual(a, lv_lo, f"{label} min level below Act 8")
            self.assertLessEqual(b, lv_hi, f"{label} max level above Act 8")

        hp_lo, hp_hi = self.act8["boss_hp_bars"]
        self.assertTrue(hp_lo <= int(self.boss_fm["hp_bars"]) <= hp_hi)

        raid_lo, raid_hi = self.act8["recommended_raid_size"]
        self.assertTrue(raid_lo <= int(self.boss_fm["recommended_raid_size"]) <= raid_hi)

        inn_lo, inn_hi = self.act8["base_inn_night_col"]
        self.assertTrue(inn_lo <= int(self.eco_fm["base_inn_night_col"]) <= inn_hi)
        self.assertFalse(self.mon_fm["magic_allowed"])

    def test_map_and_environment_sync(self) -> None:
        R = float(self.mp["dimensions"]["radius_m"])
        self.assertAlmostEqual(R, 1050.0, places=3)
        self.assertEqual(
            int(self.mp["dimensions"]["ceiling_z_m"]),
            int(self.env["lighting"]["sky_dome_ceiling_height_m"]),
        )
        valid_subs = {z["zone_id"] for z in self.env["sub_zones"]}
        self.assertEqual(len(valid_subs), 14)

        # 保留既有主城地標座標不變
        helios = next(z for z in self.mp["zones"] if z["id"] == "helios-outpost")
        lm = {m["name"]: m["pos"] for m in helios["landmarks"]}
        self.assertEqual((lm["轉移門廣場（南緣防風穹頂出口）"]["x"], lm["轉移門廣場（南緣防風穹頂出口）"]["y"]), (0.0, -1040.0))
        self.assertEqual((lm["餘燼亭（雲帆商隊高空暖爐補給站）"]["x"], lm["餘燼亭（雲帆商隊高空暖爐補給站）"]["y"]), (40.0, -840.0))
        self.assertEqual((lm["壓力校準鍛造坊（卡蓮工坊）"]["x"], lm["壓力校準鍛造坊（卡蓮工坊）"]["y"]), (-35.0, -530.0))

        # 驗證 town_layout.blocks 不與十字 16 m 主大道、既有地標或彼此重疊，且位於主城半徑內
        tl = helios["town_layout"]
        hx, hy, hr = float(helios["center"]["x"]), float(helios["center"]["y"]), float(helios["radius_m"])
        av_half = float(tl["avenue_width_m"]) / 2.0
        blocks = tl["blocks"]
        def box_bounds(item: dict[str, Any]) -> tuple[float, float, float, float]:
            cx, cy = float(item["center"]["x"]), float(item["center"]["y"])
            if "radius_m" in item:
                rad = float(item["radius_m"])
                return (cx - rad, cx + rad, cy - rad, cy + rad)
            sx, sy = float(item["size_m"]["x"]) / 2.0, float(item["size_m"]["y"]) / 2.0
            return (cx - sx, cx + sx, cy - sy, cy + sy)
        for blk in blocks:
            x0, x1, y0, y1 = box_bounds(blk)
            # 不可擋到南北大道 x∈[-av_half, +av_half] 或東西大道 y∈[hy-av_half, hy+av_half]
            self.assertFalse(x0 < hx + av_half and x1 > hx - av_half, f"Town block {blk['id']} blocks N-S avenue")
            self.assertFalse(y0 < hy + av_half and y1 > hy - av_half, f"Town block {blk['id']} blocks E-W avenue")
            for cx, cy in ((x0, y0), (x0, y1), (x1, y0), (x1, y1)):
                self.assertLessEqual(math.hypot(cx - hx, cy - hy), hr, f"Town block {blk['id']} outside town rim")
        for i in range(len(blocks)):
            for j in range(i + 1, len(blocks)):
                ax0, ax1, ay0, ay1 = box_bounds(blocks[i])
                bx0, bx1, by0, by1 = box_bounds(blocks[j])
                self.assertFalse(ax0 < bx1 and ax1 > bx0 and ay0 < by1 and ay1 > by0,
                                 f"Town blocks overlap: {blocks[i]['id']} vs {blocks[j]['id']}")

        # v0.3：驗證迷宮走廊寬度 ≥ 3.6 m、6 大野外區四角在 R=1050 m 內且與彼此及既有區域皆不重疊
        gw = next(z for z in self.mp["zones"] if z["id"] == "gearwork-wind-tunnel-core")
        for lv in gw["labyrinth_levels"]:
            self.assertGreaterEqual(float(lv["corridor_width_m"]), 3.6)

        field_ids = [
            "se-rigging-yard", "ne-starsteel-quarry", "nw-louver-forest",
            "sw-retired-truss", "north-central-spine-plaza", "mid-east-caravan-deck",
        ]
        fzones = [z for z in self.mp["zones"] if z["id"] in field_ids]
        self.assertEqual(len(fzones), 6)
        existing_circles = [
            ("helios-outpost", 0.0, -740.0, 300.0),
            ("gearwork-wind-tunnel-core", 0.0, 680.0, 160.0),
            ("central-load-pillars", 0.0, 0.0, 85.0),
            ("f079-service-shaft", -650.5, -650.5, 20.0),
            ("f079-arrival-stairwell", -750.0, -480.0, 14.0),
        ]
        cis = next(z for z in self.mp["zones"] if z["id"] == "froststeel-cistern")
        cx0, cx1, cy0, cy1 = box_bounds(cis)
        for z in fzones:
            x0, x1, y0, y1 = box_bounds(z)
            for px, py in ((x0, y0), (x0, y1), (x1, y0), (x1, y1)):
                self.assertLessEqual(math.hypot(px, py), R, f"Field zone {z['id']} corner exceeds rim")
            # 與既有矩形蓄水堰不重疊
            self.assertFalse(x0 < cx1 and x1 > cx0 and y0 < cy1 and y1 > cy0, f"{z['id']} overlaps cistern")
            # 與既有圓形區域不重疊
            for ename, ex, ey, er in existing_circles:
                nx = max(x0, min(ex, x1))
                ny = max(y0, min(ey, y1))
                self.assertGreaterEqual(math.hypot(ex - nx, ey - ny), er, f"{z['id']} overlaps {ename}")
        for i in range(len(fzones)):
            for j in range(i + 1, len(fzones)):
                a, b = fzones[i], fzones[j]
                ox = abs(float(a["center"]["x"]) - float(b["center"]["x"])) < (float(a["size_m"]["x"]) + float(b["size_m"]["x"])) / 2.0
                oy = abs(float(a["center"]["y"]) - float(b["center"]["y"])) < (float(a["size_m"]["y"]) + float(b["size_m"]["y"])) / 2.0
                self.assertFalse(ox and oy, f"Field zones overlap: {a['id']} vs {b['id']}")

        # L-01..L-10 微地標與每個 zone 淨距均 ≥ 20 m；新路網點在圓盤內且不穿過迷宮圓筒
        lms = self.mp.get("landmarks", [])
        self.assertEqual(len(lms), 10)
        rect_zones = [cis] + fzones
        ow = next(z for z in self.mp["zones"] if z["id"] == "outer-truss-walkway")
        ow_r = float(ow["arc_radius_m"])
        ow_hw = float(ow["width_m"]) / 2.0
        ow_half_ang = (float(ow["arc_length_m"]) / 2.0) / ow_r
        for lm in lms:
            lx, ly = float(lm["pos"]["x"]), float(lm["pos"]["y"])
            lsx, lsy = float(lm["size_m"]["x"]) / 2.0, float(lm["size_m"]["y"]) / 2.0
            lx0, lx1, ly0, ly1 = lx - lsx, lx + lsx, ly - lsy, ly + lsy
            for px, py in ((lx0, ly0), (lx0, ly1), (lx1, ly0), (lx1, ly1)):
                self.assertLessEqual(math.hypot(px, py), R, f"Landmark {lm['id']} corner exceeds rim")
            for rz in rect_zones:
                rx0, rx1, ry0, ry1 = box_bounds(rz)
                dx = max(0.0, max(rx0 - lx1, lx0 - rx1))
                dy = max(0.0, max(ry0 - ly1, ly0 - ry1))
                self.assertGreaterEqual(math.hypot(dx, dy), 20.0, f"Landmark {lm['id']} < 20 m from {rz['id']}")
            for ename, ex, ey, er in existing_circles:
                nx = max(lx0, min(ex, lx1))
                ny = max(ly0, min(ey, ly1))
                self.assertGreaterEqual(math.hypot(ex - nx, ey - ny) - er, 20.0, f"Landmark {lm['id']} < 20 m from {ename}")
            lr = math.hypot(lx, ly)
            lang = math.atan2(ly, lx)
            if abs(lang) <= ow_half_ang:
                self.assertGreaterEqual(abs(lr - ow_r) - ow_hw - max(lsx, lsy), 20.0, f"Landmark {lm['id']} < 20 m from walkway")

        gx, gy, gr = 0.0, 680.0, 160.0
        for r in self.mp["routes"]:
            if r["id"] == "route-town-to-catwalk":
                continue
            wps = r["waypoints"]
            for wx, wy, _wz in wps:
                self.assertLessEqual(math.hypot(float(wx), float(wy)), R, f"Route {r['id']} waypoint outside rim")
            for k in range(len(wps) - 1):
                ax, ay = float(wps[k][0]), float(wps[k][1])
                bx, by = float(wps[k + 1][0]), float(wps[k + 1][1])
                vx, vy = bx - ax, by - ay
                v2 = vx * vx + vy * vy
                t = max(0.0, min(1.0, ((gx - ax) * vx + (gy - ay) * vy) / v2)) if v2 > 1e-9 else 0.0
                px, py = ax + t * vx, ay + t * vy
                self.assertGreaterEqual(math.hypot(px - gx, py - gy), gr - 0.5, f"Route {r['id']} passes through gearwork core")

        # 確認 route-sw-stair-to-f4 接上 route-sw-f4-to-f079，且首登進城路線全長 = 743 ± 5 m
        routes_by_id = {r["id"]: r for r in self.mp["routes"]}
        st_r = routes_by_id["route-sw-stair-to-f4"]
        f079_r = routes_by_id["route-sw-f4-to-f079"]
        town_r = routes_by_id["route-sw-town-to-f4"]
        self.assertEqual(st_r["waypoints"][-1][:2], f079_r["waypoints"][0][:2], "Stair route must connect to route-sw-f4-to-f079")
        l06 = next(lm for lm in lms if lm["id"] == "L-06")
        # route 起點移到塔門內側，首登路線仍從塔中心起算
        tower = next(z for z in self.mp["zones"] if z["id"] == "f079-arrival-stairwell")["center"]
        march_pts = [[float(tower["x"]), float(tower["y"]), 0.0]] + st_r["waypoints"] + [
            [float(l06["pos"]["x"]), float(l06["pos"]["y"]), 0.0],
            town_r["waypoints"][1],
            town_r["waypoints"][0],
        ]
        march_len = sum(
            math.hypot(b[0] - a[0], b[1] - a[1])
            for a, b in zip(march_pts, march_pts[1:])
        )
        self.assertLessEqual(abs(march_len - 743.0), 5.0, f"First-arrival march length {march_len:.2f} m != 743 ± 5 m")

        for z in self.mp["zones"]:
            self.assertIn(z["sub_zone_id"], valid_subs, f"Unknown sub_zone_id: {z['sub_zone_id']}")
            if z.get("outside_rim_allowed"):
                continue
            if "arc_radius_m" in z:
                ar = float(z["arc_radius_m"])
                aw = float(z["width_m"])
                self.assertLessEqual(ar + aw / 2.0, R)
                start_ang = math.atan2(float(z["start"]["y"]), float(z["start"]["x"]))
                for b in z["brazier_stations"]:
                    bx, by = float(b["pos"]["x"]), float(b["pos"]["y"])
                    self.assertLess(abs(math.hypot(bx, by) - ar), 1.0)
                    b_ang = math.atan2(by, bx)
                    arc_dist = (b_ang - start_ang) * ar
                    self.assertLess(abs(arc_dist - float(b["arc_offset_m"])), 1.5,
                                    f"Brazier {b['id']} arc offset mismatch: {arc_dist:.1f}")
            elif "radius_m" in z:
                dist = math.hypot(float(z["center"]["x"]), float(z["center"]["y"])) + float(z["radius_m"])
                self.assertLessEqual(dist, R, f"Zone {z['id']} exceeds rim")
            elif "size_m" in z:
                cx, cy = float(z["center"]["x"]), float(z["center"]["y"])
                hx, hy = float(z["size_m"]["x"]) / 2.0, float(z["size_m"]["y"]) / 2.0
                for sx in (-1.0, 1.0):
                    for sy in (-1.0, 1.0):
                        self.assertLessEqual(math.hypot(cx + sx * hx, cy + sy * hy), R)

        # warm_zones 必須存在且降溫率為負值
        self.assertGreaterEqual(len(self.mp["warm_zones"]), 2)
        for wz in self.mp["warm_zones"]:
            self.assertLess(float(wz["rate_per_sec"]), 0.0)

        # 盲區垂直幾何與爬梯位置檢查
        zones_by_id = {z["id"]: z for z in self.mp["zones"]}
        bl = zones_by_id["hull-rivet-blindspot"]
        sc = zones_by_id["starvault-catwalk"]
        bl_fz, bl_tz = float(bl["floor_z"]), float(bl["top_z"])
        self.assertLess(bl_fz, bl_tz, "Blindspot floor_z must be below top_z")
        self.assertLessEqual(bl_tz, 0.0, "Blindspot top_z must be at or below slab z=0")
        self.assertGreaterEqual(bl_tz - bl_fz, 3.0, "Blindspot room height must be >= 3 m")
        lad_x, lad_y = float(bl["ladder"]["x"]), float(bl["ladder"]["y"])
        cw = float(sc["width_m"])
        self.assertLessEqual(abs(lad_x), cw / 2.0 + 0.6, "Ladder x must attach along catwalk railing")
        y_lo, y_hi = min(float(sc["start"]["y"]), float(sc["end"]["y"])), max(float(sc["start"]["y"]), float(sc["end"]["y"]))
        self.assertTrue(y_lo <= lad_y <= y_hi, f"Ladder y={lad_y} outside catwalk span [{y_lo}, {y_hi}]")
        self.assertLessEqual(abs(lad_y - float(bl["center"]["y"])), float(bl["size_m"]["y"]) / 2.0,
                             "Ladder y must stay within blindspot sy/2")

        # environment.yaml 氣象合理區間檢查
        base_t = self.env["climate"]["base_temp_c"]
        self.assertLess(float(base_t["night"]), float(base_t["day"]), "Night temp must be colder than day temp")
        for sz in self.env["sub_zones"]:
            self.assertTrue(-10.0 <= float(sz["temp_offset_c"]) <= 10.0,
                            f"{sz['zone_id']} temp_offset_c out of [-10, 10]")
            self.assertTrue(0.0 <= float(sz["wind_speed_factor"]) <= 1.5,
                            f"{sz['zone_id']} wind_speed_factor out of [0, 1.5]")
        prob_sum = sum(float(w["probability"]) for w in self.env["climate"]["weather_cycle"])
        self.assertAlmostEqual(prob_sum, 1.0, places=5)

    def test_world_flags_and_markdown_links(self) -> None:
        hooks = self.env.get("world_flag_hooks")
        self.assertIsInstance(hooks, list)
        hook_flags = {h["flag"] for h in hooks}
        hook_text = "\n".join(str(h.get("effect", "")) for h in hooks)

        for qp in sorted((F80 / "quests").glob("*.md")):
            qfm = parse_frontmatter(qp)
            for flag in qfm.get("world_flags_set", []):
                self.assertTrue(
                    flag in hook_flags or flag in hook_text,
                    f"Quest flag {flag} in {qp.name} not referenced in environment.yaml world_flag_hooks",
                )

        md_files = sorted(F80.rglob("*.md"))
        self.assertGreaterEqual(len(md_files), 15)
        for p in md_files:
            parse_frontmatter(p)
            txt = p.read_text(encoding="utf-8")
            # 先移除程式碼區塊，再檢查所有不含 ':' 的相對連結（含無 './' 前綴者）
            no_code = re.sub(r"```.*?```", "", txt, flags=re.S)
            for rel in re.findall(r"\]\(([^)#:\s]+)\)", no_code):
                target = (p.parent / rel).resolve()
                self.assertTrue(target.exists(), f"Broken link '{rel}' in {p.relative_to(ROOT)}")

    def test_npc_persona_cards_valid_yaml(self) -> None:
        npc_files = sorted((F80 / "npcs").glob("*.md"))
        self.assertEqual(len(npc_files), 3)
        for p in npc_files:
            fm = parse_frontmatter(p)
            self.assertFalse(fm["is_ai_npc"], f"{p.name} should be player character (is_ai_npc: false)")
            txt = p.read_text(encoding="utf-8")
            m = re.search(r"```yaml\r?\n(.*?)\r?\n```", txt, re.S)
            self.assertIsNotNone(m, f"Missing embedded YAML persona block in {p.name}")
            persona = yaml.safe_load(m.group(1))
            self.assertIn("persona", persona)
            self.assertIn("knowledge_scope", persona["persona"])
            self.assertIn("knowledge_boundary", persona["persona"])

    def test_landmarks_generated(self) -> None:
        verts = [v for name, *vs in glb_triangles(DEMO_DIR / "floor-080-greybox.glb") if name == "field_districts_v03" for v in vs]
        self.assertEqual(len(self.mp["landmarks"]), 10)
        for lm in self.mp["landmarks"]:
            x, y, z = (float(lm["pos"][k]) for k in ("x", "y", "floor_z"))
            sx, sy, sz = (float(lm["size_m"][k]) for k in ("x", "y", "z"))
            hit = [v for v in verts if abs(v[0] - x) <= sx / 2 + 1 and abs(v[1] - y) <= sy / 2 + 1
                   and z + 0.2 < v[2] <= z + sz + 0.5]
            self.assertTrue(hit, f"Landmark {lm['id']} has no geometry in the GLB")

    def test_gate_openings(self) -> None:
        tris = glb_triangles(DEMO_DIR / "floor-080-greybox.glb")
        hy, z = -740.0, 2.0
        for label, tx, ty in (("south", 0, -1040), ("east", 290, -665), ("north", 0, -440), ("northwest", -210, -525),
                              ("west", -240, -560), ("northeast", 210, -525)):
            a = math.atan2(ty - hy, tx)
            hit = segment_blocked(tris, (285 * math.cos(a), hy + 285 * math.sin(a), z),
                                  (320 * math.cos(a), hy + 320 * math.sin(a), z))
            self.assertIsNone(hit, f"Town {label} gate is blocked by {hit}")
        for label, o, e in (("wind tunnel south entrance", (-12.6, 505, z), (-12.6, 540, z)),
                            ("cistern east", (-300, 0, z), (-345, 0, z)),
                            ("cistern south west-road", (-340, -170, 2.2), (-340, -135, 2.2)),
                            ("cistern south f4-road", (-545, -170, 2.2), (-545, -135, 2.2)),
                            ("cistern north", (-550, 170, 2.2), (-550, 135, 2.2))):
            hit = segment_blocked(tris, o, e)
            self.assertIsNone(hit, f"{label} is blocked by {hit}")

    def test_glb_structure_bounds_and_budget(self) -> None:
        glb_path = DEMO_DIR / "floor-080-greybox.glb"
        raw = glb_path.read_bytes()
        self.assertLess(len(raw), 2.5 * 1024 * 1024, "GLB exceeds 2.5 MB budget")

        magic, ver, length = struct.unpack_from("<III", raw, 0)
        self.assertEqual(magic, 0x46546C67)
        self.assertEqual(ver, 2)
        self.assertEqual(length, len(raw))

        jlen, jtype = struct.unpack_from("<II", raw, 12)
        self.assertEqual(jtype, 0x4E4F534A)
        self.assertEqual(jlen % 4, 0)
        gltf = json.loads(raw[20:20 + jlen].decode("utf-8"))

        blen, btype = struct.unpack_from("<II", raw, 20 + jlen)
        self.assertEqual(btype, 0x004E4942)
        self.assertEqual(blen % 4, 0)
        bin_off = 28 + jlen

        expected_nodes = {
            "slab_and_rim",
            "central_pillars_and_f81_truss",
            "helios_outpost",
            "starvault_catwalk_and_blindspot",
            "outer_truss_walkway",
            "brazier_glow_town",
            "brazier_glow_1",
            "brazier_glow_2",
            "brazier_glow_3",
            "froststeel_cistern",
            "f079_service_shaft",
            "gearwork_core_and_boss_arena",
            "connecting_routes",
            "field_districts_v03",
        }
        actual_nodes = {n["name"] for n in gltf["nodes"]}
        self.assertEqual(actual_nodes, expected_nodes)

        R = float(self.mp["dimensions"]["radius_m"])
        f81_r = float(self.mp["dimensions"]["floor_81_radius_m"])
        total_tris = 0
        for node in gltf["nodes"]:
            prim = gltf["meshes"][node["mesh"]]["primitives"][0]
            acc_pos = gltf["accessors"][prim["attributes"]["POSITION"]]
            acc_idx = gltf["accessors"][prim["indices"]]
            total_tris += acc_idx["count"] // 3
            bv = gltf["bufferViews"][acc_pos["bufferView"]]
            start = bin_off + bv["byteOffset"]
            max_r = 0.0
            for i in range(acc_pos["count"]):
                x, y, z = struct.unpack_from("<fff", raw, start + i * 12)
                self.assertTrue(math.isfinite(x) and math.isfinite(y) and math.isfinite(z))
                max_r = max(max_r, math.hypot(x, z))
            if node["name"] == "central_pillars_and_f81_truss":
                self.assertLessEqual(max_r, f81_r + 0.5)
            elif node["name"] != "starvault_catwalk_and_blindspot":
                self.assertLessEqual(max_r, R + 0.5, f"Node {node['name']} exceeds rim: {max_r:.2f}")

        self.assertTrue(5000 <= total_tris <= 35000, f"Unexpected tri count: {total_tris}")

    def test_heightmap_viewer_and_demo_yaml_copies(self) -> None:
        hm_cfg = self.mp["heightmap"]
        # map.yaml heightmap.file 以 repo 根目錄為準
        hm_path = ROOT / hm_cfg["file"]
        with Image.open(hm_path) as img:
            self.assertEqual(list(img.size), hm_cfg["size_px"])
            self.assertIn("16", img.mode)

        # demo 目錄內的 map.yaml 與 environment.yaml 必須與來源 byte 完全相同
        for name in ("map.yaml", "environment.yaml"):
            src = (F80 / name).read_bytes()
            dst = (DEMO_DIR / name).read_bytes()
            self.assertEqual(src, dst, f"Demo copy {name} differs from floors/floor-080/{name}")

        # 確認沒有多餘的 models/manifest.json
        self.assertFalse((DEMO_DIR / "models" / "manifest.json").exists())

        html = (DEMO_DIR / "index.html").read_text(encoding="utf-8")
        m = re.search(r'<script type="importmap">(.*?)</script>', html, re.S)
        self.assertIsNotNone(m)
        imports = json.loads(m.group(1))["imports"]
        for key in ("three", "three/addons/", "js-yaml"):
            self.assertIn(key, imports)

        # 程式拆成 main.js、各模組和 zones/*.js；以下檢查看 index.html 加所有模組
        main_js = (DEMO_DIR / "main.js").read_text(encoding="utf-8")
        all_code = html + "".join(p.read_text(encoding="utf-8") for p in sorted(DEMO_DIR.rglob("*.js")))

        # 確保步行分支將 camera.rotation.z 歸零，避免軌道視角殘留翻滾角
        walk_m = re.search(
            r'if\s*\(\s*mode\s*===\s*"walk"\s*\)\s*\{\s*camera\.position\.copy.*?(?=\n\s*const\s+mx\b)',
            main_js,
            re.S,
        )
        self.assertIsNotNone(walk_m, "Missing walk mode camera branch in main.js")
        self.assertRegex(
            walk_m.group(0),
            r"camera\.rotation\.z\s*=\s*0(?:\.0)?\s*;",
            "Walk mode must reset camera.rotation.z = 0 to prevent horizon roll",
        )

        # 確認 index.html 引用的共用 CC0 PBR 材質、HDRI 與 GLB 路徑皆存在於磁碟上
        for rel in re.findall(r"\.\./floor-001/textures/pbr/[A-Za-z0-9_.\-]+", all_code):
            self.assertTrue((DEMO_DIR / rel).is_file(), f"Missing referenced PBR asset: {rel}")
        for key in ("dark_iron", "castle_stone", "oak_wood"):
            self.assertIn(key, all_code, f"Missing PBR suite reference: {key}")
            for suf in ("diff", "nor", "rough"):
                p = DEMO_DIR / f"../floor-001/textures/pbr/{key}_{suf}.webp"
                self.assertTrue(p.is_file(), f"Missing PBR texture map: {p}")

    def test_s7_boss_arena_bounds_and_telegraphs(self) -> None:
        gw = next(z for z in self.mp["zones"] if z["id"] == "gearwork-wind-tunnel-core")
        gw_r = float(gw["radius_m"])
        b1 = gw["boss_arena_phase1"]
        b2 = gw["boss_arena_phase2_3"]
        st = gw["floor_81_stairwell"]
        self.assertAlmostEqual(float(b1["diameter_m"]), 96.0, places=3)
        self.assertAlmostEqual(float(b2["diameter_m"]), 84.0, places=3)
        self.assertLessEqual(float(b1["diameter_m"]) / 2.0, gw_r)
        self.assertLessEqual(float(b2["diameter_m"]) / 2.0, gw_r)

        # 樓梯井 (0, 740, R=8 m) 不與 Ø96 m 外甲板 (y <= 728 m) 或北側 5 m 鋼網缺口端點重疊
        dy_st = float(st["center"]["y"]) - float(b1["center"]["y"])
        self.assertGreater(
            dy_st - float(st["radius_m"]),
            float(b1["diameter_m"]) / 2.0,
            "floor_81_stairwell overlaps Phase 1 deck",
        )
        mesh_outer_r = float(b1["diameter_m"]) / 2.0 + 5.0
        for sgn in (-1.0, 1.0):
            mx = float(b1["center"]["x"]) + sgn * mesh_outer_r * math.sin(0.14)
            my = float(b1["center"]["y"]) + mesh_outer_r * math.cos(0.14)
            self.assertGreater(
                math.hypot(mx - float(st["center"]["x"]), my - float(st["center"]["y"])),
                float(st["radius_m"]),
                "floor_81_stairwell overlaps north safety-mesh gap edge",
            )

        # boss.md 與 monsters.md 所有技能前搖皆須 >= 0.8 秒
        for doc in ("boss.md", "monsters.md"):
            txt = (F80 / doc).read_text(encoding="utf-8")
            for val in re.findall(r"前搖\s*`?(\d+(?:\.\d+)?)\s*(?:秒|s)`?", txt):
                self.assertGreaterEqual(float(val), 0.8, f"Telegraph < 0.8s in {doc}: {val}")

    def test_routes_defined(self) -> None:
        routes = {
            "town": "helios-outpost.js",
            "catwalk": "starvault-catwalk.js",
            "walkway": "outer-truss-walkway.js",
            "ramp": "gearwork-wind-tunnel-core.js",
            "deck": "gearwork-wind-tunnel-core.js",
        }
        for name, module in routes.items():
            with self.subTest(route=name):
                source = (DEMO_DIR / "zones" / module).read_text(encoding="utf-8").split("routes:", 1)
                self.assertEqual(len(source), 2)
                marker = re.search(rf"\b{re.escape(name)}\s*:\s*(?=\[)", source[1])
                self.assertIsNotNone(marker)
                points, _ = json.JSONDecoder().raw_decode(source[1][marker.end():])
                self.assertGreaterEqual(len(points), 8)
                for point in points:
                    self.assertEqual(len(point), 3)
                    self.assertTrue(all(type(value) in (int, float) and math.isfinite(value) for value in point))

    def test_mat_audit_runs(self) -> None:
        """材質稽核在 budget.js，main.js 掛到 __td；材質表的列和上限要在。"""
        budget = (DEMO_DIR / "budget.js").read_text(encoding="utf-8")
        for name in ("matAudit", "budget", "albedoAudit", "uploadAllTextures"):
            self.assertRegex(budget, rf"export function {name}\(")
        main_js = (DEMO_DIR / "main.js").read_text(encoding="utf-8")
        self.assertIn('from "./budget.js', main_js)
        for name in ("matAudit", "budget", "albedoAudit"):
            self.assertIn(f"window.__td.{name} = {name};", main_js)
        for row in ("steelPlate", "galvSteel", "treadSteel", "grating", "hullPaint", "castIron", "brass",
                    "stoneWall", "oak", "roof", "cobble", "frost"):
            self.assertRegex(budget, rf"\b{row}: \[")
        node = shutil.which("node")
        if not node:
            self.skipTest("node executable not available")
        proc = subprocess.run(
            [node, "--input-type=module", "--check"], input=budget,
            capture_output=True, text=True, encoding="utf-8",
        )
        self.assertEqual(proc.returncode, 0, proc.stderr)

    def test_viewer_module_script_syntax_with_node(self) -> None:
        node = shutil.which("node")
        if not node:
            self.skipTest("node executable not available")
        html = (DEMO_DIR / "index.html").read_text(encoding="utf-8")
        self.assertRegex(html, r'<script type="module" src="\./main\.js(\?v=[\w.]+)?"></script>')
        modules = sorted(DEMO_DIR.rglob("*.js"))
        self.assertIn(DEMO_DIR / "main.js", modules)
        for module in modules:
            proc = subprocess.run(
                [node, "--input-type=module", "--check"], input=module.read_text(encoding="utf-8"),
                capture_output=True, text=True, encoding="utf-8",
            )
            self.assertEqual(proc.returncode, 0, f"node --check failed for {module.name}:\n{proc.stderr}")

    def test_required_world_geometry(self) -> None:
        """兩個必要節點各自都要能在實際繪製範圍內組出三角形。"""
        node = shutil.which("node")
        if not node:
            self.skipTest("node executable not available")
        source = r"""
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(process.argv[2]);
const { requireWorldGeometry, StartupError } = await import("data:text/javascript;base64," + source.toString("base64"));
const triangle = [[0, 0, 0], [1, 0, 0], [0, 0, 1]];
function mesh(points, indices = null, start = 0, count = Infinity) {
  const position = {
    itemSize: 3, count: points.length,
    getX: (i) => points[i][0], getY: (i) => points[i][1], getZ: (i) => points[i][2],
  };
  const index = indices === null ? null : {
    itemSize: 1, count: indices.length, array: new Uint16Array(indices), getX(i) { return this.array[i]; },
  };
  return { isMesh: true, geometry: { attributes: { position }, index, drawRange: { start, count } } };
}
function check(slab_and_rim, helios_outpost) {
  const nodes = { slab_and_rim, helios_outpost };
  requireWorldGeometry({ getObjectByName: (name) => nodes[name] });
}
const valid = mesh(triangle);
const indexed = mesh(triangle, [2, 0, 1]);
check(valid, indexed);
const line = [[1, 2, 3], [2, 4, 6], [3, 6, 9]];
check(mesh([...line, ...triangle]), mesh(triangle, [1, 1, 1, 0, 1, 2]));
check(mesh([line[0], ...triangle], null, 1, 3), mesh(triangle, [9, 0, 1, 2], 1, 3));

const badType = mesh(triangle, [0, 1, 2]);
badType.geometry.index.array = new Float32Array([0, 1, 1.5]);
const restart = mesh([...triangle.slice(0, 2), ...Array(254).fill(triangle[2])], [0, 1, 255]);
restart.geometry.index.array = new Uint8Array([0, 1, 255]);
const missingPosition = mesh(triangle);
delete missingPosition.geometry.attributes.position;
const missing = (e) => e instanceof StartupError && e.stage === "model" && e.status === "missing-geometry";
for (const bad of [
  undefined, { ...valid, isMesh: false }, { isMesh: true }, missingPosition,
  mesh([]), mesh(triangle.slice(0, 2)), mesh(line), mesh([...line, ...line]),
  mesh(triangle, []), mesh(triangle, [0, 1]), mesh(triangle, [0, 0, 0]), mesh(triangle, [0, 2, 2]),
  mesh(triangle, [0, 1, 3]), badType, restart,
  mesh([[NaN, 0, 0], ...triangle.slice(1)]), mesh([...triangle.slice(0, 2), [0, Infinity, 1]], [0, 1, 2]),
  mesh(triangle, null, 0, 2), mesh(triangle, [0, 1, 2], 1), mesh(triangle, [0, 1, 2], 0, 0),
  mesh([...triangle, ...line], null, 3), mesh(triangle, [0, 0, 0, 0, 1, 2], 0, 3),
]) {
  assert.throws(() => check(bad, valid), missing);
  assert.throws(() => check(indexed, bad), missing);
}

// 找到可繪製的面就停止讀取。
const first = mesh(triangle, [0, 1, 2, 2, 1, 0]);
first.geometry.index.getX = function (i) { assert.ok(i < 3); return this.array[i]; };
check(first, valid);
"""
        proc = subprocess.run(
            [node, "--input-type=module", "-", str(DEMO_DIR / "core" / "startup.js")],
            input=source, capture_output=True, text=True, encoding="utf-8", timeout=20,
        )
        self.assertEqual(proc.returncode, 0, proc.stderr)

    def test_startup_failure_and_material_fallback(self) -> None:
        """驗證逾時、無效連結、清理和重試，不需要瀏覽器。"""
        node = shutil.which("node")
        if not node:
            self.skipTest("node executable not available")
        source = r"""
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

const base = process.argv[2];
const fromSource = (source) => import("data:text/javascript;base64," + Buffer.from(source).toString("base64"));
const { compilePrograms, createLoadScreen, loadRequiredModel, StartupError } =
  await fromSource(await readFile(join(base, "core/startup.js"), "utf8"));

// 一般讀取、HTTP 錯誤、解碼錯誤和無回應。逾時會中止下載；過時回應不會再走到成功回呼。
const url = new URL("http://localhost/floor.glb");
const bytes = new ArrayBuffer(4);
const success = async () => ({ ok: true, arrayBuffer: async () => bytes });
assert.equal(await loadRequiredModel(url, (data) => data, { fetchModel: success }), bytes);
await assert.rejects(loadRequiredModel(url, assert.fail, {
  fetchModel: async () => ({ ok: false, status: 404 }),
}), { stage: "model", status: "http-404" });
await assert.rejects(loadRequiredModel(url, () => { throw Error("invalid GLB"); }, { fetchModel: success }),
  { stage: "model", status: "invalid" });
let signal, lateFetch, installed = 0, parsed = 0;
const model = loadRequiredModel(url, (data) => { parsed++; return data; }, {
  timeoutMs: 8, fetchModel: (_, options) => {
    signal = options.signal;
    return new Promise((resolve) => { lateFetch = resolve; });
  },
}).then(() => { installed++; });
await assert.rejects(model, { stage: "model", status: "timeout" });
assert.equal(signal.aborted, true);
lateFetch(await success());
await new Promise((resolve) => setImmediate(resolve));
assert.equal(parsed, 0);
assert.equal(installed, 0);

// 重試是原生按鈕。重試和揭幕都不能越過既有的終止狀態。
const classes = new Set(), text = {}, overlay = {};
let focus = 0, reloads = 0, onclick;
const retry = {
  hidden: true, addEventListener(type, listener) { assert.equal(type, "click"); onclick = listener; },
  focus() { focus++; },
};
const nodes = { f80Loading: { classList: { add: (name) => classes.add(name) } }, f80LoadingText: text, f80LoadingRetry: retry };
const screen = createLoadScreen({ getElementById: (id) => nodes[id], querySelectorAll: () => [overlay] }, () => { reloads++; });
onclick();
assert.equal(reloads, 0);
assert.equal(screen.fail(new StartupError("model", "timeout")), true);
assert.equal(screen.fail(new StartupError("graphics", "link-failed")), false);
screen.progress("過時進度");
assert.match(text.textContent, /地形模型/u);
assert.equal(overlay.inert, true);
assert.equal(retry.hidden, false);
assert.equal(focus, 1);
assert.equal(screen.reveal(), false);
onclick(); onclick();
assert.equal(reloads, 1);
assert.deepEqual([...classes], ["failed"]);

// 已完成不代表有效連結。快取命中的 program 也要查，等候 KHR 時不能讀 LINK_STATUS。
const mat = {}, program = { id: 1, usedTimes: 1, program: {} };
const mesh = { isMesh: true, material: mat, traverse(fn) { fn(this); } };
const comp = 1, link = 2;
let target = "original", complete = true, valid = true, linkReads = 0, pendingSet;
const render = {
  info: { programs: [program] },
  properties: { get: () => ({ currentProgram: program }) },
  extensions: { get: () => ({ COMPLETION_STATUS_KHR: comp }) },
  getRenderTarget: () => target,
  setRenderTarget(value) { target = value; },
  compile() {
    assert.equal(target, "scene");
    return pendingSet = new Set([mat]);
  },
  async compileAsync(...args) { return this.compile(...args); },
  getContext() {
    return { LINK_STATUS: link, getProgramParameter(_, type) {
      if (type === comp) return complete;
      if (type === link) { linkReads++; return valid; }
      assert.fail("unexpected shader query");
    } };
  },
};
const check = (parallel = true, timeoutMs = 100) =>
  compilePrograms(render, "scene", mesh, null, null, { parallel, timeoutMs });
assert.equal((await check()).programCount, 1);
assert.equal(target, "original");
valid = false;
await assert.rejects(check(), { status: "link-failed", programCount: 1 });
assert.throws(() => check(false), { status: "link-failed", programCount: 1 });
assert.equal(target, "original");
valid = true;
complete = false;
const reads = linkReads;
await assert.rejects(check(true, 15), { status: "timeout", programCount: 1 });
assert.equal(linkReads, reads);
assert.equal(pendingSet.size, 0);
complete = true;
const originalCompile = render.compile;
render.compileAsync = () => { throw new Error("compile async throw"); };
assert.throws(() => check(), { status: "compile-failed" });
assert.equal(render.compile, originalCompile);
assert.equal(target, "original");
render.compileAsync = () => Promise.reject(new Error("compile async reject"));
await assert.rejects(check(), { status: "compile-failed" });
assert.equal(target, "original");
render.info.programs = [];
render.properties.get = () => ({});
assert.throws(() => check(false), { status: "missing-program" });
render.compile = () => { throw new Error("compile sync throw"); };
assert.throws(() => check(false), { status: "compile-failed" });
assert.equal(target, "original");

// 即使材質陣列同時含有地板與其他表面，也只能換成功的槽位。
let next = 0;
class Color { clone() { return this; } multiply() { return this; } multiplyScalar() { return this; } }
class Material {
  constructor(opts = {}) { Object.assign(this, opts); this.uuid = String(++next); this.isMeshStandardMaterial = true; }
  dispose() {}
}
const quickSrc = (await readFile(join(base, "core/quickmat.js"), "utf8")).replace(
  'import * as THREE from "three";', "const THREE = globalThis.testThree;",
);
globalThis.testThree = { MeshStandardMaterial: Material, Color };
const { createQuickTwins } = await fromSource(quickSrc);
const makeMat = () => new Material({ color: new Color(), emissive: new Color(), userData: {} });
const floor = makeMat(), real = makeMat(), bad = makeMat();
const thing = { isMesh: true, material: [floor, real], traverse(fn) { fn(this); } };
const rejectMesh = { isMesh: true, material: bad, traverse(fn) { fn(this); } };
const scene = { traverse(fn) { fn(thing); fn(rejectMesh); } };
const twins = createQuickTwins(scene);
twins.swapIn();
const floorTwin = thing.material[0], badTwin = rejectMesh.material;
const result = await twins.compileReal((probe) => {
  if (probe === rejectMesh) throw new Error("rejected material");
  assert.equal(probe.material[0], floorTwin);
  return Promise.resolve();
}, () => new Promise((resolve) => setImmediate(resolve)), { keep: (m) => m === floor });
assert.equal(result.failed, 1);
assert.deepEqual(thing.material, [floorTwin, real]);
assert.equal(rejectMesh.material, badTwin);
twins.restore((m) => m === floor);
assert.deepEqual(thing.material, [floor, real]);
assert.equal(rejectMesh.material, badTwin);
"""
        proc = subprocess.run(
            [node, "--input-type=module", "-", str(DEMO_DIR)],
            input=source, capture_output=True, text=True, encoding="utf-8", timeout=20,
        )
        self.assertEqual(proc.returncode, 0, proc.stderr)


if __name__ == "__main__":
    unittest.main(verbosity=2)
