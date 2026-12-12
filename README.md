# VALURI

Proiect HACKSTAGE 2026: aplicație de stațiune și festival pe litoral, cu bilete, calendar, hartă, coș cu prețuri transparente, checkout simulat și asistent AI. Brandul și datele sunt fictive.

## Pentru echipă

1. `git clone <repo>`, apoi deschide Claude Code în folderul proiectului.
2. Scrie **„eu sunt <numele tău>”**. Claude citește `CLAUDE.md` și task-ul tău din `docs/team/`, apoi începe.

| Document | Ce conține |
|---|---|
| `CLAUDE.md` | reguli, cine ce deține, cum rulezi |
| `docs/RECON.md` | ce face aplicația originală (analiza cu REA și Chrome DevTools) |
| `docs/RECON_PROCESS.md` | cum s-a făcut analiza |
| `docs/API_CONTRACT.md` | contractul dintre frontend și backend |
| `docs/team/<nume>.md` | task-urile fiecăruia |

## Rulare

**Backend:**
```
cd backend
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
copy .env.example .env
.venv\Scripts\uvicorn app.main:app --reload --port 8000
```

**Frontend:**
```
cd frontend
npm install
npm run dev
```
