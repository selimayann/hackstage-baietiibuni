"""Owner: Ayan. Store: catalogul din JSON, plus coșurile, comenzile, biletele și stocul.

Catalogul se încarcă din app/data la pornire. Coșurile, comenzile, biletele și stocul se țin în memorie
pentru viteză și se scriu în baza de date (app/core/db.py) după fiecare modificare, deci nu se pierd
la repornire. Conturile și sesiunile sunt direct în bază (app/core/auth.py).

Rulează un singur proces de backend: memoria e sursa de lucru, baza e sursa de adevăr la pornire.
Ca să resetezi datele demo: `docker compose down -v`, sau șterge backend/.state/valuri.db.
"""
from __future__ import annotations

import json
import secrets
import threading
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.engine import Engine

from app.core import db
from app.core.models import BusProductSeed, EventSeed, ProductSeed

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
_TABLES = {"meta": db.meta, "stock": db.stock, "carts": db.carts, "orders": db.orders, "tickets": db.tickets}


class Store:
    def __init__(self, engine: Engine | None = None) -> None:
        self.lock = threading.RLock()
        self.fee_policy: dict = {"issuing_percent": 6, "platform_fixed": 2.5}
        self.locations: dict[str, str] = {}
        self.artists: dict[str, dict] = {}
        self.events: dict[str, dict] = {}
        self.products: dict[str, dict] = {}
        self.stock: dict[str, int] = {}
        self.carts: dict[str, dict] = {}
        self.orders: dict[str, dict] = {}
        self.tickets: dict[str, dict] = {}
        self.order_seq = 100
        self.engine: Engine | None = engine
        self._saved: dict[str, dict[str, str]] = {}

    def load(self, data_dir: Path = DATA_DIR) -> None:
        raw = json.loads((data_dir / "events.json").read_text(encoding="utf-8"))
        self.fee_policy = raw.get("fee_policy", self.fee_policy)
        self.locations = dict(raw.get("locations", {}))
        self.artists = {a["slug"]: a for a in raw["artists"]}

        for e in raw["events"]:
            EventSeed.model_validate(e)
            for slug in e["artists"]:
                if slug not in self.artists:
                    raise ValueError(f"events.json: artistul '{slug}' din '{e['slug']}' nu există")
            e["_start"] = datetime.fromisoformat(e["starts_at"])
            e["_end"] = datetime.fromisoformat(e["ends_at"])
            self.events[e["slug"]] = e
            for p in e["products"]:
                self._add_product(p, event_slug=e["slug"])

        # Produsele lui Onete (camping, mese, padel). Lipsa fișierului nu e o eroare.
        bookables = data_dir / "bookables.json"
        if bookables.exists():
            braw = json.loads(bookables.read_text(encoding="utf-8"))
            items = braw.get("products", []) if isinstance(braw, dict) else braw
            for p in items:
                ProductSeed.model_validate(p)
                self._add_product(p, event_slug=p.get("event_slug"))

        self.load_buses(data_dir / "buses.json")

    def load_buses(self, path: Path) -> int:
        """Produsele de autobuz ale lui Robert (#276): cheia `products` din buses.json. Restul fișierului (linii,
        stații, orar) e al lui și nu se citește aici. Lipsa fișierului nu e o eroare. Întoarce câte produse a adăugat."""
        if not path.exists():
            return 0
        raw = json.loads(path.read_text(encoding="utf-8"))
        items = raw.get("products", []) if isinstance(raw, dict) else []
        for p in items:
            BusProductSeed.model_validate(p)
            self._add_product(p, event_slug=None)
        return len(items)

    # ------------------------------------------------ persistență în baza de date

    def _rows(self) -> dict[str, dict[str, dict]]:
        """Starea curentă, ca rânduri de tabel: {tabel: {cheie: rând}}."""
        carts = {}
        for cid, c in self.carts.items():
            data = {**c, "hold_expires_at": c["hold_expires_at"].isoformat() if c["hold_expires_at"] else None}
            carts[cid] = {"id": cid, "data": data}
        orders = {
            n: {
                "number": n,
                "user_id": o.get("user_id"),
                "email": str(o["contact"].get("email", "")).lower(),
                "created_at": o["created_at"],
                "grand_total": float(o["totals"]["grand_total"]),
                "data": o,
            }
            for n, o in self.orders.items()
        }
        tickets = {
            code: {
                "code": code, "order_number": t["order"], "sku": t["sku"], "status": t["status"],
                "holder_name": t["holder_name"], "valid_on": t["valid_on"], "checked_in_at": t["checked_in_at"],
                "assigned_to": t.get("assigned_to"), "run_id": t.get("run_id"), "seat": t.get("seat"),
            }
            for code, t in self.tickets.items()
        }
        return {
            "meta": {"order_seq": {"key": "order_seq", "value": str(self.order_seq)}},
            "stock": {sku: {"sku": sku, "qty": qty} for sku, qty in self.stock.items()},
            "carts": carts,
            "orders": orders,
            "tickets": tickets,
        }

    def save(self) -> None:
        """Scrie în bază doar rândurile care s-au schimbat de la ultima salvare, într-o singură tranzacție."""
        if self.engine is None:
            return
        now = datetime.now(timezone.utc)
        current = {name: {k: (json.dumps(r, sort_keys=True, ensure_ascii=False), r) for k, r in rows.items()}
                   for name, rows in self._rows().items()}
        with self.engine.begin() as conn:
            for name in ("meta", "stock", "carts", "orders", "tickets"):  # comenzile înaintea biletelor (cheie străină)
                table, prev = _TABLES[name], self._saved.get(name, {})
                changed = [json.loads(js) for k, (js, _) in current[name].items() if prev.get(k) != js]
                for row in changed:
                    if name == "carts":
                        row["updated_at"] = now
                    elif name == "orders":
                        row["created_at"] = datetime.fromisoformat(row["created_at"])
                db.upsert(conn, table, changed)
                gone = [k for k in prev if k not in current[name]]
                if gone:
                    key = list(table.primary_key.columns)[0]
                    conn.execute(table.delete().where(key.in_(gone)))
        self._saved = {name: {k: js for k, (js, _) in rows.items()} for name, rows in current.items()}

    def restore(self) -> None:
        """La pornire: încarcă din bază comenzile, biletele, stocul și coșurile."""
        if self.engine is None:
            return
        db.init_db(self.engine)
        with self.engine.connect() as conn:
            seq = conn.execute(select(db.meta.c.value).where(db.meta.c.key == "order_seq")).scalar()
            if seq:
                self.order_seq = int(seq)
            for sku, qty in conn.execute(select(db.stock.c.sku, db.stock.c.qty)):
                if sku in self.stock:  # SKU-urile scoase din seed sunt ignorate
                    self.stock[sku] = qty
            for number, user_id, data in conn.execute(select(db.orders.c.number, db.orders.c.user_id, db.orders.c.data)):
                self.orders[number] = {**data, "user_id": user_id}
                # comenzile dinainte de tokenul de acces primesc unul acum; se văd doar din contul lor
                self.orders[number].setdefault("access_token", secrets.token_urlsafe(24))
            for r in conn.execute(select(db.tickets)).mappings():
                if r["sku"] in self.products:
                    self.tickets[r["code"]] = {
                        "code": r["code"], "sku": r["sku"], "order": r["order_number"], "holder_name": r["holder_name"],
                        "status": r["status"], "checked_in_at": r["checked_in_at"], "valid_on": r["valid_on"],
                        "assigned_to": r["assigned_to"], "run_id": r["run_id"], "seat": r["seat"],
                    }
            for cid, c in conn.execute(select(db.carts.c.id, db.carts.c.data)):
                c = dict(c)
                c["hold_expires_at"] = datetime.fromisoformat(c["hold_expires_at"]) if c["hold_expires_at"] else None
                c["items"] = [i for i in c["items"] if i["sku"] in self.products]
                self.carts[cid] = c
        for o in self.orders.values():  # biletele unui produs scos din seed nu mai există
            o["ticket_codes"] = [c for c in o["ticket_codes"] if c in self.tickets]
        self.save()  # prima pornire: scrie stocul din seed

    def _add_product(self, p: dict, event_slug: str | None) -> None:
        if p["sku"] in self.products:
            raise ValueError(f"SKU duplicat: {p['sku']}")
        p["event_slug"] = event_slug
        self.products[p["sku"]] = p
        self.stock[p["sku"]] = int(p["stock"])


store = Store(db.make_engine())
store.load()
store.restore()
