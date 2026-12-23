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
    g.addColorStop(0, night ? '#e3deff' : '#ffb88c')
    g.addColorStop(0.26, night ? '#a9bcfdb5' : '#ec847eb8')
    g.addColorStop(0.6, night ? '#926dc964' : '#b86e8858')
    g.addColorStop(1, '#9d6a8c00')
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
    map: leafWash(false),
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
  // Animal Crossing-inspired organic night sky: 110 non-grid hashed stars in 3 brightness/size tiers + subtle warm/cool hues!
  const stars = new T.InstancedMesh(
    plane,
    new T.MeshBasicMaterial({
      map: sparkle,
      opacity: 0.9,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
    stage > 0 ? 110 : 0,
  )
  stars.name = 'star-glints'
  stars.frustumCulled = false
  stars.renderOrder = 1
  stars.instanceMatrix.setUsage(T.DynamicDrawUsage)
  land.add(stars)
  const hash01 = (n: number) => {
    let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b) >>> 0
    x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0
    return ((x ^ (x >>> 16)) >>> 0) / 4294967296
  }
  const starTints = [new T.Color('#d8e8ff'), new T.Color('#fff5d8'), new T.Color('#cfe5ff'), new T.Color('#fffae6')]
  // Unified Time-of-Day & Weather Sky System for BOTH Han River (stage 1) and Busan Beach (stage 2)!
  // Includes atmospheric sky gradients (day/dusk/night × clear/overcast/rain/snow), night crescent moon, and physically shaded drifting clouds.
  const skyTextures: Record<'day' | 'dusk' | 'night' | 'overcast', T.CanvasTexture> = {} as never
  let horizonMesh: T.Mesh | null = null
  let moonTex: T.CanvasTexture | null = null
  let skyOrb: T.Mesh | null = null
  let cloudTex: T.CanvasTexture | null = null
  const skyClouds: {
    mesh: T.Mesh
    mat: T.MeshBasicMaterial
    u0: number
    v0: number
    elev: number
    speed: number
    baseScale: readonly [number, number]
    sparseOnly: boolean
  }[] = []

  if (stage > 0) {
    const makeSkyGrad = (stops: readonly [number, string][]) => {
      const hc = document.createElement('canvas')
      hc.width = 64
      hc.height = 256
      const hctx = hc.getContext('2d')!
      const hg = hctx.createLinearGradient(0, 0, 0, 256)
      for (const [pos, col] of stops) hg.addColorStop(pos, col)
      hctx.fillStyle = hg
      hctx.fillRect(0, 0, 64, 256)
      return new T.CanvasTexture(hc)
    }
    skyTextures.day = makeSkyGrad([
      [0, 'rgba(94, 166, 232, 0.96)'],
      [0.36, 'rgba(136, 198, 244, 0.88)'],
      [0.54, 'rgba(188, 226, 250, 0.56)'],
      [0.68, 'rgba(204, 234, 252, 0.14)'],
      [1, 'rgba(204, 234, 252, 0)'],
    ])
    skyTextures.dusk = makeSkyGrad([
      [0, 'rgba(104, 78, 128, 0.94)'],
      [0.32, 'rgba(176, 108, 126, 0.84)'],
      [0.5, 'rgba(238, 148, 124, 0.62)'],
      [0.64, 'rgba(255, 194, 152, 0.24)'],
      [1, 'rgba(255, 194, 152, 0)'],
    ])
    skyTextures.night = makeSkyGrad([
      [0, 'rgba(9, 15, 34, 0.94)'],
      [0.42, 'rgba(13, 22, 46, 0.86)'],
      [0.56, 'rgba(22, 36, 68, 0.54)'],
      [0.64, 'rgba(68, 102, 148, 0.16)'],
      [0.75, 'rgba(26, 46, 82, 0.06)'],
      [1, 'rgba(20, 36, 66, 0)'],
    ])
    skyTextures.overcast = makeSkyGrad([
      [0, 'rgba(110, 130, 150, 0.92)'],
      [0.4, 'rgba(148, 166, 184, 0.78)'],
      [0.6, 'rgba(182, 196, 210, 0.36)'],
      [1, 'rgba(182, 196, 210, 0)'],
    ])
    horizonMesh = new T.Mesh(
      plane,
      new T.MeshBasicMaterial({
        map: skyTextures.day,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    )
    const [hx, hz] = ground(0, stage === 1 ? -16.8 : -17.4)
    horizonMesh.rotation.set(-Math.PI / 2, 0, Math.PI / 4)
    horizonMesh.position.set(hx, -0.088, hz)
    horizonMesh.scale.set(68, 18.5, 1)
    horizonMesh.renderOrder = 0
    land.add(horizonMesh)

    // Glowing storybook crescent moon (초승달), billboarded perpendicular to the orthographic camera so it stays perfectly round!
    moonTex = texture(128, (c) => {
      // Draw soft moon glow halo first, then stamp a clean offscreen crescent on top so the halo is never punched out!
      const halo = c.createRadialGradient(100, 100, 10, 100, 100, 94)
      halo.addColorStop(0, 'rgba(255, 249, 218, 0.38)')
      halo.addColorStop(0.55, 'rgba(210, 226, 255, 0.14)')
      halo.addColorStop(1, 'rgba(190, 210, 255, 0)')
      c.fillStyle = halo
      c.fillRect(0, 0, 200, 200)
      const mc = document.createElement('canvas')
      mc.width = 200
      mc.height = 200
      const mctx = mc.getContext('2d')!
      mctx.fillStyle = '#fff8dc'
      mctx.beginPath()
      mctx.arc(98, 100, 34, 0, Math.PI * 2)
      mctx.fill()
      mctx.globalCompositeOperation = 'destination-out'
      mctx.beginPath()
      mctx.arc(116, 90, 29, 0, Math.PI * 2)
      mctx.fill()
      c.drawImage(mc, 0, 0)
    })
    skyOrb = new T.Mesh(
      plane,
      new T.MeshBasicMaterial({
        map: moonTex,
        transparent: true,
        depthTest: true,
        depthWrite: false,
        toneMapped: false,
      }),
    )
    // Face the 45° orthographic camera directly so there is zero vertical foreshortening/squashing.
    skyOrb.rotation.set(-Math.atan(Math.SQRT1_2), Math.PI / 4, 0, 'YXZ')
    skyOrb.renderOrder = 2
    land.add(skyOrb)

    // Stylized puffy cumulus cloud texture with bright sun-lit crown + subtly shaded flat marine/urban underside!
    const cc = document.createElement('canvas')
    cc.width = 256
    cc.height = 128
    const cctx = cc.getContext('2d')!
    const drawPuffs = (dy: number) => {
      cctx.beginPath()
      cctx.ellipse(128, 76 + dy, 84, 24, 0, 0, Math.PI * 2)
      cctx.ellipse(86, 62 + dy, 40, 30, 0, 0, Math.PI * 2)
      cctx.ellipse(130, 50 + dy, 48, 36, 0, 0, Math.PI * 2)
      cctx.ellipse(174, 64 + dy, 38, 28, 0, 0, Math.PI * 2)
    }
    cctx.save()
    cctx.filter = 'blur(5px)'
    drawPuffs(6)
    cctx.fillStyle = 'rgba(176, 194, 214, 0.48)'
    cctx.fill()
    cctx.restore()
    cctx.save()
    cctx.filter = 'blur(2px)'
    drawPuffs(0)
    const cg = cctx.createLinearGradient(0, 16, 0, 102)
    cg.addColorStop(0, 'rgba(255, 255, 255, 0.96)')
    cg.addColorStop(0.65, 'rgba(248, 250, 255, 0.9)')
    cg.addColorStop(1, 'rgba(218, 228, 240, 0.82)')
    cctx.fillStyle = cg
    cctx.fill()
    cctx.restore()
    cloudTex = new T.CanvasTexture(cc)

    // Han River: puffy billboarded cumulus clouds comfortably framed in the upper sky above the seasonal mountains; Beach: wide coastal marine cumulus!
    const cloudDefs: readonly [number, number, number, number, number, boolean][] =
      stage === 1
        ? [
            [-14, -13.9, 0.32, 3.6, 1.55, false],
            [-4, -14.3, 0.26, 4.1, 1.7, false],
            [6, -13.8, 0.36, 3.8, 1.6, false],
            [15, -14.2, 0.29, 3.9, 1.65, false],
            [-10, -13.6, 0.39, 3.3, 1.45, true],
            [1, -13.9, 0.31, 4.2, 1.75, true],
            [11, -13.5, 0.34, 3.5, 1.5, true],
            [-18, -14.0, 0.3, 3.7, 1.6, true],
          ]
        : [
            [-15, -14.2, 0.3, 4.6, 1.65, false],
            [-4, -14.7, 0.25, 5.1, 1.8, false],
            [7, -14.1, 0.33, 4.4, 1.6, false],
            [16, -14.6, 0.27, 4.8, 1.75, false],
            [-10, -13.8, 0.36, 4.2, 1.55, true],
            [2, -14.0, 0.29, 4.9, 1.75, true],
            [12, -13.7, 0.32, 4.1, 1.5, true],
            [-18, -14.1, 0.28, 4.5, 1.65, true],
          ]
    for (const [u0, v0, speed, sw, sh, sparseOnly] of cloudDefs) {
      const mat = new T.MeshBasicMaterial({
        map: cloudTex,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        toneMapped: false,
      })
      const mesh = new T.Mesh(plane, mat)
      // Billboard clouds perpendicular to the 45° orthographic camera so they stay fluffy instead of squashed flat!
      mesh.rotation.set(-Math.atan(Math.SQRT1_2), Math.PI / 4, 0, 'YXZ')
      mesh.scale.set(sw, sh, 1)
      mesh.renderOrder = 2
      land.add(mesh)
      skyClouds.push({
        mesh,
        mat,
        u0,
        v0,
        elev: stage === 1 ? 2.15 : 1.35,
        speed,
        baseScale: [sw, sh],
        sparseOnly,
      })
    }
  }
  const points = Array.from({ length: stars.count }, (_, i) => {
    const h1 = hash01(i * 13 + 7 + stage * 101)
    const h2 = hash01(i * 29 + 19 + stage * 53)
    const h3 = hash01(i * 47 + 31)
    const h4 = hash01(i * 61 + 11)
    const u = (h1 - 0.5) * 44
    // On Han River: keep stars high in the open sky above the Seoul mountain ridge; on Beach: 72% above horizon + 28% sea glints!
    const inSky = stage === 1 || i < Math.floor(stars.count * 0.72)
    const v =
      stage === 1
        ? -14.8 - h2 * 6.8
        : inSky
          ? -15.1 - h2 * 8.2
          : -7.8 - h2 * 6.0
    const tier = h3 < 0.65 ? 0 : h3 < 0.9 ? 1 : 2
    const baseSize = (tier === 0 ? 0.045 + h4 * 0.03 : tier === 1 ? 0.095 + h4 * 0.05 : 0.165 + h4 * 0.07) * (inSky ? 1 : 0.72)
    const speed = 0.7 + h4 * 1.35
    const phase = h1 * 18 + h2 * 12
    const [x, z] = ground(u, v)
    stars.setColorAt(i, starTints[tier === 2 ? 3 : i % 3])
    return { x, z, baseSize, speed, phase, elev: stage === 1 ? 2.55 + h3 * 1.65 : -0.055 }
  })
  // Crisp tapered shooting star (별똥별) streak texture (bright glowing head + long smooth fading tail) clearly visible on clear nights!
  let meteorTex: T.CanvasTexture | null = null
  const meteor =
    stage > 0
      ? (() => {
          const mc = document.createElement('canvas')
          mc.width = 256
          mc.height = 32
          const mctx = mc.getContext('2d')!
          const mg = mctx.createLinearGradient(0, 16, 256, 16)
          mg.addColorStop(0, 'rgba(255, 248, 220, 0)')
          mg.addColorStop(0.6, 'rgba(255, 244, 200, 0.45)')
          mg.addColorStop(0.92, 'rgba(255, 252, 232, 0.95)')
          mg.addColorStop(1, 'rgba(255, 255, 255, 1)')
          mctx.fillStyle = mg
          mctx.beginPath()
          mctx.moveTo(0, 16)
          mctx.lineTo(244, 10)
          mctx.arc(244, 16, 6, -Math.PI / 2, Math.PI / 2)
          mctx.lineTo(0, 16)
          mctx.fill()
          meteorTex = new T.CanvasTexture(mc)
          return new T.Mesh(
            plane,
            new T.MeshBasicMaterial({
              map: meteorTex,
              transparent: true,
              opacity: 0,
              blending: T.AdditiveBlending,
              depthTest: true,
              depthWrite: false,
              toneMapped: false,
            }),
          )
        })()
      : null
  if (meteor) {
    meteor.rotation.set(-Math.PI / 2, 0, Math.PI / 4 - 0.18)
    meteor.renderOrder = 2
    meteor.visible = false
    land.add(meteor)
  }
  const star = new T.Object3D()
  star.rotation.set(-Math.PI / 2, 0, Math.PI / 4)
  function update(t: number, period: Period, weather?: Weather) {
    const clear = !weather || weather === '맑음'
    const night = period === 'night'
    const isDusk = period === 'dusk'
    shade.opacity = isDusk ? (clear ? 0.16 : 0.08) : clear ? 0.18 : 0.065
    for (const { mesh, pivot } of leaves) {
      mesh.visible = period !== 'night'
      if (!mesh.visible) continue
      const { x, y, z } = pivot.position
      if (isDusk) {
        // Long, soft sunset shadows stretching south (+v) away from the low northern horizon sun.
        mesh.position.set(x + y * 0.58 - pivot.rotation.z * 2, 0.004, z + y * 0.58 + pivot.rotation.x * 2)
      } else {
        mesh.position.set(x - y * 0.64 - pivot.rotation.z * 2, 0.004, z - y * 0.26 + pivot.rotation.x * 2)
      }
      mesh.rotation.z = pivot.rotation.x * 1.3 + x
    }
    wash.visible = period !== 'day'
    const rain = weather === '비'
    const snow = weather === '눈'
    const cloudy = weather === '흐림'
    const stormy = rain || snow
    if (horizonMesh) {
      const hMat = horizonMesh.material as T.MeshBasicMaterial
      horizonMesh.visible = true
      if (night) {
        hMat.map = skyTextures.night
        hMat.opacity = 1
      } else if (isDusk) {
        hMat.map = stormy ? skyTextures.overcast : skyTextures.dusk
        hMat.opacity = cloudy ? 0.82 : 1
      } else {
        hMat.map = clear ? skyTextures.day : skyTextures.overcast
        hMat.opacity = rain ? 0.96 : 0.9
      }
      hMat.color.setHex(rain && !night ? 0x8ea0b2 : 0xffffff)
    }
    // Storybook crescent moon (clear/cloudy night only — positioned high in the open sky clear of Namsan ridge)
    if (skyOrb) {
      const showMoon = night && !stormy
      skyOrb.visible = showMoon
      if (showMoon) {
        const oMat = skyOrb.material as T.MeshBasicMaterial
        oMat.opacity = cloudy ? 0.58 : 0.96
        const ou = stage === 1 ? 8.8 : -6.2
        const ov = stage === 1 ? -15.2 : -14.2
        const [ox, oz] = ground(ou, ov)
        skyOrb.position.set(ox, stage === 1 ? 3.15 : 1.35, oz)
        skyOrb.scale.set(1.6, 1.6, 1)
      }
    }
    // Physically shaded drifting clouds responding to Rayleigh sunset light, overcast cover, and storm winds!
    if (skyClouds.length) {
      const windMul = stormy ? 1.65 : cloudy ? 1.15 : 0.72
      const cloudTint = night
        ? stormy
          ? 0x263248
          : 0x4b628a
        : isDusk
          ? stormy
            ? 0x7c7084
            : cloudy
              ? 0xd69b98
              : 0xffb996
          : rain
            ? 0x788a9e
            : snow
              ? 0xdce6f0
              : cloudy
                ? 0xd8e2ec
                : 0xffffff
      const cloudAlpha = night
        ? stormy
          ? 0.55
          : cloudy
            ? 0.38
            : 0.22
        : stormy
          ? 0.92
          : cloudy
            ? 0.86
            : isDusk
              ? 0.82
              : 0.76
      for (const c of skyClouds) {
        const showExtra = !clear || !c.sparseOnly
        c.mesh.visible = showExtra
        if (!showExtra) continue
        const span = 50
        const u = ((((c.u0 + t * c.speed * windMul + span * 0.5) % span) + span) % span) - span * 0.5
        const [cx, cz] = ground(u, c.v0)
        c.mesh.position.set(cx, c.elev, cz)
        c.mat.color.setHex(cloudTint)
        c.mat.opacity = cloudAlpha * (c.sparseOnly ? 0.88 : 1)
        const swell = stormy ? 1.18 : cloudy ? 1.1 : 1
        c.mesh.scale.set(c.baseScale[0] * swell, c.baseScale[1] * swell, 1)
      }
    }
    // Show organic twinkling night stars & rare shooting star on Han River & Beach whenever it is night and not raining/snowing.
    stars.visible = stage > 0 && night && !stormy
    if (meteor) meteor.visible = false
    if (!wash.visible) return
    const [x, z] = ground((night ? 1.45 : 0.2) + 0.115 * Math.sin(0.68 * t), -10.8)
    wash.position.set(x, -0.095, z)
    wash.material.map = night ? moon : dusk
    wash.material.opacity = (night ? 0.44 : 0.54) * (clear ? 1 : weather === '흐림' ? 0.62 : 0.3)
    if (!stars.visible) return
    points.forEach(({ x, z, baseSize, speed, phase, elev }, i) => {
      const twinkle = 0.55 + 0.45 * Math.sin(t * speed + phase)
      const size = baseSize * (0.68 + 0.62 * twinkle * twinkle)
      star.position.set(x, elev, z)
      star.scale.set(size, size * 1.15, 1)
      star.updateMatrix()
      stars.setMatrixAt(i, star.matrix)
    })
    stars.instanceMatrix.needsUpdate = true
    if (meteor && clear) {
      // Streak strictly through the upper sky ABOVE & BEHIND the Seoul skyline (depthTest: true prevents ever cutting in front of buildings!).
      const slot = t % 8
      if (slot < 1.45) {
        const f = slot / 1.45
        const mu = -7.5 + f * 12.5
        const mv = (stage === 1 ? -15.6 : -15.4) + f * 1.4
        const [mx, mz] = ground(mu, mv)
        meteor.visible = true
        meteor.position.set(mx, stage === 1 ? 2.45 : -0.04, mz)
        meteor.scale.set(2.6, 0.24, 1)
        ;(meteor.material as T.MeshBasicMaterial).opacity = Math.sin(f * Math.PI) * 0.94
      }
    }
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
      meteor?.material.dispose()
      meteorTex?.dispose()
      Object.values(skyTextures).forEach((tex) => tex?.dispose())
      ;(horizonMesh?.material as T.Material | undefined)?.dispose()
      moonTex?.dispose()
      ;(skyOrb?.material as T.Material | undefined)?.dispose()
      cloudTex?.dispose()
      skyClouds.forEach((c) => c.mat.dispose())
      sparkle.dispose()
    },
  }
}
