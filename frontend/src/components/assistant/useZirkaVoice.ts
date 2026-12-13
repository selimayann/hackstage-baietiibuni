// Owner: Petru. Vocea lui Helios (WAVEZ 2; fișierul și hook-ul păstrează numele vechi, #195), doar cu ce are telefonul sau browserul: fără servicii plătite.
// - ascultare: SpeechRecognition (Chrome, Edge, Safari; Firefox nu are) -> textul spus;
// - rostire: speechSynthesis, în limba omului, frază cu frază (Chrome taie o rostire lungă după ~15 s);
// - în aplicația de Android (WebView, fără Web Speech): puntea `window.WavezNative` a lui Ayan,
//   cu `listen`/`speak` și evenimentele `wavez:speech` și `wavez:spoken`. Restul hook-ului nu știe diferența.
// Îl folosesc widget-ul de chat (butonul de microfon) și ecranul /zirka al lui Robert.
//
//   const voice = useZirkaVoice({ lang: 'ro-RO', onFinal: (text) => send(text) })
//   voice.state       'idle' | 'listening' | 'thinking' | 'speaking'
//   voice.transcript  ce aude acum (provizoriu, apoi final)
//   voice.listen() / voice.stop() / voice.speak(text) / voice.setThinking(true)
//   voice.listen(true) + voice.release()  „ține apăsat ca să vorbești”: întrebarea pleacă la ridicarea degetului
//   voice.wake        „Hei, Helios”: ascultare continuă cât timp ecranul e deschis (startWake / stopWake)
//   Forma cerută de ecranul /zirka (#136): listening, speaking, interim, level (0..1 cât vorbește), listen(): boolean
import { useCallback, useEffect, useRef, useState } from 'react'
import { prepareVoice } from '../../api/client'
import { nativeApp } from '../../api/location'

export type ZirkaVoiceState = 'idle' | 'listening' | 'thinking' | 'speaking'

// Tipurile minime pentru Web Speech API (nu sunt în lib.dom).
interface RecognitionAlternative {
  transcript: string
}
interface RecognitionResult {
  isFinal: boolean
  0: RecognitionAlternative
}
interface RecognitionEvent {
  resultIndex: number
  results: ArrayLike<RecognitionResult>
}
interface Recognition {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((e: RecognitionEvent) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}
type RecognitionCtor = new () => Recognition

// Erorile punții de Android, traduse în codurile Web Speech de mai jos
const NATIVE_ERRORS: Record<string, string> = { denied: 'not-allowed', unavailable: 'service-not-allowed', 'no-speech': 'no-speech' }

/** Recunoașterea din aplicația de Android, cu aceeași formă ca SpeechRecognition. */
function nativeRecognitionCtor(): RecognitionCtor | null {
  const bridge = nativeApp()
  if (!bridge) return null
  return class NativeRecognition implements Recognition {
    lang = 'ro-RO'
    continuous = false
    interimResults = true
    onresult: Recognition['onresult'] = null
    onerror: Recognition['onerror'] = null
    onend: Recognition['onend'] = null
    private off: (() => void) | null = null

    private finish() {
      if (!this.off) return
      this.off()
      this.off = null
      // ca la Web Speech, `onend` vine după ce `start()`/`abort()` s-au întors
      window.setTimeout(() => this.onend?.(), 0)
    }

    start() {
      if (this.off) throw new Error('already started')
      const handler = (e: Event) => {
        const d = (e as CustomEvent<{ text?: string; final?: boolean; error?: string | null }>).detail ?? {}
        if (d.error) {
          this.onerror?.({ error: NATIVE_ERRORS[d.error] ?? 'network' })
          this.finish()
          return
        }
        const result = { isFinal: !!d.final, 0: { transcript: d.text ?? '' } }
        this.onresult?.({ resultIndex: 0, results: [result] })
        if (d.final) this.finish()
      }
      window.addEventListener('wavez:speech', handler)
      this.off = () => window.removeEventListener('wavez:speech', handler)
      bridge!.listen(this.lang)
    }

    stop() {
      bridge!.stopListening()
    }

    abort() {
      bridge!.stopListening()
      this.finish()
    }
  }
}

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }
  // În aplicația de Android puntea are prioritate: WebView-ul are `webkitSpeechRecognition`, dar nu merge
  // (cade imediat cu „not-allowed” sau „network”), deci Helios nu auzea nimic în aplicație.
  return nativeRecognitionCtor() ?? w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

/** Bucăți de cel mult ~220 de caractere, tăiate la final de frază, ca rostirea să nu fie oprită la jumătate. */
export function sentences(text: string, max = 220): string[] {
  const parts = text.split(/(?<=[.!?…:;])\s+|\n+/).map((s) => s.trim()).filter(Boolean)
  const out: string[] = []
  for (const s of parts) {
    const last = out.length - 1
    if (last >= 0 && out[last].length + s.length + 1 <= max) out[last] = `${out[last]} ${s}`
    else out.push(s)
  }
  return out
}

// Recunoașterea în română scrie numele în mai multe feluri: „Helios”, „Elios”, „Hellios”, „Helius”, „he lios”.
const WAKE = /\b(hei|hey|hai)[\s,]+h?e\s?l{1,2}i[ou]s\b[\s,.!?]*/i

/** Textul de citit: fără markdown, emoji și linkuri, ca vocea să nu spună „asterisc”. */
export function speakable(text: string): string {
  return text
    .replace(/\*\*|__|[*_`#>]/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/^\s*(?:[-•]|\d+[.)])\s+/gm, '') // liniuțele și numerele de listă nu se citesc
    .replace(/\s+\n/g, '\n')
    .trim()
}

/** Coada vocii de pe server: bucățile gata de pornit și textul care se adună pentru următoarea cerere. */
interface VoiceQueue {
  gen: number
  clips: { audio: HTMLAudioElement; text: string }[]
  buffer: string
  flushTimer: number | null
  loading: number
  idle: boolean
  flush: () => void
}

// ------------------------------------------------------------ vocea: naturală (el, ea) sau cea clasică (#206)
// `m` și `f` sunt vocile noi, care sună a om (serverul le alege); `c` e vocea românească de dinainte (Emil).

export type HeliosVoice = 'm' | 'f' | 'c'
const VOICE_KEY = 'helios-voce'
export const VOICE_EVENT = 'helios:voce'
/** Vocea aleasă de om, ținută pe telefon. Helios e nume masculin, deci implicit vocea masculină. */
export function heliosVoice(): HeliosVoice {
  try {
    const v = localStorage.getItem(VOICE_KEY)
    return v === 'f' || v === 'c' ? v : 'm'
  } catch {
    return 'm'
  }
}
export function setHeliosVoice(v: HeliosVoice) {
  try {
    localStorage.setItem(VOICE_KEY, v)
  } catch {
    /* fără stocare: alegerea ține până la reîncărcare */
  }
  window.dispatchEvent(new CustomEvent(VOICE_EVENT, { detail: v }))
}

/** Vocea aleasă, urmărită: toate locurile cu Helios se schimbă odată. */
export function useHeliosVoice(): HeliosVoice {
  const [v, setV] = useState<HeliosVoice>(heliosVoice)
  useEffect(() => {
    const on = () => setV(heliosVoice())
    window.addEventListener(VOICE_EVENT, on)
    return () => window.removeEventListener(VOICE_EVENT, on)
  }, [])
  return v
}

// speechSynthesis nu spune genul vocii: îl ghicim după nume (Windows, Android, iOS, macOS, Chrome)
const MALE = /\b(emil|andrei|stefan|ștefan|daniel|mihai|george|paul|david|mark|guy|ryan|thomas|jorge|diego|male|bărbat|man)\b|ro-ro-x-[a-z]*-?m/i
const FEMALE = /\b(alina|ioana|carmen|sara|maria|elena|zira|aria|jenny|samantha|karen|female|femeie|woman|google)\b|ro-ro-x-[a-z]*-?f/i
// vocile „Natural” / „Online” (Edge), „Neural”, „Enhanced” / „Premium” (Apple) sună mult mai bine
const QUALITY = /natural|online|neural|enhanced|premium|wavenet/i

/** Cea mai bună voce pentru limbă și gen. `exact` = a găsit chiar genul cerut (altfel schimbăm tonul). */
export function pickVoice(list: SpeechSynthesisVoice[], lang: string, want: HeliosVoice): { voice?: SpeechSynthesisVoice; exact: boolean } {
  const base = lang.slice(0, 2).toLowerCase()
  const same = list.filter((v) => v.lang.toLowerCase().replace('_', '-') === lang.toLowerCase())
  const pool = same.length ? same : list.filter((v) => v.lang.toLowerCase().startsWith(base))
  if (!pool.length) return { exact: false }
  const gender = want === 'f' ? FEMALE : MALE
  const score = (v: SpeechSynthesisVoice) => (gender.test(v.name) ? 4 : 0) + (QUALITY.test(v.name) ? 2 : 0) + (v.localService ? 0 : 1)
  const voice = [...pool].sort((a, b) => score(b) - score(a))[0]
  return { voice, exact: gender.test(voice.name) }
}

// După atâta liniște de la ultimul cuvânt recunoscut, întrebarea pleacă (apăsat o dată pe microfon, fără ținut apăsat).
const QUIET_MS = 1100
// După ridicarea degetului de pe „ține apăsat”, atât mai așteptăm textul final al browserului.
const RELEASE_MS = 450

// ------------------------------------------------------------ sunetul deblocat la prima atingere
// Pe telefon (mai ales iPhone), un <audio> pornește din cod doar dacă a mai fost pornit o dată chiar din atingerea
// omului; la fel speechSynthesis. Vocea lui Helios vine însă după răspunsul serverului, departe de atingere, deci
// telefonul o bloca, iar vocea browserului de rezervă la fel: Helios răspundea în tăcere. La fiecare atingere
// pornim, fără sunet, câteva playere și vocea browserului; Helios le folosește apoi pe ele.
const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='
const POOL_SIZE = 4
const pool: HTMLAudioElement[] = []
let synthPrimed = false

function unlockAudio() {
  if (typeof Audio === 'undefined') return
  while (pool.length < POOL_SIZE) {
    const a = new Audio()
    a.src = SILENCE
    a.play().then(() => a.pause(), () => {}) // în atingere: de acum playerul pornește și din cod
    pool.push(a)
  }
  if (!synthPrimed && !nativeApp() && 'speechSynthesis' in window) {
    synthPrimed = true
    const u = new SpeechSynthesisUtterance(' ')
    u.volume = 0
    window.speechSynthesis.speak(u)
  }
}

/** Un player deblocat, dacă mai e unul liber; altfel unul nou (pe desktop merge oricum). */
function takeAudio(url: string): HTMLAudioElement {
  const a = pool.shift() ?? new Audio()
  a.src = url
  a.preload = 'auto'
  return a
}

/** Playerul a terminat: se întoarce în rezervă, încă deblocat. */
function giveBack(a: HTMLAudioElement) {
  a.onended = null
  a.onerror = null
  a.pause()
  a.removeAttribute('src')
  a.load()
  if (pool.length < POOL_SIZE) pool.push(a)
}

if (typeof document !== 'undefined') {
  for (const ev of ['touchend', 'click', 'keydown'] as const) document.addEventListener(ev, unlockAudio, { capture: true, passive: true })
}

const ERRORS: Record<string, string> = {
  'not-allowed': 'Microfonul e blocat. Dă-i voie din bara browserului și încearcă din nou.',
  'service-not-allowed': 'Browserul nu permite recunoașterea vocală aici. Scrie-i lui Helios.',
  'no-speech': 'N-am auzit nimic. Apasă din nou și vorbește.',
  'audio-capture': 'Nu găsesc niciun microfon.',
  network: 'Recunoașterea vocală are nevoie de internet.',
}

export function useZirkaVoice({
  lang = 'ro-RO',
  onFinal,
  instant,
}: {
  lang?: string
  onFinal?: (text: string) => void
  /** true pentru un text care e o comandă făcută pe loc: la ridicarea degetului pleacă imediat, fără nicio așteptare */
  instant?: (text: string) => boolean
} = {}) {
  const Ctor = recognitionCtor()
  const canListen = Ctor !== null
  const bridge = nativeApp()
  const canSpeak = !!bridge || (typeof window !== 'undefined' && 'speechSynthesis' in window)
  const canSpeakServer = typeof Audio !== 'undefined'

  const [state, setState] = useState<ZirkaVoiceState>('idle')
  const stateRef = useRef<ZirkaVoiceState>('idle')
  useEffect(() => {
    stateRef.current = state
  }, [state])
  const [transcript, setTranscript] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [wake, setWake] = useState(false)
  const [interim, setInterim] = useState('')
  const [level, setLevel] = useState(0)
  const levelTimer = useRef<number | null>(null)

  const rec = useRef<Recognition | null>(null)
  const wakeRef = useRef(false)
  const onFinalRef = useRef(onFinal)
  const instantRef = useRef(instant)
  const voices = useRef<SpeechSynthesisVoice[]>([])

  // Chrome dă lista de voci abia după `voiceschanged`: o ținem minte din timp, ca prima rostire să aibă voce română
  useEffect(() => {
    if (bridge || typeof window === 'undefined' || !('speechSynthesis' in window)) return
    const load = () => {
      voices.current = window.speechSynthesis.getVoices()
    }
    load()
    window.speechSynthesis.addEventListener('voiceschanged', load)
    return () => window.speechSynthesis.removeEventListener('voiceschanged', load)
  }, [bridge])

  // Fiecare rostire are un număr. Evenimentele unei rostiri oprite (onerror „interrupted” după cancel,
  // `wavez:spoken` întârziat) nu mai schimbă starea: altfel ascultarea pornită peste voce (#157) cădea pe „idle”.
  const speechGen = useRef(0)
  // Chrome pierde `onend` dacă utterance-ul nu mai e ținut de nimeni (garbage collector): le ținem aici
  const utterances = useRef<SpeechSynthesisUtterance[]>([])
  const watchdog = useRef<number | null>(null)
  /** true cât timp vocea încă vorbea când a fost oprită: ascultarea pornește puțin mai târziu, ca să nu-și prindă coada */
  const wasSpeaking = () =>
    (!!audio.current && !audio.current.paused) ||
    (bridge ? stateRef.current === 'speaking' : typeof window !== 'undefined' && 'speechSynthesis' in window && (window.speechSynthesis.speaking || window.speechSynthesis.pending))

  // vocea de pe server (Emil / Alina): MP3-ul care se aude acum și textul care așteaptă după el
  const audio = useRef<HTMLAudioElement | null>(null)
  const voiceQueue = useRef<VoiceQueue>({ gen: -1, clips: [], buffer: '', flushTimer: null, loading: 0, idle: false, flush: () => {} })
  // a căzut vocea de pe server: un minut citește browserul, apoi se încearcă iar (o sughițare a rețelei
  // nu mai lasă vocea robotică a telefonului pentru tot restul sesiunii)
  const serverDownUntil = useRef(0)

  const cancelSpeech = useCallback(() => {
    speechGen.current++
    if (audio.current) {
      giveBack(audio.current)
      audio.current = null
    }
    const q = voiceQueue.current
    if (q.flushTimer !== null) window.clearTimeout(q.flushTimer)
    for (const c of q.clips) giveBack(c.audio)
    voiceQueue.current = { ...q, gen: -1, clips: [], buffer: '', flushTimer: null }
    if (levelTimer.current !== null) window.clearInterval(levelTimer.current)
    levelTimer.current = null
    if (watchdog.current !== null) window.clearInterval(watchdog.current)
    watchdog.current = null
    utterances.current = []
    setLevel(0)
    if (bridge) bridge.stopSpeaking()
    else if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel()
  }, [bridge])
  useEffect(() => {
    onFinalRef.current = onFinal
    instantRef.current = instant
  })

  // ce s-a auzit până acum în ascultarea curentă (provizoriu) și dacă întrebarea a plecat deja spre Helios
  const heard = useRef({ text: '', sent: false })
  const settle = useRef<number | null>(null)
  /** Trimite ce s-a auzit până acum, fără să mai aștepte rezultatul final al browserului, și închide ascultarea. */
  const sendHeard = useCallback((r: Recognition) => {
    const text = heard.current.text
    if (heard.current.sent || !text) return
    heard.current = { text: '', sent: true }
    setTranscript(text)
    setInterim('')
    if (levelTimer.current !== null) window.clearInterval(levelTimer.current)
    levelTimer.current = null
    setLevel(0)
    try {
      r.abort()
    } catch {
      /* se oprise deja */
    }
    if (rec.current === r) rec.current = null
    setState((s) => (s === 'listening' ? 'idle' : s))
    onFinalRef.current?.(text)
  }, [])

  const stop = useCallback(() => {
    if (settle.current !== null) window.clearTimeout(settle.current)
    settle.current = null
    wakeRef.current = false
    setWake(false)
    rec.current?.abort()
    rec.current = null
    cancelSpeech()
    setInterim('')
    setState('idle')
  }, [cancelSpeech])

  const start = useCallback(
    (continuous: boolean, hold = false): boolean => {
      if (!Ctor) {
        setError('Browserul tău nu are recunoaștere vocală. Scrie-i lui Helios (merge în Chrome, Edge și Safari).')
        return false
      }
      const delay = wasSpeaking() ? 200 : 0 // Helios vorbea: o oprim și ascultăm după ce s-a stins
      cancelSpeech()
      rec.current?.abort()
      heard.current = { text: '', sent: false }
      if (settle.current !== null) window.clearTimeout(settle.current)
      settle.current = null
      // browserul nu dă volumul microfonului: soarele și barele bat la fiecare cuvânt recunoscut, apoi se liniștesc
      levelTimer.current = window.setInterval(() => setLevel((l) => (l < 0.03 ? 0 : l * 0.82)), 80)
      const r = new Ctor()
      r.lang = lang
      r.continuous = continuous
      r.interimResults = true
      r.onresult = (e) => {
        let interim = ''
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const res = e.results[i]
          const said = res[0].transcript
          if (!res.isFinal) {
            interim += said
            continue
          }
          if (!continuous && heard.current.sent) continue // întrebarea a plecat deja (vezi `release`)
          if (continuous) {
            // „Hei, Helios, ...”: doar ce vine după cuvântul de trezire ajunge la el
            const m = said.match(WAKE)
            if (!m) continue
            const command = said.slice((m.index ?? 0) + m[0].length).trim()
            if (command) {
              setTranscript(command)
              onFinalRef.current?.(command)
            }
          } else {
            setTranscript(said.trim())
            setInterim('')
            heard.current = { text: '', sent: true }
            if (said.trim()) onFinalRef.current?.(said.trim())
          }
        }
        setInterim(interim.trim())
        if (interim) {
          setTranscript(interim.trim())
          setLevel(0.55 + Math.random() * 0.45)
          if (!continuous) heard.current.text = interim.trim()
          // cât ține apăsat, omul hotărăște când a terminat (ridică degetul); altfel hotărâm noi, după liniște
          if (!continuous && !hold) {
            // omul a tăcut: nu mai așteptăm ca browserul să hotărască singur că a terminat (durează 1–2 secunde în plus)
            if (settle.current !== null) window.clearTimeout(settle.current)
            settle.current = window.setTimeout(() => {
              settle.current = null
              if (rec.current === r) sendHeard(r)
            }, QUIET_MS)
          }
        }
      }
      r.onerror = (e) => {
        if (e.error === 'aborted') return
        if (wakeRef.current && e.error === 'no-speech') return // în ascultarea continuă, liniștea e normală
        setError(ERRORS[e.error] ?? 'Microfonul n-a mers. Încearcă din nou sau scrie.')
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
          wakeRef.current = false
          setWake(false)
        }
      }
      r.onend = () => {
        if (rec.current === r && !wakeRef.current) {
          if (levelTimer.current !== null) window.clearInterval(levelTimer.current)
          levelTimer.current = null
          setLevel(0)
        }
        if (wakeRef.current && rec.current === r) {
          try {
            r.start() // browserul oprește singur după o vreme: repornim cât timp „Hei, Helios” e pornit
            return
          } catch {
            /* repornit prea repede; următorul onend încearcă iar */
          }
        }
        // sfârșitul unei ascultări vechi (oprită ca să pornească alta) vine cu întârziere: nu are voie să oprească
        // starea „ascultă” a celei noi
        if (rec.current !== r) return
        rec.current = null
        setState((s) => (s === 'listening' ? 'idle' : s))
      }
      rec.current = r
      setError(null)
      setTranscript('')
      const go = () => {
        if (rec.current !== r) return // între timp s-a apăsat stop sau a pornit altă ascultare
        try {
          r.start()
        } catch {
          setError('Microfonul e deja pornit. Mai apasă o dată.')
          rec.current = null
          setState('idle')
        }
      }
      setState('listening')
      if (delay) window.setTimeout(go, delay)
      else {
        try {
          r.start()
        } catch {
          setError('Microfonul e deja pornit. Mai apasă o dată.')
          rec.current = null
          setState('idle')
          return false
        }
      }
      return true
    },
    [Ctor, cancelSpeech, lang, sendHeard],
  )

  /** `hold`: ascultă cât ține omul apăsat (întrebarea pleacă la `release`), nu până tace. */
  const listen = useCallback((hold = false): boolean => start(false, hold), [start])

  /**
   * „Ține apăsat ca să vorbești”: degetul s-a ridicat, deci întrebarea e gata. `stop()` (nu `abort()`) cere textul final,
   * dar browserul îl mai rumegă uneori o secundă: dacă nu vine în RELEASE_MS, pleacă ce s-a auzit până atunci.
   */
  const release = useCallback(() => {
    if (wakeRef.current) return
    const r = rec.current
    if (!r) return
    // „du-mă la hartă” e deja clar din ce s-a auzit: nu mai așteptăm nimic
    if (heard.current.text && instantRef.current?.(heard.current.text)) return sendHeard(r)
    try {
      r.stop()
    } catch {
      /* recunoașterea se oprise deja */
    }
    if (settle.current !== null) window.clearTimeout(settle.current)
    settle.current = window.setTimeout(() => {
      settle.current = null
      if (rec.current === r) sendHeard(r)
    }, RELEASE_MS)
  }, [sendHeard])

  const startWake = useCallback(() => {
    wakeRef.current = true
    setWake(true)
    start(true)
  }, [start])

  const setThinking = useCallback((on: boolean) => setState(on ? 'thinking' : 'idle'), [])

  const speakLocal = useCallback(
    (text: string, append = false) => {
      const clean = speakable(text)
      // `append`: se adaugă la ce spune acum (răspunsul citit pe bucăți, cât vine), fără să-l oprească
      if (append && stateRef.current === 'speaking' && !bridge && clean && utterances.current.length) {
        const synth = window.speechSynthesis
        const last = utterances.current[utterances.current.length - 1]
        const finish = last.onend
        last.onend = null
        last.onerror = null
        const parts = sentences(clean)
        parts.forEach((part, k) => {
          const u = new SpeechSynthesisUtterance(part)
          u.lang = last.lang
          if (last.voice) u.voice = last.voice
          u.rate = last.rate
          u.pitch = last.pitch
          if (k === parts.length - 1) {
            u.onend = finish
            u.onerror = finish
          }
          utterances.current.push(u)
          synth.speak(u)
        })
        return
      }
      let gen = speechGen.current
      const done = () => {
        if (gen !== speechGen.current) return // rostire oprită între timp: starea e deja a altcuiva
        speechGen.current++
        utterances.current = []
        if (watchdog.current !== null) window.clearInterval(watchdog.current)
        watchdog.current = null
        if (levelTimer.current !== null) window.clearInterval(levelTimer.current)
        levelTimer.current = null
        setLevel(0)
        setState(wakeRef.current ? 'listening' : 'idle')
      }
      if (!canSpeak || !clean) {
        done()
        return
      }
      cancelSpeech()
      gen = speechGen.current
      // nici speechSynthesis, nici puntea nu dau volumul: îl aproximăm cu pulsuri care scad lin
      const pulse = () => setLevel(0.6 + Math.random() * 0.4)
      const startLevel = (auto: boolean) => {
        if (levelTimer.current !== null) window.clearInterval(levelTimer.current)
        setLevel(0.5)
        let tick = 0
        levelTimer.current = window.setInterval(() => {
          tick++
          if (auto && tick % 3 === 0) pulse()
          else setLevel((l) => Math.max(0.15, l * 0.85))
        }, 80)
      }
      setState('speaking')

      if (bridge) {
        const onSpoken = () => {
          window.removeEventListener('wavez:spoken', onSpoken)
          done()
        }
        window.addEventListener('wavez:spoken', onSpoken)
        startLevel(true)
        if (bridge.speakAs) bridge.speakAs(clean, lang, heliosVoice() === 'f' ? 'f' : 'm')
        else bridge.speak(clean, lang) // aplicație instalată înainte de alegerea vocii
        return
      }

      const synth = window.speechSynthesis
      const list = voices.current.length ? voices.current : synth.getVoices()
      const want = heliosVoice()
      const { voice, exact } = pickVoice(list, lang, want)
      // n-am găsit genul cerut: aceeași voce, cu tonul mai jos sau mai sus
      const pitch = exact ? 1 : want === 'f' ? 1.15 : 0.8
      const parts = sentences(clean)
      utterances.current = []
      parts.forEach((part, k) => {
        const u = new SpeechSynthesisUtterance(part)
        u.lang = lang
        if (voice) u.voice = voice
        u.rate = 1
        u.pitch = pitch
        u.onboundary = pulse
        if (k === 0) u.onstart = () => startLevel(false)
        if (k === parts.length - 1) {
          u.onend = done
          u.onerror = done
        }
        utterances.current.push(u)
        synth.speak(u) // browserul le pune la coadă și le spune una după alta
      })
      // plasa de siguranță: dacă `onend` nu vine (bug Chrome), după ce coada s-a golit starea revine singură
      let quiet = 0
      watchdog.current = window.setInterval(() => {
        quiet = synth.speaking || synth.pending ? 0 : quiet + 1
        if (quiet >= 3) done()
      }, 400)
    },
    [bridge, canSpeak, cancelSpeech, lang],
  )

  /**
   * Helios vorbește cu vocea naturală de pe server (Emil sau Alina, după alegerea omului). MP3-ul vine cât se
   * generează, deci începe după 1–2 secunde. `append` pune textul la coadă: ce vine în același moment pleacă
   * într-o singură cerere, care începe să se genereze imediat, cât încă vorbește (fără pauză între bucăți).
   * Dacă serverul nu dă voce, citește browserul, ca înainte.
   */
  const speakServer = useCallback(
    (text: string, append = false) => {
      const clean = speakable(text)
      if (Date.now() < serverDownUntil.current || !clean || !canSpeakServer) return speakLocal(text, append)
      const q = voiceQueue.current
      if (append && stateRef.current === 'speaking' && q.gen === speechGen.current) {
        q.buffer = `${q.buffer} ${clean}`.trim()
        if (q.flushTimer === null) q.flushTimer = window.setTimeout(q.flush, 60)
        return
      }
      cancelSpeech()
      const gen = speechGen.current
      const next: VoiceQueue = { gen, clips: [], buffer: '', flushTimer: null, loading: 0, idle: false, flush: () => {} }
      voiceQueue.current = next
      setState('speaking')
      if (levelTimer.current !== null) window.clearInterval(levelTimer.current)
      let tick = 0
      levelTimer.current = window.setInterval(() => {
        tick++
        const playing = audio.current && !audio.current.paused
        setLevel((l) => (playing && tick % 3 === 0 ? 0.6 + Math.random() * 0.4 : Math.max(playing ? 0.2 : 0, l * 0.85)))
      }, 80)
      const alive = () => gen === speechGen.current
      const finish = () => {
        if (!alive()) return
        speechGen.current++
        audio.current = null
        if (levelTimer.current !== null) window.clearInterval(levelTimer.current)
        levelTimer.current = null
        setLevel(0)
        setState(wakeRef.current ? 'listening' : 'idle')
      }
      // n-a mers vocea de pe server: browserul citește ce n-a apucat să se audă
      const fallback = (rest: string, broken: boolean) => {
        if (!alive()) return
        if (broken) serverDownUntil.current = Date.now() + 60_000
        const left = [rest, ...next.clips.map((c) => c.text), next.buffer].join(' ').trim()
        for (const c of next.clips) giveBack(c.audio)
        next.clips = []
        next.buffer = ''
        audio.current = null
        speakLocal(left)
      }
      const playNext = () => {
        if (!alive()) return
        const clip = next.clips.shift()
        if (!clip) {
          if (next.loading || next.buffer) next.idle = true // urmează o bucată: pornește singură când e gata
          else finish()
          return
        }
        next.idle = false
        audio.current = clip.audio
        clip.audio.onended = () => {
          giveBack(clip.audio)
          playNext()
        }
        clip.audio.onerror = () => fallback(clip.text, true)
        clip.audio.play().catch(() => fallback(clip.text, false)) // browserul n-a lăsat sunetul să pornească
      }
      // cere vocea pentru `t` și o pune la coadă; MP3-ul începe să se încarce imediat
      const enqueue = async (t: string) => {
        next.loading++
        let url: string | null = null
        try {
          url = (await prepareVoice(t, heliosVoice(), lang.slice(0, 2))).url
        } catch {
          next.loading--
          return fallback(t, true)
        }
        next.loading--
        if (!alive()) return
        if (!url) return fallback(t, false) // limba n-are voce pe server
        const a = takeAudio(url)
        next.clips.push({ audio: a, text: t })
        if (!audio.current || next.idle) playNext()
      }
      next.flush = () => {
        next.flushTimer = null
        const t = next.buffer
        next.buffer = ''
        if (t && alive()) void enqueue(t)
      }
      void enqueue(clean)
    },
    [cancelSpeech, canSpeakServer, lang, speakLocal],
  )

  // ecranul se închide: nimic nu mai ascultă și nu mai vorbește
  useEffect(
    () => () => {
      wakeRef.current = false
      if (settle.current !== null) window.clearTimeout(settle.current)
      rec.current?.abort()
      cancelSpeech()
    },
    [cancelSpeech],
  )

  return {
    state,
    listening: state === 'listening',
    speaking: state === 'speaking',
    interim,
    level,
    transcript,
    error,
    canListen,
    canSpeak,
    listen,
    release,
    stop,
    speak: speakServer,
    setThinking,
    wake,
    startWake,
    stopWake: stop,
  }
}
