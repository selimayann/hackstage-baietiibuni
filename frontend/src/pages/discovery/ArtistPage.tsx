// Owner: Robert. Task: docs/team/robert.md (6). Artistul și evenimentele lui.
import { ArrowLeft } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import EventCard from '../../components/discovery/EventCard'
import { posterGradient } from '../../components/discovery/format'
import SearchBar from '../../components/discovery/SearchBar'
import { DemoNotice, Empty, ErrorView, Loading } from '../../components/discovery/StateViews'
import { useArtist } from '../../components/discovery/useCatalog'

export default function ArtistPage() {
  const { slug } = useParams()
  const { data: artist, loading, error, demo } = useArtist(slug)

  if (loading) return <Loading />
  if (error || !artist)
    return (
      <section className="mx-auto max-w-3xl px-4 py-10">
        <ErrorView message={error ?? 'Artistul nu există.'} />
        <SearchBar className="mt-6" placeholder="Caută alt artist…" />
      </section>
    )

  const upcoming = [...artist.events].sort((a, b) => a.starts_at.localeCompare(b.starts_at))

  return (
    <section className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <Link to="/evenimente" className="flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900">
          <ArrowLeft size={16} aria-hidden="true" /> Evenimente
        </Link>
        <SearchBar className="w-full sm:w-80" placeholder="Caută alt artist…" />
      </div>
      <DemoNotice show={demo} />

      <header className="mb-10 flex flex-col items-start gap-6 sm:flex-row sm:items-center">
        <div
          className="grid h-36 w-36 shrink-0 place-items-center rounded-full bg-cover bg-center text-5xl font-black text-white shadow-lg"
          style={{ backgroundImage: artist.image_url ? `url(${artist.image_url})` : posterGradient(artist.slug) }}
          role={artist.image_url ? 'img' : undefined}
          aria-label={artist.image_url ? artist.name : undefined}
        >
          {!artist.image_url && <span aria-hidden="true">{artist.name[0]}</span>}
        </div>
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-sky-700">Artist</p>
          <h1 className="text-4xl font-black tracking-tight text-slate-900">{artist.name}</h1>
          {artist.genres && artist.genres.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {artist.genres.map((g) => (
                <Link key={g} to={`/evenimente?tag=${encodeURIComponent(g)}`} className="rounded-full bg-slate-100 px-3 py-1 text-sm text-slate-700 hover:bg-slate-200">{g}</Link>
              ))}
            </div>
          )}
          {artist.bio && <p className="mt-3 max-w-2xl text-slate-700">{artist.bio}</p>}
        </div>
      </header>

      <h2 className="mb-4 text-2xl font-bold text-slate-900">Unde îl vezi live</h2>
      {upcoming.length === 0 ? (
        <Empty title="Nu are evenimente anunțate deocamdată." />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {upcoming.map((e) => <EventCard key={e.slug} event={e} />)}
        </div>
      )}
    </section>
  )
}
