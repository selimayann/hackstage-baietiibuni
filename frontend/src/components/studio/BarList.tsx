// Owner: Petru. Bare orizontale cu o singură serie: eticheta, bara (culoarea primară) și valoarea scrisă.
// Valoarea e text, deci informația nu depinde de culoare; lista e și tabelul accesibil.
type Row = { label: string; value: number }

export default function BarList({
  rows,
  format = (v) => v.toLocaleString('ro-RO'),
  label,
}: {
  rows: Row[]
  format?: (v: number) => string
  /** descrierea pentru cititoarele de ecran */
  label: string
}) {
  const max = Math.max(...rows.map((r) => r.value), 1)
  return (
    <ul aria-label={label} className="flex flex-col gap-2.5">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[minmax(6rem,9rem)_1fr_auto] items-center gap-3 text-sm" title={`${r.label}: ${format(r.value)}`}>
          <span className="truncate text-ink">{r.label}</span>
          <span aria-hidden="true" className="h-2.5 rounded-r-full bg-subtle">
            <span className="block h-full rounded-r-full bg-primary" style={{ width: `${Math.max((r.value / max) * 100, 1.5)}%` }} />
          </span>
          <span className="tabular-nums text-muted">{format(r.value)}</span>
        </li>
      ))}
    </ul>
  )
}
