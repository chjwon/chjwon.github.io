import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'

// The asphalt map packs painted lane colour and contact occlusion (alpha).
// World X goes right and +Z goes down the texture, at 32 texels/metre.
function markings(cover: number[][], random: () => number) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 4096
  const c = canvas.getContext('2d')!
  c.setTransform(32, 0, 0, 32, 512, 2048)
  c.fillStyle = '#10131a'
  c.fillRect(-16, -64, 32, 128)
  for (const sign of [-1, 1]) {
    c.fillStyle = '#ffc44e'
    c.fillRect(sign * 0.145 - 0.055, -64, 0.11, 128)
    c.fillRect(sign * 13.55 - 0.08, -64, 0.16, 128)
    c.fillStyle = '#e1eced'
    for (let z = -64; z < 64; z += 6) {
      for (let lane = 1; lane <= 3; lane++) c.fillRect(sign * 3.36 * lane - 0.074, z, 0.148, 3.36)
    }
    for (let z = -44; z < 60; z += 36) {
      c.save()
      c.translate(0, z)
      if (sign < 0) c.rotate(Math.PI)
      for (const x of [1.65, 4.99, 8.36, 11.69]) {
        c.fillRect(x - 0.09, -1, 0.18, 2.65)
        c.beginPath()
        c.moveTo(x - 0.63, -0.65)
        c.lineTo(x, -2.5)
        c.lineTo(x + 0.63, -0.65)
        c.fill()
        c.lineWidth = 0.13
        c.strokeStyle = '#dbe9f6'
        c.beginPath()
        c.ellipse(x, 4, 0.93, 1.6, 0, 0, 6.29)
        c.stroke()
        c.font = 'bold 1.72px Arial'
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.fillText('50', x, 4, 1.42)
      }
      c.restore()
    }
  }
  for (const z of [-51, -16, 18, 53]) {
    c.fillStyle = '#13161c'
    c.fillRect(-13.4, z - 3.8, 26.8, 7.6)
    c.fillStyle = '#eaf3f5'
    for (let x = -13; x < 13; x += 1.05) c.fillRect(x, z - 2.6, 0.53, 5.2)
    c.fillRect(0, z + 3.65, 13.4, 0.32)
    c.fillRect(-13.4, z - 4, 13.4, 0.32)
  }
  c.resetTransform()
  for (let i = 0; i < 200; i++) {
    const x = random() * 1024,
      y = random() * 4096
    c.strokeStyle = '#00000065'
    c.lineWidth = random() * 2
    c.beginPath()
    c.moveTo(x, y)
    for (let j = 1; j < 9; j++) c.lineTo(x + j * random() * 14, y + j * random() * 7)
    c.stroke()
  }
  c.globalCompositeOperation = 'destination-out'
  for (const [x, z, w, , d] of cover) {
    c.fillStyle = 'rgba(0,0,0,.87)'
    c.shadowColor = 'black'
    c.shadowBlur = 21
    c.fillRect(512 + (x - w * 0.45) * 32, 2048 + (z - d * 0.45) * 32, w * 0.9 * 32, d * 0.9 * 32)
  }
  const map = new T.CanvasTexture(canvas)
  map.anisotropy = 4
  return map
}

export function grain(random: () => number) {
  const n = 256
  const values = new Uint8Array(n * n * 4)
  for (let i = 0; i < values.length; i++) values[i] = random() * 255
  const map = new T.DataTexture(values, n, n)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipMapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

export function asphalt(cover: number[][], noise: T.Texture, random: () => number) {
  const lines = markings(cover, random)
  const floor = new Reflector(new T.PlaneGeometry(30, 264), {
    clipBias: 0.002,
    textureWidth: 640,
    textureHeight: 368,
    multisample: 0,
    shader: {
      uniforms: {
        tDiffuse: { value: null },
        textureMatrix: { value: new T.Matrix4() },
        color: { value: null },
        noise: { value: null },
        markings: { value: null },
        bus: { value: 36 },
        time: { value: 0 },
        flash: { value: 0 },
        live: { value: true },
      },
      vertexShader: `
        uniform mat4 textureMatrix;
        varying vec3 p;
        varying vec4 projected;
        void main(){
          projected=textureMatrix*vec4(position,1.);
          vec4 world=modelMatrix*vec4(position,1.);
          p=world.xyz;
          gl_Position=projectionMatrix*viewMatrix*world;
        }`,
      fragmentShader: `
        uniform sampler2D noise,markings,tDiffuse;
        uniform bool live;
        uniform float bus,time,flash;
        varying vec3 p;
        varying vec4 projected;
        void main(){
          vec2 q=p.xz;
          vec3 eye=cameraPosition-p;
          float dist=length(eye);
          vec2 track=vec2(abs(p.x),p.z-bus);
          vec4 lane=texture2D(markings,vec2(.5)+q/vec2(32.,-128.));
          vec3 aggregate=texture2D(noise,q*.41).rgb;
          vec2 puddle=texture2D(noise,q*.0021).rg;
          vec2 gravel=texture2D(noise,q*.038).rg;
          float wet=smoothstep(.31,.76,.62*puddle.g+.26*texture2D(noise,q*.0064).r+.12*gravel.r);
          float facing=1.-eye.y/dist;
          vec2 ripple=(gravel-.5)*.010+(puddle-.5)*.005;
          ripple+=(aggregate.rg-.5)*mix(.024,.008,wet);
          vec3 image;
          if(live){
            vec2 uv=projected.xy/projected.w+ripple;
            vec2 b=vec2(0.,.004+.016*(1.-wet));
            image=texture2D(tDiffuse,uv).rgb*.42;
            image+=(texture2D(tDiffuse,uv+b).rgb+texture2D(tDiffuse,uv-b).rgb)*.19;
            image+=(texture2D(tDiffuse,uv+2.*b).rgb+texture2D(tDiffuse,uv-2.*b).rgb)*.10;
          }else{
            vec2 hit=q-7.*eye.xz/eye.y+ripple*135.;
            float offset=mod(hit.y,16.)-8.;
            image=vec3(.05,.12,.18)+vec3(.58,.82,1.)*exp(-abs(abs(hit.x)-11.)-.48*abs(offset));
            image+=mix(vec3(.024,.118,.21),vec3(.237,.039,.021),step(0.,hit.x))*smoothstep(14.,19.,abs(hit.x));
          }
          float pole=mod(p.z+2.,16.)-8.;
          vec2 lamp=vec2(.56*(track.x-10.),.55*pole);
          vec3 light=vec3(.053,.086,.127)+vec3(.22,.34,.41)*exp(-length(lamp)*.62);
          float front=exp(-abs(track.x-.91)*.93-abs(track.y+5.8)*.36);
          float tail=exp(-abs(track.x-.95)*1.8-abs(track.y-4.)*.97);
          light+=vec3(.47,.72,1.)*front+vec3(.89,.039,.019)*tail;
          float pulse=.2+.8*pow(abs(sin(time*6.2)),6.);
          light+=mix(vec3(.64,.028,.01),vec3(.022,.13,.96),step(0.,p.x))*pulse*exp(-length(vec2(track.x,track.y*.66))*.37);
          float busAO=smoothstep(-.14,.9,max(track.x-1.13,abs(track.y)-3.34));
          float ao=mix(.055,1.,busAO*lane.a);
          vec3 road=light*(vec3(.038,.048,.055)+lane.rgb*lane.rgb*.51);
          float weight=(.145+.49*wet)*(.35+.86*pow(facing,4.));
          vec3 result=ao*(road+image*weight+vec3(.26,.002,.001)*tail+vec3(.24,.34,.38)*front);
          result+=vec3(.45,.17,.051)*flash*exp(-dist*.85);
          result*=.64+aggregate.b*.52+gravel.r*.21;
          result=mix(result,vec3(.021,.05,.093),1.-exp(-.000116*dist*dist));
          gl_FragColor=vec4(result,1.);
          #include <colorspace_fragment>
        }`,
    },
  })
  floor.getRenderTarget().texture.type = T.UnsignedByteType
  const u = (floor.material as T.ShaderMaterial).uniforms
  u.noise.value = noise
  u.markings.value = lines
  const render = floor.onBeforeRender
  floor.rotation.x = -Math.PI / 2
  return {
    floor,
    update(time: number, bus: number, flash: number) {
      u.time.value = time
      u.bus.value = bus
      u.flash.value = flash
    },
    setReflections(enabled: boolean) {
      u.live.value = enabled
      floor.onBeforeRender = enabled ? render : () => {}
    },
    dispose() {
      lines.dispose()
      floor.geometry.dispose()
      floor.dispose()
    },
  }
}
