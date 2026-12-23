import { islandWash, shoreUV } from './islandWash'
import { coastRadius } from './travelCoast'
import { meadow, type Walker } from '../characters/footfall'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { Season } from '../garden/gardenLife'
import type { Period } from '../day'
import { orchard } from '../home/yard'

type Kind = 'home' | 'garden' | 'park' | 'river' | 'beach'
const { sin, cos, abs, PI } = Math

// Three translucent breakers follow the actual island contour in one draw call.
function beachSurf(root: T.Object3D, sea: number, edge: (a: number) => { x: number; z: number; r: number }) {
  const steps = 384,
    rows = 3,
    stride = 5
  const coast = Array.from({ length: steps }, (_, i) => {
    const a = (i * 2 * PI) / steps
    return { ...edge(a), a }
  })
  const points = new T.BufferAttribute(new Float32Array(steps * rows * stride * 3), 3).setUsage(
    T.DynamicDrawUsage,
  )
  const colors = new T.BufferAttribute(new Float32Array(steps * rows * stride * 4), 4).setUsage(
    T.DynamicDrawUsage,
  )
  const indices: number[] = []
  for (let i = 0; i < steps * rows; i++) {
    const next = i % steps === steps - 1 ? i + 1 - steps : i + 1
    for (let k = 0; k < stride - 1; k++) {
      const j = i * stride + k,
        l = next * stride + k
      indices.push(j, l, j + 1, l, l + 1, j + 1)
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', points)
  geometry.setAttribute('color', colors)
  geometry.setIndex(indices)
  const material = new T.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    toneMapped: false,
  })
  material.forceSinglePass = true
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  root.add(mesh)
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  const offsets = [0, 0.045, 0.15, 0.52, 1]
  const alpha = [0, 1, 0.82, 0.58, 0]
  let still = false
  return {
    update(t: number, time: Period) {
      material.color.set(time === 'night' ? 0x9bd8ed : time === 'dusk' ? 0xf7b0a0 : 0xffffff)
      if (reduced.matches && still) return
      still = reduced.matches
      if (still) t = 0
      for (let row = 0; row < rows; row++) {
        const phase = (row / rows + t / 10) % 1
        const fade = Math.min(1, phase * 6, (1 - phase) * 6)
        coast.forEach(({ x, z, a, r }, i) => {
          const ripple = sin(a * 13 + t * 1.3) + 0.42 * cos(a * 38 - t * 2) + 0.24 * sin(a * 77 + t)
          const crest = 0.26 + (1 - phase) * 3.85 + 0.13 * ripple + 0.21 * sin(a * 6 + t + row)
          const foam = fade * (0.48 + 0.4 * phase) * (0.77 + 0.23 * sin(a * 17 + t * 1.6))
          for (let k = 0; k < stride; k++) {
            const j = (row * steps + i) * stride + k
            const d = r + crest + offsets[k] * (0.64 + 0.15 * ripple)
            points.setXYZ(j, x * d, sea + 0.015 + 0.026 * sin(k * 0.78), z * d)
            colors.setXYZW(j, k < 3 ? 1 : 0.12, k < 3 ? 1 : 0.82, 1, alpha[k] * foam)
          }
        })
      }
      points.needsUpdate = colors.needsUpdate = true
    },
    dispose() {
      geometry.dispose()
      material.dispose()
    },
  }
}

// Three translucent breakers roll onto the single northern Busan beach shoreline in one draw call.
function beachLinearSurf(
  root: T.Object3D,
  sea: number,
  uMin: number,
  uMax: number,
  edgeV: (u: number) => number,
  isoPos: (u: number, v: number) => readonly [number, number],
) {
  const steps = 160,
    rows = 3,
    stride = 5
  const coast = Array.from({ length: steps }, (_, i) => {
    const u = uMin + ((uMax - uMin) * i) / (steps - 1)
    return { u, v: edgeV(u), a: (i / (steps - 1)) * 2 * PI }
  })
  const points = new T.BufferAttribute(new Float32Array(steps * rows * stride * 3), 3).setUsage(
    T.DynamicDrawUsage,
  )
  const colors = new T.BufferAttribute(new Float32Array(steps * rows * stride * 4), 4).setUsage(
    T.DynamicDrawUsage,
  )
  const indices: number[] = []
  for (let row = 0; row < rows; row++) {
    for (let i = 0; i < steps - 1; i++) {
      const base = (row * steps + i) * stride
      const next = (row * steps + i + 1) * stride
      for (let k = 0; k < stride - 1; k++) {
        indices.push(base + k, next + k, base + k + 1, next + k, next + k + 1, base + k + 1)
      }
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', points)
  geometry.setAttribute('color', colors)
  geometry.setIndex(indices)
  const material = new T.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    toneMapped: false,
  })
  material.forceSinglePass = true
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  root.add(mesh)
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  const offsets = [0, 0.05, 0.16, 0.52, 1]
  const alpha = [0, 1, 0.82, 0.56, 0]
  let still = false
  return {
    update(t: number, time: Period) {
      material.color.set(time === 'night' ? 0x9bd8ed : time === 'dusk' ? 0xf7b0a0 : 0xffffff)
      if (reduced.matches && still) return
      still = reduced.matches
      if (still) t = 0
      for (let row = 0; row < rows; row++) {
        const phase = (row / rows + t / 10) % 1
        const fade = Math.min(1, phase * 6, (1 - phase) * 6)
        coast.forEach(({ u, v, a }, i) => {
          const ripple = sin(a * 9 + t * 1.3) + 0.42 * cos(a * 24 - t * 2) + 0.22 * sin(a * 48 + t)
          const crest = 0.22 + (1 - phase) * 3.45 + 0.14 * ripple + 0.18 * sin(a * 5 + t + row)
          const foam = fade * (0.48 + 0.4 * phase) * (0.78 + 0.22 * sin(a * 14 + t * 1.6))
          for (let k = 0; k < stride; k++) {
            const j = (row * steps + i) * stride + k
            const vv = v - crest - offsets[k] * (0.62 + 0.14 * ripple)
            const [x, z] = isoPos(u, vv)
            points.setXYZ(j, x, sea + 0.015 + 0.024 * sin(k * 0.78), z)
            colors.setXYZW(j, k < 3 ? 1 : 0.12, k < 3 ? 1 : 0.82, 1, alpha[k] * foam)
          }
        })
      }
      points.needsUpdate = colors.needsUpdate = true
    },
    dispose() {
      geometry.dispose()
      material.dispose()
    },
  }
}

// Travel maps use the same continuous contour for land, wet sand and waves.
export function shoreline(root: T.Group | T.Scene, kind: Kind, grass: string, snow = false) {
  const home = kind === 'home',
    garden = kind === 'garden'
  const top = home ? -0.22 : 0,
    sea = home ? -0.58 : -0.1
  const n = 192
  function point(a: number) {
    const x = cos(a),
      z = sin(a)
    if (kind !== 'garden' && kind !== 'home')
      return { x: (x + z) * Math.SQRT1_2, z: (z - x) * Math.SQRT1_2, r: coastRadius(kind, a) }
    const p = garden ? 4 : 2.7
    const w = garden ? 4.88 : 15.8 + Math.max(0, sin(a * 2) * Math.sign(x)) * 2.4
    const h = garden ? 4.84 : z > 0 ? 22.8 : 7.8
    const r =
      ((abs(x) / w) ** p + (abs(z) / h) ** p) ** (-1 / p) +
      0.17 * sin(5 * a + 1) +
      0.12 * cos(9 * a) +
      0.06 * sin(16 * a)
    return { x, z, r }
  }
  const pos: number[] = [],
    colors: number[] = [],
    indices: number[] = []
  function band(
    y: number,
    color: string | ((a: number) => string),
    offset: number,
    spread = 0,
    scale = 1,
  ) {
    const base = pos.length / 3
    for (let j = 0; j < n; j++) {
      const a = (j * PI * 2) / n,
        { x, z, r } = point(a)
      const d =
        r * scale + offset + (home || garden ? spread : spread * 0.38) * (sin(a * 12) + 0.48 * cos(a * 23))
      pos.push(x * d, y, z * d)
      const hex = typeof color === 'function' ? color(a) : color
      const c = new T.Color(hex).multiplyScalar(1 + 0.025 * sin(7 * a))
      colors.push(c.r, c.g, c.b)
      const i = base + j,
        k = base + ((j + 1) % n)
      if (base) indices.push(i - n, k, i, k, i - n, k - n)
    }
  }
  function surface(lit: boolean) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    const map = kind === 'home' || kind === 'garden' ? null : islandWash(kind, !lit, snow)
    if (map) geo.setAttribute('uv', new T.Float32BufferAttribute(shoreUV(pos), 2))
    geo.setIndex(indices.slice())
    geo.computeVertexNormals()
    const mesh = new T.Mesh(
      geo,
      lit
        ? new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, map })
        : new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false, map }),
    )
    mesh.receiveShadow = lit
    root.add(mesh)
    pos.length = colors.length = indices.length = 0
    return mesh
  }
  // Derive outer meadow tones directly from the active seasonal `grass` color so there is never a harsh ring seam in any season!
  const parkOuter = grass
  const parkDeep = '#' + new T.Color(grass).multiplyScalar(0.95).getHexString()
  // Continuous riverfront embankment in screen-aligned (u, v) space — zero diagonal polar V-seams!
  const riverEdge = (u: number) => {
    const base = -5.75 + 0.42 * cos(u * 0.14)
    const westCove = u < -8.2 ? Math.min(8.8, (-8.2 - u) * 2.15) : 0
    return base + westCove
  }
  // Busan 1-side ocean coastline: pure sweeping Gwangalli/Haeundae crescent on the north, wide sand + city south.
  const beachEdge = (u: number) => -5.85 + 0.55 * cos(u * 0.11)
  const isoPos = (u: number, v: number) => [(v + u) * Math.SQRT1_2, (v - u) * Math.SQRT1_2] as const
  const extraMeshes: T.Mesh[] = []

  if (kind === 'river' || kind === 'beach') {
    const segs = 128
    const uMin = -48,
      uMax = 48
    const addStrip = (
      y: number,
      v0Fn: (u: number) => number,
      v1Fn: (u: number) => number,
      c0Hex: string,
      c1Hex: string,
    ) => {
      const base = pos.length / 3
      const c0 = new T.Color(c0Hex),
        c1 = new T.Color(c1Hex)
      for (let i = 0; i <= segs; i++) {
        const u = uMin + ((uMax - uMin) * i) / segs
        const [x0, z0] = isoPos(u, v0Fn(u))
        const [x1, z1] = isoPos(u, v1Fn(u))
        pos.push(x0, y, z0, x1, y, z1)
        colors.push(c0.r, c0.g, c0.b, c1.r, c1.g, c1.b)
        if (i < segs) {
          const a = base + i * 2
          indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
        }
      }
    }
    if (kind === 'river') {
      const parkFar = grass
      addStrip(top, (u) => riverEdge(u) + 0.28, () => 14, grass, grass)
      addStrip(top, () => 14, () => 48, grass, parkFar)
      addStrip(top + 0.015, (u) => riverEdge(u) + 0.04, (u) => riverEdge(u) + 0.34, '#e6dccb', '#d5c9b6')
      addStrip(sea + 0.04, (u) => riverEdge(u) - 0.36, (u) => riverEdge(u) + 0.04, '#c7b8a2', '#b2a38d')
    } else {
      // Busan beach: wet sand slope -> broad sunlit dry sand -> wooden boardwalk promenade -> urban seaside road & city sidewalk!
      addStrip(sea + 0.03, (u) => beachEdge(u) - 0.48, (u) => beachEdge(u) + 0.12, '#d8a674', '#e5b884')
      addStrip(top, (u) => beachEdge(u) + 0.12, (u) => beachEdge(u) + 1.15, '#e8be8b', grass)
      addStrip(top, (u) => beachEdge(u) + 1.15, () => 9.5, grass, '#f9deb0')
      addStrip(top + 0.018, () => 9.5, () => 11.4, '#e7d6be', '#dfd0bc')
      addStrip(top + 0.01, () => 11.4, () => 14.2, '#cfd5db', '#c3cbd3')
      addStrip(top + 0.02, () => 14.2, () => 48, '#dde2e7', '#ced6df')
    }
  } else {
    band(top, grass, 0, 0, 0)
    band(top, grass, -0.08)
    band(top - 0.024, grass, 0)
    if (kind === 'park') {
      band(top - 0.028, parkOuter, 0.35, 0.08)
      band(top - 0.032, parkOuter, 3.2, 0.14)
      band(top - 0.04, parkDeep, 16, 0.2)
      band(top - 0.04, parkDeep, 70)
    } else {
      band(sea + 0.058, '#97b958', 0.078)
      band(sea + 0.053, '#ffe4ae', 0.096)
      band(sea + 0.039, '#ffe2aa', home ? 0.54 : 0.31, 0.067)
      band(sea + 0.015, '#efbe84', home ? 0.71 : 0.43, 0.085)
      band(sea - 0.08, '#ebba80', home ? 0.78 : 0.48, 0.085)
    }
  }
  const floor = surface(true)
  const lawnColor = floor.geometry.getAttribute('color')
  const originalLawn = home ? lawnColor.array.slice() : null
  let lastSeason: Season | undefined
  const shore = home ? 0.75 : 0.48
  const deep = kind === 'river' ? '#5788b6' : garden ? '#469fb3' : '#319dc9'

  if (kind === 'park') {
    // Organic layered woodland pond sitting cleanly above the park meadow beneath the west dock (no straight slice!).
    const [px, pz] = isoPos(-12.4, 1.55)
    const addPondRing = (rx: number, rz: number, y: number, color: string) => {
      const m = new T.Mesh(
        new T.CircleGeometry(1, 40),
        new T.MeshBasicMaterial({ color, toneMapped: false }),
      )
      m.rotation.set(-PI / 2, 0, PI / 4)
      m.position.set(px, y, pz)
      m.scale.set(rx, rz, 1)
      root.add(m)
      extraMeshes.push(m)
    }
    addPondRing(4.25, 3.35, top + 0.004, snow ? '#cad9e4' : '#b7c79a')
    addPondRing(3.95, 3.08, top + 0.007, snow ? '#a8d1df' : '#8fd8d4')
    addPondRing(3.4, 2.6, top + 0.01, snow ? '#8abed3' : '#6cc2cd')
    addPondRing(2.45, 1.85, top + 0.013, snow ? '#78adc6' : '#58aec2')
    band(sea - 0.8, parkDeep, 0, 0, 0)
    band(sea - 0.8, parkDeep, 1)
  } else if (kind === 'river' || kind === 'beach') {
    // Continuous horizontal water stretching across the full north horizon ONLY (no water on south/east).
    const segs = 128
    const uMin = -48,
      uMax = 48
    const edgeFn = kind === 'river' ? riverEdge : beachEdge
    const addWaterStrip = (
      v0Fn: (u: number) => number,
      v1Fn: (u: number) => number,
      c0Hex: string,
      c1Hex: string,
    ) => {
      const base = pos.length / 3
      const c0 = new T.Color(c0Hex),
        c1 = new T.Color(c1Hex)
      for (let i = 0; i <= segs; i++) {
        const u = uMin + ((uMax - uMin) * i) / segs
        const [x0, z0] = isoPos(u, v0Fn(u))
        const [x1, z1] = isoPos(u, v1Fn(u))
        pos.push(x0, sea, z0, x1, sea, z1)
        colors.push(c0.r, c0.g, c0.b, c1.r, c1.g, c1.b)
        if (i < segs) {
          const a = base + i * 2
          indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
        }
      }
    }
    if (kind === 'river') {
      // Option A (rolling horizon): Han River ends at the thin north embankment (-12.3..-11.5), opening immediately into wide sky behind the Seoul skyline!
      addWaterStrip((u) => edgeFn(u) - 0.65, (u) => edgeFn(u) + 0.2, '#b9e3dc', '#dff5ee')
      addWaterStrip((u) => edgeFn(u) - 2.6, (u) => edgeFn(u) - 0.65, '#83c3c9', '#b9e3dc')
      addWaterStrip(() => -11.5, (u) => edgeFn(u) - 2.6, deep, '#83c3c9')
      // Thin riverfront embankment strip only — behind it is open atmospheric sky (no tall brown ground wall!).
      addWaterStrip(() => -12.4, () => -11.5, '#7f93a0', '#8fa3ae')
      addWaterStrip(() => -52, () => -12.4, '#5a7ea6', '#89a8c8')
    } else {
      addWaterStrip((u) => edgeFn(u) - 0.85, (u) => edgeFn(u) + 0.18, '#a0efdb', '#f5fff4')
      addWaterStrip((u) => edgeFn(u) - 2.4, (u) => edgeFn(u) - 0.85, '#66d6d5', '#a0efdb')
      addWaterStrip(() => -14, (u) => edgeFn(u) - 2.4, deep, '#66d6d5')
      addWaterStrip(() => -56, () => -14, '#298fb9', deep)
    }
  } else {
    band(sea, '#ffffee', 0, 0, 0)
    band(sea, '#f5fff4', shore + 0.1, 0.09)
    band(sea, '#a0efdb', shore + 0.14, 0.09)
    band(sea, '#9bead7', shore + 0.43, 0.16)
    band(sea, '#78ded3', shore + 0.49, 0.16)
    band(sea, '#5ed0d4', shore + 1.52, 0.24)
    band(sea, '#4dbed2', shore + 1.6, 0.24)
    band(sea, deep, 12, 0.29)
    band(sea, deep, 70)
  }
  const ocean = surface(false)
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  const surf = kind === 'beach' ? beachLinearSurf(root, sea, -36, 36, beachEdge, isoPos) : null
  let seed = 809
  function rand() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const dummy = new T.Object3D()
  const glints = new T.InstancedMesh(
    new T.SphereGeometry(1, 8, 5),
    new T.MeshBasicMaterial({ transparent: true, opacity: 0.6, toneMapped: false }),
    kind === 'park' || kind === 'river' || kind === 'beach' ? 0 : 520,
  )
  for (let i = 0; i < glints.count; i++) {
    if (kind === 'river' || kind === 'beach') {
      const edgeFn = kind === 'river' ? riverEdge : beachEdge
      const u = (rand() - 0.5) * 44
      const v = edgeFn(u) - 0.85 - rand() * 14
      const [gx, gz] = isoPos(u, v)
      dummy.position.set(gx, sea + 0.009, gz)
    } else {
      const a = rand() * 2 * PI,
        { x, z, r } = point(a),
        d = r + shore + rand() * 11
      dummy.position.set(x * d, sea + 0.009, z * d)
    }
    dummy.rotation.y = home ? 0 : -PI / 4
    dummy.scale.set(0.034 + rand() ** 3 * 0.31, 0.007, 0.012 + 0.032 * rand())
    dummy.updateMatrix()
    glints.setMatrixAt(i, dummy.matrix)
  }
  root.add(glints)
  return {
    lawn(season: Season) {
      if (!originalLawn || lastSeason === season) return
      lastSeason = season
      const tint = new T.Color(season === '겨울' ? '#e2f0fa' : '#d8aa6b')
      const mix = season === '겨울' ? 0.9 : season === '가을' ? 0.64 : 0
      for (let i = 0; i < lawnColor.count; i++) {
        const c = new T.Color().fromArray(originalLawn, 3 * i)
        if (c.g > c.r) c.lerp(tint, mix)
        lawnColor.setXYZ(i, c.r, c.g, c.b)
      }
      lawnColor.needsUpdate = true
    },
    edge(a: number, inset: number) {
      const { x, z, r } = point(a)
      return [x * (r - inset), z * (r - inset)] as const
    },
    animate(t: number, time: Period) {
      ocean.material.color.set(time === 'night' ? 0x8391c3 : time === 'dusk' ? 0xd98c92 : 0xffffff)
      surf?.update(t, time)
      if (reduced.matches) t = 0
      if (ocean.material.map) ocean.material.map.offset.x = 0.0028 * sin(t * 0.82)
      glints.position.x = 0.12 * sin(t * 0.84)
      glints.material.opacity = (time === 'night' ? 0.19 : 0.5) + 0.1 * sin(1.8 * t)
    },
    dispose() {
      floor.material.map?.dispose()
      ocean.material.map?.dispose()
      surf?.dispose()
      for (const m of extraMeshes) {
        ;(m.material as T.Material).dispose()
        m.geometry.dispose()
      }
      for (const m of [floor, ocean, glints]) {
        m.material.dispose()
        m.geometry.dispose()
      }
    },
  }
}

// Batch the exterior by shape, independent of the furniture pick list.
export function cottage(root: T.Scene, wash: T.Texture, skipRoof = false) {
  const grass = meadow()
  const coast = shoreline(root, 'home', '#b4d383')
  let seasonDecor!: T.InstancedMesh
  const parts = [
    new T.SphereGeometry(1, 12, 9),
    new RoundedBoxGeometry(1, 1, 1, 2, 0.14),
    new T.CylinderGeometry(0.9, 1, 1, 24),
    new T.SphereGeometry(1, 8, 6), // Outdoor flowers only
  ]
  const batches = parts.map(() => [] as [T.Matrix4, T.Color][])
  const o = new T.Object3D()
  function part(
    type: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number,
    tilt = 0,
    roll = 0,
  ) {
    if (skipRoof && y > 3.5 && z < -1.8) return
    o.position.set(x, y, z)
    o.scale.set(w, h, d)
    o.rotation.set(tilt, 0, roll)
    o.updateMatrix()
    batches[type].push([o.matrix.clone(), new T.Color(c)])
  }
  const cream = 0xffefd0,
    bark = 0x94543c,
    red = 0xe95948
  part(1, 0, 4.14, -3.5, 11.48, 0.33, 1.34, bark)
  part(1, 0, 4.17, -2.86, 11.48, 0.19, 0.17, cream)
  for (let j = 0; j < 4; j++)
    for (let i = -11; i <= 11; i++) {
      const x = i * 0.498 + (j % 2 && Math.abs(i) < 11 ? 0.113 : 0)
      part(
        0,
        x,
        4.29 + j * 0.205,
        -2.98 - j * 0.37,
        0.304,
        0.187,
        0.392,
        [0xba6551, 0xda7959, 0xeb946b, 0xcb7058][(i * i + 12 + j * 7 + i * j) % 4],
        0.48,
      )
      if (!j) part(0, x, 4.24, -2.72, 0.252, 0.185, 0.18, 0xde9053)
    }
  part(1, 0, 4.57, -3.59, 11.55, 0.19, 1.81, 0xb64039, 0.48)
  part(1, 0, 5.02, -4.27, 11.64, 0.31, 0.34, 0xb64039)
  for (const s of [-1, 1]) {
    part(1, 0.87 * s, 5.06, -3.31, 2.34, 0.21, 1.1, bark, 0, -s * 0.54)
    part(1, 0.87 * s, 5.15, -3.22, 2.37, 0.16, 1.13, cream, 0, -s * 0.54)
    part(1, 0.87 * s, 5.28, -3.22, 2.42, 0.2, 1.21, 0xd6864b, 0, -s * 0.54)
    for (let i = 0; i < 12; i++) {
      const x = s * (5.71 + i * 0.178),
        z = 3.18 - 0.49 * (i % 5)
      for (let j = -1; j <= 1; j++)
        part(0, x + j * 0.069, -0.132, z, 0.048, 0.13 + 0.036 * cos(i), 0.04, 0x83bc51, 0, -j * 0.58)
    }
  }
  // Cedar brackets, scalloped fascia and a pair of round attic windows.
  for (let i = -11; i <= 11; i++) {
    part(0, i * 0.498, 4.07, -2.765, 0.245, 0.128, 0.092, cream)
    if (Math.abs(i) > 3) part(0, i * 0.498, 4.315, -2.582, 0.055, 0.048, 0.025, 0xffb06e)
  }
  for (let i = -14; i <= 14; i++)
    part(2, i * 0.39, 5.14, -4.25, 0.185, 0.405, 0.185, i % 2 ? 0xb46240 : 0xcd7746, 0, Math.PI / 2)
  for (const s of [-1, 1]) {
    const x = s * 2.98
    part(0, x, 4.99, -3.18, 0.708, 0.708, 0.38, bark, -0.54)
    part(0, x, 5.02, -3.045, 0.628, 0.628, 0.34, cream, -0.54)
    part(0, x, 5.045, -2.95, 0.54, 0.54, 0.33, 0xcd7049, -0.54)
    part(1, x, 4.48, -2.61, 1.55, 0.155, 0.42, cream)
    // Low flower ledges leave the lit round windows clear.
    part(1, x, 4.47, -2.39, 1.31, 0.17, 0.19, 0x598475)
    for (let j = -3; j <= 3; j++) {
      const px = x + j * 0.17,
        y = 4.58 + 0.042 * cos(j * 3)
      part(0, px, y, -2.34, 0.122, 0.105, 0.089, j % 2 ? 0x739554 : 0x96bb66)
      if (j % 2) {
        for (let k = 0; k < 5; k++)
          part(
            3,
            px + 0.054 * cos(k * 1.257),
            y + 0.06 + 0.06 * sin(k * 1.257),
            -2.245,
            0.045,
            0.045,
            0.036,
            Math.abs(j) === 1 ? cream : 0xff9377,
          )
        part(3, px, y + 0.06, -2.208, 0.035, 0.035, 0.025, 0xffbe51)
      }
    }
    for (let j = 0; j < 9; j++) {
      const px = s * (0.13 + 0.218 * j),
        y = 5.76 - 0.131 * j
      part(1, px, y, -3.185, 0.32, 0.151, 1.27, j % 2 ? 0xc86646 : 0xde8153, 0, -s * 0.54)
      part(0, px, y - 0.12, -2.534, 0.056, 0.056, 0.035, cream)
    }
    for (let j = 0; j < 13; j++) {
      const px = s * (5.18 - 0.108 * j),
        y = 4.59 - 0.12 * sin(j * 0.46)
      part(0, px, y, -2.58, 0.099, 0.154, 0.064, j % 2 ? 0x648849 : 0x85a859, 0, s * (j % 2 ? 0.72 : -0.62))
      if (j % 4 === 0) part(0, px, y - 0.08, -2.51, 0.072, 0.078, 0.055, 0xffcc79)
    }
    for (const u of [-1, 1]) {
      part(1, x + u * 0.52, 4.32, -2.69, 0.14, 0.32, 0.23, bark)
    }
    part(1, s * 5.22, 3.66, -3.03, 0.18, 0.86, 0.2, 0xbf754c, 0.66)
    const post = s * 5.21
    part(1, post, 0.64, 3.36, 0.4, 1.36, 0.4, bark)
    part(1, post, 1.3, 3.36, 0.5, 0.18, 0.5, cream)
    part(1, post, 0.34, 3.36, 0.46, 0.16, 0.46, cream)
    // Window boxes on the outside of the cutaway, clear of the walking grid.
    for (const z of [-1.9, 0.48, 2.3]) {
      part(1, s * 5.46, 0.71, z, 0.51, 0.48, 1.55, 0xaf6544)
      part(1, s * 5.46, 0.97, z, 0.59, 0.11, 1.62, cream)
      for (let j = -2; j <= 2; j++) {
        const a = s * (5.46 + 0.09 * cos(j * 3)),
          b = z + 0.29 * j
        part(0, a, 1.09, b, 0.22, 0.23, 0.22, j % 2 ? 0x589361 : 0x7da459)
        for (let k = 0; k < 5; k++)
          part(
            0,
            a + 0.107 * cos(k * 1.257),
            1.285 + 0.055 * sin(k * 1.257),
            b + 0.095 * sin(k * 1.257),
            0.084,
            0.078,
            0.085,
            j % 2 ? 0xff9588 : cream,
          )
        part(0, a, 1.34, b + 0.03, 0.07, 0.075, 0.07, 0xffb733)
      }
    }
    for (let i = 0; i < 8; i++) {
      const x = s * (1.64 + i * 0.47)
      part(1, x, -0.21, 3.56, 0.435, 0.32, 0.14, i % 2 ? 0xba6850 : 0xe69467)
    }
    for (let i = 0; i < 3; i++) part(1, s * 1.24, -0.006 - 0.082 * i, 3.78 + i * 0.26, 0.12, 0.1, 0.25, cream)
  }
  part(1, -3.91, 5.12, -4, 0.77, 1.27, 0.74, bark)
  for (let j = 0; j < 3; j++) part(1, -3.91, 5 + j * 0.25, -4, 0.82, 0.218, 0.78, 0xbd5b41)
  part(1, -3.91, 5.73, -4, 0.99, 0.23, 0.94, cream)
  part(1, -3.91, 5.865, -4, 0.71, 0.05, 0.64, 0x633e39)
  for (let i = 0; i < 3; i++)
    part(1, -3.91 + (i % 2 ? -0.12 : 0.12), 5 + 0.25 * i, -3.595, 0.036, 0.205, 0.02, 0xf2ac80)
  // Round attic medallion with a heart inlay.
  for (const [r, z, c] of [
    [0.86, -3.19, bark],
    [0.76, -3, 0xffb64d],
    [0.63, -2.91, cream],
  ])
    part(0, 0, 4.825, z + 0.22, r * 0.81, r * 0.81, 0.21, c, -0.51)
  for (const s of [-1, 1]) part(0, 0.13 * s, 4.825, -2.45, 0.19, 0.36, 0.09, red, -0.51, -s * 0.67)
  for (let i = 0; i < 3; i++)
    part(1, 0, -0.045 - i * 0.082, 3.64 + i * 0.26, 2.54 + i * 0.23, 0.16, 0.35, 0xe89958)
  // Branching footpaths from the front gate, with the landing beyond the beach.
  for (let j = 0; j < 40; j++) {
    const z = 4.54 + j * 0.328
    part(0, 0.17 * sin(z * 1.5), -0.23, z, 1.02, 0.036, 0.96, 0xf8d79a)
    for (const s of [-1, 1]) {
      if (j < 18)
        part(0, s * j * 0.325, -0.233, 7 + j * 0.142 + 0.44 * sin(j * 0.35 + s), 0.55, 0.036, 0.73, 0xf8d79a)
      const x = s * (1.43 + 0.25 * sin(4 * j))
      if (j % 3 && z > 10 && z < 15.6) part(0, x, -0.18, z, 0.14, 0.077, 0.115, cream)
    }
  }
  for (let i = 0; i < 10; i++)
    part(1, 0, -0.17, 17.5 + i * 0.36, 2.34, 0.19, 0.35, i % 2 ? 0xce854c : 0xe49d60)
  // Tufts beside the two branches and the central walking trail.
  for (const side of [-1, 1])
    for (let j = 0; j < 23; j++) {
      const branch = j >= 15
      const x = side * (branch ? 1.5 + (j - 15) * 0.64 : 1.08 + 0.21 * sin(j * 4))
      const z = branch ? 6.28 + 0.39 * (j - 15) + 0.3 * cos(j) : 5.26 + j * 0.74 + 0.14 * cos(j)
      const start = batches[0].length
      for (const k of [-1, 0, 1])
        part(
          0,
          x + k * 0.083,
          -0.065,
          z + 0.04 * k,
          0.059,
          0.19 + 0.05 * cos(j + k),
          0.055,
          k === 0 ? 0x699c63 : 0x8cbb65,
          0,
          -k * 0.57,
        )
      if (j % 3 === 0) {
        for (let p = 0; p < 5; p++)
          part(
            3,
            x + 0.085 * cos(p * 1.257),
            0.18 + 0.085 * sin(p * 1.257),
            z,
            0.071,
            0.073,
            0.05,
            j % 2 ? cream : 0xffaaa4,
          )
        part(3, x, 0.18, z + 0.05, 0.069, 0.069, 0.053, 0xffb847)
      }
      grass.add(x, z, start, batches[0].length)
    }
  for (const [x, z] of orchard) {
    // Keep the foreground low so the far side of the path is visible.
    if (z >= 10) {
      for (let j = 0; j < 7; j++) {
        const a = j * 2.4,
          xx = x + 0.51 * cos(a),
          zz = z + 0.46 * sin(a)
        part(0, xx, -0.04, zz, 0.48, 0.42, 0.47, j % 2 ? 0x509b62 : 0x82bd58)
        for (let k = 0; k < 5; k++)
          part(
            3,
            xx + 0.116 * cos(k * 1.257),
            0.37 + 0.098 * sin(k * 1.257),
            zz + 0.18,
            0.092,
            0.095,
            0.09,
            j % 2 ? 0xff9daa : cream,
          )
        part(3, xx, 0.37, zz + 0.26, 0.075, 0.079, 0.074, 0xffb844)
      }
      continue
    }
    part(1, x, 0.68, z, 0.52, 1.95, 0.52, bark)
    for (let j = 0; j < 8; j++) {
      const a = j * 2.4
      part(0, x + 0.67 * cos(a), 1.47 + j * 0.167, z + 0.67 * sin(a), 1.04, 1, 1, j < 4 ? 0x4e9f62 : 0x86c952)
      part(
        0,
        x + 1.57 * cos(a),
        1.63 + j * 0.137,
        z + 1.57 * sin(a),
        0.194,
        0.21,
        0.194,
        x < 0 ? 0xff9a36 : red,
      )
    }
    part(0, x, 2.98, z, 1.06, 0.94, 1.05, 0xa3d555)
  }
  // Blossom arch, petals and twin lanterns.
  for (const s of [-1, 1]) {
    part(1, -6 + s * 1.06, 0.93, 8.48, 0.17, 2.36, 0.2, cream)
    for (let i = 0; i < 10; i++) {
      const a = i * 0.17
      part(0, -6 + s * 1.08 * cos(a), 2 + sin(a), 8.48, 0.27, 0.27, 0.25, i % 3 === 0 ? cream : 0x629476)
    }
    for (let i = 0; i < 24; i++) {
      const x = -6 + s * (1.05 + 0.27 * sin(5 * i)),
        z = 8.26 + 0.135 * i
      part(0, x, -0.09, z, 0.245, 0.23, 0.25, 0x6caf5b)
      part(3, x, 0.12, z, 0.126, 0.12, 0.134, [0xff85aa, cream, 0xffbd34][i % 3])
    }
    part(1, s * 1.26, 0.51, 17.5, 0.12, 1.55, 0.12, bark)
    part(1, s * 1.26, 1.31, 17.5, 0.4, 0.54, 0.4, 0xffec9d)
    part(1, s * 1.26, 1.62, 17.5, 0.55, 0.16, 0.55, red)
  }
  // Picnic blanket and wicker hamper.
  for (let i = -4; i <= 4; i++)
    for (let j = -3; j <= 3; j++)
      part(
        1,
        5.5 + i * 0.33,
        -0.191,
        10 + j * 0.33,
        0.34,
        0.042,
        0.34,
        [cream, 0xffb2a3, red][Math.abs(i % 2) + Math.abs(j % 2)],
      )
  part(1, 6.98, 0.12, 9.32, 0.88, 0.54, 0.62, 0xc48244)
  for (let j = 0; j < 12; j++)
    part(0, 6.98 + 0.33 * cos(j * 0.28), 0.4 + 0.48 * sin(j * 0.28), 9.32, 0.075, 0.105, 0.075, bark)
  for (let j = 0; j < 3; j++) part(0, 6.74 + j * 0.225, 0.4, 9.32, 0.15, 0.15, 0.15, j % 2 ? red : 0xffc338)
  for (let i = 0; i < 5; i++) {
    const radius = 0.88 * 0.9 ** i
    part(2, 2.45, i * 0.53 + 0.05, 16.5, radius, 0.54, radius, i % 2 ? cream : red)
  }
  part(2, 2.45, 2.44, 16.5, 0.78, 0.14, 0.78, bark)
  part(2, 2.45, 2.89, 16.5, 0.47, 0.84, 0.47, 0xffed92)
  for (let j = 0; j < 8; j++) {
    const a = (j * PI) / 4
    part(1, 2.45 + 0.47 * sin(a), 2.89, 16.5 + 0.47 * cos(a), 0.06, 0.8, 0.06, bark)
  }
  part(0, 2.45, 3.29, 16.5, 0.73, 0.33, 0.73, red)
  part(0, 2.45, 3.66, 16.5, 0.11, 0.14, 0.11, 0xffc039)
  part(1, 2.45, 0.27, 17.3, 0.49, 0.94, 0.12, bark)
  part(0, 2.45, 1.65, 17.13, 0.18, 0.18, 0.08, 0x4f737a)
  for (let i = 0; i < 240; i++) {
    const x = 14.6 * sin(i * 42.5),
      z = 6.3 + ((i * 1.74) % 13.2)
    if (Math.abs(x) < 1.47 || Math.abs(z - 9) < 1.95 || Math.hypot(x / 15.4, z / 22.0) > 0.99) continue
    for (const s of [-1, 1]) part(0, x + s * 0.06, -0.135, z, 0.048, 0.15, 0.044, 0x6eb258, 0, -s * 0.58)
    if (i % 2) part(0, x, 0.016, z, 0.09, 0.086, 0.086, i % 3 ? cream : 0xff91a0)
  }
  for (const s of [-1, 1]) {
    for (const z of [18, 19.25, 20.6]) {
      part(0, s * 0.94, -0.31, z, 0.115, 0.46, 0.115, bark)
      part(0, s * 0.94, 0.09, z, 0.14, 0.075, 0.14, cream)
    }
    for (let i = 0; i < 7; i++) part(1, s * (1.9 + i * 0.48), 0.036, 3.86, 0.33, 0.66, 0.14, cream)
    part(1, s * 3.34, 0.04, 3.79, 3.45, 0.17, 0.14, 0xe7af73)
    for (const [x, z, k] of [
      [6.26, -2.96, 1],
      [7.03, -0.26, 0.72],
      [6.03, 2.09, 0.56],
    ]) {
      part(1, s * x, 1 * k - 0.18, z, 0.55 * k, 2.36 * k, 0.52 * k, bark)
      for (let j = 0; j < 3; j++) {
        for (let i = 0; i < 6; i++) {
          const a = (i * PI) / 3 + j
          part(
            0,
            s * x + cos(a) * (0.72 - j * 0.19) * k,
            (1.72 + j * 0.74) * k,
            z + sin(a) * (0.72 - j * 0.19) * k,
            (1.01 - j * 0.124) * k,
            0.98 * k,
            (0.98 - j * 0.125) * k,
            [0x418d60, 0x65b55d, 0x9bd255][j],
          )
        }
      }
      for (let j = 0; j < 5; j++) {
        const dx = (j - 2) * 0.54
        part(
          0,
          s * x + dx * k,
          (1.95 + (j % 2) * 0.64) * k,
          z + (1.49 - 0.4 * abs(dx)) * k,
          0.21 * k,
          0.223 * k,
          0.21 * k,
          s < 0 ? 0xff9839 : red,
        )
        part(
          0,
          s * x + (dx + 0.08) * k,
          (2.18 + (j % 2) * 0.64) * k,
          z + (1.49 - 0.4 * abs(dx)) * k,
          0.15 * k,
          0.06 * k,
          0.092 * k,
          0x3e8750,
          0,
          0.45,
        )
      }
    }
    for (let i = 0; i < 25; i++) {
      const x = s * (1.68 + i * 0.203),
        z = 4.32 + 0.22 * sin(i * 1.78) - Math.max(0, i - 16) * 0.134
      const start = batches[0].length
      part(0, x, -0.08, z, 0.46, 0.29 + 0.16 * cos(i), 0.47, i % 3 ? 0x63b566 : 0x98cc52)
      for (let j = 0; j < 5; j++)
        part(
          3,
          x + 0.12 * cos(j * 1.257),
          0.23 + 0.113 * sin(j * 1.257) + 0.13 * cos(i),
          z + 0.27,
          0.098,
          0.098,
          0.08,
          [cream, 0xff87a2, 0xffc639][i % 3],
        )
      part(3, x, 0.23 + 0.13 * cos(i), z + 0.34, 0.08, 0.08, 0.08, 0xff9a32)
      grass.add(x, z, start, batches[0].length)
    }
  }
  let plants!: T.InstancedMesh
  // The movable letterbox is rendered with the other yard decorations.
  parts.forEach((geo, j) => {
    const batch = batches[j],
      mesh = new T.InstancedMesh(geo, new T.MeshStandardMaterial({ roughness: 1, map: wash }), batch.length)
    if (j === 3) seasonDecor = mesh
    if (j === 0) {
      plants = mesh
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    }
    batch.forEach(([m, c], i) => {
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, c)
    })
    mesh.castShadow = mesh.receiveShadow = true
    root.add(mesh)
  })
  // A single instanced layer follows the ridge and the two slopes of the dormer.
  const caps = new T.InstancedMesh(
    new T.SphereGeometry(1, 12, 7),
    new T.MeshStandardMaterial({ color: 0xfffaf4, roughness: 1 }),
    96,
  )
  let flakes = 0
  function cap(x: number, y: number, z: number, w: number, h: number, d: number, roll = 0) {
    o.position.set(x, y, z)
    o.rotation.set(0, 0, roll)
    o.scale.set(w, h, d)
    o.updateMatrix()
    caps.setMatrixAt(flakes++, o.matrix)
  }
  for (let i = -14; i <= 14; i++) {
    cap(i * 0.39, 5.28 + 0.032 * sin(i), -4.23, 0.34, 0.112 + 0.039 * cos(i * 2), 0.3)
    if (Math.abs(i) > 4) cap(i * 0.39, 4.5 + 0.025 * cos(i), -2.81, 0.33, 0.105 + 0.044 * sin(i * 4), 0.24)
    if (Math.abs(i) > 4 && i % 3 === 0) cap(i * 0.39, 4.82, -3.4, 0.49, 0.136, 0.29)
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 10; i++)
      cap(s * (0.04 + i * 0.187), 5.94 - i * 0.112, -2.86, 0.25, 0.138 + 0.035 * sin(i * 2), 0.32, -s * 0.54)
    cap(s * 2.98, 5.69, -3.12, 0.53, 0.123, 0.26)
  }
  caps.count = flakes
  caps.receiveShadow = true
  caps.raycast = () => {}
  root.add(caps)
  const smoke = Array.from({ length: 4 }, () => {
    const m = new T.Mesh(
      new T.SphereGeometry(1, 10, 7),
      new T.MeshBasicMaterial({ color: 0xfffcf1, transparent: true, depthWrite: false }),
    )
    root.add(m)
    return m
  })
  return (t: number, time: Period, season: Season, feet: Walker[], dt: number, enabled: boolean) => {
    grass.update(plants, batches[0], feet, dt, enabled)
    seasonDecor.visible = season === '봄' || season === '여름'
    caps.visible = !skipRoof && season === '겨울'
    coast.animate(t, time)
    coast.lawn(season)
    smoke.forEach((m, i) => {
      const f = (t * 0.24 + i / 4) % 1
      const sx = skipRoof ? 2.65 : -3.91
      const sy = skipRoof ? 6.08 : 5.84
      const sz = skipRoof ? -0.2 : -4
      m.position.set(sx - f * f * 1.15, sy + f * 1.65, sz)
      m.scale.setScalar(0.093 + f * 0.31)
      m.material.opacity = (1 - f) * 0.84
    })
  }
}
