// Owner: Robert. O postare a artistului: noutate, sneak peek (cu lacăt pentru cine nu e abonat), listening party.
import { Headphones, Heart, Lock, MessageCircle, Radio } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { likePost } from '../../api/client'
import type { Post } from '../../api/types'
import { useAuth } from '../../state/AuthContext'
import { photoFor } from '../discovery/photos'
import Comments from './Comments'
import SnippetPlayer from './SnippetPlayer'
import ListeningRoom from './ListeningRoom'
import { partyState, type PartyPost } from './partySynth'
import { POST_KIND, fromNow, loginLink } from './useCommunity'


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

  const like = async () => {
    if (!user) return nav(loginLink())
    setBusy(true)
    try {
      onChange?.(await likePost(post.id))
    } finally {
      setBusy(false)
    }
  }

  return (
    <article id={`postare-${post.id}`} className={`scroll-mt-24 rounded-2xl border bg-surface p-5 transition-colors ${highlight ? 'border-primary ring-2 ring-primary/40' : 'border-line'}`} aria-labelledby={`post-${post.id}`}>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-bold uppercase tracking-wider">
        <span className={post.kind === 'sneak_peek' || post.kind === 'merch_drop' ? 'text-price' : post.kind === 'listening_party' ? 'text-link' : 'text-muted'}>{POST_KIND[post.kind] ?? post.kind}</span>
        {post.early_access_until && new Date(post.early_access_until).getTime() > now && (
          <span className="rounded-full bg-primary/15 px-2 py-0.5 text-price">În premieră pentru abonați</span>
        )}
        <span className="font-normal normal-case tracking-normal text-muted">
          {showArtist && <><Link to={`/artist/${post.artist_slug}`} className="font-bold text-ink hover:text-price">{post.artist_name}</Link> · </>}
          <time dateTime={post.published_at}>{fromNow(post.published_at)}</time>
        </span>
      </p>
      <h3 id={`post-${post.id}`} className="mt-2 text-xl font-black leading-tight">{post.title}</h3>

      {post.locked ? (
        <div className="relative mt-3 overflow-hidden rounded-xl border border-primary/30 bg-raised p-5">
          {/* text încețoșat doar ca decor; conținutul real nu vine din backend */}
          <div aria-hidden="true" className="absolute inset-5 select-none space-y-2 blur-sm">
            <div className="h-3 w-11/12 rounded bg-line-strong" />
            <div className="h-3 w-9/12 rounded bg-line-strong" />
            <div className="h-3 w-10/12 rounded bg-line-strong" />
          </div>
          <div className="relative grid place-items-center bg-raised/60 text-center">
            <div>
              <p className="flex items-center justify-center gap-2 font-bold"><Lock size={16} aria-hidden="true" /> Doar pentru abonați{post.early_access_until && `, încă ${fromNow(post.early_access_until).replace('în ', '')}`}</p>
              {onSubscribe ? (
                <button type="button" onClick={onSubscribe} className="mt-3 rounded-full bg-primary px-5 py-2 text-sm font-black uppercase tracking-wide text-on-primary hover:bg-primary-hover">Abonează-te ca să-l vezi</button>
              ) : (
                <Link to={`/artist/${post.artist_slug}#abonamente`} className="mt-3 inline-block rounded-full bg-primary px-5 py-2 text-sm font-black uppercase tracking-wide text-on-primary hover:bg-primary-hover">Abonează-te ca să-l vezi</Link>
              )}
            </div>
          </div>
        </div>
      ) : (
        <>
          {post.body && <p className="mt-2 whitespace-pre-line text-ink/85">{post.body}</p>}
          {post.kind !== 'listening_party' && post.tracks?.[0] && <SnippetPlayer track={post.tracks[0]} />}
          {(post.kind === 'behind_scenes' || post.kind === 'news' || post.kind === 'merch_drop') && (
            <img src={photoFor(post.id).sm} alt="" loading="lazy" decoding="async" width={640} height={360}
              className="mt-3 aspect-video w-full rounded-xl object-cover" />
          )}
        </>
      )}

      {post.kind === 'listening_party' && !post.locked && <PartyClock post={post} onCommented={() => onChange?.({ ...post, comments_count: post.comments_count + 1 })} />}

      <div className="mt-4 flex items-center gap-5 text-sm text-muted">
        <button type="button" onClick={like} disabled={busy} aria-pressed={post.liked}
          className={`flex min-h-11 items-center gap-1.5 rounded-full px-2 hover:text-ink ${post.liked ? 'text-danger' : ''}`}>
          <Heart size={18} aria-hidden="true" fill={post.liked ? 'currentColor' : 'none'} /> {post.likes}
          <span className="sr-only">{post.liked ? 'Îți place. Apasă ca să anulezi.' : 'Apreciază'}</span>
        </button>
        {!post.locked && (
          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
            className="flex min-h-11 items-center gap-1.5 rounded-full px-2 hover:text-ink">
            <MessageCircle size={18} aria-hidden="true" /> {post.comments_count}<span className="sr-only">comentarii{open ? ', ascunde' : ', arată'}</span>
          </button>
        )}
      </div>
      {open && !post.locked && (
        <Comments postId={post.id} onAdded={() => onChange?.({ ...post, comments_count: post.comments_count + 1 })} />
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
    <div className={`mt-4 rounded-xl px-4 py-3 ${live ? 'bg-danger/15' : 'bg-raised'}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-sm font-bold">
          <Radio size={16} aria-hidden="true" className={live ? 'v-ping text-danger' : 'text-link'} />
          {live ? 'Live acum' : phase === 'over' ? 'S-a încheiat' : `Începe ${new Date(start).toLocaleString('ro-RO', { weekday: 'long', hour: '2-digit', minute: '2-digit' })}`}
        </p>
        {phase === 'waiting' && (
          <p className="font-display text-2xl tabular-nums">
            {left >= 864e5 && <>{Math.floor(left / 864e5)}z </>}{pad(Math.floor(left / 36e5) % 24)}:{pad(Math.floor(left / 6e4) % 60)}:{pad(Math.floor(left / 1e3) % 60)}
          </p>
        )}
      </div>
      <button type="button" onClick={() => setOpen(true)}
        className={`mt-3 flex w-full items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-black uppercase tracking-wide sm:w-auto ${live ? 'bg-primary text-on-primary hover:bg-primary-hover' : 'border border-line-strong hover:border-ink'}`}>
        <Headphones size={16} aria-hidden="true" />
        {live ? 'Intră în cameră' : phase === 'waiting' ? 'Intră în sala de așteptare' : 'Ascultă reluarea'}
      </button>
      <ListeningRoom post={post} open={open} onClose={() => setOpen(false)} onCommented={onCommented} />
    </div>
  )
}
