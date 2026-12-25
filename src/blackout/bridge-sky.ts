import * as T from 'three'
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
  const hill = 1830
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
  const mat = new T.ShaderMaterial({
    uniforms: { city: { value: city }, weather: { value: weather }, time: { value: 0 } },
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
      const vec3 sun=vec3(.383,.161,-.909);
      vec3 dawn(vec3 d){
        float h=max(.0,d.y);
        float r=distance(d,sun);
        float light=exp(-r*2.4);
        vec3 low=mix(vec3(.84,.53,.405),vec3(1.,.695,.349),light);
        vec3 high=mix(vec3(.28,.565,.64),vec3(.045,.142,.254),smoothstep(.26,.93,h));
        vec3 sky=mix(low,high,smoothstep(.08,.54,h));
        // Perspective cloud deck. The offset sample catches the sunlit underside.
        vec2 p=.177*d.xz/(.065+h)+vec2(.0009,-.0003)*time;
        p.y*=1.58;
        float n=texture2D(weather,p).b+.235*texture2D(weather,p*3.3).b;
        float shade=texture2D(weather,p+vec2(.003,-.009)).b;
        n+=.079*(texture2D(weather,p*8.4).b-.5);
        float cloud=smoothstep(.523,.787,n)*smoothstep(.025,.215,h);
        vec3 underside=mix(vec3(.075,.182,.294),vec3(.596,.434,.415),light);
        underside+=vec3(1.,.54,.28)*max(.0,n-.134-shade)*2.75;
        sky=mix(sky,underside,cloud*.85);
        sky+=vec3(1.,.493,.166)*(.72*exp(-r*6.)+.61*exp(-r*22.))*(1.-cloud*.82);
        sky+=vec3(1.,.99,.74)*(1.-smoothstep(.018,.021,r))*(1.-cloud);
        vec3 linear=pow(sky,vec3(2.2));
        if(h<.576){
          vec2 coord=vec2(.5+atan(d.x,-d.z)/6.2831853,h*1.697);
          vec4 b=texture2D(city,coord);
          linear=mix(linear,b.rgb+vec3(.41,.141,.046)*exp(-r*5.7)+vec3(.018,.021,.031)*(.4+h*2.5),b.a);
        }
        return linear;
      }
      void main(){
        vec3 d=normalize(direction);
        vec3 result;
        if(d.y>=0.){
          result=dawn(d);
        }else{
          vec2 p=cameraPosition.xz+d.xz*(-6.7-cameraPosition.y)/d.y;
          vec2 flows=p*vec2(.089,.184)+time*vec2(.007,.035);
          vec2 wave=texture2D(weather,flows).bg-.5;
          wave+=.43*(texture2D(weather,flows*1.8-time*.049).gb-.5);
          vec3 bounce=normalize(vec3(d.x+wave.x*.08,abs(-d.y+.265*wave.y),d.z+.12*wave.x));
          float glint=exp(-abs(bounce.x-sun.x)*19.)*max(0.,-d.z);
          result=dawn(bounce)*vec3(.465,.56,.657)+vec3(.004,.026,.047);
          result+=vec3(1.,.37,.067)*glint*(.31+wave.x)*smoothstep(-.74,-.05,d.y);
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
    update(time: number) {
      mat.uniforms.time.value = time
    },
    dispose() {
      city.dispose()
    },
  }
}
