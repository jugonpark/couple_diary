import * as T from 'three'

export type Walker = { x: number; z: number; dx: number; dz: number; speed: number }

export function footfalls(scene: T.Scene) {
  const feet = [0, 1].map(() => ({ x: 0, z: 0, dx: 0, dz: 0, speed: 0, ready: false, stride: 0, side: 1 }))
  const particles = Array.from({ length: 24 }, () => ({ age: 1, x: 0, y: 0, z: 0, vx: 0, vz: 0, r: 0 }))
  let next = 0
  const dust = new T.InstancedMesh(
    new T.SphereGeometry(1, 7, 5),
    new T.MeshBasicMaterial({
      color: 0xffebcb,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    }),
    particles.length,
  )
  dust.frustumCulled = false
  dust.instanceMatrix.setUsage(T.DynamicDrawUsage)
  dust.raycast = () => {}
  dust.count = 0
  scene.add(dust)
  const matrix = new T.Matrix4()
  function track(i: number, x: number, y: number, z: number, dt: number, walking: boolean) {
    const f = feet[i],
      dx = x - f.x,
      dz = z - f.z,
      d = Math.hypot(dx, dz)
    f.x = x
    f.z = z
    f.speed = 0
    if (!walking || !f.ready || d < 0.0001 || d > 0.65 || dt <= 0) {
      f.ready = true
      f.stride = 0
      return
    }
    f.dx = dx / d
    f.dz = dz / d
    f.speed = Math.min(1, d / dt / 3)
    f.stride += d
    if (f.stride < 0.58) return
    f.stride -= 0.58
    f.side *= -1
    const yard = z > 3.5
    for (let j = 0; j < (yard ? 3 : 2); j++) {
      const p = particles[next++ % particles.length]
      const offset = f.side * (0.14 + j * 0.046)
      p.x = x - 0.18 * f.dx + offset * f.dz
      p.z = z - 0.18 * f.dz - offset * f.dx
      p.y = y + 0.035
      p.age = 0
      p.r = (yard ? 0.122 : 0.078) * (1 - j * 0.21)
      p.vx = -f.dx * (0.14 + j * 0.1) + f.dz * offset
      p.vz = -f.dz * (0.14 + j * 0.1) - f.dx * offset
    }
  }
  function update(dt: number, enabled: boolean) {
    let count = 0
    for (const p of particles) {
      p.age = enabled ? p.age + dt / 0.48 : 1
      if (p.age >= 1) continue
      const u = p.age,
        r = p.r * (1 - u * u)
      matrix.makeScale(r, r * 0.76, r).setPosition(p.x + p.vx * u, p.y + u * 0.24, p.z + p.vz * u)
      dust.setMatrixAt(count++, matrix)
    }
    dust.count = count
    dust.visible = count > 0
    if (count) dust.instanceMatrix.needsUpdate = true
  }
  return { feet, track, update }
}

// Rotate each entire flower about its root. The immutable source matrices prevent drift.
export function meadow() {
  const stems: { x: number; z: number; start: number; end: number; angle: number; velocity: number }[] = []
  const rotation = new T.Matrix4(),
    pose = new T.Matrix4()
  return {
    add(x: number, z: number, start: number, end: number) {
      stems.push({ x, z, start, end, angle: 0, velocity: 0 })
    },
    update(
      mesh: T.InstancedMesh,
      base: [T.Matrix4, T.Color][],
      feet: Walker[],
      dt: number,
      enabled: boolean,
    ) {
      let dirty = false
      for (const s of stems) {
        let target = 0
        if (enabled)
          for (const f of feet) {
            if (!f.speed) continue
            const x = s.x - f.x,
              z = s.z - f.z
            const proximity = Math.max(0, 1 - (x * x + z * z) / 2.56)
            target += proximity * f.speed * (x * 0.83 + f.dx * 0.28)
          }
        if (!target && !s.angle && !s.velocity) continue
        const steps = Math.max(1, Math.ceil(dt * 90)),
          h = dt / steps
        for (let k = 0; k < steps; k++) {
          s.velocity += ((target - s.angle) * 160 - 11 * s.velocity) * h
          s.angle += s.velocity * h
        }
        if (!enabled || (!target && Math.abs(s.angle) + Math.abs(s.velocity) < 0.003))
          s.angle = s.velocity = 0
        const a = T.MathUtils.clamp(s.angle, -0.57, 0.57)
        rotation
          .makeRotationZ(-a)
          .setPosition(
            s.x * (1 - Math.cos(a)) + 0.2 * Math.sin(a),
            s.x * Math.sin(a) - 0.2 * (1 - Math.cos(a)),
            0,
          )
        for (let i = s.start; i < s.end; i++) mesh.setMatrixAt(i, pose.multiplyMatrices(rotation, base[i][0]))
        dirty = true
      }
      if (dirty) mesh.instanceMatrix.needsUpdate = true
    },
  }
}
