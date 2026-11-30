"""The county outline maps (grantmatch/countymap.py): projection, simplifying and the names the site uses."""
import struct

from grantmatch import countymap


def test_simplify_drops_points_on_a_straight_line_and_keeps_corners():
    line = [(0, 0), (1, 0.01), (2, 0), (3, 0), (3, 3)]
    assert countymap.simplify(line, 0.5) == [(0, 0), (3, 0), (3, 3)]


def test_numbers_have_one_decimal_and_no_trailing_zero():
    assert countymap.num(12.0) == "12"
    assert countymap.num(12.04) == "12"
    assert countymap.num(3.25) == "3.2" or countymap.num(3.25) == "3.3"


def test_a_state_map_is_scaled_to_the_width_and_keeps_each_county():
    square = [[(-82.0, 28.0), (-81.0, 28.0), (-81.0, 29.0), (-82.0, 29.0), (-82.0, 28.0)]]
    beside = [[(-81.0, 28.0), (-80.0, 28.0), (-80.0, 29.0), (-81.0, 29.0), (-81.0, 28.0)]]
    m = countymap.state_map({"West": square, "East": beside})
    assert m["w"] == countymap.WIDTH
    assert set(m["c"]) == {"West", "East"}
    # two squares side by side at 28.5 degrees north: a little less than twice as wide as tall (cos 28.5 = 0.88)
    assert 330 < m["h"] < 360
    assert m["c"]["West"].startswith("M") and m["c"]["West"].endswith("Z")


def test_alaska_islands_past_180_degrees_come_round():
    west = [[(-170.0, 60.0), (-169.0, 60.0), (-169.0, 61.0), (-170.0, 60.0)]]
    over = [[(179.0, 52.0), (179.5, 52.0), (179.5, 52.5), (179.0, 52.0)]]
    m = countymap.state_map({"Mainland": west, "Aleutians West": over})
    # across the whole globe the map would be a sliver about 26 units tall
    assert m["w"] == countymap.WIDTH and m["h"] > 300


def test_dbf_rows_are_read_by_field():
    fields = [("NAME", 8), ("STUSPS", 2)]
    header = struct.pack("<BBBBIHH", 3, 126, 1, 1, 1, 32 + 32 * len(fields) + 1, 1 + 10) + b"\0" * 20
    desc = b"".join(n.encode().ljust(11, b"\0") + b"C" + b"\0" * 4 + bytes([size]) + b"\0" * 15 for n, size in fields)
    raw = header + desc + b"\r" + b" " + b"Manatee " + b"FL" + b"\x1a"
    assert countymap.read_dbf(raw) == [{"NAME": "Manatee", "STUSPS": "FL"}]
