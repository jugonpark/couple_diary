import { MathUtils } from 'three'
import { acting, duration, sceneAt } from './moments.ts'
import { approachSeconds, encounterSeconds, type Encounter } from './characters/affection.ts'
import type { Point, Profiles } from './pair.ts'
import type { PaperMotion, poseLibrary } from './characters/paper.ts'
import { walkTo } from './home/houseWalk.ts'
import type { Spot } from './shop/interior.ts'
import { gardenRoute } from './garden/garden.ts'
import type { Placement } from './shop/gardenShop.ts'
import { meetingCenter, sampleWalk, handGait } from './characters/handWalk.ts'

type Library = ReturnType<typeof poseLibrary>
export type EncounterFrame = {
  motion: Partial<PaperMotion>
  x: number
  z: number
  drawX: number
  visible: boolean
  host: number
  order: number
  action: Encounter['name'] | 'walk' | 'nestle' | 'tease' | 'watch'
}
// Approach along the floor path. Only timed gestures retrace it on release.
function path(points: Point[]) {
  const lengths = points.slice(1).map(([x, z], j) => Math.hypot(x - points[j][0], z - points[j][1]))
  const total = lengths.reduce((a, b) => a + b, 0)
  return (progress: number): Point => {
    let d = progress * total
    for (const [j, len] of lengths.entries()) {
      if (len && d <= len)
        return [
          MathUtils.lerp(points[j][0], points[j + 1][0], d / len),
          MathUtils.lerp(points[j][1], points[j + 1][1], d / len),
        ]
      d -= len
    }
    return points[points.length - 1]
  }
}
export function planMeeting(
  event: Pick<Encounter, 'place'>,
  starts: Point[],
  plan: Spot[],
  decor: Placement[],
  left = 0,
  gap = 0.88,
) {
  const room = event.place
  const [cx, cz] = meetingCenter(room, plan, decor)
  const routes = starts.map((start, i) => {
    const side = i === left ? -1 : 1
    const goal: Point = [cx + side * gap, cz]
    const steps =
      room === 'garden'
        ? gardenRoute(start, goal)
        : walkTo(plan, { room, x: goal[0], z: goal[1], item: 'table', turn: 0 }, start, side, true)
    return path([start, ...steps, goal])
  })
  return { cx, cz, routes }
}

export function createEncounter() {
  let previous: string | undefined
  let preferLeft: number | undefined
  let trip: ReturnType<typeof planMeeting>
  return (
    event: Encounter | undefined,
    now: number,
    poses: Library,
    profiles: Profiles,
    starts: Point[],
    plan: Spot[],
    decor: Placement[],
  ) => {
    if (!event || event.start === null || (!event.walk && now >= event.until)) {
      previous = undefined
      return
    }
    if (previous !== event.id) {
      previous = event.id
      preferLeft = starts[0][0] <= starts[1][0] ? 0 : 1
      poses.preload(
        event.name,
        profiles.map((p) => p.species),
      )
      const opening = sceneAt(event.name, 1.15, 0, profiles, 0, undefined, preferLeft)
      trip = planMeeting(event, starts, plan, decor, opening.left, Math.abs(opening.target(0)[0]))
    }
    const elapsed = Math.max(0, (now - event.start) / 1000)
    const travel = event.walk ? elapsed : Math.min(elapsed, encounterSeconds - elapsed)
    const progress = MathUtils.smoothstep(travel, 0, approachSeconds)
    const age =
      1.15 +
      ((elapsed - approachSeconds) * (duration[event.name] - 1.95)) / (encounterSeconds - 2 * approachSeconds)
    const cue = sceneAt(event.name, event.walk ? Math.min(age, 2.3) : age, 0, profiles, 0, undefined, preferLeft)
    const affection = cue.affection
    const embrace = affection?.embrace ? poses.contact(affection.embrace) : undefined
    const mirrored = !!embrace && !!affection && 'mirrored' in affection && affection.mirrored
    const walkingPair = event.walk && cue.contact && poses.contact(profiles[0].species + '-stroll-front')
    const joint = walkingPair ? undefined : (embrace ?? (cue.frame ? poses.get(cue.frame) : undefined))
    const { routes } = trip
    const walk = event.walk && now >= event.walk.at ? sampleWalk(event.walk, now) : undefined
    const [cx, cz] = walk?.center ?? [trip.cx, trip.cz]
    return (i: number): EncounterFrame => {
      const left = i === cue.left
      const role = acting(cue, i)
      const [x, z] = routes[i](progress)
      const px = cue.contact ? cx + cue.target(i)[0] : x
      const pz = cue.contact ? cz : z
      const next = routes[i](Math.min(1, progress + 0.02))
      const travelSign = !event.walk && elapsed > encounterSeconds / 2 ? -1 : 1
      const motion: Partial<PaperMotion> = {
        pose: cue.contact ? role.pose : undefined,
        moving: !cue.contact && progress < 0.99,
        heading: (next[0] - x) * travelSign * 30,
        depth: (next[1] - z) * travelSign * 30,
        running: false,
        focus: false,
        jump: 0,
        greeting: -1,
        scale: role.scale,
        lean: role.lean,
        joint,
        gesture: affection?.poses[left ? 0 : 1],
        embraceSide: embrace ? (left !== mirrored ? 'hugLeft' : 'hugRight') : undefined,
        mirrorEmbrace: mirrored,
        inward: walkingPair || affection ? !left : undefined,
        jointLean: joint ? 0.029 * Math.sin(age * 3) : undefined,
        jointScale: joint ? 1 + 0.014 * Math.sin(age * 4) : undefined,
        ...(walkingPair ? handGait(walk) : {}),
      }
      return {
        motion,
        x: joint ? cx + (left ? -0.26 : 0.26) : px,
        z: pz,
        drawX: joint ? cx : px,
        visible: !joint || left,
        host: joint ? cue.left : i,
        order: left && event.name === 'kiss' ? 0.01 : 0,
        action: cue.contact ? event.name : 'walk',
      }
    }
  }
}
