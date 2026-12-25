import * as T from 'three'
import { Batch, finish, sequence, type XYZ } from './bridge-mesh'
import { clamp, collapseCover, collapseHits, type Mission } from './mission'

// The two ends of the overhead lattice that are not part of the static arch.
// Each is built about its centre of mass, including gussets and bolts.
function section(width: number) {
  const b = new Batch()
  const n = Math.round(width / 1.8)
  const half = 0.9 * n
  for (const y of [-0.69, 0.69]) {
    b.box(0, y, 0, 2 * half, 0.33, 0.56, 0x366470)
    b.box(0, y - 0.18, 0, 2 * half, 0.054, 0.677, 0x708891)
    b.box(0, y + 0.16, 0, 2 * half, 0.045, 0.64, 0x5a7475)
    for (let i = 0; i < n; i++) {
      const x = -half + (i + 0.5) * 1.8
      for (const s of [-1, 1]) b.box(x, y, 0.282 * s, 1.54, 0.14, 0.017, 0x15292e)
    }
  }
  for (let i = 0; i <= n; i++) {
    const x = -half + i * 1.8
    const y = i % 2 ? -0.67 : 0.67
    if (i < n) b.beam([x, y, 0], [x + 1.8, -y, 0], 0.18, 0.271, 0x395965)
    if (i === 0 || i === n) continue
    for (const side of [-1, 1]) {
      b.box(x, y * 0.93, side * 0.287, 0.32, 0.44, 0.039, 0x27434b)
      for (const u of [-0.085, 0.085])
        for (const v of [-0.125, 0.125]) b.box(x + u, y * 0.93 + v, side * 0.319, 0.043, 0.044, 0.032, 0xa5b5b7)
    }
  }
  return b.mesh(finish())
}

function debris(width: number, height: number, depth: number, rand: () => number) {
  const b = new Batch()
  // Jagged tilted plates lifted from the deck, with dark broken asphalt on
  // the surface and lighter aggregate visible in the fresh fracture.
  for (let i = 0; i < 2 * width; i++) {
    const x = (i / (2 * width) - 0.5) * (width - 1.3)
    const h = height * (0.32 + 0.54 * rand())
    const z = (rand() - 0.5) * 0.53 * depth
    const shape = new T.Shape()
    const w = 0.5 + rand() * 0.51
    shape.moveTo(-w, 0)
    shape.lineTo(-w * 0.96, h * 0.65)
    shape.lineTo(-w * 0.65, h * 0.74)
    shape.lineTo(-w * 0.37, h)
    shape.lineTo(-w * 0.17, h * 0.92)
    shape.lineTo(w * 0.59, h * (0.58 + rand() * 0.37))
    shape.lineTo(w, h * 0.31)
    shape.lineTo(w, 0)
    const slab = new T.ExtrudeGeometry(shape, {
      depth: 0.24 + rand() * 0.2,
      bevelThickness: 0.05,
      bevelSize: 0.043,
      bevelSegments: 1,
    })
    const rotation: XYZ = [(rand() - 0.5) * 0.65, (rand() - 0.5) * 0.82, (rand() - 0.5) * 0.63]
    b.part(slab, i % 3 === 0 ? 0x514e4a : 0x37393b, x, -0.08, z, rotation)
    slab.dispose()
    const rod = x + (rand() - 0.5) * w
    const lean = rand() - 0.5
    const top: XYZ = [rod + lean, h + 0.07, z]
    b.beam([rod, 0.01, z], top, 0.037, 0.036, 0x241b19)
    b.beam(top, [rod + lean * 1.5, h + 0.21 + rand() * 0.3, z + rand() - 0.5], 0.037, 0.036, 0x442f28)
  }
  const stone = new T.DodecahedronGeometry(1)
  const tint = [0x29272a, 0x434242, 0x5c5b59, 0x77716a, 0x39393a]
  for (let j = 0; j < 210; j++) {
    const big = j < 74
    const size = big ? 0.24 + rand() * 0.41 : 0.036 + rand() * 0.11
    const x = (rand() - 0.5) * (width + (big ? -0.66 : 1.65))
    const z = (rand() - 0.5) * depth * (big ? 1.02 : 2.3)
    const piece = stone.clone().scale(size, size * (big ? 0.88 : 0.49), size * (0.63 + rand() * 0.52))
    const y = big ? rand() * 0.42 : 0.01
    b.part(piece, tint[j % tint.length], x, y, z, [rand() * 0.58, rand() * 6.28, rand() * 0.61])
    piece.dispose()
  }
  stone.dispose()
  const rubble = b.mesh(finish())
  // Keep raised concrete inside collision bounds. Loose gravel can scatter
  // across the lane below eye level without clipping the player's camera.
  const pos = rubble.geometry.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) < 0.5) continue
    pos.setX(i, clamp(pos.getX(i), -width / 2, width / 2))
    pos.setZ(i, clamp(pos.getZ(i), -depth / 2, depth / 2))
  }
  rubble.material.shininess = 5
  rubble.material.specular.setHex(0x0d0b09)
  return rubble
}

// Dust driven outwards by the strike, then a continuous, much thinner column
// escaping from the torn cable conduits. These are camera-facing even in the
// reflection pass. Reuse the sky noise texture and draw in one batch.
export function plume(weather: T.Texture, width: number) {
  const batch = new Batch()
  const plane = new T.PlaneGeometry(1, 1)
  const rand = sequence(884)
  for (let i = 0; i < 32; i++) {
    const x = (rand() - 0.5) * width * 0.8
    batch.part(plane, 0xffffff, x, i, i < 22 ? (rand() - 0.5) * 1.7 : i % 2 ? 1.04 : -1.04)
  }
  plane.dispose()
  const mesh = batch.mesh(
    new T.ShaderMaterial({
      uniforms: { age: { value: 0 }, noise: { value: weather } },
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: `
      uniform float age;
      varying vec2 q;
      varying float seed,opacity,flash;
      void main(){
        seed=position.y-uv.y+.5;
        q=uv*2.-1.;
        vec3 origin=vec3(position.x-uv.x+.5,0.,position.z);
        float rising=step(12.,seed);
        if (age>2. && rising==0.) {
          gl_Position=vec4(2.,2.,2.,1.);
          return;
        }
        float life=fract(.177*age + seed*.641);
        float spread=1.-exp(-age*2.91);
        float wind=sin(seed*31.5+age);
        origin.x+=mix(spread*wind*.84, life*(1.+.34*wind),rising);
        origin.z+=mix(spread*sign(origin.z)*(1.+sin(seed)*.76),life*.71,rising);
        origin.y=mix(.36+age*(.54+.39*cos(seed*4.)),.33+life*5.9,rising);
        if(seed>21.5){
          origin=vec3(position.x-uv.x+.5,.49+.16*sin(seed),position.z+.13*wind);
        }
        vec4 eye=modelViewMatrix*vec4(origin,1.);
        float radius=mix(.51+spread*1.73,.78+life*1.86,rising);
        eye.xy+=seed>21.5?q*vec2(.62,.85):q*radius;
        opacity=mix(.92*(1.-smoothstep(.32,2.,age)),.53*(1.-life)*smoothstep(0.,.18,life)*smoothstep(.0,.68,age),rising);
        opacity*=smoothstep(.33,2.,-eye.z);
        flash=exp(-age*4.);
        gl_Position=projectionMatrix*eye;
      }`,
      fragmentShader: `
      varying vec2 q;
      varying float seed,opacity,flash;
      uniform sampler2D noise;
      uniform float age;
      void main(){
        vec2 p=q*.32+seed+vec2(age*.033,-age*.129);
        float n=texture2D(noise,p).b*.64+texture2D(noise,p*2.61).b*.25+texture2D(noise,p*4.29).g*.11;
        float density=opacity*smoothstep(.02,.58,n+.35-dot(q,q)*.93);
        vec3 ash=mix(vec3(.048,.037,.036),vec3(.47,.393,.32),smoothstep(.31,.82,n+.11*q.y));
        ash+=vec3(3.3,.76,.08)*flash*(1.-smoothstep(.05,1.,length(q)));
        if(seed>21.5){
          float hotNoise=texture2D(noise,p*1.52-vec2(.0,.21)*age).b;
          float heat=.55*n+.52*hotNoise-.44*abs(q.x+.13*sin(q.y*5.-age*5.))-.16*q.y;
          float edge=1.-smoothstep(.38,1.,dot(q,q));
          density=edge*smoothstep(.354,.54,heat)*smoothstep(.0,.25,age);
          ash=mix(vec3(1.3,.041,.002),vec3(4.7,1.36,.16),smoothstep(.51,.76,heat));
        }
        gl_FragColor=vec4(ash,density);
        #include <colorspace_fragment>
      }`,
    }),
  )
  mesh.frustumCulled = false
  mesh.material.forceSinglePass = true
  return mesh
}

export function shrapnel(width: number, rand: () => number) {
  const sparks = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshBasicMaterial({ color: new T.Color(4.2, 0.94, 0.071) }),
    180,
  )
  const spray = new T.InstancedMesh(new T.IcosahedronGeometry(), new T.MeshPhongMaterial({ color: 0x494544 }), 68)
  const dummy = new T.Object3D()
  const parts = [sparks, spray].map((mesh) => {
    mesh.frustumCulled = false
    const hot = mesh === sparks
    const seeds = Array.from({ length: mesh.count }, () => ({
      x: (rand() - 0.5) * width * 0.94,
      vx: (rand() - 0.5) * 11.3,
      vz: (rand() - 0.5) * 9,
      vy: 2 + rand() * (hot ? 9 : 6),
      scale: hot ? 0.008 + rand() * 0.018 : 0.043 + rand() * 0.106,
      lag: rand() * 0.18,
    }))
    return (age: number, cut: T.Vector3) => {
      let k = 0
      for (const s of seeds) {
        if (age < 0) {
          if (!hot || s.lag > 0.104) continue
          const t = (age + 2 + s.lag * 2.13) % 0.33
          dummy.position.set(cut.x + s.vx * t, cut.y + (s.vy - 5) * t - 8 * t * t, cut.z + s.vz * t)
          dummy.rotation.set(s.vx, t * 4, s.vz)
          dummy.scale.set(s.scale, s.scale, 0.04 + s.scale * 5)
          dummy.updateMatrix()
          mesh.setMatrixAt(k++, dummy.matrix)
          continue
        }
        const t = age - s.lag
        const y = 0.19 + t * (s.vy - 5.9 * t)
        if (t < 0 || y < 0) continue
        dummy.position.set(s.x + s.vx * t, y, s.vz * t)
        dummy.rotation.set(t * 11, t * 9, s.vz + t)
        if (hot) {
          dummy.scale.set(s.scale, s.scale, 0.06 + s.scale * 5)
          dummy.lookAt(dummy.position.x + s.vx, y + s.vy - 11.8 * t, dummy.position.z + s.vz)
        } else dummy.scale.set(s.scale, s.scale * 0.6, s.scale * 1.34)
        dummy.updateMatrix()
        mesh.setMatrixAt(k++, dummy.matrix)
      }
      mesh.count = k
      mesh.instanceMatrix.needsUpdate = true
    }
  })
  const root = new T.Group()
  root.add(sparks, spray)
  return {
    root,
    update(age: number, cut: T.Vector3) {
      root.visible = age >= -0.84 && age < 2.2
      if (root.visible) for (const step of parts) step(age, cut)
    },
  }
}

// A camera-facing ribbon follows the cut all the way down. The reflection
// camera derives its own perpendicular, so the beam stays circular in both.
function cutter() {
  const ray = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.ShaderMaterial({
      uniforms: { start: { value: new T.Vector3() }, end: { value: new T.Vector3() }, intensity: { value: 0 } },
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      vertexShader: `
      uniform vec3 start,end;
      varying vec2 q;
      void main(){
        q=uv;
        vec3 center=mix(start,end,uv.y);
        vec3 normal=normalize(cross(end-start,cameraPosition-center));
        gl_Position=projectionMatrix*viewMatrix*vec4(center+normal*position.x*1.7,1.);
      }`,
      fragmentShader: `
      varying vec2 q;
      uniform float intensity;
      void main(){
        float r=abs(q.x-.5);
        float radius=1.+1.7*pow(q.y,20.);
        float flare=exp(-r*11./radius);
        float core=1.-smoothstep(.011,.027,r/radius);
        gl_FragColor=vec4(vec3(2.7,.14,.008)*flare+vec3(2.7,1.59,.55)*core,intensity);
        #include <colorspace_fragment>
      }`,
    }),
  )
  ray.material.forceSinglePass = true
  ray.frustumCulled = false
  return ray
}

// World-scaled aggregate in section-local space so the dirt travels with the
// falling steel. The hot cut cools off independently of the slow-burning deck.
function weathering(
  material: T.MeshPhongMaterial,
  weather: T.Texture,
  age: T.IUniform<number>,
  cut: T.IUniform<T.Vector3>,
) {
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { wear: { value: weather }, cut, age })
    s.vertexShader =
      'varying vec3 localPoint,metre;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      localPoint=position;
      metre=(modelMatrix*vec4(position,1.)).xyz;
    `,
      )
    s.fragmentShader =
      'varying vec3 localPoint,metre;uniform sampler2D wear;uniform float age;uniform vec3 cut;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        vec2 grain=localPoint.xz+vec2(.43,.81)*localPoint.y;
        vec3 rough=texture2D(wear,grain*.62).rgb;
        vec3 fine=texture2D(wear,grain*1.58).rgb;
        float grit=dot(rough,vec3(.21,.36,.43));
        float chips=smoothstep(.39,.78,.63*fine.r+.37*rough.g);
        diffuseColor.rgb*=(.37+grit)*(.42+chips*.84);
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        float warm=age<-.84?0.:exp(-max(0.,age)*.92);
        vec3 heat=vec3(1.,.129,.007);
        outgoingLight*=.34+.66*smoothstep(-.11,.71,metre.y);
        outgoingLight+=heat*warm*9.*exp(-4.1*length(metre-cut))*(.57+grit);
        if(age>=0.){
          float glow=pow(max(.0,texture2D(wear,metre.xz*.164+metre.y*.03).b),4.);
          float flicker=1.+.19*sin(16.*age+7.*metre.x)+.11*sin(24.*age);
          outgoingLight+=heat*glow*flicker*(.41+grit*chips)*exp(-metre.y*1.3);
          outgoingLight+=vec3(1.,.31,.055)*exp(-age*5.2)*(.12+.63*grit)*exp(-.69*metre.y);
        }
        #include <opaque_fragment>
      `,
        )
  }
}

export function createCollapse(scene: T.Scene, weather: T.Texture) {
  const rand = sequence(871)
  const sections = collapseCover.map(([x, z, w, h, d], index) => {
    const steel = section(w)
    const ray = cutter()
    const fallen = debris(w, h, d, rand)
    const dust = plume(weather, w)
    const ageUniform = dust.material.uniforms.age
    for (const mat of [fallen.material, steel.material]) weathering(mat, weather, ageUniform, ray.material.uniforms.end)
    const cloud = shrapnel(w, rand)
    const base = new T.Group()
    const cut = new T.Vector3()
    base.position.set(x, 0, z)
    base.add(fallen, dust)
    cloud.root.position.copy(base.position)
    scene.add(steel, base, ray, cloud.root)
    const lat = index ? -12 : 0
    const height = 1.16 + 17.9 * (1 - (lat / 48) ** 2) + 0.69
    const startX = index ? -8.1 : 6.3
    const impact = collapseHits[index]
    const duration = 0.8
    return (m: Mission) => {
      const age = m.collapseAge - impact
      const t = clamp(1 + age / duration)
      ageUniform.value = age
      const recoil = age >= 0 ? Math.abs(Math.sin(17 * age)) * Math.exp(-6.9 * age) : 0
      const roll = Math.sin(Math.PI * t)
      const side = index ? -1 : 1
      // Driven down by the Warden's beam, then ballistic under gravity.
      const y = height + (h * 0.52 - height) * t + 0.5 * 9.81 * duration * duration * t * (1 - t)
      steel.position.set(startX + (x - startX) * t, y + recoil * 0.48, lat + (z - lat) * t)
      steel.scale.x = 1 - t * 0.082
      steel.rotation.set(
        side * (t * 0.29 + 0.67 * roll + 0.34 * recoil),
        t * 0.083 * side,
        0.29 * roll + side * (t * 0.085 + 0.09 * recoil),
      )
      ray.visible = !!m.boss && age > -0.86 && age < 0.08
      const u = ray.material.uniforms
      steel.localToWorld(u.end.value.set(-side * 0.9 * Math.round(w / 1.8), side * 0.69, 0))
      if (ray.visible && m.boss) {
        u.start.value.copy(m.boss)
        u.start.value.z += 1.65
        u.intensity.value = (0.85 + 0.15 * Math.sin(age * 96)) * clamp((0.08 - age) * 7)
      }
      cut.copy(u.end.value).sub(base.position)
      cloud.update(age, cut)
      base.visible = age >= 0
      if (!base.visible) return
      fallen.scale.y = Math.min(1, 0.04 + age * 6.3) + 0.43 * recoil
    }
  })
  return (m: Mission) => {
    for (const update of sections) update(m)
  }
}
