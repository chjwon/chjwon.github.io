import { equipResponders, nearFade, poseResponder } from './responder'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Batch } from './bridge-mesh'
import type { Mission } from './mission'
import { footing } from './footing'
import { escortSteps, support } from './escort'
import { guideLamp } from './guide-lamp'
import { interludes, radioSeconds, reunion, reunionSeconds, shotSeconds, type Transmission } from './story'
import { expression, focusEyes, shapeLids } from './expression'
import { articulate, speechAt } from './articulation'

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
      // Keep heel and toe pivots on the floor even before the kit arrives.
      b.box(0, -0.09, 0.0535, 0.121, 0.008, 0.265, boot)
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
  const civilian = medic ? undefined : elder ? 'Father' : 'Passenger'
  function pivot(parent: T.Bone, y: number) {
    const bone = new T.Bone()
    parent.add(bone)
    bone.position.y = y
    bones.push(bone)
    return bone
  }
  const fingers: T.Bone[][] = []
  const wrists = medic ? [] : limbs.map((limb) => pivot(limb.forearm, -0.245))
  const eyes = medic ? null : pivot(head, 0.122)
  const lips = medic ? null : pivot(head, 0.055)
  const brows = medic ? null : pivot(head, 0.145)
  const gaze = eyes ? pivot(eyes, 0) : null
  const jaw = medic ? null : pivot(head, 0.093)
  const browB = medic ? null : pivot(head, 0.145)
  const cheeks = medic ? [] : [pivot(head, 0.093), pivot(head, 0.093)]
  const muscles = cheeks.map(cheek => ({ cheek, corner: pivot(head, 0.056) }))
  const names = [
    'Pelvis',
    'Torso',
    'Head',
    'ThighA',
    'ShinA',
    'FootA',
    'ArmA',
    'SleeveA',
    'ThighB',
    'ShinB',
    'FootB',
    'ArmB',
    'SleeveB',
    'WristA',
    'WristB',
    'Eyes',
    'Lips',
    'Brows',
    'Gaze',
    'Jaw',
    'BrowB',
    'CheekA',
    'CheekB',
    'CornerA',
    'CornerB',
  ]
  bones.forEach((bone, i) => (bone.name = names[i]))
  const geometry = mergeGeometries(chunks)
  const skeleton = new T.Skeleton(bones)
  const cloth = new T.MeshPhongMaterial({ vertexColors: true, shininess: 9, specular: 0x121415 })
  nearFade(cloth)
  const mesh = new T.SkinnedMesh(geometry, cloth)
  mesh.layers.enable(7)
  mesh.add(hips)
  mesh.bind(skeleton)
  mesh.scale.setScalar(scale)
  mesh.frustumCulled = false
  // Depth sorting still requests a sphere even with culling disabled.
  // Enclose the whole stride and extended umbrella in local metres so
  // the first boarding frame never has to skin every vertex on the CPU.
  mesh.boundingSphere = new T.Sphere(new T.Vector3(0, 0.92, 0), 1.85)
  const stride = (staff ? 2.28 : medic ? 1.38 : elder ? 1.16 : 1.32) * scale
  let walking = 0
  const soleHeight = () => (!medic && mesh.geometry !== geometry ? 0.054 : 0.094)
  let startled = 0
  let attention = 0,
    glance = 0,
    elevation = 0
  function pose(
    travel: number,
    moving: boolean,
    dt: number,
    time: number,
    flinch = 0,
    departure = 0,
    crouch?: number,
    viewer?: Mission['player'],
    placeFeet?: (arc: number) => void,
  ) {
    const { smoothstep, lerp, damp, clamp } = T.MathUtils
    // Follow a nearby escort with the eyes before turning the head. Drop
    // attention over the shoulder instead of tracking through the body.
    if (viewer && !medic) {
      const dx = viewer.x - mesh.position.x,
        dz = viewer.z - mesh.position.z
      const angle = Math.atan2(dx, dz) - mesh.rotation.y
      const yaw = Math.atan2(Math.sin(angle), Math.cos(angle))
      const gap = Math.hypot(dx, dz)
      const see = (1 - smoothstep(gap, 1.45, 3.6)) * (1 - smoothstep(Math.abs(yaw), 1.08, 1.78)) * (departure ? 0 : 1)
      attention = damp(attention, see, 7, dt)
      glance = damp(glance, clamp(yaw, -1, 1), 5.4, dt)
      elevation = damp(elevation, clamp(Math.atan2(viewer.y - (elder ? 1.385 : 1.52), gap), -0.28, 0.33), 6, dt)
    }
    walking = T.MathUtils.damp(walking, moving ? 1 : 0, 12, dt)
    startled = Math.max(flinch, startled * Math.exp(-dt * 6))
    if (medic && !staff) poseResponder(mesh, time, 0, startled, undefined, undefined, index)
    const cycle = travel / stride
    const beat = cycle * 2 * Math.PI
    // At the first turn he lifts the yellow umbrella in recognition.
    // The gesture follows distance so a blackout can pause the escort.
    const greeting =
      elder && viewer ? (smoothstep(travel, 3.36, 4.29) - smoothstep(travel, 5.36, 6.39)) * (1 - 0.86 * startled) : 0
    const liftHand = elder ? smoothstep(departure, 0.052, 0.168) - smoothstep(departure, 0.291, 0.442) : 0
    const listen = elder ? smoothstep(departure, 0.113, 0.184) - smoothstep(departure, 0.204, 0.254) : 0
    const breath = Math.sin(time * (elder ? 2.53 : 2.21) + index) * (elder ? 0.013 : 0.007)
    const sole = soleHeight()
    // Weight crosses to the supporting leg during the long contact phase.
    // Lower the pelvis at heel strike, rise as the swing knee passes it.
    hips.position.y = sole + 0.812 - (staff ? 0.04 : 0.024) * (1 + Math.cos(2 * beat)) * walking - (elder ? 0.018 : 0)
    hips.position.x = (staff ? 0.024 : 0.032) * Math.sin(beat) * walking
    hips.rotation.y = -0.068 * walking * Math.cos(beat)
    body.rotation.set(
      (elder ? 0.263 : medic ? 0.105 : 0.17) + breath + 0.039 * walking + 0.116 * startled,
      0.163 * walking * Math.cos(beat),
      (elder ? 0.032 : medic ? 0 : -0.052) - 0.036 * walking * Math.sin(beat) + 0.06 * startled,
    )
    head.rotation.set(
      (elder ? -0.152 : medic ? -0.076 : -0.092) - breath + startled * 0.156 + 0.016 * Math.cos(2 * beat) * walking,
      0.118 * Math.sin(1.6 * time + index) +
        (1 - walking) * (staff ? (1 - index) * 0.41 : medic ? 0.823 : -0.49) +
        0.16 * startled,
      -0.036 * Math.sin(1.1 * time + index),
    )
    if (eyes && brows && lips && jaw && gaze && browB) {
      const look = elder ? smoothstep(departure, 0, 0.074) - smoothstep(departure, 0.404, 0.496) : 0
      const glanceAt = attention * Math.min(1, 1 - 0.78 * walking + 0.59 * greeting)
      const scan = Math.sin(time * 3.92 + index)
      const phase = (time + index * 1.07) % (elder ? 3.18 : 3.57)
      // Close quickly, hold, reopen. During the line, place the blinks
      // between words rather than tying them to the stopped simulation.
      const lid = elder && departure > 0 ? ((departure - 0.0936 + 0.29) % 0.29) * 8 : phase
      const blink = smoothstep(lid, 0, 0.057) - smoothstep(lid, 0.084, 0.18)
      eyes.scale.y = (0.979 - 0.38 * startled - 0.082 * listen + 0.038 * look) * (1 - 0.9998 * blink)
      eyes.position.y = 0.122 - 0.0015 * blink
      const shift = 0.00049 * Math.tanh(6 * scan) + 0.00031 * Math.cos(15 * phase)
      const attentionYaw = glance * 0.82
      head.rotation.y = lerp(head.rotation.y, attentionYaw, glanceAt)
      head.rotation.x -= (elevation + 0.103) * glanceAt
      gaze.position.x = shift + 0.0028 * glanceAt * glance
      gaze.position.y = 0.00017 * Math.sin(phase * 11) + 0.0012 * glanceAt * elevation
      if (elder && departure > 0) {
        const phrase = (a: number, b: number) =>
          smoothstep(departure, a, a + 0.016) - smoothstep(departure, b - 0.019, b)
        body.rotation.y -= 0.146 * look
        body.rotation.x -= 0.033 * look
        head.rotation.y = lerp(head.rotation.y, -0.54 - 0.075 * smoothstep(departure, 0.19, 0.42) + 0.36 * listen, look)
        head.rotation.x -= 0.076 * look + 0.048 * listen
        head.rotation.z -= 0.045 * look + 0.092 * listen
        gaze.position.x -= 0.0004 * look
        gaze.position.x +=
          0.0028 * (phrase(0.101, 0.16) - phrase(0.193, 0.233)) + 0.0019 * smoothstep(departure, 0.402, 0.46)
        gaze.position.y += 0.00029 * look - 0.00058 * listen
      }
      // Reset every facial channel before applying this frame's dialogue.
      // He can wave without speaking, or finish a sentence while stopped.
      jaw.rotation.x = 0.011 + 0.014 * startled + 0.004 * Math.cos(2.97 * time)
      lips.scale.x = 1 + 0.05 * greeting + 0.031 * look
      lips.position.y = 0.055 + 0.00042 * Math.sin(phase * 2.3)
      lips.position.z = 0
      if (elder && departure > 0)
        articulate({ jaw, lips }, speechAt(interludes[2][0], departure * shotSeconds * 2, shotSeconds))
      const concern = 0.00135 * Math.cos(time * 1.98) + 0.0025 * startled + 0.00146 * look + 0.0017 * greeting
      brows.position.x = browB.position.x = 0
      brows.position.y = 0.145 + concern + 0.0011 * listen
      browB.position.y = 0.145 + concern - 0.0019 * listen + 0.00077 * Math.sin(2.64 * time)
      brows.rotation.z = 0.018 * look + 0.034 * listen
      browB.rotation.z = -0.021 * look
      expression(muscles, 0.35 * greeting + 0.55 * look, Math.min(1, 0.17 + startled + 0.29 * listen))
    }
    if (!medic) {
      // The injured passenger takes weight off the guarded side. His
      // shoulder and head lag the weight transfer by part of a step.
      const lean = elder ? 0.013 : -0.031
      const weight = (1 + Math.sin(beat)) * 0.5 * walking
      hips.position.y -= Math.abs(lean) * weight
      body.rotation.z += lean * (weight + 0.32 * startled)
      head.rotation.z -= lean * 0.64 * (0.5 + 0.5 * Math.sin(beat - 0.61)) * walking
      head.rotation.x -= 0.008 * walking * Math.cos(2 * beat - 0.53)
    }
    const brace = staff && crouch === undefined && !travel ? 1 - walking : 0
    if (!staff && crouch) {
      // Squat before solving each ankle. Shift the torso forward but
      // keep the patient and the supporting shoulder at the same height.
      hips.position.y -= crouch
      body.rotation.x += 0.77 * crouch
      head.rotation.x += 0.46 * crouch
    }
    if (staff) {
      const duck = crouch ?? brace * ((index === 2 ? 0.19 : 0.028) + 0.16 * flinch)
      hips.position.y -= duck
      body.rotation.x += 1.31 * duck + 0.21 * walking
      head.rotation.x += duck + 0.08 * brace - 0.18 * walking
    }
    for (const { side, thigh, shin, foot, arm, forearm } of limbs) {
      // The loaded foot stays planted for half a cycle. Move the other
      // through a bent-knee swing and level its sole again before contact.
      const u = (cycle + (side > 0 ? 0.5 : 0)) % 1
      const support = staff ? 0.324 : 0.519
      const swing = Math.max(0, (u - support) / (1 - support))
      const step = u < support ? 1 - (2 * u) / support : -Math.cos(swing * Math.PI)
      const lift = Math.sin(swing * Math.PI) ** 2 * walking
      if (!placeFeet) {
        const reach = ((step * stride * 0.5 * support) / scale) * walking + side * 0.064 * (1 - walking)
        const ramp = mesh.position.y > 0 && mesh.position.y < 0.59
        const climb = ramp ? T.MathUtils.clamp(mesh.position.y + reach * scale * 0.362, 0, 0.59) - mesh.position.y : 0
        const drop = hips.position.y - sole - lift * (staff ? 0.217 : elder ? 0.082 : 0.11) - climb / scale
        const knee = Math.acos(
          T.MathUtils.clamp((drop * drop + reach * reach - 0.424 ** 2 - 0.412 ** 2) / (2 * 0.424 * 0.412), -1, 1),
        )
        const femur = -Math.atan2(reach, drop) - Math.atan2(0.412 * Math.sin(knee), 0.424 + 0.412 * Math.cos(knee))
        thigh.rotation.set(femur, -hips.rotation.y, -Math.atan2(hips.position.x, drop), 'YZX')
        shin.rotation.x = knee
        foot.rotation.set(
          -femur - knee + (ramp ? -0.345 : 0) + lift * (staff ? 0.52 : 0.23),
          side * 0.04,
          -thigh.rotation.z,
        )
      }
      arm.rotation.set(0.08 + 0.34 * walking * step, 0, side * (elder ? 0.21 : 0.14))
      forearm.rotation.set(-0.45 - 0.135 * walking * (1 - step), 0, 0)
      if (!medic) {
        const wrist = wrists[side === 1 ? 1 : 0]
        const guarding = elder ? side < 0 : side > 0
        if (guarding) {
          // Fold one arm across the abdomen, bracing it through each stride.
          arm.rotation.set(-0.4 + 0.04 * walking * step, -side * 0.24, side * 0.13)
          forearm.rotation.set(-1.54, -side * 1.09, side * 0.094, 'YXZ')
          wrist.rotation.set(-0.11, -side * 0.28, side * 0.19)
          if (elder && mesh.geometry !== geometry) {
            // The soft side of the hand rests on the injured ribs.
            // The index leads the signal at the shutter. The last two
            // fingers relax later and curl back first on the way down.
            if (fingers.length) {
              // Leave room for the padded cuff between hand and coat.
              forearm.rotation.y -= 0.094
              wrist.rotation.z -= 0.4
              const grip = 1 + 0.12 * walking * step + 0.25 * startled - 1.4 * breath
              for (let j = 0; j < fingers.length; j++) {
                const [base, mid, tip] = fingers[j]
                const offset = j * 0.01
                const relax = smoothstep(departure, 0.063 + offset, 0.153 + offset)
                  - smoothstep(departure, 0.299 - offset, 0.41 - offset)
                const flex = grip * (1 - relax)
                if (j === 4) {
                  base.rotation.set(0.23 * flex, -0.13 * flex, 0.28 + 0.09 * flex)
                  mid.rotation.x = 0.18 * flex
                  tip.rotation.z = 0.11 * flex
                } else {
                  base.rotation.set((1.5 - j) * 0.038 * flex, 0, 0.365 + (0.04 + 0.049 * j) * flex)
                  mid.rotation.z = (0.071 + 0.073 * j) * flex
                  tip.rotation.z = (0.056 + 0.043 * j) * flex
                }
              }
            }
            // Bring an open hand up to signal a pause at the shutter.
            arm.rotation.x -= 0.74 * liftHand
            arm.rotation.y -= 0.45 * liftHand
            forearm.rotation.x -= 0.48 * liftHand
            forearm.rotation.y -= 0.92 * liftHand
            wrist.rotation.x -= 0.19 * liftHand
            wrist.rotation.z += (0.12 + 0.072 * Math.sin(22 * departure)) * liftHand
            wrist.rotation.y += (0.885 + 0.055 * Math.sin(27 * departure)) * liftHand
          } else {
            arm.rotation.x -= 0.036 * Math.sin(beat) * walking + 0.072 * startled
            wrist.rotation.x += 0.05 * Math.sin(2.21 * time)
          }
        } else if (elder) {
          arm.rotation.set(
            0.015 + 0.166 * walking * step - 0.74 * greeting - 0.114 * startled,
            -0.22 * greeting,
            0.204 + 0.092 * greeting,
          )
          forearm.rotation.x = -0.445 - 0.048 * walking - 0.83 * greeting - 0.12 * startled
          // Keep the canopy below the grip while the shoulder swings.
          const sway = 0.083 * walking * Math.sin(beat - 0.7) + 0.022 * Math.sin(time * 3.2)
          wrist.rotation.set(
            -arm.rotation.x - forearm.rotation.x - body.rotation.x - 0.064 + sway - 0.78 * greeting,
            0.03,
            -0.113 - 0.14 * greeting,
          )
        } else {
          wrist.rotation.set(-0.13, 0.12, 0.09)
        }
      }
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
    placeFeet?.(travel)
  }
  return {
    mesh,
    pose,
    coat,
    medic,
    civilian,
    head,
    body,
    limbs,
    wrists,
    fingers,
    face: eyes && brows && lips && jaw && gaze && browB ? { eyes, brows, lips, jaw, gaze, browB, muscles } : undefined,
    hips,
    stride,
    get walking() {
      return walking
    },
    get sole() {
      return soleHeight()
    },
  }
}

// Test the animated head and sternum instead of the actor's root. This
// still works while kneeling, crossing the aisle or bracing behind cover.
export function friendlySightline(people: ReturnType<typeof walker>[]) {
  const focus = new T.Vector3()
  const forward = new T.Vector3()
  const offset = new T.Vector3()
  return (m: Mission, camera: T.PerspectiveCamera) => {
    if (m.weapon === 'knife' || m.aim > 0.001 || m.reload || m.toss) return false
    const eye = camera.position
    camera.getWorldDirection(forward)
    for (const { mesh, head, body } of people) {
      if (!mesh.visible || !mesh.parent?.visible) continue
      const dx = mesh.position.x - eye.x,
        dz = mesh.position.z - eye.z
      if (dx * dx + dz * dz > 2.5 ** 2) continue
      for (let i = 0; i < 2; i++) {
        if (i === 0) head.localToWorld(focus.set(0, 0.11, 0.04))
        else body.localToWorld(focus.set(0, 0.32, 0.05))
        offset.subVectors(focus, eye)
        const depth = offset.dot(forward)
        const distance = offset.lengthSq()
        // A little clearance around the centre keeps sight sway from
        // repeatedly raising and lowering the muzzle at the boundary.
        if (depth <= 0 || distance > 2.5 ** 2 || distance - depth * depth > (0.18 + 0.113 * depth) ** 2) continue
        if (!m.canSee(eye, focus)) continue
        for (const drone of m.enemies) {
          offset.set(drone.x - eye.x, drone.y - eye.y, drone.z - eye.z)
          const along = offset.dot(forward)
          if (along > 0 && offset.lengthSq() - along * along < (drone.radius + 0.04) ** 2 && m.canSee(eye, drone))
            return false
        }
        return true
      }
    }
    return false
  }
}

// Use the same people and sleeve-mounted props before and after the cut.
function greeting(person: ReturnType<typeof walker>, i: number, progress: number) {
  const { head, body, face, limbs, wrists } = person
  const { smoothstep: ease } = T.MathUtils
  const seconds = progress * reunionSeconds
  const recognise = ease(progress, 0.036, 0.215)
  const lift = ease(progress, 0.156, 0.343) - ease(progress, 0.455, 0.693)
  const turn = ease(progress, 0.886, 1)
  const smile = ease(progress, 0.45, 0.61) - ease(progress, 0.854, 1)
  person.pose(0, false, 0.3, seconds)
  if (!i) {
    head.rotation.y = 0.51 - 1.26 * recognise + 0.82 * lift + 0.68 * turn
    head.rotation.x -= 0.14 * recognise - 0.12 * lift
    return
  }
  if (!face) return
  if (i === 2) {
    head.rotation.y = 0.532 + 0.25 * recognise - 0.19 * lift
    head.rotation.x += 0.09 * Math.sin(seconds * 1.62)
    return
  }
  // The eyes find Seojin first. Look down at the umbrella, then meet
  // her eyes again. Two brief breaths leave space between phrases.
  const back = ease(progress, 0.341, 0.472)
  const nod = ease(progress, 0.625, 0.69) - ease(progress, 0.69, 0.79)
  const down = ease(progress, 0.195, 0.298) - back
  const speech = speechAt(reunion[1], seconds - reunionSeconds / 2, reunionSeconds / 2)
  // Swallow before replying. His eyes find hers a beat before he lifts
  // his head. The second breath relaxes the shoulders on the last word.
  const swallow = ease(seconds, 2.87, 3.13) - ease(seconds, 3.15, 3.48)
  const exhale = ease(seconds, 4.5, 5.23) - ease(seconds, 5.58, 6.73)
  const meet = ease(seconds, 2.04, 2.59)
  // The smile fades on "alone". He checks her other eye before he
  // turns back to the medic. Both gestures follow the subtitle clock.
  const alone = ease(seconds, 4.34, 4.85) - ease(seconds, 5.51, 6.29)
  const blink = ease(seconds, 3.19, 3.24) - ease(seconds, 3.27, 3.4)
    + ease(seconds, 5.58, 5.65) - ease(seconds, 5.69, 5.85)
  body.rotation.x += 0.072 - 0.158 * recognise + 0.031 * nod + 0.032 * exhale
  head.rotation.set(
    0.123 - 0.35 * recognise + 0.25 * down + 0.062 * nod + 0.055 * swallow + 0.006 * speech.emphasis,
    0.53 - 0.27 * recognise - 0.35 * back + 0.31 * down - 0.24 * turn,
    -0.095 + 0.13 * recognise - 0.112 * smile - 0.043 * alone,
  )
  face.gaze.position.x += 0.0014 * (1 - recognise) + 0.0024 * down + 0.001 * (meet - back)
  face.gaze.position.y -= 0.002 * down - 0.0017 * (meet - back)
  // The reply has its own timing, independent of the idle blink cycle.
  face.eyes.scale.y = 0.65 + 0.47 * recognise - 0.17 * smile - 0.095 * alone
  shapeLids(face, blink, down, 0.32 * swallow + 0.87 * alone)
  expression(face.muscles, 0.9 * smile + 0.1 * exhale - 0.51 * alone,
    0.82 * (1 - back) + 0.18 * swallow + 0.36 * alone, speech.emphasis)
  face.brows.position.y += 0.0037 * recognise - 0.0025 * back
  face.browB.position.y += 0.0019 * recognise - 0.002 * back
  face.lips.scale.x += 0.055 * smile - 0.04 * alone
  face.lips.position.y += 0.00073 * smile
  articulate(face, speech)
  limbs[1].arm.rotation.set(0.04 - 1.15 * lift, -0.15 * lift, 0.215 + 0.022 * lift)
  limbs[1].forearm.rotation.x = -0.446 - 1.171 * lift
  wrists[1].rotation.set(0.024 + 2.048 * lift, 0.06 - 0.214 * lift, -0.12 + 0.41 * lift)
}

export function createEvacuees(scene: T.Scene, probe: T.Texture | null) {
  const party = people.map((_, i) => walker(i))
  const walks = party.map((p, i) => escortSteps(i, p))
  const partyGroup = new T.Group()
  partyGroup.visible = false
  for (const { mesh } of party) partyGroup.add(mesh)
  const ground = footing(partyGroup, party)
  scene.add(partyGroup)
  const lamp = guideLamp(partyGroup, party[0], probe)
  let brace = 0,
    previous = Infinity
  const update = (
    m: Mission, dt: number, departure = 0, meeting?: number, speech?: Transmission, viewer?: T.Vector3,
  ) => {
    if (m.time < previous || !m.rescued) brace = 0
    previous = m.time
    partyGroup.visible = m.rescued
    if (!m.rescued) return ground.update(0)
    brace = T.MathUtils.damp(brace, m.holdForDrones ? 1 : 0, m.holdForDrones ? 9 : 6, dt)
    party.forEach(({ mesh, pose }, i) => {
      const travel = walks[i].place(meeting === undefined ? m.evacDistance : 0, dt, m.evacMoving)
      const { x, z } = mesh.position
      // Nearby fire briefly draws shoulders up. React to a passing round
      // without changing the escort route, movement speed or hit tests.
      let danger = 0
      for (const e of m.events) {
        if (e.type !== 'tracer') continue
        const dx = e.to.x - e.from.x,
          dz = e.to.z - e.from.z
        const t = T.MathUtils.clamp(((x - e.from.x) * dx + (z - e.from.z) * dz) / (dx * dx + dz * dz + 0.001), 0, 1)
        const range = Math.hypot(x - e.from.x - dx * t, z - e.from.z - dz * t)
        danger = Math.max(danger, 1 - T.MathUtils.smoothstep(range, 0.36, 2.5))
      }
      if (meeting !== undefined) greeting(party[i], i, meeting)
      else pose(
        travel,
        m.evacMoving,
        dt,
        m.time + 8 * departure,
        danger,
        departure,
        brace * (i === 2 ? 0.212 : 0.145),
        m.player,
        walks[i].plant,
      )
      if (speech && meeting === undefined && !departure) {
        const line = speech.line
        const elapsed = m.time - speech.since
        const face = party[i].face
        if (i === 1 && face && line[0] === 'dad') articulate(face, speechAt(line, elapsed, radioSeconds))
        if (i === 0 && line[0] === 'medic') {
          const focus = T.MathUtils.smoothstep(elapsed, 0, 0.32) - T.MathUtils.smoothstep(elapsed, 3.6, radioSeconds)
          const look = T.MathUtils.clamp((m.player.x - x) * 0.36, -1, 1) * focus
          const voice = speechAt(line, elapsed, radioSeconds)
          poseResponder(mesh, m.time, look, brace, undefined, undefined, i, voice.jaw, -0.24 * brace)
        }
      }
    })
    ground.update(dt)
    if (meeting !== undefined) support(party, 5, meeting * reunionSeconds, 0)
    else support(party, m.evacDistance, m.time + 8 * departure, departure)
    // Support tilts his head against the medic and turns it toward the
    // radio. Resolve both targets only once those transforms are final.
    const { face, head, wrists } = party[1]
    if (viewer && face) {
      const { smoothstep: ease } = T.MathUtils
      if (meeting !== undefined) {
        const t = meeting * reunionSeconds
        const watch = ease(t, 0.08, 0.4) - ease(t, 5.99, 6.65)
        const glance = ease(t, 1.25, 1.42) - ease(t, 2.44, 2.62)
        focusEyes(face.gaze, head, viewer, watch, wrists[1], glance)
        const refocus = ease(t, 4.43, 4.51) - ease(t, 5.58, 5.68)
        face.gaze.position.x = T.MathUtils.clamp(face.gaze.position.x + 0.00088 * refocus, -0.0036, 0.0036)
      } else if (departure) {
        const watch = ease(departure, 0, 0.056) - ease(departure, 0.39, 0.475)
        focusEyes(face.gaze, head, viewer, watch)
      }
    }
    lamp.update(m, dt)
  }
  return {
    update,
    steps: ground.steps,
    ready: Promise.all([equipResponders(scene, probe, party), lamp.ready]),
    friendlyNear: friendlySightline(party),
  }
}
