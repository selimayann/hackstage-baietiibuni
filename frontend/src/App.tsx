// Owner: Ayan. Toate rutele sunt înregistrate de la început, ca nimeni să nu mai editeze fișierul ăsta.
// Fiecare pagină stă în fișierul ownerului ei (vezi CLAUDE.md).
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './state/AuthContext'
import { CartProvider } from './state/CartContext'
import Layout from './components/layout/Layout'
// Robert: descoperire
import Home from './pages/discovery/Home'
import Events from './pages/discovery/Events'
import Calendar from './pages/discovery/Calendar'
import EventDetail from './pages/discovery/EventDetail'
import ArtistPage from './pages/discovery/ArtistPage'
// Alex: coș, checkout, bilete
import CartPage from './pages/checkout/CartPage'
import Checkout from './pages/checkout/Checkout'
import Confirmation from './pages/checkout/Confirmation'
import MyTickets from './pages/checkout/MyTickets'
import TicketView from './pages/checkout/TicketView'
// Onete: hartă, locații, FAQ, rezervări
import MapPage from './pages/places/MapPage'
import LocationPage from './pages/places/LocationPage'
import Faq from './pages/places/Faq'
import Stay from './pages/places/Stay'
// Denis: pagini generale
import Login from './pages/account/Login'
import Register from './pages/account/Register'
import Account from './pages/account/Account'

// WAVEZ
import Feed from './pages/community/Feed'
import Rewards from './pages/wallet/Rewards'
import WalletPage from './pages/wallet/WalletPage'
import Presale from './pages/wallet/Presale'
import Resale from './pages/wallet/Resale'
import Transport from './pages/festival/Transport'
import Organizer from './pages/festival/Organizer'
import Studio from './pages/studio/Studio'
import Gate from './pages/gate/Gate'
import Family from './pages/family/Family'
import Notifications from './pages/general/Notifications'

import About from './pages/general/About'
import NotFound from './pages/general/NotFound'

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
      <CartProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="evenimente" element={<Events />} />
            <Route path="calendar" element={<Calendar />} />
            <Route path="eveniment/:slug" element={<EventDetail />} />
            <Route path="artist/:slug" element={<ArtistPage />} />

            <Route path="cos" element={<CartPage />} />
            <Route path="checkout" element={<Checkout />} />
            <Route path="comanda/:number" element={<Confirmation />} />
            <Route path="biletele-mele" element={<MyTickets />} />
            <Route path="bilet/:code" element={<TicketView />} />

            <Route path="harta" element={<MapPage />} />
            <Route path="locatie/:slug" element={<LocationPage />} />
            <Route path="intrebari-frecvente" element={<Faq />} />
            <Route path="cazare" element={<Stay />} />

            <Route path="autentificare" element={<Login />} />
            <Route path="inregistrare" element={<Register />} />
            <Route path="cont" element={<Account />} />

            {/* WAVEZ: paginile noi, câte una pe owner (docs/WAVEZ.md) */}
            <Route path="comunitate" element={<Feed />} />
            <Route path="puncte" element={<Rewards />} />
            <Route path="portofel" element={<WalletPage />} />
            <Route path="presale" element={<Presale />} />
            <Route path="revanzare" element={<Resale />} />
            <Route path="transport" element={<Transport />} />
            <Route path="organizator" element={<Organizer />} />
            <Route path="studio" element={<Studio />} />
            <Route path="poarta" element={<Gate />} />
            <Route path="familie" element={<Family />} />
            <Route path="notificari" element={<Notifications />} />

            <Route path="despre" element={<About />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </CartProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}
