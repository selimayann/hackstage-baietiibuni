// Owner: Petru. „Brățara mea”: numele de pe brățară (identic cu FANS din firmware), ble_id-ul și pașii pentru nRF Connect,
// plus cipul RFID al brățării, pentru plata la stand (cititorul WAVEZ_ESP32_Stand, #183).
import { useEffect, useState, type FormEvent } from 'react'
import { Bluetooth, Nfc } from 'lucide-react'
import { ApiError, getWristband, setWristband } from '../../api/client'
import type { Wristband } from '../../api/types'
import { useAuth } from '../../state/AuthContext'
import { Button, Card, EmptyState, Input, Spinner } from '../../components/ui'

type Load = { state: 'loading' } | { state: 'ready'; band: Wristband | null } | { state: 'missing' } | { state: 'error' }

const hex = (n: number) => n.toString(16).toUpperCase().padStart(2, '0')
// ca pe server: fără separatori, majuscule; un UID are 4–10 octeți (8–20 cifre hexa)
const cleanUid = (s: string) => s.replace(/[^0-9a-fA-F]/g, '').toUpperCase()
const uidOk = (u: string) => u.length >= 8 && u.length <= 20 && u.length % 2 === 0

export default function MyWristband() {
  const { user, loading: authLoading } = useAuth()
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [uid, setUid] = useState('')
  const [uidSaving, setUidSaving] = useState(false)
  const [uidError, setUidError] = useState<string | null>(null)

  const userId = user?.id
  useEffect(() => {
    if (userId === undefined) return
    let alive = true
    getWristband()
      .then((band) => {
        if (!alive) return
        setLoad({ state: 'ready', band })
        // numele de pe brățară are întâietate; prenumele din cont doar dacă brățara n-are încă nume
        setName(band?.display_name || user?.first_name || '')
        setUid(band?.rfid_uid ?? '')
      })
      .catch((e) => alive && setLoad(e instanceof ApiError && e.status === 404 ? { state: 'missing' } : { state: 'error' }))
    return () => {
      alive = false
    }
  }, [userId])

  async function save(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const band = await setWristband(name.trim())
      setLoad({ state: 'ready', band })
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 409
          ? 'Numele ăsta e deja pe brățara altcuiva. Alege altul.'
          : err instanceof ApiError
            ? err.message
            : 'Serverul nu răspunde. Mai încearcă.',
      )
    } finally {
      setSaving(false)
    }
  }

  async function saveUid(value: string) {
    if (load.state !== 'ready' || !load.band) return
    setUidSaving(true)
    setUidError(null)
    try {
      const band = await setWristband(load.band.display_name, value)
      setLoad({ state: 'ready', band })
      setUid(band.rfid_uid ?? '')
    } catch (err) {
      setUidError(
        err instanceof ApiError && err.status === 409
          ? 'Cipul ăsta e deja legat de altă brățară.'
          : err instanceof ApiError
            ? err.message
            : 'Serverul nu răspunde. Mai încearcă.',
      )
    } finally {
      setUidSaving(false)
    }
  }

  return (
    <Card as="section" aria-labelledby="wristband-title" className="flex flex-col gap-5">
      <h2 id="wristband-title" className="text-xl font-bold text-ink">
        Brățara mea
      </h2>

      {authLoading ? (
        <Spinner label="Se încarcă" />
      ) : !user ? (
        <EmptyState
          title="Intră în cont ca să-ți vezi brățara"
          description="Brățara îți leagă contul de poartă: la intrare și la ieșire, cine e legat de tine primește notificarea."
          action={<Button to="/autentificare">Intră în cont</Button>}
        />
      ) : load.state === 'loading' ? (
        <Spinner label="Se încarcă brățara" />
      ) : load.state === 'missing' ? (
        <p className="text-sm text-muted">Brățările nu sunt încă pornite pe server. Revino puțin mai târziu.</p>
      ) : load.state === 'error' ? (
        <p className="text-sm text-danger">Nu am putut încărca brățara. Reîncarcă pagina.</p>
      ) : (
        <>
          <form onSubmit={save} className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <Input
              label="Numele de pe brățară"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              maxLength={30}
              error={error ?? undefined}
              hint="Trebuie să fie exact numele din lista de pe plăcile porții."
              className="sm:min-w-64"
            />
            <Button type="submit" loading={saving} disabled={!name.trim() || name.trim() === load.band?.display_name}>
              {load.band ? 'Schimbă numele' : 'Leagă brățara'}
            </Button>
          </form>

          {load.band && (
            <div className="flex flex-col gap-3 rounded-2xl bg-subtle p-4 text-sm">
              <p className="flex items-center gap-2 font-semibold text-ink">
                <Bluetooth aria-hidden="true" className="size-4" />
                Codul tău Bluetooth: {load.band.ble_id} (hexa {hex(load.band.ble_id)})
              </p>
              <p className="text-muted">Pentru demo, telefonul ține locul brățării la ieșire:</p>
              <ol className="list-decimal space-y-1 pl-5 text-ink">
                <li>Instalează nRF Connect (Android) și deschide fila Advertiser.</li>
                <li>Apasă +, apoi Add record și alege Manufacturer Data.</li>
                <li>
                  Company ID: <code>0xFFFF</code>. Data: <code>{hex(load.band.ble_id)}</code>.
                </li>
                <li>Pornește reclama și apropie telefonul de poartă, la cel puțin 10 secunde după ce ai intrat.</li>
              </ol>
            </div>
          )}

          {load.band && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void saveUid(cleanUid(uid))
              }}
              className="flex flex-col gap-3 border-t border-line pt-5"
            >
              <p className="flex items-center gap-2 font-semibold text-ink">
                <Nfc aria-hidden="true" className="size-4" />
                Cipul brățării, pentru plata la stand
              </p>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <Input
                  label="Codul cipului (UID)"
                  value={uid}
                  onChange={(e) => setUid(e.target.value)}
                  maxLength={40}
                  placeholder="A1B2C3D4"
                  autoComplete="off"
                  spellCheck={false}
                  error={uidError ?? (uid.trim() && !uidOk(cleanUid(uid)) ? 'Între 8 și 20 de cifre hexa (0–9, A–F).' : undefined)}
                  hint="Îl vezi în Serial Monitor-ul cititorului de la stand: „Card scanat, UID = …”."
                  className="sm:min-w-64"
                />
                <Button
                  type="submit"
                  loading={uidSaving}
                  disabled={!uidOk(cleanUid(uid)) || cleanUid(uid) === (load.band.rfid_uid ?? '')}
                >
                  {load.band.rfid_uid ? 'Schimbă cipul' : 'Leagă cipul'}
                </Button>
              </div>
              {load.band.rfid_uid ? (
                <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
                  Legat: <code className="text-ink">{load.band.rfid_uid}</code>. La stand plătești din portofel apropiind
                  brățara.
                  <Button type="button" variant="ghost" size="sm" disabled={uidSaving} onClick={() => void saveUid('')}>
                    Dezleagă
                  </Button>
                </p>
              ) : (
                <p className="text-sm text-muted">Niciun cip legat încă: cititorul de la stand nu te recunoaște.</p>
              )}
            </form>
          )}
        </>
      )}
    </Card>
  )
}
