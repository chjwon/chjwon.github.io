import * as T from 'three'
import { model, stationFinish } from './asset'
import { Batch, canvas, artwork, finish } from './bridge-mesh'
import { walker } from './evacuees'
import { equipResponders, poseResponder } from './responder'
import { intake } from './crossing'

const { smoothstep: ease } = T.MathUtils

function fascia() {
  const c = canvas(1024, 160)
  c.fillStyle = '#075052'
  c.fillRect(0, 0, 1024, 160)
  c.fillStyle = '#f6f1da'
  c.fillRect(66, 19, 44, 122)
  c.fillRect(27, 58, 122, 44)
  c.font = '900 89px sans-serif'
  c.fillText('북단 응급의료소', 193, 96, 602)
  c.font = 'bold 29px sans-serif'
  c.fillText('HANGANG    /    NORTH BANK     +     EMERGENCY', 193, 139, 589)
  c.fillRect(823, 18, 3, 124)
  c.font = 'bold 43px sans-serif'
  c.fillText('이 송', 864, 64)
  c.font = 'bold 78px sans-serif'
  c.fillText('07', 866, 134)
  const board = new T.Mesh(new T.PlaneGeometry(4.26, 0.658), new T.MeshBasicMaterial({ map: artwork(c) }))
  board.position.set(0, 2.8, 0.246)
  return board
}

// Staff wait under cover until the Warden is down. The marshaller waves
// 07 forward twice, presents a stop signal and turns to the trolley team.
function intakeStaff(scene: T.Scene, probe: T.Texture | null, north: T.Group) {
  const guide = walker(0)
  const nurse = walker(0)
  nurse.coat = 0x267f7c
  north.add(guide.mesh, nurse.mesh)
  guide.mesh.position.set(-2.52, 0, 2.32)
  nurse.mesh.position.set(0.26, 0, 1.42)
  const baton = new Batch()
  baton.part(new T.CylinderGeometry(0.023, 0.026, 0.164, 10), 0x0b0d11, 0, 0, 0)
  baton.part(new T.CylinderGeometry(0.024, 0.027, 0.36, 14), 0xff4409, 0, 0.261, 0)
  baton.part(new T.CylinderGeometry(0.021, 0.023, 0.029, 14), 0xffdbc9, 0, 0.449, 0)
  const signalLamp = baton.mesh(
    new T.MeshBasicMaterial({ vertexColors: true, color: new T.Color().setRGB(4.1, 3.2, 1.8) }),
  )
  const sleeve = guide.limbs[0].forearm
  signalLamp.position.set(0, -0.306, 0.018)
  sleeve.add(signalLamp)
  const inverse = new T.Quaternion(),
    orientation = new T.Quaternion()
  const tilt = new T.Euler()
  const ready = equipResponders(scene, probe, [guide, nurse])
  function signal(t: number) {
    const wave = Math.sin((t - 4) * 5.2)
    const slow = ease(t, 5.65, 6.35)
    const stop = ease(t, 6.73, 7.32)
    guide.mesh.rotation.y = -0.87
    guide.pose(0, false, 0, t)
    guide.head.rotation.y = 0.46 - 0.87 * ease(t, 3.8, 6.71) + stop * 0.9
    guide.head.rotation.x = -0.15 + 0.154 * Math.sin(stop * Math.PI)
    guide.body.rotation.y = -0.16 + 0.53 * stop
    const { arm, forearm } = guide.limbs[0]
    arm.rotation.set(-1.03 + 0.23 * wave * (1 - slow) + 0.89 * stop, 0, -0.38)
    forearm.rotation.set(-1.49 + 0.57 * wave * (1 - slow) + 1.04 * stop, 0, 0.12)
    poseResponder(guide.mesh, t, -0.77 + 1.41 * stop, 0, 0.91, 0.5)
    sleeve.getWorldQuaternion(inverse)
    tilt.set(-0.21 + 0.31 * wave * (1 - slow), 0, 0.41 + 0.49 * wave * (1 - slow) + 1.19 * stop)
    signalLamp.quaternion.copy(inverse.invert()).multiply(orientation.setFromEuler(tilt))
    nurse.mesh.rotation.y = -1.56
    nurse.pose(0, false, 0, t + 1.76)
    nurse.body.rotation.x = 0.21 + 0.06 * stop
    nurse.head.rotation.y = 0.64 - 0.61 * ease(t, 4, 7.4)
    nurse.head.rotation.x = -0.26 + 0.37 * stop
    for (const { side, arm, forearm } of nurse.limbs) {
      arm.rotation.set(-0.53, 0, side * 0.19)
      forearm.rotation.set(-0.88, 0, -side * 0.06)
    }
    poseResponder(nurse.mesh, t + 1, 0.3 - 0.51 * stop, 0, 0.69, 0.69)
  }
  return { ready, signal, guide, nurse }
}

export function triage(scene: T.Scene, probe: T.Texture | null) {
  const north = new T.Group()
  north.position.set(intake.x, 0, intake.z)
  const shelter = new Batch()
  for (const side of [-1, 1]) {
    shelter.box(3 * side, 1.37, -2.5, 0.16, 2.74, 5, 0x737e7c)
    shelter.box(2.36 * side, 1.3, 0, 1.26, 2.6, 0.16, 0xf0e3c9)
    shelter.box(1.48 * side, 3.16, -2.5, 3.2, 0.16, 5, 0xd87238, -side * 0.33)
  }
  shelter.box(0, 1.45, -5, 6.04, 2.91, 0.17, 0x45767a)
  const proxy = shelter.mesh(finish())
  const cot = new Batch()
  cot.box(0, 0.88, 0, 1.97, 0.24, 0.93, 0xdeecec)
  for (const side of [-1, 1]) {
    cot.box(0, 0.76, side * 0.44, 2.09, 0.084, 0.093, 0xefa134)
    cot.box(0, 0.44, 0, 1.76, 0.09, 0.8, 0x555760, side * 0.45)
  }
  const spare = cot.mesh(finish())
  const bed = new T.Group()
  bed.position.set(-1.24, 0, 1.42)
  bed.add(spare)
  north.add(proxy, fascia(), bed)
  scene.add(north)
  const crew = intakeStaff(scene, probe, north)
  const equipment = model(north, 'dongho-rescue', (asset) => {
    const trolley = asset.getObjectByName('AidStretcher')
    const cases = asset.getObjectByName('AidCache')
    if (!trolley || !cases) throw Error('Missing triage equipment')
    stationFinish(asset, probe)
    cases.position.set(1.03, 0, -1.46)
    north.add(cases)
    bed.add(trolley)
    spare.visible = false
  })
  const tent = model(north, 'triage', (asset) => {
    if (!asset.getObjectByName('ReceivingTent')) throw Error('Missing receiving tent')
    stationFinish(asset, probe)
    asset.traverse((o) => {
      if (!(o instanceof T.Mesh)) return
      const m = o.material as T.MeshStandardMaterial
      if (m.name === 'TentLamp') m.emissive.setRGB(4.52, 4.26, 3.01)
      if (m.name === 'TentCanvas') {
        m.side = T.DoubleSide
        m.onBeforeCompile = (shader) => {
          shader.vertexShader =
            'varying vec3 tent;\n' +
            shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n tent=position;')
          shader.fragmentShader =
            'varying vec3 tent;\n' +
            shader.fragmentShader.replace(
              '#include <emissivemap_fragment>',
              `
            #include <emissivemap_fragment>
            vec3 d=tent-vec3(0.,2.31,-1.51);
            float glow=exp(-.19*dot(d,d))+.39*exp(-.67*abs(tent.y-1.8));
            totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.80,.5)*glow;
          `,
            )
        }
      }
    })
    north.add(asset)
    proxy.visible = false
  })
  return {
    ready: Promise.all([tent, equipment, crew.ready]),
    update(camera: T.PerspectiveCamera, time: number, clear: boolean) {
      crew.guide.mesh.visible = crew.nurse.mesh.visible = clear && camera.position.z < -29
      if (crew.guide.mesh.visible) crew.signal(time)
    },
  }
}
