// Owner: Onete. Pagina de laborator a hărții 3D, doar pentru dezvoltare: aceeași hartă ca pe /harta, plus contorul de cadre. Nu intră în build.
// npm run dev -- --port 5174, apoi http://localhost:5174/src/components/places/map3d/lab.html
import { StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import '../../../index.css'
import Explorer from './Explorer'

// la editare pagina păstrează aceeași rădăcină React
const page = window as unknown as { lab?: Root }
page.lab ??= createRoot(document.getElementById('root')!)
page.lab.render(<StrictMode><Explorer debug className="h-dvh" /></StrictMode>)
