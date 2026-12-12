// Owner: Robert. Comentariile unei postări. Fiecare trece prin moderare în backend: dacă e oprit (422),
// arătăm explicația și păstrăm ce a scris omul, ca să-l poată reformula.
import { Send } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { addComment, getComments } from '../../api/client'
import type { Comment } from '../../api/types'
import { useAuth } from '../../state/AuthContext'
import { toast } from '../ui/Toast'
import { fromNow, loginLink, useLoad } from './useCommunity'

export default function Comments({ postId, onAdded, pollMs, className = 'mt-4 border-t border-line pt-4' }: {
  postId: string
  onAdded: () => void
  /** chat live: cere comentariile din nou la câteva milisecunde (camera de listening party) */
  pollMs?: number
  className?: string
}) {
  const { user } = useAuth()
  const list = useLoad<Comment[]>(() => getComments(postId), [postId])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [blocked, setBlocked] = useState<string | null>(null)
  const id = useId()
  const listRef = useRef<HTMLUListElement>(null)
  const { set: setList } = list

  useEffect(() => {
    if (!pollMs) return
    const t = window.setInterval(() => {
      if (document.visibilityState === 'visible') getComments(postId).then((c) => setList(() => c)).catch(() => {})
    }, pollMs)
    return () => window.clearInterval(t)
  }, [pollMs, postId, setList])

  // în chat-ul live, cel mai nou mesaj rămâne la vedere
  const count = list.data?.length ?? 0
  useEffect(() => {
    if (pollMs && listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight
  }, [pollMs, count])

  const send = async (e: FormEvent) => {
    e.preventDefault()
    if (!text.trim()) return
    setBusy(true)
    setBlocked(null)
    try {
      const c = await addComment(postId, text.trim())
      list.set((l) => [...l, c])
      const pts = (c as { points_awarded?: number }).points_awarded ?? 0
      if (pts > 0) toast({ title: `+${pts} puncte`, body: 'Pentru primul comentariu de azi.', action: { to: '/puncte', label: 'Vezi punctele' }, tone: 'success' })
      setText('')
      onAdded()
    } catch (err) {
      setBlocked(err instanceof Error ? err.message : 'Comentariul n-a putut fi trimis.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={className}>
      {list.loading ? (
        <p className="text-sm text-muted">Se încarcă comentariile…</p>
      ) : (
        (list.data?.length ?? 0) > 0 && (
          <ul ref={listRef} aria-live={pollMs ? 'polite' : undefined} className={`mb-4 space-y-3 ${pollMs ? 'max-h-72 overflow-y-auto pr-1' : ''}`}>
            {list.data!.map((c) => (
              <li key={c.id} className="rounded-xl bg-raised px-4 py-3">
                <p className="text-xs text-muted"><strong className="text-ink">{c.author_first_name}</strong> · <time dateTime={c.created_at}>{fromNow(c.created_at)}</time></p>
                <p className="mt-1 whitespace-pre-line text-sm">{c.body}</p>
              </li>
            ))}
          </ul>
        )
      )}
      {user ? (
        <form onSubmit={send}>
          <label htmlFor={id} className="sr-only">Scrie un comentariu</label>
          <div className="flex items-end gap-2">
            <textarea id={id} value={text} onChange={(e) => { setText(e.target.value); setBlocked(null) }} maxLength={1000} rows={1}
              placeholder="Scrie un comentariu…" aria-invalid={!!blocked} aria-describedby={blocked ? `${id}-err` : undefined}
              className={`min-h-11 flex-1 resize-y rounded-2xl border bg-canvas px-4 py-2.5 text-sm ${blocked ? 'border-danger' : 'border-line-strong'}`} />
            <button type="submit" disabled={busy || !text.trim()} className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-50">
              <Send size={18} aria-hidden="true" /><span className="sr-only">{busy ? 'Se verifică…' : 'Trimite'}</span>
            </button>
          </div>
          {blocked && <p id={`${id}-err`} role="alert" className="mt-2 rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">{blocked}</p>}
          <p className="mt-1.5 text-xs text-muted">Comentariile sunt verificate automat, ca să rămână un loc prietenos.</p>
        </form>
      ) : (
        <p className="text-sm text-muted"><Link to={loginLink()} className="font-bold text-link underline">Intră în cont</Link> ca să comentezi.</p>
      )}
    </div>
  )
}
