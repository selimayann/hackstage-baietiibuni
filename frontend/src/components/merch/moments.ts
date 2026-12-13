// Owner: Alex (issue #270, preluat de la Ayan). Momentele din live-ul NIBIRU din care fanii își fac merch-ul.
// Publicul nu mai încarcă poze: alege un cadru din transmisiune (artistul pe scenă, artificiile, publicul).
// În aplicație nu există încă un live, așa că pentru demo cadrele sunt DESENATE DE NOI (SVG), marcate „demo”.
// Nu folosim poze reale ale artiștilor (regula din CLAUDE.md). Când serverul are `GET /merch/moments?artist=`
// (cerut lui Ayan în #270), lista vine de acolo, cu aceleași câmpuri.

export interface MerchMoment {
  id: string
  artist_slug: string
  title: string
  stage: string
  /** ora din set, ca text: „22:40” */
  time: string
  /** de unde vine cadrul; la demo: desenat de noi */
  source: string
  demo: boolean
  /** cadrul, ca data URL (SVG) sau URL */
  image: string
}

type Kind = 'stage' | 'fireworks' | 'crowd'

const KINDS: { kind: Kind; title: string; time: string }[] = [
  { kind: 'stage', title: 'Pe scenă, sub lumini', time: '22:14' },
  { kind: 'fireworks', title: 'Artificiile de la final', time: '23:52' },
  { kind: 'crowd', title: 'Publicul cântă refrenul', time: '23:05' },
]

/** Câteva culori de scenă, alese stabil după artist, ca fiecare să aibă cadrele lui. */
const LIGHTS = [
  ['#ff3d9a', '#7b5cff', '#ffd23f'],
  ['#21d4fd', '#b721ff', '#fffb7d'],
  ['#ff6b35', '#f7c548', '#2ec4b6'],
  ['#00f5d4', '#f15bb5', '#fee440'],
  ['#e63946', '#a8dadc', '#ffbe0b'],
]

function hash(s: string): number {
  let h = 0
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return h
}

/** Generator stabil (același artist, același cadru). */
function rng(seed: number) {
  let x = seed || 1
  return () => {
    x ^= x << 13
    x ^= x >>> 17
    x ^= x << 5
    return ((x >>> 0) % 10000) / 10000
  }
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

/** Silueta artistului cu microfonul: forme simple, nu portretul cuiva real. */
function performer(x: number, y: number, k: number, fill: string): string {
  return `<g transform="translate(${x} ${y}) scale(${k})" fill="${fill}">
    <circle cx="0" cy="-310" r="46"/>
    <path d="M-70 -255 Q0 -280 70 -255 L95 -40 L55 -40 L45 -170 L30 -40 L40 200 L5 200 L0 -10 L-5 200 L-40 200 L-30 -40 L-45 -170 L-55 -40 L-95 -40 Z"/>
    <path d="M60 -240 L150 -330 L165 -318 L80 -225 Z"/>
    <circle cx="160" cy="-332" r="16"/>
  </g>`
}

function crowd(r: () => number, y: number, color: string, count: number, hands = true): string {
  let s = ''
  for (let i = 0; i < count; i++) {
    const x = (i / count) * 1600 + r() * 30 - 15
    const h = 60 + r() * 40
    s += `<circle cx="${x.toFixed(0)}" cy="${(y - h).toFixed(0)}" r="${(20 + r() * 8).toFixed(0)}" fill="${color}"/>`
    s += `<rect x="${(x - 30).toFixed(0)}" y="${(y - h + 15).toFixed(0)}" width="60" height="${(h + 40).toFixed(0)}" rx="26" fill="${color}"/>`
    if (hands && r() > 0.45) {
      const dx = r() > 0.5 ? 1 : -1
      s += `<path d="M${x.toFixed(0)} ${(y - h).toFixed(0)} l${dx * 22} -95" stroke="${color}" stroke-width="16" stroke-linecap="round"/>`
    }
  }
  return s
}

function svg(kind: Kind, artist: string, seed: number): string {
  const [a, b, c] = LIGHTS[seed % LIGHTS.length]
  const r = rng(seed + kind.length * 97)
  const W = 1600
  const H = 900
  let body = ''
  if (kind === 'stage') {
    body = `
      <rect width="${W}" height="${H}" fill="#07060d"/>
      <polygon points="300,0 380,0 900,900 520,900" fill="${a}" opacity=".28"/>
      <polygon points="1220,0 1300,0 1080,900 700,900" fill="${b}" opacity=".28"/>
      <polygon points="770,0 830,0 960,900 640,900" fill="${c}" opacity=".18"/>
      <rect x="420" y="90" width="760" height="230" rx="14" fill="#11101c" stroke="${a}" stroke-width="4"/>
      <text x="800" y="230" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-size="92" fill="${a}" opacity=".9">${esc(artist.toUpperCase())}</text>
      <rect y="700" width="${W}" height="200" fill="#0d0c15"/>
      ${performer(800, 700, 1.1, '#020204')}
      <ellipse cx="800" cy="705" rx="260" ry="26" fill="${c}" opacity=".35"/>
      ${crowd(r, 905, '#000', 26, true)}`
  } else if (kind === 'fireworks') {
    let bursts = ''
    for (let i = 0; i < 6; i++) {
      const cx = 160 + r() * 1280
      const cy = 90 + r() * 300
      const col = [a, b, c][i % 3]
      const rad = 70 + r() * 90
      for (let j = 0; j < 18; j++) {
        const t = (j / 18) * Math.PI * 2
        bursts += `<line x1="${cx.toFixed(0)}" y1="${cy.toFixed(0)}" x2="${(cx + Math.cos(t) * rad).toFixed(0)}" y2="${(cy + Math.sin(t) * rad).toFixed(0)}" stroke="${col}" stroke-width="5" stroke-linecap="round" opacity=".9"/>`
        bursts += `<circle cx="${(cx + Math.cos(t) * rad * 1.08).toFixed(0)}" cy="${(cy + Math.sin(t) * rad * 1.08).toFixed(0)}" r="5" fill="${col}"/>`
      }
    }
    body = `
      <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#05040f"/><stop offset="1" stop-color="#1b1036"/></linearGradient></defs>
      <rect width="${W}" height="${H}" fill="url(#sky)"/>
      ${bursts}
      <path d="M380 640 L800 520 L1220 640 Z" fill="#0b0a14"/>
      <rect x="380" y="640" width="840" height="120" fill="#0b0a14"/>
      ${performer(800, 640, 0.55, '#000')}
      ${crowd(r, 905, '#000', 30, true)}`
  } else {
    let lights = ''
    for (let i = 0; i < 60; i++) lights += `<circle cx="${(r() * W).toFixed(0)}" cy="${(420 + r() * 330).toFixed(0)}" r="${(3 + r() * 5).toFixed(1)}" fill="#fff" opacity="${(0.5 + r() * 0.5).toFixed(2)}"/>`
    let confetti = ''
    for (let i = 0; i < 70; i++) confetti += `<rect x="${(r() * W).toFixed(0)}" y="${(r() * 500).toFixed(0)}" width="14" height="6" fill="${[a, b, c][i % 3]}" transform="rotate(${(r() * 180).toFixed(0)} ${(r() * W).toFixed(0)} ${(r() * 500).toFixed(0)})"/>`
    body = `
      <rect width="${W}" height="${H}" fill="#0a0812"/>
      <rect x="560" y="130" width="480" height="170" rx="10" fill="#14121f" stroke="${b}" stroke-width="3"/>
      <text x="800" y="235" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-size="56" fill="${b}">${esc(artist.toUpperCase())}</text>
      ${performer(800, 420, 0.4, '#000')}
      ${confetti}
      ${crowd(r, 640, '#15131f', 22, true)}
      ${crowd(r, 780, '#0e0c16', 26, true)}
      ${crowd(r, 920, '#000', 30, true)}
      ${lights}`
  }
  const tag = `<g><rect x="24" y="24" width="210" height="52" rx="10" fill="#000" opacity=".6"/><circle cx="54" cy="50" r="9" fill="#ff2d2d"/><text x="74" y="60" font-family="Arial, sans-serif" font-size="26" fill="#fff">LIVE · DEMO</text></g>`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${body}${tag}</svg>`
}

/** Momentele de demo ale unui artist: trei cadre desenate de noi. */
export function demoMoments(artist: { slug: string; name: string }): MerchMoment[] {
  const seed = hash(artist.slug)
  return KINDS.map(({ kind, title, time }) => ({
    id: `demo-${artist.slug}-${kind}`,
    artist_slug: artist.slug,
    title,
    stage: 'Scena Principală',
    time,
    source: 'Cadru demo, desenat de echipa WAVEZ (nu e din transmisiune)',
    demo: true,
    image: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg(kind, artist.name, seed))}`,
  }))
}
