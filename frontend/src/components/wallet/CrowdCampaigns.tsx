// Owner: Alex. Issue #238 (#210): organizatorul trimite oferte anti-aglomerație acum sau la o oră aleasă.
// Zonele acum, sugestiile prognozei, formularul „Ofertă nouă” și lista campaniilor (cu rata de folosire și încasările).
// Contract: docs/API_CONTRACT.md, „Campaniile organizatorului”. Datele de mulțime sunt simulate.
// Înainte de trimitere: confirmare cu notificarea exact cum o vede fanul și costul estimat. `?zona=<slug>` precompletează formularul.
import { Bell, CalendarClock, PencilLine, Send, Sparkles, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { cancelCrowdCampaign, createCrowdCampaign, getCrowdOverview, getWalletMenu, previewCrowdAudience } from '../../api/client'
import type { CrowdAudience, CrowdCampaign, CrowdOverview, WalletMenuItem } from '../../api/types'
import { formatDateTime, formatRon } from '../checkout/format'
import { LEVELS } from '../festival/levels'
import { Badge, Button, Card, ErrorState, Input, Select, Spinner, type BadgeTone } from '../ui'
import { messageOf } from './backend'

const fmt = (n: number) => n.toLocaleString('ro-RO')

const AUDIENCES: { value: CrowdAudience; label: string }[] = [
  { value: 'zone', label: 'Cei dintr-o zonă' },
  { value: 'inside', label: 'Toți cei din festival' },
  { value: 'outside', label: 'Cei care n-au intrat încă' },
]

const STATUS: Record<CrowdCampaign['status'], { label: string; tone: BadgeTone }> = {
  scheduled: { label: 'Programată', tone: 'warning' },
  sending: { label: 'Se trimite', tone: 'primary' },
  sent: { label: 'Trimisă', tone: 'success' },
  cancelled: { label: 'Anulată', tone: 'neutral' },
}

interface Form {
  audience: CrowdAudience
  from_zone: string
  to_zone: string
  /** '' = tot standul */
  sku: string
  percent: string
  minutes: string
  message: string
  when: 'now' | 'later'
  send_at: string
}

const EMPTY: Form = {
  audience: 'zone',
  from_zone: '',
  to_zone: '',
  sku: '',
  percent: '15',
  minutes: '30',
  message: '',
  when: 'now',
  send_at: '',
}

/** Cât lasă un om la stand, până avem plăți reale cu ofertă (estimare pentru demo). */
const AVG_SPEND_FALLBACK = 40

const rate = (used: number, sent: number) => (sent > 0 ? Math.round((used / sent) * 100) : 0)

/** Procentul pe care îl aplică serverul: din 5 în 5, plafonat la maximul organizatorului (core/discounts.py). */
const cappedPercent = (pct: number, max: number) => {
  const p = Math.max(5, Math.min(Number.isFinite(pct) ? pct : 5, max))
  return p - (p % 5)
}

export default function CrowdCampaigns() {
  const [data, setData] = useState<CrowdOverview | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [form, setForm] = useState<Form>(EMPTY)
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({})
  const [count, setCount] = useState<number | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  // pasul de verificare dinaintea trimiterii: notificarea ca la fan, câți o primesc, cât costă
  const [confirm, setConfirm] = useState(false)
  const [menu, setMenu] = useState<WalletMenuItem[]>([])
  useEffect(() => {
    getWalletMenu().then(setMenu, () => setMenu([]))
  }, [])
  const formRef = useRef<HTMLFormElement>(null)
  const [params] = useSearchParams()
  const zoneParamDone = useRef(false)

  const load = useCallback(async () => {
    try {
      setData(await getCrowdOverview())
      setError(null)
    } catch (e) {
      setError(e)
    }
  }, [])

  // Zonele și campaniile se schimbă singure (prognoza, campaniile programate): reîmprospătăm la 15 secunde
  useEffect(() => {
    void load()
    const id = window.setInterval(() => void load(), 15000)
    return () => window.clearInterval(id)
  }, [load])

  // „O primesc N oameni”, înainte de trimitere
  useEffect(() => {
    if (form.audience === 'zone' && !form.from_zone) return setCount(null)
    let live = true
    previewCrowdAudience(form.audience, form.audience === 'zone' ? form.from_zone : undefined)
      .then((r) => live && setCount(r.count))
      .catch(() => live && setCount(null))
    return () => {
      live = false
    }
  }, [form.audience, form.from_zone])

  // `/organizator/reduceri?zona=<slug>` (din alerta tabloului live): zona plină aleasă, zona propusă de prognoză dacă există
  useEffect(() => {
    if (!data || zoneParamDone.current) return
    zoneParamDone.current = true
    const z = params.get('zona')
    if (!z || !data.zones.some((x) => x.slug === z)) return
    const sug = data.suggestions.find((s) => s.from_zone === z)
    setForm((f) => ({
      ...f,
      audience: 'zone',
      from_zone: z,
      to_zone: sug?.to_zone ?? (f.to_zone === z ? '' : f.to_zone),
      percent: sug ? String(sug.percent) : f.percent,
    }))
    window.requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }, [data, params])

  if (error && !data) return <ErrorState title="Nu am putut încărca mulțimea" description={messageOf(error)} onRetry={() => void load()} />
  if (!data) return <Spinner label="Încărcăm zonele…" />

  const zoneName = (slug: string | null) => data.zones.find((z) => z.slug === slug)?.name ?? slug ?? ''
  const standZones = data.zones.filter((z) => z.stand)
  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setForm((f) => ({ ...f, [k]: v }))
    setConfirm(false)
  }

  // ce vede fanul: același text ca în core/discounts.py (send_offers) și core/crowdflow.py (_send)
  const pct = cappedPercent(Number(form.percent), data.max_percent)
  const toZone = data.zones.find((z) => z.slug === form.to_zone)
  const standItems = menu.filter((m) => m.vendor === toZone?.stand)
  const item = standItems.find((m) => m.sku === form.sku)
  const notifTitle =
    form.audience === 'zone' ? `E plin la ${zoneName(form.from_zone)}` : form.audience === 'outside' ? 'Intră mai devreme, ai reducere' : 'Ofertă de la organizatori'
  const notifBody = `${form.message.trim() ? `${form.message.trim()} ` : ''}Mergi la ${toZone?.name ?? ''}, la ${toZone?.stand ?? ''}: ai −${pct}% la ${item?.name ?? 'tot'}, următoarele ${
    Number(form.minutes) || 30
  } minute. Se aplică singur când plătești cu portofelul sau brățara.`
  // costul: reducerea × bonul mediu × câți o primesc (dacă toți ar folosi-o); bonul mediu din plățile reale cu ofertă, altfel estimat
  const avgSpend = data.revenue.sales > 0 ? data.revenue.total / data.revenue.sales : AVG_SPEND_FALLBACK
  const maxCost = count !== null ? (count * avgSpend * pct) / 100 : null
  // trimisă acum către 0 oameni nu face nimic; programată, poate găsi oameni la ora aleasă
  const nobodyNow = form.when === 'now' && count === 0

  const sentCampaigns = data.campaigns.filter((c) => c.status === 'sent' || c.status === 'sending')
  const totalSent = sentCampaigns.reduce((n, c) => n + c.sent, 0)
  const totalUsed = sentCampaigns.reduce((n, c) => n + c.used, 0)

  const toForm = () => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  /** Sugestia prognozei completează formularul și deschide direct verificarea. */
  const fromSuggestion = (s: CrowdOverview['suggestions'][number]) => {
    setForm({
      ...EMPTY,
      from_zone: s.from_zone,
      to_zone: s.to_zone,
      percent: String(s.percent),
    })
    setErrors({})
    setMsg(null)
    setConfirm(true)
    window.requestAnimationFrame(toForm)
  }

  const send = async (input: Parameters<typeof createCrowdCampaign>[0], key: string) => {
    setBusy(key)
    setMsg(null)
    try {
      const c = await createCrowdCampaign(input)
      setMsg({
        ok: true,
        text: c.status === 'scheduled' ? `Programată pentru ${formatDateTime(c.send_at ?? '')}.` : `Trimisă: o primesc ${fmt(c.sent)} ${c.sent === 1 ? 'om' : 'oameni'}.`,
      })
      await load()
      return true
    } catch (e) {
      setMsg({ ok: false, text: messageOf(e, 'Nu am putut trimite oferta.') })
      return false
    } finally {
      setBusy(null)
    }
  }

  // primul pas: validare și verificarea cu notificarea; trimiterea vine abia după „Confirmă”
  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    const errs: typeof errors = {}
    const p = Number(form.percent)
    const min = Number(form.minutes)
    if (form.audience === 'zone' && !form.from_zone) errs.from_zone = 'Alege zona plină.'
    if (!form.to_zone) errs.to_zone = 'Alege zona cu stand.'
    if (form.audience === 'zone' && form.from_zone && form.from_zone === form.to_zone) errs.to_zone = 'Alege altă zonă decât cea plină.'
    if (!Number.isInteger(p) || p < 5 || p > data.max_percent) errs.percent = `Între 5 și ${data.max_percent}%.`
    if (!Number.isInteger(min) || min < 5 || min > 240) errs.minutes = 'Între 5 și 240 de minute.'
    if (form.when === 'later' && !form.send_at) errs.send_at = 'Alege ora.'
    if (form.message.length > 140) errs.message = 'Cel mult 140 de caractere.'
    setErrors(errs)
    setMsg(null)
    setConfirm(Object.keys(errs).length === 0)
  }

  const confirmSend = async () => {
    const ok = await send(
      {
        audience: form.audience,
        from_zone: form.audience === 'zone' ? form.from_zone : undefined,
        to_zone: form.to_zone,
        sku: form.sku || undefined,
        percent: Number(form.percent),
        minutes: Number(form.minutes),
        message: form.message.trim() || undefined,
        // datetime-local se trimite așa cum e: serverul îl ia ca ora României
        send_at: form.when === 'later' ? form.send_at : undefined,
      },
      'form',
    )
    if (ok) {
      setForm({ ...EMPTY, to_zone: form.to_zone, sku: form.sku })
      setConfirm(false)
    }
  }

  const cancel = async (c: CrowdCampaign) => {
    setBusy(c.id)
    setMsg(null)
    try {
      await cancelCrowdCampaign(c.id)
      setMsg({ ok: true, text: 'Campania programată a fost anulată.' })
      await load()
    } catch (e) {
      setMsg({ ok: false, text: messageOf(e, 'Nu am putut anula campania.') })
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-6">
      <Card as="section" aria-labelledby="crowd-now-h" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="crowd-now-h" className="text-2xl text-ink">
            Zonele acum
          </h2>
          <p className="text-sm text-muted">
            <strong className="tabular-nums text-ink">{fmt(data.inside)}</strong> în festival · <strong className="tabular-nums text-ink">{fmt(data.outside)}</strong> n-au intrat
            încă
          </p>
        </div>
        <ul className="grid gap-2 sm:grid-cols-2">
          {data.zones.map((z) => {
            const lv = LEVELS[z.level]
            const next = LEVELS[z.forecast_level]
            return (
              <li key={z.slug} className="rounded-2xl bg-raised p-3 ring-1 ring-inset ring-line">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-ink">{z.name}</span>
                  <Badge tone={lv.tone}>{lv.label}</Badge>
                </div>
                <p className="mt-1 text-sm text-muted">
                  {fmt(z.audience)} {z.audience === 1 ? 'om' : 'oameni'} aici
                  {z.forecast_level !== z.level && <> · în 30 de minute: {next.label.toLowerCase()}</>}
                </p>
                {z.stand && <p className="text-xs text-muted">Stand: {z.stand}</p>}
              </li>
            )
          })}
        </ul>
        <p className="text-xs text-muted">Datele de mulțime sunt simulate.</p>
      </Card>

      {data.suggestions.length > 0 && (
        <Card as="section" aria-labelledby="crowd-sug-h" className="space-y-3">
          <h2 id="crowd-sug-h" className="flex items-center gap-2 text-2xl text-ink">
            <Sparkles className="size-5 text-primary" aria-hidden /> Ce propune prognoza
          </h2>
          <ul className="space-y-2">
            {data.suggestions.map((s) => {
              const key = `sug-${s.from_zone}-${s.to_zone}`
              return (
                <li key={key} className="flex flex-wrap items-center gap-3 rounded-2xl bg-raised p-3 ring-1 ring-inset ring-line">
                  <p className="min-w-0 flex-1 text-sm text-ink">
                    <strong>{zoneName(s.from_zone)}</strong> se umple → trimite <strong className="text-price">−{s.percent}%</strong> la {s.stand} ({zoneName(s.to_zone)})
                  </p>
                  <Button size="sm" disabled={busy !== null} icon={<Send className="size-4" aria-hidden />} onClick={() => fromSuggestion(s)}>
                    Pregătește oferta
                  </Button>
                </li>
              )
            })}
          </ul>
        </Card>
      )}

      <Card as="section" aria-labelledby="crowd-new-h">
        <form ref={formRef} onSubmit={onSubmit} noValidate className="scroll-mt-24 space-y-4">
          <h2 id="crowd-new-h" className="text-2xl text-ink">
            Ofertă nouă
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Cine o primește" value={form.audience} onChange={(e) => set('audience', e.target.value as CrowdAudience)} options={AUDIENCES} />
            {form.audience === 'zone' && (
              <Select
                label="Zona plină"
                placeholder="Alege zona…"
                value={form.from_zone}
                error={errors.from_zone}
                onChange={(e) => set('from_zone', e.target.value)}
                options={data.zones.map((z) => ({
                  value: z.slug,
                  label: `${z.name} · ${LEVELS[z.level].label}`,
                }))}
              />
            )}
            <Select
              label="Unde îi trimiți"
              placeholder="Alege zona cu stand…"
              value={form.to_zone}
              error={errors.to_zone}
              onChange={(e) => {
                setForm((f) => ({ ...f, to_zone: e.target.value, sku: '' }))
                setConfirm(false)
              }}
              options={standZones.map((z) => ({
                value: z.slug,
                label: `${z.name} · ${z.stand}`,
              }))}
            />
            {form.to_zone && (
              <Select
                label="La ce"
                value={form.sku}
                onChange={(e) => set('sku', e.target.value)}
                hint={form.sku ? undefined : 'Reducerea se aplică la tot standul.'}
                options={[
                  { value: '', label: `Tot standul (${toZone?.stand ?? ''})` },
                  ...standItems.map((m) => ({ value: m.sku, label: `${m.name} · ${m.price} lei` })),
                ]}
              />
            )}
            <Input
              label="Reducerea (%)"
              type="number"
              inputMode="numeric"
              min={5}
              max={data.max_percent}
              step={5}
              value={form.percent}
              error={errors.percent}
              hint={`Cel mult ${data.max_percent}%`}
              onChange={(e) => set('percent', e.target.value)}
            />
            <Input
              label="Valabilă (minute)"
              type="number"
              inputMode="numeric"
              min={5}
              max={240}
              value={form.minutes}
              error={errors.minutes}
              onChange={(e) => set('minutes', e.target.value)}
            />
            <Select
              label="Când"
              value={form.when}
              onChange={(e) => set('when', e.target.value as Form['when'])}
              options={[
                { value: 'now', label: 'Acum' },
                { value: 'later', label: 'La ora…' },
              ]}
            />
            {form.when === 'later' && (
              <Input label="Ora (România)" type="datetime-local" value={form.send_at} error={errors.send_at} onChange={(e) => set('send_at', e.target.value)} />
            )}
          </div>
          <Input
            label="Mesaj (opțional)"
            placeholder="Concertul s-a terminat."
            maxLength={140}
            value={form.message}
            error={errors.message}
            onChange={(e) => set('message', e.target.value)}
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted" aria-live="polite">
              {count !== null && (
                <>
                  O primesc <strong className="tabular-nums text-ink">{fmt(count)}</strong> {count === 1 ? 'om' : 'oameni'}
                  {maxCost !== null && count > 0 && (
                    <>
                      {' '}
                      · costă cel mult <strong className="tabular-nums text-price">{formatRon(maxCost)}</strong>
                    </>
                  )}
                </>
              )}
            </p>
            {!confirm && (
              <Button type="submit" disabled={busy !== null} icon={<Send className="size-4" aria-hidden />}>
                Verifică oferta
              </Button>
            )}
          </div>

          {confirm && (
            <div role="group" aria-labelledby="crowd-check-h" className="space-y-3 rounded-2xl bg-raised p-4 ring-2 ring-inset ring-primary">
              <h3 id="crowd-check-h" className="text-lg font-semibold text-ink">
                Verifică înainte să trimiți
              </h3>
              <p className="text-sm text-muted">Așa apare notificarea pe telefonul fanului:</p>
              <div className="flex gap-3 rounded-xl bg-surface p-3 ring-1 ring-inset ring-line">
                <Bell className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
                <div className="min-w-0">
                  <p className="font-semibold text-ink">{notifTitle}</p>
                  <p className="text-sm text-muted">{notifBody}</p>
                </div>
              </div>
              <ul className="space-y-1 text-sm text-ink">
                <li>
                  {form.when === 'later' && form.send_at ? <>Pleacă la {formatDateTime(form.send_at)}</> : 'Pleacă acum'}, către{' '}
                  <strong className="tabular-nums">{count !== null ? fmt(count) : '…'}</strong> {count === 1 ? 'om' : 'oameni'}
                  {form.when === 'later' && ' (cei de acolo la ora aceea)'}.
                </li>
                {nobodyNow && (
                  <li className="font-semibold text-danger" role="alert">
                    Acum nu o primește nimeni: alege altă zonă sau programeaz-o pentru mai târziu.
                  </li>
                )}
                {maxCost !== null && count !== null && count > 0 && (
                  <li>
                    Costă cel mult <strong className="tabular-nums text-price">{formatRon(maxCost)}</strong> în reduceri, dacă o folosesc toți, la un bon mediu de{' '}
                    {formatRon(avgSpend)}
                    {data.revenue.sales > 0 ? ' (din plățile cu ofertă de până acum)' : ' (estimat)'}.
                  </li>
                )}
                {totalSent > 0 && (
                  <li>
                    Până acum au folosit ofertele <strong className="tabular-nums">{rate(totalUsed, totalSent)}%</strong> dintre cei care le-au primit.
                  </li>
                )}
                <li className="text-muted">Cine are deja o ofertă în runda asta nu mai primește alta.</li>
              </ul>
              <div className="flex flex-wrap gap-3">
                <Button
                  loading={busy === 'form'}
                  disabled={busy !== null || nobodyNow}
                  icon={form.when === 'later' ? <CalendarClock className="size-4" aria-hidden /> : <Send className="size-4" aria-hidden />}
                  onClick={() => void confirmSend()}
                >
                  {form.when === 'later' ? 'Confirmă programarea' : 'Confirmă și trimite'}
                </Button>
                <Button variant="secondary" disabled={busy !== null} icon={<PencilLine className="size-4" aria-hidden />} onClick={() => setConfirm(false)}>
                  Modifică
                </Button>
              </div>
            </div>
          )}
        </form>
      </Card>

      {msg && (
        <p className={msg.ok ? 'text-sm font-medium text-success' : 'text-sm font-medium text-danger'} role={msg.ok ? 'status' : 'alert'}>
          {msg.text}
        </p>
      )}

      <Card as="section" aria-labelledby="crowd-list-h" className="space-y-3">
        <h2 id="crowd-list-h" className="text-2xl text-ink">
          Campaniile
        </h2>
        {totalSent > 0 && (
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl bg-raised p-3 ring-1 ring-inset ring-line">
              <p className="text-sm text-muted">Au primit oferte</p>
              <p className="text-2xl font-extrabold tabular-nums text-ink">{fmt(totalSent)}</p>
            </div>
            <div className="rounded-2xl bg-raised p-3 ring-1 ring-inset ring-line">
              <p className="text-sm text-muted">Au plecat din zona plină</p>
              <p className="text-2xl font-extrabold tabular-nums text-success">
                {fmt(totalUsed)} <span className="text-base font-semibold text-muted">({rate(totalUsed, totalSent)}%)</span>
              </p>
            </div>
            <div className="rounded-2xl bg-raised p-3 ring-1 ring-inset ring-line">
              <p className="text-sm text-muted">Încasat la standuri</p>
              <p className="text-2xl font-extrabold tabular-nums text-price">{formatRon(data.revenue.total)}</p>
            </div>
          </div>
        )}
        {data.campaigns.length === 0 ? (
          <p className="text-sm text-muted">Nicio campanie încă. Trimite una acum sau programeaz-o pentru după concert.</p>
        ) : (
          <ul className="divide-y divide-line">
            {data.campaigns.map((c) => {
              const st = STATUS[c.status]
              const who = c.audience === 'zone' ? `cei din ${zoneName(c.from_zone)}` : c.audience === 'inside' ? 'toți cei din festival' : 'cei care n-au intrat încă'
              return (
                <li key={c.id} className="flex flex-wrap items-start gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 font-semibold text-ink">
                      −{c.percent}% la {c.item_name ? `${c.item_name}, ${c.stand}` : c.stand} <Badge tone={st.tone}>{st.label}</Badge>
                    </p>
                    <p className="text-sm text-muted">
                      Pentru {who} · {c.minutes} min
                      {c.status === 'scheduled' && c.send_at && <> · pleacă {formatDateTime(c.send_at)}</>}
                      {c.sent_at && <> · trimisă {formatDateTime(c.sent_at)}</>}
                    </p>
                    {c.message && <p className="text-sm text-muted">„{c.message}”</p>}
                    {c.status !== 'scheduled' && c.status !== 'cancelled' && (
                      <div className="mt-1 space-y-1">
                        <p className="text-sm text-muted">
                          Au primit-o <strong className="tabular-nums text-ink">{fmt(c.sent)}</strong> · au folosit-o{' '}
                          <strong className="tabular-nums text-ink">{fmt(c.used)}</strong>
                          {c.sent > 0 && <> ({rate(c.used, c.sent)}%)</>}
                        </p>
                        {c.sent > 0 && (
                          <div
                            className="h-2 max-w-xs overflow-hidden rounded-full bg-subtle"
                            role="progressbar"
                            aria-label="Câți au folosit oferta"
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={rate(c.used, c.sent)}
                          >
                            <div className="h-full rounded-full bg-success" style={{ width: `${rate(c.used, c.sent)}%` }} />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  {c.status === 'scheduled' && (
                    <Button size="sm" variant="ghost" loading={busy === c.id} disabled={busy !== null} icon={<X className="size-4" aria-hidden />} onClick={() => void cancel(c)}>
                      Anulează
                    </Button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </Card>
    </div>
  )
}
