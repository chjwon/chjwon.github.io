import * as T from 'three'
import type { Gun, GunParts } from './mission'
import { createDisplayWeapon } from './weapon'

function release(root: T.Object3D) {
  const materials = new Set<T.Material>()
  const maps = new Set<T.Texture>()
  root.traverse((object) => {
    if (
      !(
        object instanceof T.Mesh ||
        object instanceof T.Sprite ||
        object instanceof T.Line ||
        object instanceof T.Points
      )
    )
      return
    object.geometry.dispose()
    for (const m of Array.isArray(object.material) ? object.material : [object.material]) materials.add(m)
  })
  materials.forEach((mat) => {
    for (const entry of Object.values(mat)) if (entry instanceof T.Texture) maps.add(entry)
    mat.dispose()
  })
  maps.forEach((map) => map.dispose())
}

const sockets = ['optic', 'muzzle', 'magazine'] as const
// A separately mounted inspection camera keeps the live mission and its controls
// isolated. Draw only when the weapon, orientation or viewport changes.
export function createWorkbench(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setClearColor(0, 0)
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(28, 1, 8, 9000)
  const rig = new T.Group()
  scene.add(rig, new T.HemisphereLight(0xe0f3ff, 0x7f7279, 1.5))
  function panel(color: number, intensity: number, x: number, y: number, z: number) {
    const light = new T.DirectionalLight(color, intensity)
    light.position.set(x, y, z)
    scene.add(light)
  }
  panel(0xf4faff, 2.5, -3, 6, 3)
  panel(0xabddff, 3.6, 1, 2, -3)
  panel(0xff8d4a, 2.15, 4, 0.4, -1)
  panel(0xadc7f1, 0.68, -1, -2, 1)
  const position = new T.Vector3()
  const size = new T.Vector3()
  const targets = sockets.map((name) => ({
    name,
    el: canvas.parentElement!.querySelector<HTMLElement>('[data-pin="' + name + '"]'),
  }))
  let model: T.Group | undefined
  let current: Gun | undefined
  let pitch = 0.18,
    yaw = 1.28,
    zoom = 1,
    drag: number | null = null,
    x = 0,
    y = 0
  let width = 0,
    height = 0
  const clamp = T.MathUtils.clamp
  function draw() {
    if (!model || !width || !height) return
    rig.rotation.set(pitch, yaw, -0.056, 'ZXY')
    const visible = Math.max(size.z / (camera.aspect * 0.89), size.y / 0.68)
    camera.position.z = visible / (2 * Math.tan(T.MathUtils.degToRad(camera.fov / 2))) / zoom + size.x * 0.62
    renderer.render(scene, camera)
    for (const { name, el } of targets) {
      const anchor = model.getObjectByName(name)
      if (!el) continue
      const show = anchor && drag === null && Math.abs(Math.sin(yaw)) > 0.52 && Math.abs(pitch) < 0.73
      if (show) {
        anchor.getWorldPosition(position).project(camera)
        el.style.left = clamp(((position.x + 1) * width) / 2, 24, width - 24) + 'px'
        el.style.setProperty('--anchor-y', (1 - position.y) * 50 + '%')
      }
      el.hidden = !show || Math.abs(position.x) > 0.97 || Math.abs(position.y) > 0.95
    }
  }
  function resize() {
    width = canvas.clientWidth
    height = canvas.clientHeight
    if (!width || !height) return
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(3200000 / (width * height))))
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    draw()
  }
  function reset() {
    pitch = 0.18
    yaw = 1.28
    zoom = 1
    draw()
  }
  function change(gun: Gun, parts: GunParts) {
    const next = createDisplayWeapon(gun, parts)
    if (model) {
      rig.remove(model)
      release(model)
    }
    model = next
    const bounds = new T.Box3().setFromObject(model)
    bounds.getSize(size)
    model.position.sub(bounds.getCenter(position))
    rig.add(model)
    if (gun !== current) reset()
    else draw()
    current = gun
  }
  const ac = new AbortController()
  const opts = { signal: ac.signal }
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (drag !== null || e.button !== 0) return
      drag = e.pointerId
      canvas.setPointerCapture(e.pointerId)
      x = e.clientX
      y = e.clientY
    },
    opts,
  )
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerId !== drag) return
      yaw += (e.clientX - x) * 0.011
      pitch = clamp(pitch + (e.clientY - y) * 0.01, -1.3, 1.3)
      x = e.clientX
      y = e.clientY
      draw()
    },
    opts,
  )
  canvas.addEventListener(
    'lostpointercapture',
    (e) => {
      if (e.pointerId === drag) {
        drag = null
        draw()
      }
    },
    opts,
  )
  canvas.addEventListener('dblclick', reset, opts)
  function magnify(delta: number) {
    zoom = clamp(zoom + delta, 0.75, 1.65)
    draw()
  }
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || !e.deltaY) return
      e.preventDefault()
      magnify(-clamp(e.deltaY * 0.001, -0.12, 0.12))
    },
    { ...opts, passive: false },
  )
  canvas.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'ArrowLeft') yaw -= 0.13
      else if (e.key === 'ArrowRight') yaw += 0.13
      else if (e.key === 'ArrowUp') pitch = clamp(pitch - 0.1, -1.3, 1.3)
      else if (e.key === 'ArrowDown') pitch = clamp(pitch + 0.1, -1.3, 1.3)
      else if (e.key === 'Home') reset()
      else return
      e.preventDefault()
      draw()
    },
    opts,
  )
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()
  return {
    change,
    reset,
    magnify,
    dispose() {
      observer.disconnect()
      ac.abort()
      if (model) release(model)
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
