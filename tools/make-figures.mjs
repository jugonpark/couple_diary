// Rebuild the two original miniatures. Coordinates are Y-up, with the face looking down +Z.
import * as T from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { mkdir, writeFile } from 'node:fs/promises'

globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend()
  }
}
const pi = Math.PI,
  sides = [-1, 1],
  cream = '#fff0db',
  ink = '#401f22',
  gold = '#ffc554'
const felt = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0 })
felt.name = 'Soft felt'
function figure(r) {
  const fur = r ? '#bd8f8c' : '#ea9d62',
    uniform = r ? '#ae405c' : '#2e416f'
  const root = new T.Group()
  root.name = r ? 'RAC001' : 'G100'
  const parts = new Map()
  function pivot(name, x, y, z, rx = 0) {
    const node = new T.Group()
    node.name = name
    node.position.set(x, y, z)
    node.rotation.x = rx
    root.add(node)
    parts.set(node, [])
    return node
  }
  // Bake all rigid details on each animated part into one draw call.
  function piece(parent, g, color, x = 0, y = 0, z = 0, rz = 0, ry = 0, rx = 0) {
    if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i))
    g.deleteAttribute('uv')
    g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz, 'YXZ')))
    g.translate(x, y, z)
    const rgb = new T.Color(color)
    const hsl = rgb.getHSL({ h: 0, s: 0, l: 0 }, T.SRGBColorSpace)
    rgb.setHSL(hsl.h, hsl.s * 0.86, hsl.l, T.SRGBColorSpace)
    const array = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < array.length; i += 3) rgb.toArray(array, i)
    g.setAttribute('color', new T.BufferAttribute(array, 3))
    parts.get(parent).push(g)
  }
  function egg(p, col, x, y, z, a, b = a, c = a, roll = 0, yaw = 0, pitch = 0) {
    const n = a > 0.28 ? 48 : a > 0.065 ? 28 : 12
    piece(p, new T.SphereGeometry(1, n, n / 2).scale(a, b, c), col, x, y, z, roll, yaw, pitch)
  }
  function thread(p, col, points, radius) {
    const curve = new T.CatmullRomCurve3(points.map((a) => new T.Vector3(...a)))
    piece(p, new T.TubeGeometry(curve, Math.max(5, points.length * 2), radius, 7), col)
    for (const a of [points[0], points.at(-1)]) egg(p, col, ...a, radius)
  }
  const body = pivot('Coat', 0, 0, 0)
  const tilt = -0.3
  const head = pivot('Head', 0, 1.54, -0.035, tilt)
  const sx = r ? 0.704 : 0.678,
    sy = r ? 0.506 : 0.514,
    sz = 0.55
  piece(head, new T.SphereGeometry(1, 96, 64).scale(sx, sy, sz), fur)
  // Print the facial markings on the ellipsoid with only a depth-buffer clearance.
  function faceZ(x, y) {
    return sz * Math.sqrt(Math.max(0.015, 1 - (x / sx) ** 2 - (y / sy) ** 2))
  }
  function patch(col, x, y, w, h, layer, slope = 0, power = 1) {
    const segments = w > 0.2 ? 52 : 24
    const g = new T.PlaneGeometry(2, 2, segments, segments),
      pts = g.attributes.position,
      normals = g.attributes.normal
    const normal = new T.Vector3()
    const round = (n) => Math.sign(n) * Math.pow(Math.abs(n), power)
    for (let i = 0; i < pts.count; i++) {
      const u = pts.getX(i),
        v = pts.getY(i)
      const dx = u * Math.sqrt(1 - v * v * 0.5),
        dy = v * Math.sqrt(1 - u * u * 0.5)
      const px = x + w * round(dx),
        py = y + h * round(dy) + slope * round(dx)
      const z = faceZ(px, py)
      normal.set(px / (sx * sx), py / (sy * sy), z / (sz * sz)).normalize()
      const gap = layer * 0.0009
      pts.setXYZ(i, px + normal.x * gap, py + normal.y * gap, z + normal.z * gap)
      normals.setXYZ(i, normal.x, normal.y, normal.z)
    }
    piece(head, g, col)
  }
  function mark(col, coords, rad, offset = 0.016) {
    thread(
      head,
      col,
      coords.map(([x, y]) => [x, y, faceZ(x, y) + offset]),
      rad,
    )
  }
  for (const s of sides) {
    const ex = 0.462 * s,
      ey = r ? 0.36 : 0.396
    egg(head, fur, ex, ey, -0.08, 0.222, r ? 0.273 : 0.219, 0.16, -s * 0.42)
    egg(head, r ? cream : '#985536', ex, ey, 0.003, 0.162, r ? 0.218 : 0.149, 0.104, -s * 0.42)
    if (r) egg(head, '#f9aa9e', ex, ey, 0.049, 0.114, 0.159, 0.076, -s * 0.42)
  }
  if (r) {
    egg(head, fur, -0.041, 0.5, 0.09, 0.125, 0.063, 0.075, -0.35)
    egg(head, fur, 0.05, 0.486, 0.11, 0.104, 0.067, 0.071, 0.8)
    patch(cream, 0, -0.185, 0.558, 0.29, 1)
    for (const s of sides) {
      patch(cream, s * 0.295, -0.033, 0.283, 0.288, 2, -s * 0.067)
      patch('#6b4146', s * 0.33, -0.044, 0.278, 0.146, 3, -s * 0.065)
      patch('#6b4146', s * 0.247, -0.005, 0.154, 0.162, 4)
    }
  } else {
    for (let i = 0; i < 8; i++) {
      const y = 0.24 + i * 0.03
      mark(
        '#b76a45',
        [
          [0, y],
          [0, y + 0.019],
        ],
        0.006,
        0.004,
      )
    }
  }
  for (const s of sides) {
    const x = s * (r ? 0.239 : 0.224)
    if (r) {
      patch('#fff2dc', x, -0.029, 0.114, 0.131, 5)
      patch(ink, x, -0.023, 0.104, 0.135, 6)
      patch('#915042', x, -0.073, 0.079, 0.071, 7)
      patch('#492429', x, -0.006, 0.071, 0.091, 8)
      patch('#fffafa', x - s * 0.026, 0.046, 0.032, 0.032, 9)
      patch('#ffe4ca', x + s * 0.022, -0.083, 0.014, 0.012, 9)
    } else {
      patch(ink, x, 0.012, 0.095, 0.075, 1)
      patch('#68382c', x, -0.015, 0.071, 0.041, 2)
      patch('#4a2620', x, 0.071, 0.137, 0.026, 3, -s * 0.008, 0.42)
      patch('white', x - s * 0.022, 0.021, 0.019, 0.017, 4)
      patch('#a05739', x, 0.207, 0.037, 0.01, 1, -s * 0.007)
    }
    const by = r ? -0.202 : -0.112
    patch('#ff958d', s * 0.382, by, 0.098, 0.046, 5)
    for (let j = -1; j < 2; j++) patch('#ffe2d4', s * 0.382 + j * 0.047, by, 0.012, 0.007, 6, 0.019)
  }
  egg(head, cream, 0, -0.161, 0.501, r ? 0.192 : 0.238, r ? 0.136 : 0.174, 0.095)
  egg(head, ink, 0, -0.095, 0.592, r ? 0.056 : 0.067, 0.041, 0.036)
  egg(head, '#ffdac7', -0.014, -0.083, 0.625, 0.016, 0.007, 0.006)
  thread(
    head,
    ink,
    [
      [0, -0.105, 0.611],
      [0, -0.17, 0.6],
    ],
    0.011,
  )
  for (const s of sides)
    thread(
      head,
      ink,
      [
        [0, -0.166, 0.6],
        [s * 0.052, -0.204, 0.589],
        [s * 0.096, -0.2, 0.586],
        [s * 0.124, -0.176, 0.58],
      ],
      0.012,
    )
  if (r) {
    const red = '#aa2f4c'
    egg(head, red, -0.589, 0.115, 0.363, 0.086, 0.21, 0.056, -0.4)
    egg(head, red, -0.607, 0.274, 0.356, 0.169, 0.113, 0.079, 0.12)
    egg(head, '#c3455d', -0.369, 0.398, 0.357, 0.173, 0.119, 0.08, 0.62)
    egg(head, gold, -0.492, 0.32, 0.432, 0.092, 0.107, 0.047)
    egg(head, '#ac5422', -0.492, 0.32, 0.462, 0.07, 0.084, 0.024)
    for (const s of sides) {
      egg(head, '#fff6af', -0.492, 0.32, 0.49, s === 1 ? 0.066 : 0.014, s === 1 ? 0.014 : 0.084, 0.012)
      for (let i = 0; i < 8; i++) {
        const angle = (i * pi) / 14
        egg(
          head,
          gold,
          -0.512 + s * 0.054 * Math.cos(angle) - 0.024 * Math.sin(angle),
          0.264 - 0.185 * Math.sin(angle),
          0.452,
          0.016,
        )
      }
    }
    piece(head, new T.OctahedronGeometry(1).scale(0.061, 0.094, 0.045), '#ff8d9e', -0.54, 0.008, 0.469)
    thread(
      head,
      '#fff1d2',
      [
        [-0.54, 0.084, 0.485],
        [-0.54, 0, 0.517],
        [-0.54, -0.064, 0.484],
      ],
      0.006,
    )
  }
  // A continuous profile from hem to neckline keeps the shoulders tucked under the head.
  function roundedProfile(points, depth = 1) {
    const path = new T.SplineCurve(points.map(([radius, y]) => new T.Vector2(radius, y)))
    return new T.LatheGeometry(path.getPoints(points.length * 3), 36).scale(1, 1, depth)
  }
  egg(body, fur, 0, 0.438, 0, 0.387, 0.22, 0.311)
  const jacket = roundedProfile(
    [
      [0, 0.407],
      [0.32, 0.407],
      [0.406, 0.424],
      [0.435, 0.46],
      [0.444, 0.59],
      [0.435, 0.75],
      [0.399, 0.927],
      [0.345, 1.02],
      [0.25, 1.088],
      [0, 1.14],
    ],
    0.855,
  )
  piece(body, jacket, uniform)
  for (const s of sides) {
    egg(body, cream, s * 0.116, 0.954, 0.295, 0.134, 0.093, 0.056, s * 0.43, s * 0.26)
    egg(body, gold, 0, 0.696 + s * 0.069, 0.378, 0.029, 0.029, 0.016)
  }
  if (!r) {
    piece(body, new RoundedBoxGeometry(0.227, 0.111, 0.023, 2, 0.01), cream, 0.204, 0.708, 0.34, 0, 0.417)
    const chars = ['111100101101111', '010110010010111', '111101101101111', '111101101101111']
    for (const [k, str] of chars.entries())
      for (let i = 0; i < str.length; i++)
        if (str[i] === '1') {
          const dx = (k * 4 + (i % 3) - 7) * 0.0123
          egg(body, ink, 0.204 + dx, 0.708 + (2 - Math.floor(i / 3)) * 0.013, 0.355 - dx * 0.443, 0.008)
        }
    egg(body, fur, 0, 0.397, -0.308, 0.126)
  } else {
    for (const s of sides) egg(body, '#872f4a', s * 0.061, 0.892, 0.36, 0.074, 0.043, 0.03, s * 0.34)
    egg(body, gold, 0, 0.885, 0.392, 0.031, 0.033, 0.018)
    // Fluted skirt and softly scalloped piping.
    for (const trim of [false, true]) {
      const skirt = new T.CylinderGeometry(
        trim ? 0.5 : 0.333,
        trim ? 0.53 : 0.52,
        trim ? 0.072 : 0.346,
        72,
        6,
      )
      const p = skirt.attributes.position
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          z = p.getZ(i),
          y = p.getY(i)
        const fold = Math.cos(Math.atan2(z, x) * 12)
        const weight = trim ? 1 : (0.173 - y) / 0.346
        p.setXYZ(
          i,
          x * (1 + 0.048 * fold * weight),
          y + 0.019 * fold * weight,
          z * 0.829 * (1 + 0.048 * fold * weight),
        )
      }
      skirt.computeVertexNormals()
      piece(body, skirt, trim ? cream : uniform, 0, trim ? 0.371 : 0.558, 0)
    }
    egg(body, '#86304c', 0, 0.68, 0, 0.449, 0.047, 0.383)
    const tail = pivot('Tail', 0.23, 0.455, -0.22)
    const path = new T.CatmullRomCurve3(
      [
        [0, 0, 0],
        [0.27, 0.092, -0.124],
        [0.44, 0.3, -0.153],
        [0.431, 0.534, -0.162],
        [0.307, 0.656, -0.184],
      ].map((v) => new T.Vector3(...v)),
    )
    const tube = new T.TubeGeometry(path, 48, 0.204, 20)
    const pts = tube.attributes.position
    for (let i = 0; i <= 48; i++) {
      const center = path.getPointAt(i / 48)
      for (let j = 0; j <= 20; j++) {
        const index = i * 21 + j
        const pt = new T.Vector3()
          .fromBufferAttribute(pts, index)
          .sub(center)
          .multiplyScalar(Math.pow(Math.sin((pi * i) / 48), 0.42) * 1.15)
          .add(center)
        pts.setXYZ(index, ...pt.toArray())
      }
    }
    tube.computeVertexNormals()
    piece(tail, tube, '#764648')
    const colors = tube.attributes.color
    for (let i = 0; i < colors.count; i++)
      if (Math.floor(i / (21 * 9)) % 2 === 1) colors.setXYZ(i, ...new T.Color('#d39d90').toArray())
  }
  for (const s of sides) {
    const arm = pivot(s === 1 ? 'ArmL' : 'ArmR', s * 0.327, 0.927, 0.046)
    const sleeve = roundedProfile([
      [0, -0.331],
      [0.107, -0.331],
      [0.145, -0.317],
      [0.151, -0.259],
      [0.154, -0.156],
      [0.142, -0.041],
      [0.12, 0.025],
      [0.068, 0.076],
      [0, 0.093],
    ])
    const cuff = []
    const y = sleeve.attributes.position
    for (let i = 0; i < y.count; i++) {
      const dist = -y.getY(i)
      if (
        r
          ? dist >= 0.237 && dist <= 0.317
          : Math.abs(dist - 0.286) < 0.019 || Math.abs(dist - 0.224) < 0.019
      )
        cuff.push(i)
    }
    piece(arm, sleeve, uniform, 0, 0, 0, s * 0.38, 0, -0.1)
    const band = new T.Color(cream)
    for (const i of cuff) sleeve.attributes.color.setXYZ(i, band.r, band.g, band.b)
    egg(arm, r ? '#cd978a' : fur, s * 0.148, -0.375, 0.057, 0.137, 0.178, 0.141, s * 0.24)
    const leg = pivot(s === 1 ? 'FootL' : 'FootR', s * 0.193, 0.31, 0.018)
    // One unbroken ankle and paw. Only the lower rings extend forward into the toes.
    const foot = roundedProfile([
      [0, -0.31],
      [0.095, -0.31],
      [0.146, -0.284],
      [0.174, -0.237],
      [0.18, -0.174],
      [0.169, -0.084],
      [0.17, 0.052],
      [0.149, 0.124],
      [0.093, 0.173],
      [0, 0.186],
    ])
    const pos = foot.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const toe = 1 - T.MathUtils.smoothstep(pos.getY(i), -0.196, 0.003)
      pos.setZ(i, pos.getZ(i) * (1 + 0.22 * toe) + 0.07 * toe)
      pos.setY(i, Math.max(-0.31, pos.getY(i)))
    }
    foot.computeVertexNormals()
    piece(leg, foot, fur)
  }
  for (const [part, geos] of parts) {
    const g = mergeGeometries(geos)
    // Smooth normals at closed tube tips and polar seams.
    const n = g.attributes.normal
    for (let i = 0; i < n.count; i++)
      if (n.getX(i) ** 2 + n.getY(i) ** 2 + n.getZ(i) ** 2 < 0.5) n.setXYZ(i, 0, 1, 0)
    const mesh = new T.Mesh(g, felt)
    mesh.name = part.name + 'Surface'
    part.add(mesh)
  }
  const clips = ['Idle', 'Walk', 'Read'].map((name) => {
    const walking = name === 'Walk',
      book = name === 'Read',
      duration = walking ? 0.8 : 3.4
    const times = Array.from({ length: 17 }, (_, i) => (i * duration) / 16)
    const tracks = []
    function turn(node, rotation) {
      tracks.push(
        new T.QuaternionKeyframeTrack(
          node + '.quaternion',
          times,
          times.flatMap((_, i) =>
            new T.Quaternion().setFromEuler(new T.Euler(...rotation((i * pi) / 8))).toArray(),
          ),
        ),
      )
    }
    turn('Head', (t) => [
      book ? -0.06 : tilt + 0.035 * Math.sin(t),
      0.036 * Math.sin(t),
      0.025 * Math.cos(t),
    ])
    for (const s of sides) {
      turn(s === 1 ? 'ArmL' : 'ArmR', (t) => [
        book ? -1 : walking ? s * 0.51 * Math.sin(t) : 0.04 * Math.sin(t),
        0,
        s * (book ? -0.46 : 0.055 * Math.cos(t)),
      ])
      const foot = s === 1 ? 'FootL' : 'FootR'
      turn(foot, (t) => [walking ? -s * 0.42 * Math.sin(t) : 0, 0, 0])
      if (walking)
        tracks.push(
          new T.VectorKeyframeTrack(
            foot + '.position',
            times,
            times.flatMap((_, i) => [
              s * 0.193,
              0.31 + 0.072 * Math.max(0, s * Math.cos((i * pi) / 8)),
              0.018,
            ]),
          ),
        )
    }
    if (r) turn('Tail', (t) => [0.115 * Math.sin(t), 0.1 * Math.sin(t), 0.105 * Math.cos(t)])
    return new T.AnimationClip(name, duration, tracks)
  })
  return new GLTFExporter().parseAsync(root, { binary: true, animations: clips, trs: true })
}
await mkdir('tools/legacy', { recursive: true })
for (const species of ['bear', 'raccoon']) {
  const data = await figure(species === 'raccoon')
  await writeFile('tools/legacy/' + species + '.glb', new Uint8Array(data))
  console.log(species, data.byteLength)
}
