// Explicit opt-in. Numbers stay in this page and disappear on reload.
export function installMeter() {
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = '60초 측정'
  button.style.cssText =
    'position:fixed;right:8px;top:calc(env(safe-area-inset-top) + 76px);z-index:9999;background:#173848;color:white;font:14px sans-serif;line-height:1.5;padding:8px 12px;min-height:44px;border-radius:12px;max-width:90vw;white-space:pre-line;pointer-events:auto'
  // The home screen is a native modal. Nodes outside it are inert even with a high z-index.
  function attach() {
    const host = Array.from(document.querySelectorAll('dialog[open]')).at(-1) ?? document.body
    if (button.parentNode !== host) host.append(button)
  }
  attach()
  new MutationObserver(attach).observe(document.body, {
    subtree: true, childList: true, attributeFilter: ['open'],
  })
  let first = 0
  let stop: (() => void) | undefined
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (!first && e.target !== button) first = Math.round(performance.now())
    },
    true,
  )
  button.onclick = () => {
    if (stop) {
      stop()
      return
    }
    const start = performance.now()
    let previous = start,
      id = 0,
      inputs = 0,
      worst = 0
    const times: number[] = []
    const input = (event: PointerEvent) => {
      if (event.target === button) return
      inputs++
      const delay = performance.now() - event.timeStamp
      if (delay >= 0) worst = Math.max(worst, delay)
    }
    function finish(message: string) {
      cancelAnimationFrame(id)
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pointerdown', input, true)
      stop = undefined
      button.textContent = message + '\n60초 다시 측정'
    }
    function hide() {
      if (document.hidden) finish('화면 숨김으로 중단')
    }
    function frame(now: number) {
      if (now > previous) {
        times.push(now - previous)
        previous = now
      }
      if (now - start < 60000) {
        id = requestAnimationFrame(frame)
        return
      }
      times.sort((a, b) => a - b)
      finish(
        '첫 조작 ' +
          (first ? first + ' ms' : '미측정') +
          ' · ' +
          times.length +
          ' 프레임\n평균 ' +
          ((now - start) / times.length).toFixed(1) +
          ' ms · P95 ' +
          times[Math.ceil(times.length * 0.95) - 1].toFixed(1) +
          ' ms\n최대 ' +
          times[times.length - 1].toFixed(1) +
          ' ms · 입력 ' +
          inputs +
          '회' +
          (inputs ? ' · 최대 지연 ' + worst.toFixed(1) + ' ms' : ''),
      )
    }
    button.textContent = '측정 중 · 중단'
    stop = () => finish('측정 취소')
    window.addEventListener('pointerdown', input, true)
    document.addEventListener('visibilitychange', hide)
    id = requestAnimationFrame(frame)
  }
}
