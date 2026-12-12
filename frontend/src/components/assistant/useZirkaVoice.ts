// Owner: Petru. Vocea lui Zirka (WAVEZ 2), doar cu ce are browserul: fără servicii plătite.
// - ascultare: SpeechRecognition (Chrome, Edge, Safari; Firefox nu are) -> textul spus;
// - rostire: speechSynthesis, în limba omului.
// Îl folosesc widget-ul de chat (butonul de microfon) și ecranul /zirka al lui Robert.
//
//   const voice = useZirkaVoice({ lang: 'ro-RO', onFinal: (text) => send(text) })
//   voice.state       'idle' | 'listening' | 'thinking' | 'speaking'
//   voice.transcript  ce aude acum (provizoriu, apoi final)
//   voice.listen() / voice.stop() / voice.speak(text) / voice.setThinking(true)
//   voice.wake        „Hei, Zirka”: ascultare continuă cât timp ecranul e deschis (startWake / stopWake)
import { useCallback, useEffect, useRef, useState } from 'react'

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

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

const WAKE = /\b(hei|hey|hai)[\s,]+zi?rka\b[\s,.!?]*/i

/** Textul de citit: fără markdown, emoji și linkuri, ca vocea să nu spună „asterisc”. */
export function speakable(text: string): string {
  return text
    .replace(/\*\*|__|[*_`#>]/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/\s+\n/g, '\n')
    .trim()
}

const ERRORS: Record<string, string> = {
  'not-allowed': 'Microfonul e blocat. Dă-i voie din bara browserului și încearcă din nou.',
  'service-not-allowed': 'Browserul nu permite recunoașterea vocală aici. Scrie-i lui Zirka.',
  'no-speech': 'N-am auzit nimic. Apasă din nou și vorbește.',
  'audio-capture': 'Nu găsesc niciun microfon.',
  network: 'Recunoașterea vocală are nevoie de internet.',
}

export function useZirkaVoice({ lang = 'ro-RO', onFinal }: { lang?: string; onFinal?: (text: string) => void } = {}) {
  const Ctor = recognitionCtor()
  const canListen = Ctor !== null
  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window

  const [state, setState] = useState<ZirkaVoiceState>('idle')
  const [transcript, setTranscript] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [wake, setWake] = useState(false)

  const rec = useRef<Recognition | null>(null)
  const wakeRef = useRef(false)
  const onFinalRef = useRef(onFinal)
  useEffect(() => {
    onFinalRef.current = onFinal
  })

  const stop = useCallback(() => {
    wakeRef.current = false
    setWake(false)
    rec.current?.abort()
    rec.current = null
    if (canSpeak) window.speechSynthesis.cancel()
    setState('idle')
  }, [canSpeak])

  const start = useCallback(
    (continuous: boolean) => {
      if (!Ctor) {
        setError('Browserul tău nu are recunoaștere vocală. Scrie-i lui Zirka (merge în Chrome, Edge și Safari).')
        return
      }
      if (canSpeak) window.speechSynthesis.cancel()
      rec.current?.abort()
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
          if (continuous) {
            // „Hei, Zirka, ...”: doar ce vine după cuvântul de trezire ajunge la Zirka
            const m = said.match(WAKE)
            if (!m) continue
            const command = said.slice((m.index ?? 0) + m[0].length).trim()
            if (command) {
              setTranscript(command)
              onFinalRef.current?.(command)
            }
          } else {
            setTranscript(said.trim())
            if (said.trim()) onFinalRef.current?.(said.trim())
          }
        }
        if (interim) setTranscript(interim.trim())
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
        if (wakeRef.current && rec.current === r) {
          try {
            r.start() // browserul oprește singur după o vreme: repornim cât timp „Hei, Zirka” e pornit
            return
          } catch {
            /* repornit prea repede; următorul onend încearcă iar */
          }
        }
        if (rec.current === r) rec.current = null
        setState((s) => (s === 'listening' ? 'idle' : s))
      }
      rec.current = r
      setError(null)
      setTranscript('')
      try {
        r.start()
        setState('listening')
      } catch {
        setError('Microfonul e deja pornit.')
      }
    },
    [Ctor, canSpeak, lang],
  )

  const listen = useCallback(() => start(false), [start])

  const startWake = useCallback(() => {
    wakeRef.current = true
    setWake(true)
    start(true)
  }, [start])

  const setThinking = useCallback((on: boolean) => setState(on ? 'thinking' : 'idle'), [])

  const speak = useCallback(
    (text: string) => {
      const clean = speakable(text)
      if (!canSpeak || !clean) {
        setState(wakeRef.current ? 'listening' : 'idle')
        return
      }
      const synth = window.speechSynthesis
      synth.cancel()
      const u = new SpeechSynthesisUtterance(clean)
      u.lang = lang
      const base = lang.slice(0, 2).toLowerCase()
      const voice = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith(base))
      if (voice) u.voice = voice
      u.onend = () => setState(wakeRef.current ? 'listening' : 'idle')
      u.onerror = () => setState(wakeRef.current ? 'listening' : 'idle')
      setState('speaking')
      synth.speak(u)
    },
    [canSpeak, lang],
  )

  // ecranul se închide: nimic nu mai ascultă și nu mai vorbește
  useEffect(
    () => () => {
      wakeRef.current = false
      rec.current?.abort()
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel()
    },
    [],
  )

  return {
    state,
    transcript,
    error,
    canListen,
    canSpeak,
    listen,
    stop,
    speak,
    setThinking,
    wake,
    startWake,
    stopWake: stop,
  }
}
