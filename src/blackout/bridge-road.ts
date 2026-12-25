import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { artwork, canvas, sequence } from './bridge-mesh'
import { collapseCover, collapseHits, type Mission } from './mission'
import { visibility, type SunUniforms } from './bridge-sun'

function markings(cover: number[][]) {
  const w = 1024,
    h = 4096,
    c = canvas(w, h),
    rand = sequence(32041)
  c.fillStyle = '#403e42'
  c.fillRect(0, 0, w, h)
  c.translate(w * 0.5, h * 0.5)
  c.scale(w / 21, h / 104)
  for (let i = -2; i < 2; i++) {
    c.fillStyle = i === -2 || i === 1 ? '#41444a' : '#3a3d45'
    c.fillRect(i * 4.4, -52, 4.4, 104)
    c.fillStyle = '#2b3037'
    c.fillRect(i * 4.4, -52, 0.024, 104)
    for (const dx of [0.9, 3.5]) {
      const x = i * 4.4 + dx
      for (let j = 0; j < 280; j++) {
        c.fillStyle = 'rgba(1,5,7,.019)'
        c.fillRect(x + (rand() - 0.5) * 0.47, rand() * 104 - 52, 0.012 + rand() * 0.14, 0.21 + rand() * 7)
      }
    }
  }
  for (const side of [-1, 1]) {
    c.fillStyle = '#f4a939'
    c.fillRect(0.16 * side - 0.063, -52, 0.126, 104)
    c.fillStyle = '#d8d7cc'
    c.fillRect(9.06 * side - 0.072, -52, 0.144, 104)
    for (let z = -51; z < 52; z += 6.6) c.fillRect(4.62 * side - 0.093, z, 0.186, 3.51)
    for (let z = -51; z < 52; z += 0.71) {
      c.save()
      c.translate(9.58 * side, z)
      c.rotate(side * -0.47)
      c.fillRect(-0.24, -0.035, 0.48, 0.07)
      c.restore()
    }
    for (const z of [-36, -15, 10, 32])
      for (const lane of [2.39, 6.86]) {
        c.save()
        c.translate(side * lane, z)
        if (side < 0) c.rotate(Math.PI)
        c.fillRect(-0.12, -0.3, 0.24, 2.4)
        c.beginPath()
        c.moveTo(0, -2.36)
        c.lineTo(-0.71, 0.42)
        c.lineTo(0, -0.17)
        c.lineTo(0.71, 0.42)
        c.fill()
        c.restore()
      }
    for (const z of [-25, 0, 25]) {
      c.save()
      c.translate(6.79 * side, z)
      c.scale(1, 2)
      if (side < 0) c.rotate(Math.PI)
      c.font = 'bold 1.3px Arial'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText('60', 0, 0)
      c.strokeStyle = '#c8c7c3'
      c.lineWidth = 0.084
      c.beginPath()
      c.arc(0, 0, 1.23, 0, Math.PI * 2)
      c.stroke()
      c.restore()
    }
  }
  for (let i = 0; i < 28000; i++) {
    c.fillStyle = rand() > 0.56 ? '#2426306b' : '#86869347'
    c.fillRect(rand() * 21 - 10.5, rand() * 104 - 52, 0.013 + rand() * 0.063, 0.009 + rand() * 0.12)
  }
  for (const z of [-48, -24, 0, 24, 48]) {
    c.fillStyle = '#181d24'
    c.fillRect(-10, z - 0.047, 20, 0.095)
    c.fillStyle = '#565656'
    c.fillRect(-10, z + 0.06, 20, 0.024)
  }
  const obstacles = [...cover, [-7, 15, 1.14, 1.85, 0.82], [7, -8, 1.14, 1.85, 0.82]]
  for (const [x, z, width, , depth] of obstacles) {
    c.fillStyle = 'rgba(3,6,10,.093)'
    for (let j = 1; j <= 14; j++) {
      const d = (j / 14) ** 2 * 1.13
      c.fillRect(x - width * 0.5 - d, z - depth * 0.5 - d, width + d * 2, depth + d * 2)
    }
  }
  return artwork(c)
}

// Planar colour is distorted by high-frequency aggregate and stretched wet
// patches. The low quality mode skips the second scene render.
export function road(scene: T.Scene, cover: number[][], weather: T.DataTexture, sky: SunUniforms) {
  const paint = markings(cover)
  const floor = new Reflector(new T.PlaneGeometry(21, 104), {
    textureWidth: 544,
    textureHeight: 306,
    clipBias: 0.002,
    multisample: 0,
    shader: {
      uniforms: {
        tDiffuse: { value: null },
        textureMatrix: { value: new T.Matrix4() },
        color: { value: null },
        paint: { value: null },
        weather: { value: null },
        mirror: { value: true },
        boss: { value: new T.Vector3() },
        relays: { value: new T.Vector2() },
        muzzle: { value: 0 },
        collapse: { value: new T.Vector2(-1, -1) },
        ruins: { value: collapseCover.map(([x, z, w, , d]) => new T.Vector4(x, z, w * 0.5, d * 0.5)) },
      },
      vertexShader: `
        uniform mat4 textureMatrix;
        varying vec4 projected;
        varying vec3 world;
        varying vec2 coords;
        void main(){
          world=(modelMatrix*vec4(position,1.)).xyz;
          coords=uv;
          projected=textureMatrix*vec4(position,1.);
          gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
        }`,
      fragmentShader:
        visibility +
        `
        varying vec4 projected;
        varying vec3 world;
        varying vec2 coords;
        uniform vec3 boss;
        uniform float muzzle;uniform vec2 relays;
        uniform bool mirror;
        uniform vec2 collapse;
        uniform vec4 ruins[2];
        uniform sampler2D tDiffuse,weather,paint;
        void main(){
          vec2 p=world.xz;
          vec3 ray=normalize(world-cameraPosition);
          vec3 n=texture2D(weather,p*.187).rgb;
          vec3 g=texture2D(weather,p*1.4).rgb;
          float wet=smoothstep(.417,.657,n.b*.75+g.b*.25);
          float sun=sunlight(world+vec3(0.,.019,0.));
          float grit=.65*n.r+g.r*.35;
          vec2 warp=(n.rg-.5)*vec2(.016,.053)+(g.rg-.5)*.014;
          warp*=1.-.79*wet;
          vec3 reflection;
          if(mirror){
            vec2 at=projected.xy/projected.w+warp;
            vec2 spread=vec2(0.,.002+.019*(1.-wet));
            reflection=texture2D(tDiffuse,at).rgb*.48+
              (texture2D(tDiffuse,at+spread).rgb+texture2D(tDiffuse,at-spread).rgb)*.26;
          }else{
            reflection=mix(vec3(.51,.27,.16),vec3(.04,.114,.148),smoothstep(.0,.52,-ray.y));
            reflection*=.48+.52*cos(.52*p.y);
          }
          vec3 tar=texture2D(paint,coords).rgb;
          float clean=smoothstep(.063,.54,tar.r);
          tar*=vec3(.66,.87,1.)*(.36+grit*.96)*(.91-n.b*.25);
          // Direct, low-angle sunlight is cut by actual silhouettes of
          // the truss, cables, roadside barricades and guard rails.
          tar*=mix(vec3(.4,.62,.83),vec3(1.09,.87,.75),sun);
          vec2 lamp=vec2(abs(p.x)-7.4,mod(p.y+6.,12.)-6.);
          tar+=vec3(.071,.042,.014)*exp(-dot(lamp,lamp)*.117)*(.3+grit);
          vec3 color=tar+reflection*(.58+ray.y*.46)*(.24+.54*wet+.15*n.r)*(1.-clean*.61);
          vec3 normal=normalize(vec3(warp.x*2.,1.,warp.y*3.));
          vec3 reflected=reflect(ray,normal);
          vec3 divergence=reflected-sunRay;
          float rough=mix(1.,.46,wet);
          float lobe=dot(divergence*vec3(387.,51.,398.),divergence);
          float fire=1./(1.+lobe/(rough*rough));
          vec3 direct=vec3(1.,.411,.132)*sun;
          color+=direct*(fire*fire*3.1+fire*.36)*(.14+.58*wet+.49*grit);
          vec3 pole=normalize(vec3(-lamp.x*sign(p.x),7.48,-lamp.y));
          color+=vec3(.41,.25,.1)*pow(max(.0,dot(pole,reflected)),91.)*(.29+.67*wet);
          color+=relays.x*vec3(.027,.105,.16)*exp(-length(p-vec2(-7.,15.))*1.29);
          color+=relays.y*vec3(.027,.105,.16)*exp(-length(p-vec2(7.,-8.))*1.29);
          float under=exp(-.115*dot(p-boss.xz,p-boss.xz));
          vec2 projectedBoss=p-boss.xz+sunRay.xz*(boss.y/sunRay.y);
          float shade=exp(-dot(projectedBoss*vec2(.31,.11),projectedBoss*vec2(.31,.11)));
          color*=(1.-.66*shade*sun)*(1.-.49*under);
          color+=vec3(.21,.043,.012)*under*.33;
          color+=muzzle*vec3(.37,.166,.075)*exp(-length(p-cameraPosition.xz)*.73);
          // The dynamic trusses are not in the dawn shadow atlas. Scorch
          // and split the wet asphalt only when a section actually lands.
          for (int i=0;i<2;i++) {
            float age=collapse[i];
            if(age<0.) continue;
            vec2 delta=p-ruins[i].xy;
            vec2 ext=ruins[i].zw;
            float edge=length(max(abs(delta)-ext,vec2(0.)));
            float scorch=1.-smoothstep(.1,1.72,edge+(grit-.5)*1.38);
            vec2 fall=delta+vec2(1.13,-2.4);
            float shade=length(max(abs(fall)-ext-vec2(.26,2.),vec2(0.)));
            color*=1.-.29*(1.-smoothstep(.0,.8,shade));
            color=mix(color,vec3(.026,.019,.013)*grit,scorch*.88);
            float r=length(delta);
            float angle=atan(delta.y,delta.x+.00001);
            float fault=abs(sin(angle*13.+r*.48+n.g*.98+g.g*.42));
            color*=1.-.91*(1.-smoothstep(.025,.136,fault))*scorch;
            color+=vec3(1.75,.31,.04)*exp(-age*5.-edge*.71)*(.34+grit);
          }
          color*=.5+.5*smoothstep(0.,1.3,10.3-abs(p.x));
          color=mix(color,vec3(.25,.145,.11),1.-exp(-.000071*dot(world-cameraPosition,world-cameraPosition)));
          gl_FragColor=vec4(color,1.);
          #include <colorspace_fragment>
        }`,
    },
  })
  floor.getRenderTarget().texture.type = T.UnsignedByteType
  const uniforms = (floor.material as T.ShaderMaterial).uniforms
  Object.assign(uniforms, sky)
  uniforms.weather.value = weather
  uniforms.paint.value = paint
  const reflect = floor.onBeforeRender
  floor.rotation.x = -Math.PI / 2
  scene.add(floor)
  return {
    update(m: Mission) {
      uniforms.relays.value.set(Number(m.pylonOnline(0)), Number(m.pylonOnline(1)))
      uniforms.muzzle.value = m.flash
      uniforms.collapse.value.set(m.collapseAge - collapseHits[0], m.collapseAge - collapseHits[1])
      const carrier = m.boss ?? m.wreck?.body
      if (carrier) uniforms.boss.value.copy(carrier)
      else uniforms.boss.value.set(300, 0, 300)
    },
    setReflections(enabled: boolean) {
      uniforms.mirror.value = enabled
      floor.onBeforeRender = enabled ? reflect : () => {}
    },
    dispose() {
      scene.remove(floor)
      paint.dispose()
      floor.dispose()
      floor.geometry.dispose()
    },
  }
}
