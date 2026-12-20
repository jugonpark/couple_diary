import { limit, type Point, type Role } from '../pair.ts'

const bindings: Record<string, Point> = {
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
}

export function direction(held: Set<string>): Point {
  let x = 0,
    y = 0
  for (const code of held) {
    x += bindings[code][0]
    y += bindings[code][1]
  }
  x = Math.sign(x)
  y = Math.sign(y)
  const size = Math.max(1, Math.hypot(x, y))
  return [x / size, y / size]
}

// Keep a little room for the other paper cutout, including when it stands at the edge.
export function destination(point: Point, other: Point, from: Point, stage: number, stamps = 0): Point {
  const target = limit(point, stage, stamps)
  if (Math.hypot(target[0] - other[0], (target[1] - other[1]) * 0.65) >= 1.1) return target
  const side = Math.sign(from[0] - other[0]) || Math.sign(target[0] - other[0]) || 1
  const near = limit([other[0] + side * 1.1, target[1]], stage, stamps)
  if (Math.abs(near[0] - other[0]) >= 1.05) return near
  return limit([other[0] - side * 1.1, target[1]], stage, stamps)
}

type Actions = {
  allowed: () => boolean
  paired: () => Role | undefined
  select: (role: Role | null) => void
  nudge: (delta: Point, distance: number, run: boolean) => void
  drag: (role: Role, offset: Point, first: boolean) => void
  stop: () => void
  quick: (code: string) => void
}

export function bindMovement(controls: HTMLElement, actions: Actions) {
  const events = new AbortController()
  const options = { signal: events.signal }
  const held = new Set<string>()
  let shift = false
  let delay = 0
  let pointer: { id: number; role: Role; x: number; y: number; active: boolean } | null = null
  let swallow: HTMLButtonElement | null = null
  const blocked = () =>
    !actions.allowed() ||
    document.hidden ||
    !!document.querySelector(
      'dialog[open], :popover-open, input:focus, textarea:focus, select:focus, [contenteditable]:focus',
    )
  function reset() {
    if (held.size || pointer?.active) actions.stop()
    held.clear()
    pointer = null
    shift = false
    delay = 0
  }
  function advance(dt: number) {
    if (!held.size && !pointer) return
    if (blocked()) return reset()
    if (!held.size) return
    delay -= dt
    if (delay > 0) return
    const paired = actions.paired() !== undefined
    const step = paired ? 0.12 : Math.max(dt, 0.045)
    const d = direction(held)
    if (d[0] || d[1]) actions.nudge(d, (shift ? 4.1 : 2.55) * step, shift)
    delay = paired ? 0.12 : 0
  }
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || e.isComposing || blocked()) return
      // React may already have removed the form on Escape before the event reaches document.
      if (
        e.target instanceof Element &&
        e.target.closest('input, textarea, select, [contenteditable], dialog[open], :popover-open')
      )
        return
      if (actions.paired() === undefined && ['Digit1', 'Digit2', 'Escape'].includes(e.code)) {
        if (e.repeat) return
        if (e.target instanceof HTMLButtonElement && e.target.closest('.drive')) e.target.blur()
        reset()
        actions.select(e.code === 'Escape' ? null : e.code === 'Digit1' ? 0 : 1)
        return
      }
      shift = e.shiftKey
      if (!e.repeat && (e.code === 'KeyE' || e.code === 'KeyH')) {
        actions.quick(e.code)
        return
      }
      if (!Object.hasOwn(bindings, e.code)) return
      e.preventDefault()
      if (e.repeat || pointer || held.has(e.code)) return
      held.add(e.code)
      // A quick tap must be visible even if down and up arrive between rendered frames.
      if (held.size === 1) {
        const paired = actions.paired() !== undefined
        actions.nudge(direction(held), paired ? 0.42 : 0.24, shift)
        delay = paired ? 0.12 : 0
      } else delay = 0
    },
    options,
  )
  document.addEventListener(
    'keyup',
    (e) => {
      shift = e.shiftKey
      if (held.delete(e.code) && !held.size && delay <= 0) actions.stop()
    },
    options,
  )
  window.addEventListener('blur', reset, options)
  document.addEventListener('visibilitychange', reset, options)
  document.addEventListener(
    'focusin',
    () => {
      if (blocked()) reset()
    },
    options,
  )
  const buttons = controls.querySelectorAll('button')
  buttons.forEach((button, i) => {
    button.addEventListener(
      'pointerdown',
      (e) => {
        swallow = null
        if (!e.isPrimary || e.button !== 0 || blocked() || (actions.paired() ?? i) !== i) return
        reset()
        pointer = { id: e.pointerId, role: i as Role, x: e.clientX, y: e.clientY, active: false }
        button.setPointerCapture(e.pointerId)
      },
      options,
    )
    button.addEventListener(
      'pointermove',
      (e) => {
        if (!pointer || pointer.id !== e.pointerId || blocked()) return
        const offset: Point = [e.clientX - pointer.x, e.clientY - pointer.y]
        if (!pointer.active && Math.hypot(...offset) < 8) return
        const first = !pointer.active
        pointer.active = true
        swallow = button
        actions.drag(pointer.role, offset, first)
      },
      options,
    )
    button.addEventListener(
      'lostpointercapture',
      (e) => {
        if (pointer?.id === e.pointerId) pointer = null
      },
      options,
    )
    button.addEventListener('pointercancel', reset, options)
    button.addEventListener(
      'click',
      (e) => {
        if (swallow === button && e.detail) {
          e.preventDefault()
          e.stopPropagation()
          swallow = null
        }
      },
      options,
    )
  })
  return { advance, reset, dispose: () => events.abort() }
}
