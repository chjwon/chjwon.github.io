import * as T from 'three'
import { model } from './asset'
import { shockFront } from './bridge-shock'
import { Batch, finish, sequence, type XYZ } from './bridge-mesh'
import { bridgeSteps, clamp, collapseCover, collapseHits, type Mission } from './mission'

// Brace connections, splice plates and conduits share a single mesh. The
// cross-section is hollow so that the severed end reveals the two webs.
function section(index: number) {
  const width = collapseCover[index][2]
  const b = new Batch(),
    rand = sequence(Math.round(513 * width))
  const steps = Math.round(width / 1.8),
    half = 0.9 * steps
  const steel = 0x396474,
    zinc = 0x9babb1,
    dark = 0x163243,
    orange = 0xd98037,
    rubber = 0x151f25
  const stud = new T.CylinderGeometry(0.033, 0.041, 0.028, 6).rotateX(Math.PI / 2)
  for (const y of [-0.69, 0.69]) {
    for (const face of [-1, 1]) {
      b.box(0, y, face * 0.244, half * 2, 0.31, 0.043, steel)
      b.box(0, y + face * 0.162, 0, half * 2, 0.046, 0.677, face > 0 ? 0x658694 : 0x53727f)
      b.box(0, y + face * 0.19, 0, half * 2, 0.014, 0.454, face > 0 ? 0x324f5c : dark)
      for (let j = 1; j < steps; j++) {
        const x = 1.8 * j - half
        b.box(x, y, 0.298 * face, 0.321, 0.361, 0.081, dark)
        b.box(x, y, 0.346 * face, 0.256, 0.312, 0.029, 0x54747a)
        for (const dx of [-0.079, 0.079])
          for (const dy of [-0.089, 0.089]) b.part(stud, zinc, x + dx, y + dy, 0.371 * face)
        b.box(x, y + 0.194, 0, 0.332, 0.031, 0.588, steel)
        for (const dz of [-0.218, 0.218])
          for (const dx of [-0.096, 0.096]) b.part(stud, zinc, x + dx, y + 0.219, dz, [Math.PI / 2, 0, 0])
      }
      // The rolled lip and torn strips peel back by different amounts.
      // An oxide band around the cut exposes clean metal at the fracture.
      for (const s of [-1, 1]) {
        for (let j = -2; j <= 2; j++) {
          const z = j * 0.121
          const end: XYZ = [
            s * (half + 0.07 + 0.27 * rand()),
            y + face * (0.117 + rand() * 0.217),
            z + 0.066 * (rand() - 0.5),
          ]
          const elbow: XYZ = [s * (half + 0.043), y + face * 0.164, z]
          b.beam([s * (half - 0.068), y + face * 0.16, z], elbow, 0.105, 0.034, steel)
          b.beam(elbow, end, 0.086, 0.033, rand() < 0.4 ? 0x885340 : 0x58636a)
          b.beam(end, [end[0] + 0.034 * s, end[1] + 0.016 * face, end[2]], 0.061, 0.021, 0xe59954)
        }
        b.box(s * (half - 0.22), y, 0.27 * face, 0.07, 0.311, 0.045, zinc)
      }
    }
    for (let j = 0; j < steps; j++) {
      const x = 1.8 * j - half + 0.9
      for (const side of [-1, 1]) {
        b.box(x, y, 0.267 * side, 1.182, 0.177, 0.012, dark)
        b.box(x, y, 0.275 * side, 1.174, 0.141, 0.009, 0x314e59)
        if (j % 2 === 0) {
          b.box(x, y, 0.285 * side, 0.628, 0.152, 0.017, orange)
          for (let k = -2; k <= 2; k++) b.box(x + k * 0.118, y, 0.297 * side, 0.058, 0.164, 0.015, rubber, -0.48)
        }
      }
    }
  }
  for (let j = 0; j < steps; j++) {
    const x = 1.8 * j - half,
      y = j % 2 ? -0.65 : 0.65
    b.beam([x, y, 0], [x + 1.8, -y, 0], 0.122, 0.221, steel)
    for (const side of [-1, 1]) {
      b.beam([x, y, 0.123 * side], [x + 1.8, -y, 0.123 * side], 0.186, 0.036, 0x5c7885)
      // Two insulated electrical runs tied below the service flange.
      const start: XYZ = [x, -0.478, 0.218 * side]
      const sag: XYZ = [x + 0.84, -0.538 - 0.049 * rand(), 0.306 * side]
      b.beam(start, sag, 0.034, 0.046, rubber)
      b.beam(sag, [x + 1.8, -0.478, 0.218 * side], 0.034, 0.046, rubber)
      b.box(x, -0.502, side * 0.218, 0.091, 0.126, 0.153, zinc)
    }
  }
  stud.dispose()
  const steelwork = b.mesh(finish())
  fold(steelwork.geometry, index)
  steelwork.updateMorphTargets()
  return steelwork
}

function restWidth(w: number) {
  return (w - 0.16) / (1.8 * Math.round(w / 1.8) + 0.78)
}

function fold(geometry: T.BufferGeometry, index: number) {
  const [, , width, h, depth] = collapseCover[index]
  const half = 0.9 * Math.round(width / 1.8)
  const side = index ? -1 : 1
  // Build the target in the final road frame. The upper tips curl over
  // inside the cover height so a shot grazing over it stays unobstructed.
  const rest = new T.Matrix4().compose(
    new T.Vector3(0, h * 0.52, 0),
    new T.Quaternion().setFromEuler(new T.Euler(side * 0.29, side * 0.083, side * 0.085)),
    new T.Vector3(restWidth(width), 1, 1),
  )
  const inverse = rest.clone().invert()
  const tip = new T.Vector3()
  // Deform the whole weldment at impact rather than scaling individual
  // beams. Piercing the first flange folds the bottom chords into the deck.
  const pos = geometry.getAttribute('position')
  const folded = pos.clone()
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i)
    const u = x / half
    const crush = 1 - Math.min(1, Math.abs(u + 0.14) * 1.26)
    const compression = crush * crush
    tip.set(
      x + 0.055 * Math.sin(y * 3 + u),
      y - compression * (0.33 + 0.22 * y) - 0.043 * Math.cos(9 * u),
      z + 0.27 * compression + 0.063 * Math.sin(x * 2.7 + y),
    ).applyMatrix4(rest)
    const limit = h - 0.4
    if (tip.y > limit) tip.y = limit + 0.4 * Math.tanh((tip.y - limit) * 2.5)
    tip.x = clamp(tip.x, -width / 2, width / 2)
    tip.z = clamp(tip.z, -depth / 2, depth / 2)
    tip.applyMatrix4(inverse)
    folded.setXYZ(i, tip.x, tip.y, tip.z)
  }
  geometry.morphAttributes.position = [folded]
  geometry.computeBoundingSphere()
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
  // Torn cable bundles and hollow storm-drain liners lie under the girders.
  // Individual bowed rebar follows the fracture line of the top course.
  for (const s of [-1, 1]) {
    for (let j = 0; j < 3; j++) {
      const offset = s * (j + 0.7) * 0.096
      for (let i = 0; i < 10; i++) {
        const p = (k: number): XYZ => [
          (k / 10 - 0.5) * width * 0.93,
          0.22 + 0.37 * (0.5 + 0.5 * Math.cos(k * 0.93 + s)) + 0.035 * j,
          s * depth * 0.316 + 0.16 * Math.sin(k * 1.3) + offset,
        ]
        b.beam(p(i), p(i + 1), j === 0 ? 0.071 : 0.044, 0.067, j ? 0x24272c : 0x9c4e2f)
      }
    }
  }
  const pipe = new T.CylinderGeometry(0.04, 0.04, 0.706, 6)
  for (let j = 0; j < Math.round(width * 0.71); j++) {
    const s = j % 2 ? -1 : 1
    const x = (rand() - 0.5) * (width - 1.6),
      z = depth * 0.27 * s
    const y = 0.28 + 0.58 * rand()
    const angle = (rand() - 0.5) * 0.52
    b.box(x, y, z, 1.26, 0.21, 0.38, 0x6b6660, angle)
    b.box(x, y + 0.126, z, 1.32, 0.068, 0.394, 0x26282b, angle)
    for (const side of [-1, 1]) {
      const q = x + side * 0.44
      b.part(pipe, 0x9f6042, q, y + 0.11 + side * 0.44 * angle, z + 0.12 * s, [0.07, 0.21, angle * 0.9 + side * 0.22])
      b.beam(
        [q, y + 0.19 + side * 0.44 * angle, z + 0.12 * s],
        [q + 0.163 * side, y + 0.795, z + 0.26 * s],
        0.027,
        0.032,
        0x704133,
      )
      b.beam(
        [q + 0.163 * side, y + 0.795, z + 0.26 * s],
        [q + 0.331 * side, y + 0.917, z + 0.151 * s],
        0.027,
        0.032,
        0x5c3626,
      )
    }
  }
  pipe.dispose()
  const stone = new T.IcosahedronGeometry(1)

  const tint = [0x29272a, 0x434242, 0x5c5b59, 0x77716a, 0x39393a]
  for (let j = 0; j < 210; j++) {
    const big = j < 74
    const size = big ? 0.24 + rand() * 0.41 : 0.036 + rand() * 0.11
    const x = (rand() - 0.5) * (width + (big ? -0.66 : 1.65))
    const z = (rand() - 0.5) * depth * (big ? 1.02 : 2.3)
    const piece = stone.clone().scale(size, size * (big ? 0.37 + 0.32 * rand() : 0.32), size * (0.64 + rand() * 0.56))
    const pos = piece.getAttribute('position')
    for (let k = 0; k < pos.count; k++) {
      const a = pos.getX(k),
        b = pos.getY(k),
        c = pos.getZ(k)
      const skew = 1 + 0.24 * Math.sin(11 * a + 8 * b + 13 * c + j)
      pos.setXYZ(k, a * skew, b * skew, c * skew)
    }
    piece.computeVertexNormals()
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
    pos.setY(i, Math.min(height - 0.036, pos.getY(i)))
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
  for (let i = 0; i < 39; i++) {
    const x = (rand() - 0.5) * width * 0.8
    batch.part(plane, 0xffffff, x, i, i < 29 ? (rand() - 0.5) * 1.7 : i % 2 ? 1.04 : -1.04)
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
        float rising=step(17.5,seed);
        float roll=1.-step(10.,seed);
        float slab=step(28.5,seed);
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
        // Gas and water roll out under the flange at the initial strike.
        if(roll>.5){
          origin.y=.21+.29*spread+.26*age;
          origin.z+=sign(origin.z)*spread*(1.16+.61*cos(seed));
          origin.x+=1.13*spread*sin(seed*2.34);
        }
        if(seed>28.5){
          origin=vec3(position.x-uv.x+.5,.49+.16*sin(seed),position.z+.13*wind);
        }
        vec4 eye=modelViewMatrix*vec4(origin,1.);
        float radius=mix(.51+spread*1.73,.78+life*1.86,rising);
        eye.xy+=slab>.5?q*vec2(.62,.85):q*radius*mix(vec2(1.),vec2(1.26,.52),roll);
        opacity=mix(.92*(1.-smoothstep(.32,2.,age)),.53*(1.-life)*smoothstep(0.,.18,life)*smoothstep(.0,.68,age),rising);
        opacity*=smoothstep(.73,3.,-eye.z);
        if(slab>.5)opacity=smoothstep(.48,2.15,-eye.z);
        flash=exp(-age*4.);
        gl_Position=projectionMatrix*eye;
      }`,
      fragmentShader: `
      varying vec2 q;
      varying float seed,opacity,flash;
      uniform sampler2D noise;
      uniform float age;
      void main(){
        vec2 p=q*.39+seed*.318+vec2(age*.047,-age*.153);
        p+=.22*(texture2D(noise,p*.72).gb-.5);
        float n=texture2D(noise,p).b*.64+texture2D(noise,p*2.61).b*.25+texture2D(noise,p*4.29).g*.11;
        float edge=1.-smoothstep(.025,.98,dot(q,q));
        float density=opacity*edge*smoothstep(.21,.64,n+.29-dot(q,q)*.48);
        vec3 ash=mix(vec3(.048,.037,.036),vec3(.47,.393,.32),smoothstep(.31,.82,n+.11*q.y));
        float rimLight=smoothstep(.18,.81,length(q))*clamp(.56+q.y,0.,1.);
        ash+=vec3(.84,.44,.17)*rimLight*(.43+n);
        ash+=vec3(2.69,.69,.087)*flash*(1.-smoothstep(.05,1.,length(q)));
        if(seed>28.5){
          float hotNoise=texture2D(noise,p*1.52-vec2(.0,.21)*age).b;
          float heat=.55*n+.52*hotNoise-.44*abs(q.x+.13*sin(q.y*5.-age*5.))-.16*q.y;
          float edge=1.-smoothstep(.38,1.,dot(q,q));
          density=opacity*edge*smoothstep(.354,.54,heat)*smoothstep(.0,.25,age);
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
          const t = (age + 2 + s.lag * 2.13) % 0.4
          dummy.position.set(cut.x + s.vx * t, cut.y + (s.vy - 5) * t - 8 * t * t, cut.z + s.vz * t)
          dummy.scale.set(s.scale, s.scale, 0.079 + s.scale * 9)
          dummy.lookAt(dummy.position.x + s.vx, dummy.position.y + s.vy - 5 - 16 * t, dummy.position.z + s.vz)
          dummy.updateMatrix()
          mesh.setMatrixAt(k++, dummy.matrix)
          continue
        }
        const t = age - s.lag
        const y = 0.31 + t * (s.vy - 5.9 * t)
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
        float flareEdge=exp(-46.*abs(r-.077-.022*cos(q.y*51.)))*smoothstep(.83,1.,q.y);
        flare+=.21*flareEdge;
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
  seam = 0,
) {
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { wear: { value: weather }, cut, age, seam: { value: seam } })
    s.vertexShader =
      'varying vec3 localPoint,metre;\n' +
      s.vertexShader.replace(
        '#include <project_vertex>',
        `
      #include <project_vertex>
      localPoint=position;
      metre=(modelMatrix*vec4(transformed,1.)).xyz;
    `,
      )
    s.fragmentShader =
      'varying vec3 localPoint,metre;uniform sampler2D wear;uniform float age,seam;uniform vec3 cut;\n' +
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
        float mineral=texture2D(wear,grain*.091).b;
        float pit=smoothstep(.72,.93,rough.r*.5+fine.b*.5);
        diffuseColor.rgb*=(.44+grit)*(.62+chips*.67)*(.74+.5*mineral);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.079,.038),pit*.64);
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        float warm=age<-.84?0.:exp(-max(0.,age)*.92);
        vec3 heat=vec3(1.,.129,.007);
        outgoingLight*=.34+.66*smoothstep(-.11,.71,metre.y);
        float distanceToCut=length(metre-cut);
        outgoingLight+=heat*warm*10.*exp(-2.91*distanceToCut)*(.57+grit);
        outgoingLight+=vec3(2.5,1.3,.48)*warm*pow(max(0.,1.-distanceToCut*.94),4.);
        if(seam>0.){
          // The freshly cleaved lip cools in local space, including while
          // the rest of the beam is tumbling and folding into the deck.
          float rim=smoothstep(seam-.17,seam+.11,abs(localPoint.x));
          float firing=smoothstep(-.84,-.62,age)*exp(-max(0.,age)*.72);
          float edge=step(.025,diffuseColor.r)*smoothstep(.08,.46,diffuseColor.r);
          float bevel=smoothstep(.39,.69,abs(localPoint.y));
          outgoingLight+=rim*firing*bevel*(heat*(.24+grit)+edge*vec3(3.4,1.07,.13));
          outgoingLight+=vec3(.020,.027,.036)*bevel;
        }
        if(age>=0.){
          float glow=pow(max(.0,texture2D(wear,metre.xz*.164+metre.y*.03).b),4.);
          float flicker=1.+.19*sin(16.*age+7.*metre.x)+.11*sin(24.*age);
          outgoingLight+=heat*glow*flicker*(.41+grit*chips)*exp(-metre.y*1.3);
          float ash=texture2D(wear,metre.xz*.25).b;
          outgoingLight+=heat*(.092+.234*ash)*flicker*exp(-metre.y*1.64);
          outgoingLight+=vec3(1.,.31,.055)*exp(-age*5.2)*(.12+.63*grit)*exp(-.69*metre.y);
        }
        #include <opaque_fragment>
      `,
        )
  }
}

// The proxy and Blender mesh have one draw each. Swap geometry only so
// mounted lights, folded pose, weathering and collision all survive a late
// load. Validate the five sockets before replacing any of the assemblies.
function spans(scene: T.Object3D, trusses: T.Mesh[], decks: T.Mesh[]) {
  return model(scene, 'bridge-span', (asset) => {
    const names = ['Truss_A', 'Truss_B', 'Cage_01', 'Cage_02', 'Cage_03']
    const parts = names.map((name) => {
      const piece = asset.getObjectByName(name)
      if (!(piece instanceof T.Mesh) || !piece.geometry.hasAttribute('color')) throw Error('Missing ' + name)
      return piece
    })
    trusses.forEach((_, i) => fold(parts[i].geometry, i))
    // Restore the exact tread dimensions lost to meshopt's millimetre
    // rounding. Otherwise the 4.65 m landing is slightly below the boot.
    decks.forEach((_, i) => {
      const [, , w, h, d] = bridgeSteps[i]
      const geometry = parts[i + trusses.length].geometry
      geometry.computeBoundingBox()
      const { min, max } = geometry.boundingBox!
      const sx = w / (max.x - min.x)
      const sy = h / (max.y - min.y)
      const sz = d / (max.z - min.z)
      const p = geometry.getAttribute('position')
      for (let k = 0; k < p.count; k++) {
        p.setXYZ(k, sx * (p.getX(k) - min.x) - w / 2, sy * (p.getY(k) - min.y), sz * (p.getZ(k) - min.z) - d / 2)
      }
      geometry.computeBoundingBox()
      geometry.computeBoundingSphere()
    })
    const mounts = [...trusses, ...decks]
    mounts.forEach((mount, i) => {
      const previous = mount.geometry
      mount.geometry = parts[i].geometry
      mount.name = names[i]
      previous.dispose()
    })
    // All five use a single untextured enamel for Blender inspection.
    parts[0].material.dispose()
  })
}

export function createCollapse(scene: T.Object3D, weather: T.Texture, decks: T.Mesh[]) {
  const trusses: T.Mesh[] = []
  const rand = sequence(871)
  const spray = shockFront(scene, collapseHits.length, true)
  const sections = collapseCover.map(([x, z, w, h, d], index) => {
    const steel = section(index)
    const ray = cutter()
    const fallen = debris(w, h, d, rand)
    const dust = plume(weather, w)
    const ageUniform = dust.material.uniforms.age
    fallen.layers.enable(7)
    steel.layers.enable(7)
    trusses.push(steel)
    weathering(fallen.material, weather, ageUniform, ray.material.uniforms.end)
    weathering(steel.material, weather, ageUniform, ray.material.uniforms.end, 0.9 * Math.round(w / 1.8))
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
      spray.add(x, 0.028, z, age, w * 0.39)
      const t = clamp(1 + age / duration)
      ageUniform.value = age
      const recoil = age >= 0 ? Math.abs(Math.sin(17 * age)) * Math.exp(-6.9 * age) : 0
      const roll = Math.sin(Math.PI * t)
      const side = index ? -1 : 1
      // Driven down by the Warden's beam, then ballistic under gravity.
      const y = height + (h * 0.52 - height) * t + 0.5 * 9.81 * duration * duration * t * (1 - t)
      steel.position.set(startX + (x - startX) * t, y + recoil * 0.48, lat + (z - lat) * t)
      steel.scale.x = T.MathUtils.lerp(1, restWidth(w), t)
      steel.morphTargetInfluences![0] = T.MathUtils.smoothstep(age, -0.014, 0.164)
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
  const advance = (m: Mission) => {
    spray.reset()
    for (const update of sections) update(m)
  }
  return Object.assign(advance, { ready: spans(scene, trusses, decks) })
}
