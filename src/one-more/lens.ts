import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import type { Frame, View } from './film'

type XYZ = [number, number, number]
// Camera rail, focal plane and vertical field of view. Positions are in
// metres, in the very same space as the walkable rooms.
type Rail = [start: XYZ, end: XYZ, focus: XYZ, fov: number, roll?: number, aperture?: number]
const rails: Record<View, Rail> = {
  drawing: [[-1.62, 1.182, -2.5], [-1.55, 1.118, -2.55], [-1.506, 0.852, -2.672], 39, -0.035, 1.2],
  pledge: [[-1.409, 1.028, -2.521], [-1.438, 1.009, -2.548], [-1.451, 0.853, -2.621], 33, 0.026, 1.25],
  badge: [[-1.65, 1.04, -2.385], [-1.61, 1.026, -2.453], [-1.553, 0.855, -2.572], 32, -0.084, 1.3],
  receipt: [[-1.237, 1.2, -2.542], [-1.304, 1.13, -2.593], [-1.342, 0.852, -2.668], 43, 0.03, 1],
  alert: [[-1.984, 1.178, -2.125], [-2.11, 1.224, -2.22], [-2.618, 1.157, -2.673], 39, -0.012],
  bolt: [[2.66, 1.157, -1.281], [2.1, 1.218, -1.459], [1.466, 1.214, -3.334], 44, -0.03],
  switch: [[-1.652, 1.376, 0.237], [-1.947, 1.236, 0.199], [-2.56, 1.09, -0.66], 35, 0.025],
  receiver: [[1.482, 1.322, 0.113], [1.054, 1.296, -0.064], [1.131, 1.242, -0.841], 39, -0.022],
  booth: [[0.91, 1.345, 2.53], [0.15, 1.406, 1.831], [1.47, 1.145, -1.19], 44, 0.013],
  gauge: [[2.077, 1.73, 0.297], [2.41, 1.926, 0.141], [2.64, 1.918, -0.756], 36, 0.031],
  valve: [[1.94, 1.038, -1.662], [1.207, 1.197, -1.902], [0.751, 1.278, -3.101], 48, -0.019],
  monitor: [[0.106, 1.19, -0.417], [-0.127, 1.248, -0.517], [-0.54, 1.154, -1.014], 37, -0.026],
  room: [[-0.605, 1.43, 0.241], [-0.132, 1.42, -0.226], [0.123, 1.42, -2.117], 38, 0.012],
  speaker: [[0.349, 1.304, -0.477], [0.217, 1.205, -0.626], [0.123, 0.888, -1.224], 33, 0.066],
  breath: [[-0.164, 1.41, -0.67], [-0.101, 1.486, -0.944], [0.298, 1.552, -2.116], 24, -0.019],
  eyes: [[0.384, 1.613, -1.193], [0.224, 1.647, -1.393], [0.333, 1.66, -2.135], 21, 0.008, 1.28],
  hand: [[0.403, 1.406, -0.78], [0.072, 1.395, -0.964], [0.172, 1.433, -1.81], 23, 0.012, 1.65],
  listen: [[-0.455, 1.38, -0.268], [-0.24, 1.425, -0.39], [0.103, 1.515, -2.182], 26, 0.009],
  exit: [[0.956, 1.414, 0.854], [1.542, 1.454, 0.76], [2.511, 1.29, -1.49], 45, -0.016],
  exchange: [[1.03, 1.233, 0.526], [1.296, 1.37, 0.219], [1.118, 1.246, -1.164], 38, 0.005],
  empty: [[0.259, 1.541, -0.716], [0.09, 1.444, -1.017], [2.67, 0.934, -5.474], 26, 0.005],
  time: [[0.042, 1.196, -0.374], [-0.124, 1.19, -0.536], [-0.54, 1.157, -1.018], 36],
  next: [[-0.138, 1.129, -0.584], [0.116, 1.19, -0.204], [-0.538, 1.182, -1.032], 39, -0.04],
}

const target = new T.Vector3(),
  end = new T.Vector3()
export function direct(camera: T.PerspectiveCamera, frame: Frame, steady: boolean) {
  const [from, to, aim, fov, roll, aperture = 1] = rails[frame.shot.view]
  const u = steady ? 0.54 : 0.22 * frame.fraction + 0.78 * T.MathUtils.smoothstep(frame.fraction, 0, 1)
  camera.position.fromArray(from).lerp(end.fromArray(to), u)
  target.fromArray(aim)
  camera.lookAt(target)
  if (!steady && roll) camera.rotateZ(roll * (1 - u * 0.7))
  // Allow more vertical space in portrait, retaining the subject horizontally.
  const zoom = T.MathUtils.clamp(1.56 / camera.aspect, 1, 2.5)
  camera.fov = T.MathUtils.radToDeg(2 * Math.atan(Math.tan(T.MathUtils.degToRad(fov * 0.5)) * zoom))
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  return { distance: camera.position.distanceTo(target), aperture }
}

export function screenCopy(frame?: Frame): [string, string] | undefined {
  if (!frame) return
  if (frame.shot.view === 'alert')
    return frame.elapsed < 1.65 ? ['시험 047', '02:13:00'] : ['초기화', '02:18:00']
  if (frame.shot.view === 'time')
    return frame.elapsed < 1.28 ? ['시험 중단', '02:18:00'] : ['증언 2건', '02:18:01']
  if (frame.shot.view === 'next') return ['시험 048', '02:13:00']
  if (frame.scene === 4) return ['재생  2', '재실  4']
  if (frame.scene === 'intercom') return ['재생  0', '재실  2']
}

// A depth-dependent lens for the close shots only. Compositing in linear
// light keeps the bright monitor phosphor luminous when it falls out of focus.
export function createLens(renderer: T.WebGLRenderer) {
  const buffer = new T.WebGLRenderTarget(1, 1, {
    type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
    depthTexture: new T.DepthTexture(1, 1),
  })
  const uniforms = {
    plate: { value: buffer.texture },
    depth: { value: buffer.depthTexture },
    pixel: { value: new T.Vector2() },
    focus: { value: 1 },
    aperture: { value: 1 },
    time: { value: 0 },
    limits: { value: new T.Vector2() },
  }
  const material = new T.ShaderMaterial({
    uniforms,
    depthWrite: false,
    depthTest: false,
    vertexShader: `
      varying vec2 v;
      void main() {
        v=uv;
        gl_Position=vec4(position.xy,0.0,1.0);
      }`,
    fragmentShader: `
      uniform sampler2D plate, depth;
      uniform float focus, aperture, time;
      uniform vec2 pixel, limits;
      varying vec2 v;
      float zAt(vec2 p) {
        float d=texture2D(depth,p).r;
        return limits.x*limits.y / (limits.y - d*(limits.y-limits.x));
      }
      void main() {
        float z=zAt(v);
        float r=clamp(abs(1.0-focus/z)*15.0*aperture,0.0,9.0);
        vec3 color=texture2D(plate,v).rgb;
        if (r>0.4) {
          float w=1.0;
          vec2 dir=vec2(1.0,0.0);
          for(int i=0; i<16; ++i) {
            dir=mat2(-.737369,.67549,-.67549,-.737369)*dir;
            vec2 p=v+dir*sqrt((float(i)+.45)/16.0)*pixel*r;
            float weight=smoothstep(.72*z,z,zAt(p))*.8+.2;
            color+=weight*texture2D(plate,p).rgb;
            w+=weight;
          }
          color/=w;
        }
        gl_FragColor=vec4(color,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        float noise=fract(52.982*fract(dot(gl_FragCoord.xy+floor(time*18.0),vec2(.06711,.005838))));
        gl_FragColor.rgb+=(noise-.5)*.029;
      }`,
  })
  const quad = new FullScreenQuad(material)
  const size = new T.Vector2()
  return {
    draw(scene: T.Scene, camera: T.PerspectiveCamera, distance: number, f: number, time: number) {
      renderer.getDrawingBufferSize(size)
      const k = Math.min(1, Math.sqrt(2150000 / (size.x * size.y)))
      buffer.setSize(Math.round(size.x * k), Math.round(size.y * k))
      uniforms.focus.value = distance
      uniforms.aperture.value = f
      uniforms.limits.value.set(camera.near, camera.far)
      uniforms.pixel.value.set(1 / (780 * camera.aspect), 1 / 780)
      uniforms.time.value = time
      renderer.setRenderTarget(buffer)
      renderer.render(scene, camera)
      renderer.setRenderTarget(null)
      quad.render(renderer)
    },
    dispose() {
      buffer.dispose()
      quad.dispose()
      material.dispose()
    },
  }
}
