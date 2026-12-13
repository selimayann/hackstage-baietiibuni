// Owner: Robert. Task: docs/team/robert.md, „WAVEZ” P1 (3, 6). Pagina artistului e hub-ul lui:
// abonare gratuită (ține locul urmăririi), postări (cu lacăt pe cele în premieră), turneu, „Vreau concert aici” și evenimentele de pe WAVEZ.
import { ArrowLeft, BellRing, Check, ExternalLink, LogIn, MapPin, Plus, Sparkles, Ticket } from 'lucide-react'
import { lazy, Suspense, useEffect, useMemo, useState, type MouseEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { getArtistHub, getTour, voteCity } from '../../api/client'
import type { ArtistHub, CityDemand, Post, TourDate } from '../../api/types'
import Clips from '../../components/community/Clips'
import { useHubs } from '../../components/community/hubs'
import PostCard from '../../components/community/PostCard'
import { artistPhoto } from '../../components/community/artistPhotos'
import { PhotoCredit } from '../../components/community/PhotoCredit'
import PostComposer from '../../components/community/PostComposer'
import SubscribeDialog from '../../components/community/SubscribeDialog'
import { compact, loginLink, useLoad } from '../../components/community/useCommunity'
import EventCard from '../../components/discovery/EventCard'
import { formatDate } from '../../components/discovery/format'
import PosterArt from '../../components/discovery/PosterArt'
import SearchBar from '../../components/discovery/SearchBar'
import { DemoNotice, Empty, ErrorView, Loading } from '../../components/discovery/StateViews'
import { useArtist } from '../../components/discovery/useCatalog'
import { PageSpinner } from '../../components/ui'
import { useAuth } from '../../state/AuthContext'
import { toast } from '../../components/ui/Toast'
import '../../components/discovery/type.css'

const DemandMap = lazy(() => import('../../components/community/DemandMap'))

export default function ArtistPage() {
  const { slug } = useParams()
  const { data: artist, loading, error, demo } = useArtist(slug)
  const hub = useLoad<ArtistHub>(slug ? () => getArtistHub(slug) : null, [slug])
  const { user } = useAuth()
  const [params] = useSearchParams()
  const { hash } = useLocation()
  // postarea spre care duce un link (?post=, din notificare) sau, după abonare (?abonat=1), cea abia deblocată
  const focusId = params.get('post') ?? (params.get('abonat') ? hub.data?.posts.find((p) => p.early_access_until && !p.locked)?.id : undefined)

  useEffect(() => {
    if (!hub.data) return
    const el = focusId ? document.getElementById(`postare-${focusId}`) : hash ? document.getElementById(decodeURIComponent(hash.slice(1))) : null
    el?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: focusId ? 'center' : 'start' })
  }, [hub.data, focusId, hash])

  if (loading) return <div className="min-h-[70vh] bg-canvas text-ink"><Loading /></div>
  if (error || !artist)
    return (
      <section className="min-h-[70vh] bg-canvas px-4 py-10 text-ink"><div className="mx-auto max-w-3xl">
        <ErrorView message={error ?? 'Artistul nu există.'} />
        <SearchBar className="mt-6" placeholder="Caută alt artist…" />
      </div></section>
    )

  const upcoming = [...artist.events].sort((a, b) => a.starts_at.localeCompare(b.starts_at))
  const h = hub.data
  const isOwner = user?.role === 'artist' && user.artist_slug === artist.slug
  // 16 din 20 de artiști nu au încă hub: le spunem asta, ca pagina să nu pară stricată (#106)
  const hubless = !!h && h.tiers.length === 0 && h.posts.length === 0 && !isOwner
  // fotografia reală a artistului (Wikimedia Commons, cu credit sub nume), dacă există și catalogul nu are deja una
  const photo = artist.image_url ? undefined : artistPhoto(artist.slug, artist.name)
  // coloana cu turneul și „Vreau concert aici” (pe telefon ajunge sub feed, deci o arătăm și din antet)
  const showDemand = !!h && (h.posts.length > 0 || h.tour.some((t) => !t.event_slug) || h.demand.length > 0 || isOwner)
  // votează fanii (și vizitatorii, trimiși la autentificare); artiștii și organizatorii doar văd cererea
  const voter = !user?.role || user.role === 'fan'

  return (
    <div className="min-h-full bg-canvas text-ink">
      <section className="mx-auto max-w-[1680px] px-[var(--m)] py-12">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <Link to="/evenimente" className="flex items-center gap-1 text-sm text-muted hover:text-ink">
            <ArrowLeft size={16} aria-hidden="true" /> Evenimente
          </Link>
          <SearchBar className="w-full sm:w-80" placeholder="Caută alt artist…" />
        </div>
        <DemoNotice show={demo} />

        <header className="mb-12 flex flex-col items-start gap-6 sm:flex-row sm:items-center">
          <div className="relative grid h-44 w-44 shrink-0 place-items-center overflow-hidden rounded-full text-6xl font-black text-ink shadow-2xl ring-4 ring-primary/60">
            {artist.image_url ? (
              <img src={artist.image_url} alt={artist.name} className="h-full w-full object-cover" />
            ) : photo ? (
              <img src={photo.avatar} alt={artist.name} width={320} height={320} decoding="async" className="h-full w-full object-cover" />
            ) : (
              <>
                <PosterArt seed={artist.slug} className="absolute inset-0 h-full w-full" />
                <span className="relative" aria-hidden="true">{artist.name[0]}</span>
              </>
            )}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-price">Artist</p>
            <h1 className="text-6xl font-black leading-none tracking-tighter text-ink sm:text-7xl">{artist.name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {h && <span className="mr-2 text-sm text-muted"><strong className="text-ink">{compact(h.followers)}</strong> fani</span>}
              {artist.genres?.map((g) => (
                <Link key={g} to={`/evenimente?tag=${encodeURIComponent(g)}`} className="rounded-full bg-subtle px-3 py-1 text-sm text-muted hover:bg-line-strong">{g}</Link>
              ))}
            </div>
            {artist.bio && <p className="mt-3 max-w-2xl text-muted">{artist.bio}</p>}
            {h && (isOwner ? (
              <p className="mt-5 flex flex-wrap items-center gap-3 text-sm text-muted">
                <span className="rounded-full bg-primary/15 px-4 py-2 font-bold text-price">Hub-ul tău</span>
                Fanii văd pagina asta. Cifrele despre ei sunt în <Link to="/studio" className="font-bold text-link underline">Studio</Link>.
              </p>
            ) : <HubActions hub={h} onChange={hub.set} reload={hub.reload}
                extra={showDemand && voter ? <WantHere hub={h} /> : null} />)}
            {photo && <p className="mt-4 text-xs text-faint"><PhotoCredit photo={photo} changes /></p>}
          </div>
        </header>

        {h && showDemand && (
          <div className="mb-16 grid gap-10 lg:grid-cols-[1fr_360px]">
            <section aria-labelledby="postari" className="min-w-0">
              <h2 id="postari" className="mb-4 text-4xl font-black tracking-tight">De la {artist.name}</h2>
              {isOwner && <PostComposer artistSlug={artist.slug} artistName={artist.name} onPosted={(p) => hub.set((d) => ({ ...d, posts: [p, ...d.posts] }))} />}
              {h.posts.length === 0 ? (
                <Empty title="Nicio postare încă." />
              ) : (
                <div className="space-y-4">
                  {h.posts.map((p) => (
                    <PostCard key={p.id} post={p} highlight={p.id === focusId}
                      onChange={(np: Post) => hub.set((d) => ({ ...d, posts: d.posts.map((x) => (x.id === np.id ? np : x)) }))}
                      onSubscribe={h.tiers.length ? () => window.dispatchEvent(new Event('hub:subscribe')) : undefined} />
                  ))}
                </div>
              )}
            </section>
            <aside className="min-w-0 space-y-10">
              <Tour hub={h} />
              <Demand hub={h} canVote={voter} onChange={(demand) => hub.set((d) => ({ ...d, demand }))} />
            </aside>
          </div>
        )}

        {hubless && <ComingSoon name={artist.name} />}

        {h && !hubless && <Clips artistSlug={artist.slug} artistName={artist.name} events={upcoming} />}

        <h2 className="mb-6 text-4xl font-black tracking-tight text-ink">Pe WAVEZ</h2>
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

/** Abonează-te (gratuit): abonarea ține locul urmăririi. */
function HubActions({ hub, reload, extra }: { hub: ArtistHub; onChange: (fn: (d: ArtistHub) => ArtistHub) => void; reload: () => void; extra?: ReactNode }) {
  const { hash } = useLocation()
  // linkul #abonamente (de pe lacătul din feed) deschide direct alegerea abonamentului
  const [subOpen, setSubOpen] = useState(() => hash === '#abonamente' && hub.tiers.length > 0 && !hub.subscribed)
  const [, setParams] = useSearchParams()
  const slug = hub.artist.slug

  // lacătul de pe o postare deschide alegerea abonamentului
  useEffect(() => {
    const open = () => setSubOpen(true)
    window.addEventListener('hub:subscribe', open)
    return () => window.removeEventListener('hub:subscribe', open)
  }, [])

  return (
    <div className="mt-5 flex flex-wrap items-center gap-3">
      {hub.subscribed ? (
        <span className="flex items-center gap-2 rounded-full bg-primary/15 px-5 py-3 font-bold text-price"><Check size={18} aria-hidden="true" /> Abonat</span>
      ) : hub.tiers.length > 0 && (
        <button type="button" onClick={() => setSubOpen(true)} className="flex items-center gap-2 rounded-full bg-primary px-6 py-3 font-black text-on-primary hover:bg-primary-hover">
          <Sparkles size={18} aria-hidden="true" /> Abonează-te
        </button>
      )}
      {extra}
      {hub.subscribed && <span className="flex items-center gap-1.5 text-sm text-muted"><BellRing size={15} aria-hidden="true" /> Îi vezi postările în <Link to="/comunitate" className="text-link underline">Comunitate</Link></span>}
      {hub.tiers.length > 0 && (
        <SubscribeDialog open={subOpen} onClose={() => setSubOpen(false)} artistSlug={slug} artistName={hub.artist.name} tiers={hub.tiers}
          onDone={() => { reload(); setParams({ abonat: '1' }, { replace: true }) }} />
      )}
    </div>
  )
}

/** Din antet, la „Vreau concert aici” (pe telefon secțiunea e sub postări). Dacă ai votat deja, spune pentru ce oraș. */
function WantHere({ hub }: { hub: ArtistHub }) {
  const voted = hub.demand.filter((d) => d.voted)
  const go = (e: MouseEvent<HTMLAnchorElement>) => {
    const el = document.getElementById('vreau')
    if (!el) return
    e.preventDefault()
    el.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
    el.focus({ preventScroll: true })
    window.history.replaceState(window.history.state, '', '#vreau')
  }
  return (
    <a href="#vreau" onClick={go}
      className="flex items-center gap-2 rounded-full border border-line-strong px-5 py-3 font-bold transition-colors hover:border-primary hover:text-price">
      {voted.length ? <Check size={18} aria-hidden="true" className="text-success" /> : <MapPin size={18} aria-hidden="true" />}
      {voted.length ? `Ai cerut concert în ${voted[0].city}${voted.length > 1 ? ` și încă ${voted.length - 1}` : ''}` : 'Vreau concert în orașul meu'}
    </a>
  )
}

function Tour({ hub }: { hub: ArtistHub }) {
  const [now] = useState(() => Date.now())
  const list = hub.tour.filter((t) => new Date(t.date).getTime() >= now).slice(0, 8)
  if (!list.length) return null
  return (
    <section aria-labelledby="turneu">
      <h2 id="turneu" className="mb-3 text-3xl font-black tracking-tight">Turneu</h2>
      <ol className="divide-y divide-line border-y border-line">
        {list.map((t) => (
          <li key={t.id} className="flex items-center gap-4 py-3">
            <span className="w-12 shrink-0 text-center leading-none">
              <span className="block font-display text-2xl">{new Date(t.date).getDate()}</span>
              <span className="text-xs font-bold text-muted">{formatDate(t.date, { month: 'short' })}</span>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-bold">{t.city}</span>
              <span className="flex items-center gap-1 truncate text-xs text-muted"><MapPin size={12} aria-hidden="true" />{t.venue}</span>
            </span>
            {t.event_slug ? (
              <Link to={`/eveniment/${t.event_slug}`} className="flex shrink-0 items-center gap-1 rounded-full bg-primary px-3 py-1.5 text-xs font-black text-on-primary hover:bg-primary-hover">
                <Ticket size={13} aria-hidden="true" /> Bilet
              </Link>
            ) : t.ticket_url && (
              <a href={t.ticket_url} target="_blank" rel="noopener noreferrer" className="flex shrink-0 items-center gap-1 rounded-full border border-line-strong px-3 py-1.5 text-xs font-bold hover:bg-ink hover:text-canvas">
                Extern <ExternalLink size={12} aria-hidden="true" /><span className="sr-only">(se deschide într-o filă nouă)</span>
              </a>
            )}
          </li>
        ))}
      </ol>
    </section>
  )
}

/** „Vreau concert aici”: harta orașelor și votul. */
function Demand({ hub, canVote, onChange }: { hub: ArtistHub; canVote: boolean; onChange: (d: CityDemand[]) => void }) {
  const { user } = useAuth()
  const nav = useNavigate()
  const [busy, setBusy] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [showAll, setShowAll] = useState(false)

  // alte orașe în care se poate vota: cele din calendarul unic, fără cele deja cerute sau cu concert anunțat
  const all = useLoad<TourDate[]>(() => getTour(), [])
  const options = useMemo(() => {
    const skip = new Set([...hub.demand.map((d) => d.city), ...hub.tour.map((t) => t.city)])
    return [...new Set((all.data ?? []).filter((t) => !t.event_slug && !skip.has(t.city)).map((t) => t.city))].sort()
  }, [all.data, hub.demand, hub.tour])
  const [more, setMore] = useState(false)

  const vote = async (city: string) => {
    if (!user) return nav(loginLink())
    setBusy(city)
    setMsg(null)
    try {
      onChange(await voteCity(hub.artist.slug, city))
      setMsg(`Mulțumim! Votul tău pentru ${city} a fost numărat.`)
      toast({ title: `Ai votat pentru ${city}`, body: `${hub.artist.name} vede cererea în studio. +10 puncte.`, action: { to: '/puncte', label: 'Vezi punctele' }, tone: 'success' })
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Votul n-a mers.')
    } finally {
      setBusy(null)
    }
  }

  if (!hub.demand.length && (!canVote || !options.length)) return null
  const list = showAll ? hub.demand : hub.demand.slice(0, 5)
  const max = Math.max(1, ...hub.demand.map((x) => x.votes))
  return (
    <section aria-labelledby="vreau">
      <h2 id="vreau" tabIndex={-1} className="scroll-mt-24 text-3xl font-black tracking-tight focus:outline-none">Vreau concert aici</h2>
      <p className="mb-4 mt-1 text-sm text-muted">
        {canVote
          ? <>Votează orașul tău. {hub.artist.name} vede harta și știe unde e așteptat. <strong className="text-ink">+10 puncte</strong> pentru fiecare vot.</>
          : <>Unde îl așteaptă fanii pe {hub.artist.name}. Votează doar conturile de fan.</>}
      </p>
      {canVote && !user && (
        <Link to={loginLink()} className="mb-4 flex items-center gap-2 rounded-2xl bg-surface p-3 text-sm hover:bg-subtle">
          <LogIn size={16} aria-hidden="true" className="shrink-0 text-primary" /> Intră în cont ca să votezi pentru orașul tău.
        </Link>
      )}
      <Suspense fallback={<PageSpinner label="Se încarcă harta…" />}>
        <DemandMap demand={hub.demand} tour={hub.tour.filter((t) => !t.event_slug)} />
      </Suspense>
      <p className="mt-2 flex gap-4 text-xs text-muted">
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-full bg-amber-500" aria-hidden="true" /> voturi</span>
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-full bg-cyan-400" aria-hidden="true" /> concert anunțat</span>
      </p>
      <ul className="mt-4 space-y-2">
        {list.map((d) => (
          <li key={d.city} className="flex items-center gap-3">
            <span className="min-w-0 flex-1">
              <span className="flex justify-between text-sm"><span className="font-bold">{d.city}</span><span className="tabular-nums text-muted">{d.votes}</span></span>
              <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
                <span className="block h-full rounded-full bg-primary" style={{ width: `${(100 * d.votes) / max}%` }} />
              </span>
            </span>
            {!canVote ? null : d.voted ? (
              <span className="flex w-24 shrink-0 items-center justify-center gap-1 text-xs font-bold text-success"><Check size={14} aria-hidden="true" /> Ai votat</span>
            ) : (
              <button type="button" onClick={() => vote(d.city)} disabled={busy !== null}
                className="min-h-10 w-24 shrink-0 rounded-full border border-line-strong px-3 text-xs font-bold hover:border-primary hover:text-price disabled:opacity-60">
                {busy === d.city ? '…' : 'Votează'}<span className="sr-only"> {d.city}</span>
              </button>
            )}
          </li>
        ))}
      </ul>
      {hub.demand.length > 5 && (
        <button type="button" onClick={() => setShowAll((s) => !s)} className="mt-2 text-sm text-link underline">{showAll ? 'Arată mai puține' : `Toate cele ${hub.demand.length} orașe`}</button>
      )}
      {canVote && options.length > 0 && (
        <div className="mt-4">
          <button type="button" onClick={() => setMore((m) => !m)} aria-expanded={more} className="mb-2 flex items-center gap-1 text-sm font-bold text-link">
            <Plus size={14} aria-hidden="true" /> Orașul tău nu e aici?
          </button>
          {more && <div className="flex flex-wrap gap-2">
            {options.map((c) => (
              <button key={c} type="button" onClick={() => vote(c)} disabled={busy !== null}
                className="flex min-h-10 items-center gap-1 rounded-full border border-dashed border-line-strong px-3 text-xs font-bold hover:border-primary hover:text-price">
                <Plus size={13} aria-hidden="true" /> {c}
              </button>
            ))}
          </div>}
        </div>
      )}
      {msg && <p role="status" className="mt-3 text-sm text-muted">{msg}</p>}
    </section>
  )
}

/** Artist fără hub încă: spunem clar și trimitem spre cei care au (#106). */
function ComingSoon({ name }: { name: string }) {
  const hubs = useHubs()
  return (
    <section aria-labelledby="in-curand" className="mb-16 rounded-2xl border border-dashed border-line-strong p-6">
      <h2 id="in-curand" className="flex items-center gap-2 text-2xl font-black tracking-tight"><Sparkles size={20} aria-hidden="true" className="text-price" /> Comunitatea lui {name} se deschide în curând</h2>
      <p className="mt-2 max-w-2xl text-muted">Aici vor apărea postările, sneak peek-urile, listening party-urile și abonamentele. Te anunțăm când pornește.</p>
      {(hubs.data?.length ?? 0) > 0 && (
        <p className="mt-4 text-sm">
          <span className="text-muted">Deja pe WAVEZ: </span>
          {hubs.data!.map((x, i) => (
            <span key={x.artist.slug}>{i > 0 && ', '}<Link to={`/artist/${x.artist.slug}`} className="font-bold text-link underline">{x.artist.name}</Link></span>
          ))}
        </p>
      )}
    </section>
  )
}
