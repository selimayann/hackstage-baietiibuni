// Owner: Denis. Task: docs/team/denis.md (4). Pagina „Despre proiect”: ce am construit și de ce.
import { BadgeCheck, Bot, Gauge, Heart, HeartHandshake, Mic2, QrCode, ShoppingCart, Timer } from 'lucide-react'
import type { ReactNode } from 'react'
import { BRAND } from '../../brand'
import { Badge, Button, Card } from '../../components/ui'

// Creditele fotografiilor vin direct din fișierul lui Robert (sursa unică): o poză nouă în CREDITS.md apare singură aici.
// Licențele CC BY / CC BY-SA cer ca autorul să fie menționat acolo unde e folosită imaginea, deci și pe site, nu doar în repo.
// Al doilea fișier ține fotografiile artiștilor din Comunitate; cele de pe cardurile de eveniment sunt în primul.
import artistCreditsMd from '../../components/community/artists/CREDITS.md?raw'
import creditsMd from '../../components/discovery/media/CREDITS.md?raw'

const RECON_URL = 'https://github.com/selimayann/hackstage-baietiibuni/blob/main/docs/RECON.md'

type Link = { text: string; href?: string }
type PhotoCredit = { file: string; author: string; license: Link; source: Link; subject?: string }

/** „[text](url)” → {text, href}; text simplu → {text}. */
function mdLink(cell: string): Link {
  const m = cell.match(/^\[(.+)\]\((\S+)\)$/)
  return m ? { text: m[1], href: m[2] } : { text: cell }
}

/** Rândurile tabelelor din CREDITS.md: | `fișier` | Autor | [Licență](url) | [Titlu](url) |, apoi, la fotografiile artiștilor, | cine e în fotografie | */
function parseCredits(md: string): PhotoCredit[] {
  return md
    .split('\n')
    .filter((l) => /^\|\s*`/.test(l))
    .map((l) => l.split('|').slice(1, -1).map((c) => c.trim()))
    .filter((c) => c.length >= 4)
    .map(([file, author, license, source, subject]) => ({
      file: file.replace(/`/g, ''),
      author,
      license: mdLink(license),
      source: mdLink(source),
      subject: subject || undefined,
    }))
}

const PHOTO_CREDITS = [...parseCredits(creditsMd), ...parseCredits(artistCreditsMd)]

const PRINCIPLES: { icon: ReactNode; title: string; text: string; criteria: string }[] = [
  {
    icon: <BadgeCheck className="size-6" />,
    title: 'Prețul total, de la început',
    text: 'Comisioanele apar defalcate chiar când alegi biletul, nu abia în coș. Prețul afișat e prețul plătit.',
    criteria: 'impact · aplicabilitate',
  },
  {
    icon: <Timer className="size-6" />,
    title: 'Cronometru corect',
    text: 'Rezervarea din coș pornește doar când ai produse în el și se poate prelungi o dată.',
    criteria: 'funcționalitate',
  },
  {
    icon: <Bot className="size-6" />,
    title: 'Asistent AI',
    text: 'Răspunde din regulament și FAQ și îți face un plan de vacanță: zile, evenimente, camping, buget. Planul ajunge direct în coș.',
    criteria: 'originalitate · impact',
  },
  {
    icon: <ShoppingCart className="size-6" />,
    title: 'Un singur coș pentru tot',
    text: 'Bilet, masă, camping și padel în aceeași comandă, cu verificarea conflictelor de program.',
    criteria: 'funcționalitate',
  },
  {
    icon: <QrCode className="size-6" />,
    title: 'Bilet digital',
    text: 'După plată: QR, personalizare pe nume, check-in și partajare în grup, ca într-un wallet.',
    criteria: 'funcționalitate · prezentare',
  },
  {
    icon: <Gauge className="size-6" />,
    title: 'Ușoară și accesibilă',
    text: 'Fără niciun tracker, font găzduit de noi, puțin JavaScript. Construită pe WCAG 2.2 AA: contrast, focus vizibil, tastatură.',
    criteria: 'impact · prezentare',
  },
]

const TEAM = [
  { name: 'Ayan', role: 'Backend: catalog, coș, prețuri, checkout, bilete' },
  { name: 'Robert', role: 'Descoperire: acasă, evenimente, calendar, artiști' },
  { name: 'Alex', role: 'Coș, checkout și portofelul de bilete' },
  { name: 'Petru', role: 'Asistentul AI' },
  { name: 'Onete', role: 'Hartă, locații, FAQ, cazare și rezervări' },
  { name: 'Denis', role: 'Design system, layout, accesibilitate, pitch' },
]

const ROLES = [
  { icon: Heart, title: 'Fanul', text: 'Află primul de piesele noi, se abonează la artiști, strânge puncte și prinde bilete la presale înaintea boților.' },
  { icon: HeartHandshake, title: 'Părintele', text: 'Contul copilului e legat de al lui. Primește o notificare când copilul intră sau iese din festival.' },
  { icon: Mic2, title: 'Artistul', text: 'Își vede comunitatea pe țări și orașe, le scrie fanilor în limba lor și primește recomandări de la AI.' },
  { icon: Gauge, title: 'Organizatorul', text: 'Are un tablou live al mulțimii și e avertizat din timp când o zonă devine aglomerată.' },
]

export default function About() {
  return (
    <div>
      <section className="bg-waves text-white">
        <div className="mx-auto max-w-[1680px] px-[var(--m)] py-16 sm:py-20">
          <Badge tone="accent">HACKSTAGE 2026</Badge>
          <h1 className="mt-4 max-w-3xl text-4xl font-extrabold sm:text-5xl">Despre {BRAND.name}</h1>
          <p className="mt-4 max-w-2xl text-lg text-muted">
            {BRAND.tagline}. Fanii, artiștii, părinții și organizatorii, în aceeași aplicație: de la sneak peek-ul unei piese
            noi până la poarta festivalului. Aici are loc {BRAND.festival}. Construită în 24 de ore.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-[1680px] px-[var(--m)] py-12" aria-labelledby="roluri">
        <h2 id="roluri" className="text-2xl font-bold">
          Patru roluri, o singură aplicație
        </h2>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {ROLES.map((r) => (
            <Card as="li" key={r.title}>
              <r.icon aria-hidden="true" className="size-6 text-primary" />
              <h3 className="mt-3 text-lg">{r.title}</h3>
              <p className="mt-1 text-sm text-muted">{r.text}</p>
            </Card>
          ))}
        </ul>
      </section>

      <section className="mx-auto max-w-[1680px] px-[var(--m)] py-12" aria-labelledby="de-ce">
        <h2 id="de-ce" className="text-2xl font-bold">
          De ce
        </h2>
        <p className="mt-3 max-w-3xl text-muted">
          Am pornit de la o analiză pasivă a unei aplicații reale de festival, făcută ca vizitator: ce request-uri face browserul, cum
          circulă datele, unde apar costurile. Am găsit comisioane care apar abia în coș, un cronometru care pornește cu coșul gol, zeci de
          fișiere JavaScript și opt servicii de tracking. Noi am reconstruit experiența de la zero, cu șase principii.
        </p>
        <div className="mt-4">
          <a href={RECON_URL} className="link inline-flex min-h-11 items-center">
            Citește analiza completă (RECON)
          </a>
        </div>

        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {PRINCIPLES.map((p) => (
            <Card as="li" key={p.title} className="flex flex-col gap-3">
              <div aria-hidden="true" className="flex size-11 items-center justify-center rounded-full bg-subtle text-primary">
                {p.icon}
              </div>
              <h3 className="text-lg font-semibold">{p.title}</h3>
              <p className="text-sm text-muted">{p.text}</p>
              <p className="mt-auto text-xs font-semibold text-primary ">{p.criteria}</p>
            </Card>
          ))}
        </ul>
      </section>

      <section className="mx-auto max-w-[1680px] px-[var(--m)] py-12" aria-labelledby="echipa">
        <h2 id="echipa" className="text-2xl font-bold">
          Echipa
        </h2>
        <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {TEAM.map((m) => (
            <li key={m.name} className="rounded-[var(--radius-card)] border border-line p-4">
              <p className="font-semibold">{m.name}</p>
              <p className="text-sm text-muted">{m.role}</p>
            </li>
          ))}
        </ul>
      </section>

      {PHOTO_CREDITS.length > 0 && (
        <section id="credite-foto" className="container-page scroll-mt-20 py-section" aria-labelledby="credite-foto-titlu">
          <h2 id="credite-foto-titlu" className="text-2xl font-bold">
            Credite foto
          </h2>
          <p className="mt-3 max-w-3xl text-muted">
            Fotografiile sunt de pe Wikimedia Commons, cu licențe libere. Le-am redimensionat, decupat și convertit. Cele de atmosferă nu
            arată artiști sau locații {BRAND.name}. Cele cu artiști sunt fotografii de arhivă, de la alte concerte și evenimente, nu de la
            cele din {BRAND.name}.
          </p>
          <ul className="mt-6 grid gap-3 text-sm sm:grid-cols-2">
            {PHOTO_CREDITS.map((c) => (
              <li key={c.file} className="rounded-2xl p-4">
                <p className="font-semibold text-ink">
                  {c.source.href ? (
                    <a href={c.source.href} className="link break-words" rel="noopener noreferrer">
                      {c.source.text}
                    </a>
                  ) : (
                    c.source.text
                  )}
                </p>
                {c.subject && <p className="mt-1 text-muted">În fotografie: {c.subject}</p>}
                <p className="mt-1 text-muted">
                  Autor: {c.author} · Licență:{' '}
                  {c.license.href ? (
                    <a href={c.license.href} className="link" rel="noopener noreferrer license">
                      {c.license.text}
                    </a>
                  ) : (
                    c.license.text
                  )}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mx-auto max-w-[1680px] px-[var(--m)] py-12" aria-labelledby="reguli">
        <Card className="bg-subtle">
          <h2 id="reguli" className="text-xl font-bold">
            Ce e real și ce nu
          </h2>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted">
            <li>Numele NIBIRU, locurile și artiștii apar cu acordul organizatorilor, doar pentru demo. Sponsorii și reclamele sunt fictive.</li>
            <li>Banii sunt simulați peste tot: bilete, portofel, abonamente, revânzare. Nu introduceți date de card reale.</li>
            <li>Datele live (aglomerația, alertele) sunt simulate: nu avem senzori. Notificările sunt doar în aplicație, fără SMS sau email.</li>
            <li>
              Conturile de sub 18 ani nu văd reclame la alcool, pariuri sau tutun și nu pot cumpăra alcool din portofel. Părintele vede
              doar intrarea și ieșirea pe la poartă, nu locația copilului.
            </li>
            <li>Nu există niciun tracker, cookie de marketing sau serviciu de analytics.</li>
            <li>Codul și conținutul sunt scrise de echipă, cu ajutorul AI, documentat în AI_USAGE.md.</li>
          </ul>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button variant="accent" to="/evenimente">
              Vezi evenimentele
            </Button>
            <Button variant="secondary" to="/">
              Înapoi acasă
            </Button>
          </div>
        </Card>
      </section>
    </div>
  )
}
