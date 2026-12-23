import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { canWalk } from './homeZone.ts'
import { createIndoorDoorArt } from './art/IndoorDoorArt.ts'
import type { Destination, Point, SceneArt, ScenePort } from './sceneContract.ts'
import type { Room } from '../shop/interior.ts'

export type IndoorSceneBundle = ScenePort & {
  doorArt: SceneArt
  light: T.DirectionalLight
  sky: T.HemisphereLight
  setRoom: (room: Room, expanded?: boolean) => void
  setHitTargets: (targets: readonly T.Object3D[]) => void
  sideDoorHits: () => T.Object3D[]
  trackCamera: (targetX: number, dt: number) => void
}

function buildSideDoor(side: -1 | 1) {
  const group = new T.Group()
  group.name = side < 0 ? 'indoor-side-door-left' : 'indoor-side-door-right'
  group.position.set(side * 8.36, 0, -0.28)
  const geos: T.BufferGeometry[] = []
  const mats: T.Material[] = []
  const make = (w: number, h: number, d: number, color: number, x: number, y: number, z: number) => {
    const g = new RoundedBoxGeometry(w, h, d, 2, 0.03)
    const m = new T.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0 })
    geos.push(g)
    mats.push(m)
    const mesh = new T.Mesh(g, m)
    mesh.position.set(x, y, z)
    mesh.castShadow = true
    mesh.receiveShadow = true
    group.add(mesh)
    return mesh
  }
  // Wooden door frame & recessed panel on the side wall
  make(0.18, 2.18, 1.38, 0x9b5a3c, 0, 1.09, 0)
  make(0.12, 1.98, 1.14, 0xd48c5c, -side * 0.05, 1.02, 0)
  // Upper transom window pane
  const paneGeo = new T.BoxGeometry(0.06, 0.38, 0.78)
  const paneMat = new T.MeshBasicMaterial({ color: 0xffefc2 })
  geos.push(paneGeo)
  mats.push(paneMat)
  const pane = new T.Mesh(paneGeo, paneMat)
  pane.position.set(-side * 0.1, 1.62, 0)
  group.add(pane)
  // Brass doorknob
  const knobGeo = new T.SphereGeometry(0.065, 10, 10)
  const knobMat = new T.MeshStandardMaterial({ color: 0xffcf64, roughness: 0.4, metalness: 0.35 })
  geos.push(knobGeo)
  mats.push(knobMat)
  const knob = new T.Mesh(knobGeo, knobMat)
  knob.position.set(-side * 0.14, 0.96, 0.32)
  group.add(knob)
  // Small woven floor runner right inside the side door
  make(0.68, 0.04, 1.18, 0xebba84, -side * 0.42, 0.025, 0)
  make(0.52, 0.015, 0.98, 0xfff1d6, -side * 0.42, 0.048, 0)
  // Clickable hit collider
  const hitGeo = new T.BoxGeometry(0.88, 2.25, 1.48)
  const hitMat = new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  geos.push(hitGeo)
  mats.push(hitMat)
  const hit = new T.Mesh(hitGeo, hitMat)
  hit.name = side < 0 ? 'side-door-hit-left' : 'side-door-hit-right'
  hit.position.set(-side * 0.25, 1.1, 0)
  group.add(hit)
  return {
    group,
    hit,
    dispose() {
      geos.forEach((g) => g.dispose())
      mats.forEach((m) => m.dispose())
    },
  }
}

export function createIndoorScene(): IndoorSceneBundle {
  const scene = new T.Scene()
  scene.name = 'home-indoor-scene'

  const camera = new T.OrthographicCamera(-5.6, 5.6, 3.85, -3.85, 0.1, 75)
  camera.position.set(0, 14, 20)
  camera.lookAt(0, 1.72, 0.15)

  const light = new T.DirectionalLight(0xffebd0, 1.95)
  light.position.set(5, 11.5, 6.5)
  light.castShadow = true
  Object.assign(light.shadow.camera, { left: -10.5, right: 10.5, top: 8, bottom: -8 })
  light.shadow.mapSize.set(1024, 1024)
  light.shadow.normalBias = 0.025
  const sky = new T.HemisphereLight(0xfff7ea, 0xffdbd1, 2)
  scene.add(light, sky)

  const doorArt = createIndoorDoorArt('living')
  scene.add(doorArt.root)

  const leftDoor = buildSideDoor(-1)
  const rightDoor = buildSideDoor(1)
  leftDoor.group.visible = false
  rightDoor.group.visible = false
  scene.add(leftDoor.group, rightDoor.group)

  let currentRoom: Room = 'living'
  let isExpanded = false
  let dynamicTargets: readonly T.Object3D[] = []
  let camX = 0
  const roomHalfW = 8.45

  const syncDoors = () => {
    doorArt.root.visible = currentRoom === 'living'
    if (!isExpanded) {
      leftDoor.group.visible = false
      rightDoor.group.visible = false
      leftDoor.hit.userData.targetRoom = undefined
      rightDoor.hit.userData.targetRoom = undefined
      return
    }
    const leftTarget: Room | undefined =
      currentRoom === 'living' ? 'bedroom' : currentRoom === 'kitchen' ? 'living' : undefined
    const rightTarget: Room | undefined =
      currentRoom === 'living' ? 'kitchen' : currentRoom === 'bedroom' ? 'living' : undefined
    leftDoor.group.visible = !!leftTarget
    rightDoor.group.visible = !!rightTarget
    leftDoor.hit.userData.targetRoom = leftTarget
    rightDoor.hit.userData.targetRoom = rightTarget
  }

  const clampCamX = (x: number) => {
    const viewHalfW = Math.max(0.5, (camera.right - camera.left) * 0.5)
    const maxPan = Math.max(0, roomHalfW - viewHalfW)
    return T.MathUtils.clamp(x, -maxPan, maxPan)
  }

  const applyCamera = () => {
    camera.position.set(camX, 14, 20)
    camera.lookAt(camX, doorArt.cameraTarget.y, doorArt.cameraTarget.z)
    camera.updateMatrixWorld()
  }

  return {
    scene,
    camera,
    doorArt,
    light,
    sky,
    setRoom(room: Room, expanded = isExpanded) {
      currentRoom = room
      isExpanded = expanded
      syncDoors()
    },
    setHitTargets(targets: readonly T.Object3D[]) {
      dynamicTargets = targets
    },
    sideDoorHits() {
      const list: T.Object3D[] = []
      if (leftDoor.group.visible) list.push(leftDoor.hit)
      if (rightDoor.group.visible) list.push(rightDoor.hit)
      return list
    },
    hits() {
      const list: T.Object3D[] = []
      if (doorArt.root.visible) list.push(doorArt.doorAnchor)
      if (leftDoor.group.visible) list.push(leftDoor.hit)
      if (rightDoor.group.visible) list.push(rightDoor.hit)
      return [...list, ...dynamicTargets]
    },
    canStand(point: Point) {
      return canWalk('indoor', currentRoom, point, isExpanded)
    },
    activate(at: Destination) {
      currentRoom = at.room
      syncDoors()
      // Snap indoor camera immediately — zero interpolation across zone transitions.
      camX = clampCamX(at.x)
      applyCamera()
    },
    trackCamera(targetX: number, dt: number) {
      const dest = clampCamX(targetX)
      camX = T.MathUtils.damp(camX, dest, 6.5, dt)
      applyCamera()
    },
    deactivate() {
      // Scene is no longer rendered or raycast while inactive.
    },
    resize(width: number, height: number) {
      if (!width || !height) return
      const compact = width <= 900 && !(width > height && height <= 550)
      const half = compact ? Math.min(7.8, (3.6 * height) / width) : 3.55
      camera.left = (-half * width) / height
      camera.right = (half * width) / height
      camera.top = half
      camera.bottom = -half
      camera.updateProjectionMatrix()
      camX = clampCamX(camX)
      applyCamera()
    },
    dispose() {
      doorArt.dispose()
      leftDoor.dispose()
      rightDoor.dispose()
      light.shadow.dispose()
    },
  }
}
