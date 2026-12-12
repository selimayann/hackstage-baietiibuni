// Owner: Denis. Task: docs/team/denis.md, „WAVEZ” P1.4 și P1.5. Contract: docs/API_CONTRACT.md,
// „Familie, brățară, poartă și notificări”. Zona părinților: momentul central din demo.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { EyeOff, HeartHandshake, Plus, ShieldCheck } from 'lucide-react'
import { getFamily, getPeople, removeFamilyMember } from '../../api/client'
import type { FamilyMember } from '../../api/types'
import ChildCard from '../../components/family/ChildCard'
import InviteDialog from '../../components/family/InviteDialog'
import JoinFamily from '../../components/family/JoinFamily'
import { REFRESH_ON, usePoll } from '../../components/family/usePoll'
import WhoSeesMe from '../../components/family/WhoSeesMe'
import WristbandCard from '../../components/family/WristbandCard'
import { Button, Card, Dialog, EmptyState, ErrorState, PageHeader, PageSpinner } from '../../components/ui'
import { toast } from '../../components/ui/Toast'
import { useAuth } from '../../state/AuthContext'

/** Ce vede părintele și ce nu (P1.5, regula nouă din docs/WAVEZ2.md). Același sens pentru părinte și pentru copil. */
function PrivacyNote({ minor }: { minor: boolean }) {
  return (
    <aside aria-label="Ce vede părintele" className="flex gap-3 rounded-3xl bg-surface p-5">
      <EyeOff aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-link" />
      <div className="text-sm">
        <p className="font-bold text-ink">
          {minor
            ? 'Părintele vede când intri și ieși pe la poartă. Locul tău îl vede doar dacă pornești tu împărțirea.'
            : 'Vezi când copilul intră și iese pe la poartă. Locul lui îl vezi doar dacă pornește el împărțirea.'}
        </p>
        <p className="mt-1 text-muted">
          Doar ultimul loc, fără istoric, ascuns după 24 de ore. Fără mesaje și fără ce cumpără. Legătura se face doar cu acordul
          amândurora și o poate rupe oricare dintre voi.{' '}
          <Link to="/confidentialitate" className="link">
            Mai multe despre locație
          </Link>
        </p>
      </div>
    </aside>
  )
}

export default function Family() {
  const { user, loading } = useAuth()
  const fan = user && user.role !== 'organizer' && user.role !== 'artist' // familia e pentru fani (#242, #254)
  const family = usePoll(fan ? getFamily : null, 5000, REFRESH_ON)
  // Ultimul loc al copiilor (WAVEZ 2). Doar pentru părinte; copilul își vede locul în „Prietenii”.
  // La 4 s (#169): placa de zonă nu trimite notificare, deci locul vine doar din cerere; poarta vine pe loc, prin SSE.
  const people = usePoll(fan && !user.is_minor ? getPeople : null, 4000, REFRESH_ON)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviteKey, setInviteKey] = useState(0)
  const [removing, setRemoving] = useState<FamilyMember | null>(null)
  const [busy, setBusy] = useState(false)

  if (loading) return <PageSpinner />
  if (!user) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <EmptyState
          level={1}
          icon={<HeartHandshake className="size-6" />}
          title="Familia, la un cont distanță"
          description="Părintele primește o notificare când copilul intră sau iese din festival. Intră în cont ca să legi conturile."
          action={<Button to="/autentificare?next=/familie">Intră în cont</Button>}
        />
      </div>
    )
  }

  if (user.role === 'organizer' || user.role === 'artist') {
    const artist = user.role === 'artist'
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <EmptyState
          level={1}
          icon={<HeartHandshake className="size-6" />}
          title="Familia e pentru fani"
          description={
            artist
              ? 'Aici părinții văd când copilul intră în festival. Fanii tăi te așteaptă în studio.'
              : 'Aici părinții văd când copilul intră în festival. Ca organizator, vezi doar date agregate și alerte, fără nume, pe tabloul live.'
          }
          action={<Button to={artist ? '/studio' : '/organizator'}>{artist ? 'Deschide studioul' : 'Deschide tabloul live'}</Button>}
        />
      </div>
    )
  }

  const members = family.data ?? []
  const children = members.filter((m) => m.relation === 'child')
  const parents = members.filter((m) => m.relation === 'parent')
  const minor = user.is_minor

  const openInvite = () => {
    setInviteKey((k) => k + 1) // cod nou la fiecare deschidere
    setInviteOpen(true)
  }

  const confirmRemove = async () => {
    if (!removing) return
    setBusy(true)
    try {
      await removeFamilyMember(removing.user_id)
      toast({ title: 'Legătura a fost ruptă', body: `${removing.first_name} nu mai e legat de contul tău.` })
      setRemoving(null)
      family.reload()
    } catch (e) {
      toast({ title: 'N-a mers', body: e instanceof Error ? e.message : undefined })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <PageHeader
        eyebrow="Familie"
        title={minor ? 'Contul tău și părinții' : 'Copiii tăi la festival'}
        description={
          minor
            ? 'Leagă-ți contul de al unui părinte cu codul primit de la el. Părintele află când intri și când ieși din festival.'
            : 'Afli pe loc când copilul intră sau iese pe la poarta festivalului. Pagina se actualizează singură.'
        }
        actions={
          !minor && (
            <Button onClick={openInvite} icon={<Plus aria-hidden="true" className="size-4" />}>
              Adaugă copilul
            </Button>
          )
        }
      />

      <div className="mt-8 flex flex-col gap-6">
        {family.loading ? (
          <PageSpinner />
        ) : family.error && !family.data ? (
          <ErrorState title="Nu am putut încărca familia" description={family.error} onRetry={family.reload} />
        ) : minor ? (
          <>
            {parents.length > 0 ? (
              <Card padding="lg">
                <h2 className="text-2xl">Legat de</h2>
                <ul className="mt-4 flex flex-col gap-3">
                  {parents.map((p) => (
                    <li key={p.user_id} className="flex items-center gap-3">
                      <ShieldCheck aria-hidden="true" className="size-5 text-success" />
                      <span className="flex-1 font-semibold text-ink">
                        {p.first_name} {p.last_name}
                      </span>
                      <Button variant="ghost" size="sm" onClick={() => setRemoving(p)}>
                        Rupe legătura
                      </Button>
                    </li>
                  ))}
                </ul>
              </Card>
            ) : null}
            <Card padding="lg">
              <h2 className="text-2xl">{parents.length ? 'Adaugă încă un părinte' : 'Ai primit un cod de la părinte?'}</h2>
              <div className="mt-4">
                <JoinFamily onJoined={family.reload} />
              </div>
            </Card>
            <WhoSeesMe />
            <WristbandCard defaultName={user.first_name} />
          </>
        ) : children.length === 0 ? (
          <EmptyState
            icon={<HeartHandshake className="size-6" />}
            title="Niciun copil legat încă"
            description="Apasă „Adaugă copilul”, primești un cod de 6 caractere și i-l dai copilului. El îl introduce în contul lui, la „Familie”."
            action={<Button onClick={openInvite}>Adaugă copilul</Button>}
          />
        ) : (
          <section aria-label="Copiii legați de contul tău" className="flex flex-col gap-4">
            {children.map((c) => (
              <ChildCard
                key={c.user_id}
                child={c}
                person={people.data?.find((p) => p.user_id === c.user_id && p.relation === 'family')}
                placeUnavailable={people.unavailable || (!!people.error && !people.data)}
                onRemove={() => setRemoving(c)}
                onWalletChange={family.reload}
              />
            ))}
          </section>
        )}

        <PrivacyNote minor={minor} />

        {!minor && (
          <details className="rounded-3xl bg-surface p-5">
            <summary className="cursor-pointer font-semibold text-ink">Ai sub 18 ani și ai primit un cod de la un părinte?</summary>
            <div className="mt-4">
              <JoinFamily onJoined={family.reload} />
            </div>
          </details>
        )}
      </div>

      <InviteDialog key={inviteKey} open={inviteOpen} onClose={() => setInviteOpen(false)} />

      <Dialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        title="Rupi legătura?"
        size="sm"
        description={
          removing
            ? minor
              ? `${removing.first_name} nu va mai primi notificări când intri sau ieși din festival.`
              : `Nu vei mai primi notificări când ${removing.first_name} intră sau iese din festival.`
            : undefined
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setRemoving(null)}>
              Renunță
            </Button>
            <Button variant="danger" loading={busy} onClick={confirmRemove}>
              Rupe legătura
            </Button>
          </>
        }
      />
    </div>
  )
}
