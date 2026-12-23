import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Download, Share2 } from 'lucide-react'

// Render only the chosen image and an optional date. The preview is the exported canvas.
async function draw(canvas: HTMLCanvasElement, src: string, date: string) {
  const image = new Image()
  image.src = src
  await image.decode()
  const ctx = canvas.getContext('2d')
  if (!ctx) throw Error()
  ctx.fillStyle = '#fff7e8'
  ctx.fillRect(0, 0, 1080, 1080)
  ctx.strokeStyle = '#cc9d7c'
  ctx.lineWidth = 3
  ctx.setLineDash([10, 10])
  ctx.strokeRect(27, 27, 1026, 1026)
  ctx.setLineDash([])
  ctx.fillStyle = '#30594d'
  ctx.font = '700 32px sans-serif'
  ctx.fillText('OUR LITTLE TRIP', 72, 111)
  ctx.fillStyle = '#bb5061'
  ctx.font = '54px serif'
  ctx.fillText('♥', 948, 115)
  const scale = Math.min(936 / image.width, 664 / image.height)
  const w = image.width * scale,
    h = image.height * scale
  ctx.fillStyle = '#fff'
  ctx.fillRect(58, 136, 964, 692)
  ctx.drawImage(image, (1080 - w) / 2, 482 - h / 2, w, h)
  ctx.textAlign = 'center'
  ctx.fillStyle = '#583e31'
  ctx.font = 'bold 56px serif'
  ctx.fillText('둘이서 떠나요', 540, date ? 920 : 954)
  if (date) {
    ctx.fillStyle = '#925245'
    ctx.font = '32px sans-serif'
    ctx.fillText(date, 540, 985)
  }
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject()), 'image/png'),
  )
}

export default function PhotoCard({ image, day, back }: { image: string; day: string; back: () => void }) {
  const [dated, toggle] = useState(false)
  const [output, set] = useState<{ url: string; file: File } | null>(null)
  const [error, warn] = useState('')
  const preview = useRef<HTMLCanvasElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus()
  }, [])
  useEffect(() => {
    let active = true,
      url = ''
    set(null)
    warn('')
    draw(preview.current!, image, dated ? day : '')
      .then((blob) => {
        if (!active) return
        url = URL.createObjectURL(blob)
        set({ url, file: new File([blob], 'our-trip.png', { type: 'image/png' }) })
      })
      .catch(() => {
        if (active) warn('사진을 불러오지 못했어요. 사진첩에서 다시 열어 주세요.')
      })
    return () => {
      active = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [image, day, dated])
  return (
    <section className="photo-card">
      <h3 ref={heading} tabIndex={-1}>
        추억 카드 미리보기
      </h3>
      <canvas
        key={String(dated)}
        ref={preview}
        width={1080}
        height={1080}
        aria-label="내보낼 정사각형 사진 카드"
      />
      <label>
        <input
          type="checkbox"
          checked={dated}
          onChange={(e) => {
            set(null)
            toggle(e.target.checked)
          }}
        />
        촬영 날짜 넣기
      </label>
      <p>일기와 할 일은 넣지 않아요. 사진 속 이름과 얼굴은 직접 확인해 주세요.</p>
      {error && <p role="alert">{error}</p>}
      {!output && !error && <p role="status">카드를 만들고 있어요…</p>}
      <div>
        <button onClick={back}>
          <ArrowLeft size={17} />
          사진첩으로
        </button>
        {output && (
          <>
            <a href={output.url} download={output.file.name}>
              <Download size={17} />
              카드 저장
            </a>
            {typeof navigator.share === 'function' && navigator.canShare?.({ files: [output.file] }) && (
              <button
                onClick={async () => {
                  try {
                    await navigator.share({ files: [output.file] })
                  } catch (e) {
                    if (!(e instanceof DOMException && e.name === 'AbortError'))
                      warn('공유할 수 없어요. 카드 저장을 이용해 주세요.')
                  }
                }}
              >
                <Share2 size={17} />
                기기로 공유
              </button>
            )}
          </>
        )}
      </div>
    </section>
  )
}
