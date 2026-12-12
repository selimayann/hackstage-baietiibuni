// Owner: Denis. Dacă o pagină crapă, arătăm un mesaj prietenos în loc de ecran alb.
// Header-ul și footer-ul rămân, deci omul poate naviga mai departe (important la demo).
import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Button, ErrorState } from '../ui'

type Props = {
  children: ReactNode
  /** Ce afișăm în loc (implicit: mesajul de eroare pe toată pagina). `null` = nimic. */
  fallback?: ReactNode
}
type State = { error: Error | null }

export default class PageErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Doar în consolă: fără servicii de raportare externe (fără trackere).
    console.error('[VALURI] Pagina a crăpat:', error, info.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    if (this.props.fallback !== undefined) return this.props.fallback
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <ErrorState
          title="Pagina asta n-a mers"
          description="Am întâmpinat o problemă la afișare. Poți încerca din nou sau poți merge pe altă pagină din meniu."
          error={import.meta.env.DEV ? this.state.error : undefined}
          onRetry={() => this.setState({ error: null })}
        />
        <div className="mt-6 flex justify-center">
          <Button variant="secondary" to="/">
            Înapoi acasă
          </Button>
        </div>
      </div>
    )
  }
}
