// Owner: Ayan. Toate rutele sunt înregistrate de la început, ca nimeni să nu mai editeze fișierul ăsta.
// Fiecare pagină stă în fișierul ownerului ei (vezi CLAUDE.md).
import { lazy, Suspense } from 'react'
import type { ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { PageSpinner } from './components/ui'
import { AuthProvider } from './state/AuthContext'
import { CartProvider } from './state/CartContext'
import Layout from './components/layout/Layout'
import PlanetTheme from './components/galaxy/PlanetTheme'
// Doar Acasă și Layout intră în pachetul de start; restul paginilor se descarcă la prima deschidere.
// Robert: descoperire
import Home from './pages/discovery/Home'
const Events = lazy(() => import('./pages/discovery/Events'))
const Calendar = lazy(() => import('./pages/discovery/Calendar'))
const EventDetail = lazy(() => import('./pages/discovery/EventDetail'))
const ArtistPage = lazy(() => import('./pages/discovery/ArtistPage'))
// Alex: coș, checkout, bilete
const CartPage = lazy(() => import('./pages/checkout/CartPage'))
const Checkout = lazy(() => import('./pages/checkout/Checkout'))
const Confirmation = lazy(() => import('./pages/checkout/Confirmation'))
const MyTickets = lazy(() => import('./pages/checkout/MyTickets'))
const TicketView = lazy(() => import('./pages/checkout/TicketView'))
// Onete: hartă, locații, FAQ, rezervări
const MapPage = lazy(() => import('./pages/places/MapPage'))
const LocationPage = lazy(() => import('./pages/places/LocationPage'))
const Faq = lazy(() => import('./pages/places/Faq'))
const Stay = lazy(() => import('./pages/places/Stay'))
// Denis: pagini generale
const Login = lazy(() => import('./pages/account/Login'))
const Register = lazy(() => import('./pages/account/Register'))
const Account = lazy(() => import('./pages/account/Account'))
// Șoferii de autobuz: tabloul organizatorului și pagina șoferului (linkul de intrare, schița autobuzului)
const OrganizerDrivers = lazy(() => import('./pages/account/OrganizerDrivers'))
const DriverHome = lazy(() => import('./pages/account/DriverHome'))

// WAVEZ
const Feed = lazy(() => import('./pages/community/Feed'))
const Rewards = lazy(() => import('./pages/wallet/Rewards'))
const WalletPage = lazy(() => import('./pages/wallet/WalletPage'))
const Presale = lazy(() => import('./pages/wallet/Presale'))
const Resale = lazy(() => import('./pages/wallet/Resale'))
const Transport = lazy(() => import('./pages/festival/Transport'))
// Drum: autobuzele live (Robert) și carpooling (Ayan), în tab-uri
const Drum = lazy(() => import('./pages/drum/Drum'))
const Organizer = lazy(() => import('./pages/festival/Organizer'))
const Studio = lazy(() => import('./pages/studio/Studio'))
const Gate = lazy(() => import('./pages/gate/Gate'))
const Family = lazy(() => import('./pages/family/Family'))
const Notifications = lazy(() => import('./pages/general/Notifications'))
// WAVEZ 2 (docs/WAVEZ2.md)
const Friends = lazy(() => import('./pages/friends/Friends'))
const Helios = lazy(() => import('./pages/assistant/Helios'))
const Discounts = lazy(() => import('./pages/wallet/Discounts'))
const OrganizerDiscounts = lazy(() => import('./pages/wallet/OrganizerDiscounts'))
const ViralClips = lazy(() => import('./pages/general/ViralClips'))
const Privacy = lazy(() => import('./pages/general/Privacy'))
const ClipStudio = lazy(() => import('./pages/clipstudio/ClipStudio'))
const MerchStudio = lazy(() => import('./pages/merch/MerchStudio'))

const About = lazy(() => import('./pages/general/About'))
const NotFound = lazy(() => import('./pages/general/NotFound'))

// Fiecare pagină are propriul Suspense, ca antetul și subsolul din Layout să rămână pe ecran cât se descarcă.
const page = (el: ReactNode) => <Suspense fallback={<PageSpinner />}>{el}</Suspense>

export default function App() {
  return (
    <BrowserRouter>
      {/* culoarea de accent a aplicației urmează planeta aleasă */}
      <PlanetTheme />
      <AuthProvider>
      <CartProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="evenimente" element={page(<Events />)} />
            <Route path="calendar" element={page(<Calendar />)} />
            <Route path="eveniment/:slug" element={page(<EventDetail />)} />
            <Route path="artist/:slug" element={page(<ArtistPage />)} />

            <Route path="cos" element={page(<CartPage />)} />
            <Route path="checkout" element={page(<Checkout />)} />
            <Route path="comanda/:number" element={page(<Confirmation />)} />
            <Route path="biletele-mele" element={page(<MyTickets />)} />
            <Route path="bilet/:code" element={page(<TicketView />)} />

            <Route path="harta" element={page(<MapPage />)} />
            <Route path="locatie/:slug" element={page(<LocationPage />)} />
            <Route path="intrebari-frecvente" element={page(<Faq />)} />
            <Route path="cazare" element={page(<Stay />)} />

            <Route path="autentificare" element={page(<Login />)} />
            <Route path="inregistrare" element={page(<Register />)} />
            <Route path="cont" element={page(<Account />)} />

            {/* WAVEZ: paginile noi, câte una pe owner (docs/WAVEZ.md) */}
            <Route path="comunitate" element={page(<Feed />)} />
            <Route path="puncte" element={page(<Rewards />)} />
            <Route path="portofel" element={page(<WalletPage />)} />
            <Route path="presale" element={page(<Presale />)} />
            <Route path="revanzare" element={page(<Resale />)} />
            <Route path="transport" element={page(<Transport />)} />
            <Route path="drum" element={page(<Drum />)} />
            <Route path="organizator" element={page(<Organizer />)} />
            <Route path="studio" element={page(<Studio />)} />
            <Route path="poarta" element={page(<Gate />)} />
            <Route path="familie" element={page(<Family />)} />
            <Route path="notificari" element={page(<Notifications />)} />
            {/* WAVEZ 2 */}
            <Route path="prieteni" element={page(<Friends />)} />
            <Route path="zirka" element={page(<Helios />)} />
            {/* planetele sunt pe Acasă (sistemul solar); adresele vechi trimit acolo */}
            <Route path="planete" element={<Navigate to={{ pathname: '/', hash: '#galaxie' }} replace />} />
            <Route path="planeta/:slug" element={<Navigate to={{ pathname: '/', hash: '#galaxie' }} replace />} />
            <Route path="reduceri" element={page(<Discounts />)} />
            <Route path="organizator/reduceri" element={page(<OrganizerDiscounts />)} />
            <Route path="organizator/clipuri" element={page(<ViralClips />)} />
            <Route path="organizator/soferi" element={page(<OrganizerDrivers />)} />
            <Route path="sofer" element={page(<DriverHome />)} />
            <Route path="clipuri-virale" element={page(<ViralClips />)} />
            <Route path="confidentialitate" element={page(<Privacy />)} />
            <Route path="studio-clip" element={page(<ClipStudio />)} />
            <Route path="merch" element={page(<MerchStudio />)} />

            <Route path="despre" element={page(<About />)} />
            <Route path="*" element={page(<NotFound />)} />
          </Route>
        </Routes>
      </CartProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}
