from grantmatch.peerorgs import MIN_FUNDERS, MIN_WORD_NAMES, PeerOrgs


def build(extra_names=()):
    p = PeerOrgs()
    # "Salvation Army" is named by many foundations; common words come from many different names.
    for i in range(MIN_FUNDERS + 2):
        p.add(f"f{i}", [{"to": "SALVATION ARMY"}, {"to": "Memorial Sloan Kettering Cancer Center"}])
    for i in range(MIN_WORD_NAMES):
        p.add("w", [{"to": f"Hope {i}x Center"}, {"to": f"Literacy Council of County{i}"}, {"to": f"Rita{i} Youth Center"}])
    for n in extra_names:
        p.add("one", [{"to": n}])
    return p.freeze()


def test_a_name_listed_by_enough_foundations_passes():
    p = build()
    assert p.ok("Salvation Army") and p.ok("MEMORIAL SLOAN KETTERING CANCER CENTER")


def test_a_name_made_only_of_common_words_passes():
    p = build(["Youth Center", "Literacy Council"])
    assert p.ok("Youth Center") and p.ok("Literacy Council")


def test_a_person_s_namesake_center_does_not():
    # the leaks of the first audit: one foundation names them and a given name or surname is rare
    p = build(["Rita Welsh Adult Learning Center", "Wanda L Bass School of Music", "Camp Ben Franken", "Molly Jane Mission", "Jeffrey W Gabel Endowed Fund"])
    for n in ["Rita Welsh Adult Learning Center", "Wanda L Bass School of Music", "Camp Ben Franken", "Molly Jane Mission", "Jeffrey W Gabel Endowed Fund", ""]:
        assert not p.ok(n), n


def test_mark_sets_and_clears_the_flag():
    p = build(["Camp Ben Franken"])
    rec = {"sample_grants": [{"to": "Salvation Army"}, {"to": "Camp Ben Franken", "o": 1}]}
    assert p.mark(rec) == 1
    assert rec["sample_grants"][0]["o"] == 1 and "o" not in rec["sample_grants"][1]
