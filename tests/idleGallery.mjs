import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'

const server = await createServer({
  server: { host: '127.0.0.1', port: 4496, open: false },
})
await server.listen()
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
try {
  await mkdir('.artifacts/mobile', { recursive: true })
  const page = await browser.newPage({
    viewport: { width: 1360, height: 800 },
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
    const { figureHeights } = await import('/src/characters/cast.ts')
    const scene = new T.Scene()
    scene.background = new T.Color('#fff4e5')
    const camera = new T.OrthographicCamera(-6.8, 6.8, 4, -4, 0.01, 100)
    camera.position.z = 10
    const renderer = new T.WebGLRenderer({
      antialias: true,
      preserveDrawingBuffer: true,
    })
    renderer.setSize(1360, 800)
    document.body.append(renderer.domElement)
    const library = poseLibrary()
    library.preload('talk', ['rabbit', 'cat'])
    const ids = Object.keys(figureHeights)
    const sheets = await Promise.all(ids.map(loadSheet))
    const { idleTogether } = await import('/src/characters/idleTogether.ts')
    const { defaultProfiles } = await import('/src/pair.ts')
    library.preload('sleep', ids)
    library.preload('walk', ids)
    const start = performance.now()
    while (
      !library.contact('cat-dialogue-neutral') ||
      ids.some((id) => !library.contact(id + '-sleep') || !library.contact(id + '-stroll-side'))
    ) {
      if (performance.now() - start > 12000) throw Error('Not ready')
      await new Promise(requestAnimationFrame)
    }
    const pairs = []
    for (let row = 0; row < 4; row++)
      for (let col = 0; col < 4; col++) {
        const cast = defaultProfiles(ids[row], ids[col])
        const dolls = [row, col].map((idx) => {
          const doll = createPaper(
            sheets[idx],
            figureHeights[ids[idx]],
            camera,
            new T.Texture(),
            ids[idx],
            library,
          )
          scene.add(doll.root)
          return doll
        })
        pairs.push({ row, col, dolls, cast })
      }
    window.drawWalk = (view) => {
      const heading = view === 'side' ? 1 : 0
      const depth = view === 'back' ? -1 : view === 'front' ? 1 : 0
      for (const { row, col, dolls } of pairs)
        dolls.forEach((doll, i) => {
          for (let tick = 0; tick < 24; tick++) {
            const out = doll.update({
              time: tick / 60,
              dt: 1 / 60,
              heading,
              depth,
              moving: false,
              focus: false,
              jump: 0,
              greeting: -1,
              scale: 1,
              inward: i === 1,
              jointLean: 0,
              jointScale: 1,
              handStep: { heading, depth, walking: true, phase: tick / 6 + col * 1.57 },
            })
            doll.root.position.set((col - 1.5) * 3.4 + (i ? 0.51 : -0.51), 2.2 - row * 2 + out.lift, 0)
            if (tick === 23 && out.art.pose !== 'stroll-' + view) throw Error(out.frame)
          }
        })
      renderer.render(scene, camera)
    }
    window.drawIdle = (turn) => {
      for (const { row, col, dolls, cast } of pairs) {
        const timeline = idleTogether('travel')
        const at = (dt) =>
          timeline(dt, true, library, cast, [
            [-1, 0.45],
            [1, 0.45],
          ])
        for (let j = 0; j < Math.min(turn, 2); j++) {
          at(1)
          at(5.1)
        }
        const frame = at(turn === 1 ? 2.15 : 2.8)
        dolls.forEach((doll, i) => {
          const f = frame(i)
          const out = doll.update({
            time: 1,
            dt: 1 / 60,
            heading: 0,
            focus: false,
            jump: 0,
            greeting: -1,
            ...(turn === 3 ? { pose: 'sleep', scale: 1 } : f.motion),
          })
          doll.root.position.set((col - 1.5) * 3.4 + f.x, 2.2 - row * 2 + out.lift, 0)
          if (!out.frame.includes(turn === 3 || (turn === 2 && i === 0) ? '-sleep' : 'dialogue'))
            throw Error(out.frame)
          if (turn === 3 && doll.mesh.scale.x <= 0) throw Error('nap direction ' + out.frame)
          if (turn === 2 && i === 0 && doll.mesh.scale.x >= 0) throw Error('partner direction ' + out.frame)
        })
      }
      renderer.render(scene, camera)
    }
    window.drawLife = () => {
      const moods = ['bright', 'fond', 'gentle', 'sleepy']
      for (const { row, col, dolls } of pairs)
        dolls.forEach((doll, i) => {
          for (let tick = 0; tick < 60; tick++) {
            const out = doll.update({
              time: tick / 60 + row * 0.8,
              dt: 1 / 60,
              heading: 0,
              moving: false,
              focus: false,
              jump: 0,
              scale: 1,
              greeting: -1,
              mood: moods[row],
              partnerX: i ? -1.4 : 1.4,
            })
            if (tick === 59 && (i ? -1 : 1) * out.expression.look <= 0) throw Error('wrong gaze')
          }
          doll.root.position.set((col - 1.5) * 3.4 + (i ? 0.73 : -0.73), 2.2 - row * 2, 0)
        })
      renderer.render(scene, camera)
    }
    return pairs.length
  })
  assert.equal(count, 16)
  await page.evaluate(() => window.drawLife())
  await page.screenshot({ path: '.artifacts/mobile/life.png' })
  for (const view of ['front', 'side', 'back']) {
    await page.evaluate((v) => window.drawWalk(v), view)
    await page.screenshot({ path: '.artifacts/mobile/rig-' + view + '.png' })
  }
  for (const [i, name] of ['nestle', 'tease', 'watch', 'nap'].entries()) {
    await page.evaluate((i) => window.drawIdle(i), i)
    await page.screenshot({ path: '.artifacts/mobile/d13-' + name + '.png' })
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
