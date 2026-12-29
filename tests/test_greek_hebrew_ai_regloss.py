import json
from io import BytesIO

import pytest

from scripts.dict import ai_regloss as ai
from scripts.dict import regloss_client as client


@pytest.mark.parametrize("fr", ["", "the roi", "king", "roi " * 20, "מלך", "βασιλεύς", "roi2", None])
def test_invalid_proposal(fr):
    with pytest.raises(ValueError):
        ai.validate(ai.compact({"index": 2, "fr": fr, "es": "rey"}), 2, "king")


def test_partial_english_copy():
    with pytest.raises(ValueError, match="English residue"):
        ai.validate(ai.compact({"index": 0, "fr": "le king", "es": "el rey"}), 0, "the king")


@pytest.mark.parametrize("index", [True, 0, 2, "1"])
def test_shifted_proposal(index):
    with pytest.raises(ValueError):
        ai.validate(ai.compact({"index": index, "fr": "roi", "es": "rey"}), 1, "king")


def test_replay_matches_published_positions_offline(monkeypatch):
    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)
    approvals = ai.reviewed()
    assert approvals
    for book in ai.load_books():
        name = book["id"]
        if name not in approvals:
            continue
        changes = approvals.pop(name)
        published = json.loads((ai.INTERLINEAR / "books" / f"{name}.json").read_bytes())
        rows = {verse: [cell and cell.copy() for cell in published[verse]] for verse, _ in changes}
        for verse, index in changes:
            rows[verse][index][1:] = ["ancien", "anterior"]
        ai.apply_review(book, rows, changes)
        ai.apply_review(book, rows, changes)
        assert rows == {verse: published[verse] for verse in rows}
        verse, index = next(iter(changes))
        rows[verse][index][0] += " changed"
        with pytest.raises(ValueError, match="Stale context"):
            ai.apply_review(book, rows, changes)
    assert not approvals


def test_paid_requests_reserve_before_sending_and_require_usage(tmp_path, monkeypatch):
    ledger = tmp_path / "usage"
    monkeypatch.setenv("OPENROUTER_API_KEY", "test")
    monkeypatch.setenv("OPENROUTER_BUDGET_USD", "1")

    def respond(request, timeout):
        assert float(json.loads(ledger.read_bytes())["reserved"]) > 0
        assert json.loads(request.data)["temperature"] == 0
        return BytesIO(b'{"usage":{"cost":0.0001},"choices":[{"message":{"content":"{}"}}]}')

    monkeypatch.setattr(client, "urlopen", respond)
    assert client.complete(client.MODELS[0], [], ledger) == "{}"
    assert float(json.loads(ledger.read_bytes())["spent"]) == 0.0001
    monkeypatch.setattr(client, "urlopen", lambda *args, **kwargs: BytesIO(b"{}"))
    with pytest.raises(RuntimeError, match="usage cost"):
        client.complete(client.MODELS[0], [], ledger)
    monkeypatch.setenv("OPENROUTER_BUDGET_USD", "0")
    with pytest.raises(RuntimeError, match="budget exhausted"):
        client.complete(client.MODELS[0], [], ledger)
