// Owner: Denis. Task: docs/team/denis.md (WAVEZ: meniul pe roluri, notificările)
// Header, footer, bara de jos de pe telefon și locul unde e montat asistentul (componenta e a lui Petru).
import { Suspense, useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import {
  ArrowLeftRight,
  AudioLines,
  BadgePercent,
  Bell,
  CalendarDays,
  Map as MapIcon,
  Sparkles,
  Star,
  Gauge,
  HeartHandshake,
  Home,
  MessagesSquare,
  Orbit,
  Radar,
  Mic2,
  Search,
  ShoppingBag,
  Ticket,
  UserRound,
  Wallet,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import type { User } from '../../api/types'
import { BRAND } from '../../brand'
import { useAuth } from '../../state/AuthContext'
import { useCart } from '../../state/CartContext'
import { Button, PageSpinner, cn } from '../ui'
import { Toaster, toast } from '../ui/Toast'
import AssistantWidget from '../assistant/AssistantWidget'
import NotificationBell from './NotificationBell'
import PlanetBadge from './PlanetBadge'
import { OfflineBanner, registerServiceWorker } from './offline'
import { NotificationsProvider } from './notifications'
import PageErrorBoundary from './PageErrorBoundary'
import SearchDialog from './SearchDialog'
import Sponsors from './Sponsors'
import Welcome, { welcomePending } from './Welcome'
import { PermissionHost, isTouchDevice, primeAll } from '../ui/permissions'

// Aplicația merge și fără semnal (public/sw.js). O singură dată, la încărcarea modulului.
registerServiceWorker()

interface NavItem {
  to: string
  label: string
  icon: LucideIcon
}

/** Pentru toată lumea. */
const PUBLIC_NAV: NavItem[] = [
  { to: '/evenimente', label: 'Evenimente', icon: Sparkles },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/comunitate', label: 'Comunitate', icon: MessagesSquare },
  { to: '/harta', label: 'Hartă', icon: MapIcon },
  // WAVEZ 2: fiecare festival e o planetă (publice, ca evenimentele).
  { to: '/planete', label: 'Planete', icon: Orbit },
]

/** Pentru omul logat. */
const TICKETS: NavItem = { to: '/biletele-mele', label: 'Bilete', icon: Ticket }
const WALLET: NavItem = { to: '/portofel', label: 'Portofel', icon: Wallet }
const FAMILY: NavItem = { to: '/familie', label: 'Familie', icon: HeartHandshake }
// WAVEZ 2: găsește-ți oamenii (harta-radar) și Zirka, asistentul cu voce.
const FRIENDS: NavItem = { to: '/prieteni', label: 'Prietenii', icon: Radar }
const ZIRKA: NavItem = { to: '/zirka', label: 'Zirka', icon: AudioLines }
const PERSONAL_NAV: NavItem[] = [
  FRIENDS,
  ZIRKA,
  TICKETS,
  WALLET,
  { to: '/puncte', label: 'Puncte', icon: Star },
  { to: '/reduceri', label: 'Reduceri', icon: BadgePercent },
  // Biletele înaintea boților și revânzarea la preț corect (issue #107: să se găsească din meniu).
  { to: '/presale', label: 'Presale', icon: Zap },
  { to: '/revanzare', label: 'Revânzare', icon: ArrowLeftRight },
  FAMILY,
]

/** Pagina rolului: artistul are studioul, organizatorul tabloul live. */
function roleNav(user: User | null): NavItem | null {
  if (user?.role === 'artist') return { to: '/studio', label: 'Studio', icon: Mic2 }
  if (user?.role === 'organizer') return { to: '/organizator', label: 'Tablou live', icon: Gauge }
  return null
}

/** Bara de jos de pe telefon: cele 5 destinații folosite cel mai des, după rol. */
function bottomNav(user: User | null): NavItem[] {
  const home = { to: '/', label: 'Acasă', icon: Home }
  const events = { to: '/evenimente', label: 'Evenimente', icon: Sparkles }
  if (!user) return [home, events, PUBLIC_NAV[2], PUBLIC_NAV[3], { to: '/autentificare', label: 'Cont', icon: UserRound }]
  const role = roleNav(user)
  if (role) return [home, role, events, PUBLIC_NAV[2], { to: '/cont', label: 'Cont', icon: UserRound }]
  // Fanul: comunitatea (#115) și prietenii (WAVEZ 2) sunt cele două povești din demo. Evenimentele sunt pe Acasă,
  // Familia și restul rămân în meniul complet.
  return [home, PUBLIC_NAV[2], FRIENDS, TICKETS, WALLET]
}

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

const ROLE_LABEL: Record<User['role'], string> = { fan: 'Fan', artist: 'Artist', organizer: 'Organizator' }

/** Contul: fără cont e un link; cu cont, un meniu cu paginile personale. */
function AccountMenu() {
  const { user } = useAuth()
  const location = useLocation()
  const [openFor, setOpenFor] = useState<string | null>(null)
  const open = openFor === location.pathname
  const box = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenFor(null)
        button.current?.focus()
      }
    }
    const onDown = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpenFor(null)
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onDown)
    }
  }, [open])

  if (!user) {
    return (
      <Link to="/autentificare" aria-label="Intră în cont" className="flex size-11 items-center justify-center rounded-full text-ink hover:bg-subtle">
        <UserRound aria-hidden="true" className="size-5" />
      </Link>
    )
  }

  const role = roleNav(user)
  const links = [...(role ? [role] : []), ...PERSONAL_NAV, { to: '/notificari', label: 'Notificări', icon: Bell }, { to: '/cont', label: 'Contul meu', icon: UserRound }]
  return (
    <div ref={box} className="sm:relative">
      <button
        ref={button}
        type="button"
        onClick={() => setOpenFor(open ? null : location.pathname)}
        aria-expanded={open}
        aria-controls="meniu-cont"
        aria-label={`Contul meu (${user.first_name})`}
        className="flex size-11 items-center justify-center rounded-full text-ink hover:bg-subtle"
      >
        <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-full bg-primary text-sm font-bold text-on-primary">
          {user.first_name.charAt(0).toUpperCase()}
        </span>
      </button>
      {open && (
        <nav
          id="meniu-cont"
          aria-label="Contul meu"
          className="popover-in absolute inset-x-2 top-full mt-2 rounded-3xl bg-raised p-2 shadow-card ring-1 ring-line-strong sm:inset-x-auto sm:right-0 sm:w-64"
        >
          <p className="px-3 pt-2 pb-2">
            <span className="block font-bold text-ink">
              {user.first_name} {user.last_name}
            </span>
            <span className="text-xs font-semibold tracking-wide text-muted uppercase">
              {ROLE_LABEL[user.role] ?? 'Fan'}
              {user.is_minor && ' · sub 18 ani'}
            </span>
          </p>
          <ul>
            {links.map((l) => (
              <li key={l.to}>
                <NavLink
                  to={l.to}
                  onClick={() => setOpenFor(null)}
                  className={({ isActive }) =>
                    cn('flex min-h-11 items-center rounded-2xl px-3 text-sm font-semibold', isActive ? 'text-primary' : 'text-ink hover:bg-subtle')
                  }
                >
                  {l.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  )
}

/** „Adăugat în coș”: când crește numărul de produse, oriunde s-ar fi adăugat (bilete, camping, mese, asistent). */
function useCartToast() {
  const { itemCount, cart, loading } = useCart()
  const location = useLocation()
  const prev = useRef<{ id: string | null; count: number } | null>(null)
  const cartId = cart ? String((cart as { id?: string | number }).id ?? '') : null
  useEffect(() => {
    if (loading) return
    const before = prev.current
    prev.current = { id: cartId, count: itemCount }
    if (!before || before.id !== cartId || itemCount <= before.count) return
    if (location.pathname.startsWith('/cos') || location.pathname.startsWith('/checkout')) return
    const added = itemCount - before.count
    toast({
      tone: 'success',
      title: added === 1 ? 'Adăugat în coș' : `${added} produse adăugate în coș`,
      body: `Ai ${itemCount} ${itemCount === 1 ? 'produs' : 'produse'} în coș. Prețul afișat e cel final.`,
      action: { to: '/cos', label: 'Vezi coșul' },
    })
  }, [itemCount, cartId, loading, location.pathname])
}

function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" className="flex min-h-11 items-center gap-2 rounded-lg" aria-label={`${BRAND.name}, acasă`}>
      <img src={BRAND.logo} alt="" width={36} height={36} className="size-9 shrink-0" />
      {/* Sub 420 px antetul e plin (căutare, clopoțel, cont, coș, meniu, planeta): rămâne doar sigla. Numele e în aria-label. */}
      <span className={cn('font-[family-name:var(--font-display)] text-2xl tracking-tight uppercase', compact && 'max-[419px]:hidden')}>{BRAND.name}</span>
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
  return (
    <NotificationsProvider>
      <Shell />
    </NotificationsProvider>
  )
}

function Shell() {
  const location = useLocation()
  const { user } = useAuth()
  // Primul pas pe telefon: de ce cerem locația, Bluetooth-ul și microfonul (WAVEZ 2). O dată pe dispozitiv,
  // după login, nu peste ecranul de bun venit (acela îl pornește singur când se închide).
  useEffect(() => {
    if (!user || !isTouchDevice() || welcomePending(user)) return
    const t = window.setTimeout(() => primeAll(), 1200)
    return () => window.clearTimeout(t)
  }, [user])
  const nav = [...PUBLIC_NAV, ...(roleNav(user) ? [roleNav(user)!] : [])]
  const mobileNav = [...PUBLIC_NAV, ...(user ? PERSONAL_NAV : []), ...(roleNav(user) ? [roleNav(user)!] : [])]
  const tabs = bottomNav(user)
  useCartToast()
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
        content={`${BRAND.name}: ${BRAND.tagline.toLowerCase()}. Fani, artiști, părinți și organizatori: bilete, portofel de festival, comunitate și notificări.`}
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
      <OfflineBanner />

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
          <div className="flex items-center gap-0.5 sm:gap-2">
            <Logo compact />
            {/* Planeta aleasă pe /planete (#137): pe telefon doar punctul colorat. */}
            <PlanetBadge />
          </div>

          <nav aria-label="Navigare principală" className="hidden lg:block">
            <ul className="flex items-center gap-1">
              {nav.map((n) => (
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
            {user && <NotificationBell />}
            <AccountMenu />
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
          {mobileNav.map((n, i) => (
            <li key={n.to} className="mm-item" style={{ '--i': i } as CSSProperties}>
              <NavLink
                ref={i === 0 ? firstMenuLinkRef : undefined}
                to={n.to}
                className={({ isActive }) =>
                  cn(
                    'block py-1 font-[family-name:var(--font-display)] text-4xl uppercase leading-[1.15] transition-colors sm:text-5xl',
                    isActive ? 'text-primary' : 'text-ink hover:text-primary',
                  )
                }
              >
                {n.label}
              </NavLink>
            </li>
          ))}
          <li className="mm-item mt-8" style={{ '--i': mobileNav.length + 1 } as CSSProperties}>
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
          {/* Pregătit pentru paginile încărcate la cerere (React.lazy în App.tsx, issue #65). */}
          <Suspense fallback={<PageSpinner />}>
            {/* Trecere scurtă între pagini (doar opacitate: un transform ar strica elementele fixed din pagini). */}
            <div key={location.pathname} className="page-enter">
              <Outlet />
            </div>
          </Suspense>
        </PageErrorBoundary>
      </main>

      {/* Reclamele fictive, filtrate pe vârstă. Nu le punem în coș, la plată sau la poartă. */}
      {!/^\/(cos|checkout|poarta)/.test(location.pathname) && (
        <div inert={menuOpen}>
          <Sponsors />
        </div>
      )}

      <footer inert={menuOpen} className="mt-16 border-t border-line bg-canvas pb-[var(--bottom-nav-h)] lg:pb-0">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:grid-cols-3">
          <div className="flex flex-col gap-3">
            <Logo />
            <p className="text-sm text-muted">
              {BRAND.tagline}. Aici are loc {BRAND.festival}.
            </p>
          </div>
          <nav aria-label="Linkuri utile">
            <h2 className="mb-3 text-lg">Info</h2>
            <ul className="flex flex-col text-sm">
              {[
                ['/biletele-mele', 'Biletele mele'],
                ['/intrebari-frecvente', 'Întrebări frecvente'],
                ['/harta', 'Harta festivalului'],
                ['/transport', 'Autobuz spre festival'],
                ['/cazare', 'Cazare și camping'],
                ['/despre', 'Despre proiect'],
                ['/despre#credite-foto', 'Credite foto'],
                ['/confidentialitate', 'Confidențialitate'],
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
            <p>
              Proiect de hackathon (HACKSTAGE 2026). Brand, artiști și locații fictive. Banii, datele live și notificările sunt simulate.
              Fără trackere, iar conturile de sub 18 ani nu văd reclame la alcool, pariuri sau tutun.
            </p>
          </div>
        </div>
        <div className="border-t border-line">
          <p className="mx-auto max-w-7xl px-4 py-4 text-xs text-muted">
            © {BRAND.edition} {BRAND.name} · proiect demonstrativ
          </p>
        </div>
      </footer>

      {/* Bara de jos de pe telefon: destinațiile folosite cel mai des, după rol. */}
      <nav aria-label="Navigare rapidă" inert={menuOpen} className="bottom-nav fixed inset-x-0 bottom-0 z-40 border-t border-line bg-canvas/95 backdrop-blur lg:hidden">
        <ul className="mx-auto grid max-w-lg grid-cols-5">
          {tabs.map((t) => (
            <li key={t.to}>
              <NavLink
                to={t.to}
                end={t.to === '/'}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-14 flex-col items-center justify-center gap-0.5 text-[0.7rem] font-semibold transition-colors',
                    isActive ? 'text-primary' : 'text-muted hover:text-ink',
                  )
                }
              >
                <t.icon aria-hidden="true" className="size-5" />
                {t.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <Toaster className="top-[4.25rem]" />

      <SearchDialog open={searchOpen} onClose={() => setSearchOpenFor(null)} />
      <Welcome />
      <PermissionHost />

      {/* Și asistentul e protejat: dacă el crapă, dispare doar butonul lui, restul merge. */}
      {/* Pe /zirka asistentul e chiar pagina (Robert): fără al doilea buton plutitor peste el. */}
      {location.pathname !== '/zirka' && (
        <PageErrorBoundary fallback={null}>
          <AssistantWidget />
        </PageErrorBoundary>
      )}
    </div>
  )
}
