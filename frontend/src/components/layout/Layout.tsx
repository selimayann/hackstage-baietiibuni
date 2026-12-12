// Owner: Denis. Task: docs/team/denis.md
// Header, footer și locul unde e montat asistentul (componenta e a lui Petru).
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { Search, ShoppingBag, UserRound } from 'lucide-react'
import { BRAND } from '../../brand'
import { useAuth } from '../../state/AuthContext'
import { useCart } from '../../state/CartContext'
import { Button, cn } from '../ui'
import AssistantWidget from '../assistant/AssistantWidget'
import PageErrorBoundary from './PageErrorBoundary'
import SearchDialog from './SearchDialog'

const NAV = [
  { to: '/evenimente', label: 'Evenimente' },
  { to: '/calendar', label: 'Calendar' },
  { to: '/harta', label: 'Hartă' },
  { to: '/cazare', label: 'Cazare' },
  { to: '/intrebari-frecvente', label: 'FAQ' },
]

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    'flex min-h-11 items-center rounded-full px-3 text-sm font-semibold uppercase tracking-wide transition-colors',
    isActive ? 'text-primary' : 'text-muted hover:text-ink',
  )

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
          className="absolute top-0.5 right-0.5 flex min-w-5 items-center justify-center rounded-full bg-primary px-1 text-xs font-bold text-on-primary tabular-nums"
        >
          {itemCount > 99 ? '99+' : itemCount}
        </span>
      )}
    </Link>
  )
}

function AccountLink() {
  const { user } = useAuth()
  return (
    <Link
      to={user ? '/cont' : '/autentificare'}
      aria-label={user ? `Contul meu (${user.first_name})` : 'Intră în cont'}
      className="flex size-11 items-center justify-center rounded-full text-ink hover:bg-subtle"
    >
      {user ? (
        <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-full bg-subtle text-sm font-bold">
          {user.first_name.charAt(0).toUpperCase()}
        </span>
      ) : (
        <UserRound aria-hidden="true" className="size-5" />
      )}
    </Link>
  )
}

function Logo() {
  return (
    <Link to="/" className="flex min-h-11 items-center gap-2 rounded-lg" aria-label={`${BRAND.name}, acasă`}>
      <img src={BRAND.logo} alt="" width={36} height={36} className="size-9" />
      <span className="font-[family-name:var(--font-display)] text-2xl tracking-tight uppercase">{BRAND.name}</span>
    </Link>
  )
}

/** true după ce pagina a fost derulată puțin (header-ul devine opac). */
function useScrolled(threshold = 16) {
  const [scrolled, setScrolled] = useState(() => typeof window !== 'undefined' && window.scrollY > threshold)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > threshold)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [threshold])
  return scrolled
}

export default function Layout() {
  const location = useLocation()
  // Meniul e deschis doar pentru pagina pe care a fost deschis: la navigare se închide singur.
  const [menuOpenFor, setMenuOpenFor] = useState<string | null>(null)
  const menuOpen = menuOpenFor === location.pathname
  const setMenuOpen = (open: boolean) => setMenuOpenFor(open ? location.pathname : null)
  // Căutarea: deschisă doar pentru adresa la care a fost deschisă; când alegi un rezultat, se închide singură.
  const here = location.pathname + location.search
  const [searchOpenFor, setSearchOpenFor] = useState<string | null>(null)
  const searchOpen = searchOpenFor === here
  const mainRef = useRef<HTMLElement>(null)
  const firstRender = useRef(true)
  const scrolled = useScrolled()

  // Pe Acasă, header-ul stă transparent peste banner până derulezi (sau deschizi meniul).
  const isHome = location.pathname === '/'
  const overlay = isHome && !scrolled && !menuOpen

  // La schimbarea paginii: urcăm sus și mutăm focusul pe conținut
  // (cititoarele de ecran află că s-a schimbat pagina).
  useEffect(() => {
    // Link cu ancoră (ex. /despre#credite-foto): derulăm la secțiune, și la prima încărcare.
    const target = location.hash ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null
    if (firstRender.current) {
      firstRender.current = false
      target?.scrollIntoView()
      return
    }
    mainRef.current?.focus({ preventScroll: true })
    if (target) target.scrollIntoView()
    else window.scrollTo(0, 0)
  }, [location.pathname, location.hash])

  // Scurtături: „/” (când nu scrii într-un câmp) sau Ctrl/⌘+K deschid căutarea.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      const typing = !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))
      if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        setMenuOpenFor(null)
        setSearchOpenFor(here)
      } else if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault()
        setMenuOpenFor(null)
        setSearchOpenFor(here)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [here])

  // Meniul de pe telefon: Esc închide, pagina din spate nu se mai derulează,
  // focusul merge pe primul link la deschidere și înapoi pe buton la închidere.
  const burgerRef = useRef<HTMLButtonElement>(null)
  const firstMenuLinkRef = useRef<HTMLAnchorElement>(null)
  const wasOpen = useRef(false)
  useEffect(() => {
    if (!menuOpen) {
      if (wasOpen.current && document.activeElement?.closest('#meniu-mobil')) burgerRef.current?.focus()
      wasOpen.current = false
      return
    }
    wasOpen.current = true
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpenFor(null)
    window.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    // După ce panoul a devenit vizibil (visibility se schimbă imediat la deschidere).
    const t = window.setTimeout(() => firstMenuLinkRef.current?.focus(), 50)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
      window.clearTimeout(t)
    }
  }, [menuOpen])

  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-ink">
      {/* React 19 mută <meta> în <head>. */}
      <meta
        name="description"
        content={`${BRAND.name}: ${BRAND.tagline.toLowerCase()}. Bilete cu prețul final de la început, calendar, hartă, cazare și asistent AI.`}
      />
      <meta name="theme-color" content="#020617" />
      <link rel="manifest" href="/manifest.webmanifest" />
      <link rel="apple-touch-icon" href="/apple-touch-icon.png" />

      <a
        href="#continut"
        className="sr-only-focusable fixed top-2 left-2 z-50 rounded-full bg-primary px-4 py-3 font-semibold text-on-primary"
      >
        Sari la conținut
      </a>

      <header
        className={cn(
          'top-0 z-40 transition-colors duration-300',
          // Pe Acasă header-ul e fixed (nu ocupă loc), ca banner-ul să urce sub el.
          isHome ? 'fixed inset-x-0' : 'sticky',
          overlay
            ? 'border-b border-transparent bg-gradient-to-b from-canvas/80 to-transparent'
            : 'border-b border-line bg-canvas/90 backdrop-blur supports-[backdrop-filter]:bg-canvas/75',
        )}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-2">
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
            <button
              type="button"
              onClick={() => {
                setMenuOpenFor(null)
                setSearchOpenFor(here)
              }}
              aria-label="Caută"
              aria-haspopup="dialog"
              aria-keyshortcuts="/ Control+K Meta+K"
              className="flex size-11 items-center justify-center rounded-full text-ink hover:bg-subtle"
            >
              <Search aria-hidden="true" className="size-5" />
            </button>
            <AccountLink />
            <CartLink />
            {/* Ascuns pe telefon (e în meniu). Învelit, pentru că inline-flex din Button ar bate `hidden`. */}
            <span className="ml-1 hidden sm:block">
              <Button to="/evenimente">Cumpără bilet</Button>
            </span>
            <button
              ref={burgerRef}
              type="button"
              onClick={() => setMenuOpen(!menuOpen)}
              aria-expanded={menuOpen}
              aria-controls="meniu-mobil"
              aria-label={menuOpen ? 'Închide meniul' : 'Deschide meniul'}
              data-open={menuOpen}
              className="burger relative flex size-11 items-center justify-center rounded-full text-ink hover:bg-subtle lg:hidden"
            >
              {/* Trei linii care devin X (animat în index.css). */}
              <span aria-hidden="true" />
              <span aria-hidden="true" />
              <span aria-hidden="true" />
            </button>
          </div>
        </div>

      </header>

      {/* Meniul de pe telefon: panou pe tot ecranul, dezvăluit în cerc din colțul butonului.
          E în afara header-ului, pentru că backdrop-blur de pe header ar închide `fixed` în header. */}
      <nav id="meniu-mobil" aria-label="Navigare principală" data-open={menuOpen} className="mobile-menu lg:hidden">
        <ul className="mx-auto flex max-w-7xl flex-col gap-2 px-6 pt-6 pb-10">
          {[...NAV, { to: '/biletele-mele', label: 'Biletele mele' }].map((n, i) => (
            <li key={n.to} className="mm-item" style={{ '--i': i } as CSSProperties}>
              <NavLink
                ref={i === 0 ? firstMenuLinkRef : undefined}
                to={n.to}
                className={({ isActive }) =>
                  cn(
                    'block py-1 font-[family-name:var(--font-display)] text-5xl uppercase leading-[1.15] transition-colors',
                    isActive ? 'text-primary' : 'text-ink hover:text-primary',
                  )
                }
              >
                {n.label}
              </NavLink>
            </li>
          ))}
          <li className="mm-item mt-8" style={{ '--i': NAV.length + 1 } as CSSProperties}>
            <Button to="/evenimente" size="lg" fullWidth>
              Cumpără bilet
            </Button>
          </li>
        </ul>
      </nav>

      {/* min-h-dvh: footer-ul stă sub ecran cât se încarcă datele, deci nu sare (CLS). */}
      <main id="continut" ref={mainRef} tabIndex={-1} inert={menuOpen} className="min-h-dvh flex-1 outline-none">
        {/* key: la schimbarea paginii, eroarea se resetează. */}
        <PageErrorBoundary key={location.pathname}>
          <Outlet />
        </PageErrorBoundary>
      </main>

      <footer inert={menuOpen} className="mt-16 border-t border-line bg-canvas">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:grid-cols-3">
          <div className="flex flex-col gap-3">
            <Logo />
            <p className="text-sm text-muted">
              {BRAND.tagline}. Ediția {BRAND.edition}.
            </p>
          </div>
          <nav aria-label="Linkuri utile">
            <h2 className="mb-3 text-lg">Info</h2>
            <ul className="flex flex-col text-sm">
              {[
                ['/biletele-mele', 'Biletele mele'],
                ['/intrebari-frecvente', 'Întrebări frecvente'],
                ['/harta', 'Harta stațiunii'],
                ['/cazare', 'Cazare și camping'],
                ['/despre', 'Despre proiect'],
                ['/despre#credite-foto', 'Credite foto'],
              ].map(([to, label]) => (
                <li key={to}>
                  <Link to={to} className="inline-flex min-h-9 items-center text-muted hover:text-ink">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="text-sm text-muted">
            <h2 className="mb-3 text-lg text-ink">Despre</h2>
            <p>Proiect de hackathon (HACKSTAGE 2026). Brand, artiști și locații fictive. Plățile sunt simulate. Fără trackere.</p>
          </div>
        </div>
        <div className="border-t border-line">
          <p className="mx-auto max-w-7xl px-4 py-4 text-xs text-muted">
            © {BRAND.edition} {BRAND.name} · proiect demonstrativ
          </p>
        </div>
      </footer>

      <SearchDialog open={searchOpen} onClose={() => setSearchOpenFor(null)} />

      {/* Și asistentul e protejat: dacă el crapă, dispare doar butonul lui, restul merge. */}
      <PageErrorBoundary fallback={null}>
        <AssistantWidget />
      </PageErrorBoundary>
    </div>
  )
}
