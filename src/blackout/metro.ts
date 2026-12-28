import * as T from 'three'
import { model } from './asset'
import { powerShader, type PowerUniforms } from './station-lighting'

// Shallow window cassettes sit over the fallback carriage. Trace the
// fluorescent tubes, luggage rail and grab poles onto recessed planes so
// their parallax survives a moving train and the floor's reflected camera.
function glazing(material: T.MeshStandardMaterial, grid: PowerUniforms) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, grid)
    shader.vertexShader =
      'varying vec3 pane;varying vec2 localUV;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      localUV=uv;
      vec4 carVertex=vec4(position,1.);
      #ifdef USE_INSTANCING
        carVertex=instanceMatrix*carVertex;
      #endif
      pane=(modelMatrix*carVertex).xyz;`,
      )
    shader.fragmentShader =
      powerShader +
      'varying vec3 pane; varying vec2 localUV;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec3 eye=normalize(pane-cameraPosition);
      vec2 slope=eye.zy/max(abs(eye.x),.28);
      vec2 p=vec2(pane.z-carriage,pane.y);
      vec2 wall=p+1.85*slope;
      float section=abs(mod(wall.x+1.5,3.)-1.5);
      vec3 room=mix(vec3(.061,.102,.117),vec3(.25,.31,.3),smoothstep(.77,2.7,wall.y));
      if(section<1.19 && wall.y>1.08 && wall.y<2.04)room=vec3(.022,.049,.066);
      if(wall.y<.9)room=vec3(.014,.033,.045);
      vec2 rail=p+.66*slope;
      float bar=abs(mod(rail.x+.45,1.25)-.625);
      if(bar<.027 || abs(rail.y-2.09)<.025)room=vec3(.31,.37,.36)*(1.-bar*.6);
      vec2 strap=vec2(abs(mod(rail.x+.23,.47)-.235),rail.y-1.965);
      if(abs(length(strap)-.062)<.011 || (strap.x<.012 && strap.y>.053 && strap.y<.13))
        room=vec3(.48,.338,.158);
      if(abs(wall.y-1.82)<.025 && section<1.19)room=vec3(.14,.19,.225);
      float lamp=exp(-abs(p.y+slope.y*1.25-2.6)*13.);
      room+=vec3(.7,.79,.76)*lamp;
      vec2 edge=smoothstep(vec2(.0),vec2(.105),min(localUV,1.-localUV));
      vec2 state=powerAt(pane.xz);
      float shine=pow(max(0.,dot(reflect(eye,normal),normalize(vec3(-.76,.31,-.51)))),14.);
      float band=exp(-abs(mod(pane.z+eye.z*4.+3.,6.)-3.)*1.7);
      vec2 mirror=pane.zy+slope*4.5;
      float reflected=abs(mod(mirror.x,6.)-3.);
      float strip=exp(-abs(mirror.y-3.85)*24.)*smoothstep(.12,.28,reflected);
      float warning=exp(-length(vec2(reflected*1.4,mirror.y-2.9))*2.35);
      outgoingLight=room*(.23+.2*state.x)*(.48+.52*edge.x*edge.y)
        + vec3(.22,.55,.65)*(.31*shine+.096*band+.52*state.x*strip)
        + vec3(.55,.12,.055)*warning+outgoingLight*.038;
      #include <opaque_fragment>`,
      )
  }
}

export function createMetro(coach: T.Group, left: T.Object3D, right: T.Object3D, grid: PowerUniforms) {
  return model(coach, 'metro', (root) => {
    function part(name: string) {
      const o = root.getObjectByName(name)
      if (!o) throw Error('Metro assembly is missing ' + name)
      return o
    }
    const bay = part('DoorBay'),
      shut = part('ShutLeaf'),
      leaf = part('SlidingLeaf'),
      entry = part('Vestibule')
    const materials = new Set<T.MeshStandardMaterial>()
    root.traverse((o) => {
      if (o instanceof T.Mesh) materials.add(o.material)
    })
    for (const m of materials) {
      if (m.name === 'MetroGlass') glazing(m, grid)
      if (m.name === 'MetroLamps')
        m.onBeforeCompile = (shader) => {
          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <emissivemap_fragment>',
            'totalEmissiveRadiance+=diffuseColor.rgb*.89;',
          )
        }
      if (m.map) m.map.anisotropy = 4
    }

    // Batch all fixed sections by material. The two functional leaves use
    // the existing travel, including the through-train and departure rules.
    function repeat(section: T.Object3D, positions: number[]) {
      section.traverse((o) => {
        if (!(o instanceof T.Mesh)) return
        const row = new T.InstancedMesh(o.geometry, o.material, positions.length)
        const transform = new T.Matrix4()
        positions.forEach((z, i) => row.setMatrixAt(i, transform.makeTranslation(0, 0, z)))
        coach.add(row)
      })
    }
    const stops = Array.from({ length: 16 }, (_, i) => i * 6 - 45)
    repeat(bay, stops)
    repeat(
      shut,
      stops.filter((z) => z !== -33).flatMap((z) => [z - 0.502, z + 0.502]),
    )
    left.add(leaf)
    right.add(leaf.clone())
    entry.position.z = -33
    coach.add(entry)
  })
}
