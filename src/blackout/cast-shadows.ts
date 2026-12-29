import * as T from 'three'
import { shadowFilter, sunDirection } from './bridge-sun'
import type { Mission } from './mission'

// A short-range light frustum for moving actors. The station and the bridge
// retain the cheaper baked visibility of the structure beyond its perimeter.
// The world runs its own depth compositor because most scenery has custom
// shaders. The same filter therefore darkens concrete, clothing and vehicles.
const resolution = 1024
const key = [
  new T.Vector3(0, 1, 0),
  new T.Vector3(6, 12, 3).normalize(),
  new T.Vector3(-5, 6, -3).normalize(),
  new T.Vector3(-4, 4, 3).normalize(),
  new T.Vector3(2, 5, 6).normalize(),
  sunDirection,
]
export function movingShadows() {
  const material = new T.MeshDepthMaterial({ colorWrite: false, side: T.DoubleSide })
  const depth = new T.DepthTexture(resolution, resolution, T.UnsignedShortType)
  depth.minFilter = depth.magFilter = T.NearestFilter
  depth.compareFunction = T.LessEqualCompare
  const map = new T.WebGLRenderTarget(resolution, resolution, { depthTexture: depth, format: T.RedFormat })
  const light = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 94)
  light.layers.set(7)
  const transform = new T.Matrix4()
  const ndc = new T.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
  const center = new T.Vector3()
  const inverse = new T.Quaternion()
  const uniforms = {
    actorDepth: { value: depth },
    actorProjection: { value: transform },
    actorLight: { value: new T.Vector4() },
  }
  function render(
    renderer: T.WebGLRenderer,
    scene: T.Scene,
    camera: T.PerspectiveCamera,
    m: Mission,
  ) {
    const chapter = m.chapter
    const dir = key[chapter]
    const outdoor = chapter >= 4
    const r = chapter === 5 ? 22 : outdoor ? 17 : 12
    uniforms.actorLight.value.set(dir.x, dir.y, dir.z, m.range ? 0 : chapter === 5 ? 0.63 : 0.46)
    light.left = light.bottom = -r
    light.right = light.top = r
    light.updateProjectionMatrix()
    light.position.copy(dir)
    light.lookAt(0, 0, 0)
    // Snap the light origin in light space to avoid crawling subpixel
    // shadow edges during a camera pan. Follow the cutscene camera too.
    camera
      .getWorldDirection(center)
      .multiplyScalar(r * 0.57)
      .add(camera.position)
    const step = (2 * r) / resolution
    center
      .applyQuaternion(inverse.copy(light.quaternion).invert())
      .divideScalar(step)
      .round()
      .multiplyScalar(step)
      .applyQuaternion(light.quaternion)
    light.position.multiplyScalar(46).add(center)
    light.updateMatrixWorld()
    transform.copy(ndc).multiply(light.projectionMatrix).multiply(light.matrixWorldInverse)
    const override = scene.overrideMaterial,
      background = scene.background
    renderer.setRenderTarget(map)
    renderer.clear()
    if (m.range) return
    try {
      scene.background = null
      scene.overrideMaterial = material
      renderer.render(scene, light)
    } finally {
      scene.overrideMaterial = override
      scene.background = background
    }
  }
  return {
    material,
    uniforms,
    prime(renderer: T.WebGLRenderer, scene: T.Scene) {
      // Compile with the light's layer mask and shadow target. Using
      // the player's lamps here creates an unused program variant.
      const prior = renderer.getRenderTarget()
      const plain = new T.Mesh(undefined, material)
      const batch = new T.InstancedMesh(plain.geometry, material, 1)
      try {
        renderer.setRenderTarget(map)
        renderer.compile(plain, light, scene)
        renderer.compile(batch, light, scene)
        batch.setColorAt(0, new T.Color())
        renderer.compile(batch, light, scene)
      } finally {
        renderer.setRenderTarget(prior)
        batch.dispose()
        plain.geometry.dispose()
      }
    },
    render,
    dispose() {
      map.dispose()
      material.dispose()
    },
  }
}
export const actorShadows = `
  ${shadowFilter}
  uniform highp sampler2DShadow actorDepth;
  uniform mat4 actorProjection;
  uniform vec4 actorLight;
  float actorShade(vec3 p,vec3 n) {
    if(actorLight.w==0.)return 1.;
    float cosine=dot(n,actorLight.xyz);
    // Receiver offset increases on grazing facets to prevent striping.
    vec3 q=(actorProjection*vec4(p+n*(.009+.017*(1.-abs(cosine))),1.)).xyz;
    vec3 edge=abs(q-.5);
    float fade=1.-smoothstep(.39,.49,max(edge.x,max(edge.y,edge.z)));
    if(fade<=0.)return 1.;
    q.z-=.00037;
    float lit=filteredShadow(actorDepth,q);
    return 1.-fade*(1.-lit)*actorLight.w*(.39+.61*smoothstep(-.09,.61,cosine));
  }
`
