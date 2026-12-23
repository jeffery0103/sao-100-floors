"""Renders the combat sounds of floor 24 with SoundForge SFX Engine (MIT, procedural synthesis only).

Every sound is described in hits.json, boss.json and skills.json next to this file: its layers are SoundForge tool calls,
and each take changes a few of their arguments, so the game can pick a different take each time.

    python build.py --soundforge D:/tools/soundforge-sfx-engine --ffmpeg <ffmpeg with libmp3lame> [--wav DIR] [--only id,id]
    python build.py --ffmpeg <ffmpeg> --wav DIR --from-wav     (only encode the WAVs already in DIR again)

Needs numpy and scipy. Renders <id>-<n>.wav (22.05 kHz mono 16-bit) into --wav (outside the repo, a temporary folder by
default), encodes each to docs/demos/floor-024/sfx/combat/<id>-<n>.mp3 (80 kbps mono, plays in every browser including
iOS Safari) and writes docs/demos/floor-024/combat-sfx-data.js. Each take is mixed by SoundForge to the Game loudness standard, then trimmed at a
zero crossing before its first sound (or `lead` seconds before its loudest point), cut where its tail falls below -50 dB, and faded.
"""
import argparse
import json
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from scipy.io import wavfile
from scipy.signal import resample_poly

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[3]
OUT = REPO / 'docs' / 'demos' / 'floor-024' / 'sfx' / 'combat'
DATA = REPO / 'docs' / 'demos' / 'floor-024' / 'combat-sfx-data.js'
GROUPS = ['hits', 'boss', 'skills']
TOOLS = {
    'weapon': 'soundforge_generate_weapon_sound',
    'foley': 'soundforge_generate_foley',
    'impact': 'soundforge_generate_impact_and_explosion',
}
LEAD = 0.4  # seconds of room before the first layer, so nothing is cut at the start
RATE = 22050


def render(dispatch, engine_class, sound, take, env, work):
    engine = engine_class(workspace_dir=str(work))
    for i, layer in enumerate(sound['layers']):
        args = {'environment_type': env, **layer['args'], **take.get(str(i), {})}
        args['sync_timestamp'] = LEAD + layer.get('at', 0)
        result = dispatch(TOOLS[layer['tool']], args, engine=engine)
        if not result.get('ok'):
            raise RuntimeError(json.dumps(result, ensure_ascii=False)[:400])
    master = work / 'master.wav'
    result = dispatch('soundforge_mix_and_export', {
        'output_master_wav': str(master), 'loudness_standard': 'Game', 'bit_depth': 16,
        'total_duration_s': LEAD + sound.get('max', 1.2) + 0.6}, engine=engine)
    if not result.get('ok'):
        raise RuntimeError(json.dumps(result, ensure_ascii=False)[:400])
    rate, data = wavfile.read(master)
    return rate, data.astype(np.float64).mean(axis=1) / 32768


def trim(x, rate, longest, lead=None):
    level = np.abs(x)
    loud = np.flatnonzero(level > level.max() * 10 ** (-50 / 20))
    start = loud[0]
    # A blow must be heard the moment it lands: keep at most `lead` seconds before its loudest point.
    if lead is not None:
        start = max(start, int(np.argmax(level)) - int(lead * rate))
    # Back to the zero crossing before it, so the take starts at once without a click.
    stop = max(0, start - int(0.005 * rate))
    while start > stop and np.sign(x[start - 1]) == np.sign(x[start]):
        start -= 1
    y = x[start:min(loud[-1], start + int(longest * rate))].copy()
    rise = int(0.002 * rate)
    y[:rise] *= np.linspace(0, 1, rise)
    fade = min(len(y) // 4, int(0.03 * rate))
    y[-fade:] *= np.linspace(1, 0, fade)
    return y


def write_take(dispatch, engine_class, sound, take, spec, wav):
    with tempfile.TemporaryDirectory() as tmp:
        rate, x = render(dispatch, engine_class, sound, take, sound.get('environment', spec['environment']), Path(tmp))
    y = resample_poly(trim(x, rate, sound.get('max', 1.2), sound.get('lead')), RATE, rate)
    y *= min(1, 10 ** (-1 / 20) / max(np.abs(y).max(), 1e-9))
    wavfile.write(wav, RATE, np.round(y * 32767).astype(np.int16))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--soundforge', help='folder of the SoundForge SFX Engine')
    parser.add_argument('--ffmpeg', default='ffmpeg', help='ffmpeg built with libmp3lame')
    parser.add_argument('--wav', default=tempfile.mkdtemp(), help='folder for the rendered WAVs (keep it out of the repo)')
    parser.add_argument('--from-wav', action='store_true', help='skip SoundForge and encode the WAVs in --wav')
    parser.add_argument('--only', default='', help='comma separated ids to render again')
    opts = parser.parse_args()
    if not opts.from_wav:
        sys.path.insert(0, opts.soundforge)
        from soundforge import SoundForgeEngine, dispatch_tool_call
    wavs = Path(opts.wav)
    wavs.mkdir(parents=True, exist_ok=True)

    only = set(filter(None, opts.only.split(',')))
    OUT.mkdir(parents=True, exist_ok=True)
    table = {}
    for group in GROUPS:
        spec = json.loads((HERE / (group + '.json')).read_text(encoding='utf-8'))
        for sid, sound in spec['sounds'].items():
            table[sid] = {'takes': len(sound['takes']), 'gain': sound.get('gain', 1), 'spread': sound.get('spread', 0.05)}
            if only and sid not in only:
                continue
            for n, take in enumerate(sound['takes'], 1):
                wav, path = wavs / f'{sid}-{n}.wav', OUT / f'{sid}-{n}.mp3'
                if not opts.from_wav:
                    write_take(dispatch_tool_call, SoundForgeEngine, sound, take, spec, wav)
                subprocess.run([opts.ffmpeg, '-v', 'error', '-y', '-i', str(wav), '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '80k', str(path)], check=True)
                print(f'{path.name}\t{path.stat().st_size // 1024} KB')
    lines = ['// Made by floors/floor-024/sfx/soundforge/build.py: how many takes each combat sound has, its loudness and how',
             '// far each play may stray in pitch. The files are sfx/combat/<id>-<n>.mp3.',
             'export const takes = {']
    lines += [f"  '{sid}':{{n:{t['takes']},gain:{t['gain']},spread:{t['spread']}}}," for sid, t in table.items()]
    lines[-1] = lines[-1].rstrip(',')
    lines.append('};')
    DATA.write_text('\n'.join(lines) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
