// Owner: Onete. Stadioanele: fețe așezate în inel, după un profil [rază, înălțime] care se poate schimba cu unghiul.
import * as THREE from 'three'
import type { Hex, Kit } from '../kit'

type Profile = (a: number) => [number, number][]
export const ringFaces = (k: Kit, on: (a: number, r: number) => [number, number], n: number, open: (a: number) => boolean) =>
  (profile: Profile, color: (i: number, row: number) => Hex, o?: { glow?: boolean; kind?: 'gloss' | 'metal' }) => {
    const bins = new Map<Hex, number[]>()
    for (let i = 0; i < n; i++) {
      const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2]
      if (open((a + b) / 2)) continue
      const [p, q] = [profile(a), profile(b)]
      for (let j = 0; j + 1 < p.length; j++) {
        const c = color(i, j)
        const list = bins.get(c) ?? []
        const v = (ang: number, [r, y]: [number, number]) => { const [x, z] = on(ang, r); return [x, y, z] }
        const [s, t, u, w] = [v(a, p[j]), v(b, q[j]), v(b, q[j + 1]), v(a, p[j + 1])]
        list.push(...s, ...u, ...t, ...s, ...w, ...u, ...s, ...t, ...u, ...s, ...u, ...w) // două fețe: se vede și dinăuntru
        bins.set(c, list)
      }
    }
    for (const [c, at] of bins) k.geo(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3)), c, 0, 0, 0, o)
  }
/** Elipsă puțin pătrată: un punct la unghiul `a` și la `r` din rază. */
export const oval = ({ x, z, turn, across, along }: { x: number; z: number; turn: number; across: number; along: number }, power = 2.35) => (a: number, r: number): [number, number] => {
  const [c, s] = [Math.cos(a), Math.sin(a)]
  const [u, v] = [Math.sign(c) * Math.abs(c) ** (2 / power) * across * r, Math.sign(s) * Math.abs(s) ** (2 / power) * along * r]
  return [x + u * Math.cos(turn) + v * Math.sin(turn), z - u * Math.sin(turn) + v * Math.cos(turn)]
}
/** Un om din tribune. */
export const fan = (k: Kit) => { k.box(0.75, 1, 0.5, '#ffffff', 0, 0.25); k.box(0.42, 0.45, 0.42, '#e8b890', 0, 1.25) }
