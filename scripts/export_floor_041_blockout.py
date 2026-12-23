"""Export the planning SVG's metre coordinates for the standalone browser blockout."""
import json
import re
import xml.etree.ElementTree as ET
from pathlib import Path

root = Path(__file__).resolve().parents[1]
plan = root / 'floors/floor-041/assets/20261216_coast-plan.svg'
svg = ET.parse(plan)
def layer(name):
    return svg.find(f".//*[@id='{name}']")

# Export bridge centre lines only once. Paving, bannisters and collision
# all use these same endpoints in the playable version.
crossings = {el.get('d') for el in layer('streets') if el.get('stroke') == '#998a78'}
data = {'ground': [], 'boxes': [], 'bridges': []}
for d in sorted(crossings):
    if d.count('L') == 1 and 'Q' not in d:
        data['bridges'].append(list(map(float, re.findall(r'-?[0-9.]+', d))))
for name in ('geography', 'streets', 'landmarks', 'houses'):
    if name == 'streets':
        data['streetStart'] = len(data['ground'])
    for el in layer(name):
        a = el.attrib
        if a.get('fill') == 'none' and el.tag.endswith('rect'):
            continue
        # Symbolic ring, light cone and bespoke models are not terrain.
        d = a.get('d', '')
        if (d in crossings or d.startswith(('M116 218', 'M104 216', 'M155 200', 'M-246 -162',
                                           'M-182 38', 'M131 153', 'M-14 182'))
                or a.get('fill') in ('#607e8d', '#f4d390')
                or (a.get('cx'), a.get('cy')) == ('116', '218')):
            continue
        if el.tag.endswith('rect') and 'transform' in a:
            angle, x, z = map(float, a['transform'][7:-1].split())
            data['boxes'].append([x, z, float(a['width']), float(a['height']), angle, name == 'landmarks',
                                  *([int(a['data-lot'])] if 'data-lot' in a else [])])
        elif el.tag.endswith('path'):
            fill = a['fill']
            if fill.startswith('url'):
                fill = {'url(#lav)': '#cbbddf', 'url(#vines)': '#c8d98c'}.get(fill, '#a3ca81')
            if a['stroke'] != '#ba502b':
                data['ground'].append([a['d'], fill, a['stroke'], round(float(a['stroke-width']), 2)])
        elif el.tag.endswith('circle') and name != 'streets' and a['fill'] != 'none':
            data['ground'].append([float(a['cx']), float(a['cy']), float(a['r']), a['fill']])
        elif name == 'landmarks' and el.tag.endswith('rect'):
            data['ground'].append(['M-14 -5.2h28v12.5h-28Z', a['fill'], 'none', 0])
data['trees'] = []
for tree in layer('orchards'):
    center, scale = tree.attrib['transform'].split(') scale(')
    x, z = map(float, center.removeprefix('translate(').split())
    data['trees'].append([x, z, float(scale[:-1])])
out = root / 'docs/demos/floor-041/blockout.json'
out.write_text(json.dumps(data, separators=(',', ':')), encoding='utf8')
# The demo server serves only docs/. Keep the in-game reference and the
# generated scenery on the same revision of the source plan.
out.with_name('coast-plan.svg').write_bytes(plan.read_bytes())
print(len(data['boxes']), len(data['ground']))
