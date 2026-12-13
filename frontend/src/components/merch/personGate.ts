// Filtrul de dinaintea lui Claude, la captura din live: detectorul de poză MediaPipe (PoseLandmarker lite,
// Apache 2.0), care rulează în browser și găsește corpul omului din cadru. Dacă nu e niciun om sau e prea mic
// (doar reflectoare, ecrane, fum, un cameraman în colț), cadrul nu mai pleacă la Claude.
// Detectorul de obiecte (EfficientDet) și cel de fețe au fost încercați pe clipul de demo și ratau artistul
// (blana de leopard ieșea „pasăre”, fețele de pe scenă sunt prea departe pentru detectorul de fețe).
// Modelul și fișierele WASM sunt servite de noi (sursa e în ./models/SURSA.md): nu facem request-uri către Google.
import type { PoseLandmarker } from '@mediapipe/tasks-vision'
import type { CropBox } from '../../api/merch'
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url'
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url'
import modelAssetPath from './models/pose_landmarker_lite.task?url'

const SIDE = 512            // latura lungă a copiei pe care rulează detectorul (~40 ms pe cadru)
const MIN_HEIGHT = 0.4      // corpul vizibil trebuie să ocupe măcar atât din înălțimea cadrului (măsurat pe clipul demo)

let ready: Promise<PoseLandmarker> | null = null

/** Încarcă detectorul o singură dată. Aruncă eroare dacă browserul nu poate rula WASM-ul. */
export function loadPersonGate(): Promise<PoseLandmarker> {
  ready ??= import('@mediapipe/tasks-vision').then(({ PoseLandmarker }) =>
    PoseLandmarker.createFromOptions({ wasmLoaderPath, wasmBinaryPath }, {
      baseOptions: { modelAssetPath, delegate: 'CPU' },
      runningMode: 'IMAGE',
      numPoses: 3,
      minPoseDetectionConfidence: 0.3,
    }),
  ).catch((e) => { ready = null; throw e })
  return ready
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)

/** Cel mai mare om din cadru (coordonate 0..1, de la creștet în jos), sau null dacă nu e niciunul destul de mare. */
export function findPerson(detector: PoseLandmarker, frame: HTMLCanvasElement): CropBox | null {
  const k = Math.min(1, SIDE / Math.max(frame.width, frame.height))
  const c = document.createElement('canvas')
  c.width = Math.round(frame.width * k)
  c.height = Math.round(frame.height * k)
  c.getContext('2d')!.drawImage(frame, 0, 0, c.width, c.height)
  let best: CropBox | null = null
  for (const pose of detector.detect(c).landmarks) {
    // doar partea din cadru a corpului: picioarele ies des sub marginea de jos
    const xs = pose.map((p) => clamp01(p.x)), ys = pose.map((p) => clamp01(p.y))
    const top = Math.max(0, Math.min(...ys) - 0.06)   // reperul de sus e nasul: lăsăm loc pentru creștet
    const box = { x: Math.min(...xs), y: top, w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - top }
    if (box.h < MIN_HEIGHT) continue
    if (!best || box.h > best.h) best = box
  }
  return best
}
