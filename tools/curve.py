#!/usr/bin/env python3
"""Clear-rate curves of the normal bot per dungeon and level, run in parallel (Rust sim).
usage: tools/curve.py "s1:8,16,24 s2:12,20 m1:5" [seeds=20] [bot=normal]
Rebuilds the test binary first (picks up edits of server-rs/data.json / sim.rs). Party dungeons use N equal characters
(m1 2, m2 3, m3 4, m4 4, r1 4). Prints `dungeon level:clear% ...`; the sweep test itself is `sim::tests::sweep`."""
import glob, json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
R = os.path.join(ROOT, 'server-rs')
PARTY = {'m1': 2, 'm2': 3, 'm3': 4, 'm4': 4, 'r1': 4}
specs = sys.argv[1].split()
seeds = sys.argv[2] if len(sys.argv) > 2 else '20'
bot = sys.argv[3] if len(sys.argv) > 3 else 'normal'
subprocess.run(['cargo', 'test', '--release', '--no-run'], cwd=R, capture_output=True, check=True)
bins = glob.glob(R + '/target/release/build/horde-server/*/out/horde_server-*') + glob.glob(R + '/target/release/deps/horde_server-*')
B = max([b for b in bins if os.access(b, os.X_OK) and not b.endswith('.d')], key=os.path.getmtime)
jobs = [(s.split(':')[0], int(l)) for s in specs for l in s.split(':')[1].split(',')]

def run(j):
    env = dict(os.environ, HORDE_DUN=j[0], HORDE_LVLS=','.join([str(j[1])] * PARTY.get(j[0], 1)), HORDE_SEEDS=seeds, HORDE_BOT=bot)
    out = subprocess.run([B, 'sweep', '--ignored', '--nocapture'], env=env, capture_output=True, text=True).stdout
    return j, json.loads([l for l in out.splitlines() if l.startswith('{')][0])['clear_pct']

with ThreadPoolExecutor(3) as ex:
    res = list(ex.map(run, jobs))
out = {}
for (d, l), c in res:
    out.setdefault(d, []).append(f'{l}:{c:g}')
for d, v in out.items():
    print(d, ' '.join(v))
