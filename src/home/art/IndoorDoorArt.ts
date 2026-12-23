import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { Room } from '../../shop/interior.ts'
import type { SceneArt } from '../sceneContract.ts'

export function createIndoorDoorArt(room: Room): SceneArt {
  const root = new T.Group()
  root.name = `indoor-door-${room}`

  const geometries: T.BufferGeometry[] = []
  const materials: T.Material[] = []

  const addBox = (
    parent: T.Object3D,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    radius = 0.04,
  ) => {
    const geo = new RoundedBoxGeometry(w, h, d, 2, Math.min(radius, w / 3, h / 3, d / 3))
    const mat = new T.MeshStandardMaterial({ color, roughness: 0.92, metalness: 0 })
    geometries.push(geo)
    materials.push(mat)
    const mesh = new T.Mesh(geo, mat)
    mesh.position.set(x, y, z)
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }

  // Front entrance threshold placed cleanly on the +Z living-room edge (z = 3.25)
  const doorGroup = new T.Group()
  doorGroup.name = 'indoor-door-anchor'
  doorGroup.position.set(0, 0, 3.25)
  root.add(doorGroup)

  // Low wooden threshold sill & warm woven welcome mat inside the door (never occludes characters!)
  addBox(doorGroup, 0, 0.06, 0.02, 1.72, 0.12, 0.24, 0x9b5a3c, 0.03)
  addBox(doorGroup, -0.78, 0.14, 0.02, 0.16, 0.24, 0.22, 0xaf6847, 0.03)
  addBox(doorGroup, 0.78, 0.14, 0.02, 0.16, 0.24, 0.22, 0xaf6847, 0.03)
  addBox(doorGroup, 0, 0.025, -0.34, 1.32, 0.04, 0.62, 0xe8b074, 0.02)
  addBox(doorGroup, 0, 0.048, -0.34, 1.12, 0.015, 0.44, 0xfff1d6, 0.01)

  // Soft sunlit welcome glow on the welcome mat
  const glowGeo = new T.PlaneGeometry(1.24, 0.56)
  const glowMat = new T.MeshBasicMaterial({
    color: 0xfff2c2,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    toneMapped: false,
  })
  geometries.push(glowGeo)
  materials.push(glowMat)
  const glow = new T.Mesh(glowGeo, glowMat)
  glow.rotation.x = -Math.PI / 2
  glow.position.set(0, 0.062, -0.34)
  doorGroup.add(glow)

  // Generous invisible hit collider covering the entrance threshold + mat for crisp tap/click
  const hitGeo = new T.BoxGeometry(1.85, 0.65, 0.95)
  const hitMat = new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  geometries.push(hitGeo)
  materials.push(hitMat)
  const doorAnchor = new T.Mesh(hitGeo, hitMat)
  doorAnchor.name = 'home-door-hit'
  doorAnchor.position.set(0, 0.3, -0.14)
  doorGroup.add(doorAnchor)

  let elapsed = 0
  return {
    root,
    doorAnchor,
    cameraTarget: new T.Vector3(0, 1.72, 0.15),
    update(dt: number) {
      elapsed += dt
      glowMat.opacity = 0.16 + 0.08 * Math.sin(elapsed * 2.2)
    },
    dispose() {
      geometries.forEach((g) => g.dispose())
      materials.forEach((m) => m.dispose())
    },
  }
}
