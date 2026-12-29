import * as T from 'three'
import { bridgeTowerU, namsan } from './namsan'
import { sunDirection } from './bridge-sun'
import { artwork, canvas, sequence } from './bridge-mesh'

// Tileable multiscale grain. Independent channels drive wet pavement,
// reflected ripples and the banks of low morning cloud.
export function makeWeather() {
  const n = 256,
    random = sequence(4321)
  const values = Float32Array.from({ length: n * n }, random)
  const pixels = new Uint8Array(n * n * 4)
  const smooth = (t: number) => t * t * (3 - 2 * t)
  const octave = (x: number, y: number, step: number) => {
    const u = x / step,
      v = y / step,
      a = Math.floor(u),
      b = Math.floor(v),
      mask = n / step - 1
    const get = (i: number, j: number) => values[(i & mask) + n * (j & mask)]
    const sx = smooth(u - a),
      sy = smooth(v - b)
    return (
      (get(a, b) * (1 - sx) + get(a + 1, b) * sx) * (1 - sy) + (get(a, b + 1) * (1 - sx) + get(a + 1, b + 1) * sx) * sy
    )
  }
  for (let i = 0; i < values.length; i++) {
    const x = i % n,
      y = i >> 8
    pixels[4 * i] = 255 * values[i]
    pixels[4 * i + 1] = 255 * (0.57 * octave(x, y, 2) + 0.43 * octave(x, y, 4))
    pixels[4 * i + 2] =
      255 *
      (0.415 * octave(x, y, 32) +
        0.268 * octave(x, y, 16) +
        0.16 * octave(x, y, 8) +
        0.1 * octave(x, y, 4) +
        0.057 * octave(x, y, 2))
    pixels[4 * i + 3] = 255
  }
  const tex = new T.DataTexture(pixels, n, n)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.generateMipmaps = true
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.magFilter = T.LinearFilter
  tex.needsUpdate = true
  return tex
}

function skyline() {
  const w = 4096,
    h = 384,
    base = h - 5,
    c = canvas(w, h),
    r = sequence(43211)
  const block = (x: number, y: number, width: number, height: number, color: string) => {
    c.fillStyle = color
    c.fillRect(x, y, width, height)
  }
  // Receding layers of granite ridges behind the riverbank.
  for (let layer = 0; layer < 3; layer++) {
    const color = ['#a08081', '#766979', '#4c5267'][layer]
    let slope = 0
    for (let x = 0; x < w; x++) {
      slope = slope * 0.949 + r() * 2.58 - 1.29
      const angle = (2 * Math.PI * x) / w + layer * 1.27
      const ridge =
        53 - 9 * layer + 22 * Math.sin(angle * 7) + 9 * Math.cos(angle * 16) + 4 * Math.sin(angle * 32) + slope
      block(x, base - ridge, 1, ridge + 5, color)
    }
  }
  // Same bearing as the 3D skyline. Retain the painted silhouette for
  // the rippled river reflection and as the streaming fallback.
  const hill = Math.round(bridgeTowerU * w)
  for (let dx = -217; dx < 217; dx++) {
    const rise = 116 * Math.exp((-dx * dx) / 12900) + r() * 4
    block(hill + dx, base - rise, 1, rise + 5, '#3a4355')
  }
  // Namsan observation tower, orange antenna and stacked gallery decks.
  const top = base - 116
  block(hill - 3, top - 58, 6, 60, '#31384b')
  block(hill - 2, top - 56, 3, 52, '#e9d2ab')
  block(hill + 1, top - 58, 2, 60, '#fa925e')
  block(hill - 12, top - 65, 24, 10, '#151f33')
  block(hill - 11, top - 64, 22, 3, '#ffd986')
  block(hill - 9, top - 59, 18, 2, '#ff7045')
  block(hill - 7, top - 75, 14, 10, '#273849')
  block(hill - 4, top - 93, 8, 18, '#2d4250')
  block(hill - 1, top - 133, 2, 45, '#303240')
  for (let j = 0; j < 6; j++) block(hill - 1, top - 131 + j * 7, 2, 3, '#f86542')
  block(hill - 2, top - 135, 4, 3, '#ffc891')

  for (let layer = 0; layer < 3; layer++) {
    for (let x = -2; x < w; ) {
      const width = 6 + Math.floor(r() * (11 + layer * 9))
      let tall = 14 + r() * (112 - layer * 21) * (0.66 + 0.34 * Math.sin(x * 0.031))
      if (x > 2120 && x < 2400) tall *= 0.58
      if (Math.abs(x - hill) < 116) tall *= 0.67
      if (layer === 1 && x > 2550 && x < 2800) tall *= 1.56
      const y = base - tall
      const dark = ['#535669', '#2c4052', '#162537'][layer]
      const sunward = x < 2310
      block(x, y, width, tall + 6, dark)
      block(x + (sunward ? width * 0.76 : 0), y, width * 0.24, tall + 2, ['#846f77', '#495263', '#283749'][layer])
      block(x + width * 0.1, y - 3, width * 0.5, 3, dark)
      if (r() < 0.25) {
        block(x + width * 0.34, y - 11, 1, 9, dark)
        block(x + width * 0.34, y - 12, 1.6, 1.6, '#ff6743')
      }
      const white = r() < 0.37
      for (let i = 2; i < width - 2; i += 2.4)
        for (let j = 3; j < tall - 2; j += 3) {
          if (r() < 0.27)
            block(
              x + i,
              y + j,
              1.28,
              1.36,
              white ? (r() < 0.3 ? '#adc8c2' : '#65858e') : r() < 0.25 ? '#ffd98c' : '#a7785e',
            )
          else if (r() < 0.36) block(x + i, y + j, 1.33, 1.11, '#1623338c')
        }
      block(x, y, 1.21, tall + 1, '#fabc7623')
      if (r() < 0.411) block(x + width * 0.73, y + 1, 0.93, tall - 3, '#08152265')
      if (r() < 0.24) block(x + 1, y + 1, width - 2, 1.3, white ? '#96cabc' : '#ffd098')
      x += width + Math.floor(r() * 4)
    }
  }
  for (let j = 0; j < 210; j++) {
    const x = r() * w
    const t = 4 + r() * 15
    block(x, base - t, 18 + r() * 46, t, '#1e3042')
    for (let k = 0; k < 8; k++) block(x + k * 3, base - t + 2, 1.45, 1.75, r() < 0.28 ? '#ffd497' : '#132238')
  }
  block(0, base - 4, w, 10, '#0c1d2a')
  for (let i = 0; i < w; i += 5) block(i, base - 3, 2 + r() * 3, 1.09, r() > 0.3 ? '#ffe497' : '#ffc374')
  const map = artwork(c)
  map.wrapS = T.RepeatWrapping
  return map
}

export function createDawn(scene: T.Scene, weather: T.DataTexture) {
  const city = skyline()
  const fitted = { value: 0 }
  const horizon = namsan(scene, true, () => {
    fitted.value = 1
  })
  const mat = new T.ShaderMaterial({
    uniforms: {
      fitted,
      sun: { value: sunDirection },
      city: { value: city },
      weather: { value: weather },
      time: { value: 0 },
    },
    side: T.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 direction;
      void main(){
        direction=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position.z=gl_Position.w*.999999;
      }`,
    fragmentShader: `
      varying vec3 direction;
      uniform sampler2D city,weather;
      uniform float time;
      uniform vec3 sun;
      uniform float fitted;
      // Four-octave cloud thickness with a second sample toward the sun.
      // Banked edges transmit amber light, while deep cores scatter blue.
      float column(vec2 uv){
        vec2 r=mat2(.82,-.572,.572,.82)*uv;
        vec3 first=texture2D(weather,uv).bgr;
        float grain=texture2D(weather,r*3.33).b;
        float fine=texture2D(weather,uv*8.41).b;
        return .644*first.r+.233*grain+.096*fine+.027*first.g;
      }
      vec3 dawn(vec3 d,float mask){
        float h=max(.0,d.y);
        float r=distance(d,sun);
        float light=exp(-r*1.84);
        vec3 low=mix(vec3(.773,.401,.315),vec3(1.12,.702,.347),light);
        vec3 high=mix(vec3(.247,.522,.634),vec3(.039,.133,.265),smoothstep(.24,.94,h));
        vec3 sky=mix(low,high,smoothstep(.056,.56,h));
        float path=1./(.063+h);
        vec2 uv=.174*d.xz*path+time*vec2(.00084,-.00035);
        uv.y*=1.68;
        vec2 toward=vec2(.012,-.027);
        float n=column(uv);
        float bulk=smoothstep(.423,.601,n);
        float cloud=bulk*smoothstep(.075,.239,h);
        float shade=column(uv+toward);
        float thin=1.-smoothstep(.42,.62,shade);
        float fire=pow(max(0.,1.-r*.69),2.6);
        vec3 streaks=texture2D(weather,uv*vec2(.8,3.2)+vec2(.02,time*.0007)).bgr;
        float wisps=smoothstep(.517,.719,streaks.x+.048*streaks.y)*smoothstep(.07,.208,h);
        sky+=vec3(.92,.532,.398)*wisps*(.081+.19*light);
        vec3 underside=mix(vec3(.065,.141,.238),vec3(.68,.34,.28),light);
        underside+=vec3(.67,.414,.328)*thin*(.21+.37*light);
        underside+=vec3(1.,.536,.217)*max(.0,n-shade)*(.57+fire*2.);
        underside+=vec3(1.33,.63,.22)*(1.-bulk)*fire*.74;
        sky=mix(sky,underside,cloud*.916);
        sky+=vec3(1.,.43,.138)*(.845*exp(-r*6.9)+.44*exp(-r*26.))*(1.-cloud*.76);
        sky+=vec3(1.,.95,.72)*(1.-smoothstep(.019,.021,r))*(1.-cloud);
        vec3 linear=pow(sky,vec3(2.2));
        if(h<.576){
          vec2 coord=vec2(.5+atan(d.x,-d.z)/6.2831853,h*1.697);
          vec4 b=texture2D(city,coord);
          b.a*=1.-mask*(1.-smoothstep(.05,.083,abs(coord.x-${bridgeTowerU.toFixed(6)})))*smoothstep(.075,.142,h);
          float haze=exp(-r*4.6);
          vec3 cityColor=b.rgb+vec3(.396,.093,.035)*haze+vec3(.018,.021,.031)*(.4+h*2.5);
          cityColor+=vec3(.122,.053,.011)*haze*exp(-h*22.);
          linear=mix(linear,cityColor,b.a);
        }
        return linear;
      }
      void main(){
        vec3 d=normalize(direction);
        vec3 result;
        if(d.y>=0.){
          result=dawn(d,fitted);
        }else{
          vec2 p=cameraPosition.xz+d.xz*(-6.7-cameraPosition.y)/d.y;
          vec2 flows=p*vec2(.089,.184)+time*vec2(.007,.035);
          vec2 wave=texture2D(weather,flows).bg-.5;
          wave+=.43*(texture2D(weather,flows*1.8-time*.049).gb-.5);
          vec3 bounce=normalize(vec3(d.x+wave.x*.08,abs(-d.y+.265*wave.y),d.z+.12*wave.x));
          float glint=exp(-abs(bounce.x-sun.x)*19.)*max(0.,-d.z);
          result=dawn(bounce,0.)*vec3(.465,.56,.657)+vec3(.004,.026,.047);
          float glitter=smoothstep(.65,.83,texture2D(weather,flows*vec2(.32,2.)).r);
          result+=vec3(1.,.37,.067)*glint*(.31+wave.x+1.3*glitter)*smoothstep(-.74,-.05,d.y);
          result*=.49+.51*smoothstep(-.48,-.14,d.y);
        }
        gl_FragColor=vec4(result,1.);
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new T.Mesh(new T.SphereGeometry(1, 36, 20), mat)
  mesh.frustumCulled = false
  mesh.renderOrder = -100
  scene.add(mesh)
  return {
    ready: horizon.ready,
    update(time: number) {
      horizon.update(time)
      mat.uniforms.time.value = time
    },
    dispose() {
      city.dispose()
    },
  }
}

// A single batch for the sodium-vapour halos and windblown haze collecting
// against the railings. Only the active lamp heads cast a halo. Keep the
// centre lanes clear for missile reticles and for the charged floor wave.
export function bridgeMist(scene: T.Scene, weather: T.DataTexture) {
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { time: { value: 0 }, weather: { value: weather } },
    vertexShader: `
      varying vec2 v;
      varying vec3 hue;
      varying float source, fade;
      void main(){
        source=instanceMatrix[0].x;
        vec4 p=modelViewMatrix*vec4(instanceMatrix[3].xyz,1.);
        v=2.*uv-1.;
        hue=instanceColor;
        fade=smoothstep(1.6,5.7,-p.z)*(1.-smoothstep(38.,78.,-p.z));
        p.xy+=position.xy*vec2(instanceMatrix[0].x,instanceMatrix[1].y);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `
      uniform sampler2D weather;
      uniform float time;
      varying vec2 v;
      varying vec3 hue;
      varying float source, fade;
      void main(){
        float r=length(v);
        float alpha;
        if(source>5.){
          vec2 uv=v*vec2(.5,.17)+time*vec2(-.023,.005);
          vec2 gust=texture2D(weather,uv).bg;
          float mist=smoothstep(.28,.71,gust.x*.8+.2*gust.y);
          alpha=.17*mist*(1.-smoothstep(.21,.99,r));
        }else{
          float glint=exp(-abs(v.y)*48.-abs(v.x)*5.);
          alpha=.69*exp(-r*4.9)+glint*.56;
          alpha*=1.-smoothstep(.7,1.,r);
        }
        gl_FragColor=vec4(hue,alpha*fade);
        #include <colorspace_fragment>
      }`,
  })
  const wisps = new T.InstancedMesh(new T.PlaneGeometry(), material, 32)
  const matrix = new T.Matrix4()
  const tint = new T.Color()
  let n = 0
  function place(x: number, y: number, z: number, w: number, h: number, rgb: number) {
    wisps.setMatrixAt(n, matrix.makeScale(w, h, 1).setPosition(x, y, z))
    wisps.setColorAt(n++, tint.setHex(rgb))
  }
  for (const side of [-1, 1]) {
    for (let z = -48; z <= 48; z += 12) {
      if (z === 0 || z > 0 === side > 0) place(7.29 * side, 7.41, z, 4.83, 2.2, 0xffac55)
      place(9.63 * side, 1.04, z + 3 * side, 10.7, 2.06, side > 0 ? 0xffbd7d : 0x78a6bc)
    }
  }
  wisps.count = n
  scene.add(wisps)
  return (time: number) => {
    material.uniforms.time.value = time
  }
}
