// Owner: Ayan. Studioul de clipuri, pasul 1: fanul alege clipul filmat de el și până la 8 poze.
// Fișierele rămân în browser; aici doar le alegem și le arătăm.
import { Film, ImagePlus, Lock, RefreshCw, X } from 'lucide-react'
import { useId, useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import { cn, Spinner } from '../ui'
import { formatDuration, MAX_PHOTOS, type LoadedPhoto, type LoadedVideo } from './media'

interface Props {
  video: LoadedVideo | null
  photos: LoadedPhoto[]
  /** se citește un fișier acum */
  busy: boolean
  /** blocat cât se face editul */
  disabled: boolean
  error: string | null
  onVideo(file: File): void
  onRemoveVideo(): void
  onPhotos(files: File[]): void
  onRemovePhoto(index: number): void
}

const mb = (bytes: number) => `${Math.max(1, Math.round(bytes / (1024 * 1024)))} MB`

export default function MediaPicker({ video, photos, busy, disabled, error, onVideo, onRemoveVideo, onPhotos, onRemovePhoto }: Props) {
  const id = useId()
  const videoInput = useRef<HTMLInputElement>(null)
  const photoInput = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const room = MAX_PHOTOS - photos.length

  const take = (files: File[]) => {
    const clip = files.find((f) => f.type.startsWith('video/'))
    const images = files.filter((f) => f.type.startsWith('image/'))
    if (clip) onVideo(clip)
    if (images.length) onPhotos(images)
  }
  const onVideoChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = '' // același fișier poate fi ales din nou
    if (file) onVideo(file)
  }
  const onPhotoChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    if (files.length) onPhotos(files)
  }
  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    if (!disabled) take(Array.from(e.dataTransfer.files))
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault()
        if (!disabled) setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      className={cn('rounded-[28px] transition-shadow', over && 'ring-2 ring-primary')}
    >
      <input ref={videoInput} id={`${id}-video`} type="file" accept="video/*" className="sr-only" tabIndex={-1} onChange={onVideoChange} disabled={disabled} />
      <input ref={photoInput} id={`${id}-photos`} type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} onChange={onPhotoChange} disabled={disabled} />

      {/* clipul */}
      {video ? (
        <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-subtle p-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-full bg-primary text-on-primary" aria-hidden="true">
            <Film className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-ink">{video.file.name}</p>
            <p className="text-sm text-muted">
              Clip de {formatDuration(video.duration)} · {mb(video.file.size)} · {video.width > video.height ? 'filmat pe lat' : 'filmat pe înalt'}
            </p>
          </div>
          <div className="flex gap-2">
            <button type="button" disabled={disabled} onClick={() => videoInput.current?.click()}
              className="inline-flex min-h-10 items-center gap-2 rounded-full bg-surface px-4 text-sm font-semibold text-ink hover:bg-line-strong disabled:opacity-50">
              <RefreshCw className="size-4" aria-hidden="true" /> Schimbă
            </button>
            <button type="button" disabled={disabled} onClick={onRemoveVideo} aria-label="Scoate clipul"
              className="grid size-10 place-items-center rounded-full bg-surface text-muted hover:bg-danger-soft hover:text-danger disabled:opacity-50">
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : (
        <button type="button" disabled={disabled || busy} onClick={() => videoInput.current?.click()}
          className="group flex w-full flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-line-strong px-6 py-10 text-center transition-colors hover:border-primary hover:bg-subtle disabled:opacity-60">
          <span className="grid size-14 place-items-center rounded-full bg-primary text-on-primary transition-transform group-hover:scale-105" aria-hidden="true">
            <Film className="size-6" />
          </span>
          <span className="font-display text-2xl font-bold text-ink">Alege clipul filmat de tine</span>
          <span className="max-w-sm text-sm text-muted">Un clip de la concert, de cel mult 200 MB. Merge și fără clip, doar cu poze.</span>
        </button>
      )}

      {/* pozele */}
      <div className="mt-5">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h3 className="text-lg text-ink">Pozele tale</h3>
          <p className="text-sm text-muted tabular-nums">{photos.length} din {MAX_PHOTOS}</p>
        </div>
        <ul className="grid grid-cols-4 gap-2 sm:grid-cols-5">
          {photos.map((p, i) => (
            <li key={p.thumb} className="relative aspect-[3/4] overflow-hidden rounded-xl bg-subtle">
              <img src={p.thumb} alt={`Poza ${i + 1}`} className="h-full w-full object-cover" />
              <button type="button" disabled={disabled} onClick={() => onRemovePhoto(i)} aria-label={`Scoate poza ${i + 1}`}
                className="absolute top-1 right-1 grid size-8 place-items-center rounded-full bg-canvas/80 text-ink hover:bg-danger hover:text-canvas disabled:opacity-50">
                <X className="size-4" aria-hidden="true" />
              </button>
            </li>
          ))}
          {room > 0 && (
            <li>
              <button type="button" disabled={disabled} onClick={() => photoInput.current?.click()}
                className="flex aspect-[3/4] w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-line-strong text-sm font-semibold text-muted transition-colors hover:border-primary hover:text-ink disabled:opacity-50">
                <ImagePlus className="size-5" aria-hidden="true" />
                Adaugă
              </button>
            </li>
          )}
        </ul>
      </div>

      <div className="mt-4 min-h-6" aria-live="polite">
        {busy && (
          <p className="flex items-center gap-2 text-sm text-muted">
            <Spinner size="sm" label="Se citește fișierul" /> Se citește fișierul…
          </p>
        )}
        {error && !busy && (
          <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger">{error}</p>
        )}
      </div>

      <p className="mt-2 flex items-start gap-2 text-sm text-muted">
        <Lock className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
        <span>Clipul și pozele rămân pe dispozitivul tău: editul se face aici, în browser, și nu urcăm nimic la noi. Folosește doar ce ai filmat sau fotografiat tu.</span>
      </p>
    </div>
  )
}
