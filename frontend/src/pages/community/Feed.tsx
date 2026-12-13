// Owner: Robert. Task: docs/team/robert.md, „WAVEZ” P1 (4). Comunitatea: căutare, artiștii ca story-uri, filtre pe feluri
// de postări și feed-ul; în dreapta, prietenii (codul tău, intră cu un cod), artiști de urmărit și abonamentele (#106).
// Fără artiști urmăriți, feed-ul arată ce e nou la toți artiștii de pe WAVEZ, ca pagina să nu fie goală.
import { LogIn, Plus, Search, UserPlus, X } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { getFeed, getGroups } from '../../api/client'
import type { FriendGroup, Post } from '../../api/types'
import { ArtistAvatar, PersonAvatar } from '../../components/community/Avatar'
import CityVoteCard from '../../components/community/CityVoteCard'
import FriendsCard, { friendsOf } from '../../components/community/FriendsCard'
import HubArtists, { ArtistStories } from '../../components/community/HubArtists'
import { useHubs } from '../../components/community/hubs'
import MySubscriptions from '../../components/community/MySubscriptions'
import PhotoCredits from '../../components/community/PhotoCredit'
import PostCard, { KIND_TONE } from '../../components/community/PostCard'
import PostComposer from '../../components/community/PostComposer'
import { POST_KIND, compact, loginLink, useLoad } from '../../components/community/useCommunity'
import { ErrorView, Loading } from '../../components/discovery/StateViews'
import { Button } from '../../components/ui'
import { useAuth } from '../../state/AuthContext'
import '../../components/discovery/type.css'

const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

export default function Feed() {
  const { user, loading: authLoading } = useAuth()
  const feed = useLoad<Post[]>(user ? () => getFeed() : null, [user?.id])
  const groups = useLoad<FriendGroup[]>(user ? () => getGroups() : null, [user?.id])
  const hubs = useHubs()
  const [q, setQ] = useState('')
  const [kind, setKind] = useState<string | null>(null)

  const mine = feed.data ?? []
  // toate postările artiștilor cu hub, cele mai noi primele: pentru cine nu urmărește încă pe nimeni și pentru căutare
  const everyone = useMemo(
    () => (hubs.data ?? []).flatMap((h) => h.posts).sort((a, b) => b.published_at.localeCompare(a.published_at)),
    [hubs.data],
  )
  const personal = !!user && mine.length > 0
  const source = personal ? mine : everyone

  const updatePost = (np: Post) => {
    if (personal) feed.set((list) => list.map((x) => (x.id === np.id ? np : x)))
    hubs.set((l) => l.map((h) => (h.artist.slug === np.artist_slug ? { ...h, posts: h.posts.map((x) => (x.id === np.id ? np : x)) } : h)))
  }

  const term = norm(q.trim())
  const searching = term.length > 0
  const artistHits = searching ? (hubs.data ?? []).filter((h) => norm(h.artist.name).includes(term)) : []
  const friendHits = searching ? friendsOf(groups.data ?? []).filter((f) => norm(f.first_name).includes(term)) : []
  const pool = searching ? [...new Map([...source, ...everyone].map((p) => [p.id, p])).values()] : source
  const posts = pool.filter((p) =>
    (!kind || p.kind === kind) && (!searching || norm(`${p.title} ${p.body} ${p.artist_name}`).includes(term)))

  const kinds = Object.keys(POST_KIND).filter((k) => source.some((p) => p.kind === k) || k === kind)
  const loadingPosts = authLoading || (user && feed.loading) || (!personal && hubs.loading)

  return (
    <div className="min-h-full bg-canvas text-ink">
      <div className="mx-auto max-w-[1200px] px-[var(--m)] pt-6 pb-20 sm:pt-10">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-[clamp(2.4rem,6vw,4.5rem)] leading-[0.95] font-bold tracking-tight">Comunitate</h1>
            <p className="mt-2 text-[17px] text-muted">Artiștii tăi, gașca ta și tot ce e nou.</p>
          </div>
          <Button to="/prieteni?adauga=1" icon={<UserPlus size={18} aria-hidden="true" />}>Adaugă prieteni</Button>
        </header>

        <div role="search" className="relative mt-6">
          <label htmlFor="cauta-comunitate" className="sr-only">Caută artiști, postări sau prieteni</label>
          <Search size={20} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-5 -translate-y-1/2 text-faint" />
          <input id="cauta-comunitate" type="search" value={q} onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setQ('')}
            placeholder="Caută artiști, postări, prieteni" autoComplete="off"
            className="min-h-14 w-full rounded-full bg-surface pr-14 pl-13 text-[16px] placeholder:text-faint focus:bg-subtle focus:outline-2 focus:outline-focus [&::-webkit-search-cancel-button]:hidden" />
          {q && (
            <button type="button" onClick={() => setQ('')} className="absolute top-1/2 right-2 grid size-10 -translate-y-1/2 place-items-center rounded-full text-muted hover:bg-canvas hover:text-ink">
              <X size={18} aria-hidden="true" /><span className="sr-only">Șterge căutarea</span>
            </button>
          )}
        </div>

        {!searching && hubs.data && hubs.data.length > 0 && (
          <div className="mt-7">
            <ArtistStories hubs={hubs.data} lead={
              <li className="snap-start">
                <Link to="/prieteni?adauga=1" className="group flex w-[76px] flex-col items-center gap-2 text-center sm:w-[88px]">
                  <span className="grid size-[76px] place-items-center rounded-full bg-surface text-primary transition-[background-color,transform] duration-200 group-hover:bg-subtle group-active:scale-95 sm:size-[88px]">
                    <Plus size={30} aria-hidden="true" />
                  </span>
                  <span className="w-full truncate text-[13px] font-medium text-muted group-hover:text-ink">Prieteni</span>
                </Link>
              </li>
            } />
          </div>
        )}

        <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
          <main className="min-w-0">
            {/* contul de artist postează direct din Comunitate (text și widgeturi), pe hub-ul lui */}
            {user?.role === 'artist' && user.artist_slug && !searching && (
              <PostComposer artistSlug={user.artist_slug} artistName={hubs.data?.find((h) => h.artist.slug === user.artist_slug)?.artist.name} onPosted={(p) => {
                feed.set((list) => [p, ...(list ?? [])])
                hubs.set((l) => l.map((h) => (h.artist.slug === p.artist_slug ? { ...h, posts: [p, ...h.posts] } : h)))
              }} />
            )}
            {searching && (artistHits.length > 0 || friendHits.length > 0) && (
              <section aria-label="Oameni găsiți" className="mb-6 rounded-[28px] bg-surface p-2">
                <ul>
                  {artistHits.map((h) => (
                    <li key={h.artist.slug}>
                      <Link to={`/artist/${h.artist.slug}`} className="flex items-center gap-3 rounded-[20px] p-3 hover:bg-subtle">
                        <ArtistAvatar slug={h.artist.slug} name={h.artist.name} className="size-11 text-lg" />
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold">{h.artist.name}</span>
                          <span className="block text-[13px] text-faint">Artist · {compact(h.followers)} fani</span>
                        </span>
                        {h.subscribed && <span className="rounded-full bg-subtle px-3 py-1 text-[12px] text-muted">Abonat</span>}
                      </Link>
                    </li>
                  ))}
                  {friendHits.map((f) => (
                    <li key={f.user_id}>
                      <Link to={`/prieteni?om=${f.user_id}`} className="flex items-center gap-3 rounded-[20px] p-3 hover:bg-subtle">
                        <PersonAvatar name={f.first_name} seed={String(f.user_id)} className="size-11 text-lg" />
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold">{f.first_name}</span>
                          <span className="block text-[13px] text-faint">Prieten · {f.group}</span>
                        </span>
                        <span className="text-[13px] font-semibold text-wave">Vezi pe hartă</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-2xl font-bold tracking-tight">
                {searching ? 'Postări' : personal ? 'Pentru tine' : 'Nou pe WAVEZ'}
              </h2>
            </div>
            {kinds.length > 1 && (
              <div className="cm-scroll -mx-[var(--m)] mt-3 flex gap-2 overflow-x-auto px-[var(--m)] lg:mx-0 lg:flex-wrap lg:px-0" role="group" aria-label="Filtrează postările">
                <Chip on={!kind} onClick={() => setKind(null)}>Toate</Chip>
                {kinds.map((k) => (
                  <Chip key={k} on={kind === k} tone={KIND_TONE[k]} onClick={() => setKind(kind === k ? null : k)}>{POST_KIND[k]}</Chip>
                ))}
              </div>
            )}

            <div className="mt-4">
              {loadingPosts ? (
                <Loading />
              ) : user && feed.error ? (
                <ErrorView message={feed.error} />
              ) : posts.length === 0 ? (
                <div className="rounded-[28px] bg-surface px-6 py-12 text-center">
                  <Search className="mx-auto text-faint" size={26} aria-hidden="true" />
                  <p className="mt-3 font-display text-xl font-bold">{searching ? `Nimic pentru „${q.trim()}”` : 'Liniște deocamdată'}</p>
                  <p className="mt-1 text-muted">{searching ? 'Încearcă alt nume sau alt cuvânt.' : 'Abonează-te gratuit la câțiva artiști și postările lor apar aici.'}</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {!user && !searching && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[28px] bg-primary px-5 py-4 text-on-primary">
                      <p className="font-display text-lg font-bold">Abonează-te gratuit la artiști și fă-ți feed-ul tău.</p>
                      <Link to={loginLink()} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-canvas px-5 text-sm font-semibold text-ink transition-transform active:scale-95">
                        <LogIn size={16} aria-hidden="true" /> Intră în cont
                      </Link>
                    </div>
                  )}
                  {posts.map((p) => <PostCard key={p.id} post={p} showArtist onChange={updatePost} />)}
                </div>
              )}
            </div>
          </main>

          <aside className="space-y-4">
            {/* „Vreau concert aici” pentru orice artist cu hub, fără să intri pe pagina lui (fanii și vizitatorii).
                Pleacă odată cu pagina; restul coloanei rămâne lipit sus, ca înainte, și încape în ecran. */}
            <CityVoteCard hubs={hubs} />
            <div className="space-y-4 lg:sticky lg:top-24">
              <FriendsCard groups={groups} />
              <HubArtists hubs={hubs} onChange={feed.reload} />
              {hubs.data && <MySubscriptions hubs={hubs.data} onChanged={() => { hubs.reload(); feed.reload() }} />}
            </div>
          </aside>
        </div>
        {/* creditele fotografiilor de artist arătate pe pagină (avatare și postări): autor, licență, sursă */}
        <PhotoCredits className="mt-10"
          artists={[...(hubs.data ?? []).map((h) => h.artist), ...source.map((p) => ({ slug: p.artist_slug, name: p.artist_name }))]} />
      </div>
    </div>
  )
}

function Chip({ on, tone, onClick, children }: { on: boolean; tone?: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on}
      className={`min-h-10 shrink-0 rounded-full px-4 text-[14px] font-semibold whitespace-nowrap transition-[background-color,color,transform] duration-150 active:scale-95 ${
        on ? (tone ?? 'bg-ink text-canvas') : 'bg-surface text-muted hover:bg-subtle hover:text-ink'}`}>
      {children}
    </button>
  )
}
