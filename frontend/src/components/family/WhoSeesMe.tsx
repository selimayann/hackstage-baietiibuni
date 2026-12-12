// Owner: Denis. Task: docs/team/denis.md, „WAVEZ 2” (3). Copilul vede pe pagina lui cine îi vede locul și îl poate opri.
// Când oprește împărțirea, serverul îl anunță pe părinte (tipul `family`) și șterge ultimul loc.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import { getMyLocation } from '../../api/client'
import { stopLocationSharing } from '../../api/location'
import { Button, Card, Spinner } from '../ui'
import { toast } from '../ui/Toast'
import { REFRESH_ON, usePoll } from './usePoll'

export default function WhoSeesMe() {
  const status = usePoll(getMyLocation, 15000, REFRESH_ON)
  const [busy, setBusy] = useState(false)
  if (status.unavailable) return null

  const stop = async () => {
    setBusy(true)
    try {
      await stopLocationSharing()
      toast({ title: 'Ai oprit împărțirea locației', body: 'Nimeni nu te mai vede pe hartă. Părintele a fost anunțat.' })
      status.reload()
    } catch (e) {
      toast({ title: 'N-a mers', body: e instanceof Error ? e.message : undefined })
    } finally {
      setBusy(false)
    }
  }

  const s = status.data
  return (
    <Card padding="lg" aria-labelledby="cine-te-vede">
      <h2 id="cine-te-vede" className="text-2xl">
        Cine îți vede locul
      </h2>
      {status.loading ? (
        <div className="mt-4">
          <Spinner size="sm" label="Se încarcă" />
        </div>
      ) : !s?.sharing ? (
        <div className="mt-4 flex flex-col items-start gap-3">
          <p className="flex items-start gap-2 text-ink">
            <EyeOff aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-muted" />
            Nu îți împarți locația. Nimeni nu te vede pe hartă, nici părintele.
          </p>
          <Button to="/prieteni" variant="secondary" size="sm">
            Pornește-o din „Prietenii”
          </Button>
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-4">
          {s.visible_to.length === 0 ? (
            <p className="text-ink">Îți împarți locația, dar încă nu te vede nimeni: nu ești în niciun grup și nu ai un părinte legat.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {s.visible_to.map((v) => (
                <li key={v.user_id} className="flex items-center gap-3">
                  <Eye aria-hidden="true" className="size-5 text-primary" />
                  <span className="font-semibold text-ink">{v.first_name}</span>
                  <span className="text-sm text-muted">{v.relation === 'family' ? 'familie' : 'prieten din grup'}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="secondary" size="sm" onClick={stop} loading={busy} icon={<EyeOff aria-hidden="true" className="size-4" />}>
              Oprește împărțirea
            </Button>
            <Link to="/confidentialitate" className="link text-sm">
              Ce se întâmplă cu locul meu
            </Link>
          </div>
        </div>
      )}
    </Card>
  )
}
