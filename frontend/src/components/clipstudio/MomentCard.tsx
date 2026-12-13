// Owner: Ayan. Studioul de clipuri, pasul 2, „Momentul”: ce artist era pe scenă când a filmat fanul.
// Potrivirea se face după oră, cu programul din aplicație (de demo). Fanul o poate corecta.
// Tot aici e locul pentru „Cadre din live-ul oficial”, care în demo NU e conectat: nu arătăm nimic fals.
import { ChevronDown, Radio, Sparkles } from 'lucide-react'
import { useId } from 'react'
import { controlClasses } from '../ui/Field'
import { cn, Spinner } from '../ui'
import { clock, dayLabel, type MomentMatch, type ProgramSlot } from './moment'

interface Props {
  slots: ProgramSlot[]
  loading: boolean
  failed: boolean
  match: MomentMatch | null
  /** când a fost filmat clipul (din data fișierului); null dacă nu e niciun fișier */
  takenAt: Date | null
  disabled: boolean
  /** id-ul momentului ales de om; '' = fără moment */
  onPick(slotId: string): void
}

function explain(match: MomentMatch, takenAt: Date | null): string {
  const at = takenAt ? clock(takenAt) : null
  switch (match.how) {
    case 'exact':
      return `Clipul tău e filmat la ${at}, chiar în timpul acestui concert.`
    case 'hour':
      return `Clipul tău e filmat la ora ${at}. Programul din aplicație e de demo și are alte date, așa că am potrivit după oră.`
    case 'nearest':
      return `Clipul tău e filmat la ora ${at}, când în programul de demo nu cântă nimeni. Am ales concertul cel mai apropiat ca oră.`
    default:
      return 'Ales de tine.'
  }
}

export default function MomentCard({ slots, loading, failed, match, takenAt, disabled, onPick }: Props) {
  const id = useId()
  // momentele, grupate pe eveniment, în ordinea din program
  const groups: { title: string; slots: ProgramSlot[] }[] = []
  for (const s of slots) {
    const last = groups[groups.length - 1]
    if (last && last.title === s.eventTitle) last.slots.push(s)
    else groups.push({ title: s.eventTitle, slots: [s] })
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-subtle p-5" aria-live="polite">
        {loading ? (
          <p className="flex items-center gap-2 text-sm text-muted">
            <Spinner size="sm" label="Se încarcă programul" /> Căutăm în program…
          </p>
        ) : match ? (
          <>
            <p className="flex items-center gap-2 text-sm font-semibold text-primary">
              <Sparkles className="size-4" aria-hidden="true" /> Am găsit momentul
            </p>
            <p className="mt-2 font-display text-3xl leading-tight font-bold text-ink sm:text-4xl">{match.slot.artist}</p>
            <p className="mt-1 text-lg text-ink">
              {match.slot.stage}, ora {match.slot.hour}
            </p>
            <p className="mt-1 text-sm text-muted">
              {match.slot.eventTitle} · {dayLabel(match.slot)}
            </p>
            <p className="mt-3 text-sm text-muted">{explain(match, takenAt)} Nu e cel bun? Alege altul mai jos.</p>
          </>
        ) : failed ? (
          <p className="text-sm text-muted">Programul nu a putut fi încărcat. Editul se face și fără el: titlul va fi „Am fost acolo”.</p>
        ) : (
          <p className="text-sm text-muted">
            {takenAt ? 'Fără moment: titlul editului va fi „Am fost acolo”.' : 'Alege un clip sau o poză și căutăm singuri cine era pe scenă la ora aceea.'}
          </p>
        )}
      </div>

      {slots.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-slot`} className="text-[13px] font-medium text-muted">
            Scena și ora la care ai filmat
          </label>
          <div className="relative">
            <select id={`${id}-slot`} disabled={disabled} value={match?.slot.id ?? ''} onChange={(e) => onPick(e.target.value)}
              className={cn(controlClasses, 'appearance-none pr-10')}>
              <option value="">Fără moment</option>
              {groups.map((group) => (
                <optgroup key={group.title + group.slots[0].id} label={group.title}>
                  {group.slots.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.stage} · {dayLabel(s)}, {s.hour} · {s.artist}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <ChevronDown aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted" />
          </div>
          <p className="text-xs text-muted">Program de demo: artiștii, scenele și orele sunt cele din aplicație, puse pentru demonstrație.</p>
        </div>
      )}

      {/* locul pentru unghiul oficial: gol și oprit în demo */}
      <div className="rounded-2xl border border-dashed border-line-strong p-5">
        <div className="flex items-start gap-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-subtle text-muted" aria-hidden="true">
            <Radio className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <h3 id={`${id}-live`} className="text-lg text-ink">Cadre din live-ul oficial</h3>
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-muted">
                <span role="switch" aria-checked="false" aria-disabled="true" aria-labelledby={`${id}-live`}
                  className="relative inline-block h-6 w-11 rounded-full bg-line-strong opacity-60">
                  <span className="absolute top-1 left-1 size-4 rounded-full bg-muted" />
                </span>
                Neconectat
              </span>
            </div>
            <p className="mt-2 text-sm text-muted">
              Organizatorul poate conecta aici live-ul lui oficial. Atunci editul ar primi și unghiul oficial al aceluiași moment, lângă al tău.
              În acest demo live-ul nu e conectat, așa că editul e făcut doar din ce ai filmat tu.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
