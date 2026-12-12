// Owner: Denis. Brățara: numele de pe ea trebuie să fie identic cu cel din firmware (hardware/README.md).
import { useEffect, useState, type FormEvent } from 'react'
import { Nfc } from 'lucide-react'
import { ApiError, getWristband, setWristband } from '../../api/client'
import type { Wristband } from '../../api/types'
import { Button, Card, Input, Spinner } from '../ui'
import { toast } from '../ui/Toast'

export default function WristbandCard({ defaultName }: { defaultName: string }) {
  const [band, setBand] = useState<Wristband | null | undefined>(undefined)
  const [unavailable, setUnavailable] = useState(false)
  const [name, setName] = useState(defaultName)
  const [error, setError] = useState<string | undefined>()
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    getWristband()
      .then((b) => alive && setBand(b))
      .catch((e) => {
        if (!alive) return
        setBand(null)
        setUnavailable(e instanceof ApiError && e.status === 404)
      })
    return () => {
      alive = false
    }
  }, [])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setError('Scrie numele de pe brățară.')
    setBusy(true)
    setError(undefined)
    try {
      setBand(await setWristband(name.trim()))
      toast({ tone: 'success', title: 'Brățara e legată de contul tău' })
    } catch (err) {
      setError(err instanceof ApiError && err.status === 409 ? 'Numele e deja folosit de altă brățară.' : err instanceof Error ? err.message : 'N-a mers.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card padding="lg">
      <div className="flex items-center gap-3">
        <Nfc aria-hidden="true" className="size-6 text-link" />
        <h2 className="text-2xl">Brățara ta</h2>
      </div>
      {band === undefined ? (
        <Spinner size="sm" label="Se încarcă" />
      ) : band ? (
        <p className="mt-3 text-ink">
          Legată de cont ca <strong className="text-price">{band.display_name}</strong>. Apropie-o de cititorul de la poartă la intrare.
        </p>
      ) : (
        <>
          <p className="mt-3 text-sm text-muted">
            Scrie numele tipărit pe brățară. Așa te recunoaște poarta, iar părintele află când intri și când ieși.
          </p>
          <form onSubmit={submit} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <Input label="Numele de pe brățară" value={name} onChange={(e) => setName(e.target.value)} error={error} disabled={unavailable} />
            <Button type="submit" loading={busy} disabled={unavailable} className="sm:mb-6">
              Leagă brățara
            </Button>
          </form>
          {unavailable && <p className="text-xs text-muted">Legarea brățării pornește în curând.</p>}
        </>
      )}
    </Card>
  )
}
