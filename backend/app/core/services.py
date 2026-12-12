"""Owner: Ayan. Funcțiile interne folosite de routere și de tool-urile asistentului (Petru).
Semnăturile sunt fixate în docs/API_CONTRACT.md. Nu le schimba fără să anunți echipa."""


def list_events(q=None, date_from=None, date_to=None, location=None, tag=None) -> list[dict]:
    raise NotImplementedError


def get_event(slug: str) -> dict | None:
    raise NotImplementedError


def get_product(sku: str) -> dict | None:
    raise NotImplementedError


def create_cart() -> dict:
    raise NotImplementedError


def add_item(cart_id: str, sku: str, qty: int, selection: dict | None = None) -> dict:
    raise NotImplementedError


def get_cart(cart_id: str) -> dict | None:
    raise NotImplementedError
