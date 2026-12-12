// Owner: Robert. Task: docs/team/robert.md (6). Artistul și evenimentele lui.
import { ArrowLeft } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import EventCard from '../../components/discovery/EventCard'
import PosterArt from '../../components/discovery/PosterArt'
import SearchBar from '../../components/discovery/SearchBar'
import { DemoNotice, Empty, ErrorView, Loading } from '../../components/discovery/StateViews'
import { useArtist } from '../../components/discovery/useCatalog'

export default function ArtistPage() {
  const { slug } = useParams()
  const { data: artist, loading, error, demo } = useArtist(slug)

  if (loading) return <div className="min-h-[70vh] bg-slate-950 text-white"><Loading /></div>
  if (error || !artist)
    return (
      <section className="min-h-[70vh] bg-slate-950 px-4 py-10 text-white"><div className="mx-auto max-w-3xl">
        <ErrorView message={error ?? 'Artistul nu există.'} />
        <SearchBar className="mt-6" placeholder="Caută alt artist…" />
      </div></section>
    )

  const upcoming = [...artist.events].sort((a, b) => a.starts_at.localeCompare(b.starts_at))

  return (
    <div className="min-h-full bg-slate-950 text-white">
    <section className="mx-auto max-w-6xl px-4 py-12">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <Link to="/evenimente" className="flex items-center gap-1 text-sm text-white/70 hover:text-white">
          <ArrowLeft size={16} aria-hidden="true" /> Evenimente
        </Link>
        <SearchBar className="w-full sm:w-80" placeholder="Caută alt artist…" />
      </div>
      <DemoNotice show={demo} />

      <header className="mb-10 flex flex-col items-start gap-6 sm:flex-row sm:items-center">
        <div className="relative grid h-44 w-44 shrink-0 place-items-center overflow-hidden rounded-full text-6xl font-black text-white shadow-2xl ring-4 ring-amber-400/60">
          {artist.image_url ? (
            <img src={artist.image_url} alt={artist.name} className="h-full w-full object-cover" />
          ) : (
            <>
              <PosterArt seed={artist.slug} className="absolute inset-0 h-full w-full" />
              <span className="relative" aria-hidden="true">{artist.name[0]}</span>
            </>
          )}
        </div>
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.3em] text-amber-300">Artist</p>
          <h1 className="text-6xl font-black uppercase leading-none tracking-tighter text-white sm:text-7xl">{artist.name}</h1>
          {artist.genres && artist.genres.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {artist.genres.map((g) => (
                <Link key={g} to={`/evenimente?tag=${encodeURIComponent(g)}`} className="rounded-full bg-white/10 px-3 py-1 text-sm text-white/80 hover:bg-white/15">{g}</Link>
              ))}
            </div>
          )}
          {artist.bio && <p className="mt-3 max-w-2xl text-white/80">{artist.bio}</p>}
        </div>
      </header>

      <h2 className="mb-6 text-4xl font-black uppercase tracking-tight text-white">Unde îl vezi live</h2>
      {upcoming.length === 0 ? (
        <Empty title="Nu are evenimente anunțate deocamdată." />
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {upcoming.map((e) => <EventCard key={e.slug} event={e} />)}
        </div>
      )}
    </section>
    </div>
  )
}
