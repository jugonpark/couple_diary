import { MathUtils } from 'three'
import type { Mood } from '../feelings.ts'
import type { Species } from '../pair.ts'

// Positive gaze is screen-right. Only convert to texture coordinates at draw time.
const temperament = {
  bright: { smile: 1, lids: 0, tilt: 0.012, height: 0.009, pace: 3.5, attention: 0.72 },
  fond: { smile: 0.75, lids: 0.06, tilt: 0.036, height: 0, pace: 2.6, attention: 1 },
  gentle: { smile: 0.42, lids: 0.09, tilt: 0.023, height: -0.007, pace: 2.2, attention: 0.9 },
  sleepy: { smile: 0, lids: 0.18, tilt: 0.008, height: -0.029, pace: 1.65, attention: 0.38 },
  peaceful: { smile: 0.2, lids: 0, tilt: 0.01, height: 0, pace: 2.35, attention: 0.65 },
}

// A quick close, a slower opening and an occasional second blink.
export function blinkAt(time: number, sleepy: boolean) {
  const t = time % 15.8
  const age = t < 3.7 ? t : t < 8.2 ? t - 3.7 : t < 8.53 ? t - 8.2 : t < 12.6 ? t - 8.53 : t - 12.6
  return MathUtils.smoothstep(age, 0, 0.075) * (1 - MathUtils.smoothstep(age, 0.11, sleepy ? 0.32 : 0.225))
}

export function characterLife(id: Species) {
  const offset = { bear: 1.4, raccoon: 2.8, rabbit: 0.7, cat: 3.4 }[id]
  let look = 0,
    lag = 0,
    ear = 0,
    tail = 0,
    lean = 0,
    height = 0,
    smile = 0,
    lids = 0
  return (
    time: number,
    dt: number,
    mood: Mood,
    dx: number | undefined,
    idle: boolean,
    beat: number,
    disabled: boolean,
  ) => {
    if (disabled) {
      look = lag = ear = tail = lean = height = smile = lids = 0
      return { look, ear, tail, lean, height, smile, blink: 0 }
    }
    const t = time + offset
    const feeling = temperament[mood]
    const breathe = Math.sin(t * feeling.pace)
    const glanceAway = MathUtils.smoothstep(Math.sin(t * 1.31), 0.72, 1)
    const target = dx === undefined ? 0 : Math.tanh(dx * 1.8) * feeling.attention * (1 - 0.86 * glanceAway)
    look = MathUtils.damp(look, target, 10, dt)
    const sleepy = mood === 'sleepy'
    const blink = blinkAt(t, sleepy)
    const twitch = Math.exp(-(((t % 6.7) - 1.8) ** 2) * 32) * Math.sin(t * 24)
    const flex = id === 'rabbit' ? 1.6 : id === 'cat' ? 1 : 0.74
    lag = MathUtils.damp(lag, beat, 13, dt)
    ear = MathUtils.damp(ear, (0.013 * lag + 0.018 * twitch + 0.003 * breathe) * flex, 21, dt)
    tail = MathUtils.damp(tail, 0.026 * lag + 0.014 * Math.sin(t * (sleepy ? 1.3 : 2.5)), 8, dt)
    lean = MathUtils.damp(lean, idle ? -look * feeling.tilt + 0.007 * Math.sin(t * 1.9) : 0, 6, dt)
    height = MathUtils.damp(
      height,
      idle ? feeling.height + 0.009 * breathe - (sleepy ? 0.018 * blink : 0) : 0,
      7,
      dt,
    )
    smile = MathUtils.damp(smile, idle ? feeling.smile : 0, 7, dt)
    // Keep bear, raccoon, and rabbit at their painted eye size without continuous lid compression.
    lids = MathUtils.damp(lids, id === 'bear' || id === 'raccoon' || id === 'rabbit' ? 0 : feeling.lids, 6, dt)
    return { look, ear, tail, lean, height, smile, blink: lids + (1 - lids) * blink }
  }
}

// Eye centres relative to the foot pivot on stroll.png. Back views have no face.
export const walkEyes = {
  front: {
    bear: [-0.107, 0.105, 0.678, 0.074],
    raccoon: [-0.106, 0.109, 0.651, 0.073],
    rabbit: [-0.127, 0.12, 0.636, 0.054],
    cat: [-0.119, 0.119, 0.648, 0.056],
  },
  side: {
    bear: [0.015, 0.183, 0.672, 0.06, 0.689],
    raccoon: [0.032, 0.232, 0.616, 0.066, 0.634],
    rabbit: [0.063, 0.184, 0.657, 0.054, 0.68],
    cat: [0.063, 0.183, 0.66, 0.054, 0.68],
  },
}

export const mouths = {
  bear: [0.003, 0.615],
  raccoon: [0.038, 0.603],
  rabbit: [0, 0.609],
  cat: [0.012, 0.609],
}
