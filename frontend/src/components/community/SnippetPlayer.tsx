// Owner: Robert. Fragmentul unui sneak peek (#105): un player mic, cu sunet generat în browser (partySynth),
// pentru că nu folosim muzică reală. Se oprește singur la finalul fragmentului.
import { Pause, Play } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { PartySynth, type Track } from './partySynth'

export default function SnippetPlayer({ track }: { track: Track }) {
  const synth = useRef<PartySynth | null>(null)
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const pos = startedAt === null ? 0 : Math.min(track.duration_s, (now - startedAt) / 1000)

  useEffect(() => {
    if (startedAt === null) return
    const t = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(t)
  }, [startedAt])

  useEffect(() => {
    if (startedAt !== null && pos >= track.duration_s) {
      synth.current?.pause()
      // eslint-disable-next-line react-hooks/set-state-in-effect -- fragmentul s-a terminat
      setStartedAt(null)
    }
  }, [pos, startedAt, track.duration_s])

  useEffect(() => () => synth.current?.close(), [])

  const toggle = () => {
    if (startedAt !== null) {
      synth.current?.pause()
      setStartedAt(null)
      return
    }
    if (!synth.current) synth.current = new PartySynth()
    synth.current.play(track, 0)
    setNow(Date.now())
    setStartedAt(Date.now())
  }

  const playing = startedAt !== null
  return (
    <div className="mt-3 flex items-center gap-3 rounded-xl bg-raised p-3">
      <button type="button" onClick={toggle} className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-on-primary hover:bg-primary-hover">
        {playing ? <Pause size={20} aria-hidden="true" /> : <Play size={20} aria-hidden="true" className="ml-0.5" />}
        <span className="sr-only">{playing ? 'Oprește fragmentul' : `Ascultă fragmentul: ${track.title}`}</span>
      </button>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold">{track.title}</p>
        <div className="mt-1.5 flex items-center gap-2 text-xs tabular-nums text-muted">
          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-line" aria-hidden="true">
            <span className="block h-full rounded-full bg-primary" style={{ width: `${(100 * pos) / track.duration_s}%` }} />
          </span>
          <span>0:{String(Math.floor(playing ? pos : track.duration_s)).padStart(2, '0')}</span>
        </div>
        <p className="mt-1 text-[11px] text-muted">Fragment demonstrativ, generat în browser.</p>
      </div>
    </div>
  )
}
