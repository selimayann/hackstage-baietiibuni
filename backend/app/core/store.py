"""Owner: Ayan. Store în memorie: încarcă seed-ul la pornire și ține coșurile, comenzile și biletele.

Datele dispar la repornirea serverului; pentru demo e suficient.
"""
from __future__ import annotations

import json
import threading
from datetime import datetime
from pathlib import Path

from app.core.models import EventSeed, ProductSeed

DATA_DIR = Path(__file__).resolve().parent.parent / "data"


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

    def _add_product(self, p: dict, event_slug: str | None) -> None:
        if p["sku"] in self.products:
            raise ValueError(f"SKU duplicat: {p['sku']}")
        p["event_slug"] = event_slug
        self.products[p["sku"]] = p
        self.stock[p["sku"]] = int(p["stock"])


store = Store()
store.load()
