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
  [],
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

// Tall scenery is placed once, in the same coordinates used by the pathfinder.
export const borderTrees = [
  [
    [-9.2, -5.8, 1.08],
    [-5.4, -8.8, 1.18],
    [0.4, -9.8, 1.12],
    [6.1, -8.5, 1.16],
    [9.8, -5.2, 1.05],
    [12.7, -1.4, 1.1],
    [11.2, 6.6, 1.04],
    [8.8, 11.6, 1.06],
    [-9.6, 10.8, 1.05],
    [-11.6, -2.2, 0.96],
  ],
  [
    [-10.6, 8.8, 1.02],
    [-7.8, 13.4, 1.08],
    [6.6, 13.5, 1.1],
    [12.4, 8.2, 1.04],
    [15.7, 2.8, 1.08],
    [12.4, -3.4, 0.96],
  ],
  [],
] as const
export const trailLights = [
  [
    [-6.4, -5.2],
    [6.8, -4.6],
  ],
  [
    [-7.8, 7.2],
    [7.6, 6.8],
  ],
  [],
] as const
export const duneRocks = [
  [-8.8, -4.8, 0.56],
  [8.9, -4.2, 0.62],
  [8.7, 3.8, 0.52],
  [-9.8, 7.2, 0.48],
] as const
