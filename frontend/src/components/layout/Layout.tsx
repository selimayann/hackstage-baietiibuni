// Owner: Denis. Task: docs/team/denis.md
// Header, footer și locul unde e montat asistentul (componenta e a lui Petru).
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { Menu, Moon, ShoppingBag, Sun, X } from 'lucide-react'
import { BRAND, applyTheme, resolvedTheme } from '../../brand'
import { useCart } from '../../state/CartContext'
import { Button, cn } from '../ui'
import AssistantWidget from '../assistant/AssistantWidget'

const NAV = [
  { to: '/evenimente', label: 'Evenimente' },
  { to: '/calendar', label: 'Calendar' },
  { to: '/harta', label: 'Hartă' },
  { to: '/cazare', label: 'Cazare' },
  { to: '/intrebari-frecvente', label: 'FAQ' },
]

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    'flex min-h-11 items-center rounded-full px-3 text-sm font-medium transition-colors',
    isActive ? 'bg-subtle text-primary' : 'text-ink hover:bg-subtle',
  )

function ThemeToggle() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => resolvedTheme())
  const next = theme === 'dark' ? 'light' : 'dark'
  return (
    <button
      type="button"
      onClick={() => {
        applyTheme(next)
        setTheme(next)
      }}
      aria-label={next === 'dark' ? 'Activează tema întunecată' : 'Activează tema luminoasă'}
      className="flex size-11 items-center justify-center rounded-full text-ink hover:bg-subtle"
    >
      {theme === 'dark' ? <Sun aria-hidden="true" className="size-5" /> : <Moon aria-hidden="true" className="size-5" />}
    </button>
  )
}

function CartLink() {
  const { itemCount } = useCart()
  return (
    <Link
      to="/cos"
      aria-label={itemCount > 0 ? `Coș, ${itemCount} ${itemCount === 1 ? 'produs' : 'produse'}` : 'Coș, gol'}
      className="relative flex size-11 items-center justify-center rounded-full text-ink hover:bg-subtle"
    >
      <ShoppingBag aria-hidden="true" className="size-5" />
      {itemCount > 0 && (
        <span
          aria-hidden="true"
          className="absolute top-0.5 right-0.5 flex min-w-5 items-center justify-center rounded-full bg-accent px-1 text-xs font-bold text-on-accent tabular-nums"
        >
          {itemCount > 99 ? '99+' : itemCount}
        </span>
      )}
    </Link>
  )
}

function Logo() {
  return (
    <Link to="/" className="flex min-h-11 items-center gap-2 rounded-lg" aria-label={`${BRAND.name}, acasă`}>
      <img src={BRAND.logo} alt="" width={36} height={36} className="size-9" />
      <span className="font-[family-name:var(--font-display)] text-xl font-extrabold tracking-tight">{BRAND.name}</span>
    </Link>
  )
}

export default function Layout() {
  const location = useLocation()
  // Meniul e deschis doar pentru pagina pe care a fost deschis: la navigare se închide singur.
  const [menuOpenFor, setMenuOpenFor] = useState<string | null>(null)
  const menuOpen = menuOpenFor === location.pathname
  const setMenuOpen = (open: boolean) => setMenuOpenFor(open ? location.pathname : null)
  const mainRef = useRef<HTMLElement>(null)
  const firstRender = useRef(true)

  // La schimbarea paginii: urcăm sus și mutăm focusul pe conținut
  // (cititoarele de ecran află că s-a schimbat pagina).
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    window.scrollTo(0, 0)
    mainRef.current?.focus({ preventScroll: true })
  }, [location.pathname])

  // Esc închide meniul de mobil.
  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpenFor(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])

  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-ink">
      {/* React 19 mută <meta> în <head>. */}
      <meta name="description" content={`${BRAND.name}: ${BRAND.tagline.toLowerCase()}. Bilete cu prețul final de la început, calendar, hartă, cazare și asistent AI.`} />
      <meta name="theme-color" content="#0a6873" />
      <a
        href="#continut"
        className="sr-only-focusable fixed top-2 left-2 z-50 rounded-full bg-primary px-4 py-3 font-semibold text-on-primary"
      >
        Sari la conținut
      </a>

      <header className="sticky top-0 z-40 border-b border-line bg-canvas/90 backdrop-blur supports-[backdrop-filter]:bg-canvas/75">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-2">
          <Logo />

          <nav aria-label="Navigare principală" className="hidden lg:block">
            <ul className="flex items-center gap-1">
              {NAV.map((n) => (
                <li key={n.to}>
                  <NavLink to={n.to} className={navLinkClass}>
                    {n.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>

          <div className="flex items-center gap-1">
            <ThemeToggle />
            <CartLink />
            <Button variant="accent" to="/evenimente" className="ml-1 hidden sm:inline-flex">
              Cumpără bilet
            </Button>
            <button
              type="button"
              onClick={() => setMenuOpen(!menuOpen)}
              aria-expanded={menuOpen}
              aria-controls="meniu-mobil"
              aria-label={menuOpen ? 'Închide meniul' : 'Deschide meniul'}
              className="flex size-11 items-center justify-center rounded-full text-ink hover:bg-subtle lg:hidden"
            >
              {menuOpen ? <X aria-hidden="true" className="size-6" /> : <Menu aria-hidden="true" className="size-6" />}
            </button>
          </div>
        </div>

        <nav id="meniu-mobil" aria-label="Navigare principală" hidden={!menuOpen} className="border-t border-line lg:hidden">
          <ul className="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-3">
            {NAV.map((n) => (
              <li key={n.to}>
                <NavLink to={n.to} className={navLinkClass}>
                  {n.label}
                </NavLink>
              </li>
            ))}
            <li>
              <NavLink to="/biletele-mele" className={navLinkClass}>
                Biletele mele
              </NavLink>
            </li>
            <li className="pt-2 sm:hidden">
              <Button variant="accent" to="/evenimente" fullWidth>
                Cumpără bilet
              </Button>
            </li>
          </ul>
        </nav>
      </header>

      {/* min-h-dvh: footer-ul stă sub ecran cât se încarcă datele, deci nu sare (CLS). */}
      <main id="continut" ref={mainRef} tabIndex={-1} className="min-h-dvh flex-1 outline-none">
        <Outlet />
      </main>

      <footer className="mt-16 border-t border-line bg-subtle">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-3">
          <div className="flex flex-col gap-2">
            <Logo />
            <p className="text-sm text-muted">{BRAND.tagline}. Ediția {BRAND.edition}.</p>
          </div>
          <nav aria-label="Linkuri utile">
            <h2 className="mb-2 text-sm font-semibold">Info</h2>
            <ul className="flex flex-col text-sm">
              <li><Link to="/biletele-mele" className="inline-flex min-h-9 items-center text-muted hover:text-ink">Biletele mele</Link></li>
              <li><Link to="/intrebari-frecvente" className="inline-flex min-h-9 items-center text-muted hover:text-ink">Întrebări frecvente</Link></li>
              <li><Link to="/harta" className="inline-flex min-h-9 items-center text-muted hover:text-ink">Harta stațiunii</Link></li>
              <li><Link to="/cazare" className="inline-flex min-h-9 items-center text-muted hover:text-ink">Cazare și camping</Link></li>
              <li><Link to="/despre" className="inline-flex min-h-9 items-center text-muted hover:text-ink">Despre proiect</Link></li>
            </ul>
          </nav>
          <div className="text-sm text-muted">
            <h2 className="mb-2 text-sm font-semibold text-ink">Despre</h2>
            <p>
              Proiect de hackathon (HACKSTAGE 2026). Brand, artiști și locații fictive. Plățile sunt simulate. Fără trackere.
            </p>
          </div>
        </div>
      </footer>

      <AssistantWidget />
    </div>
  )
}
