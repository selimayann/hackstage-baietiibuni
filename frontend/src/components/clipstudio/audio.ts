// Owner: Ayan. Studioul de clipuri: găsește momentele „tari” din sunetul clipului, ca tăieturile să cadă pe ele.
// E doar o măsurătoare de volum făcută în browser. Dacă nu reușește (clip fără sunet, fișier prea mare,
// browser vechi), întoarce null și tăieturile se împart egal pe lungimea clipului.

export interface Peak {
  /** secunda din clip */
  time: number
  /** 0..1, față de cel mai puternic moment din clip */
  energy: number
}

const MAX_BYTES = 80 * 1024 * 1024
const MAX_SECONDS = 300
const WINDOW_S = 0.05

type OfflineCtor = typeof OfflineAudioContext

function offlineContext(): OfflineAudioContext | null {
  const Ctor: OfflineCtor | undefined =
    window.OfflineAudioContext ?? (window as unknown as { webkitOfflineAudioContext?: OfflineCtor }).webkitOfflineAudioContext
  if (!Ctor) return null
  // o rată mică de eșantionare ajunge pentru volum și ține memoria jos; unele browsere cer mai mult
  for (const rate of [8000, 22050, 44100]) {
    try {
      return new Ctor(1, rate, rate)
    } catch {
      /* încercăm rata următoare */
    }
  }
  return null
}

function decode(ctx: OfflineAudioContext, data: ArrayBuffer): Promise<AudioBuffer> {
  return new Promise((resolve, reject) => {
    // forma cu funcții merge și în Safari mai vechi; cea cu Promise e acoperită de valoarea întoarsă
    const p = ctx.decodeAudioData(data, resolve, reject) as Promise<AudioBuffer> | undefined
    if (p && typeof p.then === 'function') p.then(resolve, reject)
  })
}

export async function findPeaks(file: File, duration: number): Promise<Peak[] | null> {
  if (file.size > MAX_BYTES || duration > MAX_SECONDS || duration < 2) return null
  try {
    const ctx = offlineContext()
    if (!ctx) return null
    const audio = await decode(ctx, await file.arrayBuffer())
    const rate = audio.sampleRate
    const data = audio.getChannelData(0)
    const win = Math.max(1, Math.round(rate * WINDOW_S))
    const n = Math.floor(data.length / win)
    if (n < 20) return null

    // volumul (RMS) pe ferestre de 50 ms
    const env = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      let sum = 0
      const from = i * win
      for (let j = 0; j < win; j += 2) {
        const v = data[from + j]
        sum += v * v
      }
      env[i] = Math.sqrt(sum / (win / 2))
    }

    // „lovitura”: cât urcă volumul față de ultimele 0,2 s, plus un pic din volumul din jur (refrenele sunt tari)
    const score = new Float32Array(n)
    let top = 0
    for (let i = 4; i < n; i++) {
      const before = (env[i - 1] + env[i - 2] + env[i - 3] + env[i - 4]) / 4
      let around = 0
      let count = 0
      for (let j = Math.max(0, i - 10); j < Math.min(n, i + 10); j++) {
        around += env[j]
        count++
      }
      score[i] = Math.max(0, env[i] - before) + 0.35 * (around / count)
      if (score[i] > top) top = score[i]
    }
    if (top <= 1e-5) return null // liniște

    const peaks: Peak[] = []
    for (let i = 5; i < n - 1; i++) {
      if (score[i] >= score[i - 1] && score[i] > score[i + 1]) peaks.push({ time: i * WINDOW_S, energy: score[i] / top })
    }
    peaks.sort((a, b) => b.energy - a.energy)
    // cele mai puternice, la cel puțin un sfert de secundă una de alta
    const kept: Peak[] = []
    for (const p of peaks) {
      if (kept.length >= 120) break
      if (kept.every((k) => Math.abs(k.time - p.time) >= 0.25)) kept.push(p)
    }
    return kept.length >= 3 ? kept : null
  } catch {
    return null
  }
}
