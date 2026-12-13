// Semnalele scurte ale lui Helios, ca omul să știe pe loc că a fost auzit, fără să se uite la ecran:
// - `listen`: două note care urcă, când începe să asculte;
// - `got`: o notă care coboară, când a primit comanda (degetul s-a ridicat).
// Sunt generate în browser (Web Audio), fără fișiere. Dacă browserul nu lasă sunetul, nu se întâmplă nimic.
let ctx: AudioContext | null = null

/** Contextul audio comun (semnalele și stratul de sunet al vocii, heliosFx.ts). null dacă browserul n-are Web Audio. */
export function audioContext(): AudioContext | null {
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    if (!ctx) {
      // pe iPhone, sunetul trecut prin Web Audio tace când telefonul e pe silențios; ca la un clip video, vocea
      // lui Helios trebuie să se audă (Safari 16.4+; în rest nu există și nu contează)
      const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
      if (session) session.type = 'playback'
      ctx = new Ctor()
    }
    if (ctx.state === 'suspended') void ctx.resume()
    return ctx
  } catch {
    return null
  }
}

function tone(ac: AudioContext, from: number, to: number, at: number, ms: number) {
  const osc = ac.createOscillator()
  const gain = ac.createGain()
  const t = ac.currentTime + at
  osc.type = 'sine'
  osc.frequency.setValueAtTime(from, t)
  osc.frequency.exponentialRampToValueAtTime(to, t + ms / 1000)
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(0.07, t + 0.012)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000)
  osc.connect(gain).connect(ac.destination)
  osc.start(t)
  osc.stop(t + ms / 1000 + 0.02)
}

export function earcon(kind: 'listen' | 'got') {
  try {
    const ac = audioContext()
    if (!ac) return
    if (kind === 'listen') {
      tone(ac, 660, 700, 0, 70)
      tone(ac, 990, 1040, 0.075, 90)
    } else {
      tone(ac, 880, 620, 0, 110)
    }
  } catch {
    /* fără sunet: restul merge la fel */
  }
}
