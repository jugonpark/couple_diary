// A short music-box loop. Each listener starts playback locally by choice.
export function playRadio() {
  const ctx = new AudioContext()
  const tune = [392, 494, 587, 659, 587, 494, 440, 0, 330, 392, 494, 587, 523, 494, 392, 0]
  let beat = 0
  const tick = () => {
    const hz = tune[beat++ % tune.length]
    if (!hz) return
    const voice = ctx.createOscillator(),
      volume = ctx.createGain(),
      t = ctx.currentTime
    voice.frequency.value = hz
    volume.gain.setValueAtTime(0, t)
    volume.gain.linearRampToValueAtTime(0.055, t + 0.025)
    volume.gain.exponentialRampToValueAtTime(0.0001, t + 0.92)
    voice.connect(volume).connect(ctx.destination)
    voice.start(t)
    voice.stop(t + 1)
  }
  tick()
  const timer = window.setInterval(tick, 375)
  return () => {
    clearInterval(timer)
    void ctx.close()
  }
}
