// Owner: Denis. Task: docs/team/denis.md, „WAVEZ 2” (4). Ecranul scurt dinaintea întrebării sistemului.
//
// De ce: dacă omul spune „Nu” la fereastra browserului, nu mai putem întreba a doua oară. Îi spunem întâi, pe limba lui,
// de ce ne trebuie locația, Bluetooth-ul sau microfonul, iar fereastra sistemului apare doar dacă apasă „Permite”.
//
// Pentru colegi, înainte de orice cerere de permisiune:
//   import { primePermission } from '../../components/ui/permissions'
//   if (await primePermission('location')) navigator.geolocation.watchPosition(...)
// Întoarce true dacă permisiunea e dată (acum sau de dinainte), false dacă omul a sărit-o ori a refuzat.
// <PermissionHost /> e montat o singură dată, în Layout.
import { useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { Bluetooth, MapPin, Mic, type LucideIcon } from 'lucide-react'
import Button from './Button'
import Dialog from './Dialog'

export type PermissionKind = 'location' | 'bluetooth' | 'microphone'
type Answer = 'granted' | 'skipped' | 'denied'

export const PERMISSION_COPY: Record<PermissionKind, { icon: LucideIcon; title: string; why: string; promise: string }> = {
  location: {
    icon: MapPin,
    title: 'Locația',
    why: 'Ca prietenii și familia să te găsească pe harta festivalului, și tu pe ei.',
    promise: 'Pornește doar când vrei tu. Păstrăm doar ultimul loc și îl ascundem după 24 de ore.',
  },
  bluetooth: {
    icon: Bluetooth,
    title: 'Bluetooth',
    why: 'Când nu ai semnal, telefonul tău și al prietenilor se pot găsi și așa.',
    promise: 'Telefonul emite un cod anonim, schimbat zilnic. Cine îl aude nu află al cui e.',
  },
  microphone: {
    icon: Mic,
    title: 'Microfonul',
    why: 'Ca să vorbești cu Helios, asistentul, în loc să scrii.',
    promise: 'Helios ascultă doar cât timp vorbești cu el. Poți scrie oricând în loc să vorbești.',
  },
}

const STORE_KEY = 'wavez:permisiuni'

function readAnswers(): Partial<Record<PermissionKind, Answer>> {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) ?? '{}')
  } catch {
    return {}
  }
}
export function permissionAnswer(kind: PermissionKind): Answer | undefined {
  return readAnswers()[kind]
}
function saveAnswer(kind: PermissionKind, a: Answer) {
  localStorage.setItem(STORE_KEY, JSON.stringify({ ...readAnswers(), [kind]: a }))
}

/** Fereastra sistemului. Bluetooth-ul îl cere aplicația de Android; în browser nu e nimic de cerut. */
async function askSystem(kind: PermissionKind): Promise<boolean> {
  try {
    if (kind === 'location') {
      if (!('geolocation' in navigator)) return false
      return await new Promise<boolean>((resolve) =>
        navigator.geolocation.getCurrentPosition(
          () => resolve(true),
          () => resolve(false),
          { timeout: 15000, maximumAge: 60000 },
        ),
      )
    }
    if (kind === 'microphone') {
      if (!navigator.mediaDevices?.getUserMedia) return false
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      stream.getTracks().forEach((t) => t.stop())
      return true
    }
    return true
  } catch {
    return false
  }
}

/** Permisiunea e deja dată în browser? Atunci nu mai arătăm nimic. */
async function alreadyGranted(kind: PermissionKind): Promise<boolean> {
  if (kind === 'bluetooth') return permissionAnswer('bluetooth') === 'granted'
  try {
    const name = kind === 'location' ? 'geolocation' : 'microphone'
    const s = await navigator.permissions?.query({ name: name as PermissionName })
    return s?.state === 'granted'
  } catch {
    return false
  }
}

// Coada de cereri: una singură pe ecran odată.
interface Pending {
  kinds: PermissionKind[]
  step: number
  resolve: (granted: Partial<Record<PermissionKind, boolean>>) => void
  results: Partial<Record<PermissionKind, boolean>>
  busy: boolean
}
let current: Pending | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

function show(kinds: PermissionKind[]): Promise<Partial<Record<PermissionKind, boolean>>> {
  return new Promise((resolve) => {
    current = { kinds, step: 0, resolve, results: {}, busy: false }
    emit()
  })
}

/** Explică, apoi cere. Vezi exemplul de sus. */
export async function primePermission(kind: PermissionKind): Promise<boolean> {
  if (await alreadyGranted(kind)) return true
  const r = await show([kind])
  return !!r[kind]
}

/** Telefon sau tabletă (ecran tactil ca intrare principală): acolo arătăm primul pas. */
export const isTouchDevice = () => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches

/** Primul pas pe telefon: toate trei, pe rând. Apelat o singură dată pe dispozitiv (Layout, apoi după bun venit). */
export function primeAll(kinds: PermissionKind[] = ['location', 'bluetooth', 'microphone']) {
  const todo = kinds.filter((k) => !permissionAnswer(k))
  if (todo.length && !current) void show(todo)
}

function next(granted: boolean, answer: Answer) {
  if (!current) return
  const kind = current.kinds[current.step]
  saveAnswer(kind, answer)
  current = { ...current, busy: false, results: { ...current.results, [kind]: granted } }
  if (current.step + 1 < current.kinds.length) {
    current = { ...current, step: current.step + 1 }
  } else {
    const done = current
    current = null
    done.resolve(done.results)
  }
  emit()
}

async function allow() {
  if (!current || current.busy) return
  const flow = current
  const kind = flow.kinds[flow.step]
  current = { ...flow, busy: true }
  emit()
  const ok = await askSystem(kind)
  // între timp omul a sărit pasul (Esc) sau a ieșit: răspunsul nu se pune pe alt pas
  if (!current || current.resolve !== flow.resolve || current.step !== flow.step) return
  next(ok, ok ? 'granted' : 'denied')
}

/** „Ce facem cu datele tale”: pasul de acum e sărit, iar restul nu mai apar peste pagina de confidențialitate. */
function leave() {
  if (!current) return
  const done = current
  const kind = done.kinds[done.step]
  saveAnswer(kind, 'skipped')
  current = null
  done.resolve({ ...done.results, [kind]: false })
  emit()
}

export function PermissionHost() {
  const p = useSyncExternalStore(subscribe, () => current)
  if (!p) return null
  const kind = p.kinds[p.step]
  const c = PERMISSION_COPY[kind]
  const many = p.kinds.length > 1
  return (
    <Dialog
      open
      onClose={() => !p.busy && next(false, 'skipped')}
      size="sm"
      title={c.title}
      description={many ? `Pasul ${p.step + 1} din ${p.kinds.length}` : undefined}
      footer={
        <>
          <Button variant="ghost" onClick={() => next(false, 'skipped')} disabled={p.busy}>
            Mai târziu
          </Button>
          <Button onClick={allow} loading={p.busy}>
            Permite
          </Button>
        </>
      }
    >
      <div className="flex flex-col items-center gap-4 text-center">
        <span aria-hidden="true" className="flex size-16 items-center justify-center rounded-full bg-primary/15 text-primary">
          <c.icon className="size-8" />
        </span>
        <p className="text-lg font-semibold text-ink">{c.why}</p>
        <p className="text-sm text-muted">{c.promise}</p>
        {kind === 'bluetooth' && (
          <p className="text-xs text-muted">În browser nu e nimic de aprobat; în aplicația de Android, telefonul îți va cere voie.</p>
        )}
        <Link to="/confidentialitate" onClick={leave} className="link text-sm">
          Ce facem cu datele tale
        </Link>
      </div>
    </Dialog>
  )
}
