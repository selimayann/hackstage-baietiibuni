// Owner: Alex. Issue #238 (#210): organizatorul trimite oferte anti-aglomerație acum sau la o oră aleasă.
// Zonele acum, sugestiile prognozei, formularul „Ofertă nouă” și lista campaniilor (încasările sunt în cardul de deasupra).
// Contract: docs/API_CONTRACT.md, „Campaniile organizatorului”. Datele de mulțime sunt simulate.
import { CalendarClock, Send, Sparkles, X } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { cancelCrowdCampaign, createCrowdCampaign, getCrowdOverview, previewCrowdAudience } from '../../api/client'
import type { CrowdAudience, CrowdCampaign, CrowdOverview } from '../../api/types'
import { formatDateTime } from '../checkout/format'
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
  percent: string
  minutes: string
  message: string
  when: 'now' | 'later'
  send_at: string
}

const EMPTY: Form = { audience: 'zone', from_zone: '', to_zone: '', percent: '15', minutes: '30', message: '', when: 'now', send_at: '' }

export default function CrowdCampaigns() {
  const [data, setData] = useState<CrowdOverview | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [form, setForm] = useState<Form>(EMPTY)
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({})
  const [count, setCount] = useState<number | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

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

  if (error && !data) return <ErrorState title="Nu am putut încărca mulțimea" description={messageOf(error)} onRetry={() => void load()} />
  if (!data) return <Spinner label="Încărcăm zonele…" />

  const zoneName = (slug: string | null) => data.zones.find((z) => z.slug === slug)?.name ?? slug ?? ''
  const standZones = data.zones.filter((z) => z.stand)
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }))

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

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const errs: typeof errors = {}
    const pct = Number(form.percent)
    const min = Number(form.minutes)
    if (form.audience === 'zone' && !form.from_zone) errs.from_zone = 'Alege zona plină.'
    if (!form.to_zone) errs.to_zone = 'Alege zona cu stand.'
    if (form.audience === 'zone' && form.from_zone && form.from_zone === form.to_zone) errs.to_zone = 'Alege altă zonă decât cea plină.'
    if (!Number.isInteger(pct) || pct < 5 || pct > data.max_percent) errs.percent = `Între 5 și ${data.max_percent}%.`
    if (!Number.isInteger(min) || min < 5 || min > 240) errs.minutes = 'Între 5 și 240 de minute.'
    if (form.when === 'later' && !form.send_at) errs.send_at = 'Alege ora.'
    if (form.message.length > 140) errs.message = 'Cel mult 140 de caractere.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    const ok = await send(
      {
        audience: form.audience,
        from_zone: form.audience === 'zone' ? form.from_zone : undefined,
        to_zone: form.to_zone,
        percent: pct,
        minutes: min,
        message: form.message.trim() || undefined,
        // datetime-local se trimite așa cum e: serverul îl ia ca ora României
        send_at: form.when === 'later' ? form.send_at : undefined,
      },
      'form',
    )
    if (ok) setForm({ ...EMPTY, to_zone: form.to_zone })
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
            <strong className="tabular-nums text-ink">{fmt(data.inside)}</strong> în festival · <strong className="tabular-nums text-ink">{fmt(data.outside)}</strong> n-au
            intrat încă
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
                  <Button
                    size="sm"
                    loading={busy === key}
                    disabled={busy !== null}
                    icon={<Send className="size-4" aria-hidden />}
                    onClick={() => void send({ audience: 'zone', from_zone: s.from_zone, to_zone: s.to_zone, percent: s.percent }, key)}
                  >
                    Trimite acum
                  </Button>
                </li>
              )
            })}
          </ul>
        </Card>
      )}

      <Card as="section" aria-labelledby="crowd-new-h">
        <form onSubmit={onSubmit} noValidate className="space-y-4">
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
                options={data.zones.map((z) => ({ value: z.slug, label: `${z.name} · ${LEVELS[z.level].label}` }))}
              />
            )}
            <Select
              label="Unde îi trimiți"
              placeholder="Alege zona cu stand…"
              value={form.to_zone}
              error={errors.to_zone}
              onChange={(e) => set('to_zone', e.target.value)}
              options={standZones.map((z) => ({ value: z.slug, label: `${z.name} · ${z.stand}` }))}
            />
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
                </>
              )}
            </p>
            <Button
              type="submit"
              loading={busy === 'form'}
              disabled={busy !== null}
              icon={form.when === 'later' ? <CalendarClock className="size-4" aria-hidden /> : <Send className="size-4" aria-hidden />}
            >
              {form.when === 'later' ? 'Programează' : 'Trimite acum'}
            </Button>
          </div>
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
                      −{c.percent}% la {c.stand} <Badge tone={st.tone}>{st.label}</Badge>
                    </p>
                    <p className="text-sm text-muted">
                      Pentru {who} · {c.minutes} min
                      {c.status === 'scheduled' && c.send_at && <> · pleacă {formatDateTime(c.send_at)}</>}
                      {c.sent_at && <> · trimisă {formatDateTime(c.sent_at)}</>}
                    </p>
                    {c.message && <p className="text-sm text-muted">„{c.message}”</p>}
                    {c.status !== 'scheduled' && c.status !== 'cancelled' && (
                      <p className="text-sm text-muted">
                        Au primit-o <strong className="tabular-nums text-ink">{fmt(c.sent)}</strong> · au folosit-o{' '}
                        <strong className="tabular-nums text-ink">{fmt(c.used)}</strong>
                      </p>
                    )}
                  </div>
                  {c.status === 'scheduled' && (
                    <Button
                      size="sm"
                      variant="ghost"
                      loading={busy === c.id}
                      disabled={busy !== null}
                      icon={<X className="size-4" aria-hidden />}
                      onClick={() => void cancel(c)}
                    >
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
