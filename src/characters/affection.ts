import type { Species } from '../pair.ts'
import type { Room } from '../shop/interior.ts'
export type Encounter = {
  walk?: import('./handWalk.ts').HandRoute
  id: string
  place: Room | 'garden'
  name: 'hold' | 'hug' | 'kiss'
  from: 0 | 1
  start: number | null
  until: number
}
export const approachSeconds = 2.2
export const encounterSeconds = 8.2

// Columns in affection.png, in the same order as the partners in embrace.png.
export const dolls = ['bear', 'raccoon', 'rabbit', 'cat'] as const
export const embraces = [
  'bear-bear',
  'bear-rabbit',
  'bear-cat',
  'raccoon-raccoon',
  'raccoon-rabbit',
  'raccoon-cat',
  'rabbit-rabbit',
  'rabbit-cat',
  'cat-cat',
]
export const gestures = ['hand', 'openArms', 'peck', 'blush'] as const
export type Gesture = (typeof gestures)[number]
// Horizontal contact landmarks in tiles from the midpoint of the feet.
const palm = [0.51, 0.49, 0.51, 0.5]
const muzzle = [0.54, 0.49, 0.48, 0.48]
const cheek = [0.33, 0.34, 0.32, 0.34]

export function contactPose(name: string, first: Species, second: Species, close: number) {
  const a = dolls.indexOf(first),
    b = dolls.indexOf(second)
  if (name === 'hold') return { distance: palm[a] + palm[b], poses: ['hand', 'hand'], embrace: '' } as const
  if (name === 'kiss')
    return { distance: muzzle[a] + cheek[b], poses: ['peck', 'blush'], embrace: '' } as const
  if (name === 'hug')
    return {
      distance: 0.51,
      poses: ['openArms', 'openArms'],
      embrace: close > 0.65 ? (a > b ? second + '-' + first : first + '-' + second) : '',
      mirrored: a > b,
    } as const
  return null
}
