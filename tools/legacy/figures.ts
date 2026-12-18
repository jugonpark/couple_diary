import * as T from 'three'
import { felt, skyLight, rimLight } from '../../src/felt.ts'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'

const paths = ['/tools/legacy/bear.glb', '/tools/legacy/raccoon.glb']
const loader = new GLTFLoader()

function release(root: T.Object3D) {
  const resources = new Set<{ dispose: () => void }>()
  root.traverse((o) => {
    if (o instanceof T.SkinnedMesh) resources.add(o.skeleton)
    if (!(o instanceof T.Mesh)) return
    resources.add(o.geometry)
    for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
      resources.add(mat)
      for (const value of Object.values(mat)) if (value instanceof T.Texture) resources.add(value)
    }
  })
  for (const resource of resources) resource.dispose()
}

function book(r: boolean) {
  const prop = new T.Group()
  const pages = felt(new T.MeshStandardMaterial({ color: 0xffefcd }))
  const cover = felt(new T.MeshStandardMaterial({ color: r ? 0x993a57 : 0x248581 }))
  for (const side of [-1, 1]) {
    const half = new T.Group()
    half.rotation.y = side * 0.4
    for (const face of [true, false]) {
      const page = new T.Mesh(
        new T.BoxGeometry(0.31, face ? 0.335 : 0.35, face ? 0.055 : 0.018),
        face ? pages : cover,
      )
      page.position.set(0.155 * side, face ? 0.01 : 0, face ? 0 : 0.038)
      page.castShadow = page.receiveShadow = true
      half.add(page)
    }
    prop.add(half)
  }
  prop.rotation.x = 0.21
  prop.position.set(0, 0.67, 0.56)
  return prop
}

export type Motion = {
  x: number
  z: number
  dx: number
  dz: number
  dt: number
  moving: boolean
  focus: boolean
  face: number
  scale: number
  jump: number
  greeting: number
}
export function createFigure(gltf: Pick<GLTF, 'scene' | 'animations'>, modelIndex: number) {
  const source = gltf.scene
  source.updateMatrixWorld(true)
  const box = new T.Box3().setFromObject(source, true)
  const size = box.getSize(new T.Vector3())
  const center = box.getCenter(new T.Vector3())
  if (!Number.isFinite(size.length()) || size.y < 1e-6 || Math.max(size.x, size.z) < 1e-6)
    throw Error('피규어의 크기를 확인할 수 없어요.')
  let meshes = 0
  source.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    meshes++
    o.castShadow = o.receiveShadow = true
    for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
      if (mat instanceof T.MeshStandardMaterial) felt(mat)
    }
  })
  if (!meshes) throw Error('빈 모델')
  // Keep the animated nodes intact. Only the outer transform owns game movement.
  const root = new T.Group(),
    spin = new T.Group(),
    base = new T.Group()
  const raccoon = modelIndex === 1
  root.name = raccoon ? 'RaccoonFigure' : 'BearFigure'
  const factor = Math.min((raccoon ? 2.1 : 2.22) / size.y, 1.92 / Math.max(size.x, size.z))
  base.scale.setScalar(factor)
  base.position.set(-center.x * factor, -box.min.y * factor, -center.z * factor)
  base.add(source)
  const prop = book(raccoon)
  spin.add(base)
  root.add(spin)
  root.rotation.y = Math.PI / 4
  const clips = gltf.animations.filter((c) => c.duration > 0 && c.tracks.length > 0)
  const mixer = clips.length ? new T.AnimationMixer(source) : undefined
  const find = (pattern: RegExp) => clips.find((clip) => pattern.test(clip.name))
  const walk = find(/walk|run|move|걷기/i)
  const read = find(/read|study|독서/i)
  const idle = find(/idle|stand|rest|대기/i) ?? clips.find((c) => c !== walk && c !== read)
  let current: T.AnimationAction | undefined
  function transition(clip?: T.AnimationClip) {
    if (!mixer) return
    const next = clip ? mixer.clipAction(clip) : undefined
    if (next === current) return
    if (next) {
      next.reset().play()
      if (current) current.crossFadeTo(next, 0.2, false)
      else next.fadeIn(0.14)
    } else current?.fadeOut(0.18)
    current = next
  }
  transition(idle)
  const target = new T.Quaternion(),
    axis = new T.Vector3(0, 1, 0)
  let gait = 0,
    blend = 0,
    sit = 0
  function update(m: Motion) {
    transition(m.focus ? (read ?? idle) : m.moving ? (walk ?? idle) : idle)
    mixer?.update(m.dt)
    const front = Math.PI / 4
    const steering = m.moving && Math.hypot(m.dx, m.dz) > 0.00001
    const yaw = steering ? Math.atan2(m.dx, m.dz) : front + m.face * 0.53
    target.setFromAxisAngle(axis, yaw)
    root.quaternion.slerp(target, 1 - Math.exp(-m.dt * (steering ? 12 : 6)))
    blend += ((m.moving ? 1 : 0) - blend) * (1 - Math.exp(-m.dt * 13))
    sit += ((m.focus ? 1 : 0) - sit) * (1 - Math.exp(-m.dt * 9))
    gait += m.dt * (walk ? (2 * Math.PI) / walk.duration : 9.8)
    const rock = Math.sin(gait) * blend
    const hop = m.greeting < 0 || m.focus ? 0 : T.MathUtils.clamp(m.greeting / 0.82, 0, 1)
    const lift = 4 * hop * (1 - hop)
    // Root turn follows the path. A separate child turns for the greeting without fighting steering.
    const turn = hop + Math.sin(2 * Math.PI * hop) * -0.125
    const air = m.jump
    spin.rotation.set(
      0,
      (raccoon ? -1 : 1) * (turn * 2 * Math.PI + air * 0.68),
      rock * (walk ? 0.026 : 0.085) + lift * 0.11,
      'YXZ',
    )
    const squash = m.scale - 0.025 * sit + 0.06 * lift
    spin.scale.set(1 - (squash - 1) * 0.29, squash, 1 - (squash - 1) * 0.29)
    const y = air * 0.78 + lift * 0.53 + Math.abs(rock) * (walk ? 0.023 : 0.093)
    root.position.set(m.x, y, m.z)
    if (sit > 0.5 && !prop.parent) spin.add(prop)
    if (sit <= 0.5 && prop.parent) prop.removeFromParent()
    root.userData.motion = m.focus ? 'read' : m.moving ? 'walk' : 'idle'
    return y
  }
  function dispose() {
    mixer?.stopAllAction()
    mixer?.uncacheRoot(source)
    root.removeFromParent()
    prop.removeFromParent()
    release(prop)
    release(root)
  }
  return { root, update, dispose, mixer, height: size.y * factor, width: size.x * factor }
}
export type Figure = ReturnType<typeof createFigure>
export async function loadFigure(modelIndex: number) {
  const gltf = await loader.loadAsync(paths[modelIndex])
  try {
    return createFigure(gltf, modelIndex)
  } catch (e) {
    release(gltf.scene)
    throw e
  }
}

// Render each picker portrait once with the same model, without creating another WebGL context.
export function thumbnail(renderer: T.WebGLRenderer, figure: Figure, angle = 0) {
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1.24, 1.24, 1.24, -1.24, 0.1, 20)
  const h = figure.height / 2
  camera.position.set(
    4 * (Math.cos(angle) + Math.sin(angle)),
    h + 2.45,
    4 * (Math.cos(angle) - Math.sin(angle)),
  )
  camera.lookAt(0, h, 0)
  const light = new T.DirectionalLight(0xffe6c8, 1.92)
  light.position.set(-1, 5, 4)
  scene.add(figure.root, light, skyLight(2.04), rimLight())
  const n = 384
  const target = new T.WebGLRenderTarget(n, n, { samples: 4, colorSpace: T.SRGBColorSpace })
  const previous = renderer.getRenderTarget()
  try {
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    const bytes = new Uint8Array(n * n * 4)
    renderer.readRenderTargetPixels(target, 0, 0, n, n, bytes)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = n
    const ctx = canvas.getContext('2d')!
    const image = ctx.createImageData(n, n)
    for (let y = 0; y < n; y++)
      image.data.set(bytes.subarray(y * n * 4, (y + 1) * n * 4), (n - y - 1) * n * 4)
    ctx.putImageData(image, 0, 0)
    return canvas.toDataURL()
  } finally {
    renderer.setRenderTarget(previous)
    target.dispose()
    scene.remove(figure.root)
  }
}
