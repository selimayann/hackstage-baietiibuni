"""Owner: Onete. Date pentru hartă, locații, FAQ, regulament, camping. Folosite de routere și de asistent (Petru).
Semnăturile sunt fixate în docs/API_CONTRACT.md."""


def list_places(category: str | None = None) -> list[dict]:
    raise NotImplementedError


def list_locations() -> list[dict]:
    raise NotImplementedError


def list_faq() -> list[dict]:
    raise NotImplementedError


def get_regulament() -> str:
    raise NotImplementedError


def camping_availability(date_from: str, date_to: str, guests: int) -> list[dict]:
    raise NotImplementedError
