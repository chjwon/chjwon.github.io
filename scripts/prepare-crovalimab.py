"""Export OpenMM Crovalimab runs for the static viewer (MDTraj, SciPy, NumPy).

Run in the simulation directory with a separate output directory argument.
Copy data/crovalimab.json and public/samples/crovalimab/ into the site.
Only the aligned protein display subset leaves the analysis environment.
"""
import csv
import gzip
import itertools
import json
from pathlib import Path
import struct
import sys

import mdtraj as md
import numpy as np
from scipy.spatial import cKDTree


OUTPUT = Path(sys.argv[1])
SAMPLES = OUTPUT / 'public/samples/crovalimab'
SAMPLES.mkdir(parents=True, exist_ok=True)
(OUTPUT / 'data').mkdir(exist_ok=True)
reference = md.load('sys_pH74/fixed_noH.pdb')
top = reference.top
assert [(c.chain_id, c.n_residues) for c in top.chains] == [('A', 217), ('B', 224), ('E', 102)]
xyz = reference.xyz[0].astype(float) * 10  # Å
resids = np.array([a.residue.index for a in top.atoms])
ca = np.array([a.index for a in top.atoms if a.name == 'CA'])
assert np.array_equal(resids[ca], np.arange(543))
light, heavy, mg1 = [np.array([a.index for a in c.atoms]) for c in top.chains]
fab = np.r_[light, heavy]
fab_ca, mg1_ca = ca[:441], ca[441:]


def pairs(coords, cutoff):
    # One row per inter-partner atom pair. No chain-local residue numbers.
    hits = cKDTree(coords[fab]).sparse_distance_matrix(
        cKDTree(coords[mg1]), cutoff, output_type='ndarray')
    return fab[hits['i']], mg1[hits['j']]


# Reference interface sticks are a fixed selection. Their positions move with MD.
left, right = pairs(xyz, 4.0)
contact = np.unique(np.r_[left, right])
interface = np.flatnonzero(np.isin(resids, resids[contact]))
display = np.r_[ca, np.setdiff1d(interface, ca)]
index = {atom: i for i, atom in enumerate(display)}
bonds = [[index[a.index], index[b.index]] for a, b in top.bonds
         if a.index in index and b.index in index]
rings = []
for number in [70, 72, 110]:
    ring = [index[a.index] for a in top.chain(2).atoms
            if a.residue.resSeq == number and a.residue.name == 'HIS'
            and a.name in ('CG', 'CD2', 'CE1', 'ND1', 'NE2')]
    assert len(ring) == 5
    rings.append(ring)


def color(atom):
    r = atom.residue
    if r.chain.index == 2 and r.resSeq in (70, 72, 110) and atom.name not in ('CA', 'O', 'N', 'C'):
        return 0xf4a1ff
    carbon = [0x80aaff, 0x44dfbf, 0xffb652][r.chain.index]
    return {'O': 0xff645c, 'N': 0x556bff, 'S': 0xffde57}.get(atom.element.symbol, carbon)


dssp = md.compute_dssp(reference)[0]
topology = dict(chains=[''.join(dssp[r.index] for r in c.residues) for c in top.chains],
                colors=[color(top.atom(i)) for i in display], bonds=bonds, rings=rings)
origin = xyz[contact].mean(0)


def unit(v):
    return v / np.linalg.norm(v)


x = unit(xyz[mg1].mean(0) - xyz[fab].mean(0))
z = unit(np.cross(x, xyz[heavy].mean(0) - xyz[light].mean(0)))
axes = np.column_stack([x, np.cross(z, x), z])
target = (xyz - origin) @ axes
center = target[fab_ca].mean(0)


def atom_map(path):
    # OpenMM renumbers B2 as B1 and E20 as C1. Match by sequence order
    # and validate every heavy atom, including both modeled loops.
    indices, sequence, count = [], [], 0
    with path.open() as f:
        for line in f:
            if line.startswith('HETATM'):
                break
            if not line.startswith('ATOM  '):
                continue
            if line[76:78].strip() != 'H':
                indices.append(count)
                sequence.append((line[21], int(line[22:26]), line[17:20], line[12:16].strip()))
            count += 1
    expected = [('ABC'[c.index], i, r.name, a.name) for c in top.chains
                for i, r in enumerate(c.residues, 1) for a in r.atoms]
    assert sequence == expected, f'Unexpected topology in {path}'
    return np.array(indices, dtype=np.int32)


# Dodecahedral cell, a=b=c, alpha=beta=120°, gamma=90°. The DCD stores
# each protein chain whole but may wrap it separately from the other two.
cell = np.array([[1., 0., 0.], [0., 1., 0.], [-.5, -.5, np.sqrt(.5)]])
translations = np.array(list(itertools.product(range(-2, 3), repeat=3))) @ cell


def register(coords, length):
    for part, anchor in [(heavy, light), (mg1, fab)]:
        delta = coords[part].mean(0) - coords[anchor].mean(0)
        choices = length * translations
        coords[part] += choices[np.argmin(np.linalg.norm(delta + choices, axis=1))]
    # One proper least-squares rotation fitted to Fab Cα, applied to both
    # partners. Fitting MG1 independently would remove the movement of interest.
    coords -= coords[fab_ca].mean(0)
    u, _, vt = np.linalg.svd(coords[fab_ca].T @ (target[fab_ca] - center))
    if np.linalg.det(u @ vt) < 0:
        u[:, -1] *= -1
    return coords @ (u @ vt) + center


def analyze(ph, replica):
    run = Path(f'run_pH{ph}_r{replica}')
    info = json.loads((run / 'done.json').read_text())
    assert (info['tag'], info['rep'], info['ns']) == (f'pH{ph}', replica, 100)
    with (run / 'prod.csv').open() as f:
        steps = np.array([int(row[0]) for row in list(csv.reader(f))[1:]])
    # The 25,000-step reporters run on absolute step multiples. Equilibration
    # lasted 820,000 steps at 2 fs plus 250,000 at 4 fs before production.
    times = (steps - 1070000) * 4  # fs
    assert np.array_equal(times, 20000 + np.arange(1000) * 100000)
    indices = atom_map(run / 'equil.pdb')
    frames, counts, rmsds = [], [], []
    with md.formats.DCDTrajectoryFile(str(run / 'traj.dcd')) as trajectory:
        assert len(trajectory) == len(times)
        for _ in range(0, len(times), 50):
            batch, lengths, angles = trajectory.read(n_frames=50, atom_indices=indices)
            assert np.allclose(angles, [120, 120, 90]) and np.allclose(lengths, lengths[:, :1])
            for raw, length in zip(batch, lengths[:, 0]):
                # MDTraj's low-level DCD reader returns Å, unlike md.load().
                coords = register(raw.astype(float), length)
                assert np.isfinite(coords).all()
                for chain in (ca[:217], ca[217:441], ca[441:]):
                    assert np.max(np.linalg.norm(np.diff(coords[chain], axis=0), axis=1)) < 4.5
                a, b = pairs(coords, 4.5)
                counts.append(len(np.unique(resids[a] * top.n_residues + resids[b])))
                rmsds.append(np.sqrt(np.mean(np.sum((coords[mg1_ca] - target[mg1_ca])**2, axis=1))))
                frames.append(coords[display])
    assert len(frames) == len(times)
    # Check for cell jumps between snapshots, including the separately wrapped MG1.
    jump = np.max(np.linalg.norm(np.diff(np.mean(np.array(frames)[:, 441:543], axis=1), axis=0), axis=1))
    assert jump < 10, f'Check imaging in {run}: {jump}'
    # Header, two uint16 series, then signed int16 xyz deltas at 0.02 Å.
    # Group low/high bytes within each frame so playback can start during download.
    quantized = np.rint(np.array(frames) * 50).astype(np.int32)
    delta = np.diff(quantized, axis=0, prepend=0)
    assert max(np.abs(delta).max(), np.abs(quantized).max()) <= 32767
    payload = struct.pack('<4s4H', b'MD02', ph, replica, len(frames), len(display))
    payload += np.array(counts, dtype='<u2').tobytes()
    payload += np.rint(np.array(rmsds) * 100).astype('<u2').tobytes()
    payload += delta.astype('<i2').view('u1').reshape(len(frames), -1, 2).transpose(0, 2, 1).tobytes()
    name = f'ph{ph}-r{replica}'
    data = gzip.compress(payload, compresslevel=6, mtime=0)
    (SAMPLES / f'{name}-v2.bin').write_bytes(data)
    stats = dict(ph=ph / 10, replica=replica, meanContacts=round(float(np.mean(counts)), 1),
                 minContacts=min(counts), maxContacts=max(counts),
                 meanRmsd=round(float(np.mean(rmsds)), 2))
    print(name, stats, 'MG1 max step (Å)', round(jump, 2), 'bytes', len(data), flush=True)
    return name, stats


runs = dict(analyze(ph, rep) for ph in [74, 58] for rep in [1, 2])
(OUTPUT / 'data/crovalimab.json').write_text(json.dumps(
    dict(topology=topology, runs=runs, firstPs=20, stridePs=100, frames=1000),
    separators=(',', ':')) + '\n')
