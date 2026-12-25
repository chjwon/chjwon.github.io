import * as T from 'three'

export const sunDirection = new T.Vector3(0.383, 0.161, -0.909).normalize()

// Render only the immutable span into a light-space depth texture. Even on
// a moving camera, the arch casts stable shadows without a per-frame pass.
export function sunAtlas(scene: T.Scene, structure: T.BufferGeometry) {
  const shadowScene = new T.Scene()
  const material = new T.MeshDepthMaterial({ side: T.DoubleSide, colorWrite: false })
  shadowScene.add(new T.Mesh(structure, material))
  const light = new T.OrthographicCamera(-32, 32, 29, -12, 1, 185)
  light.position.copy(sunDirection).multiplyScalar(92)
  light.lookAt(0, 0, 0)
  light.updateMatrixWorld()
  const uv = new T.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
  uv.multiply(light.projectionMatrix).multiply(light.matrixWorldInverse)
  const w = 1536,
    h = 1024
  const depth = new T.DepthTexture(w, h, T.UnsignedShortType)
  depth.minFilter = depth.magFilter = T.LinearFilter
  depth.compareFunction = T.LessEqualCompare
  const atlas = new T.WebGLRenderTarget(w, h, { depthTexture: depth, format: T.RedFormat })
  const uniforms = {
    shadowDepth: { value: depth },
    shadowTransform: { value: uv },
    sunRay: { value: sunDirection },
  }
  const original = scene.onBeforeRender
  scene.onBeforeRender = function (renderer, ...args) {
    scene.onBeforeRender = original
    const old = renderer.getRenderTarget(),
      face = renderer.getActiveCubeFace(),
      mip = renderer.getActiveMipmapLevel()
    renderer.setRenderTarget(atlas)
    renderer.clear()
    renderer.render(shadowScene, light)
    renderer.setRenderTarget(old, face, mip)
    original.call(scene, renderer, ...args)
  }
  return {
    uniforms,
    dispose() {
      scene.onBeforeRender = original
      material.dispose()
      atlas.dispose()
    },
  }
}

export type SunUniforms = ReturnType<typeof sunAtlas>['uniforms']

export const visibility = `
  uniform mat4 shadowTransform;
  uniform highp sampler2DShadow shadowDepth;
  uniform vec3 sunRay;
  float sunlight(vec3 p) {
    vec3 uv=(shadowTransform*vec4(p,1.)).xyz;
    if(any(lessThan(uv.xy,vec2(.0))) || any(greaterThan(uv.xy,vec2(1.))))return 1.;
    uv.z-=.00085;
    vec3 r=vec3(.00052,.00078,0.);
    return .25*(texture(shadowDepth,uv+r.xyz)+texture(shadowDepth,uv-r.xyz)+
                texture(shadowDepth,uv+vec3(r.x,-r.y,0.))+texture(shadowDepth,uv-vec3(r.x,-r.y,0.)));
  }
`
