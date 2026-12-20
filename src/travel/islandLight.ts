import * as T from 'three'
import { texture } from '../characters/actors'
import { ground } from './scenery'
import type { Period } from '../day'
import type { Weather } from './weather'

function leafWash(palm: boolean) {
  return texture(192, (c) => {
    c.translate(100, 100)
    c.filter = 'blur(3px)'
    c.fillStyle = '#473952'
    for (let i = 0; i < (palm ? 9 : 40); i++) {
      c.rotate(2.4)
      c.beginPath()
      c.ellipse(
        palm ? 43 : Math.sqrt(i / 40) * 72,
        0,
        palm ? 46 : 20,
        palm ? 9 : 14,
        0.14 * Math.sin(i),
        0,
        Math.PI * 2,
      )
      c.fill()
    }
    if (!palm) {
      c.globalCompositeOperation = 'destination-out'
      for (let i = 0; i < 65; i++) {
        c.rotate(2.4)
        c.beginPath()
        c.ellipse(Math.sqrt(i / 65) * 85, 0, 7, 4, 0.35 * i, 0, Math.PI * 2)
        c.fill()
      }
    }
  })
}

// Screen-aligned colour washes sit above the water but below the surf and bridge glints.
function skyWash(night: boolean) {
  return texture(512, (c) => {
    const g = c.createRadialGradient(100, 100, 0, 100, 100, 99)
    g.addColorStop(0, night ? '#e3deff' : '#ffdf87')
    g.addColorStop(0.24, night ? '#a9bcfdb5' : '#ffab71db')
    g.addColorStop(0.59, night ? '#926dc964' : '#f079966f')
    g.addColorStop(1, '#cf82bd00')
    c.fillStyle = g
    c.fillRect(0, 0, 200, 200)
    for (let i = 0; i < 105; i++) {
      const v = i / 105
      const x = 100 + Math.sin(i * 34.2) * (7 + 17 * v)
      c.fillStyle = night ? '#e7f4ff' : '#fff4bc'
      c.globalAlpha = Math.sin(Math.PI * v) * (0.57 + 0.4 * Math.sin(i * 5))
      c.beginPath()
      c.ellipse(x, 16 + v * 168, 2 + 6 * Math.cos(i * 3.7) ** 2, 0.24 + 0.31 * v, 0, 0, Math.PI * 2)
      c.fill()
    }
  })
}

export function islandLight(land: T.Group, trees: { pivot: T.Group; palm: boolean }[], stage: number) {
  const plane = new T.PlaneGeometry(1, 1)
  const shade = new T.MeshBasicMaterial({
    map: leafWash(stage === 2),
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  })
  const leaves = trees.map(({ pivot, palm }) => {
    const mesh = new T.Mesh(plane, shade)
    mesh.name = 'leaf-shadow'
    const size = palm ? 3.6 : pivot.position.y * 2.7
    mesh.scale.set(size, size * 0.94, 1)
    mesh.rotation.x = -Math.PI / 2
    land.add(mesh)
    return { pivot, mesh }
  })
  const dusk = skyWash(false),
    moon = skyWash(true)
  const wash = new T.Mesh(
    plane,
    new T.MeshBasicMaterial({ map: dusk, transparent: true, depthWrite: false, toneMapped: false }),
  )
  wash.name = 'sky-reflection'
  wash.rotation.set(-Math.PI / 2, 0, Math.PI / 4)
  wash.scale.set(24, 13, 1)
  wash.renderOrder = -1
  land.add(wash)
  const sparkle = texture(96, (c) => {
    const g = c.createRadialGradient(100, 100, 0, 100, 100, 98)
    g.addColorStop(0, '#fffeed')
    g.addColorStop(0.35, '#fff5ce5c')
    g.addColorStop(1, '#ffe2b900')
    c.fillStyle = g
    c.fillRect(0, 0, 200, 200)
    c.translate(100, 100)
    c.fillStyle = '#fffada'
    c.beginPath()
    c.moveTo(0, -78)
    for (let i = 0; i < 4; i++) {
      c.quadraticCurveTo(6, -6, 78, 0)
      c.rotate(Math.PI / 2)
    }
    c.fill()
  })
  const stars = new T.InstancedMesh(
    plane,
    new T.MeshBasicMaterial({
      map: sparkle,
      opacity: 0.66,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
    44,
  )
  stars.name = 'star-glints'
  stars.frustumCulled = false
  stars.instanceMatrix.setUsage(T.DynamicDrawUsage)
  land.add(stars)
  const points = Array.from({ length: stars.count }, (_, i) =>
    ground(((i * 5.38) % 17) - 8.5, -8 - ((i * 3.67) % 6)),
  )
  const star = new T.Object3D()
  star.rotation.set(-Math.PI / 2, 0, Math.PI / 4)
  function update(t: number, period: Period, weather?: Weather) {
    const clear = !weather || weather === '맑음'
    const night = period === 'night'
    shade.opacity = clear ? 0.18 : 0.065
    for (const { mesh, pivot } of leaves) {
      mesh.visible = period === 'day'
      if (!mesh.visible) continue
      const { x, y, z } = pivot.position
      mesh.position.set(x - y * 0.64 - pivot.rotation.z * 2, 0.004, z - y * 0.26 + pivot.rotation.x * 2)
      mesh.rotation.z = pivot.rotation.x * 1.3 + x
    }
    wash.visible = period !== 'day'
    stars.visible = night && clear
    if (!wash.visible) return
    const [x, z] = ground((night ? 1.45 : -1.65) + 0.115 * Math.sin(0.68 * t), -10.6)
    wash.position.set(x, -0.095, z)
    wash.material.map = night ? moon : dusk
    wash.material.opacity = (night ? 0.44 : 0.81) * (clear ? 1 : weather === '흐림' ? 0.55 : 0.25)
    if (!stars.visible) return
    points.forEach(([x, z], i) => {
      const size = 0.075 + 0.31 * (0.5 + 0.5 * Math.sin(t * 1.37 + i * 1.72)) ** 3
      star.position.set(x, -0.077, z)
      star.scale.set(size, size * 1.87, 1)
      star.updateMatrix()
      stars.setMatrixAt(i, star.matrix)
    })
    stars.instanceMatrix.needsUpdate = true
  }
  return {
    update,
    dispose() {
      plane.dispose()
      shade.map?.dispose()
      shade.dispose()
      dusk.dispose()
      moon.dispose()
      wash.material.dispose()
      stars.material.dispose()
      sparkle.dispose()
    },
  }
}
