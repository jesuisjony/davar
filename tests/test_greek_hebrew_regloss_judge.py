import json
from pathlib import Path

import pytest

from scripts.dict import regloss_client, regloss_judge as judge


def test_whole_corpus_uses_greek_nt_and_preserves_missing_cells():
    refs = set()
    positions = 0
    for batch in judge.groups():
        assert 1 <= len(batch) <= 6
        assert refs.isdisjoint(batch)
        refs.update(batch)
        positions += sum(map(len, batch.values()))
        if "joshua/21:36" in batch:
            assert len(batch["joshua/21:36"]) == 10
            assert all(row[5:] == [None, None, None] for row in batch["joshua/21:36"])
        for ref in ("genesis/1:1", "john/1:1"):
            if ref not in batch:
                continue
            name, key = ref.split("/")
            source = json.loads((judge.INTERLINEAR / "books" / f"{name}.json").read_bytes())[key]
            data = batch[ref]
            assert [row[0] for row in data] == list(range(len(source)))
            assert [row[5:] for row in data] == source
            assert all(data[0][1:5])
            if name == "john":
                assert data[0][2:4] == ["ἐν", "PREP"]
            else:
                assert data[0][3] == "HR/Ncfsa"
    assert {"john/1:1", "genesis/1:1", "joshua/21:36"} <= refs
    assert len(refs) == 31124
    assert positions == 443669


def test_judge_resumes_and_invalidates_only_the_edited_batch(tmp_path, monkeypatch, capsys):
    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)
    word = [0, "word", "lemma", "noun", "definition", "one", "un", "uno"]
    entries = [(f"book/1:{i}", [word.copy()]) for i in range(1, 8)]
    monkeypatch.setattr(judge, "corpus", lambda: iter(entries))
    output = tmp_path / "judge"
    ledger = tmp_path / "ledger"
    sent = []
    flag = {"ref": "book/1:1", "index": 0, "fr": "une", "es": "una"}

    def respond(model, request, usage, size):
        sent.append(json.loads(request[1]["content"]))
        return json.dumps({"glosses": [flag] if "book/1:1" in sent[-1] else []})

    monkeypatch.setattr(regloss_client, "complete", respond)
    judge.generate(output, ledger, limit=1)
    assert len(sent) == 1
    capsys.readouterr()
    judge.export_candidates(output, limit=1)
    assert json.loads(capsys.readouterr().out) == {"batch": next(output.glob("*.json")).stem, **flag}
    first = next(output.glob("*.json"))
    assert json.loads(first.read_bytes()) == {"refs": [ref for ref, _ in entries[:6]], "glosses": [flag]}
    judge.generate(output, ledger, limit=1)
    assert list(sent[1]) == ["book/1:7"]
    judge.generate(output, ledger)
    assert len(sent) == 2
    entries[0][1][0][6] = "une"
    judge.generate(output, ledger)
    assert len(sent) == 3
    assert sent[-1]["book/1:1"][0][6] == "une"
    assert len(list(output.glob("*.json"))) == 3


def test_failed_response_leaves_batch_pending(tmp_path, monkeypatch):
    monkeypatch.setattr(regloss_client, "complete", lambda *args: '{"glosses":null}')
    with pytest.raises(ValueError):
        judge.generate(tmp_path, tmp_path / "usage", limit=1)
    assert not list(tmp_path.iterdir())


def test_private_artifacts_must_stay_outside_the_repository(tmp_path):
    with pytest.raises(ValueError):
        judge.generate(Path.cwd(), tmp_path / "usage", limit=0)
    with pytest.raises(ValueError):
        judge.generate(tmp_path, Path.cwd() / "usage", limit=0)


def test_export_rejects_ambiguous_shifted_and_unchanged_pairs():
    words = [[i, "w", "l", "m", "d", "the", "le", "el"] for i in range(7)]
    words[2][6:] = [None, None]
    words[5][5:] = ["house", "maison", "casa"]
    batch = {"book/1:2": words}

    def flag(index, fr="la", es="la"):
        return {"ref": "book/1:2", "index": index, "fr": fr, "es": es}

    flags = [
        flag(-1), flag(True), flag(1), flag(1), flag(2), flag(3, "the"),
        flag(4, "maison", "casa"), flag(5, "maison", "casa"), flag(6), flag(7),
    ]
    assert list(judge.candidates(batch, flags)) == [flag(6)]
