// Owner: Denis. Task: docs/team/denis.md (4). Pagina „Despre proiect”: ce am construit și de ce.
import { BadgeCheck, Bot, Gauge, QrCode, ShoppingCart, Timer } from 'lucide-react'
import type { ReactNode } from 'react'
import { BRAND } from '../../brand'
import { Badge, Button, Card } from '../../components/ui'

// Creditele fotografiilor vin direct din fișierul lui Robert (sursa unică): o poză nouă în CREDITS.md apare singură aici.
// Licențele CC BY / CC BY-SA cer ca autorul să fie menționat acolo unde e folosită imaginea, deci și pe site, nu doar în repo.
import creditsMd from '../../components/discovery/media/CREDITS.md?raw'

const RECON_URL = 'https://github.com/selimayann/hackstage-baietiibuni/blob/main/docs/RECON.md'

type Link = { text: string; href?: string }
type PhotoCredit = { file: string; author: string; license: Link; source: Link }

/** „[text](url)” → {text, href}; text simplu → {text}. */
function mdLink(cell: string): Link {
  const m = cell.match(/^\[(.+)\]\((\S+)\)$/)
  return m ? { text: m[1], href: m[2] } : { text: cell }
}

/** Rândurile tabelului din CREDITS.md: | `fișier` | Autor | [Licență](url) | [Titlu](url) | */
function parseCredits(md: string): PhotoCredit[] {
  return md
    .split('\n')
    .filter((l) => /^\|\s*`/.test(l))
    .map((l) => l.split('|').slice(1, -1).map((c) => c.trim()))
    .filter((c) => c.length >= 4)
    .map(([file, author, license, source]) => ({
      file: file.replace(/`/g, ''),
      author,
      license: mdLink(license),
      source: mdLink(source),
    }))
}

const PHOTO_CREDITS = parseCredits(creditsMd)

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

export default function About() {
  return (
    <div>
      <section className="bg-waves text-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:py-20">
          <Badge tone="accent">HACKSTAGE 2026</Badge>
          <h1 className="mt-4 max-w-3xl text-4xl font-extrabold sm:text-5xl">Despre {BRAND.name}</h1>
          <p className="mt-4 max-w-2xl text-lg text-muted">
            Versiunea noastră a unei aplicații de stațiune și festival pe litoral: bilete, calendar, hartă, un singur coș,
            checkout simulat și un asistent AI. Construită în 24 de ore.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12" aria-labelledby="de-ce">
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
              <p className="mt-auto text-xs font-semibold tracking-wide text-primary uppercase">{p.criteria}</p>
            </Card>
          ))}
        </ul>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12" aria-labelledby="echipa">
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
        <section id="credite-foto" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-12" aria-labelledby="credite-foto-titlu">
          <h2 id="credite-foto-titlu" className="text-2xl font-bold">
            Credite foto
          </h2>
          <p className="mt-3 max-w-3xl text-muted">
            Fotografiile de atmosferă sunt de pe Wikimedia Commons, cu licențe libere. Le-am redimensionat și convertit; niciuna nu arată
            artiști sau locații {BRAND.name}.
          </p>
          <ul className="mt-6 grid gap-3 text-sm sm:grid-cols-2">
            {PHOTO_CREDITS.map((c) => (
              <li key={c.file} className="rounded-2xl p-4 ring-1 ring-line ring-inset">
                <p className="font-semibold text-ink">
                  {c.source.href ? (
                    <a href={c.source.href} className="link break-words" rel="noopener noreferrer">
                      {c.source.text}
                    </a>
                  ) : (
                    c.source.text
                  )}
                </p>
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

      <section className="mx-auto max-w-7xl px-4 py-12" aria-labelledby="reguli">
        <Card className="bg-subtle">
          <h2 id="reguli" className="text-xl font-bold">
            Ce e real și ce nu
          </h2>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted">
            <li>{BRAND.name}, artiștii și locațiile sunt fictive. Nu folosim nume, imagini sau texte ale vreunei mărci reale.</li>
            <li>Plățile sunt doar simulate. Nu introduceți date de card reale.</li>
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
