import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { SceneArt } from '../sceneContract.ts'

export function createExteriorArt(): SceneArt {
  const root = new T.Group()
  root.name = 'cottage-exterior'

  const geometries: T.BufferGeometry[] = []
  const materials: T.Material[] = []
  const windowPanes: T.MeshStandardMaterial[] = []
  let lanternMat: T.MeshBasicMaterial | null = null

  const addBox = (
    parent: T.Object3D,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    radius = 0.06,
  ) => {
    const geo = new RoundedBoxGeometry(w, h, d, 2, Math.min(radius, w / 3, h / 3, d / 3))
    const mat = new T.MeshStandardMaterial({ color, roughness: 0.94, metalness: 0 })
    geometries.push(geo)
    materials.push(mat)
    const mesh = new T.Mesh(geo, mat)
    mesh.position.set(x, y, z)
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }

  // Solid, 100% opaque storybook cottage standing behind z = 3.25 (never exposes indoor cutaway or interior furniture!).
  // Leaves central walkway (|x| <= 0.68, z >= 3.5) and initial mailbox (1.69, 4.57) completely clear.
  const cottage = new T.Group()
  cottage.position.set(0, -0.18, 0.55)
  root.add(cottage)

  // Stone foundation plinth
  addBox(cottage, 0, 0.24, 0, 8.6, 0.52, 5.2, 0xc7beb2, 0.08)

  // Main warm cream cottage walls (opaque solid box)
  addBox(cottage, 0, 1.92, 0, 8.2, 3.05, 4.8, 0xfff0d8, 0.1)

  // Decorative timber corner beams & horizontal fascia trim
  for (const sx of [-4.02, 4.02]) {
    for (const sz of [-2.32, 2.32]) {
      addBox(cottage, sx, 1.92, sz, 0.24, 3.05, 0.24, 0xaf6847, 0.04)
    }
  }
  addBox(cottage, 0, 3.38, 0, 8.45, 0.2, 5.02, 0xaf6847, 0.04)

  // Pitched terracotta-peach storybook roof (two solid sloped halves + gable wall + ridge beam)
  const gableGeo = new T.ConeGeometry(3.75, 2.15, 4)
  gableGeo.rotateY(Math.PI / 4)
  const gableMat = new T.MeshStandardMaterial({ color: 0xffe8cb, roughness: 0.94, metalness: 0 })
  geometries.push(gableGeo)
  materials.push(gableMat)
  const roofBody = new T.Mesh(gableGeo, gableMat)
  roofBody.scale.set(1.55, 1, 0.9)
  roofBody.position.set(0, 4.42, 0)
  roofBody.castShadow = true
  roofBody.receiveShadow = true
  cottage.add(roofBody)

  const roofColor = 0xd97360
  const roofTrim = 0xc25d4c
  for (const side of [-1, 1]) {
    const slope = addBox(cottage, 0, 4.46, side * 1.48, 9.2, 0.28, 3.55, roofColor, 0.08)
    slope.rotation.x = side * 0.54
  }
  addBox(cottage, 0, 5.38, 0, 9.3, 0.28, 0.42, roofTrim, 0.08)

  // Brick chimney on the right roof slope
  addBox(cottage, 2.65, 5.15, -0.75, 0.92, 1.75, 0.92, 0xc86e58, 0.06)
  addBox(cottage, 2.65, 6.06, -0.75, 1.12, 0.22, 1.12, 0xa85644, 0.05)

  // Front entrance porch awning, wooden steps, and CLOSED storybook door at world z ≈ 3.25
  const porchZ = 2.48
  addBox(cottage, 0, 0.14, porchZ + 0.36, 2.15, 0.26, 0.95, 0xc9b8a3, 0.05)
  addBox(cottage, 0, 0.26, porchZ + 0.14, 1.9, 0.14, 0.62, 0xb87650, 0.04)

  // Porch canopy roof & support posts
  const awning = addBox(cottage, 0, 2.74, porchZ + 0.44, 2.45, 0.18, 1.18, roofTrim, 0.05)
  awning.rotation.x = 0.24
  for (const sx of [-0.95, 0.95]) {
    addBox(cottage, sx, 1.45, porchZ + 0.72, 0.14, 2.42, 0.14, 0xaf6847, 0.03)
  }

  // Closed entrance door frame & paneled door leaf
  addBox(cottage, 0, 1.42, porchZ - 0.02, 1.48, 2.22, 0.18, 0x9b5a3c, 0.04)
  addBox(cottage, 0, 1.4, porchZ + 0.05, 1.24, 2.04, 0.12, 0xd9935a, 0.04)
  addBox(cottage, 0, 1.88, porchZ + 0.12, 0.82, 0.68, 0.05, 0xc47b45, 0.03)
  addBox(cottage, 0, 0.94, porchZ + 0.12, 0.82, 0.72, 0.05, 0xc47b45, 0.03)

  // Small opaque round porthole glass on the door + brass knob
  const portGeo = new T.CylinderGeometry(0.2, 0.2, 0.06, 16)
  portGeo.rotateX(Math.PI / 2)
  const portMat = new T.MeshStandardMaterial({ color: 0xffe4a8, emissive: 0x4a3418, roughness: 0.5 })
  geometries.push(portGeo)
  materials.push(portMat)
  windowPanes.push(portMat)
  const port = new T.Mesh(portGeo, portMat)
  port.position.set(0, 1.88, porchZ + 0.14)
  cottage.add(port)

  const knobGeo = new T.SphereGeometry(0.068, 12, 10)
  const knobMat = new T.MeshStandardMaterial({ color: 0xf6ca62, roughness: 0.4, metalness: 0.25 })
  geometries.push(knobGeo)
  materials.push(knobMat)
  const knob = new T.Mesh(knobGeo, knobMat)
  knob.position.set(0.42, 1.34, porchZ + 0.16)
  cottage.add(knob)

  // Warm porch lantern beside the door
  addBox(cottage, -0.84, 2.08, porchZ + 0.12, 0.2, 0.28, 0.2, 0x6f4a3c, 0.03)
  const lampGeo = new T.BoxGeometry(0.14, 0.18, 0.14)
  lanternMat = new T.MeshBasicMaterial({ color: 0xffe8a8, toneMapped: false })
  geometries.push(lampGeo)
  materials.push(lanternMat)
  const lamp = new T.Mesh(lampGeo, lanternMat)
  lamp.position.set(-0.84, 2.06, porchZ + 0.15)
  cottage.add(lamp)

  // Two opaque storybook front windows with wooden shutters and flower boxes
  for (const sx of [-2.48, 2.48]) {
    addBox(cottage, sx, 1.85, porchZ - 0.02, 1.56, 1.24, 0.16, 0xaf6847, 0.04)
    const paneGeo = new T.BoxGeometry(1.32, 1.0, 0.08)
    const paneMat = new T.MeshStandardMaterial({
      color: 0xaad8f0,
      emissive: 0x223848,
      roughness: 0.45,
      metalness: 0.05,
    })
    geometries.push(paneGeo)
    materials.push(paneMat)
    windowPanes.push(paneMat)
    const pane = new T.Mesh(paneGeo, paneMat)
    pane.position.set(sx, 1.85, porchZ + 0.04)
    cottage.add(pane)
    // Mullion crossbars
    addBox(cottage, sx, 1.85, porchZ + 0.08, 0.08, 1.02, 0.06, 0xfff1d6, 0.02)
    addBox(cottage, sx, 1.85, porchZ + 0.08, 1.34, 0.08, 0.06, 0xfff1d6, 0.02)
    // Shutters
    addBox(cottage, sx - 0.9, 1.85, porchZ + 0.04, 0.28, 1.22, 0.09, 0x80ab79, 0.03)
    addBox(cottage, sx + 0.9, 1.85, porchZ + 0.04, 0.28, 1.22, 0.09, 0x80ab79, 0.03)
    // Window flower box
    addBox(cottage, sx, 1.16, porchZ + 0.16, 1.48, 0.26, 0.34, 0xc97b56, 0.04)
    for (const fx of [-0.42, 0, 0.42]) {
      const leafGeo = new T.SphereGeometry(0.16, 10, 8)
      const leafMat = new T.MeshStandardMaterial({ color: 0x6ea66c, roughness: 0.95 })
      geometries.push(leafGeo)
      materials.push(leafMat)
      const bush = new T.Mesh(leafGeo, leafMat)
      bush.position.set(sx + fx, 1.34, porchZ + 0.2)
      cottage.add(bush)
      const bloomGeo = new T.SphereGeometry(0.08, 8, 8)
      const bloomMat = new T.MeshStandardMaterial({
        color: fx === 0 ? 0xffdc78 : 0xf498a8,
        roughness: 0.9,
      })
      geometries.push(bloomGeo)
      materials.push(bloomMat)
      const bloom = new T.Mesh(bloomGeo, bloomMat)
      bloom.position.set(sx + fx, 1.44, porchZ + 0.26)
      cottage.add(bloom)
    }
  }

  // Generous invisible hit collider covering the front door & porch steps for crisp tap/click
  const hitGeo = new T.BoxGeometry(1.95, 2.45, 1.25)
  const hitMat = new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  geometries.push(hitGeo)
  materials.push(hitMat)
  const doorAnchor = new T.Mesh(hitGeo, hitMat)
  doorAnchor.name = 'home-door-hit'
  doorAnchor.position.set(0, 1.32, porchZ + 0.36)
  cottage.add(doorAnchor)

  let elapsed = 0
  return {
    root,
    doorAnchor,
    cameraTarget: new T.Vector3(0, 1.15, 6.2),
    update(dt: number) {
      elapsed += dt
      if (lanternMat) {
        const pulse = 0.94 + 0.06 * Math.sin(elapsed * 2.4)
        lanternMat.color.setRGB(pulse, 0.91 * pulse, 0.66 * pulse)
      }
      // Subtle warm reflection tint on window panes (always opaque!)
      for (const pane of windowPanes) {
        pane.emissiveIntensity = 0.45 + 0.08 * Math.sin(elapsed * 1.6)
      }
    },
    dispose() {
      geometries.forEach((g) => g.dispose())
      materials.forEach((m) => m.dispose())
    },
  }
}
