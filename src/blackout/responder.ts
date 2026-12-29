import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { model, stationFinish } from './asset'
import { patientLight } from './patient-light'
import { spectacles } from './spectacles'

type Suit = {
  mesh: T.SkinnedMesh<T.BufferGeometry, T.Material>
  coat: number
  medic: boolean
  civilian?: string
  fingers?: T.Bone[][]
}

// The escort can walk through the camera in a narrow doorway. Fade
// opaque surfaces at arm's length without changing depth sorting, draw
// counts or visibility in the shadow pass.
export function nearFade(material: T.Material) {
  const before = material.onBeforeCompile
  const key = material.customProgramCacheKey()
  material.customProgramCacheKey = () => key + '-escort'
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',
      `#include <clipping_planes_fragment>
      float closeDist=length(vViewPosition);
      if(closeDist<.38){
        float visibility=smoothstep(.24,.38,closeDist);
        if(fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))>=visibility) discard;
      }`,
    )
  }
}

// Each component is authored at a joint origin. Use the bind matrices, not
// the current pose: the wearer may already be halfway through a stride.
function bind(part: T.Mesh, suit: Suit, index: number, mirror: boolean, rest = index, layered = false) {
  const shape = part.geometry.clone()
  if (mirror) {
    shape.scale(-1, 1, 1)
    const faces = shape.index!
    for (let i = 0; i < faces.count; i += 3) {
      const first = faces.getX(i)
      faces.setX(i, faces.getX(i + 2))
      faces.setX(i + 2, first)
    }
  }
  const color = shape.getAttribute('color')
  // The crew rig fits in 27 joints. Use one byte per joint, normalized
  // weight and material ID. Only the lid blends between two bones.
  const joints = new Uint8Array(color.count * 4)
  const weights = new Uint8Array(color.count * 4)
  const lens = new Uint8Array(color.count)
  const helmet = part.name === 'CrewHelmet'
  const skin = part.name === 'CrewFace' || part.name === 'CrewLids'
  const portrait = skin || part.name === 'CrewIris' || part.name.startsWith('CrewBrow')
  const uv = shape.getAttribute('uv')
  // Fit a different face inside each hood. Keep the dimensions of the
  // mask, seal and lamp fixed where they touch the wearer's equipment.
  const guard = suit.mesh.name === 'Responder0'
  const medic = suit.mesh.name === 'Responder2'
  const dye = new T.Color(helmet && medic ? 0xdedac5 : suit.coat)
  const pigment = guard ? 0.75 : medic ? 0.85 : 1
  if (portrait) {
    shape.scale(guard ? 1.039 : medic ? 0.971 : 1, 1, 1)
    if (part.name.startsWith('CrewBrow')) {
      const height = guard ? 1.19 : medic ? 0.83 : 1
      shape.scale(1, height, 1)
      shape.translate(0, (guard ? -0.0017 : medic ? 0.0012 : 0) + 0.139 * (1 - height), 0.0003)
    }
  }
  const position = shape.getAttribute('position')
  const lamp = helmet || part.name === 'CrewLamp'
  const shield = part.name === 'CrewTechHead'
  const medicLamp = part.name === 'CrewMedicHead'
  for (let i = 0; i < color.count; i++) {
    joints[i * 4] = index
    weights[i * 4] = 255
    const r = color.getX(i),
      g = color.getY(i),
      b = color.getZ(i)
    if (portrait) {
      const sclera = layered && part.name === 'CrewFace' && uv.getX(i) > 0.5
      lens[i] = part.name === 'CrewIris' ? 3 : sclera ? 4 : 2
      if (skin && !sclera) color.setXYZ(i, pigment * r, pigment * g, pigment * b)
      if (layered && part.name === 'CrewLids') {
        // The innermost lash moves with the lid. Pin the socket to the
        // helmet, letting the crease stretch over the fixed eyeball.
        const pull = Math.round(255 * T.MathUtils.clamp(uv.getX(i), 0, 1))
        weights[i * 4] = pull
        weights[i * 4 + 1] = 255 - pull
        joints[i * 4 + 1] = rest
      }
      // The face uses a continuous grain in head space, independent of
      // the UV seams of the nylon outerwear. Preserve the lid weights above.
      uv.setXY(i, position.getX(i) * 14, position.getY(i) * 14)
    } else if (uv.getX(i) > 16) {
      // Worn metal in the modular equipment uses a separate UV tile.
      lens[i] = 8
      uv.setX(i, uv.getX(i) - 32)
    } else if (r > 0.01 && g === 0 && b === 0) {
      color.setXYZ(i, r * dye.r, r * dye.g, r * dye.b)
      if (helmet) lens[i] = 6
    } else if (b > r * 7 && b > g * 1.47) lens[i] = shield ? 7 : 1
    else if (lamp && position.getZ(i) > 0.16 && position.getY(i) > 0.21 && r > 0.46) lens[i] = 5
    else if (medicLamp && Math.abs(position.getX(i)) > 0.112 && position.getZ(i) > 0.067 && r > 0.46) lens[i] = 5
  }
  shape.applyMatrix4(suit.mesh.skeleton.boneInverses[rest].clone().invert())
  shape.setAttribute('skinIndex', new T.BufferAttribute(joints, 4))
  shape.setAttribute('skinWeight', new T.BufferAttribute(weights, 4, true))
  shape.setAttribute('visor', new T.BufferAttribute(lens, 1))
  return shape
}

// The upper strap follows the shoulder. The lower part of the pack lags
// behind changes of heading, pitch and stride, constrained by the belt.
// A critically damped spring has the same decay at any render rate.
function suspendedPack(joint: T.Bone, compact: boolean) {
  const axis = new T.Vector3(), lag = new T.Vector3(), velocity = new T.Vector3()
  const height = joint.position.y
  const settle = compact ? 34 : 24
  let started = false
  return (dt: number, torso: T.Bone, hips: T.Bone, walking: number) => {
    axis.set(torso.rotation.x, torso.rotation.y + hips.rotation.y, hips.position.y)
    if (!started || dt <= 0 || dt > 0.12) {
      lag.copy(axis)
      velocity.set(0, 0, 0)
      started = true
    } else {
      const decay = Math.exp(-dt * settle)
      lag.sub(axis)
      velocity.addScaledVector(lag, settle)
      lag.addScaledVector(velocity, dt)
      velocity.addScaledVector(lag, -settle).multiplyScalar(decay)
      lag.multiplyScalar(decay).add(axis)
    }
    const dy = T.MathUtils.clamp((lag.z - axis.z) * 0.34, -0.013, 0.013)
    const twist = T.MathUtils.clamp((lag.y - axis.y) * 0.48, -0.074, 0.074)
    joint.rotation.set(T.MathUtils.clamp((lag.x - axis.x) * 0.44 + walking * 0.032 - dy * 1.9, -0.012, 0.074),
      twist, -twist * 0.58)
    joint.position.y = height + dy * (compact ? 0.45 : 1)
  }
}

// Secondary pivots are relative to the helmet and to the sleeve, in the
// same rest frame as the Blender pieces. Use the original bind transforms
// even if a slow download finishes while the responder is reaching.
function articulate(suit: Suit, kit: T.Group, pieces: T.BufferGeometry[], pack?: T.BufferGeometry) {
  const { mesh } = suit
  const previous = mesh.skeleton
  const bones = [...previous.bones]
  const inverses = [...previous.boneInverses]
  const layered = !!kit.getObjectByName('CrewVoice')
  function pivot(name: string, source: number, parent: number, x: number, y: number, z: number) {
    const part = kit.getObjectByName('Crew' + name) as T.Mesh
    const mirror = source === 7
    const index = bones.length
    const joint = new T.Bone()
    joint.name = part.name + (source === 2 ? '' : mirror ? 'A' : 'B')
    bones[parent].add(joint)
    joint.position.set(mirror ? -x : x, y, z)
    joint.updateMatrix()
    bones.push(joint)
    inverses.push(joint.matrix.clone().invert().multiply(inverses[parent]))
    pieces.push(bind(part, suit, index, mirror, source, layered))
    return index
  }
  const face = bind(kit.getObjectByName('CrewFace') as T.Mesh, suit, 2, false, 2, layered)
  pieces.push(face)
  const eyes = pivot('Lids', 2, 2, 0, layered ? 0.1205 : 0.122, 0)
  // The whites form the visible aperture. Draw it shut under the lashes,
  // preserving the round iris underneath even with the head turned.
  const mask = face.getAttribute('visor')
  const ids = face.getAttribute('skinIndex')
  for (let i = 0; i < mask.count; i++) if (mask.getX(i) === 4) ids.setX(i, eyes)
  const iris = pivot('Iris', 2, layered ? 2 : eyes, 0, 0, 0)
  const a = pivot('BrowA', 2, 2, -0.035, 0.139, 0)
  const b = pivot('BrowB', 2, 2, 0.035, 0.139, 0)
  function glove(sleeve: number) {
    const palm = pivot('Palm', sleeve, sleeve, 0, -0.257, 0)
    const knuckles = pivot('Fingers', sleeve, palm, 0.007, -0.073, 0)
    const tips = pivot('Tips', sleeve, knuckles, -0.002, -0.033, 0)
    const thumb = pivot('Thumb', sleeve, palm, -0.017, -0.03, 0.035)
    return { palm: bones[palm], knuckles: bones[knuckles], tips: bones[tips], thumb: bones[thumb] }
  }
  const left = glove(7)
  const right = glove(12)
  const voice = layered ? bones[pivot('Voice', 2, 2, 0, 0.085, 0.111)] : undefined
  // Both sides of a specialist vest share the same Blender mesh. Rig
  // only the stowed equipment behind the webbing, leaving the chest
  // fittings, velcro and radio attached to the original torso bone.
  let cargo: ReturnType<typeof suspendedPack> | undefined
  if (pack) {
    const slot = bones.length
    const compact = mesh.name === 'Responder1'
    const joint = new T.Bone()
    joint.name = 'Pack'
    joint.position.set(0, compact ? 0.274 : 0.452, -0.152)
    bones[1].add(joint)
    joint.updateMatrix()
    bones.push(joint)
    inverses.push(joint.matrix.clone().invert().multiply(inverses[1]))
    const { position, skinIndex } = pack.attributes
    for (let i = 0; i < position.count; i++) if (position.getZ(i) < 0) skinIndex.setX(i, slot)
    cargo = suspendedPack(joint, compact)
  }
  const rig = { cargo, eyes: bones[eyes], iris: bones[iris], a: bones[a], b: bones[b], left, right, voice }
  mesh.skeleton = new T.Skeleton(bones, inverses)
  previous.dispose()
  return rig
}

// Lower silhouette of Key04 in millimetres, from the webbing and
// chamfered butt up to the enamel, studs and raised number plate.
// Mirror across X and Z. The glove approaches from below, away from
// the blade, so the highest vertex along each normal is on this rim.
function keySupport(normal: T.Vector3) {
  const x = Math.abs(normal.x), y = normal.y, z = Math.abs(normal.z)
  return 0.001 * Math.max(
    34 * x - 3.5 * y + 12 * z,
    32 * x + 0.5 * y + 16 * z,
    41 * x + 3.5 * y + 12 * z,
    37 * x + 5.2 * y + 16 * z,
    31 * x + 14 * y + 20 * z,
    46 * x + 15 * y + 18 * z,
    33 * x + 22 * y + 24 * z,
    48.5 * x + 28 * y + 14.5 * z,
    50.5 * x + 29.5 * y + 12 * z,
    45 * x + 30 * y + 19.5 * z,
    42 * x + 35 * y + 22.5 * z,
    40 * x + 39.5 * y + 25.5 * z,
    35 * x + 34.5 * y + 26 * z,
  )
}

// The hand's IK anchor sits at the centre of a grip. Compress the soft
// inner surfaces in the key frame after the last wrist roll.
// These four meshes are contiguous and rigidly weighted, so only their
// position range needs uploading, including in the shadow pass.
function gloveContact(mesh: T.SkinnedMesh, hand: ReturnType<typeof articulate>['left']) {
  const { bones, boneInverses } = mesh.skeleton
  const position = mesh.geometry.getAttribute('position') as T.BufferAttribute
  const joints = mesh.geometry.getAttribute('skinIndex')
  const first = bones.indexOf(hand.palm)
  const ranges = Object.values(hand).map((joint) => ({ joint, start: -1, end: -1, center: new T.Vector3() }))
  for (let j = 0; j < position.count; j++) {
    const range = ranges[joints.getX(j) - first]
    if (!range) continue
    if (range.start < 0) range.start = j
    range.end = j + 1
  }
  const from = ranges[0].start
  const length = ranges[3].end - from
  const rest = position.array.slice(3 * from, 3 * (from + length))
  const sample = new T.Vector3()
  const frame = new T.Matrix4()
  const posed = new T.Matrix4()
  const back = new T.Matrix4()
  // Each rigid pad has a fixed centre in bind space. Transforming one
  // centre per pad keeps the contact independent of animation history.
  const normal = new T.Vector3()
  for (const { center, start, end } of ranges) {
    for (let j = start; j < end; j++) center.add(sample.fromBufferAttribute(position, j))
    center.divideScalar(end - start)
  }
  return (key: T.Group) => {
    position.array.set(rest, from * 3)
    key.updateWorldMatrix(true, false)
    frame.copy(key.matrixWorld).invert()
    hand.palm.updateWorldMatrix(true, true)
    for (let i = 0; i < ranges.length; i++) {
      const { joint, start, end, center } = ranges[i]
      posed.multiplyMatrices(joint.matrixWorld, boneInverses[first + i]).premultiply(frame)
      back.copy(posed).invert()
      // The thumb catches the lower lip while the fingers brace
      // against the plate. Account for the grip's width and depth.
      normal.copy(center).applyMatrix4(posed)
      normal.x *= joint === hand.thumb ? 0.81 : 0.45
      const height = joint === hand.thumb ? 0.032 : joint === hand.palm ? 0.054 : 0.062
      normal.y = Math.min(0, normal.y - height) * 0.43
      normal.normalize()
      const support = keySupport(normal) + 0.00025
      for (let j = start; j < end; j++) {
        const p = sample.fromBufferAttribute(position, j).applyMatrix4(posed)
        // A shared supporting plane keeps even the long triangles
        // of the palm on the same side of the key. Let the padding
        // settle toward it over 45 mm, retaining a little thickness
        // under pressure so the fabric does not fold into itself.
        const gap = normal.dot(p) - support
        if (gap >= 0.045) continue
        const squeeze = -0.012 * (1 - gap / 0.045)
        const compressed = 0.012 * (0.03 + gap) - gap
        p.addScaledVector(normal, Math.max(squeeze, compressed)).applyMatrix4(back)
        position.setXYZ(j, p.x, p.y, p.z)
      }
    }
    position.clearUpdateRanges()
    position.addUpdateRange(from * 3, length * 3)
    position.needsUpdate = true
  }
}

const rigs = new WeakMap<T.SkinnedMesh, ReturnType<typeof articulate> & { contact?: ReturnType<typeof gloveContact> }>()

function grip(hand: ReturnType<typeof articulate>['left'], side: number, closure: number) {
  const f = T.MathUtils.clamp(closure, 0, 1)
  hand.knuckles.rotation.z = -side * (0.04 + 0.88 * f)
  hand.tips.rotation.z = -side * (0.048 + 1.43 * f)
  hand.thumb.rotation.set(0.45 * f - 0.21, 0.43 * side * f, -0.19 * side * f)
}

export function poseResponder(
  mesh: T.SkinnedMesh,
  time: number,
  gaze = 0,
  strain = 0,
  left = 0.33,
  right = 0.33,
  index = 0,
  speech = 0,
  elevation = 0,
) {
  const rig = rigs.get(mesh)
  if (!rig) return
  // The pupil settles before the head. A sharp intake under fire draws
  // the brows in and narrows the lids. Blink periods differ across cast.
  const { smoothstep, clamp } = T.MathUtils
  const rhythm = time * (2.18 + 0.23 * index) + 1.83 * index
  const inhale = 0.5 + 0.5 * Math.sin(rhythm + 0.43 * Math.sin(rhythm * 0.81))
  const period = 3.75 - 0.39 * index
  const phase = (time + 0.65 + index * 1.19 + 0.31 * Math.sin(time * 0.91)) % period
  const close = smoothstep(phase, 0, 0.064) - smoothstep(phase, 0.093, 0.209)
  const vertical = clamp(elevation, -1, 1)
  const aperture = 0.91 + 0.058 * index + 0.029 * speech - 0.3 * strain + 0.13 * vertical
  rig.eyes.scale.y = Math.max(rig.voice ? 0.0001 : 0.045, aperture * (1 - close))
  rig.eyes.position.y = rig.voice ? 0.1205 + 0.00057 * vertical : 0.122 - 0.0014 * close
  const fix = Math.tanh(8 * Math.sin(3.13 * time + 2.04 * index + 0.53 * Math.sin(2.65 * time)))
  rig.iris.position.x = 0.00259 * clamp(gaze, -1, 1) + 0.00032 * fix
  rig.iris.position.y = 0.00011 * Math.cos(5.76 * time) - 0.00028 * strain + 0.00172 * vertical
  const lift = 0.00062 * Math.sin(time * 2.41 + index) - 0.0027 * strain + 0.0013 * speech
  rig.a.position.y = 0.139 + lift + 0.001 * gaze
  rig.b.position.y = 0.139 + lift - 0.001 * gaze
  rig.a.rotation.z = -0.089 * strain
  rig.b.rotation.z = 0.088 * strain
  if (rig.voice) {
    // The bridge of the respirator stays against the nose. Its lower
    // bellows follow the jaw, and relax during an exhalation.
    const opening = clamp(speech, 0, 1)
    rig.voice.rotation.x = 0.014 * inhale + 0.057 * opening + 0.014 * strain
    rig.voice.position.y = 0.085 - 0.0017 * opening - 0.00072 * inhale
    rig.voice.position.z = 0.111 + 0.0011 * opening - 0.0004 * inhale
  }
  grip(rig.left, -1, left)
  grip(rig.right, 1, right)
  return rig
}

export function equipResponders(scene: T.Scene, probe: T.Texture | null, people: Suit[]) {
  const staff = model(scene, 'responders', (kit) => {
    stationFinish(kit, probe)
    const parts = ['Belt', 'Vest', 'Helmet', 'Thigh', 'Shin', 'Boot', 'Arm', 'Sleeve'].map(
      (name) => kit.getObjectByName('Crew' + name) as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>,
    )
    const material = parts[0].material
    material.envMapIntensity = 0.67
    material.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'attribute float visor; varying float gloss;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n gloss=visor;')
      shader.fragmentShader =
        'varying float gloss;\n' +
        shader.fragmentShader
          .replace(
            '#include <map_fragment>',
            `vec3 base=diffuseColor.rgb;
            #include <map_fragment>
            float clean=gloss>7.5 ? .45 : gloss>5.5 && gloss<6.5 ? .69 : .86;
            diffuseColor.rgb=mix(diffuseColor.rgb,base,step(1.5,gloss)*clean);`,
          )
          .replace(
            '#include <normal_fragment_maps>',
            `vec3 skinNormal=normal;
            #include <normal_fragment_maps>
            if(gloss>1.5) normal=normalize(mix(skinNormal,normal,gloss > 2.5 ? .02 : .17));`,
          )
          .replace(
            '#include <metalnessmap_fragment>',
            `
        #include <metalnessmap_fragment>
        if(gloss>7.5){
          // Small knocks break the sheen along brass rails and screw gates.
          roughnessFactor=clamp(roughnessFactor*.63,.23,.52);
          metalnessFactor=.76;
        }else if(gloss>6.5){
          // Raised polycarbonate face shield. Keep the overhead strip
          // reflected in the laminate as the rescuer turns to the key.
          roughnessFactor=.23;
          metalnessFactor=.58;
          vec3 ray=inverseTransformDirection(reflect(-normalize(vViewPosition),normalize(vNormal)),viewMatrix);
          float strip=smoothstep(.0,.08,.095-abs(ray.y-.47-.115*ray.x));
          totalEmissiveRadiance+=vec3(.46,.64,.84)*strip*.55;
        }else if(gloss>5.5){
          roughnessFactor=clamp(roughnessFactor*.74,.31,.58);
          metalnessFactor=.08;
        }else if(gloss>4.5){
          roughnessFactor=.3;
          metalnessFactor=0.;
          totalEmissiveRadiance+=vec3(1.2,1.05,.84)*diffuseColor.rgb;
        }else if(gloss>1.5){
          // Preserve warm skin tones under the helmet. The cornea catches
          // a thin reflection while the cloth receives the weave texture.
          roughnessFactor=gloss > 2.5 ? .37 : .71;
          metalnessFactor=0.;
          totalEmissiveRadiance+=vec3(.082,.075,.068)*diffuseColor.rgb;
        }else{
          roughnessFactor=mix(roughnessFactor,.135,gloss);
          metalnessFactor=mix(metalnessFactor,.73,gloss);
        }`,
          )
    }
    nearFade(material)
    // Only one draw per responder, including the mirrored side. The two
    // passengers keep their own silhouettes and the umbrella prop.
    const layout = [...parts, ...parts.slice(3)]
    const roles: Record<string, string> = { Responder0: 'Tech', Responder1: 'Lead', Responder2: 'Medic' }
    for (const suit of people) {
      if (!suit.medic) continue
      const { mesh } = suit
      const pieces = layout.map((part, i) => bind(part, suit, i, i >= 3 && i < 8))
      let pack: T.BufferGeometry | undefined
      // In older files the badge, lamp and radio are part of the
      // shared suit. Newer pieces replace those fittings only in Dongho.
      if (kit.getObjectByName('CrewLamp')) {
        const role = roles[mesh.name]
        const add = (name: string, joint: number) => {
          const part = kit.getObjectByName('Crew' + name)
          if (part instanceof T.Mesh) pieces.push(bind(part, suit, joint, false))
        }
        if (!role || role === 'Lead') add('Lamp', 2)
        if (!role || role === 'Tech') add('Radio', 1)
        if (!role) add('Badge', 1)
        if (role) {
          add(role + 'Head', 2)
          const equipment = kit.getObjectByName('Crew' + role + 'Vest')
          if (equipment instanceof T.Mesh) {
            pack = bind(equipment, suit, 1, false)
            pieces.push(pack)
          }
        }
      }
      if (kit.getObjectByName('CrewFace')) rigs.set(mesh, articulate(suit, kit, pieces, pack))
      const next = mergeGeometries(pieces)
      mesh.geometry.dispose()
      mesh.material.dispose()
      mesh.geometry = next
      mesh.material = material
      const rig = rigs.get(mesh)
      if (rig && mesh.name === 'Responder1') rig.contact = gloveContact(mesh, rig.left)
    }
    kit.traverse((part) => {
      if (part instanceof T.Mesh) part.geometry.dispose()
    })
  })

  return people.some(person => person.civilian) ? Promise.all([staff, equipPatients(scene, probe, people)]) : staff
}

const digitNames = ['Index', 'Middle', 'Ring', 'Little', 'Thumb']
const handJoints = new Set(digitNames.flatMap((name) => [name, name + 'Mid', name + 'Tip']))

// Blender places the knuckles along each finger. Read their rest positions
// from the inverse bind matrices even if this kit arrives during a gesture.
// Like walker(), the procedural joints use unrotated axes in rest space.
function bindDigits(mesh: Suit['mesh'], source: T.Skeleton, fingers: T.Bone[][]) {
  const previous = mesh.skeleton
  const bones = [...previous.bones]
  const inverses = [...previous.boneInverses]
  const wrist = bones.findIndex((bone) => bone.name === 'WristA')
  for (const name of digitNames) {
    let parent = wrist
    const digit: T.Bone[] = []
    for (const suffix of ['', 'Mid', 'Tip']) {
      const bone = new T.Bone()
      bone.name = name + suffix
      const id = source.bones.findIndex((joint) => joint.name === bone.name)
      const bind = source.boneInverses[id].clone().invert()
      bone.position.setFromMatrixPosition(bind).applyMatrix4(inverses[parent])
      bones[parent].add(bone)
      bone.updateMatrix()
      inverses.push(bone.matrix.clone().invert().multiply(inverses[parent]))
      parent = bones.push(bone) - 1
      digit.push(bone)
    }
    fingers.push(digit)
  }
  mesh.skeleton = new T.Skeleton(bones, inverses)
  previous.dispose()
}

// The same two patients can board the coach without loading the
// whole rescue crew or maintaining a second set of human meshes.
export function equipPatients(
  owner: T.Object3D, probe: T.Texture | null, people: Suit[], farewell?: { value: number },
) {
  // The Blender armature and our pose rig share bind-space landmarks.
  // GLTF may reorder the joints, so translate the palette by bone name.
  // This also preserves a pose already in progress during a slow download.
  return model(owner, 'civilians', (kit) => {
    const swaps = people
      .filter((person) => person.civilian)
      .map(({ mesh, civilian, fingers }) => {
        const source = kit.getObjectByName(civilian!)
        if (!(source instanceof T.SkinnedMesh)) throw Error('Missing patient ' + civilian)
        if (civilian === 'Father' && fingers && source.skeleton.getBoneByName('Index')) {
          bindDigits(mesh, source.skeleton, fingers)
        }
        const reference = mesh.skeleton.bones
        const ids = source.skeleton.bones.map((bone: T.Bone) => {
          // Passenger shares the exported armature, but no vertices of
          // that mesh use the father's digits. Keep its shorter palette.
          if (civilian === 'Passenger' && handJoints.has(bone.name)) return 0
          return reference.findIndex((b) => b.name === bone.name)
        })
        if (ids.includes(-1)) throw Error('Invalid passenger rig')
        return { source, mesh, ids }
      })
    stationFinish(kit, probe)
    // The two patients share an atlas. Only the father wears glasses.
    // Give him a separate uniform while reusing textures and the program.
    const frames = kit.getObjectByName('FatherLenses')
    for (const { source, mesh, ids } of swaps) {
      const indices = source.geometry.getAttribute('skinIndex')
      for (let i = 0; i < indices.count; i++) {
        indices.setXYZW(i, ids[indices.getX(i)], ids[indices.getY(i)], ids[indices.getZ(i)], ids[indices.getW(i)])
      }
      mesh.geometry.dispose()
      mesh.material.dispose()
      mesh.geometry = source.geometry
      const glasses = source.name === 'Father' && frames instanceof T.Mesh
      const shared = glasses && swaps.some(other => other.source !== source && other.source.material === source.material)
      mesh.material = shared ? source.material.clone() : source.material
      patientLight(mesh.material, farewell, glasses)
      nearFade(mesh.material)
      if (source.name === 'Father') {
        const film = spectacles(mesh, kit, mesh.name === 'Jeongho07')
        if (film) nearFade(film)
      }
      source.skeleton.dispose()
    }
  })
}
