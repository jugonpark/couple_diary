import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { felt } from '../felt'
import { contactMap } from './lighting'
import { iso } from './island'
import type { Point } from '../pair'
import {
  basketForStage,
  getStageCulinary,
  ingredientById,
  recipeById,
  visibleTableDishes,
  type CampDinnerState,
  type TableDishMemory,
} from '../cooking/campDinner'

export type CampInteractTarget =
  | { kind: 'spot'; spotId: string }
  | { kind: 'basket' }
  | { kind: 'table'; dishId?: string }

export type ScreenPoint = { x: number; y: number }

export type CampScreenAnchor = {
  basket: ScreenPoint
  table: ScreenPoint
  spots: Record<string, ScreenPoint>
}

export function campAnchorsEqual(
  a: CampScreenAnchor | null,
  b: CampScreenAnchor | null,
  stage: number,
): boolean {
  if (a === b) return true
  if (!a || !b) return false
  if (
    Math.abs(a.basket.x - b.basket.x) >= 1 ||
    Math.abs(a.basket.y - b.basket.y) >= 1 ||
    Math.abs(a.table.x - b.table.x) >= 1 ||
    Math.abs(a.table.y - b.table.y) >= 1
  ) {
    return false
  }
  const config = getStageCulinary(stage)
  for (const spot of config.spots) {
    const sa = a.spots[spot.id]
    const sb = b.spots[spot.id]
    if (!sa || !sb) return false
    if (Math.abs(sa.x - sb.x) >= 1 || Math.abs(sa.y - sb.y) >= 1) return false
  }
  return true
}

export function nearestCampTarget(stage: number, p: Point): CampInteractTarget | null {
  const config = getStageCulinary(stage)
  let best: { target: CampInteractTarget; dist: number } | null = null
  const consider = (target: CampInteractTarget, pos: Point, radius: number) => {
    const dist = Math.hypot(p[0] - pos[0], p[1] - pos[1])
    if (dist <= radius && (!best || dist < best.dist)) {
      best = { target, dist }
    }
  }
  consider({ kind: 'basket' }, config.basketPos, 0.96)
  consider({ kind: 'table' }, config.tablePos, 1.08)
  for (const spot of config.spots) {
    consider({ kind: 'spot', spotId: spot.id }, spot.mapPosition, 0.92)
  }
  return best ? (best as { target: CampInteractTarget; dist: number }).target : null
}

const rad = Math.PI / 4

// 6 cozy slots arranged in 2 rows of 3 on top of the table/mat.
const SLOT_OFFSETS: [number, number][] = [
  [-0.5, -0.22],
  [0, -0.22],
  [0.5, -0.22],
  [-0.5, 0.22],
  [0, 0.22],
  [0.5, 0.22],
]

function tintColor(hex: string) {
  const c = new T.Color(hex)
  const hsl = c.getHSL({ h: 0, s: 0, l: 0 }, T.SRGBColorSpace)
  c.setHSL(hsl.h, hsl.s * 0.78, hsl.l + 0.04 * (1 - hsl.l), T.SRGBColorSpace)
  return c
}

export function createCampScene(stage: number) {
  const config = getStageCulinary(stage)
  const group = new T.Group()
  const disposables: { dispose(): void }[] = []

  const track = <G extends { dispose(): void }>(item: G): G => {
    disposables.push(item)
    return item
  }

  const softBox = track(new RoundedBoxGeometry(1, 1, 1, 2, 0.14))
  const sphere = track(new T.SphereGeometry(1, 12, 10))
  const cyl = track(new T.CylinderGeometry(0.92, 1, 1, 14))
  const cone = track(new T.ConeGeometry(1, 1, 10))
  const torus = track(new T.TorusGeometry(1, 0.24, 8, 18))
  const plane = track(new T.PlaneGeometry(2, 2))
  const shadeTex = track(contactMap())
  const shadeMat = track(
    new T.MeshBasicMaterial({
      map: shadeTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.46,
      toneMapped: false,
    }),
  )

  const materials = new Map<string, T.MeshStandardMaterial>()
  function mat(hex: string) {
    let m = materials.get(hex)
    if (!m) {
      m = track(felt(new T.MeshStandardMaterial({ color: tintColor(hex) }), 0.9))
      materials.set(hex, m)
    }
    return m
  }

  function addMesh(
    parent: T.Object3D,
    geo: T.BufferGeometry,
    hex: string,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    ry = 0,
    rx = 0,
    rz = 0,
  ) {
    const m = new T.Mesh(geo, mat(hex))
    m.position.set(x, y, z)
    m.scale.set(sx, sy, sz)
    m.rotation.set(rx, ry, rz, 'YXZ')
    m.castShadow = true
    m.receiveShadow = true
    parent.add(m)
    return m
  }

  function addShadow(parent: T.Object3D, w: number, d = w, y = 0.018) {
    const s = new T.Mesh(plane, shadeMat)
    s.position.set(0, y, 0)
    s.rotation.set(-Math.PI / 2, 0, 0)
    s.scale.set(w, d, 1)
    parent.add(s)
    return s
  }

  const pickables: T.Object3D[] = []
  function tagPickable(obj: T.Object3D, target: CampInteractTarget) {
    obj.userData.campTarget = target
    obj.traverse((child) => {
      if (child instanceof T.Mesh && child.material !== shadeMat) {
        child.userData.campTarget = target
        pickables.push(child)
      }
    })
  }

  // ---------------------------------------------------------------------------
  // 1. Stage-Specific Table / Picnic Mat
  // ---------------------------------------------------------------------------
  const tableRoot = new T.Group()
  const [tx, tz] = iso(...config.tablePos)
  tableRoot.position.set(tx, 0, tz)
  tableRoot.rotation.y = rad
  group.add(tableRoot)

  let dishBaseY = 0.62
  let lanternHalo: T.Mesh | null = null
  let lanternHaloMat: T.MeshBasicMaterial | null = null

  if (config.tableStyle === 'picnic-mat') {
    // Park: pastel checkered picnic mat + low wooden picnic tray
    dishBaseY = 0.27
    addShadow(tableRoot, 1.38, 0.94, 0.014)
    addMesh(tableRoot, softBox, '#fff5e8', 0, 0.032, 0, 1.98, 0.04, 1.28)
    for (let i = -2; i <= 2; i++) {
      for (let j = -1; j <= 1; j++) {
        if ((i + j) % 2 === 0) {
          addMesh(tableRoot, softBox, '#ffbec8', i * 0.36, 0.054, j * 0.36, 0.34, 0.014, 0.34)
        }
      }
    }
    // Low wooden picnic tray
    for (const lx of [-0.66, 0.66]) {
      for (const lz of [-0.32, 0.32]) {
        addMesh(tableRoot, softBox, '#b67848', lx, 0.13, lz, 0.07, 0.16, 0.07)
      }
    }
    addMesh(tableRoot, softBox, '#e8b377', 0, 0.23, 0, 1.68, 0.06, 0.96)
    addMesh(tableRoot, softBox, '#fffaf2', 0, 0.264, 0, 1.48, 0.016, 0.42)
  } else if (config.tableStyle === 'river-table') {
    // Han River: folding camp/picnic table with mint & wood top
    dishBaseY = 0.52
    addShadow(tableRoot, 1.32, 0.85, 0.016)
    for (const lx of [-0.7, 0.7]) {
      addMesh(tableRoot, softBox, '#7b8794', lx, 0.23, 0, 0.06, 0.46, 0.62)
    }
    addMesh(tableRoot, softBox, '#f4d9a6', 0, 0.48, 0, 1.76, 0.07, 0.96)
    addMesh(tableRoot, softBox, '#a8dfca', 0, 0.518, 0, 1.56, 0.02, 0.36)
  } else if (config.tableStyle === 'resort-table') {
    // Resort: white & rattan sunbed side table
    dishBaseY = 0.56
    addShadow(tableRoot, 1.32, 0.85, 0.016)
    for (const lx of [-0.68, 0.68]) {
      for (const lz of [-0.34, 0.34]) {
        addMesh(tableRoot, cyl, '#d7aa74', lx, 0.26, lz, 0.06, 0.52, 0.06)
      }
    }
    addMesh(tableRoot, softBox, '#fffdf9', 0, 0.53, 0, 1.74, 0.07, 0.96)
    addMesh(tableRoot, softBox, '#74d3e8', 0, 0.568, 0, 1.5, 0.02, 0.34)
  } else {
    // Beach Camp (stage 2): wooden camping table + glowing lantern
    dishBaseY = 0.62
    addShadow(tableRoot, 1.32, 0.85, 0.016)
    for (const lx of [-0.72, 0.72]) {
      for (const lz of [-0.36, 0.36]) {
        addMesh(tableRoot, softBox, '#8d5638', lx, 0.27, lz, 0.09, 0.54, 0.09)
      }
      addMesh(tableRoot, softBox, '#9d6241', lx, 0.2, 0, 0.07, 0.07, 0.72)
    }
    for (let i = 0; i < 4; i++) {
      addMesh(
        tableRoot,
        softBox,
        i % 2 === 0 ? '#e6a667' : '#d89455',
        0,
        0.56,
        -0.36 + i * 0.24,
        1.78,
        0.08,
        0.22,
      )
    }
    addMesh(tableRoot, softBox, '#fff5e1', 0, 0.608, 0, 1.54, 0.025, 0.42)
    const lanternGlow = track(
      new T.MeshBasicMaterial({ color: 0xfff0b8, transparent: true, opacity: 0.94 }),
    )
    lanternHaloMat = track(
      new T.MeshBasicMaterial({
        color: 0xffd57e,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    )
    addMesh(tableRoot, cyl, '#4b4e5c', -0.74, 0.64, -0.34, 0.08, 0.05, 0.08)
    const lanternBulb = new T.Mesh(cyl, lanternGlow)
    lanternBulb.position.set(-0.74, 0.74, -0.34)
    lanternBulb.scale.set(0.065, 0.14, 0.065)
    tableRoot.add(lanternBulb)
    lanternHalo = new T.Mesh(sphere, lanternHaloMat)
    lanternHalo.position.set(-0.74, 0.75, -0.34)
    lanternHalo.scale.setScalar(0.22)
    tableRoot.add(lanternHalo)
    addMesh(tableRoot, cone, '#d86c4f', -0.74, 0.85, -0.34, 0.11, 0.09, 0.11)
  }

  tagPickable(tableRoot, { kind: 'table' })

  // Dynamic dish props container on top of the table
  const dishesGroup = new T.Group()
  dishesGroup.position.set(0, dishBaseY, 0)
  tableRoot.add(dishesGroup)

  const dishNodes = new Map<string, { root: T.Group; steam: T.Mesh[]; baseY: number; slot: number }>()

  function buildDishMesh(dish: TableDishMemory) {
    const recipe = recipeById(dish.recipeId)
    const [c1, c2, c3] = recipe?.palette ?? ['#e89c5a', '#f26d5b', '#7cb369']
    const style = recipe?.cookStyle ?? 'platter'
    const node = new T.Group()
    const [ox, oz] = SLOT_OFFSETS[dish.tableSlotIndex % SLOT_OFFSETS.length]
    node.position.set(ox, 0, oz)
    let hasSteam = false

    if (dish.recipeId === 'clam-butter-stew') {
      hasSteam = true
      addMesh(node, cyl, '#556072', 0, 0.09, 0, 0.185, 0.16, 0.185)
      addMesh(node, softBox, '#444d5c', -0.2, 0.13, 0, 0.055, 0.032, 0.065)
      addMesh(node, softBox, '#444d5c', 0.2, 0.13, 0, 0.055, 0.032, 0.065)
      addMesh(node, cyl, '#f8e3a8', 0, 0.174, 0, 0.158, 0.028, 0.158)
      addMesh(node, sphere, '#7fb2c4', -0.055, 0.2, 0.025, 0.052, 0.034, 0.044, 0.3)
      addMesh(node, sphere, '#8ec0d1', 0.055, 0.2, -0.02, 0.052, 0.034, 0.044, -0.4)
      addMesh(node, softBox, '#ffd966', 0.005, 0.195, -0.01, 0.055, 0.026, 0.048)
      addMesh(node, sphere, '#6aa664', -0.01, 0.214, 0.045, 0.026, 0.02, 0.026)
    } else if (dish.recipeId === 'gambas') {
      hasSteam = true
      addMesh(node, cyl, '#444854', 0, 0.04, 0, 0.2, 0.06, 0.2)
      addMesh(node, softBox, '#444854', 0.23, 0.056, 0.02, 0.16, 0.032, 0.042, -0.25)
      addMesh(node, cyl, '#f5c758', 0, 0.072, 0, 0.17, 0.022, 0.17)
      addMesh(node, torus, '#ff7d54', -0.055, 0.092, -0.025, 0.038, 0.038, 0.038, 0, Math.PI / 2, 0.4)
      addMesh(node, torus, '#ff8d63', 0.055, 0.092, 0.03, 0.038, 0.038, 0.038, 0, Math.PI / 2, -0.5)
      addMesh(node, sphere, '#fff6dc', 0.01, 0.092, -0.04, 0.024, 0.018, 0.024)
      addMesh(node, sphere, '#64a35d', -0.01, 0.096, 0.045, 0.022, 0.018, 0.022)
    } else if (dish.recipeId === 'seafood-paella') {
      hasSteam = true
      addMesh(node, cyl, '#4f5460', 0, 0.035, 0, 0.225, 0.05, 0.225)
      addMesh(node, torus, '#d4684b', -0.22, 0.05, 0, 0.038, 0.038, 0.022, Math.PI / 2, 0, 0)
      addMesh(node, torus, '#d4684b', 0.22, 0.05, 0, 0.038, 0.038, 0.022, Math.PI / 2, 0, 0)
      addMesh(node, sphere, '#f2bc49', 0, 0.058, 0, 0.19, 0.042, 0.19)
      addMesh(node, sphere, '#ff7c57', -0.07, 0.096, -0.03, 0.046, 0.03, 0.036)
      addMesh(node, sphere, '#83b5c7', 0.07, 0.096, 0.03, 0.048, 0.032, 0.042)
      addMesh(node, sphere, '#ef5b5b', 0.03, 0.104, -0.06, 0.032, 0.026, 0.032)
      addMesh(node, sphere, '#6ba867', -0.03, 0.102, 0.06, 0.03, 0.024, 0.03)
    } else if (dish.recipeId === 'surf-and-turf-skewer') {
      hasSteam = true
      addMesh(node, softBox, '#d89b62', 0, 0.024, 0, 0.42, 0.04, 0.3)
      addMesh(node, softBox, '#b97b45', 0.23, 0.024, 0, 0.08, 0.034, 0.1)
      for (const zOff of [-0.055, 0.055]) {
        addMesh(node, softBox, '#c89260', 0, 0.076, zOff, 0.36, 0.016, 0.016, 0.12)
        addMesh(node, softBox, '#a8493b', -0.09, 0.082, zOff - 0.01, 0.068, 0.054, 0.054, 0.12)
        addMesh(node, sphere, '#ef5b5b', 0, 0.086, zOff, 0.04, 0.04, 0.04)
        addMesh(node, softBox, '#b85442', 0.09, 0.082, zOff + 0.01, 0.068, 0.054, 0.054, 0.12)
      }
      addMesh(node, cyl, '#76b95c', -0.02, 0.062, 0.11, 0.018, 0.16, 0.018, 0, 0, Math.PI / 2)
    } else if (dish.recipeId === 'herb-sausage-grill') {
      hasSteam = true
      addMesh(node, softBox, '#434854', 0, 0.03, 0, 0.4, 0.048, 0.28)
      addMesh(node, softBox, '#d4634b', -0.04, 0.078, -0.05, 0.22, 0.056, 0.065, 0.18)
      addMesh(node, softBox, '#c85842', 0.03, 0.078, 0.045, 0.22, 0.056, 0.065, -0.14)
      addMesh(node, cone, '#5d9e6b', -0.09, 0.105, 0.06, 0.038, 0.11, 0.038, 0, 0.2, -1.1)
      addMesh(node, sphere, '#f5c758', 0.13, 0.07, -0.05, 0.036, 0.022, 0.036)
    } else if (style === 'sandwich') {
      // Park sandwich plate
      addMesh(node, cyl, '#fffdf8', 0, 0.024, 0, 0.21, 0.034, 0.19)
      addMesh(node, softBox, c1, -0.04, 0.078, 0, 0.14, 0.09, 0.14, 0.25)
      addMesh(node, softBox, c2, -0.04, 0.078, 0, 0.146, 0.035, 0.146, 0.25)
      addMesh(node, softBox, c1, 0.06, 0.078, 0.02, 0.14, 0.09, 0.14, -0.35)
      addMesh(node, sphere, c3, 0.06, 0.095, 0.02, 0.035, 0.025, 0.035)
    } else if (style === 'tart') {
      // Tart / parfait dessert plate
      addMesh(node, cyl, '#fffcf5', 0, 0.024, 0, 0.2, 0.034, 0.2)
      addMesh(node, cyl, c1, 0, 0.066, 0, 0.15, 0.06, 0.15)
      addMesh(node, sphere, c2, -0.04, 0.11, 0.02, 0.048, 0.042, 0.048)
      addMesh(node, sphere, c3, 0.045, 0.11, -0.02, 0.045, 0.04, 0.045)
      addMesh(node, sphere, '#fff9eb', 0, 0.13, 0, 0.036, 0.03, 0.036)
    } else if (style === 'drink') {
      // Tea set / mocktail glass
      addMesh(node, cyl, '#fffaf0', 0, 0.024, 0, 0.2, 0.032, 0.18)
      addMesh(node, cyl, c1, -0.05, 0.11, 0, 0.075, 0.16, 0.075)
      addMesh(node, cyl, c2, 0.07, 0.09, 0.02, 0.068, 0.12, 0.068)
      addMesh(node, sphere, c3, -0.05, 0.195, 0, 0.032, 0.028, 0.032)
    } else if (style === 'ramen') {
      // Han River instant ramen bowl
      hasSteam = true
      addMesh(node, cyl, '#e89d4e', 0, 0.085, 0, 0.19, 0.15, 0.19)
      addMesh(node, cyl, c1, 0, 0.162, 0, 0.165, 0.025, 0.165)
      addMesh(node, sphere, '#fffdf7', -0.03, 0.18, 0, 0.055, 0.022, 0.055)
      addMesh(node, sphere, c2, -0.03, 0.195, 0, 0.03, 0.02, 0.03)
      addMesh(node, sphere, c3, 0.06, 0.182, 0.02, 0.032, 0.02, 0.032)
    } else if (style === 'bento') {
      // Wooden bento / gimbap lunchbox
      addMesh(node, softBox, '#d4955e', 0, 0.055, 0, 0.36, 0.09, 0.26)
      addMesh(node, softBox, '#fff9ee', -0.075, 0.098, 0, 0.15, 0.024, 0.2)
      addMesh(node, softBox, c2, 0.08, 0.098, -0.05, 0.12, 0.03, 0.09)
      addMesh(node, softBox, c3, 0.08, 0.098, 0.055, 0.12, 0.03, 0.09)
      addMesh(node, sphere, c1, -0.075, 0.12, 0, 0.044, 0.028, 0.044)
    } else {
      hasSteam = stage === 1 || stage === 2
      addMesh(node, cyl, '#fffcf2', -0.03, 0.028, 0, 0.2, 0.038, 0.17)
      addMesh(node, sphere, c1, -0.09, 0.068, -0.02, 0.06, 0.044, 0.052)
      addMesh(node, sphere, c2, 0.01, 0.068, 0.02, 0.058, 0.044, 0.052)
      addMesh(node, sphere, c3, -0.04, 0.076, -0.05, 0.042, 0.034, 0.042)
      addMesh(node, cyl, '#f2d9b8', 0.16, 0.048, 0.06, 0.082, 0.07, 0.082)
      addMesh(node, sphere, '#78b864', 0.16, 0.092, 0.06, 0.065, 0.038, 0.065)
    }

    const steam: T.Mesh[] = []
    if (hasSteam) {
      const steamMat = new T.MeshBasicMaterial({
        color: 0xfff9ec,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
      })
      for (let i = 0; i < 3; i++) {
        const puff = new T.Mesh(sphere, steamMat)
        puff.scale.setScalar(0.028)
        puff.position.set((i - 1) * 0.055, 0.2 + i * 0.06, (i % 2 === 0 ? -1 : 1) * 0.02)
        node.add(puff)
        steam.push(puff)
      }
    }

    node.traverse((child) => {
      if (child instanceof T.Mesh) {
        child.userData.campTarget = { kind: 'table', dishId: dish.id } satisfies CampInteractTarget
      }
    })
    dishesGroup.add(node)
    return { root: node, steam, baseY: 0, slot: dish.tableSlotIndex }
  }

  // ---------------------------------------------------------------------------
  // 2. Shared Basket (Stage-themed)
  // ---------------------------------------------------------------------------
  const basketRoot = new T.Group()
  const [bx, bz] = iso(...config.basketPos)
  basketRoot.position.set(bx, 0, bz)
  basketRoot.rotation.y = rad
  group.add(basketRoot)

  addShadow(basketRoot, 0.62, 0.56, 0.016)
  const crateColor = stage === 0 ? '#d89b6a' : stage === 1 ? '#649984' : '#b67449'
  const basketColor = stage === 0 ? '#f0be7d' : stage === 1 ? '#87c5ae' : '#e2a866'
  const rimColor = stage === 0 ? '#d99e5b' : stage === 1 ? '#5f9a85' : '#c98a4a'

  addMesh(basketRoot, softBox, crateColor, 0, 0.12, 0, 0.64, 0.24, 0.56)
  const basketBody = new T.Group()
  basketBody.position.set(0, 0.24, 0)
  basketRoot.add(basketBody)
  addMesh(basketBody, softBox, basketColor, 0, 0.13, 0, 0.54, 0.26, 0.44)
  addMesh(basketBody, softBox, rimColor, 0, 0.24, 0, 0.58, 0.06, 0.48)
  const handle = new T.Mesh(torus, mat(rimColor))
  handle.position.set(0, 0.28, 0)
  handle.scale.set(0.24, 0.22, 0.16)
  handle.rotation.y = Math.PI / 2
  handle.castShadow = true
  basketBody.add(handle)

  const basketFill = new T.Group()
  basketFill.position.set(0, 0.27, 0)
  basketBody.add(basketFill)

  const sparkleMat = track(
    new T.MeshBasicMaterial({ color: 0xffe478, transparent: true, opacity: 0.9, depthWrite: false }),
  )
  const basketSparkles: T.Mesh[] = []
  for (let i = 0; i < 3; i++) {
    const sp = new T.Mesh(sphere, sparkleMat)
    sp.scale.setScalar(0.048)
    sp.visible = false
    basketBody.add(sp)
    basketSparkles.push(sp)
  }

  tagPickable(basketRoot, { kind: 'basket' })

  // ---------------------------------------------------------------------------
  // 3. Four Stage-Specific Ingredient Spots
  // ---------------------------------------------------------------------------
  const spotGroups = new Map<string, T.Group>()
  const spotMarkers: { group: T.Group; beacon: T.Mesh; baseY: number; phase: number }[] = []

  config.spots.forEach((spot, idx) => {
    const root = new T.Group()
    const [sx, sz] = iso(...spot.mapPosition)
    root.position.set(sx, 0, sz)
    root.rotation.y = rad
    group.add(root)
    addShadow(root, 0.56, 0.52, 0.016)

    if (spot.category === 'seafood') {
      addMesh(root, cyl, '#5d9db8', 0, 0.18, 0, 0.26, 0.34, 0.26)
      addMesh(root, cyl, '#88c5dc', 0, 0.35, 0, 0.28, 0.06, 0.28)
      addMesh(root, sphere, '#ff8560', -0.07, 0.4, 0.04, 0.09, 0.06, 0.07)
      addMesh(root, sphere, '#92c5d6', 0.09, 0.39, -0.04, 0.08, 0.06, 0.08)
    } else if (spot.category === 'meat') {
      addMesh(root, softBox, '#e97762', 0, 0.21, 0, 0.62, 0.4, 0.42)
      addMesh(root, softBox, '#fff5e4', 0, 0.43, 0, 0.65, 0.09, 0.45)
      addMesh(root, softBox, '#c55b48', 0, 0.27, 0.22, 0.14, 0.07, 0.04)
    } else if (spot.category === 'veggie') {
      addMesh(root, softBox, '#d9a066', 0, 0.16, 0, 0.58, 0.3, 0.46)
      addMesh(root, sphere, '#ef5b5b', -0.11, 0.34, 0.05, 0.085, 0.075, 0.085)
      addMesh(root, sphere, '#ff736a', 0.04, 0.35, -0.04, 0.08, 0.07, 0.08)
      addMesh(root, cyl, '#6bb356', 0.13, 0.36, 0.06, 0.04, 0.18, 0.04, 0, 0.3, -0.35)
    } else if (spot.category === 'fruit') {
      addMesh(root, softBox, '#e3ae72', 0, 0.16, 0, 0.56, 0.28, 0.44)
      addMesh(root, sphere, '#f25c78', -0.1, 0.34, 0.04, 0.085, 0.08, 0.085)
      addMesh(root, sphere, '#88c964', 0.1, 0.34, -0.03, 0.085, 0.08, 0.085)
      addMesh(root, sphere, '#ffb703', 0, 0.36, -0.08, 0.075, 0.07, 0.075)
    } else if (spot.category === 'bakery') {
      addMesh(root, softBox, '#d7a570', 0, 0.22, 0, 0.48, 0.42, 0.34)
      addMesh(root, softBox, '#fff2db', 0, 0.44, 0, 0.32, 0.14, 0.2)
      addMesh(root, sphere, '#de944b', 0.1, 0.45, 0.04, 0.09, 0.07, 0.07)
    } else if (spot.category === 'drink') {
      addMesh(root, softBox, '#6ab7c9', 0, 0.2, 0, 0.56, 0.38, 0.4)
      addMesh(root, softBox, '#fffaf0', 0, 0.41, 0, 0.59, 0.08, 0.43)
      addMesh(root, cyl, '#e87c66', -0.1, 0.51, 0, 0.055, 0.18, 0.055)
      addMesh(root, cyl, '#6cc98a', 0.1, 0.49, 0.02, 0.05, 0.15, 0.05)
    } else if (spot.category === 'snack') {
      addMesh(root, softBox, '#f4b66c', 0, 0.21, 0, 0.56, 0.4, 0.42)
      addMesh(root, softBox, '#fff8eb', 0, 0.43, 0, 0.5, 0.06, 0.36)
      addMesh(root, cyl, '#e85d3f', 0, 0.5, 0, 0.12, 0.1, 0.12)
    } else {
      addMesh(root, softBox, '#a86a42', 0, 0.16, 0, 0.54, 0.3, 0.42)
      addMesh(root, softBox, '#ffd966', -0.1, 0.35, 0.02, 0.18, 0.1, 0.14)
      addMesh(root, cone, '#5d9e6b', 0.12, 0.41, -0.03, 0.11, 0.22, 0.11)
      addMesh(root, sphere, '#fff9eb', -0.02, 0.35, -0.1, 0.065, 0.065, 0.065)
    }

    const beaconColors: Record<string, number> = {
      seafood: 0x7dd3fc,
      meat: 0xff9e80,
      veggie: 0xa5e67d,
      spice: 0xffe07d,
      fruit: 0xff9eb5,
      bakery: 0xffd599,
      drink: 0x7de2d1,
      snack: 0xffb36b,
    }
    const beacon = new T.Mesh(
      sphere,
      track(
        new T.MeshBasicMaterial({
          color: beaconColors[spot.category] ?? 0xffe07d,
          transparent: true,
          opacity: 0.88,
        }),
      ),
    )
    beacon.position.set(0, 0.72, 0)
    beacon.scale.setScalar(0.06)
    root.add(beacon)

    tagPickable(root, { kind: 'spot', spotId: spot.id })
    spotGroups.set(spot.id, root)
    spotMarkers.push({ group: root, beacon, baseY: 0.72, phase: idx * 1.4 })
  })

  // ---------------------------------------------------------------------------
  // State syncing & Hover highlight
  // ---------------------------------------------------------------------------
  let currentState: CampDinnerState | null = null
  let hovered: CampInteractTarget | null = null

  function updateState(state: CampDinnerState) {
    currentState = state
    const stageBasket = basketForStage(state, stage)

    while (basketFill.children.length) {
      basketFill.remove(basketFill.children[0])
    }
    stageBasket.items.forEach((id, i) => {
      const ing = ingredientById(id)
      if (!ing) return
      const col = i % 3
      const row = Math.floor(i / 3)
      addMesh(
        basketFill,
        sphere,
        ing.accent,
        (col - 1) * 0.13,
        0.04 + row * 0.08,
        (row - 0.5) * 0.1,
        0.082,
        0.072,
        0.082,
      )
    })

    const hasItems = stageBasket.items.length > 0
    basketSparkles.forEach((sp) => (sp.visible = hasItems))

    const visible = visibleTableDishes(state.dishes, stage)
    const nextIds = new Set(visible.map((d) => d.id))
    for (const [id, entry] of dishNodes) {
      if (!nextIds.has(id)) {
        dishesGroup.remove(entry.root)
        entry.steam.forEach((s) => (s.material as T.Material).dispose())
        dishNodes.delete(id)
      }
    }
    for (const dish of visible) {
      const existing = dishNodes.get(dish.id)
      if (!existing) {
        dishNodes.set(dish.id, buildDishMesh(dish))
      } else if (existing.slot !== dish.tableSlotIndex) {
        const [ox, oz] = SLOT_OFFSETS[dish.tableSlotIndex % SLOT_OFFSETS.length]
        existing.root.position.set(ox, 0, oz)
        existing.slot = dish.tableSlotIndex
      }
    }
  }

  function setHover(target: CampInteractTarget | null) {
    hovered = target
  }

  function pick(raycaster: T.Raycaster): CampInteractTarget | null {
    const dishHits = raycaster.intersectObjects(dishesGroup.children, true)
    if (dishHits.length > 0) {
      const t = dishHits[0].object.userData.campTarget as CampInteractTarget | undefined
      if (t) return t
    }
    const hits = raycaster.intersectObjects(pickables, false)
    if (hits.length > 0) {
      const t = hits[0].object.userData.campTarget as CampInteractTarget | undefined
      if (t) return t
    }
    return null
  }

  function animate(t: number) {
    for (const { group: g, beacon, baseY, phase } of spotMarkers) {
      beacon.position.y = baseY + Math.sin(t * 2.6 + phase) * 0.055
      const isHovered = hovered?.kind === 'spot' && spotGroups.get(hovered.spotId) === g
      const targetScale = isHovered ? 1.09 : 1
      g.scale.lerp(new T.Vector3(targetScale, targetScale, targetScale), 0.18)
    }

    const basketHover = hovered?.kind === 'basket'
    const bScale = basketHover ? 1.1 : 1
    basketRoot.scale.lerp(new T.Vector3(bScale, bScale, bScale), 0.18)
    const stageBasket = currentState ? basketForStage(currentState, stage) : null
    if (stageBasket && stageBasket.items.length > 0) {
      const ready = stageBasket.status === 'ready_to_cook'
      basketSparkles.forEach((sp, i) => {
        const angle = t * (ready ? 2.4 : 1.4) + (i * Math.PI * 2) / 3
        sp.position.set(Math.cos(angle) * 0.28, 0.56 + Math.sin(t * 3.4 + i) * 0.07, Math.sin(angle) * 0.22)
        sp.scale.setScalar((ready ? 0.054 : 0.036) * (0.85 + 0.25 * Math.sin(t * 5 + i)))
      })
    }

    if (lanternHalo && lanternHaloMat) {
      const flicker = 0.92 + 0.08 * Math.sin(t * 4.3) + 0.04 * Math.sin(t * 9.7)
      lanternHalo.scale.setScalar(0.22 * flicker)
      lanternHaloMat.opacity = 0.2 + 0.07 * Math.sin(t * 3.1)
    }

    const tableHover = hovered?.kind === 'table'
    const tScale = tableHover ? 1.04 : 1
    tableRoot.scale.lerp(new T.Vector3(tScale, tScale, tScale), 0.16)

    for (const [id, node] of dishNodes) {
      const dishHovered = hovered?.kind === 'table' && hovered.dishId === id
      const ds = dishHovered ? 1.16 : 1
      node.root.scale.lerp(new T.Vector3(ds, ds, ds), 0.2)
      node.steam.forEach((puff, i) => {
        const cycle = (t * 0.52 + i * 0.33) % 1
        puff.position.y = 0.19 + cycle * 0.28
        puff.position.x = (i - 1) * 0.045 + Math.sin(t * 1.8 + i * 2) * 0.022
        puff.scale.setScalar(0.03 * Math.sin(cycle * Math.PI))
        ;(puff.material as T.MeshBasicMaterial).opacity = (1 - cycle) * 0.36
      })
    }
  }

  // Immutable world-space anchor points (never mutated by hover/bobbing animations).
  const fixedTableAnchor = new T.Vector3(tx, dishBaseY + 0.46, tz)
  const fixedBasketAnchor = new T.Vector3(bx, 0.98, bz)
  const fixedSpotAnchors = new Map<string, T.Vector3>()
  for (const spot of config.spots) {
    const [sx, sz] = iso(...spot.mapPosition)
    fixedSpotAnchors.set(spot.id, new T.Vector3(sx, 0.92, sz))
  }

  const proj = new T.Vector3()
  function project(worldPos: T.Vector3, camera: T.Camera, width: number, height: number, yOffset: number): ScreenPoint {
    proj.copy(worldPos).project(camera)
    const rawX = ((proj.x + 1) * width) / 2
    const rawY = yOffset + ((1 - proj.y) * height) / 2
    const padX = Math.min(84, width * 0.14)
    const padTop = 88
    const padBottom = 64
    return {
      x: Math.round(T.MathUtils.clamp(rawX, padX, Math.max(padX, width - padX))),
      y: Math.round(T.MathUtils.clamp(rawY, padTop, Math.max(padTop, height - padBottom))),
    }
  }

  function projectAnchors(camera: T.Camera, width: number, height: number, yOffset: number): CampScreenAnchor {
    const spots: Record<string, ScreenPoint> = {}
    for (const [id, vec] of fixedSpotAnchors) {
      spots[id] = project(vec, camera, width, height, yOffset)
    }
    return {
      basket: project(fixedBasketAnchor, camera, width, height, yOffset),
      table: project(fixedTableAnchor, camera, width, height, yOffset),
      spots,
    }
  }

  function dispose() {
    for (const entry of dishNodes.values()) {
      entry.steam.forEach((s) => (s.material as T.Material).dispose())
    }
    dishNodes.clear()
    for (const item of disposables) item.dispose()
  }

  return {
    stage,
    group,
    updateState,
    setHover,
    pick,
    animate,
    projectAnchors,
    dispose,
  }
}
