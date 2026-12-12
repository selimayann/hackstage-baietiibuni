// Owner: Robert. Sunetul camerei de listening party, generat în browser cu Web Audio.
// Nu folosim muzică reală (drepturi de autor, Art. 9.1): fiecare „piesă” e o buclă compusă de noi din titlu
// (tonalitate, tempo, progresie de acorduri), cu un pad moale, un bas și un arpegiu.

import type { Post } from '../../api/types'

export interface Track {
  title: string
  duration_s: number
}

/** Unde e camera acum: piesa și secunda din ea, după ora de start. `null` dacă albumul s-a terminat. */
export function positionAt(tracks: Track[], elapsedS: number): { index: number; offset: number } | null {
  if (elapsedS < 0) return { index: 0, offset: 0 }
  let t = elapsedS
  for (let i = 0; i < tracks.length; i++) {
    if (t < tracks[i].duration_s) return { index: i, offset: t }
    t -= tracks[i].duration_s
  }
  return null
}

export const albumLength = (tracks: Track[]) => tracks.reduce((s, t) => s + t.duration_s, 0)

/** Piese generice pentru un listening party fără listă (de exemplu unul postat din contul artistului). */
export const fallbackTracks = (n = 6): Track[] => Array.from({ length: n }, (_, i) => ({ title: `Piesa ${i + 1}`, duration_s: 210 + ((i * 37) % 60) }))

const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

// progresii în trepte ale gamei (0 = tonica); minore și majore, ca piesele să nu sune la fel
const PROGRESSIONS = [
  [0, 5, 3, 4], [0, 3, 5, 4], [5, 3, 0, 4], [0, 4, 5, 3], [0, 5, 2, 4], [3, 4, 0, 0],
]
const MAJOR = [0, 2, 4, 5, 7, 9, 11]
const MINOR = [0, 2, 3, 5, 7, 8, 10]

function recipe(title: string) {
  const h = hash(title)
  return {
    root: 45 + (h % 12), // A2 … G#3
    scale: h & 1 ? MINOR : MAJOR,
    prog: PROGRESSIONS[(h >> 3) % PROGRESSIONS.length],
    bpm: 84 + ((h >> 7) % 36),
    arpOn: ((h >> 11) & 3) !== 0,
  }
}

export class PartySynth {
  private ctx: AudioContext
  private master: GainNode
  readonly analyser: AnalyserNode
  private timer: number | null = null
  private nextBeat = 0
  private beat = 0
  private rec = recipe('')

  constructor() {
    this.ctx = new AudioContext()
    this.master = this.ctx.createGain()
    this.master.gain.value = 0.5
    const lp = this.ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 2600
    this.analyser = this.ctx.createAnalyser()
    this.analyser.fftSize = 256 // benzi de ~190 Hz: barele acoperă tot ce trece de filtru
    this.master.connect(lp).connect(this.analyser).connect(this.ctx.destination)
  }

  set volume(v: number) {
    this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05)
  }

  /** Pornește piesa de la secunda `offset`. Apelat la fiecare schimbare de piesă. */
  play(track: Track, offset: number) {
    this.stopScheduler()
    void this.ctx.resume()
    this.rec = recipe(track.title)
    const beatLen = 60 / this.rec.bpm
    this.beat = Math.floor(offset / beatLen)
    this.nextBeat = this.ctx.currentTime + 0.05
    const tick = () => {
      // programăm notele cu o secundă înainte, ca sunetul să nu se rupă dacă fila e ocupată
      while (this.nextBeat < this.ctx.currentTime + 1) {
        this.scheduleBeat(this.beat, this.nextBeat, beatLen)
        this.beat++
        this.nextBeat += beatLen
      }
    }
    tick()
    this.timer = window.setInterval(tick, 250)
  }

  private scheduleBeat(beat: number, t: number, beatLen: number) {
    const { root, scale, prog, arpOn } = this.rec
    const bar = Math.floor(beat / 4)
    const degree = prog[bar % prog.length]
    const chord = [0, 2, 4].map((k) => root + 12 + scale[(degree + k) % 7] + 12 * Math.floor((degree + k) / 7))
    if (beat % 4 === 0) {
      chord.forEach((m) => this.note(hz(m), t, beatLen * 4, 'triangle', 0.07, 0.4)) // pad pe toată măsura
      this.note(hz(root + scale[degree % 7]), t, beatLen * 2, 'sine', 0.22, 0.02) // bas
    }
    if (beat % 4 === 2) this.note(hz(root + scale[degree % 7]), t, beatLen, 'sine', 0.14, 0.02)
    if (arpOn) {
      const m = chord[(beat * 2) % 3] + 12
      this.note(hz(m), t, beatLen / 2, 'sine', 0.05, 0.01)
      this.note(hz(chord[(beat * 2 + 1) % 3] + 12), t + beatLen / 2, beatLen / 2, 'sine', 0.04, 0.01)
    }
  }

  private note(freq: number, t: number, len: number, type: OscillatorType, peak: number, attack: number) {
    const o = this.ctx.createOscillator()
    const g = this.ctx.createGain()
    o.type = type
    o.frequency.value = freq
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(peak, t + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, t + len)
    o.connect(g).connect(this.master)
    o.start(t)
    o.stop(t + len + 0.05)
  }

  private stopScheduler() {
    if (this.timer !== null) window.clearInterval(this.timer)
    this.timer = null
  }

  pause() {
    this.stopScheduler()
    void this.ctx.suspend()
  }

  close() {
    this.stopScheduler()
    void this.ctx.close()
  }
}

/** Post cu piesele albumului (câmp în plus, doar la listening party). */
export type PartyPost = Post & { tracks?: Track[] | null }


/** Starea camerei la momentul `now`. */
export function partyState(post: PartyPost, now: number) {
  const tracks = post.tracks?.length ? post.tracks : fallbackTracks()
  const start = post.starts_at ? new Date(post.starts_at).getTime() : now
  const elapsed = (now - start) / 1000
  const phase: 'waiting' | 'live' | 'over' = elapsed < 0 ? 'waiting' : elapsed < albumLength(tracks) ? 'live' : 'over'
  return { tracks, start, elapsed, phase }
}

