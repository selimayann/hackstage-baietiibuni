// Owner: Robert. Vocea pentru ecranul lui Zirka, varianta de rezervă din browser (Web Speech API).
// Vocea „adevărată” și conversația le face Petru, într-un hook din components/assistant (cerut prin issue);
// când apare, ecranul /zirka îl folosește pe al lui în locul acestuia. Interfața e aceeași: listen(), speak(), stop().
import { useCallback, useEffect, useRef, useState } from 'react'

type Rec = {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onend: (() => void) | null
  onerror: ((e: { error: string }) => void) | null
  start: () => void
  stop: () => void
}

const Recognition = (): (new () => Rec) | null => {
  const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export function useVoice({ lang = 'ro-RO', onFinal }: { lang?: string; onFinal: (text: string) => void }) {
  const [listening, setListening] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const [interim, setInterim] = useState('')
  const [level, setLevel] = useState(0)
  const rec = useRef<Rec | null>(null)
  const canListen = !!Recognition()
  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window

  const listen = useCallback(() => {
    const R = Recognition()
    if (!R) return false
    window.speechSynthesis?.cancel()
    const r = new R()
    r.lang = lang
    r.interimResults = true
    r.continuous = false
    r.onresult = (e) => {
      const res = Array.from(e.results)
      const text = res.map((x) => x[0].transcript).join(' ')
      setInterim(text)
      if (res.every((x) => x.isFinal)) onFinal(text.trim())
    }
    r.onend = () => setListening(false)
    r.onerror = () => setListening(false)
    rec.current = r
    setInterim('')
    setListening(true)
    r.start()
    return true
  }, [lang, onFinal])

  const stop = useCallback(() => {
    rec.current?.stop()
    window.speechSynthesis?.cancel()
    setListening(false)
    setSpeaking(false)
  }, [])

  const speak = useCallback((text: string) => {
    if (!canSpeak || !text) return
    const u = new SpeechSynthesisUtterance(text.replace(/[*_#`>]/g, '').slice(0, 600))
    u.lang = lang
    u.onstart = () => setSpeaking(true)
    u.onend = () => { setSpeaking(false); setLevel(0) }
    // volumul nu se poate măsura la vocea din browser: animăm sfera după cuvinte
    u.onboundary = () => setLevel(0.4 + Math.random() * 0.6)
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(u)
  }, [canSpeak, lang])

  useEffect(() => () => { rec.current?.stop(); window.speechSynthesis?.cancel() }, [])

  return { canListen, canSpeak, listening, speaking, interim, level, listen, stop, speak }
}
