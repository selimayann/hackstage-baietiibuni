const DIACRITICS = /[̀-ͯ]/g

/** Pentru căutare: fără diacritice și fără majuscule. */
export const normalize = (s: string) => s.normalize('NFD').replace(DIACRITICS, '').toLowerCase().trim()

/** Adevărat dacă fiecare cuvânt căutat apare undeva în text. */
export const matches = (text: string, query: string) => {
  const t = normalize(text)
  return normalize(query).split(/\s+/).every((w) => t.includes(w))
}

const money = new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 0, maximumFractionDigits: 2 })
export const formatPrice = (n: number) => `${money.format(n)} RON`

/** Formele românești: 1 noapte, 3 nopți, 20 de nopți. */
export const plural = (n: number, one: string, many: string) =>
  n === 1 ? `1 ${one}` : `${n} ${n % 100 >= 20 || (n > 0 && n % 100 === 0) ? 'de ' : ''}${many}`

const dateTime = new Intl.DateTimeFormat('ro-RO', {
  weekday: 'short', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Bucharest',
})
export const formatDateTime = (iso: string) => dateTime.format(new Date(iso))
