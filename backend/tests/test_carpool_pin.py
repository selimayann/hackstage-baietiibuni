"""#311: codul de urcare din carpooling nu se poate ghici încercând."""
from app.core import carpool, docstore


def test_dupa_5_coduri_gresite_urcarea_cu_cod_se_blocheaza(monkeypatch):
    ride = {"id": "r-test", "driver_id": 7}
    monkeypatch.setattr(carpool, "_get_ride", lambda rid: ride)
    monkeypatch.setattr(carpool.docstore, "find", lambda *a, **k: [{"id": "b1", "pin": "123456", "status": "confirmed",
                                                                      "passenger_id": 8, "total": 30, "seats": 1}])
    paid = []
    monkeypatch.setattr(carpool, "_pay_driver", lambda *a: paid.append(a))
    monkeypatch.setattr(carpool, "mine", lambda u: {"ok": True})
    docstore.delete(carpool.BOARD_FAILS, "r-test")
    driver = {"id": 7}
    import pytest
    from app.core.errors import Conflict, Invalid
    for _ in range(carpool.MAX_BOARD_FAILS):
        with pytest.raises(Invalid):
            carpool.board(driver, "r-test", "000000")
    with pytest.raises(Conflict):          # blocat, chiar și cu codul bun
        carpool.board(driver, "r-test", "123456")
    assert paid == []
    docstore.delete(carpool.BOARD_FAILS, "r-test")
