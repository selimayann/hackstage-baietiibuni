// Owner: Denis. Brandul FICTIV. Numele și sloganul se schimbă doar aici (Art. 9.1: nimic NIBIRU).
export const BRAND = {
  name: 'VALURI',
  tagline: 'Stațiune și festival pe litoral',
  /** Logo-ul desenat de noi, în public/. */
  logo: '/logo.svg',
  /** Anul ediției fictive. */
  edition: 2027,
}

// --- Tema light/dark ---------------------------------------------------------
// Implicit urmează sistemul (prefers-color-scheme). Utilizatorul poate forța o temă,
// iar alegerea se păstrează în localStorage. CSS-ul citește atributul data-theme de pe <html>.

export type ThemeChoice = 'system' | 'light' | 'dark'
const THEME_KEY = 'valuri-theme'

export function getThemeChoice(): ThemeChoice {
  try {
    const v = localStorage.getItem(THEME_KEY)
    if (v === 'light' || v === 'dark') return v
  } catch {
    /* localStorage indisponibil (mod privat): rămânem pe sistem */
  }
  return 'system'
}

export function applyTheme(choice: ThemeChoice) {
  const root = document.documentElement
  if (choice === 'system') root.removeAttribute('data-theme')
  else root.setAttribute('data-theme', choice)
  try {
    if (choice === 'system') localStorage.removeItem(THEME_KEY)
    else localStorage.setItem(THEME_KEY, choice)
  } catch {
    /* ignorăm */
  }
}

/** Tema efectivă (rezolvă „system”). */
export function resolvedTheme(choice: ThemeChoice = getThemeChoice()): 'light' | 'dark' {
  if (choice !== 'system') return choice
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

// Aplicăm tema salvată cât mai devreme, la încărcarea modulului (evită flash-ul de temă greșită).
if (typeof document !== 'undefined') applyTheme(getThemeChoice())
