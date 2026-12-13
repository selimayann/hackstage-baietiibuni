// Owner: Alex (#270). Siluetele plate ale produselor, fără three.js: le folosesc și miniaturile din galerie
// (TeeThumb), ca pagina /merch să nu încarce biblioteca 3D până nu deschide cineva tricoul în 3D.
import type { MerchProduct } from '../../api/merch'

export type P = [number, number]

// Jumătatea dreaptă a siluetei, de la mijlocul gâtului, în sensul acelor de ceas. Unități: ~1 = jumătate de piept.
export const SHAPES: Record<MerchProduct, { front: P[]; back: P[]; print: { top: number; width: number } }> = {
  tricou: {
    front: [[0, 1.06], [0.14, 1.1], [0.24, 1.2], [0.29, 1.31], [0.55, 1.25], [0.8, 1.16], [1.05, 0.98], [1.3, 0.74],
      [1.08, 0.5], [0.86, 0.64], [0.7, 0.7], [0.69, 0.3], [0.68, -0.4], [0.7, -1.18], [0.35, -1.21], [0, -1.22]],
    back: [[0, 1.24], [0.16, 1.26], [0.29, 1.31]],
    print: { top: 0.99, width: 1.0 },
  },
  hanorac: {
    front: [[0, 1.12], [0.18, 1.16], [0.3, 1.28], [0.58, 1.22], [0.84, 1.12], [1.02, 0.7], [1.18, 0.1], [1.3, -0.55],
      [1.06, -0.66], [1.0, -0.05], [0.86, 0.45], [0.74, 0.62], [0.74, 0.2], [0.74, -0.9], [0.71, -1.22], [0.35, -1.25], [0, -1.26]],
    back: [[0, 1.24], [0.18, 1.26], [0.3, 1.28]],
    print: { top: 0.8, width: 0.8 },   // sub șnururi
  },
}
// Gluga lăsată pe spate (#270, Alex): mai joasă și mai lată decât capul, cu vârful ușor ascuțit, ca la un hanorac adevărat.
export const HOOD: P[] = [[0, 1.7], [0.2, 1.69], [0.42, 1.6], [0.56, 1.42], [0.58, 1.24], [0.46, 1.1], [0, 1.04]]

function chaikin(pts: P[], rounds: number): P[] {
  let out = pts
  for (let r = 0; r < rounds; r++) {
    const next: P[] = []
    for (let i = 0; i < out.length; i++) {
      const [ax, ay] = out[i], [bx, by] = out[(i + 1) % out.length]
      next.push([ax + (bx - ax) * 0.25, ay + (by - ay) * 0.25], [ax + (bx - ax) * 0.75, ay + (by - ay) * 0.75])
    }
    out = next
  }
  return out
}

/** Conturul din față, ca drum SVG (y în jos). Aceleași puncte ca modelul 3D desenat din cod. */
export function svgOutline(product: MerchProduct): string {
  const right = SHAPES[product].front
  const full: P[] = [...right, ...right.slice(1, -1).reverse().map(([x, y]) => [-x, y] as P)]
  return chaikin(full, 2).map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(3)} ${(-y).toFixed(3)}`).join(' ') + 'Z'
}
export const SVG_PRINT = SHAPES
