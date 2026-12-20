import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'

const server = await createServer({ server: { host: '127.0.0.1', port: 4491, open: false } })
await server.listen()
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  await mkdir('.artifacts/mobile', { recursive: true })
  const page = await browser.newPage({ viewport: { width: 960, height: 900 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.text().includes('Shader Error')) errors.push(m.text())
  })
  await page.route('**/signs.html', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<body style="margin:0"></body>' }),
  )
  await page.goto(server.resolvedUrls.local[0] + 'signs.html')
  const frames = await page.evaluate(async () => {
    const { createIsland, iso } = await import('/src/travel/island.ts')
    const { sites } = await import('/src/travel/trails.ts')
    const T = await import('/node_modules/three/build/three.module.js')
    const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
    renderer.setSize(960, 900)
    renderer.toneMapping = T.ACESFilmicToneMapping
    document.body.append(renderer.domElement)
    renderer.setScissorTest(true)
    const camera = new T.OrthographicCamera(-2, 2, 1.875, -1.875, 0.1, 60)
    const frames = []
    const check = (condition, name) => {
      if (!condition) throw Error(name)
    }
    for (let stage = 0; stage < 3; stage++) {
      const island = createIsland(stage, false, undefined, '봄')
      const scene = new T.Scene()
      const key = new T.DirectionalLight(0xffe5bb, 1.86)
      key.position.set(-3, 7, 2)
      scene.add(island.land, key, new T.HemisphereLight(0xfff4ed, 0xdccabf, 1.6))
      for (const [
        i,
        {
          point: [u, v],
        },
      ] of sites.entries()) {
        const [x, z] = iso(u, v - 0.4)
        const y = i === 2 && stage === 2 ? 1.3 : 0.68
        camera.position.set(x + 12, y + 12, z + 12)
        camera.lookAt(x, y, z)
        const evening = i === 2
        island.animate(1, evening ? 'night' : 'day')
        key.intensity = evening ? 0.3 : 1.86
        renderer.toneMappingExposure = evening ? 0.68 : 1.1
        renderer.setViewport(i * 320, 600 - stage * 300, 320, 300)
        renderer.setScissor(i * 320, 600 - stage * 300, 320, 300)
        renderer.render(scene, camera)
      }
      const node = island.land.getObjectByName(['swallowtail', 'river-duck', 'coastal-beam'][stage])
      const tree = island.land.getObjectByName(stage === 2 ? 'palm-fronds' : 'tree-canopy')
      const shade = island.land.getObjectByName('leaf-shadow')
      const reflection = island.land.getObjectByName('sky-reflection')
      const stars = island.land.getObjectByName('star-glints')
      island.animate(0, 'day')
      check(shade.visible && !reflection.visible && !stars.visible, 'day light')
      const shadowX = shade.position.x
      island.animate(2, 'day')
      check(shadowX !== shade.position.x, 'moving shade')
      island.animate(2, 'dusk')
      check(!shade.visible && reflection.visible && !stars.visible, 'sunset')
      const sunset = reflection.material.map
      island.animate(2, 'night')
      check(stars.visible && reflection.material.map !== sunset, 'moonlight')
      island.animate(2, 'night', '비')
      check(!stars.visible, 'rain hides stars')
      let cloth
      island.land.traverse((obj) => {
        if (obj.geometry?.name === 'tent-panel') cloth = obj.geometry.attributes.position
      })
      const state = () => [
        node.position.x,
        node.position.z,
        node.rotation.y,
        tree.rotation.x,
        shade.position.x,
        reflection.position.x,
        stars.instanceMatrix.array[0],
        ...(cloth ? [...cloth.array] : []),
      ]
      island.animate(0, 'day')
      if (stage === 2) check(!node.visible, 'beam lit during day')
      const start = state()
      island.animate(3, 'night')
      const next = state()
      check(next[3] !== start[3], 'no wind')
      if (stage === 2) {
        check(node.visible && Math.abs(next[2] - start[2] - Math.PI / 4) < 1e-5, 'night sweep')
        check(
          next.slice(7).some((v, i) => v !== start[i + 7]),
          'tent panel still',
        )
      } else check(next[0] !== start[0] || next[1] !== start[1], 'animal still')
      frames.push({ island, state, scene, key })
    }
    window.reviewMotion = (still) => {
      const positions = [
        [-3.39, 4.2, 0.81],
        [0.8, -8.12, 0.05],
        [0, 6.98, 1.92],
      ]
      frames.forEach(({ island, state, scene, key }, stage) => {
        const [u, v, y] = positions[stage]
        const [x, z] = iso(u, v)
        camera.position.set(x + 12, y + 12, z + 12)
        camera.lookAt(x, y, z)
        key.intensity = stage === 2 ? 0.24 : 1.86
        renderer.toneMappingExposure = stage === 2 ? 0.62 : 1.1
        let first
        for (const [i, t] of [0, 1.85, 5.42].entries()) {
          island.animate(t, stage === 2 ? 'night' : 'day')
          if (i === 0) first = state()
          if (still)
            check(
              state().every((v, k) => v === first[k]),
              'reduced motion ' + stage,
            )
          renderer.setViewport(i * 320, 600 - stage * 300, 320, 300)
          renderer.setScissor(i * 320, 600 - stage * 300, 320, 300)
          renderer.render(scene, camera)
        }
        if (still) island.dispose()
      })
      if (still) renderer.dispose()
    }
    window.reviewGround = (still) => {
      for (const stage of [0, 1, 2]) {
        const island = createIsland(stage, false, undefined, stage === 0 ? '겨울' : '봄')
        const scene = new T.Scene()
        scene.add(island.land, new T.HemisphereLight(0xfff4ed, 0xdccabf, 2.7))
        const [x, z] = iso(2, 5.2)
        camera.position.set(x + 12, 12, z + 12)
        camera.lookAt(x, 0, z)
        renderer.toneMappingExposure = 1
        for (let i = 0; i < 8; i++) {
          island.animate(i * 0.18, 'day')
          for (const actor of [0, 1]) {
            island.step(actor, ...iso(0.5 + i * 0.42, 4.6 + actor), ...iso(0.42, 0))
          }
        }
        island.animate(1.5, 'day', stage === 1 ? '비' : '맑음')
        const effect = island.land.getObjectByName(stage === 1 ? 'rain-impacts' : 'paw-tracks')
        check(still ? effect.count === 0 : stage === 1 ? effect.count > 0 : effect.count === 16, 'ground ' + stage)
        renderer.setViewport(stage * 320, 0, 320, 300)
        renderer.setScissor(stage * 320, 0, 320, 300)
        renderer.render(scene, camera)
        island.dispose()
      }
    }
    return frames.length
  })
  await page.screenshot({ path: '.artifacts/mobile/d4-sites.png' })
  assert.equal(frames, 3)
  await page.evaluate(() => window.reviewMotion(false))
  await page.screenshot({ path: '.artifacts/mobile/d5-motion.png' })
  await page.evaluate(() => window.reviewGround(false))
  await page.screenshot({ path: '.artifacts/mobile/d6-ground.png', clip: { x: 0, y: 600, width: 960, height: 300 } })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.evaluate(() => window.reviewGround(true))
  await page.evaluate(() => window.reviewMotion(true))
  assert.deepEqual(errors, [])
  console.log('Rendered nine quest sites')
} finally {
  await browser.close()
  await server.close()
}
