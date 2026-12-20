import type { Profiles } from '../pair'
import { isHeart, type HeartMood } from '../reflections'
import { deviceKey, viewer } from '../account'

export function Meadow({ profiles }: { profiles: Profiles }) {
  return (
    <div className="meadow" aria-hidden>
      <svg viewBox="0 0 360 102" preserveAspectRatio="none">
        <path fill="#ffe3a2" d="M255 19a18 18 0 1 0 36 0a18 18 0 1 0-36 0" />
        <path
          fill="#fffdf6"
          d="M15 35q0-9 12-9q4-22 22-9q9-2 13 9q9 0 11 9ZM274 34q2-9 14-8q10-26 27-7q17-1 19 15Z"
        />
        <path fill="#c1d8aa" d="M0 48Q55 33 137 70T360 48V102H0Z" />
        <path fill="#a1c4a1" d="M0 72Q61 48 140 76Q227 97 284 67T360 58V102H0Z" />
        <path fill="#dbe3aa" d="M0 75Q71 60 176 74T360 72V102H0Z" />
        <path fill="#bfd48e" d="M0 84Q65 68 172 95Q317 62 360 86V102H0Z" />
        {[12, 42, 79, 102, 267, 293, 325, 348].map((x, i) => (
          <g key={x} transform={'translate(' + x + ',' + (i % 3 === 1 ? 87 : 69 + (i % 4) * 4) + ')'}>
            <path d="M0 12V0M0 10q-7 0-7-6q7 0 7 6" stroke="#79a476" fill="#79a476" strokeWidth="1.5" />
            {[0, 72, 144, 216, 288].map((a) => (
              <ellipse
                key={a}
                transform={'rotate(' + a + ')'}
                cy="-4"
                rx="2.6"
                ry="3.6"
                fill={i % 3 ? '#fffefa' : '#ffb4ae'}
              />
            ))}
            <circle r="2.5" fill="#ffbd55" />
          </g>
        ))}
        <path
          d="M100 25q4-5 8 1q3-7 9-4m180 24q5-5 8 1q4-6 8-4"
          stroke="#a08c77"
          strokeWidth="1.7"
          strokeLinecap="round"
          fill="none"
        />
      </svg>
      {profiles.map((p, i) => (
        <img key={i} alt="" src={'/characters/motion/' + p.species + '-read.webp'} />
      ))}
    </div>
  )
}

const faces = {
  기쁨: ['#ffd37c', 'M8 13q2-4 4 0m6 0q2-4 4 0', 'M10 17h10q-5 11-10 0Z'],
  좋음: ['#ffdf87', '', 'M11 17q4 6 8 0'],
  보통: ['#f3dea9', '', 'M13 18h4'],
  설렘: ['#ffb9bc', 'M10 15l-3-3q-1-4 3-2q4-2 3 2ZM20 15l-3-3q-1-4 3-2q4-2 3 2Z', 'M12 18q3 4 6 0'],
  걱정: ['#d5c5ef', 'M8 11l4-2m6 0 4 2', 'M12 20q3-4 6 0'],
  슬픔: ['#b6dbf1', 'M8 12l4-1m6 0 4 1', 'M12 20q3-4 6 0'],
  화남: ['#ffab8e', 'M8 9l5 3m4 0 5-3', 'M12 20q3-4 6 0'],
  피곤: ['#d3d9f6', 'M8 14h4m6 0h4', 'M13 19a2 2 0 1 0 4 0a2 2 0 1 0-4 0'],
  지침: ['#c2ddcf', 'M8 12l4 2-4 1m14-3-4 2 4 1', 'M11 20q2-3 4-1t4-1'],
}
export function MoodFace({ mood }: { mood: HeartMood }) {
  const [color, eyes, mouth] = faces[mood]
  return (
    <svg aria-hidden viewBox="0 0 30 30" width="29" height="29" fill="#69443a">
      <circle cx="15" cy="15" r="13.6" fill={color} stroke="#845339" strokeOpacity=".24" />
      <path
        d="M6 10Q9 4 15 4"
        stroke="#fff"
        strokeOpacity=".56"
        strokeWidth="2"
        fill="none"
        strokeLinecap="round"
      />
      {[7, 23].map((x) => (
        <ellipse key={x} cx={x} cy="17" rx="3" ry="1.8" fill="#fa817c" opacity=".55" />
      ))}
      {(!eyes || ['화남', '걱정'].includes(mood)) &&
        [10, 20].map((x) => <ellipse key={x} cx={x} cy="14" rx="1.3" ry="1.7" />)}
      <g stroke="#69443a" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <path d={eyes || undefined} {...(mood === '설렘' ? { stroke: '#d65165', fill: '#d65165' } : {})} />
        <path d={mouth} fill={['기쁨', '피곤'].includes(mood) ? '#aa5347' : 'none'} />
      </g>
      {mood === '슬픔' && <path d="M21 13q-6 8 0 8q5 0 0-8" fill="#448fd3" />}
    </svg>
  )
}

export const draftKey = (day: string, shared: boolean) =>
  deviceKey('journal-draft:' + (shared ? 'pair-' + (viewer?.room ?? 'local') : 'personal') + ':' + day)
export function draftFor(key: string) {
  try {
    const d = JSON.parse(sessionStorage.getItem(key) ?? 'null')
    if (d && typeof d.text === 'string' && typeof d.time === 'string')
      return {
        text: d.text.slice(0, 1800) as string,
        time: d.time as string,
        mood: isHeart(d.mood) ? d.mood : null,
        kind: d.kind === '약속' ? ('약속' as const) : ('일기' as const),
      }
  } catch {}
  return { text: '', time: '', mood: null, kind: '일기' as const }
}
