import * as T from 'three'
import type { Profiles } from '../pair'
import { isNewAnimal } from '../characters/cast'
import type { poseLibrary } from '../characters/paper'

export const pillowX = 0.625
const sheet = '/characters/motion/bedtime.png'

// Each pillow has a permanent occupant. All coordinates follow the bed's rotation.
export function makeBedding(
  bed: T.Group,
  profiles: Profiles,
  poses: ReturnType<typeof poseLibrary>,
  patchwork: T.Texture,
) {
  const atlas = profiles.some((p) => !isNewAnimal(p.species)) ? new T.TextureLoader().load(sheet) : null
  if (atlas) atlas.colorSpace = T.SRGBColorSpace
  const faces = profiles.map(({ species }, i) => {
    const separate = isNewAnimal(species)
    const uv = new T.PlaneGeometry(separate ? 1.19 : 1.06, 1.06)
    const coords = uv.attributes.uv
    if (!separate)
      for (let j = 0; j < coords.count; j++)
        coords.setX(j, (coords.getX(j) + (species === 'bear' ? 0 : 1)) * 0.5)
    const face = new T.Mesh(
      uv,
      new T.MeshBasicMaterial({
        map: separate ? null : atlas,
        transparent: true,
        alphaTest: 0.45,
        toneMapped: false,
        side: T.DoubleSide,
      }),
    )
    face.visible = false
    face.position.set((i ? 1 : -1) * pillowX, 1.34, -0.29)
    bed.add(face)
    return face
  })
  // One continuous quilt. The folded edge and the stitches follow both sleepers.
  const width = 72,
    rows = 18
  const geo = new T.PlaneGeometry(2.74, 1, width, rows)
  const position = geo.attributes.position
  const colors: number[] = []
  const weights = Array.from({ length: position.count }, (_, j) => {
    const x = position.getX(j),
      row = Math.floor(j / (width + 1))
    const hem = row < 5
    const z = [0.005, 0.012, 0.045, 0.15, 0.19][row] ?? 0.19 + (Math.min(row, 16) - 4) * 0.07
    const y = [0.8, 0.97, 1.015, 1.015, 0.955][row] ?? (row === 17 ? 0.89 : row === 18 ? 0.72 : 0.95)
    position.setZ(j, z + (row > 16 ? 0.035 : 0))
    const uv = geo.attributes.uv
    uv.setY(j, hem ? 0.98 - row * 0.031 : 0.844 * (1 - (row - 4) / (rows - 4)))
    const c = new T.Color(hem ? 0xfff2da : 0xffffff)
    colors.push(c.r, c.g, c.b)
    const falloff = T.MathUtils.smoothstep(y, 0.8, 0.94) * (1 - T.MathUtils.smoothstep(z, 0.44, 1.04))
    const curve = (center: number) => falloff * Math.exp(-(((x - center) / 0.465) ** 2))
    return [y, curve(-pillowX), curve(pillowX)]
  })
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const quilt = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({ map: patchwork, vertexColors: true, roughness: 1, side: T.DoubleSide }),
  )
  quilt.receiveShadow = true
  bed.add(quilt)
  const rise = [0, 0]
  let dirty = true
  return {
    frame: (i: number) => poses.furniture(profiles[i].species, 'pillow')?.src ?? sheet,
    tuck(i: number, sleeping: boolean, t: number, dt: number) {
      const face = faces[i]
      if (!face.material.map) {
        const pillow = poses.furniture(profiles[i].species, 'pillow')
        if (!pillow) return false
        face.material.map = pillow.map
        face.material.needsUpdate = true
        face.scale.y = 1.19 / (1.06 * pillow.bounds.aspect)
      }
      face.visible = sleeping && !!face.material.map.image
      const breath = Math.sin(t * 1.83 + i * 1.25)
      const next = T.MathUtils.damp(rise[i], face.visible ? 0.18 + 0.013 * breath : 0, 10, dt)
      if (Math.abs(next - rise[i]) > 0.0001 || (!face.visible && rise[i] > 0)) {
        rise[i] = next < 0.001 ? 0 : next
        dirty = true
      }
      face.position.y = 1.34 + 0.006 * breath
      face.rotation.x = -1.55 + 0.57 * Math.max(0, Math.cos(bed.rotation.y))
      return face.visible
    },
    update() {
      if (!dirty) return
      dirty = false
      weights.forEach(([base, left, right], j) => position.setY(j, base + left * rise[0] + right * rise[1]))
      position.needsUpdate = true
      geo.computeVertexNormals()
    },
    dispose() {
      atlas?.dispose()
    },
  }
}
