export interface TalkCue {
  active: boolean
  beat: number
  span: number
  turn: number
  speaker: number
  left: number
  time: number
  reduced: boolean
}

export interface GazePose {
  look: number
  headTurn: number
  nod: number
  blink: number
  role: 'speak' | 'listen' | 'idle'
}

export type EyeBox = readonly [leftX: number, rightX: number, leftY: number, radius: number, rightY: number]

// Measured eye boxes (in opaque-height coordinates from bottom center) for joint talk frames.
export const jointTalkEyes: Record<'talk0' | 'kiss0', readonly [EyeBox, EyeBox]> = {
  talk0: [
    [-0.315, -0.112, 0.666, 0.068, 0.679],
    [0.153, 0.336, 0.622, 0.07, 0.602],
  ],
  kiss0: [
    [-0.318, -0.13, 0.64, 0.068, 0.659],
    [0.064, 0.218, 0.623, 0.07, 0.596],
  ],
}

const blinkCadence = [
  [3.6, 4.8, 3.2, 5.1],
  [4.3, 3.4, 5.0, 3.8],
] as const
const blinkOffsets = [1.35, 2.65] as const
const nodStarts = [0.82, 0.92, 0.78] as const
const turnLength = 2.4
const blinkHalf = 0.09
const nodDuration = 0.44

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

export function briefBlink(time: number, slot: 0 | 1, reduced: boolean) {
  if (reduced || time < 0) return 0
  const intervals = blinkCadence[slot]
  const cycle = intervals[0] + intervals[1] + intervals[2] + intervals[3]
  let t = (time + blinkOffsets[slot]) % cycle
  if (t < 0) t += cycle
  for (let i = 0; i < intervals.length; i++) {
    const span = intervals[i]
    if (t < span) {
      const dist = Math.abs(t - blinkHalf)
      if (dist >= blinkHalf) return 0
      return 1 - smoothstep(0.02, blinkHalf, dist)
    }
    t -= span
  }
  return 0
}

export function idleBlink(time: number, offset: number, period: number, reduced: boolean) {
  if (reduced) return 0
  const beat = (time + offset) % period
  return 1 - smoothstep(0.02, 0.115, Math.abs(beat - 0.115))
}

export function talkPose(cue: TalkCue, index: number): GazePose {
  if (!cue.active || cue.span <= 0 || cue.beat < 0 || cue.beat >= cue.span) {
    return { look: 0, headTurn: 0, nod: 0, blink: 0, role: 'idle' }
  }
  const slot: 0 | 1 = index === 0 ? 0 : 1
  const isLeft = index === cue.left
  const toward = isLeft ? 1 : -1
  const speaking = cue.speaker === index
  const role: GazePose['role'] = speaking ? 'speak' : 'listen'
  const fade = smoothstep(0, 0.35, cue.beat) * smoothstep(0, 0.42, cue.span - cue.beat)

  if (cue.reduced) {
    return {
      look: toward * 0.72,
      headTurn: toward * 0.01,
      nod: 0,
      blink: 0,
      role,
    }
  }

  // Slow, low-amplitude drift keeps gaze attentive without looking locked or jittery.
  const turnLocal = Math.max(0, cue.beat - cue.turn * turnLength)
  const attend = 0.06 * smoothstep(0, 0.28, turnLocal) * (1 - smoothstep(0.55, 1.35, turnLocal))
  const drift =
    0.82 +
    0.11 * Math.sin(cue.time * 0.95 + slot * 2.1) +
    0.04 * Math.cos(cue.time * 1.65 + slot * 0.9) +
    attend
  const look = toward * Math.max(0.58, Math.min(1, drift)) * fade
  const headTurn = toward * (speaking ? 0.015 : 0.011) * drift * fade

  // Listener gives a single light nod per turn after the speaker begins.
  let nod = 0
  if (!speaking) {
    const start = nodStarts[cue.turn % nodStarts.length]
    const elapsed = turnLocal - start
    if (elapsed > 0 && elapsed < nodDuration) {
      const u = elapsed / nodDuration
      nod = Math.sin(Math.PI * Math.pow(u, 0.85)) ** 1.4 * fade
    }
  }

  const blink = briefBlink(cue.time, slot, false) * fade
  return { look, headTurn, nod, blink, role }
}
