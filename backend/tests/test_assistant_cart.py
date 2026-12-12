"""Aphelios și coșul altui cont (#170, Petru): ruta asistentului verifică al cui e coșul înainte să cheme modelul."""
from conftest import make_user

from app.assistant import agent


def test_assistant_refuses_someone_elses_cart(client, monkeypatch):
    calls = []
    monkeypatch.setattr("app.routers.assistant.run_chat", lambda *a, **k: calls.append(a) or {"reply": "ok", "actions": []})
    make_user(client, "a-cos@exemplu.ro")
    cart = client.post("/api/cart").json()["id"]
    client.post(f"/api/cart/{cart}/items", json={"sku": "VF27-GA3", "qty": 1})  # coșul devine al lui A
    msg = {"messages": [{"role": "user", "content": "Ce am în coș?"}], "cart_id": cart}
    assert client.post("/api/assistant/chat", json=msg).status_code == 200  # A: merge

    client.post("/api/auth/logout")
    make_user(client, "b-cos@exemplu.ro")
    assert client.post("/api/assistant/chat", json=msg).status_code == 404  # B cu coșul lui A
    client.post("/api/auth/logout")
    assert client.post("/api/assistant/chat", json=msg).status_code == 404  # vizitator cu coșul lui A
    assert len(calls) == 1  # modelul n-a fost chemat pentru B sau pentru vizitator


def test_assistant_guest_cart_still_works(client, monkeypatch):
    monkeypatch.setattr("app.routers.assistant.run_chat", lambda *a, **k: {"reply": "ok", "actions": []})
    cart = client.post("/api/cart").json()["id"]
    msg = {"messages": [{"role": "user", "content": "Salut"}], "cart_id": cart}
    assert client.post("/api/assistant/chat", json=msg).status_code == 200
    assert agent  # modulul real se importă (fără apel la Claude)
