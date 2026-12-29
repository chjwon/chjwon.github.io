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
  for (const [x, , z, direction] of headlights) {
    spot(x, z + 3.2 * direction, 2.25, 5.25, '0,0,200')
    spot(x, z + 6.2 * direction, 4.6, 8.4, '0,0,136')
  }
  for (const [x, , z, direction] of taillights) spot(x, z - 0.44 * direction, 1.43, 3.9, '0,227,0')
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
    directions: number[] = [],
    corners: number[] = [],
    index: number[] = []
  for (const [x, y, z, direction = -1] of points) {
    const base = vertices.length / 3
    for (const s of [-1, 1])
      for (const t of [0, 1]) {
        vertices.push(x, y, z)
        directions.push(direction)
        corners.push(s, t)
      }
    index.push(base, base + 1, base + 2, base + 1, base + 3, base + 2)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.setAttribute('direction', new T.Float32BufferAttribute(directions, 1))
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
      attribute float direction;
      varying vec2 uvBeam;
      varying float fog;
      varying vec3 pos;
      void main(){
        vec3 from=(modelMatrix*vec4(position,1.)).xyz;
        vec3 axis=head?vec3(0.,-.035,direction):vec3(-.081*sign(from.x),-1.,0.);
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
        gl_FragColor=vec4(head?vec3(.114,.165,.2):vec3(.113,.098,.079),strength);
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
// The same window atlas appears in the vehicle glass and paint.
export function lacquer(
  map: T.Texture,
  noise: T.Texture,
  flux: T.Texture,
  clock: T.IUniform<number>,
  busPos: T.IUniform<number>,
  flash: T.IUniform<number>,
  city: boolean,
  cars = false,
) {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    defines: city ? { CITY: 1 } : cars ? { SEDAN: 1 } : {},
    uniforms: { map: { value: map }, noise: { value: noise }, flux: { value: flux }, clock, busPos, flash },
    vertexShader: `
      varying vec3 world,tint;
      varying vec2 coord;
      varying float tile;
      #ifdef SEDAN
        attribute float finish;
        attribute vec4 vehicle;
        varying vec3 enamelNormal;
        varying float running;
      #endif
      void main(){
        #ifdef SEDAN
        world=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
        enamelNormal=mat3(instanceMatrix)*normal;
        tint=color.rgb*(finish==1.?vehicle.rgb:vec3(1.));
        tile=finish;
        running=vehicle.a;
        coord=uv;
        #else
        world=(modelMatrix*vec4(position,1.)).xyz;
        tint=color;
        coord=uv;
        tile=floor(uv.x*8.)+(3.-floor(uv.y*4.))*8.;
        #endif
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader: `
      uniform sampler2D map,noise,flux;
      uniform float clock,busPos,flash;
      varying vec3 world,tint;
      varying vec2 coord;
      varying float tile;
      #ifdef SEDAN
        varying vec3 enamelNormal;
        varying float running;
      #endif
      float matches(float id){ return 1.-step(.5,abs(tile-id)); }
      vec3 cityLight(vec3 ray){
        float side=sign(ray.x);
        float reach=(18.24-side*world.x)/max(.05,abs(ray.x));
        vec3 hit=world+ray*reach;
        float u=(hit.z-4.*side+9.)/18.;
        vec3 glass=texture2D(map,(vec2(1.,3.)+.02+.96*fract(vec2(u*side,hit.y/17.)))*vec2(.125,.25)).rgb;
        vec3 city=glass*vec3(.38,.43,.47)*smoothstep(3.,6.,hit.y);
        return mix(city,vec3(.015,.029,.047),smoothstep(36.,79.,reach));
      }
      void main(){
        vec3 delta=cameraPosition-world;
        float len=length(delta);
        vec3 view=normalize(delta);
        #ifdef SEDAN
        vec3 n=normalize(enamelNormal);
        if(dot(n,view)<0.) n=-n;
        vec3 base=tint;
        #else
        vec3 n=normalize(cross(dFdx(world),dFdy(world)));
        vec3 base=texture2D(map,coord).rgb*tint;
        #endif
        vec3 r=reflect(-view,n);
        float rim=pow(1.-clamp(dot(view,n),0.,1.),3.);
        // The working lamps alternate between curbs every 16 m.
        float lampZ=mod(world.z+10.+16.*step(world.x,0.),32.)-16.;
        vec3 L=vec3(11.02*sign(world.x)-world.x,7.928-world.y,-lampZ);
        float attenuation=1./(1.+.019*dot(L,L));
        float overhead=max(0.,dot(n,normalize(L)))*attenuation;
        vec3 lit=vec3(.094,.135,.184)+vec3(.15,.23,.31)*max(n.y,0.);
        lit+=vec3(.97,.85,.66)*overhead;
        vec3 color;
        #ifdef CITY
          float street=1.-smoothstep(7.,25.,world.y);
          float tower=step(.5,tile)*(1.-step(5.5,tile));
          float signboard=step(7.5,tile);
          float emission=dot(base,vec3(.34,.46,.2));
          vec3 wash=vec3(.13,.114,.093)*attenuation+vec3(.018,.029,.042);
          lit+=wash*street*smoothstep(10.,18.,abs(world.x));
          color=base*lit;
          // Keep broad unlit office panes dark against individual interior lights.
          vec3 windows=base*(vec3(.14,.21,.27)+smoothstep(.03,.19,emission)*1.32);
          vec2 q=world.zy/vec2(20.,16.)+world.x*.051;
          vec3 reflection=texture2D(map,(vec2(2.,3.)+.02+.96*fract(q*vec2(-1.,1.)))*vec2(.125,.25)).rgb;
          windows+=(reflection*rim*.18+wash*street*.031)*(1.-smoothstep(.017,.22,emission));
          color=mix(color,windows,tower);
          color=mix(color,base*(.47+.66*sqrt(emission)),signboard);
          if(tile<.5){
            color+=base*step(.60,emission)*1.46;
            color+=vec3(.011,.021,.032)*rim;
          }
          float wetwalk=step(.9,n.y)*(1.-step(.19,world.y));
          color+=wetwalk*wash*.064;
          if(street>.5 && abs(world.x)>14.){
            vec2 xy=vec2(world.z+world.x*.47,world.y);
            float streak=texture2D(noise,xy*vec2(.069,.0024)).g;
            float rust=texture2D(noise,xy*.016).b;
            float close=1.-smoothstep(15.,64.,len);
            color*=1.-close*.28*smoothstep(.4,.94,.56*rust+.44*streak);
            // Pools of practical light around the shop entrances. Match
            // shopAt and the side of each block occupied by its door.
            vec3 pool=vec3(17.*sign(world.x)-world.x,3.81-world.y,0.);
            pool.z=world.x>0.?min(abs(world.z-26.39),min(abs(world.z+18.39),abs(world.z+27.61))):
              min(abs(world.z-45.61),abs(world.z-9.61));
            pool.z=max(0.,pool.z-2.81);
            vec3 tint=world.x>0.&&world.z>-27.?vec3(.45,.83,.81):vec3(1.,.64,.31);
            float beam=1./(1.+dot(pool,pool)*.53);
            color+=(base*.69+vec3(.038,.032,.025))*beam*tint;
            color+=vec3(.013,.018,.022)*rim*close;
          }
        #else
          vec3 emissions=texture2D(flux,vec2(.5)+world.xz/vec2(32.,-128.)).rgb;
          float flicker=.88+.19*sin(clock*10.7+world.z*.67)+.09*sin(clock*23.1);
          float heat=emissions.r*flicker;
          vec3 fire=vec3(1.,.177,.019)*heat;
          #ifdef SEDAN
          float pane=matches(3.);
          float lacquer=matches(1.);
          float chrome=matches(0.)*smoothstep(.025,.26,base.g);
          float charred=step(running,-.5);
          #else
          float cabin=matches(${Tile.Family}.)+matches(${Tile.Passenger}.);
          float pane=cabin+matches(${Tile.Cabin}.);
          #endif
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
          #ifdef SEDAN
          // Brake dust, vertical water streaks and patches of scorching
          // respond independently to soot and the flashing coach beacons.
          float fleck=texture2D(noise,coord*vec2(.29,.031)).r;
          float soot=charred*smoothstep(.36,.96,heat+.28*mist.r+.19*fleck);
          float mud=(1.-smoothstep(.08,.64,world.y+.11*drops.r))*(.28+.51*fleck);
          base*=1.-.71*mud-.22*mist.y;
          base=mix(base,vec3(.021,.017,.013),soot*.9);
          base*=1.-.965*pane;
          vec3 reflected=cityLight(normalize(r+vec3(0.,.2,0.)));
          vec3 sky=vec3(.052,.089,.13)*smoothstep(-.4,.74,r.y);
          float spec=.041+.55*chrome+.31*lacquer+.59*pane;
          spec*=1.-soot*.8;
          vec3 hotTint=vec3(1.,.19,.018)*heat;
          float shine=pow(max(0.,dot(n,normalize(vec3(0.,1.,-.18)))),6.);
          color=base*(lit+hotTint*3.8+s*1.3)*ao;
          color+=vec3(.057,.073,.089)*shine*spec;
          color+=(hotTint*(.061+.082*rim)+s*(.19+.17*rim))*ao;
          color+=(reflected+sky)*spec*(.26+rim*.94+pane*.31)*ao;
          color+=spec*vec3(1.,.87,.67)*(lamp*1.59+.047*stripe);
          color+=spec*vec3(.31,.41,.51)*max(0.,drops.b-.809)*roof;
          color+=tint*matches(2.)*(running>.5 ? 2.68 : .032);
          color+=vec3(.49,.24,.076)*exp(-len*.68)*flash;
          #else
          color=base*(lit+fire*3.7+s*1.1)*ao;
          color+=fire*(.11+.14*rim)+s*(.25+.16*rim);
          color+=environment*(.061+.42*rim+.41*pane)*ao;
          color+=vec3(.91,.81,.63)*(.64*lamp+.016*stripe)*roof;
          color+=base*cabin*.54;
          float decal=matches(${Tile.Rescue}.)+matches(${Tile.Emergency}.);
          color+=base*decal*.32;
          color+=vec3(.20,.38,.51)*max(0.,drops.b-.78)*roof*rim;
          color+=vec3(.49,.24,.076)*exp(-len*.68)*flash;
          float display=matches(${Tile.Back}.);
          color=mix(color,base*1.84,display);
          // Bright inserts are light housings. Decals on the same
          // vehicle keep the lacquer illumination and do not emit light.
          float lightBox=1.-step(.5,tile);
          color+=base*step(.8,base.r)*step(base.g,.045)*lightBox*1.13;
          float headlight=step(.85,base.b)*step(.8,base.g)*step(.95,abs(n.z));
          color+=base*headlight*lightBox*step(world.y,.95)*1.85;
          #endif
        #endif
        float height=smoothstep(5.,55.,world.y);
        float haze=1.-exp(-len*len*.000096);
        gl_FragColor=vec4(mix(color,mix(vec3(.017,.033,.046),vec3(.007,.015,.028),height),haze),1.);
        #include <colorspace_fragment>
      }`,
  })
}
