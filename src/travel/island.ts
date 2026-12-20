import { groundEffects } from './groundEffects'
import { islandLight } from './islandLight'
import { gust, duckWake, butterflyFlight, tentFabric } from './islandMotion'
import { bridgeV, pylons } from './travelCoast'
import { shoreline } from './shore'
import { parkLamp, groves, ground, fireX, fireZ, tentPoint, tentScale, tentBulb } from './scenery'
import type { Weather } from './weather'
import * as T from 'three'
import { contactMap, createLights } from './lighting'
import { felt } from '../felt'
import type { Period } from '../day'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { bench as benchSite, benchWidth, benchTop, gardens } from './nearby'
import { plots } from '../garden/garden'
import { sites, discoveries } from './trails'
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
    // A touch of cream in the paint ties the small accents to the landscape.
    const tint = new T.Color(color)
    const hsl = tint.getHSL({ h: 0, s: 0, l: 0 }, T.SRGBColorSpace)
    tint.setHSL(hsl.h, hsl.s * 0.72, hsl.l + 0.049 * (1 - hsl.l), T.SRGBColorSpace)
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
    opacity: 0.51,
    toneMapped: false,
  })
  const plane = new T.PlaneGeometry(2, 2)
  function shade(x: number, z: number, w: number, d = w, y = 0.017, angle = 0) {
    const m = new T.Mesh(plane, shadeMat)
    m.position.set(x, y, z)
    m.rotation.set(-Math.PI / 2, 0, angle)
    m.scale.set(w, d, 1)
    land.add(m)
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
  function bush(x: number, z: number, size: number) {
    shade(x, z, size * 1.6)
    for (let i = -1; i <= 1; i++) {
      const a = size * (i === 0 ? 1 : 0.72)
      part(
        tuft,
        pick(['#75b67e', '#8fc475', '#65aa78', '#9bcd75']),
        x + i * size * 0.64,
        a * 0.32,
        z - i * size * 0.48,
        a,
        a * 0.88,
        a,
        random(),
      )
      for (let j = 0; j < 4; j++) {
        const b = random() * 0.8
        puff(
          x + i * size * 0.64 + a * Math.cos(b * 3) * 0.78,
          a * (0.48 + b * 0.4),
          z - i * size * 0.48 + a * Math.sin(b * 3) * 0.7,
          0.054,
          0.04,
          '#d6e95a',
        )
      }
    }
  }
  function flower(x: number, z: number, a: number, petal: string) {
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
  const canopies: { pivot: T.Group; phase: number; palm: boolean }[] = []
  const panels: ReturnType<typeof tentFabric>[] = []
  const ducks: T.Group[] = []
  const flowers: T.Vector3[] = []
  const butterflies: { body: T.Group; wings: T.Group[] }[] = []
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
  function tree(x: number, z: number, k: number, pink: boolean) {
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
      if (pink) {
        add(soft, '#ffdf96', 0, 0.75, 0.312, 0.46, 0.47, 0.29)
        for (const s of [-1, 1])
          add(soft, '#b94749', s * 0.134, 1.039, 0.312, 0.362, 0.091, 0.414, -s * 0.635)
        add(ball, '#56332c', 0, 0.816, 0.463, 0.101, 0.105, 0.031)
        add(soft, wood, 0, 0.656, 0.521, 0.17, 0.042, 0.205)
      } else {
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
    // The path to the flower patch reads differently from the riverside boardwalk.
    for (let j = 0; j < 13; j++) {
      const [x, z] = iso(-2.05 - j * 0.31, 1.27 + 0.32 * Math.sin(j / 4))
      part(soft, j % 3 ? '#d5bb8c' : '#eed3a9', x, 0.015, z, 0.33, 0.036, 0.42, rad + 0.18 * Math.sin(j))
    }
    // A winding lane of individually rounded flagstones.
    for (let i = 0; i < 17; i++) {
      const u = -1.98 + i * 0.359,
        v = 0.56 + 0.197 * (u - 0.96) ** 2
      for (let j = -1; j <= 1; j++) {
        const [x, z] = iso(u + j * 0.21 * (1 - u * 0.32), v + j * 0.44)
        if (Math.max(Math.abs(x), Math.abs(z)) > 3.83) continue
        part(
          soft,
          pick(['#ffdb9d', '#ffe5af', '#f5ca87', '#ffe6bd']),
          x,
          0.006,
          z,
          0.49 + random() * 0.17,
          0.052,
          0.52,
          rad + Math.atan((0.96 - u) * 0.394) + random() * 0.2,
        )
      }
    }
    fence(-3.67, 1.08, 11, Math.PI / 2)
    fence(-3.52, -3.64, 16, 0)
    groves[0].forEach(([u, v], i) => tree(...iso(u, v), i === 1 ? 0.94 : 1.14, true))
    bench(...benchSite)
    lamp(...parkLamp)
    sign(-0.34, 3.19)
    fence(4.65, 2.8, 7, Math.PI / 2)
    for (const [x, z, k] of [
      [-3.31, 2.97, 0.45],
      [-2.21, 3.26, 0.51],
      [-3.25, -0.32, 0.46],
      [-1.89, -2.67, 0.58],
      [-1.15, -2.99, 0.5],
      [-0.48, -2.67, 0.45],
      [2.7, -3.22, 0.52],
      [3.29, -2.33, 0.45],
      [3.34, -1.78, 0.41],
      [4.38, 2.02, 0.48],
      [2.17, 4.41, 0.48],
      [1.14, 4.5, 0.29],
      [-0.84, 3.5, 0.29],
    ])
      bush(x, z, k)
  } else {
    if (river) {
      // Keep the crossing behind the island, with abutments on two wooded banks.
      const deck = (u: number, v: number, y: number, w: number, h: number, d: number, c: string) => {
        const [x, z] = iso(u, v)
        part(soft, c, x, y, z, w, h, d, rad)
      }
      // A quiet far bank gives the bridge a place to land without hiding the water.
      const farBank = bridgeV - 2.65
      deck(0, farBank + 0.17, -0.12, 25, 0.33, 1.46, '#7f9d9a')
      deck(0, farBank + 0.71, -0.118, 25, 0.14, 0.28, '#adc0ad')
      for (let j = 0; j < 19; j++) {
        const u = (j - 9) * 1.08
        const v = farBank - 0.25 - 0.18 * Math.cos(j * 0.57)
        const [x, z] = iso(u, v)
        const h = 0.56 + 0.6 * Math.sin(j * 2.34) ** 2 + (j === 13 ? 0.38 : 0)
        part(
          soft,
          ['#8ca7af', '#a3b2b3', '#96acb4'][j % 3],
          x,
          h / 2 - 0.08,
          z,
          0.62 + 0.18 * Math.cos(j),
          h,
          0.54,
          rad,
        )
      }
      deck(0, bridgeV, 0.48, 15.6, 0.23, 0.55, '#7197a8')
      deck(0, bridgeV, 0.627, 15.6, 0.09, 0.62, '#ffebcf')
      for (let i = -7; i <= 7; i++) {
        const [x, z] = iso(i, bridgeV)
        if (i % 2) {
          pole(x, 0.13, z, 0.15, 0.64, '#7994a5')
          deck(i, bridgeV, 0.32, 0.51, 0.12, 0.53, '#a6bccc')
        }
        deck(i, bridgeV + 0.26, 0.75, 0.04, 0.19, 0.04, '#cf7664')
      }
      deck(0, bridgeV + 0.26, 0.84, 15.6, 0.05, 0.05, '#dc826c')
      for (const u of pylons) {
        const [x, z] = iso(u, bridgeV)
        pole(x, 1.19, z, 0.094, 2.68, '#de7159')
        for (const s of [-1, 1])
          for (let j = 1; j <= 5; j++) {
            const l = j * 0.56
            const [cx, cz] = iso(u + (s * l) / 2, bridgeV)
            pole(cx, 1.575, cz, 0.023, Math.hypot(l, 1.79), '#ffac7d', s * Math.atan(l / 1.79), rad)
          }
      }
      for (const s of [-1, 1]) {
        const [x, z] = iso(s * 8.55, bridgeV - 0.5)
        puff(x, -0.3, z, 2.26, 1.14, '#aec69c', 2.26)
        for (let j = 0; j < 7; j++) {
          const [tx, tz] = iso(s * (7.2 + j * 0.41), bridgeV - 0.78 - 0.42 * Math.sin(j))
          puff(tx, 0.61, tz, 0.57, 0.63 + 0.28 * Math.cos(j * 3), j % 2 ? '#549c85' : '#79bb94')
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
        if (j % 4 === 1) {
          const [x, z] = iso(u - 0.42 * Math.sin(angle), v + 0.54)
          part(tuft, winter ? '#b0c6c3' : '#91a477', x, 0.1, z, 0.23, 0.22, 0.18, j)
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
        [-2, 2.87],
        [-3.3, 2.5],
        [4.41, 1.87],
        [1.76, 4.47],
        [3.2, 0.13],
      ])
        bush(x, z, 0.44)
      fence(4.65, 2.8, 7, Math.PI / 2)
      sign(-0.31, 3.58)
    } else {
      // Rounded pieces of driftwood lead from the plaza toward the lighthouse.
      // Keep the center open; the paired avatars can walk through side by side.
      for (let j = 0; j < 7; j++)
        for (const side of [-1, 1]) {
          const u = side * (0.82 + 0.11 * Math.sin(j * 1.6))
          const v = 5.75 + 0.24 * j
          const [x, z] = iso(u, v)
          part(
            soft,
            j % 3 ? '#d6ab82' : '#ad8269',
            x,
            0.025,
            z,
            0.29,
            0.08,
            0.116,
            rad + 0.45 * Math.sin(j * 1.3),
          )
          if (j % 3 === 1) puff(x + side * 0.11, 0.035, z + 0.13, 0.086, 0.035, '#fff2d2', 0.066)
        }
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
      sign(1.1, 3.07)
      for (const [u, v] of groves[2]) {
        const [x, z] = iso(u, v)
        shade(x, z, 0.55)
        pole(x, 1.55, z, 0.16, 3.14, wood)
        for (let j = 0; j < 9; j++)
          pole(x, 0.26 + j * 0.284, z, 0.172 - 0.002 * j, 0.056, '#8b5134', 0.12 * Math.sin(j * 2))
        const palm = detail(x, z)
        for (const s of [-1, 1]) {
          palm(ball, '#92c852', s * 0.334, 3.46, 0, 0.166, 0.52, 0.141, -s * 0.836)
          palm(ball, '#93572d', s * 0.159, 2.916, 0.211, 0.17, 0.21, 0.166, s * 0.36)
        }
        canopy(x, 3.16, z, true, () => {
          for (let i = 0; i < 10; i++) {
            const a = i * 0.628
            part(
              ball,
              i % 2 ? '#7eb748' : '#68b660',
              x + Math.cos(a) * 0.54,
              3.16,
              z - Math.sin(a) * 0.54,
              0.78,
              0.12,
              0.23,
              a,
              i % 2 ? 0.37 : -0.32,
            )
          }
        })
        for (let i = 0; i < 3; i++) puff(x + i * 0.15, 2.89, z + 0.1, 0.147, 0.17, wood)
      }
      for (const [x, z] of [
        [-1.98, 3.15],
        [3.31, 2.37],
        [2.21, 3.42],
        [-0.41, 2.36],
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
    // Waypoints share the same coordinates as walking and the room's stamp checks.
    for (const [i, site] of sites.entries()) {
      const [u, v] = site.point
      const [x, z] = iso(u, v)
      shade(x, z, 1.08)
      part(post, trim, x, 0.012, z, 0.84, 0.07, 0.84)
      part(post, park ? '#ffe2c9' : river ? '#b7dfd9' : '#ffdfaa', x, 0.05, z, 0.773, 0.03, 0.773)
      for (let j = 0; j < 12; j++) {
        const angle = (j * Math.PI) / 6
        const [px, pz] = iso(u + 0.677 * Math.sin(angle), v + 0.677 * Math.cos(angle))
        if (park) part(ball, j % 2 ? ivory : '#f79099', px, 0.074, pz, 0.073, 0.018, 0.136, rad + angle)
        else part(soft, j % 2 ? ivory : trim, px, 0.071, pz, 0.185, 0.023, 0.067, rad + angle)
      }
      const [a, b] = iso(u, v - 0.67)
      const add = detail(a, b)
      if (i === 2 && park) {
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
      } else if (i === 2 && river) {
        // The Han River's stargazing stop gets a small brass telescope, not another striped tower.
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
      } else if (i === 2) {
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
      } else {
        marker(a, b, i)
      }
      for (let j = 0; j < 5; j++) {
        const [px, pz] = iso(u + (i === 1 ? 0.95 : -0.95) + 0.14 * Math.sin(j * 2), v - 0.55 + j * 0.3)
        if (park && i === 1 && j % 2) {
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
        } else if (river && i === 1) {
          puff(px, 0.031, pz, 0.33, 0.037, '#80caca', 0.241)
          if (j % 2 === 0) {
            const boat = detail(px, pz)
            boat(soft, ivory, 0, 0.118, 0, 0.27, 0.09, 0.154)
            for (const s of [-1, 1]) boat(soft, ivory, s * 0.144, 0.166, 0, 0.151, 0.058, 0.152, s * 0.752)
            boat(cone, j === 2 ? '#ed7861' : '#ffbf54', 0, 0.25, 0, 0.117, 0.21, 0.055)
          }
        } else if (beach && i === 0) {
          for (let k = -2; k <= 2; k++) {
            const [dx, dz] = iso(k * 0.047, 0)
            part(
              ball,
              k % 2 ? '#fff4de' : '#f6aa8d',
              px + dx,
              0.14,
              pz + dz,
              0.052,
              0.145,
              0.09,
              rad,
              -k * 0.32,
            )
          }
          puff(px, 0.075, pz, 0.13, 0.06, '#ffd9b0')
        } else if (beach || river) {
          part(
            river ? ball : soft,
            beach ? ['#7bdfc9', '#79bace', '#a4ead8'][j % 3] : ['#88a8b0', '#ccd0ca', '#9c8599'][j % 3],
            px,
            0.12,
            pz,
            river ? 0.157 : 0.23,
            river ? 0.082 : 0.13,
            river ? 0.109 : 0.24,
            j * 2.3,
            0.21,
            0.15,
          )
          puff(px, 0.2, pz, 0.045, 0.015, '#fffbe9')
        } else {
          if (park) flowers.push(new T.Vector3(px, 0.39, pz))
          pole(px, 0.19, pz, 0.022, 0.38, '#619556')
          for (let k = 0; k < 5; k++) {
            const [dx, dz] = iso(Math.sin(k * 1.257) * 0.101, 0)
            puff(
              px + dx,
              0.37 + 0.09 * Math.cos(k * 1.257),
              pz + dz,
              0.076,
              0.075,
              j % 2 ? '#ff849c' : '#fffdf6',
            )
          }
          puff(px, 0.39, pz, 0.065, 0.055, '#fcbb52')
        }
      }
    }
    const accent = park ? '#ed7588' : river ? '#45b6bb' : '#ee925e'
    const [cx, cz] = iso(0, 4.42)
    part(post, '#ca8a58', cx, 0.005, cz, 1.45, 0.055, 1.45)
    part(post, '#ffe0b1', cx, 0.035, cz, 1.36, 0.018, 1.36)
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12
      const [x, z] = iso(1.24 * Math.cos(a), 4.42 + 1.24 * Math.sin(a))
      puff(x, 0.064, z, 0.074, 0.022, i % 2 ? accent : '#fff5e2')
    }
    for (const side of [-1, 1]) {
      const [x, z] = iso(side * 1.56, 3.9)
      shade(x, z, 0.42)
      pole(x, 0.56, z, 0.047, 1.12, wood)
      if (park) {
        for (let i = 0; i < 5; i++) {
          const [dx, dz] = iso(Math.sin(i * 1.257) * 0.19, 0)
          puff(x + dx, 1.14 + 0.19 * Math.cos(i * 1.257), z + dz, 0.152, 0.152, accent)
        }
        puff(x + 0.09, 1.14, z + 0.09, 0.137, 0.137, '#ffe78a')
      } else if (river) {
        for (let i = 0; i < 4; i++) {
          const [dx, dz] = iso(Math.cos(i * 1.571) * 0.218, 0)
          part(
            soft,
            [accent, '#ffc152', '#ff898d', '#9fa2ed'][i],
            x + dx,
            1.16 + 0.218 * Math.sin(i * 1.571),
            z + dz,
            0.34,
            0.18,
            0.08,
            rad,
            i * 1.571 + 0.47,
          )
        }
        puff(x, 1.16, z, 0.12, 0.12, '#fff6d9')
      } else {
        for (let i = -3; i <= 3; i++) {
          const [dx, dz] = iso(i * 0.095, 0)
          puff(
            x + dx,
            1.06 - i * i * 0.024,
            z + dz,
            0.105,
            0.31 - i * i * 0.014,
            i % 2 ? '#ffbe97' : '#fff1db',
          )
        }
        puff(x + 0.095, 0.82, z + 0.095, 0.15, 0.15, '#fffbe2')
      }
    }
    for (let j = 0; j < 6; j++) {
      const [x, z] = iso(0.19 * Math.sin(j * 1.6), 1.41 + j * 0.28)
      puff(x, 0.019, z, 0.23, 0.018, '#ffe4bd', 0.18)
    }
    // Low stepping stones lead to the three collecting sites without blocking movement.
    for (const [
      index,
      {
        point: [u, v],
      },
    ] of sites.entries()) {
      const start = index === 2 ? 5.7 : 0
      for (let i = 1; i < 9; i++) {
        const k = i / 9
        const [x, z] = iso(u * k + 0.19 * Math.sin(i * 1.3), start + (v - start) * k + 0.16 * Math.cos(i))
        puff(
          x,
          0.014,
          z,
          0.155 + 0.045 * Math.cos(i * 3),
          0.018,
          beach ? '#efba85' : winter ? '#bdced8' : '#e6c088',
          0.12,
        )
      }
    }
    // Small clusters of driftwood and flowers along the outer loop.
    for (const [u, v] of [
      [-8.4, 3.5],
      [-6.3, 6.7],
      [-2.7, 9.8],
      [1.7, 10.6],
      [7.1, 6],
      [8.6, 1],
    ]) {
      const [x, z] = iso(u, v)
      for (let j = -1; j <= 1; j++) {
        const [dx, dz] = iso(0.37 * j, 0.12 * Math.cos(j * 3))
        puff(
          x + dx,
          0.033,
          z + dz,
          0.33,
          0.15 + 0.11 * Math.cos(j * 2),
          beach ? '#cc9d80' : winter ? '#bccdda' : '#89b66d',
          0.3,
        )
      }
      for (let k = 0; k < 4; k++) {
        const [dx, dz] = iso(0.31 * k - 0.44, 0.27 + 0.13 * Math.cos(k * 4))
        if (beach) puff(x + dx, 0.052, z + dz, 0.11, 0.08, k % 2 ? '#fff6db' : '#ff9f83')
        else flower(x + dx, z + dz, 0.123, k % 2 ? '#ff8d94' : '#fff2ba')
      }
    }
    // Follow the coastline instead of outlining the old square with flowers.
    for (let i = 0; i < 42; i++) {
      const a = (i * 2 * Math.PI) / 42
      const [x, z] = coast.edge(a, 0.42 + random() * 0.78)
      // Keep the shoreline lively even behind the picnic and tent.
      if (Math.sin(a) < -0.25 && i % 3 === 0) {
        for (let j = -2; j <= 2; j++) {
          const [px, pz] = coast.edge(a + j * 0.045, 0.45 + 0.24 * Math.cos(i + j))
          const h = 0.24 + 0.12 * Math.cos(i * 3 + j)
          puff(px, 0.01, pz, h * 1.6, h, beach ? '#cda883' : winter ? '#bbc9cf' : '#8dba76', h * 1.3)
          if (winter && !beach) puff(px, h * 0.75, pz, h * 1.27, h * 0.46, '#fffafa', h)
          if (river || beach) {
            const [rx, rz] = coast.edge(a + j * 0.045, 0.92)
            const height = 0.37 + 0.14 * Math.sin(j + i)
            pole(rx, height * 0.5, rz, 0.025, height, '#8a995e')
            puff(rx, height, rz, 0.055, 0.144, river ? '#bd8049' : '#eee3aa')
          }
        }
      }
      if (beach) {
        puff(x, 0.046, z, 0.11, 0.066, i % 3 ? '#fff0df' : '#ff9475')
        for (let k = 1; k < 4; k++)
          puff(x + 0.07 * k, 0.014, z + 0.11 * Math.sin(k * 2), 0.043, 0.018, k % 2 ? '#fff1d6' : '#d79965')
      } else {
        flower(x, z, 0.085, pick(flakes))
        if (i % 3 === 0) flower(x + 0.13, z + 0.18, 0.068, '#fff6d8')
      }
    }
  }
  for (let i = 0; i < 325; i++) {
    const [x, z] = nursery
      ? [random() * 7.6 - 3.8, random() * 7.6 - 3.8]
      : coast.edge(random() * 2 * Math.PI, 0.42 + 5.7 * (1 - Math.sqrt(random())))
    const u = (x - z) * Math.SQRT1_2,
      v = (x + z) * Math.SQRT1_2
    if (
      (beach && v < 0 && Math.abs(u + 2.38) < 2.05) ||
      (park && Math.abs(v - 0.56 - 0.197 * (u - 0.96) ** 2) < 0.77) ||
      (Math.abs(u) < 1.95 && Math.abs(v - 0.38) < 1.61)
    )
      continue
    if (beach) {
      puff(x, 0.017, z, 0.024 + random() * 0.04, 0.02, pick(sand.concat('#ffeecc')))
    } else if (i % 4 === 0) {
      flower(x, z, 0.07 + random() * 0.05, pick(['#fffef5', '#fffef5', '#ff657d', '#ff94bb', '#ffce30']))
    } else if (i % 3 === 0) {
      for (const s of [-1, 1])
        part(
          cone,
          pick(['#7ebc45', '#98c642', '#70b845']),
          x + s * 0.04,
          0.073,
          z,
          0.035,
          0.115 + random() * 0.13,
          0.032,
          rad,
          -s * 0.41,
        )
    } else puff(x, 0.003, z, 0.063, 0.012, pick(['#d7e963', '#9acc56', '#d4e974']))
  }
  if (park)
    for (let i = 0; i < 110; i++) {
      const [x, z] = nursery
        ? [random() * 7.55 - 3.775, random() * 7.55 - 3.775]
        : coast.edge(random() * 2 * Math.PI, 0.65 + random() * 6.2)
      part(ball, pick(flakes), x, 0.039, z, 0.041, 0.012, 0.073, random() * 3)
    }

  const secretPath = new T.Group(),
    float = new T.Group()
  land.add(secretPath, float)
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
    for (let j = 1; j <= 3; j++) {
      const [su, sv] = discoveries[j].point
      const [x, z] = iso(su, sv)
      puff(x, 0.005, z, 0.62, 0.048, park ? '#a3ce8c' : river ? '#8cc6c9' : '#f7dfaf', 0.57)
      const add = detail(x, z)
      for (const side of [-1, 1]) {
        if (park) {
          for (let i = 0; i < 3; i++)
            add(
              ball,
              i % 2 ? '#579761' : '#83be57',
              side * (0.376 + i * 0.091),
              0.121,
              -0.119 + i * 0.087,
              0.068,
              0.192,
              0.067,
              -side * (0.22 + i * 0.43),
            )
        } else if (river) {
          for (let i = 0; i < 3; i++)
            add(
              ball,
              i % 2 ? '#92a5ac' : ivory,
              side * (0.419 + 0.077 * i),
              0.083,
              -0.11 + i * 0.127,
              0.114,
              0.082,
              0.097,
            )
        } else {
          for (let i = 0; i < 5; i++) {
            const a = i * Math.PI * 0.4
            add(
              ball,
              '#ee8157',
              side * 0.436 + 0.083 * Math.sin(a),
              0.069,
              0.048 + 0.084 * Math.cos(a),
              0.051,
              0.034,
              0.064,
            )
          }
        }
      }
      for (let k = -3; k <= 3; k++) {
        const [ax, az] = iso(su + k * 0.083, sv - 0.24 + 0.012 * k * k)
        part(
          ball,
          k % 2 ? ['', '#ff8484', '#90c1dc', '#ffb042'][j] : '#fff2da',
          ax,
          0.216,
          az,
          0.083,
          0.238,
          0.122,
          rad,
          -k * 0.21,
        )
      }
      puff(x, 0.098, z, 0.15, 0.083, '#fff6dc')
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
  if (!nursery) for (const s of [-1, 1]) flower(...iso(gu + s * 0.32, gv - 0.08), 0.106, '#fff3bf')
  // Keep the pickable flower separate from static scenery so the same flower can rise and regrow.
  const bloom = new T.Group()
  const counts = new Map([...shapes].map(([g, list]) => [g, list.length]))
  flower(0, 0, 0.243, ['#ff4789', '#bf87ff', '#ff7846'][stage])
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
  const drops = new T.InstancedMesh(
    ball,
    new T.MeshBasicMaterial({ transparent: true, opacity: 0.65, depthWrite: false, toneMapped: false }),
    nursery ? 0 : 540,
  )
  drops.frustumCulled = false
  land.add(drops)
  const effects = nursery ? null : groundEffects(land, beach ? 'sand' : winter ? 'snow' : 'grass', drops.count)
  const precipitation = Array.from({ length: drops.count }, (_, i) => {
    const [x, z] = coast.edge(i * 2.399963, 0.24)
    const radius = Math.sqrt(random())
    return [x * radius, z * radius, random(), random()]
  })
  const ripples = particles.slice(0, 54).map(([a]) => {
    const angle = Math.PI * (1.06 + 0.88 * a)
    const [x, z] = coast.edge(angle, -0.63)
    return { x, z, dx: x / Math.hypot(x, z), dz: z / Math.hypot(x, z) }
  })
  function animate(t: number, period: Period, weather?: Weather) {
    const snow = weather === '눈'
    const still = reduced.matches
    effects?.begin(t, still, weather === '비')
    const time = still ? 0 : t
    const strength = still ? 0 : weather === '비' ? 1.28 : 1
    for (const { pivot, phase, palm } of canopies) {
      const wind = gust(time, phase) * strength
      pivot.rotation.z = wind * (palm ? 0.101 : 0.049)
      pivot.rotation.x = gust(time, phase + 0.56) * strength * (palm ? 0.073 : 0.032)
    }
    atmosphere?.update(time, period, weather)
    for (const panel of panels) panel.update(time, strength)
    wake?.update(time, still)
    butterflies.forEach(({ body, wings }, i) => butterflyFlight(time, i, flowers, body, wings))
    drops.visible = !still && (snow || weather === '비')
    if (drops.visible) {
      drops.material.color.setHex(snow ? 0xffffff : 0xbce4ff)
      drops.material.opacity = snow ? 0.9 : 0.69
      precipitation.forEach(([x, z, b, c], i) => {
        const speed = snow ? 0.48 + 0.4 * b : 7 + b * 2
        const y = 6 - ((t * speed + 6 * c) % 6)
        if (!snow) effects?.impact(x, z, (6 - y) / speed)
        obj.position.set(x + (snow ? Math.sin(t + i) * 0.42 : y * 0.12), y, z)
        obj.rotation.set(0, 0, snow ? 0 : -0.12)
        if (snow) obj.scale.setScalar(0.018 + 0.032 * c)
        else obj.scale.set(0.013, 0.14, 0.013)
        obj.updateMatrix()
        drops.setMatrixAt(i, obj.matrix)
      })
      drops.instanceMatrix.needsUpdate = true
    }
    effects?.flush()
    bits.visible = !still && (!park || !weather || (!winter && !drops.visible))

    float.position.y = still ? 0 : 0.042 * Math.sin(3.3 * t)
    coast.animate(t, period)
    lights.animate(t, period, still)
    motes.visible = !still && !drops.visible && period !== 'day' && !beach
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
        const f = (b + t * (0.54 + c * 0.36)) % 1
        obj.position.set(
          fireX + (a - 0.5) * 0.45 + f * Math.sin(5 * f + c * 9) * 0.23,
          0.56 + f * (1.1 + a * 0.56),
          fireZ + 0.1 + (c - 0.5) * 0.47 - f * 0.31,
        )
        obj.scale.setScalar((1 - f) * 0.067)
        obj.scale.y *= 1.6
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
    material.dispose()
    plane.dispose()
    shadeTex.dispose()
    shadeMat.dispose()
  }
  return { land, bloom, secretPath, animate, dispose, step: effects?.step, stamp: effects?.stamp }
}
