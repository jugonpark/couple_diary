import { Object3D } from 'three'
import type { Species } from '../pair.ts'

// Normalized by the visible silhouette height, relative to the midpoint of the feet.
// The bear and raccoon share a single sheet during hugs, kisses and conversations.
const coupleHeight = 1.4
export const figureHeights = { bear: coupleHeight, raccoon: coupleHeight, rabbit: coupleHeight, cat: 1.34 }
export const fit = {
  bear: { crown: 0.92, face: 0.68, neck: 0.45, handX: 0.25, handY: 0.265 },
  raccoon: { crown: 0.95, face: 0.645, neck: 0.45, handX: 0.18, handY: 0.265 },
  rabbit: { crown: 0.9, face: 0.65, neck: 0.44, handX: 0.21, handY: 0.25 },
  cat: { crown: 0.92, face: 0.675, neck: 0.46, handX: 0.205, handY: 0.235 },
}
export function createSockets(parent: Object3D) {
  function mount(name: string) {
    const object = new Object3D()
    object.name = name
    parent.add(object)
    return object
  }
  const slots = {
    hat: mount('hat'),
    face: mount('face'),
    neck: mount('neck'),
    back: mount('back'),
    leftHand: mount('leftHand'),
    rightHand: mount('rightHand'),
  }
  function update(id: Species, height: number, side: number, pose: string, joint: boolean) {
    const f = fit[id]
    const hide = joint || pose === 'sleep'
    const busy = hide || ['read', 'gift', 'heart', 'reach', 'clap'].includes(pose)
    const moving = pose === 'walk' || pose === 'run'
    const dx = moving ? 0.065 * side : 0
    slots.hat.position.set((dx + (id === 'raccoon' ? 0.045 * side : 0)) * height, height * f.crown, 0.04)
    slots.face.position.set(dx * height, height * f.face, 0.045)
    slots.neck.position.set(0, height * f.neck, 0.035)
    slots.back.position.set(0, height * f.neck * 0.72, -0.03)
    slots.leftHand.position.set(-side * height * f.handX, height * f.handY, 0.06)
    slots.rightHand.position.set(side * height * f.handX, height * f.handY, 0.06)
    slots.hat.visible = slots.face.visible = slots.neck.visible = slots.back.visible = !hide
    slots.leftHand.visible = slots.rightHand.visible = !busy
  }
  return { slots, update }
}
export function isNewAnimal(id: Species | undefined) {
  return id === 'cat' || id === 'rabbit'
}
// The new atlases use two alternating stride drawings with continuous lift and rotation.
export function spriteKey(id: Species, pose: string) {
  const alias: Record<string, string> = {
    walk2: 'walk0',
    walk3: 'walk1',
    run2: 'run1',
    crouch: 'sit',
    land: 'sit',
    inward: 'wave',
    raise: 'wave',
    laugh: 'clap',
  }
  return id + '-' + (isNewAnimal(id) ? (alias[pose] ?? pose) : pose)
}
