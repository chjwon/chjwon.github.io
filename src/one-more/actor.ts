import * as T from 'three'
import type { loadPortrait } from './portrait'
import type { loadHands } from './hand'

/** Metres, +Z forward. The two tapes and the witness all share this suit. */
type Identity = 'A' | 'B' | '00'
export interface ActorPose {
  time: number
  speed?: number
  travel?: number
  lookYaw?: number
  lookPitch?: number
  reach?: number
  grip?: boolean
  speech?: number
  round?: number
  knock?: number
  tension?: number
  palm?: number
  /** World-space contact point on the switch or on the glass. */
  target?: T.Vector3
}

const { sin, cos, abs, sqrt, PI } = Math
const { clamp, lerp, smoothstep } = T.MathUtils
const tau = PI * 2
const down = new T.Vector3(0, -1, 0)
const navy = 0x324659, dark = 0x1b2634, twill = 0x42566a
const sole = 0x131519
type XYZ = [x: number, y: number, z: number]
type Row = [y: number, rx: number, rz: number, z?: number, x?: number]
type Joint = { bone: T.Bone; id: number; anchor: T.Vector3 }
type Blend = (y: number) => number

// A tailor's pattern. Every surface is built in the local coordinates of its
// joint. Smooth ramps across the knee and elbow put the folds on both bones.
class Pattern {
  readonly bones: T.Bone[] = []
  private point: number[] = []
  private color: number[] = []
  private uv: number[] = []
  private joints: number[] = []
  private weights: number[] = []
  private triangles: number[] = []
  private tint = new T.Color()
  private primary!: Joint
  private secondary?: Joint
  private ramp?: Blend
  private seed = 38861

  noise() {
    this.seed = Math.imul(1664525, this.seed) + 1013904223 | 0
    return (this.seed >>> 0) / 4294967296
  }

  bone(parent: Joint | null, x: number, y: number, z: number): Joint {
    const bone = new T.Bone()
    const anchor = new T.Vector3(x, y, z)
    bone.position.copy(anchor)
    if (parent) {
      parent.bone.add(bone)
      bone.position.sub(parent.anchor)
    }
    return { bone, anchor, id: this.bones.push(bone) - 1 }
  }

  cut(joint: Joint, next?: Joint, ramp?: Blend) {
    this.primary = joint
    this.secondary = next
    this.ramp = ramp
  }

  vertex(x: number, y: number, z: number, hex: number, shade = 1) {
    const { anchor, id } = this.primary
    this.point.push(x + anchor.x, y + anchor.y, z + anchor.z)
    this.tint.setHex(hex).multiplyScalar(shade)
    this.color.push(this.tint.r, this.tint.g, this.tint.b)
    const w = this.ramp ? this.ramp(y) : 0
    this.joints.push(id, this.secondary?.id ?? 0, 0, 0)
    this.weights.push(1 - w, w, 0, 0)
    this.uv.push((x + z * .79) * 6, (y - .29 * z) * 6)
  }

  grid(cols: number, rows: number, draw: (u: number, v: number, j: number) => void, wrap = true, flip = false) {
    const base = this.point.length / 3
    const out = this.triangles
    const stride = wrap ? cols : cols + 1
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i < stride; i++) {
        draw(i / cols, j / rows, j)
        if (j === rows || i === cols) continue
        const a = base + j * stride + i, b = a - i + (i + 1) % stride
        if (flip) out.push(a, a + stride, b, b, a + stride, b + stride)
        else out.push(a, b, a + stride, b, b + stride, a + stride)
      }
    }
  }

  loft(color: number | ((y: number) => number), rows: Row[], n = 18, folds = 0, depth = 1) {
    this.grid(n, rows.length - 1, (u, v, j) => {
      const [y, rx, rz, z = 0, x = 0] = rows[j]
      const a = tau * u, c = cos(a), s = sin(a)
      const fold = folds * (sin(a * 6 + y * 11) * .56 + sin(3 * a - 13 * y) * .38 + .3 * cos(a * 9 + y * 4))
      const offset = folds * sin(PI * v) * (.014 * sin(a * 2 + 14 * y) + .013 * sin(a - 9 * y))
      this.vertex(x + rx * s * (1 + .071 * fold), y + offset, z + rz * c * (1 + .088 * fold),
        typeof color === 'number' ? color : color(y),
        depth * (1 + .12 * fold + .083 * folds * (this.noise() - .5)))
    })
  }

  oval(color: number, x: number, y: number, z: number, rx: number, ry: number, rz: number, n = 12) {
    this.grid(n, Math.ceil(n / 2), (u, v) => {
      const r = sin(v * PI)
      this.vertex(x + rx * r * sin(u * tau), y - ry * cos(v * PI), z + rz * r * cos(u * tau), color)
    })
  }

  cord(color: number, radius: number, line: XYZ[], sides = 5) {
    const p = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3()
    this.grid(sides, line.length - 1, (u, _, j) => {
      if (u === 0) {
        p.fromArray(line[j])
        c.fromArray(line[Math.min(line.length - 1, j + 1)]).sub(a.fromArray(line[Math.max(0, j - 1)])).normalize()
        if (j === 0) a.set(abs(c.x) < .9 ? 1 : 0, abs(c.x) < .9 ? 0 : 1, 0)
        b.crossVectors(c, a).normalize()
        a.crossVectors(b, c)
      }
      const f = radius * cos(tau * u), g = radius * sin(tau * u)
      this.vertex(p.x + a.x * f + b.x * g, p.y + a.y * f + b.y * g, p.z + a.z * f + b.z * g, color)
    })
  }

  finish() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.point, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.color, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('skinIndex', new T.Uint16BufferAttribute(this.joints, 4))
    g.setAttribute('skinWeight', new T.Float32BufferAttribute(this.weights, 4))
    g.setIndex(this.triangles)
    g.computeVertexNormals()
    return g
  }
}

function jacket(p: Pattern, body: Joint, head: Joint) {
  p.cut(body)
  p.loft(navy, [
    [-.114, .001, .001], [-.109, .178, .127], [-.083, .183, .132], [-.056, .198, .146],
    [-.028, .197, .141], [-.012, .186, .138], [.01, .196, .141], [.044, .189, .13],
    [.139, .183, .125], [.191, .192, .132], [.25, .202, .138], [.318, .211, .135],
    [.393, .219, .124], [.439, .217, .106], [.461, .201, .096], [.479, .155, .089],
    [.493, .119, .081], [.501, .068, .062], [.502, .001, .001],
  ], 44, .82)
  p.loft(dark, [[-.112, .181, .13], [-.106, .184, .132], [-.085, .184, .134], [-.082, .182, .133]], 30, .45)
  p.cut(body, head, y => smoothstep(y, .475, .58))
  p.grid(30, 12, (u, v) => {
    const a = tau * u, y = lerp(.454, .597, v)
    const base = .021 * (1 - smoothstep(v, .13, .55))
    const tendon = .0036 * cos(a * 5 + y * 6)
    const x = (.052 + base + tendon) * sin(a)
    const z = .016 + (.051 + base + tendon) * cos(a)
    p.vertex(x, y, z, 0xa27d69, .8 + .16 * sin(a) - .1 * cos(a) - .12 * v)
  })
  p.cut(body)
  p.grid(36, 6, (u, v) => {
    const a = .92 + (tau - 1.84) * u
    p.vertex(lerp(.123, .089, v) * sin(a), lerp(.458, .521, v), lerp(.098, .078, v) * cos(a),
      v > .91 ? twill : dark)
  }, false)
  p.grid(18, 14, (u, v) => {
    const x = (u - .5) * lerp(.009, .121, v)
    const y = lerp(.386, .495, v) + .014 * (2 * u - 1) ** 2 * v
    p.vertex(x, y, lerp(.149, .097, v) - abs(x * .17), v > .9 ? 0x6d7368 : 0x444e4d, .49 + .46 * v)
  }, false)

  // Placket, pocket flaps, doubled seams and folded lapels stand free of the
  // torso. Stitching follows the curved front instead of a flat rectangle.
  const chest = (x: number, y: number) => {
    const radius = .137 - .014 * smoothstep(y, .345, .41) - .036 * smoothstep(y, .4, .49)
      + .012 * smoothstep(-y, -.06, .05) - .01 * smoothstep(y, .07, .14) * (1 - smoothstep(y, .17, .245))
    return radius * sqrt(Math.max(.05, 1 - (x / .219) ** 2)) + .0025 * cos(x * 29 - y * 9)
  }
  const placket: XYZ[] = []
  for (let j = 0; j <= 17; j++) {
    const y = lerp(-.092, .394, j / 17)
    placket.push([.006 * sin(y * 16), y, chest(0, y) + .008])
  }
  p.cord(0x2c3d4e, .013, placket, 8)
  p.cord(twill, .0013, placket.map(([x, y, z]) => [x - .009, y, z + .011]))
  p.cord(0x726a54, .003, [[0, .365, .153], [.001, .392, .149], [.008, .417, .137]])
  p.oval(0x89795e, .003, .394, .15, .0045, .008, .0025, 8)
  for (const s of [-1, 1]) {
    const X = (u: number) => s * (.047 + u * .119)
    for (const flap of [false, true]) {
      const edge = (u: number) => (flap ? .283 : .17) + .012 * smoothstep(abs(u - .5), .34, .5) - u * .01
      const start = (u: number) => (flap ? .333 : .317) - .008 * u
      const panel = (u: number, v: number): XYZ => {
        const x = X(u), y = lerp(edge(u), start(u), v)
        const height = flap ? .019 + .004 * (1 - v) : .01 + .004 * sin(PI * u)
        return [x, y, chest(x, y) + height]
      }
      p.grid(12, 6, (u, v) => p.vertex(...panel(u, v), flap ? 0x394c5d : 0x304254,
        .88 + .12 * cos(3 * u * PI + v) - .25 * smoothstep(v, .5, 1)), false, s < 0)
      for (const edgeV of [0, 1]) {
        const line = Array.from({ length: 12 }, (_, i) => panel(i / 11, edgeV))
        p.cord(0x283849, .0024, line)
        p.cord(twill, .00094, line.map(([x, y, z]) => [x, y + .001, z + .002]))
      }
      for (const u of [0, 1]) p.cord(dark, .0022, [panel(u, 0), panel(u, .5), panel(u, 1)])
      if (flap) {
        const [x, y, z] = panel(.5, .35)
        p.oval(0x1a252d, x, y, z, .007, .007, .003, 8)
        p.oval(0x655f50, x, y, z + .002, .004, .004, .002, 8)
      }
    }

    const collar: XYZ[] = [[.004, .38, .153], [.126, .419, .111], [.078, .521, .055], [.063, .479, .094]]
    p.grid(7, 5, (u, v) => {
      const side = (k: number) => lerp(lerp(collar[0][k], collar[1][k], u), lerp(collar[3][k], collar[2][k], u), v)
      p.vertex(s * side(0), side(1), side(2) + .013 * sin(PI * u), navy, .88 + .18 * u)
    }, false, s < 0)
    p.cord(twill, .002, collar.map(([x, y, z]) => [s * x, y, z]))
    for (let i = 0; i < 12; i++) {
      const x = (i + .4) / 12
      const edge = (u: number): XYZ => [s * lerp(.011, .118, u), lerp(.385, .422, u),
        lerp(.154, .118, u) + .012 * sin(PI * u)]
      p.cord(0x566170, .00055, [edge(x), edge(x + .041)], 4)
    }
    p.cord(twill, .002, [[s * .009, .371, .151], [s * .063, .479, .094], [s * .078, .521, .055]])
    p.cord(0x273747, .002, [[s * .019, -.077, .154], [s * .021, .144, .133], [s * .02, .285, .144], [s * .02, .393, .13]])
    p.cord(dark, .002, [[s * .195, .359, -.053], [s * .174, .36, -.087], [s * .1, .353, -.123], [0, .355, -.132]])
    p.cord(dark, .008, [[s * .13, .048, .102], [s * .16, .112, .085], [s * .163, .142, .08]])
  }
}

function sleeve(p: Pattern, arm: Joint, elbow: Joint, side: number, identity: Identity) {
  const s = side
  p.cut(arm, elbow, y => 1 - smoothstep(y, -.372, -.257))
  p.loft(y => y >= -.183 && y <= -.158 ? 0xdad7bd : navy, [
    [-.578, .037, .037], [-.546, .05, .052], [-.529, .059, .06], [-.513, .056, .056],
    [-.481, .064, .061], [-.454, .06, .058], [-.407, .066, .065], [-.376, .061, .061],
    [-.351, .07, .071], [-.329, .071, .073], [-.31, .066, .066], [-.293, .065, .067],
    [-.273, .07, .074], [-.238, .062, .07], [-.209, .069, .072], [-.184, .07, .074],
    [-.183, .071, .075], [-.158, .072, .077], [-.157, .071, .076],
    [-.052, .076, .082], [-.024, .076, .082], [.003, .069, .079], [.025, .056, .069],
    [.045, .035, .047], [.049, .002, .002],
  ], 26, 1)
  p.cut(elbow)
  p.loft(dark, [[-.275, .032, .03], [-.274, .046, .045], [-.237, .05, .05], [-.228, .047, .048]], 20)
  p.oval(0x504a3b, s * .047, -.25, .006, .003, .006, .006, 8)
  if (identity !== '00' && side < 0) {
    p.loft(0xc7c2a8, [[-.239, .044, .046], [-.237, .067, .068], [-.199, .069, .07], [-.197, .055, .055]], 20)
    const mark = (line: [number, number][]) => p.cord(0x25221d, .0022, line.map(([u, v]) => [-.069, -.218 + v * .012, u * .009]))
    if (identity === 'A') {
      mark([[-1, -1], [0, 1], [1, -1]])
      mark([[-.6, -.3], [.6, -.3]])
    } else mark([[-.7, 0], [.4, 0], [.9, .55], [.4, 1], [-.7, 1], [-.7, -1], [.5, -1], [.9, -.5], [.5, 0]])
  }
}

function trousers(p: Pattern, leg: Joint, knee: Joint, shoe: Joint, side: number) {
  p.cut(leg, knee, y => 1 - smoothstep(y, -.49, -.356))
  p.loft(0x20313e, [
    [-.792, .066, .071], [-.762, .069, .071], [-.733, .067, .068], [-.716, .064, .066],
    [-.687, .065, .072], [-.641, .069, .074, -.009], [-.579, .072, .08, -.014],
    [-.539, .072, .079, -.009], [-.472, .072, .074], [-.451, .065, .071], [-.425, .074, .079],
    [-.409, .075, .082], [-.392, .072, .078], [-.354, .079, .082], [-.279, .084, .091],
    [-.19, .091, .103], [-.091, .093, .114], [.001, .096, .12], [.029, .08, .1],
  ], 24, .84)
  p.cut(leg)
  p.cord(dark, .003, [[.09 * side, -.049, 0], [.092 * side, -.172, 0], [.083 * side, -.262, -.002], [.078 * side, -.343, 0]])
  p.cut(shoe)
  p.loft(sole, [[-.084, .001, .001, .056], [-.082, .059, .139, .055], [-.064, .061, .142, .055], [-.056, .062, .142, .055]], 26)
  p.loft(0x292a29, [[-.058, .062, .14, .055], [-.038, .061, .14, .055], [-.021, .059, .137, .053],
    [-.012, .058, .131, .049], [.001, .058, .115, .037], [.026, .056, .092, .014], [.071, .055, .075],
    [.106, .054, .069]], 24)
  for (let j = 0; j < 5; j++) {
    const y = .003 + .009 * j, z = .145 - .015 * j
    p.cord(sole, .0033, [[-.032, y, z - .014], [0, y + .004, z], [.032, y, z - .014]], 5)
  }
}

function fabric(p: Pattern) {
  const n = 128, data = new Uint8Array(n * n * 4)
  for (let i = 0; i < n * n; i++) {
    const x = i % n, y = Math.floor(i / n)
    const stain = 12 * cos(tau * (x + y * 2) / n) * sin(tau * (x * 3 - y) / n)
    const fiber = p.noise() * 46 + ((x + y) % 4 === 0 ? 28 : 0) + (x % 2 + y % 2) * 6
    const shade = Math.min(255, 172 + fiber + stain)
    data.set([shade, shade, shade, 255], i * 4)
  }
  const t = new T.DataTexture(data, n, n)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.generateMipmaps = true
  t.minFilter = T.LinearMipmapLinearFilter
  t.magFilter = T.LinearFilter
  t.needsUpdate = true
  return t
}

function shadow() {
  const n = 48, data = new Uint8Array(n * n * 4)
  for (let i = 0; i < n * n; i++) {
    const x = (i % n + .5) / n * 2 - 1, y = (Math.floor(i / n) + .5) / n * 2 - 1
    data[i * 4 + 3] = 170 * Math.max(0, 1 - sqrt(x * x + y * y)) ** 1.2
  }
  const map = new T.DataTexture(data, n, n)
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  const material = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, map })
  const shade = new T.Mesh(new T.PlaneGeometry(1.21, .88).rotateX(-PI / 2), material)
  shade.position.y = .005
  return { shade, dispose() { shade.geometry.dispose(); material.dispose(); map.dispose() } }
}

export function createActor(
  identity: Identity,
  portraits: Awaited<ReturnType<typeof loadPortrait>>,
  hands: Awaited<ReturnType<typeof loadHands>>,
) {
  const root = new T.Group()
  root.name = 'Worker ' + identity
  const p = new Pattern()
  const hips = p.bone(null, 0, .93, 0)
  const body = p.bone(hips, 0, 1, 0)
  const head = p.bone(body, 0, 1.522, .023)
  p.cut(hips)
  p.oval(0x23323e, 0, -.043, -.015, .175, .12, .122, 20)
  jacket(p, body, head)
  const face = portraits.create()
  face.root.scale.setScalar(1.035)
  head.bone.add(face.root)
  const limbs = ([-1, 1] as const).map(s => {
    const arm = p.bone(body, s * .202, 1.428, 0)
    const elbow = p.bone(arm, s * .202, 1.112, 0)
    const wrist = p.bone(elbow, s * .202, .84, 0)
    const fingers = hands.createActor(s)
    wrist.bone.add(fingers.root)
    const leg = p.bone(hips, s * .088, .93, 0)
    const knee = p.bone(leg, s * .088, .502, 0)
    const shoe = p.bone(knee, s * .088, .078, 0)
    sleeve(p, arm, elbow, s, identity)
    trousers(p, leg, knee, shoe, s)
    return { s, arm: arm.bone, elbow: elbow.bone, wrist: wrist.bone, fingers,
      leg: leg.bone, knee: knee.bone, shoe: shoe.bone }
  })
  const cloth = fabric(p)
  const uniform = new T.MeshStandardMaterial({
    vertexColors: true, side: T.DoubleSide, roughness: .79, map: cloth,
    emissive: 0x091012, emissiveMap: cloth,
  })
  const mesh = new T.SkinnedMesh(p.finish(), uniform)
  const skeleton = new T.Skeleton(p.bones)
  mesh.add(hips.bone)
  mesh.bind(skeleton)
  mesh.castShadow = mesh.receiveShadow = true
  mesh.boundingSphere = new T.Sphere(new T.Vector3(0, .94, 0), 1.13)
  const contact = shadow()
  root.add(mesh, contact.shade)

  // Analytic two-bone reach in the shoulder frame. Keep the elbow on the
  // outside of the chest even when crossing over to a switch on the right.
  const joint = new T.Vector3(), direction = new T.Vector3(), pole = new T.Vector3()
  const end = new T.Vector3(), hand = new T.Quaternion(), offset = new T.Vector3()
  const upper = new T.Quaternion(), lower = new T.Quaternion(), temp = new T.Quaternion()
  const euler = new T.Euler()
  function solve(arm: T.Bone, elbow: T.Bone, wrist: T.Bone, amount: number, palm: number, grip: boolean, knock: number, target?: T.Vector3) {
    // Lift the elbow first, turn the wrist as it rises and slow the fingers
    // just before touching the glass. The final contact stays planted.
    const lift = smoothstep(palm, 0, .87)
    const arc = sin(PI * lift)
    hand.setFromEuler(euler.set(1.4 * (1 - lift) - .15 * knock, -.31 * arc, -.07 + .22 * arc))
    if (grip) offset.set(-.006, .116, .04)
    else offset.set(lerp(.029, 0, lift), lerp(.181, .066, lift), lerp(.008, .022, lift))
    offset.applyQuaternion(hand)
    if (target) root.worldToLocal(end.copy(target))
    else end.set(-.178 - .065 * arc, lerp(1.092, 1.392, lift), lerp(.575, .469, lift) - .13 * arc - .049 * knock)
    end.sub(offset).sub(hips.bone.position).sub(body.bone.position)
    temp.copy(body.bone.quaternion).invert()
    end.applyQuaternion(temp).sub(arm.position)
    hand.premultiply(temp)
    const distance = clamp(end.length(), .082, .5878)
    direction.copy(end).normalize()
    const along = (.316 ** 2 + distance ** 2 - .272 ** 2) / (2 * distance)
    pole.set(-.56 - .4 * arc, -1, -.28)
    pole.addScaledVector(direction, -pole.dot(direction)).normalize()
    joint.copy(direction).multiplyScalar(along).addScaledVector(pole, sqrt(Math.max(0, .316 ** 2 - along ** 2)))
    upper.setFromUnitVectors(down, joint.normalize())
    end.copy(direction).multiplyScalar(distance).addScaledVector(joint, -.316).normalize()
    lower.setFromUnitVectors(down, end)
    arm.quaternion.slerp(upper, amount)
    elbow.quaternion.slerp(temp.copy(upper).invert().multiply(lower), amount)
    wrist.quaternion.slerp(lower.invert().multiply(hand), amount)
  }

  let last = 0, distance = 0
  function update({ time, speed = 0, travel, reach = 0, palm = 0, lookYaw = 0, lookPitch = 0, speech = 0, round = 0, knock = 0, tension = 0, grip = false, target }: ActorPose) {
    const t = time
    distance = travel ?? (t < last || t - last > .5 ? speed * t : distance + (t - last) * speed)
    last = t
    const move = smoothstep(speed, .01, 1.03)
    const raising = smoothstep(Math.max(palm, reach), 0, 1)
    face.update(time, speech, tension, round)
    const breath = sin(1.64 * t) + .25 * sin(2.95 * t)
    const cycle = distance / 1.27, a = tau * cycle
    hips.bone.position.set(.017 * sin(a) * move, .93 - (.028 + .028 * cos(2 * a)) * move, 0)
    body.bone.rotation.set(.055 + .048 * move + .009 * breath + .077 * reach + .02 * palm,
      -.082 * move * cos(a) - .101 * raising + .007 * breath, -.026 * move * sin(a) - .026 * palm)
    const nod = .017 * speech * sin(t * 4.81)
    head.bone.position.z = .026 + .014 * raising + .002 * breath
    head.bone.rotation.set(-body.bone.rotation.x - clamp(lookPitch, -.54, .56) + .012 * sin(t * 1.04) + nod,
      clamp(lookYaw, -1.14, 1.14) - body.bone.rotation.y, .037 + .036 * raising + .023 * sin(t * .91), 'YXZ')
    for (const { s, leg, knee, shoe, arm, elbow, wrist, fingers } of limbs) {
      // Keep the supporting foot planted as the other heel leaves the floor.
      const u = ((cycle + (s > 0 ? .5 : 0)) % 1) * 2
      const swing = u < 1 ? 1 - 2 * u : -cos((u - 1) * PI)
      const lift = u < 1 ? 0 : sin((u - 1) * PI) ** 2 * move
      const step = .3175 * swing * move + s * .036 * (1 - move)
      const drop = hips.bone.position.y - .084 - lift * .105
      const angle = Math.acos(clamp((drop * drop + step * step - .428 ** 2 - .424 ** 2) / (2 * .428 * .424), -1, 1))
      leg.rotation.x = -Math.atan2(step, drop) - Math.atan2(.424 * sin(angle), .428 + .424 * cos(angle))
      knee.rotation.x = angle
      shoe.rotation.set(-(leg.rotation.x + angle) + .31 * lift, s * .08, 0)
      const action = s < 0 ? raising : 0
      arm.rotation.set(.13 + .41 * swing * move, 0, s * (.132 + .008 * breath))
      elbow.rotation.set(-.34 - .11 * move, 0, -s * .105)
      wrist.rotation.set(PI - .16, s * 1.35, s * .06, 'YXZ')
      fingers.update(t, s < 0 ? palm * (1 - .56 * knock) : 0, s < 0 ? reach : 0, grip)
      if (action > 0) solve(arm, elbow, wrist, action, palm, grip, knock, target)
    }
  }
  update({ time: 0 })
  return {
    root, update,
    dispose() {
      root.removeFromParent()
      contact.dispose()
      skeleton.dispose()
      mesh.geometry.dispose()
      uniform.dispose()
      face.dispose()
      for (const limb of limbs) limb.fingers.dispose()
      cloth.dispose()
    },
  }
}
