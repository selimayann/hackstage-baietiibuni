# WAVEZ

**Locul în care artiștii se întâlnesc cu fanii lor.** Proiect HACKSTAGE 2026: o aplicație pentru fani, artiști, părinți și organizatori. Pe ea are loc **VALURI Festival 2027**, un festival fictiv pe litoral. Brandul, artiștii și datele sunt fictive.

Site-ul public: https://valuri.onrender.com

**Pe roluri** (povestea completă în `docs/WAVEZ.md`):
- **fanul** află primul de piesele noi, se abonează la artiști, strânge puncte, prinde bilete la presale și își revinde biletul la un preț corect;
- **părintele** își leagă contul de al copilului și primește o notificare când copilul trece pe la poarta festivalului: o poartă reală, cu Arduino, RFID și barieră laser;
- **artistul** își vede comunitatea și le scrie fanilor, iar mesajul ajunge tradus în limba fiecăruia;
- **organizatorul** are un tablou live al mulțimii și e avertizat din timp când o zonă se aglomerează.

**Ce rămâne de la început** (`docs/PITCH.md`, `docs/RECON.md` §9):
- **prețul final, de la început:** comisioanele apar defalcate chiar la alegerea biletului;
- **un singur coș** pentru bilet, masă, camping și padel, cu checkout simulat;
- **asistent AI (Claude)** care răspunde în limba omului;
- **bilet digital** cu QR, personalizare, check-in și partajare;
- **ușoară și accesibilă:** zero trackere, font găzduit de noi, WCAG 2.2 AA; conturile de sub 18 ani nu văd reclame la alcool, pariuri sau tutun.

## Pentru echipă

1. `git clone <repo>`, apoi deschide Claude Code în folderul proiectului.
2. Scrie **„eu sunt <numele tău>”**. Claude citește `CLAUDE.md` și task-ul tău din `docs/team/`, apoi începe.

| Document | Ce conține |
|---|---|
| `docs/WAVEZ.md` | direcția de acum: povestea, rolurile, cine ce face, drumul de demo |
| `CLAUDE.md` | reguli, cine ce deține, cum rulezi |
| `docs/RECON.md` | ce face aplicația originală (analiza cu REA și Chrome DevTools) |
| `docs/RECON_PROCESS.md` | cum s-a făcut analiza |
| `docs/API_CONTRACT.md` | contractul dintre frontend și backend |
| `docs/PITCH.md` | pitch-ul, scriptul demo-ului, planul B și cifrele de performanță |
| `docs/team/<nume>.md` | task-urile fiecăruia |
| `frontend/src/components/ui/README.md` | componentele UI și tokenii de culoare |
| `AI_USAGE.md` | ce a generat AI-ul (Art. 5.2) |

## Rulare

### Docker (toată aplicația dintr-o comandă, recomandat pentru demo)

```
cp backend/.env.example backend/.env      # Windows: copy backend\.env.example backend\.env ; apoi pune ANTHROPIC_API_KEY
docker compose up --build                 # aplicația: http://localhost:8080, API: http://localhost:8000/docs
```

### Fără Docker (dezvoltare)

**Backend** (Python 3.11+):
```
cd backend
python -m venv .venv
.venv/bin/pip install -r requirements.txt        # Windows: .venv\Scripts\pip ...
cp .env.example .env                             # apoi pune ANTHROPIC_API_KEY
.venv/bin/uvicorn app.main:app --reload --port 8000
```
Pe macOS cu Python 3.9 de sistem, cel mai simplu: `uv venv --python 3.12 .venv && uv pip install --python .venv/bin/python -r requirements.txt`.

**Frontend** (Node 20+):
```
cd frontend
npm install
npm run dev                                      # http://localhost:5173, /api trimis prin proxy la :8000
```

## Stack

- **Frontend:** Vite, React 19, TypeScript, Tailwind v4, react-router, lucide-react, qrcode.react.
- **Backend:** Python FastAPI, date în memorie încărcate din JSON (`backend/app/data/`), starea comenzilor salvată pe disc.
- **Asistent AI:** Claude prin Messages API (`claude-opus-5-5`), cu tool-uri proprii (caută evenimente, verifică disponibilitatea, adaugă în coș).
- **Checkout:** doar simulat. Fără procesatori de plăți și fără date de card reale.

## Reguli

- Nimic copiat de pe aplicația analizată (Art. 5.2, 8.2): `RECON.md` descrie doar comportamentul.
- Brand, artiști și locații fictive (Art. 9.1). Logo-ul și ilustrațiile sunt desenate de noi, în SVG.
- Fără trackere și fără cookie-uri de marketing.
