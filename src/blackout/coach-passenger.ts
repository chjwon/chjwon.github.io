import * as T from 'three'
import type { StageParts } from './asset'
import type { CoachHit } from './mission'
import { interludes, shotSeconds } from './story'
import { expression, focusEyes, shapeLids } from './expression'
import { articulate, speechAt } from './articulation'
import { walker } from './evacuees'
import { equipPatients } from './responder'

const { smoothstep: ease, lerp, clamp } = T.MathUtils
const up = new T.Vector3(0, 1, 0)
const facing = new T.Quaternion(1, 0, 0, 0)
// Cached models with a single wrist carry a rigid fist. Open it once
// on the coach's copy of the Blender mesh. Preserve the webs between the
// fingers and fan the thumb out so its nail clears the index finger.
function openPalm(mesh: T.SkinnedMesh, wrist: T.Bone) {
  const joint = mesh.skeleton.bones.indexOf(wrist)
  const origin = new T.Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[joint].clone().invert())
  const { position, skinIndex, normal } = mesh.geometry.attributes
  const p = new T.Vector3()
  const n = new T.Vector3()
  const u = new T.Vector3()
  const v = new T.Vector3()
  const { clamp } = T.MathUtils
  function open(out: T.Vector3) {
    const x = out.x - origin.x
    const y = origin.y - out.y
    const z = out.z - origin.z
    const thumb = ease(z + 0.4 * x, 0.042, 0.055) * ease(y, 0.018, 0.07) * (1 - ease(y, 0.097, 0.124))
    const little = clamp((0.029 - z) / 0.06, 0, 1)
    const length = clamp((y - 0.081) / (0.087 - 0.028 * little ** 4), 0, 1)
    const curl = (0.0025 + 0.02 * little ** 1.3) * length ** 2
    const base = clamp(y, 0, 0.062)
    // Ease out the palm slope across the knuckles and compress the pads.
    const arch = 0.55 * (base - 0.005 * Math.max(0, 1 - Math.abs(y - 0.062) / 0.02) ** 2)
    const depth = x + (arch - curl) * (1 - thumb)
    out.x = origin.x + (depth < 0.042 ? depth : 0.042 + 0.003 * Math.tanh((depth - 0.042) / 0.003))
    out.y += 0.13 * base * (1 - thumb)
    out.z += 0.019 * thumb * ease(y, 0.02, 0.088)
    return out
  }
  for (let i = 0; i < position.count; i++) {
    if (skinIndex.getX(i) !== joint) continue
    p.fromBufferAttribute(position, i)
    n.fromBufferAttribute(normal, i)
    // Transport the original tangent plane without touching face normals.
    u.set(0, Math.abs(n.y) < 0.9 ? 1 : 0, Math.abs(n.y) < 0.9 ? 0 : 1).cross(n).normalize()
    v.crossVectors(n, u)
    open(u.multiplyScalar(0.00005).add(p))
    open(v.multiplyScalar(0.00005).add(p))
    open(p)
    n.crossVectors(u.sub(p), v.sub(p)).normalize()
    position.setXYZ(i, p.x, p.y, p.z)
    normal.setXYZ(i, n.x, n.y, n.z)
  }
}

// Solve the wrist in the coach's frame, independent of its suspension.
// Keep the forearm from twisting through the glass as the shoulders rise.
// The modeled inside face is at 1.309 m (1.30859 m on the compressed mesh).
function poseNearArm(person: ReturnType<typeof walker>) {
  const { mesh, limbs, hips, body, wrists } = person
  const { arm, forearm } = limbs[0]
  const joint = new T.Matrix4()
  const chest = new T.Vector3()
  const axis = new T.Vector3()
  const align = new T.Quaternion()
  const shoulder = new T.Vector3()
  const fore = new T.Vector3()
  const elbow = new T.Vector3()
  const root = new T.Quaternion()
  const upper = new T.Quaternion()
  const lower = new T.Quaternion()
  const wrist = new T.Quaternion()
  const roll = new T.Euler()
  const palm = new T.Quaternion()
  const a = -forearm.position.y * mesh.scale.x
  const b = -wrists[0].position.y * mesh.scale.x
  return (weight: number, t: number, protect = false, side = 0, thanks = 0) => {
    if (!weight) return
    mesh.updateMatrix()
    hips.updateMatrix()
    body.updateMatrix()
    joint.multiplyMatrices(mesh.matrix, hips.matrix).multiply(body.matrix)
    shoulder.copy(arm.position).applyMatrix4(joint)
    if (protect) {
      // Turn the back of the hand towards the pane to shelter his temple.
      // Trace the wrist from its folded position, curving clear of the
      // scarf. A repair brings the hand to his chest, following his breath.
      palm.setFromEuler(roll.set(-0.91 + 0.22 * weight - 0.44 * thanks, 0, Math.PI + 0.08 + 0.056 * thanks, 'XYZ'))
      root.copy(mesh.quaternion).multiply(hips.quaternion).multiply(body.quaternion)
      upper.copy(root).multiply(arm.quaternion)
      lower.copy(upper).multiply(forearm.quaternion)
      wrist.copy(lower).multiply(wrists[0].quaternion)
      elbow.copy(forearm.position).multiplyScalar(mesh.scale.x).applyQuaternion(upper)
      fore.copy(wrists[0].position).multiplyScalar(mesh.scale.x).applyQuaternion(lower)
      axis.set(1.148, 1.769, 1.419 - 0.061 * side)
      axis.lerp(chest.set(-0.11, 0.361, 0.2475).applyMatrix4(joint), thanks)
      fore.add(elbow).add(shoulder).lerp(axis, weight)
      fore.x += (0.27 - 0.191 * thanks) * weight * (1 - weight)
      elbow.normalize().lerp(axis.set(0, -1, 0.61), weight)
    } else {
      // Lead with the elbow and lift clear of the scarf before extending.
      // Interpolating the two joint rotations all the way to the pane
      // sweeps the knuckles through it halfway through the arc.
      const extend = ease(weight, 0.26, 1)
      // The fingertips arrive with the knock. Roll the heel down behind
      // them and lift the fingers clear before drawing the elbow back.
      const lead = 0.18 * (1 - ease(t, 1.76, 2.86))
      const releaseTips = 0.23 * ease(t, 4.81, 5.34)
      const brace = ease(t, 3.46, 3.78) - ease(t, 4.58, 4.84)
      palm.setFromEuler(roll.set(Math.PI + 0.028 * brace, 0, releaseTips - lead, 'ZXY'))
      // Make room for curled fingertips as the palm comes up. The
      // fingers straighten during this last part of the reach.
      const cup = person.fingers.length ? ease(t, 1.51, 1.96) - ease(t, 2.02, 2.42) : 0
      fore.set(
        1.075 + extend * (0.1927 - 0.136 * Math.sin(lead)) - 0.047 * cup,
        1.489 + weight * 0.385 + Math.sin(t * 4) * 0.003 * (1 - extend),
        1.406 + 0.102 * weight,
      )
      elbow.set(0, -1, 0.26)
    }
    fore.sub(shoulder)
    const d = Math.min(a + b - 0.001, fore.length())
    const mid = (d * d + a * a - b * b) / (2 * d)
    fore.normalize()
    elbow.addScaledVector(fore, -elbow.dot(fore)).setLength(Math.sqrt(Math.max(0, a * a - mid * mid)))
    elbow.addScaledVector(fore, mid)
    fore.multiplyScalar(d).sub(elbow)
    elbow.normalize()
    fore.normalize()
    if (protect) {
      // Swing each segment from its resting roll. Keep the wrist in
      // coach space so the palm turns once as he tucks his head.
      upper.premultiply(align.setFromUnitVectors(axis.set(0, -1, 0).applyQuaternion(upper), elbow))
      lower.premultiply(align.setFromUnitVectors(axis.set(0, -1, 0).applyQuaternion(lower), fore))
      arm.quaternion.copy(upper).premultiply(root.invert())
      forearm.quaternion.copy(lower).premultiply(upper.invert())
      wrists[0].quaternion.copy(wrist.slerp(palm, weight)).premultiply(lower.invert())
      return
    }
    lower.setFromUnitVectors(up, fore).multiply(facing)
    upper.setFromUnitVectors(fore, elbow).multiply(lower)
    lower.premultiply(root.copy(upper).invert())
    root.copy(mesh.quaternion).multiply(hips.quaternion).multiply(body.quaternion)
    // Blend the palm in coach space. Blending each successive joint
    // independently compounds the angular speed at the fingertips.
    wrist.copy(root).multiply(arm.quaternion).multiply(forearm.quaternion).multiply(wrists[0].quaternion)
    upper.premultiply(root.invert())
    const release = ease(weight, 0, 0.85)
    arm.quaternion.slerp(upper, release)
    forearm.quaternion.slerp(lower, release)
    root.invert().multiply(arm.quaternion).multiply(forearm.quaternion)
    wrists[0].quaternion.copy(wrist.slerp(palm, release)).premultiply(root.invert())
  }
}

// The fingertips spread while the forearm rises. Uncurl each chain
// from the knuckle out, with a small extension just before contact.
// Blend from a fresh walking pose, so seeking and pausing are exact.
const landing = [2.66, 2.5, 2.61, 2.81, 2.89]
const peel = [5.23, 5.28, 5.16, 5.07, 5.12]
function wave(t: number, fingers: T.Bone[][]) {
  for (let j = 0; j < fingers.length; j++) {
    const [base, middle, tip] = fingers[j]
    const arrive = landing[j]
    const leave = peel[j]
    const fan = ease(t, arrive - 0.99, arrive - 0.29) - ease(t, leave - 0.03, leave + 0.69)
    const extend = ease(t, arrive - 0.79, arrive - 0.21) - ease(t, leave - 0.06, leave + 0.54)
    const spread = ease(t, arrive - 0.67, arrive - 0.16) - ease(t, leave - 0.12, leave + 0.46)
    const brush = ease(t, arrive - 0.61, arrive - 0.3) - ease(t, arrive - 0.28, arrive)
    const recoil = ease(t, leave - 0.31, leave + 0.02) - ease(t, leave + 0.02, leave + 0.35)
    base.rotation.x *= 1 - fan
    base.rotation.y *= 1 - fan
    base.rotation.z = base.rotation.z * (1 - fan) - 0.07 * brush - 0.055 * recoil
    middle.rotation.x *= 1 - extend
    middle.rotation.z = middle.rotation.z * (1 - extend) - 0.037 * brush
    tip.rotation.z = tip.rotation.z * (1 - spread) - 0.051 * brush - 0.087 * recoil
  }
}

// A warm overhead diffuser and light returning off the rain-damp glass.
// Keep these contributions on the occupant so they don't light the street.
function cabinLight(material: T.MeshStandardMaterial, lamp: { value: number }) {
  const key = material.customProgramCacheKey()
  const before = material.onBeforeCompile
  material.customProgramCacheKey = () => key + '-passenger07'
  material.onBeforeCompile = (s, renderer) => {
    before.call(material, s, renderer)
    s.uniforms.recognition = lamp
    s.vertexShader =
      'varying vec3 cabinLight;uniform float recognition;\n' +
      s.vertexShader.replace(
        '#include <skinning_vertex>',
        `
        #include <skinning_vertex>
        vec3 n=normalize(objectNormal);
        float lit=max(dot(n,vec3(.74,.62,.26)),0.);
        float beam=max(dot(n,vec3(-.72,-.13,.66)),0.);
        float fall=smoothstep(.95,1.72,transformed.y);
        cabinLight=(vec3(1.18,.72,.37)*lit*lit+vec3(.044,.056,.076))*(.2+fall)
          +recognition*beam*vec3(.48,.51,.59);
        `,
      )
    s.fragmentShader =
      'varying vec3 cabinLight;\n' +
      s.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n totalEmissiveRadiance+=cabinLight*diffuseColor.rgb;',
      )
  }
}

export function coachPassenger(detail: T.Group, probe: T.Texture | null, stage?: StageParts) {
  const person = walker(1)
  const { mesh, body, head, limbs, face, wrists } = person
  const reach = poseNearArm(person)
  const lamp = { value: 0 }
  const farewell = { value: -1 }
  mesh.name = 'Jeongho07'
  mesh.position.set(0.802, 0.506, 1.243)
  mesh.rotation.y = Math.PI / 2
  mesh.layers.disable(7)
  mesh.visible = false
  // The cabin and passenger arrive independently. Give the final
  // skinned material its own turn in the link queue if the bus was
  // submitted first. A seat keeps the pose-driven visibility separate.
  const seat = new T.Group()
  seat.add(mesh)
  detail.add(seat)
  const ready = equipPatients(detail, probe, [person], farewell).then(() => {
    if (mesh.material instanceof T.MeshStandardMaterial) {
      if (!person.fingers.length) openPalm(mesh, wrists[0])
      cabinLight(mesh.material, lamp)
      // The stage restores visibility when the skinned program is ready.
      stage?.([seat], () => { seat.visible = true })
    }
  })
  function update(
    camera: T.PerspectiveCamera,
    time: number,
    seconds: number,
    _recoil: number,
    loaded: boolean,
    hits: readonly CoachHit[] = [],
    repairAt = -1,
  ) {
    const bus = detail.parent!
    const x = camera.position.x - bus.position.x
    const z = camera.position.z - bus.position.z - 1.245
    // A passenger is only visible through the right window. Avoid the
    // extra skinning pass behind the coach and in distant boss fights.
    mesh.visible = loaded && x > 1.26 && x * x + z * z < 16 ** 2
    if (!mesh.visible || !face) return
    farewell.value = seconds
    const line = seconds >= 0
    const t = line ? seconds : time
    // Hold eye contact through the upward half of the nod.
    const find = line ? ease(t, 0.18, 1.04) - ease(t, 5.36, 5.96) : 0
    const lift = line ? ease(t, 1.24, 2.5) - ease(t, 4.94, 6.58) : 0
    const nearby = line ? 0 : (1 - ease(Math.abs(z), 0.53, 2)) * (1 - ease(x, 2, 5.2))
    const watch = find + nearby
    // The fast blink precedes the duck. The arm stays up while he
    // opens his eyes. Take the strongest motion on overlapping hits,
    // averaging the directions to avoid snapping on a second strike.
    let flinch = 0, tuck = 0, guard = 0, fear = 0, side = 0, mass = 0
    if (!line && time > 0) {
      for (const hit of hits) {
        const age = time - hit.at
        if (age < 0 || age > 1.35) continue
        const near = hit.x > 0 ? 1 : 0.67
        const strength = near * (hit.heavy ? 1 : 0.76) * (hit.y > 1.61 ? 1 : 0.91)
        const turn = strength * (ease(age, 0.05, 0.24) - ease(age, 0.39, 1.01))
        side += turn * clamp((hit.z - 1.24) / 1.12, -1, 1)
        mass += turn
        flinch = Math.max(flinch, ease(age, 0.023, 0.087) - ease(age, 0.16, 0.29))
        tuck = Math.max(tuck, strength * (ease(age, 0.03, 0.215) - ease(age, 0.29, 0.87)))
        guard = Math.max(guard, strength * (ease(age, 0.065, 0.39) - ease(age, 0.49, 1.13)))
        fear = Math.max(fear, strength * (ease(age, 0.05, 0.21) - ease(age, 0.68, 1.35)))
      }
    }
    side /= Math.max(1, mass)
    const age = !line && repairAt >= 0 ? time - repairAt : -1
    const relief = (ease(age, 0.04, 0.56) - ease(age, 0.81, 1.42)) * (1 - fear)
    const nod = (ease(age, 0.12, 0.37) - ease(age, 0.39, 0.8)) * (1 - fear)
    const thanks = relief * nearby
    lamp.value = 0.12 + 0.68 * watch + 0.22 * guard
    person.pose(0, false, 0, t)
    const breath = Math.sin(2.43 * t)
    body.rotation.set(0.025 + 0.128 * lift + 0.014 * breath + 0.068 * tuck + 0.023 * nod, -0.04 * find, 0.082 - 0.048 * find)
    const yaw = T.MathUtils.clamp(-Math.atan2(z, Math.max(0.3, x - 0.86)), -0.71, 0.71)
    head.rotation.set(
      0.41 - 0.48 * watch + 0.023 * breath - 0.085 * lift,
      lerp(0.16, yaw, watch),
      -0.186 + 0.09 * watch,
    )
    if (!line) {
      // Meet the actual standing or crouching player before the eyes
      // fine-tune their aim. Keep the window close-up on its own clock.
      const pitch = Math.atan2(bus.position.y + 1.92 - camera.position.y, Math.hypot(x - 0.91, z))
      head.rotation.x = lerp(0.41, clamp(pitch, -0.45, 0.55) - 0.06, watch) + 0.023 * breath
      head.rotation.x += 0.26 * tuck + 0.247 * nod - 0.094 * relief
      head.rotation.y += 0.291 * side
      head.rotation.z += 0.12 * side
      person.hips.position.y -= 0.036 * tuck
      body.rotation.y += 0.164 * side
      body.rotation.z -= 0.148 * side
    }
    const touch = line ? ease(t, 3.32, 3.43) - ease(t, 3.99, 4.14) : 0
    const glance = line ? ease(t, 2.04, 2.16) - ease(t, 2.5, 2.79) + touch : 0
    if (line) {
      const blink = ease(t, 1.18, 1.24) - ease(t, 1.32, 1.46)
        + ease(t, 2.56, 2.617) - ease(t, 2.64, 2.76)
        + ease(t, 4.04, 4.112) - ease(t, 4.178, 4.37)
      const doubt = ease(t, 0.74, 1.31) - ease(t, 1.65, 2.53)
      const strain = ease(t, 3.69, 4.1) - ease(t, 4.34, 4.97)
      face.eyes.scale.y = 1 - 0.12 * strain
      shapeLids(face, blink, glance, 0.84 * doubt + 0.94 * strain)
      // Her glove lands after his palm. The eyes lead, then the chin
      // follows. He answers her promise with a single, slow nod.
      const follow = ease(t, 3.42, 3.81) - ease(t, 4.05, 4.52)
      const agree = ease(t, 4.52, 4.84) - ease(t, 4.92, 5.38)
      head.rotation.y -= 0.208 * follow
      head.rotation.x += 0.061 * follow + 0.142 * agree
      head.rotation.z -= 0.042 * strain + 0.038 * agree
    }
    face.eyes.scale.y *= (0.49 + 0.49 * watch) * (1 - 0.9998 * flinch) * (1 - 0.37 * fear)
    face.gaze.position.x += 0.0026 * yaw * watch
    face.brows.position.y += 0.0021 * find
    face.browB.position.y += 0.0013 * find
    if (fear || relief) {
      expression(face.muscles, 0.73 * relief, 0.84 * fear)
      face.jaw.rotation.x += 0.083 * fear
      face.brows.position.y += 0.0022 * relief - 0.0029 * tuck
      face.browB.position.y += 0.0014 * relief - 0.002 * tuck
    }
    if (line) {
      // A glance at the hand on the glass, then back to her light.
      const smile = ease(t, 2.65, 3.33) - ease(t, 3.51, 4.04)
      face.eyes.scale.y *= 1 - 0.09 * smile
      face.gaze.position.y -= 0.0017 * glance
      face.gaze.position.x += 0.0022 * glance
      face.lips.scale.x += 0.04 * smile
      const answer = ease(t, 4.33, 4.97) - ease(t, 5.34, 5.92)
      const press = ease(t, 3.97, 4.34) - ease(t, 4.49, 4.94)
      face.jaw.rotation.x *= 1 - press
      face.lips.scale.x += 0.075 * answer - 0.043 * press
      face.lips.position.y += 0.00076 * answer - 0.00057 * press
      face.eyes.scale.y *= 1 - 0.14 * answer
      expression(face.muscles, 0.63 * smile + 0.98 * answer, 0.48 * (1 - find) + 0.19 * glance)
      face.browB.position.y -= 0.0018 * glance
      head.rotation.z -= 0.048 * smile
      articulate(face, speechAt(interludes[4][0], t, shotSeconds))
    }
    for (const { thigh, shin } of limbs) {
      thigh.rotation.x = -1.13
      shin.rotation.x = 1.51
    }
    // Rest the folded yellow umbrella upright against the opposite arm.
    limbs[1].arm.rotation.set(-0.23, 0.06, 0.19)
    limbs[1].forearm.rotation.x = -1.48
    wrists[1].rotation.set(1.58 - body.rotation.x, 0, -0.17)
    // A little more room under the cuff keeps the hand outside the
    // seated coat. An incoming round takes precedence over the nod.
    if (!line) limbs[0].arm.rotation.x -= 0.158
    const raised = guard + thanks * (1 - guard)
    reach(lift || raised, t, raised > 0, side, raised ? 1 - guard / raised : 0)
    if (raised) {
      for (const [j, [base, middle, tip]] of person.fingers.entries()) {
        base.rotation.z *= 1 - 0.66 * raised
        if (j === 4) middle.rotation.x += 0.19 * guard
        else middle.rotation.z += (0.31 + j * 0.04) * guard
        tip.rotation.z += 0.13 * guard
      }
    }
    if (lift && person.fingers.length) wave(t, person.fingers)
    focusEyes(face.gaze, head, camera.position, watch, wrists[0], glance)
  }
  return {
    ready,
    update,
    get detailed() {
      return seat.visible && mesh.material instanceof T.MeshStandardMaterial
    },
  }
}
