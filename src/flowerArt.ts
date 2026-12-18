import type { Flower } from './flowerCatalog'

function image(markup: string) {
  return (
    'data:image/svg+xml;charset=utf-8,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 100 100" stroke-linejoin="round" stroke-linecap="round">' +
        markup +
        '</svg>',
    )
  )
}

// Small vector stamps shared by the catalog, flowerbed and Three.js bouquet.
function stamp(flower: Flower) {
  const ink = '#894131a6'
  const ring = (n: number, petal: string) =>
    Array.from(
      { length: n },
      (_, i) => '<g transform="rotate(' + (i * 360) / n + ')">' + petal + '</g>',
    ).join('')
  const center = '<circle r="11" fill="#ffbf41"/><circle r="4" cx="-3" cy="-4" fill="#fff2ae" stroke="none"/>'
  const layer = (n: number, scale: number, rotation: number, shape: string) =>
    '<g transform="rotate(' + rotation + ') scale(' + scale + ')">' + ring(n, shape) + '</g>'
  const petal =
    '<path d="M0 0C-13-7-22-31-6-35Q0-31 6-35C22-31 13-7 0 0"/><path d="M-7-29Q-2-33 6-30M0-6L-4-22" fill="none" stroke="#fff9ed" opacity=".53"/>'
  let petals
  switch (flower.shape) {
    case 'rose':
      if (['peony', 'ranunculus', 'lisianthus', 'carnation'].includes(flower.id)) {
        const n =
          flower.id === 'ranunculus' ? 12 : flower.id === 'lisianthus' ? 5 : flower.id === 'peony' ? 7 : 9
        const shape =
          flower.id === 'carnation'
            ? '<path d="M0 0Q-9-8-14-34L-8-31L-6-37L0-32L6-37L9-31L14-34Q9-8 0 0"/>'
            : petal
        petals =
          layer(n, 1, 0, shape) +
          layer(n, 0.74, 20, shape) +
          layer(n, 0.47, 40, shape) +
          layer(6, 0.27, 0, shape)
        break
      }
      petals =
        ring(5, '<ellipse cy="-19" rx="17" ry="16"/>') +
        '<circle r="22"/><path fill="none" d="M-17 12 Q-24 -9 2 -9 Q19 -8 9 6 Q1 14 -7 3 Q-5 -3 2 -1 M20 8 Q18 19 -2 14 M-3 -21 Q-15 -18 -16 -4"/>'
      break
    case 'tulip':
      if (flower.id === 'white-lily') {
        petals =
          layer(3, 1, 0, petal) +
          layer(3, 0.92, 60, petal) +
          ring(
            6,
            '<path d="M0 0L-2-14" stroke="#95ae67"/><ellipse rx="2" ry="4" cy="-14" cx="-2" fill="#d88b42"/>',
          )
        break
      }
      petals =
        '<path d="M-28 -28 Q-30 20 0 22 Q30 20 28 -28 L14 -17 L0 -35 L-14 -17Z"/><path d="M-21 12Q-2 -15 26 -26 Q28 17 0 22Z"/>'
      break
    case 'spike':
      petals =
        '<path fill="none" d="M0 26V-28"/>' +
        [0, 1, 2, 3]
          .map(
            (i) =>
              '<g transform="translate(0 ' +
              (15 - i * 12) +
              ') scale(' +
              (1 - i * 0.12) +
              ')"><ellipse rx="9" ry="16" transform="translate(-10 -6) rotate(-42)"/><ellipse rx="9" ry="16" transform="translate(10 -6) rotate(42)"/></g>',
          )
          .join('')
      break
    case 'bell':
      petals =
        '<path fill="none" d="M-17 25 Q-18 -65 16 -25 M-16 -7Q1 -17 10 1"/>' +
        [
          [15, -14],
          [-20, 4],
          [10, 18],
        ]
          .map(
            ([x, y]) =>
              '<path transform="translate(' +
              x +
              ' ' +
              y +
              ')" d="M-10 0C-10 -20 10 -20 10 0 L16 9 Q6 17 0 10 Q-8 17 -16 9Z"/>',
          )
          .join('')
      break
    case 'cluster': {
      if (flower.id === 'babys-breath') {
        petals =
          ring(
            7,
            '<g transform="translate(0 -24)"><path d="M0 24V0L9-6" stroke="#659770"/><circle r="7"/><circle cx="9" cy="-6" r="5"/><circle r="2" fill="#ffd372"/></g>',
          ) + ring(5, '<circle cy="-10" r="7"/>')
        break
      }
      const floret = ring(5, '<circle cy="-7" r="6"/>') + '<circle r="4" fill="#ffdc69"/>'
      petals = ring(6, '<g transform="translate(0 -21)">' + floret + '</g>') + floret
      break
    }
    default:
      petals =
        layer(
          flower.id === 'gerbera' ? 20 : flower.id === 'chamomile' ? 9 : 14,
          1,
          0,
          '<path d="M0-6C-7-10-11-32 0-37C11-32 7-10 0-6"/><path d="M0-12V-30" stroke="#fff4c8" opacity=".7"/>',
        ) + center
      if (['sunflower', 'honey-sun'].includes(flower.id))
        petals +=
          '<circle r="16" fill="#75422b"/>' +
          ring(13, '<circle r="1.6" cy="-12" fill="#d7a04c" stroke="none"/>') +
          ring(8, '<circle r="1.5" cy="-7" fill="#eca84a" stroke="none"/>')
  }
  return (
    '<g fill="' +
    flower.color +
    '" stroke="' +
    ink +
    '" stroke-width="1.35">' +
    petals +
    '<ellipse cx="-9" cy="-14" rx="7" ry="4" fill="white" opacity=".35" stroke="none" transform="rotate(-25)"/></g>'
  )
}

export function flowerImage(flower: Flower) {
  return image(
    '<g transform="translate(50 43)"><path fill="#94c17a" stroke="#527c4e" stroke-width="2.5" d="M0 28Q-21 14 -42 25Q-23 53 0 42Q23 53 42 25Q21 14 0 28Z"/>' +
      '<path d="M-34 28L0 43L34 28M17 36L27 37M-17 36L-27 37" stroke="#507948" stroke-width="1.4" fill="none"/>' +
      stamp(flower) +
      '</g>',
  )
}

export function bouquetImage(flower: Flower) {
  const bloom = stamp(flower)
  return image(
    '<g stroke="#955345" stroke-width="1.6"><path fill="#a5ca77" stroke="#5b804b" d="M50 67Q10 54 6 16L33 28L26 4Q46 10 52 28Q64 4 78 6L72 26L94 15Q88 54 50 67Z"/>' +
      '<g transform="translate(50 22) scale(.55)">' +
      bloom +
      '</g><g transform="translate(27 38) rotate(-20) scale(.53)">' +
      bloom +
      '</g><g transform="translate(72 38) rotate(20) scale(.53)">' +
      bloom +
      '</g>' +
      '<path fill="#ffce9f" d="M9 44Q36 49 50 61Q68 48 91 44L56 79L64 91Q50 96 36 91L44 79Z"/><path fill="#fff2cb" d="M91 44Q57 55 43 79H56Z"/><path fill="#f5778d" d="M50 74C24 48 23 93 47 78L36 96L49 91L51 81L57 95L67 94L54 78C80 91 77 48 50 74Z"/><circle cx="50" cy="75" r="6" fill="#ffd063"/></g>',
  )
}
