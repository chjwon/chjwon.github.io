// Blender currently leaves normalized USHORT vertex colours in the main
// buffer, even when the rest of a mesh uses EXT_meshopt_compression.
import assert from 'node:assert/strict'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { MeshoptEncoder } from 'meshoptimizer'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

const models = new URL('../../public/games/seoul-blackout/models/', import.meta.url)
const align = (n) => (n + 3) & ~3
const extension = 'EXT_meshopt_compression'

function readContainer(file) {
  assert.equal(file.toString('ascii', 0, 4), 'glTF')
  assert.equal(file.readUInt32LE(4), 2)
  assert.equal(file.readUInt32LE(8), file.length)
  const end = 20 + file.readUInt32LE(12)
  const data = JSON.parse(file.toString('utf8', 20, end))
  const binary = file.subarray(end + 8)
  assert.equal(file.readUInt32LE(end), binary.length)
  assert.equal(file.readUInt32LE(end + 4), 0x004e4942)
  return { data, binary }
}

function encode(file) {
  const { data, binary } = readContainer(file)
  if (!data.extensionsRequired?.includes(extension)) return file
  const colours = new Map()
  for (const mesh of data.meshes) {
    for (const { attributes } of mesh.primitives) {
      const a = data.accessors[attributes.COLOR_0]
      if (!a || a.componentType !== 5123 || a.type !== 'VEC4' || !a.normalized || a.byteOffset || a.sparse) continue
      colours.set(a.bufferView, a.count)
    }
  }
  const fallback = data.buffers.findIndex((b) => b.extensions?.[extension]?.fallback)
  assert(fallback > 0)
  let bytes = 0
  const streams = []
  let changed = false
  for (const [index, view] of data.bufferViews.entries()) {
    const previous = view.extensions?.[extension]
    const stored = previous ?? view
    assert.equal(stored.buffer, 0)
    const offset = stored.byteOffset ?? 0
    let raw = binary.subarray(offset, offset + stored.byteLength)
    assert.equal(raw.length, stored.byteLength)
    const count = colours.get(index)
    if (count && !previous && view.byteLength === count * 8 && (!view.byteStride || view.byteStride === 8)) {
      const packed = MeshoptEncoder.encodeGltfBuffer(raw, count, 8, 'ATTRIBUTES')
      if (packed.length + 176 < raw.length) {
        const decoded = new Uint8Array(raw.length)
        MeshoptDecoder.decodeGltfBuffer(decoded, count, 8, packed, 'ATTRIBUTES')
        assert(raw.equals(decoded))
        const buffer = data.buffers[fallback]
        view.buffer = fallback
        view.byteOffset = align(buffer.byteLength)
        buffer.byteLength = view.byteOffset + view.byteLength
        view.extensions = {
          ...view.extensions,
          [extension]: { buffer: 0, byteLength: packed.length, byteStride: 8, count, mode: 'ATTRIBUTES' },
        }
        raw = packed
        changed = true
      }
    }
    ;(view.extensions?.[extension] ?? view).byteOffset = bytes
    streams.push([bytes, raw])
    bytes += align(raw.length)
  }
  if (!changed) return file
  data.buffers[0].byteLength = bytes
  const json = Buffer.from(JSON.stringify(data))
  const start = 20 + align(json.length)
  const out = Buffer.alloc(start + 8 + bytes)
  file.copy(out, 0, 0, 20)
  out.writeUInt32LE(out.length, 8)
  out.writeUInt32LE(start - 20, 12)
  json.copy(out, 20)
  out.fill(0x20, 20 + json.length, start)
  out.writeUInt32LE(bytes, start)
  out.writeUInt32LE(0x004e4942, start + 4)
  for (const [offset, stream] of streams) out.set(stream, start + 8 + offset)
  return out.length < file.length ? out : file
}

// Verify every logical stream, including textures, skin weights, indices and
// unmodified compressed geometry, with the decoder actually shipped in Three.
function decoded(file) {
  const { data, binary } = readContainer(file)
  return data.bufferViews.map((view) => {
    const compressed = view.extensions?.[extension]
    const stored = compressed ?? view
    const offset = stored.byteOffset ?? 0
    const raw = binary.subarray(offset, offset + stored.byteLength)
    assert.equal(raw.length, stored.byteLength)
    if (!compressed) return raw
    const { count, byteStride, mode, filter } = compressed
    assert.equal(count * byteStride, view.byteLength)
    const dst = Buffer.alloc(view.byteLength)
    MeshoptDecoder.decodeGltfBuffer(dst, count, byteStride, raw, mode, filter)
    return dst
  })
}

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready])
const check = process.argv.includes('--check')
let total = 0,
  saved = 0
for (const name of (await readdir(models)).filter((f) => f.endsWith('.glb'))) {
  const url = new URL(name, models)
  const original = await readFile(url)
  total += original.length
  const result = encode(original)
  if (original === result) {
    if (check) decoded(original)
    continue
  }
  const before = decoded(original),
    after = decoded(result)
  assert.equal(before.length, after.length)
  before.forEach((b, i) => assert(b.equals(after[i]), name + ' view ' + i))
  assert.equal(encode(result), result)
  saved += original.length - result.length
  if (!check) await writeFile(url, result)
  console.log(name, original.length, '->', result.length)
}
console.log('GLB bytes', total, '->', total - saved)
if (check && saved) {
  console.error('Found unpacked models. Run npm run pack:blackout.')
  process.exitCode = 1
}
