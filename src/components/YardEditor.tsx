import { useState } from 'react'
import { Flower2, Mailbox, Armchair, Lamp, RotateCw, Archive } from 'lucide-react'
import { initialYard, yardLayout, type YardSpot } from '../home/yard'
import { decor } from '../spaces'
import type { Home } from '../home/home'

const icons = [Flower2, Mailbox, Armchair, Lamp]
export type Decorate = (index: number, spot?: YardSpot) => void
export function YardEditor({
  home,
  decorate,
  disabled,
}: {
  home: Home
  decorate: Decorate
  disabled: boolean
}) {
  const [selected, select] = useState(0)
  const [hint, report] = useState('')
  const spots = home.yardSpots ?? initialYard
  const mask = home.yard ?? 3
  const active = !!(mask & (1 << selected))
  const spot = spots[selected]
  function place(next: YardSpot) {
    if (disabled) return
    try {
      yardLayout(
        spots.map((s, i) => (i === selected ? next : s)),
        mask | (1 << selected),
      )
      report('')
      decorate(selected, next)
    } catch (error) {
      report((error as Error).message)
    }
  }
  return (
    <>
      <p>소품을 고른 뒤 지도에서 놓을 자리를 눌러 주세요.</p>
      <div className="yard-choices">
        {decor.map((name, i) => {
          const Icon = icons[i]
          const visible = !!(mask & (1 << i))
          return (
            <button
              key={name}
              className="m-secondary"
              disabled={disabled}
              aria-pressed={visible}
              data-chosen={selected === i}
              onClick={() => {
                select(i)
                report('')
                if (!visible) {
                  try {
                    yardLayout(spots, mask | (1 << i))
                    decorate(i)
                  } catch {
                    report('빈 잔디를 눌러 새 자리를 골라 주세요.')
                  }
                }
              }}
            >
              <Icon />
              {name}
            </button>
          )
        })}
      </div>
      <button
        aria-label="마당 배치 지도"
        className="yard-map"
        disabled={disabled}
        onClick={(e) => {
          const box = e.currentTarget.getBoundingClientRect()
          const x = e.detail ? (e.clientX - box.left) / box.width : 0.7
          const z = e.detail ? (e.clientY - box.top) / box.height : 0.5
          place({ ...spot, x: Math.round((x * 16 - 8) * 4) / 4, z: Math.round((z * 13 + 3.5) * 4) / 4 })
        }}
        onKeyDown={(e) => {
          const step: Record<string, number[]> = {
            ArrowLeft: [-1, 0],
            ArrowRight: [1, 0],
            ArrowUp: [0, -1],
            ArrowDown: [0, 1],
          }
          if (!step[e.key]) return
          e.preventDefault()
          const [x, z] = step[e.key]
          place({ ...spot, x: spot.x + x * 0.5, z: spot.z + z * 0.5 })
        }}
      >
        <span>집</span>
        {spots.map(({ x, z, turn }, i) => {
          const Icon = icons[i]
          return mask & (1 << i) ? (
            <i
              key={i}
              data-chosen={i === selected}
              style={{
                left: ((x + 8) / 16) * 100 + '%',
                top: ((z - 3.5) / 13) * 100 + '%',
                transform: 'translate(-50%,-50%) rotate(' + turn * 90 + 'deg)',
              }}
            >
              <Icon size={18} />
            </i>
          ) : null
        })}
      </button>
      <div className="yard-choices">
        <button
          className="m-secondary"
          disabled={!active || disabled}
          onClick={() => place({ ...spot, turn: (spot.turn + 1) % 4 })}
        >
          <RotateCw />
          90° 회전
        </button>
        <button
          className="m-secondary"
          disabled={!active || disabled}
          onClick={() => {
            report('')
            decorate(selected)
          }}
        >
          <Archive />
          보관하기
        </button>
      </div>
      <p role="status">
        {hint || decor[selected] + ' · ' + (active ? spot.turn * 90 + '° · 자동 저장' : '보관 중')}
      </p>
    </>
  )
}
