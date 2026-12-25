import * as T from 'three'
import { Tile } from './boulevard-art'

// Bake the static irradiance field at 16 pixels / m. Red is fire, green and
// blue are rear and front lights. All three still get a live specular pass.
export function spill(flames: number[][], headlights: number[][], taillights: number[][]) {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 2048
  const ctx = c.getContext('2d')!
  ctx.setTransform(16, 0, 0, 16, 256, 1024)
  ctx.fillStyle = 'black'
  ctx.fillRect(-16, -64, 32, 128)
  ctx.globalCompositeOperation = 'lighter'
  function spot(x: number, z: number, w: number, d: number, rgb: string) {
    ctx.save()
    ctx.translate(x, z)
    ctx.scale(w, d)
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    for (const r of [0, 0.13, 0.28, 0.5, 0.75, 1])
      g.addColorStop(r, 'rgba(' + rgb + ',' + (1 - r * r) / (1 + 15 * r * r) + ')')
    ctx.fillStyle = g
    ctx.fillRect(-1, -1, 2, 2)
    ctx.restore()
  }
  for (const [x, , z] of flames) spot(x, z, 7, 9, '255,0,0')
  for (const [x, , z] of headlights) {
    spot(x, z - 3.2, 2.25, 5.25, '0,0,200')
    spot(x, z - 6.2, 4.6, 8.4, '0,0,136')
  }
  for (const [x, , z] of taillights) spot(x, z + 0.44, 1.43, 3.9, '0,227,0')
  const map = new T.CanvasTexture(c)
  map.anisotropy = 2
  return map
}

// Each light uses a single tilted billboard through the middle of its
// scattering volume. Project the beam axis into the camera's view plane so
// the base shortens as the player looks toward the source. The bright core,
// softer falloff and drifting turbulence share one additive batch.
export function beams(points: number[][], headlight: boolean, clock: T.IUniform<number>, noise: T.Texture) {
  const vertices: number[] = [],
    corners: number[] = [],
    index: number[] = []
  for (const [x, y, z] of points) {
    const base = vertices.length / 3
    for (const s of [-1, 1])
      for (const t of [0, 1]) {
        vertices.push(x, y, z)
        corners.push(s, t)
      }
    index.push(base, base + 1, base + 2, base + 1, base + 3, base + 2)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(corners, 2))
  g.setIndex(index)
  const m = new T.ShaderMaterial({
    uniforms: { clock, noise: { value: noise }, head: { value: headlight } },
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
      uniform bool head;
      varying vec2 uvBeam;
      varying float fog;
      varying vec3 pos;
      void main(){
        vec3 from=(modelMatrix*vec4(position,1.)).xyz;
        vec3 axis=head?vec3(0.,-.035,-1.):vec3(-.081*sign(from.x),-1.,0.);
        vec3 eye=from-cameraPosition;
        vec3 lateral=cross(axis,normalize(eye));
        float angle=length(lateral);
        vec2 spread=head?vec2(.33,1.91):vec2(.89,4.28);
        float w=mix(spread.x,spread.y,uv.y);
        pos=from+axis*uv.y*(head?7.48:7.89)+lateral*uv.x*w/max(angle,.001);
        uvBeam=vec2(uv.x*w,uv.y);
        fog=exp(-dot(eye,eye)*.00055)*smoothstep(.02,.65,angle);
        gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
      }`,
    fragmentShader: `
      uniform sampler2D noise;
      uniform float clock;
      uniform bool head;
      varying vec2 uvBeam;
      varying float fog;
      varying vec3 pos;
      void main(){
        vec2 q=pos.xz+vec2(.2,.78)*pos.y;
        float mist=texture2D(noise,q*.0026+vec2(-.002,.001)*clock).b;
        float y=uvBeam.y;
        float radius=head?.33+1.58*y:.89+3.39*y;
        float x=abs(uvBeam.x)/(radius*(.91+.14*mist));
        float strength=(1.-smoothstep(.03,1.,x))*fog*(1.-smoothstep(.34,1.,y));
        strength*=(.71+.49*mist)*exp(-y*2.33);
        gl_FragColor=vec4(head?vec3(.168,.252,.308):vec3(.067,.139,.177),strength);
        #include <colorspace_fragment>
      }`,
  })
  m.forceSinglePass = true
  const mesh = new T.Mesh(g, m)
  mesh.renderOrder = 1
  mesh.frustumCulled = false
  return mesh
}

// Project the camera reflection vector onto the two walls of the boulevard.
// The same shop signs and window atlas appear in the vehicle glass and paint.
export function lacquer(
  map: T.Texture,
  noise: T.Texture,
  flux: T.Texture,
  clock: T.IUniform<number>,
  busPos: T.IUniform<number>,
  flash: T.IUniform<number>,
  city: boolean,
) {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    defines: city ? { CITY: 1 } : {},
    uniforms: { map: { value: map }, noise: { value: noise }, flux: { value: flux }, clock, busPos, flash },
    vertexShader: `
      varying vec3 world,tint;
      varying vec2 coord;
      varying float tile;
      void main(){
        world=(modelMatrix*vec4(position,1.)).xyz;
        tint=color;
        coord=uv;
        tile=floor(uv.x*8.)+(3.-floor(uv.y*4.))*8.;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader: `
      uniform sampler2D map,noise,flux;
      uniform float clock,busPos,flash;
      varying vec3 world,tint;
      varying vec2 coord;
      varying float tile;
      vec3 cityLight(vec3 ray){
        float side=sign(ray.x);
        float reach=(18.24-side*world.x)/max(.05,abs(ray.x));
        vec3 hit=world+ray*reach;
        float u=(hit.z-4.*side+9.)/18.;
        float k=floor(u)+5.+step(0.,side);
        float t=mod(k+3.*step(.5,fract(u)),6.)+${Tile.Coffee}.;
        vec2 local=vec2(fract(2.*u*side),clamp((hit.y-4.61)/1.62,.0,1.));
        float signage=smoothstep(3.55,4.63,hit.y)*(1.-smoothstep(6.2,6.93,hit.y));
        vec2 atlas=(vec2(mod(t,8.),3.-floor(t/8.))+.05+.90*local)*vec2(.125,.25);
        vec3 neon=texture2D(map,atlas,1.).rgb;
        vec3 glass=texture2D(map,(vec2(1.,3.)+.02+.96*fract(vec2(u*side,hit.y/17.)))*vec2(.125,.25)).rgb;
        vec3 city=mix(glass*vec3(.54,.63,.77),neon*1.17,signage);
        return mix(city,vec3(.025,.066,.129),smoothstep(36.,79.,reach));
      }
      void main(){
        vec3 delta=cameraPosition-world;
        float len=length(delta);
        vec3 n=normalize(cross(dFdx(world),dFdy(world)));
        vec3 view=normalize(delta);
        vec3 r=reflect(-view,n);
        float rim=pow(1.-clamp(dot(view,n),0.,1.),3.);
        vec3 base=texture2D(map,coord).rgb*tint;
        float lampZ=floor((world.z+2.)/16.)*16.+6.;
        vec3 L=vec3(11.02*sign(world.x),7.928,lampZ)-world;
        float attenuation=1./(1.+.013*dot(L,L));
        float overhead=max(0.,dot(n,normalize(L)))*attenuation;
        vec3 lit=vec3(.152,.225,.33)+vec3(.29,.42,.55)*max(n.y,0.);
        lit+=vec3(.52,.93,1.1)*overhead;
        vec3 color;
        #ifdef CITY
          float street=1.-smoothstep(7.,25.,world.y);
          float tower=step(.5,tile)*(1.-step(5.5,tile));
          float signboard=step(7.5,tile);
          float emission=dot(base,vec3(.34,.46,.2));
          vec3 wash=mix(vec3(.023,.235,.43),vec3(.49,.053,.056),smoothstep(-1.,1.,sin(world.z*.298+world.x*.19)));
          lit+=wash*street*smoothstep(10.,18.,abs(world.x))*2.1;
          color=base*lit;
          // Keep broad unlit office panes dark against individual interior lights.
          vec3 windows=base*(vec3(.28,.43,.58)+smoothstep(.03,.19,emission)*1.7);
          vec2 q=world.zy/vec2(20.,16.)+world.x*.051;
          vec3 reflection=texture2D(map,(vec2(2.,3.)+.02+.96*fract(q*vec2(-1.,1.)))*vec2(.125,.25)).rgb;
          windows+=(reflection*rim*.36+wash*street*.118)*(1.-smoothstep(.017,.22,emission));
          color=mix(color,windows,tower);
          color=mix(color,base*(.71+1.13*sqrt(emission)),signboard);
          if(tile<.5){
            color+=base*step(.60,emission)*1.46;
            color+=vec3(.026,.048,.076)*rim;
          }
          float wetwalk=step(.9,n.y)*(1.-step(.19,world.y));
          color+=wetwalk*wash*.12;
        #else
          vec3 emissions=texture2D(flux,vec2(.5)+world.xz/vec2(32.,-128.)).rgb;
          float flicker=.88+.19*sin(clock*10.7+world.z*.67)+.09*sin(clock*23.1);
          float heat=emissions.r*flicker;
          vec3 fire=vec3(1.,.177,.019)*heat;
          float pane=1.-step(.5,abs(tile-${Tile.Cabin}.));
          float roof=smoothstep(.19,1.42,world.y);
          float ao=.34+.66*smoothstep(.02,.63,world.y);
          vec2 q=world.xz+vec2(.62,1.16)*world.y;
          vec3 drops=texture2D(noise,q*.32).rgb;
          vec2 mist=texture2D(noise,q*.084).rg;
          r.xz+=(drops.rg-.5)*.013+(mist-.5)*.008;
          vec3 environment=cityLight(r);
          float lamp=pow(max(0.,dot(r,normalize(L))),87.)*attenuation;
          float stripe=pow(max(0.,dot(r,normalize(vec3(sign(world.x)*18.,5.4,0.)-vec3(world.xy,0.)))),42.);
          vec3 deltaBus=world-vec3(0.,3.,busPos);
          vec2 strobe=vec2(.095)+.905*pow(max(vec2(.0),sin(vec2(-1.,1.)*clock*13.)),vec2(4.));
          vec3 blue=vec3(.017,.164,1.17);
          vec3 red=vec3(1.17,.027,.009);
          vec2 d=vec2(deltaBus.y,abs(deltaBus.z)-2.7);
          float alarm=exp(-.47*length(vec3(world.x,d)));
          vec3 s=alarm*mix(red*strobe.x,blue*strobe.y,smoothstep(-.78,.78,deltaBus.x));
          color=base*(lit+fire*3.7+s*1.1)*ao;
          color+=fire*(.11+.14*rim)+s*(.25+.16*rim);
          color+=environment*(.061+.42*rim+.41*pane)*ao;
          color+=vec3(.42,.75,1.)*(.7*lamp+.081*stripe)*roof;
          color+=vec3(.20,.38,.51)*max(0.,drops.b-.78)*roof*rim;
          color+=vec3(.49,.24,.076)*exp(-len*.68)*flash;
          float display=1.-step(.5,abs(tile-${Tile.Back}.));
          color=mix(color,base*1.84,display);
          // Bright inserts are light housings. Decals on the same
          // vehicle keep the lacquer illumination and do not emit light.
          float lightBox=1.-step(.5,tile);
          color+=base*step(.8,base.r)*step(base.g,.045)*lightBox*1.13;
          float headlight=step(.85,base.b)*step(.8,base.g)*step(.95,-n.z);
          color+=base*headlight*lightBox*step(world.y,.95)*1.85;
        #endif
        float height=smoothstep(5.,55.,world.y);
        float haze=1.-exp(-len*len*.000096);
        gl_FragColor=vec4(mix(color,mix(vec3(.03,.067,.095),vec3(.012,.032,.063),height),haze),1.);
        #include <colorspace_fragment>
      }`,
  })
}
