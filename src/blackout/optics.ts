import * as T from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'

// Keep the world in linear light. A small second frustum gives the scope
// its own resolution without softening the peripheral view or the reticle.
export function createOptics(renderer: T.WebGLRenderer) {
  const target = new T.WebGLRenderTarget(1, 1)
  const lens = new T.WebGLRenderTarget(1, 1)
  const bright = new T.WebGLRenderTarget(1, 1, { depthBuffer: false })
  const bloom = bright.clone()
  const optic = new T.PerspectiveCamera(12, 1, 0.04, 200)
  const vertexShader = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}'
  const blur = new T.ShaderMaterial({
    uniforms: { source: { value: target.texture }, stepUV: { value: new T.Vector2() }, extract: { value: true } },
    vertexShader,
    depthTest: false,
    depthWrite: false,
    fragmentShader: `
      varying vec2 v;
      uniform sampler2D source;
      uniform vec2 stepUV;
      uniform bool extract;
      vec3 fetchLight(float offset) {
        vec3 rgb=texture2D(source,v+offset*stepUV).rgb;
        return extract?rgb*smoothstep(.32,.98,max(max(rgb.r,rgb.g),rgb.b)):rgb;
      }
      void main(){
        vec3 c=.2*fetchLight(0.);
        c+=.18*(fetchLight(1.23)+fetchLight(-1.23));
        c+=.13*(fetchLight(2.9)+fetchLight(-2.9));
        c+=.09*(fetchLight(5.2)+fetchLight(-5.2));
        gl_FragColor=vec4(c,1.);
      }`,
  })
  const u = {
    base: { value: target.texture },
    zoom: { value: lens.texture },
    glow: { value: bloom.texture },
    axis: { value: new T.Vector2() },
    aim: { value: 0 },
    lite: { value: false },
    t: { value: 0 },
    pulse: { value: 0 },
    dark: { value: 0 },
    radius: { value: 0 },
    cone: { value: 0 },
  }
  const grade = new T.ShaderMaterial({
    uniforms: u,
    vertexShader,
    depthTest: false,
    depthWrite: false,
    fragmentShader: `
      varying vec2 v;
      uniform sampler2D base,zoom,glow;
      uniform vec2 axis;
      uniform float aim,t,pulse,dark,radius,cone;
      uniform bool lite;
      void main(){
        vec2 q=v-.5;
        vec2 p=q*axis;
        float r=length(p);
        vec3 c=texture2D(base,v).rgb;
        if(!lite) c+=.34*texture2D(glow,v).rgb;
        float a=smoothstep(.80,.99,aim);
        if(a>.0){
          float k=r/radius;
          c*=1.-a*.36;
          if(k<1.12){
            vec2 lp=p/(radius*2.);
            vec3 z=lite?texture2D(base,.5+q/2.45).rgb:texture2D(zoom,.5+lp*(.99-.025*k*k)).rgb;
            z=z*vec3(1.05,1.17,1.14)*(1.-.42*smoothstep(.76,1.,k));
            c=mix(c,z,a*(1.-smoothstep(.99,1.08,k)));
          }
        }
        // A cool toe with a gentle shoulder on the brightest practical lights.
        c=max(vec3(0.),c-.002);
        c*=1.08+.08*pulse;
        c+=vec3(.0018,.004,.006)*exp(-7.*c);
        c=c*(1.04+.28*c)/(1.+.39*c);
        c+=vec3(.16,.077,.024)*pulse*exp(-6.*length(p-vec2(.08,-.12)));
        if(cone>0.){
          float spot=1.-smoothstep(.10,.38,r);
          c*=.35+1.85*spot*cone;
          c+=vec3(.035,.04,.042)*spot*cone;
        }
        c*=1.-dark;
        // Dither the shadow regions to soften quantisation on dark displays.
        float n=fract(52.982*fract(dot(gl_FragCoord.xy+floor(t*24.),vec2(.06711,.00584))))-.5;
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
        gl_FragColor.rgb+=n*.016;
      }`,
  })
  const quad = new FullScreenQuad(grade)
  function resize(w: number, h: number, low: boolean) {
    u.lite.value = low
    u.axis.value.set(w / h, 1)
    const fov = 55 + 18 * Math.max(0, 1 - w / h)
    u.radius.value = 35 / (2 * (138 + 0.64 * 122) * Math.tan(T.MathUtils.degToRad(fov / 2)))
    const samples = low ? 0 : 2
    if (target.samples !== samples) target.dispose()
    target.samples = samples
    target.setSize(w, h)
    const side = low ? 1 : T.MathUtils.clamp(Math.ceil(h * 0.43), 320, 640)
    lens.setSize(side, side)
    bright.setSize(low ? 1 : Math.ceil(w / 4), low ? 1 : Math.ceil(h / 4))
    bloom.setSize(bright.width, bright.height)
  }
  function draw(
    scene: T.Scene,
    camera: T.PerspectiveCamera,
    time: number,
    aim: number,
    flash: number,
    dark: number,
    cone = 0,
  ) {
    renderer.setRenderTarget(target)
    renderer.clear()
    renderer.render(scene, camera)
    if (!u.lite.value) {
      if (aim > 0.8) {
        optic.position.copy(camera.position)
        optic.quaternion.copy(camera.quaternion)
        optic.fov = T.MathUtils.radToDeg(
          2 * Math.atan((Math.tan(T.MathUtils.degToRad(camera.fov * 0.5)) * 2 * u.radius.value) / 2.45),
        )
        optic.updateProjectionMatrix()
        renderer.setRenderTarget(lens)
        renderer.clear()
        renderer.render(scene, optic)
      }
      quad.material = blur
      blur.uniforms.extract.value = true
      blur.uniforms.source.value = target.texture
      blur.uniforms.stepUV.value.set(1 / bright.width, 0)
      renderer.setRenderTarget(bright)
      quad.render(renderer)
      blur.uniforms.extract.value = false
      blur.uniforms.source.value = bright.texture
      blur.uniforms.stepUV.value.set(0, 1 / bloom.height)
      renderer.setRenderTarget(bloom)
      quad.render(renderer)
    }
    u.aim.value = aim
    u.pulse.value = flash
    u.t.value = time
    u.dark.value = dark
    u.cone.value = cone
    quad.material = grade
    renderer.setRenderTarget(null)
    renderer.clear()
    quad.render(renderer)
  }
  return {
    resize,
    draw,
    dispose() {
      for (const item of [quad, target, lens, bright, bloom, blur, grade]) item.dispose()
    },
  }
}
