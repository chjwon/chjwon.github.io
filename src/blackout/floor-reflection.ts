import type { Object3D } from 'three'

// The scope uses the same eye and attitude as the main view, immediately
// after it. Its narrower frustum fits inside the first projection. Retain
// both the reflection texture and its projective matrix for that second pass.
export function mainReflection(floor: Object3D): Object3D['onBeforeRender'] {
  const draw = floor.onBeforeRender
  return (renderer, scene, camera, ...rest) => {
    if (!camera.userData.scopeView) draw.call(floor, renderer, scene, camera, ...rest)
  }
}
