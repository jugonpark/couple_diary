import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { backdrop, softLight } from './museumArt'
import { insects } from './insects'
import { byId } from './wildlife'
export type Exhibits = { extra: number; shells: string[]; fish: string[]; bugs: number[]; flowers: string[] }

export function gallery(scene: T.Scene, show: Exhibits, image: (id: string) => T.Texture) {
  const root = new T.Group()
  root.rotation.y = Math.PI / 4
  scene.add(root)
  const cube = new RoundedBoxGeometry(1, 1, 1, 2, 0.06),
    orb = new T.SphereGeometry(1, 12, 9)
  const matte = new T.MeshStandardMaterial({ roughness: 0.96 })
  const batches = [cube, orb].map(() => [] as { matrix: T.Matrix4; color: T.Color }[])
  const dummy = new T.Object3D()
  function shape(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number,
    round = false,
    angle = 0,
  ) {
    dummy.position.set(x, y, z)
    dummy.scale.set(w, h, d)
    dummy.rotation.z = angle
    dummy.updateMatrix()
    batches[+round].push({ matrix: dummy.matrix.clone(), color: new T.Color(c) })
  }
  const wood = 0x995e46,
    cream = 0xffe5b2,
    green = 0x387f69,
    brass = 0xe9ac52
  const extra = show.extra,
    span = 7 * extra,
    mid = span / 2
  shape(mid, -0.44, 0, 22 + span, 0.76, 9.6, wood)
  shape(mid, -0.16, 0, 21.96 + span, 0.22, 9.68, brass)
  for (let i = 0; i < 22 + span; i++)
    shape(i - 10.5, -0.068, 0, 0.994, 0.13, 9.52, i % 2 ? 0xf6c68f : 0xfad29b)
  shape(mid, 0.006, 1.56, 21 + span, 0.016, 2.5, cream)
  shape(mid, 0.018, 1.56, 21 + span, 0.016, 2.25, 0xbe645c)
  for (let i = -10; i <= 10 + span; i++)
    for (const z of [0.61, 2.51]) shape(i, 0.03, z, 0.28, 0.012, 0.095, cream)
  const glass = new T.MeshBasicMaterial({
    color: 0xacf5ff,
    transparent: true,
    opacity: 0.13,
    depthWrite: false,
  })
  const shine = new T.MeshBasicMaterial({ color: 0xffedab })
  function pane(x: number, y: number, z: number, w: number, h: number, d: number, mat = glass) {
    const o = new T.Mesh(cube, mat)
    o.position.set(x, y, z)
    o.scale.set(w, h, d)
    root.add(o)
  }
  const panel = new T.PlaneGeometry(1, 1)
  const murals: T.MeshBasicMaterial[] = []
  const feather = softLight()
  const lantern = new T.SpriteMaterial({
    map: feather,
    opacity: 0.68,
    color: 0xffce73,
    blending: T.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  })
  for (const x of [-7, 0, 7, 14, 21].slice(0, 3 + extra)) {
    const water = x === -7 || x === 14,
      night = x === 21
    shape(x, 2, -4.3, 7, 4.1, 0.28, night ? 0x272449 : x === 14 ? 0x224472 : water ? 0x266a84 : 0x8dcab4)
    const paint = new T.MeshBasicMaterial({ map: backdrop(x / 7 + 1), toneMapped: false })
    murals.push(paint)
    const wall = new T.Mesh(panel, paint)
    wall.position.set(x, 2.34, -4.12)
    wall.scale.set(6.9, 3.22, 1)
    root.add(wall)
    const trim = night ? 0x544776 : x === 14 ? 0x665588 : water ? 0x267382 : x === 7 ? 0xa45e48 : green
    for (const side of [-1, 1]) {
      for (let n = 0; n < 9; n++) {
        const u = x + side * (3.16 - n * 0.15),
          v = 3.91 - 0.47 * Math.sin(n * 0.39)
        shape(
          u,
          v,
          -1.17,
          0.113,
          0.214,
          0.087,
          night ? 0x46877c : n % 2 ? 0x549457 : 0x97bd61,
          true,
          side * (0.65 + n * 0.18),
        )
        if (n % 3 === 0) shape(u, v - 0.12, -1.24, 0.076, 0.086, 0.07, water ? 0xf5d68b : 0xffab99, true)
      }
    }
    shape(x, 0.34, -2.58, 6.85, 0.72, 3.65, wood)
    shape(x, 0.72, -2.58, 6.9, 0.13, 3.7, night ? 0x245549 : x === 14 ? brass : cream)
    shape(x, 4, -4.1, 7.1, 0.23, 0.4, green)
    for (const dx of [-3.26, 3.26]) {
      shape(x + dx, 2, -1, 0.21, 4, 0.25, trim)
      for (const y of [0.3, 3.78]) shape(x + dx, y, -1, 0.36, 0.33, 0.36, brass)
    }
    if (!water && !night)
      for (let j = -2; j <= 2; j++) shape(x + j * 1.3, 2.27, -4.1, 0.043, 3.33, 0.12, cream)
    shape(x, 3.92, -3.92, 6.9, 0.12, 0.25, green)
    for (let i = 0; i < 22; i++) {
      const a = (i * Math.PI) / 22
      shape(
        x + 3.23 * Math.cos(a),
        3.91 + 1.34 * Math.sin(a),
        -3,
        0.53,
        0.16,
        0.21,
        brass,
        false,
        Math.atan2(1.34 * Math.cos(a), -3.23 * Math.sin(a)),
      )
    }
    shape(x, 0.39, -0.733, 6.36, 0.42, 0.08, trim)
    for (let j = -4; j <= 4; j++) {
      shape(x + j * 0.71, 0.39, -0.672, 0.145, 0.145, 0.045, brass, false, Math.PI / 4)
      shape(x + j * 0.71, 0.39, -0.64, 0.073, 0.073, 0.03, cream, false, Math.PI / 4)
    }
    if (x === -7) shape(x, 0.8, -2.52, 6.55, 0.09, 3.22, 0x52b4bf)
    if (!night)
      for (const dx of [-2.88, 2.88]) {
        shape(x + dx, 3.85, -1.3, 0.05, 1, 0.05, wood)
        pane(x + dx, 3.35, -1.3, 0.44, 0.5, 0.44, shine)
        const aura = new T.Sprite(lantern)
        aura.position.set(x + dx, 3.35, -1.01)
        aura.scale.setScalar(1.48)
        root.add(aura)
        shape(x + dx, 3.08, -1.3, 0.37, 0.07, 0.37, brass)
        shape(x + dx, 3.63, -1.3, 0.52, 0.11, 0.5, brass)
      }
    for (let j = 0; j < 20; j++) {
      const u = x - 3 + j * 0.315,
        z = -2.1 + 0.55 * Math.cos(j * 1.8)
      shape(
        u,
        0.89,
        z,
        0.22 + 0.14 * Math.sin(j * 1.4),
        0.13 + 0.07 * Math.cos(j * 1.8),
        0.3,
        x === 14 ? 0x9275ac : night ? 0x21483b : water ? 0xe4bf8e : 0x80ad56,
        true,
      )
      for (const side of [-1, 1])
        shape(
          u + side * 0.14,
          1.14 + 0.17 * Math.sin(j),
          z,
          0.086,
          (water ? 0.23 : 0.42) + 0.2 * Math.cos(j * 2.1),
          0.14,
          night ? 0x285a50 : x === 14 ? (j % 2 ? 0xf88f86 : 0xa98fdc) : j % 2 ? green : 0x94ce68,
          true,
          -side * 0.46,
        )
    }
  }
  for (const x of [-10.45, -3.5, 3.5, 10.45, 17.45, 24.45].slice(0, 4 + extra)) {
    shape(x, 2.24, -2.64, 0.16, 4.6, 3.58, green)
    shape(x, 0.46, 4.2, 0.21, 0.9, 0.22, wood)
    shape(x, 0.98, 4.2, 0.19, 0.19, 0.19, brass, true)
  }
  for (let j = -10; j <= 10 + span; j++) shape(j, 0.39, 4.25, 0.085, 0.82, 0.085, wood)
  shape(mid, 0.82, 4.25, 21 + span, 0.11, 0.15, wood)
  pane(-7, 2.28, -2.5, 6.52, 3.05, 3.08)
  for (const x of [0, 7]) pane(x, 4, -2.6, 6.6, 0.06, 3.16)
  const sprites = new Map<string, T.SpriteMaterial>()
  const flowers = show.flowers.length
    ? show.flowers
    : ['sunflower', 'pink-rose', 'lavender', 'daisy', 'red-tulip', 'hydrangea']
  for (const room of [0, 7])
    for (let i = 0; i < Math.max(18, flowers.length); i++) {
      const id = flowers[i % flowers.length]
      if (!sprites.has(id))
        sprites.set(id, new T.SpriteMaterial({ map: image(id), alphaTest: 0.3, toneMapped: false }))
      const o = new T.Sprite(sprites.get(id))
      const y = 1.35 + (i % 3) * 0.47 + 0.22 * Math.sin(i)
      o.position.set(room - 2.75 + (i % 9) * 0.68, y, i < 9 ? -3.45 : i < 18 ? -1.85 : -2.65)
      o.scale.setScalar(room === 7 ? 1.05 : 0.58)
      root.add(o)
      shape(o.position.x, y / 2 + 0.4, o.position.z, 0.052, y - 0.75, 0.06, green)
    }
  const paints = new Map<number, T.MeshBasicMaterial>()
  function bead(g: T.Group, x: number, y: number, z: number, w: number, h: number, d: number, c: number) {
    if (!paints.has(c)) paints.set(c, new T.MeshBasicMaterial({ color: c }))
    const o = new T.Mesh(orb, paints.get(c))
    o.position.set(x, y, z)
    o.scale.set(w, h, d)
    g.add(o)
    return o
  }
  if (extra) {
    pane(14, 2.28, -2.5, 6.52, 3.05, 3.08)
    shape(14, 0.8, -2.52, 6.55, 0.09, 3.22, 0x375a94)
    for (let j = 0; j < 3; j++) shape(14, 3.72, -3.82, 0.16, 0.72, 0.16, brass, false, (j * Math.PI) / 3)
  }
  for (const center of [-7, 14]) {
    const shells = show.shells.filter((id) => (extra && byId.get(id)?.rare ? 14 : -7) === center)
    shells.forEach((id, i) => {
      const x = center + ((i + 1) / (shells.length + 1) - 0.5) * 6
      const find = byId.get(id)!
      if (find.site === 6 || find.stage !== 2) {
        const ink = find.stage === 0 ? 0x98704c : 0x6699ad
        shape(x, 0.98, -1.14, 0.19, 0.13, 0.11, find.site === 6 ? 0xffeed4 : ink, true, 0.24)
        shape(x, 1.1, -1.14, 0.13, 0.055, 0.09, find.rare ? 0xffc344 : ink, true, -0.22)
        return
      }
      for (let k = -2; k <= 2; k++)
        shape(
          x + k * 0.064,
          1.02 - Math.abs(k) * 0.025,
          -1.14,
          0.068,
          0.22,
          0.085,
          k % 2 ? 0xffe4bd : byId.get(id)!.tint,
          true,
          -k * 0.34,
        )
    })
  }
  const glow = new T.SpriteMaterial({
    map: feather,
    color: 0xefff54,
    blending: T.AdditiveBlending,
    toneMapped: false,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  })
  const lights = Array.from({ length: extra >= 2 ? 24 : 0 }, (_, i) => {
    const g = new T.Group()
    root.add(g)
    const halo = new T.Sprite(glow)
    g.add(halo)
    bead(g, 0, 0, 0, 0.051, 0.067, 0.051, 0xfffc88)
    for (const side of [-1, 1]) bead(g, side * 0.04, 0.055, 0, 0.032, 0.065, 0.024, 0x8caab4)
    return (t: number) => {
      const a = t * 0.68 + i * 2.4
      g.position.set(
        21 + 2.76 * Math.sin(a),
        2.33 + 1.06 * Math.cos(a * 1.47 + i),
        -2.45 + 1.12 * Math.sin(a * 1.2),
      )
      halo.scale.setScalar(0.73 + 0.41 * Math.sin(3 * a))
    }
  })
  if (extra >= 2) {
    for (const x of [18.46, 23.35]) {
      shape(x, 1.58, -3.45, 0.19, 1.72, 0.22, wood)
      for (let i = -1; i <= 1; i++)
        shape(x + i * 0.36, 2.22 - 0.28 * Math.abs(i), -3.45, 0.53, 0.64, 0.51, 0x215953, true)
    }
  }
  const school = show.fish.map((id, i) => {
    const s = byId.get(id)!,
      g = new T.Group()
    root.add(g)
    const slim = ['미꾸라지', '날치', '빙어', '황어', '은어', '송사리', '강준치'].includes(s.name)
    const size = s.legendary ? 1.45 : slim ? 0.78 : 1
    g.scale.setScalar(size)
    bead(g, 0, 0, 0, 0.39, slim ? 0.105 : 0.205, 0.14, s.tint)
    for (const side of [-1, 1]) bead(g, 0, slim ? -0.06 : -0.109, side * 0.065, 0.28, 0.058, 0.084, 0xffebbf)
    bead(g, 0.235, 0.04, 0.115, 0.042, 0.042, 0.034, 0x342635)
    bead(g, 0.235, 0.04, -0.115, 0.042, 0.042, 0.034, 0x342635)
    const tail = new T.Group()
    tail.position.x = -0.32
    g.add(tail)
    for (const side of [-1, 1]) {
      bead(tail, -0.11, 0.065 * side, 0, 0.155, 0.065, 0.043, s.legendary ? brass : s.tint).rotation.z =
        -side * 0.65
      bead(g, 0.015, -0.036, 0.138 * side, 0.108, 0.054, 0.022, s.legendary ? brass : 0xffd8a4).rotation.z =
        0.42
      bead(g, 0.246, 0.054, 0.15 * side, 0.014, 0.014, 0.009, 0xfff8dc)
    }
    bead(g, -0.04, slim ? 0.09 : 0.17, 0, 0.15, 0.085, 0.042, s.tint)
    return (t: number) => {
      const v = t * (0.48 + (i % 4) * 0.065) + i * 2.39
      g.position.set(
        (extra && s.rare ? 14 : -7) + 2.36 * Math.sin(v),
        2.36 + 0.68 * Math.sin(v * 0.71 + i * 1.7),
        -2.5 + 0.89 * Math.cos(v + i),
      )
      g.rotation.y = Math.atan2(0.89 * Math.sin(v + i), 2.36 * Math.cos(v))
      tail.rotation.y = 0.65 * Math.sin(t * 9 + i)
    }
  })
  const swarm = show.bugs.map((i) => {
    const g = new T.Group(),
      bug = insects[i],
      fly = i === 1 || i === 4
    root.add(g)
    bead(
      g,
      0,
      0,
      0,
      0.037,
      fly ? 0.34 : 0.18,
      0.045,
      fly ? Number.parseInt(bug.color.slice(1), 16) : 0x493535,
    )
    g.scale.setScalar(fly ? 1.08 : 1.25)
    const wings = [-1, 1].map((side) => {
      const wing = new T.Group()
      g.add(wing)
      for (const y of [-1, 1]) {
        const w = fly ? 0.24 : y < 0 ? 0.135 : 0.18
        bead(
          wing,
          side * w,
          y * 0.095,
          0,
          w,
          fly ? 0.053 : 0.145,
          0.03,
          fly ? 0xd7efff : parseInt(bug.color.slice(1), 16),
        )
        if (!fly)
          bead(wing, side * w * 1.36, y * 0.108, 0.03, 0.045, 0.045, 0.015, i === 0 ? 0x673928 : 0xffebad)
      }
      return wing
    })
    return (t: number) => {
      const v = t * 0.87 + i * 2.24
      g.position.set(2.55 * Math.sin(v), 2.4 + 0.81 * Math.sin(v * 1.59 + i), -1.94 + 0.7 * Math.cos(v))
      g.rotation.z = 0.45 * Math.cos(v)
      wings[0].rotation.y = Math.sin(t * (fly ? 21 : 10)) * 0.94
      wings[1].rotation.y = -wings[0].rotation.y
    }
  })
  const bubbles = Array.from({ length: extra ? 36 : 18 }, (_, i) =>
    bead(root, (i >= 18 ? 11.1 : -9.9) + (i % 3) * 2.84, 0, -1.5, 0.045, 0.048, 0.045, 0xd6fbff),
  )
  const meshes = batches.map((batch, i) => {
    const mesh = new T.InstancedMesh(i ? orb : cube, matte, batch.length)
    batch.forEach(({ matrix, color }, n) => {
      mesh.setMatrixAt(n, matrix)
      mesh.setColorAt(n, color)
    })
    root.add(mesh)
    return mesh
  })
  return {
    extra,
    tick(t: number) {
      lights.forEach((fn) => fn(t))
      school.forEach((fn) => fn(t))
      swarm.forEach((fn) => fn(t))
      bubbles.forEach((o, i) => {
        o.position.y = 0.97 + ((i * 0.71 + t * 0.67) % 2.76)
        o.position.z = -1.6 + 0.2 * Math.sin(t + i)
      })
    },
    dispose() {
      root.removeFromParent()
      meshes.forEach((m) => m.dispose())
      panel.dispose()
      for (const m of murals) {
        m.map?.dispose()
        m.dispose()
      }
      feather.dispose()
      lantern.dispose()
      cube.dispose()
      orb.dispose()
      for (const m of [glow, glass, matte, shine, ...paints.values(), ...sprites.values()]) m.dispose()
    },
  }
}
