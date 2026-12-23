import { exploreCamera } from './exploreCamera'
import { coastRadius } from './travelCoast'
import { arrivals } from '../seasonTalk'
import { seasonAt, type Season } from '../garden/gardenLife'
import type { Weather } from './weather'
import {frameCouple,type PhotoPose} from './travelCamera'
import { createAccessories } from '../characters/accessories'
import { moods, destinationFor, type Feeling } from '../feelings'
import { flowerById } from '../garden/flowerCatalog'
import { bouquetImage } from '../garden/flowerArt'
import type { Outfits } from '../shop/wardrobe'
import * as T from 'three'
import { createIsland, iso } from './island'
import { createGardenScene, type GardenHooks, type GardenFrame } from '../garden/gardenScene'
import { createEncounter } from '../encounterScene'
import { idleTogether } from '../characters/idleTogether'
import { firstStroll, handGait, sampleWalk, steer, type HandRoute } from '../characters/handWalk'
import { symbol } from '../characters/actors'
import { affectionLevel, completed, type Game, type Care } from '../game'
import { periodAt, dialogue, type Period } from '../day'
import { contactMap, lighting } from './lighting'
import { skyLight, rimLight } from '../felt'
import { islandRoute } from './islandWalk'
import { bindMovement, destination as walkTarget } from './movement'
import {
  available,
  bench,
  benchWidth,
  benchTop,
  benchFront,
  nearestBench,
  stageBenches,
  bloomTime,
  gardens,
  interact,
  meetingPoint,
  outing,
  seatX,
  walkTo,
  plazas,
  onPlaza,
  type NearbyAction,
} from './nearby'
import {
  limit,
  type Role,
  startPoints,
  species,
  defaultProfiles,
  type Pair,
  type Point,
  type Profiles,
  type RequestData,
} from '../pair'
import { acting, duration, nextMoment, sceneAt, type Moment } from '../moments'
import { poseLibrary, createPaper, storyBook, groundShadow } from '../characters/paper'
import { floorAt } from '../characters/travelFeet'
import { talkPose } from '../characters/talkGaze'
import { dialogueFace, deliveryAt, shyGlance } from '../characters/dialogueArt'
import { figureHeights, isNewAnimal } from '../characters/cast'
import { emptyCampDinnerState, getStageCulinary, type CampDinnerState } from '../cooking/campDinner'
import {
  campAnchorsEqual,
  createCampScene,
  nearestCampTarget,
  type CampInteractTarget,
  type CampScreenAnchor,
} from './campScene'

export function startWorld(
  canvas: HTMLCanvasElement,
  state: () => Game,
  photo: (id: number, url: string) => void,
  arrived: (stage: number) => void,
  controls: HTMLElement,
  move: (point: Point, stage: number) => void,
  onSelect: (role: Role | null) => void,
  onNearby: (options: NearbyAction[]) => void,
  command: (request: RequestData) => void,
  collect: () => boolean,
  onPreview: (modelIndex: number, image: string) => void,
  campHooks?: {
    onInteract: (target: CampInteractTarget) => void
    onAnchors: (anchors: CampScreenAnchor | null) => void
    onHover?: (target: CampInteractTarget | null) => void
    onNearby?: (target: CampInteractTarget | null) => void
  },
) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'default',
  })
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.outputColorSpace = T.SRGBColorSpace
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  // Paper shadows follow the actors separately from the static scenery.
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  const scene = new T.Scene()
  const mist = new T.FogExp2(0xffeddb, 0.0085)
  scene.fog = mist
  const camera = new T.OrthographicCamera(-7, 7, 5, -5, 0.1, 80)
  camera.position.set(14, 14.58, 14)
  camera.lookAt(0, 0.58, 0)
  const sun = new T.DirectionalLight(0xffefd6, 2.28)
  sun.position.set(4, 10, 1)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 18, bottom: -18, near: 1, far: 48 })
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.bias = -0.00035
  sun.shadow.normalBias = 0.028
  sun.shadow.radius = 3.5
  const ambient = skyLight(2.04)
  const rim = rimLight()
  scene.add(ambient, sun, rim)
  let stage = state().queue[0]?.stage ?? state().stage
  let season = seasonAt(Date.now()),
    weather: Weather = '맑음'
  let island = createIsland(stage, false, undefined, season)
  let garden: ReturnType<typeof createGardenScene> | null = null
  let previousZoom = 1
  scene.add(island.land)
  let campDinnerState: CampDinnerState = emptyCampDinnerState()
  let campScene: ReturnType<typeof createCampScene> | null = null
  let lastCampHoverKey = ''
  let lastCampNearbyKey = ''
  let lastCampAnchors: CampScreenAnchor | null = null
  const campTargetKey = (hit: CampInteractTarget | null) =>
    hit ? `${hit.kind}:${'spotId' in hit ? hit.spotId : 'dishId' in hit ? (hit.dishId ?? '') : ''}` : ''
  function syncCampScene() {
    if (campScene && campScene.stage !== stage) {
      scene.remove(campScene.group)
      campScene.dispose()
      campScene = null
      canvas.style.cursor = ''
      lastCampHoverKey = ''
      lastCampNearbyKey = ''
      lastCampAnchors = null
      campHooks?.onHover?.(null)
      campHooks?.onNearby?.(null)
      campHooks?.onAnchors(null)
    }
    if (!campScene) {
      campScene = createCampScene(stage)
      scene.add(campScene.group)
      lastCampAnchors = null
    }
    campScene.updateState(campDinnerState)
    renderer.shadowMap.needsUpdate = true
  }
  syncCampScene()
  function approachCampTarget(target: CampInteractTarget) {
    const role = pair?.role ?? selected ?? 0
    const cfg = getStageCulinary(stage)
    let dest: Point
    if (target.kind === 'table') {
      dest = limit([cfg.tablePos[0], cfg.tablePos[1] + 0.72], stage)
    } else if (target.kind === 'basket') {
      dest = limit([cfg.basketPos[0], cfg.basketPos[1] + 0.64], stage)
    } else {
      const spot = cfg.spots.find((s) => s.id === target.spotId)
      if (!spot) return
      const [su, sv] = spot.mapPosition
      dest = limit([su, sv + 0.64], stage)
    }
    go(dest, role)
  }
  let pair: Pair | null = null
  let profiles = defaultProfiles()
  let paths = startPoints()
  let selected: Role | null = null
  let goals = startPoints()
  const routes: Point[][] = [[], []]
  let local = outing()
  let serverOffset = 0
  let menu: NearbyAction[] = []
  const clock = () => Date.now() + (pair ? serverOffset : 0)
  function options() {
    if (active?.walk && !pair) return ['release', 'hug'] as NearbyAction[]
    const role = pair?.role ?? selected
    if (role === null || !allowed() || active || pair?.proposal || pair?.moment) return []
    const targets = pair?.positions ?? goals
    const arrived = (i: number) => Math.hypot(paths[i][0] - targets[i][0], paths[i][1] - targets[i][1]) < 0.01
    if (!arrived(role)) return []
    const list = available(
      stage,
      paths,
      role,
      pair?.outing ?? local,
      clock(),
      (!pair || pair.partnerWalking) && arrived(1 - role),
    )
    if (
      stage === 0 &&
      actors.every((a, i) => a.seat === 1 && (pair?.outing ?? local).seats[i] !== null) &&
      (!pair || pair.partnerWalking) &&
      readyForPhoto()
    )
      list.push('portrait')
    // Plaza system removed from travel outings for freer, clutter-free exploration.
    return list
  }
  function visitPlaza() {
    if (!allowed() || pair?.proposal || pair?.moment) return
    input.reset()
    if (pair) go([pair.role ? 0.69 : -0.69, 4.42], pair.role)
    else {
      select(selected ?? 0)
      local.seats = [null, null]
      goals = [
        [-0.69, 4.42],
        [0.69, 4.42],
      ]
    }
  }
  function perform(action: NearbyAction) {
    if (active?.walk && !pair) {
      if (action === 'release') {
        stopAction()
        freeze()
        selected ??= 0
        onSelect(selected)
      }
      if (action === 'hug') play('hug', 0, chats, true)
      return
    }
    const role = pair?.role ?? selected
    if (role === null || !options().includes(action)) return
    input.reset()
    silence()
    const data = pair?.outing ?? local
    if (action === 'plaza') return visitPlaza()
    if (action === 'festival') {
      const moment = plazas[stage].moment
      if (pair) command({ action: 'moment', moment, stage, nearby: true })
      else play(moment, 0, chats, true)
      return
    }
    if (action === 'bench' || action === 'garden' || action === 'approach') {
      go(walkTo(action, stage, paths[role], paths[1 - role], data.seats[1 - role], trailCount), role)
    } else if (action === 'hold' || action === 'hug') {
      if (pair) command({ action: 'moment', moment: action, stage, nearby: true })
      else play(action, 0, chats, true)
    } else if (action === 'portrait') return
    else if (pair) command({ action, stage })
    else {
      const previous = local.flower
      if (interact(local, role, action, stage, paths[role], clock()) && action === 'pick' && !collect())
        local.flower = previous
    }
  }
  let sprint = false
  let dragOrigin: Point = [0, 0]
  let pendingDrag: Point | null = null
  let lastDrag = -1
  let trailCount = 0, secretOpen = false
  const allowed = () =>
    !garden && fade < 0 && reward < 0 && (pair ? stage === pair.stage : state().end === null)
  const manualSpeed = [0, 0]
  function freeze() {
    routes[0] = []
    routes[1] = []
    goals = [[...paths[0]], [...paths[1]]]
    manualSpeed[0] = manualSpeed[1] = 0
    sprint = false
    pendingDrag = null
  }
  function select(role: Role | null) {
    if (pair || (role !== null && !allowed())) return
    stopAction()
    silence()
    freeze()
    selected = role
    if (role === null) local.seats = [null, null]
    onSelect(role)
  }
  function go(point: Point, role: Role, run = false) {
    if (active?.walk) {
      if (pair) command({ action: 'handStep', momentId: pair.moment?.id, point })
      else active.walk = steer(active.walk, clock(), point, { place: 'travel', stage, stamps: trailCount })
      return
    }
    excursion = null
    welcomeUntil = 0
    if (pair) {
      if (role === pair.role) move(point, stage)
      return
    }
    if (active || selected !== role) select(role)
    local.seats[role] = null
    if (speaking >= 0) silence()
    goals[role] = walkTarget(point, goals[1 - role], paths[role], stage, trailCount)
    sprint = run
  }
  const input = bindMovement(controls, {
    allowed,
    paired: () => pair?.role,
    select,
    stop: freeze,
    quick(code) {
      const action = code === 'KeyH' ? 'hug' : menu.find((a) => ['sit', 'stand', 'pick', 'hold'].includes(a))
      if (action) perform(action)
    },
    nudge([dx, dy], distance, run) {
      if (active?.walk) {
        const [x, z] = sampleWalk(active.walk, clock()).center
        const lead = Math.max(distance, pair ? 0.55 : 0.24)
        go([x + dx * lead, z + dy * lead], pair?.role ?? 0)
        return
      }
      const role = pair?.role ?? selected ?? 0
      const [u, v] = pair?.positions[role] ?? paths[role]
      go([u + dx * distance, v + dy * distance], role, run)
    },
    drag(role, [dx, dy], first) {
      if (first) {
        const p=active?.walk ? sampleWalk(active.walk, clock()).center : paths[role]
        dragOrigin=[p[0]-(camera.left+camera.right)/2,p[1]-(originTop-camera.top)*Math.sqrt(3)]
      }
      const scale = (camera.top - camera.bottom) / (canvas.clientHeight * camera.zoom)
      const point: Point = [dragOrigin[0] + (camera.left+camera.right)/2 + dx * scale, dragOrigin[1] + (originTop-camera.top+dy * scale) * Math.sqrt(3)]
      if (pair) pendingDrag = point
      else go(point, role)
    },
  })
  const ray = new T.Raycaster(),
    ground = new T.Plane(new T.Vector3(0, 1, 0), 0)
  function step(e: MouseEvent) {
    if (!allowed() || document.querySelector('dialog[open], :popover-open')) return
    const rect = canvas.getBoundingClientRect()
    const pos = new T.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((e.clientY - rect.top) / rect.height) * 2,
    )
    ray.setFromCamera(pos, camera)
    if (campScene && !active?.walk) {
      const campHit = campScene.pick(ray)
      if (campHit) {
        input.reset()
        pendingDrag = null
        approachCampTarget(campHit)
        campHooks?.onInteract(campHit)
        return
      }
    }
    const hit = ray.ray.intersectPlane(ground, new T.Vector3())
    if (hit) {
      input.reset()
      pendingDrag = null
      const role = pair?.role ?? selected ?? 0
      const u = (hit.x - hit.z) * Math.SQRT1_2,
        v = (hit.x + hit.z) * Math.SQRT1_2
      const kind=stage===0?'park':stage===1?'river':'beach'
      if(Math.hypot(u,v)>coastRadius(kind,Math.atan2(v,u))+.3)return
      if (active?.walk) return go([u, v], role)
      const [gu, gv] = gardens[stage]
      // A click on a raised prop projects beyond its base on the ground plane.
      const hitBench = (stageBenches[stage] ?? []).find(
        (b) => Math.abs(u - b[0]) < benchWidth / 2 && v < b[1] + 0.52 && v > b[1] - 2.2,
      )
      const place = hitBench
        ? 'bench'
        : Math.abs(u - gu) < 0.4 && v >= gv - 1.17 && v < gv + 0.25
          ? 'garden'
          : null
      const other = 1 - role
      go(
        hitBench
          ? walkTo('bench', stage, hitBench, paths[other], (pair?.outing ?? local).seats[other], trailCount)
          : place
            ? walkTo(place, stage, paths[role], paths[other], (pair?.outing ?? local).seats[other], trailCount)
            : [u, v],
        role,
      )
    }
  }
  canvas.addEventListener('click', step)
  function onPointerMove(e: PointerEvent) {
    if (!campScene || !allowed() || document.querySelector('dialog[open], :popover-open')) {
      if (lastCampHoverKey) {
        lastCampHoverKey = ''
        campScene?.setHover(null)
        canvas.style.cursor = ''
        campHooks?.onHover?.(null)
      }
      return
    }
    const rect = canvas.getBoundingClientRect()
    const pos = new T.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((e.clientY - rect.top) / rect.height) * 2,
    )
    ray.setFromCamera(pos, camera)
    const hit = campScene.pick(ray)
    const key = campTargetKey(hit)
    if (key !== lastCampHoverKey) {
      lastCampHoverKey = key
      campScene.setHover(hit)
      canvas.style.cursor = hit ? 'pointer' : ''
      campHooks?.onHover?.(hit)
    }
  }
  canvas.addEventListener('pointermove', onPointerMove)

  const foot = new T.CircleGeometry(1, 48)
  const contact = contactMap()
  const bookMap = storyBook()
  const poses = poseLibrary()
  poses.preload('walk')
  poses.preload('jump')
  for (const id of species) poses.get(id + '-sit')
  let disposed = false
  // Both members may choose the same species. Share textures, never pose state.
  const sheets = species.map(async (id, index) => {
    const sheet = await poses.actorSheet(id)
    if (!disposed) onPreview(index, sheet.src)
    return sheet
  })
  const accessories = createAccessories(scene, contact)
  function readyForPhoto() {
    return actors.every((a) => a.paper && a.button.dataset.renderer !== 'loading' && a.gear.ready())
  }
  const actors = profiles.map((_, i) => {
    const shadow = new T.Mesh(
      foot,
      new T.MeshBasicMaterial({ map: contact, transparent: true, depthWrite: false, toneMapped: false }),
    )
    shadow.rotation.set(-Math.PI / 2, 0, Math.PI / 4)
    shadow.visible = false
    scene.add(shadow)
    const pads = [0, 1].map(() => {
      const pad = new T.Mesh(foot, shadow.material.clone())
      pad.rotation.copy(shadow.rotation)
      pad.scale.set(0.24, 0.19, 1)
      pad.visible = false
      scene.add(pad)
      return pad
    })
    const button = controls.querySelectorAll('button')[i]
    return {
      gear: accessories.actor(),
      pads,
      shadow,
      button,
      sign: i * 2 - 1,
      generation: 0,
      seat: 0,
      seatX: 0,
      seatFront: benchFront,
      bubble: button.querySelector('span')!,
      paper: null as ReturnType<typeof createPaper> | null,
    }
  })
  async function dress(index: number, modelIndex: number) {
    const actor = actors[index]
    const speciesId = species[modelIndex]
    poses.get(isNewAnimal(speciesId) ? 'cozy' : speciesId + '-sofa')
    const generation = ++actor.generation
    actor.button.dataset.renderer = 'loading'
    const sheet = await sheets[modelIndex]
    if (disposed || generation !== actor.generation) return
    actor.paper?.dispose()
    const doll = createPaper(
      sheet,
      figureHeights[species[modelIndex]],
      camera,
      bookMap,
      species[modelIndex],
      poses,
    )
    doll.mesh.material.color.setHex(lighting[period].tint)
    actor.paper = doll
    scene.add(doll.root)
    actor.shadow.visible = true
    actor.button.dataset.species = species[modelIndex]
    actor.button.dataset.renderer = sheet.kind
  }
  actors.forEach((_, index) => void dress(index, index))
  let period: Period = periodAt(Date.now())
  function setTime(time: Period) {
    period = time
    const l = lighting[time]
    ambient.intensity = l.ambient
    sun.color.setHex(l.sun)
    const overcast = weather !== '맑음'
    sun.intensity = l.key * (overcast ? 0.68 : 1)
    mist.density = overcast ? 0.015 : 0.0085
    if (overcast) sun.color.lerp(new T.Color(0xcce3ff), 0.42)
    rim.color.setHex(l.rim)
    rim.intensity = l.edge
    mist.color.setHex(l.mist)
    renderer.toneMappingExposure = l.exposure
    if (time === 'day') sun.position.set(5, 11, 2)
    if (time === 'dusk') sun.position.set(-10, 4.2, -10)
    if (time === 'night') sun.position.set(3, 8, 6)
    // Physically consistent directional shadows: crisp in clear daylight/sunset, softened off in overcast rain/snow or dark night.
    sun.castShadow = !overcast && time !== 'night'
    renderer.shadowMap.needsUpdate = true
    actors.forEach(({ paper }) => paper?.mesh.material.color.setHex(l.tint))
  }
  setTime(period)
  const icons = [symbol(), symbol(true)]
  const bouquetLoader = new T.TextureLoader()
  let paintedFlower: string | undefined
  let corsage = bouquetLoader.load('/characters/bouquet.svg')
  corsage.colorSpace = T.SRGBColorSpace
  const bouquet = new T.Sprite(
    new T.SpriteMaterial({
      map: corsage,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      toneMapped: false,
    }),
  )
  bouquet.renderOrder = 3
  bouquet.visible = false
  scene.add(bouquet)
  const hearts = Array.from({ length: 8 }, (_, i) => {
    const m = new T.Sprite(
      new T.SpriteMaterial({ map: icons[i % 3 === 2 ? 1 : 0], depthWrite: false, toneMapped: false }),
    )
    m.renderOrder = 6
    scene.add(m)
    return m
  })
  let zoom = 1,
    desiredZoom = 1
  const tracking=exploreCamera()
  const reduceTravelMotion=window.matchMedia('(prefers-reduced-motion: reduce)')
  let originTop = 0,
    viewW = 0,
    viewH = 0,
    viewTop = 0
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    viewW = w
    viewH = h
    viewTop = canvas.offsetTop
    const mobile = window.innerWidth <= 760
    const scale = mobile ? Math.min(w / 10.6, (h - 148) / 8.7) : Math.min(w / 15.8, (h - 118) / 9.8)
    camera.left = (-w * 0.5) / scale
    camera.right = -camera.left
    const middle = h * 0.5 - 0.08 * scale
    camera.top = originTop = middle / scale
    camera.bottom = camera.top - h / scale
    if (garden) {
      const compact = w <= 960
      const k = Math.min(w / 11.8, (h - (compact ? 315 : 170)) / 8.95)
      camera.right = w / (2 * k)
      camera.left = -camera.right
      camera.top = (h * 0.5 - (compact ? 24 : 14)) / k
      camera.bottom = camera.top - h / k
    }
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6, 2200 / w))
    renderer.setSize(w, h, false)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()
  function adjust(amount: number) {
    desiredZoom = amount === 0 ? 1 : T.MathUtils.clamp(desiredZoom + amount, garden ? 0.78 : 0.4, 1.75)
  }
  function wheel(e: WheelEvent) {
    e.preventDefault()
    adjust(-Math.sign(e.deltaY) * 0.085)
  }
  canvas.addEventListener('wheel', wheel, { passive: false })
  controls.addEventListener('wheel', wheel, { passive: false })

  // Render the same scene with a photo-safe framing, independent of screen shape and player zoom.
  const photoCam = camera.clone()
  Object.assign(photoCam, { left: -7.38, right: 7.38, top: 6.2, bottom: -6.2, zoom: 1 })
  photoCam.updateProjectionMatrix()
  const portraitCam = photoCam.clone()
  const [bx, bz] = iso(bench[0], benchFront)
  portraitCam.position.add(new T.Vector3(bx, 0.79, bz))
  portraitCam.zoom = 2.45
  portraitCam.updateProjectionMatrix()
  function snapshot(portrait = false, framing?: T.OrthographicCamera) {
    const size = renderer.getSize(new T.Vector2())
    const dpr = renderer.getPixelRatio()
    renderer.setPixelRatio(1)
    renderer.setSize(640, 538, false)
    // Preserve the familiar postcard framing unless a walker would be cropped.
    if (!portrait && !framing) {
      const [[u1, v1], [u2, v2]] = paths
      const wide = Math.max(Math.abs(u1), Math.abs(u2)) > 6.35 || Math.max(v1, v2) > 9
      photoCam.position.copy(camera.position)
      photoCam.zoom = 1
      if (wide) {
        const [x, z] = iso((u1 + u2) / 2, (v1 + v2) / 2)
        photoCam.position.add(new T.Vector3(x, 0, z))
        photoCam.zoom = Math.min(1, 14.76 / (Math.abs(u1 - u2) + 3))
      }
      photoCam.updateProjectionMatrix()
    }
    renderer.render(scene, framing ?? (portrait ? portraitCam : photoCam))
    const out = document.createElement('canvas')
    out.width = 640
    out.height = 538
    const ctx = out.getContext('2d')!
    const sky = ctx.createLinearGradient(0, 0, 0, 538)
    const [top, bottom] = lighting[period].sky
    sky.addColorStop(0, period === 'day' && stage === 2 ? '#f2bfd0' : top)
    sky.addColorStop(1, bottom)
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, 640, 538)
    if (period === 'night') {
      ctx.fillStyle = '#fff5cb'
      for (let i = 1; i < 80; i++) ctx.fillRect((i * 157) % 640, (i * i * 59) % 355, (i % 3) + 1, (i % 3) + 1)
    }
    ctx.drawImage(canvas, 0, 0)
    renderer.setPixelRatio(dpr)
    renderer.setSize(size.x, size.y, false)
    return out.toDataURL('image/webp', 0.78)
  }
  const timer = new T.Timer()
  timer.connect(document)
  let t = 0,
    reward = -1,
    fade = -1,
    landed = 0,
    lastShot = -1
  let sit = 0
  let active: {
    walk?: HandRoute
    name: Moment
    start: number
    from: Point[]
    seed: number
    center?: Point
    bouquetFrom?: Role
  } | null = null
  let nextAt = 5,
    automatic = 0,
    chats = 0
  let feelings: Feeling[] = []
  let quiet = false,
    paused = false,
    online = false,
    walking = false,
    welcomeUntil = 0,
    lastWelcome = -100
  let explored = '',
    excursion: { kind: 'welcome' | 'favorite'; until: number; targets: (Point | null)[] } | null = null
  function stopAction() {
    excursion = null
    if (active) actors.forEach(({ bubble }) => (bubble.textContent = ''))
    active = null
    nextAt = t + 5
  }
  function play(
    name: Moment,
    age = 0,
    seed = chats,
    nearby = false,
    bouquetFrom?: Role,
    automaticAction = false,
  ) {
    if (!pair && (state().end !== null || fade >= 0 || reward >= 0)) return false
    input.reset()
    excursion = null
    welcomeUntil = 0
    if (!pair && bouquetFrom === undefined) local.seats = [null, null]
    if (name === 'talk') chats++
    silence()
    poses.preload(
      name,
      profiles.map((p) => p.species),
    )
    active = {
      walk:
        name === 'hold' && !automaticAction
          ? (pair?.moment?.walk ??
            firstStroll(nearby ? meetingPoint(...paths, stage, trailCount) : [0, 0.62], clock() + 2000, {
              place: 'travel',
              stage,
              stamps: trailCount,
            }))
          : undefined,
      name,
      bouquetFrom,
      center: nearby ? meetingPoint(...(pair?.positions ?? paths), stage, trailCount) : undefined,
      start: (pair ? performance.now() / 1000 : t) - age,
      from: paths.map(([u, v]) => [u, v]),
      seed,
    }
    return true
  }
  let speaking = -1,
    saidAt = 0
  let caring: Care | undefined
  const counts = new Map<string, number>()
  function silence() {
    speaking = -1
    caring = undefined
    actors.forEach(({ bubble }) => (bubble.textContent = ''))
  }
  function respond(index: number, care?: Care, level = 1) {
    if (fade >= 0 || reward >= 0) return false
    if (!pair) stopAction()
    if (active) return false
    const g = state()
    const focus = !pair && g.end !== null
    const profile = profiles[index]
    const key = [index, profile.personality, focus, stage, period, season].join('-')
    const n = counts.get(key) ?? 0
    counts.set(key, n + 1)
    silence()
    speaking = index
    saidAt = t
    caring = care
    const reactions = {
      pet: level > 1 ? '네 손길이 제일 좋아!' : '한 번 더 쓰다듬어 줘!',
      snack: level > 1 ? '다음엔 같이 나눠 먹자!' : '냠냠, 맛있다!',
      hello: level > 1 ? '오늘도 네가 올 줄 알았어!' : '반가워, 잘 왔어!',
    }
    actors[index].bubble.textContent = care
      ? reactions[care]
      : dialogue(
          stage,
          species.indexOf(profile.species),
          period,
          focus,
          n,
          completed(g).length + g.sessions,
          profile.personality,
          season,
        )
    return true
  }
  const projected = new T.Vector3()
  let wasFocused = false
  let travelIdle = idleTogether('travel')
  function pose(dt: number, focus: boolean) {
    if (wasFocused !== focus) silence()
    wasFocused = focus
    const elapsed = t - saidAt
    if (elapsed > 3.2 && speaking >= 0) silence()
    const happy = reward >= 0
    const relax = focus && !happy
    if (focus || happy || fade >= 0) stopAction()
    const free =
      !quiet &&
      !paused &&
      !focus &&
      !happy &&
      fade < 0 &&
      !active &&
      !pair?.proposal &&
      selected === null &&
      !document.querySelector('dialog[open],:popover-open,input:focus,textarea:focus')
    if (excursion && (!free || t > excursion.until)) excursion = null
    const key = stage + '-' + profiles.map((p) => p.species).join('-')
    if (
      free &&
      !excursion &&
      speaking < 0 &&
      welcomeUntil > t &&
      !pair?.outing.seats.some((s) => s !== null)
    ) {
      const center = pair ? meetingPoint(...pair.positions, stage, trailCount) : [0, 0.45]
      excursion = {
        kind: 'welcome',
        until: t + 3.4,
        targets: [
          [-0.8 + center[0], Math.min(1.7, center[1] + 0.76)],
          [0.8 + center[0], Math.min(1.7, center[1] + 0.76)],
        ],
      }
      welcomeUntil = 0
      lastWelcome = t
      nextAt = t + 6
    } else if (
      free &&
      !pair &&
      !excursion &&
      speaking < 0 &&
      explored !== key &&
      t > 0.65 &&
      actors.every((a) => a.paper)
    ) {
      explored = key
      const targets = profiles.map((p, i) => destinationFor(p, stage, i))
      if (targets.some(Boolean)) excursion = { kind: 'favorite', until: t + 2.5, targets }
    }
    const ready = free && !pair && speaking < 0 && t >= nextAt && !excursion
    const spontaneous = travelIdle(dt, ready && !reduceTravelMotion.matches &&
      actors.every(a => a.paper) && local.seats.every(s => s === null), poses, profiles, paths)
    if (ready && !spontaneous) {
      const mood = feelings[Math.floor(automatic / 3) % 2]?.mood
      const choice =
        automatic % 3 === 1 && mood ? moods[mood].action : nextMoment(automatic, period === 'night')
      automatic++
      play(choice, 0, chats, false, undefined, true)
    }
    const elapsedAction = active ? (pair ? performance.now() / 1000 : t) - active.start : 0
    const age = active?.walk ? Math.min(2.4, elapsedAction) : elapsedAction
    if (active && age >= duration[active.name]) stopAction()
    const giver = active?.bouquetFrom
    const manual = !pair && selected !== null && !relax && !happy && (!active || giver !== undefined)
    const cue =
      active && giver === undefined
        ? sceneAt(
            active.name,
            age,
            stage,
            profiles,
            active.seed,
            season,
            active.from[0][0] <= active.from[1][0] ? 0 : 1,
          )
        : null
    const hands = active?.walk && age >= 2 ? sampleWalk(active.walk, clock()) : undefined
    const center = hands?.center ?? active?.center
    const outingState = pair?.outing ?? local
    const flower = outingState.flower
    const since = flower ? Math.max(0, clock() - flower.at) / 1000 : bloomTime / 1000
    const affection = cue?.affection
    const embrace = affection?.embrace ? poses.contact(affection.embrace) : undefined
    const mirrored = !!embrace && !!affection && 'mirrored' in affection && affection.mirrored
    const walkingPair = active?.walk && cue?.contact && poses.contact(profiles[0].species + '-stroll-front')
    const talking = cue?.name === 'talk' && cue.contact && !cue.clasp
    const talkCue = talking && cue
      ? {
          active: true,
          beat: cue.speechBeat,
          span: duration.talk - 1.95,
          turn: cue.turn,
          speaker: cue.speaker,
          left: cue.left,
          time: t,
          reduced: reduceTravelMotion.matches,
        }
      : null
    const talkStates = talkCue ? ([talkPose(talkCue, 0), talkPose(talkCue, 1)] as const) : null
    const dialogueReady = talking && poses.contact('bear-dialogue-neutral')
    const joint = walkingPair || dialogueReady
      ? undefined
      : (embrace ??
        (cue?.frame && actors.every((a) => a.button.dataset.renderer === 'paper')
          ? poses.get(cue.frame)
          : undefined))
    const ease = 1 - Math.exp(-dt * 6)
    sit += ((relax ? 1 : 0) - sit) * ease
    const yTop = 1.89 - 0.15 * sit
    const pixels = (viewH * camera.zoom) / (camera.top - camera.bottom)
    const w = viewW,
      h = viewH,
      yOffset = viewTop
    actors.forEach(({ paper, shadow, sign, button }, i) => {
      if (!paper) return
      const pt = paths[i]
      const idle = spontaneous?.(i)
      const target = excursion?.targets[i]
      const mood = feelings[i]?.mood ?? 'peaceful'
      const welcome = excursion?.kind === 'welcome'
      const previousU = pt[0]
      const previousV = pt[1]
      const role = cue ? acting(cue, i) : null
      if (idle || cue || target || !(manual || pair)) routes[i] = []
      let running = false
      if (idle) {
        pt[0] = idle.x
        pt[1] = idle.z
      } else if (cue && active) {
        const goal = cue.target(i)
        if (center) {
          goal[0] += center[0]
          goal[1] = center[1]
        }
        const origin = active.from[i]
        for (let axis = 0; axis < 2; axis++) {
          const home = pair
            ? pair.positions[i][axis]
            : selected !== null
              ? goals[i][axis]
              : axis === 0
                ? sign * 0.95
                : 0.45
          const start = T.MathUtils.lerp(origin[axis], goal[axis], cue.approach)
          pt[axis] = T.MathUtils.lerp(start, home, cue.release)
        }
        // Use separate lanes when the illustration needs the opposite seat order.
        if (cue.left === (active.from[0][0] < active.from[1][0] ? 1 : 0))
          pt[1] += sign * 0.56 * Math.sin(Math.PI * (cue.approach + cue.release))
        running = cue.name === 'run' && age > 0.8 && age < duration.run - 0.6
        const text = cue.speaker === i ? cue.line : ''
        if (actors[i].bubble.textContent !== text) actors[i].bubble.textContent = text
      } else {
        const goal: Point =
          target ??
          pair?.positions[i] ??
          (manual ? goals[i] : [sign * (happy ? 0.854 : relax ? 0.88 : 0.95), relax || happy ? 0.52 : 0.45])
        let next = goal
        if (!target && (manual || pair)) {
          let route = routes[i]
          const end = route[route.length - 1]
          if (!end || end[0] !== goal[0] || end[1] !== goal[1])
            route = routes[i] = islandRoute([...pt], goal, stage).slice(1)
          if (route.length > 1 && Math.hypot(route[0][0] - pt[0], route[0][1] - pt[1]) < 0.001) route.shift()
          next = route[0] ?? pt
        }
        const [u, v] = next
        const dx = u - pt[0],
          dy = v - pt[1],
          distance = Math.hypot(dx, dy)
        if (distance > 0) {
          running = !!target || distance > 1.05 || (manual && sprint && selected === i)
          const desired = happy ? 5.5 : running ? (pair ? 3.55 : 4.1) : pair || manual ? 2.55 : 1.62
          const speed =
            manual && selected === i && !happy
              ? (manualSpeed[i] = T.MathUtils.damp(manualSpeed[i], desired, 18, dt))
              : desired
          const ratio = Math.min(1, (dt * speed) / distance)
          pt[0] += dx * ratio
          pt[1] += dy * ratio
        } else if (manual && selected === i) {
          manualSpeed[i] = T.MathUtils.damp(manualSpeed[i], 0, 22, dt)
        }
      }
      const speed = Math.hypot(pt[0] - previousU, pt[1] - previousV) / Math.max(dt, 0.001)
      const moving = speed > 0.16 && !cue?.contact && !role?.pose && !relax && (!happy || reward < 0.52)
      const seat = !cue && !happy && !relax && (stageBenches[stage]?.length ?? 0) > 0 ? outingState.seats[i] : null
      const actor = actors[i]
      if (seat !== null) {
        const b = nearestBench(stage, pt) ?? bench
        actor.seatX = seatX(seat, b)
        actor.seatFront = b[1] + 0.38
      }
      // Line up with the free seat before climbing; reverse the same arc on the way down.
      const lateral = actor.seatX - pt[0]
      const approach = Math.abs(lateral) / 3.5
      const seatTime = approach + 0.46
      actor.seat = T.MathUtils.clamp(actor.seat + ((seat !== null ? 1 : -1) * dt) / seatTime, 0, 1)
      const phase = actor.seat * seatTime
      const seated = T.MathUtils.smoothstep(phase, approach, seatTime)
      const resting = seated > 0.48
      const elevation = (benchTop - 0.055) * seated + 0.18 * Math.sin(Math.PI * seated)
      const u = pt[0] + lateral * T.MathUtils.smoothstep(phase, 0, approach + 0.1)
      const v = T.MathUtils.lerp(pt[1], actor.seatFront, seated)
      const [x, z] = iso(u, v)
      const picking = !cue && !happy && !relax && flower?.role === i && since < 1.1 && !moving && !seated
      const a = reward - i * 0.064
      const prep = happy ? Math.sin(Math.PI * T.MathUtils.clamp((a - 0.52) / 0.24, 0, 1)) : 0
      const air = happy ? T.MathUtils.clamp((a - 0.76) / 0.68, 0, 1) : 0
      const altitude = air * 4 * (1 - air)
      const land = happy ? Math.sin(Math.PI * T.MathUtils.clamp((a - 1.44) / 0.22, 0, 1)) : 0
      const greeting = speaking === i && !happy && elapsed < 1.55
      const settled = !!target && !moving
      const ambient =
        !cue &&
        !manual &&
        !moving &&
        !happy &&
        !relax &&
        !active &&
        !paused &&
        !quiet &&
        speaking < 0 &&
        !pair?.proposal &&
        seated === 0
      const expression =
        ambient && (settled || (t + 2 * i) % 7 < 1.7) ? (welcome ? 'wave' : moods[mood].pose) : undefined
      const activity = idle?.action ?? (target ? excursion!.kind : '')
      if (button.dataset.autonomy !== activity) button.dataset.autonomy = activity
      if (button.dataset.mood !== mood) button.dataset.mood = mood
      if (!cue && speaking < 0 && !active && giver === undefined) {
        const line =
          settled && (!welcome || i === 0) ? (welcome ? '왔구나! 보고 싶었어!' : arrivals[season][stage]) : ''
        if (actors[i].bubble.textContent !== line) actors[i].bubble.textContent = line
      }
      const care = greeting ? caring : undefined
      const pose =
        care === 'pet'
          ? 'heart'
          : care === 'hello'
            ? 'wave'
            : care === 'snack'
              ? elapsed < 0.85
                ? 'clap'
                : 'laugh'
              : (role?.pose ?? expression)
      const breath = reduceTravelMotion.matches ? 0 : 0.011 * Math.sin(t * 3.1 + i * 1.9)
      const scale = 1 + breath - 0.075 * prep + 0.045 * altitude - 0.055 * land
      const vx = (pt[0] - previousU) / Math.max(dt, 0.001)
      const steering = cue?.steering ?? (manual || !!target || (!!pair && !happy))
      const id = profiles[i].species
      const onLeft = cue?.left === i
      const talkState = talkStates ? talkStates[i] : undefined
      const jointLeftTalk = joint && talkStates && cue ? talkStates[cue.left] : undefined
      const jointRightTalk = joint && talkStates && cue ? talkStates[1 - cue.left] : undefined
      const reduced = reduceTravelMotion.matches
      const isSpeaker = cue?.speaker === i
      const turnAge = talkCue ? talkCue.beat - talkCue.turn * 2.4 : 0
      if (dialogueReady && cue && talkState) {
        const glance = shyGlance(cue.line, isSpeaker, turnAge, reduced)
        talkState.look = T.MathUtils.lerp(talkState.look, onLeft ? -0.92 : 0.92, glance)
        talkState.headTurn *= 1 - 1.6 * glance
        talkState.nod *= 1 - glance
      }
      const { lift, motion, stretch, artHeight, frame, art, support, expression: liveExpression } = paper.update({
        travel: !idle && !actor.seat && (!cue || walkingPair) && !relax && !happy && !greeting
          ? { x, z, stage, moving: walkingPair ? !!hands?.moving : moving }
          : undefined,
        running,
        pose: resting
          ? 'sit'
          : giver !== undefined
            ? i === giver || age > 2.5
              ? 'heart'
              : 'clap'
            : picking
              ? since < 0.44
                ? 'crouch'
                : 'heart'
              : pose,
        gesture: affection?.poses[onLeft ? 0 : 1],
        embraceSide: embrace ? (onLeft !== mirrored ? 'hugLeft' : 'hugRight') : undefined,
        mirrorEmbrace: mirrored,
        sofa: resting,
        inward: resting ? false : walkingPair || affection || talking ? !onLeft : undefined,
        lean:
          giver !== undefined
            ? (i === giver ? -1 : 1) * 0.06 * Math.sin(age * 4)
            : picking
              ? Math.sin(Math.min(1, since / 0.62) * Math.PI) * (pt[0] < gardens[stage][0] ? -0.21 : 0.21)
              : care === 'pet'
                ? 0.13 * Math.sin(elapsed * 5)
                : care === 'hello'
                  ? 0.08 * Math.sin(elapsed * 10)
                  : talking && reduced
                    ? 0
                    : role?.lean,
        extraLift: care === 'snack' ? 0.09 * Math.abs(Math.sin(elapsed * 8)) : role?.lift,
        joint,
        jointLean:
          joint && cue
            ? cue.name === 'talk'
              ? 0
              : 0.033 * Math.sin(age * 3)
            : undefined,
        jointScale: joint
          ? cue?.name === 'talk'
            ? reduced
              ? 1
              : 1 + 0.005 * Math.sin(age * 2.1)
            : 1 +
              0.014 * Math.sin(age * 4) -
              0.046 * Math.sin(Math.PI * T.MathUtils.clamp(((cue?.beat ?? 0) - 0.8) / 0.35, 0, 1))
          : undefined,
        talk: joint ? jointLeftTalk : talkState,
        dialogue: dialogueReady && cue ? dialogueFace(cue.line, isSpeaker, turnAge, reduced) : undefined,
        delivery: dialogueReady && cue ? deliveryAt(cue.line, isSpeaker, turnAge, reduced) : undefined,
        rightInPair: !!joint && !onLeft,
        partnerTalk: joint ? jointRightTalk : undefined,
        reduced,
        time: t + i * 0.6,
        dt,
        moving: actor.seat ? phase < approach : moving,
        mood,
        partnerX: paths[1-i][0]-pt[0],
        speed: !cue && !actor.seat ? speed : undefined,
        heading: steering && Math.abs(vx) >= speed * 0.3 ? vx : 0,
        manual: manual && selected === i,
        depth: !cue ? (pt[1] - previousV) / Math.max(dt, 0.001) : undefined,
        straight: !cue && steering && Math.abs(vx) < speed * 0.3,
        focus: relax,
        scale:
          talking && reduced
            ? 1
            : affection && role
              ? role.scale
              : scale * (role?.scale ?? 1),
        jump: altitude,
        greeting: greeting && !care && !actor.seat ? elapsed : -1,
        ...(walkingPair ? handGait(hands) : {}),
        ...(cue?.clasp ? { jointScale: 1, jointLean: 0 } : {}),
        ...idle?.motion,
      })
      paper.root.position.set(x, lift + elevation, z)
      if (support) {
        if (!reduceTravelMotion.matches && support.landed && support.point.y === 0)
          island.stamp?.(support.point.x, support.point.z, support.dirX, support.dirZ)
      } else if (!reduceTravelMotion.matches && !actor.seat && (moving || walkingPair)) {
        const [dx, dz] = iso(pt[0] - previousU, pt[1] - previousV)
        island.step?.(i, x, z, dx, dz)
      }
      // A two-person illustration replaces both planes only during contact.
      // Their individual foot anchors, click targets and shadows stay in place.
      paper.root.visible = !joint || cue?.left === i
      if (joint) {
        const [cx, cz] = iso(center?.[0] ?? 0, pt[1])
        paper.root.position.set(cx, lift, cz)
      }
      // Order the whole cutout and its book as one unit when paths overlap.
      paper.mesh.renderOrder = 2 + v * 0.1 + (affection && cue?.name === 'kiss' && onLeft ? 0.01 : 0)
      paper.book.renderOrder = paper.mesh.renderOrder + 0.001
      const wearingHat = actors[i].gear.animate(
        paper,
        joint && cue ? actors[cue.left].paper!.cutout : paper.cutout,
        id,
        art,
        giver !== undefined ? 'gift' : cue?.contact ? cue.name : motion,
        joint && cue ? (i === cue.left ? -1 : 1) : sign,
        x,
        z,
        lighting[period].tint,
        button,
      )
      button.dataset.motion =
        giver !== undefined ? 'bouquet' : cue?.contact ? cue.name : picking ? 'pick' : motion
      button.toggleAttribute('data-flower', flower?.role === i && since < 2.1)
      if (!frame.startsWith('data:') && button.dataset.frame !== frame) button.dataset.frame = frame
      button.dataset.action = active?.name ?? ''
      if (talkState) {
        const activeLook = joint && cue ? (i === cue.left ? liveExpression.look : liveExpression.partnerLook) : liveExpression.look
        const activeNod = joint && cue ? (i === cue.left ? liveExpression.nod : liveExpression.partnerNod) : liveExpression.nod
        const activeBlink = joint && cue ? (i === cue.left ? liveExpression.blink : liveExpression.partnerBlink) : liveExpression.blink
        button.dataset.gaze = activeLook > 0.08 ? 'right' : activeLook < -0.08 ? 'left' : ''
        button.dataset.talkRole = talkState.role
        if (activeNod > 0.12) button.dataset.nod = '1'
        else delete button.dataset.nod
        if (activeBlink > 0.15) button.dataset.blink = '1'
        else delete button.dataset.blink
      } else {
        if (button.dataset.gaze) delete button.dataset.gaze
        if (button.dataset.talkRole) delete button.dataset.talkRole
        if (button.dataset.nod) delete button.dataset.nod
        if (button.dataset.blink) delete button.dataset.blink
      }
      if (active?.walk || manual || pair) button.dataset.position = pt.map((n) => n.toFixed(3)).join(',')
      else if (button.dataset.position) delete button.dataset.position
      if (giver !== undefined)
        button.querySelector('span')!.textContent =
          i === giver && age < 2.45
            ? '널 위해 만들었어!'
            : i !== giver && age > 2.55
              ? '고마워, 정말 예쁘다!'
              : ''
      projected.set(x, lift + elevation, z).project(camera)
      const left = ((projected.x + 1) * w) / 2
      const bottom = yOffset + ((1 - projected.y) * h) / 2
      button.style.translate = left + 'px ' + bottom + 'px'
      const nextWidth =
        Math.max(45, Math.ceil(pixels * (joint ? 1.04 : motion === 'sleep' ? 1.65 : paper.width * 0.92))) + 'px'
      if (button.style.width !== nextWidth) button.style.width = nextWidth
      const nextHeight =
        Math.max(50, Math.ceil(pixels * (artHeight * stretch + (wearingHat && id !== 'rabbit' ? 0.16 : 0)))) +
        'px'
      if (button.style.height !== nextHeight) button.style.height = nextHeight
      // The wide body shadow stays steady while the two smaller contact shadows alternate.
      const { radius, opacity } = groundShadow(support ? 0 : lift)
      actor.pads.forEach((pad, index) => {
        pad.visible = !!support
        if (!support) return
        const sole = support.targets[index]
        const y = floorAt(stage, sole.x, sole.z)
        pad.position.set(sole.x, y + 0.008, sole.z)
        pad.material.opacity = 0.54 * (1 - T.MathUtils.smoothstep(sole.y - y, 0, 0.065))
      })
      if (resting) {
        const [sx, sz] = iso(u, actor.seatFront - 0.23)
        shadow.position.set(sx, benchTop + 0.006, sz)
        shadow.scale.set(0.69, 0.29, 1)
      } else {
        const [sx, sz] = joint && cue ? iso((center?.[0] ?? 0) + (onLeft ? -0.26 : 0.26), pt[1]) : [x, z]
        if (support) shadow.position.set(sx, floorAt(stage, sx, sz) + 0.007, sz)
        else shadow.position.set(sx, stage === 1 ? 0.049 : stage === 0 ? 0.038 : 0.008, sz)
        shadow.scale.set(motion === 'sleep' ? 1.02 : radius * 0.72, radius * 0.49, 1)
      }
      shadow.material.opacity = support ? opacity * 0.6 : opacity * (1 - 0.7 * Math.sin(Math.PI * seated))
    })
    // Carry the wrapped flowers between the two actual hand positions, including bench seats.
    const recipient = outingState.recipient
    bouquet.visible =
      recipient !== undefined &&
      (giver !== undefined || (!cue && !relax && !happy && actors[recipient].seat === 1))
    if (bouquet.visible && recipient !== undefined) {
      if (paintedFlower !== outingState.flowerId) {
        paintedFlower = outingState.flowerId
        const flower = flowerById(paintedFlower)
        corsage.dispose()
        corsage = bouquetLoader.load(flower ? bouquetImage(flower) : '/characters/bouquet.svg')
        corsage.colorSpace = T.SRGBColorSpace
        bouquet.material.map = corsage
      }
      const from = actors[giver ?? recipient].paper?.root.position
      const to = actors[recipient].paper?.root.position
      if (from && to) {
        const progress = giver === undefined ? 1 : T.MathUtils.smoothstep(age, 1, 3.1)
        const arc = Math.sin(progress * Math.PI)
        bouquet.position.lerpVectors(from, to, progress)
        // Keep the ribbon near the paws and clear both faces at the top of the arc.
        bouquet.position.y += 0.38 + 0.2 * arc + 0.02 * Math.sin(t * 4)
        const size = 0.5 + arc * 0.06
        bouquet.scale.set(size, size * 1.06, 1)
        bouquet.material.rotation = Math.sin(t * 3) * 0.06 + (0.5 - progress) * 0.28
      }
    }
    const next = options()
    if (next.join() !== menu.join()) {
      menu = next
      onNearby(menu)
    }
    const [gu, gv] = gardens[stage]
    const bloom = island.bloom
    const grown = T.MathUtils.smoothstep(since, bloomTime / 1000 - 1, bloomTime / 1000)
    const picked = flower && since < 2.1
    bloom.visible = !!picked || grown > 0
    if (bloom.visible) {
      const fly = picked ? T.MathUtils.smoothstep(since, 0.28, 1.05) : 0
      const [u, v] = picked ? paths[flower.role] : [gu, gv]
      const [x, z] = iso(T.MathUtils.lerp(gu, u, fly), T.MathUtils.lerp(gv, v + 0.14, fly))
      bloom.position.set(x, picked ? fly * (2.89 + 0.1 * Math.sin(since * 6)) : 0, z)
      bloom.scale.setScalar(picked ? 1 - T.MathUtils.smoothstep(since, 1.65, 2.1) : grown)
      bloom.rotation.z = 0.08 * Math.sin(t * 3)
    }
    const near = Math.hypot(paths[0][0] - paths[1][0], paths[0][1] - paths[1][1]) < 2.1
    hearts.forEach((m, i) => {
      const single = i === 0
      if (
        cue?.name === 'sleep' ||
        (cue?.speaker !== undefined && cue.speaker >= 0) ||
        (!cue && !happy && (picked || outingState.seats.includes(0) || outingState.seats.includes(1)))
      ) {
        m.visible = false
        return
      }
      if (pair && cue?.travel && !single && affectionLevel(pair.bond.total) >= 2) {
        const progress = ((age - i * 0.24) % 1.7) / 1.7
        const trail = cue.target(i % 2)
        const [x, z] = iso(trail[0] + (i % 2 ? 1 : -1) * (0.58 + 0.22 * progress), trail[1])
        m.visible = progress > 0 && age < duration[cue.name] - 0.4
        if (!m.visible) return
        m.position.set(x, 0.32 + progress * 1.18, z)
        m.material.map = icons[0]
        m.scale.setScalar(0.25 * Math.sin(progress * Math.PI))
        m.material.opacity = 1 - progress
        return
      }
      if (cue && (cue.contact || cue.name === 'dance' || cue.name === 'starlight') && i > 0) {
        const p = ((hands ? elapsedAction - 1.15 : cue.beat) - 0.75 - i * 0.26) / 1.85
        m.visible = p > 0 && p < 1
        if (!m.visible) return
        const [x, z] = iso((center?.[0] ?? 0) + (i % 2 ? 1 : -1) * (0.98 + p * 0.72), center?.[1] ?? 0.62)
        m.position.set(x, 1.92 + p * 1.35, z)
        m.material.map = icons[cue.name === 'dance' ? 1 : 0]
        m.scale.setScalar(0.38 * Math.sin(Math.PI * p) ** 0.6)
        m.material.opacity = 1 - p ** 3
        return
      }
      m.material.map = icons[i % 3 === 2 ? 1 : 0]
      if (!happy && speaking >= 0 && elapsed < 1.08 && i < 3) {
        const p = (elapsed - i * 0.105) / 0.82
        m.visible = p > 0 && p < 1
        if (!m.visible) return
        const [u, v] = paths[speaking]
        const side = speaking === 0 ? -1 : 1
        const [x, z] = iso(u + side * (0.78 + p * 0.44 + 0.13 * Math.sin(i * 2 + p * 5)), v)
        m.position.set(x, 1.58 + p * 0.94, z)
        m.scale.setScalar(0.36 * Math.sin(Math.PI * p) ** 0.58)
        m.material.opacity = 1 - p ** 3
        return
      }
      const a = (reward - 0.79 - i * 0.048) / 1.07
      m.visible = (single && speaking < 0 && near) || (!single && happy && a > 0 && a < 1)
      if (!m.visible) return
      const u = single
        ? (paths[0][0] + paths[1][0]) / 2
        : (i % 2 ? 1 : -1) * (1.12 + (i % 4) * 0.21 + a * 0.55)
      const [x, z] = iso(u, (paths[0][1] + paths[1][1]) / 2)
      m.position.set(
        x,
        single
          ? yTop +
              0.11 +
              Math.sin(t * 2.9) * 0.066 +
              (happy ? Math.max(0, Math.sin(Math.PI * Math.min(1, reward / 2))) * 0.95 : 0)
          : 1.86 + a * (1.46 + 0.43 * (i % 3)),
        z,
      )
      m.scale.setScalar(single ? 0.46 + Math.sin(t * 3) * 0.022 : Math.sin(Math.PI * a) * 0.46)
      m.material.opacity = single ? 1 : Math.min(1, (1 - a) * 3)
    })
  }
  const gardenMeeting = createEncounter()
  let gardenIdle = idleTogether('garden')
  function gardenActor(
    i: number,
    { point, dt, vx, vz, speed, phase, action, side, interaction, partnerX }: GardenFrame,
  ) {
    const { paper, shadow, button, gear, sign } = actors[i]
    if (!paper) return
    if (interaction) point = [interaction.x, interaction.z]
    const [x, z] = iso(...point)
    const pose =
      action === 'table'
        ? 'sit'
        : action === 'fountain'
          ? 'heart'
          : action === 'mailbox'
            ? 'reach'
            : action
              ? phase < 0.49
                ? 'crouch'
                : action === 'water'
                  ? 'reach'
                  : action === 'plant'
                    ? 'clap'
                    : 'heart'
              : undefined
    const result = paper.update({
      time: t + i * 0.6,
      dt,
      moving: speed > 0.12,
      partnerX,
      mood: feelings[i]?.mood,
      reduced: reduceTravelMotion.matches,
      speed: interaction ? undefined : speed,
      running: speed > 3 && profiles[i].species === 'raccoon',
      heading: vx,
      depth: vz,
      straight: Math.abs(vx) < 0.15,
      focus: false,
      jump: 0,
      scale: 1 + Math.sin(t * 3 + i) * 0.013,
      greeting: -1,
      pose,
      lean: action ? -side * 0.17 * Math.sin(Math.PI * phase) : 0,
      ...interaction?.motion,
    })
    paper.root.visible = interaction?.visible ?? true
    const [drawX, drawZ] = interaction ? iso(interaction.drawX, interaction.z) : [x, z]
    paper.root.position.set(drawX, 0.035 + result.lift * (interaction?.motion.handStep ? 1 : 0.7), drawZ)
    paper.setSize(1)
    paper.mesh.renderOrder = 2 + point[1] * 0.1 + (interaction?.order ?? 0)
    gear.animate(
      paper,
      actors[interaction?.host ?? i].paper?.cutout ?? paper.cutout,
      profiles[i].species,
      result.art,
      interaction?.action ?? (action ? 'gift' : result.motion),
      sign,
      x,
      z,
      lighting[period].tint,
      button,
    )
    shadow.position.set(x, 0.038, z)
    shadow.scale.set(0.58, 0.39, 1)
    shadow.material.opacity = 0.67
    button.dataset.motion = interaction?.action ?? action ?? result.motion
    button.dataset.action = interaction?.action ?? action ?? ''
    button.dataset.frame = result.frame
    button.dataset.position = point.map((n) => n.toFixed(2)).join(',')
    projected.set(x, 0.035 + result.lift * 0.7, z).project(camera)
    button.style.translate =
      ((projected.x + 1) * canvas.clientWidth) / 2 +
      'px ' +
      (canvas.offsetTop + ((1 - projected.y) * canvas.clientHeight) / 2) +
      'px'
    const pixels = (canvas.clientHeight * camera.zoom) / (camera.top - camera.bottom)
    button.style.width = Math.max(32, pixels * paper.width * 0.86) + 'px'
    button.style.height = Math.max(36, pixels * result.artHeight) + 'px'
  }
  function leaveGarden() {
    if (!garden) return
    garden.dispose()
    garden = null
    island.land.visible = true
    if (campScene) campScene.group.visible = true
    for (const a of actors) {
      a.paper?.setSize(1)
      delete a.button.dataset.position
    }
    camera.zoom = zoom = desiredZoom = previousZoom
    resize()
    renderer.shadowMap.needsUpdate = true
  }
  let houseOpen = false
  function renderFrame() {
    timer.update()
    const dt = Math.min(0.033, timer.getDelta())
    if (renderer.getContext().isContextLost()) return
    t += dt
    if (garden) {
      if (camera.zoom !== desiredZoom) {
        camera.zoom = zoom = desiredZoom
        camera.updateProjectionMatrix()
      }
      const spontaneous = gardenIdle(dt, garden.canIdle() && !quiet && !reduceTravelMotion.matches &&
        state().end === null && !document.querySelector(':popover-open,input:focus,textarea:focus'),
        poses, profiles, garden.paths, [], garden.layout())
      const meeting = spontaneous ?? gardenMeeting(
        garden.encounter(),
        garden.clock(),
        poses,
        profiles,
        garden.paths,
        [],
        garden.layout(),
      )
      garden.tick(t, dt, period, gardenActor, meeting)
      renderer.render(scene, camera)
      return
    }
    const g = state(),
      shot = pair ? undefined : g.queue[0]
    const destination = pair?.stage ?? shot?.stage ?? g.stage
    if (reward >= 0) {
      reward += dt
      if (reward > 2.24) reward = -1
    }
    if (fade < 0 && reward < 0 && stage !== destination) {
      silence()
      fade = 0
      canvas.classList.add('travel')
    }
    if (fade >= 0) {
      fade += dt
      if (fade >= 0.4 && destination !== stage) {
        scene.remove(island.land)
        island.dispose()
        tracking.reset()
        stage = destination
        local = outing()
        actors.forEach((a) => (a.seat = 0))
        island = createIsland(stage, false, undefined, season)
        scene.add(island.land)
        syncCampScene()
        renderer.shadowMap.needsUpdate = true
        input.reset()
        paths = startPoints()
        freeze()
        stopAction()
        landed = t
        arrived(stage)
        canvas.classList.remove('travel')
      }
      if (fade > 0.87) {
        fade = -1
        canvas.classList.remove('travel')
      }
    }
    if (Math.abs(zoom - desiredZoom) > 0.0001) {
      zoom += (desiredZoom - zoom) * (1 - Math.exp(-dt * 12))
      camera.zoom = zoom
      camera.updateProjectionMatrix()
    }
    // Follow the local walker or the midpoint of the joined pair.
    const lead = pair?.role ?? selected
    const width = camera.right - camera.left,
      height = camera.top - camera.bottom
    const together = !!active?.walk
    const [u, v] = together
      ? [(paths[0][0] + paths[1][0]) / 2, (paths[0][1] + paths[1][1]) / 2]
      : lead === null
        ? [0, 0]
        : paths[lead]
    const halfW = width / (2 * zoom)
    const halfD = (height * Math.sqrt(3)) / (2 * zoom)
    const [rawShift, rawDepth] = tracking.follow(
      u, v, dt, halfW, halfD, reduceTravelMotion.matches,
    )
    // Clamp camera pan inside the decorated scenic frame so walking near map edges never exposes empty outer voids.
    const [boundU, minV, maxV] =
      stage === 2 ? [18.4, -14.2, 15.6] : stage === 1 ? [17.2, -12.8, 13.8] : [16.5, -12.5, 12.8]
    const maxShift = Math.max(0, boundU - halfW)
    const shift = Math.max(-maxShift, Math.min(maxShift, rawShift))
    const minDepth = Math.min(0, minV + halfD)
    const maxDepth = Math.max(0, maxV - halfD)
    const depth = Math.max(minDepth, Math.min(maxDepth, rawDepth))
    const nextTop = originTop - depth / Math.sqrt(3)
    const nextLeft = shift - width / 2
    if (Math.abs(camera.top - nextTop) + Math.abs(camera.left - nextLeft) > 0.001) {
      camera.top = nextTop
      camera.left = nextLeft
      camera.right = camera.left + width
      camera.bottom = camera.top - height
      camera.updateProjectionMatrix()
    }
    input.advance(dt)
    if (pendingDrag && pair && allowed() && t - lastDrag >= 0.1) {
      go(pendingDrag, pair.role)
      lastDrag = t
      pendingDrag = null
    }
    island.secretPath.visible = secretOpen && stage === destination
    island.animate(t, period, weather)
    if (campScene) {
      campScene.animate(t)
      if (campHooks) {
        const nextAnchors = campScene.projectAnchors(
          camera,
          viewW,
          viewH,
          viewTop,
        )
        if (!campAnchorsEqual(lastCampAnchors, nextAnchors, stage)) {
          lastCampAnchors = nextAnchors
          campHooks.onAnchors(nextAnchors)
        }
        const activeRole = pair?.role ?? selected ?? 0
        const nearHit =
          allowed() && !active && speaking < 0 ? nearestCampTarget(stage, paths[activeRole]) : null
        const nearKey = campTargetKey(nearHit)
        if (nearKey !== lastCampNearbyKey) {
          lastCampNearbyKey = nearKey
          campHooks.onNearby?.(nearHit)
        }
      }
    }
    pose(dt, !pair && g.end !== null)
    if (
      shot &&
      readyForPhoto() &&
      shot.id !== lastShot &&
      stage === shot.stage &&
      fade < 0 &&
      t - landed > 0.62 &&
      (reward < 0 || reward > 1.05)
    ) {
      lastShot = shot.id
      photo(shot.id, snapshot())
    }
    renderer.render(scene, camera)
  }
  function updateLoop() {
    renderer.setAnimationLoop(disposed || houseOpen || document.hidden ? null : renderFrame)
  }
  document.addEventListener('visibilitychange', updateLoop)
  updateLoop()
  return {
    adjust,
    gardenPhoto(u: number, v: number, span: number) {
      const cam = photoCam.clone()
      const [x, z] = iso(u, v)
      cam.position.add(new T.Vector3(x, 0.19, z))
      cam.zoom = Math.min(2.92, 14.76 / (span + 1.95))
      cam.updateProjectionMatrix()
      return snapshot(false, cam)
    },
    enterGarden(hooks: Omit<GardenHooks, 'invalidate' | 'renderer'>) {
      travelIdle = idleTogether('travel')
      leaveGarden()
      input.reset()
      stopAction()
      silence()
      pendingDrag = null
      canvas.classList.remove('travel')
      island.land.visible = false
      for (const actor of actors) for (const pad of actor.pads) pad.visible = false
      if (campScene) campScene.group.visible = false
      hearts.forEach((m) => (m.visible = false))
      bouquet.visible = false
      previousZoom = desiredZoom
      camera.zoom = zoom = desiredZoom = 1
      garden = createGardenScene(scene, camera, canvas, controls, {
        ...hooks,
        renderer,
        invalidate: () => {
          renderer.shadowMap.needsUpdate = true
        },
      })
      gardenIdle = idleTogether('garden')
      resize()
      renderer.shadowMap.needsUpdate = true
      if (!quiet && !hooks.room() && state().end === null) {
        const friend = 1 - hooks.role()
        if (profiles[friend].species === 'raccoon') garden.explore(friend)
      }
      return garden
    },
    leaveGarden,
    perform,
    select(role: Role | null) {
      if (garden) {
        if (role !== null) garden.choose(role)
        return
      }
      input.reset()
      select(role)
    },
    setOutfits(next: Outfits) {
      actors.forEach((a, i) => a.gear.set(next[i]))
    },
    setProfiles(next: Profiles) {
      next.forEach((p, i) => {
        if (profiles[i].species !== p.species) {
          if (!pair) stopAction()
          if (speaking === i) silence()
          void dress(i, species.indexOf(p.species))
        }
      })
      profiles = next
    },
    setPaused(value: boolean) {
      if (houseOpen === value) return
      if (value) travelIdle = idleTogether('travel')
      houseOpen = value
      updateLoop()
    },
    setFeelings(next: Feeling[], disabled: boolean, blocked: boolean, connected: boolean, joined: boolean) {
      feelings = next
      quiet = disabled
      paused = blocked
      if (!quiet && ((connected && !online) || (joined && !walking)) && t - lastWelcome > 12)
        welcomeUntil = t + 11
      online = connected
      walking = joined
    },
    respond,
    suggest(i: number, line: string) {
      if (
        garden ||
        active ||
        excursion ||
        speaking >= 0 ||
        reward >= 0 ||
        fade >= 0 ||
        (selected !== null && !pair)
      )
        return false
      speaking = i
      saidAt = t
      actors[i].bubble.textContent = line
      nextAt = t + 5
      return true
    },
    play,
    visitPlaza,
    setTime,
    setClimate(next: Season, sky: Weather) {
      if (next !== season) {
        season = next
        scene.remove(island.land)
        island.dispose()
        island = createIsland(stage, false, undefined, season)
        island.land.visible = !garden
        scene.add(island.land)
      }
      weather = sky
      setTime(period)
    },
    setCampDinner(next: CampDinnerState) {
      campDinnerState = next
      if (campScene) {
        campScene.updateState(next)
        renderer.shadowMap.needsUpdate = true
      }
    },
    walkToCamp(target: CampInteractTarget) {
      if (allowed()) approachCampTarget(target)
    },
    celebrateCampDinner(dishName: string, cookerRole: Role) {
      const cfg = getStageCulinary(stage)
      silence()
      if (!pair) {
        const ty = Math.max(-0.2, Math.min(2.15, cfg.tablePos[1] + 0.65))
        goals = [limit([cfg.tablePos[0] - 0.52, ty], stage), limit([cfg.tablePos[0] + 0.52, ty], stage)]
      }
      reward = 0
      speaking = cookerRole
      saidAt = t
      caring = 'snack'
      const shortName = dishName.length > 14 ? dishName.slice(0, 14) + '…' : dishName
      actors[cookerRole].bubble.textContent = `${shortName} 완성!`
      actors[1 - cookerRole].bubble.textContent = '우와, 정말 맛있겠다!'
    },
    trail(count: number, opened = false) {
      secretOpen = opened
      trailCount = count
    },
    trailPosition() {
      return { stage, point: paths[pair?.role ?? selected ?? 0] }
    },
    approach(point: Point) {
      if (!allowed() || pair?.moment || pair?.proposal) return false
      go(point, pair?.role ?? selected ?? 0, true)
      return true
    },
    setPair(next: Pair | null) {
      if (next) serverOffset = next.serverNow - Date.now()
      if (!!pair !== !!next) {
        local = outing()
        actors.forEach((a) => (a.seat = 0))
        input.reset()
        paths = startPoints()
        freeze()
        selected = null
        onSelect(null)
        stopAction()
        reward = -1
        silence()
      }
      if (pair && next && next.hug && next.hug !== pair.hug) {
        silence()
        reward = 0
      }
      // A partner's first step takes priority over the local welcome animation.
      const before = pair?.positions
      if (before && next?.positions.some(([u, v], i) => u !== before[i][0] || v !== before[i][1])) {
        excursion = null
        welcomeUntil = 0
      }
      const previous = pair?.moment
      pair = next
      if (
        next?.moment &&
        (next.moment.walk || next.moment.age < duration[next.moment.name]) &&
        (next.moment.id !== previous?.id || (!active && fade < 0 && stage === next.stage))
      ) {
        reward = -1
        play(next.moment.name, next.moment.age, next.moment.id, next.moment.nearby, next.moment.bouquetFrom)
      } else if (previous && !next?.moment) stopAction()
      if (active?.walk && next?.moment?.walk) active.walk = next.moment.walk
      actors.forEach(({ button }, i) => {
        button.classList.toggle('mine', next?.role === i)
      })
    },
    give(role: Role, commit: () => boolean, flowerId: string) {
      if (pair || selected !== role || !options().some((a) => a === 'hold' || a === 'portrait') || !commit())
        return false
      local.recipient = role === 0 ? 1 : 0
      local.flowerId = flowerId
      return play('gift', 0, chats, false, role)
    },
    posePhoto(pose:PhotoPose,wide:boolean,place:number){
      if(garden||stage!==place||fade>=0||active||!readyForPhoto())return null
      return frameCouple(camera,poses,actors.map((a,i)=>({...a,species:profiles[i].species})),pose,wide,lighting[period].tint,cam=>snapshot(false,cam))
    },
    capture(portrait = false) {
      if (
        portrait
          ? !options().includes('portrait')
          : !pair || fade >= 0 || stage !== pair.stage || !readyForPhoto()
      )
        return null
      const image = snapshot(portrait)
      renderer.render(scene, camera)
      return image
    },
    celebrate() {
      if (pair) return
      silence()
      reward = 0
    },
    dispose() {
      disposed = true
      leaveGarden()
      document.removeEventListener('visibilitychange', updateLoop)
      renderer.setAnimationLoop(null)
      timer.dispose()
      observer.disconnect()
      canvas.removeEventListener('wheel', wheel)
      canvas.removeEventListener('click', step)
      canvas.removeEventListener('pointermove', onPointerMove)
      input.dispose()
      controls.removeEventListener('wheel', wheel)
      if (campScene) {
        scene.remove(campScene.group)
        campScene.dispose()
        campScene = null
      }
      island.dispose()
      poses.dispose()
      foot.dispose()
      contact.dispose()
      sun.shadow.dispose()
      accessories.dispose()
      bouquet.material.dispose()
      corsage.dispose()
      for (const { shadow, paper, gear, pads } of actors) {
        for (const pad of pads) pad.material.dispose()
        gear.clear()
        paper?.dispose()
        shadow.material.dispose()
      }
      for (const h of hearts) h.material.dispose()
      for (const tex of [...icons, bookMap]) tex.dispose()
      for (const sheet of sheets) void sheet.then((s) => s.map.dispose())
      renderer.dispose()
    },
  }
}
