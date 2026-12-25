// Regenerate the static illustration from RCSB PDB 5B71 (doi:10.2210/pdb5B71/pdb).
// curl -fsSL https://files.rcsb.org/download/5B71.pdb | node scripts/prepare-5b71.mjs
// Only the 3Dmol.js geometry builder runs here. No browser or WebGL context is needed.
import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

globalThis.window = globalThis.self = globalThis
globalThis.navigator ??= { userAgent: "node" }
globalThis.document = { readyState: 'loading', addEventListener() {}, querySelectorAll: () => [] }
globalThis.$3Dmol = {}
const { GLModel } = createRequire(import.meta.url)('3dmol')
const pdb = readFileSync(0, 'utf8')
assert(/^HEADER.*5B71\s*$/m.test(pdb))
assert(pdb.includes('APPLY THE FOLLOWING TO CHAINS: A, B, E'))
const model = new GLModel(0, { cartoonQuality: 5 })
model.addMolData(pdb, 'pdb')

// Biological assembly 1. Chains A and B form one Fab, E is the MG1 domain of C5.
const chains = ['A', 'B', 'E']
const colors = { A: 0x80aaff, B: 0x44dfbf, E: 0xffb652 }
const atoms = chains.map(chain => model.selectedAtoms({ chain, hetflag: false }))
const xyz = a => [a.x, a.y, a.z]
const add = (a, b) => a.map((v, i) => v + b[i])
const sub = (a, b) => a.map((v, i) => v - b[i])
const norm = a => a.map(v => v / (Math.hypot(...a) || 1))
const mean = points => points.map(xyz).reduce(add).map(v => v / points.length)
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0)
const cross = ([x,y,z], [a,b,c]) => [y*c-z*b, z*a-x*c, x*b-y*a]
const fab = [...atoms[0], ...atoms[1]]
const mg1 = atoms[2]
// Show sticks for residues with a heavy atom within 4 Å of the other partner
// in the bound crystal only. No bonds across the two fragments are inferred.
const contacts = new Set()
for (const a of fab) for (const b of mg1) {
  if ((a.x-b.x)**2 + (a.y-b.y)**2 + (a.z-b.z)**2 <= 16) {
    contacts.add(a)
    contacts.add(b)
  }
}
const origin = mean([...contacts])
const x = norm(sub(mean(mg1), mean(fab)))
const z = norm(cross(x, sub(mean(atoms[1]), mean(atoms[0]))))
const y = cross(z, x)
const rotate = v => [dot(v, x), dot(v, y), dot(v, z)]
// C5 histidines discussed in Fig. 6 of Fukuzawa et al. (2017).
// Record the measured ring centers as label anchors in the same display frame.
const histidines = [70, 72, 110]
const markers = Buffer.alloc(36)
histidines.forEach((id, i) => {
  const ring = mg1.filter(a => a.resi === id && a.resn === 'HIS' &&
    ['CG', 'ND1', 'CD2', 'CE1', 'NE2'].includes(a.atom))
  assert(ring.length === 5 && ring.some(a => contacts.has(a)))
  rotate(sub(mean(ring), origin)).forEach((v,j) => markers.writeFloatLE(v, 12*i+4*j))
})
const meshes = []
function collect(node, layer) {
  for (const part of node.geometry?.geometryGroups || []) {
    if (part.faceidx) meshes.push({ part, layer })
  }
  for (const child of node.children || []) collect(child, layer)
}
for (const [i, chain] of chains.entries()) {
  const color = colors[chain]
  const resi = [...new Set([...contacts].filter(a => a.chain === chain).map(a => a.resi))]
  for (const detail of [false, true]) {
    model.setStyle({}, {})
    if (detail) {
      model.setStyle({ chain, resi, hetflag: false }, {
        stick: { radius: .16, colorscheme: { C: color, O: 0xff645c, N: 0x556bff, S: 0xffde57 } },
      })
      if (chain === 'E') model.setStyle({ chain, resi: histidines, atom: ['CB','CG','ND1','CD2','CE1','NE2'] }, {
        stick: { radius: .235, color: 0xf4a1ff },
      })
    } else {
      model.setStyle({ chain, hetflag: false }, { cartoon: { color, arrows: true, thickness: .55 } })
    }
    model.globj({ add: node => collect(node, i + (detail ? 3 : 0)), remove() {} }, { regen: true })
  }
}

// One display frame for all parts, preserving the experimental relative pose.
// Layer 0/1/2 are A/B/E ribbons, 3/4/5 are their respective contact sticks.
assert.equal(new Set(meshes.map(m => m.layer)).size, 6)
const header = Buffer.from('5B71....')
header.writeUInt32LE(meshes.length, 4)
const buffers = [header, markers]
for (const { part, layer } of meshes) {
  const { vertices, faceidx, vertexArray, normalArray, colorArray, faceArray } = part
  assert(vertices <= 65536 && faceidx % 3 === 0)
  const chunk = Buffer.alloc(12 + vertices*12 + faceidx*2)
  chunk.writeUInt32LE(layer)
  chunk.writeUInt32LE(vertices, 4)
  chunk.writeUInt32LE(faceidx, 8)
  const vec = (array, i) => array.subarray(i*3, i*3+3)
  for (let i=0; i<vertices; i++) {
    const p = rotate(sub([...vec(vertexArray,i)], origin))
    const n = norm(rotate(vec(normalArray,i)))
    for (let j=0; j<3; j++) {
      const base = 12 + 12*i
      chunk.writeInt16LE(Math.round(p[j]*256), base+j*2)
      chunk.writeInt8(Math.round(n[j]*127), base+6+j)
      chunk.writeUInt8(Math.round(colorArray[i*3+j]*255), base+9+j)
    }
  }
  for (let i=0; i<faceidx; i++) {
    assert(faceArray[i] < vertices)
    chunk.writeUInt16LE(faceArray[i], 12 + 12*vertices + i*2)
  }
  buffers.push(chunk)
}
const data = gzipSync(Buffer.concat(buffers), { level: 9 })
writeFileSync('public/samples/5b71.bin', data)
console.log('Wrote 5B71 assembly 1:', data.length, 'bytes')
