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
| `Dialog` | Modal pe `<dialog>` nativ. Esc și click pe fundal închid. `size="sheet"`: pe telefon tot ecranul, pe desktop sus, centrat. | `<Dialog open={o} onClose={…} title="Personalizează biletul" footer={…}>…</Dialog>` |
| `Spinner`, `PageSpinner` | Încărcare. | `{loading && <PageSpinner />}` |
| `EmptyState` | Liste goale. | `<EmptyState title="Coșul e gol" action={<Button to="/evenimente">Vezi evenimente</Button>} />` |
| `PageHeader` | Antetul fiecărei pagini: etichetă, titlu (aceeași mărime peste tot), descriere, acțiuni. `tone="hud"` pe paginile HUD. | `<PageHeader eyebrow="Familie" title="Copiii tăi la festival" description="…" actions={<Button>Adaugă</Button>} />` |
| `ErrorState` | Erori de rețea/API, cu `onRetry`. | `<ErrorState error={e} onRetry={reload} />` |
| `QuantityStepper` | − / + pentru cantitate. | `<QuantityStepper label="bilete GA" value={q} onChange={setQ} max={10} />` |
| `Price` | Preț final în RON, cu „include comisioane”. `from` → „de la”. | `<Price amount={p.price_total} oldAmount={p.old_price} />` |
| `PriceBreakdown` | Defalcarea: bază + comisioane = total. | `<PriceBreakdown base={p.base_price} fees={p.fees} qty={2} />` |
| `formatRON` | Formatare simplă. | `formatRON(149.5)` → „149,50 RON” |

## Tema (festival pe litoral, închisă la culoare)

Folosiți tokenii, nu culori brute (`slate-*`, `amber-*`, `sky-*`), ca să arate la fel peste tot și să treacă contrastul:

| Token | Valoare | La ce |
|---|---|---|
| `bg-canvas` | slate-950 | fundalul paginii |
| `bg-surface` / `bg-subtle` | alb 5% / 10% | carduri, zone discrete |
| `bg-raised` | slate-900 | meniuri, dialoguri (opac) |
| `text-ink` / `text-muted` | alb / alb 70% | text principal / secundar |
| `border-line`, `ring-line` / `ring-line-strong` | alb 10% / 20% | contururi |
| `bg-primary` + `text-on-primary` | amber-400 + negru | butoanele principale, CTA |
| `text-price` | amber-300 | prețuri |
| `text-link` sau clasa `link` | sky-400, subliniat | linkuri în text |
| `text-success` / `bg-success-soft`, `warning`, `danger` | | stări |

**Forme:** butoane `rounded-full` (deja în `Button`), carduri `rounded-3xl ring-1 ring-line` (deja în `Card`).
**Titluri:** tot site-ul folosește Inter (`font-sans`). `h1`, `h2` sunt automat groase (800), cu litere mari și mici, strânse (−0.035em / −0.03em); `h3` 700. Nu mai puneți `uppercase` pe titluri. Anton (`font-display`) rămâne doar pentru afiș: logo, cifre mari, numărătoare, line-up.
**Fundal decorativ:** clasa `bg-waves` (apus auriu peste mare).
**Pe Acasă** header-ul e transparent și fix peste banner: banner-ul trebuie să înceapă de sus, cu `pt-20` sau mai mult ca textul să nu intre sub header.

## Mesaje scurte (Toast)

```tsx
import { toast } from '../../components/ui/Toast'
toast({ title: 'Adăugat în coș', body: 'Prețul afișat e cel final.', action: { to: '/cos', label: 'Vezi coșul' }, tone: 'success' })
```
`<Toaster />` e montat o singură dată, în `Layout.tsx`. Mesajele apar sus, sub antet, dispar după 5 secunde și sunt anunțate de cititoarele de ecran (`role="status"`). „Adăugat în coș” apare deja singur, oriunde se adaugă ceva în coș: nu-l mai apelați voi.

## Bara de jos de pe telefon

Sub 1024 px, `Layout.tsx` are o bară de navigare fixă jos. Dacă aveți ceva `fixed` jos, folosiți `bottom-[calc(var(--bottom-nav-h,0px)+1rem)]`.

## Tokens WAVEZ (#176)

- **Culori:** `primary` (auriu) e accentul: acțiunea principală și prețul. `secondary` (cyan) e a doua culoare, folosită și de `link` și de focus. Restul sunt neutre (`ink`, `muted`, `surface`, `subtle`, `line`). `success`, `warning` și `danger` se folosesc doar pentru stări.
- **Colțuri:** `rounded-field` (12px) pentru câmpuri, chip-uri și elemente din meniu; `rounded-card` (20px) pentru carduri, panouri și dialoguri; `rounded-media` (24px) pentru poze mari. Butoanele sunt `rounded-full`.
- **Spațiere:** scara Tailwind de 4px (1 2 3 4 6 8 12 20). Între secțiuni se folosește `py-section`. Pentru lățime și margini laterale, folosiți `container-page` (max 80rem, cu 16/24/32px pe laterale).
- **Mișcare:** curba `ease-soft`, cu 120 ms la apăsare, 200 ms la hover și 400 ms la apariții. Clasa `press` strânge elementul la 0.97 cât e apăsat. Clasa `reveal` face elementul să apară discret la derulare; `Card` o are deja. `prefers-reduced-motion` e tratat global.
- **Butoane:** o singură formă (pastilă), cu două variante principale: `primary` (plin) și `secondary` (contur).
- **Carduri:** fundal ușor transparent, cu blur, bordură fină, fără umbră.
