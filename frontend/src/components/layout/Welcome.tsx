// Owner: Denis. Task: docs/team/denis.md, „WAVEZ” P3.11. Ecranul de bun venit la primul login:
// limba (în ea răspunde asistentul și ajung mesajele artiștilor) și artiștii de urmărit.
// Apare o singură dată, doar pentru conturile create de curând: nu sare peste conturile demo pe scenă.
import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import { followArtist, search, subscribe } from '../../api/client'
import type { Artist } from '../../api/types'
import { useAuth } from '../../state/AuthContext'
import { Button, Dialog, Select, cn } from '../ui'
import { isTouchDevice, primeAll } from '../ui/permissions'
import { toast } from '../ui/Toast'

const LANGUAGES = [
  { value: 'ro', label: 'Română' },
  { value: 'en', label: 'English' },
  { value: 'de', label: 'Deutsch' },
  { value: 'fr', label: 'Français' },
  { value: 'it', label: 'Italiano' },
  { value: 'es', label: 'Español' },
  { value: 'hu', label: 'Magyar' },
]

const FRESH_MS = 10 * 60 * 1000
const flagKey = (id: number) => `wavez:bun-venit:${id}`

/** Bun venit încă de arătat? Layout așteaptă după el înainte de ecranul cu permisiunile. */
export function welcomePending(user: { id: number; email: string; created_at: string; role?: string | null } | null, now = Date.now()) {
  if (!user) return false
  const fresh = now - new Date(user.created_at).getTime() < FRESH_MS
  return fresh && !user.email.endsWith('@wavez.demo') && localStorage.getItem(flagKey(user.id)) !== '1' && (user.role ?? 'fan') === 'fan'
}

export default function Welcome() {
  const { user, updateProfile } = useAuth()
  const [closedFor, setClosedFor] = useState<number | null>(null)
  const [artists, setArtists] = useState<Artist[] | null>(null)
  const [chosen, setChosen] = useState<Set<string>>(new Set())
  const [language, setLanguage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [now] = useState(() => Date.now())
  const fresh = !!user && now - new Date(user.created_at).getTime() < FRESH_MS
  const seen = !!user && localStorage.getItem(flagKey(user.id)) === '1'
  // Conturile demo (@wavez.demo) se creează la pornirea serverului: fără bun venit peste demo-ul de pe scenă.
  const demoAccount = !!user && user.email.endsWith('@wavez.demo')
  const open = !!user && fresh && !seen && !demoAccount && closedFor !== user.id && (user.role ?? 'fan') === 'fan'

  useEffect(() => {
    if (!open || artists) return
    let alive = true
    // Nu există o listă a tuturor artiștilor: le luăm din căutare (două litere acoperă tot catalogul).
    Promise.all([search('a'), search('e')])
      .then(([a, b]) => {
        if (!alive) return
        const map = new Map<string, Artist>()
        for (const x of [...a.artists, ...b.artists]) map.set(x.slug, x)
        setArtists([...map.values()].slice(0, 12))
      })
      .catch(() => alive && setArtists([]))
    return () => {
      alive = false
    }
  }, [open, artists])

  if (!user || !open) return null

  const close = () => {
    localStorage.setItem(flagKey(user.id), '1')
    // După bun venit, pe telefon: de ce cerem locația, Bluetooth-ul și microfonul.
    if (isTouchDevice()) window.setTimeout(() => primeAll(), 400)
    setClosedFor(user.id)
  }

  const finish = async () => {
    setBusy(true)
    try {
      const lang = language ?? user.language ?? 'ro'
      if (lang !== user.language) await updateProfile({ first_name: user.first_name, last_name: user.last_name, language: lang })
      // abonarea e gratuită și ține locul urmăririi; un artist care nu are încă hub nu are abonare, deci rămâne urmărit
      await Promise.allSettled([...chosen].map((slug) => subscribe(slug).catch(() => followArtist(slug))))
      if (chosen.size) toast({ tone: 'success', title: `Te-ai abonat la ${chosen.size} ${chosen.size === 1 ? 'artist' : 'artiști'}`, body: 'Afli primul de piesele lor noi.' })
    } catch {
      // Nu blocăm omul: setările se pot schimba oricând din cont.
    } finally {
      setBusy(false)
      close()
    }
  }

  const toggle = (slug: string) =>
    setChosen((s) => {
      const n = new Set(s)
      if (n.has(slug)) n.delete(slug)
      else n.add(slug)
      return n
    })

  return (
    <Dialog
      open
      onClose={close}
      size="lg"
      title={`Bun venit pe WAVEZ, ${user.first_name}!`}
      description="Două lucruri, ca WAVEZ să fie al tău. Le poți schimba oricând din cont."
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Mai târziu
          </Button>
          <Button onClick={finish} loading={busy}>
            {chosen.size ? `Gata, mă abonez la ${chosen.size}` : 'Gata'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-8">
        <div className="max-w-xs">
          <Select
            label="În ce limbă vrei WAVEZ?"
            hint="În ea îți răspunde asistentul și primești mesajele artiștilor."
            options={LANGUAGES}
            value={language ?? user.language ?? 'ro'}
            onChange={(e) => setLanguage(e.target.value)}
          />
        </div>
        <fieldset>
          <legend className="font-semibold text-ink">La cine vrei să te abonezi? E gratuit.</legend>
          <p className="mt-1 text-sm text-muted">Afli primul de piesele noi, de presale și de concertele din orașul tău.</p>
          {artists === null ? (
            <p className="mt-4 text-sm text-muted">Se încarcă artiștii…</p>
          ) : (
            <ul className="mt-4 flex flex-wrap gap-2">
              {artists.map((a) => {
                const on = chosen.has(a.slug)
                return (
                  <li key={a.slug}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggle(a.slug)}
                      className={cn(
                        'inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold ring-1 transition-colors ring-inset',
                        on ? 'bg-primary text-on-primary ring-primary' : 'text-ink ring-line-strong hover:bg-subtle',
                      )}
                    >
                      {on && <Check aria-hidden="true" className="size-4" />}
                      {a.name}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </fieldset>
      </div>
    </Dialog>
  )
}
