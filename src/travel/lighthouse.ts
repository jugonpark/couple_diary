import { exploreCamera } from './exploreCamera'
import { coastRadius, beaconWalkRadius } from './travelCoast'
import * as T from 'three'
import { scopeSpot } from './starAtlas'
import { frameCouple, nightPrint, type PhotoPose } from './travelCamera'
import { createPaper, storyBook, poseLibrary } from '../characters/paper'
import { createAccessories } from '../characters/accessories'
import { dressed } from '../shop/wardrobe'
import { figureHeights } from '../characters/cast'
import { contactMap } from './lighting'
import type { Pair } from '../pair'
import type { Beacon } from '../seasonPass'

export function lighthouse(
  canvas: HTMLCanvasElement,
  current: () => Pair,
  send: (p: Beacon) => void,
  near: (v: boolean) => void,
  scopeState: (state: 'walking' | 'ready' | 'cancel') => void,
) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true })
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-7, 7, 7, -7, 0.1, 100)
  const land = new T.Group(),
    platform = new T.Group(),
    beam = new T.Group()
  scene.add(land, platform)
  land.add(beam)
  const sun = new T.DirectionalLight(0xffdfba, 2.1)
  sun.position.set(-4, 8, 6)
  scene.add(sun, new T.HemisphereLight(0xf2ecff, 0x8465aa, 1.45))
  function part(
    g: T.Group,
    geo: T.BufferGeometry,
    color: number,
    x: number,
    y: number,
    z: number,
    lit = false,
  ) {
    const mesh = new T.Mesh(
      geo,
      lit
        ? new T.MeshBasicMaterial({ color })
        : new T.MeshStandardMaterial({ color, roughness: 0.96, flatShading: true }),
    )
    mesh.position.set(x, y, z)
    g.add(mesh)
    return mesh
  }
  const round = (
    g: T.Group,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    c: number,
    top = r,
    lit = false,
  ) => part(g, new T.CylinderGeometry(top, r, h, 40), c, x, y, z, lit)
  const ball = (g: T.Group, x: number, y: number, z: number, r: number, c: number, lit = false) =>
    part(g, new T.IcosahedronGeometry(r, 1), c, x, y, z, lit)
  const gold = 0xffcb72,
    navy = 0x393454,
    rose = 0xe16a72,
    ivory = 0xffedcc
  // Terraced shore and lantern trail
  // Softly scalloped contours keep the lantern trail and tower on dry land.
  for (const [y, h, rim, base, color] of [
    [-0.39, 0.38, 0.4, 0.56, 0xaf837f],
    [-0.15, 0.16, 0.18, 0.43, 0xffd8a7],
    [-0.05, 0.1, 0, 0.12, 0x72b6a0],
    [-0.42, 0.14, 0.69, 0.81, 0x80c3ca],
    [-0.54, 0.12, 0.97, 1.16, 0x427fa2],
  ]) {
    const geo = new T.CylinderGeometry(1, 1, h, 128)
    const pos = geo.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        z = pos.getZ(i)
      const radius = coastRadius('beacon', Math.atan2(z, x)) + (pos.getY(i) > 0 ? rim : base)
      pos.setXYZ(i, x * radius, pos.getY(i), z * radius)
    }
    geo.computeVertexNormals()
    part(land, geo, color, 0, y, 0)
  }
  for (let i = 0; i < 13; i++)
    round(
      land,
      0.65 * Math.sin(i * 0.55),
      0.01,
      -0.66 + i * 0.61,
      0.46,
      0.025,
      i % 2 ? 0xeac496 : ivory,
    ).scale.z = 0.62
  for (let i = 0; i < 42; i++) {
    const a = i * 2.4,
      x = Math.sin(a) * (beaconWalkRadius + 0.51),
      z = Math.cos(a) * (beaconWalkRadius + 0.51)
    const r = 0.26 + 0.15 * Math.cos(i * 71)
    ball(land, x, 0.05, z, r, i % 2 ? 0x59688b : 0x9491aa)
    if (z < 1 && Math.abs(x) > 2 && i % 3 === 0) {
      round(land, x, 0.45, z, 0.14, 0.9, 0x714663)
      for (let j = 0; j < 3; j++)
        round(land, x, 1 + j * 0.51, z, 0.88 - j * 0.18, 1.55, j % 2 ? 0x39828a : 0x36747e, 0.03)
    } else if (i % 3 === 0) {
      round(land, x, 0.32, z, 0.08, 0.64, navy)
      ball(land, x, 0.75, z, 0.17, gold, true)
    }
    for (let j = 0; j < 3; j++)
      ball(land, x * 0.85 + 0.18 * j, 0.09, z * 0.85, 0.105, [0xffbbbc, ivory, gold][j], true)
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++)
      ball(land, side * (2.6 + i * 0.37), 0.15, -2 + Math.sin(i), 0.56, i % 2 ? 0x447f83 : 0x69978b)
    for (let i = 0; i < 7; i++)
      ball(
        land,
        side * (2.55 + i * 0.21),
        0.55,
        -1.65 + Math.sin(i * 0.55),
        0.13,
        i % 2 ? gold : 0xffa8b2,
        true,
      )
  }
  const tower = (r: number, h: number, y: number, c: number, top = r, lit = false) =>
    round(land, 0, y, -2.6, r, h, c, top, lit)
  tower(1.75, 0.32, 0.16, navy)
  for (let i = 0; i < 5; i++) tower(1.52 - i * 0.1, 1, 0.8 + i, i % 2 ? rose : ivory, 1.42 - i * 0.1)
  tower(1.58, 0.22, 5.4, navy)
  tower(1.35, 0.12, 5.56, gold)
  tower(0.96, 1.37, 6.27, 0xffe499, 0.96, true)
  tower(1.35, 0.18, 7, navy)
  tower(1.34, 1.13, 7.61, rose, 0.07)
  ball(land, 0, 8.25, -2.6, 0.18, gold, true)
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8
    round(land, Math.sin(a) * 1.45, 5.85, -2.6 + 1.45 * Math.cos(a), 0.038, 0.8, navy)
    if (i % 2 === 0) round(land, Math.sin(a), 6.28, -2.6 + Math.cos(a), 0.053, 1.4, navy)
  }
  const rail = part(land, new T.TorusGeometry(1.45, 0.05, 6, 48), navy, 0, 6.25, -2.6)
  rail.rotation.x = Math.PI / 2
  for (const y of [2.75, 4.55]) {
    ball(land, 0, y, -1.47, 0.34, navy).scale.z = 0.78
    ball(land, 0, y, -1.34, 0.255, gold, true)
  }
  part(land, new T.BoxGeometry(1, 1.48, 0.32), navy, 0, 0.98, -1.14)
  ball(land, 0, 1.68, -1.14, 0.5, navy).scale.z = 0.35
  ball(land, 0.27, 1, -0.95, 0.077, gold, true)
  for (let i = 0; i < 3; i++)
    part(land, new T.BoxGeometry(1.5, 0.11, 0.34), ivory, 0, 0.27 - i * 0.1, -0.86 + i * 0.3)
  beam.position.set(0, 6.23, -2.6)
  const cone = round(beam, 5, 0, 0, 1.65, 10, 0xffed97, 0.1, true)
  cone.rotation.z = Math.PI / 2
  cone.material.transparent = true
  cone.material.opacity = 0.2
  cone.material.depthWrite = false
  const glow = new T.PointLight(gold, 8, 6)
  glow.position.set(0, 2, -0.48)
  land.add(glow)
  // The upper gallery is built around the same striped shaft as the shore lighthouse.
  const brass = 0xd99a51
  const collar = (y: number, r: number, h: number, color: number) => round(platform, 0, y, 0, r, h, color)
  const strut = (a: T.Vector3, b: T.Vector3, r: number, color: number) => {
    const axis = b.clone().sub(a)
    const mesh = part(platform, new T.CylinderGeometry(r, r, axis.length(), 10), color, 0, 0, 0)
    mesh.position.lerpVectors(a, b, 0.5)
    mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize())
    return mesh
  }
  for (let i = 0; i < 5; i++) {
    const radius = 1.87 + i * 0.16
    round(platform, 0, -1.75 - i * 2.5, 0, radius + 0.16, 2.5, i % 2 ? rose : ivory, radius)
  }
  collar(-0.26, 2.95, 0.5, navy)
  collar(-0.12, 2.97, 0.085, brass)
  collar(-0.48, 2.95, 0.065, brass)
  round(platform, 0, -0.7, 0, 2.08, 0.4, 0x664158, 2.73)
  collar(-0.96, 2.12, 0.14, navy)
  collar(-1.08, 2.02, 0.1, brass)
  for (let i = 0; i < 12; i++) {
    const angle = ((i + 0.5) * Math.PI) / 6
    const radial = (d: number, y: number) => new T.Vector3(d * Math.sin(angle), y, d * Math.cos(angle))
    strut(radial(1.91, -1.54), radial(2.83, -0.49), 0.083, navy)
    const pin = radial(2.955, -0.3)
    ball(platform, pin.x, pin.y, pin.z, 0.056, gold, true)
  }
  for (const angle of [-1.06, 0, 1.06]) {
    const frame = new T.Group()
    platform.add(frame)
    frame.rotation.y = angle
    frame.position.set(1.965 * Math.sin(angle), -2.1, 1.965 * Math.cos(angle))
    frame.rotateX(0.064)
    const rim = part(frame, new T.TorusGeometry(0.425, 0.083, 8, 32), navy, 0, 0, 0)
    rim.scale.z = 1.4
    part(frame, new T.TorusGeometry(0.351, 0.036, 8, 32), brass, 0, 0, 0.063)
    part(frame, new T.CircleGeometry(0.35, 32), 0xffda83, 0, 0, 0.045, true)
    for (const axis of [0, 1])
      part(frame, new T.BoxGeometry(0.69, 0.045, 0.044), navy, 0, 0, 0.087).rotation.z = (axis * Math.PI) / 2
  }
  // Brass spotting scope on the seaward rail, outside the walkable circle.
  const scope = new T.Group()
  scope.position.set(-1.9, 0, -1.86)
  platform.add(scope)
  round(scope, 0, 0.12, 0, 0.24, 0.2, navy, 0.16)
  round(scope, 0, 0.69, 0, 0.075, 1.12, brass)
  ball(scope, 0, 1.3, 0, 0.18, navy)
  const barrel = new T.Group()
  barrel.position.y = 1.49
  barrel.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(-0.88, 0.35, -0.52).normalize())
  scope.add(barrel)
  round(barrel, 0, 0, 0, 0.125, 1.02, 0x355469, 0.207)
  round(barrel, 0, -0.59, 0, 0.095, 0.22, brass)
  round(barrel, 0, -0.72, 0, 0.132, 0.075, navy)
  round(barrel, 0, 0.48, 0, 0.235, 0.17, brass)
  round(barrel, 0, 0.57, 0, 0.19, 0.025, 0x6ac3d4)
  round(barrel, 0, -0.36, 0, 0.16, 0.09, brass)
  // Warm navigation lantern opposite the scope.
  const lamp = new T.Group()
  lamp.position.set(1.96, 0, -1.96)
  platform.add(lamp)
  round(lamp, 0, 0.68, 0, 0.07, 1.36, navy)
  round(lamp, 0, 1.33, 0, 0.24, 0.11, brass)
  round(lamp, 0, 1.62, 0, 0.19, 0.48, 0xffe8a1, 0.19, true)
  round(lamp, 0, 1.99, 0, 0.32, 0.28, navy, 0.055)
  ball(lamp, 0, 2.15, 0, 0.069, gold, true)
  for (const x of [-0.14, 0.14]) round(lamp, x, 1.62, 0.13, 0.022, 0.49, navy)
  const pool = new T.PointLight(0xffbd66, 3, 3.6)
  pool.position.set(1.76, 1.65, -1.51)
  platform.add(pool)
  round(platform, 0, -0.03, 0, 2.85, 0.08, 0xd38e73)
  for (let i = -6; i <= 6; i++)
    part(
      platform,
      new T.BoxGeometry(Math.sqrt(8 - (i * 0.4) ** 2) * 2, 0.02, 0.36),
      i % 2 ? 0xf4bc87 : 0xffce96,
      0,
      0.012,
      i * 0.4,
    )
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12,
      x = 2.77 * Math.cos(a),
      z = 2.77 * Math.sin(a)
    round(platform, x, 0.46, z, 0.04, 0.9, navy)
    ball(platform, x, 0.96, z, 0.078, gold, true)
  }
  part(platform, new T.TorusGeometry(2.77, 0.055, 6, 48), navy, 0, 0.9, 0).rotation.x = Math.PI / 2
  // Inlaid compass rose and a thin inner handrail along the far edge.
  part(platform, new T.RingGeometry(0.72, 0.76, 48), 0x995755, 0, 0.029, 0).rotation.x = -Math.PI / 2
  for (let i = 0; i < 8; i++) {
    const rosePoint = new T.Shape()
    rosePoint.moveTo(-0.11, 0)
    rosePoint.lineTo(0, i % 2 ? 0.47 : 0.9)
    rosePoint.lineTo(0.11, 0)
    const needle = part(
      platform,
      new T.ShapeGeometry(rosePoint),
      i % 2 ? ivory : 0xad5850,
      0,
      0.032 + i * 0.0006,
      0,
    )
    needle.rotation.set(-Math.PI / 2, 0, (i * Math.PI) / 4)
  }
  round(platform, 0, 0.043, 0, 0.115, 0.012, brass)
  part(platform, new T.TorusGeometry(2.77, 0.024, 6, 32, Math.PI), brass, 0, 0.47, 0).rotation.x =
    -Math.PI / 2
  const role = current().role
  const contact = contactMap(),
    book = storyBook(),
    poses = poseLibrary(),
    gear = createAccessories(scene, contact)
  let closed = false,
    deck = false,
    close = false,
    frame = 0,
    last = performance.now(),
    sent = 0
  const actors = current().profiles.map(({ species }, i) => {
    const shadow = part(new T.Group(), new T.PlaneGeometry(1.8, 1.8), 0x40234a, 0, 0.05, 0, true)
    scene.add(shadow)
    shadow.rotation.x = -Math.PI / 2
    Object.assign(shadow.material, { map: contact, transparent: true, opacity: 0.65, depthWrite: false })
    const actor = {
      species,
      shadow,
      doll: null as ReturnType<typeof createPaper> | null,
      gear: gear.actor(),
      button: document.createElement('button'),
      x: i ? 1 : -1,
      z: 2.3,
    }
    poses.actorSheet(species).then((sheet) => {
      if (closed) {
        sheet.map.dispose()
        return
      }
      actor.doll = createPaper(sheet, figureHeights[species], camera, book, species, poses)
      scene.add(actor.doll.root)
    })
    return actor
  })
  const me = actors[role],
    keys = new Set<string>()
  let goal = { x: me.x, z: me.z }
  let approaching = false
  function approachScope() {
    if (!deck || document.querySelector('dialog.trip-keepsake[open]')) return
    keys.clear()
    goal = scopeSpot
    approaching = true
    scopeState('walking')
  }
  function cancelScope() {
    if (!approaching) return
    approaching = false
    scopeState('cancel')
    goal = { x: me.x, z: me.z }
  }
  const tracking = exploreCamera()
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      a = w / h
    const height = Math.max(deck ? 13 : 15.5, (deck ? 7.4 : 9.8) / a)
    camera.top = height * 0.5
    camera.bottom = -camera.top
    camera.right = height * a * 0.5
    camera.left = -camera.right
    const y = deck ? 0.27 : 1.3
    camera.position.set(0, y + 15, 21)
    camera.lookAt(0, y, 0)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(w, h, false)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()
  const key = (e: KeyboardEvent) => {
    if (document.querySelector('dialog.trip-keepsake[open],dialog.sky-watch[open],dialog.stargaze[open]')) {
      keys.clear()
      return
    }
    if (!['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code))
      return
    e.preventDefault()
    e.stopPropagation()
    if (e.type === 'keydown') cancelScope()
    if (e.type === 'keydown') keys.add(e.code)
    else {
      keys.delete(e.code)
      goal = { x: me.x, z: me.z }
    }
  }
  function point(e: PointerEvent) {
    const rect = canvas.getBoundingClientRect(),
      ray = new T.Raycaster()
    ray.setFromCamera(
      new T.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        1 - ((e.clientY - rect.top) / rect.height) * 2,
      ),
      camera,
    )
    const v = new T.Vector3()
    if (deck) {
      const center = barrel.getWorldPosition(v).project(camera)
      const px = rect.left + ((1 + center.x) * rect.width) / 2,
        py = rect.top + ((1 - center.y) * rect.height) / 2
      if (Math.hypot(e.clientX - px, e.clientY - py) < 26 || ray.intersectObject(scope, true).length)
        return approachScope()
      cancelScope()
    }
    if (
      !deck &&
      !faded &&
      ray
        .intersectObjects(land.children, false)
        .some((h) => Math.abs(h.point.x) < 1.6 && h.point.y > 0.3 && h.point.z < -0.8)
    )
      goal = { x: 0, z: -0.18 }
    else if (ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0)), v)) goal = v
  }
  const blur = () => keys.clear()
  window.addEventListener('keydown', key, true)
  window.addEventListener('keyup', key, true)
  window.addEventListener('blur', blur)
  canvas.addEventListener('pointerdown', point)
  let reported = { x: me.x, z: me.z }
  function report() {
    reported = { x: me.x, z: me.z }
    send({ x: me.x, z: me.z, deck })
  }
  function change(up: boolean) {
    cancelScope()
    tracking.reset()
    deck = up
    platform.visible = deck
    land.visible = !deck
    me.x = role ? 0.89 : -0.89
    me.z = deck ? 0.25 : -0.23
    goal = { x: me.x, z: me.z }
    resize()
    report()
  }
  platform.visible = false
  report()
  let faded = false
  const blocks = land.children.filter(
    (o): o is T.Mesh<T.BufferGeometry, T.Material> =>
      o instanceof T.Mesh && Math.abs(o.position.x) < 1.85 && o.position.y > 0.28 && o.position.z < -0.8,
  )
  function towerFade(hide: boolean) {
    if (hide === faded) return
    faded = hide
    for (const block of blocks) {
      block.material.transparent = hide
      block.material.depthWrite = !hide
      block.material.opacity = hide ? 0.22 : 1
      block.material.needsUpdate = true
    }
  }
  function animate(now: number) {
    const dt = Math.max(0.001, Math.min(0.06, (now - last) / 1000))
    last = now
    const pressed = (a: string, b: string) => Number(keys.has(a) || keys.has(b))
    const dx = pressed('ArrowRight', 'KeyD') - pressed('ArrowLeft', 'KeyA'),
      dz = pressed('ArrowDown', 'KeyS') - pressed('ArrowUp', 'KeyW')
    if (dx || dz) goal = { x: me.x + dx, z: me.z + dz }
    const p = current(),
      other = p.rewards?.companion
    // Approach the door around the tower, even from directly behind it.
    const route =
      !deck && !dx && !dz && goal.z === -0.18 && me.z < -2.4 ? { x: me.x < 0 ? -2.35 : 2.35, z: -1.95 } : goal
    actors.forEach((a, i) => {
      const local = i === role,
        to = local ? route : other
      const visible = !!to && (local || other?.deck === deck)
      a.shadow.visible = visible
      if (a.doll) a.doll.root.visible = visible
      if (!to || !visible) return
      const ox = a.x,
        oz = a.z,
        dist = Math.hypot(to.x - ox, to.z - oz),
        step = Math.min(1, (dt * (local ? 3.65 : 5)) / Math.max(0.001, dist))
      a.x += (to.x - ox) * step
      a.z += (to.z - oz) * step
      const radius = Math.hypot(a.x, a.z),
        limit = deck ? 2.4 : beaconWalkRadius
      if (radius > limit) {
        a.x *= limit / radius
        a.z *= limit / radius
      }
      const d = Math.max(0.001, Math.hypot(a.x, a.z + 2.6))
      if (local && !deck && d < 1.88) {
        a.x *= 1.88 / d
        a.z = ((a.z + 2.6) * 1.88) / d - 2.6
      }
      const moving = Math.hypot(a.x - ox, a.z - oz) > 0.001
      if (local && (reported.x !== me.x || reported.z !== me.z) && now - sent > 145) {
        report()
        sent = now
      }
      if (!a.doll) return
      const doll = a.doll
      const partner = actors[1 - i]
      const dx = a.x - partner.x,
        dz = a.z - partner.z
      const offset =
        other?.deck === deck
          ? Math.max(0, 1.12 - Math.abs(dx)) * 0.5 * Math.max(0, 1 - Math.abs(dz) / 1.6)
          : 0
      const displayX = a.x + offset * (dx === 0 ? (i ? 1 : -1) : Math.sign(dx))
      doll.root.position.set(displayX, 0, a.z)
      a.shadow.position.set(displayX, 0.052, a.z)

      const { art, motion } = doll.update({
        dt,
        time: now / 1000,
        moving,
        heading: (a.x - ox) / dt,
        depth: (a.z - oz) / dt,
        focus: false,
        jump: 0,
        scale: 1,
        greeting: 0,
      })
      doll.mesh.renderOrder = 2 + a.z * 0.1
      a.gear.set(dressed(p.outfits, p.rewards?.ribbons)[i])
      a.gear.animate(doll, doll.cutout, a.species, art, motion, i ? -1 : 1, a.x, a.z, 0xffffff, a.button)
    })
    if (approaching && Math.hypot(me.x - scopeSpot.x, me.z - scopeSpot.z) < 0.01) {
      approaching = false
      report()
      scopeState('ready')
    }
    towerFade(!deck && actors.some((a) => a.shadow.visible && Math.abs(a.x) < 2 && a.z < -2))
    const next = Math.hypot(me.x, me.z + 0.5) < 1.55
    if (close !== next) {
      close = next
      near(next)
    }
    if (!deck) {
      const [x, z] = tracking.follow(me.x, me.z, dt, camera.right, camera.top, reduced.matches)
      camera.position.set(x, 16.3, 21 + z)
    }
    beam.rotation.y = reduced.matches ? 0 : (now * Math.PI) / 24000
    renderer.render(scene, camera)
    frame = requestAnimationFrame(animate)
  }
  frame = requestAnimationFrame(animate)
  return {
    change,
    approachScope,
    posePhoto(pose: PhotoPose, wide: boolean, event?: import('./celestial').SkyEvent) {
      if (closed || current().rewards?.companion?.deck !== deck) return null
      return frameCouple(
        camera,
        poses,
        actors.map((a) => ({ ...a, paper: a.doll })),
        pose,
        wide,
        0xffffff,
        (cam) =>
          nightPrint(renderer, scene, cam, current().rewards?.stamps === 15, current().rewards!.day, event),
      )
    },
    approach() {
      goal = { x: 0, z: -0.18 }
    },
    dispose() {
      closed = true
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('keyup', key, true)
      window.removeEventListener('blur', blur)
      canvas.removeEventListener('pointerdown', point)
      actors.forEach((a) => {
        a.gear.clear()
        a.doll?.mesh.material.map?.dispose()
        a.doll?.dispose()
      })
      gear.dispose()
      poses.dispose()
      contact.dispose()
      book.dispose()
      scene.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose()
          o.material.dispose()
        }
      })
      renderer.dispose()
    },
  }
}
