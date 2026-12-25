import * as T from 'three'
import { sunDirection } from './bridge-sun'
import { incidentLight } from './illumination'
import type { Mission } from './mission'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'

// Keep the world in linear light. A small second frustum gives the scope
// its own resolution without softening the peripheral view or the reticle.
export function createOptics(renderer: T.WebGLRenderer) {
  const hdr = renderer.extensions.has('EXT_color_buffer_float')
  const target = new T.WebGLRenderTarget(1, 1)
  const depth = new T.DepthTexture(1, 1, T.UnsignedIntType)
  const lighting = incidentLight(depth)
  const sunlight = new T.Vector3()
  // WebGL 2 does not guarantee multisampling for half-float attachments.
  const gl = renderer.getContext() as WebGL2RenderingContext
  const counts: Int32Array = gl.getInternalformatParameter(gl.RENDERBUFFER, hdr ? gl.RGBA16F : gl.RGBA8, gl.SAMPLES)
  const msaa = counts?.some((n) => n >= 2) ? 2 : 0
  const lens = new T.WebGLRenderTarget(1, 1)
  const bright = new T.WebGLRenderTarget(1, 1, { depthBuffer: false })
  const bloom = bright.clone()
  const veil = bright.clone()
  const halo = bright.clone()
  const ambient = bright.clone()
  const optic = new T.PerspectiveCamera(12, 1, 0.04, 200)
  const vertexShader = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}'
  const blur = new T.ShaderMaterial({
    uniforms: {
      source: { value: target.texture },
      stepUV: { value: new T.Vector2() },
      extract: { value: true },
      zBuffer: { value: depth },
      sun: { value: new T.Vector2() },
      rays: { value: 0 },
    },
    vertexShader,
    depthTest: false,
    depthWrite: false,
    fragmentShader: `
      varying vec2 v;
      uniform sampler2D source,zBuffer;
      uniform vec2 sun;
      uniform float rays;
      uniform vec2 stepUV;
      uniform bool extract;
      vec3 fetchLight(float offset) {
        vec3 rgb=texture2D(source,v+offset*stepUV).rgb;
        return extract?min(rgb,vec3(4.))*smoothstep(.36,1.18,max(max(rgb.r,rgb.g),rgb.b)):rgb;
      }
      void main(){
        vec3 c=.2*fetchLight(0.);
        c+=.18*(fetchLight(1.23)+fetchLight(-1.23));
        c+=.13*(fetchLight(2.9)+fetchLight(-2.9));
        c+=.09*(fetchLight(5.2)+fetchLight(-5.2));
        if(extract && rays>.0){
          vec2 stepToSun=(sun-v)/17.;
          vec2 uv=v;
          float beam=0.;
          for(int i=0;i<17;i++){
            uv+=stepToSun;
            // Only uncovered sky contributes, leaving the truss and towers in silhouette.
            beam+=smoothstep(.99961,.99991,texture2D(zBuffer,uv).r);
          }
          c+=vec3(1.,.54,.21)*rays*beam*.047*exp(-6.6*length(v-sun));
        }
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
    spill: { value: ambient.texture },
    halo: { value: halo.texture },
    exposure: { value: 1 },
    hdr: { value: false },
  }
  const grade = new T.ShaderMaterial({
    uniforms: u,
    vertexShader,
    depthTest: false,
    depthWrite: false,
    fragmentShader: `
      varying vec2 v;
      uniform sampler2D base,zoom,glow,spill,halo;
      uniform vec2 axis;
      uniform float aim,t,pulse,dark,radius,exposure;
      uniform bool lite,hdr;
      void main(){
        vec2 q=v-.5;
        vec2 p=q*axis;
        float r=length(p);
        vec3 c=texture2D(base,v).rgb;
        if(!lite){
          vec4 bounce=texture2D(spill,v);
          c=c*bounce.a+bounce.rgb*(c+.062);
          c+=.26*texture2D(glow,v).rgb+.20*texture2D(halo,v).rgb;
        }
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
        // Keep the deep shadow detail cool. Roll off HDR highlights before
        // display conversion so hot signs and sunset retain their colour.
        c=max(vec3(0.),c-.0016);
        c*=exposure*(1.11+.055*pulse);
        c+=vec3(.0016,.003,.005)*exp(-8.*c);
        c+=vec3(.20,.091,.024)*pulse*exp(-6.*length(p-vec2(.08,-.12)));
        if(hdr){
          vec3 h=max(vec3(0.),c-.36);
          c=min(c,vec3(.36))+.696*h/(.696+h);
        }else c=c*(1.04+.28*c)/(1.+.39*c);
        c*=1.-.14*smoothstep(.23,.60,dot(q,q)*1.25);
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
    const samples = low ? 0 : msaa
    const useHDR = hdr && !low
    const type = useHDR ? T.HalfFloatType : T.UnsignedByteType
    u.hdr.value = useHDR
    if (target.samples !== samples || target.texture.type !== type || !!target.depthTexture === low) {
      target.dispose()
      target.samples = samples
      target.depthTexture = low ? null : depth
      target.texture.type = type
    }
    for (const rt of [lens, bright, bloom, veil, halo, ambient]) {
      if (rt.texture.type !== type) {
        rt.dispose()
        rt.texture.type = type
      }
    }
    target.setSize(w, h)
    const side = low ? 1 : T.MathUtils.clamp(Math.ceil(h * 0.43), 320, 640)
    lens.setSize(side, side)
    bright.setSize(low ? 1 : Math.ceil(w / 4), low ? 1 : Math.ceil(h / 4))
    bloom.setSize(bright.width, bright.height)
    veil.setSize(Math.ceil(bright.width / 3), Math.ceil(bright.height / 3))
    halo.setSize(veil.width, veil.height)
    ambient.setSize(low ? 1 : Math.ceil(w / 2), low ? 1 : Math.ceil(h / 2))
  }
  function draw(
    scene: T.Scene,
    camera: T.PerspectiveCamera,
    time: number,
    aim: number,
    flash: number,
    dark: number,
    m?: Mission,
    blast?: T.PointLight,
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
      lighting.prepare(camera, target.width, target.height, m, blast)
      quad.material = lighting.material
      renderer.setRenderTarget(ambient)
      quad.render(renderer)
      quad.material = blur
      blur.uniforms.rays.value = 0
      if (m?.chapter === 4) {
        sunlight.copy(sunDirection).transformDirection(camera.matrixWorldInverse)
        if (sunlight.z < -0.24) {
          sunlight.applyMatrix4(camera.projectionMatrix)
          const edge = Math.max(Math.abs(sunlight.x), Math.abs(sunlight.y))
          blur.uniforms.sun.value.set(0.5 + 0.5 * sunlight.x, 0.5 + 0.5 * sunlight.y)
          blur.uniforms.rays.value = 1 - T.MathUtils.smoothstep(edge, 0.68, 1.0)
        }
      }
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
      blur.uniforms.source.value = bloom.texture
      blur.uniforms.stepUV.value.set(1 / veil.width, 0)
      renderer.setRenderTarget(veil)
      quad.render(renderer)
      blur.uniforms.source.value = veil.texture
      blur.uniforms.stepUV.value.set(0, 1 / halo.height)
      renderer.setRenderTarget(halo)
      quad.render(renderer)
    }
    u.aim.value = aim
    u.pulse.value = flash
    u.t.value = time
    u.dark.value = dark
    u.exposure.value = m?.chapter === 4 ? 0.97 : m?.chapter === 2 ? 1.12 : 1.04
    quad.material = grade
    renderer.setRenderTarget(null)
    renderer.clear()
    quad.render(renderer)
  }
  return {
    resize,
    draw,
    dispose() {
      for (const item of [
        quad,
        target,
        lens,
        bright,
        bloom,
        veil,
        halo,
        ambient,
        depth,
        lighting.material,
        blur,
        grade,
      ])
        item.dispose()
    },
  }
}
