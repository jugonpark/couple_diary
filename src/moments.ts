import type { Season } from './garden/gardenLife.ts'
import { conversations } from './seasonTalk.ts'
import type { Point, Profiles, Role } from './pair.ts'
import { contactPose } from './characters/affection.ts'
import { tenderExchange } from './characters/dialogueArt.ts'

export const moments = {
  hug: '포옹하기',
  talk: '마주 보고 대화하기',
  hold: '손잡기',
  kiss: '볼 뽀뽀',
  gift: '선물 건네기',
  dance: '같이 춤추기',
  starlight: '별빛 인사',
  walk: '산책하기',
  run: '달리기',
  wave: '손 흔들기',
  sleep: '낮잠 자기',
} as const
export type Moment = keyof typeof moments
export const duration: Record<Moment, number> = {
  hug: 5.6,
  talk: 9.2,
  hold: 5.8,
  kiss: 5,
  gift: 6,
  dance: 6,
  starlight: 6,
  walk: 8,
  run: 5.6,
  wave: 4.8,
  sleep: 12,
}
export type LiveMoment = {
  name: Moment
  id: number
  age: number
  nearby?: boolean
  bouquetFrom?: Role
  walk?: import('./characters/handWalk.ts').HandRoute
}
const daytime: Moment[] = ['walk', 'wave', 'talk', 'run', 'hold', 'dance', 'hug', 'sleep', 'gift', 'kiss']
const nighttime: Moment[] = ['talk', 'sleep', 'walk', 'hug', 'wave', 'hold', 'gift', 'dance', 'kiss', 'run']
export function nextMoment(n: number, night: boolean) {
  const list = night ? nighttime : daytime
  return list[n % list.length]
}
const lines = [
  [
    ['우리 저 벤치에 앉을까?', '응, 꽃비가 내리는 자리!', '내 옆자리로 와.'],
    ['어깨에 꽃잎 붙었어.', '떼어 줄래?', '잠깐만, 예뻐서 한 장만!'],
  ],
  [
    ['김밥 하나 남았네?', '반씩 나눠 먹자!', '내가 큰 쪽 줄게.'],
    ['저기 오리 두 마리 봐!', '우리처럼 붙어 다니네.', '우리도 한 바퀴 더 걷자.'],
  ],
  [
    ['파도 소리 들려?', '응, 꼭 자장가 같아.', '내 어깨 빌려줄게.'],
    ['별똥별이다! 소원 빌었어?', '응, 내년에도 여기 오자고.', '나도 똑같이 빌었는데!'],
  ],
]
const ease = (x: number) => {
  const p = Math.max(0, Math.min(1, x))
  return p * p * (3 - 2 * p)
}
export function sceneAt(
  name: Moment,
  age: number,
  stage: number,
  profiles: Profiles,
  seed: number,
  season?: Season,
  preferLeft?: number,
) {
  const classic = profiles.some((p) => p.species === 'bear') && profiles.some((p) => p.species === 'raccoon')
  const meeting = ['hug', 'talk', 'hold', 'kiss', 'gift'].includes(name)
  // Live scenes pass preferLeft so all pairs (including bear+raccoon) use unified 2.2-head affection/embrace
  // without swapping left/right positions; omitted preferLeft keeps legacy test contract intact.
  const unifiedPair = preferLeft !== undefined && (name === 'hug' || name === 'kiss')
  const left = meeting
    ? unifiedPair
      ? preferLeft
      : classic
        ? profiles[0].species === 'raccoon'
          ? 1
          : 0
        : preferLeft !== undefined
          ? preferLeft
          : 0
    : 0
  const travel = name === 'walk' || name === 'run'
  const end = duration[name]
  const progress = Math.min(1, Math.max(0, (age - 0.8) / (end - 1.4)))
  const release = ease((age - end + 0.73) / 0.73)
  const beat = age - 1.15
  const span = end - 1.95
  const close = ease(beat / 0.65) * ease((span - beat) / 0.65)
  const contact = meeting && beat >= 0 && beat < span
  const phase = beat < 0.42 ? 0 : beat < 0.85 ? 1 : beat < span - 0.65 ? 2 : 3
  const script = season ? conversations[season][seed % 2 ? 3 : stage] : lines[stage][seed % 2]
  // Reserve the ending within the existing server moment; never start a second rewarded action.
  const warm = name === 'talk' && tenderExchange(script)
  const speechSpan = warm ? 6.15 : span
  const speechBeat = warm ? beat * (7.2 / speechSpan) : beat
  const turn = Math.min(2, Math.floor(Math.max(0, speechBeat) / 2.4))
  const clasp = warm && contact && beat >= speechSpan
  const talk = name === 'talk' && contact && !clasp
  const speaker = talk ? (turn + left) % 2 : -1
  const line = talk ? script[turn] : ''
  const frame = contact && classic && !clasp && !unifiedPair ? (talk ? (turn === 1 ? 'kiss0' : 'talk0') : name + phase) : ''
  const affection = clasp
    ? contactPose('hold', profiles[left].species, profiles[1 - left].species, 1)
    : (!classic || unifiedPair) && contact
      ? contactPose(name, profiles[left].species, profiles[1 - left].species, close)
      : null
  const near =
    name === 'talk'
      ? 0.64
      : affection
        ? affection.distance / 2
        : !classic
          ? profiles.every((p) => p.species === 'cat' || p.species === 'rabbit')
            ? 0.58
            : 0.74
          : name === 'hug'
            ? 0.46
            : name === 'kiss'
              ? 0.54
              : 0.62
  const open = name === 'talk' ? near : classic ? 0.74 : 0.88
  const gap =
    clasp && affection
      ? 0.64 + (affection.distance / 2 - 0.64) * ease((beat - speechSpan) / 0.28) * ease((span - beat) / 0.22)
      : meeting
        ? open - (open - (name === 'hold' ? 0.51 : near)) * close
        : name === 'sleep'
          ? 1.04
          : 0.94
  // Follow two offset arcs and come back to rest. Keep the beach path clear of the fire.
  function target(i: number): Point {
    const sign = i === left ? -1 : 1
    if (!travel) return [sign * gap, 0.62]
    const theta = progress * (name === 'run' ? 4 : 2) * Math.PI
    const offset = Math.sin(theta)
    const depth = 1 - Math.cos(theta)
    if (stage === 2) return [sign * 0.88 + 0.37 + offset * 0.59, 0.39 + depth * 0.23 + sign * 0.08]
    if (stage === 1) return [sign * 0.88 + offset * 0.91, 0.49 + depth * 0.22 + offset * 0.33 + sign * 0.06]
    return [sign * 0.88 + offset * 0.94, 0.47 + depth * 0.48 + sign * 0.09]
  }
  return {
    name,
    age,
    left,
    meeting,
    contact,
    travel,
    steering: travel && progress > 0 && release === 0,
    frame,
    affection,
    target,
    speaker,
    line,
    speechBeat,
    clasp,
    turn,
    beat,
    close,
    phase,
    approach: ease(age / 1.05),
    release,
  }
}
export type MomentScene = ReturnType<typeof sceneAt>

export function acting(scene: MomentScene, i: number) {
  const { name, beat, speaker, left, contact, close, phase } = scene
  const sign = i === left ? -1 : 1
  const a = beat - (i === left ? 0 : 0.32)
  let pose = '',
    lean = 0,
    lift = 0,
    scale = 1
  if (name === 'sleep' && a >= 0) {
    if (a < 0.55 || (a >= 8.55 && a < 9.05)) pose = 'sit'
    else if (a < 8.55) pose = 'sleep'
    else if (a < 10.1) pose = 'stretch'
    if (pose === 'sit') {
      const curl = a < 0.55 ? ease((a - 0.12) / 0.43) : 1 - ease((a - 8.55) / 0.48)
      lean = -0.16 * curl
      scale = 1 - 0.025 * curl
    }
    if (pose === 'sleep') scale = 1 + 0.012 * Math.sin(a * 2.2) - 0.025 * Math.exp(-(a - 0.55) * 8)
    if (pose === 'stretch') lean = 0.056 * Math.sin((a - 9.05) * Math.PI * 2)
  }
  if (name === 'wave' && a >= 0 && a < 2.55) {
    pose = a < 0.27 || a > 2.28 ? 'raise' : Math.sin(a * 12) > 0 ? 'wave' : 'inward'
    lean = 0.044 * Math.sin(a * 6)
  }
  if (name === 'starlight' && beat >= 0 && beat < 4) {
    const jump = Math.sin(Math.PI * Math.min(1, Math.max(0, (beat - 2.25) / 0.74)))
    pose = beat < 2.25 ? (beat < 1.1 === (i === left) ? 'wave' : 'clap') : 'heart'
    lift = jump * 0.32
    lean = sign * Math.sin(beat * Math.PI * 2) * 0.09
    scale = 1 - 0.045 * Math.sin(Math.PI * Math.min(1, Math.max(0, (beat - 2) / 0.25)))
  }
  if (name === 'dance' && a >= 0 && a < 4) {
    const rhythm = a * Math.PI * 4
    pose = Math.sin(rhythm) > 0.6 ? 'clap' : 'dance'
    lean = 0.14 * Math.sin(rhythm * 0.5)
    lift = 0.16 * Math.max(0, -Math.sin(rhythm))
  }
  if (contact) {
    const pulse = Math.sin(beat * 4)
    if (scene.affection) {
      // Both hands follow one beat. Only the giver leans into a cheek kiss.
      lean =
        name === 'kiss'
          ? sign * close * (sign < 0 ? 0.042 : 0.008)
          : name === 'hug'
            ? sign * 0.025 * close
            : 0.008 * pulse
      return { pose: 'heart', lean, lift, scale: 1 + 0.009 * pulse }
    }
    lean = sign * close * 0.105 + 0.02 * pulse
    if (name === 'talk') {
      const speaking = speaker === i
      scale = 1 + (speaking ? 0.01 : 0.004) * Math.sin(beat * 2.6)
      // Both partners keep their calibrated face throughout each turn.
      lean = 0
    } else if (name === 'gift') pose = (sign < 0 && phase < 2) || (sign > 0 && phase >= 2) ? 'gift' : 'clap'
    else pose = phase === 0 ? 'raise' : phase === 3 ? 'laugh' : name === 'hold' ? 'wave' : 'heart'
  }
  return { pose, lean, lift, scale }
}
