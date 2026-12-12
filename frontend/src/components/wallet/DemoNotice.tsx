// Owner: Alex. Bandă care spune clar că pagina rulează pe date de probă (backend-ul zonei nu e gata).
import { FlaskConical } from 'lucide-react'

export default function DemoNotice() {
  return (
    <p className="mb-4 flex items-center gap-2 rounded-2xl bg-warning-soft px-4 py-2 text-xs text-warning">
      <FlaskConical className="size-4 shrink-0" aria-hidden /> Date de probă: serverul nu are încă această parte. Nimic nu se salvează.
    </p>
  )
}
