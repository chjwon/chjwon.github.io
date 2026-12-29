import * as T from 'three'
import type { walker } from './evacuees'

type Walker = ReturnType<typeof walker>
export type Footfall = {
  surface: 'boot' | 'shoe' | 'ramp'
  weight: number
  x: number
  y: number
  z: number
}

const flat = () => 0
const { smoothstep } = T.MathUtils

// A leg must have lifted before it can strike the ground. Loading a new
// mesh, pausing or cutting to the boarding shot cannot fire a stale step.
function footSensor(contactHeight: number) {
  let peak = 0
  let lastX = Infinity, lastZ = Infinity
  return (height: number, x: number, z: number, dt: number) => {
    const jump = Math.hypot(x - lastX, z - lastZ)
    lastX = x
    lastZ = z
    if (dt <= 0 || dt > 0.12 || jump > 0.22 + dt * 15) {
      peak = 0
      return 0
    }
    peak = Math.max(peak, height)
    if (height > contactHeight) return 0
    const force = peak < 0.026 ? 0 : 0.44 + 0.56 * smoothstep(peak, 0.03, 0.21)
    peak = 0
    return force
  }
}

// Three soft contact patches for a planted shoe and a broader shadow
// under the torso. All walkers share a single draw, including the ramp.
export function footing(parent: T.Object3D, party: Walker[], floor: (z: number) => number = flat) {
  const hall = floor !== flat
  const surface = new T.PlaneGeometry(1, 1, hall ? 6 : 1, hall ? 6 : 1).rotateX(-Math.PI / 2)
  const shade = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 p;
      varying float strength;
      void main(){
        vec4 v = instanceMatrix * vec4(position,1.);
        p = uv * 2. - 1.;
        strength = instanceMatrix[1][1];
        ${hall ? `
          // Follow the two breaks in slope. Fade before the open sides
          // of the ramp instead of projecting out onto empty space.
          v.y += .59 * clamp((-v.z-28.4)/1.63,0.,1.);
          if (v.z < -28.4) strength *= 1.-smoothstep(.735,.815,abs(v.x));
        ` : ''}
        gl_Position = projectionMatrix * modelViewMatrix * v;
      }
    `,
    fragmentShader: `
      varying vec2 p;
      varying float strength;
      void main(){
        float r=dot(p,p);
        float opacity = strength * max(0.,exp(-3.4*r)-.0334);
        gl_FragColor=vec4(.001,.002,.003,opacity);
        #include <colorspace_fragment>
      }
    `,
  })
  const mesh = new T.InstancedMesh(surface, shade, party.length * 7)
  mesh.name = 'FootContacts'
  mesh.frustumCulled = false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  parent.add(mesh)
  const matrix = new T.Matrix4()
  const heel = new T.Vector3(), toe = new T.Vector3()
  const impact = new T.Vector3(), tip = new T.Vector3()
  const tracks = party.map(person => ({
    person,
    soles: person.limbs.map(({ foot }) => ({
      // On a grade the outside corner can land a few mm before the centre.
      foot, sense: footSensor(hall ? 0.00025 : 0.005),
      strike: { x: 0, y: 0, z: 0, weight: 0, surface: 'boot' } as Footfall,
    })),
  }))
  const steps: Footfall[] = []

  function patch(x: number, z: number, sin: number, cos: number, w: number, d: number, alpha: number) {
    if (alpha < 0.005) return
    matrix.set(
      w * cos, 0, d * sin, x,
      0, alpha, 0, 0.008,
      -w * sin, 0, d * cos, z,
      0, 0, 0, 1,
    )
    mesh.setMatrixAt(mesh.count++, matrix)
  }

  function update(dt: number) {
    mesh.count = 0
    steps.length = 0
    for (const { person, soles } of tracks) {
      const root = person.mesh
      if (!root.visible || !parent.visible) {
        for (const { sense } of soles) sense(0, Infinity, Infinity, 0)
        continue
      }
      const size = root.scale.x
      const boot = person.medic
      const { x, z } = root.position
      patch(x, z, 0, 1, 1.34 * size, 1.51 * size, 0.48)
      for (const { foot, sense, strike } of soles) {
        foot.updateWorldMatrix(true, false)
        heel.set(0, -person.sole, -0.041).applyMatrix4(foot.matrixWorld)
        toe.set(0, -person.sole, boot ? 0.134 : 0.119).applyMatrix4(foot.matrixWorld)
        const dx = toe.x - heel.x, dz = toe.z - heel.z
        const length = Math.max(0.001, Math.hypot(dx, dz))
        const hx = dx / length, hz = dz / length
        const rear = heel.y - floor(heel.z), front = toe.y - floor(toe.z)
        const heelShade = 1 - smoothstep(rear, 0, 0.096)
        const toeShade = 1 - smoothstep(front, 0, 0.096)
        const w = (boot ? 0.26 : 0.229) * size
        patch(heel.x, heel.z, hx, hz, w, 0.247 * size, heelShade * 0.76)
        patch(toe.x, toe.z, hx, hz, w * 1.14, 0.307 * size, toeShade * 0.74)
        patch(heel.x + dx * 0.5, heel.z + dz * 0.5, hx, hz, 0.32 * size, length * 2.7, 0.26 * (heelShade + toeShade))
        // Shadows centre on the pads, but the strike can be at either
        // edge of a rolling shoe or under its arch at the top hinge.
        let height = Math.min(rear, front)
        let contact = rear < front ? heel : toe
        if (hall) {
          const tread = person.sole > 0.07
          const width = Math.abs(foot.matrixWorld.elements[2]) * (tread ? 0.065 : 0.049)
          impact.set(0, -person.sole, tread ? -0.079 : -0.064).applyMatrix4(foot.matrixWorld)
          tip.set(0, -person.sole, tread ? 0.186 : 0.179).applyMatrix4(foot.matrixWorld)
          impact.z -= width
          tip.z -= width
          height = impact.y - floor(impact.z)
          const forward = tip.y - floor(tip.z)
          let pivot = 0
          if (forward < height) {
            pivot = 1
            height = forward
          }
          if ((tip.z + 30.03) * (impact.z + 30.03) < 0) {
            const lip = (-30.03 - impact.z) / (tip.z - impact.z)
            const arch = T.MathUtils.lerp(impact.y, tip.y, lip) - floor(-30.03)
            if (arch < height) {
              pivot = lip
              height = arch
            }
          }
          contact = impact.lerp(tip, pivot)
        }
        const weight = sense(height, heel.x, heel.z, dt)
        if (!weight) continue
        strike.x = contact.x
        strike.y = contact.y
        strike.z = contact.z
        strike.surface = hall && contact.z < -28.4 && contact.z > -30.12 ? 'ramp' : boot ? 'boot' : 'shoe'
        strike.weight = weight
        steps.push(strike)
      }
    }
    mesh.instanceMatrix.needsUpdate = true
  }
  return { update, steps }
}
