import * as T from 'three'
import { grips, headFor } from './poseFit.ts'
import { fit } from './cast.ts'
import { dialogueShift } from './dialogueArt.ts'
import type { Species } from '../pair.ts'
import { catalog, starRibbon, has, type Product } from '../shop/wardrobe.ts'
import type { createPaper } from './paper.ts'

// Offsets in visible character heights. The preview and the photographed scene use the same measurements.
const fittedCaps = ['beret', 'beanie', 'straw']
function capSize(id: Species, item: Product) {
  const scale = { bear: 1, raccoon: 1.03, rabbit: 0.84, cat: 0.94 }[id]
  const knit = id === 'cat' || id === 'raccoon' ? 0.68 : 0.628
  const w = (item.id === 'beanie' ? knit : item.id === 'straw' ? 0.83 : 0.574) * scale
  const h =
    w * (item.id === 'straw' ? 0.426 : item.id === 'beanie' ? (item.ratio * 0.628) / knit : item.ratio)
  return { w, h }
}
export function placement(id: Species, item: Product) {
  const f = fit[id],
    rabbit = id === 'rabbit',
    rac = id === 'raccoon',
    cat = id === 'cat'
  const { slot, width, ratio } = item
  let x = 0,
    y = 0,
    w = width
  if (slot === 'hat') {
    if (fittedCaps.includes(item.id)) {
      const { w, h } = capSize(id, item)
      const center = item.id === 'straw' ? 0.095 : 0.069
      return { x: 0, y: f.face + center + h * 0.46, w, h, angle: item.id === 'beret' ? 0.07 : 0 }
    }
    w *= rabbit ? 0.72 : 0.88
    x = rac ? 0.028 : 0
    y = f.crown + (item.id === 'crown' ? 0.038 : -0.028)
  }
  if (slot === 'face') {
    w *= rabbit ? 0.81 : rac ? 1.1 : cat ? 1.04 : 1
    y = f.face
    if (item.id === 'sticker') {
      x = 0.142
      y -= 0.094
    }
  }
  if (slot === 'neck') {
    w *= rabbit ? 0.76 : rac ? 0.84 : 0.92
    y =
      f.neck -
      (item.id === 'scarf' || item.id === 'star-ribbon'
        ? 0.067
        : item.id === 'check'
          ? 0.07
          : item.id === 'bell'
            ? 0.05
            : 0.025)
  }
  if (slot === 'back') {
    if (item.id === 'wings') w *= rabbit ? 0.81 : 1
    else {
      w *= rabbit ? 0.86 : 1
      x = (cat ? 1 : -1) * (f.handX + 0.016)
    }
    y = f.neck * 0.72
  }
  let angle = 0
  if (slot === 'hand') {
    if (item.id === 'balloon') {
      // The end of the string is at y=722 in the 730-unit illustration.
      const string = w * ratio * (722 / 730 - 0.5)
      angle = 0.29
      x = -f.handX - string * Math.sin(angle)
      y = f.handY + string * Math.cos(angle)
    } else {
      x = f.handX + 0.045
      y = f.handY + (item.id === 'tulip' ? 0.09 : 0.014)
    }
  }
  return { x, y, w, h: w * ratio, angle }
}

type Doll = ReturnType<typeof createPaper>
type Art = ReturnType<Doll['update']>['art']

// Resolve against the image actually loaded. While an action loads the idle
// painting stays on screen and keeps its original attachments.
export function fitted(id: Species, item: Product, art: Art) {
  const p = placement(id, item)
  const head = headFor(id, art.pose)
  let { x, y, w, h, angle } = p
  if (head) {
    const [
      cx,
      cy,
      ex,
      ey,
      roll = 0,
      size = 1,
      nx = cx,
      ny = ey - (fit[id].face - fit[id].neck) * 100 * size,
    ] = head
    const f = fit[id]
    const sleep = art.pose === 'sleep'
    const unit = sleep ? 70 : 100
    const hat = item.slot === 'hat'
    const face = item.slot === 'face'
    const neck = item.slot === 'neck'
    if (hat || face || neck || item.slot === 'back') {
      const ax = hat ? cx : face ? ex : nx
      const ay = hat ? cy : face ? ey : ny
      angle =
        ((hat || face ? roll : sleep ? (id === 'bear' || id === 'raccoon' ? -44 : 44) : 0) * Math.PI) / 180
      const dx = p.x * size * 100
      const dy = (p.y - (hat ? f.crown : face ? f.face : f.neck)) * size * 100
      x = (ax + dx * Math.cos(angle) - dy * Math.sin(angle)) / unit
      y = (ay + dx * Math.sin(angle) + dy * Math.cos(angle)) / unit
      w *= (size * 100) / unit
      h *= (size * 100) / unit
      // The far lens foreshortens in the three-quarter and profile paintings.
      if (face && item.id !== 'sticker') {
        const profile = Math.min(1, Math.max(0, (Math.abs(ex - cx) - 6) / 11))
        w *= 1 - 0.32 * profile
        x += ((cx - ex) * profile * 0.14) / unit
      }
      if (hat) {
        if (fittedCaps.includes(item.id) && !sleep) {
          // The painted eyes lower when shy, but the hat stays seated on the same skull.
          const anchor = art.pose.startsWith('dialogue-') ? headFor(id, 'dialogue-neutral')![3] : ey
          y = anchor / unit + (p.y - f.face) * size
          angle += p.angle
          x = cx / unit
        }
        y = Math.max(y, ey / unit + h * 0.49 + 0.025)
      }
      if (sleep && item.slot === 'back') {
        x = (id === 'bear' || id === 'raccoon' ? -1 : 1) * 0.36
        y = 0.4
      }
    } else if (item.slot === 'hand') {
      const grip = grips[id][art.pose]
      if (grip && item.id === 'balloon') {
        x += grip[2] / 100 + f.handX
        y += grip[3] / 100 - f.handY
      } else if (grip) {
        x = grip[0] / 100 + 0.037
        y = grip[1] / 100 + Math.min(p.y - f.handY, 0.5 - grip[1] / 100)
        if (item.id === 'tulip') {
          // Tilt the flower away from the eyes around the paw, not its centre.
          angle = -0.39
          const stem = y - grip[1] / 100
          x -= stem * Math.sin(angle)
          y += stem * (Math.cos(angle) - 1)
        }
      }
    }
  }
  const follow = item.slot === 'hat' || item.slot === 'face' ? 1 : item.slot === 'neck' ? 0.65 : 0
  if (art.delivery && (follow || item.slot === 'back')) {
    const delta = dialogueShift(x, y, fit[id].neck, art.delivery)
    x += delta.x
    y += delta.y
    angle += delta.angle
  }
  return {
    x: art.center + x * art.height + (art.headOffset ?? 0) * follow,
    y: y * art.height + (art.nodOffset ?? 0) * follow,
    w: w * art.height,
    h: h * art.height,
    angle,
  }
}

export function createAccessories(scene: T.Scene, contact: T.Texture) {
  const circle = new T.CircleGeometry(1, 32)
  const geometry = new T.PlaneGeometry()
  const loader = new T.TextureLoader()
  const maps = new Map<string, T.Texture>()
  const failed = new Set<string>()
  function layer(item: Product) {
    let map = maps.get(item.id)
    if (!map) {
      map = loader.load(item.url, undefined, undefined, () => failed.add(item.id))
      map.colorSpace = T.SRGBColorSpace
      maps.set(item.id, map)
    }
    const mesh = new T.Mesh(
      geometry,
      new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, fog: false }),
    )
    mesh.visible = false
    mesh.name = item.id
    const brim =
      item.slot === 'hat'
        ? new T.Mesh(
            geometry,
            new T.MeshBasicMaterial({
              map: contact,
              transparent: true,
              depthWrite: false,
              toneMapped: false,
              fog: false,
              opacity: 0.38,
            }),
          )
        : null
    if (brim) {
      brim.position.y = item.id === 'daisy' ? -0.14 : item.id === 'straw' ? -0.46 : -0.34
      brim.scale.set(item.id === 'straw' ? 0.83 : 1.05, 0.54, 1)
      mesh.add(brim)
    }
    return { mesh, item, map, brim }
  }
  function actor() {
    const mount = new T.Object3D()
    const ground = new T.Group()
    const shadow = new T.Mesh(
      circle,
      new T.MeshBasicMaterial({
        map: contact,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        opacity: 0.54,
      }),
    )
    shadow.rotation.x = -Math.PI / 2
    ground.add(shadow)
    ground.visible = false
    scene.add(ground)
    let parts: ReturnType<typeof layer>[] = []
    function clear() {
      for (const { mesh, brim } of parts) {
        brim?.material.dispose()
        mesh.removeFromParent()
        mesh.material.dispose()
      }
      parts = []
      ground.visible = false
    }
    let mask = 0
    function set(outfit: number) {
      if (mask === outfit) return
      clear()
      mask = outfit
      parts = [...catalog, starRibbon].filter((p) => has(mask, p)).map(layer)
    }
    function animate(
      paper: Doll,
      parent: T.Group,
      id: Species,
      art: Art,
      pose: string,
      side: number,
      x: number,
      z: number,
      tint: number,
      button: HTMLButtonElement,
      hook?: T.Object3D,
    ) {
      if (mount.parent !== parent) parent.add(mount)
      mount.scale.x = art.turnScale

      ground.visible = false
      const visible: string[] = []
      let hat = '',
        resting = ''
      for (const { item, mesh, map, brim } of parts) {
        if (hook && item.slot === 'hat') {
          if (mesh.parent !== hook) hook.add(mesh)
          const fit = placement(id, item)
          mesh.visible = !!map.image
          mesh.position.set(0, 0, 0)
          mesh.rotation.z = side * -0.32
          mesh.scale.set(0.415, (0.415 * fit.h) / fit.w, 1)
          mesh.renderOrder = 5
          hat = item.id
          continue
        }
        const rear = art.pose === 'stroll-back'
        mesh.visible = !!map.image && !(rear && item.slot === 'face')
        if (!mesh.visible) continue
        const hand = item.slot === 'hand'
        const busy =
          hand &&
          (!paper.slots.rightHand.visible ||
            [
              'hold',
              'hug',
              'kiss',
              'gift',
              'wave',
              'inward',
              'raise',
              'dance',
              'talk',
              'stretch',
              'sit',
            ].includes(pose))
        const target = busy ? ground : mount
        if (mesh.parent !== target) target.add(mesh)
        if (busy) {
          // A prop on the ground is independent of the leaning/turning cutout.
          resting = item.id
          const p = placement(id, item)
          const offset = side * (pose === 'sleep' ? 1.19 : 0.96) * Math.SQRT1_2
          ground.visible = true
          ground.position.set(x + offset, 0.055, z - offset)
          ground.rotation.y = paper.root.rotation.y
          ground.scale.y = paper.root.scale.y
          const h = p.h * paper.height,
            w = p.w * paper.height
          shadow.scale.set(w * 0.84, (w * 0.44) / ground.scale.y, 1)
          mesh.position.set(0, h * 0.5, 0)
          mesh.rotation.z = item.id === 'tulip' ? side * 0.26 : 0
          mesh.scale.set(w, h, 1)
        } else {
          visible.push(item.id)
          if (item.slot === 'hat') hat = item.id
          const p = fitted(id, item, art)
          mesh.position.set(p.x, p.y, 0)
          mesh.rotation.z = p.angle
          mesh.scale.set(p.w, p.h, 1)
        }
        mesh.material.color.setHex(tint)
        mesh.renderOrder =
          paper.mesh.renderOrder +
          (item.slot === 'back'
            ? rear
              ? 0.003
              : -0.0004
            : item.slot === 'hat'
              ? 0.004
              : hand
                ? 0.003
                : 0.002)
        if (brim) brim.renderOrder = paper.mesh.renderOrder + 0.0015
      }
      button.dataset.hat = hat
      button.dataset.gear = visible.join(' ')
      button.dataset.resting = resting
      return !!hat
    }
    return {
      animate,
      set,
      clear() {
        clear()
        mount.removeFromParent()
        ground.removeFromParent()
        shadow.material.dispose()
      },
      ready: () => parts.every(({ map, item }) => map.image || failed.has(item.id)),
    }
  }
  return {
    actor,
    dispose() {
      for (const map of maps.values()) map.dispose()
      geometry.dispose()
      circle.dispose()
    },
  }
}
