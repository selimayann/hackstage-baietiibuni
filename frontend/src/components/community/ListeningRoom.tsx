// Owner: Robert. Task: docs/team/robert.md, „WAVEZ” P3 (12). Camera de listening party:
// înainte de start, numărătoare; în timpul ei, „Ascultă acum”, cu toată lumea la aceeași piesă și secundă
// (poziția se calculează din ora de start) și chat live; după final, reluarea, de la prima piesă.
import { Pause, Play, Radio, Volume2, VolumeX } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Dialog } from '../ui'
import Comments from './Comments'
import { PartySynth, albumLength, partyState, positionAt, type PartyPost } from './partySynth'

const pad = (n: number) => String(Math.floor(n)).padStart(2, '0')
const mmss = (s: number) => `${pad(s / 60)}:${pad(s % 60)}`

export default function ListeningRoom({ post, open, onClose, onCommented }: {
  post: PartyPost
  open: boolean
  onClose: () => void
  onCommented: () => void
}) {
  const [now, setNow] = useState(() => Date.now())
  const { tracks, elapsed, phase } = partyState(post, now)
  // la reluare, fiecare ascultă de la început, din momentul în care apasă
  const [replayFrom, setReplayFrom] = useState<number | null>(null)
  const [playing, setPlaying] = useState(false)
  const [muted, setMuted] = useState(false)
  const synth = useRef<PartySynth | null>(null)
  const playingIndex = useRef(-1)
  const canvas = useRef<HTMLCanvasElement>(null)

  const listenElapsed = phase === 'over' ? (replayFrom === null ? 0 : (now - replayFrom) / 1000) : elapsed
  const pos = positionAt(tracks, listenElapsed)
  const audible = playing && (phase === 'live' || (phase === 'over' && replayFrom !== null)) && pos !== null

  useEffect(() => {
    if (!open) return
    const t = window.setInterval(() => setNow(Date.now()), 500)
    return () => window.clearInterval(t)
  }, [open])

  // pornește piesa potrivită și trece singur la următoarea
  useEffect(() => {
    if (!audible || !pos || !synth.current) return
    if (playingIndex.current !== pos.index) {
      playingIndex.current = pos.index
      synth.current.play(tracks[pos.index], pos.offset)
    }
  }, [audible, pos, tracks])

  useEffect(() => {
    if (!audible && synth.current && playingIndex.current !== -1) {
      synth.current.pause()
      playingIndex.current = -1
    }
  }, [audible])

  useEffect(() => {
    if (synth.current) synth.current.volume = muted ? 0 : 0.5
  }, [muted])

  // închiderea camerei oprește sunetul
  useEffect(() => {
    if (open) return
    synth.current?.close()
    synth.current = null
    playingIndex.current = -1
    // eslint-disable-next-line react-hooks/set-state-in-effect -- resetăm camera când se închide
    setPlaying(false)
  }, [open])
  useEffect(() => () => synth.current?.close(), [])

  // egalizatorul: bare după analizor; static când omul cere mai puțină mișcare
  useEffect(() => {
    const c = canvas.current
    if (!audible || !c || !synth.current) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const an = synth.current.analyser
    const data = new Uint8Array(an.frequencyBinCount)
    const g = c.getContext('2d')!
    let raf = 0
    const draw = () => {
      an.getByteFrequencyData(data)
      g.clearRect(0, 0, c.width, c.height)
      const n = 24
      const w = c.width / n
      for (let i = 0; i < n; i++) {
        const v = data[i + 1] / 255
        g.fillStyle = i % 3 === 0 ? '#22d3ee' : '#fbbf24'
        g.fillRect(i * w + 2, c.height - v * c.height, w - 4, v * c.height)
      }
      raf = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(raf)
  }, [audible])

  const listen = () => {
    if (!synth.current) synth.current = new PartySynth()
    if (phase === 'over' && replayFrom === null) setReplayFrom(Date.now())
    playingIndex.current = -1
    setPlaying(true)
  }
  const stop = () => setPlaying(false)

  const left = -elapsed
  const total = albumLength(tracks)
  const status =
    phase === 'waiting' ? 'Sala de așteptare' : phase === 'live' ? 'Live acum' : replayFrom !== null && pos ? 'Reluare' : 'S-a încheiat'

  return (
    <Dialog open={open} onClose={onClose} size="lg" title={post.title}
      description={<span className="flex items-center gap-2"><Radio size={15} aria-hidden="true" className={phase === 'live' ? 'text-danger' : 'text-link'} /> {status} · {post.artist_name}</span>}>
      <div className="space-y-5">
        {phase === 'waiting' ? (
          <div className="rounded-2xl bg-raised p-6 text-center">
            <p className="text-sm text-muted">Începem împreună peste</p>
            <p className="mt-1 font-display text-5xl tabular-nums">
              {left >= 86400 && <>{Math.floor(left / 86400)}z </>}{pad((left / 3600) % 24)}:{pad((left / 60) % 60)}:{pad(left % 60)}
            </p>
            <p className="mt-2 text-sm text-muted">Lasă fereastra deschisă. La start apeși „Ascultă acum” și auzi aceeași piesă, în același moment, ca toți ceilalți din cameră.</p>
          </div>
        ) : (
          <div className="rounded-2xl bg-raised p-5">
            <div className="flex items-center gap-4">
              <button type="button" onClick={audible ? stop : listen} disabled={phase === 'over' && replayFrom !== null && !pos}
                className="grid size-14 shrink-0 place-items-center rounded-full bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-50">
                {audible ? <Pause size={26} aria-hidden="true" /> : <Play size={26} aria-hidden="true" className="ml-0.5" />}
                <span className="sr-only">{audible ? 'Oprește sunetul' : phase === 'over' ? 'Ascultă reluarea' : 'Ascultă acum'}</span>
              </button>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold uppercase tracking-wider text-muted">
                  {pos ? `Piesa ${pos.index + 1} din ${tracks.length}` : 'Albumul s-a terminat'}
                </p>
                <p className="truncate text-lg font-black">{pos ? tracks[pos.index].title : 'Mulțumim că ați ascultat împreună'}</p>
                {pos && (
                  <div className="mt-2 flex items-center gap-2 text-xs tabular-nums text-muted">
                    <span>{mmss(pos.offset)}</span>
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-line" aria-hidden="true">
                      <span className="block h-full rounded-full bg-primary" style={{ width: `${(100 * pos.offset) / tracks[pos.index].duration_s}%` }} />
                    </span>
                    <span>{mmss(tracks[pos.index].duration_s)}</span>
                  </div>
                )}
              </div>
              {audible && (
                <button type="button" onClick={() => setMuted((m) => !m)} aria-pressed={muted} className="grid size-11 shrink-0 place-items-center rounded-full border border-line-strong hover:border-ink">
                  {muted ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
                  <span className="sr-only">{muted ? 'Pornește sunetul' : 'Fără sunet'}</span>
                </button>
              )}
            </div>
            <canvas ref={canvas} width={480} height={56} aria-hidden="true" className={`mt-4 h-14 w-full ${audible ? '' : 'hidden'}`} />
            {!audible && (
              <p className="mt-3 text-sm text-muted">
                {phase === 'live'
                  ? 'Apasă „Ascultă acum” ca să intri: auzi exact ce aud și ceilalți din cameră, în același moment.'
                  : 'Live-ul s-a încheiat. Poți asculta reluarea de la prima piesă.'}
              </p>
            )}
            <p className="mt-3 text-xs text-muted">Sunet demonstrativ, generat în browser: proiect de hackathon, fără muzică reală.</p>
          </div>
        )}

        <details className="rounded-2xl border border-line p-4">
          <summary className="cursor-pointer text-sm font-bold">Lista de piese · {mmss(total)}</summary>
          <ol className="mt-3 space-y-1 text-sm">
            {tracks.map((t, i) => (
              <li key={t.title + i} className={`flex justify-between gap-3 rounded-lg px-2 py-1 ${pos && audible && i === pos.index ? 'bg-primary/15 font-bold text-price' : 'text-muted'}`}>
                <span className="truncate">{i + 1}. {t.title}</span>
                <span className="tabular-nums">{mmss(t.duration_s)}</span>
              </li>
            ))}
          </ol>
        </details>

        <section aria-label="Chat live">
          <h3 className="mb-2 text-sm font-black uppercase tracking-wider">Chat {phase === 'live' ? 'live' : ''}</h3>
          <Comments postId={post.id} onAdded={onCommented} pollMs={open ? 4000 : undefined} className="" />
        </section>
      </div>
    </Dialog>
  )
}
