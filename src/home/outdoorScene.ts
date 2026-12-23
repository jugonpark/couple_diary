import * as T from 'three'
import { cottage } from '../travel/shore.ts'
import { canWalk } from './homeZone.ts'
import { createExteriorArt } from './art/ExteriorArt.ts'
import type { Destination, Point, SceneArt, ScenePort } from './sceneContract.ts'
import type { Period } from '../day.ts'
import type { Season } from '../garden/gardenLife.ts'
import { sanitizeIslandTier, type IslandTier, type YardPlacedProp } from './yard.ts'
import { mergeStaticMeshes } from './mergeStatic.ts'

export type OutdoorSceneBundle = ScenePort & {
  exteriorArt: SceneArt
  light: T.DirectionalLight
  sky: T.HemisphereLight
  tide: ReturnType<typeof cottage>
  setHitTargets: (targets: readonly T.Object3D[]) => void
  trackCamera: (targetX: number, targetZ: number, dt: number, snap?: boolean) => void
  updateLighting: (period: Period) => void
  updateLighthouse: (t: number, period: Period, reduced: boolean) => void
  updateWeather: (t: number, dt: number, season: Season, raining: boolean, reduced: boolean) => void
  updateIslandTier: (tier: IslandTier) => void
  syncYardProps: (props: readonly YardPlacedProp[] | undefined) => void
}

export function createOutdoorScene(wash: T.Texture): OutdoorSceneBundle {
  const scene = new T.Scene()
  scene.name = 'home-outdoor-scene'

  const camera = new T.OrthographicCamera(-5.6, 5.6, 3.85, -3.85, 0.1, 80)
  camera.position.set(0, 14, 25.5)
  camera.lookAt(0, 1.15, 5.5)

  const light = new T.DirectionalLight(0xffebd0, 1.95)
  light.position.set(-4, 11, 8)
  light.castShadow = true
  Object.assign(light.shadow.camera, { left: -16, right: 16, top: 18, bottom: -16 })
  light.shadow.mapSize.set(1024, 1024)
  light.shadow.normalBias = 0.025
  const sky = new T.HemisphereLight(0xfff7ea, 0xd8e5cf, 2)
  scene.add(light, sky)

  const tide = cottage(scene, wash, true)
  const exteriorArt = createExteriorArt()
  scene.add(exteriorArt.root)

  // Rotating Fresnel lighthouse rig at the yard pier lighthouse (2.45, 2.89, 16.5) — active at dusk & night!
  const lighthouseRig = new T.Group()
  lighthouseRig.name = 'yard-lighthouse-rig'
  lighthouseRig.position.set(2.45, 2.89, 16.5)
  lighthouseRig.visible = false
  scene.add(lighthouseRig)

  const beamCanvas = document.createElement('canvas')
  beamCanvas.width = 128
  beamCanvas.height = 128
  const bctx = beamCanvas.getContext('2d')!
  const bg = bctx.createLinearGradient(0, 0, 0, 128)
  bg.addColorStop(0, 'rgba(255, 246, 206, 0.85)')
  bg.addColorStop(0.35, 'rgba(255, 224, 148, 0.34)')
  bg.addColorStop(1, 'rgba(255, 214, 130, 0)')
  bctx.fillStyle = bg
  bctx.fillRect(0, 0, 128, 128)
  const beamTex = new T.CanvasTexture(beamCanvas)
  const beamGeo = new T.ConeGeometry(2.1, 11.5, 24, 1, true)
  beamGeo.translate(0, -5.75, 0)
  beamGeo.rotateX(-Math.PI / 2)
  const beamMat = new T.MeshBasicMaterial({
    map: beamTex,
    transparent: true,
    opacity: 0.42,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
    toneMapped: false,
  })
  const beamMain = new T.Mesh(beamGeo, beamMat)
  beamMain.rotation.x = 0.14
  lighthouseRig.add(beamMain)
  const beamBack = new T.Mesh(beamGeo, beamMat)
  beamBack.rotation.y = Math.PI
  beamBack.rotation.x = 0.14
  lighthouseRig.add(beamBack)

  const haloCanvas = document.createElement('canvas')
  haloCanvas.width = 128
  haloCanvas.height = 128
  const hctx = haloCanvas.getContext('2d')!
  const hg = hctx.createRadialGradient(64, 64, 4, 64, 64, 62)
  hg.addColorStop(0, 'rgba(255, 250, 218, 0.96)')
  hg.addColorStop(0.38, 'rgba(255, 222, 138, 0.45)')
  hg.addColorStop(1, 'rgba(255, 208, 120, 0)')
  hctx.fillStyle = hg
  hctx.fillRect(0, 0, 128, 128)
  const haloTex = new T.CanvasTexture(haloCanvas)
  const haloGeo = new T.PlaneGeometry(2.4, 2.4)
  const haloMat = new T.MeshBasicMaterial({
    map: haloTex,
    transparent: true,
    opacity: 0.9,
    blending: T.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  })
  const lanternHalo = new T.Mesh(haloGeo, haloMat)
  lanternHalo.position.set(2.45, 2.89, 16.5)
  lanternHalo.rotation.set(-Math.atan(Math.SQRT1_2), 0, 0)
  lanternHalo.visible = false
  scene.add(lanternHalo)

  const lanternLight = new T.PointLight(0xffe094, 0, 14, 1.4)
  lanternLight.position.set(2.45, 3.05, 16.5)
  scene.add(lanternLight)

  // Physical weather layer: rain puddles with ripples + wind-driven rain/snow/petals
  const puddleGroup = new T.Group()
  puddleGroup.visible = false
  scene.add(puddleGroup)
  const puddleGeo = new T.CircleGeometry(0.75, 22)
  const puddleMat = new T.MeshBasicMaterial({
    color: 0x7cb0d8,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  })
  const rippleGeo = new T.RingGeometry(0.18, 0.24, 20)
  const rippleMat = new T.MeshBasicMaterial({
    color: 0xdff4ff,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    side: T.DoubleSide,
  })
  const puddleSpots: [number, number, number][] = [
    [-2.4, 6.9, 1.1],
    [2.7, 7.6, 0.95],
    [-4.1, 10.8, 1.25],
    [3.8, 12.1, 1.05],
    [-1.2, 13.6, 0.9],
  ]
  const ripples: { mesh: T.Mesh; phase: number; scale: number }[] = []
  for (let i = 0; i < puddleSpots.length; i++) {
    const [px, pz, sc] = puddleSpots[i]
    const p = new T.Mesh(puddleGeo, puddleMat)
    p.rotation.x = -Math.PI / 2
    p.scale.set(sc * 1.15, sc * 0.72, 1)
    p.position.set(px, -0.175, pz)
    puddleGroup.add(p)
    const r = new T.Mesh(rippleGeo, rippleMat)
    r.rotation.x = -Math.PI / 2
    r.position.set(px, -0.17, pz)
    puddleGroup.add(r)
    ripples.push({ mesh: r, phase: i * 1.37, scale: sc })
  }

  const weatherCount = 110
  const rainGeo = new T.BoxGeometry(0.025, 0.55, 0.025)
  const rainMat = new T.MeshBasicMaterial({
    color: 0xd6f0ff,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
  })
  const rainMesh = new T.InstancedMesh(rainGeo, rainMat, weatherCount)
  rainMesh.visible = false
  scene.add(rainMesh)

  const flakeGeo = new T.CircleGeometry(0.085, 7)
  const flakeMat = new T.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    side: T.DoubleSide,
  })
  const flakeMesh = new T.InstancedMesh(flakeGeo, flakeMat, weatherCount)
  flakeMesh.visible = false
  scene.add(flakeMesh)

  const weatherSeeds = Array.from({ length: weatherCount }, (_, i) => ({
    x: (((i * 73.13) % 1) - 0.5) * 24,
    y: ((i * 37.71) % 1) * 11,
    z: 2.5 + ((i * 53.29) % 1) * 17.5,
    speed: 0.75 + ((i * 19.3) % 1) * 0.55,
    phase: i * 0.73,
  }))
  const dummy = new T.Object3D()

  // 3-stage Island Zone Visuals (toggleable without mesh rebuild; never blocks movement!)
  const zoneGeos: T.BufferGeometry[] = []
  const zoneMats: T.Material[] = []
  const makeZoneBox = (
    parent: T.Object3D,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
  ) => {
    const g = new T.BoxGeometry(w, h, d)
    const m = new T.MeshStandardMaterial({ color, roughness: 0.92, metalness: 0 })
    zoneGeos.push(g)
    zoneMats.push(m)
    const mesh = new T.Mesh(g, m)
    mesh.position.set(x, y, z)
    mesh.castShadow = h > 0.12
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }

  // Tier 2 unlocked visuals: Left raised garden beds (텃밭·꽃밭) + Right stone-edged rest lawn (휴식 공간)
  const tier2Group = new T.Group()
  tier2Group.name = 'yard-tier2-zones'
  tier2Group.visible = false
  scene.add(tier2Group)
  for (const bz of [9.6, 12.2]) {
    makeZoneBox(tier2Group, -11.2, -0.11, bz, 2.3, 0.22, 1.35, 0xa56946)
    makeZoneBox(tier2Group, -11.2, -0.02, bz, 2.02, 0.08, 1.08, 0x6b4b38)
  }
  for (let i = 0; i < 4; i++) {
    makeZoneBox(tier2Group, 10.6 + (i % 2) * 1.4, -0.19, 10.0 + Math.floor(i / 2) * 1.6, 1.05, 0.04, 0.85, 0xe8dcc4)
  }

  // Tier 3 unlocked visuals: South timber beach deck (해변 데크) + Camping/BBQ stone clearing (캠핑·바비큐 터)
  const tier3Group = new T.Group()
  tier3Group.name = 'yard-tier3-zones'
  tier3Group.visible = false
  scene.add(tier3Group)
  for (let i = 0; i < 6; i++) {
    makeZoneBox(tier3Group, -4.8, -0.175, 16.5 + i * 0.34, 3.1, 0.08, 0.28, i % 2 ? 0xcf8c58 : 0xdf9d66)
  }
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI * 2) / 8
    makeZoneBox(
      tier3Group,
      5.2 + Math.cos(a) * 0.62,
      -0.12,
      17.2 + Math.sin(a) * 0.56,
      0.34,
      0.22,
      0.32,
      i % 2 ? 0x9aa2a8 : 0xb3b8bc,
    )
  }
  makeZoneBox(tier3Group, 5.2, -0.185, 17.2, 1.05, 0.05, 1.05, 0x5c463c)

  // Subtle low corner stakes indicating Tier 2 / Tier 3 expansion zones while locked (non-blocking)
  const tier2Stakes = new T.Group()
  tier2Stakes.name = 'yard-tier2-stakes'
  scene.add(tier2Stakes)
  for (const [sx, sz] of [
    [-9.4, 6.4],
    [-9.4, 15.4],
    [9.4, 6.4],
    [9.4, 15.4],
  ]) {
    makeZoneBox(tier2Stakes, sx, -0.02, sz, 0.14, 0.42, 0.14, 0xb8865c)
    makeZoneBox(tier2Stakes, sx, 0.2, sz, 0.2, 0.08, 0.2, 0xf2e2c4)
  }

  let currentTier: IslandTier = 1
  const syncTierVisuals = (tier: IslandTier) => {
    currentTier = sanitizeIslandTier(tier)
    tier2Group.visible = currentTier >= 2
    tier3Group.visible = currentTier >= 3
    tier2Stakes.visible = currentTier < 2
  }
  syncTierVisuals(1)

  // Dynamic free-placed yardProps 3D layer (reconciled by unique prop id)
  const yardPropsRoot = new T.Group()
  yardPropsRoot.name = 'yard-placed-props'
  scene.add(yardPropsRoot)
  const propMeshes = new Map<string, { item: string; group: T.Group; dispose: () => void }>()

  function buildYardPropMesh(item: string) {
    const group = new T.Group()
    const geos: T.BufferGeometry[] = []
    const mats: T.Material[] = []
    const matPool = new Map<string, T.Material>()
    const part = (
      geo: T.BufferGeometry,
      color: number,
      x: number,
      y: number,
      z: number,
      emissive = false,
    ) => {
      const key = (emissive ? 'e:' : 's:') + color
      let m = matPool.get(key)
      if (!m) {
        m = emissive
          ? new T.MeshBasicMaterial({ color })
          : new T.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0 })
        matPool.set(key, m)
        mats.push(m)
      }
      const mesh = new T.Mesh(geo, m)
      mesh.position.set(x, y, z)
      mesh.castShadow = !emissive
      mesh.receiveShadow = true
      group.add(mesh)
      return mesh
    }
    if (item === 'woodenBench' || item === 'bench') {
      part(new T.BoxGeometry(1.35, 0.12, 0.56), 0xbe7a4c, 0, 0.42, 0)
      part(new T.BoxGeometry(1.35, 0.34, 0.1), 0xaf6847, 0, 0.68, -0.24)
      for (const sx of [-0.52, 0.52]) part(new T.BoxGeometry(0.14, 0.42, 0.48), 0x875038, sx, 0.21, 0)
    } else if (item === 'stoneLantern' || item === 'lantern') {
      part(new T.CylinderGeometry(0.14, 0.2, 0.68, 8), 0x8f969c, 0, 0.34, 0)
      part(new T.BoxGeometry(0.28, 0.26, 0.28), 0xffeb9c, 0, 0.78, 0, true)
      part(new T.ConeGeometry(0.32, 0.22, 6), 0x737b82, 0, 1.0, 0)
    } else if (item === 'flowerArch' || item === 'herbPlanter' || item === 'planter') {
      part(new T.BoxGeometry(1.24, 0.36, 0.72), 0xa86a44, 0, 0.18, 0)
      part(new T.BoxGeometry(1.06, 0.08, 0.56), 0x674736, 0, 0.36, 0)
      for (let i = -2; i <= 2; i++) {
        part(
          new T.SphereGeometry(0.14, 8, 8),
          item === 'herbPlanter' ? (i % 2 ? 0x62a85e : 0x85c46c) : i % 2 ? 0xff93a8 : 0xffe484,
          i * 0.21,
          0.5,
          (i % 2) * 0.08,
        )
      }
    } else if (item === 'parasolTable' || item === 'picnic') {
      part(new T.CylinderGeometry(0.08, 0.08, 1.55, 8), 0x8e593c, 0, 0.78, 0)
      part(new T.CylinderGeometry(0.58, 0.58, 0.1, 14), 0xdead73, 0, 0.56, 0)
      part(new T.ConeGeometry(0.95, 0.34, 10), 0xf0786c, 0, 1.62, 0)
    } else if (item === 'gardenSwing') {
      for (const sx of [-0.68, 0.68]) part(new T.BoxGeometry(0.12, 1.48, 0.14), 0x995d3e, sx, 0.74, 0)
      part(new T.BoxGeometry(1.52, 0.12, 0.14), 0x995d3e, 0, 1.48, 0)
      part(new T.BoxGeometry(0.92, 0.1, 0.42), 0xe2a86b, 0, 0.44, 0)
    } else if (item === 'campTent') {
      part(new T.ConeGeometry(0.96, 1.24, 4), 0xf4e3c6, 0, 0.62, 0)
      part(new T.BoxGeometry(0.38, 0.56, 0.06), 0x734a3c, 0, 0.28, 0.56)
    } else if (item === 'bbqGrill') {
      part(new T.CylinderGeometry(0.42, 0.36, 0.28, 12), 0x4b4e54, 0, 0.68, 0)
      part(new T.CylinderGeometry(0.32, 0.32, 0.06, 12), 0xff8b4a, 0, 0.83, 0, true)
      for (const sx of [-0.22, 0.22]) part(new T.CylinderGeometry(0.04, 0.04, 0.6, 6), 0x3b3d42, sx, 0.3, 0)
    } else if (item === 'beachLounger' || item === 'chair') {
      part(new T.BoxGeometry(0.76, 0.12, 1.38), 0xdfa468, 0, 0.3, 0)
      const back = part(new T.BoxGeometry(0.72, 0.1, 0.52), 0x7ec2d8, 0, 0.48, -0.42)
      back.rotation.x = 0.58
    } else {
      part(new T.BoxGeometry(0.84, 0.56, 0.84), 0xc88a58, 0, 0.28, 0)
      part(new T.SphereGeometry(0.24, 8, 8), 0x72b068, 0, 0.68, 0)
    }
    mergeStaticMeshes(group)
    group.traverse((obj) => {
      if (obj instanceof T.Mesh) geos.push(obj.geometry)
    })
    return {
      group,
      dispose() {
        geos.forEach((g) => g.dispose())
        mats.forEach((m) => m.dispose())
      },
    }
  }

  let dynamicTargets: readonly T.Object3D[] = []
  let focusX = 0
  let focusZ = 5.5

  const clampTarget = (x: number, z: number) => ({
    x: T.MathUtils.clamp(x, -13.2, 13.2),
    z: T.MathUtils.clamp(z, -2.5, 19.2),
  })

  const applyCamera = () => {
    camera.position.set(focusX, 14, focusZ + 20)
    camera.lookAt(focusX, 1.45, focusZ)
    camera.updateMatrixWorld()
  }

  return {
    scene,
    camera,
    exteriorArt,
    light,
    sky,
    tide,
    setHitTargets(targets: readonly T.Object3D[]) {
      dynamicTargets = targets
    },
    hits() {
      return [exteriorArt.doorAnchor, ...dynamicTargets]
    },
    canStand(point: Point) {
      return canWalk('outdoor', 'living', point, true)
    },
    activate(at: Destination) {
      // Snap outdoor camera immediately so the full cottage roof, entrance door, and character are framed without top clipping.
      const clamped = clampTarget(at.x, at.z - 1.1)
      focusX = clamped.x * 0.85
      focusZ = clamped.z
      applyCamera()
    },
    deactivate() {
      // Scene is no longer rendered or raycast while inactive.
    },
    trackCamera(targetX: number, targetZ: number, dt: number, snap = false) {
      const clamped = clampTarget(targetX, targetZ - 1.1)
      const destX = clamped.x * 0.85
      const destZ = clamped.z
      if (snap) {
        focusX = destX
        focusZ = destZ
      } else {
        focusX = T.MathUtils.damp(focusX, destX, 5, dt)
        focusZ = T.MathUtils.damp(focusZ, destZ, 5, dt)
      }
      applyCamera()
    },
    updateLighting(period: Period) {
      if (period === 'night') {
        // Moon high-right: cool silver-blue directional light
        light.position.set(6.5, 10.5, 4.5)
        light.color.setHex(0xb8c8f0)
        light.intensity = 1.05
        sky.color.setHex(0x8899c8)
        sky.groundColor.setHex(0x4b5878)
        sky.intensity = 1.35
      } else if (period === 'dusk') {
        // Low western setting sun: long warm golden-orange shadows
        light.position.set(-10.5, 4.6, 5.5)
        light.color.setHex(0xffb480)
        light.intensity = 1.65
        sky.color.setHex(0xffc9a6)
        sky.groundColor.setHex(0xc4958e)
        sky.intensity = 1.72
      } else {
        // High southeast midday sun: crisp natural shadows
        light.position.set(5, 11.5, 6.5)
        light.color.setHex(0xffebd0)
        light.intensity = 1.95
        sky.color.setHex(0xfff7ea)
        sky.groundColor.setHex(0xd8e5cf)
        sky.intensity = 2
      }
    },
    updateLighthouse(t: number, period: Period, reduced: boolean) {
      const lit = period !== 'day'
      lighthouseRig.visible = lit
      lanternHalo.visible = lit
      if (!lit) {
        lanternLight.intensity = 0
        return
      }
      const night = period === 'night'
      beamMat.opacity = night ? 0.46 : 0.28
      haloMat.opacity = night ? 0.92 : 0.62
      lanternLight.intensity = night ? 3.2 : 1.8
      if (!reduced) {
        lighthouseRig.rotation.y = t * 0.65
      }
    },
    updateWeather(t: number, _dt: number, season: Season, raining: boolean, reduced: boolean) {
      const wind = Math.sin(t * 0.85) * 0.55 + Math.sin(t * 1.9) * 0.22
      puddleGroup.visible = raining
      rainMesh.visible = raining
      const seasonalParticles = !raining && (season === '겨울' || season === '봄')
      flakeMesh.visible = seasonalParticles
      if (raining) {
        for (const r of ripples) {
          const cycle = reduced ? 0.4 : (t * 0.9 + r.phase) % 1
          const s = (0.35 + cycle * 2.2) * r.scale
          r.mesh.scale.set(s, s * 0.65, 1)
        }
        const tilt = -0.14 - wind * 0.1
        for (let i = 0; i < weatherCount; i++) {
          const p = weatherSeeds[i]
          const fall = reduced ? p.y : ((p.y - t * 13 * p.speed) % 11 + 11) % 11
          const drift = reduced ? 0 : wind * (11 - fall) * 0.18
          dummy.position.set(p.x + drift, fall, p.z)
          dummy.rotation.set(0, 0, tilt)
          dummy.scale.setScalar(1)
          dummy.updateMatrix()
          rainMesh.setMatrixAt(i, dummy.matrix)
        }
        rainMesh.instanceMatrix.needsUpdate = true
      } else if (seasonalParticles) {
        flakeMat.color.setHex(season === '봄' ? 0xffc8d8 : 0xffffff)
        for (let i = 0; i < weatherCount; i++) {
          const p = weatherSeeds[i]
          const fallSpeed = season === '봄' ? 1.15 : 1.55
          const fall = reduced ? p.y : ((p.y - t * fallSpeed * p.speed) % 11 + 11) % 11
          const sway = reduced ? 0 : Math.sin(t * 1.4 + p.phase) * 0.65 + wind * 0.8
          dummy.position.set(p.x + sway, fall, p.z)
          dummy.rotation.set(0.3, 0, t * 0.8 + p.phase)
          dummy.scale.setScalar(season === '봄' ? 0.95 : 0.8)
          dummy.updateMatrix()
          flakeMesh.setMatrixAt(i, dummy.matrix)
        }
        flakeMesh.instanceMatrix.needsUpdate = true
      }
    },
    updateIslandTier(tier: IslandTier) {
      const clean = sanitizeIslandTier(tier)
      if (clean !== currentTier) syncTierVisuals(clean)
    },
    syncYardProps(props: readonly YardPlacedProp[] | undefined) {
      const list = Array.isArray(props) ? props : []
      const liveIds = new Set<string>()
      for (const p of list) {
        liveIds.add(p.id)
        let entry = propMeshes.get(p.id)
        if (!entry || entry.item !== p.item) {
          if (entry) {
            yardPropsRoot.remove(entry.group)
            entry.dispose()
          }
          const built = buildYardPropMesh(p.item)
          entry = { item: p.item, ...built }
          propMeshes.set(p.id, entry)
          yardPropsRoot.add(entry.group)
        }
        entry.group.position.set(p.x, -0.2, p.z)
        entry.group.rotation.y = (-p.turn * Math.PI) / 2
      }
      for (const [id, entry] of propMeshes) {
        if (!liveIds.has(id)) {
          yardPropsRoot.remove(entry.group)
          entry.dispose()
          propMeshes.delete(id)
        }
      }
    },
    resize(width: number, height: number) {
      if (!width || !height) return
      const compact = width <= 900 && !(width > height && height <= 550)
      const half = Math.max(6.75, ((compact ? 6.32 : 8.85) * height) / width)
      camera.left = (-half * width) / height
      camera.right = (half * width) / height
      camera.top = half
      camera.bottom = -half
      camera.updateProjectionMatrix()
    },
    dispose() {
      exteriorArt.dispose()
      beamGeo.dispose()
      beamMat.dispose()
      beamTex.dispose()
      haloGeo.dispose()
      haloMat.dispose()
      haloTex.dispose()
      puddleGeo.dispose()
      puddleMat.dispose()
      rippleGeo.dispose()
      rippleMat.dispose()
      rainGeo.dispose()
      rainMat.dispose()
      flakeGeo.dispose()
      flakeMat.dispose()
      zoneGeos.forEach((g) => g.dispose())
      zoneMats.forEach((m) => m.dispose())
      for (const entry of propMeshes.values()) entry.dispose()
      propMeshes.clear()
      light.shadow.dispose()
    },
  }
}
