import { useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Check, House, Sparkles } from 'lucide-react'
import { animals, defaultProfile, species, validProfile, type Species } from '../pair'
import { artwork } from '../characters/paper'
import './SoloOnboarding.css'

export type SoloOnboardingProps = {
  initialSpecies: Species
  initialNickname: string
  onComplete: (profile: { species: Species; nickname: string }) => boolean
}

const MAX_NICKNAME_LENGTH = 12
const CONTROL_CHAR_PATTERN = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/

const speciesTaglines: Record<Species, string> = {
  bear: '포근하고 든든한 곰',
  raccoon: '호기심 많은 라쿤',
  rabbit: '다정하고 포슬한 토끼',
  cat: '차분하고 사랑스러운 고양이',
}

function normalizeSpecies(value: Species): Species {
  return species.includes(value) ? value : species[0]
}

function getNicknameError(raw: string): string | null {
  const trimmed = raw.trim()
  if (trimmed.length === 0) {
    return raw.length > 0 ? '공백만으로는 시작할 수 없어요.' : '닉네임을 입력해 주세요.'
  }
  if (trimmed.length > MAX_NICKNAME_LENGTH) {
    return `닉네임은 앞뒤 공백 제외 ${MAX_NICKNAME_LENGTH}자까지 입력할 수 있어요.`
  }
  if (CONTROL_CHAR_PATTERN.test(trimmed)) {
    return '사용할 수 없는 특수 제어 문자가 포함되어 있어요.'
  }
  return null
}

export default function SoloOnboarding({
  initialSpecies,
  initialNickname,
  onComplete,
}: SoloOnboardingProps) {
  const safeInitialSpecies = normalizeSpecies(initialSpecies)
  const [selectedSpecies, setSelectedSpecies] = useState<Species>(safeInitialSpecies)
  const [nickname, setNickname] = useState<string>(() =>
    typeof initialNickname === 'string' ? initialNickname : '',
  )
  const [saveError, setSaveError] = useState<string | null>(null)
  const [touched, setTouched] = useState(false)

  const composingRef = useRef(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const titleId = useId()
  const nicknameId = useId()
  const helperId = useId()
  const errorId = useId()

  const trimmedNickname = nickname.trim()
  const nicknameError = getNicknameError(nickname)
  const candidateProfile = {
    ...defaultProfile(selectedSpecies),
    nickname: trimmedNickname,
  }
  const canSubmit = !nicknameError && validProfile(candidateProfile)
  const showValidationError = touched && Boolean(nicknameError)
  const activeError = saveError ?? (showValidationError ? nicknameError : null)

  function handleSelectSpecies(next: Species) {
    if (!species.includes(next)) return
    setSaveError(null)
    if (nickname.trim() === animals[selectedSpecies]) {
      setNickname(animals[next])
    }
    setSelectedSpecies(next)
  }

  function handleInputKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' && (composingRef.current || e.nativeEvent.isComposing || e.keyCode === 229)) {
      e.preventDefault()
    }
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (composingRef.current) return

    setTouched(true)
    if (!canSubmit) {
      inputRef.current?.focus()
      return
    }

    const saved = onComplete({
      species: selectedSpecies,
      nickname: trimmedNickname,
    })

    if (!saved) {
      setSaveError('설정을 저장하지 못했어요. 고른 캐릭터와 닉네임은 그대로 두었으니 다시 시도해 주세요.')
    } else {
      setSaveError(null)
    }
  }

  const trimmedLength = trimmedNickname.length
  const isOverLimit = trimmedLength > MAX_NICKNAME_LENGTH

  return (
    <section className="solo-onboarding" aria-labelledby={titleId}>
      <div className="solo-onboarding__card">
        <header className="solo-onboarding__header">
          <p className="solo-onboarding__eyebrow">
            <Sparkles size={14} aria-hidden="true" />
            <span>둘이서 떠나요</span>
          </p>
          <h1 id={titleId} className="solo-onboarding__title">
            내 캐릭터와 닉네임을 정해 주세요
          </h1>
          <p className="solo-onboarding__subtitle">
            고른 모습으로 바로 내 집에서 하루를 시작할 수 있어요.
          </p>
        </header>

        <form className="solo-onboarding__form" onSubmit={handleSubmit} noValidate>
          <fieldset className="solo-onboarding__step">
            <legend className="solo-onboarding__step-heading">
              <span className="solo-onboarding__step-badge" aria-hidden="true">
                1
              </span>
              <span>내 캐릭터 고르기</span>
            </legend>

            <div className="solo-onboarding__grid">
              {species.map((id) => {
                const isSelected = id === selectedSpecies
                return (
                  <button
                    key={id}
                    type="button"
                    className="solo-onboarding__character"
                    data-selected={isSelected ? 'true' : 'false'}
                    aria-pressed={isSelected}
                    onClick={() => handleSelectSpecies(id)}
                  >
                    <span className="solo-onboarding__check" aria-hidden="true">
                      <Check size={14} strokeWidth={2.75} />
                    </span>
                    <span className="solo-onboarding__art-frame">
                      <img
                        src={artwork[id]}
                        alt=""
                        className="solo-onboarding__art"
                        draggable={false}
                      />
                    </span>
                    <span className="solo-onboarding__species-name">{animals[id]}</span>
                  </button>
                )
              })}
            </div>
            <p className="solo-onboarding__selected-note">
              선택한 캐릭터: <strong>{animals[selectedSpecies]}</strong> · {speciesTaglines[selectedSpecies]}
            </p>
          </fieldset>

          <div className="solo-onboarding__step">
            <div className="solo-onboarding__label-row">
              <label htmlFor={nicknameId} className="solo-onboarding__step-heading">
                <span className="solo-onboarding__step-badge" aria-hidden="true">
                  2
                </span>
                <span>닉네임 입력</span>
              </label>
              <span
                className="solo-onboarding__counter"
                data-invalid={isOverLimit ? 'true' : 'false'}
                aria-live="polite"
              >
                {trimmedLength}/{MAX_NICKNAME_LENGTH}
              </span>
            </div>

            <div
              className="solo-onboarding__input-wrap"
              data-invalid={showValidationError ? 'true' : 'false'}
            >
              <img
                src={artwork[selectedSpecies]}
                alt=""
                className="solo-onboarding__input-avatar"
                aria-hidden="true"
                draggable={false}
              />
              <input
                ref={inputRef}
                id={nicknameId}
                name="nickname"
                type="text"
                className="solo-onboarding__input"
                value={nickname}
                placeholder={`예: ${animals[selectedSpecies]}`}
                autoComplete="nickname"
                enterKeyHint="done"
                aria-invalid={showValidationError ? 'true' : 'false'}
                aria-describedby={activeError ? `${helperId} ${errorId}` : helperId}
                onCompositionStart={() => {
                  composingRef.current = true
                }}
                onCompositionEnd={() => {
                  composingRef.current = false
                }}
                onKeyDown={handleInputKeyDown}
                onChange={(e) => {
                  setNickname(e.target.value)
                  if (saveError) setSaveError(null)
                }}
                onBlur={() => setTouched(true)}
              />
            </div>

            <p id={helperId} className="solo-onboarding__helper">
              1~12자로 입력해 주세요. 앞뒤 공백은 저장할 때 자동으로 정리돼요.
            </p>

            {activeError && (
              <p id={errorId} className="solo-onboarding__error" role="alert">
                {activeError}
              </p>
            )}
          </div>

          <div className="solo-onboarding__actions">
            <button
              type="submit"
              className="solo-onboarding__submit"
              disabled={!canSubmit}
            >
              <House size={19} aria-hidden="true" />
              <span>내 집으로 시작</span>
            </button>
          </div>
        </form>
      </div>
    </section>
  )
}
