"""Owner: Onete. Din OpenStreetMap (© contribuitorii OpenStreetMap, ODbL) în terenul unui oraș pentru harta 3D.

Se rulează de mână, o dată pentru fiecare oraș; aplicația citește doar JSON-ul rezultat.
    pip install shapely
    python build.py cluj [osm.json] [ours.json]
`ours.json` are locurile și aleile puse de noi, {"things": [[x, z, rază]], "lanes": [[lățime, x, z, …]]}: un drum care duce la ele nu se taie.
Coordonatele ies în zecimi de unitate 3D, cu nordul în sus: x spre est, z spre sud.
"""
import json
import math
import sys
import urllib.parse
import urllib.request
from pathlib import Path

from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box
from shapely import constrained_delaunay_triangles
from shapely.affinity import scale
from shapely.ops import linemerge, polygonize, substring, unary_union

# placa hărții, aceeași ca la NIBIRU (nibiru/world.ts), ca planul 2D să aibă același cadru
HALF, TOP, BOTTOM, CORNER = 237, -158, 162, 20
METERS = 1.73  # câți metri are o unitate, dacă orașul nu cere altfel
FLOOR = 2.2  # un etaj, în unități; puțin mai înalt decât în realitate, ca oamenii


def scaled(k, dx, dz, pts):
    """Puncte citite de pe o hartă de lucru cu altă scară sau alt centru."""
    return [((x + dx) * k, (z + dz) * k) for x, z in pts]

CITIES = {
    "cluj": {
        "center": (46.7686, 23.5743),
        # clădirile desenate separat (modele proprii); conturul lor ajunge în `shapes`
        "shapes": {"Cluj Arena": "arena", "BTarena": "hall", "Casino Centru de Cultură Urbană Cluj": "casino", "Chios Social Lounge": "pavilion", "Foișorul de ceremonii": "kiosk"},
        # pe unde umblă publicul: [x, z] în unități
        "festival": [(-236, 92), (-160, 22), (-155, -60), (-30, -100), (0, -90), (160, -157), (236, -157), (236, -10), (150, 45), (30, 78), (-40, 85), (-60, 60), (-140, 110), (-190, 150)],
    },
    # Arena Națională și Complexul Sportiv
    "zenit": {
        "center": (44.4372, 26.1525), "meters": 1.8,
        "shapes": {"Arena Națională": "arena"},
        "festival": scaled(2 / 1.8, 0, 0, [(-175, 40), (-120, -20), (-75, -80), (-80, -130), (-40, -130), (80, -90), (100, 30), (125, 85), (130, 158), (-190, 158), (-195, 60)]),
    },
    # Palatul Culturii și Grădina Palas
    "crivat": {
        "center": (47.1573, 27.5870), "meters": 1.5,
        "shapes": {"Palatul Culturii": "palace", "Amfiteatrul Palas": "amphi", "Foișor": "kiosk"},
        "festival": [(-95, -70), (-60, -110), (-20, -100), (50, -125), (85, -60), (105, 30), (85, 100), (80, 120), (0, 145), (-40, 110), (-95, 70)],
    },
    # Parcul Rozelor și malul Begăi
    "amurg": {
        "center": (45.7500, 21.2324), "meters": 1.5,
        "shapes": {"Teatrul de Vară": "theatre"},
        "festival": [(-215, 12), (-100, -22), (-35, -45), (60, -92), (70, -88), (130, 0), (100, 20), (60, 30), (0, 60), (-60, 75), (-105, 88), (-100, 50), (-200, 65)],
    },
    # Poiana Brașov, la baza pârtiei Bradul
    "venus": {
        "center": (45.58958, 25.55395), "meters": 2.2,
        "shapes": {},
        "festival": scaled(3.2 / 2.2, 50, 20, [(-185, -100), (-130, -60), (-120, 50), (-80, 60), (-35, 20), (25, 0), (40, -30), (0, -75), (10, -110), (-30, -125), (-75, -135), (-115, -110)]),
    },
    # Piața Mare și Piața Mică
    "mercur": {
        "center": (45.7968, 24.1518), "meters": 1.1, "tiled": True,
        "shapes": {"Turnul Sfatului": "tower", "Biserica Romano Catolică \"Sfânta Treime\"": "church", "Catedrala Evanghelică \"Sfânta Maria\"": "cathedral", "Palatul Brukenthal": "palace"},
        "festival": [(-95, 0), (-55, -35), (-30, -60), (-45, -110), (0, -150), (20, -110), (45, -85), (55, -30), (95, 5), (60, 25), (0, 70), (-30, 92), (-85, 155), (-95, 140), (-40, 80), (-65, 45), (-90, 10)],
    },
    # Parcul Nicolae Romanescu
    "terra": {
        "center": (44.30028, 23.8052), "meters": 2.3,
        "shapes": {"Castelul Fermecat": "castle", "Teatrul de Vară": "theatre", "Debarcader": "pier"},
        "festival": scaled(3.2 / 2.3, 20, -25, [(-165, -40), (-140, -50), (60, -50), (110, 0), (150, 15), (235, 60), (235, 160), (-20, 160), (-90, 95), (-165, 90)]),
    },
    # Cetatea Oradea
    "uranus": {
        "center": (47.0516, 21.9425), "meters": 1.4, "tiled": True,
        "shapes": {}, "outline": {"Cetatea Oradea": "walls"},
        "festival": [(-105, 0), (-75, -90), (-60, -150), (135, -140), (140, -30), (210, 85), (60, 125), (20, 158), (-60, 105), (-140, 70)],
    },
}


def fetch(lat, lng, meters):
    dy, dx = 170 * meters / 111200, 250 * meters / (111320 * math.cos(math.radians(lat)))
    b = f"({lat - dy},{lng - dx},{lat + dy},{lng + dx})"
    kinds = ['way["building"]', 'way["leisure"]', 'way["natural"="water"]', 'way["waterway"]', 'way["highway"]', 'way["landuse"]', 'way["natural"="wood"]', 'way["historic"]', 'relation["natural"="water"]', 'relation["building"]', 'node["natural"="tree"]']
    query = "[out:json][timeout:60];(" + "".join(k + b + ";" for k in kinds) + ");out geom;"
    req = urllib.request.Request("https://overpass-api.de/api/interpreter", urllib.parse.urlencode({"data": query}).encode(), {"User-Agent": "map-demo/1.0"})
    return json.load(urllib.request.urlopen(req, timeout=90))["elements"]


PITCH = 0.8  # panta acoperișurilor de țiglă, aceeași ca în mercurWorld.ts
EAVES = 0.5


def network(lines, ours, edge, solid, things):
    """Drumuri fără capete în gol: un capăt se leagă de cel mai apropiat drum, iese din hartă sau se taie până la ultima intersecție."""
    lanes = [(LineString(list(zip(l[1::2], l[2::2]))), l[0]) for l in ours.get("lanes", [])]
    rim = edge.exterior

    def others(i):
        return [(l["line"], l["w"]) for j, l in enumerate(lines) if j != i] + lanes

    def joined(p, rest):
        return any(line.distance(p) < w / 2 + 0.3 for line, w in rest)

    for _ in range(8):
        changed = False
        for i, l in enumerate(lines):
            if l["line"] is None:
                continue
            rest = [(a, w) for a, w in others(i) if a is not None]
            for end in (0, -1):
                pts = list(l["line"].coords)
                p = Point(pts[end])
                ring = p.distance(Point(pts[-1 - end])) < 0.5
                if ring and all(a.distance(l["line"]) > w / 2 + 0.3 for a, w in rest):  # un inel la care nu duce nimic
                    l["line"], changed = None, True
                    break
                if ring or rim.distance(p) < 3.5 or joined(p, rest) or any(p.distance(Point(x, z)) < r + 3 for x, z, r, *_ in things):
                    continue
                near = min(((a.distance(p), a) for a, _ in rest), key=lambda q: q[0], default=(99, None))
                if near[0] < 13:
                    q = near[1].interpolate(near[1].project(p))
                    if LineString([p, q]).intersection(solid).length < 0.5:
                        l["line"] = LineString([(q.x, q.y), *pts] if end == 0 else [*pts, (q.x, q.y)])
                        changed = True
                        continue
                if solid.distance(p) < 3:
                    continue
                line = l["line"] if end == -1 else LineString(pts[::-1])
                cuts = [line.project(Point(c)) for a, w in rest if a.distance(line) < 0.6 for c in [*a.coords, *line.coords] if line.distance(Point(c)) < 0.6 and a.distance(Point(c)) < 0.6]
                cuts += [line.length - 0 for a, w in lanes if a.distance(p) < w]
                cut = max([c for c in cuts if c < line.length - 0.5], default=0)
                changed = True
                if cut < 3:
                    l["line"] = None
                    break
                kept = substring(line, 0, cut)
                l["line"] = kept if end == -1 else LineString(list(kept.coords)[::-1])
        if not changed:
            break
    return [l for l in lines if l["line"] is not None and l["line"].length > 2]


def to_rim(line, edge):
    """Linia prelungită peste marginea plăcii, ca drumul să iasă din hartă, nu să se oprească înainte."""
    pts = list(line.coords)
    for end in (0, -1):
        if edge.exterior.distance(Point(pts[end])) < 3.5:
            a, b = (pts[1], pts[0]) if end == 0 else (pts[-2], pts[-1])
            n = math.dist(a, b) or 1
            far = (b[0] + (b[0] - a[0]) / n * 8, b[1] + (b[1] - a[1]) / n * 8)
            pts = [far, *pts] if end == 0 else [*pts, far]
    return LineString(pts)


def hipped(shape):
    """Acoperiș în pante egale de la fiecare perete: triunghiuri [x, z, înălțime]. Conturul se trage spre interior până dispare."""
    base = shape.buffer(EAVES, join_style="mitre", mitre_limit=4)
    at = lambda d: base.buffer(-d, join_style="mitre", mitre_limit=12) if d else base
    comps = lambda g: [p for p in (g.geoms if hasattr(g, "geoms") else [g]) if isinstance(p, Polygon) and p.area > 1e-4]
    sign = lambda g: sorted((len(p.exterior.coords), tuple(sorted(len(i.coords) for i in p.interiors))) for p in comps(g))
    levels, d = [0.0], 0.0
    while d < 10 and comps(at(d)):
        n = d + 0.1
        if sign(at(n)) != sign(at(d)):
            lo, hi = d, n
            while hi - lo > 0.004:
                m = (lo + hi) / 2
                lo, hi = (m, hi) if sign(at(m)) == sign(at(d)) else (lo, m)
            if lo - levels[-1] > 0.02:
                levels.append(lo)
            n = hi + 0.004
        d = n
    if comps(at(min(d, 10))):
        levels.append(min(d, 10))
    tris = []

    def add(a, b, c):
        up = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1])
        if abs(up) > 1e-3:
            tris.append((a, b, c) if up > 0 else (a, c, b))

    for lo, hi in zip(levels, levels[1:]):
        inner = at(hi)
        corners = [c for p in comps(inner) for r in (p.exterior, *p.interiors) for c in r.coords[:-1]]
        for part in comps(at(lo)):
            quads, good = [], True
            for ring in (part.exterior, *part.interiors):
                pts = list(ring.coords[:-1])
                if not ring.is_ccw:
                    pts.reverse()
                turn = 1 if ring is part.exterior else -1
                moved = []
                for k, q in enumerate(pts):
                    a, b = pts[k - 1], pts[(k + 1) % len(pts)]
                    u, v = math.dist(a, q) or 1, math.dist(q, b) or 1
                    m = (-(q[1] - a[1]) / u * turn, (q[0] - a[0]) / u * turn)
                    n = (-(b[1] - q[1]) / v * turn, (b[0] - q[0]) / v * turn)
                    f = (hi - lo) / max(0.02, 1 + m[0] * n[0] + m[1] * n[1])
                    want = (q[0] + (m[0] + n[0]) * f, q[1] + (m[1] + n[1]) * f)
                    hit = min(corners, key=lambda c: math.dist(c, want), default=None)
                    good = good and hit is not None and math.dist(hit, want) < 0.25
                    moved.append(hit)
                quads += [(pts[k], pts[(k + 1) % len(pts)], moved[(k + 1) % len(pts)], moved[k]) for k in range(len(pts))]
            if good:
                for a, b, c, e in quads:
                    a, b, c, e = (*a, lo), (*b, lo), (*c, hi), (*e, hi)
                    add(a, b, c)
                    add(a, c, e)
                continue
            left = part.difference(inner)
            for t in constrained_delaunay_triangles(left).geoms:
                add(*[(x, z, hi if inner.boundary.distance(Point(x, z)) < 1e-3 else lo) for x, z in t.exterior.coords[:3]])
    for part in comps(at(levels[-1])):  # coama sau, la clădirile foarte late, terasa de sus
        if part.area > 0.3:
            for t in constrained_delaunay_triangles(part).geoms:
                add(*[(x, z, levels[-1]) for x, z in t.exterior.coords[:3]])
    return tris


def build(city, raw=None, ours=None):
    conf = CITIES[city]
    lat0, lng0 = conf["center"]
    METERS = conf.get("meters", globals()["METERS"])
    real = 1.73 / METERS  # cât de mari par lucrurile față de Cluj
    floor = FLOOR * min(1.5, max(0.86, real))
    per_lng = 111320 * math.cos(math.radians(lat0))
    els = json.loads(Path(raw).read_text()) if raw else fetch(lat0, lng0, METERS)
    if raw is None:
        Path(f"/tmp/{city}-osm.json").write_text(json.dumps(els))

    def at(g):
        return ((g["lon"] - lng0) * per_lng / METERS, (lat0 - g["lat"]) * 111200 / METERS)

    def ring(geometry):
        return [at(g) for g in geometry if g]

    def area(e):
        if e["type"] == "way":
            r = ring(e["geometry"])
            return Polygon(r).buffer(0) if len(r) > 3 else Polygon()
        lines = {role: [LineString(ring(m["geometry"])) for m in e["members"] if m.get("geometry") and m["role"] == role and len(m["geometry"]) > 1] for role in ("outer", "inner")}
        merged = {role: linemerge(ls) if len(ls) > 1 else (ls[0] if ls else LineString()) for role, ls in lines.items()}
        shapes = {role: unary_union(list(polygonize(m))) for role, m in merged.items()}
        return shapes["outer"].difference(shapes["inner"])

    edge = box(-HALF, TOP, HALF, BOTTOM).buffer(-CORNER).buffer(CORNER, quad_segs=10)
    num = lambda v: int(round(v * 10))
    flat = lambda pts: [num(c) for p in pts for c in p]
    parts = lambda g: [p for p in (g.geoms if hasattr(g, "geoms") else [g]) if isinstance(p, Polygon) and p.area > 4]
    poly = lambda p: [flat(p.exterior.coords[:-1]), *[flat(i.coords[:-1]) for i in p.interiors]]
    tagged = lambda k, *v: [e for e in els if e["type"] != "node" and (e.get("tags", {}).get(k) in v if v else k in e.get("tags", {}))]

    water = [area(e) for e in tagged("natural", "water")]
    canals = [LineString(ring(e["geometry"])).buffer(1.5, cap_style=2) for e in tagged("waterway", "canal", "stream", "ditch")]
    # râurile desenate doar ca linie au nevoie de o lățime; celelalte au deja conturul malurilor
    rivers = [LineString(ring(e["geometry"])).buffer(8) for e in tagged("waterway", "river")] if not any(w.area > 1500 for w in water) else []
    water = unary_union([*water, *canals, *rivers]).intersection(edge).simplify(0.25)
    land = edge.difference(water)

    greens = unary_union([area(e) for e in [*tagged("leisure", "park", "garden"), *tagged("landuse", "grass", "recreation_ground", "village_green", "meadow"), *tagged("natural", "grassland")]]).intersection(land).simplify(0.4)
    woods = unary_union([area(e) for e in [*tagged("landuse", "forest"), *tagged("natural", "wood")]]).intersection(land).simplify(0.6)
    squares = unary_union([area(e) for e in tagged("highway") if e["tags"].get("area") == "yes"]).intersection(land).simplify(0.2)
    sport = [area(e) for e in tagged("leisure", "pitch", "playground")]

    shapes, taken = {}, []
    for e in tagged("name"):
        key = conf["shapes"].get(e["tags"]["name"])
        if key:
            shape = area(e)
            shapes[key] = poly(shape.simplify(0.15))
            taken.append(shape)
    outlines = {conf["outline"][e["tags"]["name"]]: flat(LineString(ring(e["geometry"])).simplify(0.3).coords) for e in tagged("name") if e["type"] == "way" and e["tags"]["name"] in conf.get("outline", {})}
    landmarks = unary_union(taken)

    fest = Polygon(conf["festival"]).buffer(0)
    widths = {"primary": 7, "secondary": 7, "tertiary": 6, "residential": 4.6, "unclassified": 4.6, "living_street": 4.4, "service": 3.2}
    walkable = {"footway", "path", "pedestrian", "cycleway", "track"}
    ours = json.loads(Path(ours).read_text()) if ours else {}
    built = unary_union([area(e) for e in tagged("building")])
    ends = [p for l in ours.get("lanes", []) for p in (l[1:3], l[-2:])]
    lines, bridges = [], []
    for e in tagged("highway"):
        t = e["tags"]
        kind = t["highway"].replace("_link", "")
        if len(e["geometry"]) < 2 or (t.get("tunnel") and kind not in ("primary", "secondary", "tertiary")) or t.get("area") == "yes" or (kind not in widths and kind not in walkable):
            continue
        line = LineString(ring(e["geometry"])).intersection(edge.buffer(-1.2))
        # în afara festivalului, rândurile din parcări și intrările în curți doar încurcă harta, dacă nu duce o alee de-a noastră la ele
        if t.get("service") in ("parking_aisle", "driveway") and line.length < 30 and not fest.contains(line.centroid) and not any(line.distance(Point(p)) < 3 for p in ends):
            continue
        for part in line.geoms if hasattr(line, "geoms") else [line]:
            if part.is_empty or part.length < 1 or part.geom_type != "LineString":
                continue
            if part.intersection(landmarks).length > part.length * 0.5:
                continue
            w = widths.get(kind, 3 if kind != "cycleway" else 2.2) * min(1.3, max(0.8, real))
            lines.append({"line": part.simplify(0.2), "w": w, "road": kind not in walkable, "bridge": bool(t.get("bridge"))})
    lines = network(lines, ours, edge, unary_union([built, water.difference(unary_union([l["line"].buffer(6) for l in lines if l["bridge"]] or [Point(0, 0)])), landmarks]), ours.get("things", []))
    roads, paths = [], []
    for l in lines:
        pts = flat(l["line"].coords)
        (roads if l["road"] else paths).append([num(l["w"]), int(fest.contains(l["line"].centroid)), *pts])
        if l["bridge"]:
            bridges.append([num(l["w"]), *pts])

    # suprafețele: toate străzile sunt o singură formă, la fel aleile, cu carosabilul deasupra
    def surface(some, close):
        g = unary_union([to_rim(l["line"], edge).buffer(l["w"] / 2) for l in some]) if some else Polygon()
        g = g.buffer(close).buffer(-close)
        return unary_union([Polygon(p.exterior, [h for h in p.interiors if Polygon(h).area > 25]) for p in parts(g)])

    board = edge.buffer(-0.05)
    road = surface([l for l in lines if l["road"]], 1.2)
    kerb = road.buffer(0.6).intersection(board)
    path = surface([l for l in lines if not l["road"]], 0.8).difference(squares)
    path = path.difference(road).buffer(-0.45).buffer(0.45).intersection(board)
    # pe apă trec doar podurile; pâraiele înguste se trec oriunde
    decks = unary_union([l["line"].buffer(l["w"] / 2 + 0.7, cap_style="flat") for l in lines if l["bridge"]] or [Polygon()])
    path = path.difference(water.buffer(-2.2).buffer(2.2).difference(decks))
    rings = lambda g: [poly(p) for p in parts(g.simplify(0.1))]
    surfaces = {"road": rings(road.intersection(board)), "kerb": rings(kerb), "path": rings(path), "edge": rings(path.buffer(0.35).intersection(board))}

    # marcaje: treceri de pietoni unde o alee taie strada și linia întreruptă, oprită la intersecții
    def way(line, p):
        f = line.project(p)
        a, b = line.interpolate(max(0, f - 0.5)), line.interpolate(min(line.length, f + 0.5))
        return math.atan2(b.x - a.x, b.y - a.y)

    slant = lambda a, b: abs((a - b + math.pi / 2) % math.pi - math.pi / 2)
    streets = [l for l in lines if l["road"] and l["w"] > 3.5]
    busy = lambda p, l, a, more: any(o is not l and o["road"] and o["line"].distance(p) < o["w"] / 2 + more and slant(way(o["line"], p), a) > 0.45 for o in lines)
    zebras, dashes = [], []
    for l in streets:
        for q in lines:
            if q["road"] or not q["line"].intersects(l["line"]):
                continue
            hit = q["line"].intersection(l["line"])
            for p in getattr(hit, "geoms", [hit]):
                if p.geom_type != "Point" or not edge.buffer(-4).contains(p):
                    continue
                a = way(l["line"], p)
                if slant(way(q["line"], p), a) < 0.7 or busy(p, l, a, 2) or any(math.dist((p.x, p.y), z[:2]) < 9 for z in zebras):
                    continue
                zebras.append((p.x, p.y, a, l["w"]))
    for l in streets:
        if l["w"] < 5.5 or l["bridge"] and l["line"].length < 6:
            continue
        d = 2
        while d < l["line"].length - 1:
            p = l["line"].interpolate(d)
            a = way(l["line"], p)
            if not busy(p, l, a, 1.5) and all(math.dist((p.x, p.y), z[:2]) > 4 for z in zebras) and all(math.dist((p.x, p.y), q[:2]) > 2.5 for q in dashes):
                dashes.append((p.x, p.y, a))
            d += 4.5

    # clădirile nu intră una în alta și nici în stradă: cele mari au întâietate, cele mici se strâng
    houses, blocks, tiled, roofs = [], [], [], []
    placed = road.buffer(0.5)
    for e in sorted(tagged("building"), key=lambda e: -area(e).area):
        shape = area(e)
        t = e["tags"]
        if shape.is_empty or shape.area < 8 or not edge.buffer(-1).contains(shape) or shape.intersection(landmarks).area > shape.area * 0.3:
            continue
        kind = t["building"]
        kind = "apartments" if t.get("name", "").startswith("Bl") else kind
        guess = 8 if kind == "apartments" and t.get("name") else 5 if kind in ("apartments", "hotel", "dormitory", "residential") else 4 if kind in ("hospital", "university", "public", "office", "commercial") else 2 if shape.area < 90 else 3
        floors = float(t.get("building:levels", guess)) if t.get("building:levels", "1").replace(".", "").isdigit() else guess
        box_ = shape.minimum_rotated_rectangle
        if shape.area < 190 * real ** 2 and shape.area / box_.area > 0.72 and floors <= 4:
            c = list(box_.exterior.coords)
            a, b = math.dist(c[0], c[1]), math.dist(c[1], c[2])
            long = (c[0], c[1]) if a >= b else (c[1], c[2])
            fit = next((q for q in (scale(box_, f, f) for f in (1, 0.94, 0.88, 0.8, 0.72, 0.64)) if q.buffer(0.3, join_style="mitre").intersection(placed).area < 0.6), None)
            if fit is None:
                continue
            shrink = math.sqrt(fit.area / box_.area)
            placed = unary_union([placed, fit])
            turn = -math.atan2(long[1][1] - long[0][1], long[1][0] - long[0][0])
            houses.append([num(box_.centroid.x), num(box_.centroid.y), num(max(a, b) * shrink), num(min(a, b) * shrink), num(floors * floor), round(turn * 100)])
            continue
        if shape.geom_type != "Polygon":
            continue
        whole = shape.area
        roofed = conf.get("tiled") and floors <= 5
        # un turn poate sta peste un corp mai jos; țigla nu
        shape = max(parts(shape.difference(placed if roofed else road.buffer(0.5))), key=lambda p: p.area, default=Polygon())
        if shape.area < whole * 0.6:
            continue
        # colțurile mărunte ar da acoperișuri fărâmițate
        neat = shape.buffer(-0.7, join_style="mitre").buffer(0.7, join_style="mitre").simplify(0.6) if roofed else shape.simplify(0.3)
        hull = neat.convex_hull.simplify(1)
        if roofed and len(getattr(neat, "exterior", hull.exterior).coords) > 12 and neat.area > hull.area * 0.82 and hull.intersection(placed).area < 1:
            neat = hull  # o casă aproape dreptunghiulară, cu multe ieșituri mici
        shape = max(parts(neat), key=lambda p: p.area, default=Polygon())
        if shape.is_empty:
            continue
        shape = Polygon(shape.exterior, [h for h in shape.interiors if Polygon(h).area > 20])
        placed = unary_union([placed, shape])
        line = list(shape.exterior.coords[:-1])
        if roofed:
            slope = next((d for d in (4.5, 3.4, 2.4, 1.5) if not shape.buffer(-d).is_empty), 1)
            tiled.append([num(floors * floor), num(slope), *flat(line)])
            corners, index = {}, []
            for tri in hipped(shape):
                index += [corners.setdefault((num(x), num(z), num(d * PITCH)), len(corners)) for x, z, d in tri]
            roofs.append({"at": [c for p in corners for c in p], "index": index, "yards": [flat(h.coords[:-1]) for h in shape.interiors]})
        else:
            blocks.append([num(min(14, floors) * floor), *flat(line)])

    trees = [at(e) for e in els if e["type"] == "node" and e.get("tags", {}).get("natural") == "tree"]
    solid = unary_union([water.buffer(0.8), landmarks.buffer(1)])
    trees = [p for p in trees if edge.buffer(-2).contains(Point(p)) and not solid.contains(Point(p))]

    out = {
        "lat": lat0, "lng": lng0, "meters": METERS,
        "land": [poly(p) for p in parts(land)], "water": [poly(p) for p in parts(water)], "greens": [poly(p) for p in parts(greens)],
        "sport": [poly(p.intersection(edge).simplify(0.2))[0] for p in sport if p.intersection(edge).area > 10 and isinstance(p.intersection(edge), Polygon)],
        "woods": [poly(p) for p in parts(woods)], "squares": [poly(p) for p in parts(squares)], "outlines": outlines,
        "houses": houses, "blocks": blocks, "tiled": tiled, "roofs": roofs, "surfaces": surfaces, "zebras": [[num(x), num(z), round(a * 100), num(w)] for x, z, a, w in zebras], "dashes": [c for x, z, a in dashes for c in (num(x), num(z), round(a * 100))], "roads": roads, "paths": paths, "bridges": bridges, "trees": flat(trees), "shapes": shapes,
    }
    target = Path(__file__).with_name(f"{city}.json")
    target.write_text(json.dumps(out, separators=(",", ":")))
    print(target.name, target.stat().st_size // 1024, "KB;", {k: len(v) for k, v in out.items() if hasattr(v, "__len__")})


if __name__ == "__main__":
    build(*sys.argv[1:])
