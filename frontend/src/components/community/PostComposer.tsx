// Owner: Robert. Formularul din care contul artistului publică pe hub-ul lui (doar rolul `artist`, doar pe hub-ul propriu;
// backend-ul verifică la fel). „În premieră pentru abonați, X ore” ține postarea sub lacăt pentru ceilalți.
import { PenLine } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { createPost } from '../../api/client'
import type { Post, PostKind } from '../../api/types'
import { POST_KIND } from './useCommunity'

const PREMIERE = [0, 6, 12, 24, 48, 72]

export default function PostComposer({ artistSlug, onPosted }: { artistSlug: string; onPosted: (p: Post) => void }) {
  const [kind, setKind] = useState<PostKind>('news')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [hours, setHours] = useState(0)
  const [startsAt, setStartsAt] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const send = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setMsg(null)
    try {
      const p = await createPost(artistSlug, {
        kind, title: title.trim(), body: body.trim(),
        early_access_hours: hours || undefined,
        starts_at: kind === 'listening_party' && startsAt ? new Date(startsAt).toISOString() : undefined,
      })
      onPosted(p)
      setTitle('')
      setBody('')
      setMsg({ ok: true, text: hours ? `Publicat. Abonații îl văd acum, ceilalți peste ${hours} h.` : 'Publicat. Urmăritorii tăi au primit o notificare.' })
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Postarea n-a mers.' })
    } finally {
      setBusy(false)
    }
  }

  const field = 'mt-1 w-full rounded-xl border border-line-strong bg-canvas px-3 py-2.5 text-sm font-normal'
  return (
    <form onSubmit={send} aria-labelledby="compune" className="mb-6 rounded-2xl border border-primary/40 bg-surface p-5">
      <h3 id="compune" className="flex items-center gap-2 text-lg font-black uppercase"><PenLine size={18} aria-hidden="true" /> Postează pentru fanii tăi</h3>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-semibold">Tip
          <select value={kind} onChange={(e) => setKind(e.target.value as PostKind)} className={field}>
            {Object.entries(POST_KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className="text-sm font-semibold">În premieră pentru abonați
          <select value={hours} onChange={(e) => setHours(Number(e.target.value))} className={field}>
            {PREMIERE.map((h) => <option key={h} value={h}>{h ? `${h} ore` : 'Nu, pentru toți'}</option>)}
          </select>
        </label>
        <label className="text-sm font-semibold sm:col-span-2">Titlu
          <input required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} className={field} />
        </label>
        <label className="text-sm font-semibold sm:col-span-2">Text
          <textarea required maxLength={2000} rows={3} value={body} onChange={(e) => setBody(e.target.value)} className={field} />
        </label>
        {kind === 'listening_party' && (
          <label className="text-sm font-semibold">Începe la
            <input required type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className={field} />
          </label>
        )}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} className="rounded-full bg-primary px-6 py-2.5 font-black uppercase tracking-wide text-on-primary hover:bg-primary-hover disabled:opacity-60">
          {busy ? 'Se publică…' : 'Publică'}
        </button>
        {msg && <p role={msg.ok ? 'status' : 'alert'} className={`text-sm ${msg.ok ? 'text-success' : 'text-danger'}`}>{msg.text}</p>}
      </div>
    </form>
  )
}
