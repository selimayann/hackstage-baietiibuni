// Owner: Robert (scris de Ayan, 13 dec). Postările la care fanii răspund, din contul artistului:
// - întrebarea cu răspuns anonim, ca autocolantul de întrebări din story: fanul scrie, artistul vede răspunsurile fără
//   nume (cele mai cerute primele) și le arată pe postare pe cele alese, cu un răspuns al lui;
// - sondajul: un vot de om; rezultatul apare după vot;
// - concursul: doar abonații participă (abonarea e gratuită); artistul trage la sorți, câștigătorii primesc notificare.
import { Check, Gift, Lock, MessageCircleQuestion, Send, Sparkles, Trophy, X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { answerQuestion, drawGiveaway, enterGiveaway, getAnswers, shareAnswer, votePoll } from '../../api/client'
import type { ArtistAnswers, Post } from '../../api/types'
import { useAuth } from '../../state/AuthContext'
import { toast } from '../ui/Toast'
import { compact, loginLink } from './useCommunity'

type Props = { post: Post; onChange?: (p: Post) => void }

const errorText = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback)

export default function Interaction({ post, onChange }: Props) {
  if (post.question) return <QuestionBox post={post} onChange={onChange} />
  if (post.poll) return <PollBox post={post} onChange={onChange} />
  if (post.giveaway) return <GiveawayBox post={post} onChange={onChange} />
  return null
}

function useOwner(post: Post) {
  const { user } = useAuth()
  return !!user && user.role === 'artist' && user.artist_slug === post.artist_slug
}

// ------------------------------------------------------------------ întrebarea

function QuestionBox({ post, onChange }: Props) {
  const q = post.question!
  const { user } = useAuth()
  const nav = useNavigate()
  const owner = useOwner(post)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [inbox, setInbox] = useState(false)
  const left = q.max_mine - q.mine

  const send = async (e: FormEvent) => {
    e.preventDefault()
    if (!user) return nav(loginLink())
    const body = text.trim()
    if (!body) return
    setBusy(true)
    try {
      onChange?.(await answerQuestion(post.id, body))
      setText('')
      toast({ tone: 'success', title: 'Trimis, anonim', body: `${post.artist_name} vede răspunsul fără numele tău.` })
    } catch (err) {
      toast({ tone: 'info', title: 'Nu s-a trimis', body: errorText(err, 'Încearcă din nou.') })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-4">
      {/* autocolantul de întrebări, ca în story */}
      <div className="rounded-[24px] bg-gradient-to-br from-pop-pink via-pop-coral to-pop-sun p-[3px]">
        <div className="rounded-[21px] bg-canvas/85 p-4 sm:p-5">
          <p className="flex items-center gap-2 text-[13px] font-semibold text-muted">
            <MessageCircleQuestion size={16} aria-hidden="true" className="text-pop-pink" />
            {compact(q.answers)} răspunsuri · anonime
          </p>
          {owner ? (
            <button type="button" onClick={() => setInbox(true)}
              className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-primary px-4 font-semibold text-on-primary hover:bg-primary-hover">
              Vezi răspunsurile ({compact(q.answers)})
            </button>
          ) : left > 0 ? (
            <form onSubmit={send} className="mt-3 flex items-center gap-2">
              <label className="sr-only" htmlFor={`raspuns-${post.id}`}>Răspunsul tău, anonim</label>
              <input id={`raspuns-${post.id}`} value={text} onChange={(e) => setText(e.target.value)} maxLength={200}
                placeholder={user ? 'Scrie un răspuns…' : 'Intră în cont ca să răspunzi'} onFocus={() => !user && nav(loginLink())}
                className="min-h-12 min-w-0 flex-1 rounded-2xl border border-line-strong bg-surface px-4 text-[15px]" />
              <button type="submit" disabled={busy || !text.trim()} aria-label="Trimite anonim"
                className="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary text-on-primary transition-transform hover:bg-primary-hover active:scale-90 disabled:opacity-50">
                <Send size={18} aria-hidden="true" />
              </button>
            </form>
          ) : (
            <p className="mt-3 rounded-2xl bg-subtle px-4 py-3 text-sm text-muted">Ai trimis {q.max_mine} răspunsuri. Mulțumim!</p>
          )}
          {!owner && q.mine > 0 && left > 0 && <p className="mt-2 text-[12px] text-faint">Ai trimis {q.mine}. Mai poți trimite {left}.</p>}
        </div>
      </div>

      {/* ce a ales artistul să arate, tot fără nume */}
      {q.shared.length > 0 && (
        <ul className="mt-3 space-y-2" aria-label={`Răspunsuri alese de ${post.artist_name}`}>
          {q.shared.map((a) => (
            <li key={a.id} className="rounded-2xl bg-subtle px-4 py-3">
              <p className="text-[15px]">„{a.body}”</p>
              {a.reply && <p className="mt-1.5 text-sm text-muted"><span className="font-semibold text-ink">{post.artist_name}:</span> {a.reply}</p>}
            </li>
          ))}
        </ul>
      )}
      {inbox && <AnswersInbox post={post} onClose={() => setInbox(false)} onChange={onChange} />}
    </div>
  )
}

/** Doar pentru artist: răspunsurile fără nume, cele mai cerute primele; „Arată pe postare”, cu un răspuns. */
function AnswersInbox({ post, onClose, onChange }: Props & { onClose: () => void }) {
  const [data, setData] = useState<ArtistAnswers | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [replyFor, setReplyFor] = useState<string | null>(null)
  const [reply, setReply] = useState('')
  const [busy, setBusy] = useState(false)
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])
  if (!loaded) {
    setLoaded(true)
    getAnswers(post.id).then(setData, (e) => setError(errorText(e, 'Nu s-au încărcat răspunsurile.')))
  }

  const share = async (id: string, shared: boolean) => {
    setBusy(true)
    try {
      const next = await shareAnswer(post.id, id, { shared, reply: shared ? reply.trim() || undefined : undefined })
      setData(next)
      setReplyFor(null)
      setReply('')
      const shown = next.answers.filter((a) => a.shared).map((a) => ({ id: a.id, body: a.body, reply: a.reply ?? null }))
      onChange?.({ ...post, question: { ...post.question!, shared: shown.slice(-6) } })
      toast({ tone: 'success', title: shared ? 'Apare pe postare' : 'Ascuns', body: shared ? 'Fanii îl văd, fără nume. Cel care l-a scris a primit o notificare.' : undefined })
    } catch (e) {
      toast({ tone: 'info', title: 'N-a mers', body: errorText(e, 'Încearcă din nou.') })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Răspunsurile fanilor" className="fixed inset-0 z-[60] grid place-items-end bg-black/60 sm:place-items-center" onClick={onClose}>
      <div className="max-h-[85dvh] w-full overflow-y-auto rounded-t-[28px] bg-surface p-5 sm:max-w-lg sm:rounded-[28px]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[13px] font-semibold text-muted">Răspunsuri anonime{data ? ` · ${compact(data.total)}` : ''}</p>
            <h3 className="mt-1 font-display text-xl font-bold leading-tight">{post.title}</h3>
          </div>
          <button type="button" onClick={onClose} aria-label="Închide" className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-subtle"><X size={20} aria-hidden="true" /></button>
        </div>
        {error && <p role="alert" className="mt-4 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}
        {!data && !error && <p className="mt-4 text-sm text-muted">Se încarcă…</p>}
        {data && (
          <>
            {data.top.length > 0 && (
              <section className="mt-4" aria-label="Cele mai cerute">
                <p className="text-sm font-semibold">Cele mai cerute</p>
                <ol className="mt-2 space-y-1.5">
                  {data.top.map((t) => {
                    const pct = Math.round((t.count / Math.max(1, data.top[0].count)) * 100)
                    return (
                      <li key={t.text} className="relative overflow-hidden rounded-xl bg-subtle px-3 py-2 text-sm">
                        <span aria-hidden="true" className="absolute inset-y-0 left-0 bg-pop-pink/25" style={{ width: `${pct}%` }} />
                        <span className="relative flex justify-between gap-3"><span>{t.text}</span><span className="tabular-nums text-muted">{t.count}</span></span>
                      </li>
                    )
                  })}
                </ol>
              </section>
            )}
            <section className="mt-5" aria-label="Toate răspunsurile">
              <p className="text-sm font-semibold">Răspunsurile din aplicație</p>
              {data.answers.length === 0 && <p className="mt-2 text-sm text-muted">Încă niciun răspuns din aplicație.</p>}
              <ul className="mt-2 space-y-2">
                {data.answers.map((a) => (
                  <li key={a.id} className="rounded-2xl border border-line p-3">
                    <p className="text-[15px]">„{a.body}”</p>
                    {a.shared && a.reply && <p className="mt-1 text-sm text-muted">Tu: {a.reply}</p>}
                    {replyFor === a.id ? (
                      <div className="mt-2 flex gap-2">
                        <input value={reply} onChange={(e) => setReply(e.target.value)} maxLength={200} placeholder="Răspunsul tău (opțional)" aria-label="Răspunsul tău"
                          className="min-h-11 min-w-0 flex-1 rounded-xl border border-line-strong bg-canvas px-3 text-sm" />
                        <button type="button" disabled={busy} onClick={() => share(a.id, true)} className="min-h-11 shrink-0 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-60">Arată</button>
                      </div>
                    ) : (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {a.shared ? (
                          <>
                            <span className="flex min-h-9 items-center gap-1 text-sm text-success"><Check size={15} aria-hidden="true" /> Apare pe postare</span>
                            <button type="button" disabled={busy} onClick={() => share(a.id, false)} className="min-h-9 rounded-full px-3 text-sm text-muted hover:bg-subtle">Ascunde</button>
                          </>
                        ) : (
                          <button type="button" onClick={() => { setReplyFor(a.id); setReply('') }} className="min-h-9 rounded-full bg-subtle px-3 text-sm font-semibold hover:bg-line">Arată pe postare</button>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ sondajul

function PollBox({ post, onChange }: Props) {
  const p = post.poll!
  const { user } = useAuth()
  const nav = useNavigate()
  const owner = useOwner(post)
  const [busy, setBusy] = useState(false)
  const done = p.my_vote !== null || owner
  const total = p.total ?? 0

  const vote = async (i: number) => {
    if (!user) return nav(loginLink())
    setBusy(true)
    try {
      onChange?.(await votePoll(post.id, i))
    } catch (e) {
      toast({ tone: 'info', title: 'Votul n-a mers', body: errorText(e, 'Încearcă din nou.') })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-4 space-y-2" role="group" aria-label="Sondaj">
      {p.options.map((o, i) => {
        const pct = done && total ? Math.round(((o.votes ?? 0) / total) * 100) : 0
        const mine = p.my_vote === i
        return done ? (
          <div key={o.text} className={`relative overflow-hidden rounded-2xl border px-4 py-3 ${mine ? 'border-primary' : 'border-line'}`}>
            <span aria-hidden="true" className={`absolute inset-y-0 left-0 transition-[width] duration-700 ${mine ? 'bg-primary/25' : 'bg-subtle'}`} style={{ width: `${pct}%` }} />
            <span className="relative flex items-center justify-between gap-3 text-[15px]">
              <span className="flex items-center gap-2 font-semibold">{mine && <Check size={16} aria-hidden="true" className="text-primary" />}{o.text}</span>
              <span className="tabular-nums text-muted">{pct}%</span>
            </span>
          </div>
        ) : (
          <button key={o.text} type="button" disabled={busy} onClick={() => vote(i)}
            className="flex min-h-12 w-full items-center rounded-2xl border border-line-strong px-4 text-left text-[15px] font-semibold transition-[background-color,transform] hover:bg-subtle active:scale-[0.98] disabled:opacity-60">
            {o.text}
          </button>
        )
      })}
      <p className="px-1 text-[13px] text-faint">{done ? `${compact(total)} voturi` : 'Votează ca să vezi rezultatul.'}</p>
    </div>
  )
}

// ------------------------------------------------------------------ concursul

function GiveawayBox({ post, onChange }: Props) {
  const g = post.giveaway!
  const { user } = useAuth()
  const nav = useNavigate()
  const owner = useOwner(post)
  const [busy, setBusy] = useState(false)

  const run = async (fn: () => Promise<Post>, ok: { title: string; body?: string }) => {
    setBusy(true)
    try {
      onChange?.(await fn())
      toast({ tone: 'success', ...ok })
    } catch (e) {
      toast({ tone: 'info', title: 'N-a mers', body: errorText(e, 'Încearcă din nou.') })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-4 rounded-[24px] bg-gradient-to-br from-pop-sun/25 to-pop-coral/20 p-4 sm:p-5">
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] font-semibold text-muted">
        <span className="flex items-center gap-1.5"><Gift size={16} aria-hidden="true" className="text-pop-sun" /> {compact(g.entries)} participanți</span>
        <span>{g.winners_count === 1 ? 'un câștigător' : `${g.winners_count} câștigători`}</span>
        <span className="flex items-center gap-1"><Sparkles size={14} aria-hidden="true" /> doar pentru abonați</span>
      </p>
      {g.winners ? (
        <div className="mt-3 rounded-2xl bg-canvas/70 px-4 py-3">
          <p className="flex items-center gap-2 font-semibold"><Trophy size={18} aria-hidden="true" className="text-pop-sun" /> {g.won ? 'Ai câștigat! Verifică notificările.' : 'Câștigătorii au fost trași la sorți'}</p>
          <p className="mt-1 text-sm text-muted">{g.winners.join(', ')}</p>
        </div>
      ) : owner ? (
        <button type="button" disabled={busy} onClick={() => run(() => drawGiveaway(post.id), { title: 'Gata, ai tras la sorți', body: 'Câștigătorii au primit o notificare.' })}
          className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-primary px-4 font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-60">
          <Trophy size={18} aria-hidden="true" /> {busy ? 'Se trage la sorți…' : 'Trage la sorți'}
        </button>
      ) : g.entered ? (
        <p className="mt-3 flex min-h-12 items-center gap-2 rounded-2xl bg-canvas/70 px-4 text-sm font-semibold"><Check size={18} aria-hidden="true" className="text-success" /> Participi. Câștigătorii primesc o notificare.</p>
      ) : g.can_enter ? (
        <button type="button" disabled={busy} onClick={() => run(() => enterGiveaway(post.id), { title: 'Participi la concurs', body: 'Mult noroc! Afli în notificări dacă ai câștigat.' })}
          className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-primary px-4 font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-60">
          <Gift size={18} aria-hidden="true" /> Particip
        </button>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-2xl bg-canvas/70 px-4 py-3">
          <p className="flex flex-1 items-center gap-2 text-sm"><Lock size={16} aria-hidden="true" className="text-muted" /> Participă doar abonații lui {post.artist_name}.</p>
          {user ? (
            <Link to={`/artist/${post.artist_slug}#abonamente`} className="min-h-11 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary hover:bg-primary-hover">Abonează-te gratuit</Link>
          ) : (
            <button type="button" onClick={() => nav(loginLink())} className="min-h-11 rounded-full bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover">Intră în cont</button>
          )}
        </div>
      )}
    </div>
  )
}
