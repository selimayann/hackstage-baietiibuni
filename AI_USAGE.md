# Utilizarea AI în proiect

Fișier cerut de regulamentul HACKSTAGE 2026 (Art. 5.2).

Fiecare membru își completează **doar secțiunea lui** (așa evităm conflictele la merge): un rând pe fiecare parte generată sau asistată de AI.

## Unelte folosite

| Unealtă | La ce |
|---|---|
| Claude Code (model Claude Opus 5.5) | analiza nibiru.net, documentația, codul |
| REA (MCP `rea` + skill `reverse-engineer-anything`) | analiza statică a bundle-urilor JS publice |
| Chrome DevTools MCP | observarea request-urilor făcute de browser ca vizitator |
| Claude API (Messages API, `claude-opus-5-5`) | asistentul AI din aplicație, la runtime |

## Reguli respectate

- Niciun cod sursă de pe nibiru.net nu e copiat (Art. 5.2, 8.2). Analiza descrie doar comportamentul.
- Nimic NIBIRU: fără logo, poze, texte sau mărci (Art. 9.1). Datele sunt fictive.
- Checkout-ul e doar simulat, fără plăți reale.

Format pentru rânduri: `| data | fișier sau parte | ce a făcut AI-ul | verificat de om (da/nu) |`

## Ayan

| Data | Fișier sau parte | Ce a făcut AI-ul | Verificat |
|---|---|---|---|
| 2026-12-12 | `docs/RECON.md`, `docs/RECON_PROCESS.md` | Analiza pasivă a nibiru.net (REA, Chrome DevTools) și redactarea raportului | da |
| 2026-12-12 | `docs/rea-evidence-checkout.json` | Export automat al dovezilor REA | n/a |
| 2026-12-12 | `CLAUDE.md`, `docs/team/*.md`, `docs/API_CONTRACT.md` | Împărțirea pe echipă, task-urile și contractul API | da |
| 2026-12-12 | `frontend/src/api/*`, `frontend/src/state/CartContext.tsx`, `frontend/src/App.tsx`, `backend/app/main.py`, fișierele goale de pagini și routere | Scheletul proiectului, ca să putem lucra în paralel | da |
| 2026-12-12 | `frontend/` (scaffold) | Template Vite React TS (`npm create vite`) | n/a |
| 2026-12-12 | `backend/app/data/events.json` | Date fictive generate cu Claude: 12 evenimente, 20 de artiști, bilete pe categorii | da |
| 2026-12-12 | `backend/app/core/*`, `backend/app/routers/{catalog,cart,checkout,tickets}.py`, `backend/app/main.py` | Catalog, motorul de prețuri, coș cu rezervare și conflicte, checkout simulat, bilete QR (Claude Code) | da (testat cap-coadă) |

## Robert

| Data | Fișier sau parte | Ce a făcut AI-ul | Verificat |
|---|---|---|---|
| 2026-12-12 | `frontend/src/components/discovery/*` | Componentele de descoperire (EventCard, PriceTag, FeeBreakdown, TicketTierCard, SearchBar, stări), hook-uri cu fallback și date de test fictive | nu |
| 2026-12-12 | `frontend/src/pages/discovery/*` | Paginile Acasă, Evenimente, Calendar, Eveniment (cu selectorul de bilete) și Artist | nu |
| 2026-12-12 | `frontend/src/pages/discovery/*` | Adaptare la API-ul real al lui Ayan (descriere HTML, calendar, „Urmează”), testat cu Playwright | nu |

## Alex

| Data | Fișier sau parte | Ce a făcut AI-ul | Verificat |
|---|---|---|---|

## Petru

| Data | Fișier sau parte | Ce a făcut AI-ul | Verificat |
|---|---|---|---|

## Onete

| Data | Fișier sau parte | Ce a făcut AI-ul | Verificat |
|---|---|---|---|

## Denis

| Data | Fișier sau parte | Ce a făcut AI-ul | Verificat |
|---|---|---|---|
