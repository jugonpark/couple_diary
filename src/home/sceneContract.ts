import type * as THREE from 'three'
import type { Room } from '../shop/interior.ts'

export type Zone = 'indoor' | 'outdoor'
export type Scope = 'personal' | 'shared' | 'visit'
export type Location = { zone: 'indoor'; room: Room } | { zone: 'outdoor'; room: 'living' }
export type Point = { x: number; z: number }
export type Destination = Location & Point
export type Phase = 'idle' | 'leaving' | 'waiting' | 'entering'

export type NavProps = {
  zone: Zone
  room: Room
  scope: Scope
  busy: boolean
  disabledReason?: string
  onDoor: () => void
  onReturnHome: () => void
}

export type SceneArt = {
  root: THREE.Group
  doorAnchor: THREE.Object3D
  cameraTarget: THREE.Vector3
  update: (dt: number) => void
  dispose: () => void
}

export type ScenePort = {
  scene: THREE.Scene
  camera: THREE.OrthographicCamera
  hits: () => readonly THREE.Object3D[]
  canStand: (point: Point) => boolean
  activate: (at: Destination) => void
  deactivate: () => void
  resize: (width: number, height: number) => void
  dispose: () => void
}
