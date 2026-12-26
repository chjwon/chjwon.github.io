import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const { points, h0, h1 } = JSON.parse(read('data/pit-gcl.json'))
const close = (a, b) => assert.ok(Math.abs(a-b) < 1e-10, `${a} vs ${b}`)
const distance = points.map(p => points.map(q => Math.hypot(...p.xyz.map((x, i) => x-q.xyz[i]))))

test('PIT-GCL uses the 46 deposited 1CRN Cα sites and only finite H0 merges', () => {
  const sites = read('public/samples/1crn.pdb').split('\n').filter(s => s.startsWith('ATOM  ') &&
    s.slice(12,16) === ' CA ' && s[21] === 'A')
  assert.equal(sites.length, 46)
  assert.equal(points.length, sites.length)
  points.forEach(({ id, name, xyz }, i) => {
    const s = sites[i]
    assert.equal(id, Number(s.slice(22,26)))
    assert.equal(name.toUpperCase(), s.slice(17,20))
    assert.deepEqual(xyz, [30,38,46].map(j => Number(s.slice(j, j+8))))
  })
  // In this example all consecutive Cα pairs merge before any other edge appears.
  assert.equal(h0.length, 45)
  const steps = distance.slice(1).map((row, i) => row[i]).sort((a,b) => a-b)
  h0.forEach(({ birth, death, edge: [i,j] }, k) => {
    assert.equal(birth, 0)
    assert.equal(j, i+1)
    close(death, distance[i][j])
    close(death, steps[k])
  })
})

test('1CRN finite H1 intervals agree with an independent oriented reduction over F11', () => {
  const edges = [], triangles = []
  for (let i = 0; i < points.length; i++) for (let j = i+1; j < points.length; j++) {
    if (distance[i][j] > 20) continue
    edges.push([distance[i][j], i, j])
    for (let k = j+1; k < points.length; k++) {
      const d = Math.max(distance[i][j], distance[i][k], distance[j][k])
      if (d <= 20) triangles.push([d, i, j, k])
    }
  }
  assert.deepEqual([edges.length, triangles.length], [936, 11613])
  const order = (a,b) => a[0]-b[0]
  const index = points.map(() => [])
  edges.sort(order).forEach(([,i,j], r) => { index[i][j] = r })
  const pivots = new Map(), intervals = []
  for (const [death,i,j,k] of triangles.sort(order)) {
    const col = new Map([[index[i][j],1], [index[i][k],10], [index[j][k],1]])
    while (col.size) {
      const r = Math.max(...col.keys())
      if (!pivots.has(r)) {
        pivots.set(r, col)
        if (edges[r][0] < death) intervals.push([edges[r][0], death])
        break
      }
      // Multiply by the pivot coefficient before subtraction to avoid division.
      const basis = pivots.get(r), a = basis.get(r), b = col.get(r)
      for (const [s,x] of col) col.set(s, (x*a) % 11)
      for (const [s,y] of basis) {
        const x = ((col.get(s) ?? 0) - y*b + 121) % 11
        if (x) col.set(s,x)
        else col.delete(s)
      }
    }
  }
  assert.equal(pivots.size, edges.length - 45)
  assert.equal(h1.length, 30)
  assert.equal(intervals.length, h1.length)
  intervals.sort(([a,b],[c,d]) => (d-c)-(b-a))
  h1.forEach(({ birth, death, cycle }, i) => {
    close(birth, intervals[i][0])
    close(death, intervals[i][1])
    close(birth, Math.max(...cycle.map(([a,b]) => distance[a][b])))
    const degree = points.map(() => 0)
    for (const [a,b] of cycle) { degree[a]++; degree[b]++ }
    assert.ok(degree.every(n => n === 0 || n === 2))
  })
})
