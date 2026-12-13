"""Owner: Ayan. Modelele Pydantic, oglindă pentru frontend/src/api/types.ts și docs/API_CONTRACT.md."""
from __future__ import annotations

import re
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

FeeType = Literal["issuing", "booking", "platform", "insurance"]
ProductKind = Literal["ticket", "pass", "camping", "table", "padel", "package", "transport"]
NeedsSelection = Literal["day", "range", "slot", "bus"]


class _Out(BaseModel):
    """Modelele de răspuns ignoră câmpurile interne din dict-urile store-ului."""

    model_config = ConfigDict(extra="ignore")


class Fee(_Out):
    type: FeeType
    label: str
    amount: float


class Wave(_Out):
    current: str
    next_price: float | None = None
    next_starts_at: str | None = None


class Installments(_Out):
    max_count: int = Field(ge=2, le=12)
    fee_percent: float = Field(ge=0, le=30)


class Product(_Out):
    sku: str
    name: str
    kind: ProductKind
    description: str | None = None
    perks: list[str] = []
    zones: list[str] | None = None
    badge: str | None = None
    highlight_color: str | None = None
    base_price: float
    fees: list[Fee] = []
    price_total: float = 0
    old_price: float | None = None
    stock: int
    sold_out: bool = False
    wave: Wave | None = None
    installments: Installments | None = None
    needs_selection: NeedsSelection | None = None


class Artist(_Out):
    slug: str
    name: str
    image_url: str | None = None
    bio: str | None = None
    genres: list[str] = []


class EventSummary(_Out):
    slug: str
    title: str
    short_description: str
    starts_at: str
    ends_at: str
    location_slug: str
    location_name: str
    poster_url: str | None = None
    tags: list[str]
    min_price: float
    is_featured: bool
    planet: str = "valuri"


class Happening(_Out):
    title: str
    starts_at: str
    ends_at: str
    stage: str | None = None


class EventDetail(EventSummary):
    description: str
    rules: list[str]
    age_policy: str | None = None
    artists: list[Artist]
    happenings: list[Happening]
    products: list[Product]
    faq_category: str | None = None


class ArtistWithEvents(Artist):
    events: list[EventSummary]


class SearchResult(_Out):
    events: list[EventSummary]
    artists: list[Artist]
    places: list[dict]


class CartItem(_Out):
    uid: str
    sku: str
    name: str
    kind: ProductKind
    qty: int
    selection: dict[str, str] | None = None
    unit_base: float
    unit_fees: list[Fee]
    line_total: float
    event_slug: str | None = None
    event_title: str | None = None
    # WAVEZ: linia cumpărată de părinte pentru un copil legat; la plată, biletele ei trec la copil
    for_user_id: int | None = None
    for_name: str | None = None


class CartTotals(_Out):
    subtotal_base: float
    fees: list[Fee]
    discount: float
    installment_fee: float
    grand_total: float


class InstallmentOption(_Out):
    count: int
    installment_fee: float
    grand_total: float
    per_installment: float


class CartInsurance(_Out):
    """#219: asigurarea biletelor la evenimente. `amount` = cât costă pentru coșul de acum."""

    available: bool
    percent: float
    amount: float
    selected: bool


class InsuranceBody(BaseModel):
    selected: bool


class Cart(_Out):
    id: str
    items: list[CartItem]
    coupon: str | None = None
    totals: CartTotals
    hold_expires_at: str | None = None
    can_extend: bool
    warnings: list[str]
    installment_options: list[InstallmentOption] = []
    insurance: CartInsurance


_EMAIL = re.compile(r"^[^\s@]{1,64}@[^\s@]{1,190}\.[A-Za-z]{2,24}$")
_PHONE = re.compile(r"^\+?[0-9 ]{9,18}$")


class Contact(BaseModel):
    email: str
    first_name: str = Field(min_length=1, max_length=60)
    last_name: str = Field(min_length=1, max_length=60)
    phone: str

    @field_validator("email")
    @classmethod
    def _email(cls, v: str) -> str:
        v = v.strip()
        if not _EMAIL.match(v):
            raise ValueError("Adresa de email nu pare validă.")
        return v

    @field_validator("phone")
    @classmethod
    def _phone(cls, v: str) -> str:
        v = v.strip()
        if not _PHONE.match(v):
            raise ValueError("Numărul de telefon trebuie să aibă între 9 și 15 cifre.")
        return v

    @field_validator("first_name", "last_name")
    @classmethod
    def _name(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Câmpul e obligatoriu.")
        return v


PaymentMethod = Literal["mock_card", "mock_installments"]


class CheckoutRequest(BaseModel):
    contact: Contact
    accept_terms: bool
    payment_method: PaymentMethod
    installments_count: int | None = Field(default=None, ge=2, le=12)


TicketStatus = Literal["valid", "checked_in", "cancelled"]


class TicketUpgrade(_Out):
    to_sku: str
    to_name: str
    price_diff: float


class Ticket(_Out):
    code: str
    sku: str
    product_name: str
    event_slug: str | None = None
    event_title: str | None = None
    valid_on: str | None = None
    holder_name: str | None = None
    status: TicketStatus
    qr_payload: str
    can_personalize: bool
    can_manage: bool = False
    checked_in_at: str | None = None
    assigned_to: int | None = None  # WAVEZ: contul copilului căruia i l-a dat cumpărătorul
    run_id: str | None = None  # autobuze (#276): cursa pe care e valabil (lipsește la biletul fără loc rezervat)
    seat: str | None = None  # autobuze: locul numerotat
    insured: bool = False  # #219: cumpărat cu asigurare
    refundable: bool = False  # banii se mai pot cere înapoi pe asigurare
    upgrade: TicketUpgrade | None = None  # categoria superioară la care poate trece, plătind diferența
    device_bound: bool = False  # activat pe un telefon: la poartă intră doar cu QR-ul viu, semnat de telefon


class ScheduleRow(_Out):
    due_date: str
    amount: float


class OrderInstallments(_Out):
    count: int
    schedule: list[ScheduleRow]


class OrderContact(_Out):
    """Contactul din comandă, la răspuns. La o comandă din revânzare telefonul poate lipsi (vine din cont)."""

    email: str
    first_name: str
    last_name: str
    phone: str = ""


class Order(_Out):
    number: str
    status: Literal["paid"]
    created_at: str
    contact: OrderContact
    items: list[CartItem]
    totals: CartTotals
    payment_method: PaymentMethod
    installments: OrderInstallments | None = None
    tickets: list[Ticket]
    insured: bool = False
    access_token: str | None = None


# Conturi


Role = Literal["fan", "artist", "organizer", "driver"]


class User(_Out):
    id: int
    email: str
    first_name: str
    last_name: str
    phone: str | None = None
    created_at: str
    # WAVEZ
    role: Role = "fan"
    artist_slug: str | None = None
    is_minor: bool = False
    language: str = "ro"
    country: str | None = None
    birth_date: str | None = None


class AuthResult(_Out):
    """Răspunsul la register, login și verify. `demo_code` există doar pentru că emailul e SIMULAT."""

    user: User | None = None
    needs_verification: bool
    email: str
    demo_code: str | None = None


class Me(_Out):
    user: User | None = None


class _Names(BaseModel):
    first_name: str = Field(min_length=1, max_length=60)
    last_name: str = Field(min_length=1, max_length=60)
    phone: str | None = None

    @field_validator("first_name", "last_name")
    @classmethod
    def _name(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Numele și prenumele sunt obligatorii.")
        return v.strip()

    @field_validator("phone")
    @classmethod
    def _phone(cls, v: str | None) -> str | None:
        v = (v or "").strip()
        if v and not _PHONE.match(v):
            raise ValueError("Numărul de telefon trebuie să aibă între 9 și 15 cifre.")
        return v or None


class _Profile(_Names):
    """Câmpurile WAVEZ din profil. Toate sunt opționale: lipsă înseamnă „nu schimba”."""

    birth_date: str | None = Field(default=None, max_length=10)
    language: str | None = Field(default=None, max_length=8)
    country: str | None = Field(default=None, max_length=2)

    @field_validator("birth_date")
    @classmethod
    def _birth(cls, v: str | None) -> str | None:
        v = (v or "").strip()
        if not v:
            return None
        try:
            d = date.fromisoformat(v)
        except ValueError:
            raise ValueError("Data nașterii trebuie să fie de forma AAAA-LL-ZZ.") from None
        if d > date.today() or d.year < 1900:
            raise ValueError("Data nașterii nu pare corectă.")
        return d.isoformat()

    @field_validator("language")
    @classmethod
    def _language(cls, v: str | None) -> str | None:
        v = (v or "").strip().lower()
        if not v:
            return None
        if not re.fullmatch(r"[a-z]{2}", v):
            raise ValueError("Limba trebuie să fie un cod de două litere, de exemplu „ro” sau „en”.")
        return v

    @field_validator("country")
    @classmethod
    def _country(cls, v: str | None) -> str | None:
        v = (v or "").strip().upper()
        if not v:
            return None
        if not re.fullmatch(r"[A-Z]{2}", v):
            raise ValueError("Țara trebuie să fie un cod de două litere, de exemplu „RO”.")
        return v


class RegisterBody(_Profile):
    email: str = Field(max_length=254)
    password: str = Field(max_length=128)


class DemoAccount(BaseModel):
    email: str
    first_name: str
    last_name: str
    kind: Literal["parent", "child", "adult", "artist", "organizer", "driver"]
    label: str
    about: str


class DemoAccounts(BaseModel):
    enabled: bool
    accounts: list[DemoAccount]


class LoginBody(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(max_length=128)


class VerifyBody(BaseModel):
    email: str = Field(max_length=254)
    code: str = Field(min_length=4, max_length=12)


class ClaimOrderBody(BaseModel):
    number: str = Field(max_length=32)
    token: str = Field(max_length=128)


class DeviceKeyBody(BaseModel):
    public_key: str = Field(min_length=80, max_length=120)  # P-256 raw (65 octeți), base64url


class CheckinBody(BaseModel):
    """Doar pentru check-in-ul la poartă (personal): conținutul QR-ului scanat."""

    qr_payload: str | None = Field(default=None, max_length=200)


class EmailBody(BaseModel):
    email: str = Field(max_length=254)


class ProfileBody(_Profile):
    pass


# ---------- WAVEZ: corpuri de request
class JoinFamilyBody(BaseModel):
    code: str = Field(min_length=4, max_length=12)


class DailyLimitBody(BaseModel):
    """Limita de cheltuit pe zi a copilului. None o scoate."""

    daily_limit: float | None = Field(default=None, ge=0, le=100000)


class FamilyCallBody(BaseModel):
    """„Vino la mine”: zona în care părintele își cheamă copilul. Fără ea, zona în care e părintele."""

    zone: str | None = Field(default=None, max_length=60)
    note: str | None = Field(default=None, max_length=120)


class SosBody(BaseModel):
    note: str | None = Field(default=None, max_length=120)


class WristbandBody(BaseModel):
    display_name: str = Field(min_length=2, max_length=40)
    # cipul brățării, pentru plata la stand; lipsă = rămâne cum e, text gol = se șterge
    rfid_uid: str | None = Field(default=None, max_length=40)


class ReadNotificationsBody(BaseModel):
    ids: list[str] | None = Field(default=None, max_length=200)


class SharingBody(BaseModel):
    on: bool


class LocationBody(BaseModel):
    """Locul trimis de telefon: din GPS (lat, lng) sau ales cu mâna (zone). `at` = când a fost măsurat."""

    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    accuracy: float | None = Field(default=None, ge=0, le=100000)
    zone: str | None = Field(default=None, max_length=60)
    at: datetime | None = None


class SightingsBody(BaseModel):
    """Coduri Bluetooth auzite de un telefon cu internet, cu locul lui."""

    codes: list[str] = Field(min_length=1, max_length=30)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    accuracy: float | None = Field(default=None, ge=0, le=100000)
    zone: str | None = Field(default=None, max_length=60)
    # cât de tare a fost auzit fiecare cod (dBm), în aceeași ordine ca `codes`; aplicațiile vechi nu îl trimit
    rssi: list[int] | None = Field(default=None, max_length=30)


class ZoneSightingBody(BaseModel):
    """Corpul trimis de o placă pusă într-o zonă (hardware/README.md)."""

    model_config = ConfigDict(extra="ignore")
    fan_name: str = Field(min_length=1, max_length=80)
    zone: str = Field(min_length=1, max_length=60)


class GroupBody(BaseModel):
    name: str = Field(min_length=1, max_length=60)


class JoinGroupBody(BaseModel):
    code: str = Field(min_length=1, max_length=20)


class MeetingPointBody(BaseModel):
    zone: str | None = Field(default=None, max_length=60)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    note: str | None = Field(default=None, max_length=200)


class AskDiscountBody(BaseModel):
    reason: str = Field(default="", max_length=400)


class DiscountSettingsBody(BaseModel):
    enabled: bool | None = None
    max_percent: int | None = None
    total: int | None = None
    valid_hours: int | None = None
    new_round: bool = False
    # #210: ofertele anti-aglomerație pornite sau oprite de organizator
    crowd_enabled: bool | None = None


class CrowdCampaignBody(BaseModel):
    """#210: oferta trimisă de organizator, acum sau la o oră (core/crowdflow.py)."""

    audience: Literal["zone", "inside", "outside"]
    from_zone: str | None = Field(default=None, max_length=60)
    to_zone: str = Field(min_length=1, max_length=60)
    percent: int = Field(ge=5, le=50)
    minutes: int = Field(default=30, ge=5, le=240)
    send_at: datetime | None = None
    message: str | None = Field(default=None, max_length=140)
    # #316: reducerea doar la un produs al standului (sku din wallet_menu.json); fără = la tot standul
    sku: str | None = Field(default=None, max_length=60)


class PlanetBody(BaseModel):
    """Editorul de planete: o planetă nouă (app/core/planets.py)."""

    name: str = Field(min_length=2, max_length=24)
    kind: Literal["festival", "concert"]
    city: str = Field(min_length=2, max_length=40)
    starts_at: str = Field(min_length=10, max_length=10, description="AAAA-LL-ZZ")
    ends_at: str = Field(min_length=10, max_length=10, description="AAAA-LL-ZZ")
    color: str = Field(pattern=r"^#[0-9a-fA-F]{6}$")
    venue: str | None = Field(default=None, max_length=60)
    tagline: str | None = Field(default=None, max_length=140)
    look: str | None = Field(default=None, max_length=12)
    ring: bool | None = None
    moons: int | None = Field(default=None, ge=0, le=3)
    artists: list[str] | None = Field(default=None, max_length=12)
    owner_email: str | None = Field(default=None, max_length=254)


class PlanetPatchBody(BaseModel):
    """Editorul de planete: schimbă doar câmpurile trimise."""

    name: str | None = Field(default=None, min_length=2, max_length=24)
    kind: Literal["festival", "concert"] | None = None
    city: str | None = Field(default=None, min_length=2, max_length=40)
    starts_at: str | None = Field(default=None, min_length=10, max_length=10)
    ends_at: str | None = Field(default=None, min_length=10, max_length=10)
    color: str | None = Field(default=None, pattern=r"^#[0-9a-fA-F]{6}$")
    venue: str | None = Field(default=None, max_length=60)
    tagline: str | None = Field(default=None, max_length=140)
    look: str | None = Field(default=None, max_length=12)
    ring: bool | None = None
    moons: int | None = Field(default=None, ge=0, le=3)
    artists: list[str] | None = Field(default=None, max_length=12)
    owner_email: str | None = Field(default=None, max_length=254)


class GateEventBody(BaseModel):
    """Exact corpul trimis de ESP32 (hardware/README.md, secțiunea 7.1)."""

    model_config = ConfigDict(extra="ignore")
    fan_name: str = Field(min_length=1, max_length=80)
    event: Literal["intrat", "iesit", "trecere_fara_scanare"]
    gate: str = Field(min_length=1, max_length=60)


class AssignTicketBody(BaseModel):
    user_id: int | None = None  # None = iau biletul înapoi


class ResaleBody(BaseModel):
    ticket_code: str = Field(min_length=4, max_length=16)
    price: float = Field(gt=0, le=100000)


class Presale(_Out):
    event_slug: str
    event_title: str
    starts_at: str
    public_sale_at: str
    state: Literal["upcoming", "presale", "public"]
    eligible: bool
    reason: str
    max_per_account: int
    bought: int = 0


class ResaleListing(_Out):
    id: str
    event_slug: str | None = None
    event_title: str | None = None
    product_name: str
    valid_on: str | None = None
    price: float
    face_value: float
    max_price: float
    seller_first_name: str
    status: Literal["active", "sold", "cancelled"]
    created_at: str
    mine: bool = False
    transfer_fee: float = 0  # taxa de transfer și schimbare de nume, reținută din preț
    seller_gets: float = 0   # cât ajunge la vânzător
    ticket_code: str | None = None  # doar la anunțurile tale


class TopUpBody(BaseModel):
    amount: float = Field(gt=0, le=100000)
    for_user_id: int | None = None


class WalletPayBody(BaseModel):
    sku: str = Field(min_length=1, max_length=60)
    qty: int = Field(default=1, ge=1, le=10)


class BandPayBody(BaseModel):
    """Trimis de cititorul de la stand. `fan_name` e rezerva pentru demo-ul fără cititor RFID."""

    model_config = ConfigDict(extra="ignore")
    rfid_uid: str | None = Field(default=None, max_length=32)
    fan_name: str | None = Field(default=None, max_length=80)
    sku: str = Field(min_length=1, max_length=60)
    qty: int = Field(default=1, ge=1, le=10)
    stand: str | None = Field(default=None, max_length=80)


class SubscribeBody(BaseModel):
    # abonarea e gratuită, cu un singur nivel: câmpul nu mai alege nimic, e primit doar pentru aplicațiile deschise dinainte
    tier_id: str | None = Field(default=None, max_length=40)


class ReferralBody(BaseModel):
    code: str = Field(min_length=4, max_length=16)


class PasswordBody(BaseModel):
    current_password: str = Field(max_length=128)
    new_password: str = Field(max_length=128)


# Corpuri de request
class AddItemBody(BaseModel):
    sku: str
    qty: int = Field(ge=1, le=20)
    selection: dict[str, str] | None = None
    for_user_id: int | None = None  # WAVEZ: pentru un copil legat de cont (de exemplu locul lui în autobuz)


class UpdateQtyBody(BaseModel):
    qty: int = Field(ge=0, le=20)


class CouponBody(BaseModel):
    code: str = Field(min_length=1, max_length=40)


class UpgradeBody(BaseModel):
    to_sku: str = Field(max_length=60)


class PersonalizeBody(BaseModel):
    holder_name: str = Field(min_length=2, max_length=80)


# Seed (validare la pornire)
class ProductSeed(BaseModel):
    model_config = ConfigDict(extra="allow")
    sku: str
    name: str
    kind: ProductKind
    base_price: float = Field(ge=0)
    stock: int = Field(ge=0)
    needs_selection: NeedsSelection | None = None
    fees: list[Fee] | None = None
    installments: Installments | None = None
    wave: Wave | None = None


class BusProductSeed(ProductSeed):
    """Un produs din buses.json (Robert, #276): un produs pe linie, cu prețul de bază pe stație și fel de loc.
    `base_price` e prețul „de la” arătat în catalog; ce se plătește vine din `prices` (vezi app/core/bus.py)."""

    kind: Literal["transport"]
    needs_selection: Literal["bus"]
    prices: dict[str, dict[Literal["seat", "free", "standing"], float]] = Field(min_length=1)
    line: str | None = None
    seats: int = Field(default=50, ge=1, le=99)
    standing_max: int = Field(default=15, ge=0, le=99)

    @field_validator("prices")
    @classmethod
    def _prices(cls, v: dict) -> dict:
        for stop, kinds in v.items():
            if not kinds or any(amount < 0 for amount in kinds.values()):
                raise ValueError(f"buses.json: stația „{stop}” are nevoie de cel puțin un preț, iar prețurile nu pot fi negative")
        return v


class EventSeed(BaseModel):
    model_config = ConfigDict(extra="allow")
    slug: str
    title: str
    starts_at: str
    ends_at: str
    location_slug: str
    location_name: str
    artists: list[str]
    products: list[ProductSeed]


class ViralClipBody(BaseModel):
    """Linkul unui clip de pe TikTok (core/viral.py). Captura e opțională: fără ea, AI-ul se uită la coperta clipului."""

    url: str = Field(min_length=10, max_length=300)
    screenshot: str | None = Field(default=None, min_length=100, max_length=7_000_000)


class ViralRefreshBody(BaseModel):
    """Views-urile le ia serverul de pe TikTok; captura nu mai e nevoie (rămâne opțională pentru clienții vechi)."""

    screenshot: str | None = Field(default=None, max_length=7_000_000)


class ViralDemoBody(BaseModel):
    """Clipul demo: `organic` crește natural, `bought` primește dintr-odată views fără reacții (core/viral.py)."""

    kind: Literal["organic", "bought"]


class ViralDecisionBody(BaseModel):
    approve: bool
    views: int | None = Field(default=None, ge=0, le=10**11)


class RedeemBody(BaseModel):
    """Opțional, la merch-ul cu preț în lei: câte puncte să folosească (restul din portofel). Lipsă = cât mai multe."""

    points: int | None = Field(default=None, ge=0, le=1_000_000)
