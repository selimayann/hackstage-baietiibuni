"""Owner: Ayan. Motorul de prețuri: comisioanele se văd pe fiecare produs, iar coșul nu adaugă taxe surpriză.

price_total = base_price + comision de emitere (procent, rotunjit la leu) + comision de platformă (fix), pe bucată.
Produsele cu `fees` explicite în seed (de ex. bookables.json) folosesc acele comisioane.
La autobuze (needs_selection „bus”, #276) prețul de bază vine din tabelul `prices` al produsului, după ce s-a ales.
"""
from __future__ import annotations

from datetime import date
from decimal import ROUND_HALF_UP, Decimal

from app.core.errors import Invalid

FEE_LABELS = {"issuing": "Comision emitere bilet", "booking": "Comision rezervare", "platform": "Comision platformă",
              "insurance": "Asigurarea biletelor"}

INSURANCE_PERCENT = 5  # #219: opțională, oprită din start; banii înapoi dacă nu mai poți veni

COUPONS = {
    "VARA10": {"percent": 10, "label": "10% reducere de vară"},
    "GRUP15": {"percent": 15, "label": "15% pentru grupuri de minimum 4", "min_qty": 4},
}


def r2(x: float) -> float:
    return round(x + 1e-9, 2)


def round_to(x: float, step: float | None) -> float:
    """Rotunjire „ca la casă” la pasul dat (de ex. 1 leu), ca prețurile finale să fie rotunde."""
    if not step:
        return r2(x)
    d = Decimal(str(x)) / Decimal(str(step))
    return r2(float(d.quantize(Decimal("1"), rounding=ROUND_HALF_UP) * Decimal(str(step))))


def nights(selection: dict | None) -> int:
    if not selection or "from" not in selection or "to" not in selection:
        return 1
    return (date.fromisoformat(selection["to"]) - date.fromisoformat(selection["from"])).days


def selection_price(product: dict, selection: dict | None) -> float | None:
    """Autobuze: prețul de bază din `prices[stația de urcare][felul locului]`. None dacă produsul nu are
    tabel de prețuri sau nu s-a ales încă nimic (atunci rămâne `base_price`, prețul „de la” din catalog)."""
    if product.get("needs_selection") != "bus" or not selection:
        return None
    return (product.get("prices") or {}).get(selection.get("stop"), {}).get(selection.get("kind"))


def unit_price(product: dict, fee_policy: dict, selection: dict | None = None) -> tuple[float, list[dict]]:
    """Prețul de bază și comisioanele pentru o bucată (pentru camping: pe tot intervalul ales)."""
    mult = nights(selection) if product.get("needs_selection") == "range" else 1
    chosen = selection_price(product, selection)
    base = r2((product["base_price"] if chosen is None else chosen) * mult)
    if product.get("fees"):
        fees = [
            {"type": f["type"], "label": f.get("label") or FEE_LABELS[f["type"]], "amount": r2(f["amount"] * mult)}
            for f in product["fees"]
        ]
    else:
        fees = []
        issuing = round_to(base * fee_policy.get("issuing_percent", 0) / 100, fee_policy.get("issuing_round_to"))
        if issuing:
            fees.append({"type": "issuing", "label": FEE_LABELS["issuing"], "amount": issuing})
        platform = r2(fee_policy.get("platform_fixed", 0))
        if platform:
            fees.append({"type": "platform", "label": FEE_LABELS["platform"], "amount": platform})
    return base, fees


def product_view(product: dict, fee_policy: dict, stock_left: int) -> dict:
    base, fees = unit_price(product, fee_policy)
    out = {k: v for k, v in product.items() if not k.startswith("_")}
    out.update(
        base_price=base,
        fees=fees,
        price_total=r2(base + sum(f["amount"] for f in fees)),
        stock=stock_left,
        sold_out=stock_left <= 0,
    )
    return out


def coupon_discount(code: str | None, subtotal_base: float, total_qty: int) -> float:
    if not code:
        return 0.0
    if code in COUPONS:
        percent = COUPONS[code]["percent"]
    else:  # reducere personală de la Helios (app/core/discounts.py)
        from app.core import discounts

        percent = discounts.percent_of(code)
    return r2(subtotal_base * percent / 100)


def check_coupon(code: str, total_qty: int) -> str:
    code = code.strip().upper()
    c = COUPONS.get(code)
    if not c:
        raise Invalid("Codul de reducere nu există.")
    if total_qty < c.get("min_qty", 0):
        raise Invalid(f"Codul {code} e valabil de la {c['min_qty']} bilete în sus.")
    return code


def totals(lines: list[dict], coupon: str | None) -> dict:
    subtotal = r2(sum(l["unit_base"] * l["qty"] for l in lines))
    by_type: dict[str, dict] = {}
    for l in lines:
        for f in l["unit_fees"]:
            agg = by_type.setdefault(f["type"], {"type": f["type"], "label": FEE_LABELS[f["type"]], "amount": 0.0})
            agg["amount"] = r2(agg["amount"] + f["amount"] * l["qty"])
    fees = list(by_type.values())
    discount = coupon_discount(coupon, subtotal, sum(l["qty"] for l in lines))
    grand = r2(subtotal + sum(f["amount"] for f in fees) - discount)
    return {"subtotal_base": subtotal, "fees": fees, "discount": discount, "installment_fee": 0.0, "grand_total": grand}


def insurance_amount(insurable: float, tot: dict) -> float:
    """Asigurarea: un procent din cât se plătește pe biletele la evenimente (după reducere), rotunjit la leu."""
    listed = tot["grand_total"] + tot["discount"]
    if insurable <= 0 or listed <= 0:
        return 0.0
    return max(1.0, round_to(insurable * tot["grand_total"] / listed * INSURANCE_PERCENT / 100, 1))


def with_insurance(tot: dict, amount: float) -> dict:
    fee = {"type": "insurance", "label": FEE_LABELS["insurance"], "amount": amount}
    return {**tot, "fees": [*tot["fees"], fee], "grand_total": r2(tot["grand_total"] + amount)}


def installment_options(products: list[dict], tot: dict) -> list[dict]:
    """Ratele sunt posibile doar dacă toate produsele din coș le permit."""
    if not products or any(not p.get("installments") for p in products):
        return []
    max_count = min(p["installments"]["max_count"] for p in products)
    pct = max(p["installments"]["fee_percent"] for p in products)
    out = []
    for n in range(2, max_count + 1):
        fee = round_to(tot["grand_total"] * pct / 100, 1)
        grand = r2(tot["grand_total"] + fee)
        out.append({"count": n, "installment_fee": fee, "grand_total": grand, "per_installment": r2(grand / n)})
    return out


def schedule(grand: float, count: int, start: date) -> list[dict]:
    from datetime import timedelta

    per = r2(grand / count)
    rows = [{"due_date": (start + timedelta(days=30 * i)).isoformat(), "amount": per} for i in range(count)]
    rows[0]["amount"] = r2(grand - per * (count - 1))  # restul de la rotunjire intră în prima rată
    return rows
