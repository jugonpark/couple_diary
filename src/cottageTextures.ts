import * as T from 'three'

// Periodic pigment layers keep the wash continuous across long boards.
export function cottageTextures() {
  let seed = 473
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  function field(size: number) {
    const cells = Float32Array.from({ length: size * size }, random)
    const at = (i: number, j: number) => cells[(j % size) * size + (i % size)]
    return (u: number, v: number) => {
      const x = u * size,
        y = v * size,
        i = Math.floor(x),
        j = Math.floor(y)
      const a = T.MathUtils.smoothstep(x - i, 0, 1),
        b = T.MathUtils.smoothstep(y - j, 0, 1)
      return T.MathUtils.lerp(
        T.MathUtils.lerp(at(i, j), at(i + 1, j), a),
        T.MathUtils.lerp(at(i, j + 1), at(i + 1, j + 1), a),
        b,
      )
    }
  }
  const bloom = field(4),
    fleck = field(16),
    size = 256,
    tau = 2 * Math.PI
  function paint(kind: 'wash' | 'wood' | 'felt' | 'check' | 'rug' | 'wall' | 'quilt') {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const ctx = canvas.getContext('2d')!
    const pixels = ctx.createImageData(size, size)
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const u = x / size,
          v = y / size,
          pool = bloom(u, v),
          fine = fleck(u, v)
        const base = 211 + 39 * pool + 24 * fine + 36 * (random() - 0.5)
        let tone = base,
          red = 0,
          blue = 0
        if (kind === 'wood') {
          const ring = v * 11 + pool * 0.85 + fine * 0.09
          tone = base + 9 - 32 * Math.pow(0.5 + 0.5 * Math.cos(tau * ring), 5)
          red = 6
          blue = -4
        } else if (kind === 'check') {
          const check = (p: number) => (Math.sin(p * tau * 4) > 0 ? 1 : 0)
          const stripes = check(u + fine * 0.006) + check(v + pool * 0.006)
          red = 25 * stripes
          tone = base + 10 - 37 * stripes
          blue = -6 * stripes
        } else if (kind === 'felt' || kind === 'rug') {
          tone += 28 * (random() - 0.5) + 5 * Math.sin((tau * (x + y)) / 5)
        } else {
          tone -= 16 * Math.exp(-Math.abs(pool + 0.18 * fine - 0.54) * 28)
          red = 5
          blue = -4
        }
        const offset = (y * size + x) * 4
        pixels.data[offset] = tone + red
        pixels.data[offset + 1] = tone
        pixels.data[offset + 2] = tone + blue
        pixels.data[offset + 3] = 255
      }
    ctx.putImageData(pixels, 0, 0)
    if (kind === 'wall') {
      // Stagger sprigs so the repeating edge stays between flowers.
      for (let row = 0; row < 4; row++)
        for (let col = 0; col < 2; col++) {
          ctx.save()
          ctx.translate(32 + col * 128 + 64 * (row % 2), 32 + row * 64)
          ctx.rotate(row % 2 ? 0.25 : -0.25)
          ctx.fillStyle = '#6c826678'
          for (const side of [-1, 1]) {
            ctx.beginPath()
            ctx.ellipse(side * 6, 10, 8, 3, side * -0.6, 0, tau)
            ctx.fill()
          }
          ctx.fillStyle = '#c16d6088'
          for (let k = 0; k < 5; k++) {
            ctx.rotate(tau / 5)
            ctx.beginPath()
            ctx.ellipse(0, -7, 4, 6, 0, 0, tau)
            ctx.fill()
          }
          ctx.restore()
        }
    }
    if (kind === 'quilt') {
      ctx.save()
      ctx.translate(0, 40)
      ctx.scale(1, 216 / 256)
      const colors = ['#759cb7', '#edb29d', '#f8e5c3', '#99bdb3', '#abcdda']
      for (let row = 0; row < 3; row++)
        for (let col = 0; col < 6; col++) {
          ctx.save()
          ctx.translate(((col + 0.5) * size) / 6, ((row + 0.5) * size) / 3)
          ctx.scale(size / 6, size / 3)
          ctx.globalCompositeOperation = 'multiply'
          ctx.fillStyle = colors[(col + row * 2) % colors.length]
          ctx.fillRect(-0.51, -0.51, 1.02, 1.02)
          ctx.globalCompositeOperation = 'source-over'
          ctx.strokeStyle = '#fffae5bb'
          ctx.lineWidth = 0.03
          ctx.setLineDash([0.07, 0.045])
          ctx.strokeRect(-0.44, -0.44, 0.88, 0.88)
          ctx.fillStyle = (col + row * 2) % 5 === 2 ? '#d98774' : '#fffae3'
          for (let k = 0; k < 5; k++) {
            ctx.rotate(tau / 5)
            ctx.beginPath()
            ctx.ellipse(0, -0.145, 0.069, 0.133, 0, 0, tau)
            ctx.fill()
          }
          ctx.restore()
        }
      ctx.restore()
    }
    if (kind === 'rug') {
      ctx.strokeStyle = '#c68068'
      ctx.lineWidth = 3
      ctx.setLineDash([6, 4])
      ctx.beginPath()
      ctx.arc(128, 128, 119, 0, tau)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.fillStyle = '#ebb799'
      for (let i = 0; i < 24; i++) {
        ctx.save()
        ctx.translate(128, 128)
        ctx.rotate((tau * i) / 24)
        ctx.translate(104, 0)
        ctx.rotate(Math.PI / 4)
        ctx.fillRect(-3, -3, 6, 6)
        ctx.restore()
      }
    }
    const map = new T.CanvasTexture(canvas)
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 4
    return map
  }
  const maps = {
    wash: paint('wash'),
    wall: paint('wall'),
    quilt: paint('quilt'),
    wood: paint('wood'),
    felt: paint('felt'),
    check: paint('check'),
    rug: paint('rug'),
  }
  return { ...maps, dispose: () => Object.values(maps).forEach((map) => map.dispose()) }
}
