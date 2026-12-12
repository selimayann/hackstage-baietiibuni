// Owner: Denis. Părintele pune bani pe brățara copilului, de acasă (plată simulată).
// La festival banii stau în portofelul legat de brățară: copilul plătește la stand cu brățara sau din telefon.
// Serverul (Ayan): POST /wallet/topup cu for_user_id; verifică legătura părinte-copil și limitele, apoi îl anunță pe copil.
import { useState } from 'react'
import { topUpWallet } from '../../api/client'
import type { FamilyMember } from '../../api/types'
import { Button, Dialog, cn, formatRON } from '../ui'

const QUICK = [20, 50, 100, 200]
const MIN = 10
const MAX = 1000

export default function TopUpDialog({ child, onClose, onDone }: { child: FamilyMember; onClose: () => void; onDone: (amount: number) => void }) {
  const [amount, setAmount] = useState(50)
  const [custom, setCustom] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const value = custom ? Number(custom.replace(',', '.')) : amount
  const valid = Number.isFinite(value) && value >= MIN && value <= MAX

  const submit = async () => {
    if (!valid) return
    setBusy(true)
    setError(null)
    try {
      await topUpWallet(value, child.user_id)
      onDone(value)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'N-a mers. Încearcă din nou.')
      setBusy(false)
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      size="sm"
      title={`Pune bani pe brățara lui ${child.first_name}`}
      description={`Ajung pe loc în portofelul de festival al lui ${child.first_name}, care primește și o notificare. Plată simulată: nu se percep bani.`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Renunță
          </Button>
          <Button onClick={submit} loading={busy} disabled={!valid}>
            Pune {valid ? formatRON(value) : 'bani'}
          </Button>
        </>
      }
    >
      <fieldset>
        <legend className="text-sm font-semibold text-ink">Suma</legend>
        <div className="mt-2 grid grid-cols-4 gap-2">
          {QUICK.map((q) => {
            const on = !custom && amount === q
            return (
              <button
                key={q}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  setAmount(q)
                  setCustom('')
                }}
                className={cn(
                  'min-h-11 rounded-xl text-sm font-bold tabular-nums ring-1 transition-colors',
                  on ? 'bg-primary text-on-primary ring-primary' : 'bg-subtle text-ink ring-line-strong hover:bg-raised',
                )}
              >
                {q} lei
              </button>
            )
          })}
        </div>
      </fieldset>
      <label className="mt-4 flex flex-col gap-1 text-sm font-semibold text-ink">
        Altă sumă (lei)
        <input
          inputMode="decimal"
          value={custom}
          onChange={(e) => setCustom(e.target.value.replace(/[^\d.,]/g, ''))}
          placeholder={`între ${MIN} și ${MAX}`}
          className="min-h-11 rounded-xl border border-line-strong bg-surface px-3 text-base font-normal text-ink focus:border-primary focus:ring-2 focus:ring-primary/30 focus:outline-none"
        />
      </label>
      {custom && !valid && <p className="mt-2 text-sm text-danger">Poți pune între {MIN} și {MAX} de lei o dată.</p>}
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
    </Dialog>
  )
}
