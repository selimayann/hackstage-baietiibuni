"""Owner: Onete. Din OpenStreetMap (© contribuitorii OpenStreetMap, ODbL) în terenul unui oraș pentru harta 3D.

Se rulează de mână, o dată pentru fiecare oraș; aplicația citește doar JSON-ul rezultat.
    pip install shapely
    python build.py cluj
Coordonatele ies în zecimi de unitate 3D, cu nordul în sus: x spre est, z spre sud.
"""
import json
import math
import sys
import urllib.parse
import urllib.request
from pathlib import Path

from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box
from shapely.ops import linemerge, polygonize, unary_union

# placa hărții, aceeași ca la NIBIRU (nibiru/world.ts), ca planul 2D să aibă același cadru
HALF, TOP, BOTTOM, CORNER = 237, -158, 162, 20
METERS = 1.73  # câți metri are o unitate
FLOOR = 2.2  # un etaj, în unități; puțin mai înalt decât în realitate, ca oamenii

CITIES = {
    "cluj": {
        "center": (46.7686, 23.5743),
        # clădirile desenate separat (modele proprii); conturul lor ajunge în `shapes`
        "shapes": {"Cluj Arena": "arena", "BTarena": "hall", "Casino Centru de Cultură Urbană Cluj": "casino", "Chios Social Lounge": "pavilion", "Foișorul de ceremonii": "kiosk"},
        # pe unde umblă publicul: [x, z] în unități
        "festival": [(-236, 92), (-160, 22), (-155, -60), (-30, -100), (0, -90), (160, -157), (236, -157), (236, -10), (150, 45), (30, 78), (-40, 85), (-60, 60), (-140, 110), (-190, 150)],
    },
}


def fetch(lat, lng):
    dy, dx = 170 * METERS / 111200, 250 * METERS / (111320 * math.cos(math.radians(lat)))
    b = f"({lat - dy},{lng - dx},{lat + dy},{lng + dx})"
    kinds = ['way["building"]', 'way["leisure"]', 'way["natural"="water"]', 'way["waterway"]', 'way["highway"]', 'way["landuse"="grass"]', 'relation["natural"="water"]', 'relation["building"]', 'node["natural"="tree"]']
    query = "[out:json][timeout:60];(" + "".join(k + b + ";" for k in kinds) + ");out geom;"
    req = urllib.request.Request("https://overpass-api.de/api/interpreter", urllib.parse.urlencode({"data": query}).encode(), {"User-Agent": "map-demo/1.0"})
    return json.load(urllib.request.urlopen(req, timeout=90))["elements"]


def build(city, raw=None):
    conf = CITIES[city]
    lat0, lng0 = conf["center"]
    per_lng = 111320 * math.cos(math.radians(lat0))
    els = json.loads(Path(raw).read_text()) if raw else fetch(lat0, lng0)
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

    greens = unary_union([area(e) for e in [*tagged("leisure", "park", "garden"), *tagged("landuse", "grass")]]).intersection(land).simplify(0.4)
    sport = [area(e) for e in tagged("leisure", "pitch", "playground")]

    shapes, taken = {}, []
    for e in tagged("name"):
        key = conf["shapes"].get(e["tags"]["name"])
        if key:
            shape = area(e)
            shapes[key] = poly(shape.simplify(0.15))
            taken.append(shape)
    landmarks = unary_union(taken)

    houses, blocks = [], []
    for e in tagged("building"):
        shape = area(e)
        t = e["tags"]
        if shape.is_empty or shape.area < 8 or not edge.buffer(-1).contains(shape) or shape.intersection(landmarks).area > shape.area * 0.3:
            continue
        kind = t["building"]
        guess = 5 if kind in ("apartments", "hotel", "dormitory", "residential") else 4 if kind in ("hospital", "university", "public", "office", "commercial") else 2 if shape.area < 90 else 3
        floors = float(t.get("building:levels", guess)) if t.get("building:levels", "1").replace(".", "").isdigit() else guess
        box_ = shape.minimum_rotated_rectangle
        if shape.area < 190 and shape.area / box_.area > 0.72 and floors <= 4:
            c = list(box_.exterior.coords)
            a, b = math.dist(c[0], c[1]), math.dist(c[1], c[2])
            long = (c[0], c[1]) if a >= b else (c[1], c[2])
            turn = -math.atan2(long[1][1] - long[0][1], long[1][0] - long[0][0])
            houses.append([num(box_.centroid.x), num(box_.centroid.y), num(max(a, b)), num(min(a, b)), num(floors * FLOOR), round(turn * 100)])
        else:
            blocks.append([num(min(14, floors) * FLOOR), *flat(shape.simplify(0.3).exterior.coords[:-1])])

    fest = Polygon(conf["festival"]).buffer(0)
    widths = {"primary": 7, "secondary": 7, "tertiary": 6, "residential": 4.6, "unclassified": 4.6, "living_street": 4.4, "service": 3.2}
    walkable = {"footway", "path", "pedestrian", "cycleway", "track"}
    roads, paths, bridges = [], [], []
    for e in tagged("highway"):
        t = e["tags"]
        kind = t["highway"].replace("_link", "")
        if len(e["geometry"]) < 2 or t.get("tunnel") or t.get("area") == "yes" or (kind not in widths and kind not in walkable):
            continue
        line = LineString(ring(e["geometry"])).intersection(edge.buffer(-1.2))
        for part in line.geoms if hasattr(line, "geoms") else [line]:
            if part.is_empty or part.length < 3 or part.geom_type != "LineString":
                continue
            if part.intersection(landmarks).length > part.length * 0.5:
                continue
            w = widths.get(kind, 3 if kind != "cycleway" else 2.2)
            pts = flat(part.simplify(0.2).coords)
            (paths if kind in walkable else roads).append([num(w), int(fest.contains(part.centroid)), *pts])
            if t.get("bridge"):
                bridges.append([num(w), *pts])

    trees = [at(e) for e in els if e["type"] == "node" and e.get("tags", {}).get("natural") == "tree"]
    solid = unary_union([water.buffer(0.8), landmarks.buffer(1)])
    trees = [p for p in trees if edge.buffer(-2).contains(Point(p)) and not solid.contains(Point(p))]

    out = {
        "lat": lat0, "lng": lng0, "meters": METERS,
        "land": [poly(p) for p in parts(land)], "water": [poly(p) for p in parts(water)], "greens": [poly(p) for p in parts(greens)],
        "sport": [poly(p.intersection(edge).simplify(0.2))[0] for p in sport if p.intersection(edge).area > 10 and isinstance(p.intersection(edge), Polygon)],
        "houses": houses, "blocks": blocks, "roads": roads, "paths": paths, "bridges": bridges, "trees": flat(trees), "shapes": shapes,
    }
    target = Path(__file__).with_name(f"{city}.json")
    target.write_text(json.dumps(out, separators=(",", ":")))
    print(target.name, target.stat().st_size // 1024, "KB;", {k: len(v) for k, v in out.items() if hasattr(v, "__len__")})


if __name__ == "__main__":
    build(*sys.argv[1:])
