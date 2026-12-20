import * as T from 'three'
import { fallbackPortrait, texture } from './actors.ts'
import type { Profile, Species } from '../pair.ts'
import { createSockets, figureHeights, fit, isNewAnimal, spriteKey } from './cast.ts'
import { headFor } from './poseFit.ts'
import { dialogueMarks, dialogueShift, expressions, type Delivery, type Expression } from './dialogueArt.ts'
import { dolls, embraces, gestures, type Gesture } from './affection.ts'
import { strideRig, upperMotion, views, walkView, landmarks, type HandStep, type View } from './handStride.ts'
import { travelFeet, type TravelStep } from './travelFeet.ts'
import { jointTalkEyes, type GazePose } from './talkGaze.ts'
import { characterLife, walkEyes, mouths } from './characterLife.ts'
import type { Mood } from '../feelings.ts'

export const artwork = {
  bear: '/characters/bear.png',
  raccoon: '/characters/raccoon.png',
  rabbit: '/characters/rabbit.png',
  cat: '/characters/cat.png',
}

// Normalized coordinates measured from the lower left. The tail and bow are not part of the foot pivot.
export function measurePaper(width: number, height: number, rgba: Uint8ClampedArray) {
  let top = height,
    bottom = -1,
    left = width,
    right = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (rgba[(y * width + x) * 4 + 3] < 128) continue
      if (y < top) top = y
      bottom = y
      if (x < left) left = x
      if (x > right) right = x
    }
  }
  if (bottom <= top || right <= left) throw Error('캐릭터 그림이 비어 있어요.')
  let heel = width,
    toe = -1
  const sole = bottom - Math.floor((bottom - top) * 0.04)
  for (let y = bottom; y >= sole; y--)
    for (let x = left; x <= right; x++) {
      if (rgba[(y * width + x) * 4 + 3] < 128) continue
      heel = Math.min(x, heel)
      toe = Math.max(x, toe)
    }
  return {
    u: (heel + toe + 1) / (2 * width),
    center: (left + right + 1) / (2 * width),
    v: 1 - (bottom + 1) / height,
    aspect: width / height,
    visibleHeight: (bottom - top + 1) / height,
    visibleWidth: (right - left + 1) / width,
  }
}

function headCenter(data: Uint8ClampedArray, width: number, height: number) {
  const y0 = Math.floor(height * 0.14)
  const y1 = Math.floor(height * 0.44)
  let minX = width
  let maxX = -1
  for (let y = y0; y < y1; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 24) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
      }
    }
  }
  return maxX > minX ? (minX + maxX + 1) / (2 * width) : 0.5
}

function prepare(map: T.Texture, src: string, kind: 'paper' | 'canvas') {
  const { width, height } = map.image
  const sampler = document.createElement('canvas')
  sampler.width = width
  sampler.height = height
  const ctx = sampler.getContext('2d')!
  ctx.drawImage(map.image, 0, 0)
  const data = ctx.getImageData(0, 0, width, height).data
  const bounds = measurePaper(width, height, data)
  // Keep standing portraits and unified 362x362 side walk/run sprites locked to the
  // exact same head/torso centerline and sole baseline as walk-front.png.
  if (width === 362 && height === 362 && /-(?:walk|run)\d\.webp$/.test(src)) {
    bounds.center = headCenter(data, width, height)
    bounds.u = bounds.center
    bounds.v = 1 - 344 / 362
    bounds.visibleHeight = 324 / 362
  }
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  map.needsUpdate = true
  return { map, src, kind, bounds }
}
export async function loadSheet(id: Profile['species']) {
  const url = artwork[id]
  let map: T.Texture | undefined
  try {
    map = await new T.TextureLoader().loadAsync(url)
    const sheet = prepare(map, url, 'paper')
    // Standing portraits are centered at 0.5 identically to walk-front.png so tails don't shift x.
    sheet.bounds.u = 0.5
    sheet.bounds.center = 0.5
    return sheet
  } catch {
    map?.dispose()
    const fallback = fallbackPortrait(id)
    return prepare(fallback, fallback.image.toDataURL(), 'canvas')
  }
}
export type Sheet = Awaited<ReturnType<typeof loadSheet>>

function spriteCell(
  map: T.Texture,
  url: string,
  name: string,
  left: number,
  top: number,
  right: number,
  bottom: number,
) {
  const cell = document.createElement('canvas')
  const w = (cell.width = right - left)
  const h = (cell.height = bottom - top)
  cell.getContext('2d')!.drawImage(map.image, left, top, w, h, 0, 0, w, h)
  return prepare(new T.CanvasTexture(cell), url + '#' + name, 'paper')
}

// Assemble the joined pose once per library. Keep the hand and ankle panels
// at their authored UVs so reaching for a partner never stretches the skirt.
function dressStroll(frame: Sheet, id: 'bear' | 'raccoon', portrait: Sheet, profile: Sheet, side: boolean) {
  const canvas = frame.map.image as HTMLCanvasElement
  const ctx = canvas.getContext('2d')!
  const bear = id === 'bear'
  const head = side ? profile : portrait
  const height = side ? 189 : 180
  const top = side ? 6 : 22
  const chin = side ? 241 : bear ? 420 : 418
  const scale = height / (chin - (1 - head.bounds.v - head.bounds.visibleHeight) * head.map.image.height)
  const mid = side ? (bear ? 158 : 212) : bear ? 288 : 310
  const center = frame.bounds.center * canvas.width
  ctx.clearRect(0, 0, canvas.width, top + height - 3)
  ctx.save()
  ctx.translate(center, top + height)
  ctx.scale(scale, scale)
  ctx.translate(-mid, -chin)
  const edge = side
    ? bear ? 'M0 238 H106 Q161 249 229 238 L255 230 H336' : 'M0 185 H89 L92 204 L117 225 L130 226 L131 210 Q163 248 245 242 L310 237 H404'
    : bear ? 'M0 405 H161 Q285 435 418 405 H576' : 'M0 381 H140 Q310 454 446 390 L481 363 V350 H640'
  ctx.clip(new Path2D(edge + ' V0 H0 Z'))
  ctx.drawImage(head.map.image, 0, 0)
  ctx.restore()
  if (bear) {
    // Reuse the actual G-100 nameplate, including its brass clip.
    ctx.drawImage(portrait.map.image, 317, 450, 78, 66, side ? 230 : 211, side ? 213 : 222, 34, 29)
  }
  frame.map.needsUpdate = true
  frame.src = head.src + '#' + id + '-stroll-' + (side ? 'side' : 'front')
}

// The rig mirrors its UVs to keep the leading foot and joined wrist correct.
// Cache a counter-oriented costume layer per drawing, never per animation tick.
const badgePins: Record<string, number[]> = {
  // old badge x, y, width, height, new x, y (before the rig mirror)
  walk0: [199, 268, 34, 30, 135, 264],
  walk1: [198, 267, 36, 31, 136, 264],
  walk2: [195, 268, 33, 30, 131, 264],
  walk3: [204, 266, 33, 29, 140, 263],
  run0: [247, 258, 35, 31, 185, 251],
  run1: [250, 253, 36, 31, 190, 248],
  run2: [246, 263, 41, 33, 182, 259],
}
// Neck position and head height in the seven painted raccoon frames.
const headPins: Record<string, number[]> = {
  walk0: [221, 242, 226], walk1: [220, 243, 226],
  walk2: [221, 243, 226], walk3: [220, 239, 222],
  run0: [244, 259, 239], run1: [246, 262, 242], run2: [253, 250, 237],
}

function leftCostume(id: 'bear' | 'raccoon', pose: string, source: Sheet, portrait: Sheet, leftHead?: Sheet) {
  const image = source.map.image
  const canvas = document.createElement('canvas')
  canvas.width = image.width
  canvas.height = image.height
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(image, 0, 0)
  const held = pose === 'held'
  if (id === 'bear') {
    const [x,y,w,h,toX,toY] = held ? [230,213,34,29,172,213] : badgePins[pose]
    // Sample the opposite panel of the same navy shirt before adding the pin.
    const clip = held ? 0 : 6
    if (held) ctx.drawImage(image, 171, 219, 26, 23, x-1, y-1, w+2, h+2)
    else ctx.drawImage(image, toX, toY + 4, w, h + clip, x, y - clip, w, h + clip)
    ctx.translate(toX + w, toY)
    ctx.scale(-1, 1)
    ctx.drawImage(portrait.map.image,317,450,78,66,0,0,w,h)
  } else {
    const [cx, chin, height] = held ? [212,195,189] : headPins[pose]
    const scale = height / 392
    // Preserve the painted tail and shoulders while replacing the head.
    ctx.save()
    const outline = held ? 'M0 0 H362 V195 H121 L93 174 H0 Z'
      : pose === 'run2' ? 'M0 0 H431 V224 L307 246 H123 L104 166 Q88 135 12 174 H0 Z'
      : pose.startsWith('run') ? 'M0 0 H421 V245 L295 256 H141 L100 199 Q67 168 14 216 H0 Z'
      : 'M0 0 H404 V240 L278 244 H133 L88 207 Q55 183 12 223 H0 Z'
    ctx.clip(new Path2D(outline))
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.restore()
    // Counter the rig mirror once. The new drawing already faces left,
    // with the brooch on the same screen-side ear as the right profile.
    const head = leftHead ?? portrait
    ctx.translate(cx + 5, chin + (held ? 7 : 12))
    ctx.scale(-1, 1)
    if (leftHead) {
      const w = height * 1.23
      ctx.drawImage(head.map.image, -w / 2, -height, w, height)
    } else {
      ctx.scale(scale,scale)
      ctx.translate(-310,-418)
      ctx.clip(new Path2D('M0 0 H640 V350 H481 L446 390 Q310 454 140 381 H0 Z'))
      ctx.drawImage(portrait.map.image, 0, 0)
    }
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = source.map.anisotropy
  return { ...source, map }
}

// Keep a continuous hem over two independent feet. The second UV tile
// contains neutral paws instead of the outstretched legs in walk0.
function walkingLayers(id: 'bear' | 'raccoon', frame: Sheet, portrait: Sheet) {
  const canvas = document.createElement('canvas')
  const source = frame.map.image
  const w = source.width
  canvas.width = 2 * w
  canvas.height = source.height
  const ctx = canvas.getContext('2d')!
  ctx.save()
  const hem = id === 'bear'
    ? 'M0 0 H336 V330 H230 Q220 358 184 365 Q108 371 84 343 H0 Z'
    : 'M0 0 H404 V368 H295 Q275 382 259 367 Q244 360 232 377 Q205 399 167 380 Q147 366 133 375 L121 372 L102 347 H0 Z'
  ctx.clip(new Path2D(hem))
  ctx.drawImage(source,0,0)
  ctx.restore()
  if (id === 'bear') ctx.drawImage(portrait.map.image,144,590,282,144,w+73,332,166,97)
  else ctx.drawImage(portrait.map.image,195,662,230,93,w+134,355,148,79)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = frame.map.anisotropy
  return { ...frame, map }
}

// run-front.png is the design reference. The raccoon's tail shifts the
// silhouette left, so anchor on the dress buttons rather than the cell midpoint.
const frontPivot = {
  run: { bear: [179, 187], raccoon: [201, 200], rabbit: [182, 182], cat: [181, 181] },
  walk: { bear: [183, 183], raccoon: [191, 192], rabbit: [182, 182], cat: [181, 181] },
}

export function poseLibrary() {
  const dressed = new Set<Species>()
  const loaded = new Map<string, Sheet>()
  const requested = new Set<string>()
  const loader = new T.TextureLoader()
  let closed = false
  const poseReady = new Map<string, Promise<void>>()
  function get(key: string) {
    if (key && !requested.has(key)) {
      requested.add(key)
      const cozy = key === 'cozy'
      const url =
        '/characters/motion/' +
        key +
        (key === 'raccoon-left' ||
        key.endsWith('-sofa') ||
        key.startsWith('walk-diag-') ||
        key.startsWith('handwalk-') ||
        [
          'dialogue',
          'stroll',
          'walk-front',
          'walk-back',
          'walk-right',
          'walk-left',
          'run-front',
          'run-back',
          'run-right',
          'run-left',
          'run-left-classic',
          'dining',
          'cozy',
          'affection',
          'embrace',
          'bear-raccoon',
        ].includes(key)
          ? '.png'
          : '.webp')
      const loading = loader
        .loadAsync(url)
        .then((map) => {
          if (closed) return map.dispose()
          try {
            if (key === 'dialogue') {
              const frames = new Map<string, Sheet>()
              try {
                for (const id of dolls) for (const face of expressions) {
                  const name = id + '-dialogue-' + face
                  const { left, right, top, bottom, pivot, sole, height } = dialogueMarks(id, face)
                  const frame = spriteCell(map, url, name, left, top, right, bottom)
                  frame.bounds.center = (pivot - left) / (right - left)
                  frame.bounds.v = 1 - (sole - top) / (bottom - top)
                  frame.bounds.visibleHeight = height / (bottom - top)
                  frames.set(name, frame)
                }
                frames.forEach((frame, name) => loaded.set(name, frame))
              } catch {
                frames.forEach(frame => frame.map.dispose())
              } finally {
                map.dispose()
              }
            } else if (key === 'stroll') {
              for (const [row, view] of views.entries())
                for (const [col, id] of dolls.entries()) {
                  const name = id + '-stroll-' + view
                  const frame = spriteCell(
                    map,
                    url,
                    name,
                    col * 362,
                    row * 362,
                    (col + 1) * 362,
                    (row + 1) * 362,
                  )
                  const [, , center, , sole] = landmarks[view][id]
                  frame.bounds.center = (view === 'side' && id === 'rabbit' ? 188 : center) / 362
                  frame.bounds.v = 1 - sole / 362
                  frame.bounds.visibleHeight = [324, 322, 334][row] / 362
                  loaded.set(name, frame)
                }
              map.dispose()
            } else if (key === 'walk-front' || key === 'walk-back' || key === 'run-front' || key === 'run-back') {
              const [kind, view] = key.split('-') as ['walk' | 'run', 'front' | 'back']
              for (let row = 0; row < 2; row++)
                for (const [col, id] of dolls.entries()) {
                  const name = `${id}-${view}-${kind}${row}`
                  const frame = spriteCell(
                    map,
                    url,
                    name,
                    col * 362,
                    row * 362,
                    (col + 1) * 362,
                    (row + 1) * 362,
                  )
                  frame.bounds.center = 0.5
                  frame.bounds.v = 1 - 344 / 362
                  frame.bounds.visibleHeight = 324 / 362
                  loaded.set(name, frame)
                }
              map.dispose()
            } else if (key === 'walk-right' || key === 'walk-left' || key === 'run-right' || key === 'run-left') {
              const [kind, dir] = key.split('-')
              for (let row = 0; row < 2; row++)
                for (const [col, id] of dolls.entries()) {
                  const name = `${id}-${kind}${row}-${dir}`
                  const frame = spriteCell(
                    map,
                    url,
                    name,
                    col * 362,
                    row * 362,
                    (col + 1) * 362,
                    (row + 1) * 362,
                  )
                  frame.bounds.center = 0.5
                  frame.bounds.v = 1 - 344 / 362
                  frame.bounds.visibleHeight = 324 / 362
                  loaded.set(name, frame)
                }
              map.dispose()
            } else if (key.startsWith('handwalk-')) {
              const id = key.slice('handwalk-'.length)
              const cols = ['frontL', 'frontR', 'back', 'side'] as const
              for (let row = 0; row < 2; row++)
                for (const [col, slot] of cols.entries()) {
                  const name = `${id}-hw-${slot}${row}`
                  const frame = spriteCell(
                    map,
                    url,
                    name,
                    col * 362,
                    row * 362,
                    (col + 1) * 362,
                    (row + 1) * 362,
                  )
                  frame.bounds.center = 0.5
                  frame.bounds.v = 1 - 344 / 362
                  frame.bounds.visibleHeight = 324 / 362
                  loaded.set(name, frame)
                }
              map.dispose()
            } else if (key.startsWith('walk-diag-')) {
              const id = key.slice('walk-diag-'.length)
              // Col 2 faces back-left (ul) and Col 3 faces back-right (ur).
              const dirs = ['dr', 'dl', 'ul', 'ur'] as const
              for (let row = 0; row < 2; row++)
                for (const [col, dir] of dirs.entries()) {
                  const name = `${id}-diag-${dir}${row}`
                  const frame = spriteCell(
                    map,
                    url,
                    name,
                    col * 362,
                    row * 362,
                    (col + 1) * 362,
                    (row + 1) * 362,
                  )
                  frame.bounds.center = 0.5
                  frame.bounds.v = 1 - 344 / 362
                  frame.bounds.visibleHeight = 324 / 362
                  loaded.set(name, frame)
                }
              map.dispose()
            } else if (key === 'run-left-classic') {
              const ids: ('bear' | 'raccoon')[] = ['bear', 'raccoon']
              for (const [row, id] of ids.entries())
                for (let col = 0; col < 3; col++) {
                  const name = `${id}-run${col}-left`
                  const frame = spriteCell(
                    map,
                    url,
                    name,
                    col * 362,
                    row * 362,
                    (col + 1) * 362,
                    (row + 1) * 362,
                  )
                  frame.bounds.center = 0.5
                  frame.bounds.v = 1 - 344 / 362
                  frame.bounds.visibleHeight = 324 / 362
                  loaded.set(name, frame)
                }
              map.dispose()
            } else if (key === 'affection' || key === 'embrace') {
              const pair = key === 'embrace'
              const columns = pair ? 3 : 4
              const rows = pair ? [0, 410, 816, 1254] : [0, 314, 625, 939, 1254]
              const feet = pair
                ? [213, 621, 1024, 215, 621, 1036, 215, 612, 1044]
                : [170, 480, 794, 1100, 156, 480, 786, 1096, 160, 487, 795, 1100, 171, 478, 793, 1104]
              const x = (n: number) => Math.round((map.image.width * n) / 1254)
              const y = (n: number) => Math.round((map.image.height * n) / 1254)
              for (const [i, pivot] of feet.entries()) {
                const row = Math.floor(i / columns),
                  col = i % columns
                const name = pair ? embraces[i] : dolls[col] + '-' + gestures[row]
                const left = x((col * 1254) / columns),
                  right = x(((col + 1) * 1254) / columns)
                const frame = spriteCell(map, url, name, left, y(rows[row]), right, y(rows[row + 1]))
                frame.bounds.center = (x(pivot) - left) / (right - left)
                loaded.set(name, frame)
              }
              map.dispose()
            } else if (key === 'dining' || cozy) {
              // Measured row boundaries and torso anchors ignore ears, tails and utensils.
              const ids = cozy ? ['rabbit', 'cat'] : ['bear', 'raccoon']
              const actions = cozy ? ['sofa', 'pillow', 'meal', 'bite'] : ['meal', 'bite']
              const edges = cozy ? [0, 0.275, 0.48, 0.747, 1] : [0, 0.5, 1]
              for (const [col, id] of ids.entries()) {
                for (const [row, action] of actions.entries()) {
                  const w = Math.floor(map.image.width / 2)
                  const top = Math.round(edges[row] * map.image.height)
                  const name = id + '-' + action
                  const frame = spriteCell(
                    map,
                    url,
                    name,
                    col * w,
                    top,
                    (col + 1) * w,
                    Math.round(edges[row + 1] * map.image.height),
                  )
                  // Pin the hips, independent of how far the spoon reaches.
                  frame.bounds.center = cozy ? (row < 2 ? 0.5 : col ? 0.465 : 0.51) : col ? 0.445 : 0.48
                  loaded.set(name, frame)
                }
              }
              map.dispose()
            } else loaded.set(key, prepare(map, url, 'paper'))
          } catch {
            map.dispose()
          }
        })
        .catch(() => {
          /* The standing cutout and procedural movement remain available. */
        })
      if (key === 'stroll' || key === 'raccoon-left' || key.endsWith('-walk0')) poseReady.set(key, loading.then(() => undefined))
    }
    return loaded.get(key)
  }
  function preload(group: string, cast: Species[] = ['bear', 'raccoon']) {
    if (group === 'talk') {
      get('dialogue')
      get('affection')
    }
    if (group === 'walk' || group === 'hold') {
      get('stroll')
      get('walk-front')
      get('walk-back')
      get('walk-right')
      get('walk-left')
      for (const id of cast) {
        get('walk-diag-' + id)
        get('handwalk-' + id)
      }
    }
    if (group === 'run') {
      get('run-front')
      get('run-back')
      get('run-right')
      get('run-left')
    }
    for (const id of cast) {
      const list: Record<string, string[]> = {
        walk: ['walk0', 'walk1', 'walk2', 'walk3'],
        run: ['run0', 'run1', 'run2'],
        sleep: ['sit', 'sleep', 'stretch'],
        wave: ['raise', 'wave', 'inward'],
        dance: ['dance', 'clap'],
        jump: ['jump', 'crouch', 'land'],
      }
      for (const key of list[group] ?? []) get(spriteKey(id, key))
    }
    if (['hug', 'hold', 'kiss'].includes(group)) get('affection')
    if (group === 'hug') {
      if (cast.includes('bear') && cast.includes('raccoon')) get('bear-raccoon')
      else get('embrace')
    }
    if (!cast.includes('bear') || !cast.includes('raccoon')) return
    if (group === 'talk') get('kiss0')
    if (['hug', 'kiss', 'hold', 'gift', 'talk'].includes(group))
      for (let j = 0; j < (group === 'talk' ? 1 : 4); j++) get(group + j)
  }
  return {
    get,
    preload,
    async actorSheet(id: Species) {
      preload('walk', [id])
      preload('run', [id])
      if (id !== 'bear' && id !== 'raccoon') return loadSheet(id)
      if (id === 'raccoon') get('raccoon-left')
      const [sheet] = await Promise.all([
        loadSheet(id), poseReady.get('stroll'), poseReady.get(id + '-walk0'), poseReady.get(id + '-left'),
      ])
      // Unified 2.2-head portraits and stroll.png already share matching heads & G-100 badge;
      // only run legacy dressStroll if non-unified legacy art is loaded.
      const profile = loaded.get(id + '-walk0')
      const unified = profile?.map?.image?.width === 362 && profile?.map?.image?.height === 362
      const front = loaded.get(id + '-stroll-front')
      const side = loaded.get(id + '-stroll-side')
      if (!unified && !closed && !dressed.has(id) && front && side && profile && sheet.kind === 'paper') {
        dressStroll(front, id, sheet, profile, false)
        dressStroll(side, id, sheet, profile, true)
        loaded.set(id + '-held-left', leftCostume(id, 'held', side, sheet, loaded.get(id + '-left')))
        dressed.add(id)
      }
      return sheet
    },
    profileLayers(id: 'bear' | 'raccoon', frame: Sheet, sheet: Sheet, facing: number) {
      const key = id + '-layers-' + facing
      if (!loaded.has(key)) loaded.set(key, walkingLayers(id, frame, sheet))
      return loaded.get(key)!
    },
    leftStep(id: 'bear' | 'raccoon', pose: string, source: Sheet, portrait: Sheet) {
      // Unified 362x362 side sprites will use dedicated left-facing artwork (no canvas smear-patching).
      if (source.map?.image?.width === 362 && source.map?.image?.height === 362) return source
      const key = id + '-' + pose + '-left'
      if (!loaded.has(key)) loaded.set(key, leftCostume(id, pose, source, portrait, loaded.get(id + '-left')))
      return loaded.get(key)!
    },
    walkFrame(id: Species, view: 'front' | 'back', step: number, running = false) {
      const kind = running ? 'run' : 'walk'
      get(kind + '-' + view)
      return (
        loaded.get(`${id}-${view}-${kind}${step & 1}`) ??
        (running ? loaded.get(`${id}-${view}-walk${step & 1}`) : undefined)
      )
    },
    sideWalkFrame(id: Species, dir: 'left' | 'right', step: number, running = false) {
      const kind = running ? 'run' : 'walk'
      get(`${kind}-${dir}`)
      return loaded.get(`${id}-${kind}${step & 1}-${dir}`) ?? (running ? loaded.get(`${id}-walk${step & 1}-${dir}`) : undefined)
    },
    diag8(id: Species, dir: 'dr' | 'dl' | 'ur' | 'ul', step: number) {
      get('walk-diag-' + id)
      return loaded.get(`${id}-diag-${dir}${step & 1}`)
    },
    handWalkFrame(id: Species, dir: View, leftPartner: boolean, step: number) {
      get('handwalk-' + id)
      const slot = dir === 'front' ? (leftPartner ? 'frontL' : 'frontR') : dir
      return loaded.get(`${id}-hw-${slot}${step & 1}`)
    },
    leftRunClassic(id: 'bear' | 'raccoon', step: number) {
      get('run-left-classic')
      return loaded.get(`${id}-run${step}-left`)
    },
    contact: (key: string) => loaded.get(key) ?? (key === 'bear-raccoon' ? get('bear-raccoon') : undefined),
    furniture: (id: Species, action: 'sofa' | 'pillow' | 'meal' | 'bite') => loaded.get(id + '-' + action),
    dispose() {
      closed = true
      for (const sheet of loaded.values()) sheet.map.dispose()
      loaded.clear()
    },
  }
}

export function storyBook() {
  return texture(256, (c) => {
    function shape(path: string, fill: string, line: string, weight: number) {
      const p = new Path2D(path)
      c.fillStyle = fill
      c.fill(p)
      c.strokeStyle = line
      c.lineWidth = weight
      c.stroke(p)
    }
    shape(
      'M100 66 Q56 45 9 54 L15 146 Q63 142 100 163 Q137 142 185 146 L191 54 Q144 45 100 66Z',
      '#f7b974',
      '#733e40',
      7,
    )
    shape(
      'M100 61 Q64 39 16 41 L20 133 Q68 131 100 150 Q132 131 180 133 L184 41 Q136 39 100 61Z',
      '#fff3d5',
      '#80534a',
      4,
    )
    shape(
      'M100 76 Q56 55 8 64 L14 142 Q63 139 100 159 Q137 139 186 142 L192 64 Q144 55 100 76Z',
      '#508688',
      '#583841',
      5,
    )
    shape('M100 77 V155', 'transparent', '#efd19f', 6)
    shape('M145 99 C129 80 111 108 145 123 C179 108 161 80 145 99Z', '#ffb2a7', '#ffedcc', 3)
    shape('M31 81 L76 87 M31 91 L66 96', 'transparent', '#ffe5ae', 4)
    shape('M61 55 L61 81 L69 76 L76 85 L76 58Z', '#eb7c71', '#a44a42', 2)
  })
}

export interface PaperMotion {
  travel?: TravelStep
  dt: number
  time: number
  moving: boolean
  heading: number // horizontal speed in tiles/sec, zero for automatic alignment
  manual?: boolean
  depth?: number
  speed?: number // distance over ground, in tiles per second
  admire?: boolean
  straight?: boolean
  focus: boolean
  jump: number
  scale: number
  greeting: number
  running?: boolean
  inward?: boolean
  pose?: string
  sofa?: boolean
  dining?: 'meal' | 'bite'
  lean?: number
  extraLift?: number
  joint?: Sheet
  gesture?: Gesture
  embraceSide?: 'hugLeft' | 'hugRight'
  mirrorEmbrace?: boolean
  jointLean?: number
  jointScale?: number
  handStep?: HandStep
  talk?: GazePose
  dialogue?: Expression
  delivery?: Delivery
  partnerTalk?: GazePose
  rightInPair?: boolean
  mood?: Mood
  partnerX?: number
  reduced?: boolean
}

// Standing and sofa eyes in silhouette-height units, relative to the alpha bounds.
const gaze = {
  bear: [
    [-0.097, 0.103, 0.692, 0.063],
    [-0.1, 0.105, 0.68, 0.076],
  ],
  raccoon: [
    [-0.064, 0.14, 0.663, 0.074],
    [-0.122, 0.09, 0.62, 0.079],
  ],
  rabbit: [
    [-0.115, 0.122, 0.698, 0.057],
    [-0.107, 0.114, 0.6, 0.056],
  ],
  cat: [
    [-0.11, 0.12, 0.658, 0.055],
    [-0.118, 0.118, 0.64, 0.064],
  ],
}
// Both rear diagonals use mirrored 362 px cells. Blend the arm displacement
// already drawn into each contact pose towards a common passing position.
function rearWalkArms(raccoon: boolean) {
  const geometry = new T.PlaneGeometry(1, 1, 36, 48)
  const { position, uv } = geometry.attributes
  const weights = new Float32Array(uv.count)
  const { smoothstep } = T.MathUtils
  for (let i = 0; i < uv.count; i++) {
    const x = Math.abs(uv.getX(i) - 0.5) * 362
    const y = (1 - uv.getY(i)) * 362
    weights[i] = smoothstep(x, 52, 79) * smoothstep(y, 183, 224) * (1 - smoothstep(y, 251, 278))
  }
  return {
    geometry,
    pose(stride: number, facing: number) {
      const contact = stride < 1 ? 1 : -1
      const swing = Math.sin(stride * Math.PI)
      for (let i = 0; i < uv.count; i++) {
        const x = uv.getX(i) - 0.5
        const near = x * facing > 0
        // Keep the striped tail planted behind the far paw.
        const tail = raccoon && !near ? T.MathUtils.smoothstep(uv.getY(i), 0.32, 0.39) : 1
        const weight = weights[i] * tail / 362
        const dx = facing * (4 * contact - 6 * swing)
        const dy = (near ? (raccoon ? 5 : 7) : -4) * (contact - swing)
        position.setXY(i, x + weight * dx, uv.getY(i) + weight * (dy - 4))
      }
      position.needsUpdate = true
      return geometry
    },
  }
}

export function createPaper(
  sheet: Sheet,
  height: number,
  camera: T.OrthographicCamera,
  bookMap: T.Texture,
  id?: Profile['species'],
  library?: ReturnType<typeof poseLibrary>,
) {
  const { u, v, aspect, visibleHeight, visibleWidth } = sheet.bounds
  const width = (height * aspect) / visibleHeight
  const root = new T.Group()
  const normal = new T.Vector3()
  camera.getWorldDirection(normal)
  root.rotation.y = Math.atan2(-normal.x, -normal.z)
  // A vertical billboard foreshortens in an elevated view. Undo just that projection, preserving the art.
  const vertical = 1 / Math.hypot(normal.x, normal.z)
  function setSize(scale: number) {
    root.scale.set(scale, vertical * scale, scale)
  }
  setSize(1)
  const cutout = new T.Group()
  root.add(cutout)
  const mesh = new T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>(
    new T.PlaneGeometry(width, height / visibleHeight).translate(
      width * (0.5 - u),
      (height * (0.5 - v)) / visibleHeight,
      0,
    ),
    new T.MeshBasicMaterial({
      map: sheet.map,
      toneMapped: false,
      fog: false,
      transparent: true,
      alphaTest: 0.5,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  )
  mesh.material.forceSinglePass = true
  // The blanket and paving stones rise up to .043 above the ground. Bias only
  // orthographic depth toward the camera so they don't clip the painted toes.

  const bounds = { value: new T.Vector4() }
  const eyes = { value: new T.Vector4() }
  const eyes2 = { value: new T.Vector4() }
  const blink = { value: 0 }
  const blink2 = { value: 0 }
  const eyeLook = { value: 0 }
  const eyeLook2 = { value: 0 }
  const secondEyeY = { value: new T.Vector2() }
  const lips = { value: new T.Vector4() }
  const accents = { value: new T.Vector4() }
  const smile = { value: new T.Vector3() }
  const layers = { value: 0 }
  const rear = { value: 0 }
  const maskedEyes = { value: 0 }
  const life = characterLife(id ?? 'bear')
  mesh.material.onBeforeCompile = (shader) => {
    shader.uniforms.accents = accents
    shader.uniforms.smile = smile
    shader.uniforms.layers = layers
    shader.uniforms.rear = rear
    shader.uniforms.maskedEyes = maskedEyes
    shader.uniforms.lips = lips
    Object.assign(shader.uniforms, { artBounds: bounds, eyes, eyes2, secondEyeY, blink, blink2, look: eyeLook, look2: eyeLook2 })
    shader.fragmentShader =
      `
      uniform float blink,blink2,look,look2;
      uniform vec4 artBounds,eyes,eyes2,lips;
      uniform vec4 accents;
      uniform vec3 smile;
      uniform float maskedEyes, rear, layers;
      varying float ankleTile;
      uniform vec2 secondEyeY;
      vec2 eyeShift(vec2 local, vec4 box, float rightY, float glance, float closeAmount) {
        if(closeAmount<=0.0 && abs(glance)<=0.001) return vec2(0.0);
        bool rightEye = local.x > (box.x+box.y)*0.5;
        vec2 delta = local - (rightEye ? vec2(box.y,rightY) : box.xz);
        float r = length(delta/vec2(box.w,0.086));
        float iris = 1.0-smoothstep(0.45,0.88,r);
        float lid = delta.y-1.5*delta.x*delta.x;
        float inside = 1.0-smoothstep(0.72,1.0,r);
        return vec2(-iris*glance*0.014*(1.0-closeAmount),
                    inside*closeAmount*clamp(lid*7.0,-.064,.064));
      }
      ` +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      vec2 local=(vMapUv-artBounds.xy)/artBounds.zw;
      vec2 shift = eyeShift(local,eyes,secondEyeY.x,look,blink)
                 + eyeShift(local,eyes2,secondEyeY.y,look2,blink2);
      // Pin the ear bases and tail root. The outline moves with the painted fur.
      float tips=smoothstep(0.77,1.0,local.y)*smoothstep(0.01,0.17,abs(local.x));
      shift.x+=accents.x*tips;
      shift.y+=accents.x*tips*sign(local.x)*0.38;
      float tailMask=1.0-smoothstep(0.25,1.0,length((local-accents.zw)/vec2(0.145,0.17)));
      shift.y+=accents.y*tailMask;
      vec2 corner=local-smile.xy;
      float cheek=1.0-smoothstep(0.2,1.0,length(vec2(abs(corner.x)-0.046,corner.y)/vec2(0.044,0.038)));
      shift.y-=smile.z*cheek*0.009;
      vec2 lip = local - lips.xy;
      if (lips.w > 0.0) {
        // Flex the painted open mouth, leaving the nose and jaw outline untouched.
        float mask = 1.0-smoothstep(0.48,1.0,length(lip/vec2(lips.w,0.058)));
        shift.y += mask * lip.y * lips.z;
      }
      vec2 sampleUV=vMapUv+artBounds.zw*shift;
      if (layers > 0.5) sampleUV.x = (sampleUV.x + ankleTile) * 0.5;
      diffuseColor*=texture2D(map,sampleUV);
      // Soften the coarser back illustration without softening the silhouette.
      if (rear > 0.0) {
        vec4 soft = texture2D(map, sampleUV, 0.95);
        float head = smoothstep(0.47,0.52,local.y);
        float seam = head * (1.0-smoothstep(0.008,0.032,abs(local.x)));
        vec2 offset = vec2(0.031,0.0);
        vec4 fur = 0.5*(texture2D(map,sampleUV-offset,1.4)+texture2D(map,sampleUV+offset,1.4));
        vec3 smoothFur = mix(soft.rgb,fur.rgb,seam*smoothstep(0.96,1.0,fur.a));
        diffuseColor.rgb = mix(diffuseColor.rgb,smoothFur,smoothstep(0.96,1.0,soft.a)*0.68);
        diffuseColor.rgb *= mix(vec3(1.0),rear < 1.5 ? vec3(1.02,0.95,0.89) : vec3(1.04,0.97,0.98),head);
      }
      // The raccoon's dark eye patches border cream fur. Sampling above the
      // eyelid alone pulls a white stripe across the mask on a full blink.
      if (maskedEyes > 0.0 && blink > 0.12) {
        vec2 d = local - vec2(local.x < (eyes.x+eyes.y)*0.5 ? eyes.x : eyes.y, eyes.z);
        float furMask = 1.0-smoothstep(0.7,1.1,length(d/vec2(0.078,0.068)));
        float lid = 1.0-smoothstep(0.003,0.009,abs(d.y-3.2*d.x*d.x+0.008));
        lid *= 1.0-smoothstep(0.032,0.048,abs(d.x));
        vec3 fur = mix(vec3(0.175,0.085,0.085),vec3(0.045,0.016,0.02),lid);
        diffuseColor.rgb = mix(diffuseColor.rgb,fur,furMask*smoothstep(0.12,0.85,blink));
      }
      if (lips.w == 0.0 && lips.z > 0.01) {
        lip.y += 0.013*lips.z;
        float radius = length(lip/vec2(0.022+0.009*lips.z,0.019*lips.z));
        vec3 colour = mix(vec3(0.15,0.035,0.026),vec3(0.77,0.21,0.17),
                          smoothstep(0.0,0.012,-lip.y)*(1.0-smoothstep(0.65,1.0,radius)));
        diffuseColor.rgb = mix(diffuseColor.rgb,colour,lips.z*(1.0-smoothstep(0.76,1.05,radius)));
      }
    `,
      )

    // strideRig always writes the two ankle quads first.
    shader.vertexShader = 'varying float ankleTile;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n ankleTile = gl_VertexID < 8 ? 1.0 : 0.0;',
    ).replace(
      '#include <project_vertex>',
      '#include <project_vertex>\n gl_Position.z += .09 * projectionMatrix[2][2];',
    )
  }
  const book = new T.Mesh(
    new T.PlaneGeometry(0.92, 0.92),
    new T.MeshBasicMaterial({
      map: bookMap,
      transparent: true,
      depthWrite: false,
      alphaTest: 0.35,
      toneMapped: false,
      fog: false,
    }),
  )
  book.position.set(0, height * 0.285, 0.025)
  book.visible = false
  cutout.add(mesh, book)
  const sockets = createSockets(cutout)
  const original = mesh.geometry
  let rearArms: ReturnType<typeof rearWalkArms> | undefined
  let feet: ReturnType<typeof strideRig> | undefined
  let feetView: View | 'portrait' | 'profile' | undefined
  const travelRig = travelFeet()
  const upper = upperMotion()
  let previousView: View | undefined
  let soloPause = 0
  let lastSide = 0,
    turnThroughFront = 0
  const plane = new T.PlaneGeometry(1, 1, 1, 20).translate(0, 0.5, 0)
  const { position, uv } = plane.attributes
  const jointPlane = new T.PlaneGeometry(1, 1, 6, 20).translate(0, 0.5, 0)
  const { position: jointPosition, uv: jointUv } = jointPlane.attributes
  let headLead = 0
  let talkLook = 0,
    talkHead = 0,
    talkNod = 0,
    partnerLook = 0,
    partnerHead = 0,
    partnerNod = 0
  let bent = false
  let jointBent = false
  let cadence = 2.55
  let bodyLean = 0
  let stride = 0,
    walk = 0,
    read = 0,
    reverseTime = 0,
    reverseDistance = 0,
    plant = 0,
    direction = 1
  function update(m: PaperMotion) {
    const { time, dt, focus, greeting } = m
    const moving = m.moving && !focus
    // Keep the last deliberate direction through pauses and non-travel poses.
    const walking = moving && !m.pose && !m.joint && !m.jump && greeting < 0
    // Let the head anticipate a turn while the feet finish the previous step.
    const look = walking && Math.abs(m.heading) > 0.18 ? Math.sign(m.heading) : 0
    const target = look * (look === direction ? (m.running ? 0.026 : 0.012) : 0.046)
    headLead = m.talk || m.joint || m.pose || focus ? 0 : T.MathUtils.damp(headLead, target, 22, dt)
    if (Math.abs(headLead) < 0.0001) headLead = 0
    plant = walking ? Math.max(0, plant - dt) : 0
    if (walking && m.heading * direction < -0.18) {
      // A lone slow frame or a few pixels of tracking drift cannot start a turn.
      const minTime = m.manual ? 0.032 : 0.065
      const minDist = m.manual ? 0.025 : 0.05
      reverseTime += Math.min(dt, 0.05)
      reverseDistance += Math.abs(m.heading) * dt
      if (reverseTime >= minTime && reverseDistance >= minDist) {
        direction *= -1
        plant = m.manual ? 0 : m.reduced ? 0.1 : 0.13
        reverseTime = reverseDistance = 0
      }
    } else {
      reverseTime = reverseDistance = 0
    }
    // Mirror both partners and their accessories together for reversed hug pairs.
    let facing = m.joint ? (m.mirrorEmbrace ? -1 : 1) : m.inward === undefined ? direction : m.inward ? -1 : 1
    const weight = plant > 0 ? Math.min(1, plant / 0.13) : Math.min(1, reverseTime / 0.065)
    const standingStep = plant >= 0.04 || (reverseTime > 0 && walk < 0.65) || (walking && m.straight)
    // A seated or conversational pose should never inherit a residual footfall.
    const locomotion = !m.pose && !m.joint && !m.talk && !focus && !m.jump && greeting < 0
    walk = locomotion ? T.MathUtils.damp(walk, walking ? 1 : 0, walking ? 18 : 20, dt) : 0
    const velocity = Math.hypot(m.heading, m.depth ?? 0)
    const lateral = walking ? m.heading / Math.max(0.1, velocity) : 0
    bodyLean = locomotion && !m.reduced && m.depth !== undefined && !m.handStep
      ? T.MathUtils.damp(bodyLean, -lateral * (m.running ? 0.052 : 0.026), 13, dt) : 0
    read += ((focus ? 1 : 0) - read) * (1 - Math.exp(-dt * 9))
    const speed = m.speed ?? (m.depth === undefined ? undefined : velocity)
    const naturalCadence = speed === undefined
      ? (m.running ? 4.25 : 2.55)
      : T.MathUtils.clamp(speed / (m.running ? 0.96 : 0.78), 0.92, m.running ? 4.25 : 3.05)
    cadence = T.MathUtils.damp(cadence, naturalCadence, 10, dt)
    if (walking) stride = (stride + dt * cadence) % 2
    const step = stride % 1
    const bounce = walk < 0.001 ? 0 : Math.sin(step * Math.PI) ** 2 * walk * (1 - weight)
    const spring = greeting < 0 ? 0 : T.MathUtils.clamp((greeting - 0.1) / 0.49, 0, 1)
    const hop = 4 * spring * (1 - spring)
    const crouch = greeting < 0 ? 0 : Math.sin(Math.PI * T.MathUtils.clamp(greeting / 0.11, 0, 1))
    const settle = greeting < 0 ? 0 : Math.sin(Math.PI * T.MathUtils.clamp((greeting - 0.59) / 0.17, 0, 1))
    const jumping = hop > 0 || m.jump > 0
    const action = focus
      ? 'read'
      : jumping
        ? 'jump'
        : crouch > 0.15
          ? 'crouch'
          : settle > 0.12
            ? 'land'
            : m.pose ||
              (greeting > 0.76 && greeting < 1.45 && !moving && id === 'bear'
                ? 'wave'
                : greeting > 0.76 && greeting < 1.45 && !moving && id === 'raccoon'
                  ? 'heart'
                  : moving
                    ? m.running
                      ? 'run'
                      : 'walk'
                    : 'idle')
    const pose =
      action === 'walk'
        ? 'walk' + (isNewAnimal(id) ? Math.floor(stride) : Math.floor(((stride + 0.25) % 2) * 2))
        : action === 'run'
          ? 'run' +
            (isNewAnimal(id) ? Math.floor(stride) : step < 0.28 || step > 0.88 ? 0 : stride < 1 ? 1 : 2)
          : action
    const key = id ? spriteKey(id, pose) : ''
    const sofa = id && m.sofa && pose === 'sit' ? library?.furniture(id, 'sofa') : undefined
    const dining = id && m.dining ? library?.furniture(id, m.dining) : undefined
    const seatPose = sofa || dining ? (sofa ? 'sofa' : 'dining') : undefined
    // Pass through the standing illustration at full width while changing feet.
    const gesture = id && m.gesture ? library?.contact(id + '-' + m.gesture) : undefined
    const stepPose = m.handStep
    // Joined steps use the same head on a separate wrist rig.
    const classic = (id === 'bear' || id === 'raccoon') && sheet.kind === 'paper'
    // Dedicated frame-based solo walk (front/back walk sheets + hand-drawn side walk cycle).
    const soloWalk = !!library?.walkFrame && !stepPose && walking && !m.admire
    let walkDir: View | undefined
    let walkSprite: Sheet | undefined
    let rearFacing = 0
    let walkFacing = 1
    let view: View | undefined
    if (stepPose) {
      soloPause = 0
      const hwView =
        stepPose.heading || stepPose.depth ? walkView(stepPose.heading, stepPose.depth, previousView) : 'side'
      const leftPartner = !m.inward
      const hwStep = stepPose.walking ? Math.floor(((stepPose.phase / Math.PI) % 2) + 2) & 1 : 0
      const hwSprite = id ? library?.handWalkFrame?.(id, hwView, leftPartner, hwStep) : undefined
      if (hwSprite) {
        walkSprite = hwSprite
        walkDir = hwView
        walkFacing =
          hwView === 'front'
            ? 1
            : hwView === 'back'
              ? leftPartner
                ? 1
                : -1
              : stepPose.heading
                ? Math.sign(stepPose.heading)
                : facing
      } else {
        view = hwView
      }
    } else if (m.admire) {
      view = 'back'
      soloPause = 0
    } else if (soloWalk) {
      const ax = Math.abs(m.heading)
      const az = Math.abs(m.depth ?? 0)
      const isDiag =
        m.depth !== undefined && !m.running && ax > 0.16 && az > 0.16 && ax > az * 0.4 && az > ax * 0.4
      if (isDiag && id) {
        const dKey = (((m.depth ?? 0) >= 0 ? 'd' : 'u') + (m.heading >= 0 ? 'r' : 'l')) as
          | 'dr'
          | 'dl'
          | 'ur'
          | 'ul'
        walkSprite = library.diag8?.(id, dKey, Math.floor(stride))
        if (walkSprite) {
          walkDir = (m.depth ?? 0) >= 0 ? 'front' : 'back'
          if (walkDir === 'back' && classic && !m.reduced) rearFacing = dKey === 'ul' ? -1 : 1
          walkFacing = 1
        }
      }
      if (!walkSprite) {
        const tinyMotion = Math.abs(m.heading) < 0.08 && Math.abs(m.depth ?? 0) < 0.08
        walkDir =
          tinyMotion && previousView
            ? previousView
            : m.depth !== undefined
              ? walkView(m.heading, m.depth ?? 0, previousView)
              : 'side'
        if (walkDir === 'front' || walkDir === 'back') {
          walkSprite = id ? library.walkFrame(id, walkDir, Math.floor(stride), !!m.running) : undefined
          walkFacing = 1
          // Fallback to stroll only while the dedicated walk sheet is still loading.
          if (!walkSprite) view = walkDir
        } else if (walkDir === 'side' && id) {
          walkSprite = library.sideWalkFrame?.(id, facing < 0 ? 'left' : 'right', Math.floor(stride), !!m.running)
          walkFacing = 1
        }
      }
      soloPause = walkDir === 'back' && !m.manual ? 0.32 : 0
    } else if (walking && m.depth !== undefined) {
      const travel = walkView(m.heading, m.depth ?? 0, previousView)
      view = travel === 'side' && (m.running || (classic && !m.travel)) ? undefined : travel
      soloPause = view ? 0.32 : 0
    } else if (!m.talk && soloPause > 0 && action === 'idle') {
      // A short key repeat or a network pause shouldn't turn a back toward the camera.
      soloPause -= dt
      if (library?.walkFrame && id && previousView === 'back') {
        walkSprite = library.walkFrame(id, 'back', Math.floor(stride), false)
        walkDir = 'back'
        walkFacing = 1
        if (!walkSprite) view = previousView
      } else {
        view = previousView
      }
    } else soloPause = 0
    previousView = walkDir ?? view ?? (walking ? 'side' : undefined)
    if (!stepPose && view === 'side' && plant > 0) view = 'front'
    // A change of lead passes through a front-facing step instead of a hard mirror.
    const nextSide = view === 'side' && stepPose ? Math.sign(stepPose.heading) || facing : 0
    if (lastSide && nextSide && lastSide !== nextSide) turnThroughFront = 0.11
    lastSide = nextSide
    if (nextSide && turnThroughFront > 0) view = 'front'
    turnThroughFront = nextSide ? Math.max(0, turnThroughFront - dt) : 0
    // The custom ankle cuts are calibrated to these two portrait aspect ratios.
    const originalArt = classic && !stepPose && Math.abs(aspect - (id === 'bear' ? 576 : 640) / 768) < 0.001
    const portrait = originalArt && view === 'front'
    const profile = originalArt && view === 'side' ? library?.get(id + '-walk0') : undefined
    let stroll = portrait ? sheet : profile ?? (view && id ? library?.contact(id + '-stroll-' + view) : undefined)
    const lead = stepPose ? (stepPose.walking ? stepPose.heading : 0) : lateral
    const torso = upper(dt, lead, !stroll || !!m.reduced)
    if (walkSprite) facing = walkFacing
    else if (stroll) facing = view === 'side' ? (stepPose?.heading ? Math.sign(stepPose.heading) : facing) : 1
    if (stepPose && view === 'side' && classic && facing < 0 && library?.leftStep)
      stroll = library.contact(id + '-held-left') ?? stroll
    const jointName = m.joint ? m.joint.src.split('/').pop()?.split('.')[0] : undefined
    const jointTalk = !!m.talk && (jointName === 'talk0' || jointName === 'kiss0')
    const allowTalk = !stroll && !focus && !jumping && !moving && !m.pose && (!m.joint || jointTalk)
    const activeTalk = allowTalk ? m.talk : undefined
    const activePartner = allowTalk && jointTalk ? m.partnerTalk : undefined
    // Never carry a nod into a new pose, including kiss0 reused outside dialogue.
    function follow(current: number, target?: number) {
      if (target === undefined) return 0
      return m.reduced ? target : T.MathUtils.damp(current, target, 14, dt)
    }
    function listen(current: number, state?: GazePose) {
      return !m.reduced && state?.role === 'listen' ? T.MathUtils.damp(current, state.nod, 18, dt) : 0
    }
    talkLook = follow(talkLook, activeTalk?.look)
    talkHead = follow(talkHead, activeTalk?.headTurn)
    talkNod = listen(talkNod, activeTalk)
    partnerLook = follow(partnerLook, activePartner?.look)
    partnerHead = follow(partnerHead, activePartner?.headTurn)
    partnerNod = listen(partnerNod, activePartner)
    const dialogue = activeTalk && !m.joint && id && m.dialogue
      ? library?.contact(id + '-dialogue-' + m.dialogue)
      : undefined
    let frame =
      dialogue ??
      walkSprite ??
      stroll ??
      m.joint ??
      gesture ??
      dining ??
      sofa ??
      (pose !== 'idle' && !standingStep && id && sheet.kind === 'paper' ? library?.get(key) : undefined)
    if (id === 'cat' && !frame && action === 'idle' && sheet.map.image) facing = 1
    if (classic && facing < 0 && !stepPose && !m.joint && !gesture && !dialogue && !sofa && !dining) {
      if (frame && (profile || (!stroll && (action === 'walk' || action === 'run'))))
        frame = library?.leftStep?.(id, profile ? 'walk0' : pose, frame, sheet) ?? frame
      // An idle/turn portrait has no travel direction. Keep its original handedness.
      if (!frame && (action === 'idle' || walking) && sheet.map.image) facing = 1
    }
    layers.value = 0
    if (profile && frame && classic && library?.profileLayers) {
      frame = library.profileLayers(id, frame, sheet, facing)
      layers.value = 1
    }
    let artHeight = height
    let stepLift = 0
    let center = 0
    if (frame) {
      // Moving legs alternate at ground contact. Use the torso instead of anchoring to the lifted foot.
      const b = frame.bounds
      // Head landmarks use a 70-unit sleeping sheet and 100 units upright.
      // Keep the head at its standing size even when the legs fold underneath.
      const landmark = id && !m.joint ? headFor(id, key.slice(id.length + 1)) : undefined
      const ratio = walking || dialogue ? 1 : (landmark?.[5] ?? 1)
      artHeight = m.embraceSide
        ? figureHeights.bear * 1.07
        : (stroll && stepPose) || gesture
          ? figureHeights.bear
          : stroll
            ? height
            : sofa || dining
              ? figureHeights.bear / 1.08
              : height *
                (action === 'sleep' && !m.joint
                  ? Math.min(0.74, 0.7 / ratio)
                  : 1 / T.MathUtils.clamp(ratio, 0.98, 1.16))
      const h = artHeight / b.visibleHeight
      const w = h * b.aspect
      const unifiedCell = frame.map?.image?.width === 362 && frame.map?.image?.height === 362
      const offset =
        dialogue || walkSprite || unifiedCell || stroll || gesture || m.embraceSide || dining || action === 'sleep'
          ? 0
          : soloWalk && walkDir === 'side' && landmark?.[6] !== undefined
            ? (landmark[6] / 100) * (artHeight / w)
            : id === 'raccoon' && (action === 'walk' || action === 'run')
              ? action === 'run'
                ? 0.105
                : 0.078
              : m.joint
                ? -0.025
                : id === 'raccoon'
                  ? -0.05
                  : 0
      center = -offset * w
      mesh.geometry = plane
      if (rearFacing && frame === walkSprite) {
        rearArms ??= rearWalkArms(id === 'raccoon')
        mesh.geometry = rearArms.pose(stride, rearFacing)
      }
      if (id && view && stroll) {
        const rigKey = portrait ? 'portrait' : profile ? 'profile' : view
        if (!feet || feetView !== rigKey) {
          feet?.geometry.dispose()
          feetView = rigKey
          feet = strideRig(id, view, portrait || !!profile)
        }
        stepLift =
          feet.advance(
            stepPose ?? { phase: stride * Math.PI, heading: view === 'side' ? lateral : 0, depth: m.depth ?? 0, walking },
            dt,
            facing,
            torso,
            stepPose ? (m.inward ? -1 : 1) * facing : 0,
            !!m.reduced,
            m.travel ? travelRig.footBeat(feet.geometry, m.travel) : undefined,
            classic && !!m.running,
          ) * h
        mesh.geometry = feet.geometry
      }
      mesh.material.map = frame.map
      mesh.scale.set(facing * w, h, 1)
      mesh.position.set((0.5 - b.center - offset) * w * facing, -b.v * h, 0)

    } else if (id && (headLead || talkHead || talkNod || (action === 'idle' && m.partnerX !== undefined))) {
      mesh.geometry = plane
      mesh.material.map = sheet.map
      mesh.scale.set(facing * width, height / visibleHeight, 1)
      mesh.position.set((0.5 - u) * width * facing, (-v * height) / visibleHeight, 0)
    } else {
      mesh.geometry = original
      mesh.material.map = sheet.map
      mesh.scale.set(facing, 1, 1)
      mesh.position.set(0, 0, 0)
    }
    const visible = (frame ?? sheet).bounds
    bounds.value.set(visible.center, visible.v, visible.visibleHeight / visible.aspect, visible.visibleHeight)
    // Eye positions measured against the opaque bounds on the full face illustrations.
    const marks = dialogue && id && m.dialogue ? dialogueMarks(id, m.dialogue) : undefined
    const delivery = marks && !m.reduced ? m.delivery : undefined
    lips.value.set(0, 0, 0, 0)
    if (marks && delivery && activeTalk?.role === 'speak') {
      const width = m.dialogue === 'laugh' ? 0.083 : m.dialogue === 'surprise' ? 0.043 : 0
      lips.value.set(marks.mouthX, marks.mouthY, width ? 0.48 - 0.7 * delivery.mouth : delivery.mouth, width)
    }
    const idleFace = !frame && action === 'idle' && !m.joint && !m.talk && !m.pose
    const living = !!id && sheet.kind === 'paper' && (idleFace || !!stroll || !!sofa)
    const phase = stepPose?.phase ?? stride*Math.PI
    const beat = stroll && (stepPose ? stepPose.walking : walking) ? Math.sin(phase) : 0
    const reaction = life(time,dt,m.mood ?? 'peaceful',m.partnerX,idleFace,beat,!living || !!m.reduced)
    rear.value = classic && stroll && view === 'back' ? (id === 'bear' ? 1 : 2) : 0
    maskedEyes.value = living && id === 'raccoon' && (idleFace || view === 'front') ? 1 : 0
    accents.value.set(0,0,0,0)
    smile.value.set(0,0,0)
    if (living && id && !sofa) {
      accents.value.x = reaction.ear
      if (view === 'back' && (id === 'bear' || id === 'rabbit'))
        accents.value.set(reaction.ear,reaction.tail*0.35,0,0.26)
      else if (id==='raccoon' || id==='cat') {
        const side = view === 'back' ? 1 : -1
        accents.value.set(reaction.ear,reaction.tail,side*(view==='back'?0.19:0.305),idleFace ? (id === 'raccoon' ? 0.18 : 0.15) : portrait ? 0.32 : 0.18)
      }
      if (idleFace) smile.value.set(mouths[id][0],mouths[id][1],reaction.smile)
    }
    const front = marks && m.dialogue !== 'laugh'
      ? marks.eyes
      : stepPose && view === 'side' && id === 'raccoon' && facing < 0 ? [0.009,0.19,0.628,0.065,0.646]
      : profile ? null
      : portrait && id ? gaze[id][0]
      : stroll && id && view && view !== 'back' ? walkEyes[view][id]
      : id && (sofa || (!frame && action === 'idle')) ? gaze[id][sofa ? 1 : 0] : null
    blink.value = 0
    blink2.value = 0
    eyeLook.value = 0
    eyeLook2.value = 0
    if (jointTalk && jointName) {
      const [leftEye, rightEye] = jointTalkEyes[jointName]
      eyes.value.fromArray(leftEye)
      eyes2.value.fromArray(rightEye)
      secondEyeY.value.set(leftEye[4], rightEye[4])
      blink.value = m.reduced ? 0 : (activeTalk?.blink ?? 0)
      eyeLook.value = talkLook * facing
      blink2.value = m.reduced ? 0 : (activePartner?.blink ?? 0)
      eyeLook2.value = partnerLook * facing
    } else if (front && id) {
      eyes.value.fromArray(front)
      secondEyeY.value.x = front[4] ?? front[2]
      blink.value = activeTalk
        ? m.reduced
          ? 0
          : activeTalk.blink
        : reaction.blink
      eyeLook.value = (activeTalk ? talkLook : reaction.look * (view==='side'?0.45:1)) * facing
    }
    const glance = idleFace && m.partnerX !== undefined ? reaction.look * 0.018 : 0
    const headOffset = id && !stroll && !soloWalk && !m.joint ? ((headLead + glance) * facing + talkHead) * artHeight : 0
    const nodOffset = id && !stroll && !soloWalk && !m.joint ? -talkNod * 0.024 * artHeight : 0
    const acting = delivery && (delivery.bow || delivery.lean || delivery.shoulder)
    if (bent || headOffset || nodOffset || acting) {
      const b = (frame ?? sheet).bounds
      // Move the crown and face together, tapering through the shoulders down to fixed soles.
      for (let j = 0; j < position.count; j++) {
        const y = (uv.getY(j) - b.v) / b.visibleHeight
        const x = (uv.getX(j) - b.center) * b.aspect / b.visibleHeight
        const delta = acting && id && delivery ? dialogueShift(x, y, fit[id].neck, delivery) : undefined
        const dx = T.MathUtils.smoothstep(y, 0.22, 0.58) * headOffset
        const dy = T.MathUtils.smoothstep(y, 0.34, 0.64) * nodOffset
        position.setXY(
          j,
          uv.getX(j) - 0.5 + (dx + (delta?.x ?? 0) * artHeight) / Math.abs(mesh.scale.x),
          uv.getY(j) + (dy + (delta?.y ?? 0) * artHeight) / Math.abs(mesh.scale.y),
        )
      }
      position.needsUpdate = true
      bent = !!(headOffset || nodOffset || acting)
    }
    const hasJointTalk = jointTalk && !!(talkHead || talkNod || partnerHead || partnerNod)
    if (hasJointTalk || jointBent) {
      if (hasJointTalk) mesh.geometry = jointPlane
      const b = (frame ?? sheet).bounds
      const sx = Math.abs(mesh.scale.x) || 1
      const sy = Math.abs(mesh.scale.y) || 1
      for (let j = 0; j < jointPosition.count; j++) {
        const ux = jointUv.getX(j)
        const uy = jointUv.getY(j)
        if (!hasJointTalk) {
          jointPosition.setXY(j, ux - 0.5, uy)
          continue
        }
        const y = (uy - b.v) / b.visibleHeight
        const sideHead = ux < 0.48 ? talkHead : ux > 0.52 ? partnerHead : 0
        const sideNod = ux < 0.48 ? talkNod : ux > 0.52 ? partnerNod : 0
        const dx = T.MathUtils.smoothstep(y, 0.28, 0.6) * sideHead * facing * artHeight
        const dy = T.MathUtils.smoothstep(y, 0.34, 0.64) * -sideNod * 0.024 * artHeight
        jointPosition.setXY(j, ux - 0.5 + dx / sx, uy + dy / sy)
      }
      jointPosition.needsUpdate = true
      jointBent = hasJointTalk
    }
    if (id) sockets.update(id, artHeight, Math.sign(mesh.scale.x), action, !!m.joint)
    const stretch =
      m.jointScale ?? m.scale + 0.035 * hop - 0.05 * crouch - 0.045 * settle + 0.015 * bounce - 0.012 * weight
    cutout.scale.set(1 - (stretch - 1) * 0.38, stretch + (idleFace ? reaction.height : 0), 1)
    cutout.rotation.z =
      m.jointLean ??
      (m.lean ?? 0) +
        bodyLean +
        (idleFace ? reaction.lean : 0) +
        (soloWalk && walkDir === 'side' ? (m.running ? 0.032 : 0.016) : m.running ? 0.061 : 0.038) *
          walk *
          Math.sin(stride * Math.PI) *
          (1 - weight) +
        0.019 * read * Math.sin(time * 2.1) +
        0.088 * hop * Math.cos(spring * Math.PI) +
        (id === 'cat' ? -0.14 : id === 'raccoon' ? 0.105 : 0) * hop
    book.visible = read > 0.45 && !(focus && frame) && !m.joint
    book.rotation.z = 0.035 * Math.sin(time * 2.1)
    const lift =
      stepLift +
      0.765 * m.jump +
      (stroll ? 0 : m.running ? 0.115 : soloWalk && walkDir === 'side' ? 0.038 : 0.049) * bounce +
      hop * (focus ? 0.18 : id === 'rabbit' ? 0.72 : id === 'cat' ? 0.27 : 0.52) +
      (m.extraLift ?? 0)
    root.position.y = lift
    let support
    if (m.travel && stroll && mesh.geometry === feet?.geometry && !jumping) {
      root.position.set(m.travel.x, lift, m.travel.z)
      support = travelRig.place(mesh, m.travel, dt)
    } else travelRig.reset()
    return {
      support,
      lift,
      motion: action,
      artHeight,
      art: {
        delivery,
        center,
        headOffset: jointTalk
          ? (m.rightInPair ? partnerHead : talkHead) * artHeight
          : headOffset * facing,
        nodOffset: jointTalk ? -(m.rightInPair ? partnerNod : talkNod) * 0.024 * artHeight : nodOffset,
        turnScale: facing,
        height: artHeight,
        pose: dialogue ? 'dialogue-' + m.dialogue : profile ? 'walk0' : portrait ? '' : stroll
          ? 'stroll-' + view
          : walkSprite && walkDir
            ? 'stroll-' + walkDir
            : !frame
            ? ''
            : (m.embraceSide ??
              (m.joint
                ? frame.src.split('/').pop()!.split('.')[0]
                : gesture
                  ? m.gesture!
                  : (seatPose ?? key.slice(key.indexOf('-') + 1)))),
      },
      frame: frame?.src ?? (sheet.kind === 'canvas' ? 'canvas' : sheet.src),
      stretch,
      expression: {
        look: activeTalk ? talkLook : eyeLook.value * facing,
        nod: talkNod,
        blink: blink.value,
        partnerLook,
        partnerNod,
        partnerBlink: blink2.value,
      },
    }
  }
  function dispose() {
    root.removeFromParent()
    original.dispose()
    rearArms?.geometry.dispose()
    feet?.geometry.dispose()
    plane.dispose()
    jointPlane.dispose()
    book.geometry.dispose()
    mesh.material.dispose()
    book.material.dispose()
  }
  return {
    root,
    setSize,

    mesh,
    book,
    slots: sockets.slots,
    cutout,
    update,
    dispose,
    width: width * visibleWidth,
    height,
  }
}

export function groundShadow(lift: number) {
  const air = T.MathUtils.clamp(lift / 0.765, 0, 1)
  return { radius: 0.84 - 0.21 * air, opacity: 0.64 - 0.43 * air }
}
