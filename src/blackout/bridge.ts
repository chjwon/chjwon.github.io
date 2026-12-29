import * as T from 'three'
import { model, stationFinish } from './asset'
import { roadSections, busAtBridge, type Mission } from './mission'
import { createCollapse } from './bridge-collapse'
import { fallingWalkway } from './boot-scene'
import { relayLamp, serviceRing } from './bridge-relay'
import { createBarrage } from './bridge-barrage'
import { createAttacks } from './bridge-attacks'
import { Geometry, Lights } from './boulevard-mesh'
import { streetAtlas } from './boulevard-art'
import { arrival, northGate, brakeTime, northLane } from './crossing'
import { triage } from './triage'
import { rescueBus } from './boulevard-bus'
import { rescue } from './boulevard-vehicles'
import { Batch, artwork, canvas, lamps, finish, sequence } from './bridge-mesh'
import { bridgeMist, createDawn, makeWeather } from './bridge-sky'
import { road } from './bridge-road'
import { sunAtlas, sunDirection, visibility, type SunUniforms } from './bridge-sun'
import { createCarrier } from './bridge-boss'

const deep = 0x182a39,
  seam = 0x0a1721,
  steel = 0x395965,
  pale = 0x708891,
  trim = 0x9badad
const paint = 0x366470,
  ochre = 0xfca93e,
  white = 0xffecc5,
  red = 0xff4116,
  blue = 0x8ec1d1

function arch(b: Batch, lit: Batch, beacons: Batch) {
  const height = (z: number) => 1.16 + 17.9 * (1 - (z / 48) ** 2)
  for (const side of [-1, 1]) {
    const x = side * 10.82
    for (let z = -48; z < 48; z += 3) {
      const h = height(z),
        next = height(z + 3)
      // Upper and lower box chords with welded flanges.
      for (const off of [0, 1.46]) {
        b.beam([x, h + off, z], [x, next + off, z + 3], 0.92, 0.56, paint)
        for (const k of [-1, 1])
          b.beam([x, h + off + k * 0.29, z], [x, next + off + k * 0.29, z + 3], 1.076, 0.077, pale)
      }
      b.beam(
        [x - side * 0.248, h + (z % 2 ? 0 : 1.46), z],
        [x - side * 0.248, next + (z % 2 ? 1.46 : 0), z + 3],
        0.23,
        0.21,
        steel,
      )
      b.beam(
        [x + side * 0.248, h + (z % 2 ? 0 : 1.46), z],
        [x + side * 0.248, next + (z % 2 ? 1.46 : 0), z + 3],
        0.23,
        0.21,
        steel,
      )
      if (z % 6 === 0) {
        b.box(x, h * 0.5, z, 0.49, h, 0.59, paint)
        for (const dz of [-0.284, 0.284]) b.box(x, h * 0.5, z + dz, 0.612, h, 0.069, steel)
        b.box(x, h + 0.72, z, 0.92, 1.77, 0.14, deep)
        b.box(x, h, z, 1.17, 1, 0.76, steel)
        b.box(x, 0.83, z, 0.89, 1.66, 1.01, deep)
        for (const y of [0.32, 1.3, 1.56, h - 0.79]) b.box(x, y, z, 0.78, 0.15, 0.85, pale)
        for (const dz of [-0.21, 0.21])
          for (const dy of [-0.26, 0.26]) {
            b.box(x - 0.6 * side, h + dy, z + dz, 0.055, 0.072, 0.072, trim)
          }
        if (z < 42) {
          for (const dx of [-0.13, 0.13]) {
            b.beam([x + dx, 1.13, z], [x + dx, height(z + 6) - 0.5, z + 6], 0.055, 0.055, deep)
            b.beam([x + dx, h - 0.5, z], [x + dx, 1.13, z + 6], 0.055, 0.055, pale)
          }
        }
      }
      if (z % 12 === 0) {
        beacons.box(x, h + 2, z, 0.21, 0.39, 0.21, red)
        b.box(x, h + 1.8, z, 0.26, 0.19, 0.26, seam)
      }
    }
    // The roadway continues beyond the closed span.
    for (const end of [-1, 1]) {
      for (let n = 0; n < 16; n++) {
        const k = n * 6 - 48,
          z = (n * 6 + 48) * end
        b.beam([x, height(k), z], [x, height(k + 6), z + 6 * end], 0.96, 1.09, steel)
        b.box(x, height(k) * 0.5, z, 0.36, height(k), 0.47, steel)
        if (n > 0 && n % 2 === 0) b.box(x * 0.5, height(k) + 0.36, z, Math.abs(x), 0.49, 0.66, steel)
      }
    }
  }
  // Riveted overhead lattice.
  for (let z = -36; z <= 36; z += 12) {
    const h = height(z)
    // Two chords are rendered separately so the real span loses its web
    // when those sections fall into the lanes below.
    const first = z === -12 ? 3 : 0
    const last = z === 0 ? 7 : 12
    const mid = -10.8 + 0.9 * (first + last)
    const length = 1.8 * (last - first)
    for (const y of [h, h + 1.38]) {
      b.box(mid, y, z, length + 0.1, 0.33, 0.56, paint)
      b.box(mid, y - 0.18, z, length + 0.2, 0.054, 0.677, pale)
    }
    for (let j = first; j < last; j++) {
      const x = -10.8 + 1.8 * j
      b.beam([x, h + (j % 2 ? 1.34 : 0), z], [x + 1.8, h + (j % 2 ? 0 : 1.34), z], 0.18, 0.271, steel)
    }
    for (const side of [-1, 1]) {
      b.beam([side * 10.75, h - 3.8, z], [side * 6.43, h, z], 0.4, 0.51, paint)
      b.beam([side * 10.75, h - 1.5, z], [side * 8.27, h, z], 0.223, 0.327, steel)
      if (z < 36) {
        b.beam([side * 10.8, h + 0.8, z], [-side * 10.8, height(z + 12) + 0.8, z + 12], 0.274, 0.26, steel)
      }
      b.box(side * 6.37, h - 0.26, z, 0.91, 0.21, 0.59, deep)
      if (z % 24 || side < 0) lit.box(side * 6.37, h - 0.378, z, 0.78, 0.036, 0.43, white)
    }
  }
}

function rails(b: Batch, lit: Batch, gate: Batch, blink: Batch) {
  for (const side of [-1, 1]) {
    const x = side * 10.17
    b.box(x, 0.247, 0, 0.34, 0.494, 290, 0x59626a)
    b.box(x, 0.573, 0, 0.29, 0.163, 290, pale)
    for (const y of [0.69, 1.022]) b.box(x, y, 0, 0.17, 0.113, 290, trim)
    b.box(x, 0.922, 0, 0.11, 0.05, 290, deep)
    b.box(x, 0.754, 0, 0.11, 0.05, 290, deep)
    b.box(x, -0.26, 0, 1, 0.59, 290, deep)
    for (let z = -51; z <= 51; z += 1.5) {
      b.box(x, 0.76, z, 0.21, 0.684, 0.104, steel)
      if (z % 3 === 0) {
        b.box(x - 0.17 * side, 0.53, z, 0.062, 0.36, 0.197, seam)
        b.box(x - 0.205 * side, 0.565, z, 0.045, 0.18, 0.114, ochre)
      }
      if (z % 12 === 0) {
        // Sodium street lighting and alternating red navigation beacons.
        const center = side * 10.31
        b.box(center, 3.61, z, 0.104, 7.24, 0.144, pale)
        b.box(center, 0.91, z, 0.21, 1.82, 0.24, deep)
        b.beam([center, 7.2, z], [side * 7.69, 7.66, z], 0.126, 0.126, pale)
        b.beam([center, 6.3, z], [side * 8.62, 7.52, z], 0.058, 0.058, pale)
        b.box(side * 7.29, 7.62, z, 1.18, 0.254, 0.51, deep)
        const bulb = z === 0 || z > 0 === side > 0 ? lit : b
        bulb.box(side * 7.29, 7.489, z, 1.03, 0.088, 0.456, white)
        bulb.box(side * 7.29, 7.518, z + 0.25, 0.87, 0.048, 0.021, ochre)
        bulb.box(side * 7.29, 7.518, z - 0.25, 0.87, 0.048, 0.021, ochre)
      }
    }
  }
  for (const side of [-1, 1]) {
    const z = side * 51
    b.box(0, -0.26, side * 98, 20.8, 0.45, 93, 0x434247)
    // Keep the far span alive when the north approach opens for 07.
    for (const s of [-1, 1]) {
      b.box(s * 0.16, -0.029, side * 98, 0.13, 0.012, 92, ochre)
      b.box(s * 9.06, -0.029, side * 98, 0.145, 0.012, 92, white)
      for (let k = 0; k < 14; k++) {
        const at = side * (54 + k * 6.6)
        b.box(s * 4.62, -0.029, at, 0.186, 0.012, 3.51, white)
        if (k % 2) continue
        b.box(s * 10.14, 3.65, at, 0.141, 7.3, 0.126, pale)
        b.beam([s * 10.14, 7.23, at], [s * 7.35, 7.62, at], 0.15, 0.15, pale)
        lit.box(s * 7.47, 7.56, at, 1.24, 0.17, 0.47, white)
      }
    }
    const barrier = side < 0 ? gate : b
    barrier.box(0, 0.52, z, 20.22, 1.04, 0.59, 0x6c747c)
    barrier.box(0, 0.57, z, 20.25, 0.45, 0.61, deep)
    for (let i = -12; i <= 12; i++) {
      barrier.box(i * 0.81, 0.57, z, 0.31, 0.512, 0.626, ochre, 0.41)
      if (i % 3 === 0) {
        barrier.box(i * 0.81, 1.13, z, 0.29, 0.24, 0.32, seam)
        const lens = side < 0 ? blink : lit
        lens.box(i * 0.81, 1.285, z, 0.19, 0.156, 0.223, red)
      }
    }
  }
}

function barricades(b: Batch, lit: Batch, cover: number[][]) {
  const rand = sequence(3522)
  for (const [index, [x, z, w, h, d]] of cover.entries()) {
    if (roadSections[5].includes(index)) continue
    if (index % 3 === 1) {
      b.box(x, h / 2, z, w, h, d, 0x333f42, 0, true)
      for (const side of [-1, 1]) {
        for (const offset of [-0.422, -0.35, 0.35, 0.422]) {
          b.box(x + w * offset, h * 0.5, z, 0.086, h + 0.027, d + 0.028, deep)
          b.box(x + w * offset, h * 0.76, z + 0.5 * d, 0.121, 0.2, 0.064, steel)
        }
        b.box(x, h * 0.55, z + side * d * 0.49, w * 0.617, h * 0.614, 0.057, seam)
        b.box(x, h * 0.55, z + side * d * 0.51, w * 0.574, h * 0.547, 0.057, 0x4b554d)
        for (let j = -3; j <= 3; j++)
          b.box(x + j * w * 0.067, h * 0.551, z + side * d * 0.542, 0.052, h * 0.451, 0.033, 0x313935)
        b.box(x + w * 0.38 * side, h * 0.55, z + 0.51 * d, 0.19, 0.35, 0.09, trim)
        b.box(x + w * 0.38 * side, h * 0.75, z + 0.516 * d, 0.119, 0.068, 0.057, red)
      }
      for (const y of [0.08, h - 0.093]) b.box(x, y, z, w + 0.03, 0.146, d + 0.064, deep)
    } else {
      const hue = rand() < 0.5 ? 0x777775 : 0x627078
      b.box(x, 0.135, z, w, 0.27, d, hue, 0, true)
      b.box(x, h * 0.58, z, w - 0.1, h * 0.83, d * 0.51, hue, 0, true)
      for (const side of [-1, 1]) {
        b.part(new T.BoxGeometry(w - 0.083, 0.486, d * 0.22), hue, x, 0.359, z + side * d * 0.314, [-0.53 * side, 0, 0])
        b.box(x, h * 0.7, z + 0.258 * d * side, w - 0.155, 0.32, 0.041, 0x192127)
        for (let j = -4; j <= 4; j++)
          b.box(x + (j * (w - 0.54)) / 8, h * 0.7, z + 0.283 * d * side, 0.182, 0.372, 0.039, ochre, -0.53)
        b.box(x + side * (w * 0.5 - 0.282), h + 0.021, z, 0.25, 0.065, 0.196, seam)
        if (index % 4 === 2) lit.box(x + side * (w * 0.5 - 0.282), h + 0.062, z, 0.174, 0.044, 0.139, red)
        b.box(x + side * w * 0.33, 0.105, z, 0.293, 0.21, d + 0.03, seam)
        for (const k of [-1, 1]) {
          b.box(x + side * w * 0.391, h - 0.071, z + k * d * 0.26, 0.24, 0.031, 0.013, steel)
          b.box(x + side * w * 0.391, h - 0.134, z + k * d * 0.27, 0.09, 0.053, 0.062, seam)
        }
      }
    }
  }
}

function freewaySigns(scene: T.Scene, b: Batch) {
  const ctx = canvas(1536, 384)
  ctx.fillStyle = '#0b453d'
  ctx.fillRect(0, 0, 1536, 384)
  ctx.strokeStyle = '#d2efeb'
  ctx.lineWidth = 9
  ctx.beginPath()
  ctx.roundRect(12, 12, 1512, 360, 21)
  ctx.stroke()
  ctx.fillStyle = '#f0fafb'
  ctx.font = '900 117px sans-serif'
  ctx.fillText('한강대교', 64, 169)
  ctx.font = '600 50px sans-serif'
  ctx.fillText('Hangang Bridge', 72, 252)
  ctx.font = '800 77px sans-serif'
  ctx.fillText('용산  Yongsan', 817, 148)
  ctx.fillStyle = '#fac949'
  ctx.fillRect(797, 191, 625, 112)
  ctx.fillStyle = '#151f29'
  ctx.font = '900 58px sans-serif'
  ctx.fillText('통제구간    CLOSED', 835, 270)
  ctx.fillStyle = '#f4f6ef'
  ctx.fillRect(708, 41, 6, 298)
  ctx.beginPath()
  ctx.arc(575, 165, 81, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#1d5080'
  ctx.beginPath()
  ctx.arc(575, 165, 71, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = 'white'
  ctx.font = 'bold 81px Arial'
  ctx.fillText('21', 531, 192)
  const label = new T.MeshBasicMaterial({ map: artwork(ctx), color: 0xb3c5c9 })
  for (const side of [-1, 1]) {
    const z = -36 * side,
      x = -4.68 * side
    b.box(x, 6.17, z, 8.21, 2.14, 0.255, deep)
    for (const dx of [-2.97, 2.97]) {
      b.box(x + dx, 7.74, z, 0.166, 1.38, 0.188, steel)
      b.box(x + dx, 5.016, z + side * 0.126, 0.754, 0.109, 0.37, seam)
    }
    const panel = new T.Mesh(new T.PlaneGeometry(8, 2), label)
    panel.position.set(x, 6.17, z + side * 0.136)
    panel.rotation.y = side > 0 ? 0 : Math.PI
    scene.add(panel)
  }
}

// Project dirt at world scale so the texture stays continuous around bevels.
function weatheredPaint(texture: T.DataTexture, sky: SunUniforms) {
  const material = finish()
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sky)
    shader.uniforms.wearMap = { value: texture }
    shader.vertexShader =
      'varying vec3 exposed;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nexposed=position;')
    shader.fragmentShader =
      visibility +
      'varying vec3 exposed;uniform sampler2D wearMap;\n' +
      shader.fragmentShader
        .replace(
          '#include <opaque_fragment>',
          `
        // Wet steel picks up cold sky fill and a low amber rim on the
        // unoccluded side of the arches. Specular widens with surface wear.
        vec3 normalWS=inverseTransformDirection(normal,viewMatrix);
        vec3 reflected=reflect(normalize(exposed-cameraPosition),normalWS);
        float lit=sunlight(exposed+normalWS*.059);
        float sheen=pow(max(0.,dot(reflected,sunRay)),mix(36.,175.,wear.r));
        float edge=pow(1.-clamp(dot(normalize(cameraPosition-exposed),normalWS),0.,1.),3.);
        outgoingLight=mix(outgoingLight*vec3(.41,.63,.88),outgoingLight,lit);
        outgoingLight+=vec3(1.39,.57,.127)*lit*(sheen+edge*.36*max(0.,dot(normalWS,sunRay)));
        outgoingLight+=vec3(.056,.118,.201)*edge*max(.0,reflected.y);
        float pole=mod(exposed.z+6.,12.)-6.;
        vec3 dl=vec3(7.29*sign(exposed.x)-exposed.x,7.46-exposed.y,-pole);
        outgoingLight+=vec3(1.,.41,.147)*pow(max(.0,dot(reflected,normalize(dl))),74.)/(1.+.14*dot(dl,dl));
        #include <opaque_fragment>`,
        )
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec2 surface=exposed.xz+vec2(.37,.95)*exposed.y;
      vec3 wear=texture2D(wearMap,surface*.34).rgb;
      vec3 streak=texture2D(wearMap,surface*vec2(.6,.077)).rgb;
      float chips=smoothstep(.66,.83,.61*wear.g+.39*wear.r);
      float shade=.61+.268*wear.r+.24*streak.b+.17*streak.g;
      shade*=.71+.29*smoothstep(.0,.55,exposed.y);
      float rust=max(.0,.462-streak.b)*1.03;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.146,.057,.021),rust);
      diffuseColor.rgb*=shade*(1.-chips*.72);
    `,
        )
  }
  return material
}

function plates(scene: T.Scene, cover: number[][]) {
  const ctx = canvas(1024, 256)
  ctx.fillStyle = '#273138'
  ctx.fillRect(0, 0, 1024, 256)
  ctx.strokeStyle = '#acb5b5'
  ctx.lineWidth = 8
  ctx.strokeRect(8, 8, 1008, 240)
  ctx.fillStyle = '#f3ba65'
  ctx.fillRect(26, 29, 194, 195)
  ctx.fillStyle = '#151f24'
  ctx.beginPath()
  ctx.moveTo(123, 49)
  ctx.lineTo(42, 200)
  ctx.lineTo(204, 200)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#ffcc58'
  ctx.font = '900 119px Arial'
  ctx.fillText('!', 103, 184)
  ctx.fillStyle = '#d7d9d5'
  ctx.font = 'bold 104px sans-serif'
  ctx.fillText('차 량 진 입 금 지', 254, 128)
  ctx.font = 'bold 57px Arial'
  ctx.fillText('ROAD  CLOSED    /    04', 264, 205)
  for (const x of [26, 998])
    for (const y of [21, 235]) {
      ctx.fillStyle = '#101719'
      ctx.beginPath()
      ctx.arc(x, y, 8, 0, Math.PI * 2)
      ctx.fill()
    }
  const map = artwork(ctx)
  const panels = new T.InstancedMesh(
    new T.PlaneGeometry(0.863, 0.219),
    new T.MeshPhongMaterial({ map }),
    cover.length * 2,
  )
  const matrix = new T.Matrix4()
  let index = 0
  for (const [j, [x, z, , h, d]] of cover.entries()) {
    if (j % 4 !== 0 || roadSections[5].includes(j)) continue
    for (const s of [-1, 1]) {
      const crate = j % 3 === 1
      matrix.makeRotationY(s > 0 ? 0 : Math.PI)
      matrix.multiply(new T.Matrix4().makeRotationX(crate ? 0 : -0.53 * s))
      matrix.setPosition(x, crate ? h * 0.566 : 0.384, z + s * (crate ? d * 0.56 + 0.032 : d * 0.448))
      panels.setMatrixAt(index++, matrix)
    }
  }
  panels.count = index
  scene.add(panels)
}

function objective(scene: T.Scene, frame: Batch, x: number, z: number, index: number) {
  // An inner housing stays in the static shadow atlas with either shell.
  frame.box(x, 0.884, z, 0.97, 1.768, 0.51, deep)
  const b = new Batch()
  b.box(x, 0.17, z, 1.14, 0.34, 0.82, deep, 0, true)
  b.box(x, 1, z, 0.81, 1.58, 0.52, seam)
  const bars = new Batch()
  for (const dx of [-0.45, 0.45]) {
    b.box(x + dx, 1.024, z, 0.22, 1.64, 0.683, steel, 0, true)
    b.box(x + dx, 0.991, z, 0.243, 0.82, 0.696, deep)
    b.box(x + dx, 1.065, z, 0.086, 1.174, 0.713, ochre)
    for (let j = 0; j < 5; j++) b.box(x + dx, 0.57 + j * 0.24, z, 0.1, 0.101, 0.72, seam, 0.32)
  }
  b.box(x, 1.709, z, 1.131, 0.258, 0.815, pale, 0, true)
  for (let j = 0; j < 6; j++) bars.box(x, 0.466 + j * 0.071, z, 0.617, 0.025, 0.61, 0xffffff)
  for (const i of [-2, 0, 2]) bars.box(x, 0.977 + i * 0.08, z, 1.18, 0.016, 0.28, 0x8e98ac)
  bars.box(x, 1.83, z, 0.791, 0.056, 0.588, 0xffffff)
  const signal = bars.mesh(lamps())
  const lamp = relayLamp(scene, x, z, index)
  const floor = serviceRing()
  floor.position.set(x, 0.018, z)
  const cabinet = b.mesh(finish())
  scene.add(cabinet, signal, floor)
  function install(relay: T.Group) {
    relay.position.set(x, 0, z)
    lamp.install(relay)
    scene.add(relay)
    cabinet.visible = false
  }
  function update(m: Mission, reducedFlashes: boolean) {
    const on = m.pylonOnline(index)
    const emergency = m.rebootPylon === index
    const tint = emergency ? 0xff7822 : blue
    const intensity = reducedFlashes ? 1.12 : 1.9 + 0.83 * Math.sin(m.time * (emergency ? 3.8 : 4))
    signal.material.color.setHex(tint).multiplyScalar(on ? intensity : 0.019)
    lamp.update(m, on, emergency, reducedFlashes)
    floor.visible = on
    floor.material.color.setHex(tint)
  }
  return { install, update }
}

function beacon(color: number, radius: number, height: number) {
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    uniforms: { tint: { value: new T.Color(color) }, time: { value: 0 } },
    vertexShader: `varying vec2 v;
    void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
      uniform vec3 tint;
      uniform float time;
      varying vec2 v;
      void main(){
        float bands=pow(max(.0,cos(v.y*23.-time*4.5)),16.);
        float column=pow(max(.0,cos(v.x*62.832)),38.);
        gl_FragColor=vec4(tint,(.174+.39*bands+.26*column)*pow(1.-v.y,1.74));
      }`,
  })
  return new T.Mesh(
    new T.CylinderGeometry(radius * 1.39, radius, height, 46, 1, true).translate(0, height * 0.5, 0),
    material,
  )
}

function extraction(scene: T.Scene) {
  const group = new T.Group()
  const marker = beacon(0xffb23f, 1.93, 2.6)
  group.position.set(0, 0.021, -43)
  group.add(marker)
  const markings = new Batch()
  for (let i = 0; i < 8; i++) {
    markings.part(new T.RingGeometry(1.73, 1.876, 12, 1, (i * Math.PI) / 4, 0.664), ochre, 0, 0, 0, [
      -Math.PI / 2,
      0,
      0,
    ])
  }
  markings.box(0, 0, 0, 2.1, 0.024, 0.17, white)
  for (const s of [-1, 1]) markings.box(0.962 * s, 0, 0, 0.185, 0.024, 2.16, white)
  group.add(markings.mesh(lamps()))
  scene.add(group)
  return (m: Mission) => {
    group.visible = !m.boss && m.status !== 'won'
    marker.material.uniforms.time.value = m.time
  }
}

export function createBridge(scene: T.Scene, cover: number[][], probe: T.Texture | null) {
  scene.fog = new T.FogExp2(0xb28f84, 0.0091)
  const key = new T.DirectionalLight(0xffb66f, 2.55)
  key.position.copy(sunDirection)
  const fill = new T.DirectionalLight(0x87d2fa, 0.45)
  fill.position.set(-0.6, 0.62, 0.421)
  scene.add(key, fill, new T.HemisphereLight(0xcbe7ff, 0x5f5467, 1.05))
  const weather = makeWeather()
  const dawn = createDawn(scene, weather)
  const mist = bridgeMist(scene, weather)

  const frame = new Batch(),
    lights = new Batch(),
    markers = new Batch()
  arch(frame, lights, markers)
  const gate = new Batch(),
    blink = new Batch()
  rails(frame, lights, gate, blink)
  const barrier = new T.Group()
  barrier.add(gate.mesh(finish()), blink.mesh(lamps()))
  scene.add(barrier)
  barricades(frame, lights, cover)
  freewaySigns(scene, frame)
  plates(scene, cover)
  const alpha = objective(scene, frame, -7, 15, 0)
  const bravo = objective(scene, frame, 7, -8, 1)
  const relays = model(scene, 'bridge-relay', (asset) => {
    if (!asset.getObjectByName('Bridge_Relay')) throw Error('Missing bridge relay')
    stationFinish(asset, probe)
    alpha.install(asset.clone())
    bravo.install(asset)
  })
  const exit = extraction(scene)
  const aid = triage(scene, probe)
  const warning = markers.mesh(lamps())
  const truss = frame.geometry()
  const sun = sunAtlas(scene, truss)
  const span = new T.Mesh(truss, weatheredPaint(weather, sun.uniforms))
  const deck = road(
    scene,
    cover.filter((_, i) => !roadSections[5].includes(i)),
    weather,
    sun.uniforms,
  )
  scene.add(span, lights.mesh(lamps(1.35)), warning)
  const effects = new T.Group()
  const attackEffects = new T.Group()
  scene.add(effects, attackEffects)
  const walkway = fallingWalkway(effects, weather, probe)
  const collapse = createCollapse(effects, weather, walkway.decks)
  const attacks = createAttacks(attackEffects)
  const carrier = createCarrier(scene, probe)
  // Same vehicle and passengers the player escorted here. Park it behind
  // the starting line, then frame it on the far bank after extraction.
  const hull = new Geometry(),
    lights07 = new Lights()
  rescue(hull, lights07)
  for (const s of [-1, 1]) for (const z of [-2.195, 2.186]) hull.wheel(s * 1.233, 0.452, z, s)
  const clock = { value: 0 }

  const bus = new T.Group()
  const paint = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })
  bus.add(hull.mesh(paint), lights07.mesh(clock))
  bus.position.copy(busAtBridge)
  scene.add(bus)
  const coach = rescueBus(bus, probe)
  const barrage = createBarrage(attackEffects)
  return {
    sun: sun.uniforms,
    bus,
    effects,
    attackEffects,
    ready: Promise.all([carrier.ready, coach.ready, relays, dawn.ready, walkway.ready, collapse.ready, aid.ready, attacks.ready]),
    setReflections: deck.setReflections,
    update(m: Mission, dt: number, camera: T.PerspectiveCamera, seconds = 0, reducedFlashes = false) {
      // Only the fallback coach uses the 4096 × 2048 street atlas here.
      // Give the opening model a chance to arrive first. On a slow or
      // failed load, finish the proxy before its first frame, even when
      // the coach is behind the player or visible only in a reflection.
      if (!coach.detailed && !paint.map) {
        paint.map = streetAtlas(sequence(420))
        paint.needsUpdate = true
      }
      clock.value += dt
      const crossing = m.status === 'won'
      if (crossing) bus.position.set(northLane, 0, arrival(seconds))
      else bus.position.copy(busAtBridge)
      const brakes = crossing ? T.MathUtils.smoothstep(seconds, brakeTime, brakeTime + 0.21) : 1
      coach.update(camera, clock.value, bus.position.z, 100, brakes, -1, reducedFlashes)
      aid.update(camera, crossing ? seconds : 0, !m.boss)
      attacks.update(m, reducedFlashes)
      collapse(m)
      walkway.update(m, reducedFlashes)
      dawn.update(m.time)
      mist(clock.value)
      barrage(m)
      deck.update(m, bus.position, reducedFlashes)
      barrier.position.y = crossing ? northGate(seconds) : 0
      alpha.update(m, reducedFlashes)
      bravo.update(m, reducedFlashes)
      exit(m)
      warning.material.color.setScalar(reducedFlashes ? 0.66 : 0.24 + 2.8 * Math.max(0, Math.sin(m.time * 3.1)) ** 7)
      carrier.update(m, dt, camera, reducedFlashes)
    },
    dispose() {
      coach.dispose()
      sun.dispose()
      deck.dispose()
      dawn.dispose()
      weather.dispose()
    },
  }
}
