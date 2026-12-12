// Owner: Denis. Copilul introduce codul primit de la părinte (joinFamily).
import { useState, type FormEvent } from 'react'
import { joinFamily } from '../../api/client'
import { Button, Input } from '../ui'
import { toast } from '../ui/Toast'

export default function JoinFamily({ onJoined, disabled }: { onJoined: () => void; disabled?: boolean }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const c = code.trim().toUpperCase()
    if (c.length !== 6) return setError('Codul are 6 caractere.')
    setBusy(true)
    setError(undefined)
    try {
      await joinFamily(c)
      setCode('')
      toast({ tone: 'success', title: 'Gata, contul tău e legat', body: 'Părintele vede de acum doar când intri și ieși pe la poarta festivalului.' })
      onJoined()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Codul nu a mers. Cere altul.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <Input
        label="Codul de la părinte"
        hint="6 caractere, valabil 30 de minute"
        value={code}
        onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        inputMode="text"
        error={error}
        className="font-mono tracking-[0.3em] uppercase"
        disabled={disabled}
      />
      <Button type="submit" loading={busy} disabled={disabled} className="sm:mb-6">
        Leagă contul
      </Button>
    </form>
  )
}
