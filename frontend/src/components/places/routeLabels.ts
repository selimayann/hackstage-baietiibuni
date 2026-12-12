import type { Route } from './route'

/** Etichetele capetelor stau în afara rutei, ca să nu se acopere între ele: dacă pleci de sus, a ta e deasupra. */
export const startsAbove = ({ line }: Route) => line[0][1] < line[line.length - 1][1]

/** Unde pornește harta derulată pe telefon, în procente: la mijlocul rutei, sau la plecare dacă ruta nu încape pe ecran. */
export function routeFocus({ line }: Route) {
  const [a, b] = [line[0][0] / 10, line[line.length - 1][0] / 10]
  return Math.abs(a - b) < 35 ? (a + b) / 2 : a
}
