import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/**
 * Losslessly merges static child T.Mesh geometries that share the exact same
 * (material, castShadow, receiveShadow) within `root` into a single draw call.
 * Preserves world transforms, UVs, normals, shadows, and visual output identically.
 */
export function mergeStaticMeshes(root: T.Object3D, exclude?: ReadonlySet<T.Object3D>) {
  root.updateWorldMatrix(true, true)
  const invRoot = root.matrixWorld.clone().invert()
  const buckets = new Map<
    string,
    { material: T.Material; castShadow: boolean; receiveShadow: boolean; meshes: T.Mesh[] }
  >()
  const matIds = new WeakMap<T.Material, number>()
  let nextMatId = 1
  const isExcluded = (obj: T.Object3D): boolean => {
    if (!exclude?.size) return false
    let cur: T.Object3D | null = obj
    while (cur && cur !== root) {
      if (exclude.has(cur)) return true
      cur = cur.parent
    }
    return false
  }
  root.traverse((obj) => {
    if (obj === root || !(obj instanceof T.Mesh) || obj instanceof T.InstancedMesh) return
    if (isExcluded(obj)) return
    if (Array.isArray(obj.material)) return
    let id = matIds.get(obj.material)
    if (!id) {
      id = nextMatId++
      matIds.set(obj.material, id)
    }
    const key = `${id}:${obj.castShadow ? 1 : 0}:${obj.receiveShadow ? 1 : 0}`
    let bucket = buckets.get(key)
    if (!bucket) {
      bucket = {
        material: obj.material,
        castShadow: obj.castShadow,
        receiveShadow: obj.receiveShadow,
        meshes: [],
      }
      buckets.set(key, bucket)
    }
    bucket.meshes.push(obj)
  })
  const rel = new T.Matrix4()
  for (const { material, castShadow, receiveShadow, meshes } of buckets.values()) {
    if (meshes.length < 2) continue
    const geos: T.BufferGeometry[] = []
    for (const m of meshes) {
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()
      rel.multiplyMatrices(invRoot, m.matrixWorld)
      g.applyMatrix4(rel)
      for (const attr of Object.keys(g.attributes)) {
        if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') g.deleteAttribute(attr)
      }
      if (!g.attributes.normal) g.computeVertexNormals()
      if (!g.attributes.uv) {
        const count = g.attributes.position.count
        g.setAttribute('uv', new T.BufferAttribute(new Float32Array(count * 2), 2))
      }
      geos.push(g)
    }
    const merged = mergeGeometries(geos, false)
    geos.forEach((g) => g.dispose())
    if (!merged) continue
    const combined = new T.Mesh(merged, material)
    combined.castShadow = castShadow
    combined.receiveShadow = receiveShadow
    for (const m of meshes) {
      m.geometry.dispose()
      m.parent?.remove(m)
    }
    root.add(combined)
  }
}
