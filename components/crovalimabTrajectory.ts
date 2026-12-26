import data from '../data/crovalimab.json'

export type Run = keyof typeof data.runs
export type Trajectory = {
  run: Run
  contacts: Uint16Array
  rmsd: Uint16Array
  available: number
  positions: (frame: number) => Float32Array
}
export const lastFrame = data.frames - 1
export const timeNs = (frame: number) => ((data.firstPs + frame*data.stridePs)/1000).toFixed(2)

// MD02 has both metric series first, then the low and high bytes of each
// frame's signed deltas. Begin playback as soon as a complete frame arrives.
export async function loadTrajectory(run: Run, signal: AbortSignal, publish: (t: Trajectory) => void) {
  const response = await fetch('/samples/crovalimab/'+run+'-v2.bin', { signal })
  if (!response.ok || !response.body) throw new Error('Trajectory unavailable')
  const reader = response.body.pipeThrough(new DecompressionStream('gzip')).getReader()
  const { ph, replica } = data.runs[run]
  const atoms = data.topology.colors.length
  const stride = 3*atoms
  const start = 12 + 4*data.frames
  const bytes = new Uint8Array(start + 2*data.frames*stride)
  const header = new DataView(bytes.buffer)
  const contacts = new Uint16Array(bytes.buffer, 12, data.frames)
  const rmsd = new Uint16Array(bytes.buffer, 12 + 2*data.frames, data.frames)
  const coords = new Int16Array(bytes.buffer, start)
  const scratch = new Int16Array(stride)
  let received = 0, available = 0
  function positions(frame: number) {
    if (frame >= available) throw new Error('Frame not loaded')
    const result = new Float32Array(stride)
    for (let i = 0; i < stride; i++) result[i] = coords[frame*stride+i]/50
    return result
  }

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    bytes.set(value, received)
    received += value.length
    if (received < start) continue
    if (!available && (header.getUint32(0) !== 0x4d443032 || header.getUint16(4, true) !== ph*10 ||
        header.getUint16(6, true) !== replica || header.getUint16(8, true) !== data.frames ||
        header.getUint16(10, true) !== atoms)) throw new Error('Unexpected trajectory format')

    const count = Math.floor((received-start)/(2*stride))
    if (available === count) continue
    // Decode in place. Once published, a frame never changes.
    while (available < count) {
      const offset = available*stride
      const lo = start + offset*2
      for (let i = 0; i < stride; i++) {
        const delta = bytes[lo+i] | bytes[lo+stride+i] << 8
        scratch[i] = delta + (available ? coords[offset-stride+i] : 0)
      }
      coords.set(scratch, offset)
      available++
    }
    publish({ run, contacts, rmsd, positions, available })
  }
  if (received !== bytes.length) throw new Error('Incomplete trajectory')
}
