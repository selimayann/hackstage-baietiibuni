// Owner: Denis. Task: docs/team/denis.md (4). Pagina 404, prietenoasă.
import { Link, useLocation } from 'react-router-dom'
import { Button } from '../../components/ui'

const SUGGESTIONS = [
  { to: '/evenimente', label: 'Evenimente' },
  { to: '/calendar', label: 'Calendar' },
  { to: '/harta', label: 'Harta stațiunii' },
  { to: '/intrebari-frecvente', label: 'Întrebări frecvente' },
  { to: '/biletele-mele', label: 'Biletele mele' },
]

export default function NotFound() {
  const { pathname } = useLocation()
  return (
    <section className="mx-auto flex max-w-2xl flex-col items-center px-4 py-20 text-center">
      <svg aria-hidden="true" viewBox="0 0 200 80" className="w-56 text-primary">
        <path d="M0 50c17 0 17-14 33-14s17 14 34 14 16-14 33-14 17 14 33 14 17-14 34-14 16 14 33 14" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" />
        <path d="M0 68c17 0 17-14 33-14s17 14 34 14 16-14 33-14 17 14 33 14 17-14 34-14 16 14 33 14" fill="none" stroke="var(--color-accent)" strokeWidth="6" strokeLinecap="round" opacity=".7" />
      </svg>
      <p className="mt-6 text-sm font-semibold tracking-widest text-primary uppercase">Eroare 404</p>
      <h1 className="mt-2 text-3xl font-extrabold sm:text-4xl">Valul a luat pagina asta</h1>
      <p className="mt-3 text-muted">
        Nu găsim <code className="rounded bg-subtle px-1.5 py-0.5 text-sm break-all text-ink">{pathname}</code>. Poate a fost mutată, sau
        linkul are o greșeală.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Button to="/">Înapoi acasă</Button>
        <Button variant="accent" to="/evenimente">
          Cumpără bilet
        </Button>
      </div>
      <nav aria-label="Pagini utile" className="mt-10">
        <h2 className="text-sm font-semibold text-muted">Sau încearcă:</h2>
        <ul className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1">
          {SUGGESTIONS.map((s) => (
            <li key={s.to}>
              <Link to={s.to} className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4 hover:no-underline">
                {s.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </section>
  )
}
