import * as T from 'three'
import { charts } from '../travel/skyBook'
import { eventFor } from '../travel/celestial'
import { paintBody } from '../eventArt'

export function motif(c: CanvasRenderingContext2D, id: string, x: number, y: number, r: number) {
  const e = eventFor(id)
  if (e) {
    paintBody(c, e, x - (e.body === 'comet' ? r * 0.65 : 0), y, r * (e.body === 'comet' ? 0.62 : 1))
    return
  }
  const chart = charts.find((s) => s.id === id)
  if (!chart) return
  c.save()
  c.translate(x, y)
  c.scale(r / 58, r / 58)
  c.strokeStyle = '#addfff'
  c.fillStyle = '#fff5c7'
  c.shadowBlur = r * 0.11
  c.shadowColor = '#8befff'
  c.lineWidth = 2.3
  for (const line of chart.lines) {
    const points = line.split(' ').map((p) => p.split(',').map(Number))
    c.beginPath()
    for (const [a, b] of points) c.lineTo(a, b)
    c.stroke()
    for (const [a, b] of points) {
      c.beginPath()
      c.arc(a, b, 4.4, 0, Math.PI * 2)
      c.fill()
    }
  }
  c.restore()
}
export function ceilingLamp(scene: T.Scene, canvas: HTMLCanvasElement) {
  const art = document.createElement('canvas')
  art.width = 1024
  art.height = 400
  const map = new T.CanvasTexture(art)
  map.colorSpace = T.SRGBColorSpace
  const veil = new T.Mesh(
    new T.PlaneGeometry(10.4, 4.45),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }),
  )
  // The cutaway ceiling slopes towards the viewer above the window.
  veil.rotation.x = -0.33
  veil.position.set(0, 5.56, -0.56)
  veil.raycast = () => {}
  scene.add(veil)
  const glow = new T.PointLight(0xb8acff, 0, 9)
  glow.position.set(0, 4.3, -1.8)
  scene.add(glow)
  let last: string | undefined
  veil.visible = false
  return {
    update(id?: string) {
      if (last === id) return
      last = id
      veil.visible = !!id
      glow.intensity = id ? 11 : 0
      canvas.dataset.projection = id ?? ''
      if (!id) return
      const c = art.getContext('2d')!
      c.clearRect(0, 0, 1024, 400)
      c.save()
      c.translate(512, 200)
      c.scale(1, 0.39)
      const haze = c.createRadialGradient(0, 0, 0, 0, 0, 510)
      haze.addColorStop(0, '#27244ffe')
      haze.addColorStop(0.5, '#453873ee')
      haze.addColorStop(0.8, '#8273cd89')
      haze.addColorStop(1, '#aa95ff00')
      c.fillStyle = haze
      c.fillRect(-512, -512, 1024, 1024)
      c.restore()
      for (let i = 1; i <= 128; i++) {
        const angle = i * 2.4,
          d = Math.sqrt(i / 129),
          x = 512 + 460 * d * Math.cos(angle),
          y = 200 + 166 * d * Math.sin(angle)
        c.fillStyle = i % 3 ? '#fff1bf' : '#adeaff'
        c.globalAlpha = 1 - d * 0.58
        if (i % 7 === 0) {
          c.font = '26px serif'
          c.fillText('✦', x, y)
        } else {
          c.beginPath()
          c.arc(x, y, 1 + (i % 3), 0, Math.PI * 2)
          c.fill()
        }
      }
      c.globalAlpha = 1
      motif(c, id, 512, 200, 108)
      map.needsUpdate = true
    },
    dispose: () => map.dispose(),
  }
}
