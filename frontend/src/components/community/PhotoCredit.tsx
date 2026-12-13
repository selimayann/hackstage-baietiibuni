// Owner: Robert. Creditul unei fotografii de artist („sursa notată”): autor, licență și pagina de pe Wikimedia Commons.
// Apare lângă poză pe pagina artistului și pe postări, și ca notă la subsolul Comunității, pentru avatare.
import { artistPhoto, type ArtistPhoto } from './artistPhotos'

const link = 'underline decoration-line-strong underline-offset-2 hover:text-ink'

/** „Foto: autor, licență, Wikimedia Commons”, cu linkuri spre licență și spre fișier. */
export function PhotoCredit({ photo, changes = false }: { photo: ArtistPhoto; changes?: boolean }) {
  const c = photo.credit
  return (
    <>
      Foto: {c.author},{' '}
      <a href={c.licenseUrl} target="_blank" rel="noopener noreferrer license" className={link}>{c.license}</a>,{' '}
      <a href={c.sourceUrl} target="_blank" rel="noopener noreferrer" className={link}>Wikimedia Commons</a>
      {changes && ` (${c.changes})`}
    </>
  )
}

/** Nota de subsol pentru o pagină cu mai mulți artiști: câte un credit pentru fiecare fotografie arătată. */
export default function PhotoCredits({ artists, className = '' }: { artists: { slug: string; name: string }[]; className?: string }) {
  const seen = new Set<string>()
  const list = artists.flatMap((a) => {
    const photo = artistPhoto(a.slug, a.name)
    if (!photo || seen.has(a.slug)) return []
    seen.add(a.slug)
    return [{ slug: a.slug, photo }]
  })
  if (!list.length) return null
  return (
    <footer className={`text-[12px] leading-relaxed text-faint ${className}`}>
      <h2 className="font-semibold text-muted">Fotografiile artiștilor</h2>
      <ul className="mt-1 space-y-0.5">
        {list.map(({ slug, photo }) => (
          <li key={slug}>{photo.name}. <PhotoCredit photo={photo} changes /></li>
        ))}
      </ul>
    </footer>
  )
}
