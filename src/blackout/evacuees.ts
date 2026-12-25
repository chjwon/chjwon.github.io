import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Batch } from './bridge-mesh'
import { evacuationRoute, distance, type Mission } from './mission'

// Metres, +Z forward. Rigid clothing panels are batched into a single skinned
// mesh per pedestrian, with overlapping soft seams at elbows and knees.
const boot = 0x23232b,
  webbing = 0x252f34,
  hiVis = 0xe2e6cd
const people = [
  { coat: 0xd45525, cuffs: 0x2f3542, pants: 0x27323d, skin: 0xb47957, hair: 0x242328, scale: 1 },
  { coat: 0x8a4954, cuffs: 0x603740, pants: 0x353341, skin: 0xc48c6a, hair: 0xb4aca2, scale: 0.89 },
  { coat: 0x36546b, cuffs: 0x243445, pants: 0x5d594d, skin: 0xc58b70, hair: 0x2e2621, scale: 0.97 },
]
type Section = [y: number, halfWidth: number, halfDepth: number, offset?: number]

class Cloth extends Batch {
  oval(x: number, y: number, z: number, w: number, h: number, d: number, color: number) {
    this.part(new T.SphereGeometry(1, 12, 8).scale(w, h, d), color, x, y, z)
  }
  // Rings from the shoulders to the waist, or down a gradually tapering sleeve.
  shape(color: number, rows: Section[]) {
    const skin = new T.CylinderGeometry(1, 1, 1, 14, rows.length - 1)
    const p = skin.attributes.position
    for (let i = 0; i < p.count; i++) {
      const row = rows[Math.round((0.5 - p.getY(i)) * (rows.length - 1))]
      p.setXYZ(i, p.getX(i) * row[1], row[0], p.getZ(i) * row[2] + (row[3] ?? 0))
    }
    skin.computeVertexNormals()
    this.part(skin, color, 0, 0, 0)
  }
}

const stationStaff = [
  { coat: 0x2b6183, cuffs: 0x162b3a, pants: 0x273745, skin: 0xc2886a, hair: 0x201d21, scale: 0.94 },
  { coat: 0xe9c839, cuffs: 0x263948, pants: 0x213649, skin: 0xb47d58, hair: 0x3b3936, scale: 1.03 },
  { coat: 0xad5538, cuffs: 0x28313a, pants: 0x3d4956, skin: 0xb77e5c, hair: 0x272328, scale: 0.98 },
]

export function walker(index: number, staff = false) {
  const { coat, cuffs, pants, skin, hair, scale } = (staff ? stationStaff : people)[index]
  const medic = staff || index === 0,
    elder = !staff && index === 1
  const bones: T.Bone[] = []
  const chunks: T.BufferGeometry[] = []
  function joint(parent: T.Bone | null, x: number, y: number, z: number, model: (mesh: Cloth) => void) {
    const bone = new T.Bone()
    bone.position.set(x, y, z)
    parent?.add(bone)
    bone.updateWorldMatrix(true, false)
    const surface = new Cloth()
    model(surface)
    const shape = surface.geometry().applyMatrix4(bone.matrixWorld)
    const n = shape.attributes.position.count
    const weights = new Float32Array(n * 4)
    const joints = new Uint16Array(n * 4)
    for (let i = 0; i < n; i++) {
      joints[i * 4] = bones.length
      weights[i * 4] = 1
    }
    shape.setAttribute('skinIndex', new T.BufferAttribute(joints, 4))
    shape.setAttribute('skinWeight', new T.BufferAttribute(weights, 4))
    bones.push(bone)
    chunks.push(shape)
    return bone
  }
  const hips = joint(null, 0, 0.89, 0, (b) => {
    b.oval(0, 0.012, -0.019, 0.171, 0.122, 0.123, pants)
    b.shape(webbing, [
      [0.093, 0.169, 0.124],
      [0.039, 0.173, 0.127],
    ])
  })
  const body = joint(hips, 0, 0.06, 0, (b) => {
    b.shape(coat, [
      [0.532, 0.123, 0.078],
      [0.474, 0.219, 0.119],
      [0.416, 0.223, 0.133],
      [0.308, 0.198, 0.146],
      [0.123, 0.163, 0.13],
      [0.055, 0.177, 0.144],
      [-0.032, 0.18, 0.129],
    ])
    b.shape(cuffs, [
      [0.004, 0.18, 0.14],
      [-0.046, 0.179, 0.132],
    ])
    b.shape(skin, [
      [0.636, 0.074, 0.072, 0.018],
      [0.474, 0.079, 0.073],
    ])
    b.box(0, 0.264, 0.14, 0.011, 0.44, 0.011, cuffs)
    for (const side of [-1, 1]) {
      b.box(side * 0.104, 0.145, 0.109, 0.024, 0.125, 0.037, cuffs, side * -0.42, true)
      b.box(side * 0.109, 0.338, 0.124, 0.088, 0.066, 0.023, coat, 0, true)
      if (!elder) {
        b.box(side * 0.142, 0.412, 0.089, 0.05, 0.24, 0.057, webbing, -side * 0.1, true)
        b.box(side * 0.15, 0.487, -0.01, 0.055, 0.043, 0.203, webbing, 0, true)
      }
    }
    if (staff) {
      b.shape(hiVis, [
        [0.24, 0.207, 0.155],
        [0.188, 0.2, 0.15],
      ])
      for (const side of [-1, 1]) b.box(side * 0.14, 0.373, 0.119, 0.029, 0.229, 0.045, hiVis, -side * 0.08)
      b.box(-0.086, 0.343, 0.137, 0.074, 0.111, 0.018, 0xe8e9dc)
      b.box(-0.086, 0.374, 0.15, 0.072, 0.017, 0.01, 0x206e91)
      b.box(0.075, 0.402, 0.134, 0.064, 0.115, 0.038, webbing, 0, true)
      b.box(0.086, 0.496, 0.134, 0.008, 0.09, 0.012, webbing)
    } else if (medic) {
      b.shape(hiVis, [
        [0.243, 0.203, 0.149],
        [0.205, 0.192, 0.149],
      ])
      b.box(0, 0.28, -0.17, 0.343, 0.408, 0.211, webbing, 0, true)
      b.box(0, 0.31, -0.236, 0.309, 0.316, 0.112, 0x963e27, 0, true)
      b.box(0, 0.356, -0.296, 0.137, 0.044, 0.012, hiVis)
      b.box(0, 0.356, -0.296, 0.044, 0.137, 0.012, hiVis)
      b.box(0, 0.152, -0.245, 0.313, 0.139, 0.131, 0xb24527, 0, true)
      b.box(0, 0.152, -0.313, 0.292, 0.027, 0.012, hiVis)
      b.box(-0.143, 0.399, 0.14, 0.061, 0.111, 0.041, webbing, 0, true)
      b.box(-0.163, 0.474, 0.139, 0.008, 0.083, 0.012, webbing, -0.12)
    } else if (elder) {
      // Quilted coat, soft wool scarf and leather cross-body bag.
      for (let k = 0; k < 4; k++) {
        const y = 0.101 + 0.079 * k
        b.shape(coat, [
          [y + 0.07, 0.177 + 0.009 * k, 0.128],
          [y + 0.032, 0.189 + 0.009 * k, 0.157],
          [y, 0.178 + 0.009 * k, 0.132],
        ])
      }
      b.oval(0, 0.522, 0.009, 0.156, 0.067, 0.123, 0xc9ad8d)
      b.box(-0.06, 0.379, 0.13, 0.088, 0.227, 0.049, 0xc9ad8d, -0.19, true)
      b.box(0.023, 0.257, 0.156, 0.033, 0.611, 0.02, 0x49352e, -0.55)
      b.box(0.023, 0.257, -0.139, 0.033, 0.59, 0.02, 0x49352e, -0.55)
      b.box(-0.145, 0.004, 0.106, 0.209, 0.173, 0.128, 0x744633, -0.121, true)
      b.box(-0.14, 0.027, 0.17, 0.193, 0.072, 0.016, 0x553527, -0.121, true)
      b.box(-0.145, 0.002, 0.181, 0.029, 0.026, 0.009, 0xa98650)
    } else {
      b.oval(0, 0.5, -0.029, 0.188, 0.092, 0.163, 0x27384c)
      b.oval(0, 0.44, -0.146, 0.167, 0.124, 0.117, 0x27384c)
      b.box(0, 0.252, -0.186, 0.307, 0.33, 0.184, 0x775226, 0, true)
      b.box(0, 0.249, -0.247, 0.286, 0.285, 0.119, 0xc28739, 0, true)
      b.box(0, 0.185, -0.291, 0.252, 0.133, 0.101, 0xa66a2f, 0, true)
      b.box(0, 0.24, -0.343, 0.222, 0.012, 0.012, webbing)
      for (const side of [-1, 1]) b.box(0.098 * side, 0.341, -0.313, 0.027, 0.058, 0.02, webbing, 0, true)
    }
  })
  const head = joint(body, 0, 0.561, 0.025, (b) => {
    b.shape(skin, [
      [0.248, 0.051, 0.062],
      [0.203, 0.098, 0.099],
      [0.144, 0.102, 0.106, 0.004],
      [0.093, 0.091, 0.095, 0.015],
      [0.034, 0.07, 0.077, 0.033],
      [0.015, 0.039, 0.045, 0.058],
    ])
    b.oval(0, 0.19, -0.025, 0.112, 0.103, 0.112, hair)
    b.oval(0, 0.131, -0.055, 0.103, 0.109, 0.068, hair)
    for (const side of [-1, 1]) {
      b.oval(0.099 * side, 0.106, 0.002, 0.016, 0.029, 0.017, skin)
      b.oval(0.091 * side, 0.167, 0.029, 0.019, 0.059, 0.035, hair)
      b.oval(0.04 * side, 0.125, 0.101, 0.016, 0.005, 0.006, 0x312421)
      b.box(0.04 * side, 0.145, 0.101, 0.045, 0.007, 0.01, 0x41322d, side * 0.086)
    }
    b.oval(0, 0.107, 0.108, 0.014, 0.026, 0.016, skin)
    if (elder) {
      b.oval(0, 0.165, -0.122, 0.062, 0.059, 0.057, hair)
      b.box(0, 0.062, 0.108, 0.038, 0.005, 0.008, 0x905745)
      for (const side of [-1, 1]) {
        b.part(new T.TorusGeometry(0.029, 0.003, 5, 14), 0x655241, 0.039 * side, 0.117, 0.116)
        b.box(0.086 * side, 0.125, 0.063, 0.005, 0.006, 0.116, 0x655241, -0.05)
      }
      b.box(0, 0.12, 0.116, 0.022, 0.005, 0.006, 0x655241)
    } else {
      b.shape(0xc2d6d3, [
        [0.112, 0.099, 0.061, 0.064],
        [0.067, 0.085, 0.071, 0.063],
        [0.014, 0.049, 0.051, 0.062],
      ])
      if (staff && index === 0) {
        b.oval(0, 0.217, -0.01, 0.119, 0.081, 0.13, cuffs)
        b.oval(0, 0.178, 0.1, 0.123, 0.013, 0.102, cuffs)
        b.box(0, 0.211, 0.121, 0.049, 0.028, 0.008, hiVis)
      } else if (medic) {
        b.oval(0, 0.194, 0, 0.126, 0.115, 0.136, hiVis)
        b.oval(0, 0.19, 0.011, 0.136, 0.019, 0.159, hiVis)
        b.box(0, 0.22, 0.132, 0.081, 0.047, 0.029, webbing, 0, true)
        b.box(0, 0.22, 0.148, 0.057, 0.023, 0.006, hiVis)
      } else {
        b.oval(0, 0.213, -0.012, 0.117, 0.107, 0.129, 0x906e3e)
        b.shape(0xc58a40, [
          [0.219, 0.119, 0.126, -0.008],
          [0.171, 0.118, 0.125, -0.011],
        ])
      }
    }
  })
  const limbs = [-1, 1].map((side) => {
    const thigh = joint(hips, 0.097 * side, 0, 0, (b) => {
      b.shape(pants, [
        [0.055, 0.076, 0.088],
        [-0.09, 0.093, 0.113],
        [-0.296, 0.078, 0.081],
        [-0.428, 0.071, 0.076],
      ])
      if (medic) b.box(side * 0.077, -0.21, -0.007, 0.037, 0.146, 0.124, 0x21303c, 0, true)
    })
    const shin = joint(thigh, 0, -0.424, 0, (b) => {
      b.oval(0, 0.003, 0.007, 0.072, 0.075, 0.073, pants)
      b.shape(pants, [
        [0, 0.073, 0.079],
        [-0.117, 0.074, 0.083, -0.012],
        [-0.344, 0.062, 0.068],
        [-0.405, 0.066, 0.071],
      ])
      if (medic)
        b.shape(hiVis, [
          [-0.271, 0.068, 0.078],
          [-0.298, 0.068, 0.077],
        ])
    })
    const foot = joint(shin, 0, -0.412, 0, (b) => {
      b.box(0, -0.038, 0.054, 0.127, 0.081, 0.251, boot, 0, true)
      b.box(0, -0.081, 0.054, 0.129, 0.026, 0.255, index === 2 ? 0xcdc2aa : 0x15161a, 0, true)
      b.oval(0, -0.014, 0.017, 0.062, 0.066, 0.093, boot)
    })
    const arm = joint(body, 0.203 * side, 0.435, 0, (b) => {
      b.oval(0, -0.021, 0, 0.074, 0.089, 0.086, coat)
      b.shape(coat, [
        [0, 0.072, 0.081],
        [-0.092, 0.077, 0.082],
        [-0.23, 0.063, 0.065],
        [-0.302, 0.058, 0.061],
      ])
      if (medic)
        b.shape(hiVis, [
          [-0.116, 0.077, 0.084],
          [-0.155, 0.075, 0.081],
        ])
    })
    const forearm = joint(arm, 0, -0.301, 0, (b) => {
      b.oval(0, 0, 0, 0.061, 0.06, 0.062, coat)
      b.shape(coat, [
        [0, 0.059, 0.064],
        [-0.075, 0.062, 0.069],
        [-0.237, 0.047, 0.049],
      ])
      b.shape(cuffs, [
        [-0.211, 0.053, 0.055],
        [-0.253, 0.045, 0.048],
      ])
      b.oval(0, -0.3, 0.013, 0.04, 0.078, 0.048, medic ? webbing : skin)
      b.oval(-side * 0.026, -0.285, 0.046, 0.018, 0.043, 0.014, medic ? webbing : skin)
      if (elder && side === 1) {
        // The folded umbrella follows the father's right wrist.
        const yellow = 0xfab925
        b.part(new T.CylinderGeometry(0.054, 0.013, 0.52, 10), yellow, 0, -0.64, 0.01)
        b.part(new T.CylinderGeometry(0.048, 0.048, 0.034, 10), 0x9b581c, 0, -0.526, 0.01)
        b.part(new T.CylinderGeometry(0.012, 0.012, 0.18, 9), 0x483926, 0, -0.32, 0.01)
        b.part(new T.CylinderGeometry(0.009, 0.009, 0.057, 9), webbing, 0, -0.926, 0.01)
        b.part(new T.TorusGeometry(0.036, 0.012, 6, 12, Math.PI), 0x774524, 0.036, -0.235, 0.01)
      }
    })
    return { side, thigh, shin, foot, arm, forearm }
  })
  const geometry = mergeGeometries(chunks)
  const skeleton = new T.Skeleton(bones)
  geometry.addEventListener('dispose', () => skeleton.dispose())
  const cloth = new T.MeshPhongMaterial({ vertexColors: true, shininess: 9, specular: 0x121415 })
  const mesh = new T.SkinnedMesh(geometry, cloth)
  mesh.add(hips)
  mesh.bind(skeleton)
  mesh.scale.setScalar(scale)
  mesh.frustumCulled = false
  let walking = 0
  function pose(travel: number, moving: boolean, dt: number, time: number, flinch = 0) {
    walking = T.MathUtils.damp(walking, moving ? 1 : 0, 12, dt)
    const stride = (staff ? 1.72 : 1.24) * scale
    const cycle = travel / stride
    const beat = cycle * 2 * Math.PI
    const breath = Math.sin(time * 2 + index) * 0.006
    hips.position.y = 0.887 + (0.019 * Math.cos(2 * beat) - 0.008) * walking
    hips.position.x = 0.026 * Math.sin(beat) * walking
    body.rotation.set(
      (elder ? 0.231 : 0.102) + breath + 0.05 * walking,
      0.115 * walking * Math.cos(beat),
      -0.031 * walking * Math.sin(beat),
    )
    head.rotation.set(
      -0.05 - breath,
      0.142 * Math.sin(1.73 * time + index) + (1 - walking) * (staff ? (1 - index) * 0.41 : medic ? 0.823 : -0.49),
      0,
    )
    const brace = staff && !travel ? 1 - walking : 0
    if (staff) {
      const duck = brace * ((index === 2 ? 0.19 : 0.028) + 0.16 * flinch)
      hips.position.y -= duck
      body.rotation.x += 1.31 * duck + 0.21 * walking
      head.rotation.x += duck + 0.08 * brace - 0.18 * walking
    }
    for (const { side, thigh, shin, foot, arm, forearm } of limbs) {
      // The loaded foot stays planted for half a cycle. Move the other
      // through a bent-knee swing and level its sole again before contact.
      const u = ((cycle + (side > 0 ? 0.5 : 0)) % 1) * 2
      const step = u < 1 ? 1 - 2 * u : -Math.cos((u - 1) * Math.PI)
      const lift = u < 1 ? 0 : Math.sin((u - 1) * Math.PI) ** 2 * walking
      const reach = step * ((stride * 0.25) / scale) * walking + side * 0.047 * (1 - walking)
      const drop = hips.position.y - 0.094 - lift * 0.13
      const knee = Math.acos(
        T.MathUtils.clamp((drop * drop + reach * reach - 0.424 ** 2 - 0.412 ** 2) / (2 * 0.424 * 0.412), -1, 1),
      )
      thigh.rotation.x = -Math.atan2(reach, drop) - Math.atan2(0.412 * Math.sin(knee), 0.424 + 0.412 * Math.cos(knee))
      shin.rotation.x = knee
      foot.rotation.x = -(thigh.rotation.x + knee) + 0.2 * lift
      arm.rotation.set(0.08 + 0.34 * walking * step, 0, side * (elder ? 0.21 : 0.14))
      forearm.rotation.x = elder && side === -1 ? -1.19 : -0.45 - 0.135 * walking * (1 - step)
      if (staff) {
        // One worker surrenders, one reaches for the radio, one shields
        // their head. Blend into the arm swing as the crew breaks cover.
        const radio = index === 1
        arm.rotation.x += 0.22 * walking * step - (radio && side > 0 ? 0.44 : 0.16) * brace
        arm.rotation.z += side * brace * (radio ? 0.04 : 1.42)
        forearm.rotation.x += (radio ? (side > 0 ? -1.94 : 0.27) : 0.22) * brace - 0.81 * walking
        forearm.rotation.z = side * brace * (radio ? -0.42 : index === 2 ? 2.38 : 1.52)
      }
    }
  }
  return { mesh, pose }
}

const lengths = [0]
for (let i = 1; i < evacuationRoute.length; i++)
  lengths.push(lengths[i - 1] + distance(evacuationRoute[i - 1], evacuationRoute[i]))

export function createEvacuees(scene: T.Scene) {
  const party = people.map((_, i) => walker(i))
  // A soft footprint underneath each walker keeps them anchored to the
  // reflective mall floor without rendering another shadow map.
  const tex = document.createElement('canvas')
  tex.width = tex.height = 64
  const c = tex.getContext('2d')!
  const grad = c.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, '#000b')
  grad.addColorStop(1, 'transparent')
  c.fillStyle = grad
  c.fillRect(0, 0, 64, 64)
  const shade = new T.MeshBasicMaterial({ map: new T.CanvasTexture(tex), transparent: true, depthWrite: false })
  const base = new T.PlaneGeometry(1.15, 1.24).rotateX(-Math.PI / 2)
  const partyGroup = new T.Group()
  partyGroup.visible = false
  const shadows = party.map(({ mesh }) => {
    const disc = new T.Mesh(base, shade)
    partyGroup.add(disc, mesh)
    return disc
  })
  scene.add(partyGroup)
  return (m: Mission, dt: number) => {
    const entering = !partyGroup.visible
    partyGroup.visible = m.rescued
    if (!m.rescued) return
    party.forEach(({ mesh, pose }, i) => {
      const travel = m.evacDistance - i * 1.08
      const appeared = entering || !mesh.visible
      const visible = travel >= 0
      mesh.visible = shadows[i].visible = visible
      if (!visible) return
      let k = 1
      while (k < lengths.length - 1 && lengths[k] < travel) k++
      const a = evacuationRoute[k - 1],
        b = evacuationRoute[k]
      const t = T.MathUtils.clamp((travel - lengths[k - 1]) / (lengths[k] - lengths[k - 1]), 0, 1)
      const x = i === 0 ? m.evacPosition.x : T.MathUtils.lerp(a.x, b.x, t)
      const z = i === 0 ? m.evacPosition.z : T.MathUtils.lerp(a.z, b.z, t)
      mesh.position.set(x, 0, z)
      shadows[i].position.set(x, 0.008, z)
      const target = Math.atan2(b.x - a.x, b.z - a.z)
      const delta = target - mesh.rotation.y
      mesh.rotation.y += Math.atan2(Math.sin(delta), Math.cos(delta)) * (appeared ? 1 : 1 - Math.exp(-dt * 9))
      pose(travel, m.evacMoving, dt, m.time)
    })
  }
}
