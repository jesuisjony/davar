import json

import pytest

from scripts.pilot_reports import ROOT, blind, digest, prepare


@pytest.mark.parametrize("mode", [None, "", "live", "MOCK"])
def test_no_implicit_or_live_mode(mode, tmp_path, monkeypatch):
    monkeypatch.delenv("DAVAR_PILOT_MODE", raising=False)
    if mode is not None:
        monkeypatch.setenv("DAVAR_PILOT_MODE", mode)
    with pytest.raises(ValueError, match="mock"):
        prepare(tmp_path)
    assert not list(tmp_path.iterdir())


def test_private_directory(tmp_path, monkeypatch):
    monkeypatch.setenv("DAVAR_PILOT_MODE", "mock")
    with pytest.raises(ValueError, match="outside Git"):
        prepare(ROOT)
    tmp_path.chmod(0o755)
    with pytest.raises(ValueError, match="private"):
        prepare(tmp_path)


@pytest.fixture(scope="module")
def workspace(tmp_path_factory):
    directory = tmp_path_factory.mktemp("pilot")
    with pytest.MonkeyPatch.context() as patch:
        patch.setenv("DAVAR_PILOT_MODE", "mock")
        result = prepare(directory)
        assert result == prepare(directory)
        return directory, *result


def test_coverage_and_separate_simulation(workspace):
    directory, manifest, reports = workspace
    assert {k: len(v["text"]) for k, v in reports.items()} == dict(
        romans=434, peter1=106, peter2=61, john=866)
    assert reports["john"]["locale"] == "pt-BR"
    assert reports["peter1"]["text"]["1Pe.3.16[3.15]"]["needsSpanReview"]
    for book, report in reports.items():
        assert digest(report) == manifest["reports"][book]
        assert report["publication"] == "unpublished"
        assert set(report["definitions"].values()) == {"blocked"}
        assert {item["state"] for item in report["text"].values()} == {"blocked"}
        assert set(report["definitions"]) == {term for v in report["text"].values() for term in v["terms"]}
    assert json.loads((directory / "generalization.json").read_bytes())["recommendation"] == "hold"
    reviews = [json.loads(p.read_bytes()) for p in (directory / "simulation/reviews").glob("*.json")]
    assert {r["field"] for r in reviews} == {"definition", "text"}
    assert all(r["state"] == "rejected" and r["publication"] == "unpublished" for r in reviews)


def comparison(manifest):
    return dict(manifest=digest(manifest), book="romans", locale="es", items=[
        dict(passage="Rom.6.15", field="definition", identity="G0264",
             baseline="fixture one", alternative="fixture two")])


def test_blinded_forms_and_no_reshuffle(workspace):
    directory, manifest, reports = workspace
    batch = comparison(manifest)
    output = blind(directory, manifest, reports, batch)
    key = json.loads((output / "private-order.json").read_bytes())
    for sheet in ("first", "second"):
        rows = json.loads((output / f"{sheet}.json").read_bytes())["rows"]
        assert {r["label"] for r in rows} == {"A", "B"}
        assert {r["wording"] for r in rows} == {"fixture one", "fixture two"}
        for row in rows:
            assert row["wording"] == batch["items"][0][key[sheet][row["code"]]]
            assert set(row["scores"].values()) == {None}
            assert not {"baseline", "alternative", "provider", "reviewer"}.intersection(row)
    with pytest.raises(FileExistsError):
        blind(directory, manifest, reports, batch)


@pytest.mark.parametrize("updates", [
    {"locale": "pt-BR"}, {"manifest": "old"}, {"items": []},
    {"identity": "G0266"}, {"passage": "Rom.7.1"}, {"alternative": " "},
    {"alternative": "fixture one"}, {"field": "text", "identity": None},
])
def test_stale_wrong_language_or_wrong_baseline(workspace, updates):
    directory, manifest, reports = workspace
    batch = comparison(manifest)
    (batch if updates.keys() <= batch.keys() else batch["items"][0]).update(updates)
    with pytest.raises(ValueError):
        blind(directory, manifest, reports, batch)
