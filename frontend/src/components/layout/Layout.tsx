// Owner: Denis. Task: docs/team/denis.md (WAVEZ: meniul pe roluri, notificările)
// Header, footer, bara de jos de pe telefon și locul unde e montat asistentul (componenta e a lui Petru).
import { Suspense, useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import {
  ArrowLeftRight,
  ArrowRight,
  AudioLines,
  BadgePercent,
  Bell,
  Clapperboard,
  CalendarDays,
  Bus,
  Map as MapIcon,
  Sparkles,
  Star,
  Gauge,
  HeartHandshake,
  MessagesSquare,
  Radar,
  Mic2,
  Search,
  Shirt,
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
import CrowdBanner from './CrowdBanner'
import CrowdOffer from './CrowdOffer'
import { OfflineBanner, registerServiceWorker } from './offline'
import { NotificationsProvider } from './notifications'
import PageErrorBoundary from './PageErrorBoundary'
import SearchDialog from './SearchDialog'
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
  { to: '/drum', label: 'Drum', icon: Bus },
]

/** Pentru omul logat. */
const TICKETS: NavItem = { to: '/biletele-mele', label: 'Bilete', icon: Ticket }
const WALLET: NavItem = { to: '/portofel', label: 'Portofel', icon: Wallet }
const FAMILY: NavItem = { to: '/familie', label: 'Familie', icon: HeartHandshake }
// WAVEZ 2: găsește-ți oamenii (harta-radar) și Helios (fost Zirka), asistentul cu voce; ruta rămâne /zirka.
const FRIENDS: NavItem = { to: '/prieteni', label: 'Prietenii', icon: Radar }
const ZIRKA: NavItem = { to: '/zirka', label: 'Helios', icon: AudioLines }
// #296: merch-ul de la fani; artistul și organizatorul ajung direct la tab-ul „Captură live” (pagina citește #captura)
const MERCH: NavItem = { to: '/merch', label: 'Merch', icon: Shirt }
const MERCH_LIVE: NavItem = { to: '/merch#captura', label: 'Merch din live', icon: Shirt }
const PERSONAL_NAV: NavItem[] = [
  FRIENDS,
  ZIRKA,
  TICKETS,
  WALLET,
  { to: '/puncte', label: 'Puncte', icon: Star },
  MERCH,
  { to: '/clipuri-virale', label: 'Clipuri virale', icon: Clapperboard },
  { to: '/reduceri', label: 'Reduceri', icon: BadgePercent },
  // Biletele înaintea boților și revânzarea la preț corect (issue #107: să se găsească din meniu).
  { to: '/presale', label: 'Presale', icon: Zap },
  { to: '/revanzare', label: 'Revânzare', icon: ArrowLeftRight },
  FAMILY,
]

/** Organizatorul nu cumpără bilete și nu are portofel (#242): în locul funcțiilor de fan vede ce-i trebuie lui. */
const ORGANIZER_NAV: NavItem[] = [
  { to: '/organizator/reduceri', label: 'Reduceri pentru fani', icon: BadgePercent },
  { to: '/organizator/clipuri', label: 'Clipuri virale', icon: Clapperboard },
  MERCH_LIVE,
  ZIRKA,
]
/** Artistul nu cumpără bilete și nu-și caută gașca prin festival (#254, #256): are Studio (din roleNav) și Helios. */
const ARTIST_NAV: NavItem[] = [MERCH_LIVE, ZIRKA]
/** Șoferul nu cumpără bilete: are autobuzul lui (din roleNav) și Helios. */
const DRIVER_NAV: NavItem[] = [ZIRKA]
const isFan = (user: User | null) => user?.role !== 'organizer' && user?.role !== 'artist' && user?.role !== 'driver'
const personalNav = (user: User | null): NavItem[] =>
  user?.role === 'organizer' ? ORGANIZER_NAV : user?.role === 'artist' ? ARTIST_NAV : user?.role === 'driver' ? DRIVER_NAV : PERSONAL_NAV

/** Pagina rolului: artistul are studioul, organizatorul tabloul live. */
function roleNav(user: User | null): NavItem | null {
  if (user?.role === 'artist') return { to: '/studio', label: 'Studio', icon: Mic2 }
  if (user?.role === 'organizer') return { to: '/organizator', label: 'Tablou live', icon: Gauge }
  if (user?.role === 'driver') return { to: '/sofer', label: 'Autobuzul meu', icon: Bus }
  return null
}

/** Bara de jos de pe telefon: cele 5 destinații folosite cel mai des, după rol. */
/** O propoziție pentru fiecare loc din meniu: la ce-ți folosește, spusă ca de la om la om. */
/** Culoarea fiecărei secțiuni din meniu: punctul, conturul la hover și pastila paginii active. */
const MENU_COLOR: Record<string, string> = {
  '/evenimente': 'var(--color-pop-coral)',
  '/calendar': 'var(--color-pop-coral)',
  '/comunitate': 'var(--color-pop-coral)',
  '/harta': 'var(--color-pop-coral)',
  '/drum': 'var(--color-pop-coral)',
  '/planete': 'var(--color-pop-coral)',
  '/biletele-mele': 'var(--color-pop-coral)',
  '/presale': 'var(--color-pop-coral)',
  '/revanzare': 'var(--color-pop-coral)',
  '/portofel': 'var(--color-pop-coral)',
  '/puncte': 'var(--color-pop-coral)',
  '/reduceri': 'var(--color-pop-coral)',
  '/prieteni': 'var(--color-pop-coral)',
  '/familie': 'var(--color-pop-coral)',
  '/zirka': 'var(--color-pop-coral)',
  '/organizator/reduceri': 'var(--color-pop-coral)',
  '/organizator/clipuri': 'var(--color-pop-coral)',
  '/clipuri-virale': 'var(--color-pop-coral)',
}

const HINTS: Record<string, string> = {
  '/evenimente': 'Tot ce cântă vara asta',
  '/calendar': 'Seară de seară',
  '/comunitate': 'Postări de la artiști',
  '/harta': 'Scene, apă, toalete',
  '/drum': 'Autobuz sau mașină',
  '/planete': 'Alte festivaluri',
  '/prieteni': 'Unde sunt ai tăi',
  '/zirka': 'Asistentul cu voce',
  '/biletele-mele': 'Codul de la poartă',
  '/portofel': 'Banii de pe brățară',
  '/familie': 'A intrat copilul?',
  '/reduceri': 'Reducerile tale',
  '/puncte': 'Premii din puncte',
  '/presale': 'Bilete înaintea tuturor',
  '/revanzare': 'La preț corect',
  '/studio': 'Fanii tăi',
  '/organizator': 'În timp real',
  '/sofer': 'Cursa de azi',
  '/organizator/reduceri': 'Oferte, mulțime și puncte',
  '/organizator/clipuri': 'Clipurile de verificat',
  '/clipuri-virale': 'Puncte din TikTok',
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

// #287: `driver` (șoferul de autobuz) e trecut aici înainte să intre în `User['role']`, ca build-ul să meargă și înainte, și după
const ROLE_LABEL: Record<User['role'] | 'driver', string> = { fan: 'Fan', artist: 'Artist', organizer: 'Organizator', driver: 'Șofer' }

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
  const links = [...(role ? [role] : []), ...personalNav(user), { to: '/notificari', label: 'Notificări', icon: Bell }, { to: '/cont', label: 'Contul meu', icon: UserRound }]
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
          className="popover-in absolute inset-x-2 top-full mt-2 rounded-card bg-raised p-2 shadow-card ring-1 ring-line-strong sm:inset-x-auto sm:right-0 sm:w-64"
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
                    cn('flex min-h-11 items-center rounded-field px-3 text-sm font-semibold', isActive ? 'text-primary' : 'text-ink hover:bg-subtle')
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
  // Nu peste coș, plată, bilet sau Helios: acolo omul e în mijlocul a ceva și fereastra l-ar întrerupe.
  // Așteaptă o pagină liniștită și câteva secunde de răgaz.
  const busyPage = /^\/(cos|checkout|comanda|bilet|zirka|poarta)(\/|$)/.test(location.pathname)
  useEffect(() => {
    if (!user || !isTouchDevice() || welcomePending(user) || busyPage) return
    const t = window.setTimeout(() => {
      if (document.querySelector('dialog[open], .zirka-panel')) return // altă fereastră sau Helios e deschis
      primeAll()
    }, 2500)
    return () => window.clearTimeout(t)
  }, [user, busyPage])
  const nav = [...PUBLIC_NAV, ...(roleNav(user) ? [roleNav(user)!] : [])]
  const mobileNav = [...PUBLIC_NAV, ...(user ? personalNav(user) : []), ...(roleNav(user) ? [roleNav(user)!] : [])]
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

  // Pe Acasă, header-ul stă transparent peste banner până derulezi (sau deschizi meniul).

  // La schimbarea paginii: urcăm sus și mutăm focusul pe conținut
  // (cititoarele de ecran află că s-a schimbat pagina).
  useEffect(() => {
    // Link cu ancoră (ex. /despre#credite-foto): derulăm la secțiune, și la prima încărcare.
    const id = location.hash ? decodeURIComponent(location.hash.slice(1)) : ''
    const target = id ? document.getElementById(id) : null
    const first = firstRender.current
    firstRender.current = false
    if (!first) mainRef.current?.focus({ preventScroll: true })
    if (target) return target.scrollIntoView()
    if (!first) window.scrollTo(0, 0)
    if (!id) return
    // pagina e încărcată leneș: secțiunea apare abia după Suspense, deci o așteptăm puțin
    const obs = new MutationObserver(() => {
      const el = document.getElementById(id)
      if (!el) return
      obs.disconnect()
      el.scrollIntoView()
    })
    obs.observe(document.body, { childList: true, subtree: true })
    const stop = window.setTimeout(() => obs.disconnect(), 5000)
    return () => {
      obs.disconnect()
      window.clearTimeout(stop)
    }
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
  const menuRef = useRef<HTMLElement>(null)
  const wasOpen = useRef(false)
  useEffect(() => {
    if (!menuOpen) {
      if (wasOpen.current && document.activeElement?.closest('#meniu-mobil')) burgerRef.current?.focus()
      wasOpen.current = false
      return
    }
    wasOpen.current = true
    // cât e meniul deschis, ce plutește peste pagină (bula lui Helios) se ascunde: vezi `html[data-menu]` în index.css
    document.documentElement.dataset.menu = 'open'
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpenFor(null)
    window.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    // După ce panoul a devenit vizibil: focusul intră în meniu (Tab duce la prima secțiune),
    // fără să încadreze „Evenimente” de fiecare dată când meniul se deschide.
    const t = window.setTimeout(() => menuRef.current?.focus(), 50)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
      delete document.documentElement.dataset.menu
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
          // sub notch / insula iPhone-ului (în aplicația instalată sau în landscape) nu ajunge nimic
          'sticky bg-canvas pt-[env(safe-area-inset-top)]',
        )}
      >
        <div className="flex h-16 items-center justify-between gap-2 px-[var(--m)]">
          {/* min-w-0: pe telefoanele înguste (360 px) marca și planeta cedează primele (#199). */}
          <div className="flex min-w-0 items-center gap-2 sm:gap-4">
            <Logo compact />
            <NightClock className="hidden sm:inline" />
            <PlanetBadge />
          </div>

          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              onClick={() => {
                setMenuOpenFor(null)
                setSearchOpenFor(here)
              }}
              aria-label="Caută"
              aria-haspopup="dialog"
              aria-keyshortcuts="/ Control+K Meta+K"
              className="flex size-11 items-center justify-center rounded-full text-ink hover:bg-subtle max-[379px]:hidden"
            >
              <Search aria-hidden="true" className="size-[18px]" />
            </button>
            {user && <NotificationBell />}
            <AccountMenu />
            {isFan(user) && <CartLink />}
            <button
              ref={burgerRef}
              type="button"
              onClick={() => setMenuOpen(!menuOpen)}
              aria-expanded={menuOpen}
              aria-controls="meniu-mobil"
              data-open={menuOpen}
              className="menu-toggle ml-0.5 flex h-11 items-center gap-3 rounded-full pr-1 pl-1 text-sm font-medium text-ink sm:ml-2 sm:pl-4"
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
      {/* Aglomerație sau caniculă acum (#210): pentru toată lumea, sub antet. */}
      <CrowdOffer />
      <CrowdBanner />

      {/* Meniul: în stânga, locurile festivalului scrise mare; în dreapta, ale tale, ca o listă scurtă cu iconițe. */}
      <nav ref={menuRef} tabIndex={-1} id="meniu-mobil" aria-label="Navigare principală" data-open={menuOpen} className="mobile-menu outline-none">
        <div className="mx-auto grid min-h-full max-w-[1200px] gap-x-16 gap-y-10 px-[var(--m)] pt-6 pb-28 lg:grid-cols-[1.4fr_1fr] lg:pt-12">
          <ul className="flex flex-col">
            {nav.map((n, i) => (
              <li key={n.to} className="mm-item" style={{ '--i': i } as CSSProperties}>
                <NavLink
                  to={n.to}
                  style={{ '--c': MENU_COLOR[n.to] ?? 'var(--color-pop-coral)' } as CSSProperties}
                  className={({ isActive }) => cn('mm-big group', isActive && 'is-active')}
                >
                  <span aria-hidden="true" className="mm-dot" />
                  <span className="mm-big-label">{n.label}</span>
                  {HINTS[n.to] && <span className="mm-big-hint">{HINTS[n.to]}</span>}
                </NavLink>
              </li>
            ))}
          </ul>

          <div className="flex flex-col gap-8 lg:pt-3">
            {/* Sub 380 px căutarea nu mai încape în antet (#199): e aici, primul lucru din meniu. */}
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false)
                setSearchOpenFor(here)
              }}
              className="flex min-h-12 items-center gap-3 rounded-full bg-subtle px-5 text-left text-muted min-[380px]:hidden"
            >
              <Search aria-hidden="true" className="size-5" />
              Caută evenimente sau artiști
            </button>
            {user ? (
              <>
                <section aria-label="Ale tale" className="mm-item" style={{ '--i': nav.length } as CSSProperties}>
                  <p className="mb-2 text-[14px] text-muted">Ale tale</p>
                  <ul className="grid grid-cols-2 gap-x-2">
                    {mobileNav
                      .filter((n) => !nav.some((m) => m.to === n.to))
                      .map((n) => (
                        <li key={n.to}>
                          <NavLink
                            to={n.to}
                            style={{ '--c': MENU_COLOR[n.to] ?? 'var(--color-pop-coral)' } as CSSProperties}
                            className={({ isActive }) =>
                              cn(
                                'group flex min-h-12 items-center gap-3 rounded-2xl px-3 text-[16px] transition-colors',
                                isActive ? 'bg-[var(--c)] text-[#0a0c05] [&_svg]:text-[#0a0c05]' : 'text-ink hover:bg-[var(--c)] hover:text-[#0a0c05] hover:[&_svg]:text-[#0a0c05]',
                              )
                            }
                          >
                            <n.icon aria-hidden="true" className="size-[18px] text-[var(--c)]" />
                            {n.label}
                          </NavLink>
                        </li>
                      ))}
                  </ul>
                </section>
                <Link
                  to="/cont"
                  className="mm-item group flex items-center gap-3 rounded-[24px] bg-surface p-4 transition-colors hover:bg-subtle"
                  style={{ '--i': nav.length + 1 } as CSSProperties}
                >
                  <span aria-hidden="true" className="flex size-11 items-center justify-center rounded-full bg-primary font-semibold text-on-primary">
                    {user.first_name.charAt(0).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">
                      {user.first_name} {user.last_name}
                    </span>
                    <span className="block text-[14px] text-muted">{ROLE_LABEL[user.role] ?? 'Fan'} · contul meu</span>
                  </span>
                  <ArrowRight aria-hidden="true" className="size-5 text-muted transition-transform group-hover:translate-x-1 group-hover:text-ink" />
                </Link>
              </>
            ) : (
              <div className="mm-item rounded-[28px] bg-surface p-6" style={{ '--i': nav.length } as CSSProperties}>
                <p className="font-display text-2xl leading-tight font-bold tracking-[-0.03em]">Intră în cont</p>
                <p className="mt-2 text-muted">Ca să-ți găsești prietenii pe plajă, să plătești cu brățara și să afli primul de concerte.</p>
                <div className="mt-5 flex flex-wrap gap-2">
                  <Button to="/autentificare">Intră în cont</Button>
                  <Button to="/evenimente" variant="secondary">
                    Vezi evenimentele
                  </Button>
                </div>
              </div>
            )}
          </div>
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

      {/* Subsolul: scurt și util. Cine suntem, unde găsești ajutor, ce e simulat. */}
      <footer inert={menuOpen} className="mt-24 bg-surface pb-[var(--bottom-nav-h)] lg:pb-0">
        <div className="mx-auto grid max-w-[1200px] gap-10 px-[var(--m)] py-12 md:grid-cols-[1.3fr_1fr_1fr]">
          <div className="flex flex-col gap-4">
            <Logo />
            <p className="max-w-[34ch] text-[15px] text-muted">Biletele, banii de pe brățară și prietenii tăi, într-o singură aplicație de festival.</p>
            <div className="flex flex-wrap gap-2">
              {!isFan(user) && roleNav(user) ? (
                <Button to={roleNav(user)!.to} size="sm">
                  {roleNav(user)!.label}
                </Button>
              ) : (
                <Button to="/evenimente" size="sm">
                  Ia-ți bilet
                </Button>
              )}
              <Button to="/zirka" size="sm" variant="secondary">
                Întreabă-l pe Helios
              </Button>
            </div>
          </div>
          {[
            {
              title: 'La festival',
              links: [
                ['/harta', 'Harta'],
                ['/drum', 'Drum: autobuz și carpooling'],
                ['/cazare', 'Cazare și camping'],
                ['/intrebari-frecvente', 'Întrebări frecvente'],
              ],
            },
            {
              title: 'Despre',
              links: [
                ...(isFan(user) ? [['/biletele-mele', 'Biletele mele']] : []),
                ['/despre', 'Despre proiect'],
                ['/despre#credite-foto', 'Credite foto'],
                ['/confidentialitate', 'Confidențialitate'],
              ],
            },
          ].map((col) => (
            <nav key={col.title} aria-label={col.title}>
              <h2 className="mb-3 text-[15px] font-semibold tracking-normal text-ink">{col.title}</h2>
              <ul className="flex flex-col">
                {col.links.map(([to, label]) => (
                  <li key={to}>
                    <Link to={to} className="inline-flex min-h-9 items-center text-[15px] text-muted hover:text-ink">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <p className="mx-auto max-w-[1200px] px-[var(--m)] pb-8 text-[13px] text-faint">
          © {BRAND.edition} {BRAND.name} · proiect demo la HACKSTAGE 2026, pentru NIBIRU, partenerul evenimentului. Plățile și datele live sunt simulate; sponsorii sunt fictivi.
          Fără trackere; conturile de sub 18 ani nu văd reclame la alcool, pariuri sau tutun.
        </p>
      </footer>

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
