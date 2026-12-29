import * as T from 'three'
import { eject, landed, type Mission, type Shell } from './mission'

const capacity = 30
type Case = {
  shell: Shell
  born: number
  spin: number
  bounces: number
  resting: boolean
}

// Continue the three view-space ejection poses in the world. The same
// ballistic integrator clocks the first contact in Soundscape.brass.
export function createBrass() {
  const group = new T.Group()
  group.name = 'Spent cases'
  const shells: Case[] = []
  const pose = new T.Object3D()
  const batches: T.InstancedMesh[] = []
  function install(root: T.Group) {
    const parts = ['AR08_Spent', 'SP12_Spent'].map((name) => root.getObjectByName(name))
    if (!(parts[0] instanceof T.Mesh && parts[1] instanceof T.Mesh)) return
    for (const mesh of [parts[0], parts[1]]) {
      const batch = new T.InstancedMesh(mesh.geometry, mesh.material, capacity)
      batch.name = mesh.name
      batch.frustumCulled = false
      batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
      batch.count = 0
      batch.visible = false
      batches.push(batch)
      group.add(batch)
    }
  }
  function update(m: Mission) {
    if (m.events.some((e) => e.type === 'tracer' && !e.hostile)) {
      if (shells.length === capacity) shells.shift()
      shells.push({
        shell: eject(m, m.weapon === 'pistol'),
        born: m.time,
        spin: m.shots * 2.39,
        bounces: 0,
        resting: false,
      })
    }
    for (const batch of batches) batch.count = 0
    for (const item of shells) {
      const { shell, born, spin } = item
      const { p, v, pistol } = shell
      const age = m.time - born
      const b = shell.support
      if (item.resting && b && (!m.obstacles.includes(b) || p.z < b.z1 || p.z > b.z2)) {
        // A barrier can shatter and the bus can drive out from under a case.
        item.resting = false
        item.bounces = 0
        shell.time = m.time
        v.x = v.y = v.z = 0
      }
      if (!item.resting && landed(shell, m)) {
        item.bounces++
        item.resting = item.bounces >= 3 || Math.abs(v.y) < 0.52
        v.y *= -0.24
        v.x *= 0.54
        v.z *= 0.54
      }
      // The near-field case is still leaving the port in the view rig.
      if (age < 0.28 || !batches.length || (p.x - m.player.x) ** 2 + (p.z - m.player.z) ** 2 > 49) continue
      const batch = batches[Number(pistol)]
      pose.position.copy(p)
      if (item.bounces) {
        const bounce = item.resting ? 0 : Math.min(1, Math.abs(v.y))
        pose.rotation.set(Math.sin(age * 31 + spin) * bounce * 0.35, spin + bounce * 0.24, 0)
        pose.position.y -= (pistol ? 0.006 : 0.005) * (1 - bounce)
      } else pose.rotation.set(42 * age, 64 * age + 0.16, 17 * age + spin)
      pose.scale.setScalar(0.001)
      pose.updateMatrix()
      batch.setMatrixAt(batch.count++, pose.matrix)
    }
    for (const batch of batches) {
      batch.visible = batch.count > 0
      if (batch.visible) batch.instanceMatrix.needsUpdate = true
    }
  }
  function clear() {
    shells.length = 0
    for (const batch of batches) batch.visible = false
  }
  return { group, update, install, clear }
}
