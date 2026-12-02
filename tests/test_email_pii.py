"""No email we send names a person or gives a way to reach one. web/test/email-templates.test.ts renders the weekly digest
(one profile, one client, combined, and Pro's "Changed on your shortlist"), the deadline reminder (with a moved date,
and with a required step's date) and the free monthly note from the scrubbed records in
pii-scrubbed.json, through web/src/server/digest.ts and reminder-email.ts, and keeps the output in
fixtures/email-output.json (it fails when that file is out of date; rebuild with UPDATE_FIXTURES=1 in web/). This reads it
the way test_pii.py reads the export. A failure names the email and the kind of leak, never the value."""
import html
import json
import re
from pathlib import Path

from test_pii import leaks, planted

OUTPUT = Path(__file__).resolve().parent / "fixtures" / "email-output.json"
OWN_ADDRESS = "ren@solutionsbyrich.com"  # the sender's business contact, in every footer


def readable(mail: dict) -> dict[str, str]:
    """The three parts as a reader gets them: the html without tags (an address in a href is a link, not text)."""
    own = lambda s: s.replace(OWN_ADDRESS, "")
    return {"subject": own(mail["subject"]), "html": own(html.unescape(re.sub(r"<[^>]*>", " ", mail["html"]))),
            "text": own(mail["text"])}


def test_the_fixture_holds_every_template():
    assert set(json.loads(OUTPUT.read_text(encoding="utf-8"))) == {"digest", "digestClient", "combined", "reminder", "reminderMoved", "reminderStep", "digestChanges", "monthly"}


def test_no_email_names_a_person_or_gives_a_way_to_reach_one():
    found = []
    for name, mail in json.loads(OUTPUT.read_text(encoding="utf-8")).items():
        for part, text in readable(mail).items():
            found += [f"{name}.{part}: {kind}" for kind in leaks(text, "") if kind]
            found += [f"{name}.{part}: planted text" for _ in planted(text)]
    assert not found


def test_the_scan_sees_a_leak_in_an_email():
    """The check above isn't blind: an address, a phone number and a named contact in an email are all found."""
    bad = {"subject": "s", "html": "<p>Write to Mr. Sample at jordan@example.org or 813-555-0147</p>", "text": "Taylor Example, PO Box 5"}
    kinds = {kind.split(": ")[1] for text in readable(bad).values() for kind in leaks(text, "x")}
    assert {"email", "phone", "titled name"} <= kinds
    assert planted(readable(bad)["text"])


def test_the_senders_own_address_is_the_only_one_allowed():
    mail = json.loads(OUTPUT.read_text(encoding="utf-8"))["digest"]
    assert OWN_ADDRESS in mail["text"] or OWN_ADDRESS in mail["html"]
    assert any(k.endswith("email") for k in leaks(mail["html"].replace("<", " <"), "x"))  # it is an address, so it is named here
    assert not any(leaks(text, "x") for text in readable(mail).values())
