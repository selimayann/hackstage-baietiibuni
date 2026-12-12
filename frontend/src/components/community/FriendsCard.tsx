// Owner: Robert. „Adaugă prieteni” din Comunitate: codul tău (copiat sau trimis), intrarea cu codul unui prieten
// și prietenii pe care îi ai deja. Grupurile sunt aceleași ca pe /prieteni (serverul de locație).
import { ArrowRight, Copy, LogIn, Plus, Share2 } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { createGroup, joinGroup } from '../../api/client'
import type { FriendGroup } from '../../api/types'
import { useAuth } from '../../state/AuthContext'
import { toast } from '../ui/Toast'
import { PersonAvatar } from './Avatar'
import { loginLink, type Loaded } from './useCommunity'

/** Trimite codul: meniul de share al telefonului, altfel îl copiază. */
export async function shareCode(code: string, name?: string) {
  const url = `${window.location.origin}/prieteni?cod=${code}`
  const text = `Hai în grupul meu${name ? ` „${name}”` : ''} pe WAVEZ. Codul: ${code}`
  if (navigator.share) {
    try {
      await navigator.share({ title: 'WAVEZ', text, url })
      return
    } catch {
      /* omul a închis meniul */
      return
    }
  }
  await navigator.clipboard?.writeText(`${text} ${url}`).catch(() => {})
  toast({ title: 'Invitația e copiată', body: 'Lipește-o în chat la prieteni.', tone: 'success' })
}

/** Prietenii din toate grupurile, fără tine și fără dubluri. */
export function friendsOf(groups: FriendGroup[]) {
  const seen = new Map<number, { user_id: number; first_name: string; group: string }>()
  for (const g of groups) for (const m of g.members) if (!m.me && !seen.has(m.user_id)) seen.set(m.user_id, { user_id: m.user_id, first_name: m.first_name, group: g.name })
  return [...seen.values()]
}

export default function FriendsCard({ groups, className = '' }: { groups: Loaded<FriendGroup[]>; className?: string }) {
  const { user } = useAuth()
  const [code, setCode] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const id = useId()

  if (!user)
    return (
      <section className={`rounded-[28px] bg-surface p-5 ${className}`}>
        <div className="flex -space-x-2" aria-hidden="true">
          {['M', 'A', 'R', 'S'].map((n) => <PersonAvatar key={n} name={n} seed={n + 'x'} className="size-10 border-[3px] border-surface text-sm" />)}
        </div>
        <h2 className="mt-4 font-display text-xl font-bold tracking-tight">Vino cu gașca</h2>
        <p className="mt-1 text-[15px] text-muted">Adaugă-ți prietenii și vedeți-vă pe harta festivalului.</p>
        <Link to={loginLink()} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-on-primary transition-transform hover:bg-primary-hover active:scale-95">
          <LogIn size={16} aria-hidden="true" /> Intră în cont
        </Link>
      </section>
    )

  const list = groups.data ?? []
  const mine = list[0] ?? null
  const friends = friendsOf(list)

  const join = async (e: FormEvent) => {
    e.preventDefault()
    const c = code.trim().toUpperCase()
    if (!c) return
    setErr(null)
    setBusy(true)
    try {
      const g = await joinGroup(c)
      groups.set(() => g)
      toast({ title: `Ai intrat în „${g.find((x) => x.code === c)?.name ?? 'grup'}”`, tone: 'success' })
      setCode('')
    } catch (x) {
      setErr(x instanceof Error && x.message ? x.message : 'Codul nu merge. Verifică-l și încearcă din nou.')
    } finally {
      setBusy(false)
    }
  }
  const make = async () => {
    setBusy(true)
    try {
      const g = await createGroup('Gașca mea')
      groups.set(() => g)
      const made = g[g.length - 1]
      if (made) toast({ title: 'Grupul tău e gata', body: `Codul tău: ${made.code}`, tone: 'success' })
    } catch (x) {
      toast({ title: 'Nu am putut face grupul', body: x instanceof Error ? x.message : 'Încearcă din nou.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section id="adauga-prieteni" aria-labelledby={`${id}-t`} className={`scroll-mt-24 rounded-[28px] bg-surface p-5 ${className}`}>
      <div className="flex items-center justify-between gap-3">
        <h2 id={`${id}-t`} className="font-display text-xl font-bold tracking-tight">Prietenii tăi</h2>
        <Link to="/prieteni" className="flex min-h-10 items-center gap-1 rounded-full px-2 text-[13px] font-semibold text-wave hover:text-ink">
          Pe hartă <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </div>

      {friends.length > 0 ? (
        <ul className="mt-3 flex flex-wrap gap-3">
          {friends.slice(0, 8).map((f) => (
            <li key={f.user_id}>
              <Link to={`/prieteni?om=${f.user_id}`} className="group flex w-14 flex-col items-center gap-1.5 text-center">
                <PersonAvatar name={f.first_name} seed={String(f.user_id)} className="size-12 text-lg transition-transform group-hover:scale-105 group-active:scale-95" />
                <span className="w-full truncate text-[12px] text-muted group-hover:text-ink">{f.first_name}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-[15px] text-muted">Trimite-le codul tău și apar aici.</p>
      )}

      {mine ? (
        <div className="mt-4 flex items-center gap-2 rounded-[20px] bg-subtle p-2 pl-4">
          <span className="min-w-0 flex-1">
            <span className="block text-[12px] text-faint">Codul tău</span>
            <span className="block font-display text-xl font-bold tracking-[0.12em] text-primary">{mine.code}</span>
          </span>
          <button type="button" onClick={() => { void navigator.clipboard?.writeText(mine.code); toast({ title: 'Codul e copiat' }) }}
            className="grid size-11 place-items-center rounded-full text-muted transition-[background-color,color,transform] hover:bg-canvas hover:text-ink active:scale-90">
            <Copy size={18} aria-hidden="true" /><span className="sr-only">Copiază codul</span>
          </button>
          <button type="button" onClick={() => void shareCode(mine.code, mine.name)}
            className="flex min-h-11 items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-on-primary transition-transform hover:bg-primary-hover active:scale-95">
            <Share2 size={16} aria-hidden="true" /> Invită
          </button>
        </div>
      ) : (
        <button type="button" onClick={make} disabled={busy}
          className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-on-primary transition-transform hover:bg-primary-hover active:scale-95 disabled:opacity-60">
          <Plus size={17} aria-hidden="true" /> Fă-ți grupul și primește un cod
        </button>
      )}

      <form onSubmit={join} className="mt-3">
        <label htmlFor={`${id}-c`} className="sr-only">Codul unui prieten</label>
        <div className="flex gap-2">
          <input id={`${id}-c`} value={code} onChange={(e) => { setCode(e.target.value.toUpperCase()); setErr(null) }} maxLength={6} autoComplete="off"
            placeholder="Ai un cod? ABC123" aria-invalid={!!err} aria-describedby={err ? `${id}-e` : undefined}
            className="min-h-11 min-w-0 flex-1 rounded-full bg-subtle px-4 text-sm tracking-wider placeholder:tracking-normal placeholder:text-faint focus:outline-2 focus:outline-focus" />
          <button type="submit" disabled={busy || code.trim().length < 3}
            className="min-h-11 shrink-0 rounded-full bg-ink px-5 text-sm font-semibold text-canvas transition-transform hover:bg-primary active:scale-95 disabled:bg-subtle disabled:text-faint">
            Intră
          </button>
        </div>
        {err && <p id={`${id}-e`} role="alert" className="mt-2 text-sm text-danger">{err}</p>}
      </form>
    </section>
  )
}
