// Follow the rendered feet in ground coordinates, independent of bobbing and idle poses.
export function exploreCamera() {
  let x = 0,
    z = 0,
    anchorX = 0,
    anchorZ = 0
  const clamp = (n: number, r: number) => Math.max(-r, Math.min(r, n))
  function reset() {
    x = z = anchorX = anchorZ = 0
  }
  function follow(u: number, v: number, dt: number, halfWidth: number, halfDepth: number, reduced: boolean) {
    const slackX = Math.min(halfWidth * 0.2, reduced ? 1.8 : 0.44)
    const slackZ = Math.min(halfDepth * 0.17, reduced ? 2.1 : 0.58)
    anchorX = u - clamp(u - anchorX, slackX)
    anchorZ = v - clamp(v - anchorZ, slackZ)
    // The residual offset provides a small lead that fades after stopping.
    const ease = 1 - Math.exp(-10.5 * dt)
    const lead = reduced ? 0 : 0.82
    x += (anchorX + lead * clamp(anchorX - x, 0.55) - x) * ease
    z += (anchorZ + lead * clamp(anchorZ - z, 0.55) - z) * ease
    return [x, z] as const
  }
  return { follow, reset }
}
