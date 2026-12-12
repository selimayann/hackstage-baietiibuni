"""#210, la intrare: la o poartă se face coadă → cei cu bilet care n-au intrat află ce poartă e liberă."""
from datetime import datetime, timezone

import pytest

from app.core import crowdflow, db, docstore
from app.core.store import store
from tests.test_market import buy
from tests.test_wavez import account


def gate(slug, name, wait, forecast, better=None):
    return {"slug": slug, "name": name, "wait_minutes": wait, "forecast_minutes": forecast, "better": better}


DOORS = [gate("poarta-vest", "Poarta de acces 1", 25, 30, better="poarta-sud"), gate("poarta-sud", "Poarta de acces 2", 1, 2)]


@pytest.fixture(autouse=True)
def fresh():
    for key in ("gate:poarta-vest", "gate:poarta-sud"):
        docstore.delete("core.crowd", key)


def gate_notes(client):
    return [n for n in client.get("/api/me/notifications").json() if n["kind"] == "gate"]


def test_coada_la_poarta_anunta_doar_pe_cei_cu_bilet_care_n_au_intrat_si_nu_se_repeta():
    afara, _ = account(first_name="Afara")
    buy(afara)
    inauntru, user_in = account(first_name="Inauntru")
    buy(inauntru)
    with store.engine.begin() as conn:  # a trecut deja de poartă
        conn.execute(db.gate_events.insert().values(user_id=user_in["id"], fan_name="Inauntru", event="intrat",
                                                    gate="poarta-vest", created_at=datetime.now(timezone.utc)))
    fara_bilet, _ = account(first_name="Fara")

    assert crowdflow.gate_queues(DOORS) == ["poarta-vest"]
    note = gate_notes(afara)
    assert len(note) == 1
    assert note[0]["title"] == "La Poarta de acces 1 se face coadă"
    assert "Mergi la Poarta de acces 2" in note[0]["body"] and note[0]["link"] == "/harta?place=poarta-sud"
    assert gate_notes(inauntru) == [] and gate_notes(fara_bilet) == []

    assert crowdflow.gate_queues(DOORS) == []          # aceeași poartă, în aceleași 10 minute: nimic nou
    assert len(gate_notes(afara)) == 1


def test_fara_poarta_libera_nu_trimite_nimic():
    assert crowdflow.gate_queues([gate("poarta-vest", "Poarta de acces 1", 25, 30), gate("poarta-sud", "Poarta de acces 2", 20, 25)]) == []
