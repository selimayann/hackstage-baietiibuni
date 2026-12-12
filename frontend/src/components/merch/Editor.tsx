// Owner: Alex (#270, preluat de la Ayan). Editorul de merch: momentul din live -> decupajul propus de AI -> efecte
// -> text -> tricoul în 3D. Publicul nu mai încarcă poze: alege un cadru din live-ul NIBIRU (`moments.ts`; la demo,
// cadre desenate de noi). La server pleacă doar: o copie micșorată pentru analiză (nepăstrată), decupajul pentru
// „Stil AI” (nepăstrat) și, la salvare, designul final.
import { Clapperboard, Download, Send, Shuffle, Sparkles, Type, Wand2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { ApiError } from '../../api/client'
import {
  analyzeMerchPhoto, createMerchDesign, orderMerch, publishMerchDesign, stylizeMerch,
  type CropBox, type MerchDesign, type MerchOptions, type MerchProduct, type MerchStyle,
} from '../../api/merch'
import { useAuth } from '../../state/AuthContext'
import { Badge, Button, Card, cn, Input, Select } from '../ui'
import BuyPanel from './BuyPanel'
import {
  autoCrop, cropToDataUrl, DESIGN_H, DESIGN_W, exportDesign, fitCrop, FONTS, loadDesignFonts, PALETTES, renderDesign,
  SHAPE_LABEL, STYLE_LABEL, type DesignSpec, type FontId, type Shape, type TextFx, type TextPos,
} from './design'
import Garment3D from './Garment3D'
import { demoMoments, type MerchMoment } from './moments'

const WORK_MAX = 1600     // latura lungă a pozei cu care lucrăm
const ANALYZE_MAX = 1024  // latura lungă a copiei trimise la analiză

type Img = HTMLImageElement | HTMLCanvasElement

function Step({ n, title, hint, children }: { n: number; title: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <Card as="section" padding="lg" aria-label={title}>
      <div className="mb-5 flex items-start gap-4">
        <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-primary font-display text-lg font-bold text-on-primary">{n}</span>
        <div className="min-w-0">
          <h2 className="text-2xl text-ink">{title}</h2>
          {hint && <div className="mt-1 text-sm text-muted">{hint}</div>}
        </div>
      </div>
      {children}
    </Card>
  )
}

function Chips<T extends string>({ items, value, onChange, label }: { items: [T, string][]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      {items.map(([id, name]) => (
        <button key={id} type="button" role="radio" aria-checked={value === id} onClick={() => onChange(id)}
          className={cn('min-h-10 rounded-full px-4 text-sm font-semibold transition',
            value === id ? 'bg-ink text-canvas' : 'bg-subtle hover:bg-line-strong')}>
          {name}
        </button>
      ))}
    </div>
  )
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Nu am putut citi imaginea.'))
    img.src = src
  })
}

/** Poza micșorată la `max` pe latura lungă, ca canvas. */
function downscale(img: HTMLImageElement, max: number): HTMLCanvasElement {
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
  const c = document.createElement('canvas')
  c.width = Math.round(img.naturalWidth * k)
  c.height = Math.round(img.naturalHeight * k)
  const ctx = c.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, 0, 0, c.width, c.height)
  return c
}

/** Decupajul pe poză: dreptunghiul se trage cu degetul, iar mărimea se schimbă din glisor. */
function CropFrame({ photo, crop, onChange }: { photo: HTMLCanvasElement; crop: CropBox; onChange: (c: CropBox) => void }) {
  const src = useMemo(() => photo.toDataURL('image/jpeg', 0.85), [photo])
  const box = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; start: CropBox } | null>(null)
  const zoom = crop.h   // înălțimea relativă a decupajului
  const aspect = (3 / 4) * (photo.height / photo.width)   // lățimea normalizată pentru o înălțime de 1

  const clampBox = (c: CropBox): CropBox => ({ ...c, x: Math.min(Math.max(0, c.x), 1 - c.w), y: Math.min(Math.max(0, c.y), 1 - c.h) })
  const down = (e: ReactPointerEvent) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, y: e.clientY, start: crop }
  }
  const move = (e: ReactPointerEvent) => {
    const d = drag.current, el = box.current
    if (!d || !el) return
    const r = el.getBoundingClientRect()
    onChange(clampBox({ ...d.start, x: d.start.x + (e.clientX - d.x) / r.width, y: d.start.y + (e.clientY - d.y) / r.height }))
  }
  const setZoom = (h: number) => {
    let w = h * aspect
    if (w > 1) { w = 1; h = w / aspect }
    const cx = crop.x + crop.w / 2, cy = crop.y + crop.h / 2
    onChange(clampBox({ x: cx - w / 2, y: cy - h / 2, w, h }))
  }
  const maxH = Math.min(1, 1 / aspect)

  return (
    <div className="space-y-3">
      <div ref={box} className="relative mx-auto w-full max-w-md select-none overflow-hidden rounded-2xl bg-canvas">
        <img src={src} alt="Cadrul ales" className="block w-full" draggable={false} />
        <div aria-hidden="true" className="absolute inset-0 bg-black/55"
          style={{ clipPath: `polygon(0 0,100% 0,100% 100%,0 100%,0 0,${crop.x * 100}% ${crop.y * 100}%,${crop.x * 100}% ${(crop.y + crop.h) * 100}%,${(crop.x + crop.w) * 100}% ${(crop.y + crop.h) * 100}%,${(crop.x + crop.w) * 100}% ${crop.y * 100}%,${crop.x * 100}% ${crop.y * 100}%)` }} />
        <div role="presentation" onPointerDown={down} onPointerMove={move} onPointerUp={() => (drag.current = null)}
          className="absolute cursor-move rounded-lg ring-2 ring-primary touch-none"
          style={{ left: `${crop.x * 100}%`, top: `${crop.y * 100}%`, width: `${crop.w * 100}%`, height: `${crop.h * 100}%` }} />
      </div>
      <label className="mx-auto flex max-w-md items-center gap-3 text-sm text-muted">
        Mărimea decupajului
        <input type="range" min={0.15} max={maxH} step={0.01} value={Math.min(zoom, maxH)} onChange={(e) => setZoom(Number(e.target.value))}
          className="flex-1 accent-[var(--color-primary)]" />
      </label>
    </div>
  )
}

export default function Editor({ options, onSaved }: { options: MerchOptions; onSaved?: (d: MerchDesign) => void }) {
  const { user } = useAuth()
  const [artist, setArtist] = useState('')
  const [photo, setPhoto] = useState<HTMLCanvasElement | null>(null)
  const [crop, setCrop] = useState<CropBox | null>(null)
  const [reading, setReading] = useState(false)
  const [aiNote, setAiNote] = useState<{ text: string; ai: boolean; warn: boolean } | null>(null)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [moment, setMoment] = useState<MerchMoment | null>(null)

  const [style, setStyle] = useState<MerchStyle>('duotone')
  const [palette, setPalette] = useState<string[]>(PALETTES[0])
  const [aiPalette, setAiPalette] = useState<string[] | null>(null)
  const [shape, setShape] = useState<Shape>('arc')
  const [intensity, setIntensity] = useState(0.6)
  const [seed, setSeed] = useState(1)

  const [aiImg, setAiImg] = useState<Img | null>(null)
  const [useAi, setUseAi] = useState(false)
  const [stylizing, setStylizing] = useState(false)
  const [stylizeError, setStylizeError] = useState<string | null>(null)

  const [text, setText] = useState('')
  const [textPos, setTextPos] = useState<TextPos>('top')
  const [textFx, setTextFx] = useState<TextFx>('solid')
  const [font, setFont] = useState<FontId>('anton')
  const [textColor, setTextColor] = useState('#f3f1ea')
  const [showArtist, setShowArtist] = useState(true)

  const [product, setProduct] = useState<MerchProduct>('tricou')
  const [color, setColor] = useState('negru')
  const [title, setTitle] = useState('')
  const [printScale, setPrintScale] = useState<'0.7' | '1' | '1.35'>('1')

  const canvas = useMemo(() => document.createElement('canvas'), [])
  const [version, setVersion] = useState(0)
  const [fontsReady, setFontsReady] = useState(false)
  const [saved, setSaved] = useState<MerchDesign | null>(null)
  const [saving, setSaving] = useState<'publish' | null>(null)
  const [saveMsg, setSaveMsg] = useState<{ text: string; ok: boolean } | null>(null)
  const unsuitable = aiNote?.warn ?? false

  const artistName = options.artists.find((a) => a.slug === artist)?.name ?? ''
  const colorHex = options.colors.find((c) => c.id === color)?.hex ?? '#141414'
  const accent = palette[1] ?? '#ff3d9a'

  useEffect(() => { loadDesignFonts().then(() => setFontsReady(true)) }, [])

  // redesenăm printul la fiecare schimbare (o dată pe cadru)
  useEffect(() => {
    if (!photo || !crop) return
    const id = requestAnimationFrame(() => {
      const spec: DesignSpec = {
        photo, crop, style, palette, shape, intensity, seed,
        ai: useAi ? aiImg : null,
        text, textPos, textFx, font, textColor,
        subtitle: showArtist ? artistName : '',
      }
      renderDesign(spec, canvas)
      setVersion((v) => v + 1)
      setSaved(null)   // designul s-a schimbat: o comandă nouă îl salvează din nou
    })
    return () => cancelAnimationFrame(id)
  }, [photo, crop, style, palette, shape, intensity, seed, aiImg, useAi, text, textPos, textFx, font, textColor, showArtist, artistName, canvas, fontsReady])

  const pickMoment = useCallback(async (m: MerchMoment) => {
    setPhotoError(null)
    setMoment(m)
    setReading(true)
    setAiNote(null)
    setAiImg(null)
    setUseAi(false)
    const url = m.image
    try {
      const img = await loadImage(url)
      const work = downscale(img, WORK_MAX)
      setPhoto(work)
      let box: CropBox | null = null
      if (user) {
        const small = downscale(img, ANALYZE_MAX)
        try {
          const a = await analyzeMerchPhoto({ image: small.toDataURL('image/jpeg', 0.85), width: small.width, height: small.height, artist_slug: artist || undefined })
          if (a.crop) box = fitCrop(a.crop, work.width, work.height)
          if (a.style) setStyle(a.style)
          if (a.palette.length >= 2) { setPalette(a.palette); setAiPalette(a.palette) }
          if (a.headline) setText((t) => t || a.headline!)
          setAiNote({
            ai: a.ai, warn: !a.suitable,
            text: a.ai ? [a.subject && `Am găsit: ${a.subject}.`, a.note].filter(Boolean).join(' ') : (a.note ?? ''),
          })
        } catch (e) {
          setAiNote({ ai: false, warn: false, text: e instanceof ApiError && e.status === 429 ? e.message : 'Analiza AI nu a mers, am decupat automat.' })
        }
      } else {
        setAiNote({ ai: false, warn: false, text: 'Am decupat automat. Intră în cont ca AI-ul să găsească artistul în cadru.' })
      }
      setCrop(box ?? autoCrop(work))
    } catch (e) {
      setPhotoError(e instanceof Error ? e.message : 'Nu am putut citi cadrul.')
    } finally {
      setReading(false)
    }
  }, [user, artist])

  async function stylize() {
    if (!photo || !crop) return
    setStylizing(true)
    setStylizeError(null)
    try {
      const r = await stylizeMerch({ image: cropToDataUrl(photo, crop), style, palette })
      setAiImg(await loadImage(r.image))
      setUseAi(true)
      if (shape === 'square' || shape === 'torn') setShape('none')
    } catch (e) {
      setStylizeError(e instanceof Error ? e.message : 'Stilul AI nu a mers.')
    } finally {
      setStylizing(false)
    }
  }

  const missing = !photo ? 'Alege întâi un moment din live.' : !artist ? 'Alege artistul de pe design.' : unsuitable ? 'Cadrul nu e potrivit pentru un print. Alege altul.' : null

  async function save(publish: boolean): Promise<MerchDesign> {
    if (saved && !publish) return saved
    if (saved && publish) {
      const d = await publishMerchDesign(saved.id)
      setSaved(d)
      return d
    }
    const d = await createMerchDesign({
      image: exportDesign(canvas), artist_slug: artist, title: title.trim() || undefined, text: text.trim() || undefined,
      style, product, color, publish,
    })
    setSaved(d)
    onSaved?.(d)
    return d
  }

  async function publish() {
    setSaving('publish')
    setSaveMsg(null)
    try {
      await save(true)
      setSaveMsg({ ok: true, text: `Trimis! Apare în galerie după ce ${artistName} îl aprobă. Îl găsești la „Ale mele”.` })
    } catch (e) {
      setSaveMsg({ ok: false, text: e instanceof Error ? e.message : 'Nu am putut salva designul.' })
    } finally {
      setSaving(null)
    }
  }

  function download() {
    const a = document.createElement('a')
    a.href = canvas.toDataURL('image/png')
    a.download = `wavez-merch-${(artistName || 'design').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`
    a.click()
  }

  const palettes = aiPalette ? [aiPalette, ...PALETTES] : PALETTES
  // #270: până are serverul `GET /merch/moments`, momentele sunt cadre demo desenate de noi
  const artistObj = options.artists.find((a) => a.slug === artist)
  const moments = artistObj ? demoMoments(artistObj) : []

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)] lg:items-start">
      <div className="space-y-6">
        <Step n={1} title="Momentul și artistul" hint="Alege un moment din live-ul NIBIRU. AI-ul decupează artistul din cadru și propune efectele.">
          <Select label="Artistul" value={artist} placeholder="Alege artistul"
            onChange={(e) => {
              setArtist(e.target.value)
              // alt artist: alt set de momente, deci cadrul ales nu mai e valabil
              setMoment(null)
              setPhoto(null)
              setCrop(null)
              setAiNote(null)
            }}
            options={options.artists.map((a) => ({ value: a.slug, label: a.name }))} />
          {moments.length > 0 && (
            <div className="mt-5">
              <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink">
                <Clapperboard className="size-4 text-primary" aria-hidden /> Momentele din live
              </p>
              <ul className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {moments.map((m) => (
                  <li key={m.id}>
                    <button type="button" onClick={() => void pickMoment(m)} disabled={reading} aria-pressed={moment?.id === m.id}
                      className={cn('block w-full overflow-hidden rounded-2xl bg-subtle text-left ring-2 ring-inset transition',
                        moment?.id === m.id ? 'ring-primary' : 'ring-transparent hover:ring-line-strong', reading && 'opacity-60')}>
                      <img src={m.image} alt={`${m.title}, ${artistName}`} className="aspect-video w-full object-cover" draggable={false} />
                      <span className="block px-3 py-2">
                        <span className="block text-sm font-semibold text-ink">{m.title}</span>
                        <span className="block text-xs text-muted">{m.stage} · {m.time}{m.demo && ' · demo'}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {moments.some((m) => m.demo) && (
                <p className="mt-2 text-xs text-muted">Cadre demo, desenate de echipa WAVEZ. La festival vin din transmisiunea live, alese de organizator.</p>
              )}
            </div>
          )}
          {reading && <p role="status" className="mt-3 text-sm text-muted">Pregătesc cadrul…</p>}
          {photoError && <p role="alert" className="mt-3 text-sm text-danger">{photoError}</p>}
          {aiNote && (
            <p role="status" className={cn('mt-4 flex items-start gap-2 rounded-2xl p-3 text-sm', aiNote.warn ? 'bg-warning-soft text-warning' : 'bg-subtle text-ink')}>
              <Sparkles className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>{aiNote.ai && <Badge tone="primary" className="mr-2">Claude</Badge>}{aiNote.text}</span>
            </p>
          )}
          {photo && crop && <div className="mt-5"><CropFrame photo={photo} crop={crop} onChange={setCrop} /></div>}
        </Step>

        {photo && crop && (
          <>
            <Step n={2} title="Efectele" hint="AI-ul a ales un stil pentru cadrul ales. Încearcă și altele.">
              <div className="space-y-5">
                {options.stylize && (
                  <div className="rounded-2xl bg-subtle p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold">Stil AI</p>
                        <p className="text-sm text-muted">Modelul de imagini OpenAI redesenează decupajul ca grafică de tricou, în stilul ales.</p>
                      </div>
                      <Button variant="primary" size="sm" onClick={stylize} loading={stylizing} disabled={stylizing}
                        icon={<Wand2 className="size-4" aria-hidden />}>
                        {aiImg ? 'Redesenează' : 'Redesenează cu AI'}
                      </Button>
                    </div>
                    {aiImg && (
                      <div className="mt-3">
                        <Chips label="Ce folosim" value={useAi ? 'ai' : 'fx'} onChange={(v) => setUseAi(v === 'ai')}
                          items={[['ai', 'Varianta AI'], ['fx', 'Efectele din aplicație']]} />
                      </div>
                    )}
                    {stylizeError && <p role="alert" className="mt-2 text-sm text-danger">{stylizeError}</p>}
                  </div>
                )}
                {!useAi && (
                  <div>
                    <p className="mb-2 text-sm font-semibold text-muted">Stilul</p>
                    <Chips label="Stilul" value={style} onChange={setStyle}
                      items={options.styles.map((s) => [s, STYLE_LABEL[s]] as [MerchStyle, string])} />
                  </div>
                )}
                <div>
                  <p className="mb-2 text-sm font-semibold text-muted">Culorile</p>
                  <div role="radiogroup" aria-label="Paleta" className="flex flex-wrap gap-2">
                    {palettes.map((p, i) => (
                      <button key={i} type="button" role="radio" aria-checked={palette.join() === p.join()}
                        aria-label={i === 0 && aiPalette ? 'Paleta propusă de AI' : `Paleta ${i + 1}`} onClick={() => setPalette(p)}
                        className={cn('flex h-10 overflow-hidden rounded-full ring-2 ring-offset-2 ring-offset-surface',
                          palette.join() === p.join() ? 'ring-primary' : 'ring-transparent hover:ring-line-strong')}>
                        {p.map((c) => <span key={c} className="w-6" style={{ background: c }} />)}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="mb-2 text-sm font-semibold text-muted">Forma</p>
                  <Chips label="Forma" value={shape} onChange={setShape}
                    items={(Object.keys(SHAPE_LABEL) as Shape[]).map((s) => [s, SHAPE_LABEL[s]] as [Shape, string])} />
                </div>
                {!useAi && (
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="flex flex-1 items-center gap-3 text-sm text-muted">
                      Intensitate
                      <input type="range" min={0} max={1} step={0.05} value={intensity} onChange={(e) => setIntensity(Number(e.target.value))}
                        className="flex-1 accent-[var(--color-primary)]" />
                    </label>
                    <Button variant="secondary" size="sm" onClick={() => setSeed((s) => s + 1)} icon={<Shuffle className="size-4" aria-hidden />}>
                      Altă variantă
                    </Button>
                  </div>
                )}
              </div>
            </Step>

            <Step n={3} title="Textul tău" hint="Fără citate puse în gura artistului: scrie ce simți tu.">
              <div className="space-y-5">
                <Input label="Textul de pe tricou" value={text} maxLength={24} onChange={(e) => setText(e.target.value)} placeholder="de exemplu NOAPTEA DE PE PLAJĂ" />
                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <p className="mb-2 text-sm font-semibold text-muted">Fontul</p>
                    <Chips label="Fontul" value={font} onChange={setFont} items={(Object.keys(FONTS) as FontId[]).map((f) => [f, FONTS[f].label] as [FontId, string])} />
                  </div>
                  <div>
                    <p className="mb-2 text-sm font-semibold text-muted">Unde</p>
                    <Chips label="Poziția textului" value={textPos} onChange={setTextPos} items={[['top', 'Sus'], ['bottom', 'Jos'], ['arc', 'Pe arc']]} />
                  </div>
                  <div>
                    <p className="mb-2 text-sm font-semibold text-muted">Efectul</p>
                    <Chips label="Efectul textului" value={textFx} onChange={setTextFx}
                      items={[['solid', 'Plin'], ['outline', 'Contur'], ['neon', 'Neon'], ['shadow', 'Umbră']]} />
                  </div>
                  <div>
                    <p className="mb-2 text-sm font-semibold text-muted">Culoarea</p>
                    <div role="radiogroup" aria-label="Culoarea textului" className="flex flex-wrap gap-2">
                      {[...new Set(['#f3f1ea', ...palette.slice(1), '#ffd84a', '#141414'])].map((c) => (
                        <button key={c} type="button" role="radio" aria-checked={textColor === c} aria-label={c} onClick={() => setTextColor(c)}
                          className={cn('size-10 rounded-full ring-2 ring-offset-2 ring-offset-surface', textColor === c ? 'ring-primary' : 'ring-transparent')}
                          style={{ background: c }} />
                      ))}
                    </div>
                  </div>
                </div>
                <label className="flex items-center gap-3 text-sm">
                  <input type="checkbox" checked={showArtist} onChange={(e) => setShowArtist(e.target.checked)} className="size-5 accent-[var(--color-primary)]" />
                  Numele artistului sub imagine
                </label>
              </div>
            </Step>
          </>
        )}
      </div>

      <div className="space-y-4 lg:sticky lg:top-24">
        <Card padding="none" className="overflow-hidden">
          <Garment3D product={product} color={colorHex} art={photo ? canvas : null} version={version} accent={accent}
            printScale={Number(printScale)} className="aspect-[4/5] w-full" label={`Previzualizare 3D: ${product}, cu designul tău`} />
          {photo && (
            <div className="flex items-center justify-between gap-3 p-3">
              <span className="text-sm text-muted">Mărimea printului</span>
              <Chips label="Mărimea printului" value={printScale} onChange={setPrintScale}
                items={[['0.7', 'Mic'], ['1', 'Normal'], ['1.35', 'Mare']]} />
            </div>
          )}
        </Card>
        <Card padding="lg">
          {photo ? (
            <div className="space-y-5">
              <Input label="Numele designului" value={title} maxLength={48} onChange={(e) => setTitle(e.target.value)} placeholder={artistName ? `${artistName} · fan edit` : 'Designul meu'} />
              <BuyPanel options={options} product={product} color={color} onProduct={setProduct} onColor={setColor}
                disabled={missing}
                onBuy={async (size, qty) => {
                  const d = await save(false)
                  const r = await orderMerch({ design_id: d.id, product, color, size, qty })
                  return { order: r.order, balance: r.balance }
                }} />
              <div className="flex flex-wrap gap-2 border-t border-line pt-4">
                {user && (
                  <Button variant="secondary" onClick={publish} loading={saving === 'publish'} disabled={!!missing || saving !== null}
                    icon={<Send className="size-4" aria-hidden />}>
                    Publică în galerie
                  </Button>
                )}
                <Button variant="ghost" onClick={download} icon={<Download className="size-4" aria-hidden />}>Descarcă printul</Button>
              </div>
              {saveMsg && <p role="status" className={cn('text-sm', saveMsg.ok ? 'text-success' : 'text-danger')}>{saveMsg.text}</p>}
              <p className="text-xs text-faint">
                Pe design e chipul unui om real, așa că alții îl pot cumpăra doar după ce artistul îl aprobă. Atunci primești
                {' '}{options.designer_points} de puncte pentru fiecare bucată, iar artistul {Math.round(options.artist_share * 100)}% din preț.
              </p>
            </div>
          ) : (
            <div className="flex items-start gap-3 text-sm text-muted">
              <Type className="mt-0.5 size-5 shrink-0" aria-hidden />
              Alege o poză și vezi aici tricoul în 3D, cu designul tău. Îl rotești cu degetul.
            </div>
          )}
        </Card>
        <p className="sr-only">Printul are {DESIGN_W} pe {DESIGN_H} pixeli.</p>
      </div>
    </div>
  )
}
