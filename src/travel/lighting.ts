import { sites } from './trails'
import { bridgeV, pylons } from './travelCoast'
import { fireX, fireZ, tentBulb, ground } from './scenery'
import * as T from 'three'
import { texture } from '../characters/actors'
import type { Period } from '../day'

export const lighting = {
  day: {
    sky: ['#cbe4f0', '#fff4e4'],
    sun: 0xffebd0,
    key: 1.72,
    rim: 0xffe4c7,
    ambient: 2.18,
    edge: 0.48,
    mist: 0xfff3e5,
    exposure: 0.96,
    tint: 0xffffff,
    power: 0,
  },
  dusk: {
    sky: ['#a36d86', '#f28b74'],
    sun: 0xff8d68,
    key: 1.88,
    rim: 0xe68488,
    ambient: 1.24,
    edge: 0.56,
    mist: 0xe2928c,
    exposure: 0.94,
    tint: 0xf8d4c8,
    power: 0.68,
  },
  night: {
    sky: ['#383b6e', '#afa0c7'],
    sun: 0xcbd1ff,
    key: 1.18,
    rim: 0xffd3b4,
    ambient: 1.12,
    edge: 0.48,
    mist: 0x9e91c2,
    exposure: 1.04,
    tint: 0xfff0f0,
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

// Physically modeled Fresnel-lens lighthouse beam: narrow collimated cone with slight downward grazing angle & Mie atmospheric scattering falloff.
function rotatingBeam() {
  const beamLen = 9.2
  const geometry = new T.CylinderGeometry(0.11, 1.35, beamLen, 28, 18, true)
  const pos = geometry.getAttribute('position')
  const colors = []
  for (let i = 0; i < pos.count; i++) {
    const near = Math.max(0, 0.5 + pos.getY(i) / beamLen)
    // Brightest near the Fresnel lens (high photon density), fading via inverse-square + Mie scattering toward the tip.
    colors.push(1, 1, 1, 0.42 * near ** 1.85)
  }
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 4))
  // Align cone strictly along local +X with a realistic ~5° downward grazing angle toward the sea/beach.
  geometry.translate(0, -beamLen / 2, 0).rotateZ(Math.PI / 2 - 0.09)
  const beam = new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
      color: 0xffdf8e,
      toneMapped: false,
    }),
  )
  beam.name = 'coastal-beam'
  beam.position.set(0, 2.23, 0)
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
  let poolGeo: T.PlaneGeometry | null = null
  let poolMat: T.MeshBasicMaterial | null = null
  let fireBulb: T.Mesh | null = null
  let fireGlow: T.Sprite | null = null
  function ensurePool() {
    if (!poolGeo) {
      poolGeo = new T.PlaneGeometry(2.8, 2.8)
      poolMat = new T.MeshBasicMaterial({
        map: halo,
        blending: T.AdditiveBlending,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        toneMapped: false,
      })
    }
  }
  function streetLamp(u: number, v: number, height = 2.22, haloSize = 2.2) {
    ensurePool()
    const [lx, lz] = ground(u, v)
    lampAt(lx, height, lz, haloSize, 0.22).scale.y = 0.279
    const pool = new T.Mesh(poolGeo!, poolMat!)
    pool.rotation.x = -Math.PI / 2
    pool.position.set(lx, 0.045, lz)
    pool.renderOrder = 1
    group.add(pool)
  }
  if (park) {
    lampAt(lantern?.[0] ?? 0.28, 2.22, lantern?.[1] ?? -1.78, 2.15, 0.22).scale.y = 0.279
    if (!lantern) {
      // Light up park trail streetlamps + cozy northeast gazebo lantern from dusk through night.
      for (const [lu, lv] of [
        [-6.4, -5.2],
        [6.8, -4.6],
      ] as const) {
        streetLamp(lu, lv)
      }
      const [gx, gz] = ground(10.8, -8.0)
      lampAt(gx, 1.72, gz, 2.1, 0.12)
    }
  } else if (river) {
    for (let u = -7; u <= 7; u++) {
      const [x, z] = ground(u, bridgeV + 0.31)
      lampAt(x, 0.85, z, 0.5, 0.052)
    }
    for (const u of pylons) {
      const [x, z] = ground(u, bridgeV)
      lampAt(x, 2.54, z, 0.86, 0.09)
    }
    if (!lantern) {
      // Light up all Han River embankment & trail streetlamps from dusk through night.
      for (const [lu, lv] of [
        [-7.8, 7.2],
        [7.6, 6.8],
        [-5.5, -4.75],
        [4.8, -4.8],
        [12.8, -4.65],
        [-12.2, 7.8],
        [12.2, 7.6],
      ] as const) {
        streetLamp(lu, lv)
      }
    }
  } else {
    fireBulb = lampAt(fireX, 0.77, fireZ + 0.07, 2.28, 0.14)
    fireGlow = glows[glows.length - 1]
    for (const s of [-1, 1])
      for (let j = 0; j < 5; j++) {
        lampAt(...tentBulb(s, j), 0.43, 0.077)
      }
    if (!lantern) {
      // Beachfront boardwalk streetlamps glow warmly from dusk through night with soft ground pools.
      for (const lu of [-13.5, -7.5, -1.8, 4.2, 9.8, 15.4]) {
        streetLamp(lu, 10.1, 2.22, 2.25)
      }
    }
  }
  // Unified Fresnel Lighthouse Rig: upper volumetric beam + grazing sand/water projection + dynamic PointLight share ONE rotating parent group (zero phase drift!).
  let lighthouseRig: T.Group | null = null
  const beam = stage === 2 && !lantern ? rotatingBeam() : null
  let sweepTex: T.CanvasTexture | null = null
  let sweepMat: T.MeshBasicMaterial | null = null
  let sweepLight: T.PointLight | null = null
  if (beam) {
    lighthouseRig = new T.Group()
    const [lx, lz] = ground(6.8, -5.6)
    lighthouseRig.position.set(lx, 0, lz)
    lighthouseRig.add(beam)

    // Grazing surface light wedge starting where the downward Fresnel cone meets the sand/water (+1.6..+10.4 along local +X).
    const sc = document.createElement('canvas')
    sc.width = 256
    sc.height = 128
    const sctx = sc.getContext('2d')!
    const img = sctx.createImageData(256, 128)
    for (let py = 0; py < 128; py++) {
      const ny = (py - 63.5) / 63.5
      for (let px = 0; px < 256; px++) {
        const nx = px / 255
        const halfSpread = 0.12 + 0.84 * Math.pow(nx, 0.85)
        const ang = Math.abs(ny) / halfSpread
        if (ang >= 1) continue
        const angular = Math.pow(Math.cos((ang * Math.PI) / 2), 2.1)
        const radial = Math.min(1, nx * 8) * Math.pow(1 - nx, 1.35)
        const a = Math.min(1, angular * radial * 0.42)
        const idx = (py * 256 + px) * 4
        img.data[idx] = 255
        img.data[idx + 1] = 234
        img.data[idx + 2] = 170
        img.data[idx + 3] = Math.round(a * 255)
      }
    }
    sctx.putImageData(img, 0, 0)
    sweepTex = new T.CanvasTexture(sc)
    sweepMat = new T.MeshBasicMaterial({
      map: sweepTex,
      transparent: true,
      opacity: 0.78,
      blending: T.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
    const sweepMesh = new T.Mesh(new T.PlaneGeometry(8.8, 4.8), sweepMat)
    sweepMesh.rotation.x = -Math.PI / 2
    sweepMesh.position.set(5.8, 0.045, 0)
    sweepMesh.renderOrder = 2
    lighthouseRig.add(sweepMesh)

    // Dynamic PointLight mounted directly inside the rotating rig so the sand & characters physically illuminate right under the beam!
    sweepLight = new T.PointLight(0xffdf8e, 0, 8.2, 1.45)
    sweepLight.position.set(5.4, 0.9, 0)
    lighthouseRig.add(sweepLight)

    lighthouseRig.visible = false
    group.add(lighthouseRig)
  }
  if (!lantern && !river) {
    const [u, v] = park ? sites[2].point : [6.8, -4.93]
    const [x, z] = ground(u, v - 0.67 + (park ? 0.34 : 0.36))
    lampAt(x, park ? 0.56 : 2.23, z, park ? 1.39 : 2.14, 0.088)
  }
  function animate(t: number, period: Period, reduced = false, rain = false) {
    const level = lighting[period].power
    group.visible = level > 0
    if (lighthouseRig) {
      const showBeam = period === 'night'
      lighthouseRig.visible = showBeam
      const rotY = Math.PI / 4 + (reduced ? 0 : (t * Math.PI) / 14)
      lighthouseRig.rotation.y = rotY
      if (sweepLight) {
        // Local +X rotated by rotY points along world (cos(rotY), 0, -sin(rotY)); screen south (+v) is (dx + dz) * SQRT1_2.
        const towardBeach = Math.max(0, (Math.cos(rotY) - Math.sin(rotY)) * Math.SQRT1_2)
        sweepLight.intensity = showBeam ? 2.8 * (0.25 + 0.75 * towardBeach) : 0
      }
    }
    const fireLit = stage === 2 && !rain
    if (fireBulb) fireBulb.visible = fireLit
    if (fireGlow) fireGlow.visible = fireLit
    const flame = fireLit && !reduced ? 1 + 0.088 * Math.sin(t * 11) + 0.061 * Math.cos(t * 16) : 1
    lamp.intensity = stage === 2 && rain ? 0 : level * (park ? 4.1 : river ? 3.4 : 4.8) * flame
    bloom.opacity = level * flame * 0.55
    if (fireGlow && fireLit) fireGlow.scale.setScalar(2.28 * flame)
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
      sweepTex?.dispose()
      sweepMat?.dispose()
      reflected?.geometry.dispose()
      reflected?.material.dispose()
      poolGeo?.dispose()
      poolMat?.dispose()
      sphere.dispose()
      core.dispose()
      halo.dispose()
      bloom.dispose()
    },
  }
}
