import * as T from 'three'
import type { Species } from '../pair.ts'

export function fallbackPortrait(id: Species) {
  if (id === 'bear' || id === 'raccoon') return portrait(id === 'raccoon', 'idle', 0)
  return texture(512, (c) => {
    const rabbit = id === 'rabbit',
      fur = rabbit ? '#fff3df' : '#f2b171',
      ink = '#754636'
    function oval(x: number, y: number, w: number, h: number, color: string, angle = 0) {
      c.beginPath()
      c.ellipse(x, y, w, h, angle, 0, 2 * Math.PI)
      c.fillStyle = color
      c.fill()
      c.lineWidth = 1.7
      c.strokeStyle = ink
      c.stroke()
    }
    c.translate(0, rabbit ? 0 : -16)
    for (const sign of [-1, 1]) {
      if (rabbit) {
        oval(100 + sign * 20, 42, 14, 37, fur, sign * 0.15)
        oval(100 + sign * 20, 42, 7, 26, '#ffc1ab', sign * 0.15)
      } else {
        c.fillStyle = fur
        const ear = new Path2D('M100 74 L' + (100 + sign * 42) + ' 38 L' + (100 + sign * 50) + ' 88Z')
        c.fill(ear)
        c.stroke(ear)
      }
      oval(100 + sign * 16, 180, 14, 12, fur)
      oval(100 + sign * 30, 144, 10, 19, fur, sign * -0.21)
    }
    oval(100, 148, 32, 31, rabbit ? '#ed9596' : '#dfbd89')
    oval(100, 91, 53, 42, fur)
    for (const sign of [-1, 1]) {
      oval(100 + sign * 21, 91, 5, 7, '#49251c')
      oval(100 + sign * 30, 104, 5, 2, '#ffab94')
      if (!rabbit)
        for (const y of [96, 103]) {
          c.beginPath()
          c.moveTo(100 + sign * 38, y)
          c.lineTo(100 + sign * 60, y - 2)
          c.stroke()
        }
    }
    oval(100, 99, 4, 3, '#f48984')
    c.stroke(new Path2D('M90 104 Q96 113 100 103 Q104 113 110 104'))
  })
}

export function texture(size: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.scale(size / 200, size / 200)
  ctx.lineCap = ctx.lineJoin = 'round'
  paint(ctx)
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

type Paint = string | CanvasGradient
export type Mood = 'idle' | 'blink' | 'left' | 'right' | 'read' | 'yay' | 'wave' | 'wink' | 'peek'

// A fixed pattern keeps the felt grain still across expressions and steps.
let felt: HTMLCanvasElement | undefined
function fabric() {
  if (felt) return felt
  felt = document.createElement('canvas')
  felt.width = felt.height = 96
  const c = felt.getContext('2d')!
  let seed = 100
  for (let i = 0; i < 96 * 96; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    c.fillStyle = seed % 2 ? '#ffeedc' : '#511e1a'
    c.globalAlpha = (seed / 4294967296) * 0.17
    c.fillRect(i % 96, Math.floor(i / 96), 1, 1)
  }
  return felt
}

export function portrait(r: boolean, mood: Mood, direction: number) {
  return texture(512, (c) => {
    const jump = mood === 'yay',
      reading = mood === 'read' || mood === 'peek'
    const wave = mood === 'wave' || mood === 'wink'
    const stride = mood === 'left' ? 1 : mood === 'right' ? -1 : 0
    const outline = r ? '#72434a' : '#884527',
      ink = '#462321',
      cream = '#fff1df',
      gold = '#ffca5a'
    function finish(p: Path2D, f: Paint, w = 0, s = outline) {
      c.fillStyle = f
      c.fill(p)
      if (w) {
        c.lineWidth = w
        c.strokeStyle = s
        c.stroke(p)
      }
    }
    function path(d: string, f: Paint, w = 0, s = outline) {
      finish(new Path2D(d), f, w, s)
    }
    function line(d: string, w = 2, s = ink) {
      path(d, 'transparent', w, s)
    }
    function oval(x: number, y: number, a: number, b: number, f: Paint, w = 0, angle = 0) {
      const p = new Path2D()
      p.ellipse(x, y, a, b, angle, 0, Math.PI * 2)
      finish(p, f, w)
    }
    function light(x: number, y: number, radius: number, ...colors: string[]) {
      const g = c.createRadialGradient(x, y, 0, x, y, radius)
      colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color))
      return g
    }
    function stud(x: number, y: number, a: number) {
      oval(x, y, a, a, light(x - 1, y - 1, a * 1.6, '#fff4ad', '#ec9e31', '#a95022'), 0.85)
    }
    const paws = r ? '#bd8c80' : '#e39963'
    const suit = r ? '#a93d57' : '#283350'
    const side = [-1, 1]
    if (r) {
      c.save()
      c.translate(123, 155)
      c.rotate(stride * 0.08 + (wave ? (mood === 'wink' ? -0.14 : 0.06) : 0))
      c.translate(-123, -155)
      const tail = new Path2D('M121 160 C123 135 128 89 156 96 C190 106 177 162 134 171Z')
      finish(tail, light(151, 111, 67, '#9c6761', '#634046'), 2)
      c.clip(tail)
      line('M117 116 Q155 95 181 139 M112 145 Q146 121 173 167', 13, '#cd9e94')
      c.restore()
    }

    // Overlapping rounded haunches keep the supporting foot planted under the uniform.
    if (!reading) {
      if (!r) oval(100, 158, 41, 22, light(98, 170, 29, '#f7b579', '#b4643b'), 1.7)
      for (const s of side) {
        c.save()
        c.translate(100 + s * (r ? 18 : 20), 161)
        c.rotate(stride * 0.065 + s * (jump ? -0.19 : 0))
        const lift = jump ? 5 : Math.max(0, stride * s) * 8
        c.translate(0, -lift)
        c.scale(r ? 0.96 : 1.14, 0.86)
        path(
          'M-17 -10 Q-20 4 -17 15 C-21 42 21 46 17 16 L17 -10Z',
          light(-4, 20, 26, r ? '#daaaa2' : '#f3ae70', paws, outline),
          1.8,
        )
        if (r) line('M-5 35 v-3 M4 35 v-3', 1, '#9d706a')
        c.restore()
      }
    }
    c.save()
    c.translate(100, reading ? 17 : 19)
    c.scale(1.13, reading ? 0.95 : 0.925)
    c.translate(-100, 0)
    const cloth = light(89, 115, 54, r ? '#cf6274' : '#435074', suit, r ? '#702437' : '#171f39')
    if (r) {
      path('M73 96 H127 Q137 121 132 133 L146 160 Q100 180 54 160 L68 133 Q63 120 73 96', cloth, 2)
      for (const s of side)
        for (const i of [1, 2]) {
          c.save()
          c.translate(100, 0)
          c.scale(s, 1)
          path('M' + i * 12 + ' 132 l' + (i * 5 + 2) + ' 33 l-10 0Z', '#69213976')
          c.restore()
        }
      line('M67 132 Q100 139 133 132', 2, '#78273a')
      path(
        'M53 158 Q59 153 66 158 T81 159 T99 159 T117 159 T134 159 Q143 152 148 160 Q150 167 139 168 Q129 164 123 170 Q115 175 105 169 Q97 165 89 171 Q82 176 73 168 Q68 165 61 168 Q48 168 53 158',
        cream,
        1.6,
      )
      path('M74 100 Q72 111 81 112 Q91 121 100 110 Q109 121 119 112 Q128 111 126 100', cream, 1.2)
      stud(100, 120, 3.4)
      stud(100, 129, 3.4)
    } else {
      path('M72 97 H128 Q141 117 138 150 Q100 156 62 150 Q59 117 72 97Z', cloth, 2)
      line('M100 112 V151', 1.3, '#141c32')
      c.setLineDash([2, 1.8])
      line('M63 146 Q100 152 137 146', 0.9, '#7382a5')
      c.setLineDash([])
      path('M74 101 L126 101 L112 119 L100 107 L88 119Z', cream, 1.2)
      stud(103, 124, 2.8)
      stud(103, 136, 2.8)
      line('M120 119 v5', 3, gold)
      path('M110 122 h21 q2 0 2 2 v10 q0 2 -2 2 h-21Z', '#ffe2c0', 1.1)
      c.fillStyle = ink
      c.font = 'bold 7.4px sans-serif'
      c.fillText('G-100', 111, 132)
    }
    function arm(s: number, raised: boolean) {
      c.save()
      c.translate(100 + s * 31, 111)
      c.rotate(-s * (raised ? (mood === 'wink' ? 1.65 : 2.04) : jump ? 1.54 : 0.41) + stride * 0.28)
      oval(0, 13, 11, 19, cloth, 1.5)
      oval(0, 32, 11.6, 14, light(-3, 31, 17, r ? '#f8d7bd' : '#ffc181', paws, outline), 1.5)
      if (r) line('M-3 44 v-3 M3 44 v-3', 0.9, '#976160')
      line('M-10 21 Q0 19 10 21', r ? 6 : 2.5, cream)
      if (!r) line('M-10 16 Q0 14 10 16', 2.3, cream)
      c.restore()
    }
    if (!reading) for (const s of side) if (!wave || s !== (r ? 1 : -1)) arm(s, false)

    c.save()
    c.translate(100, 99)
    c.scale(r ? 1.075 : 1.09, reading ? 1.09 : 1.19)
    c.rotate(wave ? (r ? 0.115 : -0.1) : direction * 0.035)
    c.translate(-100, -99 + (mood === 'read' ? 6 : 0))
    for (const s of side) {
      const x = 100 + s * 39
      oval(
        x,
        32,
        22,
        r ? 26 : 22,
        light(x - 4, 19, 32, r ? '#e6bcb0' : '#ffd69d', paws, outline),
        2,
        s * 0.47,
      )
      oval(x, 32, 14, r ? 19 : 13, r ? cream : '#874028', 1.4, s * 0.47)
      if (r) oval(x, 34, 9, 12, '#f4a99b', 0, s * 0.47)
    }
    const head = r
      ? 'M100 21 Q139 21 154 59 Q157 66 164 68 L159 73 L163 75 Q160 82 154 85 L156 86 Q138 108 100 108 Q62 108 44 86 L46 85 Q40 82 37 75 L41 73 L36 68 Q43 66 46 59 Q61 21 100 21Z'
      : 'M100 21 C137 21 155 53 155 75 C155 100 130 109 100 109 C70 109 45 100 45 75 C45 53 63 21 100 21Z'
    path(
      head,
      light(
        95,
        41,
        77,
        ...(r ? ['#e6c2ba', '#c89b99', '#956367'] : ['#ffce9c', '#f0ac7a', '#de8e5e', '#a95c32']),
      ),
      2,
    )
    if (r) {
      path('M83 26 Q89 20 98 23 Q96 17 89 17 Q106 9 110 25', '#d9ada5', 1.7)
    } else {
      c.setLineDash([1.4, 1.25])
      line('M100 22 V41', 1.12, '#ab6139')
      line('M51 59 Q65 22 99 24 Q138 24 150 61', 1, '#ffd7a0')
      c.setLineDash([])
    }
    c.translate(direction * 7, mood === 'read' ? 4 : 0)
    if (r) {
      path(
        'M40 71 Q49 69 62 52 C77 35 93 44 97 69 L103 69 C107 44 123 35 138 52 Q151 69 160 71 Q149 106 100 106 Q51 106 40 71',
        light(101, 62, 50, '#fff7e8', '#ffede2', '#e8c4b9'),
      )
      for (const s of side) {
        c.save()
        c.translate(100, 0)
        c.scale(s, 1)
        path('M7 72 C13 43 30 53 43 64 L56 71 Q50 88 36 82 Q19 75 7 72', '#6f4246')
        c.restore()
      }
      oval(100, 82, 17, 12, '#fff1e5')
    } else oval(100, 81, 21, 16, light(97, 74, 25, '#fffaf2', '#ffead5', '#e6b793'), 0.65)
    for (const s of side) {
      const x = 100 + s * (r ? 21 : 19)
      const bx = 100 + s * 33,
        by = r ? 83 : 76
      oval(bx, by, 12, 7, light(bx, by, 11, wave ? '#fe6a76' : '#ff9484', '#ff869100'))
      if (!r) for (const i of [-1, 0, 1]) line('M' + (bx + i * 3 - 1) + ' 78 l2 -4', 1, '#ffdfbd')
      const shut = mood === 'blink' || jump || (mood === 'wink' && (r || s === -1))
      if (shut) line('M' + (x - 7) + ' 67 q7 ' + (mood === 'blink' ? 7 : -10) + ' 14 0', 3)
      else if (mood === 'read') {
        oval(x, 69, 7, 4.3, r ? '#3a2223' : ink)
        line('M' + (x - 9) + ' 65 q9 5 18 0', 3.5)
        oval(x - 2 * s, 69, 1.45, 1.15, '#ffe0d0')
      } else if (r) {
        oval(x, 67, 10, 11.4, cream, 1)
        oval(x + direction, 67, 9.1, 10.6, light(x, 75, 14, '#edaa8b', '#934f47', '#381e24'), 1.8)
        oval(x + direction, 65, 5.8, 6.5, '#3e2428')
        oval(x - s * 2, 63, 2.7, 2.7, 'white')
        oval(x + s * 2, 73, 1.25, 1.25, '#ffd4c9')
      } else {
        oval(x, 65, 7.9, 6.2, light(x, 72, 10, '#99513c', '#4b241e', '#351919'), 1)
        line('M' + (x - 11) + ' ' + (60 - s * 0.55) + ' l22 ' + s * 1.1, 4.1)
        oval(x - s * 2, 64, 1.65, 1.55, 'white')
        line('M' + (x - 3) + ' 48 q3 -2.3 6 0', 1.7, '#9a5031')
      }
    }
    if (jump || wave) path('M93 82 Q100 98 107 82Z', '#ff7c80', 1.4)
    line('M100 78 V81 Q95 87 90 81 M100 81 Q105 87 110 81', 1.85)
    oval(100, 75, r ? 4 : 5.4, r ? 2.7 : 3.4, ink)
    oval(99, 74, 1.4, 0.7, '#ffdfce')
    c.translate(-direction * 7, mood === 'read' ? -4 : 0)
    if (r) {
      c.save()
      c.translate(52, 45)
      c.rotate(-0.46)
      path('M0 0 L-28 27 L-18 27 L-18 36 L7 6Z', '#9a3249', 1.5)
      path(
        'M0 0 Q-22 -19 -26 -5 Q-31 19 0 5 Q31 19 26 -5 Q22 -19 0 0Z',
        light(0, -9, 26, '#df7180', '#a93552', '#722135'),
        1.7,
      )
      line('M-22 6 Q-17 1 -7 3 M22 6 Q17 1 7 3', 2.6, '#752037')
      c.restore()
      for (let i = 0; i <= 14; i++) {
        const a = (i * Math.PI) / 14
        stud(49 + 5 * Math.cos(a), 50 + 14 * Math.sin(a) - 2 * Math.cos(a), 1.44)
      }
      oval(52, 46, 7, 8.7, '#ffda76', 1.75)
      oval(52, 46, 5.6, 7, '#b9652c')
      path('M52 39 L53.5 44.5 58 46 53.5 47.5 52 53 50.5 47.5 46 46 50.5 44.5Z', '#fff6bc')
      stud(48, 65, 2)
      path('M48 67 L53 74 48 82 43 74Z', '#ff98a1', 1.2, '#a35748')
      path('M48 67 L48 74 43 74Z', '#fff2da')
      line('M43 74 H53 M48 67 V82', 0.75, cream)
    }
    c.restore()
    if (wave) arm(r ? 1 : -1, true)
    c.restore()
    if (reading) {
      for (const s of side) {
        const x = 100 + s * 27
        oval(x, 175, 16, 17, paws, 1.9)
        oval(x, 180, r ? 7 : 10, r ? 6 : 9, r ? '#854f53' : '#954929')
        if (r) for (const i of [-1, 0, 1]) oval(x + i * 6, 171 + Math.abs(i) * 2, 2.5, 2.9, '#854f53')
      }
      path(
        'M100 137 Q82 129 64 130 L66 162 Q85 161 100 169 Q115 161 134 162 L136 130 Q118 129 100 137Z',
        r ? '#a5475b' : '#397d7a',
        2,
      )
      line('M67 132 Q86 132 100 139 Q114 132 133 132 M100 139 V167', 2.3, cream)
      for (const s of side) oval(100 + s * 34, 151, 10, 10, paws, 2)
    }
    c.save()
    c.resetTransform()
    c.globalCompositeOperation = 'source-atop'
    c.globalAlpha = r ? 0.23 : 0.84
    c.fillStyle = c.createPattern(fabric(), 'repeat')!
    c.fillRect(0, 0, c.canvas.width, c.canvas.height)
    c.restore()
  })
}

export function symbol(note = false) {
  return texture(128, (c) => {
    c.lineWidth = 14
    c.strokeStyle = '#fff8f1'
    const p = new Path2D(
      note
        ? 'M75 130 V50 L163 28 V124 C163 166 96 168 113 131 Q122 115 145 119 V65 L93 78 V142 C93 187 25 188 40 151 Q48 133 75 130Z'
        : 'M100 174 C-49 80 53 -3 100 58 C147 -3 249 80 100 174Z',
    )
    c.stroke(p)
    c.fillStyle = note ? '#ffb032' : '#ff5274'
    c.fill(p)
    if (!note) {
      c.strokeStyle = '#ffdfdc'
      c.lineWidth = 11
      c.stroke(new Path2D('M44 79 Q44 59 61 57'))
    }
  })
}
