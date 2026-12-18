// Repack the original transparent poses for WebGL. No edits to the character library.
import { chromium } from 'playwright-core'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
const root = process.argv[2] ?? '../character/hybrid_character_lab_v01'
const { assets } = JSON.parse(await readFile(join(root, 'data/assets.json'), 'utf8'))
const target = 'public/characters/motion'
const files = {}
for (const [species, id] of [
  ['bear', 'G100'],
  ['raccoon', 'RAC001'],
]) {
  for (const [pose, source] of Object.entries({
    walk0: 'walk',
    walk1: 'walk__passing_R',
    walk2: 'walk__contact_L',
    walk3: 'walk__passing_L',
    run0: 'run',
    run1: 'run__flight_RL',
    run2: 'run__flight_LR',
    sleep: 'sleep',
    sit: 'sit_down',
    stretch: 'stretch',
    wave: 'wave',
    raise: 'wave__raise',
    inward: 'wave__inward',
    dance: 'dance',
    clap: 'clap',
    heart: 'make_heart',
    jump: 'jump',
    crouch: 'jump__crouch',
    land: 'jump__landing',
    gift: 'hold_gift',
    laugh: 'laugh',
    read: 'read',
  }))
    files[species + '-' + pose] = id + '__' + source + (source.includes('__') ? '' : '__representative')
}
for (const [key, action, steps] of [
  ['hug', 'affection_01', ['approach', 'open_arms', 'representative', 'release']],
  ['hold', 'affection_02', ['offer_hand', 'touch', 'representative', 'let_go']],
  ['kiss', 'affection_03', ['face_each_other', 'lean_in', 'representative', 'reaction']],
  ['gift', 'event_01', ['hold_gift', 'extend_gift', 'representative', 'joy']],
  ['talk', 'affection_07', ['representative']],
])
  steps.forEach((step, i) => (files[key + i] = action + '__' + step))
await mkdir(target, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage()
  let bytes = 0
  for (const [key, source] of Object.entries(files)) {
    const asset = assets.find((a) => a.source_id === source)
    if (!asset || !['review', 'partial'].includes(asset.status)) throw Error(source)
    const data = await readFile(join(root, asset.url))
    const webp = await page.evaluate(
      async ({ png, size }) => {
        const img = new Image()
        img.src = 'data:image/png;base64,' + png
        await img.decode()
        const scale = Math.min(1, size / Math.max(img.width, img.height))
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(img.width * scale)
        canvas.height = Math.round(img.height * scale)
        const ctx = canvas.getContext('2d')
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        return canvas.toDataURL('image/webp', 0.94).split(',')[1]
      },
      { png: data.toString('base64'), size: key.includes('-') ? 448 : 640 },
    )
    const buffer = Buffer.from(webp, 'base64')
    bytes += buffer.length
    await writeFile(join(target, key + '.webp'), buffer)
  }
  console.log(Object.keys(files).length, 'poses,', bytes, 'bytes')
} finally {
  await browser.close()
}
