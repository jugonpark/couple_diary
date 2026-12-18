// Photograph the actual GLBs at eye level. The app's fixed overhead camera hides profile defects.
import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
await mkdir('.artifacts', { recursive: true })
const server = await createServer({
  server: { port: 4286, host: '127.0.0.1', strictPort: true, hmr: false },
})
await server.listen()
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 800 } })
  const errors = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text().slice(0, 500))
  })
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('**/turntable.html', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<style>body{margin:0;background:#fff5e8;display:grid;grid-template-columns:repeat(4,360px)}canvas{width:360px;height:400px}</style><body></body>',
    }),
  )
  await page.goto(server.resolvedUrls.local[0] + 'turntable.html')
  await page.evaluate(async () => {
    const { loadFigure } = await import('/tools/legacy/figures.ts')
    const { skyLight, rimLight } = await import('/src/felt.ts')
    const T = await import('/node_modules/three/build/three.module.js')
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setSize(720, 800)
    renderer.toneMapping = T.ACESFilmicToneMapping
    renderer.toneMappingExposure = 0.94
    renderer.outputColorSpace = T.SRGBColorSpace
    for (const i of [0, 1]) {
      const figure = await loadFigure(i)
      const scene = new T.Scene()
      const camera = new T.OrthographicCamera(-1.15, 1.15, 1.28, -1.28, 0.1, 30)
      camera.position.set(0, 1.1, 6)
      const sun = new T.DirectionalLight(0xffe6bf, 1.92)
      sun.position.set(-3, 6, 4)
      const rim = rimLight()
      rim.position.set(2, 4, -5)
      scene.add(skyLight(2.04), sun, rim, figure.root)
      for (const yaw of [0, 45, 90, -90]) {
        figure.root.rotation.y = (yaw * Math.PI) / 180
        renderer.render(scene, camera)
        const out = document.createElement('canvas')
        out.width = 720
        out.height = 800
        out.getContext('2d').drawImage(renderer.domElement, 0, 0)
        document.body.append(out)
      }
      figure.dispose()
    }
    renderer.dispose()
  })
  assert.deepEqual(errors, [])
  await page.screenshot({ path: '.artifacts/figures.png' })
} finally {
  await browser.close()
  await server.close()
}
