"""Regenerate the 1CRN example with python3 scripts/prepare-pit-gcl.py.

PIT-GCL, arXiv:2610.04850v3, Fig. 3 and Appendix H. Reduce the dimension-1
and dimension-2 boundary matrices over F2, using integer bitsets for columns.
"""
from itertools import combinations
import json
from math import dist
from pathlib import Path


def reduce_column(column, pivots):
    # The highest set bit is the last nonzero row in filtration order.
    while column:
        row = column.bit_length() - 1
        if row not in pivots:
            pivots[row] = column
            return row
        column ^= pivots[row]
    return None


def diagrams(points):
    vertices = range(len(points))
    distance = {(i, j): dist(points[i]['xyz'], points[j]['xyz'])
                for i, j in combinations(vertices, 2)}
    edges = sorted((d, i, j) for (i, j), d in distance.items() if d <= 20)
    triangles = []
    for i, j, k in combinations(vertices, 3):
        d = max(distance[i, j], distance[i, k], distance[j, k])
        if d <= 20:
            triangles.append((d, i, j, k))

    # Each edge either merges two components or starts a potential loop.
    h0, h1 = [], []
    merges, fillings = {}, {}
    bits = {}
    for row, (d, i, j) in enumerate(edges):
        bits[i, j] = 1 << row
        if reduce_column((1 << i) | (1 << j), merges) is not None:
            h0.append(dict(birth=0, death=d, edge=[i, j]))

    # A triangle's reduced boundary is a representative already present at
    # birth. This loop bounds a collection of triangles at the death scale.
    for death, i, j, k in sorted(triangles):
        row = reduce_column(bits[i, j] | bits[i, k] | bits[j, k], fillings)
        if row is None:
            continue
        birth = edges[row][0]
        if birth < death:
            cycle = [[a, b] for (a, b), bit in bits.items() if fillings[row] & bit]
            h1.append(dict(birth=birth, death=death, cycle=cycle))

    # At 20 Å exactly one H0 class survives and no H1 classes survive.
    # Exclude the unbounded component from the finite persistence diagram.
    assert len(merges) == len(points) - 1
    assert len(merges) + len(fillings) == len(edges)
    h1.sort(key=lambda interval: interval['death'] - interval['birth'], reverse=True)
    return h0, h1


if __name__ == '__main__':
    root = Path(__file__).resolve().parents[1]
    pdb = (root / 'public/samples/1crn.pdb').read_text()
    points = [
        dict(id=int(s[22:26]), name=s[17:20].title(),
             xyz=[float(s[i:i+8]) for i in (30, 38, 46)])
        for s in pdb.splitlines()
        if s.startswith('ATOM  ') and s[21] == 'A' and s[12:16] == ' CA '
    ]
    assert [p['id'] for p in points] == list(range(1, 47))
    h0, h1 = diagrams(points)
    data = dict(points=points, h0=h0, h1=h1)
    (root / 'data/pit-gcl.json').write_text(json.dumps(data, separators=(',', ':')) + '\n')
