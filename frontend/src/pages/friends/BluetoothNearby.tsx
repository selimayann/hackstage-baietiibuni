// Petru: „Lângă tine, prin Bluetooth” pe /prieteni. Doar în aplicația de Android: telefonul aude direct codurile
// prietenilor (onNearby din src/api/location.ts) și arată cât de aproape sunt, din puterea semnalului.
// Merge și când niciun telefon nu are internet: prietenii sunt recunoscuți din lista ținută minte pe telefon.
// La festival, același lucru îl fac antenele din zone; aici telefonul tău e antena.
import { Bluetooth, WifiOff } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { nativeApp, onNearby, type Nearby } from '../../api/location'
import { PersonAvatar } from '../../components/community/Avatar'

/** Puterea semnalului la 1 metru (dBm) și cât de repede scade cu distanța (2 = aer liber, 3 = printre oameni). */
const TX_AT_1M = -59
const FALLOFF = 2.5
/** Un prieten neauzit de atâtea secunde e „semnal pierdut”. */
const LOST_S = 10

type Heard = { code: string; name: string; seed: string; family: boolean; rssi: number; at: number }

/** Distanța aproximativă, în metri, din puterea semnalului (modelul de propagare log-distanță). */
const meters = (rssi: number) => Math.min(30, Math.max(0.3, 10 ** ((TX_AT_1M - rssi) / (10 * FALLOFF))))

function label(m: number): string {
  if (m < 1.5) return 'chiar lângă tine'
  if (m < 5) return 'foarte aproape'
  if (m < 12) return 'aproape'
  return 'prin zonă'
}

/** Un unghi stabil pentru fiecare cod, ca punctul prietenului să nu sară pe radar. */
const angleOf = (code: string) => {
  let h = 0
  for (const ch of code) h = (h * 31 + ch.charCodeAt(0)) % 360
  return (h / 180) * Math.PI
}

function beaconOn(): boolean {
  try {
    return !!JSON.parse(nativeApp()?.info() ?? '{}').beacon
  } catch {
    return false
  }
}

export default function BluetoothNearby() {
  const [native] = useState(() => !!nativeApp())
  const [list, setList] = useState<Heard[]>([])
  const [strangers, setStrangers] = useState(0)
  const [listening, setListening] = useState(beaconOn)
  const [now, setNow] = useState(() => Date.now())
  const smooth = useRef(new Map<string, number>()) // puterea semnalului netezită, ca distanța să nu sară

  useEffect(() => {
    if (!native) return
    const stop = onNearby((friends: Nearby[], others: number) => {
      setListening(true)
      setStrangers(others)
      const next = friends.map((f) => {
        const prev = smooth.current.get(f.code)
        const rssi = prev === undefined ? f.rssi : prev * 0.55 + f.rssi * 0.45
        smooth.current.set(f.code, rssi)
        const p = f.person!
        return { code: f.code, name: p.first_name, seed: String(p.user_id), family: p.relation === 'family', rssi, at: Date.parse(f.at) || Date.now() }
      })
      // același om are două coduri (azi și mâine): îl păstrăm pe cel auzit mai tare
      const byName = new Map<string, Heard>()
      for (const h of next) if (!byName.has(h.seed) || byName.get(h.seed)!.rssi < h.rssi) byName.set(h.seed, h)
      setList([...byName.values()].sort((a, b) => b.rssi - a.rssi))
      setNow(Date.now())
    })
    const t = window.setInterval(() => { setNow(Date.now()); if (!listening) setListening(beaconOn()) }, 1000)
    return () => { stop(); window.clearInterval(t) }
  }, [native, listening])

  if (!native) return null

  return (
    <section aria-labelledby="bt-t" className="mt-6 rounded-[28px] bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="bt-t" className="flex items-center gap-2 font-display text-2xl font-bold tracking-tight">
          <Bluetooth size={22} aria-hidden="true" className="text-pop-cyan" /> Lângă tine, prin Bluetooth
        </h2>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-pop-cyan/15 px-3 py-1 text-xs font-semibold text-pop-cyan">
          <WifiOff size={13} aria-hidden="true" /> merge fără internet
        </span>
      </div>

      {!listening ? (
        <p className="mt-3 text-sm text-muted">Apasă „Împarte locația mea” ca telefonul să înceapă să asculte. După asta merge și în mod avion, doar cu Bluetooth-ul pornit.</p>
      ) : (
        <div className="mt-4 grid items-center gap-5 sm:grid-cols-[220px_minmax(0,1fr)]">
          <Radar list={list} now={now} />
          <div>
            {list.length === 0 ? (
              <p className="text-sm text-muted">Ascult… Niciun prieten auzit încă. Apropie-te de telefonul lui (Bluetooth pornit, WAVEZ deschis o dată).</p>
            ) : (
              <ul className="space-y-1">
                {list.map((h) => {
                  const ago = Math.max(0, Math.round((now - h.at) / 1000))
                  const lost = ago > LOST_S
                  const m = meters(h.rssi)
                  return (
                    <li key={h.code} className={`flex items-center gap-3 rounded-[18px] p-2 transition-opacity ${lost ? 'opacity-45' : ''}`}>
                      <PersonAvatar name={h.name} seed={h.seed} className="size-11 text-base" />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">{h.name}</span>
                        <span className="block text-[13px] text-faint">
                          {lost ? `semnal pierdut · acum ${ago} s` : `${label(m)} · ~${m < 10 ? m.toFixed(1) : Math.round(m)} m · ${Math.round(h.rssi)} dBm`}
                        </span>
                      </span>
                      <Bars rssi={lost ? -120 : h.rssi} />
                    </li>
                  )
                })}
              </ul>
            )}
            {strangers > 0 && <p className="mt-2 text-[13px] text-faint">+ {strangers} {strangers === 1 ? 'alt telefon' : 'alte telefoane'} WAVEZ prin preajmă, anonime.</p>}
            <p className="mt-3 text-[12px] text-faint">Distanța e estimată din puterea semnalului. La festival, antenele din zone ascultă la fel și te pun pe hartă.</p>
          </div>
        </div>
      )}
    </section>
  )
}

function Bars({ rssi }: { rssi: number }) {
  const n = rssi > -60 ? 4 : rssi > -70 ? 3 : rssi > -82 ? 2 : rssi > -95 ? 1 : 0
  return (
    <span className="flex h-5 items-end gap-0.5" role="img" aria-label={`semnal ${n} din 4`}>
      {[1, 2, 3, 4].map((i) => (
        <span key={i} className={`w-1.5 rounded-sm ${i <= n ? 'bg-pop-cyan' : 'bg-line-strong'}`} style={{ height: `${i * 25}%` }} />
      ))}
    </span>
  )
}

/** Radarul: tu în centru, prietenii la distanța estimată (scară logaritmică, 0,3–30 m). */
function Radar({ list, now }: { list: Heard[]; now: number }) {
  const R = 100
  const pos = (m: number) => 14 + (Math.log10(m / 0.3) / 2) * (R - 22) // 0,3 m → 14, 30 m → marginea
  return (
    <svg viewBox="-100 -100 200 200" className="mx-auto w-full max-w-[220px]" aria-hidden="true">
      <defs>
        <radialGradient id="bt-sweep" cx="0" cy="0" r="1" gradientUnits="objectBoundingBox">
          <stop offset="0" stopColor="currentColor" stopOpacity="0.35" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g className="text-pop-cyan">
        {[pos(1.5), pos(5), pos(12), R - 2].map((r, i) => (
          <circle key={i} r={r} fill="none" stroke="currentColor" strokeOpacity={0.18 + i * 0.04} strokeDasharray={i === 3 ? '0' : '3 4'} />
        ))}
        {/* raza care mătură, ca un radar: se rotește doar prin transform (ieftin) */}
        <g className="bt-sweep">
          <path d={`M0 0 L${R - 2} 0 A${R - 2} ${R - 2} 0 0 0 ${(R - 2) * Math.cos(-0.7)} ${(R - 2) * Math.sin(-0.7)} Z`} fill="currentColor" fillOpacity="0.14" />
        </g>
        <circle r="6" fill="currentColor" />
        <circle r="6" fill="none" stroke="currentColor" className="bt-ping" />
      </g>
      {list.map((h) => {
        const lost = (now - h.at) / 1000 > LOST_S
        const r = pos(meters(h.rssi))
        const a = angleOf(h.code)
        return (
          <g key={h.code} className="bt-dot" style={{ transform: `translate(${(Math.cos(a) * r).toFixed(1)}px, ${(Math.sin(a) * r).toFixed(1)}px)`, opacity: lost ? 0.35 : 1 }}>
            {!lost && <circle r="9" className={`bt-ping ${h.family ? 'text-pop-pink' : 'text-pop-lime'}`} fill="none" stroke="currentColor" />}
            <circle r="6.5" className={h.family ? 'fill-pop-pink' : 'fill-pop-lime'} />
            <text y="-11" textAnchor="middle" className="fill-ink text-[11px] font-semibold">{h.name}</text>
          </g>
        )
      })}
      <style>{`
        .bt-sweep { animation: bt-sweep 3.2s linear infinite; transform-origin: 0 0; }
        @keyframes bt-sweep { to { transform: rotate(360deg); } }
        .bt-ping { animation: bt-ping 1.8s ease-out infinite; transform-origin: center; transform-box: fill-box; }
        @keyframes bt-ping { from { transform: scale(1); opacity: 0.8; } to { transform: scale(2.6); opacity: 0; } }
        .bt-dot { transition: transform 1.2s cubic-bezier(0.2, 0.8, 0.2, 1), opacity 600ms; }
        @media (prefers-reduced-motion: reduce) { .bt-sweep, .bt-ping { animation: none; } .bt-dot { transition: none; } }
      `}</style>
    </svg>
  )
}
