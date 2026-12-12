from conftest import CONTACT, make_user, pay


def _register(client, email, password="parola123"):
    return client.post("/api/auth/register", json={
        "email": email, "password": password, "first_name": "Ana", "last_name": "Pop"})


def test_register_verify_login_logout(client):
    r = _register(client, "Ana.Flux@Exemplu.ro")
    assert r.status_code == 200
    body = r.json()
    assert body["needs_verification"] and body["user"] is None and body["email"] == "ana.flux@exemplu.ro"
    assert client.get("/api/auth/me").json() == {"user": None}

    r = client.post("/api/auth/login", json={"email": "ana.flux@exemplu.ro", "password": "parola123"})
    assert r.json()["needs_verification"]  # nu intri până nu confirmi emailul
    code = r.json()["demo_code"]

    assert client.post("/api/auth/verify", json={"email": "ana.flux@exemplu.ro", "code": "000000" if code != "000000" else "111111"}).status_code == 400
    r = client.post("/api/auth/verify", json={"email": "ana.flux@exemplu.ro", "code": code})
    assert r.status_code == 200
    assert "httponly" in r.headers["set-cookie"].lower()
    assert client.get("/api/auth/me").json()["user"]["email"] == "ana.flux@exemplu.ro"

    assert _register(client, "ana.flux@exemplu.ro").status_code == 409  # cont existent
    client.post("/api/auth/logout")
    assert client.get("/api/auth/me").json() == {"user": None}
    assert client.get("/api/me/orders").status_code == 401

    assert client.post("/api/auth/login", json={"email": "ana.flux@exemplu.ro", "password": "gresita123"}).status_code == 401
    assert client.post("/api/auth/login", json={"email": "nimeni@exemplu.ro", "password": "parola123"}).status_code == 401
    assert client.post("/api/auth/login", json={"email": "ana.flux@exemplu.ro", "password": "parola123"}).json()["user"]


def test_password_rules(client):
    assert _register(client, "slab@exemplu.ro", "scurta1").status_code == 400
    assert _register(client, "slab@exemplu.ro", "faracifre").status_code == 400
    assert _register(client, "nu-e-email", "parola123").status_code == 400


def test_password_is_hashed():
    from sqlalchemy import select

    from app.core import auth, db
    from app.core.store import store

    auth.register("hash@exemplu.ro", "parola123", "A", "B")
    with store.engine.connect() as conn:
        stored = conn.execute(select(db.users.c.password_hash).where(db.users.c.email == "hash@exemplu.ro")).scalar()
    assert "parola123" not in stored and stored.startswith("scrypt$")
    assert auth.check_password("parola123", stored) and not auth.check_password("parola124", stored)


def test_otp_attempts_are_limited(client):
    code = _register(client, "incercari@exemplu.ro").json()["demo_code"]
    wrong = "000000" if code != "000000" else "111111"
    for _ in range(5):
        assert client.post("/api/auth/verify", json={"email": "incercari@exemplu.ro", "code": wrong}).status_code == 400
    # după 5 greșeli, nici codul corect nu mai merge: trebuie cerut altul
    assert client.post("/api/auth/verify", json={"email": "incercari@exemplu.ro", "code": code}).status_code == 429


def test_orders_belong_to_account(client, cart):
    # comandă ca vizitator, înainte de cont: se leagă de cont cu tokenul ei, nu după email
    client.post(f"/api/cart/{cart}/items", json={"sku": "VF27-GA3", "qty": 1})
    guest = pay(client, cart, contact={**CONTACT, "email": "legat@exemplu.ro"}).json()
    guest_order = guest["number"]

    make_user(client, "legat@exemplu.ro")
    assert client.get("/api/me/orders").json() == []  # în demo, emailul nu e dovedit: nimic nu se preia singur
    assert client.post("/api/me/orders/claim", json={"number": guest_order, "token": "gresit"}).status_code == 404
    assert client.post("/api/me/orders/claim", json={"number": guest_order, "token": guest["access_token"]}).status_code == 200
    cart2 = client.post("/api/cart").json()["id"]
    client.post(f"/api/cart/{cart2}/items", json={"sku": "VF27-GA3", "qty": 2})
    own_order = pay(client, cart2).json()["number"]  # alt email de contact, dar e logat

    mine = client.get("/api/me/orders").json()
    assert [o["number"] for o in mine] == [own_order, guest_order]
    assert len(mine[0]["tickets"]) == 2

    client.post("/api/auth/logout")
    make_user(client, "altcineva@exemplu.ro")
    assert client.get("/api/me/orders").json() == []  # nu vezi comenzile altui cont
    # și nu poți lua o comandă deja legată de alt cont, nici cu tokenul ei
    assert client.post("/api/me/orders/claim", json={"number": guest_order, "token": guest["access_token"]}).status_code == 409


def test_profile_update(client):
    make_user(client, "profil@exemplu.ro")
    r = client.patch("/api/auth/me", json={"first_name": " Maria ", "last_name": "Ionescu", "phone": "0722 000 111"})
    assert r.status_code == 200 and r.json()["first_name"] == "Maria"
    assert client.patch("/api/auth/me", json={"first_name": "", "last_name": "X"}).status_code == 422


def test_login_is_rate_limited(client):
    statuses = [client.post("/api/auth/login", json={"email": "x@exemplu.ro", "password": "gresita123"}).status_code for _ in range(12)]
    assert statuses[:10] == [401] * 10 and statuses[10:] == [429, 429]
    assert client.get("/api/events").status_code == 200  # restul aplicației merge mai departe
