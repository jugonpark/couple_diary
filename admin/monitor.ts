import type { Target } from './status.ts'

export function monitor(
  probe: (target: Target) => Promise<string[]>,
  record: (event: string, actor: string, target: Target, status: number, detail: { reason: string }) => void,
) {
  const last = new Map<Target, { at: number; warnings: string[] }>()
  const pending = new Map<Target, Promise<string[]>>()
  function check(target: Target, force = false) {
    const running = pending.get(target)
    if (running) return running
    const prior = last.get(target)
    if (!force && prior && Date.now() - prior.at < 60000) return Promise.resolve(prior.warnings)
    const task = Promise.resolve()
      .then(() => probe(target))
      .catch(() => ['자동 점검 실패'])
      .then((warnings) => {
        for (const reason of warnings)
          if (!prior?.warnings.includes(reason)) record('incident', 'monitor', target, 503, { reason })
        for (const reason of prior?.warnings ?? [])
          if (!warnings.includes(reason)) record('recovery', 'monitor', target, 200, { reason })
        last.set(target, { at: Date.now(), warnings })
        return warnings
      })
      .finally(() => pending.delete(target))
    pending.set(target, task)
    return task
  }
  return { check }
}
