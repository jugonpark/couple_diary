import { useCallback, useEffect, useRef, useState } from 'react'
import type { Role } from '../pair.ts'
import type { Room } from '../shop/interior.ts'
import type { Home, HomeChange } from './home.ts'
import {
  decodeStep,
  encodeStep,
  locationsEqual,
  resolveRoleLocation,
  resolveSpawn,
  safeInitialLocation,
} from './homeZone.ts'
import type { Destination, Location, Phase, Point, Scope } from './sceneContract.ts'

export type DoorTransitionOverlay = {
  label: string
  kind: 'room' | 'out' | 'in'
} | null

type ScopeState = {
  location: Location
  anchors: [Point | null, Point | null]
}

const initialScope = (): ScopeState => ({
  location: safeInitialLocation(),
  anchors: [null, null],
})

export function useHomeNavigation({
  scope,
  role,
  home,
  commitStep,
  onBlocked,
}: {
  scope: Scope
  role: Role
  home: Home
  commitStep: (change: Extract<HomeChange, { type: 'step' }>, target: Destination) => Promise<boolean>
  onBlocked: (reason: string) => void
}) {
  const [byScope, setByScope] = useState<Record<Scope, ScopeState>>(() => ({
    personal: {
      location: safeInitialLocation(),
      // On first launch / refresh, start personal role safely indoors without overwriting legacy stored yard steps.
      anchors: [
        resolveSpawn(safeInitialLocation(), 0, home) ?? { x: -0.5, z: 2.95 },
        null,
      ],
    },
    shared: initialScope(),
    visit: initialScope(),
  }))
  const [phase, setPhase] = useState<Phase>('idle')
  const [overlay, setOverlay] = useState<DoorTransitionOverlay>(null)

  const lockRef = useRef(false)
  const genRef = useRef(0)
  const timerRef = useRef<number | undefined>(undefined)

  useEffect(
    () => () => {
      genRef.current++
      lockRef.current = false
      window.clearTimeout(timerRef.current)
    },
    [],
  )

  const current = byScope[scope]

  // Keep shared scope aligned with server-approved role location whenever idle and not editing.
  useEffect(() => {
    if (scope !== 'shared' || lockRef.current) return
    const resolved = resolveRoleLocation(home, role)
    setByScope((prev) => {
      if (locationsEqual(prev.shared.location, resolved)) return prev
      return {
        ...prev,
        shared: { location: resolved, anchors: [null, null] },
      }
    })
  }, [
    scope,
    role,
    home.steps?.[role]?.room,
    home.steps?.[role]?.x,
    home.steps?.[role]?.z,
    home.activities?.[role],
    home.expanded,
  ])

  // If house shrinks or room becomes invalid, fall back cleanly to indoor living in memory.
  useEffect(() => {
    if (current.location.zone === 'indoor' && !home.expanded && current.location.room !== 'living') {
      setByScope((prev) => ({
        ...prev,
        [scope]: { ...prev[scope], location: safeInitialLocation() },
      }))
    }
  }, [scope, current.location.zone, current.location.room, home.expanded])

  const cancelPending = useCallback(() => {
    genRef.current++
    lockRef.current = false
    window.clearTimeout(timerRef.current)
    setPhase('idle')
    setOverlay(null)
  }, [])

  const clearAnchor = useCallback(
    (targetRole: Role) => {
      setByScope((prev) => {
        const nextAnchors: [Point | null, Point | null] = [...prev[scope].anchors]
        if (!nextAnchors[targetRole]) return prev
        nextAnchors[targetRole] = null
        return { ...prev, [scope]: { ...prev[scope], anchors: nextAnchors } }
      })
    },
    [scope],
  )

  const requestMove = useCallback(
    async (
      targetLocation: Location,
      opts?: {
        label?: string
        kind?: 'room' | 'out' | 'in'
        fromRoom?: Room
        disabledReason?: string
        onSuccess?: () => void
      },
    ): Promise<boolean> => {
      if (lockRef.current) return false
      if (opts?.disabledReason) {
        onBlocked(opts.disabledReason)
        return false
      }
      const otherRole = (1 - role) as Role
      const otherDecoded = decodeStep(home.steps?.[otherRole], !!home.expanded)
      const otherPoint =
        otherDecoded &&
        otherDecoded.zone === targetLocation.zone &&
        otherDecoded.room === targetLocation.room
          ? { x: otherDecoded.x, z: otherDecoded.z }
          : null

      const destination = resolveSpawn(targetLocation, role, home, {
        fromRoom: opts?.fromRoom,
        otherPoint,
      })
      if (!destination) {
        onBlocked('도착할 빈 자리가 없어요. 문 앞 가구나 소품을 조금 옮겨 주세요.')
        return false
      }

      const reduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const gen = ++genRef.current
      lockRef.current = true
      setPhase('leaving')
      const kind =
        opts?.kind ??
        (targetLocation.zone === 'outdoor'
          ? 'out'
          : current.location.zone === 'outdoor'
            ? 'in'
            : 'room')
      const label =
        opts?.label ??
        (kind === 'out'
          ? '마당으로 나가는 중…'
          : kind === 'in'
            ? '집 안으로 들어가는 중…'
            : '방을 옮기는 중…')
      if (!reduced) setOverlay({ label, kind })

      if (!reduced) {
        await new Promise<void>((resolve) => {
          timerRef.current = window.setTimeout(resolve, 180)
        })
      }
      if (gen !== genRef.current) return false

      setPhase('waiting')
      let ok = true
      if (scope !== 'visit') {
        try {
          ok = await commitStep(encodeStep(destination), destination)
        } catch {
          ok = false
        }
      }
      if (gen !== genRef.current) return false

      if (!ok) {
        lockRef.current = false
        setPhase('idle')
        setOverlay(null)
        return false
      }

      setPhase('entering')
      setByScope((prev) => {
        const nextAnchors: [Point | null, Point | null] =
          scope === 'visit'
            ? [
                role === 0 ? { x: destination.x, z: destination.z } : prev[scope].anchors[0],
                role === 1 ? { x: destination.x, z: destination.z } : prev[scope].anchors[1],
              ]
            : [null, null]
        return {
          ...prev,
          [scope]: {
            location:
              destination.zone === 'outdoor'
                ? { zone: 'outdoor', room: 'living' }
                : { zone: 'indoor', room: destination.room },
            anchors: nextAnchors,
          },
        }
      })
      opts?.onSuccess?.()

      if (reduced) {
        lockRef.current = false
        setPhase('idle')
        setOverlay(null)
      } else {
        timerRef.current = window.setTimeout(() => {
          if (gen !== genRef.current) return
          lockRef.current = false
          setPhase('idle')
          setOverlay(null)
        }, 260)
      }
      return true
    },
    [scope, role, home, current.location.zone, commitStep, onBlocked],
  )

  const requestDoor = useCallback(
    (
      _source: 'mesh' | 'button',
      opts?: { disabledReason?: string; onSuccess?: () => void },
    ) => {
      const target: Location =
        current.location.zone === 'indoor'
          ? { zone: 'outdoor', room: 'living' }
          : { zone: 'indoor', room: 'living' }
      return requestMove(target, {
        kind: target.zone === 'outdoor' ? 'out' : 'in',
        label:
          scope === 'visit'
            ? target.zone === 'outdoor'
              ? '마당을 구경하는 중…'
              : '실내로 들어가는 중…'
            : target.zone === 'outdoor'
              ? '마당으로 나가는 중…'
              : '집 안으로 들어가는 중…',
        disabledReason: opts?.disabledReason,
        onSuccess: opts?.onSuccess,
      })
    },
    [current.location.zone, scope, requestMove],
  )

  const requestRoom = useCallback(
    (nextRoom: Room, opts?: { disabledReason?: string; label?: string }) => {
      if (!home.expanded && nextRoom !== 'living') return Promise.resolve(false)
      if (current.location.zone === 'indoor' && current.location.room === nextRoom) {
        return Promise.resolve(true)
      }
      return requestMove(
        { zone: 'indoor', room: nextRoom },
        {
          kind: current.location.zone === 'outdoor' ? 'in' : 'room',
          fromRoom: current.location.zone === 'indoor' ? current.location.room : undefined,
          label: opts?.label,
          disabledReason: opts?.disabledReason,
        },
      )
    },
    [home.expanded, current.location, requestMove],
  )

  const focusRoom = useCallback(
    (nextRoom: Room) => {
      if (!home.expanded && nextRoom !== 'living') return
      setByScope((prev) => {
        const nextLoc: Location = { zone: 'indoor', room: nextRoom }
        const same = locationsEqual(prev[scope].location, nextLoc)
        const hasAnchor = prev[scope].anchors[0] !== null || prev[scope].anchors[1] !== null
        if (same && !hasAnchor) return prev
        return {
          ...prev,
          [scope]: { location: nextLoc, anchors: [null, null] },
        }
      })
    },
    [scope, home.expanded],
  )

  const forcePersonalIndoor = useCallback(() => {
    cancelPending()
    const safePt = resolveSpawn(safeInitialLocation(), 0, home) ?? { x: -0.5, z: 2.95 }
    setByScope((prev) => ({
      ...prev,
      personal: {
        location: safeInitialLocation(),
        anchors: [{ x: safePt.x, z: safePt.z }, null],
      },
      visit: initialScope(),
    }))
  }, [cancelPending, home])

  return {
    location: current.location,
    zone: current.location.zone,
    room: current.location.room,
    anchors: current.anchors,
    phase,
    busy: phase !== 'idle',
    overlay,
    requestDoor,
    requestRoom,
    requestMove,
    focusRoom,
    clearAnchor,
    cancelPending,
    forcePersonalIndoor,
  }
}
