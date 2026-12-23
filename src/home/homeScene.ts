import { byId } from '../travel/wildlife'
import { footfalls } from '../characters/footfall'
import { ceilingLamp } from './skyLamp'
import { shelfX, type Recall } from './display'
import { cottageLight } from './cottageLight'
import { createIndoorScene } from './indoorScene'
import { createOutdoorScene } from './outdoorScene'
import { mergeStaticMeshes } from './mergeStatic'
import { canWalk, decodeStep } from './homeZone'
import type { Point, Zone } from './sceneContract'
import { createEncounter } from '../encounterScene'
import { idleTogether } from '../characters/idleTogether'
import { sampleWalk } from '../characters/handWalk'
import type { Encounter } from '../characters/affection'
import { makeBedding, pillowX } from './bedtime'
import { figureHeights, isNewAnimal } from '../characters/cast'
import { yardPoint, yardStop, initialYard, sanitizeIslandTier } from './yard'
import * as T from 'three'
import { dishImage } from '../cooking/campDinnerArt'
import { cottageTextures } from './cottageTextures'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { pieces, type Activity, type Piece, type Home } from './home'
import { walkTo } from './houseWalk'
import { product, catalog, positions, size, type Item, type Room, type Spot } from '../shop/interior'
import { createPaper, poseLibrary, storyBook } from '../characters/paper'
import { createAccessories } from '../characters/accessories'
import { contactMap } from '../travel/lighting'
import type { Profiles } from '../pair'
import type { Period } from '../day'
import type { Outfits } from '../shop/wardrobe'

type View = {
  moods: import('../feelings').Mood[]
  idleAllowed: boolean
  projection?: string
  season: import('../garden/gardenLife').Season
  memories: number
  frames: (import('../pair').Entry | undefined)[]
  shelf: (string | null)[]
  recall: Recall[]
  rememberLine: (speaker: number, line: string) => void
  delivery?: import('./doorstep').Delivery
  found: (id: string) => void
  bottle?: import('../spaces').Bottle
  moveHands: (point: [number, number]) => void
  encounter?: Encounter
  clockOffset: number
  zone: Zone
  outside: boolean
  onDoor?: (source: 'mesh' | 'button') => void
  onRoomDoor?: (next: Room) => void
  visibleRoles?: [boolean, boolean]
  actorAnchors?: [Point | null, Point | null]
  bubble: { current: HTMLDivElement | null }
  touch?: (i: number, pet?: boolean) => void
  speaker: number | null
  shopping: boolean
  preview: (images: Record<string, string>) => void
  role: 0 | 1
  home: Home
  where: (Exclude<Activity, 'auto'> | null)[]
  arrived: (state: string) => void
  room: Room
  editing: boolean
  draft: Spot | null
  invalid: boolean
  move: (x: number, z: number) => void
  walk: (x: number, z: number) => void
  select: (item: Item) => void
  selected: Piece | null
  outfits: Outfits
  period: Period
  choose: (p: Piece) => void
}
export function buildHouse(
  canvas: HTMLCanvasElement,
  profiles: Profiles,
  buttons: HTMLButtonElement[],
  read: () => View,
) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true })
  renderer.outputColorSpace = T.SRGBColorSpace
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  renderer.setPixelRatio(Math.min(1.5, devicePixelRatio))
  const textiles = cottageTextures()
  const indoor = createIndoorScene()
  const outdoor = createOutdoorScene(textiles.wash)
  const scene = indoor.scene,
    cam = indoor.camera,
    light = indoor.light,
    sky = indoor.sky
  const projector = ceilingLamp(scene, canvas)
  const steps = footfalls(scene)
  const tide = outdoor.tide
  const contact = contactMap(),
    poses = poseLibrary(),
    book = storyBook(),
    wear = createAccessories(scene, contact)
  let activeZone: Zone = read().zone
  let activeScene: T.Scene = activeZone === 'outdoor' ? outdoor.scene : indoor.scene
  let activeCam: T.OrthographicCamera = activeZone === 'outdoor' ? outdoor.camera : indoor.camera
  const wood = 0xaf6847,
    honey = 0xe5a36b,
    milk = 0xfff1d6,
    rose = 0xee8f87,
    green = 0x80ab79
  const boards = [0xf0bb84, 0xeab07a, 0xeeb580]
  const timber = new Set([wood, honey, ...boards])
  const mats = new Map<number, T.MeshStandardMaterial>()
  function mat(color: number) {
    let m = mats.get(color)
    if (!m) {
      const map = timber.has(color)
        ? textiles.wood
        : [0xed9790, 0xf6b49f, 0x95bada].includes(color)
          ? textiles.felt
          : textiles.wash
      m = new T.MeshStandardMaterial({ color, map, roughness: 1, metalness: 0 })
      mats.set(color, m)
    }
    return m
  }
  const gingham = new T.MeshStandardMaterial({ color: milk, map: textiles.check, roughness: 1 })
  const fabric = mat(0xed9790),
    wall = new T.MeshStandardMaterial({ color: 0xffdbc0, map: textiles.wall, roughness: 1 }),
    trim = mat(0xf6b49f)
  function mesh(
    g: T.Object3D,
    geo: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
    c: number | T.Material,
  ) {
    const m = new T.Mesh(geo, typeof c === 'number' ? mat(c) : c)
    m.position.set(x, y, z)
    m.castShadow = true
    m.receiveShadow = true
    g.add(m)
    return m
  }
  function box(
    g: T.Object3D,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number | T.Material,
    r = 0.05,
  ) {
    // Round thin tabletops in plan without altering the placement or seat height.
    const height = r > 0.13 ? Math.max(h, r * 2) : h
    const geo = new RoundedBoxGeometry(w, height, d, r > 0.15 ? 4 : 2, r)
    if (height !== h) geo.scale(1, h / height, 1)
    const material = typeof c === 'number' ? mat(c) : c
    // Keep weave and grain in local units when furniture rotates.
    if (material instanceof T.MeshStandardMaterial && material.map) {
      const uv = geo.attributes.uv
      const span = material === gingham ? 1.42 : material.map === textiles.wood ? 3.25 : 2
      for (const face of geo.groups) {
        const axis = Math.floor((face.materialIndex ?? 0) / 2)
        const across = axis === 0 ? d : w,
          down = axis === 1 ? d : h
        for (let i = face.start; i < face.start + face.count; i++) {
          const u = (uv.getX(i) * across) / span
          const v = (uv.getY(i) * down) / span
          if (material.map === textiles.wood && down > across) uv.setXY(i, v, u + x * 0.31)
          else uv.setXY(i, u, v + z * 0.36)
        }
      }
    }
    return mesh(g, geo, x, y, z, material)
  }
  function dot(
    g: T.Object3D,
    x: number,
    y: number,
    z: number,
    r: number,
    c: number | T.Material,
    h = r,
    d = r,
  ) {
    const m = mesh(g, new T.SphereGeometry(1, 16, 12), x, y, z, c)
    m.scale.set(r, h, d)
    return m
  }
  function pot(g: T.Object3D, x: number, y: number, z: number, r: number, c: number) {
    return mesh(g, new T.CylinderGeometry(r, r * 0.75, r * 1.3, 20), x, y + r * 0.65, z, c)
  }
  function shade(g: T.Object3D, x: number, y: number, z: number, w: number, d: number) {
    const m = mesh(
      g,
      new T.CircleGeometry(1, 32),
      x,
      y,
      z,
      new T.MeshBasicMaterial({ map: contact, transparent: true, depthWrite: false, opacity: 0.65 }),
    )
    m.rotation.x = -Math.PI / 2
    m.scale.set(w, d, 1)
    m.castShadow = false
    return m
  }
  const petals = new T.MeshStandardMaterial({ roughness: 0.94 })
  const accents = new T.MeshStandardMaterial({ roughness: 0.94 })
  const palette = {
    봄: [0xff94ad, 0xffdfac],
    여름: [0x80c9ef, 0xffda57],
    가을: [0xea7748, 0xffbd52],
    겨울: [0xc64860, 0xfff6e7],
  }
  // Matched blossoms along the front rails grow with the album and travel collection.
  const blooms = [petals, accents, mat(0xffbf50)].map((material, layer) => {
    const center = layer === 2
    const flowers = new T.InstancedMesh(
      new T.SphereGeometry(center ? 0.09 : 0.105, 10, 8),
      material,
      center ? 10 : 25,
    )
    const matrix = new T.Matrix4()
    for (let i = 0; i < flowers.count; i++) {
      const side = center ? i % 2 : layer
      const step = Math.floor(i / (center ? 2 : 5))
      const a = (i * 2 * Math.PI) / 5
      const offset = center ? 0 : 0.12
      flowers.setMatrixAt(
        i,
        matrix.makeTranslation(
          (side ? 8.5 : -8.5) + Math.sin(a) * offset,
          1.06 + Math.cos(a) * offset,
          2.75 - step * 0.59 + (center ? 0.09 : 0),
        ),
      )
    }
    flowers.computeBoundingSphere()
    scene.add(flowers)
    return flowers
  })
  function plant(g: T.Object3D, x: number, y: number, z: number, r: number) {
    pot(g, x, y, z, r, milk)
    for (let j = 0; j < 7; j++) {
      const a = j * 2.4
      const m = dot(
        g,
        x + Math.sin(a) * r * 0.7,
        y + r * (1.8 + j * 0.08),
        z + Math.cos(a) * r * 0.65,
        r * 0.48,
        j % 2 ? green : 0x58926c,
        r * 1.18,
        r * 0.38,
      )
      m.rotation.z = -Math.sin(a) * 0.88
    }
    dot(g, x, y + r * 1.29, z, r * 1.05, 0xdfa36f, r * 0.13)
    for (let j = -1; j <= 1; j++) {
      const cx = x + j * r * 0.79,
        cy = y + r * (3.14 - Math.abs(j) * 0.47),
        cz = z + r * 0.69
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3
        dot(
          g,
          cx + r * 0.32 * Math.sin(a),
          cy + r * 0.26 * Math.cos(a),
          cz - r * 0.19 * Math.cos(a),
          r * 0.21,
          j === 0 ? 0xfff4d5 : j === 1 ? petals : accents,
          r * 0.28,
          r * 0.17,
        ).rotation.z = -a
      }
      dot(g, cx, cy + r * 0.05, cz + r * 0.12, r * 0.195, 0xffba43)
    }
  }
  box(scene, 0, -0.24, 0.36, 17.25, 0.46, 7.9, wood, 0.18)
  for (let j = 0; j < 18; j++) {
    box(scene, 0, 0.01, j * 0.438 - 3.28, 17.05, 0.09, 0.43, boards[j % 3], 0.014)
    for (let i = 0; i < 6; i++)
      box(scene, -7.5 + i * 2.95 + (j % 3) * 0.85, 0.056, j * 0.438 - 3.28, 0.014, 0.004, 0.41, 0xc78b62, 0)
  }
  box(scene, 0, 2.43, -3.45, 17.2, 4.95, 0.21, wall)
  // Painted dado below the floral paper.
  box(scene, 0, 0.78, -3.3, 16.88, 1.42, 0.09, trim)
  for (let j = -20; j <= 20; j++) box(scene, j * 0.41, 0.8, -3.237, 0.032, 1.26, 0.038, milk, 0.012)
  box(scene, 0, 1.43, -3.22, 16.92, 0.102, 0.16, milk)
  box(scene, 0, 1.34, -3.237, 16.9, 0.046, 0.128, honey)
  for (const s of [-1, 1]) {
    box(scene, 8.5 * s, 0.45, 0.36, 0.18, 0.87, 7.86, honey)
    box(scene, 8.5 * s, 0.91, 0.36, 0.25, 0.14, 7.88, milk)
    box(scene, 8.5 * s, 2.48, -3.32, 0.22, 4.95, 0.26, wood)
  }
  box(scene, 0, 4.95, -3.44, 17.3, 0.18, 0.33, honey)
  box(scene, 0, 0.32, -3.26, 16.9, 0.54, 0.2, honey)
  const lantern = new T.MeshBasicMaterial({ color: 0xffdb99 })
  const attic = new T.MeshBasicMaterial({ color: 0xb7deea })
  const sconces = new T.Group()
  scene.add(sconces)
  for (const s of [-1, 1]) {
    const x = s * 2.98
    const pane = new T.Group()
    scene.add(pane)
    pane.position.set(x, 4.42, -3.3)
    pane.rotation.x = -0.12
    dot(pane, 0, 0, 0, 0.435, attic, 0.435, 0.092)
    box(pane, 0, 0, 0.098, 0.067, 0.924, 0.063, milk)
    box(pane, 0, 0, 0.098, 0.93, 0.067, 0.063, milk)
    for (const [x, y, z] of [[s * 6.85, 2.94, -2.91]]) {
      box(sconces, x, y, z, 0.34, 0.53, 0.32, lantern, 0.075)
      for (const end of [-1, 1]) {
        box(sconces, x, y + end * 0.3, z, 0.46, 0.1, 0.45, wood)
        box(sconces, x + end * 0.157, y, z + 0.151, 0.034, 0.56, 0.03, wood)
      }
      mesh(sconces, new T.CylinderGeometry(0.07, 0.34, 0.22, 4), x, y + 0.435, z, 0x965343).rotation.y =
        Math.PI / 4
      dot(sconces, x, y + 0.56, z, 0.07, honey)
    }
    box(scene, 1.53 * s, 3.77, -2.76, 1.08, 0.11, 0.12, wood)
    dot(scene, 2.12 * s, 3.77, -2.76, 0.115, honey)
    dot(scene, s * 1.6, 2.25, -2.612, 0.105, 0xffba43, 0.105, 0.053)
    box(scene, s * 1.66, 2.06, -2.62, 0.052, 0.335, 0.054, milk).rotation.z = s * 0.3
    dot(scene, s * 1.72, 1.888, -2.62, 0.067, honey, 0.104)
  }
  const glass = new T.MeshBasicMaterial({ color: 0xbde9ff })
  const winHillBackMat = new T.MeshStandardMaterial({ color: 0x75ac9d, map: textiles.wash, roughness: 1 })
  const winHillFrontMat = new T.MeshStandardMaterial({ color: 0x80ab79, map: textiles.wash, roughness: 1 })
  const winHillAltMat = new T.MeshStandardMaterial({ color: 0xb1cd78, map: textiles.wash, roughness: 1 })
  const winTreeDarkMat = new T.MeshStandardMaterial({ color: 0x427b6d, map: textiles.wash, roughness: 1 })
  const winTreeLightMat = new T.MeshStandardMaterial({ color: 0x80ab79, map: textiles.wash, roughness: 1 })
  box(scene, 0, 2.56, -3.2, 3.6, 2.27, 0.24, milk, 0.16)
  box(scene, 0, 2.56, -3.06, 3.24, 2, 0.07, glass)
  const sunMat = new T.MeshBasicMaterial({ color: 0xffebaa })
  const sun = dot(scene, 0.72, 2.98, -2.99, 0.29, sunMat, 0.29, 0.06)
  const viewStars = new T.Group(),
    clouds = new T.Group()
  scene.add(viewStars, clouds)
  const starlight = new T.MeshBasicMaterial({ color: 0xfff2bf })
  for (let j = 0; j < 12; j++)
    dot(
      viewStars,
      -1.21 + ((j * 7) % 13) * 0.185,
      2.26 + Math.sin(j * 5) * 0.49 + 0.49,
      -3.009,
      0.019 + (j % 3) * 0.007,
      starlight,
      0.035,
      0.008,
    )
  for (let j = 0; j < 3; j++)
    dot(clouds, -0.94 + j * 0.21, 2.88 + (j % 2) * 0.083, -2.998, 0.24, milk, 0.094 + (j % 2) * 0.055, 0.024)
  for (const side of [-1, 1]) {
    dot(scene, side * 0.37, 1.91, -3.009, 0.98, winHillBackMat, 0.452, 0.029)
    for (let j = 0; j < 3; j++) {
      const x = side * (0.57 + j * 0.258)
      mesh(
        scene,
        new T.ConeGeometry(0.158, 0.43 + j * 0.094, 9),
        x,
        2.07 + j * 0.035,
        -2.972,
        j % 2 ? winTreeLightMat : winTreeDarkMat,
      ).scale.z = 0.19
    }
    dot(scene, 0.8 * side, 1.82, -2.99, 0.81, side < 0 ? winHillFrontMat : winHillAltMat, 0.25, 0.09)
    for (let j = 0; j < 3; j++)
      box(scene, side * (1.4 + j * 0.19), 2.56, -2.85, 0.24, 2.25, 0.24, j % 2 ? trim : fabric, 0.1)
    box(scene, side * 1.6, 2.25, -2.71, 0.64, 0.14, 0.12, milk)
  }
  box(scene, 0, 2.58, -2.92, 0.08, 2.08, 0.12, milk)
  box(scene, 0, 2.56, -2.91, 3.1, 0.085, 0.11, milk)
  box(scene, 0, 1.49, -2.9, 3.94, 0.13, 0.61, honey)
  for (let j = -5; j <= 5; j++) dot(scene, j * 0.223, 3.518, -2.79, 0.139, milk, 0.132, 0.067)
  box(scene, 0, 3.68, -2.8, 2.67, 0.28, 0.18, milk, 0.075)
  for (const x of [-1.1, -0.72, 0.72, 1.1]) dot(scene, x, 3.67, -2.69, 0.058, rose, 0.058, 0.03)
  const glow = new T.MeshBasicMaterial({ color: 0xffefb0 })
  // The bottle has a dedicated ledge beside the window, separate from stamp rewards.
  const ledge = new T.Group()
  scene.add(ledge)
  ledge.position.set(2.43, 1.69, -2.68)
  const extension = box(scene, 0, 1.49, -2.9, 5.53, 0.13, 0.61, honey)
  const glassJar = new T.MeshStandardMaterial({
    color: 0xadebef,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    roughness: 0.65,
  })
  dot(ledge, 0, 0.389, 0, 0.34, glassJar, 0.35)
  dot(ledge, -0.18, 0.53, 0.23, 0.042, milk, 0.091)
  pot(ledge, 0, 0.67, 0, 0.14, wood)
  const fillings = [0xff8d81, 0x43c6ba, 0xffd150].map((color, i) => {
    const group = new T.Group()
    ledge.add(group)
    dot(group, 0, 0.195, 0, 0.268, color, 0.107)
    for (let j = 0; j < 7; j++) {
      const a = j * 0.46 - 1.38
      const part = dot(
        group,
        0.155 * Math.sin(a),
        0.29 + Math.cos(a) * 0.09,
        0.085,
        i === 2 ? 0.036 : 0.061,
        j % 2 ? milk : color,
        i === 0 ? 0.125 : 0.065,
      )
      part.rotation.z = -a
    }
    return group
  })
  const trimPieces = [0xec8296, 0xffe8b6, 0x5585bc].map((color, i) => {
    const g = new T.Group()
    ledge.add(g)
    if (i === 0) {
      for (const side of [-1, 1]) dot(g, 0.124 * side, 0.67, 0.155, 0.123, color, 0.087, 0.053)
      dot(g, 0, 0.67, 0.204, 0.067, milk)
    } else if (i === 1) {
      box(g, 0, 0.58, 0.24, 0.315, 0.203, 0.046, color).rotation.z = 0.24
      dot(g, 0, 0.59, 0.28, 0.041, 0xc05657)
    } else {
      for (let j = 0; j < 3; j++)
        box(g, 0, 0.47 + j * 0.118, 0.17, 0.153 - j * 0.016, 0.118, 0.14, j === 1 ? milk : color)
      dot(g, 0, 0.802, 0.17, 0.074, glow)
    }
    return g
  })
  const yardBlossoms = new T.Group()
  const yardObjects = Array.from({ length: 4 }, (_, i) => {
    const g = new T.Group()
    outdoor.scene.add(g)
    shade(g, 0, 0.02, 0, 0.68, 0.45)
    if (i === 0) {
      g.add(yardBlossoms)
      pot(g, 0, 0, 0, 0.36, 0xd58660)
      for (let k = 0; k < 5; k++) {
        const x = 0.23 * Math.cos(k * 2.5),
          y = 0.69 + 0.13 * Math.sin(k)
        box(g, x, 0.49, 0, 0.035, 0.46, 0.04, 0x68a877)
        for (let j = 0; j < 5; j++)
          dot(
            yardBlossoms,
            x + Math.cos(j * 1.257) * 0.091,
            y + Math.sin(j * 1.257) * 0.091,
            0.11,
            0.074,
            k % 2 ? accents : petals,
          )
        dot(yardBlossoms, x, y, 0.174, 0.06, 0xffd964)
        dot(g, x, y - 0.12, 0, 0.09, green, 0.14, 0.08)
      }
    } else if (i === 1) {
      box(g, 0, 0.52, 0, 0.135, 1.04, 0.15, wood)
      box(g, 0, 1, 0, 0.68, 0.54, 0.51, 0xcc5249, 0.14)
      box(g, 0, 1.05, 0.258, 0.42, 0.066, 0.036, wood)
      box(g, 0, 0.89, 0.269, 0.22, 0.1, 0.045, milk)
      dot(g, 0, 1.215, 0, 0.34, 0xcc5249, 0.2, 0.263)
      box(g, 0.36, 1.31, 0, 0.064, 0.5, 0.06, milk)
      box(g, 0.48, 1.51, 0, 0.26, 0.16, 0.08, 0xffbf39)
    } else if (i === 2) {
      for (const x of [-0.65, 0.65]) box(g, x, 0.28, 0, 0.13, 0.56, 0.47, wood)
      for (let j = 0; j < 3; j++) box(g, 0, 0.56, j * 0.21 - 0.21, 1.94, 0.105, 0.195, honey)
      for (let j = 0; j < 2; j++) box(g, 0, 0.855 + j * 0.23, -0.28, 1.94, 0.2, 0.104, honey)
    } else {
      box(g, 0, 0.82, 0, 0.11, 1.64, 0.11, wood)
      box(g, 0, 1.65, 0, 0.41, 0.56, 0.41, lantern)
      box(g, 0, 1.97, 0, 0.54, 0.09, 0.54, wood)
      dot(g, 0, 2.07, 0, 0.122, honey)
    }
    return g
  })
  // One windowsill keepsake per stop, in the same order as the outing guide.
  const souvenirs = Array.from({ length: 9 }, (_, i) => {
    const g = new T.Group()
    scene.add(g)
    g.position.set((i - 4) * 0.39, 1.56, -2.68)
    const color = [0xe66c81, 0xf49b5a, 0xfce78d, 0x66a9ac, 0x99cfe6, 0xffda6f, 0xffb893, 0x50c2bc, 0xe76857][
      i
    ]
    const base = dot(g, 0, 0.038, 0, 0.17, honey, 0.038, 0.13)
    if (i === 8) {
      for (let j = 0; j < 3; j++)
        box(g, 0, 0.12 + j * 0.12, 0, 0.21 - j * 0.025, 0.12, 0.18, j === 1 ? milk : color)
      dot(g, 0, 0.46, 0, 0.085, glow)
    } else if (i === 4) {
      box(g, 0, 0.14, 0, 0.34, 0.12, 0.18, color)
      box(g, 0, 0.29, 0, 0.023, 0.31, 0.024, wood)
      box(g, 0.067, 0.32, 0, 0.105, 0.18, 0.04, milk)
    } else if (i === 0 || i === 1 || i === 5 || i === 6) {
      const n = i === 1 ? 4 : i === 6 ? 7 : 5
      for (let j = 0; j < n; j++) {
        const a = i === 6 ? (j - 3) * 0.35 : ((j + 0.5) * Math.PI * 2) / n
        dot(
          g,
          Math.sin(a) * 0.094,
          0.24 + Math.cos(a) * 0.09,
          0,
          i === 6 ? 0.033 : 0.065,
          color,
          0.098,
          0.045,
        ).rotation.z = -a
      }
      dot(g, 0, 0.24, 0.04, 0.053, i === 1 ? wood : milk)
    } else {
      dot(g, 0, 0.2, 0, 0.14, color, 0.15, 0.105)
      dot(g, -0.045, 0.27, 0.085, 0.035, milk)
      dot(g, 0, 0.36, 0, 0.062, i === 2 ? glow : green, 0.052)
    }
    return { g, base, key: Math.floor(i / 3) + '-' + (i % 3) }
  })
  // A shallow walnut frame with a linen mat. Fit the entire photo without stretching it.
  const pictures = [-1, 1].map((side, i) => {
    const group = new T.Group()
    scene.add(group)
    group.position.set(side * 3.39, 2.818, -2.593)
    group.rotation.x = -0.22
    box(group, 0, 0, 0, 1.73, 1.27, 0.11, wood, 0.075)
    box(group, 0, 0, 0.062, 1.59, 1.135, 0.046, milk, 0.02)
    const paint = new T.MeshBasicMaterial({ toneMapped: false })
    const face = mesh(group, new T.PlaneGeometry(1, 1), 0, 0, 0.092, paint)
    face.castShadow = false
    const loader = new T.TextureLoader()
    let current: string | undefined
    return {
      group,
      update(src: string | undefined, visible: boolean) {
        if (src !== current) {
          current = src
          paint.map?.dispose()
          paint.map = null
          if (src)
            loader.load(src, (texture) => {
              if (disposed || current !== src) {
                texture.dispose()
                return
              }
              texture.colorSpace = T.SRGBColorSpace
              const ratio = texture.image.width / texture.image.height
              face.scale.set(Math.min(1.455, 0.998 * ratio), Math.min(0.998, 1.455 / ratio), 1)
              paint.map = texture
              paint.needsUpdate = true
            })
        }
        group.visible = visible && !!paint.map
        const key = 'frame' + i
        if (group.visible && !canvas.dataset[key]) canvas.dataset[key] = 'ready'
        if (!group.visible && canvas.dataset[key]) delete canvas.dataset[key]
      },
      dispose() {
        paint.map?.dispose()
      },
    }
  })
  const wallDecor = [new T.Group(), new T.Group()]
  const shelfWall = new T.Group()
  scene.add(shelfWall)
  for (const s of [-1, 1]) {
    const side = s < 0 ? shelfWall : scene
    const decor = wallDecor[s < 0 ? 0 : 1]
    side.add(decor)
    box(side, s * 3.5, 2.07, -3, 2.36, 0.12, 0.55, honey)
    plant(side, s * 4.24, 2.13, -3, 0.21)
    for (let i = 0; i < 4; i++)
      box(
        decor,
        s * (2.75 + i * 0.19),
        2.4,
        -3,
        0.16,
        0.52 + 0.1 * (i % 2),
        0.34,
        [rose, green, milk, 0xb396ba][i],
      )
    box(decor, s * 3.63, 2.54, -3, 0.62, 0.77, 0.16, wood)
    box(decor, s * 3.63, 2.54, -2.9, 0.5, 0.62, 0.05, milk)
    dot(decor, s * 3.63, 2.54, -2.85, 0.17, fabric, 0.17, 0.04)
    for (let i = 0; i < 7; i++) {
      const x = s * (2 + i * 0.49),
        y = 3.83 - 0.36 * Math.sin((i * Math.PI) / 6)
      dot(scene, x, y, -3, 0.073, glow)
      if (i < 6)
        box(
          scene,
          x + s * 0.245,
          (y + 3.83 - 0.36 * Math.sin(((i + 1) * Math.PI) / 6)) / 2,
          -3,
          0.53,
          0.024,
          0.024,
          wood,
        ).rotation.z = -s * 0.38 * Math.cos(((i + 0.5) * Math.PI) / 6)
    }
  }
  const rug = dot(scene, 0, 0.067, 0.4, 2.74, trim, 0.025, 1.79)
  rug.castShadow = false
  const matTop = dot(
    scene,
    0,
    0.083,
    0.4,
    2.55,
    new T.MeshStandardMaterial({ map: textiles.rug, color: milk, roughness: 1 }),
    0.022,
    1.59,
  )
  const { uv, position } = matTop.geometry.attributes
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + 0.5 * position.getX(i), 0.5 + 0.5 * position.getZ(i))
  const bedroom = new T.Group(),
    kitchen = new T.Group()
  scene.add(bedroom, kitchen)
  // Mounted decorations leave the whole floor available to the layout editor.
  for (let j = 0; j < 3; j++) {
    const x = -4.37 + j * 0.91
    box(bedroom, x, 2.61, -3.04, 0.82, 1.26, 0.12, milk)
    box(bedroom, x, 2.61, -2.96, 0.71, 1.14, 0.07, [0xa293cb, 0x768fbe, 0xc795aa][j])
    dot(bedroom, x, 2.65, -2.89, 0.235, glow, 0.235, 0.035)
    if (j !== 1) dot(bedroom, x + 0.097, 2.73, -2.84, 0.196, j ? 0xc795aa : 0xa293cb, 0.196, 0.033)
    for (let k = 0; k < 4; k++)
      dot(bedroom, x + Math.sin(k * 4) * 0.28, 2.21 + (k % 2) * 0.8, -2.89, 0.032, glow)
  }
  for (let j = 0; j < 12; j++) {
    const x = j * 0.86 - 4.73
    for (let k = 0; k < 2; k++)
      box(kitchen, x, 0.72 + k * 0.57, -3.15, 0.84, 0.55, 0.08, (j + k) % 2 ? 0xcce1c1 : milk, 0.025)
  }
  box(kitchen, -3.51, 3.16, -3, 2.61, 0.08, 0.09, wood)
  for (let j = 0; j < 4; j++) {
    const x = -4.44 + j * 0.62
    box(kitchen, x, 2.91, -2.97, 0.09, 0.56, 0.1, honey)
    dot(kitchen, x, 2.46, -2.96, 0.28, j % 2 ? 0xb66c49 : 0x486a64, 0.28, 0.07)
    dot(kitchen, x, 2.46, -2.89, 0.215, j % 2 ? 0xe19554 : 0x71978d, 0.215, 0.04)
  }
  const tv = new T.Group()
  scene.add(tv)
  tv.position.set(-3.5, 2.68, -3.04)
  box(tv, 0, 0, 0, 2.57, 1.62, 0.24, 0x573d43, 0.13)
  const screen = document.createElement('canvas')
  screen.width = 256
  screen.height = 144
  const film = new T.CanvasTexture(screen)
  film.colorSpace = T.SRGBColorSpace
  const ctx = screen.getContext('2d')!
  mesh(tv, new T.PlaneGeometry(2.34, 1.36), 0, 0, 0.13, new T.MeshBasicMaterial({ map: film }))
  let lastFrame = -1
  function broadcast(t: number) {
    if (Math.floor(t * 12) === lastFrame) return
    lastFrame = Math.floor(t * 12)
    ctx.fillStyle = '#ffbe99'
    ctx.fillRect(0, 0, 256, 144)
    ctx.fillStyle = '#fff2b9'
    ctx.beginPath()
    ctx.arc(133, 56, 31, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#719db2'
    ctx.fillRect(0, 78, 256, 66)
    for (let j = 0; j < 12; j++) {
      ctx.fillStyle = '#ffe6b9'
      ctx.fillRect(((j * 63 + t * 13) % 265) - 20, 81 + j * 5, 22, 2)
    }
    ctx.save()
    ctx.translate(((t * 23) % 324) - 34, 94 + Math.sin(t * 3) * 4)
    ctx.rotate(Math.sin(t * 2) * 0.11)
    ctx.fillStyle = '#fffbde'
    ctx.fill(new Path2D('M0 0V-53L-27 -2Z M4 -44V0L25 0Z'))
    ctx.fillStyle = '#8b4343'
    ctx.fill(new Path2D('M-34 4H34L24 16H-24Z'))
    ctx.restore()
    film.needsUpdate = true
  }
  const rain = Array.from({ length: 34 }, (_, j) =>
    box(
      scene,
      Math.sin(j * 97) * 1.19,
      0,
      -2.82,
      0.019,
      0.14,
      0.018,
      new T.MeshBasicMaterial({ color: 0xe3faff }),
    ),
  )
  const names: Item[] = [...pieces, ...catalog.map((p) => p.id)]
  const shoal: T.Group[] = []
  const bodies: T.Mesh[] = []
  const tankDecor: T.Group[][] = []
  const notes: T.Group[] = []
  const chairs: T.Group[] = []
  const plateX = 0.395
  const groups = names.map((name) => {
    const g = new T.Group()
    g.name = name
    scene.add(g)
    const extra = catalog.find((p) => p.id === name)
    shade(g, 0, 0.113, 0, extra ? extra.w * 0.82 : 2.1, extra ? extra.d * 0.88 : 1.35)
    if (name === 'lamp') {
      dot(g, 0, 0.14, 0, 0.37, honey, 0.09)
      box(g, 0, 1, 0, 0.082, 1.8, 0.082, wood)
      mesh(g, new T.CylinderGeometry(0.28, 0.42, 0.54, 24), 0, 1.85, 0, lantern)
      dot(g, 0, 2.16, 0, 0.08, wood)
    } else if (name === 'pouf') {
      dot(g, 0, 0.42, 0, 0.62, rose, 0.36)
      dot(g, 0, 0.68, 0, 0.5, trim, 0.16)
      for (let j = -1; j <= 1; j++) dot(g, j * 0.26, 0.8, 0, 0.05, milk)
    } else if (name === 'cactus') {
      pot(g, 0, 0.1, 0, 0.41, 0xc97956)
      dot(g, 0, 1, 0, 0.26, green, 0.63)
      dot(g, 0.27, 1, 0.05, 0.17, 0x4b9164, 0.31)
      dot(g, -0.16, 1.54, 0, 0.15, rose)
    } else if (name === 'speaker') {
      for (let j = 0; j < 3; j++) {
        const note = new T.Group()
        dot(note, 0, 0, 0, 0.09, rose, 0.065)
        box(note, 0.07, 0.12, 0, 0.035, 0.26, 0.035, rose)
        box(note, 0.125, 0.23, 0, 0.13, 0.05, 0.035, rose)
        notes.push(note)
        g.add(note)
      }
      box(g, 0, 0.54, 0, 1.28, 0.88, 0.66, honey, 0.16)
      dot(g, -0.25, 0.55, 0.33, 0.3, wood, 0.3, 0.07)
      for (const y of [0.38, 0.73]) dot(g, 0.31, y, 0.36, 0.12, milk, 0.12, 0.07)
      box(g, 0.08, 1.18, 0, 0.04, 0.85, 0.04, wood).rotation.z = -0.7
    } else if (name === 'mirror') {
      box(g, 0, 1.24, 0, 1.12, 2.28, 0.22, honey, 0.1)
      box(g, 0, 1.24, 0.13, 0.95, 2.09, 0.06, 0xbde2ef)
      box(g, 0, 0.18, 0, 1.15, 0.16, 0.66, wood)
      for (let j = 0; j < 2; j++) box(g, j * 0.15, 1.52, 0.17, 0.046, 0.67, 0.02, milk).rotation.z = -0.48
    } else if (name === 'drawer') {
      box(g, 0, 0.76, 0, 1.8, 1.36, 0.8, wood, 0.16)
      for (let j = 0; j < 3; j++) {
        box(g, 0, 0.35 + j * 0.42, 0.4, 1.68, 0.39, 0.09, rose)
        dot(g, 0, 0.35 + j * 0.42, 0.46, 0.066, milk)
      }
      plant(g, 0.55, 1.44, 0, 0.16)
    } else if (name === 'fridge') {
      box(g, 0, 1.43, 0, 1.32, 2.71, 1.06, 0x90cabb, 0.25)
      box(g, 0, 1.79, 0, 1.34, 0.05, 1.1, milk)
      box(g, -0.43, 1.43, 0.54, 0.09, 0.51, 0.1, milk)
      for (let j = 0; j < 3; j++)
        dot(g, 0.15 + j * 0.15, 2.15 + (j % 2) * 0.19, 0.55, 0.08, [rose, honey, milk][j], 0.08, 0.04)
    } else if (name === 'aquarium') {
      box(g, 0, 0.49, 0, 1.84, 0.83, 0.9, honey)
      box(g, 0, 1.39, 0, 1.78, 0.98, 0.86, 0x7aceda)
      box(g, 0, 1.93, 0, 1.84, 0.13, 0.9, wood)
      for (const x of [-0.58, 0, 0.58]) {
        const plants = new T.Group(),
          coral = new T.Group(),
          shell = new T.Group()
        for (const side of [-1, 0, 1]) {
          dot(
            plants,
            side * 0.1,
            0.15,
            0,
            0.058,
            side ? 0x54b987 : 0xa3dd89,
            side ? 0.18 : 0.26,
            0.035,
          ).rotation.z = -side * 0.43
          dot(coral, side * 0.108, 0.16, 0, 0.048, 0xff8270, side ? 0.13 : 0.2, 0.045).rotation.z =
            -side * 0.46
          dot(coral, side * 0.16, side ? 0.27 : 0.36, 0, 0.06, 0xffb694)
          dot(shell, side * 0.08, 0.08, 0, 0.09, 0xffcfba, 0.12, 0.04).rotation.z = -side * 0.5
        }
        dot(shell, 0, 0.07, 0.05, 0.062, milk)
        tankDecor.push([plants, coral, shell])
        for (const item of [plants, coral, shell]) {
          item.position.set(x, 0.95, 0.46)
          g.add(item)
        }
      }
      for (let j = 0; j < 3; j++) {
        const fish = new T.Group()
        bodies.push(dot(fish, 0, 0, 0, 0.18, [0xff9548, milk, rose][j], 0.11, 0.05))
        dot(fish, -0.18, 0, 0, 0.065, honey, 0.105, 0.045)
        dot(fish, 0.09, 0.018, 0.05, 0.025, wood)
        g.add(fish)
        shoal.push(fish)
      }
    } else if (name === 'bayWindow') {
      // Placeable scenic window: shows live outside sky, seasonal hills, trees & sun/moon!
      box(g, 0, 1.85, 0, 1.92, 1.62, 0.24, milk, 0.1)
      box(g, 0, 1.85, 0.07, 1.66, 1.36, 0.06, glass)
      dot(g, 0.42, 2.15, 0.115, 0.17, sunMat, 0.17, 0.04)
      dot(g, -0.25, 1.44, 0.105, 0.56, winHillBackMat, 0.28, 0.02)
      dot(g, 0.34, 1.39, 0.115, 0.48, winHillAltMat, 0.21, 0.04)
      for (const tx of [-0.46, -0.18, 0.32]) {
        mesh(g, new T.ConeGeometry(0.11, 0.34, 8), tx, 1.56, 0.125, tx < 0 ? winTreeDarkMat : winTreeLightMat).scale.z = 0.18
      }
      // Mullions, warm wooden windowsill & mini plant
      box(g, 0, 1.85, 0.145, 0.065, 1.42, 0.06, milk)
      box(g, 0, 1.85, 0.145, 1.72, 0.065, 0.06, milk)
      box(g, 0, 1.02, 0.12, 2.08, 0.12, 0.36, honey)
      plant(g, -0.62, 1.09, 0.14, 0.12)
      for (const s of [-1, 1]) {
        box(g, s * 0.88, 1.85, 0.15, 0.2, 1.56, 0.14, fabric, 0.06)
      }
    } else if (name === 'plants') {
      plant(g, 0, 0.12, -0.18, 0.58)
      plant(g, 0.79, 0.12, 0.3, 0.3)
      plant(g, -0.73, 0.12, 0.38, 0.27)
    } else if (name === 'table') {
      box(g, 0, 0.8, 0, 1.62, 0.19, 1.36, honey, 0.29)
      box(g, 0, 0.741, 0.668, 1.22, 0.054, 0.039, milk)
      box(g, 0, 0.743, 0.692, 0.328, 0.308, 0.046, gingham)
      for (let j = -2; j <= 2; j++) box(g, j * 0.065, 0.57, 0.697, 0.034, 0.099, 0.036, milk, 0.013)
      box(g, 0, 0.897, 0, 0.32, 0.018, 1.37, gingham)
      for (let i = -3; i <= 3; i++) box(g, 0, 0.908, i * 0.19, 0.27, 0.008, 0.042, 0xffd5bf)
      for (const s of [-1, 1]) {
        const chair = new T.Group()
        chairs.push(chair)
        g.add(chair)
        chair.position.x = s * 1.055
        for (const end of [-1, 1]) {
          box(g, s * 0.57, 0.43, end * 0.49, 0.13, 0.66, 0.13, wood)
          box(chair, -s * 0.19, 0.31, end * 0.28, 0.09, 0.41, 0.09, wood)
          box(chair, s * 0.245, 0.678, end * 0.28, 0.09, 1.14, 0.09, wood)
        }
        box(chair, 0, 0.465, 0, 0.58, 0.12, 0.77, honey, 0.16)
        box(chair, -s * 0.04, 0.56, 0, 0.51, 0.13, 0.73, fabric, 0.14)
        dot(chair, s * 0.245, 1.16, 0, 0.081, honey, 0.186, 0.405)
        for (const ear of [-1, 1]) dot(chair, s * 0.245, 1.285, ear * 0.231, 0.078, honey, 0.114, 0.106)
        box(chair, s * 0.245, 0.88, 0, 0.08, 0.085, 0.64, wood)
        mesh(g, new T.TorusGeometry(0.101, 0.024, 6, 14), s * 0.493, 1, -0.42, green)
        box(g, s * 0.703, 0.76, 0, 0.047, 0.083, 1.19, wood)
        dot(g, s * plateX, 0.918, 0.08, 0.34, milk, 0.042)
        pot(g, s * 0.38, 0.895, -0.42, 0.124, green)
        dot(g, s * 0.38, 1.056, -0.42, 0.104, 0x885034, 0.009)
        box(g, s * 0.43, 0.915, 0.525, 0.38, 0.032, 0.035, milk)
        dot(g, s * 0.235, 0.921, 0.525, 0.08, milk, 0.02, 0.058)
      }
    } else if (name === 'shelf') {
      for (let j = 0; j < 9; j += 2)
        for (const y of [0.63, 1.29]) box(g, -0.84 + j * 0.21, y, 0.587, 0.14, 0.035, 0.015, milk)
      box(g, 0, 0.84, 0, 2.19, 1.51, 0.7, honey, 0.15)
      for (const y of [0.56, 1.22]) {
        box(g, 0, y, 0.34, 1.93, 0.54, 0.03, wood)
        for (let j = 0; j < 9; j++)
          box(
            g,
            -0.84 + j * 0.21,
            y - 0.04,
            0.44,
            0.17,
            0.41 + (j % 3) * 0.04,
            0.28,
            [green, rose, milk, 0x729fb6, 0xecc456][j % 5],
          )
      }
      plant(g, 0.64, 1.6, 0, 0.2)
      dot(g, -0.57, 1.89, 0, 0.33, fabric, 0.33, 0.16)
      dot(g, -0.57, 1.89, 0.13, 0.27, milk, 0.27, 0.08)
      box(g, -0.57, 1.96, 0.21, 0.035, 0.18, 0.04, wood)
      box(g, -0.5, 1.88, 0.21, 0.16, 0.035, 0.04, wood)
    } else if (name === 'stove') {
      box(g, 0, 0.57, 0, 2.72, 1.04, 1.12, green, 0.16)
      box(g, 0, 1.12, 0, 2.88, 0.16, 1.26, milk, 0.22)
      for (const s of [-1, 1]) {
        box(g, s * 0.66, 0.59, 0.58, 1.21, 0.86, 0.11, 0xa5c19a)
        if (s > 0) dot(g, s * 0.24, 0.84, 0.66, 0.07, honey)
      }
      // Enamel oven and inset cabinet trim stay on the moving kitchen unit.
      box(g, -0.66, 0.55, 0.658, 1.06, 0.54, 0.054, milk, 0.07)
      box(g, -0.66, 0.546, 0.688, 0.916, 0.403, 0.04, 0x514445, 0.064)
      box(g, -0.66, 0.743, 0.737, 0.81, 0.059, 0.095, honey)
      for (const dx of [-0.33, 0, 0.33]) dot(g, -0.66 + dx, 0.923, 0.675, 0.078, milk, 0.078, 0.04)
      for (const dx of [-0.19, 0.19]) {
        dot(g, -0.66 + dx, 0.505, 0.711, 0.179, 0xf3ac54, 0.091, 0.032)
        box(g, -0.66 + dx, 0.46, 0.716, 0.32, 0.051, 0.065, 0xc77947)
      }
      box(g, -0.47, 1.24, 0, 1.25, 0.1, 0.88, wood)
      pot(g, -0.47, 1.29, 0, 0.37, rose)
      dot(g, -0.47, 1.79, 0, 0.39, milk, 0.09, 0.39)
      dot(g, -0.47, 1.91, 0, 0.09, wood)
      box(g, -0.47, 1.64, 0, 1.1, 0.085, 0.1, wood)
      box(g, 0.63, 0.71, 0.685, 0.58, 0.59, 0.05, milk)
      for (const y of [0.48, 0.56]) box(g, 0.63, y, 0.717, 0.58, 0.032, 0.025, rose)
      box(g, 0.63, 0.982, 0.724, 0.7, 0.055, 0.073, wood)
      for (const s of [-1, 1]) dot(g, 0.63 + s * 0.338, 0.982, 0.73, 0.063, honey)
      plant(g, 0.94, 1.2, -0.21, 0.19)
      for (let j = 0; j < 3; j++) dot(g, 0.52 + j * 0.22, 1.33, 0.22, 0.14, j === 1 ? rose : 0xffbe54)
    } else {
      const bed = name === 'bed'
      box(g, 0, 0.34, 0, 2.82, 0.48, bed ? 1.82 : 1.45, bed ? honey : fabric, 0.22)
      box(
        g,
        0,
        bed ? 0.77 : 0.86,
        bed ? -0.9 : -0.69,
        2.83,
        bed ? 1.34 : 1.52,
        bed ? 0.26 : 0.37,
        bed ? honey : fabric,
        0.18,
      )
      box(g, 0, 0.62, 0.03, 2.7, 0.34, bed ? 1.92 : 1.43, bed ? milk : trim, 0.24)
      for (const s of [-1, 1]) {
        if (bed) box(g, s * pillowX, 1.015, -0.38, 1.21, 0.37, 0.81, milk, 0.18).rotation.x = 0.28
        else box(g, s * 0.65, 1.11, -0.4, 1.16, 0.78, 0.58, gingham, 0.274).rotation.z = -s * 0.045
        if (!bed) {
          for (const z of [-0.48, 0.53]) pot(g, s * 1.12, 0.058, z, 0.123, wood)
          box(g, s * 0.601, 0.745, 0.151, 1.195, 0.117, 1.13, trim, 0.17)
          box(g, s * 1.32, 0.76, 0.05, 0.29, 0.97, 1.56, fabric, 0.14)
          dot(g, s * 1.32, 1.21, 0.05, 0.163, fabric, 0.117, 0.74)
          const pillow = box(g, s * 0.997, 1.034, 0.117, 0.47, 0.5, 0.38, milk, 0.19)
          pillow.rotation.z = -s * 0.23
          for (let k = 0; k < 5; k++) {
            const a = (k * Math.PI * 2) / 5
            dot(
              g,
              s * 0.997 + Math.sin(a) * 0.083,
              1.059 + Math.cos(a) * 0.082,
              0.309,
              0.045,
              fabric,
              0.069,
              0.021,
            ).rotation.z = -a
          }
          dot(g, s * 0.997, 1.059, 0.338, 0.053, 0xffba43, 0.053, 0.019)
          box(g, s * 0.615, 0.597, 0.738, 1.195, 0.052, 0.044, milk)
          dot(g, s * 0.65, 1.18, -0.074, 0.069, milk)
        }
      }
      if (bed) {
        for (let j = -4; j <= 4; j++) dot(g, j * 0.295, 0.832, 1.045, 0.044, milk, 0.052)
        box(g, 0, 0.79, 0.51, 2.72, 0.18, 1.06, 0x95bada, 0.19)
        box(g, 0, 0.875, 0.842, 2.62, 0.026, 0.081, milk)
        for (const s of [-1, 1]) {
          dot(g, s * 1.277, 1.48, -0.902, 0.106, honey)
          dot(g, s * 0.62, 1.388, -0.9, 0.64, honey, 0.248, 0.13)
          dot(g, s * 0.62, 1.464, -0.78, 0.083, milk, 0.083, 0.04)
          box(g, s * 1.278, 1.18, -0.895, 0.119, 0.524, 0.131, wood)
        }
      }
    }
    return g
  })
  // Losslessly merge static meshes by material to cut indoor WebGL draw calls (~635 -> ~120) with identical visuals.
  {
    const dynamicSceneRoots = new Set<T.Object3D>([
      indoor.doorArt.root,
      ...indoor.sideDoorHits().map((h) => h.parent!).filter(Boolean),
      sun,
      viewStars,
      clouds,
      extension,
      ledge,
      tv,
      shelfWall,
      wallDecor[0],
      wallDecor[1],
      bedroom,
      kitchen,
      ...blooms,
      ...rain,
      ...souvenirs.map((s) => s.g),
      ...pictures.map((p) => p.group),
      ...groups,
    ])
    for (const child of scene.children) {
      if (child.name === 'indoor-side-door-left' || child.name === 'indoor-side-door-right') {
        dynamicSceneRoots.add(child)
      }
    }
    mergeStaticMeshes(scene, dynamicSceneRoots)
    mergeStaticMeshes(shelfWall, new Set([wallDecor[0]]))
    mergeStaticMeshes(wallDecor[0])
    mergeStaticMeshes(wallDecor[1])
    mergeStaticMeshes(bedroom)
    mergeStaticMeshes(kitchen)
    mergeStaticMeshes(viewStars)
    mergeStaticMeshes(clouds)
    const dynamicFurniture = new Set<T.Object3D>([...notes, ...shoal, ...tankDecor.flat()])
    for (const g of groups) mergeStaticMeshes(g, dynamicFurniture)
    mergeStaticMeshes(yardObjects[0], new Set([yardBlossoms]))
    mergeStaticMeshes(yardBlossoms)
    for (let i = 1; i < yardObjects.length; i++) mergeStaticMeshes(yardObjects[i])
  }
  const lighting = cottageLight(
    scene,
    sky,
    light,
    groups[names.indexOf('lamp')],
    yardObjects[3],
    lantern,
    attic,
  )
  const parcel = new T.Group(),
    envelope = new T.Group()
  const paperWrap = new T.MeshStandardMaterial({ roughness: 0.95 })
  const ribbon = new T.MeshStandardMaterial({ roughness: 0.92 })
  scene.add(parcel, envelope)
  box(parcel, 0, 0.27, 0, 0.7, 0.54, 0.58, paperWrap)
  box(parcel, 0, 0.51, 0, 0.76, 0.14, 0.64, paperWrap)
  box(parcel, 0, 0.296, 0, 0.102, 0.61, 0.665, ribbon)
  box(parcel, 0, 0.296, 0, 0.775, 0.61, 0.103, ribbon)
  for (const side of [-1, 1]) {
    mesh(parcel, new T.TorusGeometry(0.102, 0.034, 6, 16), side * 0.108, 0.683, 0, ribbon).rotation.z =
      0.35 * side
    box(envelope, side * 0.213, 0.33, 0.059, 0.52, 0.046, 0.016, rose).rotation.z = 0.61 * side
  }
  dot(parcel, 0, 0.656, 0.01, 0.084, ribbon)
  box(envelope, 0, 0.29, 0, 0.87, 0.56, 0.09, milk)
  dot(envelope, 0, 0.23, 0.073, 0.108, 0xc84459, 0.108, 0.035)
  const twinkle = new T.Group()
  scene.add(twinkle)
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 0.41,
      y = i === 1 ? 0.24 : 0
    box(twinkle, x, y, 0, 0.044, 0.235, 0.036, glow)
    box(twinkle, x, y, 0, 0.161, 0.052, 0.036, glow)
  }
  let lastFound = '',
    discoveryTime = -10,
    discoverer = -1
  const hatHooks = [-1, 1].map((side) => {
    const hook = new T.Group()
    hook.position.set(side * 1.17, 1.51, -0.615)
    groups[names.indexOf('bed')].add(hook)
    return hook
  })
  const bedding = makeBedding(groups[names.indexOf('bed')], profiles, poses, textiles.quilt)
  const plate = new T.MeshBasicMaterial({ transparent: true, alphaTest: 0.2, toneMapped: false })
  const table = groups[names.indexOf('table')]
  const dishes = [-1, 1].map((side) => {
    const food = mesh(table, new T.PlaneGeometry(0.73, 0.73), side * plateX, 0.963, 0.08, plate)
    food.rotation.x = -Math.PI / 2
    food.castShadow = false
    return food
  })
  let served: string | null = null
  const vapor = [0, 1, 2].map(() =>
    dot(
      scene,
      0,
      0,
      0,
      0.13,
      new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false }),
    ),
  )
  const ring = mesh(
    scene,
    new T.RingGeometry(1.5, 1.58, 56),
    0,
    0.125,
    0,
    new T.MeshBasicMaterial({ color: 0xfff9ad, side: T.DoubleSide }),
  )
  ring.rotation.x = -Math.PI / 2
  ring.scale.y = 0.71
  const panel = canvas.closest('.house-view')?.querySelector<HTMLElement>('.house-panel')
  let lastW = 0,
    lastH = 0,
    lastSidebar = -1
  const resize = () => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    const compact = w <= 900 && !(w > h && h <= 550)
    const sidebar = !compact && panel?.parentElement?.dataset.dock === 'false' ? panel.offsetWidth + 24 : 0
    if (w === lastW && h === lastH && sidebar === lastSidebar) return
    lastW = w
    lastH = h
    lastSidebar = sidebar
    const indoorHalf = compact ? Math.min(7.8, (3.6 * h) / w) : 3.55
    const outdoorHalf = Math.max(6.2, ((compact ? 6.65 : sidebar ? 7.35 : 8.15) * h) / (w - sidebar))
    for (const [c, half] of [
      [indoor.camera, indoorHalf],
      [outdoor.camera, outdoorHalf],
    ] as const) {
      c.left = (-half * (w - sidebar)) / h
      c.right = (half * (w + sidebar)) / h
      c.top = half
      c.bottom = -half
      c.updateProjectionMatrix()
    }
    renderer.setSize(w, h, false)
  }
  let prepared = false
  const previewUrls: string[] = []
  function photographs() {
    const queue = groups.filter((g) => !!product(g.name))
    const images: Record<string, string> = {}
    const thumbCanvas = document.createElement('canvas')
    thumbCanvas.width = 96
    thumbCanvas.height = 96
    const thumbRenderer = new T.WebGLRenderer({
      canvas: thumbCanvas,
      alpha: true,
      antialias: false,
      preserveDrawingBuffer: true,
      powerPreference: 'low-power',
    })
    thumbRenderer.setPixelRatio(1)
    thumbRenderer.setSize(96, 96, false)
    thumbRenderer.outputColorSpace = T.SRGBColorSpace
    thumbRenderer.toneMapping = T.ACESFilmicToneMapping
    thumbRenderer.toneMappingExposure = 1.06
    const studio = new T.Scene()
    const fill = new T.DirectionalLight(0xfff4de, 2)
    fill.position.set(-2, 5, 4)
    studio.add(fill, new T.HemisphereLight(0xfff9ef, 0xe0be9e, 1.9))
    const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 30)
    const bounds = new T.Box3()
    const center = new T.Vector3()
    const dim = new T.Vector3()
    const camOffset = new T.Vector3(2.5, 3, 9)
    const lambertCache = new WeakMap<T.Material, T.Material>()
    const toThumbMat = (m: T.Material): T.Material => {
      const cached = lambertCache.get(m)
      if (cached) return cached
      if (m instanceof T.MeshStandardMaterial) {
        const lightMat = new T.MeshLambertMaterial({
          color: m.color,
          map: m.map,
          transparent: m.transparent,
          opacity: m.opacity,
          depthWrite: m.depthWrite,
        })
        lambertCache.set(m, lightMat)
        return lightMat
      }
      return m
    }
    const thumbMats: T.Material[] = []
    let idx = 0
    const nextSlice = () => {
      if (disposed) {
        thumbMats.forEach((m) => m.dispose())
        thumbRenderer.dispose()
        return
      }
      if (idx >= queue.length) {
        thumbMats.forEach((m) => m.dispose())
        thumbRenderer.dispose()
        read().preview(images)
        return
      }
      const g = queue[idx++]
      const model = g.clone()
      model.visible = true
      model.position.set(0, 0, 0)
      model.rotation.set(0, 0, 0)
      model.traverse((obj) => {
        if (obj instanceof T.Mesh && !Array.isArray(obj.material)) {
          const nextM = toThumbMat(obj.material)
          if (nextM !== obj.material) {
            if (!thumbMats.includes(nextM)) thumbMats.push(nextM)
            obj.material = nextM
          }
        }
      })
      studio.add(model)
      bounds.setFromObject(model)
      bounds.getCenter(center)
      bounds.getSize(dim)
      const r = Math.max(dim.x + dim.z * 0.25, dim.y + dim.z * 0.38) * 0.57
      cam.left = -r
      cam.right = r
      cam.top = r
      cam.bottom = -r
      cam.position.copy(center).add(camOffset)
      cam.lookAt(center)
      cam.updateProjectionMatrix()
      thumbRenderer.render(studio, cam)
      studio.remove(model)
      thumbCanvas.toBlob(
        (blob) => {
          if (blob && !disposed) {
            const url = URL.createObjectURL(blob)
            previewUrls.push(url)
            images[g.name] = url
          }
          window.setTimeout(() => requestAnimationFrame(nextSlice), 48)
        },
        'image/webp',
        0.86,
      )
    }
    window.setTimeout(() => requestAnimationFrame(nextSlice), 64)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  if (panel) observer.observe(panel)
  resize()
  const ray = new T.Raycaster()
  const pickNdc = new T.Vector2()
  const pickPlane = new T.Plane(new T.Vector3(0, 1, 0), -0.1)
  const pickPoint = new T.Vector3()
  const pickBox = new T.Box3()
  const bubbleOffset = new T.Vector3(0, 1.55, 0)
  const bubbleProj = new T.Vector3()
  function aim(e: PointerEvent) {
    const r = canvas.getBoundingClientRect()
    pickNdc.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2)
    ray.setFromCamera(pickNdc, activeCam)
  }
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  const hops = [-10, -10]
  const stroked = [-10, -10]
  let stroke: { id: number; index: number; x: number; y: number } | undefined
  let pointer: number | null = null
  let doorPointer: { id: number; x: number; y: number; zone: Zone; sideRoom?: Room } | null = null
  let doorCooldown = 0
  let lastRoom: Room = read().room
  function drag(e: PointerEvent) {
    if (doorPointer?.id === e.pointerId) {
      if (Math.hypot(e.clientX - doorPointer.x, e.clientY - doorPointer.y) >= 12) {
        doorPointer = null
      }
      return
    }
    if (stroke?.id === e.pointerId) {
      if (Math.hypot(e.clientX - stroke.x, e.clientY - stroke.y) >= 16) {
        const v = read()
        if (v.touch && !v.encounter && !v.draft) {
          stroked[stroke.index] = t
          v.touch(stroke.index, true)
        }
        stroke = undefined
      }
      return
    }
    if (pointer !== e.pointerId) return
    aim(e)
    pickPlane.constant = -0.1
    const point = ray.ray.intersectPlane(pickPlane, pickPoint)
    if (point) read().move(point.x, point.z)
  }
  function pick(e: PointerEvent) {
    aim(e)
    const v = read()
    if (v.encounter) {
      pickPlane.constant = -0.13
      const floor = ray.ray.intersectPlane(pickPlane, pickPoint)
      if (v.encounter.walk && floor) v.moveHands([floor.x, floor.z])
      return
    }
    if (v.draft) {
      pointer = e.pointerId
      canvas.setPointerCapture(pointer)
      drag(e)
      return
    }
    // Prioritize active door hit (front door or side room doors) before actor/floor in live mode.
    if (!v.editing) {
      if (v.onDoor) {
        const activeDoor =
          activeZone === 'outdoor'
            ? outdoor.exteriorArt.doorAnchor
            : indoor.doorArt.root.visible
              ? indoor.doorArt.doorAnchor
              : null
        if (activeDoor && ray.intersectObject(activeDoor, false).length > 0) {
          doorPointer = { id: e.pointerId, x: e.clientX, y: e.clientY, zone: activeZone }
          return
        }
      }
      if (activeZone === 'indoor' && v.onRoomDoor) {
        const sideHits = ray.intersectObjects(indoor.sideDoorHits(), false)
        const targetRoom = sideHits[0]?.object.userData.targetRoom as Room | undefined
        if (targetRoom) {
          doorPointer = { id: e.pointerId, x: e.clientX, y: e.clientY, zone: activeZone, sideRoom: targetRoom }
          return
        }
      }
    }
    if (v.touch) {
      const index = actors.findIndex(
        (a) =>
          a.paper?.root.parent === activeScene &&
          a.paper.root.visible &&
          a.paper.cutout.visible &&
          ray.intersectObject(a.paper.mesh, false).length > 0,
      )
      if (index >= 0) {
        stroke = { id: e.pointerId, index, x: e.clientX, y: e.clientY }
        canvas.setPointerCapture(e.pointerId)
        v.touch(index)
        hops[index] = t
        return
      }
    }
    // Furniture hits exist ONLY in the indoor scene. Coarse Box3 filter skips triangle raycasts on floor clicks.
    const hit =
      activeZone === 'indoor'
        ? ray
            .intersectObjects(
              groups.filter((g) => {
                if (!g.visible) return false
                pickBox.setFromObject(g)
                return ray.ray.intersectsBox(pickBox)
              }),
              true,
            )
            .find((h) => !(h.object as T.Mesh).geometry?.type.includes('Circle'))
        : undefined
    if (hit) {
      let node = hit.object
      while (node.parent && node.parent !== scene) node = node.parent
      if (v.editing) {
        v.select(node.name as Item)
        pointer = e.pointerId
        canvas.setPointerCapture(pointer)
      } else if (pieces.includes(node.name as Piece)) v.choose(node.name as Piece)
      else v.select(node.name as Item)
    } else if (!v.editing) {
      pickPlane.constant = activeZone === 'outdoor' ? 0.17 : -0.1
      const point = ray.ray.intersectPlane(pickPlane, pickPoint)
      if (point && canWalk(activeZone, v.room, { x: point.x, z: point.z }, !!v.home.expanded)) {
        v.walk(point.x, point.z)
      }
    }
  }
  const finishDoor = (e: PointerEvent) => {
    if (!doorPointer || doorPointer.id !== e.pointerId) return
    const dp = doorPointer
    doorPointer = null
    if (dp.zone !== activeZone) return
    if (Math.hypot(e.clientX - dp.x, e.clientY - dp.y) >= 12) return
    aim(e)
    const v = read()
    if (v.editing || v.draft || v.encounter) return
    if (dp.sideRoom && v.onRoomDoor) {
      const sideHits = ray.intersectObjects(indoor.sideDoorHits(), false)
      const targetRoom = sideHits[0]?.object.userData.targetRoom as Room | undefined
      if (targetRoom === dp.sideRoom) {
        doorCooldown = t + 1.4
        v.onRoomDoor(targetRoom)
      }
      return
    }
    if (!v.onDoor) return
    const activeDoor =
      activeZone === 'outdoor'
        ? outdoor.exteriorArt.doorAnchor
        : indoor.doorArt.root.visible
          ? indoor.doorArt.doorAnchor
          : null
    if (activeDoor && ray.intersectObject(activeDoor, false).length > 0) {
      doorCooldown = t + 1.4
      v.onDoor('mesh')
    }
  }
  const release = (e: PointerEvent) => {
    if (doorPointer?.id === e.pointerId) doorPointer = null
    if (stroke?.id === e.pointerId) stroke = undefined
    if (pointer === e.pointerId) pointer = null
  }
  canvas.addEventListener('pointerdown', pick)
  canvas.addEventListener('pointermove', drag)
  canvas.addEventListener('pointerup', finishDoor)
  canvas.addEventListener('lostpointercapture', release)
  let disposed = false
  const cast = profiles.map((p) => p.species)
  for (const group of ['walk', 'run', 'sleep']) poses.preload(group, cast)
  // Preload directional walk sheets ahead of time so the first ArrowLeft/ArrowRight/click never stalls on sprite slicing.
  for (const dir of ['walk-front', 'walk-back', 'walk-left', 'walk-right']) poses.get(dir)
  for (const id of cast) {
    poses.get('walk-diag-' + id)
    if (isNewAnimal(id)) poses.get('cozy')
    else {
      poses.get('dining')
      poses.get(id + '-sofa')
    }
  }
  const actors = profiles.map((p, i) => {
    const gear = wear.actor(),
      shadow = shade(scene, 0, 0.13, 0, 0.93, 0.48)
    const actor = {
      biteLean: 0,
      gear,
      shadow,
      paper: null as ReturnType<typeof createPaper> | null,
      map: null as T.Texture | null,
      x: i ? 1 : -1,
      z: 0.08,
      y: 0.13,
      rest: 0,
      target: '',
      stop: null as [number, number] | null,
      route: [] as [number, number][],
    }
    void poses.actorSheet(p.species).then((sheet) => {
      if (disposed) {
        sheet.map.dispose()
        return
      }
      actor.map = sheet.map
      actor.paper = createPaper(sheet, figureHeights[p.species], cam, book, p.species, poses)
      activeScene.add(actor.paper.root)
    })
    return actor
  })
  const syncActiveZone = (nextZone: Zone, frame: View) => {
    if (nextZone === activeZone) return
    const prevPort = activeZone === 'outdoor' ? outdoor : indoor
    const nextPort = nextZone === 'outdoor' ? outdoor : indoor
    prevPort.deactivate()
    activeZone = nextZone
    activeScene = nextPort.scene
    activeCam = nextPort.camera
    doorCooldown = t + 1.5
    // Clear all transient input, drag, and walk state so actors never walk across zone boundaries.
    heldKeys.clear()
    keyVx = 0
    keyVz = 0
    stroke = undefined
    pointer = null
    doorPointer = null
    story = undefined
    // Move shared actor roots and shadows into the active scene only.
    actors.forEach((a, i) => {
      a.route = []
      a.stop = null
      a.target = ''
      a.rest = 0
      const anchor = frame.actorAnchors?.[i as 0 | 1]
      const decoded = decodeStep(frame.home.steps?.[i as 0 | 1], !!frame.home.expanded)
      if (anchor) {
        a.x = anchor.x
        a.z = anchor.z
      } else if (decoded && decoded.zone === activeZone) {
        a.x = decoded.x
        a.z = decoded.z
      } else if (activeZone === 'outdoor') {
        a.x = i === 0 ? -0.5 : 0.5
        a.z = 5.25
      } else {
        a.x = i === 0 ? -0.5 : 0.5
        a.z = 2.95
      }
      if (a.paper) activeScene.add(a.paper.root)
      activeScene.add(a.shadow)
      activeScene.add(hatHooks[i])
      steps.feet[i].ready = false
    })
    const focusActor = actors[frame.role]
    nextPort.activate(
      activeZone === 'outdoor'
        ? { zone: 'outdoor', room: 'living', x: focusActor.x, z: focusActor.z }
        : { zone: 'indoor', room: frame.room, x: focusActor.x, z: focusActor.z },
    )
    renderer.shadowMap.needsUpdate = true
  }
  let lastHandKey = 0
  const moveKeys = new Set(['ArrowRight', 'KeyD', 'ArrowLeft', 'KeyA', 'ArrowDown', 'KeyS', 'ArrowUp', 'KeyW'])
  const heldKeys = new Set<string>()
  let keyMoved = 0
  let keyVx = 0,
    keyVz = 0
  let keyStartDir: readonly [number, number] = [0, 0]
  const keyDir = () => {
    const dx =
      Number(heldKeys.has('ArrowRight') || heldKeys.has('KeyD')) -
      Number(heldKeys.has('ArrowLeft') || heldKeys.has('KeyA'))
    const dz =
      Number(heldKeys.has('ArrowDown') || heldKeys.has('KeyS')) -
      Number(heldKeys.has('ArrowUp') || heldKeys.has('KeyW'))
    const len = Math.max(1, Math.hypot(dx, dz))
    return [dx / len, dz / len] as const
  }
  const syncHomeWalk = (v: ReturnType<typeof read>, dx = 0, dz = 0) => {
    const a = actors[v.role]
    const x = Math.round((a.x + dx) * 20) / 20,
      z = Math.round((a.z + dz) * 20) / 20
    if (canWalk(activeZone, v.room, { x, z }, !!v.home.expanded)) v.walk(x, z)
  }
  const keys = (e: KeyboardEvent) => {
    const v = read()
    if (v.encounter && !v.encounter.walk) return
    if (
      e.altKey ||
      e.metaKey ||
      e.ctrlKey ||
      e.isComposing ||
      v.draft ||
      document.querySelector(':popover-open,input:focus,textarea:focus')
    )
      return
    if (!moveKeys.has(e.code)) return
    e.preventDefault()
    if (v.encounter?.walk) {
      const dx =
        Number(['ArrowRight', 'KeyD'].includes(e.code)) - Number(['ArrowLeft', 'KeyA'].includes(e.code))
      const dz = Number(['ArrowDown', 'KeyS'].includes(e.code)) - Number(['ArrowUp', 'KeyW'].includes(e.code))
      if (e.repeat && performance.now() - lastHandKey < 70) return
      lastHandKey = performance.now()
      const [x, z] = sampleWalk(v.encounter.walk, Date.now() + v.clockOffset).center
      v.moveHands([x + dx * 0.42, z + dz * 0.42])
      return
    }
    if (e.repeat || heldKeys.has(e.code)) return
    heldKeys.add(e.code)
    if (heldKeys.size === 1) {
      keyMoved = 0
      keyStartDir = keyDir()
    }
  }
  const keyUp = (e: KeyboardEvent) => {
    if (!heldKeys.delete(e.code)) return
    if (!heldKeys.size) {
      const v = read()
      if (!v.draft && !v.encounter) {
        if (keyMoved < 0.25) syncHomeWalk(v, keyStartDir[0] * 0.5, keyStartDir[1] * 0.5)
        else syncHomeWalk(v)
      }
    }
  }
  const clearKeys = () => {
    heldKeys.clear()
    keyVx = keyVz = 0
  }
  window.addEventListener('keydown', keys)
  window.addEventListener('keyup', keyUp)
  window.addEventListener('blur', clearKeys)
  let last = performance.now(),
    t = 0,
    theme = '',
    period = '',
    shadowKey = '',
    envKey = '',
    souvenirKey = '',
    tankKey = '',
    planKey = '',
    cachedPlan: Spot[] = [],
    wasWet = true,
    wasSpeaker = true,
    lastArrived = ''
  const lastDomSync = [0, 0]
  const aquariumIndex = names.indexOf('aquarium')
  const placed = new Map<T.Group, { key: string; start: number }>()
  function pop(g: T.Group, key: string, preview = false) {
    if (preview || reduced.matches) {
      g.scale.setScalar(1)
      return
    }
    let previous = placed.get(g)
    if (!previous || previous.key !== key) {
      previous = { key, start: previous && key ? t : -10 }
      placed.set(g, previous)
    }
    const u = Math.min(1, (t - previous.start) / 0.4)
    const scale = 1 - 0.23 * (1 - u) ** 2 * Math.cos(2 * Math.PI * u)
    g.scale.setScalar(scale)
  }
  const at = (piece: Item) => groups[names.indexOf(piece)].position
  const encounter = createEncounter()
  const idle = idleTogether('living')
  let nextStory = 18,
    storyIndex = 0
  let story: { memory: Recall; actor: number; started: number; arrived?: number } | undefined
  renderer.setAnimationLoop(() => {
    const stamp = performance.now(),
      dt = Math.min(0.033, (stamp - last) / 1000)
    last = stamp
    t += dt
    const frame = read()
    const { home, where, selected, outfits, period: time, room, draft, invalid } = frame
    const delivery =
      frame.delivery &&
      frame.delivery.id !== lastFound &&
      !frame.encounter &&
      !(where[frame.role] === 'bed' && actors[frame.role].rest > 0.45) &&
      !document.hidden &&
      !canvas.closest('dialog')?.querySelector('dialog[open], :popover-open')
        ? frame.delivery
        : undefined
    const canTell = (i: number) =>
      home.activities[i] === 'auto' &&
      !home.steps?.[i as 0 | 1] &&
      where[i] !== 'bed' &&
      where[i] !== 'table' &&
      where[i] !== 'tv'
    if (
      !frame.recall.length ||
      delivery ||
      frame.encounter ||
      document.hidden ||
      (story && (!canTell(story.actor) || !frame.recall.some((m) => m.key === story?.memory.key)))
    ) {
      story = undefined
      nextStory = Math.max(nextStory, t + 8)
    } else if (story || t >= nextStory) {
      if (canvas.closest('dialog')?.querySelector('dialog[open], :popover-open') || where.includes('tv')) {
        story = undefined
        nextStory = t + 8
      } else if (story) {
        if (t - story.started > 10 || (story.arrived && t - story.arrived > 3.25)) story = undefined
      } else if (frame.speaker === null) {
        const speaker = canTell(storyIndex % 2) ? storyIndex % 2 : 1 - (storyIndex % 2)
        if (canTell(speaker)) {
          const memory = frame.recall[storyIndex % frame.recall.length]
          story = { memory, actor: speaker, started: t }
          storyIndex++
          nextStory = t + 80 + Math.random() * 50
        } else nextStory = t + 6
      }
    }
    const age = t - discoveryTime
    const showing =
      age < 2.12 && frame.speaker === discoverer && !frame.encounter && room === 'living' && !frame.outside
    if (!showing) {
      parcel.visible = !!delivery?.wrap
      envelope.visible = !!delivery && !delivery.wrap
      twinkle.visible = !!delivery
    }
    if (showing && (parcel.visible || envelope.visible)) {
      const prop = parcel.visible ? parcel : envelope
      const lift = reduced.matches ? 1 : T.MathUtils.smoothstep(age, 0, 0.42)
      const scale = reduced.matches ? 1 : 1 + 0.23 * lift - 1.23 * T.MathUtils.smoothstep(age, 1.74, 2.12)
      prop.position.set(0.58 + 0.45 * lift, -0.035 + 0.62 * lift, 3.69 - 0.58 * lift)
      prop.scale.setScalar(scale)
      twinkle.scale.setScalar(scale)
      twinkle.position.copy(prop.position)
      twinkle.position.y += 1.05
    } else if (delivery) {
      twinkle.scale.setScalar(1)
      const prop = delivery.wrap ? parcel : envelope
      prop.scale.setScalar(1)
      prop.position.set(0.58, -0.035, 3.69)
      prop.rotation.x = delivery.wrap ? 0 : -0.42
      twinkle.position.set(0.58, 0.93 + (reduced.matches ? 0 : 0.067 * Math.sin(t * 4)), 3.69)
      if (delivery.wrap) {
        paperWrap.color.set({ peach: 0xff9e89, mint: 0x83dbbb, sky: 0x8ecbff }[delivery.wrap.paper])
        ribbon.color.set({ berry: 0xc63557, honey: 0xffbb32, lilac: 0xa56aca }[delivery.wrap.ribbon])
      }
    }
    yardBlossoms.visible = frame.season === '봄' || frame.season === '여름'
    const colors = palette[frame.season]
    petals.color.setHex(colors[0])
    accents.color.setHex(colors[1])
    const count = room === 'living' && yardBlossoms.visible ? Math.min(10, frame.memories) : 0
    blooms[0].count = Math.ceil(count / 2) * 5
    blooms[1].count = Math.floor(count / 2) * 5
    blooms[2].count = count
    const bottle = frame.bottle
    const jarSlot = frame.shelf.indexOf('bottle')
    ledge.visible = room === 'living' && jarSlot >= 0
    if (ledge.visible) {
      ledge.position.set(shelfX[jarSlot], 1.56, -2.68)
      ledge.scale.setScalar(jarSlot === 0 || jarSlot === 9 ? 0.86 : 0.65)
    }
    extension.visible = room === 'living' && !!(frame.shelf[0] || frame.shelf[9])
    fillings.forEach((g, i) => (g.visible = bottle?.[0] === i))
    trimPieces.forEach((g, i) => (g.visible = bottle?.[1] === i))
    syncActiveZone(frame.zone, frame)
    if (canvas.dataset.zone !== activeZone) canvas.dataset.zone = activeZone
    if (room !== lastRoom) {
      lastRoom = room
      doorCooldown = t + 1.4
      if (activeZone === 'indoor') {
        const a = actors[frame.role]
        const anchor = frame.actorAnchors?.[frame.role]
        const decoded = decodeStep(home.steps?.[frame.role], !!home.expanded)
        if (anchor) {
          a.x = anchor.x
          a.z = anchor.z
        } else if (decoded && decoded.zone === 'indoor' && decoded.room === room) {
          a.x = decoded.x
          a.z = decoded.z
        }
        a.route = []
        a.stop = null
        a.target = ''
        steps.feet[frame.role].ready = false
        indoor.activate({ zone: 'indoor', room, x: a.x, z: a.z })
      }
    }
    const raining = where.includes('rain')
    if (activeZone === 'indoor') {
      indoor.setRoom(room, !!home.expanded)
      indoor.doorArt.update(dt)
    } else {
      outdoor.exteriorArt.update(dt)
      outdoor.updateLighting(time)
      outdoor.updateLighthouse(t, time, reduced.matches)
      outdoor.updateWeather(t, dt, frame.season, raining, reduced.matches)
      outdoor.updateIslandTier(sanitizeIslandTier(home.islandTier))
      outdoor.syncYardProps(home.yardProps)
    }
    if (activeZone === 'outdoor') {
      yardObjects.forEach((g, i) => {
        g.visible = !!((home.yard ?? 3) & (1 << i))
        const spot = home.yardSpots?.[i] ?? initialYard[i]
        g.position.set(spot.x, -0.2, spot.z)
        g.rotation.y = (-spot.turn * Math.PI) / 2
        pop(g, (home.yard ?? 3) & (1 << i) ? [spot.x, spot.z, spot.turn].join() : '')
      })
    }
    const follow = actors[frame.role]
    if (activeZone === 'outdoor') {
      outdoor.trackCamera(follow.x, follow.z, dt)
    } else {
      indoor.trackCamera(draft ? draft.x : follow.x, dt)
    }
    if (theme !== home.theme + room) {
      theme = home.theme + room
      const [a, b, c] = {
        peach: [0xe58880, 0xffe1c5, 0xf8b4a6],
        mint: [0x579f88, 0xe0f3d6, 0x9fd4bf],
        violet: [0x9981c0, 0xefe5ff, 0xcab5e2],
      }[home.theme]
      fabric.color.set(a)
      wall.color
        .set(b)
        .lerp(new T.Color(room === 'bedroom' ? 0xc5bef5 : 0xc2e0d2), room === 'living' ? 0 : 0.55)
      trim.color.set(c)
    }
    if (period !== time) {
      period = time
      glass.color.set(time === 'night' ? 0x596596 : time === 'dusk' ? 0xffba9a : 0xafe4fa)
      ;(sun.material as T.MeshBasicMaterial).color.set(time === 'night' ? 0xfffbe7 : 0xffda80)
    }
    const nextShadow = [room, home.revision, draft?.item, draft?.x, draft?.z, draft?.turn, time].join(':')
    if (nextShadow !== shadowKey) {
      shadowKey = nextShadow
      renderer.shadowMap.needsUpdate = true
    }
    lighting.update(time, dt, where.includes('rain'))
    const nextPlanKey = [
      home.revision ?? 0,
      home.expanded ? 1 : 0,
      home.layout.join(','),
      home.places?.length ?? 0,
    ].join(':')
    if (nextPlanKey !== planKey) {
      planKey = nextPlanKey
      cachedPlan = positions(home)
    }
    const plan = cachedPlan
    const nextSouvenirKey = [
      room,
      frame.shelf.join(','),
      home.marks ? Object.entries(home.marks).map(([k, v]) => k + v).join(',') : '',
    ].join(':')
    if (nextSouvenirKey !== souvenirKey) {
      souvenirKey = nextSouvenirKey
      for (const { g, base, key } of souvenirs) {
        const mark = home.marks?.[key]
        const slot = frame.shelf.indexOf(key)
        g.visible = room === 'living' && !!mark && slot >= 0
        if (g.visible) {
          g.position.x = shelfX[slot]
          g.scale.setScalar(1.19)
        }
        base.material = mark === 3 ? glow : mat(honey)
      }
    }
    for (const g of groups) {
      const spot = draft && draft.item === g.name ? draft : plan.find((p) => p.item === g.name)
      g.visible = spot?.room === room
      pop(g, spot ? [spot.room, spot.x, spot.z, spot.turn].join() : '', draft?.item === g.name)
      if (!spot) continue
      g.position.set(spot.x, 0, spot.z)
      g.rotation.y = (spot.turn * Math.PI) / 2
    }
    if (activeZone === 'indoor' && groups[aquariumIndex].visible) {
      const meals = home.fish?.meals ?? 0
      const nextTankKey = [meals, home.tank?.join(',') ?? '', home.decorTank?.join(',') ?? ''].join(':')
      if (nextTankKey !== tankKey) {
        tankKey = nextTankKey
        tankDecor.forEach((items, i) =>
          items.forEach((obj, k) => {
            obj.visible = home.decorTank?.[i] === k + 1
          }),
        )
        shoal.forEach((fish, j) => {
          const specimen = byId.get(home.tank?.[j] ?? '')
          fish.visible = home.tank?.length ? !!specimen : meals >= j * 3
          bodies[j].material = mat(specimen?.tint ?? [0xff9548, milk, rose][j])
        })
      }
      shoal.forEach((fish, j) => {
        if (!fish.visible) return
        const u = t * 1.34 + j * 2
        const specimen = byId.get(home.tank?.[j] ?? '')
        fish.position.set(
          0.57 * Math.sin(u),
          (home.tank?.length === 1 ? 1.41 : 1.21 + j * 0.21) + 0.08 * Math.sin(u * 2),
          0.49,
        )
        const scale = (specimen?.legendary ? 1.42 : specimen ? 1.02 : 0.77) + 0.065 * Math.min(6, meals)
        fish.scale.set(scale * Math.sign(Math.cos(u)), scale, 1)
      })
    }
    const speakerPlaying = activeZone === 'indoor' && where.includes('speaker')
    if (speakerPlaying || wasSpeaker) {
      wasSpeaker = speakerPlaying
      notes.forEach((note, j) => {
        note.visible = speakerPlaying
        if (!speakerPlaying) return
        const u = (t * 0.7 + j / 3) % 1
        note.position.set(0.42 * Math.sin(t * 3 + j * 2), 1.15 + u * 1.35, 0.14)
        note.scale.setScalar(Math.sin(Math.PI * u))
      })
    }
    tv.visible = groups[names.indexOf('windowSeat')].visible && where.includes('tv')
    pictures.forEach((picture, i) => {
      picture.update(frame.frames[i]?.image, room === 'living' && !tv.visible)
      wallDecor[i].visible = !canvas.dataset['frame' + i]
    })
    shelfWall.visible = room === 'living' && !tv.visible
    bedroom.visible = room === 'bedroom' && !tv.visible
    kitchen.visible = room === 'kitchen' && !tv.visible
    if (tv.visible) broadcast(t)
    const wet = room === 'living' && where.includes('rain')
    viewStars.visible = time === 'night' && !wet
    if (viewStars.visible && !reduced.matches) {
      starlight.color.setHex(Math.sin(t * 2.6) > 0 ? 0xfff6cf : 0xffe4a0)
    }
    clouds.visible = time !== 'night'
    if (clouds.visible && !reduced.matches) {
      clouds.position.x = Math.sin(t * 0.22) * 0.42
    }
    const nextEnvKey = [frame.season, time, wet ? 1 : 0].join(':')
    if (nextEnvKey !== envKey) {
      envKey = nextEnvKey
      sun.visible = !wet
      if (time === 'dusk') {
        sun.position.set(0.86, 2.38, -2.99)
        sunMat.color.setHex(0xffb86b)
      } else if (time === 'night') {
        sun.position.set(0.64, 3.04, -2.99)
        sunMat.color.setHex(0xfffbe7)
      } else {
        sun.position.set(0.72, 2.98, -2.99)
        sunMat.color.setHex(0xffe791)
      }
      // Sync window outdoor hills & trees with current season
      const seasonView =
        frame.season === '봄'
          ? [0x7eb8a2, 0x8cc27e, 0xf2b5c8, 0x548d72, 0xf5b9cb]
          : frame.season === '가을'
            ? [0x9e8468, 0xc98b54, 0xe0a958, 0x9b533b, 0xd88342]
            : frame.season === '겨울'
              ? [0xaec4d4, 0xdce8f0, 0xeef5fa, 0x52737c, 0x7c9ca6]
              : [0x75ac9d, 0x80ab79, 0xb1cd78, 0x427b6d, 0x80ab79]
      winHillBackMat.color.setHex(seasonView[0])
      winHillFrontMat.color.setHex(seasonView[1])
      winHillAltMat.color.setHex(seasonView[2])
      winTreeDarkMat.color.setHex(seasonView[3])
      winTreeLightMat.color.setHex(seasonView[4])
      glass.color.set(
        time === 'night' ? (wet ? 0x5c526e : 0x3b4172) : wet ? 0x7795b3 : time === 'dusk' ? 0xffae88 : 0xa5e0fa,
      )
    }
    if (wet || wasWet) {
      wasWet = wet
      rain.forEach((drop, j) => {
        drop.visible = wet
        if (!wet) return
        drop.position.y = 3.43 - ((t * 1.9 + j * 0.73) % 1.75)
        drop.rotation.z = -0.19
      })
    }
    const active = draft?.item ?? selected
    ring.visible = !!active
    if (active) {
      ring.position.copy(at(active))
      ;(ring.material as T.MeshBasicMaterial).color.set(invalid ? 0xff4355 : 0xfff9ad)
      const [w, d] = draft ? size(draft) : [2.8, 1.9]
      ring.scale.set((w + 0.45) / 3, (d + 0.45) / 3, 1)
      ring.position.y = 0.136
    }
    if (served !== home.meal) {
      served = home.meal
      plate.map?.dispose()
      plate.map = served ? new T.TextureLoader().load(dishImage(served)) : null
      if (plate.map) plate.map.colorSpace = T.SRGBColorSpace
      plate.needsUpdate = true
    }
    for (const dish of dishes) dish.visible = !!plate.map?.image
    chairs.forEach((chair, i) => {
      chair.position.z = Math.abs(Math.sin(table.rotation.y)) > 0.9 ? (i ? 0.3 : -0.3) : 0
    })
    vapor.forEach((v, j) => {
      v.visible = !!home.cooking && groups[names.indexOf('stove')].visible
      const f = (t * 0.6 + j / 3) % 1
      v.position
        .set(-0.47 + Math.sin(f * 7) * 0.12, 2 + f * 0.75, 0)
        .applyQuaternion(groups[0].quaternion)
        .add(at('stove'))
      ;(v.material as T.MeshBasicMaterial).opacity = 0.78 * (1 - f)
    })
    const arrived = ['', '']
    const eligible = frame.idleAllowed && !heldKeys.size && !reduced.matches && !story && !frame.encounter &&
      !delivery && !showing && frame.speaker === null && !document.hidden && !draft &&
      actors.every((a,i) => a.paper && t - stroked[i] > 3) &&
      !document.querySelector(':popover-open,input:focus,textarea:focus')
    let gathering = false
    const spontaneous = idle(dt, eligible, poses, profiles, actors.map(a => [a.x,a.z]), plan, [], () => { gathering = true })
    const meeting = spontaneous ?? encounter(
      read().encounter,
      Date.now() + read().clockOffset,
      poses,
      profiles,
      actors.map((a) => [a.x, a.z]),
      plan,
      [],
    )
    const respond = !reduced.matches && !draft && !frame.shopping
    actors.forEach((a, i) => {
      steps.feet[i].speed = 0
      const paper = a.paper
      if (!paper) return
      if (meeting) {
        const f = meeting(i)
        if (spontaneous || read().encounter?.walk) {
          a.x = f.x
          a.z = f.z
          a.y = 0.13
          a.target = ''
          a.route = []
          a.stop = null
          a.rest = 0
        }
        bedding.tuck(i, false, t, dt)
        paper.cutout.visible = true
        paper.root.visible = f.visible
        steps.track(i, f.drawX, 0.13, f.z, dt, respond && f.visible && !!frame.encounter?.walk)
        const result = paper.update({
          time: t,
          dt,
          reduced: reduced.matches,
          moving: false,
          heading: 0,
          focus: false,
          jump: 0,
          greeting: -1,
          scale: 1,
          ...f.motion,
        })
        paper.root.position.set(f.drawX, 0.13 + result.lift, f.z)
        paper.mesh.renderOrder = 3 + f.z * 0.1 + f.order
        a.shadow.visible = true
        a.shadow.position.set(f.x, 0.136, f.z)
        a.shadow.scale.x = 0.68
        a.gear.set(outfits[i])
        a.gear.animate(
          paper,
          actors[f.host].paper?.cutout ?? paper.cutout,
          profiles[i].species,
          result.art,
          f.action,
          i ? 1 : -1,
          f.x,
          f.z,
          0xffffff,
          buttons[i],
        )
        Object.assign(buttons[i].dataset, {
          motion: f.action,
          frame: result.frame,
          location: [f.x.toFixed(2), f.z.toFixed(2)].join(','),
          artHeight: result.artHeight.toFixed(3),
        })
        return
      }
      const seeking = !!delivery && i === frame.role
      const celebrating =
        i === discoverer &&
        t - discoveryTime < 2.15 &&
        !frame.encounter &&
        room === 'living' &&
        !home.steps?.[i as 0 | 1]
      const looking = story?.actor === i ? story : undefined
      const action = seeking || celebrating || looking || gathering ? null : where[i],
        name = action === 'tv' ? 'windowSeat' : action === 'rain' ? null : action,
        group = name ? groups[names.indexOf(name)] : null,
        spot = group?.position,
        side = i ? 1 : -1
      const anchor = frame.actorAnchors?.[i as 0 | 1]
      const rawStep = home.steps?.[i as 0 | 1]
      const decodedStep = decodeStep(rawStep, !!home.expanded)
      // Never let a temporary indoor start anchor override an explicit furniture activity (e.g. sofa, bed, table, stove)!
      const useAnchor = !!anchor && (activeZone === 'outdoor' || (!action && home.activities[i as 0 | 1] === 'auto'))
      const manual =
        seeking || celebrating
          ? { room, x: 0, z: 3 }
          : looking
            ? { room, x: looking.memory.x, z: -0.65 }
            : useAnchor
              ? { room: activeZone === 'outdoor' ? ('living' as const) : room, x: anchor.x, z: anchor.z }
              : decodedStep && decodedStep.zone === activeZone
                ? { room: decodedStep.room, x: decodedStep.x, z: decodedStep.z }
                : undefined
      const roleAllowed = frame.visibleRoles ? frame.visibleRoles[i as 0 | 1] : true
      const visible =
        roleAllowed &&
        (activeZone === 'outdoor'
          ? !!(useAnchor || (decodedStep && decodedStep.zone === 'outdoor'))
          : manual
            ? manual.room === room
            : decodedStep && decodedStep.zone === 'outdoor'
              ? false
              : action === 'rain'
                ? room === 'living'
                : group
                  ? group.visible
                  : room === 'living')
      paper.root.visible = visible
      a.shadow.visible = visible
      hatHooks[i].visible = visible
      buttons[i].disabled = !visible
      if (!visible) {
        steps.feet[i].ready = false
        bedding.tuck(i, false, t, dt)
        return
      }
      const dining = name === 'table'
      const seated = dining || name === 'bed' || name === 'windowSeat' || name === 'pouf'
      const theta = group?.rotation.y ?? 0,
        offset = name === 'bed' ? 0.48 : name === 'pouf' ? 0.23 : seated ? 0.74 : 1.22
      // Keep each seat fixed as the other character joins. Stagger side-on billboards.
      const across = Math.cos(theta)
      const depth = Math.sin(theta)
      const sofa = name === 'windowSeat'
      const lateral = dining
        ? chairs[i].position.x
        : side * (name === 'pouf' ? 0.28 : name === 'bed' ? pillowX : sofa ? 0.51 : 0.73)
      const forward = dining
        ? chairs[i].position.z
        : sofa && Math.abs(depth) > 0.9
          ? 0.25 + side * 0.44
          : offset
      const seatX = across * lateral + depth * forward
      const x = dining
          ? table.position.x + seatX
          : spot
            ? T.MathUtils.clamp(spot.x + depth * forward + across * lateral, -7.9, 7.9)
            : side * 0.84,
        z = dining
          ? table.position.z + across * forward - depth * lateral
          : spot
            ? T.MathUtils.clamp(spot.z + across * forward - depth * lateral, -2.64, 3.02)
            : action === 'rain'
              ? -1.05
              : -0.1
      // Walk along the two clear aisles, crossing rows through the gaps between furniture.
      const keyDriving = i === frame.role && heldKeys.size > 0 && !draft && !frame.encounter
      const keyCoasting =
        i === frame.role && !keyDriving && !draft && !frame.encounter && Math.hypot(keyVx, keyVz) > 0.08
      const target = [activeZone, room, name, x, z, manual?.x, manual?.z, home.revision, !!draft].join(':')
      if (!keyDriving && !keyCoasting && target !== a.target) {
        a.target = target
        a.stop = null
        const goal = plan.find((s) => s.item === name)
        if (manual) {
          if (Math.hypot(manual.x - a.x, manual.z - a.z) < 0.16) {
            a.route = []
            a.stop = [manual.x, manual.z]
          } else {
            a.route = walkTo(plan, { ...manual, item: 'table', turn: 0 }, [a.x, a.z], side, true, activeZone)
            a.stop = a.route.pop()!
          }
        } else if (goal && seated && !draft && activeZone === 'indoor') {
          const front = dining ? 0.95 : name === 'bed' ? 1.34 : 1.11
          a.route = walkTo(
            plan,
            { ...goal, x: x + depth * (front - forward), z: z + across * (front - forward) },
            [a.x, a.z],
            side,
            true,
            'indoor',
          )
        } else if (product(name) && goal && !draft && name !== 'pouf' && activeZone === 'indoor') {
          a.route = walkTo(plan, goal, [a.x, a.z], side, false, 'indoor')
          a.stop = a.route.pop()!
        } else if (activeZone === 'outdoor') {
          a.route = []
          a.stop = [a.x, a.z]
        } else {
          const front = a.z > 0.52,
            toFront = z > 0.52
          const lane = front ? 2.86 : -0.6,
            exit = toFront ? 2.86 : -0.6
          a.route = []
          if (Math.abs(a.x - x) > 0.12 || front !== toFront) {
            a.route.push([a.x, lane])
            if (front !== toFront) {
              const gap = a.x + x < 0 ? -1.62 : 1.62
              a.route.push([gap, lane], [gap, exit])
            }
            a.route.push([x, exit])
          }
        }
      }
      let dx = 0,
        dz = 0,
        dist = 0,
        step = 1,
        running = false,
        moving = false
      const [tx, tz] = a.route[0] ?? a.stop ?? [x, z]
      const mount = seated && !a.route.length && !manual && !keyDriving && !keyCoasting
      if (keyDriving || keyCoasting) {
        const [kdx, kdz] = keyDriving ? keyDir() : [0, 0]
        const dampRate = keyDriving ? 18 : 22
        keyVx = T.MathUtils.damp(keyVx, kdx * 3.25, dampRate, dt)
        keyVz = T.MathUtils.damp(keyVz, kdz * 3.25, dampRate, dt)
        const coastStopped = !keyDriving && Math.hypot(keyVx, keyVz) <= 0.08
        if (coastStopped) keyVx = keyVz = 0
        const obstacles =
          activeZone === 'outdoor'
            ? []
            : plan
                .filter((s) => s.room === room)
                .map((s) => ({ s, extent: size(s) }))
                .filter(
                  ({ s, extent: [w, d] }) =>
                    !(Math.abs(a.x - s.x) < w / 2 + 0.14 && Math.abs(a.z - s.z) < d / 2 + 0.12),
                )
        const canStep = (px: number, pz: number) =>
          canWalk(activeZone, room, { x: px, z: pz }, !!home.expanded) &&
          !obstacles.some(
            ({ s, extent: [w, d] }) =>
              Math.abs(px - s.x) < w / 2 + 0.14 && Math.abs(pz - s.z) < d / 2 + 0.12,
          )
        const nx = a.x + keyVx * dt
        const nz = a.z + keyVz * dt
        let nextX = a.x,
          nextZ = a.z
        if (canStep(nx, nz)) {
          nextX = nx
          nextZ = nz
        } else if (keyVx && canStep(nx, a.z)) {
          nextX = nx
          keyVz = 0
        } else if (keyVz && canStep(a.x, nz)) {
          nextZ = nz
          keyVx = 0
        } else {
          keyVx = keyVz = 0
        }
        dx = nextX - a.x
        dz = nextZ - a.z
        dist = Math.hypot(dx, dz)
        keyMoved += dist
        moving = dist > 0.0005
        a.x = nextX
        a.z = nextZ
        a.route = []
        a.stop = coastStopped ? [a.x, a.z] : null
        a.target = ''
        if (coastStopped) syncHomeWalk(frame)
      } else {
        running =
          !mount && (a.z > 4 || tz > 4) && !!a.stop && Math.hypot(a.x - a.stop[0], a.z - a.stop[1]) > 2
        dx = tx - a.x
        dz = tz - a.z
        dist = Math.hypot(dx, dz)
        step = Math.min(1, (dt * (mount ? 1.65 : running ? 4.25 : 3.25)) / Math.max(0.001, dist))
        moving = dist > 0.035 || a.route.length > 0
        if (step === 1) a.route.shift()
        a.x += dx * step
        a.z += dz * step
      }
      const settling = mount && dist < (dining ? 0.68 : 0.58)
      a.rest = settling ? a.rest + dt : 0
      const climb = T.MathUtils.smoothstep(a.rest, 0, 0.34)
      const ground = 0.13 - 0.29 * T.MathUtils.smoothstep(a.z, 3.42, 4.35) + (a.z > 17.4 ? 0.11 : 0)
      const seatHeight = dining ? 0.645 : name === 'bed' ? 0.97 : name === 'pouf' ? 0.8 : 0.69
      a.y = settling
        ? T.MathUtils.lerp(ground, seatHeight, climb) + 0.175 * Math.sin(climb * Math.PI)
        : T.MathUtils.damp(a.y, ground, 13, dt)
      steps.track(i, a.x, ground, a.z, dt, respond && moving && !settling)
      const destination = !moving && manual ? yardStop(a.x, a.z) : -1
      if (destination >= 0) arrived[i] = 'yard' + destination
      if (!moving && action) arrived[i] = action
      if (looking && !moving && !looking.arrived && Math.hypot(a.x - looking.memory.x, a.z + 0.65) < 1.65) {
        looking.arrived = t
        frame.rememberLine(i, looking.memory.line)
      }
      if (seeking && delivery && !moving && Math.hypot(a.x, a.z - 3) < 0.55) {
        lastFound = delivery.id
        discoveryTime = t
        discoverer = i
        hops[i] = t
        frame.found(delivery.id)
      }
      const pose =
        celebrating && t - discoveryTime > 0.52
          ? 'heart'
          : mount && climb > 0.45
            ? name === 'bed' && a.rest > 0.72 && !moving
              ? 'sleep'
              : 'sit'
            : moving
              ? undefined
              : name === 'speaker'
                ? 'dance'
                : name === 'mirror'
                  ? 'heart'
                  : name === 'pouf'
                    ? 'sit'
                    : name === 'aquarium'
                      ? Math.sin(t * 2 + i) > 0.65
                        ? 'clap'
                        : 'heart'
                      : name === 'lamp'
                        ? 'read'
                        : name === 'drawer'
                          ? 'wave'
                          : name === 'fridge'
                            ? 'laugh'
                            : name === 'cactus'
                              ? 'heart'
                              : action === 'rain'
                                ? 'heart'
                                : name === 'bed'
                                  ? 'sit'
                                  : name === 'windowSeat'
                                    ? 'sit'
                                    : name === 'shelf'
                                      ? 'read'
                                      : name === 'plants'
                                        ? 'heart'
                                        : name === 'stove'
                                          ? Math.sin(t * 4) > 0
                                            ? 'clap'
                                            : 'laugh'
                                          : undefined
      const elapsed = t - hops[i]
      const hop =
        !reduced.matches && !mount && !pose && elapsed < 0.52 ? Math.sin((Math.PI * elapsed) / 0.52) : 0
      const atTable = dining && pose === 'sit'
      const bite = atTable && !!home.meal && !moving && a.rest > 0.9 && (a.rest + i * 1.47) % 3.3 < 1.1
      a.biteLean = T.MathUtils.damp(a.biteLean, bite ? Math.sign(seatX) * 0.052 : 0, 10, dt)
      const result = paper.update({
        time: t + i * 0.5,
        dt,
        moving: moving && !settling,
        manual: !!manual || keyDriving || keyCoasting,
        mood: frame.moods[i],
        partnerX: actors[1-i].paper?.root.visible ? actors[1-i].x-a.x : undefined,
        reduced: reduced.matches,
        admire: !!looking?.arrived && !moving,
        running,
        lean: mount
          ? a.biteLean -
            0.055 * side * Math.sin(climb * Math.PI) +
            0.012 * Math.sin(t * 1.65 + i) +
            (name === 'bed' ? 0.14 * Math.sin(Math.PI * T.MathUtils.smoothstep(a.rest, 0.42, 0.99)) : 0)
          : 0,
        speed: (dist * step) / Math.max(0.001, dt),
        heading: moving ? (dx * step) / Math.max(0.001, dt) : 0,
        depth: moving ? (dz * step) / Math.max(0.001, dt) : 0,
        focus: (name === 'shelf' || name === 'lamp') && !moving,
        pose:
          t - stroked[i] < 1.65 && !moving && !mount && destination < 0
            ? 'heart'
            : destination === 1
              ? 'sit'
              : pose,
        sofa,
        dining: atTable ? (bite ? 'bite' : 'meal') : undefined,
        inward: atTable
          ? (profiles[i].species === 'bear' || profiles[i].species === 'rabbit') === seatX > 0
          : sofa && pose === 'sit'
            ? false
            : undefined,
        jump: hop * 0.43,
        scale: 1 + hop * 0.035 + 0.009 * Math.sin(t * (mount ? 1.9 : 3) + i),
        greeting: -1,
      })
      paper.root.position.set(
        a.x,
        a.y + result.lift + (!moving && name === 'speaker' ? Math.max(0, Math.sin(t * 6.28)) * 0.09 : 0),
        a.z,
      )
      // Walk-to-door auto-triggers (front door <-> yard, and side room doors when expanded)
      if (
        i === frame.role &&
        (manual || keyDriving) &&
        t >= doorCooldown &&
        !draft &&
        !frame.encounter &&
        !frame.editing
      ) {
        if (activeZone === 'indoor' && room === 'living' && Math.abs(a.x) < 0.92 && a.z >= 3.08 && frame.onDoor) {
          doorCooldown = t + 1.6
          frame.onDoor('mesh')
        } else if (activeZone === 'outdoor' && Math.abs(a.x) < 0.92 && a.z <= 4.35 && frame.onDoor) {
          doorCooldown = t + 1.6
          frame.onDoor('mesh')
        } else if (activeZone === 'indoor' && home.expanded && frame.onRoomDoor && Math.abs(a.z + 0.28) < 1.05) {
          if (a.x <= -7.65) {
            const nextRoom: Room | null = room === 'living' ? 'bedroom' : room === 'kitchen' ? 'living' : null
            if (nextRoom) {
              doorCooldown = t + 1.6
              frame.onRoomDoor(nextRoom)
            }
          } else if (a.x >= 7.65) {
            const nextRoom: Room | null = room === 'living' ? 'kitchen' : room === 'bedroom' ? 'living' : null
            if (nextRoom) {
              doorCooldown = t + 1.6
              frame.onRoomDoor(nextRoom)
            }
          }
        }
      }
      const tucked = bedding.tuck(i, pose === 'sleep', t, dt)
      paper.cutout.visible = !tucked
      if (tucked) a.shadow.visible = false
      paper.mesh.renderOrder = 3 + a.z * 0.1
      paper.book.renderOrder = paper.mesh.renderOrder + 0.001
      a.shadow.position.set(
        a.x,
        atTable ? 0.629 : mount && climb > 0.45 ? seatHeight + 0.074 : ground + 0.006,
        a.z,
      )
      a.shadow.scale.x = seated && settling ? 0.49 : 0.68
      a.shadow.scale.y = seated && settling ? 0.28 : 0.48
      if (!moving || stamp - lastDomSync[i] >= 150) {
        lastDomSync[i] = stamp
        const locStr = a.x.toFixed(2) + ',' + a.z.toFixed(2)
        if (buttons[i].dataset.location !== locStr) buttons[i].dataset.location = locStr
        const artHStr = result.artHeight.toFixed(3)
        if (buttons[i].dataset.artHeight !== artHStr) buttons[i].dataset.artHeight = artHStr
      }
      a.gear.set(outfits[i])
      a.gear.animate(
        paper,
        paper.cutout,
        profiles[i].species,
        result.art,
        result.motion,
        side,
        a.x,
        a.z,
        0xffffff,
        buttons[i],
        tucked ? hatHooks[i] : undefined,
      )
      if (buttons[i].dataset.motion !== result.motion) buttons[i].dataset.motion = result.motion
      const poseFrame = tucked ? bedding.frame(i) : result.frame
      if (buttons[i].dataset.frame !== poseFrame) buttons[i].dataset.frame = poseFrame
    })
    bedding.update()
    const { speaker, bubble } = read()
    const talking = speaker === null ? null : actors[speaker]?.paper?.root
    if (bubble.current) {
      bubble.current.hidden = !talking?.visible
      if (talking?.visible) {
        bubbleProj.copy(talking.position).add(bubbleOffset).project(activeCam)
        bubble.current.style.setProperty('--bx', (bubbleProj.x + 1) * 50 + '%')
        bubble.current.style.setProperty('--by', (1 - bubbleProj.y) * 50 + '%')
      }
    }
    if (read().shopping && !prepared) {
      prepared = true
      photographs()
    }
    steps.update(dt, respond)
    if (activeZone === 'outdoor') {
      tide(t, time, frame.season, steps.feet, dt, respond)
    } else {
      projector.update(!draft ? frame.projection : undefined)
    }
    renderer.render(activeScene, activeCam)
    const nextArrived = arrived.join('|')
    if (nextArrived !== lastArrived) {
      lastArrived = nextArrived
      read().arrived(nextArrived)
    }
  })
  return () => {
    disposed = true
    previewUrls.forEach((u) => URL.revokeObjectURL(u))
    window.removeEventListener('keydown', keys)
    window.removeEventListener('keyup', keyUp)
    window.removeEventListener('blur', clearKeys)
    renderer.setAnimationLoop(null)
    observer.disconnect()
    canvas.removeEventListener('pointerdown', pick)
    canvas.removeEventListener('pointermove', drag)
    canvas.removeEventListener('pointerup', finishDoor)
    canvas.removeEventListener('lostpointercapture', release)
    projector.dispose()
    film.dispose()
    plate.map?.dispose()
    actors.forEach((a) => {
      a.gear.clear()
      a.paper?.dispose()
      a.map?.dispose()
    })
    bedding.dispose()
    poses.dispose()
    wear.dispose()
    book.dispose()
    textiles.dispose()
    contact.dispose()
    indoor.dispose()
    outdoor.dispose()
    const disposedGeos = new Set<T.BufferGeometry>()
    const disposedMats = new Set<T.Material>()
    for (const rootScene of [indoor.scene, outdoor.scene]) {
      rootScene.traverse((o) => {
        if (o instanceof T.InstancedMesh) o.dispose()
        if (o instanceof T.Mesh) {
          if (!disposedGeos.has(o.geometry)) {
            disposedGeos.add(o.geometry)
            o.geometry.dispose()
          }
          const ms = Array.isArray(o.material) ? o.material : [o.material]
          for (const m of ms) {
            if (m && !disposedMats.has(m)) {
              disposedMats.add(m)
              m.dispose()
            }
          }
        }
      })
    }
    pictures.forEach((p) => p.dispose())
    lighting.dispose()
    renderer.dispose()
  }
}
