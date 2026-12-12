// Owner: Onete. Planul festivalului: harta 3D văzută de sus. Pinii și rutele se pun peste el, în același cadru de 1000 × 640 (plan.ts).
import beach from './map3d/beach/plan.webp'
import nibiru from './map3d/nibiru/plan.webp'
import type { SiteName } from './route'

export default function PlanImage({ site = 'valuri' }: { site?: SiteName }) {
  return <img src={site === 'valuri' ? nibiru : beach} alt="" draggable={false} className="absolute inset-0 size-full select-none" />
}
