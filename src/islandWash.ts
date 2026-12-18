import * as T from 'three'
import { bridgeV, type Coast } from './travelCoast'

// Paint once in island coordinates. Mipmaps keep small strokes steady as the camera follows a walk.
export function islandWash(kind: Coast, water: boolean, snow: boolean) {
  const canvas = document.createElement('canvas')
  const n = water ? 512 : 1024
  canvas.width = canvas.height = n
  const ctx = canvas.getContext('2d')!
  let seed = water ? 273 : 951
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  ctx.fillStyle = water ? '#f9fdff' : '#fffef9'
  ctx.fillRect(0, 0, n, n)
  ctx.translate(n / 2, n / 2)
  ctx.scale(n / 32, n / 32)
  const sand = kind === 'beach'
  const shade = water ? '#6996c3' : sand ? '#c28662' : snow ? '#80add5' : '#519875'
  function dab(x: number, y: number, w: number, h: number, color: string, angle = 0) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.ellipse(x, y, w, h, angle, 0, 2 * Math.PI)
    ctx.fill()
  }
  for (let i = 0; i < 145; i++) {
    const x = rand() * 30 - 15,
      y = rand() * 30 - 15
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(0.6 + rand() * 1.65, water ? 0.13 + rand() * 0.4 : 0.55 + rand() * 0.8)
    const wash = ctx.createRadialGradient(0, 0, 0, 0, 0, 1.55)
    wash.addColorStop(0, (!snow && !water && !sand && i % 3 === 0 ? '#ffba78' : shade) + '62')
    wash.addColorStop(1, shade + '00')
    ctx.fillStyle = wash
    ctx.fillRect(-1.55, -1.55, 3.1, 3.1)
    ctx.restore()
  }
  for (let i = 0; i < (water ? 810 : 1800); i++) {
    const x = rand() * 31 - 15.5,
      y = rand() * 31 - 15.5
    const length = 0.045 + rand() * 0.077
    if (water) {
      dab(x, y, 0.12 + rand() * 0.49, 0.027 + rand() * 0.035, shade + '48')
      dab(x + 0.06, y - 0.05, 0.05 + rand() * 0.23, 0.025, '#ffffffcf')
    } else if (sand || snow) {
      dab(x, y, length * 0.42, 0.028, shade + '81')
      dab(x + 0.057, y + 0.036, length * 0.4, 0.026, '#ffffff')
      if (sand && i % 5 === 0) {
        ctx.strokeStyle = '#c7895a54'
        ctx.lineWidth = 0.036
        ctx.beginPath()
        ctx.moveTo(x - 0.34, y + 0.1)
        ctx.quadraticCurveTo(x, y - 0.03, x + 0.33, y + 0.07)
        ctx.stroke()
      }
    } else {
      dab(x, y, length, 0.028, shade + '77', 0.9)
      dab(x + length, y - 0.01, length * 0.78, 0.024, shade + '91', -0.91)
      dab(x + 0.04, y - 0.08, 0.055, 0.024, '#fffea595', -1.33)
    }
  }
  if (water && kind === 'river') {
    dab(0.02, bridgeV + 0.19, 8.2, 0.43, '#47669165')
    for (let i = -7; i <= 7; i += 2) {
      dab(i, bridgeV + 0.21, 0.31, 0.51, '#587aa08c')
      for (let j = 0; j < 6; j++)
        dab(i + 0.04 * Math.sin(j), bridgeV + 0.28 + j * 0.108, 0.17 + rand() * 0.15, 0.031, '#ffffffad')
    }
  }
  const map = new T.CanvasTexture(canvas)
  map.anisotropy = 2
  return map
}

export function shoreUV(positions: number[]) {
  const uv: number[] = []
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i],
      z = positions[i + 2]
    uv.push(0.5 + ((x - z) * Math.SQRT1_2) / 32, 0.5 - ((x + z) * Math.SQRT1_2) / 32)
  }
  return uv
}
