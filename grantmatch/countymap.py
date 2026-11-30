"""Build data/county-maps.json.gz: one small outline map per state, a path for each county, for the county map on
the Foundations tab ("Where these funders gave"). The site draws it as inline SVG, so no map library is loaded.

Source: the Census Bureau's 2020 cartographic boundary file for counties at 1:5,000,000 (public domain), the same
vintage as data/counties.json.gz, so the county names match. Run when the Census publishes a new file; the output
is committed, and export_web writes one countymap-ST.json per state from it.

Run:
  python -m grantmatch.countymap
"""
from __future__ import annotations

import gzip
import io
import json
import math
import struct
import zipfile
from pathlib import Path

import requests

from .counties import county_name

SOURCE = "https://www2.census.gov/geo/tiger/GENZ2020/shp/cb_2020_us_county_5m.zip"
OUT = Path(__file__).resolve().parent.parent / "data" / "county-maps.json.gz"
COUNTIES = OUT.parent / "counties.json.gz"  # grantmatch/counties.py: the names the site already uses
WIDTH = 600  # the map's viewBox width; its height follows the state's shape
TOLERANCE = 0.6  # Douglas-Peucker tolerance in viewBox units: about half a pixel at full size
PAD = 3


def read_dbf(raw: bytes, encoding: str = "utf-8", strict: bool = False) -> list[dict[str, str]]:
    """The attribute table of a shapefile (dBASE III): every field as stripped text."""
    count, header_len, record_len = struct.unpack("<IHH", raw[4:12])
    fields, pos = [], 32
    while raw[pos] != 0x0D:
        name = raw[pos:pos + 11].split(b"\0", 1)[0].decode("ascii")
        fields.append((name, raw[pos + 16]))
        pos += 32
    rows = []
    for i in range(count):
        start = header_len + i * record_len + 1  # the first byte is the deleted flag
        row, off = {}, start
        for name, size in fields:
            row[name] = raw[off:off + size].decode(encoding, "strict" if strict else "replace").strip()
            off += size
        rows.append(row)
    return rows


def read_shp(raw: bytes) -> list[list[list[tuple[float, float]]]]:
    """Polygon records (shape type 5) as rings of (lon, lat); a null shape is an empty list."""
    shapes, pos = [], 100
    while pos < len(raw):
        _, length = struct.unpack(">II", raw[pos:pos + 8])
        body = raw[pos + 8:pos + 8 + length * 2]
        pos += 8 + length * 2
        kind = struct.unpack("<i", body[:4])[0]
        if kind != 5:
            shapes.append([])
            continue
        n_parts, n_points = struct.unpack("<ii", body[36:44])
        parts = list(struct.unpack(f"<{n_parts}i", body[44:44 + 4 * n_parts]))
        base = 44 + 4 * n_parts
        pts = [struct.unpack("<dd", body[base + 16 * i:base + 16 * i + 16]) for i in range(n_points)]
        bounds = parts + [n_points]
        shapes.append([pts[bounds[i]:bounds[i + 1]] for i in range(n_parts)])
    return shapes


def simplify(points: list[tuple[float, float]], tol: float) -> list[tuple[float, float]]:
    """Douglas-Peucker, iterative, keeping the first and last point."""
    if len(points) < 3:
        return points
    keep = [False] * len(points)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        a, b = stack.pop()
        (ax, ay), (bx, by) = points[a], points[b]
        dx, dy = bx - ax, by - ay
        norm = math.hypot(dx, dy) or 1e-12
        worst, at = 0.0, -1
        for i in range(a + 1, b):
            px, py = points[i]
            d = abs(dy * (px - ax) - dx * (py - ay)) / norm if (dx or dy) else math.hypot(px - ax, py - ay)
            if d > worst:
                worst, at = d, i
        if worst > tol and at > 0:
            keep[at] = True
            stack += [(a, at), (at, b)]
    return [p for p, k in zip(points, keep) if k]


def num(v: float) -> str:
    """One decimal, without a trailing ".0"."""
    t = f"{v:.1f}"
    return t[:-2] if t.endswith(".0") else t


def ring_area(ring: list[tuple[float, float]]) -> float:
    return abs(sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(ring, ring[1:] + ring[:1]))) / 2


def state_map(counties: dict[str, list[list[tuple[float, float]]]]) -> dict:
    """One state's counties, projected (equirectangular at the state's middle latitude), scaled to WIDTH and
    simplified, as {"w", "h", "c": {county: path}}. Alaska's islands past 180 degrees are brought round."""
    rings = {name: [[(lon - 360 if lon > 0 else lon, lat) for lon, lat in r] for r in rs] for name, rs in counties.items()}
    lats = [lat for rs in rings.values() for r in rs for _, lat in r]
    lons = [lon for rs in rings.values() for r in rs for lon, _ in r]
    k = math.cos(math.radians((min(lats) + max(lats)) / 2))
    x0, x1 = min(lons) * k, max(lons) * k
    y0, y1 = -max(lats), -min(lats)
    scale = (WIDTH - 2 * PAD) / ((x1 - x0) or 1)
    height = round((y1 - y0) * scale + 2 * PAD)
    out = {}
    for name, rs in sorted(rings.items()):
        parts = []
        projected = [[((lon * k - x0) * scale + PAD, (-lat - y0) * scale + PAD) for lon, lat in r] for r in rs]
        biggest = max((ring_area(r) for r in projected), default=0)
        for r in projected:
            if ring_area(r) < 1.5 and ring_area(r) < biggest:
                continue  # a speck of an island, smaller than a pixel or two
            s = simplify(r, TOLERANCE)
            if len(s) < 3:
                continue
            parts.append("M" + "L".join(f"{num(x)} {num(y)}" for x, y in s) + "Z")
        if parts:
            out[name] = "".join(parts)
    return {"w": WIDTH, "h": height, "c": out}


def build(zipped: bytes) -> dict[str, dict]:
    z = zipfile.ZipFile(io.BytesIO(zipped))
    stem = next(n for n in z.namelist() if n.endswith(".shp"))[:-4]
    dbf = z.read(stem + ".dbf")
    try:
        rows = read_dbf(dbf, "utf-8", strict=True)
    except UnicodeDecodeError:
        rows = read_dbf(dbf, "latin-1")  # the 2020 file is Latin-1 whatever its .cpg says
    shapes = read_shp(z.read(stem + ".shp"))
    by_state: dict[str, dict[str, list]] = {}
    for row, shape in zip(rows, shapes):
        if not shape:
            continue
        # The same names data/counties.json.gz uses: "Manatee", and Virginia's "Richmond" county and city as one.
        name = county_name(row.get("NAMELSAD") or row["NAME"])
        by_state.setdefault(row["STUSPS"], {}).setdefault(name, []).extend(shape)
    known = json.loads(gzip.decompress(COUNTIES.read_bytes())) if COUNTIES.exists() else {}
    for st, cs in by_state.items():
        for name in [n for n in cs if n not in known.get(st, {})]:
            # counties.json.gz reads the Census place file as Latin-1, so an accented name there is "DoÃ±a Ana".
            # The map takes the site's spelling, so the two files name each county the same way.
            other = name.encode("utf-8").decode("latin-1")
            if other in known.get(st, {}):
                cs.setdefault(other, []).extend(cs.pop(name))
    return {st: state_map(c) for st, c in sorted(by_state.items())}


def main() -> None:
    r = requests.get(SOURCE, timeout=300, headers={"User-Agent": "grant-matcher (github.com/RendellRich/grant-matcher)"})
    r.raise_for_status()
    data = build(r.content)
    OUT.write_bytes(gzip.compress(json.dumps(data, separators=(",", ":"), ensure_ascii=False).encode("utf-8"), mtime=0))
    sizes = sorted(((len(json.dumps(m, separators=(",", ":"))), st) for st, m in data.items()), reverse=True)
    print(f"{len(data)} states, {OUT.stat().st_size / 1e3:.0f} kB gzipped; largest: {sizes[:3]}")


if __name__ == "__main__":
    main()
