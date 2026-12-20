import { BufferAttribute, BufferGeometry, MathUtils } from 'three'
import type { Species } from '../pair.ts'

// Hip line, left edge, inseam, right edge, sole in the original hand-holding artwork.
type Legs = [number, number, number, number, number]
export const views = ['front', 'back', 'side'] as const
export type View = (typeof views)[number]
// Pixel landmarks in the 362px cells of stroll.png.
export const landmarks: Record<View, Record<Species, Legs>> = {
  front: {
    bear: [307, 126, 198, 270, 346],
    raccoon: [312, 129, 192, 260, 346],
    rabbit: [317, 101, 175, 248, 346],
    cat: [313, 96, 165, 237, 346],
  },
  back: {
    bear: [304, 122, 196, 268, 336],
    raccoon: [302, 119, 186, 280, 336],
    rabbit: [308, 100, 175, 248, 336],
    cat: [311, 94, 166, 239, 336],
  },
  side: {
    bear: [301, 126, 205, 281, 340],
    raccoon: [302, 137, 205, 274, 340],
    rabbit: [311, 109, 187, 262, 340],
    cat: [309, 102, 172, 244, 340],
  },
}
export type HandStep = { phase: number; heading: number; depth: number; walking: boolean }
export function walkView(horizontal: number, depth: number, previous?: View): View {
  // Leave a small dead band around diagonals so one-pixel drag jitter can't flip the art.
  const threshold = previous === 'side' ? 0.94 : previous ? 0.68 : 0.8
  if (Math.abs(depth) < Math.abs(horizontal) * threshold) return 'side'
  return depth < 0 ? 'back' : 'front'
}

// Paw centres in the three painted rows of stroll.png (before mirroring).
export const paws: Record<View, Record<Species, [number, number, number]>> = {
  front: { bear: [96, 300, 239], raccoon: [94, 294, 238], rabbit: [81, 272, 239], cat: [60, 265, 239] },
  back: { bear: [94, 297, 228], raccoon: [91, 290, 228], rabbit: [81, 272, 228], cat: [64, 262, 228] },
  side: { bear: [100, 314, 225], raccoon: [94, 305, 225], rabbit: [84, 292, 225], cat: [60, 278, 225] },
}

// Keep anticipation in screen space when the artwork changes or flips.
export function upperMotion() {
  let look = 0,
    chest = 0,
    follow = 0
  return (dt: number, heading: number, reduced: boolean) => {
    if (reduced) look = chest = follow = 0
    else {
      look = MathUtils.damp(look, heading, 31, dt)
      chest = MathUtils.damp(chest, heading, 10, dt)
      follow = MathUtils.damp(follow, chest, 14, dt)
    }
    return { look, chest: follow }
  }
}

// Two ankle panels first (travelFeet solves their contact), then a continuous
// weighted upper mesh. Keep the hem fixed so it overlaps the leg roots.
export function strideRig(id: Species, view: View, portrait = false) {
  // Original upright PNGs measured at 340px high. Their paws already hang down.
  const upright = portrait && view === 'front' && (id === 'bear' || id === 'raccoon')
  const profile = portrait && view === 'side'
  const width = profile ? (id === 'bear' ? 336 : 404) : upright ? (id === 'bear' ? 255 : 340 * 640 / 768) : 362
  const height = profile ? 448 : upright ? 340 : 362
  const anchors: Legs = profile
    ? id === 'bear' ? [350, 73, 156, 239, 429] : [371, 134, 208, 282, 434]
    : upright
    ? id === 'bear' ? [289, 68, 126, 184, 323] : [302, 85, 136, 189, 333]
    : landmarks[view][id]
  const geometry = new BufferGeometry()
  const uv: number[] = [],
    vertices: number[] = [],
    indices: number[] = []
  const legs: { start: number; x: number; y: number; side: number }[] = []
  function panel(left: number, top: number, right: number, bottom: number) {
    const start = vertices.length / 3
    for (const [x, y] of [
      [left, top],
      [left, bottom],
      [right, top],
      [right, bottom],
    ]) {
      uv.push(x / width, 1 - y / height)
      vertices.push(x / width - 0.5, 1 - y / height, 0)
    }
    indices.push(start, start + 1, start + 2, start + 2, start + 1, start + 3)
  }
  const parts = [anchors]
  for (const [hip, left, split, right, sole] of parts) {
    for (const [a, b, side] of [
      [left, split, -1],
      [split, right, 1],
    ]) {
      legs.push({ start: vertices.length / 3, x: (a + b) / 2, y: sole, side })
      panel(a, hip - (sole - hip) * 0.25, b, height)
    }
  }
  const [hip, left, split, right, sole] = anchors
  const center = view === 'side' && id === 'rabbit' ? 188 : split
  const [leftPaw, rightPaw, pawY] = profile ? (id === 'bear' ? [68, 277, 283] : [135, 317, 293]) : upright ? (id === 'bear' ? [51, 202, 239] : [79, 194, 239]) : paws[view][id]
  const neck = pawY - 39
  const upper: {
    index: number
    x: number
    y: number
    arm: number
    side: number
    paw: number
    head: number
    torso: number
  }[] = []
  const xs = [
    ...new Set([
      0,
      left,
      split,
      right,
      width,
      leftPaw,
      rightPaw,
      ...Array.from({ length: 23 }, (_, i) => 10 + i * 15).filter(x => x < width),
    ]),
  ].sort((a, b) => a - b)
  const ys = [
    0,
    80,
    130,
    neck - 28,
    neck - 13,
    neck,
    neck + 12,
    pawY - 12,
    pawY,
    pawY + 18,
    pawY + 29,
    hip - 12,
    hip,
    height,
  ]
  for (const [row, y] of ys.entries())
    for (const [col, x] of xs.entries()) {
      const index = vertices.length / 3
      vertices.push(x / width - 0.5, 1 - y / height, 0)
      uv.push(x / width, 1 - y / height)
      if (col && row && (profile || !(y > hip && x > left && x <= right))) {
        const top = index - xs.length
        indices.push(top - 1, index - 1, top, top, index - 1, index)
      }
      if (y >= hip) continue
      const side = x < center ? -1 : 1
      const paw = side < 0 ? leftPaw : rightPaw
      const reach = Math.abs(x - center) / Math.abs(paw - center)
      const arm =
        MathUtils.smoothstep(reach, 0.42, 0.9) *
        MathUtils.smoothstep(y, neck - 13, neck + 12) *
        (1 - MathUtils.smoothstep(y, pawY + 12, hip - 4))
      const head = 1 - MathUtils.smoothstep(y, neck - 28, neck + 12)
      const torso = 1 - MathUtils.smoothstep(y, neck + 12, hip - 12)
      upper.push({ index, x, y, arm, side, paw, head, torso })
    }
  const position = new BufferAttribute(new Float32Array(vertices), 3)
  geometry.setAttribute('position', position)
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  geometry.setIndex(indices)
  let strength = 0,
    direction = 0
  function advance(
    step: HandStep,
    dt: number,
    facing: number,
    motion = { look: 0, chest: 0 },
    heldSide = 0,
    reduced = false,
    footBeat?: number,
    running = false,
  ) {
    strength = MathUtils.damp(strength, step.walking ? 1 : 0, 23, dt)
    direction = MathUtils.damp(direction, step.heading * facing, 14, dt)
    const beat = footBeat ?? Math.sin(step.phase)
    const sprint = running && !reduced && !heldSide
    const bob = (sprint ? 0.028 : 0.016) * beat * beat * strength
    const wave = reduced ? 0 : strength * (footBeat ?? Math.sin(step.phase - 0.35))
    const chestX = facing * motion.chest * 4 + wave * 2
    const glance = facing * motion.look
    const headX = 6 * glance + 3 * (glance - facing * motion.chest)
    const tilt = 0.023 * glance + 0.008 * wave
    const cellHeight = view === 'front' ? 324 : view === 'back' ? 322 : 334
    for (const { index, x, y, arm, side, paw, head, torso } of upper) {
      const dx = torso * chestX + head * (headX + (neck - y) * tilt)
      const dy = head * ((x - center) * tilt - Math.abs(wave) * 1.5)
      const held = side === heldSide
      // A joined wrist uses the same reach and height on all four sheets.
      // Free elbows relax downward and swing opposite the same-side foot.
      const swing = side * wave
      const armX = held ? center + side * cellHeight * 0.325 - paw : portrait ? -side * 4 * swing : -side * (16 + 8 * swing)
      const armY = held ? sole - cellHeight * 0.33 - pawY : (portrait ? 0 : 24) + (sprint ? 15 : 10) * swing
      position.setXY(
        index,
        (x + MathUtils.lerp(dx, armX, arm)) / width - 0.5,
        1 - (y + MathUtils.lerp(dy, armY, arm)) / height,
      )
    }
    for (const { start, x, y, side } of legs) {
      const swing = beat * side * strength
      const raised = Math.max(0, swing)
      const angle = 0.18 * raised * direction
      const c = Math.cos(angle),
        s = Math.sin(angle)
      const shift = -Math.cos(step.phase) * side * direction * strength * height * 0.026
      const lift = raised * height * (reduced ? 0.058 : 0.068)
      for (let i = start; i < start + 4; i++) {
        const dx = (vertices[i * 3] + 0.5) * width - x
        const dy = (vertices[i * 3 + 1] - 1) * height + y
        // Fix the upper edge under the hem. Only the lower paper panel follows the
        // ankle, so the knee can flex without dragging the hip seam or joined hands.
        const leg = (i - start) % 2
        const bentX = (x + shift + c * dx - s * dy) / width - 0.5
        const bentY = 1 + (lift + s * dx + c * dy - y) / height - bob
        position.setXYZ(
          i,
          MathUtils.lerp(vertices[i * 3], bentX, leg),
          MathUtils.lerp(vertices[i * 3 + 1], bentY, leg),
          0,
        )
      }
    }
    position.needsUpdate = true
    return bob
  }
  return { geometry, advance }
}
