// Owner: Onete. Planul NIBIRU: harta 3D văzută de sus. Pinii și rutele se pun peste el, în același cadru de 1000 × 640 (plan.ts).
import plan from './map3d/nibiru/plan.webp'

export default function PlanImage() {
  return <img src={plan} alt="" draggable={false} className="absolute inset-0 size-full select-none" />
}
