import * as T from 'three'
import { holdAppearance, model, releaseModel } from './asset'
import type { PowerUniforms } from './station-lighting'
import { hatchAngle, stopAngle, contactTime } from './blackout'

// Two folding safety chains lie in the side troughs when closed. At
// arrest their end-to-end distance is exactly the sum of the link pitches.
function safety() {
  const hole = 1.78
  const links = 32
  const length = 2 * hole * Math.sin(stopAngle / 2)
  const link = new T.TorusGeometry(0.016, 0.0044, 4, 10)
  link.scale(1.81, 1, 1)
  const mesh = new T.InstancedMesh(
    link,
    new T.MeshStandardMaterial({ color: 0xbcb9a7, metalness: 0.42, roughness: 0.51 }),
    links * 2,
  )
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.boundingSphere = new T.Sphere(new T.Vector3(1, -0.65, 0), 1.7)
  const temp = new T.Object3D()
  const update = (angle: number) => {
    const half = angle * 0.5
    const span = 2 * hole * Math.sin(half)
    const slack = Math.sqrt(Math.max(0, length * length - span * span)) * 0.5
    const x = hole * Math.cos(angle),
      y = -hole * Math.sin(angle)
    const x0 = (hole + x) * 0.5 - slack * Math.cos(half),
      y0 = y * 0.5 + slack * Math.sin(half)
    for (let i = 0; i < links; i++) {
      const f = (i + 0.5) / links
      const start = f < 0.5
      const u = start ? hole : x,
        v = start ? 0 : y
      const t = 2 * Math.min(f, 1 - f)
      temp.rotation.set(i % 2 ? 0.27 : 1.29, 0, Math.atan2(y0 - v, x0 - u), 'ZXY')
      for (let side = 0; side < 2; side++) {
        temp.position.set(u + (x0 - u) * t, v + (y0 - v) * t, side ? 0.276 : -0.276)
        temp.updateMatrix()
        mesh.setMatrixAt(i + links * side, temp.matrix)
      }
    }
    mesh.instanceMatrix.needsUpdate = true
  }
  return { mesh, update }
}

// A short-lived hot plume from the cutout. Draw all billboards as a
// single batch with world-space buoyancy and entrainment at the loose tip.
function smoke() {
  const data = new Float32Array(64 * 64 * 4)
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 64; x++) {
      const i = (x + y * 64) * 4
      const dx = (x - 31.5) / 31.5,
        dy = (y - 31.5) / 31.5
      const radius = Math.hypot(dx, dy)
      data[i] = data[i + 1] = data[i + 2] = 255
      data[i + 3] =
        255 *
        Math.pow(Math.max(0, 1 - radius * radius), 3) *
        (0.73 + 0.19 * Math.sin(x * 0.64 + y * 0.4) + 0.08 * Math.sin(y * 2.2 - x))
    }
  const map = new T.DataTexture(new Uint8Array(data), 64, 64)
  map.magFilter = map.minFilter = T.LinearFilter
  map.needsUpdate = true
  const position = new T.BufferAttribute(new Float32Array(27 * 3), 3)
  const color = new T.BufferAttribute(new Float32Array(27 * 4), 4)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', position)
  geometry.setAttribute('color', color)
  const clouds = new T.Points(
    geometry,
    new T.PointsMaterial({ vertexColors: true, map, size: 1, transparent: true, depthWrite: false }),
  )
  clouds.frustumCulled = false
  clouds.visible = false
  return {
    clouds,
    update(t: number) {
      clouds.visible = t > 0 && t < 2.5
      if (!clouds.visible) return
      for (let i = 0; i < position.count; i++) {
        const age = t - i * 0.018
        const s = Math.max(0, age),
          a = hatchAngle(i * 0.018, false)
        const eddy = Math.sin(i * 5.27 + age) * 0.31
        position.setXYZ(
          i,
          2 * Math.cos(a) - 0.29 * s + eddy * s,
          -2 * Math.sin(a) + 0.17 * s - 0.33 * Math.sin(s * 4.2 + i) * s,
          0.12 + Math.cos(i * 3.5) * s * 0.32,
        )
        const cool = Math.exp(-3.7 * s)
        color.setXYZW(
          i,
          0.071 + cool * 0.88,
          0.132 + cool * 0.245,
          0.164 + cool * 0.08,
          Math.min(1, 14 * s) * Math.exp(-s * 2.6) * 0.21 * (1 - T.MathUtils.smoothstep(t, 1.6, 2.5)),
        )
      }
      position.needsUpdate = color.needsUpdate = true
    },
  }
}
export function createBallast(scene: T.Scene, grid: PowerUniforms) {
  const root = new T.Group(),
    hinge = new T.Group()
  root.name = 'Haejin / L17'
  root.position.set(-4.68, 4.32, 17.57)
  const chain = safety(),
    plume = smoke()
  root.add(hinge, chain.mesh, plume.clouds)
  scene.add(root)
  const canopy = new T.Mesh(new T.BoxGeometry(2, 0.19, 0.56), new T.MeshStandardMaterial({ color: 0x8c989b }))
  canopy.position.set(1, 0.124, 0)
  const plate = new T.Mesh(new T.BoxGeometry(2, 0.103, 0.54), new T.MeshStandardMaterial({ color: 0xb5b09b }))
  plate.position.set(1, -0.042, 0)
  root.add(canopy)
  hinge.add(plate)
  // The socket still glows after the mains go down. Illuminate just this
  // assembly without changing the light count (and recompiling the level).
  const heat = { value: new T.Vector4() }
  function lightMetal(material: T.MeshStandardMaterial) {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.hotTip = heat
      shader.vertexShader =
        'varying vec3 servicePos;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          `
         #include <project_vertex>
         servicePos=(modelMatrix*vec4(transformed,1.)).xyz;
       `,
        )
      shader.fragmentShader =
        'varying vec3 servicePos;uniform vec4 hotTip;\n' +
        shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `
         #include <emissivemap_fragment>
         vec3 delta=servicePos-vec3(-2.68,4.33,17.77);
         vec3 tip=servicePos-vec3(hotTip.xy,17.76);
         vec3 blue=vec3(.71,1.21,1.86)*hotTip.w/(1.+8.*dot(delta,delta));
         vec3 amber=vec3(1.95,.46,.065)*hotTip.z/(1.+6.*dot(tip,tip));
         float edge=pow(1.-abs(dot(normalize(vViewPosition),normal)),3.);
         totalEmissiveRadiance+=(blue+amber+vec3(.024,.053,.083)*(.43+edge))*(diffuseColor.rgb*2.6+vec3(.013+.089*edge));
       `,
        )
    }
  }
  lightMetal(plate.material)
  lightMetal(canopy.material)
  const ready = model(root, 'ballast', (group) => {
    const hatch = group.getObjectByName('Cutout')
    if (!hatch || !group.getObjectByName('Junction')) throw Error('Incomplete L17')
    root.add(group)
    hinge.add(hatch)
    root.remove(canopy)
    hinge.remove(plate)
    releaseModel(canopy)
    releaseModel(plate)
    for (const node of [group, hatch])
      node.traverse((p) => {
        if (p instanceof T.Mesh) lightMetal(p.material)
      })
  })
  const filament = new T.Mesh(new T.SphereGeometry(0.043, 8, 5), new T.MeshBasicMaterial())
  filament.position.set(2.02, -0.092, 0.13)
  hinge.add(filament)
  let last = -1
  return {
    ready,
    root,
    update() {
      const age = (grid.circuit.value.x - 0.326) * (4.4 / 0.53)
      // A slow download must not swap the moving assembly mid-shot.
      holdAppearance(root, age > -1.38 && age < 3.39)
      const reduced = !grid.arcs.value
      const t = reduced ? -1 : age
      const angle = hatchAngle(age, reduced)
      if (last !== angle) {
        last = angle
        hinge.rotation.z = -angle
        chain.mesh.visible = angle > 0.01
        chain.update(angle)
      }
      plume.update(t)
      const glow = t >= 0 && t < 2.45 ? Math.exp(-t * 2.8) + 0.16 * Math.exp(-Math.abs(t - contactTime) * 13) : 0
      const light = glow > 0 ? Math.exp(-t * 7.4) : 0
      filament.visible = glow > 0.006
      filament.material.color.setRGB(6 * glow, 1.3 * glow + 0.45 * light, 0.23 * glow + light)
      heat.value.set(-4.68 + 2 * Math.cos(angle), 4.29 - 2 * Math.sin(angle), glow, light)
      chain.mesh.material.emissive.setRGB(0.27 * glow, 0.078 * glow, 0.025 * glow)
    },
  }
}
