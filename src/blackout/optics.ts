import { zoom, lensScale, barrel } from './sight'
import * as T from 'three'
import { sunDirection, type SunUniforms } from './bridge-sun'
import type { PowerUniforms } from './station-lighting'
import { incidentLight } from './illumination'
import { radio, type Mission, type Chapter } from './mission'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'

// Keep the world in linear light. A small second frustum gives the scope
// its own resolution without softening the peripheral view or the reticle.
export function createOptics(renderer: T.WebGLRenderer, grid?: PowerUniforms, chapter: Chapter = 1) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const hdr = renderer.extensions.has('EXT_color_buffer_float')
  const target = new T.WebGLRenderTarget(1, 1)
  const depth = new T.DepthTexture(1, 1, T.UnsignedIntType)
  const lighting = incidentLight(depth, grid, chapter)
  const sunlight = new T.Vector3()
  // WebGL 2 does not guarantee multisampling for half-float attachments.
  const gl = renderer.getContext() as WebGL2RenderingContext
  const counts: Int32Array = gl.getInternalformatParameter(gl.RENDERBUFFER, hdr ? gl.RGBA16F : gl.RGBA8, gl.SAMPLES)
  const msaa = counts?.some((n) => n >= 2) ? 2 : 0
  const lens = new T.WebGLRenderTarget(1, 1)
  const foreground = new T.WebGLRenderTarget(1, 1, { samples: msaa, type: hdr ? T.HalfFloatType : T.UnsignedByteType })
  const clearColor = new T.Color()
  const bright = new T.WebGLRenderTarget(1, 1, { depthBuffer: false })
  const bloom = bright.clone()
  const veil = bright.clone()
  const halo = bright.clone()
  const ambient = bright.clone()
  const optic = new T.PerspectiveCamera(12, 1, 0.04, 200)
  optic.userData.scopeView = true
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
    focus: { value: new T.Vector4() },
    spray: { value: 0 },
    worldZ: { value: depth as T.Texture | null },
    foreground: { value: null as T.Texture | null },
    composite: { value: false },
    platform: { value: !!grid },
    shadowTint: {
      value: new T.Vector3(
        ...[
          [1, 1, 1],
          [1, 1, 1],
          [0.84, 1.025, 1.075],
          [0.81, 0.99, 1.12],
          [0.78, 0.93, 1.1],
          [0.88, 0.975, 1.12],
        ][chapter],
      ),
    },
    whiteTint: {
      value: new T.Vector3(
        ...[
          [1, 1, 1],
          [1, 1, 1],
          [1.08, 1.016, 0.93],
          [1.12, 1.043, 0.963],
          [1.11, 1.036, 0.92],
          [1.13, 1.017, 0.89],
        ][chapter],
      ),
    },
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
      uniform sampler2D base,zoom,glow,spill,halo,foreground;
      uniform vec2 axis;
      uniform vec3 shadowTint,whiteTint;
      uniform float aim,t,pulse,dark,radius,exposure;
      uniform bool lite,hdr,composite,platform;
      uniform vec4 focus;
      uniform sampler2D worldZ;
      uniform float spray;
      // On a close-up, individual hair strands and the thin spectacle
      // rim can be smaller than a pixel. Limit smoothing to local edges.
      // The multisampled target needs a much lighter touch.
      vec3 portrait(vec3 c){
        vec2 stepUV=1./vec2(textureSize(base,0));
        vec3 a=texture2D(base,v-vec2(stepUV.x,0.)).rgb;
        vec3 b=texture2D(base,v+vec2(stepUV.x,0.)).rgb;
        vec3 d=texture2D(base,v-vec2(0.,stepUV.y)).rgb;
        vec3 e=texture2D(base,v+vec2(0.,stepUV.y)).rgb;
        vec3 high=max(c,max(max(a,b),max(d,e)));
        vec3 low=min(c,min(min(a,b),min(d,e)));
        vec3 luma=vec3(.25,.55,.20);
        float contrast=dot(high-low,luma)/(.08+dot(high,luma));
        float weight=smoothstep(.055,.24,contrast)*(lite ? .39 : .18);
        return mix(c,.25*(a+b+d+e),weight);
      }
      // Reject background samples crossing a sharp silhouette.
      float depthAt(vec2 uv){
        return focus.x/(1.-texture2D(worldZ,uv).x*focus.y);
      }
      vec3 cinema(vec3 sharp){
        float front=focus.z+min(.46,.13*focus.z);
        float coc=focus.w*smoothstep(front,front+min(3.7,focus.z*focus.z*.46),depthAt(v));
        if(coc<.02)return sharp;
        vec3 sum=sharp;
        float weights=1.;
        vec2 dir=vec2(.0036,.0014);
        for(int i=0;i<12;i++){
          vec2 uv=v+dir*(coc*sqrt((float(i)+.5)/12.))/axis;
          float mask=smoothstep(front,front+.31,depthAt(uv));
          vec3 sampleColor=texture2D(base,uv).rgb;
          float w=mask*(1.+min(1.,dot(sampleColor,vec3(.26))));
          sum+=sampleColor*w;weights+=w;
          dir=mat2(-.7374,.6755,-.6755,-.7374)*dir;
        }
        return sum/weights;
      }
      // Wind-blown drops catch the platform edge. They refract the light
      // behind them and slide off the periphery, leaving the centre clear.
      vec3 rainGlass(vec3 c,vec2 p){
        vec2 g=p*vec2(10.,7.);
        vec2 id=floor(g);
        vec3 seed=fract(vec3(id.xyx)*vec3(.1031,.1030,.0973));
        seed+=dot(seed,seed.yzx+33.33);
        vec3 n=fract((seed.xxy+seed.yxx)*seed.zyx);
        float age=fract(t*(.17+.19*n.y)+n.z);
        vec2 d=fract(g)-vec2(.22+.56*n.x,.67-.51*age*age+.1*n.y);
        d.y*=1.32-.39*age;
        d*=1./(.043+.09*n.z);
        float r=length(d);
        if(r>1.19 || n.y<.43)return c;
        float strength=spray*smoothstep(0.,.12,age)*(1.-smoothstep(.62,1.,age))*(1.-smoothstep(.7,1.19,r));
        vec2 bend=.024*d*(1.45-.6*r)/axis;
        vec3 refractColor=texture2D(base,v-bend).rgb;
        float gleam=exp(-length(d-vec2(-.34,.55))*6.);
        return mix(c,refractColor*.82+vec3(.32,.48,.53)*gleam,strength*.61);
      }
      void main(){
        vec2 q=v-.5;
        vec2 p=q*axis;
        float r=length(p);
        vec3 c=texture2D(base,v).rgb;
        ${chapter === 2 || chapter === 4 ? 'if(focus.w>0.)c=portrait(c);' : ''}
        if(!lite){
          if(focus.w>.0)c=cinema(c);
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
            vec3 z=lite?texture2D(base,.5+q/${zoom}).rgb:texture2D(zoom,.5+lp*(${lensScale}-${barrel}*k*k)).rgb;
            z=z*vec3(1.05,1.17,1.14)*(1.-.42*smoothstep(.76,1.,k));
            c=mix(c,z,a*(1.-smoothstep(.99,1.08,k)));
          }
        }
        // Integrate the millimetre rig in linear space, after the scope and
        // occlusion passes. Its premultiplied alpha also carries additive smoke.
        if(composite){
          vec4 f=texture2D(foreground,v);
          c=c*(1.-f.a)+f.rgb;
        }
        if(spray>.01&&r>.32)c=rainGlass(c,p);
        if(platform){
          float luma=dot(c,vec3(.2126,.7152,.0722));
          float key=smoothstep(.022,.38,luma);
          c*=mix(vec3(.87,1.02,1.11),vec3(1.09,1.035,.94),key);
          c=mix(c,vec3(luma),.066);
        }else{
          float y=dot(c,vec3(.2126,.7152,.0722));
          float pivot=smoothstep(.017,.32,y);
          c*=mix(shadowTint,whiteTint,pivot);
          c*=.87+.19*smoothstep(.0,.17,y);
          c=mix(c,vec3(y),.063);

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
    u.worldZ.value = low ? null : depth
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
    // Keep both eye passes on the same multisample pipeline. Switching
    // sample counts used to stall the first zoom even with linked shaders.
    if (lens.samples !== samples) {
      lens.dispose()
      lens.samples = samples
    }
    for (const rt of [lens, bright, bloom, veil, halo, ambient]) {
      if (rt.texture.type !== type) {
        rt.dispose()
        rt.texture.type = type
      }
    }
    target.setSize(w, h)
    foreground.setSize(low ? 1 : w, low ? 1 : h)
    const side = low ? 1 : T.MathUtils.clamp(Math.ceil(h * 0.43), 320, 640)
    lens.setSize(side, side)
    bright.setSize(low ? 1 : Math.ceil(w / 4), low ? 1 : Math.ceil(h / 4))
    bloom.setSize(bright.width, bright.height)
    veil.setSize(Math.ceil(bright.width / 3), Math.ceil(bright.height / 3))
    halo.setSize(veil.width, veil.height)
    ambient.setSize(low ? 1 : Math.ceil(w / 2), low ? 1 : Math.ceil(h / 2))
    return { radius: u.radius.value, low }
  }
  // The first bridge impact needs several new programs at once. Compile
  // one mesh per frame during the approach, using the real pass target
  // and scene lights so the resulting programs match the impact frame.
  const pending: T.Object3D[] = []
  const vehicles: T.Object3D[] = []
  type Arrival = { root: T.Group; ready?: () => void; links?: T.WebGLProgram[] }
  const arriving: Arrival[] = []
  const fittings: Arrival[] = []
  // Three links shaders during compile(), but discovers attributes and
  // uniforms on the first draw. Resolve the hidden coach and first
  // gunshot together before submitting the scene, while its GL queue
  // is still short. Keep the larger cutscene queue incremental.
  const opening = new Set<T.Object3D>()
  let livery: T.Texture | undefined
  let started = false
  function prepareOpening(mesh: T.Object3D, vehicle = false) {
    // Don't batch a late download into an active firefight.
    if (started) {
      if (vehicle && mesh instanceof T.Group) prepareVehicle(mesh)
      else prepare(mesh)
      return
    }
    // The coach lettering shares its map with the lit destination sign.
    // Stage its upload for the next draw, not in the asset callback.
    if (vehicle && chapter === 5) {
      mesh.traverseVisible((part) => {
        if (!(part instanceof T.Mesh)) return
        const m = part.material
        if (m instanceof T.MeshStandardMaterial && m.name === 'Livery' && m.map) livery = m.map
      })
    }
    opening.add(mesh)
  }
  // Linking alone doesn't exercise the driver pipeline for a particular
  // vertex layout, sample count and blend state. Stage representatives in
  // the actual opening view, beyond the far plane. Nothing is reparented,
  // no live instance data is touched and the reflection uses its own format.
  const contact = new Set<T.Object3D>()
  function prepareContact(item: T.Object3D, aircraft = false) {
    if (!started) contact.add(item)
    prepareOpening(item, aircraft)
  }
  function stageContact(scene: T.Scene) {
    const staged: T.Mesh[] = []
    const seen = new Set<T.Material>()
    const tinted = new Set<T.Material>()
    for (const root of contact) {
      root.traverse((part) => {
        if (!(part instanceof T.Mesh) || Array.isArray(part.material)) return
        const { material, geometry } = part
        // Pooled debris can share a material but use a second shader
        // variant for per-instance temperature and glass highlights.
        const variants = part instanceof T.InstancedMesh && part.instanceColor ? tinted : seen
        if (variants.has(material)) return
        if (part === root && part instanceof T.InstancedMesh) {
          const sample = new T.InstancedMesh(geometry, material, 1)
          if (part.instanceColor) sample.setColorAt(0, new T.Color())
          staged.push(sample)
        } else if (
          material.name === 'Patrol_Ceramic' || material.name === 'Airframe' ||
          part.name === 'Patrol_Lights' || material instanceof T.ShaderMaterial
        ) {
          staged.push(new T.Mesh(geometry, material))
        } else return
        variants.add(material)
      })
    }
    for (const item of staged) {
      item.frustumCulled = false
      item.position.set(10000, 10000, 10000)
      scene.add(item)
    }
    return staged
  }
  function bindPrograms(submit: () => void) {
    const programs = renderer.info.programs
    const first = programs?.length ?? 0
    submit()
    if (programs) for (let i = first; i < programs.length; i++) programs[i].getUniforms()
  }
  type Rig = { scene: T.Scene; camera: T.Camera; flash: T.Sprite }
  let primed = false
  let linkedFrame = false
  // Submit links in batches while the models decode. Querying their uniforms
  // here would wait on the driver before it could receive the next batch.
  // The same materials can have different layouts on skinned/instanced meshes.
  function compileVisible(scene: T.Scene, camera: T.Camera) {
    const leaves = new T.Group()
    scene.traverseVisible((o) => {
      if (o.children.length || !camera.layers.test(o.layers)) return
      if (o instanceof T.Mesh || o instanceof T.Line || o instanceof T.Points || o instanceof T.Sprite)
        leaves.children.push(o) // Read-only list. Never reparent a live object.
    })
    if (leaves.children.length) renderer.compile(leaves, camera, scene)
  }
  function primeOpening(scene: T.Scene, camera: T.Camera, phase: 'title' | 'fittings' | 'draw', rig?: Rig) {
    if (primed && phase === 'title') return
    const previous = renderer.getRenderTarget()
    try {
      renderer.setRenderTarget(target)
      if (!primed) {
        // The compositor writes to the canvas, the other passes stay linear.
        const sample = new T.Mesh<T.BufferGeometry, T.Material[]>(undefined, [blur, lighting.material])
        try {
          if (!u.lite.value) {
            renderer.compile(sample, camera)
            if (chapter === 4) lighting.shadows.prime(renderer, scene)
            else {
              sample.material = [lighting.shadows.material]
              renderer.compile(sample, camera, scene)
            }
          }
          renderer.setRenderTarget(null)
          sample.material = [grade]
          renderer.compile(sample, camera)
        } finally {
          sample.geometry.dispose()
        }
        primed = true
        renderer.setRenderTarget(target)
      }
      compileVisible(scene, camera)
      // First contact needs hidden particle batches and the muzzle sprite.
      for (const item of opening) if (item.parent) renderer.compile(item, camera, scene)
      if (rig) {
        renderer.setRenderTarget(u.lite.value ? null : foreground)
        compileVisible(rig.scene, rig.camera)
        renderer.compile(rig.flash, rig.camera, rig.scene)
        // The equipped rig is now visible with the actual loadout.
        // Submit the two stowed weapon links in this batch, before
        // rendering the environment. A late kit still uses renderRig.
        if (sidearms && phase === 'draw') {
          sidearms(renderer)
          sidearms = undefined
        }
      }
    } finally {
      renderer.setRenderTarget(previous)
    }
  }
  // Three resolves a linked program's uniforms lazily on the first
  // draw. Use small slices of the opening film after the stowed weapons
  // have linked. A skip never waits for the rest of the queue.
  let unbound: T.WebGLProgram[] | undefined
  function stepOpening() {
    if (!unbound?.length) return
    const gl = renderer.getContext()
    const ext = gl.getExtension('KHR_parallel_shader_compile')
    if (!ext || gl.isContextLost()) {
      unbound = undefined
      return
    }
    const until = performance.now() + 1.4
    while (unbound.length && performance.now() < until) {
      const program = unbound.pop()!
      // A late asset can retire the material of a placeholder.
      if (!renderer.info.programs?.includes(program)) continue
      if (!gl.getProgramParameter(program.program, ext.COMPLETION_STATUS_KHR)) {
        unbound.unshift(program)
        break
      }
      program.getUniforms()
    }
  }
  function prepareVehicle(root: T.Group, ready?: () => void) {
    if (ready) {
      arriving.push({ root, ready })
      return
    }
    // Link one representative of each material on hidden vehicles.
    const materials = new Set<T.Material | T.Material[]>()
    root.traverse((o) => {
      if (!(o instanceof T.Mesh || o instanceof T.Sprite) || materials.has(o.material)) return
      materials.add(o.material)
      vehicles.push(o)
    })
  }
  // Keep the proxy visible while shaders link. Use the head of each frame
  // for a small batch of newly visible parts or one background program.
  // Draws drive this queue so a suspended world never polls the renderer.
  function link(next: Arrival, camera: T.Camera, scene: T.Scene) {
    const programs = renderer.info.programs
    const first = programs?.length ?? 0
    renderer.compile(next.root, camera, scene)
    next.links = programs?.slice(first) ?? []
  }
  function prepareArrival(camera: T.Camera, scene: T.Scene) {
    const queue = fittings.length ? fittings : arriving
    const next = queue[0]
    if (!next.links) {
      if (queue === fittings) return // Submit after this frame's visible geometry.
      link(next, camera, scene)
    } else {
      const gl = renderer.getContext()
      const parallel = gl.getExtension('KHR_parallel_shader_compile')
      const until = performance.now() + 2
      while (next.links.length) {
        const program = next.links[0]
        // A second download can retire an earlier pass while it waits
        // in this queue (e.g., the skinned passenger inside the coach).
        if (!renderer.info.programs?.includes(program)) {
          next.links.shift()
          continue
        }
        if (parallel && !gl.getProgramParameter(program.program, parallel.COMPLETION_STATUS_KHR)) return
        program.getUniforms()
        next.links.shift()
        if (queue === arriving || performance.now() >= until) break
      }
    }
    if (!next.links?.length) {
      next.ready?.()
      queue.shift()
    }
  }
  function prepare(effects: T.Object3D) {
    effects.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.Points || o instanceof T.Line || o instanceof T.Sprite) pending.push(o)
    })
  }
  let sidearms: ((renderer: T.WebGLRenderer, includeRifle?: boolean) => void) | undefined
  function prepareSidearms(link: NonNullable<typeof sidearms>) {
    if (!started) sidearms = link
  }
  let flashTarget: boolean | undefined
  function renderRig(rig: Rig) {
    if (flashTarget !== u.lite.value) {
      // Low quality renders directly to sRGB, full quality to a linear
      // target. Link the hidden sprite with the matching output transfer.
      bindPrograms(() => renderer.compile(rig.flash, rig.camera, rig.scene))
      if (rig.flash.material.map) renderer.initTexture(rig.flash.material.map)
      flashTarget = u.lite.value
    }
    if (sidearms) {
      const link = sidearms
      sidearms = undefined
      bindPrograms(() => link(renderer))
    }
    renderer.render(rig.scene, rig.camera)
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
    rig?: Rig,
    radioShot = false,
    focusDistance = 0,
    wrist = 0,
    reducedFlashes = false,
  ) {
    // Use the opening cut for the stowed weapons. If the player skips
    // immediately, prioritise the equipped weapon in the first view.
    if (sidearms && !started && !rig && linkedFrame) {
      renderer.setRenderTarget(u.lite.value ? null : foreground)
      sidearms(renderer, true)
      sidearms = undefined
      unbound = renderer.info.programs?.slice()
    }
    renderer.setRenderTarget(target)
    if (!linkedFrame) {
      linkedFrame = true
      primeOpening(scene, camera, 'draw', rig)
      if (chapter === 4 && rig) {
        // Resolve the cold skip in one batch. Querying uniforms during
        // drawing would fence against each preceding texture upload.
        for (const program of renderer.info.programs ?? []) program.getUniforms()
      }
    }
    if (unbound) {
      if (rig || started) unbound = undefined
      else stepOpening()
    }
    if (fittings.length || arriving.length) prepareArrival(camera, scene)
    if (opening.size) {
      bindPrograms(() => {
        for (const mesh of opening) if (mesh.parent) renderer.compile(mesh, camera, scene)
      })
      if (livery) {
        renderer.initTexture(livery)
        livery = undefined
      }
      opening.clear()
    }
    if (m && m.time > 0) started = true
    renderer.clear()
    if (contact.size && !u.lite.value) {
      const staged = stageContact(scene)
      try {
        renderer.render(scene, camera)
      } finally {
        for (const item of staged) {
          item.removeFromParent()
          if (item instanceof T.InstancedMesh) item.dispose()
        }
      }
    } else renderer.render(scene, camera)
    contact.clear()
    const next = pending.pop()
    // A download may have replaced and disposed a proxy while it waited.
    if (next?.parent) renderer.compile(next, camera, scene)
    const vehicle = vehicles.shift()
    if (vehicle?.parent) renderer.compile(vehicle, camera, scene)
    if (!u.lite.value) {
      if (aim > 0.8) {
        optic.position.copy(camera.position)
        optic.quaternion.copy(camera.quaternion)
        optic.fov = T.MathUtils.radToDeg(
          2 * Math.atan((Math.tan(T.MathUtils.degToRad(camera.fov * 0.5)) * 2 * u.radius.value) / zoom),
        )
        optic.updateProjectionMatrix()
        renderer.setRenderTarget(lens)
        renderer.clear()
        renderer.render(scene, optic)
      }
      if (m) {
        lighting.shadows.render(renderer, scene, camera, m)
        lighting.prepare(camera, target.width, target.height, time, m, blast, reducedFlashes)
        quad.material = lighting.material
        renderer.setRenderTarget(ambient)
        quad.render(renderer)
      } else {
        // The ward has its own sun. On a cold resume the bridge shadow
        // atlas has never been rendered, so it cannot be sampled here.
        renderer.getClearColor(clearColor)
        const alpha = renderer.getClearAlpha()
        renderer.setRenderTarget(ambient)
        renderer.setClearColor(0, 1)
        renderer.clear()
        renderer.setClearColor(clearColor, alpha)
      }
      quad.material = blur
      blur.uniforms.rays.value = 0
      if (m?.chapter === 5) {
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
    u.composite.value = !!rig && !u.lite.value
    // Precompiling weapon shaders allocates this target before its first
    // draw. WebGL validates samplers even behind a disabled branch.
    u.foreground.value = u.composite.value ? foreground.texture : null
    if (rig && u.composite.value) {
      renderer.getClearColor(clearColor)
      const alpha = renderer.getClearAlpha()
      renderer.setRenderTarget(foreground)
      renderer.setClearColor(0, 0)
      renderer.clear()
      renderRig(rig)
      renderer.setClearColor(clearColor, alpha)
    }
    if (!grid) {
      u.spray.value = chapter === 4 && rig && !u.lite.value && !reduced.matches ? 0.48 * (1 - aim) : 0
      u.focus.value.set(
        camera.near,
        1 - camera.near / camera.far,
        focusDistance,
        focusDistance > 0 ? 1.51 * (1 - T.MathUtils.smoothstep(focusDistance, 5, 11)) : 0,
      )
    } else {
      const stage = grid.circuit.value.x
      const lock = !u.lite.value && stage < 0.73 ? T.MathUtils.smoothstep(stage, 0.52, 0.7) : 0
      const drone = m?.enemies[0]
      const target = radioShot ? radio : drone
      const distance = target ? camera.position.distanceTo(target) : 3
      u.focus.value.set(camera.near, 1 - camera.near / camera.far, distance, radioShot ? 1.65 : lock)
      u.spray.value =
        !u.lite.value && grid.arcs.value
          ? T.MathUtils.smoothstep(camera.position.x, 6.7, 8.42) * (1 - (m?.aim ?? 0))
          : 0
    }
    u.aim.value = aim
    u.pulse.value = flash
    u.t.value = time
    u.dark.value = dark
    u.exposure.value = m?.chapter === 5 ? 0.97 : m?.chapter === 2 ? 1.12 : 1.04
    quad.material = grade
    if (wrist > 0 && !u.lite.value) u.focus.value.set(camera.near, 1 - camera.near / camera.far, 0.45, wrist * 1.51)
    renderer.setRenderTarget(null)
    renderer.clear()
    quad.render(renderer)
    if (rig && u.lite.value) {
      renderer.clearDepth()
      renderRig(rig)
    }
    // Submit links after the visible passes so no uniform query waits on
    // its own batch. The next draw can poll the driver before rendering.
    if (fittings.some((item) => !item.links)) {
      renderer.setRenderTarget(target)
      for (const item of fittings) if (!item.links) link(item, camera, scene)
      renderer.setRenderTarget(null)
    }
  }
  return {
    setSun(sun: SunUniforms) {
      Object.assign(lighting.material.uniforms, sun)
    },
    prepare,
    prepareVehicle,
    stage(parts: T.Object3D[], ready: () => void) {
      if (!started) return ready()
      // A read-only list for compile(). Keep ownership and animation intact.
      const root = new T.Group()
      root.children.push(...parts)
      for (const part of parts) part.visible = false
      fittings.push({
        root,
        ready() {
          for (const part of parts) part.visible = true
          ready()
        },
      })
    },
    // These groups stay hidden until the departure. Resolve their uniforms
    // in the same incremental queue used for late arriving drone kits.
    prepareHidden(root: T.Group) {
      arriving.push({ root })
    },
    prepareOpening,
    prepareContact,
    primeOpening,
    prepareSidearms,
    // Submit shader links during the preceding shot. Compile against the
    // linear colour target and shadow settings used for the upcoming cut.
    primeScene(next: T.Scene, camera: T.Camera) {
      const previous = renderer.getRenderTarget()
      const shadows = renderer.shadowMap.enabled
      try {
        renderer.setRenderTarget(target)
        renderer.shadowMap.enabled = true
        renderer.compile(next, camera)
      } finally {
        renderer.shadowMap.enabled = shadows
        renderer.setRenderTarget(previous)
      }
    },
    sceneColor: target.texture,
    resize,
    draw,
    dispose() {
      arriving.length = fittings.length = 0
      unbound = undefined
      for (const item of [
        quad,
        target,
        foreground,
        lens,
        bright,
        bloom,
        veil,
        halo,
        ambient,
        depth,
        lighting.material,
        lighting.shadows,
        blur,
        grade,
      ])
        item.dispose()
    },
  }
}
