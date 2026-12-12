"""Owner: Ayan. Store în memorie: încarcă seed-ul la pornire și ține coșurile, comenzile și biletele.

Comenzile, biletele, stocul și coșurile se salvează în STATE_FILE (implicit backend/.state/state.json,
ignorat de git), deci supraviețuiesc repornirilor cu --reload. Ca să resetezi datele demo: șterge fișierul.
STATE_FILE=off dezactivează salvarea.
"""
from __future__ import annotations

import json
import os
import threading
from datetime import datetime
from pathlib import Path

from app.core.models import EventSeed, ProductSeed

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
DEFAULT_STATE_FILE = Path(__file__).resolve().parents[2] / ".state" / "state.json"


class Store:
    def __init__(self) -> None:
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
        state = os.environ.get("STATE_FILE", "").strip()
        self.state_file: Path | None = None if state.lower() == "off" else Path(state) if state else DEFAULT_STATE_FILE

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

    # ------------------------------------------------ persistență (comenzi, bilete, stoc, coșuri)

    def save(self) -> None:
        """Scriere atomică după fiecare modificare, ca o repornire a serverului să nu piardă comenzile."""
        if not self.state_file:
            return
        carts = {
            cid: {**c, "hold_expires_at": c["hold_expires_at"].isoformat() if c["hold_expires_at"] else None}
            for cid, c in self.carts.items()
        }
        data = {
            "order_seq": self.order_seq,
            "stock": self.stock,
            "orders": self.orders,
            "tickets": self.tickets,
            "carts": carts,
        }
        self.state_file.parent.mkdir(parents=True, exist_ok=True)
        tmp = self.state_file.with_suffix(".tmp")
        tmp.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        os.replace(tmp, self.state_file)

    def restore(self) -> None:
        if not self.state_file or not self.state_file.exists():
            return
        try:
            data = json.loads(self.state_file.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            print(f"[store] {self.state_file} e corupt; pornesc cu stare curată.")
            return
        self.order_seq = data.get("order_seq", self.order_seq)
        for sku, qty in data.get("stock", {}).items():
            if sku in self.stock:  # SKU-urile scoase din seed sunt ignorate
                self.stock[sku] = qty
        self.orders = data.get("orders", {})
        self.tickets = {c: t for c, t in data.get("tickets", {}).items() if t.get("sku") in self.products}
        for cid, c in data.get("carts", {}).items():
            c["hold_expires_at"] = datetime.fromisoformat(c["hold_expires_at"]) if c["hold_expires_at"] else None
            c["items"] = [i for i in c["items"] if i["sku"] in self.products]
            self.carts[cid] = c

    def _add_product(self, p: dict, event_slug: str | None) -> None:
        if p["sku"] in self.products:
            raise ValueError(f"SKU duplicat: {p['sku']}")
        p["event_slug"] = event_slug
        self.products[p["sku"]] = p
        self.stock[p["sku"]] = int(p["stock"])


store = Store()
store.load()
store.restore()
