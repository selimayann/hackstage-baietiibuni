// Owner: Alex. Paginile de fan (coș, checkout, bilete, portofel, puncte, reduceri, presale, revânzare)
// nu au rost pentru contul de organizator: el vede în loc un mesaj care îl trimite la uneltele lui.
import { Gauge } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button, EmptyState } from '../ui'
import { useAuth } from '../../state/AuthContext'

export default function FanOnly({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  if (user?.role !== 'organizer') return <>{children}</>
  return (
    <section className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <EmptyState
        level={1}
        icon={<Gauge className="size-7" />}
        title="Pagina asta e pentru fani"
        description="Contul de organizator nu cumpără bilete și nu are portofel sau puncte. Uneltele tale sunt în tabloul live și la reduceri."
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Button to="/organizator">Tabloul live</Button>
            <Button to="/organizator/reduceri" variant="secondary">
              Reducerile pentru fani
            </Button>
          </div>
        }
      />
    </section>
  )
}
