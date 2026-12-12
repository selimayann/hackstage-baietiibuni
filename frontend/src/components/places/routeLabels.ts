import type { Route } from './route'

/** Etichetele capetelor stau în afara rutei, ca să nu se acopere între ele: dacă pleci de sus, a ta e deasupra. */
export const startsAbove = ({ line }: Route) => line[0][1] < line[line.length - 1][1]
