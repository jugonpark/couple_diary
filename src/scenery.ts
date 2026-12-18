// Ground coordinates (u across, v toward the viewer) shared by the renderer and room server.
export const groves = [
  [
    [-3.98, -2.23],
    [-0.28, -3.98],
    [3.58, -2.27],
  ],
  [
    [-3.67, -2.28],
    [4.47, 2.1],
  ],
  [
    [-4.46, -1.95],
    [4.48, 2.06],
  ],
] as const

export function ground(u: number, v: number) {
  return [(v + u) * Math.SQRT1_2, (v - u) * Math.SQRT1_2] as const
}
export const parkBench: [number, number] = [-0.71, -1.24]
export const parkLamp = [0.28, -1.78] as const
export const fireSite = [3.52, 3.03] as const
export const [fireX, fireZ] = ground(...fireSite)
export const tentScale = 1.24
export const tentDoor = [-2.38, -1.15] as const
export function tentPoint(du: number, dv: number) {
  return ground(tentDoor[0] + du * tentScale, tentDoor[1] + dv * tentScale)
}
export function tentBulb(side: number, j: number) {
  const [x, z] = tentPoint(side * (0.17 + j * 0.245), 0)
  return [x, (1.74 - j * 0.378) * tentScale, z] as const
}
