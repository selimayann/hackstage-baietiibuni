import type { Route } from './route'

/** Etichetele capetelor stau în afara rutei, ca să nu se acopere între ele: dacă pleci de sus, a ta e deasupra. */
export const startsAbove = ({ line }: Route) => line[0][1] < line[line.length - 1][1]

/** cât poate sta mijlocul ecranului față de plecare, în procente: pe telefon se vede puțin sub jumătate din hartă */
const REACH = 18

/** Unde pornește harta derulată pe telefon, în procente: la mijlocul rutei. Dacă ruta nu încape, plecarea stă la margine și se vede cât mai mult din drum. */
export function routeFocus({ line }: Route) {
  const [a, b] = [line[0][0] / 10, line[line.length - 1][0] / 10]
  return a + Math.sign(b - a) * Math.min(Math.abs(b - a) / 2, REACH)
}
