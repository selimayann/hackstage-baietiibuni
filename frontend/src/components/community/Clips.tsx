// Owner: Robert. Clipurile fanilor de la show-uri: doar linkuri (nu urcăm fișiere). Fiecare trece prin moderare;
// cele aprobate apar aici și aduc puncte celui care le-a trimis.
import { Check, ExternalLink, Play, Plus, Wand2 } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { addClip, getClips } from '../../api/client'
import type { Clip, EventSummary } from '../../api/types'
import { useAuth } from '../../state/AuthContext'
import { Dialog } from '../ui'
import { toast } from '../ui/Toast'
import { photoFor } from '../discovery/photos'
import SnippetPlayer from './SnippetPlayer'
import { fromNow, loginLink, useLoad } from './useCommunity'

/** Clipurile de demo (din datele de pornire) au linkuri fictive; le „redăm” cu sunet generat de noi. */
const isDemo = (u: string) => host(u) === 'example.com'

const host = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, '')
  } catch {
    return u
  }
}

export default function Clips({ artistSlug, artistName, events }: { artistSlug: string; artistName: string; events: EventSummary[] }) {
  const { user } = useAuth()
  const list = useLoad<Clip[]>(() => getClips(artistSlug), [artistSlug])
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ title: '', url: '', event_slug: '' })
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [preview, setPreview] = useState<Clip | null>(null)
  const id = useId()

  const send = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setMsg(null)
    try {
      const c = await addClip({ artist_slug: artistSlug, title: form.title.trim(), url: form.url.trim(), event_slug: form.event_slug || undefined })
      list.set((l) => [c, ...l])
      setForm({ title: '', url: '', event_slug: '' })
      setOpen(false)
      setMsg({ ok: true, text: 'Clipul a fost aprobat și apare mai jos.' })
      toast({ title: 'Clip aprobat', body: 'Dacă ajunge viral cu #wavez, primești puncte după vizualizări.', action: { to: '/puncte', label: 'Vezi punctele' }, tone: 'success' })
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Clipul n-a putut fi trimis.' })
    } finally {
      setBusy(false)
    }
  }

  const clips = list.data ?? []
  const field = 'mt-1 w-full rounded-xl border border-line-strong bg-canvas px-3 py-2.5 text-sm'
  return (
    <section aria-labelledby={`${id}-h`} className="mb-16">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id={`${id}-h`} className="text-4xl font-black tracking-tight">Clipuri de la show</h2>
          <p className="mt-1 text-sm text-muted">Filmate de fani la concertele lui {artistName}.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {/* Studioul de clipuri (Ayan): montaj pe verticală din clipul fanului, apoi puncte după reach */}
          <Link to="/studio-clip" className="flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-on-primary hover:bg-primary-hover">
            <Wand2 size={16} aria-hidden="true" /> Fă un edit
          </Link>
          {user ? (
            <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
              className="flex items-center gap-2 rounded-full border border-line-strong px-5 py-2.5 text-sm font-bold hover:border-primary hover:text-price">
              <Plus size={16} aria-hidden="true" /> Trimite un clip
            </button>
          ) : (
            <Link to={loginLink()} className="text-sm font-bold text-link underline">Intră în cont ca să trimiți un clip</Link>
          )}
        </div>
      </div>

      {open && user && (
        <form onSubmit={send} className="mb-6 grid gap-3 rounded-[28px] bg-surface p-5 sm:grid-cols-2">
          <label className="text-sm font-semibold">Titlu
            <input required maxLength={120} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Refrenul cântat de toată plaja" className={field} />
          </label>
          <label className="text-sm font-semibold">Linkul clipului
            <input required type="url" inputMode="url" maxLength={300} value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://…" className={field} />
          </label>
          {events.length > 0 && (
            <label className="text-sm font-semibold sm:col-span-2">De la ce concert (opțional)
              <select value={form.event_slug} onChange={(e) => setForm({ ...form, event_slug: e.target.value })} className={field}>
                <option value="">Alt concert</option>
                {events.map((ev) => <option key={ev.slug} value={ev.slug}>{ev.title}</option>)}
              </select>
            </label>
          )}
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <button type="submit" disabled={busy} className="rounded-full bg-primary px-6 py-2.5 font-black text-on-primary hover:bg-primary-hover disabled:opacity-60">
              {busy ? 'Se verifică…' : 'Trimite'}
            </button>
            <span className="text-xs text-muted">Doar un link, nu urcăm fișiere. Clipul e verificat automat înainte să apară.</span>
          </div>
        </form>
      )}
      {msg && (
        <p role={msg.ok ? 'status' : 'alert'} className={`mb-6 flex items-center gap-2 rounded-xl px-4 py-3 text-sm ${msg.ok ? 'bg-success/15 text-success' : 'bg-danger-soft text-danger'}`}>
          {msg.ok && <Check size={16} aria-hidden="true" />}{msg.text}
        </p>
      )}

      {clips.length === 0 ? (
        !list.loading && <p className="rounded-2xl border border-dashed border-line-strong p-6 text-center text-muted">Niciun clip încă. Ai fost la un concert? Trimite primul.</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {clips.map((c) => (
            <li key={c.id} className="min-w-0">
              <button type="button" onClick={() => setPreview(c)}
                className="group flex h-full w-full flex-col rounded-[28px] bg-surface p-3 text-left hover:border-primary">
                <span className="relative block aspect-video overflow-hidden rounded-xl">
                  <img src={photoFor(c.id).sm} alt="" loading="lazy" decoding="async" width={640} height={360} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                  <span className="absolute inset-0 grid place-items-center bg-canvas/30" aria-hidden="true">
                    <span className="grid size-12 place-items-center rounded-full bg-primary text-on-primary shadow-lg"><Play size={22} className="ml-0.5" /></span>
                  </span>
                </span>
                <span className="mt-3 line-clamp-2 px-1 font-bold">{c.title}</span>
                <span className="mt-auto flex items-center justify-between gap-2 px-1 pt-2 text-xs text-muted">
                  <span className="truncate">{c.author_first_name} · {fromNow(c.created_at)}</span>
                  <span className="shrink-0">{isDemo(c.url) ? 'clip demo' : host(c.url)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {preview && (
        <Dialog open onClose={() => setPreview(null)} size="lg" title={preview.title}
          description={`Filmat de ${preview.author_first_name}, ${fromNow(preview.created_at)}`}>
          <img src={photoFor(preview.id).lg} alt="" className="aspect-video w-full rounded-xl object-cover" />
          {isDemo(preview.url) ? (
            <SnippetPlayer track={{ title: preview.title, duration_s: 30 }} />
          ) : (
            <a href={preview.url} target="_blank" rel="noopener noreferrer nofollow ugc"
              className="mt-4 inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 font-black text-on-primary hover:bg-primary-hover">
              Deschide clipul pe {host(preview.url)} <ExternalLink size={16} aria-hidden="true" /><span className="sr-only">(se deschide într-o filă nouă)</span>
            </a>
          )}
        </Dialog>
      )}
    </section>
  )
}
