export function Pin() {
  return (
    <svg width="55" height="56" viewBox="0 0 58 58" aria-hidden>
      <ellipse cx="29" cy="49" rx="18" ry="5" fill="#ffcfbc" />
      <path
        d="M29 50C22 44 9 31 9 21A20 20 0 0 1 49 21Q49 33 29 50"
        fill="#ed6570"
        stroke="#d9585d"
        strokeWidth="1.5"
      />
      <path d="M28 47C22 40 10 28 10 20A19 19 0 0 1 48 20Q48 30 28 47" fill="#ff8781" />
      <path d="M15 16Q18 8 25 7" fill="none" strokeWidth="4" strokeLinecap="round" stroke="#ffd9c9" />
      <path d="M29 32C13 22 22 11 29 18C37 11 45 22 29 32" fill="#fff9ec" />
    </svg>
  )
}
export function Star() {
  return (
    <svg width="38" height="38" viewBox="0 0 40 40" aria-hidden>
      <path
        d="M16 6Q20 -2 24 6L27 12L35 13Q42 15 36 21L31 26L32 34Q32 40 25 36L20 33L13 37Q6 40 8 31L9 26L3 20Q-2 14 6 13L13 12Z"
        fill="#ffc541"
        stroke="#eb962b"
        strokeWidth="2"
      />
      <path
        d="M16 6Q20 -2 24 6L27 12L35 13Q42 15 36 19L28 24L29 32L20 29L10 34L12 24L4 17L14 14Z"
        fill="#ffdc61"
      />
      <path d="M16 14L20 7" stroke="white" strokeWidth="3.6" strokeLinecap="round" />
    </svg>
  )
}
export function Tomato() {
  return (
    <svg width="36" height="36" viewBox="0 0 40 40" aria-hidden>
      <rect x="3" y="9" width="34" height="28" rx="14" fill="#e9554c" />
      <rect x="3" y="9" width="34" height="25" rx="13" fill="#ff7767" />
      <path
        d="M4 24Q20 28 36 24M10 26v3m5-3v4m5-4v3m5-3v3m5-3v3"
        fill="none"
        stroke="#ffe7bd"
        strokeWidth="1.5"
      />
      <path
        d="M20 10Q13 3 8 8L14 11L10 15L20 13Q27 17 31 14L26 11L32 7Q27 5 22 9L24 4L20 3Z"
        fill="#6cb452"
      />
      <path d="M9 20L11 17" stroke="white" strokeWidth="3.6" strokeLinecap="round" />
    </svg>
  )
}
export function AlbumArt() {
  return (
    <svg width="132" height="117" viewBox="0 0 142 125" aria-hidden>
      <g transform="rotate(-14 67 76)">
        <rect x="17" y="23" width="87" height="81" rx="5" fill="#ffdc8e" stroke="#d49860" strokeWidth="2" />
        <rect x="22" y="19" width="80" height="84" rx="5" fill="#fff5cf" />
      </g>
      <g transform="rotate(10 75 70)">
        <rect x="35" y="33" width="91" height="84" rx="9" fill="#c65b55" stroke="#a55154" strokeWidth="2" />
        <rect x="34" y="25" width="91" height="87" rx="9" fill="#fff7da" stroke="#c97263" strokeWidth="2" />
        <path d="M43 105H119" strokeWidth="1.7" stroke="#f6ba89" />
        <rect x="32" y="21" width="95" height="83" rx="9" fill="#ff9494" stroke="#d86b65" strokeWidth="2" />
        <path d="M47 22V103" stroke="#d76665" strokeWidth="2" />
        <rect
          x="53"
          y="27"
          width="68"
          height="70"
          rx="6"
          fill="none"
          stroke="#ffd3b5"
          strokeWidth="2"
          strokeDasharray="4 4"
        />
        {[36, 53, 70, 87].map((y) => (
          <g key={y}>
            <circle cx="39" cy={y} r="4.4" fill="#b05050" />
            <rect
              x="25"
              y={y - 3}
              width="16"
              height="6"
              rx="3"
              fill="#ffd265"
              stroke="#ab6544"
              strokeWidth="1.4"
            />
          </g>
        ))}
        <g transform="rotate(-17 87 61)">
          <rect x="63" y="36" width="47" height="53" rx="2" fill="#b9524f" opacity=".3" />
          <rect x="62" y="33" width="47" height="53" rx="2" fill="#fffef1" />
          <rect x="66" y="37" width="39" height="36" fill="#90d4eb" />
          <circle cx="95" cy="46" r="5" fill="#fff0a2" />
          <path d="M66 62Q82 52 105 65V73H66Z" fill="#73b559" />
          <path d="M66 69Q86 58 105 62V73H66Z" fill="#a8d665" />
          <path
            d="M85 64C69 55 78 46 85 52C93 46 101 55 85 64"
            fill="#ff797a"
            stroke="white"
            strokeWidth="1.4"
          />
          <path d="M76 32h18" stroke="#ffe897" opacity=".88" strokeWidth="8" />
        </g>
      </g>
    </svg>
  )
}
export function Sky() {
  return (
    <div className="sky" aria-hidden>
      <svg width="0" height="0">
        <defs>
          <linearGradient id="cloud" x2="0" y2="1">
            <stop stopColor="#fffefa" />
            <stop offset="1" stopColor="#fff9f3" stopOpacity=".55" />
          </linearGradient>
          <symbol id="fluff" viewBox="0 0 320 120">
            <path
              fill="url(#cloud)"
              d="M29 107C-3 106 0 80 28 79Q27 40 81 51C99 -14 202 -8 210 62Q254 36 272 78C312 74 335 107 285 107Z"
            />
          </symbol>
        </defs>
      </svg>
      {[
        ['-6%', '22%', '26%'],
        ['19%', '12%', '12%'],
        ['71%', '20%', '12%'],
        ['82%', '29%', '25%'],
        ['4%', '55%', '17%'],
        ['74%', '66%', '17%'],
        ['-9%', '82%', '34%'],
        ['91%', '76%', '22%'],
      ].map(([left, top, width], i) => (
        <svg
          key={left}
          style={{ left, top, width, opacity: i % 3 === 0 ? 0.87 : 0.54 }}
          viewBox="0 0 320 120"
        >
          <use href="#fluff" />
        </svg>
      ))}
      <svg
        className="birds"
        viewBox="0 0 115 55"
        fill="none"
        stroke="#739cb6"
        strokeLinecap="round"
        strokeWidth="3.4"
      >
        <path d="M4 31q12 -1 17 8q3 -10 14 -12M55 9q7 0 11 6q4 -7 11 -8M88 42q7 -1 10 5q5 -8 12 -7" />
      </svg>
      {Array.from({ length: 40 }, (_, i) => (
        <i
          className={i % 3 === 1 ? 'petal' : 'glint'}
          key={i}
          style={{
            left: ((i * 63.76 + 3) % 100) + '%',
            top: ((i * 47.53 + 16) % 100) + '%',
            animationDelay: -i * 0.79 + 's',
            scale: 0.56 + (i % 5) * 0.17,
          }}
        />
      ))}
    </div>
  )
}
