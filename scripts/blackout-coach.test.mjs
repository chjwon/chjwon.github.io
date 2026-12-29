import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import ts from 'typescript'
import { DoubleSide, Group, PerspectiveCamera, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

// Use the production skinned civilian and coach. Skip texture loading on Node.
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
loader.register(() => ({ name: 'skipImages', loadTexture: () => Promise.resolve(null) }))
async function model(name) {
  const bytes = await readFile(new URL('../public/games/seoul-blackout/models/' + name + '.glb', import.meta.url))
  return (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '')).scene
}

const url = js => 'data:text/javascript;base64,' + Buffer.from(js).toString('base64')
const imports = {
  './asset': url('export async function model(o,n,apply){apply(o.userData.kit)} export function stationFinish(){}'),
  './guide-lamp': url('export function guideLamp(){}'),
}
for (const name of ['mission', 'bridge-mesh', 'escort', 'footing', 'patient-light', 'spectacles', 'story',
  'expression', 'articulation', 'responder', 'evacuees', 'coach-passenger']) {
  const code = await readFile(new URL('../src/blackout/' + name + '.ts', import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(code, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  imports['./' + name] = url(outputText.replace(/from (['"])([^'"]+)\1/g, (_, quote, path) =>
    'from ' + JSON.stringify(imports[path] ?? import.meta.resolve(path))))
}
const { coachPassenger } = await import(imports['./coach-passenger'])

async function passenger(stage) {
  const bus = new Group(), cabin = new Group(), camera = new PerspectiveCamera()
  bus.add(cabin)
  cabin.userData.kit = await model('civilians')
  camera.position.set(2, 1.63, 1.34)
  const rig = coachPassenger(cabin, null, stage)
  await rig.ready
  assert.equal(rig.detailed, !stage)
  const mesh = cabin.getObjectByName('Jeongho07')
  const bone = name => mesh.skeleton.getBoneByName(name)
  function pose(t, hits = [], repair = -1, farewell = -1) {
    rig.update(camera, t, farewell, 0, true, hits, repair)
    bus.updateMatrixWorld(true)
  }
  return { mesh, bone, pose, camera, rig }
}

test('the arriving passenger cannot bypass the shader queue while turning towards the window', async () => {
  let seat, reveal
  const { mesh, pose, camera, rig } = await passenger((parts, ready) => {
    assert.equal(parts.length, 1)
    seat = parts[0]
    seat.visible = false
    reveal = ready
  })
  assert.equal(seat.getObjectByName('Jeongho07'), mesh)
  pose(1)
  assert.equal(mesh.visible, true)
  assert.equal(seat.visible, false)
  assert.equal(rig.detailed, false)
  camera.position.x = -2
  pose(1.1)
  reveal()
  assert.equal(mesh.visible, false)
  assert.equal(rig.detailed, true)
  camera.position.x = 2
  pose(1.2)
  assert.ok(seat.visible && mesh.visible)
})

const strike = { x: 1.32, y: 1.87, z: 2.39, heavy: true, at: 30, damage: 14 }

test('Jeongho blinks, shields away from a hit, then acknowledges a repair without replaying the hit', async () => {
  const { bone, mesh, pose } = await passenger()
  const sample = () => mesh.skeleton.bones.flatMap(b => b.matrixWorld.toArray())
  const height = () => bone('WristA').getWorldPosition(new Vector3()).y
  const side = () => bone('Head').getWorldPosition(new Vector3()).z
  const eyes = () => bone('Eyes').scale.y
  pose(0)
  const initial = sample()
  pose(0, [strike])
  assert.deepEqual(sample(), initial)
  pose(30.1, [strike])
  assert.ok(eyes() < 0.01 && height() < 1.6)
  pose(30.41, [strike])
  const held = sample()
  assert.ok(eyes() > 0.4 && height() > 1.73)
  const away = side()
  pose(30.41, [{ ...strike, z: -2.39 }])
  assert.ok(side() - away > 0.13)
  pose(30.41, [{ ...strike, x: -1.32, heavy: false }])
  assert.ok(height() < 1.69)
  pose(30.41, [strike])
  assert.deepEqual(sample(), held, 'seeking to the same instant must reproduce every bone')
  pose(32.65, [strike], 32)
  assert.ok(height() > 1.6 && height() < 1.66)
  pose(34, [strike], 32)
  const recovered = sample()
  pose(34)
  assert.deepEqual(sample(), recovered)
  pose(0)
  assert.deepEqual(sample(), initial, 'checkpoint restore clears the reaction')
  pose(30.4, [strike], 30.2, 3.75)
  const farewell = sample()
  pose(30.4, [], -1, 3.75)
  assert.deepEqual(sample(), farewell, 'the palm contact shot has its own clock')
})

test('follow-up shots and a repair keep the hand behind the glass and the gesture continuous', async () => {
  const { mesh, pose } = await passenger()
  const glass = (await model('rescue07')).getObjectByName('RescueShell_5')
  glass.material.side = DoubleSide
  glass.updateWorldMatrix(true, false)
  const ray = new Raycaster(new Vector3(1.2, 1.92, 1.5), new Vector3(1, 0, 0))
  const pane = ray.intersectObject(glass)[0].point.x
  const hits = [strike, { ...strike, z: -2.2, at: 30.22, heavy: false }, { ...strike, at: 30.48 }]
  const ids = mesh.geometry.attributes.skinIndex
  const tracked = []
  for (let i = 0; i < ids.count; i++) {
    if (/^(SleeveA|WristA|Index|Middle|Ring|Little|Thumb)/.test(mesh.skeleton.bones[ids.getX(i)].name))
      tracked.push([i, new Vector3()])
  }
  assert.ok(tracked.length > 1000)
  const p = new Vector3()
  let distance = 0, front = 0
  for (let frame = -1; frame <= 190; frame++) {
    const t = 30 + frame / 60
    pose(t, hits.filter(hit => hit.at <= t), t >= 31.4 ? 31.4 : -1)
    for (const [i, last] of tracked) {
      mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld)
      if (frame >= 0) distance = Math.max(distance, last.distanceToSquared(p))
      last.copy(p)
      front = Math.max(front, p.x)
    }
  }
  assert.ok(distance < 0.05 ** 2, 'hand moved ' + Math.sqrt(distance) + ' m in one frame')
  assert.ok(front < pane - 0.05, JSON.stringify({ front, pane }))
})

test('the father looks at the joined hands, blinks and nods once on Seojin’s reply', async () => {
  const { bone, mesh, pose, camera } = await passenger()
  camera.position.set(2.2, 1.91, 1.36)
  const sample = t => {
    pose(61, [], -1, t)
    return {
      gaze: bone('Gaze').position.x,
      open: bone('Eyes').scale.y,
      pitch: bone('Head').rotation.x,
      yaw: bone('Head').rotation.y,
      lift: bone('CornerA').position.y,
      furrow: bone('Brows').position.x,
    }
  }
  const start = sample(3.18), eyes = sample(3.45), hand = sample(3.8)
  assert(eyes.gaze < start.gaze - 0.0025 && Math.abs(eyes.yaw - start.yaw) < 0.01)
  assert(hand.yaw < eyes.yaw - 0.16)
  assert(sample(4.135).open < 0.001)
  const answer = sample(4.48)
  assert(answer.open > 0.72 && answer.gaze > hand.gaze + 0.002)
  assert(answer.furrow > 0.001)
  const nod = sample(4.89)
  assert(nod.pitch - answer.pitch > 0.1 && nod.lift > answer.lift + 0.001)
  assert(sample(5.25).pitch < nod.pitch - 0.06)
  const capture = t => {
    sample(t)
    return mesh.skeleton.bones.flatMap(b => b.matrixWorld.toArray())
  }
  const reference = capture(4.89)
  for (const hz of [30, 60, 120]) {
    for (let frame = 0; frame < 5.74 * hz; frame++) sample(frame / hz)
    assert.deepEqual(capture(4.89), reference)
    pose(0)
    assert.equal(bone('Brows').position.x, 0)
    assert.equal(bone('BrowB').position.x, 0)
  }
})

test('the warm cabin light and tear follow only the detailed passenger and the farewell clock', async () => {
  const { MeshStandardMaterial, Texture, ShaderLib } = await import('three')
  const { patientLight } = await import(imports['./patient-light'])
  function compile(passenger, time) {
    const material = new MeshStandardMaterial({ map: new Texture({ width: 432, height: 432 }) })
    patientLight(material, time, passenger)
    const shader = { ...ShaderLib.standard, uniforms: {} }
    material.onBeforeCompile(shader)
    material.map.dispose()
    material.dispose()
    return { shader, key: material.customProgramCacheKey() }
  }
  const other = compile(false), father = compile(true)
  const time = { value: -1 }, coach = compile(true, time)
  assert.equal(father.key, other.key)
  assert.notEqual(father.key, coach.key)
  assert.equal(father.shader.uniforms.frames.value, true)
  assert.equal(other.shader.uniforms.frames.value, false)
  assert.equal(father.shader.uniforms.farewell, undefined)
  assert.equal(other.shader.uniforms.farewell, undefined)
  assert(!father.shader.fragmentShader.includes('uniform float farewell'))
  assert(coach.shader.fragmentShader.includes('uniform float farewell'))
  time.value = 4.6
  assert.equal(coach.shader.uniforms.farewell.value, 4.6)
})

test('Jeongho’s eyelids share the corneal margins, and each brow lifts the underlying skin', async () => {
  const { mesh } = await passenger()
  const { position, skinIndex, skinWeight, uv } = mesh.geometry.attributes
  const joint = (i, j) => mesh.skeleton.bones[skinIndex.getComponent(i, j)].name
  const point = i => [position.getX(i), position.getY(i), position.getZ(i)].join(',')
  const iris = new Set(), lids = new Set(), brows = new Set()
  for (let i = 0; i < position.count; i++) {
    // Same atlas islands as patient-light.ts. Check skin under the brow, not the hair cards.
    const x = uv.getX(i) * 432, y = (1 - uv.getY(i)) * 432
    if (x < 176 && y > 386) iris.add(i)
    if (x >= 206 || y < 152 || y >= 384) continue
    if (joint(i, 0) === 'Eyes' && skinWeight.getX(i) === 1) lids.add(point(i))
    for (let j = 0; j < 4; j++) if (skinWeight.getComponent(i, j) > 0.1) brows.add(joint(i, j))
  }
  // Only boundary edges occur once. Identical positions and full weight on
  // Eyes keep the two sides of the UV seam together through a blink.
  const indices = mesh.geometry.index.array, edges = new Map()
  for (let i = 0; i < indices.length; i += 3) {
    if (!iris.has(indices[i])) continue
    for (let j = 0; j < 3; j++) {
      const a = indices[i + j], b = indices[i + (j + 1) % 3]
      const key = Math.min(a, b) + ':' + Math.max(a, b)
      if (edges.has(key)) edges.delete(key)
      else edges.set(key, [a, b])
    }
  }
  const sides = new Set()
  for (const [a, b] of edges.values()) for (const i of [a, b]) {
    sides.add(Math.sign(position.getX(i)))
    assert.equal(joint(i, 0), 'Eyes')
    assert.equal(skinWeight.getX(i), 1)
    assert.ok(lids.has(point(i)), 'detached cornea at ' + point(i))
  }
  assert.ok(sides.has(-1) && sides.has(1))
  assert.ok(brows.has('Brows') && brows.has('BrowB'))
})
