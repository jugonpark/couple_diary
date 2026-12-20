import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'

const server = await createServer({
  server: { host: '127.0.0.1', port: 4498, open: false },
})
await server.listen()
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
try {
  await mkdir('.artifacts/mobile', { recursive: true })
  const page = await browser.newPage({
    viewport: { width: 1120, height: 800 },
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.text().includes('Shader Error')) errors.push(m.text())
  })
  await page.route('**/dialogue.html', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<body style="margin:0"></body>',
    }),
  )
  await page.goto(server.resolvedUrls.local[0] + 'dialogue.html')
  const count = await page.evaluate(async () => {
    const T = await import('/node_modules/three/build/three.module.js')
    const { createPaper, loadSheet, poseLibrary } = await import('/src/characters/paper.ts')
    const { createAccessories } = await import('/src/characters/accessories.ts')
    const { figureHeights } = await import('/src/characters/cast.ts')
    const { expressions } = await import('/src/characters/dialogueArt.ts')
    const scene = new T.Scene()
    scene.background = new T.Color('#fff4e5')
    const camera = new T.OrthographicCamera(-5.6, 5.6, 4, -4, 0.01, 100)
    camera.position.z = 10
    const renderer = new T.WebGLRenderer({
      antialias: true,
      preserveDrawingBuffer: true,
    })
    renderer.setSize(1120, 800)
    document.body.append(renderer.domElement)
    const library = poseLibrary()
    library.preload('talk', ['rabbit', 'cat'])
    const ids = Object.keys(figureHeights)
    const sheets = await Promise.all(ids.map(loadSheet))
    const outfits = createAccessories(scene, new T.Texture())
    const pairs = []
    for (let row = 0; row < 4; row++)
      for (let col = 0; col < 4; col++)
        for (let side = 0; side < 2; side++) {
          const idx = side ? col : row
          const id = ids[idx]
          const doll = createPaper(sheets[idx], figureHeights[id], camera, new T.Texture(), id, library)
          doll.root.position.set((col - 1.5) * 2.8 + (side ? 0.64 : -0.64), 2.2 - row * 2, 0)
          scene.add(doll.root)
          const gear = outfits.actor()
          gear.set((1 << (side ? row : col)) | (side ? 32 : 0))
          pairs.push({
            row,
            doll,
            gear,
            id,
            side,
            face: expressions[side ? row : col],
          })
        }
    const start = performance.now()
    while (
      !library.contact('cat-dialogue-neutral') ||
      !library.contact('cat-hand') ||
      !pairs.every((p) => p.gear.ready())
    ) {
      if (performance.now() - start > 10000) throw Error('Missing artwork')
      await new Promise(requestAnimationFrame)
    }
    function draw(mouth, animated) {
      for (const { row, doll, gear, id, side, face } of pairs) {
        const { art, frame } = doll.update({
          dt: 1 / 60,
          time: 1,
          moving: false,
          heading: 0,
          focus: false,
          jump: 0,
          scale: 1,
          greeting: -1,
          inward: !!side,
          dialogue: face,
          delivery: animated
            ? {
                mouth,
                bow: face === 'shy' ? 1 : 0,
                shoulder: face === 'laugh' ? 0.032 : 0,
                lean: 0.045,
              }
            : undefined,
          talk: {
            role: side ? 'listen' : 'speak',
            look: 0,
            blink: 0,
            nod: 0,
            headTurn: 0,
          },
        })
        if (!frame.endsWith('#' + id + '-dialogue-' + face) || art.turnScale !== (side ? -1 : 1))
          throw Error(frame)
        doll.root.position.y = 2.2 - row * 2
        const button = document.createElement('button')
        gear.animate(doll, doll.cutout, id, art, 'talk', side ? 1 : -1, 0, 0, 0xffffff, button)
        if (!button.dataset.hat || (side && !button.dataset.gear.includes('round')))
          throw Error('Missing gear')
      }
      renderer.render(scene, camera)
    }
    const pixels = () => {
      const gl = renderer.getContext()
      const data = new Uint8Array(1120 * 800 * 4)
      gl.readPixels(0, 0, 1120, 800, gl.RGBA, gl.UNSIGNED_BYTE, data)
      return data
    }
    draw(0, false)
    const rest = pixels()
    draw(0, true)
    const shut = pixels()
    draw(1, true)
    const open = pixels()
    const changes = Array(16).fill(0)
    for (let i = 0; i < open.length; i += 4) {
      const x = (i / 4) % 1120
      const y = Math.floor(i / 4 / 1120)
      if (Math.abs(open[i] - shut[i]) < 5) continue
      if (x % 280 >= 140) throw Error('Listener lips moved ' + x + ',' + y)
      changes[Math.floor(y / 200) * 4 + Math.floor(x / 280)]++
    }
    if (changes.some((n) => n < 3)) throw Error('No visible speech: ' + changes)
    draw(0, false)
    if (pixels().some((n, i) => n !== rest[i])) throw Error('Motion persists after reset')
    draw(1, true)
    const { sceneAt } = await import('/src/moments.ts')
    const { defaultProfiles } = await import('/src/pair.ts')
    window.drawClasp = () => {
      pairs.forEach(({ row, doll, gear, id, side }, index) => {
        const col = Math.floor(index / 2) % 4
        const cue = sceneAt('talk', 7.9, 1, defaultProfiles(ids[row], ids[col]), 0, '겨울')
        const right = cue.left !== side
        const { art, frame } = doll.update({
          dt: 1 / 60,
          time: 7.9,
          moving: false,
          heading: 0,
          focus: false,
          jump: 0,
          scale: 1,
          greeting: -1,
          inward: right,
          gesture: cue.affection.poses[right ? 1 : 0],
        })
        if (!frame.endsWith('#' + id + '-hand')) throw Error(frame)
        doll.root.position.set((col - 1.5) * 2.8 + cue.target(side)[0], 2.2 - row * 2, 0)
        const button = document.createElement('button')
        gear.animate(doll, doll.cutout, id, art, 'talk', right ? 1 : -1, 0, 0, 0xffffff, button)
        if (!button.dataset.hat) throw Error('Lost hat during clasp')
      })
      renderer.render(scene, camera)
    }
    return pairs.length
  })
  assert.equal(count, 32)
  await page.screenshot({ path: '.artifacts/mobile/d11-pairs.png' })
  await page.evaluate(() => window.drawClasp())
  await page.screenshot({ path: '.artifacts/mobile/d12-clasp.png' })
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
