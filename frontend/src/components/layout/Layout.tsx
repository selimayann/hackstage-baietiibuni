// Owner: Denis. Task: docs/team/denis.md
// Header, footer și locul unde e montat asistentul (componenta e a lui Petru).
import { Link, Outlet } from 'react-router-dom'
import { BRAND } from '../../brand'
import AssistantWidget from '../assistant/AssistantWidget'

export default function Layout() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex items-center justify-between border-b p-4">
        <Link to="/" className="text-xl font-bold">{BRAND.name}</Link>
        <nav className="flex gap-4 text-sm">
          <Link to="/evenimente">Evenimente</Link>
          <Link to="/calendar">Calendar</Link>
          <Link to="/harta">Hartă</Link>
          <Link to="/cos">Coș</Link>
        </nav>
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
      <footer className="border-t p-4 text-sm opacity-70">{BRAND.name}: proiect de hackathon, date fictive.</footer>
      <AssistantWidget />
    </div>
  )
}
