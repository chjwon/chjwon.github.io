import data from '../data/crovalimab.json'

export type Run = keyof typeof data.runs
export type Trajectory = Awaited<ReturnType<typeof loadTrajectory>>
export const lastFrame = data.frames - 1
export const timeNs = (frame: number) => ((data.firstPs + frame*data.stridePs)/1000).toFixed(2)

// See scripts/prepare-crovalimab.py. Only fetch the selected simulation.
export async function loadTrajectory(run: Run, signal: AbortSignal) {
  const response = await fetch('/samples/crovalimab/'+run+'.bin', { signal })
  if (!response.ok || !response.body) throw new Error('Trajectory unavailable')
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'))
  const buffer = await new Response(stream).arrayBuffer()
  const header = new DataView(buffer)
  const { ph, replica } = data.runs[run]
  const atoms = data.topology.colors.length
  const stride = 3*atoms
  const size = data.frames*stride
  if (header.getUint32(0) !== 0x4d443031 || header.getUint16(4, true) !== ph*10 ||
      header.getUint16(6, true) !== replica || header.getUint16(8, true) !== data.frames ||
      header.getUint16(10, true) !== atoms || buffer.byteLength !== 12 + 4*data.frames + 2*size) {
    throw new Error('Unexpected trajectory format')
  }
  const contacts = new Uint16Array(buffer, 12, data.frames)
  const rmsd = new Uint16Array(buffer, 12 + 2*data.frames, data.frames)
  const bytes = new Uint8Array(buffer, 12 + 4*data.frames)
  const coords = new Int16Array(size)
  // Restore signed deltas once so seeking is independent of playback order.
  for (let i = 0; i < size; i++) {
    coords[i] = (bytes[i] | bytes[size+i] << 8) + (i < stride ? 0 : coords[i-stride])
  }
  return {
    run, contacts, rmsd,
    positions(frame: number) {
      const positions = new Float32Array(stride)
      for (let i = 0; i < stride; i++) positions[i] = coords[frame*stride+i]/50
      return positions
    },
  }
}
