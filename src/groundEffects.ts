import * as T from 'three'

// Small pads, facing local -Z. All four pads share one draw call for both players.
function paw() {
  const pads = [
    [0, -0.039, 0.091, 0.074],
    [-0.083, 0.054, 0.032, 0.039],
    [0, 0.082, 0.035, 0.044],
    [0.083, 0.054, 0.032, 0.039],
  ]
  return new T.ShapeGeometry(
    pads.map(([x, y, w, h]) => {
      const shape = new T.Shape()
      shape.absellipse(x, y, w, h, 0, Math.PI * 2, false, 0)
      return shape
    }),
    6,
  ).rotateX(-Math.PI / 2)
}

function batch(geometry: T.BufferGeometry, count: number, blending: T.Blending) {
  const mesh = new T.InstancedMesh(
    geometry,
    new T.MeshBasicMaterial({
      blending,
      premultipliedAlpha: blending === T.MultiplyBlending,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
    count,
  )
  mesh.frustumCulled = false
  mesh.raycast = () => {}
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.count = 0
  return mesh
}

export function groundEffects(land: T.Group, surface: 'sand' | 'snow' | 'grass', capacity: number) {
  const rings = batch(new T.RingGeometry(0.8, 1, 20).rotateX(-Math.PI / 2), capacity, T.AdditiveBlending)
  const marks = surface === 'grass' ? null : batch(paw(), 64, T.MultiplyBlending)
  rings.name = 'rain-impacts'
  if (marks) marks.name = 'paw-tracks'
  land.add(rings)
  if (marks) land.add(marks)
  const ink = new T.Color(surface === 'snow' ? 0xacc8e1 : 0xe3b68e)
  const color = new T.Color()
  const matrix = new T.Matrix4()
  const walkers = [0, 1].map(() => ({ distance: 0, side: 1 }))
  const prints: { at: number; pose: T.Matrix4 }[] = []
  let time = 0
  function begin(t: number, still: boolean, raining: boolean) {
    time = t
    rings.count = 0
    if (!marks) return
    if (still) {
      prints.length = 0
      for (const walker of walkers) walker.distance = 0
    }
    const lifetime = raining ? 1.6 : 5
    while (prints.length && time - prints[0].at >= lifetime) prints.shift()
    marks.count = prints.length
    prints.forEach(({ at, pose }, i) => {
      marks.setMatrixAt(i, pose)
      marks.setColorAt(
        i,
        color.copy(ink).lerp(white, T.MathUtils.smoothstep((time - at) / lifetime, 0.25, 1)),
      )
    })
  }
  const white = new T.Color(0xffffff)
  function step(i: number, x: number, z: number, dx: number, dz: number) {
    if (!marks) return
    const walker = walkers[i]
    const distance = Math.hypot(dx, dz)
    if (distance > 0.7 || distance < 0.0001) return
    walker.distance += distance
    if (walker.distance < 0.4) return
    walker.distance %= 0.4
    walker.side *= -1
    const offset = 0.115 * walker.side
    stamp(x + (offset * dz - 0.14 * dx) / distance, z - (offset * dx + 0.14 * dz) / distance, dx, dz)
  }
  function stamp(x: number, z: number, dx: number, dz: number) {
    if (!marks) return
    const pose = new T.Matrix4()
      .makeRotationY(Math.atan2(-dx, -dz))
      .setPosition(x, 0.006, z)
    if (prints.length === 64) prints.shift()
    prints.push({ at: time, pose })
    const index = prints.length - 1
    marks.setMatrixAt(index, pose)
    marks.setColorAt(index, ink)
    marks.count = prints.length
    marks.instanceMatrix.needsUpdate = true
    marks.instanceColor!.needsUpdate = true
  }
  // Age is measured from the instant the corresponding rain streak wrapped to the sky.
  function impact(x: number, z: number, age: number) {
    const f = age / 0.32
    if (f >= 1) return
    const r = 0.033 + 0.145 * f
    rings.setMatrixAt(rings.count, matrix.makeScale(r, 1, r).setPosition(x, 0.009, z))
    rings.setColorAt(rings.count++, color.setRGB(0.31, 0.43, 0.52).multiplyScalar((1 - f) ** 2))
  }
  function flush() {
    for (const mesh of [rings, marks]) {
      if (!mesh?.count) continue
      mesh.instanceMatrix.needsUpdate = true
      mesh.instanceColor!.needsUpdate = true
    }
  }
  function dispose() {
    for (const mesh of [rings, marks]) {
      if (!mesh) continue
      land.remove(mesh)
      mesh.geometry.dispose()
      mesh.material.dispose()
      mesh.dispose()
    }
  }
  return { begin, step, stamp, impact, flush, dispose }
}
