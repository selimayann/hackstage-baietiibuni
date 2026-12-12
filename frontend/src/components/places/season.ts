/** Limitele sezonului, aceleași ca în backend/app/content/store.py. */
export const SEASON = { start: '2027-07-01', end: '2027-08-31' }
export const MAX_NIGHTS = 14
export const MAX_GUESTS = 12

/** Zi ca AAAA-LL-ZZ, calculată în UTC ca să nu depindă de fusul orar al browserului. */
export const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export const nightsBetween = (from: string, to: string) =>
  from && to ? Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) : 0
