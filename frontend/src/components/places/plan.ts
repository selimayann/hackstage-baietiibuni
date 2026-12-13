// Owner: Onete. Planul 2D al NIBIRU e chiar harta 3D, fotografiată de sus, puțin înclinat (map3d/nibiru/plan.webp).
// Aici e trecerea de la pixelii planului oficial la desenul de 1000 × 640, folosită de pini, zone și rute.
// Dacă se schimbă harta 3D, imaginea se reface cu aceeași cameră: ortografică, înclinată la TILT, cu centrul în CENTER.

/** lățimea cadrului, în unități 3D */
export const FRAME = 453
/** centrul cadrului, în unități 3D: x spre mare, z spre sud */
export const CENTER: [number, number] = [8.5, 2]
/** înclinarea camerei față de verticală, în radiani */
export const TILT = 0.436
const UNIT = 0.24 // un pixel din planul oficial, în unități 3D
const SCALE = 1000 / FRAME

/** [x, y] din planul oficial → [x, y] în desenul de 1000 × 640. */
export const onPlan = ([px, py]: [number, number]): [number, number] => [
  500 + ((px - 566) * UNIT - CENTER[0]) * SCALE,
  320 + ((py - 640) * UNIT - CENTER[1]) * Math.cos(TILT) * SCALE,
]
/** Un punct de pe harta 3D → locul lui în desenul de 1000 × 640. */
export const worldOnPlan = (x: number, z: number): [number, number] => [500 + (x - CENTER[0]) * SCALE, 320 + (z - CENTER[1]) * Math.cos(TILT) * SCALE]
/** Invers: din desen, înapoi pe harta 3D. */
export const worldOf = ([x, y]: [number, number]): [number, number] => [(x - 500) / SCALE + CENTER[0], (y - 320) / SCALE / Math.cos(TILT) + CENTER[1]]
/** Distanța dintre două puncte din desen, în unități 3D (aproximativ 2 m fiecare). */
export const planDistance = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], (a[1] - b[1]) / Math.cos(TILT)) / SCALE
