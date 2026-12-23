import * as T from 'three'
import { ground } from './scenery.ts'

const { sin, cos, PI } = Math
const loop = (n: number, length: number) => ((n % length) + length) % length

// The same gust reaches the trees and the two fabric panels at different times.
export function gust(time: number, offset: number) {
  const t = time - offset
  return 0.6 * sin(t * 1.43) + 0.25 * sin(t * 2.57 + 0.5) + 0.15 * sin(t * 0.61 - 1)
}

// Local x spans ridge to foot, z spans front to back. Anchor all four edges.
export function tentFabric(side: number) {
  const geometry = new T.BoxGeometry(1, 1, 1, 14, 1, 14)
  const pos = geometry.getAttribute('position') as T.BufferAttribute
  pos.setUsage(T.DynamicDrawUsage)
  const base = pos.array.slice()
  geometry.name = 'tent-panel'
  let flat = true
  const anchors = Array.from({ length: pos.count }, (_, i) => {
    const x = pos.getX(i),
      z = pos.getZ(i)
    // The two stitched seams divide the tension into three panels.
    const across = (z + 0.5) * 2.14
    const section =
      across < 0.23 ? across / 0.23 : across < 1.668 ? (across - 0.23) / 1.438 : (across - 1.668) / 0.472
    const weight = cos(x * PI) ** 2 * sin(section * PI) ** 2
    return { weight, lag: side * (0.43 + x * 0.5) + z * 0.45 }
  })
  return {
    geometry,
    update(t: number, strength: number) {
      if (!strength && flat) return
      flat = !strength
      for (let i = 0; i < pos.count; i++) {
        const { weight, lag } = anchors[i]
        pos.setY(
          i,
          base[i * 3 + 1] + strength * weight * (0.25 + 0.43 * gust(t, lag) + 0.105 * sin(4 * t - lag * 6)),
        )
      }
      pos.needsUpdate = true
      geometry.computeVertexNormals()
    },
  }
}

// Two parallel swims connected by semicircles. Heading is tangent even on the turns.
const length = 5.1,
  radius = 0.285
export const circuit = 2 * length + 2 * PI * radius
export function swim(distance: number) {
  const d = loop(distance, circuit),
    half = length / 2,
    centre = -8.17
  if (d < length) return { u: d - half, v: centre + radius, angle: 0 }
  if (d < circuit / 2) {
    const angle = (d - length) / radius
    return { u: half + radius * sin(angle), v: centre + radius * cos(angle), angle }
  }
  if (d < circuit / 2 + length) return { u: half - (d - circuit / 2), v: centre - radius, angle: PI }
  const angle = PI + (d - circuit / 2 - length) / radius
  return { u: -half + radius * sin(angle), v: centre + radius * cos(angle), angle }
}

export function duckWake(root: T.Group, ducks: T.Group[]) {
  const count = 4
  const rings = new T.InstancedMesh(
    new T.RingGeometry(0.865, 1, 22, 1, PI * 0.57, PI * 0.86),
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.235,
      depthWrite: false,
      toneMapped: false,
      blending: T.AdditiveBlending,
    }),
    count * ducks.length,
  )
  rings.name = 'duck-wake'
  rings.frustumCulled = false
  rings.instanceMatrix.setUsage(T.DynamicDrawUsage)
  root.add(rings)
  const stamp = new T.Object3D(),
    tint = new T.Color('#dcffff'),
    pigment = new T.Color()
  return {
    update(t: number, still: boolean) {
      rings.visible = !still
      ducks.forEach((duck, i) => {
        const d = 3.37 - 0.94 * i + t * 0.47
        const { u, v, angle } = swim(d)
        const [x, z] = ground(u, v)
        duck.position.set(x, 0.016 + 0.012 * sin(t * 4 + i), z)
        duck.rotation.set(0.045 * sin(3 * t + i), PI / 4 + angle, 0.055 * sin(4 * t + i), 'YXZ')
        if (still) return
        for (let j = 0; j < count; j++) {
          const age = loop(t * 0.54 + (j + i * 0.36) / count, 1)
          // Each ring stays where the tail passed and expands in place.
          const p = swim(d - 0.09 - (age * 0.47) / 0.54)
          const [rx, rz] = ground(p.u, p.v)
          stamp.position.set(rx, -0.084, rz)
          stamp.rotation.set(-PI / 2, 0, PI / 4 + p.angle)
          const size = 0.115 + 0.167 * age
          stamp.scale.set(size * 0.86, size, 1)
          stamp.updateMatrix()
          const index = i * count + j
          rings.setMatrixAt(index, stamp.matrix)
          rings.setColorAt(index, pigment.copy(tint).multiplyScalar(sin(PI * age) ** 2))
        }
      })
      rings.instanceMatrix.needsUpdate = true
      if (rings.instanceColor) rings.instanceColor.needsUpdate = true
    },
    dispose() {
      rings.material.dispose()
      rings.geometry.dispose()
    },
  }
}

export function butterflyFlight(
  t: number,
  index: number,
  flowers: T.Vector3[],
  body: T.Group,
  wings: T.Group[],
) {
  if (!flowers.length) return
  // Gentle, realistic butterfly flight speed visiting nearby flowers with soft lazy wingbeats and perching pauses.
  const n = flowers.length
  const clock = t / 9.2 + index * 3.7
  const step = Math.floor(clock)
  const start = flowers[(step + index * 4) % n]
  const end = flowers[(step + 1 + index * 4) % n]
  const phase = T.MathUtils.smoothstep(clock - step, 0.34, 1)
  const arc = sin(PI * phase)
  body.position.lerpVectors(start, end, phase)
  body.position.y += 0.14 + arc * (0.58 + 0.12 * sin(2.6 * t + index))
  body.position.x += 0.32 * arc * sin(1.5 * t + index * 1.9)
  body.position.z += 0.26 * arc * cos(1.2 * t + index * 1.3)
  const dx = end.x - start.x
  const dz = end.z - start.z
  const heading = Math.atan2(dx, dz)
  body.rotation.set(0.12 * arc, heading + 0.24 * sin(1.3 * t + index), 0.18 * arc * sin(t * 1.9), 'YXZ')
  const flap = 0.28 + 0.22 * arc + (0.12 + 0.38 * arc) * sin(13 * t + index)
  wings[0].rotation.y = flap
  wings[1].rotation.y = -flap
}
