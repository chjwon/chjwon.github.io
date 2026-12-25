import * as T from 'three'
import type { Mission } from './mission'
import { Tile, streetAtlas } from './boulevard-art'
import { Geometry, Lights, fire } from './boulevard-mesh'
import { grain, asphalt } from './boulevard-road'
import { barricade, sedan, rescue } from './boulevard-vehicles'

const metal = 0x455666,
  dark = 0x101c2a,
  white = 0xe4faff,
  brake = 0xff361c,
  blue = 0x65dcff

function tower(b: Geometry, x: number, z: number, w: number, d: number, h: number, tile: Tile, tint: number) {
  const u = w / 2,
    v = d / 2
  const stories = Math.ceil(h / (tile === Tile.Skyline ? 48 : 19))
  for (let j = 0; j < stories; j++) {
    const y = (h * (j + 0.5)) / stories,
      k = h / stories
    for (const s of [-1, 1]) {
      b.panel(s === 1 ? 'x' : '-x', x + s * u, y, z, d, k, tile, tint)
      b.panel(s === 1 ? 'z' : '-z', x, y, z + s * v, w, k, tile, tint)
    }
  }
  b.box(x, h, z, w + 0.3, 0.42, d + 0.3, metal)
  b.box(x, h + 1, z, w * 0.46, 2, d * 0.66, dark)
  b.box(x, h + 2.8, z, 0.132, 5.6, 0.13, metal)
  b.box(x, h + 5.7, z, 0.3, 0.38, 0.3, brake, true)
}

function district(b: Geometry, l: Lights, random: () => number) {
  for (const s of [-1, 1]) {
    for (let i = -10; i <= 10; i++) {
      const z = i * 13 + random() * 7,
        x = (50 + random() * 38) * s
      tower(b, x, z, 16 + random() * 18, 17, 35 + random() * 84, Tile.Skyline, 0x889ea9)
    }
    // Pavement, steel railings and brushed-granite frontage.
    b.box(17.75 * s, -0.04, 0, 7.46, 0.38, 225, 0x394955)
    b.box(14.061 * s, 0.049, 0, 0.18, 0.255, 225, 0x89949c)
    for (let i = -18; i <= 18; i++) {
      const z = i * 4
      b.box(17.82 * s, 0.152, z, 7.19, 0.01, 0.032, 0x18222a)
      b.box(14.34 * s, 0.61, z, 0.107, 1.21, 0.113, metal)
      b.box(14.34 * s, 1.16, z, 0.121, 0.061, 4.1, 0x758da0)
      b.box(14.34 * s, 0.72, z, 0.064, 0.089, 4.1, metal)
      b.box(14.34 * s, 0.998, z, 0.132, 0.113, 0.136, i % 2 ? 0xe58234 : white)
    }
    for (let i = -5; i <= 5; i++) {
      const k = i + 5 + (s === 1 ? 1 : 0),
        z = i * 18 + 4 * s
      const style = (k % 4) + 1
      const ad = [Tile.Watch, Tile.Wave, Tile.Moon, Tile.Watch, Tile.Safety][(k + (s > 0 ? 2 : 0)) % 5]
      const front = 21 + random() * 3
      const h = 28 + random() * 54,
        edge = front * s
      tower(b, (front + 11) * s, z, 22, 17.28, h, style, 0xadc1c9)
      for (let j = -4; j <= 4; j++) {
        b.box(
          edge,
          4 + h * 0.46,
          z + j * 2.1,
          0.35,
          h * 0.905,
          j % 4 === 0 ? 0.293 : 0.085,
          style === 3 ? 0x413c41 : 0x273848,
        )
      }
      if (k % 3 !== 2) {
        b.box(edge - 0.16 * s, h * 0.48 + 5, z + 8.41, 0.17, h * 0.9, 0.191, k % 3 ? 0x4d8dc3 : 0xc38054, true)
        b.box(edge - 0.16 * s, h * 0.48 + 5, z - 8.42, 0.16, h * 0.9, 0.094, 0x506580)
      }
      b.box(20.214 * s, 3.25, z, 3.83, 6.5, 17.956, 0x25313c)
      const face = s === 1 ? '-x' : 'x'
      for (const dir of [-1, 1]) {
        const mid = z + dir * 4.39,
          shop = Tile.Coffee + ((k + (dir > 0 ? 3 : 0)) % 6)
        b.panel(
          face,
          18.27 * s,
          2.31,
          mid,
          8.48,
          4.35,
          k % 5 === 0
            ? Tile.Shutter
            : shop === Tile.Coffee || shop === Tile.Chicken
              ? Tile.Suites
              : shop === Tile.Hotel
                ? Tile.Glass
                : Tile.Shop,
        )
        b.panel(face, 18.24 * s, 5.42, mid, 8.44, 1.62, shop, k % 3 === 1 ? 0x8da8b7 : 0xffffff)
        b.box(18.13 * s, 4.48, mid, 0.77, 0.21, 8.735, metal)
        b.box(17.72 * s, 4.41, mid, 0.105, 0.089, 7.889, k % 3 ? 0xb6dcff : 0xffb061, true)
        b.box(18.13 * s, 2.38, mid, 0.36, 4.77, 0.171, dark)
        b.box(18.154 * s, 2.38, mid + dir * 4.23, 0.41, 4.71, 0.346, 0x38485b)
        l.add(17.7 * s, 4.42, mid, 4.27, k % 3 ? blue : 0xff8546, 0.22, 1.95)
      }
      b.box(18.12 * s, 6.563, z, 0.532, 0.33, 17.9, 0x556069)
      if (k % 3 !== 2) {
        // Recessed shop entrances and gabled awnings.
        const cz = z + 4.4 * (k % 3 === 1 ? 1 : -1)
        b.box(18.104 * s, 2.04, cz, 0.276, 4.07, 2.34, dark)
        b.panel(face, 17.945 * s, 2.06, cz, 2.12, 3.67, Tile.Cabin)
        for (const side of [-1, 1]) b.box(17.913 * s, 1.75, cz + side * 0.16, 0.06, 0.672, 0.039, 0xb8c5c7)
        b.box(17.808 * s, 4.138, cz, 0.99, 0.279, 7.193, k % 3 === 1 ? 0x6f2829 : 0x104844)
        b.box(17.331 * s, 4.093, cz, 0.069, 0.037, 7.199, 0x987547)
        b.box(17.876 * s, 0.185, cz, 1.38, 0.08, 3.11, 0x607284)
        b.box(17.811 * s, 0.24, cz, 0.91, 0.078, 2.81, metal)
        b.box(17.34 * s, 1.085, cz + 2.48, 0.33, 1.882, 1.14, 0x0b1117)
        b.panel(face, 17.161 * s, 1.096, cz + 2.48, 1.017, 1.697, k % 3 ? Tile.Watch : Tile.Moon, 0x819caa)
      }
      if (k % 2 || k === 6) {
        // Giant corner screens face approaching traffic, with differing
        // frontage depths to break the canyon into distinct intersections.
        const x = 18.6 * s,
          z0 = z + 5.85
        b.box(x, 11.16, z0, 4.52, 8.98, 5.74, dark)
        b.panel(face, 16.3 * s, 11.16, z0, 5.61, 8.82, ad)
        for (const dir of [-1, 1]) {
          b.panel(dir > 0 ? 'z' : '-z', x, 11.16, z0 + dir * 2.89, 4.426, 8.82, ad)
          l.add(x, 10.8, z0 + dir * 3.09, 6.54, ad === Tile.Wave ? 0x119bff : 0xea3364, 0.21, 9.12)
        }
        b.box(x, 15.672, z0, 4.58, 0.059, 5.77, ad === Tile.Wave ? blue : 0xff8189, true)
      }
      const blade = 16.98 * s,
        cz = z - 5.19
      b.box(blade, 7.79, cz, 1.49, 6.62, 0.41, dark)
      b.box(blade, 5.16, cz, 2.72, 0.18, 0.18, metal)
      for (const f of [-1, 1])
        b.panel(f > 0 ? 'z' : '-z', blade, 7.79, cz + f * 0.219, 1.34, 6.44, Tile.Karaoke + (k % 4))
      if (k % 2 === 0) b.panel(face, 17.986 * s, 3, z - 0.68, 1.211, 1.59, Tile.Park)
    }

    for (let j = -6; j <= 6; j++) {
      const x = j * 14.43,
        z = (97 + random() * 17) * s
      tower(b, x, z, 14.05, 16, 22 + random() * 73, Tile.Skyline, 0x91a8ba)
      if (j % 3 === 0) b.box(x, 34, z - 8.12 * s, 0.36, 49, 0.25, 0xd79971, true)
    }
  }
  // A split crown and lit central mast terminate the main sightline.
  for (const s of [-1, 1]) {
    tower(b, 1 + s * 4.21, -94, 7.6, 9, 66 + s * 6, Tile.Glass, 0x7ea7bc)
    b.box(1 + s * 7.981, 39, -89.41, 0.29, 58, 0.17, 0x3bc8ff, true)
    b.box(1 + s * 4.21, 66 + s * 6, -89.46, 7.6, 0.45, 0.17, 0x9df4ff, true)
  }
}

function traffic(b: Geometry, l: Lights) {
  for (const s of [-1, 1]) {
    for (let i = -5; i <= 5; i++) {
      const z = i * 16 + 6
      b.box(s * 14.78, 4.11, z, 0.161, 8.24, 0.166, metal)
      b.box(s * 14.78, 0.708, z, 0.366, 1.422, 0.366, 0x2c3641)
      b.box(s * 13.02, 8.15, z, 3.59, 0.154, 0.14, metal)
      b.box(s * 11.02, 8.11, z, 1.549, 0.22, 0.72, dark)
      b.box(s * 11.02, 7.976, z, 1.476, 0.073, 0.632, white, true)
      l.add(s * 11.02, 7.927, z, 4.1, 0x96dfff, 0.53, 2.26)
      l.add(s * 11.02, 7.927, z, 7.22, blue, 0.35, 0.48)
      if (i % 2 === 0) {
        b.box(s * 14.82, 4.57, z, 2.34, 0.994, 0.162, metal)
        b.panel('z', s * 14.82, 4.57, z + 0.088, 2.265, 0.927, Tile.City)
      }
    }
  }
  for (const z of [-50, -15, 19, 54]) {
    for (const s of [-1, 1]) {
      b.box(14.54 * s, 3.63, z, 0.261, 7.32, 0.244, metal)
      b.box(14.54 * s, 1.15, z, 0.41, 2.3, 0.42, dark)
    }
    for (const h of [5.62, 6.17]) b.box(0, h, z, 29.11, 0.16, 0.19, metal)
    for (let x = -14; x < 15; x++) b.box(x, 5.92, z, 0.07, 0.61, 0.125, dark)
    const end = z === -50
    for (const s of [-1, 1]) {
      const x = s * 3.31
      b.box(x, 6.637, z + 0.395, 6.41, 2.08, 0.159, dark)
      for (const f of [-1, 1]) {
        const tile = s === 1 ? (end ? Tile.Bridge : Tile.Gangnam) : end ? Tile.Gangnam : Tile.Safety
        b.panel(f > 0 ? 'z' : '-z', x, 6.637, z + 0.395 + 0.092 * f, 6.285, 1.957, tile)
      }
      b.box(x, 7.72, z + 0.37, 6.39, 0.094, 0.52, metal)
      b.box(x, 7.72, z + 0.629, 4.39, 0.05, 0.05, 0xa9dcda, true)
      for (const mid of [s * 4.7, s * 10.14]) {
        b.box(mid, 5.202, z, 2.41, 0.641, 0.45, 0x08131a)
        for (let j = 0; j < 4; j++) {
          const px = mid - 0.84 + j * 0.56
          b.box(px, 5.207, z, 0.41, 0.427, 0.49, j === 0 ? brake : 0x23313b, true)
          if (j === 0) for (const f of [-1, 1]) l.add(px, 5.2, z + 0.27 * f, 1.54, brake, 0.74)
        }
      }
    }
  }
  for (const s of [-1, 1]) {
    for (let x = -12; x < 14; x += 4) barricade(b, x, s * 64, 3.896, 1.45, 1.13)
    for (let x = -11; x <= 11; x += 4.4) sedan(b, l, x, s * (68 + Math.abs(x * 0.348)), 2.056, 1.56, 4.6, metal, true)
  }
}

export function createBoulevard(scene: T.Scene, cover: number[][]) {
  let seed = 420
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const texture = streetAtlas(random)
  const noise = grain(random)
  const clock = { value: 0 },
    busPos = { value: 36 },
    flash = { value: 0 }
  const base = new T.MeshBasicMaterial({ map: texture, vertexColors: true, side: T.DoubleSide })
  const paint = base.clone()
  // Small screen-space highlights from the upper floors and passing beacon.
  paint.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { clock, busPos, flash })
    shader.vertexShader =
      'varying vec3 world;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nworld=(modelMatrix*vec4(position,1.)).xyz;',
      )
    shader.fragmentShader =
      'varying vec3 world; uniform float clock,busPos,flash;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec3 n=normalize(cross(dFdx(world),dFdy(world)));
      vec3 delta=cameraPosition-world;
      vec3 view=normalize(delta);
      float rim=pow(1.-clamp(dot(view,n),0.,1.),3.);
      vec3 r=reflect(-view,n);
      float sky=smoothstep(.08,.85,r.y);
      float stripe=smoothstep(.87,1.,sin(r.x*10.+.26*world.z));
      float siren=.14+.86*pow(max(0.,sin(clock*13.*sign(world.x))),4.);
      vec3 color=mix(vec3(1.,.021,.008),vec3(.019,.14,.87),step(0.,world.x));
      vec3 deltaBus=world-vec3(0.,3.,busPos);
      outgoingLight*=vec3(.45,.57,.68)+.16*n.y;
      outgoingLight+=vec3(.08,.17,.26)*(.36*sky+.49*stripe*rim+.18*rim);
      outgoingLight+=color*siren*exp(-.46*length(deltaBus))*.67;
      outgoingLight+=vec3(.51,.26,.09)*exp(-length(delta)*.67)*flash;
      #include <opaque_fragment>`,
      )
  }
  const city = new Geometry(),
    lamps = new Lights(),
    parked = new Geometry(),
    bus = new Geometry(),
    beacon = new Lights()
  const fires: [number, number, number][] = []
  district(city, lamps, random)
  traffic(city, lamps)
  for (const [index, [x, z, w, h, d]] of cover.entries()) {
    if (d < 4) barricade(parked, x, z, w, h, d)
    else {
      const hot = [1, 4, 7, 12].includes(index)
      const color = [0x6989a7, 0x874e45, 0xe6d67c, 0x738186, 0xbac8cc][index % 5]
      sedan(parked, lamps, x, z, w, h, d, hot ? 0x454850 : color, !hot && index % 3 !== 0)
      if (hot) {
        fires.push([x, 0.937, z - 1.51])
        lamps.add(x, 1.51, z - 1.616, 4.927, 0xff4203, 0.81, 4.31)
        lamps.add(x, 1.284, z - 1.546, 2.71, 0xff9c21, 0.69, 1.96)
      }
    }
  }
  rescue(bus, beacon)
  const road = asphalt(cover, noise, random)
  const coach = new T.Group()
  const strobe = beacon.mesh(clock)
  const distress = fire([[0, 1.5, -3.3]], clock, noise)
  distress.scale.set(0.62, 0.52, 1)
  distress.visible = false
  const axle = new Geometry()
  for (const s of [-1, 1]) axle.wheel(s * 1.233, 0.452, 0, s)
  const front = axle.mesh(paint)
  front.geometry.translate(0, -0.452, 0)
  front.position.set(0, 0.452, -2.195)
  const rear = front.clone()
  rear.position.z = 2.186
  coach.add(bus.mesh(paint), strobe, distress, front, rear)
  const street = new T.Group()
  const smoke = fire(fires, clock, noise)
  const gloss = lamps.mesh(clock)
  gloss.renderOrder = 2
  const ambient = new T.HemisphereLight(0xc1d9ff, 0x682d25, 1.33)
  const key = new T.DirectionalLight(0xaaaaff, 1.97)
  key.position.set(2, 5, 6)
  street.add(city.mesh(base), parked.mesh(paint), coach, smoke, gloss, ambient, key)
  // Distant haze and low, moving storm clouds follow the camera.
  const sky = new T.Mesh(
    new T.SphereGeometry(165, 24, 12),
    new T.ShaderMaterial({
      uniforms: { noise: { value: noise }, clock },
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `
      varying vec3 look;
      void main(){
        look=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec3 look;
      uniform sampler2D noise;
      uniform float clock;
      void main(){
        vec3 d=normalize(look);
        vec2 s=d.xz/max(.06,d.y)+clock*vec2(.004,.002);
        float c=.59*texture2D(noise,s*.018).x+.29*texture2D(noise,s*.04).y+.12*texture2D(noise,s*.134).z;
        vec3 h=mix(vec3(.028,.062,.106),vec3(.002,.007,.022),smoothstep(.0,.77,d.y));
        gl_FragColor=vec4(h*(.45+c*.97),1.);
        #include <colorspace_fragment>
      }`,
    }),
  )
  street.add(sky)
  const background = scene.background,
    atmosphere = scene.fog
  scene.background = new T.Color(0x142942)
  scene.fog = new T.FogExp2(0x263e57, 0.0098)
  scene.add(street, road.floor)
  return {
    setReflections: road.setReflections,
    update(m: Mission, dt: number, camera: T.PerspectiveCamera) {
      clock.value = m.time
      sky.position.copy(camera.position)
      flash.value = m.flash
      busPos.value = m.busZ
      coach.position.z = m.busZ
      // Rolling without slipping, including stops at each ambush.
      front.rotation.x = rear.rotation.x = (m.busZ - 36) / 0.452
      distress.visible = m.busHP < 35
      coach.position.y = 0.009 * Math.sin(m.time * 8)
      road.update(m.time, m.busZ, m.flash)
      key.position.x = 2 + camera.position.x * 0.13
      if (dt > 0) coach.rotation.z = 0.0024 * Math.sin(m.time * 3)
    },
    dispose() {
      scene.remove(street, road.floor)
      scene.background = background
      scene.fog = atmosphere
      road.dispose()
      street.traverse((o) => {
        if (o instanceof T.Mesh && o !== rear) o.geometry.dispose()
      })
      texture.dispose()
      noise.dispose()
      base.dispose()
      paint.dispose()
      gloss.material.dispose()
      smoke.material.dispose()
      distress.material.dispose()
      strobe.material.dispose()
      sky.material.dispose()
    },
  }
}
