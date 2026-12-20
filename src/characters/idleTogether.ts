import { MathUtils } from 'three'
import { planMeeting, type EncounterFrame } from '../encounterScene.ts'
import type { Point, Profiles } from '../pair.ts'
import type { PaperMotion, poseLibrary } from './paper.ts'
import type { Spot } from '../shop/interior.ts'
import type { Placement } from '../shop/gardenShop.ts'

const actions = ['nestle', 'tease', 'watch'] as const
type Action = (typeof actions)[number]
type Place = 'living' | 'garden' | 'travel'
const ease = MathUtils.smoothstep

// Measured from the foot pivot to the inward edge of the cheek on dialogue.png.
const cheek = { bear: 0.42, raccoon: 0.44, rabbit: 0.39, cat: 0.39 }

function idleGesture(
  action: Action,
  age: number,
  lead: boolean,
  right: boolean,
): Partial<PaperMotion> {
  const toward = right ? -1 : 1
  const base = { inward: right, moving: false, pose: '', scale: 1 }
  const weight = ease(age, 0, 0.85) * (1 - ease(age, 3, 3.9))
  if (action === 'watch' && lead) {
    const pose = age < 0.44 ? 'sit' : age < 3.24 ? 'sleep' : age < 3.66 ? 'sit' : ''
    return { ...base, pose, inward: pose === 'sleep' ? !right : right }
  }
  const delay = lead ? 0 : 0.57
  const joke = age - delay
  const hop =
    action === 'tease' && joke > 0.38 && joke < 1 ? Math.sin(((joke - 0.38) / 0.62) * Math.PI) ** 2 : 0
  const laughing = action === 'tease' && joke > 0.82 && joke < 2.72
  const bow = action === 'watch' ? weight : action === 'nestle' ? weight * (lead ? 0.68 : 0.24) : 0
  return {
    ...base,
    talk: { role: 'listen', look: toward * 0.8, headTurn: 0, blink: 0, nod: action === 'watch' ? weight : 0 },
    dialogue: laughing
      ? 'laugh'
      : action === 'tease' && !lead && age > 0.52 && joke < 0.82
        ? 'surprise'
        : 'neutral',
    delivery: {
      mouth: 0,
      bow,
      shoulder: laughing ? 0.024 * Math.sin(joke * 8) ** 2 : 0,
      lean:
        action === 'watch'
          ? weight * 0.08
          : action === 'nestle'
            ? weight * (lead ? 0.066 : 0.035)
            : 0.04 * hop,
    },
    lean: -toward * (action === 'nestle' ? weight * (lead ? 0.065 : 0.022) : hop * 0.055),
    extraLift: hop * 0.12,
  }
}

// This clock owns no timers, commands, rewards or saved positions. A blocked frame cancels immediately.
export function idleTogether(place: Place) {
  let elapsed = 0,
    turn = 0,
    delay = place === 'travel' ? 0 : 7
  let routes: ((progress: number) => Point)[] | undefined
  let left = 0
  return (
    dt: number,
    allowed: boolean,
    poses: ReturnType<typeof poseLibrary>,
    profiles: Profiles,
    starts: Point[],
    plan: Spot[] = [],
    decor: Placement[] = [],
    gather?: () => void,
  ) => {
    if (!allowed) {
      elapsed = 0
      routes = undefined
      return
    }
    elapsed += dt
    if (elapsed < delay) {
      if (elapsed > delay - 3) gather?.()
      return
    }
    const action = actions[turn % actions.length]
    const age = elapsed - delay
    if (!routes) {
      const cast = profiles.map((p) => p.species)
      poses.get('dialogue')
      if (action === 'watch') poses.preload('sleep', cast)
      left = starts[0][0] <= starts[1][0] ? 0 : 1
      const gap =
        action === 'nestle' ? (cheek[cast[0]] + cheek[cast[1]] + 0.205) / 2 : action === 'tease' ? 0.63 : 0.77
      routes =
        place === 'travel'
          ? starts.map(([x, z], i) => (p) => [
              MathUtils.lerp(x, i === left ? -gap : gap, p),
              MathUtils.lerp(z, 0.45, p),
            ])
          : planMeeting({ place }, starts, plan, decor, left, gap).routes
    }
    const approach = place === 'travel' ? 1.05 : 2.2
    const remaining = approach * 2 + 3.9 - age
    if (remaining <= 0) {
      turn++
      routes = undefined
      elapsed = 0
      delay = place === 'travel' ? 0 : 19
      return
    }
    const travel = Math.min(age, remaining)
    const progress = ease(travel, 0, approach)
    const paths = routes
    return (i: number): EncounterFrame => {
      const [x, z] = paths[i](progress)
      const [nextX, nextZ] = paths[i](ease(travel + (age < approach ? 0.04 : -0.04), 0, approach))
      const dx = nextX - x,
        dz = nextZ - z
      const motion =
        travel < approach
          ? {
              moving: Math.hypot(dx, dz) > 0.006,
              heading: dx * 25,
              depth: dz * 25,
              pose: '',
              inward: undefined,
            }
          : idleGesture(action, age - approach, i === turn % 2, i !== left)
      return { x, z, drawX: x, motion, visible: true, host: i, order: 0, action }
    }
  }
}
