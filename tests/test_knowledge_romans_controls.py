import hashlib
import json

import pytest

from scripts.romans_controls import build


def test_pinned_packets():
    packets = build()
    raw = json.dumps(packets, sort_keys=True, ensure_ascii=False) + "\n"
    assert hashlib.sha256(raw.encode()).hexdigest() == (
        "986ac25bc252b43cb01bb678f2f77efd3541623a1402674ed77ff477541f5ffb")
    assert [p["passage"] for p in packets] == ["Rom.6.1", "Rom.6.14", "Rom.6.15"]
    for packet in packets:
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
