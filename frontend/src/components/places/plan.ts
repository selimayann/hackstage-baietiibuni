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
/** Lungimea unei linii din desen, în unități 3D (aproximativ 2 m fiecare). */
export const planLength = (line: [number, number][]) =>
  line.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - line[i][0], (y - line[i][1]) / Math.cos(TILT)), 0) / SCALE
