// Owner: Denis. Task: docs/team/denis.md, „WAVEZ 2” (3). Ultimul loc al copilului, pe cardul lui.
// Regula (docs/WAVEZ2.md): părintele vede locul doar dacă și copilul a pornit împărțirea. Fără istoric, doar ultimul loc.
import { Link } from 'react-router-dom'
import { MapPin, MapPinOff } from 'lucide-react'
import type { FamilyMember, Person, PlaceSource } from '../../api/types'
import { timeAgo } from '../layout/notifications'

const SOURCE: Record<PlaceSource, string> = {
  gps: 'din GPS-ul telefonului',
  manual: 'ales de el pe hartă',
  relay: 'auzit de un telefon din apropiere',
  beacon: 'văzut de o placă WAVEZ',
  gate: 'scanat la poartă',
}

export default function ChildPlace({ child, person, unavailable }: { child: FamilyMember; person?: Person; unavailable?: boolean }) {
  // Serverul de locație nu răspunde (404 pe o versiune veche): nu arătăm nimic, cardul rămâne ca înainte.
  if (unavailable) return null
  const name = child.first_name

  if (!person || !person.sharing) {
    return (
      <div className="flex items-start gap-3 rounded-card bg-subtle p-4">
        <MapPinOff aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-muted" />
        <p className="text-sm text-ink">
          <span className="font-semibold">{name} nu își împarte locația.</span>{' '}
          <span className="text-muted">Vezi doar când intră și iese pe la poartă. Locul îl vezi numai dacă îl pornește el.</span>
        </p>
      </div>
    )
  }

  const p = person.place
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-card bg-subtle p-4">
      <MapPin aria-hidden="true" className="size-5 shrink-0 text-primary" />
      <div className="min-w-0 flex-1 basis-[calc(100%-2rem)] sm:basis-0">
        <p className="text-xs font-bold tracking-[0.15em] text-muted uppercase">Ultimul loc</p>
        {p ? (
          <p className="mt-1 text-lg font-bold text-ink">
            {p.live && (
              <span aria-hidden="true" className="relative mr-2 inline-flex size-2.5 align-middle">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-60" />
                <span className="relative inline-flex size-2.5 rounded-full bg-success" />
              </span>
            )}
            {p.zone_name ? `lângă ${p.zone_name}` : 'în afara zonelor festivalului'},{' '}
            <time dateTime={p.seen_at}>{timeAgo(p.seen_at)}</time>
          </p>
        ) : (
          <p className="mt-1 text-ink">Își împarte locația, dar nu a fost văzut încă.</p>
        )}
        {p && <p className="text-sm text-muted">{p.label ?? SOURCE[p.source]}</p>}
      </div>
      <Link to="/prieteni" className="link ml-8 inline-flex min-h-11 items-center text-sm font-semibold sm:ml-0">
        Vezi pe hartă
      </Link>
    </div>
  )
}
