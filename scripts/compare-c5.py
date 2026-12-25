"""Generate the independent C5 overlay (requires NumPy, only for regenerating the data).
Run python3 scripts/compare-c5.py 5B71.pdb 9T6J.pdb with the RCSB PDB deposits.
"""
import json
from pathlib import Path
import sys

import numpy as np


def mg1(path, entry, chain):
    lines = Path(path).read_text().splitlines()
    assert entry in lines[0]
    assert any(s.startswith(f"DBREF  {entry} {chain}") and 'P01031' in s for s in lines)
    atoms = {}
    for s in lines:
        if s.startswith("ATOM  ") and s[21] == chain and s[12:16] == " CA ":
            number = int(s[22:26])
            if 20 <= number <= 124:
                assert number not in atoms
                atoms[number] = (s[17:20], [float(s[j:j+8]) for j in (30, 38, 46)])
    return atoms


bound = mg1(sys.argv[1], "5B71", "E")
free = mg1(sys.argv[2], "9T6J", "A")
ids = sorted(bound.keys() & free.keys())
assert len(ids) == 90 and all(bound[i][0] == free[i][0] for i in ids)
a = np.array([bound[i][1] for i in ids])
b = np.array([free[i][1] for i in ids])
a -= a.mean(axis=0)
b -= b.mean(axis=0)
# One rigid least-squares fit using all shared MG1 C-alpha positions.
u, _, vt = np.linalg.svd(b.T @ a)
rotation = u @ vt
assert np.isclose(np.linalg.det(rotation), 1)
b = b @ rotation
delta = np.linalg.norm(b - a, axis=1)
data = dict(
    ids=ids, names=[bound[i][0].title() for i in ids],
    bound=a.round(4).tolist(), free=b.round(4).tolist(),
    distance=delta.round(4).tolist(), rmsd=round(float(np.sqrt(np.mean(delta**2))), 4),
)
target = Path(__file__).resolve().parents[1] / "data/c5-comparison.json"
target.write_text(json.dumps(data, separators=(",", ":")) + "\n")
print(f"Matched {len(ids)} C5 positions, RMSD {data['rmsd']} Å")
