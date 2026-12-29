import * as T from 'three'
import { rainfall } from './boulevard-rain'
import { mainReflection } from './floor-reflection'
import { bootsPickup, gateZ, roadSteps } from './mission'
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
  // Four destination legends survive beneath the emergency convoy route.
  // Rubber transfer from hard braking bends in towards the stranded cars.
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = '900 1.65px "Apple SD Gothic Neo",sans-serif'
  for (const [x, z] of [
    [4.98, 39.5],
    [8.33, 31],
    [4.98, -4],
    [8.33, -34],
  ]) {
    c.save()
    c.translate(x, z)
    c.scale(0.92, 1.86)
    c.fillStyle = '#d5dadbcf'
    c.fillText(x < 6 ? '한강' : '강남', 0, 0, 2.7)
    c.restore()
  }
  for (const [x, z, , , d] of cover) {
    if (d < 4) continue
    const dir = Math.sign(x)
    const drift = Math.sin(z * 0.83) * 1.7
    for (const wheel of [-0.77, 0.77]) {
      for (let i = 0; i < 5; i++) {
        const dx = x + wheel + i * 0.047
        c.beginPath()
        c.moveTo(dx, z + dir * 1.25)
        c.bezierCurveTo(dx, z + dir * 5, dx + drift, z + dir * 7, dx + drift, z + dir * 9)
        c.strokeStyle = i % 2 ? '#00000064' : '#070707a6'
        c.lineWidth = 0.042
        c.stroke()
      }
    }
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
  const chest = [bootsPickup.x, bootsPickup.z, 1.4, 1.25, 0.85]
  for (const [x, z, w, h, d] of [...cover, chest, ...roadSteps]) {
    // Project the upper silhouette away from the nearest street lamp.
    // Full opacity under the chassis falls off into a penumbra.
    const lampOffset = x < 0 ? -10 : 6
    const u = x - Math.sign(x) * 11.02,
      v = z - lampOffset - Math.round((z - lampOffset) / 32) * 32
    const scale = h / (7.93 - h)
    const a = Math.sign(u || 1) * w * 0.5,
      b = Math.sign(v || 1) * d * 0.5
    c.save()
    c.translate(x * 32 + 512, z * 32 + 2048)
    c.scale(32, 32)
    c.fillStyle = 'rgba(0,0,0,.25)'
    c.shadowColor = '#000'
    c.shadowBlur = 16
    c.beginPath()
    c.moveTo(-a, -b)
    c.lineTo(a, -b)
    c.lineTo(a + (a + u) * scale, -b + (-b + v) * scale)
    c.lineTo(a + (a + u) * scale, b + (b + v) * scale)
    c.lineTo(-a + (-a + u) * scale, b + (b + v) * scale)
    c.lineTo(-a, b)
    c.fill()
    c.restore()
    // The tire contact patches should be darkest even where lane paint
    // crosses underneath the car. Keep a soft edge under the bumpers.
    if (d > 4 && h < 1.8) {
      c.shadowColor = 'black'
      c.shadowBlur = 8
      for (const s of [-1, 1])
        for (const t of [-1, 1]) {
          c.fillStyle = '#000'
          c.beginPath()
          c.ellipse(512 + (x + s * 0.416 * w) * 32, 2048 + (z + t * 0.305 * d) * 32, 6.4, 10, 0, 0, 2 * Math.PI)
          c.fill()
        }
    }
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

export function asphalt(cover: number[][], noise: T.Texture, random: () => number, flux: T.Texture) {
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
        flux: { value: null },
        markings: { value: null },
        bus: { value: 36 },
        braking: { value: 1 },
        gate: { value: new T.Vector2(gateZ, 0) },
        time: { value: 0 },
        flash: { value: 0 },
        live: { value: true },
        calm: { value: 0 },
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
        uniform sampler2D noise,markings,tDiffuse,flux;
        uniform bool live;
        uniform float bus,time,flash,braking,calm;
        ${rainfall}
        uniform vec2 gate;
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
          // Irregular aggregate, pigment abrasion and longitudinal seams.
          // A small offset shears the paint edge without widening the lanes.
          float seam=abs(fract((p.x+.017*gravel.x)/3.36+.48)-.5);
          float worn=1.-smoothstep(.001,.008+fwidth(seam),seam);
          float chips=smoothstep(.64,.96,mix(aggregate.r,gravel.y,.48));
          lane.rgb*=1.-.79*chips-.45*worn;
          wet=clamp(wet+.13*worn-.18*chips,0.,1.);
          vec2 ripple=(gravel-.5)*.010+(puddle-.5)*.005;
          ripple+=(aggregate.rg-.5)*mix(.024,.008,wet);
          // A crown and a trailing ring begin at the raindrop's landing
          // point. Fade their normal displacement before it can alias.
          float rings=0.;
          if(dist<18. && wet>.09){
            vec4 hit=strike(floor(q*2.),time);
            vec2 from=q-hit.xy;
            float radius=length(from);
            float age=hit.z;
            // Stop each capillary wave before its half-metre cell ends.
            vec2 margin=.25-.5*abs(fract(hit.xy*2.)-.5);
            float limit=min(margin.x,margin.y);
            float reach=min(.157,limit*.84)*(1.-exp(-age*4.6));
            float wave=exp(-abs(radius-reach)*138.)-.53*exp(-abs(radius-reach+.021)*182.);
            float fade=(1.-smoothstep(.05,.65,age))*(1.-smoothstep(5.,18.,dist));
            fade*=smoothstep(.09,.74,wet)*smoothstep(0.,.68,max(track.x-1.31,abs(track.y)-3.49));
            rings=wave*fade*(1.-smoothstep(.88*limit,limit,radius));
            ripple+=.017*rings*from/max(.01,radius);
          }
          // Each ram ejects water from the flooded slot. The wave packet
          // travels along the pavement and modulates the live reflection.
          float joint=abs(p.z-gate.x);
          float ram=abs(mod(abs(p.x)+2.,4.)-2.);
          float wave=0.;
          if(joint<4. && gate.y>.4 && gate.y<2.45) {
            float offset=joint-2.64*(gate.y-.52)+.12*gravel.g;
            wave=exp(-2.67*abs(offset)-.29*joint)*sin(offset*29.+gravel.r*3.);
            ripple.y+=.038*wave;
          }
          vec3 image;
          if(live){
            vec2 uv=projected.xy/projected.w+ripple;
            vec2 b=vec2(0.,.004+.016*(1.-wet));
            image=texture2D(tDiffuse,uv).rgb*.42;
            image+=(texture2D(tDiffuse,uv+b).rgb+texture2D(tDiffuse,uv-b).rgb)*.19;
            image+=(texture2D(tDiffuse,uv+2.*b).rgb+texture2D(tDiffuse,uv-2.*b).rgb)*.10;
          }else{
            vec2 hit=q-7.*eye.xz/eye.y+ripple*135.;
            float offset=mod(hit.y+10.+16.*step(hit.x,0.),32.)-16.;
            image=vec3(.018,.032,.053)+vec3(.89,.73,.58)*exp(-abs(abs(hit.x)-11.)-.48*abs(offset));
          }
          vec3 lamps=texture2D(flux,vec2(.5)+q/vec2(32.,-128.)).rgb;
          float pole=mod(p.z+10.+16.*step(p.x,0.),32.)-16.;
          vec2 lamp=vec2(track.x-11.02,pole);
          float pool=1./(1.+.051*dot(lamp,lamp));
          vec3 light=vec3(.018,.028,.042)+vec3(.51,.423,.334)*pool*pool;
          float heat=(.94+.116*sin(time*10.7+p.z*.67)+.13*sin(time*23.1))*lamps.r;
          float oil=smoothstep(.3,.91,lamps.r+.22*gravel.r+.13*puddle.r);
          wet=mix(wet,.08,oil*.76);
          lane.rgb*=1.-.93*oil;
          float tail=mix(.47,1.48,braking)*exp(-abs(track.x-1.11)*2.14-abs(track.y-4.1)*.90);
          float depth=-track.y-3.45;
          float falloff=smoothstep(0.,1.8,depth)/(1.+.042*depth*depth);
          float spread=.36+.186*max(.0,depth);
          float head=falloff*exp(-1.22*pow(abs(track.x-.941)/spread,2.));
          vec3 spill=vec3(1.,.141,.012)*heat+vec3(.63,.014,.016)*lamps.g;
          spill+=vec3(.232,.486,.71)*lamps.b;
          vec2 pulse=.11+.89*pow(max(vec2(.0),sin(vec2(-1.,1.)*time*13.)),vec2(4.));
          pulse=mix(pulse,vec2(.23),calm);
          vec3 siren=mix(vec3(.95,.019,.011)*pulse.x,vec3(.02,.12,1.13)*pulse.y,smoothstep(-.8,.8,p.x));
          spill+=siren*exp(-length(vec2(track.x-.86,abs(track.y)-2.68))*.44);
          light+=vec3(.57,.82,1.)*head+vec3(.83,.009,.016)*tail+spill;
          float busAO=smoothstep(-.08,.89,max(track.x-1.19,abs(track.y)-3.51));
          float ao=mix(.037,1.,busAO*lane.a);
          // Contact shadow under each wheel, fading smoothly when the coach
          // stops on a painted crossing. Two wet tracks follow the rear axle.
          vec2 foot=vec2(track.x-1.19,abs(track.y)-2.19);
          ao*=1.-.85*exp(-dot(foot,foot)*9.);
          float rut=exp(-pow(abs(track.x-1.16)*6.,2.))*smoothstep(1.7,2.4,track.y)*(1.-smoothstep(38.,41.,q.y));
          wet=mix(wet,.06,.85*rut);
          lane.rgb*=1.-rut*.37;
          vec3 road=light*(vec3(.051,.064,.078)+lane.rgb*lane.rgb*.54);
          float weight=(.121+.53*wet)*(.29+.93*pow(facing,3.));
          // Roughness widens the grazing specular lobe along the view axis.
          vec3 beam=reflect(-normalize(eye),normalize(vec3(ripple.x*2.,1.,ripple.y*6.)));
          vec3 ray=normalize(vec3((11.02-track.x)*sign(p.x),7.92,-pole));
          float glint=pow(max(0.,dot(ray,beam)),mix(51.,168.,wet));
          vec3 highlight=vec3(.58,.47,.37)*glint*(.72+.41*wet);
          vec3 result=ao*(road+image*weight+highlight+spill*.168+vec3(.31,.009,.003)*tail+vec3(.265,.448,.537)*head);
          result+=abs(rings)*(.042*light+.114*spill+vec3(.011,.017,.024))*ao;
          result+=vec3(.45,.17,.051)*flash*exp(-dist*.85);
          result*=.67+aggregate.b*.51+gravel.r*.19-.22*worn-.27*chips;
          result*=1.-oil*.41;
          if(joint<5.) {
            float down=1.-smoothstep(.3,1.1,gate.y);
            float red=exp(-.78*joint-.75*abs(1.-ram));
            float steel=1.-smoothstep(.22,.27+fwidth(joint),abs(joint-.29));
            result=mix(result,result*.39+vec3(.025,.035,.044)*aggregate.r,steel*.82);
            result+=vec3(.121,.019,.008)*red*down*wet;
            result+=vec3(.11,.2,.3)*abs(wave)*(.31+gravel.r);
          }
          result=mix(result,vec3(.011,.024,.039),1.-exp(-.000116*dist*dist));
          gl_FragColor=vec4(result,1.);
          #include <colorspace_fragment>
        }`,
    },
  })
  floor.getRenderTarget().texture.type = T.UnsignedByteType
  const u = (floor.material as T.ShaderMaterial).uniforms
  u.noise.value = noise
  u.flux.value = flux
  u.markings.value = lines
  const render = mainReflection(floor)
  floor.rotation.x = -Math.PI / 2
  return {
    floor,
    update(time: number, bus: number, flash: number, brakes: number, gateAge: number, reduced: boolean) {
      u.time.value = time
      u.calm.value = Number(reduced)
      u.bus.value = bus
      u.braking.value = brakes
      u.gate.value.y = Math.min(3, gateAge)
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
