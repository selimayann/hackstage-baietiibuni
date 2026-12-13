// Owner: Onete. Pagina de laborator a hărții 3D, doar pentru dezvoltare: aceeași hartă ca pe /harta, plus contorul de cadre. Nu intră în build.
// npm run dev -- --port 5174, apoi http://localhost:5174/src/components/places/map3d/lab.html
import { StrictMode, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import '../../../index.css'
import Explorer from './Explorer'

// la editare pagina păstrează aceeași rădăcină React
const page = window as unknown as { lab?: Root }
page.lab ??= createRoot(document.getElementById('root')!)
function Lab() {
  const [planet, setPlanet] = useState(() => new URLSearchParams(location.search).get('planeta') ?? 'valuri')
  const [group, setGroup] = useState<string | null>(null)
  const [crowd, setCrowd] = useState(false)
  const [query, setQuery] = useState('')
  return <Explorer planet={planet} onPlanet={setPlanet} group={group} onGroup={setGroup} crowd={crowd} onCrowd={setCrowd} query={query} onQuery={setQuery} debug className="h-dvh" />
}
page.lab.render(<StrictMode><Lab /></StrictMode>)
