import { sites } from './trails'
import { bridgeV, pylons } from './travelCoast'
import { fireX, fireZ, tentBulb, ground } from './scenery'
import * as T from 'three'
import { texture } from '../characters/actors'
import type { Period } from '../day'

export const lighting = {
  day: {
    sky: ['#bddff2', '#fff0db'],
    sun: 0xffe6bf,
    key: 1.92,
    rim: 0xffdfbd,
    ambient: 2.04,
    edge: 0.54,
    mist: 0xffeddb,
    exposure: 0.94,
    tint: 0xffffff,
    power: 0,
  },
  dusk: {
    sky: ['#b1a0d6', '#ffc6a2'],
    sun: 0xffba83,
    key: 2.26,
    rim: 0xffbbad,
    ambient: 1.71,
    edge: 0.66,
    mist: 0xffbea3,
    exposure: 1.04,
    tint: 0xffeee3,
    power: 0.61,
  },
  night: {
    sky: ['#33356a', '#a893bf'],
    sun: 0xc7cdff,
    key: 1.21,
    rim: 0xffcfac,
    ambient: 1.04,
    edge: 0.51,
    mist: 0x9789bd,
    exposure: 1.04,
    tint: 0xffeeee,
    power: 1,
  },
}

// The same feathered pigment anchors scenery and moving characters.
export function contactMap() {
  return texture(128, (c) => {
    const g = c.createRadialGradient(100, 100, 0, 100, 100, 100)
    g.addColorStop(0, '#452332f2')
    g.addColorStop(0.24, '#512d36ca')
    g.addColorStop(0.55, '#59354069')
    g.addColorStop(0.82, '#623f451b')
    g.addColorStop(1, '#623f4500')
    c.fillStyle = g
    c.fillRect(0, 0, 200, 200)
  })
}

// An open cone fades to zero before the end of the beam. The lamp stays fixed.
function rotatingBeam() {
  const geometry = new T.CylinderGeometry(0.12, 1.06, 5.8, 24, 16, true)
  const pos = geometry.getAttribute('position')
  const colors = []
  for (let i = 0; i < pos.count; i++) {
    const near = Math.max(0, 0.5 + pos.getY(i) / 5.8)
    colors.push(1, 1, 1, 0.36 * near ** 1.45)
  }
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 4))
  geometry.translate(0, -2.9, 0).rotateZ(Math.PI / 2 - 0.13)
  const beam = new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      color: 0xffda89,
      toneMapped: false,
    }),
  )
  beam.name = 'coastal-beam'
  const [u, v] = sites[2].point
  const [x, z] = ground(u, v - 0.67)
  beam.position.set(x, 2.23, z)
  beam.visible = false
  return beam
}

// Local pools of light, visible bulbs and halos share a single clock.
export function createLights(stage: number, land: T.Group, lantern?: readonly [number, number]) {
  const park = stage === 0,
    river = stage === 1
  const lamp = new T.PointLight(park ? 0xffb649 : river ? 0xffbb65 : 0xff9236, 0, park ? 5.8 : 4.7, 1.65)
  if (lantern) lamp.position.set(lantern[0] + 0.39, 2.21, lantern[1] + 0.52)
  else if (park) lamp.position.set(0.67, 2.21, -1.26)
  else if (river) lamp.position.set(bridgeV * Math.SQRT1_2, 1.55, bridgeV * Math.SQRT1_2)
  else lamp.position.set(fireX, 1.08, fireZ + 0.09)
  land.add(lamp)
  const halo = texture(128, (c) => {
    const g = c.createRadialGradient(100, 100, 0, 100, 100, 100)
    g.addColorStop(0, '#fffae9')
    g.addColorStop(0.2, '#ffd385ba')
    g.addColorStop(0.5, '#ff923d47')
    g.addColorStop(1, '#ff852000')
    c.fillStyle = g
    c.fillRect(0, 0, 200, 200)
  })
  const group = new T.Group()
  land.add(group)
  const core = new T.MeshBasicMaterial({ color: 0xffefae })
  const sphere = new T.SphereGeometry(1, 10, 8)
  const bloom = new T.SpriteMaterial({
    map: halo,
    blending: T.AdditiveBlending,
    depthTest: river,
    depthWrite: false,
  })
  const glows: T.Sprite[] = []
  const reflected = river
    ? new T.InstancedMesh(
        new T.PlaneGeometry(1, 1),
        new T.MeshBasicMaterial({
          color: 0xffd396,
          transparent: true,
          depthWrite: false,
          toneMapped: false,
        }),
        30,
      )
    : null
  const streak = new T.Object3D()
  if (reflected) {
    reflected.instanceMatrix.setUsage(T.DynamicDrawUsage)
    reflected.frustumCulled = false
    reflected.renderOrder = 1
    streak.rotation.set(-Math.PI / 2, 0, Math.PI / 4)
    group.add(reflected)
  }
  function lampAt(x: number, y: number, z: number, w: number, r: number) {
    const glow = new T.Sprite(bloom)
    glow.position.set(x, y, z)
    glow.scale.setScalar(w)
    glow.renderOrder = 1
    group.add(glow)
    glows.push(glow)
    const bulb = new T.Mesh(sphere, core)
    bulb.scale.setScalar(r)
    bulb.position.copy(glow.position)
    group.add(bulb)
    return bulb
  }
  if (park) {
    lampAt(lantern?.[0] ?? 0.28, 2.22, lantern?.[1] ?? -1.78, 2.15, 0.22).scale.y = 0.279
  } else if (river) {
    for (let u = -7; u <= 7; u++) {
      const [x, z] = ground(u, bridgeV + 0.31)
      lampAt(x, 0.85, z, 0.5, 0.052)
    }
    for (const u of pylons) {
      const [x, z] = ground(u, bridgeV)
      lampAt(x, 2.54, z, 0.86, 0.09)
    }
  } else {
    lampAt(fireX, 0.77, fireZ + 0.07, 2.28, 0.14)
    for (const s of [-1, 1])
      for (let j = 0; j < 5; j++) {
        lampAt(...tentBulb(s, j), 0.43, 0.077)
      }
  }
  const beam = stage === 2 && !lantern ? rotatingBeam() : null
  if (beam) group.add(beam)
  if (!lantern && !river) {
    const [u, v] = sites[2].point
    const [x, z] = ground(u, v - 0.67 + (park ? 0.34 : 0.36))
    lampAt(x, park ? 0.56 : 2.23, z, park ? 1.39 : 2.14, 0.088)
  }
  function animate(t: number, period: Period, reduced = false) {
    const level = lighting[period].power
    group.visible = level > 0
    if (beam) {
      beam.visible = period === 'night'
      beam.rotation.y = Math.PI / 4 + (reduced ? 0 : (t * Math.PI) / 12)
    }
    const flame = stage === 2 && !reduced ? 1 + 0.088 * Math.sin(t * 11) + 0.061 * Math.cos(t * 16) : 1
    lamp.intensity = level * (park ? 4.1 : river ? 3.4 : 4.8) * flame
    bloom.opacity = level * flame * 0.55
    if (stage === 2) glows[0].scale.setScalar(2.28 * flame)
    if (reflected && level > 0) {
      // Broken, flat reflections inherit their positions from the actual bridge lamps.
      reflected.material.opacity = level * (period === 'dusk' ? 0.33 : 0.4)
      const time = reduced ? 0 : t
      for (let index = 0; index < reflected.count; index++) {
        const lamp = Math.floor(index / 2) - 7
        const row = index % 2
        const wave = Math.sin(lamp * 1.87 + row * 1.4 + time * 1.25)
        const [x, z] = ground(lamp + wave * 0.14, bridgeV + 0.48 + row * 0.46)
        streak.position.set(x, -0.084, z)
        streak.scale.set((row ? 0.27 : 0.43) * (1 + wave * 0.32), row ? 0.065 : 0.09, 1)
        streak.updateMatrix()
        reflected.setMatrixAt(index, streak.matrix)
      }
      reflected.instanceMatrix.needsUpdate = true
    }
  }
  return {
    animate,
    halo,
    dispose() {
      beam?.geometry.dispose()
      beam?.material.dispose()
      reflected?.geometry.dispose()
      reflected?.material.dispose()
      sphere.dispose()
      core.dispose()
      halo.dispose()
      bloom.dispose()
    },
  }
}
