import { groundEffects } from './groundEffects'
import { islandLight } from './islandLight'
import { gust, duckWake, butterflyFlight, tentFabric } from './islandMotion'
import { bridgeV, pylons } from './travelCoast'
import { shoreline } from './shore'
import { borderTrees, trailLights, duneRocks, parkLamp, groves, ground, fireX, fireZ, tentPoint, tentScale, tentBulb } from './scenery'
import type { Weather } from './weather'
import * as T from 'three'
import { contactMap, createLights } from './lighting'
import { felt } from '../felt'
import type { Period } from '../day'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { bench as benchSite, benchWidth, benchTop, gardens } from './nearby'
import { plots } from '../garden/garden'
import { sites, discoveries, foragePoint, forageWindowMs } from './trails'
import type { Season } from '../garden/gardenLife'
import type { Placement } from '../shop/gardenShop'

const rad = Math.PI / 4
export const iso = ground

export type GardenView = { season: Season; level: number; anniversary: boolean; layout: Placement[] }
export function createIsland(
  stage: number,
  nursery = false,
  view?: GardenView,
  season: Season | undefined = view?.season,
) {
  const warm = season === '봄' || season === '여름'
  const autumn = season === '가을',
    winter = season === '겨울',
    summer = season === '여름'
  const leaves = winter
    ? ['#759da4', '#91b3b9', '#e1f1ff', '#ffffff']
    : autumn
      ? ['#dd5942', '#ef8145', '#ffad44', '#ffcc60']
      : summer
        ? ['#308559', '#4ba96a', '#78c865', '#b6e975']
        : null
  const flakes = winter
    ? ['#ffffff', '#e2f7ff']
    : autumn
      ? ['#f28529', '#fbbc34', '#ee5737']
      : summer
        ? ['#ffffa1', '#edffbb']
        : ['#ff93ac', '#ffb5ce', '#fff2f1']
  const land = new T.Group()
  let seed = 12 + stage
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const pick = (palette: string[]) => palette[Math.floor(random() * palette.length)]
  // Batch the stationary toy pieces by shape, including their individual tints.
  const cube = new T.BoxGeometry()
  const soft = new RoundedBoxGeometry(1, 1, 1, 2, 0.12)
  const ball = new T.SphereGeometry(1, 12, 9)
  const tuft = new T.DodecahedronGeometry(1, 1)
  const post = new T.CylinderGeometry(0.86, 1, 1, 10)
  const cone = new T.ConeGeometry(1, 1, 10)
  const shapes = new Map<T.BufferGeometry, { matrix: T.Matrix4; color: T.Color }[]>()
  const obj = new T.Object3D()
  function part(
    g: T.BufferGeometry,
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    ry = 0,
    rz = 0,
    rx = 0,
  ) {
    obj.position.set(x, y, z)
    obj.scale.set(w, h, d)
    obj.rotation.set(rx, ry, rz, 'YXZ')
    obj.updateMatrix()
    if (!shapes.has(g)) shapes.set(g, [])
    // Warm cream wash & softened saturation harmonize 3D diorama pieces with the plush felt characters.
    const tint = new T.Color(color)
    const hsl = tint.getHSL({ h: 0, s: 0, l: 0 }, T.SRGBColorSpace)
    tint.setHSL(hsl.h, hsl.s * 0.63, hsl.l + 0.075 * (1 - hsl.l), T.SRGBColorSpace)
    tint.lerp(new T.Color('#fff5e6'), 0.08)
    shapes.get(g)!.push({ matrix: obj.matrix.clone(), color: tint })
  }
  function puff(x: number, y: number, z: number, a: number, b: number, color: string, d = a) {
    part(ball, color, x, y, z, a, b, d)
  }
  function pole(x: number, y: number, z: number, w: number, h: number, color: string, tilt = 0, angle = 0) {
    part(post, color, x, y, z, w, h, w, angle, tilt)
  }
  const shadeTex = contactMap()
  const shadeMat = new T.MeshBasicMaterial({
    map: shadeTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.36,
    toneMapped: false,
  })
  const plane = new T.PlaneGeometry(2, 2)
  function shade(x: number, z: number, w: number, d = w, y = 0.017, angle = 0) {
    const m = new T.Mesh(plane, shadeMat)
    m.position.set(x, y, z)
    m.rotation.set(-Math.PI / 2, 0, angle)
    m.scale.set(w, d, 1)
    land.add(m)
    return m
  }
  const park = stage === 0,
    river = stage === 1,
    beach = stage === 2
  const grass = winter
    ? ['#e8f6ff', '#e2f2ff', '#d7eafa']
    : autumn
      ? ['#e7ae58', '#ffc873', '#ecc36a']
      : summer
        ? ['#69be77', '#72c36c', '#87ce73']
        : ['#a6d38e', '#add895', '#aed590', '#a4d08b', '#b1d795']
  const sand = ['#f7d59f', '#ffe1b1', '#fbdba5']
  const coast = shoreline(
    land,
    nursery ? 'garden' : beach ? 'beach' : river ? 'river' : 'park',
    beach ? sand[0] : grass[0],
    winter,
  )
  function bush(
    x: number,
    z: number,
    size: number,
    variant?: 'hydrangea' | 'fern' | 'grass' | 'shrub',
  ) {
    // Deterministically pick one of 4 Animal Crossing-inspired foliage styles when unspecified so bushes never look copy-pasted.
    const kinds = ['hydrangea', 'fern', 'grass', 'shrub'] as const
    const kind = variant ?? kinds[Math.abs(Math.round(x * 7 + z * 13)) % kinds.length]
    shade(x, z, size * (kind === 'grass' ? 1.05 : 1.4))
    const greens = winter
      ? ['#5b857b', '#6d988d', '#7ea89d']
      : autumn
        ? ['#8c9e54', '#b5964e', '#c97e52', '#7d9452']
        : ['#5ca366', '#72b672', '#89c77a', '#4f965d']

    if (kind === 'fern') {
      // Fountain-like starburst of 9 gracefully arching fern fronds
      for (let k = 0; k < 9; k++) {
        const ang = (k / 9) * Math.PI * 2 + x * 0.5
        const len = size * (0.72 + (k % 3) * 0.14)
        const fx = x + Math.cos(ang) * len * 0.42
        const fz = z + Math.sin(ang) * len * 0.42
        part(
          ball,
          greens[k % greens.length],
          fx,
          size * (0.28 + (k % 2) * 0.08),
          fz,
          size * 0.22,
          size * 0.08,
          len,
          ang,
          0,
          0.38,
        )
      }
      puff(x, size * 0.18, z, size * 0.26, size * 0.16, greens[0])
      return
    }

    if (kind === 'grass') {
      // Whimsical tall grass clump with curving blades & tiny clover base
      const bladeHex = winter ? '#7d9e95' : autumn ? '#c29c52' : '#7ac265'
      for (let k = 0; k < 11; k++) {
        const ang = (k / 11) * Math.PI * 2 + z * 0.4
        const r = size * (0.12 + (k % 4) * 0.12)
        const h = size * (0.55 + (k % 3) * 0.24)
        part(
          cone,
          k % 2 ? bladeHex : greens[k % greens.length],
          x + Math.cos(ang) * r,
          h * 0.44,
          z + Math.sin(ang) * r,
          size * 0.1,
          h,
          size * 0.045,
          ang,
          0.36 + (k % 3) * 0.12,
        )
      }
      return
    }

    // 'hydrangea' (flowering shrub) or 'shrub' (asymmetric multi-puff foliage)
    const lobes: readonly [number, number, number, number][] = [
      [0, 0.34, 0, 0.72],
      [-0.44, 0.24, 0.22, 0.52],
      [0.42, 0.26, -0.18, 0.56],
      [-0.18, 0.22, -0.36, 0.48],
      [0.22, 0.2, 0.34, 0.44],
    ]
    lobes.forEach(([dx, dy, dz, s], idx) => {
      const a = size * s
      part(
        tuft,
        greens[idx % greens.length],
        x + dx * size,
        dy * size,
        z + dz * size,
        a,
        a * 0.86,
        a * 0.94,
        idx * 1.25 + x,
      )
    })
    for (let k = 0; k < 6; k++) {
      const ang = (k / 6) * Math.PI * 2 + x * 0.7
      const r = size * 0.58
      const h = size * 0.44
      part(cone, greens[0], x + Math.cos(ang) * r, h * 0.4, z + Math.sin(ang) * r, size * 0.1, h, size * 0.04, ang, 0.5)
    }
    if (winter) {
      puff(x, size * 0.72, z, size * 0.48, size * 0.18, '#f4f9ff', size * 0.42)
    } else if (kind === 'hydrangea') {
      const bloomPalette = summer
        ? ['#7cc2f2', '#9db0f5', '#eef6ff']
        : autumn
          ? ['#e8835a', '#f2bd52', '#d65d58']
          : ['#ff9cb8', '#ffd4e0', '#fff5d8']
      for (let j = 0; j < 6; j++) {
        const a = (j / 6) * Math.PI * 2 + z
        const r = size * (j < 2 ? 0.16 : 0.44)
        puff(
          x + Math.cos(a) * r,
          size * (j < 2 ? 0.68 : 0.48),
          z + Math.sin(a) * r,
          size * 0.17,
          size * 0.13,
          bloomPalette[j % bloomPalette.length],
          size * 0.16,
        )
      }
    }
  }
  function flower(x: number, z: number, a: number, petal: string) {
    if (winter) return
    const y = a * 2.3
    const large = a > 0.2
    pole(x, y / 2, z, 0.016, y, '#59944a')
    part(ball, '#6bb546', x - a * 0.54, y * 0.42, z, a * 0.48, a * 0.91, a * 0.34, rad, 0.91)
    part(ball, '#80c347', x + a * 0.47, y * 0.33, z, a * 0.41, a * 0.98, a * 0.31, rad, -0.97)
    for (let j = 0; j < 5; j++) {
      const t = j * 1.2566,
        u = Math.cos(t) * a * 0.68,
        v = Math.sin(t) * a * 0.68
      // Face the large blossom towards the isometric camera.
      const [dx, dz] = iso(u, v * (large ? -0.58 : 0.74))
      puff(x + dx, y + v * (large ? 0.82 : 0.67), z + dz, a * 0.52, a * 0.48, petal)
    }
    const d = large ? 0.065 : 0.018
    puff(x + d, y + (large ? 0.065 : 0.022), z + d, a * 0.5, a * 0.52, '#ffae27')
  }
  const material = felt(new T.MeshStandardMaterial(), 0.92)
  let riverSkylineMat: T.MeshStandardMaterial | null = null
  let riverMtnMat: T.MeshStandardMaterial | null = null
  let riverRow2Mat: T.MeshStandardMaterial | null = null
  let riverRow2BaseHex = '#8eaea4'
  let riverNightGlow: T.Mesh | null = null
  const cityMat = new T.MeshBasicMaterial({ transparent: true, opacity: 0, toneMapped: false })
  const cityNight = new T.Group()
  cityNight.visible = false
  land.add(cityNight)
  const duskSun = new T.Group()
  duskSun.visible = false
  land.add(duskSun)
  const fireFlames = new T.Group()
  land.add(fireFlames)
  const puddles = new T.Group()
  puddles.visible = false
  land.add(puddles)
  const canopies: { pivot: T.Group; phase: number; palm: boolean }[] = []
  const panels: ReturnType<typeof tentFabric>[] = []
  const ducks: T.Group[] = []
  const cars: {
    group: T.Group
    nightGlow: T.Group
    laneV: number
    y: number
    span: number
    speed: number
    offset: number
    dir: 1 | -1
  }[] = []
  const flowers: T.Vector3[] = []
  const butterflies: { body: T.Group; wings: T.Group[] }[] = []
  const flyingBirds: {
    group: T.Group
    wings: [T.Group, T.Group]
    u0: number
    v0: number
    y: number
    speed: number
    span: number
    phase: number
    dir: 1 | -1
  }[] = []
  const groundBirds: {
    group: T.Group
    body: T.Group
    points: readonly [readonly [number, number], readonly [number, number]]
    phase: number
    speed: number
  }[] = []
  function canopy(x: number, y: number, z: number, palm: boolean, draw: () => void) {
    if (nursery) {
      draw()
      return
    }
    const pivot = new T.Group(),
      pieces = new T.Group()
    pivot.name = palm ? 'palm-fronds' : 'tree-canopy'
    pivot.position.set(x, y, z)
    pieces.position.copy(pivot.position).negate()
    pivot.add(pieces)
    land.add(pivot)
    batchInto(pieces, draw)
    canopies.push({ pivot, phase: 0.35 * x - 0.23 * z, palm })
  }
  function tree(
    x: number,
    z: number,
    k: number,
    pink: boolean,
    ornament: 'none' | 'birdhouse' | 'ribbon' = 'none',
  ) {
    shade(x, z, 1.45 * k)
    const bark = '#935137'
    if (!nursery) {
      const add = detail(x, z)
      for (let i = 0; i < 4; i++)
        add(
          soft,
          '#734630',
          i % 2 ? 0.082 : -0.068,
          0.37 + i * 0.213,
          0.18 * k,
          0.106,
          0.029,
          0.043,
          i % 2 ? 0.17 : -0.18,
        )
      if (ornament === 'birdhouse') {
        add(soft, '#ffdf96', 0, 0.75, 0.312, 0.46, 0.47, 0.29)
        for (const s of [-1, 1])
          add(soft, '#b94749', s * 0.134, 1.039, 0.312, 0.362, 0.091, 0.414, -s * 0.635)
        add(ball, '#56332c', 0, 0.816, 0.463, 0.101, 0.105, 0.031)
        add(soft, wood, 0, 0.656, 0.521, 0.17, 0.042, 0.205)
      } else if (ornament === 'ribbon') {
        for (const s of [-1, 1]) add(ball, trim, s * 0.107, 0.91, 0.21, 0.148, 0.092, 0.102, s * 0.39)
        add(ball, '#ffdc87', 0, 0.91, 0.32, 0.078, 0.076, 0.04)
      }
    }
    pole(x, k * 0.78, z, 0.197 * k, k * 1.68, bark, -0.05)
    for (let j = 0; j < 5; j++) {
      const a = j * Math.PI * 0.4
      pole(
        x + Math.cos(a) * k * 0.19,
        k * 0.145,
        z - Math.sin(a) * k * 0.19,
        0.11 * k,
        k * 0.5,
        bark,
        0.93,
        a,
      )
      pole(
        x + Math.cos(a) * k * 0.33,
        k * (1.45 + j * 0.076),
        z - Math.sin(a) * k * 0.33,
        0.107 * k,
        k * 1.09,
        bark,
        -0.85,
        a,
      )
    }
    const hues =
      leaves ??
      (pink ? ['#ee8eac', '#faa4bb', '#f7bacc', '#ffcfd9'] : ['#74b786', '#8dcb85', '#b1db86', '#bcd986'])
    canopy(x, 1.36 * k, z, false, () => {
      for (let i = 0; i < 21; i++) {
        const ring = i < 9 ? 0 : i < 17 ? 1 : 2
        const a = i * 2.4 + ring * 0.5,
          l = (ring === 0 ? 0.78 : ring === 1 ? 0.62 : 0.28) * k
        const cx = x + l * Math.cos(a),
          cz = z + l * Math.sin(a),
          cy = k * (2.02 + ring * 0.45 + random() * 0.18)
        const s = (0.53 + random() * 0.27) * k
        part(tuft, hues[ring + (random() > 0.53 ? 1 : 0)], cx, cy, cz, s, s * 0.89, s, random(), random())
        for (let n = 0; n < 7; n++) {
          const t = random() * 6.28,
            b = random() * 1.55,
            d = Math.cos(b) * s
          const sx = cx + Math.cos(t) * d,
            sz = cz + Math.sin(t) * d,
            sy = cy + Math.sin(b) * s * 0.88
          const c = pick(
            leaves ? flakes : pink ? ['#ffe0e2', '#fff5e9', '#ff8eaa', '#ffbccc'] : ['#cbe960', '#e4f38a'],
          )
          if (!nursery && n === 0 && i % 2 === 0 && !winter) {
            const add = detail(sx, sz)
            if (pink && !leaves) {
              for (let j = 0; j < 5; j++) {
                const a = (j * Math.PI * 2) / 5
                add(ball, ivory, 0.091 * Math.sin(a), sy + 0.094 * Math.cos(a), 0.045, 0.07, 0.09, 0.058, -a)
              }
              add(ball, '#ffc250', 0, sy, 0.115, 0.056, 0.057, 0.049)
            } else {
              for (const side of [-1, 1])
                add(ball, hues[3], side * 0.087, sy + 0.076, 0, 0.067, 0.172, 0.054, -side * 0.72)
            }
          }
          puff(sx, sy, sz, 0.062 * k, 0.053 * k, c)
          if (n % 3 === 0) puff(sx + 0.067 * k, sy + 0.046 * k, sz, 0.043 * k, 0.049 * k, c)
        }
      }
    })
  }
  const wood = '#b36039',
    lightWood = '#ed9850',
    iron = '#434453'
  function bench(u: number, v: number) {
    const piece = (a: number, b: number, y: number, w: number, h: number, d: number, c: string) => {
      const [x, z] = iso(u + a, v + b)
      part(soft, c, x, y, z, w, h, d, rad)
    }
    const rail = benchWidth / 2 - 0.22
    for (const a of [-rail, rail]) {
      for (const b of [-0.24, 0.24]) piece(a, b, 0.24, 0.1, 0.48, 0.1, iron)
      piece(a, -0.28, 0.84, 0.09, 0.89, 0.1, iron)
      piece(a, 0, 0.425, 0.13, 0.09, 0.68, iron)
      piece(a, 0.19, 0.59, 0.065, 0.35, 0.065, iron)
      piece(a, -0.02, 0.755, 0.12, 0.08, 0.6, wood)
    }
    for (let i = 0; i < 4; i++)
      piece(0, 0.29 - i * 0.18, benchTop - 0.05, benchWidth, 0.1, 0.16, i % 2 ? lightWood : '#d97c41')
    for (let i = 0; i < 3; i++)
      piece(0, -0.31, 0.78 + i * 0.207, benchWidth, 0.18, 0.095, i % 2 ? '#dd7e3b' : lightWood)
    for (const s of [-1, 1]) {
      const [x, z] = iso(u + s * rail, v - 0.25)
      for (let i = 0; i < 3; i++) puff(x, 0.78 + i * 0.207, z, 0.024, 0.024, iron)
    }
    shade(...iso(u, v), benchWidth * 0.7, 0.73, 0.038, rad)
    for (const a of [-rail, rail]) shade(...iso(u + a, v), 0.33, 0.59, 0.039, rad)
  }
  function lamp(x: number, z: number) {
    shade(x, z, 0.43)
    pole(x, 1, z, 0.059, 2, iron)
    for (const [y, w, h] of [
      [0.09, 0.19, 0.18],
      [0.25, 0.13, 0.27],
      [0.45, 0.097, 0.16],
      [1.82, 0.096, 0.13],
      [1.95, 0.24, 0.105],
      [2.51, 0.32, 0.09],
    ])
      pole(x, y, z, w, h, iron)
    for (const y of [0.42, 1.74, 2]) pole(x, y, z, 0.088, 0.05, '#ffaa46')
    part(soft, '#fff4ad', x, 2.22, z, 0.34, 0.48, 0.34, rad)
    for (const i of [-0.185, 0.185])
      for (const j of [-0.185, 0.185]) {
        const [dx, dz] = iso(i, j)
        pole(x + dx, 2.23, z + dz, 0.026, 0.51, iron)
      }
    part(cone, iron, x, 2.66, z, 0.37, 0.29, 0.37)
    puff(x, 2.85, z, 0.08, 0.1, '#efaa51')
  }
  function fence(x: number, z: number, n: number, ry: number) {
    function slat(u: number, y: number, w: number, h: number, d: number, c: string) {
      part(soft, c, x + Math.cos(ry) * u, y, z - Math.sin(ry) * u, w, h, d, ry)
    }
    for (const y of [0.18, 0.4]) slat((n - 1) * 0.194, y, n * 0.39, 0.105, 0.075, '#efbe88')
    for (let i = 0; i < n; i++) slat(i * 0.388, 0.31, 0.185, 0.62, 0.13, '#fff0c3')
  }
  // Local offsets in the plane facing the camera. All details share the island's shape batches.
  function detail(x: number, z: number) {
    return (
      shape: T.BufferGeometry,
      color: string,
      u: number,
      y: number,
      v: number,
      w: number,
      h: number,
      d: number,
      tilt = 0,
    ) => {
      const [dx, dz] = iso(u, v)
      part(shape, color, x + dx, y, z + dz, w, h, d, rad, tilt)
    }
  }
  const trim = park ? '#b94662' : river ? '#236d78' : '#ce5634'
  const ivory = '#fff5d9'
  function marker(x: number, z: number, index: number) {
    const add = detail(x, z)
    pole(x, 0.54, z, 0.076, 1.08, '#8c5438')
    pole(x, 0.21, z, 0.098, 0.105, trim)
    add(soft, '#774632', 0, 1, 0, 1.02, 0.7, 0.15)
    add(soft, trim, 0, 1, 0.079, 0.946, 0.618, 0.061)
    for (const side of [-1, 1]) add(ball, '#fcd293', side * 0.39, 1, 0.122, 0.031, 0.031, 0.02)
    if (park && index === 0) {
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5
        add(ball, ivory, 0.135 * Math.sin(a), 1 + 0.135 * Math.cos(a), 0.139, 0.099, 0.123, 0.04, -a)
      }
      add(ball, '#ffb32c', 0, 1, 0.18, 0.084, 0.084, 0.044)
    } else if (park) {
      for (const s of [-1, 1]) {
        add(ball, '#ffcc54', s * 0.139, 1.1, 0.127, 0.114, 0.169, 0.046, -s * 0.59)
        add(ball, ivory, s * 0.109, 0.904, 0.136, 0.092, 0.101, 0.046)
        add(ball, '#713739', s * 0.182, 1.14, 0.172, 0.039, 0.045, 0.023)
      }
      add(ball, iron, 0, 1, 0.169, 0.032, 0.171, 0.03)
    } else if (river && index === 0) {
      for (const s of [-1, 1]) add(ball, '#ff9590', s * 0.093, 1, 0.15, 0.127, 0.222, 0.047, -s * 0.68)
      add(ball, ivory, -0.141, 1.12, 0.199, 0.041, 0.026, 0.018)
    } else if (river) {
      add(soft, ivory, 0, 0.893, 0.134, 0.46, 0.115, 0.048)
      for (const s of [-1, 1]) add(soft, ivory, s * 0.222, 0.96, 0.14, 0.208, 0.09, 0.054, s * 0.77)
      add(cone, '#ffd580', 0, 1.129, 0.133, 0.172, 0.314, 0.046)
    } else if (!index) {
      for (let j = -2; j <= 2; j++)
        add(
          ball,
          j % 2 ? '#ffca84' : ivory,
          0.086 * j,
          1 + 0.017 * (2 - Math.abs(j)),
          0.145,
          0.067,
          0.211,
          0.043,
          -j * 0.38,
        )
      add(ball, '#fff7de', 0, 0.843, 0.164, 0.115, 0.056, 0.063)
    } else {
      add(soft, '#80e0db', 0, 1, 0.135, 0.332, 0.332, 0.061, 0.785)
      add(soft, ivory, -0.061, 1.079, 0.174, 0.132, 0.042, 0.018, 0.785)
    }
    // Small pitched rain cover, capped with a brass finial.
    for (const s of [-1, 1])
      add(
        soft,
        park ? '#ec8c88' : river ? '#6cc2ba' : '#ffbd74',
        s * 0.266,
        1.385,
        0,
        0.595,
        0.092,
        0.332,
        -s * 0.27,
      )
    add(ball, '#ffcc66', 0, 1.498, 0, 0.063, 0.071, 0.062)
  }
  function sign(x: number, z: number) {
    shade(x, z, 0.39)
    pole(x, 0.47, z, 0.071, 0.94, wood)
    const add = detail(x, z)
    add(soft, trim, 0, 0.87, 0, 1.06, 0.431, 0.13)
    add(soft, ivory, 0, 0.87, 0.062, 0.96, 0.337, 0.032)
    for (const s of [-1, 1]) {
      add(ball, trim, 0.39 * s, 0.87, 0.091, 0.034, 0.034, 0.018)
      if (park) add(ball, '#83b66d', s * 0.147, 1.171, 0, 0.167, 0.077, 0.062, s * 0.56)
      else if (river) add(soft, '#559eae', 0.203 * s, 1.149, 0, 0.425, 0.082, 0.115, s * 0.21)
      else add(ball, '#f7af52', s * 0.207, 1.16, 0, 0.084, 0.179, 0.08, -s * 0.65)
    }
    part(soft, wood, x, 0.5, z, 0.82, 0.24, 0.11, rad)
    for (const s of [-1, 1]) {
      const [dx, dz] = iso(s * 0.053, 0.094)
      part(ball, '#fa4e51', x + dx, 0.874, z + dz, 0.067, 0.125, 0.039, rad, -s * 0.63)
    }
    for (const s of [-1, 1]) {
      const [dx, dz] = iso(-0.09, 0.063)
      part(soft, '#ffebba', x + dx, 0.5 + s * 0.036, z + dz, 0.12, 0.044, 0.032, rad, s * 0.66)
    }
    part(soft, '#ffebba', x + 0.058, 0.5, z + 0.058, 0.25, 0.047, 0.03, rad)
  }
  if (nursery) {
    fence(-3.7, 2.93, 18, Math.PI / 2)
    fence(-3.62, -3.72, 18, 0)
    tree(...iso(-4.57, -0.48), 0.57, true)
    const level = view?.level ?? 0
    const k = level ? 0.34 + 0.103 * level : 0.58
    const [tx, tz] = iso(4.46, -0.48)
    tree(tx, tz, k, level >= 3)
    if (level) {
      // Two hanging ribbons and a heart-shaped tree tag.
      for (const s of [-1, 1]) {
        part(soft, '#da3456', tx + 0.11, 0.84 * k, tz + 0.11, 0.085, 0.44 * k, 0.05, rad, s * 0.5)
      }
      for (let i = 0; i < (view?.anniversary ? 8 : level === 4 ? 6 : level === 3 ? 4 : 1); i++) {
        const a = (i - 1) * 2.4
        const [x, z] = iso(4.46 + (i ? 0.98 * k * Math.cos(a) : 0), -0.48 + (i ? 1.28 * k : 0.21))
        const y = k * (i ? 2.6 + 0.68 * Math.sin(a) : 1.09)
        for (const s of [-1, 1]) {
          const c = i && level === 3 && !view?.anniversary ? '#fff1ad' : i % 2 ? '#ff426b' : '#f33d67'
          part(ball, c, x + s * 0.042, y, z - s * 0.042, 0.097, 0.16, 0.075, rad, -s * 0.67)
        }
      }
    }
    lamp(...iso(1.53, -3.22))
    // Rose-covered trellis and stepping stones between the six raised beds.
    for (const side of [-1, 1]) {
      const [x, z] = iso(side * 0.95, -3.68)
      pole(x, 1.13, z, 0.09, 2.26, '#fbe3ba')
      for (let i = 0; i < 6; i++) {
        const [px, pz] = iso(side * (0.95 + 0.08 * Math.sin(i * 2)), -3.68)
        puff(px, 0.33 + i * 0.33, pz, 0.19, 0.26, '#6cab5c')
        puff(px + 0.08, 0.33 + i * 0.33, pz + 0.08, 0.115, 0.106, i % 2 ? '#ff749b' : '#ffcc88')
      }
      for (let i = 0; i < 5; i++) {
        const [px, pz] = iso(side * (1.38 + i * 0.34), -3.52 + i * 0.35)
        bush(px, pz, 0.33 + random() * 0.19)
        flower(px + 0.25, pz + 0.27, 0.14, pick(['#ff7796', '#fff4bf', '#ffc455']))
      }
    }
    for (let i = -7; i <= 7; i++) {
      const [x, z] = iso(i * 0.155, -3.68)
      const y = 2.19 + 0.36 * Math.cos(i * 0.21)
      puff(x, y, z, 0.28, 0.245, pick(leaves ?? ['#72ae61', '#94c862']))
      puff(
        x + 0.1,
        y + 0.1,
        z + 0.16,
        0.134,
        0.132,
        pick(
          winter
            ? ['#fff', '#f44d46']
            : autumn
              ? flakes
              : summer
                ? ['#6ab2fc', '#d7c0ff']
                : ['#ff6a95', '#fff3d3', '#ffadb8'],
        ),
      )
      if (winter) puff(x, y + 0.22, z, 0.275, 0.1, '#ffffff')
    }
    for (let i = -8; i <= 8; i++) {
      const [x, z] = iso(i * 0.48, random() * 0.14 - 0.07)
      part(
        soft,
        pick(['#ffdaa2', '#ffe4bd', '#f9cd97']),
        x,
        0.004,
        z,
        0.47,
        0.045,
        0.72,
        rad + random() * 0.18,
      )
    }
    for (const side of [-1, 1])
      for (let i = -5; i <= 5; i++) {
        if (i === 0) continue
        const [x, z] = iso(side * 1.21, i * 0.58)
        part(soft, '#ffe4b9', x, 0.002, z, 0.515, 0.04, 0.52, rad + random() * 0.15)
      }
    for (const [u, v] of plots) {
      const [x, z] = iso(u, v)
      shade(x, z, 1.38, 1.06, 0.02, rad)
      part(soft, '#935438', x, 0.145, z, 1.62, 0.29, 1.14, rad)
      for (const s of [-1, 1]) {
        part(soft, '#e3915e', ...bedPart(0, 0.17, s * 0.58), 1.76, 0.34, 0.11, rad)
        part(soft, '#d27c48', ...bedPart(s * 0.81, 0.17, 0), 0.12, 0.34, 1.15, rad)
        for (const h of [-1, 1]) {
          part(soft, '#ffc384', ...bedPart(s * 0.82, 0.2, h * 0.58), 0.15, 0.4, 0.15, rad)
        }
      }
      function bedPart(a: number, y: number, b: number): [number, number, number] {
        const [px, pz] = iso(u + a, v + b)
        return [px, y, pz]
      }
      for (let j = 0; j < 16; j++)
        puff(...bedPart(random() * 1.4 - 0.7, 0.294, random() * 0.88 - 0.44), 0.046, 0.024, '#bf8350')
    }
    for (let i = -4; i <= 4; i++) {
      const [x, z] = iso(i * 0.43, 4.76 - Math.abs(i) * 0.43)
      if (view?.layout.some((p) => Math.hypot(p.u - i * 0.43, p.v - 4.76 + Math.abs(i) * 0.43) < 0.69))
        continue
      bush(x, z, 0.32)
      if (winter) puff(x, 0.35, z, 0.31, 0.117, '#ffffff')
      else flower(x + 0.18, z + 0.14, 0.15, i % 2 ? '#ff7e97' : '#fff1b2')
    }
  } else if (park) {
    // Keep the pond approach open. Overlapping diagonal fences, planter box & sign removed for clean woodland flow.
    // Only one signature park cherry tree gets a cozy birdhouse; all other trees stay natural!
    groves[0].forEach(([u, v], i) => tree(...iso(u, v), i === 1 ? 0.94 : 1.14, true, i === 1 ? 'birdhouse' : 'none'))
    bench(...benchSite)
    lamp(...parkLamp)
    // Tucked strictly beside tree roots (never sitting on top of walking trails!).
    bush(...iso(-4.85, -2.55), 0.46, 'fern')
    bush(...iso(4.35, -2.65), 0.48, 'hydrangea')
    // Lush seasonal park flowerbeds (spring cherry/tulips, summer hydrangeas, autumn cosmos) tucked beside benches, pond & trail edges.
    if (!winter) {
      const flowerPalette = summer
        ? ['#7cc2f2', '#b5a0f0', '#fffef5', '#ff9580']
        : autumn
          ? ['#f29cb0', '#f29a4b', '#f5c851', '#d96b6b']
          : ['#ff9cb4', '#fff6d6', '#ffdf78', '#d6b4f5']
      const flowerBeds: readonly [number, number, number][] = [
        [-2.35, -1.35, 5],
        [1.15, -1.25, 5],
        [-5.2, -3.2, 6],
        [5.4, -2.8, 6],
        [6.1, 4.8, 5],
        [9.4, 4.4, 5],
        [-8.4, 8.2, 5],
        [-5.2, 8.4, 5],
        [-7.6, 3.8, 5],
        [2.8, 6.2, 5],
        [9.4, -6.8, 5],
        [-1.8, -5.4, 5],
      ]
      flowerBeds.forEach(([bu, bv, count], bIdx) => {
        const [bx, bz] = iso(bu, bv)
        // Register each flowerbed center so butterflies roam naturally across the entire park!
        flowers.push(new T.Vector3(bx, 0.35, bz))
        for (let j = 0; j < count; j++) {
          const ang = (j / count) * Math.PI * 2 + bIdx * 0.7
          const dist = 0.22 + (j % 3) * 0.24
          const [fx, fz] = iso(bu + Math.cos(ang) * dist, bv + Math.sin(ang) * dist * 0.75)
          flower(fx, fz, 0.125 + (j % 3) * 0.025, flowerPalette[(bIdx + j) % flowerPalette.length])
        }
      })
    }
    // Autumn park: authentic layered piles of flat fallen maple & ginkgo leaves (no smooth rock-like spheres!).
    if (autumn) {
      const leafColors = ['#d65a42', '#e88f38', '#f2c44d', '#c74c3e', '#b8683c']
      const leafPiles: readonly [number, number, number][] = [
        [-4.2, -1.1, 1.0],
        [-0.1, -3.1, 0.92],
        [3.9, -1.4, 0.98],
        [-6.6, -4.6, 1.02],
        [6.4, -4.2, 0.94],
        [7.6, 5.4, 0.9],
        [-6.4, 7.2, 0.92],
        [1.8, 5.6, 0.86],
        [-7.8, 4.6, 0.88],
        [9.6, -6.4, 0.94],
      ]
      leafPiles.forEach(([lu, lv, ls], pIdx) => {
        const [lx, lz] = iso(lu, lv)
        // Build each pile from 22 overlapping flat tilted maple/ginkgo leaf flakes stacked in low natural layers.
        for (let k = 0; k < 22; k++) {
          const layer = k < 12 ? 0 : k < 18 ? 1 : 2
          const a = k * 2.39996 + pIdx * 1.1
          const r = (layer === 0 ? 0.18 + (k % 5) * 0.12 : layer === 1 ? 0.08 + (k % 3) * 0.1 : 0.03 + (k % 2) * 0.06) * ls
          const y = 0.016 + layer * 0.022 + (k % 3) * 0.006
          const tilt = (layer === 0 ? 0.08 : 0.22) * (k % 2 ? 1 : -1)
          const lw = (0.095 + (k % 3) * 0.022) * ls
          const ld = (0.125 + (k % 4) * 0.024) * ls
          part(
            ball,
            leafColors[(pIdx + k) % leafColors.length],
            lx + Math.cos(a) * r,
            y,
            lz + Math.sin(a) * r,
            lw,
            0.016,
            ld,
            a,
            tilt,
          )
        }
      })
    }
    // Clustered trailside flowerbeds beside park benches & upper curve (keeping open grass plaza clear).
    const flowerBeds: readonly [number, number, number][] = [
      [5.95, 4.55, 0.92],
      [-5.1, 8.25, 0.88],
      [-5.65, -0.85, 0.82],
    ]
    for (const [fu, fv, fw] of flowerBeds) {
      const [bx, bz] = iso(fu, fv)
      shade(bx, bz, fw * 0.9, 0.44, 0.018, rad)
      part(soft, '#a97553', bx, 0.12, bz, fw, 0.24, 0.44, rad)
      part(soft, '#7c533c', bx, 0.22, bz, fw - 0.12, 0.06, 0.32, rad)
      for (let j = -1; j <= 1; j++) {
        const [fx, fz] = iso(fu + j * (fw * 0.28), fv + (j === 0 ? -0.04 : 0.04))
        if (winter) {
          part(cone, '#5b8a6f', fx, 0.36, fz, 0.11, 0.2, 0.11)
          puff(fx, 0.45, fz, 0.065, 0.038, '#ffffff')
        } else {
          flower(fx, fz, 0.11 + (j === 0 ? 0.02 : 0), j === 0 ? '#fff3c4' : j < 0 ? '#f69bb0' : '#ffcf78')
        }
      }
    }
  } else {
    if (river) {
      // Dedicated far-bank material so the Seoul skyline, foothills, and mountain can drop into a rich midnight-navy silhouette at night while the foreground island stays warm & readable!
      riverSkylineMat = material.clone()
      const skylineShapes = new Map<T.BufferGeometry, { matrix: T.Matrix4; color: T.Color }[]>()
      const skyPart = (
        g: T.BufferGeometry,
        color: string,
        x: number,
        y: number,
        z: number,
        w: number,
        h: number,
        d: number,
        ry = 0,
      ) => {
        obj.position.set(x, y, z)
        obj.scale.set(w, h, d)
        obj.rotation.set(0, ry, 0, 'YXZ')
        obj.updateMatrix()
        if (!skylineShapes.has(g)) skylineShapes.set(g, [])
        const tint = new T.Color(color)
        const hsl = tint.getHSL({ h: 0, s: 0, l: 0 }, T.SRGBColorSpace)
        tint.setHSL(hsl.h, hsl.s * 0.68, hsl.l + 0.055 * (1 - hsl.l), T.SRGBColorSpace)
        skylineShapes.get(g)!.push({ matrix: obj.matrix.clone(), color: tint })
      }
      // Keep the crossing behind the island, with abutments on two wooded banks.
      const deck = (u: number, v: number, y: number, w: number, h: number, d: number, c: string) => {
        const [x, z] = iso(u, v)
        part(soft, c, x, y, z, w, h, d, rad)
      }
      // Option A (rolling horizon): crisp Row 1 embankment + seasonal riverside treeline + hazy Row 2 ground + soft seasonal mountain ridge!
      const farBank = bridgeV - 2.65
      {
        const [ex1, ez1] = iso(0, farBank + 0.16)
        skyPart(soft, '#8ea0a3', ex1, -0.12, ez1, 68, 0.3, 1.05, rad)
        const [ex2, ez2] = iso(0, farBank + 0.62)
        skyPart(soft, '#b2c2b6', ex2, -0.116, ez2, 68, 0.12, 0.26, rad)
      }
      // Seasonal riverside treeline along the far embankment (breaks up the bare concrete line and gives daytime warmth & life!)
      {
        const treePalette = winter
          ? ['#5c8078', '#6f908a', '#dce8f2']
          : autumn
            ? ['#d87846', '#e8a448', '#c65e46', '#8c9c5e']
            : summer
              ? ['#4d9462', '#64aa6d', '#3e8458']
              : ['#7ab678', '#92c884', '#6ba672', '#f4b8ca']
        for (let tIdx = 0; tIdx < 48; tIdx++) {
          if (tIdx % 7 === 3 || tIdx === 22 || tIdx === 25) continue
          const tu = (tIdx - 23.5) * 1.04 + 0.2 * Math.sin(tIdx * 2.1)
          const tv = farBank + 0.34 + 0.08 * Math.cos(tIdx * 1.6)
          const [tx, tz] = iso(tu, tv)
          const tr = 0.17 + 0.09 * Math.abs(Math.sin(tIdx * 1.7))
          const col = treePalette[tIdx % treePalette.length]
          skyPart(ball, col, tx, tr * 0.55 + 0.02, tz, tr * 1.15, tr * 0.85, tr * 1.15)
          if (winter && tIdx % 3 === 0) {
            skyPart(ball, '#eef6fc', tx, tr * 1.08 + 0.02, tz, tr * 0.72, tr * 0.35, tr * 0.72)
          }
        }
      }
      // Ground footing under Row 2 extending all the way back to farBank - 2.87 (past where the tilted mountain rises above the water plane at y = -0.10), completely covering the blue river behind the skyline!
      {
        riverRow2BaseHex = winter
          ? '#9aaabe'
          : autumn
            ? '#9c8a82'
            : summer
              ? '#80a29e'
              : '#8eaea4'
        const [gx, gz] = iso(0, farBank - 1.52)
        riverRow2Mat = new T.MeshStandardMaterial({
          color: riverRow2BaseHex,
          roughness: 1,
          metalness: 0,
        })
        const row2Ground = new T.Mesh(new T.PlaneGeometry(68, 2.7), riverRow2Mat)
        row2Ground.rotation.set(-Math.PI / 2, 0, rad)
        row2Ground.position.set(gx, -0.095, gz)
        land.add(row2Ground)
      }
      const cityLights: { matrix: T.Matrix4; color: T.Color }[] = []
      const addCityGlow = (
        x: number,
        y: number,
        z: number,
        w: number,
        h: number,
        d: number,
        hex: string,
      ) => {
        obj.position.set(x, y, z)
        obj.scale.set(w, h, d)
        obj.rotation.set(0, rad, 0, 'YXZ')
        obj.updateMatrix()
        cityLights.push({ matrix: obj.matrix.clone(), color: new T.Color(hex) })
      }
      // Layer 3: Crisp, sculpted 2-layer Seoul mountain range (distant Bukhansan peaks + iconic Namsan dome with N Seoul Tower)!
      // Atmospheric perspective comes from layered color shift, directional ridge shading, and base mist — keeping the peak silhouette crisp like real Seoul!
      {
        const mW = 1024
        const mH = 256
        const mCanvas = document.createElement('canvas')
        mCanvas.width = mW
        mCanvas.height = mH
        const mctx = mCanvas.getContext('2d')!

        // Procedural organic Korean mountain ridgeline (sharp natural peaks + gentle saddles + subtle ridge crags, zero jelly blur!)
        const sampleRidge = (
          anchors: readonly [number, number][],
          roughAmp: number,
          seedOffset: number,
        ) => {
          const ys = new Float32Array(mW + 1)
          for (let x = 0; x <= mW; x++) {
            let i = 0
            while (i < anchors.length - 2 && anchors[i + 1][0] < x) i++
            const [x0, y0] = anchors[i]
            const [x1, y1] = anchors[i + 1]
            const t = Math.max(0, Math.min(1, (x - x0) / Math.max(1, x1 - x0)))
            // Smoothstep interpolation between major summits/saddles
            const st = t * t * (3 - 2 * t)
            const base = y0 + (y1 - y0) * st
            // Multi-octave organic Korean ridge roughness (rocky ridges + forested treeline bumps)
            const crag =
              Math.sin(x * 0.045 + seedOffset) * roughAmp * 0.55 +
              Math.sin(x * 0.115 + seedOffset * 1.7) * roughAmp * 0.3 +
              Math.sin(x * 0.27 + seedOffset * 2.9) * roughAmp * 0.15
            ys[x] = base + crag
          }
          return ys
        }

        // Far Bukhansan / Gwanaksan outer peaks (multi-peak jagged Seoul skyline backdrop, like real Han River photos)
        const farYs = sampleRidge(
          [
            [0, 168],
            [86, 118],
            [156, 134],
            [238, 84],
            [295, 112],
            [368, 92],
            [452, 146],
            [536, 152],
            [638, 132],
            [738, 86],
            [812, 110],
            [884, 78],
            [960, 122],
            [1024, 154],
          ],
          5.5,
          1.2,
        )

        // Near Namsan & inner Seoul mountain ridge (broad recognizable Namsan dome around x=592 + flanking forested spurs)
        const nearYs = sampleRidge(
          [
            [0, 194],
            [115, 148],
            [210, 162],
            [320, 136],
            [435, 174],
            [518, 150],
            [592, 114], // Iconic Namsan summit dome
            [668, 148],
            [760, 166],
            [850, 134],
            [945, 158],
            [1024, 186],
          ],
          3.4,
          4.1,
        )

        const fillMountainLayer = (
          ys: Float32Array,
          topCol: string,
          midCol: string,
          botCol: string,
          shadowCol: string,
          peaks: readonly number[],
          shadeDir: number,
        ) => {
          mctx.save()
          mctx.beginPath()
          mctx.moveTo(0, mH)
          for (let x = 0; x <= mW; x += 2) mctx.lineTo(x, ys[x])
          mctx.lineTo(mW, mH)
          mctx.closePath()
          const grad = mctx.createLinearGradient(0, 72, 0, mH)
          grad.addColorStop(0, topCol)
          grad.addColorStop(0.58, midCol)
          grad.addColorStop(1, botCol)
          mctx.fillStyle = grad
          mctx.fill()
          // Clip inside the mountain silhouette to paint crisp directional sunlit/shaded ridge facets!
          mctx.clip()
          mctx.fillStyle = shadowCol
          for (const px of peaks) {
            const py = ys[px]
            mctx.beginPath()
            mctx.moveTo(px, py)
            mctx.lineTo(px + shadeDir * 28, py + 42)
            mctx.lineTo(px + shadeDir * 86, mH)
            mctx.lineTo(px + shadeDir * 12, mH)
            mctx.lineTo(px - shadeDir * 6, py + 58)
            mctx.closePath()
            mctx.fill()
          }
          // Subtle pale atmospheric rim along the top ridge crest so overlapping layers separate cleanly!
          mctx.strokeStyle = 'rgba(235, 244, 255, 0.22)'
          mctx.lineWidth = 1.6
          mctx.beginPath()
          for (let x = 0; x <= mW; x += 2) {
            if (x === 0) mctx.moveTo(x, ys[x] + 1)
            else mctx.lineTo(x, ys[x] + 1)
          }
          mctx.stroke()
          mctx.restore()
        }

        if (winter) {
          fillMountainLayer(
            farYs,
            'rgba(130, 152, 180, 1)',
            'rgba(148, 168, 194, 0.98)',
            'rgba(176, 192, 212, 0.92)',
            'rgba(92, 114, 146, 0.28)',
            [86, 238, 368, 738, 884],
            1,
          )
          fillMountainLayer(
            nearYs,
            'rgba(98, 120, 148, 1)',
            'rgba(118, 138, 164, 1)',
            'rgba(154, 170, 190, 0.96)',
            'rgba(66, 86, 116, 0.34)',
            [115, 320, 592, 850],
            1,
          )
          // Crisp sunlit snow-draped upper ridges & crevices (no blurry cotton blobs)
          mctx.save()
          mctx.beginPath()
          mctx.moveTo(0, mH)
          for (let x = 0; x <= mW; x += 2) mctx.lineTo(x, nearYs[x])
          mctx.lineTo(mW, mH)
          mctx.closePath()
          mctx.clip()
          for (const px of [115, 320, 592, 850]) {
            const py = nearYs[px]
            mctx.fillStyle = 'rgba(238, 246, 255, 0.78)'
            mctx.beginPath()
            mctx.moveTo(px, py)
            mctx.lineTo(px - 44, py + 24)
            mctx.lineTo(px - 18, py + 28)
            mctx.lineTo(px - 4, py + 16)
            mctx.lineTo(px + 22, py + 20)
            mctx.closePath()
            mctx.fill()
          }
          mctx.restore()
        } else if (autumn) {
          fillMountainLayer(
            farYs,
            'rgba(138, 126, 146, 1)',
            'rgba(154, 142, 156, 0.98)',
            'rgba(176, 164, 172, 0.92)',
            'rgba(102, 88, 112, 0.28)',
            [86, 238, 368, 738, 884],
            1,
          )
          fillMountainLayer(
            nearYs,
            'rgba(146, 104, 82, 1)',
            'rgba(136, 108, 92, 1)',
            'rgba(156, 138, 130, 0.96)',
            'rgba(96, 68, 66, 0.32)',
            [115, 320, 592, 850],
            1,
          )
          // Textured autumn foliage clusters clipped cleanly inside the near mountain ridge
          mctx.save()
          mctx.beginPath()
          mctx.moveTo(0, mH)
          for (let x = 0; x <= mW; x += 2) mctx.lineTo(x, nearYs[x])
          mctx.lineTo(mW, mH)
          mctx.closePath()
          mctx.clip()
          for (let k = 0; k < 44; k++) {
            const fx = (k * 23.7 + 14) % mW
            const fy = nearYs[Math.floor(fx)] + 10 + (k % 5) * 11
            mctx.fillStyle =
              k % 3 === 0
                ? 'rgba(196, 98, 66, 0.44)'
                : k % 3 === 1
                  ? 'rgba(216, 156, 72, 0.42)'
                  : 'rgba(128, 134, 86, 0.36)'
            mctx.beginPath()
            mctx.ellipse(fx, fy, 18 + (k % 4) * 7, 7 + (k % 3) * 3, -0.18, 0, Math.PI * 2)
            mctx.fill()
          }
          mctx.restore()
        } else if (summer) {
          fillMountainLayer(
            farYs,
            'rgba(108, 146, 170, 1)',
            'rgba(128, 164, 184, 0.98)',
            'rgba(164, 190, 204, 0.92)',
            'rgba(74, 110, 138, 0.26)',
            [86, 238, 368, 738, 884],
            1,
          )
          fillMountainLayer(
            nearYs,
            'rgba(76, 122, 112, 1)',
            'rgba(88, 134, 124, 1)',
            'rgba(128, 162, 158, 0.96)',
            'rgba(48, 86, 86, 0.32)',
            [115, 320, 592, 850],
            1,
          )
        } else {
          // Spring: crisp atmospheric blue-slate Bukhansan behind fresh sage-green Namsan with delicate cherry-blossom slope drifts
          fillMountainLayer(
            farYs,
            'rgba(122, 154, 178, 1)',
            'rgba(142, 170, 190, 0.98)',
            'rgba(174, 194, 208, 0.92)',
            'rgba(84, 116, 144, 0.26)',
            [86, 238, 368, 738, 884],
            1,
          )
          fillMountainLayer(
            nearYs,
            'rgba(94, 138, 118, 1)',
            'rgba(108, 150, 132, 1)',
            'rgba(142, 174, 164, 0.96)',
            'rgba(62, 102, 94, 0.3)',
            [115, 320, 592, 850],
            1,
          )
          mctx.save()
          mctx.beginPath()
          mctx.moveTo(0, mH)
          for (let x = 0; x <= mW; x += 2) mctx.lineTo(x, nearYs[x])
          mctx.lineTo(mW, mH)
          mctx.closePath()
          mctx.clip()
          for (let k = 0; k < 24; k++) {
            const fx = (k * 43 + 22) % mW
            const fy = nearYs[Math.floor(fx)] + 16 + (k % 4) * 10
            mctx.fillStyle = 'rgba(242, 184, 204, 0.38)'
            mctx.beginPath()
            mctx.ellipse(fx, fy, 16 + (k % 3) * 6, 5.5 + (k % 2) * 2.5, -0.14, 0, Math.PI * 2)
            mctx.fill()
          }
          mctx.restore()
        }

        // Iconic N Seoul Tower (남산타워) standing on the Namsan summit (x = 592, y = nearYs[592])!
        const tx = 592
        const ty = nearYs[tx]
        mctx.save()
        // Base pavilion
        mctx.fillStyle = '#7c8c9c'
        mctx.fillRect(tx - 6, ty - 4, 12, 8)
        // Slender concrete shaft
        mctx.fillStyle = '#c8d2dc'
        mctx.fillRect(tx - 2.2, ty - 42, 4.4, 39)
        // Lower & upper observation pods (distinctive N Seoul Tower silhouette)
        mctx.fillStyle = '#b4c2ce'
        mctx.fillRect(tx - 5.2, ty - 44, 10.4, 4.5)
        mctx.fillStyle = '#dce6ef'
        mctx.fillRect(tx - 6.8, ty - 50, 13.6, 6.2)
        mctx.fillStyle = '#5c7c98'
        mctx.fillRect(tx - 6.2, ty - 48.5, 12.4, 2.4)
        // Upper spire & antenna
        mctx.fillStyle = '#b8c6d2'
        mctx.fillRect(tx - 1.4, ty - 62, 2.8, 12)
        mctx.fillStyle = '#d4dde6'
        mctx.fillRect(tx - 0.7, ty - 74, 1.4, 13)
        mctx.restore()

        // Keep the lower mountain slope solid all the way down behind the buildings (no bottom cutout!) so the backdrop behind Row 1 & Row 2 seamlessly matches the mountain with zero blue water band peeking through!
        const mTex = new T.CanvasTexture(mCanvas)
        const mPlaneW = 68
        const mPlaneH = 6.8
        // Bottom edge sits at farBank - 1.49 (strictly behind Row 2 at farBank - 0.88) and reaches below the embankment in screen space!
        const mCenterV = farBank - 3.45
        const mCenterY = 0.95
        const mPitch = Math.atan(Math.SQRT1_2)
        const [mx, mz] = iso(0, mCenterV)
        riverMtnMat = new T.MeshStandardMaterial({
          map: mTex,
          transparent: true,
          roughness: 1,
          metalness: 0,
          depthWrite: false,
        })
        const mMesh = new T.Mesh(new T.PlaneGeometry(mPlaneW, mPlaneH), riverMtnMat)
        mMesh.position.set(mx, mCenterY, mz)
        mMesh.rotation.set(-mPitch, rad, 0, 'YXZ')
        // Draw mountain AFTER background stars (renderOrder = 1) while depthTest keeps all Row 1 & Row 2 buildings cleanly in front!
        mMesh.renderOrder = 3
        land.add(mMesh)

        // Exact 3D dusk/night glow accents aligned to N Seoul Tower & Namsan summit (just like real Seoul night photos!)
        const mtnWorld = (px: number, py: number) => {
          const lx = (px / mW - 0.5) * mPlaneW
          const ly = (0.5 - py / mH) * mPlaneH
          const [wx, wz] = iso(lx, mCenterV - ly * Math.sin(mPitch) + 0.06)
          return [wx, mCenterY + ly * Math.cos(mPitch), wz] as const
        }
        const [odx, ody, odz] = mtnWorld(tx, ty - 47.5)
        addCityGlow(odx, ody, odz, 0.36, 0.11, 0.06, '#9be2ff')
        const [tipx, tipy, tipz] = mtnWorld(tx, ty - 73)
        addCityGlow(tipx, tipy, tipz, 0.085, 0.085, 0.085, '#ff7664')
        for (const [dx, dy, col] of [
          [-10, 2, '#ffe39c'],
          [0, -1, '#fff3c8'],
          [11, 3, '#ffd285'],
        ] as const) {
          const [sx, sy, sz] = mtnWorld(tx + dx, ty + dy)
          addCityGlow(sx, sy, sz, 0.09, 0.07, 0.05, col)
        }
      }
      // Row 1: Authentic Seoul riverfront districts (left: crisp Hangang apartment slabs; center-left: Yeouido glass business district; right below Namsan: Yongsan terraced mid-rises!)
      for (let j = 0; j < 51; j++) {
        if (j === 9 || j === 20 || j === 35 || j === 44) continue
        const u = (j - 25) * 0.94 + 0.1 * Math.sin(j * 1.7)
        const v = farBank - 0.14 - 0.05 * Math.cos(j * 0.57)
        const [x, z] = iso(u, v)
        const isAptZone = u < -7.2
        const isBizZone = u >= -7.2 && u <= 2.4
        const isNamsanFront = u > 2.4 && u < 9.2
        const landmark = j === 18 || j === 23 || j === 38
        const h = isAptZone
          ? 0.84 + 0.34 * Math.sin(j * 1.9) ** 2
          : isBizZone
            ? 0.86 + 0.64 * Math.sin(j * 2.34) ** 2 + (j === 22 ? 0.52 : 0)
            : isNamsanFront
              ? 0.46 + 0.34 * Math.sin(j * 2.1) ** 2
              : 0.64 + 0.48 * Math.sin(j * 2.34) ** 2
        const bw = isAptZone ? 0.72 + 0.14 * Math.cos(j * 1.3) : 0.54 + 0.22 * Math.cos(j * 1.4)
        const facadeCol = isAptZone
          ? ['#eae5dc', '#dde4e8', '#e2dcd2'][j % 3]
          : isBizZone
            ? ['#8cb0c8', '#a8c4d8', '#789cb6', '#cad5dc'][j % 4]
            : ['#e3d9ca', '#d4b8a6', '#cad6dc', '#dcd3c6'][j % 4]
        skyPart(soft, facadeCol, x, h / 2 - 0.08, z, bw, h, 0.42, rad)
        // Subtle rooftop penthouse / parapet trim on taller Seoul slabs & offices
        if (h > 0.88) {
          skyPart(soft, isBizZone ? '#c2d6e4' : '#d6d0c6', x, h - 0.02, z, bw * 0.64, 0.1, 0.26, rad)
        }
        // Daytime reflective glass windows & balconies + rich multi-tone Seoul nightscape (warm residential + cool cyan-white office strips + rooftop accent signs!)
        const rows = Math.max(2, Math.floor(h / 0.19))
        const cols = bw > 0.68 ? 3 : 2
        for (let r = 0; r < rows; r++) {
          const wy = 0.12 + r * 0.175
          if (wy > h - 0.13) continue
          if (isBizZone) {
            const [dwx, dwz] = iso(u, v + 0.214)
            skyPart(cube, r % 2 === 0 ? '#527c9c' : '#6b94b4', dwx, wy, dwz, bw * 0.8, 0.068, 0.018, rad)
            // Illuminated horizontal office-floor strips at dusk & night (signature Seoul business skyline!)
            if ((j * 5 + r * 3) % 3 !== 0) {
              const [wx, wz] = iso(u, v + 0.226)
              const stripCol = (j + r) % 4 === 0 ? '#b8e8ff' : (j + r) % 3 === 0 ? '#eef7ff' : '#ffe8a8'
              addCityGlow(wx, wy, wz, bw * 0.72, 0.056, 0.026, stripCol)
            }
          } else {
            for (let c = 0; c < cols; c++) {
              const [dwx, dwz] = iso(u + (c - (cols - 1) / 2) * 0.18, v + 0.214)
              skyPart(cube, (j + r) % 2 === 0 ? '#6889a2' : '#7e9eb6', dwx, wy, dwz, 0.098, 0.072, 0.018, rad)
              if ((j * 7 + r * 3 + c * 5) % 4 === 0) continue
              const [wx, wz] = iso(u + (c - (cols - 1) / 2) * 0.175, v + 0.226)
              addCityGlow(
                wx,
                wy,
                wz,
                0.084,
                0.076,
                0.028,
                (r + c + j) % 5 === 0
                  ? '#d8f2ff'
                  : (r + c + j) % 3 === 0
                    ? '#fff4c8'
                    : (r + j) % 2 === 0
                      ? '#ffd580'
                      : '#ffba73',
              )
            }
          }
        }
        // Subtle glowing rooftop crown sign bars on select commercial towers (just like Seoul nightscape photos!)
        if (isBizZone && j % 5 === 2) {
          const [cx, cz] = iso(u, v + 0.21)
          addCityGlow(cx, h - 0.06, cz, bw * 0.56, 0.045, 0.03, j % 2 === 0 ? '#72d8ff' : '#ff7266')
        }
        if (landmark) {
          addCityGlow(x, h + 0.09, z, 0.085, 0.085, 0.085, '#ff8e72')
        }
        const [rx, rz] = iso(u, farBank + 1.02 + (j % 3) * 0.16)
        addCityGlow(rx, -0.082, rz, 0.3, 0.015, 0.075, isBizZone && j % 3 === 0 ? '#9be0ff' : j % 2 ? '#ffd98e' : '#ffbf7d')
      }
      // Layer 2: Tall, iconic Seoul skyline silhouettes (Parc1-style twin red-trimmed towers, golden 63-Building-inspired tower, and sleek IFC blue-glass towers — cleanly in front of the mountain!)
      for (let j = 0; j < 34; j++) {
        if (j === 6 || j === 26) continue
        const u = (j - 16.5) * 1.42 + 0.14 * Math.sin(j * 1.9)
        const v = farBank - 0.88 - 0.05 * Math.cos(j * 0.75)
        const [x, z] = iso(u, v)
        const isParcTall = j === 11 // Iconic Parc1-inspired tall tower with subtle terracotta-red edge frame
        const isParcTwin = j === 10 // Shorter companion twin tower
        const isGold63 = j === 14 // Iconic golden-amber 63-Building-inspired skyscraper!
        const isNamsanGap = u > 3.0 && u < 8.6
        const tall = j === 8 || j === 12 || j === 16 || j === 27 || isParcTall || isGold63
        const h = isParcTall
          ? 2.48
          : isParcTwin
            ? 1.92
            : isGold63
              ? 2.28
              : isNamsanGap
                ? 0.66 + 0.34 * Math.sin(j * 2.1) ** 2
                : 1.02 + 0.68 * Math.sin(j * 2.13) ** 2 + (tall ? 0.58 : 0)
        const bw = isParcTall || isParcTwin ? 0.56 : isGold63 ? 0.52 : 0.7 + 0.22 * Math.cos(j * 1.2)
        const shadeColor = isGold63
          ? '#d6b782'
          : isParcTall || isParcTwin
            ? '#ccd6de'
            : ['#89a4ba', '#a2b6c6', '#94abc0', '#aebbc6'][j % 4]
        skyPart(soft, shadeColor, x, h / 2 - 0.08, z, bw, h, 0.14, rad)
        // Iconic Parc1 vertical red-terracotta structural frame lines
        if (isParcTall || isParcTwin) {
          const [lx, lz] = iso(u - bw * 0.44, v + 0.05)
          const [rx, rz] = iso(u + bw * 0.44, v + 0.05)
          skyPart(cube, '#c85a46', lx, h / 2 - 0.08, lz, 0.055, h, 0.06, rad)
          skyPart(cube, '#c85a46', rx, h / 2 - 0.08, rz, 0.055, h, 0.06, rad)
          skyPart(soft, '#dbe4ec', x, h + 0.05, z, bw * 0.72, 0.12, 0.12, rad)
          addCityGlow(x, h + 0.14, z, 0.075, 0.075, 0.075, '#ff7d6b')
        } else if (isGold63) {
          // Subtle tapered crown on the golden 63-style tower
          skyPart(soft, '#e2c592', x, h + 0.12, z, bw * 0.78, 0.28, 0.13, rad)
          addCityGlow(x, h + 0.3, z, 0.075, 0.075, 0.075, '#ffd078')
        } else if (tall) {
          skyPart(soft, '#a6bad0', x, h + 0.1, z, bw * 0.62, 0.22, 0.12, rad)
        }
        const rows = Math.max(2, Math.floor(h / 0.24))
        const cols = bw > 0.68 ? 3 : 2
        for (let r = 0; r < rows; r++) {
          const wy = 0.18 + r * 0.21
          if (wy > h - 0.15) continue
          const [dwx, dwz] = iso(u, v + 0.074)
          skyPart(cube, isGold63 ? '#a6824a' : '#5e7e9c', dwx, wy, dwz, bw * 0.76, 0.055, 0.016, rad)
          if (isParcTall || isParcTwin || isGold63) {
            if ((r + j) % 3 !== 0) {
              const [wx, wz] = iso(u, v + 0.09)
              addCityGlow(wx, wy, wz, bw * 0.68, 0.048, 0.02, isGold63 ? '#ffe094' : '#e4f4ff')
            }
          } else {
            for (let c = 0; c < cols; c++) {
              if ((j * 5 + r * 7 + c * 3) % 3 === 0) continue
              const [wx, wz] = iso(u + (c - (cols - 1) / 2) * 0.16, v + 0.09)
              addCityGlow(
                wx,
                wy,
                wz,
                0.058,
                0.056,
                0.02,
                (r + j) % 4 === 0 ? '#bce8ff' : (r + j) % 2 === 0 ? '#ffe7a6' : '#f5be78',
              )
            }
          }
        }
      }
      // Layer 3: Slender, low-profile distant Seoul foothill skyline (never taller/bulkier than Row 2!) with dense sparkling horizon window strips at night!
      {
        const row3Palette = winter
          ? ['#8fa3ba', '#9aadbf', '#859ab3']
          : autumn
            ? ['#968688', '#a09090', '#8d7f84']
            : summer
              ? ['#75969b', '#81a1a4', '#6e9095']
              : ['#88a2a1', '#93acab', '#809b9e']
        for (let j = 0; j < 44; j++) {
          if (j % 9 === 4) continue
          const u = (j - 21.5) * 1.12 + 0.18 * Math.sin(j * 2.1)
          const v = farBank - 1.78 - 0.08 * Math.cos(j * 0.9)
          const [x, z] = iso(u, v)
          const isNamsanFoot = u > 2.4 && u < 9.2
          const h = isNamsanFoot
            ? 0.34 + 0.24 * Math.sin(j * 2.3) ** 2
            : 0.56 + 0.48 * Math.sin(j * 1.93) ** 2
          const bw = 0.42 + 0.18 * Math.cos(j * 1.5)
          skyPart(soft, row3Palette[j % 3], x, h / 2 - 0.08, z, bw, h, 0.08, rad)
          // Crisp tiny glowing window strips so Row 3 reads as dense distant Seoul nightlights instead of blank grey slabs!
          const rows = Math.max(2, Math.floor(h / 0.18))
          for (let r = 0; r < rows; r++) {
            if ((j * 3 + r * 5) % 3 === 0) continue
            const wy = 0.12 + r * 0.165
            if (wy > h - 0.1) continue
            const [wx, wz] = iso(u, v + 0.052)
            addCityGlow(
              wx,
              wy,
              wz,
              bw * 0.68,
              0.036,
              0.016,
              (r + j) % 5 === 0 ? '#a8deff' : (r + j) % 2 === 0 ? '#ffe19c' : '#ffbd74',
            )
          }
        }
        // Dense warm & cool city-base light ribbon nestled along the foot of Namsan & flanking hills at night
        for (let k = 0; k < 56; k++) {
          const fu = (k - 27.5) * 0.92 + 0.22 * Math.sin(k * 3.1)
          const fv = farBank - 2.26 + 0.16 * Math.cos(k * 2.3)
          const [fx, fz] = iso(fu, fv)
          const fy = 0.06 + 0.16 * Math.abs(Math.sin(k * 1.9))
          addCityGlow(
            fx,
            fy,
            fz,
            0.055 + (k % 3) * 0.025,
            0.032,
            0.02,
            k % 5 === 0 ? '#9be0ff' : k % 3 === 0 ? '#fff2c2' : '#ffc878',
          )
        }
        // Soft warm urban skyglow aura behind the Seoul skyline at dusk & night (authentic Seoul nightscape ambiance!)
        const ngCanvas = document.createElement('canvas')
        ngCanvas.width = 256
        ngCanvas.height = 128
        const ngctx = ngCanvas.getContext('2d')!
        const ngg = ngctx.createLinearGradient(0, 0, 0, 128)
        ngg.addColorStop(0, 'rgba(120, 140, 210, 0)')
        ngg.addColorStop(0.55, 'rgba(255, 186, 126, 0.22)')
        ngg.addColorStop(0.85, 'rgba(255, 206, 148, 0.44)')
        ngg.addColorStop(1, 'rgba(255, 206, 148, 0)')
        ngctx.fillStyle = ngg
        ngctx.fillRect(0, 0, 256, 128)
        const [ngx, ngz] = iso(0, farBank - 2.42)
        riverNightGlow = new T.Mesh(
          new T.PlaneGeometry(58, 2.2),
          new T.MeshBasicMaterial({
            map: new T.CanvasTexture(ngCanvas),
            transparent: true,
            opacity: 0.5,
            blending: T.AdditiveBlending,
            depthWrite: false,
            toneMapped: false,
          }),
        )
        riverNightGlow.position.set(ngx, 0.48, ngz)
        riverNightGlow.rotation.set(-Math.atan(Math.SQRT1_2), rad, 0, 'YXZ')
        riverNightGlow.renderOrder = 3
        riverNightGlow.visible = false
        land.add(riverNightGlow)
      }
      // Instantiate far-bank skyline with dedicated riverSkylineMat so it becomes a deep midnight silhouette at night!
      skylineShapes.forEach((list, g) => {
        const mesh = new T.InstancedMesh(g, riverSkylineMat!, list.length)
        list.forEach(({ matrix, color }, i) => {
          mesh.setMatrixAt(i, matrix)
          mesh.setColorAt(i, color)
        })
        land.add(mesh)
      })
      if (cityLights.length) {
        // Also add warm dusk/night counter light for the Han River Ramen & Convenience Kiosk ([10.6, -1.5]).
        const [kxGlow, kzGlow] = iso(10.6, -1.5 + 0.85)
        addCityGlow(kxGlow, 1.02, kzGlow, 1.76, 0.7, 0.08, '#ffe28f')
        const mesh = new T.InstancedMesh(cube, cityMat, cityLights.length)
        mesh.renderOrder = 4
        cityLights.forEach(({ matrix, color }, idx) => {
          mesh.setMatrixAt(idx, matrix)
          mesh.setColorAt(idx, color)
        })
        cityNight.add(mesh)
      }
      // Han River dusk sunset: warm rosy-peach sunset peeking behind the far Seoul skyline + golden-rose water shimmer under the bridge!
      {
        const rsCanvas = document.createElement('canvas')
        rsCanvas.width = 512
        rsCanvas.height = 256
        const rsctx = rsCanvas.getContext('2d')!
        const band = rsctx.createRadialGradient(256, 162, 6, 256, 162, 240)
        band.addColorStop(0, 'rgba(255, 192, 142, 0.78)')
        band.addColorStop(0.28, 'rgba(242, 136, 118, 0.48)')
        band.addColorStop(0.62, 'rgba(202, 114, 136, 0.2)')
        band.addColorStop(1, 'rgba(164, 102, 134, 0)')
        rsctx.fillStyle = band
        rsctx.fillRect(0, 0, 512, 256)
        const core = rsctx.createRadialGradient(256, 162, 0, 256, 162, 26)
        core.addColorStop(0, 'rgba(255, 246, 218, 1)')
        core.addColorStop(0.35, 'rgba(255, 188, 130, 0.9)')
        core.addColorStop(0.7, 'rgba(240, 124, 108, 0.36)')
        core.addColorStop(1, 'rgba(220, 104, 108, 0)')
        rsctx.fillStyle = core
        rsctx.beginPath()
        rsctx.arc(256, 162, 26, 0, Math.PI * 2)
        rsctx.fill()
        const rsTex = new T.CanvasTexture(rsCanvas)
        // Place the Han River setting sun cleanly in the visible sky directly ABOVE the Seoul skyline!
        const [rsx, rsz] = iso(0.4, -14.8)
        const rsBoard = new T.Mesh(
          new T.PlaneGeometry(18, 6.4),
          new T.MeshBasicMaterial({ map: rsTex, transparent: true, depthWrite: false, toneMapped: false }),
        )
        rsBoard.position.set(rsx, 2.65, rsz)
        rsBoard.rotation.set(-Math.atan(Math.SQRT1_2), rad, 0, 'YXZ')
        duskSun.add(rsBoard)
        // Warm sunset reflection ribbon shimmering gently on the Han River water IN FRONT OF the city skyline (-10.8..-6.2)
        const rpCanvas = document.createElement('canvas')
        rpCanvas.width = 256
        rpCanvas.height = 512
        const rpctx = rpCanvas.getContext('2d')!
        const rpg = rpctx.createRadialGradient(128, 180, 10, 128, 220, 116)
        rpg.addColorStop(0, 'rgba(255, 174, 132, 0.28)')
        rpg.addColorStop(0.55, 'rgba(232, 128, 124, 0.14)')
        rpg.addColorStop(1, 'rgba(180, 108, 136, 0)')
        rpctx.fillStyle = rpg
        rpctx.fillRect(0, 0, 256, 512)
        for (let i = 0; i < 28; i++) {
          const f = i / 28
          const y = 24 + f * 440
          const w = (24 + f * 18) * (0.55 + 0.45 * Math.abs(Math.sin(i * 3.7)))
          const x = 128 + Math.sin(i * 4.9) * (10 + f * 18)
          rpctx.fillStyle = `rgba(255, 196, 154, ${(0.18 * Math.sin(Math.PI * (1 - f * 0.85))).toFixed(2)})`
          rpctx.beginPath()
          rpctx.ellipse(x, y, w, 1.4 + f * 0.8, 0, 0, Math.PI * 2)
          rpctx.fill()
        }
        const [rpx, rpz] = iso(0.4, -8.5)
        const rpMesh = new T.Mesh(
          new T.PlaneGeometry(6.8, 5.4),
          new T.MeshBasicMaterial({
            map: new T.CanvasTexture(rpCanvas),
            transparent: true,
            depthWrite: false,
            toneMapped: false,
          }),
        )
        rpMesh.rotation.set(-Math.PI / 2, 0, rad)
        rpMesh.position.set(rpx, -0.074, rpz)
        duskSun.add(rpMesh)
      }
      // Full-widescreen Han River cable-stayed bridge with atmospheric perspective, cast river shadow & pier reflections.
      deck(0, bridgeV, 0.56, 52, 0.22, 0.54, '#8aa5b5')
      deck(0, bridgeV, 0.7, 52, 0.08, 0.6, '#f5e6d2')
      // Soft bridge shadow floating on the river surface below to convey clear elevation & depth.
      {
        const [bsx, bsz] = iso(0, bridgeV + 0.56)
        const shadowBand = new T.Mesh(
          plane,
          new T.MeshBasicMaterial({
            color: 0x264157,
            transparent: true,
            opacity: 0.24,
            depthWrite: false,
          }),
        )
        shadowBand.rotation.set(-Math.PI / 2, 0, rad)
        shadowBand.position.set(bsx, -0.076, bsz)
        shadowBand.scale.set(52, 0.82, 1)
        shadowBand.renderOrder = 0
        land.add(shadowBand)
      }
      // Distant miniature vehicles driving smoothly across the Han River bridge (both directions) with dusk/night lights!
      {
        const bHeadMat = new T.MeshBasicMaterial({ color: 0xfff2b2, toneMapped: false })
        const bTailMat = new T.MeshBasicMaterial({ color: 0xff5a5a, toneMapped: false })
        const bridgeCarSpecs: readonly [number, 1 | -1, number, number, string, string, boolean][] = [
          [bridgeV - 0.13, -1, 3.1, 0.15, '#f28c7b', '#fff6e4', false],
          [bridgeV - 0.13, -1, 3.1, 0.64, '#7ec2c4', '#ffffff', true],
          [bridgeV + 0.13, 1, 2.75, 0.32, '#f6c86e', '#fff8e8', false],
          [bridgeV + 0.13, 1, 2.75, 0.82, '#8faed4', '#f2f7fb', false],
        ]
        for (const [laneV, dir, speed, offset, bodyColor, roofColor, isBus] of bridgeCarSpecs) {
          const car = new T.Group()
          car.name = 'bridge-car'
          const len = isBus ? 0.92 : 0.64
          const wid = 0.26
          const bh = isBus ? 0.24 : 0.15
          batchInto(car, () => {
            part(soft, bodyColor, 0, bh * 0.5 + 0.06, 0, len, bh, wid)
            part(soft, roofColor, isBus ? 0 : -0.04, bh + 0.11, 0, isBus ? len * 0.92 : len * 0.56, 0.12, wid * 0.86)
            part(soft, '#9fd0e2', isBus ? 0 : -0.04, bh + 0.1, 0, isBus ? len * 0.78 : len * 0.44, 0.08, wid * 0.9)
          })
          const nightGlow = new T.Group()
          for (const sz of [-1, 1]) {
            const hl = new T.Mesh(cube, bHeadMat)
            hl.position.set(len * 0.52, 0.14, sz * wid * 0.3)
            hl.scale.set(0.05, 0.06, 0.06)
            nightGlow.add(hl)
            const tl = new T.Mesh(cube, bTailMat)
            tl.position.set(-len * 0.52, 0.14, sz * wid * 0.3)
            tl.scale.set(0.05, 0.055, 0.06)
            nightGlow.add(tl)
          }
          nightGlow.visible = false
          car.add(nightGlow)
          car.rotation.y = rad + (dir === 1 ? 0 : Math.PI)
          land.add(car)
          cars.push({ group: car, nightGlow, laneV, y: 0.75, span: 50, speed, offset, dir })
        }
      }
      for (let i = -24; i <= 24; i++) {
        const [x, z] = iso(i, bridgeV)
        if (Math.abs(i) % 3 === 1) {
          pole(x, 0.16, z, 0.14, 0.74, '#88a1b0')
          deck(i, bridgeV, 0.36, 0.48, 0.11, 0.5, '#b2c5d1')
        }
        if (i % 2 === 0) deck(i, bridgeV + 0.26, 0.82, 0.036, 0.18, 0.036, '#d48d7d')
      }
      deck(0, bridgeV + 0.26, 0.9, 52, 0.045, 0.045, '#de9987')
      for (const u of [...pylons, -13, 13]) {
        const [x, z] = iso(u, bridgeV)
        // Two-stage tapered distant pylon for clearer aerial depth and height.
        pole(x, 0.82, z, 0.105, 1.64, '#d4826f')
        pole(x, 2.08, z, 0.075, 1.38, '#df937f')
        for (const s of [-1, 1])
          for (let j = 1; j <= 5; j++) {
            const l = j * 0.56
            const [cx, cz] = iso(u + (s * l) / 2, bridgeV)
            pole(cx, 1.66, cz, 0.02, Math.hypot(l, 1.84), '#f2bc9a', s * Math.atan(l / 1.84), rad)
          }
      }
      for (let i = 0; i < 3; i++) {
        const duck = new T.Group()
        duck.name = 'river-duck'
        duck.scale.setScalar(i === 0 ? 1.14 : 0.93)
        batchInto(duck, () => {
          puff(0, 0, 0, 0.204, 0.121, '#fff2c3', 0.128)
          puff(0.128, 0.148, 0, 0.103, 0.106, '#fff4cc')
          puff(0.234, 0.127, 0, 0.068, 0.029, '#ff953b', 0.051)
          puff(-0.19, 0.067, 0, 0.066, 0.042, ivory)
          for (const s of [-1, 1]) {
            puff(0.171, 0.174, s * 0.087, 0.016, 0.018, iron)
            puff(-0.032, 0.036, s * 0.099, 0.117, 0.066, '#ffdd90', 0.045)
          }
        })
        land.add(duck)
        ducks.push(duck)
      }
      // The walkable west-bank path curves toward the fishing pier, outside the picnic blanket.
      for (let j = 0; j < 31; j++) {
        const k = j / 30
        const u = -2.22 - 6.55 * k
        const v = 2.16 - 0.6 * k + 0.23 * Math.sin(Math.PI * k)
        const angle = Math.atan2(-0.6 + 0.23 * Math.PI * Math.cos(Math.PI * k), -6.55)
        deck(u, v, 0.014, 0.205, 0.04, 0.59, ['#d9ae81', '#e8c198', '#cfa479'][j % 3])
        // Organic clustered grass tufts near path ends rather than mechanical uniform spacing.
        if (j === 2 || j === 4 || j === 15 || j === 24 || j === 26) {
          const [x, z] = iso(u - 0.44 * Math.sin(angle), v + 0.56 + (j % 2 ? 0.08 : -0.06))
          const s = j === 4 || j === 26 ? 0.18 : 0.24
          part(tuft, winter ? '#b0c6c3' : '#8da774', x, 0.09, z, s, s * 0.9, s * 0.82, j * 1.1)
        }
      }
      groves[1].forEach(([u, v]) => tree(...iso(u, v), 1.12, false))
      for (let i = 0; i < 10; i++)
        for (let j = 0; j < 8; j++) {
          const [x, z] = iso((i - 4.5) * 0.37, (j - 3.5) * 0.37 + 0.58)
          part(
            cube,
            (i % 2) + (j % 2) === 0 ? '#ff6261' : (i % 2) + (j % 2) === 1 ? '#ffae9a' : '#fff7df',
            x,
            0.025,
            z,
            0.372,
            0.036,
            0.372,
            rad,
          )
        }
      // Rolled binding and short cotton fringe on the two ends of the blanket.
      for (const side of [-1, 1]) {
        deck(side * 1.85, 0.58, 0.036, 0.056, 0.038, 2.99, '#ffedcc')
        deck(0, 0.58 + side * 1.48, 0.036, 3.74, 0.038, 0.056, '#ffedcc')
        for (let j = 0; j < 28; j++) {
          deck(
            side * (1.91 + 0.008 * Math.cos(j)),
            0.58 + (j - 13.5) * 0.105,
            0.024,
            0.127,
            0.029,
            0.041,
            j % 4 ? '#fff4dc' : '#e88975',
          )
        }
      }
      const [x, z] = iso(-1.55, 1.49)
      shade(x, z, 0.83, 0.54, 0.049, rad)
      const basket = detail(x, z)
      for (let j = -3; j <= 3; j++) basket(soft, '#eda754', j * 0.112, 0.259, 0.289, 0.037, 0.382, 0.036)
      basket(soft, ivory, 0, 0.452, 0.302, 0.93, 0.087, 0.042)
      for (const side of [-1, 1])
        basket(ball, trim, side * 0.092, 0.421, 0.349, 0.113, 0.068, 0.057, side * 0.37)
      basket(ball, '#ffdf93', 0, 0.421, 0.402, 0.046, 0.042, 0.03)
      // Tea service at the back edge leaves the middle clear for poses.
      deck(0, -0.52, 0.086, 0.892, 0.084, 0.615, '#c87843')
      deck(0, -0.52, 0.123, 0.827, 0.023, 0.552, '#ffdfae')
      const tea = detail(...iso(0, -0.52))
      tea(post, trim, 0.18, 0.43, -0.077, 0.138, 0.603, 0.138)
      tea(post, ivory, 0.18, 0.658, -0.077, 0.144, 0.055, 0.144)
      tea(post, '#bc6549', 0.18, 0.783, -0.077, 0.119, 0.167, 0.119)
      for (const s of [-1, 1]) {
        const u = s * 0.144 - 0.094
        tea(post, ivory, u, 0.22, 0.129, 0.114, 0.172, 0.114)
        tea(post, '#965531', u, 0.308, 0.129, 0.088, 0.012, 0.088)
        tea(ball, ivory, u + s * 0.101, 0.228, 0.129, 0.056, 0.059, 0.036)
      }
      for (let i = 0; i < 5; i++)
        part(soft, i % 2 ? wood : lightWood, x, 0.09 + i * 0.086, z, 0.83 + i * 0.02, 0.1, 0.57, rad)
      for (let i = 0; i <= 10; i++) {
        const a = i * 0.314
        const [dx, dz] = iso(0.36 * Math.cos(a), 0)
        puff(x + dx, 0.44 + 0.36 * Math.sin(a), z + dz, 0.072, 0.077, wood)
      }
      for (let i = 0; i < 5; i++)
        puff(
          x + (random() - 0.5) * 0.41,
          0.53,
          z + (random() - 0.5) * 0.38,
          0.126,
          0.129,
          i % 2 ? '#ff5045' : '#ffca40',
        )
      for (const [x, z] of [
        [-3.3, 2.5],
        [4.41, 1.87],
      ])
        bush(x, z, 0.4)
      // Keep Han River east bank & lawn clean (pinwheel stand & plaza sign removed).
    } else {
      // Keep central sand plaza wide open (lighthouse moved to northeast coastal breakwater).
      const tent = (
        u: number,
        v: number,
        y: number,
        w: number,
        h: number,
        d: number,
        clr: string,
        rot = 0,
        geometry: T.BufferGeometry = soft,
      ) => {
        const [x, z] = tentPoint(u + 2.24, v - 0.965)
        part(geometry, clr, x, y * tentScale, z, w * tentScale, h * tentScale, d * tentScale, rad, rot)
      }
      for (const s of [-1, 1]) {
        const panel = tentFabric(s)
        panels.push(panel)
        tent(-2.24 + s * 0.65, -0.25, 0.98, 2.41, 0.12, 2.14, '#fc8348', s * -1, panel.geometry)
        tent(-2.24 + s * 0.65, 0.88, 0.98, 2.48, 0.094, 0.1, '#ffdc86', s * -1)
        for (let j = 0; j < 5; j++) {
          puff(...tentBulb(s, j), 0.065, 0.072, j % 2 ? '#ff9260' : '#fffac3')
        }
      }
      const tri = new T.CylinderGeometry(1, 1, 0.08, 3)
      const [tx, tz] = tentPoint(0, -0.205)
      part(
        tri,
        '#834843',
        tx,
        0.66 * tentScale,
        tz,
        1.405 * tentScale,
        1,
        1.31 * tentScale,
        rad,
        0,
        -Math.PI / 2,
      )
      for (const s of [-1, 1]) {
        tent(-2.24 + s * 0.241, 0.995, 1.365, 0.516, 0.027, 0.031, wood, s * 0.336)
        // Contrasting rolled flaps, canvas seams and tie straps follow each roof slope.
        tent(-2.24 + s * 0.562, 0.902, 0.88, 1.91, 0.177, 0.17, '#ffb76b', -s * 1)
        for (const v of [-1.09, 0.348])
          tent(-2.24 + s * 0.689, v, 1.023, 2.387, 0.028, 0.053, '#ffce8d', -s * 1)
        tent(-2.24 + s * 0.795, 0.96, 0.55, 0.098, 0.24, 0.202, '#508e83', -s * 1)
        tent(-2.24 + s * 1.23, 0.899, 0.172, 0.115, 0.41, 0.106, '#8a563a', s * 0.149)
      }
      // The pennants hang just below the front ridge, inside the guy ropes.
      for (let j = -2; j <= 2; j++) {
        const [x, z] = tentPoint(j * 0.162, 0.034)
        part(
          cone,
          [trim, ivory, '#549995', ivory, trim][j + 2],
          x,
          (1.21 + j * j * 0.029) * tentScale,
          z,
          0.109,
          0.24,
          0.043,
          rad,
          Math.PI,
        )
      }
      tent(-2.24, -0.158, 2.019, 0.16, 0.129, 2.31, '#ffc885')
      tent(-2.24, 0.878, 0.148, 1.74, 0.117, 0.52, '#629a93')
      for (const s of [-1, 1])
        tent(-2.24 + s * 0.279, 0.676, 0.297, 0.529, 0.257, 0.282, s === 1 ? '#ef8882' : ivory, s * 0.119)
      tent(-2.24, 0, 0.057, 2.6, 0.106, 2.03, '#eb7640')
      shade(...tentPoint(0, -0.965), 1.8 * tentScale, 1.48 * tentScale, 0.013, rad)
      shade(fireX, fireZ, 0.98)
      for (let i = 0; i < 9; i++) {
        const a = i * 0.6981
        puff(
          fireX + Math.cos(a) * 0.53,
          0.114,
          fireZ + Math.sin(a) * 0.53,
          0.17,
          0.14,
          i % 2 ? '#927f79' : '#bf9884',
        )
        pole(fireX + Math.cos(a) * 0.23, 0.24, fireZ + Math.sin(a) * 0.23, 0.1, 0.81, wood, -0.93, -a)
      }
      batchInto(fireFlames, () => {
        for (let i = 0; i < 4; i++)
          part(
            cone,
            i % 2 ? '#ffb11b' : '#ff6531',
            fireX + (random() - 0.5) * 0.35,
            0.59,
            fireZ + random() * 0.25,
            0.19,
            0.63 + random() * 0.42,
            0.19,
            0,
            random() - 0.5,
          )
      })
      // Central sand stays open (wooden sign removed for cleaner beach flow).
      // Busan Haeundae/Gwangalli beach parasols (two pastel striped parasols with woven beach mat).
      const parasols: readonly [number, number, string, number][] = [
        [2.95, -0.35, '#ec7b65', 0.14],
        [4.55, -1.75, '#5da9c4', -0.11],
      ]
      for (const [pu, pv, stripeColor, tilt] of parasols) {
        const [bx, bz] = iso(pu, pv)
        shade(bx, bz, 1.15)
        pole(bx, 0.92, bz, 0.048, 1.86, '#e7d0a6', tilt, rad)
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI) / 4
          part(
            cone,
            k % 2 ? ivory : stripeColor,
            bx + 0.24 * Math.cos(a) - 0.11 * Math.sign(tilt),
            1.76,
            bz + 0.24 * Math.sin(a) - 0.11 * Math.sign(tilt),
            0.54,
            0.34,
            0.54,
            a,
            tilt,
          )
        }
        puff(bx - 0.13 * Math.sign(tilt), 1.98, bz - 0.13 * Math.sign(tilt), 0.075, 0.075, '#f4c76b')
      }
      // Woven beach mat under the second parasol.
      const [mx, mz] = iso(4.45, -1.1)
      part(soft, '#f2e0be', mx, 0.025, mz, 1.35, 0.03, 0.92, rad)
      part(soft, '#7ec0c9', mx, 0.032, mz, 1.15, 0.022, 0.18, rad)
      for (const [x, z] of [
        [-1.98, 3.15],
        [3.31, 2.37],
        [2.27, -1.53],
      ]) {
        for (let j = 0; j < 5; j++) {
          const a = j * 1.256
          part(
            ball,
            '#ff8161',
            x + 0.092 * Math.cos(a),
            0.05,
            z - 0.092 * Math.sin(a),
            0.139,
            0.048,
            0.057,
            a,
          )
        }
        puff(x, 0.064, z, 0.106, 0.056, '#ff9562')
        puff(x - 0.23, 0.034, z - 0.34, 0.115, 0.079, '#fff6cd', 0.086)
        puff(x - 0.4, 0.036, z - 0.23, 0.065, 0.045, '#f29c7a')
      }
    }
  }
  if (!nursery) {
    // Only render genuine organic landmarks (lantern, telescope, lighthouse) without artificial zone pads or billboards.
    const [u, v] = beach ? [6.8, -4.93] : sites[2].point
    const [a, b] = iso(u, v - 0.67)
    const add = detail(a, b)
    if (park) {
      // A low wooden lantern marks the firefly meadow; the lighthouse belongs to the beach.
      shade(a, b, 0.72, 0.62)
      part(soft, '#865842', a, 0.115, b, 0.75, 0.23, 0.68, rad)
      part(soft, '#a97253', a, 0.51, b, 0.57, 0.61, 0.5, rad)
      part(soft, '#f7cd84', a + 0.03, 0.57, b + 0.03, 0.37, 0.42, 0.52, rad)
      for (const side of [-1, 1]) {
        const [px, pz] = iso(u + side * 0.21, v - 0.38)
        pole(px, 0.56, pz, 0.048, 0.63, '#845a46')
      }
      part(cone, '#94604c', a, 0.94, b, 0.55, 0.37, 0.54, rad)
      puff(a, 1.15, b, 0.058, 0.072, '#e9be76')
      for (const s of [-1, 1]) {
        add(soft, '#784832', 0, 0.57 + s * 0.128, 0.31, 0.466, 0.032, 0.04)
        add(ball, '#90b758', s * 0.375, 0.24, 0.22, 0.093, 0.226, 0.083, -s * 0.57)
      }
      add(soft, '#784832', 0, 0.57, 0.31, 0.034, 0.53, 0.04)
      add(soft, trim, 0, 0.83, 0, 0.837, 0.082, 0.771)
      // Butterflies only appear in warm seasons (spring/summer), never in winter or autumn.
      if (warm)
        for (let j = 0; j < 2; j++) {
          const [fx, fz] = iso(-3.8 + j * 1.4, 2.2 + j * 0.8)
          flowers.push(new T.Vector3(fx, 0.45, fz))
          const body = new T.Group()
          body.name = 'swallowtail'
          const wings = [-1, 1].map((s) => {
            const wing = new T.Group()
            batchInto(wing, () => {
              part(ball, '#513339', s * 0.103, 0.078, 0, 0.104, 0.161, 0.042, 0, -s * 0.784)
              part(ball, '#ffbc45', s * 0.096, 0.07, 0.024, 0.075, 0.113, 0.041, 0, -s * 0.784)
              puff(s * 0.087, -0.075, 0, 0.068, 0.075, '#ffdf78', 0.047)
              puff(s * 0.14, 0.119, 0.065, 0.023, 0.025, iron)
            })
            body.add(wing)
            return wing
          })
          batchInto(body, () => puff(0, 0, 0.039, 0.026, 0.106, iron, 0.034))
          butterflies.push({ body, wings })
          land.add(body)
        }
    } else if (river) {
      // The Han River's night-view / stargazing telescope overlooking the skyline.
      shade(a, b, 0.76, 0.63)
      part(post, '#8c9790', a, 0.115, b, 0.58, 0.23, 0.58, rad)
      pole(a, 0.59, b, 0.09, 0.94, '#547977')
      for (const s of [-1, 1]) {
        add(post, wood, s * 0.19, 0.591, 0, 0.049, 0.905, 0.049, s * 0.423)
        add(post, '#ffd28d', s * 0.359, 0.243, 0, 0.068, 0.122, 0.068)
        add(post, '#ffcc78', s * 0.215, 1.25 - s * 0.16, 0, 0.241, 0.066, 0.241, 0.93)
      }
      add(post, iron, 0.417, 0.94, 0, 0.128, 0.257, 0.128, 0.93)
      puff(a, 1.06, b, 0.18, 0.15, '#c3a679')
      part(post, '#78969a', a, 1.25, b, 0.22, 0.89, 0.22, rad, 0.93)
      const [lensX, lensZ] = iso(u - 0.37, v - 0.67)
      part(post, '#d8ad74', lensX, 1.5, lensZ, 0.26, 0.16, 0.26, rad, 0.93)
      puff(lensX - 0.035, 1.53, lensZ + 0.038, 0.13, 0.092, '#547c88')
    } else {
      // Cheongsapo-style stone breakwater jetty leading out to the red-white lighthouse on the northeast sea edge.
      for (let j = 0; j < 7; j++) {
        const [jx, jz] = iso(6.8, -3.7 - j * 0.34)
        part(soft, j % 2 ? '#c5bbb0' : '#d6cdc2', jx, 0.04, jz, 1.18, 0.22, 0.34, rad)
      }
      for (const [ru, rv, rs] of [
        [6.1, -5.2, 0.36],
        [7.5, -5.4, 0.38],
        [6.3, -6.1, 0.32],
        [7.3, -6.2, 0.34],
      ] as const) {
        const [rx, rz] = iso(ru, rv)
        puff(rx, 0.08, rz, rs * 1.2, rs * 0.72, '#a79e96', rs)
      }
      shade(a, b, 0.87, 0.66)
      pole(a, 0.091, b, 0.586, 0.18, '#846759')
      for (let j = 0; j < 4; j++)
        pole(
          a,
          0.24 + j * 0.46,
          b,
          0.51 - j * 0.045,
          0.5,
          j % 2 ? '#fff3d9' : beach ? '#d44c43' : '#658f90',
        )
      add(soft, '#6b4642', 0, 0.338, 0.462, 0.32, 0.503, 0.087)
      add(soft, '#528890', 0, 0.323, 0.505, 0.241, 0.448, 0.043)
      add(ball, '#ffcf59', 0.073, 0.333, 0.536, 0.033, 0.033, 0.024)
      for (const y of [0.88, 1.53]) {
        add(ball, wood, 0, y, 0.437 - y * 0.054, 0.138, 0.143, 0.064)
        add(ball, '#345675', 0, y, 0.486 - y * 0.054, 0.099, 0.099, 0.037)
        add(ball, ivory, -0.022, y + 0.033, 0.514 - y * 0.054, 0.029, 0.028, 0.022)
      }
      pole(a, 1.97, b, 0.562, 0.14, '#65473e')
      for (let j = 0; j < 10; j++) {
        const ang = (j * Math.PI) / 5
        const [dx, dz] = iso(0.487 * Math.sin(ang), 0.487 * Math.cos(ang))
        pole(a + dx, 2.12, b + dz, 0.021, 0.268, iron)
        part(soft, iron, a + dx, 2.237, b + dz, 0.334, 0.042, 0.045, rad + ang)
        if (j % 2 === 0) pole(a + dx * 0.675, 2.253, b + dz * 0.675, 0.029, 0.474, '#754936')
      }
      pole(a, 2.24, b, 0.33, 0.45, '#ffdb68')
      part(cone, '#bc5141', a, 2.72, b, 0.56, 0.56, 0.56)
      puff(a, 3.02, b, 0.09, 0.1, '#ffe578')
    }
    void marker
    // Plaza pads removed across all 3 maps for natural, uncluttered ground flow.
    // Real-world spatial zoning & full-widescreen diorama framing (Animal Crossing / Yeouido Han River / Coastal Cove).
    if (park) {
      for (const [u, v, size] of borderTrees[0]) tree(...iso(u, v), size, size > 1.09)
      for (const [u, v] of trailLights[0]) lamp(...iso(u, v))
      // Back-wall & side woodland trees framing the widescreen park so there is never an empty void.
      const parkBackdrop: readonly [number, number, number, boolean][] = [
        [-15.5, -6.4, 1.18, true],
        [-12.2, -9.8, 1.24, false],
        [-8.2, -11.4, 1.16, true],
        [-3.2, -12.2, 1.22, false],
        [2.6, -12.0, 1.18, true],
        [8.4, -11.6, 1.22, false],
        [14.9, -7.6, 1.18, true],
        [16.6, -1.8, 1.16, false],
        [15.4, 4.4, 1.12, true],
        [13.4, 9.8, 1.06, false],
        [-14.2, 7.6, 1.08, false],
        [-11.8, 11.4, 1.04, true],
        [8.4, 12.6, 1.02, false],
      ]
      for (const [ou, ov, ok, pinkTree] of parkBackdrop) tree(...iso(ou, ov), ok, pinkTree)
      // Park Zone A: Cozy wooden park gazebo (정자) placed in an open northeast pocket clear of all trees.
      const [gu2, gv2] = [10.8, -8.0]
      const [gx, gz] = iso(gu2, gv2)
      shade(gx, gz, 2.35, 2.05, 0.02, rad)
      part(soft, '#cfa074', gx, 0.12, gz, 2.45, 0.24, 2.15, rad)
      for (const sx of [-0.95, 0.95])
        for (const sz of [-0.8, 0.8]) {
          const [px, pz] = iso(gu2 + sx, gv2 + sz)
          pole(px, 1.05, pz, 0.11, 1.85, wood)
        }
      part(cone, '#b66b52', gx, 2.38, gz, 1.98, 0.95, 1.85, rad)
      puff(gx, 2.9, gz, 0.12, 0.12, '#f4c974')
      if (winter) part(cone, '#f8fbff', gx, 2.46, gz, 1.86, 0.82, 1.72, rad)
      // Gazebo vignette accents: flanking stone lantern & low shrub pair framing the entrance.
      bush(...iso(gu2 - 1.55, gv2 + 0.95), 0.42)
      bush(...iso(gu2 + 1.55, gv2 + 0.95), 0.38)
      // Park Zone B: Natural pond stones & reeds ringing the west woodland pond ([-12.4, 1.55]).
      for (let i = 0; i < 14; i++) {
        const a = (i * 2 * Math.PI) / 14
        if (Math.abs(Math.cos(a) - 1) < 0.22) continue // Leave pier entrance open.
        const [rx, rz] = iso(-12.4 + 3.9 * Math.cos(a), 1.55 + 2.95 * Math.sin(a))
        const rs = 0.26 + 0.11 * Math.sin(i * 3)
        puff(rx, rs * 0.45, rz, rs * 1.4, rs * 0.9, winter ? '#c3d0d8' : '#a7a298', rs * 1.2)
        if (winter) puff(rx, rs * 0.82, rz, rs * 1.05, rs * 0.36, '#ffffff', rs * 0.9)
        if (i % 2 === 0) {
          pole(rx + 0.14, 0.26, rz + 0.1, 0.022, 0.52, winter ? '#97a18c' : '#6c9c5e')
          puff(rx + 0.14, 0.52, rz + 0.1, 0.045, 0.11, '#b57b52')
        }
      }
      // Park Zone C: Extra cozy park trail benches & perimeter bushes.
      bench(7.8, 4.6)
      bench(-6.8, 8.2)
      for (const [bx, bz, bs] of [
        [-13.5, -2.5, 0.52],
        [-10.4, -7.8, 0.56],
        [4.8, -9.2, 0.54],
        [12.4, -4.6, 0.52],
        [12.8, 2.2, 0.5],
        [4.5, 10.6, 0.48],
        [-4.2, 11.2, 0.46],
      ] as const) {
        const [px, pz] = iso(bx, bz)
        bush(px, pz, bs)
        if (winter) puff(px, bs * 0.95, pz, bs * 1.1, bs * 0.45, '#f7fbff', bs)
      }
    } else if (river) {
      for (const [u, v, size] of borderTrees[1]) tree(...iso(u, v), size, false)
      for (const [u, v] of trailLights[1]) lamp(...iso(u, v))
      // Han River Zone A: Full-widescreen south & side shade trees kept strictly off the walk/bike lanes.
      const riverBackdrop: readonly [number, number, number][] = [
        [-15.2, 12.9, 1.12],
        [-11.8, 13.1, 1.14],
        [-2.2, 13.3, 1.08],
        [4.2, 13.4, 1.14],
        [11.8, 13.2, 1.12],
        [15.6, 12.8, 1.15],
        [16.2, 1.8, 1.12],
        [14.8, -3.2, 1.06],
      ]
      for (const [ou, ov, ok] of riverBackdrop) tree(...iso(ou, ov), ok, false)
      // Han River Zone B: Continuous riverside promenade railing & viewing benches along the water embankment!
      for (let i = -7; i <= 18; i += 2) {
        const vRail = -5.35 + 0.42 * Math.cos(i * 0.14)
        const [rx, rz] = iso(i, vRail)
        pole(rx, 0.34, rz, 0.045, 0.68, '#7a8a92')
        if (i < 18) {
          const [mx, mz] = iso(i + 1, vRail)
          part(soft, '#c69b74', mx, 0.64, mz, 2.02, 0.07, 0.08, rad)
          part(soft, '#9aa8b0', mx, 0.34, mz, 2.02, 0.04, 0.04, rad)
        }
      }
      for (const [lu2, lv2] of [
        [-5.5, -4.75],
        [4.8, -4.8],
        [12.8, -4.65],
        [-12.2, 7.8],
        [12.2, 7.6],
      ] as const) {
        lamp(...iso(lu2, lv2))
      }
      bench(4.8, -3.45)
      bench(-4.8, -3.45)
      // Han River Zone C: Iconic Han River Ramen & Convenience Kiosk (한강 매점) on the east lawn!
      const [ku, kv] = [10.6, -1.5]
      const [kx, kz] = iso(ku, kv)
      shade(kx, kz, 2.4, 1.75, 0.02, rad)
      part(soft, '#fff7e6', kx, 0.88, kz, 2.55, 1.76, 1.65, rad)
      part(soft, '#5ca89f', kx, 1.84, kz, 2.75, 0.24, 1.85, rad)
      const kAdd = detail(kx, kz)
      // Glowing counter window & warm striped awning.
      kAdd(soft, '#ffe8b0', 0, 1.02, 0.84, 1.78, 0.72, 0.06)
      kAdd(soft, wood, 0, 0.62, 0.94, 1.92, 0.1, 0.28)
      for (let s = -3; s <= 3; s++) {
        kAdd(soft, s % 2 ? ivory : '#e67e6a', s * 0.32, 1.48, 0.98, 0.32, 0.14, 0.56, 0)
      }
      // Two outdoor round snack tables beside the Han River kiosk.
      for (const tu of [ku - 2.1, ku + 2.1]) {
        const [tx, tz] = iso(tu, kv + 1.1)
        shade(tx, tz, 0.56)
        pole(tx, 0.34, tz, 0.07, 0.68, iron)
        part(post, '#fff2d8', tx, 0.68, tz, 0.48, 0.06, 0.48)
      }
      // Han River Zone D: Storybook A-frame picnic tent modeled after the beach tent's beloved craft (mint-sage & cream canvas + bunting + cushions)!
      {
        const [tu2, tv2] = [-7.8, -2.3]
        const s = 0.84
        const rTent = (
          du: number,
          dv: number,
          y: number,
          w: number,
          h: number,
          d: number,
          clr: string,
          rot = 0,
          geometry: T.BufferGeometry = soft,
        ) => {
          const [x, z] = iso(tu2 + du * s, tv2 + dv * s)
          part(geometry, clr, x, y * s, z, w * s, h * s, d * s, rad, rot)
        }
        shade(...iso(tu2, tv2), 1.75 * s, 1.48 * s, 0.015, rad)
        // Pitched mint-sage canvas roof panels & cream front trim
        for (const side of [-1, 1]) {
          rTent(side * 0.65, -0.25, 0.98, 2.38, 0.12, 2.08, '#6bb3a8', side * -1)
          rTent(side * 0.65, 0.84, 0.98, 2.44, 0.09, 0.1, '#fff3da', side * -1)
          // Rolled cream side flaps & wooden stakes
          rTent(side * 0.56, 0.86, 0.88, 1.85, 0.17, 0.16, '#f6d899', -side * 1)
          rTent(side * 0.24, 0.96, 1.36, 0.5, 0.03, 0.03, wood, side * 0.34)
          rTent(side * 1.22, 0.86, 0.17, 0.11, 0.4, 0.1, '#8a563a', side * 0.15)
        }
        // Dark shaded interior triangle
        const rTri = new T.CylinderGeometry(1, 1, 0.08, 3)
        const [rtx, rtz] = iso(tu2, tv2 - 0.16 * s)
        part(rTri, '#4c6666', rtx, 0.66 * s, rtz, 1.38 * s, 1, 1.28 * s, rad, 0, -Math.PI / 2)
        // Hanging pastel bunting pennants across the front ridge
        for (let j = -2; j <= 2; j++) {
          const [px, pz] = iso(tu2 + j * 0.16 * s, tv2 + 0.78 * s)
          part(
            cone,
            ['#f28c7b', ivory, '#f6c86e', ivory, '#7ec2c4'][j + 2],
            px,
            (1.22 + j * j * 0.028) * s,
            pz,
            0.1,
            0.22,
            0.04,
            rad,
            Math.PI,
          )
        }
        // Ridge beam, cozy floor mat & pillows
        rTent(0, -0.16, 2.0, 0.16, 0.13, 2.25, '#f2d49b')
        rTent(0, 0.84, 0.14, 1.7, 0.11, 0.5, '#e89378')
        for (const side of [-1, 1])
          rTent(side * 0.28, 0.66, 0.29, 0.52, 0.25, 0.27, side === 1 ? '#f2957a' : ivory, side * 0.12)
        rTent(0, 0, 0.055, 2.52, 0.1, 1.98, '#589b92')
        // Picnic mat & pastel cooler tucked neatly beside the tent entrance.
        const [tmx, tmz] = iso(tu2 + 0.15, tv2 + 1.48)
        part(soft, '#f2e0be', tmx, 0.025, tmz, 1.28, 0.03, 0.78, rad)
        part(soft, '#e88b78', tmx, 0.032, tmz, 1.12, 0.02, 0.15, rad)
        const [tcx, tcz] = iso(tu2 - 1.35, tv2 + 0.92)
        shade(tcx, tcz, 0.34)
        part(soft, '#7ec2c4', tcx, 0.18, tcz, 0.4, 0.3, 0.28, rad)
        part(soft, '#fff7e8', tcx, 0.34, tcz, 0.43, 0.055, 0.31, rad)
      }
      // Clustered Han River embankment reeds (pockets on left/right water edge, leaving central duck view open).
      const reedPockets: readonly [number, number, number][] = [
        [-6.6, -5.68, 5],
        [-3.2, -5.42, 4],
        [2.6, -5.44, 5],
        [7.4, -5.56, 5],
        [11.8, -5.78, 4],
      ]
      for (const [ru, rv, count] of reedPockets) {
        for (let j = 0; j < count; j++) {
          const offU = (j - (count - 1) / 2) * 0.24
          const offV = 0.08 * Math.sin(j * 1.9)
          const [rx, rz] = iso(ru + offU, rv + offV)
          const h = 0.42 + 0.18 * Math.abs(Math.cos(j * 1.3 + ru))
          pole(rx, h * 0.5, rz, 0.022, h, winter ? '#a6ac96' : '#7f9b63', (j % 2 ? 0.08 : -0.07))
          if (j % 2 === 0) puff(rx, h + 0.03, rz, 0.048, 0.13, '#c89a6a')
        }
      }
    } else {
      // Beach: lush coastal headlands, clustered dune grass & shells, and distant sea islets.
      for (const [ru, rv, rs] of duneRocks) {
        const [rx, rz] = iso(ru, rv)
        shade(rx, rz, rs * 2.1)
        puff(rx, rs * 0.45, rz, rs * 1.35, rs * 0.85, '#bca493', rs * 1.15)
        puff(rx + rs * 0.65, rs * 0.28, rz - rs * 0.3, rs * 0.85, rs * 0.55, '#cbb5a4', rs * 0.78)
        for (let k = -2; k <= 2; k++) {
          pole(rx + k * 0.16, 0.26, rz + 0.34, 0.022, 0.44 + Math.abs(k) * 0.05, '#8ea96a', k * 0.22)
        }
      }
      // Low coastal pebble/rock + sea-oats dune grass + shell clusters tucked strictly near outer sand margins (preserving central 60% negative space).
      const beachClusters: readonly [number, number, boolean][] = [
        [-6.8, -2.9, true],
        [5.8, -3.4, true],
        [-5.8, 7.6, false],
        [5.8, 7.4, true],
      ]
      for (const [cu, cv, withGrass] of beachClusters) {
        const [cx2, cz2] = iso(cu, cv)
        shade(cx2, cz2, 0.62)
        puff(cx2, 0.11, cz2, 0.34, 0.2, '#c3ad9b', 0.28)
        puff(cx2 + 0.24, 0.07, cz2 - 0.12, 0.21, 0.13, '#d4bfa9', 0.18)
        puff(cx2 - 0.22, 0.036, cz2 + 0.19, 0.09, 0.048, '#fff2dc', 0.075)
        puff(cx2 - 0.06, 0.032, cz2 + 0.28, 0.07, 0.042, '#f4a688', 0.065)
        if (withGrass) {
          for (let k = -2; k <= 2; k++) {
            const h = 0.34 + 0.12 * (2 - Math.abs(k))
            pole(cx2 + k * 0.11, h * 0.5, cz2 - 0.16, 0.02, h, '#87a866', k * 0.19)
          }
        }
      }
      // Serene low horizon sunset: wide soft peach-lavender atmospheric wash + tiny delicate sun core + fine rose-gold sea shimmer.
      const sunCanvas = document.createElement('canvas')
      sunCanvas.width = 512
      sunCanvas.height = 256
      const sctx = sunCanvas.getContext('2d')!
      // Wide horizontal rosy-coral atmospheric band spreading gently across the horizon.
      const bandGrad = sctx.createRadialGradient(256, 152, 6, 256, 152, 240)
      bandGrad.addColorStop(0, 'rgba(255, 186, 138, 0.78)')
      bandGrad.addColorStop(0.24, 'rgba(242, 132, 114, 0.48)')
      bandGrad.addColorStop(0.58, 'rgba(206, 112, 132, 0.22)')
      bandGrad.addColorStop(1, 'rgba(164, 102, 134, 0)')
      sctx.fillStyle = bandGrad
      sctx.fillRect(0, 0, 512, 256)
      // Tiny, calm setting sun pinpoint right above the distant sea line (warm coral-gold core).
      const coreGrad = sctx.createRadialGradient(256, 152, 0, 256, 152, 28)
      coreGrad.addColorStop(0, 'rgba(255, 244, 214, 1)')
      coreGrad.addColorStop(0.32, 'rgba(255, 186, 128, 0.92)')
      coreGrad.addColorStop(0.68, 'rgba(240, 122, 104, 0.4)')
      coreGrad.addColorStop(1, 'rgba(220, 104, 108, 0)')
      sctx.fillStyle = coreGrad
      sctx.beginPath()
      sctx.arc(256, 152, 28, 0, Math.PI * 2)
      sctx.fill()
      const sunTex = new T.CanvasTexture(sunCanvas)

      const [sunX, sunZ] = iso(0.2, -14.8)
      const sunBillboard = new T.Mesh(
        new T.PlaneGeometry(16, 6.2),
        new T.MeshBasicMaterial({
          map: sunTex,
          transparent: true,
          depthWrite: false,
          toneMapped: false,
        }),
      )
      sunBillboard.position.set(sunX, 1.85, sunZ)
      sunBillboard.rotation.set(-Math.atan(Math.SQRT1_2), rad, 0, 'YXZ')
      duskSun.add(sunBillboard)

      // Delicate, low-contrast rosy-coral sunset shimmer rippling gently across the dusk sea.
      const pathCanvas = document.createElement('canvas')
      pathCanvas.width = 256
      pathCanvas.height = 512
      const pctx = pathCanvas.getContext('2d')!
      const pg = pctx.createRadialGradient(128, 130, 8, 128, 190, 118)
      pg.addColorStop(0, 'rgba(255, 168, 128, 0.28)')
      pg.addColorStop(0.5, 'rgba(230, 124, 122, 0.14)')
      pg.addColorStop(1, 'rgba(180, 108, 136, 0)')
      pctx.fillStyle = pg
      pctx.fillRect(0, 0, 256, 512)
      for (let i = 0; i < 34; i++) {
        const f = i / 34
        const y = 18 + f * 430
        const w = (26 + f * 18) * (0.55 + 0.45 * Math.abs(Math.sin(i * 4.1)))
        const x = 128 + Math.sin(i * 5.3) * (12 + f * 22)
        const a = Math.sin(Math.PI * (1 - f * 0.88)) * (0.2 + 0.14 * Math.cos(i * 2.7))
        pctx.fillStyle = `rgba(255, 194, 152, ${Math.max(0.03, a).toFixed(2)})`
        pctx.beginPath()
        pctx.ellipse(x, y, w, 1.3 + f * 0.9, 0, 0, Math.PI * 2)
        pctx.fill()
      }
      const pathTex = new T.CanvasTexture(pathCanvas)
      const [pxSun, pzSun] = iso(0.2, -10.2)
      const sunPathMesh = new T.Mesh(
        new T.PlaneGeometry(7.2, 8.8),
        new T.MeshBasicMaterial({
          map: pathTex,
          transparent: true,
          depthWrite: false,
          toneMapped: false,
        }),
      )
      sunPathMesh.rotation.set(-Math.PI / 2, 0, rad)
      sunPathMesh.position.set(pxSun, -0.072, pzSun)
      duskSun.add(sunPathMesh)

      // Busan Gwangalli/Cheongsapo coastal cafe house on the east sand bar (white stucco + ocean-mint roof + awning).
      const [hu, hv] = [9.2, -1.6]
      const [hx, hz] = iso(hu, hv)
      shade(hx, hz, 2.0, 1.5, 0.02, rad)
      part(soft, '#fff8ed', hx, 0.76, hz, 1.95, 1.52, 1.4, rad)
      part(soft, '#5da6ad', hx, 1.62, hz, 2.14, 0.22, 1.58, rad)
      const hAdd = detail(hx, hz)
      hAdd(soft, '#ffe9b8', 0, 0.86, 0.72, 1.24, 0.62, 0.06)
      hAdd(soft, wood, 0, 0.52, 0.82, 1.38, 0.08, 0.24)
      for (let s = -2; s <= 2; s++) {
        hAdd(soft, s % 2 ? ivory : '#68b4bd', s * 0.3, 1.26, 0.86, 0.3, 0.12, 0.44, 0)
      }
      hAdd(soft, '#7ec8c9', -1.02, 0.74, 0.42, 0.3, 1.16, 0.06, 0.16)
      hAdd(soft, '#f2957a', -0.74, 0.72, 0.5, 0.28, 1.1, 0.06, -0.14)

      // Busan beachfront promenade lamps + seaside benches & bus stop shelter along the street.
      for (const [lu, lv] of [
        [-13.5, 10.1],
        [-7.5, 10.1],
        [-1.8, 10.1],
        [4.2, 10.1],
        [9.8, 10.1],
        [15.4, 10.1],
      ] as const) {
        lamp(...iso(lu, lv))
      }
      // Outer beach framing: naturally fill far-left & far-right sand flanks (outside walkable |u| <= 10.8) with Busan beach life (no trees on the sand).
      const beachParasol = (pu: number, pv: number, stripeColor: string, tilt: number, withLounger = true) => {
        const [bx, bz] = iso(pu, pv)
        shade(bx, bz, 1.1)
        pole(bx, 0.9, bz, 0.046, 1.82, '#e7d0a6', tilt, rad)
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI) / 4
          part(
            cone,
            k % 2 ? ivory : stripeColor,
            bx + 0.23 * Math.cos(a) - 0.1 * Math.sign(tilt),
            1.72,
            bz + 0.23 * Math.sin(a) - 0.1 * Math.sign(tilt),
            0.52,
            0.33,
            0.52,
            a,
            tilt,
          )
        }
        puff(bx - 0.12 * Math.sign(tilt), 1.94, bz - 0.12 * Math.sign(tilt), 0.07, 0.07, '#f4c76b')
        if (withLounger) {
          const [lx, lz] = iso(pu + (tilt > 0 ? 0.55 : -0.55), pv + 0.42)
          shade(lx, lz, 0.85, 0.52, 0.016, rad)
          part(soft, '#e2be91', lx, 0.14, lz, 0.62, 0.08, 1.22, rad)
          part(soft, '#fff6e4', lx, 0.19, lz, 0.54, 0.05, 1.12, rad)
          part(soft, stripeColor, lx, 0.26, lz - 0.36, 0.52, 0.18, 0.32, rad, 0.35)
        }
      }
      // East Surf & Rescue Vignette: Lifeguard watchtower (Anchor) + surfboard rental rack + matching parasol/lounger set, surrounded by calm open sand.
      {
        const [lu, lv] = [13.4, 1.4]
        const [lx, lz] = iso(lu, lv)
        shade(lx, lz, 1.65, 1.45, 0.02, rad)
        for (const sx of [-0.58, 0.58])
          for (const sz of [-0.52, 0.52]) {
            const [px, pz] = iso(lu + sx, lv + sz)
            pole(px, 0.65, pz, 0.07, 1.32, '#c89b6e')
          }
        part(soft, '#e8c99d', lx, 1.28, lz, 1.48, 0.12, 1.34, rad)
        part(soft, '#fff7e8', lx, 1.66, lz, 1.32, 0.64, 1.18, rad)
        part(soft, '#e67862', lx, 2.24, lz, 1.64, 0.16, 1.48, rad)
        const lg = detail(lx, lz)
        lg(soft, '#a9d7e3', 0, 1.72, 0.6, 0.94, 0.34, 0.05)
        lg(soft, '#e65b55', 0.72, 1.56, 0.22, 0.12, 0.42, 0.14)
        for (const s of [-0.2, 0.2]) lg(soft, '#b8875b', s, 0.68, 0.76, 0.055, 1.36, 0.055)
        for (let r = 0; r < 4; r++) lg(soft, '#d9aa7e', 0, 0.26 + r * 0.28, 0.78, 0.44, 0.045, 0.05)
      }
      // Surfboard rental rack paired right beside the watchtower (same vignette cluster).
      {
        const [su, sv] = [15.4, 2.2]
        const [sx, sz] = iso(su, sv)
        shade(sx, sz, 1.5, 0.75, 0.02, rad)
        part(soft, '#c7976b', sx, 0.06, sz, 1.75, 0.12, 0.58, rad)
        for (const dx of [-0.72, 0.72]) {
          const [px, pz] = iso(su + dx, sv - 0.18)
          pole(px, 0.58, pz, 0.05, 1.1, '#b58459')
        }
        part(soft, '#d8ab7e', sx, 0.94, sz - 0.12, 1.68, 0.07, 0.08, rad)
        const boardColors = ['#f28c7b', '#6ec5c2', '#f6c86e', '#8faed4']
        boardColors.forEach((bc, idx) => {
          const [bx, bz] = iso(su - 0.54 + idx * 0.36, sv)
          part(soft, bc, bx, 0.72, bz, 0.24, 1.28, 0.07, rad, idx % 2 ? 0.06 : -0.05)
          part(soft, ivory, bx, 0.72, bz + 0.02, 0.06, 1.1, 0.08, rad, idx % 2 ? 0.06 : -0.05)
        })
      }
      beachParasol(14.6, 5.4, '#f2957a', 0.12, true)
      beachParasol(16.6, 5.8, '#62b0c9', -0.1, true)
      // West Beach Activity Vignette: Volleyball court with crisp sand boundary lines (Anchor) + life-ring stand + paired resort parasol lounge.
      {
        const [vu, vv] = [-14.2, 2.0]
        const courtHalfU = 2.55
        const courtHalfV = 1.52
        // White boundary tapes laid directly on the sand around the court
        const [cxTop, czTop] = iso(vu, vv - courtHalfV)
        const [cxBot, czBot] = iso(vu, vv + courtHalfV)
        const [cxLeft, czLeft] = iso(vu - courtHalfU, vv)
        const [cxRight, czRight] = iso(vu + courtHalfU, vv)
        const [cxMid, czMid] = iso(vu, vv)
        part(soft, '#fff7e6', cxTop, 0.022, czTop, courtHalfU * 2 + 0.08, 0.02, 0.09, rad)
        part(soft, '#fff7e6', cxBot, 0.022, czBot, courtHalfU * 2 + 0.08, 0.02, 0.09, rad)
        part(soft, '#fff7e6', cxLeft, 0.022, czLeft, 0.09, 0.02, courtHalfV * 2 + 0.08, rad)
        part(soft, '#fff7e6', cxRight, 0.022, czRight, 0.09, 0.02, courtHalfV * 2 + 0.08, rad)
        // Center line under the net
        part(soft, '#f7e5c6', cxMid, 0.02, czMid, 0.06, 0.018, courtHalfV * 2, rad)
        // Four tiny coral corner anchor pegs
        for (const su of [-courtHalfU, courtHalfU])
          for (const sv of [-courtHalfV, courtHalfV]) {
            const [px, pz] = iso(vu + su, vv + sv)
            pole(px, 0.08, pz, 0.04, 0.16, '#e67862')
          }
        // Net posts & top/bottom tape + vertical mesh cords
        for (const dv of [-courtHalfV, courtHalfV]) {
          const [px, pz] = iso(vu, vv + dv)
          shade(px, pz, 0.36)
          pole(px, 0.92, pz, 0.055, 1.84, '#d9b589')
        }
        part(soft, '#fffaf0', cxMid, 1.72, czMid, 0.08, 0.09, courtHalfV * 2, rad)
        part(soft, '#e8e2d5', cxMid, 1.38, czMid, 0.026, 0.6, courtHalfV * 2 - 0.06, rad)
        part(soft, '#fffaf0', cxMid, 1.06, czMid, 0.06, 0.06, courtHalfV * 2, rad)
        for (let k = -4; k <= 4; k++) {
          const [mx, mz] = iso(vu, vv + k * 0.33)
          pole(mx, 1.38, mz, 0.012, 0.62, '#fff5e4')
        }
        const [bx, bz] = iso(vu + 1.05, vv + 0.32)
        puff(bx, 0.14, bz, 0.15, 0.15, '#fff6d8')
        puff(bx + 0.03, 0.15, bz, 0.12, 0.12, '#f28c7b')
      }
      {
        const [ru, rv] = [-12.4, 7.6]
        const [rx, rz] = iso(ru, rv)
        shade(rx, rz, 0.45)
        pole(rx, 0.68, rz, 0.06, 1.36, '#c7976b')
        part(soft, '#fff7e8', rx, 1.02, rz + 0.05, 0.48, 0.48, 0.12, rad)
        part(soft, '#e85d5d', rx, 1.02, rz + 0.06, 0.5, 0.14, 0.13, rad)
        part(soft, '#e85d5d', rx, 1.02, rz + 0.06, 0.14, 0.5, 0.13, rad)
      }
      beachParasol(-16.4, 5.8, '#ec7b65', 0.11, true)
      beachParasol(-17.4, -0.6, '#62b0c9', -0.12, true)
      // Two balanced headland rock/dune-grass clusters framing the outer north corners (avoiding scattered prop salad).
      for (const [ru, rv, rs] of [
        [16.8, -3.6, 0.66],
        [-16.2, -3.6, 0.64],
      ] as const) {
        const [rx, rz] = iso(ru, rv)
        shade(rx, rz, rs * 2.0)
        puff(rx, rs * 0.45, rz, rs * 1.35, rs * 0.85, '#bca493', rs * 1.15)
        puff(rx + rs * 0.6, rs * 0.28, rz - rs * 0.25, rs * 0.82, rs * 0.52, '#cbb5a4', rs * 0.75)
        for (let k = -2; k <= 2; k++) {
          pole(rx + k * 0.15, 0.26, rz + 0.32, 0.022, 0.44 + Math.abs(k) * 0.05, '#8ea96a', k * 0.21)
        }
      }
      // Cozy coastal bus stop shelter (해변 정류장) on the boardwalk side.
      const [bsx, bsz] = iso(-4.8, 10.8)
      shade(bsx, bsz, 1.45, 0.65, 0.02, rad)
      part(soft, '#588299', bsx, 0.78, bsz, 1.55, 0.1, 0.68, rad)
      for (const sx of [-0.62, 0.62]) {
        const [px, pz] = iso(-4.8 + sx, 10.8)
        pole(px, 0.4, pz, 0.055, 0.76, '#6f8796')
      }
      part(soft, '#d9a474', bsx, 0.24, bsz, 1.05, 0.08, 0.34, rad)
      // Sidewalk outdoor cafe tables & potted planters along the storefront edge (v = 14.25).
      for (const tu of [-6.4, -3.2, 0.1, 7.0]) {
        const [tx2, tz2] = iso(tu, 14.15)
        shade(tx2, tz2, 0.42)
        pole(tx2, 0.28, tz2, 0.045, 0.54, '#6e5c52')
        part(post, '#fff6e4', tx2, 0.56, tz2, 0.36, 0.05, 0.36)
      }
      for (const pu of [-8.2, -1.6, 5.2, 11.8]) {
        const [px2, pz2] = iso(pu, 10.95)
        part(soft, '#c89e78', px2, 0.16, pz2, 0.48, 0.32, 0.42, rad)
        puff(px2, 0.4, pz2, 0.26, 0.22, winter ? '#6e9488' : '#65a36e', 0.24)
      }

      // Stylized pastel vehicles driving smoothly along the two-way Busan coastal avenue (v = 12.15 & 13.45).
      const vehicleSpecs: readonly [
        laneV: number,
        dir: 1 | -1,
        speed: number,
        offset: number,
        bodyColor: string,
        roofColor: string,
        style: 'surf-car' | 'luggage-car' | 'bus' | 'hatchback',
      ][] = [
        [12.15, -1, 2.35, 0.12, '#f28c7b', '#fff5e4', 'surf-car'],
        [12.15, -1, 2.35, 0.62, '#7ec2c4', '#ffffff', 'luggage-car'],
        [13.45, 1, 1.95, 0.28, '#f6c86e', '#fff8e8', 'bus'],
        [13.45, 1, 1.95, 0.78, '#8faed4', '#f2f7fb', 'hatchback'],
      ]
      const headGlowMat = new T.MeshBasicMaterial({
        color: 0xfff5cc,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        toneMapped: false,
      })
      // Physically modeled conical headlight beam on asphalt: narrow at the lens, fanning outward with inverse-square + soft Gaussian edge falloff.
      const beamCanvas = document.createElement('canvas')
      beamCanvas.width = 256
      beamCanvas.height = 128
      const bctx = beamCanvas.getContext('2d')!
      const imgData = bctx.createImageData(256, 128)
      for (let py = 0; py < 128; py++) {
        const ny = (py - 63.5) / 63.5 // -1..1 across width
        for (let px = 0; px < 256; px++) {
          const nx = px / 255 // 0 at lens -> 1 at far tip
          // Narrow aperture at lens (0.14), widening smoothly forward (up to 0.96)
          const halfSpread = 0.14 + 0.82 * Math.pow(nx, 0.85)
          const ang = Math.abs(ny) / halfSpread
          if (ang >= 1) continue
          // Smooth angular Gaussian falloff + inverse-square longitudinal attenuation + soft near/far fade
          const angular = Math.pow(Math.cos((ang * Math.PI) / 2), 2.1)
          const distAtten = (1 / (1 + 5.2 * nx * nx)) * Math.min(1, nx * 18) * Math.pow(1 - nx, 1.35)
          const a = Math.min(1, angular * distAtten * 0.72)
          const idx = (py * 256 + px) * 4
          imgData.data[idx] = 255
          imgData.data[idx + 1] = Math.round(244 - nx * 24)
          imgData.data[idx + 2] = Math.round(198 - nx * 46)
          imgData.data[idx + 3] = Math.round(a * 255)
        }
      }
      bctx.putImageData(imgData, 0, 0)
      const beamTex = new T.CanvasTexture(beamCanvas)
      const headBeamMat = new T.MeshBasicMaterial({
        map: beamTex,
        transparent: true,
        opacity: 0.88,
        blending: T.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
      // Subtle soft red asphalt glow right behind taillights
      const tailCanvas = document.createElement('canvas')
      tailCanvas.width = 64
      tailCanvas.height = 64
      const tctx = tailCanvas.getContext('2d')!
      const tg = tctx.createRadialGradient(54, 32, 2, 40, 32, 30)
      tg.addColorStop(0, 'rgba(255, 88, 78, 0.42)')
      tg.addColorStop(0.45, 'rgba(240, 64, 64, 0.16)')
      tg.addColorStop(1, 'rgba(220, 48, 48, 0)')
      tctx.fillStyle = tg
      tctx.fillRect(0, 0, 64, 64)
      const tailPoolTex = new T.CanvasTexture(tailCanvas)
      const tailPoolMat = new T.MeshBasicMaterial({
        map: tailPoolTex,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
      const tailGlowMat = new T.MeshBasicMaterial({
        color: 0xff5a5a,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        toneMapped: false,
      })
      for (const [laneV, dir, speed, offset, bodyColor, roofColor, style] of vehicleSpecs) {
        const isBus = style === 'bus'
        const car = new T.Group()
        car.name = isBus ? 'coastal-bus' : 'coastal-car'
        const len = isBus ? 1.72 : 1.18
        const wid = isBus ? 0.66 : 0.6
        const bodyH = isBus ? 0.48 : 0.28
        batchInto(car, () => {
          // Soft dark ground contact shadow under vehicle
          part(soft, '#5b5150', 0, 0.03, 0, len * 0.96, 0.02, wid * 0.94)
          // Front & rear bumpers
          part(soft, '#e8e2d8', len * 0.51, 0.18, 0, 0.08, 0.1, wid * 0.92)
          part(soft, '#e8e2d8', -len * 0.51, 0.18, 0, 0.08, 0.1, wid * 0.92)
          // Lower body chassis
          part(soft, bodyColor, 0, 0.2 + bodyH * 0.5, 0, len, bodyH, wid)
          // Side beltline trim strip
          part(soft, '#fff7e8', 0, 0.2 + bodyH * 0.54, 0, len * 0.98, 0.055, wid + 0.02)
          // Front grille
          part(soft, '#4c5259', len * 0.505, 0.26, 0, 0.04, 0.11, wid * 0.42)
          // Side mirrors
          for (const sz of [-1, 1]) {
            part(soft, bodyColor, isBus ? len * 0.36 : 0.18, isBus ? 0.56 : 0.48, sz * (wid * 0.55), 0.08, 0.06, 0.09)
          }

          if (isBus) {
            // Coastal shuttle bus upper body + roof
            part(soft, roofColor, 0, 0.2 + bodyH + 0.16, 0, len * 0.96, 0.32, wid * 0.92)
            part(soft, '#f2957a', 0, 0.2 + bodyH + 0.02, 0, len * 0.97, 0.06, wid * 0.94)
            // Front windshield + destination board
            part(soft, '#9fd0e2', len * 0.47, 0.2 + bodyH + 0.12, 0, 0.06, 0.22, wid * 0.8)
            part(soft, '#3d6375', len * 0.48, 0.2 + bodyH + 0.27, 0, 0.05, 0.07, wid * 0.56)
            // 3 distinct side passenger windows separated by body pillars
            for (const wx of [-0.48, 0, 0.48]) {
              part(soft, '#9fd0e2', wx, 0.2 + bodyH + 0.14, 0, 0.34, 0.19, wid * 0.95)
            }
            // Rooftop AC pod
            part(soft, '#e8edf0', -0.1, 0.2 + bodyH + 0.36, 0, 0.46, 0.09, wid * 0.56)
          } else {
            // Car cabin + distinct windshield, rear window & split side windows
            part(soft, roofColor, -0.06, 0.2 + bodyH + 0.14, 0, len * 0.56, 0.26, wid * 0.86)
            // Front & rear glass
            part(soft, '#9fd0e2', 0.21, 0.2 + bodyH + 0.13, 0, 0.1, 0.18, wid * 0.76, 0, 0.28)
            part(soft, '#9fd0e2', -0.33, 0.2 + bodyH + 0.13, 0, 0.1, 0.17, wid * 0.76, 0, -0.25)
            // Front & rear side windows (separated by B-pillar)
            part(soft, '#a7d6e6', 0.07, 0.2 + bodyH + 0.13, 0, 0.22, 0.16, wid * 0.89)
            part(soft, '#a7d6e6', -0.2, 0.2 + bodyH + 0.13, 0, 0.22, 0.16, wid * 0.89)
            if (style === 'surf-car') {
              // Roof rack + striped Busan surfboard on top!
              for (const rx of [-0.22, 0.12]) part(soft, '#6b5e58', rx, 0.2 + bodyH + 0.29, 0, 0.05, 0.04, wid * 0.74)
              part(soft, '#6ec5c2', -0.02, 0.2 + bodyH + 0.34, 0, 0.96, 0.055, 0.24)
              part(soft, '#fff6df', -0.02, 0.2 + bodyH + 0.35, 0, 0.88, 0.06, 0.07)
            } else if (style === 'luggage-car') {
              // Wooden roof rack + cream travel suitcase
              part(soft, '#b8865b', -0.08, 0.2 + bodyH + 0.29, 0, 0.44, 0.04, wid * 0.66)
              part(soft, '#f2cfa0', -0.1, 0.2 + bodyH + 0.36, 0, 0.32, 0.13, 0.26)
              part(soft, '#c77d5c', -0.1, 0.2 + bodyH + 0.36, 0, 0.06, 0.14, 0.27)
            } else {
              // Hatchback sunroof + tiny rear spoiler
              part(soft, '#7daec2', -0.04, 0.2 + bodyH + 0.275, 0, 0.24, 0.03, wid * 0.54)
              part(soft, bodyColor, -0.37, 0.2 + bodyH + 0.26, 0, 0.09, 0.05, wid * 0.8)
            }
          }

          // Daytime headlight & taillight housings
          for (const sz of [-1, 1]) {
            part(soft, '#fff5c4', len * 0.505, 0.28, sz * wid * 0.32, 0.05, 0.09, 0.11)
            part(soft, '#e85d5d', -len * 0.505, 0.28, sz * wid * 0.32, 0.05, 0.085, 0.11)
          }
          // Four detailed tires + light alloy hubcaps
          for (const wx of [-len * 0.31, len * 0.31]) {
            for (const wz of [-wid * 0.47, wid * 0.47]) {
              part(post, '#3b373b', wx, 0.15, wz, 0.17, 0.12, 0.17, 0, 0, Math.PI / 2)
              part(post, '#e8e2d8', wx, 0.15, wz + Math.sign(wz) * 0.045, 0.085, 0.05, 0.085, 0, 0, Math.PI / 2)
            }
          }
        })
        // Dusk & night glowing headlights, physically fanning asphalt cones (strictly ahead of front bumper), and soft red taillight glow!
        const nightGlow = new T.Group()
        const beamLen = isBus ? 2.45 : 2.15
        const beamWid = isBus ? 0.96 : 0.86
        for (const sz of [-1, 1]) {
          const hl = new T.Mesh(cube, headGlowMat)
          hl.position.set(len * 0.52, 0.28, sz * wid * 0.32)
          hl.scale.set(0.05, 0.1, 0.12)
          nightGlow.add(hl)
          // Beam plane starts strictly at front bumper (len * 0.52) and extends forward (+beamLen), never under the tires.
          const beam = new T.Mesh(plane, headBeamMat)
          beam.rotation.x = -Math.PI / 2
          beam.position.set(len * 0.52 + beamLen * 0.5, 0.036, sz * wid * 0.3)
          beam.scale.set(beamLen, beamWid, 1)
          beam.renderOrder = 2
          nightGlow.add(beam)
          const tl = new T.Mesh(cube, tailGlowMat)
          tl.position.set(-len * 0.52, 0.28, sz * wid * 0.32)
          tl.scale.set(0.05, 0.095, 0.12)
          nightGlow.add(tl)
          const tPool = new T.Mesh(plane, tailPoolMat)
          tPool.rotation.x = -Math.PI / 2
          tPool.position.set(-len * 0.52 - 0.34, 0.034, sz * wid * 0.28)
          tPool.scale.set(0.75, 0.45, 1)
          tPool.renderOrder = 2
          nightGlow.add(tPool)
        }
        nightGlow.visible = false
        car.add(nightGlow)
        car.rotation.y = rad + (dir === 1 ? 0 : Math.PI)
        land.add(car)
        cars.push({ group: car, nightGlow, laneV, y: 0.02, span: 42, speed, offset, dir })
      }

      // Stylized diorama Busan seaside town (Gwangalli cafe street + boutique coastal buildings) with warm night lights!
      const beachNightLights: { matrix: T.Matrix4; color: T.Color }[] = []
      const addBeachGlow = (
        x: number,
        y: number,
        z: number,
        w: number,
        h: number,
        d: number,
        hex: string,
      ) => {
        obj.position.set(x, y, z)
        obj.scale.set(w, h, d)
        obj.rotation.set(0, rad, 0, 'YXZ')
        obj.updateMatrix()
        beachNightLights.push({ matrix: obj.matrix.clone(), color: new T.Color(hex) })
      }
      // Lighthouse lantern glow + east coastal cafe house window glow from dusk through night.
      const [lhx, lhz] = iso(6.8, -5.6)
      addBeachGlow(lhx, 2.24, lhz, 0.48, 0.46, 0.48, '#ffe99a')
      const [chx, chz] = iso(9.2, -1.6 + 0.74)
      addBeachGlow(chx, 0.86, chz, 1.24, 0.6, 0.08, '#ffdf86')

      type CoastalBuilding = readonly [
        u: number,
        v: number,
        w: number,
        h: number,
        d: number,
        wall: string,
        trimColor: string,
        roof: string,
        kind: 'gable-cafe' | 'terrace-cafe' | 'boutique-hotel' | 'bakery',
      ]
      // Foreground coastal cafe street: compact diorama heights & slight south setback so the coastal road and pastel vehicles remain unobstructed!
      const busanTown: readonly CoastalBuilding[] = [
        [-16.8, 15.8, 2.5, 1.85, 1.8, '#f2f7fa', '#7fa5b8', '#5aa4a4', 'terrace-cafe'],
        [-13.2, 15.7, 2.6, 1.65, 1.8, '#fff6e8', '#d7b896', '#d97662', 'gable-cafe'],
        [-9.8, 15.9, 2.5, 2.15, 1.85, '#eef4f8', '#7ba4ba', '#4f7f99', 'boutique-hotel'],
        [-6.4, 15.6, 2.4, 1.5, 1.7, '#fdf3e3', '#c8a882', '#5aa4a4', 'terrace-cafe'],
        [-3.2, 15.8, 2.2, 1.45, 1.68, '#fff8ec', '#d9a476', '#e68c6e', 'bakery'],
        [0.1, 15.7, 2.7, 1.75, 1.8, '#f2f7fa', '#6f9cb3', '#49829c', 'terrace-cafe'],
        [3.6, 15.9, 2.5, 2.1, 1.85, '#f7f1e7', '#b99b7d', '#c96b6d', 'boutique-hotel'],
        [7.0, 15.6, 2.3, 1.5, 1.7, '#fff6e4', '#d4b188', '#5fa69a', 'gable-cafe'],
        [10.3, 15.8, 2.4, 1.65, 1.75, '#edf3f7', '#7fa5b8', '#e08a72', 'bakery'],
        [13.6, 15.7, 2.6, 2.05, 1.85, '#f5efe6', '#91a9b8', '#5885a0', 'boutique-hotel'],
        [17.0, 15.8, 2.4, 1.6, 1.75, '#fff7e8', '#d7b896', '#d97662', 'gable-cafe'],
      ]
      for (const [bu, bv, bw, bh, bd, wall, trimColor, roof, kind] of busanTown) {
        const [bx2, bz2] = iso(bu, bv)
        shade(bx2, bz2, bw * 1.02, bd * 0.92, 0.02, rad)
        // Base plinth / wainscoting trim grounding the building on the sidewalk.
        part(soft, trimColor, bx2, 0.16, bz2, bw + 0.12, 0.32, bd + 0.12, rad)
        // Main stucco/plaster building body.
        part(soft, wall, bx2, bh * 0.5 + 0.14, bz2, bw, bh, bd, rad)
        const bAdd = detail(bx2, bz2)

        if (kind === 'gable-cafe') {
          // Chunky pitched coastal cottage roof with thick overhang & dormer accent.
          part(cone, roof, bx2, bh + 0.58, bz2, bw * 0.78, 0.92, bd * 0.78, rad)
          bAdd(soft, trimColor, 0, bh + 0.16, 0, bw + 0.22, 0.12, bd + 0.22)
          // Striped seaside awning over the storefront.
          for (let s = -2; s <= 2; s++) {
            bAdd(soft, s % 2 ? ivory : roof, s * (bw * 0.16), 1.06, bd * 0.56, bw * 0.16, 0.1, 0.38, 0)
          }
        } else if (kind === 'terrace-cafe') {
          // Flat roof with stepped parapet rim + wooden rooftop pergola & parasol!
          part(soft, roof, bx2, bh + 0.22, bz2, bw + 0.16, 0.18, bd + 0.16, rad)
          // Parapet walls leaving recessed rooftop terrace floor.
          part(soft, '#f3e3c9', bx2, bh + 0.32, bz2, bw - 0.14, 0.06, bd - 0.14, rad)
          // Rooftop mini cafe parasol & warm wooden table.
          const [px2, pz2] = iso(bu - bw * 0.18, bv - 0.1)
          pole(px2, bh + 0.66, pz2, 0.032, 0.68, wood)
          part(cone, '#f2957a', px2, bh + 1.04, pz2, 0.44, 0.24, 0.44, rad)
          // 2nd-floor balcony slab with pastel railing & flower box.
          bAdd(soft, trimColor, 0, 1.24, bd * 0.58, bw * 0.78, 0.09, 0.34)
          bAdd(soft, '#fff9ee', 0, 1.42, bd * 0.72, bw * 0.76, 0.22, 0.06)
          bAdd(soft, '#7db66e', -bw * 0.2, 1.54, bd * 0.72, 0.32, 0.12, 0.12)
          bAdd(soft, '#f28b9a', bw * 0.18, 1.54, bd * 0.72, 0.28, 0.12, 0.12)
        } else if (kind === 'bakery') {
          // Warm coastal bakery with rounded cornice, striped awning, wooden deck & side sign.
          part(soft, roof, bx2, bh + 0.24, bz2, bw + 0.18, 0.24, bd + 0.18, rad)
          bAdd(soft, '#fff5df', 0, bh + 0.44, 0, bw * 0.42, 0.22, 0.42)
          for (let s = -2; s <= 2; s++) {
            bAdd(soft, s % 2 ? '#fff6e4' : roof, s * (bw * 0.16), 1.02, bd * 0.56, bw * 0.16, 0.11, 0.4, 0)
          }
          // Wooden menu easel beside the entrance.
          bAdd(soft, wood, bw * 0.38, 0.42, bd * 0.66, 0.26, 0.42, 0.08)
        } else {
          // Stylized stepped boutique coastal hotel (clean trim bands + corner balconies + rooftop sign).
          part(soft, trimColor, bx2, bh * 0.56, bz2, bw + 0.1, 0.1, bd + 0.1, rad)
          part(soft, roof, bx2, bh + 0.22, bz2, bw + 0.14, 0.2, bd + 0.14, rad)
          part(soft, wall, bx2, bh + 0.52, bz2, bw * 0.56, 0.44, bd * 0.56, rad)
          part(soft, roof, bx2, bh + 0.78, bz2, bw * 0.62, 0.12, bd * 0.62, rad)
          // Projecting balcony bands.
          bAdd(soft, '#fff7ea', 0, 1.38, bd * 0.57, bw * 0.72, 0.16, 0.28)
          bAdd(soft, '#fff7ea', 0, 2.22, bd * 0.57, bw * 0.72, 0.16, 0.28)
        }

        // Framed windows & welcoming 1st-floor storefront + unmistakable warm golden lighting from dusk through night!
        const rows = bh >= 1.9 ? 3 : 2
        for (let r = 0; r < rows; r++) {
          const wy = 0.48 + r * 0.62
          if (wy > bh - 0.06) continue
          const cols = r === 0 ? [-0.46, 0.46] : [-0.62, 0, 0.62]
          for (const c of cols) {
            const ww = r === 0 ? 0.58 : 0.34
            const wh = r === 0 ? 0.44 : 0.32
            const ox = c * (bw / 2.2)
            // Chunky window frame + glass pane.
            bAdd(soft, trimColor, ox, wy, bd * 0.505, ww + 0.08, wh + 0.08, 0.05)
            bAdd(soft, r === 0 ? '#ffe9ba' : '#a8d1e3', ox, wy, bd * 0.52, ww, wh, 0.04)
            const [gx, gz] = iso(bu + ox, bv + bd * 0.545)
            addBeachGlow(
              gx,
              wy,
              gz,
              ww + 0.03,
              wh + 0.03,
              0.07,
              r === 0 ? '#ffd873' : (r + Math.round(bu)) % 2 === 0 ? '#ffea9c' : '#ffc56e',
            )
          }
        }
        // Warm storefront light spill on the sidewalk right in front of each cafe/hotel at dusk & night.
        const [sxGlow, szGlow] = iso(bu, bv - bd * 0.62)
        addBeachGlow(sxGlow, 0.04, szGlow, bw * 0.78, 0.02, 0.55, '#ffd884')
        // Warm rooftop string-light dots along the facade cornice for dusk/night atmosphere.
        for (let k = -2; k <= 2; k++) {
          const [lx, lz] = iso(bu + k * (bw * 0.19), bv + bd * 0.56)
          addBeachGlow(lx, bh + 0.14, lz, 0.1, 0.1, 0.1, k % 2 ? '#ffe59c' : '#ffba72')
        }
      }

      if (beachNightLights.length) {
        const mesh = new T.InstancedMesh(cube, cityMat, beachNightLights.length)
        beachNightLights.forEach(({ matrix, color }, idx) => {
          mesh.setMatrixAt(idx, matrix)
          mesh.setColorAt(idx, color)
        })
        cityNight.add(mesh)
      }
    }
    for (let i = 0; i < 18; i++) {
      const a = (i * 2 * Math.PI) / 18
      const [x, z] = coast.edge(a, 0.45 + random() * 0.55)
      if (park) {
        // Woodland park edge: cozy shrubs & evergreen accents instead of a beach shoreline.
        if (i % 2 === 0 && Math.abs(Math.cos(a) + 0.95) > 0.35) {
          const h = 0.26 + 0.1 * Math.cos(i * 2)
          puff(x, h * 0.35, z, h * 1.45, h, winter ? '#b9cad2' : autumn ? '#c68a52' : '#7eb072', h * 1.3)
          if (winter) puff(x, h * 0.85, z, h * 1.1, h * 0.42, '#f9fcff', h)
        }
      } else if (river) {
        // Han River: riverside reeds along the north water bank only.
        if (Math.sin(a) < -0.15 && i % 2 === 0) {
          for (let j = -1; j <= 1; j++) {
            const [rx, rz] = coast.edge(a + j * 0.055, 0.85)
            const height = 0.34 + 0.11 * Math.sin(j + i)
            pole(rx, height * 0.5, rz, 0.024, height, winter ? '#9ca48f' : '#8ea067')
            puff(rx, height, rz, 0.05, 0.13, '#c89b6b')
          }
        }
      } else {
        // Beach: small natural pebbles & tiny shell flecks along the sandy tide line.
        if (i % 2 === 0) puff(x, 0.038, z, 0.09, 0.052, i % 4 ? '#fff0df' : '#e8b994')
      }
    }
  }
  // Keep ground accents sparse, seasonal, and completely out of walking paths.
  for (let i = 0; i < (nursery ? 110 : 60); i++) {
    const [x, z] = nursery
      ? [random() * 7.6 - 3.8, random() * 7.6 - 3.8]
      : coast.edge(random() * 2 * Math.PI, 0.55 + 4.0 * (1 - Math.sqrt(random())))
    const u = (x - z) * Math.SQRT1_2,
      v = (x + z) * Math.SQRT1_2
    if (
      (!nursery && Math.hypot(u, v - 0.5) < 3.4) ||
      (beach && v < 0 && Math.abs(u + 2.38) < 2.2) ||
      (park && Math.abs(v - 0.56 - 0.197 * (u - 0.96) ** 2) < 0.95) ||
      (Math.abs(u) < 2.3 && Math.abs(v - 0.38) < 1.95)
    )
      continue
    if (beach) {
      puff(x, 0.017, z, 0.024 + random() * 0.034, 0.018, pick(sand.concat('#ffeecc')))
    } else if (winter) {
      // Winter ground: tiny snow drifts & fallen brown pinecones — never blooming spring flowers!
      if (i % 4 === 0) puff(x, 0.022, z, 0.045, 0.032, '#9a7156')
      else puff(x, 0.008, z, 0.075, 0.02, '#eef7ff')
    } else if (autumn) {
      // Autumn ground: warm fallen maple/ginkgo leaves.
      part(ball, pick(['#df744a', '#ee9e46', '#f2c25b']), x, 0.018, z, 0.045, 0.01, 0.068, random() * 3)
    } else if (i % 5 === 0) {
      flower(x, z, 0.068 + random() * 0.04, pick(['#fffef5', '#fffef5', '#f79ab0', '#ffda78']))
    } else if (i % 3 === 0) {
      for (const s of [-1, 1])
        part(
          cone,
          pick(['#87bf5a', '#9dc95d', '#7db95a']),
          x + s * 0.04,
          0.068,
          z,
          0.033,
          0.1 + random() * 0.11,
          0.03,
          rad,
          -s * 0.41,
        )
    } else puff(x, 0.003, z, 0.058, 0.011, pick(['#d5e67a', '#a3cc6c', '#d5e685']))
  }
  if (park && !winter)
    for (let i = 0; i < 30; i++) {
      const [x, z] = nursery
        ? [random() * 7.55 - 3.775, random() * 7.55 - 3.775]
        : coast.edge(random() * 2 * Math.PI, 0.75 + random() * 5.6)
      part(ball, pick(flakes), x, 0.036, z, 0.038, 0.011, 0.068, random() * 3)
    }

  const secretPath = new T.Group(),
    float = new T.Group(),
    forage = new T.Group()
  land.add(secretPath, float, forage)
  const finds = Array.from({ length: nursery ? 0 : 3 }, () => new T.Group())
  let lastWindow = -1
  secretPath.visible = false
  function batchInto(group: T.Group, draw: () => void) {
    const first = new Map([...shapes].map(([g, list]) => [g, list.length]))
    draw()
    shapes.forEach((list, g) => {
      const parts = list.splice(first.get(g) ?? 0)
      if (!parts.length) return
      const mesh = new T.InstancedMesh(g, material, parts.length)
      parts.forEach(({ matrix, color }, i) => {
        mesh.setMatrixAt(i, matrix)
        mesh.setColorAt(i, color)
      })
      mesh.castShadow = mesh.receiveShadow = true
      group.add(mesh)
    })
  }
  if (!nursery) {
    if (beach) {
      // Busan beach fishing pier juts NORTH into the northern sea from the northwest shore ([-6.2, -4.2] -> [-6.2, -8.0]).
      const pu = -6.2,
        pv = -4.2
      for (let i = 0; i < 13; i++) {
        const [x, z] = iso(pu, pv - i * 0.31)
        part(soft, i % 2 ? '#d3945d' : '#ebb67a', x, 0.018, z, 1.35, 0.12, 0.303, rad)
        if (i % 5 === 0)
          for (const side of [-1, 1]) {
            const [a, b] = iso(pu + side * 0.68, pv - i * 0.31)
            pole(a, 0.13, b, 0.1, 0.54, wood)
            pole(a, 0.32, b, 0.109, 0.09, '#ffe8bc')
          }
      }
      const [rx, rz] = iso(pu - 0.52, pv - 3.45)
      pole(rx, 0.73, rz, 0.044, 1.98, '#8d5337', 0.76, rad - Math.PI / 2)
      const [fx, fz] = iso(pu - 0.52, pv - 4.18)
      pole(fx, 0.74, fz, 0.012, 1.35, '#fff1cf')
      batchInto(float, () => {
        puff(fx, 0.135, fz, 0.095, 0.13, '#f55146')
        puff(fx, 0.09, fz, 0.099, 0.035, '#fff4d9')
      })
    } else {
      const [u, v] = discoveries[0].point
      // Boards overlap the grassy bank. The angler stands on the inner approach.
      for (let i = 0; i < 13; i++) {
        const [x, z] = iso(u - i * 0.31, v)
        part(soft, i % 2 ? '#d3945d' : '#ebb67a', x, 0.018, z, 0.303, 0.12, 1.35, rad)
        if (i % 5 === 0)
          for (const side of [-1, 1]) {
            const [a, b] = iso(u - i * 0.31, v + side * 0.68)
            pole(a, 0.13, b, 0.1, 0.54, wood)
            pole(a, 0.32, b, 0.109, 0.09, '#ffe8bc')
          }
      }
      const [rx, rz] = iso(u - 3.4, v - 0.55)
      pole(rx, 0.73, rz, 0.044, 1.98, '#8d5337', 0.76, rad)
      const [fx, fz] = iso(u - 4.08, v - 0.55)
      pole(fx, 0.74, fz, 0.012, 1.35, '#fff1cf')
      batchInto(float, () => {
        puff(fx, 0.135, fz, 0.095, 0.13, '#f55146')
        puff(fx, 0.09, fz, 0.099, 0.035, '#fff4d9')
      })
    }
    // Theme-matched random foraging items per destination (shells ONLY at the beach!).
    for (const [slot, item] of finds.entries()) {
      forage.add(item)
      batchInto(item, () => {
        const x = 0, z = 0
        item.add(shade(x, z, 0.42, 0.34, 0.016, rad))
        const add = detail(x, z)
        if (park) {
          if (slot === 0) {
            puff(x, 0.14, z, 0.13, 0.19, '#8b5b3d', 0.13)
            puff(x, 0.22, z, 0.09, 0.1, '#a97452', 0.09)
            if (winter) puff(x, 0.26, z, 0.06, 0.035, '#ffffff')
          } else if (slot === 1) {
            // Glossy brown park acorn with cap.
            puff(x, 0.11, z, 0.11, 0.13, '#b87644', 0.11)
            puff(x, 0.2, z, 0.125, 0.07, '#6d442b', 0.125)
            pole(x, 0.27, z, 0.02, 0.08, '#5a3622')
          } else {
            // Rolled ribbon park note scroll.
            add(post, '#fff2cf', 0, 0.11, 0, 0.09, 0.28, 0.09, 1.35)
            add(post, '#e07d6d', 0, 0.11, 0.01, 0.096, 0.055, 0.096, 1.35)
          }
        } else if (river) {
          if (slot === 0) {
            // Smooth pastel river pebbles.
            puff(x, 0.08, z, 0.15, 0.075, '#9cb5be', 0.12)
            puff(x + 0.09, 0.13, z + 0.04, 0.1, 0.055, '#dfd9ce', 0.09)
            puff(x - 0.06, 0.15, z - 0.03, 0.075, 0.045, '#e8b6a8', 0.07)
          } else if (slot === 1) {
            // Folded paper boat by the Han River.
            add(soft, ivory, 0, 0.1, 0, 0.28, 0.09, 0.16)
            for (const s of [-1, 1]) add(soft, ivory, s * 0.145, 0.15, 0, 0.15, 0.058, 0.15, s * 0.74)
            add(cone, '#ed7f6b', 0, 0.24, 0, 0.12, 0.21, 0.055)
          } else {
            // Glass wish bottle by the river.
            add(post, '#bcece3', 0, 0.14, 0, 0.14, 0.32, 0.14, 1.18)
            add(post, '#fff2cf', 0.01, 0.15, 0.01, 0.085, 0.22, 0.085, 1.18)
            add(post, '#e07d6d', 0.01, 0.15, 0.02, 0.092, 0.04, 0.092, 1.18)
            add(post, '#c78c56', 0.22, 0.24, 0, 0.062, 0.075, 0.062, 1.18)
          }
        } else if (slot < 2) {
          // Beach only: pastel scallop & cream shells resting on the shore.
          const shellColor = slot === 0 ? '#f6a2a2' : '#fff4de'
          const accent = slot === 0 ? '#ffe7d9' : '#b7dce0'
          for (let k = -2; k <= 2; k++) {
            const [ax, az] = iso(k * 0.058, -0.04 + 0.01 * k * k)
            part(ball, k % 2 ? accent : shellColor, ax, 0.125, az, 0.072, 0.155, 0.092, rad, -k * 0.24)
          }
          puff(x, 0.075, z, 0.115, 0.062, '#fff8e8')
        } else {
          // Beach: washed-up glass bottle with a rolled cream letter and cork stopper.
          add(post, '#bcece3', 0, 0.14, 0, 0.14, 0.32, 0.14, 1.18)
          add(post, '#fff2cf', 0.01, 0.15, 0.01, 0.085, 0.22, 0.085, 1.18)
          add(post, '#e07d6d', 0.01, 0.15, 0.02, 0.092, 0.04, 0.092, 1.18)
          add(post, '#d5eef0', 0.16, 0.21, 0, 0.068, 0.12, 0.068, 1.18)
          add(post, '#c78c56', 0.22, 0.24, 0, 0.062, 0.075, 0.062, 1.18)
        }
      })
    }
    batchInto(secretPath, () => {
      const [a, b] = discoveries[3].point,
        [c, d] = discoveries[4].point
      for (let i = 1; i < 10; i++) {
        const p = i / 10,
          [x, z] = iso(a + (c - a) * p + 0.42 * Math.sin(p * Math.PI), b + (d - b) * p)
        puff(x, 0.024, z, 0.144, 0.043, i % 2 ? '#ffbf37' : '#fff1a3', 0.115)
      }
      const hue = ['#ff9bb6', '#70dbd0', '#f8b870'][stage]
      for (let i = 0; i <= 18; i++) {
        const angle = (i * Math.PI) / 18,
          [x, z] = iso(c + 1.02 * Math.cos(angle), d - 0.58)
        puff(x, 0.12 + 1.93 * Math.sin(angle), z, 0.225, 0.242, i % 3 ? hue : '#fff7c9')
      }
      const [x, z] = iso(c, d)
      part(soft, wood, x, 0.24, z, 0.96, 0.48, 0.58, rad)
      part(soft, '#f6b65e', x, 0.49, z, 1, 0.25, 0.61, rad)
      const [kx, kz] = iso(c, d + 0.32)
      part(soft, '#ffec96', kx, 0.38, kz, 0.19, 0.22, 0.06, rad)
    })
  }
  const [gu, gv] = gardens[stage]
  if (!nursery && !winter) for (const s of [-1, 1]) flower(...iso(gu + s * 0.32, gv - 0.08), 0.106, '#fff3bf')
  // Keep the pickable flower separate from static scenery so the same flower can rise and regrow.
  const bloom = new T.Group()
  const counts = new Map([...shapes].map(([g, list]) => [g, list.length]))
  if (!warm) {
    // Cozy winter camellia/holly sprig in snow instead of a bright spring daisy.
    pole(0, 0.24, 0, 0.018, 0.48, '#4e7758')
    for (const s of [-1, 1]) part(ball, '#4f7f5a', s * 0.11, 0.22, 0, 0.1, 0.17, 0.07, rad, -s * 0.85)
    part(ball, autumn ? '#c18035' : '#709686', 0, 0.41, 0, 0.08, 0.19, 0.07, rad, 0.2)
  } else {
    flower(0, 0, 0.243, ['#ff4789', '#bf87ff', '#ff7846'][stage])
  }
  land.add(bloom)
  bloom.visible = !nursery
  shapes.forEach((list, g) => {
    const petals = list.splice(counts.get(g) ?? 0)
    if (!petals.length) return
    const mesh = new T.InstancedMesh(g, material, petals.length)
    petals.forEach(({ matrix, color }, i) => {
      mesh.setMatrixAt(i, matrix)
      mesh.setColorAt(i, color)
    })
    bloom.add(mesh)
  })
  shapes.forEach((list, g) => {
    const mesh = new T.InstancedMesh(g, material, list.length)
    list.forEach(({ matrix, color }, i) => {
      mesh.setMatrixAt(i, matrix)
      mesh.setColorAt(i, color)
    })
    mesh.castShadow = mesh.receiveShadow = true
    land.add(mesh)
  })
  const wake = ducks.length ? duckWake(land, ducks) : null
  const atmosphere = nursery ? null : islandLight(land, canopies, stage)
  const lights = createLights(stage, land, nursery ? iso(1.53, -3.22) : undefined)
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  const bits = new T.InstancedMesh(
    ball,
    new T.MeshBasicMaterial({ transparent: true, depthWrite: false }),
    park ? 72 : beach ? 77 : 54,
  )
  bits.frustumCulled = false
  land.add(bits)
  const particles = Array.from({ length: bits.count }, (_, i) => {
    bits.setColorAt(i, new T.Color(park ? pick(flakes) : i < 54 ? '#f1ffff' : i % 2 ? '#ffbb00' : '#ff6433'))
    return [random(), random(), random()]
  })
  const glow = !nursery && !beach
  const motes = new T.InstancedMesh(
    glow ? plane : ball,
    new T.MeshBasicMaterial({
      map: glow ? lights.halo : null,
      blending: glow ? T.AdditiveBlending : T.NormalBlending,
      color: 0xffed91, transparent: true, depthWrite: false,
    }),
    24,
  )
  motes.frustumCulled = false
  land.add(motes)
  // Ground-integrated translucent rain puddles (MeshStandardMaterial catching scene lighting + dark damp wet rim + subtle sky glint + animated ripples).
  let puddleTex: T.CanvasTexture | null = null
  let puddleMat: T.MeshStandardMaterial | null = null
  let rippleTex: T.CanvasTexture | null = null
  let rippleMat: T.MeshBasicMaterial | null = null
  const puddleRipples: { mesh: T.Mesh; phase: number; baseScale: number }[] = []
  if (!nursery) {
    const pCanvas = document.createElement('canvas')
    pCanvas.width = 256
    pCanvas.height = 256
    const pctx = pCanvas.getContext('2d')!
    const drawLobes = (scale: number) => {
      pctx.beginPath()
      pctx.ellipse(122, 128, 70 * scale, 44 * scale, 0.16, 0, Math.PI * 2)
      pctx.ellipse(162, 118, 44 * scale, 30 * scale, -0.28, 0, Math.PI * 2)
      pctx.ellipse(86, 138, 40 * scale, 26 * scale, 0.38, 0, Math.PI * 2)
    }
    // 1. Soft darkened damp rim blending smoothly into the ground
    pctx.save()
    pctx.filter = 'blur(12px)'
    drawLobes(1.2)
    pctx.fillStyle = 'rgba(20, 32, 42, 0.42)'
    pctx.fill()
    pctx.restore()
    // 2. Translucent glossy water surface letting the underlying grass/sand show through naturally
    pctx.save()
    pctx.filter = 'blur(3px)'
    drawLobes(0.98)
    pctx.clip()
    const waterGrad = pctx.createLinearGradient(70, 82, 175, 176)
    waterGrad.addColorStop(0, 'rgba(130, 166, 192, 0.48)')
    waterGrad.addColorStop(0.5, 'rgba(66, 98, 122, 0.44)')
    waterGrad.addColorStop(1, 'rgba(38, 60, 78, 0.46)')
    pctx.fillStyle = waterGrad
    pctx.fillRect(0, 0, 256, 256)
    // Very faint soft sky sheen in the middle
    pctx.fillStyle = 'rgba(216, 236, 250, 0.2)'
    pctx.beginPath()
    pctx.ellipse(116, 114, 34, 10, -0.14, 0, Math.PI * 2)
    pctx.fill()
    pctx.restore()
    puddleTex = new T.CanvasTexture(pCanvas)
    puddleMat = new T.MeshStandardMaterial({
      map: puddleTex,
      transparent: true,
      roughness: 0.08,
      metalness: 0.25,
      depthWrite: false,
    })
    // Subtle crisp ring texture for animated expanding raindrop ripples inside each puddle
    const rCanvas = document.createElement('canvas')
    rCanvas.width = 128
    rCanvas.height = 128
    const rctx = rCanvas.getContext('2d')!
    rctx.strokeStyle = 'rgba(220, 240, 255, 0.72)'
    rctx.lineWidth = 3.5
    rctx.beginPath()
    rctx.arc(64, 64, 48, 0, Math.PI * 2)
    rctx.stroke()
    rippleTex = new T.CanvasTexture(rCanvas)
    rippleMat = new T.MeshBasicMaterial({
      map: rippleTex,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    })
    // Placed strictly on open flat ground (never intersecting fences, benches, or trees).
    const puddleSpots: readonly [number, number, number, number][] = park
      ? [
          [-5.2, 3.6, 1.75, 1.25],
          [3.6, 4.8, 1.9, 1.35],
          [-2.0, 7.6, 1.55, 1.1],
          [7.4, -1.6, 1.7, 1.2],
          [-7.8, -1.6, 1.55, 1.12],
        ]
      : river
        ? [
            [-5.2, 3.8, 1.8, 1.28],
            [4.2, 4.6, 1.95, 1.38],
            [-1.8, 8.6, 1.6, 1.15],
            [6.4, -2.4, 1.7, 1.22],
            [-8.4, 2.2, 1.55, 1.12],
          ]
        : [
            [-4.6, 2.6, 1.8, 1.28],
            [3.2, 5.4, 1.95, 1.38],
            [-2.4, 7.6, 1.6, 1.15],
            [7.4, 1.8, 1.7, 1.22],
            [-7.8, 5.8, 1.6, 1.15],
          ]
    puddleSpots.forEach(([pu, pv, sw, sd], idx) => {
      const [px, pz] = iso(pu, pv)
      const mesh = new T.Mesh(plane, puddleMat!)
      mesh.rotation.set(-Math.PI / 2, 0, rad + pu * 0.25)
      mesh.position.set(px, 0.019, pz)
      mesh.scale.set(sw, sd, 1)
      mesh.renderOrder = 1
      puddles.add(mesh)
      // Expanding raindrop ripple ring cycling gently on top of each puddle
      const rMesh = new T.Mesh(plane, rippleMat!.clone())
      rMesh.rotation.set(-Math.PI / 2, 0, rad)
      rMesh.position.set(px + (idx % 2 ? 0.14 : -0.12), 0.024, pz + (idx % 3 ? -0.08 : 0.1))
      rMesh.renderOrder = 2
      puddles.add(rMesh)
      puddleRipples.push({ mesh: rMesh, phase: idx * 0.29, baseScale: Math.min(sw, sd) * 0.42 })
    })
  }
  // Ambient living birds across all 3 maps: gliding sky birds + hopping/pecking ground birds!
  if (!nursery) {
    const isGull = river || beach
    const bodyHex = isGull ? '#fffdf8' : '#966b4b'
    const bellyHex = isGull ? '#f2f6fa' : '#f5e8d0'
    const wingHex = isGull ? '#b8c7d4' : '#734f36'
    const beakHex = '#f2a444'

    // Flying birds cruise strictly above all tree canopies (y = 5.4..6.4) so they never clip through trees or lamps.
    const skySpecs: readonly [number, number, number, number, 1 | -1, number][] = park
      ? [
          [-2, -3.5, 5.5, 2.8, 1, 0.12],
          [3, 1.8, 6.1, 2.5, -1, 0.61],
        ]
      : river
        ? [
            [0, -7.2, 5.4, 3.1, 1, 0.08],
            [4, -4.4, 5.9, 2.7, -1, 0.47],
            [-5, -9.8, 6.3, 3.3, 1, 0.78],
          ]
        : [
            [-2, -7.5, 5.4, 3.2, 1, 0.15],
            [5, -4.8, 5.8, 2.9, -1, 0.52],
            [0, -10.5, 6.2, 3.4, 1, 0.84],
          ]
    for (const [u0, v0, y, speed, dir, phase] of skySpecs) {
      const g = new T.Group()
      g.name = 'sky-bird'
      const s = isGull ? 1.05 : 0.78
      g.scale.setScalar(s)
      batchInto(g, () => {
        puff(0, 0, 0, 0.18, 0.1, bodyHex, 0.11)
        puff(0.16, 0.04, 0, 0.09, 0.085, bodyHex, 0.085)
        part(cone, beakHex, 0.26, 0.03, 0, 0.035, 0.09, 0.035, 0, -Math.PI / 2)
        puff(-0.18, 0.02, 0, 0.1, 0.025, wingHex, 0.09)
      })
      const makeWing = (side: -1 | 1) => {
        const w = new T.Group()
        w.position.set(0.02, 0.03, side * 0.08)
        batchInto(w, () => {
          part(soft, bodyHex, 0, 0, side * 0.14, 0.15, 0.024, 0.26)
          part(soft, wingHex, -0.02, 0, side * 0.3, 0.11, 0.02, 0.16)
        })
        g.add(w)
        return w
      }
      const wings: [T.Group, T.Group] = [makeWing(-1), makeWing(1)]
      g.rotation.y = rad + (dir === 1 ? 0 : Math.PI)
      land.add(g)
      flyingBirds.push({ group: g, wings, u0, v0, y, speed, span: 44, phase, dir })
    }

    // Ground birds strictly patrol verified open clearings (zero overlap with cooking buckets, trees, tents, benches, or fire).
    const groundSpecs: readonly [readonly [number, number], readonly [number, number], number, number][] = park
      ? [
          [[-5.2, 5.6], [-3.8, 6.2], 0.08, 0.36],
          [[4.6, 5.2], [5.8, 4.4], 0.44, 0.33],
          [[-0.8, 6.2], [0.6, 6.6], 0.76, 0.38],
        ]
      : river
        ? [
            [[-4.4, 4.6], [-2.8, 5.2], 0.18, 0.34],
            [[5.2, -1.6], [6.6, -2.2], 0.62, 0.36],
          ]
        : [
            [[-4.2, 5.4], [-2.6, 6.1], 0.12, 0.35],
            [[-1.4, -3.4], [0.1, -3.7], 0.58, 0.32],
          ]
    for (const [pA, pB, phase, speed] of groundSpecs) {
      const g = new T.Group()
      g.name = 'ground-bird'
      const body = new T.Group()
      const s = beach ? 1.0 : 0.78
      body.scale.setScalar(s)
      batchInto(body, () => {
        // Plump little body + belly + folded wings + head + beak + eyes + tiny feet
        puff(0, 0.17, 0, 0.13, 0.11, bodyHex, 0.14)
        puff(0, 0.14, 0.05, 0.1, 0.085, bellyHex, 0.1)
        puff(0, 0.27, 0.08, 0.09, 0.085, bodyHex, 0.09)
        for (const side of [-1, 1]) {
          puff(side * 0.11, 0.18, -0.02, 0.04, 0.07, wingHex, 0.1)
          puff(side * 0.045, 0.29, 0.15, 0.015, 0.015, iron)
          pole(side * 0.04, 0.05, 0, 0.012, 0.1, beakHex)
        }
        part(cone, beakHex, 0, 0.26, 0.18, 0.032, 0.075, 0.032, 0, 0, Math.PI / 2)
        puff(0, 0.18, -0.14, 0.05, 0.03, wingHex, 0.09)
      })
      g.add(body)
      const bShade = shade(0, 0, 0.22 * s)
      g.add(bShade)
      land.add(g)
      groundBirds.push({ group: g, body, points: [pA, pB], phase, speed })
    }
  }
  const drops = new T.InstancedMesh(
    ball,
    new T.MeshBasicMaterial({ transparent: true, opacity: 0.65, depthWrite: false, toneMapped: false }),
    nursery ? 0 : 960,
  )
  drops.frustumCulled = false
  land.add(drops)
  const effects = nursery ? null : groundEffects(land, beach ? 'sand' : winter ? 'snow' : 'grass', drops.count)
  // Spread snow & rain across the full widescreen diorama AND distant sea/river horizon (v in [-24, 18]).
  const precipitation = Array.from({ length: drops.count }, () => {
    const u = (random() - 0.5) * 52
    const v = -24 + random() * 42
    const [x, z] = iso(u, v)
    return [x, z, random(), random(), v < -8 ? 0.72 : 1]
  })
  const ripples = particles.slice(0, 54).map(([a]) => {
    const angle = Math.PI * (1.06 + 0.88 * a)
    const [x, z] = coast.edge(angle, -0.63)
    return { x, z, dx: x / Math.hypot(x, z), dz: z / Math.hypot(x, z) }
  })
  function animate(t: number, period: Period, weather?: Weather) {
    const snow = weather === '눈'
    const rain = weather === '비'
    const still = reduced.matches
    effects?.begin(t, still, rain)
    const time = still ? 0 : t
    const strength = still ? 0 : rain ? 1.28 : 1
    // Physical weather consequences: rain extinguishes the beach campfire and pools puddles with animated ripples on the ground.
    fireFlames.visible = !rain
    puddles.visible = rain && !nursery
    if (puddles.visible && !still) {
      for (const r of puddleRipples) {
        const f = (t * 0.72 + r.phase) % 1
        r.mesh.scale.setScalar(r.baseScale * (0.25 + f * 0.95))
        ;(r.mesh.material as T.MeshBasicMaterial).opacity = Math.sin(f * Math.PI) * 0.58
      }
    }
    for (const { pivot, phase, palm } of canopies) {
      const wind = gust(time, phase) * strength
      pivot.rotation.z = wind * (palm ? 0.101 : 0.049)
      pivot.rotation.x = gust(time, phase + 0.56) * strength * (palm ? 0.073 : 0.032)
    }
    atmosphere?.update(time, period, weather)
    for (const panel of panels) panel.update(time, strength)
    wake?.update(time, still)
    butterflies.forEach(({ body, wings }, i) => {
      body.visible = period !== 'night' && (!weather || weather === '맑음')
      if (body.visible) butterflyFlight(time, i, flowers, body, wings)
    })
    const birdsActive = period !== 'night' && !rain && !snow
    for (const b of flyingBirds) {
      b.group.visible = birdsActive
      if (!birdsActive) continue
      const p = still ? b.phase : (b.phase + (time * b.speed) / b.span) % 1
      const u = b.dir === 1 ? -b.span * 0.5 + p * b.span : b.span * 0.5 - p * b.span
      const v = b.v0 + Math.sin(p * Math.PI * 2 + b.phase * 6) * 1.15
      const [bx, bz] = iso(u, v)
      const glide = Math.sin(time * 0.85 + b.phase * 8) > 0.35
      const flap = still ? 0.15 : glide ? 0.12 : Math.sin(time * 8.5 + b.phase * 12) * 0.55
      b.group.position.set(bx, b.y + Math.sin(time * 1.8 + b.phase * 5) * 0.22, bz)
      b.wings[0].rotation.x = flap
      b.wings[1].rotation.x = -flap
    }
    for (const gb of groundBirds) {
      gb.group.visible = birdsActive
      if (!birdsActive) continue
      const cycle = still ? 0.5 : (time * gb.speed + gb.phase) % 2
      const leg = cycle < 1 ? 0 : 1
      const localT = cycle - leg
      const from = gb.points[leg]
      const to = gb.points[1 - leg]
      const hopping = localT < 0.42
      const moveF = hopping ? localT / 0.42 : 1
      const curU = from[0] + (to[0] - from[0]) * moveF
      const curV = from[1] + (to[1] - from[1]) * moveF
      const [gx, gz] = iso(curU, curV)
      const hopY = hopping && !still ? Math.abs(Math.sin(moveF * Math.PI * 4)) * 0.13 : 0
      gb.group.position.set(gx, 0.01, gz)
      gb.body.position.y = hopY
      // Face direction of movement in world (x, z)
      const [fx, fz] = iso(to[0] - from[0], to[1] - from[1])
      gb.body.rotation.y = Math.atan2(fx, fz)
      // Cute pecking dips while paused between hops!
      if (!hopping && !still) {
        const peckPhase = (localT - 0.42) / 0.58
        const peck1 = Math.max(0, Math.sin(peckPhase * Math.PI * 5))
        gb.body.rotation.x = peckPhase < 0.72 ? peck1 * 0.58 : 0
      } else {
        gb.body.rotation.x = hopping ? 0.12 : 0
      }
    }
    drops.visible = !still && (snow || rain)
    if (drops.visible) {
      drops.material.color.setHex(snow ? 0xffffff : 0xbce4ff)
      drops.material.opacity = snow ? 0.9 : 0.69
      precipitation.forEach(([x, z, b, c, depthScale], i) => {
        const speed = snow ? 0.48 + 0.4 * b : 7 + b * 2
        const y = 6 - ((t * speed + 6 * c) % 6)
        if (!snow && depthScale === 1) effects?.impact(x, z, (6 - y) / speed)
        obj.position.set(x + (snow ? Math.sin(t + i) * 0.42 : y * 0.12), y, z)
        obj.rotation.set(0, 0, snow ? 0 : -0.12)
        if (snow) obj.scale.setScalar((0.018 + 0.032 * c) * depthScale)
        else obj.scale.set(0.013 * depthScale, 0.14 * depthScale, 0.013 * depthScale)
        obj.updateMatrix()
        drops.setMatrixAt(i, obj.matrix)
      })
      drops.instanceMatrix.needsUpdate = true
    }
    effects?.flush()
    // Park drifting petals/leaves only appear in spring (cherry blossoms) and autumn (falling maple leaves) — never white dots in summer or winter!
    bits.visible = !still && (!park || ((!winter && !summer) && (!weather || !drops.visible)))

    float.position.y = still ? 0 : 0.042 * Math.sin(3.3 * t)
    const now = Date.now()
    const windowId = Math.floor(now / forageWindowMs)
    if (windowId !== lastWindow) {
      lastWindow = windowId
      finds.forEach((item, slot) => {
        const [x, z] = iso(...foragePoint(stage, slot, now))
        item.position.set(x, 0, z)
      })
    }
    forage.position.y = still ? 0 : 0.025 * Math.sin(2.4 * t)
    coast.animate(t, period)
    lights.animate(t, period, still, rain)
    cityNight.visible = (river || beach) && period !== 'day'
    if (riverSkylineMat) {
      riverSkylineMat.color.setHex(period === 'night' ? 0x384668 : period === 'dusk' ? 0x9b8ca4 : 0xffffff)
    }
    if (riverMtnMat) {
      riverMtnMat.color.setHex(period === 'night' ? 0x2b3858 : period === 'dusk' ? 0x92809c : 0xffffff)
    }
    if (riverRow2Mat) {
      const mul = period === 'night' ? 0x293554 : period === 'dusk' ? 0x8a7a92 : 0xffffff
      riverRow2Mat.color.set(riverRow2BaseHex).multiply(new T.Color(mul))
    }
    if (riverNightGlow) {
      riverNightGlow.visible = period !== 'day'
      ;(riverNightGlow.material as T.MeshBasicMaterial).opacity = period === 'night' ? 0.52 : 0.26
    }
    if (cityNight.visible) {
      cityMat.opacity = period === 'night' ? (still ? 0.98 : 0.92 + 0.07 * Math.sin(t * 1.4)) : 0.88
    }
    // Show dusk sunset on both Han River & Beach whenever it is dusk and not raining/snowing!
    duskSun.visible = (river || beach) && period === 'dusk' && !rain && !snow
    if (cars.length) {
      for (const c of cars) {
        const phase = still ? c.offset : (c.offset + (t * c.speed) / c.span) % 1
        const u = c.dir === 1 ? -c.span * 0.5 + phase * c.span : c.span * 0.5 - phase * c.span
        const [cx, cz] = iso(u, c.laneV)
        c.group.position.set(cx, c.y, cz)
        c.nightGlow.visible = period !== 'day'
      }
    }
    motes.visible = warm && !still && !drops.visible && period !== 'day' && !beach
    if (motes.visible) {
      if (glow) obj.rotation.set(-Math.atan(Math.SQRT1_2), rad, 0, 'YXZ')
      for (let i = 0; i < motes.count; i++) {
        const [a, b, c] = particles[i]
        obj.position.set(
          a * 7 - 3.5 + 0.21 * Math.cos(i + t),
          0.22 + c * 1.49 + 0.18 * Math.sin(i + t),
          b * 6 - 2.5 + 0.3 * Math.sin(2 * i + t * 0.6),
        )
        obj.scale.setScalar(0.014 + 0.026 * Math.pow(0.5 + 0.5 * Math.sin(t * 2 + i * 4), 3))
        if (glow) obj.scale.multiplyScalar(6)
        obj.updateMatrix()
        motes.setMatrixAt(i, obj.matrix)
      }
      motes.instanceMatrix.needsUpdate = true
      if (glow) obj.rotation.set(0, 0, 0, 'XYZ')
    }
    particles.forEach(([a, b, c], i) => {
      if (park) {
        const y = (b * 5 + 5 - ((t * (0.29 + a * 0.23)) % 5)) % 5
        obj.position.set(
          a * 8 - 4 + Math.sin(t * 0.95 + c * 15) * 0.45 + Math.cos(t * 0.61 + y) * 0.32,
          y,
          c * 8 - 4 + Math.cos(t * 0.51 + a * 7) * 0.43,
        )
        obj.scale.set(0.053, 0.017, 0.084).multiplyScalar(Math.min(1, y * 4, (5 - y) * 4))
        if (winter || summer) obj.scale.setScalar(winter ? 0.044 : 0.028 + 0.011 * Math.sin(i + t * 4))
        obj.rotation.set(t * 2 + a * 12, t + c * 14, b + t * 0.74)
      } else if (i < 54) {
        const { x, z, dx, dz } = ripples[i]
        const distance = b * 1.46 + 0.09 * Math.sin(t + c)
        obj.position.set(x + dx * distance, -0.047, z + dz * distance)
        obj.scale.set((Math.sin(c * 15 + t * 2) + 1.1) * 0.097, 0.009, 0.031)
        if (beach && i % 3 === 0) {
          const f = (b + t * 0.69) % 1
          obj.position.set(x - dx * f * 0.25, -0.04 + f * (1 - f) * 0.6, z - dz * f * 0.25)
          obj.scale.setScalar(0.038 * Math.sin(f * Math.PI))
        }
        obj.rotation.set(0, rad, 0)
      } else {
        if (rain) {
          obj.scale.setScalar(0)
        } else {
          const f = (b + t * (0.54 + c * 0.36)) % 1
          obj.position.set(
            fireX + (a - 0.5) * 0.45 + f * Math.sin(5 * f + c * 9) * 0.23,
            0.56 + f * (1.1 + a * 0.56),
            fireZ + 0.1 + (c - 0.5) * 0.47 - f * 0.31,
          )
          obj.scale.setScalar((1 - f) * 0.067)
          obj.scale.y *= 1.6
        }
      }
      obj.updateMatrix()
      bits.setMatrixAt(i, obj.matrix)
    })
    bits.instanceMatrix.needsUpdate = true
  }
  function dispose() {
    atmosphere?.dispose()
    effects?.dispose()
    wake?.dispose()
    coast.dispose()
    lights.dispose()
    motes.material.dispose()
    drops.material.dispose()

    land.traverse((o) => {
      if (o instanceof T.InstancedMesh) o.dispose()
    })
    shapes.forEach((_, g) => g.dispose())
    bits.material.dispose()
    cityMat.dispose()
    material.dispose()
    plane.dispose()
    shadeTex.dispose()
    shadeMat.dispose()
    puddleTex?.dispose()
    puddleMat?.dispose()
    rippleTex?.dispose()
    rippleMat?.dispose()
    for (const r of puddleRipples) (r.mesh.material as T.Material).dispose()
  }
  return { land, bloom, secretPath, animate, dispose, step: effects?.step, stamp: effects?.stamp }
}
