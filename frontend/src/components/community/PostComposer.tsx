// Owner: Robert. Formularul din care contul artistului publică pe hub-ul lui (doar rolul `artist`, doar pe hub-ul propriu;
// backend-ul verifică la fel). „În premieră pentru abonați, X ore” ține postarea sub lacăt pentru ceilalți.
// Pe lângă postările obișnuite: întrebarea cu răspuns anonim (stil story), sondajul și concursul pentru abonați.
import { PenLine } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { createPost } from '../../api/client'
import type { Post, PostKind } from '../../api/types'
import { POST_KIND } from './useCommunity'

const PREMIERE = [0, 6, 12, 24, 48, 72]
/** eticheta și exemplul din câmpul de titlu, pentru postările la care răspund fanii */
const TITLE: Partial<Record<PostKind, string>> = { question: 'Întrebarea', poll: 'Întrebarea', giveaway: 'Ce oferi' }
const HINT: Partial<Record<PostKind, string>> = {
  question: 'Ce piese vreți să cânt diseară?',
  poll: 'Cu ce piesă închidem concertul?',
  giveaway: 'Două invitații în culise la concertul de diseară',
}

export default function PostComposer({ artistSlug, onPosted }: { artistSlug: string; onPosted: (p: Post) => void }) {
  const [kind, setKind] = useState<PostKind>('news')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [hours, setHours] = useState(0)
  const [startsAt, setStartsAt] = useState('')
  const [options, setOptions] = useState(['', ''])
  const [winners, setWinners] = useState(1)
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
        options: kind === 'poll' ? options.map((o) => o.trim()).filter(Boolean) : undefined,
        winners: kind === 'giveaway' ? winners : undefined,
      })
      onPosted(p)
      setTitle('')
      setBody('')
      setOptions(['', ''])
      setMsg({ ok: true, text: hours ? `Publicat. Abonații îl văd acum, ceilalți peste ${hours} h.` : 'Publicat. Abonații tăi au primit o notificare.' })
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Postarea n-a mers.' })
    } finally {
      setBusy(false)
    }
  }

  const optionalBody = kind === 'question' || kind === 'poll'
  const field = 'mt-1 w-full rounded-xl border border-line-strong bg-canvas px-3 py-2.5 text-sm font-normal'
  return (
    <form onSubmit={send} aria-labelledby="compune" className="mb-6 rounded-2xl border border-primary/40 bg-surface p-5">
      <h3 id="compune" className="flex items-center gap-2 text-lg font-black "><PenLine size={18} aria-hidden="true" /> Postează pentru fanii tăi</h3>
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
        <label className="text-sm font-semibold sm:col-span-2">{TITLE[kind] ?? 'Titlu'}
          <input required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={HINT[kind]} className={field} />
        </label>
        <label className="text-sm font-semibold sm:col-span-2">{kind === 'giveaway' ? 'Regulile' : 'Text'}{optionalBody && <span className="font-normal text-faint"> (opțional)</span>}
          <textarea required={!optionalBody} maxLength={2000} rows={optionalBody ? 2 : 3} value={body} onChange={(e) => setBody(e.target.value)} className={field}
            placeholder={kind === 'question' ? 'De exemplu: răspunsurile sunt anonime, le citesc pe toate înainte de probă.' : kind === 'giveaway' ? 'Cine poate participa și când tragi la sorți.' : undefined} />
        </label>
        {kind === 'poll' && (
          <fieldset className="sm:col-span-2">
            <legend className="text-sm font-semibold">Variantele (2–4)</legend>
            <div className="mt-1 space-y-2">
              {options.map((o, i) => (
                <div key={i} className="flex gap-2">
                  <input required={i < 2} maxLength={80} value={o} aria-label={`Varianta ${i + 1}`} placeholder={`Varianta ${i + 1}`}
                    onChange={(e) => setOptions((all) => all.map((x, j) => (j === i ? e.target.value : x)))} className={`${field} mt-0`} />
                  {i >= 2 && (
                    <button type="button" onClick={() => setOptions((all) => all.filter((_, j) => j !== i))} className="shrink-0 rounded-xl px-3 text-sm text-muted hover:bg-subtle">Scoate</button>
                  )}
                </div>
              ))}
              {options.length < 4 && (
                <button type="button" onClick={() => setOptions((all) => [...all, ''])} className="rounded-full bg-subtle px-4 py-2 text-sm font-semibold hover:bg-line">+ Încă o variantă</button>
              )}
            </div>
          </fieldset>
        )}
        {kind === 'giveaway' && (
          <label className="text-sm font-semibold">Câți câștigă
            <select value={winners} onChange={(e) => setWinners(Number(e.target.value))} className={field}>
              {[1, 2, 3, 5, 10].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
        )}
        {kind === 'listening_party' && (
          <label className="text-sm font-semibold">Începe la
            <input required type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className={field} />
          </label>
        )}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} className="rounded-full bg-primary px-6 py-2.5 font-black text-on-primary hover:bg-primary-hover disabled:opacity-60">
          {busy ? 'Se publică…' : 'Publică'}
        </button>
        {msg && <p role={msg.ok ? 'status' : 'alert'} className={`text-sm ${msg.ok ? 'text-success' : 'text-danger'}`}>{msg.text}</p>}
      </div>
    </form>
  )
}
