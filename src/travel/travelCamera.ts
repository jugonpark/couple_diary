import * as T from 'three'
import { periodOf, type SkyEvent } from './celestial'
import { paintBody } from '../eventArt'
import { moonPath, skyEvents } from './skyEvents'
import type { createPaper, poseLibrary } from '../characters/paper'
import type { createAccessories } from '../characters/accessories'
import type { Species } from '../pair'

type Pose = 'heart' | 'wave' | 'jump'
export type PhotoPose = [Pose, Pose]
type Subject = {
  paper: ReturnType<typeof createPaper> | null
  gear: ReturnType<ReturnType<typeof createAccessories>['actor']>
  button: HTMLButtonElement
  species: Species
}
// Pose only for the offscreen exposure. The next animation frame resumes the walk.
export function frameCouple(
  camera: T.OrthographicCamera,
  poses: ReturnType<typeof poseLibrary>,
  actors: Subject[],
  pose: PhotoPose,
  wide: boolean,
  tint: number,
  shoot: (cam: T.OrthographicCamera) => string,
) {
  if (
    !actors.every((a, i) => a.paper?.root.visible && a.gear.ready() && poses.get(a.species + '-' + pose[i]))
  )
    return null
  const [a, b] = actors.map((a) => a.paper!.root.position.clone())
  const center = a.clone().lerp(b, 0.5)
  const delta = a.clone().sub(b).applyQuaternion(camera.quaternion.clone().invert())
  const width = Math.max(wide ? 10 : 4.7, Math.abs(delta.x) + 2.65, ((Math.abs(delta.y) + 3.25) * 640) / 538)
  const cam = camera.clone()
  cam.zoom = 1
  cam.left = -width / 2
  cam.right = width / 2
  cam.top = (width * 269) / 640
  cam.bottom = -cam.top
  center.y += wide ? 2.05 : 1.24
  cam.position.copy(center).addScaledVector(cam.getWorldDirection(new T.Vector3()), -24)
  cam.updateProjectionMatrix()
  try {
    actors.forEach(({ paper, gear, species, button }, i) => {
      const doll = paper!,
        pos = i ? b : a
      const { art, motion, lift } = doll.update({
        pose: pose[i],
        time: 1,
        dt: 0.2,
        moving: false,
        heading: 0,
        focus: false,
        scale: 1,
        greeting: -1,
        jump: pose[i] === 'jump' ? 0.72 : 0,
      })
      doll.root.position.y = pos.y + lift
      gear.animate(doll, doll.cutout, species, art, motion, i ? 1 : -1, pos.x, pos.z, tint, button)
    })
    return shoot(cam)
  } finally {
    actors[0].paper!.root.position.copy(a)
    actors[1].paper!.root.position.copy(b)
  }
}

// The island sky and ocean normally live behind the transparent WebGL canvas.
export function nightPrint(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  camera: T.OrthographicCamera,
  gold: boolean,
  day: string,
  event?: SkyEvent,
) {
  const c = document.createElement('canvas')
  c.width = 640
  c.height = 538
  const ctx = c.getContext('2d')!,
    sky = ctx.createLinearGradient(0, 0, 0, 538)
  ;['#191a43', '#564782', '#ecacac', '#526498', '#164469'].forEach((v, i) =>
    sky.addColorStop([0, 0.32, 0.51, 0.515, 1][i], v),
  )
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, 640, 538)
  ctx.fillStyle = '#ffefcb'
  for (let i = 0; i < 95; i++) ctx.fillRect((i * 137) % 640, (i * i * 31) % 268, 2, 2)
  if (event) {
    paintBody(ctx, event, event.body === 'comet' ? 218 : 320, 90, 56)
  } else {
    ctx.save()
    ctx.translate(509, 63)
    ctx.scale(0.56, 0.56)
    ctx.fill(new Path2D(moonPath(skyEvents(day).phase)))
    ctx.restore()
    for (let i = 0; i < 6; i++) {
      const x = 85 + i * 95,
        y = 42 + ((i * 53) % 160)
      const glow = ctx.createLinearGradient(x, y, x + 80, y - 42)
      glow.addColorStop(0, gold ? '#ffe082' : '#fff4ea')
      glow.addColorStop(1, 'transparent')
      ctx.strokeStyle = glow
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + 80, y - 42)
      ctx.stroke()
    }
  }
  const size = renderer.getSize(new T.Vector2()),
    ratio = renderer.getPixelRatio()
  try {
    renderer.setPixelRatio(1)
    renderer.setSize(640, 538, false)
    renderer.render(scene, camera)
    if (event) {
      ctx.drawImage(renderer.domElement, 0, 105)
      ctx.fillStyle = '#ffedc3'
      ctx.font = 'bold 18px sans-serif'
      ctx.fillText(event.day.replaceAll('-', '.') + ' · ' + periodOf(event, day), 18, 30)
    } else ctx.drawImage(renderer.domElement, 0, 0)
    return c.toDataURL('image/webp', 0.82)
  } finally {
    renderer.setPixelRatio(ratio)
    renderer.setSize(size.x, size.y, false)
  }
}
