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

/** O propoziție pentru fiecare loc din meniu: la ce-ți folosește, spusă ca de la om la om. */
const HINTS: Record<string, string> = {
  '/evenimente': 'Tot ce cântă vara asta, cu prețul final.',
  '/calendar': 'Ce faci în fiecare seară.',
  '/comunitate': 'Artiștii îți scriu, tu le răspunzi.',
  '/harta': 'Scene, apă, punct medical, toalete.',
  '/planete': 'Alte orașe, alte festivaluri.',
  '/prieteni': 'Unde sunt ai tăi, chiar acum.',
  '/zirka': 'Întreab-o orice, cu vocea.',
  '/biletele-mele': 'Codul de la poartă.',
  '/portofel': 'Banii de pe brățară.',
  '/familie': 'Copilul a intrat? Afli pe loc.',
  '/reduceri': 'Ce ți-a dat Zirka.',
  '/studio': 'Fanii tăi, pe orașe.',
  '/organizator': 'Festivalul, în timp real.',
}

/** Ora de acum, ca pe un ceas de mână: festivalul se trăiește pe ore, nu pe pagini. */
function NightClock({ className }: { className?: string }) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 15000)
    return () => window.clearInterval(id)
  }, [])
  return (
    <time dateTime={now.toISOString()} className={cn('text-[13px] text-faint tabular-nums', className)}>
      {now.toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' })}
    </time>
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
            <span className="text-xs font-semibold text-muted ">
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
      <span aria-hidden="true" className={cn('font-display text-[22px] leading-none tracking-[-0.06em] lowercase', compact && 'max-[359px]:text-lg')}>
        wavez
      </span>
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
      <meta name="theme-color" content="#000000" />
      <link rel="manifest" href="/manifest.webmanifest" />
      <link rel="apple-touch-icon" href="/apple-touch-icon.png" />

      <a
        href="#continut"
        className="sr-only-focusable fixed top-2 left-2 z-50 rounded-full bg-primary px-4 py-3 font-semibold text-on-primary"
      >
        Sari la conținut
      </a>
      <OfflineBanner />

      {/* Antetul nou: fără bară de linkuri. Marca și ora în stânga, „Meniu” în dreapta; restul e în meniul mare. */}
      <header
        className={cn(
          'top-0 z-40 transition-colors duration-500',
          isHome ? 'fixed inset-x-0' : 'sticky',
          overlay ? 'bg-transparent' : 'bg-canvas',
        )}
      >
        <div className="flex h-16 items-center justify-between gap-2 px-[var(--m)]">
          <div className="flex items-center gap-4">
            <Logo compact />
            <NightClock className="hidden sm:inline" />
            <PlanetBadge />
          </div>

          <div className="flex items-center gap-0.5">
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
              <Search aria-hidden="true" className="size-[18px]" />
            </button>
            {user && <NotificationBell />}
            <AccountMenu />
            <CartLink />
            <button
              ref={burgerRef}
              type="button"
              onClick={() => setMenuOpen(!menuOpen)}
              aria-expanded={menuOpen}
              aria-controls="meniu-mobil"
              data-open={menuOpen}
              className="menu-toggle ml-1 flex h-11 items-center gap-3 rounded-full pr-1 pl-1 text-sm font-medium text-ink sm:ml-2 sm:pl-4"
            >
              <span className="max-sm:sr-only">{menuOpen ? 'Închide' : 'Meniu'}</span>
              <span aria-hidden="true" className="menu-glyph">
                <span />
                <span />
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Meniul mare, pe toate ecranele: destinațiile scrise mare, fiecare cu o propoziție care spune la ce-ți folosește. */}
      <nav id="meniu-mobil" aria-label="Navigare principală" data-open={menuOpen} className="mobile-menu">
        <div className="grid min-h-full gap-12 px-[var(--m)] pt-8 pb-28 lg:grid-cols-[1fr_22rem] lg:pt-14">
          <div className="flex flex-col gap-10">
            {[
              { title: 'Festivalul', items: nav },
              ...(user ? [{ title: 'Al tău', items: mobileNav.filter((n) => !nav.some((m) => m.to === n.to)) }] : []),
            ].map((group, gi) => (
              <section key={group.title} aria-label={group.title}>
                <p className="mm-item mb-3 text-sm text-faint" style={{ '--i': gi * 6 } as CSSProperties}>
                  {group.title}
                </p>
                <ul className="flex flex-col">
                  {group.items.map((n, i) => (
                    <li key={n.to} className="mm-item" style={{ '--i': gi * 6 + i + 1 } as CSSProperties}>
                      <NavLink
                        ref={gi === 0 && i === 0 ? firstMenuLinkRef : undefined}
                        to={n.to}
                        className={({ isActive }) =>
                          cn('mm-link group flex flex-wrap items-baseline gap-x-5 gap-y-1 py-1.5', isActive && 'is-active')
                        }
                      >
                        <span className="font-display text-[clamp(2rem,5.2vw,4.25rem)] leading-[1.02] tracking-[-0.04em]">{n.label}</span>
                        {HINTS[n.to] && <span className="max-w-[28ch] text-[15px] text-muted">{HINTS[n.to]}</span>}
                      </NavLink>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <aside className="mm-item flex flex-col gap-5 self-end lg:sticky lg:bottom-14" style={{ '--i': 14 } as CSSProperties}>
            <p className="font-display text-2xl leading-tight tracking-[-0.03em]">
              {user ? `Salut, ${user.first_name}.` : 'Prima dată pe aici?'}
            </p>
            <p className="text-[15px] text-muted">
              {user
                ? 'Ai biletele, banii de pe brățară și oamenii tăi într-un singur loc. Zirka te ajută cu restul.'
                : 'Intră în cont ca să-ți găsești prietenii pe plajă, să plătești cu brățara și să afli primul de concerte.'}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button to="/evenimente">Ia-ți bilet</Button>
              {!user && (
                <Button to="/autentificare" variant="secondary">
                  Intră în cont
                </Button>
              )}
            </div>
          </aside>
        </div>
      </nav>

      <main id="continut" ref={mainRef} tabIndex={-1} inert={menuOpen} className="min-h-dvh flex-1 outline-none">
        <PageErrorBoundary key={location.pathname}>
          <Suspense fallback={<PageSpinner />}>
            <div key={location.pathname} className="page-enter">
              <Outlet />
            </div>
          </Suspense>
        </PageErrorBoundary>
      </main>

      {/* Reclamele fictive, filtrate pe vârstă. Nu le punem în coș, la plată sau la poartă. */}
      {!/^\/(cos|checkout|poarta)/.test(location.pathname) && !isHome && (
        <div inert={menuOpen}>
          <Sponsors />
        </div>
      )}

      {/* Finalul fiecărei pagini: numele pe toată lățimea și un rămas-bun, nu o hartă a site-ului. */}
      <footer inert={menuOpen} className="mt-24 overflow-hidden bg-canvas pb-[var(--bottom-nav-h)] lg:pb-0">
        <div className="flex flex-col gap-10 px-[var(--m)] pt-16 pb-10">
          <div className="grid gap-8 md:grid-cols-[1fr_auto] md:items-end">
            <p className="max-w-[22ch] font-display text-[clamp(1.75rem,3.4vw,3rem)] leading-[1.05] tracking-[-0.04em]">
              Ne vedem pe plajă, la apus.
            </p>
            <nav aria-label="Linkuri utile">
              <ul className="flex max-w-xl flex-wrap gap-x-6 gap-y-1 text-[15px] md:justify-end">
                {[
                  ['/biletele-mele', 'Biletele mele'],
                  ['/intrebari-frecvente', 'Întrebări'],
                  ['/harta', 'Harta'],
                  ['/transport', 'Autobuz'],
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
          </div>
          <p aria-hidden="true" className="wordmark-xl select-none font-display leading-[0.8] tracking-[-0.07em] text-ink">
            wavez
          </p>
          <p className="max-w-3xl text-[13px] text-faint">
            © {BRAND.edition} {BRAND.name} · proiect de hackathon (HACKSTAGE 2026). Brand, artiști și locații fictive; banii,
            datele live și notificările sunt simulate. Fără trackere, iar conturile de sub 18 ani nu văd reclame la alcool,
            pariuri sau tutun.
          </p>
        </div>
      </footer>

      {/* Pe telefon: cele mai folosite cinci locuri, doar cuvinte și un punct sub cel activ. */}
      <nav aria-label="Navigare rapidă" inert={menuOpen} className="bottom-nav fixed inset-x-0 bottom-0 z-40 bg-canvas lg:hidden">
        <ul className="mx-auto grid max-w-lg grid-cols-5">
          {tabs.map((t) => (
            <li key={t.to}>
              <NavLink
                to={t.to}
                end={t.to === '/'}
                className={({ isActive }) =>
                  cn('tab flex min-h-14 flex-col items-center justify-center gap-1 text-[12px] font-medium transition-colors', isActive ? 'is-active text-ink' : 'text-faint hover:text-ink')
                }
              >
                <t.icon aria-hidden="true" className="size-[18px]" />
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
