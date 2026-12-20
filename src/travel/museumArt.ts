import * as T from 'three'

// Paint once at construction so the scenery stays still as the camera follows a visitor.
function paper(width: number, height: number, paint: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  paint(canvas.getContext('2d')!)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  return map
}

export function softLight() {
  return paper(96, 96, (c) => {
    const g = c.createRadialGradient(48, 48, 0, 48, 48, 48)
    g.addColorStop(0, '#ffffff')
    g.addColorStop(0.24, '#ffffff88')
    g.addColorStop(1, '#ffffff00')
    c.fillStyle = g
    c.fillRect(0, 0, 96, 96)
  })
}

export function backdrop(hall: number) {
  const palettes = [
    ['#8ce8dd', '#287fa2', '#0e496a'],
    ['#a2dcda', '#fceabc', '#5da78e'],
    ['#ffcaa4', '#fff2c1', '#86b885'],
    ['#778fda', '#34488a', '#251e54'],
    ['#201b50', '#5d548c', '#15415c'],
  ]
  const water = hall === 0 || hall === 3,
    night = hall === 4
  return paper(768, 384, (c) => {
    let seed = 35 + hall
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const grad = c.createLinearGradient(0, 0, 0, 384)
    palettes[hall].forEach((color, i) => grad.addColorStop(i / 2, color))
    c.fillStyle = grad
    c.fillRect(0, 0, 768, 384)
    const oval = (x: number, y: number, w: number, h: number, angle: number, color: string) => {
      c.fillStyle = color
      c.beginPath()
      c.ellipse(x, y, w, h, angle, 0, 2 * Math.PI)
      c.fill()
    }
    if (water) {
      for (let i = 0; i < 13; i++) {
        const x = rand() * 950
        c.fillStyle = '#f0ffff16'
        c.beginPath()
        c.moveTo(x, 0)
        c.lineTo(x + 10 + rand() * 60, 0)
        c.lineTo(x - 100, 384)
        c.lineTo(x - 230, 384)
        c.fill()
      }
      for (let i = 0; i < 90; i++)
        oval(rand() * 768, rand() ** 2 * 62, rand() * 49, rand() * 4, 0, '#eeffff52')
    } else {
      c.shadowColor = '#fff3be'
      c.shadowBlur = 42
      oval(night ? 199 : 514, 104, 46, 55, 0, night ? '#fff1bd' : '#fffad7')
      c.shadowBlur = 0
      if (night) oval(218, 87, 41, 49, 0, '#39336b')
      for (let layer = 0; layer < 3; layer++) {
        c.fillStyle = (night ? ['#484e83', '#274066', '#163951'] : ['#8bc9ac80', '#5aaf9780', '#418973a8'])[
          layer
        ]
        c.beginPath()
        c.moveTo(0, 384)
        for (let x = 0; x <= 768; x += 4)
          c.lineTo(x, 215 + layer * 48 + 42 * Math.sin(x * 0.014 + layer * 2) + rand() * 6)
        c.lineTo(768, 384)
        c.fill()
      }
    }
    for (let i = 0; i < 120; i++) {
      const x = rand() * 768,
        y = rand() * 314,
        r = rand() * 2 + 0.5
      oval(x, y, r, r, 0, '#fffada99')
      if (night && i % 7 === 0) oval(x, y, 1, 7, 0, '#fffebdcc')
    }
    for (let i = 0; i < 46; i++) {
      const x = rand() * 768,
        h = 30 + rand() ** 2 * 124 + Math.abs(x - 384) * 0.23
      const color = water ? '#12345660' : night ? '#102941aa' : '#356f6477'
      for (let j = 0; j < 5; j++)
        oval(x, 385 - h * j * 0.17, 7 + rand() * 11, h * 0.23, j % 2 ? 0.68 : -0.68, color)
    }
    for (let i = 0; i < 13500; i++) {
      c.fillStyle = i % 2 ? '#ffffff12' : '#3d235310'
      c.fillRect(rand() * 768, rand() * 384, 2, 2)
    }
  })
}
