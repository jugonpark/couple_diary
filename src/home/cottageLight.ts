import * as T from 'three'
import type { Period } from '../day'

// A shared soft disc for luminous fittings and the pools of light on the floor.
function feather() {
  const size = 64
  const pixels = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const r = Math.hypot((i % size) - 31.5, Math.floor(i / size) - 31.5) / 32
    pixels.set([255, 255, 255, Math.round(255 * Math.max(0, 1 - r) ** 2.6)], i * 4)
  }
  const map = new T.DataTexture(pixels, size, size)
  map.magFilter = map.minFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

export function cottageLight(
  scene: T.Scene,
  sky: T.HemisphereLight,
  key: T.DirectionalLight,
  lamp: T.Group,
  yard: T.Group,
  lantern: T.MeshBasicMaterial,
  attic: T.MeshBasicMaterial,
) {
  const mask = feather()
  const glows = new Map<number, T.MeshBasicMaterial>()
  function pool(
    parent: T.Object3D,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    alpha: number,
    flat = false,
  ) {
    let material = glows.get(alpha)
    if (!material) {
      material = new T.MeshBasicMaterial({
        map: mask,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        color: 0xffac54,
      })
      glows.set(alpha, material)
    }
    const quad = new T.Mesh(new T.PlaneGeometry(w, h), material)
    quad.rotation.x = flat ? -Math.PI / 2 : -0.545
    quad.position.set(x, y, z)
    parent.add(quad)
  }
  for (const s of [-1, 1]) {
    pool(scene, 2.98 * s, 4.46, -3.05, 2.55, 2.55, 0.52)
    pool(scene, s * 6.85, 3, -2.686, 3.25, 3.25, 0.84)
    for (let i = 0; i < 7; i++)
      pool(scene, s * (2 + i * 0.49), 3.83 - 0.36 * Math.sin((i * Math.PI) / 6), -2.86, 0.91, 0.91, 0.68)
    pool(scene, s * 1.26, 1.37, 17.76, 3.3, 3.3, 0.84)
    pool(scene, s * 0.68, 2.31, -2.64, 2.65, 2.68, 0.3)
  }
  // Physical window light shaft (sunbeam by day/dusk, moonbeam by night, hidden in rain)
  const shaftMat = new T.MeshBasicMaterial({
    map: mask,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    color: 0xfff0c8,
    opacity: 0.24,
  })
  const shaftFloor = new T.Mesh(new T.PlaneGeometry(4.2, 4.4), shaftMat)
  shaftFloor.rotation.x = -Math.PI / 2
  shaftFloor.position.set(0.35, 0.088, -0.85)
  scene.add(shaftFloor)
  pool(scene, 0, 4.93, -2.18, 2.35, 2.35, 0.54)
  pool(lamp, 0, 1.93, 0.35, 3.93, 3.93, 0.84)
  pool(lamp, 0, 0.133, 0, 4, 4, 0.65, true)
  pool(yard, 0, 1.72, 0.28, 3.7, 3.7, 0.84)
  pool(yard, 0, 0.055, 0, 4.7, 4.7, 0.65, true)
  const interior = new T.PointLight(0xffc27b, 0, 10.5, 1.4)
  interior.position.set(0, 3.3, -0.55)
  const reading = new T.PointLight(0xffad54, 0, 4.2, 1.5)
  reading.position.set(0, 1.68, 0.25)
  lamp.add(reading)
  scene.add(interior)
  const daySky = new T.Color(0xfff7ea),
    moon = new T.Color(0xa3b6ff)
  const warm = new T.Color(0xffebd0),
    duskWarm = new T.Color(0xffb47d),
    blue = new T.Color(0xaaaaff)
  let level = -1
  return {
    update(time: Period, dt: number, raining = false) {
      const target = time === 'night' ? 1 : time === 'dusk' ? 0.42 : 0
      // Physical sun/moon directional angle for indoor shadows & window light shaft
      if (time === 'dusk') {
        key.position.set(-10.5, 4.6, 5.5)
        shaftFloor.position.set(1.25, 0.088, -0.45)
        shaftFloor.scale.set(1.28, 1.18, 1)
        shaftMat.color.setHex(0xffb474)
        shaftMat.opacity = raining ? 0 : 0.26
      } else if (time === 'night') {
        key.position.set(6.5, 10.5, 4.5)
        shaftFloor.position.set(-0.55, 0.088, -0.85)
        shaftFloor.scale.set(0.95, 0.95, 1)
        shaftMat.color.setHex(0xb8ccff)
        shaftMat.opacity = raining ? 0 : 0.14
      } else {
        key.position.set(5, 11.5, 6.5)
        shaftFloor.position.set(-0.35, 0.088, -0.95)
        shaftFloor.scale.set(1.05, 1, 1)
        shaftMat.color.setHex(0xfff1cc)
        shaftMat.opacity = raining ? 0 : 0.22
      }
      shaftFloor.visible = !raining
      if (level === target) return
      level =
        level < 0 || Math.abs(level - target) < 0.002 ? target : T.MathUtils.damp(level, target, 3.2, dt)
      sky.color.copy(daySky).lerp(moon, level)
      sky.intensity = 2 - 1.06 * level
      key.color.copy(time === 'dusk' ? duskWarm : warm).lerp(blue, time === 'night' ? level : level * 0.3)
      key.intensity = 1.85 - 0.91 * level
      interior.intensity = 15.5 * level
      reading.intensity = 4.2 * level
      attic.color.set(0xb7deea).lerp(new T.Color(0xffda7b), Math.min(1, level * 2))
      lantern.color.set(0xf2ce91).lerp(new T.Color(0xffefac), level)
      for (const [a, m] of glows) {
        m.opacity = a * level
        m.visible = level > 0
      }
    },
    dispose() {
      shaftFloor.geometry.dispose()
      shaftMat.dispose()
      mask.dispose()
    },
  }
}
