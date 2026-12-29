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
  depth.minFilter = depth.magFilter = T.NearestFilter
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

// Linear filtering of depth comparisons is driver dependent. Use a
// quadratic B-spline on nine exact lookups for stable edges while moving.
// The guard lets the bridge's fog pass use both shadow maps together.
export const shadowFilter = `
#ifndef BLACKOUT_SHADOW_FILTER
#define BLACKOUT_SHADOW_FILTER
float filteredShadow(highp sampler2DShadow depthMap,vec3 uv){
  vec2 size=vec2(textureSize(depthMap,0));
  vec2 t=uv.xy*size;
  vec2 f=fract(t);
  vec2 a=.5*(1.-f)*(1.-f), b=.5*f*f;
  vec3 wx=vec3(a.x,1.-a.x-b.x,b.x);
  vec3 wy=vec3(a.y,1.-a.y-b.y,b.y);
  vec2 corner=floor(t)-.5;
  float value=0.;
  for(int j=0;j<3;j++){
    for(int i=0;i<3;i++){
      vec2 tap=(corner+vec2(float(i),float(j)))/size;
      value+=wx[i]*wy[j]*texture(depthMap,vec3(tap,uv.z));
    }
  }
  return value;
}
#endif
`

export const visibility = `
  ${shadowFilter}
  uniform mat4 shadowTransform;
  uniform highp sampler2DShadow shadowDepth;
  uniform vec3 sunRay;
  float sunlight(vec3 p) {
    vec3 uv=(shadowTransform*vec4(p,1.)).xyz;
    if(any(lessThan(uv.xy,vec2(.0))) || any(greaterThan(uv.xy,vec2(1.))))return 1.;
    uv.z-=.00085;
    return filteredShadow(shadowDepth,uv);
  }
`
