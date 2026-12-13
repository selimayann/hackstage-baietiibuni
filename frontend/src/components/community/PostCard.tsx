// Owner: Robert. O postare a artistului: noutate, sneak peek (cu lacăt pentru cine nu e abonat), listening party.
import { Headphones, Heart, Lock, MessageCircle, Radio } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { likePost } from '../../api/client'
import type { Post } from '../../api/types'
import { useAuth } from '../../state/AuthContext'
import { photoFor } from '../discovery/photos'
import Comments from './Comments'
import Interaction from './Interactions'
import Widget from './Widgets'
import SnippetPlayer from './SnippetPlayer'
import ListeningRoom from './ListeningRoom'
import { partyState, type PartyPost } from './partySynth'
import { POST_KIND, compact, fromNow, loginLink } from './useCommunity'
import { ArtistAvatar } from './Avatar'
import { artistPhoto } from './artistPhotos'
import { PhotoCredit } from './PhotoCredit'
import './community.css'


/** Culoarea fiecărui fel de postare: aceeași pe card și pe filtrele din Comunitate. */
export const KIND_TONE: Record<string, string> = {
  news: 'bg-pop-cyan text-canvas',
  sneak_peek: 'bg-pop-lime text-canvas',
  listening_party: 'bg-pop-pink text-canvas',
  behind_scenes: 'bg-pop-sun text-canvas',
  merch_drop: 'bg-pop-coral text-canvas',
  question: 'bg-pop-pink text-canvas',
  poll: 'bg-pop-cyan text-canvas',
  giveaway: 'bg-pop-sun text-canvas',
  quiz: 'bg-pop-sun text-canvas',
  slider: 'bg-pop-pink text-canvas',
  countdown: 'bg-pop-cyan text-canvas',
  event: 'bg-pop-lime text-canvas',
  meetup: 'bg-pop-lime text-canvas',
  reactions: 'bg-pop-coral text-canvas',
  challenge: 'bg-pop-coral text-canvas',
}

export default function PostCard({ post, onChange, onSubscribe, showArtist = false, highlight = false }: {
  post: Post
  /** postarea la care a dus un link (?post=) sau abonarea abia făcută */
  highlight?: boolean
  onChange?: (p: Post) => void
  /** deschide alegerea abonamentului (pe hub); fără el, lacătul duce la hub */
  onSubscribe?: () => void
  showArtist?: boolean
}) {
  const { user } = useAuth()
  const nav = useNavigate()
  const [busy, setBusy] = useState(false)
  const [now] = useState(() => Date.now())
  const [open, setOpen] = useState(false)
  const [pop, setPop] = useState(0)

  const like = async () => {
    if (!user) return nav(loginLink())
    if (!post.liked) setPop((n) => n + 1)
    setBusy(true)
    try {
      onChange?.(await likePost(post.id))
    } finally {
      setBusy(false)
    }
  }

  const premiere = post.early_access_until && new Date(post.early_access_until).getTime() > now
  const photo = post.kind === 'behind_scenes' || post.kind === 'news' || post.kind === 'merch_drop'
  // Anunțul unui concert arată artistul, cu fotografia lui reală și creditul ei. Culisele și merch-ul rămân pe poza de
  // atmosferă: o fotografie reală acolo ar trece drept imaginea din postare, iar postările sunt de exemplu.
  const portrait = post.kind === 'news' ? artistPhoto(post.artist_slug, post.artist_name) : undefined
  const kind = (
    <span className={`rounded-full px-2.5 py-1 text-[12px] font-semibold ${KIND_TONE[post.kind] ?? 'bg-subtle text-ink'}`}>{POST_KIND[post.kind] ?? post.kind}</span>
  )

  return (
    <article id={`postare-${post.id}`} aria-labelledby={`post-${post.id}`}
      className={`scroll-mt-24 rounded-[28px] bg-surface p-4 sm:p-5 transition-shadow ${highlight ? 'ring-2 ring-primary' : ''}`}>
      <header className="flex items-center gap-3">
        {showArtist && (
          <Link to={`/artist/${post.artist_slug}`} tabIndex={-1} aria-hidden="true">
            <ArtistAvatar slug={post.artist_slug} name={post.artist_name} className="size-11 text-lg" />
          </Link>
        )}
        <p className="min-w-0 flex-1 text-[14px] leading-tight">
          {showArtist && <Link to={`/artist/${post.artist_slug}`} className="-my-3 block truncate py-3 font-semibold text-ink hover:text-primary">{post.artist_name}</Link>}
          <time dateTime={post.published_at} className="text-faint">{fromNow(post.published_at)}</time>
          {premiere && <span className="text-faint"> · <span className="text-primary">în premieră</span></span>}
        </p>
        {kind}
      </header>
      <h3 id={`post-${post.id}`} className="mt-4 font-display text-[22px] font-bold leading-tight tracking-tight text-balance">{post.title}</h3>

      {post.locked ? (
        <div className="relative mt-3 aspect-[16/9] overflow-hidden rounded-[20px] bg-subtle sm:aspect-[3/1]">
          <img src={photoFor(post.id).sm} alt="" aria-hidden="true" loading="lazy" decoding="async"
            className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-xl" />
          <div className="relative grid h-full place-items-center p-5 text-center">
            <div>
              <span className="mx-auto grid size-12 place-items-center rounded-full bg-canvas/70 text-primary"><Lock size={20} aria-hidden="true" /></span>
              <p className="mt-3 font-semibold">Doar pentru abonați{post.early_access_until && `, încă ${fromNow(post.early_access_until).replace('în ', '')}`}</p>
              {onSubscribe ? (
                <button type="button" onClick={onSubscribe} className="mt-3 min-h-11 rounded-full bg-primary px-5 text-sm font-semibold text-on-primary transition-transform hover:bg-primary-hover active:scale-95">Deblochează</button>
              ) : (
                <Link to={`/artist/${post.artist_slug}#abonamente`} className="mt-3 inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-sm font-semibold text-on-primary transition-transform hover:bg-primary-hover active:scale-95">Deblochează</Link>
              )}
            </div>
          </div>
        </div>
      ) : (
        <>
          {post.body && <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-ink/80">{post.body}</p>}
          {post.kind !== 'listening_party' && post.tracks?.[0] && <SnippetPlayer track={post.tracks[0]} />}
          {photo && (portrait ? (
            <figure className="mt-4">
              <img src={portrait.src} alt={post.artist_name} loading="lazy" decoding="async" width={portrait.width} height={portrait.height}
                className="aspect-[16/10] w-full rounded-[20px] object-cover" />
              <figcaption className="mt-1.5 text-[12px] text-faint"><PhotoCredit photo={portrait} /></figcaption>
            </figure>
          ) : (
            <img src={photoFor(post.id).sm} alt="" loading="lazy" decoding="async" width={640} height={360}
              className="mt-4 aspect-[16/10] w-full rounded-[20px] object-cover" />
          ))}
        </>
      )}

      {!post.locked && <Interaction post={post} onChange={onChange} />}
      {!post.locked && <Widget post={post} onChange={onChange} />}

      {post.kind === 'listening_party' && !post.locked && <PartyClock post={post} onCommented={() => onChange?.({ ...post, comments_count: post.comments_count + 1 })} />}

      <div className="mt-3 -mb-1 flex items-center gap-1 text-[15px] text-muted">
        <button type="button" onClick={like} disabled={busy} aria-pressed={post.liked}
          className={`flex min-h-11 items-center gap-2 rounded-full px-3 transition-[background-color,color,transform] duration-150 hover:bg-subtle active:scale-90 ${post.liked ? 'text-pop-pink' : 'hover:text-ink'}`}>
          <Heart key={pop} size={20} aria-hidden="true" fill={post.liked ? 'currentColor' : 'none'} className={pop ? 'cm-heart-pop' : ''} />
          <span className="tabular-nums">{compact(post.likes)}</span>
          <span className="sr-only">{post.liked ? 'Îți place. Apasă ca să anulezi.' : 'Apreciază'}</span>
        </button>
        {!post.locked && (
          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
            className={`flex min-h-11 items-center gap-2 rounded-full px-3 transition-[background-color,color,transform] duration-150 hover:bg-subtle hover:text-ink active:scale-90 ${open ? 'text-ink' : ''}`}>
            <MessageCircle size={20} aria-hidden="true" /> <span className="tabular-nums">{post.comments_count}</span><span className="sr-only">comentarii{open ? ', ascunde' : ', arată'}</span>
          </button>
        )}
      </div>
      {open && !post.locked && (
        <Comments postId={post.id} className="mt-3 border-t border-line pt-4" onAdded={() => onChange?.({ ...post, comments_count: post.comments_count + 1 })} />
      )}
    </article>
  )
}

function PartyClock({ post, onCommented }: { post: PartyPost; onCommented: () => void }) {
  const [now, setNow] = useState(() => Date.now())
  const [params, setParams] = useSearchParams()
  // ?party=<id> deschide camera direct (link din notificare sau de pe Acasă)
  const open = params.get('party') === post.id
  const setOpen = (on: boolean) => {
    const next = new URLSearchParams(params)
    if (on) next.set('party', post.id)
    else next.delete('party')
    setParams(next, { replace: true })
  }
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  const { phase, start } = partyState(post, now)
  const left = start - now
  const live = phase === 'live'
  const pad = (n: number) => String(n).padStart(2, '0')
  return (
    <div className={`mt-4 rounded-[20px] px-4 py-4 ${live ? 'bg-pop-pink/15' : 'bg-subtle'}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <Radio size={16} aria-hidden="true" className={live ? 'v-ping text-pop-pink' : 'text-pop-cyan'} />
          {live ? 'Live acum' : phase === 'over' ? 'S-a încheiat' : `Începe ${new Date(start).toLocaleString('ro-RO', { weekday: 'long', hour: '2-digit', minute: '2-digit' })}`}
        </p>
        {phase === 'waiting' && (
          <p className="font-display text-2xl tabular-nums">
            {left >= 864e5 && <>{Math.floor(left / 864e5)}z </>}{pad(Math.floor(left / 36e5) % 24)}:{pad(Math.floor(left / 6e4) % 60)}:{pad(Math.floor(left / 1e3) % 60)}
          </p>
        )}
      </div>
      <button type="button" onClick={() => setOpen(true)}
        className={`mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition-transform active:scale-95 sm:w-auto ${live ? 'bg-primary text-on-primary hover:bg-primary-hover' : 'bg-ink text-canvas hover:bg-primary'}`}>
        <Headphones size={16} aria-hidden="true" />
        {live ? 'Intră în cameră' : phase === 'waiting' ? 'Intră în sala de așteptare' : 'Ascultă reluarea'}
      </button>
      <ListeningRoom post={post} open={open} onClose={() => setOpen(false)} onCommented={onCommented} />
    </div>
  )
}
