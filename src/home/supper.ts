// Components are drawn in plate coordinates and reused by the kitchen and the dining table.
export function supper(id: string) {
  const repeat = (n: number, part: (i: number) => string) =>
    Array.from({ length: n }, (_, i) => part(i)).join('')
  const at = (x: number, y: number, a: number, body: string) =>
    '<g transform="translate(' + x + ' ' + y + ') rotate(' + a + ')">' + body + '</g>'
  const shrimp =
    '<path fill="#fc9570" stroke="#bf553a" d="M3 6C-7 9-11-3-4-7Q4-12 8-4L5 1Q1-4-2-2Q-6 2 3 4L7 2L6 8Z"/><path fill="none" stroke="#ffe9bb" stroke-width="2" d="M-5-6L-2-2M-8-1L-4 0M-6 4L-3 2M1-8L1-3"/>'
  const clam =
    '<path fill="#4d536e" stroke="#393044" d="M0 6Q-13-1-7-7Q0-11 0 0Q2-11 8-6Q12 1 0 6"/><path fill="#b3b7d1" d="M-7-5Q0-6-1 4Q1-5 7-5Q8 1 0 5"/><ellipse rx="4" ry="2.6" cy="1" fill="#ffbf68"/>'
  const tomato = '<circle r="3.5" fill="#dd4939"/><path d="M-2-1Q-1-3 1-2" fill="none" stroke="#ffd0a3"/>'
  const herb =
    '<path d="M0 4Q-8 2-6-4Q-1-4 0 2Q1-5 6-5Q7 2 0 4" fill="#53964a" stroke="#387741" stroke-width=".6"/><path d="M-4-2L0 3L4-3" fill="none" stroke="#a3da71"/>'
  const lemon =
    '<path d="M-10 0A10 10 0 0 0 10 0Z" fill="#ffd544" stroke="#fffaad" stroke-width="2"/><path d="M-6 6L0 0V9M0 0L6 6" stroke="white" fill="none"/>'
  const skewer =
    '<path d="M0-28V31" stroke="#ac6739" stroke-width="2.3"/>' +
    repeat(3, (i) =>
      at(
        0,
        -17 + 15 * i,
        4 - i * 5,
        '<rect x="-6" y="-6" width="12" height="11" rx="3" fill="#ab4b33" stroke="#84392b"/><path d="M-5-2L-1-5M-3 3L5-4M2 4L5 1" stroke="#743328" stroke-width="1.4"/><path d="M-4-4H1" stroke="#ffc280"/><rect x="-6" y="5" width="12" height="4" rx="2" fill="' +
          ['#ffbd48', '#5a9b46', '#eb5141'][i] +
          '"/>',
      ),
    )
  const sausage =
    '<rect x="-6" y="-20" width="12" height="40" rx="6" stroke="#983e29" fill="#d36740"/>' +
    repeat(5, (i) =>
      at(
        0,
        i * 6 - 12,
        -30,
        '<path d="M-4 0H4" stroke="#913b25" stroke-width="2"/><path d="M-4-1H4" stroke="#ffac61"/>',
      ),
    )
  const plate =
    '<ellipse cx="40" cy="44" rx="35" ry="33" fill="#93503d" opacity=".23"/><circle cx="40" cy="40" r="35" fill="#fffaf0" stroke="#c48d60"/><circle cx="40" cy="40" r="31" fill="none" stroke="#79b5a0" stroke-dasharray="3 2" stroke-width="1.5"/>'
  const pan =
    '<rect x="1" y="35" width="78" height="11" rx="4" fill="#674540"/><circle cx="40" cy="40" r="34" fill="#583932" stroke="#b47045" stroke-width="2"/><circle cx="40" cy="40" r="29" fill="' +
    (id === 'clam-butter-stew' ? '#ffe4a2' : '#efae39') +
    '"/>' +
    repeat(37, (i) =>
      at(
        40 + Math.sin(i * 2.4) * Math.sqrt(i) * 4.5,
        40 + Math.cos(i * 2.4) * Math.sqrt(i) * 4.5,
        i * 24,
        '<ellipse rx="2.4" ry="1.3" fill="#fff0af"/>',
      ),
    )
  let art = ''
  switch (id) {
    case 'gambas':
    case 'seafood-paella':
    case 'clam-butter-stew':
      art =
        pan +
        repeat(7, (i) =>
          at(
            40 + Math.cos(i * 0.897) * 19,
            40 + Math.sin(i * 0.897) * 19,
            i * 51,
            id === 'clam-butter-stew' || (id === 'seafood-paella' && i % 2) ? clam : shrimp,
          ),
        ) +
        at(40, 39, 20, herb) +
        at(27, 18, -28, lemon) +
        at(51, 47, 0, tomato)
      break
    case 'herb-sausage-grill':
      art =
        plate +
        at(29, 40, 25, sausage) +
        at(46, 42, 25, sausage) +
        at(54, 57, -30, herb) +
        at(26, 20, 45, herb)
      break
    case 'surf-and-turf-skewer':
      art =
        plate +
        at(26, 35, 21, skewer) +
        at(42, 41, 21, skewer) +
        at(56, 46, 21, skewer) +
        at(18, 52, 45, lemon)
      break
    case 'camp-platter':
      art =
        plate +
        at(29, 37, 32, skewer) +
        at(47, 41, 24, sausage) +
        at(58, 50, 0, shrimp) +
        at(50, 22, -20, clam) +
        at(24, 57, 25, lemon)
      break
    default:
      return ''
  }
  return art + at(32, 57, 38, herb) + at(56, 30, 0, tomato) + at(21, 44, 0, tomato) + at(49, 26, -16, herb)
}
