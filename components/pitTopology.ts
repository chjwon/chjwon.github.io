import sample from '../data/pit-gcl.json'

export const { points, h0, h1 } = sample
export const cutoff = 20
export const alive = ({ birth, death }: { birth: number; death: number }, epsilon: number) =>
  birth <= epsilon && epsilon < death
export const site = (index: number) => points[index].name + points[index].id

// A triangle enters the Rips filtration with the last of its three edges.
// Only the critical intervals and their representatives need to ship as data.
const distances = points.map(p => points.map(q =>
  Math.hypot(...p.xyz.map((v, i) => v - q.xyz[i]))))
export function complexAt(epsilon: number) {
  const edges: [number, number][] = []
  const triangles: [number, number, number][] = []
  for (let i = 0; i < points.length; i++) {
    for (let j = i+1; j < points.length; j++) {
      if (distances[i][j] > epsilon) continue
      edges.push([i,j])
      for (let k = j+1; k < points.length; k++) {
        if (distances[i][k] <= epsilon && distances[j][k] <= epsilon) triangles.push([i,j,k])
      }
    }
  }
  return {
    edges, triangles,
    components: 1 + h0.filter(bar => alive(bar, epsilon)).length,
    loops: h1.filter(bar => alive(bar, epsilon)).length,
  }
}

// Each diagram is fit separately. GUDHI Landscape uses 50 interior grid
// points, the three largest tent heights at each point and a √2 factor.
function landscape(bars: { birth: number; death: number }[]) {
  const min = Math.min(...bars.map(b => b.birth))
  const max = Math.max(...bars.map(b => b.death))
  const grid = Array.from({ length: 50 }, (_, i) => min + (max-min)*(i+1)/51)
  const samples = grid.map(x => bars
    .map(({ birth, death }) => Math.max(0, Math.min(x-birth, death-x)))
    .sort((a,b) => b-a))
  const layers = [0,1,2].map(k => samples.map(row => Math.fround(Math.SQRT2*(row[k] ?? 0))))
  return { min, max, grid, layers }
}
export const landscapes = [landscape(h0), landscape(h1)]
export const descriptor = landscapes.flatMap(({ layers }) => layers.flat())
