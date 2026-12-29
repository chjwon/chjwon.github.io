// Shared by node:test and the browser benchmark. Drive the real simulation
// with player inputs so changes to enemy timing or map collision apply to both.
export function createPilot({ controls, magazine, distance }) {
  // Move using local controls while tracking a visible drone. Yaw and pitch are
  // the same mouse inputs used by the game. Limit turn rate to 270 degrees/sec.
  function follow(m, x, z, fight, step, climb = false) {
    const p = m.player
    const keys = controls()
    const dodging = m.waveETA < 0.68 && m.waveETA > 0
    keys.jump = !m.transforming && (climb || dodging) && (m.grounded || (!m.boosted && m.velocity < 1.6))
    const target = fight && m.targets.find((e) => (e !== m.boss || m.coreExposed) && m.canSee(p, e))
    if (target) {
      const yaw = Math.atan2(target.x - p.x, p.z - target.z) - m.yaw
      const pitch = Math.asin((target.y - p.y) / distance(p, target)) - m.pitch
      const turn = (d) => Math.sign(d) * Math.min(Math.abs(d), 1.5 * Math.PI * step)
      const delta = Math.atan2(Math.sin(yaw), Math.cos(yaw))
      m.yaw += turn(delta)
      m.pitch += turn(pitch)
      // Keep full movement speed to break an artillery lock or dodge a rocket.
      keys.aim = !(m.inBlastZone || m.missileETA < 1.2)
      keys.fire = Math.hypot(delta, pitch) < 0.015
    } else if (m.ammo < magazine / 2) keys.reload = true
    const dx = x - p.x,
      dz = z - p.z
    const length = Math.hypot(dx, dz)
    if (length > 0.15) {
      keys.right = (dx * Math.cos(m.yaw) + dz * Math.sin(m.yaw)) / length
      keys.forward = (dx * Math.sin(m.yaw) - dz * Math.cos(m.yaw)) / length
      keys.sprint = !target
    }
    keys.interact = !!m.nearby && (m.nearby !== 'repair' || m.busHP < 70)
    m.tick(keys, step)
  }

  function arrived(m, x, z) {
    return Math.hypot(m.player.x - x, m.player.z - z) < 0.34
  }

  function route(m, x, z, done = () => arrived(m, x, z), limit = 32) {
    const deadline = m.time + limit
    while (m.status === 'playing' && !done() && m.time < deadline) follow(m, x, z, true, 1 / 60)
    if (done()) return
    throw Error(
      'Blocked ' +
        JSON.stringify({
          chapter: m.chapter,
          hp: m.hp,
          at: m.player,
          x,
          z,
          power: m.power,
          time: m.time,
          enemies: m.enemies.length,
          bus: m.busZ,
          boss: m.boss?.hp,
        }),
    )
  }

  function reachCollapse(m, stopAtHit = false) {
    const path = [
      [-7, 17],
      [-3, 16],
      [-3, 7],
      [-2, 0],
      [7, 0],
      [7, -6],
    ]
    route(m, 1.7, 35)
    route(m, 1.7, 18)
    for (const [x, z] of path) route(m, x, z)
    if (m.power !== 2) throw Error('Both pylons must be disabled')
    route(m, 7, -6, () => m.bossPhase === 1)
    if (m.rebootPylon !== 0) throw Error('West pylon did not reboot')
    for (const [x, z] of path.slice(0, -1).reverse()) route(m, x, z)
    // A late jump can carry the player above the console. Land and
    // actually switch it off before running back to the Warden.
    route(m, -7, 17, () => m.power === 2)
    route(m, -3, 16)
    // The 33% hit can land mid-stride. Capture that very frame in the
    // benchmark, but keep walking to the waypoint for the campaign test.
    if (!stopAtHit) route(m, -3, 7)
    route(m, -3, 7, () => m.bossPhase === 2)
  }

  return { follow, route, reachCollapse }
}
