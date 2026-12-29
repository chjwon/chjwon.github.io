import * as T from 'three'
import { model } from './asset'
import { finish } from './bridge-mesh'

// Split at the two body collars and between the four fins. Duplicate only
// vertices straddling a cut. Every point on one panel shares a rigid pivot,
// even along the stepped surface of the nose and its lettering.
export function splitShell(source: T.BufferGeometry) {
  const p = source.getAttribute('position'), n = source.getAttribute('normal'), c = source.getAttribute('color')
  const faces = source.getIndex()
  if (!faces || !p || !n || !c) throw Error('Missing Salvo vertex data')
  const pos: number[] = [], normal: number[] = [], color: number[] = [], panel: number[] = [], index: number[] = []
  const map = new Map<number, number>()
  for (let i = 0; i < faces.count; i += 3) {
    const a = faces.getX(i), b = faces.getX(i + 1), d = faces.getX(i + 2)
    const x = p.getX(a) + p.getX(b) + p.getX(d)
    const y = (p.getY(a) + p.getY(b) + p.getY(d)) / 3
    const z = p.getZ(a) + p.getZ(b) + p.getZ(d)
    const side = Math.abs(x) > Math.abs(z) ? (x > 0 ? 0 : 2) : z > 0 ? 1 : 3
    const ring = y < -0.175 ? 0 : y > 0.367 ? 2 : 1
    const part = ring * 4 + side
    for (let j = i; j < i + 3; j++) {
      const v = faces.getX(j), key = v * 12 + part
      let id = map.get(key)
      if (id === undefined) {
        id = map.size
        map.set(key, id)
        pos.push(p.getX(v), p.getY(v), p.getZ(v))
        normal.push(n.getX(v), n.getY(v), n.getZ(v))
        color.push(c.getX(v), c.getY(v), c.getZ(v))
        panel.push(Math.cos(side * Math.PI / 2), [-0.41, 0.09, 0.59][ring], Math.sin(side * Math.PI / 2), part)
      }
      index.push(id)
    }
  }
  const g = new T.BufferGeometry()
  g.setIndex(index)
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  g.setAttribute('panel', new T.Float32BufferAttribute(panel, 4))
  return g
}

// One draw for the live salvo and the tumbling panels of any destroyed
// rounds. Time comes from the mission clock, including pause and retry.
export function airframes(proxy: T.BufferGeometry, count: number) {
  const enamel = finish()
  enamel.side = T.DoubleSide
  enamel.onBeforeCompile = (shader) => {
    shader.vertexShader = `
      attribute vec4 panel;
      varying vec3 incandescence;
      varying vec4 fracture;
      vec3 tumble(vec3 v, vec3 axis, float phase) {
        float c=cos(phase);
        return v*c + cross(axis,v)*sin(phase) + axis*dot(axis,v)*(1.-c);
      }
    ` + shader.vertexShader.replace('#include <color_vertex>', `
      vColor=color.rgb;
      float age=instanceColor.x;
      float live=1.-step(0.,age);
      float light=instanceColor.y;
      float lamp=step(.19,color.r)*(1.-step(.001,max(color.g,color.b)));
      vec3 ember=mix(vec3(1.,.23,.044),vec3(1.,.79,.4),smoothstep(.78,.999,color.r));
      incandescence=light*lamp*ember*(.4+10.*color.r*color.r)*exp(-max(0.,age)*16.);
      vec3 axis=vec3(0.,1.,0.);
      float phase=0.;
      vec3 offset=vec3(0.);
      vec3 pivot=panel.xyz*vec3(.13,1.,.13);
      float size=1.;
      fracture=vec4(position,0.);
      if(live<.5){
        float w=panel.w*47.7+6.;
        float spin=sin(w);
        axis=normalize(vec3(cos(w),.66*spin,sin(w*.63)));
        float travel=(1.-exp(-1.64*age))/1.64;
        phase=travel*(19.+12.*spin);
        offset=travel*(panel.xyz*(7.4+2.*spin)+axis*3.9);
        vec3 centre=(modelViewMatrix*instanceMatrix*vec4(pivot+offset,1.)).xyz;
        size=(1.-smoothstep(.50,.82,age))*smoothstep(.49,3.18,length(centre));
        float heat=light*exp(-age*(7.+2.6*spin));
        fracture.w=heat;
        incandescence+=heat*vec3(.58,.078,.013);
      } else {
        incandescence+=vec3(.085,.112,.17)*color.rgb;
        incandescence+=light*vec3(1.,.24,.027)*.8*smoothstep(.34,.7,-position.y);
      }
    `).replace('#include <beginnormal_vertex>', `
      vec3 objectNormal=tumble(normal,axis,phase);
    `).replace('#include <begin_vertex>', `
      vec3 transformed=pivot+offset+tumble(position-pivot,axis,phase)*size;
    `)
    shader.fragmentShader = 'varying vec3 incandescence; varying vec4 fracture;\n' + shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `
        // Keep the enamel dark and concentrate heat on newly cut edges.
        // Both ring heights and the four diagonal planes match splitShell.
        vec3 p=fracture.xyz;
        float cut=min(abs(abs(p.x)-abs(p.z)),min(abs(p.y+.175),abs(p.y-.367)));
        float seam=exp(-78.*cut)*fracture.w;
        totalEmissiveRadiance+=incandescence+vec3(3.7,.71,.051)*seam;
      `,
    )
  }
  const rounds = new T.InstancedMesh(splitShell(proxy), enamel, count)
  const ready = model(rounds, 'salvo', (asset) => {
    const hull = asset.getObjectByName('Salvo')
    if (!(hull instanceof T.Mesh) || Array.isArray(hull.material)) throw Error('Missing Salvo hull')
    const geometry = splitShell(hull.geometry)
    rounds.geometry.dispose()
    rounds.geometry = geometry
    hull.geometry.dispose()
    hull.material.dispose()
  })
  return { rounds, ready }
}
