export function collectPinkStars(run, a, b) {
  run(a, 'sync', { tripStop: 0 })
  run(b, 'sync', { tripStop: 1 })
  for (const token of [a, b]) run(token, 'redeemPassport', { milestone: 0 })
}
