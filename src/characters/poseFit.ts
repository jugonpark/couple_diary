import type { Species } from '../pair.ts'
import { dialogueMarks, expressions } from './dialogueArt.ts'

// Landmarks in the actual painting, measured from its opaque bottom centre.
// 100 units high (70 when curled up). The angle follows the line of the eyes.
// A hat rests between the ears, not over the forward-facing tip of the nose.
type Head = [
  crownX: number,
  crownY: number,
  eyeX: number,
  eyeY: number,
  tilt?: number,
  size?: number,
  neckX?: number,
  neckY?: number,
]
const bear: Record<string, Head> = {
  sofa: [0, 93, 0, 68, 0, 1.08, 0, 43],
  dining: [-2, 92, 13, 65, 2, 1.05, -2, 43],
  clap: [0, 92, 0, 70],
  crouch: [0, 92, 0, 65, 0, 1.13, 0, 39],
  dance: [-6, 92, 6, 68, 6, 1, -3, 46],
  gift: [0, 92, 0, 70],
  heart: [0, 92, 0, 69],
  inward: [0, 92, 0, 69],
  jump: [0, 92, 0, 68, 0, 1.05],
  land: [0, 92, 0, 66, 0, 1.09],
  laugh: [0, 92, 0, 68, 0, 1.06],
  raise: [1, 92, 1, 68],
  read: [0, 92, 0, 61, 0, 1.08, 0, 41],
  run0: [2, 92, 14, 66, -4, 1, 2, 43],
  run1: [2, 92, 15, 63, -5, 1.03, 1, 41],
  run2: [3, 92, 14, 65, -2, 1, 2, 43],
  sit: [0, 92, 0, 65, 0, 1.08, 0, 41],
  sleep: [-33, 54, -23, 27, 23, 1.16, 0, 20],
  stretch: [0, 92, 0, 69],
  walk0: [-3, 92, 8, 68, 0, 0.96, -2, 46],
  walk1: [0, 92, 11, 68, 0, 0.96, 0, 46],
  walk2: [0, 92, 11, 68, 0, 0.96, 0, 46],
  walk3: [0, 92, 8, 68, 0, 0.96, 0, 46],
  wave: [1, 92, 1, 68],
}
const raccoon: Record<string, Head> = {
  sofa: [-3, 92, -2, 62, 0, 1.08, -3, 39],
  dining: [0, 91, -10, 63, 3, 1.04, -1, 41],
  clap: [-2, 93, -1, 67],
  crouch: [-3, 93, -2, 59, 0, 1.14, -2, 34],
  dance: [2, 93, 13, 66, 12, 0.96, 6, 43],
  gift: [-5, 93, -1, 67],
  heart: [-4, 93, -1, 65],
  inward: [-4, 93, -1, 67],
  jump: [-4, 93, -1, 63, 0, 1.1],
  land: [-3, 93, -2, 59, 0, 1.14, -2, 34],
  laugh: [-4, 93, 0, 64, 0, 1.06],
  raise: [-5, 93, -1, 67],
  read: [-3, 93, 0, 56, 0, 1.08, 0, 40],
  run0: [10, 93, 20, 62, 0, 1.04, 11, 40],
  run1: [10, 93, 22, 59, -3, 1.08, 11, 37],
  run2: [11, 93, 22, 62, 0, 1.04, 11, 40],
  sit: [-4, 93, -3, 61, 0, 1.08, -3, 39],
  sleep: [-32, 55, -18, 26, 22, 1.14, 0, 20],
  stretch: [-5, 93, -2, 67],
  walk0: [8, 93, 18, 65, 1, 1, 9, 43],
  walk1: [6, 93, 15, 65, 1, 1, 8, 43],
  walk2: [7, 93, 17, 65, 1, 1, 8, 43],
  walk3: [6, 93, 15, 65, 1, 1, 8, 43],
  wave: [-5, 93, -1, 67],
}
const cat: Record<string, Head> = {
  sofa: [0, 91, 0, 64, 0, 1.08, 0, 41],
  dining: [1, 91, -9, 65, 0, 1.08, -1, 43],
  clap: [-2, 92, 4, 72, 6],
  dance: [-7, 92, 2, 72, 12, 0.96, -3, 49],
  gift: [0, 92, 2, 68, 3],
  heart: [-1, 92, 2, 69, 3],
  jump: [-2, 92, 6, 74, 0, 1, 2, 49],
  reach: [-3, 92, 11, 73, 6, 0.95, -1, 49],
  read: [4, 92, 6, 57, 0, 1.16, 5, 37],
  run0: [6, 92, 24, 66, -2, 0.94, 7, 42],
  run1: [6, 92, 24, 69, 0, 0.94, 7, 43],
  sit: [3, 92, 5, 62, 0, 1.15, 4, 38],
  sleep: [-21, 55, -16, 24, 16, 1.04, 6, 21],
  stretch: [-7, 92, 1, 79, 13, 0.86, -1, 56],
  walk0: [2, 92, 15, 69, 1, 0.96, 2, 46],
  walk1: [1, 92, 21, 67, 0, 0.96, 3, 44],
  wave: [0, 92, 3, 72, 4],
}
const rabbit: Record<string, Head> = {
  sofa: [0, 82, 0, 59, 0, 1.08, 0, 39],
  dining: [0, 85, 10, 64, 0, 1.08, 3, 42],
  clap: [-1, 75, 3, 59, 6],
  dance: [0, 80, 7, 64, 8, 0.92, 3, 45],
  gift: [0, 75, 2, 57],
  heart: [0, 75, 1, 57],
  jump: [-2, 78, 0, 61, 5],
  reach: [-4, 76, 6, 62, 7, 0.94, -2, 43],
  read: [0, 75, 2, 49, 0, 1.06, 1, 33],
  run0: [4, 89, 18, 65, -2, 1, 4, 44],
  run1: [4, 89, 18, 65, -2, 1, 4, 44],
  sit: [0, 75, 1, 51, 0, 1.07, 1, 32],
  sleep: [-22, 49, -16, 22, 23, 0.92, 4, 20],
  stretch: [-5, 82, 3, 67, 14, 0.96, 0, 48],
  walk0: [2, 89, 15, 65, 0, 1, 2, 44],
  walk1: [2, 89, 15, 65, 0, 1, 2, 44],
  wave: [-6, 75, -3, 60, 7],
}
const solo = { bear, raccoon, cat, rabbit }

// Right and left paws in painting coordinates. The balloon uses the left paw.
type Grips = [rightX: number, rightY: number, leftX: number, leftY: number]
export const grips: Record<Species, Record<string, Grips>> = {
  bear: {
    walk0: [21, 38, -24, 34],
    walk1: [24, 34, -21, 30],
    walk2: [22, 34, -22, 31],
    walk3: [23, 29, -17, 32],
    run0: [24, 40, -23, 39],
    run1: [25, 37, -26, 41],
    run2: [25, 37, -24, 39],
    jump: [32, 44, -31, 44],
    land: [30, 37, -31, 37],
    crouch: [31, 33, -31, 33],
  },
  raccoon: {
    walk0: [30, 37, -10, 33],
    walk1: [25, 30, -11, 32],
    walk2: [30, 37, -9, 33],
    walk3: [25, 30, -11, 32],
    run0: [30, 37, -11, 35],
    run1: [31, 32, -9, 35],
    run2: [32, 35, -9, 36],
    jump: [26, 40, -30, 41],
    land: [26, 30, -30, 30],
    crouch: [24, 26, -27, 26],
  },
  rabbit: {
    walk0: [14, 30, -15, 26],
    walk1: [16, 31, -14, 27],
    run0: [21, 28, -13, 34],
    run1: [24, 32, -15, 34],
    jump: [25, 42, -26, 44],
  },
  cat: {
    walk0: [21, 34, -16, 33],
    walk1: [23, 31, -17, 34],
    run0: [28, 34, -13, 34],
    run1: [30, 37, -12, 36],
    jump: [32, 48, -33, 48],
  },
}

// During contact both characters share one image. Their simulated feet continue
// moving independently, so neither foot is a stable reference for the artwork.
const pairs: Record<string, [Head, Head]> = {
  gift0: [
    [-30, 91, -23, 69, 4, 0.93, -29, 44],
    [29, 85, 25, 61, -6, 0.87, 28, 42],
  ],
  gift1: [
    [-30, 91, -23, 69, 4, 0.93, -29, 44],
    [29, 84, 25, 60, -6, 0.87, 28, 42],
  ],
  gift2: [
    [-30, 91, -23, 69, 4, 0.93, -29, 44],
    [29, 85, 25, 61, -6, 0.87, 28, 42],
  ],
  gift3: [
    [-30, 91, -23, 69, 4, 0.93, -29, 44],
    [29, 85, 25, 61, -6, 0.87, 28, 42],
  ],
  hold0: [
    [-32, 92, -27, 68, -2, 0.96, -31, 45],
    [29, 86, 25, 61, 0, 0.93, 29, 40],
  ],
  hold1: [
    [-31, 92, -31, 69, 0, 0.96, -31, 45],
    [28, 87, 29, 63, 0, 0.9, 28, 42],
  ],
  hold2: [
    [-31, 92, -31, 69, 0, 0.96, -31, 45],
    [28, 87, 29, 63, 0, 0.9, 28, 42],
  ],
  hold3: [
    [-31, 92, -31, 69, 0, 0.96, -31, 45],
    [28, 87, 29, 63, 0, 0.9, 28, 42],
  ],
  hug0: [
    [-32, 91, -22, 67, 5, 0.9, -29, 44],
    [27, 85, 20, 62, -8, 0.86, 24, 41],
  ],
  hug1: [
    [-32, 91, -22, 67, 5, 0.9, -29, 44],
    [27, 85, 20, 62, -8, 0.86, 24, 41],
  ],
  hug2: [
    [-26, 91, -14, 68, 13, 0.84, -20, 42],
    [21, 84, 17, 61, -10, 0.82, 18, 42],
  ],
  hug3: [
    [-30, 91, -20, 67, 5, 0.9, -27, 44],
    [25, 85, 18, 62, -8, 0.86, 23, 41],
  ],
  kiss0: [
    [-34, 92, -22, 64, 5, 0.96, -30, 41],
    [26, 84, 14, 60, -5, 0.9, 21, 40],
  ],
  kiss1: [
    [-30, 92, -22, 64, 5, 0.96, -27, 41],
    [23, 84, 11, 60, -6, 0.86, 21, 40],
  ],
  kiss2: [
    [-30, 92, -22, 64, 5, 0.96, -27, 41],
    [23, 84, 11, 60, -6, 0.86, 21, 40],
  ],
  kiss3: [
    [-33, 92, -25, 64, 5, 0.96, -31, 41],
    [29, 84, 25, 60, -5, 0.9, 27, 40],
  ],
  talk0: [
    [-31, 92, -20, 66, 4, 0.96, -27, 43],
    [29, 86, 23, 62, -4, 0.91, 27, 40],
  ],
}
export function headFor(id: Species, key: string) {
  if (key.startsWith('dialogue-')) {
    const face = expressions.find(name => key === 'dialogue-' + name)
    if (!face) return
    const { eyes } = dialogueMarks(id, face)
    const [cx, cy, neck, size] = {
      bear: [0, 92, 43, 1],
      raccoon: [-2, 92, 43, 1],
      rabbit: [-2, 76, 37, 1],
      cat: [-3, 91, 46, 1],
    }[id]
    const head: Head = [cx, cy, (eyes[0]+eyes[1])*50, (eyes[2]+eyes[4])*50, 4, size, 1, neck]
    return head
  }
  if (key.startsWith('stroll-')) {
    const side = key === 'stroll-side'
    const head: Head = [side ? 3 : 0, id === 'rabbit' ? 87 : 92, side ? 14 : 0, 65, 0, 1, 0, 44]
    return head
  }
  if (key === 'hugLeft' || key === 'hugRight') {
    const side = key === 'hugLeft' ? -1 : 1
    const bunny = id === 'rabbit'
    const head: Head = [side * 21, bunny ? 78 : 90, side * 12, bunny ? 58 : 65, -side * 10, 1, side * 17, 42]
    return head
  }
  if (key === 'hand') {
    // Upright hands share a palm height, but not the same face centre or ear silhouette.
    const hand: Record<Species, Head> = {
      bear: [-1, 92, 19, 68, 2, 1, 0, 45],
      raccoon: [0, 92, 15, 65, 3, 1, 0, 45],
      rabbit: [1, 91, 16, 67, 2, 1, 1, 45],
      cat: [0, 91, 16, 67, 3, 1, 0, 45],
    }
    return hand[id]
  }
  if (key === 'openArms' || key === 'peck' || key === 'blush') {
    const front = key === 'blush',
      profile = key === 'peck' || key === 'openArms'
    const head: Head = [
      profile ? 6 : 1,
      id === 'rabbit' ? 87 : 92,
      front ? 2 : profile ? 20 : 13,
      66,
      0,
      1,
      profile ? 6 : 1,
      44,
    ]
    return head
  }
  const pair = pairs[key]
  return pair ? pair[id === 'bear' ? 0 : 1] : solo[id][key]
}
