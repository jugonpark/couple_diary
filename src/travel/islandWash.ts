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
  // Routes and wet/dry sand boundaries are part of the terrain, with no raised edges for feet to clip through.
  if (!water && sand) {
    // 1-side northern Busan beach wet-sand tide belt + south boardwalk promenade + coastal city avenue.
    ctx.save()
    ctx.strokeStyle = '#c8926266'
    ctx.lineWidth = 2.1
    ctx.beginPath()
    for (let i = 0; i <= 64; i++) {
      const u = -16 + (32 * i) / 64
      const v = -5.85 + 0.55 * Math.cos(u * 0.11) + 0.55
      if (i === 0) ctx.moveTo(u, v)
      else ctx.lineTo(u, v)
    }
    ctx.stroke()
    // Warm sunlit dry-sand glow across the broad beach interior.
    const dryGlow = ctx.createRadialGradient(0.4, 1.5, 0.8, 0.4, 1.5, 9.8)
    dryGlow.addColorStop(0, '#fff7df44')
    dryGlow.addColorStop(0.7, '#ffecc422')
    dryGlow.addColorStop(1, '#ffecc400')
    ctx.fillStyle = dryGlow
    ctx.fillRect(-16, -6, 32, 16)
    // Busan coastal wooden boardwalk promenade (v = 9.5..11.4) + city seaside road markings (v = 11.4..14.2).
    ctx.strokeStyle = '#b48c6458'
    ctx.lineWidth = 0.12
    for (let u = -16; u <= 16; u += 0.45) {
      ctx.beginPath()
      ctx.moveTo(u, 9.55)
      ctx.lineTo(u, 11.35)
      ctx.stroke()
    }
    // Dashed center line + pedestrian crosswalk stripes on the coastal avenue behind the beach promenade.
    ctx.setLineDash([0.9, 0.7])
    ctx.strokeStyle = '#ffffffaa'
    ctx.lineWidth = 0.11
    ctx.beginPath()
    ctx.moveTo(-16, 12.8)
    ctx.lineTo(16, 12.8)
    ctx.stroke()
    ctx.setLineDash([])
    // Crosswalk connecting the beach boardwalk to the cafe street.
    ctx.fillStyle = '#ffffff99'
    for (let s = 0; s < 5; s++) {
      ctx.fillRect(-0.55, 11.72 + s * 0.48, 1.1, 0.24)
    }
    ctx.restore()
  }
  if (!water && !sand) {
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    const lane = (path: Path2D, width: number, ink: string) => {
      ctx.strokeStyle = ink
      ctx.lineWidth = width
      ctx.stroke(path)
    }
    if (kind === 'park') {
      // Warm curved Korean neighborhood park walking trail with soft curb edge & subtle pebble texture.
      const trail = new Path2D(
        'M-9.5 1.55 C-5.8 0.4 -3.8 2.6 -0.8 1.6 S4.5 -0.6 8.5 1.1 Q12.5 2.6 16.5 -0.4 M-1.4 1.8 C1.6 4.2 -1.2 6.8 0.6 9.8 T2.2 15.5',
      )
      lane(trail, 1.86, snow ? '#a99d8f58' : '#8a684552')
      lane(trail, 1.54, snow ? '#ece4d9' : '#fff4dd')
      lane(trail, 1.18, snow ? '#f3ece2aa' : '#fffaf0aa')
      // Soft dappled shade pools beneath the main woodland trees.
      if (!snow) {
        for (const [sx, sy, sr] of [
          [-3.98, -2.23, 2.2],
          [-0.28, -3.98, 2.0],
          [3.58, -2.27, 2.2],
          [-6.4, -5.2, 1.7],
          [6.8, -4.6, 1.8],
        ]) {
          const g = ctx.createRadialGradient(sx, sy, 0.2, sx, sy, sr)
          g.addColorStop(0, '#3e6e4a38')
          g.addColorStop(1, '#3e6e4a00')
          ctx.fillStyle = g
          ctx.beginPath()
          ctx.arc(sx, sy, sr, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    } else {
      // Real Han River Park twin-lane positioned strictly clear of all trees, lamps, and the telescope.
      const walkLane = new Path2D('M-16 5.55 C-7 5.35 0 5.85 7 5.55 S13 5.35 16 5.5')
      lane(walkLane, 1.56, snow ? '#a8a29a70' : '#99826862')
      lane(walkLane, 1.32, snow ? '#efeae2' : '#fff9ec')
      // Bike lane runs cleanly at v ~ 10.6 (south of borderTrees at v=8.2~8.8 and north of south trees at v=13.4).
      const bikeLane = new Path2D('M-16 10.65 C-7 10.4 0 10.95 7 10.6 S13 10.35 16 10.55')
      lane(bikeLane, 2.18, '#fff8eb')
      lane(bikeLane, 1.9, snow ? '#cf8d82' : '#e66c5c')
      ctx.setLineDash([0.75, 0.52])
      lane(bikeLane, 0.1, '#fffaf0')
      ctx.setLineDash([])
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
