import hashlib
import json

import pytest

from scripts.romans_controls import build


def test_pinned_packets():
    packets = build()
    raw = json.dumps(packets, sort_keys=True, ensure_ascii=False) + "\n"
    assert hashlib.sha256(raw.encode()).hexdigest() == (
        "83f0e968bb832562d487d1992fd1f1512f9f1f42ab9975942acf7899cb965e39")
    assert [p["passage"] for p in packets] == ["Rom.6.1", "Rom.6.14", "Rom.6.15"]
    for packet in packets:
        assert all(d["status"] == "draft" and d["source"] == "openrouter-tbesg"
                   for d in packet["excludedSpanishDefinitions"])
        assert all(r["locator"].endswith(".lemma") for r in packet["records"]
                   if r["kind"] == "LEXICAL_DATA")
        ids = {u["id"] for u in packet["units"]}
        assert len(ids) == len(packet["units"])
        for record in packet["records"]:
            assert record["context"] == packet["passage"]
            assert set(record["units"]) <= ids
            assert record["source"] in packet["sources"]


@pytest.mark.parametrize("field", ["strong", "lemma", "ref", "morph"])
def test_changed_token(monkeypatch, field):
    load = json.loads

    def altered(raw):
        data = load(raw)
        if "verses" in data:
            data["verses"][0]["words"][5][field] = ""
        return data

    monkeypatch.setattr(json, "loads", altered)
    with pytest.raises(ValueError, match="lexical"):
        build()
