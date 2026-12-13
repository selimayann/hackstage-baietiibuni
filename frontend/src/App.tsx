// Owner: Ayan. Toate rutele sunt înregistrate de la început, ca nimeni să nu mai editeze fișierul ăsta.
// Fiecare pagină stă în fișierul ownerului ei (vezi CLAUDE.md).
import { Suspense } from 'react'
import type { ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { PageSpinner } from './components/ui'
import { AuthProvider } from './state/AuthContext'
import { lazyPage } from './state/lazyPage'
import { NewVersionWatcher } from './state/newVersion'
import { CartProvider } from './state/CartContext'
import Layout from './components/layout/Layout'
import PlanetTheme from './components/galaxy/PlanetTheme'
// Doar Acasă și Layout intră în pachetul de start; restul paginilor se descarcă la prima deschidere.
// Robert: descoperire
import Home from './pages/discovery/Home'
const Events = lazyPage(() => import('./pages/discovery/Events'))
const Calendar = lazyPage(() => import('./pages/discovery/Calendar'))
const EventDetail = lazyPage(() => import('./pages/discovery/EventDetail'))
const ArtistPage = lazyPage(() => import('./pages/discovery/ArtistPage'))
// Alex: coș, checkout, bilete
const CartPage = lazyPage(() => import('./pages/checkout/CartPage'))
const Checkout = lazyPage(() => import('./pages/checkout/Checkout'))
const Confirmation = lazyPage(() => import('./pages/checkout/Confirmation'))
const MyTickets = lazyPage(() => import('./pages/checkout/MyTickets'))
const TicketView = lazyPage(() => import('./pages/checkout/TicketView'))
// Onete: hartă, locații, FAQ, rezervări
const MapPage = lazyPage(() => import('./pages/places/MapPage'))
const LocationPage = lazyPage(() => import('./pages/places/LocationPage'))
const Faq = lazyPage(() => import('./pages/places/Faq'))
const Stay = lazyPage(() => import('./pages/places/Stay'))
// Denis: pagini generale
const Login = lazyPage(() => import('./pages/account/Login'))
const Register = lazyPage(() => import('./pages/account/Register'))
const Account = lazyPage(() => import('./pages/account/Account'))
// Șoferii de autobuz: tabloul organizatorului și pagina șoferului (linkul de intrare, schița autobuzului)
const OrganizerDrivers = lazyPage(() => import('./pages/account/OrganizerDrivers'))
const DriverHome = lazyPage(() => import('./pages/account/DriverHome'))

// WAVEZ
const Feed = lazyPage(() => import('./pages/community/Feed'))
const Rewards = lazyPage(() => import('./pages/wallet/Rewards'))
const WalletPage = lazyPage(() => import('./pages/wallet/WalletPage'))
const Presale = lazyPage(() => import('./pages/wallet/Presale'))
const Resale = lazyPage(() => import('./pages/wallet/Resale'))
const Transport = lazyPage(() => import('./pages/festival/Transport'))
// Drum: autobuzele live (Robert) și carpooling (Ayan), în tab-uri
const Drum = lazyPage(() => import('./pages/drum/Drum'))
const Organizer = lazyPage(() => import('./pages/festival/Organizer'))
const Studio = lazyPage(() => import('./pages/studio/Studio'))
const Gate = lazyPage(() => import('./pages/gate/Gate'))
const Family = lazyPage(() => import('./pages/family/Family'))
const Notifications = lazyPage(() => import('./pages/general/Notifications'))
// WAVEZ 2 (docs/WAVEZ2.md)
const Friends = lazyPage(() => import('./pages/friends/Friends'))
const Helios = lazyPage(() => import('./pages/assistant/Helios'))
const Discounts = lazyPage(() => import('./pages/wallet/Discounts'))
const OrganizerDiscounts = lazyPage(() => import('./pages/wallet/OrganizerDiscounts'))
const ViralClips = lazyPage(() => import('./pages/general/ViralClips'))
const Privacy = lazyPage(() => import('./pages/general/Privacy'))
const ClipStudio = lazyPage(() => import('./pages/clipstudio/ClipStudio'))
const MerchStudio = lazyPage(() => import('./pages/merch/MerchStudio'))

const About = lazyPage(() => import('./pages/general/About'))
const NotFound = lazyPage(() => import('./pages/general/NotFound'))

// Fiecare pagină are propriul Suspense, ca antetul și subsolul din Layout să rămână pe ecran cât se descarcă.
const page = (el: ReactNode) => <Suspense fallback={<PageSpinner />}>{el}</Suspense>

export default function App() {
  return (
    <BrowserRouter>
      {/* tab-urile deschise dinainte de un deploy trec singure pe versiunea nouă */}
      <NewVersionWatcher />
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
