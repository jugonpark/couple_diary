import type { Species } from '../pair.ts'

export const expressions = ['neutral', 'laugh', 'shy', 'surprise'] as const
export type Expression = (typeof expressions)[number]

// Local to the unmirrored painting. All distances are fractions of standing height.
export type Delivery = { mouth: number; shoulder: number; bow: number; lean: number }

function ease(t: number) {
  const u = Math.max(0, Math.min(1, t))
  return u * u * (3 - 2 * u)
}

export function deliveryAt(
  line: string,
  speaking: boolean,
  t: number,
  reduced: boolean,
): Delivery | undefined {
  if (reduced || !line || t <= 0 || t >= 2.4) return
  const { face, age, tender } = response(line, speaking, t)
  const weight = ease(age / 0.42) * ease((2.05 - t) / 0.42)
  // Follow the written rhythm, leaving space between phrases and before the next speaker.
  let mouth = 0
  if (speaking) {
    const progress = (t - 0.09) / Math.min(1.88, line.length * 0.19)
    const cursor = progress * line.length
    const syllable = line[Math.floor(cursor)]
    if (syllable && !/[\s,.?!…]/.test(syllable))
      mouth = Math.sin(Math.PI * (cursor % 1)) ** 2 * (0.84 + 0.16 * Math.cos(cursor * 2.4))
  }
  const chuckle = Math.max(0, Math.sin(age * 14)) ** 2 + 0.24
  return {
    mouth,
    shoulder: face === 'laugh' ? 0.027 * weight * chuckle : 0,
    bow: face === 'shy' ? weight * (speaking ? 1 : ease((1.42 - t) / 0.36)) : 0,
    lean: tender ? 0.045 * ease((t - (speaking ? 0.08 : 0.38)) / 0.42) * ease((2.05 - t) / 0.42) : 0,
  }
}

// Use the same neck pivot and falloff for the paper vertices and clothing anchors.
export function dialogueShift(x: number, y: number, neck: number, motion: Delivery) {
  const upper = ease((y - 0.14) / (neck - 0.14))
  const head = ease((y - neck + 0.07) / 0.18)
  const angle = -0.105 * motion.bow * head
  const sin = Math.sin(angle)
  const cos = Math.cos(angle) - 1
  return {
    x: motion.lean * upper + cos * x - sin * (y - neck),
    y: motion.shoulder * upper * (1 - 0.57 * head) - 0.021 * motion.bow * head + sin * x + cos * (y - neck),
    angle,
  }
}

// Centre of the lip line (closed mouths) or painted opening (laugh and surprise).
const lips: Record<Species, [number, number][]> = {
  bear: [
    [226, 136],
    [519, 138],
    [826, 145],
    [1128, 143],
  ],
  raccoon: [
    [240, 451],
    [531, 454],
    [837, 458],
    [1140, 452],
  ],
  rabbit: [
    [222, 789],
    [518, 790],
    [824, 795],
    [1126, 791],
  ],
  cat: [
    [233, 1069],
    [531, 1073],
    [834, 1077],
    [1137, 1074],
  ],
}

// Each pair describes the speaker first, then the partner hearing the line.
const reactions: [RegExp, Expression, Expression][] = [
  [/와,|어라|앗,|별똥별|똑같이|오리 두/, 'surprise', 'laugh'],
  [/예뻐서|우리처럼|처음 만난|너랑|내년에도|더 좋아|떼어 줄래/, 'shy', 'laugh'],
  [/네 거야|옆자리|목도리|큰 쪽|빌려줄게|주머니|하트|반대 손|첫 입/, 'laugh', 'shy'],
  [/꽃잎 붙|손 놓고|코코아|김밥 하나|톡 소리/, 'neutral', 'surprise'],
  [/웃음|흔드|시원|일기에|돌아서|걷자|달리기|!/, 'laugh', 'laugh'],
  [/볼까|갈까|할래|먹을래|잘했지|어때|골라 봐|들려/, 'neutral', 'laugh'],
]

const reactionFor = (line: string) => reactions.find(([pattern]) => pattern.test(line))

export function tenderExchange(lines: readonly string[]) {
  return lines.some((line) => reactionFor(line)?.includes('shy'))
}

function response(line: string, speaking: boolean, elapsed: number) {
  const match = reactionFor(line)
  const tender = !!match?.includes('shy')
  const original = match?.[speaking ? 1 : 2] ?? 'neutral'
  // Hold eye contact first. A bashful listener then joins the speaker's laugh.
  const joins = !speaking && match?.[1] === 'laugh'
  const delay = joins ? (tender ? 1.42 : 0.55) : speaking ? 0.08 : 0.38
  if (joins && elapsed >= delay) return { face: 'laugh' as const, age: elapsed - delay, tender }
  return { face: original, age: elapsed - (joins && tender ? 0.38 : delay), tender }
}

export function shyGlance(line: string, speaking: boolean, elapsed: number, reduced: boolean) {
  if (reduced || reactionFor(line)?.[speaking ? 1 : 2] !== 'shy') return 0
  const t = elapsed - (speaking ? 0.28 : 0.53)
  return ease(t / 0.23) * ease((0.78 - t) / 0.29)
}

export function dialogueFace(line: string, speaking: boolean, elapsed: number, reduced: boolean): Expression {
  if (reduced) return reactionFor(line)?.[speaking ? 1 : 2] ?? 'neutral'
  const { face, age } = response(line, speaking, elapsed)
  // Allow a beat to listen. Reopen the eyes before taking the next turn.
  if (age < 0 || elapsed > (face === 'surprise' ? 1.5 : 2.05)) return 'neutral'
  return face
}

// Pixel landmarks on dialogue.png. Anchor to the feet, excluding bows and tails.
// Feet X, near eye XY, far eye XY. The four columns have slightly different spacing.
type Marks = [number, number, number, number, number]
const rows: Record<Species, [number, number, number, number, Marks, Marks, Marks, Marks]> = {
  bear: [
    0,
    312,
    303,
    292,
    [177, 186, 109, 244, 105],
    [477, 479, 106, 542, 101],
    [778, 786, 117, 845, 115],
    [1081, 1090, 111, 1146, 106],
  ],
  raccoon: [
    312,
    624,
    617,
    295,
    [183, 201, 429, 252, 422],
    [485, 491, 433, 556, 421],
    [786, 802, 438, 854, 432],
    [1086, 1101, 424, 1156, 416],
  ],
  rabbit: [
    624,
    944,
    937,
    305,
    [183, 181, 766, 242, 762],
    [484, 480, 763, 544, 759],
    [785, 786, 776, 844, 772],
    [1086, 1084, 762, 1145, 758],
  ],
  cat: [
    944,
    1254,
    1245,
    293,
    [192, 196, 1046, 253, 1042],
    [493, 485, 1046, 552, 1038],
    [794, 794, 1057, 853, 1052],
    [1094, 1095, 1043, 1157, 1038],
  ],
}

export function dialogueMarks(id: Species, face: Expression) {
  const col = expressions.indexOf(face)
  const edges = [0, 317, 619, 921, 1254]
  const [top, bottom, sole, height, ...columns] = rows[id]
  const [pivot, x, y, x2, y2] = columns[col]
  const [mx, my] = lips[id][col]
  const eyes = [
    (x - pivot) / height,
    (x2 - pivot) / height,
    (sole - y) / height,
    0.072,
    (sole - y2) / height,
  ] as const
  return {
    left: edges[col],
    right: edges[col + 1],
    top,
    bottom,
    sole,
    height,
    pivot,
    eyes,
    mouthX: (mx - pivot) / height,
    mouthY: (sole - my) / height,
  }
}
