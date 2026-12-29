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


def test_batch_groups_verses_replays_and_skips_cached_targets(tmp_path, monkeypatch):
    monkeypatch.setattr(ai, "CACHE", tmp_path / "cache")
    monkeypatch.setattr(ai, "REVIEW", tmp_path / "review")
    targets = tmp_path / "targets"
    responses = [
        {"ref": "john/14:21", "index": 1, "fr": "a", "es": "tiene"},
        {"ref": "revelation/3:12", "index": 10, "fr": "mon", "es": "mi"},
        {"ref": "revelation/3:12", "index": 1, "fr": "vainc", "es": "vence"},
    ]

    with targets.open("w") as stream:
        print("book", "verse", "index", "en", "fr", "es", "verdict", "focus", sep="\t", file=stream)
        for item in reversed(responses):
            book, verse = item["ref"].split("/")
            index = item["index"]
            row = json.loads((ai.INTERLINEAR / "books" / f"{book}.json").read_bytes())[verse]
            print(book, verse, index, *row[index], "flag", "agreement", sep="\t", file=stream)

    def respond(model, request, ledger, size):
        assert size == 3
        verses = json.loads(request[1]["content"])
        assert list(verses) == ["john/14:21", "revelation/3:12"]
        assert [t["index"] for t in verses["revelation/3:12"]["targets"]] == [1, 10]
        return ai.compact({"glosses": responses})

    monkeypatch.setattr(client, "complete", respond)
    ai.generate(targets, client.MODELS[0], tmp_path / "ledger", 1, 3)
    cached = ai.CACHE.read_bytes()
    records = json.loads(cached)
    assert len(records) == 3
    monkeypatch.setattr(client, "complete", lambda *args: pytest.fail("cache miss"))
    ai.generate(targets, client.MODELS[0], tmp_path / "ledger", 3, 1)
    assert ai.CACHE.read_bytes() == cached
    ai.REVIEW.write_text(ai.compact({k: ai.digest(r) for k, r in records.items()}))
    approvals = ai.reviewed()
    for book in ai.load_books():
        name = book["id"]
        if name in approvals:
            rows = json.loads((ai.INTERLINEAR / "books" / f"{name}.json").read_bytes())
            ai.apply_review(book, rows, approvals.pop(name))
            for item in responses:
                ref, verse = item["ref"].split("/")
                if ref == name:
                    assert rows[verse][item["index"]][1:] == [item["fr"], item["es"]]
    assert not approvals


@pytest.mark.parametrize("indices", [[0], [0, 0], [0, 2], [0, True], [0, "1"], [0, 1, 2]])
def test_batch_rejects_missing_duplicate_or_shifted_indices(indices):
    proposals = [ai.Proposal("model", "john", "1:1", i, None) for i in range(2)]
    glosses = [{"ref": "john/1:1", "index": i, "fr": "roi", "es": "rey"} for i in indices]
    with pytest.raises(ValueError):
        ai.unpack(ai.compact({"glosses": glosses}), proposals)
