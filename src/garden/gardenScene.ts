import { gallery, type Exhibits } from '../travel/museumScene'
import { museumLimit, hallAt } from '../travel/museum'
import * as T from 'three'
import { texture } from '../characters/actors'
import { interactive, visitSpots, atSpot, type Visit } from './gardenVisit'
import { createIsland, iso, type GardenView } from '../travel/island'
import { gardenModels } from './gardenModels'
import { contactMap } from '../travel/lighting'
import { blocked, good, type Placement } from '../shop/gardenShop'
import {
  beside,
  gardenLimit,
  gardenRoute,
  gardenStart,
  inReach,
  plots,
  type Gardening,
  type Beds,
} from './garden'
import { bindMovement } from '../travel/movement'
import { flowerById } from './flowerCatalog'
import { flowerImage, bouquetImage } from './flowerArt'
import { growMs } from './flowers'
import type { Point, Role, Pair } from '../pair'
import type { Period } from '../day'
import type { Encounter } from '../characters/affection'
import { sampleWalk } from '../characters/handWalk'
import type { EncounterFrame } from '../encounterScene'

export type GardenHooks = {
  moveHands: (point: Point) => void
  encounter: () => Encounter | undefined
  markers: HTMLElement
  destinations: HTMLElement
  visit: () => Visit | undefined
  selectPiece: (p: Placement | null) => void
  arrived: (id: string) => void
  renderer: T.WebGLRenderer
  editing: () => boolean
  draft: () => Placement | null
  view: () => GardenView
  invalidate: () => void
  role: () => Role
  room: () => Pair | null
  beds: () => Beds
  now: () => number
  select: (role: Role) => void
  move: (point: Point) => void
  tour: (point: Point | null, hall: number) => void
  nearby: (bed: number) => void
  quick: () => void
}
export type GardenFrame = {
  partnerX?: number
  interaction?: EncounterFrame
  point: Point
  dt: number
  vx: number
  vz: number
  speed: number
  action?: Gardening['action'] | 'table' | 'fountain' | 'mailbox'
  phase: number
  side: number
}
export function createGardenScene(
  scene: T.Scene,
  camera: T.OrthographicCamera,
  canvas: HTMLCanvasElement,
  controls: HTMLElement,
  hooks: GardenHooks,
) {
  let view = hooks.view()
  let island = createIsland(0, true, view)
  const root = new T.Group()
  scene.add(island.land, root)
  const room = hooks.room()
  const paths = room ? structuredClone(room.gardenPositions) : gardenStart()
  const routes: Point[][] = [[], []]
  const markerButtons = hooks.markers.querySelectorAll('button')
  const models = gardenModels()
  const pieces = new T.Group()
  root.add(pieces)
  const shadowTex = contactMap()
  const shadowGeo = new T.PlaneGeometry(1, 1)
  const shadowMat = new T.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.6,
    toneMapped: false,
  })
  const ring = new T.Mesh(
    new T.RingGeometry(0.89, 1, 48),
    new T.MeshBasicMaterial({ depthTest: false, transparent: true, opacity: 0.91 }),
  )
  ring.rotation.x = -Math.PI / 2
  ring.renderOrder = 8
  root.add(ring)
  let ghost: ReturnType<typeof models.create> | null = null
  function position(obj: T.Object3D, p: Placement) {
    const [x, z] = iso(p.u, p.v)
    obj.position.set(x, 0.03, z)
    obj.rotation.y = ((1 + p.turn) * Math.PI) / 4
  }
  function arrange() {
    pieces.clear()
    for (const p of view.layout) {
      const m = models.create(p.item)
      m.name = p.id
      position(m, p)
      const shade = new T.Mesh(shadowGeo, shadowMat)
      shade.rotation.x = -Math.PI / 2
      shade.scale.setScalar(good(p.item)!.r * 3.4)
      shade.position.y = 0.006
      m.add(shade)
      pieces.add(m)
    }
  }
  arrange()
  function preview() {
    const draft = hooks.draft()
    if (ghost && ghost.name !== draft?.item) {
      ghost.removeFromParent()
      ghost = null
    }
    for (const m of pieces.children) m.visible = m.name !== draft?.id
    ring.visible = !!draft
    if (!draft) return
    if (!ghost) {
      ghost = models.create(draft.item)
      ghost.name = draft.item
      ghost.castShadow = false
      root.add(ghost)
    }
    position(ghost, draft)
    ring.position.copy(ghost.position)
    ring.position.y = 0.051
    ring.scale.setScalar(good(draft.item)!.r + 0.09)
    ring.material.color.set(blocked(draft, view.layout) ? '#ff4265' : '#72eb94')
  }
  const project = new T.Vector3()
  const ray = new T.Raycaster(),
    floor = new T.Plane(new T.Vector3(0, 1, 0), -0.26)
  const targets = new Map<string, T.Texture>()
  const loader = new T.TextureLoader()
  function image(id: string, bunch = false) {
    const key = (bunch ? 'bundle' : 'bloom') + id
    let map = targets.get(key)
    if (!map) {
      const f = flowerById(id)
      map = loader.load(f ? (bunch ? bouquetImage(f) : flowerImage(f)) : '/characters/bouquet.svg')
      map.colorSpace = T.SRGBColorSpace
      targets.set(key, map)
    }
    return map
  }
  const ball = new T.SphereGeometry(1, 10, 7),
    rod = new T.CylinderGeometry(1, 1, 1, 10)
  const paints = new Map<string, T.MeshStandardMaterial>()
  function part(
    parent: T.Group,
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    stem = false,
  ) {
    if (!paints.has(color)) paints.set(color, new T.MeshStandardMaterial({ color, roughness: 0.94 }))
    const m = new T.Mesh(stem ? rod : ball, paints.get(color))
    m.position.set(x, y, z)
    m.scale.set(w, h, d)
    parent.add(m)
    return m
  }
  function sprite(parent: T.Group) {
    const s = new T.Sprite(new T.SpriteMaterial({ depthWrite: false, toneMapped: false, alphaTest: 0.12 }))
    parent.add(s)
    return s
  }
  const groups = plots.map(([u, v]) =>
    [-1, 0, 1].map((j) => {
      const base = new T.Group()
      const [x, z] = iso(u + j * 0.43, v + (j === 0 ? -0.17 : 0.12))
      base.rotation.y = Math.PI / 4
      base.position.set(x, 0.31, z)
      root.add(base)
      part(base, '#579447', 0, 0.28, 0, 0.026, 0.56, 0.026, true)
      for (const side of [-1, 1]) {
        const leaf = part(
          base,
          side === 1 ? '#94cd54' : '#69ad48',
          side * 0.102,
          0.23 + side * 0.05,
          0,
          0.146,
          0.065,
          0.072,
        )
        leaf.rotation.z = side * 0.63
      }
      const flower = sprite(base)
      flower.position.y = 0.58
      flower.scale.setScalar(0.69)
      return { base, flower, j }
    }),
  )
  // The prop and droplets move along the actual hand-to-bed direction.
  const envelope = sprite(root)
  envelope.material.depthTest = false
  envelope.renderOrder = 9
  envelope.material.map = texture(160, (c) => {
    c.lineWidth = 6
    c.fillStyle = '#fff6dc'
    c.strokeStyle = '#b46356'
    c.beginPath()
    c.roundRect(9, 40, 182, 120, 13)
    c.fill()
    c.stroke()
    c.beginPath()
    c.moveTo(13, 48)
    c.lineTo(100, 112)
    c.lineTo(187, 48)
    c.stroke()
    c.fillStyle = '#ea5366'
    c.font = 'bold 70px sans-serif'
    c.textAlign = 'center'
    c.fillText('♥', 100, 130)
  })
  const effects = paths.map((_, i) => {
    const cup = new T.Group()
    root.add(cup)
    part(cup, i ? '#ff92aa' : '#86d4e6', 0, 0, 0, 0.111, 0.16, 0.111, true)
    part(cup, '#ffebb3', 0, 0.077, 0, 0.12, 0.026, 0.12, true)
    part(cup, '#854526', 0, 0.093, 0, 0.096, 0.015, 0.096, true)
    cup.traverse((m) => {
      if (m instanceof T.Mesh) m.renderOrder = 6
    })
    const can = new T.Group()
    root.add(can)
    part(can, '#6bc2ba', 0, 0, 0, 0.19, 0.33, 0.19, true)
    part(can, '#ffe59b', 0, 0.16, 0, 0.2, 0.045, 0.2, true)
    part(can, '#67b5b1', 0.27, 0.04, 0, 0.05, 0.37, 0.05, true).rotation.z = -1.04
    part(can, '#ecae67', 0.43, 0.132, 0, 0.078, 0.08, 0.078, true).rotation.z = -1.04
    const handle = new T.Mesh(new T.TorusGeometry(0.145, 0.032, 6, 14), paints.get('#67b5b1'))
    handle.position.x = -0.19
    can.add(handle)
    const drops = Array.from({ length: 10 }, () => part(root, '#76e5ff', 0, 0, 0, 0.039, 0.065, 0.039))
    const reward = sprite(root)
    reward.renderOrder = 5
    reward.material.depthTest = false
    return { can, drops, reward, cup }
  })
  const events: (Gardening | null)[] = [null, null]
  let selected = -1,
    near = -1,
    sent = 0,
    dirty = false,
    drag: Point = [0, 0]
  function setNear(bed: number) {
    if (near === bed) return
    near = bed
    hooks.nearby(near)
  }
  let destination: Placement | null = null
  function leave() {
    if (!destination) return
    destination = null
    hooks.selectPiece(null)
    routes[0] = []
    routes[1] = []
  }
  function approachPiece(p: Placement) {
    if (hooks.encounter()) return
    input.reset()
    selected = -1
    destination = p
    hooks.selectPiece(p)
    const spots = visitSpots(p, view.layout)
    for (const i of [0, 1])
      if (i === hooks.role() || (!hooks.room() && p.item !== 'mailbox'))
        routes[i] = gardenRoute(paths[i], spots[i])
  }
  function choose(role: Role) {
    if (hooks.room() || hooks.visit()?.active || hooks.encounter()) return
    leave()
    routes[hooks.role()] = []
    selected = -1
    setNear(-1)
    hooks.select(role)
  }
  let hall: ReturnType<typeof gallery> | undefined
  const visitors: Point[] = [
    [-7.68, 1.5],
    [-6.32, 1.5],
  ]
  let goalPoint: Point | undefined
  const original = camera.position.clone()
  let focus = -7
  function exhibit(show?: Exhibits) {
    input.reset()
    hall?.dispose()
    hall = show ? gallery(scene, show, image) : undefined
    root.visible = island.land.visible = !hall
    if (!hall) {
      camera.position.copy(original)
      camera.updateMatrixWorld()
      hooks.tour(null, 0)
      goalPoint = undefined
    } else {
      leave()
      routes.forEach((r) => (r.length = 0))
      selected = -1
      setNear(-1)
    }
    hooks.invalidate()
  }
  function walk(point: Point, bed = -1, manual = false) {
    leave()
    const role = hooks.role()
    if (hall) {
      goalPoint = museumLimit(point, hall.extra)
      return
    }
    const dest = gardenLimit(point)
    selected = bed
    setNear(-1)
    routes[role] = manual ? [dest] : gardenRoute(paths[role], dest)
  }
  function approach(bed: number) {
    input.reset()
    const role = hooks.role()
    walk(beside(bed, paths[role], paths[1 - role]), bed)
  }
  const input = bindMovement(controls, {
    allowed: () =>
      !!hall ||
      (!hooks.editing() && !hooks.visit()?.active && (!hooks.encounter() || !!hooks.encounter()?.walk)),
    paired: () => hooks.room()?.role,
    select: (role) => {
      if (role !== null) choose(role)
    },
    nudge: ([dx, dy], dist) => {
      const hands = !hall && hooks.encounter()?.walk
      if (hands) {
        if (dist < 0.2 && performance.now() - lastHandMove < 120) return
        lastHandMove = performance.now()
        const [u, v] = sampleWalk(hands, hooks.now()).center
        hooks.moveHands([u + dx * 0.55, v + dy * 0.55])
        return
      }
      const [x, y] = (hall ? visitors : paths)[hooks.role()]
      walk([x + dx * dist, y + dy * dist], -1, true)
    },
    stop: () => {
      goalPoint = undefined
      routes[hooks.role()] = []
    },
    drag: (role, [dx, dy], first) => {
      if (first) {
        if (!hooks.room()) choose(role)
        const hands = hooks.encounter()?.walk
        drag = hall ? [...visitors[role]] : hands ? sampleWalk(hands, hooks.now()).center : [...paths[role]]
      }
      const k = (camera.right - camera.left) / camera.zoom / canvas.clientWidth
      if (!hall && hooks.encounter()?.walk) {
        if (performance.now() - lastHandMove > 100) {
          lastHandMove = performance.now()
          hooks.moveHands([drag[0] + dx * k, drag[1] + dy * k * Math.sqrt(3)])
        }
      } else walk([drag[0] + dx * k, drag[1] + dy * k * Math.sqrt(3)])
    },
    quick: (key) => {
      if (hall || key !== 'KeyE') return
      if (destination || hooks.visit() || near >= 0) return hooks.quick()
      const [x, y] = paths[hooks.role()]
      const closest = view.layout
        .filter(interactive)
        .sort((a, b) => Math.hypot(x - a.u, y - a.v) - Math.hypot(x - b.u, y - b.v))[0]
      if (closest && Math.hypot(x - closest.u, y - closest.v) < 1.6) approachPiece(closest)
    },
  })
  const ground = new T.Plane(new T.Vector3(0, 1, 0), -0.03)
  function pointAt(clientX: number, clientY: number, hit = false) {
    const r = canvas.getBoundingClientRect()
    ray.setFromCamera(
      new T.Vector2(((clientX - r.left) * 2) / r.width - 1, 1 - ((clientY - r.top) * 2) / r.height),
      camera,
    )
    const pt = ray.ray.intersectPlane(ground, new T.Vector3())!
    const u = (pt.x - pt.z) * Math.SQRT1_2,
      v = (pt.x + pt.z) * Math.SQRT1_2
    const target = hit
      ? ray.intersectObjects(
          pieces.children.filter((m) => m.visible),
          false,
        )[0]?.object.name
      : undefined
    return { u, v, target }
  }
  let lastHandMove = 0
  function click(e: MouseEvent) {
    if (!hall && hooks.encounter()) {
      const target = pointAt(e.clientX, e.clientY, true)
      if (hooks.encounter()?.walk) hooks.moveHands([target.u, target.v])
      return
    }
    if (hooks.editing() || hooks.visit()?.active || document.querySelector('dialog[open]')) return
    if (hall) {
      const { u, v } = pointAt(e.clientX, e.clientY)
      input.reset()
      walk([u, v])
      return
    }
    const hit = pointAt(e.clientX, e.clientY, true).target
    const piece = view.layout.find((o) => o.id === hit && interactive(o))
    if (piece) return approachPiece(piece)
    const r = canvas.getBoundingClientRect()
    ray.setFromCamera(
      new T.Vector2((2 * (e.clientX - r.left)) / r.width - 1, 1 - (2 * (e.clientY - r.top)) / r.height),
      camera,
    )
    const pt = ray.ray.intersectPlane(floor, new T.Vector3())
    if (!pt || Math.max(Math.abs(pt.x), Math.abs(pt.z)) > 4.2) return
    const u = (pt.x - pt.z) * Math.SQRT1_2,
      v = (pt.x + pt.z) * Math.SQRT1_2
    const bed = plots.findIndex(([x, y]) => Math.abs(x - u) < 0.96 && v > y - 1.17 && v < y + 0.7)
    if (bed >= 0) approach(bed)
    else {
      input.reset()
      walk([u, v + 0.37])
    }
  }
  canvas.addEventListener('click', click)
  function tick(
    t: number,
    dt: number,
    period: Period,
    draw: (i: number, frame: GardenFrame) => void,
    encounter?: (i: number) => EncounterFrame,
  ) {
    if (hall) {
      input.advance(dt)
      hall.tick(t)
      const role = hooks.role(),
        me = visitors[role],
        room = hooks.room()
      focus += (Math.max(-7.7, Math.min(7.7 + hall.extra * 7, me[0])) - focus) * (1 - Math.exp(-dt * 6))
      const [cx, cz] = iso(focus, -1.2)
      camera.position.set(original.x + cx, original.y + 0.6, original.z + cz)
      camera.updateMatrixWorld()
      for (const i of [role, 1 - role]) {
        const point = visitors[i],
          [x, y] = point
        const dest =
          i === role
            ? goalPoint
            : room
              ? room.museumGuest
              : museumLimit([me[0] + (role ? -1.25 : 1.25), me[1] + 0.28], hall.extra)
        if (dest) {
          const dx = dest[0] - x,
            dy = dest[1] - y,
            d = Math.hypot(dx, dy)
          const amount = Math.min(1, (dt * (i === role ? 4.1 : 5.4)) / Math.max(0.0001, d))
          point[0] += dx * amount
          point[1] += dy * amount
          if (i === role && amount === 1) goalPoint = undefined
        }
        const vx = (point[0] - x) / Math.max(dt, 0.001),
          vz = (point[1] - y) / Math.max(dt, 0.001)
        draw(i, {
          point: i !== role && room && !dest ? [60, 0] : point,
          dt,
          vx,
          vz,
          speed: Math.hypot(vx, vz),
          phase: 0,
          side: 0,
        })
      }
      hooks.tour(me, hallAt(me[0]))
      return
    }
    const next = hooks.view()
    if (next !== view) {
      view = next
      island.land.removeFromParent()
      island.dispose()
      island = createIsland(0, true, view)
      scene.add(island.land)
      arrange()
      hooks.invalidate()
    }
    island.animate(t, period)
    input.advance(dt)
    if (encounter && !hooks.encounter() && routes.some(route => route.length)) encounter = undefined
    const plants = hooks.beds(),
      now = hooks.now(),
      pair = hooks.room(),
      role = hooks.role()
    camera.updateMatrixWorld()
    const meeting = hooks.visit()
    const age = meeting ? (now - meeting.at) / 4500 : 2
    pieces.children.forEach((mesh, i) => {
      const p = view.layout[i]
      if (p.item === 'table' && mesh instanceof T.Mesh)
        mesh.geometry = models.table(!!meeting?.active && meeting.piece.id === p.id)
    })
    envelope.visible = !!meeting?.active && meeting.piece.item === 'mailbox' && age >= 0 && age < 0.6
    if (envelope.visible && meeting) {
      const [x, y] = paths[meeting.from],
        a = age / 0.6
      const [u, v] = iso(
        T.MathUtils.lerp(x, meeting.piece.u, a),
        T.MathUtils.lerp(y, meeting.piece.v, a) + 0.32,
      )
      envelope.position.set(u, 0.84 + Math.sin(Math.PI * a) * 0.85, v)
      envelope.scale.setScalar(0.56 * Math.min(1, a * 8, (1 - a) * 6))
      envelope.material.rotation = 0.22 * Math.sin(a * 6)
    }
    if (
      destination &&
      (hooks.editing() ||
        !view.layout.some(
          (o) => o.id === destination!.id && o.u === destination!.u && o.v === destination!.v,
        ))
    )
      leave()
    if (
      destination &&
      !routes[role].length &&
      (pair || destination.item === 'mailbox' || !routes[1 - role].length)
    )
      hooks.arrived(destination.id)
    for (const child of Array.from(hooks.destinations.children) as HTMLElement[]) {
      const obj = view.layout.find((o) => o.id === child.dataset.prop)
      if (!obj) continue
      const [x, z] = iso(obj.u, obj.v)
      project.set(x, obj.item === 'mailbox' ? 1.32 : 1, z).project(camera)
      child.style.translate =
        ((1 + project.x) * canvas.clientWidth) / 2 +
        'px ' +
        (canvas.offsetTop + ((1 - project.y) * canvas.clientHeight) / 2) +
        'px'
    }
    preview()
    // Keep plot controls off the couple in the central aisle during idle gestures.
    const idlePair = encounter && !hooks.encounter()
    plots.forEach(([u, v], i) => {
      const [x, z] = iso(u, v + (idlePair && u === 0 && v < 0 ? -1.12 : 0.67))
      project.set(x, 0.13, z).project(camera)
      markerButtons[i].style.translate =
        ((project.x + 1) * canvas.clientWidth) / 2 +
        'px ' +
        (canvas.offsetTop + ((1 - project.y) * canvas.clientHeight) / 2) +
        'px'
      const p = plants[i]
      groups[i].forEach(({ base, flower, j }) => {
        base.visible = !!p
        if (!p) return
        const progress = p.bloomAt ? Math.max(0, 1 - (p.bloomAt - now) / growMs) : 0
        const size = (j === 0 ? 1.12 : 0.91) * (0.5 + 0.5 * Math.min(1, progress))
        base.scale.setScalar(size)
        base.rotation.z = Math.sin(t * 1.75 + i + j) * 0.042
        flower.visible = progress > 0.84
        if (flower.visible) {
          flower.material.map = image(p.flowerId)
          flower.scale.setScalar(0.69 * T.MathUtils.smoothstep(progress, 0.84, 1))
        }
      })
    })
    paths.forEach((point, i) => {
      const [x, y] = point
      const route = routes[i]
      const goal = encounter ? null : pair && i !== role ? pair.gardenPositions[i] : route[0]
      if (goal) {
        const dx = goal[0] - x,
          dy = goal[1] - y
        const ratio = Math.min(1, (dt * 3.65) / Math.max(0.00001, Math.hypot(dx, dy)))
        point[0] += dx * ratio
        point[1] += dy * ratio
        if (ratio >= 1) route.shift()
        if (pair && i === role) dirty = true
      }
      const vx = (point[0] - x) / Math.max(0.001, dt)
      const speed = Math.hypot(point[0] - x, point[1] - y) / Math.max(0.001, dt)
      if (i === role && !route.length) {
        const distance = (bed: number) => Math.hypot(plots[bed][0] - point[0], plots[bed][1] - point[1])
        const candidate = inReach(point, selected)
          ? selected
          : plots.reduce((best, _, j) => (distance(j) < distance(best) ? j : best), 0)
        setNear(inReach(point, candidate) ? candidate : -1)
      }
      const event = pair?.gardenEvents[i] ?? events[i]
      const special =
        meeting?.active && age >= 0 && age < 1 && (meeting.piece.item !== 'mailbox' || meeting.from === i)
          ? meeting.piece
          : null
      const phase = special ? age : event ? (now - event.at) / 1350 : 2
      const action = special
        ? (special.item as GardenFrame['action'])
        : event && phase >= 0 && phase < 1 && speed < 0.2
          ? event.action
          : undefined
      const [u, v] = event ? plots[event.bed] : point
      const side = (special?.u ?? u) > point[0] ? 1 : -1
      const cup = effects[i].cup
      cup.visible = action === 'table'
      if (cup.visible) {
        const sip = Math.sin(phase * Math.PI * 2) ** 2
        const [a, b] = iso(x + side * (0.23 - 0.15 * sip), y + 0.43)
        cup.position.set(a, 0.63 + 0.24 * sip, b)
        cup.rotation.set(0, Math.PI / 4, side * 0.34 * sip, 'YXZ')
      }
      const interaction = encounter?.(i)
      if (interaction && ['nestle','tease','watch'].includes(interaction.action) && !route.length) {
        point[0] = interaction.x
        point[1] = interaction.z
      } else if (interaction && hooks.encounter()?.walk) {
        point[0] = interaction.x
        point[1] = interaction.z
        route.length = 0
        dirty = false
      }
      draw(i, {
        point,
        partnerX: paths[1-i][0]-point[0],
        dt,
        vx,
        vz: (point[1] - y) / Math.max(dt, 0.001),
        speed,
        phase,
        action,
        side,
        interaction,
      })
      const { can, drops, reward } = effects[i]
      can.visible = action === 'water'
      reward.visible = action === 'harvest' && phase > 0.24
      const [cx, cz] = iso(point[0] + side * 0.54, point[1] + 0.27)
      if (can.visible) {
        can.position.set(cx, 0.55, cz)
        can.rotation.set(0, Math.PI / 4, -0.66 * side * Math.sin(phase * Math.PI), 'YXZ')
        can.scale.x = side
      }
      drops.forEach((drop, j) => {
        const f = phase * 2.5 - j * 0.09
        drop.visible = can.visible && f >= 0 && f < 1.5
        if (!drop.visible) return
        const a = f % 1
        const [px, pz] = iso(
          T.MathUtils.lerp(point[0] + side * 0.91, u, a) + 0.08 * Math.sin(j),
          T.MathUtils.lerp(point[1] + 0.27, v, a),
        )
        drop.position.set(px, 0.54 - 0.23 * a + 0.1 * Math.sin(a * Math.PI), pz)
      })
      if (reward.visible && event) {
        const a = (phase - 0.24) / 0.76
        const [fx, fz] = iso(T.MathUtils.lerp(u, point[0], a), T.MathUtils.lerp(v, point[1], a))
        reward.material.map = image(event.flowerId, true)
        reward.position.set(fx, 0.62 + 1.68 * Math.sin(a * 1.95), fz)
        reward.scale.setScalar(0.87 * Math.sin(Math.PI * a) ** 0.3)
      }
    })
    if (dirty && pair && (t - sent > 0.1 || !routes[role].length)) {
      sent = t
      dirty = false
      hooks.move([...paths[role]])
    }
  }
  function dispose() {
    if (hall) exhibit()
    envelope.material.map?.dispose()
    models.dispose()
    shadowGeo.dispose()
    shadowMat.dispose()
    shadowTex.dispose()
    ring.geometry.dispose()
    ring.material.dispose()
    canvas.removeEventListener('click', click)
    input.dispose()
    root.removeFromParent()
    island.land.removeFromParent()
    island.dispose()
    root.traverse((o) => {
      if (o instanceof T.Sprite) o.material.dispose()
      if (o instanceof T.Mesh && o.geometry instanceof T.TorusGeometry) o.geometry.dispose()
    })
    targets.forEach((map) => map.dispose())
    paints.forEach((mat) => mat.dispose())
    ball.dispose()
    rod.dispose()
  }
  return {
    tick,
    exhibit,
    visitHall(index: number) {
      walk([(index - 1) * 7 + (hooks.role() ? 0.68 : -0.68), 1.5])
    },
    encounter: hooks.encounter,
    canIdle: () => !hall && !hooks.room() && !hooks.visit() && !hooks.editing() && !hooks.draft() &&
      !destination && !hooks.encounter() && routes.every(route => !route.length) &&
      events.every(event => !event || hooks.now() - event.at > 2200),
    clock: hooks.now,
    paths,
    layout: () => hooks.view().layout,
    pointAt,
    approachPiece,
    frame: (p: Placement) => {
      const xs = [p.u, ...paths.map((a) => a[0])],
        ys = [p.v, ...paths.map((a) => a[1])]
      return {
        u: (Math.min(...xs) + Math.max(...xs)) / 2,
        v: (Math.min(...ys) + Math.max(...ys)) / 2,
        span: Math.max(...xs) - Math.min(...xs),
      }
    },
    leave,
    ready: (p: Placement) => {
      const spots = visitSpots(p, view.layout)
      return paths.every((a, i) => atSpot(a, spots[i]))
    },
    pictures: () => models.previews(hooks.renderer),
    approach,
    choose,
    dispose,
    near: () => near,
    position: () => [...paths[hooks.role()]] as Point,
    explore(i: number) {
      const bed = i === 0 ? 0 : 2
      routes[i] = gardenRoute(paths[i], beside(bed, paths[i], paths[1 - i]))
    },
    act: (ev: Gardening) => {
      events[ev.role] = ev
    },
  }
}
