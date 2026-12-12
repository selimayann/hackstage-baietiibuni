// Owner: Onete. Planul festivalului: harta 3D văzută de sus. Pinii și rutele se pun peste el, în același cadru de 1000 × 640 (plan.ts).
import nibiru from './map3d/nibiru/plan.webp'

export default function PlanImage({ src = nibiru }: { src?: string }) {
  return <img src={src} alt="" draggable={false} className="absolute inset-0 size-full select-none" />
}
