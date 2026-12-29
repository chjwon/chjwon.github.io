import * as T from 'three'
import { model, stationFinish } from './asset'
import { artwork, Batch, canvas } from './bridge-mesh'
import { bridgeSteps, stepImpacts, type Mission } from './mission'

// The inspection cages are numbered from the maintenance approach. Their
// emergency batteries survive the drop. Two faces on each cage point toward
// the south approach and the centre lane, including while tumbling in the air.
function lens() {
  const c = canvas(560, 204 * 3)
  c.fillStyle = '#000'
  c.fillRect(0, 0, 560, 612)
  for (let i = 0; i < 3; i++) {
    c.save()
    c.translate(0, i * 204)
    c.fillStyle = '#fff'
    c.font = '165px Anton, sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText('0' + (i + 1), 146, 111)
    c.fillStyle = '#666'
    c.fillRect(274, 29, 3, 146)
    c.lineWidth = 26
    c.strokeStyle = '#fff'
    for (const y of [36, 111]) {
      c.beginPath()
      c.moveTo(322, y + 53)
      c.lineTo(420, y)
      c.lineTo(518, y + 53)
      c.stroke()
    }
    c.restore()
  }
  return artwork(c)
}

// Three corner posts frame two adjacent approaches. On the upper cage
// the player comes from the east instead of the central traffic lane.
// A box proxy and the full Blender assembly use the same slide travel.
function cornerPosts(scene: T.Object3D) {
  const mount = bridgeSteps.flatMap(([, , w, h, d], i) =>
    [0, 1, i === 2 ? 2 : -1].map((turn) =>
      new T.Matrix4()
        .makeRotationY(turn * Math.PI / 2)
        .setPosition(
          (turn > 0 ? 1 : -1) * (w / 2 + 0.127),
          h,
          (turn === 0 || turn === 1 ? 1 : -1) * (d / 2 + 0.127),
        ),
    ),
  )
  const casing = new Batch()
  casing.box(0.109, -0.18, -0.109, 0.32, 0.14, 0.32, 0x39414b)
  casing.box(0, -0.42, 0, 0.28, 0.769, 0.28, 0x284454)
  casing.box(0, -0.073, 0, 0.31, 0.11, 0.31, 0xf5a13a)
  const post = new Batch()
  post.box(0, -0.39, 0, 0.21, 0.78, 0.21, 0xf4841b)
  post.box(0, -0.306, 0, 0.222, 0.292, 0.222, 0x0d1621)
  for (const s of [-1, 1]) {
    post.box(0, -0.306 + s * 0.2, 0, 0.223, 0.052, 0.223, 0xf4ecca)
    post.beam([-0.04, -0.306 + s * 0.107, 0.117], [0.042, -0.306, 0.117], 0.052, 0.011, 0x96ffef)
    post.beam([-0.117, -0.306 + s * 0.107, 0.04], [-0.117, -0.306, -0.042], 0.011, 0.052, 0x96ffef)
  }
  const paint = new T.MeshStandardMaterial({ vertexColors: true })
  const sleeves = new T.InstancedMesh(casing.geometry(), paint, mount.length)
  const blades = new T.InstancedMesh(post.geometry(), paint.clone(), mount.length)
  sleeves.name = 'GateSleeves'
  blades.name = 'GateBlades'
  const pose = new T.Matrix4()
  const travel = new T.Matrix4()
  const lamp = new T.Color()
  blades.setColorAt(0, lamp)
  for (const part of [sleeves, blades]) {
    part.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(part)
  }

  function glass(material: T.MeshStandardMaterial) {
    material.onBeforeCompile = (shader) => {
      const vars = 'varying vec3 prismLight; varying vec2 sheet;\n'
      shader.vertexShader = vars + shader.vertexShader.replace('#include <color_vertex>', `
        vColor=color;
        // Only the cat's-eye inlay is cyan in the baked vertex colours.
        float lens=step(max(.16,color.r*1.85),min(color.g,color.b));
        vColor.rgb*=1.-.9*lens;
        // Warm return from the ivory safety tape, even on the dark side.
        float band=step(.55,color.g)*step(color.b,color.r*.82);
        prismLight=instanceColor*lens+vec3(.275,.222,.155)*band;
        sheet=vec2(position.x+position.z,position.y);
      `)
      shader.fragmentShader = vars + shader.fragmentShader.replace('#include <opaque_fragment>', `
        // Moulded corner cubes return most light when viewed head on.
        // Integrate their ribs to a continuous strip beyond arm's reach.
        vec2 p=sheet*vec2(96.,120.);
        float ribs=cos(6.283*p.x)*cos(6.283*p.y);
        float louvre=1.+.29*ribs*(1.-smoothstep(.18,.85,length(fwidth(p))));
        float facing=max(dot(normal,normalize(vViewPosition)),0.);
        outgoingLight+=prismLight*louvre*(.72+.44*facing*facing);
        #include <opaque_fragment>
      `)
    }
  }
  glass(blades.material)

  // Use the mission's clock so pausing and slow frames preserve the
  // sequence. Retract after landing, including when falling back to road
  // level. The firing perch retains a short, passive amber safety band.
  const lifts = bridgeSteps.map(() => ({ from: 0, to: 0, lift: 0, start: 0, previous: -1 }))
  return {
    install(asset: T.Group) {
      const sleeve = asset.getObjectByName('GateSleeve')
      const blade = asset.getObjectByName('GateBlade')
      if (!(sleeve instanceof T.Mesh) || !(blade instanceof T.Mesh)) return
      for (const part of [sleeves, blades]) {
        part.geometry.dispose()
        part.material.dispose()
      }
      sleeves.geometry = sleeve.geometry
      sleeves.material = sleeve.material
      blades.geometry = blade.geometry
      blades.material = blade.material.clone()
      glass(blades.material)
    },
    update(i: number, deck: T.Group, age: number, m: Mission, calm: boolean, reducedFlashes: boolean) {
      const final = i === bridgeSteps.length - 1
      const next = m.stepIndex + 1
      const live = i === next && m.power === 2
      const parked = final && i < next ? 0.15 : i >= next ? 0.071 : 0
      const to = age <= 0 || !m.boss ? 0 : live ? 0.672 : parked
      const lift = lifts[i]
      if (age <= 0 || age < lift.previous || calm) {
        lift.from = lift.to = lift.lift = to
        lift.start = age
      } else if (lift.to !== to) {
        lift.start = lift.previous <= 0 ? 0.06 : age
        lift.from = lift.lift
        lift.to = to
      }
      lift.previous = age
      const dt = age - lift.start
      const stroke = T.MathUtils.smoothstep(dt, 0, 0.34)
      const settle = dt - 0.34
      const catchSpring = settle > 0 && settle < 0.36 && to === 0.672
        ? Math.sin(settle * 38) * Math.exp(-15 * settle)
        : 0
      lift.lift = T.MathUtils.lerp(lift.from, to, stroke + 0.036 * catchSpring)
      travel.makeTranslation(0, lift.lift, 0)
      if (final) lamp.setRGB(3.5, 1.95, 0.58)
      else lamp.setRGB(0.21, 3.35, 1.88)
      if (reducedFlashes) lamp.multiplyScalar(0.42)
      for (let j = i * 3; j < i * 3 + 3; j++) {
        pose.multiplyMatrices(deck.matrix, mount[j])
        sleeves.setMatrixAt(j, pose)
        blades.setMatrixAt(j, pose.multiply(travel))
        blades.setColorAt(j, lamp)
      }
      if (final) {
        blades.instanceColor!.needsUpdate = true
        for (const part of [sleeves, blades]) {
          // Cull the suspended set before release. Rebuild bounds while
          // falling because these matrices move with the deck, not scene.
          if (m.collapseAge > stepImpacts[0] - 1) part.layers.enable(7)
          else part.layers.disable(7)
          part.instanceMatrix.needsUpdate = true
          part.computeBoundingSphere()
        }
      }
    },
  }
}

export function bridgeJacks(scene: T.Object3D, probe: T.Texture | null, decks: T.Group[]) {
  const posts = cornerPosts(scene)
  const atlas = lens()
  const panels = new T.InstancedMesh(
    new T.PlaneGeometry(1.12, 0.408),
    new T.ShaderMaterial({
      uniforms: { atlas: { value: atlas } },
      vertexShader: `
      varying vec2 face;
      varying vec3 state;
      void main(){
        face=uv;
        state=instanceColor;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      uniform sampler2D atlas;
      varying vec2 face;
      varying vec3 state;
      void main(){
        float id=state.x;
        float ink=texture2D(atlas,vec2(face.x,(face.y+2.-id)/3.)).r;
        vec2 pitch=face*vec2(112.,41.);
        float dots=smoothstep(.03,.21,length(fwidth(pitch)));
        float pixel=1.-smoothstep(.32,.48,length(fract(pitch)-.5));
        float mask=mix(.24+.94*pixel,1.,dots);
        vec3 color=mix(vec3(.08,1.,.63),vec3(1.,.78,.49),step(1.5,id));
        float arrow=step(.51,face.x);
        vec3 filterColor=mix(vec3(.94,.97,1.),color,arrow);
        float band=1.-smoothstep(.0,.42,abs(state.z-face.y));
        float light=state.y*(1.+.84*arrow*band);
        vec3 glass=vec3(.003,.007,.012)+vec3(.019,.025,.031)*pow(face.y,5.);
        gl_FragColor=vec4(glass+filterColor*mask*ink*light,1.);
        #include <colorspace_fragment>
      }`,
    }),
    6,
  )
  panels.material.addEventListener('dispose', () => atlas.dispose())
  const pose = new T.Matrix4(),
    glass = new T.Matrix4().makeTranslation(0, 0, 0.121)
  const state = new T.Color()
  panels.setColorAt(0, state)
  panels.frustumCulled = false
  scene.add(panels)
  let guards: T.InstancedMesh | undefined
  const ready = model(scene, 'bridge-jack', (asset) => {
    const jack = asset.getObjectByName('DeckJack')
    if (!(jack instanceof T.Mesh)) throw Error('Missing inspection light')
    stationFinish(asset, probe)
    posts.install(asset)
    guards = new T.InstancedMesh(jack.geometry, jack.material, 6)
    guards.frustumCulled = false
    guards.layers.enable(7)
    scene.add(guards)
  })
  const mount = bridgeSteps.flatMap(([, , w, h, d]) => [
    new T.Matrix4().makeTranslation(0, h - 0.443, d / 2 + 0.003),
    new T.Matrix4().makeRotationY(-Math.PI / 2).setPosition(-w / 2 - 0.003, h - 0.443, 0),
  ])
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  return {
    ready,
    update(m: Mission, reducedFlashes = false) {
      const active = m.power === 2 && !!m.boss
      const next = m.stepIndex + 1
      const power = reducedFlashes ? 1.1 : 2.1
      const calm = m.reducedMotion || reduce.matches
      const flow = calm || reducedFlashes ? -1 : ((m.time * 1.25) % 1) * 1.83 - 0.4
      for (let i = 0; i < decks.length; i++) {
        const deck = decks[i]
        deck.updateMatrix()
        const t = m.collapseAge - stepImpacts[i]
        posts.update(i, deck, t, m, calm, reducedFlashes)
        const contact = T.MathUtils.smoothstep(t, 0.015, 0.25)
        const live = active && i === next
        const brightness = !m.boss ? 0.065 : live ? power : i <= m.stepIndex ? 0.15 : 0.53
        state.setRGB(i, 0.027 + contact * brightness, live ? flow : -1)
        for (let j = i * 2; j < i * 2 + 2; j++) {
          pose.multiplyMatrices(deck.matrix, mount[j])
          guards?.setMatrixAt(j, pose)
          panels.setMatrixAt(j, pose.multiply(glass))
          panels.setColorAt(j, state)
        }
      }
      if (guards) guards.instanceMatrix.needsUpdate = true
      panels.instanceMatrix.needsUpdate = panels.instanceColor!.needsUpdate = true
    },
  }
}
