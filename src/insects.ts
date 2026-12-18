// K-BON citizen science guide, appendix p.150. Plot indices are permanent.
export const insects = [
  { name: '남방노랑나비', latin: 'Eurema mandarina', color: '#ffdb54', edge: '#564031' },
  { name: '연분홍실잠자리', latin: 'Ceriagrion nipponicum', color: '#f59486', edge: '#914e49' },
  { name: '먹그림나비', latin: 'Dichorragia nesimachus', color: '#4d6981', edge: '#303147' },
  { name: '물결부전나비', latin: 'Lampides boeticus', color: '#aca6e9', edge: '#645481' },
  { name: '남색이마잠자리', latin: 'Brachydiplax chalybea', color: '#70adcf', edge: '#314364' },
  { name: '무늬박이제비나비', latin: 'Papilio helenus', color: '#373348', edge: '#242031' },
]
export const insectIndex = (n: number) => Number.isInteger(n) && n >= 0 && n < insects.length
export type Donation = { id: string; role: 0 | 1 }
export type Museum = { donations?: Donation[]; seen: number[]; display: number[] }
export function readMuseum(old?: Museum): Museum {
  const seen = insects.map((_, i) => ([1, 2, 3].includes(old?.seen?.[i] ?? 0) ? old!.seen[i] : 0))
  const display = Array.isArray(old?.display)
    ? [...new Set(old.display.filter((i) => insectIndex(i) && seen[i]))].slice(0, 3)
    : []
  const donations: Donation[] = []
  if (Array.isArray(old?.donations))
    for (const d of old.donations) {
      if (
        d &&
        typeof d.id === 'string' &&
        (d.role === 0 || d.role === 1) &&
        !donations.some((e) => e.id === d.id)
      )
        donations.push({ id: d.id, role: d.role })
    }
  return { seen, display, ...(donations.length ? { donations } : {}) }
}
