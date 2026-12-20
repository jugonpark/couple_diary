import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const server = await createServer({ server: { host: '127.0.0.1', port: 4498, open: false } })
await server.listen()
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  await mkdir('.artifacts/mobile', { recursive: true })
  const page = await browser.newPage({ viewport: { width: 1100, height: 960 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.text().includes('Shader Error')) errors.push(m.text())
  })
  await page.route('**/bear.html', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<body style="margin:0"></body>' }),
  )
  page.setDefaultTimeout(90000)
  await page.goto(server.resolvedUrls.local[0] + 'bear.html')
  const result = await page.evaluate(async () => {
    const T = await import('/node_modules/three/build/three.module.js')
    const { createPaper, poseLibrary } = await import('/src/characters/paper.ts')
    const camera = new T.OrthographicCamera(-5.5, 5.5, 4.8, -4.8, 0.01, 100)
    camera.position.set(14, 14, 14)
    camera.lookAt(0, 0, 0)
    const scene = new T.Scene()
    scene.background = new T.Color('#fff4e5')
    const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
    renderer.setSize(1100, 960)
    document.body.append(renderer.domElement)
    const lib = poseLibrary()
    const outputs = []
    for (const [row, id] of ['bear','raccoon','bear','raccoon'].entries()) {
      const sheet = await lib.actorSheet(id)
      const start = performance.now()
      while (['walk0','walk1','walk2','walk3','run0','run1','run2'].some(k => !lib.get(id + '-' + k))) {
        if (performance.now() - start > 60000) throw Error('missing walking art')
        await new Promise(requestAnimationFrame)
      }
      const mood = 'sleepy'
      for (let col = 0; col < 5; col++) {
        const doll = createPaper(sheet, 1.92, camera, new T.Texture(), id, lib)
        scene.add(doll.root)
        let out
        for (let tick = 0; tick < 60; tick++) {
          const moving = col === 4 ? tick < 25 : col !== 0
          const d = Math.min(tick, col === 4 ? 25 : 60) * Math.SQRT2 / 60
          out = doll.update({
            time: 2 + tick / 60,
            dt: 1 / 60,
            heading: moving && col !== 1 ? 2 : 0,
            depth: col === 1 ? 2 : 0,
            mood,
            partnerX: 1.5,
            moving,
            travel: row >= 2 ? { x: d, z: col === 1 ? d : -d, stage: 0, moving } : undefined,
            running: col === 3,
            scale: 1,
            focus: false,
            jump: 0,
            greeting: -1,
          })
        }
        doll.root.position.set((col - 2) * 2.15, 2.55 - row * 2.35, 0).applyQuaternion(camera.quaternion)
        doll.root.position.y += out.lift
        outputs.push([out.frame.split('/').pop(), out.expression.blink, !!out.support])
      }
    }
    renderer.render(scene, camera)
    const solo = renderer.domElement.toDataURL()
    scene.clear()
    const { handGait } = await import('/src/characters/handWalk.ts')
    const { figureHeights } = await import('/src/characters/cast.ts')
    camera.zoom = 1.55
    camera.updateProjectionMatrix()
    const pairs = [['bear','raccoon'], ['raccoon','bear']]
    for (const [row, [heading, depth]] of [[0,0],[1,0],[0,1],[0,-1]].entries()) {
      for (const [col, pair] of pairs.entries()) {
        for (const [index, id] of pair.entries()) {
          const actor = createPaper(await lib.actorSheet(id), figureHeights[id], camera, new T.Texture(), id, lib)
          scene.add(actor.root)
          let out
          for (let i=0; i<18; i++) {
            out = actor.update({
              time: 3 + i/60, dt: 1/60, heading: 0, moving: false, focus: false, scale: 1,
              jump: 0, greeting: -1, inward: index === 1,
              ...handGait({heading, depth, moving: row > 0, stride: i/60}),
            })
          }
          const source = out.frame.split('#')[0]
          const expected = row === 3 ? '/characters/motion/stroll.png'
            : row === 2 ? '/characters/' + id + '.png' : '/characters/motion/' + id + '-walk0.webp'
          if (source !== expected) throw Error(out.frame)
          actor.root.position.set((col-0.5)*3.4 + (index-0.5)*1.02, 1.6-row*1.53, 0).applyQuaternion(camera.quaternion)
          actor.root.position.y += out.lift
        }
      }
    }
    renderer.render(scene, camera)
    const hands = renderer.domElement.toDataURL()
    scene.clear()
    camera.zoom = 1
    camera.updateProjectionMatrix()
    for (const [row,id] of ['bear','bear','raccoon','raccoon'].entries()) {
      const sign = row % 2 ? -1 : 1
      const sheet = await lib.actorSheet(id)
      for (let col=0; col<5; col++) {
        const actor = createPaper(sheet, 1.4, camera, new T.Texture(), id, lib)
        scene.add(actor.root)
        let out
        for (let tick=0; tick<60; tick++) {
          const moving = col !== 4 || tick < 26
          out = actor.update({
            time: 2+tick/60, dt:1/60, heading: moving ? sign*2 : 0, depth:0, moving,
            running:col===2, focus:false, jump:0, greeting:-1, scale:1,
            travel:col===1 ? {x:sign*tick/60, z:-sign*tick/60, stage:0, moving} : undefined,
            ...(col===3 ? {inward:sign<0,...handGait({heading:sign,depth:0,stride:tick/60,moving:true})} : {}),
          })
        }
        if (col===4 && actor.mesh.material.map !== sheet.map) throw Error('idle facing changed')
        if (sign < 0 && col<4 && !actor.mesh.material.map.isCanvasTexture) throw Error(out.frame)
        actor.root.position.set((col-2)*2.15,2.55-row*2.35,0).applyQuaternion(camera.quaternion)
        actor.root.position.y += out.lift
      }
    }
    renderer.render(scene,camera)
    const strip = document.createElement('canvas')
    strip.width = 1400
    strip.height = 440
    const ctx = strip.getContext('2d')
    ctx.fillStyle = '#fff4e5'
    ctx.fillRect(0,0,1400,440)
    for (const [row,id] of ['bear','raccoon'].entries()) {
      const sheet = await lib.actorSheet(id)
      for (const [col,pose] of ['walk0','walk1','walk2','walk3','run0','run1','run2'].entries()) {
        const source = lib.get(id+'-'+pose)
        const left = lib.leftStep(id,pose,source,sheet)
        const {width,height} = left.map.image
        ctx.setTransform(-0.45,0,0,0.45,200*col+100+width*0.225,row*220)
        ctx.drawImage(left.map.image,0,0)
        // In screen space the ribbon sits left of the eyes. The pale name
        // plate sits to the right of the navy shirt's gold buttons.
        const region = row ? [0,0,200,76] : [0,115,200,19]
        const pixels = ctx.getImageData(200*col+region[0],220*row+region[1],region[2],region[3]).data
        const sides = [0,0]
        for (let k=0;k<pixels.length;k+=4) {
          const r=pixels[k],g=pixels[k+1],b=pixels[k+2]
          const match = row ? r>110 && r<209 && g<106 && b>g+5 && r>g+50
            : r>200 && g>175 && b>155 && b<214 && r-b>15 && r-b<65
          if (match) sides[(k/4)%200 < 100 ? 0 : 1]++
        }
        if (sides[row] >= sides[1-row]) throw Error(id+' '+pose+' ornament pixels '+sides)
      }
    }
    scene.clear()
    if (!lib.contact('raccoon-left')) throw Error('missing left-facing artwork')
    for (const [row,id] of ['bear','raccoon','bear','raccoon'].entries()) {
      const sheet = await lib.actorSheet(id)
      const sign = row < 2 ? 1 : -1
      for (let col=0; col<5; col++) {
        const actor = createPaper(sheet, 1.8, camera, new T.Texture(), id, lib)
        let out
        for (let tick=0; tick<60+col*7; tick++) {
          const d = sign * tick * 0.46 / 14 * Math.SQRT1_2
          out = actor.update({time:tick/60,dt:1/60,heading:sign*2,depth:0,moving:true,
            jump:0,greeting:-1,focus:false,scale:1,travel:{x:d,z:-d,stage:0,moving:true}})
        }
        scene.add(actor.root)
        actor.root.position.set((col-2)*2.15,2.55-row*2.35,0).applyQuaternion(camera.quaternion)
        actor.root.position.y += out.lift
      }
    }
    renderer.render(scene,camera)
    return { outputs, solo, hands, gait:renderer.domElement.toDataURL(), strip: strip.toDataURL() }
  })
  const { writeFile } = await import('node:fs/promises')
  for (const [name,data] of [['after',result.solo],['hands',result.hands],['strip',result.strip],['gait',result.gait]])
    await writeFile('.artifacts/mobile/pair-'+name+'.png', Buffer.from(data.split(',')[1], 'base64'))
  await page.screenshot({path: '.artifacts/mobile/pair-turn.png'})
  console.log(result.outputs)
  assert.deepEqual(errors, [])
  for (const [i, [frame, blink, planted]] of result.outputs.entries()) {
    const id = i % 10 < 5 ? 'bear' : 'raccoon'
    if (i % 5 === 2 || i % 5 === 3) assert.ok(frame.startsWith(id + (i % 5 === 2 ? '-walk' : '-run')), frame)
    else assert.equal(frame, id + '.png')
    if (i >= 10 && [1, 2].includes(i % 5)) assert.ok(planted)
    assert.equal(blink, 0)
  }
} finally {
  await browser.close()
  await server.close()
}
