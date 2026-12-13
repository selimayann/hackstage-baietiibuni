// Comenzile spuse cu vocea pe care Helios le face pe loc, fără să mai întrebe serverul: „du-mă la hartă”,
// „deschide coșul”, „biletele mele”, „înapoi”, „taci”. Serverul (modelul, cu tool-urile lui) are nevoie de câteva
// secunde chiar și pentru o comandă simplă; astea se întâmplă în aceeași clipă în care omul a terminat de vorbit.
// Se potrivește DOAR o comandă curată („du-mă la portofel”), nu o întrebare în care apare cuvântul
// („ce autobuze sunt spre festival?” merge la server, ca până acum).

export interface LocalCommand {
  /** ce spune Helios (și ce rămâne scris în conversație); gol = nu spune nimic */
  reply: string
  /** pagina de deschis */
  path?: string
  back?: boolean
  /** se oprește din vorbit */
  stop?: boolean
  /** închide fereastra de chat */
  close?: boolean
}

/** litere mici, fără diacritice și fără punctuație: recunoașterea vocală scrie când „hartă”, când „harta” */
export function plain(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

// „du-mă la”, „deschide”, „arată-mi”, „vreau să văd”…
const VERBS = /^(?:te rog )?(?:helios )?(?:du ma|du te|mergi|hai|haide|deschide(?: mi)?|arata(?: mi)?|afiseaza(?: mi)?|vreau(?: sa (?:vad|merg|ajung|deschid))?|as vrea(?: sa (?:vad|merg|ajung))?|intra|navigheaza|sa vad|vezi|du)\b ?/
// cuvinte care nu schimbă sensul: „la”, „pe”, „pagina”, „meu”, „te rog”
const FILLER = /\b(?:la|in|pe|catre|spre|sa|pagina|pagina de|sectiunea|ecranul|cu|meu|mea|mei|mele|nostru|noastre|acum|te rog|helios|imediat|repede)\b/g

const PAGES: { re: RegExp; path: string; reply: string }[] = [
  { re: /^(?:acasa|start|prima|principala|inceput)$/, path: '/', reply: 'Pagina de start.' },
  { re: /^hart[aei]$/, path: '/harta', reply: 'Am deschis harta.' },
  { re: /^cos(?:ul|ului)?(?: de cumparaturi)?$/, path: '/cos', reply: 'Coșul dumneavoastră.' },
  { re: /^bilet(?:e|ele|ul)?$/, path: '/biletele-mele', reply: 'Biletele dumneavoastră.' },
  { re: /^portofel(?:ul)?$/, path: '/portofel', reply: 'Portofelul, imediat.' },
  { re: /^(?:prieteni|prietenii|prietenilor|gasca|gasca mea|oamenii)$/, path: '/prieteni', reply: 'Vă arăt unde sunt prietenii.' },
  { re: /^reduceri(?:le)?$/, path: '/reduceri', reply: 'Reducerile dumneavoastră.' },
  { re: /^(?:program|programul|calendar|calendarul)$/, path: '/calendar', reply: 'Programul pe zile.' },
  { re: /^(?:evenimente|evenimentele|concerte|concertele)$/, path: '/evenimente', reply: 'Toate evenimentele.' },
  { re: /^(?:autobuz|autobuze|autobuzele|autobuzul|drum|drumul|transport|transportul)$/, path: '/drum', reply: 'Autobuzele, imediat.' },
  { re: /^cazar(?:e|ea|i|ile)$/, path: '/cazare', reply: 'Cazările verificate.' },
  { re: /^notificari(?:le)?$/, path: '/notificari', reply: 'Notificările dumneavoastră.' },
  { re: /^puncte(?:le)?$/, path: '/puncte', reply: 'Punctele și recompensele.' },
  { re: /^(?:cont|contul|profil|profilul|setari|setarile)$/, path: '/cont', reply: 'Contul dumneavoastră.' },
  { re: /^famili(?:e|a)$/, path: '/familie', reply: 'Familia, imediat.' },
  { re: /^comunitate(?:a)?$/, path: '/comunitate', reply: 'Comunitatea.' },
  { re: /^(?:planete|planetele|galaxie|galaxia|toata galaxia)$/, path: '/planete', reply: 'Toată galaxia.' },
  { re: /^merch(?:ul)?$/, path: '/merch', reply: 'Merch-ul, imediat.' },
  { re: /^(?:intrebari|intrebarile|intrebari frecvente|intrebarile frecvente)$/, path: '/intrebari-frecvente', reply: 'Întrebările frecvente.' },
  { re: /^presale(?:ul)?$/, path: '/presale', reply: 'Presale-ul.' },
]

export function localCommand(text: string): LocalCommand | null {
  const said = plain(text)
  if (!said || said.split(' ').length > 7) return null

  if (/^(?:taci|stop|opreste|opreste te|gata|liniste|ajunge|destul)(?: te rog)?(?: helios)?$/.test(said)) return { reply: '', stop: true }
  if (/^(?:multumesc|mersi|multumesc mult|mersi mult|multumesc frumos)(?: helios)?$/.test(said)) return { reply: 'Cu plăcere. Sunt aici dacă mai e nevoie.' }
  if (/^(?:inapoi|du ma inapoi|mergi inapoi|pagina anterioara|intoarce te)$/.test(said)) return { reply: 'Înapoi.', back: true }
  if (/^(?:inchide|inchide te|inchide chatul|inchide fereastra|inchide conversatia|la revedere|pa)(?: helios)?$/.test(said)) return { reply: '', close: true, stop: true }

  const verb = VERBS.exec(said)
  const rest = said.slice(verb ? verb[0].length : 0).replace(FILLER, ' ').replace(/\s+/g, ' ').trim()
  // fără verb („harta”, „biletele mele”) e comandă doar dacă e scurtă: altfel poate fi începutul unei întrebări
  if (!rest || (!verb && said.split(' ').length > 2)) return null
  const page = PAGES.find((p) => p.re.test(rest))
  return page ? { reply: page.reply, path: page.path } : null
}

/** Omul a cerut să-i fie arătat ceva („arată-mi”, „du-mă”): butonul din răspuns se apasă singur. */
export function wantsToGo(text: string): boolean {
  return /\b(?:du ma|arata|deschide|afiseaza|vreau sa (?:vad|merg|ajung)|mergi|du te)\b/.test(plain(text))
}
