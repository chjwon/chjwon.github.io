import * as T from 'three'
import { bridgeSteps, clamp, type Mission } from './mission'

// Each suspended inspection cage tears away from its last hanger. The
// leading edge swings down first. Arrest the rotation on the skid at
// contact, then compress the jack without shifting the walkable top.
export function landCage(group: T.Group, index: number, age: number) {
  const [x, z, w, h, d] = bridgeSteps[index]
  const top = 1.16 + 17.9 * (1 - (z / 48) ** 2)
  const t = clamp(1 + age / 0.93)
  const swing = Math.sin(Math.PI * t)
  const side = index % 2 ? -1 : 1
  const f = t * (0.47 + 0.53 * t)
  const drop = (top - h) * (1 - f)
  const release = T.MathUtils.smoothstep(t, 0.02, 1)
  const rock = age > 0 && age < 0.55 ? Math.exp(-10.2 * age) * Math.sin(age * 28) : 0
  const pitch = (0.25 + 0.13 * side) * swing - 0.049 * rock
  const bank = side * ((0.45 - 0.063 * index) * swing + 0.06 * rock)
  // Small settling oscillation, pivoting on alternating corners so the
  // feet contact the road instead of bouncing the entire assembly.
  const tip = age > 0 ? 0.5 * (w * Math.abs(Math.sin(bank)) + d * Math.abs(Math.sin(pitch))) : 0
  group.position.set(x + (8.65 - x) * (1 - release), drop + tip, z + (0.31 + 0.19 * index) * swing)
  group.rotation.set(pitch, -0.35 * swing + side * 0.038 * rock, bank)
  group.scale.y = 1 - tip / h
}

// The inspection arrows are arrays behind laminated glass. A soft light
// chase follows the bearing painted into the actual tread, independent of
// the camera. At distance integrate the louvres to avoid moiré on the deck.
export function approachLighting(paint: T.MeshPhongMaterial, glass: T.MeshBasicMaterial, index: number) {
  const [x, z, w, h, d] = bridgeSteps[index]
  const [nx, nz] = bridgeSteps[index + 1] ?? [x, z - 1]
  const course = new T.Vector2(nx - x, nz - z).normalize()
  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  const energy = new T.Vector3()
  const uniforms = {
    tread: { value: new T.Vector3(w * 0.5, h, d * 0.5) },
    directionXZ: { value: course },
    pulse: { value: energy },
    glassTint: { value: index === 2 ? new T.Vector3(1, 0.62, 0.26) : new T.Vector3(0.1, 1, 0.74) },
  }
  const lighting = `
    uniform vec3 pulse,tread,glassTint;
    uniform vec2 directionXZ;
    float chase(vec2 p){
      float delta=pulse.y-dot(p,directionXZ);
      return exp(-3.6*delta*delta)*pulse.z;
    }
  `
  const standard = paint.onBeforeCompile
  paint.onBeforeCompile = (shader, renderer) => {
    standard.call(paint, shader, renderer)
    Object.assign(shader.uniforms, uniforms)
    shader.fragmentShader = lighting + shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      float beneath=tread.y-local.y;
      vec2 margins=tread.xz-abs(local.xz);
      float wall=min(margins.x,margins.y);
      float rail=1.-smoothstep(.0,.225,abs(wall-.284)+max(.0,beneath));
      float spill=exp(-8.*abs(beneath-.09))*(1.-smoothstep(.02,.15,wall));
      float wet=smoothstep(.3,.68,dirt.r*.6+.4*wear);
      outgoingLight+=glassTint*(.054+.073*wet)*(pulse.x+.67*chase(local.xz))*(rail+spill);
      #include <opaque_fragment>
    `,
    )
  }
  glass.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = 'varying vec3 inset;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n inset=position;',
    )
    shader.fragmentShader = lighting + 'varying vec3 inset;\n' + shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      vec2 uvCell=inset.xz*31.;
      vec2 q=fract(uvCell)-.5;
      float core=1.-smoothstep(.23,.52,length(q));
      float blend=smoothstep(.2,.83,length(fwidth(uvCell)));
      float lens=mix(.19+1.68*core,1.,blend);
      float crest=chase(inset.xz);
      outgoingLight*=lens*(pulse.x+crest*.94);
      outgoingLight+=crest*.17*glassTint;
      #include <opaque_fragment>
    `,
    )
  }
  glass.color.setScalar(1)
  return (m: Mission, age: number) => {
    const next = m.stepIndex + 1
    const contact = T.MathUtils.smoothstep(age, 0.04, 0.22)
    const active = !!m.boss && index === next
    const preview = m.transforming && age > 0 && age < 0.58
    const sweep = !calm.matches && (preview || active || index === m.stepIndex)
    const phase = preview ? age / 0.58 : (Math.max(0, age - 0.58) * 0.68) % 1
    const power = !m.boss ? 0.12 : active ? 1.47 : index === m.stepIndex ? 0.88 : index < next ? 0.24 : 0.48
    energy.set(power * contact, -3.1 + 7.4 * phase, sweep && m.boss ? contact : 0)
  }
}
