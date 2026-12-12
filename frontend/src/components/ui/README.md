# Componentele UI (Denis)

Importați totul din `components/ui`:

```tsx
import { Button, Card, Badge, Price, PriceBreakdown, QuantityStepper, EmptyState, ErrorState, PageSpinner } from '../../components/ui'
```

| Componentă | La ce folosește | Exemplu |
|---|---|---|
| `Button` | Orice acțiune. Variante `primary`, `accent` (CTA „Cumpără”), `secondary`, `ghost`, `danger`. Cu `to="/cos"` devine link. `loading` arată spinner. | `<Button variant="accent" to="/evenimente">Cumpără bilet</Button>` |
| `Card` | Panou. `interactive` pentru carduri clicabile, `as="article"`. | `<Card as="article" interactive>…</Card>` |
| `Badge` | Etichete: `tone` = neutral, primary, accent, success, warning, danger. | `<Badge tone="warning">Ultimele 20</Badge>` |
| `Input`, `Select`, `Checkbox` | Formulare. `label` e obligatoriu; `error` și `hint` sunt legate automat prin aria. | `<Input label="Email" type="email" error={err} />` |
| `Tabs` | Tab-uri accesibile (săgeți, Home/End). Controlate cu `value`/`onChange`. | `<Tabs label="Zile" tabs={[…]} value={day} onChange={setDay}>…</Tabs>` |
| `Dialog` | Modal pe `<dialog>` nativ. Esc și click pe fundal închid. | `<Dialog open={o} onClose={…} title="Personalizează biletul" footer={…}>…</Dialog>` |
| `Spinner`, `PageSpinner` | Încărcare. | `{loading && <PageSpinner />}` |
| `EmptyState` | Liste goale. | `<EmptyState title="Coșul e gol" action={<Button to="/evenimente">Vezi evenimente</Button>} />` |
| `ErrorState` | Erori de rețea/API, cu `onRetry`. | `<ErrorState error={e} onRetry={reload} />` |
| `QuantityStepper` | − / + pentru cantitate. | `<QuantityStepper label="bilete GA" value={q} onChange={setQ} max={10} />` |
| `Price` | Preț final în RON, cu „include comisioane”. `from` → „de la”. | `<Price amount={p.price_total} oldAmount={p.old_price} />` |
| `PriceBreakdown` | Defalcarea: bază + comisioane = total. | `<PriceBreakdown base={p.base_price} fees={p.fees} qty={2} />` |
| `formatRON` | Formatare simplă. | `formatRON(149.5)` → „149,50 RON” |

## Culori (tokeni din `index.css`)

Folosiți tokenii, nu culori brute, ca tema dark să meargă singură:
`bg-canvas`, `bg-surface`, `bg-subtle`, `text-ink`, `text-muted`, `border-line`,
`bg-primary` + `text-on-primary`, `text-primary`, `bg-accent` + `text-on-accent`,
`text-success` / `bg-success-soft`, `text-warning` / `bg-warning-soft`, `text-danger` / `bg-danger-soft`.
Fundal decorativ cu valuri: clasa `bg-waves` (text alb pe ea).
