import { Matrix4, Vector3, type Mesh } from 'three'

// Upper surface of the 10 x 8 picnic squares in island.ts, in world coordinates.
export function floorAt(stage: number, x: number, z: number) {
  return stage === 1 &&
    Math.abs((x - z) * Math.SQRT1_2) <= 1.85 &&
    Math.abs((x + z) * Math.SQRT1_2 - 0.58) <= 1.48
    ? 0.043
    : 0
}

export type TravelStep = { x: number; z: number; stage: number; moving: boolean }
const stride = 0.46
export function travelFeet() {
  const targets = [new Vector3(), new Vector3()]
  const origin = new Vector3(),
    inverse = new Matrix4(),
    local = new Vector3()
  let phase = 0,
    stance = 0,
    dirX = 0,
    dirZ = 0,
    lastStage = -1,
    mirror = 0
  let previous: Mesh['geometry'] | undefined
  function reset() {
    previous = undefined
  }
  // The sign identifies the swinging leg. Predict this frame's contact
  // before bending the torso so the bounce and the foot solver share a clock.
  function footBeat(geometry: Mesh['geometry'], step: TravelStep) {
    if (geometry !== previous || !step.moving || step.stage !== lastStage) return 0
    const distance = Math.hypot(step.x - origin.x, step.z - origin.z)
    if (distance > 0.7) return 0
    return (stance === 0 ? 1 : -1) * Math.sin(Math.PI * (phase + distance) / stride)
  }
  function place(mesh: Mesh, step: TravelStep, dt: number) {
    const { x, z, stage, moving } = step
    const { geometry, scale } = mesh
    const { position, uv } = geometry.attributes
    const dx = x - origin.x,
      dz = z - origin.z,
      d = Math.hypot(dx, dz)
    const facing = Math.sign(scale.x)
    const restart =
      previous !== geometry ||
      mirror !== facing ||
      lastStage !== stage ||
      d > 0.7 ||
      (d > 0.0001 && dx * dirX + dz * dirZ < -0.3 * d)
    previous = geometry
    lastStage = stage
    mirror = facing
    origin.set(x, 0, z)
    mesh.updateWorldMatrix(true, false)
    inverse.copy(mesh.matrixWorld).invert()
    // Restore the unbent ankle centres from the rest UVs, independent of the tail and bow.
    function neutral(i: number, target: Vector3, lead = 0) {
      const a = 4 * i
      const u = ((uv.getX(a) + uv.getX(a + 2)) * 0.5 - 0.5) * scale.x + mesh.position.x
      // Remove the forward part of the split already painted into the
      // profile. Both paws must be able to pass the other foot on each step.
      const along = lead - u * (dirX - dirZ) * Math.SQRT1_2
      target.set(x + u * Math.SQRT1_2 + along * dirX, 0, z - u * Math.SQRT1_2 + along * dirZ)
      target.y = floorAt(stage, target.x, target.z)
    }
    let landed = false
    if (restart) {
      phase = stride / 2
      dirX = dirZ = 0
      neutral(0, targets[0])
      neutral(1, targets[1])
    } else if (moving && d > 0.0001) {
      dirX = dx / d
      dirZ = dz / d
      phase += d
      if (phase >= stride) {
        phase %= stride
        stance = 1 - stance
        neutral(stance, targets[stance], stride / 2 - phase)
        landed = true
      }
      const f = phase / stride
      const swing = targets[1 - stance]
      // Zero ground speed at toe-off and touchdown, maximum clearance
      // when the free paw passes the planted one.
      const pass = f * f * (3 - 2 * f)
      neutral(1 - stance, swing, stride * (2 * pass - f - 0.5))
      swing.y += 0.105 * Math.sin(Math.PI * f) ** 2
    } else {
      const swing = targets[1 - stance]
      neutral(1 - stance, local)
      swing.lerp(local, 1 - Math.exp(-32 * dt))
    }
    // For each panel, keep the hem fixed. Invert the full billboard transform and
    // solve the lower edge at the painted sole UV, not at the transparent cell edge.
    for (let i = 0; i < 2; i++) {
      const a = i * 4
      const f = 1 + mesh.position.y / (scale.y * uv.getY(a))
      const mid = (uv.getX(a) + uv.getX(a + 2)) * 0.5 - 0.5
      local.copy(targets[i]).applyMatrix4(inverse)
      // Let the knee fold under the hem on the passing step instead of
      // shearing a wide painted leg all the way across the other leg.
      const dxLocal = local.x - mid
      const knee = (i ? 1 : -1) * dxLocal < 0 ? 0.56 * dxLocal : 0
      for (const j of [a, a + 2]) position.setX(j, uv.getX(j) - 0.5 + knee)
      for (const j of [a + 1, a + 3]) {
        position.setXYZ(
          j,
          uv.getX(j) - 0.5 + (dxLocal - (1 - f) * knee) / f,
          (local.y - (1 - f) * uv.getY(a)) / f,
          local.z / f,
        )
      }
    }
    position.needsUpdate = true
    return { point: targets[stance], targets, landed, dirX, dirZ, stance }
  }
  return { place, reset, footBeat }
}
