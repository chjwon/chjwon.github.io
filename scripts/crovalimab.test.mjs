import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'

const read = path => readFileSync(new URL('../' + path, import.meta.url))
const { topology, runs, frames, firstPs, stridePs } = JSON.parse(read('data/crovalimab.json'))
const { chains, colors, bonds, rings } = topology
const atoms = colors.length

test('MD sampling and C5 histidine labels match the original residue numbering', () => {
  assert.deepEqual([frames, firstPs, stridePs, firstPs + stridePs * (frames - 1)], [1000, 20, 100, 99920])
  assert.deepEqual(chains.map(c => c.length), [217, 224, 102])
  for (const chain of chains) assert.match(chain, /^[EHC]+$/)
  const neighbors = colors.map(() => [])
  for (const [a, b] of bonds) {
    neighbors[a].push(b)
    neighbors[b].push(a)
  }
  assert.equal(rings.length, 3)
  const pink = 0xf4a1ff
  for (const [i, residue] of [70, 72, 110].entries()) {
    // C5 starts at E20. Each ring must connect through Cβ to its own Cα.
    const ca = 441 + residue - 20
    const cb = neighbors[ca].find(atom => colors[atom] === pink)
    const ring = new Set(rings[i])
    assert.equal(ring.size, 5)
    assert.ok(neighbors[cb].some(atom => ring.has(atom)))
    for (const atom of ring) {
      assert.equal(colors[atom], pink)
      assert.equal(neighbors[atom].filter(n => ring.has(n)).length, 2)
    }
  }
})

test('four independent MD runs reproduce the displayed metrics and continuous structures', () => {
  assert.deepEqual(Object.keys(runs).sort(), ['ph58-r1', 'ph58-r2', 'ph74-r1', 'ph74-r2'])
  const starts = new Set()
  for (const [id, stats] of Object.entries(runs)) {
    const data = gunzipSync(read(`public/samples/crovalimab/${id}-v2.bin`))
    assert.equal(data.toString('ascii', 0, 4), 'MD02')
    assert.equal(id, `ph${data.readUInt16LE(4)}-r${data.readUInt16LE(6)}`)
    assert.deepEqual([4, 6, 8, 10].map(p => data.readUInt16LE(p)), [stats.ph * 10, stats.replica, frames, atoms])
    const series = offset => Array.from({ length: frames }, (_, i) => data.readUInt16LE(offset + i * 2))
    const contacts = series(12), rmsd = series(12 + frames * 2)
    const mean = values => values.reduce((sum, n) => sum + n, 0) / frames
    assert.equal(Math.min(...contacts), stats.minContacts)
    assert.equal(Math.max(...contacts), stats.maxContacts)
    assert.ok(Math.abs(mean(contacts) - stats.meanContacts) <= .05001)
    assert.ok(Math.abs(mean(rmsd) / 100 - stats.meanRmsd) <= .01001)

    // Each frame stores all low bytes, then all signed high bytes. Accumulate
    // in integers so drift or a missing frame cannot hide in rounding error.
    const xyz = new Int32Array(3 * atoms)
    const deltas = data.subarray(12 + frames * 4)
    assert.equal(deltas.length, frames * xyz.length * 2)
    const distance = (a, b) => {
      const x = 3 * a, y = 3 * b
      return Math.hypot(xyz[x] - xyz[y], xyz[x+1] - xyz[y+1], xyz[x+2] - xyz[y+2]) / 50
    }
    const centroid = (start, end) => {
      const sum = [0, 0, 0]
      for (let j = start * 3; j < end * 3; j++) sum[j % 3] += xyz[j]
      return sum.map(n => n / ((end - start) * 50))
    }
    let initialFab, previousMG1
    for (let frame = 0; frame < frames; frame++) {
      const offset = frame * xyz.length * 2
      for (let j = 0; j < xyz.length; j++) {
        xyz[j] += deltas[offset + j] + 256 * deltas.readInt8(offset + xyz.length + j)
      }
      if (!frame) starts.add(xyz.join(','))
      const fab = centroid(0, 441), mg1 = centroid(441, 543)
      initialFab ??= fab
      assert.ok(fab.every((x, k) => Math.abs(x - initialFab[k]) <= .021), 'Fab alignment')
      if (frame) {
        const step = Math.hypot(...mg1.map((x, k) => x - previousMG1[k]))
        assert.ok(step > 0 && step < 10, 'MG1 motion without periodic jumps')
      }
      previousMG1 = mg1
      for (let i = 1; i < 543; i++) {
        if (i === 217 || i === 441) continue
        const d = distance(i - 1, i)
        assert.ok(d > 2.5 && d < 4.55, 'Cα trace')
      }
      for (const [a, b] of bonds) {
        const d = distance(a, b)
        assert.ok(d > 1 && d < 2.2, 'Interface bond')
      }
    }
  }
  assert.equal(starts.size, 4)
})
