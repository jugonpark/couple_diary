import type { SkyEvent } from './travel/celestial'
// Unit sphere artwork shared by the observation lens and the printed photo.
export function paintBody(c: CanvasRenderingContext2D, event: SkyEvent, x: number, y: number, r: number) {
  c.save()
  c.translate(x, y)
  c.scale(r, r)
  function disc(x: number, y: number, r: number, fill: string | CanvasGradient, rx = r, angle = 0) {
    c.beginPath()
    c.ellipse(x, y, rx, r, angle, 0, Math.PI * 2)
    c.fillStyle = fill
    c.fill()
  }
  const b = event.body,
    solar = b === 'solar' || b === 'partialSun',
    red = b === 'lunar'
  const halo = c.createRadialGradient(0, 0, 0.75, 0, 0, 2.5)
  halo.addColorStop(0, solar ? '#fff5d9' : red ? '#ff794d99' : '#a8b6ff55')
  halo.addColorStop(0.32, solar ? '#ffce8144' : '#e8d6ff16')
  halo.addColorStop(1, '#00000000')
  disc(0, 0, 2.5, halo)
  if (b === 'comet') {
    c.scale(0.85, 0.68)
    c.rotate(-0.22)
    const tail = c.createLinearGradient(0, 0, 4, 0)
    tail.addColorStop(0, '#d6fff6')
    tail.addColorStop(0.22, '#71cde7aa')
    tail.addColorStop(1, '#afbcff00')
    c.fillStyle = tail
    c.beginPath()
    c.moveTo(0, 0)
    c.quadraticCurveTo(1.6, -0.4, 4, -1.6)
    c.lineTo(4, 0.26)
    c.quadraticCurveTo(2, 0.32, 0, 0)
    c.fill()
    c.rotate(0.17)
    disc(2, 0, 0.09, tail, 2.1)
    const coma = c.createRadialGradient(0, 0, 0, 0, 0, 0.78)
    coma.addColorStop(0, '#ffffff')
    coma.addColorStop(0.25, '#75fff4aa')
    coma.addColorStop(1, '#00decc00')
    disc(0, 0, 0.78, coma)
    disc(0, 0, 0.09, '#fff')
    c.restore()
    return
  }
  if (solar) {
    for (let i = 0; i < 155; i++) {
      c.rotate(2.4)
      disc(0, -1, 0.24 + 0.45 * Math.sin(i * 71) ** 2, '#fff8d224', 0.022)
    }
    disc(0, 0, 1.03, '#fff7d3')
    disc(0, 0, 1, '#ffba54')
    c.save()
    c.clip()
    if (b === 'partialSun') disc(0.65, -0.18, 1.04, '#232844')
    c.restore()
    if (b === 'solar') {
      disc(0, 0, 0.975, '#12162a')
      disc(0.73, -0.66, 0.065, '#fff')
    }
    c.restore()
    return
  }
  const ring = (front: boolean) => {
    for (const [radius, width, color] of [
      [1.49, 0.27, '#d2a385'],
      [1.4, 0.1, '#f8d8a6'],
      [1.72, 0.11, '#ffddae'],
      [1.85, 0.032, '#f2ab73'],
    ] as const) {
      c.beginPath()
      c.ellipse(0, 0, radius, radius * 0.29, 0, front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2)
      c.strokeStyle = color
      c.lineWidth = width
      c.stroke()
    }
  }
  c.rotate(b === 'saturn' ? -0.29 : 0.14)
  if (b === 'saturn') ring(false)
  c.save()
  disc(
    0,
    0,
    1,
    red ? '#e98455' : b === 'mars' ? '#e57d53' : b === 'jupiter' || b === 'saturn' ? '#ffe0ad' : '#ffedcb',
  )
  c.clip()
  if (b === 'jupiter' || b === 'saturn') {
    for (let i = 0; i < 32; i++)
      ((c.fillStyle = i % 6 === 0 ? '#9b493c88' : i % 3 === 0 ? '#ba633b88' : '#fff3ce44'),
        c.fillRect(-1, i / 16 - 1, 2, 0.024 + 0.05 * Math.cos(i) ** 2))
    if (b === 'jupiter') {
      disc(-0.34, 0.29, 0.136, '#ffcd99', 0.25)
      disc(-0.34, 0.29, 0.1, '#c5543b', 0.2)
    }
  } else {
    for (let i = 0; i < 87; i++)
      disc(Math.cos(i * 71) * 0.94, Math.sin(i * 4) * 0.89, 0.016 + 0.13 * Math.sin(i) ** 6, '#57364824')
    if (b === 'mars') disc(-0.12, -1, 0.11, '#ffe9cf', 0.67)
    if (b === 'partialMoon') disc(0.98, -0.4, 1.31, '#231d3fe8')
  }
  const shade = c.createRadialGradient(-0.44, -0.48, 0.15, 0, 0, 1.14)
  shade.addColorStop(0, '#fffde63a')
  shade.addColorStop(0.64, '#37264114')
  shade.addColorStop(1, red ? '#481735f2' : '#251f48af')
  c.fillStyle = shade
  c.fillRect(-1, -1, 2, 2)
  if (b === 'penumbra') {
    const shadow = c.createLinearGradient(-1, 0, 1, 0)
    shadow.addColorStop(0, '#282342a0')
    shadow.addColorStop(1, '#00000000')
    c.fillStyle = shadow
    c.fillRect(-1, -1, 2, 2)
  }
  c.restore()
  if (b === 'saturn') ring(true)
  if (b === 'jupiter') for (const p of [-2, -1.4, 1.6, 2.25]) disc(p, 0, 0.044, '#fff3c7')
  c.restore()
}
