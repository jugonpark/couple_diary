import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { goods, type GoodId } from '../shop/gardenShop'

// A single coloured geometry per design is shared by the shop and all its copies.
function model(item: GoodId, serving = false) {
  const ball = new T.SphereGeometry(1, 12, 9)
  const cone = new T.ConeGeometry(1, 1, 16)
  const rod = new T.CylinderGeometry(1, 1, 1, 16)
  const soft = new RoundedBoxGeometry(1, 1, 1, 2, 0.105)
  const parts: T.BufferGeometry[] = []
  function part(
    base: T.BufferGeometry,
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    ry = 0,
    rz = 0,
    rx = 0,
  ) {
    const g = base.index ? base.toNonIndexed() : base.clone()
    g.scale(w, h, d).rotateX(rx).rotateZ(rz).rotateY(ry).translate(x, y, z)
    const c = new T.Color(color)
    const colors = new T.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3)
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, c.r, c.g, c.b)
    g.setAttribute('color', colors)
    parts.push(g)
  }
  const puff = (x: number, y: number, z: number, r: number, h: number, c: string, d = r) =>
    part(ball, c, x, y, z, r, h, d)
  const pole = (x: number, y: number, z: number, r: number, h: number, c: string, angle = 0) =>
    part(rod, c, x, y, z, r, h, r, 0, angle)
  const at = (x: number, y: number, z = 0): [number, number, number] => [x, y, z]
  const rad = 0
  const cream = '#fff3d5',
    red = '#dc4662',
    wood = '#a05536',
    gold = '#ffbf30'
  if (item === 'mushroom') {
    for (const s of [-1, 1]) {
      const r = s === 1 ? 0.22 : 0.31
      pole(...at(s * 0.21, r * 0.7), 0.115, r * 1.4, '#ffedcf')
      puff(...at(s * 0.21, r * 1.48), r, r * 0.75, s === 1 ? '#ff9747' : '#e34345')
      for (const j of [-1, 0, 1])
        puff(
          ...at(s * 0.21 + j * r * 0.61, r * (j === 0 ? 2.16 : 1.79), r * (j === 0 ? 0.32 : 0.6)),
          0.052,
          0.046,
          '#fff9df',
        )
    }
  } else if (item === 'rabbit') {
    puff(...at(0, 0.235), 0.23, 0.24, '#fff5da')
    puff(...at(0, 0.46), 0.32, 0.27, '#fff5da')
    for (const s of [-1, 1]) {
      for (const inner of [false, true])
        part(
          ball,
          inner ? '#ff94a0' : '#fff5da',
          ...at(s * 0.135, 0.79, inner ? 0.065 : 0),
          inner ? 0.055 : 0.09,
          inner ? 0.172 : 0.24,
          0.062,
          rad,
          -s * 0.22,
        )
      puff(...at(s * 0.12, 0.485, 0.29), 0.034, 0.04, '#48231e')
      puff(...at(s * 0.19, 0.43, 0.25), 0.05, 0.025, '#fa8898')
      puff(...at(s * 0.125, 0.108, 0.154), 0.106, 0.086, '#fff5da')
    }
    puff(...at(0, 0.423, 0.315), 0.036, 0.027, '#7d4738')
  } else if (item === 'house') {
    pole(...at(0, 0.35), 0.061, 0.7, '#9c563a')
    part(soft, '#ffd07f', ...at(0, 0.766), 0.55, 0.48, 0.4, rad)
    for (const s of [-1, 1]) part(soft, '#cf4a41', ...at(s * 0.16, 1.04), 0.49, 0.11, 0.58, rad, -s * 0.62)
    puff(...at(0, 0.815, 0.21), 0.119, 0.119, '#542f38')
    part(soft, '#9c563a', ...at(0, 0.643, 0.27), 0.07, 0.07, 0.22, rad)
  } else if (item === 'lamp') {
    pole(...at(0, 0.12), 0.26, 0.2, '#376061')
    pole(...at(0, 0.46), 0.064, 0.64, '#376061')
    puff(...at(0, 0.795), 0.265, 0.268, '#ffdf6c')
    part(cone, '#3a716c', ...at(0, 1.07), 0.32, 0.26, 0.32)
    puff(...at(0, 1.23), 0.064, 0.079, '#ffb34d')
    for (const s of [-1, 1]) pole(...at(s * 0.247, 0.782), 0.023, 0.46, '#376061')
  } else if (item === 'pinwheel') {
    pole(0, 0.56, 0, 0.033, 1.12, wood)
    ;['#ef4165', '#feaf30', '#52b69e', '#7299ed', '#c077da', '#fb838b'].forEach((c, i) => {
      const a = (i * Math.PI) / 3
      part(cone, c, 0.2 * Math.cos(a), 1.07 + 0.2 * Math.sin(a), 0.064, 0.122, 0.39, 0.055, 0, a + 1.26)
    })
    puff(0, 1.07, 0.14, 0.083, 0.082, gold)
  } else if (item === 'potted') {
    pole(0, 0.17, 0, 0.26, 0.33, '#df6746')
    pole(0, 0.317, 0, 0.297, 0.105, '#ffa06d')
    pole(0, 0.376, 0, 0.263, 0.027, wood)
    for (const j of [-1, 0, 1]) {
      const h = j === 0 ? 0.92 : 0.76,
        x = j * 0.19
      pole(x * 0.8, (h + 0.33) / 2, 0, 0.018, h - 0.33, '#548552', -0.19 * j)
      for (const s of [-1, 1]) {
        part(ball, '#75b842', x + s * 0.06, 0.53, 0.025, 0.056, 0.135, 0.038, 0, -s * 0.65)
        part(ball, j === 0 ? red : '#ffa225', x + s * 0.052, h, 0, 0.079, 0.134, 0.105, 0, -s * 0.34)
      }
      puff(x, h - 0.012, 0.075, 0.085, 0.11, j === 0 ? '#ff8491' : '#ffcf53')
    }
  } else if (item === 'duck') {
    puff(0, 0.221, 0, 0.299, 0.218, '#ffd242', 0.34)
    puff(0, 0.49, 0.083, 0.268, 0.251, '#ffdc45')
    puff(0, 0.445, 0.33, 0.136, 0.049, '#ef7f22', 0.108)
    for (const s of [-1, 1]) {
      puff(s * 0.122, 0.516, 0.306, 0.033, 0.043, '#45272f')
      puff(s * 0.166, 0.465, 0.28, 0.044, 0.021, '#ff9271')
      puff(s * 0.235, 0.254, 0, 0.108, 0.128, gold, 0.2)
      puff(s * 0.148, 0.054, 0.151, 0.097, 0.046, '#f48827', 0.151)
    }
    part(ball, '#ffe88a', 0.02, 0.74, 0.09, 0.046, 0.084, 0.06, 0, 0.52)
  } else if (item === 'mailbox') {
    pole(0, 0.36, 0, 0.074, 0.686, wood)
    part(soft, red, 0, 0.795, 0, 0.6, 0.492, 0.44)
    part(soft, '#fe7c70', 0, 1.044, 0, 0.704, 0.097, 0.534)
    part(soft, '#652f3a', 0, 0.892, 0.226, 0.432, 0.057, 0.03)
    part(soft, cream, 0, 0.715, 0.23, 0.24, 0.14, 0.02)
    for (const s of [-1, 1]) part(ball, red, s * 0.02, 0.715, 0.25, 0.026, 0.048, 0.012, 0, -s * 0.66)
    pole(0.318, 0.974, 0, 0.025, 0.446, '#644054')
    part(soft, gold, 0.406, 1.145, 0, 0.19, 0.119, 0.044)
  } else if (item === 'pine') {
    pole(0, 0.184, 0, 0.102, 0.34, wood)
    for (let i = 0; i < 3; i++) {
      const r = 0.425 - 0.077 * i
      part(cone, ['#39835a', '#53a873', '#7bbd6b'][i], 0, 0.53 + i * 0.255, 0, r, 0.6, r)
      for (let j = 0; j < 8; j++) {
        const a = ((j + 0.35 * i) * Math.PI) / 4
        puff(
          0.77 * r * Math.sin(a),
          0.367 + i * 0.255,
          0.77 * r * Math.cos(a),
          0.051,
          0.052,
          j % 2 ? red : gold,
        )
      }
    }
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 0.4
      part(cone, gold, 0.068 * Math.sin(a), 1.36 + 0.068 * Math.cos(a), 0, 0.081, 0.172, 0.055, 0, -a)
    }
  } else if (item === 'table') {
    pole(0, 0.057, 0, 0.269, 0.09, wood)
    pole(0, 0.29, 0, 0.082, 0.5, wood)
    pole(0, 0.534, 0, 0.463, 0.1, '#d9945e')
    pole(0, 0.596, 0, 0.44, 0.041, cream)
    for (const s of [-1, 1]) {
      pole(0.215 * s, 0.659, 0, 0.116, 0.082, '#ea9d79')
      if (serving) continue
      pole(0.215 * s, 0.731, 0, 0.087, 0.139, s === 1 ? '#64bbbf' : '#fe839b')
      pole(0.215 * s, 0.805, 0, 0.07, 0.008, '#925028')
      puff(0.312 * s, 0.733, 0, 0.043, 0.043, cream)
    }
    puff(0, 0.681, -0.22, 0.105, 0.065, gold)
  } else if (item === 'balloons') {
    part(soft, '#ea6385', 0, 0.119, 0, 0.3, 0.22, 0.3)
    part(soft, gold, 0, 0.126, 0, 0.066, 0.254, 0.317)
    for (const i of [-1, 0, 1]) {
      const h = i ? 1 : 1.35
      pole(i * 0.103, h / 2 + 0.08, 0, 0.012, h, '#ffe3ac', -i * 0.204)
      puff(i * 0.2, h, i === 1 ? 0.075 : 0, 0.203, 0.268, ['#f884af', '#ffce48', '#66c1d9'][i + 1])
      puff(i * 0.2 - 0.071, h + 0.124, i === 1 ? 0.221 : 0.15, 0.036, 0.06, '#fff8ee')
    }
  } else if (item === 'fountain') {
    pole(0, 0.097, 0, 0.48, 0.17, '#88aaad')
    pole(0, 0.211, 0, 0.52, 0.126, '#e6ddc5')
    pole(0, 0.274, 0, 0.47, 0.037, '#57cddc')
    pole(0, 0.451, 0, 0.096, 0.328, '#a4bbbd')
    pole(0, 0.63, 0, 0.28, 0.109, '#fff1da')
    pole(0, 0.69, 0, 0.236, 0.027, '#52bdd4')
    puff(0, 0.814, 0, 0.078, 0.191, '#79dfec')
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3
      for (let j = 0; j < 5; j++) {
        const r = 0.219 + 0.044 * j
        puff(r * Math.cos(a), 0.69 + 0.061 * j - 0.039 * j * j, r * Math.sin(a), 0.034, 0.045, '#81deed')
      }
    }
  }
  const result = mergeGeometries(parts)
  for (const g of [...parts, ball, cone, rod, soft]) g.dispose()
  result.computeBoundingBox()
  return result
}

const thumbnails = new Map<GoodId, string>()
export function gardenModels() {
  const geometry = new Map<GoodId, T.BufferGeometry>()
  let serving: T.BufferGeometry | undefined
  const paint = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.94 })
  function create(id: GoodId) {
    if (!geometry.has(id)) geometry.set(id, model(id))
    const mesh = new T.Mesh(geometry.get(id)!, paint)
    mesh.castShadow = mesh.receiveShadow = true
    return mesh
  }
  function previews(renderer: T.WebGLRenderer) {
    if (thumbnails.size === goods.length) return thumbnails
    const scene = new T.Scene(),
      cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 20)
    const key = new T.DirectionalLight(0xffefda, 2.3)
    key.position.set(-2, 6, 4)
    scene.add(key, new T.HemisphereLight(0xfff8ec, 0xffdccb, 1.94))
    // Downsample the single-sample target in the UI. Each read must see this item's colour buffer.
    const w = 192
    const target = new T.WebGLRenderTarget(w, w)
    target.texture.colorSpace = T.SRGBColorSpace
    const prior = renderer.getRenderTarget()
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = w
    const ctx = canvas.getContext('2d')!
    const out = ctx.createImageData(w, w)
    const pixels = new Uint8Array(w * w * 4)
    try {
      for (const g of goods) {
        renderer.setRenderTarget(target)
        const m = create(g.id)
        m.castShadow = m.receiveShadow = false
        const bounds = m.geometry.boundingBox!
        const size = bounds.getSize(new T.Vector3())
        const scale = 1.55 / Math.max(size.x, size.y, size.z)
        m.scale.setScalar(scale)
        m.position.copy(bounds.getCenter(new T.Vector3())).multiplyScalar(-scale)
        scene.add(m)
        cam.position.set(1.5, 2, 5)
        cam.lookAt(0, 0, 0)
        renderer.render(scene, cam)
        renderer.readRenderTargetPixels(target, 0, 0, w, w, pixels)
        for (let y = 0; y < w; y++)
          out.data.set(pixels.subarray(y * w * 4, (y + 1) * w * 4), (w - y - 1) * w * 4)
        ctx.putImageData(out, 0, 0)
        thumbnails.set(g.id, canvas.toDataURL())
        scene.remove(m)
      }
    } finally {
      renderer.setRenderTarget(prior)
      target.dispose()
      renderer.shadowMap.needsUpdate = true
    }
    return thumbnails
  }
  return {
    create,
    table: (active: boolean) => (active ? (serving ??= model('table', true)) : geometry.get('table')!),
    previews,
    dispose() {
      geometry.forEach((g) => g.dispose())
      paint.dispose()
      serving?.dispose()
    },
  }
}
