// Stratul de sunet al vocii lui Helios, ca la un asistent de bord (Jarvis): vocea rămâne aceeași, dar capătă
// puțină prezență și strălucire și o cameră foarte mică (două ecouri de câteva milisecunde, abia auzite).
// Se aplică doar vocii de pe server (MP3-ul de la /api/assistant/tts, de pe același domeniu) și doar dacă sunetul
// din browser e deja pornit (de exemplu de semnalul de la „ține apăsat”); altfel vocea se aude simplă, ca înainte.
// Un context oprit ar lăsa vocea mută, de aceea nu se leagă niciodată la unul care nu rulează.
import { audioContext } from './earcon'

export const HELIOS_FX = {
  lowCut: 85, // Hz: scoate huruitul de jos, vocea sună mai „în cască”
  presence: { hz: 2800, gain: 2.5 }, // dB: claritate
  air: { hz: 7500, gain: 2 }, // dB: strălucirea de sus
  taps: [
    [0.019, 0.13],
    [0.034, 0.07],
  ] as const, // [secunde, cât de tare]: camera mică
}

export function heliosFx(a: HTMLAudioElement) {
  const ac = audioContext()
  if (!ac || ac.state !== 'running') return
  try {
    const src = ac.createMediaElementSource(a)
    const low = ac.createBiquadFilter()
    low.type = 'highpass'
    low.frequency.value = HELIOS_FX.lowCut
    const presence = ac.createBiquadFilter()
    presence.type = 'peaking'
    presence.frequency.value = HELIOS_FX.presence.hz
    presence.Q.value = 0.9
    presence.gain.value = HELIOS_FX.presence.gain
    const air = ac.createBiquadFilter()
    air.type = 'highshelf'
    air.frequency.value = HELIOS_FX.air.hz
    air.gain.value = HELIOS_FX.air.gain
    const comp = ac.createDynamicsCompressor()
    comp.threshold.value = -20
    comp.ratio.value = 3
    comp.attack.value = 0.005
    comp.release.value = 0.15
    src.connect(low).connect(presence).connect(air).connect(comp).connect(ac.destination)
    const nodes: AudioNode[] = [src, low, presence, air, comp]
    for (const [sec, level] of HELIOS_FX.taps) {
      const d = ac.createDelay(0.1)
      d.delayTime.value = sec
      const g = ac.createGain()
      g.gain.value = level
      comp.connect(d).connect(g).connect(ac.destination)
      nodes.push(d, g)
    }
    const free = () => nodes.forEach((n) => n.disconnect())
    a.addEventListener('ended', free, { once: true })
    a.addEventListener('error', free, { once: true })
  } catch {
    /* elementul era deja legat sau browserul nu lasă: vocea se aude simplă */
  }
}
