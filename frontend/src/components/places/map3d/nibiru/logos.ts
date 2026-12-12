// Owner: Onete. Siglele partenerilor de pe promenadă, toate într-o singură imagine (logos.webp), plus culoarea fiecărui brand.
import url from './logos.webp'
import data from './logos.json'

const index = data.index as unknown as Record<string, [number, string]>
/** Standuri care împart sigla cu altul. */
const SAME: Record<string, string> = { '5-to-go': '5-to-go-2', 'secret-fashion-society-2': 'secret-fashion-society', 'pizza-burger-mafia': 'pizza-mafia', 'bt-mclaren': 'bt', 'magazin-lidl': 'lidl', 'roller-rink': 'energy-games-roller-rink', baschet: 'bt' }

export const atlas = { url, cols: data.cols, rows: data.rows }
const key = (slug: string) => (index[slug] ? slug : SAME[slug])
export const hasLogo = (slug: string) => key(slug) in index
export const brandColor = (slug: string): string | undefined => index[key(slug)]?.[1]
/** [coloană, rând] în imagine */
export const cellOf = (slug: string): [number, number] => {
  const i = index[key(slug)]?.[0] ?? 0
  return [i % data.cols, Math.floor(i / data.cols)]
}
/** Aceeași siglă în pagină, ca fundal. */
export const logoStyle = (slug: string): React.CSSProperties => {
  const [x, y] = cellOf(slug)
  return { backgroundImage: `url(${url})`, backgroundSize: `${data.cols * 100}% ${data.rows * 100}%`, backgroundPosition: `${(x / (data.cols - 1)) * 100}% ${(y / (data.rows - 1)) * 100}%` }
}
