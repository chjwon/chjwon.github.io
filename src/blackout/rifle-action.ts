import { createBrass } from './brass'
import * as T from 'three'
import type { GunParts } from './mission'
import { model } from './asset'
import { batch } from './weapon-mesh'
import { accessories } from './weapon-parts'

// All sockets use the receiver's millimetre frame. Magazine, follower and
// charging handle can therefore change meshes even halfway through a reload.
export function rifleAction(
  owner: T.Group,
  body: T.Group,
  magazine: T.Group,
  rounds: T.Mesh,
  handle: T.Mesh,
  metal: T.Material,
  preview?: GunParts,
) {
  const debris = preview ? undefined : createBrass()
  const mag = new T.Group()
  const bolt = new T.Group()
  const feed = new T.Group()
  const cases = new T.Group()
  body.add(mag, bolt)
  mag.add(magazine, feed)
  feed.visible = false
  feed.add(rounds)
  bolt.add(handle)
  const mount = accessories('rifle', body, magazine, metal, preview)
  const floor = new Map<GunParts['magazine'], T.Object3D>()
  let plate = preview?.magazine ?? 'standard'
  const select = () => {
    for (const [key, part] of floor) part.visible = key === plate
  }
  function equip(parts: GunParts) {
    mount(parts)
    if (plate !== parts.magazine) {
      plate = parts.magazine
      select()
    }
  }

  // Spent cases share geometry, but each gets a separate launch position.
  // Ejection is simulated in view space so the next recoil impulse cannot
  // yank an airborne case back towards the receiver.
  const proxies: T.Mesh[] = []
  if (!preview) {
    const spare = batch()
    spare.cylinder(0xd09247, 0, 0, 0, 5, 40)
    spare.cylinder(0xffcf76, 0, 0, 20, 6, 3)
    spare.cylinder(0xb87a3b, 0, 0, -21, 4, 5)
    proxies.push(spare.build(cases, metal))
  }
  const pool = preview ? [] : [cases, cases.clone(), cases.clone()]
  for (const item of pool) {
    if (item !== cases) proxies.push(item.children[0] as T.Mesh)
    item.visible = false
    owner.parent!.add(item)
  }
  const ready = model(owner, 'rifle-action', (root) => {
    function node(id: string) {
      const part = root.getObjectByName('AR08_' + id)
      if (!part) throw Error('Incomplete rifle action: ' + id)
      return part
    }
    const main = node('Magazine')
    const ammo = node('Feed')
    const slide = node('Bolt')
    debris?.install(root)
    const brass = node('Case')
    floor.set('standard', node('Standard'))
    floor.set('extended', node('Extended'))
    floor.set('quick', node('Quick'))
    select()
    mag.add(main, ...floor.values())
    feed.add(ammo)
    bolt.add(slide)
    magazine.visible = handle.visible = rounds.visible = false
    for (const [i, item] of pool.entries()) {
      proxies[i].visible = false
      item.add(i ? brass.clone() : brass)
    }
  })

  const ages = pool.map(() => 1)
  const origins = pool.map(() => new T.Vector3())
  let index = 0
  function eject(shot: boolean, dt: number) {
    if (shot && pool.length) {
      body.updateWorldMatrix(true, false)
      origins[index].set(33, -82, -111).applyMatrix4(body.matrixWorld)
      ages[index] = 0
      index = (index + 1) % pool.length
    }
    for (let i = 0; i < pool.length; i++) {
      const shell = pool[i]
      const t = ages[i]
      shell.visible = t < 0.3
      if (!shell.visible) continue
      const p = origins[i]
      shell.position.set(p.x + (1880 + 153 * i) * t, p.y + t * (1290 - i * 94 - 4905 * t), p.z + (168 + i * 64) * t)
      shell.rotation.set(42 * t, 0.16 + 64 * t, 17 * t + i * 2)
      ages[i] += dt
    }
  }
  function clearCases() {
    index = 0
    ages.fill(1)
    for (const shell of pool) shell.visible = false
  }
  return { mag, rounds: feed, bolt, equip, ready, eject, clearCases, debris }
}
