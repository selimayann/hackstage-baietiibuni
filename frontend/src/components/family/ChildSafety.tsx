// Owner: Denis (zona părinților); adăugat de Ayan pe 12 dec. Ce are copilul pe /familie:
// butonul de ajutor, chemarea părintelui („vino la mine”, cu drumul pe harta 3D) și limita zilei de pe brățară.
import { lazy, Suspense, useState } from 'react'
import { BellRing, Check, Footprints, LifeBuoy, Wallet } from 'lucide-react'
import { answerFamilyCall, askForHelp, closeHelp, getMyLocation, getMySafety, getZones } from '../../api/client'
import type { FamilyCall, FamilyMember } from '../../api/types'
import { timeAgo } from '../layout/notifications'
import { NIBIRU, zoneLabel } from '../livemap/zones'
import { Button, Card, Dialog, PageSpinner, formatRON } from '../ui'
import { toast } from '../ui/Toast'
import { REFRESH_ON, usePoll } from './usePoll'
import './family.css'

const LiveMap3D = lazy(() => import('../livemap/LiveMap3D'))
const REASONS = ['M-am pierdut de prieteni', 'Nu mă simt bine', 'Vreau să plec de aici']
const fail = (e: unknown) => toast({ title: 'N-a mers', body: e instanceof Error ? e.message : 'Încearcă din nou.' })

export default function ChildSafety({ userId, parents, onChange }: { userId: number; parents: FamilyMember[]; onChange: () => void }) {
  const safety = usePoll(getMySafety, 6000, REFRESH_ON)
  const me = usePoll(getMyLocation, 15000, REFRESH_ON)
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  if (safety.unavailable || parents.length === 0) return null

  const sos = safety.data?.sos ?? null
  const calls = parents.flatMap((p) => (p.call ? [p.call] : []))
  const sharing = !!me.data?.sharing
  const myZone = me.data?.place?.zone ?? null
  const who = parents.map((p) => p.first_name).join(' și ')
  const many = parents.length > 1
  const limit = safety.data?.daily_limit ?? null
  const spent = safety.data?.spent_today ?? 0

  const send = async (note?: string) => {
    setBusy(true)
    setSendError(null)
    try {
      await askForHelp(note)
      setAsking(false)
      safety.reload()
    } catch (e) {
      // dialogul e în top layer, deci un toast ar sta sub fundal: eroarea se arată în dialog
      setSendError(e instanceof Error ? e.message : 'Încearcă din nou.')
    } finally {
      setBusy(false)
    }
  }
  const close = async () => {
    setBusy(true)
    try {
      await closeHelp(userId)
      toast({ title: 'Ai închis cererea', body: `${who} ${many ? 'au fost anunțați' : 'a fost anunțat'} că ești bine.` })
      safety.reload()
    } catch (e) {
      fail(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {calls.map((c) => (
        <CallCard key={c.parent_id} call={c} myZone={myZone} onAnswered={onChange} />
      ))}

      {sos ? (
        <section role="status" className="fam-sos flex flex-wrap items-center gap-4 p-5 text-white">
          <span className="fam-sos__dot"><LifeBuoy aria-hidden className="size-7" /></span>
          <div className="min-w-0 flex-1 basis-56">
            <h2 className="text-2xl leading-tight font-bold">{sos.ack_by ? `${sos.ack_by} vine la tine` : `${who} ${many ? 'au primit' : 'a primit'} cererea ta`}</h2>
            <p className="mt-1 text-white/85">
              Trimisă <time dateTime={sos.at}>{timeAgo(sos.at)}</time>. {sos.ack_by ? 'Rămâi unde ești.' : 'Așteaptă puțin, apare aici când pornește spre tine.'}
              {!sharing && ' Nu îți împarți locația, deci nu te vede pe hartă.'}
            </p>
          </div>
          <Button variant="secondary" loading={busy} onClick={close} icon={<Check aria-hidden className="size-4" />}>Sunt bine</Button>
        </section>
      ) : (
        <Card padding="lg" aria-labelledby="fam-ajutor">
          <div className="flex flex-wrap items-center gap-6">
            <button type="button" className="fam-help" onClick={() => setAsking(true)} aria-describedby="fam-ajutor-text">
              <span className="flex flex-col items-center gap-1 font-bold">
                <LifeBuoy aria-hidden className="size-9" />
                Ajutor
              </span>
            </button>
            <div className="min-w-0 flex-1 basis-56">
              <h2 id="fam-ajutor" className="text-2xl">Ai nevoie de {who}?</h2>
              <p id="fam-ajutor-text" className="mt-1 text-muted">
                Apasă și primește pe loc o alertă. {sharing ? 'Vede și unde ești, ca să vină la tine.' : 'Locul tău îl vede doar dacă pornești „Împarte locația mea”.'}
              </p>
            </div>
          </div>
        </Card>
      )}

      {safety.data && (
        <Card padding="lg" aria-labelledby="fam-bratara">
          <h2 id="fam-bratara" className="flex items-center gap-2 text-2xl">
            <Wallet aria-hidden className="size-6 text-primary" /> Banii de pe brățară
          </h2>
          {limit === null ? (
            <p className="mt-2 text-muted">Părintele nu a pus o limită pe zi. Azi ai cheltuit {formatRON(spent)}.</p>
          ) : (
            <>
              <p className="mt-2 text-ink">
                Azi ai cheltuit <span className="font-bold tabular-nums">{formatRON(spent)}</span> din {formatRON(limit)}, limita pusă de părinte.
              </p>
              <div className="mt-3 h-3 overflow-hidden rounded-full bg-subtle" role="progressbar" aria-valuemin={0} aria-valuemax={limit} aria-valuenow={Math.min(spent, limit)} aria-label="Cheltuit azi din limită">
                <div className={spent >= limit ? 'h-full rounded-full bg-danger' : 'h-full rounded-full bg-primary'} style={{ width: `${Math.min(100, (spent / limit) * 100)}%` }} />
              </div>
            </>
          )}
        </Card>
      )}

      <Dialog
        open={asking} onClose={() => { setAsking(false); setSendError(null) }} size="sm" title="Trimiți cererea de ajutor?"
        description={`${who} primește acum o alertă${sharing ? ', cu locul tău' : ''}. Dacă e urgent, mergi și la un punct de prim ajutor sau la un om din echipă.`}
        footer={
          <>
            <Button variant="ghost" onClick={() => { setAsking(false); setSendError(null) }}>Renunță</Button>
            <Button variant="danger" loading={busy} onClick={() => send()}>Trimite acum</Button>
          </>
        }
      >
        {sendError && (
          <p role="alert" className="mb-3 rounded-xl bg-danger-soft px-3 py-2 text-sm font-semibold text-danger">
            Cererea n-a plecat: {sendError} Încearcă din nou sau mergi la un om din echipă.
          </p>
        )}
        <p className="text-sm font-semibold">Sau spune-i și ce s-a întâmplat</p>
        <div className="mt-2 flex flex-col gap-2">
          {REASONS.map((r) => (
            <button key={r} type="button" disabled={busy} onClick={() => send(r)} className="min-h-12 rounded-2xl bg-subtle px-4 text-left font-semibold hover:bg-line-strong disabled:opacity-60">
              {r}
            </button>
          ))}
        </div>
      </Dialog>
    </>
  )
}

/** Părintele te cheamă: unde, cu drumul pe harta 3D din locul tău, și răspunsul „Vin acum”. */
function CallCard({ call, myZone, onAnswered }: { call: FamilyCall; myZone: string | null; onAnswered: () => void }) {
  const zones = usePoll(() => getZones(NIBIRU), 60000)
  const [minutes, setMinutes] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [no3d, setNo3d] = useState(false)
  const where = call.zone ? zoneLabel(NIBIRU, call.zone, call.zone_name) : null
  const answer = async () => {
    setBusy(true)
    try {
      await answerFamilyCall(call.parent_id)
      toast({ title: `I-ai spus lui ${call.from} că vii`, tone: 'success' })
      onAnswered()
    } catch (e) {
      fail(e)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section aria-labelledby={`fam-chemare-${call.parent_id}`} className="overflow-hidden rounded-[28px] bg-surface ring-2 ring-pop-sun/70 ring-inset">
      <div className="flex flex-wrap items-center gap-4 p-5">
        <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-full bg-pop-sun text-canvas"><BellRing className="size-7" /></span>
        <div className="min-w-0 flex-1 basis-56">
          <h2 id={`fam-chemare-${call.parent_id}`} className="text-2xl leading-tight font-bold">{call.from} te cheamă{where ? ` la ${where}` : ''}</h2>
          <p className="mt-1 text-muted">
            <time dateTime={call.at}>{timeAgo(call.at)}</time>
            {call.note && <> · „{call.note}”</>}
            {minutes !== null && where && (
              <span className="ml-2 inline-flex items-center gap-1 font-semibold text-ink"><Footprints aria-hidden className="size-4 text-primary" /> {minutes} min pe jos</span>
            )}
          </p>
        </div>
        <Button loading={busy} onClick={answer} icon={<Check aria-hidden className="size-4" />}>Vin acum</Button>
      </div>
      {call.zone && !no3d && (
        <div className="relative h-[26rem] bg-canvas">
          <Suspense fallback={<div className="grid size-full place-items-center"><PageSpinner label="Se pregătește harta…" /></div>}>
            <LiveMap3D
              planet={NIBIRU} zones={zones.data ?? []} zone={call.zone} routeFrom={myZone}
              people={[{ id: 'meet', name: call.from, kind: 'meet', zone: call.zone }, ...(myZone ? [{ id: 'me', name: 'Tu', kind: 'me' as const, zone: myZone }] : [])]}
              onMinutes={setMinutes} onBroken={() => setNo3d(true)} className="absolute inset-0 size-full"
            />
          </Suspense>
        </div>
      )}
    </section>
  )
}
