import * as T from 'three'
import { Batch, artwork, canvas, finish, lamps, sequence } from './bridge-mesh'
import { bootsPickup, bridgeSteps, clamp, gateSwitch, gateZ, roadSteps, stepImpacts, type Mission } from './mission'
import { plume, shrapnel } from './bridge-collapse'

const enamel = 0x425664,
  graphite = 0x101923,
  seam = 0x070d15,
  alloy = 0x98aab2,
  ivory = 0xe9e7d4,
  orange = 0xff9029,
  mint = 0x71ffdc

// The same paint, abrasion and mill scale on the maintenance decks in both districts.
// Sample in object space so the wear follows the falling girders.
function steel(noise: T.Texture) {
  const material = finish()
  material.shininess = 19
  material.specular.setHex(0x272e33)
  material.onBeforeCompile = (s) => {
    s.uniforms.grit = { value: noise }
    s.vertexShader =
      'varying vec3 local;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      local=position;
    `,
      )
    s.fragmentShader =
      'uniform sampler2D grit; varying vec3 local;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec2 p=local.xz+vec2(.46,.78)*local.y;
      vec3 dirt=texture2D(grit,p*.32).rgb;
      float wear=texture2D(grit,p*1.6).g;
      float chips=smoothstep(.61,.84,.49*dirt.g+.51*wear);
      diffuseColor.rgb=mix(diffuseColor.rgb*(.48+.44*dirt.b+.49*wear),vec3(.043,.034,.028),chips);
      diffuseColor.rgb*=.43+.57*smoothstep(.0,.58,local.y);
    `,
      )
  }
  return material
}

function plate(w: number, h: number, korean: string, english: string, accent: string) {
  const ctx = canvas(1024, 256)
  ctx.fillStyle = '#0c151d'
  ctx.fillRect(0, 0, 1024, 256)
  ctx.fillStyle = accent
  ctx.fillRect(0, 0, 14, 256)
  ctx.fillRect(1010, 0, 14, 256)
  ctx.font = 'bold 117px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(korean, 512, 136, 916)
  ctx.fillStyle = '#d0d5d5'
  ctx.font = 'bold 56px Arial'
  ctx.fillText(english, 512, 215, 916)
  return new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: artwork(ctx) }))
}

// Successive rings trace the heel, arch, instep and flared collar. The last
// ring folds in on itself so a player leaning over the case sees the lining.
function upper(body: Batch) {
  const profile = [
    [0.037, 0.112, -0.203, 0.278],
    [0.065, 0.118, -0.213, 0.291],
    [0.094, 0.114, -0.201, 0.285],
    [0.136, 0.108, -0.183, 0.277],
    [0.169, 0.095, -0.176, 0.243],
    [0.189, 0.092, -0.174, 0.176],
    [0.23, 0.088, -0.164, 0.124],
    [0.291, 0.09, -0.155, 0.068],
    [0.348, 0.105, -0.17, 0.064],
    [0.465, 0.113, -0.189, 0.063],
    [0.521, 0.112, -0.181, 0.056],
    [0.54, 0.106, -0.176, 0.052],
    [0.54, 0.082, -0.152, 0.029],
    [0.493, 0.076, -0.152, 0.029],
    [0.49, 0.001, -0.068, -0.065],
  ]
  const n = 16
  const g = new T.CylinderGeometry(1, 1, 1, n, profile.length - 1, true)
  const p = g.attributes.position
  for (let ring = 0; ring < profile.length; ring++) {
    const [y, w, back, front] = profile[profile.length - 1 - ring]
    for (let j = 0; j <= n; j++) {
      const a = (j * Math.PI * 2) / n,
        u = Math.cos(a),
        v = Math.sin(a)
      const toe = Math.sign(u) * Math.abs(u) ** 0.71
      const foot = Math.max(0, 1 - y / 0.23)
      const arch = (1 - Math.abs(u)) ** 2
      p.setXYZ(
        ring * (n + 1) + j,
        w * Math.sign(v) * Math.abs(v) ** 0.73 * (1 + foot * (0.12 * u - 0.16 * arch)),
        y + foot * (0.033 * arch + 0.015 * Math.max(0, u)),
        back + (front - back) * (0.5 + 0.5 * toe),
      )
    }
  }
  g.computeVertexNormals()
  body.part(g, 0x293442, 0, 0, 0)
  g.dispose()
}

function rescueBoot() {
  const body = new Batch(),
    strip = new Batch()
  upper(body)
  for (let j = 0; j < 8; j++) {
    const arch = j === 3 || j === 4
    const width = j === 0 || j === 7 ? 0.134 : arch ? 0.162 : 0.189
    body.box(0, arch ? 0.062 : 0.032, -0.167 + j * 0.06, width, 0.063, 0.046, seam, 0, true)
  }
  // Toe guard, heel plate, toe spring and adjustable instep straps.
  const cap = new T.SphereGeometry(1, 16, 8)
  cap.scale(0.114, 0.073, 0.107)
  body.part(cap, alloy, 0, 0.106, 0.188)
  cap.dispose()
  body.box(0, 0.067, 0.231, 0.178, 0.039, 0.109, graphite, 0, true)
  body.box(0, 0.111, -0.141, 0.192, 0.144, 0.126, graphite, 0, true)
  body.box(0, 0.105, -0.15, 0.196, 0.043, 0.122, orange, 0, true)
  for (const side of [-1, 1]) {
    body.beam([side * 0.089, 0.103, 0.209], [side * 0.092, 0.152, 0.008], 0.022, 0.038, orange)
    body.beam([side * 0.088, 0.15, 0.163], [side * 0.071, 0.298, 0.046], 0.031, 0.021, alloy)
    const anchor = (k: number): [number, number, number] => [side * 0.065, 0.179 + 0.026 * k, 0.163 - 0.023 * k]
    for (let j = 0; j < 4; j++) {
      const a = anchor(j),
        b = anchor(j + 1)
      body.box(...a, 0.027, 0.023, 0.033, orange)
      body.beam(a, [-b[0], b[1] + 0.023, b[2] + 0.029], 0.008, 0.009, graphite)
    }
    const pod = side * 0.123
    // Ankle axle, expansion chamber and exhaust nozzle.
    const hinge = new T.CylinderGeometry(0.073, 0.073, 0.072, 16)
    for (const [size, tint] of [
      [1, orange],
      [0.71, graphite],
      [0.59, mint],
      [0.39, enamel],
    ]) {
      hinge.scale(size, 1, size)
      const layer = tint === mint ? strip : body
      layer.part(hinge, tint, pod, 0.197, -0.011, [0, 0, Math.PI / 2])
      hinge.scale(1 / size, 1.08, 1 / size)
    }
    hinge.dispose()
    const chamber = new T.CylinderGeometry(0.051, 0.045, 0.294, 12)
    body.part(chamber, ivory, pod, 0.286, -0.103)
    chamber.scale(1.09, 0.079, 1.09)
    for (const y of [0.144, 0.2, 0.394, 0.43]) body.part(chamber, graphite, pod, y, -0.103)
    strip.part(chamber, mint, pod, 0.17, -0.103)
    chamber.dispose()
    const nozzle = new T.CylinderGeometry(0.034, 0.057, 0.068, 12)
    body.part(nozzle, enamel, pod, 0.102, -0.103)
    nozzle.dispose()
    body.beam([pod, 0.235, -0.005], [side * 0.112, 0.423, -0.032], 0.023, 0.054, alloy)
    body.beam([side * 0.092, 0.298, 0.009], [side * 0.096, 0.446, 0.011], 0.02, 0.073, ivory)
  }
  const collar = new T.CylinderGeometry(0.125, 0.117, 0.057, 16)
  collar.scale(1, 1, 1.08)
  body.part(collar, orange, 0, 0.449, -0.058)
  collar.scale(0.96, 0.81, 0.96)
  body.part(collar, graphite, 0, 0.497, -0.058)
  collar.dispose()
  body.box(0, 0.369, 0.05, 0.137, 0.163, 0.041, graphite, 0, true)
  body.box(0, 0.396, 0.071, 0.134, 0.088, 0.027, ivory, 0, true)
  body.box(0, 0.391, 0.087, 0.093, 0.044, 0.016, enamel)
  for (const side of [-1, 1]) strip.box(0.019 * side, 0.391, 0.097, 0.046, 0.012, 0.007, mint, -side * 0.47)
  for (const y of [0.31, 0.45]) {
    body.box(0, y, 0.062, 0.189, 0.041, 0.043, graphite, 0, true)
    body.box(-0.054, y, 0.089, 0.059, 0.028, 0.017, alloy)
    body.box(-0.054, y, 0.096, 0.03, 0.015, 0.012, seam)
  }
  const boot = new T.Group()
  boot.add(body.mesh(finish()), strip.mesh(lamps(1.92)))
  return boot
}

// An open rescue case. The padded insert and lid stay behind after equipping.
function kit(scene: T.Scene) {
  const shell = new Batch(),
    light = new Batch()
  const { x, y, z } = bootsPickup
  shell.box(0, 0.25, 0, 1.32, 0.48, 0.81, orange, 0, true)
  shell.box(0, 0.11, 0, 1.36, 0.14, 0.86, graphite)
  shell.box(0, 0.5, 0, 1.37, 0.07, 0.87, graphite)
  shell.box(0, 0.53, 0, 1.23, 0.036, 0.754, seam)
  shell.box(0, 0.95, -0.392, 1.37, 1.0, 0.159, orange, 0, true)
  shell.box(0, 0.943, -0.335, 1.265, 0.89, 0.11, graphite)
  shell.box(0, 0.867, -0.286, 1.17, 0.625, 0.041, seam)
  shell.box(0, 0.309, 0.435, 0.37, 0.116, 0.038, graphite)
  shell.box(0, 0.3, 0.469, 0.311, 0.041, 0.074, alloy)
  for (const s of [-1, 1]) {
    shell.box(s * 0.607, 0.259, 0, 0.119, 0.503, 0.863, enamel)
    shell.box(s * 0.633, 0.93, -0.374, 0.115, 1.018, 0.2, graphite)
    shell.box(s * 0.431, 0.406, 0.425, 0.101, 0.203, 0.038, graphite)
    shell.box(s * 0.431, 0.432, 0.45, 0.062, 0.058, 0.029, alloy)
    shell.box(s * 0.26, 0.557, 0.017, 0.411, 0.038, 0.658, graphite, 0, true)
    shell.box(s * 0.26, 0.569, 0.017, 0.33, 0.023, 0.563, seam)
    light.box(s * 0.624, 0.944, -0.268, 0.031, 0.738, 0.034, mint)
    light.box(s * 0.521, 0.526, 0, 0.032, 0.022, 0.79, mint)
    for (let i = 0; i < 5; i++) shell.box(s * (0.33 + 0.044 * i), 0.22, 0.412, 0.021, 0.069, 0.021, graphite, -0.35)
  }
  light.box(0, 0.46, 0.439, 0.509, 0.033, 0.017, ivory)
  const sign = plate(1.08, 0.226, '2단 점프 부츠', 'RESCUE   /   DOUBLE JUMP', '#89ffdf')
  sign.position.set(0, 1.286, -0.26)
  const chest = new T.Group()
  chest.position.set(x, y - 0.85, z)
  const led = light.mesh(lamps())
  chest.add(shell.mesh(finish()), sign, led)
  const pair = new T.Group()
  const left = rescueBoot()
  const right = left.clone()
  left.position.set(-0.245, 0.579, 0.025)
  left.rotation.y = -0.71
  right.position.set(0.245, 0.579, 0.025)
  right.rotation.y = 0.309
  pair.add(left, right)
  const practical = new T.PointLight(0xb9edff, 0.67, 1.36, 2)
  practical.position.set(0.05, 1.254, 0.472)
  chest.add(practical)
  chest.add(pair)
  scene.add(chest)
  return (m: Mission) => {
    pair.visible = !m.boots
    practical.intensity = m.boots ? 0 : 0.67
    led.material.color.setScalar(m.boots ? 0.12 : 1.6 + 0.4 * Math.sin(m.time * 4))
    sign.material.color.setScalar(m.boots ? 0.18 : 1)
  }
}

// Emergency release at the high end of the gangway. Put the button at exactly
// the mission's use point, with no lip or railing across the landing.
function release(scene: T.Scene, paint: T.Material) {
  const b = new Batch(),
    light = new Batch()
  const { x, y, z } = gateSwitch
  const deck = roadSteps[roadSteps.length - 1][3]
  const h = y - deck
  b.box(0, 0.068, 0, 0.65, 0.136, 0.59, graphite, 0, true)
  b.box(0, h / 2, 0, 0.29, h, 0.315, enamel)
  b.box(0, h / 2, 0.167, 0.159, h, 0.021, orange)
  b.box(0, h, 0, 0.761, 0.759, 0.348, graphite, 0, true)
  b.box(0, h, -0.027, 0.81, 0.701, 0.327, orange, 0, true)
  b.box(0, h - 0.03, 0.174, 0.65, 0.586, 0.043, enamel)
  b.box(0, h + 0.374, 0.039, 0.859, 0.076, 0.496, alloy)
  for (const s of [-1, 1]) {
    light.box(0.283 * s, h - 0.113, 0.201, 0.034, 0.285, 0.01, mint)
    for (let i = 0; i < 4; i++) b.box(0.206 * s, h - 0.23 + i * 0.051, 0.201, 0.067, 0.019, 0.021, seam)
  }
  const ring = new T.CylinderGeometry(0.156, 0.156, 0.052, 18)
  b.part(ring, graphite, 0, h - 0.105, 0.22, [Math.PI / 2, 0, 0])
  ring.scale(0.8, 1.36, 0.8)
  b.part(ring, alloy, 0, h - 0.105, 0.229, [Math.PI / 2, 0, 0])
  ring.scale(0.81, 0.92, 0.81)
  light.part(ring, mint, 0, h - 0.105, 0.254, [Math.PI / 2, 0, 0])
  ring.dispose()
  const panel = plate(0.602, 0.16, '비상 개방', 'EMERGENCY RELEASE', '#98ffdc')
  panel.position.set(0, h + 0.159, 0.207)
  const station = new T.Group()
  const bulb = light.mesh(lamps())
  station.add(b.mesh(paint), bulb, panel)
  station.position.set(x, deck, z - 0.25)
  scene.add(station)
  return (m: Mission) => {
    bulb.material.color.setScalar(m.gateOpen ? 0.16 : 1.73 + 0.68 * Math.sin(m.time * 5))
    panel.material.color.setScalar(m.gateOpen ? 0.21 : 1)
  }
}

// A telescopic flood barrier across the whole carriageway. Each rib and its
// lights share one transform so its underside cannot hover above the asphalt.
function barrier(scene: T.Scene, paint: T.Material) {
  const b = new Batch(),
    light = new Batch()
  const height = 5.5
  b.box(0, height * 0.5, 0, 28, height, 0.31, graphite)
  for (let j = -7; j < 7; j++) {
    const x = j * 2 + 1
    b.box(x, height * 0.5, 0, 1.92, height - 0.1, 0.372, enamel)
    for (const shift of [-0.77, 0.77]) {
      b.box(x + shift, height * 0.5, 0, 0.086, height - 0.22, 0.418, graphite)
      for (const y of [0.78, 2.1, 4.62]) b.box(x + shift, y, 0, 0.044, 0.046, 0.435, alloy)
    }
    b.box(x, 0.415, 0, 1.858, 0.43, 0.388, orange)
    for (let i = -2; i <= 2; i++) b.box(x + i * 0.36, 0.415, 0, 0.197, 0.514, 0.401, graphite, 0.58)
    b.box(x, height * 0.5 + 0.11, 0, 1.312, height - 2, 0.388, graphite)
    for (let k = 0; k < 10; k++) b.box(x, 1.34 + k * 0.332, 0, 1.214, 0.224, 0.416, 0x344553)
    for (const y of [0.113, 1, 4.78, 5.278]) b.box(x, y, 0, 1.993, 0.112, 0.479, 0x657482)
    b.box(x, height - 0.492, 0, 1.135, 0.303, 0.443, graphite)
    light.box(x, height - 0.49, 0, 0.862, 0.105, 0.456, 0xff391c)
    if (Math.abs(x) < 3) continue
    // Warning lamps inset in a deep armoured frame.
    b.box(x, 2.88, 0, 1.315, 1.25, 0.445, seam)
    for (const sign of [-1, 1]) light.box(x, 2.88, 0, 0.112, 1.22, 0.46, 0xff4424, (sign * Math.PI) / 4)
  }
  b.box(0, 2.88, 0, 7.94, 2.02, 0.475, graphite)
  for (const y of [1.85, 3.91]) {
    b.box(0, y, 0, 7.97, 0.086, 0.504, alloy)
    light.box(0, y, 0, 7.73, 0.053, 0.512, 0xff5724)
  }
  const sign = plate(7.44, 1.749, '차 량 통 제', 'STOP    /    EMERGENCY ACCESS', '#ffad54')
  sign.position.set(0, 2.88, 0.254)
  const gate = new T.Group()
  gate.position.z = gateZ
  const lampsMesh = light.mesh(lamps())
  gate.add(b.mesh(paint), lampsMesh, sign)
  scene.add(gate)
  let openedAt: number | undefined
  return (m: Mission) => {
    if (m.gateOpen) openedAt ??= m.time
    else openedAt = undefined
    const t = openedAt === undefined ? 0 : clamp((m.time - openedAt) / 0.85)
    gate.visible = t < 1
    gate.position.y = -(height + 0.11) * t * t * (3 - 2 * t)
    lampsMesh.material.color.setScalar(0.88 + 1.18 * Math.max(0, Math.sin(m.time * 5)))
  }
}

// The twin arrows identify a double jump from the street, from above and
// from the previous landing. All walkable steel stays below the physics top.
function landing(steps: number[][], index: number, material: T.Material) {
  const [x, z, w, h, d] = steps[index]
  const a = w / 2,
    b = d / 2
  const damaged = steps === bridgeSteps
  const frame = new Batch(),
    route = new Batch()
  const tint = damaged ? 0x37626a : 0x475561
  const last = index === steps.length - 1
  const signal = last ? ivory : mint
  const rand = sequence(112 + index)
  // Compression feet and cross-braces. Twisted flanges buckle into the
  // asphalt under the collapsed bridge, leaving the decking itself intact.
  frame.box(0, (h - 0.32) / 2, 0, w - 0.783, h - 0.34, d - 0.798, seam)
  frame.box(0, 0.102, 0, w - 0.14, 0.21, d - 0.11, graphite)
  frame.box(0, h - 0.292, 0, w - 0.119, 0.442, d - 0.114, graphite)
  frame.box(0, h - 0.062, 0, w, 0.123, d, enamel)
  for (const side of [-1, 1]) {
    const px = side * (a - 0.173),
      pz = side * (b - 0.171)
    const lean = damaged ? 0.34 + 0.51 * rand() : 0
    for (const sign of [-1, 1]) {
      const sz = sign * (b - 0.171)
      frame.beam([px - side * lean, 0.06, sz - sign * lean * 0.71], [px, h - 0.08, sz], 0.215, 0.216, tint)
      frame.box(px, 0.206, sz, 0.319, 0.35, 0.331, enamel)
      frame.box(px, h - 0.38, sz, 0.323, 0.55, 0.329, orange)
      frame.box(px, h - 0.37, sz, 0.342, 0.268, 0.339, enamel)
      frame.box(px, h - 0.375, sz, 0.358, 0.087, 0.354, alloy)
      frame.box(px, h - 0.09, sz, 0.355, 0.156, 0.357, orange)
    }
    const bays = damaged ? index + 2 : index + 1
    for (let j = 0; j < bays; j++) {
      const y = (j * (h - 0.43)) / bays
      const hi = ((j + 1) * (h - 0.43)) / bays
      const dx = (j % 2 ? -1 : 1) * (a - 0.244)
      const dz = (j % 2 ? -1 : 1) * (b - 0.244)
      frame.beam([-dx, y + 0.09, pz], [dx, hi, pz], 0.125, 0.143, tint)
      frame.beam([px, y + 0.09, dz], [px, hi, -dz], 0.143, 0.125, tint)
      frame.box(0, hi, pz, w - 0.36, 0.093, 0.164, enamel, lean * (rand() - 0.5) * 0.32)
      frame.box(px, hi, 0, 0.163, 0.093, d - 0.36, enamel)
      if (!damaged) continue
      frame.beam([dx, y, side * (b - 0.57)], [-dx, hi, side * (b - 0.38)], 0.17, 0.157, alloy)
      frame.beam([side * (a - 0.49), y, -dz], [side * (a - 0.38), hi, dz], 0.16, 0.124, alloy)
    }
    // On the bridge a split casing exposes a torn steel cable and a bent
    // diagonal stiffener. Keep the stubs inside the new collision footprint.
    if (damaged) {
      const bend = side * (a * 0.46)
      const low = 0.18 + 0.12 * rand()
      const high = h - 0.55
      const front = side * (b - 0.076)
      frame.beam([px, low, front], [bend, 0.38, front], 0.165, 0.121, tint)
      frame.beam([bend, 0.38, front], [-px, high, front], 0.171, 0.113, tint)
      for (const offset of [0, 0.039]) {
        const line = front + side * offset
        frame.beam([-px, high, line], [0.38, high * 0.54, line], 0.025, 0.019, alloy)
        frame.beam([0.38, high * 0.54, line], [0.56 + offset, 0.24, line], 0.022, 0.021, alloy)
      }
      for (let j = 0; j < 7; j++) {
        const height = 0.22 + 0.28 * rand()
        frame.box(
          w * 0.86 * (rand() - 0.5),
          height * 0.5,
          front,
          0.11 + 0.32 * rand(),
          height,
          0.125,
          j % 3 ? enamel : alloy,
          0.66 * side * rand(),
        )
      }
    }
    // Flanged edge channels.
    frame.box(0, h - 0.348, side * (b - 0.036), w - 0.55, 0.213, 0.064, orange)
    frame.box(side * (a - 0.036), h - 0.348, 0, 0.064, 0.213, d - 0.55, orange)
    frame.box(0, h - 0.554, side * (b - 0.083), w - 0.24, 0.048, 0.171, alloy)
    frame.box(side * (a - 0.083), h - 0.554, 0, 0.171, 0.048, d - 0.24, alloy)
    for (let j = 0; j < 4; j++) {
      frame.box(side * (a - 0.44 - j * 0.206), h - 0.349, b - 0.027, 0.099, 0.218, 0.056, graphite, 0.47 * side)
      frame.box(side * (a - 0.44 - j * 0.206), h - 0.349, -b + 0.027, 0.099, 0.218, 0.056, graphite, 0.47 * side)
    }
    // Hazard edging along the landing perimeter.
    frame.box(side * (a - 0.14), h - 0.008, 0, 0.184, 0.018, d - 0.066, orange)
    frame.box(0, h - 0.008, side * (b - 0.14), w - 0.47, 0.018, 0.184, orange)
    route.box(side * (a - 0.286), h - 0.008, 0, 0.043, 0.021, d - 0.52, signal)
    route.box(0, h - 0.008, side * (b - 0.287), w - 0.53, 0.021, 0.043, signal)
    route.box(side * (a - 0.009), h - 0.094, 0, 0.033, 0.052, d - 0.66, signal)
    route.box(0, h - 0.094, side * (b - 0.01), w - 0.66, 0.052, 0.033, signal)
    // Stepped double chevron in a recessed sign on both approaches.
    frame.box(0, h - 0.434, side * (b - 0.035), 0.97, 0.645, 0.083, graphite)
    frame.box(side * (a - 0.036), h - 0.434, 0, 0.081, 0.645, 0.988, graphite)
    for (const sign of [-1, 1]) {
      for (const inset of [0.259, 0.502]) {
        const y = h - inset
        route.beam([0.344 * sign, y - 0.186, side * (b + 0.021)], [0, y, side * (b + 0.021)], 0.083, 0.017, signal)
        route.beam([side * (a + 0.022), y - 0.186, 0.344 * sign], [side * (a + 0.022), y, 0], 0.083, 0.035, signal)
      }
    }
  }
  // Slatted deck plate with a bearing painted toward the next landing.
  for (let j = 0; j < 18; j++) {
    const px = (j / 17 - 0.5) * (w - 0.75)
    frame.box(px, h - 0.011, 0, 0.014, 0.025, d - 0.75, graphite)
    for (const sign of [-1, 1]) frame.box(px + 0.041, h - 0.006, sign * (b - 0.39), 0.031, 0.019, 0.032, alloy)
  }
  const [nx, nz] = steps[index + 1] ?? [x, z - 1]
  const yaw = Math.atan2(nx - x, z - nz)
  for (const side of [-1, 1]) {
    if (last && damaged) {
      for (const sign of [-1, 1]) {
        route.box(0.67 * side, h + 0.002, 0.85 * sign, 0.422, 0.007, 0.084, signal)
        route.box(0.842 * side, h + 0.002, 0.67 * sign, 0.084, 0.007, 0.422, signal)
      }
    } else if (!last) {
      for (const offset of [-0.56, 0.08]) {
        const strip = new T.BoxGeometry(0.974, 0.008, 0.17)
        strip
          .rotateY(-0.53 * side)
          .translate(0.4 * side, h + 0.006, offset + 0.24)
          .rotateY(-yaw)
        route.part(strip, signal, 0, 0, 0)
        strip.dispose()
      }
    }
  }
  const mark = route.mesh(lamps())
  const group = new T.Group()
  group.add(frame.mesh(material), mark)
  group.position.set(x, 0, z)
  return { group, mark }
}

// The next ledge pulses more strongly than the rest. Keep its floor arrows
// readable while the player stands on the previous ledge.
function guide(m: Mission, index: number) {
  const pulse = Math.max(0, Math.sin(m.time * 4 - index * 1.28))
  const current = m.stepIndex
  if (index === current + 1) return 1.36 + 1.14 * pulse
  if (index === current) return 0.95
  return index < current ? 0.27 : 0.61 + 0.29 * pulse
}

export function rescueWalkway(scene: T.Scene, noise: T.Texture) {
  const material = steel(noise)
  const pickup = kit(scene)
  const panel = release(scene, material)
  const gate = barrier(scene, material)
  const lights = roadSteps.map((_, i) => {
    const { group, mark } = landing(roadSteps, i, material)
    scene.add(group)
    return mark
  })
  return (m: Mission) => {
    pickup(m)
    panel(m)
    gate(m)
    for (const [i, light] of lights.entries()) {
      light.material.color.setScalar(m.gateOpen ? 0.09 : !m.boots ? 0.37 : guide(m, i))
    }
  }
}

// Before the strike the inspection platforms hang below the bridge's right
// chord. Release in sequence, then settle flat on the same tick as collision.
export function fallingWalkway(scene: T.Scene, weather: T.Texture) {
  const material = steel(weather)
  const rand = sequence(5038)
  const pieces = bridgeSteps.map(([x, z, w, h], i) => {
    const { group, mark } = landing(bridgeSteps, i, material)
    const sparks = shrapnel(w, rand)
    const dust = plume(weather, w)
    dust.scale.set(0.87, 0.46, 0.83)
    dust.position.set(x, 0, z)
    const origin = new T.Vector3(0, 0.25, 0)
    sparks.root.position.set(x, 0, z)
    scene.add(group, sparks.root, dust)
    const top = 1.16 + 17.9 * (1 - (z / 48) ** 2)
    return (m: Mission) => {
      const age = m.collapseAge - stepImpacts[i]
      const t = clamp(1 + age / 0.93)
      const roll = Math.sin(Math.PI * t)
      const rebound = age >= 0 ? 0.22 * Math.abs(Math.sin(16 * age)) * Math.exp(-7 * age) : 0
      const drop = (top - h) * (1 - t) + 4 * t * (1 - t)
      group.position.set(x + (8.65 - x) * (1 - t), drop + rebound, z + 0.52 * roll)
      group.rotation.set(0.46 * roll - 0.27 * rebound, -0.31 * roll, (i % 2 ? -1 : 1) * (0.41 * roll + 0.26 * rebound))
      mark.visible = age >= 0
      mark.material.color.setScalar(!m.boss ? 0.14 : guide(m, i))
      sparks.update(age >= 0 ? age : -1, origin)
      dust.visible = age >= 0 && age < 2.5
      dust.position.y = -3.3 * Math.max(0, age - 1.2) ** 2
      dust.material.uniforms.age.value = age
    }
  })
  return (m: Mission) => {
    for (const update of pieces) update(m)
  }
}
