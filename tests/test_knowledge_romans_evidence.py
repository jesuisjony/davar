import pytest

from scripts.romans_evidence import ROOT, only, pilot, serialize


def test_romans_evidence_is_reproducible_and_references_resolve():
    assert serialize() == (ROOT / "tests/fixtures/translation/romans.json").read_text()
    packet = pilot()
    units = {row["id"] for row in packet["units"]}
    for record in packet["records"]:
        assert record["context"] == packet["passage"]
        assert record["units"] and set(record["units"]) <= units
        assert len(packet["sources"][record["source"]]["sha256"]) == 64
    assert {r["kind"] for r in packet["records"] if "token" in r["units"]} == {
        "SOURCE_TEXT", "LEXICAL_DATA"
    }
    assert only(packet["records"], kind="COMMENTARY_TEACHING")["units"] == ["verse"]
    assert only(packet["records"], kind="EXISTING_TRANSLATION")["role"] == "baseline"


@pytest.mark.parametrize("rows", [[], [{"verse": 14}, {"verse": 14}]])
def test_missing_or_ambiguous_references_fail_closed(rows):
    with pytest.raises(ValueError):
        only(rows, verse=14)
