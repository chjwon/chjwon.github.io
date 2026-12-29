import * as T from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { model } from './asset'
import { batch } from './weapon-mesh'
import { familyPhoto } from './family-photo'
import { chapters } from './chapters'

type Call = 1 | 5
function display(chapter: Call, sceneColor?: T.IUniform<T.Texture>) {
  const c = document.createElement('canvas')
  c.width = 640
  c.height = 340
  const pen = c.getContext('2d')!
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  map.generateMipmaps = false
  map.minFilter = T.LinearFilter
  const lcd = new T.Mesh(new T.PlaneGeometry(101, 53.65), new T.MeshBasicMaterial({ map }))
  lcd.position.set(-3, 0, 20.72)
  // Reflect the station lights or the rising sun in the laminated cover.
  // Sample the colour pass before the foreground is composited into it.
  if (sceneColor)
    lcd.material.onBeforeCompile = (shader) => {
      shader.uniforms.worldColor = sceneColor
      shader.fragmentShader =
        'uniform sampler2D worldColor;\n' +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          `#include <map_fragment>
       vec2 p=vMapUv-.5;
       vec2 q=vec2(.52,.58)+p*vec2(-.61,.34)+vec2(viewMatrix[2].xy)*.15;
       vec3 n=normalize(cross(dFdx(radioPoint),dFdy(radioPoint)));
       q+=.41*n.xy;
       vec3 shine=texture2D(worldColor,clamp(q,.01,.99)).rgb;
       float rim=pow(max(abs(p.x),abs(p.y))*2.,24.);
       float band=1.-smoothstep(.0,.24,abs(p.x+.43*p.y+n.x*1.68-.03));
       diffuseColor.rgb+=min(shine,vec3(1.15))*(.042+.063*band)+vec3(.038,.05,.06)*band+vec3(.042,.063,.073)*rim;
       `,
        )
      shader.vertexShader =
        'varying vec3 radioPoint;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nradioPoint=mvPosition.xyz;',
        )
      shader.fragmentShader = 'varying vec3 radioPoint;\n' + shader.fragmentShader
    }
  const blue = '#8cebd2',
    gold = '#ffbc46',
    paper = '#fff7d8'
  const fill = pen.createLinearGradient(0, 0, 140, 340)
  fill.addColorStop(0, '#243d42')
  fill.addColorStop(0.55, '#0d222b')
  fill.addColorStop(1, '#0c191f')
  function text(value: string, x: number, y: number, size: number, color = paper) {
    pen.fillStyle = color
    pen.font = '700 ' + size + 'px "Arial",sans-serif'
    pen.fillText(value, x, y)
  }
  const bus = chapter === 5
  const portrait = bus ? undefined : familyPhoto()
  // The yellow umbrella is the caller's icon. This is the same folded
  // umbrella the player will see by the field-hospital window.
  function umbrella() {
    pen.save()
    pen.translate(122, 166)
    pen.fillStyle = gold
    pen.strokeStyle = gold
    pen.lineWidth = 10
    pen.lineCap = 'round'
    pen.beginPath()
    pen.moveTo(0, -74)
    pen.lineTo(0, 44)
    pen.arc(-14, 44, 14, 0, Math.PI)
    pen.stroke()
    pen.beginPath()
    pen.moveTo(-78, 2)
    pen.bezierCurveTo(-70, -87, 70, -87, 78, 2)
    for (let x = 78; x > -78; x -= 52) pen.quadraticCurveTo(x - 26, -16, x - 52, 2)
    pen.fill()
    pen.strokeStyle = '#65431c'
    pen.lineWidth = 3
    for (const sign of [-1, 1]) {
      pen.beginPath()
      pen.moveTo(sign * 26, -1)
      pen.quadraticCurveTo(sign * 27, -46, 0, -63)
      pen.stroke()
    }
    pen.restore()
  }
  let last = -1
  function draw(time: number, ko: boolean) {
    const frame = Math.floor(time * 16)
    const index = frame * 2 + Number(ko)
    if (index === last) return
    last = index
    pen.fillStyle = fill
    pen.fillRect(0, 0, 640, 340)
    text('SR  /  07', 26, 45, 30, blue)
    text(chapters[chapter].hour, 489, 45, 32)
    for (let i = 0; i < 4; i++) {
      pen.fillStyle = i === 3 && frame % 11 === 1 ? '#34565b' : blue
      pen.fillRect(578 + i * 11, 40 - i * 6, 7, 9 + i * 6)
    }
    pen.fillStyle = '#567074'
    pen.fillRect(24, 66, 592, 2)
    if (portrait) {
      pen.save()
      pen.beginPath()
      pen.arc(126, 161, 84, 0, Math.PI * 2)
      pen.clip()
      pen.drawImage(portrait, 50, 242, 280, 280, 42, 77, 168, 168)
      pen.restore()
    } else umbrella()
    text(bus ? (ko ? '구조 07호' : 'RESCUE 07') : ko ? '아빠' : 'DAD', 235, 164, bus ? 64 : 82)
    text(bus ? (ko ? '교량 남단 대기' : 'HOLD SOUTH') : ko ? '동호역 대피소' : 'DONGHO SOS', 239, 221, 39, blue)
    pen.fillStyle = blue
    for (let j = 0; j < 72; j++) {
      const x = j + frame
      const d = 5 + 30 * Math.sin(x * 0.24) ** 2 * Math.abs(Math.sin(0.63 * x) + 0.59 * Math.cos(x * 0.83))
      pen.fillRect(30 + 8.12 * j, 288 - d * 0.5, 4.8, d)
    }
    pen.fillStyle = '#00000020'
    for (let y = 0; y < 340; y += 4) pen.fillRect(0, y, 640, 1)
    map.needsUpdate = true
  }
  return { lcd, draw }
}

// A copy of the left sleeve keeps its weave, bind pose and glove. Rotate
// its local saddle so the radio face, not the wrist joint, is our pivot.
function sleeve(source: T.Group, rig: T.Group) {
  const mesh = clone(source)
  const joint = (name: string) => mesh.getObjectByName(name) as T.Bone
  joint('Trigger').position.set(0, 0, 4200)
  const axis = new T.Vector3(-0.68, -0.38, 0.77).normalize()
  const up = new T.Vector3(0, 1, 0).projectOnPlane(axis).normalize()
  const right = axis.clone().negate()
  const basis = new T.Matrix4().makeBasis(right, new T.Vector3().crossVectors(up, right), up)
  const wrist = new T.Vector3(-103, -161, -214)
  mesh.quaternion.setFromRotationMatrix(basis).invert()
  mesh.position.copy(wrist).addScaledVector(axis, 111).addScaledVector(up, 70).applyQuaternion(mesh.quaternion).negate()
  const support = joint('Support')
  const bind = support.quaternion.clone()
  const inv = bind.clone().invert()
  const base = support.position.clone()
  const turn = new T.Quaternion()
  const elbow = joint('SleeveL')
  const bend = new T.Quaternion().setFromAxisAngle(up, 0.24)
  const distal = joint('ThumbTipL')
  const knuckle = new T.Vector3(0, 0, 1).applyQuaternion(inv)
  const index = joint('FingerL0')
  const thumb = joint('ThumbL')
  const pinch = new T.Vector3(0, 1, 0).applyQuaternion(inv)
  mesh.traverse((o) => {
    if (o instanceof T.SkinnedMesh) o.frustumCulled = false
  })
  rig.add(mesh)
  return (lift: number) => {
    turn.setFromAxisAngle(axis, -2.49 + 0.28 * lift).premultiply(bend)
    support.position.copy(base).sub(wrist).applyQuaternion(turn).add(wrist)
    support.quaternion.copy(turn).multiply(bind)
    elbow.quaternion.copy(inv).multiply(turn.invert()).multiply(bind)
    for (let j = 1; j < 4; j++) {
      joint('FingerL' + j).quaternion.setFromAxisAngle(knuckle, 0.078 + 0.11 * lift)
      joint('FingerL' + j + 'Tip').quaternion.setFromAxisAngle(knuckle, 0.13 + 0.27 * lift)
    }
    index.quaternion.setFromAxisAngle(knuckle, -0.09 + 0.31 * lift)
    thumb.quaternion.setFromAxisAngle(pinch, 0.08 - 0.38 * lift)
    distal.quaternion.setFromAxisAngle(pinch, -0.18 * lift)
  }
}

export function createReceiver(scene: T.Scene, chapter: Call, sceneColor?: T.IUniform<T.Texture>) {
  const wrist = new T.Group()
  wrist.visible = false
  scene.add(wrist)
  const { lcd, draw } = display(chapter, sceneColor)
  wrist.add(lcd)
  // A cut can be reached on a poor connection. A plain case, sleeve
  // and the same live screen keep the message legible at all times.
  const b = batch()
  const shell = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.52 })
  b.box(0x273335, 0, 0, 6, 141, 82, 24, 7)
  b.box(0x090e12, -3, 0, 16, 111, 62, 8, 4)
  b.box(0xe6612f, -72, 0, 4, 9, 25, 14, 2)
  const backup = b.build(wrist, shell)
  b.bulb(0x343b37, -104, -4, -74, 261, 71, 70)
  b.bulb(0x1b2226, 160, 0, -77, 102, 56, 53)
  const arm = b.build(wrist, shell)
  const ready = model(wrist, 'receiver', (kit) => {
    kit.scale.setScalar(1000)
    wrist.add(kit)
    backup.visible = false
  })
  let gesture: ReturnType<typeof sleeve> | undefined
  function gloves(source: T.Group) {
    gesture = sleeve(source, wrist)
    arm.visible = false
  }
  function update(lift: number, t: number, aspect: number, ko: boolean) {
    wrist.visible = lift > 0
    if (!lift) return
    const close = Math.min(1, aspect / 1.3)
    const swing = Math.sin(lift * Math.PI)
    const breath = Math.sin(t * 2.06)
    wrist.position.set(
      -13 * close - (1 - lift) * 163 + 3 * breath,
      -562 + 575 * lift + 14 * swing + 2.7 * Math.cos(t * 1.4),
      -267 - 142 * (1 - close) - 101 * (1 - lift) + 14 * swing + breath * 2,
    )
    wrist.rotation.set(
      -0.21 - 0.61 * (1 - lift) - 0.028 * breath,
      0.22 + 0.37 * (1 - lift) - 0.02 * Math.cos(t * 1.84),
      0.126 + 0.44 * (1 - lift) + 0.05 * swing + 0.009 * breath,
      'YXZ',
    )
    gesture?.(lift)
    draw(t, ko)
  }
  return {
    gloves,
    update,
    ready,
    stow() {
      wrist.visible = false
    },
  }
}
