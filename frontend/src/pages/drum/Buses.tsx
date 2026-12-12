// Owner: Robert. Tab-ul „Autobuze” din /drum. Urmează: autobuzele live pe hartă (GPS-ul telefonului din autobuz),
// locul rezervat din timp (numerotat sau în picioare) și QR-ul verificat de șofer. Până atunci, cursele
// și locurile de acum sunt pe /transport (Onete).
import { Bus } from 'lucide-react'
import { Link } from 'react-router-dom'

export default function Buses() {
  return (
    <div className="flex flex-col items-start gap-3 rounded-2xl bg-surface p-6">
      <Bus className="size-8 text-muted" aria-hidden="true" />
      <h2 className="font-display text-2xl text-ink">Autobuzele, live</h2>
      <p className="max-w-prose text-muted">
        În curând: vezi pe hartă unde e autobuzul acum și îți rezervi locul din timp, pe scaun sau în picioare, cu un cod
        pe care șoferul îl scanează la urcare.
      </p>
      <Link to="/transport" className="link">Cursele și locurile de acum</Link>
    </div>
  )
}
