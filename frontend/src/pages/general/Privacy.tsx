// Owner: Denis. Task: docs/team/denis.md, „WAVEZ 2” (2). Ce se întâmplă cu locația, pe înțelesul omului.
// Regulile vin din docs/WAVEZ2.md („Reguli”). Dacă se schimbă acolo, se schimbă și aici.
import { Bluetooth, Clock, EyeOff, HeartHandshake, MapPin, Mic, Power, ShieldCheck, Users } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { BRAND } from '../../brand'
import { Badge, Button, Card } from '../../components/ui'

const PROMISES: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: Power,
    title: 'E oprită până o pornești tu',
    text: 'Contul nou nu împarte locul cu nimeni. O pornești din „Prietenii”, când vrei, și o oprești la fel de simplu.',
  },
  {
    icon: MapPin,
    title: 'Păstrăm doar ultimul loc',
    text: 'Nu ținem un istoric al drumurilor tale. Fiecare loc nou îl înlocuiește pe cel de dinainte.',
  },
  {
    icon: Clock,
    title: 'După 24 de ore, dispare',
    text: 'Dacă nu mai trimiți un loc nou, cel vechi se ascunde după o zi. Nimeni nu mai vede unde ai fost ieri.',
  },
  {
    icon: Users,
    title: 'Te văd doar oamenii tăi',
    text: 'Locul tău îl văd doar prietenii din grupurile în care ai intrat cu un cod și familia legată de contul tău.',
  },
  {
    icon: EyeOff,
    title: 'Organizatorul nu vede pe nimeni',
    text: 'Organizatorul vede doar cât de pline sunt zonele, adică cifre. Nu vede nume și nu vede unde e un anumit om.',
  },
  {
    icon: Bluetooth,
    title: 'Codul Bluetooth e anonim',
    text: 'Fără semnal, telefonul emite un cod care se schimbă în fiecare zi. Cine îl aude nu află al cui e: doar serverul îl poate lega de prietenii tăi.',
  },
]

export default function Privacy() {
  return (
    <div>
      <section className="bg-waves text-white">
        <div className="mx-auto max-w-[1680px] px-[var(--m)] py-16 sm:py-20">
          <Badge tone="accent">Confidențialitate</Badge>
          <h1 className="mt-4 max-w-3xl text-4xl font-extrabold sm:text-5xl">Locul tău e al tău</h1>
          <p className="mt-4 max-w-2xl text-lg text-muted">
            {BRAND.name} te ajută să-ți găsești oamenii la festival, chiar și fără semnal. Pentru asta are nevoie de locul tău. Aici scrie,
            pe scurt, ce facem cu el și ce nu facem niciodată.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-[1680px] px-[var(--m)] py-12" aria-labelledby="promisiuni">
        <h2 id="promisiuni" className="text-2xl font-bold">
          Șase promisiuni
        </h2>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {PROMISES.map((p) => (
            <Card as="li" key={p.title}>
              <p.icon aria-hidden="true" className="size-6 text-primary" />
              <h3 className="mt-3 text-lg">{p.title}</h3>
              <p className="mt-1 text-sm text-muted">{p.text}</p>
            </Card>
          ))}
        </ul>
      </section>

      <section className="mx-auto max-w-[1680px] px-[var(--m)] py-12" aria-labelledby="minori">
        <div className="grid gap-6 lg:grid-cols-2">
          <Card padding="lg">
            <HeartHandshake aria-hidden="true" className="size-6 text-primary" />
            <h2 id="minori" className="mt-3 text-2xl font-bold">
              Copiii sub 18 ani
            </h2>
            <ul className="mt-4 flex list-disc flex-col gap-2 pl-5 text-muted">
              <li>
                <strong className="text-ink">Părintele vede locul copilului doar dacă și copilul a pornit împărțirea.</strong> Altfel, vede
                doar intrarea și ieșirea pe la poarta festivalului.
              </li>
              <li>Copilul vede oricând, pe pagina lui, cine îi poate vedea locul.</li>
              <li>Părintele e anunțat când copilul oprește împărțirea sau intră într-un grup nou.</li>
              <li>Legătura dintre cele două conturi se face doar cu acordul amândurora și o poate rupe oricare dintre ei.</li>
            </ul>
          </Card>
          <Card padding="lg">
            <Mic aria-hidden="true" className="size-6 text-primary" />
            <h2 className="mt-3 text-2xl font-bold">Microfonul și Aphelios</h2>
            <p className="mt-4 text-muted">
              Aphelios, asistentul cu voce, ascultă doar după ce i-ai dat voie și doar cât timp vorbești cu el. Microfonul se poate opri
              oricând, iar Aphelios îți răspunde și în scris.
            </p>
            <h3 className="mt-6 text-lg">Reducerile</h3>
            <p className="mt-1 text-muted">
              Aphelios poate cere o reducere pentru tine, dar decide serverul, în limitele puse de organizator: cel mult una pe cont.
            </p>
          </Card>
        </div>
      </section>

      <section className="mx-auto max-w-[1680px] px-[var(--m)] pb-16" aria-labelledby="simulat">
        <Card padding="lg" className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
          <ShieldCheck aria-hidden="true" className="size-8 shrink-0 text-success" />
          <div className="flex-1">
            <h2 id="simulat" className="text-lg font-bold">
              Ce e simulat în demo
            </h2>
            <p className="mt-1 text-sm text-muted">
              Banii, aglomerația din zone și reducerile sunt simulate. Nu vindem și nu dăm nimănui datele tale, iar aplicația nu are
              trackere de reclamă.
            </p>
          </div>
          <Button to="/prieteni" variant="secondary">
            Setează cine te vede
          </Button>
        </Card>
      </section>
    </div>
  )
}
